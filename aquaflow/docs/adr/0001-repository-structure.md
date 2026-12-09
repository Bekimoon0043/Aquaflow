# ADR 0001: Group code by domain; lean repository root

* **Status:** Accepted, implemented 2026-12-09
* **Area:** Cross-cutting (repository, backend, frontend)
* **Rules in force:** [../STRUCTURE.md](../STRUCTURE.md)
* **Every moved path:** [0001-file-moves.md](0001-file-moves.md)

## Context

Most of the code base was added task by task, each new module placed wherever was
convenient. By December 2026:

* the **repository root** held 31 loose files (plans, audits, guides, generated
  fix-strategy outputs, a stale `package.json`) and five loose folders. A newcomer
  could not tell current documents from superseded ones;
* **`backend/`** had 48 loose scripts at its top level (44 `validate_*.py` plus the
  syntax checker, the hardware harness and a schema adapter). `engine/` was one flat
  folder of 40 modules mixing the real-time core with I-CAN, Siemens, discovery and
  test fakes. `services/` was one flat folder of 70 unrelated modules (CAD,
  hydraulics, AI, Siemens engineering, licensing, analytics, …);
* **`api/routes/`** mixed three naming schemes (`shows.py`, `cad_routes.py`,
  `phase7_routes.py`). Three modules were named after project phases, so their names
  said nothing about what they serve;
* a separate top-level `ai/` package duplicated `services/ai_*` (three show generators
  in two places);
* the **frontend** had a 39-file `src/utils/` grab-bag and 51 unrelated panels at the
  root of `components/panels/`, and 39 tests sat next to their sources while the rest
  used `__tests__/`;
* one layering violation: `engine/` imported `api/routes/` to read the I-CAN
  connection state.

## Research

The convention sources agree on a few points, and those points shaped the decision:

* **Group by domain, not by technical type.** For large FastAPI applications the
  recommendation is to organise code by domain, each domain owning its code, rather
  than one global folder per kind of file. A single shared `models/` or `services/`
  bucket couples everything together. ([modular monolith standards][mm], [FastAPI
  boilerplate structure][fb], [domain router organisation][a0])
* **Feature-first frontend.** Bulletproof React and similar guides group code by
  feature. They argue that type-based folders (`utils/`, `helpers/`) scatter related
  logic and hide dependencies, that shared code should be promoted to a shared folder
  only when genuinely shared, and that a flat structure stops scaling.
  ([bulletproof-react structure][br], [feature-based architecture][fa])
* **Python layout.** The flat layout is acceptable for applications, the `src/`
  layout matters mainly for distributed libraries, and a top-level `tests/` loosely
  mirroring the package is standard. ([PyPA: src vs flat][pypa], [Real Python][rp])
* **Lean root and ADRs.** Keep the repository root to standard files and put
  documentation under `docs/`, with decisions recorded as numbered ADRs. Keep a
  pointer in the README so moved documents stay discoverable. ([lean root ADR][lr],
  [repository structure standard][rs])

## Decision

1. **Repository root** keeps only `README.md`, `CLAUDE.md`, `CURRENT_STATUS.md`,
   `.gitignore`, `aquaflow/` (the product) and `docs/`. Repository documents are split
   by purpose: `guides/`, `design/`, `research/`, `evidence/`, `releases/`, and
   `archive/` (explicitly non-authoritative).
2. **Backend** keeps its existing layers (`api/routes` → `services` / `engine` →
   `safety` / `security`) and groups *within* them by domain:
   `engine/{ican,siemens,discovery,simulators}`,
   `services/{ai,cad,hydraulics,environment,engineering,siemens,show,music,hardware,operations,product}`.
   Scripts go to `scripts/` (validators in `scripts/validation/`). Routes use one
   naming scheme (`<domain>.py`). Redundant prefixes are dropped inside a package.
3. **Frontend** removes `utils/`. Helpers move to the domain they serve (`api/`,
   `project/`, `show/`, `runtime/`, `hardware/`, `telemetry/`, `rendering/`).
   `components/panels/` is grouped by domain, and every test lives in `__tests__/`.
4. **Layering fix.** The engine reads the I-CAN control-link status through a
   provider the routes register (`engine.ican.connection.set_control_status_provider`)
   instead of importing the API layer.
5. **Enforcement.** Fitness tests (`backend/tests/test_code_structure.py`,
   `frontend/src/__tests__/codeStructure.test.js`) fail on regressions.

## Alternatives considered

* **Full vertical slices** (`backend/<domain>/{routes,service,engine}.py` and
  `frontend/src/features/<x>/`). These are the cleanest end state, but they would
  rewrite every import and the layer boundaries that the runtime-safety documentation
  is written against, in one step. The chosen layout gets most of the
  discoverability benefit, and keeps a later move to slices mechanical.
* **`src/` layout for the backend.** Rejected: the backend is an application
  (PyInstaller-bundled), not a distributed package, and `pythonpath = .` with
  `cwd=backend` is relied on by the bundle, the tests and the scripts.
* **Leave it and document it.** Rejected: the flat folders were the main obstacle to
  an independent developer finding code. Documentation would not have removed that.

## Consequences

* **Positive:** each domain is one folder. Names describe purpose. The root shows
  current documents only. The engine no longer depends on the HTTP layer. The 21
  fix-strategy tests that were always skipped now run (the report is found in
  `docs/archive/audits/`). One validator with a wrong schema path was fixed.
* **Cost:** 423 file moves. External notes, scripts or AI-hub tasks that name old paths
  must use the new ones (see [the move table](0001-file-moves.md)). Dated documents in
  `docs/archive/`, `docs/evidence/` and `CURRENT_STATUS.md` keep the paths they were
  written with; their Markdown links were updated so they still resolve.
* **Verified unchanged behaviour:** after the moves the backend still passed its 1,473
  tests; with the 21 formerly skipped tests now running and 17 structure tests added the
  suite is 1,511 passed / 0 skipped. Frontend 2,116 → 2,120 (4 structure tests), desktop
  58 passed, production build OK. All 44 validators return the same exit codes as
  before, except the one fixed.
* **Follow-up done the same day:** the 51 logic modules in
  `components/programmer/studio/` (an earlier estimate said about 100) moved to
  `show/`, `show/generator/`, `show/patterns/`, `music/`, `ai/`, `hardware/` and
  `hooks/`; the folder now holds only components and their CSS, enforced by a structure
  test. The three backend show generators were merged into
  `services/ai/show_generator.py` (one engine behind all three endpoints).
* **Still open:** backend `tests/` stays flat (≈130 files named `test_<subject>.py`);
  `services/show/programmer.py` defines a router inside the service layer.

[mm]: https://amal-babu-git.github.io/blog/coding-and-development/building-scalable-modular-monoliths-fastapi
[fb]: https://benavlabs.github.io/FastAPI-boilerplate/user-guide/project-structure/
[a0]: https://auth0.com/blog/fastapi-best-practices/
[br]: https://github.com/doorahmie/bulletproof-react/blob/master/docs/project-structure.md
[fa]: https://dev.to/alexey79/feature-based-architecture-in-react-a-structure-that-scales-without-turning-into-chaos-32mo
[pypa]: https://packaging.python.org/discussions/src-layout-vs-flat-layout/
[rp]: https://realpython.com/python-project-layout/
[lr]: https://beyondnetcode.github.io/ums/architecture/adrs/0064-lean-root-repository-taxonomy.html
[rs]: https://vergil-project.github.io/vergil-tooling/dev/standards/repository-structure/
