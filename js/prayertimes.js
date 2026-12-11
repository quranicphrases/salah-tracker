// Approximate prayer start times from a date, latitude and longitude. Pure maths: no imports, no storage, no network.
// Accurate to a few minutes for most places; official timetables differ by method and safety margins. This file is the only
// place the formula lives, so change the method or the extreme-latitude rules here.
//
// Inputs: date 'YYYY-MM-DD'; lat/lon in degrees (north and east positive); tzMin = minutes the local clock is ahead of UTC on that date.
// Times are returned in minutes after local midnight.
const RAD = Math.PI / 180;

export const DEFAULTS = {
  fajrAngle: 18,   // sun this many degrees below the horizon at Fajr
  ishaAngle: 18,   // and at Isha
  asrFactor: 2,    // shadow length at Asr in object lengths: 1 = Shafi'i/Maliki/Hanbali, 2 = Hanafi
  zoharDelay: 2,   // minutes after solar noon
  highLat: 48      // beyond this latitude, when the sun never reaches an angle, Fajr and Isha are tied to a share of the night
};

// Sun's declination (radians) and the equation of time (minutes) for a calendar day. NOAA's low-precision series.
function sun(y, m, d) {
  const n = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 864e5);
  const g = 2 * Math.PI / 365 * (n - 1);
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  return { decl, eqt };
}

// Start time of each prayer: { fajr, sunrise, zohar, asr, maghrib, isha, approx }. approx is true when an extreme-latitude rule was used.
export function prayerStarts(date, lat, lon, tzMin, options) {
  const o = Object.assign({}, DEFAULTS, options);
  const [y, m, d] = date.split('-').map(Number);
  const { decl, eqt } = sun(y, m, d);
  const noon = 720 - 4 * lon - eqt + tzMin;
  let la = lat * RAD, approx = false;

  // Minutes between solar noon and the moment the sun is at altitude `alt` degrees; null if it never gets there that day.
  const span = alt => {
    const c = (Math.sin(alt * RAD) - Math.sin(la) * Math.sin(decl)) / (Math.cos(la) * Math.cos(decl));
    return Math.abs(c) > 1 ? null : Math.acos(c) / RAD * 4;
  };

  let rise = span(-0.833);
  if (rise === null) {
    // Midnight sun or polar night: use the same day at the highest latitude where the sun does rise and set.
    la = Math.sign(lat || 1) * Math.min(Math.abs(lat), o.highLat) * RAD;
    approx = true;
    rise = span(-0.833);
  }
  const night = 1440 - 2 * rise;
  const share = angle => night * angle / 60;
  const f = span(-o.fajrAngle), i = span(-o.ishaAngle);
  // Never farther from sunrise or sunset than the angle's share of the night; this also covers places where the angle is not reached.
  const fajr = f === null ? noon - rise - share(o.fajrAngle) : Math.max(noon - f, noon - rise - share(o.fajrAngle));
  const isha = i === null ? noon + rise + share(o.ishaAngle) : Math.min(noon + i, noon + rise + share(o.ishaAngle));
  if (f === null || i === null) approx = true;

  const altAsr = Math.atan(1 / (o.asrFactor + Math.tan(Math.abs(la - decl)))) / RAD;
  const a = span(altAsr);
  return { fajr, sunrise: noon - rise, zohar: noon + o.zoharDelay, asr: noon + (a === null ? rise / 2 : a), maghrib: noon + rise, isha, approx };
}

// When each prayer's time ends for the day's display, in order Fajr, Zohar, Asr, Maghrib, Isha: the start of the next prayer.
// Isha runs to midnight because the day itself ends there. Values are minutes after local midnight and never decrease.
export function cutovers(date, lat, lon, tzMin, options) {
  const t = prayerStarts(date, lat, lon, tzMin, options);
  const c = [t.zohar, t.asr, t.maghrib, t.isha, 1440];
  for (let k = 1; k < c.length; k++) if (c[k] < c[k - 1]) c[k] = c[k - 1];
  return { cuts: c.map(x => Math.min(1440, Math.max(0, x))), starts: t };
}

export const clock = m => {
  const r = Math.round(((m % 1440) + 1440) % 1440);
  return String(Math.floor(r / 60)).padStart(2, '0') + ':' + String(r % 60).padStart(2, '0');
};
