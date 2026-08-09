import Stripe from 'stripe';
import { pool } from '../db/pool.js';
import { reverseOrderTransfers, transferOrderShares } from './payment.js';

const secretKey = process.env.STRIPE_SECRET_KEY || '';
const platformEndpointSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
const connectEndpointSecret = process.env.STRIPE_CONNECT_WEBHOOK_SECRET || '';
const stripe = secretKey ? new Stripe(secretKey) : null;

function idOf(value) { return typeof value === 'string' ? value : value?.id || null; }

async function claimEvent(event) {
  const params = [event.id, event.type, event.account || null];
  const inserted = await pool.query(
    `INSERT INTO stripe_webhook_events (event_id,event_type,status,attempts,connected_account_id,last_error)
     VALUES ($1,$2,'processing',1,$3,NULL) ON CONFLICT (event_id) DO NOTHING RETURNING event_id`, params
  );
  if (inserted.rows[0]) return true;
  const retried = await pool.query(
    `UPDATE stripe_webhook_events SET status='processing', attempts=attempts+1,
       connected_account_id=$3,last_error=NULL,received_at=now()
     WHERE event_id=$1 AND event_type=$2 AND status='failed' RETURNING event_id`, params
  );
  return Boolean(retried.rows[0]);
}

async function markProcessed(eventId) {
  await pool.query("UPDATE stripe_webhook_events SET status='processed',processed_at=now(),last_error=NULL WHERE event_id=$1", [eventId]);
}
async function markFailed(eventId, error) {
  await pool.query("UPDATE stripe_webhook_events SET status='failed',last_error=$2 WHERE event_id=$1", [eventId, String(error?.message || error || 'Erreur webhook').slice(0, 1000)]).catch(() => {});
}
async function addFinancialReport(category, message) {
  await pool.query(
    `INSERT INTO reports (user_id,user_name,role,category,message,status)
     VALUES (NULL,'Stripe','system',$1,$2,'Nouveau')`,
    [String(category).slice(0,120), String(message).slice(0,4000)]
  );
}
async function orderForPaymentIntent(paymentIntentId) {
  if (!paymentIntentId) return null;
  const { rows } = await pool.query('SELECT * FROM orders WHERE payment_intent_id=$1 LIMIT 1', [paymentIntentId]);
  return rows[0] || null;
}

