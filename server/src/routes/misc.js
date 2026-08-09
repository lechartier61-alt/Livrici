import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';
import { isValidSiret, cleanSiret } from '../services/siret.js';
import { randomBytes } from 'node:crypto';
import { sendTestEmail, verifyMailerConnection } from '../services/mailer.js';
import { getReleaseReadiness } from '../services/releaseReadiness.js';

const router = Router();

// ═══ AVIS ═══════════════════════════════════════════════════════
function mapReview(r, viewer = null) {
  const canSeeIdentity = viewer?.role === 'admin'
    || (viewer?.role === 'restaurant' && viewer.restaurantId === r.restaurant_id)
    || (viewer?.role === 'client' && r.customer_id === viewer.id);
  const nameParts = String(r.customer_name || 'Client').trim().split(/\s+/).filter(Boolean);
  const publicName = nameParts.length > 1 ? `${nameParts[0]} ${nameParts.at(-1).charAt(0).toUpperCase()}.` : (nameParts[0] || 'Client');
  const result = {
    id: r.id, restaurantId: r.restaurant_id,
    courierRating: r.courier_rating || null,
    restaurantName: r.restaurant_name,
    customerName: canSeeIdentity ? r.customer_name : publicName, rating: r.rating, text: r.text,
    reply: r.reply || '',
    replyAt: r.reply_at || null,
    createdAt: r.created_at,
  };
  if (viewer?.role === 'admin' || (viewer?.role === 'client' && r.customer_id === viewer.id)) result.orderId = r.order_id;
  return result;
}

/** PATCH /api/reviews/:id/reply — le restaurateur répond publiquement (son resto uniquement) */
router.patch('/reviews/:id/reply', requireRole('restaurant'), asyncHandler(async (req, res) => {
  const reply = String(req.body?.reply || '').trim().slice(0, 600);
  const { rows: cur } = await pool.query('SELECT * FROM reviews WHERE id = $1', [req.params.id]);
  const review = cur[0];
  if (!review) return res.status(404).json({ error: 'Avis introuvable.' });
  if (req.user.role === 'restaurant' && review.restaurant_id !== req.user.restaurantId) {
    return res.status(403).json({ error: 'Cet avis concerne un autre restaurant.' });
  }
  const { rows } = await pool.query(
    `UPDATE reviews SET reply = $1, reply_at = CASE WHEN $1 = '' THEN NULL ELSE now() END WHERE id = $2 RETURNING *`,
    [reply, req.params.id]
  );
  res.json(mapReview(rows[0]));
}));

/** GET /api/reviews?restaurantId=... — public */
router.get('/reviews', asyncHandler(async (req, res) => {
  const restaurantId = req.query.restaurantId
    ? z.string().uuid().parse(String(req.query.restaurantId))
    : '';
  const q = restaurantId
    ? ['SELECT * FROM reviews WHERE restaurant_id = $1 ORDER BY created_at DESC', [restaurantId]]
    : ['SELECT * FROM reviews ORDER BY created_at DESC', []];
  const { rows } = await pool.query(...q);
  res.json(rows.map((row) => mapReview(row, req.user)));
}));

const reviewSchema = z.object({
  orderId: z.string().uuid(),
  courierRating: z.coerce.number().int().min(1).max(5).nullable().optional(),
  rating: z.coerce.number().int().min(1).max(5),
  text: z.string().trim().max(1_000).optional().default(''),
});

