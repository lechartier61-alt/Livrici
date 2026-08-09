import 'dotenv/config';
import express from 'express';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';

import { authenticate } from './middleware/auth.js';
import { errorHandler } from './middleware/error.js';
import { initSocket } from './socket.js';
import authRoutes from './routes/auth.js';
import restaurantRoutes from './routes/restaurants.js';
import orderRoutes from './routes/orders.js';
import miscRoutes from './routes/misc.js';
import uploadRoutes, { UPLOAD_DIR } from './routes/upload.js';
import paymentRoutes, { reconcileAbandonedCheckouts } from './routes/payment.js';
import { stripePlatformWebhookHandler, stripeConnectWebhookHandler } from './routes/stripeWebhook.js';
import statsRoutes from './routes/stats.js';
import pushRoutes from './routes/push.js';
import invitationRoutes from './routes/invitations.js';
import { pool } from './db/pool.js';
import { processEmailOutbox } from './services/emailOutbox.js';
import { assertOfficialReleaseReady, getReleaseReadiness } from './services/releaseReadiness.js';

const app = express();
// Derrière le proxy Railway : nécessaire pour que req.protocol soit 'https'
// (URLs d'upload correctes) et que le rate-limit voie la vraie IP client.
app.set('trust proxy', 1);
const httpServer = createServer(app);
const PORT = process.env.PORT || 4000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || '';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const __dirname = dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST_DIR = join(__dirname, '..', '..', 'dist');
const RELEASE_REPORT = assertOfficialReleaseReady(process.env);

if (IS_PRODUCTION && !process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL est obligatoire en production.');
}
if (IS_PRODUCTION) {
  try {
    if (!CLIENT_ORIGIN || !/^https:$/.test(new URL(CLIENT_ORIGIN).protocol)) throw new Error();
  } catch {
    throw new Error('CLIENT_ORIGIN doit être une URL HTTPS publique en production.');
  }
}

app.use(helmet({
  // Autorise la fenêtre officielle Google Identity Services sans relâcher
  // l'isolation du reste de l'application.
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  strictTransportSecurity: IS_PRODUCTION ? undefined : false,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://js.stripe.com', 'https://accounts.google.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://accounts.google.com'],
      fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      mediaSrc: ["'self'", 'blob:', 'https:'],
      connectSrc: ["'self'", 'https://api.stripe.com', 'https://accounts.google.com', 'https://nominatim.openstreetmap.org', 'wss:', 'ws:'],
      frameSrc: ["'self'", 'https://js.stripe.com', 'https://hooks.stripe.com', 'https://accounts.google.com'],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: IS_PRODUCTION ? [] : null,
    },
  },
}));
app.use(compression()); // gzip : divise par ~5 le poids des réponses JSON
if (CLIENT_ORIGIN) {
  app.use(cors({
    origin: CLIENT_ORIGIN,
    credentials: true,
  }));
}
// Stripe exige le corps brut inchangé pour vérifier la signature du webhook.
// Cette route doit impérativement rester avant express.json().
app.post('/api/payment/webhook', express.raw({ type: 'application/json', limit: '1mb' }), stripePlatformWebhookHandler);
app.post('/api/payment/connect-webhook', express.raw({ type: 'application/json', limit: '1mb' }), stripeConnectWebhookHandler);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true }));

// Les cookies de session ne doivent jamais autoriser une écriture depuis un autre site.
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (!origin) return next(); // clients non-navigateurs
  try {
    const allowed = new Set([`${req.protocol}://${req.get('host')}`]);
    if (CLIENT_ORIGIN) allowed.add(new URL(CLIENT_ORIGIN).origin);
    if (allowed.has(new URL(origin).origin)) return next();
  } catch { /* origine invalide */ }
  return res.status(403).json({ error: 'Origine de requête refusée.' });
});

