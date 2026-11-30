// Today tab and the day view opened from the calendar (same layout), plus the first-run welcome card.
import { SLOTS, PRAYERS, PNAME, FARZ_IDX, ROWS, catClass } from '../slots.js';
import { today, addDays, dow, fmtLong, fmtTitle } from '../dates.js';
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

function prayerCards(d) {
  return PRAYERS.map((p, pi) => {
    const st = disp(d, FARZ_IDX[pi]);
    const txt = st === 'prayed' ? 'Farz prayed' : st === 'madeup' ? 'Farz made up' : st === 'missed' ? 'Farz missed' : '';
    const sub = (p === 'zohar' && dow(d) === 5) ? "Jumu'ah day" : txt;
    const swap = (p === 'zohar' && dow(d) === 5 && d <= today())
      ? '<button class="sr sr-focus" data-a="swap-face" data-d="' + d + '">Switch Zohar between Jumu\'ah (2 rakat) and 4 farz. Now: ' + (faceOf(d) === 'jumuah' ? "Jumu'ah" : '4 farz') + '</button>' : '';
    return '<div class="card"><h2 class="ct"><span>' + PNAME[p] + '</span><small class="' + st + '">' + sub + '</small></h2><div class="gr">' +
      ROWS[pi].map(i => chip(d, i)).join('') + '</div>' + swap + '</div>';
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

// The Today tab: one day (today unless the user stepped back or picked a day in the calendar).
export function dayView(d) {
  const T = today(), start = store.getMeta().startDate;
  const note = d === T ? '' : '<div class="sub">' + (d === addDays(T, -1) ? 'Yesterday' : 'Past day') + '</div>';
  const head = '<div class="top"><div><h1 class="h1 dt"><span class="sr">' + fmtLong(d) + '</span><span aria-hidden="true">' + fmtTitle(d) + '</span></h1>' + note + '</div>' +
    '<div class="navs"><button data-a="open-cal" aria-label="Calendar">' + CAL_ICON + '</button>' +
    '<button data-a="td-prev" aria-label="Previous day" ' + (d <= start ? 'disabled' : '') + '><span aria-hidden="true">‹</span></button>' +
    '<button data-a="td-next" aria-label="Next day" ' + (d >= T ? 'disabled' : '') + '><span aria-hidden="true">›</span></button></div></div>' +
    backupBanner() +
    '<div class="metrics"><div class="mc"><span>Farz streak</span><b>' + farzStreak() + '</b> <small>prayers</small></div>' +
    '<button class="mc" data-a="tab" data-t="owed"><span>Farz owed</span><b>' + owedList().length + '</b> <small>prayers</small></button></div>';
  return head + prayerCards(d);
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
