// First-run tour and Friday tip: interactive mini-screens in a sandbox. Nothing here reads or writes the user's data.
import { SLOTS, PNAME, ROWS, PRAYERS, FARZ_IDX, catClass } from '../slots.js';
import { isIOS, isDesktop } from '../pwa.js';
import { fx } from './modal.js';

const slot = k => SLOTS.findIndex(s => s.k === k);
const STATE_TEXT = { open: 'not marked', prayed: 'prayed', madeup: 'made up', missed: 'missed' };
const ICON = { prayed: '✓ ', madeup: '↻ ', missed: '✕ ', open: '' };

let D;
export function resetDemo() {
  D = { v: {}, face: 'jumuah', tried: false, msg: '', cal: 'today', calDay: 0, after: false, inst: false, loc: false,
    owed: [{ id: 'a', p: 'fajr', r: 2, date: 'Fri 20 Nov', done: false }, { id: 'b', p: 'asr', r: 4, date: 'Thu 19 Nov', done: false }] };
}
resetDemo();
export const tourEnter = () => { D.msg = ''; D.tried = false; D.cal = 'today'; D.after = false; D.inst = false; D.loc = false; };

const stateOf = (v, farz) => (v === 1 || v === 3) ? 'prayed' : v === 2 ? 'madeup' : (farz ? 'missed' : 'open');

// One sandbox box. k identifies it for the click handler; opts: label, n, lp (long-press), pulse, farzMissed.
function chip(i, v, k, o = {}) {
  const s = SLOTS[i], st = stateOf(v, o.missed), label = o.label || s.label, n = o.n || s.r;
  const name = PNAME[s.p] + ', ' + n + ' rakat ' + (o.name || label).toLowerCase() + ', ' + STATE_TEXT[st];
  return '<button class="chip ' + catClass(i) + (o.lp ? ' dlp' : '') + (o.pulse && !D.tried ? ' pulse' : '') + ' ' + st + '" data-a="demo-chip" data-k="' + k +
    '" aria-label="' + name + '" aria-pressed="' + (st === 'prayed' || st === 'madeup') + '"><span class="l" aria-hidden="true">' + label +
    '</span><span class="n" aria-hidden="true">' + ICON[st] + n + '</span></button>';
}
const val = k => D.v[k] || 0;
const card = (title, boxes, extra = '') => '<div class="card"><h3 class="ct"><span>' + title + '</span></h3><div class="gr">' + boxes + '</div>' + extra + '</div>';
const result = () => '<p class="tour-result">' + D.msg + '</p>';
const hint = t => '<p class="tour-hint">' + t + '</p>';

function fridayCard(pulse) {
  const k = 'zohar_4_farz', jum = D.face === 'jumuah';
  return card('Zohar · Friday',
    chip(slot('zohar_4_sunnat'), val('zohar_4_sunnat'), 'zohar_4_sunnat') +
    chip(slot(k), val(k), k, { lp: true, pulse, label: jum ? "Jumu'ah" : 'Farz', n: jum ? 2 : 4, name: jum ? "Jumu'ah farz" : 'farz' }) +
    chip(slot('zohar_2_sunnat'), val('zohar_2_sunnat'), 'zohar_2_sunnat') + chip(slot('zohar_2_nafl'), val('zohar_2_nafl'), 'zohar_2_nafl'),
    '<button class="sr sr-focus" data-a="demo-swap">Switch Zohar between Jumu\'ah (2 rakat) and 4 farz</button>');
}

function owedDemo() {
  const open = D.owed.filter(x => !x.done), done = D.owed.filter(x => x.done);
  const row = (x, btn) => '<div class="it"><div><b>' + PNAME[x.p] + ' <span class="r">' + x.r + ' rakat farz</span></b><small>' + x.date + '</small></div>' + btn + '</div>';
  return '<h3 class="sh"><span>Owed</span><small>' + open.length + ' left</small></h3>' +
    (open.length ? open.map((x, j) => row(x, '<button class="btn p' + (j === 0 && !D.tried ? ' pulse' : '') + '" data-a="demo-made" data-id="' + x.id + '" aria-label="Made up, ' + PNAME[x.p] + ' ' + x.date + '">Made up</button>')).join('') : '<p class="sub">Nothing owed.</p>') +
    (done.length ? '<h3 class="sh"><span>Recently made up</span></h3>' + done.map(x => row(x, '<button class="btn" data-a="demo-undo" data-id="' + x.id + '" aria-label="Undo, ' + PNAME[x.p] + ' ' + x.date + '">Undo</button>')).join('') : '');
}

