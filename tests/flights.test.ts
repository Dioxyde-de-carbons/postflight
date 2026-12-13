import { describe, expect, it } from 'vitest';
import { COLORS, SIM_COLOR, loadFlight, nextColor, primaryFlight, simComparison, type Flight } from '../src/app/flights';
import { simulate, toOpenRocketCsv, toPf2 } from './flight';

const flight = (name = 'a.pf2') => {
  const r = loadFlight(name, toPf2(simulate()));
  if (!('flight' in r)) throw new Error('expected a flight');
  return r.flight;
};
const sim = () => {
  const r = loadFlight('sim.csv', toOpenRocketCsv(simulate({ noise: 0, cdA: 0.003 })));
  if (!('flight' in r)) throw new Error('expected a flight');
  return r.flight;
};

describe('loading files', () => {
  it('aligns the plot on liftoff', () => {
    const f = flight();
    const liftoffIndex = f.log.time.indexOf(f.summary.events.liftoff);
    expect(f.plot.time[liftoffIndex]).toBe(0);
    expect(f.plot.velocity).toHaveLength(f.plot.time.length);
    expect(f.isSim).toBe(false);
  });

  it('marks OpenRocket exports as sims', () => {
    expect(sim().isSim).toBe(true);
  });

  it('asks for columns when it cannot guess them', () => {
    const text = 'a,b,c\n' + Array.from({ length: 50 }, (_, i) => `${i},${i * 2},1`).join('\n');
    const r = loadFlight('mystery.csv', text);
    expect(r).toMatchObject({ needsColumns: { name: 'mystery.csv', header: ['a', 'b', 'c'] } });
  });

  it('names columns that have no header', () => {
    const text = Array.from({ length: 50 }, (_, i) => `${i},${i * 2}`).join('\n');
    const r = loadFlight('bare.csv', text);
    expect(r).toMatchObject({ needsColumns: { header: ['Column 1', 'Column 2'] } });
  });

  it('loads once the columns are picked', () => {
    const s = simulate();
    const text = 'a,b\n' + s.time.map((t, i) => `${t},${s.altitude[i]}`).join('\n');
    const r = loadFlight('picked.csv', text, { columns: { time: 0, altitude: 1 }, lengthUnit: 'm' });
    expect('flight' in r && r.flight.summary.apogeeAltitude).toBeCloseTo(s.truth.apogee, -1);
  });

  it('reports other errors with the file name', () => {
    expect(loadFlight('empty.txt', 'hello')).toEqual({ error: 'empty.txt: No rows of numbers found.' });
  });
});

describe('several files', () => {
  it('gives each flight its own color and sims the sim color', () => {
    const a = { ...flight(), color: nextColor([], false) };
    expect(a.color).toBe(COLORS[0]);
    expect(nextColor([a], false)).toBe(COLORS[1]);
    expect(nextColor([a], true)).toBe(SIM_COLOR);
    const full = COLORS.map((c) => ({ ...a, color: c }));
    expect(COLORS).toContain(nextColor(full, false));
  });

  it('describes the first visible logged flight and compares it with the sim', () => {
    const s = sim();
    const a = flight('a.pf2');
    const b = flight('b.pf2');
    const list: Flight[] = [s, a, b];
    expect(primaryFlight(list)?.name).toBe('a.pf2');
    expect(primaryFlight([s, { ...a, hidden: true }, b])?.name).toBe('b.pf2');
    expect(primaryFlight([s])?.name).toBe('sim.csv');
    expect(simComparison(list)?.apogeeError).toBeLessThan(0);
    expect(simComparison([a, b])).toBeUndefined();
    expect(simComparison([a, { ...s, hidden: true }])).toBeUndefined();
  });
});
