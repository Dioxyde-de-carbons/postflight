import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { analyze, median, medianFilter, splitDescent } from '../src/core/analysis';
import { parsePerfectFlite } from '../src/core/formats/perfectflite';
import { simulate, toPf2 } from './flight';

describe('analyze', () => {
  const flight = simulate();
  const { truth } = flight;
  const s = analyze({ time: flight.time, altitude: flight.altitude });

  it('finds apogee within 1% and 0.2 s', () => {
    expect(s.apogeeAltitude).toBeGreaterThan(truth.apogee * 0.99);
    expect(s.apogeeAltitude).toBeLessThan(truth.apogee * 1.01);
    expect(Math.abs(s.events.apogee - truth.apogeeTime)).toBeLessThan(0.2);
  });

  it('finds liftoff, burnout and max velocity', () => {
    expect(s.events.liftoff).toBeGreaterThan(1.8);
    expect(s.events.liftoff).toBeLessThan(2.3);
    expect(Math.abs(s.events.burnout! - truth.burnout)).toBeLessThan(0.25);
    expect(s.maxVelocity / truth.maxVelocity).toBeGreaterThan(0.95);
    expect(s.maxVelocity / truth.maxVelocity).toBeLessThan(1.03);
  });

  it('splits the descent into drogue and main', () => {
    expect(Math.abs(s.events.main! - truth.mainTime)).toBeLessThan(0.5);
    expect(s.drogueDescentRate).toBeCloseTo(25, 0);
    expect(s.mainDescentRate).toBeCloseTo(6, 0);
  });

  it('finds the landing and flight time', () => {
    expect(Math.abs(s.events.landing! - truth.landing)).toBeLessThan(1);
    expect(s.flightTime).toBeCloseTo(truth.landing - s.events.liftoff, 0);
    expect(s.sampleRate).toBeCloseTo(20, 5);
  });

  it('gives the same answers from a StratoLogger file of the same flight', () => {
    const fromFile = analyze(parsePerfectFlite(toPf2(flight)));
    expect(fromFile.apogeeAltitude).toBeCloseTo(s.apogeeAltitude, -1);
    expect(fromFile.events.main).toBeCloseTo(s.events.main!, 0);
  });

  it('reports one descent rate for a single-parachute flight', () => {
    const single = simulate({ mainRate: 25 });
    const r = analyze({ time: single.time, altitude: single.altitude });
    expect(r.events.main).toBeUndefined();
    expect(r.mainDescentRate).toBeUndefined();
    expect(r.drogueDescentRate).toBeCloseTo(25, 0);
  });

  it('leaves landing open when the log stops in the air', () => {
    const n = flight.time.findIndex((t) => t > truth.apogeeTime + 5);
    const r = analyze({ time: flight.time.slice(0, n), altitude: flight.altitude.slice(0, n) });
    expect(r.events.landing).toBeUndefined();
    expect(r.flightTime).toBeUndefined();
  });

  it('ignores a one-sample spike from an ejection charge', () => {
    const spiked = [...flight.altitude];
    const i = flight.time.findIndex((t) => t > truth.apogeeTime);
    spiked[i + 1] -= 40;
    spiked[i - 3] += 60;
    const r = analyze({ time: flight.time, altitude: spiked });
    expect(r.apogeeAltitude).toBeLessThan(truth.apogee * 1.01);
  });

  it('rejects logs that are too short or never leave the pad', () => {
    expect(() => analyze({ time: [0, 1], altitude: [0, 0] })).toThrow(/fewer than 10/);
    const flat = Array.from({ length: 50 }, (_, i) => i * 0.1);
    expect(() => analyze({ time: flat, altitude: flat.map(() => 0) })).toThrow(/never climbs/);
  });

  it('holds across motors, sample rates and noise', () => {
    fc.assert(
      fc.property(
        fc.record({
          rate: fc.constantFrom(10, 20, 50, 100),
          thrust: fc.integer({ min: 120, max: 900 }),
          burn: fc.double({ min: 0.8, max: 3, noNaN: true }),
          noise: fc.double({ min: 0, max: 1.5, noNaN: true }),
          seed: fc.integer({ min: 1, max: 1e6 }),
        }),
        (spec) => {
          const f = simulate({ ...spec, mainAltitude: 120 });
          const r = analyze({ time: f.time, altitude: f.altitude });
          expect(Math.abs(r.apogeeAltitude - f.truth.apogee)).toBeLessThan(Math.max(3, f.truth.apogee * 0.015));
          expect(Math.abs(r.events.apogee - f.truth.apogeeTime)).toBeLessThan(0.6);
        },
      ),
      { numRuns: 40 },
    );
  });
});

describe('helpers', () => {
  it('median handles odd and even lengths', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it('medianFilter removes a single spike', () => {
    expect(medianFilter([1, 1, 50, 1, 1], 3)).toEqual([1, 1, 1, 1, 1]);
  });

  it('splitDescent returns one rate for a straight line', () => {
    const t = Array.from({ length: 100 }, (_, i) => i * 0.1);
    const r = splitDescent(t, t.map((x) => 500 - 20 * x), 0, 100);
    expect(r.main).toBeUndefined();
    expect(r.drogueRate).toBeCloseTo(20, 6);
  });
});
