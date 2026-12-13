import { useEffect, useState } from 'preact/hooks';
import type { CsvOptions, LengthUnit } from '../core';
import { Chart, type Quantity } from './Chart';
import { ColumnPicker } from './ColumnPicker';
import { loadFlight, nextColor, primaryFlight, simComparison, type Flight, type NeedsColumns } from './flights';
import { Readouts } from './Readouts';

const UNIT_KEY = 'postflight:unit';
const ACCEPT = '.pf2,.csv,.txt,.log,.nmea,.tsv';

function Choice<T extends string>({ name, legend, value, options, onChange }: {
  name: string;
  legend: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset class="choice">
      <legend>{legend}</legend>
      {options.map(([v, label]) => (
        <label key={v}>
          <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function App() {
  const [flights, setFlights] = useState<Flight[]>([]);
  const [pending, setPending] = useState<NeedsColumns[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [quantity, setQuantity] = useState<Quantity>('altitude');
  const [unit, setUnit] = useState<LengthUnit>(() => (localStorage.getItem(UNIT_KEY) === 'm' ? 'm' : 'ft'));
  const [dragging, setDragging] = useState(false);

  useEffect(() => localStorage.setItem(UNIT_KEY, unit), [unit]);

  const add = (name: string, text: string, options?: CsvOptions) => {
    const result = loadFlight(name, text, options);
    if ('flight' in result) {
      setFlights((list) => [...list, { ...result.flight, color: nextColor(list, result.flight.isSim) }]);
    } else if ('needsColumns' in result) {
      setPending((list) => [...list, result.needsColumns]);
    } else {
      setErrors((list) => [...list, result.error]);
    }
  };

  const openFiles = async (files: FileList | File[]) => {
    setErrors([]);
    for (const file of Array.from(files)) add(file.name, await file.text());
  };

  const loadSample = async () => {
    setErrors([]);
    for (const [name, file] of [['Sample flight (simulated log)', 'sample-flight.pf2'], ['Sample OpenRocket sim', 'sample-sim.csv']]) {
      add(name, await (await fetch(`samples/${file}`)).text());
    }
  };

  useEffect(() => {
    const over = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      setDragging(true);
    };
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      e.preventDefault();
      setDragging(false);
      if (e.dataTransfer?.files.length) openFiles(e.dataTransfer.files);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, []);

  const update = (id: string, change: Partial<Flight>) =>
    setFlights((list) => list.map((f) => (f.id === id ? { ...f, ...change } : f)));
  const remove = (id: string) => setFlights((list) => list.filter((f) => f.id !== id));

  const primary = primaryFlight(flights);
  const comparison = simComparison(flights);
  const picker = pending[0];

  const openButton = (
    <label class="button primary file">
      <input type="file" multiple accept={ACCEPT} onChange={(e) => {
        const input = e.currentTarget;
        if (input.files) openFiles(input.files).then(() => { input.value = ''; });
      }} />
      Open log files
    </label>
  );

  return (
    <div class={dragging ? 'app dragging' : 'app'}>
      <header class="top">
        <h1>Postflight</h1>
        <div class="top-controls">
          <Choice name="unit" legend="Units" value={unit} options={[['ft', 'ft'], ['m', 'm']]} onChange={setUnit} />
          {flights.length > 0 && openButton}
        </div>
      </header>

      {errors.length > 0 && (
        <div class="errors" role="alert">
          {errors.map((e) => <p key={e}>{e}</p>)}
        </div>
      )}

      {picker && (
        <ColumnPicker
          key={picker.name}
          pending={picker}
          onLoad={(options) => {
            setPending((list) => list.slice(1));
            add(picker.name, picker.text, options);
          }}
          onCancel={() => setPending((list) => list.slice(1))}
        />
      )}

      {primary ? (
        <main class="workspace">
          <div class="plot">
            <div class="plot-controls">
              <Choice name="quantity" legend="Show" value={quantity} options={[['altitude', 'Altitude'], ['velocity', 'Velocity']]} onChange={setQuantity} />
            </div>
            <Chart flights={flights} primary={primary} quantity={quantity} unit={unit} />
            <ul class="flights" aria-label="Loaded files">
              {flights.map((f) => (
                <li key={f.id}>
                  <label class="flight-toggle">
                    <input type="checkbox" checked={!f.hidden} onChange={(e) => update(f.id, { hidden: !e.currentTarget.checked })} />
                    <svg width="28" height="10" aria-hidden="true">
                      <line x1="1" x2="27" y1="5" y2="5" stroke={f.color} stroke-width="3" stroke-dasharray={f.isSim ? '6 4' : undefined} />
                    </svg>
                    <span class="flight-label">
                      <span class="flight-name">{f.name}</span>
                      <span class="flight-kind">{f.isSim ? 'Simulation' : 'Logged flight'}</span>
                    </span>
                  </label>
                  <button type="button" class="quiet" onClick={() => remove(f.id)} aria-label={`Remove ${f.name}`}>Remove</button>
                </li>
              ))}
            </ul>
          </div>
          <Readouts flight={primary} comparison={comparison} unit={unit} />
        </main>
      ) : (
        !picker && (
          <main class="empty">
            <div class="empty-text">
              <h2>Drop an altimeter log here to see the flight.</h2>
              <p>
                Postflight reads PerfectFlite .pf2 files, OpenRocket CSV exports, GPS NMEA logs and most other CSV logs.
                It finds liftoff, burnout, apogee, main deployment and landing, and compares the flight with your sim.
              </p>
              <p>Your files stay on this computer. Nothing is uploaded.</p>
              <div class="actions">
                {openButton}
                <button type="button" onClick={loadSample}>Load a sample flight</button>
              </div>
            </div>
            <svg class="empty-profile" viewBox="0 0 360 220" aria-hidden="true">
              <line class="ground" x1="10" x2="350" y1="200" y2="200" />
              <path d="M24 200 C30 140 44 52 70 28 C80 22 88 30 96 38 L214 150 L320 200" />
              {[[24, 'Liftoff'], [76, 'Apogee'], [214, 'Main'], [320, 'Landing']].map(([x, label]) => (
                <g key={label}>
                  <line x1={x} x2={x} y1="12" y2="200" />
                  <text x={x} y="10">{label}</text>
                </g>
              ))}
            </svg>
          </main>
        )
      )}
    </div>
  );
}
