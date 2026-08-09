import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { getReleaseReadiness } from '../services/releaseReadiness.js';

const report = getReleaseReadiness(process.env);
const catalogUrl = new URL('../db/data/livrici-reel.json', import.meta.url);
const catalog = JSON.parse(readFileSync(catalogUrl, 'utf8'));
const restaurants = catalog.filter((entry) => entry.name && !entry.upcoming && entry._section !== 'a-venir');

let products = 0;
let emptyCategories = 0;
let missingDescriptions = 0;
let missingImages = 0;
let externalImages = 0;
let missingAllergens = 0;
for (const restaurant of restaurants) {
  for (const category of restaurant.categories || []) {
    if (!(category.products || []).length) emptyCategories += 1;
    for (const product of category.products || []) {
      products += 1;
      if (!String(product.description || '').trim()) missingDescriptions += 1;
      if (!String(product.image || product.imageUrl || '').trim()) missingImages += 1;
      const image = String(product.image || product.imageUrl || '');
      if (/^https?:\/\//i.test(image) && !/livrici\.(?:com|fr)/i.test(image)) externalImages += 1;
      if (product.allergensReviewed !== true) missingAllergens += 1;
    }
  }
}

console.log('\n=== Configuration officielle ===');
for (const check of report.checks) console.log(`${check.ok ? '✓' : check.level === 'warning' ? '!' : '✗'} ${check.message}`);
console.log('\n=== Catalogue fourni ===');
console.log(`Restaurants : ${restaurants.length}`);
console.log(`Produits : ${products}`);
console.log(`Catégories vides : ${emptyCategories}`);
console.log(`Descriptions manquantes : ${missingDescriptions}`);
console.log(`Images manquantes : ${missingImages}`);
console.log(`Images externes à vérifier : ${externalImages}`);
console.log(`Allergènes à vérifier : ${missingAllergens}`);

const catalogBlockers = [
  emptyCategories > 0 && `${emptyCategories} catégorie(s) vide(s)`,
  missingDescriptions > 0 && `${missingDescriptions} description(s) manquante(s)`,
  missingImages > 0 && `${missingImages} image(s) manquante(s)`,
  missingAllergens > 0 && `${missingAllergens} produit(s) dont les allergènes ne sont pas validés`,
].filter(Boolean);

if (!report.ready || catalogBlockers.length) {
  console.error(`\nSORTIE OFFICIELLE BLOQUÉE : ${[...report.blockers.map((item) => item.message), ...catalogBlockers].join(' · ')}`);
  process.exitCode = 1;
} else {
  console.log('\n✓ Contrôle automatique réussi. Effectuez encore les tests de paiement et de téléphones réels.');
}
