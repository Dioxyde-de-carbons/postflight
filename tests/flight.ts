/** A small 1D flight model that gives logs with known answers for the tests. */
export interface FlightSpec {
  rate?: number;
  thrust?: number;
  burn?: number;
  mass?: number;
  cdA?: number;
  drogueRate?: number;
  mainRate?: number;
  mainAltitude?: number;
  noise?: number;
  padSeconds?: number;
  seed?: number;
}

export interface SimulatedFlight {
  time: number[];
  altitude: number[];
  velocity: number[];
  truth: { apogee: number; apogeeTime: number; maxVelocity: number; burnout: number; mainTime: number; landing: number };
}

function random(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) / 4294967296) * 2 - 1;
  };
}

export function simulate(spec: FlightSpec = {}): SimulatedFlight {
  const { rate = 20, thrust = 300, burn = 1.6, mass = 1.8, cdA = 0.0035, drogueRate = 25, mainRate = 6,
    mainAltitude = 150, noise = 0.5, padSeconds = 2, seed = 7 } = spec;
  const dt = 1 / rate;
  const g = 9.81;
  const rng = random(seed);
  const time: number[] = [];
  const altitude: number[] = [];
  const velocity: number[] = [];
  let h = 0, v = 0, t = 0, maxV = 0, apogee = 0, apogeeTime = 0, mainTime = 0, landing = 0;
  let phase: 'pad' | 'boost' | 'drogue' | 'main' | 'landed' = 'pad';
  const step = 0.001;
  let next = 0;
  while (t < 400) {
    if (t >= next - 1e-9) {
      time.push(Number(next.toFixed(6)));
      altitude.push(h + noise * rng());
      velocity.push(v);
      next += dt;
      if (phase === 'landed' && t > landing + 3) break;
    }
    const flying = t - padSeconds;
    if (phase === 'pad') {
      if (flying >= 0) phase = 'boost';
    } else if (phase === 'boost') {
      const T = flying < burn ? thrust : 0;
      const a = T / mass - g - (Math.sign(v) * 0.5 * 1.225 * cdA * v * v) / mass;
      v += a * step;
      h += v * step;
      if (v > maxV) maxV = v;
      if (flying > burn && v <= 0) { phase = 'drogue'; apogee = h; apogeeTime = t; }
    } else if (phase === 'drogue' || phase === 'main') {
      const target = phase === 'drogue' ? -drogueRate : -mainRate;
      v += (target - v) * Math.min(1, step * 4);
      h += v * step;
      if (phase === 'drogue' && h <= mainAltitude) { phase = 'main'; mainTime = t; }
      if (h <= 0) { h = 0; v = 0; phase = 'landed'; landing = t; }
    }
    t += step;
  }
  return { time, altitude, velocity, truth: { apogee, apogeeTime, maxVelocity: maxV, burnout: padSeconds + burn, mainTime, landing } };
}

const FT = 0.3048;

/** The same flight written the way a PerfectFlite StratoLogger CF writes it. */
export function toPf2(f: SimulatedFlight, events = true): string {
  const head = [
    'PerfectFlite SLCF', 'Firmware: 1.0', 'Software: 1.1', 'Serial Number: 2154',
    `Apogee: ${Math.round(f.truth.apogee / FT)}' AGL`, "Ground Elevation: 2672' MSL", `NumSamps: ${f.time.length}`,
    'Flight Number: 9', "Main Setting: 500' AGL", 'Apogee Delay: 0 Seconds',
    `Drogue At: ${events ? f.truth.apogeeTime.toFixed(2) : '0.00'} Seconds`,
    `Main At: ${events ? f.truth.mainTime.toFixed(2) : '0.00'} Seconds`,
    'Max Drogue Current: 4 Amps', 'Max Main Current: 0 Amps', 'Comments: ', '',
    'Data: (Time, Altitude, Velocity, Temperature (F), Voltage)',
  ];
  const rows = f.time.map((t, i) =>
    `${t.toFixed(2)}, ${Math.round(f.altitude[i] / FT)}, ${Math.round(f.velocity[i] / FT)}, 76.41, 8.20`);
  return [...head, ...rows].join('\r\n');
}

/** The same flight written the way OpenRocket exports a simulation, starting at liftoff. */
export function toOpenRocketCsv(f: SimulatedFlight, padSeconds = 2): string {
  const at = (t: number) => (t - padSeconds).toFixed(3);
  const head = [
    '# Sample rocket: Simulation 1',
    '# Event LIFTOFF occurred at t=0 seconds',
    `# Event APOGEE occurred at t=${at(f.truth.apogeeTime)} seconds`,
    `# Event RECOVERY_DEVICE_DEPLOYMENT occurred at t=${at(f.truth.mainTime)} seconds`,
    `# Event GROUND_HIT occurred at t=${at(f.truth.landing)} seconds`,
    '# Time (s),Altitude (m),Vertical velocity (m/s)',
  ];
  const rows = f.time.flatMap((t, i) =>
    t < padSeconds ? [] : [`${(t - padSeconds).toFixed(3)},${f.altitude[i].toFixed(3)},${f.velocity[i].toFixed(3)}`]);
  return [...head, ...rows].join('\n');
}
