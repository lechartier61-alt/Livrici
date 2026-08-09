// ─────────────────────────────────────────────────────────────────────────────
//  Client API Livrici — remplace localStorage par des appels au backend
//  Toutes les requêtes incluent les cookies (credentials: 'include') pour la
//  session JWT httpOnly.
// ─────────────────────────────────────────────────────────────────────────────

const API_BASE = import.meta.env.VITE_API_URL || '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Erreur ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

async function upload(formData) {
  const res = await fetch(`${API_BASE}/upload`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Erreur ${res.status}`);
  return data;
}

async function uploadDeliveryProof(id, formData) {
  const res = await fetch(`${API_BASE}/orders/${id}/delivery-proof`, {
    method: 'POST', credentials: 'include', body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Erreur ${res.status}`);
    err.status = res.status;
    err.remainingSeconds = data.remainingSeconds;
    throw err;
  }
  return data;
}

export const api = {
  // ── Auth ──────────────────────────────────────────────────────
  login:    (email, password) => request('/auth/login', { method: 'POST', body: { email, password } }),
  verifyAdminTwoFactor: (challengeId, code) => request('/auth/login/verify-2fa', { method: 'POST', body: { challengeId, code } }),
  googleConfig: ()            => request('/auth/google/config'),
  googleLogin:  (credential)  => request('/auth/google', { method: 'POST', body: { credential } }),
  register: (payload)         => request('/auth/register', { method: 'POST', body: payload }),
  logout:   ()                => request('/auth/logout', { method: 'POST' }),
  me:       ()                => request('/auth/me'),
  forgotPassword: (email)     => request('/auth/forgot', { method: 'POST', body: { email } }),
  resetPassword:  (token, password) => request('/auth/reset', { method: 'POST', body: { token, password } }),
  requestWithdrawal: (payload) => request('/auth/withdrawal-request', { method: 'POST', body: payload }),
  updateAccount:  (payload)   => request('/auth/account', { method: 'PATCH', body: payload }),
  deleteAccount:  (currentPassword) => request('/auth/account', { method: 'DELETE', body: { currentPassword } }),
  uploadMedia:    upload,
  paymentConfig:  ()          => request('/payment/config'),
  paymentIntent:  (payload)   => request('/payment/intent', { method: 'POST', body: payload }),
  driverAvailability: ()      => request('/auth/driver-availability'),
  setDriverPresence: (payload) => request('/auth/driver-presence', { method: 'POST', body: payload }),

  // ── Restaurants ───────────────────────────────────────────────
  getRestaurants:   ()        => request('/restaurants'),
  getRestaurant:    (slug)    => request(`/restaurants/${slug}`),
  saveRestaurant:   (data)    => request('/restaurants', { method: 'POST', body: data }),
  toggleRestaurant: (id)      => request(`/restaurants/${id}/toggle`, { method: 'PATCH' }),
  deleteRestaurant: (id)      => request(`/restaurants/${id}`, { method: 'DELETE' }),

  // ── Commandes ─────────────────────────────────────────────────
  getOrders:      async (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    const data = await request(`/orders${qs ? `?${qs}` : ''}`);
    return data.orders || data; // rétrocompat
  },
  getOrdersPage:  (params = {}) => request(`/orders?${new URLSearchParams(params).toString()}`),
  getOrderByCode: (code, trackingToken = '') => request(`/orders/code/${encodeURIComponent(code)}${trackingToken ? `?token=${encodeURIComponent(trackingToken)}` : ''}`),
  createTrackingToken: (id)       => request(`/orders/${id}/tracking-token`, { method: 'POST' }),
  createOrder:    (order)         => request('/orders', { method: 'POST', body: order }),
  deleteTestOrders: ()            => request('/orders/test', { method: 'DELETE' }),
  createReport:   (r)             => request('/reports', { method: 'POST', body: r }),
  getReports:     ()              => request('/reports'),
  resolveReport:  (id, status)    => request(`/reports/${id}`, { method: 'PATCH', body: { status } }),
  adminUsers:     (query = '', role = '') => request(`/admin/users?query=${encodeURIComponent(query)}&role=${encodeURIComponent(role)}`),
  adminActivity:  (limit = 20) => request(`/admin/activity?limit=${encodeURIComponent(limit)}`),
  blockUser:      (id, blocked)   => request(`/admin/users/${id}/block`, { method: 'PATCH', body: { blocked } }),
  resetUserPassword: (id)         => request(`/admin/users/${id}/reset-password`, { method: 'PATCH' }),
  setSuperDriver: (id, enabled)    => request(`/admin/users/${id}/super-driver`, { method: 'PATCH', body: { enabled } }),
  forceDriverOffline: (id)         => request(`/admin/users/${id}/driver-offline`, { method: 'PATCH' }),
  deleteReview:   (id)            => request(`/reviews/${id}`, { method: 'DELETE' }),
  exportMyData: async () => {
    const res = await fetch(`${API_BASE}/auth/export`, { credentials: 'include' });
    if (!res.ok) throw new Error('Export impossible.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'mes-donnees-livrici.json'; a.click();
    URL.revokeObjectURL(url);
  },
  updateOrderStatus: (id, status, extra = {}) => request(`/orders/${id}/status`, { method: 'PATCH', body: { status, ...extra } }),
  retryOrderRefund: (id)          => request(`/orders/${id}/refund`, { method: 'POST' }),
  retryOrderTransfers: (id)       => request(`/orders/${id}/transfers`, { method: 'POST' }),
  addOrderMessage: (id, text)     => request(`/orders/${id}/messages`, { method: 'POST', body: { text } }),
  postOrderLocation: (id, loc)    => request(`/orders/${id}/location`, { method: 'POST', body: loc }),
  pauseOrder: (id, payload)        => request(`/orders/${id}/pause`, { method: 'POST', body: payload }),
  resumeOrder: (id)                => request(`/orders/${id}/resume`, { method: 'POST' }),
  markDriverArrival: (id, loc)     => request(`/orders/${id}/arrival`, { method: 'POST', body: loc }),
  uploadDeliveryProof,
  deliveryProofUrl: (id)           => `${API_BASE}/orders/${id}/delivery-proof`,
  orderTimeline: (id)              => request(`/orders/${id}/timeline`),
  stats: (days = 30)              => request(`/stats?days=${days}`),
  connectOnboard:  ()  => request('/payment/connect/onboard', { method: 'POST' }),
  connectStatus:   ()  => request('/payment/connect/status'),
  pushConfig:      ()  => request('/push/config'),
  pushSubscribe:   (s) => request('/push/subscribe', { method: 'POST', body: s }),
  pushUnsubscribe: (b) => request('/push/unsubscribe', { method: 'POST', body: b }),
  downloadOrdersCsv: async (days = 30) => {
    const res = await fetch(`${API_BASE}/stats/export?days=${days}`, { credentials: 'include' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Export impossible.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `livrici-commandes-${days}j.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // ── Avis ──────────────────────────────────────────────────────
  getReviews:  (restaurantId) => request(`/reviews${restaurantId ? `?restaurantId=${restaurantId}` : ''}`),
  replyReview: (id, reply) => request(`/reviews/${id}/reply`, { method: 'PATCH', body: { reply } }),
  addReview:   (review)       => request('/reviews', { method: 'POST', body: review }),

  // ── Codes promo ───────────────────────────────────────────────
  getPromos:   ()    => request('/promos'),
  validatePromo: (code, restaurantId) => request(`/promos/validate?code=${encodeURIComponent(code)}${restaurantId ? `&restaurantId=${encodeURIComponent(restaurantId)}` : ''}`),
  addPromo:    (p)   => request('/promos', { method: 'POST', body: p }),
  deletePromo: (id)  => request(`/promos/${id}`, { method: 'DELETE' }),

  // ── Candidatures ──────────────────────────────────────────────
  getApplications:      ()  => request('/applications'),
  applyRestaurant:      (p) => request('/applications/restaurant', { method: 'POST', body: p }),
  applyCourier:         (p) => request('/applications/courier', { method: 'POST', body: p }),
  updateRestaurantApplication: (id, status) => request(`/applications/restaurant/${id}`, { method: 'PATCH', body: { status } }),
  updateCourierApplication:    (id, status) => request(`/applications/courier/${id}`, { method: 'PATCH', body: { status } }),
  createRestaurateur:   (p) => request('/admin/restaurateur', { method: 'POST', body: p }),
  createRestaurantInvitation: (restaurantId) => request(`/admin/restaurants/${restaurantId}/invitation`, { method: 'POST' }),
  getRestaurantInvitation: (token) => request(`/restaurant-invitations/${encodeURIComponent(token)}`),
  completeRestaurantInvitation: (token, payload) => request(`/restaurant-invitations/${encodeURIComponent(token)}/complete`, { method: 'POST', body: payload }),
  createDriver:         (p) => request('/admin/driver', { method: 'POST', body: p }),

  // ── Paramètres ────────────────────────────────────────────────
  getSettings:    ()  => request('/settings'),
  updateSettings: (s) => request('/settings', { method: 'PATCH', body: s }),
  getEmailStatus: () => request('/admin/email/status'),
  sendTestEmail:  (email) => request('/admin/email/test', { method: 'POST', body: { email } }),
  releaseReadiness: () => request('/admin/release-readiness'),
};
