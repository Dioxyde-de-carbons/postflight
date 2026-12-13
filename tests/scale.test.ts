import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { decimate, linear, nearestIndex, niceMax, niceTicks } from '../src/app/scale';

describe('axis ticks', () => {
  it('uses round steps', () => {
    expect(niceTicks(0, 3237, 6)).toEqual([0, 500, 1000, 1500, 2000, 2500, 3000]);
    expect(niceTicks(0, 70, 8)).toEqual([0, 10, 20, 30, 40, 50, 60, 70]);
    expect(niceTicks(-30, 30, 4)).toEqual([-20, 0, 20]);
  });

  it('gives one tick for an empty range', () => {
    expect(niceTicks(5, 5)).toEqual([5]);
  });

  it('ends the axis at or above the data', () => {
    expect(niceMax(3237)).toBe(3500);
    expect(niceMax(3000)).toBe(3000);
    fc.assert(fc.property(fc.double({ min: 0.01, max: 1e6, noNaN: true }), (v) => niceMax(v) >= v));
  });
});

describe('scales and lookup', () => {
  it('maps a domain onto a range', () => {
    const x = linear(0, 10, 100, 200);
    expect(x(5)).toBe(150);
    expect(linear(0, 10, 200, 100)(10)).toBe(100);
  });

  it('finds the nearest sample', () => {
    const time = [0, 0.05, 0.1, 0.15, 0.2];
    expect(nearestIndex(time, 0.11)).toBe(2);
    expect(nearestIndex(time, -5)).toBe(0);
    expect(nearestIndex(time, 99)).toBe(4);
  });
});

describe('decimate', () => {
  it('keeps short series whole', () => {
    expect(decimate([0, 1, 2], [5, 6, 7], 10)).toEqual([0, 1, 2]);
  });

  it('keeps each bucket extreme, so a spike survives', () => {
    const x = Array.from({ length: 10_000 }, (_, i) => i);
    const y = x.map((i) => (i === 4321 ? 500 : Math.sin(i / 100)));
    const keep = decimate(x, y, 200);
    expect(keep.length).toBeLessThanOrEqual(400);
    expect(keep).toContain(4321);
    expect([...keep].sort((a, b) => a - b)).toEqual(keep);
  });
});
