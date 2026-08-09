import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';
import { sendPasswordReset, sendWelcome, sendEmailChangeVerification, sendAdminLoginCode, sendAccountDeletionRequest, sendWithdrawalAcknowledgement } from '../services/mailer.js';
import { getDriverAvailability } from '../services/driverAvailability.js';
import { getGoogleClientId, verifyGoogleCredential } from '../services/googleAuth.js';

const router = Router();
const DUMMY_PASSWORD_HASH = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
const ADMIN_2FA_REQUIRED = String(process.env.ADMIN_2FA_REQUIRED || 'false').toLowerCase() === 'true';
const ADMIN_CODE_TTL_MS = 10 * 60 * 1000;
const EMAIL_CHANGE_TTL_MS = 60 * 60 * 1000;

function digestSecret(value) {
  return crypto.createHash('sha256').update(`${value}:${process.env.JWT_SECRET || 'livrici-local'}`).digest('hex');
}

function safeEqualText(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function maskEmail(email = '') {
  const [local, domain] = String(email).split('@');
  if (!domain) return 'votre adresse e-mail';
  return `${local.slice(0, 2)}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
}

const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === 'true',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 jours
  path: '/',
};

const USER_COLS = 'id, role, name, email, restaurant_id, saved_addresses, favorites, payouts_enabled, session_version, blocked, is_super_driver, driver_online, driver_last_seen_at, last_login_at, last_activity_at, password_login_enabled, google_sub';
function mapUser(u) {
  return {
    id: u.id, role: u.role, name: u.name, email: u.email,
    restaurantId: u.restaurant_id,
    payoutsEnabled: Boolean(u.payouts_enabled),
    isSuperDriver: Boolean(u.is_super_driver),
    driverOnline: Boolean(u.driver_online),
    driverLastSeenAt: u.driver_last_seen_at || null,
    lastLoginAt: u.last_login_at || null,
    lastActivityAt: u.last_activity_at || null,
    hasPassword: u.password_login_enabled !== false,
    googleConnected: Boolean(u.google_sub),
    savedAddresses: u.saved_addresses || [],
    favorites: u.favorites || [],
    pendingEmail: u.pending_email || null,
  };
}

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
});

const registerSchema = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email(),
  password: z.string().min(8, 'Mot de passe : 8 caractères minimum.').max(128),
  role: z.literal('client').optional().default('client'),
  acceptTerms: z.literal(true),
  acceptPrivacy: z.literal(true),
});
const LEGAL_VERSION = '2026-08-09';

/** POST /api/auth/login */
router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const { rows } = await pool.query(
    `SELECT ${USER_COLS}, password_hash FROM users WHERE email = $1`,
    [email.toLowerCase().trim()]
  );
  const user = rows[0];
  const validPassword = await bcrypt.compare(password, user?.password_hash || DUMMY_PASSWORD_HASH);
  const valid = Boolean(user && user.password_login_enabled !== false && validPassword);
  if (!valid) return res.status(401).json({ error: 'Identifiants incorrects.' });
  if (user.blocked) return res.status(403).json({ error: 'Compte suspendu. Contactez le support Livrici.' });

  if (user.role === 'admin' && ADMIN_2FA_REQUIRED) {
    const challengeId = crypto.randomUUID();
    const code = String(crypto.randomInt(100000, 1000000));
    await pool.query('DELETE FROM admin_login_challenges WHERE user_id = $1 AND used_at IS NULL', [user.id]);
    await pool.query(
      `INSERT INTO admin_login_challenges (id, user_id, code_hash, expires_at)
       VALUES ($1,$2,$3,$4)`,
      [challengeId, user.id, digestSecret(`${challengeId}:${code}`), new Date(Date.now() + ADMIN_CODE_TTL_MS)]
    );
    const sent = await sendAdminLoginCode(user.email, user.name, code);
    if (sent?.error || sent?.skipped || sent?.mocked) {
      await pool.query('DELETE FROM admin_login_challenges WHERE id = $1', [challengeId]);
      return res.status(503).json({ error: 'Le code de sécurité ne peut pas être envoyé. Vérifiez la configuration e-mail.' });
    }
    return res.json({ twoFactorRequired: true, challengeId, maskedEmail: maskEmail(user.email) });
  }

  const { rows: loginRows } = await pool.query(
    `UPDATE users SET last_login_at = now(), last_activity_at = now() WHERE id = $1 RETURNING ${USER_COLS}`,
    [user.id]
  );
  const loggedUser = loginRows[0] || user;
  res.cookie('token', signToken(loggedUser), COOKIE_OPTS);
  res.json({ user: mapUser(loggedUser) });
}));

/** POST /api/auth/login/verify-2fa */
router.post('/login/verify-2fa', asyncHandler(async (req, res) => {
  const { challengeId, code } = z.object({
    challengeId: z.string().uuid(),
    code: z.string().regex(/^\d{6}$/),
  }).parse(req.body);
  const { rows } = await pool.query(
    `SELECT c.id AS challenge_id, c.code_hash, c.expires_at, c.attempts, c.used_at,
            ${USER_COLS.split(', ').map((c) => `u.${c}`).join(', ')}
       FROM admin_login_challenges c JOIN users u ON u.id = c.user_id
      WHERE c.id = $1 FOR UPDATE`,
    [challengeId]
  );
  const row = rows[0];
  if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now() || row.attempts >= 5) {
    return res.status(401).json({ error: 'Code de sécurité expiré ou invalide.' });
  }
  const valid = safeEqualText(row.code_hash, digestSecret(`${challengeId}:${code}`));
  if (!valid) {
    await pool.query('UPDATE admin_login_challenges SET attempts = attempts + 1 WHERE id = $1', [challengeId]);
    return res.status(401).json({ error: 'Code de sécurité incorrect.' });
  }
  if (row.role !== 'admin' || row.blocked) return res.status(403).json({ error: 'Accès administrateur refusé.' });
  await pool.query('UPDATE admin_login_challenges SET used_at = now() WHERE id = $1', [challengeId]);
  const { rows: loginRows } = await pool.query(
    `UPDATE users SET last_login_at = now(), last_activity_at = now() WHERE id = $1 RETURNING ${USER_COLS}`,
    [row.id]
  );
  const loggedUser = loginRows[0] || row;
  res.cookie('token', signToken(loggedUser), COOKIE_OPTS);
  res.json({ user: mapUser(loggedUser) });
}));

/** POST /api/auth/register — inscription publique (client ou livreur) */
router.post('/register', asyncHandler(async (req, res) => {
  const { name, email, password } = registerSchema.parse(req.body);
  const hash = await bcrypt.hash(password, 12);
  const { rows } = await pool.query(
    `INSERT INTO users (role, name, email, password_hash, terms_accepted_at, privacy_accepted_at, legal_version, last_login_at, last_activity_at)
     VALUES ($1, $2, $3, $4, now(), now(), $5, now(), now())
     RETURNING ${USER_COLS}`,
    ['client', name, email.toLowerCase().trim(), hash, LEGAL_VERSION]
  );
  const user = rows[0];
  sendWelcome(user.email, user.name).catch(() => {});
  const token = signToken(user);
  res.cookie('token', token, COOKIE_OPTS);
  res.status(201).json({ user: mapUser(user) });
}));

/** Configuration publique nécessaire au bouton Google (un client ID n'est pas un secret). */
router.get('/google/config', (_req, res) => {
  const clientId = getGoogleClientId();
  res.json({ enabled: Boolean(clientId), clientId });
});

/** POST /api/auth/account-deletion-request — page publique Google Play. */
router.post('/account-deletion-request', asyncHandler(async (req, res) => {
  const d = z.object({
    name: z.string().trim().max(120).optional().default(''),
    email: z.string().trim().toLowerCase().email().max(254),
    role: z.enum(['client','restaurant','driver','unknown']).optional().default('unknown'),
    details: z.string().trim().max(1000).optional().default(''),
    website: z.string().max(200).optional().default(''),
  }).parse(req.body);
  if (d.website) return res.json({ ok: true });
  const existing = await pool.query(
    `SELECT id FROM account_deletion_requests WHERE email = $1 AND created_at > now() - interval '24 hours' LIMIT 1`,
    [d.email]
  );
  if (!existing.rows[0]) {
    const ipHash = digestSecret(req.ip || req.socket?.remoteAddress || 'unknown');
    const { rows } = await pool.query(
      `INSERT INTO account_deletion_requests (email, name, requested_role, details, ip_hash)
       VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [d.email, d.name, d.role, d.details, ipHash]
    );
    await pool.query(
      `INSERT INTO reports (user_id, user_name, role, category, message, status)
       VALUES (NULL,$1,$2,'Suppression de compte',$3,'Nouveau')`,
      [d.name || 'Demande publique', d.role, `Demande ${rows[0].id} · ${d.email}${d.details ? ` · ${d.details}` : ''}`.slice(0, 4000)]
    );
    const privacyEmail = process.env.DATA_PRIVACY_EMAIL || process.env.VITE_LEGAL_EMAIL || 'privacy@livrici.com';
    sendAccountDeletionRequest(privacyEmail, d).catch(() => {});
  }
  res.status(202).json({ ok: true, message: 'La demande a été enregistrée.' });
}));

