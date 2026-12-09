# AquaFlow Studio — repository root

The application lives in **[`aquaflow/`](aquaflow/README.md)**. Start there.

| Path | Contents |
|------|----------|
| `aquaflow/` | Source: `frontend/` (React), `backend/` (FastAPI), `desktop/` (Electron), docs, tools |
| `aquaflow/docs/ARCHITECTURE.md` | Current system architecture and hardware capability status |
| `aquaflow/docs/SECURITY.md` | Network security model and configuration |
| `aquaflow/docs/ENGINEERING-AUDIT-2026-12-09.md` | Latest engineering audit: findings, changes, remaining risks, readiness |
| `CURRENT_STATUS.md` | Dated change log (newest first) |
| `docs/` | Evidence and design notes (CAD import contract, colour pipeline, timing, preview realism) |
| `LICENSE-ADMIN.md`, `INSTALL-AND-LICENSE-GUIDE.md`, `FIRST-BUILD-GUIDE.md` | License administration and build guides |
| `HARDWARE_COMMISSIONING_CHECKLIST.md` | Checklist before connecting equipment |

The other Markdown, CSV and JSON files at this level (`AF-*`, `AQUAFLOW_*`,
`SIEMENS-*`, `fix_strategy_*`, `HANDOVER.md`, …) are **historical** plans, audits and
hand-overs from earlier phases. They are kept for traceability and because other
documents link to them. Where they disagree with the code or with the documents
listed above, the code and those documents are authoritative.
