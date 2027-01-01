(* Start / Stop *)
Run := (_IO_EM_DI_00 OR Run) AND _IO_EM_DI_01;

(* Timers: the step timer restarts whenever the step changes *)
StepTmr(Run AND (StepNo = LastStep), T#60s);
LastStep := StepNo;
NS_Gap(NOT _IO_EM_DI_03, T#3s);
EW_Gap(NOT _IO_EM_DI_04, T#3s);

(* Remember requests until they are served *)
EW_Call := (_IO_EM_DI_04 OR EW_Call) AND Run AND NOT _IO_EM_DO_05;
PedReq := (_IO_EM_DI_02 OR PedReq) AND Run AND NOT _IO_EM_DO_06;

CASE StepNo OF
0: (* All red *)
  IF (StepTmr.ET >= T#2s) THEN StepNo := 1; END_IF;
1: (* North-South green *)
  IF (StepTmr.ET >= T#8s) AND (EW_Call OR PedReq) AND (NS_Gap.Q OR (StepTmr.ET >= T#20s)) THEN StepNo := 2; END_IF;
2: (* North-South yellow *)
  IF (StepTmr.ET >= T#4s) THEN StepNo := 3; END_IF;
3: (* All red, then choose who goes next *)
  IF (StepTmr.ET >= T#2s) THEN
    IF EW_Call THEN StepNo := 4;
    ELSIF PedReq THEN StepNo := 7;
    ELSE StepNo := 1;
    END_IF;
  END_IF;
4: (* East-West green *)
  IF (StepTmr.ET >= T#8s) AND (EW_Gap.Q OR (StepTmr.ET >= T#20s)) THEN StepNo := 5; END_IF;
5: (* East-West yellow *)
  IF (StepTmr.ET >= T#4s) THEN StepNo := 6; END_IF;
6: (* All red *)
  IF (StepTmr.ET >= T#2s) THEN
    IF PedReq THEN StepNo := 7;
    ELSE StepNo := 1;
    END_IF;
  END_IF;
7: (* _IO_EM_DO_06 *)
  IF (StepTmr.ET >= T#7s) THEN StepNo := 8; END_IF;
8: (* Flashing Dont _IO_EM_DO_06 *)
  IF (StepTmr.ET >= T#10s) THEN StepNo := 0; END_IF;
ELSE
  StepNo := 0;
END_CASE;

IF NOT Run THEN StepNo := 0; END_IF;

(* Lamps *)
_IO_EM_DO_02 := (StepNo = 1);
_IO_EM_DO_01 := (StepNo = 2);
_IO_EM_DO_05 := (StepNo = 4);
_IO_EM_DO_04 := (StepNo = 5);
_IO_EM_DO_00 := NOT (_IO_EM_DO_02 OR _IO_EM_DO_01);
_IO_EM_DO_03 := NOT (_IO_EM_DO_05 OR _IO_EM_DO_04);
_IO_EM_DO_06 := (StepNo = 7);
PedClear := (StepNo = 8);
Flash(PedClear AND NOT Flash.Q, T#1s);
_IO_EM_DO_07 := (NOT _IO_EM_DO_06) AND ((NOT PedClear) OR (Flash.ET < T#500ms));
