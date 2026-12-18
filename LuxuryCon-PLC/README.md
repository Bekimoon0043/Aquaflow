# LuxuryCon PLC

LuxuryCon's own industrial controller and its programming software, AquaFlow Engineering Studio. Boards are made in China; the product is assembled, programmed and tested in Ethiopia.

**State on 2026-12-17: milestone M0 plus a proposed design package (functional schematics, placement plans, BOMs, 3D model). Pin-level schematics exist only for the LC-C24 and LC-C60. There is no PCB layout, no board, no firmware and no test result.** Every design statement is a proposal until a qualified engineer has signed it.

## Read in this order

| # | Document | Answers |
|---|---|---|
| 1 | [Project charter](00_Project_Management/Project_Charter.md) | What we build and who decides |
| 2 | [Critical questions](00_Project_Management/Audit/AUD-004_Critical_Engineering_Questions.md) | What we need from you now |
| 3 | [First prototype scope](00_Project_Management/First_Prototype_Scope.md) | What the first controller must do |
| 4 | [System architecture](01_System_Architecture/System_Architecture.md) | How it works |
| 5 | [Technology selection](01_System_Architecture/Technology_Selection_Report.md) | Which processor, bus and runtime, and why |
| 6 | [China and Ethiopia matrix](07_Manufacturing_China/Manufacturing_Responsibility_Matrix.md) | Who makes what |
| 7 | [Cost model](11_Procurement_Budget/Cost_Model.xlsx) | What it may cost; estimates, no quotes |
| 8 | [Roadmap](00_Project_Management/Development_Roadmap.xlsx) | Phases and the next milestone, task by task |

## The first assignment, item by item

| # | Item | File |
|---|---|---|
| 1 | Design-pack assessment | [AUD-001](00_Project_Management/Audit/AUD-001_Design_Pack_Assessment.md) |
| 2 | Repository assessment | [AUD-002](00_Project_Management/Audit/AUD-002_AquaFlow_Repository_Assessment.md) |
| 3 | Requirements register | [Requirements_Register.xlsx](00_Project_Management/Requirements_Register.xlsx) |
| 4 | Contradictions and gaps | [AUD-003](00_Project_Management/Audit/AUD-003_Contradictions_and_Missing_Information.md) |
| 5 | Architecture | [System](01_System_Architecture/System_Architecture.md), [hardware](01_System_Architecture/Hardware_Architecture.md), [software](01_System_Architecture/Software_Architecture.md), [communication](01_System_Architecture/Communication_Architecture.md) |
| 6 | Manufacturing matrix | [Matrix](07_Manufacturing_China/Manufacturing_Responsibility_Matrix.md) |
| 7 | Technology selection | [Report](01_System_Architecture/Technology_Selection_Report.md) |
| 8 | Component research | [Component_Research.md](02_Hardware_Engineering/Component_Research.md) |
| 9 | Critical questions | [AUD-004](00_Project_Management/Audit/AUD-004_Critical_Engineering_Questions.md) |
| 10 | First prototype | [Scope](00_Project_Management/First_Prototype_Scope.md) |
| 11 | Budget and risks | [Cost_Model.xlsx](11_Procurement_Budget/Cost_Model.xlsx), [Risk_Register.xlsx](00_Project_Management/Risk_Register.xlsx) |
| 12 | Roadmap | [Development_Roadmap.xlsx](00_Project_Management/Development_Roadmap.xlsx) |

Also: [decision log](00_Project_Management/Decision_Log.md), [site survey form](00_Project_Management/Site_Survey_Form.xlsx), [research evidence](99_Research_Evidence/).

## Release work for LC-C24 and LC-C60: revision P2 (2026-12-17)

Stages 0 to 5 of the release plan are done and approved: corrected design, calculations, pin-level schematics, PCB layout in KiCad, fabrication and assembly files in `release/<board>_P2/`, production test, EVT plan and compliance plan. Stage 6 made the RFQ package for the PCB / PCBA company in `13_Manufacturing_RFQ/RFQ_LC-C24_C60_P2/`. All 19 owner decisions are taken. The files are for quoting and building EVT prototypes: the layout still needs an independent engineer's review, and the product is **not released for production. Nothing is tested.**

