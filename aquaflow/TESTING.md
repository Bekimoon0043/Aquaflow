# AquaFlow Automated Test Harness (AQ-S1-009)

> **Current numbers (2026-12-09, after ADR 0001):** backend `python -m pytest` → 1,511 passed,
> 0 skipped (the fix-strategy contract tests now find `EVALUATION_REPORT.md` in
> `docs/archive/audits/`) · frontend `npx vitest run` → 220 files / 2,120 passed · desktop
> `node --test tests/` → 58 passed. Counts further down this file are point-in-time.
> Structure rules are enforced by `backend/tests/test_code_structure.py` and
> `frontend/src/__tests__/codeStructure.test.js` (see docs/STRUCTURE.md).
>
> Security and hardware-value suites added by the 2026-12-09 audit:
>
> | File | Covers |
> |------|--------|
> | `test_request_guard.py` | Host / Origin / token admission policy (pure + ASGI + the real app): cross-site POST and WebSocket refused, `"null"` origin refused, DNS-rebinding Host refused, token mode, bind-exposure refusal |
> | `test_path_safety.py` | Safe file names and ids; traversal refused on show, audio, program, geometry and bundle routes; UTF-8 show round trip; `sync-to-show` pump clips carry start/end |
> | `test_hardware_value_safety.py` | NaN/inf never become output (gate, ceilings, VFD); S7 integer range encoding; PLC tag validation and gating; atomic snap7 bit write; consistent signed reads; link-loss reporting and reconnect; E-stop stops the VFD; bounded fault log with history |
> | `test_websocket_robustness.py` | Malformed frames and invalid arguments answered with errors; the socket survives and is unregistered on exit |
> | `frontend/src/api/__tests__/apiAuth.test.js` | Token header only for backend URLs; WebSocket token query |

Two fast unit/contract suites plus an end-to-end playback smoke test.

## Backend — pytest (contracts + e2e smoke)

```bash
cd aquaflow/backend
pip install -r requirements.txt   # includes pytest + httpx
python -m pytest
```

**License secret (AF-HUB-000):** `license/license_engine.py` raises at import time if
`AQUAFLOW_LICENSE_SECRET` is unset, and several suites import the full app (e.g.
`test_journeys_e2e.py` imports `main.py`). So the test suite supplies a deterministic
**test-only** secret via `tests/conftest.py` (`os.environ.setdefault(...)`) — the suite
runs green from a clean checkout with **no manual setup**. A real `AQUAFLOW_LICENSE_SECRET`
in the environment (deployment/CI) always takes precedence; production still hard-fails
when the secret is genuinely absent (this is a test convenience only, not a weakening).

Config: [backend/pytest.ini](backend/pytest.ini). Tests live in `backend/tests/`:

