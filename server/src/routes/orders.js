import { Router } from 'express';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { pool } from '../db/pool.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';
import { sendNewOrderToRestaurant, sendOrderStatusUpdate } from '../services/mailer.js';
import { emitNewOrder, emitOrderUpdate, emitOrderLocation } from '../socket.js';
import { computeServerItems } from '../services/pricing.js';
import { isOpenNow } from '../services/hours.js';
import { addressMatchesDeliveryCities } from '../services/address.js';
import { verifyPaymentIntent, isStripeConfigured, refundPaymentIntent, refundCheckoutIfPaid, transferOrderShares } from './payment.js';
import { pushToUser, pushToRestaurant, pushToAvailableDrivers } from '../services/push.js';
import { getDriverAvailability, isDriverCurrentlyOnline, SUPER_DRIVER_BONUS } from '../services/driverAvailability.js';
import { addOrderEvent } from '../services/orderEvents.js';
import { deliveryProofEligibility, DELIVERY_WAIT_MINUTES } from '../services/delivery.js';
import { calculateRestaurantCommission, normalizeCommissionRate } from '../services/commission.js';
import { calculateBaseCourierFee } from '../services/courierCompensation.js';
import { driverOfferSafeOrder, assignedDriverOrder } from '../services/orderPrivacy.js';

const router = Router();
const ORDER_TERMS_VERSION = process.env.ORDER_TERMS_VERSION || '2026-08-09';
const proofUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1 } });

function mapOrder(o) {
  return {
    id: o.id,
    code: o.code,
    restaurantId: o.restaurant_id,
    restaurantName: o.restaurant_name,
    restaurantAddress: o.restaurant_address || '',
    customerId: o.customer_id,
    customerName: o.customer_name,
    phone: o.phone,
    address: o.address,
    note: o.note || o.restaurant_note || '', // compatibilité anciennes versions
    restaurantNote: o.restaurant_note || o.note || '',
    courierNote: o.courier_note || '',
    mode: o.mode,
    items: o.items,
    subtotal: Number(o.subtotal),
    delivery: Number(o.delivery),
    courierFee: Number(o.courier_fee),
    courierId: o.courier_id,
    courierName: o.courier_name || null,
    courierLat: o.courier_lat != null ? Number(o.courier_lat) : null,
    courierLng: o.courier_lng != null ? Number(o.courier_lng) : null,
    courierLocationAt: o.courier_location_at || null,
    superDriverBonus: Number(o.super_driver_bonus || 0),
    promoCode: o.promo_code,
    promoDiscount: Number(o.promo_discount),
    tip: Number(o.tip || 0),
    serviceFee: Number(o.service_fee || 0),
    commission: Number(o.commission || 0),
    commissionRate: o.commission_rate == null
      ? (Number(o.subtotal) > 0 ? Math.round((Number(o.commission || 0) / Number(o.subtotal)) * 10_000) / 100 : 0)
      : Number(o.commission_rate),
    deliveryCode: o.delivery_code || null,
    total: Number(o.total),
    status: o.status,
    paymentMethod: o.payment_method || 'card_online',
    paid: Boolean(o.paid),
    refunded: Boolean(o.refunded),
    refundPending: Boolean(o.paid && o.status === 'Annulée' && !o.refunded),
    isTest: Boolean(o.is_test),
    readyAt: o.ready_at || null,
    pausedFromStatus: o.paused_from_status || null,
    pauseReason: o.pause_reason || '',
    pausedAt: o.paused_at || null,
    arrivedAt: o.arrived_at || null,
    proofAvailableAt: o.arrived_at ? new Date(new Date(o.arrived_at).getTime() + DELIVERY_WAIT_MINUTES * 60_000).toISOString() : null,
    deliveryProofAvailable: Boolean(o.delivery_proof_filename),
    deliveryProofCreatedAt: o.delivery_proof_created_at || null,
    deliveredVia: o.delivered_via || null,
    scheduledFor: o.scheduled_for,
    messages: o.messages,
    createdAt: o.created_at,
    termsVersion: o.terms_version || null,
    termsAcceptedAt: o.terms_accepted_at || null,
    confirmationEmailSentAt: o.confirmation_email_sent_at || null,
    confirmationEmailPending: Boolean(o.customer_email && !o.confirmation_email_sent_at),
    disputeStatus: o.stripe_dispute_status || null,
    financialHold: Boolean(o.financial_hold),
    updatedAt: o.updated_at,
  };
}

// Jointure pour exposer le nom du livreur (attention : users possède aussi restaurant_id,
// donc les clauses WHERE doivent être qualifiées avec o.)
const ORDER_COLS = 'o.*, cu.name AS courier_name, r.address AS restaurant_address';
const ORDER_JOIN = 'LEFT JOIN users cu ON cu.id = o.courier_id LEFT JOIN restaurants r ON r.id = o.restaurant_id';

const STATUSES = ['En attente de livreur', 'Livreur assigné', 'Nouvelle', 'Acceptée', 'En préparation', 'En pause', 'Prête', 'En livraison', 'Arrivé', 'Déposée', 'Livrée', 'Annulée'];
const TERMINAL_STATUSES = ['Déposée', 'Livrée', 'Annulée'];

