import test from 'node:test';
import assert from 'node:assert/strict';
import { computeServerItems } from '../src/services/pricing.js';

const restaurant = {
  menu: [{
    id: 'cat-1',
    products: [{
      id: 'burger',
      name: 'Burger maison',
      price: 10,
      visible: true,
      soldOut: false,
      optionGroups: [{
        id: 'sauce',
        name: 'Sauce',
        type: 'single',
        required: true,
        choices: [
          { id: 'nature', name: 'Nature', price: 0, visible: true },
          { id: 'truffe', name: 'Truffe', price: 2.5, visible: true },
        ],
      }],
    }],
  }],
};

test('recalcule prix, nom et supplément depuis le menu serveur', () => {
  const result = computeServerItems(restaurant, [{
    id: 'burger', name: 'Faux nom', price: 0.01, qty: 2,
    selectedOptions: [{ groupId: 'sauce', choices: [{ id: 'truffe', name: 'Gratuite', price: 0 }] }],
  }]);
  assert.equal(result.subtotal, 25);
  assert.equal(result.items[0].name, 'Burger maison');
  assert.equal(result.items[0].price, 12.5);
  assert.equal(result.items[0].selectedOptions[0].choices[0].name, 'Truffe');
});

test('accepte id pour les anciens paniers sans rendre le supplément gratuit', () => {
  const result = computeServerItems(restaurant, [{
    id: 'burger', qty: 1,
    selectedOptions: [{ id: 'sauce', choices: [{ id: 'truffe' }] }],
  }]);
  assert.equal(result.subtotal, 12.5);
});

test('refuse un groupe inconnu et un choix obligatoire absent', () => {
  assert.throws(() => computeServerItems(restaurant, [{ id: 'burger', selectedOptions: [{ groupId: 'pirate', choices: [] }] }]), /n’est plus disponible|invalides/);
  assert.throws(() => computeServerItems(restaurant, [{ id: 'burger', selectedOptions: [] }]), /au moins 1 option/);
});

test('refuse les produits masqués ou épuisés', () => {
  const hidden = structuredClone(restaurant);
  hidden.menu[0].products[0].visible = false;
  assert.throws(() => computeServerItems(hidden, [{ id: 'burger' }]), /plus disponible/);
  const soldOut = structuredClone(restaurant);
  soldOut.menu[0].products[0].soldOut = true;
  assert.throws(() => computeServerItems(soldOut, [{ id: 'burger' }]), /épuisé/);
});
