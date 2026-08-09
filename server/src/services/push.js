// ─────────────────────────────────────────────────────────────────────────────
//  Notifications push (Web Push / PWA).
//  Actives seulement si VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY sont définies
//  (génération : npm run push:keys). Sans clés, tout est silencieusement ignoré.
// ─────────────────────────────────────────────────────────────────────────────
import webpush from 'web-push';
import { pool } from '../db/pool.js';

const PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';
const CONTACT = process.env.VAPID_CONTACT || 'mailto:contact@livrici.com';

let enabled = false;
if (PUBLIC_KEY && PRIVATE_KEY) {
  try {
    webpush.setVapidDetails(CONTACT, PUBLIC_KEY, PRIVATE_KEY);
    enabled = true;
  } catch (err) {
    console.error('[push] Clés VAPID invalides :', err.message);
  }
}

export function isPushEnabled() { return enabled; }
export function getPublicKey() { return PUBLIC_KEY; }

async function sendTo(subs, payload) {
  if (!enabled || !subs.length) return;
  const body = JSON.stringify(payload);
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        body
      );
    } catch (err) {
      // Abonnement mort (navigateur désinstallé, permissions retirées) → on nettoie
      if (err.statusCode === 404 || err.statusCode === 410) {
        pool.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [s.endpoint]).catch(() => {});
      }
    }
  }));
}

/** Notifie un utilisateur précis (toutes ses inscriptions/appareils) */
export async function pushToUser(userId, payload) {
  if (!enabled || !userId) return;
  const { rows } = await pool.query('SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1', [userId]);
  await sendTo(rows, payload);
}

/** Notifie tous les utilisateurs d'un rôle (ex. tous les livreurs) */
export async function pushToRole(role, payload) {
  if (!enabled) return;
  const { rows } = await pool.query('SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE role = $1', [role]);
  await sendTo(rows, payload);
}

/** Notifie seulement les livreurs réellement en ligne (heartbeat récent). */
export async function pushToAvailableDrivers(payload) {
  if (!enabled) return;
  const { rows } = await pool.query(
    `SELECT ps.endpoint, ps.p256dh, ps.auth
       FROM push_subscriptions ps JOIN users u ON u.id = ps.user_id
      WHERE u.role = 'driver' AND u.blocked = false AND u.driver_online = true
        AND u.driver_last_seen_at > now() - interval '2 minutes'`
  );
  await sendTo(rows, payload);
}

/** Notifie les comptes restaurateurs liés à un restaurant */
export async function pushToRestaurant(restaurantId, payload) {
  if (!enabled || !restaurantId) return;
  const { rows } = await pool.query(
    `SELECT ps.endpoint, ps.p256dh, ps.auth
       FROM push_subscriptions ps JOIN users u ON u.id = ps.user_id
      WHERE u.role = 'restaurant' AND u.restaurant_id = $1`,
    [restaurantId]
  );
  await sendTo(rows, payload);
}
