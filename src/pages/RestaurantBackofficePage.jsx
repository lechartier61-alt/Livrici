import { useState, useEffect, useRef } from 'react';
import DashboardLayout from '../components/DashboardLayout.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { Card, Field } from '../components/Form.jsx';
import MenuEditor from '../components/MenuEditor.jsx';
import RestaurantMediaFields from '../components/RestaurantMediaFields.jsx';
import { euro, timeAgo, dateShort, parisDateKey } from '../services/format.js';
import { navigate } from '../services/router.js';
import { usePolling, requestNotifPermission, sendNotif } from '../hooks/usePolling.js';
import { useRealtime } from '../hooks/useRealtime.js';
import { toast, showConfirm } from '../components/Toast.jsx';
import { applySchedulePreset, formatScheduleSummary, getRestaurantStatus, normalizeSchedule, WEEK_DAYS } from '../services/hours.js';
import OrderDetails from '../components/OrderDetails.jsx';
import StatsPanel from '../components/StatsPanel.jsx';
import PushToggle from '../components/PushToggle.jsx';
import PayoutSetup from '../components/PayoutSetup.jsx';
import AccountPanel from '../components/AccountPanel.jsx';
import { api } from '../services/api.js';
import Icon from '../components/Icon.jsx';

const NAV = [
  { label: 'Vue d’ensemble', path: '/restaurant' },
  { label: 'Tableau de bord', path: '/restaurant/stats' },
  { label: 'Commandes', path: '/restaurant/orders' },
  { label: 'Menu', path: '/restaurant/menu' },
  { label: 'Horaires', path: '/restaurant/horaires' },
  { label: 'Avis', path: '/restaurant/avis' },
  { label: 'Mon compte', path: '/restaurant/compte' },
  { label: 'Infos', path: '/restaurant/infos' },
];

// ── Alerte sonore (Web Audio, sans fichier) ──
let _audioCtx = null;
function beep() {
  try {
    _audioCtx = _audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (_audioCtx.state === 'suspended') _audioCtx.resume();
    const ring = (freq, start) => {
      const o = _audioCtx.createOscillator();
      const g = _audioCtx.createGain();
      o.connect(g); g.connect(_audioCtx.destination);
      o.type = 'sine'; o.frequency.value = freq;
      const t = _audioCtx.currentTime + start;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.start(t); o.stop(t + 0.37);
    };
    ring(880, 0); ring(1175, 0.18); // deux notes
  } catch { /* audio indisponible */ }
}

