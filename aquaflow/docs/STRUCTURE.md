# Code structure: where things live, and where new code goes

The layout follows one rule throughout: **group by domain, not by file type.** A
developer looking for "the Siemens code" or "the hydraulics code" should find one
folder, not pieces scattered across `models/`, `utils/` and `helpers/`. The reasoning
and sources are in [adr/0001-repository-structure.md](adr/0001-repository-structure.md).
Tests in both halves of the code base enforce the rules below (§5).

## 1. Repository

```
README.md  CLAUDE.md  CURRENT_STATUS.md  .gitignore     ← the only files at the root
aquaflow/                                                ← the product
docs/                                                    ← guides, design contracts, research,
                                                           evidence, releases, archive
```

## 2. Backend (`aquaflow/backend/`)

```
main.py            FastAPI app: middleware, router registration, /ws, lifespan
app_state.py       the process-wide singletons (show engine, protocol bus, field I/O, VFD)
engine_entry.py    PyInstaller entry point (desktop bundle); run.py: alternative launcher

api/routes/        HTTP adapters only. One module per domain: <domain>.py, exporting `router`.
engine/            the real-time core: show_engine, show_frame, protocol_bus,
                   runtime_authority, runtime_transport, field_io, field_points,
                   vfd_command, modbus_client, device_manager
  ican/            I-CAN gateway protocol, connection, mapping, site runners
  siemens/         S7comm client + identify, S7-1200 show-runtime contract and streamer
  discovery/       read-only discovery: PROFINET DCP, ENIP, controller catalog, scanner
  simulators/      in-process fakes (S7 PLC, I-CAN gateway) for tests and SIMULATED mode
services/          domain logic without wire I/O
  ai/ cad/ hydraulics/ environment/ engineering/ siemens/ show/ music/
  hardware/ operations/ product/
plc/               PLC tag engine (S7, Modbus, OPC UA, EtherNet/IP) + read-only verify
protocols/         Art-Net / sACN packet drivers
safety/            physical safety kernel + fail-safe numeric helpers
security/          network admission control + path safety
contracts/ schemas/ license/ scheduler/ audio/
scripts/           tools run by people, never imported by the server
  validation/      validate_<x>.py acceptance validators (python scripts/validation/validate_x.py)
tests/             pytest suite (flat; test_<subject>.py)
data/              bundled data files
```

**Dependency direction:** `api.routes → services / engine → safety, security`.
`services` and `engine` never import from `api`. `scripts` may import anything; nothing
imports `scripts`, except tests that test a script.

**Where new backend code goes**

| You are adding… | Put it in |
|---|---|
| an HTTP endpoint | `api/routes/<domain>.py` (new file only for a new domain). Register it in `main.py`. |
| logic that computes or decides but does not talk to hardware | `services/<domain>/` |
| code that talks to equipment or runs in the real-time loop | `engine/` (protocol-specific code in its subpackage) |
| a value that reaches hardware | through `safety.numeric.fail_safe_fraction` or the S7 encoders |
| a file name or id taken from a request | through `security.paths` |
| a fake device for tests | `engine/simulators/` |
| a one-off or operator tool | `scripts/` |

Naming: modules `snake_case.py`. No project-phase names (`phase7_*`), no `_routes`
suffix, and no package-name prefix inside its own package (`engine/ican/connection.py`,
not `engine/ican/ican_connection.py`).

## 3. Frontend (`aquaflow/frontend/src/`)

```
main.jsx  App.jsx  config.js
components/        React UI only, grouped by area:
  layout/ nodes/ timeline/ workspace/ preview/ programmer/
  panels/{ai, designer, engineering, hardware, hardware/ican, hardware/siemens,
          operations, show, product}/
api/               backend access: apiClient, apiAuth, showProgrammerApi, aiError
ai/                client-side AI helpers: compose (words → patterns), critic
project/           project files: persistence, recovery, autosave, zip store, show file
show/              show logic: frame evaluation, timing, compilers, the show model
                   (showModel, showBlocks, compile.worker)
  generator/       automatic show generator: arc planner → phrase search → plan render,
                   site capability, light script, look library, metrics, eval corpus
  patterns/        pattern libraries, presets, motion and wave patterns
music/             music analysis: beats, meters, FFT, stems (+ analysis workers)
runtime/           runtime signal schema, event compiler, playback queue, device graph
hardware/          Siemens / PLC / controller / I-CAN client-side logic
engineering/ rendering/ export3d/ video/ fx/ environment/ weather/ preflight/
validation/ dependency/ data/ telemetry/ walkthrough/ workspaces/ docs/
hooks/  store/  styles/  assets/
```

**Rules**

* There is no `utils/` folder. A helper belongs to the domain it serves. If it truly
  serves several, it goes in the lowest common domain folder, never a new grab-bag.
* `components/` holds React components. Logic with no JSX belongs in a domain folder,
  so it can be tested without rendering.
* Tests live in a `__tests__/` folder next to the code they test, named
  `<subject>.test.js(x)`.
* Web workers live next to the logic they run (`music/*.worker.js`,
  `show/compile.worker.js`) and are loaded with `new URL('./x.worker.js', import.meta.url)`.

## 4. Desktop (`aquaflow/desktop/`)

Electron main-process modules at the top level (`main.js`, `launcher.js`, `menu.js`,
`devtools.js`, …), `tests/*.test.cjs` (node:test), `scripts/` (build steps), `resources/`
(packaged config and assets). Build outputs (`dist*/`, `build/`) are git-ignored.

## 5. Enforcement

* `backend/tests/test_code_structure.py` fails on: a new loose module in `backend/`, a
  module directly in `services/` instead of a domain package, a `*_routes.py` or
  `phase*` module, or an `api.routes` import from `services` / `engine`.
* `frontend/src/__tests__/codeStructure.test.js` fails on: a `src/utils/` folder, a file
  directly in `components/panels/`, a test file outside a `__tests__/` folder, plain
  `.js` logic inside `components/panels/` (beyond the four documented designer helpers),
  or any `.js` module other than `index.js` inside `components/programmer/`.
