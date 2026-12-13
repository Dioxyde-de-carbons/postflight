import { describe, expect, it } from 'vitest';
import { coastDragFactor, compare } from '../src/core/compare';
import { simulate } from './flight';

describe('compare', () => {
  it('measures the apogee shortfall and the extra drag of a draggier flight', () => {
    const sim = simulate({ cdA: 0.003, noise: 0 });
    const flight = simulate({ cdA: 0.0039, padSeconds: 3, seed: 11 });
    const c = compare(flight, sim);
    expect(c.apogeeError).toBeLessThan(-0.03);
    expect(c.dragRatio!).toBeGreaterThan(1.15);
    expect(c.dragRatio!).toBeLessThan(1.45);
    expect(c.simOffset).toBeCloseTo(1, 1);
    expect(c.timeToApogeeDelta).toBeLessThan(0);
  });

  it('finds no difference between a flight and itself', () => {
    const f = simulate();
    const c = compare(f, f);
    expect(c.apogeeError).toBe(0);
    expect(c.maxVelocityError).toBe(0);
    expect(c.dragRatio).toBe(1);
  });
});

describe('coastDragFactor', () => {
  it('inverts the coast height formula', () => {
    const k = 0.0004;
    const v = 150;
    const h = Math.log1p((k * v * v) / 9.81) / (2 * k);
    expect(coastDragFactor(v, h)! / k).toBeCloseTo(1, 6);
  });

  it('has no answer at or above the vacuum height', () => {
    expect(coastDragFactor(100, 100 ** 2 / (2 * 9.81))).toBeUndefined();
    expect(coastDragFactor(0, 10)).toBeUndefined();
  });
});
