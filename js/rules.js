// Derived state: what a stored value means (missed, owed, streaks, stats). No persistence, no DOM.
import { SLOTS, CATEGORIES, N, FARZ_IDX, PRAYERS, ZOHAR_FARZ } from './slots.js';
import { today, addDays, range, dow } from './dates.js';
import { getVal, getMeta, getPref } from './store.js';

const startDate = () => getMeta().startDate;

// Is a missed box of this category shown red? Mandatory and witr always; sunnat and optional follow the Settings checkboxes.
export function showsMissed(cat) {
  const c = CATEGORIES[cat];
  return c.missedPref ? getPref(c.missedPref, true) : true;
}

// Display state of one box: prayed | madeup | missed (red, past) | open (today, not marked yet) | none (white)
export function disp(d, i) {
  const v = getVal(d, i), cat = SLOTS[i].cat;
  if (v === 1 || v === 3) return 'prayed';
  if (v === 2) return 'madeup';
  if (d >= today()) return 'open';
  return showsMissed(cat) ? 'missed' : 'none';
}

// Owed = farz boxes on past days (from the start date) still at 0, oldest first.
export function owedList() {
  const T = today(), out = [];
  for (const d of range(startDate(), addDays(T, -1))) for (const i of FARZ_IDX) if (getVal(d, i) === 0) out.push({ d, i });
  return out;
}

// Consecutive farz prayers on time, counting back; made up and missed both end it. Today's trailing unmarked are skipped.
export function farzStreak() {
  const T = today();
  let n = 0, started = false;
  for (let d = T; d >= startDate(); d = addDays(d, -1)) {
    for (let k = 4; k >= 0; k--) {
      const v = getVal(d, FARZ_IDX[k]);
      if (v === 1 || v === 3) { n++; started = true; }
      else if (v === 0 && d === T && !started) continue;
      else return n;
    }
  }
  return n;
}
export function farzBest() {
  const T = today();
  let run = 0, best = 0;
  for (const d of range(startDate(), T)) {
    let lastMarked = -1;
    if (d === T) FARZ_IDX.forEach((f, k) => { if (getVal(d, f)) lastMarked = k; });
    FARZ_IDX.forEach((f, k) => {
      const v = getVal(d, f);
      if (v === 1 || v === 3) { run++; if (run > best) best = run; }
      else if (v === 2) run = 0;
      else if (d < T || k < lastMarked) run = 0;
    });
  }
  return best;
}
// Days in a row one farz prayer was prayed on time; today's unmarked box neither counts nor breaks.
export function prayerStreak(k) {
  const T = today(), f = FARZ_IDX[k];
  let run = 0, best = 0;
  for (const d of range(startDate(), T)) {
    const v = getVal(d, f);
    if (v === 1 || v === 3) { run++; if (run > best) best = run; }
    else if (v === 0 && d === T) { /* not yet due */ }
    else run = 0;
  }
  return { cur: run, best };
}

// Aggregates for a date range (inclusive, already clipped to start date..today by the caller).
export function calc(from, to) {
  const T = today();
  const o = {
    prayed: 0, madeup: 0, missed: 0, byP: { fajr: 0, zohar: 0, asr: 0, maghrib: 0, isha: 0 },
    wk: [0, 0, 0, 0, 0, 0, 0], wkDays: [0, 0, 0, 0, 0, 0, 0],
    opt: { witr: [0, 0], sunnah: [0, 0], nafl: [0, 0] }, fri: [0, 0], perfectDays: 0, perfectWeeks: 0, rakat: 0, days: {}
  };
  if (from > to) return o;
  for (const d of range(from, to)) {
    const w = dow(d), past = d < T;
    o.wkDays[w]++;
    let on = 0;
    for (let i = 0; i < N; i++) {
      const s = SLOTS[i], v = getVal(d, i);
      if (v) o.rakat += (i === ZOHAR_FARZ && v === 3) ? 2 : s.r;
      if (s.cat === 'farz') {
        if (v === 1 || v === 3) { o.prayed++; on++; }
        else if (v === 2) o.madeup++;
        else if (past) { o.missed++; o.byP[s.p]++; o.wk[w]++; }
      } else if (past) {
        const g = o.opt[s.cat];
        g[1]++;
        if (v) g[0]++;
      }
    }
    if (w === 5 && (past || getVal(d, ZOHAR_FARZ))) { o.fri[1]++; if (getVal(d, ZOHAR_FARZ) === 3) o.fri[0]++; }
    o.days[d] = on;
    if (on === 5) o.perfectDays++;
    if (w === 6 && past && addDays(d, -6) >= from) {
      let all = true;
      for (let k = 0; k < 7; k++) if (o.days[addDays(d, -k)] !== 5) all = false;
      if (all) o.perfectWeeks++;
    }
  }
  return o;
}
export const pctOf = o => { const t = o.prayed + o.madeup + o.missed; return t ? Math.round(o.prayed / t * 100) : null; };
export { PRAYERS };
