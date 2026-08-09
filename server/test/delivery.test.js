import test from 'node:test';
import assert from 'node:assert/strict';
import { deliveryProofEligibility, distanceMeters, DELIVERY_WAIT_MINUTES } from '../src/services/delivery.js';

test('calcule une distance GPS cohérente', () => {
  assert.equal(Math.round(distanceMeters(47.657, -2.757, 47.657, -2.757)), 0);
  assert.ok(distanceMeters(47.657, -2.757, 47.658, -2.757) > 100);
});

test('refuse la preuve avant dix minutes', () => {
  const now = Date.now();
  const result = deliveryProofEligibility({ arrived_at: new Date(now - 9 * 60_000), arrival_lat: 47.657, arrival_lng: -2.757 }, now, 47.657, -2.757);
  assert.equal(result.ok, false);
  assert.ok(result.remainingSeconds > 0);
});

test('accepte après le délai si le livreur est resté dans la zone', () => {
  const now = Date.now();
  const result = deliveryProofEligibility({ arrived_at: new Date(now - DELIVERY_WAIT_MINUTES * 60_000), arrival_lat: 47.657, arrival_lng: -2.757 }, now, 47.6575, -2.757);
  assert.equal(result.ok, true);
});

test('refuse après le délai si le livreur a quitté la zone', () => {
  const now = Date.now();
  const result = deliveryProofEligibility({ arrived_at: new Date(now - 11 * 60_000), arrival_lat: 47.657, arrival_lng: -2.757 }, now, 47.667, -2.757);
  assert.equal(result.ok, false);
});
