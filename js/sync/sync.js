// Backup orchestration: pull, merge per day (newest wins), push only files whose content changed.
import * as store from '../store.js';
import * as auth from './auth.js';
import * as drive from './drive.js';
import { SYNC_INTERVAL_MS, FORMAT_VERSION } from '../config.js';
import { isDateKey } from '../dates.js';

const state = { status: 'idle', message: '' }; // idle | syncing | ok | needs-login | error
const listeners = new Set();
export const getState = () => state;
export const subscribe = f => { listeners.add(f); return () => listeners.delete(f); };
function setState(status, message = '') {
  state.status = status; state.message = message;
  listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } });
}

// Stable JSON so the same content always hashes the same.
function canon(v) {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  return JSON.stringify(v);
}
function hash(str) { // cyrb53
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36) + ':' + str.length;
}

function recordsFromYear(json) {
  if (!json || json.v > FORMAT_VERSION || !json.days || typeof json.days !== 'object') throw Object.assign(new Error('A backup file has an unknown format.'), { code: 'FORMAT' });
  const out = [];
  for (const d of Object.keys(json.days)) {
    const e = json.days[d];
    if (isDateKey(d) && Array.isArray(e) && /^[0-3]{17}$/.test(e[0]) && Number.isInteger(e[1])) out.push({ d, s: e[0], u: e[1] });
  }
  return out;
}

async function run(interactive) {
  setState('syncing');
  const token = await auth.getToken({ interactive });
  await store.reload();
  const sy = store.getMeta().sync;
  const folderId = await drive.ensureFolder(token, sy.folderId);
  const email = (await drive.accountEmail(token)) || sy.email || null;
  const remote = await drive.listFiles(token, folderId); // ordered oldest first
  const byName = new Map();
  const extras = [];
  remote.forEach(f => { if (byName.has(f.name)) extras.push(f); else byName.set(f.name, f); });

  const versions = { ...sy.versions };
  const hashes = { ...sy.hashes };

  // Pull: only files whose version changed since we last saw them (or duplicates).
  const toPull = [...byName.values()].filter(f => versions[f.name] !== f.version).concat(extras);
  const pulled = await Promise.all(toPull.map(async f => ({ f, json: await drive.download(token, f.id) })));
  let remoteSettings = null, merged = 0;
  for (const { f, json } of pulled) {
    if (f.name === 'settings.json') { remoteSettings = json; }
    else if (/^salah-\d{4}\.json$/.test(f.name)) merged += await store.mergeRecords(recordsFromYear(json));
    if (byName.get(f.name) === f) { versions[f.name] = f.version; hashes[f.name] = hash(canon(json)); }
  }
  if (remoteSettings && isDateKey(remoteSettings.startDate)) await store.mergeStartDate(remoteSettings.startDate, remoteSettings.startDateUpdated || 0);
  if (remoteSettings) store.mergeSyncedPrefs(remoteSettings.prefs, remoteSettings.prefsUpdated || 0);
  for (const f of extras) await drive.remove(token, f.id);

  // Push: only files whose merged content differs from what Drive holds.
  const files = store.yearsPresent().map(y => ({ name: `salah-${y}.json`, obj: store.yearObject(y) }));
  if (store.hasSettingsToSync()) files.push({ name: 'settings.json', obj: store.settingsObject() });
  let uploaded = 0;
  for (const { name, obj } of files) {
    const body = canon(obj), h = hash(body);
    if (byName.has(name) && hashes[name] === h) continue; // a file missing on Drive is always re-uploaded
    const r = await drive.upload(token, { id: byName.get(name) && byName.get(name).id, name, folderId, body });
    versions[name] = r.version; hashes[name] = h; uploaded++;
  }

  await store.saveSync({ lastSync: Date.now(), folderId, email, versions, hashes, lastError: null });
  setState('ok', uploaded || merged ? `Synced. ${uploaded} file${uploaded === 1 ? '' : 's'} uploaded, ${merged} day${merged === 1 ? '' : 's'} updated from Drive.` : 'Synced. Already up to date.');
  return { ok: true, uploaded, merged };
}

// One sync at a time across tabs.
export async function syncNow({ interactive = false } = {}) {
  if (!navigator.locks) return runGuarded(interactive);
  return navigator.locks.request('salah-tracker-sync', { ifAvailable: true }, lock => (lock ? runGuarded(interactive) : { ok: false, skipped: true }));
}
async function runGuarded(interactive) {
  try {
    return await run(interactive);
  } catch (e) {
    const needsLogin = e.code === 'NEEDS_LOGIN' || e.code === 'POPUP_BLOCKED';
    setState(needsLogin ? 'needs-login' : 'error', e.message || 'Sync failed.');
    if (!needsLogin) await store.saveSync({ lastError: e.message || 'Sync failed.' });
    return { ok: false, code: e.code, message: e.message };
  }
}

// Called when the app opens or returns to the foreground: sync if enabled and the last sync is over 24 hours old.
export function maybeAutoSync() {
  const sy = store.getMeta().sync;
  if (!sy.enabled || !navigator.onLine) return;
  if (Date.now() - sy.lastSync < SYNC_INTERVAL_MS) return;
  syncNow({ interactive: false });
}

export async function connect() {
  const r = await syncNow({ interactive: true });
  if (r && r.ok) await store.saveSync({ enabled: true });
  return r;
}
export async function disconnect() {
  auth.revoke();
  await store.saveSync({ enabled: false, lastError: null, email: null });
  setState('idle');
}
