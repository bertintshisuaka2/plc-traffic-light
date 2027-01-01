// Control logic + PLC code generator. Used by index.html and by the tests.
const DEF = { gMin: 8, gMax: 20, yel: 4, red: 2, gap: 3, walk: 7, clr: 10 };
const STEPS = ['All red', 'North-South green', 'North-South yellow', 'All red', 'East-West green',
  'East-West yellow', 'All red', 'Walk', "Flashing Don't Walk"];
const INS = [['Start_PB', 'Start button (normally open)'], ['Stop_PB', 'Stop button (normally closed: ON = not pressed)'],
  ['Ped_PB', 'Pedestrian button (normally open)'], ['NS_Car', 'North-South vehicle sensor (ON = car)'], ['EW_Car', 'East-West vehicle sensor (ON = car)']];
const OUTS = [['NS_Red', 'North-South red'], ['NS_Yellow', 'North-South yellow'], ['NS_Green', 'North-South green'],
  ['EW_Red', 'East-West red'], ['EW_Yellow', 'East-West yellow'], ['EW_Green', 'East-West green'], ['Walk', 'Walk'], ['DontWalk', "Don't Walk"]];

// One PLC, scanned every dt milliseconds. Same order of operations as the generated code.
function makePLC() {
  const s = { Run: false, StepNo: 0, LastStep: 0, EW_Call: false, PedReq: false, PedClear: false, step: 0, ns: 0, ew: 0, fl: 0 };
  OUTS.forEach(o => s[o[0]] = false);
  s.scan = (i, c, dt) => {
    s.Run = (i.Start_PB || s.Run) && i.Stop_PB;
    s.step = s.Run && s.StepNo === s.LastStep ? s.step + dt : 0;
    s.LastStep = s.StepNo;
    s.ns = i.NS_Car ? 0 : s.ns + dt;
    s.ew = i.EW_Car ? 0 : s.ew + dt;
    s.EW_Call = (i.EW_Car || s.EW_Call) && s.Run && !s.EW_Green;
    s.PedReq = (i.Ped_PB || s.PedReq) && s.Run && !s.Walk;
    const ge = x => s.step >= x * 1000;
    switch (s.StepNo) {
      case 0: if (ge(c.red)) s.StepNo = 1; break;
      case 1: if (ge(c.gMin) && (s.EW_Call || s.PedReq) && (s.ns >= c.gap * 1000 || ge(c.gMax))) s.StepNo = 2; break;
      case 2: if (ge(c.yel)) s.StepNo = 3; break;
      case 3: if (ge(c.red)) s.StepNo = s.EW_Call ? 4 : s.PedReq ? 7 : 1; break;
      case 4: if (ge(c.gMin) && (s.ew >= c.gap * 1000 || ge(c.gMax))) s.StepNo = 5; break;
      case 5: if (ge(c.yel)) s.StepNo = 6; break;
      case 6: if (ge(c.red)) s.StepNo = s.PedReq ? 7 : 1; break;
      case 7: if (ge(c.walk)) s.StepNo = 8; break;
      case 8: if (ge(c.clr)) s.StepNo = 0; break;
      default: s.StepNo = 0;
    }
    if (!s.Run) s.StepNo = 0;
    const n = s.StepNo;
    s.NS_Green = n === 1; s.NS_Yellow = n === 2; s.EW_Green = n === 4; s.EW_Yellow = n === 5;
    s.NS_Red = !(s.NS_Green || s.NS_Yellow); s.EW_Red = !(s.EW_Green || s.EW_Yellow);
    s.Walk = n === 7; s.PedClear = n === 8;
    s.fl = s.PedClear ? (s.fl + dt) % 1000 : 0;
    s.DontWalk = !s.Walk && (!s.PedClear || s.fl < 500);
  };
  return s;
}

const limit = c => Math.max(60, c.gMax + 10, c.walk + 10, c.clr + 10);

