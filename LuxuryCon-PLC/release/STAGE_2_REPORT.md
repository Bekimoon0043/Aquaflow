# Stage 2 report: pin-level schematics in KiCad

| | |
|---|---|
| Document ID | LCP-REL-S2 |
| Version | P2 |
| Date | 2026-12-17 |
| Responsible role | Hardware release engineer (AI-assisted, not reviewed) |
| Status | STAGE 2 COMPLETE AND APPROVED by the project owner (choice dialog, 2026-12-17). Nothing is TESTED |
| Requirements | HW-121 to HW-140 |
| Related | 03_PCB_Design/KiCad/, 05_Engineering_Calcs/schematic_values.md, 12_Documentation/P2_change_log.md part E, DECISIONS_PENDING.md, RE-10 section 5 |
| Revision history | P2: first issue |

## Result

All seven boards now have a pin-level schematic in KiCad 9.0.9. The electrical rules check (ERC) reports **0 errors** and 113 warnings. All 113 warnings have the same cause, explained below.

**DP-15 was decided with the approval: option D.** No clock backup on the board; only the option board OB-BAT gives it. C10 and R10 were removed at the start of Stage 3, so the part counts and the ERC text below are the state before that change.

There is still no layout and no Gerber file. The boards cannot be ordered yet.

| Board | Parts | Nets | ERC errors | ERC warnings |
|---|---|---|---|---|
| A-C24R | 239 | 179 | 0 | 23 |
| A-C24T | 297 | 209 | 0 | 17 |
| B-C24 | 199 | 203 | 0 | 6 |
| C-LCBUS | 14 | 14 | 0 | 0 |
| A-C60R | 387 | 333 | 0 | 39 |
| A-C60T | 442 | 323 | 0 | 22 |
| B60 | 244 | 245 | 0 | 6 |

"Parts" excludes test points, fiducials and mounting holes.

**The 113 warnings** all say that a footprint is not yet in the project library `LC_PLC`. These are parts for which KiCad has no footprint, such as relays, terminals and the RJ45. Their footprints are drawn from the maker drawings in Stage 3. The warnings must be gone before the layout starts.

## Files

| File | Content |
|---|---|
| [03_PCB_Design/KiCad/](../03_PCB_Design/KiCad/) | 7 projects, 30 shared sheets, 1 symbol library |
| 03_PCB_Design/KiCad/export/ | Per board: PDF, netlist, BOM, ERC report |
| `tools/lcplc/kicad/` | `sheets.py` circuits, `parts.py` parts with every pin, `gen.py` writer, `build.py` build and checks, `order_codes.json` |
| [schematic_values.md](../05_Engineering_Calcs/schematic_values.md) | Calculation of the component values |

The KiCad files are generated. Change the Python files, not the sheets. A shared circuit exists once and is used by several boards.

## Stage 2 tasks

| Task | State |
|---|---|
| 1. One project per board, shared sheets | Done |
| 2. Fields on every symbol | Done. The data sheet link is empty ("~") for resistors, capacitors and other two-pin parts and for some small parts |
| 3. Every IC pin connected or marked no-connect; maker circuits cited | Done. The script stops if a pin is not assigned. Sources are written on the sheets |
| 4. `.ioc` against the netlist | Done. Two labels falsified on purpose were found |
| 5. Test points | Done |
| 6. Fiducials, holes, board ID, copper label | Done in the schematic. The copper text itself belongs to the layout. Board C has 3 fiducials: one side is used |
| 7. ERC with zero errors | Done. Three faults planted on purpose (missing no-connect, broken net, missing supply) were all reported |
| 8. PDF, netlist, BOM | Done |

## Errors found and corrected

The full list with file and line is in [P2_change_log.md](../12_Documentation/P2_change_log.md), part E. The most important:

| Error in the Stage 1 design | Correction |
|---|---|
| Ethernet: wrong current-setting resistor and wrong centre-tap circuit | 11.8 k; centre taps on 3.3 V (Microchip checklist) |
| Analog inputs: the processor's own reference ends at 2.5 V, the scaling needs 3.0 V | External reference U19 |
| Interrupts: some inputs, power-fail and the option slot shared interrupt lines | Each of the 11 signals has its own line |
| The two products used different processor pins for the same net | One pin plan for both |
| Charge resistor R11 would have taken 58 W pulses | 47 ohm, 12 W pulse (CALC) |
| RUN / STOP switch: order code of the side-operated version | Vertical version |
| The hand-kept BOM missed 15 to 40 designators per product | The BOM is made from the schematic data |

Ratings after the corrected Ethernet current: C24R 45 degC, C24T 57 degC, C60R 51 degC, C60T 63 degC cabinet air (CALC, +/-30 % on the internal rise).

