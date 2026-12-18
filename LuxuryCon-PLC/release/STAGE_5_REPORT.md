# Stage 5 report: production test, EVT plan, compliance plan, release check

| | |
|---|---|
| Document ID | LCP-REL-S5 |
| Version | P2 |
| Date | 2026-12-18 |
| Responsible role | Hardware release engineer (AI-assisted, not reviewed) |
| Status | STAGE 5 COMPLETE, WAITING FOR THE PROJECT OWNER'S APPROVAL. Plans and specifications only: no test done, no certificate exists. Nothing is TESTED |
| Requirements | Master prompt section 8 (Stage 5) |
| Related | STAGE_4_REPORT.md, DECISIONS_PENDING.md (DP-18 open), 12_Documentation/P2_change_log.md part H |
| Revision history | P2: first issue |

## Result

Every Stage 5 document is made by a script. `check_release.py` reports **71 checks passed, 0 failed**. Its first runs found real gaps, which were then fixed in the generators:
- BOM lines without an evidence label (housing, screws, light pipes, clips, labels, small-part summary rows);
- TBDs without an owner in the specification and PDF texts;
- two folder READMEs without a status line.

## Stage 5 tasks

| Task of the master prompt | State | File |
|---|---|---|
| PT-SPEC per product: every end-of-line test with method, equipment, limits, pass/fail | Done: 50 test rows LC-C24 (boards A, B, C), 51 LC-C60. Limits from the calculations (CALC) or our choice (PROPOSED) | [PT-SPEC-C24](../09_Testing_Validation/PT-SPEC-C24.md), [PT-SPEC-C60](../09_Testing_Validation/PT-SPEC-C60.md) |
| Test fixture: bed of nails on test points, loads, hipot station with interlock | Done: fixtures F-A, F-B, F-C on the KiCad test points; hipot station H with two-channel door interlock. Fixture drawing by the fixture maker: not done | same |
| Record format with serial traceability | Done: record columns, serial and MAC per board, failure handling | same |
| Production-test firmware spec | Done: UART 115200 8N1 on TP70/TP71, command table, order of tests, output format. Firmware itself not written | [LCP-FW-PT-01](../05_Firmware/LCP-FW-PT-01_Production_Test_Firmware.md) |
| EVT plan T-01 to T-12, plus inrush, temperature map, coating; T-08 first | Done: T-08 and T-14 first, then T-01 to T-07, T-09, T-13, T-10, T-11, T-12, T-15; sample size, equipment, data sheet | [EVT-PLAN-C24-C60](../09_Testing_Validation/EVT-PLAN-C24-C60.md) |
| Compliance plan: CE (LVD via IEC 61010-2-201, EMC via IEC 61000-6-2/6-4 with IEC 61131-2), RoHS/REACH, lab list, technical file index, UL later | Done as a plan, from web research of 2026-12-18 (READ / EXTRACT labels) | [LCP-CMP-001](../10_Compliance/LCP-CMP-001_Compliance_Plan.md), [RE-11](../99_Research_Evidence/RE-11_compliance.md) |
| Draft DoC marked "DRAFT, not signed" | Done for both families | [LC-C24](../10_Compliance/DoC_DRAFT_LC-C24.md), [LC-C60](../10_Compliance/DoC_DRAFT_LC-C60.md) |
| `check_release.py` | Done; also run by `design_check.py` | [tools/lcplc/check_release.py](../tools/lcplc/check_release.py) |

## Checks (console output, verbatim)

`python check_release.py` (exit 0):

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
ok    36 documents of the release have a status line
== 5. TBD only with an owner
ok    TBD without an owner: 0
RESULT: 71 checks passed, 0 failed
```

`python design_check.py` (exit 0), last lines:

```
78:ok   exit 0  pcb/mech.py
84:ok   exit 0  fab/verify.py
85:       RESULT: release folders consistent
86:ok   exit 0  build_docs.py
88:ok   exit 0  build_pdf_compact.py
89:ok   exit 0  build_pdf_c60.py
90:ok   exit 0  rfq_package.py
93:ok   exit 0  test_docs.py
94:ok   exit 0  compliance_docs.py
95:ok   exit 0  check_release.py
97:       RESULT: 71 checks passed, 0 failed
108:RESULT: steps and text check passed; read the designator list above
```

## What the compliance research found (details in RE-11)

- **Edition questions for the lab:**
  - The EU lists name EN IEC 61010-2-201:2018 and EN 61010-1:2010+A1:2019 (READ).
  - For EN 61131-2 the list names the **2007** edition (READ), but a 2025 edition was published (EXTRACT).
  - The EMC list we found (generated 2022) still names EN 61000-6-2:2005 and EN 61000-6-4:2007+A1:2011 (READ). No newer decision with the 2019 editions was found.
  - Owner of these questions: the compliance lead, before the lab order.
- **Labs:** no source showed one Shenzhen lab with both IEC 61010-2-201 and IEC 61131-2 in its accreditation scope. VDE (Germany) has EN 61131-2:2007 and the 2019 EMC editions in scope (READ). None of the labs was contacted.
- **EU market:** because LuxuryCon is outside the EU, an EU importer or authorised representative is required (Regulation (EU) 2019/1020 Art. 4, READ). Who that is: TBD; owner: project owner, before the first EU sale.
- **T variants and the LVD:** whether the LVD applies to the 24 V DC T variants is TBD; owner: compliance lead with the lab.

## Not verified

- No test of any kind: no hardware exists. Every limit is CALC or PROPOSED.
- EMC test levels are **not** in the plan. They must be read from the bought standards (M1-06).
- The list of safety checks and the EMC phenomena are ASSUMPTION from general knowledge, to be checked against the standards. The same goes for the conformity route (internal production control), the LVD voltage scope and the REACH/WEEE duties.
- The IPC-2221 current figures in check 3 are ASSUMPTION (formula from memory, not from the bought standard).
- Fixture maker, test equipment models and lab prices: not asked.
- `check_release.py` checks agreement between files. It cannot find an error that is the same in all of them.

## Decisions pending

- **DP-18** (IPC-A-610 Class 3 for assembly instead of Class 2) is still open.

## Human gates

1. Approval of Stage 5 by the project owner. Then Stage 6: the RFQ pack.
2. Review of PT-SPEC and the hipot station by a test engineer, and of the compliance plan by a compliance engineer or the chosen lab.
3. Purchase of the standards (EN IEC 61010-2-201, EN 61010-1, EN 61131-2, EN 61000-6-2/6-4).
4. Approval before any design file is sent to a lab or maker.
