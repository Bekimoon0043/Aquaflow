# Software Architecture

| | |
|---|---|
| Document ID | LCP-SYS-003 |
| Version | 0.1 |
| Date | 2026-12-15 |
| Responsible role | PLC Runtime and Studio engineers |
| Status | PROPOSED. Draft for engineering review, gate G1 |
| Requirements covered | FW-001 to FW-006, RT-001 to RT-007, SW-001 to SW-009, SIM-001, SIM-002, SEC-001 to SEC-003 |
| Related documents | System_Architecture.md, Technology_Selection_Report.md, RE-01 |
| Revision history | 0.1 first issue |

![Software pipeline](System_Diagrams/DIA-003_Software_Pipeline.svg)

## 1. Parts

| Part | Runs on | Language proposed | Starts from |
|---|---|---|---|
| Runtime core: scan, memory, timers, program execution, interlocks | HEAD-RT, PC simulator | C, no operating-system calls inside the core | New. Behaviour of `FakeAquaFlowPlc` as reference |
| HEAD-RT firmware: drivers, bus master, watchdog | HEAD-RT | C on a small real-time kernel | New |
| Module firmware | Each module | C, one common base | New |
| HEAD-CPU services: gateway, package store, show player, log, update | Linux | To be chosen with the board | AquaFlow's contract code as reference |
| Compiler | PC | To be chosen with D-005 | RE-01 candidates |
| Engineering Studio | PC | Existing AquaFlow frontend | AquaFlow editor, frame evaluator, `bank_schedule()` |

## 2. One scan

1. Copy all inputs to the input image. A value from a lost module is marked bad.
2. Take the show commands whose time has come.
3. Run the program tasks in order of priority.
4. Apply the fountain interlocks to the result.
5. Apply the arm state. Not armed means outputs off.
6. Send the output image to the modules.
7. Measure the scan time, then feed the external watchdog only if every step ended in time.

The main cycle is 10 ms, the same as the existing contract. Tasks from 1 ms to 1 s are a requirement (RT-002) and are not measured yet.

## 3. Memory

| Area | Content | After power loss |
|---|---|---|
| Inputs, outputs | One fixed image per scan, with quality | Cleared |
| Program data | Variables and function blocks | Cleared |
| Retained data | Marked variables, hour counters | Kept |
| Application | Active package and the previous one | Kept |
| Event log | Faults, starts, stops, forcing, updates | Kept |

All memory is reserved when the package loads. The program cannot ask for more while it runs.

## 4. How a program is executed

Two ways exist. The choice is D-005 and needs a trial (M1-09).

| | Bytecode interpreter | Compiled machine code |
|---|---|---|
| Speed | Slower. The factor must be measured | Fast |
| A faulty program | Stopped by the interpreter: bad index, endless loop, too long | Can crash the board unless memory protection is set up correctly |
| Same result in the simulator | Easy: the same interpreter is built for the PC | Needs a second compiler target and comparison tests |
| What the Studio must carry | Compiler only | Compiler and a complete C++ toolchain for the microcontroller |
| Open candidates (RE-01) | IronPLC, MIT licence, still a prototype without I/O mapping | STruC++, GPL-3.0 compiler with a runtime exception, young project |

**Proposal: bytecode.** Valves need 10 ms, not microseconds, and an interpreter contains program errors by design. The first instruction set is small: boolean logic, comparison, arithmetic, timers, counters, function-block call. The visual fountain editor needs no more. If the trial shows that a typical program does not fit in 10 ms with 50 % reserve, the decision turns to machine code.

## 5. Languages and order

| Release | Content | Reason |
|---|---|---|
| S1 | Command-line compiler, package format, download | Enough for the first prototype |
| S2 | Visual fountain programming | What makes the product different. Users are fountain designers |
| S3 | Structured Text | The text form that the others can be translated to |
| S4 | Ladder with online view | Electricians need it. Translated to the same common form |
| S5 | Function Block Diagram | Shares the graphic editor with Ladder |
| S6 | Sequential Function Chart | Shows already cover most sequences |

Each release passes the same reference programs on controller and simulator. We say "follows IEC 61131-3 for the listed features" and publish the list. We do not say "certified".

## 6. Application package

| Field | Purpose |
|---|---|
| Format version, runtime version needed | Refuse what cannot run |
| Expected modules and positions | Refuse a wrong rack |
| Program image, tasks, retained-data layout | Execution |
| Tag list and source fingerprint | Online view; proves which source runs |
| Interlock settings | Reviewed separately from the program |
| Hash and signature | Refuse altered packages |

Download order: send, check, store beside the old one, stop in a controlled way, activate, operator arms. If the new package does not start, the old one is restored and outputs stay off.

## 7. Simulator

The simulator is the runtime core built for the PC, plus a water model of pumps, valves, levels and faults. AquaFlow's present 3D view shows the result. The water model is an approximation for training and logic tests, not a hydraulic calculation.

## 8. Security

Each device gets its own identity in the workshop. The Studio connection needs a login and is encrypted. There is no common default password. Debug access is closed on sold units. The two compatibility interfaces (S7 data block, Modbus TCP) have no login by nature, so they can be switched off, accept only listed PC addresses, and are off by default on new projects.
