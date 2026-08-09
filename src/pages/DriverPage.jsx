import { useEffect, useState } from 'react';
import DashboardLayout from '../components/DashboardLayout.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { Card } from '../components/Form.jsx';
import { euro, timeAgo, parisDateKey } from '../services/format.js';
import { usePolling, requestNotifPermission, sendNotif } from '../hooks/usePolling.js';
import { useRealtime } from '../hooks/useRealtime.js';
import { api } from '../services/api.js';
import { toast, showConfirm } from '../components/Toast.jsx';
import { navigate } from '../services/router.js';
import OrderDetails from '../components/OrderDetails.jsx';
import DriverLocationShare from '../components/DriverLocationShare.jsx';
import StatsPanel from '../components/StatsPanel.jsx';
import PushToggle from '../components/PushToggle.jsx';
import PayoutSetup from '../components/PayoutSetup.jsx';
import AccountPanel from '../components/AccountPanel.jsx';
import Icon from '../components/Icon.jsx';

const NAV = [
  { label: 'Accueil', path: '/livreur/accueil' },
  { label: 'Courses', path: '/livreur/courses' },
  { label: 'Gains', path: '/livreur/gains' },
  { label: 'Mon compte', path: '/livreur/compte' },
];

function routeDestination(order) {
  if (!order) return '';
  const toCustomer = ['Prête', 'En livraison', 'Arrivé'].includes(order.status);
  return toCustomer ? (order.address || '') : (order.restaurantAddress || order.address || '');
}

function openDirections(address) {
  if (!String(address || '').trim()) { toast.error('Adresse GPS indisponible pour cette course.'); return; }
  const q = encodeURIComponent(address);
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  window.open(isIOS ? `maps://?daddr=${q}&dirflg=d` : `https://www.google.com/maps/dir/?api=1&destination=${q}&travelmode=driving`, '_blank');
}

