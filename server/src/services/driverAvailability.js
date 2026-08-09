import { pool } from '../db/pool.js';

export const DRIVER_PRESENCE_SECONDS = 120;
export const SUPER_DRIVER_BONUS = 1.5;

/**
 * Une présence n'est valide que si le livreur a choisi « En ligne » et si son
 * application a envoyé un heartbeat récemment. Un onglet fermé finit ainsi par
 * disparaître automatiquement de la capacité de livraison.
 */
export async function getDriverAvailability(db = pool) {
  const { rows } = await db.query(
    `SELECT
       COUNT(*)::int AS online_count,
       COUNT(*) FILTER (WHERE is_super_driver = true)::int AS super_count
       FROM users
      WHERE role = 'driver' AND blocked = false AND driver_online = true
        AND driver_last_seen_at > now() - ($1 * interval '1 second')`,
    [DRIVER_PRESENCE_SECONDS]
  );
  const onlineCount = Number(rows[0]?.online_count || 0);
  const superCount = Number(rows[0]?.super_count || 0);
  return { available: onlineCount > 0, onlineCount, superCount };
}

export async function isDriverCurrentlyOnline(userId, db = pool) {
  const { rows } = await db.query(
    `SELECT id, is_super_driver FROM users
      WHERE id = $1 AND role = 'driver' AND blocked = false AND driver_online = true
        AND driver_last_seen_at > now() - ($2 * interval '1 second')`,
    [userId, DRIVER_PRESENCE_SECONDS]
  );
  return rows[0] || null;
}

