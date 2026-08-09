import { Router } from 'express';
import { pool } from '../db/pool.js';
import { asyncHandler } from '../middleware/error.js';
import { requireRole } from '../middleware/auth.js';
import { computeServerItems } from '../services/pricing.js';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { isOpenNow } from '../services/hours.js';
import { addressMatchesDeliveryCities } from '../services/address.js';
import { getDriverAvailability } from '../services/driverAvailability.js';
import { calculateRestaurantPayoutCents } from '../services/commission.js';

// ─────────────────────────────────────────────────────────────────────────────
//  Paiement Stripe — chargé dynamiquement seulement si STRIPE_SECRET_KEY existe.
//  Sans clé : mode démo, la commande est créée sans paiement réel.
// ─────────────────────────────────────────────────────────────────────────────

const router = Router();
const STRIPE_KEY = process.env.STRIPE_SECRET_KEY;
const STRIPE_PUBLISHABLE_KEY = process.env.STRIPE_PUBLISHABLE_KEY || '';
let stripe = null;

if (STRIPE_KEY) {
  const Stripe = (await import('stripe')).default;
  stripe = new Stripe(STRIPE_KEY);
}
if (process.env.NODE_ENV === 'production' && Boolean(STRIPE_KEY) !== Boolean(STRIPE_PUBLISHABLE_KEY)) {
  throw new Error('STRIPE_SECRET_KEY et STRIPE_PUBLISHABLE_KEY doivent être configurées ensemble.');
}
if (process.env.NODE_ENV === 'production' && STRIPE_KEY) {
  const secretMode = STRIPE_KEY.match(/^sk_(test|live)_/)?.[1];
  const publicMode = STRIPE_PUBLISHABLE_KEY.match(/^pk_(test|live)_/)?.[1];
  if (!secretMode || !publicMode || secretMode !== publicMode) {
    throw new Error('Les clés Stripe doivent être valides et appartenir au même mode (test ou live).');
  }
}

/**
 * POST /api/payment/intent
 * Crée une intention de paiement avec un montant RECALCULÉ SERVEUR.
 * Le client ne fournit que les items + restaurant ; jamais le montant final.
 */
const intentSchema = z.object({
  restaurantId: z.string().uuid(),
  items: z.array(z.object({
    id: z.string().min(1).max(120), qty: z.coerce.number().int().min(1).max(99),
    selectedOptions: z.array(z.any()).max(50).optional().default([]), lineId: z.string().max(120).optional(),
  }).passthrough()).min(1).max(200),
  mode: z.enum(['delivery', 'pickup']).default('delivery'),
  promoCode: z.string().trim().max(50).optional().nullable(),
  tip: z.coerce.number().min(0).max(1_000).default(0),
  address: z.string().trim().max(500).optional().default(''),
  scheduledFor: z.string().datetime().optional().nullable(),
});

