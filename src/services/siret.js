// Validation SIRET côté navigateur (14 chiffres + clé de Luhn) — miroir du serveur.
export function isValidSiret(value) {
  const s = String(value || '').replace(/[\s.]/g, '');
  if (!/^\d{14}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    let d = Number(s[i]);
    if (i % 2 === 0) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}
export function formatSiret(value) {
  const s = String(value || '').replace(/\D/g, '').slice(0, 14);
  return s.replace(/(\d{3})(?=\d)/g, '$1 ').trim();
}
