import crypto from 'node:crypto';

export const RESTAURANT_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function createRestaurantInviteToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashRestaurantInviteToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

export function getRestaurantInviteState(invite, now = new Date()) {
  if (!invite) return 'missing';
  if (invite.used_at || invite.usedAt) return 'used';
  if (invite.revoked_at || invite.revokedAt) return 'revoked';
  const expiresAt = new Date(invite.expires_at || invite.expiresAt);
  if (Number.isNaN(expiresAt.getTime()) || expiresAt <= now) return 'expired';
  return 'active';
}