A page check found an error that the ERC cannot see: the mains terminal X10 was printed with the pin names of the 24 V version. The nets were right. It is corrected, and `build.py` now compares the printed name of every terminal pin with its net.

## Open items

1. **DP-15: clock backup C10.** Decided: option D, see [DECISIONS_PENDING.md](../DECISIONS_PENDING.md).
2. **Availability.** These parts had no stock at the one assembler checked (JLCPCB, 2026-12-17): STM32H563ZIT6, TPS274C65ASRHAR, ISOW1412DFMR, LMR36015ARNXR, ISO7740FDBQR, ISO7741FDBQR, TPS3430WDRCR, TCAN1462VDRQ1, TMJD4012BENL, USB4235-03-C, fuse 3403.0171.24. Other distributors were not checked for all of them.
3. **Order codes to confirm.** J60 / J61 (Samtec FW-20-05-L-D-385-075 and CLP-120-02-L-D) were built by the maker's rule, and the stacking header is made to order. Phoenix terminals: one order number per family was found, none for the 3.5 mm plugs and the single-row 3.5 mm header.
4. **Data sheet not opened (NOT VERIFIED by maker document):** ATECC608C, BAV199, BAT54H, BZT52C9V1, VGSOT36C, SMAJ33CA, SS16, SS26, the 4 LED types, Micro-Fit 43045-0412, ferrite BLM18AG601SN1D, pulse curve of R11, and all ceramic capacitors. Their order codes exist (EXTRACT). The capacitance that remains at 24 V and at 5 V is not checked.
5. **-25 degC parts:** the microSD socket and the USB-C socket are rated from -25 degC (READ). The product must not promise less than that.
6. **`.ioc` files were not opened in STM32CubeMX** (not installed). The clock tree and the DMA plan are not done.
7. **SWO trace is not available**, because its pin is the fast input I0.3.
8. **X20 and X21** share one 2 x 4 terminal in the schematic. RS-485 and DMX stay isolated from each other.
9. **Do not send the P2 RFQ packs.** Their text still says that there is no pin-level netlist. Stage 6 replaces them.
10. Open items 1 to 5, 9, 10 and 12 of the Stage 1 report stay open.

## What a person must check

The checks prove that files agree with each other. They do not prove that the circuits work. A qualified electronics engineer must review before the layout:

- the pin numbers of every IC symbol against the maker's data sheet;
- mains input, fuse and varistor (board A-C24R and A-C60R);
- OUT_EN chain and the off state of every output;
- Ethernet, buck converters and the high-side drivers against the maker circuits.

The PDF pages were looked at by sample (about 20 of 59 pages), not all of them.

## Check results, verbatim

`python kicad/build.py`, exit code 0:

