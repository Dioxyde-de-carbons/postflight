import { parseCsv, parseOpenRocketCsv, type CsvOptions } from './formats/csv';
import { parseNmea } from './formats/nmea';
import { parsePerfectFlite } from './formats/perfectflite';
import type { FlightLog, FormatId } from './types';

export function detectFormat(text: string): FormatId {
  const head = text.slice(0, 4000);
  if (/^PerfectFlite/m.test(head) || (/^NumSamps:/m.test(head) && /^Data:/m.test(head))) return 'perfectflite-pf2';
  if (/^#.*OpenRocket/im.test(head) || /^#\s*Event\s+\w+\s+occurred at t=/m.test(head)) return 'openrocket-csv';
  const lines = head.split(/\r?\n/).filter((l) => l.trim());
  if (lines.filter((l) => /\$G[NPLA][A-Z]{3},/.test(l)).length > lines.length / 2) return 'nmea';
  return 'csv';
}

export function parseLog(text: string, options: CsvOptions = {}): FlightLog {
  switch (detectFormat(text)) {
    case 'perfectflite-pf2':
      return parsePerfectFlite(text);
    case 'openrocket-csv':
      return parseOpenRocketCsv(text);
    case 'nmea':
      return parseNmea(text);
    case 'csv':
      return parseCsv(text, options);
  }
}