/** POST /api/reviews — client connecté */
router.post('/reviews', requireAuth, asyncHandler(async (req, res) => {
  let courierId = null;
  if (req.user.role !== 'client') {
    return res.status(403).json({ error: 'Seul un client peut déposer un avis.' });
  }
  const d = reviewSchema.parse(req.body);
  const { rows: orderRows } = await pool.query('SELECT * FROM orders WHERE id = $1', [d.orderId]);
  const order = orderRows[0];
  if (!order) return res.status(404).json({ error: 'Commande introuvable.' });
  if (order.customer_id !== req.user.id) return res.status(403).json({ error: 'Cette commande appartient à un autre client.' });
  if (!['Livrée', 'Déposée'].includes(order.status)) return res.status(400).json({ error: 'Une commande doit être livrée avant avis.' });
  const duplicate = await pool.query('SELECT id FROM reviews WHERE order_id = $1 AND customer_id = $2', [d.orderId, req.user.id]);
  courierId = order.courier_id || null;
  if (duplicate.rows[0]) return res.status(409).json({ error: 'Un avis existe déjà pour cette commande.' });
  const restaurantId = order.restaurant_id;
  const restaurantName = order.restaurant_name;
  const customerName = order.customer_name;

  const { rows } = await pool.query(
    `INSERT INTO reviews (order_id, restaurant_id, restaurant_name, customer_id, customer_name, rating, text, courier_id, courier_rating)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [d.orderId, restaurantId, restaurantName, req.user.id, customerName, d.rating, d.text, courierId, d.courierRating || null]
  );
  // Recalcule la note moyenne du restaurant
  await pool.query(
    `UPDATE restaurants SET rating = (
        SELECT ROUND(AVG(rating)::numeric, 1) FROM reviews WHERE restaurant_id = $1
     ) WHERE id = $1`,
    [restaurantId]
  );
  res.status(201).json(mapReview(rows[0], req.user));
}));

// ═══ CODES PROMO ════════════════════════════════════════════════
function mapPromo(p) {
  return {
    id: p.id, code: p.code, type: p.type, value: Number(p.value),
    maxUses: p.max_uses, usedCount: p.used_count, expiresAt: p.expires_at,
    active: p.active, createdAt: p.created_at,
    restaurantId: p.restaurant_id || null,
    restaurantName: p.restaurant_name || null, // via jointure (liste admin)
    oncePerClient: Boolean(p.once_per_client),
  };
}

/** GET /api/promos/validate?code=... — public */
router.get('/promos/validate', asyncHandler(async (req, res) => {
  const code = String(req.query.code || '').toUpperCase().trim();
  const restaurantId = req.query.restaurantId || null;
  if (!code) return res.status(400).json({ error: 'Code promo requis.' });
  const { rows } = await pool.query(
    `SELECT * FROM promo_codes WHERE code = $1 AND active = true
      AND (max_uses = 0 OR used_count < max_uses)
      AND (expires_at IS NULL OR expires_at >= CURRENT_DATE)
      AND (restaurant_id IS NULL OR restaurant_id = $2)`,
    [code, restaurantId]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Code invalide, expiré ou réservé à un autre restaurant.' });
  if (rows[0].once_per_client && !req.user?.id) {
    return res.status(401).json({ error: 'Connectez-vous pour utiliser ce code promo personnel.' });
  }
  if (rows[0].once_per_client && req.user?.id) {
    const used = await pool.query(
      `SELECT 1 FROM orders WHERE promo_code = $1 AND customer_id = $2 AND status <> 'Annulée' LIMIT 1`,
      [rows[0].code, req.user.id]
    );
    if (used.rows[0]) return res.status(409).json({ error: 'Vous avez déjà utilisé ce code.' });
  }
  res.json(mapPromo(rows[0]));
}));

/** GET /api/promos — admin */
router.get('/promos', requireRole('admin'), asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT p.*, r.name AS restaurant_name FROM promo_codes p
       LEFT JOIN restaurants r ON r.id = p.restaurant_id
      ORDER BY p.created_at DESC`);
  res.json(rows.map(mapPromo));
}));

const promoSchema = z.object({
  code: z.string().trim().min(1).max(50).regex(/^[A-Za-z0-9_-]+$/, 'Code promo invalide.'),
  type: z.enum(['percent', 'fixed']),
  value: z.coerce.number().positive().max(100_000),
  maxUses: z.coerce.number().int().min(0).default(0),
  expiresAt: z.iso.date().nullable().optional(),
  restaurantId: z.string().uuid().nullable().optional(), // null = tous les restaurants
  oncePerClient: z.coerce.boolean().optional().default(false),
});

