// Dates are local-timezone 'YYYY-MM-DD' strings. Never use UTC date keys.
export const DAYN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const pad = n => String(n).padStart(2, '0');
export const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const parse = s => { const a = s.split('-').map(Number); return new Date(a[0], a[1] - 1, a[2]); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
export const dow = s => parse(s).getDay();
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const today = () => ymd(new Date());
export const nowSec = () => Math.floor(Date.now() / 1000);
export const isDateKey = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s);

export function* range(a, b) {
  let d = a;
  while (d <= b) { yield d; d = addDays(d, 1); }
}

export const fmtLong = d => {
  const o = parse(d);
  return DAYN[o.getDay()] + ', ' + o.getDate() + ' ' + MON[o.getMonth()].slice(0, 3) + ' ' + o.getFullYear();
};
// Weekday and month cut to three letters for titles ("Mon, 30 Nov 2026").
export const fmtTitle = d => fmtLong(d).replace(/^(\w{3})\w*,/, '$1,');
export const fmtShort = d => {
  const o = parse(d);
  return DAYN[o.getDay()].slice(0, 3) + ' ' + o.getDate() + ' ' + MON[o.getMonth()].slice(0, 3) +
    (o.getFullYear() !== new Date().getFullYear() ? ' ' + o.getFullYear() : '');
};
