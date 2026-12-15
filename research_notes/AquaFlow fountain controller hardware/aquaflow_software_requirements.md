# AquaFlow software requirements for a first-party controller ("AquaFlow PLC")

Local code-and-document study of the repository at `c:\Users\user\Documents\aquaflow` (state of the working tree on 2026-12-15, app version 1.2.113). No web sources were used. All links are repository files, relative to this notes file; `:N` in the link text is a line number. "Code" means I read the source; "doc" means a document says so. Where the two disagree it is stated.

Abbreviations: PB = `aquaflow/backend/engine/protocol_bus.py`; CS = `CURRENT_STATUS.md` (repo root).

---

## 1. Protocol inventory: what the software emits and reads today

### Takeaway
There are four separate live output paths, not one: (a) the legacy 100 Hz `ShowEngine` → `ProtocolBus` (Art-Net broadcast with a fixed 4-channel dimmer+RGB layout, Modbus TCP FC06 single registers scaled 0..10000, I-CAN relay masks); (b) the Siemens S7comm DB-contract streamer (the most developed water path); (c) the Show Studio "DMX output" player (USB-DMX, Art-Net or sACN, 40 Hz, per-device channel layouts, lights and DMX water); (d) the I-CAN UDP gateway pattern runners. Every path is simulator- or loopback-tested only, except I-CAN, which ran the real site fountain; no physical S7-1200, DMX node, cable, light, pump or valve test is recorded.

### Cited Findings

**Authoritative support matrix**
- `PROTOCOL_SUPPORT` in code: dmx, artnet, sacn, modbus, ican = REAL; mqtt = GATED (stub, fails closed); opcua, bacnet = UNSUPPORTED as bus transports — [PB:30-46](../../aquaflow/backend/engine/protocol_bus.py). The doc matrix agrees and adds that "REAL" means implemented and tested driver, not field-commissioned — [PROTOCOL_SUPPORT_MATRIX.md:9-26](../../aquaflow/docs/PROTOCOL_SUPPORT_MATRIX.md).
- Capability status table: Art-Net/sACN "Implemented. Loopback-verified. Not verified on site fixtures"; Modbus TCP tested against pymodbus and fakes; S7comm tested against `fake_s7_server.py` and snap7, "No physical S7-1200 test result is recorded"; Siemens show runtime "Physical acceptance pending"; I-CAN "Bench-verified ... Not site-commissioned"; OPC UA / EtherNet-IP tag clients simulator-tested; BACnet, Beckhoff ADS, Mitsubishi MC, Omron FINS not implemented — [ARCHITECTURE.md:116-135](../../aquaflow/docs/ARCHITECTURE.md).
- Process/transport overview: engine → Art-Net/sACN (UDP), Modbus TCP :502, S7comm TCP :102, I-CAN UDP 2002 → gateway :200, OPC UA / EtherNet-IP tag clients; read-only discovery by PROFINET DCP, S7 SZL, Modbus FC43, ENIP ListIdentity, I-CAN probe — [ARCHITECTURE.md:28-45](../../aquaflow/docs/ARCHITECTURE.md).

**(a) Legacy path: ShowEngine → ProtocolBus**
- One playback/output authority: `ShowEngine._playback_loop`, `TICK_RATE = 100` (100 Hz, `asyncio.sleep(1/100)` on `time.monotonic()`); every tick it evaluates the track timeline and calls `protocol_bus.send_batch` — [show_engine.py:33, 380-405](../../aquaflow/backend/engine/show_engine.py); doc: [RUNTIME_ARCHITECTURE.md:6-18](../../aquaflow/docs/RUNTIME_ARCHITECTURE.md).
- Every output protocol is treated as stateful ("no command" = hold): the engine emits an explicit intensity-0 release for a device whose clip ended — [show_engine.py:439-521](../../aquaflow/backend/engine/show_engine.py).
- Art-Net (inline driver in PB): UDP 6454, default target `255.255.255.255` broadcast, ArtDmx opcode 0x5000, protocol version 14, sequence 0, physical 0, always 512 data bytes, universe 0..32767, 512-byte buffer per universe created on first use. `send()` transmits the whole universe once per routed command; there is no pacing or keepalive in this driver — [PB:78-168](../../aquaflow/backend/engine/protocol_bus.py).
- DMX channel layout on this path is fixed: at DMX address A the bus writes A = master/dimmer, A+1 = R, A+2 = G, A+3 = B (0..255), with RGB pre-scaled by the gated intensity so a fixture without a dimmer still goes dark. Device types lighting, fog and laser all go down this 4-channel route — [PB:758-826](../../aquaflow/backend/engine/protocol_bus.py). Doc confirms "Per-profile DMX channel layouts (RGBW, 3-channel): Not implemented. Art-Net always writes dimmer + RGB" for this path — [ARCHITECTURE.md:135](../../aquaflow/docs/ARCHITECTURE.md).
- On this path "dmx", "artnet" and "sacn" devices are all routed to the one Art-Net driver (`self._drivers["dmx"] = artnet`; sacn devices mapped to key "artnet") — [PB:460-481, 536-543](../../aquaflow/backend/engine/protocol_bus.py). The designed-fixture registry is 1-indexed for universes; Art-Net output subtracts one — [PB:522-541](../../aquaflow/backend/engine/protocol_bus.py).
- DMX map entries are rejected (fixture stays unmapped, no output) when universe < 0 or channel outside 1..512 — [PB:872-914](../../aquaflow/backend/engine/protocol_bus.py).
- Modbus TCP (pumps, valves, flame on this path): one FC06 write per command; value = `int(intensity × 10000)` (0..10000 scale); register comes from the designed fixture (`plc_host`, `plc_port`, `plc_register`, default 0x0001). The per-fixture unit id is stored but the driver is created with host and port only (unit id 1) — [PB:171-227, 544-570, 728-756](../../aquaflow/backend/engine/protocol_bus.py).
- Modbus blackout writes 0 to register 0x0001 only — [PB:221-223](../../aquaflow/backend/engine/protocol_bus.py).
- Modbus client: FC02, FC03, FC04, FC05, FC06 only, plus FC43/14 identification; full MBAP validation; one request in flight; request timeout 1.0 s, connect timeout 3.0 s; reconnect backoff doubling to 30 s — [modbus_client.py:1-30, 129-148](../../aquaflow/backend/engine/modbus_client.py).
- Fail-closed routing: a fixture with no DMX/Modbus/I-CAN mapping gets no output and is listed in status; on commissioned hardware playback refuses to start with unmapped fixtures or address conflicts, and runs a preflight gate (missing links, address conflicts, pump/valve dependencies, output limits, min on/off, flame rules) — [PB:828-870](../../aquaflow/backend/engine/protocol_bus.py), [show_engine.py:254-327](../../aquaflow/backend/engine/show_engine.py).
- Failure behaviour: stop and E-stop call `blackout()` (Art-Net: zero and send every universe once; I-CAN: all-off per group). Art-Net send errors are logged at debug and return False; no reconnect logic is needed for UDP — [PB:136-164, 920-940](../../aquaflow/backend/engine/protocol_bus.py).

**Stand-alone "production" Art-Net / sACN drivers (`backend/protocols/`)**
- `protocols/artnet_driver.py`: ArtDmx builder/parser with 15-bit universe split (net/subnet/universe), 8-bit sequence, per-universe unicast or broadcast targets, send loop capped at 44 Hz, sends a universe when dirty or after 1 s (keepalive), blackout + 50 ms flush on stop, socket re-open on error. ArtPoll/ArtPollReply opcodes are defined but the driver does not answer or send them — [artnet_driver.py:21-27, 130-246](../../aquaflow/backend/protocols/artnet_driver.py).
- `protocols/sacn_driver.py`: full E1.31 data packet (root/framing/DMP layers, start code 0, 512 slots always), universes 1..63999, multicast 239.255.hi.lo port 5568 and/or unicast targets, priority 0..200 (default 100), random CID per process, source name "AquaFlow Studio", synchronisation address 0, multicast TTL 1, 44 Hz cap with 1 s keepalive — [sacn_driver.py:23-105, 151-288](../../aquaflow/backend/protocols/sacn_driver.py).
- Outside tests, these two classes are instantiated only by `scripts/hardware_verification_harness.py`; the live paths use the inline PB driver or `net_dmx.py` (grep result) — [hardware_verification_harness.py:56-71](../../aquaflow/backend/scripts/hardware_verification_harness.py).
- Pacing fix: on Windows `asyncio.sleep` wakes up to one 15.6 ms tick early; measured Art-Net output was ~64 Hz before `paced_loop` (perf_counter-based, never bursts to catch up) — [frame_pacing.py:1-59](../../aquaflow/backend/protocols/frame_pacing.py).
- A third Art-Net emitter exists for the DMX monitor / manual channel tools: `HardwareOutputManager` with 16 preallocated universes and broadcast flush; discovery sends ArtPoll and parses ArtPollReply — [network_scanner.py:250-325, 446-502](../../aquaflow/backend/engine/discovery/network_scanner.py).

**(c) Show Studio "DMX output" (USB-DMX cable, Art-Net node or sACN node)**
- `UsbLightPlayer` builds frames at `FRAME_HZ = 40`; limits: universes numbered 1..32, at most 16 outputs in total, at most 4 USB cables; `SYNC_TIMEOUT = 3.0 s` without a playhead report → all channels 0; clock resync only when the reported position differs by more than 40 ms; test look 10 s; hand-set channels revert after 30 s — [usb_lights.py:29-42](../../aquaflow/backend/engine/usb_lights.py).
- Channel layouts per device, in channel order: lights use tokens D (dimmer), R, G, B, W; water devices use V (level 0..255: pump speed, proportional valve) or S (on/off: 255 or 0); a number 0..255 is a fixed-value channel. RGBW moves the white part to W; off means every channel 0 including fixed values; overlapping devices merge highest-takes-precedence — [usb_lights.py:45-101, 393-439](../../aquaflow/backend/engine/usb_lights.py).
- Device classes: lights, pumps, valves and nozzles only; flame, fog, laser, pyro, sfx are refused; motion clips (`motion_pan/tilt/angle/roll`) are filtered out — [usb_lights.py:38-42, 207-260](../../aquaflow/backend/engine/usb_lights.py). CS states the limits: "No pan / tilt / gobo / 16-bit channels. No RDM, and no Art-Net node search in this dialog", "Show Studio must stay open", "scheduled shows do not use this output" — [CS:206](../../CURRENT_STATUS.md).
- Network output (`net_dmx.py`): one sender thread per universe repeats the latest full 512-slot frame at `SEND_HZ = 40`; Art-Net host empty = broadcast, sACN host empty = the universe's multicast group; Art-Net sequence cycles 1..255; sACN TTL 8; optional bind address for multi-NIC PCs; on close sends 3 blackout frames and, for sACN, 3 frames with the stream-terminated option bit; send errors are retried every tick; "ok" only means the packet left the PC — [net_dmx.py:1-155](../../aquaflow/backend/protocols/net_dmx.py).
- Universe numbering on the wire: Art-Net counts from 0, sACN from 1; the dialog's universe N maps to Art-Net N−1 unless typed — [usbDmx.js:37-40](../../aquaflow/frontend/src/hardware/usbDmx.js).
- USB cables: ENTTEC DMX USB Pro framing (0x7E, label 6, length, start code 0 + 512 slots, 0xE7) at 40 Hz; Open DMX / FTDI: PC generates break (≥92 µs) and MAB, 250 kbit/s 8N2, frame time 22.57 ms + 5 ms margin; sender thread repeats the latest frame; 3 blackout frames on close — [usb_dmx.py:1-37, 156-199](../../aquaflow/backend/protocols/usb_dmx.py).
- Doc/code disagreement: the protocol matrix says USB-DMX is "Lights only (other fixtures are refused)" — [PROTOCOL_SUPPORT_MATRIX.md:28-37](../../aquaflow/docs/PROTOCOL_SUPPORT_MATRIX.md) — but the code and the later status entry drive pumps, valves and nozzles with layouts V/S under the water permit — [CS:196-205](../../CURRENT_STATUS.md).
- Evidence: loopback test saw Art-Net universe 0 `[128,255,0,0]` for a red light at 50 %, 40 packets/s; a 128-light show ran "about 38 frames/s" on a simulated Pro box; nothing physical — [CS:204-205, 301](../../CURRENT_STATUS.md).

