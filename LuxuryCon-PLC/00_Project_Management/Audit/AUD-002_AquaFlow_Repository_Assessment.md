# AUD-002 Assessment of the AquaFlow Repository and the AFC-1 Pack

| | |
|---|---|
| Document ID | LCP-AUD-002 |
| Version | 0.1 |
| Date | 2026-12-15 |
| Responsible role | PLC Programming Software Architect; Embedded Systems Engineer |
| Status | DRAFT for engineering review |
| Requirements covered | Master prompt section 3, section 20 rule 1, section 21 item 2 |
| Related documents | AUD-001, AUD-003, `research_notes/AquaFlow fountain controller hardware/aquaflow_software_requirements.md` |
| Revision history | 0.1 first issue |

Basis: a read-only study of the repository at app version 1.2.113 (file and line citations are in the research note named above), plus a reading of `aquaflow/hardware/afc-1/` as it stood on 2026-12-15. No code was run for this audit. Paths below are relative to the repository root.

## 1. What exists and can be reused

| Asset | Where | State | Use in this project |
|---|---|---|---|
| Show model, frame evaluator, clip compiler | `aquaflow/frontend/src/show/`, `aquaflow/backend/engine/show_frame.py` | In production use for simulation; 50,000-clip limit | Source of fountain sequences for the visual fountain programming layer |
| Siemens data-block contract v3 | `aquaflow/backend/engine/siemens/contract.py`, `runtime.py`, `site.py` | Simulator-tested only | Day-one compatibility interface for the HEAD; semantic reference for the output lease, watchdog and command ring |
| Python model of the PLC side | `aquaflow/backend/engine/simulators/fake_s7_server.py` (`FakeAquaFlowPlc`) | Used by the test suite | Executable specification for HEAD firmware behaviour; seed of the hardware-in-the-loop rig |
| `bank_schedule()` | `aquaflow/backend/engine/siemens/runtime.py` | Working | Converts a show to timestamped full-state banks: the seed of the show compiler |
| Generated Siemens SCL program | `aquaflow/backend/services/siemens/tia_package.py`, `aquaflow/docs/plc/AquaFlow_Main.scl` | Generated, not run on hardware | Shows the interlock logic the controller must reproduce: minimum on/off times, pump clamp, "pump needs an open outlet" |
| PLC drivers: S7comm, Modbus TCP, OPC UA, EtherNet/IP | `aquaflow/backend/plc/plc_engine.py`, `aquaflow/backend/engine/modbus_client.py` | Tested against simulators; Modbus client supports function codes 02–06 only | The LuxuryCon PLC needs its own driver here; Modbus client lacks multi-register writes |
| Field point model and field I/O manager | `aquaflow/backend/engine/field_points.py`, `field_io.py` | Working in software | Maps directly onto DI-16 and AIO-4 channels; already treats a 4–20 mA signal below 3.5 mA as a fault |
| Software safety kernel | `aquaflow/backend/safety/safety_kernel.py` | 50 Hz on the PC, 2 s watchdog, declared not safety-rated | Logic moves into the controller; the PC keeps a monitoring copy |
| Discovery and commissioning | `aquaflow/backend/engine/discovery/`, `aquaflow/docs/commissioning_checklist.md` | Working for third-party devices | Extend with LuxuryCon PLC identify, pairing and module discovery |
| DMX output | `aquaflow/backend/protocols/` (Art-Net, sACN, USB-DMX), `aquaflow/backend/engine/usb_lights.py` | Loopback-tested; 8-bit only, 16 outputs maximum | Lights path for the first prototype through the HEAD's Art-Net/sACN input |
| I-CAN driver | `aquaflow/backend/engine/ican/` | The only path that has run the real fountain | Optional compatibility listener so the new hardware can replace the installed relay cabinet |
| Desktop application shell | `aquaflow/frontend` (Electron + React), `aquaflow/backend` (Python engine) | Shipping, 2,324 frontend tests | Host for AquaFlow Engineering Studio; hardware panels (`PLCPanel.jsx`, `plcConfig.js`, `plcLimits.js`) are the starting point for hardware configuration |
| Fixture catalogue | `aquaflow/frontend/src/data/fixtureReferenceProducts.js` | 893 items; electrical values partly estimated | Source of device types for the fountain designer; not a source of verified electrical ratings |

## 2. What does not exist

