import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePerfectFlite } from '../src/core/formats/perfectflite';

// The first rows of a real StratoLogger CF log (Harvey Mudd AdvRoc, G69 rocket, 2018-10-22).
const real = readFileSync(new URL('./fixtures/stratologger-head.pf2', import.meta.url), 'utf8');

describe('PerfectFlite .pf2', () => {
  const log = parsePerfectFlite(real);

  it('reads the header fields and device', () => {
    expect(log.device).toBe('PerfectFlite SLCF');
    expect(log.meta['Serial Number']).toBe('2154');
    expect(log.meta['Main Setting']).toBe("700' AGL");
  });

  it('reads the deployment times the altimeter recorded', () => {
    expect(log.reportedEvents).toEqual([
      { name: 'Drogue', time: 13.6 },
      { name: 'Main', time: 113.4 },
    ]);
  });

  it('converts feet to meters and Fahrenheit to Celsius', () => {
    expect(log.time.slice(0, 3)).toEqual([0, 0.05, 0.1]);
    expect(log.altitude[1]).toBeCloseTo(0.6096, 6);
    expect(log.velocity![3]).toBeCloseTo(-1.2192, 6);
    expect(log.extra['Temperature (C)'][0]).toBeCloseTo(24.672, 2);
    expect(log.extra['Voltage'][0]).toBe(8.2);
  });

  it('warns when the file is shorter than the header says', () => {
    expect(log.warnings[0]).toMatch(/2984 samples but the file holds 8/);
  });

  it('rejects a file with no data line', () => {
    expect(() => parsePerfectFlite('PerfectFlite SLCF\nApogee: 3\n')).toThrow(/not a PerfectFlite file/);
  });

  it('reads meters when the header gives apogee in meters', () => {
    const metric = real.replace("Apogee: 3156' AGL", 'Apogee: 962 m AGL');
    expect(parsePerfectFlite(metric).altitude[1]).toBe(2);
  });
});
