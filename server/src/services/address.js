export function normalizeAddressPart(value) {
  return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function addressMatchesDeliveryCities(address, cities = []) {
  if (!Array.isArray(cities) || cities.length === 0) return true;
  const normalizedAddress = normalizeAddressPart(address);
  return cities.some((city) => {
    const normalizedCity = normalizeAddressPart(city).trim();
    if (!normalizedCity) return false;
    const escaped = normalizedCity.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:\\s*,.*)?\\s*$`, 'i').test(normalizedAddress);
  });
}