/** POST /api/auth/withdrawal-request — déclaration en ligne lorsqu'un droit de rétractation s'applique. */
router.post('/withdrawal-request', asyncHandler(async (req, res) => {
  const d = z.object({
    orderCode: z.string().trim().min(3).max(80),
    email: z.string().trim().toLowerCase().email().max(254),
    statement: z.string().trim().max(1500).optional().default(''),
    website: z.string().max(200).optional().default(''),
  }).parse(req.body);
  if (d.website) return res.status(202).json({ ok: true });

  const { rows: orders } = await pool.query(
    `SELECT id, code, customer_email FROM orders
      WHERE UPPER(code) = UPPER($1) AND LOWER(COALESCE(customer_email, '')) = $2
      LIMIT 1`,
    [d.orderCode, d.email]
  );
  const order = orders[0];
  if (!order) return res.status(404).json({ error: 'Commande introuvable avec ce code et cette adresse e-mail.' });

  const duplicate = await pool.query(
    `SELECT id, created_at FROM withdrawal_requests
      WHERE order_id = $1 AND LOWER(email) = $2 AND created_at > now() - interval '24 hours'
      ORDER BY created_at DESC LIMIT 1`,
    [order.id, d.email]
  );
  if (duplicate.rows[0]) {
    return res.status(202).json({ ok: true, requestId: duplicate.rows[0].id, duplicate: true, message: 'Une déclaration récente existe déjà pour cette commande.' });
  }

  const { rows } = await pool.query(
    `INSERT INTO withdrawal_requests (order_id, order_code, email, statement)
     VALUES ($1,$2,$3,$4) RETURNING id, created_at`,
    [order.id, order.code, d.email, d.statement]
  );
  const requestId = rows[0].id;
  await pool.query(
    `INSERT INTO reports (user_id, user_name, role, category, message, status)
     VALUES (NULL,$1,'client','Rétractation',$2,'Nouveau')`,
    [d.email, `Déclaration ${requestId} · commande ${order.code}${d.statement ? ` · ${d.statement}` : ''}`.slice(0, 4000)]
  );

  const mail = await sendWithdrawalAcknowledgement(d.email, order.code, requestId).catch(() => ({ error: 'send_failed' }));
  if (mail && !mail.error && !mail.skipped && !mail.mocked) {
    await pool.query('UPDATE withdrawal_requests SET acknowledgement_sent_at = now() WHERE id = $1', [requestId]);
  }
  res.status(202).json({
    ok: true,
    requestId,
    emailSent: Boolean(mail && !mail.error && !mail.skipped && !mail.mocked),
    message: 'Votre déclaration a été enregistrée. Son éligibilité sera vérifiée selon la nature de la commande.',
  });
}));