/** POST /api/promos — admin */
router.post('/promos', requireRole('admin'), asyncHandler(async (req, res) => {
  const d = promoSchema.parse(req.body);
  if (d.type === 'percent' && d.value > 100) return res.status(400).json({ error: 'Une réduction en pourcentage ne peut pas dépasser 100 %.' });
  const { rows } = await pool.query(
    `INSERT INTO promo_codes (code, type, value, max_uses, expires_at, restaurant_id, once_per_client)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [d.code.toUpperCase().trim(), d.type, d.value, d.maxUses, d.expiresAt || null, d.restaurantId || null, d.oncePerClient]
  );
  res.status(201).json(mapPromo(rows[0]));
}));

/** DELETE /api/promos/:id — admin */
router.delete('/promos/:id', requireRole('admin'), asyncHandler(async (req, res) => {
  await pool.query('DELETE FROM promo_codes WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
}));

// ═══ CANDIDATURES ═══════════════════════════════════════════════
function mapApp(row) {
  return { ...row, createdAt: row.created_at, managerName: row.manager_name ?? undefined, termsAcceptedAt: row.terms_accepted_at, hygieneCertifiedAt: row.hygiene_certified_at ?? undefined, legalVersion: row.legal_version };
}

const LEGAL_VERSION = '2026-08-09';

/** POST /api/applications/restaurant — public */
router.post('/applications/restaurant', asyncHandler(async (req, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim();
  const managerName = String(b.managerName || '').trim();
  const email = String(b.email || '').trim().toLowerCase();
  const phone = String(b.phone || '').trim();
  const address = String(b.address || '').trim();
  const message = String(b.message || '').trim();
  const siret = cleanSiret(b.siret);

  if (!name) return res.status(400).json({ error: 'Le nom du restaurant est requis.' });
  if (name.length > 160 || managerName.length > 160 || email.length > 254 || phone.length > 40 || address.length > 500 || message.length > 2_000) return res.status(400).json({ error: 'Un ou plusieurs champs sont trop longs.' });
  if (!managerName) return res.status(400).json({ error: 'Le nom du responsable est requis.' });
  if (!/.+@.+\..+/.test(email)) return res.status(400).json({ error: 'Email de contact invalide.' });
  if (phone.replace(/\D/g, '').length < 9) return res.status(400).json({ error: 'Numéro de téléphone invalide.' });
  if (address.length < 5) return res.status(400).json({ error: 'L\'adresse de l\'établissement est requise.' });
  if (!isValidSiret(siret)) return res.status(400).json({ error: 'Numéro SIRET invalide (14 chiffres, clé de contrôle incorrecte).' });
  if (b.acceptTerms !== true || b.certify !== true) {
    return res.status(400).json({ error: 'Vous devez accepter les conditions générales et certifier vos informations.' });
  }
  if (b.certifyHygiene !== true) {
    return res.status(400).json({ error: 'Vous devez certifier la conformité de votre établissement aux normes d\'hygiène et de sécurité alimentaire.' });
  }

  const { rows } = await pool.query(
    `INSERT INTO restaurant_applications (name, manager_name, email, phone, address, message, siret, terms_accepted_at, hygiene_certified_at, legal_version)
     VALUES ($1,$2,$3,$4,$5,$6,$7, now(), now(), $8) RETURNING *`,
    [name, managerName, email, phone, address, message, siret, LEGAL_VERSION]
  );
  res.status(201).json(mapApp(rows[0]));
}));

/** POST /api/applications/courier — public */
router.post('/applications/courier', asyncHandler(async (req, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim();
  const email = String(b.email || '').trim().toLowerCase();
  const phone = String(b.phone || '').trim();
  const vehicle = String(b.vehicle || '').trim();
  const city = String(b.city || '').trim();
  const siret = cleanSiret(b.siret);

  if (!name) return res.status(400).json({ error: 'Votre nom complet est requis.' });
  if (name.length > 160 || email.length > 254 || phone.length > 40 || vehicle.length > 100 || city.length > 160) return res.status(400).json({ error: 'Un ou plusieurs champs sont trop longs.' });
  if (!/.+@.+\..+/.test(email)) return res.status(400).json({ error: 'Email invalide.' });
  if (phone.replace(/\D/g, '').length < 9) return res.status(400).json({ error: 'Numéro de téléphone invalide.' });
  if (!city) return res.status(400).json({ error: 'Votre ville / zone de livraison est requise.' });
  if (!isValidSiret(siret)) return res.status(400).json({ error: 'Numéro SIRET invalide (14 chiffres, clé de contrôle incorrecte). Il est délivré lors de la création de votre micro-entreprise.' });
  if (b.acceptTerms !== true || b.certify !== true) {
    return res.status(400).json({ error: 'Vous devez accepter les conditions générales et les attestations.' });
  }

  const { rows } = await pool.query(
    `INSERT INTO courier_applications (name, email, phone, vehicle, city, siret, terms_accepted_at, legal_version)
     VALUES ($1,$2,$3,$4,$5,$6, now(), $7) RETURNING *`,
    [name, email, phone, vehicle, city, siret, LEGAL_VERSION]
  );
  res.status(201).json(mapApp(rows[0]));
}));

/** GET /api/applications — admin */
router.get('/applications', requireRole('admin'), asyncHandler(async (req, res) => {
  const [r, c] = await Promise.all([
    pool.query('SELECT * FROM restaurant_applications ORDER BY created_at DESC'),
    pool.query('SELECT * FROM courier_applications ORDER BY created_at DESC'),
  ]);
  res.json({ restaurantApplications: r.rows, courierApplications: c.rows });
}));

const applicationStatusSchema = z.object({ status: z.enum(['Nouvelle', 'Acceptée', 'Refusée']) });

/** PATCH /api/applications/restaurant/:id — admin (accepter / refuser) */
router.patch('/applications/restaurant/:id', requireRole('admin'), asyncHandler(async (req, res) => {
  const { status } = applicationStatusSchema.parse(req.body);
  const { rows } = await pool.query(
    'UPDATE restaurant_applications SET status = $1 WHERE id = $2 RETURNING *',
    [status, req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Candidature introuvable.' });
  res.json(rows[0]);
}));

/** PATCH /api/applications/courier/:id — admin (accepter / refuser) */
router.patch('/applications/courier/:id', requireRole('admin'), asyncHandler(async (req, res) => {
  const { status } = applicationStatusSchema.parse(req.body);
  const { rows } = await pool.query(
    'UPDATE courier_applications SET status = $1 WHERE id = $2 RETURNING *',
    [status, req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Candidature introuvable.' });
  res.json(rows[0]);
}));

const restaurateurSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().email().max(254),
  password: z.string().min(8, 'Mot de passe : 8 caractères minimum.').max(128),
  restaurantId: z.string().uuid('Restaurant invalide.'),
});

/** POST /api/admin/restaurateur — admin crée un accès restaurateur lié à un restaurant */
router.post('/admin/restaurateur', requireRole('admin'), asyncHandler(async (req, res) => {
  const { name, email, password, restaurantId } = restaurateurSchema.parse(req.body);
  const resto = await pool.query('SELECT id, name FROM restaurants WHERE id = $1 AND deleted_at IS NULL', [restaurantId]);
  if (!resto.rows[0]) return res.status(404).json({ error: 'Restaurant introuvable.' });

  const cleanEmail = email.toLowerCase().trim();
  const exists = await pool.query('SELECT id FROM users WHERE email = $1', [cleanEmail]);
  if (exists.rows[0]) return res.status(409).json({ error: 'Un compte utilise déjà cet email.' });

  const hash = await bcrypt.hash(password, 12);
  const { rows } = await pool.query(
    `INSERT INTO users (role, name, email, password_hash, restaurant_id)
     VALUES ('restaurant', $1, $2, $3, $4)
     RETURNING id, role, name, email, restaurant_id`,
    [name, cleanEmail, hash, restaurantId]
  );
  const u = rows[0];
  res.status(201).json({ id: u.id, role: u.role, name: u.name, email: u.email, restaurantId: u.restaurant_id, restaurantName: resto.rows[0].name });
}));

/** POST /api/admin/driver — admin crée un accès livreur */
router.post('/admin/driver', requireRole('admin'), asyncHandler(async (req, res) => {
  const schema = z.object({ name: z.string().trim().min(1).max(120), email: z.string().email().max(254), password: z.string().min(8).max(128) });
  const { name, email, password } = schema.parse(req.body);
  const cleanEmail = email.toLowerCase().trim();
  const exists = await pool.query('SELECT id FROM users WHERE email = $1', [cleanEmail]);
  if (exists.rows[0]) return res.status(409).json({ error: 'Un compte utilise déjà cet email.' });
  const hash = await bcrypt.hash(password, 12);
  const { rows } = await pool.query(
    `INSERT INTO users (role, name, email, password_hash) VALUES ('driver', $1, $2, $3)
     RETURNING id, role, name, email`,
    [name, cleanEmail, hash]
  );
  res.status(201).json(rows[0]);
}));

/** DELETE /api/reviews/:id — modération (admin) */
router.delete('/reviews/:id', requireRole('admin'), asyncHandler(async (req, res) => {
  const { rows } = await pool.query('DELETE FROM reviews WHERE id = $1 RETURNING restaurant_id', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Avis introuvable.' });
  await pool.query(
    `UPDATE restaurants SET rating = COALESCE((SELECT ROUND(AVG(rating)::numeric, 1) FROM reviews WHERE restaurant_id = $1), 5) WHERE id = $1`,
    [rows[0].restaurant_id]
  );
  res.json({ ok: true });
}));

// ═══ SIGNALEMENTS ════════════════════════════════════════════════
const REPORT_CATEGORIES = ['Commande non reçue', 'Produit manquant ou endommagé', 'Problème de paiement', 'Comportement inapproprié', 'Avis inapproprié', 'Autre'];
function mapReport(r) {
  return { id: r.id, userId: r.user_id, userName: r.user_name, role: r.role, orderCode: r.order_code, category: r.category, message: r.message, status: r.status, createdAt: r.created_at, resolvedAt: r.resolved_at };
}

/** POST /api/reports — tout utilisateur connecté signale un problème */
router.post('/reports', requireAuth, asyncHandler(async (req, res) => {
  const schema = z.object({
    category: z.enum(REPORT_CATEGORIES),
    message: z.string().min(5).max(2000),
    orderCode: z.string().max(30).optional().default(''),
  });
  const d = schema.parse(req.body);
  const orderCode = d.orderCode.trim().toUpperCase();
  if (orderCode) {
    const { rows: orders } = await pool.query('SELECT customer_id, restaurant_id, courier_id FROM orders WHERE code = $1', [orderCode]);
    const order = orders[0];
    const allowed = req.user.role === 'admin' || (order && (
      order.customer_id === req.user.id
      || (req.user.role === 'restaurant' && order.restaurant_id === req.user.restaurantId)
      || (req.user.role === 'driver' && order.courier_id === req.user.id)
    ));
    if (!allowed) return res.status(403).json({ error: 'Cette commande n’est pas accessible depuis votre compte.' });
  }
  const { rows: u } = await pool.query('SELECT name FROM users WHERE id = $1', [req.user.id]);
  const { rows } = await pool.query(
    `INSERT INTO reports (user_id, user_name, role, order_code, category, message)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [req.user.id, u[0]?.name || '', req.user.role, orderCode, d.category, d.message]
  );
  res.status(201).json(mapReport(rows[0]));
}));

