// Service worker: offline app shell with automatic change detection (no version number to bump).
// Files listed in PRECACHE are stored in a cache named after a hash of their contents. The page asks for a check
// (message 'check'); if any file changed, the new set is stored as "pending" and the page offers an update ('apply').

const PRECACHE = [
  './', 'index.html', 'about.html', 'privacy.html', 'manifest.webmanifest',
  'css/app.css',
  'js/app.js', 'js/config.js', 'js/dates.js', 'js/db.js', 'js/dev.js', 'js/interactions.js', 'js/pwa.js',
  'js/prayertimes.js', 'js/rules.js', 'js/slots.js', 'js/state.js', 'js/store.js',
  'js/sync/auth.js', 'js/sync/drive.js', 'js/sync/sync.js',
  'js/views/calendar.js', 'js/views/day.js', 'js/views/modal.js', 'js/views/owed.js', 'js/views/settings.js', 'js/views/stats.js', 'js/views/tour.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png', 'icons/favicon-32.png'
];
const PREFIX = 'salah-app-';
const META = 'salah-meta';
const STATE_KEY = () => new Request(self.registration.scope + '__state');

let state = null;     // { active, pending }
let builtNow = false;
let chain = Promise.resolve();
const serial = fn => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha = async data => hex(await crypto.subtle.digest('SHA-256', data));

async function loadState() {
  if (state) return state;
  const r = await (await caches.open(META)).match(STATE_KEY());
  state = r ? await r.json() : { active: null, pending: null };
  return state;
}
async function saveState(s) {
  state = s;
  await (await caches.open(META)).put(STATE_KEY(), new Response(JSON.stringify(s), { headers: { 'Content-Type': 'application/json' } }));
}

// Fetch every app file fresh (conditional request, usually a cheap 304) and name the set after its content hash.
async function buildSet() {
  const entries = await Promise.all(PRECACHE.map(async url => {
    const res = await fetch(new Request(url, { cache: 'no-cache' }));
    if (!res.ok) throw new Error('Could not load ' + url + ' (' + res.status + ')');
    const buf = await res.clone().arrayBuffer();
    return { url, res, hash: await sha(buf), text: url === 'js/config.js' ? new TextDecoder().decode(buf) : '' };
  }));
  const id = (await sha(new TextEncoder().encode(entries.map(e => e.url + ':' + e.hash).join('|')))).slice(0, 16);
  const cfg = entries.find(e => e.url === 'js/config.js');
  const version = cfg ? ((cfg.text.match(/APP_VERSION\s*=\s*'([^']+)'/) || [])[1] || '') : '';
  return { name: PREFIX + id, entries, version };
}
async function storeSet(name, entries) {
  const cache = await caches.open(name);
  await Promise.all(entries.map(e => cache.put(new Request(e.url), e.res)));
}

function ensureInitial() {
  return serial(async () => {
    const st = await loadState();
    if (st.active && await caches.has(st.active)) return;
    const { name, entries, version } = await buildSet();
    await storeSet(name, entries);
    await saveState({ active: name, pending: null, activeVersion: version, pendingVersion: null });
    builtNow = true;
  });
}

async function cleanup() {
  const st = await loadState();
  for (const k of await caches.keys()) {
    if (k.startsWith(PREFIX) && k !== st.active && k !== st.pending) await caches.delete(k);
  }
}

async function tellClients(msg) {
  for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage(msg);
}

// Returns true when a newer set is waiting to be applied.
function checkForUpdate() {
  return serial(async () => {
    const st = await loadState();
    const { name, entries, version } = await buildSet();
    if (name === st.active) {
      if (st.pending) { await caches.delete(st.pending); await saveState({ ...st, pending: null, pendingVersion: null }); }
      return false;
    }
    if (name !== st.pending) {
      await storeSet(name, entries);
      const old = st.pending;
      await saveState({ ...st, pending: name, pendingVersion: version });
      if (old) await caches.delete(old);
    }
    return true;
  });
}

function applyUpdate() {
  return serial(async () => {
    const st = await loadState();
    if (!st.pending) return false;
    await saveState({ active: st.pending, pending: null, activeVersion: st.pendingVersion || '', pendingVersion: null });
    await cleanup();
    return true;
  });
}

self.addEventListener('install', e => {
  e.waitUntil(ensureInitial().then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    await self.clients.claim();
    await ensureInitial();
    await cleanup();
    if (!builtNow) {
      try { if (await checkForUpdate()) await tellClients({ type: 'update-ready', pendingVersion: (await loadState()).pendingVersion || '' }); } catch (err) { /* offline */ }
    }
  })());
});

self.addEventListener('message', e => {
  const type = e.data && e.data.type, src = e.source;
  const reply = m => { if (src) src.postMessage(m); };
  if (type === 'check') {
    e.waitUntil((async () => {
      try {
        await ensureInitial();
        const updated = await checkForUpdate();
        const st = await loadState();
        const pendingVersion = updated ? (st.pendingVersion || '') : '';
        reply({ type: updated ? 'update-ready' : 'up-to-date', version: (st.active || '').slice(PREFIX.length, PREFIX.length + 7), pendingVersion });
        if (updated) await tellClients({ type: 'update-ready', pendingVersion });
      } catch (err) { reply({ type: 'check-failed' }); }
    })());
  } else if (type === 'apply') {
    e.waitUntil(applyUpdate().then(ok => reply({ type: 'applied', ok })));
  } else if (type === 'status') {
    e.waitUntil(loadState().then(st => reply({ type: 'status', version: (st.active || '').slice(PREFIX.length, PREFIX.length + 7), pending: !!st.pending })));
  }
});

// Same-origin GETs come from the active cache (ignoring ?query). Anything not cached goes to the network and is kept for next time.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return; // Google sign-in and Drive pass straight through
  e.respondWith((async () => {
    const st = await loadState();
    const cache = st.active ? await caches.open(st.active) : null;
    if (cache) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
    }
    try {
      const res = await fetch(req);
      if (cache && res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (cache && req.mode === 'navigate') {
        const shell = await cache.match('index.html');
        if (shell) return shell;
      }
      throw err;
    }
  })());
});
