# PLC traffic light simulator

A browser simulation of a two-way junction with a pedestrian crossing and vehicle sensors, plus matching PLC programs for Siemens, Allen-Bradley, Mitsubishi, Omron, Delta, Schneider, Beckhoff, CODESYS, LS Electric, OpenPLC and others.

## Run it
Open `index.html` in a browser. There is nothing to install or build. Keep `core.js` in the same folder.

## Files
| File | What it is |
|---|---|
| `index.html` | The app: front page, styles, traffic simulation and live ladder drawing |
| `core.js` | The control logic and the code and ladder generator for every PLC |
| `allen-bradley/` | Ready-made Allen-Bradley programs and setup notes, using the default timings |
| `tests/` | Logic tests, run with Node.js |

## Test it
```
cd tests
node code-test.js
node ladder-test.js
```
Add PLC ids to test only some, for example `node code-test.js logix,slc,m800`.

## Before using it on hardware
The tests simulate the logic. The programs have not been compiled in any manufacturer's software or run on a real PLC. Build and test them there first, and change the example addresses to match your modules. Public roads need a certified traffic controller with an independent conflict monitor.
