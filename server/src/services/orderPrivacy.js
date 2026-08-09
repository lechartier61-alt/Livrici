/**
 * Réduit une adresse à une zone non précise pour les offres visibles par tous
 * les livreurs. L'adresse complète n'est révélée qu'après attribution.
 */
export function approximateDeliveryArea(address = '') {
  const normalized = String(address || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return 'Zone communiquée après acceptation';

  const postalCity = normalized.match(/\b\d{5}\s+([^,;]+)$/);
  if (postalCity) return postalCity[0].trim();

  const parts = normalized.split(',').map((part) => part.trim()).filter(Boolean);
  if (parts.length >= 2) return parts.at(-1);

  return 'Secteur de livraison communiqué après acceptation';
}

/** Données minimales d'une course avant qu'un livreur ne l'accepte. */
export function driverOfferSafeOrder(order = {}) {
  const deliveryArea = approximateDeliveryArea(order.address);
  const itemCount = Array.isArray(order.items)
    ? order.items.reduce((sum, item) => sum + Math.max(0, Number(item?.qty || 0)), 0)
    : 0;

  const safe = {
    ...order,
    customerId: null,
    customerName: 'Client Livrici',
    phone: null,
    address: deliveryArea,
    deliveryArea,
    preciseAddressAvailable: false,
    restaurantNote: '',
    courierNote: '',
    note: '',
    deliveryCode: null,
    messages: undefined,
    items: [],
    itemCount,
  };
  delete safe.trackingToken;
  return safe;
}

/** Marque explicitement les données complètes d'une course attribuée. */
export function assignedDriverOrder(order = {}) {
  return { ...order, deliveryArea: approximateDeliveryArea(order.address), preciseAddressAvailable: true };
}
