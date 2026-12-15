# AUD-001 Assessment of the AquaFlow Controller Design Pack

| | |
|---|---|
| Document ID | LCP-AUD-001 |
| Version | 0.1 |
| Date | 2026-12-15 |
| Responsible role | Chief Industrial Automation Architect |
| Status | DRAFT for engineering review |
| Requirements covered | Master prompt section 3 and section 21 item 1 |
| Related documents | AUD-002, AUD-003, AUD-004, `aquaflow/hardware/controller-family/design-pack.html`, `reports/AquaFlow fountain controller hardware.md` |
| Revision history | 0.1 first issue |

Labels used in this project: **VERIFIED** (reliable evidence read at source), **PROPOSED** (engineering recommendation), **ASSUMPTION** (not yet verified), **TBD** (decision required), **BLOCKED** (essential information missing), **TESTED** (physically demonstrated). Nothing in the design pack is TESTED.

## 1. What was inspected

The whole of `design-pack.html` (eight sheets, the 3D model section, seven tables, the next-steps lists), the files beside it (`01-module-specifications.md`, `02-quote-requests.md`, `data/terminals.csv`, `data/key-parts.csv`, `data/site-sizing.csv`, three `.glb` models) and the research report and six sets of notes it was drawn from.

## 2. Verdict

The pack is a sound research-stage proposal for a **fountain show controller**. It is not a design for the **PLC ecosystem** this project now asks for. Its electrical direction (valve outputs first, two 24 V domains, external safety relay, computer module plus real-time microcontroller) can be carried forward as PROPOSED. It leaves five large areas empty: the PLC runtime, the programming environment, the simulator, the deployment protocol, and the China–Ethiopia manufacturing split. Eleven of its statements are assumptions that it presents with more confidence than the evidence carries; they are listed in section 4.

## 3. Statement-by-statement assessment

| # | Design pack statement | Label | Evidence | Action |
|---|---|---|---|---|
| 1 | "Every fountain controller on sale is a DMX show player that switches no valves" | ASSUMPTION as worded | True for the European players read at source (Syncronorm). OASE figures come from search extracts. The same research found two exceptions that integrate outputs: Crystal Fountains LEDPS300 and Redcoast cabinets | Reword to "the European packaged show players". Do not use "every" in sales material |
| 2 | Capacities 16 pumps, 512 valves, 32 lights, 10 ms clock, 1 s watchdog | VERIFIED in code | `aquaflow/backend/engine/siemens/contract.py` (contract v3). The four contract documents still describe v2 | Carry forward as the compatibility target. Update the documents |
| 3 | The physical Siemens path works | BLOCKED | Commissioning record says "Physical S7-1200: UNVERIFIED". Only the I-CAN relay cabinet has moved water | Test the existing contract on the S7-1215C before relying on it as a reference |
| 4 | Only unearthed SELV is allowed in the water, 30 V DC maximum in occupied basins, PELV not permitted | VERIFIED text | IEC 60364-7-702:2010 read at source | The five board-level consequences drawn from it are ASSUMPTION until a qualified reviewer confirms them. A new edition is in draft and was not read |
| 5 | Valve coils draw 0.2 to 1.4 A at 24 V DC | ASSUMPTION | Taken from AquaFlow's fixture catalogue, where some values are marked as estimates | Replace with manufacturer datasheets (research RE-04) and site measurements |
| 6 | The valves at LuxuryCon's sites are 24 V DC | BLOCKED | Not recorded anywhere. The installed cabinet switches valves through solid-state relay banks; the catalogue mentions "AC/DC 220/36/24 V" coils | Site survey. This decides the DO-16 output stage |
| 7 | No flyback diode; fast clamp releases a valve in 3.5 ms against 10 ms | VERIFIED for TI's test solenoid only | TI application note measurement, not a fountain valve | Many fountain valves are pilot-operated and take far longer to move water than the coil takes to release. Measure whether clamp speed matters for the valves actually used. **Research RE-04 overturns the advice for larger coils:** 16 outputs with 20 W coils at 5 operations a second would put about 17 W into the module (0.5 H assumed). An external freewheel path is now proposed (D-015) |
| 8 | Clamp energy about 0.4 W per channel at 5 operations a second | ASSUMPTION | Calculated with an unmeasured coil inductance of 0.5 H | Measure inductance; obtain repetitive-energy ratings (RE-04) |
| 9 | DO-16 on ST IPS8200HQ-1 (1 A) and TI TPS274C65 (2 A) | PROPOSED | Datasheets read at source for both | Thermal calculation at 60 °C with 16 channels on is missing |
| 10 | DI-16 on ADI MAX22190 | PROPOSED, weak evidence | ADI data came from search extracts and distributor pages | Read the datasheet at source (RE-04) |
| 11 | AIO-4 on ADI AD74413R, all four channels universal | PROPOSED, weak evidence | Search extracts only. Lead time of 39 weeks seen; rated to 105 °C | Decide whether separate input and output variants are cheaper and easier to source |
| 12 | DMX ports on ADI ADM2587E, 176 µs RDM turnaround, line bias | PROPOSED | The E1.11 copy read was marked superseded; RDM text (E1.20) not obtained; bias values from memory | Buy the current standards |
| 13 | HEAD on Raspberry Pi Compute Module 5 | PROPOSED | Price and production commitment to January 2036 VERIFIED. Rated −20 to +85 °C | Power draw, thermal behaviour at 60 °C, real-time latency and altitude are unverified. No alternative from a Chinese supplier was considered |
| 14 | A "small microcontroller" owns outputs and watchdog | TBD | No part chosen | Select (RE-02) |
| 15 | Module bus "isolated RS-485 or CAN FD" | TBD | Not decided | Decide (RE-02) |
| 16 | Module widths on an 18.8 mm grid; Phoenix ME-IO housing | ASSUMPTION | One price seen at one distributor. Dimensions, bus connector and pole counts not read | RE-04: ME-IO allows too little heat for DO-16; ME MAX is proposed instead (D-009). The 3D models inherit the old sizes |
| 17 | Safety chain: external certified relay removes power; controller only monitors; three watchdog layers | PROPOSED | Vendor guidance and one datasheet. ISO 13849-1 and IEC 62061 were not read | Review by a qualified functional-safety engineer |
| 18 | IEC 61131-2 immunity levels | ASSUMPTION | Values are from the 2003 edition | Obtain the current edition |
| 19 | Budget $180,000–560,000; 12–18 months | ASSUMPTION | Researchers' estimates. No quote obtained. The source notes contradict themselves ($150k–400k in the summary line) | Replace with quotes. The budget also excludes the PLC runtime and Engineering Studio entirely |
| 20 | 3D models | Concept only | Boxes at assumed sizes | Not manufacturing CAD |

