# AquaFlow Engineering Audit — 2026-12-09

Scope: the whole repository (backend, frontend, desktop shell, build and docs), with
priority on security, hardware-command safety and reliability. Every claim below points
to a file and, where code changed, to a test that exercises it. Nothing here was run
against physical equipment.

## 1. Executive summary

**Condition found.** AquaFlow is a large, actively developed product (≈64 k lines of
Python, ≈124 k lines of JS/JSX) with an unusually honest internal record: protocol
support tiers, simulated-vs-verified labels and a fail-closed output path were already
in place. The suites were green (backend 1,352 passed / 21 skipped; frontend 2,112
passed). The serious problems were at the edges:

* the control API had **no admission control**: any web page open on the control PC
  could start I-CAN demos, open the operator WebSocket, or drive the PLC write
  endpoints, and the dev scripts bound to `0.0.0.0`;
* **path traversal** in uploads and id-based file routes (arbitrary file write on audio
  upload; arbitrary `*.json` / `*.aqua` / `*.luxshow` read and delete);
* **hardware values were not validated at the boundaries.** A NaN intensity or NaN VFD
  speed became **full output**, because `max(0, min(1, NaN)) == 1.0` in Python.
  S7 writes wrapped out-of-range integers modulo 2^16. PLC tag limits were displayed but
  never enforced. One PLC write path bypassed the safety gate.

**Changes made.** A request guard (Host / Origin / optional token) with a loopback-only
default bind. Path-safety helpers applied to every affected route. A fail-safe numeric
clamp at the output gate. Range-checked S7 encoding. Validated and gated PLC writes.
Atomic S7 bit writes. Honest PLC connection state with reconnect. The E-stop now stops
the VFD inside the trip. A bounded safety fault log with a history that survives reset.
WebSocket hardening, several functional bug fixes, frontend token support, and accurate
documentation. 121 backend tests and 4 frontend tests were added. No existing test was
deleted, skipped or weakened. Two were updated because behaviour intentionally changed
(see §5).

**Result.** Backend 1,473 passed / 21 skipped. Frontend 2,116 passed. Desktop 53
passed. The production build succeeds. The system is materially safer to run on a PC
that also browses the web, and safer to point at a PLC. It is **not** production-ready
for unattended operation of physical equipment (§7).

## 2. Architecture report

The full description is in [ARCHITECTURE.md](ARCHITECTURE.md). In short:

* **Good, and kept.** There is a single playback authority (`ShowEngine`), a single
  output bus with a final safety gate (`ProtocolBus._safety_gate`), a 50 Hz safety state
  machine with latched faults and gated recovery, and a single E-stop fan-out
  (`RuntimeAuthority`). Protocol support is classified as REAL / SIMULATED / GATED /
  UNSUPPORTED instead of silently substituting drivers. The frontend and backend
  frame-evaluation modules are deliberately duplicated and held equal by golden parity
  tests.
* **Weak, documented, not refactored this pass** (each needs a migration plan, not a
  drive-by edit):
  - god modules (`show_programmer_service.py` 2.1 k lines, `ShowProgrammerPanel.jsx` 4 k lines);
  - 60 routers, some named after project phases (`phase6/7/9_routes`), and duplicated
    domains (two choreography engines, five routers under `/api/ai`);
  - singletons reached through function-local imports, which hides the dependency graph;
  - storage paths relative to the working directory. `PROGRAMS_DIR` resolves to
    `backend/backend/data/show_programs`. Moving it would strand existing user data
    without a migration.
  - up to three independent S7 connections to one CPU (PLC panel, field I/O / VFD,
    Siemens runtime);
  - ≈330 swallow-and-continue exception handlers;
  - no persistence for configured PLC connections.

## 3. Critical findings

Severity: **C** critical, **H** high, **M** medium. "Fixed" points to the file and test.

