// Horario en el que la app puede sonar. Fuera de él (o en días no marcados)
// se comporta como silenciada. `days`: 0 = domingo … 6 = sábado (getDay()).
const DEFAULT_SCHEDULE = { enabled: false, days: [1, 2, 3, 4, 5], from: '08:00', to: '14:00' };

const toMinutes = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ''));
  if (!m) return null;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return v >= 0 && v <= 24 * 60 ? v : null;
};

/** ¿Está la hora `date` dentro del horario en el que debe sonar? */
function inSoundSchedule(schedule, date = new Date()) {
  const s = { ...DEFAULT_SCHEDULE, ...(schedule || {}) };
  if (!s.enabled) return true;
  const from = toMinutes(s.from);
  const to = toMinutes(s.to);
  if (from === null || to === null || from === to) return true; // mal configurado → no silenciar
  const now = date.getHours() * 60 + date.getMinutes();
  const days = Array.isArray(s.days) ? s.days : DEFAULT_SCHEDULE.days;
  if (from < to) return days.includes(date.getDay()) && now >= from && now < to;
  // Tramo que cruza medianoche (p. ej. 22:00 → 06:00): el día es el de inicio
  if (now >= from) return days.includes(date.getDay());
  const prev = (date.getDay() + 6) % 7;
  return now < to && days.includes(prev);
}

module.exports = { DEFAULT_SCHEDULE, inSoundSchedule };
