// Entry point: UI state, routing, rendering and event handling. Views never write; actions here call store/sync.
import * as store from './store.js';
import * as sync from './sync/sync.js';
import { S } from './state.js';
import { today, addDays } from './dates.js';
import { tapBox, swapFace } from './interactions.js';
import { dayView, welcomeView } from './views/day.js';
import { calView, currentMonth, calGoto, calReset, calExtendUp, calExtendDown, calCanUp, calCanDown, addMonths, monthBounds } from './views/calendar.js';
import { owedView, pushRecent, dropRecent } from './views/owed.js';
import { statsView, shiftStats } from './views/stats.js';
import { settingsView } from './views/settings.js';
import { categoryCss } from './slots.js';
import { DEV } from './dev.js';
import { initPwa, subscribePwa, installApp, requestCheck, applyUpdate, isDesktop } from './pwa.js';
import { popupHelpHtml, defaultHelpTab } from './views/modal.js';
import * as auth from './sync/auth.js';

const app = document.getElementById('app');
const viewEl = document.getElementById('view');
const fileInput = document.getElementById('file');
const modalEl = document.getElementById('modal');
let lpFired = false;

// The Today tab shows the real today unless the user stepped back; clamped to start date..today.
function todayTabDay() {
  const T = today(), start = store.getMeta().startDate;
  if (!S.todayDay || S.todayDay >= T) return T;
  return S.todayDay < start ? start : S.todayDay;
}

function render(resetScroll) {
  const keep = viewEl.scrollTop;
  let h;
  if (S.tab === 'settings') h = settingsView();
  else if (!store.getMeta().onboarded) h = welcomeView();
  else if (S.tab === 'today') h = dayView(todayTabDay(), 'tab');
  else if (S.tab === 'calendar') h = S.openDay ? dayView(S.openDay, 'cal') : calView();
  else if (S.tab === 'owed') h = owedView();
  else h = statsView();
  viewEl.innerHTML = h;
  viewEl.scrollTop = resetScroll ? 0 : keep;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === S.tab));
  if (resetScroll && isCalendarList()) {
    calAdjusting = true;
    scrollCalendarTarget();
    requestAnimationFrame(() => { calAdjusting = false; calOnScroll(); });
  }
}

/* ---------- Calendar: continuous scrolling across months ---------- */
let calAdjusting = false;
const isCalendarList = () => S.tab === 'calendar' && !S.openDay && store.getMeta().onboarded;
const headHeight = () => { const h = viewEl.querySelector('.calhead'); return h ? h.getBoundingClientRect().height : 0; };

// Where to land when the list is (re)shown: the day just closed, else today's row in this month, else the month's start.
function scrollCalendarTarget() {
  const m = currentMonth();
  let el = null;
  if (S.calFocus) {
    el = viewEl.querySelector('.drow[data-d="' + S.calFocus + '"]');
    S.calFocus = null;
    if (el) { el.scrollIntoView({ block: 'center' }); return; }
  }
  if (m === today().slice(0, 7)) {
    el = viewEl.querySelector('.drow.today');
    if (el) { el.scrollIntoView({ block: 'center' }); return; }
  }
  el = viewEl.querySelector('.msec[data-month="' + m + '"]');
  if (el) el.scrollIntoView({ block: 'start' });
}

// Re-render with a changed month window while keeping the same day row at the same screen position.
function renderKeepingPlace(change) {
  const top = viewEl.getBoundingClientRect().top + headHeight();
  const ref = [...viewEl.querySelectorAll('.drow')].find(r => r.getBoundingClientRect().bottom > top);
  const key = ref && ref.dataset.d, rel = ref ? ref.getBoundingClientRect().top - top : 0;
  calAdjusting = true;
  change();
  render();
  const again = key && viewEl.querySelector('.drow[data-d="' + key + '"]');
  if (again) viewEl.scrollTop += again.getBoundingClientRect().top - top - rel;
  requestAnimationFrame(() => { calAdjusting = false; calOnScroll(); });
}