| File | Covers |
|------|--------|
| `test_contracts.py` | Canonical schema adapters + runtime contract (aqua↔canonical round-trip, `RuntimeSession`/`RuntimeCommand` pydantic contracts). |
| `test_fixture_bridge.py` | Fixture → `DeviceRegistry` routing, DMX/Modbus auto-assignment, duplicate-address flagging. |
| `test_safety_output.py` | Output-path safety gate: per-fixture/global intensity clamp, flame duration cutoff, safety-kernel permit + enables. |
| `test_e2e_playback_smoke.py` | **End-to-end playback smoke test** — real `ShowEngine` load → play → tick → stop with a capturing protocol bus; asserts the playhead advances and timeline clips are emitted. Also asserts a hardware-conflict show refuses to start. |
| `test_hydraulic_solver.py` | Hydraulic network solver (AQ-S2-001) — flow + pressure at every node for series, branched, symmetric/asymmetric looped, and closed-loop-recirculating networks; conservation-law residuals. |
| `test_pipe_sizing.py` | Pipe sizing engine (AQ-S2-003) — suggests a standard diameter, detects undersized/oversized pipes via configurable velocity limits, sizes a solved network. |
| `test_nozzle_database.py` | Nozzle performance database (AQ-S2-005) — stores/derives K factors, sqrt(P)-domain pressure-flow interpolation with forward/inverse round-trip, manufacturer catalog loading + query. |
| `test_pid_generator.py` | Automatic P&ID generator (AQ-S2-007) — auto-selects ISA-5.1 symbols by type, well-formed printable SVG + print-ready HTML, revision tracking, generate-from-network. |
| `test_bom_generator.py` | Automatic BOM generator (AQ-S2-009) — auto-aggregated quantities, catalog supplier references + cost roll-up, `.xlsx` export validated by round-trip through openpyxl. |
| `test_energy_model.py` | Energy consumption model (AQ-S2-013) — kWh (daily/annual, duty cycle, hourly profiles), annual operating cost (energy + demand + standing + CO2), peak demand (coincident sum vs non-coincident max), fixture-driven loads. |
| `test_ai_show_generator.py` | AI show generator (AQ-S3-001) — free-text prompt parsing (effects/name/bpm/duration/negation), mood inference + shaping, and a generated timeline that plays on the real ShowEngine. |
| `test_choreography_engine.py` | AI Choreography Engine (AQ-S3-003) — full fixture-aware timelines (coverage), fixture constraints (absent fixtures skipped, intensity clamped, flame bursts within on-time), and prompt revisions (scale/add/remove with history); plays on the real ShowEngine. |
| `test_weather_engine.py` | Weather simulation engine (AQ-S3-005) — wind (vector, jet drift, splash), evaporation (Θ mass-transfer, L/day), and visibility (Koschmieder visual range + show clarity); all vs hand calcs. |
| `test_mobile_monitor.py` | Mobile Monitoring App backend (AQ-S3-009) — live snapshot (health/progress/subsystems), alert engine (severity, dedupe, ack, clear, ordering), and remote-command validation against the safety state. |
| `test_collaboration.py` | Cloud Collaboration System (AQ-S3-010) — multi-user presence + editing, version history + revert, and 3-way conflict resolution (auto-merge non-overlapping, surface + resolve overlapping). |
| `test_dmx_assigner.py` | Automatic DMX Address Assignment (AQ-X-001) — per-profile/type channel sizing for all fixture types, conflict-free first-fit allocation with universe rollover at 512, manual-override honouring (pinned addresses kept, autos packed around them), manual-vs-manual collision reporting, and the DeviceRegistry/fixture-bridge integration path. |
| `test_hardware_output.py` | **Hardware Output Verification (AQ-X-002, CRITICAL)** — Art-Net/sACN packet round-trip (encode→decode incl. 15-bit universes), 44 Hz timing analysis vs the DMX512 physical frame floor, safety-gate zeroing of emitted colour bytes without a permit, and **live UDP loopback** against a `VirtualDMXNode` ("simulated hardware") for real Art-Net/sACN output, safety gate on the wire, and transmit timing (loopback checks skip gracefully if sockets are unavailable). |
| `test_deploy_bundle.py` | Compile and Deploy Bundle (AQ-X-003) — `luxshow_compiler` produces a checksum-verified `.luxshow` bundle (and tampering is detected via `load_luxshow`), `runtime_exporter` round-trips canonical/session/report/bundle artifacts with a revalidating `RuntimeSession`, and **on-site playback** — the compiled bundle is adapted and actually played on the real `ShowEngine` (load→play→tick→stop, playhead advances, pump clip emitted at 0.8). |
| `test_cue_engine.py` | Cue Stack + Scene Recall (AQ-X-004) — scenes recall exactly (fade completes on the target look) and cue stacks round-trip through persistence; smooth transitions (monotonic crossfade with exact endpoints/midpoint, ease curves, GO fade from blackout); and multiple independent cue stacks in one manager (GO on one never affects another), plus capturing a live look from output commands. Clock-injectable so fades are deterministic. |
| `test_fault_alerting.py` | Fault Alerting + Maintenance Log (AQ-X-005) — alerts trigger correctly (raise/ack/clear, occurrence counting, and live safety-kernel `ingest_status`); the maintenance log **persists to disk and reloads** in a fresh instance (fault events + explicit maintenance actions with metadata); and alert **escalation** advances by time (operator→supervisor→on-call, severity bumped) and by recurrence, with acknowledge freezing it. Clock-injectable for deterministic escalation. |
| `test_pump_curve.py` | Pump Curve Engine (AQ-X-006) — pump curve **data integration** (quadratic H–Q fit + built-in catalog, `flow_at_head` inversion), **operating point** as the true pump ∩ system-curve intersection (cross-checked against hand-solved algebra: Q=0.1 m³/s, H=40 m), hydraulic/shaft power + efficiency, no-duty detection, and **multiple configurations** — parallel (flows add), series (heads add), and variable speed via the affinity laws (Q∝N, H∝N²). |
| `test_valve_authority.py` | Valve Authority Engine (AQ-X-007) — authority β=ΔPv/(ΔPv+ΔPrest) and Kv↔ΔP (Q=Kv·√(ΔP/SG)), installed-characteristic distortion q(φ)=φ/√(β+(1−β)φ²), flow-control recommendations (rating, linear vs equal-% characteristic, target Kv for oversized valves), and **hydraulic-solver integration** — a Kv-modelled valve (`kv_to_minor_loss`) dropped into a network gives a solver head loss that matches the Kv formula at the solved flow. |
| `test_dependency_graph.py` | Equipment Dependency Graph (AQ-X-008) — graph generated from fixtures (fixture/group/PLC/universe nodes + member_of/controlled_by/depends_on edges, layered for layout) and **conflict flagging**: duplicate DMX/Modbus addresses, dangling dependencies, circular dependencies (DFS, no false positives on a DAG), single points of failure (threshold-respecting), and orphaned equipment; a clean design flags nothing. |
| `test_cad_layout.py` | CAD Layout Generator (AQ-X-009) — parses the generated DXF back and verifies a well-formed AutoCAD R12 export (sections + EOF, DWG-import payload), **layout accuracy** (fixture circles on exact coordinates, pool boundary matching the pool params, metric units), and **correct layer structure** (full LAYER table with ACI colours, each fixture/label/pipe/dimension on the right layer). |
| `test_engineering_package.py` | Engineering Package Export (AQ-X-010) — bundles a **full package** ZIP (cover PDF, DXF layout, BOM XLSX, P&ID SVG, dependency-graph + hydraulics JSON, README, manifest), verifies **all required documents** are present with matching SHA-256 checksums (and reports incomplete when one is missing), and that **PDF + DXF are supported** — the hand-built cover PDF is valid (%PDF header, xref, trailer, %%EOF) and the layout is R12 DXF. |
| `test_wind_drift.py` | Wind Drift Calculation Engine (AQ-X-012) — **wind drift from weather** (flight-time × wind × coupling, cross-checked), **safety zones** that expand downwind and flag keep-clear / barrier breaches (wet-circle-around-landing model, deterministic recompute), and **operator warnings** (severity-ranked: keep-clear/barrier/gust breach, high/moderate wind), incl. a gust-only breach case. |
| `test_beat_detection.py` | Beat Detection Engine (AQ-X-013) — **BPM correctness** against click tracks of known tempo (90–140 BPM within ±2, beat count/spacing, noise-tolerant, silence→0), **latency under 50 ms** (algorithmic hop latency + streaming per-frame median/p95), and **recorded + live audio** (`detect_beats` buffer path and `LiveBeatDetector` streaming that locks onto the tempo). numpy-only; complements the librosa upload path. |
| `test_installer.py` | Installer Framework (AQ-S4-001) — **one-click install** (single call provisions config/data/logs/compiled/cache + a manifest into a temp dir, idempotent, verifiable), **auto updates** (semver compare, check-for-update incl. mandatory-below-min, apply + rollback with history and config sync), and **license activation** (a signed key validates on the matching hardware fingerprint and is rejected on another machine, wrapping the license engine). |
| `test_crash_reporter.py` | Crash Reporting System (AQ-S4-002) — **crash fingerprints** (stable per bug across line-number/path drift, distinct across location/type), **automatic upload** (report → spool → upload with recent logs auto-attached, offline outbox + `flush` retry, recurring-crash grouping by fingerprint), and **support reports** (readable text with system info, traceback and logs). |
| `test_analytics_engine.py` | Usage Analytics Engine (AQ-S4-003) — **anonymous collection** (session id one-way hashed, PII property keys dropped + identifier values hashed, consent-gated and persisted), **feature statistics** (per-feature count + unique sessions, sorted), and **adoption metrics** (DAU/WAU/MAU session windows + per-feature adoption rate, e.g. 3-of-4 sessions → 0.75). |
| `test_license_portal.py` | Online License Portal (AQ-S4-004) — **online activation** (binds a machine to a free seat and issues a signed, fingerprint-bound license that validates on that machine and is rejected elsewhere; idempotent re-activation; seat limit enforced), **license transfer** (moves an activation between machines, records history, rejects transfer from an inactive/same machine), and **seat management** (list/add/set/deactivate, never below the active-seat count; persists across instances). |
| `test_training_academy.py` | Training Academy (AQ-S4-005) — **interactive lessons** (served without the answer key; quiz graded server-side with per-question feedback, best score kept), **progress tracking** (per-course completion % + scores + overall, persists across instances), and **certification** (awarded only when every lesson is complete and the average meets the course threshold; idempotent, verifiable by code; the safety course requires a stricter 80%). |
| `test_digital_twin.py` | Digital Twin Engine (AQ-S5-001) — **real assets mirrored** (register + ingest → live state; fleet mirror; persists), **historical replay** (`replay_at` returns the state as-of any timestamp picking the last sample ≤ target; `replay_range` window), and **predictive maintenance** (runtime-accrual service forecast with days-to-service/ETA + due-soon/overdue/service-reset, and a rising-temperature trend anomaly with no false alert when stable). |
| `test_optimization_engine.py` | AI Optimization Engine (AQ-S5-002) — **energy optimised** (pump affinity P∝N³: 4 kW @80% flow → 48.8% saving; incandescent→LED ~80%), **water optimised** (open-loop → recirculation >90% saving; recirc design trims wind-driven drift/evaporation), and **performance optimised** (trim low impact-per-flow jets to raise visual efficiency, keeping >85% impact; 44 Hz output cap), plus the aggregate `analyze` optimising all three. |
| `test_show_adaptation.py` | Autonomous Show Adaptation (AQ-S5-003) — **weather adaptation** (high wind cuts jets to 0.4 + trims mist/flame, rain drops fog, storm→unsafe, night boosts lighting), **crowd adaptation** (eco when empty, boost when packed, level from count/capacity), **event adaptation** (quiet-hours dims + disables flame/laser, finale boosts + enables), and **safety precedence** (a finale cannot raise jets or ignite flame in high wind; intensity capped). |
| `test_fleet_manager.py` | Fleet Management System (AQ-S5-004) — **multiple sites monitored** (register + report status mirrors each site's health via `mobile_monitor`; never-reported and past-120s-timeout sites read offline), **central dashboard** (site counts, online/offline split, live/warning/critical/estop/idle/offline health breakdown, critical-alert count, per-site rows), and **centralised alerts** (each online site's alerts merged + attributed to `site_id`/`site_name`, synthetic `SITE_OFFLINE` for stale sites, sorted critical-first, acknowledge persists and recovery clears both the alert and its ack). |
| `test_asset_cloud.py` | Global Asset Cloud (AQ-S5-005) — **cloud backups work** (versioned per-asset snapshots with SHA-256 checksums; restore round-trips the exact data, `latest_backup` returns the newest version, a tampered payload fails the checksum on restore, and retention prunes to the newest 10 versions), **multi-company support** (each tenant's backups/diagnostics are isolated — same `asset_id` across companies never collides, and a backup id cannot be restored under another company), and **remote diagnostics** (a site reports operator status → `run_remote_diagnostic` returns health, severity-ranked alerts, reachability with a 300 s timeout, backup freshness and actionable recommendations; unreported sites error and diagnostics are scoped per company). |
| `test_generative_designer.py` | Generative Fountain Designer (AQ-S5-006) — **generates concepts** (a brief → three distinct concepts across the radial/canal/cluster archetypes, each with a laid-out fixture set, a sized pool, a costed estimate and a narrative; generation is deterministic, style/theme are reflected, a budget cap is respected by trimming the priciest fixtures, and a different brief yields a different design), **produces an engineering package** (`build_engineering_package` reuses the engineering packager → a complete ZIP whose manifest lists every required document and reports PDF + DXF support), and **produces a construction package** (`build_construction_package` → a complete ZIP with civil/structural/MEP/programme docs, a cover PDF and a checksummed manifest; civil concrete/excavation volumes and the electrical connected load are computed from the concept). |

Standalone `validate_*.py` scripts in `backend/scripts/validation/` remain as scenario harnesses (run `python scripts/validation/validate_<x>.py` from `backend/`); pytest is the canonical suite. `validate_hydraulic.py` (AQ-X-015) confirms `geometry_service` now uses the real Hazen-Williams / Darcy-Weisbach solver (head loss cross-checked to the equations by hand) and that the old linear turnover approximation is removed.

## Frontend — vitest (resolver + projections)

```bash
cd aquaflow/frontend
npm install        # includes vitest
npm test
```

Config: [frontend/vitest.config.js](frontend/vitest.config.js). Tests live in `__tests__/` folders next to the code they cover (for example `src/project/__tests__/`, `src/data/__tests__/`):

| File | Covers |
|------|--------|
| `fixtureTypeResolver.test.js` | The fixture-type **resolver** — normalization, runtime/group/channel mapping, safe fallback for unknown types. |
| `runtimeSignalSelector.test.js` | The runtime-signal **projection** — `deriveRuntimeSignals` mapping timeline clips at a playhead into normalized signals (active/inactive, muted tracks, overlap max, 0..1 vs 0..100, lighting color). |
| `data/__tests__/fixtureLibrary.test.js` | The expanded fixture library (AQ-S2-011) — 500+ fixtures, every one with hydraulic + electrical metadata, unique keys, computed currents. |
| `rendering/__tests__/renderingEngine.test.js` | The Photorealistic Rendering Engine (AQ-S3-004) — water physics (projectile trajectory, apex, time-of-flight), reflections (mirror matrix + Fresnel), and scene modes incl. night; `buildRenderConfig` aggregation. |
| `walkthrough/__tests__/walkthrough.test.js` | The VR Walkthrough Engine (AQ-S3-006) — navigation (first-person step, bounds, waypoint path, look-at), VR/WebXR capability + session config, and client-presentation tour sequencing (auto-advance, loop). |
| `video/__tests__/videoExport.test.js` | The 4K Video Export Engine (AQ-S3-007) — 4K resolution presets, 60 fps (frame count/period/bitrate), audio A/V sync + stream muxing, MIME selection, `buildExportConfig`. |
| `dependency/__tests__/dependencyGraph.test.js` | The Equipment Dependency Graph (AQ-X-008) — `buildDependencyGraph` from fixtures (nodes/edges), conflict flagging (address clash, missing dep, cycle w/o DAG false positives, SPOF, orphan), and `layoutGraph` positioning + conflict highlighting for the `DependencyGraphPanel` SVG. |
| `validation/__tests__/liveValidation.test.js` | Real-Time Validation (AQ-X-011) — `validateSystem` produces prioritised results for the `RealtimeValidationPanel`: identity (duplicate/missing id), value ranges (DMX channel/universe, intensity), placement, dependency-graph conflicts, and live safety status; each error carries a **target fixture id for immediate highlighting**; and a **100 ms latency budget** is verified (500-fixture design validated well under budget, measured + wall-clock). |
| `weather/__tests__/windDrift.test.js` | Wind Drift Safety (AQ-X-012) — the frontend mirror behind the `WindDriftPanel`: drift from weather, drifted safety zones + keep-clear/barrier breaches (calm = splash radius, centroid centre, deterministic recompute), and severity-ranked operator warnings incl. gust-only breach. |
| `api/__tests__/apiClient.test.js` | Backend API client (AQ-X-014) — `apiUrl` path joining, `apiGet`/`apiPost` JSON request/response handling, and error surfacing (throws the backend `detail`); the client behind the Engineering Tools / Mobile Monitoring / Collaboration panels that wire the hydraulics, nozzles, BOM, P&ID, energy, weather, mobile and collab APIs to the UI. |
| `telemetry/__tests__/analytics.test.js` | Client usage analytics (AQ-S4-003) — a stable anonymous (non-identity) session id, `trackEvent`/`trackFeature` post to `/api/analytics/track`, consent gating (no collection when opted out), and graceful offline swallow. |
| `docs/__tests__/docs.test.js` | Documentation Center (AQ-S4-006) — bundled article library (unique ids, categories), **ranked full-text search** (title/tag over body, tag matches, empty/stopword queries), **offline mode** (works with no `fetch`; `OFFLINE_AVAILABLE`), and **context-sensitive help** (panel key → relevant articles, e.g. `engtools` → hydraulics/pumps/valves; last-panel tracking). |
| `telemetry/__tests__/crashReporter.test.js` | Client crash reporter (AQ-S4-002) — `buildCrashPayload` maps a JS `Error` to the backend crash schema, `reportCrash` uploads to `/api/crash/report` (dedupes an identical burst, swallows a backend-unreachable error), and `installGlobalCrashHandler` auto-captures `window` error / unhandledrejection events. |
| `environment/__tests__/materialLibrary.test.js` | Environment & Material Library (AQ-S3-008) — **≥20 built-in environments** (unique ids, all 8 parameters within the spec ranges) and **≥20 PBR materials** (roughness/metalness/ior/transmission/clearcoat/reflectivity in range, polished-stainless & water-surface constants, `buildThreeMaterial` config), **user customization** (save/edit/delete custom presets, value clamping, 50-env/100-material slot limits), and the physics formulas (Fresnel ≈0.022, wind ripple 3 mm, mist visibility 0.941, inverse-square attenuation, wind cutoff, reflection budget). |

## Fixture library (AQ-S2-011)

The generated fixtures live in `frontend/src/data/fixture_library_expanded.json`, produced deterministically by `aquaflow/tools/generate_fixture_library.py` and merged with the curated set in `fixtureLibrary.js`. Regenerate + validate:

```bash
cd aquaflow
python tools/generate_fixture_library.py
python tools/validate_fixture_library.py     # 7/7 — count >=500, hydraulic + electrical metadata
```
