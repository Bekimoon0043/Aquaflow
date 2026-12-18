# Stage 3 report: PCB layout of the seven boards

| | |
|---|---|
| Document ID | LCP-REL-S3 |
| Version | P2 |
| Date | 2026-12-18 |
| Responsible role | Hardware release engineer (AI-assisted, not reviewed) |
| Status | STAGE 3 COMPLETE, WAITING FOR THE PROJECT OWNER'S APPROVAL. Nothing is TESTED |
| Requirements | HW-121 to HW-140 |
| Related | 03_PCB_Design/KiCad/, 05_Engineering_Calcs/impedance.md, insulation.md, relay_fit.md, board_stack.json, 12_Documentation/P2_change_log.md part F, RE-10 section 6 |
| Revision history | P2: first issue |

## Result

All seven boards are placed and routed in KiCad 9.0.9. `kicad-cli pcb drc` with schematic parity reports **0 errors and 0 unconnected items on every board** (output below, verbatim). The remaining warnings are about silkscreen text only (text over copper, text over text, text near the edge). They do not change copper; they are cleaned up with the assembly drawings in Stage 4.

**A clean DRC does not mean a correct board.** It means the copper keeps the distances written into the rules, and every net of the schematic is connected. The areas listed under "What a person must check" were laid out by script and need an experienced layout engineer before any order.

There is still no Gerber file. Stage 4 makes the fabrication and assembly files.

| Board | Layers | Size (mm) | Parts placed | DRC errors | Unconnected | Warnings |
|---|---|---|---|---|---|---|
| A-C24R | 4 | 101 x 154 | 278 | 0 | 0 | silk_edge_clearance 11, silk_over_copper 14, silk_overlap 18 |
| A-C24T | 4 | 101 x 154 | 343 | 0 | 0 | silk_edge_clearance 1, silk_over_copper 12, silk_overlap 25 |
| A-C60R | 4 | 171 x 154 | 431 | 0 | 0 | silk_edge_clearance 26, silk_over_copper 17, silk_overlap 23 |
| A-C60T | 4 | 171 x 154 | 493 | 0 | 0 | silk_edge_clearance 3, silk_over_copper 5, silk_overlap 20 |
| B-C24 | 6 | 101 x 66 | 227 | 0 | 0 | silk_over_copper 15, silk_overlap 7 |
| B60 | 6 | 171 x 66 | 272 | 0 | 0 | silk_over_copper 16, silk_overlap 8 |
| C-LCBUS | 2 | 22 x 34 | 29 | 0 | 0 | silk_edge_clearance 11, silk_over_copper 3, silk_overlap 2 |

"Parts placed" includes test points, fiducials and mounting holes.

## How the layout is made

Everything is generated; nothing was drawn by hand. Change the Python files, then run `build_pcb.py <board>` in KiCad's Python.

| File in `tools/lcplc/pcb/` | Task |
|---|---|
| `footprints.py` | Project footprints from the maker drawings (relays, terminals, RJ45, plugs, the stacking connectors) |
| `engine.py` | Places the parts (fixed places from the placement plans and the housing, the rest by a placer that keeps every part in the area of its isolation domain), writes zones, keep-outs, net classes and custom rules |
| `boards.py`, `boards_a.py` | The seven boards: outlines, holes, connector places, domains, rules |
| `Router.java` | Own grid router (0.1 mm grid, negotiated congestion), class-to-class clearances, plane connections |
| `route.py` | Zone fill and DRC through KiCad |
| `drc_all.py` | `kicad-cli pcb drc` on all boards, as below |
| `mech.py` | Board stack against the housing; STEP files |
| `shots.py` | The layer pictures |

A third-party autorouter was downloaded but **not used**: running it was refused by the session's safety check, so the router was written for this project.

## Stackup and rules