function updateVisibleMonth() {
  const top = viewEl.getBoundingClientRect().top + headHeight() + 20;
  const sec = [...viewEl.querySelectorAll('.msec')].find(s => s.getBoundingClientRect().bottom > top);
  if (!sec) return;
  const m = sec.dataset.month;
  if (m === store.getPref('calMonth', '')) return;
  store.setPref('calMonth', m);
  const { sm, cm } = monthBounds();
  const input = document.getElementById('jumpMonth');
  if (input && document.activeElement !== input) input.value = m;
  const prev = viewEl.querySelector('[data-a=cal-prev]'), next = viewEl.querySelector('[data-a=cal-next]'), pill = viewEl.querySelector('[data-a=cal-today]');
  if (prev) prev.disabled = m <= sm;
  if (next) next.disabled = m >= cm;
  if (pill) pill.hidden = m === cm;
}

function calOnScroll() {
  if (calAdjusting || !isCalendarList()) return;
  const st = viewEl.scrollTop, room = viewEl.scrollHeight - st - viewEl.clientHeight;
  if (st < 500 && calCanUp()) { renderKeepingPlace(calExtendUp); return; }
  if (room < 500 && calCanDown()) { renderKeepingPlace(calExtendDown); return; }
  updateVisibleMonth();
}
viewEl.addEventListener('scroll', calOnScroll, { passive: true });

function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function renderModal() {
  if (!S.modal) { modalEl.hidden = true; modalEl.innerHTML = ''; return; }
  modalEl.innerHTML = popupHelpHtml(S.modal.tab);
  modalEl.hidden = false;
}
function openPopupHelp() {
  S.modal = { tab: defaultHelpTab() };
  renderModal();
  const c = modalEl.querySelector('.x');
  if (c) c.focus();
}
const closeModal = () => { S.modal = null; renderModal(); };

const SYNC_WARNING = 'Google Drive backup\n\n' +
  '• Use backup on one device only. If you edit on several devices, the newest edit for each day wins and the others are lost.\n' +
  '• It syncs when you open the app, at most once every 24 hours, and from Settings → Sync now.\n' +
  '• In browsers other than Chrome you may have to sign in to Google again every time it syncs.\n\nContinue?';

const A = {
  'td-prev'() { const d = todayTabDay(); if (d > store.getMeta().startDate) { S.todayDay = addDays(d, -1); render(); } },
  'td-next'() { const d = todayTabDay(); if (d < today()) { S.todayDay = addDays(d, 1); render(); } },
  tab(el) { S.tab = el.dataset.t; S.openDay = null; if (S.tab === 'today') S.todayDay = null; if (S.tab === 'calendar') calReset(); render(true); },
  async chip(el) {
    if (lpFired) { lpFired = false; return; }
    await tapBox(el.dataset.d, +el.dataset.i);
  },
  'open-day'(el) { S.openDay = el.dataset.d; render(true); },
  back() { S.calFocus = S.openDay; S.openDay = null; render(true); },
  'day-prev'() { if (S.openDay > store.getMeta().startDate) { S.openDay = addDays(S.openDay, -1); render(true); } },
  'day-next'() { if (S.openDay < today()) { S.openDay = addDays(S.openDay, 1); render(true); } },
  'cal-prev'() { calGoto(addMonths(currentMonth(), -1)); render(true); },
  'cal-next'() { calGoto(addMonths(currentMonth(), 1)); render(true); },
  'cal-today'() { calGoto(monthBounds().cm); render(true); },
  async 'owed-made'(el) {
    const d = el.dataset.d, i = +el.dataset.i;
    pushRecent(d, i);
    await store.setBox(d, i, 2);
  },
  async 'owed-undo'(el) {
    const d = el.dataset.d, i = +el.dataset.i;
    dropRecent(d, i);
    await store.setBox(d, i, 0);
  },
  'st-mode'(el) { S.mode = el.dataset.m; render(true); },
  'st-prev'() { shiftStats(-1); render(true); },
  'st-next'() { shiftStats(1); render(true); },
  async export() {
    download('salah-tracker-' + today() + '.json', JSON.stringify(store.exportData()));
    await store.markExported();
  },
  import() { fileInput.click(); },
  'welcome-import'() { fileInput.click(); },
  async 'welcome-start'() {
    const v = document.getElementById('welcomeDate').value;
    await store.completeOnboarding(/^\d{4}-\d\d-\d\d$/.test(v) && v <= today() ? v : today());
  },
  async 'welcome-sample'() { if (DEV) await store.seedSample(); },
  async sample() { if (DEV && confirm('Replace your local data with sample data?')) await store.seedSample(); },
  async erase() {
    if (confirm('Erase everything stored in this browser? Files in Google Drive are not touched.')) {
      await store.eraseAll(); S.tab = 'today'; render(true);
    }
  },
  async 'sync-connect'() {
    if (sync.getState().status === 'syncing') return;
    if (!confirm(SYNC_WARNING)) return;
    const r = await sync.connect();
    if (r && r.code === 'POPUP_BLOCKED') openPopupHelp();
    else if (r && !r.ok && !r.skipped) alert(r.message || 'Could not connect to Google Drive.');
  },
  async 'pwa-install'() { await installApp(); },
  'pwa-check'() { requestCheck(true); },
  'pwa-apply'() { applyUpdate(); },
  'popup-help'() { openPopupHelp(); },
  'modal-close'() { closeModal(); },
  'modal-tab'(el) { S.modal = { tab: el.dataset.tab }; renderModal(); },
  async 'sync-now'() {
    const r = await sync.syncNow({ interactive: true });
    if (r && r.code === 'POPUP_BLOCKED') openPopupHelp();
  },
  async 'sync-disconnect'() { if (confirm('Stop syncing with Google Drive?')) await sync.disconnect(); }
};