| # | Sev | Finding | Status |
|---|-----|---------|--------|
| F1 | C | **No admission control on a hardware-control API.** CORS does not stop "simple" cross-site POSTs (e.g. body-less `POST /api/ican/demo/start`), and browsers do not apply CORS to WebSockets. So any web page could command playback over `/ws`. The origin `"null"` (sandboxed iframes and `data:` URLs on any site) was explicitly allowed. | Fixed: `security/request_guard.py`, `main.py`, `desktop/launcher.js`. Tests: `test_request_guard.py` |
| F2 | H | Dev launchers bound `0.0.0.0` with `--reload` (`start-backend.cmd`, `main.py`, `run.py`), exposing the unauthenticated API to the LAN and contradicting the README's own "no reload" rule. | Fixed: loopback default everywhere. A non-loopback bind now needs a token or an explicit opt-in (`check_bind_exposure`). |
| F3 | H | **Path traversal.** Audio upload stored to `AUDIO_DIR / f"{id}_{client_filename}"`, so `..\..\x.mp3` wrote anywhere (and the delete endpoint could later unlink it). Show, program, geometry and compiled-bundle routes joined URL ids into paths, and the Windows `\` is not split by the router. Show-programmer uploads and exports had the same pattern. | Fixed: `security/paths.py`; `api/routes/shows.py`, `audio.py`, `phase7_routes.py`; `services/show/programmer.py`, `geometry_service.py`. Tests: `test_path_safety.py` |
| F4 | C | **NaN became full output.** `max(0.0, min(1.0, x))` returns 1.0 for NaN, and Python's `json` accepts `NaN`. Affected: the output safety gate itself, per-fixture and global intensity ceilings (a NaN ceiling *opened* to 1.0), the I-CAN channel ceiling, Modbus/DMX scaling, and `VFDCommander.set_speed` (NaN → 100 % speed). | Fixed: `safety/numeric.py::fail_safe_fraction` (NaN/inf → 0). `engine/vfd_command.py` refuses non-finite speeds. Tests: `test_hardware_value_safety.py` |
| F5 | H | **S7 writes wrapped silently.** `& 0xFFFF` / `& 0xFF` / `& 0xFFFFFFFF` in both transports: writing 70000 stored 4464, and NaN or inf could reach a REAL. | Fixed: `engine/siemens/s7_client.py::encode_s7_int / checked_real`, used by the raw client and the snap7 path. |
| F6 | H | **PLC tag limits never enforced.** `min_value`/`max_value` were shown in the UI as the write range but not checked. Strings like `"abc"` reached the driver. | Fixed: `plc/plc_engine.py::validate_tag_write` (type, integrality for raw tags, limits; stop values are never refused). |
| F7 | H | **Ungated write path.** `PLCManager.write_device_output` called `driver.write_tag` directly, bypassing the read-only check, validation and the safety permit. It has no caller today. | Fixed: routed through `write_tag`. Test: `test_write_device_output_is_gated`. |
| F8 | M | **Non-atomic S7 bit write (snap7 path).** It read the byte, modified it and wrote it back, so it could undo a neighbouring bit the PLC program changed between the read and the write. | Fixed: true BIT-transport write (`write_area(..., WordLen.Bit)`). Test proves no read round trip and neighbours preserved. |
| F9 | M | **PLC link state lied.** After a drop, `connected` stayed true, the last values stayed on screen, there was no reconnect, and re-adding an id leaked the old socket and poll task. The raw S7 path ignored the configured port. | Fixed: poll loop drops stale values, reconnects with 1→30 s backoff; `remove_plc` cleans up; port honoured. |
| F10 | M | **E-stop did not stop the VFD inside the trip.** It relied on a fire-and-forget state-change callback, so the trip report could complete before the VFD stop was attempted. | Fixed: VFD registered with `RuntimeAuthority`; `stop()` is awaited during `emergency_stop`. |
| F11 | M | **Safety fault log** grew without limit, and a successful reset erased all fault history. | Fixed: capped log, plus a 1,000-entry `fault_history` that survives reset, exposed as `recent_faults`. |
| F12 | M | **WebSocket fragility.** `float("abc")` in `set_bpm` or any non-JSON frame killed the connection and left the dead socket registered for broadcasts. | Fixed: per-message error replies; cleanup in `finally`. Tests: `test_websocket_robustness.py` |
| F13 | M | Shows were written in the Windows ANSI code page, so a non-Latin show name raised a 500. `POST /shows/{id}/play` answered "playing" when the engine had refused to start. | Fixed: UTF-8 with a cp1252 read fallback; 409 with the engine's reason. |
| F14 | M | `/api/audio/sync-to-show` built pump clips with `"end"` twice and no `"start"`. | Fixed and tested. |
| F15 | M | `/show-programmer/analyze-audio` returned fixed values (BPM 128, "C minor", energy 0.7) as if they were analysis results, and cached every upload in RAM forever (memory leak). | Leak removed. Endpoint marked `deprecated` and its response says `"placeholder": true`. It has no caller. |
| F16 | L | `start-all.cmd` was a 0-byte file although the README tells users to run it. `/api/health` reported version `0.1.0`. A duplicate class definition. Stale generated test reports were tracked in git. | Fixed. |
| F17 | H | **No accounts or roles**, and the license is a symmetric HMAC whose secret ships with each installation (already noted in `desktop/app-config.js`). | Not fixed. Needs a product decision (§6). |

What was checked and found sound: S7comm framing and validation (`s7_client.py`, COTP,
TSAP, PDU reference, per-item return codes); discovery stays read-only (DCP Identify
only, no Set); I-CAN arming requires an explicit phrase, and every runner re-checks the
safety permit every slice; generic `device_command` is refused rather than faked;
TIA compile/download is delegated to Siemens Openness with separately recorded stages
(the software does not claim to compile or download by itself); subprocess calls use
fixed commands; no secrets are committed (the dev license secret is a labelled
placeholder used only by unpackaged builds).

## 4. Changes implemented

| Area | Files |
|------|-------|
| Admission control | `backend/security/__init__.py`, `security/request_guard.py` (new); `backend/main.py`, `run.py`, `engine_entry.py`, `aquaflow-engine.spec`; `start-backend.cmd`, `start-all.cmd`; `desktop/launcher.js` (no `"null"` origin), `desktop/main.js` (passes the app version) |
| Frontend token | `frontend/src/config.js` (`API_TOKEN`, `withTokenQuery`), `src/utils/apiAuth.js` (new), `src/main.jsx` |
| Path safety | `backend/security/paths.py` (new); `api/routes/shows.py`, `audio.py`, `phase7_routes.py`; `services/show/programmer.py`, `geometry_service.py`; `app_state.py` (UTF-8 show I/O) |
| Hardware values | `backend/safety/numeric.py` (new); `engine/protocol_bus.py`, `ican_mapping.py`, `vfd_command.py`, `s7_client.py`; `app_state.py` |
| PLC engine | `backend/plc/plc_engine.py`: validation, gated device output, strict address parsing on both transports, atomic bit writes, signed INT/DINT reads consistent across transports, port, lifecycle/reconnect |
| Safety / E-stop | `backend/safety/safety_kernel.py`, `engine/runtime_authority.py`, `app_state.py` |
| WebSocket | `backend/main.py` |
| Hygiene | `.gitignore`; untracked `backend/{junit.xml,cov.txt,collect.txt,pytest_full.txt,fix_strategy.txt}` (still on disk); duplicate class and imports removed; `nanoid` 5.1.11 → 5.1.16 in the lockfile (GHSA-28wg-ghj8-5hjv; the vulnerable call form was not used) |
| Docs | `README.md` (root, new), `aquaflow/README.md` (rewritten: the old one marked every module "✅ Complete"), `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, this report, `TESTING.md` |

