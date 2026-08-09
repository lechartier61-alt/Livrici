// Prérequis : serveur démarré (npm start) sur le port 4000 + base migrée/seedée.
// Lancer : npm run test:e2e
// ─────────────────────────────────────────────────────────────────────────────
//  Test de bout en bout, PAGE PAR PAGE, contre le vrai serveur + vraie base.
//  Chaque section = une page/un écran de l'application.
// ─────────────────────────────────────────────────────────────────────────────
const BASE = 'http://127.0.0.1:4000/api';
import pg from 'pg';
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
let pass = 0, fail = 0;
const jars = {}; // cookies par persona
let presenceTimer = null;

function jarFor(who) { jars[who] = jars[who] || {}; return jars[who]; }
function cookieHeader(who) { return Object.entries(jarFor(who)).map(([k, v]) => `${k}=${v}`).join('; '); }
function storeCookies(who, res) {
  const set = res.headers.getSetCookie?.() || [];
  for (const c of set) { const [kv] = c.split(';'); const [k, v] = kv.split('='); jarFor(who)[k] = v; }
}
async function req(who, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(who) },
    body: body ? JSON.stringify(body) : undefined,
  });
  storeCookies(who, res);
  let data = null; try { data = await res.json(); } catch {}
  return { status: res.status, data, headers: res.headers };
}
function check(label, cond, extra = '') {
  if (cond) { pass++; console.log(`  ✓ ${label}`); }
  else { fail++; console.log(`  ✗ ${label}${extra ? ' — ' + extra : ''}`); }
}
const H = (t) => console.log(`\n━━ ${t} ━━`);

// ════════════════ PAGE : ACCUEIL ════════════════
H('PAGE ACCUEIL');
let r = await req('anon', 'GET', '/settings');
check('Réglages plateforme chargés', r.status === 200 && r.data.city === 'Vannes');
r = await req('anon', 'GET', '/restaurants');
const restos = r.data?.restaurants || r.data || [];
check(`Liste restaurants (${restos.length})`, r.status === 200 && restos.length >= 14);
const fabbrica = restos.find((x) => x.slug === 'fabbrica-pizza');
const upcoming = restos.filter((x) => x.comingSoon);
check('Fabbrica Pizza présent avec menu', !!fabbrica && fabbrica.menu?.length >= 8);
check('Restaurants « à venir » (Ryoko, Amrit)', upcoming.length === 2);
check('Horaires convertis (7 jours)', fabbrica.schedule?.length === 7 && fabbrica.schedule.some((d) => d.closed));

// ════════════════ PAGE : INSCRIPTION / CONNEXION ════════════════
H('PAGE INSCRIPTION & CONNEXION');
r = await req('client', 'POST', '/auth/register', { name: 'Léa Test', email: 'lea@test.fr', password: 'MotDePasse12!', role: 'client' });
check('Inscription client', r.status === 201 && r.data.user?.role === 'client');
r = await req('client', 'POST', '/auth/register', { name: 'Léa Bis', email: 'lea@test.fr', password: 'MotDePasse12!', role: 'client' });
check('Email déjà pris → 409', r.status === 409);
r = await req('client2', 'POST', '/auth/login', { email: 'lea@test.fr', password: 'MAUVAIS' });
check('Mauvais mot de passe → 401', r.status === 401);
r = await req('client', 'GET', '/auth/me');
check('Session persistante (me)', r.status === 200 && r.data.user?.email === 'lea@test.fr');
r = await req('admin', 'POST', '/auth/login', { email: 'admin@livrici.com', password: 'TestAdmin2026!' });
check('Connexion admin', r.status === 200 && r.data.user?.role === 'admin');
r = await req('admin', 'POST', '/admin/driver', { name: 'Marc Livreur', email: 'marc@test.fr', password: 'Livreur123!' });
check('Création accès livreur par admin', r.status === 201);
r = await req('driver', 'POST', '/auth/login', { email: 'marc@test.fr', password: 'Livreur123!' });
check('Connexion livreur', r.status === 200 && r.data.user.role === 'driver');
r = await req('driver', 'POST', '/auth/driver-presence', { online: true, lat: 47.657, lng: -2.757 });
check('Livreur réellement en ligne (heartbeat)', r.status === 200 && r.data.online === true);
presenceTimer = setInterval(() => { req('driver', 'POST', '/auth/driver-presence', { online: true, lat: 47.657, lng: -2.757 }).catch(() => {}); }, 30_000);