```
ok    A-C24R: 282 symbols (51 multi-pin), 179 nets, nets with a single pin: none
ok    A-C24R: every symbol has footprint, MPN and evidence fields
ok    A-C24T: 347 symbols (48 multi-pin), 209 nets, nets with a single pin: none
ok    A-C24T: every symbol has footprint, MPN and evidence fields
ok    B-C24: 229 symbols (21 multi-pin), 203 nets, nets with a single pin: none
ok    B-C24: every symbol has footprint, MPN and evidence fields
ok    C-LCBUS: 29 symbols (5 multi-pin), 14 nets, nets with a single pin: none
ok    C-LCBUS: every symbol has footprint, MPN and evidence fields
ok    A-C60R: 435 symbols (88 multi-pin), 333 nets, nets with a single pin: none
ok    A-C60R: every symbol has footprint, MPN and evidence fields
ok    A-C60T: 497 symbols (65 multi-pin), 323 nets, nets with a single pin: none
ok    A-C60T: every symbol has footprint, MPN and evidence fields
ok    B60: 274 symbols (24 multi-pin), 245 nets, nets with a single pin: none
ok    B60: every symbol has footprint, MPN and evidence fields
ok    A-C24R and B-C24: J60 / J61 carry the same nets 
ok    A-C24T and B-C24: J60 / J61 carry the same nets 
ok    A-C60R and B60: J60 / J61 carry the same nets 
ok    A-C60T and B60: J60 / J61 carry the same nets 
ok    A-C24R and C-LCBUS: J62 carries the same nets
ok    A-C24T and C-LCBUS: J62 carries the same nets
ok    A-C60R and C-LCBUS: J62 carries the same nets
ok    A-C60T and C-LCBUS: J62 carries the same nets
ok    B-C24: 107 pins of the .ioc file equal the circuit data; 1 more pins serve the other product (same pin in its .ioc)
ok    B60: 92 pins of the .ioc file equal the circuit data; 16 more pins serve the other product (same pin in its .ioc)
kicad-cli 9.0.9
ok    A-C24R: ERC errors 0, warnings 23 {'footprint_link_issues': 23}
ok    A-C24R: KiCad netlist equals the circuit data: 179 nets
ok    A-C24R: 46 terminal pins carry the name of their net 
ok    A-C24R: PDF exported
ok    A-C24R: BOM exported, 83 lines, 239 parts (239 in the circuit data)
ok    A-C24T: ERC errors 0, warnings 17 {'footprint_link_issues': 17}
ok    A-C24T: KiCad netlist equals the circuit data: 209 nets
ok    A-C24T: 46 terminal pins carry the name of their net 
ok    A-C24T: PDF exported
ok    A-C24T: BOM exported, 94 lines, 297 parts (297 in the circuit data)
ok    B-C24: ERC errors 0, warnings 6 {'footprint_link_issues': 6}
ok    B-C24: KiCad netlist equals the circuit data: 203 nets
ok    B-C24: 107 pins of the .ioc file equal the KiCad netlist; 1 more pins serve the other product (same pin in its .ioc)
ok    B-C24: PDF exported
ok    B-C24: BOM exported, 52 lines, 199 parts (199 in the circuit data)
ok    C-LCBUS: ERC errors 0, warnings 0 
ok    C-LCBUS: KiCad netlist equals the circuit data: 14 nets
ok    C-LCBUS: PDF exported
ok    C-LCBUS: BOM exported, 11 lines, 14 parts (14 in the circuit data)
ok    A-C60R: ERC errors 0, warnings 39 {'footprint_link_issues': 39}
ok    A-C60R: KiCad netlist equals the circuit data: 333 nets
ok    A-C60R: 89 terminal pins carry the name of their net 
ok    A-C60R: PDF exported
ok    A-C60R: BOM exported, 92 lines, 387 parts (387 in the circuit data)
ok    A-C60T: ERC errors 0, warnings 22 {'footprint_link_issues': 22}
ok    A-C60T: KiCad netlist equals the circuit data: 323 nets
ok    A-C60T: 89 terminal pins carry the name of their net 
ok    A-C60T: PDF exported
ok    A-C60T: BOM exported, 96 lines, 442 parts (442 in the circuit data)
ok    B60: ERC errors 0, warnings 6 {'footprint_link_issues': 6}
ok    B60: KiCad netlist equals the circuit data: 245 nets
ok    B60: 92 pins of the .ioc file equal the KiCad netlist; 16 more pins serve the other product (same pin in its .ioc)
ok    B60: PDF exported
ok    B60: BOM exported, 52 lines, 244 parts (244 in the circuit data)
all boards: {'warning footprint_link_issues': 113}
ALL CHECKS PASSED
```

`python design_check.py`, exit code 0:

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
ok   exit 0  calc/inputs.py
ok   exit 0  calc/outputs.py
ok   exit 0  calc/fuses.py
ok   exit 0  calc/relay_fit.py
ok   exit 0  calc/insulation.py
       **Result: 11 of 11 barriers have enough distance, measured in the plans or set as a layout rule.**
ok   exit 0  calc/schematic_values.py
ok   exit 0  calc/cost.py
ok   exit 0  kicad/build.py
       ok    A-C24R: ERC errors 0, warnings 23 {'footprint_link_issues': 23}
       ok    A-C24T: ERC errors 0, warnings 17 {'footprint_link_issues': 17}
       ok    B-C24: ERC errors 0, warnings 6 {'footprint_link_issues': 6}
       ok    C-LCBUS: ERC errors 0, warnings 0 
       ok    A-C60R: ERC errors 0, warnings 39 {'footprint_link_issues': 39}
       ok    A-C60T: ERC errors 0, warnings 22 {'footprint_link_issues': 22}
       ok    B60: ERC errors 0, warnings 6 {'footprint_link_issues': 6}
       all boards: {'warning footprint_link_issues': 113}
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
       LC-C24R 82 lines
       LC-C24T 88 lines
ok   exit 0  c60_bom.py
       LC-C60R 90 lines
       LC-C60T 89 lines
ok   exit 0  compact_drawings.py
ok   exit 0  c60_drawings.py
ok   exit 0  build_docs.py
       places not found: 0
ok   exit 0  build_pdf_compact.py
ok   exit 0  build_pdf_c60.py
ok   exit 0  rfq_package.py
       LC-C24 pdf True boms [83, 94, 51, 11] zip files 26 7.3 MB
       LC-C60 pdf True boms [92, 96, 51, 11] zip files 27 6.8 MB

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