Behaviour changes a user can notice: the backend binds loopback unless configured
otherwise. Cross-site browser requests are refused with 403. `start-backend.cmd` no
longer auto-reloads. Out-of-limit PLC tag writes return 400. Non-integral values on raw
integer tags return 400. Snap7 WORD tags read unsigned (they used to read signed), and
raw-path INT/DINT tags read signed, so both transports now agree.

## 5. Testing results (commands actually executed, 2026-12-09)

| Command | Before | After |
|---------|--------|-------|
| `cd aquaflow/backend && python -m pytest -o addopts="" -q -rs` | 1352 passed, 21 skipped | **1473 passed, 21 skipped** |
| `cd aquaflow/frontend && npx vitest run` | 218 files / 2112 passed | **219 files / 2116 passed** |
| `cd aquaflow/desktop && node --test tests/` | — | **53 passed** |
| `cd aquaflow/frontend && npx vite build` (to a scratch dir) | — | **built**; warning: app chunk 854 kB > the project's 750 kB budget (pre-existing) |
| `python -m pyflakes` (backend, non-test) | — | no undefined names; 1 duplicate class + 3 duplicate imports removed; a duplicated dict key found → bug F14 |
| `npm audit --omit=dev` (frontend) | 1 high (nanoid) | fixed by lockfile update; re-audit blocked by registry `ECONNRESET` |
| `npm audit` (desktop) | not obtained: registry `ECONNRESET` | — |

All 21 skips are `test_fix_strategy_engine.py`, which needs an `EVALUATION_REPORT.md`
artefact that is not in this checkout. Python dependency audit (`pip-audit`) was not run
(no network-installed tool).

Two existing tests were edited because behaviour intentionally changed, and their
assertions are not weaker:
* `test_s7_client.py::test_plc_engine_raw_driver_reads_and_writes` now sets the port
  through `PLCConnection(port=...)`, because the raw path honours it. It used to patch a
  class constant.
* `test_plc_tag_write_gate.py::test_zero_write_allowed_without_permit` expects the typed
  zero (`"0"` → `0`) at the driver, and additionally asserts that it is not a string.

