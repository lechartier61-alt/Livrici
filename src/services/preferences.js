const FAVORITES_KEY = 'livrici-favorite-restaurants';
const RECENT_KEY = 'livrici-recent-restaurants';

function readList(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value.filter(Boolean) : [];
  } catch {
    return [];
  }
}

function writeList(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* stockage privé */ }
  window.dispatchEvent(new CustomEvent('livrici:preferences', { detail: { key, value } }));
}

export function getFavoriteRestaurantIds() {
  return readList(FAVORITES_KEY);
}

export function toggleFavoriteRestaurant(id) {
  const current = getFavoriteRestaurantIds();
  const next = current.includes(id) ? current.filter((item) => item !== id) : [id, ...current];
  writeList(FAVORITES_KEY, next);
  return next;
}

export function rememberRestaurant(id) {
  const current = readList(RECENT_KEY).filter((item) => item !== id);
  writeList(RECENT_KEY, [id, ...current].slice(0, 8));
}

export function getRecentRestaurantIds() {
  return readList(RECENT_KEY);
}
