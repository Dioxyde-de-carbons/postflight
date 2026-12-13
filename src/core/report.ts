import type { Comparison } from './compare';
import type { FlightLog, FlightSummary } from './types';
import { fromMeters, type LengthUnit } from './units';

export interface ReportRow {
  label: string;
  value: string;
}

const signedPercent = (x: number) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;

export function summaryRows(log: FlightLog, s: FlightSummary, unit: LengthUnit): ReportRow[] {
  const len = (m: number) => `${fromMeters(m, unit).toFixed(0)} ${unit}`;
  const speed = (m: number | undefined) => (m === undefined ? '-' : `${fromMeters(m, unit).toFixed(1)} ${unit}/s`);
  const t = (seconds: number | undefined) => (seconds === undefined ? '-' : `${(seconds - s.events.liftoff).toFixed(2)} s`);
  const rows: ReportRow[] = [
    { label: 'Source', value: `${log.device ?? log.format} (${s.sampleRate.toFixed(0)} Hz)` },
    { label: 'Apogee', value: `${len(s.apogeeAltitude)} at ${t(s.events.apogee)}` },
    { label: 'Max velocity', value: `${speed(s.maxVelocity)} at ${t(s.maxVelocityTime)}` },
    { label: 'Burnout (est.)', value: t(s.events.burnout) },
    { label: 'Main deployment', value: t(s.events.main) },
    { label: 'Drogue descent', value: speed(s.drogueDescentRate) },
    { label: 'Main descent', value: speed(s.mainDescentRate) },
    { label: 'Landing', value: t(s.events.landing) },
  ];
  if (s.maxAccel !== undefined) rows.push({ label: 'Max acceleration', value: `${(s.maxAccel / 9.81).toFixed(1)} g` });
  for (const e of log.reportedEvents) rows.push({ label: `Logged: ${e.name}`, value: t(e.time) });
  return rows;
}

/** Each value is the flight against the sim. */
export function comparisonRows(c: Comparison): ReportRow[] {
  const rows: ReportRow[] = [
    { label: 'Apogee', value: signedPercent(c.apogeeError) },
    { label: 'Max velocity', value: signedPercent(c.maxVelocityError) },
    { label: 'Time to apogee', value: `${Math.abs(c.timeToApogeeDelta).toFixed(2)} s ${c.timeToApogeeDelta >= 0 ? 'later' : 'earlier'}` },
  ];
  if (c.dragRatio) rows.push({ label: 'Drag in the coast', value: signedPercent(c.dragRatio - 1) });
  return rows;
}