const CAL_ICON = '<svg viewBox="0 0 24 24" focusable="false" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';

// Small copy of the calendar list and of the Today screen, with a fixed sample (the tour's own dates, never the user's).
const DAYS = [{ w: 'Fri', n: 20, m: 'Nov', f: ['prayed', 'prayed', 'prayed', 'open', 'open'], long: 'Friday 20 November' },
  { w: 'Thu', n: 19, m: 'Nov', f: ['prayed', 'prayed', 'prayed', 'prayed', 'missed'], long: 'Thursday 19 November' },
  { w: 'Wed', n: 18, m: 'Nov', f: ['prayed', 'madeup', 'prayed', 'prayed', 'prayed'], long: 'Wednesday 18 November' }];
function miniRow(x, j) {
  const cols = ROWS.map((r, pi) => '<div class="g' + (pi === 4 ? ' wide' : '') + (pi === 1 || pi === 3 ? ' r' : '') + '"><span class="gl">' + PNAME[PRAYERS[pi]] + '</span>' +
    r.map(i => '<i class="' + catClass(i) + ' ' + (FARZ_IDX[pi] === i ? x.f[pi] : 'open') + '"></i>').join('') + '</div>').join('');
  return '<button class="drow' + (j === 0 ? ' today' : '') + (x.w === 'Fri' ? ' fri' : '') + (j === 0 && D.cal === 'list' ? ' pulse' : '') + '" data-a="demo-cal" data-to="day" data-d="' + j + '" aria-label="' + x.long + ', tap to open">' +
    '<div class="dd" aria-hidden="true"><span class="wd">' + x.w + '</span><span>' + x.n + '</span><span>' + x.m + '</span></div><div class="dl" aria-hidden="true">' + cols + '</div></button>';
}
function calDemo() {
  if (D.cal === 'list') return '<div class="top"><h3 class="h1 dt">Calendar</h3></div>' + DAYS.map(miniRow).join('');
  const x = DAYS[D.cal === 'day' ? D.calDay : 0], i = FARZ_IDX[0], f = x.f[0];
  return '<div class="top"><div><h3 class="h1 dt">' + x.w + ' ' + x.n + ' ' + x.m + '</h3>' + (D.cal === 'day' ? '<div class="sub">Past day</div>' : '') + '</div>' +
    '<div class="navs"><button data-a="demo-cal" data-to="list" aria-label="Calendar icon, tap to open the calendar" class="' + (D.cal === 'today' ? 'pulse' : '') + '">' + CAL_ICON + '</button></div></div>' +
    '<div class="card"><h3 class="ct"><span>Fajr</span></h3><div class="gr">' +
    ROWS[0].map(k => '<span class="chip ' + catClass(k) + ' ' + (k === i ? f : 'open') + '" aria-hidden="true"><span class="l">' + SLOTS[k].label + '</span><span class="n">' + (k === i && f !== 'open' ? ICON[f] : '') + SLOTS[k].r + '</span></span>').join('') + '</div></div>';
}

