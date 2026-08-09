import test from 'node:test';
import assert from 'node:assert/strict';
import { isOpenNow } from '../src/services/hours.js';

const schedule = Array.from({ length: 7 }, (_, day) => ({ day, closed: true, slots: [] }));
schedule[0] = { day: 0, closed: false, slots: [{ open: '11:00', close: '14:00' }, { open: '18:00', close: '23:00' }] };
schedule[5] = { day: 5, closed: false, slots: [{ open: '20:00', close: '02:00' }] };
const restaurant = { schedule };

test('évalue les horaires dans Europe/Paris même si le serveur est en UTC', () => {
  assert.equal(isOpenNow(restaurant, new Date('2026-07-20T10:30:00Z')), true); // lundi 12:30 Paris
  assert.equal(isOpenNow(restaurant, new Date('2026-07-20T13:30:00Z')), false); // lundi 15:30 Paris
});

test('gère un créneau qui traverse minuit', () => {
  assert.equal(isOpenNow(restaurant, new Date('2026-07-18T23:00:00Z')), true); // dimanche 01:00 Paris, suite du samedi
  assert.equal(isOpenNow(restaurant, new Date('2026-07-19T01:00:00Z')), false); // dimanche 03:00 Paris
});

test('considère ouvert un restaurant sans horaires historiques', () => {
  assert.equal(isOpenNow({ schedule: [] }, new Date('2026-07-20T02:00:00Z')), true);
});
