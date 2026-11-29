// Google sign-in (Identity Services token model). Token lives in memory only; it lasts about an hour.
import { GOOGLE_CLIENT_ID, DRIVE_SCOPE } from '../config.js';

let token = null;
let expiresAt = 0;
let gisPromise = null;

export const isConfigured = () => !!GOOGLE_CLIENT_ID;
const authError = (code, message) => Object.assign(new Error(message), { code });

// Load the Google script ahead of the click that needs it, or the sign-in popup can be blocked.
export function preload() {
  if (!isConfigured()) return Promise.resolve();
  if (window.google && window.google.accounts && window.google.accounts.oauth2) return Promise.resolve();
  if (!gisPromise) {
    gisPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { gisPromise = null; reject(authError('NETWORK', 'Could not load Google sign-in. Check your connection.')); };
      document.head.appendChild(s);
    });
  }
  return gisPromise;
}

// interactive=false tries a silent grant and fails fast; interactive=true may open the Google popup.
export async function getToken({ interactive }) {
  if (token && Date.now() < expiresAt - 60000) return token;
  if (!isConfigured()) throw authError('NOT_CONFIGURED', 'Google client ID is not set in js/config.js.');
  await preload();
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: DRIVE_SCOPE,
      callback: r => {
        if (r.error) { reject(authError('NEEDS_LOGIN', 'Google sign-in is needed.')); return; }
        token = r.access_token;
        expiresAt = Date.now() + Number(r.expires_in) * 1000;
        resolve(token);
      },
      error_callback: err => reject(err && err.type === 'popup_failed_to_open'
        ? authError('POPUP_BLOCKED', 'Your browser blocked the Google sign-in window. Allow pop-ups for this app and try again.')
        : authError('NEEDS_LOGIN', 'Google sign-in was cancelled or closed.'))
    });
    client.requestAccessToken({ prompt: interactive ? '' : 'none' });
  });
}

export function clearToken() { token = null; expiresAt = 0; }
export function revoke() {
  const t = token;
  clearToken();
  if (t && window.google && window.google.accounts && window.google.accounts.oauth2) window.google.accounts.oauth2.revoke(t, () => {});
}
