// The single place that defines the 17 boxes and how each kind of prayer looks and behaves.
import { dow } from './dates.js';

// Categories (from the prayer scale): what a box means. Appearance fields feed the generated CSS below.
// strength = how strong the green/red shade is (a gradient from mandatory down to optional).
// owed/makeUp = only mandatory prayers can be owed and made up. missedPref = Settings checkbox that decides
// whether a missed box of this category is shown red (absent = always shown red).
export const CATEGORIES = {
  farz:   { name: 'Mandatory (farz)',            strength: 100, radius: '12px', lineStyle: 'solid',  lineWidth: 2,   lineColor: 'var(--text)',  ink: '#fff',        owed: true,  makeUp: true },
  witr:   { name: 'Witr',                        strength: 80,  radius: '12px', lineStyle: 'dashed', lineWidth: 2,   lineColor: 'var(--text)',  ink: 'var(--text)', owed: false, makeUp: false },
  sunnah: { name: 'Strongly recommended sunnat', strength: 58,  radius: '50%',  lineStyle: 'solid',  lineWidth: 1.5, lineColor: 'var(--text2)', ink: 'var(--text)', owed: false, makeUp: false, missedPref: 'redSunnah' },
  nafl:   { name: 'Optional prayers',            strength: 34,  radius: '50%',  lineStyle: 'dashed', lineWidth: 1.5, lineColor: 'var(--text2)', ink: 'var(--text)', owed: false, makeUp: false, missedPref: 'redNafl' }
};

// The 17 boxes. Array order = character position in the stored string. Never reorder.
// label = text on the box; cat = category above; r = rakat.
export const SLOTS = [
  { k: 'fajr_2_sunnat',    p: 'fajr',    r: 2, label: 'Sunnat', cat: 'sunnah' },
  { k: 'fajr_2_farz',      p: 'fajr',    r: 2, label: 'Farz',   cat: 'farz' },
  { k: 'zohar_4_sunnat',   p: 'zohar',   r: 4, label: 'Sunnat', cat: 'sunnah' },
  { k: 'zohar_4_farz',     p: 'zohar',   r: 4, label: 'Farz',   cat: 'farz' },
  { k: 'zohar_2_sunnat',   p: 'zohar',   r: 2, label: 'Sunnat', cat: 'sunnah' },
  { k: 'zohar_2_nafl',     p: 'zohar',   r: 2, label: 'Nafl',   cat: 'nafl' },
  { k: 'asr_4_sunnat',     p: 'asr',     r: 4, label: 'Sunnat', cat: 'nafl' },
  { k: 'asr_4_farz',       p: 'asr',     r: 4, label: 'Farz',   cat: 'farz' },
  { k: 'maghrib_3_farz',   p: 'maghrib', r: 3, label: 'Farz',   cat: 'farz' },
  { k: 'maghrib_2_sunnat', p: 'maghrib', r: 2, label: 'Sunnat', cat: 'sunnah' },
  { k: 'maghrib_2_nafl',   p: 'maghrib', r: 2, label: 'Nafl',   cat: 'nafl' },
  { k: 'isha_4_sunnat',    p: 'isha',    r: 4, label: 'Sunnat', cat: 'nafl' },
  { k: 'isha_4_farz',      p: 'isha',    r: 4, label: 'Farz',   cat: 'farz' },
  { k: 'isha_2_sunnat',    p: 'isha',    r: 2, label: 'Sunnat', cat: 'sunnah' },
  { k: 'isha_2_nafl_1',    p: 'isha',    r: 2, label: 'Nafl',   cat: 'nafl' },
  { k: 'isha_3_witr',      p: 'isha',    r: 3, label: 'Witr',   cat: 'witr' },
  { k: 'isha_2_nafl_2',    p: 'isha',    r: 2, label: 'Nafl',   cat: 'nafl' }
];
export const N = SLOTS.length;
export const IDX = {};
SLOTS.forEach((s, i) => { IDX[s.k] = i; });

export const ZOHAR_FARZ = IDX.zohar_4_farz; // value 3 here means Jumu'ah (Fridays only)
export const PRAYERS = ['fajr', 'zohar', 'asr', 'maghrib', 'isha'];
export const PNAME = { fajr: 'Fajr', zohar: 'Zohar', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };
export const FARZ_IDX = PRAYERS.map(p => SLOTS.findIndex(s => s.p === p && s.cat === 'farz'));
export const ROWS = PRAYERS.map(p => SLOTS.map((s, i) => (s.p === p ? i : -1)).filter(i => i >= 0));

export const catOf = i => CATEGORIES[SLOTS[i].cat];
// Browser preferences that travel with the backup (the "show missed as red" checkboxes).
export const SYNCED_PREFS = Object.values(CATEGORIES).map(c => c.missedPref).filter(Boolean);
// Class on every box element; the generated CSS below turns it into shape, outline and shade strength.
export const catClass = i => 'cat-' + SLOTS[i].cat;

// CSS custom properties per category, injected once at startup (app.js) so appearance is defined only here.
export function categoryCss() {
  return Object.entries(CATEGORIES).map(([k, c]) =>
    '.cat-' + k + '{--s:' + c.strength + '%;--r:' + c.radius + ';--ls:' + c.lineStyle + ';--lw:' + c.lineWidth + 'px;--lc:' + c.lineColor + ';--ink:' + c.ink + '}').join('\n');
}

// 0 unmarked, 1 prayed, 2 made up (categories with makeUp only), 3 Jumu'ah (zohar_4_farz on Fridays only)
export function validValue(d, i, v) {
  if (!(v >= 0 && v <= 3) || !Number.isInteger(v)) return false;
  if (v === 2 && !catOf(i).makeUp) return false;
  if (v === 3 && !(i === ZOHAR_FARZ && dow(d) === 5)) return false;
  return true;
}
