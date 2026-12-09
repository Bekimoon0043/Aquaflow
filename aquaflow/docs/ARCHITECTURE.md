# AquaFlow Studio — System Architecture

This document describes the system **as implemented** (checked against the code on
2026-12-09), not as planned. Deeper documents cover single subsystems:
[RUNTIME_ARCHITECTURE.md](RUNTIME_ARCHITECTURE.md) (playback and output authorities),
[SIEMENS-RUNTIME-ARCHITECTURE.md](SIEMENS-RUNTIME-ARCHITECTURE.md) (the S7-1200 show
runtime), [S7_DB_CONTRACT.md](S7_DB_CONTRACT.md) (field I/O data block),
[PROTOCOL_SUPPORT_MATRIX.md](PROTOCOL_SUPPORT_MATRIX.md) (what each protocol really
does) and [SECURITY.md](SECURITY.md) (network admission).

## 1. What the product is

AquaFlow Studio is a Windows desktop application for designing, programming,
previewing and operating musical fountains. It has three parts:

| Part | Technology | Size (approx.) | Role |
|------|-----------|----------------|------|
| `frontend/` | React 19, Vite 5, Zustand, three.js | 480 source files, ~124 k lines | Designer, show programmer, 3D preview, operator panels |
| `backend/` | Python 3.12, FastAPI, uvicorn (single process) | ~64 k lines + ~20 k lines of tests | Show engine, hardware I/O, safety kernel, engineering calculations, file storage |
| `desktop/` | Electron 33, electron-builder | small | Starts the bundled backend ("engine"), serves the built UI over loopback, licensing, updates |

Supporting folders: `lux-schema/` (JSON schemas for show and runtime documents),
`blender/` (offline render tooling), `tools/` (TIA Openness bridge, capture tools),
`samples/`, `docs/`.

## 2. Process and deployment view

```
┌──────────────── Windows PC ─────────────────────────────────────────────┐
│ Electron main process (desktop/main.js)                                 │
│   ├─ launcher.js ── spawns ──► aquaflow-engine.exe (PyInstaller bundle  │
│   │                            of backend/, entry engine_entry.py)       │
│   │                            bound to 127.0.0.1:<free port>            │
│   └─ ui-server.js  serves frontend/dist on http://127.0.0.1:<port>       │
│ Electron renderer (React UI) ──HTTP /api + WS /ws──► engine              │
└──────────────────────────────────────────────────────────────────────────┘
        engine ──► Art-Net / sACN (UDP)          lights (DMX via node)
               ──► Modbus TCP :502               pump/valve controllers
               ──► S7comm  TCP :102              Siemens S7-1200 (field I/O DB,
                                                  show-runtime DB contract)
               ──► I-CAN UDP 2002 → gateway :200  legacy fountain controller
               ──► OPC UA / EtherNet-IP           PLC tag clients
               ◄── PROFINET DCP, S7 SZL, FC43,    discovery (read-only identify)
                   ENIP ListIdentity, I-CAN probe
```

In development, `start-backend.cmd` runs `python main.py` (loopback, no reload) and
`start-frontend.cmd` runs the Vite dev server on port 3000.

## 3. Backend layering

```
main.py                 app wiring: lifespan (start/stop order), CORS + RequestGuard,
                        60 routers, the /ws operator socket, /api/health
app_state.py            the shared singletons: ShowEngine, ProtocolBus, DeviceManager,
                        FieldIOManager, VFDCommander; show load/apply helpers
api/routes/<domain>.py  HTTP adapters only (≈59 modules, ≈400 endpoints)
engine/                 real-time core: show engine, frame, protocol bus, runtime
                        authority/transport, field I/O, VFD writes, Modbus client
  ican/ siemens/        protocol-specific runtime (I-CAN gateway; S7comm + S7-1200
                        show-runtime contract and streamer)
  discovery/            read-only discovery (PROFINET DCP, S7/ENIP identify, scanner)
  simulators/           in-process fake PLC / gateway for tests and SIMULATED mode
services/<domain>/      domain logic with no wire I/O: ai, cad, hydraulics, environment,
                        engineering, siemens (TIA/Openness), show, music, hardware
                        (commissioning, registries), operations, product
plc/                    PLC tag engine (S7/Modbus/OPC UA/EtherNet-IP) + read-only verify
protocols/              Art-Net and sACN packet drivers
safety/                 SafetyKernel (50 Hz state machine), fail-safe numeric helpers
security/               request admission (Host/Origin/token) and path safety
contracts/ schemas/ license/ scheduler/ audio/
scripts/                tools run by people (validators, harness), never imported by the server
```