| Document | Content |
|---|---|
| [release/STAGE_0_REPORT.md](release/STAGE_0_REPORT.md) | Stage 0: what changed, check results, open items |
| [release/STAGE_1_REPORT.md](release/STAGE_1_REPORT.md) | Stage 1: calculations, part choice, owner decisions |
| [release/STAGE_2_REPORT.md](release/STAGE_2_REPORT.md) | Stage 2: schematics, ERC output. Approved |
| [release/STAGE_3_REPORT.md](release/STAGE_3_REPORT.md) | Stage 3: PCB layout, DRC output, layer pictures, human review list. Approved |
| [release/STAGE_4_REPORT.md](release/STAGE_4_REPORT.md) | Stage 4: Gerber, drill, BOM, pick-and-place, drawings, programming notes, STEP; check output. Approved |
| [release/STAGE_5_REPORT.md](release/STAGE_5_REPORT.md) | Stage 5: production test specs, test firmware spec, EVT plan, compliance plan with draft DoC, `check_release.py` output. Approved |
| [release/STAGE_6_REPORT.md](release/STAGE_6_REPORT.md) | Stage 6 and final report: done, checks (build_all.py proof, ERC, DRC, check_release.py), not verified, human gates |
| [13_Manufacturing_RFQ/RFQ_LC-C24_C60_P2](13_Manufacturing_RFQ/RFQ_LC-C24_C60_P2/README.md) | Stage 6: RFQ package (cover letter, scope by phase, response form, rules, questions, all board files); ZIP made by `rfq_p2.py`. Not sent: needs contact data, an NDA and the owner's approval |
| [09_Testing_Validation](09_Testing_Validation/) and [10_Compliance](10_Compliance/) | PT-SPEC, EVT plan, LCP-CMP-001 compliance plan, DoC drafts (not signed) |
| [DECISIONS_PENDING.md](DECISIONS_PENDING.md) | 19 decisions of the owner, with options and cost. All decided (DP-16 to DP-19 on 2026-12-18) |
| [P2_change_log.md](12_Documentation/P2_change_log.md) | Every finding, the change, the file and line, the evidence |
| [05_Engineering_Calcs](05_Engineering_Calcs/) | Calculations, made by the scripts in [tools/lcplc/calc](tools/lcplc/calc/) |
| [RE-10](99_Research_Evidence/RE-10_release_parts.md) | Data-sheet check of every part, and what is NOT VERIFIED |
| [LCP-FW-REQ-01](05_Firmware/LCP-FW-REQ-01_Firmware_Requirements.md) | Firmware requirements that the hardware depends on |

To rebuild: run the scripts in `tools/lcplc/calc/` (each writes its own Markdown file), then the generators listed below, then `python build_docs.py`, then the PDF builders and `python rfq_package.py`. Stage 5: `python test_docs.py`, `python compliance_docs.py`, then `python check_release.py` (must end with 0 failed). **Everything in one command:** `python build_all.py` in `tools/lcplc` (about 10 min; `--no-pcb` keeps the saved boards).

## Design package LCP-DP-001 (2026-12-16)

**[LC-PLC_Design_Package_P1.pdf](12_Documentation/LC-PLC_Design_Package_P1.pdf)**, 70 pages, for manufacturers and design partners. It covers:

- a Siemens benchmark (RE-05);
- the 17-module family, with 32-channel DI/DQ as the primary configuration, and the feasibility of every requested module;
- the 3D model;
- power and thermal budgets;
- per module: the specification, functional schematic, PCB placement plan and main-part BOM;
- the prototype test plan and open items.

Revision P1a (2026-12-16) corrects LC-DI32 / DI16: the ISO1228 needs a field supply, so each input group now has its own L+ and M on P40 (RE-08).

**Status: PROPOSED.** The package has no Gerber files and no tested hardware. It is for review and quotation, not for production.

| Content | Location |
|---|---|
| Functional schematics, 11 sheets | [03_PCB_Design/Schematics](03_PCB_Design/Schematics/) |
| PCB placement plans, 17 | [03_PCB_Design/Placement](03_PCB_Design/Placement/) |
| BOMs, 17 + all | [02_Hardware_Engineering/BOM](02_Hardware_Engineering/BOM/) |
| 3D model (Blender, glTF) and renders | [04_Mechanical_Engineering/CAD](04_Mechanical_Engineering/CAD/) |
| Generators | [tools/lcplc](tools/lcplc/) |

