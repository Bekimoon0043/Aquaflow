# Repository documents

Engineering documentation for the code itself (architecture, security, protocols,
Siemens runtime, ADRs) lives next to the code in [`aquaflow/docs/`](../aquaflow/docs/).
This folder holds everything else.

| Folder | Contents | Authoritative? |
|--------|----------|----------------|
| [`guides/`](#guides) | How-to guides for people operating or shipping the product | Yes, maintained |
| [`design/`](#design) | Design contracts that code is written against | Yes, maintained |
| [`research/`](research/) | Research reports and notes that informed features | Background reading |
| [`evidence/`](evidence/) | Dated verification evidence (test runs, captures, GPU ablations) | Point-in-time records |
| [`preview-realism/`](preview-realism/) | 3D preview comparison captures by date | Point-in-time records |
| [`releases/`](releases/) | Release notes, known limitations and checksums | Per release |
| [`archive/`](archive/README.md) | Superseded plans, audits, status reports and hand-overs | **No.** Historical only |

## Guides

* [LICENSE-ADMIN.md](guides/LICENSE-ADMIN.md): issuing and managing licenses
* [INSTALL-AND-LICENSE-GUIDE.md](guides/INSTALL-AND-LICENSE-GUIDE.md): end-user install and activation
* [FIRST-BUILD-GUIDE.md](guides/FIRST-BUILD-GUIDE.md): building the Windows installer for the first time
* [HARDWARE_COMMISSIONING_CHECKLIST.md](guides/HARDWARE_COMMISSIONING_CHECKLIST.md): before connecting real equipment
* [SITE-ICAN-DESIGN-TEST-GUIDE.md](guides/SITE-ICAN-DESIGN-TEST-GUIDE.md): I-CAN site design and test

## Design

* [CAD-IMPORT-CONTRACT.md](design/CAD-IMPORT-CONTRACT.md): CAD import/export JSON contract
* [COLOR-PIPELINE.md](design/COLOR-PIPELINE.md): colour handling from show data to light output
* [FIXTURE-DATA-PROVENANCE.md](design/FIXTURE-DATA-PROVENANCE.md): where equipment data may come from
* [AF-NEXT-005-timing.md](design/AF-NEXT-005-timing.md): show-timing policies shared by the frontend and backend
* [AF-NEXT-003-journey-map.md](design/AF-NEXT-003-journey-map.md): user-journey map

## Conventions

* New how-to material goes in `guides/`, new contracts in `design/`. Code-level
  architecture decisions go in `aquaflow/docs/adr/`.
* Do not edit files in `archive/` or `evidence/` to make them "current": they record
  what was true when they were written. Supersede them with a new document instead.
* The repository layout is described in [aquaflow/docs/STRUCTURE.md](../aquaflow/docs/STRUCTURE.md).
