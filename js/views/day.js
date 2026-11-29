// Today tab and the day view opened from the calendar (same layout), plus the first-run welcome card.
import { SLOTS, PRAYERS, PNAME, FARZ_IDX, ROWS, catClass } from '../slots.js';
import { today, addDays, dow, fmtLong } from '../dates.js';
import * as store from '../store.js';
import { disp, owedList, farzStreak } from '../rules.js';
import { faceOf, isJumuahBox } from '../interactions.js';
import { getState } from '../sync/sync.js';
import { STALE_BACKUP_DAYS } from '../config.js';
import { DEV } from '../dev.js';

function chip(d, i) {
  const s = SLOTS[i], st = disp(d, i);
  let label = s.label, n = s.r, lp = '';
  if (isJumuahBox(d, i)) {
    lp = ' lp';
    if (faceOf(d) === 'jumuah') { label = "Jumu'ah"; n = 2; } else { label = 'Farz'; n = 4; }
  }
  const ic = st === 'prayed' ? '✓ ' : st === 'madeup' ? '↻ ' : st === 'missed' ? '✕ ' : '';
  return '<button class="chip ' + catClass(i) + lp + ' ' + st +
    '" data-a="chip" data-d="' + d + '" data-i="' + i + '"><span class="l">' + label + '</span><span class="n">' + ic + n + '</span></button>';
}

function prayerCards(d) {
  return PRAYERS.map((p, pi) => {
    const st = disp(d, FARZ_IDX[pi]);
    const txt = st === 'prayed' ? 'Farz prayed' : st === 'madeup' ? 'Farz made up' : st === 'missed' ? 'Farz missed' : '';
    const sub = (p === 'zohar' && dow(d) === 5) ? "Jumu'ah day" : txt;
    return '<div class="card"><div class="ct"><span>' + PNAME[p] + '</span><small class="' + st + '">' + sub + '</small></div><div class="gr">' +
      ROWS[pi].map(i => chip(d, i)).join('') + '</div></div>';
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

export function dayView(d, mode) {
  const T = today();
  let head;
  if (mode === 'tab') {
    const start = store.getMeta().startDate;
    const title = d === T ? 'Today' : (d === addDays(T, -1) ? 'Yesterday' : 'Past day');
    head = '<div class="top"><div class="h1">' + title + ' <span class="hdate">' + fmtLong(d) + '</span></div>' +
      '<div class="navs"><button data-a="td-prev" aria-label="Previous day" ' + (d <= start ? 'disabled' : '') + '>‹</button>' +
      '<button data-a="td-next" aria-label="Next day" ' + (d >= T ? 'disabled' : '') + '>›</button></div></div>' +
      backupBanner() +
      '<div class="metrics"><div class="mc"><span>Farz streak</span><b>' + farzStreak() + '</b> <small>prayers</small></div>' +
      '<button class="mc" data-a="tab" data-t="owed"><span>Farz owed</span><b>' + owedList().length + '</b> <small>prayers</small></button></div>';
  } else {
    const start = store.getMeta().startDate;
    head = '<div class="top"><button class="link" data-a="back">‹ Calendar</button><span class="tag ' + (d === T ? 'green' : 'amber') + '">' + (d === T ? 'Today' : 'Past day') + '</span></div>' +
      '<div class="daynav"><button data-a="day-prev" aria-label="Previous day" ' + (d <= start ? 'disabled' : '') + '>‹</button>' +
      '<div><div class="h2">' + fmtLong(d) + '</div><div class="sub">Changes save as you tap</div></div>' +
      '<button data-a="day-next" aria-label="Next day" ' + (d >= T ? 'disabled' : '') + '>›</button></div>';
  }
  return head + prayerCards(d);
}

export function welcomeView() {
  return '<div class="top"><div class="h1">Welcome</div></div>' +
    '<div class="hero"><b style="font-size:20px">Salah (namaz) tracker</b>' +
    '<p class="sub" style="margin:8px 0 0">Mark farz, witr, sunnat and nafl for Fajr, Zohar, Asr, Maghrib and Isha. Anything you don\'t mark by midnight counts as missed, and missed farz shows up under Owed (qaza) so you can make it up.</p></div>' +
    '<div class="field"><div>When do you want to start tracking?<small>Days before this date are ignored. You can change it later in Settings.</small></div><input type="date" id="welcomeDate" value="' + today() + '" max="' + today() + '"></div>' +
    '<div class="stack"><button class="btn p wide" data-a="welcome-start">Start tracking</button>' +
    '<button class="btn wide" data-a="welcome-import">Import a backup file</button>' +
    (DEV ? '<button class="btn wide" data-a="welcome-sample">Try with sample data</button>' : '') + '</div>' +
    '<div class="hint">Your data stays in this browser. You can also connect Google Drive backup in Settings.</div>';
}
