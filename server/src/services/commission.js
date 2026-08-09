export const DEFAULT_COMMISSION_RATE = 20;
export const MAX_COMMISSION_RATE = 50;

/**
 * Normalise le taux contractuel enregistré sur le restaurant.
 * Deux décimales sont conservées afin d'éviter des calculs différents entre
 * l'interface, PostgreSQL et les virements.
 */
export function normalizeCommissionRate(value, fallback = DEFAULT_COMMISSION_RATE) {
  const parsed = value === null || value === undefined || value === '' ? Number.NaN : Number(value);
  const safeFallback = Number.isFinite(Number(fallback)) ? Number(fallback) : DEFAULT_COMMISSION_RATE;
  const rate = Number.isFinite(parsed) ? parsed : safeFallback;
  return Math.round(Math.min(MAX_COMMISSION_RATE, Math.max(0, rate)) * 100) / 100;
}

/** Calcule la commission en centimes, puis reconvertit en euros. */
export function calculateRestaurantCommission(subtotal, rate) {
  const subtotalCents = Math.max(0, Math.round((Number(subtotal) || 0) * 100));
  const rateBasisPoints = Math.round(normalizeCommissionRate(rate) * 100);
  return Math.round(subtotalCents * rateBasisPoints / 10_000) / 100;
}

export function calculateRestaurantNet(subtotal, rate) {
  const safeSubtotal = Math.max(0, Math.round((Number(subtotal) || 0) * 100) / 100);
  return Math.round((safeSubtotal - calculateRestaurantCommission(safeSubtotal, rate)) * 100) / 100;
}

/** Montant Stripe du restaurant à partir de la commission figée sur la commande. */
export function calculateRestaurantPayoutCents(subtotal, storedCommission) {
  const subtotalCents = Math.max(0, Math.round((Number(subtotal) || 0) * 100));
  const commissionCents = Math.max(0, Math.round((Number(storedCommission) || 0) * 100));
  return Math.max(0, subtotalCents - commissionCents);
}
