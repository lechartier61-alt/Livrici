import test from 'node:test';
import assert from 'node:assert/strict';
import { approximateDeliveryArea, driverOfferSafeOrder, assignedDriverOrder } from '../src/services/orderPrivacy.js';

test('masque l’identité et l’adresse précise avant attribution', () => {
  const order = driverOfferSafeOrder({ customerId:'u1', customerName:'Alice', phone:'0600000000', address:'2 Place Gambetta, 56000 Vannes', restaurantNote:'sans sauce', courierNote:'code 1234', deliveryCode:'987654', items:[{qty:2}] });
  assert.equal(order.customerId, null);
  assert.equal(order.customerName, 'Client Livrici');
  assert.equal(order.phone, null);
  assert.equal(order.address, '56000 Vannes');
  assert.equal(order.courierNote, '');
  assert.equal(order.restaurantNote, '');
  assert.equal(order.deliveryCode, null);
  assert.deepEqual(order.items, []);
  assert.equal(order.itemCount, 2);
  assert.equal(order.preciseAddressAvailable, false);
});

test('conserve l’adresse exacte seulement après attribution', () => {
  const order = assignedDriverOrder({ address:'2 Place Gambetta, 56000 Vannes', phone:'0600000000' });
  assert.equal(order.address, '2 Place Gambetta, 56000 Vannes');
  assert.equal(order.phone, '0600000000');
  assert.equal(order.preciseAddressAvailable, true);
});

test('ne révèle rien lorsqu’une adresse ne contient pas de ville identifiable', () => {
  assert.equal(approximateDeliveryArea('12 rue secrète'), 'Secteur de livraison communiqué après acceptation');
});
