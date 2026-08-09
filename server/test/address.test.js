import test from 'node:test';
import assert from 'node:assert/strict';
import { addressMatchesDeliveryCities } from '../src/services/address.js';

test('reconnaît une ville avec accents et ponctuation', () => {
  assert.equal(addressMatchesDeliveryCities('12 rue du Port, 56860 Séné', ['Vannes', 'Séné']), true);
  assert.equal(addressMatchesDeliveryCities('Place de la Mairie - SAINT-AVÉ', ['Saint-Avé']), true);
});

test('ne confond pas une ville avec une sous-chaîne', () => {
  assert.equal(addressMatchesDeliveryCities('4 avenue du Sénégal, Paris', ['Séné']), false);
  assert.equal(addressMatchesDeliveryCities('Vannes-sur-Cosson', ['Vannes']), false);
});

test('accepte toute adresse si aucune zone n’est configurée', () => {
  assert.equal(addressMatchesDeliveryCities('N’importe où', []), true);
});
