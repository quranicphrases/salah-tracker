// Developer tools switch: ?dev=1 / ?dev=0 in the URL is remembered in this browser; ?dev=auto clears it; otherwise config decides.
import { DEV_TOOLS } from './config.js';

const KEY = 'salah-tracker.dev';

function resolve() {
  let flag = null;
  try {
    const q = new URLSearchParams(location.search).get('dev');
    if (q === '1' || q === '0') localStorage.setItem(KEY, q);
    else if (q === 'auto') localStorage.removeItem(KEY);
    flag = localStorage.getItem(KEY);
  } catch (e) { /* storage unavailable */ }
  if (flag === '1') return true;
  if (flag === '0') return false;
  if (DEV_TOOLS === 'auto') return ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  return DEV_TOOLS === true;
}
export const DEV = resolve();