The rules for where new code goes, and the tests that enforce them, are in
[STRUCTURE.md](STRUCTURE.md); the reasoning is in [ADR 0001](adr/0001-repository-structure.md).

Dependencies point downward (routes → services/engine → safety). The exceptions are
lazy imports inside functions (`from app_state import ...`), which many routes and
engine modules use to reach singletons without import cycles. That pattern works, but
it hides dependencies (see §8).

## 4. Runtime: who owns what

| Concern | Single owner | Notes |
|---------|--------------|-------|
| Playback clock, play/pause/seek | `engine/show_engine.py::ShowEngine` | Refuses to start on hardware-address conflicts, and on unmapped fixtures when commissioned. |
| What a fixture does at time *t* | `engine/show_frame.py` | Line-for-line mirror of `frontend/src/show/evaluateShowFrame.js`. Golden parity tests on both sides fail if they drift. This duplication is deliberate: the PLC streamer must not depend on the browser. |
| All physical output | `engine/protocol_bus.py::ProtocolBus` | Every command passes `_safety_gate`: fail-safe clamp, per-fixture and global ceilings, safety-kernel permit and per-subsystem enables, flame on-time cutoff. Unmapped fixtures fail closed. |
| Safety state | `safety/safety_kernel.py::SafetyKernel` | BOOT → SAFE_IDLE → ARMED → LIVE, plus FAULT / EMERGENCY_STOP. Watchdog, PLC heartbeat and field-I/O interlocks. Latched faults need a gated reset. |
| "Stop everything" | `engine/runtime_authority.py::RuntimeAuthority` | E-stop fans out to safety kernel → show engine → protocol bus → hardware output → device manager → VFD → Siemens runtime. One failure never blocks the others. |
| Field inputs (sensors) | `engine/field_io.py::FieldIOManager` | Quality-tagged readings over S7/Modbus. Required points feed the kernel interlocks. |
| VFD speed and enable writes | `engine/vfd_command.py::VFDCommander` | Gated per call on permit + pump_enable. `stop()` is never gated. |
| Siemens show runtime | `engine/siemens/runtime.py` + `siemens_site.py` | Streams a buffered command ring into a versioned DB contract that a PLC program (generated by `services/siemens/tia_package.py`) executes. |
| I-CAN gateway | `engine/ican/connection.py` | Output disabled until armed with the phrase `ARM OUTPUT`. Demo and pattern runners re-check the safety permit every slice. |
| PLC tag reads/writes | `plc/plc_engine.py::PLCManager` | Read-only tags refused. Values validated against type and limits. Non-zero writes need permit + pump_enable. Link loss is reported and reconnected with backoff. |

The WebSocket `/ws` pushes playback state on change, plus device, safety, field-I/O and
runtime-health telemetry every 2 s. It accepts ten command types: playback, set_bpm,
device_command, update_node_param, sync_show, request_show_snapshot, save_show,
emergency_stop, recover and scan_devices.

## 5. Persistence

There is **no database**. State lives in:

* JSON files: `backend/shows/*.aqua` (UTF-8), `backend/data/*.json` (DMX map, jobs,
  field points, I-CAN map), `backend/backend/data/show_programs/` (see §8),
  `~/.aquaflow/` or `AQUAFLOW_DATA_DIR` (Siemens sites, I-CAN patterns, license cache,
  director key), and `compiled/*.luxshow` bundles;
* process memory: configured PLC connections, audio job progress, the scheduler's
  running state. **PLC connections are not persisted and are lost on restart.**
* the frontend: projects as `.aquapkg` files plus browser storage for auto-save and
  recovery.

## 6. Hardware capability status

"Implemented" means the code exists and is tested against simulators or fakes.
"Verified" means a recorded test on physical equipment. Sources: the HANDOVER notes,
`docs/evidence/`, and the protocol matrix.