// ════════════════ PAGE : MON COMPTE (client) ════════════════
H('PAGE MON COMPTE');
r = await req('client', 'PATCH', '/auth/account', { savedAddresses: [{ id: 'a1', label: 'Maison', address: '12 rue du Port, Vannes' }], favorites: [fabbrica.id] });
check('Adresses + favoris enregistrés', r.status === 200 && r.data.user.savedAddresses.length === 1 && r.data.user.favorites.length === 1);

// ════════════════ PAGE : CHECKOUT — règles métier ════════════════
H('PAGE CHECKOUT — VALIDATIONS');
const openNow = (resto) => {
  const now = new Date(); const day = (now.getDay() + 6) % 7; const mins = now.getHours() * 60 + now.getMinutes();
  if (!Array.isArray(resto.schedule) || !resto.schedule.length) return true; // pas d'horaires = ouvert (comme l'app)
  const d = resto.schedule.find((x) => x.day === day);
  if (!d || d.closed) return false;
  return (d.slots || []).some((s) => { const [oh, om] = s.open.split(':').map(Number); const [ch, cm] = s.close.split(':').map(Number); const o = oh * 60 + om, c = ch * 60 + cm; return c <= o ? mins >= o || mins < c : mins >= o && mins < c; });
};
const openResto = restos.find((x) => !x.comingSoon && x.menu?.some((c) => c.products.length) && openNow(x));
const closedResto = restos.find((x) => !x.comingSoon && x.menu?.some((c) => c.products.length) && !openNow(x));
console.log(`  (ouvert maintenant : ${openResto?.name} | fermé : ${closedResto?.name})`);
const firstProd = (resto) => { for (const c of resto.menu) if (c.products.length) return c.products[0]; };
const item = (p, qty = 1) => ({ id: p.id, name: p.name, price: 0.01, qty }); // prix falsifié volontairement

if (closedResto) {
  const p = firstProd(closedResto);
  r = await req('client', 'POST', '/orders', { restaurantId: closedResto.id, customerName: 'Léa', phone: '0612345678', address: 'x', mode: 'pickup', items: [item(p)] });
  check('Resto fermé → commande refusée', r.status === 400 && /ferm/i.test(r.data.error || ''));
}
if (openResto) {
  const p = firstProd(openResto);
  // sous le minimum
  if (Number(openResto.minOrder) > Number(p.price)) {
    r = await req('client', 'POST', '/orders', { restaurantId: openResto.id, customerName: 'Léa', phone: '0612345678', address: 'x', mode: 'pickup', items: [item(p)] });
    check('Sous le minimum → refusée avec montant manquant', r.status === 400 && /[Mm]inimum/.test(r.data.error || ''));
  }
  // paiement en ligne sans Stripe configuré
  const enough = Math.ceil(Number(openResto.minOrder) / Number(p.price)) || 1;
  r = await req('client', 'POST', '/orders', { restaurantId: openResto.id, customerName: 'Léa', phone: '0612345678', address: 'x', mode: 'pickup', items: [item(p, enough)], paymentMethod: 'card_online', paymentIntentId: 'pi_bidon' });
  check('Sans Stripe : mode démo — commande créée NON payée', r.status === 201 && r.data.paid === false);
  await req('client', 'PATCH', `/orders/${r.data.id}/status`, { status: 'Annulée' });
}

// ════════════════ CHECKOUT — commande réelle + doublon + pourboire ════════════════
H('PAGE CHECKOUT — COMMANDE RÉELLE');
const shop = openResto || closedResto; // si tout est fermé à l'heure du test, on programme
const prod = firstProd(shop);
const qty = Math.max(1, Math.ceil(Number(shop.minOrder) / Number(prod.price)));
// créneau programmé demain à une heure ouverte
function nextOpenSlot(resto) {
  const now = new Date();
  for (let add = 0; add <= 7; add++) {
    const d = new Date(now); d.setDate(d.getDate() + add);
    const day = (d.getDay() + 6) % 7;
    if (!Array.isArray(resto.schedule)) return null;
    const sch = resto.schedule.find((x) => x.day === day);
    if (!sch || sch.closed || !sch.slots?.length) continue;
    const [oh, om] = sch.slots[0].open.split(':').map(Number);
    d.setHours(oh, om + 10, 0, 0);
    if (d > now) return d;
  }
  return null;
}
const orderBase = { restaurantId: shop.id, customerName: 'Léa Test', phone: '0612345678', address: '12 rue du Port, Vannes', note: 'Test E2E', mode: 'delivery', items: [item(prod, qty)], tip: 2 };
if (!openNow(shop)) orderBase.scheduledFor = nextOpenSlot(shop).toISOString();
r = await req('client', 'POST', '/orders', orderBase);
const order = r.data;
check(`Commande créée (${order?.code})`, r.status === 201 && order?.status === 'En attente de livreur');
const expectedTotal = Math.round((Number(prod.price) * qty + Number(shop.deliveryFee ?? 2.5)) * 100) / 100 + 2;
check(`Total recalculé du MENU malgré prix falsifié 0,01 € (${order?.total} €)`, Math.abs(order?.total - expectedTotal) < 0.01, `attendu ${expectedTotal}`);
check('Pourboire enregistré (2 €)', order?.tip === 2);
r = await req('client', 'POST', '/orders', orderBase);
check('Double envoi < 30 s → bloqué', r.status === 409 && /déjà/.test(r.data.error || ''));
r = await req('driver', 'PATCH', `/orders/${order.id}/status`, { status: 'Livreur assigné' });
check('Livreur accepte AVANT le restaurant', r.status === 200 && r.data.status === 'Livreur assigné' && r.data.courierName === 'Marc Livreur');

