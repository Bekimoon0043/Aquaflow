# Hardware Architecture

| | |
|---|---|
| Document ID | LCP-SYS-002 |
| Version | 0.2 |
| Date | 2026-12-16 |
| Responsible role | Electronics engineer (not yet named) |
| Status | PROPOSED. Draft for engineering review, gate G1 |
| Requirements covered | HW-001 to HW-120, EL-001 to EL-007, MEC-001 to MEC-005 |
| Related documents | System_Architecture.md, Component_Research.md, RE-02, RE-04, RE-05, RE-06, LCP-DP-001 design package |
| Revision history | 0.1 first issue; 0.2 module family of 17 modules with 32-channel DI/DQ primary (section 0), housing D-017 |

![HEAD boards](System_Diagrams/DIA-002_HEAD_Boards.svg)

There is no schematic yet. This document fixes blocks, interfaces and limits, so that a qualified engineer can start one after the site survey.

## 0. Module family (from 2026-12-16)

The owner set the module family on 2026-12-16: DI 16/32, DQ 16/32, relay 8/16, AI 8/16, AQ 4/8, temperature 8/16 and HSC 4/8, with 32-channel DI and DQ as the main configuration. The design package **LCP-DP-001** ([PDF](../12_Documentation/LC-PLC_Design_Package_P1.pdf)) holds the specification, functional schematic, PCB placement plan and main-part BOM of every module. The data comes from one file, `tools/lcplc/family.py`. Sections 4 to 8 below describe the earlier DO-16 and stay valid for its circuit ideas; where they differ, the family data wins.

| Module | Key data (PROPOSED) |
|---|---|
| LC-DQ32 | 8 x TPS274C65, 1 A per channel, 6 A per group of 8, 24 A per module; aluminium housing needed, 0.5 A per channel in ME MAX |
| LC-DQ16H | 8 x TPS272C45, 2 A per channel, 4 groups of 4, 16 A per module. Replaces "DO-16H" |
| LC-DI32 / DI16 | 4 x ISO1228, 4 isolated groups of 8; DI16 is the same board half fitted |
| LC-DR16 / DR8 | Finder 34.51 class, one column across an 8 mm reinforced gap; DR16 6 A single, 2 A all-on |
| LC-AI8 / AI16 | ADS8688 + ISOW7841 |
| LC-AQ4 / AQ8 | DAC8775 (1 or 2) + SN6505B isolated 12 V |
| LC-TI8 / TI16 | LTC2983, one isolated area per module |
| LC-HSC4 / HSC8 | STM32G474 + ISO1228 parallel mode, RS-422 on HSC4 |
| LC-DMX4, LC-PS, LC-CPU | As before; LC-PS feeds 24V_SYS for further bus segments, up to 40 modules (D-019) |

Every isolated module uses the same bus side (SCH-01): STM32G0B1, CAN FD, OUT_EN gate, LED drivers, and a field MCU behind ISO7721 + ISO7710F (default-low enable). Housing: ME MAX for prototypes (D-009), aluminium extrusion proposed for series (D-017, owner decision open).

## 1. HEAD-RT board

| Block | Proposal | Label |
|---|---|---|
| Microcontroller | STM32H563, 2 MB flash, 105 °C grade, leaded package | PROPOSED (D-006) |
| Module bus | CAN FD, first port, for I/O | PROPOSED (D-007) |
| Lighting bus | CAN FD, second port, for DMX-4 modules only | PROPOSED. One DMX-4 at full rate needs 24 to 53 % of a bus (RE-02) |
| Drive port | RS-485, isolated | PROPOSED |
| Watchdog | External window type, for example TI TPS3430, with separate supply monitoring | PROPOSED |
| Output-enable line | Driven only by the watchdog and the microcontroller together. Low or broken wire means off | PROPOSED |
| Event and retained memory | On this board, not on the Linux side | PROPOSED |
| Ethernet | The microcontroller has the interface. Fitting it is open | TBD (D-011) |
| Supply | 24 V with reverse, surge and current protection; makes 5 V and 3.3 V for both boards and the module logic | PROPOSED |

## 2. HEAD-CPU board

| Block | Proposal | Label |
|---|---|---|
| Computer module | Raspberry Pi CM5, 2 GB RAM, 16 GB storage, no radio; alternatives Verdin AM62 and phyCORE-i.MX 93 | PROPOSED (D-008) |
| Heat path | Metal side or heat spreader. From processor to cabinet air at most 5.6 K/W at 4.5 W | ASSUMPTION until tested at 60 °C. A closed plastic housing will probably fail |
| Ethernet | Two ports through a switch chip | PROPOSED; chip not researched |
| Clock | Temperature-compensated clock chip, for example RV-3032-C7 | PROPOSED |
| Device identity | Secure chip, for example ATECC608C | PROPOSED |
| DMX | Two isolated ports | TBD (D-010) |

