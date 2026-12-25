// sun.js — the real position of the sun over 太和殿, from the NOAA solar
// position algorithm. No lookup tables and no hand-tuned "sunset at 6pm":
// the elevation that drives the sky shader is computed from the date, the clock
// and the site's latitude/longitude, so 冬至正午 really is low and 夏至正午 really
// is high at this latitude.
//
// Accuracy is about ±0.01° for the years around 2000, degrading slowly; that is
// far below what a rendered sky can resolve.

/** 太和殿, 紫禁城, 北京. */
export const SITE = {
  latitudeDeg: 39.9163,
  longitudeDeg: 116.3972,
  timezoneHours: 8,
  elevationM: 45,
};

const DEG = Math.PI / 180;

/** Julian day from a UTC date. */
function julianDay(date) {
  return date.getTime() / 86400000 + 2440587.5;
}

/**
 * Solar position for a local civil time at a site.
 * @param {Date} date - the instant to evaluate (any timezone; only the epoch matters)
 * @param {{latitudeDeg:number, longitudeDeg:number, timezoneHours:number}} site
 * @returns {{azimuthDeg:number, elevationDeg:number, declinationDeg:number, hourAngleDeg:number}}
 *   azimuth is measured clockwise from north (0 = N, 90 = E, 180 = S, 270 = W).
 */
export function solarPosition(date, site = SITE) {
  const jd = julianDay(date);
  const t = (jd - 2451545) / 36525; // Julian centuries since J2000.0

  // Geometric mean longitude and anomaly of the sun (NOAA / Meeus).
  const l0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360;
  const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);

  const mRad = m * DEG;
  const c = Math.sin(mRad) * (1.914602 - t * (0.004817 + 0.000014 * t))
    + Math.sin(2 * mRad) * (0.019993 - 0.000101 * t)
    + Math.sin(3 * mRad) * 0.000289;

  const trueLongitude = l0 + c;
  const omega = 125.04 - 1934.136 * t;
  const apparentLongitude = trueLongitude - 0.00569 - 0.00478 * Math.sin(omega * DEG);

  const meanObliquity = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliquity = meanObliquity + 0.00256 * Math.cos(omega * DEG);

  const declination = Math.asin(Math.sin(obliquity * DEG) * Math.sin(apparentLongitude * DEG)) / DEG;

  // Equation of time, in minutes.
  const y = Math.tan((obliquity / 2) * DEG) ** 2;
  const l0Rad = l0 * DEG;
  const eqTime = 4 / DEG * (
    y * Math.sin(2 * l0Rad)
    - 2 * e * Math.sin(mRad)
    + 4 * e * y * Math.sin(mRad) * Math.cos(2 * l0Rad)
    - 0.5 * y * y * Math.sin(4 * l0Rad)
    - 1.25 * e * e * Math.sin(2 * mRad)
  );

  // Local true solar time, in minutes from local midnight.
  const utcMinutes = (date.getUTCHours() * 60) + date.getUTCMinutes() + date.getUTCSeconds() / 60;
  const localMinutes = utcMinutes + site.timezoneHours * 60;
  const trueSolarMinutes = localMinutes + eqTime + 4 * site.longitudeDeg - 60 * site.timezoneHours;
  const hourAngle = trueSolarMinutes / 4 - 180; // degrees

  const latRad = site.latitudeDeg * DEG;
  const decRad = declination * DEG;
  const haRad = hourAngle * DEG;
  const cosZenith = Math.sin(latRad) * Math.sin(decRad)
    + Math.cos(latRad) * Math.cos(decRad) * Math.cos(haRad);
  const zenith = Math.acos(Math.min(1, Math.max(-1, cosZenith))) / DEG;
  const elevation = 90 - zenith;

  // Azimuth from north, clockwise.
  const sinAz = -Math.sin(haRad) * Math.cos(decRad) / Math.max(1e-6, Math.sin(zenith * DEG));
  const cosAz = (Math.sin(decRad) - Math.sin(latRad) * Math.cos(zenith * DEG))
    / Math.max(1e-6, Math.cos(latRad) * Math.sin(zenith * DEG));
  let azimuth = Math.atan2(sinAz, cosAz) / DEG;
  if (azimuth < 0) azimuth += 360;

  return {
    azimuthDeg: azimuth,
    elevationDeg: elevation,
    declinationDeg: declination,
    hourAngleDeg: hourAngle,
    equationOfTimeMinutes: eqTime,
  };
}

/**
 * Sunrise / sunset for a local civil date at a site, as minutes from midnight.
 * Returns null when the sun never rises or never sets (not true at this latitude).
 *
 * Solar noon is when true solar time = 12:00, i.e. local clock time
 * `720 - eqTime - 4·lon + 60·tz`. Deriving it from the hour angle instead
 * double-counts the equation of time and produces times that are hours off.
 * @returns {{sunrise:number, sunset:number, solarNoon:number}|null}
 */
export function sunTimes(date, site = SITE) {
  // Evaluate at local noon; declination and the equation of time move little
  // across a single day, so one sample is enough for scheduling.
  const noon = new Date(Date.UTC(
    date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(),
    Math.round(12 - site.timezoneHours), 0, 0,
  ));
  const sample = solarPosition(noon, site);
  const latRad = site.latitudeDeg * DEG;
  const decRad = sample.declinationDeg * DEG;
  const cosHa = -Math.tan(latRad) * Math.tan(decRad);
  if (cosHa < -1 || cosHa > 1) return null;
  const ha = Math.acos(cosHa) / DEG;
  const solarNoon = 720 - sample.equationOfTimeMinutes
    - 4 * site.longitudeDeg + 60 * site.timezoneHours;
  return {
    sunrise: solarNoon - ha * 4,
    sunset: solarNoon + ha * 4,
    solarNoon,
  };
}

/** Format minutes-from-midnight as HH:MM. */
export function formatClock(minutes) {
  const wrapped = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = Math.round(wrapped % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * A local Date on a given day at a given clock time.
 * @param {number} dayOfYear 1–366
 * @param {number} minutes minutes after local midnight
 */
export function localDate(dayOfYear, minutes, year = 2026) {
  const base = new Date(Date.UTC(year, 0, 1, 0, 0, 0));
  base.setUTCDate(base.getUTCDate() + dayOfYear - 1);
  return new Date(base.getTime() + (minutes - SITE.timezoneHours * 60) * 60000);
}

/** The four seasonal checkpoints, as day-of-year values. */
export const SEASONS = [
  { key: 'vernal', label: '春分', dayOfYear: 80 },
  { key: 'summer', label: '夏至', dayOfYear: 172 },
  { key: 'autumn', label: '秋分', dayOfYear: 266 },
  { key: 'winter', label: '冬至', dayOfYear: 355 },
];
