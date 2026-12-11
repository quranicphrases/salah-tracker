// Entry point: UI state, routing, rendering and event handling. Views never write; actions here call store/sync.
import * as store from './store.js';
import * as sync from './sync/sync.js';
import { S } from './state.js';
import { today, dow } from './dates.js';
import { cutsPassed } from './rules.js';
import { tapBox, swapFace } from './interactions.js';
import { dayView, welcomeView, feedReset, feedJump, feedCanUp, feedCanDown, feedExtendUp, feedExtendDown } from './views/day.js';
import { calView, currentMonth, calGoto, calReset, calExtendUp, calExtendDown, calCanUp, calCanDown, addMonths, monthBounds } from './views/calendar.js';
import { owedView, pushRecent, dropRecent } from './views/owed.js';
import { statsView, shiftStats } from './views/stats.js';
import { settingsView } from './views/settings.js';
import { categoryCss } from './slots.js';
import { DEV } from './dev.js';
import { initPwa, subscribePwa, installApp, requestCheck, applyUpdate, isDesktop } from './pwa.js';
import { popupHelpHtml, defaultHelpTab } from './views/modal.js';
import { tourHtml, fridayHtml, TOUR_STEPS, demoAction, tourEnter, resetDemo } from './views/tour.js';
import * as auth from './sync/auth.js';

const app = document.getElementById('app');
const viewEl = document.getElementById('view');
const fileInput = document.getElementById('file');
const modalEl = document.getElementById('modal');
let lpFired = false;

// Rendering replaces the view, so put keyboard and screen-reader focus back on the same control (or the page heading after a navigation).
let wantHeading = false;
function focusKey() {
  const a = document.activeElement;
  if (!a || a === document.body || !viewEl.contains(a)) return null;
  return a.id ? '#' + a.id : a.dataset.a ? '[data-a="' + a.dataset.a + '"]' + ['d', 'i', 't', 'm', 'tab'].map(k => a.dataset[k] !== undefined ? '[data-' + k + '="' + a.dataset[k] + '"]' : '').join('') : null;
}
function restoreFocus(sel, heading) {
  let el = null;
  if (!heading && sel) { try { el = viewEl.querySelector(sel); } catch (e) { /* bad selector */ } }
  if (el && el.disabled) el = null;
  if (!el && (heading || sel)) el = viewEl.querySelector('h1');
  if (!el) return;
  if (!/^(BUTTON|INPUT|A|SELECT)$/.test(el.tagName)) el.setAttribute('tabindex', '-1');
  el.focus({ preventScroll: true });
}