**Rebuild the package from `tools/lcplc/`, in this order:**

1. `python schematics.py ../../03_PCB_Design/Schematics`, `python pcb_layout.py` and `python bom.py`.
2. `blender -b --factory-startup --python blender_model.py -- <CAD dir> renders` (Cycles on the CPU, about 3 min).
3. `python build_pdf.py` (needs Microsoft Edge).

## Design package LCP-DP-002: LC-C24 compact controller (P2, 2026-12-17)

**[LC-C24_Compact_Controller_Design_Package_P2.pdf](12_Documentation/LC-C24_Compact_Controller_Design_Package_P2.pdf)**, 43 pages, for manufacturers.

The LC-C24 is an all-in-one CPU in the class of a 12-input / 8-output compact PLC. The benchmark is the S7-200 SMART CPU SR20 / ST20, studied in RE-07. It comes in two variants:

- **LC-C24R:** 100-240 V AC supply, 10 relay outputs.
- **LC-C24T:** 24 V DC supply, 10 transistor outputs.

Both variants have 14 DI, 2 AI, 2 x Ethernet, RS-485 and DMX. Both are programmed from AquaFlow and take up to 8 LC-PLC modules on LC-BUS. On day one, AquaFlow reaches the controller through its existing Modbus TCP driver, using a holding-register mirror.

The parts are checked in RE-08 and RE-10.

| Content | Location |
|---|---|
| Functional schematics CSC-01 to CSC-10 | [03_PCB_Design/Schematics_LC-C24](03_PCB_Design/Schematics_LC-C24/) |
| Pin-level schematics, 7 KiCad 9 projects (also LC-C60), with PDF, netlist, BOM and ERC report. Build: `python kicad/build.py` in `tools/lcplc/` | [03_PCB_Design/KiCad](03_PCB_Design/KiCad/) |
| PCB placement plans (4) | [03_PCB_Design/Placement_LC-C24](03_PCB_Design/Placement_LC-C24/) |
| BOMs | [BOM-LC-C24R.csv](02_Hardware_Engineering/BOM/BOM-LC-C24R.csv), [BOM-LC-C24T.csv](02_Hardware_Engineering/BOM/BOM-LC-C24T.csv) |
| Outline and wiring drawings | [04_Mechanical_Engineering/Drawings_LC-C24](04_Mechanical_Engineering/Drawings_LC-C24/) |
| 3D model, glTF with modules, renders 11-16 | [04_Mechanical_Engineering/CAD](04_Mechanical_Engineering/CAD/) |

**Rebuild the package from `tools/lcplc/`:**

1. Run these four generators:
   - `python compact_schematics.py ../../03_PCB_Design/Schematics_LC-C24`
   - `python compact_layout.py ../../03_PCB_Design/Placement_LC-C24`
   - `python compact_bom.py ../../02_Hardware_Engineering/BOM`
   - `python compact_drawings.py ../../04_Mechanical_Engineering/Drawings_LC-C24`
2. `blender -b --factory-startup --python blender_compact.py -- ../../04_Mechanical_Engineering/CAD renders`
3. `python build_pdf_compact.py`

**Status: PROPOSED.** The package has no Gerber files and no tested hardware.

## Design package LCP-DP-003: LC-C60 compact controller (P2, 2026-12-17)

**[LC-C60_Compact_Controller_Design_Package_P2.pdf](12_Documentation/LC-C60_Compact_Controller_Design_Package_P2.pdf)**, 45 pages, for manufacturers.

The LC-C60 is the 60-I/O sister of the LC-C24, in the class of a 36-input / 24-output compact PLC. The benchmark is the S7-200 SMART CPU SR60 / ST60, read from the owner's photos and the maker's manual (RE-07, RE-09). It comes in two variants:

- **LC-C60R:** 100-240 V AC supply (IRM-60-24), 24 relay outputs in 6 commons of 4.
- **LC-C60T:** 24 V DC supply, 4 fast push-pull + 20 high-side transistor outputs.

