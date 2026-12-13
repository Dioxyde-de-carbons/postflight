import { describe, expect, it } from 'vitest';
import { run } from '../cli/run';
import { simulate, toPf2 } from './flight';

function call(args: string[], files: Record<string, string> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const code = run(args, {
    read: (p) => {
      if (!(p in files)) throw new Error(`No such file: ${p}`);
      return files[p];
    },
    out: (t) => out.push(t),
    err: (t) => err.push(t),
  });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

const flight = simulate();
const sim = simulate({ cdA: 0.003, noise: 0 });
const simCsv = ['# Event APOGEE occurred at t=1 seconds', '# Time (s),Altitude (m)',
  ...sim.time.map((t, i) => `${t},${sim.altitude[i]}`)].join('\n');
const files = { 'f.pf2': toPf2(flight), 'sim.csv': simCsv };

describe('cli', () => {
  it('prints the summary in feet by default', () => {
    const r = call(['f.pf2'], files);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/Apogee\s+\d+ ft at \d+\.\d\d s/);
    expect(r.out).toMatch(/Logged: Drogue/);
    expect(r.err).toBe('');
  });

  it('passes on parser warnings', () => {
    const short = toPf2(flight).replace(/NumSamps: \d+/, 'NumSamps: 5');
    expect(call(['s.pf2'], { 's.pf2': short }).err).toMatch(/^Note: The header lists 5 samples/);
  });

  it('prints meters and the sim comparison', () => {
    const r = call(['f.pf2', '--units', 'm', '--sim', 'sim.csv'], files);
    expect(r.out).toMatch(/ m at /);
    expect(r.out).toMatch(/Flight against the sim\nApogee +-\d/);
    expect(r.out).toMatch(/Drag in the coast +[-+]\d/);
  });

  it('prints JSON', () => {
    const r = call(['--json', 'f.pf2'], files);
    expect(JSON.parse(r.out).summary.apogeeAltitude).toBeGreaterThan(100);
  });

  it('shows help and rejects bad input', () => {
    expect(call([]).code).toBe(2);
    expect(call(['--help']).code).toBe(0);
    expect(call(['f.pf2', '--units', 'yd'], files).code).toBe(2);
    expect(call(['--sim', 'sim.csv'], files).code).toBe(2);
    const missing = call(['nope.pf2'], files);
    expect(missing.code).toBe(1);
    expect(missing.err).toMatch(/No such file/);
  });
});
