// What a tap or long-press on a box does. Writes go through store.setBox only.
import { S } from './state.js';
import * as store from './store.js';
import { ZOHAR_FARZ, SLOTS } from './slots.js';
import { dow, today } from './dates.js';

export const isJumuahBox = (d, i) => i === ZOHAR_FARZ && dow(d) === 5;

// Which face the Friday Zohar box shows: stored value decides, otherwise the last long-press choice, default Jumu'ah.
export function faceOf(d) {
  const v = store.getVal(d, ZOHAR_FARZ);
  if (v === 3) return 'jumuah';
  if (v === 1 || v === 2) return 'farz4';
  return S.face[d] || 'jumuah';
}

export function nextVal(d, i) {
  const v = store.getVal(d, i);
  if (SLOTS[i].cat === 'farz') {
    if (isJumuahBox(d, i) && faceOf(d) === 'jumuah') return v === 3 ? 0 : 3;
    return v === 0 ? 1 : (v === 1 ? 2 : 0);
  }
  return v === 0 ? 1 : 0;
}

export async function tapBox(d, i) {
  if (d > today()) return;
  await store.setBox(d, i, nextVal(d, i));
}

// Long-press on Friday: swap Jumu'ah and 4 farz. Prayed stays prayed; made up becomes unmarked.
export async function swapFace(d) {
  if (dow(d) !== 5 || d > today()) return;
  const v = store.getVal(d, ZOHAR_FARZ);
  S.face[d] = faceOf(d) === 'jumuah' ? 'farz4' : 'jumuah';
  if (v === 3) await store.setBox(d, ZOHAR_FARZ, 1);
  else if (v === 1) await store.setBox(d, ZOHAR_FARZ, 3);
  else if (v === 2) await store.setBox(d, ZOHAR_FARZ, 0);
}