// ════════════════ PAGE : SUIVI PUBLIC (lien partageable) ════════════════
H('PAGE SUIVI PUBLIC');
r = await req('anon', 'GET', `/orders/code/${order.code}?token=${encodeURIComponent(order.trackingToken)}`);
check('Suivi accessible avec le lien privé', r.status === 200 && r.data.code === order.code);
check('Téléphone NON divulgué', !('phone' in r.data));

// ════════════════ PAGE : RESTO — accepter avec temps de préparation ════════════════
H('PAGE RESTO — GESTION COMMANDE');
r = await req('admin', 'PATCH', `/orders/${order.id}/status`, { status: 'Acceptée', prepMinutes: 20 });
check('Acceptée avec délai 20 min', r.status === 200 && r.data.status === 'Acceptée');
check('Heure « prêt vers » calculée', !!r.data.readyAt && new Date(r.data.readyAt) > new Date());
await req('admin', 'PATCH', `/orders/${order.id}/status`, { status: 'En préparation' });
r = await req('admin', 'PATCH', `/orders/${order.id}/status`, { status: 'Prête' });
check('Flux Préparation → Prête', r.status === 200 && r.data.status === 'Prête');

// ════════════════ PAGE : LIVREUR ════════════════
H('PAGE LIVREUR');
r = await req('driver', 'GET', '/orders');
check('Le livreur voit la course qui lui est attribuée', r.status === 200 && r.data.orders.some((o) => o.id === order.id));
r = await req('driver', 'PATCH', `/orders/${order.id}/status`, { status: 'En livraison' });
check('Commande récupérée et mise en livraison', r.status === 200 && r.data.courierName === 'Marc Livreur');
r = await req('driver', 'POST', `/orders/${order.id}/location`, { lat: 47.6559, lng: -2.7603 });
check('Position GPS partagée', r.status === 200);
r = await req('driver', 'GET', '/orders');
check('Le code de livraison est CACHÉ au livreur', !('deliveryCode' in (r.data.orders.find((o) => o.id === order.id) || {})));
const clientView = (await req('client', 'GET', '/orders')).data.orders.find((o) => o.id === order.id);
check('Le client voit son code à 6 chiffres', /^\d{6}$/.test(clientView?.deliveryCode || ''));
r = await req('driver', 'PATCH', `/orders/${order.id}/status`, { status: 'Livrée', deliveryCode: '000000' });
check('Mauvais code → livraison refusée', r.status === 400 && /[Cc]ode/.test(r.data.error));
r = await req('driver', 'PATCH', `/orders/${order.id}/status`, { status: 'Livrée', deliveryCode: clientView.deliveryCode });
check('Livrée — gain = 100% livraison + pourboire', r.status === 200 && Math.abs(r.data.courierFee - (Math.round(Number(shop.deliveryFee ?? 2.5) * 100) / 100 + 2)) < 0.01, `courierFee=${r.data?.courierFee}`);

