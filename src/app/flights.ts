import { analyze, compare, parseLog, readTable, smooth, type Comparison, type CsvOptions, type FlightLog, type FlightSummary } from '../core';

export interface Flight {
  id: string;
  name: string;
  text: string;
  options: CsvOptions;
  log: FlightLog;
  summary: FlightSummary;
  isSim: boolean;
  color: string;
  hidden: boolean;
  /** Seconds from liftoff, with velocity from the log or derived from altitude. */
  plot: { time: number[]; altitude: number[]; velocity: number[] };
}

export interface NeedsColumns {
  name: string;
  text: string;
  header: string[];
  error: string;
}

export type LoadResult = { flight: Flight } | { needsColumns: NeedsColumns } | { error: string };

export const COLORS = ['#e8590c', '#0b7f73', '#7b3fa0', '#9a6a00', '#c2255c'];
export const SIM_COLOR = '#4c6e91';

let counter = 0;

function build(name: string, text: string, options: CsvOptions, log: FlightLog): Flight {
  const summary = analyze(log);
  const liftoff = summary.events.liftoff;
  const velocity = log.velocity ?? smooth(log, summary.sampleRate).velocity;
  return {
    id: `f${++counter}`,
    name,
    text,
    options,
    log,
    summary,
    isSim: log.format === 'openrocket-csv',
    color: '',
    hidden: false,
    plot: { time: log.time.map((t) => t - liftoff), altitude: log.altitude, velocity },
  };
}

export function loadFlight(name: string, text: string, options: CsvOptions = {}): LoadResult {
  try {
    return { flight: build(name, text, options, parseLog(text, options)) };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    if (error.includes('Pick one by hand')) {
      const table = readTable(text);
      const header = table.header.length ? table.header : table.rows[0].map((_, i) => `Column ${i + 1}`);
      return { needsColumns: { name, text, header, error } };
    }
    return { error: `${name}: ${error}` };
  }
}

export function nextColor(flights: Flight[], isSim: boolean): string {
  if (isSim) return SIM_COLOR;
  const used = new Set(flights.map((f) => f.color));
  return COLORS.find((c) => !used.has(c)) ?? COLORS[flights.length % COLORS.length];
}

/** The flight the readouts describe: the first visible logged flight, else the first visible one. */
export const primaryFlight = (flights: Flight[]) =>
  flights.find((f) => !f.hidden && !f.isSim) ?? flights.find((f) => !f.hidden);

export function simComparison(flights: Flight[]): Comparison | undefined {
  const flight = flights.find((f) => !f.hidden && !f.isSim);
  const sim = flights.find((f) => !f.hidden && f.isSim);
  return flight && sim ? compare(flight.log, sim.log) : undefined;
}