**PLC tag engine (not a show transport)**
- `PLCManager` polls tags per PLC at `scan_rate_ms = 100` (minimum 10 ms), reconnects with 1 s → 30 s backoff; read-only tags are refused for writes; non-zero writes need safety permit + pump_enable; drivers: Siemens S7 (python-snap7 3.x + raw S7comm fallback, TCP 102), Modbus TCP (502), OPC UA via asyncua (4840), Allen-Bradley Logix via pycomm3 (44818) — [plc_engine.py:189-217, 996-1042](../../aquaflow/backend/plc/plc_engine.py), [PLC_LIBRARIES.md:7-27](../../aquaflow/docs/PLC_LIBRARIES.md).
- "PLC connections are not persisted and are lost on restart" — [ARCHITECTURE.md:110-112](../../aquaflow/docs/ARCHITECTURE.md).

**Discovery (read-only)**
- PROFINET DCP Identify-All (needs Npcap on Windows), S7comm identify (COTP + setup + SZL 0x0011/0x001C), Modbus FC43/14, EtherNet/IP ListIdentity, I-CAN 0x03 probe, ArtPoll — [PROTOCOL_SUPPORT_MATRIX.md:39-47](../../aquaflow/docs/PROTOCOL_SUPPORT_MATRIX.md).
- Evidence ladder used by discovery: `host_seen → port_open → protocol_confirmed → identity_confirmed → data_access_verified → configured → commissioned` — [FOUNTAIN-PLC-DISCOVERY-AND-PROGRAMMING-RESEARCH.md:35-39](../../docs/research/FOUNTAIN-PLC-DISCOVERY-AND-PROGRAMMING-RESEARCH.md).

### Inferences
- On the legacy PB path the Art-Net rate is not limited to 44 Hz: each lighting command in a 100 Hz batch triggers a full-universe packet, so a universe with N active fixtures can receive up to N × 100 packets/s. A first-party node used with this path must tolerate bursts well above 44 Hz and unsequenced packets (sequence 0), or the software must be changed to use the paced driver.
- Because PB's Modbus blackout only zeroes register 0x0001, a controller exposing per-fixture holding registers cannot rely on the PC to zero them on stop/E-stop; it needs its own command watchdog. (The show engine's per-device release commands cover normal clip ends, not a blackout.)
- The Modbus client has no FC16/FC15, so any register map designed for today's software must be writable one register (FC06) or one coil (FC05) at a time; multi-register atomic frames need new software.
- sACN is only really emitted by the Studio DMX output (`net_dmx.py`); the legacy bus silently sends Art-Net for "sacn" devices.

### Gaps
- No ArtSync, ArtAddress, ArtPollReply (as a node), RDM, sACN synchronisation or universe-discovery packets exist anywhere in the sender code; whether target nodes need them is not answered by the repo.
- `HardwareOutputManager` was only skimmed; its exact packet cadence was not verified.
- OPC UA and EtherNet/IP drivers were not read in detail (only their support tier and poll loop).

---

## 2. The Siemens runtime contract (DB layout, capacities, semantics) and whether a first-party controller can emulate it

### Takeaway
The Siemens path is a byte-exact, versioned data-block contract over classic S7comm (ISO-on-TCP port 102, absolute Read Var / Write Var): 16 pumps (UInt 0..27648 + mode byte), 512 valve bits, 32 RGB lights (3 bytes each), a 64-byte PLC-owned header with magic/version/site-signature/heartbeat/permit/fault/ack, and a PLC-owned feedback bank. The code is at contract v3 (PLC keeps a 10 ms show clock and applies timestamped banks from a 32-slot ring the PC keeps 1.5 s ahead) with v2 (100 ms streamed) as fallback; the four contract documents still describe v2. A controller that serves this DB over an S7comm subset would be driven by today's software with no code change, within those capacities; the repo already contains a Python reference of the PLC side (`FakeAquaFlowPlc`).

### Cited Findings

**Transport and versions**
- Transport: ISO-on-TCP/COTP + classic S7comm Read Var / Write Var on TCP 102, rack/slot default 0/1 (configurable), DB default 100 (allowed 100..65535), non-optimized absolute addressing, big-endian words, bit 0 = LSB — [SIEMENS-PLC-RUNTIME-CONTRACT.md:1-14](../../aquaflow/docs/SIEMENS-PLC-RUNTIME-CONTRACT.md), [site.py:65-75](../../aquaflow/backend/engine/siemens/site.py).
- Code constants: `MAGIC = 0xAF03`, `CONTRACT_VERSION = 3`, `PROGRAM_VERSION = 0x00030000`, legacy v2 / `0x00020000`, `HEADER_SIZE = 64`, `CYCLE_MS = 10` (v3 fast cyclic OB), `LEGACY_CYCLE_MS = 100`, `WATCHDOG_MS = 1000`, `UNDERRUN_LIMIT_MS = 1000` — [contract.py:14-27](../../aquaflow/backend/engine/siemens/contract.py).
- Doc/code disagreement: the contract doc says "Contract version: 2, Program version 2.0, DB length 472 bytes, one 100 ms cyclic interrupt" — [SIEMENS-PLC-RUNTIME-CONTRACT.md:3-8](../../aquaflow/docs/SIEMENS-PLC-RUNTIME-CONTRACT.md); the runtime-architecture doc says "refreshed at 10 Hz" — [SIEMENS-RUNTIME-ARCHITECTURE.md:28-30](../../aquaflow/docs/SIEMENS-RUNTIME-ARCHITECTURE.md); the Zero-TIA doc calls it a "212-byte DB" — [SIEMENS-ZERO-TIA-ARCHITECTURE-DECISION.md:46](../../aquaflow/docs/SIEMENS-ZERO-TIA-ARCHITECTURE-DECISION.md). A status entry of 2026-10-21 said the backend v3 changes were uncommitted — [CS:873](../../CURRENT_STATUS.md); the v3 code is in the tree now.

**DB layout (v2 part, unchanged in v3)** — [SIEMENS-PLC-RUNTIME-CONTRACT.md:16-51](../../aquaflow/docs/SIEMENS-PLC-RUNTIME-CONTRACT.md), offsets confirmed in [contract.py:29-48](../../aquaflow/backend/engine/siemens/contract.py)

| Bytes | Field | Owner |
|---|---|---|
| 0..1 | Magic 0xAF03 | PLC |
| 2..3 | ContractVersion | PLC |
| 4..5 | HeaderSize = 64 | PLC |
| 6..7 | Status bits (0 Running, 1 Ready, 2 watchdog healthy, 3 command accepted, 4 fault) | PLC |
| 8..11 | SiteSignature (CRC32) | PLC |
| 12..15 | ProgramVersion | PLC |
| 16..17 | PlcHeartbeat (increments every cycle) | PLC |
| 18..19 | AquaFlowHeartbeat (increments per committed frame) | PC |
| 20..21 | Permit bits (0 combined, 1 E-stop, 2 level, 3 thermal, 4 drive, 5 pressure) | PLC |
| 22..23 | FaultCode | PLC |
| 24..25 | AckSequence | PLC |
| 26..27 | CommandSequence (commit marker, written last) | PC |
| 28..29 | CommandFlags (bit 0 RUN, bit 1 RESET, bit 2 BUFFERED (v3), bit 15 STAGING) | PC |
| 30..31 | RejectedReason | PLC |
| 32..33 | FeedbackSequence | PLC |
| 34..35 | CycleMs | PLC |
| 36..41 | Capacities: 16 pumps, 512 valves, 32 lights | PLC |
| 44..47 | LastCommandAgeMs | PLC |
| 64..95 | PumpSpeed[16] UInt 0..27648 | PC |
| 96..111 | PumpMode[16] byte (0 off, 1 automatic) | PC |
| 112..175 | ValveBits[64 bytes] = 512 valves | PC |
| 176..271 | LightRGB[96] = 32 × (R,G,B) 0..255 | PC |
| 272..303 | PumpApplied[16] | PLC |
| 304..307 | PumpRunningBits, PumpFaultBits | PLC |
| 308..371 | ValveFeedbackBits (512) | PLC |
| 372..467 | LightAppliedRGB | PLC |
| 468..471 | LightActiveBits | PLC |

- Command bank = bytes 64..271 = 208 bytes; feedback bank = bytes 272..471 = 200 bytes — [contract.py:33-48](../../aquaflow/backend/engine/siemens/contract.py).
- v3 additions: PLC-owned header fields LastLate (42), ShowClock UDInt ms (48), BufferRead (52), BufferCapacity (54), WorstLate (56), BufferStatus bits ACTIVE/UNDERRUN/LATE (58), AppliedAt (60); PC-owned stream control at 472 (BufferWrite UInt, StreamKeepalive UInt, ValidUntilMs UDInt, one 8-byte write); ring at offset 488, 32 slots × 212 bytes (AtMs UDInt + 208-byte bank); `DB_SIZE = 488 + 32×212 = 7272` bytes; `MAX_S7_WRITE = 212` "at the S7-1200's negotiated 240-byte PDU" — [contract.py:50-75](../../aquaflow/backend/engine/siemens/contract.py).
- Fault codes: 0 none, 1 local_interlock_open, 2 command_watchdog_expired, 3 pump_fault, 4 invalid_command, 5 buffer_underrun. Rejections: 1 local_permit_off, 2 off_handshake_required, 3 command_frame_unstable, 4 pump_has_no_open_outlet, 5 stream_mode_change — [contract.py:95-111](../../aquaflow/backend/engine/siemens/contract.py).

**Encoding of a bank**
- Pump: `round(percent × 27648 / 100)`, capped at the channel's `max_percent`, forced to 0 unless at least one of its outlet valves is open; mode byte 1 when non-zero. Valve: one bit, only 0 or 100 accepted. Light: `round(colour% × master% × 255 / 10000)` per R, G, B (master is pre-multiplied; no separate dimmer or white byte) — [site.py:514-551](../../aquaflow/backend/engine/siemens/site.py).
- Site limits: channel kinds are only pump/valve/light; `max_percent` 1..100 (default 40); `min_on_ms` / `min_off_ms` 100..30000 (default 500); pump output `%QW`, valve `%Qx.y`, light `%QB` (3 consecutive bytes), pump enable `%Qx.y`, optional feedback/fault inputs `%Ix.y`; every valve must name its supplying pump and every pump needs at least one valve; safety inputs estop_ok, level_ok, thermal_ok, drive_ok, pressure_ok as healthy-high `%Ix.y` — [site.py:109-165](../../aquaflow/backend/engine/siemens/site.py).
- Site signature = CRC32 over sorted JSON of contract name, wire contract version, site id, DB number, safety inputs, TIA hardware and per-channel routing/limits — [site.py:168-177](../../aquaflow/backend/engine/siemens/site.py).
- Show limits: 1..20000 clips, clip duration 0.1..1800 s, start 0..1800 s (30-minute maximum), value 0..100, overlapping clips on one output refused — [site.py:435-473](../../aquaflow/backend/engine/siemens/site.py), [plcLimits.js:92, 121-126](../../aquaflow/frontend/src/hardware/plcLimits.js).

