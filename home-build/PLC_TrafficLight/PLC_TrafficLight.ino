// Home-built PLC: traffic light with pedestrian button and vehicle sensors.
// Board: Arduino Uno. 5 V LEDs only. Never connect mains voltage.
// Works like a PLC: read inputs -> run logic -> write outputs, every 10 ms.

// ---------- I/O (every input switches its pin to GND) ----------
const byte IN_START = 2;    // normally open button
const byte IN_STOP = 3;     // normally CLOSED button: a broken wire also stops the PLC
const byte IN_PED = 4;      // normally open button
const byte IN_NS_CAR = 5;   // switch ON = car on North-South
const byte IN_EW_CAR = 6;   // switch ON = car on East-West
const byte OUT_NS_RED = 7, OUT_NS_YELLOW = 8, OUT_NS_GREEN = 9;
const byte OUT_EW_RED = 10, OUT_EW_YELLOW = 11, OUT_EW_GREEN = 12;
const byte OUT_WALK = A0, OUT_DONT_WALK = A1;

// ---------- Timings in milliseconds ----------
const unsigned long MIN_GREEN = 8000, MAX_GREEN = 20000, YELLOW = 4000, ALL_RED = 2000;
const unsigned long NO_CAR_GAP = 3000, WALK_TIME = 7000, CLEAR_TIME = 10000;
const unsigned long SCAN = 10;

// ---------- PLC memory ----------
bool run = false, ewCall = false, pedReq = false;
byte stepNo = 0;
unsigned long stepStart = 0, nsCarSeen = 0, ewCarSeen = 0, lastScan = 0;
const char *const NAMES[] = {"All red", "North-South green", "North-South yellow", "All red", "East-West green",
                             "East-West yellow", "All red", "Walk", "Flashing Don't Walk"};

void goTo(byte n, unsigned long now) {
  stepNo = n;
  stepStart = now;
  Serial.print("Step "); Serial.print(n); Serial.print(": "); Serial.println(NAMES[n]);
}

void setup() {
  Serial.begin(9600);
  for (byte p = IN_START; p <= IN_EW_CAR; p++) pinMode(p, INPUT_PULLUP);
  const byte outs[] = {OUT_NS_RED, OUT_NS_YELLOW, OUT_NS_GREEN, OUT_EW_RED, OUT_EW_YELLOW, OUT_EW_GREEN, OUT_WALK, OUT_DONT_WALK};
  for (byte i = 0; i < 8; i++) pinMode(outs[i], OUTPUT);
  Serial.println("PLC ready. Press Start.");
}

void loop() {
  const unsigned long now = millis();
  if (now - lastScan < SCAN) return;
  lastScan = now;

  // 1. Read inputs (LOW = contact closed)
  const bool start = digitalRead(IN_START) == LOW;
  const bool stopOk = digitalRead(IN_STOP) == LOW;
  const bool ped = digitalRead(IN_PED) == LOW;
  const bool nsCar = digitalRead(IN_NS_CAR) == LOW;
  const bool ewCar = digitalRead(IN_EW_CAR) == LOW;

  // 2. Run the logic
  const bool wasRunning = run;
  run = (start || run) && stopOk;
  if (run && !wasRunning) goTo(0, now);
  if (!run && wasRunning) { stepNo = 0; Serial.println("Stopped"); }

  if (nsCar) nsCarSeen = now;
  if (ewCar) ewCarSeen = now;
  ewCall = (ewCar || ewCall) && run && stepNo != 4;
  pedReq = (ped || pedReq) && run && stepNo != 7;

  if (run) {
    const unsigned long t = now - stepStart;
    const bool nsGap = now - nsCarSeen >= NO_CAR_GAP, ewGap = now - ewCarSeen >= NO_CAR_GAP;
    switch (stepNo) {
      case 0: if (t >= ALL_RED) goTo(1, now); break;
      case 1: if (t >= MIN_GREEN && (ewCall || pedReq) && (nsGap || t >= MAX_GREEN)) goTo(2, now); break;
      case 2: if (t >= YELLOW) goTo(3, now); break;
      case 3: if (t >= ALL_RED) goTo(ewCall ? 4 : pedReq ? 7 : 1, now); break;
      case 4: if (t >= MIN_GREEN && (ewGap || t >= MAX_GREEN)) goTo(5, now); break;
      case 5: if (t >= YELLOW) goTo(6, now); break;
      case 6: if (t >= ALL_RED) goTo(pedReq ? 7 : 1, now); break;
      case 7: if (t >= WALK_TIME) goTo(8, now); break;
      case 8: if (t >= CLEAR_TIME) goTo(0, now); break;
      default: goTo(0, now);
    }
  }

  // 3. Write outputs
  const bool nsG = stepNo == 1, nsY = stepNo == 2, ewG = stepNo == 4, ewY = stepNo == 5, walk = stepNo == 7;
  const bool flashOff = stepNo == 8 && (now - stepStart) % 1000 >= 500;
  digitalWrite(OUT_NS_GREEN, nsG);
  digitalWrite(OUT_NS_YELLOW, nsY);
  digitalWrite(OUT_NS_RED, !(nsG || nsY));
  digitalWrite(OUT_EW_GREEN, ewG);
  digitalWrite(OUT_EW_YELLOW, ewY);
  digitalWrite(OUT_EW_RED, !(ewG || ewY));
  digitalWrite(OUT_WALK, walk);
  digitalWrite(OUT_DONT_WALK, !walk && !flashOff);
}
