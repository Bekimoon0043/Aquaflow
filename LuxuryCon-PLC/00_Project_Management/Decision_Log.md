# Decision Log

| | |
|---|---|
| Document ID | LCP-PM-007 |
| Version | 0.2 |
| Date | 2026-12-16 |
| Responsible role | Chief Industrial Automation Architect; Project owner decides |
| Status | Living document. **No decision is approved yet** |
| Requirements covered | All with status TBD |
| Related documents | AUD-003, AUD-004, Technology_Selection_Report.md |
| Revision history | 0.1 first issue; 0.2 added D-017 to D-019 (module family, LCP-DP-001) |

| ID | Question | Proposal | Reason | Decided by | Needs first | State |
|---|---|---|---|---|---|---|
| D-001 | One or two boards in the HEAD? | Two: HEAD-CPU and HEAD-RT | The processor can be replaced; control lives without Linux | Owner, electronics engineer | – | PROPOSED |
| D-002 | Where does the PLC program run? | On HEAD-RT only | The brief forbids Linux as the only time-critical part | Electronics and runtime engineers | – | PROPOSED |
| D-003 | What happens to the AFC-1 design? | Stop it as a separate board. Use its operating rules, fault list and test plan here; use its DMX ideas in DMX-4 | Two hardware projects split a small team | Owner | Q-18 | PROPOSED |
| D-004 | What is the Siemens rack for? | Test reference. Selling cabinets with it is a separate business choice | LuxuryCon does not want a relabelled Siemens PLC | Owner | Q-19 | PROPOSED |
| D-005 | PLC runtime | Own small core with bytecode | Technology_Selection_Report.md, section 2 | Owner, runtime engineer | M1-09; offers; lawyer | PROPOSED |
| D-006 | Microcontrollers | STM32H563 for HEAD-RT; STM32G0B1 for modules | Section 4 | Electronics engineer | ST longevity in writing; stock | PROPOSED |
| D-007 | Module bus | CAN FD, 10 ms cycle, 2 Mbit/s data; separate enable line; second bus for lighting | Section 5 | Embedded engineer | M1-10 | PROPOSED |
| D-008 | Linux computer module | Raspberry Pi CM5, 2 GB / 16 GB, no radio | Section 3 | Electronics engineer | Heat test at 60 °C; offer for phyCORE-i.MX 93 | PROPOSED |
| D-009 | Housing family | Phoenix Contact ME MAX for modules, 35 mm for DO-16; HEAD open. For series production see D-017 | RE-04: ME-IO cannot carry the heat of DO-16 | Mechanical engineer | Samples | PROPOSED |
| D-010 | DMX ports on the HEAD | Two | Enough for small sites; more through DMX-4 | Owner | – | PROPOSED |
| D-011 | Ethernet on HEAD-RT | Leave space, do not fit | Keeps the network away from the real-time side | Electronics engineer | – | PROPOSED |
| D-012 | DMX-4 with its own Ethernet | No | Simpler; HEAD already receives Art-Net and sACN | Owner | – | PROPOSED |
| D-013 | Analog module type | Open | Depends on the pump drives | Electronics engineer | Q-05 | TBD |
| D-014 | Music from the controller | Later | Not needed for the first prototype | Owner | Q-11 | PROPOSED |
| D-015 | Valve driver and turn-off path | TI TPS274C65 with an external freewheel path | RE-04: the chip alone cannot absorb fast switching of 20 W coils | Electronics engineer | M1-01, M1-02, M1-11 | PROPOSED |
| D-016 | Work split China and Ethiopia | Tested boards from China; product completed in Ethiopia | Manufacturing_Responsibility_Matrix.md | Owner | Customs ruling | PROPOSED |
| D-017 | Series housing | Aluminium 6063 extrusion with PC/ABS covers for series production; ME MAX (D-009) stays for prototypes and pilot | 32 outputs or 16 relays in 35 mm need a heat path; RE-04, RE-06, LCP-DP-001 | Owner, mechanical engineer | Quote for die, profile, covers; thermal test | TBD |
| D-018 | Module family | 17 modules, 32-channel DI/DQ primary; DQ16H is a 2 A module, not a half DQ32; DR16 at 2 A all-on; TI with one isolated area | Owner requirement 2026-12-16; LCP-DP-001 section 3 | Owner, electronics engineer | Review of LCP-DP-001 | PROPOSED |
| D-019 | Maximum modules per HEAD | 40 (SYS-004), with 4 A logic per bus segment and LC-PS for further segments | CAN FD addressing and logic power budget | Electronics engineer | Bus load test (M1-10) | PROPOSED |
| D-020 | Compact controller LC-C24 | Add an all-in-one CPU in the class of a 12 DI / 8 DQ compact PLC (benchmark SR20 / ST20, RE-07): LC-C24R (AC, 10 relays) and LC-C24T (24 V DC, 10 transistor outputs), 14 DI, 2 AI, 2 x Ethernet, RS-485, DMX, LC-BUS for up to 8 modules; same STM32H563 as HEAD-RT, no Linux | Owner request 2026-12-16; LCP-DP-002 | Owner, electronics engineer | Review of LCP-DP-002 | PROPOSED |
| D-021 | LC-C24 parts after RE-08 | 14 x ISO1211 (ISO1228 needs a field supply and had no stock), KSZ8863RLLI (industrial temperature), IRM-30-24 with 24V_SYS limited to 0.25 A on the C24R (75 % at 60 degC), FM25V02A FRAM, RS-485 500 kbit/s class (ISOW1412); LC-DI32 corrected to 4 x L+ / M on P40 | RE-08 component evidence | Electronics engineer | Phase B part confirmation | PROPOSED |
| D-022 | LC-C60 compact controller (60 I/O) on the LC-C24 platform | 175 x 125 x 95 mm housing with vent slots; 36 DI in 5 groups with 18 x ISO1212; C60R 24 Finder 34.51 relays in 6 commons of 4 with IRM-60-24 (45 W at 60 degC); C60T 4 fast push-pull + 5 x TPS274C65; board B60 reuses the LC-C24 CPU circuit, board C identical | RE-09, LCP-DP-003 | Electronics engineer | Phase A review | PROPOSED |
| D-023 | Manufacturing request: the vendor makes the PCB layout | RFQ packages for LC-C24 and LC-C60 contain functional design, BOMs and tests but no Gerbers. Line 1 of the RFQ is schematic capture and layout; LuxuryCon approves schematics (G1) and Gerbers (G2) before any board is made; keys and serial numbers stay in Ethiopia (LCP-MFG-001) | No layout tool or electronics engineer in-house; fake Gerbers would be unsafe | Project owner | Before sending the RFQ | PROPOSED |
| D-024 | Revision P2 of LC-C24 and LC-C60 | All 15 findings of the release review and the errors found while checking are corrected in the generators; P1 is withdrawn | 12_Documentation/P2_change_log.md, RE-10 | Owner | Approval of release/STAGE_0_REPORT.md | PROPOSED |
| D-025 | Engineering choices in P2 | U50 ISO7740F; OUT_EN also needs PFAIL_N; CPU hold-up from its own 820 uF capacitor; two TVS back to back at the DC input; separate power cable to board C; Modbus writing off by default | 05_Engineering_Calcs/, RE-10 | Electronics engineer | Review of P2 | PROPOSED |
| D-026 | Owner decisions DP-01 to DP-13 | **Decided by the project owner on 2026-12-17.** DP-01: vent slots, lower loads on the mains variants, 24 V DC variants for the first Ethiopian sites. DP-02: 24 V DC variants only above 2,000 m, permanent. DP-03: STM32H563ZIT in LQFP144. DP-04: 7 x ISO1212. DP-05: 6 fast inputs. DP-06: 6 A on 2L+, 1.8 A module supply. DP-07: honest relay ratings, diode at every DC valve. DP-08: 5 mm between relays, two rows on the C60R. DP-09: vertical Taoglas RJ45. DP-10: Modbus writing off by default. DP-11: 85 degC parts stay. DP-12: fault line only on Q1.0 / Q1.1. DP-13: PNP sensors only. Changes D-021 (inputs) and the package in D-006 | Options and reasons in DECISIONS_PENDING.md | Owner | Thermal test T-08, or a new owner decision | DECIDED |
| D-027 | Stage 0 of the P2 release | Report approved by the project owner on 2026-12-17, Stage 1 started | release/STAGE_0_REPORT.md | Owner | - | DECIDED |
| D-028 | Engineering choices of Stage 1 | Fast outputs: one DRV8844 replaces gate drivers and MOSFETs, because the old circuit could not switch off at 24 V. U52 ISO7721F returns its fault. Fuses Schurter UMT 250 (F1 3.15 A, F2 5 A). Input resistors Vishay MMA 0204, TVS after them. SMBJ33A at every L+ terminal. X2 capacitor C1 removed | 05_Engineering_Calcs/, RE-10 | Electronics engineer | Review of Stage 1 | PROPOSED |
| D-029 | Relay tracks and housing height (DP-14) | **Option B, decided by the project owner on 2026-12-17.** Housing 158 mm instead of 125 mm for LC-C24 and LC-C60; replaces the height in D-022. All 250 V relay tracks stay on the two outer layers. LC-C60R: X13 20 poles (1L-4L, bottom), X15 10 poles (5L, 6L, top), X12 and X20/X21 at the bottom | 05_Engineering_Calcs/relay_fit.md | Owner | New mould and front cover: quote | DECIDED |
| D-030 | Stage 2 approved; clock backup (DP-15) | **Option D, decided by the project owner on 2026-12-17.** No clock backup on the CPU board; C10 and R10 are removed. The option board OB-BAT (CR2032) gives the backup. Stage 2 approved, Stage 3 (PCB layout) started | DECISIONS_PENDING.md, release/STAGE_2_REPORT.md | Owner | Test T-11 with OB-BAT | DECIDED |

To approve: the decider writes name and date in the state column, and the architect changes the linked requirement in the register.
