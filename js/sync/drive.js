// Thin Google Drive REST client. Knows Drive's wire format and nothing about prayers.
import { DRIVE_FOLDER_NAME } from '../config.js';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const driveError = (code, message) => Object.assign(new Error(message), { code });

async function call(token, url, opts = {}) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + token, ...(opts.headers || {}) } });
    } catch (e) {
      if (attempt < 2) { await sleep(600 * 2 ** attempt); continue; }
      throw driveError('NETWORK', 'No connection to Google Drive.');
    }
    if (res.ok) return res;
    if (res.status === 401) throw driveError('NEEDS_LOGIN', 'Your Google session expired.');
    let reason = '';
    if (res.status === 403) {
      try { const j = await res.clone().json(); reason = (j.error && j.error.errors && j.error.errors[0] && j.error.errors[0].reason) || ''; } catch (e) { /* ignore */ }
    }
    const retry = res.status === 429 || res.status >= 500 || /ateLimit/.test(reason);
    if (retry && attempt < 3) { await sleep(600 * 2 ** attempt); continue; }
    throw driveError('HTTP_' + res.status, 'Google Drive returned an error (' + res.status + ').');
  }
}
const q = s => encodeURIComponent(s);

async function findFolder(token) {
  const query = `name='${DRIVE_FOLDER_NAME}' and mimeType='${FOLDER_MIME}' and trashed=false`;
  const res = await call(token, `${API}/files?q=${q(query)}&orderBy=createdTime&fields=files(id)&pageSize=10`);
  const j = await res.json();
  return j.files && j.files.length ? j.files[0].id : null;
}
async function createFolder(token) {
  const res = await call(token, `${API}/files?fields=id`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: DRIVE_FOLDER_NAME, mimeType: FOLDER_MIME })
  });
  return (await res.json()).id;
}
// Reuse the cached folder when it still exists and isn't trashed; otherwise find or create it.
export async function ensureFolder(token, cachedId) {
  if (cachedId) {
    try {
      const res = await call(token, `${API}/files/${cachedId}?fields=id,trashed`);
      const j = await res.json();
      if (!j.trashed) return cachedId;
    } catch (e) { if (e.code === 'NEEDS_LOGIN' || e.code === 'NETWORK') throw e; }
  }
  return (await findFolder(token)) || (await createFolder(token));
}

// Email of the signed-in Google account, shown in Settings. Best effort: null when Google does not return it.
export async function accountEmail(token) {
  try {
    const res = await call(token, `${API}/about?fields=user(emailAddress)`);
    return ((await res.json()).user || {}).emailAddress || null;
  } catch (e) { return null; }
}

export async function listFiles(token, folderId) {
  const out = [];
  let page = '';
  do {
    const query = `'${folderId}' in parents and trashed=false`;
    const res = await call(token, `${API}/files?q=${q(query)}&fields=nextPageToken,files(id,name,version,createdTime)&pageSize=1000&orderBy=createdTime${page}`);
    const j = await res.json();
    out.push(...(j.files || []));
    page = j.nextPageToken ? '&pageToken=' + encodeURIComponent(j.nextPageToken) : '';
  } while (page);
  return out;
}

export async function download(token, id) {
  const res = await call(token, `${API}/files/${id}?alt=media`);
  return res.json();
}

// Create (no id) or overwrite (id) a JSON file; returns {id, version}.
export async function upload(token, { id, name, folderId, body }) {
  if (id) {
    const res = await call(token, `${UPLOAD}/files/${id}?uploadType=media&fields=id,version`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body
    });
    return res.json();
  }
  const boundary = 'salah' + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name, parents: [folderId], mimeType: 'application/json' });
  const multipart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
  const res = await call(token, `${UPLOAD}/files?uploadType=multipart&fields=id,version`, {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: multipart
  });
  return res.json();
}

export async function remove(token, id) {
  await call(token, `${API}/files/${id}`, { method: 'DELETE' });
}
