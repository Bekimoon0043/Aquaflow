# AquaFlow Studio

Fountain design, show programming, 3D preview and equipment control (LuxuryCon).
The application source lives in **[`aquaflow/`](aquaflow/README.md)**. Start there.

```
.
├── aquaflow/            the product: frontend (React), backend (FastAPI), desktop (Electron)
│   ├── backend/         Python service: show engine, hardware I/O, safety kernel, engineering
│   ├── frontend/        React + Vite UI
│   ├── desktop/         Electron shell and installer build
│   ├── docs/            engineering docs: architecture, security, protocols, Siemens, ADRs
│   ├── lux-schema/      JSON schemas for show packages and runtime messages
│   ├── blender/ tools/ samples/
│   └── README.md        install, run, test, build
├── docs/                repository-level documents
│   ├── guides/          license administration, install, first build, commissioning checklist
│   ├── design/          design contracts (CAD import, colour pipeline, fixture provenance, timing)
│   ├── research/        research reports and notes
│   ├── evidence/        dated verification evidence
│   ├── preview-realism/ 3D preview comparison captures
│   ├── releases/        release notes and checksums
│   └── archive/         superseded plans, audits and hand-overs (historical, not authoritative)
├── CURRENT_STATUS.md    dated change log, newest first
└── CLAUDE.md            instructions for AI coding sessions
```

| If you want to… | Read |
|---|---|
| Run, test or build the app | [aquaflow/README.md](aquaflow/README.md) |
| Understand the system | [aquaflow/docs/ARCHITECTURE.md](aquaflow/docs/ARCHITECTURE.md) |
| Find where code belongs | [aquaflow/docs/STRUCTURE.md](aquaflow/docs/STRUCTURE.md) |
| Know the security model | [aquaflow/docs/SECURITY.md](aquaflow/docs/SECURITY.md) |
| See the latest audit and risks | [aquaflow/docs/ENGINEERING-AUDIT-2026-12-09.md](aquaflow/docs/ENGINEERING-AUDIT-2026-12-09.md) |
| Administer licenses or build an installer | [docs/guides/](docs/README.md#guides) |
| Connect real equipment | [docs/guides/HARDWARE_COMMISSIONING_CHECKLIST.md](docs/guides/HARDWARE_COMMISSIONING_CHECKLIST.md) |
