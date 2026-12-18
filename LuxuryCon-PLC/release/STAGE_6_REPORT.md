# Stage 6 and final report: LC-C24 / LC-C60 revision P2, from design package to RFQ package

| | |
|---|---|
| Document ID | LCP-REL-S6 |
| Version | P2 |
| Date | 2026-12-18 |
| Responsible role | Hardware release engineer (AI-assisted, not reviewed) |
| Status | STAGE 6 COMPLETE. The package is ready to send for quotation of EVT prototypes once contact data, an NDA and the owner's approval exist. The product is NOT released for production and NOT tested |
| Requirements | Master prompt sections 9 and 10 |
| Related | STAGE_0_REPORT.md to STAGE_5_REPORT.md, DECISIONS_PENDING.md, 12_Documentation/P2_change_log.md part I |
| Revision history | P2: first issue |

## 1. Done

| Deliverable | Path |
|---|---|
| RFQ package (folder) | `13_Manufacturing_RFQ/RFQ_LC-C24_C60_P2/` |
| RFQ package (ZIP, 46 MB, 237 files; not in git, made by `rfq_p2.py`) | `13_Manufacturing_RFQ/RFQ_LC-C24_C60_P2.zip` |
| Read-me: what is complete, what is PROPOSED, sign-offs needed | `13_Manufacturing_RFQ/RFQ_LC-C24_C60_P2/README.md` |
| Cover letter | `.../01_Cover_Letter.md` |
| Scope by phase A-E (review; layout review and DFM / DFT; EVT 5 of each variant; tests; series 100 / 500 / 1,000), price, lead time and payment terms per phase | `.../02_Scope_by_Phase.md` |
| Response form: phases, unit cost (PCB, components, assembly, test, coating, packaging), NRE (stencil, fixture, programming and more), shipping, 164 part lines, alternates, questions, rules. Every price field empty; no target price | `.../03_RFQ_Response_Form.xlsx` |
| Rules: ownership and confidentiality, no substitutions, first-article inspection, serial traceability, golden sample | `.../04_Rules.md` |
| Questions: 27 items (KSZ8863RLLI, ISOW1412, ISO1212, Phoenix-class plugs, PS1 fuse, vertical RJ45, DP-19 copper, stack, land patterns, part heights, RE-10 open items) | `.../05_Questions.md` |
| Texts 01, 02, 04, 05 as one PDF | `.../RFQ-LC-C24_C60-P2.pdf` |
| All Stage 4 board files, design PDFs, product BOMs, drawings, calcs (without our cost estimate), test and compliance documents, RE-10; manifest and hashes | `.../boards/`, `design/`, `bom/`, `drawings/`, `calcs/`, `test/`, `compliance/`, `research/`, `MANIFEST.md`, `SHA256SUMS.txt` |
| Generator of the package | `tools/lcplc/rfq_p2.py` |
| One command for every output | `tools/lcplc/build_all.py` |
| Earlier stages | Stage 0-3: `release/STAGE_0..3_REPORT.md`; Stage 4: `release/<board>_P2/`; Stage 5: `09_Testing_Validation/`, `05_Firmware/LCP-FW-PT-01_Production_Test_Firmware.md`, `10_Compliance/`, `tools/lcplc/check_release.py` |

Superseded: the P1 packs in `07_Manufacturing_China/RFQ_LC-C24/` and `RFQ_LC-C60/` (made before the layout; never sent).

## 2. Checks (console output, verbatim)

Proof of `build_all.py`: `release/` deleted, then `python build_all.py`, then `python check_release.py`.

```
release/ exists after delete: no
```

`python build_all.py` (ERC and DRC of every board are in its output):

