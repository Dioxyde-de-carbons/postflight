export type LengthUnit = 'm' | 'ft';

const FT = 0.3048;

export const toMeters = (value: number, unit: LengthUnit): number => (unit === 'ft' ? value * FT : value);
export const fromMeters = (value: number, unit: LengthUnit): number => (unit === 'ft' ? value / FT : value);

export const fahrenheitToCelsius = (f: number): number => ((f - 32) * 5) / 9;

/** Reads a length unit out of a column header such as "Altitude (ft)" or "alt_m". */
export function unitFromHeader(header: string): LengthUnit | undefined {
  const h = header.toLowerCase();
  if (/(\(|\[|_|\s)(ft|feet)(\)|\]|\/|\s|$)|\bfeet\b/.test(h)) return 'ft';
  if (/(\(|\[|_|\s)(m|meters?|metres?)(\)|\]|\/|\s|$)/.test(h)) return 'm';
  return undefined;
}