**Approved:** project owner, choice dialog, 2026-12-17 (Stage 2 and DP-15 option D). Stage 3 may start. This is not approval of later stages.

| Approval | Name | Date |
|---|---|---|
| Stage 2 approved | | |

## Appendix: ERC output of KiCad, verbatim

```
ERC report (2026-12-17T20:21:45+0300, Encoding UTF8)
Report includes: Errors, Warnings, Exclusions

***** Sheet /
[footprint_link_issues]: Footprint 'Terminal_1x03_P5.08mm' not found in library 'LC_PLC'.
    ; warning
    @(39.37 mm, 39.37 mm): Symbol X10 [X10_Supply_3_pole_5.08_mm_300_V_L1...]
[footprint_link_issues]: Footprint 'IRM-30_THT' not found in library 'LC_PLC'.
    ; warning
    @(40.64 mm, 58.42 mm): Symbol PS1 [IRM-30-24]
[footprint_link_issues]: Footprint 'Fuse_Schurter_UMT250' not found in library 'LC_PLC'.
    ; warning
    @(81.28 mm, 35.56 mm): Symbol F1 [F]
[footprint_link_issues]: Footprint 'Terminal_1x13_P5.08mm' not found in library 'LC_PLC'.
    ; warning
    @(44.45 mm, 41.91 mm): Symbol X13 [X13_Outputs_13_pole_5.08_mm_300_V_...]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 39.37 mm): Symbol K1 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 60.96 mm): Symbol K2 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 82.55 mm): Symbol K3 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 104.14 mm): Symbol K4 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 125.73 mm): Symbol K5 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 147.32 mm): Symbol K6 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 168.91 mm): Symbol K7 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 190.50 mm): Symbol K8 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 212.09 mm): Symbol K9 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 233.68 mm): Symbol K10 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Terminal_1x06_P3.5mm' not found in library 'LC_PLC'.
    ; warning
    @(46.99 mm, 40.64 mm): Symbol X12 [X12_Sensor_supply_and_AI,_6_pole_3...]
[footprint_link_issues]: Footprint 'VQFN-HR-12_RNX_2x3mm' not found in library 'LC_PLC'.
    ; warning
    @(49.53 mm, 81.28 mm): Symbol U5 [LMR36015A]
[footprint_link_issues]: Footprint 'L_Bourns_SRP6540' not found in library 'LC_PLC'.
    ; warning
    @(97.79 mm, 69.85 mm): Symbol L1 [L]
[footprint_link_issues]: Footprint 'VQFN-HR-12_RNX_2x3mm' not found in library 'LC_PLC'.
    ; warning
    @(53.34 mm, 199.39 mm): Symbol U6 [LMR36006B]
[footprint_link_issues]: Footprint 'L_Bourns_SRN5040TA' not found in library 'LC_PLC'.
    ; warning
    @(101.60 mm, 187.96 mm): Symbol L2 [L]
[footprint_link_issues]: Footprint 'Terminal_2x04_P3.5mm' not found in library 'LC_PLC'.
    ; warning
    @(48.26 mm, 40.64 mm): Symbol X20 [X20_2x4]
[footprint_link_issues]: Footprint 'SOIC-20W_DFM' not found in library 'LC_PLC'.
    ; warning
    @(60.96 mm, 86.36 mm): Symbol U60 [ISOW1412]
[footprint_link_issues]: Footprint 'SOIC-20W_DFM' not found in library 'LC_PLC'.
    ; warning
    @(185.42 mm, 49.53 mm): Symbol U61 [ISOW1412]
[footprint_link_issues]: Footprint 'Terminal_2x08_P3.5mm' not found in library 'LC_PLC'.
    ; warning
    @(39.37 mm, 45.72 mm): Symbol X11 [X11_Inputs_2_x_8_pole_3.5_mm_1M_I0...]

***** Sheet /ac_c24r/

***** Sheet /efuse_u1_r/

***** Sheet /rails/

***** Sheet /relay_supply/

***** Sheet /di_c24/

***** Sheet /relays_c24/

***** Sheet /analog/

***** Sheet /ports/

***** Sheet /conn_c24r/

 ** ERC messages: 23  Errors 0  Warnings 23

ERC report (2026-12-17T20:21:50+0300, Encoding UTF8)
Report includes: Errors, Warnings, Exclusions

***** Sheet /
[footprint_link_issues]: Footprint 'Terminal_1x03_P5.08mm' not found in library 'LC_PLC'.
    ; warning
    @(40.64 mm, 36.83 mm): Symbol X10 [X10_Supply_3_pole_5.08_mm_300_V_L+...]
[footprint_link_issues]: Footprint 'Fuse_Schurter_UMT250' not found in library 'LC_PLC'.
    ; warning
    @(83.82 mm, 33.02 mm): Symbol F2 [F]
[footprint_link_issues]: Footprint 'VSONP-8_DQJ_5x6mm' not found in library 'LC_PLC'.
    ; warning
    @(39.37 mm, 99.06 mm): Symbol Q3 [CSD19533Q5A]
[footprint_link_issues]: Footprint 'Terminal_1x13_P5.08mm' not found in library 'LC_PLC'.
    ; warning
    @(45.72 mm, 41.91 mm): Symbol X13 [X13_Outputs_13_pole_5.08_mm_300_V_...]
[footprint_link_issues]: Footprint 'VQFN-40-1EP_RHA_6x6mm_P0.5mm' not found in library 'LC_PLC'.
    ; warning
    @(59.69 mm, 109.22 mm): Symbol U55 [TPS274C65AS]
[footprint_link_issues]: Footprint 'VQFN-HR-12_RNX_2x3mm' not found in library 'LC_PLC'.
    ; warning
    @(247.65 mm, 55.88 mm): Symbol U57 [LMR36006B]
[footprint_link_issues]: Footprint 'VQFN-24-1EP_RHF_4x5mm_P0.5mm' not found in library 'LC_PLC'.
    ; warning
    @(49.53 mm, 257.81 mm): Symbol U56 [TPS272C45C]
[footprint_link_issues]: Footprint 'L_Bourns_SRN5040TA' not found in library 'LC_PLC'.
    ; warning
    @(298.45 mm, 44.45 mm): Symbol L50 [L]
[footprint_link_issues]: Footprint 'Terminal_1x06_P3.5mm' not found in library 'LC_PLC'.
    ; warning
    @(46.99 mm, 40.64 mm): Symbol X12 [X12_Sensor_supply_and_AI,_6_pole_3...]
[footprint_link_issues]: Footprint 'VQFN-HR-12_RNX_2x3mm' not found in library 'LC_PLC'.
    ; warning
    @(49.53 mm, 81.28 mm): Symbol U5 [LMR36015A]
[footprint_link_issues]: Footprint 'L_Bourns_SRP6540' not found in library 'LC_PLC'.
    ; warning
    @(97.79 mm, 69.85 mm): Symbol L1 [L]
[footprint_link_issues]: Footprint 'VQFN-HR-12_RNX_2x3mm' not found in library 'LC_PLC'.
    ; warning
    @(53.34 mm, 199.39 mm): Symbol U6 [LMR36006B]
[footprint_link_issues]: Footprint 'L_Bourns_SRN5040TA' not found in library 'LC_PLC'.
    ; warning
    @(101.60 mm, 187.96 mm): Symbol L2 [L]
[footprint_link_issues]: Footprint 'Terminal_2x04_P3.5mm' not found in library 'LC_PLC'.
    ; warning
    @(48.26 mm, 40.64 mm): Symbol X20 [X20_2x4]
[footprint_link_issues]: Footprint 'SOIC-20W_DFM' not found in library 'LC_PLC'.
    ; warning
    @(60.96 mm, 86.36 mm): Symbol U60 [ISOW1412]
[footprint_link_issues]: Footprint 'SOIC-20W_DFM' not found in library 'LC_PLC'.
    ; warning
    @(185.42 mm, 49.53 mm): Symbol U61 [ISOW1412]
[footprint_link_issues]: Footprint 'Terminal_2x08_P3.5mm' not found in library 'LC_PLC'.
    ; warning
    @(39.37 mm, 45.72 mm): Symbol X11 [X11_Inputs_2_x_8_pole_3.5_mm_1M_I0...]

***** Sheet /dc_in/

***** Sheet /efuse_u1_t/

***** Sheet /efuse_u2_t/

***** Sheet /rails/

***** Sheet /di_c24/

***** Sheet /out_fast/

***** Sheet /hs_c24t/

***** Sheet /analog/

***** Sheet /ports/

***** Sheet /conn_c24t/

 ** ERC messages: 17  Errors 0  Warnings 17

ERC report (2026-12-17T20:22:01+0300, Encoding UTF8)
Report includes: Errors, Warnings, Exclusions

***** Sheet /
[footprint_link_issues]: Footprint 'Terminal_1x03_P5.08mm' not found in library 'LC_PLC'.
    ; warning
    @(39.37 mm, 39.37 mm): Symbol X10 [X10_Supply_3_pole_5.08_mm_300_V_L1...]
[footprint_link_issues]: Footprint 'IRM-60_THT' not found in library 'LC_PLC'.
    ; warning
    @(40.64 mm, 58.42 mm): Symbol PS1 [IRM-60-24]
[footprint_link_issues]: Footprint 'Fuse_Schurter_UMT250' not found in library 'LC_PLC'.
    ; warning
    @(81.28 mm, 35.56 mm): Symbol F1 [F]
[footprint_link_issues]: Footprint 'Terminal_2x09_P3.5mm' not found in library 'LC_PLC'.
    ; warning
    @(39.37 mm, 48.26 mm): Symbol X11 [X11_Inputs_2_x_9_pole_3.5_mm_1M_I0...]
[footprint_link_issues]: Footprint 'Terminal_2x12_P3.5mm' not found in library 'LC_PLC'.
    ; warning
    @(93.98 mm, 50.80 mm): Symbol X14 [X14_Inputs_2_x_12_pole_3.5_mm_3M_I...]
[footprint_link_issues]: Footprint 'Terminal_1x20_P5.08mm' not found in library 'LC_PLC'.
    ; warning
    @(44.45 mm, 44.45 mm): Symbol X13 [X13_Outputs_20_pole_5.08_mm_300_V_...]
[footprint_link_issues]: Footprint 'Terminal_1x10_P5.08mm' not found in library 'LC_PLC'.
    ; warning
    @(99.06 mm, 39.37 mm): Symbol X15 [X15_Outputs_10_pole_5.08_mm_300_V_...]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 39.37 mm): Symbol K1 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 60.96 mm): Symbol K3 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 82.55 mm): Symbol K5 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 104.14 mm): Symbol K7 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 125.73 mm): Symbol K9 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 147.32 mm): Symbol K11 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 168.91 mm): Symbol K13 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 190.50 mm): Symbol K15 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(298.45 mm, 39.37 mm): Symbol K2 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(298.45 mm, 60.96 mm): Symbol K4 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(298.45 mm, 82.55 mm): Symbol K6 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 212.09 mm): Symbol K17 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(298.45 mm, 104.14 mm): Symbol K8 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(298.45 mm, 125.73 mm): Symbol K10 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 233.68 mm): Symbol K19 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(298.45 mm, 147.32 mm): Symbol K12 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(298.45 mm, 168.91 mm): Symbol K14 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 255.27 mm): Symbol K21 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(298.45 mm, 190.50 mm): Symbol K16 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(229.87 mm, 276.86 mm): Symbol K23 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(298.45 mm, 212.09 mm): Symbol K18 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(298.45 mm, 233.68 mm): Symbol K20 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(298.45 mm, 255.27 mm): Symbol K22 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Relay_SPDT_Finder_34.51_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(298.45 mm, 276.86 mm): Symbol K24 [FINDER-34.51]
[footprint_link_issues]: Footprint 'Terminal_1x06_P3.5mm' not found in library 'LC_PLC'.
    ; warning
    @(46.99 mm, 40.64 mm): Symbol X12 [X12_Sensor_supply_and_AI,_6_pole_3...]
[footprint_link_issues]: Footprint 'VQFN-HR-12_RNX_2x3mm' not found in library 'LC_PLC'.
    ; warning
    @(49.53 mm, 81.28 mm): Symbol U5 [LMR36015A]
[footprint_link_issues]: Footprint 'L_Bourns_SRP6540' not found in library 'LC_PLC'.
    ; warning
    @(97.79 mm, 69.85 mm): Symbol L1 [L]
[footprint_link_issues]: Footprint 'VQFN-HR-12_RNX_2x3mm' not found in library 'LC_PLC'.
    ; warning
    @(53.34 mm, 199.39 mm): Symbol U6 [LMR36006B]
[footprint_link_issues]: Footprint 'L_Bourns_SRN5040TA' not found in library 'LC_PLC'.
    ; warning
    @(101.60 mm, 187.96 mm): Symbol L2 [L]
[footprint_link_issues]: Footprint 'Terminal_2x04_P3.5mm' not found in library 'LC_PLC'.
    ; warning
    @(48.26 mm, 40.64 mm): Symbol X20 [X20_2x4]
[footprint_link_issues]: Footprint 'SOIC-20W_DFM' not found in library 'LC_PLC'.
    ; warning
    @(60.96 mm, 86.36 mm): Symbol U60 [ISOW1412]
[footprint_link_issues]: Footprint 'SOIC-20W_DFM' not found in library 'LC_PLC'.
    ; warning
    @(185.42 mm, 49.53 mm): Symbol U61 [ISOW1412]

***** Sheet /ac_c60r/

***** Sheet /efuse_u1_r/

***** Sheet /efuse_u2_c60r/

***** Sheet /rails/

***** Sheet /relay_supply/

***** Sheet /di_c60/

***** Sheet /relays_c60/

***** Sheet /analog/

***** Sheet /ports/

***** Sheet /conn_c60r/

 ** ERC messages: 39  Errors 0  Warnings 39

ERC report (2026-12-17T20:22:07+0300, Encoding UTF8)
Report includes: Errors, Warnings, Exclusions

***** Sheet /
[footprint_link_issues]: Footprint 'Terminal_1x03_P5.08mm' not found in library 'LC_PLC'.
    ; warning
    @(40.64 mm, 36.83 mm): Symbol X10 [X10_Supply_3_pole_5.08_mm_300_V_L+...]
[footprint_link_issues]: Footprint 'Fuse_Schurter_UMT250' not found in library 'LC_PLC'.
    ; warning
    @(83.82 mm, 33.02 mm): Symbol F2 [F]
[footprint_link_issues]: Footprint 'VSONP-8_DQJ_5x6mm' not found in library 'LC_PLC'.
    ; warning
    @(39.37 mm, 99.06 mm): Symbol Q3 [CSD19533Q5A]
[footprint_link_issues]: Footprint 'Terminal_1x15_P5.08mm' not found in library 'LC_PLC'.
    ; warning
    @(46.99 mm, 41.91 mm): Symbol X13 [X13_Outputs_15_pole_5.08_mm_300_V_...]
[footprint_link_issues]: Footprint 'Terminal_1x15_P5.08mm' not found in library 'LC_PLC'.
    ; warning
    @(45.72 mm, 76.20 mm): Symbol X15 [X15_Outputs_15_pole_5.08_mm_300_V_...]
[footprint_link_issues]: Footprint 'VQFN-40-1EP_RHA_6x6mm_P0.5mm' not found in library 'LC_PLC'.
    ; warning
    @(59.69 mm, 146.05 mm): Symbol U55 [TPS274C65AS]
[footprint_link_issues]: Footprint 'VQFN-40-1EP_RHA_6x6mm_P0.5mm' not found in library 'LC_PLC'.
    ; warning
    @(181.61 mm, 64.77 mm): Symbol U56 [TPS274C65AS]
[footprint_link_issues]: Footprint 'VQFN-40-1EP_RHA_6x6mm_P0.5mm' not found in library 'LC_PLC'.
    ; warning
    @(181.61 mm, 227.33 mm): Symbol U57 [TPS274C65AS]
[footprint_link_issues]: Footprint 'VQFN-40-1EP_RHA_6x6mm_P0.5mm' not found in library 'LC_PLC'.
    ; warning
    @(302.26 mm, 64.77 mm): Symbol U58 [TPS274C65AS]
[footprint_link_issues]: Footprint 'VQFN-40-1EP_RHA_6x6mm_P0.5mm' not found in library 'LC_PLC'.
    ; warning
    @(302.26 mm, 227.33 mm): Symbol U59 [TPS274C65AS]
[footprint_link_issues]: Footprint 'VQFN-HR-12_RNX_2x3mm' not found in library 'LC_PLC'.
    ; warning
    @(411.48 mm, 55.88 mm): Symbol U89 [LMR36006B]
[footprint_link_issues]: Footprint 'L_Bourns_SRN5040TA' not found in library 'LC_PLC'.
    ; warning
    @(462.28 mm, 44.45 mm): Symbol L50 [L]
[footprint_link_issues]: Footprint 'Terminal_1x06_P3.5mm' not found in library 'LC_PLC'.
    ; warning
    @(46.99 mm, 40.64 mm): Symbol X12 [X12_Sensor_supply_and_AI,_6_pole_3...]
[footprint_link_issues]: Footprint 'VQFN-HR-12_RNX_2x3mm' not found in library 'LC_PLC'.
    ; warning
    @(49.53 mm, 81.28 mm): Symbol U5 [LMR36015A]
[footprint_link_issues]: Footprint 'L_Bourns_SRP6540' not found in library 'LC_PLC'.
    ; warning
    @(97.79 mm, 69.85 mm): Symbol L1 [L]
[footprint_link_issues]: Footprint 'VQFN-HR-12_RNX_2x3mm' not found in library 'LC_PLC'.
    ; warning
    @(53.34 mm, 199.39 mm): Symbol U6 [LMR36006B]
[footprint_link_issues]: Footprint 'L_Bourns_SRN5040TA' not found in library 'LC_PLC'.
    ; warning
    @(101.60 mm, 187.96 mm): Symbol L2 [L]
[footprint_link_issues]: Footprint 'Terminal_2x04_P3.5mm' not found in library 'LC_PLC'.
    ; warning
    @(48.26 mm, 40.64 mm): Symbol X20 [X20_2x4]
[footprint_link_issues]: Footprint 'SOIC-20W_DFM' not found in library 'LC_PLC'.
    ; warning
    @(60.96 mm, 86.36 mm): Symbol U60 [ISOW1412]
[footprint_link_issues]: Footprint 'SOIC-20W_DFM' not found in library 'LC_PLC'.
    ; warning
    @(185.42 mm, 49.53 mm): Symbol U61 [ISOW1412]
[footprint_link_issues]: Footprint 'Terminal_2x09_P3.5mm' not found in library 'LC_PLC'.
    ; warning
    @(39.37 mm, 48.26 mm): Symbol X11 [X11_Inputs_2_x_9_pole_3.5_mm_1M_I0...]
[footprint_link_issues]: Footprint 'Terminal_2x12_P3.5mm' not found in library 'LC_PLC'.
    ; warning
    @(93.98 mm, 50.80 mm): Symbol X14 [X14_Inputs_2_x_12_pole_3.5_mm_3M_I...]

***** Sheet /dc_in/

***** Sheet /efuse_u1_t/

***** Sheet /efuse_u2_t/

***** Sheet /rails/

***** Sheet /di_c60/

***** Sheet /out_fast/

***** Sheet /hs_c60t/

***** Sheet /analog/

***** Sheet /ports/

***** Sheet /conn_c60t/

 ** ERC messages: 22  Errors 0  Warnings 22

ERC report (2026-12-17T20:21:54+0300, Encoding UTF8)
Report includes: Errors, Warnings, Exclusions

***** Sheet /
[footprint_link_issues]: Footprint 'RTC_Backup_Coin' not found in library 'LC_PLC'.
    ; warning
    @(62.23 mm, 334.01 mm): Symbol C10 [CP]
[footprint_link_issues]: Footprint 'LED_Kingbright_APHB1608' not found in library 'LC_PLC'.
    ; warning
    @(171.45 mm, 60.96 mm): Symbol LED6 [LED_BI]
[footprint_link_issues]: Footprint 'USB_C_Receptacle_GCT_USB4235_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(157.48 mm, 46.99 mm): Symbol X50 [USB4235]
[footprint_link_issues]: Footprint 'SW_SPDT_CK_JS102011SCQN_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(151.13 mm, 220.98 mm): Symbol S1 [JS102011]
[footprint_link_issues]: Footprint 'RJ45_Taoglas_TMJD4012BENL_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(241.30 mm, 49.53 mm): Symbol X1 [TMJD4012BENL]
[footprint_link_issues]: Footprint 'RJ45_Taoglas_TMJD4012BENL_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(241.30 mm, 130.81 mm): Symbol X2 [TMJD4012BENL]

***** Sheet /cpu/

***** Sheet /memory/

***** Sheet /safety_off/

***** Sheet /ethernet/

***** Sheet /slot_b2b/

***** Sheet /leds_c24/

 ** ERC messages: 6  Errors 0  Warnings 6

ERC report (2026-12-17T20:22:13+0300, Encoding UTF8)
Report includes: Errors, Warnings, Exclusions

***** Sheet /
[footprint_link_issues]: Footprint 'RTC_Backup_Coin' not found in library 'LC_PLC'.
    ; warning
    @(62.23 mm, 334.01 mm): Symbol C10 [CP]
[footprint_link_issues]: Footprint 'LED_Kingbright_APHB1608' not found in library 'LC_PLC'.
    ; warning
    @(222.25 mm, 158.75 mm): Symbol LED6 [LED_BI]
[footprint_link_issues]: Footprint 'USB_C_Receptacle_GCT_USB4235_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(157.48 mm, 46.99 mm): Symbol X50 [USB4235]
[footprint_link_issues]: Footprint 'SW_SPDT_CK_JS102011SCQN_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(151.13 mm, 220.98 mm): Symbol S1 [JS102011]
[footprint_link_issues]: Footprint 'RJ45_Taoglas_TMJD4012BENL_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(241.30 mm, 49.53 mm): Symbol X1 [TMJD4012BENL]
[footprint_link_issues]: Footprint 'RJ45_Taoglas_TMJD4012BENL_Vertical' not found in library 'LC_PLC'.
    ; warning
    @(241.30 mm, 130.81 mm): Symbol X2 [TMJD4012BENL]

***** Sheet /cpu/

***** Sheet /memory/

***** Sheet /safety_off/

***** Sheet /ethernet/

***** Sheet /slot_b2b/

***** Sheet /leds_c60/

 ** ERC messages: 6  Errors 0  Warnings 6

ERC report (2026-12-17T20:21:58+0300, Encoding UTF8)
Report includes: Errors, Warnings, Exclusions

***** Sheet /

***** Sheet /lcbus/

 ** ERC messages: 0  Errors 0  Warnings 0
```