router.post('/intent', asyncHandler(async (req, res) => {
  const { restaurantId, items, mode, promoCode, tip, address, scheduledFor } = intentSchema.parse(req.body);

  const { rows } = await pool.query('SELECT * FROM restaurants WHERE id = $1 AND deleted_at IS NULL', [restaurantId]);
  const restaurant = rows[0];
  if (!restaurant) return res.status(404).json({ error: 'Restaurant introuvable.' });
  if (!restaurant.active || restaurant.coming_soon) return res.status(400).json({ error: 'Ce restaurant n’accepte pas de commandes.' });

  const { rows: setRows } = await pool.query('SELECT service_fee, delivery_cities, platform_open, maintenance_mode FROM settings WHERE id = 1');
  const settings = setRows[0] || {};
  if (settings.maintenance_mode === true) return res.status(503).json({ error: 'Livrici est en maintenance. Le paiement est temporairement suspendu.' });
  if (settings.platform_open === false) return res.status(503).json({ error: 'Livrici est temporairement fermé.' });

  if (mode === 'delivery') {
    if (address.length < 5) return res.status(400).json({ error: 'Adresse de livraison requise.' });
    const cities = Array.isArray(settings.delivery_cities) ? settings.delivery_cities : [];
    if (cities.length) {
      if (!addressMatchesDeliveryCities(address, cities)) {
        return res.status(400).json({ error: `Adresse hors zone de livraison. Nous livrons à : ${cities.join(', ')}.` });
      }
    }
    const availability = await getDriverAvailability();
    if (!availability.available) {
      return res.status(409).json({
        error: 'Aucun livreur n’est disponible pour le moment. Votre panier est conservé : réessayez dès qu’un livreur se met en ligne.',
        code: 'NO_DRIVER_AVAILABLE',
      });
    }
  }

  const when = scheduledFor ? new Date(scheduledFor) : new Date();
  if (scheduledFor && (when.getTime() < Date.now() - 60_000 || when.getTime() > Date.now() + 30 * 86400000)) {
    return res.status(400).json({ error: 'Créneau de commande invalide.' });
  }
  if (!isOpenNow(restaurant, when)) {
    return res.status(400).json({ error: scheduledFor ? 'Le restaurant est fermé au créneau choisi.' : 'Ce restaurant est fermé pour le moment.' });
  }

  // Recalcul serveur (même logique que la création de commande) — prix client ignoré
  const { subtotal } = computeServerItems(restaurant, items);
  const minimum = Number(restaurant.min_order || 0);
  if (minimum > 0 && subtotal < minimum) {
    return res.status(400).json({ error: `Minimum de commande : ${minimum.toFixed(2)} €.` });
  }
  const delivery = mode === 'delivery' && subtotal > 0 ? Number(restaurant.delivery_fee) : 0;

  let discount = 0;
  if (promoCode) {
    const { rows: pr } = await pool.query(
      `SELECT * FROM promo_codes WHERE code = $1 AND active = true
        AND (max_uses = 0 OR used_count < max_uses)
        AND (expires_at IS NULL OR expires_at >= CURRENT_DATE)
        AND (restaurant_id IS NULL OR restaurant_id = $2)`,
      [String(promoCode).toUpperCase().trim(), restaurantId]
    );
    if (pr[0]) {
      if (pr[0].once_per_client && !req.user?.id) {
        return res.status(401).json({ error: 'Connectez-vous pour utiliser ce code promo personnel.' });
      }
      if (pr[0].once_per_client && req.user?.id) {
        const used = await pool.query(
          `SELECT 1 FROM orders WHERE promo_code = $1 AND customer_id = $2 AND status <> 'Annulée' LIMIT 1`,
          [pr[0].code, req.user.id]
        );
        if (used.rows[0]) return res.status(409).json({ error: 'Vous avez déjà utilisé ce code promo.' });
      }
      discount = pr[0].type === 'percent'
        ? Math.round(subtotal * Number(pr[0].value) / 100 * 100) / 100
        : Math.min(Number(pr[0].value), subtotal);
    }
  }
  const safeTip = Math.round(Math.max(0, Math.min(1000, Number(tip) || 0)) * 100) / 100;
  const serviceFee = Math.round(Math.max(0, Number(settings.service_fee || 0)) * 100) / 100;
  const total = Math.max(0, subtotal + delivery - discount) + (mode === 'delivery' ? safeTip : 0) + serviceFee;
  const amountCents = Math.round(total * 100);
  if (amountCents < 50) return res.status(400).json({ error: 'Le montant minimum pour un paiement par carte est de 0,50 €.' });

  // Mode démo si Stripe non configuré
  if (!stripe) {
    return res.json({
      mocked: true,
      amount: total,
      breakdown: { subtotal, delivery, discount, tip: mode === 'delivery' ? safeTip : 0, serviceFee, total },
      clientSecret: null,
      message: 'Stripe non configuré — paiement simulé. Définir STRIPE_SECRET_KEY pour activer.',
    });
  }

  const checkoutToken = randomBytes(24).toString('base64url');
  const intent = await stripe.paymentIntents.create({
    amount: amountCents,
    currency: 'eur',
    automatic_payment_methods: { enabled: true },
    metadata: {
      restaurantId: String(restaurantId),
      mode: String(mode),
      checkoutToken,
      userId: req.user?.id ? String(req.user.id) : 'guest',
    },
  });
  try {
    const tokenHash = createHash('sha256').update(checkoutToken).digest('hex');
    await pool.query(
      `INSERT INTO payment_checkouts (payment_intent_id, checkout_token_hash, user_id, restaurant_id, amount_cents)
       VALUES ($1,$2,$3,$4,$5)`,
      [intent.id, tokenHash, req.user?.id || null, restaurantId, amountCents]
    );
  } catch (err) {
    await stripe.paymentIntents.cancel(intent.id).catch(() => {});
    throw err;
  }
  res.json({ clientSecret: intent.client_secret, amount: total, checkoutToken, breakdown: { subtotal, delivery, discount, tip: mode === 'delivery' ? safeTip : 0, serviceFee, total } });
}));

