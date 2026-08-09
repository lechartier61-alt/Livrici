import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const read = (path) => readFileSync(resolve(root, path), 'utf8');

test('Admin: dernière connexion et activité sont enregistrées sans historique de navigation', () => {
  const schema = read('server/src/db/schema.sql');
  const authMiddleware = read('server/src/middleware/auth.js');
  const auth = read('server/src/routes/auth.js');
  const misc = read('server/src/routes/misc.js');
  assert.match(schema, /last_login_at\s+TIMESTAMPTZ/);
  assert.match(schema, /last_activity_at\s+TIMESTAMPTZ/);
  assert.match(auth, /last_login_at = now\(\), last_activity_at = now\(\)/);
  assert.match(authMiddleware, /UPDATE users SET last_activity_at = now\(\) WHERE id = \$1/);
  assert.match(authMiddleware, /ACTIVITY_TOUCH_MS = 60_000/);
  assert.match(misc, /lastLoginAt:\s*u\.last_login_at/);
  assert.match(misc, /lastActivityAt:\s*u\.last_activity_at/);
});

test('Admin: interface activité et centre conformité sont présents', () => {
  const admin = read('src/pages/AdminPage.jsx');
  const misc = read('server/src/routes/misc.js');
  const api = read('src/services/api.js');
  assert.match(admin, /function AdminRecentActivity\(\)/);
  assert.match(admin, /Actualisation automatique toutes les 30 s/);
  assert.match(admin, /Dernière connexion/);
  assert.match(admin, /Dernière activité/);
  assert.match(admin, /Dernières actions métier/);
  assert.match(misc, /router\.get\('\/admin\/activity'/);
  assert.match(misc, /FROM order_events oe/);
  assert.match(api, /adminActivity:/);
  assert.match(admin, /function ComplianceAdmin\(\)/);
  assert.match(admin, /Centre de conformité Livrici/);
  assert.match(admin, /Catalogue non prêt pour la sortie officielle/);
});

test('Juridique: mentions légales et confidentialité couvrent les informations renforcées', () => {
  const pages = read('src/pages/StaticPage.jsx');
  const privacy = read('public/privacy.html');
  for (const marker of ['RCS', 'RNE', 'TVA intracommunautaire', 'Téléphone', 'Directeur de la publication']) {
    assert.match(pages, new RegExp(marker));
  }
  assert.match(pages, /médiation/i);
  assert.match(pages, /classement/i);
  assert.match(pages, /Géolocalisation/);
  assert.match(privacy, /dernière connexion/i);
  assert.match(privacy, /géolocalisation/i);
});

test('Juridique: déclaration de rétractation en ligne, accusé et anti-abus sont prévus', () => {
  const schema = read('server/src/db/schema.sql');
  const auth = read('server/src/routes/auth.js');
  const mailer = read('server/src/services/mailer.js');
  const index = read('server/src/index.js');
  const app = read('src/App.jsx');
  const footer = read('src/components/Footer.jsx');
  assert.match(schema, /CREATE TABLE IF NOT EXISTS withdrawal_requests/);
  assert.match(auth, /router\.post\('\/withdrawal-request'/);
  assert.match(auth, /sendWithdrawalAcknowledgement/);
  assert.match(mailer, /Conservez cet e-mail comme accusé de réception/);
  assert.match(index, /\/api\/auth\/withdrawal-request[\s\S]{0,180}max: 5/);
  assert.match(app, /case 'retractation'/);
  assert.match(footer, /Rétractation/);
});

test('Sortie officielle: la conformité juridique impose un feu vert humain explicite', () => {
  const readiness = read('server/src/services/releaseReadiness.js');
  const env = read('RAILWAY_VARIABLES_A_COPIER.example');
  assert.match(readiness, /LEGAL_COMPLIANCE_SIGNOFF/);
  assert.match(readiness, /DAC7_REVIEWED/);
  assert.match(readiness, /AIPD_GEOLOCATION_REVIEWED/);
  assert.match(readiness, /DSA_STATUS_REVIEWED/);
  assert.match(readiness, /EINVOICING_2026_REVIEWED/);
  assert.match(env, /AIPD_GEOLOCATION_REVIEWED=false/);
  assert.match(env, /LEGAL_COMPLIANCE_SIGNOFF=false/);
  assert.match(env, /OFFICIAL_RELEASE=false/);
});
