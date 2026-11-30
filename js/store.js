// In-memory cache of all days + meta, backed by IndexedDB. Single owner of persistence and merge rules.
import * as db from './db.js';
import { SLOTS, N, PRAYERS, FARZ_IDX, ROWS, ZOHAR_FARZ, SYNCED_PREFS, validValue } from './slots.js';
import { today, addDays, range, dow, parse, nowSec, isDateKey } from './dates.js';
import { FORMAT_VERSION } from './config.js';

const ZERO = '0'.repeat(N);
let cache = new Map(); // date -> {s, u}
let meta = defaults();
let channel = null;
const listeners = new Set();

function defaults() {
  return {
    startDate: today(), startDateUpdated: 0, onboarded: false, lastExport: null,
    sync: { enabled: false, lastSync: 0, folderId: null, email: null, versions: {}, hashes: {}, lastError: null }
  };
}
const notify = () => listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } });
const announce = () => { try { if (channel) channel.postMessage('changed'); } catch (e) { /* ignore */ } };
export const subscribe = f => { listeners.add(f); return () => listeners.delete(f); };

async function load() {
  const rows = await db.allDays();
  cache = new Map(rows.map(r => [r.d, { s: r.s, u: r.u }]));
  const m = await db.getMeta();
  const d = defaults();
  meta = m ? { ...d, ...m, sync: { ...d.sync, ...(m.sync || {}) } } : d;
}
export const reload = load;

export async function init() {
  await load();
  try {
    channel = new BroadcastChannel('salah-tracker');
    channel.onmessage = async () => { await load(); notify(); };
  } catch (e) { /* BroadcastChannel unavailable */ }
}

/* ---------- reads ---------- */
export const getMeta = () => meta;
export const getVal = (d, i) => { const r = cache.get(d); return r ? r.s.charCodeAt(i) - 48 : 0; };
export const dayCount = () => cache.size;
export const hasData = () => cache.size > 0;
export function yearsPresent() {
  return [...new Set([...cache.keys()].map(d => d.slice(0, 4)))].sort();
}
export function yearObject(y) {
  const days = {};
  for (const [d, r] of cache) if (d.startsWith(y + '-')) days[d] = [r.s, r.u];
  return { v: FORMAT_VERSION, year: +y, days };
}
// Synced preferences: only included once the user has changed one, so an untouched device never overrides another.
function prefsPart() {
  const updated = getPref('prefsUpdated', 0);
  if (!(updated > 0)) return {};
  const prefs = {};
  SYNCED_PREFS.forEach(k => { prefs[k] = getPref(k, true); });
  return { prefs, prefsUpdated: updated };
}
export function settingsObject() {
  return { v: FORMAT_VERSION, startDate: meta.startDate, startDateUpdated: meta.startDateUpdated, ...prefsPart() };
}
export const hasSettingsToSync = () => meta.startDateUpdated > 0 || getPref('prefsUpdated', 0) > 0;
export function setSyncedPref(k, v) {
  setPref(k, v);
  setPref('prefsUpdated', nowSec());
  notify();
}
// Newest change wins for the whole group of synced preferences.
export function mergeSyncedPrefs(prefs, updated) {
  if (!prefs || !(updated > getPref('prefsUpdated', 0))) return false;
  SYNCED_PREFS.forEach(k => { if (typeof prefs[k] === 'boolean') setPref(k, prefs[k]); });
  setPref('prefsUpdated', updated);
  notify();
  return true;
}

/* ---------- writes ---------- */
async function saveMeta(patch) {
  meta = { ...meta, ...patch };
  await db.putMeta(meta);
  announce(); notify();
}
export async function saveSync(patch) {
  meta = { ...meta, sync: { ...meta.sync, ...patch } };
  await db.putMeta(meta);
  announce(); notify();
}
export const setStartDate = date => saveMeta({ startDate: date, startDateUpdated: nowSec() });
export const completeOnboarding = date => saveMeta({ startDate: date, startDateUpdated: nowSec(), onboarded: true });
export const markExported = () => saveMeta({ lastExport: today() });

// Load the day string, change one character, save the whole string, in one transaction.
export async function setBox(d, i, v) {
  if (d > today() || !validValue(d, i, v)) return false;
  const now = nowSec();
  const rec = await db.updateDay(d, cur => {
    const a = (cur ? cur.s : ZERO).split('');
    a[i] = String(v);
    const s = a.join('');
    if (cur && cur.s === s) return null;
    return { d, s, u: now };
  });
  if (rec) { cache.set(d, { s: rec.s, u: rec.u }); announce(); notify(); }
  return true;
}

