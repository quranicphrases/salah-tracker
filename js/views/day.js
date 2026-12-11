// Home tab (a feed of days) and the first-run welcome card.
import { SLOTS, PRAYERS, PNAME, FARZ_IDX, ROWS, catClass } from '../slots.js';
import { today, addDays, dow, fmtLong, fmtTitle, fmtShort, diffDays } from '../dates.js';
import { S } from '../state.js';
import * as store from '../store.js';
import { disp, owedList, farzStreak } from '../rules.js';
import { faceOf, isJumuahBox } from '../interactions.js';
import { getState } from '../sync/sync.js';
import { STALE_BACKUP_DAYS } from '../config.js';
import { DEV } from '../dev.js';

const STATE_TEXT = { prayed: 'prayed', madeup: 'made up', missed: 'missed', open: 'not marked yet', none: 'not marked' };

function chip(d, i) {
  const s = SLOTS[i], st = disp(d, i);
  let label = s.label, n = s.r, lp = '';
  if (isJumuahBox(d, i)) {
    lp = ' lp';
    if (faceOf(d) === 'jumuah') { label = "Jumu'ah"; n = 2; } else { label = 'Farz'; n = 4; }
  }
  const ic = st === 'prayed' ? '✓ ' : st === 'madeup' ? '↻ ' : st === 'missed' ? '✕ ' : '';
  const name = PNAME[s.p] + ', ' + n + ' rakat ' + label.toLowerCase() + ', ' + STATE_TEXT[st] + (d > today() ? ', cannot be marked yet' : '');
  return '<button class="chip ' + catClass(i) + lp + ' ' + st +
    '" data-a="chip" data-d="' + d + '" data-i="' + i + '" aria-label="' + name + '" aria-pressed="' + (st === 'prayed' || st === 'madeup') +
    '"' + (d > today() ? ' aria-disabled="true"' : '') + '><span class="l" aria-hidden="true">' + label + '</span><span class="n" aria-hidden="true">' + ic + n + '</span></button>';
}

function prayerRows(d) {
  return PRAYERS.map((p, pi) => {
    const swap = (p === 'zohar' && dow(d) === 5 && d <= today())
      ? '<button class="sr sr-focus" data-a="swap-face" data-d="' + d + '">Switch Zohar between Jumu\'ah (2 rakat) and 4 farz. Now: ' + (faceOf(d) === 'jumuah' ? "Jumu'ah" : '4 farz') + '</button>' : '';
    return '<div class="prow"><span class="pn">' + PNAME[p] + '</span><div class="pc">' + ROWS[pi].map(i => chip(d, i)).join('') + '</div>' + swap + '</div>';
  }).join('');
}

function backupBanner() {
  const sy = store.getMeta().sync;
  if (!sy.enabled) return '';
  const st = getState();
  if (st.status === 'needs-login') return '<div class="banner warn"><span>Sign in to Google to back up your data.</span><button class="btn sm" data-a="sync-now">Sign in</button></div>';
  if (st.status === 'error') return '<div class="banner warn"><span>Backup failed: ' + st.message + '</span><button class="btn sm" data-a="sync-now">Retry</button></div>';
  const days = sy.lastSync ? Math.floor((Date.now() - sy.lastSync) / 864e5) : null;
  if (days === null || days >= STALE_BACKUP_DAYS) return '<div class="banner warn"><span>No backup for ' + (days === null ? 'a while' : days + ' days') + '.</span><button class="btn sm" data-a="sync-now">Back up now</button></div>';
  return '';
}

const CAL_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';

/* ---------- Today tab: a feed of days, newest first ---------- */
const STEP = 7, MAX_DAYS = 36; // days added per scroll step; most days kept in the page at once

