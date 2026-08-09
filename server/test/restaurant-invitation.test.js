import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRestaurantInviteToken,
  getRestaurantInviteState,
  hashRestaurantInviteToken,
  RESTAURANT_INVITE_TTL_MS,
} from '../src/services/restaurantInvitation.js';

test('génère un jeton d’invitation imprévisible et ne conserve qu’un hash', () => {
  const first = createRestaurantInviteToken();
  const second = createRestaurantInviteToken();
  assert.match(first, /^[A-Za-z0-9_-]{40,}$/);
  assert.notEqual(first, second);
  assert.match(hashRestaurantInviteToken(first), /^[a-f0-9]{64}$/);
  assert.notEqual(hashRestaurantInviteToken(first), first);
});

test('les invitations sont valables sept jours et à usage unique', () => {
  const now = new Date('2026-07-19T12:00:00Z');
  assert.equal(RESTAURANT_INVITE_TTL_MS, 7 * 24 * 60 * 60 * 1000);
  assert.equal(getRestaurantInviteState({ expires_at: '2026-07-20T12:00:00Z' }, now), 'active');
  assert.equal(getRestaurantInviteState({ expires_at: '2026-07-18T12:00:00Z' }, now), 'expired');
  assert.equal(getRestaurantInviteState({ expires_at: '2026-07-20T12:00:00Z', used_at: now }, now), 'used');
  assert.equal(getRestaurantInviteState({ expires_at: '2026-07-20T12:00:00Z', revoked_at: now }, now), 'revoked');
  assert.equal(getRestaurantInviteState(null, now), 'missing');
});
