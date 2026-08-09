import { lazy, Suspense, useState, useEffect } from 'react';
import DashboardLayout from '../components/DashboardLayout.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { Card, Field } from '../components/Form.jsx';
import { euro, dateShort, uid } from '../services/format.js';
import { navigate } from '../services/router.js';
import { toast, showConfirm } from '../components/Toast.jsx';
import { api } from '../services/api.js';
import { usePolling, requestNotifPermission, sendNotif } from '../hooks/usePolling.js';
import { useRealtime } from '../hooks/useRealtime.js';
import { printOrderReceipt } from '../services/receipt.js';
import PushToggle from '../components/PushToggle.jsx';
import Icon from '../components/Icon.jsx';
import { getFavoriteRestaurantIds } from '../services/preferences.js';

const LiveDeliveryMap = lazy(() => import('../components/LiveDeliveryMap.jsx'));

const NAV = [
  { label: 'Accueil', path: '/client/accueil' },
  { label: 'Compte', path: '/client/compte' },
  { label: 'Commandes', path: '/client/commandes' },
  { label: 'Suivi', path: '/client/suivi' },
];

export default function ClientPage({ routeParts, state, actions, session, onLogout, setCart }) {
  const section = routeParts[1] || 'accueil';
  const myOrders = state.orders.filter((order) => order.customerId === session?.id);
  const activeOrders = myOrders.filter((o) => !['Livrée', 'Déposée', 'Annulée'].includes(o.status));

  // ── Suivi en direct : on rejoint la room de chaque commande active ──
  const rooms = activeOrders.map((o) => `order:${o.code}`);
  const [positions, setPositions] = useState({});
  useEffect(() => { requestNotifPermission(); }, []);
  useRealtime(rooms, {
    'order:update': (order) => {
      actions.refreshOrders();
      toast.info(`Commande ${order.code} · ${order.status}`);
      sendNotif('Livrici — Votre commande', `${order.code} · ${order.status}`, () => navigate('/client/suivi'));
    },
    'order:location': (loc) => {
      setPositions((prev) => ({ ...prev, [loc.code]: { lat: loc.lat, lng: loc.lng, at: loc.at } }));
    },
  });
  // Filet de sécurité si le WebSocket est bloqué
  usePolling(() => { if (activeOrders.length) actions.refreshOrders(); }, 25000); // filet de secours — le socket pousse déjà chaque changement

  function reorder(order) {
    const restaurant = state.restaurants.find((r) => r.id === order.restaurantId);
    if (!restaurant) { toast.warn('Ce restaurant n\'est plus disponible.'); return; }
    setCart({ restaurantId: order.restaurantId, restaurantName: order.restaurantName, items: order.items.map((item) => ({ ...item, lineId: uid('line') })) });
    navigate(`/restaurants/${restaurant.slug}`);
    toast.success('Panier rechargé avec votre ancienne commande !');
  }

  async function shareTracking(order) {
    let token;
    try {
      ({ trackingToken: token } = await api.createTrackingToken(order.id));
    } catch (err) {
      toast.error(err.message || 'Impossible de créer le lien de suivi.');
      return;
    }
    const url = `${window.location.origin}${window.location.pathname}#/suivi/${order.code}?token=${encodeURIComponent(token)}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(
        () => toast.success('Lien de suivi copié ! Envoyez-le à qui vous voulez.'),
        () => toast.info(url)
      );
    } else {
      toast.info(url);
    }
  }

  async function cancelOrder(order) {
    const ok = await showConfirm(`Annuler la commande ${order.code} ?`, 'Possible uniquement tant que le restaurant ne l\'a pas acceptée.');
    if (!ok) return;
    try { await actions.updateOrder(order.id, { status: 'Annulée' }); toast.success('Commande annulée.'); }
    catch (err) { toast.error(err.message || 'Annulation impossible.'); }
  }

  return (
    <DashboardLayout title={section === 'accueil' ? 'Bonjour ' + (session?.name?.split(' ')[0] || '') : 'Espace client'} eyebrow="Client" nav={NAV} session={session} onLogout={onLogout}>
      {section === 'accueil' && <ClientOverview session={session} orders={myOrders} activeOrders={activeOrders} restaurants={state.restaurants} setCart={setCart} reorder={reorder} />}
      {section === 'compte' && <ProfilePanel session={session} actions={actions} onLogout={onLogout} />}
      {section === 'suivi' && <OrderTrackerPanel orders={myOrders} actions={actions} cancelOrder={cancelOrder} positions={positions} shareTracking={shareTracking} />}
      {section === 'commandes' && (
        <Card title="Mes commandes">
          {myOrders.length ? myOrders.map((order) => {
            const reviewed = state.reviews?.some((r) => r.orderId === order.id);
            return (
              <article className="table-row" key={order.id} style={{ gridTemplateColumns: '1fr auto auto' }}>
                <div style={{ cursor: 'pointer' }} onClick={() => navigate(`/commande/confirmation?code=${order.code}`)}>
                  <strong>{order.isTest ? '🧪 ' : ''}{order.code}</strong>
                  <small>{dateShort(order.createdAt)} · {order.restaurantName}</small>
                </div>
                <span className={`mini-status mini-status--${['Livrée','Déposée'].includes(order.status) ? 'open' : order.status === 'Annulée' ? 'closed' : 'soon'}`}>{order.status}</span>
                <strong>{euro(order.total)}</strong>
                <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {['Nouvelle', 'En attente de livreur', 'Livreur assigné'].includes(order.status) && (
                    <button className="ghost danger" style={miniBtn} onClick={() => cancelOrder(order)}>Annuler</button>
                  )}
                  {['Livrée', 'Déposée'].includes(order.status) && !reviewed && (
                    <button className="ghost" style={miniBtn} onClick={() => navigate(`/commande/confirmation?code=${order.code}`)}>★ Noter</button>
                  )}
                  <button className="ghost" style={miniBtn} onClick={() => printOrderReceipt(order)}>🧾 Reçu</button>
                  <button className="ghost" style={miniBtn} onClick={() => reorder(order)}>🔁 Recommander</button>
                  <ReportButton order={order} actions={actions} />
                </div>
              </article>
            );
          }) : (
            <EmptyState title="Aucune commande" text="Passez votre première commande depuis la page d'accueil." actionLabel="Commander" actionPath="/" />
          )}
        </Card>
      )}
    </DashboardLayout>
  );
}


function ClientOverview({ session, orders, activeOrders, restaurants, setCart, reorder }) {
  const recentOrders = [...orders].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).slice(0, 3);
  const favoriteIds = getFavoriteRestaurantIds();
  const favorites = favoriteIds.map((id) => restaurants.find((restaurant) => restaurant.id === id)).filter(Boolean).slice(0, 4);
  const addresses = session?.savedAddresses || [];
  const activeOrder = [...activeOrders].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))[0];

  return (
    <div className="client-overview">
      <section className="client-welcome-card">
        <div>
          <p className="eyebrow">Votre espace Livrici</p>
          <h2>Tout est prêt pour votre prochaine commande</h2>
          <p>Retrouvez votre suivi, vos favoris, vos adresses et vos dernières commandes au même endroit.</p>
        </div>
        <button className="primary" onClick={() => navigate('/')}><Icon name="restaurant" size={18} /> Commander</button>
      </section>

      <div className="client-overview-grid">
        <section className="client-overview-card client-overview-card--active">
          <div className="client-overview-card__head"><span><Icon name="route" size={19} /></span><strong>Commande en cours</strong></div>
          {activeOrder ? (
            <>
              <h3>{activeOrder.restaurantName}</h3>
              <p>{activeOrder.code} · {activeOrder.status}</p>
              <div className="client-active-progress"><span style={{ width: `${orderProgress(activeOrder.status)}%` }} /></div>
              <button className="ghost" onClick={() => navigate('/client/suivi')}>Voir le suivi <Icon name="arrow" size={16} /></button>
            </>
          ) : (
            <div className="client-mini-empty"><p>Aucune commande active.</p><button className="link" onClick={() => navigate('/')}>Découvrir les restaurants</button></div>
          )}
        </section>

        <section className="client-overview-card">
          <div className="client-overview-card__head"><span><Icon name="address" size={19} /></span><strong>Adresses</strong></div>
          <strong className="client-overview-number">{addresses.length}</strong>
          <p>{addresses.length ? addresses[0].address : 'Aucune adresse enregistrée'}</p>
          <button className="ghost" onClick={() => navigate('/client/compte')}>Gérer mes adresses <Icon name="arrow" size={16} /></button>
        </section>

        <section className="client-overview-card">
          <div className="client-overview-card__head"><span><Icon name="heart" size={19} /></span><strong>Favoris</strong></div>
          <strong className="client-overview-number">{favorites.length}</strong>
          <p>{favorites.length ? favorites.map((restaurant) => restaurant.name).slice(0, 2).join(', ') : 'Ajoutez vos restaurants préférés'}</p>
          <button className="ghost" onClick={() => navigate('/?favoris=1')}>Voir mes favoris <Icon name="arrow" size={16} /></button>
        </section>
      </div>

      <section className="panel client-recent-orders">
        <header className="panel__header">
          <div><p className="eyebrow">En un clic</p><h2>Commander à nouveau</h2></div>
          <button className="ghost" onClick={() => navigate('/client/commandes')}>Tout l’historique</button>
        </header>
        {recentOrders.length ? (
          <div className="client-reorder-grid">
            {recentOrders.map((order) => (
              <article className="client-reorder-card" key={order.id}>
                <div className="client-reorder-card__icon"><Icon name="repeat" size={20} /></div>
                <div><strong>{order.restaurantName}</strong><small>{dateShort(order.createdAt)} · {euro(order.total)}</small></div>
                <button className="primary" onClick={() => reorder(order)}>Recommander</button>
              </article>
            ))}
          </div>
        ) : <EmptyState title="Pas encore de commande" text="Votre historique apparaîtra ici après votre première commande." actionLabel="Découvrir Livrici" actionPath="/" />}
      </section>

      {favorites.length > 0 && (
        <section className="panel client-favorites-panel">
          <header className="panel__header"><div><p className="eyebrow">Vos préférés</p><h2>Restaurants favoris</h2></div></header>
          <div className="client-favorite-list">
            {favorites.map((restaurant) => (
              <button key={restaurant.id} onClick={() => navigate(`/restaurants/${restaurant.slug}`)}>
                <span>{restaurant.name.slice(0, 1).toUpperCase()}</span>
                <div><strong>{restaurant.name}</strong><small>{restaurant.subtitle || restaurant.categoriesText || 'Restaurant local'}</small></div>
                <Icon name="arrow" size={18} />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function orderProgress(status) {
  const values = {
    'Nouvelle': 8,
    'En attente de livreur': 15,
    'Livreur assigné': 28,
    'Acceptée': 38,
    'En préparation': 55,
    'En pause': 55,
    'Prête': 72,
    'En livraison': 86,
    'Arrivé': 94,
    'Livrée': 100,
    'Déposée': 100,
  };
  return values[status] || 10;
}

const miniBtn = { fontSize: '12px', minHeight: '32px', padding: '0 10px' };

const REPORT_CATEGORIES = ['Commande non reçue', 'Produit manquant ou endommagé', 'Problème de paiement', 'Comportement inapproprié', 'Autre'];
function ReportButton({ order, actions }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState(REPORT_CATEGORIES[0]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function send() {
    if (message.trim().length < 5) { toast.error('Décrivez le problème (5 caractères minimum).'); return; }
    setBusy(true);
    try {
      await actions.createReport({ category, message: message.trim(), orderCode: order.code });
      toast.success('Signalement envoyé — l\'équipe Livrici va le traiter.');
      setOpen(false); setMessage('');
    } catch (err) { toast.error(err.message || 'Envoi impossible.'); }
    setBusy(false);
  }
  return (
    <>
      <button className="ghost" style={{ minHeight: '32px', fontSize: '12.5px' }} onClick={() => setOpen(!open)}>⚠️ Signaler</button>
      {open && (
        <div style={{ width: '100%', display: 'grid', gap: '8px', padding: '10px', background: 'var(--soft)', borderRadius: '10px' }}>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {REPORT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <textarea rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Décrivez le problème…" />
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="primary" style={{ minHeight: '34px', fontSize: '13px' }} disabled={busy} onClick={send}>{busy ? 'Envoi…' : 'Envoyer'}</button>
            <button className="ghost" style={{ minHeight: '34px', fontSize: '13px' }} onClick={() => setOpen(false)}>Annuler</button>
          </div>
        </div>
      )}
    </>
  );
}

function ProfilePanel({ session, actions, onLogout }) {
  const initials = String(session?.name || 'C').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: session?.name || '', email: session?.email || '', currentPassword: '', newPassword: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Adresses enregistrées
  const [addresses, setAddresses] = useState(session?.savedAddresses || []);
  const [newAddr, setNewAddr] = useState('');
  const [newInstr, setNewInstr] = useState('');

  async function persistAddresses(next, successMsg) {
    const prev = addresses;
    setAddresses(next);
    try { await actions.updateAccount({ savedAddresses: next }); if (successMsg) toast.success(successMsg); }
    catch (err) { setAddresses(prev); toast.error(err.message || 'Impossible d\'enregistrer l\'adresse.'); }
  }
  function addAddress() {
    const a = newAddr.trim();
    if (!a) return;
    setNewAddr('');
    const instructions = newInstr.trim();
    setNewInstr('');
    persistAddresses([...addresses, { id: uid('addr'), label: '', address: a, instructions }], 'Adresse enregistrée.');
  }

  async function save(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true); setError('');
    const payload = {};
    if (form.name !== session.name) payload.name = form.name;
    if (form.email !== session.email) { payload.email = form.email; if (session?.hasPassword !== false) payload.currentPassword = form.currentPassword; }
    if (form.newPassword) {
      if (form.newPassword.length < 8) { setError('Nouveau mot de passe : 8 caractères minimum.'); setSaving(false); return; }
      if (session?.hasPassword !== false) payload.currentPassword = form.currentPassword;
      payload.newPassword = form.newPassword;
    }
    try {
      const user = await actions.updateAccount(payload);
      toast.success(user.pendingEmail ? `Un lien de confirmation a été envoyé à ${user.pendingEmail}.` : 'Compte mis à jour.');
      setEditing(false);
      setForm({ name: user.name || form.name, email: user.email || form.email, currentPassword: '', newPassword: '' });
    } catch (err) {
      setError(err.status === 400 ? 'Mot de passe actuel incorrect.' : (err.status === 409 ? 'Cet email est déjà utilisé.' : err.message));
    }
    setSaving(false);
  }

  async function removeAccount() {
    if (session?.hasPassword !== false && !form.currentPassword) { setError('Saisissez votre mot de passe actuel avant de supprimer le compte.'); return; }
    const ok = await showConfirm('Supprimer définitivement votre compte ?', 'Les données non soumises à une obligation de conservation seront effacées. Cette action est irréversible.');
    if (!ok) return;
    try { await api.deleteAccount(form.currentPassword); toast.success('Compte supprimé.'); onLogout(); }
    catch (err) { toast.error(err.message); }
  }

  return (
    <div style={{ display: 'grid', gap: '16px' }}>
      <Card title="Mon compte">
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '20px' }}>
          <div style={{
            width: '56px', height: '56px', borderRadius: '50%',
            background: 'var(--color-background-info, #e6f1fb)', color: 'var(--color-text-info, #185fa5)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '20px', fontWeight: '700', flexShrink: 0,
          }}>{initials}</div>
          <div>
            <p style={{ margin: 0, fontWeight: '600', fontSize: '17px' }}>{session?.name || 'Client Livrici'}</p>
            <p style={{ margin: 0, color: 'var(--muted)', fontSize: '14px' }}>{session?.email}</p>
            {session?.pendingEmail && <small className="auth-security-notice">Confirmation en attente : {session.pendingEmail}</small>}
            {session?.googleConnected && <span className="mini-status mini-status--open" style={{ marginTop: '6px' }}>Compte Google connecté</span>}
          </div>
        </div>

        {editing ? (
          <form onSubmit={save}>
            <div className="form-grid two">
              <Field label="Nom"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
              <Field label="Email"><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
              {session?.hasPassword !== false && (
                <Field label="Mot de passe actuel" hint="requis pour changer l’e-mail ou le mot de passe">
                  <input type="password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} autoComplete="current-password" />
                </Field>
              )}
              <Field label={session?.hasPassword === false ? 'Définir aussi un mot de passe' : 'Nouveau mot de passe'} hint="laisser vide pour ne pas changer">
                <input type="password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} autoComplete="new-password" />
              </Field>
            </div>
            {error && <p className="form-error">{error}</p>}
            <div className="button-row" style={{ marginTop: '12px' }}>
              <button className={`primary${saving ? ' loading' : ''}`} disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
              <button type="button" className="ghost" onClick={() => { setEditing(false); setError(''); }}>Annuler</button>
            </div>
          </form>
        ) : (
          <div className="button-row">
            <button className="primary" onClick={() => setEditing(true)}>Modifier mes infos</button>
            <PushToggle />
            <button className="ghost" onClick={() => api.exportMyData().then(() => toast.success('Export téléchargé.')).catch(() => toast.error('Export impossible.'))}>
              ⬇️ Mes données (RGPD)
            </button>
            <button className="ghost danger" onClick={onLogout}>Se déconnecter</button>
            {session?.hasPassword !== false && (
              <input
                type="password"
                value={form.currentPassword}
                onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
                autoComplete="current-password"
                aria-label="Mot de passe actuel pour supprimer le compte"
                placeholder="Mot de passe actuel"
                style={{ minWidth: '190px' }}
              />
            )}
            <button className="ghost danger" onClick={removeAccount}>Supprimer mon compte</button>
          </div>
        )}
      </Card>

      <Card title="Mes adresses">
        <p className="muted">Enregistrez vos adresses pour les retrouver en un clic au moment de commander.</p>
        {addresses.length > 0 && (
          <div className="table-list" style={{ marginBottom: '12px' }}>
            {addresses.map((a) => (
              <article className="table-row" key={a.id} style={{ gridTemplateColumns: '1fr auto' }}>
                <div><strong>📍 {a.address}</strong>{a.instructions ? <small>🔑 {a.instructions}</small> : null}{a.label ? <small>{a.label}</small> : null}</div>
                <button className="ghost danger" style={miniBtn} onClick={() => persistAddresses(addresses.filter((x) => x.id !== a.id))}>Supprimer</button>
              </article>
            ))}
          </div>
        )}
        <div style={{ display: 'grid', gap: '8px' }}>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input value={newAddr} onChange={(e) => setNewAddr(e.target.value)} placeholder="12 rue du Port, Vannes" style={{ flex: 1 }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addAddress(); } }} />
            <button type="button" className="primary" onClick={addAddress} style={{ whiteSpace: 'nowrap' }}>Ajouter</button>
          </div>
          <input value={newInstr} onChange={(e) => setNewInstr(e.target.value)} placeholder="Instructions livreur : code A1234, 3e étage… (optionnel)" maxLength={200} />
        </div>
      </Card>
    </div>
  );
}

const ORDER_STEPS = [
  { status: 'En attente de livreur', label: 'Reçue', icon: 'order' },
  { status: 'Livreur assigné', label: 'Livreur attribué', icon: 'bike' },
  { status: 'Acceptée',        label: 'Acceptée',        icon: 'check' },
  { status: 'En préparation',  label: 'En préparation',  icon: 'restaurant' },
  { status: 'Prête',           label: 'Prête',           icon: 'bag' },
  { status: 'En livraison',    label: 'En livraison',    icon: 'bike' },
  { status: 'Arrivé',          label: 'Livreur arrivé',   icon: 'pin' },
  { status: 'Livrée',          label: 'Livrée',          icon: 'check' },
];

function OrderTrackerPanel({ orders, actions, cancelOrder, positions, shareTracking }) {
  const activeOrders = orders.filter((o) => !['Livrée', 'Déposée', 'Annulée'].includes(o.status));
  const recentDone   = orders.filter((o) => ['Livrée', 'Déposée'].includes(o.status)).slice(0, 3);

  return (
    <div style={{ display: 'grid', gap: '16px' }}>
      {!activeOrders.length && !recentDone.length && (
        <EmptyState title="Aucune commande en cours" text="Vos commandes actives apparaîtront ici." actionLabel="Commander" actionPath="/" />
      )}
      {activeOrders.map((order) => <OrderTracker key={order.id} order={order} actions={actions} cancelOrder={cancelOrder} position={positions?.[order.code]} shareTracking={shareTracking} />)}
      {recentDone.length > 0 && (
        <section className="panel">
          <header className="panel__header"><h2>Récemment livrées</h2></header>
          {recentDone.map((o) => (
            <article className="table-row" key={o.id}>
              <div><strong>{o.code}</strong><small>{o.restaurantName}</small></div>
              <span className="mini-status mini-status--open">{o.status} ✓</span>
              <strong>{euro(o.total)}</strong>
              {o.deliveryProofAvailable && (
                <div className="client-delivery-proof">
                  <strong>📷 Photo de votre commande déposée</strong>
                  <img src={api.deliveryProofUrl(o.id)} crossOrigin="use-credentials" alt={`Photo du dépôt de ${o.code}`} />
                  <small>Le livreur a validé ce dépôt après 10 minutes d’attente sur place.</small>
                </div>
              )}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}

function OrderTracker({ order, actions, cancelOrder, position, shareTracking }) {
  const [showMap, setShowMap] = useState(false);
  const normalizedStatus = order.status === 'Nouvelle' ? 'En attente de livreur'
    : order.status === 'En pause' ? 'En préparation'
    : order.status === 'Déposée' ? 'Livrée' : order.status;
  const currentStep = ORDER_STEPS.findIndex((s) => s.status === normalizedStatus);
  const progress = currentStep === -1 ? 0 : Math.round((currentStep / (ORDER_STEPS.length - 1)) * 100);

  return (
    <section className="panel">
      <header className="panel__header">
        <h2>{order.restaurantName}</h2>
        <span className="mini-status mini-status--soon">{order.status}</span>
      </header>
      <p style={{ fontSize: '13px', color: 'var(--muted)', margin: '0 0 16px' }}>
        Commande <strong>{order.isTest ? '🧪 ' : ''}{order.code}</strong> · {euro(order.total)} · {order.mode === 'delivery' ? '🚴 Livraison' : '🏠 Retrait'}
        {order.scheduledFor ? ` · ⏰ ${new Date(order.scheduledFor).toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}
        {order.readyAt && ['Acceptée', 'En préparation', 'En pause'].includes(order.status) ? ` · 🕐 Prêt vers ${new Date(order.readyAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}
        {order.deliveryCode && order.mode === 'delivery' && ['Prête', 'En livraison', 'Arrivé'].includes(order.status) ? (
          <span style={{ display: 'inline-block', marginLeft: '8px', padding: '2px 10px', background: 'var(--soft)', borderRadius: '8px', fontWeight: 800, letterSpacing: '2px' }}>
            🔐 Code livreur : {order.deliveryCode}
          </span>
        ) : ''}
      </p>
      {order.status === 'En attente de livreur' && <p className="order-notice">🔎 La commande attend l’acceptation d’un livreur. Elle n’est pas encore envoyée au restaurant.</p>}
      {order.status === 'Livreur assigné' && <p className="order-notice">🚴 {order.courierName || 'Un livreur'} a accepté la livraison. Le restaurant doit maintenant confirmer.</p>}
      {order.status === 'En pause' && <p className="order-notice order-notice--warning">⏸ Retard signalé par le restaurant : {order.pauseReason || 'préparation momentanément en pause.'}</p>}

      <div style={{ background: 'var(--line)', borderRadius: '6px', height: '8px', marginBottom: '20px', overflow: 'hidden' }}>
        <div style={{ width: `${progress}%`, height: '100%', background: 'var(--primary)', borderRadius: '6px', transition: 'width .6s ease' }} />
      </div>

      <div className="order-steps">
        {ORDER_STEPS.map((step, i) => {
          const isDone    = i < currentStep;
          const isCurrent = i === currentStep;
          return (
            <div key={step.status} className={`order-step ${isDone ? 'done' : ''} ${isCurrent ? 'current' : ''}`}>
              <span className="order-step__icon">{isDone ? <Icon name="check" size={16} /> : isCurrent ? <Icon name={step.icon} size={16} /> : <span className="order-step__dot" />}</span>
              <span className="order-step__label">{step.label}</span>
            </div>
          );
        })}
      </div>

      {/* Livreur en route */}
      {['En livraison', 'Arrivé'].includes(order.status) && (
        <div style={{ marginTop: '14px' }}>
          {order.courierName && (
            <p style={{ margin: '0 0 10px', padding: '10px 14px', background: 'var(--soft)', borderRadius: '10px', fontSize: '14px' }}>
              🚴 <strong>{order.courierName}</strong> est en route avec votre commande.
            </p>
          )}
          {order.mode === 'delivery' && (
            <button className="ghost" style={miniBtn} onClick={() => setShowMap((v) => !v)}>
              {showMap ? 'Masquer la carte' : '🗺️ Suivre sur la carte'}
            </button>
          )}
          {showMap && order.mode === 'delivery' && (
            <Suspense fallback={<p className="muted">Chargement de la carte…</p>}>
              <LiveDeliveryMap order={order} position={position} />
            </Suspense>
          )}
        </div>
      )}
      {order.deliveryProofAvailable && (
        <div className="client-delivery-proof">
          <strong>📷 Votre commande a été déposée</strong>
          <img src={api.deliveryProofUrl(order.id)} crossOrigin="use-credentials" alt={`Photo du dépôt de ${order.code}`} />
          <small>Photo sécurisée prise par le livreur après 10 minutes d’attente sur place.</small>
        </div>
      )}

      {/* Actions : partage du lien public + annulation tant que possible */}
      <div style={{ marginTop: '12px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        <button className="ghost" style={miniBtn} onClick={() => shareTracking(order)}>🔗 Partager le suivi</button>
        {['Nouvelle', 'En attente de livreur', 'Livreur assigné'].includes(order.status) && (
          <button className="ghost danger" style={miniBtn} onClick={() => cancelOrder(order)}>Annuler la commande</button>
        )}
      </div>

      <OrderChat order={order} actions={actions} />

      {order.restaurantNote && <p className="client-order-note"><strong>Restaurant :</strong> {order.restaurantNote}</p>}
      {order.courierNote && <p className="client-order-note"><strong>Livreur :</strong> {order.courierNote}</p>}
    </section>
  );
}

function OrderChat({ order, actions }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const messages = order.messages || [];

  async function send() {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    try { await actions.addOrderMessage(order.id, t); setText(''); }
    catch (err) { toast.error(err.message || 'Message non envoyé.'); }
    finally { setSending(false); }
  }

  return (
    <div style={{ marginTop: '16px', borderTop: '1px solid var(--line)', paddingTop: '12px' }}>
      <p style={{ fontSize: '13px', fontWeight: 600, margin: '0 0 8px' }}>💬 Discussion avec le restaurant, le livreur et le support</p>
      {messages.length > 0 && (
        <div style={{ display: 'grid', gap: '6px', marginBottom: '10px', maxHeight: '180px', overflowY: 'auto' }}>
          {messages.map((m, i) => {
            const mine = m.sender === 'client';
            return (
              <div key={i} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', background: mine ? 'var(--primary)' : 'var(--soft)', color: mine ? '#fff' : 'var(--text)', borderRadius: '12px', padding: '6px 11px', fontSize: '13px', justifySelf: mine ? 'end' : 'start' }}>
                {!mine && <strong style={{ display: 'block', fontSize: '11px', opacity: 0.7 }}>{senderLabel(m.sender)}</strong>}
                {m.text}
              </div>
            );
          })}
        </div>
      )}
      <div style={{ display: 'flex', gap: '8px' }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Une question sur votre commande ?" style={{ flex: 1 }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } }} />
        <button type="button" className="primary" onClick={send} disabled={sending} style={{ whiteSpace: 'nowrap' }}>{sending ? '…' : 'Envoyer'}</button>
      </div>
    </div>
  );
}

function senderLabel(sender) {
  return sender === 'restaurant' ? 'Restaurant' : sender === 'driver' ? 'Livreur' : sender === 'admin' ? 'Support' : 'Vous';
}
