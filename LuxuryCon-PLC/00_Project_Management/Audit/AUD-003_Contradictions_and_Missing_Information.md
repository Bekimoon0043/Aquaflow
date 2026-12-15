# AUD-003 Contradictions and Missing Information

| | |
|---|---|
| Document ID | LCP-AUD-003 |
| Version | 0.1 |
| Date | 2026-12-15 |
| Responsible role | Chief Industrial Automation Architect |
| Status | DRAFT for engineering review |
| Requirements covered | Master prompt section 3 ("validate all of them") and section 21 item 4 |
| Related documents | AUD-001, AUD-002, AUD-004, Decision_Log.md |
| Revision history | 0.1 first issue |

This report collects every contradiction and gap found across four sources: the master project brief, the design pack, the AFC-1 pack and the AquaFlow repository. Each row names who must close it.

## 1. Contradictions between the project brief and the existing research

| # | Brief | Existing research | Why it matters | Resolution |
|---|---|---|---|---|
| X1 | A PLC ecosystem with an execution engine and IEC 61131-3 languages | A fixed-function show controller; a PLC runtime is "optional" | Changes the core of the HEAD: a show player needs a command buffer, a PLC needs a scan engine, memory model, compiler and debugger | The brief governs. Architecture is redrawn around a runtime (SYS-ARC) |
| X2 | "Main processor board" and "real-time control board" as separate items | One carrier board with a computer module and a microcontroller on it | Two boards let the real-time board be built and tested first and survive a change of computer module | PROPOSED: two boards in the HEAD housing, joined by a defined connector |
| X3 | Do not relabel a Siemens PLC | Stage 0 sells a branded cabinet on a Siemens PLC | Brand position | The Siemens rack becomes a test reference; selling it is the owner's choice (D-004) |
| X4 | Hybrid China–Ethiopia manufacturing | Supplier research was global and found nothing for Ethiopia | Architecture must suit local final assembly: no fine-pitch rework locally, boards arrive tested, provisioning is local | New research RE-03; matrix in `07_Manufacturing_China/` |
| X5 | Supported for 10–15 years | Computer module commitment to January 2036 (about 9 years) | The main processor will need a successor within the product's life | The processor board is a replaceable sub-assembly behind a stable interface (X2) |
| X6 | "The Linux processor must not be the sole mechanism for time-critical control" | The pack puts output timing on the microcontroller but leaves the control logic location open | Decides where the PLC program runs | PROPOSED: the PLC scan runs on the real-time board |
| X7 | First prototype operates a real pump and valves | No verified valve or drive electrical data exists | The output stage cannot be designed responsibly yet | Site survey is the first task of the next milestone |
| X8 | Output protection for inductive loads must be sound | The pack says "no flyback diode"; AFC-1 recommends flyback diodes | RE-04 shows that driver chips alone fail with 20 W coils at 5 operations a second | Resolved for AFC-1's direction: external freewheel path, final part after measurement (D-015) |

## 2. Contradictions inside the existing material

The nine design-pack inconsistencies are C1–C9 in AUD-001. The four repository contradictions are R1–R4 in AUD-002. The AFC-1 conflicts are in AUD-002 section 4. They are not repeated here; all are tracked in the decision log or the requirements register.

## 3. Module naming and capacity reconciliation

| Module | Name fixed as | Capacity fixed as | Still open |
|---|---|---|---|
| HEAD | HEAD (assembly of HEAD-CPU and HEAD-RT boards) | Serves the existing contract: 16 pumps, 512 valves, 32 lights | Number of DMX ports on the HEAD (TBD-03); whether the real-time board has its own Ethernet (TBD-04) |
| DO-16 | DO-16S (standard) and DO-16H (high current) | 16 high-side 24 V DC outputs in two groups of eight | Channel and group current ratings, after valve data and thermal calculation (TBD-01, TBD-02) |
| DI-16 | DI-16 | 16 inputs in two isolated groups of eight, two with pulse capture | Input type thresholds from the current IEC 61131-2 edition |
| AIO-4 | AIO-4, or AI-4 and AO-4 | Four analog channels | Universal channels or separate input and output variants (TBD-06) |
| DMX-4 | DMX-4 | Four individually isolated DMX512/RDM ports | Own Ethernet for stand-alone node use (TBD-05) |
| PWR-MON | PWR-MON | Monitoring only: supply voltages, safety-relay status, enable line | Whether its functions fold into the HEAD-RT board for small systems |

