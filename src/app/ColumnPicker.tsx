import { useState } from 'preact/hooks';
import { guessColumns, type CsvOptions, type LengthUnit } from '../core';
import type { NeedsColumns } from './flights';

interface Props {
  pending: NeedsColumns;
  onLoad: (options: CsvOptions) => void;
  onCancel: () => void;
}

export function ColumnPicker({ pending, onLoad, onCancel }: Props) {
  const guess = guessColumns(pending.header);
  const [time, setTime] = useState(guess.time ?? 0);
  const [altitude, setAltitude] = useState(guess.altitude ?? Math.min(1, pending.header.length - 1));
  const [unit, setUnit] = useState<LengthUnit>('ft');
  const [timeUnit, setTimeUnit] = useState<'s' | 'ms'>('s');

  const select = (label: string, value: number, set: (v: number) => void) => (
    <label class="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => set(Number(e.currentTarget.value))}>
        {pending.header.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
      </select>
    </label>
  );

  return (
    <form
      class="picker"
      aria-labelledby="picker-title"
      onSubmit={(e) => {
        e.preventDefault();
        onLoad({ columns: { time, altitude }, lengthUnit: unit, timeInMs: timeUnit === 'ms' });
      }}
    >
      <h2 id="picker-title">Pick the columns in {pending.name}</h2>
      <p>Postflight could not tell which columns hold time and altitude in this file.</p>
      <div class="picker-fields">
        {select('Time', time, setTime)}
        <label class="field">
          <span>Time is in</span>
          <select value={timeUnit} onChange={(e) => setTimeUnit(e.currentTarget.value as 's' | 'ms')}>
            <option value="s">seconds</option>
            <option value="ms">milliseconds</option>
          </select>
        </label>
        {select('Altitude', altitude, setAltitude)}
        <label class="field">
          <span>Altitude is in</span>
          <select value={unit} onChange={(e) => setUnit(e.currentTarget.value as LengthUnit)}>
            <option value="ft">feet</option>
            <option value="m">meters</option>
          </select>
        </label>
      </div>
      <div class="actions">
        <button type="submit" class="primary">Load flight</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
