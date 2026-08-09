import { useEffect, useState } from 'react';
import DashboardLayout from '../components/DashboardLayout.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { Card, Field } from '../components/Form.jsx';
import MenuEditor from '../components/MenuEditor.jsx';
import RestaurantMediaFields from '../components/RestaurantMediaFields.jsx';
import { defaultRestaurant } from '../services/storage.js';
import { euro, makeSlug, safeText, timeAgo, uid, dateShort, parisDateKey } from '../services/format.js';
import { applySchedulePreset, formatScheduleSummary, getRestaurantStatus, normalizeSchedule, WEEK_DAYS } from '../services/hours.js';
import { navigate } from '../services/router.js';
import { showConfirm, toast } from '../components/Toast.jsx';
import { seedRestaurants } from '../services/seedData.js';
import { useMediaSource, isVideoMedia } from '../components/RestaurantMedia.jsx';
import { api } from '../services/api.js';
import { usePolling } from '../hooks/usePolling.js';
import OrderDetails from '../components/OrderDetails.jsx';
import StatsPanel from '../components/StatsPanel.jsx';
import Icon from '../components/Icon.jsx';

const ADMIN_NAV = [
  { label: "Vue d'ensemble", path: '/admin' },
  { label: 'Restaurants', path: '/admin/restaurants' },
  { label: 'Commandes', path: '/admin/orders' },
  { label: 'Statistiques', path: '/admin/stats' },
  { label: 'Candidatures', path: '/admin/applications' },
  { label: 'Promos', path: '/admin/promos' },
  { label: 'Utilisateurs', path: '/admin/users' },
  { label: 'Conformité', path: '/admin/compliance' },
  { label: 'Signalements', path: '/admin/reports' },
  { label: 'Paramètres', path: '/admin/settings' },
];

export default function AdminPage({ routeParts, state, actions, session, onLogout }) {
  const section = routeParts[1] || 'overview';
  const itemId = routeParts[2];
  const titles = { restaurants: 'Restaurants', orders: 'Commandes', applications: 'Candidatures', settings: 'Paramètres', stats: 'Statistiques', promos: 'Promos', users: 'Utilisateurs', compliance: 'Conformité', reports: 'Signalements' };
  const title = titles[section] || "Vue d'ensemble";

  return (
    <DashboardLayout title={title} eyebrow="Administration" nav={ADMIN_NAV} session={session} onLogout={onLogout}>
      {section === 'overview' && <AdminOverview state={state} actions={actions} />}
      {section === 'restaurants' && (itemId === 'new' || itemId ? <RestaurantEditor itemId={itemId} state={state} actions={actions} /> : <RestaurantList state={state} actions={actions} />)}
      {section === 'orders' && (<div style={{ display: 'grid', gap: '16px' }}><TestOrderCard state={state} actions={actions} /><OrdersAdmin state={state} actions={actions} /></div>)}
      {section === 'stats' && <StatsPanel />}
      {section === 'applications' && <ApplicationsAdmin state={state} actions={actions} />}
      {section === 'promos' && <PromoCodesAdmin state={state} actions={actions} />}
      {section === 'users' && <UsersAdmin />}
      {section === 'compliance' && <ComplianceAdmin />}
      {section === 'reports' && <ReportsAdmin state={state} actions={actions} />}
      {section === 'settings' && <SettingsAdmin state={state} actions={actions} session={session} />}
    </DashboardLayout>
  );
}

const ADMIN_ROLE_LABEL = { admin: 'Administrateur', client: 'Client', restaurant: 'Restaurateur', driver: 'Livreur' };

function userActivityAt(user) {
  return user?.lastActivityAt || user?.lastLoginAt || null;
}

function activityPresence(user) {
  if (user?.blocked) return { key: 'blocked', label: 'Compte bloqué' };
  if (user?.role === 'driver' && user?.driverOnline) return { key: 'live', label: 'Livreur en ligne' };
  const value = userActivityAt(user);
  if (!value) return { key: 'never', label: 'Pas encore d’activité enregistrée' };
  const age = Date.now() - new Date(value).getTime();
  if (age <= 5 * 60 * 1000) return { key: 'live', label: 'Actif maintenant' };
  if (age <= 30 * 60 * 1000) return { key: 'recent', label: 'Actif récemment' };
  if (age <= 24 * 60 * 60 * 1000) return { key: 'today', label: 'Actif ces dernières 24 h' };
  return { key: 'offline', label: 'Hors ligne' };
}

const ADMIN_EVENT_LABEL = {
  created: 'Commande créée',
  driver_assigned: 'Course acceptée',
  status_changed: 'Statut modifié',
  paused: 'Préparation mise en pause',
  resumed: 'Préparation reprise',
  driver_arrived: 'Livreur arrivé',
  delivery_proof_added: 'Commande déposée',
  message: 'Message de commande',
};

function AdminRecentActivity() {
  const [users, setUsers] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  async function load(showLoader = false) {
    if (showLoader) setLoading(true);
    try {
      const [nextUsers, nextEvents] = await Promise.all([api.adminUsers('', ''), api.adminActivity(12)]);
      setUsers(nextUsers);
      setEvents(nextEvents);
    }
    catch { /* le centre admin reste utilisable si cette vue secondaire échoue */ }
    finally { if (showLoader) setLoading(false); }
  }
  useEffect(() => { load(true); }, []); // eslint-disable-line
  usePolling(() => load(false), 30000);

  const active15 = users.filter((user) => {
    const value = userActivityAt(user);
    return value && Date.now() - new Date(value).getTime() <= 15 * 60 * 1000;
  }).length;
  const recent = users
    .filter((user) => userActivityAt(user))
    .sort((a, b) => new Date(userActivityAt(b)) - new Date(userActivityAt(a)))
    .slice(0, 6);

  return (
    <section className="panel admin-activity-board">
      <header className="panel__header admin-activity-board__head">
        <div><p className="eyebrow">Présence</p><h2>Activité récente</h2><p>Dernière activité authentifiée, sans historique détaillé de navigation.</p></div>
        <button className="ghost" onClick={() => navigate('/admin/users')}><Icon name="user" size={17} /> {active15} actif{active15 > 1 ? 's' : ''} / 15 min</button>
      </header>
      {loading ? <p className="muted">Chargement de l’activité…</p> : recent.length ? (
        <div className="admin-activity-list">
          {recent.map((user) => {
            const presence = activityPresence(user);
            return (
              <button key={user.id} className="admin-activity-item" onClick={() => navigate('/admin/users')}>
                <span className={`admin-user-avatar role-${user.role}`}>{String(user.name || '?').trim().charAt(0).toUpperCase()}</span>
                <div><strong>{user.name}</strong><small>{ADMIN_ROLE_LABEL[user.role] || user.role}{user.restaurantName ? ` · ${user.restaurantName}` : ''}</small></div>
                <span className={`admin-presence is-${presence.key}`}><i />{timeAgo(userActivityAt(user))}</span>
              </button>
            );
          })}
        </div>
      ) : <div className="admin-activity-empty"><Icon name="clock" size={22} /><span>L’activité apparaîtra après les prochaines connexions.</span></div>}

      <div className="admin-business-activity">
        <div className="admin-business-activity__title"><div><strong>Dernières actions métier</strong><small>Événements importants des commandes déjà journalisés — aucune page visitée n’est enregistrée.</small></div><button className="link-button" onClick={() => navigate('/admin/orders')}>Voir les commandes →</button></div>
        {events.length ? <div className="admin-business-activity__list">{events.slice(0, 8).map((event) => (
          <div className="admin-business-event" key={event.id}>
            <span className={`admin-user-avatar role-${event.actorRole || 'system'}`}>{String(event.actorName || 'S').trim().charAt(0).toUpperCase()}</span>
            <div><strong>{event.actorName || 'Système'} · {ADMIN_EVENT_LABEL[event.type] || event.type}</strong><small>{event.orderCode}{event.toStatus ? ` · ${event.toStatus}` : ''}{event.message ? ` · ${event.message}` : ''}</small></div>
            <time>{timeAgo(event.createdAt)}</time>
          </div>
        ))}</div> : !loading && <p className="muted admin-business-activity__empty">Aucune action de commande journalisée pour le moment.</p>}
      </div>
    </section>
  );
}

