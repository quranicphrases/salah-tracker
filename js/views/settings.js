// Settings screen: start date, Google Drive backup, export/import, developer tools.
import { today, fmtShort } from '../dates.js';
import { CATEGORIES } from '../slots.js';
import * as store from '../store.js';
import * as auth from '../sync/auth.js';
import { getState } from '../sync/sync.js';
import { DEV } from '../dev.js';
import { pwaState as P, isIOS } from '../pwa.js';
import { APP_VERSION } from '../config.js';

const when = ms => (ms ? new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'never');

function driveSection() {
  if (!auth.isConfigured()) {
    return '<div class="field"><div>Google Drive backup<small>Not set up yet. Add your Google OAuth client ID in js/config.js (see design.md, Google setup).</small></div></div>';
  }
  auth.preload().catch(() => {});
  const sy = store.getMeta().sync, st = getState();
  if (!sy.enabled) {
    const busy = st.status === 'syncing';
    return '<div class="field"><div>Google Drive backup<small>Saves your data into a "salah-tracker" folder in your own Google Drive. Nothing goes through any server of ours.</small></div><button class="btn p" data-a="sync-connect" ' + (busy ? 'disabled' : '') + '>' + (busy ? 'Connecting…' : 'Connect') + '</button></div>';
  }
  const line = st.status === 'syncing' ? 'Syncing…' : (st.message || (sy.lastError ? 'Last attempt failed: ' + sy.lastError : 'Connected'));
  return '<div class="field"><div>Google Drive backup<small>' + line + '<br>Last sync: ' + when(sy.lastSync) + '. Syncs when you open the app, at most once every 24 hours.</small></div><button class="btn p" data-a="sync-now" ' + (st.status === 'syncing' ? 'disabled' : '') + '>' + (st.status === 'syncing' ? 'Syncing…' : 'Sync now') + '</button></div>' +
    '<div class="field"><div>Disconnect<small>Stops syncing. Files already in your Drive are kept.</small></div><button class="btn" data-a="sync-disconnect">Disconnect</button></div>';
}

const field = (title, text, action = '') => '<div class="field"><div>' + title + '<small>' + text + '</small></div>' + action + '</div>';

function appSection() {
  let rows = '<div class="sh"><span>App</span></div>' + field('Version', APP_VERSION + (P.version ? '_' + P.version : ''));
  if (P.installed) rows += field('Install app', 'Installed on this device.', auth.isConfigured() ? '<button class="btn" data-a="popup-help">Pop-up help</button>' : '');
  else if (P.canInstall) rows += field('Install app', 'Adds Salah tracker to your home screen so it opens like an app.', '<button class="btn p" data-a="pwa-install">Install</button>');
  else if (isIOS()) rows += field('Install app', 'In Safari tap the Share button, then "Add to Home Screen". The installed app keeps its own data, separate from Safari, so use Drive backup or Export and Import to move it.');
  let off;
  if (!P.supported) off = 'Not supported in this browser.';
  else if (!P.enabled) off = 'Off on localhost. Add ?sw=1 to the address to try it.';
  else if (P.controlled) off = 'Ready: the app opens without internet.';
  else off = 'Getting ready. Open the app once with internet.';
  if (P.message) off += ' ' + P.message;
  if (!P.online) off += ' You are offline.';
  const btn = !(P.enabled && P.controlled) ? ''
    : P.updateReady ? '<button class="btn p" data-a="pwa-apply">Update now</button>'
    : '<button class="btn" data-a="pwa-check">' + (P.checking ? 'Checking…' : 'Check for updates') + '</button>';
  rows += field('Offline use and updates', off, btn);
  if (P.persisted !== null) rows += field('Browser storage', P.persisted ? 'Protected from automatic clearing.' : 'Your browser may clear stored data if the device runs low on space. Turn on Drive backup or export now and then.');
  return rows;
}

export function settingsView() {
  const m = store.getMeta(), T = today(), n = store.dayCount();
  const kb = ((n * 45) / 1024).toFixed(1);
  const sample = (!DEV || m.sync.enabled) ? '' :
    '<div class="field"><div>Load sample data<small>Replaces your local data with 330 days of made-up data.</small></div><button class="btn" data-a="sample">Load</button></div>';
  return '<div class="top"><div class="h1">Settings</div></div>' +
    '<div class="field"><div>Start date<small>Days before this are hidden, never deleted. Unmarked days from here on count as missed.</small></div><input type="date" id="startDate" value="' + m.startDate + '" max="' + T + '"></div>' +
    '<div class="sh"><span>Show missed prayers as red</span></div>' +
    '<div class="hint" style="margin:-2px 3px 4px">Mandatory prayers and witr are always red when missed. Unchecked categories stay white.</div>' +
    ['sunnah', 'nafl'].map(k => '<label class="field"><div>' + CATEGORIES[k].name + '</div><input type="checkbox" data-pref="' + CATEGORIES[k].missedPref + '" ' + (store.getPref(CATEGORIES[k].missedPref, true) ? 'checked' : '') + '></label>').join('') +
    driveSection() +
    appSection() +
    '<div class="field"><div>Export data<small>' + n + ' days stored, about ' + kb + ' KB. Last export: ' + (m.lastExport ? fmtShort(m.lastExport) : 'never') + '</small></div><button class="btn" data-a="export">Export</button></div>' +
    '<div class="field"><div>Import data<small>Merges a backup file into your data. For each day the newest edit wins.</small></div><button class="btn" data-a="import">Import</button></div>' +
    (DEV ? '<div class="sh"><span>Developer</span></div>' + sample : '<div class="sh"><span>Data</span></div>') +
    '<div class="field"><div>Erase local data<small>Deletes everything stored in this browser. Drive files are not touched.</small></div><button class="btn" data-a="erase">Erase</button></div>' +
    '<div class="hint" style="margin-top:12px"><a href="about.html">About</a> · <a href="privacy.html">Privacy policy</a></div>';
}
