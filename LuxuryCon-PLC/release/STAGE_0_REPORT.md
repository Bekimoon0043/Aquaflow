# Stage 0 report: P1 errors corrected, revision P2 issued

| | |
|---|---|
| Document ID | LCP-REL-S0 |
| Version | P2 |
| Date | 2026-12-17 |
| Responsible role | Hardware release engineer (AI-assisted, not reviewed) |
| Status | STAGE 0 COMPLETE, WAITING FOR THE OWNER'S APPROVAL. Nothing is TESTED |
| Requirements | HW-121 to HW-140 |
| Related | 12_Documentation/P2_change_log.md, DECISIONS_PENDING.md, RE-10 |
| Revision history | P2: first issue |

## Result

The 15 review findings are confirmed and corrected, or are written down as an owner decision. Nine more errors were found while checking and are corrected or listed. P2 is still a functional design: no pin-level schematic, no layout, no Gerber files.

**The main result is a limit, not a fix.** With every output and supply at full load and vent slots in the housing, the highest cabinet air temperature is (CALC, +/-30 % on the internal rise):

| Variant | Max cabinet air | Limited by |
|---|---|---|
| LC-C24R | 25 degC | AC/DC module |
| LC-C24T | 56 degC | 85 degC parts |
| LC-C60R | 37 degC | AC/DC module |
| LC-C60T | 62 degC | 85 degC parts |

The AC/DC modules are also stated by their maker for 2,000 m only. Addis Ababa is at 2,355 m.

## Where the result differs from the review

| Review | P2 | Reason |
|---|---|---|
| U50 = ISO7741F | ISO7740F | Four outputs need four forward channels; the ISO7741F has three |
| One SMBJ33CA at the DC input | Two TVS back to back and an 80 V or 100 V MOSFET | TI: one bidirectional TVS does not work with this controller |
| LED current 1-2 mA by resistor | 3 mA, dimmed to 1.5 mA average | The driver is specified from 3 mA |
| Two independent pulse outputs | Four | TIM1 and TIM15-17 give four timers |
| Measured close-out time | Budget of 12.7 ms | There is no hardware to measure |

## What changed and which files

- Full list with file and line: [P2_change_log.md](../12_Documentation/P2_change_log.md).
- New: `05_Engineering_Calcs/`, `tools/lcplc/calc/` (7 scripts), `tools/lcplc/pins/` (ST pin data), `release_data.py`, `build_docs.py`, `stage0_check.py`, `DECISIONS_PENDING.md`, `RE-10_release_parts.md`, `LCP-FW-REQ-01`, this report.
- Regenerated as P2: 16 schematic sheets, 7 placement plans, 4 BOMs, 4 drawings, 2 design PDFs (43 and 45 pages), 2 RFQ packs, 3D models and 11 renders.
- Removed: the P1 PDF and HTML of both products. They stay in the git history.
- Registers: HW-122 to HW-136, R-25, R-26, D-024 to D-026.

## Check results, verbatim

Command: `python stage0_check.py`, exit code 0.

```
== steps
ok   exit 0  calc/led.py
ok   exit 0  calc/power_thermal.py
ok   exit 0  calc/holdup.py
ok   exit 0  calc/analog.py
ok   exit 0  calc/outputs.py
ok   exit 0  calc/insulation.py
ok   exit 0  calc/pinplan.py
       The `.ioc` files are written by this script and **were not opened in STM32CubeMX** (not installed). Clock tree, DMA and EXTI line conflicts are Stage 2 work. Inputs on the same EXTI line number cannot both interrupt; event inputs must be assigned with that in mind.
ok   exit 0  compact_schematics.py
ok   exit 0  c60_schematics.py
ok   exit 0  compact_layout.py
       terminal row widths: top 75.0 mm, bottom 87.2 mm, board 101 mm
       PCB-C24R-A: 65 parts, 0 conflicts
       PCB-C24T-A: 56 parts, 0 conflicts
       PCB-C24-B: 21 parts, 0 conflicts
       PCB-C24-C: 6 parts, 0 conflicts
       DI group distance 1M-2M: 4.8 mm
ok   exit 0  c60_layout.py
       terminal rows: top 141.7 mm, bottom 159.6 mm, board 171 mm
       PCB-C60R-A: 111 parts, 0 conflicts
       PCB-C60T-A: 90 parts, 0 conflicts
       PCB-C60-B60: 17 parts, 0 conflicts
       DI group distances (mm): 1M-2M 4.4, 2M-3M 6.5, 3M-4M 6.5, 4M-5M 6.5
ok   exit 0  compact_bom.py
       LC-C24R 59 lines
       LC-C24T 65 lines
ok   exit 0  c60_bom.py
       LC-C60R 63 lines
       LC-C60T 65 lines
ok   exit 0  compact_drawings.py
ok   exit 0  c60_drawings.py
ok   exit 0  build_docs.py
       places not found: 0
ok   exit 0  build_pdf_compact.py
ok   exit 0  build_pdf_c60.py
ok   exit 0  rfq_package.py
       LC-C24 pdf True boms [31, 37, 19, 4] zip files 26 7.3 MB
       LC-C60 pdf True boms [35, 37, 19, 4] zip files 27 6.7 MB

== active parts and connectors of the BOM: named in a schematic sheet / in a placement plan
LC-C24R: 61 designators; not in a sheet: none; not in a plan: none
LC-C24T: 64 designators; not in a sheet: none; not in a plan: none
LC-C60R: 99 designators; not in a sheet: none; not in a plan: none
LC-C60T: 84 designators; not in a sheet: none; not in a plan: none

== old P1 text in generated P2 files
41 files read, 0 hits

RESULT: steps and text check passed; read the designator list above
```

What these checks do **not** show: they compare names, areas and text. They do not prove that the circuits work. The designator check finds a name on any sheet; it does not compare nets.

The overlap check was also given three wrong placements on purpose, and it reported all three.

The PDF pages were looked at as images: every page of both packages once, and the changed pages again after the last corrections.

## Open items

1. **13 owner decisions**: [DECISIONS_PENDING.md](../DECISIONS_PENDING.md). DP-01, DP-02 and DP-03 come first.
2. **Parts with NOT VERIFIED data**: RE-10 section 4. Most important: KSZ8863RLLI, ATECC608C, the flash and the FRAM, the fuses and the varistor.
3. **IEC distances are from memory** (ASSUMPTION). The standards were not opened.
4. **`.ioc` files were not opened in STM32CubeMX** (not installed).
5. MOSFETs, electrolytic capacitors, connectors and the RTC backup part have no part number yet (Stage 1 and 2).
6. C60R: about 6.8 mm between the AC pin of PS1 and the coil pin of K1, against 6.3 mm needed. The -V pin is about 1 mm from J61.
7. Surge at 1L+ to 3L+ against the 40 V MOSFETs: not calculated yet (Stage 1).
8. The small USB protection part U18 was added to the plans after the last render, so it is missing in the 3D pictures.
9. **Do not send the P2 RFQ packs yet.** DP-01 to DP-03 can change the power module, the processor and the ratings. Contact and due date are also empty.

## Next

Stage 1 (calculations and part choice) starts only after the owner's written approval of this report.

| Approval | Name | Date |
|---|---|---|
| Stage 0 approved | | |
