// Orari: { from: 'HH:MM', to: 'HH:MM', days: [0..6] } (0 = e diel). days bosh = çdo ditë.
// Kur "to" është para "from" (p.sh. 18:00–02:00), orari kalon mesnatën.

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const mins = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

/** Pastron orarin që vjen nga paneli; kthen null kur s'ka orar. */
function clean(input) {
  if (!input || typeof input !== 'object') return null;
  const from = String(input.from || '');
  const to = String(input.to || '');
  if (!HHMM.test(from) || !HHMM.test(to)) return null;
  const days = [...new Set((Array.isArray(input.days) ? input.days : []).map(Number).filter((d) => d >= 0 && d <= 6))].sort();
  return { from, to, days: days.length === 7 ? [] : days };
}

/** A është orari aktiv tani? Pa orar = gjithmonë aktiv. */
function isOpen(sch, now = new Date()) {
  if (!sch) return true;
  const f = mins(sch.from);
  const t = mins(sch.to);
  const n = now.getHours() * 60 + now.getMinutes();
  const dayOk = (d) => !sch.days?.length || sch.days.includes(d);
  const today = now.getDay();
  if (f === t) return dayOk(today); // gjithë ditën
  if (f < t) return dayOk(today) && n >= f && n < t;
  // Kalon mesnatën: pjesa pas mesnatës i përket ditës së mëparshme.
  if (n >= f) return dayOk(today);
  if (n < t) return dayOk((today + 6) % 7);
  return false;
}

module.exports = { clean, isOpen };
