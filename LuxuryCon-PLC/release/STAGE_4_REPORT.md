# Stage 4 report: manufacturing and assembly files of the seven boards

| | |
|---|---|
| Document ID | LCP-REL-S4 |
| Version | P2 |
| Date | 2026-12-18 |
| Responsible role | Hardware release engineer (AI-assisted, not reviewed) |
| Status | STAGE 4 COMPLETE, WAITING FOR THE PROJECT OWNER'S APPROVAL. EVT prototype files: not released for production. Nothing is TESTED |
| Requirements | Master prompt section 7 (Stage 4); LCP-MFG-001 |
| Related | STAGE_3_REPORT.md, DECISIONS_PENDING.md (DP-16 to DP-19), 12_Documentation/P2_change_log.md part G, tools/lcplc/fab/ |
| Revision history | P2: first issue |

## Result

Every board now has a folder `release/<board>_P2/` with fabrication files, assembly files, drawings, notes and a STEP file. One script makes them from the KiCad files of Stage 3 and the schematic data: `python tools/lcplc/fab/release.py`. It ran with **131 checks passed, 0 failed**, and `fab/verify.py` finds the folders consistent (output below, verbatim).

**These files are for EVT prototypes.** The layout was made by script and has not been reviewed by a layout engineer (Stage 3 list "What a person must check"). Four owner decisions are open (DP-16 to DP-19). One of them (DP-19) is a manufacturability question about the copper of board A that a PCB maker must answer before the boards are made.

| Board | Used in | Layers | Size (mm) | BOM lines | Parts to fit: SMD top / bottom, THT top / bottom | DNP | Plated / non-plated holes, vias | Smallest track | Hidden-joint parts (X-ray) |
|---|---|---|---|---|---|---|---|---|---|
| A-C24R | LC-C24R | 4 | 101 x 154 | 83 | 123 / 96, 6 / 14 | none | 121 / 5, 447 | 0.20 mm | U1, U5, U6 |
| A-C24T | LC-C24T | 4 | 101 x 154 | 94 | 146 / 137, 8 / 6 | none | 122 / 7, 568 | 0.20 mm | Q3, U1, U2, U5, U53, U55, U56, U57, U6 |
| A-C60R | LC-C60R | 4 | 171 x 154 | 92 | 216 / 133, 7 / 31 | none | 253 / 7, 817 | 0.15 mm | U1, U2, U5, U6 |
| A-C60T | LC-C60T | 4 | 171 x 154 | 96 | 204 / 219, 14 / 5 | none | 217 / 8, 721 | 0.15 mm | Q3, U1, U2, U5, U53, U55, U56, U57, U58, U59, U6, U89 |
| B-C24 | LC-C24R, LC-C24T | 6 | 101 x 66 | 51 | 131 / 62, 3 / 0 | R212 | 30 / 13, 655 | 0.14 mm | U14 |
| B60 | LC-C60R, LC-C60T | 6 | 171 x 66 | 51 | 171 / 67, 3 / 0 | R212 | 30 / 13, 788 | 0.14 mm | U14 |
| C-LCBUS | all four | 2 | 22 x 34 | 11 | 12 / 0, 2 / 0 | none | 16 / 4, 30 | 0.25 mm | none |

## What is in each folder

| Path | Content |
|---|---|
| `fab/gerber/` | Gerber X2: every copper layer, solder mask, paste and silkscreen on both sides, outline (Edge_Cuts). Coordinates in mm from the lower left corner of the board |
| `fab/drill/` | Excellon drill files, plated (`-PTH.drl`) and non-plated (`-NPTH.drl`) apart, drill maps (SVG) and the drill report |
| `fab/<board>.d356` | IPC-D-356 netlist for the electrical test of the bare board |
| `fab/<board>_ODB.zip` | ODB++ (optional for the maker) |
| `fab/FAB-<board>-P2_fabrication_drawing.pdf` | Material, Tg, thickness, copper, stack, impedance control, ENIG, mask and silk colour, IPC-6012 Class 2, electrical test, holes, slots, smallest track, copper rules for the isolation gaps, drill maps |
| `fab/<board>_P2_fab.zip` | Everything of `fab/` in one file for the PCB order |
| `assembly/<board>_BOM.csv / .xlsx` | Line, quantity, refdes, value, description, manufacturer, MPN, second source, package, mounting, side, DNP, stock (snapshot), price (with source and date), lifecycle, RoHS, evidence |
| `assembly/<board>_CPL.csv` | Pick-and-place: designator, X, Y, side, rotation, value, package, mounting. Exactly the BOM parts without DNP |
| `assembly/ASM-<board>-P2_assembly_drawing.pdf` | Assembly notes, then the top and the bottom view with pad numbers and a filled dot at pad 1 of every part whose orientation matters |
| `assembly/ASN-<board>-P2_assembly_notes.md` | The same notes as text: IPC-A-610 Class 2, J-STD-001, no-clean flux, no washing, SPI, AOI, X-ray list, MSL, ESD, through-hole soldering, coating proposal and keep-outs, traceability, packing |
| `3d/<board>.step` | Board STEP (parts without a maker model are blocks of courtyard size and height, see Stage 3) |
| `PROGRAMMING.md` (B-C24, B60) | SWD through the TC2030 pads J50; the factory loads the bootloader and the production-test firmware only; writes the MAC address; must not load runtime, keys or lock the processor |
| `SHA256SUMS.txt` | Hash of every file of the folder |
| `release/products/<product>_assembly.step` | Board B on board A at 11.99 mm stack height, one per product. **Not in git** (78 MB); made again by `release.py` |

