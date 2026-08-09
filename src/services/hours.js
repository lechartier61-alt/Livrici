export const WEEK_DAYS = [
  { index: 0, label: 'Lundi', short: 'Lun' },
  { index: 1, label: 'Mardi', short: 'Mar' },
  { index: 2, label: 'Mercredi', short: 'Mer' },
  { index: 3, label: 'Jeudi', short: 'Jeu' },
  { index: 4, label: 'Vendredi', short: 'Ven' },
  { index: 5, label: 'Samedi', short: 'Sam' },
  { index: 6, label: 'Dimanche', short: 'Dim' },
];

const DAY_INDEX = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
function parisParts(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value;
  return { day: DAY_INDEX[get('weekday')], minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

export function createDefaultSchedule() {
  return WEEK_DAYS.map((day) => ({
    day: day.index,
    label: day.label,
    closed: false,
    slots: [{ open: '11:00', close: '22:00' }],
  }));
}

export function normalizeSchedule(schedule) {
  const fallback = createDefaultSchedule();
  if (!Array.isArray(schedule)) return fallback;
  return WEEK_DAYS.map((day) => {
    const existing = schedule.find((item) => Number(item?.day) === day.index) || {};
    const rawSlots = Array.isArray(existing.slots)
      ? existing.slots
      : existing.open && existing.close
        ? [{ open: existing.open, close: existing.close }]
        : fallback[day.index].slots;
    const slots = rawSlots
      .filter((slot) => slot && slot.open && slot.close)
      .slice(0, 3)
      .map((slot) => ({ open: cleanTime(slot.open, '11:00'), close: cleanTime(slot.close, '22:00') }));
    return {
      day: day.index,
      label: day.label,
      closed: Boolean(existing.closed),
      slots: slots.length ? slots : fallback[day.index].slots,
    };
  });
}

export function applySchedulePreset(preset) {
  if (preset === 'closed') {
    return WEEK_DAYS.map((day) => ({ day: day.index, label: day.label, closed: true, slots: [{ open: '11:00', close: '22:00' }] }));
  }

  if (preset === 'lunch-dinner') {
    return WEEK_DAYS.map((day) => ({
      day: day.index,
      label: day.label,
      closed: false,
      slots: [
        { open: '11:00', close: '14:30' },
        { open: '18:00', close: '22:30' },
      ],
    }));
  }

  if (preset === 'monday-saturday') {
    return WEEK_DAYS.map((day) => ({
      day: day.index,
      label: day.label,
      closed: day.index === 6,
      slots: [{ open: '11:00', close: '22:00' }],
    }));
  }

  return createDefaultSchedule();
}

export function formatScheduleSummary(schedule) {
  const normalized = normalizeSchedule(schedule);
  const openDays = normalized.filter((day) => !day.closed);
  if (!openDays.length) return 'Fermé toute la semaine';

  const sameSlots = openDays.every((day) => slotsToText(day.slots) === slotsToText(openDays[0].slots));
  if (sameSlots && openDays.length === 7) return `Tous les jours : ${slotsToText(openDays[0].slots)}`;
  if (sameSlots && openDays.length === 6 && normalized[6].closed) return `Lun–Sam : ${slotsToText(openDays[0].slots)} · Dim fermé`;
  return openDays.map((day) => `${WEEK_DAYS[day.day].short} ${slotsToText(day.slots)}`).join(' · ');
}

export function getRestaurantStatus(restaurant, now = new Date()) {
  if (!restaurant?.active) return { label: 'Masqué', isOpen: false, type: 'hidden' };

  const schedule = normalizeSchedule(restaurant.schedule);
  const { day: currentDay, minutes: currentMinutes } = parisParts(now);

  const previousDay = (currentDay + 6) % 7;
  const previousOvernight = findOvernightOpenSlot(schedule[previousDay], currentMinutes);
  if (previousOvernight) {
    return { label: `Ouvert jusqu’à ${previousOvernight.close}`, isOpen: true, type: 'open' };
  }

  const today = schedule[currentDay];
  if (today && !today.closed) {
    const todaySlots = sortSlots(today.slots);
    const openSlot = todaySlots.find((slot) => isInsideSlot(slot, currentMinutes));
    if (openSlot) return { label: `Ouvert jusqu’à ${openSlot.close}`, isOpen: true, type: 'open' };

    const nextTodaySlot = todaySlots.find((slot) => timeToMinutes(slot.open) > currentMinutes);
    if (nextTodaySlot) return { label: `Ouvre à ${nextTodaySlot.open}`, isOpen: false, type: 'later' };
  }

  const next = findNextOpening(schedule, currentDay);
  if (!next) return { label: 'Fermé', isOpen: false, type: 'closed' };
  return { label: `Ouvre ${next.dayText} à ${next.time}`, isOpen: false, type: 'closed' };
}

function findNextOpening(schedule, currentDay) {
  for (let offset = 1; offset <= 7; offset += 1) {
    const dayIndex = (currentDay + offset) % 7;
    const day = schedule[dayIndex];
    if (!day || day.closed) continue;
    const slot = sortSlots(day.slots)[0];
    if (!slot) continue;
    return {
      dayText: offset === 1 ? 'demain' : WEEK_DAYS[dayIndex].label.toLowerCase(),
      time: slot.open,
    };
  }
  return null;
}

function findOvernightOpenSlot(day, currentMinutes) {
  if (!day || day.closed) return null;
  return sortSlots(day.slots).find((slot) => {
    const open = timeToMinutes(slot.open);
    const close = timeToMinutes(slot.close);
    return close <= open && currentMinutes < close;
  });
}

function isInsideSlot(slot, currentMinutes) {
  const open = timeToMinutes(slot.open);
  const close = timeToMinutes(slot.close);
  if (close <= open) return currentMinutes >= open || currentMinutes < close;
  return currentMinutes >= open && currentMinutes < close;
}

function slotsToText(slots = []) {
  return sortSlots(slots).map((slot) => `${slot.open}–${slot.close}`).join(' / ');
}

function sortSlots(slots = []) {
  return [...slots].sort((a, b) => timeToMinutes(a.open) - timeToMinutes(b.open));
}

function cleanTime(value, fallback) {
  const text = String(value || '').trim();
  return /^\d{2}:\d{2}$/.test(text) ? text : fallback;
}

function timeToMinutes(value) {
  const [hours, minutes] = String(value || '00:00').split(':').map(Number);
  return (Number.isFinite(hours) ? hours : 0) * 60 + (Number.isFinite(minutes) ? minutes : 0);
}