function trackingTokenMatches(token, expectedHash) {
  if (!token || !expectedHash) return false;
  const actual = Buffer.from(createHash('sha256').update(String(token)).digest('hex'));
  const expected = Buffer.from(String(expectedHash));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/**
 * GET /api/orders — filtré par rôle :
 *  - admin    : toutes
 *  - client   : seulement les siennes
 *  - driver   : les courses disponibles + celles prises par ce livreur
 *  - restaurant : celles de son restaurant
 */
router.get('/', requireAuth, asyncHandler(async (req, res) => {
  const { role, id, restaurantId } = req.user;
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const offset = Math.max(Number(req.query.offset) || 0, 0);

  let where, params;
  if (role === 'admin') {
    where = ''; params = [];
  } else if (role === 'client') {
    where = 'WHERE o.customer_id = $1'; params = [id];
  } else if (role === 'driver') {
    where = `WHERE
      (o.status = 'En attente de livreur' AND EXISTS (
        SELECT 1 FROM users me WHERE me.id = $1 AND me.driver_online = true
          AND me.driver_last_seen_at > now() - interval '2 minutes' AND me.blocked = false
      ))
      OR (o.courier_id = $1 AND o.status IN ('Livreur assigné','Acceptée','En préparation','En pause','Prête','En livraison','Arrivé','Déposée','Livrée'))`;
    params = [id];
  } else if (role === 'restaurant') {
    // Une livraison n'arrive au restaurant qu'après acceptation par un livreur.
    where = `WHERE o.restaurant_id = $1 AND o.status <> 'En attente de livreur'`; params = [restaurantId];
  } else {
    return res.status(403).json({ error: 'Accès refusé.' });
  }

  const countRes = await pool.query(`SELECT COUNT(*)::int AS total FROM orders o ${where}`, params);
  const { rows } = await pool.query(
    `SELECT ${ORDER_COLS} FROM orders o ${ORDER_JOIN} ${where} ORDER BY o.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]
  );
  const mapped = rows.map(mapOrder);
  if (role === 'admin') mapped.forEach((order, index) => {
    const raw = rows[index];
    order.transferPending = Boolean(raw.paid && ['Livrée', 'Déposée'].includes(raw.status) && (
      (Number(raw.subtotal) - Number(raw.commission || 0) > 0 && !raw.resto_transfer_id)
      || (raw.courier_id && Number(raw.courier_fee) > 0 && !raw.driver_transfer_id)
    ));
    order.transferError = raw.transfer_error || '';
  });
  if (role === 'restaurant') mapped.forEach((o) => {
    delete o.courierNote;
  });
  if (role === 'driver') mapped.forEach((order, index) => {
    const isAssigned = order.courierId === id;
    mapped[index] = isAssigned ? assignedDriverOrder(order) : driverOfferSafeOrder(order);
    delete mapped[index].deliveryCode;
    delete mapped[index].restaurantNote;
    delete mapped[index].note;
  });
  res.json({ orders: mapped, total: countRes.rows[0].total, limit, offset });
}));

const createOrderSchema = z.object({
  restaurantId: z.string().uuid(),
  customerName: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(40).optional().default(''),
  address: z.string().trim().max(500).optional().default(''),
  note: z.string().trim().max(800).optional().default(''), // compatibilité anciennes applications
  restaurantNote: z.string().trim().max(800).optional().default(''),
  courierNote: z.string().trim().max(800).optional().default(''),
  mode: z.enum(['delivery', 'pickup']).default('delivery'),
  // items : on ne fait PAS confiance aux prix envoyés, on recalcule depuis le menu serveur
  items: z.array(z.object({
    id: z.string().min(1).max(120),
    name: z.string().max(200).optional(),
    qty: z.coerce.number().int().min(1).max(99),
    price: z.coerce.number().finite().optional(), // ignoré : le serveur recalcule
    selectedOptions: z.array(z.any()).max(50).optional().default([]),
    lineId: z.string().max(120).optional(),
  })).min(1).max(200),
  promoCode: z.string().trim().max(50).optional().nullable(),
  tip: z.coerce.number().min(0).max(1000).optional().default(0),
  scheduledFor: z.string().datetime().optional().nullable(),
  paymentMethod: z.enum(['card_online']).optional().default('card_online'), // paiement en ligne uniquement
  paymentIntentId: z.string().optional().nullable(),
  checkoutToken: z.string().max(200).optional().nullable(),
  email: z.string().trim().toLowerCase().email().max(254).optional(),
  termsAccepted: z.literal(true),
  termsVersion: z.string().trim().min(1).max(40),
  isTest: z.coerce.boolean().optional().default(false),
});

/**
 * POST /api/orders — création.
 * SÉCURITÉ : le serveur recalcule subtotal/delivery/total à partir des données
 * de référence (restaurant + promo en base), il n'accepte JAMAIS le total du client.
 */
router.post('/', asyncHandler(async (req, res) => {
  const d = createOrderSchema.parse(req.body);
  let orderInserted = false;
  try {

  // 1. Récupère le restaurant pour les frais de livraison réels
  const { rows: rRows } = await pool.query('SELECT * FROM restaurants WHERE id = $1 AND deleted_at IS NULL', [d.restaurantId]);
  const restaurant = rRows[0];
  if (!restaurant) throw orderHttpError(404, 'Restaurant introuvable.');
  if (!restaurant.active) throw orderHttpError(400, 'Ce restaurant n\'est pas disponible.');
  if (restaurant.coming_soon) throw orderHttpError(400, 'Ce restaurant n’accepte pas encore de commandes.');
  if (d.mode === 'delivery' && d.address.length < 5) throw orderHttpError(400, 'Adresse de livraison requise.');
  if (d.phone.replace(/\D/g, '').length < 9) throw orderHttpError(400, 'Numéro de téléphone invalide.');
  if (d.termsVersion !== ORDER_TERMS_VERSION) {
    throw orderHttpError(409, 'Les conditions de commande ont été mises à jour. Rechargez la page et acceptez la nouvelle version.');
  }
  if (!req.user && !d.email) throw orderHttpError(400, 'Une adresse e-mail est obligatoire pour recevoir la confirmation de commande.');

  // Commande de TEST (admin, restaurateur, livreur — jamais un client) :
  // contourne ouverture, minimum et anti-doublon ; marquée is_test (exclue des stats, purgeable).
  //  · restaurateur : uniquement sur SON restaurant (pour tester son alerte sonore)
  //  · livreur      : la course naît dans la file des livreurs (aucun resto n'est dérangé)
  const creatorRole = req.user?.role;
  const isTest = Boolean(d.isTest && ['admin', 'restaurant', 'driver'].includes(creatorRole));
  if (isTest && creatorRole === 'restaurant' && d.restaurantId !== req.user.restaurantId) {
    throw orderHttpError(403, 'Une commande test ne peut viser que votre propre restaurant.');
  }
  const initialStatus = d.mode === 'delivery' && (!isTest || creatorRole === 'driver')
    ? 'En attente de livreur'
    : 'Nouvelle';

  // Réglages plateforme (commission, frais de service, zone de livraison)
  const { rows: setRows } = await pool.query('SELECT service_fee, delivery_cities, platform_open, maintenance_mode FROM settings WHERE id = 1');
  const platform = setRows[0] || {};
  if (!isTest && platform.maintenance_mode === true) {
    throw orderHttpError(503, 'Livrici est en maintenance. Les commandes sont temporairement suspendues.');
  }
  if (!isTest && platform.platform_open === false) {
    throw orderHttpError(503, 'Livrici est temporairement fermé. Réessayez plus tard.');
  }
  if (!isTest && d.mode === 'delivery') {
    const availability = await getDriverAvailability();
    if (!availability.available) {
      throw Object.assign(new Error('Aucun livreur n’est disponible pour le moment. Votre panier est conservé et la commande n’a pas été envoyée au restaurant.'), {
        status: 409,
        code: 'NO_DRIVER_AVAILABLE',
      });
    }
  }
  const deliveryCities = Array.isArray(platform.delivery_cities) ? platform.delivery_cities : [];

  // Zone de livraison : l'adresse doit mentionner une des villes desservies
  if (!isTest && d.mode === 'delivery' && deliveryCities.length) {
    if (!addressMatchesDeliveryCities(d.address, deliveryCities)) {
      throw orderHttpError(400, `Adresse hors zone de livraison. Nous livrons à : ${deliveryCities.join(', ')}.`);
    }
  }

  // 1b. Vérifie que le restaurant est ouvert (maintenant, ou au créneau programmé)
  const when = d.scheduledFor ? new Date(d.scheduledFor) : new Date();
  if (!isTest && d.scheduledFor && when.getTime() < Date.now() - 60_000) {
    throw orderHttpError(400, 'Le créneau choisi est déjà passé.');
  }
  if (!isTest && d.scheduledFor && when.getTime() > Date.now() + 30 * 24 * 60 * 60 * 1000) {
    throw orderHttpError(400, 'Une commande peut être programmée au maximum 30 jours à l’avance.');
  }
  if (!isTest && !isOpenNow(restaurant, when)) {
    throw orderHttpError(400, d.scheduledFor ? 'Le restaurant est fermé au créneau choisi.' : 'Ce restaurant est fermé pour le moment.');
  }

  // 2. Recalcule chaque ligne À PARTIR DU MENU SERVEUR.
  //    Le prix envoyé par le client est ignoré : seul l'id produit + options compte.
  const { items: serverItems, subtotal } = computeServerItems(restaurant, d.items);

  // 2b. Minimum de commande (sur le sous-total articles)
  const minOrder = Number(restaurant.min_order || 0);
  if (!isTest && minOrder > 0 && subtotal < minOrder) {
    throw orderHttpError(400, `Minimum de commande : ${minOrder.toFixed(2)} € (articles). Il manque ${(minOrder - subtotal).toFixed(2)} €.`);
  }

  const tip = d.mode === 'delivery' ? Math.round(Math.max(0, Number(d.tip || 0)) * 100) / 100 : 0;
  const serviceFee = Math.round(Math.max(0, Number(platform.service_fee || 0)) * 100) / 100;
  const restoRate = normalizeCommissionRate(restaurant.commission_rate);
  const commission = calculateRestaurantCommission(subtotal, restoRate);
  const delivery = d.mode === 'delivery' && subtotal > 0 ? Number(restaurant.delivery_fee) : 0;
  // Le livreur perçoit 100 % des frais de livraison + l'intégralité du pourboire.
  const courierFee = calculateBaseCourierFee(delivery, tip);

  // 3. Applique et valide le code promo CÔTÉ SERVEUR
  let promoDiscount = 0;
  let appliedCode = null;
  const customerIdForPromo = () => req.user?.id || null;
  if (d.promoCode) {
    const { rows: pRows } = await pool.query(
      `SELECT * FROM promo_codes WHERE code = $1 AND active = true
        AND (max_uses = 0 OR used_count < max_uses)
        AND (expires_at IS NULL OR expires_at >= CURRENT_DATE)
        AND (restaurant_id IS NULL OR restaurant_id = $2)`,
      [d.promoCode.toUpperCase().trim(), d.restaurantId]
    );
    const promo = pRows[0];
    if (promo?.once_per_client && !customerIdForPromo()) {
      throw orderHttpError(401, 'Connectez-vous pour utiliser ce code promo personnel.');
    }
    if (promo && promo.once_per_client && customerIdForPromo()) {
      const { rows: used } = await pool.query(
        `SELECT 1 FROM orders WHERE promo_code = $1 AND customer_id = $2 AND status <> 'Annulée' LIMIT 1`,
        [promo.code, customerIdForPromo()]
      );
      if (used[0]) throw orderHttpError(409, 'Vous avez déjà utilisé ce code promo.');
    }
    if (promo) {
      promoDiscount = promo.type === 'percent'
        ? Math.round(subtotal * Number(promo.value) / 100 * 100) / 100
        : Math.min(Number(promo.value), subtotal);
      appliedCode = promo.code;
    }
  }

  const total = Math.round((Math.max(0, subtotal + delivery - promoDiscount) + tip + serviceFee) * 100) / 100;
  const code = `LVRC-${randomBytes(5).toString('hex').toUpperCase()}`;
  const customerId = req.user?.id || null;
  let customerEmail = d.email || null;
  if (customerId) {
    const { rows: accountRows } = await pool.query('SELECT email FROM users WHERE id = $1', [customerId]);
    customerEmail = accountRows[0]?.email || customerEmail;
  }
  if (!isTest && !customerEmail) throw orderHttpError(400, 'Une adresse e-mail valide est obligatoire pour confirmer la commande.');

  // Anti-doublon : même restaurant + même client (compte ou téléphone) + même
  // montant dans les 30 dernières secondes = très probablement un double envoi
  // (double clic, réessai réseau). On refuse proprement plutôt que de doubler.
  if (!isTest && (customerId || d.phone)) {
    const { rows: dupli } = await pool.query(
      `SELECT code FROM orders
        WHERE restaurant_id = $1 AND total = $2 AND status <> 'Annulée'
          AND created_at > now() - interval '30 seconds'
          AND ((customer_id IS NOT NULL AND customer_id = $3) OR (phone <> '' AND phone = $4))
        LIMIT 1`,
      [d.restaurantId, total, customerId, d.phone || '']
    );
    if (dupli.length) {
      throw orderHttpError(409, `Votre commande ${dupli[0].code} vient déjà d'être envoyée. Retrouvez-la dans votre suivi.`);
    }
  }

  // Paiement en ligne : on VÉRIFIE auprès de Stripe (statut + montant exact)
  // avant de marquer la commande payée. Jamais de confiance au client.
  // Code de livraison : preuve remise en main propre (6 chiffres, montré au client)
  const restaurantNote = (d.restaurantNote || d.note || '').trim();
  const courierNote = d.mode === 'delivery' ? (d.courierNote || '').trim() : '';
  const testRestaurantNote = isTest
    ? `🧪 COMMANDE TEST — ne pas préparer. ${restaurantNote}`.trim()
    : restaurantNote;
  const deliveryCode = d.mode === 'delivery' ? String(randomInt(100_000, 1_000_000)) : null;
  const trackingToken = randomBytes(32).toString('base64url');
  const trackingTokenHash = createHash('sha256').update(trackingToken).digest('hex');
  let paid = false;
  let paymentIntentId = null;
  if (d.paymentMethod === 'card_online' && !isTest) {
    if (!isStripeConfigured()) {
      if (process.env.NODE_ENV === 'production') {
        throw orderHttpError(503, 'Paiement indisponible : Stripe n’est pas configuré.');
      }
      // Développement local uniquement : commande explicitement non payée.
      paid = false;
    } else {
    if (!d.checkoutToken) throw orderHttpError(400, 'Jeton de paiement manquant.');
    const check = await verifyPaymentIntent(d.paymentIntentId, Math.round(total * 100), {
      restaurantId: d.restaurantId,
      checkoutToken: d.checkoutToken,
      userId: req.user?.id || 'guest',
    });
    if (!check.ok) throw orderHttpError(402, check.error);
    // Anti-rejeu : une intention Stripe = une seule commande
    const { rows: dup } = await pool.query('SELECT 1 FROM orders WHERE payment_intent_id = $1', [d.paymentIntentId]);
    if (dup.length) throw orderHttpError(409, 'Ce paiement a déjà été utilisé pour une commande.');
    paid = true;
    paymentIntentId = d.paymentIntentId;
    }
  }

  const client = await pool.connect();
  let rows;
  try {
    await client.query('BEGIN');
    // Re-vérification atomique après le paiement : si le dernier livreur vient
    // de passer hors ligne, la commande est refusée puis remboursée par le catch.
    if (!isTest && d.mode === 'delivery') {
      const availability = await getDriverAvailability(client);
      if (!availability.available) {
        throw Object.assign(new Error('Aucun livreur n’est encore disponible. Le paiement éventuel va être remboursé automatiquement.'), { status: 409, code: 'NO_DRIVER_AVAILABLE' });
      }
    }
    if (paymentIntentId) {
      const checkout = await client.query(
        `SELECT * FROM payment_checkouts WHERE payment_intent_id = $1 FOR UPDATE`,
        [paymentIntentId]
      );
      const row = checkout.rows[0];
      if (!row || row.status !== 'pending' || row.restaurant_id !== d.restaurantId || Number(row.amount_cents) !== Math.round(total * 100) || !trackingTokenMatches(d.checkoutToken, row.checkout_token_hash)) {
        throw Object.assign(new Error('Ce paiement n’est plus disponible pour cette commande.'), { status: 409 });
      }
    }
    if (appliedCode) {
      const locked = await client.query(
        `SELECT * FROM promo_codes WHERE code = $1 AND active = true
          AND (max_uses = 0 OR used_count < max_uses)
          AND (expires_at IS NULL OR expires_at >= CURRENT_DATE)
          AND (restaurant_id IS NULL OR restaurant_id = $2)
          FOR UPDATE`,
        [appliedCode, d.restaurantId]
      );
      const promo = locked.rows[0];
      if (!promo) throw Object.assign(new Error('Le code promo n’est plus disponible.'), { status: 409 });
      if (promo.once_per_client) {
        const used = await client.query(
          `SELECT 1 FROM orders WHERE promo_code = $1 AND customer_id = $2 AND status <> 'Annulée' LIMIT 1`,
          [promo.code, customerId]
        );
        if (used.rows[0]) throw Object.assign(new Error('Vous avez déjà utilisé ce code promo.'), { status: 409 });
      }
      await client.query('UPDATE promo_codes SET used_count = used_count + 1 WHERE id = $1', [promo.id]);
    }
    const inserted = await client.query(
    `INSERT INTO orders (code, restaurant_id, restaurant_name, customer_id, customer_name, customer_email, phone,
        address, note, restaurant_note, courier_note, mode, items, subtotal, delivery, courier_fee, promo_code, promo_discount, total, status,
        tip, scheduled_for, payment_method, paid, payment_intent_id, is_test, service_fee, commission, commission_rate,
        delivery_code, tracking_token_hash, terms_version, terms_accepted_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33)
     RETURNING *`,
    [code, d.restaurantId, restaurant.name, customerId, d.customerName, customerEmail, d.phone,
     d.mode === 'delivery' ? d.address : 'Retrait au restaurant',
     testRestaurantNote, testRestaurantNote, courierNote, d.mode,
     JSON.stringify(serverItems), subtotal, delivery, courierFee, appliedCode, promoDiscount, total, initialStatus,
     tip, d.scheduledFor || null, d.paymentMethod, paid, paymentIntentId, isTest, serviceFee, commission, restoRate,
     deliveryCode, trackingTokenHash, d.termsVersion, new Date()]
    );
    rows = inserted.rows;
    if (!isTest && customerEmail) {
      const confirmationPayload = {
        ...mapOrder(rows[0]),
        email: customerEmail,
        trackingToken,
      };
      await client.query(
        `INSERT INTO email_outbox (order_id, kind, to_email, payload)
         VALUES ($1, 'order_confirmation', $2, $3)`,
        [rows[0].id, customerEmail, JSON.stringify(confirmationPayload)]
      );
    }
    await addOrderEvent(client, {
      orderId: rows[0].id,
      actor: req.user,
      type: 'created',
      toStatus: initialStatus,
      message: initialStatus === 'En attente de livreur' ? 'Commande créée et proposée aux livreurs en ligne.' : 'Commande créée et envoyée au restaurant.',
    });
    if (paymentIntentId) {
      await client.query("UPDATE payment_checkouts SET status = 'consumed', updated_at = now() WHERE payment_intent_id = $1", [paymentIntentId]);
    }
    await client.query('COMMIT');
    orderInserted = true;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  const order = mapOrder(rows[0]);

  // La confirmation client est placée dans une file transactionnelle en base.
  // Le worker e-mail réessaie automatiquement en cas de panne SMTP.
  if (initialStatus === 'En attente de livreur') {
    // La commande reste invisible du restaurant jusqu'à la prise par un livreur.
    emitOrderUpdate(order);
    pushToAvailableDrivers({
      title: isTest ? '🧪 Course test disponible' : '🚴 Nouvelle course disponible',
      body: `${order.code} · ${order.restaurantName} · ${Number(order.courierFee || 0).toFixed(2)} €`,
      url: '/#/livreur', tag: `ready-${order.code}`,
    }).catch(() => {});
  } else {
    if (!isTest && restaurant.email) sendNewOrderToRestaurant(restaurant.email, order).catch(() => {});
    pushToRestaurant(order.restaurantId, {
      title: isTest ? '🧪 Commande TEST' : '📋 Nouvelle commande',
      body: `${order.code} · ${Number(order.total).toFixed(2)} € · ${order.mode === 'delivery' ? 'Livraison' : 'Retrait'}`,
      url: '/#/restaurant/orders', tag: `new-${order.code}`,
    }).catch(() => {});
  }

  // Temps réel
  if (initialStatus !== 'En attente de livreur') emitNewOrder(order);

  res.status(201).json({ ...order, trackingToken });
  } catch (err) {
    if (!orderInserted && d.paymentIntentId && d.checkoutToken) {
      await refundCheckoutIfPaid(d.paymentIntentId, d.checkoutToken).catch(() => {});
    }
    throw err;
  }
}));
router.get('/code/:code', asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`SELECT ${ORDER_COLS} FROM orders o ${ORDER_JOIN} WHERE o.code = $1`, [req.params.code]);
  if (!rows[0]) return res.status(404).json({ error: 'Commande introuvable.' });
  const raw = rows[0];
  const allowedUser = req.user && (
    req.user.role === 'admin' ||
    raw.customer_id === req.user.id ||
    (req.user.role === 'restaurant' && raw.restaurant_id === req.user.restaurantId) ||
    (req.user.role === 'driver' && raw.courier_id === req.user.id)
  );
  const privateToken = trackingTokenMatches(req.query.token, raw.tracking_token_hash);
  const shareToken = trackingTokenMatches(req.query.token, raw.share_tracking_token_hash);
  if (!allowedUser && !privateToken && !shareToken) {
    return res.status(403).json({ error: 'Lien de suivi invalide ou incomplet.' });
  }
  const order = mapOrder(rows[0]);
  delete order.phone;
  if (!allowedUser) {
    delete order.messages;
    delete order.customerId;
  }
  if (allowedUser && req.user?.role === 'restaurant') delete order.courierNote;
  if (allowedUser && req.user?.role === 'driver') {
    delete order.restaurantNote;
    delete order.note;
  }
  if (shareToken && !allowedUser) {
    // Un lien partageable peut être transmis à un proche : ne jamais y exposer
    // l'identité ni l'adresse exacte du client. Le lien privé du propriétaire
    // conserve ces informations lorsqu'elles sont nécessaires.
    delete order.deliveryCode;
    delete order.restaurantNote;
    delete order.courierNote;
    delete order.note;
    delete order.address;
    delete order.customerName;
  }
  res.json(order);
}));