```
ok   exit 0  calc/led.py  (0 s)
ok   exit 0  calc/power_thermal.py  (0 s)
ok   exit 0  calc/holdup.py  (0 s)
ok   exit 0  calc/analog.py  (0 s)
ok   exit 0  calc/pinplan.py  (0 s)
ok   exit 0  calc/timers.py  (0 s)
ok   exit 0  calc/inputs.py  (0 s)
ok   exit 0  calc/outputs.py  (0 s)
ok   exit 0  calc/fuses.py  (0 s)
ok   exit 0  calc/relay_fit.py  (72 s)
ok   exit 0  calc/insulation.py  (0 s)
ok   exit 0  calc/impedance.py  (5 s)
       checks failed: 0
ok   exit 0  calc/schematic_values.py  (0 s)
ok   exit 0  kicad/build.py  (34 s)
       ok    A-C24R: ERC errors 0, warnings 0
       ok    A-C24T: ERC errors 0, warnings 0
       ok    B-C24: ERC errors 0, warnings 0
       ok    C-LCBUS: ERC errors 0, warnings 0
       ok    A-C60R: ERC errors 0, warnings 0
       ok    A-C60T: ERC errors 0, warnings 0
       ok    B60: ERC errors 0, warnings 0
       all boards: no violation
ok   exit 0  compact_schematics.py  (0 s)
ok   exit 0  c60_schematics.py  (0 s)
ok   exit 0  compact_layout.py  (0 s)
ok   exit 0  c60_layout.py  (0 s)
ok   exit 0  compact_bom.py  (0 s)
ok   exit 0  c60_bom.py  (0 s)
ok   exit 0  calc/cost.py  (0 s)
ok   exit 0  compact_drawings.py  (0 s)
ok   exit 0  c60_drawings.py  (0 s)
ok   exit 0  pcb/build_pcb.py A-C24R  (127 s)
       not finished by the router: none
ok   exit 0  pcb/build_pcb.py A-C24T  (169 s)
       not finished by the router: none
ok   exit 0  pcb/build_pcb.py A-C60R  (198 s)
       not finished by the router: none
ok   exit 0  pcb/build_pcb.py A-C60T  (200 s)
       not finished by the router: none
ok   exit 0  pcb/build_pcb.py B-C24  (200 s)
       not finished by the router: none
ok   exit 0  pcb/build_pcb.py B60  (200 s)
       not finished by the router: none
ok   exit 0  pcb/build_pcb.py C-LCBUS  (200 s)
       not finished by the router: none
ok   exit 0  pcb/drc_all.py  (112 s)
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
ok   exit 0  pcb/mech.py  (8 s)
       checks failed: 0
ok   exit 0  pcb/shots.py  (35 s)
ok   exit 0  fab/release.py  (137 s)
ok   exit 0  fab/verify.py  (0 s)
       RESULT: release folders consistent
ok   exit 0  build_docs.py  (0 s)
ok   exit 0  build_pdf_compact.py  (3 s)
ok   exit 0  build_pdf_c60.py  (3 s)
ok   exit 0  rfq_package.py  (2 s)
ok   exit 0  test_docs.py  (0 s)
       written 09_Testing_Validation/PT-SPEC-C24.md 17868 chars
       written 09_Testing_Validation/PT-SPEC-C60.md 18244 chars
ok   exit 0  compliance_docs.py  (0 s)
       written 10_Compliance/DoC_DRAFT_LC-C24.md 2712 chars
       written 10_Compliance/DoC_DRAFT_LC-C60.md 2712 chars
       written 10_Compliance/LCP-CMP-001_Compliance_Plan.md 17279 chars
ok   exit 0  rfq_p2.py  (8 s)
       RESULT: package complete: 13_Manufacturing_RFQ\RFQ_LC-C24_C60_P2, 164 part lines, 27 questions
ok   exit 0  check_release.py  (2 s)
       RESULT: 71 checks passed, 0 failed
BUILD_ALL RESULT: all steps passed in 10.4 min
build_all exit=0
```

`python check_release.py` after it:

```
== 1. designators, MPN and quantity
ok    A-C24R: schematic and release BOM name the same 239 designators
ok    A-C24R: MPN equal in schematic and release BOM
ok    A-C24R: pick-and-place = BOM without DNP (239 parts)
ok    A-C24R: every designator is printed in the schematic PDF
ok    A-C24T: schematic and release BOM name the same 297 designators
ok    A-C24T: MPN equal in schematic and release BOM
ok    A-C24T: pick-and-place = BOM without DNP (297 parts)
ok    A-C24T: every designator is printed in the schematic PDF
ok    A-C60R: schematic and release BOM name the same 387 designators
ok    A-C60R: MPN equal in schematic and release BOM
ok    A-C60R: pick-and-place = BOM without DNP (387 parts)
ok    A-C60R: every designator is printed in the schematic PDF
ok    A-C60T: schematic and release BOM name the same 442 designators
ok    A-C60T: MPN equal in schematic and release BOM
ok    A-C60T: pick-and-place = BOM without DNP (442 parts)
ok    A-C60T: every designator is printed in the schematic PDF
ok    B-C24: schematic and release BOM name the same 197 designators
ok    B-C24: MPN equal in schematic and release BOM
ok    B-C24: pick-and-place = BOM without DNP (196 parts)
ok    B-C24: every designator is printed in the schematic PDF
ok    B60: schematic and release BOM name the same 242 designators
ok    B60: MPN equal in schematic and release BOM
ok    B60: pick-and-place = BOM without DNP (241 parts)
ok    B60: every designator is printed in the schematic PDF
ok    C-LCBUS: schematic and release BOM name the same 14 designators
ok    C-LCBUS: MPN equal in schematic and release BOM
ok    C-LCBUS: pick-and-place = BOM without DNP (14 parts)
ok    C-LCBUS: every designator is printed in the schematic PDF
ok    LC-C24R: product BOM (112 designators) agrees with the board BOMs
ok    LC-C24T: product BOM (123 designators) agrees with the board BOMs
ok    LC-C60R: product BOM (176 designators) agrees with the board BOMs
ok    LC-C60T: product BOM (181 designators) agrees with the board BOMs
== 2. processor pins: .ioc files against the KiCad netlists
ok    B-C24: 107 labelled pins of LC-C24.ioc have the same net name in the netlist
ok    B60: 92 labelled pins of LC-C60.ioc have the same net name in the netlist
== 3. ratings: specification against calculations
ok    sensor supply R variants: spec 0.3 A = power_thermal 0.3 A
ok    sensor supply T variants: spec 0.4 A = power_thermal 0.4 A
ok    module supply C24T: spec 1.8 A = power_thermal 1.8 A
ok    module supply C60R / C60T: spec ('0.25', '1.8') = power_thermal 0.25 / 1.8 A
ok    eFuse U1_R: design load 0.3 A = rated sensor 0.3 A
ok    eFuse U1_T: design load 0.4 A = rated sensor 0.4 A
ok    eFuse U2_C60R: design load 0.25 A = rated sys 0.25 A
ok    eFuse U2_T: design load 1.8 A = rated sys 1.8 A
ok    eFuse U1_R: current limit 0.35 A above the load 0.3 A
ok    eFuse U1_T: current limit 0.45 A above the load 0.4 A
ok    eFuse U2_C60R: current limit 0.30 A above the load 0.25 A
ok    eFuse U2_T: current limit 1.99 A above the load 1.8 A
ok    relay common: 2.4 mm in 70 um copper carries 10.1 A at 20 K rise (IPC-2221, ASSUMPTION), spec 8 A
ok    relay output: 1.5 mm in 70 um copper carries 7.2 A at 20 K rise (IPC-2221, ASSUMPTION), spec 2 A
ok    relay ratings in the specification: 2 A per output, 8 A per common
ok    relay ratings in the specification: 2 A per output, 8 A per common
ok    analog accuracy: CALC ('0.26', '0.81') % within spec ('0.5', '1.0') %
ok    PT-SPEC-C24: BOARD_ID limit of LC-C24R uses the CALC value 0.66 V
ok    PT-SPEC-C24: BOARD_ID limit of LC-C24T uses the CALC value 1.21 V
ok    PT-SPEC-C24: hipot routine values equal insulation.md
ok    PT-SPEC-C60: BOARD_ID limit of LC-C60R uses the CALC value 1.77 V
ok    PT-SPEC-C60: BOARD_ID limit of LC-C60T uses the CALC value 2.32 V
ok    PT-SPEC-C60: hipot routine values equal insulation.md
== 4. evidence labels and status lines
ok    A-C24R: every BOM line has an evidence label
ok    A-C24T: every BOM line has an evidence label
ok    A-C60R: every BOM line has an evidence label
ok    A-C60T: every BOM line has an evidence label
ok    B-C24: every BOM line has an evidence label
ok    B60: every BOM line has an evidence label
ok    C-LCBUS: every BOM line has an evidence label
ok    BOM-LC-C24R: every line has an evidence label
ok    BOM-LC-C24T: every line has an evidence label
ok    BOM-LC-C60R: every line has an evidence label
ok    BOM-LC-C60T: every line has an evidence label
ok    schematic_values.md: 33 rows, each with a basis label
ok    42 documents of the release have a status line
== 5. TBD only with an owner
ok    TBD without an owner: 0
RESULT: 71 checks passed, 0 failed
check_release exit=0
```

