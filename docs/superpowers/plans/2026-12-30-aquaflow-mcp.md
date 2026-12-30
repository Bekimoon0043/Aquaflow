# AquaFlow MCP Server Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local MCP server through which Claude imports a textured 3D scene, designs realistic fountains, rivers and lights in it (water parks second), checks the result in rendered pictures, and saves an AquaFlow project with its show, engineering and drawings.

**Architecture:**
- A stdio MCP server in `aquaflow/tools/aquaflow-mcp/`. It holds one open project (the `.aquapkg` JSON plus its packaged GLB members) and edits it with the existing frontend modules, loaded in-process through vite-node.
- Work that needs a DOM or WebGL runs in one headless Edge page on a Vite server the MCP server owns:
  - model import (`convertModelFiles`);
  - the scene probe;
  - song analysis (`decodeSong` + `analyzeSamples`);
  - stills (`window.__afr.shot`);
  - PDF printing.
- The realism guide, auto-detail, checks and brief are pure modules over the project, tested without a browser.

**Tech Stack:**

| Part | Technology |
|---|---|
| Runtime | Node 26 (ESM) |
| MCP | `@modelcontextprotocol/sdk` (stdio) |
| Tool schemas | `zod` |
| Module loading | vite-node (frontend's copy) |
| Browser | `playwright-core` with the msedge channel (`PLAYWRIGHT_CORE=C:/Users/user/Documents/aquasculpture/frontend/node_modules/playwright-core`) |
| Tests | vitest (frontend's copy) |
| 3D | three.js (frontend's copy) |

**Spec:** `docs/superpowers/specs/2026-12-30-aquaflow-mcp-design.md`

**Reference scripts the implementer should read first:**

| Script | What it shows |
|---|---|
| `aquaflow/frontend/scripts/build-riverpark.mjs` | GLB packaging (`glbAsset`, `lowest`), fixtures with paired lights, rivers, falls and walls, `streetLamps`, views |
| `aquaflow/frontend/scripts/build-grand-lake.mjs` | Nozzles, valves and pumps (`getDefaultEngineering`, `nozzleAt`), the music show (`designGroups`, `buildSiteModel`, `bestOf`, `measureShow`), musicCache layout |
| `aquaflow/frontend/scripts/build-water-park.mjs` | Play equipment, pools, landscape, look |
| `aquaflow/frontend/scripts/import-model.mjs` | `convertModelFiles` in a page |
| `aquaflow/render/tools/shoot.mjs` | Stills through `window.__afr` |
| `aquaflow/frontend/scripts/water-park-docs.mjs` | Engineering documents |

## Global Constraints

**Platform and environment**
- Windows 11, Node 26. Local only, over stdio. The server makes no network calls except to `127.0.0.1`.
- Every browser is headless (`chromium.launch({ channel: "msedge", headless: true })`). Nothing opens on the user's desktop.
- stdout carries only MCP JSON-RPC. All logging goes to stderr, and Vite runs with `logLevel: "silent"` or a stderr logger.

**Code and dependencies**
- Reuse the frontend and render modules by import. Do not copy their code into the server.
- The only new dependencies are `@modelcontextprotocol/sdk` and `zod` in `tools/aquaflow-mcp/package.json`. vite, vite-node, vitest and three come from `aquaflow/frontend/node_modules`.

**Coordinates and projects**
- Plan coordinates: x across, plan y = world z, heights in metres.
- Projects are saved with `engineering.params.siteOrigin = true`, so plan coordinates are world coordinates (no centre shift).

**Files**
- Outputs go to `C:\Users\user\Desktop\AquaFlow\Shows\<Project>\`.
- Never overwrite the imported model, or a file that existed before the server started. Never touch any path containing `Bellagio`.
- A package the server created in this session may be saved over.

**Rendering and timing**
- Stills only; no video tool.
- A draft still targets 20 s or less. Every tool call has a timeout: 120 s by default, 600 s for `make_show` and `export_documents`.

## Review Focus

1. **Scene units and up axis.** A SketchUp model in inches, a Rhino model in mm and a Z-up FBX must all come out at real size, Y-up. `import_scene` reads the import report's unit guess, and `scene_info` reports the size so Claude can spot a 100× error.
   - Test (Task 3): importing an OBJ of a 1000 × 1000 mm square with `unit: "mm"` gives a 1 × 1 m scene.
2. **A scene with no hollow and no water mesh.** `scene_info` returns an empty `hollows` list and the flat zones; `add_basin` with an outline still works. It must not throw.
   - Test (Task 3): the hollow finder on a flat grid returns `[]`.
3. **Jets taller than their basin allows.** Review flags them; `add_nozzles` places them but returns a warning.
   - Test (Task 4): a 20 m jet in a 6 m basin produces the warning `"jet-landing"`.
4. **`make_show` without a song or with an unreadable file.** No song gives a timed show. An unreadable file returns a clear error naming the file and does not change the project.
   - Test (Task 6).
5. **Stopping cleanly.** When Claude disconnects (stdin closes), the server closes Edge and the Vite server and exits, so no orphan processes are left.
   - Test (Task 2): after `shutdown()`, the port no longer answers and the browser's process has exited.

---

## File Structure

`aquaflow/tools/aquaflow-mcp/`

| File | Responsibility |
|---|---|
| `package.json` | name `aquaflow-mcp`, type module, deps sdk + zod, scripts `start`, `test` |
| `vitest.config.mjs` | root `.`, `server.fs.allow` the frontend and render folders, `resolve.dedupe: ["three"]` |
| `bin/aquaflow-mcp.mjs` | Entry: a vite-node runner with root `../../frontend`, which executes `src/server.mjs` |
| `src/server.mjs` | MCP server: tools, resources, instructions; maps tool calls to the modules below |
| `src/project.mjs` | `ProjectStore`: new, open, save, summary, protected paths, GLB members |
| `src/browser.mjs` | `Browser`: the Vite server and Edge page lifecycle; `importModel`, `probe`, `analyzeSong`, `still`, `pdf` |
| `src/probe-page.js` | Runs in the page: loads the scene GLB, raycasts the height grid, finds water-named meshes |
| `src/hollows.mjs` | Pure: hollows and flat zones from a height grid |
| `src/scene.mjs` | Scene import into the project, `sceneInfo`, `surfaceAt` |
| `src/water.mjs` | Basins, nozzle layouts (with valves, pumps and paired lights), rivers, falls, walls, flows, water look |
| `src/light.mjs` | Scene lights, street lamps, glows, `setLook` |
| `src/show.mjs` | `makeShow` (song or timed), play program for water parks |
| `src/park.mjs` | Water-park equipment, pools, landscape, materials (the secondary tools) |
| `src/realism/guide.md` | The realism guide text, from the spec |
| `src/realism/autoDetail.mjs` | Pure: what to add |
| `src/realism/checks.mjs` | Pure: findings |
| `src/realism/brief.mjs` | Pure: the brief and its evidence |
| `src/review.mjs` | Standard views, stills and checks, returned together |
| `src/outputs.mjs` | `engineer`, `exportDocuments`, `renderStills` |
| `template/template.aquapkg` | Clean starting package |
| `template/make-template.mjs` | Builds `template.aquapkg` |
| `README.md` | Install, registration, tool list |
| `test/*.test.mjs` | One file per module above, plus `e2e.test.mjs` |

Repository changes outside the folder:
- `aquaflow/render/README.md`: a pointer to the MCP README.
- `CURRENT_STATUS.md`: the session entry.

---

### Task 1: Package, template and project store

**Files:**
- Create: `package.json`, `vitest.config.mjs`, `template/make-template.mjs`, `template/template.aquapkg`, `src/project.mjs`
- Test: `test/project.test.mjs`

**Interfaces:**
- Produces `class ProjectStore` with:
  - `newProject({ name, dir? }) → { path, name }`
  - `open(path) → { path, name }`
  - `save(path?) → { path, bytes }`
  - `summary() → { name, path, counts: { fixtures, nozzles, lights, basins, waterFeatures, siteModels, clips }, look, saved: boolean }`
  - `get eng()` (the `engineering` object)
  - `get proj()`
  - `addMember(name, bytes)`, `member(name) → Uint8Array|null`
  - `markDirty()`
- Produces `isProtected(path, store) → boolean`: true when the file existed before the store's `startedAt` and the store did not create it, or when the path contains `Bellagio`.

- [ ] **Step 1: Write `template/make-template.mjs`.** It reads `C:/Users/user/Desktop/AquaFlow/Shows/Water Park/Water_Park.aquapkg` and keeps its fixture library, devices and render defaults. It sets:
  - `engineering`: `{ name, projectName, basins: [], fixtures: [], groups: [], site_models: [], site_surfaces: [], water_features: [], params: { units: "m", siteOrigin: true }, blank_site: true, geometry: null }`;
  - `programmer.studio = readStudio({})`;
  - `timelineTracks = []`;
  - `renderStudio = { version: 1, views: [], streetLamps: [], pictures: [], glows: [], look: { sky: "night", jetLook: "real", collide: true } }`.

  It writes `template/template.aquapkg`. Run it with `npx vite-node --root ../../frontend template/make-template.mjs`, then commit the result.
- [ ] **Step 2: Write the failing tests:**
  - `newProject({ name: "Test" })` then `save()` writes `<dir>/Test/Test.aquapkg`;
  - `open()` of that path returns name `"Test"` and `eng.params.siteOrigin === true`;
  - saving again over the same path succeeds (created this session);
  - `save(existingFileFromBefore)` throws `/protected/`;
  - a path containing `Bellagio` throws `/protected/`;
  - `addMember("models/a.glb", bytes)` round-trips through `save` and `open`.
- [ ] **Step 3: Run** `../../frontend/node_modules/.bin/vitest run test/project.test.mjs`. Expected: FAIL (module missing).
- [ ] **Step 4: Implement `src/project.mjs`.** Use `readZip`, `zipText` and `createZip` from `frontend/src/project/zipStore.js`. The default `dir` is `C:/Users/user/Desktop/AquaFlow/Shows`. Write `manifest.json` from `proj.assetManifest`, as the build scripts do.
- [ ] **Step 5: Run the tests.** Expected: PASS.
- [ ] **Step 6: Commit** `tools/aquaflow-mcp` ("aquaflow-mcp: package, template, project store").

### Task 2: Browser worker

**Files:**
- Create: `src/browser.mjs`
- Test: `test/browser.test.mjs` (skipped when Edge is missing: `it.skipIf(!hasEdge)`)

**Interfaces:**
- Produces `class Browser` with:
  - `start()`: lazy, and idempotent;
  - `shutdown()`;
  - `importModel(files: {name, bytes}[], opt: { unit?, zUp? }) → { glb: Uint8Array, report }`;
  - `probe(glb: Uint8Array, opt: { cell }) → ProbeResult` (Task 3 defines `ProbeResult`);
  - `analyzeSong(bytes, name) → analysis`: Studio format, via `musicSync.decodeSong` + `musicAnalysis.analyzeSamples`;
  - `still(projectBytes, shots: {name, t, camera?, quality, width, height, look?}[]) → { name, png: Uint8Array, ms }[]`;
  - `pdf(html: string, { width: "841mm", height: "594mm" }) → Uint8Array`.
- The Vite server is `createServer({ configFile: "aquaflow/render/vite.config.mjs", root: "aquaflow/frontend", server: { port: 0, hmr: false }, logLevel: "silent" })`. The page route intercepts `**/__project` as in `shoot.mjs`.

- [ ] **Step 1: Write the failing tests:**
  - `still()` of the template project returns one PNG over 10 kB;
  - `importModel()` of `test/fixtures/square.obj` (a 1000 × 1000 mm quad) with `{ unit: "mm" }` returns a GLB, and its POSITION accessor spans 1.0 ± 0.01 in x;
  - after `shutdown()`, fetching the server URL fails;
  - after `shutdown()`, `browser.process()` has an exit code.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement `src/browser.mjs`.**
  - Page functions are passed to `page.evaluate` and import modules with `import("/@fs/<abs path>")`, as `import-model.mjs` does.
  - Large byte arrays cross as base64.
  - Register `process.on("exit")` and handle stdin `end` in `server.mjs` (Task 10).
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 3: Scene import and probe

**Files:**
- Create: `src/probe-page.js`, `src/hollows.mjs`, `src/scene.mjs`
- Test: `test/hollows.test.mjs`, `test/scene.test.mjs`

**Interfaces:**
- Produces:
  - `findHollows(grid: { nx, ny, x0, y0, cell, h: Float32Array }, { minArea = 4, minDepth = 0.15 }) → { id, outline: {x,y}[], rim, floor, areaM2, volumeM3 }[]`;
  - `flatZones(grid, { maxSlope = 0.03, minArea = 25 }) → { outline, level, areaM2 }[]`.
- `ProbeResult` is `{ box: { min: [x,y,z], max }, grid, waterMeshes: { name, material, box, topY }[] }`.
- `scene.mjs` produces:
  - `importScene(store, browser, files, opt) → { assetId, nodeId, size: [x,y,z], unitsNote }`;
  - `sceneInfo(store, browser) → { size, box, levels: { min, max, typical }, hollows, flatZones, waterMeshes, pictures: { name, png }[] }`;
  - `surfaceAt(store, x, y) → number|null`, read from the cached grid (bilinear).

- [ ] **Step 1: Write the failing hollow tests:**
  - a 40 × 40 grid with a 10 × 10 pit 0.8 m deep gives one hollow, `areaM2 ≈ 100 ± 10`, `rim ≈ 0`, `floor ≈ -0.8`;
  - a flat grid gives `[]` and one flat zone (Review Focus 2);
  - a tilted plane with slope 0.1 gives no flat zone.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement `findHollows`.** This is a priority-flood fill (Barnes 2014):

  ```
  filled = priority-flood(h)            // each cell raised to its spill level
  depth  = filled - h
  label connected cells with depth > minDepth; per label:
    rim = the label's filled level; floor = min h; area = n·cell²; volume = Σ depth·cell²
    outline = the boundary of the label's cells (marching squares at 0.5)
  keep those with area ≥ minArea
  ```

  `flatZones`: label the cells whose finite-difference slope is ≤ maxSlope, keep labels of at least minArea, and outline them in the same way.
- [ ] **Step 4: Run the hollow tests.** Expected: PASS.
- [ ] **Step 5: Implement `probe-page.js`.**
  - Load the GLB with `GLTFLoader`.
  - The grid: the cell is `max(0.5, longest side / 400)`. Ray from above each cell; the highest hit is `h`.
  - Water meshes: those whose node or material name matches `/water|pool|basin|pond|river|lake|fountain/i`.
- [ ] **Step 6: Implement `importScene`.**
  - Package the GLB exactly as `glbAsset` in `build-riverpark.mjs` does.
  - Add a locked site model with `transform.position.y = lowest(glb)`.
  - Cache the probe on the store: `store.cache.probe`.
- [ ] **Step 7: Implement `sceneInfo`.** Pictures are:
  - top-down: an orthographic-like view, fov 20 from high up;
  - four obliques at 35° elevation;
  - one night oblique.

  All draft quality, 960 × 540.
- [ ] **Step 8: Write and run `test/scene.test.mjs` (Edge required):**
  - importing `test/fixtures/square.obj` with `unit: "mm"` gives `size[0] ≈ 1` (Review Focus 1);
  - `surfaceAt(0, 0)` is a number.

  Expected: PASS.
- [ ] **Step 9: Commit.**

### Task 4: Water

**Files:**
- Create: `src/water.mjs`
- Test: `test/water.test.mjs`

**Interfaces:**
- Consumes `ProjectStore`, `surfaceAt`, `findHollows` output (by `id` from `store.cache.hollows`).
- Produces:
  - `addBasin(store, { outline?: {x,y}[], hollowId?, level?, floor?: "tiles"|"stone"|"dark"|"natural", name? }) → { id, level, areaM2 }`. With a `hollowId`, the outline and level come from the hollow (level = rim − 0.05).
  - `addNozzles(store, { type, layout: { kind: "ring"|"line"|"arc"|"grid"|"path"|"points", ... }, count, heightM, basinId, light?: string|false, valves?: "each"|"group"|"none", pump?: "shared"|"each" }) → { ids, warnings: { code, message }[] }`:
    - the layout parameters are: ring `{cx, cy, r, start?}`, line `{from:{x,y}, to}`, arc `{cx, cy, r, from, to}` (degrees), grid `{cx, cy, nx, ny, dx, dy}`, path `{points}`, points `{points}`;
    - fixtures are built like `build-grand-lake.mjs` (`getDefaultEngineering(type)`, `jetHeightM`, a solenoid per nozzle when `valves: "each"`, pumps by group);
    - a paired light (`engineering.pairedNozzleId`) uses type `light` or `"light_uw_rgb_36w"`, at `z = level − 0.15`;
    - nozzle `z` = the basin level;
    - warning `"jet-landing"` when `jetLandingRadius(heightM) > distance to the basin edge`.
  - `jetLandingRadius(heightM, windMs = 3) → number`: `0.25 * heightM + 0.12 * windMs * Math.sqrt(heightM)`. This is the guide's rule; it must agree with the checks in Task 8.
  - `addRiver(store, { path: {x,y,width,level?}[], depth, speed, banks?, flow? }) → { id, warnings }`: a missing level comes from `surfaceAt + 0.05`. Levels are made non-increasing with `waterRivers.clampLevels`; the warning `"uphill"` is raised when it had to change one by more than 0.2 m.
  - `addFall(store, { lip, level, drop, flow, style? })`, `addWaterWall(store, { top, level, height, flow })` and `addFlow(store, { shape, path|center, ... })`, each returning `{ id }`, in the `water_features` formats shown in `riverpark-plan.mjs`.
  - `waterLook(store, { jetLook?, mist?, wind?, collide?, wet?: { surfaceIds?, splashZones?: true } })`: writes `renderStudio.look`. `splashZones: true` adds `waterFlow` or wet surfaces under every jet's landing ring.

- [ ] **Step 1: Write the failing tests:**
  - `addBasin` with a rectangle outline at level 0 gives one basin with `areaM2 = 200`;
  - `addNozzles` ring of 12 at r 4 gives 12 nozzles, 12 lights (each `pairedNozzleId` set), 12 valves, ≥ 1 pump, all `z` at the basin level;
  - a 20 m `"nozzle_comet_jet_dn25"` in a 6 × 6 m basin returns warning code `"jet-landing"` (Review Focus 3);
  - `addRiver` with levels `[0, 0.5]` (uphill) returns warning `"uphill"` and stored levels that do not increase;
  - `addFall` stores `{ type: "fall", lip, level, drop, flow }`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement `src/water.mjs`.** Read the fixture types from `getFixtureType`. Reject an unknown type with an error that lists the nozzle types in the library.
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 5: Light and look

**Files:**
- Create: `src/light.mjs`
- Test: `test/light.test.mjs`

**Interfaces:**
- Produces:
  - `addLights(store, { kind: "underwater"|"spot"|"flood"|"wash"|"grazer"|"path"|"street"|"glow", points?: {x,y,z?}[], along?: {x,y}[], spacing?, pairWith?: string[], target?: {x,y,z}, lm?, beamDeg?, color?, colorTempK? }) → { ids, warnings }`, where each kind maps to:

    | Kind | Becomes |
    |---|---|
    | underwater | `light_uw_rgb_36w` fixtures |
    | spot, flood | `light_spot_100w`, `light_spot_50w` with an aim from `target` |
    | wash, grazer | `light_linear_rgbw_1m` |
    | path, street | `renderStudio.streetLamps` entries `{x, y: surface + 4.5 (street) or 0.9 (path), z, range, rgb}` |
    | glow | `renderStudio.glows` |

    Fixtures rest on `surfaceAt` unless `z` is given.
  - Warning `"unaimed"` when a spot has no target, or its target is more than 30 m away.
  - `setLook(store, { time?: "night"|"blue-hour"|"golden"|"day"|"overcast", exposure?, haze?, sky? })`, with this mapping:

    | time | sky | daylight | exposure |
    |---|---|---|---|
    | night | `"night"` | false | 1.0 |
    | blue-hour | `"night"` | false | 1.25; haze 0.2 |
    | golden | `"golden"` | true | — |
    | day | `"sunny"` | true | — |
    | overcast | `"overcast"` | true | — |

    It writes `renderStudio.look` and `render.renderStudio.look`.

- [ ] **Step 1: Write the failing tests:**
  - `addLights({ kind: "street", along: [{x:0,y:0},{x:20,y:0}], spacing: 10 })` adds 3 street lamps;
  - `addLights({ kind: "spot", points: [{x:0,y:0}] })` returns `"unaimed"`;
  - `setLook({ time: "golden" })` sets `look.sky === "golden"`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 6: Show

**Files:**
- Create: `src/show.mjs`
- Test: `test/show.test.mjs`

**Interfaces:**
- Consumes `Browser.analyzeSong`.
- Produces `makeShow(store, browser, { songPath?, durationS = 180, style?: "calm"|"lively"|"grand", seed = 0 }) → { durationS, clips, sections, metrics, song: name|null }`:
  - **With a song:** read the bytes and run `browser.analyzeSong`. Then follow `build-grand-lake.mjs` from `inventory` and `designGroups` through `bestOf(studio, ctx, { n: 4 })`, `compileStudio` and `measureShow`. Write `timelineTracks`, the `programmer` (musicCache, audioFileReference with the song's absolute path), the `show`, and an `assetManifest` audio entry.
  - **Without a song:** `timedAnalysis(durationS, style)`, then the same pipeline with no audio:

    ```
    bpm = { calm: 84, lively: 124, grand: 100 }[style]
    beats every 60/bpm s; bars of 4; sections every 8 bars named from SECTION_NAMES in order
    intro, verse, build, drop, verse, build, drop, outro (cycled to fit)
    energy per bar: intro 0.3, verse 0.45, build rising 0.5 to 0.85, drop 1.0, outro falling to 0.2
    ```

    Return it in the same shape `analyzeSamples` returns: `{ bpm, beats, bars, sections, energy, duration }`. Match the field names to `musicAnalysis.js`.
  - **Water parks:** when the project has play fixtures and no nozzles, use `playProgram(fixtures, { duration })` instead.
  - **Unreadable song:** an unreadable or undecodable `songPath` throws `Error("Cannot read the song <path>: <reason>")` before any project change (Review Focus 4).

- [ ] **Step 1: Write the failing tests** (on a project with a ring of 8 nozzles from Task 4):
  - `makeShow({})` gives `clips > 0` and `durationS === 180`;
  - `timedAnalysis(60, "lively").bpm === 124`, with sections covering 0–60 s;
  - `makeShow({ songPath: "nope.mp3" })` throws `/Cannot read the song/`, and `store.summary().counts.clips` is unchanged.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5:** add the Edge-only test: a 20 s WAV generated in the test (a 120 BPM click) gives `bpm` within 115–125.
- [ ] **Step 6: Commit.**

### Task 7: Water-park tools (secondary)

**Files:**
- Create: `src/park.mjs`
- Test: `test/park.test.mjs`

**Interfaces:**
- Produces:
  - `place(store, { item, x, y, turn?, scale?, colors?, power?, h? })`: `item` is a play catalogue id (`PLAY_ITEM_BY_ID`) or a library asset id (`venue:*`). It rests on `surfaceAt` unless `h` is given. Rotation is in degrees, `rotation.y = -turn`.
  - `remove(store, id)`, `move(store, id, { x?, y?, turn?, h? })`.
  - `addPool(store, { outline, use, depth?, shallow?, deep?, waves? }) → { id }`, with basin fields as in `build-water-park.mjs`.
  - `addLandscape(store, { kind, spec, x?, y? }) → { id }`: `landscape` props, as in `build-water-park.mjs`.
  - `setMaterial(store, { target: nodeId|surfaceId, preset?, material? })`, using `PRESET_BY_ID`.
  - `listCatalog(kind)`: kind is one of `"nozzles"|"lights"|"pumps"|"valves"|"play"|"library"|"materials"|"landscape"`; each entry is `{ id, name, summary }`.
  - `describe(id) → object`.

- [ ] **Step 1: Write the failing tests:**
  - `place({ item: "rain_mushroom", x: 0, y: 0, turn: 90 })` stores `rotation.y === -90`;
  - `listCatalog("nozzles")` includes `"nozzle_comet_jet_dn25"`;
  - `listCatalog("play")` includes `"tube_slide"`;
  - `setMaterial` with preset `"timber-deck"` stores `finish: "timber"`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 8: Realism: guide, auto-detail, checks, brief

**Files:**
- Create: `src/realism/guide.md`, `src/realism/autoDetail.mjs`, `src/realism/checks.mjs`, `src/realism/brief.mjs`
- Test: `test/realism.test.mjs`

**Interfaces:**
- Produces:
  - `checks(store) → { code, level: "high"|"medium"|"low", message, ids, at?: {x,y} }[]`. Codes, with the spec's rules:

    | Code | Level | Rule |
    |---|---|---|
    | `jet-landing` | high | Uses `jetLandingRadius` from Task 4 |
    | `nozzle-level` | high | Nozzle z differs from its basin level by more than 0.3 m |
    | `light-dry` | high | An underwater light outside every basin, or above its level |
    | `night-unlit` | high | A night look with a performing nozzle that has no paired light |
    | `floating` | medium | A fixture or model more than 0.05 m off `surfaceAt` or the basin floor/level |
    | `unaimed` | medium | |
    | `uphill` | high | |
    | `fall-dry` | high | No basin or river under the fall's landing line, within 1 m |
    | `no-show` | medium | No clips |
    | `bare-basin` | low | A basin without a floor finish, or with no coping model or surface on its edge |
    | `day-coloured` | low | A day look with saturated light colours on over 50 % of the lights |

  - `autoDetail(store, { scope?: "all"|{outline}, level: "light"|"normal"|"rich" }) → { added: { kind, ids }[] }`. It adds only what is missing, never removes:
    - paired underwater lights for unlit nozzles (all levels);
    - a basin floor finish and a coping surface 0.4 m wide (all levels);
    - wet splash zones (normal and up);
    - mist on jets of 8 m or more, via `waterLook` (normal and up);
    - street lamps every 12 m along path or road landscape, when the look is night (normal and up);
    - uplights on library trees within 15 m of water (rich).
  - `setBrief(store, items: { text, check?: { kind: "count", of: string, min: number } | { kind: "present", of: "basin"|"river"|"fall"|"wall"|"show"|"song" } | { kind: "look", time } }[])`, stored in `engineering.mcp_brief`.
  - `briefStatus(store) → { text, evidence: string, pass: boolean|null }[]`. `count.of` matches a fixture type prefix, a light kind, a play item or a library asset id.
  - `guideText() → string` (the contents of `guide.md`).

- [ ] **Step 1: Write `guide.md`.** Copy the spec's "The realism guide" section and "Workflow Claude follows", word for word, as its content.
- [ ] **Step 2: Write the failing tests:**
  - a night project with 4 nozzles and no lights gives `night-unlit` (high);
  - after `autoDetail({ level: "normal" })` the same check has no `night-unlit`, and 4 paired lights exist;
  - a light at z 0.5 above level 0 gives `light-dry`;
  - `setBrief([{ text: "12 jets", check: { kind: "count", of: "nozzle_", min: 12 } }])` on 8 nozzles gives `pass === false` with evidence `"8 of 12"`;
  - `autoDetail` never removes ids that existed before.
- [ ] **Step 3: Run them.** Expected: FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run them.** Expected: PASS.
- [ ] **Step 6: Commit.**

### Task 9: Review and outputs

**Files:**
- Create: `src/review.mjs`, `src/outputs.mjs`
- Test: `test/outputs.test.mjs`

**Interfaces:**
- Produces:
  - `standardViews(store) → camera[]`, framing the bounding box of the water and the lights:
    - aerial;
    - four obliques at 30°;
    - one eye-level view (1.65 m) per basin or river, looking at its centre from 1.5× its radius.
  - `review(store, browser, { views?, quality = "draft", night?: boolean }) → { findings: checks(), brief: briefStatus(), pictures: { name, png }[] }`. It renders at the show time of highest energy. When there are lights, it adds night pictures (a day look gets one extra night aerial).
  - `engineer(store) → { summary: [label, value][], checks, source: "backend"|"local" }`:
    1. **Backend.** If `GET http://127.0.0.1:<port>/api/health` answers within 1 s, POST `buildHydraulicPreviewPayload(...)` to `/api/hydraulics/preview-physics`. Read the port and base path from `frontend/src/config.js`.
    2. **Otherwise local:** `waterParkDesign(eng)` (it covers basins, pumps and zones) plus `generateBOM(fixtures)`.
  - `exportDocuments(store, browser, dir?) → { files: string[] }`: drawings HTML, PDF (`browser.pdf`), report HTML, cost CSV and BOM CSV, written to `<project dir>/Engineering/`. Skip the drawing sheets whose sections are empty.
  - `renderStills(store, browser, { views?: (string|camera)[], times?: number[], quality?: "draft"|"good"|"high", width = 1600, height = 900 }) → { files }`, written to `<project dir>/Pictures/`.

- [ ] **Step 1: Write the failing tests:**
  - `standardViews` of a project with one basin gives 6 views;
  - `engineer` with no backend gives `source === "local"` and a non-empty summary;
  - `exportDocuments` writes the PDF and the CSV (Edge required).
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 10: MCP server, registration, docs

**Files:**
- Create: `bin/aquaflow-mcp.mjs`, `src/server.mjs`, `README.md`
- Modify: `aquaflow/render/README.md` (one pointer line)
- Test: `test/server.test.mjs`

**Interfaces:**
- The tools, with zod schemas mirroring Tasks 1–9:

  | Group | Tools |
  |---|---|
  | Project | `new_project`, `open_project`, `save_project`, `project_summary` |
  | Scene | `import_scene` (`{ files: string[], unit?, z_up? }`), `scene_info`, `surface_at` |
  | Catalogue | `list_catalog`, `describe` |
  | Water | `add_basin`, `add_nozzles`, `add_river`, `add_fall`, `add_water_wall`, `add_flow`, `water_look` |
  | Light | `add_lights`, `set_look` |
  | Show | `make_show` |
  | Secondary | `place`, `move`, `remove`, `add_pool`, `add_landscape`, `set_material` |
  | Realism | `realism_guide`, `auto_detail` |
  | Check | `set_brief`, `review`, `look_at` (`{ camera?: {position, target, fov} \| view?: string, time?, quality? }`) |
  | Outputs | `engineer`, `export_documents`, `render_stills` |

- Results are text JSON, plus `{ type: "image", data: base64, mimeType: "image/png" }` items for pictures. Pictures are scaled to 960 px wide in the result; the files on disk stay full size.
- `instructions`: the workflow section of `guide.md` plus one line: "Read realism_guide before building."
- Resource: `aquaflow://realism-guide`.

- [ ] **Step 1: Write the failing test.** Using the SDK `Client` over `StdioClientTransport` (command `node bin/aquaflow-mcp.mjs`):
  - `listTools()` contains all names above;
  - `new_project` then `project_summary` returns name and counts;
  - closing the client ends the server process within 5 s (Review Focus 5).
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement `bin/aquaflow-mcp.mjs`.** Create a vite-node `ViteNodeServer` and `ViteNodeRunner` on a Vite server with root `aquaflow/frontend`, `logLevel: "silent"`, `server.hmr: false`, `server.middlewareMode: true`. Run `src/server.mjs`.
- [ ] **Step 4: Implement `src/server.mjs`:**
  - one `ProjectStore`, and one lazy `Browser`;
  - a per-tool timeout;
  - errors returned as `isError` results with the message;
  - on stdin end, `browser.shutdown()` then `process.exit(0)`.
- [ ] **Step 5: Run the test.** Expected: PASS.
- [ ] **Step 6: Register the server:**
  - `claude mcp add aquaflow --scope user -- node "C:/Users/user/Documents/aquaflow/aquaflow/tools/aquaflow-mcp/bin/aquaflow-mcp.mjs"`;
  - add the same command to `%APPDATA%/Claude/claude_desktop_config.json` under `mcpServers.aquaflow`, with `env.PLAYWRIGHT_CORE` set. Keep the file's other entries.
- [ ] **Step 7: Write `README.md`.** Cover what it does, install (`npm install` in the folder), the registration lines, the tool table, where outputs go, and the limits. Add a pointer line in `render/README.md`.
- [ ] **Step 8: Commit.**

### Task 11: End-to-end on a real textured scene

**Files:**
- Test: `test/e2e.test.mjs`

- [ ] **Step 1: Find a textured scene.** Extract the packaged site GLB (`role: "site_model"`) from an existing package under `C:/Users/user/Desktop/AquaFlow/Shows/` that has one, for example the River Park or Feature Pool packages, into `test/fixtures/scene.glb`. Do not modify the source package.
- [ ] **Step 2: Write the e2e test.** Through the MCP client:
  1. `new_project` "MCP E2E";
  2. `set_brief` (a ring of 12 jets, lit at night, a fall, a show);
  3. `import_scene`;
  4. `scene_info` (assert pictures ≥ 5);
  5. `add_basin` on the largest flat zone or hollow;
  6. `add_nozzles` ring 12;
  7. `add_fall`;
  8. `set_look` night;
  9. `auto_detail` normal;
  10. `make_show` with no song, 60 s;
  11. `review` (assert no high findings, all brief items pass);
  12. `export_documents`;
  13. `render_stills` (3 views);
  14. `save_project`.

  Assert that every file exists.
- [ ] **Step 3: Run it.** Expected: PASS. Look at the review pictures and the stills by eye. Fix what looks wrong (water outside the basin, dark scene, floating lights), then run it again.
- [ ] **Step 4: Run the full test folder and the frontend water-park and preview suites.** Expected: all PASS.
- [ ] **Step 5: Final steps:**
  - commit only `tools/aquaflow-mcp/`, `render/README.md` and the docs;
  - update `CURRENT_STATUS.md` (partial staging; Kimi's part stays out);
  - push origin main.