/** POST /api/auth/google — connexion ou création d'un compte client. */
router.post('/google', asyncHandler(async (req, res) => {
  const { credential } = z.object({ credential: z.string().min(100).max(10_000) }).parse(req.body);
  const identity = await verifyGoogleCredential(credential);
  const client = await pool.connect();
  let user;
  let isNew = false;

  try {
    await client.query('BEGIN');
    ({ rows: [user] } = await client.query(
      `SELECT ${USER_COLS} FROM users WHERE google_sub = $1 FOR UPDATE`,
      [identity.sub]
    ));

    if (!user) {
      const { rows: [sameEmail] } = await client.query(
        `SELECT ${USER_COLS} FROM users WHERE email = $1 FOR UPDATE`,
        [identity.email]
      );

      if (sameEmail) {
        if (sameEmail.role !== 'client') {
          const error = new Error('Cette adresse est liée à un compte professionnel. Utilisez sa connexion habituelle.');
          error.status = 403;
          throw error;
        }
        if (sameEmail.google_sub && sameEmail.google_sub !== identity.sub) {
          const error = new Error('Cette adresse est déjà liée à un autre compte Google.');
          error.status = 409;
          throw error;
        }
        if (!identity.authoritativeEmail && sameEmail.password_login_enabled !== false && req.user?.id !== sameEmail.id) {
          const error = new Error('Connectez-vous d’abord avec votre mot de passe pour sécuriser l’association Google.');
          error.status = 409;
          throw error;
        }
        ({ rows: [user] } = await client.query(
          `UPDATE users SET google_sub = $1, google_linked_at = now(), last_login_at = now(), last_activity_at = now()
             WHERE id = $2 RETURNING ${USER_COLS}`,
          [identity.sub, sameEmail.id]
        ));
      } else {
        const unusablePasswordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
        ({ rows: [user] } = await client.query(
          `INSERT INTO users
             (role, name, email, password_hash, password_login_enabled, google_sub, google_linked_at,
              terms_accepted_at, privacy_accepted_at, legal_version, last_login_at, last_activity_at)
           VALUES ('client', $1, $2, $3, false, $4, now(), now(), now(), $5, now(), now())
           RETURNING ${USER_COLS}`,
          [identity.name, identity.email, unusablePasswordHash, identity.sub, LEGAL_VERSION]
        ));
        isNew = true;
      }
    }

    if (user && !isNew) {
      ({ rows: [user] } = await client.query(
        `UPDATE users SET last_login_at = now(), last_activity_at = now() WHERE id = $1 RETURNING ${USER_COLS}`,
        [user.id]
      ));
    }

    if (user.blocked) {
      const error = new Error('Compte suspendu. Contactez le support Livrici.');
      error.status = 403;
      throw error;
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  res.cookie('token', signToken(user), COOKIE_OPTS);
  if (isNew) sendWelcome(user.email, user.name).catch(() => {});
  res.status(isNew ? 201 : 200).json({ user: mapUser(user), isNew });
}));

/** POST /api/auth/logout */
router.post('/logout', asyncHandler(async (req, res) => {
  if (req.user?.role === 'driver') {
    await pool.query('UPDATE users SET driver_online = false, driver_last_seen_at = now(), driver_last_lat = NULL, driver_last_lng = NULL WHERE id = $1', [req.user.id]);
  }
  res.clearCookie('token', { ...COOKIE_OPTS, maxAge: undefined });
  res.json({ ok: true });
}));

/** GET /api/auth/driver-availability — utilisé au checkout avant tout paiement. */
router.get('/driver-availability', asyncHandler(async (req, res) => {
  res.json(await getDriverAvailability());
}));

/** POST /api/auth/driver-presence — statut serveur + heartbeat GPS optionnel. */
router.post('/driver-presence', requireAuth, asyncHandler(async (req, res) => {
  if (req.user.role !== 'driver') return res.status(403).json({ error: 'Compte livreur requis.' });
  const { online, lat, lng } = z.object({
    online: z.boolean(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
  }).parse(req.body);
  const { rows } = await pool.query(
    `UPDATE users SET driver_online = $1, driver_last_seen_at = now(),
       driver_last_lat = CASE WHEN $1 THEN COALESCE($2, driver_last_lat) ELSE NULL END,
       driver_last_lng = CASE WHEN $1 THEN COALESCE($3, driver_last_lng) ELSE NULL END
     WHERE id = $4 RETURNING driver_online, driver_last_seen_at, is_super_driver`,
    [online, lat ?? null, lng ?? null, req.user.id]
  );
  res.json({
    online: Boolean(rows[0]?.driver_online),
    lastSeenAt: rows[0]?.driver_last_seen_at || null,
    isSuperDriver: Boolean(rows[0]?.is_super_driver),
  });
}));

/** GET /api/auth/me — renvoie l'utilisateur courant */
router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT ${USER_COLS},
       (SELECT e.new_email FROM email_change_requests e
         WHERE e.user_id = users.id AND e.used_at IS NULL AND e.expires_at > now()
         ORDER BY e.created_at DESC LIMIT 1) AS pending_email
       FROM users WHERE id = $1`,
    [req.user.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Utilisateur introuvable.' });
  res.json({ user: mapUser(rows[0]) });
}));

/** POST /api/auth/forgot — demande de réinitialisation */
router.post('/forgot', asyncHandler(async (req, res) => {
  const { email } = z.object({ email: z.string().email().max(254) }).parse(req.body);
  const cleanEmail = email.toLowerCase().trim();
  const { rows } = await pool.query('SELECT id FROM users WHERE email = $1', [cleanEmail]);
  // Réponse identique que l'email existe ou non (anti-énumération)
  if (rows[0]) {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1h
    await pool.query('DELETE FROM password_resets WHERE user_id = $1 AND used = false', [rows[0].id]);
    await pool.query('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1,$2,$3)', [rows[0].id, tokenHash, expiresAt]);
    const appUrl = process.env.CLIENT_ORIGIN || '';
    const resetUrl = `${appUrl}/#/reset?token=${token}`;
    sendPasswordReset(cleanEmail, resetUrl).catch(() => {});
  }
  res.json({ ok: true, message: 'Si un compte existe, un email a été envoyé.' });
}));

