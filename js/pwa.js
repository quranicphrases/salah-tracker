// Install prompt, offline cache registration and the update flow. The caching itself lives in sw.js.
const SW_FLAG = 'salah-tracker.sw';
const INSTALLED_FLAG = 'salah-tracker.installed';
const CHECK_EVERY_MS = 60 * 60 * 1000;

export const pwaState = {
  supported: 'serviceWorker' in navigator,
  enabled: false,      // service worker on for this origin (off on localhost unless ?sw=1)
  controlled: false,   // the worker is active, so the app can open offline
  updateReady: false,
  checking: false,
  version: '',          // fingerprint of the files in the active cache
  pendingVersion: '',   // release number of a downloaded update
  message: '',
  canInstall: false,
  installed: false,
  persisted: null,
  online: navigator.onLine
};
const listeners = new Set();
let reg = null;
let deferredPrompt = null;
let lastCheck = 0;
let checkTimer = null;

export const subscribePwa = f => { listeners.add(f); return () => listeners.delete(f); };
function emit() {
  const b = document.getElementById('update-banner');
  if (b) {
    b.hidden = !pwaState.updateReady;
    const span = b.querySelector('span');
    if (span) span.textContent = pwaState.pendingVersion ? 'Version ' + pwaState.pendingVersion + ' is ready.' : 'A new version is ready.';
  }
  listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } });
}

// A browser tab cannot tell that the app is installed (Chrome stops offering the install prompt, and the tab is not standalone),
// so remember it once seen: set when installed or opened as the app, cleared when the browser offers install again (so after an uninstall).
const flag = v => { try { if (v === undefined) return localStorage.getItem(INSTALLED_FLAG) === '1'; if (v) localStorage.setItem(INSTALLED_FLAG, '1'); else localStorage.removeItem(INSTALLED_FLAG); } catch (e) { /* storage unavailable */ } return false; };
export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const isDesktop = () => !isIOS() && !/android/i.test(navigator.userAgent);
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// ?sw=1 / ?sw=0 in the URL is remembered; ?sw=auto clears it. Default: on everywhere except localhost.
function swEnabled() {
  try {
    const q = new URLSearchParams(location.search).get('sw');
    if (q === '1' || q === '0') localStorage.setItem(SW_FLAG, q);
    else if (q === 'auto') localStorage.removeItem(SW_FLAG);
    const f = localStorage.getItem(SW_FLAG);
    if (f === '1') return true;
    if (f === '0') return false;
  } catch (e) { /* storage unavailable */ }
  return !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
}

// The install event can fire before initPwa runs, so listen from module load.
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; pwaState.canInstall = true; pwaState.installed = false; flag(false); emit(); });
window.addEventListener('appinstalled', () => {
  deferredPrompt = null; pwaState.canInstall = false; pwaState.installed = true; flag(true); emit();
  window.dispatchEvent(new CustomEvent('salah:installed'));
});
window.addEventListener('online', () => { pwaState.online = true; emit(); requestCheck(false); });
window.addEventListener('offline', () => { pwaState.online = false; emit(); });

function onMessage(e) {
  const m = e.data || {};
  if (m.version) pwaState.version = m.version;
  if (m.pendingVersion) pwaState.pendingVersion = m.pendingVersion;
  if (m.type === 'update-ready') { pwaState.updateReady = true; pwaState.checking = false; pwaState.message = ''; }
  else if (m.type === 'up-to-date') { pwaState.checking = false; pwaState.message = 'You have the latest version.'; }
  else if (m.type === 'check-failed') { pwaState.checking = false; pwaState.message = 'Could not check for updates. Try again when you are online.'; }
  else if (m.type === 'applied') { if (m.ok) { location.reload(); return; } pwaState.message = 'No update to apply.'; }
  clearTimeout(checkTimer);
  emit();
}

export function requestCheck(manual) {
  if (!reg || !reg.active) return;
  if (!navigator.onLine) { if (manual) { pwaState.message = 'You are offline.'; emit(); } return; }
  pwaState.checking = true;
  if (manual) pwaState.message = '';
  lastCheck = Date.now();
  reg.active.postMessage({ type: 'check' });
  clearTimeout(checkTimer);
  checkTimer = setTimeout(() => { pwaState.checking = false; emit(); }, 30000);
  emit();
}
export function applyUpdate() { if (reg && reg.active) reg.active.postMessage({ type: 'apply' }); }

export async function installApp() {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  pwaState.canInstall = false;
  emit();
}

function persistStorage() {
  if (!navigator.storage || !navigator.storage.persist) return;
  navigator.storage.persisted()
    .then(p => (p ? true : navigator.storage.persist()))
    .then(p => { pwaState.persisted = !!p; emit(); })
    .catch(() => {});
}

async function removeWorkerAndCaches() {
  try {
    (await navigator.serviceWorker.getRegistrations()).forEach(r => r.unregister());
    if (window.caches) for (const k of await caches.keys()) if (k.startsWith('salah-')) await caches.delete(k);
  } catch (e) { /* ignore */ }
}

export async function initPwa() {
  if (isStandalone()) flag(true);
  pwaState.installed = isStandalone() || flag();
  persistStorage();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - lastCheck > CHECK_EVERY_MS) requestCheck(false);
  });
  if (!pwaState.supported) { emit(); return; }
  pwaState.enabled = swEnabled();
  if (!pwaState.enabled) { await removeWorkerAndCaches(); emit(); return; }
  navigator.serviceWorker.addEventListener('message', onMessage);
  try {
    reg = await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
  } catch (e) {
    pwaState.message = 'Offline use is not available in this browser.';
    emit();
    return;
  }
  pwaState.controlled = true;
  emit();
  if (reg.active) reg.active.postMessage({ type: 'status' });
  requestCheck(false);
}
