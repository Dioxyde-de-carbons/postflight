import type { FlightSummary, Series } from './types';

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Median filter: removes the one-sample spikes that ejection charges put in baro data. */
export function medianFilter(values: number[], window: number): number[] {
  const half = window >> 1;
  return values.map((_, i) => median(values.slice(Math.max(0, i - half), i + half + 1)));
}

export function movingAverage(values: number[], window: number): number[] {
  const half = window >> 1;
  const prefix = [0];
  for (const v of values) prefix.push(prefix[prefix.length - 1] + v);
  return values.map((_, i) => {
    const lo = Math.max(0, i - half);
    const hi = Math.min(values.length, i + half + 1);
    return (prefix[hi] - prefix[lo]) / (hi - lo);
  });
}

export function derivative(time: number[], values: number[]): number[] {
  const n = values.length;
  return values.map((_, i) => {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    return time[b] === time[a] ? 0 : (values[b] - values[a]) / (time[b] - time[a]);
  });
}

const oddWindow = (seconds: number, rate: number) => Math.max(1, Math.round(seconds * rate)) | 1;

/** Altitude with spikes removed and noise smoothed, and the vertical velocity derived from it. */
export function smooth(series: Series, rate: number): { altitude: number[]; velocity: number[] } {
  const altitude = movingAverage(medianFilter(series.altitude, Math.max(3, oddWindow(0.1, rate))), oddWindow(0.2, rate));
  const derived = movingAverage(derivative(series.time, altitude), oddWindow(0.3, rate));
  return { altitude, velocity: series.velocity ?? derived };
}

interface LineFit {
  slope: number;
  sse: number;
}

/** Least-squares line fits over index ranges in O(1) each, from prefix sums. */
function lineFitter(t: number[], y: number[]) {
  const n = t.length;
  const sums = { t: [0], y: [0], tt: [0], yy: [0], ty: [0] };
  for (let i = 0; i < n; i++) {
    sums.t.push(sums.t[i] + t[i]);
    sums.y.push(sums.y[i] + y[i]);
    sums.tt.push(sums.tt[i] + t[i] * t[i]);
    sums.yy.push(sums.yy[i] + y[i] * y[i]);
    sums.ty.push(sums.ty[i] + t[i] * y[i]);
  }
  return (from: number, to: number): LineFit => {
    const k = to - from;
    const st = sums.t[to] - sums.t[from];
    const sy = sums.y[to] - sums.y[from];
    const stt = sums.tt[to] - sums.tt[from] - (st * st) / k;
    const syy = sums.yy[to] - sums.yy[from] - (sy * sy) / k;
    const sty = sums.ty[to] - sums.ty[from] - (st * sy) / k;
    if (stt <= 0) return { slope: 0, sse: Math.max(0, syy) };
    const slope = sty / stt;
    return { slope, sse: Math.max(0, syy - slope * sty) };
  };
}

/**
 * Splits the descent into drogue and main by fitting two straight lines to
 * altitude over time and choosing the split with the smallest error.
 */
export function splitDescent(
  time: number[],
  altitude: number[],
  from: number,
  to: number,
  minSeconds = 1,
): { main?: number; drogueRate: number; mainRate?: number } {
  const fit = lineFitter(time, altitude);
  const whole = fit(from, to);
  let best = { sse: whole.sse, split: -1, first: whole, second: whole };
  for (let k = from + 2; k < to - 2; k++) {
    if (time[k] - time[from] < minSeconds || time[to - 1] - time[k] < minSeconds) continue;
    const first = fit(from, k);
    const second = fit(k, to);
    if (first.sse + second.sse < best.sse) best = { sse: first.sse + second.sse, split: k, first, second };
  }
  const drogueRate = -best.first.slope;
  const mainRate = -best.second.slope;
  const distinct = best.split > 0 && drogueRate > 0 && mainRate > 0 && drogueRate > mainRate * 1.25;
  if (!distinct || best.sse > whole.sse * 0.5) return { drogueRate: -whole.slope };
  return { main: time[best.split], drogueRate, mainRate };
}

export function sampleRate(time: number[]): number {
  const steps = time.slice(1).map((t, i) => t - time[i]).filter((d) => d > 0);
  return steps.length ? 1 / median(steps) : 0;
}

export function analyze(series: Series): FlightSummary {
  const { time } = series;
  if (time.length < 10) throw new Error('This log has fewer than 10 samples, which is too short to analyze.');
  const rate = sampleRate(time);
  const { altitude, velocity } = smooth(series, rate);

  const padSamples = altitude.slice(0, Math.max(3, Math.round(rate)));
  const ground = median(padSamples);
  const peak = Math.max(...altitude);
  const climb = ground + Math.max(10, 0.05 * (peak - ground));
  const above = altitude.findIndex((a) => a > climb);
  if (above < 0) throw new Error('The rocket never climbs more than 10 m in this log.');
  let lift = above;
  while (lift > 0 && altitude[lift - 1] > ground + 1) lift--;

  let apogee = lift;
  for (let i = lift; i < altitude.length; i++) if (altitude[i] > altitude[apogee]) apogee = i;

  let maxV = lift;
  for (let i = lift; i <= apogee; i++) if (velocity[i] > velocity[maxV]) maxV = i;

  const tailStart = Math.max(apogee, time.findIndex((t) => t >= time[time.length - 1] - 2));
  const end = median(altitude.slice(tailStart));
  const landed = end - ground < 15;
  const landIndex = landed ? altitude.findIndex((a, i) => i > apogee && a <= end + 1) : -1;
  const descentFrom = time.findIndex((t) => t >= time[apogee] + 1);
  const descentTo = landIndex > 0 ? landIndex : altitude.length;

  const descent =
    descentFrom > 0 && descentTo - descentFrom > 10 ? splitDescent(time, altitude, descentFrom, descentTo) : undefined;

  const accel = series.accel;
  const liftoff = time[lift];
  return {
    events: {
      liftoff,
      burnout: time[maxV],
      apogee: time[apogee],
      main: descent?.main,
      landing: landIndex > 0 ? time[landIndex] : undefined,
    },
    apogeeAltitude: altitude[apogee] - ground,
    maxVelocity: velocity[maxV],
    maxVelocityTime: time[maxV],
    burnoutAltitude: altitude[maxV] - ground,
    maxAccel: accel ? Math.max(...accel.slice(lift, apogee + 1)) : undefined,
    drogueDescentRate: descent?.drogueRate,
    mainDescentRate: descent?.mainRate,
    timeToApogee: time[apogee] - liftoff,
    flightTime: landIndex > 0 ? time[landIndex] - liftoff : undefined,
    sampleRate: rate,
  };
}