// Per-day merge: the record with the newer updated-at wins; ties keep local.
export async function mergeRecords(recs) {
  const cap = nowSec() + 86400;
  const out = [];
  for (const r of recs) {
    const u = Math.min(r.u, cap);
    const l = cache.get(r.d);
    if (!l || u > l.u) out.push({ d: r.d, s: r.s, u });
  }
  if (out.length) {
    await db.putDays(out);
    out.forEach(r => cache.set(r.d, { s: r.s, u: r.u }));
    announce(); notify();
  }
  return out.length;
}
// Start date: newer edit wins; a never-edited local default always yields.
export async function mergeStartDate(startDate, updated) {
  if (!isDateKey(startDate)) return false;
  if (updated > meta.startDateUpdated || (meta.startDateUpdated === 0 && updated >= 0 && startDate !== meta.startDate)) {
    await saveMeta({ startDate, startDateUpdated: updated, onboarded: true });
    return true;
  }
  return false;
}

/* ---------- export / import ---------- */
export function exportData() {
  const days = {};
  for (const [d, r] of cache) days[d] = [r.s, r.u];
  return { v: FORMAT_VERSION, exportedAt: nowSec(), startDate: meta.startDate, startDateUpdated: meta.startDateUpdated, ...prefsPart(), days };
}
export function parseImport(o) {
  if (!o || typeof o !== 'object' || (o.v !== 1 && o.v !== 2)) return { error: 'This file is not a Salah tracker export.' };
  if (!isDateKey(o.startDate)) return { error: 'The file has no valid start date.' };
  if (!o.days || typeof o.days !== 'object') return { error: 'The file has no days.' };
  const records = [];
  for (const d of Object.keys(o.days)) {
    const e = o.days[d];
    const s = o.v === 1 ? e : (Array.isArray(e) ? e[0] : null);
    const u = o.v === 1 ? 0 : (Array.isArray(e) ? e[1] : -1);
    if (!isDateKey(d) || typeof s !== 'string' || !/^[0-3]{17}$/.test(s) || !Number.isInteger(u) || u < 0) return { error: 'Bad entry for ' + d + '.' };
    for (let i = 0; i < N; i++) if (!validValue(d, i, +s[i])) return { error: 'Invalid value on ' + d + '.' };
    records.push({ d, s, u });
  }
  return { records, startDate: o.startDate, startDateUpdated: o.v === 2 ? (o.startDateUpdated || 0) : 0, prefs: o.prefs, prefsUpdated: o.prefsUpdated || 0 };
}
// Import merges per day (newest wins) and never pushes anything by itself; sync runs on its normal schedule.
export async function importMerge(parsed) {
  await load();
  const n = await mergeRecords(parsed.records);
  await mergeStartDate(parsed.startDate, parsed.startDateUpdated);
  mergeSyncedPrefs(parsed.prefs, parsed.prefsUpdated);
  if (!meta.onboarded) await saveMeta({ onboarded: true });
  return n;
}

/* ---------- sample data and reset ---------- */
function mulberry(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export async function seedSample() {
  const T = today(), rnd = mulberry(20261128), start = addDays(T, -330), recs = [];
  const miss = { fajr: .06, zohar: .02, asr: .03, maghrib: .012, isha: .025 };
  for (const d of range(start, addDays(T, -1))) {
    const v = new Array(N).fill(0), fri = dow(d) === 5;
    PRAYERS.forEach((p, pi) => {
      const f = FARZ_IDX[pi], m = miss[p], r = rnd();
      v[f] = r < m * .45 ? 2 : (r < m ? 0 : 1);
      if (f === ZOHAR_FARZ && fri && v[f] === 1 && rnd() < .93) v[f] = 3;
      // optional boxes are done only when that prayer's farz was prayed, then thinned by type
      ROWS[pi].forEach(i => {
        if (i === f) return;
        const c = SLOTS[i].cat, keep = c === 'witr' ? .9 : (c === 'nafl' ? .4 : .75);
        v[i] = v[f] !== 0 && rnd() < keep ? 1 : 0;
      });
    });
    const s = v.join('');
    if (!/^0+$/.test(s)) recs.push({ d, s, u: Math.floor(parse(d).getTime() / 1000) + 22 * 3600 });
  }
  const v = new Array(N).fill(0);
  [0, 1, 2, 4].forEach(i => { v[i] = 1; });
  v[ZOHAR_FARZ] = dow(T) === 5 ? 3 : 1;
  recs.push({ d: T, s: v.join(''), u: nowSec() });
  await db.replaceDays(recs);
  cache = new Map(recs.map(r => [r.d, { s: r.s, u: r.u }]));
  await saveMeta({ startDate: start, startDateUpdated: nowSec(), onboarded: true });
}
export async function eraseAll() {
  await db.clearAll();
  cache = new Map();
  meta = defaults();
  announce(); notify();
}

/* ---------- UI preferences (this browser only) ---------- */
const PREFS = 'salah-tracker.prefs';
let prefsCache = null;
const prefs = () => {
  if (!prefsCache) { try { prefsCache = JSON.parse(localStorage.getItem(PREFS) || '{}'); } catch (e) { prefsCache = {}; } }
  return prefsCache;
};
export const getPref = (k, fallback) => (k in prefs() ? prefs()[k] : fallback);
export function setPref(k, v) {
  prefs()[k] = v;
  try { localStorage.setItem(PREFS, JSON.stringify(prefsCache)); } catch (e) { /* ignore */ }
}
