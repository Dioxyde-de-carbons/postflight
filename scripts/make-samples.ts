// Writes the sample files the app offers. Run: node --experimental-strip-types scripts/make-samples.ts
import { writeFileSync } from 'node:fs';
import { simulate, toOpenRocketCsv, toPf2 } from '../tests/flight.ts';

const flight = simulate({ seed: 11, noise: 0.6, cdA: 0.0041 });
const sim = simulate({ noise: 0, rate: 50, cdA: 0.0035 });
writeFileSync('public/samples/sample-flight.pf2', toPf2(flight));
writeFileSync('public/samples/sample-sim.csv', toOpenRocketCsv(sim));
