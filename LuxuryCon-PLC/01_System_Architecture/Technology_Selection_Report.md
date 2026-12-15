# Technology Selection Report

| | |
|---|---|
| Document ID | LCP-SYS-005 |
| Version | 0.1 |
| Date | 2026-12-15 |
| Responsible role | Chief Industrial Automation Architect |
| Status | PROPOSED. Draft for engineering review, gate G1 |
| Requirements covered | HW-002, HW-003, RT-003, COM-001, MEC-001 |
| Related documents | RE-01, RE-02, RE-03, RE-04, Decision_Log.md |
| Revision history | 0.1 first issue |

Every choice here is a proposal for gate G1. Sources and prices are in the evidence notes. "Read" means read at the source; "extract" means only seen in a search result.

## 1. Choices at a glance

| Topic | First | Second | Would change the choice |
|---|---|---|---|
| PLC runtime | Own small core, bytecode, same source on board and PC | STruC++ machine code; or a CODESYS licence | Trial M1-09 too slow; a customer insists on a known IEC suite; a good royalty-free offer |
| Structured Text compiler | Own front end or IronPLC, behind a fixed interface | STruC++ | Trial result; legal advice |
| Linux computer module | Raspberry Pi CM5 | Verdin AM62; ask for phyCORE-i.MX 93 | Heat test at 60 °C fails; secure boot required |
| Real-time microcontroller | STM32H563 | NXP S32K3 | No longevity promise of 10 years in writing |
| Module microcontroller | STM32G0B1 | STM32G4 | Price and stock |
| Module bus | CAN FD, 2 Mbit/s data rate | RS-485 at 4 Mbit/s | Trial with many modules fails; 1 ms cycle needed |
| Valve driver | TI TPS274C65 | ST IPS8200HQ-1 | Valve data from the survey |
| Housing | Phoenix Contact ME MAX | Weidmüller CH20M | Samples, heat |

## 2. PLC runtime

| Option | Licence | Runs on a microcontroller | Cost found | Judgement |
|---|---|---|---|---|
| **Own core** | Ours | Yes | Our work | Best fit: interlocks and show timing are the product. Highest effort and risk |
| CODESYS | Contract, fee per device | Yes, toolkit for Cortex-M | Toolkit price not published | Full IEC suite at once, but their engineering tool, not ours. Dependence |
| OpenPLC v4 | GPL-3.0 or commercial | "Baremetal" runtime; which chips not verified | "Up to $35 per runtime", one time | Editor is GPLv3. No licence found for a closed own-brand editor |
| STruC++ | Compiler GPL-3.0, runtime library exception | Produces C++; use on microcontrollers not shown | Free | Good Structured Text source. Young. Licence text needs a lawyer |
| IronPLC | MIT | Not stated | Free | Bytecode like ours, free to use. Says itself it is a prototype without I/O mapping |
| GEB Automation, Axel LogicLab | Commercial | Claimed | None published | Worth a quote: GEB advertises a customised IDE without royalty |

**Recommendation.** Write the core ourselves and keep it small: scan, memory, timers, show clock, interlocks, program execution. Do not write all four language editors first. The visual fountain editor needs only the core. The compiler sits behind a fixed package format, so it can be replaced.

This follows the advice in RE-01 with one difference. RE-01 proposes machine code through STruC++. We propose bytecode first, because a program error then cannot crash the board and the simulator runs the identical engine. Trial M1-09 decides. Offers from CODESYS, GEB and Axel are asked for in the same weeks, so the decision rests on real prices.

**Honest size of the task.** No published effort figure was found for an IEC compiler and editor suite. The hours in the cost model are our judgement. Phase 8 is the longest phase of the roadmap, at 12 to 24 months.

## 3. Linux computer module

| | Raspberry Pi CM5 | Verdin AM62 | phyCORE-i.MX 93 |
|---|---|---|---|
| Temperature | −20 to +85 °C (read) | −40 to +85 °C, industrial variant (extract) | −40 to +85 °C (read) |
| Made until at least | January 2036 (read) | "2033+" (extract) | "2037+" (read) |
| Price | $92.50 for 2 GB / 16 GB, November 2026 (read) | About EUR 122 for one (extract) | On request |
| Secure boot | Not confirmed | Claimed (extract) | Documented (read) |
| Weak point | Heat; single maker; memory price rises in 2026 | Shortest lifetime promise; small memory | No price |

No module is promised for 15 years. That is why the processor has its own board. CM5 is first because it is cheap, available as a ready evaluation system and fast enough. It is not yet proven for a hot cabinet. If the heat test fails, phyCORE-i.MX 93 moves to first place, provided its price is acceptable.

## 4. Microcontroller

STM32H563 has two CAN FD ports, Ethernet, flash error correction, two watchdog types, signed start and a package that can be inspected without X-ray. Version with 105 °C grade exists (all read). ST promises 10 years from January 2026 (extract); a written date for this exact part must be asked for. NXP S32K3 has a published date, February 2042, but is a different world of tools. STM32H723 is faster but ends at 85 °C.

## 5. Module bus

| | CAN FD | RS-485, own protocol | EtherCAT | 10BASE-T1S |
|---|---|---|---|---|
| 40 modules, one cycle | 4.4 ms at 2 Mbit/s; 2.6 ms at 5 | 3.2 ms at 4 Mbit/s | About 0.1 ms | About 2.8 ms |
| Parts per module | Transceiver | Transceiver | Extra controller chip | Extra chip |
| Error handling | In hardware | Our firmware | In hardware | Partly |
| Obstacle | No 1 ms cycle with 40 modules | More own code | Cost; stacks GPL or paid | Node limit per segment |

Cycle times are calculated in RE-02, not measured. CAN FD meets the 10 ms contract with more than half the bus free. The brief asks for CAN FD against industrial Ethernet: EtherCAT is about 40 times faster, and a fountain does not need it. It stays possible later as an outside interface.

## 6. Not chosen yet

Ethernet switch, DMX transceiver, analog chips, terminals, retained memory. See Component_Research.md for the gaps.