| Capability | Status |
|-----------|--------|
| Art-Net / sACN output | Implemented. Loopback-verified. Not verified on site fixtures. |
| Modbus TCP read/write | Implemented. Tested against pymodbus and in-house fakes. |
| S7comm read/write (raw client + python-snap7) | Implemented. Tested against `engine/simulators/fake_s7_server.py` and snap7. No physical S7-1200 test result is recorded in this repository. |
| Siemens show runtime (DB contract streaming) | Implemented and simulated. Needs the generated PLC program in a real CPU. **Physical acceptance pending.** |
| TIA Portal project generation / compile / download | Delegated to Siemens' official TIA Openness through `tools/tia-openness-bridge`. Needs a TIA Portal installation and an Openness licence. Stages are recorded separately and default to "not available". AquaFlow itself does **not** compile or download PLC programs. |
| PROFINET DCP identify | Implemented, read-only (Identify-All only; no Set). Needs Npcap on Windows. |
| S7 / Modbus / ENIP identification | Implemented, read-only. |
| I-CAN gateway control (`192.168.5.2` site) | Bench-verified according to the project records. Not site-commissioned. |
| OPC UA, EtherNet/IP tag clients | Implemented, simulator-tested. Not verified on physical controllers. |
| MQTT | Gated (fails closed). |
| BACnet, Beckhoff ADS, Mitsubishi MC, Omron FINS | Not implemented. |
| Per-profile DMX channel layouts (RGBW, 3-channel) | Not implemented. Art-Net always writes dimmer + RGB. |

## 7. Frontend structure (main folders under `src/`)

`components/` holds React UI only: `panels/<domain>/` (ai, designer, engineering,
hardware incl. ican/ and siemens/, operations, show, product), `programmer/studio/`
(Show Studio), `preview/` (3D), `timeline/`, `workspace/`, `layout/`. Logic lives in
domain folders: `api/` (backend client, auth wrapper), `project/` (persistence,
recovery, autosave), `show/` (frame evaluation, timing, compilers, the show model;
`show/generator/` the automatic show generator, `show/patterns/` pattern libraries),
`music/` (beat and stem analysis, with its web workers), `ai/` (compose, critic),
`runtime/` (signal schema, event compiler, playback queue), `hardware/` (Siemens / PLC
/ I-CAN client logic), `engineering/`, `rendering/`, `export3d/`, `video/`, `telemetry/`.
State in `store/` (Zustand), hooks in `hooks/`, endpoint selection in `config.js`.
See [STRUCTURE.md](STRUCTURE.md).

## 8. Architectural weaknesses (known, not yet addressed)

(Fixed by ADR 0001, no longer listed: flat `engine/` and `services/` folders, phase-named
routers, the `src/utils` grab-bag, and `engine/` importing the HTTP layer.)

1. **Oversized modules.** `services/show/programmer.py` (2.1 k lines: routes,
   models, storage and compile logic together), `frontend/.../ShowProgrammerPanel.jsx`
   (4 k lines), `PoolGeometryDesigner.jsx` (1.9 k). They are hard to test in isolation and
   should be split along the seams already visible in them.
2. **Router count.** 60 routers (consistently named by domain since ADR 0001); five
   mount under `/api/ai`. `services/show/programmer.py` still defines its own router
   inside the service layer. (The three overlapping show generators were merged into
   `services/ai/show_generator.py`; the separate learned-pattern generator in
   `services/ai/pattern_learning.py` remains a distinct approach.)
3. **Singletons reached through lazy imports.** This hides the dependency graph and makes
   start-up order matter. A small explicit application container passed to routers
   (FastAPI dependencies) would make it visible.
4. **Working-directory-relative storage.** `Path("data/audio")`, `Path("uploads/...")`,
   `Path("compiled")`, and `PROGRAMS_DIR = Path("backend/data/show_programs")` (which
   resolves to `backend/backend/data/...` because the backend runs from `backend/`).
   Storage should be anchored to one configurable data root (`AQUAFLOW_DATA_DIR` is
   already used by some modules). Moving it needs a migration, so that existing user data
   is not stranded.
5. **Several S7 code paths to one CPU.** The PLC panel driver, field I/O / VFD and the
   Siemens runtime each open their own S7 connection. An S7-1200 has a limited number of
   connection resources. Sharing one transport per CPU would be safer.
6. **Silent failure.** About 330 `except …: pass`-style handlers in non-test backend
   code. Many are deliberate (best-effort telemetry), but they also hide real faults.
   They should be reviewed and at least logged.
7. **No authentication model.** See [SECURITY.md](SECURITY.md).
8. **In-memory state lost on restart** (PLC connections, audio jobs in progress).
