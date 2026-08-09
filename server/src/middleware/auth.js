import jwt from 'jsonwebtoken';
import { pool } from '../db/pool.js';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

// On conserve uniquement un horodatage de dernière activité, au plus une écriture/minute
// par compte et par instance. Aucun historique de pages ni adresse IP n'est stocké ici.
const ACTIVITY_TOUCH_MS = 60_000;
const activityTouchedAt = new Map();
function touchAuthenticatedActivity(userId) {
  const now = Date.now();
  const previous = activityTouchedAt.get(userId) || 0;
  if (now - previous < ACTIVITY_TOUCH_MS) return;
  activityTouchedAt.set(userId, now);
  if (activityTouchedAt.size > 10_000) activityTouchedAt.clear();
  pool.query('UPDATE users SET last_activity_at = now() WHERE id = $1', [userId]).catch(() => {});
}

if (process.env.NODE_ENV === 'production' && (JWT_SECRET.length < 32 || JWT_SECRET === 'dev-secret-change-me')) {
  throw new Error('JWT_SECRET doit être défini avec au moins 32 caractères en production.');
}

/**
 * Signe un token JWT pour un utilisateur.
 * Ne contient QUE l'id, le rôle et le restaurant lié — jamais le mot de passe.
 */
export function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, restaurantId: user.restaurant_id || null, ver: Number(user.session_version || 0) },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

/**
 * Middleware : extrait et vérifie le JWT depuis le cookie httpOnly.
 * Place req.user = { id, role, restaurantId } si valide.
 */
export async function authenticate(req, res, next) {
  const token = req.cookies?.token;
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const claims = jwt.verify(token, JWT_SECRET);
    // Les droits viennent toujours de la base, jamais d'un ancien JWT.
    const { rows } = await pool.query(
      `SELECT u.id, u.role, u.restaurant_id, u.blocked, u.session_version,
              r.deleted_at AS restaurant_deleted
         FROM users u LEFT JOIN restaurants r ON r.id = u.restaurant_id
        WHERE u.id = $1`,
      [claims.id]
    );
    if (!rows[0]) { req.user = null; }
    else if (rows[0].blocked) {
      res.clearCookie('token', { path: '/' });
      return res.status(403).json({ error: 'Compte suspendu. Contactez le support Livrici.' });
    } else if (rows[0].role === 'restaurant' && (!rows[0].restaurant_id || rows[0].restaurant_deleted)) {
      req.user = null;
      res.clearCookie('token', { path: '/' });
    } else if (Number(claims.ver || 0) !== Number(rows[0].session_version || 0)) {
      req.user = null;
      res.clearCookie('token', { path: '/' });
    } else {
      req.user = {
        id: rows[0].id,
        role: rows[0].role,
        restaurantId: rows[0].restaurant_id || null,
        ver: Number(rows[0].session_version || 0),
      };
      touchAuthenticatedActivity(rows[0].id);
    }
  } catch {
    req.user = null;
  }
  next();
}

export function verifyAuthToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

/** Exige un utilisateur connecté. */
export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentification requise.' });
  next();
}

/**
 * Exige un rôle spécifique (ou admin, qui passe partout).
 * Usage : requireRole('restaurant'), requireRole('driver')
 */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentification requise.' });
    if (req.user.role === 'admin') return next(); // l'admin a tous les droits
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Accès refusé : rôle insuffisant.' });
    }
    next();
  };
}