## 4. Inconsistencies inside the pack

| # | Inconsistency | Where | Resolution proposed |
|---|---|---|---|
| C1 | Number of DMX ports on the HEAD: the research report says "two to four", the module table says two, and Sheet 1 draws none | Module table, Sheet 1, report | TBD-03 in AUD-004. Proposal: two on the HEAD, more through DMX-4 |
| C2 | "Five-module family" in the budget heading, six module types in the table (HEAD plus five) | Budget heading | Use "HEAD plus five I/O module types" everywhere |
| C3 | PWR-MON does fusing and distribution in the research report; it only monitors in the pack and specification | Report table vs `01-module-specifications.md` | Keep monitoring only (this project's rule: no safety-critical switching through a monitoring board) |
| C4 | AIO-4 count for the 64-valve site: one in the report's reference set, two in Sheet 6 (seven pumps need seven speed references) | Report, Sheet 6 | Two is arithmetically right. If drives take speed over Modbus RTU, zero are needed. Depends on TBD-07 |
| C5 | DO-16 current described as "0.7 to 1 A" and as "1 A"; group current never stated | Module table, parts table | State per-channel and per-group ratings after the thermal calculation |
| C6 | DI-16 has two isolated groups (cabinet, basin) in the specification; the pack table does not mention it | Specification vs pack | Keep two groups; it follows from the SELV reading |
| C7 | Stage 0 sells a cabinet built on a Siemens PLC; LuxuryCon states it does not want to relabel a Siemens PLC | Stages section | Treat the Siemens rack as a test reference and optional interim offer, not as the product. Decision D-004 |
| C8 | The pack calls a PLC programming runtime "optional"; this project requires one | Whole pack | Superseded. See the architecture documents |
| C9 | 60 °C fanless target against a computer module whose behaviour at that ambient is unverified, and an installation altitude (Addis Ababa) above the 2,000 m the standard assumes | Parts section | Thermal and altitude verification become explicit requirements |

## 5. What the pack does not contain

1. PLC runtime: no execution engine, task model, memory model or instruction set.
2. AquaFlow Engineering Studio: no editors, compiler, project format, hardware configuration or debugger design.
3. Simulator: none.
4. Deployment: no application package format, transfer, validation or activation procedure.
5. Module bus: no protocol, addressing or discovery.
6. Manufacturing: no China–Ethiopia responsibility split, no RFQ for a Chinese partner, no Ethiopian workshop plan.
7. Electrical calculations: no power budget, thermal calculation, fuse selection or copper sizing.
8. Schematics, board layouts, firmware: none exist.
9. Mechanical: no verified housing, no drawings.
10. Verification: no test matrix.

## 6. What to carry forward

- The compatibility interfaces (existing Siemens contract, Art-Net/sACN input, Modbus TCP server) so today's AquaFlow can drive the first prototype. PROPOSED.
- Two 24 V domains with safety-rated isolation. PROPOSED, pending qualified review.
- External safety relay; controller never claims a safety function. PROPOSED.
- Valve output module as the first I/O module. PROPOSED.
- Linux computer module plus a real-time microcontroller. PROPOSED, with the change that the PLC scan runs on the microcontroller side (see architecture).