## 3. Connector between the two boards

| Signal | Rule |
|---|---|
| Data link | Framed, with counter and checksum |
| Heartbeat | Its own wire. HEAD-RT acts when it stops |
| Reset | HEAD-RT may restart HEAD-CPU. **HEAD-CPU cannot reset or halt HEAD-RT during operation** |
| Supply | Comes from HEAD-RT |
| Board code | So that HEAD-RT knows which processor board is fitted |

This connector is a long-life interface, because rule A5 rests on it. It gets its own specification with spare pins.

## 4. DO-16

| Topic | Proposal | Label |
|---|---|---|
| Outputs | 16 high-side, two groups of eight, separate feeds | PROPOSED |
| Driver | TI TPS274C65, four chips, for DO-16S at 0.83 to 1.0 A per output. ST IPS8200HQ-1 stays a cheaper second choice for small coils. DO-16H for 33 W coils is postponed: it needs another output stage or fewer outputs on at once | PROPOSED (D-015) |
| Why not the ST chip first | No open-load detection found in its datasheet sections read; HW-026 needs it. No repetitive turn-off rating either | VERIFIED in datasheet (RE-04) |
| Turn-off energy | **Goes into parts outside the driver chip: a freewheel path per output** | PROPOSED; changes the earlier advice. See section 5 |
| Heat, conduction only | 1.2 W for 16 outputs at 0.83 A; 3.5 W at 1.4 A | Calculated in RE-04 from datasheet maximum |
| Group current | 3.3 A with eight 10 W coils; 6.7 A with 20 W; 11 A with 33 W | Calculated. Feed terminals of 12 A class are needed; 33 W coils exceed the usual 8 A type |
| Isolation | Between field side and logic. Level set by the rule review | TBD (Q-04) |
| Module controller | STM32G0B1, own watchdog, switches off on bus silence | PROPOSED (D-006) |

## 5. Turn-off energy: correction of earlier advice

The design pack said "no flyback diode, let the driver's fast clamp absorb the energy". RE-04 calculated this with datasheet limits, for all 16 outputs at 5 operations a second and an **assumed** coil inductance of 0.5 H:

| Coil | Heat in the module from turn-off alone | Result |
|---|---|---|
| 10 W | 4.2 W | ST chips publish no repetitive limit |
| 20 W | 17 W | Fails: above the energy limit of the TPS274C65 and far too hot |
| 33 W | 48 W | Fails even for a single pulse |

With a plain diode, 16 coils of 20 W leave 0.7 W in the module, but the current takes about 26 ms instead of 8 ms to fall. The coil takes the heat. A diode with a TVS lies between. Whether 18 ms matters depends on the valve, whose water takes time to react as well. So:

1. The board has places for both, and the part fitted is chosen after measurement (M1-02, M1-11).
2. The release time is compensated in the show timing: AquaFlow can switch off earlier by a fixed time per valve type.

## 6. Other modules

| Module | Proposal | Open |
|---|---|---|
| DI-16 | Two TI ISO1228: isolated, type 1/3 inputs, wire-break detection | Filter values, pulse input rate |
| AIO-4 | Wait for Q-05. If drives use Modbus, only inputs are needed and the module becomes simpler | D-013. ADI parts not verified at source |
| DMX-4 | Four isolated ports, own microcontroller, data from the lighting bus | Transceiver choice; own Ethernet (D-012) |
| PWR-MON | Voltage measurement and status inputs only; no load current | May become part of HEAD-RT for small systems |

## 7. Power budget, first estimate

| Consumer | Typical | Maximum | Basis |
|---|---|---|---|
| Computer module | 4.5 W | 7 W | Datasheet current; one review for the peak (RE-02) |
| Rest of HEAD | 2 W | 4 W | ASSUMPTION |
| Each module, logic only | 0.5 W | 1 W | ASSUMPTION |
| HEAD + 6 modules, before converter loss | 9.5 W | 17 W | Sum |
| 24 V logic supply at 85 % efficiency | 0.5 A | 0.85 A | Calculated |
| 64 valves of 20 W, all on | – | 53 A | Why valve supplies are split into groups and never pass through the bus |

EL-002 needs measured values. A 40-module rack needs an extra logic feed; the bus connector will not carry it alone (TBD).

## 8. Housing

Phoenix Contact ME MAX is proposed, 35 mm wide for DO-16. In a row at 60 °C it may lose about 4.3 to 4.5 W, and DO-16 is calculated at about 3 W. The ME-IO family of the design pack allows only about 1.6 W at 60 °C (our estimate from one published figure), so it is dropped for DO-16. The choice (D-009) waits for samples. The 3D concept was drawn with ME-IO sizes and will change. HEAD may need a different, metal-sided housing because of the heat.