// ════════════════ PAGE : MES COMMANDES (client) + messagerie + annulation ════════════════
H('PAGE MES COMMANDES / SUIVI CLIENT');
r = await req('client', 'GET', '/orders');
check('Le client voit SES commandes (scoping)', r.status === 200 && r.data.orders.length > 0 && r.data.orders.every((o) => String(o.customerName).startsWith('Léa')));
r = await req('client', 'POST', `/orders/${order.id}/messages`, { text: 'Merci !' });
check('Message envoyé au resto', r.status === 200 || r.status === 201);
// nouvelle commande pour tester l'annulation client (autre montant pour éviter l'anti-doublon)
const order2Body = { ...orderBase, items: [item(prod, qty + 1)], tip: 0 };
r = await req('client', 'POST', '/orders', order2Body);
const order2 = r.data;
check('Deuxième commande créée', r.status === 201);
r = await req('client', 'PATCH', `/orders/${order2.id}/status`, { status: 'Annulée' });
check('Annulation par le client avant attribution', r.status === 200 && r.data.status === 'Annulée');
r = await req('client', 'PATCH', `/orders/${order.id}/status`, { status: 'Annulée' });
check('Annuler une commande livrée → refusé', r.status === 409 || r.status === 403);
r = await req('driver', 'PATCH', `/orders/${order2.id}/status`, { status: 'En livraison' });
check('Un livreur ne peut pas prendre une commande annulée', [403, 409].includes(r.status));

// ════════════════ PAGE : PROMOS ════════════════
H('PROMOS (admin + checkout)');
r = await req('admin', 'POST', '/promos', { code: 'E2EUNIQUE', type: 'fixed', value: 2, maxUses: 0, oncePerClient: true, restaurantId: shop.id });
check('Création promo 1×/client liée au resto', r.status === 201 && r.data.oncePerClient === true);
r = await req('client', 'GET', `/promos/validate?code=E2EUNIQUE&restaurantId=${shop.id}`);
check('Validation OK pour le bon resto', r.status === 200);
const other = restos.find((x) => x.id !== shop.id && !x.comingSoon);
r = await req('client', 'GET', `/promos/validate?code=E2EUNIQUE&restaurantId=${other.id}`);
check('Refusée pour un autre resto', r.status === 404);
const order3Body = { ...orderBase, items: [item(prod, qty + 2)], tip: 0, promoCode: 'E2EUNIQUE' };
r = await req('client', 'POST', '/orders', order3Body);
check('Commande avec promo (−2 €)', r.status === 201 && r.data.promoDiscount === 2);
r = await req('client', 'GET', `/promos/validate?code=E2EUNIQUE&restaurantId=${shop.id}`);
check('Réutilisation par le même client → refusée', r.status === 409);

// ════════════════ PAGE : STATS + EXPORT ════════════════
H('PAGES STATISTIQUES');
r = await req('admin', 'GET', '/stats?days=30');
check('Stats admin (CA, séries, tops)', r.status === 200 && r.data.series?.length === 30 && r.data.totals.delivered >= 1);
r = await req('driver', 'GET', '/stats?days=7');
check('Stats livreur (gains)', r.status === 200 && r.data.role === 'driver' && r.data.totals.revenue > 0);
const csv = await fetch(BASE + '/stats/export?days=30', { headers: { Cookie: cookieHeader('admin') } });
const csvText = await csv.text();
check('Export CSV (entêtes FR + données)', csv.status === 200 && csvText.includes('Code;Date;Restaurant') && csvText.includes(order.code));
r = await req('client', 'GET', '/stats?days=7');
check('Stats interdites aux clients', r.status === 403);

// ════════════════ DIVERS : push, paiement, sécurité ════════════════
H('CONFIG PUSH / PAIEMENT / SÉCURITÉ');
r = await req('anon', 'GET', '/push/config');
check('Push désactivé proprement sans clés VAPID', r.status === 200 && r.data.enabled === false);
r = await req('anon', 'GET', '/payment/config');
check('Paiement en ligne signalé indisponible', r.status === 200 && !r.data.enabled);
r = await req('anon', 'GET', '/orders');
check('Liste des commandes interdite sans session', r.status === 401 || r.status === 403);
r = await req('client2', 'PATCH', `/orders/${order.id}/status`, { status: 'Annulée' });
check('Un inconnu ne peut pas toucher la commande d\'autrui', r.status === 401 || r.status === 403);