/** Génère un lien de suivi partageable pour le client propriétaire. */
router.post('/:id/tracking-token', requireAuth, asyncHandler(async (req, res) => {
  const { rows } = await pool.query('SELECT id, customer_id FROM orders WHERE id = $1', [req.params.id]);
  const order = rows[0];
  if (!order) return res.status(404).json({ error: 'Commande introuvable.' });
  if (req.user.role !== 'admin' && order.customer_id !== req.user.id) {
    return res.status(403).json({ error: 'Cette commande ne vous appartient pas.' });
  }
  const trackingToken = `share.${randomBytes(32).toString('base64url')}`;
  const hash = createHash('sha256').update(trackingToken).digest('hex');
  await pool.query('UPDATE orders SET share_tracking_token_hash = $1 WHERE id = $2', [hash, order.id]);
  res.json({ trackingToken });
}));

const statusSchema = z.object({
  status: z.enum(STATUSES),
  prepMinutes: z.coerce.number().int().min(5).max(180).optional(),
  deliveryCode: z.string().max(10).optional(),
  reason: z.string().trim().max(500).optional().default(''),
});
const statusChangeLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de changements de statut. Réessayez plus tard.' },
});
function orderHttpError(status, message) {
  return Object.assign(new Error(message), { status });
}

async function sendStatusEmailToCustomer(order) {
  if (!order || order.isTest) return;
  let email = order.customer_email || null;
  let customerId = order.customerId || order.customer_id || null;
  if (order.id && !email) {
    const { rows } = await pool.query('SELECT customer_email, customer_id FROM orders WHERE id = $1', [order.id]);
    email = rows[0]?.customer_email || null;
    customerId = customerId || rows[0]?.customer_id || null;
  }
  if (!email && customerId) {
    const { rows } = await pool.query('SELECT email FROM users WHERE id = $1', [customerId]);
    email = rows[0]?.email || null;
  }
  if (email) await sendOrderStatusUpdate(email, order);
}