## Stage 4 tasks

| Task of the master prompt | State |
|---|---|
| Gerber X2, all layers with paste and outline | Done, file functions checked by the script |
| Excellon, plated and non-plated apart | Done |
| IPC-D-356, ODB++ | Done |
| Fab drawing: material, Tg, thickness, copper, stack with impedance control, ENIG, mask and silk colour, IPC-6012 Class 2, slots and cut-outs, electrical test | Done. The stack of board A and C is PROPOSED (maker's standard); board B uses the maker's published stack JLC06161H-3313 |
| BOM in the PCBA format with second source, stock and price with date, lifecycle, RoHS | Done. Stock: JLCPCB catalogue snapshot of 2026-12-17 for most lines. Price: recorded for only 1 to 6 lines per board, all others "Quote". Lifecycle and RoHS: NOT VERIFIED, to be checked by the buyer at quote. Nothing was invented |
| Pick-and-place matching the BOM exactly | Done, checked: same designators, same count, same side |
| Assembly drawings with polarity marks | Done: pad numbers and a dot at pad 1 |
| Assembly notes: IPC-A-610 Class 2, AOI, X-ray, no-clean, MSL, through-hole, torque | Done. Class 3 is DP-18. No torque at the assembler: there are no screws on the board assembly |
| Conformal coating proposal with keep-outs and cost | Done as DP-17 (acrylic to IPC-CC-830, keep-out list per board). Cost: quote, no price recorded |
| Programming: bootloader and test firmware through TC2030, what is written, what is not loaded | Done (`PROGRAMMING.md`). Source of the MAC addresses is DP-16 |
| Board STEP and assembly STEP | Done |

## Found and corrected in Stage 4

| Finding | What was done |
|---|---|
| **Narrow tracks in 70 um copper.** The PCB maker's copper-weight guide asks for tracks and gaps above 8 mil (0.203 mm) with 2 oz copper. A DRC with that rule on the four boards A found: all tracks and gaps are 0.20 mm or more, except 0.15 mm necks between pads in the input sections of A-C60R (120 pieces) and A-C60T (90 pieces) | Both boards were routed again with 0.20 mm. The router left **5 crossings on A-C60R and 3 on A-C60T** (output below). The Stage 3 boards were restored unchanged and the question goes to the owner as **DP-19**. The fabrication drawings of all boards A ask the maker to confirm in writing |
| The DNP field of the schematic holds "no", not an empty text | The first run read every part as DNP and wrote an empty pick-and-place file, and the check passed on 0 = 0. Fixed, and the check now fails on an empty list |
| Edge cut the right side of the SVG pictures in the PDF | The pictures are turned into PNG first |
| Thermal-via footprints were left out of the X-ray list (their vias count as plated holes) | Fixed |
| KiCad cannot write a STEP file of a board without a board body | The assembly STEP uses the real board A and places board B as a 3D model on it |

## Router output of the 0.20 mm attempt (verbatim, last lines)

```
== A-C60R
best score 5
   /di_c60/I3_3_IN - /di_c60/I3_3_S layer 0 at 81.0, 24.0
   /di_c60/I1_7_S - /di_c60/2M layer 0 at 45.3, 22.0
   /di_c60/I2_2_S - /di_c60/3M layer 0 at 60.6, 27.1
   /di_c60/I0_2_S - /di_c60/1M layer 0 at 29.3, 27.5
   /di_c60/I0_3_S - /di_c60/1M layer 0 at 35.9, 23.7
not finished by the router: [('conflict', '/di_c60/I3_3_IN'), ('conflict', '/di_c60/I3_3_S'), ('conflict', '/di_c60/I1_7_S'), ('conflict', '/di_c60/I2_2_S'), ('conflict', '/di_c60/I0_2_S'), ('conflict', '/di_c60/I0_3_S'), ('conflict', '/di_c60/1M'), ('conflict
   error tracks_crossing | Tracks crossing | Track [/di_c60/1M] on F.Cu, length 0.8485 mm @29.00,27.80 / Track [/di_c60/I0_2_S] on F.Cu, length 0.8485 mm @29.00,27.20
   error tracks_crossing | Tracks crossing | Track [/di_c60/I0_3_S] on F.Cu, length 0.9899 mm @35.50,24.00 / Track [/di_c60/1M] on F.Cu, length 1.2728 mm @35.30,23.00
   error tracks_crossing | Tracks crossing | Track [/di_c60/I3_3_IN] on F.Cu, length 0.9899 mm @80.60,23.60 / Track [/di_c60/I3_3_S] on F.Cu, length 1.8385 mm @80.00,24.80
   error tracks_crossing | Tracks crossing | Track [/di_c60/2M] on F.Cu, length 1.6000 mm @45.30,20.90 / Track [/di_c60/I1_7_S] on F.Cu, length 1.1000 mm @44.70,22.00
   error tracks_crossing | Tracks crossing | Track [/di_c60/I2_2_S] on F.Cu, length 1.1314 mm @60.20,26.70 / Track [/di_c60/3M] on F.Cu, length 1.6971 mm @60.00,27.50
A-C60R DRC {('error', 'tracks_crossing'): 5, ('warning', 'silk_edge_clearance'): 26, ('warning', 'silk_over_copper'): 17, ('warning', 'silk_overlap'): 23} unconnected 0 parity {}
== A-C60T
best score 3
   /di_c60/I2_3_IN - /di_c60/I2_3_S layer 0 at 65.5, 23.8
   /di_c60/I3_2_S - /di_c60/4M layer 0 at 76.2, 24.6
   /di_c60/I0_3_S - /di_c60/1M layer 0 at 35.3, 23.4
not finished by the router: [('conflict', '/di_c60/I2_3_IN'), ('conflict', '/di_c60/I2_3_S'), ('conflict', '/di_c60/I3_2_S'), ('conflict', '/di_c60/I0_3_S'), ('conflict', '/di_c60/1M'), ('conflict', '/di_c60/4M')]
   error tracks_crossing | Tracks crossing | Track [/di_c60/I3_2_S] on F.Cu, length 1.2000 mm @76.20,24.00 / Track [/di_c60/4M] on F.Cu, length 1.3000 mm @75.60,24.50
   error tracks_crossing | Tracks crossing | Track [/di_c60/1M] on F.Cu, length 1.5556 mm @34.80,22.80 / Track [/di_c60/I0_3_S] on F.Cu, length 1.2728 mm @34.80,23.80
   error tracks_crossing | Tracks crossing | Track [/di_c60/I2_3_S] on F.Cu, length 1.1314 mm @65.10,24.20 / Track [/di_c60/I2_3_IN] on F.Cu, length 0.9899 mm @65.10,23.40
A-C60T DRC {('error', 'tracks_crossing'): 3, ('warning', 'silk_edge_clearance'): 3, ('warning', 'silk_over_copper'): 5, ('warning', 'silk_overlap'): 20} unconnected 0 parity {}

[exited with code 0]
```

## Owner decisions opened in this stage

| ID | Question | Recommendation |
|---|---|---|
| DP-16 | Where the Ethernet MAC addresses come from | A. No layout change, and the addresses belong to LuxuryCon. |
| DP-17 | Conformal coating of the boards | A for the series. For the EVT lot coat half of the boards and keep half uncoated for measurements. |
| DP-18 | IPC-A-610 Class 3 for any area | A for the EVT lot; look at the joints in the EVT tests and decide again before the series. |
| DP-19 | Narrow tracks in the 70 um outer copper of board A | A, as a question of the RFQ (Phase B, DFM review). If no maker confirms: C, then B. |

The texts with all options are in `DECISIONS_PENDING.md`.

## Not verified

- Gerber, drill, IPC-D-356 and ODB++ files were made by KiCad and checked by the script (file functions, counts). They were **not opened in an independent Gerber viewer** or in a PCB maker's online check: uploading the design to a maker's website needs the owner's approval.
- Stock is a snapshot of one assembler's catalogue (2026-12-17), not an offer. Prices are recorded for only a few lines. Lifecycle, RoHS and MSL of every part are NOT VERIFIED.
- Rotation in the pick-and-place follows the KiCad footprints (IPC-7351 zero orientation). Assemblers use different conventions: the first article must be checked against the assembly drawing.
- Pad 1 is pin 1, the cathode of diodes and LEDs and + of polarised capacitors by the KiCad library rule. For the project footprints (relays, terminals, RJ45, stacking connectors) pad 1 follows the maker drawing as entered in Stage 3: human check.
- Land patterns of the Samtec stacking pair and the Phoenix headers, heights of F1, F2, J63, U53, U55-U59, the USB socket on a 1.6 mm board: open from Stage 3.
- The register names for locking the STM32H5 (RM0481) were not read.

## What a person must check before an order

1. The Stage 3 list: Ethernet, switching regulators, isolation gaps, mains and relay copper, processor decoupling, heat copper.
2. Open the Gerber files in a Gerber viewer and compare with the layer pictures of Stage 3.
3. The PCB maker's DFM report, with DP-19 answered in writing.
4. The BOM against the order codes and stock on the day of the order.
5. The first article: orientation of every marked part, rotation of every part.

## Check output, verbatim

`python tools/lcplc/fab/release.py`:

```
assembly step LC-C24R {'exit': 0, 'size': 19115603, 'offset': (0.0, 57.0, 13.59), 'err': ''}
assembly step LC-C24T {'exit': 0, 'size': 18793275, 'offset': (0.0, 57.0, 13.59), 'err': ''}
assembly step LC-C60R {'exit': 0, 'size': 20385436, 'offset': (0.0, 57.0, 13.59), 'err': ''}
assembly step LC-C60T {'exit': 0, 'size': 19563467, 'offset': (0.0, 57.0, 13.59), 'err': ''}
A-C24R 101.0 x 154.0 mm, 4 layers, 278 footprints, min track {'F.Cu': 0.2, 'B.Cu': 0.2, 'In2.Cu': 0.2}, cut-outs 10
A-C24T 101.0 x 154.0 mm, 4 layers, 343 footprints, min track {'F.Cu': 0.2, 'B.Cu': 0.2, 'In2.Cu': 0.2}, cut-outs 0
A-C60R 171.0 x 154.0 mm, 4 layers, 431 footprints, min track {'F.Cu': 0.15, 'B.Cu': 0.15, 'In2.Cu': 0.15}, cut-outs 24
A-C60T 171.0 x 154.0 mm, 4 layers, 493 footprints, min track {'F.Cu': 0.15, 'B.Cu': 0.15, 'In2.Cu': 0.2}, cut-outs 0
B-C24 101.0 x 66.0 mm, 6 layers, 227 footprints, min track {'F.Cu': 0.14, 'B.Cu': 0.14, 'In2.Cu': 0.15}, cut-outs 0
B60 171.0 x 66.0 mm, 6 layers, 272 footprints, min track {'F.Cu': 0.14, 'B.Cu': 0.14, 'In2.Cu': 0.15}, cut-outs 0
C-LCBUS 22.0 x 34.0 mm, 2 layers, 29 footprints, min track {'F.Cu': 0.25, 'B.Cu': 0.25}, cut-outs 0
ok    board data read from the KiCad files
ok    LC-C24R: assembly STEP (board B on board A, offset [0.0, 57.0, 13.59] mm) 19.1 MB 
ok    LC-C24T: assembly STEP (board B on board A, offset [0.0, 57.0, 13.59] mm) 18.8 MB 
ok    LC-C60R: assembly STEP (board B on board A, offset [0.0, 57.0, 13.59] mm) 20.4 MB 
ok    LC-C60T: assembly STEP (board B on board A, offset [0.0, 57.0, 13.59] mm) 19.6 MB 
ok    A-C24R: Gerber export, exit 0
ok    A-C24R: Gerber X2 file functions present: 11 files
ok    A-C24R: Excellon drill, plated and non-plated apart: ['A-C24R-NPTH.drl', 'A-C24R-PTH.drl']
ok    A-C24R: IPC-D-356 netlist
ok    A-C24R: IPC-D-356 file with 240 nets (239 nets on the board, nets with one pad are listed too)
ok    A-C24R: ODB++
ok    A-C24R: fabrication drawing PDF
ok    A-C24R: BOM exported from the schematic
ok    A-C24R: position file exported
ok    A-C24R: assembly view top plotted
ok    A-C24R: assembly view bottom plotted
ok    A-C24R: assembly drawing PDF with notes and pad-1 marks (61 marks)
ok    A-C24R: board STEP
ok    A-C24R: refdes of the BOM (schematic) equal the placed footprints: 239
ok    A-C24R: pick-and-place has exactly the BOM parts without DNP: 239
ok    A-C24R: BOM quantity equals the number of pick-and-place lines
ok    A-C24R: every BOM line has manufacturer and MPN
ok    A-C24R: side in the pick-and-place equals the board
ok    A-C24T: Gerber export, exit 0
ok    A-C24T: Gerber X2 file functions present: 11 files
ok    A-C24T: Excellon drill, plated and non-plated apart: ['A-C24T-NPTH.drl', 'A-C24T-PTH.drl']
ok    A-C24T: IPC-D-356 netlist
ok    A-C24T: IPC-D-356 file with 273 nets (272 nets on the board, nets with one pad are listed too)
ok    A-C24T: ODB++
ok    A-C24T: fabrication drawing PDF
ok    A-C24T: BOM exported from the schematic
ok    A-C24T: position file exported
ok    A-C24T: assembly view top plotted
ok    A-C24T: assembly view bottom plotted
ok    A-C24T: assembly drawing PDF with notes and pad-1 marks (73 marks)
ok    A-C24T: board STEP
ok    A-C24T: refdes of the BOM (schematic) equal the placed footprints: 297
ok    A-C24T: pick-and-place has exactly the BOM parts without DNP: 297
ok    A-C24T: BOM quantity equals the number of pick-and-place lines
ok    A-C24T: every BOM line has manufacturer and MPN
ok    A-C24T: side in the pick-and-place equals the board
ok    A-C60R: Gerber export, exit 0
ok    A-C60R: Gerber X2 file functions present: 11 files
ok    A-C60R: Excellon drill, plated and non-plated apart: ['A-C60R-NPTH.drl', 'A-C60R-PTH.drl']
ok    A-C60R: IPC-D-356 netlist
ok    A-C60R: IPC-D-356 file with 467 nets (466 nets on the board, nets with one pad are listed too)
ok    A-C60R: ODB++
ok    A-C60R: fabrication drawing PDF
ok    A-C60R: BOM exported from the schematic
ok    A-C60R: position file exported
ok    A-C60R: assembly view top plotted
ok    A-C60R: assembly view bottom plotted
ok    A-C60R: assembly drawing PDF with notes and pad-1 marks (100 marks)
ok    A-C60R: board STEP
ok    A-C60R: refdes of the BOM (schematic) equal the placed footprints: 387
ok    A-C60R: pick-and-place has exactly the BOM parts without DNP: 387
ok    A-C60R: BOM quantity equals the number of pick-and-place lines
ok    A-C60R: every BOM line has manufacturer and MPN
ok    A-C60R: side in the pick-and-place equals the board
ok    A-C60T: Gerber export, exit 0
ok    A-C60T: Gerber X2 file functions present: 11 files
ok    A-C60T: Excellon drill, plated and non-plated apart: ['A-C60T-NPTH.drl', 'A-C60T-PTH.drl']
ok    A-C60T: IPC-D-356 netlist
ok    A-C60T: IPC-D-356 file with 492 nets (491 nets on the board, nets with one pad are listed too)
ok    A-C60T: ODB++
ok    A-C60T: fabrication drawing PDF
ok    A-C60T: BOM exported from the schematic
ok    A-C60T: position file exported
ok    A-C60T: assembly view top plotted
ok    A-C60T: assembly view bottom plotted
ok    A-C60T: assembly drawing PDF with notes and pad-1 marks (106 marks)
ok    A-C60T: board STEP
ok    A-C60T: refdes of the BOM (schematic) equal the placed footprints: 442
ok    A-C60T: pick-and-place has exactly the BOM parts without DNP: 442
ok    A-C60T: BOM quantity equals the number of pick-and-place lines
ok    A-C60T: every BOM line has manufacturer and MPN
ok    A-C60T: side in the pick-and-place equals the board
ok    B-C24: Gerber export, exit 0
ok    B-C24: Gerber X2 file functions present: 13 files
ok    B-C24: Excellon drill, plated and non-plated apart: ['B-C24-NPTH.drl', 'B-C24-PTH.drl']
ok    B-C24: IPC-D-356 netlist
ok    B-C24: IPC-D-356 file with 232 nets (231 nets on the board, nets with one pad are listed too)
ok    B-C24: ODB++
ok    B-C24: fabrication drawing PDF
ok    B-C24: BOM exported from the schematic
ok    B-C24: position file exported
ok    B-C24: assembly view top plotted
ok    B-C24: assembly view bottom plotted
ok    B-C24: assembly drawing PDF with notes and pad-1 marks (55 marks)
ok    B-C24: board STEP
ok    B-C24: refdes of the BOM (schematic) equal the placed footprints: 197
ok    B-C24: pick-and-place has exactly the BOM parts without DNP: 196
ok    B-C24: BOM quantity equals the number of pick-and-place lines
ok    B-C24: every BOM line has manufacturer and MPN
ok    B-C24: side in the pick-and-place equals the board
ok    B60: Gerber export, exit 0
ok    B60: Gerber X2 file functions present: 13 files
ok    B60: Excellon drill, plated and non-plated apart: ['B60-NPTH.drl', 'B60-PTH.drl']
ok    B60: IPC-D-356 netlist
ok    B60: IPC-D-356 file with 286 nets (285 nets on the board, nets with one pad are listed too)
ok    B60: ODB++
ok    B60: fabrication drawing PDF
ok    B60: BOM exported from the schematic
ok    B60: position file exported
ok    B60: assembly view top plotted
ok    B60: assembly view bottom plotted
ok    B60: assembly drawing PDF with notes and pad-1 marks (94 marks)
ok    B60: board STEP
ok    B60: refdes of the BOM (schematic) equal the placed footprints: 242
ok    B60: pick-and-place has exactly the BOM parts without DNP: 241
ok    B60: BOM quantity equals the number of pick-and-place lines
ok    B60: every BOM line has manufacturer and MPN
ok    B60: side in the pick-and-place equals the board
ok    C-LCBUS: Gerber export, exit 0
ok    C-LCBUS: Gerber X2 file functions present: 9 files
ok    C-LCBUS: Excellon drill, plated and non-plated apart: ['C-LCBUS-NPTH.drl', 'C-LCBUS-PTH.drl']
ok    C-LCBUS: IPC-D-356 netlist
ok    C-LCBUS: IPC-D-356 file with 18 nets (17 nets on the board, nets with one pad are listed too)
ok    C-LCBUS: ODB++
ok    C-LCBUS: fabrication drawing PDF
ok    C-LCBUS: BOM exported from the schematic
ok    C-LCBUS: position file exported
ok    C-LCBUS: assembly view top plotted
ok    C-LCBUS: assembly view bottom plotted
ok    C-LCBUS: assembly drawing PDF with notes and pad-1 marks (5 marks)
ok    C-LCBUS: board STEP
ok    C-LCBUS: refdes of the BOM (schematic) equal the placed footprints: 14
ok    C-LCBUS: pick-and-place has exactly the BOM parts without DNP: 14
ok    C-LCBUS: BOM quantity equals the number of pick-and-place lines
ok    C-LCBUS: every BOM line has manufacturer and MPN
ok    C-LCBUS: side in the pick-and-place equals the board
ALL CHECKS PASSED
```

`python tools/lcplc/fab/verify.py`:

```
ok    A-C24R: 26 files match SHA256SUMS.txt
ok    A-C24R: BOM (83 lines, 239 parts to fit) equals pick-and-place (239 lines)
ok    A-C24R: BOM designators equal the KiCad BOM of the schematic (239)
ok    A-C24R: all file types present
ok    A-C24T: 26 files match SHA256SUMS.txt
ok    A-C24T: BOM (94 lines, 297 parts to fit) equals pick-and-place (297 lines)
ok    A-C24T: BOM designators equal the KiCad BOM of the schematic (297)
ok    A-C24T: all file types present
ok    A-C60R: 26 files match SHA256SUMS.txt
ok    A-C60R: BOM (92 lines, 387 parts to fit) equals pick-and-place (387 lines)
ok    A-C60R: BOM designators equal the KiCad BOM of the schematic (387)
ok    A-C60R: all file types present
ok    A-C60T: 26 files match SHA256SUMS.txt
ok    A-C60T: BOM (96 lines, 442 parts to fit) equals pick-and-place (442 lines)
ok    A-C60T: BOM designators equal the KiCad BOM of the schematic (442)
ok    A-C60T: all file types present
ok    B-C24: 29 files match SHA256SUMS.txt
ok    B-C24: BOM (51 lines, 196 parts to fit) equals pick-and-place (196 lines)
ok    B-C24: BOM designators equal the KiCad BOM of the schematic (197)
ok    B-C24: all file types present
ok    B60: 29 files match SHA256SUMS.txt
ok    B60: BOM (51 lines, 241 parts to fit) equals pick-and-place (241 lines)
ok    B60: BOM designators equal the KiCad BOM of the schematic (242)
ok    B60: all file types present
ok    C-LCBUS: 24 files match SHA256SUMS.txt
ok    C-LCBUS: BOM (11 lines, 14 parts to fit) equals pick-and-place (14 lines)
ok    C-LCBUS: BOM designators equal the KiCad BOM of the schematic (14)
ok    C-LCBUS: all file types present
ok    assembly STEP of the four products: ['LC-C24R_assembly.step', 'LC-C24T_assembly.step', 'LC-C60R_assembly.step', 'LC-C60T_assembly.step']
RESULT: release folders consistent
```

`python tools/lcplc/design_check.py` (runs all calculations, the schematic build with ERC, DRC of all boards, the mechanical check and verify.py):

```
== steps
ok   exit 0  calc/led.py
ok   exit 0  calc/power_thermal.py
ok   exit 0  calc/holdup.py
ok   exit 0  calc/analog.py
ok   exit 0  calc/pinplan.py
       ## Interrupt lines
ok   exit 0  calc/timers.py
       **Result: no conflict. 6 counters, or 3 A/B encoders, or any mix, run at the same time as 4 independent pulse outputs.**
       Timers used twice at the same time: none. Mixes of A/B and single counting per input pair without a timer conflict: 8 of 8.
       Timers used twice at the same time: none. Mixes of A/B and single counting per input pair without a timer conflict: 8 of 8.
       I0.5 as a single counter uses a low-power timer (LPTIM4). Its highest external clock must be read in the reference manual before 200 kHz is promised for I0.5 (NOT VERIFIED).
ok   exit 0  calc/inputs.py
       - TVS: TI names the Vishay GSOT36C. Its sheet says 36 V stand-off and at most 60 V at 1 A (READ, rev 3.0), which is the limit of the input IC (60 V). It is **end of life since January 2025** (READ). Its named successor VGSOT36C is chosen; its own sheet did not open: NOT VERIFIED. 3 pieces serve 6 inputs.
ok   exit 0  calc/outputs.py
       (EXTRACT, distributor data; the maker's derating curve was not opened: NOT VERIFIED). The ribbon J62 carries signals only. J63 is not fitted on the LC-C24R.
ok   exit 0  calc/fuses.py
ok   exit 0  calc/relay_fit.py
ok   exit 0  calc/insulation.py
       **Result: 11 of 11 barriers have enough distance, measured in the plans or set as a layout rule.**
       Ethernet: the barrier is the transformer inside the RJ45 jack (TMJD4012BENL). The board has no Ethernet barrier of its own: the cable side ends in the jack. The maker's insulation value of the jack was NOT VERIFIED.
ok   exit 0  calc/impedance.py
       checks failed: 0
ok   exit 0  calc/schematic_values.py
       | R11 | Charge pulse of C11 | 47R, 820 uF | 12 W peak, 0.24 J, time constant 39 ms | pulse-proof 2512 part | CALC. P2 drawing had 10 R = 58 W peak. Pulse curve of the part: NOT VERIFIED |
       | AI | Zener current of the gate clamp | 22k from +24V_INT | 0.68 mA; 1.09 mA when off | above 0.5 mA | CALC; zener voltage at this current: NOT VERIFIED |
ok   exit 0  calc/cost.py
ok   exit 0  kicad/build.py
       ok    A-C24R: ERC errors 0, warnings 0 
       ok    A-C24T: ERC errors 0, warnings 0 
       ok    B-C24: ERC errors 0, warnings 0 
       ok    C-LCBUS: ERC errors 0, warnings 0 
       ok    A-C60R: ERC errors 0, warnings 0 
       ok    A-C60T: ERC errors 0, warnings 0 
       ok    B60: ERC errors 0, warnings 0 
       all boards: no violation
       ALL CHECKS PASSED
ok   exit 0  compact_schematics.py
ok   exit 0  c60_schematics.py
ok   exit 0  compact_layout.py
       terminal row widths: top 75.0 mm, bottom 87.2 mm, board 101 mm
       PCB-C24R-A: 66 parts, 0 conflicts
       PCB-C24T-A: 56 parts, 0 conflicts
       PCB-C24-B: 22 parts, 0 conflicts
       PCB-C24-C: 6 parts, 0 conflicts
       DI group distance 1M-2M: 4.8 mm
ok   exit 0  c60_layout.py
       C60R terminal rows: top 153.9 mm, bottom 147.4 mm, board 171 mm
       C60T terminal rows: top 141.7 mm, bottom 159.6 mm, board 171 mm
       PCB-C60R-A: 112 parts, 0 conflicts
       PCB-C60T-A: 90 parts, 0 conflicts
       PCB-C60-B60: 17 parts, 0 conflicts
       DI group distances (mm): 1M-2M 4.4, 2M-3M 4.1, 3M-4M 4.1, 4M-5M 4.1
ok   exit 0  compact_bom.py
       LC-C24R 81 lines
       LC-C24T 87 lines
ok   exit 0  c60_bom.py
       LC-C60R 89 lines
       LC-C60T 88 lines
ok   exit 0  compact_drawings.py
ok   exit 0  c60_drawings.py
ok   exit 0  pcb/drc_all.py
          rpt: ** Report includes: Errors, Warnings, Exclusions **
          A-C24R: errors 0, unconnected 0, warnings {'silk_edge_clearance': 11, 'silk_over_copper': 14, 'silk_overlap': 18}, parity none
          rpt: ** Report includes: Errors, Warnings, Exclusions **
          A-C24T: errors 0, unconnected 0, warnings {'silk_edge_clearance': 1, 'silk_over_copper': 12, 'silk_overlap': 25}, parity none
          rpt: ** Report includes: Errors, Warnings, Exclusions **
          A-C60R: errors 0, unconnected 0, warnings {'silk_edge_clearance': 26, 'silk_over_copper': 17, 'silk_overlap': 23}, parity none
          rpt: ** Report includes: Errors, Warnings, Exclusions **
          A-C60T: errors 0, unconnected 0, warnings {'silk_edge_clearance': 3, 'silk_over_copper': 5, 'silk_overlap': 20}, parity none
          rpt: ** Report includes: Errors, Warnings, Exclusions **
          B-C24: errors 0, unconnected 0, warnings {'silk_over_copper': 15, 'silk_overlap': 7}, parity none
          rpt: ** Report includes: Errors, Warnings, Exclusions **
          B60: errors 0, unconnected 0, warnings {'silk_over_copper': 16, 'silk_overlap': 8}, parity none
          rpt: ** Report includes: Errors, Warnings, Exclusions **
          C-LCBUS: errors 0, unconnected 0, warnings {'silk_edge_clearance': 11, 'silk_over_copper': 3, 'silk_overlap': 2}, parity none
       RESULT: all boards: 0 errors, 0 unconnected
ok   exit 0  pcb/mech.py
            heights not verified: ['F1 NOT VERIFIED: no model, 10 mm assumed']
            heights not verified: ['F2 NOT VERIFIED: no model, 10 mm assumed', 'J63 NOT VERIFIED: no model, 10 mm assumed', 'U53 NOT VERIFIED: no model, 10 mm assumed', 'U55 NOT VERIFIED: no model, 10 mm assumed']
            heights not verified: ['F1 NOT VERIFIED: no model, 10 mm assumed', 'J63 NOT VERIFIED: no model, 10 mm assumed']
            heights not verified: ['F2 NOT VERIFIED: no model, 10 mm assumed', 'J63 NOT VERIFIED: no model, 10 mm assumed', 'U53 NOT VERIFIED: no model, 10 mm assumed', 'U55 NOT VERIFIED: no model, 10 mm assumed', 'U56 NOT VERIFIED: no model, 10 mm assumed', 'U57 NOT VERIFIED: no model, 10 mm assumed', 'U58 NOT VERIFIED: no model, 10 mm assumed', 'U59 NOT VERIFIED: no model, 10 mm assumed']
       checks failed: 0
ok   exit 0  fab/verify.py
       RESULT: release folders consistent
ok   exit 0  build_docs.py
       places not found: 0
ok   exit 0  build_pdf_compact.py
ok   exit 0  build_pdf_c60.py
ok   exit 0  rfq_package.py
       LC-C24 pdf True boms [83, 94, 50, 11] zip files 26 7.3 MB
       LC-C60 pdf True boms [92, 96, 50, 11] zip files 27 6.8 MB

== active parts and connectors of the BOM: named in a schematic sheet / in a placement plan
LC-C24R: 63 designators; not in a sheet: none; not in a plan: none
LC-C24T: 59 designators; not in a sheet: none; not in a plan: none
LC-C60R: 103 designators; not in a sheet: none; not in a plan: none
LC-C60T: 79 designators; not in a sheet: none; not in a plan: none

== old P1 text in generated P2 files
41 files read, 0 hits

RESULT: steps and text check passed; read the designator list above
```

## Next

Stage 5 (production test specification, production-test firmware specification, EVT plan, compliance plan, `check_release.py`) starts only after approval. The answers to DP-16 to DP-19 can come with the approval or later; DP-19 must be answered before boards A are ordered.

| Approval | Name | Date |
|---|---|---|
| Stage 4 approved | | |

## Sources

- JLCPCB copper weight guide (2 oz: tracks and gaps above 8 mil): https://jlcpcb.com/help/article/jlcpcb-copper-weight (EXTRACT: search-result text, 2026-12-18; page not opened)
- JLCPCB PCB capabilities: https://jlcpcb.com/capabilities/Capabilities (EXTRACT: search-result text, 2026-12-18; page not opened)
- JLCPCB stack JLC06161H-3313: https://jlcpcb.com/impedance (READ 2026-12-18)
- JLCPCB parts catalogue (stock snapshot 2026-12-17): tools/lcplc/kicad/order_codes.json