/** POST /api/auth/reset — applique le nouveau mot de passe */
router.post('/reset', asyncHandler(async (req, res) => {
  const schema = z.object({ token: z.string().min(1).max(128), password: z.string().min(8).max(128) });
  const { token, password } = schema.parse(req.body);
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const { rows } = await pool.query(
    `SELECT pr.id, pr.user_id FROM password_resets pr
     WHERE pr.token_hash = $1 AND pr.used = false AND pr.expires_at > now()`,
    [tokenHash]
  );
  if (!rows[0]) return res.status(400).json({ error: 'Lien invalide ou expiré.' });
  const hash = await bcrypt.hash(password, 12);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('UPDATE users SET password_hash = $1, password_login_enabled = true, session_version = session_version + 1 WHERE id = $2', [hash, rows[0].user_id]);
    await client.query('UPDATE password_resets SET used = true WHERE user_id = $1', [rows[0].user_id]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  res.json({ ok: true });
}));

/** PATCH /api/auth/account — modifier nom / e-mail / mot de passe */
router.patch('/account', requireAuth, asyncHandler(async (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    email: z.string().email().max(254).optional(),
    currentPassword: z.string().max(128).optional().default(''),
    newPassword: z.string().min(8).max(128).optional(),
    savedAddresses: z.array(z.object({
      id: z.string().max(120), label: z.string().max(120).optional().default(''),
      address: z.string().min(1).max(500), instructions: z.string().max(200).optional().default(''),
    })).max(20).optional(),
    favorites: z.array(z.string()).max(200).optional(),
  });
  const d = schema.parse(req.body);
  const { rows: accountRows } = await pool.query(
    'SELECT id, name, email, password_hash, password_login_enabled FROM users WHERE id = $1', [req.user.id]
  );
  const account = accountRows[0];
  if (!account) return res.status(404).json({ error: 'Utilisateur introuvable.' });
  const hasPassword = account.password_login_enabled !== false;
  const sensitiveChange = Boolean(d.newPassword || (d.email && d.email.toLowerCase().trim() !== account.email));
  if (sensitiveChange && hasPassword) {
    const ok = await bcrypt.compare(d.currentPassword || '', account.password_hash);
    if (!ok) return res.status(400).json({ error: 'Mot de passe actuel incorrect.' });
  }

  if (d.newPassword) {
    const hash = await bcrypt.hash(d.newPassword, 12);
    await pool.query('UPDATE users SET password_hash = $1, password_login_enabled = true, session_version = session_version + 1 WHERE id = $2', [hash, req.user.id]);
  }
  if (d.name) await pool.query('UPDATE users SET name = $1 WHERE id = $2', [d.name, req.user.id]);
  if (d.savedAddresses) await pool.query('UPDATE users SET saved_addresses = $1::jsonb WHERE id = $2', [JSON.stringify(d.savedAddresses), req.user.id]);
  if (d.favorites) await pool.query('UPDATE users SET favorites = $1::jsonb WHERE id = $2', [JSON.stringify(d.favorites), req.user.id]);

  let pendingEmail = null;
  const cleanEmail = d.email?.toLowerCase().trim();
  if (cleanEmail && cleanEmail !== account.email) {
    const duplicate = await pool.query('SELECT 1 FROM users WHERE email = $1 AND id <> $2 LIMIT 1', [cleanEmail, req.user.id]);
    if (duplicate.rows[0]) return res.status(409).json({ error: 'Cette adresse e-mail est déjà utilisée.' });
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = digestSecret(token);
    await pool.query('DELETE FROM email_change_requests WHERE user_id = $1 AND used_at IS NULL', [req.user.id]);
    await pool.query(
      `INSERT INTO email_change_requests (user_id, new_email, token_hash, expires_at) VALUES ($1,$2,$3,$4)`,
      [req.user.id, cleanEmail, tokenHash, new Date(Date.now() + EMAIL_CHANGE_TTL_MS)]
    );
    const origin = String(process.env.CLIENT_ORIGIN || '').replace(/\/$/, '');
    const confirmationUrl = `${origin}/api/auth/confirm-email-change?token=${encodeURIComponent(token)}`;
    const sent = await sendEmailChangeVerification(cleanEmail, d.name || account.name, confirmationUrl);
    if (sent?.error || sent?.skipped || sent?.mocked) {
      await pool.query('DELETE FROM email_change_requests WHERE token_hash = $1', [tokenHash]);
      return res.status(503).json({ error: 'L’e-mail de confirmation ne peut pas être envoyé.' });
    }
    pendingEmail = cleanEmail;
  }

  const { rows } = await pool.query(`SELECT ${USER_COLS} FROM users WHERE id = $1`, [req.user.id]);
  if (d.newPassword) res.cookie('token', signToken(rows[0]), COOKIE_OPTS);
  res.json({ user: { ...mapUser(rows[0]), pendingEmail } });
}));