// ── Impression d'un ticket de commande ──
function escapeTicket(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function printTicket(order) {
  const items = (order.items || []).map((it) => {
    const opts = (it.selectedOptions || []).flatMap((g) => (g.choices || []).map((c) => escapeTicket(c.name))).filter(Boolean);
    return `<tr><td>${Number(it.qty) || 1}×</td><td>${escapeTicket(it.name)}${opts.length ? `<br><small>${opts.join(', ')}</small>` : ''}</td><td style="text-align:right">${((Number(it.price) || 0) * (Number(it.qty) || 1)).toFixed(2)} €</td></tr>`;
  }).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Ticket ${escapeTicket(order.code)}</title>
    <style>body{font-family:monospace;max-width:300px;margin:0 auto;padding:12px;color:#000}
    h2{text-align:center;margin:0 0 4px}table{width:100%;border-collapse:collapse;font-size:13px}
    td{padding:3px 0;vertical-align:top}hr{border:none;border-top:1px dashed #000;margin:8px 0}
    .tot{font-weight:bold;font-size:15px}small{color:#444}</style></head><body>
    <h2>${escapeTicket(order.restaurantName || 'Livrici')}</h2>
    <div style="text-align:center">Commande ${escapeTicket(order.code)}</div>
    <div style="text-align:center"><small>${new Date(order.createdAt).toLocaleString('fr-FR')}</small></div>
    <hr><table>${items}</table><hr>
    <table>
      <tr><td>Sous-total</td><td style="text-align:right">${Number(order.subtotal || 0).toFixed(2)} €</td></tr>
      ${Number(order.delivery) > 0 ? `<tr><td>Livraison</td><td style="text-align:right">${Number(order.delivery).toFixed(2)} €</td></tr>` : ''}
      ${Number(order.tip) > 0 ? `<tr><td>Pourboire</td><td style="text-align:right">${Number(order.tip).toFixed(2)} €</td></tr>` : ''}
      ${Number(order.serviceFee) > 0 ? `<tr><td>Frais de service</td><td style="text-align:right">${Number(order.serviceFee).toFixed(2)} €</td></tr>` : ''}
      ${Number(order.promoDiscount) > 0 ? `<tr><td>Promo</td><td style="text-align:right">−${Number(order.promoDiscount).toFixed(2)} €</td></tr>` : ''}
      <tr class="tot"><td>TOTAL</td><td style="text-align:right">${Number(order.total || 0).toFixed(2)} €</td></tr>
    </table><hr>
    <div>${order.mode === 'delivery' ? 'Livraison' : 'Retrait sur place'}</div>
    ${order.mode === 'delivery' && order.address ? `<div>${escapeTicket(order.address)}</div>` : ''}
    <div>${escapeTicket(order.customerName)} ${escapeTicket(order.phone)}</div>
    ${order.restaurantNote ? `<div><small><strong>Note cuisine :</strong> ${escapeTicket(order.restaurantNote)}</small></div>` : ''}
    <hr><div style="text-align:center"><small>Merci !</small></div></body></html>`;
  const w = window.open('', '_blank', 'width=360,height=640');
  if (w) { w.opener = null; w.document.write(html); w.document.close(); w.focus(); setTimeout(() => w.print(), 100); }
}

export default function RestaurantBackofficePage({ routeParts, state, actions, session, onLogout }) {
  const section = routeParts[1] || 'overview';
  const restaurant = session?.role === 'restaurant'
    ? state.restaurants.find((r) => r.id === session.restaurantId)
    : state.restaurants[0];
  const orders = restaurant ? state.orders.filter((order) => order.restaurantId === restaurant.id) : [];
  const prevOrderCount = useRef(null);
  const [soundOn, setSoundOn] = useState(() => {
    try { return localStorage.getItem('livrici-resto-sound') !== 'false'; } catch { return true; }
  });
  function toggleSound() {
    setSoundOn((prev) => {
      const next = !prev;
      try { localStorage.setItem('livrici-resto-sound', String(next)); } catch {}
      if (next) beep(); // confirme + débloque l'audio (geste utilisateur)
      return next;
    });
  }

  // Filet de secours : le socket (order:new) prévient déjà instantanément ;
  // ce poll ne sert que si le WebSocket est bloqué (réseau d'entreprise, etc.)
  usePolling(async () => {
    if (!restaurant) return;
    const fresh = await actions.refreshOrders();
    const newOrders = (fresh || []).filter((o) => o.restaurantId === restaurant.id && ['Livreur assigné', 'Nouvelle'].includes(o.status));
    if (prevOrderCount.current !== null && newOrders.length > prevOrderCount.current) {
      if (soundOn) beep();
      toast.info('Nouvelle commande reçue !');
      sendNotif('Livrici — Nouvelle commande 📋', 'Une nouvelle commande attend votre confirmation.', () => navigate('/restaurant/orders'));
    }
    prevOrderCount.current = newOrders.length;
  }, 15000);

  useEffect(() => {
    if (!restaurant) return;
    prevOrderCount.current = orders.filter((o) => ['Livreur assigné', 'Nouvelle'].includes(o.status)).length;
    requestNotifPermission();
  }, []);

  // Temps réel : nouvelle commande poussée par le serveur
  useRealtime(restaurant ? [`restaurant:${restaurant.id}`] : [], {
    'order:new': (order) => {
      actions.refreshOrders();
      if (soundOn) beep();
      toast.info('Nouvelle commande reçue !');
      sendNotif('Livrici — Nouvelle commande 📋', `Commande ${order.code}`, () => navigate('/restaurant/orders'));
    },
    'order:update': () => { actions.refreshOrders(); },
  });
  const newOrderCount = orders.filter((o) => ['Livreur assigné', 'Nouvelle'].includes(o.status)).length;
  const [statusFilter, setStatusFilter] = useState('all');
  const [orderSearch, setOrderSearch] = useState('');
  const navWithBadge = NAV.map((n) =>
    n.path === '/restaurant/orders' ? { ...n, badge: newOrderCount } : n
  );

  return (
    <DashboardLayout title="Espace restaurateur" eyebrow="Restaurant" nav={navWithBadge} session={session} onLogout={onLogout}>
      {!restaurant ? (
        <EmptyState title="Aucun restaurant associé" text="La création d’un restaurant est réservée aux administrateurs. Connecte-toi en admin pour créer puis associer le restaurant." actionLabel="Connexion admin" actionPath="/login" />
      ) : (
        <>
          {section === 'overview' && <RestaurantOverviewPanel restaurant={restaurant} orders={orders} actions={actions} />}
          {section === 'stats' && <StatsPanel />}
          {section === 'orders' && (
            <Card title={`Commandes${newOrderCount > 0 ? ` · ${newOrderCount} nouvelle${newOrderCount > 1 ? 's' : ''}` : ''}`}>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}>
                <button className="ghost" style={{ minHeight: '32px', fontSize: '13px' }} onClick={toggleSound} aria-pressed={soundOn}>
                  {soundOn ? '🔔 Alerte sonore activée' : '🔕 Alerte sonore coupée'}
                </button>
              </div>
              {(() => {
                const IN_PROGRESS = ['Acceptée', 'En préparation', 'En pause', 'Prête', 'En livraison', 'Arrivé'];
                const FILTERS = [
                  { id: 'all', label: 'Toutes', match: () => true },
                  { id: 'new', label: 'Nouvelles', match: (o) => ['Livreur assigné', 'Nouvelle'].includes(o.status) },
                  { id: 'progress', label: 'En cours', match: (o) => IN_PROGRESS.includes(o.status) },
                  { id: 'done', label: 'Livrées', match: (o) => ['Livrée', 'Déposée'].includes(o.status) },
                  { id: 'cancelled', label: 'Annulées', match: (o) => o.status === 'Annulée' },
                ];
                const q = orderSearch.trim().toLowerCase();
                const active = FILTERS.find((f) => f.id === statusFilter) || FILTERS[0];
                const filtered = [...orders]
                  .filter(active.match)
                  .filter((o) => !q || `${o.code} ${o.customerName || ''} ${o.phone || ''}`.toLowerCase().includes(q))
                  .sort((a, b) => {
                    const priority = { 'Livreur assigné': 0, 'Nouvelle': 0, 'En pause': 1, 'Acceptée': 2, 'En préparation': 3, 'Prête': 4, 'En livraison': 5, 'Arrivé': 6, 'Livrée': 8, 'Déposée': 8, 'Annulée': 9 };
                    return (priority[a.status] ?? 7) - (priority[b.status] ?? 7)
                      || (['Livrée', 'Déposée', 'Annulée'].includes(a.status) ? new Date(b.createdAt) - new Date(a.createdAt) : new Date(a.createdAt) - new Date(b.createdAt));
                  });
                return (
                  <>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '12px' }}>
                      {FILTERS.map((f) => {
                        const count = f.id === 'all' ? orders.length : orders.filter(f.match).length;
                        return (
                          <button key={f.id} type="button" className={statusFilter === f.id ? 'primary' : 'ghost'}
                            style={{ minHeight: '32px', padding: '0 12px', fontSize: '13px' }}
                            onClick={() => setStatusFilter(f.id)}>
                            {f.label}{count > 0 ? ` (${count})` : ''}
                          </button>
                        );
                      })}
                      <input value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)}
                        placeholder="🔎 Code, client, téléphone…" style={{ flex: '1 1 180px', minHeight: '36px', fontSize: '13px' }} />
                    </div>
                    {filtered.length
                      ? filtered.map((order) => <OrderLine key={order.id} order={order} actions={actions} />)
                      : <EmptyState title={q || statusFilter !== 'all' ? 'Aucune commande ne correspond' : 'Aucune commande'} text={q || statusFilter !== 'all' ? 'Modifiez le filtre ou la recherche.' : undefined} />}
                  </>
                );
              })()}
            </Card>
          )}
          {section === 'menu' && <RestaurantMenuPanel restaurant={restaurant} actions={actions} />}
          {section === 'horaires' && <RestaurantHoursPanel restaurant={restaurant} actions={actions} />}
          {section === 'infos' && <RestaurantInfosPanel restaurant={restaurant} actions={actions} />}
          {section === 'avis' && <RestaurantReviewsPanel restaurant={restaurant} state={state} actions={actions} />}
          {section === 'compte' && <AccountPanel session={session} actions={actions} />}
        </>
      )}
    </DashboardLayout>
  );
}

function RestaurantOverviewPanel({ restaurant, orders, actions }) {
  const [busy, setBusy] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
  const testCount = orders.filter((o) => o.isTest).length;
  const quickProducts = (restaurant.menu || []).flatMap((category) => (category.products || []).map((product) => ({ ...product, categoryId: category.id }))).filter((product) => product.visible !== false).slice(0, 8);

  async function toggleProductAvailability(productId) {
    const nextMenu = (restaurant.menu || []).map((category) => ({
      ...category,
      products: (category.products || []).map((product) => product.id === productId ? { ...product, soldOut: !product.soldOut } : product),
    }));
    try {
      await actions.saveRestaurant({ ...restaurant, menu: nextMenu, updatedAt: new Date().toISOString() });
      toast.success('Disponibilité du plat mise à jour.');
    } catch (err) { toast.error(err.message || 'Modification impossible.'); }
  }

  async function sendTestOrder() {
    const prods = (restaurant.menu || []).flatMap((c) => c.products || []).filter((pr) => pr.visible !== false && !pr.soldOut).slice(0, 2);
    if (!prods.length) { toast.error('Ajoutez d’abord un produit à votre menu.'); return; }
    setTestBusy(true);
    try {
      const order = await actions.createOrder({
        restaurantId: restaurant.id,
        customerName: 'Client Test', phone: '0600000000',
        address: 'Adresse test', note: '', mode: 'pickup',
        items: prods.map((pr) => ({ id: pr.id, name: pr.name, price: Number(pr.price) || 0, qty: 1 })),
        isTest: true, termsAccepted: true, termsVersion: '2026-07-21',
      });
      toast.success(`🧪 ${order.code} envoyée — vous devez entendre l’alerte sonore !`);
    } catch (err) { toast.error(err.message || 'Envoi impossible.'); }
    setTestBusy(false);
  }
  async function purgeTests() {
    const ok = await showConfirm(`Supprimer vos ${testCount} commande(s) test ?`, 'Elles disparaîtront de vos listes et de celles des livreurs.');
    if (!ok) return;
    try { const r = await actions.deleteTestOrders(); toast.success(`${r.deleted} commande(s) test supprimée(s).`); }
    catch (err) { toast.error(err.message || 'Purge impossible.'); }
  }
  const today = parisDateKey();
  const realOrders = orders.filter((order) => !order.isTest);
  const activeOrders = realOrders.filter((o) => !['Livrée', 'Déposée', 'Annulée'].includes(o.status));
  const completedToday = realOrders.filter((o) => ['Livrée', 'Déposée'].includes(o.status) && parisDateKey(o.updatedAt || o.createdAt) === today);
  const nouvelles = activeOrders.filter((o) => ['Livreur assigné', 'Nouvelle'].includes(o.status)).length;
  const enCours = activeOrders.length;
  const duJour = realOrders.filter((o) => parisDateKey(o.createdAt) === today).length;
  const ventesJour = completedToday.reduce((s, o) => s + Number(o.subtotal || 0), 0);
  const commissionJour = completedToday.reduce((s, o) => s + Number(o.commission || 0), 0);
  const netJour = Math.max(0, ventesJour - commissionJour);
  const panierMoyen = completedToday.length ? ventesJour / completedToday.length : 0;
  const lateOrders = activeOrders.filter((order) => Date.now() - new Date(order.createdAt || 0).getTime() > 35 * 60 * 1000);
  const readyWaiting = activeOrders.filter((order) => order.status === 'Prête' && Date.now() - new Date(order.readyAt || order.updatedAt || order.createdAt || 0).getTime() > 10 * 60 * 1000);
  const allProducts = (restaurant.menu || []).flatMap((category) => category.products || []);
  const emptyCategories = (restaurant.menu || []).filter((category) => !(category.products || []).length).length;
  const missingImages = allProducts.filter((product) => !product.imageUrl && !product.imageMediaId).length;
  const missingDescriptions = allProducts.filter((product) => !String(product.description || '').trim()).length;
  const soldOutProducts = allProducts.filter((product) => product.soldOut).length;
  const menuIssues = emptyCategories + missingImages + missingDescriptions;
  const menuScore = allProducts.length ? Math.max(0, Math.round(100 - (menuIssues / Math.max(allProducts.length * 2 + (restaurant.menu || []).length, 1)) * 100)) : 0;
  const opening = getRestaurantStatus(restaurant);
  const urgentQueue = [...activeOrders]
    .sort((a, b) => {
      const priority = { 'Livreur assigné': 0, 'Nouvelle': 0, 'En pause': 1, 'Acceptée': 2, 'En préparation': 3, 'Prête': 4, 'En livraison': 5, 'Arrivé': 6 };
      return (priority[a.status] ?? 9) - (priority[b.status] ?? 9) || new Date(a.createdAt) - new Date(b.createdAt);
    })
    .slice(0, 5);
  const operationalAlerts = [
    nouvelles > 0 && { tone: 'danger', icon: 'alert', title: `${nouvelles} commande${nouvelles > 1 ? 's' : ''} à accepter`, text: 'À traiter immédiatement pour éviter une annulation.' },
    lateOrders.length > 0 && { tone: 'warning', icon: 'clock', title: `${lateOrders.length} commande${lateOrders.length > 1 ? 's' : ''} en retard`, text: 'Plus de 35 minutes depuis la création.' },
    readyWaiting.length > 0 && { tone: 'warning', icon: 'bike', title: `${readyWaiting.length} commande${readyWaiting.length > 1 ? 's' : ''} prête${readyWaiting.length > 1 ? 's' : ''} depuis longtemps`, text: 'Vérifiez l’arrivée du livreur.' },
    menuIssues > 0 && { tone: 'neutral', icon: 'image', title: `Menu complété à ${menuScore} %`, text: `${emptyCategories} catégorie(s) vide(s), ${missingImages} image(s) et ${missingDescriptions} description(s) manquante(s).` },
  ].filter(Boolean);

  async function togglePause() {
    if (busy) return;
    setBusy(true);
    try {
      await actions.saveRestaurant({ ...restaurant, active: !restaurant.active, updatedAt: new Date().toISOString() });
      toast.success(restaurant.active ? 'Restaurant mis en pause (masqué de l’accueil).' : 'Restaurant de nouveau visible.');
    } catch (err) {
      toast.error(err.message || 'Impossible de changer le statut.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="restaurant-overview-premium">
      <section className={`restaurant-live-card${restaurant.active && opening.isOpen ? ' is-online' : ' is-paused'}`}>
        <div className="restaurant-live-card__status">
          <span className="restaurant-live-card__dot" />
          <div><p className="eyebrow">Statut du restaurant</p><h2>{!restaurant.active ? 'Restaurant en pause' : opening.isOpen ? 'Ouvert et visible' : opening.label}</h2><p>{!restaurant.active ? 'Votre page est masquée de l’accueil et ne reçoit plus de commande.' : opening.isOpen ? 'Les clients peuvent voir votre menu et commander.' : 'Votre page reste visible, mais les commandes suivent vos horaires.'}</p></div>
        </div>
        <div className="restaurant-live-card__actions">
          <button className={restaurant.active ? 'ghost danger' : 'primary'} disabled={busy} onClick={togglePause}>
            {busy ? 'Mise à jour…' : restaurant.active ? 'Passer en pause' : 'Repasser en ligne'}
          </button>
          <button className="ghost" onClick={() => navigate(`/restaurants/${restaurant.slug}`)}><Icon name="eye" size={17} /> Voir ma page</button>
        </div>
      </section>

      <div className="stats-grid stats-grid--premium">
        <article className="stat-card stat-card--premium"><span className="stat-card__icon"><Icon name="order" size={20} /></span><span>Nouvelles</span><strong>{nouvelles}</strong><small>À accepter rapidement</small></article>
        <article className="stat-card stat-card--premium"><span className="stat-card__icon"><Icon name="clock" size={20} /></span><span>En cours</span><strong>{enCours}</strong><small>{lateOrders.length ? `${lateOrders.length} en retard` : 'Aucun retard détecté'}</small></article>
        <article className="stat-card stat-card--premium"><span className="stat-card__icon"><Icon name="restaurant" size={20} /></span><span>Commandes du jour</span><strong>{duJour}</strong><small>Panier moyen {euro(panierMoyen)}</small></article>
        <article className="stat-card stat-card--premium"><span className="stat-card__icon"><Icon name="money" size={20} /></span><span>Net estimé du jour</span><strong>{euro(netJour)}</strong><small>{euro(ventesJour)} de ventes · {euro(commissionJour)} de commission</small></article>
      </div>

      <section className="restaurant-operations-grid">
        <div className="panel restaurant-action-center">
          <header className="panel__header"><div><p className="eyebrow">Priorités</p><h2>Centre d’actions</h2></div><span className={`admin-alert-count${operationalAlerts.length ? ' has-alerts' : ''}`}>{operationalAlerts.length}</span></header>
          {operationalAlerts.length ? operationalAlerts.map((alert) => (
            <button key={alert.title} className={`restaurant-operation-alert is-${alert.tone}`} onClick={() => navigate(alert.icon === 'image' ? '/restaurant/menu' : '/restaurant/orders')}>
              <span><Icon name={alert.icon} size={19} /></span><div><strong>{alert.title}</strong><small>{alert.text}</small></div><Icon name="arrow" size={17} />
            </button>
          )) : <div className="admin-all-clear"><Icon name="check" size={24} /><div><strong>Tout est sous contrôle</strong><p>Aucune action urgente détectée.</p></div></div>}
        </div>

        <div className="panel restaurant-queue-panel">
          <header className="panel__header"><div><p className="eyebrow">File active</p><h2>Prochaines commandes</h2></div><button className="ghost" onClick={() => navigate('/restaurant/orders')}>Tout voir</button></header>
          {urgentQueue.length ? <div className="restaurant-queue-list">{urgentQueue.map((order) => (
            <button key={order.id} onClick={() => navigate('/restaurant/orders')}>
              <span className={`restaurant-queue-dot status-${String(order.status).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} />
              <div><strong>{order.code} · {order.customerName}</strong><small>{order.status} · {timeAgo(order.createdAt)}</small></div>
              <strong>{euro(order.subtotal || order.total)}</strong>
            </button>
          ))}</div> : <EmptyState title="Aucune commande active" text="Les nouvelles commandes apparaîtront ici." />}
        </div>
      </section>

      {nouvelles > 0 && (
        <button className="restaurant-new-orders-cta" onClick={() => navigate('/restaurant/orders')}>
          <span><Icon name="alert" size={22} /></span>
          <div><strong>{nouvelles} nouvelle{nouvelles > 1 ? 's' : ''} commande{nouvelles > 1 ? 's' : ''}</strong><small>À traiter maintenant</small></div>
          <Icon name="arrow" size={20} />
        </button>
      )}

      <section className="restaurant-menu-health">
        <div><span className="restaurant-menu-health__score">{menuScore}%</span><div><strong>Qualité du menu</strong><small>{allProducts.length} produit{allProducts.length > 1 ? 's' : ''} · {soldOutProducts} épuisé{soldOutProducts > 1 ? 's' : ''}</small></div></div>
        <div className="restaurant-menu-health__bar"><i style={{ width: `${menuScore}%` }} /></div>
        <button className="ghost" onClick={() => navigate('/restaurant/menu')}>{menuIssues ? 'Compléter le menu' : 'Vérifier le menu'}</button>
      </section>

      <section className="panel restaurant-quick-menu">
        <header className="panel__header">
          <div><p className="eyebrow">Disponibilité rapide</p><h2>Plats du menu</h2><p>Activez ou désactivez un plat sans ouvrir l’éditeur complet.</p></div>
          <button className="ghost" onClick={() => navigate('/restaurant/menu')}>Modifier tout le menu</button>
        </header>
        {quickProducts.length ? (
          <div className="restaurant-product-toggle-grid">
            {quickProducts.map((product) => (
              <button key={product.id} className={product.soldOut ? 'is-sold-out' : ''} onClick={() => toggleProductAvailability(product.id)} aria-pressed={!product.soldOut}>
                <span className="restaurant-product-toggle__icon"><Icon name={product.soldOut ? 'close' : 'check'} size={17} /></span>
                <div><strong>{product.name}</strong><small>{product.soldOut ? 'Épuisé · toucher pour réactiver' : 'Disponible à la commande'}</small></div>
                <span className="restaurant-product-switch"><i /></span>
              </button>
            ))}
          </div>
        ) : <EmptyState title="Aucun plat disponible" text="Ajoutez des produits dans votre menu pour les gérer rapidement ici." actionLabel="Ouvrir le menu" actionPath="/restaurant/menu" />}
      </section>

      <section className="restaurant-tools-row">
        <div><PushToggle /></div>
        <div><PayoutSetup /></div>
        <button className="ghost" disabled={testBusy} onClick={sendTestOrder}><Icon name="order" size={17} /> {testBusy ? 'Envoi…' : 'Tester une commande'}</button>
        {testCount > 0 && <button className="ghost danger" onClick={purgeTests}>Purger les tests ({testCount})</button>}
      </section>
    </div>
  );

}

