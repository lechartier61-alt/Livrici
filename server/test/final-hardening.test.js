import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const read = (path) => readFileSync(resolve(root, path), 'utf8');

test('GPS livreur: les commandes exposent l’adresse du restaurant pour la navigation avant retrait', () => {
  const orders = read('server/src/routes/orders.js');
  assert.match(orders, /r\.address AS restaurant_address/);
  assert.match(orders, /restaurantAddress:\s*o\.restaurant_address/);
  const driver = read('src/pages/DriverPage.jsx');
  assert.match(driver, /routeDestination\(order\)/);
  assert.match(driver, /order\.restaurantAddress \|\| order\.address/);
});

test('Vie privée GPS: la simple disponibilité livreur ne demande plus la géolocalisation', () => {
  const driver = read('src/pages/DriverPage.jsx');
  const heartbeatStart = driver.indexOf('// Heartbeat serveur');
  const heartbeatEnd = driver.indexOf('useEffect(() => { requestNotifPermission()', heartbeatStart);
  const heartbeat = driver.slice(heartbeatStart, heartbeatEnd);
  assert.match(heartbeat, /setDriverPresence\(\{ online: true \}\)/);
  assert.doesNotMatch(heartbeat, /getCurrentPosition|latitude|longitude/);
});

test('Lien de suivi partageable: identité et adresse exacte du client sont retirées', () => {
  const orders = read('server/src/routes/orders.js');
  const socket = read('server/src/socket.js');
  assert.match(orders, /shareToken[\s\S]*delete order\.address;[\s\S]*delete order\.customerName;/);
  assert.match(socket, /shareSafeOrder[\s\S]*address, customerName/);
});

test('Admin: réinitialiser un mot de passe réactive la connexion par mot de passe', () => {
  const misc = read('server/src/routes/misc.js');
  assert.match(misc, /reset-password[\s\S]*password_login_enabled = true/);
});

test('Déconnexion/hors-ligne: les anciennes coordonnées de présence sont supprimées', () => {
  const auth = read('server/src/routes/auth.js');
  const misc = read('server/src/routes/misc.js');
  assert.match(auth, /driver_online = false[\s\S]{0,160}driver_last_lat = NULL[\s\S]{0,100}driver_last_lng = NULL/);
  assert.match(misc, /driver-offline[\s\S]*driver_last_lat = NULL, driver_last_lng = NULL/);
});

test('Déploiement: HTML non mis en cache et récupération des chunks Vite obsolètes', () => {
  const indexServer = read('server/src/index.js');
  const main = read('src/main.jsx');
  assert.match(indexServer, /no-store, max-age=0/);
  assert.match(main, /vite:preloadError/);
  assert.match(main, /window\.location\.reload\(\)/);
});

test('Les exemples de variables ne contiennent pas de secrets Stripe réels', () => {
  const env = read('RAILWAY_VARIABLES_A_COPIER.example');
  assert.doesNotMatch(env, /sk_(?:live|test)_[A-Za-z0-9]{10,}/);
  assert.doesNotMatch(env, /whsec_[A-Za-z0-9]{10,}/);
  assert.match(env, /OFFICIAL_RELEASE=false/);
});

test('Réseau mobile: limite API compatible avec le GPS, sans relâcher les limites auth', () => {
  const indexServer = read('server/src/index.js');
  const env = read('RAILWAY_VARIABLES_A_COPIER.example');
  assert.match(indexServer, /app\.use\('\/api', rateLimit\(\{[\s\S]{0,120}max: 1200/);
  assert.match(indexServer, /app\.use\('\/api\/auth\/login', rateLimit\(\{[\s\S]{0,120}max: 10/);
  assert.match(env, /CLIENT_ORIGIN=https:\/\/www\.livrici\.com/);
});