/** GET /api/auth/confirm-email-change */
router.get('/confirm-email-change', asyncHandler(async (req, res) => {
  const { token } = z.object({ token: z.string().min(20).max(200) }).parse(req.query);
  const tokenHash = digestSecret(token);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT * FROM email_change_requests WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() FOR UPDATE`, [tokenHash]
    );
    const request = rows[0];
    if (!request) { await client.query('ROLLBACK'); return res.status(400).send('Lien de confirmation expiré ou invalide.'); }
    const duplicate = await client.query('SELECT 1 FROM users WHERE email = $1 AND id <> $2 LIMIT 1', [request.new_email, request.user_id]);
    if (duplicate.rows[0]) { await client.query('ROLLBACK'); return res.status(409).send('Cette adresse est déjà utilisée.'); }
    await client.query('UPDATE users SET email = $1, session_version = session_version + 1 WHERE id = $2', [request.new_email, request.user_id]);
    await client.query('UPDATE email_change_requests SET used_at = now() WHERE id = $1', [request.id]);
    await client.query('COMMIT');
    const origin = String(process.env.CLIENT_ORIGIN || '').replace(/\/$/, '');
    return res.redirect(`${origin}/#/client/parametres?emailChanged=1`);
  } catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
  finally { client.release(); }
}));

