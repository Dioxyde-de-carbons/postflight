import { analyze } from './analysis';
import type { FlightSummary, Series } from './types';

const G = 9.81;

/**
 * Drag factor k in dv/dt = -g - k·v·|v| that makes a vertical coast from
 * burnout reach the measured apogee: Δh = ln(1 + k·v²/g) / (2k).
 * Air density is held constant, so the flight and the sim should be
 * compared through this number, not read as an absolute Cd.
 */
export function coastDragFactor(burnoutVelocity: number, coastHeight: number): number | undefined {
  const vacuum = (burnoutVelocity * burnoutVelocity) / (2 * G);
  if (burnoutVelocity <= 0 || coastHeight <= 0 || coastHeight >= vacuum) return undefined;
  const height = (k: number) => Math.log1p((k * burnoutVelocity * burnoutVelocity) / G) / (2 * k);
  let lo = 1e-9;
  let hi = 1;
  while (height(hi) > coastHeight) hi *= 2;
  for (let i = 0; i < 100; i++) {
    const mid = Math.sqrt(lo * hi);
    if (height(mid) > coastHeight) lo = mid;
    else hi = mid;
  }
  return Math.sqrt(lo * hi);
}

export interface Comparison {
  flight: FlightSummary;
  sim: FlightSummary;
  /** Flight minus sim, as a fraction of the sim value. */
  apogeeError: number;
  maxVelocityError: number;
  timeToApogeeDelta: number;
  /** How much more drag the flight had than the sim during the coast; 1.2 means 20% more. */
  dragRatio?: number;
  /** Seconds to add to sim times so both liftoffs line up. */
  simOffset: number;
}

export function compare(flight: Series, sim: Series): Comparison {
  const f = analyze(flight);
  const s = analyze(sim);
  const k = (x: FlightSummary) => coastDragFactor(x.maxVelocity, x.apogeeAltitude - x.burnoutAltitude);
  const kf = k(f);
  const ks = k(s);
  return {
    flight: f,
    sim: s,
    apogeeError: (f.apogeeAltitude - s.apogeeAltitude) / s.apogeeAltitude,
    maxVelocityError: (f.maxVelocity - s.maxVelocity) / s.maxVelocity,
    timeToApogeeDelta: f.timeToApogee - s.timeToApogee,
    dragRatio: kf && ks ? kf / ks : undefined,
    simOffset: f.events.liftoff - s.events.liftoff,
  };
}