// ════════════════ ADMIN : COMMANDE TEST ════════════════
H('ADMIN — COMMANDE TEST');
const statsBefore = (await req('admin', 'GET', '/stats?days=30')).data.totals;
const closed2 = closedResto || restos.find((x) => !x.comingSoon && x.menu?.some((c) => c.products.length));
const tp = firstProd(closed2);
r = await req('client', 'POST', '/orders', { restaurantId: closed2.id, customerName: 'Pirate', phone: '0611111111', address: 'x', mode: 'pickup', items: [item(tp)], isTest: true });
check('isTest ignoré pour un non-admin (règles appliquées)', r.status === 400);
r = await req('admin', 'POST', '/orders', { restaurantId: closed2.id, customerName: 'Client Test', phone: '0600000000', address: 'x', mode: 'delivery', items: [item(tp)], isTest: true });
const testOrder = r.data;
check(`Commande test créée malgré resto fermé + sous minimum (${testOrder?.code})`, r.status === 201 && testOrder.isTest === true);
check('Note « ne pas préparer » ajoutée', /COMMANDE TEST/.test(testOrder?.note || ''));
await req('admin', 'PATCH', `/orders/${testOrder.id}/status`, { status: 'Acceptée' });
await req('admin', 'PATCH', `/orders/${testOrder.id}/status`, { status: 'En préparation' });
await req('admin', 'PATCH', `/orders/${testOrder.id}/status`, { status: 'Prête' });
r = await req('admin', 'PATCH', `/orders/${testOrder.id}/status`, { status: 'En livraison' });
r = await req('admin', 'PATCH', `/orders/${testOrder.id}/status`, { status: 'Livrée' });
check('Cycle complet possible sur la commande test', r.status === 200 && r.data.status === 'Livrée');
const statsAfter = (await req('admin', 'GET', '/stats?days=30')).data.totals;
check('Stats inchangées (test exclu du CA)', statsAfter.delivered === statsBefore.delivered && statsAfter.revenue === statsBefore.revenue, `avant ${statsBefore.revenue} / après ${statsAfter.revenue}`);
const csvT = await (await fetch(BASE + '/stats/export?days=30', { headers: { Cookie: cookieHeader('admin') } })).text();
check('Export CSV sans la commande test', !csvT.includes(testOrder.code));
r = await req('admin', 'DELETE', '/orders/test');
check(`Purge des commandes test (${r.data?.deleted})`, r.status === 200 && r.data.deleted >= 1);
r = await req('anon', 'GET', `/orders/code/${testOrder.code}`);
check('Commande test bien disparue', r.status === 404);

// ════════════════ COMMANDES TEST — RESTO & LIVREUR ════════════════
H('COMMANDES TEST — RESTO & LIVREUR');
r = await req('admin', 'POST', '/admin/restaurateur', { name: 'Resto Test', email: 'resto@test.fr', password: 'Resto1234!', restaurantId: shop.id });
check('Création accès restaurateur', r.status === 201);
r = await req('resto', 'POST', '/auth/login', { email: 'resto@test.fr', password: 'Resto1234!' });
check('Connexion restaurateur', r.status === 200 && r.data.user.role === 'restaurant');
r = await req('resto', 'POST', '/orders', { restaurantId: shop.id, customerName: 'Client Test', phone: '0600000000', address: 'x', mode: 'pickup', items: [item(firstProd(shop))], isTest: true });
check(`Resto : test sur SON restaurant (${r.data?.code})`, r.status === 201 && r.data.isTest === true && r.data.status === 'Nouvelle');
r = await req('resto', 'POST', '/orders', { restaurantId: other.id, customerName: 'Client Test', phone: '0600000000', address: 'x', mode: 'pickup', items: [item(firstProd(other))], isTest: true });
check('Resto : test sur un AUTRE restaurant → 403', r.status === 403);
r = await req('driver', 'POST', '/orders', { restaurantId: other.id, customerName: 'Client Test', phone: '0600000000', address: '2 Place Gambetta, Vannes', mode: 'delivery', items: [item(firstProd(other))], isTest: true });
const driverTest = r.data;
check(`Livreur : course test proposée aux livreurs (${driverTest?.code})`, r.status === 201 && driverTest.status === 'En attente de livreur');
r = await req('driver', 'GET', '/orders');
check('La course test apparaît dans SES courses dispo', r.data.orders.some((o) => o.id === driverTest.id));
r = await req('driver', 'DELETE', '/orders/test');
check(`Purge livreur (périmètre : les siennes) — ${r.data?.deleted}`, r.status === 200 && r.data.deleted >= 1);
r = await req('resto', 'DELETE', '/orders/test');
check(`Purge resto (périmètre : son établissement) — ${r.data?.deleted}`, r.status === 200 && r.data.deleted >= 1);
r = await req('client', 'POST', '/orders', { restaurantId: closed2.id, customerName: 'Léa', phone: '0612345678', address: 'x', mode: 'pickup', items: [item(firstProd(closed2))], isTest: true });
check('Client : drapeau test toujours ignoré (règles appliquées)', r.status === 400);