const RECAP = [['Tap a box', 'Mark a prayer'], ['Press and hold', "Switch Jumu'ah and 4 farz"], ['Owed tab', 'Make up missed farz'], ['Calendar icon', 'Open another date'], ['Settings → Location', 'Red when next prayer starts'], ['Settings → App', 'Install, pop-up help']];
function locDemo() {
  return '<div class="field"><div>Latitude</div><span class="num demo-num">' + (D.loc ? '24.86' : '–') + '</span></div>' +
    '<div class="field"><div>Longitude</div><span class="num demo-num">' + (D.loc ? '67.01' : '–') + '</span></div>' +
    '<div class="field"><div>Use my location<small>Your browser asks first.</small></div><button class="btn p' + (D.tried ? '' : ' pulse') + '" data-a="demo-loc">Use</button></div>';
}
function settingsDemo() {
  const how = isIOS() ? 'Safari → Share → Add to Home Screen' : isDesktop() ? 'Install icon in the address bar, or Install below' : 'Browser menu → Install app, or Install below';
  return '<p class="tour-how">' + how + '</p>' + (D.inst
    ? '<div class="field"><div>Install app<small>Installed on this device.</small></div></div>'
    : '<div class="field"><div>Install app<small>Opens like an app and works offline.</small></div><button class="btn p' + (D.tried ? '' : ' pulse') + '" data-a="demo-install">Install</button></div>') +
    '<div class="field"><div>Pop-up help<small>If Google sign-in does not open.</small></div><button class="btn" data-a="demo-popup">Open</button></div>';
}

// Every step has the same parts: key (the control), title (what it does), one caption, a small screen, a fixed hint, a result line.
const STEPS = [
  { key: 'Tap a box', title: 'Mark a prayer', cap: 'Tap a box when you have prayed.',
    body: () => card('Fajr', chip(slot('fajr_2_sunnat'), val('fajr_2_sunnat'), 'fajr_2_sunnat') + chip(slot('fajr_2_farz'), val('fajr_2_farz'), 'fajr_2_farz', { pulse: true })),
    hint: 'Keep tapping the farz box to see each state.' },
  { key: 'Shapes and colours', title: 'Read the boxes', cap: 'An unmarked farz turns red when the next prayer starts.',
    body: () => '<div class="seg" role="group" aria-label="When">' + [['today', 'Now'], ['next', 'Next prayer starts']].map(t => '<button data-a="demo-time" data-t="' + t[0] + '" aria-pressed="' + (D.after === (t[0] === 'next')) + '" class="' + (D.after === (t[0] === 'next') ? 'on' : '') + (t[0] === 'next' && !D.tried ? ' pulse' : '') + '">' + t[1] + '</button>').join('') + '</div>' +
      card('Isha', ['isha_4_sunnat', 'isha_4_farz', 'isha_2_sunnat', 'isha_2_nafl_1', 'isha_3_witr', 'isha_2_nafl_2'].map(k => chip(slot(k), val(k), k, { missed: D.after && SLOTS[slot(k)].cat === 'farz' })).join('')),
    hint: 'Squares: farz, witr. Circles: sunnat, nafl. Without a location, red appears at midnight.' },
  { key: 'Press and hold', title: "Switch Jumu'ah and 4 farz", cap: 'On Fridays, hold the Zohar box.',
    body: () => fridayCard(true), hint: 'Hold the glowing box for a moment.' },
  { key: 'Owed tab', title: 'Make up missed farz', cap: 'Missed farz are listed here.',
    body: () => owedDemo(), hint: 'Tap Made up. Undo brings it back.' },
  { key: 'Calendar icon', icon: true, title: 'Open another date', cap: 'Tap the icon at the top of Home.',
    body: () => calDemo(), hint: 'Tap the icon, then tap a day.' },
  { key: 'Settings → Location', title: 'Set your location', cap: 'Used only to time the red boxes.',
    body: () => locDemo(), hint: 'Tap Use my location. Nothing is asked or saved here.' },
  { key: 'Settings → App', title: 'Install and pop-ups', cap: 'Both have a row in Settings → App.',
    body: () => settingsDemo(), hint: () => 'Tap Install, then Open on Pop-up help.' },
  { key: 'Recap', title: "You're ready", cap: 'Replay this tour from Settings → App.',
    body: () => '<ul class="recap">' + RECAP.map(r => '<li><b>' + r[0] + '</b><span>' + r[1] + '</span></li>').join('') + '</ul>', hint: '', plain: true }
];
export const TOUR_STEPS = STEPS.length;

