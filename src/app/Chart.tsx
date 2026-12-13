import { useEffect, useRef, useState } from 'preact/hooks';
import { fromMeters, type LengthUnit } from '../core';
import type { Flight } from './flights';
import { decimate, linear, nearestIndex, niceMax, niceTicks } from './scale';

export type Quantity = 'altitude' | 'velocity';

interface Props {
  flights: Flight[];
  primary: Flight;
  quantity: Quantity;
  unit: LengthUnit;
}

const MARGIN = { top: 48, right: 16, bottom: 36, left: 72 };
const EVENT_NAMES = { liftoff: 'Liftoff', burnout: 'Burnout', apogee: 'Apogee', main: 'Main', landing: 'Landing' } as const;

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function eventMarks(primary: Flight) {
  const { events } = primary.summary;
  return (Object.keys(EVENT_NAMES) as (keyof typeof EVENT_NAMES)[])
    .filter((k) => events[k] !== undefined)
    .map((k) => ({ key: k, label: EVENT_NAMES[k], t: (events[k] as number) - events.liftoff }));
}

export function Chart({ flights, primary, quantity, unit }: Props) {
  const [box, width] = useWidth();
  const [cursor, setCursor] = useState<number | null>(null);
  const height = Math.max(280, Math.min(520, Math.round(width * 0.52)));
  const plotW = width - MARGIN.left - MARGIN.right;
  const plotH = height - MARGIN.top - MARGIN.bottom;

  const shown = flights.filter((f) => !f.hidden);
  const values = (f: Flight) => f.plot[quantity].map((v) => fromMeters(v, unit));
  const endTime = Math.max(...shown.map((f) => f.summary.events.landing !== undefined
    ? f.summary.events.landing - f.summary.events.liftoff + 3
    : f.plot.time[f.plot.time.length - 1]));
  const t0 = -1;
  const t1 = niceMax(endTime, 8);
  const all = shown.flatMap(values);
  const yCount = Math.max(3, Math.floor(plotH / 56));
  const y1 = niceMax(Math.max(...all) * 1.04, yCount);
  const yStep = niceTicks(0, y1, yCount)[1];
  const y0 = Math.min(0, Math.floor(Math.min(...all) / yStep) * yStep);

  const x = linear(t0, t1, MARGIN.left, MARGIN.left + plotW);
  const y = linear(y0, y1, MARGIN.top + plotH, MARGIN.top);
  const xTicks = niceTicks(0, t1, Math.max(3, Math.floor(plotW / 90)));
  const yTicks = niceTicks(y0, y1, Math.round(yCount * (y1 - y0) / y1));

  const path = (f: Flight) => {
    const ys = values(f);
    const inRange = f.plot.time.findLastIndex((t) => t <= t1) + 1;
    const keep = decimate(f.plot.time.slice(0, inRange), ys.slice(0, inRange), Math.max(50, plotW));
    return keep.filter((i) => f.plot.time[i] >= t0)
      .map((i, n) => `${n ? 'L' : 'M'}${x(f.plot.time[i]).toFixed(1)},${y(ys[i]).toFixed(1)}`).join('');
  };

  const marks = eventMarks(primary);
  let lastX = -Infinity;
  let row = 0;
  const placed = marks.map((m) => {
    const px = x(m.t);
    row = px - lastX < 72 ? 1 - row : 0;
    lastX = px;
    return { ...m, px, row };
  });

  const toTime = (clientX: number, el: Element) => {
    const rect = el.getBoundingClientRect();
    const t = t0 + ((clientX - rect.left - MARGIN.left) / plotW) * (t1 - t0);
    return Math.min(t1, Math.max(t0, t));
  };
  const onKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 5 : 0.5;
    const now = cursor ?? 0;
    const next = { ArrowRight: now + step, ArrowLeft: now - step, Home: 0, End: endTime }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setCursor(Math.min(t1, Math.max(t0, next)));
  };

  const unitLabel = quantity === 'altitude' ? unit : `${unit}/s`;
  const readout = cursor === null ? null : shown.map((f) => {
    const i = nearestIndex(f.plot.time, cursor);
    return { f, value: values(f)[i], inside: cursor >= f.plot.time[0] && cursor <= f.plot.time[f.plot.time.length - 1] };
  });

  return (
    <figure class="chart" ref={box}>
      <figcaption class="readout" aria-live="polite">
        {readout
          ? <>
              <span class="readout-time">{cursor!.toFixed(2)} s</span>
              {readout.filter((r) => r.inside).map((r) => (
                <span key={r.f.id} class="readout-item">
                  <i style={{ background: r.f.color }} />{r.f.name} <b>{r.value.toFixed(quantity === 'altitude' ? 0 : 1)} {unitLabel}</b>
                </span>
              ))}
            </>
          : <span class="readout-hint">Point at the chart, or focus it and use the arrow keys, to read values.</span>}
      </figcaption>
      <svg
        width={width}
        height={height}
        tabindex={0}
        role="img"
        aria-label={`${quantity === 'altitude' ? 'Altitude' : 'Vertical velocity'} against time from liftoff for ${shown.map((f) => f.name).join(' and ')}`}
        onPointerMove={(e) => setCursor(toTime(e.clientX, e.currentTarget))}
        onPointerLeave={() => setCursor(null)}
        onKeyDown={onKey}
        onBlur={() => setCursor(null)}
      >
        {yTicks.map((v, i) => (
          <g key={`y${v}`}>
            <line class={v === 0 ? 'grid zero' : 'grid'} x1={MARGIN.left} x2={MARGIN.left + plotW} y1={y(v)} y2={y(v)} />
            <text class="tick" x={MARGIN.left - 8} y={y(v)} dy="0.32em" text-anchor="end">
              {v.toLocaleString('en-US')}{i === yTicks.length - 1 ? ` ${unitLabel}` : ''}
            </text>
          </g>
        ))}
        {xTicks.map((v) => (
          <text key={`x${v}`} class="tick" x={x(v)} y={MARGIN.top + plotH + 22} text-anchor="middle">{v} s</text>
        ))}
        {placed.map((m) => (
          <g key={m.key} class="event">
            <line x1={m.px} x2={m.px} y1={MARGIN.top - 8 + m.row * 16} y2={MARGIN.top + plotH} />
            <text x={m.px} y={MARGIN.top - 28 + m.row * 16} text-anchor="middle">{m.label}</text>
          </g>
        ))}
        {shown.map((f) => (
          <path key={`${f.id}-${quantity}-${unit}`} class={f.isSim ? 'trace sim' : 'trace'} d={path(f)} stroke={f.color} pathLength={f.isSim ? undefined : 1} />
        ))}
        {cursor !== null && (
          <g class="cursor">
            <line x1={x(cursor)} x2={x(cursor)} y1={MARGIN.top} y2={MARGIN.top + plotH} />
            {readout!.filter((r) => r.inside).map((r) => (
              <circle key={r.f.id} cx={x(cursor)} cy={y(r.value)} r={4} fill={r.f.color} />
            ))}
          </g>
        )}
      </svg>
    </figure>
  );
}