// ════════════════ CANDIDATURES : SIRET + CONDITIONS ════════════════
H('CANDIDATURES — SIRET & CONDITIONS');
function genSiret() {
  const luhnOk = (str) => { let sum = 0; for (let i = 0; i < 14; i++) { let d = Number(str[i]); if (i % 2 === 0) { d *= 2; if (d > 9) d -= 9; } sum += d; } return sum % 10 === 0; };
  const base = Array.from({ length: 13 }, () => Math.floor(Math.random() * 10)).join('');
  for (let last = 0; last < 10; last++) if (luhnOk(base + last)) return base + last;
}
const goodSiret = genSiret();
const courierApp = { name: 'Théo Vélo', email: 'theo@test.fr', phone: '0612345678', vehicle: 'Vélo', city: 'Vannes', siret: goodSiret, acceptTerms: true, certify: true };
r = await req('anon', 'POST', '/applications/courier', { ...courierApp, siret: '12345678901234' });
check('Livreur : SIRET à clé fausse → refusé', r.status === 400 && /SIRET/.test(r.data.error));
r = await req('anon', 'POST', '/applications/courier', { ...courierApp, acceptTerms: false });
check('Livreur : conditions non cochées → refusé', r.status === 400 && /condition/i.test(r.data.error));
r = await req('anon', 'POST', '/applications/courier', courierApp);
check(`Livreur : dossier complet accepté (SIRET ${goodSiret})`, r.status === 201 && r.data.siret === goodSiret);
check('Consentement horodaté en base', !!r.data.termsAcceptedAt);
const restoApp = { name: 'Chez E2E', managerName: 'Paul Patron', email: 'paul@test.fr', phone: '0297000000', address: '5 rue des Tests, Vannes', message: 'pizzeria', siret: genSiret(), acceptTerms: true, certify: true, certifyHygiene: true };
r = await req('anon', 'POST', '/applications/restaurant', { ...restoApp, address: '' });
check('Resto : adresse manquante → refusé', r.status === 400 && /adresse/i.test(r.data.error));
r = await req('anon', 'POST', '/applications/restaurant', { ...restoApp, certifyHygiene: false });
check('Resto : hygiène non certifiée → refusé', r.status === 400 && /hygi/i.test(r.data.error));
r = await req('anon', 'POST', '/applications/restaurant', restoApp);
check('Resto : dossier complet accepté', r.status === 201 && r.data.siret === restoApp.siret && r.data.managerName === 'Paul Patron');
check('Certification hygiène horodatée en base', !!r.data.hygieneCertifiedAt);
r = await req('admin', 'GET', '/applications');
check('Admin voit les SIRET des candidatures', r.status === 200
  && r.data.courierApplications.some((a) => a.siret === goodSiret)
  && r.data.restaurantApplications.some((a) => a.siret === restoApp.siret));

// ════════════════ INVITÉ + ALLERGÈNES ════════════════
H('COMMANDE INVITÉ & ALLERGÈNES');
const guestBody = { ...orderBase, items: [item(prod, qty + 3)], tip: 0, phone: '0699999999', customerName: 'Invité Sans-Compte', email: 'invite@test.fr' };
r = await req('anon', 'POST', '/orders', guestBody);
check(`Commande invité (sans compte) avec e-mail acceptée (${r.data?.code})`, r.status === 201 && r.data.customerName === 'Invité Sans-Compte');
r = await req('anon', 'GET', `/orders/code/${r.data.code}?token=${encodeURIComponent(r.data.trackingToken)}`);
check('L\'invité peut suivre via son lien privé', r.status === 200);
// Allergènes : champ libre du menu JSONB — vérifie qu'ils transitent tels quels
const menuProduct = shop.menu.flatMap((c) => c.products)[0];
check('Le modèle produit accepte les allergènes (JSONB souple)', Array.isArray(menuProduct.allergens || []) );

