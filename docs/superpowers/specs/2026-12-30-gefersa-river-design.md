# Gefersa river: realistic water and materials (design)

**Why.** Show the client how the five river runs of the Gefersa site will look, in daylight, in AquaFlow. Focus: realistic water that
reacts to the real stones, and PBR surfaces round it.

**Input.** Rhino OBJ (1.7 GB, y up, metres), no texture pictures supplied. Client references: image A (natural stream), image C (sheet flow), key plan.

| Runs | Look | Shape (kept from the model) |
|---|---|---|
| S1 237 m, S2 168 m, S3 87 m | A: clear stream over wet, rounded boulders; small white curtains at each step; planted banks (agapanthus, red hot poker, grasses, fern), trees, stone wall | 16.9 / 11.0 / 5.5 m drop, a step about every 3 m |
| S4 93 m, S5 92 m | C: a thin, wide sheet gliding over smooth sculpted rock, long curved ripple lines, little white water; flowering shrubs | level pools joined by low glides, 1.0 / 1.9 m drop |

**Goals.** The current, the falls, foam and wet stone come from the modelled stones. Real-scale PBR materials. Runs in Studio and Render.
**Non-goals.** Hydraulic design (CAD flows of 60-70 L/s are trial values), a video, changes to the client's geometry.
**Must not be.** Fog, neon or milky water, white water that ignores the stones, repeated-tile ground.

## Approaches
1. River tool as is: fast, but the current ignores the boulders. Rejected.
2. **Chosen: solve the shallow-water flow over the real stones, carry it in the model as a water mesh, draw it with its own shader.**
3. Particle simulation: too heavy for 677 m. Rejected.

## Design
- Each run is straight: rotated grid along it, 5 cm cells, bed = highest solid face from above. Shallow-water solver with friction; inlet flow, free outlet.
- Water mesh: position, `_flow` (velocity x, z, depth), `_foam` (white water, turbulence, cross-stream coordinate). glTF mesh with material
  `extras.aquaflowRiver`; the Studio shows it as plain clear water, Render with `RIVER_FRAG`.
- Site meshes may carry `_wet` (0..1): dark and glossy stone at the waterline and in the splash.
- Site split into GLBs under 60 MB each; stones near the water keep their shape, buildings are simplified.
- "Future extension" glass blocks are left out of the picture.
- Textures: ambientCG (CC0), swapped for the client's own when they arrive.
- First a test stretch (15 m of S1, one S4 pool), then all runs.