| Board | Stack the PCB maker must build (PROPOSED) |
|---|---|
| A (A-C24R, A-C24T, A-C60R, A-C60T) | 4 layers, 1.6 mm FR-4 Tg 170. Outer copper 70 um (2 oz) for the relay commons and 24 V outputs, inner 35 um. L1 parts and routing, L2 earth plane M (and the input-group returns under the inputs), L3 routing and the load supplies of the T variants, L4 parts and routing |
| B (B-C24, B60) | 6 layers, 1.6 mm, stack JLC06161H-3313 of the PCB maker (L1 signal, L2 earth, L3 signal, L4 supply, L5 earth, L6 signal). The maker must confirm the values for its Tg 170 laminate |
| C (C-LCBUS) | 2 layers, 1.6 mm FR-4 Tg 170, 35 um. Back side earth plane |

**Ethernet:** 100 ohm differential pairs, 0.14 mm track and 0.25 mm gap on L1 / L6 against L2 / L5: 99.8 ohm (CALC, field solver, [impedance.md](../05_Engineering_Calcs/impedance.md)). Width and gap are written as fixed tracks; the pairs keep 0.4 mm from pours.

**Net classes** (every board has its own set; widths and the clearance inside a class are in the `.kicad_pro`):

| Group of the master prompt | KiCad classes |
|---|---|
| Mains | AC1, AC2, AC3 (2.0 mm tracks, 3.0 mm clearance) |
| Relay contacts | RL1 to RL6 (1.5 mm; commons 2.4 mm, relay_fit.md) |
| 24 V power | P24, SW, SUP, VL, OUT, FSW, FSUP, PWR |
| Isolated field | DI1 to DI5 (inputs), FLD (transistor field), P60 / P61 (ports), FE |
| Logic | Default, CLK, COIL |
| Ethernet pairs | ETH |
| CAN | CAN (board C; on boards A and B only the logic side of the transceiver exists) |

**Distances between isolation domains** come from `calc/insulation.py` and are written as custom rules in each `.kicad_dru` (17 rules on A-C60R). The values are used as clearance, so on a flat surface they also give the creepage:

| Between | mm |
|---|---|
| Mains or relay contacts and anything else (reinforced) | 6.3 |
| Mains and protective earth FE (basic) | 2.98 |
| Relay groups among each other | 2.95 |
| Inputs, transistor field and logic (functional, isolator land pattern) | 3.5 |
| Ports and logic | 4.0 |
| Input groups among each other, port 1 and port 2 | 1.3 (see open items) |

Slots: the relay boards have milled slots between coil and contact pins of every relay (in the board outline). Keep-outs: the band beside PS1 on all layers, the area of the screw heads, the load-supply layer under the field section.

## Stage 3 tasks

| Task | State |
|---|---|
| 1. Outlines, holes, connectors from DWG-C24-01 / DWG-C60-01; board STEP; collision check | Done. Check output below. Some part heights are NOT VERIFIED (no 3D model from the maker) |
| 2. Stackup and rules; Ethernet from the maker's stack; net classes; clearance and creepage from insulation.py | Done, see above. The maker's own calculator was not run (interactive page); a field solver with the maker's stack values was used |
| 3. Placement with real footprints, keep-outs, isolation gaps | Done. Placement plans of Stage 1 were followed; the differences are listed below |
| 4. Routing | Done on all boards. The areas for human review are listed below |
| 5. DRC zero errors, zero unconnected | Done, output below |
| 6. Copper and vias under eFuses, high-side drivers, MOSFETs | Done as solid copper areas from their supply and output pins, the exposed pads with vias. Not compared pin by pin with each data sheet's layout example: human review |

## Errors found and corrected during the layout

The full list with file and line is in [P2_change_log.md](../12_Documentation/P2_change_log.md), part F. The most important:

| Found | Correction |
|---|---|
| Relay terminals: the round pads used in relay_fit.py were smaller than the real oval pads; 2.75 mm instead of 2.95 mm at the terminals | Real pad shapes in the calculation, common track ends 0.25 mm off the pin |
| The C60 input section could not be routed (thousands of conflicts) | New arrangement: half of each group on each side, the common return of each group as copper on L2 under the group, 0.2 mm input tracks |
| Rear input ICs of the C60R stood on the courtyard of PS1, one IC on the mounting hole H1 | Moved |
| The series resistors on the rear stood 0.9 mm from the terminals of the next input group (1.3 mm needed) | Moved; filter capacitors kept away from the terminal row |
| C60R analog drivers had no room inside the 4 mm port isolation | U80, U81, Q80, Q81 moved into the logic area |
| The piece of earth plane under the analog part of the C60R is joined to the rest by a 2.4 mm strip that does not fill | Its earth pins are joined by tracks |
| Ground pour of board C split in two | Back layer kept free for the earth plane |

## Differences from the Stage 1 placement plans and drawings

These must be carried into the placement plans, the PDF and the 3D model in Stage 4 (the KiCad boards are now the master):

1. Relay rows moved 2.5 mm; X20 moved (C24R).
2. LED field at 4.0 mm pitch on the C24, as in the housing model.
3. Board C: J62 and J63 are on the other sides than in the plan; J40 pin 1 at (13.3, 10.65).
4. C60R: analog drivers in the logic area; C60 input arrangement as above.
5. Input groups 1.3 mm apart instead of 4 mm; the 3 mm slot between groups is not made.

## Open items

1. **Input group distance.** The plan asked for 4 mm between input groups. The 3.5 mm terminals give 1.4 mm from pad to pad. For 30 V functional insulation 1.25 mm is enough (CALC, insulation.md), so the layout uses 1.3 mm. The owner's promise "groups isolated from each other" holds only at that level. No decision is needed unless a higher group-to-group test voltage is promised.
2. **USB-C socket USB4235** is designed for a 1.0 mm board; our board is 1.6 mm. Its pins must be checked with the maker (or another socket chosen) before ordering.
3. **Height of the DMCV plug:** 10 mm in the model, 13.3 mm possible with the plug inserted (data sheet). The housing clearance above it must be checked.
4. **Land patterns NOT VERIFIED** against the maker drawing: Samtec FW / CLP stacking pair, Phoenix MSTBVA / MCV headers. They were drawn from the KiCad library or from the order code rules.
5. **Part heights NOT VERIFIED** (no maker 3D model; 10 mm or a stated value assumed): F1, F2, J63, U53, U55 to U59.
6. **Stack and Tg 170** must be confirmed by the PCB maker (Ethernet impedance depends on it).
7. **Contact vias** on the relay commons: 2.4 mm pad, 1.4 mm drill (PROPOSED) for 8 A; the current per via is not calculated.
8. Silkscreen warnings: to be cleaned up with the assembly drawings (Stage 4).
9. Open items of the Stage 2 report stay open (availability, order codes, data sheets not opened, `.ioc` not opened in CubeMX).

## What a person must check

The layout was made by script. These areas follow the makers' layout guidelines as far as the script could, and **must be reviewed by an experienced layout engineer** before any order:

- **Ethernet:** pairs, 49.9 ohm terminations, magnetics inside the Taoglas jack, the earth termination of the jack, length matching inside each pair (not checked), the KSZ8863 layout checklist.
- **Switching regulators** (U5, U6, U89): input capacitor loop, switch node size, feedback track, against the TI layout example.
- **Isolation gaps:** every isolator, the PS1 band, the port isolation, relay coil-to-contact slots, the input group gaps (open item 1).
- **Mains and relay-contact copper:** widths, distances, the 70 um copper, the vias of the commons.
- **STM32H563:** decoupling capacitors at every supply pin, VCAP, the 25 MHz and 32.768 kHz crystals and their earth guard.
- **Heat:** copper areas and vias under the eFuses, high-side drivers and MOSFETs against each data sheet.
- **Board stack and housing:** the STEP files are blocks at the outline and height of each part, not the makers' 3D models.

## Layer pictures

