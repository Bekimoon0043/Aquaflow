# First Prototype Scope (Prototype P1)

| | |
|---|---|
| Document ID | LCP-PM-003 |
| Version | 0.1 |
| Date | 2026-12-15 |
| Responsible role | Chief Industrial Automation Architect |
| Status | DRAFT for owner approval |
| Requirements covered | SYS-003, HW-001 to HW-009, HW-020 to HW-031, FW-001 to FW-005, RT-001, RT-002, RT-005, RT-006, COM-001 to COM-005, SAF-001 to SAF-003, TST-002 |
| Related documents | AUD-004, Development_Roadmap.xlsx, 01_System_Architecture |
| Revision history | 0.1 first issue |

## 1. Goal

A controller designed by LuxuryCon and assembled in Ethiopia runs one real fountain pump and at least eight real valves from a show made in today's AquaFlow, under supervision. Status: PROPOSED. Nothing has been built.

## 2. What P1 contains

| Item | In P1 | Not in P1 |
|---|---|---|
| HEAD-RT board | Real-time microcontroller, 24 V input, module bus, hardware watchdog, output-enable line, one isolated RS-485 port for pump drives, status LEDs, event memory | Final size and housing fit |
| HEAD-CPU board | A bought evaluation or carrier board for the chosen computer module, connected to HEAD-RT through the connector and protocol of the final product | LuxuryCon's own HEAD-CPU carrier, which follows in P2 |
| DO-16 | 16 outputs in two groups, short-circuit and open-load reporting, group supply monitoring | DO-16H high-current version |
| Power and protection | Input protection on both boards; fuses and supplies in the test cabinet | PWR-MON module |
| Safety | Bought, certified emergency-stop relay and contactors in the test cabinet, wired independently of the controller | Any safety function in the controller |
| Firmware | Bootloader, scan task, interlocks, watchdogs, bus master, DO-16 firmware, event log | Full signed-update system |
| Application | One small program loaded as an application package and run on HEAD-RT, with start, stop and identify | IEC editors. The first package comes from a command-line compiler |
| AquaFlow link | The existing Siemens-type data-block interface, so today's AquaFlow drives P1 unchanged | A new AquaFlow driver, hardware configuration screens |
| Lighting | None | DMX, Art-Net, sACN |

The bought carrier for the computer module is deliberate. It removes the hardest board layout from the first build and does not touch the parts that make the product LuxuryCon's own: the real-time board, the output module, the bus, the firmware and the runtime.

## 3. Conditions before design starts

1. Q-01 to Q-06 in AUD-004 are answered.
2. The existing AquaFlow contract has been run on the purchased Siemens S7-1215C, so the reference behaviour is TESTED and not only simulated.
3. Runtime, microcontroller and bus choices are signed (D-005, D-006, D-007).

## 4. Order of work

| Step | Work | Passes when |
|---|---|---|
| 1 | Firmware on bought evaluation boards; runtime core on the PC | The same test vectors that the Python reference passes also pass on the evaluation board |
| 2 | HEAD-RT and DO-16 schematic, calculation, independent review, layout | Review signed (G2) |
| 3 | Five sets made in China, first-article inspection | Boards match the drawings (G3) |
| 4 | Bench start-up on a current-limited supply | Every supply rail inside limits before any load is connected |
| 5 | Bench rig: resistor and coil loads, then one real valve of each type | Output, fault and temperature tests pass |
| 6 | Assembly of three sets in Ethiopia from a written instruction | Three sets pass the functional test |
| 7 | Dry run in the cabinet, pump drive in local test mode | Emergency stop removes energy with the controller switched off and with it faulty |
| 8 | Supervised wet run | Section 5 |

## 5. Acceptance

| # | Test | Pass |
|---|---|---|
| P1-01 | AquaFlow Verify, Arm, Start against the HEAD | No change to AquaFlow |
| P1-02 | Pump start, speed change, stop | Drive follows; speed clamp holds |
| P1-03 | Eight real valves for a 10-minute show | No missed or extra operation in the event log |
| P1-04 | PC link unplugged during the show | Buffered commands play, then hold, then stop, in the times of the existing contract |
| P1-05 | Linux stopped during the show | Scan and interlocks continue on HEAD-RT |
| P1-06 | HEAD-RT halted by debugger | Hardware watchdog switches every output off |
| P1-07 | Module bus unplugged | DO-16 switches every output off by itself |
| P1-08 | Emergency stop, controller in any state | Valve supply and drive torque removed by the external relay |
| P1-09 | Output short circuit and broken wire | Reported on the right channel; other channels keep working |
| P1-10 | 16 outputs at rated current, 60 °C, 8 h | Every measured temperature inside its limit |

Time limits for P1-04, P1-06 and P1-07 are written into the test procedure before the boards are ordered.

## 6. Who must be present at the wet run

A qualified electrical engineer who has signed the test plan, a site engineer with the emergency stop in reach, and nobody in or beside the water. The fountain is LuxuryCon's own, and the existing cabinet stays in place with a manual changeover.
