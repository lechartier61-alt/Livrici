export const DELIVERY_WAIT_MINUTES = 10;
export const MAX_ARRIVAL_DISTANCE_METERS = 250;

export function distanceMeters(aLat, aLng, bLat, bLng) {
  const values = [aLat, aLng, bLat, bLng].map(Number);
  if (values.some((value) => !Number.isFinite(value))) return Infinity;
  const [lat1, lng1, lat2, lng2] = values;
  const rad = (degrees) => degrees * Math.PI / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const x = Math.sin(dLat / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export function deliveryProofEligibility(order, now = Date.now(), lat, lng) {
  if (!order?.arrived_at) return { ok: false, error: 'Signalez d’abord votre arrivée chez le client.' };
  const elapsedMs = now - new Date(order.arrived_at).getTime();
  const waitMs = DELIVERY_WAIT_MINUTES * 60_000;
  if (!Number.isFinite(elapsedMs) || elapsedMs < waitMs) {
    return { ok: false, remainingSeconds: Math.max(1, Math.ceil((waitMs - elapsedMs) / 1000)), error: `Attendez ${DELIVERY_WAIT_MINUTES} minutes sur place avant un dépôt avec photo.` };
  }
  const distance = distanceMeters(order.arrival_lat, order.arrival_lng, lat, lng);
  if (distance > MAX_ARRIVAL_DISTANCE_METERS) {
    return { ok: false, distance, error: 'Votre position actuelle est trop éloignée du point d’arrivée.' };
  }
  return { ok: true, distance };
}