**Transaction and timing (PC side)**
- Commit of one bank (v2 and control commits in v3): write flags = 0x8000 (staging) → write 208 command bytes → write AquaFlow heartbeat → write final flags (RUN [+BUFFERED] or 0) → write sequence; then poll the header every 20 ms for up to 0.7 s until AckSequence and FeedbackSequence equal the sequence, then read the 200-byte feedback bank. No ack → "outputs are unconfirmed", no further non-zero frame — [runtime.py:319-357](../../aquaflow/backend/engine/siemens/runtime.py).
- Verify (read-only): read header twice 250 ms apart; requires magic, version/header size, program version, site signature, exact capacities, cycle time, moving heartbeat, PLC not already RUN; for v3 the measured heartbeat tick period must be within ×0.5..×2 of 10 ms — [runtime.py:241-311](../../aquaflow/backend/engine/siemens/runtime.py), [contract.py:178-208](../../aquaflow/backend/engine/siemens/contract.py).
- Arm: needs verified current revision, software safety permit (permit + pump_enable + valve_enable), flow path confirmation, commissioned channels (physical mode), PLC local permit, PLC not running; sends an acknowledged all-zero OFF frame — [runtime.py:359-401](../../aquaflow/backend/engine/siemens/runtime.py).
- Streamed playback (v2 PLC or preview): one bank per loop, `asyncio.sleep(0.1)` plus commit time; stated accuracy ±75 ms — [runtime.py:29-36, 605-634](../../aquaflow/backend/engine/siemens/runtime.py).
- Buffered playback (v3): `LOOKAHEAD_MS = 1500`, `REFILL_PERIOD_S = 0.05`, `KEEPALIVE_BUDGET_S = 0.25`, banks placed at every clip edge (ms resolution) and every `FADE_STEP_MS = 50` during fades, unchanged banks skipped, final all-OFF bank at show duration; each loop: supervise header (permit, heartbeat ≤ 1 s old), write due slots, one 8-byte control write (write index, keepalive, ValidUntil), read feedback; stated accuracy = one 10 ms cycle — [runtime.py:26-70, 659-719](../../aquaflow/backend/engine/siemens/runtime.py).
- Manual hold re-commits the same bank every 100 ms — [runtime.py:721-736](../../aquaflow/backend/engine/siemens/runtime.py).
- Stop/E-stop: cancel task, commit an all-zero frame with RUN=0 and wait for ack; on failure state becomes `stop_unconfirmed`; reconnect only re-verifies, never re-arms or resumes — [runtime.py:313-317, 738-802](../../aquaflow/backend/engine/siemens/runtime.py).
- One-owner rule is per AquaFlow process only: "The contract has no cross-process lease field" — [SIEMENS-PLC-RUNTIME-CONTRACT.md:96-98](../../aquaflow/docs/SIEMENS-PLC-RUNTIME-CONTRACT.md).
- S7 client: COTP TPDU size 1024, PDU reference checked, one request in flight, default timeout 1.5 s (runtime uses 0.5 s), backoff to 30 s — [s7_client.py:130-211](../../aquaflow/backend/engine/siemens/s7_client.py).

**What the PLC program is expected to do (generated SCL)**
- Runs once per cycle from cyclic interrupt OB200 (`AquaFlowCycle`, 10 ms, phase 0); LocalPermit = EstopOK AND LevelOK AND ThermalOK AND DriveOK AND PressureOK; command age counter; if NOT LocalPermit or CommandAge ≥ 1000 ms → Ready/Running removed, outputs safe; show clock +10 ms per execution; applies a ring bank when ShowClock reaches its AtMs, records lateness; if ShowClock passes ValidUntil holds the last bank up to 1000 ms then stops with fault 5; flushes the ring on leaving RUN — [tia_package.py:248-391, 449-470](../../aquaflow/backend/services/siemens/tia_package.py).
- Per-valve minimum on/off timing enforced in the PLC (age counters to 30 s), pump speed clamped to `max_percent × 27648 / 100`, "A pump is disabled unless at least one mapped supplied valve is open" — [tia_package.py:133-157, 469](../../aquaflow/backend/services/siemens/tia_package.py).
- Responsibility split: AquaFlow owns show timing, requested values, operator gates, verification, sequence, diagnostics; standard PLC logic owns stable-frame adoption, watchdog, clamping, valve timing, pump flow-path interlock, local permissives, applied feedback, fault codes; drive/cabinet owns VFD ramps/trips, contactors; an independent safety system owns hardwired E-stop — [SIEMENS-RUNTIME-ARCHITECTURE.md:32-41](../../aquaflow/docs/SIEMENS-RUNTIME-ARCHITECTURE.md).
- Feedback quality: `physical` when a running/open input is mapped, otherwise `plc_applied`; RGB feedback is always PLC-applied — [SIEMENS-PLC-RUNTIME-CONTRACT.md:79-81](../../aquaflow/docs/SIEMENS-PLC-RUNTIME-CONTRACT.md).
- Reference implementation of the PLC side in Python: `FakeS7Server` (COTP/S7comm responder with fault injection) and `FakeAquaFlowPlc` (v3 clock, ring, keepalive watchdog, underrun hold/stop, min on/off, or v2) — [fake_s7_server.py:13-64, 387-646](../../aquaflow/backend/engine/simulators/fake_s7_server.py).
- Supported Siemens hardware catalogue for the site wizard: S7-1200 G1 (FW V4.x) CPUs 1211C..1217C, signal boards and SM 12xx modules, S7-1500 (1511/1513/1511C/1512C) and ET 200SP CPU 1510SP; G2 and F-CPUs not supported; default hardware = CPU 1215C DC/DC/DC FW V4.4 — [devices.py:61-164](../../aquaflow/backend/engine/siemens/devices.py).
- Nozzle clips are translated to valve windows (stretched to min-on, merged across gaps < min-off) and a pump without own clips follows its outlets at `show_percent` (default 30) — [devices.py:1005-1093](../../aquaflow/backend/engine/siemens/devices.py).

**Separate, smaller contract: Field I/O DB1 "AquaFlowIO"**
- DB1 non-optimized, PUT/GET enabled: DBW0 HEARTBEAT (UInt, +1 about every 100 ms), DBX2.0 ESTOP_OK, DBX2.1 VFD_OK, DBX2.2 THERMAL_OK, DBX2.3 LEVEL_FLOAT_OK, DBW4 LEVEL_RAW, DBW6 PRESSURE_RAW, DBW8 FLOW_RAW (0..27648), DBW10 VFD_SPEED_FB, DBW12 CMD_PUMP_SPEED (0..27648, PC → PLC), DBW14 CMD_FLAGS bit 0 = output enable; spare to DBB63 — [S7_DB_CONTRACT.md:29-45](../../aquaflow/docs/S7_DB_CONTRACT.md), profile `aquaflow-s7-1215c-v1` in [s7_profiles.py:25-66](../../aquaflow/backend/plc/s7_profiles.py).

**Evidence status**
- Only FakeS7Server tests plus one operator-reported TIA V17 PLCSIM/NetToPLCsim Verify on 2026-09-30 (magic AF03, contract v2, moving heartbeat); "Physical S7-1200: UNVERIFIED" — [SIEMENS-RUNTIME-COMMISSIONING.md:139-158](../../aquaflow/docs/SIEMENS-RUNTIME-COMMISSIONING.md).

### Inferences
- S7-contract emulation is the zero-software-change route: a controller that answers COTP connect, S7 setup-communication, Read Var and Write Var on one DB (byte access; reads of 64, 200 and 8 bytes, writes up to 212 bytes per request) and implements the header/ack/ring/watchdog logic of `FakeAquaFlowPlc` would pass Verify/Arm/Start as written. SZL identity is optional (expected order number/firmware may be left blank). The site wizard would still ask for `%Q`/`%I` style addresses and a TIA section; these are only strings to the runtime but must be non-empty to arm in physical mode.
- Throughput the emulator must sustain: in buffered mode about 20 loops/s, each with one 64-byte read, zero to several 212-byte writes, one 8-byte write and one 200-byte read (roughly 60–100 S7 transactions/s on one TCP connection); in streamed mode about 5 writes + 1–2 header reads + 1 feedback read per ~150 ms.
- The contract cannot carry: more than 16 pumps / 512 valves / 32 lights, RGBW or dimmer channels, proportional valves, moving-nozzle angles, fog/air/fire channels, analog sensor values, or per-channel fault detail beyond pump fault bits. A first-party native contract would be a superset; emulation alone will not cover the large projects in section 7.
- Emulating the contract over Modbus TCP is not possible with today's software: there is no Modbus driver for the Siemens site runtime, and the Modbus client lacks multi-register writes. It would be a new driver (the encoding functions `frame_from_values` / `bank_schedule` are transport-independent and reusable).
- The v3 design (PC fills a short timestamped ring; controller owns the clock) already matches what a first-party controller should do natively; a larger ring simply turns "live buffered" into "whole show uploaded".

### Gaps
- No measured S7 round-trip times or ring-fill margins on real hardware exist in the repo; LOOKAHEAD 1500 ms / 32 slots were validated only against the fake PLC.
- `tia_package.py` was read through extracted lines, not end to end; the exact SCL for acknowledgement ordering was not line-checked.
- Behaviour with more than one AquaFlow PC or another S7 writer is explicitly unsolved (no lease field).

---

## 3. The I-CAN / CAN-bus gateway path (what the owner's installed Chinese hardware speaks)

### Takeaway
"I-CAN" is a reverse-engineered UDP protocol to a NETCAN Ethernet-to-CAN gateway in front of a Chinese "Music Fountain Control System" relay cabinet: 13-byte datagrams, PC port 2002 ↔ gateway port 200, opcode 0x08 carrying a big-endian uint32 group id and a 40-bit on/off channel mask, fire-and-forget with no acknowledgement, streamed continuously (vendor ≈ every 250 ms; AquaFlow 10 Hz). It is strictly binary relay control; the CAN side itself was never captured. It is the only path proven to move the real fountain.

