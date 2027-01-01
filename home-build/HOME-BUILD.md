# Build a PLC traffic light at home

An Arduino Uno does the job of the PLC: it reads the inputs, runs the logic and sets the outputs, over and over, every 10 ms.

**Safety:** use only the 5 V from the Arduino and LEDs. Never connect this to mains electricity or real traffic signals.

## Parts
- 1 Arduino Uno R3 and a USB cable
- 1 large breadboard and about 30 jumper wires
- LEDs: 3 red, 2 yellow, 2 green, 1 white
- 8 resistors, 220 ohm
- 2 push buttons, normally open (Start, Pedestrian)
- 1 push button, normally closed, or a small on/off switch (Stop)
- 2 small on/off switches (vehicle sensors)
- Cardboard or wood for the junction (optional)

## Wiring
Unplug the USB cable first. Each input switches its pin to GND and needs no resistor.

![Wiring diagram](wiring.svg)

| Pin | Connect to | Other side |
|---|---|---|
| D2 | Start button (normally open) | GND |
| D3 | Stop button (normally closed) | GND |
| D4 | Pedestrian button (normally open) | GND |
| D5 | North-South car switch | GND |
| D6 | East-West car switch | GND |
| D7 / D8 / D9 | 220 ohm, then North-South red / yellow / green LED | GND |
| D10 / D11 / D12 | 220 ohm, then East-West red / yellow / green LED | GND |
| A0 | 220 ohm, then white Walk LED | GND |
| A1 | 220 ohm, then red Don't Walk LED | GND |

Join both GND rails of the breadboard to the GND pins on the Arduino.

LED long leg: towards the resistor. Short leg: GND. Leave D0, D1 and D13 empty.

## Load the program
1. Install the Arduino IDE from arduino.cc.
2. Open `PLC_TrafficLight/PLC_TrafficLight.ino`.
3. Choose Tools > Board > Arduino Uno, then Tools > Port and your board.
4. Press Upload.
5. Open the Serial Monitor at 9600 baud. It should say "PLC ready. Press Start."

## Test
1. Before Start: both reds and Don't Walk are on.
2. Press Start: after 2 s, North-South turns green and stays green.
3. Turn the East-West car switch on for a moment: North-South goes yellow, then East-West gets a green of about 8 s.
4. Press the pedestrian button: both roads go red, Walk comes on for 7 s, then Don't Walk flashes for 10 s.
5. Press Stop: everything returns to red.
6. Pull out the Stop wire while it runs: it must also stop.

## Problems
| What happens | Check |
|---|---|
| Will not start | D3 must be connected to GND through the Stop button or switch |
| One LED never lights | Turn it round, then check its resistor and pin |
| East-West keeps getting a green | The D6 switch is on, or its wire touches GND |
| A button always acts as pressed | Turn a 4-pin button by 90 degrees |
| Upload fails | Choose the right port, and use a USB cable that carries data |