/** GET /api/payment/config — clé publique pour le front */
router.get('/config', (req, res) => {
  res.json({
    enabled: !!stripe && /^pk_(test|live)_/.test(STRIPE_PUBLISHABLE_KEY),
    publishableKey: STRIPE_PUBLISHABLE_KEY || null,
  });
});

/**
 * Vérifie AUPRÈS DE STRIPE qu'une intention de paiement est bien payée et
 * correspond au montant attendu (en centimes). Ne fait jamais confiance au client.
 * @returns {{ok: true} | {ok: false, error: string}}
 */
export async function verifyPaymentIntent(paymentIntentId, expectedCents, context = {}) {
  if (!stripe) return { ok: false, error: 'Paiement en ligne non configuré sur ce serveur.' };
  if (!paymentIntentId || typeof paymentIntentId !== 'string' || !paymentIntentId.startsWith('pi_')) {
    return { ok: false, error: 'Référence de paiement manquante ou invalide.' };
  }
  let intent;
  try {
    intent = await stripe.paymentIntents.retrieve(paymentIntentId);
  } catch {
    return { ok: false, error: 'Paiement introuvable auprès de Stripe.' };
  }
  if (intent.status !== 'succeeded') {
    return { ok: false, error: `Le paiement n'a pas abouti (statut : ${intent.status}).` };
  }
  if (intent.currency !== 'eur') return { ok: false, error: 'Devise de paiement inattendue.' };
  const received = intent.amount_received ?? intent.amount;
  if (received !== expectedCents) {
    return { ok: false, error: 'Le montant payé ne correspond pas au total de la commande.' };
  }
  if (context.restaurantId && intent.metadata?.restaurantId !== String(context.restaurantId)) {
    return { ok: false, error: 'Ce paiement ne correspond pas au restaurant choisi.' };
  }
  if (context.checkoutToken) {
    const actual = Buffer.from(String(intent.metadata?.checkoutToken || ''));
    const expected = Buffer.from(String(context.checkoutToken));
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      return { ok: false, error: 'Jeton de paiement invalide.' };
    }
  }
  if (context.userId && intent.metadata?.userId !== String(context.userId)) {
    return { ok: false, error: 'Ce paiement appartient à une autre session.' };
  }
  return { ok: true };
}

export function isStripeConfigured() { return !!stripe; }

function stripeId(value) {
  return typeof value === 'string' ? value : value?.id || null;
}

/**
 * Reprend les virements Connect déjà envoyés pour une commande. Cette fonction
 * est idempotente : les identifiants de reversal sont conservés en base.
 */
