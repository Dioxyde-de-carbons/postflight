import { analyze, compare, comparisonRows, parseLog, summaryRows, type LengthUnit, type ReportRow } from '../src/core';

export interface CliIo {
  read: (path: string) => string;
  out: (text: string) => void;
  err: (text: string) => void;
}

const USAGE = `Usage: postflight <log> [--sim <openrocket.csv>] [--units ft|m] [--json]

Prints the flight events and numbers for an altimeter log.
With --sim, also compares the flight with an OpenRocket CSV export.`;

function aligned(rows: ReportRow[]): string {
  const width = Math.max(...rows.map((r) => r.label.length));
  return rows.map((r) => `${r.label.padEnd(width)}  ${r.value}`).join('\n');
}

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
    io.out(aligned(summaryRows(log, summary, unit)));
    if (comparison) io.out(`\nFlight against the sim\n${aligned(comparisonRows(comparison))}`);
    return 0;
  } catch (e) {
    io.err(e instanceof Error ? e.message : String(e));
    return 1;
  }
}