export default function DriverPage({ routeParts, state, actions, session, onLogout }) {
  const [testBusy, setTestBusy] = useState(false);
  async function sendTestRun() {
    const resto = (state.restaurants || []).find((r) => !r.comingSoon && (r.menu || []).some((c) => (c.products || []).some((p) => p.visible !== false && !p.soldOut)));
    if (!resto) { toast.error('Aucun restaurant disponible pour un test.'); return; }
    const pr = resto.menu.flatMap((c) => c.products || []).find((p) => p.visible !== false && !p.soldOut);
    setTestBusy(true);
    try {
      const order = await actions.createOrder({
        restaurantId: resto.id, customerName: 'Client Test', phone: '0600000000',
        address: '2 Place Gambetta, Vannes', note: '', mode: 'delivery',
        items: [{ id: pr.id, name: pr.name, price: Number(pr.price) || 0, qty: 1 }],
        isTest: true, termsAccepted: true, termsVersion: '2026-07-21',
      });
      toast.success(`🧪 Course test ${order.code} créée — elle apparaît dans vos courses disponibles.`);
    } catch (err) { toast.error(err.message || 'Création impossible.'); }
    setTestBusy(false);
  }
  async function purgeTests() {
    try { const r = await actions.deleteTestOrders(); toast.success(`${r.deleted} course(s) test supprimée(s).`); }
    catch (err) { toast.error(err.message || 'Purge impossible.'); }
  }
  const hasTests = (state.orders || []).some((o) => o.isTest);
  const section = routeParts[1] || 'accueil';
  const [available, setAvailable] = useState(Boolean(session?.driverOnline));
  const [presenceBusy, setPresenceBusy] = useState(false);

  async function toggleAvailable() {
    if (presenceBusy || session?.role !== 'driver') return;
    const next = !available;
    setPresenceBusy(true);
    try {
      const result = await api.setDriverPresence({ online: next });
      setAvailable(result.online);
      await actions.refreshOrders();
      toast.info(result.online ? 'Vous êtes en ligne et pouvez recevoir des courses.' : 'Vous êtes hors ligne — aucune nouvelle course.');
    } catch (err) { toast.error(err.message || 'Statut indisponible.'); }
    finally { setPresenceBusy(false); }
  }

  // Heartbeat serveur : après 2 minutes sans signal, le checkout ne compte plus
  // ce livreur comme disponible. Aucune position GPS n'est collectée hors course :
  // le partage précis reste un opt-in explicite pendant une livraison active.
  useEffect(() => {
    if (!available || session?.role !== 'driver') return undefined;
    let active = true;
    const beat = () => {
      if (!active) return;
      api.setDriverPresence({ online: true }).catch(() => {});
    };
    beat();
    const timer = window.setInterval(beat, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [available, session?.role]);

  useEffect(() => { requestNotifPermission(); }, []);

  // Temps réel : nouvelle course disponible poussée par le serveur.
  // En pause → on rafraîchit la liste mais on ne notifie pas.
  useRealtime(['drivers'], {
    'order:available': (order) => {
      actions.refreshOrders();
      if (!available) return;
      toast.info(`Nouvelle course chez ${order.restaurantName} !`);
      sendNotif('Livrici — Nouvelle course 🚴', order.restaurantName, () => navigate('/livreur/courses'));
    },
    'order:update': () => { actions.refreshOrders(); },
  });

  // Polling silencieux — garde la liste fraîche (les notifs viennent du temps réel)
  usePolling(async () => { await actions.refreshOrders(); }, 20000); // filet de secours — les nouvelles courses arrivent par socket

  const ownedOrders = state.orders.filter((order) => order.courierId === session?.id);
  const runPriority = { 'En livraison': 0, 'Arrivé': 1, 'Prête': 2, 'En pause': 3, 'En préparation': 4, 'Acceptée': 5, 'Livreur assigné': 6 };
  const inProgress = ownedOrders
    .filter((o) => ['Livreur assigné', 'Acceptée', 'En préparation', 'En pause', 'Prête', 'En livraison', 'Arrivé'].includes(o.status))
    .sort((a, b) => (runPriority[a.status] ?? 9) - (runPriority[b.status] ?? 9) || new Date(a.createdAt) - new Date(b.createdAt));
  const currentRun = inProgress[0] || null;
  const availableNow = state.orders.filter((o) => o.status === 'En attente de livreur' && !o.courierId)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)); // plus urgentes en premier
  // En pause : on ne propose plus de nouvelles courses, mais on garde les courses déjà prises.
  const offered = available ? availableNow : [];
  const deliverable = [...inProgress, ...offered.filter((offer) => !inProgress.some((run) => run.id === offer.id))];
  const gainFor = (o) => Number(o.courierFee ?? o.delivery ?? 0);
  const delivered = ownedOrders.filter((o) => !o.isTest && ['Livrée', 'Déposée'].includes(o.status));
  const completionDate = (order) => order.updatedAt || order.deliveryProofCreatedAt || order.createdAt;
  const deliveredToday = delivered.filter((o) => parisDateKey(completionDate(o)) === parisDateKey());
  const totalGains = delivered.reduce((s, o) => s + gainFor(o), 0);
  const gainsToday = deliveredToday.reduce((s, o) => s + gainFor(o), 0);
  const averageGain = delivered.length ? totalGains / delivered.length : 0;
  const weekAgo = new Date(Date.now() - 7 * 86400000);
  const delivered7 = delivered.filter((o) => new Date(completionDate(o)) >= weekAgo);
  const gains7 = delivered7.reduce((s, o) => s + gainFor(o), 0);
  const byDayMap = {};
  delivered.forEach((o) => { const completedAt = completionDate(o); const d = completedAt ? parisDateKey(completedAt) : '—'; (byDayMap[d] = byDayMap[d] || []).push(o); });
  const gainsDays = Object.keys(byDayMap).sort((a, b) => b.localeCompare(a)).map((d) => ({
    date: d,
    orders: byDayMap[d].sort((a, b) => new Date(completionDate(b)) - new Date(completionDate(a))),
    total: byDayMap[d].reduce((s, o) => s + gainFor(o), 0),
  }));
  const fmtDay = (d) => d === '—' ? 'Date inconnue' : new Date(d + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  function exportGains() {
    if (!delivered.length) { toast.info('Aucune course livrée à exporter.'); return; }
    const rows = [['Date', 'Code', 'Restaurant', 'Statut', 'Gain livreur']];
    delivered.forEach((order) => rows.push([
      new Date(completionDate(order)).toLocaleString('fr-FR'), order.code, order.restaurantName, order.status, gainFor(order).toFixed(2),
    ]));
    const safe = (value) => { const raw = String(value ?? ''); const protectedValue = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw; return `"${protectedValue.replace(/"/g, '""')}"`; };
    const blob = new Blob(['\uFEFF' + rows.map((row) => row.map(safe).join(';')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = `gains-livreur-${new Date().toISOString().slice(0, 10)}.csv`; link.click();
    URL.revokeObjectURL(url);
    toast.success(`${delivered.length} course${delivered.length > 1 ? 's' : ''} exportée${delivered.length > 1 ? 's' : ''}.`);
  }

  const [deliverPrompt, setDeliverPrompt] = useState(null); // { orderId, code }
  async function confirmDelivery(order) {
    const code = (deliverPrompt?.code || '').trim();
    if (!/^\d{6}$/.test(code)) { toast.error('Entrez le code à 6 chiffres donné par le client.'); return; }
    try {
      await actions.updateOrder(order.id, { status: 'Livrée', deliveryCode: code });
      toast.success(`Course livrée ! +${euro(order.courierFee ?? 0)}`);
      setDeliverPrompt(null);
    } catch (err) {
      toast.error(err.message || 'Code incorrect.');
      actions.refreshOrders();
    }
  }
  async function takeOrDeliver(order) {
    try {
      if (order.status === 'En attente de livreur') {
        await actions.updateOrder(order.id, { status: 'Livreur assigné' });
        toast.success(`Course ${order.code} acceptée. Le restaurant vient de la recevoir.${session?.isSuperDriver ? ' Bonus super-livreur : +1,50 €.' : ''}`);
      } else if (order.status === 'Prête') {
        await actions.updateOrder(order.id, { status: 'En livraison' });
        toast.success(`Commande ${order.code} récupérée. Le suivi GPS peut commencer.`);
      } else if (order.mode === 'delivery' && !order.isTest) {
        setDeliverPrompt({ orderId: order.id, code: '' }); // preuve : code du client requis
        return;
      } else {
        const ok = await showConfirm(`Confirmer la livraison de ${order.code} ?`, 'Cette action est irréversible et déclenche le calcul des gains.');
        if (!ok) return;
        await actions.updateOrder(order.id, { status: 'Livrée' });
        toast.success(`Course livrée ! +${euro(order.courierFee ?? 0)}`);
      }
    } catch (err) {
      toast.error(err.message || 'Impossible de mettre à jour cette course.');
      actions.refreshOrders(); // la course a probablement été prise : on met la liste à jour tout de suite
    }
  }

  async function markArrival(order) {
    if (!('geolocation' in navigator)) { toast.error('GPS non disponible sur cet appareil.'); return; }
    navigator.geolocation.getCurrentPosition(async (position) => {
      try {
        await api.markDriverArrival(order.id, { lat: position.coords.latitude, lng: position.coords.longitude });
        await actions.refreshOrders();
        toast.success('Arrivée signalée. Le délai de 10 minutes est lancé si le client ne répond pas.');
      } catch (err) { toast.error(err.message || 'Arrivée non enregistrée.'); }
    }, () => toast.error('Autorisez la localisation pour confirmer votre arrivée.'), { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  }

  const actionLabel = (order) => order.status === 'En attente de livreur' ? 'Accepter'
    : order.status === 'Prête' ? 'Commande récupérée'
    : ['En livraison', 'Arrivé'].includes(order.status) ? 'Remise directe' : '';

  const navWithBadge = NAV.map((n) =>
    n.path === '/livreur/courses' ? { ...n, badge: deliverable.length } : n
  );

  return (
    <DashboardLayout title="Espace livreur" eyebrow="Livreur" nav={navWithBadge} session={session} onLogout={onLogout}>

      {section === 'accueil' && (
        <div className="driver-overview-premium">
          <section className={`driver-presence-card${available ? ' is-online' : ' is-offline'}`}>
            <div className="driver-presence-card__main">
              <span className="driver-presence-card__icon"><Icon name="bike" size={28} /></span>
              <div>
                <p className="eyebrow">Disponibilité</p>
                <h2>{available ? 'Vous êtes en ligne' : 'Vous êtes hors ligne'}</h2>
                <p>{available ? 'Vous pouvez recevoir de nouvelles courses.' : 'Repassez en ligne lorsque vous êtes prêt à livrer.'}</p>
              </div>
            </div>
            <button className={available ? 'ghost danger' : 'primary'} onClick={toggleAvailable} disabled={presenceBusy || session?.role !== 'driver'}>
              {presenceBusy ? 'Mise à jour…' : available ? 'Terminer ma session' : 'Commencer à livrer'}
            </button>
            {session?.isSuperDriver && <span className="driver-super-badge"><Icon name="star" size={15} /> Super-livreur · +1,50 € par course</span>}
          </section>

          {currentRun && (
            <section className="driver-current-run">
              <div className="driver-current-run__header">
                <div><p className="eyebrow">Course actuelle</p><h2>{currentRun.restaurantName}</h2><p>{currentRun.status} · {currentRun.code} · {timeAgo(currentRun.updatedAt || currentRun.createdAt)}</p></div>
                <strong>{euro(currentRun.courierFee ?? currentRun.delivery ?? 0)}</strong>
              </div>
              <div className="driver-current-run__route">
                <span><Icon name="restaurant" size={18} /></span><div><small>Récupération</small><strong>{currentRun.restaurantName}</strong></div>
                <i />
                <span><Icon name="pin" size={18} /></span><div><small>Livraison</small><strong>{currentRun.address}</strong></div>
              </div>
              {currentRun.courierNote && <div className="driver-note-card"><Icon name="alert" size={18} /><div><strong>Instruction du client</strong><p>{currentRun.courierNote}</p></div></div>}
              <div className="driver-current-run__actions">
                {currentRun.phone && <a className="ghost" href={`tel:${currentRun.phone.replace(/\s+/g, '')}`}><Icon name="phone" size={17} /> Appeler</a>}
                <button className="ghost" onClick={() => openDirections(routeDestination(currentRun))}><Icon name="navigation" size={17} /> Itinéraire</button>
                {actionLabel(currentRun) && <button className="primary" onClick={() => takeOrDeliver(currentRun)}>{actionLabel(currentRun)} <Icon name="arrow" size={17} /></button>}
              </div>
            </section>
          )}

          <div className="stats-grid stats-grid--premium">
            <article className="stat-card stat-card--premium"><span className="stat-card__icon"><Icon name="order" size={20} /></span><span>Courses disponibles</span><strong>{offered.length}</strong><small>{currentRun ? '1 course active' : available ? 'Actualisation en direct' : 'Masquées hors ligne'}</small></article>
            <article className="stat-card stat-card--premium"><span className="stat-card__icon"><Icon name="check" size={20} /></span><span>Livrées aujourd’hui</span><strong>{deliveredToday.length}</strong><small>{delivered7.length} sur les 7 derniers jours</small></article>
            <article className="stat-card stat-card--premium"><span className="stat-card__icon"><Icon name="money" size={20} /></span><span>Gains du jour</span><strong>{euro(gainsToday)}</strong><small>Moyenne {euro(averageGain)} / course</small></article>
            <article className="stat-card stat-card--premium"><span className="stat-card__icon"><Icon name="trend" size={20} /></span><span>7 derniers jours</span><strong>{euro(gains7)}</strong><small>{euro(totalGains)} au total</small></article>
          </div>

          <section className="driver-shift-summary">
            <div><span><Icon name="shield" size={20} /></span><div><strong>Session sécurisée</strong><small>Les adresses et numéros complets ne sont visibles qu’après attribution de la course.</small></div></div>
            <button className="ghost" onClick={() => navigate('/livreur/gains')}>Voir mes gains</button>
          </section>

          {!currentRun && deliverable.length > 0 ? (
            <section className="panel driver-offers-panel">
              <header className="panel__header"><div><p className="eyebrow">À proximité</p><h2>Courses disponibles</h2><p>Les demandes les plus anciennes apparaissent en premier.</p></div><button className="ghost" onClick={() => navigate('/livreur/courses')}>Tout voir</button></header>
              <div className="driver-offer-list">
                {deliverable.slice(0, 3).map((order) => (
                  <article key={order.id}>
                    <span className="driver-offer-list__icon"><Icon name="route" size={20} /></span>
                    <div><strong>{order.restaurantName}</strong><small>{order.preciseAddressAvailable ? order.address : `Zone de livraison : ${order.deliveryArea || order.address}`} · {timeAgo(order.createdAt)}</small></div>
                    <strong>{euro(order.courierFee ?? 0)}</strong>
                    {actionLabel(order) && <button className="primary" onClick={() => takeOrDeliver(order)}>{actionLabel(order)}</button>}
                  </article>
                ))}
              </div>
            </section>
          ) : !currentRun ? (
            <EmptyState
              title={available ? 'Vous êtes prêt' : 'Session en pause'}
              text={available ? 'Les nouvelles courses apparaîtront ici automatiquement.' : 'Activez votre disponibilité pour recevoir des propositions.'}
              icon={<Icon name="bike" size={30} />}
            />
          ) : null}

          <section className="driver-tools-row">
            <PushToggle />
            <PayoutSetup />
            <button className="ghost" disabled={testBusy} onClick={sendTestRun}><Icon name="order" size={17} /> {testBusy ? 'Création…' : 'Créer une course test'}</button>
            {hasTests && <button className="ghost danger" onClick={purgeTests}>Purger les tests</button>}
          </section>
        </div>
      )}

      {section === 'courses' && (
        <Card title="Courses disponibles">
          {!available && (
            <p style={{ background: 'var(--soft)', borderRadius: '10px', padding: '10px 14px', fontSize: '14px', color: 'var(--muted)', marginBottom: '12px' }}>
              ⏸ Vous êtes en pause. Les nouvelles courses sont masquées — seules vos courses en cours restent visibles.
            </p>
          )}
          {deliverable.length ? deliverable.map((order) => (
            <article className="table-row driver-course-row" key={order.id} style={{ flexWrap: 'wrap' }}>
              <div className="driver-course-info">
                <strong>{order.restaurantName}</strong>
                <span className="driver-course-addr">{order.preciseAddressAvailable ? order.address : `Zone de livraison : ${order.deliveryArea || order.address}`}</span>
                <small>{timeAgo(order.createdAt)} · {order.mode === 'delivery' ? 'Livraison' : 'Retrait'} · {order.status}</small>
                {order.status === 'En attente de livreur' && Date.now() - new Date(order.createdAt || 0).getTime() > 15 * 60 * 1000 && <small className="driver-course-urgent">Course prioritaire · en attente depuis plus de 15 min</small>}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                <strong style={{ fontSize: '16px' }}>{euro(order.courierFee ?? order.delivery ?? 0)}</strong>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {order.phone && (
                    <a className="ghost" href={`tel:${order.phone.replace(/\s+/g, '')}`}
                      style={{ fontSize: '12px', minHeight: '30px', padding: '0 8px', display: 'inline-flex', alignItems: 'center' }}
                      aria-label="Appeler le client">📞 Appeler</a>
                  )}
                  {order.preciseAddressAvailable && <button
                    className="ghost"
                    style={{ fontSize: '12px', minHeight: '30px', padding: '0 8px' }}
                    onClick={() => openDirections(routeDestination(order))}
                    aria-label="Itinéraire GPS"
                  >
                    🧭 Itinéraire
                  </button>}
                </div>
              </div>
              <div className="driver-course-actions">
                {actionLabel(order) && <button className="primary" style={{ minHeight: '44px' }} onClick={() => takeOrDeliver(order)}>{actionLabel(order)}</button>}
                {order.status === 'En livraison' && order.mode === 'delivery' && <button className="ghost" style={{ minHeight: '40px', fontSize: '12px' }} onClick={() => markArrival(order)}>📍 Je suis arrivé</button>}
              </div>
              {deliverPrompt?.orderId === order.id && (
                <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', padding: '10px', background: 'var(--soft)', borderRadius: '10px' }}>
                  <small style={{ fontWeight: 700 }}>🔐 Code du client :</small>
                  <input value={deliverPrompt.code} inputMode="numeric" maxLength={6} autoFocus
                    onChange={(e) => setDeliverPrompt({ ...deliverPrompt, code: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                    onKeyDown={(e) => { if (e.key === 'Enter') confirmDelivery(order); }}
                    placeholder="6 chiffres" autoComplete="one-time-code" style={{ width: '130px', textAlign: 'center', fontWeight: 800, letterSpacing: '4px' }} />
                  <button className="primary" style={{ minHeight: '36px', fontSize: '13px' }} onClick={() => confirmDelivery(order)}>Confirmer la livraison</button>
                  <button className="ghost" style={{ minHeight: '36px', fontSize: '13px' }} onClick={() => setDeliverPrompt(null)}>Annuler</button>
                </div>
              )}
              {['En livraison', 'Arrivé'].includes(order.status) && order.mode === 'delivery' && <DriverLocationShare order={order} />}
              {order.status === 'Arrivé' && order.mode === 'delivery' && <DeliveryProofPanel order={order} actions={actions} />}
              <OrderDetails order={order} actions={actions} chatAs={order.courierId ? 'driver' : undefined} />
            </article>
          )) : (
            <EmptyState title={available ? 'Aucune course disponible' : 'Vous êtes hors ligne'} text={available ? 'Les nouvelles commandes apparaîtront ici avant leur envoi au restaurant.' : 'Mettez-vous en ligne pour recevoir de nouvelles courses.'} />
          )}
        </Card>
      )}

      {section === 'gains' && (
        <div className="driver-gains-page">
        <section className="driver-gains-hero">
          <div><p className="eyebrow">Rémunération</p><h2>{euro(totalGains)}</h2><p>{delivered.length} course{delivered.length > 1 ? 's' : ''} livrée{delivered.length > 1 ? 's' : ''} · moyenne {euro(averageGain)}</p></div>
          <button className="ghost" onClick={exportGains}>Exporter mes gains en CSV</button>
        </section>
        <StatsPanel />
        <Card title="Historique détaillé">
          {gainsDays.length > 0 ? (
            <div style={{ display: 'grid', gap: '18px' }}>
              {gainsDays.map((day) => (
                <div key={day.date}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '8px', paddingBottom: '6px', borderBottom: '1px solid var(--line)' }}>
                    <strong style={{ textTransform: 'capitalize' }}>{fmtDay(day.date)}</strong>
                    <span style={{ color: 'var(--muted)', fontSize: '13px' }}>{day.orders.length} course{day.orders.length > 1 ? 's' : ''} · <strong style={{ color: 'var(--text)' }}>{euro(day.total)}</strong></span>
                  </div>
                  <div className="table-list">
                    {day.orders.map((order) => (
                      <article className="table-row" key={order.id}>
                        <div>
                          <strong>{order.isTest ? '🧪 ' : ''}{order.code}</strong>
                          <small>{order.restaurantName} · terminée {timeAgo(completionDate(order))}</small>
                        </div>
                        <span className="mini-status mini-status--open">{order.status} ✓</span>
                        <strong>{euro(gainFor(order))}</strong>
                      </article>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="Aucune course livrée pour le moment" />
          )}
        </Card>
        </div>
      )}
      {section === 'compte' && <AccountPanel session={session} actions={actions} />}
    </DashboardLayout>
  );
}

function DeliveryProofPanel({ order, actions }) {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const availableAt = order.proofAvailableAt ? new Date(order.proofAvailableAt).getTime() : Infinity;
  const remaining = Math.max(0, Math.ceil((availableAt - now) / 1000));

  async function deposit() {
    if (!file) { toast.error('Prenez d’abord une photo de la commande déposée.'); return; }
    if (remaining > 0) { toast.error(`Attendez encore ${Math.ceil(remaining / 60)} minute(s) sur place.`); return; }
    if (!('geolocation' in navigator)) { toast.error('GPS non disponible.'); return; }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(async (position) => {
      try {
        const form = new FormData();
        form.append('photo', file);
        form.append('lat', String(position.coords.latitude));
        form.append('lng', String(position.coords.longitude));
        await api.uploadDeliveryProof(order.id, form);
        await actions.refreshOrders();
        toast.success('Commande déposée : la photo est maintenant visible par le client et l’administration.');
      } catch (err) { toast.error(err.message || 'Dépôt non validé.'); }
      finally { setBusy(false); }
    }, () => { setBusy(false); toast.error('Autorisez la localisation pour prouver votre présence sur place.'); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  }

  return (
    <div className="delivery-proof-panel">
      <strong>Client absent · dépôt sécurisé</strong>
      <small>{remaining > 0 ? `Restez sur place encore ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}.` : 'Le délai est terminé. Prenez la photo de la commande déposée.'}</small>
      <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={(e) => setFile(e.target.files?.[0] || null)} />
      <button className="primary" type="button" disabled={busy || remaining > 0 || !file} onClick={deposit}>{busy ? 'Validation…' : '📷 Valider le dépôt avec photo'}</button>
    </div>
  );
}
