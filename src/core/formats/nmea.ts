import type { FlightLog } from '../types';

const secondsOfDay = (hhmmss: string) =>
  Number(hhmmss.slice(0, 2)) * 3600 + Number(hhmmss.slice(2, 4)) * 60 + Number(hhmmss.slice(4));

const degrees = (value: string, hemisphere: string) => {
  const dot = value.indexOf('.');
  const deg = Number(value.slice(0, dot - 2)) + Number(value.slice(dot - 2)) / 60;
  return hemisphere === 'S' || hemisphere === 'W' ? -deg : deg;
};

function checksumOk(sentence: string): boolean {
  const star = sentence.lastIndexOf('*');
  if (star < 0) return true;
  let sum = 0;
  for (let i = 1; i < star; i++) sum ^= sentence.charCodeAt(i);
  return sum === parseInt(sentence.slice(star + 1, star + 3), 16);
}

/**
 * GPS logs in NMEA 0183, as Eggfinder and most GPS trackers record them.
 * Uses GGA fixes only. Altitude is relative to the first fix.
 */
export function parseNmea(text: string): FlightLog {
  const time: number[] = [];
  const msl: number[] = [];
  const lat: number[] = [];
  const lon: number[] = [];
  let badChecksums = 0;

  for (const raw of text.split(/\r?\n/)) {
    const start = raw.indexOf('$');
    if (start < 0) continue;
    const sentence = raw.slice(start).trim();
    if (!/^\$G[NPLA]GGA,/.test(sentence)) continue;
    if (!checksumOk(sentence)) {
      badChecksums++;
      continue;
    }
    const f = sentence.split('*')[0].split(',');
    if (f[6] === '0' || !f[1] || !f[2] || !f[9]) continue;
    let t = secondsOfDay(f[1]);
    if (time.length && t < time[time.length - 1] - 43200) t += 86400;
    time.push(t);
    lat.push(degrees(f[2], f[3]));
    lon.push(degrees(f[4], f[5]));
    msl.push(Number(f[9]));
  }

  if (!time.length) throw new Error('No GPS fixes found in this file.');
  const warnings = badChecksums ? [`Skipped ${badChecksums} GPS sentences with bad checksums.`] : [];

  return {
    format: 'nmea',
    device: 'GPS (NMEA)',
    meta: { 'Ground elevation (m MSL)': String(msl[0]) },
    reportedEvents: [],
    time: time.map((t) => t - time[0]),
    altitude: msl.map((a) => a - msl[0]),
    extra: { Latitude: lat, Longitude: lon },
    warnings,
  };
}
