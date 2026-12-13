import type { FlightLog, FormatId, ReportedEvent } from '../types';
import { toMeters, unitFromHeader, type LengthUnit } from '../units';

export type Role = 'time' | 'altitude' | 'velocity' | 'accel';

export interface CsvOptions {
  /** Column index for each role. Missing roles are guessed from the header. */
  columns?: Partial<Record<Role, number>>;
  /** Unit for altitude, velocity and acceleration when the header does not say. */
  lengthUnit?: LengthUnit;
  /** Time in milliseconds instead of seconds. Guessed when not given. */
  timeInMs?: boolean;
}

export interface CsvTable {
  header: string[];
  rows: number[][];
  comments: string[];
}

/** Matches whole words, treating "_" as a separator so "alt_m" counts as "alt". */
const words = (list: string) => new RegExp(`(?<![a-z])(${list})(?![a-z])`, 'i');

const ROLE_PATTERNS: Record<Role, RegExp> = {
  time: /^#?\s*(time|t|seconds?|elapsed|timestamp|ms)(?![a-z])/i,
  altitude: words('altitude|alt|height|agl'),
  velocity: words('vertical velocity|velocity|vel|speed'),
  accel: words('vertical acceleration|acceleration|accel|acc'),
};

/** Columns that match a pattern but hold something else, like GPS height or total speed. */
const ROLE_EXCLUDE: Partial<Record<Role, RegExp>> = {
  altitude: words('gps|msl|asl|sea level|target|setting'),
  velocity: words('lateral|horizontal|wind|total'),
  accel: words('lateral|horizontal|total|x|y|[xy][- ]?axis'),
};

function detectDelimiter(lines: string[]): string {
  const sample = lines.slice(0, 20).join('\n');
  const counts = [',', ';', '\t'].map((d) => [d, sample.split(d).length] as const);
  return counts.sort((a, b) => b[1] - a[1])[0][0];
}

const isNumeric = (field: string) => field.trim() !== '' && Number.isFinite(Number(field));

export function readTable(text: string): CsvTable {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const comments = lines.filter((l) => l.startsWith('#'));
  const body = lines.filter((l) => !l.startsWith('#'));
  const delimiter = detectDelimiter(body.length ? body : lines);
  const split = (l: string) => l.split(delimiter).map((f) => f.trim().replace(/^"|"$/g, ''));

  const firstData = body.findIndex((l) => split(l).filter(isNumeric).length >= 2);
  if (firstData < 0) throw new Error('No rows of numbers found.');

  let header = firstData > 0 ? split(body[firstData - 1]) : [];
  if (!header.length) {
    // OpenRocket and others put the header in the last comment line before the data.
    const headerComment = [...comments].reverse().find((c) => split(c.replace(/^#\s*/, '')).length >= 2);
    if (headerComment) header = split(headerComment.replace(/^#\s*/, ''));
  }

  const rows: number[][] = [];
  for (const line of body.slice(firstData)) {
    const fields = split(line);
    if (fields.filter(isNumeric).length < 2) continue;
    rows.push(fields.map((f) => (isNumeric(f) ? Number(f) : NaN)));
  }
  return { header, rows, comments };
}

export function guessColumns(header: string[]): Partial<Record<Role, number>> {
  const found: Partial<Record<Role, number>> = {};
  for (const role of Object.keys(ROLE_PATTERNS) as Role[]) {
    const index = header.findIndex((h) => ROLE_PATTERNS[role].test(h) && !ROLE_EXCLUDE[role]?.test(h));
    if (index >= 0) found[role] = index;
  }
  return found;
}

function column(rows: number[][], index: number | undefined): number[] | undefined {
  return index === undefined ? undefined : rows.map((r) => r[index]);
}

/** OpenRocket writes events as comments: "# Event APOGEE occurred at t=12.3 seconds". */
function eventsFromComments(comments: string[]): ReportedEvent[] {
  const events: ReportedEvent[] = [];
  for (const c of comments) {
    const m = /Event\s+(\w+)\s+occurred at t=([\d.]+)/i.exec(c);
    if (m) events.push({ name: m[1].toLowerCase().replace(/_/g, ' '), time: parseFloat(m[2]) });
  }
  return events;
}

export function parseCsv(text: string, options: CsvOptions = {}, format: FormatId = 'csv'): FlightLog {
  const { header, rows, comments } = readTable(text);
  const columns = { ...guessColumns(header), ...options.columns };
  const warnings: string[] = [];

  if (columns.time === undefined) throw new Error('Could not find a time column. Pick one by hand.');
  if (columns.altitude === undefined) throw new Error('Could not find an altitude column. Pick one by hand.');

  const valid = rows.filter((r) => Number.isFinite(r[columns.time!]) && Number.isFinite(r[columns.altitude!]));
  let time = column(valid, columns.time)!;
  const timeInMs =
    options.timeInMs ?? (/\bms\b|millis/i.test(header[columns.time] ?? '') || time[time.length - 1] - time[0] > 5000);
  if (timeInMs) time = time.map((t) => t / 1000);

  const unitFor = (role: Role): LengthUnit => {
    const fromHeader = unitFromHeader(header[columns[role]!] ?? '');
    if (fromHeader) return fromHeader;
    if (!options.lengthUnit && role === 'altitude') {
      warnings.push('The altitude column does not name its unit, so meters were assumed.');
    }
    return options.lengthUnit ?? 'm';
  };

  const convert = (role: Role) => {
    const values = column(valid, columns[role]);
    if (!values) return undefined;
    const unit = unitFor(role);
    return values.map((v) => toMeters(v, unit));
  };

  const altitude = convert('altitude')!;
  const ground = altitude[0];
  const used = new Set(Object.values(columns));
  const extra: Record<string, number[]> = {};
  header.forEach((name, i) => {
    if (!used.has(i) && name) extra[name] = column(valid, i)!;
  });

  return {
    format,
    meta: {},
    reportedEvents: eventsFromComments(comments),
    time: time.map((t) => t - time[0]),
    altitude: format === 'openrocket-csv' ? altitude : altitude.map((a) => a - ground),
    velocity: convert('velocity'),
    accel: convert('accel'),
    extra,
    warnings,
  };
}

export const parseOpenRocketCsv = (text: string) => parseCsv(text, { lengthUnit: 'm' }, 'openrocket-csv');
