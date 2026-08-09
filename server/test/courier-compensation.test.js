import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBaseCourierFee } from '../src/services/courierCompensation.js';

test('verse 100 % des frais de livraison et 100 % du pourboire', () => {
  assert.equal(calculateBaseCourierFee(4.5, 2), 6.5);
});

test('arrondit la rémunération livreur au centime', () => {
  assert.equal(calculateBaseCourierFee(2.555, 1.004), 3.56);
});

test('ne crée aucun gain de livraison pour un retrait sans pourboire', () => {
  assert.equal(calculateBaseCourierFee(0, 0), 0);
});
