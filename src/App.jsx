import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import Header from './components/Header.jsx';
import { ToastRoot, toast } from './components/Toast.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import MaintenanceScreen from './components/MaintenanceScreen.jsx';
import { getRoute, isRestaurantRoute, navigate, routeParts } from './services/router.js';
import { api } from './services/api.js';
import { refreshRealtimeConnection } from './hooks/useRealtime.js';

const HomePage = lazy(() => import('./pages/HomePage.jsx'));
const TrackOrderPage = lazy(() => import('./pages/TrackOrderPage.jsx'));
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const StaticPage = lazy(() => import('./pages/StaticPage.jsx'));
const AdminPage = lazy(() => import('./pages/AdminPage.jsx'));
const RestaurantPublicPage = lazy(() => import('./pages/RestaurantPublicPage.jsx'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage.jsx'));
const ConfirmationPage = lazy(() => import('./pages/ConfirmationPage.jsx'));
const RegisterRestaurantPage = lazy(() => import('./pages/RegisterRestaurantPage.jsx'));
const RegisterClientPage = lazy(() => import('./pages/RegisterClientPage.jsx'));
const CourierApplicationPage = lazy(() => import('./pages/CourierApplicationPage.jsx'));
const RestaurantBackofficePage = lazy(() => import('./pages/RestaurantBackofficePage.jsx'));
const ClientPage = lazy(() => import('./pages/ClientPage.jsx'));
const DriverPage = lazy(() => import('./pages/DriverPage.jsx'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage.jsx'));
const RestaurantInvitationPage = lazy(() => import('./pages/RestaurantInvitationPage.jsx'));
const WithdrawalPage = lazy(() => import('./pages/WithdrawalPage.jsx'));

const ROLE_HOME = {
  admin: '/admin',
  client: '/client/accueil',
  restaurant: '/restaurant',
  driver: '/livreur/accueil',
};

function takeAfterAuthPath(role) {
  if (role !== 'client') return '';
  try {
    const path = sessionStorage.getItem('livrici-after-auth') || '';
    if (path) sessionStorage.removeItem('livrici-after-auth');
    return path.startsWith('/') ? path : '';
  } catch {
    return '';
  }
}

function renderPage(parts, state, actions, session, mode, setMode, cart, setCart, login, googleLogin, logout, registerUser) {
  const root = parts[0] || 'home';

  if (isRestaurantRoute(parts)) {
    return <RestaurantPublicPage slug={parts[1]} state={state} actions={actions} session={session} onLogout={logout} mode={mode} setMode={setMode} cart={cart} setCart={setCart} />;
  }

  switch (root) {
    case 'home':
      return <HomePage state={state} actions={actions} session={session} onLogout={logout} mode={mode} setMode={setMode} />;
    case 'suivi':
      return <TrackOrderPage code={parts[1] || ''} session={session} onLogout={logout} />;
    case 'login':
      return <LoginPage onLogin={login} onGoogleLogin={googleLogin} />;
    case 'reset':
      return <ResetPasswordPage session={session} onLogout={logout} />;
    case 'admin':
      if (!session) return <LoginPage onLogin={login} message="Connectez-vous avec un compte administrateur pour gérer les restaurants." />;
      if (session.role !== 'admin') return <AccessDenied session={session} onLogout={logout} />;
      return <AdminPage routeParts={parts} state={state} actions={actions} session={session} onLogout={logout} />;
    case 'restaurant':
      if (!session) return <LoginPage onLogin={login} message="Connectez-vous avec votre compte restaurateur pour accéder à votre espace." />;
      if (session.role !== 'restaurant' && session.role !== 'admin') return <AccessDenied session={session} onLogout={logout} />;
      return <RestaurantBackofficePage routeParts={parts} state={state} actions={actions} session={session} onLogout={logout} />;
    case 'client':
      if (!session) return <LoginPage onLogin={login} onGoogleLogin={googleLogin} message="Connectez-vous pour accéder à votre espace client." />;
      if (session.role !== 'client' && session.role !== 'admin') return <AccessDenied session={session} onLogout={logout} />;
      return <ClientPage routeParts={parts} state={state} actions={actions} session={session} onLogout={logout} cart={cart} setCart={setCart} />;
    case 'livreur':
      if (parts[1] === 'inscription') return <CourierApplicationPage actions={actions} session={session} onLogout={logout} />;
      if (!parts[1]) return <StaticPage type="courier" session={session} onLogout={logout} />;
      if (!session) return <LoginPage onLogin={login} message="Connectez-vous avec votre compte livreur pour accéder à vos courses." />;
      if (session.role !== 'driver' && session.role !== 'admin') return <AccessDenied session={session} onLogout={logout} />;
      return <DriverPage routeParts={parts} state={state} actions={actions} session={session} onLogout={logout} />;
    case 'devenir-livreur':
      return <StaticPage type="courier" session={session} onLogout={logout} />;
    case 'register':
      if (parts[1] === 'restaurant') return <RegisterRestaurantPage actions={actions} session={session} onLogout={logout} />;
      return <RegisterClientPage register={registerUser} onGoogleLogin={googleLogin} session={session} onLogout={logout} />;
    case 'invitation-restaurant':
      return <RestaurantInvitationPage token={parts[1] || ''} session={session} onLogout={logout} />;
    case 'checkout':
      return <CheckoutPage routeParts={parts} state={state} actions={actions} session={session} onLogout={logout} cart={cart} setCart={setCart} mode={mode} setMode={setMode} />;
    case 'commande':
      return <ConfirmationPage session={session} onLogout={logout} state={state} actions={actions} />;
    case 'notre-approche':
      return <StaticPage type="approach" session={session} onLogout={logout} />;
    case 'faq':
      return <StaticPage type="faq" session={session} onLogout={logout} />;
    case 'bientot':
      return <StaticPage type="soon" session={session} onLogout={logout} />;
    case 'confidentialite':
      return <StaticPage type="confidentialite" session={session} onLogout={logout} />;
    case 'cgu':
      return <StaticPage type="cgu" session={session} onLogout={logout} />;
    case 'mentions-legales':
      return <StaticPage type="mentions" session={session} onLogout={logout} />;
    case 'retractation':
      return <WithdrawalPage session={session} onLogout={logout} />;
    default:
      return <StaticPage type="notFound" session={session} onLogout={logout} />;
  }
}

export default function App() {
  const [route, setRoute] = useState(getRoute);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState('delivery');
  // Panier persistant : survit au rafraîchissement / fermeture d'onglet
  const [cart, setCart] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('livrici-cart') || 'null');
      if (saved && Array.isArray(saved.items)) return saved;
    } catch { /* stockage indisponible ou corrompu → panier neuf */ }
    return { restaurantId: null, items: [] };
  });
  useEffect(() => {
    try { localStorage.setItem('livrici-cart', JSON.stringify(cart)); } catch { /* mode privé strict : tant pis */ }
  }, [cart]);

  // State serveur — chargé via l'API
  const [restaurants, setRestaurants] = useState([]);
  const [orders, setOrders] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [promoCodes, setPromoCodes] = useState([]);
  const [applications, setApplications] = useState({ restaurantApplications: [], courierApplications: [] });
  const [settings, setSettings] = useState({ city: 'Vannes', defaultAddress: '', deliveryFee: 2.5, serviceFee: 0, deliveryCities: [], platformOpen: true, maintenanceMode: false, maintenanceTitle: 'Livrici est momentanément indisponible', maintenanceMessage: 'Suite à un problème technique, notre service est temporairement indisponible. Notre équipe travaille activement pour rétablir la situation au plus vite.', heroMediaUrl: '', heroMediaType: '', heroMobileMediaUrl: '', heroMobileMediaType: '' });

  const state = useMemo(() => ({
    restaurants, orders, reviews, promoCodes, settings,
    restaurantApplications: applications.restaurantApplications,
    courierApplications: applications.courierApplications,
  }), [restaurants, orders, reviews, promoCodes, settings, applications]);

  useEffect(() => {
    const onRoute = () => setRoute(getRoute());
    window.addEventListener('hashchange', onRoute);
    return () => window.removeEventListener('hashchange', onRoute);
  }, []);

  // Charge la session + les données publiques au démarrage
  useEffect(() => {
    (async () => {
      try {
        const { user } = await api.me();
        setSession(user);
      } catch { setSession(null); }
      await Promise.all([refreshRestaurants(), refreshSettings(), refreshReviews()]);
      setLoading(false);
    })();
  }, []);

  // Recharge les données liées au rôle quand la session change
  useEffect(() => {
    if (!session) { setOrders([]); setPromoCodes([]); return; }
    refreshOrders();
    if (session.role === 'admin') { refreshPromos(); refreshApplications(); }
  }, [session?.id]);

  async function refreshRestaurants() { try { setRestaurants(await api.getRestaurants()); } catch {} }
  async function refreshSettings()    { try { setSettings(await api.getSettings()); } catch {} }
  async function refreshReviews()      { try { setReviews(await api.getReviews()); } catch {} }
  async function refreshOrders()       { try { const o = await api.getOrders(); setOrders(o); return o; } catch { return []; } }
  async function refreshPromos()       { try { setPromoCodes(await api.getPromos()); } catch {} }
  async function refreshApplications() { try { setApplications(await api.getApplications()); } catch {} }

  const actions = useMemo(() => ({
    refreshOrders,
    async saveRestaurant(restaurant) { const saved = await api.saveRestaurant(restaurant); await refreshRestaurants(); return saved; },
    async deleteRestaurant(id) { await api.deleteRestaurant(id); await refreshRestaurants(); await refreshOrders(); },
    async toggleRestaurant(id) { await api.toggleRestaurant(id); await refreshRestaurants(); },
    async createOrder(order) { const o = await api.createOrder(order); await refreshOrders(); return o; },
    async deleteTestOrders() { const r = await api.deleteTestOrders(); await refreshOrders(); return r; },
    async createReport(payload) { return api.createReport(payload); },
    async deleteReview(id) {
      await api.deleteReview(id);
      setReviews((prev) => prev.filter((r) => r.id !== id));
    },
    async updateOrder(id, patch) {
      if (patch.status) {
        const { status, ...extra } = patch;
        await api.updateOrderStatus(id, status, extra);
      }
      await refreshOrders();
    },
    async addRestaurantApplication(app) { await api.applyRestaurant(app); },
    async addCourierApplication(app) { await api.applyCourier(app); },
    addCustomer() { /* géré par /auth/register */ },
    async updateSettings(s) { setSettings(await api.updateSettings(s)); },
    async addReview(review) { await api.addReview(review); await refreshReviews(); await refreshRestaurants(); },
    async replyReview(id, reply) { const r = await api.replyReview(id, reply); setReviews((list) => list.map((x) => (x.id === r.id ? r : x))); return r; },
    async addPromoCode(code) { await api.addPromo(code); await refreshPromos(); },
    async deletePromoCode(id) { await api.deletePromo(id); await refreshPromos(); },
    async updateRestaurantApplication(id, status) { await api.updateRestaurantApplication(id, status); await refreshApplications(); },
    async updateCourierApplication(id, status) { await api.updateCourierApplication(id, status); await refreshApplications(); },
    async createRestaurateur(payload) { return api.createRestaurateur(payload); },
    async createRestaurantInvitation(restaurantId) { return api.createRestaurantInvitation(restaurantId); },
    async createDriver(payload) { return api.createDriver(payload); },
    async updateAccount(payload) { const { user } = await api.updateAccount(payload); setSession(user); return user; },
    usePromoCode() { /* géré côté serveur à la création de commande */ },
    async addOrderMessage(orderId, message) { await api.addOrderMessage(orderId, message.text || message); await refreshOrders(); },
    async resetAll() { /* réservé : le reset se fait via `npm run seed` côté serveur */ },
  }), []);

  async function login(email, password, verification = null) {
    const result = verification?.challengeId
      ? await api.verifyAdminTwoFactor(verification.challengeId, verification.code)
      : await api.login(email, password);
    if (result.twoFactorRequired) return result;
    const { user } = result;
    setSession(user);
    refreshRealtimeConnection();
    navigate(takeAfterAuthPath(user.role) || ROLE_HOME[user.role] || '/');
    return user;
  }

  async function maintenanceAdminLogin(email, password, verification = null) {
    const result = verification?.challengeId
      ? await api.verifyAdminTwoFactor(verification.challengeId, verification.code)
      : await api.login(email, password);
    if (result.twoFactorRequired) return result;
    const { user } = result;
    if (user.role !== 'admin') {
      try { await api.logout(); } catch {}
      setSession(null);
      const error = new Error('Ce compte n’est pas administrateur.');
      error.status = 403;
      throw error;
    }
    setSession(user);
    refreshRealtimeConnection();
    navigate('/admin');
    return user;
  }

  async function googleLogin(credential) {
    const { user, isNew } = await api.googleLogin(credential);
    setSession(user);
    refreshRealtimeConnection();
    if (isNew) toast.success('Bienvenue sur Livrici ! Votre compte Google est prêt.');
    navigate(takeAfterAuthPath(user.role) || ROLE_HOME[user.role] || '/');
    return user;
  }

  async function registerUser(payload) {
    // payload : { name, email, password, role? }
    const { user } = await api.register(payload);
    setSession(user);
    refreshRealtimeConnection();
    return user;
  }

  async function logout() {
    try { await api.logout(); } catch {}
    setSession(null);
    refreshRealtimeConnection();
    navigate('/');
  }

  const parts = routeParts(route);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg)' }}>
        <p style={{ color: 'var(--muted)' }}>Chargement…</p>
      </div>
    );
  }

  if (settings.maintenanceMode && session?.role !== 'admin') {
    return (
      <>
        <ToastRoot />
        <MaintenanceScreen settings={settings} onAdminLogin={maintenanceAdminLogin} />
      </>
    );
  }

  return (
    <>
      <ToastRoot />
      <ErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          {renderPage(parts, state, actions, session, mode, setMode, cart, setCart, login, googleLogin, logout, registerUser)}
        </Suspense>
      </ErrorBoundary>
    </>
  );
}

function PageLoader() {
  return (
    <div className="route-loader" role="status" aria-live="polite">
      <span className="route-loader__spinner" aria-hidden="true" />
      <span>Chargement…</span>
    </div>
  );
}

function AccessDenied({ session, onLogout }) {
  return (
    <div>
      <Header session={session} onLogout={onLogout} />
      <main className="static-page narrow">
        <p className="eyebrow">Accès refusé</p>
        <h1>Accès réservé</h1>
        <p className="lead">Ce compte n’a pas les droits nécessaires pour ouvrir cette page.</p>
        <div className="button-row"><button className="primary" onClick={onLogout}>Se déconnecter</button></div>
      </main>
    </div>
  );
}
