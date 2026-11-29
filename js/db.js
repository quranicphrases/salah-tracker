// IndexedDB wrapper. Stores: 'days' {d, s, u} and 'meta' {k:'main', ...}. No business rules here.
const NAME = 'salah-tracker';
const VERSION = 1;
let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('days', { keyPath: 'd' });
      db.createObjectStore('meta', { keyPath: 'k' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('The database is blocked by another tab.'));
  });
  return dbPromise;
}
const wrap = req => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
const done = t => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });

export async function allDays() {
  const db = await open();
  return wrap(db.transaction('days').objectStore('days').getAll());
}
export async function getMeta() {
  const db = await open();
  return (await wrap(db.transaction('meta').objectStore('meta').get('main'))) || null;
}
export async function putMeta(obj) {
  const db = await open();
  const t = db.transaction('meta', 'readwrite');
  t.objectStore('meta').put({ ...obj, k: 'main' });
  await done(t);
}
// Read-modify-write of one day inside a single transaction. fn(current|undefined) returns the new record or null.
export async function updateDay(d, fn) {
  const db = await open();
  const t = db.transaction('days', 'readwrite');
  const st = t.objectStore('days');
  const cur = await wrap(st.get(d));
  const next = fn(cur);
  if (next) st.put(next);
  await done(t);
  return next;
}
export async function putDays(recs) {
  const db = await open();
  const t = db.transaction('days', 'readwrite');
  const st = t.objectStore('days');
  recs.forEach(r => st.put(r));
  await done(t);
}
export async function replaceDays(recs) {
  const db = await open();
  const t = db.transaction('days', 'readwrite');
  const st = t.objectStore('days');
  st.clear();
  recs.forEach(r => st.put(r));
  await done(t);
}
export async function clearAll() {
  const db = await open();
  const t = db.transaction(['days', 'meta'], 'readwrite');
  t.objectStore('days').clear();
  t.objectStore('meta').clear();
  await done(t);
}
