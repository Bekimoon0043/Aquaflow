# AquaFlow Studio

AquaFlow Studio (LuxuryCon) is a Windows desktop application for **designing,
programming, previewing and operating musical fountains**. You lay out a basin and its
nozzles, pumps, valves and lights. You program a show against music on a timeline or
beat pad, and preview it in 3D. The show then plays out to real equipment over DMX
(Art-Net/sACN), Modbus TCP, Siemens S7 or the I-CAN fountain gateway, gated by a
software safety kernel.

> **Status in one line:** a large, actively developed application with good test
> coverage against simulators. It has **not** been signed off on a physical Siemens PLC
> or on site fixtures. Only the I-CAN gateway path has been bench-verified. See
> [docs/ARCHITECTURE.md §6](docs/ARCHITECTURE.md#6-hardware-capability-status) before
> connecting it to equipment.

## Repository layout

| Path | What it is |
|------|------------|
| `frontend/` | React 19 + Vite UI (designer, show programmer, 3D preview, operator panels) |
| `backend/` | Python 3.12 FastAPI service: show engine, hardware I/O, safety kernel, engineering calculations |
| `backend/tests/` | pytest suite (unit, contract, simulator and end-to-end tests) |
| `desktop/` | Electron shell that bundles the backend as `aquaflow-engine.exe` and the built UI |
| `lux-schema/` | JSON schemas for show packages and runtime messages |
| `docs/` | Architecture, structure rules ([STRUCTURE.md](docs/STRUCTURE.md)), ADRs, security, protocol, Siemens and commissioning documents |
| `blender/`, `tools/`, `samples/` | Offline render tooling, TIA Openness bridge and capture tools, sample projects |

Start with **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**, then
[docs/SECURITY.md](docs/SECURITY.md) and [docs/RUNTIME_ARCHITECTURE.md](docs/RUNTIME_ARCHITECTURE.md).
The latest engineering audit (findings, changes, remaining risks) is
[docs/ENGINEERING-AUDIT-2026-12-09.md](docs/ENGINEERING-AUDIT-2026-12-09.md).

## Requirements

* Windows 10/11 (the backend also runs on Linux for development. PROFINET discovery needs Npcap on Windows.)
* Python 3.12, Node.js 20+
* `AQUAFLOW_LICENSE_SECRET` set in the environment. The backend refuses to start
  without it (see `../docs/guides/LICENSE-ADMIN.md`). The test suite supplies its own test-only value.

## Install

```bat
install.cmd
```

or manually:

```bash
cd backend && python -m venv .venv && .venv\Scripts\activate && pip install -r requirements.txt
cd ../frontend && npm ci
```

## Run (development)

```bat
start-all.cmd            :: opens a backend window and a Vite window
```

or separately:

```bash
cd backend && python main.py          # production mode: no reload, binds 127.0.0.1:8000
cd frontend && npm run dev            # http://localhost:3000
```

* Health: `http://127.0.0.1:8000/api/health`. API docs: `http://127.0.0.1:8000/docs`.
* Auto-reload for development only: `set AQUAFLOW_DEV=1` before `python main.py`. Never
  use auto-reload on a machine wired to equipment, because the reloader can restart the
  process mid-show.

## Configuration

| Variable | Default | Purpose |
|----------|---------|---------|
| `AQUAFLOW_LICENSE_SECRET` | — (required) | License HMAC secret |
| `AQUAFLOW_HOST` / `AQUAFLOW_PORT` | `127.0.0.1` / `8000` | Bind address. A non-loopback host needs `AQUAFLOW_API_TOKEN`. |
| `AQUAFLOW_API_TOKEN` | unset | Shared API token (see [SECURITY.md](docs/SECURITY.md)) |
| `AQUAFLOW_ALLOWED_HOSTS`, `AQUAFLOW_CORS_ORIGINS` | unset | Extra Host names / browser origins |
| `AQUAFLOW_DATA_DIR` | `~/.aquaflow` | Data root for Siemens sites, I-CAN patterns and CAD templates |
| `AQUAFLOW_HARDWARE_COMMISSIONED` | unset | Switches the engine from SIMULATED to REAL_HARDWARE behaviour (fail-closed mapping checks, dev bypass locked out). Set only after physical commissioning. |
| `AQUAFLOW_DEV` | unset | uvicorn auto-reload (development only) |
| `AQUAFLOW_DEVTOOLS` | unset (off) | Desktop shell: `1` opens Chromium DevTools at startup. Otherwise use View → Toggle Developer Tools (Ctrl+Shift+I). |
| `AQUAFLOW_DEV_MODE` + `AQUAFLOW_UNSAFE_DEV` | unset | Development safety bypass. Refused when commissioned. **Never on equipment.** |

Frontend: `VITE_API_BASE_URL`, `VITE_WS_URL`, `VITE_API_TOKEN` (or the `?api=`, `?ws=`,
`?token=` query parameters).

## Test

```bash
cd backend  && python -m pytest                 # ~1,510 tests
cd frontend && npm test                         # vitest, ~2,100 tests
cd desktop  && node --test tests/               # Electron shell helpers
cd frontend && npm run build                    # production build
```

All of these run offline against in-process fakes (`engine/simulators/fake_s7_server.py`,
`fake_ican_gateway.py`, a pymodbus server, the cpppo and asyncua simulators). **None of
them touches physical equipment.** See [TESTING.md](TESTING.md) for a per-file description.

## Build the desktop installer

```bash
cd desktop
npm ci
npm run dist        # build:web → build:engine (PyInstaller, backend/aquaflow-engine.spec) → electron-builder
```

See [desktop/BUILD.md](desktop/BUILD.md) and [desktop/RELEASE.md](desktop/RELEASE.md). The
installer needs a provisioned `resources/app-config.json` (license secret, update URL).

## Safety before connecting equipment

1. Read [docs/commissioning_checklist.md](docs/commissioning_checklist.md) and
   `../docs/guides/HARDWARE_COMMISSIONING_CHECKLIST.md`.
2. A hardwired E-stop chain must exist **independently** of this software. The software
   safety kernel is a second layer, not a safety-rated function (no SIL/PL rating).
3. Siemens: the PLC must run the program generated from the AquaFlow DB contract.
   AquaFlow does not compile or download PLC programs itself. That is done through
   Siemens TIA Portal (optionally driven through TIA Openness).
4. Keep the backend on loopback unless a token and an isolated network are in place.