// Structured Text body. o.pulse = time kept by counting a 100 ms clock bit; o.pos = positional block calls.
function body(c, o = {}) {
  const p = o.pulse, call = (n, i, t) => o.pos ? `${n}(${i}, ${t});` : `${n}(IN := ${i}, PT := ${t});`;
  const ge = s => p ? `(StepT >= ${s * 10})` : `(StepTmr.ET >= T#${s}s)`;
  const gap = n => p ? `(${n}_GapT >= ${c.gap * 10})` : `${n}_Gap.Q`;
  const count = (n, rst) => `IF ${rst} THEN\n  ${n} := 0;\nELSIF Tick AND (${n} < 32000) THEN\n  ${n} := ${n} + 1;\nEND_IF;`;
  const next = (s, n) => `  IF ${ge(s)} THEN StepNo := ${n}; END_IF;`;
  return `(* Start / Stop *)
Run := (Start_PB OR Run) AND Stop_PB;

(* Timers: the step timer restarts whenever the step changes *)
${p ? `Tick := ${p} AND NOT ClockOld;
ClockOld := ${p};
${count('StepT', '(NOT Run) OR (StepNo <> LastStep)')}
LastStep := StepNo;
${count('NS_GapT', 'NS_Car')}
${count('EW_GapT', 'EW_Car')}` : `${call('StepTmr', 'Run AND (StepNo = LastStep)', `T#${limit(c)}s`)}
LastStep := StepNo;
${call('NS_Gap', 'NOT NS_Car', `T#${c.gap}s`)}
${call('EW_Gap', 'NOT EW_Car', `T#${c.gap}s`)}`}

(* Remember requests until they are served *)
EW_Call := (EW_Car OR EW_Call) AND Run AND NOT EW_Green;
PedReq := (Ped_PB OR PedReq) AND Run AND NOT Walk;

CASE StepNo OF
0: (* All red *)
${next(c.red, 1)}
1: (* North-South green *)
  IF ${ge(c.gMin)} AND (EW_Call OR PedReq) AND (${gap('NS')} OR ${ge(c.gMax)}) THEN StepNo := 2; END_IF;
2: (* North-South yellow *)
${next(c.yel, 3)}
3: (* All red, then choose who goes next *)
  IF ${ge(c.red)} THEN
    IF EW_Call THEN StepNo := 4;
    ELSIF PedReq THEN StepNo := 7;
    ELSE StepNo := 1;
    END_IF;
  END_IF;
4: (* East-West green *)
  IF ${ge(c.gMin)} AND (${gap('EW')} OR ${ge(c.gMax)}) THEN StepNo := 5; END_IF;
5: (* East-West yellow *)
${next(c.yel, 6)}
6: (* All red *)
  IF ${ge(c.red)} THEN
    IF PedReq THEN StepNo := 7;
    ELSE StepNo := 1;
    END_IF;
  END_IF;
7: (* Walk *)
${next(c.walk, 8)}
8: (* Flashing Don't Walk *)
${next(c.clr, 0)}
ELSE
  StepNo := 0;
END_CASE;

IF NOT Run THEN StepNo := 0; END_IF;

(* Lamps *)
NS_Green := (StepNo = 1);
NS_Yellow := (StepNo = 2);
EW_Green := (StepNo = 4);
EW_Yellow := (StepNo = 5);
NS_Red := NOT (NS_Green OR NS_Yellow);
EW_Red := NOT (EW_Green OR EW_Yellow);
Walk := (StepNo = 7);
PedClear := (StepNo = 8);
${p ? `IF (NOT PedClear) OR (FlashT >= 10) THEN
  FlashT := 0;
ELSIF Tick THEN
  FlashT := FlashT + 1;
END_IF;
DontWalk := (NOT Walk) AND ((NOT PedClear) OR (FlashT < 5));` : `${call('Flash', 'PedClear AND NOT Flash.Q', 'T#1s')}
DontWalk := (NOT Walk) AND ((NOT PedClear) OR (Flash.ET < T#500ms));`}`.replace("Flashing Don't Walk *)", 'Flashing Dont Walk *)');
}

function internals(o = {}) {
  const I = o.int || 'INT', b = ['Run', 'EW_Call', 'PedReq', 'PedClear'];
  return o.pulse
    ? [...b, 'Tick', 'ClockOld'].map(n => [n, 'BOOL']).concat(['StepNo', 'LastStep', 'StepT', 'NS_GapT', 'EW_GapT', 'FlashT'].map(n => [n, I]))
    : b.map(n => [n, 'BOOL']).concat([['StepNo', I], ['LastStep', I]], ['StepTmr', 'NS_Gap', 'EW_Gap', 'Flash'].map(n => [n, o.ton || 'TON']));
}
const decl = (v, ind = '    ') => v.map(x => `${ind}${x[0]} : ${x[1]};`).join('\n');
const NAMES = [...INS, ...OUTS].map(x => x[0]);

// Full IEC program with located I/O
function iec(c, at, int) {
  return `PROGRAM TrafficLight
VAR
${NAMES.map((n, i) => `    ${n} AT ${at(i)} : BOOL;`).join('\n')}
END_VAR
VAR
${decl(internals({ int }))}
END_VAR

${body(c)}
`;
}
const loc = (i, o) => k => k < 5 ? i(k) : o(k - 5);

function scl(c) {
  const all = [...NAMES, ...internals().map(x => x[0])];
  const hash = t => t.split(/(\(\*.*?\*\))/).map((s, i) => i % 2 ? s : s.replace(new RegExp(`\\b(${all.join('|')})\\b`, 'g'), '#$1')).join('');
  return `FUNCTION_BLOCK "TrafficLight"
{ S7_Optimized_Access := 'TRUE' }
VERSION : 0.1
VAR_INPUT
${decl(INS.map(x => [x[0], 'Bool']))}
END_VAR
VAR_OUTPUT
${decl(OUTS.map(x => [x[0], 'Bool']))}
END_VAR
VAR
${decl(internals({ int: 'Int', ton: 'TON_TIME' }).map(x => [x[0], x[1] === 'BOOL' ? 'Bool' : x[1]]))}
END_VAR
BEGIN
${hash(body(c))}
END_FUNCTION_BLOCK
`;
}

// Ladder as rung text. k = counts per second.
function ladder(c, k, map) {
  const t = s => s * k, A = 'StepTmr.ACC', go = n => `[MOV(${n},StepNo),RES(StepTmr)];`;
  const at = (n, s) => `EQU(StepNo,${n})GEQ(${A},${t(s)})`;
  let r = `[XIC(Start_PB),XIC(Run)]XIC(Stop_PB)OTE(Run);
XIC(Run)TON(StepTmr,?,?);
XIO(NS_Car)TON(NS_Gap,?,?);
XIO(EW_Car)TON(EW_Gap,?,?);
[XIC(EW_Car),XIC(EW_Call)]XIC(Run)XIO(EW_Green)OTE(EW_Call);
[XIC(Ped_PB),XIC(PedReq)]XIC(Run)XIO(Walk)OTE(PedReq);
[XIO(Run),LES(StepNo,0),GRT(StepNo,8)]${go(0)}
${at(0, c.red)}${go(1)}
${at(1, c.gMin)}[XIC(EW_Call),XIC(PedReq)][XIC(NS_Gap.DN),GEQ(${A},${t(c.gMax)})]${go(2)}
${at(2, c.yel)}${go(3)}
${at(3, c.red)}XIC(EW_Call)${go(4)}
${at(3, c.red)}XIC(PedReq)${go(7)}
${at(3, c.red)}${go(1)}
${at(4, c.gMin)}[XIC(EW_Gap.DN),GEQ(${A},${t(c.gMax)})]${go(5)}
${at(5, c.yel)}${go(6)}
${at(6, c.red)}XIC(PedReq)${go(7)}
${at(6, c.red)}${go(1)}
${at(7, c.walk)}${go(8)}
${at(8, c.clr)}${go(0)}
EQU(StepNo,1)OTE(NS_Green);
EQU(StepNo,2)OTE(NS_Yellow);
EQU(StepNo,4)OTE(EW_Green);
EQU(StepNo,5)OTE(EW_Yellow);
XIO(NS_Green)XIO(NS_Yellow)OTE(NS_Red);
XIO(EW_Green)XIO(EW_Yellow)OTE(EW_Red);
EQU(StepNo,7)OTE(Walk);
EQU(StepNo,8)OTE(PedClear);
XIC(PedClear)XIO(Flash.DN)TON(Flash,?,?);
XIO(Walk)[XIO(PedClear),LES(Flash.ACC,${k / 2})]OTE(DontWalk);
`;
  if (map) for (const n in map) r = r.replace(new RegExp(`\\b${n}\\b(\\.DN)?`, 'g'), (m, d) => map[n] + (d ? '/DN' : ''));
  return r;
}
const pre = (c, k) => `StepTmr ${limit(c) * k}, NS_Gap and EW_Gap ${c.gap * k}, Flash ${k}`;
const SLC = { StepTmr: 'T4:0', Flash: 'T4:1', NS_Gap: 'T4:2', EW_Gap: 'T4:3', StepNo: 'N7:0', Run: 'B3:0/0', PedReq: 'B3:0/1', PedClear: 'B3:0/2', EW_Call: 'B3:0/3' };
NAMES.forEach((n, i) => SLC[n] = i < 5 ? `I:0/${i}` : `O:0/${i - 5}`);
const M8 = {}; NAMES.forEach((n, i) => M8[n] = i < 5 ? `_IO_EM_DI_0${i}` : `_IO_EM_DO_0${i - 5}`);
const sub = (t, m) => t.replace(new RegExp(`\\b(${Object.keys(m).join('|')})\\b`, 'g'), x => m[x]);
const vars = o => 'Create these internal variables: ' + Object.entries(internals(o).reduce((a, [n, t]) => ((a[t] ??= []).push(n), a), {})).map(([t, n]) => `${t}: ${n.join(', ')}`).join('. ') + '.';
const bitAt = loc(i => `%IX0.${i}`, i => `%QX0.${i}`);

// Each target: id, maker, models, software, language, io(index), code(config), how(config)
const PLCS = [
  { id: 's7', maker: 'Siemens', model: 'S7-1200, S7-1500', sw: 'TIA Portal', lang: 'SCL', io: loc(i => `%I0.${i}`, i => `%Q0.${i}`), code: scl,
    how: () => ['Save the code as TrafficLight.scl.', 'In TIA Portal, open External source files, add the file, then right-click it and choose Generate blocks from source.', 'Call the TrafficLight block in OB1 and connect its inputs and outputs to the addresses below.'] },
  { id: 'logix', maker: 'Allen-Bradley', model: 'CompactLogix, ControlLogix', sw: 'Studio 5000', lang: 'Ladder (rung text)', io: loc(i => `Local:1:I.Data.${i}`, i => `Local:2:O.Data.${i}`), code: c => ladder(c, 1000),
    how: c => ['Create the I/O tags as aliases of the addresses below.', 'Create BOOL tags Run, EW_Call, PedReq, PedClear; DINT tag StepNo; TIMER tags StepTmr, NS_Gap, EW_Gap, Flash.', `Set the timer presets (.PRE): ${pre(c, 1000)}.`, 'Paste each line into its own rung, in this order. Newer versions may name some instructions differently, such as GE for GEQ.'] },
  { id: 'm800', maker: 'Allen-Bradley', model: 'Micro850, Micro870', sw: 'Connected Components Workbench', lang: 'Structured Text', io: i => Object.values(M8)[i], code: c => sub(body(c, { pos: 1 }), M8) + '\n',
    how: () => ['Add a Structured Text program.', vars({ int: 'DINT' }), 'Paste the code, build and download. It needs 8 outputs, so a Micro820 needs an extra output module.'] },
  { id: 'slc', maker: 'Allen-Bradley', model: 'MicroLogix, SLC 500', sw: 'RSLogix 500', lang: 'Ladder (rung text)', io: i => SLC[NAMES[i]], code: c => ladder(c, 100, SLC),
    how: c => ['Enter one rung per line, in this order. This text is a guide for entering the rungs, not an import file.', `Set all four timers to time base 0.01. Presets: ${pre(c, 100)}.`, 'StepTmr is T4:0, Flash T4:1, NS_Gap T4:2 and EW_Gap T4:3.', 'On a modular SLC 500, change the slot numbers in the addresses.'] },
  { id: 'fx5', maker: 'Mitsubishi', model: 'FX5U, iQ-R', sw: 'GX Works3', lang: 'Structured Text', io: loc(i => `X${i}`, i => `Y${i}`), code: c => body(c) + '\n',
    how: () => ['Create a Structured Text program.', 'Register the I/O names as global labels on the devices below.', vars().replace(/INT/, 'INT (Word [Signed])'), 'Paste the code, convert and write to the PLC.'] },
  { id: 'fx3', maker: 'Mitsubishi', model: 'FX3U, FX3G', sw: 'GX Works2', lang: 'Structured Text', io: loc(i => `X00${i}`, i => `Y00${i}`), code: c => body(c, { pulse: 'M8012' }) + '\n',
    how: () => ['Create a structured project with an ST program.', 'Register the I/O names as global labels on the devices below.', vars({ pulse: 1 }), 'M8012 is the built-in 100 ms clock bit, so no timer blocks are needed. Keep the scan time under 50 ms.'] },
  { id: 'omron', maker: 'Omron', model: 'NX, NJ', sw: 'Sysmac Studio', lang: 'Structured Text', io: loc(i => `Input bit ${i}`, i => `Output bit ${i}`), code: c => body(c) + '\n',
    how: () => ['Create global BOOL variables with the I/O names and assign them to your I/O unit in the I/O Map.', 'Add an ST program and register those names as externals.', vars(), 'Paste the code and build.'] },
  { id: 'delta', maker: 'Delta', model: 'DVP', sw: 'ISPSoft', lang: 'Structured Text', io: loc(i => `X${i}`, i => `Y${i}`), code: c => body(c, { pulse: 'M1012' }) + '\n',
    how: () => ['Add an ST program.', 'Create global symbols with the I/O names on the devices below.', vars({ pulse: 1 }), 'M1012 is the built-in 100 ms clock bit on DVP. On an AS or AH series PLC, use its own 100 ms clock bit.'] },
  { id: 'schneider', maker: 'Schneider', model: 'Modicon M241, M251, M262', sw: 'EcoStruxure Machine Expert', lang: 'Structured Text', io: bitAt, code: c => iec(c, bitAt),
    how: () => ['Add a Structured Text program named TrafficLight.', 'Put everything down to the last END_VAR in the upper pane and the rest in the lower pane.', 'Match the addresses to your I/O mapping, and add the program to the MAST task. The M221 uses different software without Structured Text.'] },
  { id: 'beckhoff', maker: 'Beckhoff', model: 'CX, C60xx', sw: 'TwinCAT 3', lang: 'Structured Text', io: loc(() => '%I* (link it)', () => '%Q* (link it)'), code: c => iec(c, loc(() => '%I*', () => '%Q*')),
    how: () => ['Add a program named TrafficLight.', 'Put everything down to the last END_VAR in the upper pane and the rest in the lower pane.', 'Call TrafficLight(); from MAIN, build, then link each variable to its terminal channel.'] },
  { id: 'codesys', maker: 'CODESYS', model: 'WAGO, ABB AC500, Festo, Eaton', sw: 'CODESYS 3.5', lang: 'Structured Text', io: bitAt, code: c => iec(c, bitAt),
    how: () => ['Add a Structured Text program named TrafficLight.', 'Put everything down to the last END_VAR in the upper pane and the rest in the lower pane.', 'Match the addresses to your I/O mapping and add the program to a task of about 20 ms.'] },
  { id: 'ls', maker: 'LS Electric', model: 'XGI, XGR', sw: 'XG5000', lang: 'Structured Text', io: loc(i => `%IX0.0.${i}`, i => `%QX0.1.${i}`), code: c => body(c) + '\n',
    how: () => ['Add an ST program.', 'Create global variables with the I/O names on the addresses below. They assume inputs in slot 0 and outputs in slot 1.', vars(), 'Paste the code, build and write to the PLC.'] },
  { id: 'openplc', maker: 'OpenPLC', model: 'Raspberry Pi, Arduino', sw: 'OpenPLC', lang: 'Structured Text', io: bitAt,
    code: c => iec(c, bitAt) + `END_PROGRAM

CONFIGURATION Config0
  RESOURCE Res0 ON PLC
    TASK Main(INTERVAL := T#20ms, PRIORITY := 0);
    PROGRAM Inst0 WITH Main : TrafficLight;
  END_RESOURCE
END_CONFIGURATION
`,
    how: () => ['In OpenPLC Editor 4, create a Structured Text program named TrafficLight and add the variables with the addresses below. Paste the part from Run := to the last line before END_PROGRAM.', 'Choose your board or runtime, and change the addresses to the ones the editor lists for your pins.', 'The full file is for the older Runtime 3 web page (Programs, then upload). On a Raspberry Pi there, start the inputs at %IX0.2, because the first two input pins are always pulled ON.'] },
  { id: 'other', maker: 'Other brand', model: 'Any other PLC', sw: 'your PLC software', lang: 'Structured Text', io: loc(i => `Your input ${i + 1}`, i => `Your output ${i + 1}`), code: c => body(c, { pulse: 'Clock_100ms' }) + '\n',
    how: () => ['Connect the I/O names to your own inputs and outputs.', vars({ pulse: 1 }), 'Replace Clock_100ms with your PLC\'s 100 ms clock bit: on for 50 ms, off for 50 ms. Almost every PLC has one.', 'It uses no timer blocks, so it suits brands such as Keyence, Panasonic, Fatek and Omron CP or CJ. Keep the scan time under 50 ms.'] },
];
// ---------- Ladder diagrams ----------
// family: ab = timer reset with RES; the rest restart the step timer through its input, and test LastStep so only one step change happens per scan.
const TMR = { StepTmr: 'T0', NS_Gap: 'T1', EW_Gap: 'T2', Flash: 'T3' };
const DEV = { ...TMR, StepNo: 'D0', LastStep: 'D1', Run: 'M0', EW_Call: 'M1', PedReq: 'M2', PedClear: 'M3' };
const FAM = { logix: 'ab', slc: 'ab', s7: 's7', fx5: 'fx', fx3: 'fx', delta: 'delta' };
const ALWAYS = { fx5: 'SM400', fx3: 'M8000', delta: 'M1000' };
const fam = p => FAM[p.id] || 'iec';

// Returns [comment, rung text]. Times are milliseconds here; label() shows them in each brand's units.
function ladderIEC(c, always) {
  const A = 'StepTmr.ET', at = (n, s) => `EQU(LastStep,${n})GEQ(${A},${s * 1000})`, go = n => `MOV(${n},StepNo)`;
  return [
    ['Start and Stop', '[XIC(Start_PB),XIC(Run)]XIC(Stop_PB)OTE(Run)'],
    ['Step timer: restarts whenever the step changes', `XIC(Run)EQU(StepNo,LastStep)TON(StepTmr,${limit(c) * 1000})`],
    ['Remember the step for this scan', `${always ? 'XIC(AlwaysOn)' : ''}MOV(StepNo,LastStep)`],
    ['North-South: time since the last car', `XIO(NS_Car)TON(NS_Gap,${c.gap * 1000})`],
    ['East-West: time since the last car', `XIO(EW_Car)TON(EW_Gap,${c.gap * 1000})`],
    ['Remember a waiting East-West car', '[XIC(EW_Car),XIC(EW_Call)]XIC(Run)XIO(EW_Green)OTE(EW_Call)'],
    ['Remember the pedestrian button', '[XIC(Ped_PB),XIC(PedReq)]XIC(Run)XIO(Walk)OTE(PedReq)'],
    ['All red, then North-South green', at(0, c.red) + go(1)],
    ['North-South green, then yellow', `${at(1, c.gMin)}[XIC(EW_Call),XIC(PedReq)][XIC(NS_Gap.Q),GEQ(${A},${c.gMax * 1000})]${go(2)}`],
    ['North-South yellow, then all red', at(2, c.yel) + go(3)],
    ['All red, then East-West green if a car is waiting', `${at(3, c.red)}XIC(EW_Call)${go(4)}`],
    ['All red, then Walk if only a pedestrian is waiting', `${at(3, c.red)}XIO(EW_Call)XIC(PedReq)${go(7)}`],
    ['All red, then back to North-South if nobody is waiting', `${at(3, c.red)}XIO(EW_Call)XIO(PedReq)${go(1)}`],
    ['East-West green, then yellow', `${at(4, c.gMin)}[XIC(EW_Gap.Q),GEQ(${A},${c.gMax * 1000})]${go(5)}`],
    ['East-West yellow, then all red', at(5, c.yel) + go(6)],
    ['All red, then Walk if a pedestrian is waiting', `${at(6, c.red)}XIC(PedReq)${go(7)}`],
    ['All red, then North-South green', `${at(6, c.red)}XIO(PedReq)${go(1)}`],
    ["Walk, then flashing Don't Walk", at(7, c.walk) + go(8)],
    ["Flashing Don't Walk, then all red", at(8, c.clr) + go(0)],
    ['Stopped or invalid step: all red', `[XIO(Run),LES(StepNo,0),GRT(StepNo,8)]${go(0)}`],
    ...LAMPS('ET'),
    ['Flash timer', 'XIC(PedClear)XIO(Flash.Q)TON(Flash,1000)'],
    ["Don't Walk, flashing while pedestrians finish", 'XIO(Walk)[XIO(PedClear),LES(Flash.ET,500)]OTE(DontWalk)'],
  ];
}
const LAMPS = () => [['North-South green', 'EQU(StepNo,1)OTE(NS_Green)'], ['North-South yellow', 'EQU(StepNo,2)OTE(NS_Yellow)'],
  ['East-West green', 'EQU(StepNo,4)OTE(EW_Green)'], ['East-West yellow', 'EQU(StepNo,5)OTE(EW_Yellow)'],
  ['North-South red', 'XIO(NS_Green)XIO(NS_Yellow)OTE(NS_Red)'], ['East-West red', 'XIO(EW_Green)XIO(EW_Yellow)OTE(EW_Red)'],
  ['Walk', 'EQU(StepNo,7)OTE(Walk)'], ["Flashing Don't Walk period", 'EQU(StepNo,8)OTE(PedClear)']];
const AB_NOTES = ['Start and Stop', 'Step timer', 'North-South: time since the last car', 'East-West: time since the last car', 'Remember a waiting East-West car', 'Remember the pedestrian button',
  'Stopped or invalid step: all red', 'All red, then North-South green', 'North-South green, then yellow', 'North-South yellow, then all red', 'All red, then East-West green if a car is waiting', 'All red, then Walk if a pedestrian is waiting',
  'All red, then back to North-South', 'East-West green, then yellow', 'East-West yellow, then all red', 'All red, then Walk if a pedestrian is waiting', 'All red, then North-South green', "Walk, then flashing Don't Walk", "Flashing Don't Walk, then all red",
  ...LAMPS().map(x => x[0]), 'Flash timer', "Don't Walk, flashing while pedestrians finish"];

function rungs(p, c) {
  if (fam(p) !== 'ab') return ladderIEC(c, ALWAYS[p.id]);
  const ms = { StepTmr: limit(c) * 1000, NS_Gap: c.gap * 1000, EW_Gap: c.gap * 1000, Flash: 1000 };
  return ladder(c, 1000).trim().split('\n').map((t, i) => [AB_NOTES[i], t.replace(/;$/, '').replace(/TON\((\w+),\?,\?\)/, (m, n) => `TON(${n},${ms[n]})`)]);
}
// Rung text -> tree: array = series; {op,a} = instruction; {br:[...]} = parallel branches
function parseRung(s) {
  let i = 0;
  const series = () => {
    const q = [];
    while (i < s.length && s[i] !== ',' && s[i] !== ']') {
      if (s[i] === '[') { const br = []; do { i++; br.push(series()); } while (s[i] === ','); i++; q.push({ br }); }
      else { const m = /^(\w+)\(([^)]*)\)/.exec(s.slice(i)); i += m[0].length; q.push({ op: m[1], a: m[2].split(',') }); }
    }
    return q;
  };
  return series();
}
// Address shown for a name on this PLC ('' when the name is used on its own)
function addr(p, n) {
  if (n === 'AlwaysOn') return ALWAYS[p.id];
  const k = NAMES.indexOf(n); if (k >= 0) return p.io(k);
  const [b, d] = n.split('.');
  if (p.id === 'slc') return SLC[b] + (d === 'DN' ? '/DN' : d ? '.' + d : '');
  return ALWAYS[p.id] ? DEV[b] : '';
}
// Text for one instruction: contacts and coils {name, sub}; boxes {title, l1, l2}
function label(p, e) {
  const f = fam(p), dev = f === 'fx' || f === 'delta', [x, y] = e.a;
  const time = ms => f === 'ab' ? String(p.id === 'slc' ? ms / 10 : +ms) : dev ? 'K' + ms / 100 : ms % 1000 ? `T#${ms}ms` : `T#${ms / 1000}s`;
  const word = n => /^\d+$/.test(n) ? (dev ? 'K' + n : n) : dev ? `${addr(p, n)} ${n.split('.')[0]}` : p.id === 'slc' ? addr(p, n) : f === 's7' ? '#' + n : n;
  if (/XI|OTE/.test(e.op)) return { name: dev ? x.split('.')[0] : x, sub: addr(p, x) };
  if (e.op === 'RES') return { name: x, sub: addr(p, x), tag: 'RES' };
  if (e.op === 'TON') return { title: f === 'fx' ? 'OUT (100 ms timer)' : f === 'delta' ? 'TMR' : 'TON', l1: word(x), l2: (f === 'ab' ? 'Preset ' : dev ? '' : 'PT ') + time(y) };
  if (e.op === 'MOV') return { title: /iec|s7/.test(f) ? 'MOVE' : 'MOV', l1: word(x), l2: 'to ' + word(y) };
  const sym = { EQU: '=', GEQ: '>=', LES: '<', GRT: '>' }[e.op];
  const op = f === 'ab' ? e.op : f === 's7' ? 'CMP ' + (sym === '=' ? '==' : sym) : dev ? 'Compare ' + sym : { EQU: 'EQ', GEQ: 'GE', LES: 'LT', GRT: 'GT' }[e.op];
  return { title: op, l1: word(x), l2: /\.(ET|ACC)$/.test(x) ? time(y) : word(y) };
}
const ldNotes = p => {
  const v = vars({ int: p.id === 'm800' ? 'DINT' : undefined, ton: p.id === 's7' ? 'TON_TIME' : undefined });
  return {
    logix: ['Create the tags listed under Text code.', 'Instead of drawing the rungs, you can paste them from Text code, one line per rung.'],
    slc: ['Enter the rungs in this order in a ladder file.', 'Set all four timers to time base 0.01.'],
    s7: ['Create a function block TrafficLight with language LAD. Make the I/O names its inputs and outputs, and create the other names as static variables.', v, 'Call it in OB1 and connect the addresses shown on the diagram.'],
    fx5: ['Enter the rungs in a ladder program. Names under the symbols are the devices to type.', 'T0 to T3 are 100 ms timers, so K10 means 1 second. SM400 is always ON.'],
    fx3: ['Enter the rungs in a ladder program. Names under the symbols are the devices to type.', 'T0 to T3 are 100 ms timers, so K10 means 1 second. M8000 is always ON.'],
    delta: ['Enter the rungs in a ladder program in ISPSoft or WPLSoft. Names under the symbols are the devices to type.', 'T0 to T3 are 100 ms timers, so K10 means 1 second. M1000 is always ON. These devices are for DVP; AS and AH use different special bits.'],
    openplc: ['Create a Ladder (LD) program in OpenPLC Editor and give the I/O variables the locations shown.', v],
    other: ['Use this for any PLC with ladder, even one without Structured Text. Put your own addresses in place of the example names.', v, 'If your PLC counts timers in 0.1 s units, 1 second is a preset of 10.'],
  }[p.id] || [`Create a ladder program in ${p.sw} and enter the rungs in this order.`, v];
};

if (typeof module !== 'undefined') module.exports = { DEF, STEPS, INS, OUTS, NAMES, PLCS, makePLC, SLC, M8, limit, rungs, parseRung, label, addr, fam, ldNotes };
