/** Round tick values for an axis from lo to hi, about `count` of them. */
export function niceTicks(lo: number, hi: number, count = 6): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power)
    .reduce((best, s) => (Math.abs(Math.log(s / raw)) < Math.abs(Math.log(best / raw)) ? s : best));
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) ticks.push(Number(v.toPrecision(12)));
  return ticks;
}

/** The axis end: the first tick at or above `value`. */
export function niceMax(value: number, count = 6): number {
  const ticks = niceTicks(0, value, count);
  const last = ticks[ticks.length - 1];
  return last >= value ? last : last + (ticks[1] - ticks[0]);
}

export const linear = (d0: number, d1: number, r0: number, r1: number) => (v: number) =>
  r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);

/** Index of the sample whose time is closest to `t`; `time` must be sorted. */
export function nearestIndex(time: number[], t: number): number {
  let lo = 0;
  let hi = time.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (time[mid] < t) lo = mid;
    else hi = mid;
  }
  return Math.abs(time[hi] - t) < Math.abs(time[lo] - t) ? hi : lo;
}

/**
 * Keeps the lowest and highest point in each of `buckets` slices of the series,
 * so a long log draws with few points and keeps its spikes.
 */
export function decimate(x: number[], y: number[], buckets: number): number[] {
  if (x.length <= buckets * 2) return x.map((_, i) => i);
  const size = x.length / buckets;
  const keep: number[] = [];
  for (let b = 0; b < buckets; b++) {
    const start = Math.floor(b * size);
    const end = Math.min(x.length, Math.floor((b + 1) * size));
    let min = start;
    let max = start;
    for (let i = start; i < end; i++) {
      if (y[i] < y[min]) min = i;
      if (y[i] > y[max]) max = i;
    }
    keep.push(Math.min(min, max));
    if (max !== min) keep.push(Math.max(min, max));
  }
  return keep;
}