async function processPlatformEvent(event) {
  const object = event.data?.object || {};
  switch (event.type) {
    case 'payment_intent.succeeded':
      await pool.query("UPDATE payment_checkouts SET stripe_status='succeeded',stripe_last_event_at=now(),updated_at=now() WHERE payment_intent_id=$1", [object.id]);
      break;
    case 'payment_intent.payment_failed':
      await pool.query("UPDATE payment_checkouts SET stripe_status='payment_failed',stripe_last_event_at=now(),updated_at=now() WHERE payment_intent_id=$1", [object.id]);
      break;
    case 'payment_intent.canceled':
      await pool.query("UPDATE payment_checkouts SET stripe_status='canceled',stripe_last_event_at=now(),status=CASE WHEN status='pending' THEN 'cancelled' ELSE status END,updated_at=now() WHERE payment_intent_id=$1", [object.id]);
      break;
    case 'charge.refunded': {
      const paymentIntentId = idOf(object.payment_intent);
      const fullyRefunded = Number(object.amount_refunded || 0) >= Number(object.amount || 0);
      if (paymentIntentId && fullyRefunded) {
        const order = await orderForPaymentIntent(paymentIntentId);
        await pool.query("UPDATE payment_checkouts SET status='refunded',stripe_status='refunded',stripe_last_event_at=now(),updated_at=now() WHERE payment_intent_id=$1", [paymentIntentId]);
        if (order) {
          await pool.query('UPDATE orders SET refunded=true,refund_error=NULL,financial_hold=true WHERE id=$1', [order.id]);
          await reverseOrderTransfers(order.id, 'charge_refunded_webhook');
        }
      }
      break;
    }
    case 'charge.dispute.created':
    case 'charge.dispute.updated': {
      const paymentIntentId = idOf(object.payment_intent);
      const order = await orderForPaymentIntent(paymentIntentId);
      if (order) {
        await pool.query(
          `UPDATE orders SET stripe_dispute_id=$2,stripe_dispute_status=$3,stripe_dispute_reason=$4,
             stripe_dispute_amount=$5,financial_hold=true,
             transfer_error=COALESCE(transfer_error,'Litige Stripe ouvert — virements suspendus') WHERE id=$1`,
          [order.id, object.id || null, object.status || 'open', object.reason || null, Number(object.amount || 0)]
        );
        await reverseOrderTransfers(order.id, `stripe_dispute_${object.status || 'open'}`);
        await addFinancialReport('Litige Stripe', `Paiement ${paymentIntentId} · litige ${object.id || 'inconnu'} · statut ${object.status || 'ouvert'}.`);
      }
      break;
    }
    case 'charge.dispute.closed': {
      const paymentIntentId = idOf(object.payment_intent);
      const order = await orderForPaymentIntent(paymentIntentId);
      if (order) {
        const won = object.status === 'won';
        await pool.query(
          `UPDATE orders SET stripe_dispute_id=$2,stripe_dispute_status=$3,stripe_dispute_reason=$4,
             stripe_dispute_amount=$5,financial_hold=$6,
             transfer_error=CASE WHEN $6 THEN COALESCE(transfer_error,'Litige Stripe perdu — contrôle requis') ELSE NULL END WHERE id=$1`,
          [order.id, object.id || null, object.status || 'closed', object.reason || null, Number(object.amount || 0), !won]
        );
        await addFinancialReport('Clôture litige Stripe', `Litige ${object.id || 'inconnu'} clôturé avec le statut ${object.status || 'inconnu'}.`);
        if (won && !order.refunded) await transferOrderShares({ id: order.id }).catch(() => {});
      }
      break;
    }
    default: break;
  }
}

async function processConnectEvent(event) {
  const object = event.data?.object || {};
  const accountId = event.account || object.account || object.id || null;
  switch (event.type) {
    case 'payout.failed':
      if (accountId) await pool.query('UPDATE users SET payouts_enabled=false WHERE stripe_account_id=$1', [accountId]);
      await addFinancialReport('Virement Stripe échoué', `Virement ${object.id || 'inconnu'}${accountId ? ` · compte ${accountId}` : ''} · ${object.failure_message || object.failure_code || 'motif non précisé'}.`);
      break;
    case 'account.updated':
      if (object.id) await pool.query('UPDATE users SET payouts_enabled=$1 WHERE stripe_account_id=$2', [Boolean(object.payouts_enabled), object.id]);
      break;
    case 'capability.updated':
      if (accountId && object.id === 'transfers') await pool.query('UPDATE users SET payouts_enabled=$1 WHERE stripe_account_id=$2', [object.status === 'active', accountId]);
      break;
    default: break;
  }
}

function handler(endpointSecret, processor, label) {
  return async (req, res) => {
    if (!stripe || !endpointSecret) return res.status(503).json({ error: `Webhook Stripe ${label} non configuré.` });
    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body, req.get('stripe-signature'), endpointSecret);
    } catch (error) {
      console.warn(`[stripe:${label}] Signature invalide :`, error.message);
      return res.status(400).send('Signature Stripe invalide.');
    }
    try {
      if (!await claimEvent(event)) return res.json({ received: true, duplicate: true });
      await processor(event);
      await markProcessed(event.id);
      return res.json({ received: true });
    } catch (error) {
      console.error(`[stripe:${label}] ${event.id} ${event.type} :`, error);
      await markFailed(event.id, error);
      return res.status(500).json({ error: 'Traitement du webhook impossible.' });
    }
  };
}

export const stripePlatformWebhookHandler = handler(platformEndpointSecret, processPlatformEvent, 'platform');
export const stripeConnectWebhookHandler = handler(connectEndpointSecret, processConnectEvent, 'connect');
