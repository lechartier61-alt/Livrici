/** Validation SIRET : 14 chiffres + clé de Luhn (règle officielle INSEE). */
export function isValidSiret(value) {
  const s = String(value || '').replace(/[\s.]/g, '');
  if (!/^\d{14}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    let d = Number(s[i]);
    if (i % 2 === 0) { d *= 2; if (d > 9) d -= 9; } // positions impaires depuis la droite
    sum += d;
  }
  return sum % 10 === 0;
}
export function cleanSiret(value) { return String(value || '').replace(/[\s.]/g, ''); }