After the run, the hand-written stage reports and `release/.gitattributes` were taken back from git (`build_all.py` does not write them).

Comparison of the rebuilt boards with the committed Stage 4 boards (UUIDs and zone fills ignored): six boards identical. A-C24T: 83 track segments added and 41 removed, with the same copper length on every net, layer and width (0 differences in 484 groups). The rebuilt files are committed, so git equals the `build_all.py` output.

The response form has 17 SUM formulas. They were not recalculated here (no LibreOffice installed); Excel computes them on opening, and every input cell is empty.

## 3. Not verified

| Item | Reason |
|---|---|
| Any test of the hardware | No board exists. All ratings are CALC or PROPOSED |
| Layout quality | AI-made layout; DRC 0 errors is not a review by a layout engineer |
| Land patterns of Phoenix MSTBVA / MCV and Samtec FW / CLP; heights of F1, F2, J63, U53, U55-U59 | Maker drawings not checked (asked in Q-12 to Q-14) |
| 0.20 / 0.15 mm in 70 um copper | Maker confirmation pending (DP-19, Q-09) |
| Lifecycle, RoHS, MSL and most prices of the parts | Not checked per part; asked in the form |
| IPC-2221 track current in `check_release.py` | Formula from memory (ASSUMPTION) |
| EMC test levels, standard editions, conformity route | Standards not bought; lab not asked (LCP-CMP-001) |
| Gerber files in an independent viewer | Not opened in a second tool |
| Response form formulas | Not recalculated here (no LibreOffice) |

## 4. Decisions pending

None. All 19 owner decisions are taken (DP-01 to DP-15 on 2026-12-17; DP-16 to DP-19 on 2026-12-18; DP-18: Class 2 everywhere for the EVT lot, decide again before the series).

Before sending the package, the project owner must: set the contact and due date in `rfq_p2.py`, sign an NDA with each maker, and approve the sending. My recommendation: send to at least three makers, and order phase C only after their DFM reports (phase B).

## 5. Human gates still required before production

1. Independent electronics engineer review of the schematics and layout
2. The manufacturer's DFM review
3. EVT prototype tests passed with reports
4. An insulation and safety review by the certifier
5. EMC and LVD lab tests
6. CE file signed
7. A written release by LuxuryCon

The design is not production-ready. It is a package for quotation and EVT prototypes.
