# Postflight

Read a rocket altimeter log, find the flight events, and compare the flight with your OpenRocket simulation.

Every altimeter maker ships its own viewer, and each one reads only its own files. Postflight reads them all in one place, so you can line up two flights, or a flight and its sim, without rebuilding the chart in a spreadsheet.

**Try it:** https://dioxyde-de-carbons.github.io/postflight/ (your files stay in the browser)

**Status:** early. The browser app and the command-line tool both work and are tested. Real logs from more altimeters are the next step.

## What it reads

| Source | File | Status |
|---|---|---|
| PerfectFlite StratoLogger, Pnut | `.pf2` | Supported, checked against a real StratoLogger CF log |
| OpenRocket | CSV export of simulation data | Supported, including its event lines |
| GPS trackers (Eggfinder and others) | NMEA 0183 text | Supported (GGA fixes) |
| Any other CSV | Featherweight Raven, Eggtimer, Missile Works RRC3, Altus Metrum, your own logger | Columns guessed from the header, or picked by hand |

Dedicated readers for Raven, Eggtimer, RRC3, Altus Metrum and Jolly Logic come once we have enough real logs from each to test against. If you have logs to share, open an issue.

## What it finds

- Liftoff, burnout (from max velocity), apogee, main deployment and landing
- Apogee height, max velocity, max acceleration when the log has it
- Drogue and main descent rates. Main deployment is found as the change in descent rate, so it works on altimeters that don't record their own events.
- Compared with a sim: apogee and velocity error, time-to-apogee difference, and how much more or less drag the real flight had during the coast. That last number tells you roughly how far to move the drag coefficient in OpenRocket.

Ejection-charge spikes in the baro data are filtered out before anything is measured.

## In the browser

![A logged flight and its OpenRocket sim on one chart, with the events marked and the comparison beside it](docs/screenshots/desktop-flight.png)

Run `npm run dev`, then drop one or more logs on the page. Your files stay on your computer; nothing is uploaded.

- The chart shows altitude or velocity against time from liftoff, with every flight lined up at liftoff and the events marked.
- Point at the chart, or focus it and use the arrow keys, to read each flight's value at that moment.
- Drop an OpenRocket export next to a flight and the panel shows how the flight compares with the sim.
- When a CSV's header doesn't say which column is which, Postflight asks you to pick the time and altitude columns.

**Load a sample flight** on the empty page opens a simulated StratoLogger log and an OpenRocket export to try it with.

## Command line

```
postflight flight.pf2
postflight flight.pf2 --sim openrocket-export.csv --units m
postflight flight.pf2 --json
```

```
$ postflight sample-flight.pf2 --sim sample-sim.csv
Source           PerfectFlite SLCF (20 Hz)
Apogee           2962 ft at 11.65 s
Max velocity     697.0 ft/s at 1.50 s
Burnout (est.)   1.50 s
Main deployment  42.35 s
Drogue descent   82.0 ft/s
Main descent     19.7 ft/s
Landing          66.15 s
Logged: Drogue   11.71 s
Logged: Main     42.07 s

Flight against the sim
Apogee             -6.7%
Max velocity       -2.2%
Time to apogee     0.25 s earlier
Drag in the coast  +17.1%
```

Times are from liftoff. Both files are the samples in `public/samples`, made by the flight model in the test suite.

## Develop

```
npm install
npm run dev        # the browser app
npm test           # unit and component tests
npm run test:e2e   # browser tests, after npx playwright install
```

Units inside the code are SI: seconds, meters, m/s, m/s².

## License

MIT