export async function reverseOrderTransfers(orderOrId, reason = 'refund') {
  if (!stripe) return { ok: false, error: 'Stripe non configuré.' };
  const id = typeof orderOrId === 'object' ? orderOrId?.id : orderOrId;
  if (!id) return { ok: false, error: 'Commande absente.' };
  const { rows } = await pool.query('SELECT * FROM orders WHERE id = $1', [id]);
  const order = rows[0];
  if (!order) return { ok: false, error: 'Commande introuvable.' };
  const errors = [];

  async function reverse(kind, transferId, reversalId) {
    if (!transferId || reversalId) return;
    try {
      const reversal = await stripe.transfers.createReversal(
        transferId,
        { metadata: { livrici_order_id: String(order.id), livrici_order_code: String(order.code), reason: String(reason).slice(0, 120) } },
        { idempotencyKey: `livrici-reversal-${kind}-${order.id}-${transferId}` }
      );
      const transferColumn = kind === 'restaurant' ? 'resto_transfer_id' : 'driver_transfer_id';
      const reversalColumn = kind === 'restaurant' ? 'resto_transfer_reversal_id' : 'driver_transfer_reversal_id';
      await pool.query(
        `UPDATE orders SET ${reversalColumn} = $1, ${transferColumn} = NULL,
          transfers_reversed_at = now(), transfer_reversal_reason = $2 WHERE id = $3`,
        [reversal.id, String(reason).slice(0, 500), order.id]
      );
    } catch (error) {
      if (error?.code === 'transfer_already_reversed') return;
      errors.push(`${kind} : ${error?.message || 'reversal impossible'}`);
    }
  }

  await reverse('restaurant', order.resto_transfer_id, order.resto_transfer_reversal_id);
  await reverse('driver', order.driver_transfer_id, order.driver_transfer_reversal_id);
  if (errors.length) {
    await pool.query(
      `UPDATE orders SET financial_hold = true, transfer_error = $1 WHERE id = $2`,
      [`Reprise des virements incomplète · ${errors.join(' · ')}`.slice(0, 1000), order.id]
    );
    return { ok: false, error: errors.join(' · ') };
  }
  return { ok: true };
}

/** Rembourse intégralement une intention de paiement puis reprend les virements Connect. */
export async function refundPaymentIntent(paymentIntentId, reason = 'refund') {
  if (!stripe) return { ok: false, error: 'Stripe non configuré.' };
  if (!paymentIntentId) return { ok: false, error: 'Référence de paiement absente.' };
  try {
    try {
      await stripe.refunds.create(
        { payment_intent: paymentIntentId, metadata: { livrici_reason: String(reason).slice(0, 120) } },
        { idempotencyKey: `livrici-refund-${paymentIntentId}` }
      );
    } catch (error) {
      if (error?.code !== 'charge_already_refunded') throw error;
    }
    await pool.query("UPDATE payment_checkouts SET status = 'refunded', updated_at = now() WHERE payment_intent_id = $1", [paymentIntentId]);
    const { rows } = await pool.query('SELECT id FROM orders WHERE payment_intent_id = $1 LIMIT 1', [paymentIntentId]);
    if (rows[0]) {
      await pool.query('UPDATE orders SET refunded = true, refund_error = NULL, financial_hold = true WHERE id = $1', [rows[0].id]);
      const reversal = await reverseOrderTransfers(rows[0].id, reason);
      if (!reversal.ok) return { ok: false, error: reversal.error };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Remboursement impossible.' };
  }
}

/** Rembourse un paiement abouti si aucune commande ne l'a finalement consommé. */
export async function refundCheckoutIfPaid(paymentIntentId, checkoutToken) {
  if (!stripe || !paymentIntentId || !checkoutToken) return { ok: false, skipped: true };
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const checkout = await client.query(
      `SELECT * FROM payment_checkouts WHERE payment_intent_id = $1 AND status = 'pending' FOR UPDATE`,
      [paymentIntentId]
    );
    if (!checkout.rows[0]) { await client.query('ROLLBACK'); return { ok: false, skipped: true }; }
    const used = await client.query('SELECT 1 FROM orders WHERE payment_intent_id = $1 LIMIT 1', [paymentIntentId]);
    if (used.rows[0]) { await client.query('ROLLBACK'); return { ok: false, skipped: true }; }
    const intent = await stripe.paymentIntents.retrieve(paymentIntentId);
    const actual = Buffer.from(String(intent.metadata?.checkoutToken || ''));
    const expected = Buffer.from(String(checkoutToken));
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected) || intent.status !== 'succeeded') {
      await client.query('ROLLBACK');
      return { ok: false, skipped: true };
    }
    try {
      await stripe.refunds.create({ payment_intent: paymentIntentId }, { idempotencyKey: `livrici-refund-${paymentIntentId}` });
    } catch (err) {
      if (err?.code !== 'charge_already_refunded') throw err;
    }
    await client.query("UPDATE payment_checkouts SET status = 'refunded', updated_at = now() WHERE payment_intent_id = $1", [paymentIntentId]);
    await client.query('COMMIT');
    return { ok: true };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return { ok: false, error: err?.message || 'Remboursement impossible.' };
  } finally {
    client.release();
  }
}