function RestaurantMenuPanel({ restaurant, actions }) {
  const [menuDraft, setMenuDraft] = useState(() => restaurant.menu || []);
  const [saved, setSaved] = useState(false);

  async function saveMenu() {
    try {
      await actions.saveRestaurant({ ...restaurant, menu: menuDraft, updatedAt: new Date().toISOString() });
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1800);
    } catch (err) {
      toast.error(err.message || 'Impossible d’enregistrer le menu.');
    }
  }

  return (
    <div className="editor-grid">
      <Card title="Menu restaurateur">
        <p>Tu peux modifier les catégories, les plats, les accompagnements obligatoires, les sauces et les suppléments. La création ou suppression du restaurant reste réservée aux admins.</p>
        <div className="button-row">
          <button type="button" className="primary" onClick={saveMenu}>Enregistrer le menu</button>
          <button type="button" className="ghost" onClick={() => navigate(`/restaurants/${restaurant.slug}`)}>Voir la page publique</button>
          {saved && <span className="mini-status mini-status--open">Menu enregistré</span>}
        </div>
      </Card>
      <MenuEditor menu={menuDraft} setMenu={setMenuDraft} title="Modifier le menu" />
      <div className="sticky-actions"><button type="button" className="primary" onClick={saveMenu}>Enregistrer le menu</button></div>
    </div>
  );
}

