import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';
import { isPushEnabled, getPublicKey } from '../services/push.js';

const router = Router();

/** GET /api/push/config — clé publique VAPID (public) */
router.get('/config', (req, res) => {
  res.json({ enabled: isPushEnabled(), publicKey: isPushEnabled() ? getPublicKey() : null });
});

const subSchema = z.object({
  endpoint: z.string().url().max(2_048),
  keys: z.object({ p256dh: z.string().min(1).max(512), auth: z.string().min(1).max(512) }),
});

function isTrustedPushEndpoint(endpoint) {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    const host = url.hostname.toLowerCase();
    return host === 'fcm.googleapis.com'
      || host === 'android.googleapis.com'
      || host === 'web.push.apple.com'
      || host.endsWith('.push.apple.com')
      || host === 'updates.push.services.mozilla.com'
      || host.endsWith('.notify.windows.com');
  } catch {
    return false;
  }
}

/** POST /api/push/subscribe — enregistre l'appareil de l'utilisateur connecté */
router.post('/subscribe', requireAuth, asyncHandler(async (req, res) => {
  const { endpoint, keys } = subSchema.parse(req.body);
  if (!isTrustedPushEndpoint(endpoint)) return res.status(400).json({ error: 'Service de notifications non reconnu.' });
  await pool.query(
    `INSERT INTO push_subscriptions (user_id, role, endpoint, p256dh, auth)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (endpoint) DO UPDATE SET user_id = $1, role = $2, p256dh = $4, auth = $5, created_at = now()`,
    [req.user.id, req.user.role, endpoint, keys.p256dh, keys.auth]
  );
  await pool.query(
    `DELETE FROM push_subscriptions
      WHERE user_id = $1 AND id NOT IN (
        SELECT id FROM push_subscriptions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 10
      )`,
    [req.user.id]
  );
  res.json({ ok: true });
}));

/** POST /api/push/unsubscribe */
router.post('/unsubscribe', requireAuth, asyncHandler(async (req, res) => {
  const { endpoint } = z.object({ endpoint: z.string().url() }).parse(req.body);
  await pool.query('DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2', [endpoint, req.user.id]);
  res.json({ ok: true });
}));

export default router;
