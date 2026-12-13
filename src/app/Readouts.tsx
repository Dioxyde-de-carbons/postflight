import { comparisonRows, summaryRows, type Comparison, type LengthUnit, type ReportRow } from '../core';
import type { Flight } from './flights';

const Rows = ({ rows }: { rows: ReportRow[] }) => (
  <dl>
    {rows.map((r) => (
      <div key={r.label}>
        <dt>{r.label}</dt>
        <dd>{r.value}</dd>
      </div>
    ))}
  </dl>
);

export function Readouts({ flight, comparison, unit }: { flight: Flight; comparison?: Comparison; unit: LengthUnit }) {
  return (
    <section class="readouts" aria-labelledby="readouts-title">
      <h2 id="readouts-title">{flight.name}</h2>
      <Rows rows={summaryRows(flight.log, flight.summary, unit)} />
      {comparison && (
        <>
          <h3>Flight against the sim</h3>
          <Rows rows={comparisonRows(comparison)} />
        </>
      )}
      {flight.log.warnings.length > 0 && (
        <>
          <h3>Notes on this file</h3>
          <ul class="notes">{flight.log.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </>
      )}
    </section>
  );
}