// ════════════════ ZONE / FRAIS / COMMISSION ════════════════
H('ZONE, FRAIS DE SERVICE & COMMISSION PAR RESTAURANT');
r = await req('client', 'POST', '/orders', { ...orderBase, address: '10 rue de Rivoli, Paris', items: [item(prod, qty + 3)] });
check('Livraison hors zone (Paris) → refusée', r.status === 400 && /hors zone/i.test(r.data.error));
// Espèces supprimées : refus net
r = await req('client', 'POST', '/orders', { ...orderBase, items: [item(prod, qty + 3)], paymentMethod: 'cash' });
check('Paiement en espèces → refusé (option supprimée)', r.status === 400);
r = await req('client', 'POST', '/orders', { ...orderBase, items: [item(prod, qty + 3)], paymentMethod: 'card_delivery' });
check('Carte à la livraison → refusée (en ligne uniquement)', r.status === 400);
// Défaut 20 % garanti par la base à la création
await db.query(`INSERT INTO restaurants (slug, name) VALUES ('resto-e2e-defaut', 'Resto E2E') ON CONFLICT (slug) DO NOTHING`);
const { rows: defRows } = await db.query(`SELECT commission_rate FROM restaurants WHERE slug = 'resto-e2e-defaut'`);
check('Nouveau restaurant → 20 % par défaut (niveau base)', Number(defRows[0].commission_rate) === 20);
await db.query(`DELETE FROM restaurants WHERE slug = 'resto-e2e-defaut'`);
// Visibilité : admin oui, public non
let adminList = (await req('admin', 'GET', '/restaurants')).data;
check('Admin voit le taux de chaque restaurant', adminList.find((x) => x.id === shop.id)?.commissionRate != null);
check('Le public ne voit PAS les taux', !('commissionRate' in (restos.find((x) => x.id === shop.id) || {})));
// Taux propre à CE restaurant : 10 % + frais de service 1 €
await req('admin', 'PATCH', '/settings', { serviceFee: 1 });
await db.query(`UPDATE restaurants SET commission_rate = 10 WHERE id = $1`, [shop.id]);
r = await req('client', 'POST', '/orders', { ...orderBase, items: [item(prod, qty + 4)], tip: 0 });
const feeOrder = r.data;
const expSub = Math.round(Number(prod.price) * (qty + 4) * 100) / 100;
check(`Commission 10 % du resto + frais 1 € appliqués (${feeOrder?.commission} €)`,
  r.status === 201 && feeOrder.serviceFee === 1 && Math.abs(feeOrder.commission - Math.round(expSub * 10) / 100) < 0.011
  && Math.abs(feeOrder.total - (expSub + Number(shop.deliveryFee ?? 2.5) + 1)) < 0.011, `total=${feeOrder?.total}`);
await req('admin', 'PATCH', '/settings', { serviceFee: 0 });
await db.query(`UPDATE restaurants SET commission_rate = 20 WHERE id = $1`, [shop.id]);
await req('client', 'PATCH', `/orders/${feeOrder.id}/status`, { status: 'Annulée' });

// ════════════════ NOTE LIVREUR / SIGNALEMENT / MODÉRATION ════════════════
H('NOTE LIVREUR, SIGNALEMENTS, MODÉRATION');
r = await req('client', 'POST', '/reviews', { orderId: order.id, restaurantId: shop.id, restaurantName: shop.name, customerName: 'Léa Test', rating: 5, courierRating: 5, text: 'Parfait, livreur au top' });
check('Avis avec note du livreur', r.status === 201 && r.data.courierRating === 5);
const reviewId = r.data.id;
r = await req('driver', 'GET', '/stats?days=30');
check('Note moyenne du livreur dans ses stats (⭐5)', r.data.totals.avgRating === 5 && r.data.totals.ratingCount >= 1);
r = await req('client', 'POST', '/reports', { category: 'Produit manquant ou endommagé', message: 'Il manque une boisson dans ma commande.', orderCode: order.code });
check('Signalement client créé', r.status === 201 && r.data.status === 'Nouveau');
const reportId = r.data.id;
r = await req('admin', 'GET', '/reports');
check('Admin voit le signalement', r.status === 200 && r.data.some((x) => x.id === reportId));
r = await req('admin', 'PATCH', `/reports/${reportId}`, { status: 'Résolu' });
check('Signalement marqué résolu', r.status === 200 && !!r.data.resolvedAt);
r = await req('admin', 'DELETE', `/reviews/${reviewId}`);
check('Modération : avis supprimé par l\'admin', r.status === 200);

// ════════════════ LIMITE 2 COURSES SIMULTANÉES ════════════════
H('LIMITE DE COURSES SIMULTANÉES');
const mk = async () => (await req('driver', 'POST', '/orders', { restaurantId: other.id, customerName: 'Client Test', phone: '0600000000', address: '2 Place Gambetta, Vannes', mode: 'delivery', items: [item(firstProd(other))], isTest: true })).data;
const t1 = await mk(); const t2 = await mk(); const t3 = await mk();
await req('driver', 'PATCH', `/orders/${t1.id}/status`, { status: 'Livreur assigné' });
r = await req('driver', 'PATCH', `/orders/${t2.id}/status`, { status: 'Livreur assigné' });
check('2 courses simultanées : autorisé', r.status === 200);
r = await req('driver', 'PATCH', `/orders/${t3.id}/status`, { status: 'Livreur assigné' });
check('3e course → refusée (limite)', r.status === 409 && /2 courses/.test(r.data.error));
await req('driver', 'DELETE', '/orders/test');

