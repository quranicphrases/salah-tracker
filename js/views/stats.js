// Stats tab: Month / Year / All time.
import { PRAYERS, PNAME, CATEGORIES } from '../slots.js';
import { today, addDays, ymd, dow, DAYN, MON, fmtShort } from '../dates.js';
import * as store from '../store.js';
import { calc, pctOf, farzStreak, farzBest, prayerStreak } from '../rules.js';
import { S } from '../state.js';

function heat(from, to, cell, data, start) {
  const first = addDays(from, -dow(from)), arr = [];
  for (let d = first; d <= to; d = addDays(d, 1)) {
    let c = 'transparent';
    if (d >= from && d >= start) {
      const n = data[d];
      c = n === undefined ? 'transparent' : n === 5 ? '#1D9E75' : n === 4 ? '#5DCAA5' : n === 3 ? '#9FE1CB' : '#F09595';
    }
    arr.push('<i style="background:' + c + '" ></i>');
  }
  return '<div class="heat" aria-hidden="true" style="grid-template-rows:repeat(7,' + cell + 'px);grid-auto-columns:' + cell + 'px">' + arr.join('') + '</div>';
}
const bars = (items, color) => items.map(x =>
  '<div class="bar"><span>' + x[0] + '</span><div aria-hidden="true"><b style="width:' + x[1] + '%;background:' + color + '"></b></div><em>' + x[2] + '</em></div>').join('');

export function shiftStats(delta) {
  if (S.mode === 'year') S.y += delta;
  else { const d = new Date(S.y, S.m + delta, 1); S.y = d.getFullYear(); S.m = d.getMonth(); }
}