/** GET /api/reports — admin */
router.get('/reports', requireRole('admin'), asyncHandler(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM reports ORDER BY (status = \'Nouveau\') DESC, created_at DESC LIMIT 200');
  res.json(rows.map(mapReport));
}));

/** PATCH /api/reports/:id — admin marque traité / rouvre */
router.patch('/reports/:id', requireRole('admin'), asyncHandler(async (req, res) => {
  const { status } = z.object({ status: z.enum(['Nouveau', 'Résolu']) }).parse(req.body);
  const { rows } = await pool.query(
    `UPDATE reports SET status = $1, resolved_at = CASE WHEN $1 = 'Résolu' THEN now() ELSE NULL END WHERE id = $2 RETURNING *`,
    [status, req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Signalement introuvable.' });
  res.json(mapReport(rows[0]));
}));

// ═══ GESTION DES UTILISATEURS (admin) ═════════════════════════════
/** GET /api/admin/users?query=&role= — liste/recherche avec indicateurs métier */
router.get('/admin/users', requireRole('admin'), asyncHandler(async (req, res) => {
  const q = String(req.query.query || '').trim().toLowerCase().slice(0, 120);
  const role = z.enum(['', 'admin', 'client', 'restaurant', 'driver']).parse(String(req.query.role || '').trim());
  const params = [];
  let where = 'WHERE 1=1';
  if (role) { params.push(role); where += ` AND u.role = $${params.length}`; }
  if (q) { params.push(`%${q}%`); where += ` AND (LOWER(u.name) LIKE $${params.length} OR LOWER(u.email) LIKE $${params.length} OR LOWER(COALESCE(r.name, '')) LIKE $${params.length})`; }
  const { rows } = await pool.query(
    `SELECT u.id, u.role, u.name, u.email, u.blocked, u.restaurant_id, u.created_at,
            u.payouts_enabled, u.stripe_account_id, u.is_super_driver,
            u.last_login_at, u.last_activity_at,
            (u.driver_online AND u.driver_last_seen_at > now() - interval '2 minutes') AS driver_online,
            u.driver_last_seen_at, r.name AS restaurant_name,
            COALESCE(k.total_orders, 0)::int AS total_orders,
            COALESCE(k.completed_orders, 0)::int AS completed_orders,
            COALESCE(k.active_orders, 0)::int AS active_orders,
            COALESCE(k.canceled_orders, 0)::int AS canceled_orders,
            COALESCE(k.business_total, 0)::numeric AS business_total
       FROM users u
       LEFT JOIN restaurants r ON r.id = u.restaurant_id
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS total_orders,
                COUNT(*) FILTER (WHERE o.status IN ('Livrée','Déposée'))::int AS completed_orders,
                COUNT(*) FILTER (WHERE o.status NOT IN ('Livrée','Déposée','Annulée'))::int AS active_orders,
                COUNT(*) FILTER (WHERE o.status = 'Annulée')::int AS canceled_orders,
                COALESCE(SUM(CASE WHEN o.status IN ('Livrée','Déposée') THEN
                  CASE
                    WHEN u.role = 'driver' THEN o.courier_fee
                    WHEN u.role = 'restaurant' THEN GREATEST(o.subtotal - o.commission, 0)
                    WHEN u.role = 'client' THEN o.total
                    ELSE 0
                  END
                ELSE 0 END), 0) AS business_total
           FROM orders o
          WHERE (u.role = 'driver' AND o.courier_id = u.id)
             OR (u.role = 'restaurant' AND o.restaurant_id = u.restaurant_id)
             OR (u.role = 'client' AND o.customer_id = u.id)
       ) k ON u.role IN ('driver','restaurant','client')
       ${where}
      ORDER BY COALESCE(u.last_activity_at, u.last_login_at, u.created_at) DESC LIMIT 100`,
    params
  );
  res.json(rows.map((u) => ({
    id: u.id,
    role: u.role,
    name: u.name,
    email: u.email,
    blocked: Boolean(u.blocked),
    restaurantId: u.restaurant_id,
    restaurantName: u.restaurant_name || null,
    createdAt: u.created_at,
    lastLoginAt: u.last_login_at || null,
    lastActivityAt: u.last_activity_at || null,
    payoutsEnabled: Boolean(u.payouts_enabled),
    hasStripeAccount: Boolean(u.stripe_account_id),
    isSuperDriver: Boolean(u.is_super_driver),
    driverOnline: Boolean(u.driver_online),
    driverLastSeenAt: u.driver_last_seen_at || null,
    totalOrders: Number(u.total_orders || 0),
    completedOrders: Number(u.completed_orders || 0),
    activeOrders: Number(u.active_orders || 0),
    canceledOrders: Number(u.canceled_orders || 0),
    businessTotal: Number(u.business_total || 0),
  })));
}));

/** PATCH /api/admin/users/:id/super-driver — active le bonus de 1,50 € par course. */
router.patch('/admin/users/:id/super-driver', requireRole('admin'), asyncHandler(async (req, res) => {
  const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
  const { rows } = await pool.query(
    `UPDATE users SET is_super_driver = $1 WHERE id = $2 AND role = 'driver'
     RETURNING id, is_super_driver`,
    [enabled, req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Livreur introuvable.' });
  res.json({ id: rows[0].id, isSuperDriver: Boolean(rows[0].is_super_driver) });
}));


/** PATCH /api/admin/users/:id/driver-offline — coupe immédiatement la disponibilité. */
router.patch('/admin/users/:id/driver-offline', requireRole('admin'), asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE users SET driver_online = false, driver_last_seen_at = now(), driver_last_lat = NULL, driver_last_lng = NULL
      WHERE id = $1 AND role = 'driver'
      RETURNING id`,
    [req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Livreur introuvable.' });
  res.json({ id: rows[0].id, driverOnline: false });
}));

/** PATCH /api/admin/users/:id/block — bloquer / débloquer (jamais un admin) */
/** GET /api/admin/activity — dernières actions métier déjà journalisées sur les commandes. */
router.get('/admin/activity', requireRole('admin'), asyncHandler(async (req, res) => {
  const limit = z.coerce.number().int().min(1).max(50).catch(20).parse(req.query.limit || 20);
  const { rows } = await pool.query(
    `SELECT oe.id, oe.actor_user_id, oe.actor_role, oe.event_type, oe.from_status, oe.to_status,
            oe.message, oe.created_at, o.id AS order_id, o.code AS order_code,
            COALESCE(u.name, CASE WHEN oe.actor_role = 'system' THEN 'Système' ELSE 'Compte supprimé' END) AS actor_name
       FROM order_events oe
       JOIN orders o ON o.id = oe.order_id
       LEFT JOIN users u ON u.id = oe.actor_user_id
      ORDER BY oe.created_at DESC, oe.id DESC
      LIMIT $1`,
    [limit]
  );
  res.json(rows.map((event) => ({
    id: event.id,
    actorUserId: event.actor_user_id || null,
    actorRole: event.actor_role,
    actorName: event.actor_name,
    type: event.event_type,
    fromStatus: event.from_status || null,
    toStatus: event.to_status || null,
    message: event.message || '',
    orderId: event.order_id,
    orderCode: event.order_code,
    createdAt: event.created_at,
  })));
}));

router.patch('/admin/users/:id/block', requireRole('admin'), asyncHandler(async (req, res) => {
  const { blocked } = z.object({ blocked: z.boolean() }).parse(req.body);
  const { rows: target } = await pool.query('SELECT id, role FROM users WHERE id = $1', [req.params.id]);
  if (!target[0]) return res.status(404).json({ error: 'Utilisateur introuvable.' });
  if (target[0].role === 'admin') return res.status(403).json({ error: 'Impossible de bloquer un administrateur.' });
  const { rows } = await pool.query('UPDATE users SET blocked = $1, driver_online = CASE WHEN $1 THEN false ELSE driver_online END, driver_last_lat = CASE WHEN $1 THEN NULL ELSE driver_last_lat END, driver_last_lng = CASE WHEN $1 THEN NULL ELSE driver_last_lng END, session_version = session_version + 1 WHERE id = $2 RETURNING id, blocked', [blocked, req.params.id]);
  res.json({ id: rows[0].id, blocked: rows[0].blocked });
}));

/** PATCH /api/admin/users/:id/reset-password — mot de passe provisoire (jamais un admin) */
router.patch('/admin/users/:id/reset-password', requireRole('admin'), asyncHandler(async (req, res) => {
  const { rows: target } = await pool.query('SELECT id, role, name FROM users WHERE id = $1', [req.params.id]);
  if (!target[0]) return res.status(404).json({ error: 'Utilisateur introuvable.' });
  if (target[0].role === 'admin') return res.status(403).json({ error: 'Impossible de réinitialiser le mot de passe d\'un administrateur (utilisez « mot de passe oublié »).' });
  const tempPassword = randomBytes(9).toString('base64url'); // 12 caractères lisibles
  const hash = await bcrypt.hash(tempPassword, 12);
  await pool.query('UPDATE users SET password_hash = $1, password_login_enabled = true, session_version = session_version + 1 WHERE id = $2', [hash, req.params.id]);
  res.json({ tempPassword, name: target[0].name });
}));

// ═══ CONTRÔLE DE SORTIE OFFICIELLE ═══════════════════════════════
router.get('/admin/release-readiness', requireRole('admin'), asyncHandler(async (_req, res) => {
  const configuration = getReleaseReadiness(process.env);
  const { rows } = await pool.query(
    `SELECT id, name, active, coming_soon, menu
       FROM restaurants
      WHERE active = true AND coming_soon = false
      ORDER BY name`
  );

  const restaurants = [];
  const totals = {
    restaurants: rows.length,
    products: 0,
    emptyCategories: 0,
    missingDescriptions: 0,
    missingImages: 0,
    externalImages: 0,
    allergensToReview: 0,
  };
  for (const restaurant of rows) {
    const issues = { emptyCategories: 0, missingDescriptions: 0, missingImages: 0, externalImages: 0, allergensToReview: 0 };
    const menu = Array.isArray(restaurant.menu) ? restaurant.menu : [];
    for (const category of menu) {
      const products = Array.isArray(category?.products) ? category.products : [];
      if (!products.length) issues.emptyCategories += 1;
      for (const product of products) {
        totals.products += 1;
        if (!String(product?.description || '').trim()) issues.missingDescriptions += 1;
        const image = String(product?.imageUrl || product?.image || '').trim();
        if (!image) issues.missingImages += 1;
        if (/^https?:\/\//i.test(image) && !/livrici\.(?:com|fr)/i.test(image)) issues.externalImages += 1;
        if (product?.allergensReviewed !== true) issues.allergensToReview += 1;
      }
    }
    for (const key of Object.keys(issues)) totals[key] += issues[key];
    restaurants.push({ id: restaurant.id, name: restaurant.name, ...issues });
  }

  const catalogReady = totals.emptyCategories === 0
    && totals.missingDescriptions === 0
    && totals.missingImages === 0
    && totals.allergensToReview === 0;
  res.json({
    officialRelease: configuration.officialRelease,
    configurationReady: configuration.ready,
    checks: configuration.checks.map(({ key, ok, message, level }) => ({ key, ok, message, level })),
    catalogReady,
    totals,
    restaurants,
    ready: configuration.ready && catalogReady,
  });
}));

// ═══ E-MAILS AUTOMATIQUES ═══════════════════════════════════════
/** GET /api/admin/email/status — vérifie la connexion sans révéler les secrets SMTP. */
router.get('/admin/email/status', requireRole('admin'), asyncHandler(async (_req, res) => {
  const diagnostic = await verifyMailerConnection();
  res.json(diagnostic);
}));

/** POST /api/admin/email/test — envoie un e-mail réel à l'adresse choisie par l'admin. */
router.post('/admin/email/test', requireRole('admin'), asyncHandler(async (req, res) => {
  const { email } = z.object({ email: z.string().trim().email().max(254) }).parse(req.body);
  const diagnostic = await verifyMailerConnection();
  if (!diagnostic.ok) {
    return res.status(503).json({ error: diagnostic.message, diagnostic });
  }
  const result = await sendTestEmail(email);
  if (result?.error) return res.status(502).json({ error: `L'envoi SMTP a échoué : ${result.error}` });
  if (result?.skipped || result?.mocked) return res.status(503).json({ error: 'L’e-mail de test n’a pas été envoyé.' });
  res.json({ ok: true, message: `E-mail de test envoyé à ${email}.` });
}));

// ═══ PARAMÈTRES ═════════════════════════════════════════════════
/** GET /api/settings — public */
router.get('/settings', asyncHandler(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM settings WHERE id = 1');
  const s = rows[0];
  const response = { city: s.city, defaultAddress: s.default_address, deliveryFee: Number(s.delivery_fee), platformOpen: s.platform_open, maintenanceMode: Boolean(s.maintenance_mode), maintenanceTitle: s.maintenance_title || 'Livrici est momentanément indisponible', maintenanceMessage: s.maintenance_message || 'Suite à un problème technique, notre service est temporairement indisponible. Notre équipe travaille activement pour rétablir la situation au plus vite.', heroMediaUrl: s.hero_media_url || '', heroMediaType: s.hero_media_type || '', heroMobileMediaUrl: s.hero_mobile_media_url || '', heroMobileMediaType: s.hero_mobile_media_type || '', serviceFee: Number(s.service_fee || 0), deliveryCities: s.delivery_cities || [] };
  if (req.user?.role === 'admin') response.commissionRate = Number(s.commission_rate || 0);
  res.json(response);
}));

/** PATCH /api/settings — admin */
router.patch('/settings', requireRole('admin'), asyncHandler(async (req, res) => {
  const schema = z.object({
    city: z.string().trim().min(1).max(120).optional(),
    defaultAddress: z.string().trim().max(500).optional(),
    deliveryFee: z.coerce.number().min(0).max(1_000).optional(),
    platformOpen: z.boolean().optional(),
    maintenanceMode: z.boolean().optional(),
    maintenanceTitle: z.string().trim().min(3).max(160).optional(),
    maintenanceMessage: z.string().trim().min(10).max(1_000).optional(),
    heroMediaUrl: z.string().max(2_000).optional(),
    heroMediaType: z.string().max(100).optional(),
    heroMobileMediaUrl: z.string().max(2_000).optional(),
    heroMobileMediaType: z.string().max(100).optional(),
    commissionRate: z.coerce.number().min(0).max(50).optional(),
    serviceFee: z.coerce.number().min(0).max(100).optional(),
    deliveryCities: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
  });
  const { city, defaultAddress, deliveryFee, platformOpen, maintenanceMode, maintenanceTitle, maintenanceMessage, heroMediaUrl, heroMediaType, heroMobileMediaUrl, heroMobileMediaType, commissionRate, serviceFee, deliveryCities } = schema.parse(req.body);
  const cleanCities = Array.isArray(deliveryCities) ? deliveryCities.map((c) => String(c).trim()).filter(Boolean).slice(0, 50) : null;
  const { rows } = await pool.query(
    `UPDATE settings SET
        city = COALESCE($1, city),
        default_address = COALESCE($2, default_address),
        delivery_fee = COALESCE($3, delivery_fee),
        platform_open = COALESCE($4, platform_open),
        hero_media_url = COALESCE($5, hero_media_url),
        hero_media_type = COALESCE($6, hero_media_type),
        hero_mobile_media_url = COALESCE($7, hero_mobile_media_url),
        hero_mobile_media_type = COALESCE($8, hero_mobile_media_type),
        commission_rate = COALESCE($9, commission_rate),
        service_fee     = COALESCE($10, service_fee),
        delivery_cities = COALESCE($11::jsonb, delivery_cities),
        maintenance_mode = COALESCE($12, maintenance_mode),
        maintenance_title = COALESCE($13, maintenance_title),
        maintenance_message = COALESCE($14, maintenance_message)
     WHERE id = 1 RETURNING *`,
    [city, defaultAddress, deliveryFee, platformOpen,
     heroMediaUrl === undefined ? null : heroMediaUrl,
     heroMediaType === undefined ? null : heroMediaType,
     heroMobileMediaUrl === undefined ? null : heroMobileMediaUrl,
     heroMobileMediaType === undefined ? null : heroMobileMediaType,
     commissionRate ?? null, serviceFee ?? null,
     cleanCities ? JSON.stringify(cleanCities) : null,
     maintenanceMode ?? null,
     maintenanceTitle ?? null,
     maintenanceMessage ?? null]
  );
  const s = rows[0];
  res.json({ city: s.city, defaultAddress: s.default_address, deliveryFee: Number(s.delivery_fee), platformOpen: s.platform_open, maintenanceMode: Boolean(s.maintenance_mode), maintenanceTitle: s.maintenance_title || 'Livrici est momentanément indisponible', maintenanceMessage: s.maintenance_message || 'Suite à un problème technique, notre service est temporairement indisponible. Notre équipe travaille activement pour rétablir la situation au plus vite.', heroMediaUrl: s.hero_media_url || '', heroMediaType: s.hero_media_type || '', heroMobileMediaUrl: s.hero_mobile_media_url || '', heroMobileMediaType: s.hero_mobile_media_type || '', commissionRate: Number(s.commission_rate || 0), serviceFee: Number(s.service_fee || 0), deliveryCities: s.delivery_cities || [] });
}));

export default router;
