import type { FlightLog, ReportedEvent } from '../types';
import { fahrenheitToCelsius, toMeters, type LengthUnit } from '../units';

/**
 * PerfectFlite .pf2 files, as StratoLogger and Pnut altimeters write them:
 * "Key: value" header lines, then "Data: (Time, Altitude, Velocity, ...)" and
 * comma-separated rows. Altitude is in feet AGL unless the header says meters.
 */
export function parsePerfectFlite(text: string): FlightLog {
  const lines = text.split(/\r?\n/);
  const meta: Record<string, string> = {};
  const dataLine = lines.findIndex((l) => l.startsWith('Data:'));
  if (dataLine < 0) throw new Error('No "Data:" line found, so this is not a PerfectFlite file.');

  for (const line of lines.slice(1, dataLine)) {
    const colon = line.indexOf(':');
    if (colon > 0) meta[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }

  const columns = /\((.*)\)/.exec(lines[dataLine])?.[1].split(/,(?![^(]*\))/).map((c) => c.trim()) ?? [];
  const unit: LengthUnit = /\bm(eters)?\b/i.test(meta['Apogee'] ?? '') && !/'/.test(meta['Apogee'] ?? '') ? 'm' : 'ft';

  const time: number[] = [];
  const altitude: number[] = [];
  const velocity: number[] = [];
  const extra: Record<string, number[]> = {};
  const extraColumns = columns.slice(3);
  for (const name of extraColumns) extra[name] = [];

  for (const line of lines.slice(dataLine + 1)) {
    if (!line.trim()) continue;
    const values = line.split(',').map(Number);
    if (values.length < 2 || values.some(Number.isNaN)) continue;
    time.push(values[0]);
    altitude.push(toMeters(values[1], unit));
    if (values.length > 2) velocity.push(toMeters(values[2], unit));
    extraColumns.forEach((name, i) => extra[name].push(values[3 + i]));
  }

  if (extra['Temperature (F)']) {
    extra['Temperature (C)'] = extra['Temperature (F)'].map(fahrenheitToCelsius);
    delete extra['Temperature (F)'];
  }

  const reportedEvents: ReportedEvent[] = [];
  for (const [key, name] of [['Drogue At', 'Drogue'], ['Main At', 'Main']] as const) {
    const seconds = parseFloat(meta[key] ?? '');
    if (Number.isFinite(seconds) && seconds > 0) reportedEvents.push({ name, time: seconds });
  }

  const warnings: string[] = [];
  const expected = parseInt(meta['NumSamps'] ?? '', 10);
  if (Number.isFinite(expected) && expected !== time.length) {
    warnings.push(`The header lists ${expected} samples but the file holds ${time.length}.`);
  }

  return {
    format: 'perfectflite-pf2',
    device: lines[0].trim() || undefined,
    meta,
    reportedEvents,
    time,
    altitude,
    velocity: velocity.length === time.length ? velocity : undefined,
    extra,
    warnings,
  };
}