## 6. Remaining issues (not fixed, or not verifiable here)

1. **Authentication and authorization model.** A shared token is not user identity.
   Multi-operator sites need per-user login and roles, with E-stop available to everyone.
2. **Asymmetric license signing** (Ed25519). Requires re-issuing licenses.
3. **Physical verification.** No S7-1200, Art-Net node, VFD or Modbus controller run is
   recorded. Only the I-CAN `192.168.5.2` path is bench-verified.
4. **The software safety kernel is not a safety-rated function.** A hardwired E-stop and
   interlocks must exist independently.
5. **Storage-root consolidation** (cwd-relative paths, `backend/backend/data`), with a
   migration.
6. **One S7 transport per CPU** shared by the PLC panel, field I/O and the Siemens runtime.
7. **Persist PLC connection configuration.**
8. **Clip schema in `/api/audio/sync-to-show`** mixes `start`+`end`, `start`+`duration_ms`
   and `start_ms`+`end` across tracks, and ignores the UI's `include_fog` / `include_flame`.
   Needs a check against what the timeline loader expects.
9. **Art-Net always writes 4 channels** (dimmer + RGB) regardless of the fixture profile.
10. **Review the ≈330 swallow-and-continue exception handlers**; log at least.
11. **Split the god modules** (§2) and rename phase-named routers to domains.
12. **Root clutter.** About 30 planning and audit files at the repository root are
    historical. They are kept because other documents link to them; the new root
    README explains which documents are current.
13. **Bundle size.** The app chunk is over its own budget.
14. **The dev safety bypass lock** depends on `AQUAFLOW_HARDWARE_COMMISSIONED`, an
    environment variable, rather than a recorded commissioning artefact.

## 7. Production-readiness assessment

| Use | Ready? | Why |
|-----|--------|-----|
| Development | **Yes** | Clean install path, fast green suites, loopback default. |
| Internal testing (design, programming, preview) | **Yes** | Broad test coverage, simulators for every protocol. |
| PLC simulation (PLCSIM / fake S7 / Modbus / OPC UA simulators) | **Yes** | The intended use of the simulators. Write paths are now validated and gated. |
| Physical hardware testing (bench) | **Conditionally** | Only on an isolated bench with a hardwired E-stop, the backend on loopback, a written test plan, and the commissioning checklist. Start read-only (discovery, `/api/plc/verify`) before any write. |
| Production deployment (unattended public fountain) | **No** | No physical sign-off on S7/DMX/VFD. No user authentication. Symmetric licensing. The software safety kernel is not safety-rated. Operational gaps (connection persistence, one S7 transport per CPU). |

## 8. Independent developer handoff

**Orientation (30 minutes).** `aquaflow/README.md` → `docs/ARCHITECTURE.md` →
`docs/RUNTIME_ARCHITECTURE.md` → `docs/SECURITY.md` → `docs/PROTOCOL_SUPPORT_MATRIX.md`.
`CURRENT_STATUS.md` at the root is a long, dated change log. Read only its top entries.

**The code paths that matter most:**
* Output: `engine/show_engine.py` → `engine/show_frame.py` → `engine/protocol_bus.py::_safety_gate` → drivers.
* Safety: `safety/safety_kernel.py`, `engine/runtime_authority.py`, `services/hardware/bench_safety.py`, `services/hardware/commissioning.py`.
* Siemens: `engine/siemens/s7_client.py` (wire), `plc/plc_engine.py` (tags), `engine/field_io.py` + `vfd_command.py`, `engine/siemens/runtime.py` + `siemens_contract.py` (show streaming), `services/siemens/tia_package.py` / `siemens_openness.py` (engineering).
* I-CAN: `engine/ican/connection.py`, `ican_site_demo.py`, `ican_manual_patterns.py`, `api/routes/ican.py`.
* Network boundary: `security/request_guard.py`, `security/paths.py`.

**Decisions to preserve.** Fail closed (unmapped fixture → no output; unknown PLC type
→ refused; MQTT gated). Stop is never gated. Writes are gated on permit + subsystem
enable. Discovery is read-only. The frontend and backend frame evaluators stay in step
through the golden tests. "Simulated" is never displayed as "verified".

**How to test.** See §5. Everything runs offline. Keep it that way: new hardware code
gets a fake (see `engine/simulators/fake_s7_server.py`) and a test before it gets a bench run.

**Risks to watch.** Any new route that takes a file name or id must go through
`security/paths.py`. Any new value that reaches hardware must go through
`fail_safe_fraction` or the S7 encoders. Never use a bare `max(0, min(1, x))`.
