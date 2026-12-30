# AquaFlow MCP server: Claude designs realistic water and light in a scene you give it

Date: 2026-12-30 · Status: draft for approval

## Intent

The user imports a textured 3D scene made in another program: a plaza, a lake front, a hotel, a landscape. They tell
Claude in plain words what water and light they want in it, and Claude designs it in AquaFlow.

AquaFlow's part is the **water and the light**:
- **Fountains:** nozzles, rings, lines, shooters, curtains, with their lights.
- **Rivers, falls, water walls and flows.**
- **The lighting of the water and the scene.**
- **The show:** to music when the user gives a song, a timed show when not.

Water parks are a secondary use, built with the same tools.

The result must look real, not like a layout:
- the water behaves as real water would, landing where it should and running where it should;
- the lights are placed and aimed like a lighting designer would place them;
- the details round the water are finished.

It must meet the user's request point by point. The deliverables are:
- a saved AquaFlow project the user can open in the Studio and Render;
- pictures of it;
- the engineering and drawings.

## Goals

1. A local MCP server that Claude Code and Claude Desktop on this PC can use.
2. **The scene in:** a textured model from any program AquaFlow imports (FBX, OBJ, SketchUp DAE/KMZ, Rhino 3DM,
   glTF/GLB, STL…, `frontend/src/project/modelImport.js`).
   - It stays the scene as the user made it, with its textures. Nothing in it is cut, moved or retextured.
   - A blank site is still possible.
   - Claude is told what it got:
     - overall size and units;
     - the height of the surfaces under any point;
     - flat areas;
     - hollows that can hold water;
     - meshes whose names or materials say water, pool, basin, pond, river or lake;
     - pictures: top-down, four obliques, and a night view.
3. **Water tools** (main):
   - **Fountains:** nozzles from the fixture library, placed one at a time or as layouts (ring, line, arc, grid,
     along a path), on a basin floor or a water surface, with their valves, pumps and lamps.
   - **Basins:** a water surface at a level, filling a hollow of the model or an outline Claude draws.
   - **Rivers, falls, water walls and flows** (`engineering/waterRivers.js`, `waterFalls.js`, `waterFlow.js`),
     following the model's surfaces.
   - **The water look:** real jets, mist, wind, collision with the scene, wet surfaces.
4. **Light tools** (main):
   - **Fixtures:** underwater lights paired with nozzles, spot and flood lights on the scene, wash and grazers on walls,
     street and path lamps, glows. Real units: lm, beam, colour, aim (`engineering/lightDesign.js`).
   - **The look:** sky and time of day (night, blue hour, golden hour, day), exposure, haze.
5. **The show:** `make_show(song?)`.
   - With a song: the existing automatic show (`show/generator/autoShow.js`): song analysis, a plan, phrases, lights
     with the water.
   - Without one: a timed show of the same patterns, which is new work.
   - Water parks keep `playProgram.js`.
6. **Secondary:** water-park equipment, pools by use, landscape and materials, as built on 2026-12-30.
7. **The realism system:** a guide, auto-detail, a look command and review (below). Claude iterates build → review →
   fix until the findings are clear.