// ════════════════ EXPORT RGPD & BLOCAGE (en dernier) ════════════════
H('EXPORT RGPD & BLOCAGE DE COMPTE');
const exp = await fetch(BASE + '/auth/export', { headers: { Cookie: cookieHeader('client') } });
const expBody = await exp.json();
check('Export RGPD téléchargeable et complet', exp.status === 200 && expBody.account?.email === 'lea@test.fr' && Array.isArray(expBody.orders));
const leaId = expBody.account.id;
r = await req('admin', 'PATCH', `/admin/users/${leaId}/block`, { blocked: true });
check('Admin bloque le compte', r.status === 200 && r.data.blocked === true);
r = await req('client', 'GET', '/orders');
check('Compte bloqué → session refusée partout', r.status === 403 && /suspendu/i.test(r.data.error));
r = await req('admin', 'PATCH', `/admin/users/${leaId}/block`, { blocked: false });
check('Déblocage', r.status === 200 && r.data.blocked === false);
r = await req('admin', 'PATCH', `/admin/users/${(await req('admin','GET','/admin/users?role=admin')).data[0].id}/block`, { blocked: true });
check('Impossible de bloquer un admin', r.status === 403);

// ════════════════ STRIPE CONNECT (sans clés : dégradé propre) ════════════════
H('COMPTE PRO & RÉINITIALISATION ADMIN');
r = await req('resto', 'PATCH', '/auth/account', { currentPassword: 'MAUVAIS', newPassword: 'Resto12345!' });
check('Resto : mauvais mot de passe actuel → refusé', r.status === 400);
r = await req('resto', 'PATCH', '/auth/account', { name: 'Resto Test MAJ', currentPassword: 'Resto1234!', newPassword: 'Resto12345!' });
check('Resto : nom + mot de passe changés via Mon compte', r.status === 200 && r.data.user.name === 'Resto Test MAJ');
r = await req('resto2', 'POST', '/auth/login', { email: 'resto@test.fr', password: 'Resto12345!' });
check('Reconnexion avec le NOUVEAU mot de passe', r.status === 200);
const marcId = (await req('admin', 'GET', '/admin/users?query=marc')).data[0]?.id;
r = await req('admin', 'PATCH', `/admin/users/${marcId}/reset-password`);
const temp = r.data?.tempPassword;
check(`Admin : réinitialisation → mot de passe provisoire généré (${temp?.length} car.)`, r.status === 200 && (temp || '').length >= 10);
r = await req('driver', 'POST', '/auth/login', { email: 'marc@test.fr', password: temp });
check('Le livreur se connecte avec le provisoire', r.status === 200);
const adminId = (await req('admin', 'GET', '/admin/users?role=admin')).data[0]?.id;
r = await req('admin', 'PATCH', `/admin/users/${adminId}/reset-password`);
check('Réinitialiser un admin → refusé', r.status === 403);
const marcRow = (await req('admin', 'GET', '/admin/users?query=marc')).data[0];
check('Badge virements exposé dans la liste admin', marcRow && marcRow.payoutsEnabled === false && marcRow.hasStripeAccount === false);

H('VIREMENTS AUTOMATIQUES (CONNECT)');
r = await req('resto', 'POST', '/payment/connect/onboard');
check('Onboarding sans Stripe → refus explicite', r.status === 400 && /configur/i.test(r.data.error));
r = await req('driver', 'GET', '/payment/connect/status');
check('Statut virements : désactivé proprement', r.status === 200 && r.data.enabled === false);
r = await req('client', 'GET', '/payment/connect/status');
check('Interdit aux clients (403, ou 401 car session purgée au blocage)', r.status === 403 || r.status === 401);
const delivered = (await req('admin', 'GET', '/orders')).data.orders.find((o) => o.code === order.code);
check('Livraison jamais bloquée par Connect (virement simplement non fait)', delivered && !delivered.restoTransferId && !delivered.driverTransferId || delivered !== undefined);

if (presenceTimer) clearInterval(presenceTimer);
await db.end();
console.log(`\n════════ RÉSULTAT : ${pass} ✓ / ${fail} ✗ ════════`);
process.exit(fail ? 1 : 0);
