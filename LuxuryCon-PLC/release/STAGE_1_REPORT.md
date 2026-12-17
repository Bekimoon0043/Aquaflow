# Stage 1 report: calculations, part choice and owner decisions

| | |
|---|---|
| Document ID | LCP-REL-S1 |
| Version | P2 |
| Date | 2026-12-17 |
| Responsible role | Hardware release engineer (AI-assisted, not reviewed) |
| Status | STAGE 1 COMPLETE, WAITING FOR THE OWNER'S APPROVAL. Nothing is TESTED |
| Requirements | HW-121 to HW-140 |
| Related | 05_Engineering_Calcs/, 12_Documentation/P2_change_log.md, DECISIONS_PENDING.md, RE-10 |
| Revision history | P2: first issue |

## Result

The ten calculations of Stage 1 exist as scripts. The 13 owner decisions of 2026-12-17 are applied to the design. One new decision is open: **DP-14**, the relay tracks on inner layers.

P2 is still a functional design: no pin-level schematic, no layout, no Gerber files.

Highest cabinet air at full load, with vent slots (CALC, +/-30 % on the internal rise):

| Variant | Stage 0 | Stage 1 | Highest site | Heat inside |
|---|---|---|---|---|
| LC-C24R | 25 degC | **45 degC** | 2,000 m | 11.0 W |
| LC-C24T | 56 degC | **56 degC** | 3,000 m | 9.3 W |
| LC-C60R | 37 degC | **50 degC** | 2,000 m | 17.3 W |
| LC-C60T | 62 degC | **62 degC** | 3,000 m | 11.0 W |

The R variants gain from the lower loads of DP-01 and from the 2,000 m limit of DP-02. The Stage 0 numbers were for 3,000 m.

## Results per calculation

| Topic | Result | File |
|---|---|---|
| Power and heat | Table above | [power_thermal.md](../05_Engineering_Calcs/power_thermal.md) |
| Hold-up | 12.7 ms needed, 22 to 24 ms available | [holdup.md](../05_Engineering_Calcs/holdup.md) |
| Insulation | 11 of 11 barriers have enough distance in the plan or as a layout rule; DP-14 is open | [insulation.md](../05_Engineering_Calcs/insulation.md) |
| Fuses | F1 3.15 A and F2 5 A, Schurter UMT 250. F1 breaks only 200 A | [fuses.md](../05_Engineering_Calcs/fuses.md) |
| Digital inputs | 1 k and 562 ohm meet type 1 and 3. The type 3 ON margin is only 0.05 V. Surge limit 500 V from a line to its common | [inputs.md](../05_Engineering_Calcs/inputs.md) |
| Analog inputs | No change since Stage 0 | [analog.md](../05_Engineering_Calcs/analog.md) |
| Outputs | Fast outputs: 1.23 W, 119 degC junction against 150 degC | [outputs.md](../05_Engineering_Calcs/outputs.md) |
| LEDs | No change since Stage 0 | [led.md](../05_Engineering_Calcs/led.md) |
| Timers | 6 counters and 4 pulse outputs at the same time, no conflict | [timers.md](../05_Engineering_Calcs/timers.md) |
| Cost | See below | [cost.md](../05_Engineering_Calcs/cost.md) |
| Relay space (extra) | 5 mm spacing fits in the same housing, in two rows | [relay_fit.md](../05_Engineering_Calcs/relay_fit.md) |

## Errors found in Stage 0 and corrected

| Error | Correction |
|---|---|
| T variants: the 12 V gate driver could not switch off the P-MOSFETs at 24 V. Q0.0 to Q0.3 would not have worked | One driver chip, TI DRV8844 (U53), replaces the driver and eight MOSFETs. Its fault line goes back to the processor |
| 40 V MOSFETs could not survive a surge at 1L+ to 3L+ | TVS SMBJ33A at each input, parts of 60 V or more behind it |
| Clamp diode GSOT36C is end of life | VGSOT36C (its own data sheet did not open: NOT VERIFIED) |
| Fuses had no part number and no check | Type chosen and calculated |

## Cost of the priced parts

**This is not the product cost.** 69 part lines have no price yet. They include the housing, the terminals and the bare boards. Assembly, test, freight, duty and the mould are not in it either.

| Variant | 10 units (USD each) | 100 units (USD each) | Largest item at 100 units |
|---|---|---|---|
| LC-C24R | 137.58 | 122.55 | Relays, 65.80 |
| LC-C24T | 69.28 | 53.22 | RS-485 and DMX isolators, 14.14 |
| LC-C60R | 241.35 | 227.82 | Relays, 157.92 |
| LC-C60T | 106.67 | 80.49 | Output drivers, 23.50 |

For 500 and 1,000 units the total is the same as for 100, because no price for these quantities was found and no discount was assumed. The DRV8844 price came from a page that does not state its currency.

## What changed and which files

- Full list with file and line: [P2_change_log.md](../12_Documentation/P2_change_log.md), part D.
- New scripts in `tools/lcplc/calc/`: `fuses.py`, `relay_fit.py`, `inputs.py`, `timers.py`, `cost.py`. Changed: `common.py`, `power_thermal.py`, `outputs.py`, `insulation.py`, `pinplan.py`.
- `stage0_check.py` is now `design_check.py`. It also runs the new calculations and looks for old Stage 0 text.
- Regenerated: schematic sheets, 7 placement plans, 4 BOMs, drawings, 2 design PDFs (43 and 45 pages), 2 RFQ packs, 3D models and 11 renders.
- Registers: requirements, risks, D-026 to D-029. Evidence: RE-10 version 0.2.

## Check results, verbatim

Command: `python design_check.py`, exit code 0.