export function statsView() {
  const T = today(), st = store.getMeta().startDate;
  let first, last, title;
  if (S.mode === 'month') { first = ymd(new Date(S.y, S.m, 1)); last = ymd(new Date(S.y, S.m + 1, 0)); title = MON[S.m] + ' ' + S.y; }
  else if (S.mode === 'year') { first = S.y + '-01-01'; last = S.y + '-12-31'; title = String(S.y); }
  else { first = st; last = T; title = 'Since ' + fmtShort(st); }
  const from = first < st ? st : first, to = last > T ? T : last;
  const prevOff = S.mode === 'all' || first <= st, nextOff = S.mode === 'all' || last >= T;
  const o = calc(from, to), pct = pctOf(o);
  const C = 2 * Math.PI * 38, dash = pct === null ? 0 : pct / 100 * C;

  let ins = '';
  if (o.missed === 0 && o.prayed + o.madeup > 0) ins = 'No missed farz in this period.';
  else if (o.missed > 0) {
    const top = PRAYERS.slice().sort((a, b) => o.byP[b] - o.byP[a])[0];
    ins = PNAME[top] + ' is ' + Math.round(o.byP[top] / o.missed * 100) + '% of the farz you missed.';
    const ws = o.wk.map((m, w) => ({ r: o.wkDays[w] ? m / o.wkDays[w] : null, w })).filter(x => x.r !== null && o.wkDays[x.w] >= 3);
    if (ws.length > 2) { ws.sort((a, b) => a.r - b.r); ins += ' Your best day is ' + DAYN[ws[0].w] + ' and your hardest is ' + DAYN[ws[ws.length - 1].w] + '.'; }
  }

  let hFrom = from, hCell = 4, hTitle = 'Every day';
  if (S.mode === 'month') hCell = 26;
  else if (S.mode === 'all') { hFrom = addDays(T, -364); if (hFrom < st) hFrom = st; hTitle = 'Last 12 months'; }
  const hData = hFrom === from ? o.days : calc(hFrom, to).days;

  let pbars = '', pbText = '';
  if (S.mode === 'year') {
    const cols = [], lb = [], tx = [];
    for (let m = 0; m < 12; m++) {
      const f = ymd(new Date(S.y, m, 1)), l = ymd(new Date(S.y, m + 1, 0));
      let h = 2, c = 'var(--line)';
      if (l >= st && f <= T) {
        const p = pctOf(calc(f < st ? st : f, l > T ? T : l));
        if (p !== null) { h = Math.max(3, p * .7); c = '#1D9E75'; }
        tx.push(MON[m] + ' ' + (p === null ? 'no data' : p + '%'));
      }
      cols.push('<div style="height:' + h + 'px;background:' + c + '"></div>');
      lb.push('<div>' + 'JFMAMJJASOND'[m] + '</div>');
    }
    pbText = tx.join(', ');
    pbars = '<h2 class="sh"><span>Farz prayed on time, by month</span></h2><div class="cols" aria-hidden="true" style="height:72px">' + cols.join('') + '</div><div class="lbls" aria-hidden="true">' + lb.join('') + '</div><p class="sr">' + pbText + '</p>';
  } else if (S.mode === 'all') {
    const cols = [], lb = [], tx = [];
    for (let y = +st.slice(0, 4); y <= +T.slice(0, 4); y++) {
      const p = pctOf(calc(y + '-01-01' < st ? st : y + '-01-01', y + '-12-31' > T ? T : y + '-12-31'));
      tx.push(y + ' ' + (p === null ? 'no data' : p + '%'));
      cols.push('<div style="height:' + (p === null ? 2 : Math.max(3, p * .7)) + 'px;background:#1D9E75"></div>');
      lb.push('<div>' + String(y).slice(2) + '</div>');
    }
    const w = Math.max(60, cols.length * 46);
    pbText = tx.join(', ');
    pbars = '<h2 class="sh"><span>Farz prayed on time, by year</span></h2><div class="cols" aria-hidden="true" style="height:72px;max-width:' + w + 'px">' + cols.join('') + '</div><div class="lbls" aria-hidden="true" style="max-width:' + w + 'px">' + lb.join('') + '</div><p class="sr">' + pbText + '</p>';
  }

  const maxM = Math.max(1, ...PRAYERS.map(p => o.byP[p]));
  const missBars = bars(PRAYERS.slice().sort((a, b) => o.byP[b] - o.byP[a]).map(p => [PNAME[p], o.byP[p] / maxM * 100, o.byP[p]]), '#E24B4A');
  const rates = o.wk.map((m, w) => (o.wkDays[w] ? m / o.wkDays[w] : 0)), maxR = Math.max(.0001, ...rates);
  const wk = rates.map(r => '<div style="height:' + Math.max(3, r / maxR * 52) + 'px;background:' + (r <= maxR * .35 ? '#1D9E75' : '#E24B4A') + '"></div>').join('');
  const wkText = DAYN.map((n, w) => n + ' ' + Math.round(rates[w] * 100) + '% missed').join(', ');
  const wl = 'SMTWTFS'.split('').map(x => '<div>' + x + '</div>').join('');
  const op = k => (o.opt[k][1] ? Math.round(o.opt[k][0] / o.opt[k][1] * 100) : 0);
  const optBars = bars(['witr', 'sunnah', 'nafl'].map(k => [CATEGORIES[k].name, op(k), op(k) + '%']), '#1D9E75');
  const streakTiles = PRAYERS.map((p, k) => { const s = prayerStreak(k); return '<div class="tile"><span>' + PNAME[p] + '</span><b>' + s.cur + '</b><span>best ' + s.best + '</span></div>'; }).join('');
  const fmt = n => n.toLocaleString();

  return '<div class="top" style="margin-bottom:0"><h1 class="h1">Stats</h1>' +
    (S.mode === 'all' ? '<span class="sub">' + title + '</span>'
      : '<div class="pn"><button data-a="st-prev" aria-label="Earlier" ' + (prevOff ? 'disabled' : '') + '>‹</button>' + title + '<button data-a="st-next" aria-label="Later" ' + (nextOff ? 'disabled' : '') + '>›</button></div>') + '</div>' +
    '<div class="seg" role="group" aria-label="Period">' + ['month', 'year', 'all'].map(m => '<button data-a="st-mode" data-m="' + m + '" aria-pressed="' + (S.mode === m) + '" class="' + (S.mode === m ? 'on' : '') + '">' + ({ month: 'Month', year: 'Year', all: 'All time' })[m] + '</button>').join('') + '</div>' +
    '<div class="ringrow"><svg width="104" height="104" viewBox="0 0 92 92" role="img" aria-label="' + (pct === null ? 'No data' : pct + ' percent of farz prayed on time') + '">' +
    '<circle cx="46" cy="46" r="38" fill="none" stroke="var(--surface)" stroke-width="9"/><circle cx="46" cy="46" r="38" fill="none" stroke="#1D9E75" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + dash + ' ' + C + '" transform="rotate(-90 46 46)"/>' +
    '<text x="46" y="45" text-anchor="middle" font-size="20" font-weight="600" fill="var(--text)">' + (pct === null ? '–' : pct + '%') + '</text><text x="46" y="60" text-anchor="middle" font-size="9" fill="var(--text2)">on time</text></svg>' +
    '<div class="col"><div class="mc"><span>Farz streak</span><b>' + farzStreak() + '</b> <small>prayers</small></div><div class="mc"><span>Best streak</span><b>' + farzBest() + '</b> <small>prayers</small></div></div></div>' +
    '<div class="hint" style="text-align:center">' + fmt(o.prayed) + ' on time · ' + fmt(o.madeup) + ' made up · ' + fmt(o.missed) + ' missed</div>' +
    (ins ? '<div class="ins">' + ins + '</div>' : '') +
    '<h2 class="sh"><span>' + hTitle + '</span><small>farz on time per day</small></h2>' + heat(hFrom, to, hCell, hData, st) +
    '<div class="legend" aria-hidden="true"><span><i style="background:#F09595;border-radius:2px"></i>0 to 2</span><span><i style="background:#9FE1CB;border-radius:2px"></i>3</span><span><i style="background:#5DCAA5;border-radius:2px"></i>4</span><span><i style="background:#1D9E75;border-radius:2px"></i>All 5</span></div>' +
    pbars +
    '<h2 class="sh"><span>Streak by prayer</span><small>days in a row</small></h2><div class="g5">' + streakTiles + '</div>' +
    '<h2 class="sh"><span>Missed farz by prayer</span><small>' + o.missed + ' total</small></h2>' + missBars +
    '<h2 class="sh"><span>Miss rate by weekday</span></h2><div class="cols" aria-hidden="true" style="height:56px">' + wk + '</div><div class="lbls" aria-hidden="true">' + wl + '</div><p class="sr">' + wkText + '</p>' +
    '<h2 class="sh"><span>Beyond farz</span><small>done on past days</small></h2>' + optBars +
    '<div class="g3" style="margin-top:12px"><div class="mc"><span>Jumu\'ah</span><b>' + o.fri[0] + '</b> <small>of ' + o.fri[1] + '</small></div><div class="mc"><span>Perfect days</span><b>' + o.perfectDays + '</b></div><div class="mc"><span>Perfect weeks</span><b>' + o.perfectWeeks + '</b></div></div>' +
    '<div class="g3" style="margin-top:8px"><div class="mc"><span>Farz prayed</span><b>' + fmt(o.prayed) + '</b></div><div class="mc"><span>Made up</span><b>' + fmt(o.madeup) + '</b></div><div class="mc"><span>Rakat</span><b>' + fmt(o.rakat) + '</b></div></div>';
}