function AdminOverview({ state, actions }) {
  usePolling(() => { actions.refreshOrders(); }, 30000); // filet de secours — le temps réel socket fait le direct
  const activeCount = state.restaurants.filter((item) => item.active).length;
  const pendingOrders = state.orders.filter((o) => !['Livrée', 'Déposée', 'Annulée'].includes(o.status)).length;
  const today = parisDateKey();
  const delivered = state.orders.filter((o) => ['Livrée', 'Déposée'].includes(o.status));
  const caTotal = delivered.reduce((s, o) => s + Number(o.total || 0), 0);
  const caToday = delivered.filter((o) => parisDateKey(o.createdAt) === today).reduce((s, o) => s + Number(o.total || 0), 0);
  const ordersToday = state.orders.filter((o) => parisDateKey(o.createdAt) === today).length;
  const pendingApps = state.restaurantApplications.filter((a) => (a.status || 'Nouvelle') === 'Nouvelle').length
    + state.courierApplications.filter((a) => (a.status || 'Nouvelle') === 'Nouvelle').length;
  const inactiveRestaurants = state.restaurants.filter((restaurant) => !restaurant.active && !restaurant.comingSoon).length;
  const emptyCategories = state.restaurants.reduce((count, restaurant) => count + (restaurant.menu || []).filter((category) => !(category.products || []).length).length, 0);
  const missingImages = state.restaurants.reduce((count, restaurant) => count + (restaurant.menu || []).flatMap((category) => category.products || []).filter((product) => !product.imageUrl && !product.imageMediaId).length, 0);
  const paymentAlerts = state.orders.filter((order) => ['Paiement échoué', 'Remboursement en erreur', 'Litige'].includes(order.paymentStatus) || order.disputed).length;
  const staleOrders = state.orders.filter((order) => !['Livrée', 'Déposée', 'Annulée'].includes(order.status) && Date.now() - new Date(order.createdAt || 0).getTime() > 90 * 60 * 1000).length;
  const alerts = [
    { count: paymentAlerts, title: 'Paiements à vérifier', text: 'Échec, remboursement ou litige Stripe.', path: '/admin/orders', tone: 'danger', icon: 'money' },
    { count: staleOrders, title: 'Commandes en retard', text: 'Actives depuis plus de 90 minutes.', path: '/admin/orders', tone: 'warning', icon: 'clock' },
    { count: pendingApps, title: 'Candidatures en attente', text: 'Restaurants et livreurs à traiter.', path: '/admin/applications', tone: 'info', icon: 'user' },
    { count: emptyCategories + missingImages, title: 'Catalogue à compléter', text: `${emptyCategories} catégories vides · ${missingImages} images manquantes.`, path: '/admin/restaurants', tone: 'neutral', icon: 'image' },
    { count: inactiveRestaurants, title: 'Restaurants hors ligne', text: 'Hors ligne sans être annoncés prochainement.', path: '/admin/restaurants', tone: 'neutral', icon: 'restaurant' },
  ].filter((alert) => alert.count > 0);

  async function handleSeed() {
    const ok = await showConfirm('Charger les 10 restaurants de Livrici.fr ?', 'Les restaurants existants seront conservés. Les nouveaux seront ajoutés.');
    if (!ok) return;
    try {
      await seedRestaurants(actions, defaultRestaurant, uid);
      toast.success('10 restaurants chargés avec leurs menus et photos !');
    } catch (err) {
      toast.error(err.message || 'Impossible de charger la démo.');
    }
  }

  return (
    <div className="admin-overview-premium">
      <section className="admin-command-center">
        <div>
          <p className="eyebrow">Centre de pilotage</p>
          <h2>L’essentiel de Livrici aujourd’hui</h2>
          <p>Les chiffres, alertes et actions urgentes sont regroupés ici.</p>
        </div>
        <div className="admin-command-center__actions">
          <button className="primary" onClick={() => navigate('/admin/restaurants/new')}><Icon name="plus" size={17} /> Nouveau restaurant</button>
          <button className="ghost" onClick={() => navigate('/')}><Icon name="eye" size={17} /> Voir le site</button>
        </div>
      </section>

      <div className="stats-grid stats-grid--premium">
        <Stat title="CA aujourd'hui" value={euro(caToday)} icon="money" trend={`${ordersToday} commande${ordersToday > 1 ? 's' : ''}`} />
        <Stat title="Commandes actives" value={pendingOrders} icon="order" trend={pendingOrders ? 'À surveiller en direct' : 'Aucune attente'} />
        <Stat title="Restaurants en ligne" value={`${activeCount}/${state.restaurants.length}`} icon="restaurant" trend="Visibles sur l’accueil" />
        <Stat title="CA total livré" value={euro(caTotal)} icon="trend" trend={`${state.orders.length} commandes enregistrées`} />
      </div>

      <section className="panel admin-alert-center">
        <header className="panel__header">
          <div><p className="eyebrow">À traiter</p><h2>Centre d’alertes</h2></div>
          <span className={`admin-alert-count${alerts.length ? ' has-alerts' : ''}`}>{alerts.length}</span>
        </header>
        {alerts.length ? (
          <div className="admin-alert-grid">
            {alerts.map((alert) => (
              <button key={alert.title} className={`admin-alert-card is-${alert.tone}`} onClick={() => navigate(alert.path)}>
                <span className="admin-alert-card__icon"><Icon name={alert.icon} size={20} /></span>
                <div><strong>{alert.count} · {alert.title}</strong><small>{alert.text}</small></div>
                <Icon name="arrow" size={18} />
              </button>
            ))}
          </div>
        ) : (
          <div className="admin-all-clear"><Icon name="shield" size={26} /><div><strong>Tout est calme</strong><p>Aucune alerte prioritaire détectée.</p></div></div>
        )}
      </section>

      <AdminRecentActivity />

      <section className="admin-quick-grid">
        <button onClick={() => navigate('/admin/orders')}><span><Icon name="order" size={21} /></span><div><strong>Gérer les commandes</strong><small>Suivi, remboursement et litiges</small></div><Icon name="arrow" size={18} /></button>
        <button onClick={() => navigate('/admin/restaurants')}><span><Icon name="restaurant" size={21} /></span><div><strong>Gérer les restaurants</strong><small>Menus, horaires et visibilité</small></div><Icon name="arrow" size={18} /></button>
        <button onClick={() => navigate('/admin/applications')}><span><Icon name="user" size={21} /></span><div><strong>Traiter les candidatures</strong><small>{pendingApps} dossier{pendingApps > 1 ? 's' : ''} en attente</small></div><Icon name="arrow" size={18} /></button>
        <button onClick={() => navigate('/admin/stats')}><span><Icon name="trend" size={21} /></span><div><strong>Consulter les statistiques</strong><small>Activité et performance</small></div><Icon name="arrow" size={18} /></button>
      </section>

      <Card title="Outils de préparation">
        <p>Les données de démonstration sont réservées aux essais. Utilisez-les uniquement hors production.</p>
        <div className="button-row">
          <button className="ghost" onClick={handleSeed}>Charger la démonstration</button>
          <button className="ghost" onClick={() => navigate('/admin/settings')}>Contrôle sortie officielle</button>
        </div>
      </Card>
    </div>
  );
}

function Stat({ title, value, icon, trend }) {
  return <article className="stat-card stat-card--premium">{icon && <span className="stat-card__icon"><Icon name={icon} size={20} /></span>}<span>{title}</span><strong>{value}</strong>{trend && <small>{trend}</small>}</article>;
}

function RestaurantList({ state, actions }) {
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');

  const filtered = state.restaurants.filter((r) => {
    const matchSearch = !search || `${r.name} ${r.address} ${r.categoriesText}`.toLowerCase().includes(search.toLowerCase());
    const matchStatus = filterStatus === 'all'
      || (filterStatus === 'active' && r.active && !r.comingSoon && !r.archived)
      || (filterStatus === 'hidden' && !r.active && !r.archived)
      || (filterStatus === 'soon' && r.comingSoon && !r.archived)
      || (filterStatus === 'archived' && r.archived);
    return matchSearch && matchStatus;
  });

  if (!state.restaurants.length) {
    return <EmptyState title="Aucun restaurant créé" text="Ajoutez un restaurant depuis le compte admin. Il apparaîtra sur l'accueil seulement s'il est actif." actionLabel="Ajouter un restaurant" actionPath="/admin/restaurants/new" />;
  }

  return (
    <div>
      <div className="list-toolbar">
        <input
          className="list-search"
          placeholder="Rechercher un restaurant…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="filter-panel" style={{ marginTop: 0 }}>
          {[['all','Tous'],['active','Actifs'],['hidden','Masqués'],['soon','Prochainement'],['archived','Archivés']].map(([val, label]) => (
            <button key={val} className={filterStatus === val ? 'active' : ''} onClick={() => setFilterStatus(val)}>{label}</button>
          ))}
        </div>
        <button className="primary" onClick={() => navigate('/admin/restaurants/new')}>+ Nouveau</button>
      </div>
      {!filtered.length && <p className="muted" style={{ padding: '12px 0' }}>Aucun résultat pour « {search} ».</p>}
      <div className="table-list">
        {filtered.map((restaurant) => (
          <article className="table-row restaurant-admin-row" key={restaurant.id}>
            <div>
              <strong>{restaurant.name}</strong>
              <small>{restaurant.address} · {restaurant.categoriesText || restaurant.subtitle || '—'}</small>
              <small className="restaurant-commission-summary">Commission Livrici : <strong>{Number(restaurant.commissionRate ?? 20).toLocaleString('fr-FR')} %</strong></small>
            </div>
            <span className={`mini-status mini-status--${restaurant.archived ? 'closed' : restaurant.comingSoon ? 'soon' : restaurant.active ? 'open' : 'closed'}`}>
              {restaurant.archived ? 'Archivé' : restaurant.comingSoon ? 'Prochainement' : restaurant.active ? 'Actif' : 'Masqué'}
            </span>
            <button onClick={() => navigate(`/admin/restaurants/${restaurant.id}`)}>Modifier</button>
            <button className="ghost" onClick={() => navigate(`/restaurants/${restaurant.slug}`)}>Voir</button>
            {!restaurant.archived && <button className="danger" onClick={async () => {
              const ok = await showConfirm(`Archiver "${restaurant.name}" ?`, "Il disparaîtra du site, mais ses commandes et factures seront conservées. Vous pourrez le restaurer en le modifiant puis en l’enregistrant.");
              if (!ok) return;
              try { await actions.deleteRestaurant(restaurant.id); toast.success(`${restaurant.name} archivé.`); }
              catch (err) { toast.error(err.message || 'Archivage impossible.'); }
            }}>Archiver</button>}
          </article>
        ))}
      </div>
    </div>
  );
}