app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000, max: 1200,
  // GPS livreur + polling + heartbeat peuvent générer beaucoup de requêtes.
  // Les routes sensibles (connexion, 2FA, mot de passe…) gardent leurs limites dédiées plus strictes.
  standardHeaders: true, legacyHeaders: false,
  message: { error: 'Trop de requêtes, réessayez plus tard.' },
}));
app.use('/api/auth/login', rateLimit({
  windowMs: 15 * 60 * 1000, max: 10,
  message: { error: 'Trop de tentatives de connexion. Réessayez dans 15 minutes.' },
}));
app.use('/api/auth/forgot', rateLimit({
  windowMs: 60 * 60 * 1000, max: 5,
  message: { error: 'Trop de demandes. Réessayez plus tard.' },
}));
app.use('/api/auth/login/verify-2fa', rateLimit({
  windowMs: 15 * 60 * 1000, max: 10,
  message: { error: 'Trop de codes essayés. Réessayez dans 15 minutes.' },
}));
app.use('/api/auth/account-deletion-request', rateLimit({
  windowMs: 60 * 60 * 1000, max: 5,
  message: { error: 'Trop de demandes. Réessayez plus tard.' },
}));
app.use('/api/auth/withdrawal-request', rateLimit({
  windowMs: 60 * 60 * 1000, max: 5,
  standardHeaders: true, legacyHeaders: false,
  message: { error: 'Trop de déclarations. Réessayez plus tard.' },
}));
const sensitiveWriteLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de tentatives. Réessayez plus tard.' },
});
app.use('/api/auth/register', sensitiveWriteLimit);
app.post('/api/auth/google', sensitiveWriteLimit);
app.use('/api/applications', sensitiveWriteLimit);
app.use('/api/payment/intent', sensitiveWriteLimit);
app.post('/api/restaurant-invitations/:token/complete', sensitiveWriteLimit);
app.use('/api/upload', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de fichiers envoyés. Réessayez plus tard.' },
}));

app.use(authenticate);

// Pages publiques directes exigées par Google Play, accessibles sans compte.
app.get('/privacy', (_req, res) => res.sendFile(join(CLIENT_DIST_DIR, 'privacy.html')));
app.get('/delete-account', (_req, res) => res.sendFile(join(CLIENT_DIST_DIR, 'delete-account.html')));

app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));
app.get('/api/ready', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    const release = getReleaseReadiness(process.env);
    const status = release.officialRelease && !release.ready ? 503 : 200;
    res.status(status).json({
      status: status === 200 ? 'ready' : 'configuration_incomplete',
      officialRelease: release.officialRelease,
      releaseReady: release.ready,
      failedChecks: release.checks.filter((check) => !check.ok).map(({ key, level }) => ({ key, level })),
    });
  } catch {
    res.status(503).json({ status: 'unavailable' });
  }
});
app.use('/api/auth', authRoutes);
app.use('/api/restaurants', restaurantRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/payment', paymentRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/push', pushRoutes);
app.use('/api', invitationRoutes);
app.use('/api', miscRoutes);

// En production Railway, le front Vite est construit dans /dist.
// Le backend Express le sert sur le même domaine que l'API.
if (existsSync(CLIENT_DIST_DIR)) {
  app.use(express.static(CLIENT_DIST_DIR, {
    setHeaders(res, path) {
      if (path.endsWith('assetlinks.json')) {
        // Google/Android doit recevoir un vrai JSON et pouvoir détecter
        // rapidement un futur changement de certificat.
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=3600');
      } else if (path.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-store, max-age=0');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.sendFile(join(CLIENT_DIST_DIR, 'index.html'));
  });
}

app.use((req, res) => res.status(404).json({ error: 'Route introuvable.' }));
app.use(errorHandler);

initSocket(httpServer, CLIENT_ORIGIN);

httpServer.listen(PORT, () => {
  console.log(`\n  🚀 Livrici API démarrée sur le port ${PORT}`);
  console.log(CLIENT_ORIGIN ? `     Front autorisé : ${CLIENT_ORIGIN}` : '     CORS externe désactivé : configure CLIENT_ORIGIN si le front est sur un autre domaine.');
  console.log(`     Sortie officielle : ${RELEASE_REPORT.officialRelease ? (RELEASE_REPORT.ready ? 'PRÊTE' : 'BLOQUÉE') : 'mode préparation'}\n`);
});

const firstEmailDispatch = setTimeout(() => {
  processEmailOutbox().catch((err) => console.error('[email-outbox] Traitement initial :', err.message));
}, 15_000);
firstEmailDispatch.unref();
const emailDispatchTimer = setInterval(() => {
  processEmailOutbox().catch((err) => console.error('[email-outbox] Traitement périodique :', err.message));
}, 60_000);
emailDispatchTimer.unref();

const firstReconciliation = setTimeout(() => {
  reconcileAbandonedCheckouts().catch((err) => console.error('[stripe] Rapprochement initial :', err.message));
}, 60_000);
firstReconciliation.unref();
const reconciliationTimer = setInterval(() => {
  reconcileAbandonedCheckouts().catch((err) => console.error('[stripe] Rapprochement périodique :', err.message));
}, 15 * 60_000);
reconciliationTimer.unref();
