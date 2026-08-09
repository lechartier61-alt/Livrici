import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';
import { cleanSiret, isValidSiret } from '../services/siret.js';
import {
  createRestaurantInviteToken,
  getRestaurantInviteState,
  hashRestaurantInviteToken,
  RESTAURANT_INVITE_TTL_MS,
} from '../services/restaurantInvitation.js';
import { sendRestaurantAccountReady } from '../services/mailer.js';

const router = Router();
const LEGAL_VERSION = '2026-08-09';
const tokenSchema = z.string().min(32).max(200).regex(/^[A-Za-z0-9_-]+$/, 'Invitation invalide.');

function invitationError(state) {
  const error = new Error(state === 'expired'
    ? 'Cette invitation a expiré. Demandez un nouveau lien à Livrici.'
    : state === 'used'
      ? 'Cette invitation a déjà été utilisée.'
      : 'Cette invitation n’est plus valide. Demandez un nouveau lien à Livrici.');
  error.status = state === 'missing' ? 404 : 410;
  return error;
}

/** POST /api/admin/restaurants/:restaurantId/invitation — crée/renouvelle le lien. */
router.post('/admin/restaurants/:restaurantId/invitation', requireRole('admin'), asyncHandler(async (req, res) => {
  const restaurantId = z.string().uuid().parse(req.params.restaurantId);
  const client = await pool.connect();
  const token = createRestaurantInviteToken();
  const tokenHash = hashRestaurantInviteToken(token);
  const expiresAt = new Date(Date.now() + RESTAURANT_INVITE_TTL_MS);
  let restaurant;

  try {
    await client.query('BEGIN');
    ({ rows: [restaurant] } = await client.query(
      'SELECT id, name FROM restaurants WHERE id = $1 AND deleted_at IS NULL FOR UPDATE',
      [restaurantId]
    ));
    if (!restaurant) {
      const error = new Error('Restaurant introuvable.');
      error.status = 404;
      throw error;
    }
    const account = await client.query(
      "SELECT id FROM users WHERE role = 'restaurant' AND restaurant_id = $1 LIMIT 1",
      [restaurantId]
    );
    if (account.rows[0]) {
      const error = new Error('Ce restaurant possède déjà un compte restaurateur. Utilisez la réinitialisation de mot de passe si nécessaire.');
      error.status = 409;
      throw error;
    }
    await client.query(
      'UPDATE restaurant_onboarding_invites SET revoked_at = now() WHERE restaurant_id = $1 AND used_at IS NULL AND revoked_at IS NULL',
      [restaurantId]
    );
    await client.query(
      `INSERT INTO restaurant_onboarding_invites (restaurant_id, token_hash, expires_at, created_by)
       VALUES ($1, $2, $3, $4)`,
      [restaurantId, tokenHash, expiresAt, req.user.id]
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  const origin = String(process.env.CLIENT_ORIGIN || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const url = `${origin}/#/invitation-restaurant/${encodeURIComponent(token)}`;
  res.status(201).json({ url, expiresAt: expiresAt.toISOString(), restaurantId, restaurantName: restaurant.name });
}));

/** GET /api/restaurant-invitations/:token — informations publiques minimales. */
router.get('/restaurant-invitations/:token', asyncHandler(async (req, res) => {
  const token = tokenSchema.parse(req.params.token);
  const { rows } = await pool.query(
    `SELECT i.*, r.name AS restaurant_name, r.legal_name, r.manager_name,
            r.email, r.phone, r.address, r.siret
       FROM restaurant_onboarding_invites i
       JOIN restaurants r ON r.id = i.restaurant_id
      WHERE i.token_hash = $1 AND r.deleted_at IS NULL`,
    [hashRestaurantInviteToken(token)]
  );
  const invitation = rows[0];
  const state = getRestaurantInviteState(invitation);
  if (state !== 'active') throw invitationError(state);
  res.json({
    restaurant: {
      name: invitation.restaurant_name,
      legalName: invitation.legal_name || '',
      managerName: invitation.manager_name || '',
      email: invitation.email || '',
      phone: invitation.phone || '',
      address: invitation.address || '',
      siret: invitation.siret || '',
    },
    expiresAt: invitation.expires_at,
  });
}));

const completionSchema = z.object({
  legalName: z.string().trim().min(1, 'La raison sociale est requise.').max(200),
  managerName: z.string().trim().min(1, 'Le nom du responsable est requis.').max(160),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(8).max(40),
  address: z.string().trim().min(5).max(500),
  siret: z.string().max(30),
  password: z.string().min(12, 'Le mot de passe doit contenir au moins 12 caractères.').max(128),
  acceptTerms: z.literal(true),
  certify: z.literal(true),
  certifyHygiene: z.literal(true),
});

/** POST /api/restaurant-invitations/:token/complete — crée le compte lié. */
router.post('/restaurant-invitations/:token/complete', asyncHandler(async (req, res) => {
  const token = tokenSchema.parse(req.params.token);
  const data = completionSchema.parse(req.body);
  const siret = cleanSiret(data.siret);
  if (!isValidSiret(siret)) return res.status(400).json({ error: 'Numéro SIRET invalide (14 chiffres, clé de contrôle incorrecte).' });
  if (data.phone.replace(/\D/g, '').length < 9) return res.status(400).json({ error: 'Numéro de téléphone invalide.' });

  const cleanEmail = data.email.toLowerCase();
  const tokenHash = hashRestaurantInviteToken(token);
  const client = await pool.connect();
  let restaurantName;

  try {
    await client.query('BEGIN');
    const { rows: [invitation] } = await client.query(
      `SELECT i.*, r.name AS restaurant_name
         FROM restaurant_onboarding_invites i
         JOIN restaurants r ON r.id = i.restaurant_id
        WHERE i.token_hash = $1 AND r.deleted_at IS NULL
        FOR UPDATE OF i, r`,
      [tokenHash]
    );
    const state = getRestaurantInviteState(invitation);
    if (state !== 'active') throw invitationError(state);
    restaurantName = invitation.restaurant_name;

    // Un même client PostgreSQL transactionnel ne doit pas exécuter plusieurs
    // requêtes simultanément. Les contrôles restent séquentiels et atomiques.
    const emailOwner = await client.query('SELECT id FROM users WHERE email = $1 LIMIT 1', [cleanEmail]);
    const restaurantAccount = await client.query("SELECT id FROM users WHERE role = 'restaurant' AND restaurant_id = $1 LIMIT 1", [invitation.restaurant_id]);
    const siretOwner = await client.query("SELECT id FROM restaurants WHERE siret = $1 AND id <> $2 AND siret <> '' LIMIT 1", [siret, invitation.restaurant_id]);
    if (emailOwner.rows[0]) {
      const error = new Error('Un compte utilise déjà cette adresse e-mail.');
      error.status = 409;
      throw error;
    }
    if (restaurantAccount.rows[0]) {
      const error = new Error('Un compte restaurateur est déjà lié à cet établissement.');
      error.status = 409;
      throw error;
    }
    if (siretOwner.rows[0]) {
      const error = new Error('Ce SIRET est déjà associé à un autre établissement Livrici.');
      error.status = 409;
      throw error;
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    await client.query(
      `UPDATE restaurants SET legal_name = $1, manager_name = $2, email = $3,
          phone = $4, address = $5, siret = $6, onboarding_completed_at = now(),
          terms_accepted_at = now(), hygiene_certified_at = now(), legal_version = $7,
          updated_at = now()
        WHERE id = $8`,
      [data.legalName, data.managerName, cleanEmail, data.phone, data.address, siret, LEGAL_VERSION, invitation.restaurant_id]
    );
    await client.query(
      `INSERT INTO users
         (role, name, email, password_hash, restaurant_id, terms_accepted_at,
          privacy_accepted_at, legal_version, password_login_enabled)
       VALUES ('restaurant', $1, $2, $3, $4, now(), now(), $5, true)`,
      [data.managerName, cleanEmail, passwordHash, invitation.restaurant_id, LEGAL_VERSION]
    );
    await client.query(
      'UPDATE restaurant_onboarding_invites SET used_at = now() WHERE id = $1',
      [invitation.id]
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  sendRestaurantAccountReady(cleanEmail, data.managerName, restaurantName).catch(() => {});
  res.status(201).json({ ok: true, restaurantName, email: cleanEmail });
}));

export default router;