Every copper layer and both assembly sides of every board, 200 dpi (board C 400 dpi), in [release/stage3_layers/](stage3_layers/):

- [A-C24R_B_Cu.png](stage3_layers/A-C24R_B_Cu.png)
- [A-C24R_B_assembly.png](stage3_layers/A-C24R_B_assembly.png)
- [A-C24R_F_Cu.png](stage3_layers/A-C24R_F_Cu.png)
- [A-C24R_F_assembly.png](stage3_layers/A-C24R_F_assembly.png)
- [A-C24R_In1_Cu.png](stage3_layers/A-C24R_In1_Cu.png)
- [A-C24R_In2_Cu.png](stage3_layers/A-C24R_In2_Cu.png)
- [A-C24T_B_Cu.png](stage3_layers/A-C24T_B_Cu.png)
- [A-C24T_B_assembly.png](stage3_layers/A-C24T_B_assembly.png)
- [A-C24T_F_Cu.png](stage3_layers/A-C24T_F_Cu.png)
- [A-C24T_F_assembly.png](stage3_layers/A-C24T_F_assembly.png)
- [A-C24T_In1_Cu.png](stage3_layers/A-C24T_In1_Cu.png)
- [A-C24T_In2_Cu.png](stage3_layers/A-C24T_In2_Cu.png)
- [A-C60R_B_Cu.png](stage3_layers/A-C60R_B_Cu.png)
- [A-C60R_B_assembly.png](stage3_layers/A-C60R_B_assembly.png)
- [A-C60R_F_Cu.png](stage3_layers/A-C60R_F_Cu.png)
- [A-C60R_F_assembly.png](stage3_layers/A-C60R_F_assembly.png)
- [A-C60R_In1_Cu.png](stage3_layers/A-C60R_In1_Cu.png)
- [A-C60R_In2_Cu.png](stage3_layers/A-C60R_In2_Cu.png)
- [A-C60T_B_Cu.png](stage3_layers/A-C60T_B_Cu.png)
- [A-C60T_B_assembly.png](stage3_layers/A-C60T_B_assembly.png)
- [A-C60T_F_Cu.png](stage3_layers/A-C60T_F_Cu.png)
- [A-C60T_F_assembly.png](stage3_layers/A-C60T_F_assembly.png)
- [A-C60T_In1_Cu.png](stage3_layers/A-C60T_In1_Cu.png)
- [A-C60T_In2_Cu.png](stage3_layers/A-C60T_In2_Cu.png)
- [B-C24_B_Cu.png](stage3_layers/B-C24_B_Cu.png)
- [B-C24_B_assembly.png](stage3_layers/B-C24_B_assembly.png)
- [B-C24_F_Cu.png](stage3_layers/B-C24_F_Cu.png)
- [B-C24_F_assembly.png](stage3_layers/B-C24_F_assembly.png)
- [B-C24_In1_Cu.png](stage3_layers/B-C24_In1_Cu.png)
- [B-C24_In2_Cu.png](stage3_layers/B-C24_In2_Cu.png)
- [B-C24_In3_Cu.png](stage3_layers/B-C24_In3_Cu.png)
- [B-C24_In4_Cu.png](stage3_layers/B-C24_In4_Cu.png)
- [B60_B_Cu.png](stage3_layers/B60_B_Cu.png)
- [B60_B_assembly.png](stage3_layers/B60_B_assembly.png)
- [B60_F_Cu.png](stage3_layers/B60_F_Cu.png)
- [B60_F_assembly.png](stage3_layers/B60_F_assembly.png)
- [B60_In1_Cu.png](stage3_layers/B60_In1_Cu.png)
- [B60_In2_Cu.png](stage3_layers/B60_In2_Cu.png)
- [B60_In3_Cu.png](stage3_layers/B60_In3_Cu.png)
- [B60_In4_Cu.png](stage3_layers/B60_In4_Cu.png)
- [C-LCBUS_B_Cu.png](stage3_layers/C-LCBUS_B_Cu.png)
- [C-LCBUS_B_assembly.png](stage3_layers/C-LCBUS_B_assembly.png)
- [C-LCBUS_F_Cu.png](stage3_layers/C-LCBUS_F_Cu.png)
- [C-LCBUS_F_assembly.png](stage3_layers/C-LCBUS_F_assembly.png)

