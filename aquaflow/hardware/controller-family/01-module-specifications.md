# AquaFlow controller family: module target specifications

**Revision 0.1, 15 December 2026. Design intent, nothing built or tested.**

> **Partly superseded.** Work continues in `LuxuryCon-PLC/`. Do not use two points below: the "no flyback diode" rule for valve outputs (a driver chip alone cannot absorb fast switching of 20 W coils) and the ME-IO housing for DO-16 (too little heat allowed). See `LuxuryCon-PLC/01_System_Architecture/Hardware_Architecture.md`.

This is the starting specification to hand to a hardware design partner. Every rating is a target for them to confirm or challenge. The reasoning and sources are in `reports/AquaFlow fountain controller hardware.md`; pin-level terminals are in `data/terminals.csv` and candidate parts in `data/key-parts.csv`.

## Rules that apply to every module

| Rule | Target |
|---|---|
| Standards to design against | IEC 61131-2 (EMC, climate, I/O behaviour), IEC 61010-2-201 (safety) |
| Safety position | No safety function is claimed. An external certified safety relay removes valve power and drive torque; the modules only monitor it |
| Two 24 V domains | Cabinet side (logic, Ethernet, cabinet signals) may be earthed. Wet side (valves, lights, basin sensors, in-water data) is SELV: unearthed, at most 30 V DC even with one fault |
| Isolation between the two domains | Rated as a safety barrier (double or reinforced), sized for the highest voltage in the cabinet. To be confirmed by a compliance consultant |
| Default state | All outputs off at power-up, after any watchdog trip, and until an operator arms the system |
| Watchdogs | Stream watchdog in firmware (1 s default), external supervisor chip gating the output-enable line, and the switch IC's own watchdog where it has one |
| Radio | None. No Wi-Fi or Bluetooth, to stay under EMC and RoHS self-declaration in the EU |
| Mains | No mains voltage on any board |
| Ambient | 60 °C cabinet air with no fan; test at 70 °C. Sites above 2,000 m need extra margin |
| Board protection | Conformal coating on every board, gold finish, sealed connectors, no open-frame relays |
| Field terminals | Pluggable, 5.08 mm class on field wiring |
| Housing | Off-the-shelf DIN-rail housing with in-rail bus on an 18.8 mm grid. Choose the family before layout |
| Module bus | Isolated RS-485 or CAN FD, logic power on the bus connector, never valve current |
| Each module | Own small microcontroller, own watchdog, own safe state when the bus goes silent |

## HEAD

Holds the shows and talks to the PC. Width 75.2 mm (four grid units, assumption).

| Item | Target |
|---|---|
| Computer | Raspberry Pi Compute Module 5 on the company's own carrier board; Linux with the real-time patch set |
| Output co-processor | Small microcontroller that owns DMX line timing, the module bus, the watchdog and the interlocks, and keeps running while Linux boots, crashes or updates |
| Supply | 24 V DC from supply A, reverse-polarity and surge protected by an electronic fuse, then an isolated converter |
| Ethernet | Two 10/100 ports through a 3-port switch, for the PC link and daisy-chaining |
| DMX/RDM | Two individually isolated ports on the head. More universes come from DMX-4 modules |
| Modbus RTU | One isolated RS-485 port to the pump drives for start, stop, status and faults |
| Audio | Stereo line out, isolated, for stand-alone shows (Stage 2) |
| Service | USB port for service and recovery |
| Storage | Shows and music on the computer module's built-in storage |
| Interfaces served on day one | The existing Siemens data-block contract over S7comm on port 102 (16 pumps, 512 valves, 32 lights, 10 ms clock); an Art-Net and sACN input that keeps only the latest frame per universe; a Modbus TCP server accepting single-register and single-coil writes |
| Later (Stage 2) | Native protocol with larger capacities, stand-alone playback with scheduler, signed updates |

Open points: whether the head must play the music or only follow an external player; real-time latency on the computer module is unmeasured; the supervisor chip should be a windowed type.

## DO-16: valve output module

Sixteen 24 V DC outputs. Width 37.6 mm. This is the first module to build.