/** GET /api/auth/export — export RGPD de ses données (portabilité) */
router.get('/export', requireAuth, asyncHandler(async (req, res) => {
  const { rows: users } = await pool.query(
    'SELECT id, role, name, email, restaurant_id, saved_addresses, favorites, google_sub, google_linked_at, password_login_enabled, terms_accepted_at, privacy_accepted_at, legal_version, created_at FROM users WHERE id = $1',
    [req.user.id]
  );
  if (!users[0]) return res.status(404).json({ error: 'Utilisateur introuvable.' });
  const { rows: orders } = await pool.query(
    'SELECT code, restaurant_name, mode, address, items, subtotal, delivery, tip, service_fee, promo_code, promo_discount, total, status, payment_method, paid, refunded, messages, created_at FROM orders WHERE customer_id = $1 ORDER BY created_at DESC',
    [req.user.id]
  );
  const { rows: reviews } = await pool.query(
    'SELECT restaurant_name, rating, courier_rating, text, reply, created_at FROM reviews WHERE customer_id = $1 ORDER BY created_at DESC',
    [req.user.id]
  );
  res.setHeader('Content-Disposition', 'attachment; filename="mes-donnees-livrici.json"');
  res.json({
    exportedAt: new Date().toISOString(),
    account: users[0],
    orders,
    reviews,
    note: 'Export complet de vos données personnelles détenues par Livrici (RGPD, droit à la portabilité).',
  });
}));

