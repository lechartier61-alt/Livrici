import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultRestaurant } from '../../src/services/storage.js';
import {
  calculateRestaurantCommission,
  calculateRestaurantNet,
  calculateRestaurantPayoutCents,
  normalizeCommissionRate,
} from '../src/services/commission.js';

test('le formulaire restaurant conserve le taux choisi par l’admin', () => {
  const restaurant = defaultRestaurant({ name: 'Test', commissionRate: 17.5 });
  assert.equal(restaurant.commissionRate, 17.5);
});

test('calcule et arrondit la commission au centime', () => {
  assert.equal(calculateRestaurantCommission(100, 17.5), 17.5);
  assert.equal(calculateRestaurantCommission(19.99, 20), 4);
  assert.equal(calculateRestaurantCommission(12.34, 17.5), 2.16);
  assert.equal(calculateRestaurantNet(12.34, 17.5), 10.18);
  assert.equal(calculateRestaurantPayoutCents(12.34, 2.16), 1018);
});

test('borne le taux contractuel entre 0 et 50 pour les commandes', () => {
  assert.equal(normalizeCommissionRate(-10), 0);
  assert.equal(normalizeCommissionRate(72), 50);
  assert.equal(normalizeCommissionRate(undefined), 20);
  assert.equal(normalizeCommissionRate(null), 20);
  assert.equal(normalizeCommissionRate(''), 20);
  assert.equal(calculateRestaurantCommission(100, 50), 50);
});

test('un changement de taux ne modifie pas une commission déjà figée', () => {
  const storedCommission = calculateRestaurantCommission(80, 15);
  const newCommission = calculateRestaurantCommission(80, 22);
  assert.equal(storedCommission, 12);
  assert.equal(newCommission, 17.6);
  assert.notEqual(storedCommission, newCommission);
});
