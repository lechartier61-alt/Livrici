export function getRoute() {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  return raw.startsWith('/') ? raw : `/${raw}`;
}

export function navigate(path) {
  window.location.hash = path || '/';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function routeParts(route) {
  return String(route || '/').split('?')[0].split('/').filter(Boolean);
}

export function isRestaurantRoute(parts) {
  return parts[0] === 'restaurants' && Boolean(parts[1]);
}
