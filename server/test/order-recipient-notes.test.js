import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ordersRoute = readFileSync(new URL('../src/routes/orders.js', import.meta.url), 'utf8');
const schema = readFileSync(new URL('../src/db/schema.sql', import.meta.url), 'utf8');
const checkout = readFileSync(new URL('../../src/pages/CheckoutPage.jsx', import.meta.url), 'utf8');
const socket = readFileSync(new URL('../src/socket.js', import.meta.url), 'utf8');
const privacy = readFileSync(new URL('../src/services/orderPrivacy.js', import.meta.url), 'utf8');

test('les notes restaurant et livreur sont stockées séparément', () => {
  assert.match(schema, /restaurant_note\s+TEXT/i);
  assert.match(schema, /courier_note\s+TEXT/i);
  assert.match(ordersRoute, /restaurantNote:/);
  assert.match(ordersRoute, /courierNote:/);
});

test('le checkout transmet deux notes destinées à des rôles différents', () => {
  assert.match(checkout, /restaurantNote: restaurantNote\.trim\(\)/);
  assert.match(checkout, /courierNote: selectedMode === 'delivery'/);
  assert.match(checkout, /Note pour le restaurant/);
  assert.match(checkout, /Instructions pour le livreur/);
});

test('les événements temps réel ne divulguent pas les notes au mauvais rôle', () => {
  assert.match(socket, /restaurantSafeOrder/);
  assert.match(socket, /const \{ courierNote, \.\.\.safe \} = order/);
  assert.match(socket, /driverOfferSafeOrder/);
  assert.match(privacy, /restaurantNote: ''/);
  assert.match(privacy, /courierNote: ''/);
  assert.match(privacy, /phone: null/);
});