### Cited Findings
- Frame: UDP, exactly 13 bytes; byte 0 opcode; bytes 1..4 group id big-endian uint32; bytes 5..9 a 5-byte mask where bit b of mask byte i = channel i×8+b+1 (channels 1..40); bytes 10..12 trailer 00 00 00. Opcodes: 0x08 PC→GW output/state (and GW→PC telemetry-shaped reply), 0x03 PC→GW channel-address poll, 0x07 GW→PC status reply. Meaning of bytes 2, 3, 10..12, any checksum/sequence, and whether 0x03/0x07 is read or write remain unknown — [ican/protocol.py:8-62](../../aquaflow/backend/engine/ican/protocol.py).
- Proven on the site hardware 2026-08-31: a 0x08 frame "RUNS THE FOUNTAIN"; the gateway does not acknowledge 0x08 frames; observed site addresses PC 192.168.5.200, gateway 192.168.5.2:200 — [ican/protocol.py:11-48](../../aquaflow/backend/engine/ican/protocol.py).
- 0x03 poll addresses seen were 1, 9, 17, 25 "stride 8, matching the 8-channel SSR-8Y-A relay banks" — [ican/protocol.py:40-42](../../aquaflow/backend/engine/ican/protocol.py).
- Streaming: the vendor software streams state continuously (19,152 output frames in the site capture, ~250 ms apart); AquaFlow re-sends the absolute state of every driven group at `refresh_interval = 0.1` s while armed; after a blackout it keeps streaming OFF ("silence is not an off command") — [ican/connection.py:85-92, 407-478](../../aquaflow/backend/engine/ican/connection.py).
- Gates: connecting never emits output; output needs explicit `enable_output` (operator types `ARM OUTPUT`) and `confirmed=True`; on link loss the last output is forgotten, not resent; local port 2002 must be genuinely free (no SO_REUSEADDR) because the vendor application owns it when running — [ican/connection.py:13-21, 169-198, 331-405](../../aquaflow/backend/engine/ican/connection.py).
- Bus integration: I-CAN devices are keyed by device id (group, channel, safety_max, type); intensity ≥ 0.5 = relay on; one 0x08 frame per changed group per batch; a group stays dirty until its frame is accepted — [PB:320-343, 573-670](../../aquaflow/backend/engine/protocol_bus.py).
- Channel map model: device types lighting, jet, pump, valve, flame, fog, water_curtain, laser, aux, unknown; hazardous = pump, valve, flame, laser; persisted in `data/ican_channel_map.json` — [ican/mapping.py:24-34, 150-165](../../aquaflow/backend/engine/ican/mapping.py).
- Cabinet evidence (photos): "the blue I-CAN NETCAN converter feeds the black Music Fountain Control System, which drives rows of JGX4080 solid-state relays and separate CHINT multi-pole power circuits"; layout recorded as 9 front outputs on one pump, two rear high sides on one pump, 64 middle nozzles on four pumps; captured groups 1, 2, 9, 17, 25; groups 1 and 9 expose 32 channels each (the 64 middle nozzles); group 2 ch 1-8 front candidates; group 25 ch 33-34 rear-high candidates; pump addresses, start/stop order and group 17 function unassigned — [CS:1777-1806](../../CURRENT_STATUS.md).
- Protections in the site workflow: group 2 locked (old database identifies a separate frequency controller), group 25 locked (rear/fire outputs), group 17 only all-off or its exact captured "support" state (7 channels); every stop/completion/safety loss/disconnect ends with an all-group blackout — [SITE-ICAN-DESIGN-TEST-GUIDE.md:260-266](../../docs/guides/SITE-ICAN-DESIGN-TEST-GUIDE.md).
- Site show limits: 64 capture-mapped running valves of 100 design outlets (12 running outlets, 16 foam and 8 peacock outlets unmapped), 7 pumps in the engineering project name, exact conversion enforces a 100 ms minimum state, at most 500 states, shows ≤ 10 minutes, ≤ 20,000 clips; the legacy vendor shows used 76-valve effects — [SITE-ICAN-DESIGN-TEST-GUIDE.md:107-116, 156-168, 186-190, 324-327](../../docs/guides/SITE-ICAN-DESIGN-TEST-GUIDE.md).
- Timing of real choreography: the hardware-proven one-minute demo is 2,503 events across the five groups; playback is server-timed in the backend — [CS:1808-1825](../../CURRENT_STATUS.md).
- Catalogue entry: vendor "I-CAN (音乐喷泉控制系统)", model "32-ch Music Fountain Control System + NETCAN Ethernet/CAN gateway", default config group 0 / channels 1-32 / refresh 10 Hz; verification level `bench_verified` — [controller_catalog.py:125-155, 87-91](../../aquaflow/backend/engine/discovery/controller_catalog.py).
- Document disagreement: the catalogue default says "site capture: ~30 live channels, all group 0", while the later status entries and the site guide work with groups 1, 2, 9, 17 and 25 — [controller_catalog.py:138](../../aquaflow/backend/engine/discovery/controller_catalog.py) vs [CS:1784](../../CURRENT_STATUS.md).
- Pumps at this site run from a ZONCEN VFD; the planned route for speed is the S7-1215C analog output, not I-CAN — [S7_DB_CONTRACT.md:55-57](../../aquaflow/docs/S7_DB_CONTRACT.md), [controller_catalog.py:418-437](../../aquaflow/backend/engine/discovery/controller_catalog.py).
- A planned but unstarted follow-on would replace or parallel the NETCAN route with an S7 channel-mask output path: "AF-S7OUT-001..005 ... DB contract v2 with CMD_CH_MASK + command watchdog ... Awaiting go + second SM 1222 on order" — [AF-IO-PLAN.md:79-82](../../docs/archive/plans/AF-IO-PLAN.md).

### Inferences
- The installed Chinese system is an on/off relay architecture: PC → Ethernet → CAN gateway → controller board(s) → 8-channel SSR banks → 24 V solenoids / contactors, with VFD frequency handled by a separate controller on its own group. A first-party controller that wants to replace it needs (i) dense 24 V DC switched outputs in banks of 8, (ii) a watchdog that drops outputs when the state stream stops, and (iii) optionally an I-CAN-compatible UDP listener (13-byte 0x08 frames, answer 0x03 with 0x07) so existing I-CAN show data and the AquaFlow I-CAN driver keep working unchanged.
- Whether the real cabinet has an output watchdog is not proven; the code only assumes one may exist and streams accordingly.
- The 100 ms minimum state and 10 Hz refresh mean this path's timing resolution is about 100 ms; it is the coarsest of the four paths.

### Gaps
- The CAN-bus side (bit rate, identifiers, frame layout between gateway and relay controller) is not in the repository; only the UDP side was captured.
- The exact model of the "Music Fountain Control System" board, its channel count per board and its electrical ratings are not recorded; relay types are named inconsistently (SSR-8Y-A in code comments, JGX4080 in the status log).
- Group-to-relay address translation, the function of group 17 and pump start/stop sequencing are explicitly unknown.

---

## 4. Field I/O and safety: what is modelled, at what rate, and where it runs

### Takeaway
The safety logic is a software state machine in the PC backend (`SafetyKernel`, 50 Hz) that gates every output path, fed by a polled field-I/O layer (default 0.5 s scan, quality-tagged readings over S7 or Modbus). It models water level, pressure, pump flow, valve position, VFD fault, thermal, E-stop chain, PLC heartbeat and a runtime watchdog. It is explicitly not a rated safety function: the hardwired E-stop chain and the PLC's local permit are expected to remove energy. There is no wind input and no automatic wind reduction in the runtime; analog readings only affect the permit through their quality, not through thresholds.

### Cited Findings
- Kernel: `LOOP_HZ = 50`, `WATCHDOG_TIMEOUT = 2.0 s`, `PLC_HEARTBEAT_TIMEOUT = 3.0 s`; states BOOT, SAFE_IDLE, ARMED, LIVE, FAULT, EMERGENCY_STOP, RECOVERY, MAINTENANCE, DRY_RUN — [safety_kernel.py:22-31, 103-107](../../aquaflow/backend/safety/safety_kernel.py).
- Inputs (all booleans): water_level_ok, pressure_ok, pump_running, pump_flow_ok, valve_positions_ok, vfd_ok, plc_heartbeat_ok, thermal_ok, flame_permit, laser_permit, estop_chain_closed, watchdog_ok, operator_arm — [safety_kernel.py:63-78](../../aquaflow/backend/safety/safety_kernel.py).
- Reactions: E-stop chain open → EMERGENCY_STOP (latched); low water → LOW_WATER (not latched); pressure → OVER_PRESSURE (latched); pump running without flow → PUMP_DRY_RUN (latched); valve mismatch → VALVE_TIMEOUT; VFD fault and thermal latched; watchdog missed latched — [safety_kernel.py:343-376](../../aquaflow/backend/safety/safety_kernel.py).
- Outputs: master `permit` only in ARMED/LIVE/DRY_RUN and only when no required field point is blind; `pump_enable = permit ∧ level ∧ pressure ∧ vfd_ok`; `valve_enable = permit ∧ pressure`; flame/laser need their explicit permits and LIVE; fog and lighting enabled except in EMERGENCY_STOP/BOOT; DRY_RUN forces pump/valve/flame/laser off — [safety_kernel.py:397-430](../../aquaflow/backend/safety/safety_kernel.py).
- The kernel's software watchdog is kicked from the backend telemetry loop every 0.25 s — [main.py:350-361](../../aquaflow/backend/main.py).
- Output gate on the legacy bus: NaN/inf → 0; per-fixture and global intensity caps; permit and per-subsystem enable; flame hard limit `FLAME_MAX_DURATION = 3.0 s` continuous on-time with latch until the command drops to zero or a 0.5 s command gap — [PB:276-279, 370-455](../../aquaflow/backend/engine/protocol_bus.py).
- Field point model: kinds AI/DI/AO/DO; raw types uint16/int16/bool/real; `value = raw × scale + offset`; `raw_max` default 27648 (Siemens span; "ADAM uses 65535"); signal "4-20mA" → below 3.5 mA is FAULT with value None; "0-10V" has no broken-wire detection; qualities GOOD/STALE/FAULT/UNKNOWN; bindable inputs listed in `BINDABLE_INPUTS` — [field_points.py:49-81, 110-189](../../aquaflow/backend/engine/field_points.py).
- Poll loop: default `scan_rate_s = 0.5` (minimum 0.05), STALE after 3× scan, heartbeat dead after 5× scan with no change; sources `modbus:HOST[:PORT[:UNIT]]` (FC04 for 3xxxx addresses, FC03 otherwise, FC02 for DI) or `s7:HOST[:RACK[:SLOT]]` (DB dialect); AO/DO are not polled — [field_io.py:16-33, 66-75, 126-209](../../aquaflow/backend/engine/field_io.py).
- Kernel ingestion: a bound DI with a GOOD boolean reading drives the input; a required point that is not GOOD withdraws the permit (non-latched SENSOR_FAULT); PLC liveness is judged on the heartbeat counter changing — [safety_kernel.py:284-340](../../aquaflow/backend/safety/safety_kernel.py).
- Only boolean readings are copied into the interlock inputs (`isinstance(r.value, bool)`); there is no threshold comparison of analog level/pressure values in the kernel — [safety_kernel.py:313-317](../../aquaflow/backend/safety/safety_kernel.py).
- VFD write path: speed needs permit + pump_enable at call time; stop (zero speed + clear enable) is never gated; reserved points `cmd_pump_speed` (AO, raw_min..raw_max) and `cmd_enable` (DO); works over S7 (DB1.DBW12 / DBX14.0) or Modbus (FC06 / FC05); kernel FAULT/E-stop auto-stops the VFD — [vfd_command.py:1-25, 107-184](../../aquaflow/backend/engine/vfd_command.py), [CS:2072-2086](../../CURRENT_STATUS.md).
- E-stop fan-out order: safety kernel latch → show engine → protocol bus → hardware output manager → USB/network DMX player → device manager → VFD stop → Siemens sites; one failure never blocks the others — [runtime_authority.py:87-114](../../aquaflow/backend/engine/runtime_authority.py).
- Safety boundary statements: "Reading the E-stop over S7comm is monitoring. The hardwired chain to the SSR/contactor supply remains the thing that removes power" — [S7_DB_CONTRACT.md:95-99](../../aquaflow/docs/S7_DB_CONTRACT.md); "AquaFlow's software emergency stop ... is not a safety-rated E-stop" — [SIEMENS-RUNTIME-ARCHITECTURE.md:41](../../aquaflow/docs/SIEMENS-RUNTIME-ARCHITECTURE.md).
- Analog hardware notes: the 1215C's 2 onboard AI are 0–10 V (no wire-break detection); SM 1231 AI 8×13-bit recommended for 4–20 mA; the 2 onboard AO are 0–20 mA and a 0–10 V VFD reference needs the drive's current input or a 500 Ω resistor — [S7_DB_CONTRACT.md:47-57](../../aquaflow/docs/S7_DB_CONTRACT.md).
- Wind: the only wind logic is a simulation/advisory service (≥ 12 m/s "High wind — reduce jet heights or pause tall jets", ≥ 8 m/s or drift > half the jet height → caution); wind is not in `SafetyInputs` or `BINDABLE_INPUTS`. A 3-stage wind control with anemometer appears only as a catalogue product (OASE) — [weather.py:84-119](../../aquaflow/backend/services/environment/weather.py), [fixtureReferenceProducts.js:680-683](../../aquaflow/frontend/src/data/fixtureReferenceProducts.js).
- Dev bypass: `SAFETY_BYPASS` exists for development and is surfaced in status; the commissioned flag is an environment variable, not a recorded artefact — [SECURITY.md:63-66](../../aquaflow/docs/SECURITY.md).