/**
 * Ferme les intentions Stripe abandonnées depuis 30 minutes.
 * Une ligne est verrouillée pendant le rapprochement pour ne jamais rembourser
 * au même instant où une commande la consomme.
 */
export async function reconcileAbandonedCheckouts() {
  if (!stripe) return { checked: 0 };
  const { rows: candidates } = await pool.query(
    `SELECT payment_intent_id FROM payment_checkouts
      WHERE status = 'pending' AND created_at < now() - interval '30 minutes'
      ORDER BY created_at LIMIT 50`
  );
  let checked = 0;
  for (const candidate of candidates) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const locked = await client.query(
        `SELECT * FROM payment_checkouts WHERE payment_intent_id = $1 AND status = 'pending' FOR UPDATE`,
        [candidate.payment_intent_id]
      );
      if (!locked.rows[0]) { await client.query('ROLLBACK'); continue; }
      const used = await client.query('SELECT 1 FROM orders WHERE payment_intent_id = $1 LIMIT 1', [candidate.payment_intent_id]);
      if (used.rows[0]) {
        await client.query("UPDATE payment_checkouts SET status = 'consumed', updated_at = now() WHERE payment_intent_id = $1", [candidate.payment_intent_id]);
        await client.query('COMMIT');
        checked += 1;
        continue;
      }
      const intent = await stripe.paymentIntents.retrieve(candidate.payment_intent_id);
      if (intent.status === 'succeeded') {
        try {
          await stripe.refunds.create({ payment_intent: intent.id }, { idempotencyKey: `livrici-refund-${intent.id}` });
        } catch (err) {
          if (err?.code !== 'charge_already_refunded') throw err;
        }
        await client.query("UPDATE payment_checkouts SET status = 'refunded', updated_at = now() WHERE payment_intent_id = $1", [intent.id]);
      } else if (intent.status !== 'processing') {
        if (intent.status !== 'canceled') await stripe.paymentIntents.cancel(intent.id);
        await client.query("UPDATE payment_checkouts SET status = 'cancelled', updated_at = now() WHERE payment_intent_id = $1", [intent.id]);
      }
      await client.query('COMMIT');
      checked += 1;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error(`[stripe] Rapprochement ${candidate.payment_intent_id} :`, err.message);
    } finally {
      client.release();
    }
  }
  const { rows: pendingRefunds } = await pool.query(
    `SELECT id, payment_intent_id FROM orders
      WHERE status = 'Annulée' AND paid = true AND refunded = false AND payment_intent_id IS NOT NULL
      ORDER BY updated_at LIMIT 50`
  );
  for (const order of pendingRefunds) {
    const refund = await refundPaymentIntent(order.payment_intent_id);
    if (refund.ok) {
      await pool.query('UPDATE orders SET refunded = true, refund_error = NULL WHERE id = $1 AND refunded = false', [order.id]);
    } else {
      await pool.query('UPDATE orders SET refund_error = $1 WHERE id = $2', [String(refund.error || '').slice(0, 1_000), order.id]);
    }
  }
  const { rows: pendingTransfers } = await pool.query(
    `SELECT * FROM orders
      WHERE status IN ('Livrée','Déposée') AND paid = true AND refunded = false AND payment_method = 'card_online' AND is_test = false
        AND financial_hold = false
        AND (((subtotal - commission) > 0 AND resto_transfer_id IS NULL)
          OR (courier_id IS NOT NULL AND courier_fee > 0 AND driver_transfer_id IS NULL))
        AND (transfer_last_attempt_at IS NULL OR transfer_last_attempt_at < now() - interval '6 hours')
      ORDER BY updated_at LIMIT 50`
  );
  for (const order of pendingTransfers) {
    await transferOrderShares(order).catch((err) => console.error(`[connect] Rattrapage ${order.code} :`, err.message));
  }
  return { checked, pendingRefunds: pendingRefunds.length, pendingTransfers: pendingTransfers.length };
}

