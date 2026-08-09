// ─────────────────────────────────────────────────────────────────────────────
//  Vérification d'ouverture côté serveur (port minimal de src/services/hours.js).
//  Empêche de commander dans un restaurant fermé selon ses horaires.
// ─────────────────────────────────────────────────────────────────────────────

function timeToMinutes(value) {
  const [h, m] = String(value || '00:00').split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

const TIME_ZONE = process.env.TIME_ZONE || 'Europe/Paris';
const DAY_INDEX = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

function zonedParts(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value;
  return { day: DAY_INDEX[get('weekday')], minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

function sortSlots(slots = []) {
  return [...slots].sort((a, b) => timeToMinutes(a.open) - timeToMinutes(b.open));
}

function isInsideSlot(slot, minutes) {
  const open = timeToMinutes(slot.open);
  const close = timeToMinutes(slot.close);
  if (close <= open) return minutes >= open || minutes < close; // créneau qui passe minuit
  return minutes >= open && minutes < close;
}

function dayOpenSlots(day) {
  if (!day || day.closed || !Array.isArray(day.slots)) return [];
  return day.slots.filter((s) => s && s.open && s.close);
}

/**
 * @returns {boolean} true si le restaurant accepte des commandes maintenant.
 * Si aucun horaire défini, on considère le restaurant ouvert (rétro-compatible).
 */
export function isOpenNow(restaurant, now = new Date()) {
  const schedule = restaurant?.schedule;
  if (!Array.isArray(schedule) || !schedule.length) return true; // pas d'horaires → ouvert

  const byDay = (idx) => schedule.find((d) => Number(d?.day) === idx);
  const { day: currentDay, minutes } = zonedParts(now);

  // Créneau de la veille qui déborde après minuit
  const prev = byDay((currentDay + 6) % 7);
  for (const slot of dayOpenSlots(prev)) {
    const open = timeToMinutes(slot.open);
    const close = timeToMinutes(slot.close);
    if (close <= open && minutes < close) return true;
  }

  // Créneaux du jour
  const today = byDay(currentDay);
  return sortSlots(dayOpenSlots(today)).some((slot) => isInsideSlot(slot, minutes));
}