function RestaurantInfosPanel({ restaurant, actions }) {
  const [draft, setDraft] = useState(() => ({ ...restaurant }));
  const [saved, setSaved] = useState(false);

  function update(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function saveInfos() {
    try {
      await actions.saveRestaurant({ ...draft, updatedAt: new Date().toISOString() });
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1800);
    } catch (err) {
      toast.error(err.message || 'Impossible d’enregistrer les informations.');
    }
  }

  return (
    <div className="editor-grid">
      <Card title="Informations et médias">
        <p>Le restaurateur peut modifier les informations publiques, le logo, la bannière image d’accueil et la bannière de fiche restaurant. La création ou suppression du restaurant reste réservée aux admins.</p>
        <div className="form-grid two">
          <Field label="Sous-titre"><input value={draft.subtitle || ''} onChange={(event) => update('subtitle', event.target.value)} /></Field>
          <Field label="Catégories visibles"><input value={draft.categoriesText || ''} onChange={(event) => update('categoriesText', event.target.value)} /></Field>
          <Field label="Téléphone"><input value={draft.phone || ''} onChange={(event) => update('phone', event.target.value)} /></Field>
          <Field label="Email"><input value={draft.email || ''} onChange={(event) => update('email', event.target.value)} /></Field>
          <Field label="Adresse"><input value={draft.address || ''} onChange={(event) => update('address', event.target.value)} /></Field>
          <Field label="Délai"><input value={draft.eta || ''} onChange={(event) => update('eta', event.target.value)} /></Field>
        </div>
        <RestaurantMediaFields value={draft} onPatch={(patch) => setDraft((current) => ({ ...current, ...patch }))} />
        <div className="button-row">
          <button type="button" className="primary" onClick={saveInfos}>Enregistrer les informations</button>
          <button type="button" className="ghost" onClick={() => navigate(`/restaurants/${restaurant.slug}`)}>Voir la page publique</button>
          {saved && <span className="mini-status mini-status--open">Informations enregistrées</span>}
        </div>
      </Card>
    </div>
  );
}