### Inferences
- Everything with a hard reaction time must live in the controller, not the PC: the PC sees sensors at 0.5 s scan (STALE at 1.5 s, heartbeat-dead at 2.5 s), its kernel watchdog trips at 2 s, and Windows asyncio timing is ±15 ms. The software already assumes this split for Siemens (PLC local permit, 1 s command watchdog, pump-needs-open-outlet, valve min on/off).
- To satisfy today's software a first-party controller should publish at least: a heartbeat counter, E-stop-chain monitor, level, thermal, drive(VFD)-healthy and pressure booleans, optional per-pump running/fault and per-valve open feedback, and raw analog words for level/pressure/flow/VFD speed feedback (0..27648 or 0..65535 with configurable span).
- Wind reduction, dry-run trip on analog flow/level thresholds, and over-pressure thresholds are not implemented in software as closed loops; if the product needs them they must be implemented in the controller (or added to the kernel), and the software would need new bindable inputs (e.g. wind speed, wind stage).
- 4–20 mA inputs with wire-break detection are what the software's quality model expects; 0–10 V inputs lose that diagnostic.

### Gaps
- No field-point configuration file for a real site exists in `backend/data/` (only the documented example), so real sensor counts per site are unknown.
- The frontend safety UI and arm/disarm flow were not read.
- No measured end-to-end E-stop latency exists.

---

## 5. Fixture and channel data model

### Takeaway
A fixture is classified into one of six evaluation kinds (water, light, pump, valve, effect, equipment) and is driven by typed clips (level 0..100 %, optional colour, optional pan/tilt). Hardware addressing is per path: DMX universe/start-channel/footprint, Modbus host/unit/register, Siemens bank index + %Q/%I address, or I-CAN group/channel. Value ranges on the wire are 0..255 (DMX), 0..10000 (Modbus bus path), 0..27648 (Siemens analog), single bits (valves, relays). Moving-nozzle angles are evaluated and previewed but no output path sends them to hardware.

### Cited Findings
- Clip types used by the canonical evaluator: level tracks `device_intensity`, `device_enable`, `solenoid_open`, `motion_intensity`, `pump_speed`, `pump_pressure`, `solenoid_duration`; light tracks `lighting_master`, `lighting_red`, `lighting_green`, `lighting_blue`, `lighting_white`; motion position tracks `motion_pan`, `motion_tilt`, `motion_angle`, `motion_roll` (frontend also `fan_angle`) — [show_frame.py:43-47](../../aquaflow/backend/engine/show_frame.py), [evaluateShowFrame.js:79-80](../../aquaflow/frontend/src/show/evaluateShowFrame.js), [devices.py:1007-1009](../../aquaflow/backend/engine/siemens/devices.py).
- Kinds: `{"water","light","pump","valve","effect","equipment"}`; effect = flame, fire, fog, smoke, haze, laser, co2, spark; light = light, rgb, rgbw, led, moving_head, spot, underwater — [show_frame.py:47-56, 237-270](../../aquaflow/backend/engine/show_frame.py).
- Evaluation rules: active window `start ≤ t < end`; level = `clamp01(value/100 × fade)`; fade curves linear, ease-in, ease-out, ease-in-out, step; overlaps highest-takes-precedence; keyed clips `[t0,v0,t1,v1,…]` linear or step; lights: RGB channel clips or master clip colour, output = colour × level, bytes = round(output × 255), optional white channel; valve open = level > 0; pump speed = level — [show_frame.py:9-22, 441-533](../../aquaflow/backend/engine/show_frame.py).
- Motion: pan/tilt are positions in degrees; limits are ± half the published range, at most ±90°, ±45° when unknown; roll is unclamped; legacy keyed motion 0..100 maps to −45°..+45° — [show_frame.py:71-83, 459-470](../../aquaflow/backend/engine/show_frame.py).
- Motion is not output anywhere: the DMX player filters motion clips and CS lists "No pan / tilt ... 16-bit channels"; the Siemens translation only uses `motion_intensity` as a level; PB aliases `motion_1d/2d/3d_jets` to type "pump" — [usb_lights.py:38, 239-245](../../aquaflow/backend/engine/usb_lights.py), [CS:206](../../CURRENT_STATUS.md), [PB:679-709](../../aquaflow/backend/engine/protocol_bus.py).
- DMX patch record: universe, startChannel, channelCount (footprint), endChannel; constants 512 channels/universe, channel 1..512, universe 0..32767; exact-address conflicts detected on "universe|startChannel" — [dmxPatch.js:26-33, 57-128](../../aquaflow/frontend/src/runtime/dmxPatch.js).
- Backend allocator footprints by profile: 1 ch (switch/dimmer), 3 (rgb), 4 (dimmer_rgb, rgbw_4ch, rgba_4ch), 5 (rgbw_5ch…), 6, 7, 8, moving head 11/14/16/24, laser 1/2/8, fog 1–2, pixel bars 24/36/48; fallback by type token (moving 14, pixel 24, rgbw/rgba 5, rgb/light 4, laser 2, fog 1, dimmer 1); first-fit packing around pinned addresses, 1-indexed universes up to 32768 — [dmx_assigner.py:34-88, 196-245](../../aquaflow/backend/services/hardware/dmx_assigner.py).
- Studio DMX layouts offered: `D`, `R G B`, `D R G B`, `R G B D`, `R G B W`, `D R G B W`, `R G B W D`; water `V` (0..255) and `S` (on/off); defaults: valve → S, pump/nozzle → V; auto-addressing packs lights across the connected universes then the next free ones up to 32 — [usbDmx.js:11-35, 81-116, 150-171](../../aquaflow/frontend/src/hardware/usbDmx.js).
- Device registry protocols: dmx, artnet, sacn, modbus, relay, canbus; Modbus address = host + unit + holding register, data types uint16/float32/coil/bit; emergency states off/close/hold; duplicate (host, unit, register) is a conflict — [device_registry.py:35-47, 53-82, 226-238](../../aquaflow/backend/services/hardware/device_registry.py).
- Siemens roles per device: pump_speed (AQ Int 0..27648), pump_run (DQ), pump_running (DI), pump_fault (DI), valve_open (DQ), valve_feedback (DI), light_rgb (3 output bytes) — [devices.py:43-57](../../aquaflow/backend/engine/siemens/devices.py).
- Catalogue size: "all 893 catalogue items" in the AutoCAD plugin, 24 kinds with "Moving nozzles 1D / 2D / 3D" separate; an earlier entry counts a merged fixture library of 596 — [CS:5, 3454](../../CURRENT_STATUS.md).
- Catalogue examples with control data (values marked "est." in the source are estimates):
  - Moving nozzles: OASE Swivel S 1D 4 DMX ch, 90°, 72°/s, 24 V; OASE Swivel L 1D 4 ch "position/fine/speed/function", 180°, 24 V 26.4 W; OASE MDD 2D 8 ch incl. speed; OASE MDD XL 3D 12 ch, Z axis endless at 1–2 rev/s; Huaxin 1D DN50 ±60°, 200 W at DC 60–90 V, 85 N·m; Huaxin 2D 600 W DC 60–90 V steppers 1.8° with 1:10 reduction; Longxin 2D/3D steppers 300–650 W with AC 60–80 V drivers; Himalaya CNC swing 2D/3D "Pulse/DMX", 5800 pulses/rev, 0.5°; ICONVINA 2D 24 V DC 310 W "DMX512/Modbus"; Fontana RBX 180°/s, 0.036° resolution, DMX/RDM — [fixtureReferenceProducts.js:398-456, 793-848](../../aquaflow/frontend/src/data/fixtureReferenceProducts.js).
  - Valves and switches: OASE SplashCore 1 DMX ch, 24 V 4.2 W, up to 10 switches/s, RDM; OASE VarioSwitch 24 V 8 W ≈ 0.1 s; Safe-Rain underwater solenoid 24 V DC 20 W, 50 ms, NC; Airkert SLDF-25 24 V DC 33 W, 0.2 s; Pudisc DZF 24 V 20 W ≤ 0.1 s; Bürkert 6213 open 200–300 ms / close 400–700 ms; OASE underwater switch 4 outputs, 16 A total / 4 A each, ≤ 50 ms, 20 switches/s, 4 DMX ch; digital water curtain 32 valves per metre, 5 ms valve response — [fixtureReferenceProducts.js:392-395, 626-679, 773-791](../../aquaflow/frontend/src/data/fixtureReferenceProducts.js).
  - Pumps: OASE Varionaut DMX pumps 1 ch "DMX512 (speed)", 730 W reaches 10 m in 1.1 s — [fixtureReferenceProducts.js:600-623](../../aquaflow/frontend/src/data/fixtureReferenceProducts.js).
  - Jumping/laminar jets: cutter 0.10 s, 10 cuts/s, 20 W (cutter 11 + RGBW 9), 6 DMX ch (est.); air shooters up to 20 shots/s, 220 V 25 W valve, up to 1.0 MPa, "Relay/DMX"; fog systems 1–2 ch "DMX/Relay"; show lasers 16 DMX ch "ILDA/DMX (interlocked)"; pyro "DMX512 (interlocked)" 2 ch — [fixtureReferenceProducts.js:504-532, 745-771](../../aquaflow/frontend/src/data/fixtureReferenceProducts.js), [pyroLibrary.js:204](../../aquaflow/frontend/src/data/pyroLibrary.js).
  - Reference show controller in the catalogue: OASE WECS II 2048 — 4 DMX universes out (512/1024/2048 ch), 1 input universe, Art-Net, Modbus, "SD stand-alone", 8 DI/8 DO, 24 V 15 W — [fixtureReferenceProducts.js:672-675](../../aquaflow/frontend/src/data/fixtureReferenceProducts.js).
- Generic component defaults (visualisation, not certification): solenoid response default 0.3 s, motorised valve 6 s, pump ramp time constant 1.5 s — [FOUNTAIN-COMPONENTS.md:31-37](../../aquaflow/docs/FOUNTAIN-COMPONENTS.md).
- Sample persisted DMX map: one entry `n-0` universe 1 channel 1 — [dmx_map.json](../../aquaflow/backend/data/dmx_map.json).

