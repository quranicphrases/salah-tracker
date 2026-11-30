// Transient UI state (not persisted). Persisted UI prefs live in store.getPref/setPref.
const now = new Date();
export const S = {
  tab: 'today',       // today | calendar (opened from Today; the Today tab stays highlighted) | owed | stats | settings
  modal: null,        // open help dialog: { tab: 'mac' | 'win' } or null
  todayDay: null,     // day shown in the Today tab; null means the real today
  calLo: null,        // calendar window: first and last month rendered (YYYY-MM)
  calHi: null,
  face: {},           // Friday display face for unmarked days: 'jumuah' | 'farz4'
  mode: 'year',       // stats range: month | year | all
  y: now.getFullYear(),
  m: now.getMonth()
};
