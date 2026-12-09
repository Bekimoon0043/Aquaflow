# Archive — historical, not authoritative

Everything here is kept for traceability: what was planned, claimed or measured at the
time. These documents are **superseded**. Where they disagree with the code, with
[`aquaflow/docs/`](../../aquaflow/docs/) or with the newest entries of
[`CURRENT_STATUS.md`](../../CURRENT_STATUS.md), they are out of date.

| Folder | Contents |
|--------|----------|
| [`plans/`](plans/) | Feature plans (3D realism, CAD design/render, field I/O, AI-coder build plan, show-programmer redesign) |
| [`reports/`](reports/) | AF-HUB / AF-PKG verification and acceptance records, the July 2026 canonical status, progress report, file-tree snapshot |
| [`audits/`](audits/README.md) | July 2026 audits, the evaluation report and the fix-strategy outputs generated from it |
| [`handovers/`](handovers/) | Session hand-over notes |
| `legacy-root-package.json` | A stale copy of the desktop `package.json` (version 1.2.16) that used to sit at the repository root. The real one is `aquaflow/desktop/package.json`. |

Path references inside these files point to where things were **when they were
written**. The backend and repository restructure of 2026-12-09 moved many files; see
the move table in [aquaflow/docs/adr/0001-repository-structure.md](../../aquaflow/docs/adr/0001-repository-structure.md).

`audits/EVALUATION_REPORT.md` is still read by the fix-strategy engine
(`aquaflow/backend/scripts/fix_strategy_engine.py`) and its contract tests.