### Inferences
- Channel budget per kind as the software models it today: on/off valve or relay = 1 bit (or 1 DMX slot with S); proportional valve or DMX pump = 1 slot (V, 8-bit); VFD pump = 1 analog word (0..27648) + 1 enable bit + optional running/fault inputs; RGB light = 3 slots (or 3 PLC bytes), RGBW 4, with dimmer +1; 1D/2D/3D moving nozzle = 2–12 slots in vendor DMX personalities, not yet generated by the software; fog 1–2; laser up to 16 (refused on the DMX player).
- 8-bit resolution is all the software emits for DMX water and lights; there is no 16-bit coarse/fine support, so swing drives that expect position coarse/fine channels need new software (a channel-profile system) regardless of the controller.
- Because universes are 0-indexed in Art-Net and PB but 1-indexed in the registry, allocator, Studio dialog and sACN, a controller UI should show both conventions or adopt "port 1 = Art-Net 0 = sACN 1".
- Chinese swing drives are stepper-based with separate high-voltage drivers and often accept step/direction pulses; a controller wanting to drive them directly (not via their DMX decoder) would need pulse-train outputs — the codebase gives no requirement for this beyond the catalogue note "Pulse/DMX".

### Gaps
- The full fixture library (`fixtureLibrary.js`, 1,717 lines, and `fixture_library_expanded.json`) was sampled, not read in full; counts per category were not tallied.
- No vendor DMX personality tables (which slot is pan, tilt, speed) exist in the repo; footprints for Chinese drives are marked estimated.
- Colour modes beyond RGB/RGBW (RGBA, amber/UV) exist as allocator profiles but have no output implementation.

---

## 6. Show playback: representation, clocks, frame rates, audio, export

### Takeaway
A show is a list of timed clips on fixtures (seconds, values 0..100, fades/curves, optional keys), resolved in the frontend from higher-level "recipes"/patterns and evaluated by one canonical function mirrored in JavaScript and Python. Clocks are path-specific: frontend (browser) clock for preview and for the DMX player's playhead; backend `time.monotonic()` for the legacy engine, I-CAN patterns and v2 Siemens streaming; the PLC's own 10 ms clock in Siemens v3. Music is played by the PC (browser audio), never by the controller. No export to a stand-alone player format exists; the closest building block is `bank_schedule()`, which already turns a show into timestamped full-state banks.

### Cited Findings
- Canonical frame contract `aquaflow-show-frame` v1.0.0; the Python module is a line-for-line mirror of the JS one with golden parity tests; "This duplication is deliberate: the PLC streamer must not depend on the browser" — [show_frame.py:1-35](../../aquaflow/backend/engine/show_frame.py), [ARCHITECTURE.md:88](../../aquaflow/docs/ARCHITECTURE.md).
- Compiled Siemens show clip: `{fixtureId, type, startTime, duration, value, fadeIn, fadeOut[, color, id]}`; compiled show = `{revision, signature, clips, duration}` — [site.py:451-473](../../aquaflow/backend/engine/siemens/site.py).
- Legacy engine show: tracks with `deviceId`, `type`, clips `{start, end, intensity 0..100, fadeIn, fadeOut, curveType, color, keys}`; defaults bpm 128, duration 240 s, `sampleRate` 48000 stored as metadata — [show_engine.py:45-52, 439-497](../../aquaflow/backend/engine/show_engine.py).
- Clock ownership table: Studio `timeRef` (requestAnimationFrame) and `icanPreviewStore` are simulation time and never drive hardware; `siemens_runtime._play` is "Sole authority for hardware output" on its path; the UI follows the PLC with an ≈ 400 ms status poll — [AF-NEXT-005-timing.md:46-63](../../docs/design/AF-NEXT-005-timing.md).
- Known limitation: "Studio clips still do not reach `showStore.timelineTracks` or the backend `show_engine`"; they are separate legacy paths — [AF-NEXT-005-timing.md:67](../../docs/design/AF-NEXT-005-timing.md).
- Output rates: legacy engine 100 Hz tick; Siemens v2 one bank per ~100–150 ms; Siemens v3 bank edges at 1 ms resolution applied on a 10 ms PLC cycle, fades stepped every 50 ms; DMX player 40 Hz; I-CAN refresh 10 Hz, minimum state 100 ms — [show_engine.py:33](../../aquaflow/backend/engine/show_engine.py), [runtime.py:29-36](../../aquaflow/backend/engine/siemens/runtime.py), [usb_lights.py:29](../../aquaflow/backend/engine/usb_lights.py), [ican/connection.py:92](../../aquaflow/backend/engine/ican/connection.py).
- DMX player clock: Show Studio "owns the clock (it plays the music) and reports its playhead a few times a second; this player runs on between reports" — the frontend posts `/usb-dmx/sync` every 250 ms — [usb_lights.py:8-10, 262-274](../../aquaflow/backend/engine/usb_lights.py), [UsbLightsButton.jsx:13, 119-134](../../aquaflow/frontend/src/components/programmer/studio/UsbLightsButton.jsx).
- Audio/site sync model (frontend, pure): per-output latency chains; defaults audio player 50 ms + DSP 5 ms + amp 0 + acoustic travel at c = 331.3 + 0.606·T; control path streamed = ½ × 150 ms frame + 10 ms network + ½ × 100 ms PLC cycle + 10 ms output card; buffered = ½ × 10 ms + 10 ms card; valve 100 ms (or calibrated per nozzle type), VFD 100 ms, swing motor 50 ms; lights: DMX frame 25 ms + fixture 20 ms (+ ½ × 25 ms Art-Net frame when from the PC); clips sent to the PLC are shifted by (chain − audio chain) and a recommended audio start offset is computed — [siteSync.js:1-83, 147-200](../../aquaflow/frontend/src/hardware/siteSync.js).
- Music for "Play on PLC": optional `playFromPc` starts the browser's audio `audioStartMs` after the PLC show starts; otherwise the operator is told to "Start the music N ms after the PLC show starts" — [StudioPlcPanel.jsx:69, 113-114, 150](../../aquaflow/frontend/src/components/programmer/studio/StudioPlcPanel.jsx).
- I-CAN shows: the browser plays the WAV locally while the backend runs the server-timed pattern; "AquaFlow starts the server-timed pattern and local audio together" — [SITE-ICAN-DESIGN-TEST-GUIDE.md:300-309](../../docs/guides/SITE-ICAN-DESIGN-TEST-GUIDE.md).
- Scheduler: `SchedulerEngine` (time slots, weekdays, calendar days, sunrise/sunset) starts/stops shows on the PC through callbacks; scheduled shows do not use the Studio DMX output — [scheduler_engine.py:31-335](../../aquaflow/backend/scheduler/scheduler_engine.py), [CS:206](../../CURRENT_STATUS.md).
- Existing exports: `.luxshow` bundle = ZIP of `manifest.json`, `show.json`, `devices.json`, `safety_rules.json`, `deploy.json` ("The runtime loads ONLY compiled .luxshow bundles"); a second exporter writes `canonical.luxshow.json`, `runtime-session.json`, `compile-report.json`, `deployment-bundle.json` with default `runtime_target = "industrial_pc"`; JSON schemas in `lux-schema/` (show-package, deployment-bundle, runtime-command, telemetry-frame, safety-rule …) — [luxshow_compiler.py:1-73](../../aquaflow/backend/services/show/luxshow_compiler.py), [runtime_exporter.py:20-58](../../aquaflow/backend/services/show/runtime_exporter.py), [lux-schema/](../../aquaflow/lux-schema).
- Projects are `.aquapkg` files (design, show, embedded song; 54–90 MB examples); the Siemens TIA package export contains PLC sources and I/O schedule, not the show — [ARCHITECTURE.md:113-114](../../aquaflow/docs/ARCHITECTURE.md), [SIEMENS-RUNTIME-COMMISSIONING.md:27-39](../../aquaflow/docs/SIEMENS-RUNTIME-COMMISSIONING.md).
- `bank_schedule(site, show)` yields `(at_ms, 208-byte bank, values)` ascending, one per change, ending with an all-OFF bank at the show duration — [runtime.py:39-70](../../aquaflow/backend/engine/siemens/runtime.py).