## Check results, verbatim

### DRC of all boards: `python drc_all.py` (tools/lcplc/pcb)

```
== A-C24R
   $ kicad-cli pcb drc --format report --severity-all --schematic-parity -o export\A-C24R\A-C24R_DRC.rpt A-C24R\A-C24R.kicad_pcb
   | Found 43 violations
   | Found 0 unconnected items
   | Found 0 schematic parity issues
   | Saved DRC Report to C:\Users\user\Documents\aquaflow\LuxuryCon-PLC\03_PCB_Design\KiCad\export\A-C24R\A-C24R_DRC.rpt
   rpt: ** Drc report for A-C24R.kicad_pcb **
   rpt: ** Created on 2026-12-18T13:22:33+0300 **
   rpt: ** Report includes: Errors, Warnings, Exclusions **
   rpt: ** Found 43 DRC violations **
   rpt: ** Found 0 unconnected pads **
   rpt: ** Found 0 Footprint errors **
   rpt: ** End of Report **
   A-C24R: errors 0, unconnected 0, warnings {'silk_edge_clearance': 11, 'silk_over_copper': 14, 'silk_overlap': 18}, parity none
== A-C24T
   $ kicad-cli pcb drc --format report --severity-all --schematic-parity -o export\A-C24T\A-C24T_DRC.rpt A-C24T\A-C24T.kicad_pcb
   | Found 38 violations
   | Found 0 unconnected items
   | Found 0 schematic parity issues
   | Saved DRC Report to C:\Users\user\Documents\aquaflow\LuxuryCon-PLC\03_PCB_Design\KiCad\export\A-C24T\A-C24T_DRC.rpt
   rpt: ** Drc report for A-C24T.kicad_pcb **
   rpt: ** Created on 2026-12-18T13:22:53+0300 **
   rpt: ** Report includes: Errors, Warnings, Exclusions **
   rpt: ** Found 38 DRC violations **
   rpt: ** Found 0 unconnected pads **
   rpt: ** Found 0 Footprint errors **
   rpt: ** End of Report **
   A-C24T: errors 0, unconnected 0, warnings {'silk_edge_clearance': 1, 'silk_over_copper': 12, 'silk_overlap': 25}, parity none
== A-C60R
   $ kicad-cli pcb drc --format report --severity-all --schematic-parity -o export\A-C60R\A-C60R_DRC.rpt A-C60R\A-C60R.kicad_pcb
   | Found 66 violations
   | Found 0 unconnected items
   | Found 0 schematic parity issues
   | Saved DRC Report to C:\Users\user\Documents\aquaflow\LuxuryCon-PLC\03_PCB_Design\KiCad\export\A-C60R\A-C60R_DRC.rpt
   rpt: ** Drc report for A-C60R.kicad_pcb **
   rpt: ** Created on 2026-12-18T13:23:27+0300 **
   rpt: ** Report includes: Errors, Warnings, Exclusions **
   rpt: ** Found 66 DRC violations **
   rpt: ** Found 0 unconnected pads **
   rpt: ** Found 0 Footprint errors **
   rpt: ** End of Report **
   A-C60R: errors 0, unconnected 0, warnings {'silk_edge_clearance': 26, 'silk_over_copper': 17, 'silk_overlap': 23}, parity none
== A-C60T
   $ kicad-cli pcb drc --format report --severity-all --schematic-parity -o export\A-C60T\A-C60T_DRC.rpt A-C60T\A-C60T.kicad_pcb
   | Found 28 violations
   | Found 0 unconnected items
   | Found 0 schematic parity issues
   | Saved DRC Report to C:\Users\user\Documents\aquaflow\LuxuryCon-PLC\03_PCB_Design\KiCad\export\A-C60T\A-C60T_DRC.rpt
   rpt: ** Drc report for A-C60T.kicad_pcb **
   rpt: ** Created on 2026-12-18T13:24:01+0300 **
   rpt: ** Report includes: Errors, Warnings, Exclusions **
   rpt: ** Found 28 DRC violations **
   rpt: ** Found 0 unconnected pads **
   rpt: ** Found 0 Footprint errors **
   rpt: ** End of Report **
   A-C60T: errors 0, unconnected 0, warnings {'silk_edge_clearance': 3, 'silk_over_copper': 5, 'silk_overlap': 20}, parity none
== B-C24
   $ kicad-cli pcb drc --format report --severity-all --schematic-parity -o export\B-C24\B-C24_DRC.rpt B-C24\B-C24.kicad_pcb
   | Found 22 violations
   | Found 0 unconnected items
   | Found 0 schematic parity issues
   | Saved DRC Report to C:\Users\user\Documents\aquaflow\LuxuryCon-PLC\03_PCB_Design\KiCad\export\B-C24\B-C24_DRC.rpt
   rpt: ** Drc report for B-C24.kicad_pcb **
   rpt: ** Created on 2026-12-18T13:24:24+0300 **
   rpt: ** Report includes: Errors, Warnings, Exclusions **
   rpt: ** Found 22 DRC violations **
   rpt: ** Found 0 unconnected pads **
   rpt: ** Found 0 Footprint errors **
   rpt: ** End of Report **
   B-C24: errors 0, unconnected 0, warnings {'silk_over_copper': 15, 'silk_overlap': 7}, parity none
== B60
   $ kicad-cli pcb drc --format report --severity-all --schematic-parity -o export\B60\B60_DRC.rpt B60\B60.kicad_pcb
   | Found 24 violations
   | Found 0 unconnected items
   | Found 0 schematic parity issues
   | Saved DRC Report to C:\Users\user\Documents\aquaflow\LuxuryCon-PLC\03_PCB_Design\KiCad\export\B60\B60_DRC.rpt
   rpt: ** Drc report for B60.kicad_pcb **
   rpt: ** Created on 2026-12-18T13:24:35+0300 **
   rpt: ** Report includes: Errors, Warnings, Exclusions **
   rpt: ** Found 24 DRC violations **
   rpt: ** Found 0 unconnected pads **
   rpt: ** Found 0 Footprint errors **
   rpt: ** End of Report **
   B60: errors 0, unconnected 0, warnings {'silk_over_copper': 16, 'silk_overlap': 8}, parity none
== C-LCBUS
   $ kicad-cli pcb drc --format report --severity-all --schematic-parity -o export\C-LCBUS\C-LCBUS_DRC.rpt C-LCBUS\C-LCBUS.kicad_pcb
   | Found 16 violations
   | Found 0 unconnected items
   | Found 0 schematic parity issues
   | Saved DRC Report to C:\Users\user\Documents\aquaflow\LuxuryCon-PLC\03_PCB_Design\KiCad\export\C-LCBUS\C-LCBUS_DRC.rpt
   rpt: ** Drc report for C-LCBUS.kicad_pcb **
   rpt: ** Created on 2026-12-18T13:24:45+0300 **
   rpt: ** Report includes: Errors, Warnings, Exclusions **
   rpt: ** Found 16 DRC violations **
   rpt: ** Found 0 unconnected pads **
   rpt: ** Found 0 Footprint errors **
   rpt: ** End of Report **
   C-LCBUS: errors 0, unconnected 0, warnings {'silk_edge_clearance': 11, 'silk_over_copper': 3, 'silk_overlap': 2}, parity none
RESULT: all boards: 0 errors, 0 unconnected
```