Both variants have 36 DI in five isolated groups (18 x ISO1212), 2 AI, 2 x Ethernet, RS-485 and DMX, in a 175 x 158 x 95 mm housing with vent slots. Board B60 reuses the LC-C24 CPU circuit and board C is the same part, so one firmware image runs both products. Decisions: D-022. Requirements: HW-131 to HW-140. Risk: R-26.

| Content | Location |
|---|---|
| Functional schematics CSC60-01/02/06/07/08/11 (+ shared CSC-03/04/05/09/10) | [03_PCB_Design/Schematics_LC-C60](03_PCB_Design/Schematics_LC-C60/) |
| PCB placement plans (3 + board C of the LC-C24) | [03_PCB_Design/Placement_LC-C60](03_PCB_Design/Placement_LC-C60/) |
| BOMs | [BOM-LC-C60R.csv](02_Hardware_Engineering/BOM/BOM-LC-C60R.csv), [BOM-LC-C60T.csv](02_Hardware_Engineering/BOM/BOM-LC-C60T.csv) |
| Outline and wiring drawings | [04_Mechanical_Engineering/Drawings_LC-C60](04_Mechanical_Engineering/Drawings_LC-C60/) |
| 3D model, glTF family, renders 21-25 | [04_Mechanical_Engineering/CAD](04_Mechanical_Engineering/CAD/) |

**Rebuild from `tools/lcplc/`:** `python c60_schematics.py`, `python c60_layout.py`, `python c60_bom.py`, `python c60_drawings.py` (they write to the folders above by default), then `blender -b --factory-startup --python blender_c60.py -- ../../04_Mechanical_Engineering/CAD renders`, then `python build_pdf_c60.py`.

**Rating at full load with vent slots (CALC, +/-30 % on the internal rise):** C24R 45 degC and C60R 51 degC, up to 2,000 m. C24T 57 degC and C60T 63 degC, up to 3,000 m. Above 2,000 m use the 24 V DC variants (DP-02).

**Open before layout:** ISO1212 stock, and the parts listed as NOT VERIFIED in RE-10.

**Check everything:** `python design_check.py` in `tools/lcplc/` runs all calculations, generators and checks, including KiCad DRC of the saved boards (a few minutes). The layout itself is built by `tools/lcplc/pcb/build_pcb.py <board>` in KiCad's Python (hours for the C60 boards). The manufacturing files come from `python tools/lcplc/fab/release.py` (about 15 minutes; `fab/verify.py` checks them again). Results: [05_Engineering_Calcs](05_Engineering_Calcs/), [DECISIONS_PENDING.md](DECISIONS_PENDING.md), stage reports in [release](release/).

## Manufacturing request packages (RFQ) for both controllers

| Package | Send this file |
|---|---|
| LC-C24 | [07_Manufacturing_China/RFQ_LC-C24/RFQ_LC-C24_package.zip](07_Manufacturing_China/RFQ_LC-C24/) |
| LC-C60 | [07_Manufacturing_China/RFQ_LC-C60/RFQ_LC-C60_package.zip](07_Manufacturing_China/RFQ_LC-C60/) |

Each zip holds the request for quotation (PDF), PCBA BOMs per board, the design package PDF, schematics, placement plans, drawings, engineering BOMs, the 3D model and a manifest. The request asks one PCB / PCBA company to quote:

1. PCB design: schematic capture and layout.
2. PCB fabrication.
3. Turnkey assembly.
4. Coating.
5. Test fixture and tests.
6. Prototype housings.
7. Shipping to Addis Ababa.

**The packages contain no Gerber files.** The layout is part of the quoted work, and LuxuryCon approves the schematics (gate G1) and the Gerbers (gate G2) before any board is made (D-023).

Before sending, set `CONTACT` and `DUE` at the top of `tools/lcplc/rfq_package.py`, run it again, and sign an NDA with the vendor.

## Labels

VERIFIED: read in a reliable source or in the code. PROPOSED: our recommendation. ASSUMPTION: not checked. TBD: decision needed. BLOCKED: information missing. TESTED: shown on real hardware. Nothing is TESTED yet.

## Rebuild

`python 00_Project_Management/tools/build_registers.py` writes the register, risk, roadmap and cost workbooks **and overwrites what was typed into them**. It never overwrites an existing survey form. Then run `00_Project_Management/tools/recalc_excel.ps1` on them. `python 01_System_Architecture/tools/build_diagrams.py` draws the diagrams.
