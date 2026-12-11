// Transient UI state (not persisted). Persisted UI prefs live in store.getPref/setPref.
const now = new Date();
export const S = {
  tab: 'today',       // today | calendar (opened from Today; the Today tab stays highlighted) | owed | stats | settings
  modal: null,        // open help dialog: { tab: 'mac' | 'win' } or null
  feedHi: null,       // Today tab feed: newest day drawn (null = follow today)
  feedLo: null,       // oldest day drawn
  locMsg: '',         // result of the last "use my location" attempt
  jump: null,         // day to scroll to after the next render (opened from the calendar)
  calLo: null,        // calendar window: first and last month rendered (YYYY-MM)
  calHi: null,
  face: {},           // Friday display face for unmarked days: 'jumuah' | 'farz4'
  mode: 'year',       // stats range: month | year | all
  y: now.getFullYear(),
  m: now.getMonth()
};