function stepBody(s) {
  return '<span class="key">' + (s.icon ? '<span class="tour-ic">' + CAL_ICON + '</span> ' : '') + s.key + '</span><h2 id="modal-title">' + s.title + '</h2><p class="tour-cap">' + s.cap + '</p>' +
    '<div class="stage' + (s.plain ? ' plain' : '') + '">' + s.body() + '</div>' + (s.hint ? hint(typeof s.hint === 'function' ? s.hint() : s.hint) + result() : '');
}

export function tourHtml(step) {
  const s = STEPS[step], last = step === STEPS.length - 1;
  return fx('full', '<span class="sub">Step ' + (step + 1) + ' of ' + STEPS.length + '</span>' + (last ? '<span></span>' : '<button class="skip" data-a="modal-close">Skip</button>'),
    stepBody(s),
    '<div class="dots" aria-hidden="true">' + STEPS.map((_, i) => '<i class="' + (i === step ? 'on' : '') + '"></i>').join('') + '</div>' +
    '<div class="tour-nav">' + (step ? '<button class="btn" data-a="tour-back">Back</button>' : '<span></span>') +
    '<button class="btn p" data-a="tour-next">' + (last ? 'Done' : 'Next') + '</button></div>');
}

export function fridayHtml() {
  return fx('full', '<span class="sub">Tip</span><button class="skip" data-a="modal-close" aria-label="Close">Close</button>',
    stepBody({ key: 'Press and hold', title: "Switch Jumu'ah and 4 farz", cap: "It's Friday. Hold the Zohar box.", body: () => fridayCard(true), hint: 'Hold the glowing box. Nothing here is saved.' }),
    '<div class="tour-nav"><span></span><button class="btn p" data-a="modal-close">Got it</button></div>');
}

// Handles a tap inside a sandbox screen; returns the sentence to show and announce.
export function demoAction(el) {
  const a = el.dataset.a;
  D.tried = true;
  if (a === 'demo-swap') return swap();
  if (a === 'demo-time') { D.after = el.dataset.t === 'next'; return D.msg = D.after ? 'The time ended, so the unmarked farz is red.' : 'Before the next prayer starts, unmarked boxes stay white.'; }
  if (a === 'demo-loc') { D.loc = true; return D.msg = 'Saved. Boxes now turn red when the next prayer starts.'; }
  if (a === 'demo-install') { D.inst = true; return D.msg = 'Installed. The row now says so.'; }
  if (a === 'demo-popup') return D.msg = 'It lists how to allow the Google sign-in pop-up. Always available.';
  if (a === 'demo-cal') {
    D.cal = el.dataset.to; D.calDay = +el.dataset.d || 0;
    return D.msg = D.cal === 'list' ? 'The calendar lists every day.' : 'That day opened in Today.';
  }
  if (a === 'demo-made' || a === 'demo-undo') {
    const x = D.owed.find(o => o.id === el.dataset.id);
    if (x) x.done = a === 'demo-made';
    return D.msg = a === 'demo-made' ? 'Made up. It moved down.' : 'Undone. Owed again.';
  }
  const k = el.dataset.k;
  const i = slot(k), farz = SLOTS[i].cat === 'farz', v = val(k);
  if (k === 'zohar_4_farz' && D.face === 'jumuah') { D.v[k] = v === 3 ? 0 : 3; }
  else D.v[k] = farz ? (v + 1) % 3 : (v ? 0 : 1);
  const nv = D.v[k];
  if (!nv) return D.msg = 'Cleared.';
  if (nv === 2) return D.msg = 'Made up late: amber.';
  return D.msg = (k === 'isha_3_witr' ? 'Witr prayed.' : farz ? 'Farz prayed: green.' : 'Prayed: light green.');
}

function swap() {
  const k = 'zohar_4_farz', v = val(k);
  D.face = D.face === 'jumuah' ? 'farz4' : 'jumuah';
  D.v[k] = v === 3 ? 1 : v === 1 ? 3 : 0;
  return D.msg = D.face === 'jumuah' ? "Now Jumu'ah, 2 rakat." : 'Now the usual 4 farz.';
}