### Inferences
- There is no stand-alone player path today: every live path needs the PC process (and for the DMX player, the Studio window) to stay up. A search for "standalone / sd card / player / bake" found only video baking and the `.luxshow` JSON bundles, which are consumed by the PC runtime, not by hardware.
- To play without the PC a controller needs: (1) a compiled, time-indexed output stream — either the resolved clips plus the canonical evaluator re-implemented in firmware (must match the golden tests) or, more simply, pre-rendered banks/frames like `bank_schedule` output extended to DMX universes at 40 Hz; (2) local audio playback with a sample-accurate relation to the show clock, plus the per-site `audioStartMs` and per-output advance already computed by `siteSync.js`; (3) a real-time clock and the scheduler model (time slots, weekdays, calendar exceptions, sun times); (4) local start/stop inputs and the same OFF → Verify → Arm → Start semantics.
- Storage sizing: a full-state control bank is 208 bytes for the Siemens capacities; at one bank per 10 ms worst case that is ~75 MB/hour uncompressed, but `bank_schedule` emits only on change (fades every 50 ms). Eight DMX universes at 40 Hz raw are 8 × 512 × 40 ≈ 164 kB/s ≈ 590 MB/hour before delta coding. (Arithmetic on the repo's rates; not a repo figure.)
- The PC-side latency model shows why the clock belongs in the controller: the streamed path budgets ~135 ms average control latency against ~15 ms buffered.

### Gaps
- The frontend resolver (`showModel.js` recipes → clips, `compileStudio`) and the `.luxshow` runtime session format were not read in full; whether `.luxshow` content is rich enough to be a player input was not determined.
- No evidence of measured audio-to-water sync on site; the sync model's defaults are estimates in the code.
- How loops, sections and multi-show playlists should behave on hardware is not defined (the Siemens runtime plays once from 0).

---

## 7. Scale: typical and largest projects

### Takeaway
Design projects in the status log range from a ~100-outlet relay fountain (the installed site) to concept shows with 1,800–2,800 fixtures, of which more than 1,100 are DMX lights. The application's hard limit is 50,000 resolved clips per show; the Siemens compile limit is 20,000 clips and 30 minutes; the Siemens contract tops out at 16 pumps / 512 valves / 32 lights; the Studio DMX output at 16 universes.

### Cited Findings
- Clip limit: "Show exceeds 50,000 resolved clips. Reduce cycles or split the show." — [showModel.js:252-320](../../aquaflow/frontend/src/show/showModel.js); shows near the limit: 49,984 clips, 48,606 clips — [CS:462, 526](../../CURRENT_STATUS.md).
- Siemens compile limit 1..20000 clips; site conversion for I-CAN ≤ 500 states — [site.py:443](../../aquaflow/backend/engine/siemens/site.py), [SITE-ICAN-DESIGN-TEST-GUIDE.md:114-116](../../docs/guides/SITE-ICAN-DESIGN-TEST-GUIDE.md).
- Largest designs: "2,806 fixtures" (Odaa Elder Infinity concept, 240 s, 28,348 resolved clips; includes 190 + 28 1D nozzles, 14 VarioDrop nozzles, nine 50 m compressor sprays); "1,846 fixtures, 1,140 DMX lights and 706 nozzles", 461 patterns, 49,984 clips; "Total 1,816 fixtures, including 1,125 DMX lights", every array with individually addressable nozzles and paired lights; 2,428 fixtures / 31,772 clips / 62.7 MB; Bellagio-style rebuild 1,446 fixtures — [CS:526, 607, 623-646, 697, 720](../../CURRENT_STATUS.md).
- Mid-size: Crossed Spires roundabout show 400 fixtures, 590 recipes, 43,304 cues (90 jets with valves and paired lights, laser boxes, 6 air shooters, smoke; ring pump 5.5 kW VFD); 256 fixtures with 9 VFD pumps of ≤ 15 kW each; a 72 × 36 m lake with 266 fixtures — [CS:21, 46, 62, 163, 863, 961](../../CURRENT_STATUS.md).
- Real/near-real sites: Lebu fountain "134/134 jets, 3/3 baskets, 134/134 solenoids, 4/4 pumps, 146/146 lights"; a Lebu DMX test with 128 lights; the installed I-CAN site with 64 valves and 7 pumps (benchmark entry) and 100 design outlets — [CS:1048, 301, 1244](../../CURRENT_STATUS.md), [SITE-ICAN-DESIGN-TEST-GUIDE.md:186-190](../../docs/guides/SITE-ICAN-DESIGN-TEST-GUIDE.md).
- Show lengths and motion speeds: songs of 240 s and 328.144 s; fastest 1D swing in shows 55–75°/s against drives rated 88°/s; patterns ≤ 8 s — [CS:46, 462, 519, 589, 598](../../CURRENT_STATUS.md).
- Path capacities: Siemens 16/512/32 — [contract.py:29-31](../../aquaflow/backend/engine/siemens/contract.py); Studio DMX output 16 outputs, universes 1..32 — [usb_lights.py:34-36](../../aquaflow/backend/engine/usb_lights.py); I-CAN 40 channels per group, group id up to 2³²−1 — [ican/protocol.py:90-91](../../aquaflow/backend/engine/ican/protocol.py).

### Inferences
- DMX sizing for the big concepts: 1,140 lights × 3–5 slots = 3,420–5,700 slots = 7–12 universes for lights alone; adding 706 nozzles on DMX valves (1 slot each) is ~1.4 more universes; moving nozzles at 4–12 slots each add roughly 1–5 universes for a few hundred drives. This exceeds an 8-port box and approaches the software's own 16-universe limit.
- Water sizing: real sites so far are in the range 64–140 switched valves, 4–9 VFD pumps; concept designs reach 700+ individually switched nozzles, which exceeds the Siemens contract's 512 valves and would need either several controllers or a larger native capacity plus distributed I/O.
- The large fixture counts come from concept/presentation designs ("explicitly not commissioned or construction-ready", CS:646); they size the software, not proven hardware demand. A first product can reasonably target the real-site class (≈ 150 valves, ≤ 16 pumps, 150–300 lights) with expansion, and treat 1,000+ lights as a networked multi-node case.

### Gaps
- No bill of quantities for a real installed site other than the I-CAN site exists in the repo; pump kW, valve currents and cable distances per site are not recorded.
- Counts of moving nozzles, lasers and air shooters per real project are not broken out.

---

## 8. Existing hardware documents, purchased BOM, commissioning and security assumptions

### Takeaway
The repository's hardware strategy so far is third-party: a purchased Siemens S7-1215C rack beside the existing I-CAN cabinet, TIA Portal as the mandatory engineering tool (a zero-TIA approach was investigated and judged not viable), and DMX via nodes or USB cables. The only material about an own controller is a new, untracked design pack `aquaflow/hardware/afc-1/` created on 2026-12-15 by another tool; it was incomplete when read.

### Cited Findings
- Purchased BOM: SIMATIC S7-1200 CPU 1215C DC/DC/DC (6ES7215-1AG40-0XB0: 14 DI, 10 DO, 2 AI 0–10 V, 2 AO 0–20 mA, dual PROFINET, S7comm TCP 102, rack 0 / slot 1), SM 1222 DQ16 24 VDC transistor (6ES7222-1BH32-0XB0), PM 1207 24 VDC 2.5 A; SM 1231 AI 8×13-bit recommended; PLC to sit on 192.168.5.x beside the I-CAN gateway 192.168.5.2:200 — [af-io.md:8-17](../../.claude/commands/af-io.md).
- Network plan: PLC e.g. 192.168.5.10, control PC 192.168.5.200, gateway 192.168.5.2; the CPU's two PROFINET ports act as a switch — [S7_DB_CONTRACT.md:25-27](../../aquaflow/docs/S7_DB_CONTRACT.md).
- AF-IO series (Modbus client, field points, FieldIOManager, kernel wiring, S7 driver, PLC matrix, telemetry, VFD write-back) complete 2026-09-03 against the bench harness; "hardware sign-off still requires the physical 1215C rack"; the plan file now lives at `docs/archive/plans/AF-IO-PLAN.md` although the slash-command text says repo root — [AF-IO-PLAN.md:65-67](../../docs/archive/plans/AF-IO-PLAN.md), [af-io.md:27](../../.claude/commands/af-io.md).
- Zero-TIA decision (2026-09-22): "NOT CURRENTLY VIABLE" for classic S7-1200 G1 — proprietary executable block format, system-data encoding and S7CommPlus PG download; header note says TIA Portal is now the approved engineering tool and AquaFlow operates the commissioned PLC after TIA closes — [SIEMENS-ZERO-TIA-ARCHITECTURE-DECISION.md:3, 278-293](../../aquaflow/docs/SIEMENS-ZERO-TIA-ARCHITECTURE-DECISION.md).
- Product boundary for Siemens: TIA does hardware/network configuration, compile, download and commissioning; AquaFlow does discovery, verification, commands, feedback, show timing; TIA Openness bridge exists but needs a TIA installation and licence — [SIEMENS-RUNTIME-ARCHITECTURE.md:3-19](../../aquaflow/docs/SIEMENS-RUNTIME-ARCHITECTURE.md), [ARCHITECTURE.md:128](../../aquaflow/docs/ARCHITECTURE.md).
- Controller catalogue (18 entries) and research base: "fountain industry practice is PLC control (Siemens S7 / Allen-Bradley Logix / Beckhoff CX) for pumps+valves, DMX/Art-Net for lighting and show sync (OASE WECS III, Safe-Rain, Symphony), Modbus TCP remote I/O and VFDs, plus Chinese music-fountain controllers (I-CAN class) on CAN behind Ethernet gateways"; VFD entry "ZONCEN / FRECON" — [controller_catalog.py:24-28, 418-437](../../aquaflow/backend/engine/discovery/controller_catalog.py).
- Research paper recommendation: AquaFlow as design/generation layer, vendor tools as compiler/downloader; first a read-only "Fountain Discovery & Retrofit Wizard"; a vendor-neutral control model (pumps, VFDs, valves, proportional jets, sensors, RGB/RGBW fixtures, interlocks) is listed as future work AF-PLC-GEN-001 — [FOUNTAIN-PLC-DISCOVERY-AND-PROGRAMMING-RESEARCH.md:208-231, 375-378](../../docs/research/FOUNTAIN-PLC-DISCOVERY-AND-PROGRAMMING-RESEARCH.md).
- Master roadmap: Stage 1 goal "Run a complete fountain show on a real Luxurycon fountain installation"; the dependency chain Nozzle → Valve → Pump → Panel → PLC; no own-hardware item found by keyword search — [MASTER_ROADMAP_ChatGPT_v1.0.txt:20-26](../../aquaflow/docs/MASTER_ROADMAP_ChatGPT_v1.0.txt).
- The safety kernel's own header anticipates a different runtime: "In a future Rust runtime this logic moves to lux-safety" — [safety_kernel.py:5-7](../../aquaflow/backend/safety/safety_kernel.py).
- Commissioning assumptions: output path "loopback-verified, physical-pending — do not run a live public site"; on-wire checks required: levels, 15-bit universes, refresh ≤ 44 Hz and ~22.7 ms DMX frame floor, all channels zero without permit, flame latch-off after 3 s — [commissioning_checklist.md:9-49](../../aquaflow/docs/commissioning_checklist.md).
- Siemens commissioning: qualified engineer verifies cabinet; "Configure safe CPU-STOP substitute output behavior"; one channel at a time with observation; failure tests (cable removal → PLC watchdog makes outputs safe; no automatic restart) — [SIEMENS-RUNTIME-COMMISSIONING.md:5-7, 93-137](../../aquaflow/docs/SIEMENS-RUNTIME-COMMISSIONING.md).
- Security model: backend binds to loopback by default; ~400 HTTP endpoints and one WebSocket; "There are no user accounts or roles"; optional shared API token; no TLS; license HMAC with a shipped symmetric secret (asymmetric Ed25519 signing noted as the fix) — [SECURITY.md:7-66](../../aquaflow/docs/SECURITY.md).
- No device-side security exists on the wire protocols used: S7 PUT/GET must be enabled, Modbus TCP, Art-Net, sACN and I-CAN UDP are unauthenticated (stated per protocol in the docs above) — [S7_DB_CONTRACT.md:17-19](../../aquaflow/docs/S7_DB_CONTRACT.md).
- Architecture weakness relevant to a controller: three separate S7 connections to one CPU (PLC panel, field I/O/VFD, Siemens runtime) — [ARCHITECTURE.md:174-176](../../aquaflow/docs/ARCHITECTURE.md).

**New folder `aquaflow/hardware/afc-1/` (untracked, created 2026-12-15 by another tool; read-only inspection)**
- Files present when read: `README.md`, `00-product-requirements.md`, `01-research-and-decisions.md`, `02-system-architecture.md`, `03-electrical-design.md`, `04-connectors-and-wiring.md`, `05-firmware-and-integration.md`, `contracts/afc-native-protocol-v1.md`. The README links to further files that did not exist yet (`06`–`10` documents, `bom/`, other `contracts/` CSVs, `research/`, `diagrams/`, `mechanical/`, `tools/`) — [README.md:34-59](../../aquaflow/hardware/afc-1/README.md).
- It defines "AFC-1", a 24 VDC DIN-rail controller, status "prototype design — not released for production or field connection": 8 isolated DMX512/RDM ports, 64 Art-Net/sACN universes, 100 Hz command banks, PTP, 8 high-side 24 V outputs (0.5 A), 2 isolated analog outputs, 8 DI, 4 AI, 2 extra RS-485, 1 CAN FD, signed show package on microSD with RTC scheduler, isolated stereo audio out 48 kHz/24-bit, 2 switched 10/100 Ethernet ports — [README.md:13-32](../../aquaflow/hardware/afc-1/README.md).
- Its rated targets: 50,000 compiled clips, 6 h/show, 64 pumps, 1,024 valves, 2,048 patched fixtures; native stream loss → water safe at 250 ms, lights dark at 1 s; "Siemens v3 timing semantics, I-CAN UDP gateway codec, existing Art-Net/sACN patch" preserved; flame, fireworks, lasers and high-pressure fog refused in v1 — [00-product-requirements.md:28-77](../../aquaflow/hardware/afc-1/00-product-requirements.md).
- Chosen parts named: STM32H573 (640 KB SRAM), KSZ8463 switch, ADM2565E isolated RS-485, ISO1212, TPS4H160, AD4111, AD5758, PCM5102A, RV-3028, ATECC608B; expansion module AFC-X8 (16 DI + 16 DO on CAN FD) planned — [02-system-architecture.md:16-25](../../aquaflow/hardware/afc-1/02-system-architecture.md).
- Software work it lists as not existing yet: `backend/engine/afc/` (TLS session, AFC1 codec, ring refill), `backend/services/afc/` (AFCB package compiler, signing), simulator, API routes, frontend site setup/pairing/patch/update UI, `lux-schema` additions; native protocol on TLS 1.3 TCP/8443 with a 64-byte header and CBOR payloads, UDP/47003 read-only discovery — [05-firmware-and-integration.md:87-135](../../aquaflow/hardware/afc-1/05-firmware-and-integration.md).
- Points in that pack that can be checked against the code: it says "Existing Art-Net output is paced at 40–44 Hz" — true for `net_dmx.py` (40 Hz) and `protocols/artnet_driver.py` (44 Hz) but not for the inline driver on the legacy bus, which sends per command (section 1); it says "Existing `.luxshow` checksums are truncated to 16 hexadecimal characters and packages are not yet signed" — not verified by me (only the first 170 lines of `luxshow_compiler.py` were read) — [01-research-and-decisions.md:8-28](../../aquaflow/hardware/afc-1/01-research-and-decisions.md).

### Inferences
- The owner's installed base and near-term purchases imply the first-party controller's reference cabinet: 24 V DC control, 192.168.5.x flat network shared by PC, PLC and gateway, ZONCEN/FRECON-class VFDs with analog (0–10 V / 0/4–20 mA) or Modbus references, SSR/relay banks of 8 for solenoids, DMX lights behind nodes.
- The AFC-1 pack's base I/O (8 DO, 2 AO, 8 DI, 4 AI) is far below the valve counts of even the real sites in section 7 (64–134 switched valves); it depends on expansion (AFC-X8 at 16 DO each → 4–9 modules for those sites) or on DMX/Modbus-addressed valve drivers. This is an observation for the hardware report, not a finding of the pack.
- Security on a first-party controller would be a net-new capability; the PC software currently has no accounts, roles, TLS client stack for devices, or key management beyond a license HMAC.

### Gaps
- `03-electrical-design.md` and `04-connectors-and-wiring.md` in the AFC-1 pack were not read; the pack was still being written, so its content may have changed after this study.
- `docs/guides/HARDWARE_COMMISSIONING_CHECKLIST.md`, `SIEMENS-SITE-COMMISSIONING.md`, `SIEMENS-1212C-READINESS-2026-10-07.md`, `SIEMENS-RUNTIME-AUDIT.md`, `docs/adr/*`, `docs/plc/*` (older DB1 SCL sources) and the full master roadmap were not read in detail.
- Prices, suppliers and delivery status of the purchased Siemens parts ("second SM 1222 on order") are not recorded beyond that phrase.

---

## 9. Conclusions for hardware designers

### Takeaway
A controller that speaks (1) the AquaFlow Siemens DB contract v3 over an S7comm subset for water and (2) Art-Net and sACN as a standards-compliant DMX node for lights and DMX water is driven by today's software with no code change; adding a Modbus TCP server (FC02–FC06) for sensors/VFD references and, optionally, an I-CAN-compatible UDP listener covers every remaining existing path. Stand-alone playback, moving-nozzle control, discovery, firmware update, show upload, device security and rich diagnostics all require new software.

### Cited Findings
(These restate, with sources, the facts the conclusions rest on.)
- Zero-change water path = S7comm DB contract: verify/arm/start, 208-byte banks, 32-slot ring, 1 s watchdog, 16/512/32 capacities — [contract.py:14-75](../../aquaflow/backend/engine/siemens/contract.py), [runtime.py:241-401, 659-719](../../aquaflow/backend/engine/siemens/runtime.py).
- Zero-change light path = Art-Net (unicast or broadcast, universes 0..32767) or sACN (multicast or unicast, universes 1..63999, priority 100) at 40 Hz with full 512-slot frames; stream-terminated packets on close — [net_dmx.py:27-155](../../aquaflow/backend/protocols/net_dmx.py).
- Zero-change sensor path = field points over `modbus:` (FC02/03/04 reads; FC05/06 writes for `cmd_enable`/`cmd_pump_speed`) or `s7:` (DB1 layout), heartbeat counter required — [field_io.py:16-33](../../aquaflow/backend/engine/field_io.py), [vfd_command.py:82-94](../../aquaflow/backend/engine/vfd_command.py).
- Legacy-bus Modbus expectation: one holding register per fixture, 0..10000, FC06 — [PB:728-756](../../aquaflow/backend/engine/protocol_bus.py).
- I-CAN compatibility surface: 13-byte UDP frames on port 200, 0x08 mask frames, 0x03 → 0x07 poll — [ican/protocol.py:17-56](../../aquaflow/backend/engine/ican/protocol.py).
- Software hard limits that bound useful hardware capacity: 50,000 clips per show; 16 DMX outputs in the Studio player; 30-minute Siemens shows — [showModel.js:252](../../aquaflow/frontend/src/show/showModel.js), [usb_lights.py:34-36](../../aquaflow/backend/engine/usb_lights.py), [site.py:458-460](../../aquaflow/backend/engine/siemens/site.py).

### Inferences

**(1) Minimal protocol set for "works with today's software"**
- Tier 0, no software change:
  - S7comm server subset on TCP 102 serving one non-optimized-style DB (default DB100) with the AquaFlow contract v3 (and acceptance of v2 streamed commits): COTP connect, setup communication (PDU ≥ 240), Read Var / Write Var byte access, optional SZL 0x0011/0x001C identity. Controller implements local permit from its DI, 10 ms show clock, ring, 1 s watchdog, 1 s underrun hold, valve min on/off, pump clamp and pump-needs-open-outlet, applied/physical feedback.
  - Art-Net 4 and sACN E1.31 receiver → DMX512 ports; must accept broadcast and unicast Art-Net with sequence 0 or 1..255, bursts above 44 Hz (legacy bus), sACN multicast with priority and stream-terminate; define loss-of-data behaviour itself (the PC sends blackout frames on stop but nothing on a crash other than silence; the DMX player goes dark after 3 s only while the engine is alive).
  - Modbus TCP server on 502, unit id 1: input registers / discrete inputs for sensors and status, a heartbeat counter register, holding registers 0..10000 per analog output for the legacy bus, a speed-reference register (span configurable, e.g. 0..27648) and an enable coil for the VFD path. Single-register/coil writes only. FC43/14 device identification so discovery labels it.
- Tier 1, optional compatibility: I-CAN UDP emulation (port 200) so the existing I-CAN driver, pattern editor and legacy show imports can run a first-party relay cabinet; also a DB1 "AquaFlowIO" image for the field-I/O profile.
- Not needed: MQTT, BACnet, OPC UA (not show transports in the software).

**(2) Capacities the hardware should offer**
- To match the software's existing contracts: ≥ 16 analog pump references with enable + running/fault inputs, ≥ 512 switched valve outputs (via expansion), ≥ 32 RGB lights on direct outputs (or map those 96 bytes onto a DMX port), 5 healthy-high safety-monitor inputs (E-stop, level, thermal, drive, pressure), 4 or more 4–20 mA inputs (level, pressure, flow, spare) with wire-break detection, a VFD speed-feedback input.
- To match real sites in the status log: about 64–140 on/off valves at 24 V DC (coils 4–33 W, i.e. up to ~1.4 A each; switching ≤ 50–100 ms, up to 10–20 operations/s), 4–9 VFD pumps (≤ 15 kW drives, analog or Modbus reference), 130–150 lights (1–2 universes).
- To match the large concept designs: 8–16 DMX universes and 700+ individually addressed valves — realistically several controllers or a controller plus networked nodes/expansion; the software's current DMX player stops at 16 universes.
- Timing: 10 ms output resolution for valves and pumps (the v3 contract's promise); DMX at 40 Hz; watchdog 1 s (Siemens semantics) with outputs safe on expiry; heartbeat counter visible to the PC at ≥ 2 Hz (the PC judges liveness over 2.5 s).
- Outputs must default off at boot/reset and on loss of the command stream; lights need a defined dark behaviour because the software relies on zero frames.

**(3) Software changes a first-party controller would additionally need**
- Device discovery and identity: a catalogue entry and an identify method (today: DCP, S7 SZL, Modbus FC43, ENIP, I-CAN probe, ArtPoll); pairing/ownership, since the Siemens contract has no cross-process lease.
- A native driver if capacities must exceed 16/512/32 or carry RGBW/dimmer, proportional valves, moving-nozzle angles (8/16-bit, pan/tilt/roll/speed), fog/air/fire channels or analog feedback; the frame evaluator (`show_frame.py`) already produces `motion`, `output.w` and per-kind levels to feed it.
- A DMX channel-profile system (16-bit coarse/fine, pan/tilt, fixed/function channels, RDM) — today only D/R/G/B/W/V/S/fixed 8-bit tokens exist and motion clips are dropped.
- Show upload and stand-alone playback: a compiler from resolved clips to a controller format (timestamped banks/frames), audio conversion and transfer, schedule transfer (the PC scheduler model), start/stop/loop semantics, and "follow" status so the Studio playhead mirrors the controller clock (as it already does for the PLC at ~400 ms polls).
- Firmware update, configuration backup/restore, signed packages, authentication/roles/TLS — none exist in the PC software today (no accounts, no TLS, symmetric license secret).
- Diagnostics feedback: per-channel applied vs physical feedback (model exists for Siemens), output-driver faults (open load, short), supply voltages, temperature, event log retrieval, timing statistics (late banks, underruns — fields exist in the v3 header).
- Safety model extensions if required: wind input/stages, analog thresholds, per-zone permits; consolidation of the three separate S7 connections into one session.
- Migration of the Studio DMX output so it does not require the Studio window (today 3 s without it → dark) and so scheduled shows can use it.

**(4) Open questions the codebase cannot answer**
- Electrical: real solenoid, contactor and SSR load currents, inrush, cable lengths, and whether valves are AC or DC at the owner's sites (catalogue mentions 24 V DC and "AC/DC 220/36/24 V" coils); VFD models' reference inputs (the ZONCEN 0–10 V vs 0–20 mA caveat is unresolved "for the electrician").
- The CAN side of the I-CAN system (bit rate, IDs, board types) and whether the owner wants CAN compatibility with existing relay boards or only UDP-level compatibility.
- Which moving-nozzle drives the owner actually buys, their DMX personalities or pulse/direction interfaces, homing and feedback requirements.
- Required safety integrity level, certification targets (CE/UL, EMC, IP rating), environmental range and enclosure — no document states them (the AFC-1 pack proposes targets but is not derived from site data).
- Audio: whether the controller must play the music (formats, channels, outputs), or only synchronise with an external player (timecode/trigger) — the software today only plays audio on the PC.
- Multi-controller synchronisation and redundancy needs; network architecture beyond a single flat 192.168.5.x subnet.
- Whether third-party PLC support (Siemens, I-CAN, Modbus) must remain a first-class path alongside the own controller, and the commercial target (cost, volume, licensing tie-in to the AquaFlow license).
- No physical test evidence exists for any path except I-CAN, so timing margins, EMC behaviour and real DMX node/fixture compatibility are unmeasured.

### Gaps
- This study did not run any code or tests; behaviours are read from source and documents. Line numbers refer to the working tree of 2026-12-15 and will drift.
- Files not read in full that may refine these conclusions: `backend/services/show/preflight.py` (927 lines, exact preflight rules), `backend/engine/siemens/s7_client.py` (exact S7 item encodings an emulator must accept), `backend/services/siemens/tia_package.py` (full SCL), `backend/engine/ican/reference_client.py` and `discovery.py`, `backend/plc/verify.py`, the frontend Siemens/PLC panels, and `backend/tests/` (only referenced through the docs).