// ═══════════ STRIPE CONNECT — virements automatiques resto & livreur ═══════════
const CLIENT_ORIGIN = (process.env.CLIENT_ORIGIN || '').replace(/\/$/, '');

/** POST /api/payment/connect/onboard — crée/relie le compte Express et renvoie le lien d'activation */
router.post('/connect/onboard', requireRole('restaurant', 'driver'), asyncHandler(async (req, res) => {
  if (!stripe) return res.status(400).json({ error: 'Paiement en ligne non configuré sur ce serveur (clé Stripe absente).' });
  const { rows } = await pool.query('SELECT id, email, stripe_account_id FROM users WHERE id = $1', [req.user.id]);
  const user = rows[0];
  let accountId = user.stripe_account_id;
  if (!accountId) {
    const account = await stripe.accounts.create({
      type: 'express',
      country: 'FR',
      email: user.email,
      capabilities: { transfers: { requested: true } },
      metadata: { livrici_user_id: user.id, livrici_role: req.user.role },
    });
    accountId = account.id;
    await pool.query('UPDATE users SET stripe_account_id = $1 WHERE id = $2', [accountId, user.id]);
  }
  const link = await stripe.accountLinks.create({
    account: accountId,
    refresh_url: `${CLIENT_ORIGIN}/#/${req.user.role === 'driver' ? 'livreur' : 'restaurant'}?connect=retry`,
    return_url: `${CLIENT_ORIGIN}/#/${req.user.role === 'driver' ? 'livreur' : 'restaurant'}?connect=done`,
    type: 'account_onboarding',
  });
  res.json({ url: link.url });
}));

/** GET /api/payment/connect/status — vérifie auprès de Stripe si les virements sont actifs */
router.get('/connect/status', requireRole('restaurant', 'driver'), asyncHandler(async (req, res) => {
  if (!stripe) return res.json({ enabled: false, reason: 'stripe_absent' });
  const { rows } = await pool.query('SELECT stripe_account_id FROM users WHERE id = $1', [req.user.id]);
  const accountId = rows[0]?.stripe_account_id;
  if (!accountId) return res.json({ enabled: false, reason: 'non_configure' });
  const account = await stripe.accounts.retrieve(accountId);
  const enabled = Boolean(account.payouts_enabled);
  await pool.query('UPDATE users SET payouts_enabled = $1 WHERE id = $2', [enabled, req.user.id]);
  res.json({ enabled, detailsSubmitted: Boolean(account.details_submitted) });
}));

/**
 * Virements automatiques à la LIVRAISON d'une commande payée par carte :
 *  · part restaurant = sous-total − commission
 *  · part livreur    = courier_fee (100 % livraison + pourboire + éventuel bonus super-livreur)
 * Idempotent (un transfer_id stocké = jamais renvoyé). N'échoue JAMAIS la livraison.
 */