"Module family" means the HEAD plus five I/O module types. The phrase "five-module family" is retired.

## 4. Missing information

### 4.1 Site and load facts (owner and site engineer)

| # | Missing | Blocks | Label |
|---|---|---|---|
| M1 | Supply voltage and type (AC or DC) of the valves on LuxuryCon's sites | DO-16 output stage | BLOCKED |
| M2 | Coil current, inrush, resistance and inductance of those valves | Driver choice, thermal and clamp-energy calculation | BLOCKED |
| M3 | Whether the valves are direct-acting or pilot-operated, and their real opening and closing times | Whether fast electrical turn-off has any value | BLOCKED |
| M4 | Cable lengths and cross-sections from cabinet to valves | Voltage drop, fuse selection | BLOCKED |
| M5 | Pump drive model, speed reference type (0–10 V or 0/4–20 mA), Modbus support | AIO-4 scope; whether analog outputs are needed at all | BLOCKED |
| M6 | Whether basins are entered by the public (occupied) or not | Which wiring-rule case applies | BLOCKED |
| M7 | Moving-nozzle drive types and their interfaces | DMX profile work; possible pulse outputs | BLOCKED |
| M8 | Ratings and exact type of the installed relay boards | Coexistence and replacement plan | BLOCKED |

### 4.2 Engineering facts (to be closed by research or measurement)

| # | Missing | Closed by |
|---|---|---|
| M9 | Repetitive clamp-energy ratings of the output switch ICs | RE-04, then bench test |
| M10 | Datasheet-level verification of the ADI parts (inputs, analog, RS-485) | RE-04 |
| M11 | Verified dimensions, bus connector and pole counts of the housing family | RE-04, then samples |
| M12 | Computer module power draw, thermal behaviour at 60 °C, real-time latency | RE-02, then measurement |
| M13 | Microcontroller selection and module bus selection | RE-02, decisions D-006, D-007 and D-008 |
| M14 | Runtime technology and its licence terms | RE-01, decision D-005 |
| M15 | Current editions of IEC 61131-2, IEC 61010-2-201, ANSI E1.11, E1.20 | Purchase of standards |
| M16 | Derating for installation above 2,000 m | Standards text and component data |

### 4.3 Regulatory and commercial facts (local professionals)

| # | Missing | Closed by |
|---|---|---|
| M17 | Qualified confirmation of the SELV reading of IEC 60364-7-702 and of Ethiopian electrical installation rules | Compliance consultant; Ethiopian electrical authority |
| M18 | Ethiopian customs classification, duties and taxes for imported board assemblies and parts | Licensed customs broker (RE-03 gives the starting point) |
| M19 | Foreign-currency access and payment terms for paying Chinese suppliers | LuxuryCon's bank |
| M20 | Supplier quotations for boards, assembly, housings, test laboratory | RFQs |
| M21 | Which markets beyond Ethiopia are targeted in the first three years | Owner |
| M22 | Product liability position and insurance | Lawyer, insurer |

### 4.4 Organisation

| # | Missing | Consequence |
|---|---|---|
| M23 | A named, qualified electronics engineer responsible for schematic review | No schematic can pass gate G2 without one |
| M24 | A named functional-safety reviewer | The safety boundary stays PROPOSED |
| M25 | Size and skills of the team available for the runtime and Studio | The software roadmap durations are assumptions until staffed |

## 5. Assumptions that must not become specifications

These appear in the existing material without verification and are held at ASSUMPTION in the requirements register:

1. Valves are 24 V DC with coils of 0.2–1.4 A.
2. Coil inductance of 0.5 H.
3. Housing grid of 18.8 mm and the module widths derived from it.
4. 60 °C fanless operation of the HEAD.
5. The SELV board-level consequences.
6. All cost and schedule figures.
7. That the Siemens contract works on a physical PLC.
8. That fast clamp turn-off improves visible valve timing.