| Item | Target |
|---|---|
| Outputs | 16 high-side switched outputs in two groups of eight |
| Variant A | 1 A per channel (two ST IPS8200HQ-1), for coils up to about 24 W |
| Variant B | 2 A per channel (four TI TPS274C65), for 20 to 33 W coils |
| Group feeds | Each group has its own +24 V and 0 V terminals, fed from wet-side supply B through its own fuse terminal and the safety relay contact |
| Turn-off | Fast clamp, about 45 to 52 V below the supply. No flyback diode across the coil; valve plugs with built-in diodes are not allowed |
| Clamp energy | External suppressor per output or per group, with copper area for 1 to 3 W. Size it after measuring real coil inductance |
| Switching rate | Up to 5 operations a second per valve (the software's minimum on and off time is 100 ms) |
| Diagnostics per channel | Open load, short circuit, over-temperature, reported to the head |
| Group monitoring | Group voltage present or absent, so "power removed by the safety relay" is told apart from "output fault" |
| Isolation | Field side isolated from logic and bus by a safety-rated barrier |
| Indicators | One LED per channel, one per group feed, module status |

Open points: no repetitive clamp-energy rating was found for the ST part; thermal limit with all sixteen channels on at 60 °C; back-feed behaviour with group power removed.

## DI-16: digital input module

Sixteen 24 V inputs. Width 37.6 mm.

| Item | Target |
|---|---|
| Inputs | 16 inputs, IEC 61131-2 type 1/3, 2 to 3 mA, current-limited input ICs |
| Groups | Two groups of eight, isolated from each other: group A for cabinet signals, group B for basin signals on the wet side |
| Wire-break detection | On every input. Safety-relevant statuses are wired normally closed so a broken wire reads as the safe state |
| Pulse capture | Inputs 14 and 15 also count pulses, for a wind sensor |
| Typical use | Five healthy-high monitors (E-stop chain, level, thermal, drive, pressure), run and fault per pump, level floats |

Open points: the IEC 61131-2 input thresholds were not verified from the current edition; maximum pulse rate for the wind input.

## AIO-4: analog module

Four universal analog channels. Width 18.8 mm.

| Item | Target |
|---|---|
| Channels | 4, each set in software to 0 to 10 V or 0/4 to 20 mA, input or output (ADI AD74413R) |
| Terminals per channel | Current-limited +24 V for two-wire transmitters, signal, 0 V |
| Resolution | 16 bit |
| Fault detection | Open and short circuit; a 4 to 20 mA input below 3.5 mA is a fault, as the software expects |
| Miswiring | Terminals tolerate 24 V applied by mistake |
| Isolation | The four channels are isolated as one group from logic and bus |
| Typical use | Speed reference for pump drives; level, pressure, flow and wind transmitters |

Open points: the main chip has shown lead times of 39 weeks and more, so it is a buffer-stock part; it is rated to 105 °C, lower than the other candidate chips.

## DMX-4: DMX/RDM module

Four isolated universes. Width 37.6 mm.

| Item | Target |
|---|---|
| Ports | 4 DMX512-A ports with RDM, each individually isolated and marked ISO |
| Bus side | 5 V transceivers, line bias for RDM, switchable 120 Ω terminator |
| Protection | Gas tube, series limiter and suppressor diode per port; gas tube and capacitor from each isolated common to chassis |
| Shield | Shield terminal per port with a link to chassis that is fitted but removable, because an earthed shield must not run into the basin |
| RDM timing | Driver released within 176 µs, from an interrupt or dedicated hardware |
| On loss of source | Lights hold the last look or go to a stored scene; anything that moves water goes to off |
| Variant | With its own Ethernet port it is a stand-alone Art-Net and sACN node |

Open points: the RDM bias resistor values were not verified from the standard; the interface circuits inside common underwater lights are unknown and decide the default grounding.

## PWR-MON: power and safety monitor

One per rack. Width 37.6 mm.

| Item | Target |
|---|---|
| Voltage sense | Two wet-side supplies measured at high impedance; no load current passes through the module |
| Status inputs | Four inputs for the safety relay and contactor feedback, monitoring only |
| Enable line | Drives the hardware enable line on the module bus; with the line low every output module is forced off |
| Valve power | Not routed through this module. 64 valves can draw 32 to 64 A, so each group of eight is fed through a standard fuse terminal or electronic circuit breaker in the cabinet |

This differs from the research report, which also put fusing and distribution inside the module. Keeping valve current out of a 37.6 mm module avoids high-current terminals and heat, and lets the cabinet use standard, replaceable protection parts. A design partner should confirm the choice.

## What is not specified yet

- Schematics, board layouts and firmware do not exist. This document and the data tables are the input to that work.
- The module-bus frame format and the native protocol.
- Real coil currents, inductances and cable lengths from a site.
- Which moving-nozzle drives will be bought and what interface they take.
- Housing family and therefore the real board outlines and module widths.
