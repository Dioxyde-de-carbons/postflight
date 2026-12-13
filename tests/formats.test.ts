import { describe, expect, it } from 'vitest';
import { detectFormat, parseLog } from '../src/core/detect';
import { guessColumns, parseCsv, readTable } from '../src/core/formats/csv';
import { parseNmea } from '../src/core/formats/nmea';
import { unitFromHeader } from '../src/core/units';
import { simulate, toPf2 } from './flight';

const openRocket = [
  '# Simulation 1 (Up to 16 data points)',
  '# Event IGNITION occurred at t=0 seconds',
  '# Time (s),Altitude (m),Vertical velocity (m/s),Vertical acceleration (m/s²),Total velocity (m/s)',
  '0,0,0,0,0',
  '# Event LIFTOFF occurred at t=0.05 seconds',
  '0.1,0.4,8,80,8',
  '0.2,1.6,16,80,16',
  '# Event APOGEE occurred at t=12.31 seconds',
  '12.31,812.5,0,-9.8,4',
].join('\n');

describe('format detection', () => {
  it('recognizes each format', () => {
    expect(detectFormat(toPf2(simulate()))).toBe('perfectflite-pf2');
    expect(detectFormat(openRocket)).toBe('openrocket-csv');
    expect(detectFormat('$GPGGA,,,,,,0,00,,,M,0.0,M,,0000*48\n$GPRMC,,V,,,,,,,,,,N*53')).toBe('nmea');
    expect(detectFormat('time,alt\n0,1\n')).toBe('csv');
  });
});

describe('OpenRocket CSV export', () => {
  const log = parseLog(openRocket);

  it('takes the header from the comment line and keeps altitude as given', () => {
    expect(log.format).toBe('openrocket-csv');
    expect(log.time).toEqual([0, 0.1, 0.2, 12.31]);
    expect(log.altitude[3]).toBe(812.5);
    expect(log.velocity).toEqual([0, 8, 16, 0]);
    expect(log.accel![1]).toBe(80);
    expect(Object.keys(log.extra)).toEqual(['Total velocity (m/s)']);
  });

  it('reads the events OpenRocket wrote', () => {
    expect(log.reportedEvents.map((e) => e.name)).toEqual(['ignition', 'liftoff', 'apogee']);
    expect(log.reportedEvents[2].time).toBe(12.31);
  });
});

describe('generic CSV', () => {
  it('reads feet from the header and zeroes the pad altitude', () => {
    const log = parseCsv('Time (s),Altitude (ft),Velocity (ft/s)\n0,100,0\n0.5,200,10\n');
    expect(log.altitude[1]).toBeCloseTo(30.48, 6);
    expect(log.velocity![1]).toBeCloseTo(3.048, 6);
    expect(log.warnings).toEqual([]);
  });

  it('handles semicolons, quotes, milliseconds and unnamed units', () => {
    const log = parseCsv('"ms";"alt"\n0;5\n50;6\n100;7\n');
    expect(log.time).toEqual([0, 0.05, 0.1]);
    expect(log.altitude).toEqual([0, 1, 2]);
    expect(log.warnings[0]).toMatch(/meters were assumed/);
  });

  it('guesses milliseconds from the size of the time values', () => {
    const rows = Array.from({ length: 20 }, (_, i) => `${i * 500},${i}`).join('\n');
    expect(parseCsv(`clock,height_m\n${rows}`, { columns: { time: 0 } }).time[1]).toBe(0.5);
  });

  it('uses columns and units the user picked', () => {
    const log = parseCsv('a,b,c\n0,9,10\n1,9,20\n', { columns: { time: 0, altitude: 2 }, lengthUnit: 'ft' });
    expect(log.altitude[1]).toBeCloseTo(3.048, 6);
    expect(log.extra).toEqual({ b: [9, 9] });
  });

  it('skips GPS altitude, sea-level columns and side-axis acceleration', () => {
    expect(guessColumns(['Time', 'GPS Altitude', 'Baro Altitude (m)', 'Accel_X', 'Accel (g)'])).toEqual({
      time: 0,
      altitude: 2,
      accel: 4,
    });
  });

  it('explains what is missing', () => {
    expect(() => parseCsv('foo,bar\n1,2\n')).toThrow(/time column/);
    expect(() => parseCsv('time,bar\n1,2\n')).toThrow(/altitude column/);
    expect(() => readTable('just words\nmore words')).toThrow(/No rows of numbers/);
  });

  it('reads units from many header styles', () => {
    expect(unitFromHeader('Altitude (ft)')).toBe('ft');
    expect(unitFromHeader('alt_ft')).toBe('ft');
    expect(unitFromHeader('Height [m]')).toBe('m');
    expect(unitFromHeader('Velocity (m/s)')).toBe('m');
    expect(unitFromHeader('Altitude feet')).toBe('ft');
    expect(unitFromHeader('Altitude')).toBeUndefined();
  });
});

describe('NMEA GPS', () => {
  const gga = (time: string, alt: number) => {
    const body = `GPGGA,${time},3430.123,N,11657.456,W,1,07,1.0,${alt},M,-30.0,M,,`;
    let sum = 0;
    for (const ch of body) sum ^= ch.charCodeAt(0);
    return `$${body}*${sum.toString(16).toUpperCase().padStart(2, '0')}`;
  };

  it('reads fixes, skips no-fix and bad sentences, and handles midnight', () => {
    const text = [
      'garbage line',
      '$GPGGA,,,,,,0,00,,,M,0.0,M,,0000*48',
      gga('235959.00', 815),
      gga('000000.00', 820),
      gga('000001.00', 900).replace(/\*..$/, '*00'),
      '$GPRMC,,V,,,,,,,,,,N*53',
    ].join('\n');
    const log = parseNmea(text);
    expect(log.time).toEqual([0, 1]);
    expect(log.altitude).toEqual([0, 5]);
    expect(log.extra.Latitude[0]).toBeCloseTo(34.50205, 5);
    expect(log.extra.Longitude[0]).toBeCloseTo(-116.9576, 4);
    expect(log.warnings[0]).toMatch(/1 GPS sentences/);
  });

  it('says so when there is no fix at all', () => {
    expect(() => parseNmea('$GPGGA,,,,,,0,00,,,M,0.0,M,,0000*48')).toThrow(/No GPS fixes/);
  });
});