export async function transferOrderShares(order) {
  if (!stripe || !order?.id) return;
  const { rows: freshRows } = await pool.query('SELECT * FROM orders WHERE id = $1', [order.id]);
  const fresh = freshRows[0];
  if (!fresh || !fresh.paid || fresh.refunded || fresh.payment_method !== 'card_online' || fresh.is_test) return;
  if (fresh.financial_hold) {
    await pool.query("UPDATE orders SET transfer_error = COALESCE(transfer_error, 'Virements suspendus : contrôle financier en cours') WHERE id = $1", [fresh.id]);
    return;
  }
  await pool.query('UPDATE orders SET transfer_last_attempt_at = now() WHERE id = $1', [fresh.id]);
  const group = `order_${fresh.code}`;
  const errors = [];
  let sourceTransaction = null;
  if (fresh.payment_intent_id) {
    try {
      const intent = await stripe.paymentIntents.retrieve(fresh.payment_intent_id, { expand: ['latest_charge'] });
      sourceTransaction = stripeId(intent.latest_charge);
    } catch (error) {
      errors.push(`Paiement : charge d’origine introuvable (${error.message})`);
    }
  }
  if (!sourceTransaction) {
    await pool.query('UPDATE orders SET transfer_error = $1 WHERE id = $2', ['Charge Stripe d’origine introuvable — virements suspendus', fresh.id]);
    return;
  }

  if (!fresh.resto_transfer_id) {
    const amount = calculateRestaurantPayoutCents(fresh.subtotal, fresh.commission);
    if (amount > 0) {
      const { rows } = await pool.query(
        `SELECT stripe_account_id FROM users WHERE role = 'restaurant' AND restaurant_id = $1
          AND payouts_enabled = true AND stripe_account_id IS NOT NULL LIMIT 1`, [fresh.restaurant_id]
      );
      if (rows[0]) {
        try {
          const transfer = await stripe.transfers.create({
            amount, currency: 'eur', destination: rows[0].stripe_account_id,
            transfer_group: group, source_transaction: sourceTransaction,
            description: `Livrici ${fresh.code} — part restaurant`,
            metadata: { livrici_order_id: String(fresh.id), livrici_order_code: String(fresh.code), beneficiary: 'restaurant' },
          }, { idempotencyKey: `livrici-transfer-restaurant-${fresh.id}-${fresh.resto_transfer_reversal_id || 'initial'}` });
          await pool.query('UPDATE orders SET resto_transfer_id = $1 WHERE id = $2', [transfer.id, fresh.id]);
        } catch (error) { errors.push(`Restaurant : ${error.message}`); }
      } else errors.push('Restaurant : virements non activés');
    }
  }

  if (!fresh.driver_transfer_id && fresh.courier_id) {
    const amount = Math.round(Number(fresh.courier_fee || 0) * 100);
    if (amount > 0) {
      const { rows } = await pool.query(
        `SELECT stripe_account_id FROM users WHERE id = $1 AND payouts_enabled = true AND stripe_account_id IS NOT NULL`, [fresh.courier_id]
      );
      if (rows[0]) {
        try {
          const transfer = await stripe.transfers.create({
            amount, currency: 'eur', destination: rows[0].stripe_account_id,
            transfer_group: group, source_transaction: sourceTransaction,
            description: `Livrici ${fresh.code} — part livreur`,
            metadata: { livrici_order_id: String(fresh.id), livrici_order_code: String(fresh.code), beneficiary: 'driver' },
          }, { idempotencyKey: `livrici-transfer-driver-${fresh.id}-${fresh.driver_transfer_reversal_id || 'initial'}` });
          await pool.query('UPDATE orders SET driver_transfer_id = $1 WHERE id = $2', [transfer.id, fresh.id]);
        } catch (error) { errors.push(`Livreur : ${error.message}`); }
      } else errors.push('Livreur : virements non activés');
    }
  }
  await pool.query('UPDATE orders SET transfer_error = $1 WHERE id = $2', [errors.length ? errors.join(' · ').slice(0, 1000) : null, fresh.id]);
}

export default router;
