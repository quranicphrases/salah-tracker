// Settings screen: start date, Google Drive backup, export/import, developer tools.
import { today, fmtShort } from '../dates.js';
import { S } from '../state.js';
import { todayCutovers } from '../rules.js';
import { clock } from '../prayertimes.js';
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
  return '<div class="field"><div>Google Drive backup<small>' + (sy.email ? 'Connected as <b>' + sy.email + '</b>' : line) + (sy.email && line !== 'Connected' ? '<br>' + line : '') + '<br>Last sync: ' + when(sy.lastSync) + '. Syncs when you open the app, at most once every 24 hours.</small></div><button class="btn p" data-a="sync-now" ' + (st.status === 'syncing' ? 'disabled' : '') + '>' + (st.status === 'syncing' ? 'Syncing…' : 'Sync now') + '</button></div>' +
    '<div class="field"><div>Disconnect<small>Stops syncing. Files already in your Drive are kept.</small></div><button class="btn" data-a="sync-disconnect">Disconnect</button></div>';
}

const field = (title, text, action = '') => '<div class="field"><div>' + title + '<small>' + text + '</small></div>' + action + '</div>';

function prayerSection() {
  const loc = store.getPref('loc', null), asr = store.getPref('asr', 'hanafi'), c = loc ? todayCutovers() : null;
  const st = c && c.starts;
  const times = st ? 'Today (approximate): Fajr ' + clock(st.fajr) + ', Zohar ' + clock(st.zohar) + ', Asr ' + clock(st.asr) + ', Maghrib ' + clock(st.maghrib) + ', Isha ' + clock(st.isha) + '.' + (st.approx ? ' Extreme latitude, so these are rougher.' : '') : '';
  return '<h2 class="sh"><span>Prayer times</span></h2>' +
    field('Location', 'Stays on this device. Used only to work out when each prayer\'s time ends, so a box turns red when the next prayer starts. Without a location, boxes turn red at midnight.' + (S.locMsg ? '<br><b>' + S.locMsg + '</b>' : '') + (times ? '<br>' + times : '')) +
    '<div class="field"><label for="locLat">Latitude<small>North is positive</small></label><input type="number" class="num" id="locLat" inputmode="decimal" step="0.01" min="-90" max="90" value="' + (loc ? loc.lat : '') + '" placeholder="24.86"></div>' +
    '<div class="field"><label for="locLon">Longitude<small>East is positive</small></label><input type="number" class="num" id="locLon" inputmode="decimal" step="0.01" min="-180" max="180" value="' + (loc ? loc.lon : '') + '" placeholder="67.01"></div>' +
    field('Use my location', 'Your browser asks first. Only the rounded numbers are kept.', '<button class="btn" data-a="loc-use">Use</button>') +
    '<div class="field"><label for="asrRule">Asr time<small>Hanafi counts shadow as 2× height; standard as 1×</small></label><select id="asrRule"><option value="hanafi"' + (asr !== 'standard' ? ' selected' : '') + '>Hanafi</option><option value="standard"' + (asr === 'standard' ? ' selected' : '') + '>Standard</option></select></div>';
}

function appSection() {
  let rows = '<h2 class="sh"><span>App</span></h2>' + field('Version', APP_VERSION + (P.version ? '_' + P.version : ''));
  if (P.installed) rows += field('Install app', 'Installed on this device.');
  else if (P.canInstall) rows += field('Install app', 'Adds Salah tracker to your home screen so it opens like an app.', '<button class="btn p" data-a="pwa-install">Install</button>');
  else if (isIOS()) rows += field('Install app', 'In Safari tap the Share button, then "Add to Home Screen". The installed app keeps its own data, separate from Safari, so use Drive backup or Export and Import to move it.');
  else rows += field('Install app', 'Use the install icon at the right end of the address bar, or the browser menu → Install app. ' + (P.enabled ? 'If neither appears, your browser may be holding back the offer for a while after an uninstall.' : 'Needs offline use, which is off on localhost: add ?sw=1 to the address.'));
  // Always shown (not tied to install state): the help is for the installed app window, but a blocked pop-up can happen anywhere.
  if (auth.isConfigured()) rows += field('Pop-up help', 'If the Google sign-in window does not open when you connect Drive.', '<button class="btn" data-a="popup-help">Open</button>');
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
  rows += field('App tour', 'A short walk through marking prayers, Fridays, the calendar and backup.', '<button class="btn" data-a="tour-open">Show tour</button>');
  if (P.persisted !== null) rows += field('Browser storage', P.persisted ? 'Protected from automatic clearing.' : 'Your browser may clear stored data if the device runs low on space. Turn on Drive backup or export now and then.');
  return rows;
}

export function settingsView() {
  const m = store.getMeta(), T = today(), n = store.dayCount();
  const kb = ((n * 45) / 1024).toFixed(1);
  const sample = (!DEV || m.sync.enabled) ? '' :
    '<div class="field"><div>Load sample data<small>Replaces your local data with 330 days of made-up data.</small></div><button class="btn" data-a="sample">Load</button></div>';
  return '<div class="top"><h1 class="h1">Settings</h1></div>' +
    '<div class="field"><div>Start date<small>Days before this are hidden, never deleted. Unmarked days from here on count as missed.</small></div><input type="date" id="startDate" aria-label="Start date" value="' + m.startDate + '" max="' + T + '"></div>' +
    '<h2 class="sh"><span>Show missed prayers as red</span></h2>' +
    '<div class="hint" style="margin:-2px 3px 4px">Mandatory prayers and witr are always red when missed. Unchecked categories stay white.</div>' +
    ['sunnah', 'nafl'].map(k => '<label class="field"><div>' + CATEGORIES[k].name + '</div><input type="checkbox" data-pref="' + CATEGORIES[k].missedPref + '" ' + (store.getPref(CATEGORIES[k].missedPref, true) ? 'checked' : '') + '></label>').join('') +
    prayerSection() +
    driveSection() +
    appSection() +
    '<div class="field"><div>Export data<small>' + n + ' days stored, about ' + kb + ' KB. Last export: ' + (m.lastExport ? fmtShort(m.lastExport) : 'never') + '</small></div><button class="btn" data-a="export">Export</button></div>' +
    '<div class="field"><div>Import data<small>Merges a backup file into your data. For each day the newest edit wins.</small></div><button class="btn" data-a="import">Import</button></div>' +
    (DEV ? '<h2 class="sh"><span>Developer</span></h2>' + sample : '<h2 class="sh"><span>Data</span></h2>') +
    '<div class="field"><div>Erase local data<small>Deletes everything stored in this browser. Drive files are not touched.</small></div><button class="btn" data-a="erase">Erase</button></div>' +
    '<div class="hint" style="margin-top:12px"><a href="about.html">About</a> · <a href="privacy.html">Privacy policy</a></div>';
}