function RestaurantEditor({ itemId, state, actions }) {
  const existing = state.restaurants.find((item) => item.id === itemId);
  const isNew = itemId === 'new' || !existing;
  const [form, setForm] = useState(() => {
    let base = existing || defaultRestaurant({ name: '', slug: '', active: true, deliveryFee: Number(state.settings?.deliveryFee ?? 2.5) });
    if (!existing) {
      try {
        const raw = sessionStorage.getItem('livrici-prefill-restaurant');
        if (raw) {
          const p = JSON.parse(raw);
          base = defaultRestaurant({ name: p.name || '', slug: makeSlug(p.name || ''), email: p.email || '', phone: p.phone || '', active: true, deliveryFee: Number(state.settings?.deliveryFee ?? 2.5) });
          sessionStorage.removeItem('livrici-prefill-restaurant');
        }
      } catch { /* ignore */ }
    }
    return { ...base, schedule: normalizeSchedule(base.schedule) };
  });
  const [menuDraft, setMenuDraft] = useState(() => form.menu || []);
  const [saving, setSaving] = useState(false);
  const [createdRestaurant, setCreatedRestaurant] = useState(null);
  const [createdInvitation, setCreatedInvitation] = useState(null);

  function update(key, value) {
    setForm((current) => {
      const next = { ...current, [key]: value };
      if (key === 'name' && (!current.slug || current.slug === makeSlug(current.name))) next.slug = makeSlug(value);
      return next;
    });
  }

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    const name = safeText(form.name, 80);
    if (!name) return;
    const restaurant = defaultRestaurant({ ...form, name, slug: makeSlug(form.slug || name), menu: menuDraft, schedule: normalizeSchedule(form.schedule), updatedAt: new Date().toISOString() });
    setSaving(true);
    try {
      const savedRestaurant = await actions.saveRestaurant(restaurant);
      if (isNew) {
        setCreatedRestaurant(savedRestaurant);
        try {
          const invitation = await actions.createRestaurantInvitation(savedRestaurant.id);
          setCreatedInvitation(invitation);
          toast.success('Restaurant créé et invitation prête.');
        } catch (inviteError) {
          toast.error(inviteError.message || 'Restaurant créé, mais le lien d’invitation doit être généré manuellement.');
        }
        setSaving(false);
        return;
      }
      toast.success(`Restaurant enregistré · commission ${Number(savedRestaurant.commissionRate ?? restaurant.commissionRate).toLocaleString('fr-FR')} %.`);
      navigate('/admin/restaurants');
    } catch (err) {
      toast.error(err.message || "Impossible d'enregistrer le restaurant.");
      setSaving(false);
    }
  }

  const previewStatus = getRestaurantStatus(form);
  const commissionRate = Math.min(50, Math.max(0, Number(form.commissionRate ?? 20) || 0));
  const commissionExample = Math.round(100 * commissionRate) / 100;
  const restaurantExample = Math.round((100 - commissionExample) * 100) / 100;

  if (createdRestaurant) {
    return (
      <div className="editor-grid">
        <Card title="Restaurant créé ✓">
          <p>« {createdRestaurant.name} » est enregistré. Envoie maintenant le lien ou présente le QR code au restaurateur.</p>
          <div className="button-row">
            <button type="button" className="ghost" onClick={() => navigate('/admin/restaurants')}>Retour aux restaurants</button>
            <button type="button" className="primary" onClick={() => navigate(`/admin/restaurants/${createdRestaurant.id}`)}>Modifier le restaurant</button>
          </div>
        </Card>
        <RestaurantInvitationCard restaurantId={createdRestaurant.id} restaurantName={createdRestaurant.name} actions={actions} initialInvitation={createdInvitation} />
      </div>
    );
  }

  return (
    <form onSubmit={save} className="editor-grid">
      <Card title={isNew ? 'Créer un restaurant' : `Modifier ${existing?.name}`}>
        <div className="form-grid two">
          <Field label="Nom"><input value={form.name} onChange={(e) => update('name', e.target.value)} placeholder="Ex : Restaurant du port" required /></Field>
          <Field label="Slug public"><input value={form.slug} onChange={(e) => update('slug', makeSlug(e.target.value))} placeholder="restaurant-du-port" /></Field>
          <Field label="Sous-titre"><input value={form.subtitle} onChange={(e) => update('subtitle', e.target.value)} placeholder="Fast food · Pizzas · Burgers" /></Field>
          <Field label="Catégories visibles"><input value={form.categoriesText} onChange={(e) => update('categoriesText', e.target.value)} placeholder="Halal · Indien · Kebab" /></Field>
          <Field label="Adresse"><input value={form.address} onChange={(e) => update('address', e.target.value)} /></Field>
          <Field label="Téléphone"><input value={form.phone} onChange={(e) => update('phone', e.target.value)} /></Field>
          <Field label="Email"><input value={form.email} onChange={(e) => update('email', e.target.value)} /></Field>
          <Field label="Badge automatique"><input value={previewStatus.label} readOnly /></Field>
          <Field label="Délai"><input value={form.eta} onChange={(e) => update('eta', e.target.value)} /></Field>
          <Field label="Note"><input type="number" step="0.1" min="0" max="5" value={form.rating} onChange={(e) => update('rating', Number(e.target.value))} /></Field>
          <Field label="Minimum commande"><input type="number" step="0.5" value={form.minOrder} onChange={(e) => update('minOrder', Number(e.target.value))} /></Field>
          <Field label="Frais livraison"><input type="number" step="0.5" value={form.deliveryFee} onChange={(e) => update('deliveryFee', Number(e.target.value))} /></Field>
          <Field label="Commission Livrici (%)" hint="taux propre à ce restaurant, appliqué aux nouvelles commandes">
            <input type="number" step="0.5" min="0" max="50" value={form.commissionRate ?? 20} onChange={(e) => update('commissionRate', Number(e.target.value))} />
          </Field>
          <Field label="Notes internes"><textarea value={form.notes} onChange={(e) => update('notes', e.target.value)} /></Field>
        </div>
        <div className="commission-preview" aria-live="polite">
          <div>
            <span>Taux qui sera enregistré</span>
            <strong>{commissionRate.toLocaleString('fr-FR')} %</strong>
          </div>
          <div>
            <span>Exemple sur 100 € d’articles</span>
            <strong>Livrici {euro(commissionExample)} · Restaurant {euro(restaurantExample)}</strong>
          </div>
          <small>Le nouveau taux s’applique uniquement aux commandes créées après l’enregistrement. Les anciennes commandes gardent leur commission d’origine.</small>
        </div>
        <RestaurantMediaFields value={form} onPatch={(patch) => setForm((current) => ({ ...current, ...patch }))} />
        <div className="admin-options-box">
          <label className="checkbox"><input type="checkbox" checked={form.active} onChange={(e) => update('active', e.target.checked)} /> Visible sur l’accueil</label>
          <label className="checkbox"><input type="checkbox" checked={Boolean(form.comingSoon)} onChange={(e) => update('comingSoon', e.target.checked)} /> Afficher dans “Les prochains restaurants”</label>
          {form.comingSoon && (
            <div className="form-grid two upcoming-admin-fields">
              <Field label="Date d’arrivée prévue"><input type="date" value={form.comingSoonDate || ''} onChange={(e) => update('comingSoonDate', e.target.value)} /></Field>
              <Field label="Message court public"><input value={form.comingSoonNote || ''} onChange={(e) => update('comingSoonNote', e.target.value)} placeholder="Ex : Ouverture prévue très bientôt" /></Field>
            </div>
          )}
          {form.comingSoon && <p className="muted">Ce restaurant sera compté dans le bouton de l’accueil et n’apparaîtra pas dans la grille “Près de chez vous” tant que l’option prochainement est cochée.</p>}
        </div>
      </Card>
      {!isNew && existing?.id && <RestaurantInvitationCard restaurantId={existing.id} restaurantName={existing.name} actions={actions} />}
      {!isNew && existing?.id && <RestaurateurAccessCard restaurantId={existing.id} restaurantName={existing.name} actions={actions} />}
      {!isNew && existing?.onboardingCompletedAt && (
        <Card title="Dossier professionnel validé">
          <div className="form-grid two">
            <Field label="Raison sociale"><input readOnly value={existing.legalName || ''} /></Field>
            <Field label="Responsable"><input readOnly value={existing.managerName || ''} /></Field>
            <Field label="SIRET"><input readOnly value={existing.siret || ''} /></Field>
            <Field label="Finalisé le"><input readOnly value={new Date(existing.onboardingCompletedAt).toLocaleString('fr-FR')} /></Field>
          </div>
        </Card>
      )}
      <HoursEditor schedule={form.schedule} setSchedule={(schedule) => update('schedule', schedule)} />
      <MenuEditor menu={menuDraft} setMenu={setMenuDraft} title="Menu du restaurant" />
      <div className="sticky-actions"><button type="button" className="ghost" onClick={() => navigate('/admin/restaurants')}>Annuler</button><button className={`primary${saving ? ' loading' : ''}`} disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button></div>
    </form>
  );
}

