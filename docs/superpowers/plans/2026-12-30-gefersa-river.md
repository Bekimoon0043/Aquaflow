# Gefersa River Implementation Plan

> Executed natively in one session (the user said to go ahead).

**Goal:** the five Gefersa river runs in an `.aquapkg` with water solved over the modelled stones.
**Architecture:** Python reads the OBJ and solves the flow (numba); Blender builds the GLB; a vite-node script packs the project; Render gets a river shader.
**Tech Stack:** Python 3.12 + numpy/numba, Blender 4.2, three.js, vitest.
**Spec:** docs/superpowers/specs/2026-12-30-gefersa-river-design.md

## Global Constraints
- GLB at most 60 MB each; projects without `aquaflowRiver` render exactly as before; no video; outputs in `Desktop\AquaFlow\Shows\Gefersa`.

## Review Focus
- A model without `_flow` / `_foam` on a river material: drawn as ordinary see-through material, no crash.
- Several river meshes at different levels: each reflects and refracts its own surroundings.
- A project with a river mesh and no pool: loads, water box from the mesh.
- River model moved, turned or scaled: flow direction turns with it.
- Old projects: identical shader path.

## Tasks
- [ ] 1. `gefersa_read.py`: OBJ -> one array per material, run axes, height grids.
- [ ] 2. `gefersa_flow.py`: `solve(bed, dx, q, seconds) -> h, u, v`; tests: lake at rest stays still; flow in = flow out within 5 %.
- [ ] 3. Render: `riverMeshes(root)` in `src/riverMesh.js`, `RIVER_VERT/FRAG`, `_wet` in `GEO_*`; tests in `render/tests/riverMesh.test.js`.
- [ ] 4. `gefersa-model.py`: materials, wet stone, plants, water mesh, GLB.
- [ ] 5. `build-gefersa.mjs`: package, views, walking camera track, daylight look.
- [ ] 6. Test stretch stills against images A and C; tune.
- [ ] 7. All runs, stills, Render installer, status, commit.
