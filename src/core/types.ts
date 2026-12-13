export type FormatId = 'perfectflite-pf2' | 'openrocket-csv' | 'nmea' | 'csv';

/** One series of samples. All values are SI: s, m, m/s, m/s². */
export interface Series {
  time: number[];
  /** Height above the launch site. */
  altitude: number[];
  /** Velocity as the device reported it, when it reports one. */
  velocity?: number[];
  accel?: number[];
}

export interface ReportedEvent {
  name: string;
  /** Seconds from the start of the log. */
  time: number;
}

export interface FlightLog extends Series {
  format: FormatId;
  device?: string;
  /** Header fields copied as written, for display. */
  meta: Record<string, string>;
  /** Events that the device itself recorded, such as a deployment charge. */
  reportedEvents: ReportedEvent[];
  /** Other numeric columns, by their name in the file. */
  extra: Record<string, number[]>;
  warnings: string[];
}

export interface FlightEvents {
  liftoff: number;
  burnout?: number;
  apogee: number;
  /** Main deployment, found as the change in descent rate. */
  main?: number;
  landing?: number;
}

export interface FlightSummary {
  events: FlightEvents;
  apogeeAltitude: number;
  maxVelocity: number;
  maxVelocityTime: number;
  /** Height at the moment of max velocity, which is where the coast starts. */
  burnoutAltitude: number;
  maxAccel?: number;
  /** Descent rates are positive numbers, in m/s. */
  drogueDescentRate?: number;
  mainDescentRate?: number;
  timeToApogee: number;
  flightTime?: number;
  sampleRate: number;
}