function RestaurantInvitationCard({ restaurantId, restaurantName, actions, initialInvitation = null }) {
  const [invitation, setInvitation] = useState(initialInvitation);
  const [qrCode, setQrCode] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialInvitation?.url) setInvitation(initialInvitation);
  }, [initialInvitation?.url]);

  useEffect(() => {
    let alive = true;
    setQrCode('');
    if (!invitation?.url) return () => { alive = false; };
    import('qrcode').then(({ default: QRCode }) => QRCode.toDataURL(invitation.url, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#1d1715', light: '#ffffff' },
    })).then((url) => { if (alive) setQrCode(url); }).catch(() => {});
    return () => { alive = false; };
  }, [invitation?.url]);

  async function generate() {
    if (busy) return;
    setBusy(true);
    try {
      const next = await actions.createRestaurantInvitation(restaurantId);
      setInvitation(next);
      toast.success('Nouveau lien et QR code créés.');
    } catch (error) {
      toast.error(error.message || 'Impossible de créer l’invitation.');
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    if (!invitation?.url) return;
    try {
      await navigator.clipboard.writeText(invitation.url);
      toast.success('Lien copié.');
    } catch {
      toast.error('Copie automatique impossible. Sélectionnez le lien manuellement.');
    }
  }

  return (
    <Card title="Invitation restaurateur — lien et QR code">
      <p className="muted">Le restaurateur renseignera lui-même sa raison sociale, son SIRET, ses coordonnées et son mot de passe. Le lien est valable 7 jours et une seule fois.</p>
      {!invitation ? (
        <button type="button" className="primary" onClick={generate} disabled={busy}>{busy ? 'Création…' : 'Créer le lien et le QR code'}</button>
      ) : (
        <div className="restaurant-invite-result">
          <div className="restaurant-invite-qr">
            {qrCode ? <img src={qrCode} alt={`QR code d’invitation pour ${restaurantName}`} /> : <span>Création du QR code…</span>}
          </div>
          <div className="restaurant-invite-details">
            <strong>Invitation pour « {restaurantName} »</strong>
            <Field label="Lien sécurisé à envoyer">
              <input readOnly value={invitation.url} onFocus={(event) => event.target.select()} />
            </Field>
            <p className="muted">Expire le {new Date(invitation.expiresAt).toLocaleString('fr-FR')}. Créer un nouveau lien désactive immédiatement l’ancien.</p>
            <div className="button-row">
              <button type="button" className="primary" onClick={copyLink}>Copier le lien</button>
              {qrCode && <a className="ghost button-link" href={qrCode} download={`invitation-${restaurantName.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`}>Télécharger le QR</a>}
              <button type="button" className="ghost" disabled={busy} onClick={generate}>{busy ? 'Création…' : 'Renouveler'}</button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

function RestaurateurAccessCard({ restaurantId, restaurantName, actions }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);

  async function create() {
    if (busy) return;
    if (!email.includes('@') || password.length < 8) {
      toast.error('Email valide et mot de passe d’au moins 8 caractères requis.');
      return;
    }
    setBusy(true);
    try {
      const acc = await actions.createRestaurateur({ name: name || restaurantName, email, password, restaurantId });
      setDone(acc);
      toast.success('Accès restaurateur créé.');
      setName(''); setEmail(''); setPassword('');
    } catch (err) {
      toast.error(err.message || 'Création impossible.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Accès restaurateur">
      <p className="muted">Crée un identifiant pour que ce restaurant gère ses commandes, son menu et ses horaires. Le compte sera lié à « {restaurantName} ».</p>
      <div className="form-grid two">
        <Field label="Nom du contact"><input value={name} onChange={(e) => setName(e.target.value)} placeholder={restaurantName} /></Field>
        <Field label="Email de connexion"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="resto@exemple.fr" /></Field>
        <Field label="Mot de passe (8+ caractères)"><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" placeholder="à communiquer au restaurateur" /></Field>
      </div>
      <div className="button-row">
        <button type="button" className="primary" disabled={busy} onClick={create}>{busy ? 'Création…' : 'Créer l’accès'}</button>
        {done && <span className="mini-status mini-status--open">✓ {done.email} créé</span>}
      </div>
    </Card>
  );
}

function HoursEditor({ schedule, setSchedule }) {
  const normalized = normalizeSchedule(schedule);

  function applyPreset(preset) {
    setSchedule(applySchedulePreset(preset));
  }

  function updateDay(dayIndex, patch) {
    setSchedule(normalized.map((day) => day.day === dayIndex ? { ...day, ...patch } : day));
  }

  function updateSlot(dayIndex, slotIndex, patch) {
    setSchedule(normalized.map((day) => {
      if (day.day !== dayIndex) return day;
      return { ...day, slots: day.slots.map((slot, index) => index === slotIndex ? { ...slot, ...patch } : slot) };
    }));
  }

  function addSlot(dayIndex) {
    setSchedule(normalized.map((day) => {
      if (day.day !== dayIndex) return day;
      if (day.slots.length >= 3) return day;
      return { ...day, closed: false, slots: [...day.slots, { open: '18:00', close: '22:00' }] };
    }));
  }

  function removeSlot(dayIndex, slotIndex) {
    setSchedule(normalized.map((day) => {
      if (day.day !== dayIndex) return day;
      const nextSlots = day.slots.filter((_, index) => index !== slotIndex);
      return { ...day, slots: nextSlots.length ? nextSlots : [{ open: '11:00', close: '22:00' }] };
    }));
  }

  return (
    <Card title="Horaires automatiques" action={<span className="mini-status">{formatScheduleSummary(normalized)}</span>}>
      <p className="muted">Change les horaires rapidement. Le badge public se calcule tout seul : “Ouvert jusqu’à 22:00”, “Ouvre à 18:00” ou “Ouvre demain à 11:00”.</p>
      <div className="hours-presets">
        <button type="button" className="ghost" onClick={() => applyPreset('everyday')}>Tous les jours 11:00–22:00</button>
        <button type="button" className="ghost" onClick={() => applyPreset('monday-saturday')}>Lun–Sam 11:00–22:00</button>
        <button type="button" className="ghost" onClick={() => applyPreset('lunch-dinner')}>Midi + soir</button>
        <button type="button" className="ghost danger" onClick={() => applyPreset('closed')}>Tout fermer</button>
      </div>
      <div className="hours-editor">
        {WEEK_DAYS.map((dayDef) => {
          const day = normalized[dayDef.index];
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
    </Card>
  );
}

function TestOrderCard({ state, actions }) {
  const eligible = (state.restaurants || []).filter((r) => !r.comingSoon && (r.menu || []).some((c) => (c.products || []).length));
  const [restaurantId, setRestaurantId] = useState('');
  const [mode, setMode] = useState('delivery');
  const [busy, setBusy] = useState(false);
  const testCount = (state.orders || []).filter((o) => o.isTest).length;

  async function create() {
    const resto = eligible.find((r) => r.id === restaurantId) || eligible[0];
    if (!resto) { toast.error('Aucun restaurant avec un menu.'); return; }
    const prods = resto.menu.flatMap((c) => c.products || []).filter((p) => p.visible !== false && !p.soldOut).slice(0, 2);
    if (!prods.length) { toast.error('Ce restaurant n\'a aucun produit commandable.'); return; }
    setBusy(true);
    try {
      const order = await actions.createOrder({
        restaurantId: resto.id,
        customerName: 'Client Test',
        phone: '0600000000',
        address: mode === 'delivery' ? (state.settings?.defaultAddress || 'Adresse test, Vannes') : 'Retrait au restaurant',
        note: '',
        mode,
        items: prods.map((p) => ({ id: p.id, name: p.name, price: Number(p.price) || 0, qty: 1 })),
        isTest: true, termsAccepted: true, termsVersion: '2026-07-21',
      });
      toast.success(`🧪 Commande test ${order.code} envoyée à ${resto.name} — le resto doit sonner !`);
    } catch (err) { toast.error(err.message || 'Création impossible.'); }
    setBusy(false);
  }

  async function purge() {
    const ok = await showConfirm(`Supprimer les ${testCount} commande(s) test ?`, 'Elles disparaîtront de toutes les listes.');
    if (!ok) return;
    try { const r = await actions.deleteTestOrders(); toast.success(`${r.deleted} commande(s) test supprimée(s).`); }
    catch (err) { toast.error(err.message || 'Purge impossible.'); }
  }

  return (
    <Card title="🧪 Commande test">
      <p className="muted" style={{ marginTop: 0 }}>Envoie une fausse commande pour vérifier la chaîne complète (alerte sonore resto, course livreur, suivi client). Ignorée des statistiques et du chiffre d'affaires ; contourne horaires et minimum.</p>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <select value={restaurantId} onChange={(e) => setRestaurantId(e.target.value)} style={{ flex: '1 1 200px' }}>
          {eligible.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <select value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="delivery">Livraison</option>
          <option value="pickup">Retrait</option>
        </select>
        <button className="primary" disabled={busy} onClick={create} style={{ whiteSpace: 'nowrap' }}>{busy ? 'Envoi…' : 'Envoyer la commande test'}</button>
        {testCount > 0 && <button className="ghost danger" onClick={purge} style={{ whiteSpace: 'nowrap' }}>🗑 Purger ({testCount})</button>}
      </div>
    </Card>
  );
}

function OrdersAdmin({ state, actions }) {
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterResto, setFilterResto] = useState('all');

  // L'admin suit les commandes en direct
  usePolling(() => { actions.refreshOrders(); }, 25000); // filet de secours — le temps réel socket fait le direct

  const restos = [...new Set(state.orders.map((o) => o.restaurantName))].sort();
  const statuses = ['En attente de livreur', 'Livreur assigné', 'Nouvelle', 'Acceptée', 'En préparation', 'En pause', 'Prête', 'En livraison', 'Arrivé', 'Déposée', 'Livrée', 'Annulée'];

  const filtered = state.orders.filter((o) => {
    const q = search.toLowerCase();
    const matchSearch = !q || `${o.code} ${o.customerName} ${o.restaurantName}`.toLowerCase().includes(q);
    const matchStatus = filterStatus === 'all' || o.status === filterStatus;
    const matchResto  = filterResto === 'all' || o.restaurantName === filterResto;
    return matchSearch && matchStatus && matchResto;
  });

  function exportCSV() {
      const rows = [['Code','Date','Restaurant','Client','Articles','Sous-total','Taux commission (%)','Commission Livrici','Net restaurant','Livraison','Part livreur','Total','Statut']];
      filtered.forEach((o) => {
        rows.push([
          o.code,
          new Date(o.createdAt).toLocaleString('fr-FR'),
          o.restaurantName,
          o.customerName,
          (o.items || []).map((i) => `${i.qty}x ${i.name}`).join(' | '),
          o.subtotal?.toFixed(2) || '0.00',
          Number(o.commissionRate ?? 0).toFixed(2),
          Number(o.commission || 0).toFixed(2),
          (Number(o.subtotal || 0) - Number(o.commission || 0)).toFixed(2),
          o.delivery?.toFixed(2) || '0.00',
          Number(o.courierFee || 0).toFixed(2),
          o.total?.toFixed(2) || '0.00',
          o.status,
        ]);
      });
      const safeCsvCell = (value) => {
        const raw = String(value ?? '');
        const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
        return `"${safe.replace(/"/g, '""')}"`;
      };
      const csv = rows.map((r) => r.map(safeCsvCell).join(',')).join('\n');
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `commandes-livrici-${new Date().toISOString().slice(0,10)}.csv`; a.click();
      URL.revokeObjectURL(url);
      toast.success(`${filtered.length} commandes exportées.`);
    }

    return (
    <Card title={`Commandes ${filtered.length !== state.orders.length ? `(${filtered.length}/${state.orders.length})` : `(${state.orders.length})`}`}>
      {!state.orders.length ? (
        <EmptyState title="Aucune commande" text="Les commandes apparaîtront ici après validation côté client." />
      ) : (
        <>
          <div className="list-toolbar" style={{ flexWrap: 'wrap' }}>
            <input
              className="list-search"
              placeholder="Code, client, restaurant…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option value="all">Tous les statuts</option>
              {statuses.map((s) => <option key={s}>{s}</option>)}
            </select>
            <select value={filterResto} onChange={(e) => setFilterResto(e.target.value)}>
              <option value="all">Tous les restaurants</option>
              {restos.map((r) => <option key={r}>{r}</option>)}
            </select>
            <button className="ghost" onClick={exportCSV} title="Exporter CSV">⬇ CSV</button>
          </div>
          {!filtered.length && <p className="muted" style={{ padding: '12px 0' }}>Aucun résultat.</p>}
          <div className="table-list">
            {filtered.map((order) => <OrderRow key={order.id} order={order} actions={actions} />)}
          </div>
        </>
      )}
    </Card>
  );
}

const ADMIN_ORDER_STATUSES = ['En attente de livreur', 'Livreur assigné', 'Nouvelle', 'Acceptée', 'En préparation', 'En pause', 'Prête', 'En livraison', 'Arrivé', 'Déposée', 'Livrée', 'Annulée'];
const ORDER_STATUS_STYLE = {
  'En attente de livreur': 'mini-status--closed', 'Livreur assigné': 'mini-status--soon',
  'Nouvelle': 'mini-status--soon', 'Acceptée': 'mini-status--open',
  'En préparation': 'mini-status--soon', 'Prête': 'mini-status--open',
  'En pause': 'mini-status--closed', 'En livraison': 'mini-status--open', 'Arrivé': 'mini-status--soon',
  'Déposée': 'mini-status--open', 'Livrée': 'mini-status--open',
  'Annulée': 'mini-status--closed',
};
function OrderRow({ order, actions }) {
  const [changing, setChanging] = useState(false);
  async function setStatus(status) {
    if (!status || status === order.status || changing) return;
    const reason = window.prompt(`Motif du changement ${order.status} → ${status} (visible dans le suivi admin) :`, '') ?? null;
    if (reason === null) return;
    setChanging(true);
    try {
      await actions.updateOrder(order.id, { status, reason, ...(status === 'Acceptée' ? { prepMinutes: 20 } : {}) });
      toast.success(`${order.code} → ${status}`);
    } catch (err) {
      toast.error(err.message || 'Impossible de modifier la commande.');
    } finally { setChanging(false); }
  }
  async function cancel() {
    const ok = await showConfirm(`Annuler ${order.code} ?`, 'Le client ne recevra pas sa commande.');
    if (!ok) return;
    try {
      await actions.updateOrder(order.id, { status: 'Annulée' });
      toast.warn(`${order.code} annulée.`);
    } catch (err) {
      toast.error(err.message || "Impossible d'annuler la commande.");
    }
  }
  async function retryRefund() {
    try {
      await api.retryOrderRefund(order.id);
      await actions.refreshOrders();
      toast.success(`Remboursement ${order.code} confirmé.`);
    } catch (err) {
      toast.error(err.message || 'Remboursement non confirmé.');
    }
  }
  async function retryTransfers() {
    try {
      const result = await api.retryOrderTransfers(order.id);
      await actions.refreshOrders();
      if (result.pending) toast.warn(result.error || 'Un bénéficiaire doit encore activer ses virements.');
      else toast.success(`Virements ${order.code} confirmés.`);
    } catch (err) {
      toast.error(err.message || 'Virements non confirmés.');
    }
  }
  return (
    <article className="table-row" style={{ gridTemplateColumns: '1fr auto auto auto' }}>
      <div>
        <strong>{order.isTest ? '🧪 ' : ''}{order.code}</strong>
        <small>{order.restaurantName} · {order.customerName} · {timeAgo(order.createdAt)}</small>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '3px' }}>
        <span className={`mini-status ${ORDER_STATUS_STYLE[order.status] || ''}`}>{order.status}</span>
        <span style={{ fontSize: '12px', color: 'var(--muted)' }}>{euro(order.total)}</span>
      </div>
      <select value={order.status} disabled={changing} onChange={(e) => setStatus(e.target.value)} aria-label={`Modifier le statut de ${order.code}`} style={{ minHeight: '36px', maxWidth: '190px' }}>
        {ADMIN_ORDER_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
      </select>
      {!['Livrée','Déposée','Annulée'].includes(order.status) && (
        <button className="ghost danger" style={{ minHeight: '34px', fontSize: '13px', padding: '0 10px' }} onClick={cancel}>✕</button>
      )}
      {order.refundPending && <button className="ghost danger" style={{ minHeight: '34px', fontSize: '12px' }} onClick={retryRefund}>Rembourser</button>}
      {order.transferPending && <button className="ghost" title={order.transferError || ''} style={{ minHeight: '34px', fontSize: '12px' }} onClick={retryTransfers}>Relancer virements</button>}
      <OrderDetails order={order} actions={actions} chatAs="admin" />
    </article>
  );
}

function ApplicationsAdmin({ state, actions }) {
  const btnSm = { minHeight: '34px', fontSize: '13px', padding: '0 12px' };
  const badge = (s) => `mini-status mini-status--${s === 'Acceptée' ? 'open' : s === 'Refusée' ? 'closed' : 'soon'}`;

  async function setResto(app, status) {
    try { await actions.updateRestaurantApplication(app.id, status); toast.success(status === 'Acceptée' ? 'Candidature acceptée.' : 'Candidature refusée.'); }
    catch (err) { toast.error(err.message || 'Action impossible.'); }
  }
  async function setCourier(app, status) {
    try { await actions.updateCourierApplication(app.id, status); toast.success(status === 'Acceptée' ? 'Candidature acceptée.' : 'Candidature refusée.'); }
    catch (err) { toast.error(err.message || 'Action impossible.'); }
  }
  const [driverForm, setDriverForm] = useState(null); // { appId, name, email, password }
  async function createDriverAccount() {
    if (!driverForm) return;
    if ((driverForm.password || '').length < 8) { toast.error('Mot de passe : 8 caractères minimum.'); return; }
    try {
      await actions.createDriver({ name: driverForm.name, email: driverForm.email, password: driverForm.password });
      toast.success(`Accès livreur créé pour ${driverForm.name}. Transmettez-lui ses identifiants.`);
      setDriverForm(null);
    } catch (err) {
      toast.error(err.status === 409 ? 'Un compte utilise déjà cet email.' : (err.message || 'Création impossible.'));
    }
  }

  function createRestaurantFrom(app) {
    try { sessionStorage.setItem('livrici-prefill-restaurant', JSON.stringify({ name: app.name, email: app.email, phone: app.phone, address: app.address || '' })); } catch {}
    actions.updateRestaurantApplication(app.id, 'Acceptée').catch(() => {});
    navigate('/admin/restaurants/new');
  }

  return (
    <div className="grid two-cols">
      <Card title={`Restaurants · ${state.restaurantApplications.length}`}>
        {!state.restaurantApplications.length ? <p className="muted">Aucune demande restaurant pour le moment.</p> : (
          <div className="table-list">
            {state.restaurantApplications.map((app) => (
              <article className="table-row" key={app.id} style={{ gridTemplateColumns: '1fr auto' }}>
                <div>
                  <strong>{app.name}</strong>
                  <small>{app.email || 'Email non renseigné'} · {app.phone || 'Téléphone non renseigné'}</small>
                  {(app.managerName || app.manager_name) && <small>👤 Responsable : {app.managerName || app.manager_name}</small>}
                  {app.address && <small>📍 {app.address}</small>}
                  <small style={{ fontWeight: 600 }}>{app.siret ? `🏷 SIRET : ${String(app.siret).replace(/(\d{3})(?=\d)/g, '$1 ')}` : '⚠️ SIRET non fourni (ancienne candidature)'}</small>
                  <small style={{ fontWeight: 600, color: (app.hygieneCertifiedAt || app.hygiene_certified_at) ? '#159a5b' : '#c0392b' }}>
                    {(app.hygieneCertifiedAt || app.hygiene_certified_at)
                      ? `🧼 Hygiène certifiée le ${dateShort(app.hygieneCertifiedAt || app.hygiene_certified_at)} (852/2004, DDPP, formation, allergènes)`
                      : '⚠️ Hygiène non certifiée (ancienne candidature)'}
                  </small>
                  {app.message && <small style={{ marginTop: '4px', fontStyle: 'italic' }}>« {app.message} »</small>}
                </div>
                <span className={badge(app.status)}>{app.status || 'Nouvelle'}</span>
                <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button className="primary" style={btnSm} onClick={() => createRestaurantFrom(app)}>Créer le restaurant</button>
                  {app.status !== 'Acceptée' && <button className="ghost" style={btnSm} onClick={() => setResto(app, 'Acceptée')}>✓ Accepter</button>}
                  {app.status !== 'Refusée' && <button className="ghost danger" style={btnSm} onClick={() => setResto(app, 'Refusée')}>✕ Refuser</button>}
                </div>
              </article>
            ))}
          </div>
        )}
      </Card>

      <Card title={`Livreurs · ${state.courierApplications.length}`}>
        {!state.courierApplications.length ? <p className="muted">Aucune candidature livreur pour le moment.</p> : (
          <div className="table-list">
            {state.courierApplications.map((app) => (
              <article className="table-row" key={app.id} style={{ gridTemplateColumns: '1fr auto' }}>
                <div>
                  <strong>{app.name}</strong>
                  <small>{app.email || 'Email non renseigné'} · {app.phone || 'Téléphone non renseigné'} · {app.vehicle || 'Véhicule non renseigné'}{app.city ? ` · 📍 ${app.city}` : ''}</small>
                  <small style={{ fontWeight: 600 }}>{app.siret ? `🏷 SIRET : ${String(app.siret).replace(/(\d{3})(?=\d)/g, '$1 ')}` : '⚠️ SIRET non fourni (ancienne candidature)'}</small>
                </div>
                <span className={badge(app.status)}>{app.status || 'Nouvelle'}</span>
                <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {app.status === 'Acceptée' && (
                    <button className="primary" style={btnSm} onClick={() => setDriverForm({ appId: app.id, name: app.name || '', email: app.email || '', password: '' })}>Créer l'accès livreur</button>
                  )}
                  {app.status !== 'Acceptée' && <button className="ghost" style={btnSm} onClick={() => setCourier(app, 'Acceptée')}>✓ Accepter</button>}
                  {app.status !== 'Refusée' && <button className="ghost danger" style={btnSm} onClick={() => setCourier(app, 'Refusée')}>✕ Refuser</button>}
                </div>
                {driverForm?.appId === app.id && (
                  <div style={{ gridColumn: '1 / -1', display: 'grid', gap: '8px', padding: '10px', background: 'var(--soft)', borderRadius: '10px' }}>
                    <input placeholder="Nom du livreur" value={driverForm.name} onChange={(e) => setDriverForm({ ...driverForm, name: e.target.value })} />
                    <input type="email" placeholder="Email de connexion" value={driverForm.email} onChange={(e) => setDriverForm({ ...driverForm, email: e.target.value })} />
                    <input type="password" autoComplete="new-password" placeholder="Mot de passe provisoire (8+ caractères)" value={driverForm.password} onChange={(e) => setDriverForm({ ...driverForm, password: e.target.value })} />
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button className="primary" style={btnSm} onClick={createDriverAccount}>Créer le compte</button>
                      <button className="ghost" style={btnSm} onClick={() => setDriverForm(null)}>Annuler</button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function UsersAdmin() {
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [activityFilter, setActivityFilter] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [resetInfo, setResetInfo] = useState(null); // { userId, name, tempPassword }

  async function load(showLoader = true) {
    if (showLoader) setLoading(true);
    try { setUsers(await api.adminUsers(query, '')); }
    catch { if (showLoader) toast.error('Chargement impossible.'); }
    finally { if (showLoader) setLoading(false); }
  }
  useEffect(() => { load(true); }, []); // eslint-disable-line
  usePolling(() => load(false), 30000);

  async function toggleBlock(u) {
    try {
      const r = await api.blockUser(u.id, !u.blocked);
      setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, blocked: r.blocked, driverOnline: r.blocked ? false : x.driverOnline } : x)));
      toast.success(r.blocked ? `${u.name} bloqué — toutes ses sessions sont coupées.` : `${u.name} débloqué.`);
    } catch (err) { toast.error(err.message || 'Action impossible.'); }
  }

  async function toggleSuperDriver(u) {
    try {
      const result = await api.setSuperDriver(u.id, !u.isSuperDriver);
      setUsers((prev) => prev.map((x) => x.id === u.id ? { ...x, isSuperDriver: result.isSuperDriver } : x));
      toast.success(result.isSuperDriver ? `${u.name} est maintenant super-livreur (+1,50 € par livraison).` : `${u.name} repasse livreur standard.`);
    } catch (err) { toast.error(err.message || 'Action impossible.'); }
  }

  async function forceOffline(u) {
    const ok = await showConfirm(`Mettre ${u.name} hors ligne ?`, 'Le livreur ne recevra plus de nouvelle course tant qu’il ne réactive pas lui-même sa disponibilité.');
    if (!ok) return;
    try {
      await api.forceDriverOffline(u.id);
      setUsers((prev) => prev.map((x) => x.id === u.id ? { ...x, driverOnline: false } : x));
      toast.success(`${u.name} est maintenant hors ligne.`);
    } catch (err) { toast.error(err.message || 'Action impossible.'); }
  }

  async function resetPassword(u) {
    const ok = await showConfirm(`Réinitialiser le mot de passe de ${u.name} ?`, 'Un mot de passe provisoire sera généré et affiché UNE SEULE FOIS — transmettez-le puis invitez-le à le changer dans « Mon compte ».');
    if (!ok) return;
    try {
      const r = await api.resetUserPassword(u.id);
      setResetInfo({ userId: u.id, name: u.name, tempPassword: r.tempPassword });
    } catch (err) { toast.error(err.message || 'Réinitialisation impossible.'); }
  }

  const counts = users.reduce((acc, user) => {
    acc[user.role] = (acc[user.role] || 0) + 1;
    if (user.blocked) acc.blocked += 1;
    if (user.driverOnline) acc.online += 1;
    const last = userActivityAt(user);
    if (last && Date.now() - new Date(last).getTime() <= 15 * 60 * 1000) acc.active15 += 1;
    if (last && Date.now() - new Date(last).getTime() <= 24 * 60 * 60 * 1000) acc.active24h += 1;
    return acc;
  }, { admin: 0, client: 0, restaurant: 0, driver: 0, blocked: 0, online: 0, active15: 0, active24h: 0 });

  const visibleUsers = users.filter((user) => {
    if (role && user.role !== role) return false;
    const last = userActivityAt(user);
    const age = last ? Date.now() - new Date(last).getTime() : Infinity;
    if (activityFilter === 'live' && age > 15 * 60 * 1000 && !(user.role === 'driver' && user.driverOnline)) return false;
    if (activityFilter === 'day' && age > 24 * 60 * 60 * 1000) return false;
    if (activityFilter === 'inactive7' && age <= 7 * 24 * 60 * 60 * 1000) return false;
    if (activityFilter === 'blocked' && !user.blocked) return false;
    return true;
  });

  const recent = users
    .filter((user) => userActivityAt(user))
    .sort((a, b) => new Date(userActivityAt(b)) - new Date(userActivityAt(a)))
    .slice(0, 10);

  return (
    <div className="admin-users-page">
      <section className="admin-users-hero">
        <div><p className="eyebrow">Utilisateurs & sécurité</p><h2>Qui utilise Livrici en ce moment ?</h2><p>Suivez les connexions et la dernière activité utile, sans enregistrer les pages consultées ni exposer les adresses IP.</p></div>
        <div className="admin-users-live"><span className="admin-live-pulse" /><strong>{counts.active15}</strong><small>actif{counts.active15 > 1 ? 's' : ''} sur 15 min</small></div>
      </section>

      <section className="admin-users-summary">
        <button className={!role ? 'is-active' : ''} onClick={() => setRole('')}><strong>{users.length}</strong><span>Comptes</span></button>
        <button className={role === 'restaurant' ? 'is-active' : ''} onClick={() => setRole('restaurant')}><strong>{counts.restaurant}</strong><span>Restaurateurs</span></button>
        <button className={role === 'driver' ? 'is-active' : ''} onClick={() => setRole('driver')}><strong>{counts.driver}</strong><span>Livreurs · {counts.online} en ligne</span></button>
        <button className={role === 'client' ? 'is-active' : ''} onClick={() => setRole('client')}><strong>{counts.client}</strong><span>Clients</span></button>
        <button className={activityFilter === 'day' ? 'is-active' : ''} onClick={() => setActivityFilter(activityFilter === 'day' ? '' : 'day')}><strong>{counts.active24h}</strong><span>Actifs sur 24 h</span></button>
      </section>

      <section className="panel admin-activity-board admin-activity-board--users">
        <header className="panel__header admin-activity-board__head"><div><p className="eyebrow">Temps réel</p><h2>Dernières activités</h2></div><small>Actualisation automatique toutes les 30 s</small></header>
        {recent.length ? <div className="admin-activity-list admin-activity-list--wide">
          {recent.map((user) => {
            const presence = activityPresence(user);
            return <div key={user.id} className="admin-activity-item is-static">
              <span className={`admin-user-avatar role-${user.role}`}>{String(user.name || '?').trim().charAt(0).toUpperCase()}</span>
              <div><strong>{user.name}</strong><small>{ADMIN_ROLE_LABEL[user.role] || user.role}{user.restaurantName ? ` · ${user.restaurantName}` : ''}</small></div>
              <span className={`admin-presence is-${presence.key}`}><i />{presence.label}</span>
              <small className="admin-activity-time">{timeAgo(userActivityAt(user))}</small>
            </div>;
          })}
        </div> : <div className="admin-activity-empty"><Icon name="clock" size={22} /><span>Aucune activité enregistrée pour le moment.</span></div>}
        <p className="admin-privacy-note"><Icon name="shield" size={16} /> Donnée minimale : Livrici conserve ici un horodatage de connexion et de dernière activité authentifiée. Aucun historique détaillé de navigation n’est affiché.</p>
      </section>

      <Card title="Gestion des comptes">
        <div className="admin-users-toolbar admin-users-toolbar--activity">
          <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load(true)} placeholder="Nom, email ou restaurant…" />
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">Tous les rôles</option><option value="client">Clients</option><option value="restaurant">Restaurateurs</option><option value="driver">Livreurs</option><option value="admin">Administrateurs</option>
          </select>
          <select value={activityFilter} onChange={(e) => setActivityFilter(e.target.value)}>
            <option value="">Toute activité</option><option value="live">Actifs maintenant / 15 min</option><option value="day">Actifs sur 24 h</option><option value="inactive7">Inactifs depuis 7 jours</option><option value="blocked">Comptes bloqués</option>
          </select>
          <button className="primary" onClick={() => load(true)}>Rechercher</button>
        </div>

        {counts.blocked > 0 && <div className="admin-users-warning"><Icon name="alert" size={18} /><span>{counts.blocked} compte{counts.blocked > 1 ? 's' : ''} bloqué{counts.blocked > 1 ? 's' : ''} dans cette recherche.</span></div>}

        {loading ? <p className="muted">Chargement…</p> : visibleUsers.length ? (
          <div className="admin-user-grid">
            {visibleUsers.map((u) => {
              const activityLabel = u.role === 'driver' ? 'Gains versés estimés' : u.role === 'restaurant' ? 'Net restaurant estimé' : u.role === 'client' ? 'Total commandé' : '';
              const presence = activityPresence(u);
              return (
                <article key={u.id} className={`admin-user-card${u.blocked ? ' is-blocked' : ''}`}>
                  <header>
                    <span className={`admin-user-avatar role-${u.role}`}>{String(u.name || '?').trim().charAt(0).toUpperCase()}</span>
                    <div>
                      <div className="admin-user-card__title"><strong>{u.name}</strong>{u.blocked && <span className="mini-status mini-status--closed">Bloqué</span>}</div>
                      <small>{u.email}</small>
                      <small>{ADMIN_ROLE_LABEL[u.role] || u.role}{u.restaurantName ? ` · ${u.restaurantName}` : ''} · inscrit le {dateShort(u.createdAt)}</small>
                    </div>
                  </header>

                  <div className="admin-user-activity-strip">
                    <span className={`admin-presence is-${presence.key}`}><i />{presence.label}</span>
                    <div><small>Dernière activité</small><strong>{u.lastActivityAt ? timeAgo(u.lastActivityAt) : 'Aucune depuis la mise à jour'}</strong></div>
                    <div><small>Dernière connexion</small><strong>{u.lastLoginAt ? dateShort(u.lastLoginAt) : 'Non enregistrée'}</strong></div>
                  </div>

                  {u.role !== 'admin' && (
                    <div className="admin-user-metrics">
                      <span><strong>{u.activeOrders || 0}</strong><small>En cours</small></span>
                      <span><strong>{u.completedOrders || 0}</strong><small>Terminées</small></span>
                      <span><strong>{euro(u.businessTotal || 0)}</strong><small>{activityLabel}</small></span>
                    </div>
                  )}

                  {['restaurant', 'driver'].includes(u.role) && (
                    <div className="admin-user-statuses">
                      <span className={`mini-status ${u.payoutsEnabled ? 'mini-status--open' : 'mini-status--closed'}`}>{u.payoutsEnabled ? 'Virements actifs' : u.hasStripeAccount ? 'Virements en vérification' : 'Virements à activer'}</span>
                      {u.role === 'driver' && <span className={`mini-status ${u.driverOnline ? 'mini-status--open' : ''}`}>{u.driverOnline ? '● En ligne' : '○ Hors ligne'}</span>}
                      {u.role === 'driver' && u.isSuperDriver && <span className="mini-status mini-status--open">⭐ Super-livreur</span>}
                    </div>
                  )}

                  {u.role === 'driver' && u.driverLastSeenAt && <small className="admin-user-last-seen">Dernier signal de disponibilité : {timeAgo(u.driverLastSeenAt)}</small>}

                  {resetInfo?.userId === u.id && (
                    <div className="admin-temp-password"><span>Mot de passe provisoire</span><code>{resetInfo.tempPassword}</code><button className="ghost" onClick={() => navigator.clipboard?.writeText(resetInfo.tempPassword).then(() => toast.success('Mot de passe copié.')).catch(() => {})}>Copier</button></div>
                  )}

                  {u.role !== 'admin' && (
                    <footer>
                      {u.role === 'driver' && u.driverOnline && <button className="ghost" onClick={() => forceOffline(u)}>Mettre hors ligne</button>}
                      {u.role === 'driver' && <button className={u.isSuperDriver ? 'ghost danger' : 'ghost'} onClick={() => toggleSuperDriver(u)}>{u.isSuperDriver ? 'Retirer le bonus' : '⭐ Super-livreur'}</button>}
                      <button className="ghost" onClick={() => resetPassword(u)}>Réinitialiser le mot de passe</button>
                      <button className={u.blocked ? 'primary' : 'ghost danger'} onClick={() => toggleBlock(u)}>{u.blocked ? 'Débloquer' : 'Bloquer'}</button>
                    </footer>
                  )}
                </article>
              );
            })}
          </div>
        ) : <EmptyState title="Aucun utilisateur trouvé" text="Modifiez la recherche ou les filtres d’activité." />}
      </Card>
    </div>
  );
}

function ComplianceAdmin() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try { setReport(await api.releaseReadiness()); }
    catch (err) { toast.error(err.message || 'Contrôle de conformité impossible.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []); // eslint-disable-line

  const manual = [
    ['Mentions légales', 'Identité complète, forme, capital, RCS/RNE, TVA, siège, téléphone, directeur de publication et hébergeur.', '/mentions-legales'],
    ['CGV / consommation', 'Prix TTC, frais avant paiement, confirmation durable, annulation, remboursement et droit de rétractation lorsqu’il s’applique.', '/cgu'],
    ['RGPD & activité admin', 'Registre des traitements, durées de conservation, droits des personnes et traçabilité limitée aux horodatages nécessaires.', '/confidentialite'],
    ['GPS livreurs', 'Localisation uniquement quand elle est utile à la course, information claire, minimisation et suppression des positions devenues inutiles.', '/confidentialite'],
    ['AIPD / PIA géolocalisation', 'Vérifier formellement si le suivi GPS des livreurs présente un risque élevé nécessitant une analyse d’impact et conserver la conclusion.', '/confidentialite'],
    ['Plateforme & classement', 'Critères de classement/référencement et caractère payant ou non clairement expliqués aux utilisateurs.', '/mentions-legales'],
    ['Restaurants & alimentaire', 'SIRET vérifié, informations précontractuelles, allergènes et informations obligatoires des denrées à distance.', '/cgu'],
    ['Médiation', 'Médiateur de la consommation désigné, coordonnées et site visibles sur le site et dans les conditions.', '/mentions-legales'],
    ['Fiscalité plateforme', 'Vérifier le champ DPI/DAC7 et les obligations déclaratives annuelles avec l’expert-comptable.', null],
    ['DSA / marketplace', 'Documenter si Livrici bénéficie de l’exemption micro/petite entreprise et, sinon, compléter la traçabilité des professionnels.', null],
    ['Facturation électronique', 'Préparer la réception des factures électroniques à compter du 1er septembre 2026 et le calendrier d’émission applicable.', null],
  ];
  const blockers = report?.checks?.filter((item) => !item.ok && item.level === 'blocker') || [];
  const warnings = report?.checks?.filter((item) => !item.ok && item.level === 'warning') || [];
  const catalogIssueCount = report ? [
    report.totals?.emptyCategories,
    report.totals?.missingDescriptions,
    report.totals?.missingImages,
    report.totals?.allergensToReview,
  ].reduce((sum, value) => sum + Number(value || 0), 0) : 0;
  const releaseIssueCount = blockers.length + (report && !report.catalogReady ? 1 : 0);

  return (
    <div className="admin-compliance-page">
      <section className={`admin-compliance-hero ${report?.ready ? 'is-ready' : ''}`}>
        <div><p className="eyebrow">France · UE</p><h2>Centre de conformité Livrici</h2><p>Un tableau de contrôle avant d’activer la sortie officielle. Les points juridiques manuels restent à valider avec vos documents réels.</p></div>
        <div className="admin-compliance-score"><strong>{report?.ready ? 'OK' : releaseIssueCount}</strong><small>{report?.ready ? 'configuration + catalogue prêts' : `${releaseIssueCount} point${releaseIssueCount > 1 ? 's' : ''} bloquant${releaseIssueCount > 1 ? 's' : ''}`}</small></div>
      </section>

      <div className="admin-compliance-kpis">
        <span><strong>{report?.checks?.filter((x) => x.ok).length || 0}</strong><small>Contrôles validés</small></span>
        <span><strong>{blockers.length}</strong><small>Blocages</small></span>
        <span><strong>{warnings.length}</strong><small>Avertissements</small></span>
        <span><strong>{catalogIssueCount}</strong><small>Points catalogue</small></span>
      </div>

      <Card title="Contrôles automatiques avant publication">
        <div className="admin-compliance-head"><p>Ces contrôles utilisent la configuration et le catalogue. Ils ne remplacent pas la validation juridique de vos contrats.</p><button className="ghost" onClick={load} disabled={loading}>{loading ? 'Vérification…' : 'Actualiser'}</button></div>
        {report && !report.catalogReady && <div className="admin-compliance-check is-blocker admin-compliance-catalog-alert"><span><Icon name="alert" size={18} /></span><div><strong>Catalogue non prêt pour la sortie officielle</strong><small>{report.totals?.emptyCategories || 0} catégorie(s) vide(s) · {report.totals?.missingDescriptions || 0} description(s) manquante(s) · {report.totals?.missingImages || 0} image(s) manquante(s) · {report.totals?.allergensToReview || 0} produit(s) dont les allergènes restent à valider.</small></div></div>}
        {report?.checks?.length ? <div className="admin-compliance-checks">{report.checks.map((item) => <div key={item.key} className={`admin-compliance-check ${item.ok ? 'is-ok' : item.level === 'warning' ? 'is-warning' : 'is-blocker'}`}><span><Icon name={item.ok ? 'check' : 'alert'} size={18} /></span><div><strong>{item.ok ? 'Validé' : item.level === 'warning' ? 'À vérifier' : 'Bloquant'}</strong><small>{item.message}</small></div></div>)}</div> : !loading && <p className="muted">Rapport indisponible.</p>}
      </Card>

      <Card title="Checklist juridique et réglementaire">
        <div className="admin-legal-grid">{manual.map(([title, text, path]) => <article key={title}><span><Icon name="shield" size={19} /></span><div><strong>{title}</strong><p>{text}</p>{path && <button className="link-button" onClick={() => navigate(path)}>Voir la page publique →</button>}</div></article>)}</div>
        <div className="admin-legal-caution"><Icon name="alert" size={19} /><p>Le logiciel peut empêcher les oublis les plus importants, mais il ne peut pas certifier à lui seul la conformité juridique de l’entreprise. Avant la mise en production, validez notamment les CGV/contrats partenaires, DAC7, DSA, assurances, fiscalité et statut des livreurs avec les professionnels compétents.</p></div>
      </Card>
    </div>
  );
}

function ReportsAdmin({ state, actions }) {
  const [reports, setReports] = useState(null);
  async function load() { try { setReports(await api.getReports()); } catch { setReports([]); } }
  useEffect(() => { load(); }, []);

  async function setStatus(r, status) {
    try { await api.resolveReport(r.id, status); load(); }
    catch (err) { toast.error(err.message || 'Action impossible.'); }
  }
  async function removeReview(review) {
    const ok = await showConfirm('Supprimer cet avis ?', `« ${review.text || 'sans commentaire'} » — ${review.customerName}`);
    if (!ok) return;
    try { await actions.deleteReview(review.id); toast.success('Avis supprimé.'); }
    catch (err) { toast.error(err.message || 'Suppression impossible.'); }
  }

  return (
    <div style={{ display: 'grid', gap: '16px' }}>
      <Card title="Signalements">
        {reports === null ? <p className="muted">Chargement…</p> : reports.length ? reports.map((r) => (
          <div key={r.id} style={{ padding: '12px 0', borderBottom: '1px solid var(--line)' }}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <strong>{r.category}</strong>
              {r.orderCode && <span className="mini-status">{r.orderCode}</span>}
              <span className={`mini-status ${r.status === 'Nouveau' ? 'mini-status--closed' : 'mini-status--open'}`}>{r.status}</span>
              <small className="muted" style={{ marginLeft: 'auto' }}>{r.userName} ({r.role}) · {dateShort(r.createdAt)}</small>
            </div>
            <p style={{ margin: '6px 0' }}>{r.message}</p>
            <button className="ghost" style={{ minHeight: '32px', fontSize: '13px' }}
              onClick={() => setStatus(r, r.status === 'Nouveau' ? 'Résolu' : 'Nouveau')}>
              {r.status === 'Nouveau' ? '✓ Marquer résolu' : '↩ Rouvrir'}
            </button>
          </div>
        )) : <EmptyState title="Aucun signalement" text="Les problèmes signalés par les clients apparaîtront ici." />}
      </Card>
      <Card title="Modération des avis">
        {(state.reviews || []).length ? [...state.reviews].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 50).map((rv) => (
          <div key={rv.id} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
            <div style={{ flex: 1 }}>
              <strong>{'★'.repeat(rv.rating)}{'☆'.repeat(5 - rv.rating)}</strong> · {rv.restaurantName}
              {rv.courierRating ? <small> · Livreur ⭐{rv.courierRating}</small> : null}
              <br /><small className="muted">{rv.customerName} · {dateShort(rv.createdAt)}</small>
              {rv.text && <p style={{ margin: '4px 0 0' }}>{rv.text}</p>}
            </div>
            <button className="ghost danger" style={{ minHeight: '32px', fontSize: '13px' }} onClick={() => removeReview(rv)}>Supprimer</button>
          </div>
        )) : <EmptyState title="Aucun avis" />}
      </Card>
    </div>
  );
}

function SettingsAdmin({ state, actions, session }) {
  const [settings, setSettings] = useState(state.settings);
  const [saved, setSaved] = useState(false);
  const [heroUploadBusy, setHeroUploadBusy] = useState('');
  const [heroMsg, setHeroMsg] = useState('');
  const [emailTo, setEmailTo] = useState(session?.email || '');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailDiagnostic, setEmailDiagnostic] = useState(null);
  const [releaseReport, setReleaseReport] = useState(null);
  const [releaseBusy, setReleaseBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setReleaseBusy(true);
    api.releaseReadiness()
      .then((report) => { if (active) setReleaseReport(report); })
      .catch(() => { if (active) setReleaseReport(null); })
      .finally(() => { if (active) setReleaseBusy(false); });
    return () => { active = false; };
  }, []);

  async function refreshReleaseReport() {
    setReleaseBusy(true);
    try {
      const report = await api.releaseReadiness();
      setReleaseReport(report);
      if (report.ready) toast.success('Contrôle de sortie officielle réussi.');
      else toast.error('Des éléments restent à corriger avant la sortie officielle.');
    } catch (err) {
      toast.error(err.message || 'Contrôle impossible.');
    } finally {
      setReleaseBusy(false);
    }
  }

  async function save() {
    try {
      await actions.updateSettings(settings);
      setSaved(true);
      toast.success('Paramètres enregistrés.');
      window.setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      toast.error(err.message || "Échec de l'enregistrement.");
    }
  }

  async function uploadHeroMedia(file, variant = 'desktop') {
    if (!file) return;
    const isImg = file.type.startsWith('image/');
    const isVid = file.type.startsWith('video/');
    if (!isImg && !isVid) {
      setHeroMsg('Fichier non reconnu. Utilisez une image (JPEG, PNG, WebP) ou une vidéo (MP4, WebM).');
      return;
    }
    if (isVid && file.size > 30 * 1024 * 1024) {
      setHeroMsg("Vidéo trop lourde (max 30 Mo). Compressez-la avant de l'uploader.");
      return;
    }
    setHeroUploadBusy(variant);
    setHeroMsg('');
    try {
      // Upload SERVEUR → URL publique partagée par tous les visiteurs.
      const formData = new FormData();
      formData.append('file', file);
      const media = await api.uploadMedia(formData);
      if (!media?.url) throw new Error(media?.error || "Impossible d'envoyer le média.");
      const mobile = variant === 'mobile';
      setSettings((prev) => ({
        ...prev,
        [mobile ? 'heroMobileMediaId' : 'heroMediaId']: '',
        [mobile ? 'heroMobileMediaType' : 'heroMediaType']: media.type,
        [mobile ? 'heroMobileMediaUrl' : 'heroMediaUrl']: media.url,
      }));
      setHeroMsg(`✓ Version ${mobile ? 'téléphone/tablette' : 'PC'} : ${isVid ? 'vidéo' : 'image'} prête (${(media.size / 1024 / 1024).toFixed(1)} Mo) — sauvegardez pour appliquer.`);
    } catch (err) {
      setHeroMsg(err.message || "Impossible d'ajouter le média.");
    } finally {
      setHeroUploadBusy('');
    }
  }

  function removeHeroMedia(variant = 'desktop') {
    const mobile = variant === 'mobile';
    setSettings((prev) => ({
      ...prev,
      [mobile ? 'heroMobileMediaId' : 'heroMediaId']: '',
      [mobile ? 'heroMobileMediaType' : 'heroMediaType']: '',
      [mobile ? 'heroMobileMediaUrl' : 'heroMediaUrl']: '',
    }));
    setHeroMsg(`Version ${mobile ? 'téléphone/tablette' : 'PC'} supprimée. Sauvegardez pour appliquer.`);
  }

  async function checkEmailConfiguration() {
    setEmailBusy(true);
    try {
      const diagnostic = await api.getEmailStatus();
      setEmailDiagnostic(diagnostic);
      if (diagnostic.ok) toast.success('Connexion SMTP opérationnelle.');
      else toast.error(diagnostic.message || 'SMTP non configuré.');
    } catch (err) {
      setEmailDiagnostic({ ok: false, message: err.message || 'Vérification impossible.' });
      toast.error(err.message || 'Vérification SMTP impossible.');
    } finally {
      setEmailBusy(false);
    }
  }

  async function sendEmailTest() {
    if (!emailTo.trim()) return toast.error('Indiquez une adresse e-mail de test.');
    setEmailBusy(true);
    try {
      const result = await api.sendTestEmail(emailTo.trim());
      setEmailDiagnostic({ ok: true, configured: true, message: result.message });
      toast.success(result.message || 'E-mail de test envoyé.');
    } catch (err) {
      setEmailDiagnostic({ ok: false, message: err.message || "Échec de l'envoi." });
      toast.error(err.message || "Échec de l'envoi de test.");
    } finally {
      setEmailBusy(false);
    }
  }

  return (
    <>
      <Card title="Contrôle sortie officielle">
        <div className={`release-readiness ${releaseReport?.ready ? 'is-ready' : 'is-blocked'}`}>
          <div className="release-readiness__head">
            <div>
              <span className="eyebrow">Sécurité de publication</span>
              <h3>{releaseReport?.ready ? 'Prêt pour l’ouverture' : 'Ouverture encore bloquée'}</h3>
              <p>Ce contrôle ne révèle aucun secret. Il vérifie la configuration Railway et les informations obligatoires des menus.</p>
            </div>
            <button type="button" className="ghost" onClick={refreshReleaseReport} disabled={releaseBusy}>
              {releaseBusy ? 'Vérification…' : 'Actualiser'}
            </button>
          </div>
          {releaseReport && (
            <>
              <div className="release-readiness__metrics">
                <span><b>{releaseReport.totals.restaurants}</b> restaurants</span>
                <span><b>{releaseReport.totals.products}</b> produits</span>
                <span className={releaseReport.totals.emptyCategories ? 'has-error' : ''}><b>{releaseReport.totals.emptyCategories}</b> catégories vides</span>
                <span className={releaseReport.totals.missingDescriptions ? 'has-error' : ''}><b>{releaseReport.totals.missingDescriptions}</b> descriptions manquantes</span>
                <span className={releaseReport.totals.missingImages ? 'has-error' : ''}><b>{releaseReport.totals.missingImages}</b> images manquantes</span>
                <span className={releaseReport.totals.allergensToReview ? 'has-error' : ''}><b>{releaseReport.totals.allergensToReview}</b> allergènes à vérifier</span>
              </div>
              <div className="release-readiness__checks">
                {releaseReport.checks.filter((check) => !check.ok).map((check) => (
                  <p key={check.key} className={check.level === 'warning' ? 'is-warning' : 'is-error'}>
                    <strong>{check.level === 'warning' ? 'À vérifier' : 'Bloquant'} :</strong> {check.message}
                  </p>
                ))}
                {releaseReport.checks.every((check) => check.ok) && <p className="is-ok">✓ Configuration Railway complète.</p>}
              </div>
            </>
          )}
        </div>
      </Card>

      <Card title="Paramètres plateforme">
        <div className="form-grid two">
          <Field label="Ville"><input value={settings.city} onChange={(e) => setSettings({ ...settings, city: e.target.value })} /></Field>
          <Field label="Adresse par défaut"><input value={settings.defaultAddress} onChange={(e) => setSettings({ ...settings, defaultAddress: e.target.value })} /></Field>
          <Field label="Frais de livraison par défaut (€)"><input type="number" step="0.5" min="0" value={settings.deliveryFee} onChange={(e) => setSettings({ ...settings, deliveryFee: Number(e.target.value) })} /></Field>
        </div>
        <div className={`maintenance-admin-settings${settings.maintenanceMode ? ' is-active' : ''}`}>
          <div className="maintenance-admin-settings__head">
            <div>
              <span className="eyebrow">Communication d'urgence</span>
              <h3>Écran de maintenance</h3>
              <p>Affiche un message plein écran à tous les visiteurs du site et de l’application. Seule la bulle administrateur permet de se connecter.</p>
            </div>
            <label className="maintenance-toggle">
              <input
                type="checkbox"
                checked={Boolean(settings.maintenanceMode)}
                onChange={(event) => setSettings({ ...settings, maintenanceMode: event.target.checked })}
              />
              <span aria-hidden="true" />
              <b>{settings.maintenanceMode ? 'ON' : 'OFF'}</b>
            </label>
          </div>
          {settings.maintenanceMode && (
            <div className="form-grid" style={{ marginTop: '16px' }}>
              <Field label="Titre affiché">
                <input
                  value={settings.maintenanceTitle || ''}
                  onChange={(event) => setSettings({ ...settings, maintenanceTitle: event.target.value })}
                  maxLength={160}
                />
              </Field>
              <Field label="Message affiché">
                <textarea
                  value={settings.maintenanceMessage || ''}
                  onChange={(event) => setSettings({ ...settings, maintenanceMessage: event.target.value })}
                  rows={4}
                  maxLength={1000}
                />
              </Field>
              <p className="maintenance-admin-warning">⚠ Après avoir enregistré, les clients seront immédiatement bloqués sur l’écran de maintenance. Ton compte administrateur restera accessible.</p>
            </div>
          )}
        </div>
        <div className="admin-options-box" style={{ marginTop: '1rem' }}>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={settings.platformOpen !== false}
              onChange={(e) => setSettings({ ...settings, platformOpen: e.target.checked })}
            />
            Plateforme ouverte aux commandes
          </label>
          {settings.platformOpen === false && <p className="muted" style={{ marginTop: '6px' }}>La plateforme est fermée. Les clients ne peuvent pas passer commande.</p>}
          <div className="form-grid two" style={{ marginTop: '14px' }}>
            
            <Field label="Frais de service client (€)" hint="ajoutés à chaque commande — 0 = aucun frais">
              <input type="number" step="0.1" min="0" max="10" value={settings.serviceFee ?? 0}
                onChange={(e) => setSettings({ ...settings, serviceFee: Number(e.target.value) })} />
            </Field>
          </div>
          <Field label="Zone de livraison (villes, séparées par des virgules)" hint="l'adresse de livraison doit mentionner l'une de ces villes — vide = aucune restriction">
            <input value={(settings.deliveryCities || []).join(', ')}
              onChange={(e) => setSettings({ ...settings, deliveryCities: e.target.value.split(',').map((c) => c.trim()).filter(Boolean) })}
              placeholder="Vannes, Séné, Saint-Avé" />
          </Field>
        </div>
        <div className="button-row" style={{ marginTop: '1.5rem' }}>
          <button className="primary" onClick={save}>Enregistrer</button>
          {saved && <span className="mini-status mini-status--open">Paramètres enregistrés ✓</span>}
        </div>
      </Card>

      <Card title="E-mails automatiques">
        <p className="muted" style={{ marginTop: '-8px', marginBottom: '16px', fontSize: '14px' }}>
          Vérifiez la connexion SMTP de Railway puis envoyez un vrai message de test. Aucune clé ni aucun mot de passe n’est affiché ici.
        </p>
        <div className="form-grid two" style={{ alignItems: 'end' }}>
          <Field label="Adresse qui recevra le test">
            <input type="email" value={emailTo} onChange={(event) => setEmailTo(event.target.value)} placeholder="admin@livrici.com" />
          </Field>
          <div className="button-row" style={{ marginBottom: '2px' }}>
            <button className="ghost" type="button" disabled={emailBusy} onClick={checkEmailConfiguration}>
              {emailBusy ? 'Vérification…' : 'Vérifier SMTP'}
            </button>
            <button className="primary" type="button" disabled={emailBusy || !emailTo.trim()} onClick={sendEmailTest}>
              Envoyer un test
            </button>
          </div>
        </div>
        {emailDiagnostic && (
          <div className="admin-options-box" style={{ marginTop: '14px' }}>
            <span className={`mini-status ${emailDiagnostic.ok ? 'mini-status--open' : 'mini-status--closed'}`}>
              {emailDiagnostic.ok ? '✓ Opérationnel' : 'Configuration à corriger'}
            </span>
            <p style={{ margin: '8px 0 0' }}>{emailDiagnostic.message}</p>
            {Array.isArray(emailDiagnostic.errors) && emailDiagnostic.errors.map((error) => (
              <p className="muted" style={{ margin: '4px 0 0', fontSize: '13px' }} key={error}>• {error}</p>
            ))}
          </div>
        )}
      </Card>

      <Card title="Fond de la page d'accueil">
        <p className="muted" style={{ marginTop: '-8px', marginBottom: '16px', fontSize: '14px' }}>
          Ajoutez une création horizontale pour le PC et une création verticale pour les téléphones/tablettes.
          La version mobile est facultative : si elle est vide, la version PC est utilisée. Les vidéos sont lues sans son et en boucle.
        </p>
        <div className="media-admin-grid media-admin-grid--variants">
          {[
            { variant: 'desktop', title: 'Version PC', help: 'Format conseillé : 1920 × 900 px.' },
            { variant: 'mobile', title: 'Version téléphone/tablette', help: 'Format conseillé : 900 × 1400 px.' },
          ].map(({ variant, title, help }) => {
            const mobile = variant === 'mobile';
            const hasMedia = mobile
              ? settings.heroMobileMediaId || settings.heroMobileMediaUrl
              : settings.heroMediaId || settings.heroMediaUrl;
            const mediaType = mobile ? settings.heroMobileMediaType : settings.heroMediaType;
            const video = isVideoMedia(mediaType || '');
            return (
              <div className="media-admin-card" key={variant}>
                <strong>{title}</strong>
                <p className="media-help">{help} Image JPEG/PNG/WebP ou vidéo MP4/WebM, maximum 30 Mo.</p>
                <HeroMediaPreview settings={settings} variant={variant} />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                  onChange={(event) => uploadHeroMedia(event.target.files?.[0], variant)}
                  disabled={Boolean(heroUploadBusy)}
                />
                {hasMedia ? (
                  <div className="button-row">
                    <span className={`mini-status ${video ? 'mini-status--later' : 'mini-status--open'}`}>
                      {video ? '🎬 Vidéo' : '🖼 Image'} en place
                    </span>
                    <button type="button" className="ghost danger" onClick={() => removeHeroMedia(variant)}>Supprimer</button>
                  </div>
                ) : <p className="media-help">Aucun média pour cette version.</p>}
              </div>
            );
          })}
        </div>
        {heroMsg && <p className="media-admin-message" style={{ marginTop: '14px' }}>{heroMsg}</p>}
        <div className="button-row" style={{ marginTop: '16px' }}>
          <button className="primary" onClick={save} disabled={Boolean(heroUploadBusy)}>
            {heroUploadBusy ? 'Upload en cours…' : 'Enregistrer les deux versions'}
          </button>
        </div>
      </Card>
    </>
  );
}

function HeroMediaPreview({ settings, variant = 'desktop' }) {
  const mobile = variant === 'mobile';
  const src = useMediaSource(
    mobile ? settings.heroMobileMediaId || '' : settings.heroMediaId || '',
    mobile ? settings.heroMobileMediaUrl || '' : settings.heroMediaUrl || ''
  );
  const isVideo = isVideoMedia(mobile ? settings.heroMobileMediaType || '' : settings.heroMediaType || '');

  return (
    <div style={{
      width: '100%', aspectRatio: mobile ? '3 / 4' : '16 / 9', maxHeight: mobile ? '300px' : '220px',
      borderRadius: 'var(--r-lg)',
      border: '1px solid var(--line)',
      background: 'var(--soft)',
      overflow: 'hidden',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: 'var(--muted)',
      fontSize: '13px',
      fontWeight: 600,
      position: 'relative',
    }}>
      {src && isVideo && (
        <video src={src} autoPlay muted loop playsInline style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      )}
      {src && !isVideo && (
        <img loading="lazy" decoding="async" src={src} alt="Aperçu fond accueil" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      )}
      {!src && (
        <div style={{ textAlign: 'center', padding: '8px' }}>
          <div style={{ fontSize: '28px', marginBottom: '6px' }}>🏠</div>
          Aperçu {mobile ? 'mobile' : 'PC'}
        </div>
      )}
    </div>
  );
}

function PromoCodesAdmin({ state, actions }) {
  const [form, setForm] = useState({ code: '', type: 'percent', value: 10, maxUses: 0, expiresAt: '', restaurantId: '', oncePerClient: false });
  const [showForm, setShowForm] = useState(false);

  function create() {
    if (!form.code.trim()) return;
    actions.addPromoCode({
      id: uid('promo'),
      code: form.code.toUpperCase().trim(),
      type: form.type,
      value: Number(form.value),
      maxUses: Number(form.maxUses) || 0,
      usedCount: 0,
      expiresAt: form.expiresAt || null,
      restaurantId: form.restaurantId || null,
      oncePerClient: form.oncePerClient,
      active: true,
      createdAt: new Date().toISOString(),
    });
    setForm({ code: '', type: 'percent', value: 10, maxUses: 0, expiresAt: '', restaurantId: '', oncePerClient: false });
    setShowForm(false);
    toast.success('Code promo créé.');
  }

  const codes = state.promoCodes || [];
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '14px' }}>
        <button className="primary" onClick={() => setShowForm(!showForm)}>+ Nouveau code</button>
      </div>
      {showForm && (
        <section className="panel" style={{ marginBottom: '16px' }}>
          <header className="panel__header"><h2>Créer un code promo</h2></header>
          <div className="form-grid two">
            <Field label="Code (ex: BIENVENUE10)">
              <input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="CODE10" />
            </Field>
            <Field label="Type">
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option value="percent">Pourcentage (%)</option>
                <option value="fixed">Montant fixe (€)</option>
              </select>
            </Field>
            <Field label="Limite par client">
              <label style={{ display: 'flex', gap: '8px', alignItems: 'center', minHeight: '42px', fontSize: '14px', cursor: 'pointer' }}>
                <input type="checkbox" checked={form.oncePerClient} onChange={(e) => setForm({ ...form, oncePerClient: e.target.checked })} />
                Une seule utilisation par client connecté
              </label>
            </Field>
            <Field label="Restaurant" hint="laisser « Tous » pour un code valable partout">
              <select value={form.restaurantId} onChange={(e) => setForm({ ...form, restaurantId: e.target.value })}>
                <option value="">Tous les restaurants</option>
                {(state.restaurants || []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </Field>
            <Field label={form.type === 'percent' ? 'Réduction (%)' : 'Réduction (€)'}>
              <input type="number" min="1" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
            </Field>
            <Field label="Utilisations max (0 = illimité)">
              <input type="number" min="0" value={form.maxUses} onChange={(e) => setForm({ ...form, maxUses: e.target.value })} />
            </Field>
            <Field label="Date d'expiration (optionnel)">
              <input type="date" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} />
            </Field>
          </div>
          <div className="button-row">
            <button className="primary" onClick={create}>Créer le code</button>
            <button className="ghost" onClick={() => setShowForm(false)}>Annuler</button>
          </div>
        </section>
      )}
      <section className="panel">
        <header className="panel__header"><h2>Codes actifs</h2></header>
        {!codes.length ? (
          <p className="muted">Aucun code promo créé pour le moment.</p>
        ) : (
          <div className="table-list">
            {codes.map((code) => (
              <article className="table-row" key={code.id}>
                <div>
                  <strong style={{ fontFamily: 'monospace', fontSize: '15px' }}>{code.code}</strong>
                  <small>
                    {code.type === 'percent' ? `-${code.value}%` : `-${euro(code.value)}`}
                    {code.maxUses > 0 ? ` · ${code.usedCount}/${code.maxUses} utilisations` : ` · ${code.usedCount} utilisations`}
                    {code.expiresAt ? ` · expire le ${dateShort(code.expiresAt + 'T23:59:59')}` : ''}
                    {code.restaurantName ? ` · 🏠 ${code.restaurantName}` : ' · 🌐 Tous les restaurants'}{code.oncePerClient ? ' · 👤 1×/client' : ''}
                  </small>
                </div>
                <span className={`mini-status ${code.active ? 'mini-status--open' : 'mini-status--closed'}`}>
                  {code.active ? 'Actif' : 'Inactif'}
                </span>
                <button className="ghost danger" onClick={() => actions.deletePromoCode(code.id)}>Supprimer</button>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