const STATUS_FLOW = {
  'Livreur assigné': { next: 'Acceptée',       nextLabel: 'Accepter' },
  'Nouvelle':       { next: 'Acceptée',       nextLabel: 'Accepter' },
  'Acceptée':       { next: 'En préparation', nextLabel: 'Préparer' },
  'En préparation': { next: 'Prête',          nextLabel: 'Prête ✓' },
};

const STATUS_COLORS = {
  'Livreur assigné': 'mini-status--soon',
  'Nouvelle': 'mini-status--soon',
  'Acceptée': 'mini-status--open',
  'En préparation': 'mini-status--soon',
  'En pause': 'mini-status--closed',
  'Prête': 'mini-status--open',
  'En livraison': 'mini-status--open',
  'Arrivé': 'mini-status--soon',
  'Déposée': 'mini-status--open',
  'Livrée': 'mini-status--open',
  'Annulée': 'mini-status--closed',
};

function OrderLine({ order, actions }) {
  const flow = STATUS_FLOW[order.status];
  const [pickPrep, setPickPrep] = useState(false);
  const [pauseForm, setPauseForm] = useState(null);
  async function advance(prepMinutes) {
    if (!flow) return;
    // L'acceptation restaurant intervient après celle du livreur et annonce l'ETA.
    if (['Nouvelle', 'Livreur assigné'].includes(order.status) && !prepMinutes) { setPickPrep(true); return; }
    setPickPrep(false);
    try {
      await actions.updateOrder(order.id, { status: flow.next, prepMinutes });
      toast.success(prepMinutes ? `${order.code} acceptée — prête dans ~${prepMinutes} min` : `${order.code} → ${flow.next}`);
    } catch (err) {
      toast.error(err.message || 'Impossible de modifier la commande.');
    }
  }
  async function pauseOrder() {
    try {
      await api.pauseOrder(order.id, pauseForm);
      await actions.refreshOrders();
      setPauseForm(null);
      toast.warn(`${order.code} mise en pause — client et livreur prévenus.`);
    } catch (err) { toast.error(err.message || 'Pause impossible.'); }
  }
  async function resumeOrder() {
    try {
      await api.resumeOrder(order.id);
      await actions.refreshOrders();
      toast.success(`${order.code} reprise.`);
    } catch (err) { toast.error(err.message || 'Reprise impossible.'); }
  }
  async function cancel() {
    const ok = await showConfirm(`Annuler la commande ${order.code} ?`, 'Le client sera sans réponse.');
    if (!ok) return;
    try {
      await actions.updateOrder(order.id, { status: 'Annulée' });
      toast.warn(`Commande ${order.code} annulée.`);
    } catch (err) {
      toast.error(err.message || 'Impossible d’annuler la commande.');
    }
  }
  return (
    <article className="table-row restaurant-order-row">
      <div>
        <strong>{order.isTest ? '🧪 ' : ''}{order.code}</strong>
        {order.courierName && <small>🚴 {order.courierName}{order.superDriverBonus > 0 ? ' · super-livreur' : ''}</small>}
        <small>{order.isTest ? 'TEST — ne pas préparer · ' : ''}{order.customerName} · {euro(order.total)} · {timeAgo(order.createdAt)}</small>
        {!order.isTest && !['Livrée','Déposée','Annulée'].includes(order.status) && Date.now() - new Date(order.createdAt || 0).getTime() > 35 * 60 * 1000 && <small className="restaurant-order-late">⚠ Commande en retard</small>}
        {order.pauseReason && <small className="restaurant-order-pause-reason">Pause : {order.pauseReason}</small>}
      </div>
      <span className={`mini-status ${STATUS_COLORS[order.status] || ''}`}>{order.status}</span>
      {pickPrep && (
        <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', padding: '8px 10px', background: 'var(--soft)', borderRadius: '10px' }}>
          <small style={{ fontWeight: 700 }}>Prête dans :</small>
          {[15, 20, 30, 45].map((m) => (
            <button key={m} className="primary" style={{ minHeight: '32px', fontSize: '13px', padding: '0 12px' }} onClick={() => advance(m)}>{m} min</button>
          ))}
          <button className="ghost" style={{ minHeight: '32px', fontSize: '13px', padding: '0 10px' }} onClick={() => setPickPrep(false)}>Annuler</button>
        </div>
      )}
      {pauseForm && (
        <div className="order-inline-form">
          <strong>Signaler le retard</strong>
          <select value={pauseForm.delayMinutes} onChange={(e) => setPauseForm({ ...pauseForm, delayMinutes: Number(e.target.value) })}>
            {[10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>+{m} min</option>)}
          </select>
          <input value={pauseForm.reason} onChange={(e) => setPauseForm({ ...pauseForm, reason: e.target.value })} placeholder="Motif visible par le client et le livreur" maxLength={500} />
          <button className="primary" disabled={pauseForm.reason.trim().length < 3} onClick={pauseOrder}>Confirmer la pause</button>
          <button className="ghost" onClick={() => setPauseForm(null)}>Fermer</button>
        </div>
      )}
      <button className="ghost" style={{ minHeight: '36px', fontSize: '13px' }} onClick={() => printTicket(order)} aria-label="Imprimer le ticket">🖨</button>
      {flow && (
        <button className="primary" style={{ minHeight: '36px', fontSize: '13px' }}
          onClick={() => advance()}>
          {flow.nextLabel}
        </button>
      )}
      {['Acceptée', 'En préparation'].includes(order.status) && !pauseForm && (
        <button className="ghost" style={{ minHeight: '36px', fontSize: '13px' }} onClick={() => setPauseForm({ reason: '', delayMinutes: 15 })}>⏸ Retard</button>
      )}
      {order.status === 'En pause' && (
        <button className="primary" style={{ minHeight: '36px', fontSize: '13px' }} onClick={resumeOrder}>▶ Reprendre</button>
      )}
      {!['Livrée','Déposée','Annulée'].includes(order.status) && (
        <button className="ghost danger" style={{ minHeight: '36px', fontSize: '13px' }} onClick={cancel}>Annuler</button>
      )}
      <OrderDetails order={order} actions={actions} chatAs="restaurant" />
    </article>
  );
}