### Board stack and housing: `mech.py` in KiCad's Python

```
     heights not verified: ['F1 NOT VERIFIED: no model, 10 mm assumed']
ok   A-C24R | J60 and J61 of both boards in line | 0.00 / 0.00 mm off | 0
ok   A-C24R | Highest part of board A under board B | 4.0 mm (L2) | 8 mm or less
ok   A-C24R | Smallest space between a part of A and a part or pin of B | 6.5 mm (L1 / U10) | 0.5 mm or more
ok   A-C24R | Highest part on the front of board B | 17.0 mm (X2) | 17.4 mm to the housing front
ok   A-C24R | Highest part on the front of board A beside board B | 12.0 mm | 28.5 mm
ok   A-C24R | Deepest part on the rear of board A | 25.0 mm (C11) | 45 mm or less
     tallest under B: [(4.0, 'L2'), (4.0, 'L1'), (2.5, 'C77'), (2.5, 'C76'), (2.5, 'C73')]
     heights not verified: ['F2 NOT VERIFIED: no model, 10 mm assumed', 'J63 NOT VERIFIED: no model, 10 mm assumed', 'U53 NOT VERIFIED: no model, 10 mm assumed', 'U55 NOT VERIFIED: no model, 10 mm assumed']
ok   A-C24T | J60 and J61 of both boards in line | 0.00 / 0.00 mm off | 0
ok   A-C24T | Highest part of board A under board B | 4.0 mm (L2) | 8 mm or less
ok   A-C24T | Smallest space between a part of A and a part or pin of B | 6.0 mm (L2 / X2) | 0.5 mm or more
ok   A-C24T | Highest part on the front of board B | 17.0 mm (X2) | 17.4 mm to the housing front
ok   A-C24T | Highest part on the front of board A beside board B | 12.0 mm | 28.5 mm
ok   A-C24T | Deepest part on the rear of board A | 25.0 mm (C11) | 45 mm or less
     tallest under B: [(4.0, 'L2'), (4.0, 'L1'), (2.5, 'C77'), (2.5, 'C76'), (2.5, 'C73')]
     heights not verified: ['F1 NOT VERIFIED: no model, 10 mm assumed', 'J63 NOT VERIFIED: no model, 10 mm assumed']
ok   A-C60R | J60 and J61 of both boards in line | 0.00 / 0.00 mm off | 0
ok   A-C60R | Highest part of board A under board B | 4.0 mm (L2) | 8 mm or less
ok   A-C60R | Smallest space between a part of A and a part or pin of B | 6.8 mm (PS1 / X51) | 0.5 mm or more
ok   A-C60R | Highest part on the front of board B | 17.0 mm (X2) | 17.4 mm to the housing front
ok   A-C60R | Highest part on the front of board A beside board B | 12.0 mm | 28.5 mm
ok   A-C60R | Deepest part on the rear of board A | 29.5 mm (PS1) | 45 mm or less
     tallest under B: [(4.0, 'L2'), (4.0, 'L1'), (2.5, 'C77'), (2.5, 'C76'), (2.5, 'C73')]
     heights not verified: ['F2 NOT VERIFIED: no model, 10 mm assumed', 'J63 NOT VERIFIED: no model, 10 mm assumed', 'U53 NOT VERIFIED: no model, 10 mm assumed', 'U55 NOT VERIFIED: no model, 10 mm assumed', 'U56 NOT VERIFIED: no model, 10 mm assumed', 'U57 NOT VERIFIED: no model, 10 mm assumed', 'U58 NOT VERIFIED: no model, 10 mm assumed', 'U59 NOT VERIFIED: no model, 10 mm assumed']
ok   A-C60T | J60 and J61 of both boards in line | 0.00 / 0.00 mm off | 0
ok   A-C60T | Highest part of board A under board B | 4.0 mm (L2) | 8 mm or less
ok   A-C60T | Smallest space between a part of A and a part or pin of B | 6.2 mm (L2 / U13) | 0.5 mm or more
ok   A-C60T | Highest part on the front of board B | 17.0 mm (X2) | 17.4 mm to the housing front
ok   A-C60T | Highest part on the front of board A beside board B | 12.0 mm | 28.5 mm
ok   A-C60T | Deepest part on the rear of board A | 25.0 mm (C11) | 45 mm or less
     tallest under B: [(4.0, 'L2'), (4.0, 'L1'), (2.5, 'C77'), (2.5, 'C76'), (2.5, 'C73')]
checks failed: 0
```