/** DELETE /api/auth/account — suppression de compte (RGPD) */
router.delete('/account', requireAuth, asyncHandler(async (req, res) => {
  const { currentPassword } = z.object({ currentPassword: z.string().max(128).optional().default('') }).parse(req.body);
  const { rows: accountRows } = await pool.query('SELECT password_hash, password_login_enabled FROM users WHERE id = $1', [req.user.id]);
  const hasPassword = accountRows[0]?.password_login_enabled !== false;
  if (!accountRows[0] || (hasPassword && !await bcrypt.compare(currentPassword, accountRows[0].password_hash))) {
    return res.status(400).json({ error: 'Mot de passe actuel incorrect.' });
  }
  const active = await pool.query(
    `SELECT 1 FROM orders
      WHERE (customer_id = $1 OR courier_id = $1)
        AND status NOT IN ('Livrée', 'Déposée', 'Annulée') LIMIT 1`,
    [req.user.id]
  );
  if (active.rows[0]) return res.status(409).json({ error: 'Terminez ou annulez vos commandes en cours avant de supprimer le compte.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const reviews = await client.query('DELETE FROM reviews WHERE customer_id = $1 RETURNING restaurant_id', [req.user.id]);
    await client.query(
      `UPDATE orders SET customer_id = NULL, customer_name = 'Client supprimé', phone = '', address = '', note = '', restaurant_note = '', courier_note = '', messages = '[]'::jsonb
        WHERE customer_id = $1`,
      [req.user.id]
    );
    await client.query("UPDATE reports SET user_id = NULL, user_name = 'Utilisateur supprimé' WHERE user_id = $1", [req.user.id]);
    await client.query('DELETE FROM users WHERE id = $1', [req.user.id]);
    const restaurantIds = [...new Set(reviews.rows.map((row) => row.restaurant_id).filter(Boolean))];
    for (const restaurantId of restaurantIds) {
      await client.query(
        `UPDATE restaurants SET rating = COALESCE((SELECT ROUND(AVG(rating)::numeric, 1) FROM reviews WHERE restaurant_id = $1), 5) WHERE id = $1`,
        [restaurantId]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  res.clearCookie('token', { path: '/' });
  res.json({ ok: true });
}));

export default router;