function render(resetScroll) {
  const keep = viewEl.scrollTop, fk = focusKey(), heading = wantHeading;
  wantHeading = false;
  let h;
  if (S.tab === 'settings') h = settingsView();
  else if (!store.getMeta().onboarded) h = welcomeView();
  else if (S.tab === 'today') h = dayView();
  else if (S.tab === 'calendar') h = calView();
  else if (S.tab === 'owed') h = owedView();
  else h = statsView();
  viewEl.innerHTML = h;
  viewEl.scrollTop = resetScroll ? 0 : keep;
  document.querySelectorAll('#tabs button').forEach(b => {
    const on = b.dataset.t === (S.tab === 'calendar' ? 'today' : S.tab);
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  if (heading || fk) restoreFocus(fk, heading);
  maybeTour();
  if (isFeed()) {
    if (resetScroll && S.jump) { scrollFeedTo(S.jump); S.jump = null; }
    feedSync();
  }
  if (resetScroll && isCalendarList()) {
    calAdjusting = true;
    scrollCalendarTarget();
    requestAnimationFrame(() => { calAdjusting = false; calOnScroll(); });
  }
}

/* ---------- Calendar: continuous scrolling across months ---------- */
let calAdjusting = false;
const isCalendarList = () => S.tab === 'calendar' && store.getMeta().onboarded;
const headHeight = () => { const h = viewEl.querySelector('.calhead'); return h ? h.getBoundingClientRect().height : 0; };

// Where to land when the list is (re)shown: today's row if it is this month, else the month's start.
function scrollCalendarTarget() {
  const m = currentMonth();
  let el = null;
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

/* ---------- Today tab: scrolling feed of days ---------- */
let feedAdjusting = false;
const isFeed = () => S.tab === 'today' && store.getMeta().onboarded;
const barHeight = () => { const b = viewEl.querySelector('.fbar'); return b ? b.getBoundingClientRect().height : 0; };
const feedTop = () => viewEl.getBoundingClientRect().top + barHeight();

function scrollFeedTo(d) {
  const sec = viewEl.querySelector('.dsec[data-d="' + d + '"]');
  if (sec) viewEl.scrollTop += sec.getBoundingClientRect().top - feedTop() - 4;
}

// Show the "back to today" button when away from today.
function feedSync() {
  const j = document.getElementById('jump-today');
  if (j) j.hidden = !(isFeed() && (S.feedHi !== null || viewEl.scrollTop > 700));
}

// Re-render with a changed window of days while keeping the same day at the same screen position.
function renderFeedKeeping(change) {
  const top = feedTop();
  const ref = [...viewEl.querySelectorAll('.dsec')].find(x => x.getBoundingClientRect().bottom > top);
  const key = ref && ref.dataset.d, rel = ref ? ref.getBoundingClientRect().top - top : 0;
  feedAdjusting = true;
  change();
  render();
  const again = key && viewEl.querySelector('.dsec[data-d="' + key + '"]');
  if (again) viewEl.scrollTop += again.getBoundingClientRect().top - top - rel;
  requestAnimationFrame(() => { feedAdjusting = false; feedOnScroll(); });
}

function feedOnScroll() {
  if (feedAdjusting || !isFeed()) return;
  const st = viewEl.scrollTop, room = viewEl.scrollHeight - st - viewEl.clientHeight;
  if (st < 300 && feedCanUp()) { renderFeedKeeping(feedExtendUp); return; }
  if (room < 700 && feedCanDown()) { renderFeedKeeping(feedExtendDown); return; }
  feedSync();
}
viewEl.addEventListener('scroll', () => { calOnScroll(); feedOnScroll(); }, { passive: true });

function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// The dialog makes the rest of the page inert, keeps focus inside, and returns focus to the control that opened it.
const behindModal = () => ['view', 'tabs', 'update-banner'].map(id => document.getElementById(id)).filter(Boolean);
let modalOpener = null;
function renderModal() {
  if (!S.modal) {
    modalEl.hidden = true; modalEl.innerHTML = '';
    behindModal().forEach(e => e.removeAttribute('inert'));
    if (modalOpener && modalOpener.isConnected && modalOpener !== document.body) modalOpener.focus(); else restoreFocus(null, true);
    modalOpener = null;
    return;
  }
  const ae = document.activeElement, inside = modalEl.contains(ae);
  const pressed = inside ? ae.dataset.tab : null;
  const keyOf = inside && ae.dataset.a ? '[data-a="' + ae.dataset.a + '"]' + ['k', 'id', 'i'].map(n => ae.dataset[n] !== undefined ? '[data-' + n + '="' + ae.dataset[n] + '"]' : '').join('') : null;
  const m = S.modal, keep = m.keep;
  m.keep = false;
  modalEl.innerHTML = m.kind === 'tour' ? tourHtml(m.step) : m.kind === 'friday' ? fridayHtml() : popupHelpHtml(m.tab);
  modalEl.hidden = false;
  modalEl.classList.toggle('tourm', m.kind !== 'popup');
  behindModal().forEach(e => e.setAttribute('inert', ''));
  const again = pressed && modalEl.querySelector('[data-tab="' + pressed + '"]');
  const title = m.kind === 'popup' ? null : modalEl.querySelector('#modal-title');
  if (title) title.setAttribute('tabindex', '-1');
  const same = keep && keyOf ? modalEl.querySelector(keyOf) : null;
  (same || title || again || modalEl.querySelector('.x')).focus();
}
function openPopupHelp() {
  modalOpener = document.activeElement;
  S.modal = { kind: 'popup', tab: defaultHelpTab() };
  renderModal();
}
function openDialog(m) { resetDemo(); tourEnter(); S.modal = m; renderModal(); }
function announce(text) {
  const live = document.getElementById('live');
  if (!live) return;
  live.textContent = '';
  setTimeout(() => { live.textContent = text; }, 60);
}
function demo(el) {
  if (!S.modal || S.modal.kind === 'popup') return;
  if (lpFired && el.dataset.a === 'demo-chip') { lpFired = false; return; }
  const text = demoAction(el);
  S.modal.keep = true;
  renderModal();
  announce(text);
}
function closeModal() {
  if (S.modal && S.modal.kind === 'tour') { store.setPref('tourDone', true); store.setPref('tourDay', today()); }
  S.modal = null;
  renderModal();
}

// First run: the tour once per browser. Afterwards a short Friday tip on the first two Fridays the app is opened (not on the day of the tour).
function maybeTour() {
  if (S.modal || !store.getMeta().onboarded) return;
  const T = today();
  if (!store.getPref('tourDone', false)) {
    if (S.tab === 'settings') return;
    modalOpener = document.activeElement;
    openDialog({ kind: 'tour', step: 0 });
    return;
  }
  const tips = store.getPref('fridayTips', []);
  if (S.tab === 'today' && dow(T) === 5 && store.getPref('tourDay', '') !== T && tips.length < 2 && !tips.includes(T)) {
    store.setPref('fridayTips', tips.concat(T));
    modalOpener = document.activeElement;
    openDialog({ kind: 'friday' });
  }
}

const SYNC_WARNING = 'Google Drive backup\n\n' +
  '• Use backup on one device only. If you edit on several devices, the newest edit for each day wins and the others are lost.\n' +
  '• It syncs when you open the app, at most once every 24 hours, and from Settings → Sync now.\n' +
  '• In browsers other than Chrome you may have to sign in to Google again every time it syncs.\n\nContinue?';

function useMyLocation() {
  if (!navigator.geolocation) { S.locMsg = 'This browser cannot share a location. Type the numbers instead.'; render(); return; }
  S.locMsg = 'Asking your browser for your location…'; render();
  navigator.geolocation.getCurrentPosition(
    p => { store.setPref('loc', { lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100 }); S.locMsg = 'Saved on this device.'; render(); announce('Location saved'); },
    e => { S.locMsg = e.code === 1 ? 'Permission was denied. Allow location for this site, or type the numbers instead.' : 'Could not get your location. Type the numbers instead.'; render(); },
    { timeout: 15000, maximumAge: 3600000 });
}

const A = {
  'loc-use'() { useMyLocation(); },
  'loc-clear'() { store.setPref('loc', null); S.locMsg = ''; render(); },
  tab(el) { S.tab = el.dataset.t; if (S.tab === 'today') { feedReset(); S.jump = null; } render(true); },
  'jump-today'() { feedReset(); S.jump = null; S.tab = 'today'; wantHeading = false; render(true); },
  'open-cal'() { S.tab = 'calendar'; calReset(); render(true); },
  async chip(el) {
    if (lpFired) { lpFired = false; return; }
    await tapBox(el.dataset.d, +el.dataset.i);
  },
  async 'swap-face'(el) { await swapFace(el.dataset.d); },
  'open-day'(el) { feedJump(el.dataset.d); S.jump = el.dataset.d; S.tab = 'today'; render(true); },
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
  'modal-tab'(el) { S.modal = { kind: 'popup', tab: el.dataset.tab }; renderModal(); },
  'tour-next'() { if (!S.modal || S.modal.kind !== 'tour') return; if (S.modal.step >= TOUR_STEPS - 1) closeModal(); else { S.modal.step++; tourEnter(); renderModal(); } },
  'tour-back'() { if (S.modal && S.modal.kind === 'tour' && S.modal.step > 0) { S.modal.step--; tourEnter(); renderModal(); } },
  'tour-open'() { modalOpener = document.activeElement; openDialog({ kind: 'tour', step: 0 }); },
  'demo-chip': demo, 'demo-swap': demo, 'demo-cal': demo, 'demo-loc': demo, 'demo-time': demo, 'demo-install': demo, 'demo-popup': demo, 'demo-made': demo, 'demo-undo': demo,
  async 'sync-now'() {
    const r = await sync.syncNow({ interactive: true });
    if (r && r.code === 'POPUP_BLOCKED') openPopupHelp();
  },
  async 'sync-disconnect'() { if (confirm('Stop syncing with Google Drive?')) await sync.disconnect(); }
};

app.addEventListener('click', e => {
  if (e.target === modalEl) { closeModal(); return; }
  const el = e.target.closest('[data-a]');
  if (el && ['tab', 'open-day', 'open-cal'].includes(el.dataset.a)) wantHeading = true;
  if (el && A[el.dataset.a]) Promise.resolve(A[el.dataset.a](el, e)).catch(err => { console.error(err); alert('Something went wrong: ' + err.message); });
});
app.addEventListener('change', async e => {
  if (e.target.dataset.pref) { store.setSyncedPref(e.target.dataset.pref, e.target.checked); return; }
  if (e.target.id === 'jumpMonth') {
    const { sm, cm } = monthBounds(), v = e.target.value;
    if (/^\d{4}-\d\d$/.test(v) && v >= sm && v <= cm) { calGoto(v); render(true); }
    return;
  }
  if (e.target.id === 'locLat' || e.target.id === 'locLon') {
    const la = document.getElementById('locLat').value.trim(), lo = document.getElementById('locLon').value.trim();
    const a = +la, b = +lo, okA = la !== '' && a >= -90 && a <= 90, okB = lo !== '' && b >= -180 && b <= 180;
    if (la === '' && lo === '') { store.setPref('loc', null); S.locMsg = ''; }
    else if (okA && okB) { store.setPref('loc', { lat: Math.round(a * 100) / 100, lon: Math.round(b * 100) / 100 }); S.locMsg = 'Saved on this device.'; }
    else if ((la !== '' && !okA) || (lo !== '' && !okB)) S.locMsg = 'Latitude must be between -90 and 90, and longitude between -180 and 180.';
    else return; // only one box filled so far: wait for the other
    render();
    return;
  }
  if (e.target.id === 'asrRule') { store.setPref('asr', e.target.value === 'standard' ? 'standard' : 'hanafi'); render(); return; }
  if (e.target.id === 'startDate') {
    const v = e.target.value;
    if (/^\d{4}-\d\d-\d\d$/.test(v) && v <= today()) await store.setStartDate(v);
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
  const el = e.target.closest('.chip.lp, .chip.dlp');
  lpFired = false;
  if (!el) return;
  clearTimeout(lpTimer);
  lpTimer = setTimeout(() => { lpFired = true; if (el.classList.contains('dlp')) demo({ dataset: { a: 'demo-swap' } }); else swapFace(el.dataset.d); }, 450);
});
['pointerup', 'pointercancel', 'pointerleave'].forEach(t => app.addEventListener(t, () => clearTimeout(lpTimer)));
app.addEventListener('pointermove', e => { if (Math.abs(e.movementX) + Math.abs(e.movementY) >= 3) clearTimeout(lpTimer); });
app.addEventListener('contextmenu', e => { if (e.target.closest('.lp, .dlp')) e.preventDefault(); });

// Swipe left or right inside the tour to change step.
let swipeX = null;
modalEl.addEventListener('touchstart', e => { swipeX = e.target.closest('.dlp') ? null : e.touches[0].clientX; }, { passive: true });
modalEl.addEventListener('touchend', e => {
  if (swipeX === null || !S.modal || S.modal.kind !== 'tour') return;
  const dx = e.changedTouches[0].clientX - swipeX; swipeX = null;
  if (dx < -70) A['tour-next'](); else if (dx > 70) A['tour-back']();
}, { passive: true });

document.addEventListener('keydown', e => {
  if (!S.modal) return;
  if (e.key === 'Escape') { closeModal(); return; }
  if (e.key !== 'Tab') return;
  const f = [...modalEl.querySelectorAll('button, [href], input, select')].filter(x => !x.disabled);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
// After installing on a computer, explain how to allow the Google sign-in pop-up (only when Drive backup is set up).
window.addEventListener('salah:installed', () => { if (auth.isConfigured() && isDesktop()) openPopupHelp(); });

// Midnight rollover in the browser's local timezone, and the daily sync check.
let lastDay = today(), lastCuts = cutsPassed();
function tick() {
  const c = cutsPassed();
  if (today() !== lastDay) { lastDay = today(); lastCuts = c; render(); }
  else if (c !== lastCuts) { lastCuts = c; render(); } // a prayer's time just ended: its unmarked boxes turn red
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