8. **Request tracking:** `set_brief` turns the request into a checklist; review reports evidence for each item.
9. **Outputs**, all in `Desktop\AquaFlow\Shows\<Project>\`:
   - the .aquapkg;
   - stills;
   - the engineering: fountain hydraulics through the existing solver; pumps, pipes and the bill of materials; water-park
     documents when there are pools or play equipment;
   - drawings.

## Non-goals (for now)

- Driving the open Studio live. The server works on project files.
- Changing the imported scene's geometry or textures.
- Videos, unless asked for. Stills are the way to check.
- Access from other machines, cloud hosting.

## Anti-goals (failure even if it "works")

- Calling it realistic without having rendered and looked at it.
- Water that could not be:
  - jets landing outside their basin, or on paths, seats or buildings;
  - nozzles above the water or buried in the floor;
  - rivers running uphill or floating over the bed;
  - falls with nothing to land in.
- Lights a designer would not use:
  - fixtures floating in the air or inside walls;
  - beams aimed at nothing;
  - underwater lights without water over them;
  - a night scene left dark, or a day scene washed in coloured light.
- A scene that looks unfinished round the water: no coping, no edge, a basin with a bare floor.
- Touching the user's files. Never overwrite the imported model or a package that existed before the session. Never
  touch the Bellagio practice files.
- Hanging or very slow tools. A draft still should take about 20 s or less; long jobs report progress and can be
  cancelled.

## Constraints

- Windows 11, Node 26, headless Microsoft Edge through `playwright-core`, as `render/tools/shoot.mjs` does.
- Local only, over stdio. No network calls; personal data stays on the machine.
- **Reuse the existing code; do not fork it.**
  - Project editing uses the frontend modules: zipStore, showModel, fixtures, basins, waterRivers/Falls/Flow,
    lightDesign, autoShow, the waterPark modules.
  - Model import and rendering run in a hidden browser page, because they need a DOM and WebGL.
  - Hydraulics use the backend solver where the Studio does.
- Never test GUIs visibly.
- The MCP SDK (`@modelcontextprotocol/sdk`) is a new dependency; installing it needs the internet once.

## Approaches considered

### How Claude reaches AquaFlow

| Approach | Trade-off |
|---|---|
| **A. File-based server (chosen):** one open project in memory, edited with the frontend modules, saved as .aquapkg | Works without the Studio and reuses everything; the user opens the result. |
| B. Live Studio bridge: a listener inside the Studio | You watch it happen, but needs the Studio open and new IPC. Deferred. |
| C. Claude writes and runs build scripts | Flexible, but no guard rails, and Claude Desktop cannot run them. Rejected. |

### How realism is achieved

| Approach | Trade-off |
|---|---|
| Guidance only | Claude may forget whole categories (pairing lights, wet stone, mist). |
| Automatic detail only | Consistent, but generic and blind to the request. |
| **Guide + auto-detail + review loop (chosen)** | The guide steers, auto-detail fills the routine, review catches what is wrong or missing, in pictures and checks. |

### How water meets the imported scene

**Chosen: the model is the scene and AquaFlow adds water to it.**
- **Basins:** a water surface at a level, filling a hollow of the model (found by the site probe) or an outline Claude
  draws, where the model has a basin, pond, channel or lake.
- **Rivers:** laid over the model's own bed, as the Studio already does (`waterRivers.js`: "an imported model with its
  stones, or bare ground").
- **Pools on flat ground:** where the model has none and the user asks for one, AquaFlow places a raised basin (a
  coped shape with water). It does not dig into the model.

## The design

### Parts

- **`aquaflow/tools/aquaflow-mcp/`**: the server (Node, ESM, stdio).
  - Registered in Claude Code (`claude mcp add`) and Claude Desktop (`claude_desktop_config.json`).
  - Starts fast; heavy parts start on first use.
- **Project engine:** frontend modules loaded in-process (vite-node runner on the frontend root). It holds the project
  and edits it.
- **Browser worker:** one headless Edge on a Vite server the MCP server starts and stops on a free port:
  - an import page (`modelImport.js`) for the scene;
  - the Render app (`window.__afr`) for stills.
- **Scene probe**, from the imported model:
  - the bounding box;
  - a height grid of the top surfaces (raycast down);
  - hollows: closed low areas with their rim level and volume;
  - water-named meshes;
  - flat zones.
- **Template:** a clean starting package shipped in `tools/aquaflow-mcp/template/`, made from the Studio's new-project
  defaults (fixture library, devices, render defaults, empty show).

### Tools (first version)

**Project**
- `new_project(name, scene_model?)`
- `open_project(path)`
- `save_project(path?)`
- `project_summary()`

**Scene**
- `scene_info()`: size, levels, hollows, water meshes, flat zones, pictures
- `surface_at(x, y)`

**Catalogue**
- `list_catalog(kind)`: nozzles, lights, pumps, valves, play items, library models, material presets
- `describe(id)`: size, flow, height range, beam, power

**Water**
- `add_basin(outline | hollow_id, level, floor_look)`
- `add_nozzles(type, layout{ring|line|arc|grid|path|points}, count, height, on: basin_id)`: valves and pumps follow
  the Studio's rules
- `add_river(path with levels and widths, depth, speed, banks?)`
- `add_fall(lip, level, drop, flow)`
- `add_water_wall(top, level, height)`
- `add_flow(path | spread)`
- `water_look(jet look, mist, wind, collision, wet surfaces)`

**Light**
- `add_lights(kind {underwater|spot|flood|wash|grazer|path|street|glow}, places | pair_with: nozzles, lm, beam,
  colour, aim)`
- `set_look(time_of_day | sky, exposure, haze)`

**Show**
- `make_show(song_path?, duration?, style?)`

**Secondary**
- `place(item, x, y, …)`, `add_pool(outline, use, depth)`, `add_landscape(kind, spec)`, `set_material(target, preset)`

**Realism**
- `realism_guide()`: also a resource
- `auto_detail(scope, level)`

**Check**
- `set_brief(items[])`
- `review(views?)`
- `look_at(camera | view, time, quality)`: one still returned as an image

**Engineering and outputs**
- `engineer()`
- `export_documents(folder?)`
- `render_stills(views, times, quality, size)`

Every placement rests on the scene's surface (or the basin floor or water surface for water items) unless Claude sets a
height.

### The realism guide (water and light first)

**Water**
- Jets land in their basin with margin. A basin is sized for the highest jet in wind: at least about half the jet
  height round it, larger for tall jets.
- Nozzles sit at the water surface or just under it, as the type requires.
- Use real-jet look, mist round tall and foamy jets, and a little wind.
- Collision on; the stone round splash zones is wet.
- Rivers keep falling along their path. Falls land in water and throw white water. Water walls have a trough.

**Light**
- Every nozzle that performs at night has an underwater light under it, matched in colour to the show.
- Scene lights are aimed at something: trees uplit, walls washed or grazed, paths lit by lamps.
- Night is the main look for fountains; blue hour and golden hour suit hero shots.
- White points stay warm on stone and cool on water, unless the brief says otherwise.

**Finish round the water**
- Coping on basins, a floor finish under clear water (tiles, stone, dark render for mirror pools).
- Wet stone where spray reaches; no bare grey surfaces in view.

**Composition**
- An aerial view, eye-level views from where people stand, and a hero shot at the show's best moment.

### auto_detail

Adds what is missing, never removes:
- lights under nozzles that lack them;
- coping and floor finishes on basins;
- wet flags in splash zones;
- mist on tall jets;
- path lamps at night;
- scene uplights on trees near the water;
- for water parks, the detailing from the 2026-12-30 work.

### review

1. Renders the standard views, by day and by night when the show has lights.
2. Runs these checks:

   | Check | What it looks for |
   |---|---|
   | Jet landing | Jets whose landing zone at full height and design wind leaves the basin |
   | Nozzle position | Nozzles not at their proper water level |
   | Underwater lights | Lights without water over them, or nozzles without lights at night |
   | Fixture placement | Fixtures floating or embedded (more than 5 cm off a surface) |
   | Unaimed beams | Beams hitting nothing within 30 m |
   | Rivers | Rivers going uphill or off their bed |
   | Falls | Falls without water below |
   | Show | No show, or channels never used |
   | Brief | Each brief item, with evidence |

3. Returns the pictures and a ranked findings list.

### Brief

- **Measurable checks:** Claude gives each brief item an optional check, for example:
  - a count of a nozzle type or light kind;
  - a basin, river or fall present;
  - a show with a song;
  - a time of day.
- **Evidence:** review reports the evidence for each item.
- **The call:** Claude makes the met, partly met or missing call by looking at the pictures.

### Workflow Claude follows (from the server instructions)

1. **Understand.** Read the request; `set_brief`; `scene_info`. Look at the pictures; find where water can go.
2. **Water.** Basins, rivers, falls; then fountains.
3. **Light.** Lights, then the look.
4. **Detail.** `auto_detail`, then targeted detail by hand.
5. **Show.** `make_show`.
6. **Review and fix.** `review`, then fix the findings. Repeat until no high findings are left and every brief item is
   met.
7. **Deliver.** `engineer`, `export_documents`, `render_stills`, `save_project`. Report with the pictures and anything
   that could not be met, and why.

### Decisions from review (my calls, open to correction)

- **Engineering:**
  - fountain hydraulics through the existing solver and bill of materials, where the Studio uses them;
  - water-park documents only when there are pools or play equipment;
  - sheets with nothing to show are left out.
- **Overwriting:** files that existed before the session are protected. Packages the server made in this session are
  saved over in place.

## Left to the builder

- Exact tool schemas and names, within the list above.
- How the imported scene is stored in the .aquapkg (as the Studio stores imported models).
- The hollow detection method, check thresholds, auto-detail rules in detail.
- The timed show without music: reuse the phrase and pattern library and keep it simple.
- Process lifetime of the browser and the Vite server.
- Tests: unit tests for the engine and the checks; an end-to-end run on a sample textured scene (one exists under
  `aquaflow/samples` or the Shows folder; pick one).
