import { analyze, compare, parseLog, type FlightLog, type FlightSummary, type LengthUnit } from '../src/core';
import { fromMeters } from '../src/core/units';

export interface CliIo {
  read: (path: string) => string;
  out: (text: string) => void;
  err: (text: string) => void;
}

const USAGE = `Usage: postflight <log> [--sim <openrocket.csv>] [--units ft|m] [--json]

Prints the flight events and numbers for an altimeter log.
With --sim, also compares the flight with an OpenRocket CSV export.`;

const fmt = (value: number | undefined, digits = 1) => (value === undefined ? '-' : value.toFixed(digits));

function table(log: FlightLog, s: FlightSummary, unit: LengthUnit): string {
  const len = (m: number | undefined) => (m === undefined ? '-' : `${fromMeters(m, unit).toFixed(0)} ${unit}`);
  const speed = (m: number | undefined) => (m === undefined ? '-' : `${fromMeters(m, unit).toFixed(1)} ${unit}/s`);
  const t = (seconds: number | undefined) => (seconds === undefined ? '-' : `${fmt(seconds - s.events.liftoff, 2)} s`);
  const rows: [string, string][] = [
    ['Source', `${log.device ?? log.format} (${s.sampleRate.toFixed(0)} Hz)`],
    ['Apogee', `${len(s.apogeeAltitude)} at ${t(s.events.apogee)}`],
    ['Max velocity', `${speed(s.maxVelocity)} at ${t(s.maxVelocityTime)}`],
    ['Burnout (est.)', t(s.events.burnout)],
    ['Main deployment', t(s.events.main)],
    ['Drogue descent', speed(s.drogueDescentRate)],
    ['Main descent', speed(s.mainDescentRate)],
    ['Landing', t(s.events.landing)],
  ];
  if (s.maxAccel !== undefined) rows.push(['Max acceleration', `${fmt(s.maxAccel / 9.81)} g`]);
  for (const e of log.reportedEvents) rows.push([`Logged: ${e.name}`, t(e.time)]);
  const width = Math.max(...rows.map((r) => r[0].length));
  return rows.map(([k, v]) => `${k.padEnd(width)}  ${v}`).join('\n');
}

const pct = (x: number) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;

export function run(args: string[], io: CliIo): number {
  if (!args.length || args.includes('-h') || args.includes('--help')) {
    io.out(USAGE);
    return args.length ? 0 : 2;
  }
  const flag = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const unit = (flag('--units') ?? 'ft') as LengthUnit;
  if (unit !== 'ft' && unit !== 'm') {
    io.err('--units must be ft or m.');
    return 2;
  }
  const simPath = flag('--sim');
  const logPath = args.find((a, i) => !a.startsWith('--') && !['--sim', '--units'].includes(args[i - 1]));
  if (!logPath) {
    io.err(USAGE);
    return 2;
  }

  try {
    const log = parseLog(io.read(logPath));
    const summary = analyze(log);
    const sim = simPath ? parseLog(io.read(simPath)) : undefined;
    const comparison = sim ? compare(log, sim) : undefined;

    if (args.includes('--json')) {
      io.out(JSON.stringify({ summary, comparison, warnings: log.warnings }, null, 2));
      return 0;
    }
    for (const w of log.warnings) io.err(`Note: ${w}`);
    io.out(table(log, summary, unit));
    if (comparison) {
      io.out('');
      io.out(`Against the sim: apogee ${pct(comparison.apogeeError)}, max velocity ${pct(comparison.maxVelocityError)}, ` +
        `apogee ${fmt(comparison.timeToApogeeDelta, 2)} s ${comparison.timeToApogeeDelta >= 0 ? 'later' : 'earlier'}.`);
      if (comparison.dragRatio) {
        io.out(`The flight had ${pct(comparison.dragRatio - 1)} drag compared with the sim during the coast.`);
      }
    }
    return 0;
  } catch (e) {
    io.err(e instanceof Error ? e.message : String(e));
    return 1;
  }
}
