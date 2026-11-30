// Owed tab: missed farz, latest first, with Made up / Undo.
import { SLOTS, PRAYERS, PNAME, ZOHAR_FARZ } from '../slots.js';
import { today, dow, diffDays, fmtShort } from '../dates.js';
import * as store from '../store.js';
import { owedList } from '../rules.js';

const row = (x, T) => {
  const s = SLOTS[x.i], jum = x.i === ZOHAR_FARZ && dow(x.d) === 5;
  return '<div class="it"><div><b>' + PNAME[s.p] + ' <span class="r">' + s.r + ' rakat farz</span></b><small>' + fmtShort(x.d) + ', ' + diffDays(x.d, T) + ' days ago' +
    (jum ? " · Jumu'ah missed" : '') + '</small></div><button class="btn p" data-a="owed-made" data-d="' + x.d + '" data-i="' + x.i + '">Made up</button></div>';
};

export function recentMadeUp() {
  return store.getPref('recent', []);
}
export function pushRecent(d, i) {
  store.setPref('recent', [{ d, i }].concat(recentMadeUp().filter(r => !(r.d === d && r.i === i))).slice(0, 30));
}
export function dropRecent(d, i) {
  store.setPref('recent', recentMadeUp().filter(r => !(r.d === d && r.i === i)));
}

export function owedView() {
  const T = today(), list = owedList().reverse(), by = { fajr: 0, zohar: 0, asr: 0, maghrib: 0, isha: 0 };
  list.forEach(x => by[SLOTS[x.i].p]++);
  const recent = recentMadeUp().filter(r => store.getVal(r.d, r.i) === 2).slice(0, 10);
  const rec = recent.map(x => {
    const s = SLOTS[x.i];
    return '<div class="it"><div><b>' + PNAME[s.p] + ' <span class="r">' + s.r + ' rakat farz</span></b><small>' + fmtShort(x.d) + '</small></div>' +
      '<button class="btn" data-a="owed-undo" data-d="' + x.d + '" data-i="' + x.i + '">Undo</button></div>';
  }).join('');
  return '<h1 class="h1" style="margin:2px 2px 10px">Owed</h1>' +
    '<div class="hero"><span>Farz owed (qaza)</span><b>' + list.length + '</b><div class="tiles">' +
    PRAYERS.map(p => '<div class="tile' + (by[p] ? '' : ' z') + '"><span>' + PNAME[p] + '</span><b>' + by[p] + '</b></div>').join('') + '</div></div>' +
    (list.length
      ? '<h2 class="sh"><span>Latest first</span><small>Showing ' + Math.min(5, list.length) + ' of ' + list.length + '</small></h2>' + list.slice(0, 5).map(x => row(x, T)).join('')
      : '<div class="empty"><b>Nothing owed</b>Every farz since your start date is prayed or made up.</div>') +
    (recent.length ? '<h2 class="sh"><span>Recently made up</span><small>Last ' + recent.length + '</small></h2>' + rec : '') +
    '<div class="hint">Owed means missed farz, shown red on the calendar. Made up turns the box amber and moves it to Recently made up, where Undo returns it to missed. Witr can\'t be made up, so it never appears here.</div>';
}