```
== steps
ok   exit 0  calc/led.py
ok   exit 0  calc/power_thermal.py
ok   exit 0  calc/holdup.py
ok   exit 0  calc/analog.py
ok   exit 0  calc/pinplan.py
       The `.ioc` files are written by this script and **were not opened in STM32CubeMX** (not installed). Clock tree, DMA and EXTI line conflicts are Stage 2 work. Inputs on the same EXTI line number cannot both interrupt; event inputs must be assigned with that in mind.
ok   exit 0  calc/timers.py
       **Result: no conflict. 6 counters, or 3 A/B encoders, or any mix, run at the same time as 4 independent pulse outputs.**
       Timers used twice at the same time: none. Mixes of A/B and single counting per input pair without a timer conflict: 8 of 8.
       Timers used twice at the same time: none. Mixes of A/B and single counting per input pair without a timer conflict: 8 of 8.
ok   exit 0  calc/inputs.py
ok   exit 0  calc/outputs.py
ok   exit 0  calc/fuses.py
ok   exit 0  calc/relay_fit.py
       If the certifier refuses the inner-layer crossing, both rows need their own terminal row or a taller board. Estimate: about 33 mm more housing height (28 mm relay + 5 mm gap). That would come back as a decision.
       This check proves space and pin distances. It does not prove that the board can be routed: Stage 3 does.
ok   exit 0  calc/insulation.py
       **Result: 11 of 11 barriers have enough distance, measured in the plans or set as a layout rule. One question stays open for the certifier: the relay tracks on inner layers (below).**
ok   exit 0  calc/cost.py
ok   exit 0  compact_schematics.py
ok   exit 0  c60_schematics.py
ok   exit 0  compact_layout.py
       terminal row widths: top 75.0 mm, bottom 87.2 mm, board 101 mm
       PCB-C24R-A: 66 parts, 0 conflicts
       PCB-C24T-A: 56 parts, 0 conflicts
       PCB-C24-B: 21 parts, 0 conflicts
       PCB-C24-C: 6 parts, 0 conflicts
       DI group distance 1M-2M: 4.8 mm
ok   exit 0  c60_layout.py
       terminal rows: top 141.7 mm, bottom 159.6 mm, board 171 mm
       PCB-C60R-A: 112 parts, 0 conflicts
       PCB-C60T-A: 90 parts, 0 conflicts
       PCB-C60-B60: 17 parts, 0 conflicts
       DI group distances (mm): 1M-2M 4.4, 2M-3M 6.5, 3M-4M 6.5, 4M-5M 6.5
ok   exit 0  compact_bom.py
       LC-C24R 60 lines
       LC-C24T 67 lines
ok   exit 0  c60_bom.py
       LC-C60R 65 lines
       LC-C60T 67 lines
ok   exit 0  compact_drawings.py
ok   exit 0  c60_drawings.py
ok   exit 0  build_docs.py
       places not found: 0
ok   exit 0  build_pdf_compact.py
ok   exit 0  build_pdf_c60.py
ok   exit 0  rfq_package.py
       LC-C24 pdf True boms [33, 39, 19, 4] zip files 26 7.3 MB
       LC-C60 pdf True boms [37, 39, 19, 4] zip files 27 6.7 MB

== active parts and connectors of the BOM: named in a schematic sheet / in a placement plan
LC-C24R: 59 designators; not in a sheet: none; not in a plan: none
LC-C24T: 55 designators; not in a sheet: none; not in a plan: none
LC-C60R: 99 designators; not in a sheet: none; not in a plan: none
LC-C60T: 75 designators; not in a sheet: none; not in a plan: none

== old P1 text in generated P2 files
41 files read, 0 hits

RESULT: steps and text check passed; read the designator list above
```

What these checks do **not** show: they compare names, areas and text. They do not prove that the circuits work or that the boards can be routed. The designator check finds a name on any sheet; it does not compare nets.

The changed PDF pages were checked as images by sample, not all of them.

## Open items

1. **DP-14, owner decision.** The 250 V tracks of the second relay row must pass under the first row on inner layers. A certifier must accept this before the relay boards are laid out (Stage 3). Fallback: a housing about 33 mm taller (CALC). Stage 2 does not depend on it.
2. **F1 breaks 200 A only (READ).** The manual must ask for a circuit breaker of 10 A or less upstream. If the certifier wants 1,500 A, the fuse is larger and the mains area changes.
3. **Fast outputs at 100 kHz:** TI gives data below 50 kHz only. Test T-04 decides.
4. **Fast inputs:** the clamp limit equals the IC limit. Test T-10 decides. 200 kHz needs encoders with push-pull outputs, and the clock limit of I0.5 is NOT VERIFIED.
5. **NOT VERIFIED parts:** RE-10 section 4. Most important before Stage 2: KSZ8863RLLI, ATECC608C, the flash and the FRAM, 74LVC1G11, VGSOT36C and the electrolytic capacitors.
6. **No part number yet:** RTC backup part, crystals, USB-C, microSD, S1, J40, J60 to J63, terminal headers, Q2 and some diodes. Stage 2 needs them for the footprints.
7. **The IEC standards were not opened.** Distances come from TI application notes (READ); some input limits are from memory (ASSUMPTION).
8. **`.ioc` files were not opened in STM32CubeMX** (not installed).
9. C60R: about 6.8 mm between the AC pin of PS1 and the coil pin of K1, against 6.3 mm needed. The -V pin is about 1 mm from J61.
10. The thermal numbers are a model with +/-30 %. Test T-08 sets the final rating.
11. **Do not send the P2 RFQ packs yet.** Contact and due date are empty, and there is no pin-level design.

## Next

Stage 2 (pin-level KiCad schematics) starts only after the owner's written approval of this report.

| Approval | Name | Date |
|---|---|---|
| Stage 1 approved | | |
