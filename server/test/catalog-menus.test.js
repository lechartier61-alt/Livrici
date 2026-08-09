import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeRestaurantMenu } from '../src/routes/restaurants.js';

const catalogPath = new URL('../src/db/data/livrici-reel.json', import.meta.url);
const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
const restaurants = catalog.filter((entry) => entry.name && !entry.upcoming && entry._section !== 'a-venir');

test('les menus réels des 12 restaurants sont compatibles avec la page client', () => {
  let productCount = 0;

  for (const restaurant of restaurants) {
    const menu = normalizeRestaurantMenu(restaurant.categories || []);
    assert.ok(menu.every((category) => category.visible === true), `${restaurant.name}: catégorie masquée par défaut`);
    for (const category of menu) {
      assert.ok(category.products.every((product) => product.visible === true), `${restaurant.name}: produit masqué par défaut`);
      productCount += category.products.length;
    }
  }

  assert.equal(restaurants.length, 12);
  assert.equal(productCount, 172);
});

test('le catalogue signale clairement le restaurant dont les produits doivent être synchronisés', () => {
  const withoutTranscribedProducts = restaurants.filter((restaurant) =>
    !(restaurant.categories || []).some((category) => (category.products || []).length > 0)
  );

  assert.deepEqual(withoutTranscribedProducts.map((restaurant) => restaurant.name), ['Carrefour']);
  assert.match(withoutTranscribedProducts[0].note, /non transcrit intégralement/i);
});
