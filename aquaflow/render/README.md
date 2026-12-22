# AquaFlow Render

A separate Windows program that turns an AquaFlow project into realistic night pictures and films.
It opens the same `.aquapkg` / `.aqua` files as the Studio and plays the same show code, so the
water does what the Studio and the PLC do. It cannot edit a show.

## Use

1. Open a project (button, drop, or the file as a program argument).
2. Choose the view: the show's camera track, a saved view, or a free view (drag, right-drag, wheel).
3. Set light and water with the sliders. 100 % is the look tuned against the reference films.
   *Swing nozzles → Falling water* (shown when the project has 1D/2D/3D swing nozzles): keep what the
   project sets per nozzle, show or hide it on all of them, or choose group by group. Hidden water
   vanishes just past the top of its arc, so nothing rains back through the moving jets.
4. *Save still…* or *Render video…* (MP4, 24 / 30 / 60 frames per second, with the project's song).

| Quality | Samples per frame | 1280x720 | 1920x1080 |
|---|---|---|---|
| Draft | 4 | 1.3 s per frame | 2.4 s |
| Good | 10 | 2.6 s | 3.9 s |
| Final | 24 | not measured | not measured |

Measured on a GeForce GT 730 with the Lagoon project (187 jets, 259 lights). A 64 s film at 24 frames
per second in Good 720p is 1,547 frames, a bit over an hour on that card.

Without a window, for batches: `"AquaFlow Render.exe" --job job.json`

```json
{ "project": "C:/shows/Lagoon.aquapkg", "out": "C:/films/Lagoon.mp4", "kind": "video",
  "from": 0, "to": 64, "fps": 24, "width": 1920, "height": 1080, "quality": "good", "sound": true }
```

`kind` can also be `still` with `t` (seconds). `view` names a saved view; `look` overrides the values
of `LOOK` in `src/engine/engine.js`. `fallingWater` is `"project"` (default), `"show"`, `"hide"`, or per
group or nozzle: `{ "Dancers": "hide", "dance-5": "show" }` (a nozzle wins over its group).

## How it works

- **Water** (`src/engine/waterShader.js`): 100,000 to 400,000 particles per sample. Each one finds out
  when it left its nozzle, reads how open the nozzle was and where it pointed at that moment, and flies
  from there. Classes: stem, loose drops, mist, flame. Nothing is stored between frames, so any frame
  can be rendered alone. A swing nozzle (1D, 2D, 3D) with `engineering.fallingWater: "hide"` (Studio:
  *Falling water: Hide*) loses its water within about 0.35 s past the top of the arc: no water falls
  back through the moving jets, and none lands.
- **Light** (`siteShaders.js`): every lamp and every lit jet lights the site, with screen-space shadows
  and glow in the damp air. Lamps under water light the pool from below.
- **Design lights** (the Studio's lighting tool; a light fixture with `engineering.lumens` or
  `engineering.lightKind`) are drawn in real units, with the maths of `frontend/src/engineering/lightDesign.js`:
  peak intensity `cd = 0.8 · lumens / beam solid angle`, times `dimmer` (0–1, default 1), times the linear
  colour (`color`, "#rrggbb"; `colorTempK` is information only). Fields read: `lightKind`, `lumens`, `wattage`,
  `beamAngleDeg` (across the fixture, along a bar), `beamHeightDeg` (optional: an elliptical beam in the aim's
  vertical plane), `beamSoftness` (edge width), `dimmer`, `aimDeg` (0 up, 90 level, 180 straight down),
  `aimAzimuthDeg`, `rollDeg`, `lengthM` (a linear bar is one light per 0.5 m along its right axis, up to 16),
  `mountHeightM`, `placedOn`. Render power = `cd × RENDER_PER_CD` (`project.js`, 0.01: a 3000 lm 40° spot
  lands within 2 % of the old 50 W 40° spot, so 1 render unit ≈ 100 lx on a white wall). The light pass and its
  glow in the air shade the elliptical beam exactly as `beamFactor` does. A design light is always a site light,
  except an underwater one in the pool or paired with a jet: that stays a pool lamp, `lumens / 1800` × `dimmer`
  as bright as an old pool lamp. A design light the show has no clips for is always on; one the show drives
  follows its level and colour (a light that is always on keeps its own colour). Lights without these fields
  are drawn exactly as before. A project with site models and at least one design light gets plain paving
  (`designGround`, about 16 % reflectance, pools cut out) just under level 0, so pole lights and floods have a
  floor to land on, as in the Studio; projects without design lights are unchanged.
- **Height of a light**: `z + mountHeightM` (default 0.15), except `placedOn: "object"`, where the Studio writes
  the same height to both: it is used once.
- **Pool**: wind waves by FFT, a mirrored scene, and slope statistics for waves finer than a pixel.
  Every pool stands at its own water level (`basins[i].waterLevel`). The largest is the mirror; water at
  other levels finds its reflections in the picture itself (screen-space).
- **Rivers, falls, water walls** (`src/waterFeatures.js`): see *Water features* below. Running water
  carries its waves and foam with the current; falls are sheets thrown from the lip at the speed the flow
  gives them (or at their own `speed`: a spout, a fall thrown further), smooth at the lip and white with air
  lower down; they stir the water where they land. A fall with `steps` is a cascade: one fall per step.
- **Water over a model**: a site model with `props.waterFlow` (`amount` 0–1, `speed`, optional `materials`
  names, optional `fixtureId` that switches it) looks wet and carries running streaks. With
  `radial: { x, z }` the water runs outward from that point (a cone, a dome, a terraced mound) as a thin
  sheet in travelling wave fronts, with a net of fine white lines and white water where it drops over
  a lip. Materials named in `pools` are standing water: glassy, deep in colour, crossed by slow ripples.
- **Water drawn over the site** (`type: "flow"`, the Studio's water flow tool): a stream along a path or a spring
  spreading from a point. It has no geometry of its own: the surfaces under it (site model, paving, steps) are
  wetted from a flow map seen from above (`flowMapTextures` in `engine.js`, `flowAt` in `siteShaders.js`), with the
  same travelling fronts, white lines and white water over lips as the outward-running water above, moving
  along the stream or outward from the spring at the flow's speed. Only what lies under the flow's ceiling
  (the clicked level plus 0.6 m) is wet, so roofs and bridges over it stay dry; a wall or post standing in the
  water stays dry above the clicked level. Where nothing lies under a flow, it gets a flat bed of dark stone at
  the clicked levels (`flowBeds` in `project.js`). A model's own `props.waterFlow` wins on its materials.
- **Lava**: a model material glows as lava when its name contains "Lava lake" or "Lava flow", or its
  glTF `extras.aquaflowLava` is `"lake"` or `"flow"`. A lake is dark crust plates that drift, with
  glowing cracks between them and a bright spot where lava wells up. A flow glows by its own colour
  (red dim, yellow hot) and creeps downhill.
- **Film**: each frame is the average of many jittered samples in linear light, then glare and a curve
  that keeps the colour and lets only the hottest light go white.
- A project may carry a `renderStudio` block: `views`, `streetLamps`, water-screen `pictures`, `look`,
  and `glows`: lights with no fitting, for fire and lava (`{ x, y, z, range, rgb, flicker }`).
- A Studio that does not know the `renderStudio` block or water features drops them when it saves the project.
  Site model props are kept by every Studio, so a copy in any site model's `props.renderStudio` and
  `props.waterFeatures` is read when the project's own are missing. Design scripts should write both.
- A model material with glTF `extras.aquaflowFilm` (a see-through running-water film made for the Studio's 3D
  view, see `frontend/scripts/afar_water_film.py`) is left out here: this engine draws that water itself.
- The window title shows the version ("AquaFlow Render 1.4.0"), so the copy on another PC can be checked.
- A pool's `holes` are islands: fixtures there stand on the ground, not on the water level.
- A fall under 20 L/s per metre is a thin veil and only lightly stirs the water where it lands.

## Water features

`engineering.water_features` (Studio store: `waterFeatures`), plan metres like fixtures; levels in metres:

| type | fields |
| --- | --- |
| `river` | `path: [{x, y, level, width, drop?}]` (a `drop` makes a step: a fall across the river), `depth`, `speed` (m/s), `flow` (L/s), `banks` (stone banks and bed when the site model has none), `fixtureId?` |
| `fall` | `lip: [{x, y}]`, `level` (water at the lip), `drop`, `flow` (L/s per metre of lip), `side` (`left`/`right` of the lip's direction), `style` (`sheet`/`rain`), `speed?` (m/s off the lip; without it the speed follows from the flow), `steps?` and `stepRun?` (a cascade: this many steps of equal height, each `stepRun` m further out; without `stepRun`, just past where the water lands), `spout?` (a short lip across the direction the water shoots: the Studio's spout), `fixtureId?` |
| `wall` | `top: [{x, y}]` (the line the film starts from), `level` (its height), `height`, `side`, `fixtureId?` |
| `flow` | `shape` (`path`: a stream from the first point to the last, `spread`: a spring running outward from the first point), `path: [{x, y, level}]` (`level` = height of the surface clicked there), `width` (stream, m), `radius` (spring, m), `speed` (m/s), `amount` (0–1: thin film to full sheet), `foam?` and `waves?` (white water and wave fronts, 0–2, 1 when absent) |

Weir and curtain fixtures (`nozzle_cascade_weir`, `nozzle_cascade_curtain`) are drawn as falls over their
width. With a `fixtureId` the feature follows that fixture's level in the show; without, it always runs.

## 3D models from other programs

The Studio's **Import 3D model…** (site models) takes GLB/glTF, FBX, OBJ + MTL, DAE, 3DS, STL, PLY, 3MF, USDZ,
or a ZIP with the model and its pictures; pictures can also be picked with the model. Units come from the
file (FBX, DAE, glTF) or are guessed from the size; Z-up formats are turned upright. Materials become
physically based ones and the model is stored as one GLB with its pictures inside (largest side 2048 px).
`frontend/scripts/import-model.mjs` does the same without a window.

## Build and test

```bash
bash aquaflow/render/build.sh          # web bundle + installer + portable exe in render/dist
cd aquaflow/frontend
npx vitest run --config ../render/vite.config.mjs --root ../render
npx vite --config ../render/vite.config.mjs                        # dev server, port 3021
PLAYWRIGHT_CORE=<path> node ../render/tools/shoot.mjs <project> <out dir> '[{"name":"a","t":12}]'
```

It uses the packages installed for the Studio (`frontend/node_modules`, `desktop/node_modules`).

## Example: Lagoon

`frontend/scripts/make-lagoon.sh` builds the fountain of the client's second reference film as a normal
AquaFlow project: plan, Blender model, water-screen picture, 24 patterns on the beat, camera track.

## Example: River Park

`frontend/scripts/make-riverpark.sh` builds a park with every kind of water: a building with a water wall
on its facade, a terrace pool spilling 3 m into a plunge pool, a river with a step weir and rapids, a
stepped rill down a slope, a sculpture (made as FBX with textures, brought in through the importer) with
water over its bowls, a water wall in the plaza, and a lake with fountains; 20 bars at 120 BPM.

## Limits

- Waves do not react to single jets; stirred water and foam round a jet are drawn from the jet's power.
- Shadows only come from what the camera sees.
- Reflections show on water only, not on wet paving or glass. Water off the mirror plane reflects only
  what the camera itself sees (no jets in those reflections).
- The Studio's water tool draws flows (`type: "flow"`) and falls (`type: "fall"`: waterfalls, cascades,
  spouts) and shows them in its 3D views. Rivers and water walls come from the project file only
  (`water_features`) and the Studio does not draw them. A fall's `foam` (the Studio's "White water") changes
  the Studio's picture only.
- A drawn flow wets what is there; it is not a body of water: no depth, no mirror image, no spray, and it
  does not follow a show fixture. Partly off the site model, only the part over the model shows (the stone
  bed is made only when nothing at all lies under the flow). On strongly patterned paving it is subtle.
- The video is kept in memory until it is finished; stopping a render loses it.
