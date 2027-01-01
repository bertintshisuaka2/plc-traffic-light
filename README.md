# PLC traffic light simulator

A browser simulation of a two-way junction with a pedestrian crossing and vehicle sensors, plus matching PLC programs for Siemens, Allen-Bradley, Mitsubishi, Omron, Delta, Schneider, Beckhoff, CODESYS, LS Electric, OpenPLC and others.

## Run it
Open `index.html` in a browser. There is nothing to install or build. Keep `core.js` in the same folder. The Ask AI section needs the page to be opened in Claude; everything else works anywhere.

## Edit the ladder
Open **Ladder diagram**, press **Edit ladder** and tap a symbol. The simulation runs each change at once, and the code for every PLC is rebuilt from the edited ladder. Edits are kept in your browser; **Restore original** brings the first version back.

## Files
| File | What it is |
|---|---|
| `index.html` | The app: front page, styles, traffic simulation and live ladder drawing |
| `core.js` | The control logic and the code and ladder generator for every PLC |
| `allen-bradley/` | Ready-made Allen-Bradley programs and setup notes, using the default timings |
| `ladder/` | Full ladder diagram for each of the 14 PLC options, as SVG pictures with the default timings |
| `home-build/` | Build your own PLC with an Arduino Uno: guide, wiring diagram and program |
| `tests/` | Logic tests, run with Node.js |

## Build it at home
Follow [home-build/HOME-BUILD.md](home-build/HOME-BUILD.md).

## Ladder diagrams
[Siemens](ladder/s7.svg) · [CompactLogix / ControlLogix](ladder/logix.svg) · [Micro850 / Micro870](ladder/m800.svg) · [MicroLogix / SLC 500](ladder/slc.svg) · [Mitsubishi FX5U / iQ-R](ladder/fx5.svg) · [Mitsubishi FX3](ladder/fx3.svg) · [Omron](ladder/omron.svg) · [Delta](ladder/delta.svg) · [Schneider](ladder/schneider.svg) · [Beckhoff](ladder/beckhoff.svg) · [CODESYS](ladder/codesys.svg) · [LS Electric](ladder/ls.svg) · [OpenPLC](ladder/openplc.svg) · [Other](ladder/other.svg)

## Test it
```
cd tests
node code-test.js
node ladder-test.js
node edit-test.js
```
Add PLC ids to test only some, for example `node code-test.js logix,slc,m800`.

## Before using it on hardware
The tests simulate the logic. The programs have not been compiled in any manufacturer's software or run on a real PLC. Build and test them there first, and change the example addresses to match your modules. Public roads need a certified traffic controller with an independent conflict monitor.