app.addEventListener('click', e => {
  if (e.target === modalEl) { closeModal(); return; }
  const el = e.target.closest('[data-a]');
  if (el && A[el.dataset.a]) Promise.resolve(A[el.dataset.a](el, e)).catch(err => { console.error(err); alert('Something went wrong: ' + err.message); });
});
app.addEventListener('change', async e => {
  if (e.target.dataset.pref) { store.setSyncedPref(e.target.dataset.pref, e.target.checked); return; }
  if (e.target.id === 'jumpMonth') {
    const { sm, cm } = monthBounds(), v = e.target.value;
    if (/^\d{4}-\d\d$/.test(v) && v >= sm && v <= cm) { calGoto(v); render(true); }
    return;
  }
  if (e.target.id === 'startDate') {
    const v = e.target.value;
    if (/^\d{4}-\d\d-\d\d$/.test(v) && v <= today()) { S.openDay = null; await store.setStartDate(v); }
  }
});
fileInput.addEventListener('change', () => {
  const f = fileInput.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = async () => {
    let o;
    try { o = JSON.parse(r.result); } catch (e) { alert('That file could not be read as JSON.'); return; }
    const p = store.parseImport(o);
    if (p.error) { alert(p.error); return; }
    if (confirm('Merge ' + p.records.length + ' days from this file into your data? For each day the newest edit wins.')) {
      const n = await store.importMerge(p);
      alert('Imported. ' + n + ' day' + (n === 1 ? '' : 's') + ' added or updated.');
    }
  };
  r.readAsText(f);
  fileInput.value = '';
});

// Long-press on the Friday Zohar box switches Jumu'ah and 4 farz.
let lpTimer = null;
app.addEventListener('pointerdown', e => {
  const el = e.target.closest('.chip.lp');
  lpFired = false;
  if (!el) return;
  clearTimeout(lpTimer);
  lpTimer = setTimeout(() => { lpFired = true; swapFace(el.dataset.d); }, 450);
});
['pointerup', 'pointercancel', 'pointerleave'].forEach(t => app.addEventListener(t, () => clearTimeout(lpTimer)));
app.addEventListener('pointermove', e => { if (Math.abs(e.movementX) + Math.abs(e.movementY) >= 3) clearTimeout(lpTimer); });
app.addEventListener('contextmenu', e => { if (e.target.closest('.lp')) e.preventDefault(); });

document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.modal) closeModal(); });
// After installing on a computer, explain how to allow the Google sign-in pop-up (only when Drive backup is set up).
window.addEventListener('salah:installed', () => { if (auth.isConfigured() && isDesktop()) openPopupHelp(); });

// Midnight rollover in the browser's local timezone, and the daily sync check.
let lastDay = today();
function tick() {
  if (today() !== lastDay) { lastDay = today(); render(); }
  sync.maybeAutoSync();
}
setInterval(tick, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

(async function boot() {
  const catStyle = document.createElement('style');
  catStyle.textContent = categoryCss();
  document.head.appendChild(catStyle);
  try {
    await store.init();
  } catch (e) {
    viewEl.innerHTML = '<div class="empty"><b>Storage is unavailable</b>This browser blocked local storage, so your data can\'t be saved. Try a normal (non-private) window.</div>';
    return;
  }
  store.subscribe(() => render());
  sync.subscribe(() => render());
  subscribePwa(() => render());
  render(true);
  initPwa();
  sync.maybeAutoSync();
})();