// The window of days drawn: S.feedHi (null = follow today) down to S.feedLo. Always clamped to start date..today.
export function feedRange() {
  const T = today(), start = store.getMeta().startDate;
  let hi = S.feedHi && S.feedHi < T ? S.feedHi : T;
  if (hi < start) hi = start;
  let lo = S.feedLo || addDays(hi, -(STEP + 2));
  if (lo < start) lo = start;
  if (lo > hi) lo = hi;
  S.feedHi = hi >= T ? null : hi; S.feedLo = lo;
  return { hi, lo, T, start };
}
export const feedReset = () => { S.feedHi = null; S.feedLo = null; };
export const feedCanUp = () => { const r = feedRange(); return r.hi < r.T; };
export const feedCanDown = () => { const r = feedRange(); return r.lo > r.start; };
export function feedExtendUp() {
  const r = feedRange();
  if (r.hi >= r.T) return;
  const hi = addDays(r.hi, STEP);
  S.feedHi = hi >= r.T ? null : hi;
  if (diffDays(r.lo, hi) + 1 > MAX_DAYS) S.feedLo = addDays(hi, -(MAX_DAYS - 1));
}
export function feedExtendDown() {
  const r = feedRange();
  if (r.lo <= r.start) return;
  let lo = addDays(r.lo, -STEP);
  if (lo < r.start) lo = r.start;
  S.feedLo = lo;
  if (diffDays(lo, r.hi) + 1 > MAX_DAYS) { const hi = addDays(lo, MAX_DAYS - 1); S.feedHi = hi >= r.T ? null : hi; }
}
// Draw a window that contains day d (opened from the calendar).
export function feedJump(d) {
  const T = today(), start = store.getMeta().startDate, hi = addDays(d, 3) >= T ? T : addDays(d, 3);
  S.feedHi = hi >= T ? null : hi;
  S.feedLo = addDays(hi, -(STEP + 2)) < start ? start : addDays(hi, -(STEP + 2));
}

export function dayTag(d) {
  const n = diffDays(d, today());
  return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : n + ' days ago';
}

function daySection(d, T) {
  let done = 0;
  FARZ_IDX.forEach(i => { const s = disp(d, i); if (s === 'prayed' || s === 'madeup') done++; });
  const sum = d === T ? '' : done + ' of 5 farz';
  return '<section class="dsec" data-d="' + d + '" aria-labelledby="dh-' + d + '"><h2 class="dh' + (dow(d) === 5 ? ' fri' : '') + '" id="dh-' + d + '">' +
    '<span class="sr">' + fmtLong(d) + (sum ? ', ' + sum + ' prayed or made up' : '') + '</span>' +
    '<span class="dn" aria-hidden="true">' + fmtTitle(d) + '</span><span aria-hidden="true">' + dayTag(d) + '</span><span class="ds" aria-hidden="true">' + sum + '</span></h2>' +
    '<div class="day">' + prayerRows(d) + '</div></section>';
}

export function dayView() {
  const { hi, lo, T, start } = feedRange();
  let days = '';
  for (let d = hi; d >= lo; d = addDays(d, -1)) days += daySection(d, T);
  const bar = '<div class="fbar"><div class="metrics"><div class="mc"><span>Farz streak</span><b>' + farzStreak() + '</b> <small>prayers</small></div>' +
    '<button class="mc" data-a="tab" data-t="owed"><span>Farz owed</span><b>' + owedList().length + '</b> <small>prayers</small></button></div>' +
    '<div class="navs"><button data-a="open-cal" aria-label="Calendar">' + CAL_ICON + '</button></div></div>';
  return '<h1 class="sr">Home</h1>' + bar + backupBanner() + days +
    '<div class="fend">' + (lo > start ? 'Loading earlier days…' : 'Tracking started on ' + fmtShort(start)) + '</div>';
}

export function welcomeView() {
  return '<div class="top"><h1 class="h1">Welcome</h1></div>' +
    '<div class="hero"><b style="font-size:20px">Salah (namaz) tracker</b>' +
    '<p class="sub" style="margin:8px 0 0">Mark farz, witr, sunnat and nafl for Fajr, Zohar, Asr, Maghrib and Isha. Anything you don\'t mark by midnight counts as missed, and missed farz shows up under Owed (qaza) so you can make it up.</p></div>' +
    '<div class="field"><div>When do you want to start tracking?<small>Days before this date are ignored. You can change it later in Settings.</small></div><input type="date" id="welcomeDate" aria-label="Start tracking from" value="' + today() + '" max="' + today() + '"></div>' +
    '<div class="stack"><button class="btn p wide" data-a="welcome-start">Start tracking</button>' +
    '<button class="btn wide" data-a="welcome-import">Import a backup file</button>' +
    (DEV ? '<button class="btn wide" data-a="welcome-sample">Try with sample data</button>' : '') + '</div>' +
    '<div class="hint">Your data stays in this browser. You can also connect Google Drive backup in Settings.</div>';
}