### Rebuild from source

For every board, the router input made again from the Python sources is identical to the input of the routed result (`_tmp/<board>.ok.in`), so `build_pcb.py <board>` gives the same board without routing again:

```
A-C24R same
A-C24T same
A-C60R same
A-C60T same (checked before the last router run was imported)
B-C24 same
B60 same
C-LCBUS same
```

### Release check: `python design_check.py` (tools/lcplc), exit code 0, last lines

```
ok   exit 0  calc/led.py
ok   exit 0  calc/power_thermal.py
ok   exit 0  calc/holdup.py
ok   exit 0  calc/analog.py
ok   exit 0  calc/pinplan.py
ok   exit 0  calc/timers.py
ok   exit 0  calc/inputs.py
ok   exit 0  calc/outputs.py
ok   exit 0  calc/fuses.py
ok   exit 0  calc/relay_fit.py
ok   exit 0  calc/insulation.py
ok   exit 0  calc/impedance.py
ok   exit 0  calc/schematic_values.py
ok   exit 0  calc/cost.py
ok   exit 0  kicad/build.py
ok   exit 0  compact_schematics.py
ok   exit 0  c60_schematics.py
ok   exit 0  compact_layout.py
ok   exit 0  c60_layout.py
ok   exit 0  compact_bom.py
ok   exit 0  c60_bom.py
ok   exit 0  compact_drawings.py
ok   exit 0  c60_drawings.py
ok   exit 0  pcb/drc_all.py
ok   exit 0  pcb/mech.py
ok   exit 0  build_docs.py
ok   exit 0  build_pdf_compact.py
ok   exit 0  build_pdf_c60.py
ok   exit 0  rfq_package.py

== active parts and connectors of the BOM: named in a schematic sheet / in a placement plan
LC-C24R: 63 designators; not in a sheet: none; not in a plan: none
LC-C24T: 59 designators; not in a sheet: none; not in a plan: none
LC-C60R: 103 designators; not in a sheet: none; not in a plan: none
LC-C60T: 79 designators; not in a sheet: none; not in a plan: none

== old P1 text in generated P2 files
41 files read, 0 hits

RESULT: steps and text check passed; read the designator list above
```