| Missing | Consequence |
|---|---|
| Any PLC execution engine, IEC 61131-3 parser, compiler or editor | The whole of the Engineering Studio's PLC side and the runtime are new work |
| Any firmware | All embedded code is new work |
| A stand-alone show format; the PC plays the music and every live path needs the PC | Show compiler, media transfer and scheduler are new work |
| Output of moving-nozzle motion; 16-bit DMX; RDM | The DMX player drops motion clips; no contract carries nozzle angles |
| Wind input and analog thresholds in the safety model | Must be added, in the controller |
| User accounts, roles, TLS, signed packages | The licence uses a shipped symmetric secret (`aquaflow/docs/SECURITY.md`). Device security starts from zero |
| A single live playback path | Four separate paths exist (legacy 100 Hz bus, Siemens streamer, Studio DMX player, I-CAN runners). The legacy bus sends unpaced Art-Net bursts |
| Physical test evidence | No test with a physical PLC, DMX node, light, pump or valve is recorded, except the I-CAN site |

## 3. Installed hardware the first prototype must work beside

| Item | What the repository records | Label |
|---|---|---|
| Relay cabinet | Chinese "Music Fountain Control System" behind a NETCAN Ethernet/CAN gateway; solid-state relay banks of 8; 13-byte UDP frames to port 200, on/off only, no acknowledgement | VERIFIED in code; the CAN side was never captured |
| Site size | 64 mapped valves of 100 design outlets, 7 pumps | VERIFIED in the site guide |
| Relay type | Named "SSR-8Y-A" in code comments and "JGX4080" in the status log | Inconsistent; ratings not recorded |
| Valve supply | Not recorded | BLOCKED |
| Pump drives | ZONCEN VFD; whether the speed input is 0–10 V or 0–20 mA is left "for the electrician" | BLOCKED |
| Purchased PLC | Siemens S7-1215C DC/DC/DC, SM 1222 DQ16, PM 1207, on 192.168.5.x | VERIFIED as purchased; never commissioned |

## 4. The AFC-1 pack

`aquaflow/hardware/afc-1/` (revision A0, another tool's work) describes a single-board controller: STM32H573, eight isolated DMX/RDM ports, 64 network universes, eight 0.5 A outputs, two analog outputs, eight digital and four analog inputs, CAN FD, audio, PTP timing. It now also holds a Blender model, an itemised cost model at 1,000 boards a year and a competitive comparison. Its own release status says no schematic, layout, firmware or measurement exists and that it is "not a production release".

| Aspect | Assessment against this project |
|---|---|
| Product shape | A lighting-centred show controller. It is not modular and is not a PLC: no program execution, no module bus in use, no engineering environment |
| Reusable as-is | The Verify–Arm–Start operating contract, single-owner output lease, fault-code list, signed package envelope, safety chain description, bring-up and verification plan structure. These are platform-independent and should be adopted as inputs |
| Conflicts | Eight outputs against 64–134 valves on real sites; no SELV/PELV treatment; flyback diodes recommended; 250 ms stream timeout against the 1 s the software uses; no interface today's AquaFlow can drive; cost model at 1,000 units a year |
| Decision needed | Whether AFC-1 continues as a separate lighting product or is folded into the HEAD and DMX-4 of this project. Decision D-003 |

## 5. Contradictions between repository documents and code

| # | Documents say | Code does | Action |
|---|---|---|---|
| R1 | Siemens contract: version 2, 100 ms cycle, 472-byte block | Version 3: 10 ms clock, 32-slot timestamped ring, 7,272-byte block, v2 as fallback | Update the four contract documents before any firmware is written against them |
| R2 | "ShowEngine is the single live playback authority" (also assumed by AFC-1) | Four separate live paths; Studio clips do not reach the legacy engine | Build the show compiler on the frame evaluator and `bank_schedule()` |
| R3 | Art-Net output "paced at 40–44 Hz" | True for two of three emitters; the legacy bus sends one full universe per command from a 100 Hz loop, sequence 0 | The HEAD must keep only the latest frame per universe |
| R4 | A "sACN" device on the legacy bus | Is sent as Art-Net | Fix or remove before hardware testing |

## 6. What this means for the first prototype

1. The fastest route to "a LuxuryCon controller runs a real pump and valves" is a HEAD that serves the existing contract, so the tested software path drives it without a new driver. PROPOSED.
2. `FakeAquaFlowPlc` is the acceptance oracle: the HEAD firmware must pass the same test vectors the simulator passes. PROPOSED.
3. Nothing in the repository reduces the work of building the PLC runtime and the IEC editors. That work is sized in the technology selection report.
4. Three site facts are BLOCKED and must be collected before the DO-16 schematic starts: valve voltage and current, drive reference type, cable lengths.
