# Postflight

Read a rocket altimeter log, find the flight events, and compare the flight with your OpenRocket simulation.

Every altimeter maker ships its own viewer, and each one reads only its own files. Postflight reads them all in one place, so you can line up two flights, or a flight and its sim, without rebuilding the chart in a spreadsheet.

**Status:** early. The parsing and analysis core works and is tested. The command-line tool works; the browser app is next.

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

## Command line

```
postflight flight.pf2
postflight flight.pf2 --sim openrocket-export.csv --units m
postflight flight.pf2 --json
```

```
Source           PerfectFlite SLCF (20 Hz)
Apogee           3237 ft at 12.20 s
Max velocity     713.0 ft/s at 1.50 s
Burnout (est.)   1.50 s
Main deployment  46.35 s
Drogue descent   82.0 ft/s
Main descent     19.7 ft/s
Landing          70.20 s
Logged: Drogue   12.37 s
Logged: Main     46.09 s
```

Times are from liftoff. The example is a simulated flight from the test suite.

## Develop

```
npm install
npm test
```

Units inside the code are SI: seconds, meters, m/s, m/s².

## License

MIT
