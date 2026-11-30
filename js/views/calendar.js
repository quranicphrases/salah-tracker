// Calendar tab: a continuous list of days grouped by month. A window of months is rendered; app.js extends it while scrolling.
import { ROWS, PRAYERS, PNAME, FARZ_IDX, catClass } from '../slots.js';
import { today, ymd, pad, MON, DAYN, fmtLong } from '../dates.js';
import * as store from '../store.js';
import { disp } from '../rules.js';
import { S } from '../state.js';

const MAX_MONTHS = 6; // months kept in the DOM at once

export const addMonths = (m, n) => ymd(new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).slice(0, 7);
const monthSpan = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7)) + 1;
export const monthBounds = () => ({ sm: store.getMeta().startDate.slice(0, 7), cm: today().slice(0, 7) });

// Last month the user was looking at (remembered across visits); first time and invalid values fall back to this month.
export function currentMonth() {
  const { sm, cm } = monthBounds();
  const m = store.getPref('calMonth', '');
  return (!m || m < sm || m > cm) ? cm : m;
}

function clampWindow() {
  const { sm, cm } = monthBounds();
  if (!S.calLo || !S.calHi) { const a = currentMonth(); S.calLo = addMonths(a, -1); S.calHi = addMonths(a, 1); }
  if (S.calLo < sm) S.calLo = sm;
  if (S.calHi > cm) S.calHi = cm;
  if (S.calLo > S.calHi) { S.calLo = cm; S.calHi = cm; }
}
export const calReset = () => { S.calLo = null; S.calHi = null; };
export function calGoto(m) {
  const { sm, cm } = monthBounds();
  if (m < sm) m = sm;
  if (m > cm) m = cm;
  store.setPref('calMonth', m);
  S.calLo = addMonths(m, -1) < sm ? sm : addMonths(m, -1);
  S.calHi = addMonths(m, 1) > cm ? cm : addMonths(m, 1);
}
export function calCanUp() { clampWindow(); return S.calLo > monthBounds().sm; }
export function calCanDown() { clampWindow(); return S.calHi < monthBounds().cm; }
export function calExtendUp() {
  if (!calCanUp()) return;
  S.calLo = addMonths(S.calLo, -1);
  while (monthSpan(S.calLo, S.calHi) > MAX_MONTHS) S.calHi = addMonths(S.calHi, -1);
}
export function calExtendDown() {
  if (!calCanDown()) return;
  S.calHi = addMonths(S.calHi, 1);
  while (monthSpan(S.calLo, S.calHi) > MAX_MONTHS) S.calLo = addMonths(S.calLo, 1);
}

function dayRow(d, n, T) {
  const w = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, n).getDay();
  // Lines: Fajr + Zohar, Asr + Maghrib, Isha (full width). Right-hand prayers get a wider label.
  const cols = ROWS.map((r, pi) => '<div class="g' + (pi === 4 ? ' wide' : '') + (pi === 1 || pi === 3 ? ' r' : '') + '"><span class="gl">' + PNAME[PRAYERS[pi]] + '</span>' +
    r.map(i => '<i class="' + catClass(i) + ' ' + disp(d, i) + '"></i>').join('') + '</div>').join('');
  const fz = { prayed: 0, madeup: 0, missed: 0 };
  FARZ_IDX.forEach(i => { const s = disp(d, i); if (fz[s] !== undefined) fz[s]++; });
  const sum = 'farz: ' + fz.prayed + ' prayed' + (fz.madeup ? ', ' + fz.madeup + ' made up' : '') + (fz.missed ? ', ' + fz.missed + ' missed' : '');
  return '<button class="drow' + (d === T ? ' today' : '') + (w === 5 ? ' fri' : '') + '" data-a="open-day" data-d="' + d + '" aria-label="' + fmtLong(d) + ', ' + sum + '">' +
    '<div class="dd" aria-hidden="true"><span class="wd">' + DAYN[w].slice(0, 3) + '</span><span>' + n + '</span><span>' + MON[+d.slice(5, 7) - 1].slice(0, 3) + '</span></div><div class="dl" aria-hidden="true">' + cols + '</div></button>';
}

function monthSection(m, T, start) {
  const y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1, dim = new Date(y, mo + 1, 0).getDate();
  let rows = '';
  for (let n = 1; n <= dim; n++) {
    const d = m + '-' + pad(n);
    if (d >= start && d <= T) rows += dayRow(d, n, T);
  }
  return '<section class="msec" data-month="' + m + '"><h2 class="mh">' + MON[mo].slice(0, 3) + ' ' + y + '</h2>' + rows + '</section>';
}

export function calView() {
  clampWindow();
  const T = today(), start = store.getMeta().startDate, { sm, cm } = monthBounds(), vm = currentMonth();
  let secs = '';
  for (let m = S.calLo; m <= S.calHi; m = addMonths(m, 1)) secs += monthSection(m, T, start);
  return '<h1 class="sr">Calendar</h1><div class="calhead"><button data-a="cal-prev" aria-label="Previous month" ' + (vm <= sm ? 'disabled' : '') + '>‹</button>' +
    '<input type="month" id="jumpMonth" value="' + vm + '" min="' + sm + '" max="' + cm + '" aria-label="Jump to month">' +
    '<button data-a="cal-next" aria-label="Next month" ' + (vm >= cm ? 'disabled' : '') + '>›</button>' +
    '<button class="pill" data-a="cal-today" ' + (vm === cm ? 'hidden' : '') + '>Today</button></div>' + secs;
}