### Calculations

```
$ python calc/relay_fit.py

The search uses a 0.25 mm grid. It proves that there is room for the contact side. It is not a layout, and it does not route the low-voltage side: Stage 3 does.

unrouted: 0 | failed checks: 0

$ python calc/insulation.py   (result line)
**Result: 11 of 11 barriers have enough distance, measured in the plans or set as a layout rule.**

$ python calc/impedance.py

Method: 2D field of the cross-section, odd mode, 5 µm grid, solder mask and sloped track edges included. Effective dielectric constant 3.08. The maker's own calculator was NOT run: its page is interactive.

checks failed: 0
```

## Next

Stage 4 (fabrication and assembly files in `release/<board>_<rev>/`) starts only after approval.

| Approval | Name | Date |
|---|---|---|
| Stage 3 approved | | |

## Sources

- Phoenix Contact DMCV data sheet (height of the plug): https://docs.rs-online.com/03c1/0900766b813ac13a.pdf
- Phoenix Contact DMC data sheet: https://docs.rs-online.com/46e8/A700000011173654.pdf
- JLCPCB stack JLC06161H-3313: https://jlcpcb.com/impedance (READ 2026-12-18)
- JLCPCB impedance calculator guide (solder mask, etch factor): https://jlcpcb.com/help/article/User-Guide-to-the-JLCPCB-Impedance-Calculator (READ 2026-12-18)
