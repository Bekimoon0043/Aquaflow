# AquaFlow controller family

Research-stage design for an own-brand fountain controller built as a family of modules: a head unit on a bought-in computer module, plus valve output, digital input, analog, DMX and power-monitor modules. Nothing here has been built or tested.

This folder follows the recommendation of the research report in `reports/AquaFlow fountain controller hardware.md`. The single-board AFC-1 design in `../afc-1/` is a separate draft; the report compares the two and lists seven changes it would make to AFC-1.

## What is here

| File | What it is |
|---|---|
| `design-pack.html` | The design pack: eight diagrams, a 3D view of the modules, rack and cabinet, module table, parts, manufacturing checklist, budget and next steps. Open it in a browser |
| `01-module-specifications.md` | Target specification for each module, to hand to a design partner |
| `02-quote-requests.md` | Three ready-to-send quote requests: test lab, board assembler, design partner |
| `data/terminals.csv` | Pin-level terminal list for every module |
| `data/key-parts.csv` | Candidate key parts per module with the prices seen in the research |
| `data/site-sizing.csv` | Module counts and rail length for three site sizes |
| `3d/module-family.glb` | One of each module on a rail |
| `3d/rack-64-valve-site.glb` | The rack for the installed 64-valve site |
| `3d/cabinet-64-valve-site.glb` | Cabinet layout with that rack and seven pump drives |
| `tools/` | The scripts that generate the page, the 3D files and the data tables |

## Limits

- The 3D models are concept models built from boxes at assumed sizes on an 18.8 mm housing grid. They show proportions and layout. They are not manufacturing CAD; real outlines come from the housing maker's drawings.
- There are no schematics, board layouts or firmware yet.
- Every cost and schedule figure is a research estimate, not a quote.
- The reading of the fountain wiring standard (unearthed SELV in the water) needs a compliance consultant to confirm.

## Rebuild

```
python tools/build_pack.py
```

This rewrites `design-pack.html`, the three `.glb` files and the three CSV files. It needs Python 3 and no other packages.
