# System Architecture

| | |
|---|---|
| Document ID | LCP-SYS-001 |
| Version | 0.1 |
| Date | 2026-12-15 |
| Responsible role | Chief Industrial Automation Architect |
| Status | PROPOSED. Draft for engineering review, gate G1 |
| Requirements covered | SYS-001 to SYS-010, HW-001, RT-001, RT-004, EL-001, SAF-001 to SAF-003 |
| Related documents | Hardware_Architecture.md, Software_Architecture.md, Communication_Architecture.md, Technology_Selection_Report.md |
| Revision history | 0.1 first issue |

![Complete system](System_Diagrams/DIA-001_System.svg)

## 1. The system in one paragraph

A controller head (HEAD) and up to 40 I/O modules sit on a DIN rail and share one module bus. The HEAD has two boards. HEAD-RT, a microcontroller board, runs the PLC program, the interlocks and the module bus. HEAD-CPU, a Linux board, handles the network, storage, shows and updates. AquaFlow Engineering Studio on a PC designs, simulates, programs and monitors. An independent, certified emergency-stop chain removes valve power and pump torque, whatever the controller does.

## 2. Seven architecture rules

| # | Rule | Reason |
|---|---|---|
| A1 | Only HEAD-RT commands outputs | Linux can pause or crash. The brief forbids it as the only mechanism for time-critical control |
| A2 | Every level switches off by itself when the level above goes silent | A fault must not need a working message to be made safe |
| A3 | Fountain interlocks run below the user program | No program, forced value or PC command can bypass them |
| A4 | The simulator and the controller run the same runtime core and the same application package | Otherwise the simulator proves nothing |
| A5 | HEAD-CPU can be replaced without changing HEAD-RT or any module | Processors go out of production before a 10 to 15 year product does |
| A6 | Load current never crosses the module bus | A valve short circuit must not stop the controller |
| A7 | The controller claims no safety function | It is not a safety PLC and will not be certified as one |

## 3. Who does what

| Function | HEAD-RT | HEAD-CPU | Module | Studio |
|---|---|---|---|---|
| Read inputs, run program, write outputs | Yes | No | Executes | No |
| Minimum on/off time, pump speed limit, pump needs an open outlet | Yes | No | No | Checks beforehand |
| Show clock | Master | Fills the buffer | No | Sends the show |
| Network connections | No (D-011) | Yes | No | Yes |
| Short circuit, broken wire | Reports and reacts | Logs | Detects and protects | Shows |
| Check of signed packages | Checks again before running | Checks and stores | Checks its own firmware | Signs |
| Emergency stop | Is told | Is told | Loses power | Shows |

## 4. What happens when something is lost

| Event | Reaction | Time limit |
|---|---|---|
| PC link lost during a streamed show | Play the buffer, hold the last state, stop | The existing contract: about 1.5 s of commands ahead, then 1 s hold (VERIFIED in code) |
| PC link lost during a stored show | None. The show goes on | – |
| HEAD-CPU stops | HEAD-RT keeps the program and interlocks running, ends a show it can no longer feed, reports the fault | TBD |
| HEAD-RT stops or runs wild | External watchdog pulls the enable line low. All outputs off | TBD, proposal 100 ms |
| Module bus silent | Each output module switches its own outputs off | TBD, proposal 100 ms |
| Emergency stop | Valve supply and drive torque removed by the safety relay. An operator must reset and arm again | Set by the bought safety parts |
| Power returns | Outputs stay off until the start rule allows or an operator arms | – |

Switching everything off is taken as the safe state. A site where a closing valve causes water hammer, or where a pump must run on, needs its own review.

## 5. Sizes

| Site | Modules | Basis |
|---|---|---|
| Smallest | HEAD + 1 DO-16 | First prototype |
| 64 valves, 7 pumps (the I-CAN site) | HEAD + 4 DO-16 + 1 DI-16 + 1 PWR-MON; plus 2 AIO-4 only if drives need analog speed | AUD-001, C4 |
| Full existing contract: 512 valves | HEAD + 32 DO-16 and the other modules | VERIFIED capacity in code |

32 DO-16 modules fill several rows of rail. Whether the bus can pass from row to row on a cable is TBD with D-007.

## 6. Environment

Cabinet air up to 60 °C without a fan, and installation at about 2,350 m. Both are ASSUMPTIONS until calculated and measured. Thin air cools less and insulates less, so clearances and heat are designed for 3,000 m (SYS-008).

## 7. Open points

D-005 to D-014 in the decision log; Q-01 to Q-06 in AUD-004.