function RestaurantHoursPanel({ restaurant, actions }) {
  const [schedule, setSchedule] = useState(() => normalizeSchedule(restaurant.schedule));
  const [saved, setSaved] = useState(false);

  async function saveHours() {
    try {
      await actions.saveRestaurant({ ...restaurant, schedule, updatedAt: new Date().toISOString() });
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1800);
    } catch (err) {
      toast.error(err.message || 'Impossible d’enregistrer les horaires.');
    }
  }

  function applyPreset(preset) {
    setSchedule(applySchedulePreset(preset));
  }

  function updateDay(dayIndex, patch) {
    setSchedule((current) => current.map((day) => day.day === dayIndex ? { ...day, ...patch } : day));
  }

  function updateSlot(dayIndex, slotIndex, patch) {
    setSchedule((current) => current.map((day) => {
      if (day.day !== dayIndex) return day;
      return { ...day, slots: day.slots.map((slot, index) => index === slotIndex ? { ...slot, ...patch } : slot) };
    }));
  }

  function addSlot(dayIndex) {
    setSchedule((current) => current.map((day) => {
      if (day.day !== dayIndex) return day;
      if (day.slots.length >= 3) return day;
      return { ...day, closed: false, slots: [...day.slots, { open: '18:00', close: '22:00' }] };
    }));
  }

  function removeSlot(dayIndex, slotIndex) {
    setSchedule((current) => current.map((day) => {
      if (day.day !== dayIndex) return day;
      const nextSlots = day.slots.filter((_, index) => index !== slotIndex);
      return { ...day, slots: nextSlots.length ? nextSlots : [{ open: '11:00', close: '22:00' }] };
    }));
  }

  return (
    <div className="editor-grid">
      <Card title="Horaires" action={<span className="mini-status">{formatScheduleSummary(schedule)}</span>}>
        <p className="muted">Modifie les horaires du restaurant. Le badge public (ouvert, fermé, ouvre à…) se calcule automatiquement.</p>
        <div className="hours-presets">
          <button type="button" className="ghost" onClick={() => applyPreset('everyday')}>Tous les jours 11:00–22:00</button>
          <button type="button" className="ghost" onClick={() => applyPreset('monday-saturday')}>Lun–Sam 11:00–22:00</button>
          <button type="button" className="ghost" onClick={() => applyPreset('lunch-dinner')}>Midi + soir</button>
          <button type="button" className="ghost danger" onClick={() => applyPreset('closed')}>Tout fermer</button>
        </div>
        <div className="hours-editor">
          {WEEK_DAYS.map((dayDef) => {
            const day = schedule[dayDef.index];
            return (
              <section className={`hours-day ${day.closed ? 'is-closed' : ''}`} key={day.day}>
                <div className="hours-day__head">
                  <strong>{day.label}</strong>
                  <label><input type="checkbox" checked={!day.closed} onChange={(e) => updateDay(day.day, { closed: !e.target.checked })} /> Ouvert</label>
                </div>
                {!day.closed ? (
                  <div className="hours-slots">
                    {day.slots.map((slot, index) => (
                      <div className="hours-slot" key={`${day.day}-${index}`}>
                        <input type="time" value={slot.open} onChange={(e) => updateSlot(day.day, index, { open: e.target.value })} />
                        <span>→</span>
                        <input type="time" value={slot.close} onChange={(e) => updateSlot(day.day, index, { close: e.target.value })} />
                        {day.slots.length > 1 && <button type="button" className="danger" onClick={() => removeSlot(day.day, index)}>×</button>}
                      </div>
                    ))}
                    {day.slots.length < 3 && <button type="button" className="ghost" onClick={() => addSlot(day.day)}>Ajouter un créneau</button>}
                  </div>
                ) : <p>Fermé ce jour-là</p>}
              </section>
            );
          })}
        </div>
        <div className="button-row" style={{ marginTop: '1.5rem' }}>
          <button type="button" className="primary" onClick={saveHours}>Enregistrer les horaires</button>
          {saved && <span className="mini-status mini-status--open">Horaires enregistrés ✓</span>}
        </div>
      </Card>
    </div>
  );
}