function canAccessOrder(user, order) {
  return Boolean(user && (
    user.role === 'admin'
    || (user.role === 'client' && order.customer_id === user.id)
    || (user.role === 'restaurant' && order.restaurant_id === user.restaurantId)
    || (user.role === 'driver' && order.courier_id === user.id)
  ));
}

function detectProofImage(buffer) {
  if (buffer?.[0] === 0xff && buffer?.[1] === 0xd8 && buffer?.[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (buffer?.slice(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return { mime: 'image/png', ext: 'png' };
  if (buffer?.slice(0, 4).toString('ascii') === 'RIFF' && buffer?.slice(8, 12).toString('ascii') === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  return null;
}

/** PATCH /api/orders/:id/status — restaurant, driver, client (annulation) ou admin */
router.patch('/:id/status', statusChangeLimit, requireRole('restaurant', 'driver', 'client'), asyncHandler(async (req, res) => {
  const { status, prepMinutes, deliveryCode, reason } = statusSchema.parse(req.body);
  const client = await pool.connect();
  let current;
  let saved;
  let claimedByDriver = false;
  try {
    await client.query('BEGIN');
    const locked = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]);
    current = locked.rows[0];
    if (!current) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Commande introuvable.' });
    }
    if (current.status === status) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'La commande possède déjà ce statut.' });
    }

    let courierId = current.courier_id;
    let bonus = Number(current.super_driver_bonus || 0);
    let deliveredVia = current.delivered_via;

    if (req.user.role === 'client') {
      if (current.customer_id !== req.user.id) throw orderHttpError(403, 'Cette commande ne vous appartient pas.');
      if (status !== 'Annulée') throw orderHttpError(403, 'Action non autorisée.');
      if (!['En attente de livreur', 'Livreur assigné', 'Nouvelle'].includes(current.status)) {
        throw orderHttpError(409, 'Trop tard : le restaurant a déjà accepté la commande. Contactez le support.');
      }
    } else if (req.user.role === 'restaurant') {
      if (current.restaurant_id !== req.user.restaurantId) throw orderHttpError(403, 'Cette commande appartient à un autre restaurant.');
      const allowed = {
        'Livreur assigné': ['Acceptée', 'Annulée'],
        'Nouvelle': ['Acceptée', 'Annulée'], // retrait sur place
        'Acceptée': ['En préparation', 'Annulée'],
        'En préparation': ['Prête', 'Annulée'],
        'Prête': ['Annulée'],
      };
      if (!allowed[current.status]?.includes(status)) throw orderHttpError(400, 'Transition non autorisée. Utilisez « Pause » pour signaler un retard.');
    } else if (req.user.role === 'driver') {
      if (status === 'Livreur assigné') {
        if (current.status !== 'En attente de livreur' || current.courier_id) throw orderHttpError(409, 'Cette course vient d’être prise par un autre livreur.');
        const onlineDriver = await isDriverCurrentlyOnline(req.user.id, client);
        if (!onlineDriver) throw orderHttpError(409, 'Mettez-vous en ligne avant d’accepter une course.');
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [req.user.id]);
        const active = await client.query(
          `SELECT COUNT(*)::int AS n FROM orders WHERE courier_id = $1
            AND status IN ('Livreur assigné','Acceptée','En préparation','En pause','Prête','En livraison','Arrivé')`,
          [req.user.id]
        );
        if (active.rows[0].n >= 2) throw orderHttpError(409, 'Vous avez déjà 2 courses actives. Terminez-en une avant d’en accepter une autre.');
        courierId = req.user.id;
        claimedByDriver = true;
        if (onlineDriver.is_super_driver && bonus === 0 && !current.is_test) bonus = SUPER_DRIVER_BONUS;
      } else if (status === 'En livraison') {
        if (current.status !== 'Prête' || current.courier_id !== req.user.id) throw orderHttpError(403, 'Cette commande ne vous est pas attribuée ou n’est pas prête.');
      } else if (status === 'Livrée') {
        if (!['En livraison', 'Arrivé'].includes(current.status) || current.courier_id !== req.user.id) throw orderHttpError(403, 'Cette course ne vous est pas attribuée.');
        if (current.mode === 'delivery' && !current.is_test && current.delivery_code && String(deliveryCode || '').trim() !== current.delivery_code) {
          throw orderHttpError(400, 'Code incorrect. Si le client est absent, signalez votre arrivée puis attendez 10 minutes pour déposer avec une photo.');
        }
        deliveredVia = current.mode === 'delivery' ? 'handoff_code' : 'pickup';
      } else {
        throw orderHttpError(403, 'Statut non autorisé pour un livreur.');
      }
    } else if (req.user.role === 'admin') {
      if (status === 'Livreur assigné' && !courierId) throw orderHttpError(400, 'Aucun livreur n’est attribué à cette commande.');
      if (status === 'Déposée') deliveredVia = 'admin_override';
      if (status === 'Livrée' && !deliveredVia) deliveredVia = 'admin_override';
    }

    const readyAt = status === 'Acceptée'
      ? new Date(Date.now() + Number(prepMinutes || 20) * 60_000)
      : current.ready_at;
    const clearLocation = TERMINAL_STATUSES.includes(status);
    const result = await client.query(
      `UPDATE orders SET status = $1, courier_id = $2, ready_at = $3,
          super_driver_bonus = $4, courier_fee = courier_fee + ($4 - COALESCE(super_driver_bonus, 0)),
          delivered_via = $5,
          courier_lat = CASE WHEN $6 THEN NULL ELSE courier_lat END,
          courier_lng = CASE WHEN $6 THEN NULL ELSE courier_lng END,
          courier_location_at = CASE WHEN $6 THEN NULL ELSE courier_location_at END,
          updated_at = now()
        WHERE id = $7 RETURNING *`,
      [status, courierId, readyAt, bonus, deliveredVia, clearLocation, current.id]
    );
    saved = result.rows[0];
    if (status === 'Annulée' && current.promo_code) {
      await client.query('UPDATE promo_codes SET used_count = GREATEST(0, used_count - 1) WHERE code = $1', [current.promo_code]);
    }
    await addOrderEvent(client, {
      orderId: current.id,
      actor: req.user,
      type: claimedByDriver ? 'driver_assigned' : 'status_changed',
      fromStatus: current.status,
      toStatus: status,
      message: reason || (claimedByDriver ? 'Course acceptée par le livreur.' : ''),
      data: { prepMinutes: status === 'Acceptée' ? Number(prepMinutes || 20) : null, superDriverBonus: bonus },
    });
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  // Livraison d'une commande payée en carte → virement automatique des parts
  // (restaurant : sous-total − commission ; livreur : 100 % livraison + pourboire).
  // Ne bloque jamais la livraison : les échecs sont journalisés pour rattrapage.
  if (['Livrée', 'Déposée'].includes(status)) {
    transferOrderShares(saved).catch((err) => console.error('[connect]', err.message));
  }

  // Annulation d'une commande payée en ligne → remboursement Stripe automatique
  if (status === 'Annulée' && saved.paid && saved.payment_method === 'card_online' && saved.payment_intent_id && !saved.refunded) {
    const refund = await refundPaymentIntent(saved.payment_intent_id);
    if (refund.ok) {
      await pool.query('UPDATE orders SET refunded = true, refund_error = NULL WHERE id = $1', [saved.id]);
      saved.refunded = true;
    } else {
      await pool.query('UPDATE orders SET refund_error = $1 WHERE id = $2', [String(refund.error || 'Remboursement à réessayer').slice(0, 1_000), saved.id]);
      console.error(`[stripe] Remboursement ÉCHOUÉ pour ${saved.code} :`, refund.error);
    }
  }
  const { rows: joined } = await pool.query(`SELECT ${ORDER_COLS} FROM orders o ${ORDER_JOIN} WHERE o.id = $1`, [saved.id]);
  const updated = mapOrder(joined[0] || saved);
  emitOrderUpdate(updated);

  // Après prise par le livreur seulement, le restaurant reçoit la commande.
  if (claimedByDriver) {
    const { rows: restaurants } = await pool.query('SELECT email FROM restaurants WHERE id = $1', [updated.restaurantId]);
    if (!updated.isTest && restaurants[0]?.email) sendNewOrderToRestaurant(restaurants[0].email, updated).catch(() => {});
    pushToRestaurant(updated.restaurantId, {
      title: '📋 Nouvelle commande avec livreur',
      body: `${updated.code} · ${updated.courierName || 'Livreur attribué'} · ${Number(updated.total).toFixed(2)} €`,
      url: '/#/restaurant/orders', tag: `new-${updated.code}`,
    }).catch(() => {});
    emitNewOrder(updated);
  }
  if (updated.status === 'Prête') {
    pushToUser(updated.courierId, {
      title: '📦 Commande prête',
      body: `${updated.code} · ${updated.restaurantName}`,
      url: '/#/livreur', tag: `ready-${updated.code}`,
    }).catch(() => {});
  }
  if (!updated.isTest && updated.customerId && ['Livreur assigné', 'Acceptée', 'En pause', 'En livraison', 'Arrivé', 'Livrée', 'Déposée', 'Annulée'].includes(updated.status)) {
    const bodies = {
      'Livreur assigné': `${updated.courierName || 'Un livreur'} a accepté votre livraison. Le restaurant va confirmer la préparation.`,
      'Acceptée': updated.readyAt ? `Prête vers ${new Date(updated.readyAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : 'Le restaurant prépare votre commande.',
      'En pause': updated.pauseReason || 'Le restaurant signale un retard sur la préparation.',
      'En livraison': updated.courierName ? `${updated.courierName} est en route !` : 'Votre commande est en route !',
      'Arrivé': 'Votre livreur est arrivé à l’adresse de livraison.',
      'Livrée': 'Bon appétit ! 🎉',
      'Déposée': updated.deliveryProofAvailable ? 'Votre commande a été déposée. La photo est disponible dans votre suivi.' : 'Votre commande a été marquée comme déposée par le support.',
      'Annulée': updated.refunded ? 'Commande annulée — remboursement effectué.' : updated.refundPending ? 'Commande annulée — remboursement en cours.' : 'Votre commande a été annulée.',
    };
    pushToUser(updated.customerId, {
      title: `Commande ${updated.code} · ${updated.status}`,
      body: bodies[updated.status] || '',
      url: '/#/client/suivi', tag: `order-${updated.code}`,
    }).catch(() => {});
  }

  // E-mail au client aux étapes clés, y compris pour une commande sans compte.
  sendStatusEmailToCustomer(updated).catch(() => {});

  res.json(updated);
}));

const pauseSchema = z.object({
  reason: z.string().trim().min(3).max(500),
  delayMinutes: z.coerce.number().int().min(5).max(180),
});

/** POST /api/orders/:id/pause — retard restaurant explicite avec nouvelle ETA. */
router.post('/:id/pause', requireRole('restaurant'), asyncHandler(async (req, res) => {
  const { reason, delayMinutes } = pauseSchema.parse(req.body);
  const client = await pool.connect();
  let row;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]);
    const current = rows[0];
    if (!current) throw orderHttpError(404, 'Commande introuvable.');
    if (req.user.role !== 'admin' && current.restaurant_id !== req.user.restaurantId) throw orderHttpError(403, 'Cette commande appartient à un autre restaurant.');
    if (!['Acceptée', 'En préparation'].includes(current.status)) throw orderHttpError(409, 'Seule une commande acceptée ou en préparation peut être mise en pause.');
    const base = Math.max(Date.now(), current.ready_at ? new Date(current.ready_at).getTime() : Date.now());
    const readyAt = new Date(base + delayMinutes * 60_000);
    const updated = await client.query(
      `UPDATE orders SET status = 'En pause', paused_from_status = $1, pause_reason = $2,
          paused_at = now(), ready_at = $3, updated_at = now() WHERE id = $4 RETURNING *`,
      [current.status, reason, readyAt, current.id]
    );
    row = updated.rows[0];
    await addOrderEvent(client, { orderId: current.id, actor: req.user, type: 'paused', fromStatus: current.status, toStatus: 'En pause', message: reason, data: { delayMinutes, readyAt } });
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
  const { rows: joined } = await pool.query(`SELECT ${ORDER_COLS} FROM orders o ${ORDER_JOIN} WHERE o.id = $1`, [row.id]);
  const order = mapOrder(joined[0]);
  emitOrderUpdate(order);
  if (order.customerId) pushToUser(order.customerId, { title: `Retard · ${order.code}`, body: `${reason} Nouvelle estimation : +${delayMinutes} min.`, url: '/#/client/suivi', tag: `pause-${order.code}` }).catch(() => {});
  if (order.courierId) pushToUser(order.courierId, { title: `Restaurant en retard · ${order.code}`, body: `${reason} (+${delayMinutes} min)`, url: '/#/livreur/courses', tag: `pause-${order.code}` }).catch(() => {});
  res.json(order);
}));

/** POST /api/orders/:id/resume — reprend l'étape antérieure après une pause. */
router.post('/:id/resume', requireRole('restaurant'), asyncHandler(async (req, res) => {
  const client = await pool.connect();
  let row;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]);
    const current = rows[0];
    if (!current) throw orderHttpError(404, 'Commande introuvable.');
    if (req.user.role !== 'admin' && current.restaurant_id !== req.user.restaurantId) throw orderHttpError(403, 'Cette commande appartient à un autre restaurant.');
    if (current.status !== 'En pause') throw orderHttpError(409, 'Cette commande n’est pas en pause.');
    const resumeStatus = ['Acceptée', 'En préparation'].includes(current.paused_from_status) ? current.paused_from_status : 'En préparation';
    const updated = await client.query(
      `UPDATE orders SET status = $1, paused_from_status = NULL, paused_at = NULL, updated_at = now()
       WHERE id = $2 RETURNING *`,
      [resumeStatus, current.id]
    );
    row = updated.rows[0];
    await addOrderEvent(client, { orderId: current.id, actor: req.user, type: 'resumed', fromStatus: 'En pause', toStatus: resumeStatus, message: 'Préparation reprise.' });
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
  const { rows: joined } = await pool.query(`SELECT ${ORDER_COLS} FROM orders o ${ORDER_JOIN} WHERE o.id = $1`, [row.id]);
  const order = mapOrder(joined[0]);
  emitOrderUpdate(order);
  if (order.customerId) pushToUser(order.customerId, { title: `Préparation reprise · ${order.code}`, body: 'Le restaurant a repris votre commande.', url: '/#/client/suivi', tag: `resume-${order.code}` }).catch(() => {});
  if (order.courierId) pushToUser(order.courierId, { title: `Préparation reprise · ${order.code}`, body: 'Le restaurant prépare de nouveau la commande.', url: '/#/livreur/courses', tag: `resume-${order.code}` }).catch(() => {});
  res.json(order);
}));

/** POST /api/orders/:id/arrival — point GPS de départ du délai d'absence. */
router.post('/:id/arrival', requireRole('driver'), asyncHandler(async (req, res) => {
  const { lat, lng } = z.object({
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
  }).parse(req.body);
  const client = await pool.connect();
  let row;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]);
    const current = rows[0];
    if (!current) throw orderHttpError(404, 'Commande introuvable.');
    if (current.courier_id !== req.user.id) throw orderHttpError(403, 'Cette course ne vous est pas attribuée.');
    if (current.status !== 'En livraison') throw orderHttpError(409, 'La commande doit être en livraison pour signaler votre arrivée.');
    const updated = await client.query(
      `UPDATE orders SET status = 'Arrivé', arrived_at = now(), arrival_lat = $1, arrival_lng = $2,
          courier_lat = $1, courier_lng = $2, courier_location_at = now(), updated_at = now()
       WHERE id = $3 RETURNING *`,
      [lat, lng, current.id]
    );
    row = updated.rows[0];
    await addOrderEvent(client, { orderId: current.id, actor: req.user, type: 'driver_arrived', fromStatus: current.status, toStatus: 'Arrivé', message: 'Arrivée GPS signalée au client.', data: { lat, lng, waitMinutes: DELIVERY_WAIT_MINUTES } });
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
  const { rows: joined } = await pool.query(`SELECT ${ORDER_COLS} FROM orders o ${ORDER_JOIN} WHERE o.id = $1`, [row.id]);
  const order = mapOrder(joined[0]);
  emitOrderUpdate(order);
  emitOrderLocation(order.code, { lat, lng, at: new Date().toISOString() });
  if (order.customerId) pushToUser(order.customerId, { title: `Votre livreur est arrivé · ${order.code}`, body: 'Présentez votre code à 6 chiffres pour une remise en main propre.', url: '/#/client/suivi', tag: `arrival-${order.code}` }).catch(() => {});
  res.json(order);
}));

/** POST /api/orders/:id/delivery-proof — après 10 min, même zone GPS, photo obligatoire. */
router.post('/:id/delivery-proof', requireRole('driver'), proofUpload.single('photo'), asyncHandler(async (req, res) => {
  const { lat, lng } = z.object({
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
  }).parse(req.body);
  if (!req.file) return res.status(400).json({ error: 'Prenez une photo de la commande déposée.' });
  const image = detectProofImage(req.file.buffer);
  if (!image) return res.status(400).json({ error: 'Photo invalide. Formats acceptés : JPEG, PNG ou WebP.' });
  const client = await pool.connect();
  let row;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]);
    const current = rows[0];
    if (!current) throw orderHttpError(404, 'Commande introuvable.');
    if (current.courier_id !== req.user.id) throw orderHttpError(403, 'Cette course ne vous est pas attribuée.');
    if (current.status !== 'Arrivé') throw orderHttpError(409, 'Signalez d’abord votre arrivée chez le client.');
    const eligibility = deliveryProofEligibility(current, Date.now(), lat, lng);
    if (!eligibility.ok) {
      const err = orderHttpError(409, eligibility.error);
      err.remainingSeconds = eligibility.remainingSeconds;
      throw err;
    }
    const filename = `${randomBytes(24).toString('hex')}.${image.ext}`;
    const updated = await client.query(
      `UPDATE orders SET status = 'Déposée', delivery_proof_filename = $1, delivery_proof_mime = $2,
          delivery_proof_created_at = now(), delivered_via = 'photo_after_wait',
          courier_lat = NULL, courier_lng = NULL, courier_location_at = NULL, updated_at = now()
       WHERE id = $3 RETURNING *`,
      [filename, image.mime, current.id]
    );
    row = updated.rows[0];
    await client.query(
      `INSERT INTO order_delivery_proofs (order_id, mime_type, image_data)
       VALUES ($1,$2,$3)
       ON CONFLICT (order_id) DO UPDATE SET mime_type = EXCLUDED.mime_type, image_data = EXCLUDED.image_data, created_at = now()`,
      [current.id, image.mime, req.file.buffer]
    );
    await addOrderEvent(client, { orderId: current.id, actor: req.user, type: 'delivery_proof_added', fromStatus: 'Arrivé', toStatus: 'Déposée', message: 'Commande déposée après attente et photo sécurisée.', data: { waitMinutes: DELIVERY_WAIT_MINUTES, distanceMeters: Math.round(eligibility.distance) } });
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
  transferOrderShares(row).catch((err) => console.error('[connect]', err.message));
  const { rows: joined } = await pool.query(`SELECT ${ORDER_COLS} FROM orders o ${ORDER_JOIN} WHERE o.id = $1`, [row.id]);
  const order = mapOrder(joined[0]);
  emitOrderUpdate(order);
  if (order.customerId) pushToUser(order.customerId, { title: `Commande déposée · ${order.code}`, body: 'Le livreur a ajouté une photo visible dans votre suivi.', url: '/#/client/suivi', tag: `proof-${order.code}` }).catch(() => {});
  sendStatusEmailToCustomer(order).catch(() => {});
  res.status(201).json(order);
}));

/** GET /api/orders/:id/delivery-proof — fichier privé, jamais servi par /uploads. */
router.get('/:id/delivery-proof', requireAuth, asyncHandler(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM orders WHERE id = $1', [req.params.id]);
  const order = rows[0];
  if (!order) return res.status(404).json({ error: 'Commande introuvable.' });
  if (!canAccessOrder(req.user, order)) return res.status(403).json({ error: 'Accès refusé.' });
  if (!order.delivery_proof_filename) return res.status(404).json({ error: 'Aucune photo de dépôt.' });
  const { rows: proofs } = await pool.query('SELECT mime_type, image_data FROM order_delivery_proofs WHERE order_id = $1', [order.id]);
  if (!proofs[0]) return res.status(404).json({ error: 'Photo de dépôt introuvable.' });
  res.setHeader('Cache-Control', 'private, no-store');
  res.type(proofs[0].mime_type || 'application/octet-stream');
  res.send(proofs[0].image_data);
}));

/** GET /api/orders/:id/timeline — journal complet de la commande. */
router.get('/:id/timeline', requireAuth, asyncHandler(async (req, res) => {
  const { rows: orders } = await pool.query('SELECT * FROM orders WHERE id = $1', [req.params.id]);
  const order = orders[0];
  if (!order) return res.status(404).json({ error: 'Commande introuvable.' });
  if (!canAccessOrder(req.user, order)) return res.status(403).json({ error: 'Accès refusé.' });
  const { rows } = await pool.query(
    `SELECT oe.id, oe.actor_role, oe.event_type, oe.from_status, oe.to_status, oe.message, oe.data, oe.created_at,
            COALESCE(u.name, CASE WHEN oe.actor_role = 'system' THEN 'Système' ELSE 'Compte supprimé' END) AS actor_name
       FROM order_events oe LEFT JOIN users u ON u.id = oe.actor_user_id
      WHERE oe.order_id = $1 ORDER BY oe.created_at ASC, oe.id ASC`,
    [order.id]
  );
  res.json(rows.map((event) => ({ id: event.id, actorRole: event.actor_role, actorName: event.actor_name, type: event.event_type, fromStatus: event.from_status, toStatus: event.to_status, message: event.message, data: event.data || {}, createdAt: event.created_at })));
}));

/** POST /api/orders/:id/refund — relance manuelle d’un remboursement en échec (admin). */
router.post('/:id/refund', requireRole('admin'), asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT * FROM orders WHERE id = $1 AND status = 'Annulée' AND paid = true
      AND refunded = false AND payment_intent_id IS NOT NULL`,
    [req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Aucun remboursement en attente pour cette commande.' });
  const refund = await refundPaymentIntent(rows[0].payment_intent_id);
  if (!refund.ok) {
    await pool.query('UPDATE orders SET refund_error = $1 WHERE id = $2', [String(refund.error || '').slice(0, 1_000), rows[0].id]);
    return res.status(502).json({ error: 'Stripe n’a pas confirmé le remboursement. Une nouvelle tentative automatique sera effectuée.' });
  }
  await pool.query('UPDATE orders SET refunded = true, refund_error = NULL WHERE id = $1', [rows[0].id]);
  res.json({ ok: true, refunded: true });
}));

/** POST /api/orders/:id/transfers — relance les virements Stripe Connect (admin). */
router.post('/:id/transfers', requireRole('admin'), asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`SELECT * FROM orders WHERE id = $1 AND status IN ('Livrée','Déposée')`, [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Commande livrée introuvable.' });
  await transferOrderShares(rows[0]);
  const { rows: refreshed } = await pool.query('SELECT resto_transfer_id, driver_transfer_id, courier_id, courier_fee, transfer_error FROM orders WHERE id = $1', [req.params.id]);
  const row = refreshed[0];
  const pending = (Number(rows[0].subtotal) - Number(rows[0].commission || 0) > 0 && !row.resto_transfer_id)
    || (row.courier_id && Number(row.courier_fee) > 0 && !row.driver_transfer_id);
  res.json({ ok: !pending, pending: Boolean(pending), error: row.transfer_error || '' });
}));
router.post('/:id/messages', requireAuth, asyncHandler(async (req, res) => {
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Message vide.' });
  if (text.length > 1_000) return res.status(400).json({ error: 'Message trop long (1 000 caractères maximum).' });
  const { rows: currentRows } = await pool.query('SELECT * FROM orders WHERE id = $1', [req.params.id]);
  const current = currentRows[0];
  if (!current) return res.status(404).json({ error: 'Commande introuvable.' });
  if (Array.isArray(current.messages) && current.messages.length >= 200) {
    return res.status(409).json({ error: 'Cette conversation a atteint sa limite de messages.' });
  }
  const canAccess =
    req.user.role === 'admin' ||
    (req.user.role === 'client' && current.customer_id === req.user.id) ||
    (req.user.role === 'restaurant' && current.restaurant_id === req.user.restaurantId) ||
    (req.user.role === 'driver' && current.courier_id === req.user.id);
  if (!canAccess) return res.status(403).json({ error: 'Accès refusé à cette commande.' });
  const message = { sender: req.user.role, text, at: new Date().toISOString() };
  const { rows } = await pool.query(
    `UPDATE orders SET messages = messages || $1::jsonb, updated_at = now()
     WHERE id = $2 RETURNING *`,
    [JSON.stringify([message]), req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Commande introuvable.' });
  const { rows: joined } = await pool.query(`SELECT ${ORDER_COLS} FROM orders o ${ORDER_JOIN} WHERE o.id = $1`, [rows[0].id]);
  const updated = mapOrder(joined[0] || rows[0]);
  await addOrderEvent(pool, { orderId: current.id, actor: req.user, type: 'message', message: text });
  emitOrderUpdate(updated); // le client ET le resto voient le message arriver en direct
  const messagePush = { title: `Nouveau message · ${updated.code}`, body: `${req.user.role === 'restaurant' ? 'Restaurant' : req.user.role === 'driver' ? 'Livreur' : req.user.role === 'client' ? 'Client' : 'Support'} : ${text.slice(0, 120)}`, url: req.user.role === 'client' ? '/#/client/suivi' : '/#/', tag: `message-${updated.code}` };
  if (updated.customerId && req.user.role !== 'client') pushToUser(updated.customerId, { ...messagePush, url: '/#/client/suivi' }).catch(() => {});
  if (updated.courierId && req.user.role !== 'driver') pushToUser(updated.courierId, { ...messagePush, url: '/#/livreur/courses' }).catch(() => {});
  if (req.user.role !== 'restaurant') pushToRestaurant(updated.restaurantId, { ...messagePush, url: '/#/restaurant/orders' }).catch(() => {});
  res.json(updated);
}));

/** DELETE /api/orders/test — purge des commandes de test (périmètre selon le rôle) */
router.delete('/test', requireRole('restaurant', 'driver'), asyncHandler(async (req, res) => {
  let sql = 'DELETE FROM orders WHERE is_test = true';
  let params = [];
  if (req.user.role === 'restaurant') {
    sql += ' AND restaurant_id = $1'; params = [req.user.restaurantId];
  } else if (req.user.role === 'driver') {
    // Ses courses test, ou les courses test « Prête » non prises — jamais les tests
    // d'un restaurant encore dans sa file (Nouvelle/Acceptée/En préparation)
    sql += ` AND (courier_id = $1 OR (courier_id IS NULL AND status = 'En attente de livreur'))`; params = [req.user.id];
  }
  const { rowCount } = await pool.query(sql, params);
  res.json({ deleted: rowCount });
}));

const locationSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

/** POST /api/orders/:id/location — le livreur partage sa position GPS pendant la course */
router.post('/:id/location', requireRole('driver'), asyncHandler(async (req, res) => {
  const { lat, lng } = locationSchema.parse(req.body);
  const { rows: cur } = await pool.query('SELECT id, code, courier_id, status FROM orders WHERE id = $1', [req.params.id]);
  const order = cur[0];
  if (!order) return res.status(404).json({ error: 'Commande introuvable.' });
  if (order.courier_id !== req.user.id) return res.status(403).json({ error: 'Course non attribuée à ce livreur.' });
  if (!['En livraison', 'Arrivé'].includes(order.status)) return res.status(409).json({ error: 'La course n\'est pas en cours de livraison.' });
  await Promise.all([
    pool.query('UPDATE orders SET courier_lat = $1, courier_lng = $2, courier_location_at = now() WHERE id = $3', [lat, lng, order.id]),
    pool.query('UPDATE users SET driver_last_lat = $1, driver_last_lng = $2, driver_last_seen_at = now() WHERE id = $3', [lat, lng, req.user.id]),
  ]);
  emitOrderLocation(order.code, { lat, lng, at: new Date().toISOString() });
  res.json({ ok: true });
}));

export { mapOrder };
export default router;
