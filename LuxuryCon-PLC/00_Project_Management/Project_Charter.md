# Project Charter: LuxuryCon PLC

| | |
|---|---|
| Document ID | LCP-PM-001 |
| Version | 0.1 |
| Date | 2026-12-15 |
| Responsible role | Chief Industrial Automation Architect |
| Status | DRAFT for owner approval |
| Requirements covered | Master prompt sections 2, 4, 20, 22 |
| Related documents | Requirements_Register.xlsx, Risk_Register.xlsx, Development_Roadmap.xlsx, Decision_Log.md |
| Revision history | 0.1 first issue |

## 1. Purpose

LuxuryCon will design, own and manufacture an industrial programmable controller and its programming environment, **AquaFlow Engineering Studio**. The first market is fountain automation: pumps, valves, sensors and lights. The product is LuxuryCon's own hardware, firmware, runtime and software. It is not a relabelled third-party PLC.

## 2. What is being built

| Part | Content |
|---|---|
| Controller hardware | HEAD (main processor board and real-time control board) and the I/O modules DO-16, DI-16, AIO-4, DMX-4, PWR-MON, in DIN-rail housings on an internal module bus |
| Firmware and runtime | Bootloaders, module firmware, real-time PLC runtime, communication, diagnostics, secure update |
| AquaFlow Engineering Studio | Project and hardware configuration, visual fountain programming, Structured Text, Ladder, Function Block Diagram, Sequential Function Chart, compiler, simulator, debugger, deployment |
| Manufacturing system | Manufacturing data packages for Chinese suppliers; assembly, provisioning, test and calibration in Ethiopia |
| Evidence | Requirements traceability, test records, compliance file |

## 3. Manufacturing model

Board fabrication, component sourcing and surface-mount assembly are contracted in China. Final assembly, firmware loading and provisioning, wiring, functional test, calibration, serial-number registration, packaging and cabinet building are done by LuxuryCon in Ethiopia. Signing keys, source code and native design files stay under LuxuryCon's control. The responsibility matrix is `07_Manufacturing_China/Manufacturing_Responsibility_Matrix.md`.

## 4. Success criteria

The twenty criteria of master prompt section 22 are adopted unchanged and tracked in the requirements register as the `SUC-` series. The project is complete only when a LuxuryCon-designed, locally assembled controller has run a supervised pilot on a real fountain, with reproducible manufacturing and test documentation.

## 5. Boundaries

| In scope | Out of scope |
|---|---|
| 24 V DC controller and modules, no mains voltage on any board | A safety PLC. The controller claims no safety function; emergency stop stays in an independent, certified, hard-wired chain |
| Fountain pumps, valves, sensors, DMX lighting | Flame, laser and pyrotechnic effects in the first product |
| IEC 61131-3 languages in the order approved in the roadmap | Motion control, factory fieldbuses (PROFINET, EtherCAT as a product interface) until a customer needs them |
| Cabinet reference design | Certifying a customer's fountain installation; that remains the installer's responsibility |

## 6. Operating rules

1. **Evidence labels.** Every specification carries VERIFIED, PROPOSED, ASSUMPTION, TBD, BLOCKED or TESTED. A proposal is never described as tested.
2. **Traceability.** Every requirement has an ID, a verification method and a pass criterion. Every document has an ID, version, status and revision history.
3. **No invented data.** No supplier price, rating, certification or test result is written down without its source and date.
4. **Human approval.** Designs produced with AI assistance are proposals until reviewed and signed by a qualified engineer. No safety-relevant hardware is released for production on an AI-generated design alone.
5. **Milestones.** Work proceeds one approved milestone at a time. Each ends at a gate with defined acceptance criteria.

## 7. Roles

Roles are listed as functions. Names are assigned by the owner; where no person exists yet, the role is a hiring or contracting need recorded in the risk register.

| Role | Responsibility | Filled today |
|---|---|---|
| Project owner | Approves gates, budget, scope | LuxuryCon management |
| Automation architect | System architecture, requirements | AI-assisted proposal; needs a named engineer |
| Electronics and PCB engineer | Schematics, layout, design reviews | Not filled: contract or hire |
| Embedded engineer | Firmware, bootloader, drivers | Not filled |
| Runtime and compiler engineer | PLC runtime, compiler | Existing software team, to be confirmed |
| Studio software engineers | Engineering Studio | Existing AquaFlow team |
| Mechanical engineer | Housings, drawings, cabinet | Not filled |
| Manufacturing and supply engineer | Supplier management, packages, incoming inspection | Not filled |
| Quality engineer | Test procedures, records, release | Not filled |
| Compliance reviewer | Standards, installation rules, certification | External consultant required |
| Functional-safety reviewer | Safety boundary, emergency-stop chain | External, qualified engineer required |

## 8. Approval gates

| Gate | Decision |
|---|---|
| G0 | Audit and engineering foundation accepted; open decisions assigned (this milestone) |
| G1 | Architecture frozen; site facts collected; partners selected |
| G2 | HEAD and DO-16 schematics reviewed by a qualified engineer |
| G3 | First boards built and brought up safely on the bench |
| G4 | Hardware-in-the-loop tests pass; first supervised operation of a real pump and valves |
| G5 | Design validation and pre-compliance results accepted |
| G6 | Supervised fountain pilot accepted |
| G7 | Production release |

## 9. Approval

| Role | Name | Signature | Date |
|---|---|---|---|
| Project owner | | | |
| Reviewing engineer | | | |