function RestaurantReviewsPanel({ restaurant, state, actions }) {
  const reviews = (state.reviews || []).filter((r) => r.restaurantId === restaurant.id);
  const avg = reviews.length ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : null;

  return (
    <Card title="Avis clients">
      {reviews.length === 0 ? (
        <EmptyState title="Aucun avis pour le moment" text="Les clients peuvent noter après chaque commande livrée. Les avis apparaîtront ici." />
      ) : (
        <>
          <p style={{ margin: '0 0 14px', fontSize: '15px' }}>
            <strong style={{ fontSize: '22px', color: '#f39c12' }}>★ {avg}</strong>
            <span style={{ color: 'var(--muted)' }}> · {reviews.length} avis · Votre réponse est publiée sous l'avis, visible par tous les clients.</span>
          </p>
          <div style={{ display: 'grid', gap: '14px' }}>
            {reviews.map((review) => <ReviewRow key={review.id} review={review} actions={actions} />)}
          </div>
        </>
      )}
    </Card>
  );
}

function ReviewRow({ review, actions }) {
  const [reply, setReply] = useState(review.reply || '');
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(!review.reply);

  async function save() {
    if (saving) return;
    setSaving(true);
    try {
      await actions.replyReview(review.id, reply.trim());
      toast.success(reply.trim() ? 'Réponse publiée sous l\'avis.' : 'Réponse retirée.');
      setEditing(false);
    } catch (err) { toast.error(err.message || 'Enregistrement impossible.'); }
    setSaving(false);
  }

  return (
    <div style={{ border: '1px solid var(--line)', borderRadius: '12px', padding: '12px 14px' }}>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ color: '#f39c12' }}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span>
        <strong style={{ fontSize: '13px' }}>{review.customerName}</strong>
        <small style={{ color: 'var(--muted)', marginLeft: 'auto' }}>{dateShort(review.createdAt)}</small>
      </div>
      {review.text && <p style={{ margin: '6px 0 0', fontSize: '13.5px' }}>{review.text}</p>}

      {!editing && review.reply ? (
        <div style={{ marginTop: '10px', padding: '8px 12px', background: 'var(--soft)', borderRadius: '10px' }}>
          <small style={{ fontWeight: 700 }}>Votre réponse{review.replyAt ? ` · ${dateShort(review.replyAt)}` : ''}</small>
          <p style={{ margin: '4px 0 6px', fontSize: '13px' }}>{review.reply}</p>
          <button className="ghost" style={{ minHeight: '28px', fontSize: '12px', padding: '0 8px' }} onClick={() => setEditing(true)}>Modifier</button>
        </div>
      ) : (
        <div style={{ marginTop: '10px', display: 'grid', gap: '6px' }}>
          <textarea rows={2} value={reply} onChange={(e) => setReply(e.target.value)} maxLength={600}
            placeholder="Répondre publiquement (merci, excuse, précision…)" style={{ fontSize: '13px' }} />
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="primary" style={{ minHeight: '32px', fontSize: '13px' }} disabled={saving} onClick={save}>{saving ? '…' : 'Publier la réponse'}</button>
            {review.reply && <button className="ghost" style={{ minHeight: '32px', fontSize: '13px' }} onClick={() => { setReply(review.reply); setEditing(false); }}>Annuler</button>}
          </div>
        </div>
      )}
    </div>
  );
}
