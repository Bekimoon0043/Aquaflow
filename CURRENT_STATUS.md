# AquaFlow Studio — Current Status

## 2027-01-01 — F1 "Utubaa" show, 109 short patterns; leaning jets start clean (Studio 1.2.133)

- **Asked:** the crossed sticks were hard to see; S4 over 10 m; S1 5 m with a 60 degree cone; more play with light; no long patterns.
- **Made:** the score in `frontend/scripts/build-utubaa-f1.mjs` is new: 109 patterns, one bar (3.08 s) each, five of them two bars. Crossed sticks use 8 and then 6 jets in one row. S4 12 m, S1 5 m and 60 degrees in full. Blast times are unchanged, so the song with blasts is still right. The script leaves out stored levels that lie on a straight line (smaller file).
- **Studio 1.2.133:** a swinging jet that starts while it leans no longer draws a line from its tip back to the nozzle (`EasyScene.js`).
- **Verified:** 3,108 frontend tests; stills of all 109 patterns; the packaged 1.2.133 opened the show on a hidden desktop and played its first 20 s. Backend tests not run (backend unchanged). No new unit test for the jet fix.
- **Delivered:** show, pictures and beat sheet in `outputs/F1_Pool_Fountain_Design/` (not in git); `Desktop\AquaFlow\Installers\AquaFlowSetup-1.2.133.exe`, unsigned, not installed, not on the update server.
- **Open:** pumps for S4 at 12 m and S1 at 5 m; the centre blasts fire again after 6.15 s, the data sheet says 25 s.

## 2027-01-01 — F1 "Utubaa" music show, 45 patterns; variation nozzle draws leaf and ball (Studio 1.2.132)

- **Asked:** a show for the wider F1 pool on "Utubaa / Sherere" with the blast sound in it. Then, after the client's own film of the pool: rainbows and S1 as in that film, the infinity loop always as one sign, no pattern under 7 m, all five centre blasts together.
- **Made:** `frontend/scripts/build-utubaa-f1.mjs` (the show) and `mix-utubaa-blasts.py` (blast sound in the song). Rainbows keep running: centre arch 18 m, side pair 9 m, outer pair 7 m. S1 goes column, leaf, ball round the ring. 168 edge lamps added; all six rainbow nozzles moved. Show, pictures and beat sheet: `outputs/F1_Pool_Fountain_Design/` (not in git).
- **Studio 1.2.132:**
  - a Vario jet with `engineering.varioBall` keeps each drop's own cone, so an opening cone draws a leaf and then a ball; other Vario shows look as before;
  - fixed a 3D view crash since 1.2.129 (one field used for a colour and for the collision map);
  - a leaning jet that starts no longer draws a line from its tip back to the nozzle.
- **Verified:** 3,108 frontend and 66 desktop tests. Stills of all 45 patterns in the dev build. The packaged 1.2.132 ran on a hidden desktop: engine healthy, show opened, first 45 s played with the S1 leaves visible. Backend tests not run.
- **Delivered:** `Desktop\AquaFlow\Installers\AquaFlowSetup-1.2.132.exe`, unsigned. Not installed; not put on the update server.
- **Not done / limits:**
  - AquaFlow Render does not draw the ball yet, only an opening cone.
  - Centre blasts fire twice 6.15 s apart; the nozzle's data sheet asks 25 s.
  - S1, S2 and S4 are higher than their pumps were sized for; the edge nozzles have no pumps.
- Bridge report: not written (drive E: is not connected).

## 2026-12-30 (evening) — Gefersa film camera; projects without fountains play their camera (Render 1.9.10)

- **Asked:** "give amazing camera movement to show the river in detail".
- **Made:** ten shots, 115 s, over all five rivers (`frontend/scripts/gefersa-camera.mjs`): aerial reveal, glides, close fall and ripple shots with focus blur, top-down, half orbit, crane-up finale.
- **Fixed (Render 1.9.10):** a project without show clips was 1 s long, so its camera never played; the 60 s walk delivered earlier today had this fault, and River Study too. `showLength` in `project.js`.
- **Faster:** plants are drawn in patches, only where the camera looks (`src/cull.js`); no mirrored view for a river without a pool.
- **Verified:** 250 Render tests. `gefersa_clear.py`: the camera stays at least 0.31 m from everything solid. 30 frames along the path looked at. The packaged 1.9.10 wrote a short test clip (9 frames).
- **Not done:** the film itself. Measured on the GT 730, 720p: Good about 9 s a frame with focus blur, about 4 s without; Draft about 3.5 s with.
- Bridge report: not written (manual session).

## 2026-12-30 (later) — Gefersa river: all five rivers, planted banks and the site around them (Render 1.9.9)

- **Asked:** the client's Gefersa 3D model as a realistic river. S1-S3 like image A (natural stream), S4/S5 like image C (thin sheet, stepped slope); then "make this sides like stone thing" for the S4/S5 edges.
- **Made** (`frontend/scripts/gefersa_*.py`, `build-gefersa.mjs`):
  - water solved over the client's real stones (shallow-water solver, 5 cm grid);
  - wet and mossy stone, clear pools, threads and froth at the falls, long ripple lines on S4/S5;
  - S4/S5 banks carved into natural fitted stones (`gefersa_stone.py`);
  - agapanthus, red hot poker, grasses, fern, shrubs and trees; buildings, roads and hills (`gefersa_site.py`).
- **Render 1.9.9:** river meshes, wet stone, world-space stone pictures, leaves lit through, sun shadows that follow the camera (README, "Rivers and planted sites"). `tools/shoot.mjs` now takes projects above 75 MB.
- **Delivered:** `Desktop\AquaFlow\Shows\Gefersa\Gefersa_River.aquapkg` (287 MB, 20 views, 60 s walk), 20 stills, installer 1.9.9.
- **Verified:** 243 Render tests, 6 Python tests. The packaged 1.9.9 program opened the project and rendered all 20 views (Good, 1080p, 5 min 16 s on the GT 730).
- **Not done / limits:**
  - No video rendered. The project was not opened in the Studio.
  - The model came without pictures: surfaces are CC0 pictures, not the client's own.
  - Flows (100 and 90 L/s) are for looks, not a hydraulic design. S5 still let out 125 of 90 L/s when the solver stopped.
  - The "Future extension glass" blocks are left out; the facade lattices are thinned.
- Bridge report: not written (manual session).

## 2026-12-30 — Water park design suite: hydraulics, structure, terrain, materials, drawings, costs, walk-through (Studio 1.2.131, Render 1.9.8)

- **Asked (goal):** a water park component library, hydraulic engineering, terrain and landscaping, structural design, a material editor, professional rendering, automatic drawings, cost estimation and a 3D walk-through.
- **Components** (`engineering/waterPark/catalog.js`): new fountains and pools categories. New items:
  - tube slide, 4-lane mat racer, toddler slide;
  - tiered fountain, jumping jets, bubbler row;
  - wave machine, lazy-river current jet, pool ladder;
  - entrance gate, ticket office, food kiosk, toilet block, lamp post, parked car.

  Slides and wave items carry their engineering data (`eng`).
- **Engineering** (`engineering/waterPark/`):
  - `parkModel.js`: pool uses and depths.
  - `hydraulics.js`:
    - Hazen-Williams PVC pipe sizing and pump duty, power and motors;
    - filters at 30 m/h, turnover by use, balance and pad tanks;
    - slide supply;
    - wave pools by linear wave theory;
    - the lazy river by a momentum balance;
    - fresh water.
  - `structure.js`:
    - simplified Eurocode wind;
    - CHS S355 columns with buckling;
    - pad footings (overturning and bearing), base plates, 8.8 anchors;
    - shade-sail shackles and turnbuckles;
    - strip footings for buildings and portal towers for the gate;
    - pool shells and the deck.
  - `cost.js`: an indicative price book; overrides in `engineering.cost_prices`.
  - `drawings.js`: nine A1 SVG sheets (site plan, equipment schedule, elevations, sections, hydraulic schematic, structure, cost).
  - `report.js`: the HTML report.
- **Terrain and landscape** (`terrain.js`, `preview/landscape.js`):
  - site models of kind terrain (graded platform, natural ground, cut and fill), road, path, car park, planting bed and hedge;
  - drawn in the 3D view, the Studio look and Render, with Inspector fields.
- **Materials** (`preview/materialLibrary.js`):
  - 21 presets with procedural finishes (colour, normal and roughness maps), Material section (Preset, Finish, Grain);
  - play equipment picks its finish from what it is made of: FRP, galvanised or stainless steel, fabric, powder coat, cast stone.
- **Studio UI** (`WaterParkEngineering.jsx`): the Water park page gets:
  - a Site tools section;
  - an Engineering section (pool uses, wind, soil);
  - "Work out the engineering", which shows the summary and the checks;
  - downloads: drawings, report, cost CSV.
- **Render:**
  - wave pools: a swell from the machine to the beach, steepening and breaking into foam (`engine.js swellOf`, `POOL_FRAG`);
  - a terrain replaces the grey blank ground;
  - **Walk through** at eye height (`render/src/walk.js`), following the ground and stopped by walls.
- **Example and documents:**
  - `scripts/build-water-park.mjs` now builds the whole park in `Desktop\AquaFlow\Shows\Water Park\Water_Park_Full.aquapkg`: slide complex, entrance plaza, wave pool with beach, river current jets, terrain, road, a 48-bay car park, paths, beds, hedges and facilities.
  - `scripts/water-park-docs.mjs` writes `Water Park\Engineering\`: drawings as HTML and a 9-page PDF, the report and the cost CSV.
  - Results for that park:
    - 7 pools, 2,321 m³;
    - pumps 348 kW used, 388 kW installed;
    - 2,902 m of pipe;
    - 164 footings, 2,645 m³ of concrete;
    - all structural checks pass;
    - indicative cost $9.65M.
- **Fixed on the way:**
  - bodyBox counted a box's plan radius as height (the gate came out 11 m tall);
  - library decor turned in radians instead of degrees.
- **Checked:**
  - Render stills: aerial, wave pool from the beach, entrance, slides, car park, eye-level walk views.
  - Drawing sheets looked at as images.
  - Tests:

    | Suite | Result |
    |---|---|
    | Frontend preview and water park | 98 files / 1,167 tests passed |
    | Full frontend | 3,106 of 3,107 passed |
    | Render | 24 files / 234 tests passed |

    The one full-frontend failure was `usbLights.test.jsx`, a timing test outside this work; it passes when run alone.
  - Studio and Render builds passed.
- **Limits:**
  - Engineering is preliminary, simplified (not for construction), and prices are indicative.
  - Water surfaces stay flat: the wave pool swell is shading and foam only.
  - The Engineering panel and the landscape tools were checked by build and unit tests, not driven in the GUI.
  - No new installer and no video.
- Bridge report: not written (manual session).

## 2026-12-29 — Full water park and a 30-second film; water runs down the slides (Studio 1.2.130, Render 1.9.7)

- **Asked:** build a fully realistic water park and a 30-second video that shows different things.
- **Park** (`frontend/scripts/build-water-park.mjs` → `Desktop\AquaFlow\Shows\Water Park\Water_Park.aquapkg`): a fifth zone, a 1.0 m family pool on an island inside a 3 m lazy river (one keyhole outline, a timber footbridge over its seam), water cannons and drip buckets; 18 bathers standing in the pools; two denser tree rings (96 trees) and three buildings closing the view. 69 play items, 81 valves, 655 outlets, ~212 m³/h, 5 zone pumps.
- **Slides:** every slide trough carries a sheet of water (`playFeatures.js slideWaterGeometry`, material `play slide water`; the trough itself is now `play slide`); the example runs it downhill in Render with `props.waterFlow`.
- **Film:** the project's camera track is 7 shots with cuts, show time 60–90 s (aerial, splash pad, toddler pad, kids' pool, buckets tipping at 79–81 s, slide tower, family pool and river). Rendered headless, 1280×720, 24 fps, Draft quality, 180° shutter (~5 s a frame): `Desktop\AquaFlow\Shows\Water Park\Water_Park_30s.mp4`, no sound.
- **Installer:** AquaFlow Render 1.9.7 (collision and slide water) in `Desktop\AquaFlow\Installers\AquaFlow Render Setup`, 1.9.3 moved to Older versions. Guide and Render README updated.
- **Checked:** stills of every shot; one shot first flew through a standing figure, moved and re-rendered. Frontend preview + water park 95 files / 1,138 tests passed.
- **Limits:** Draft quality (Good would take about 4 hours); the trees and people are the simple library models; the slide water is a glossy moving sheet, not particles; the pool cannons are paused in the last shot by the spray chase.
- Bridge report: not written (manual session).

## 2026-12-29 — Water that hits things: collision with the models in Render and the Studio (Studio 1.2.129, Render 1.9.6)

- **Asked:** make the water collide.
- **Render:** each frame the solid models are seen from straight above (5 depth-peeling passes plus the lowest point, 2048² over the site) and packed into up to 3 solid intervals per texel: close surfaces are one slab, odd slabs pair up, so the air between a parasol and the floor jet under it stays open. Drops, streams, Clean-water cords and mist test their flight against it (10 steps, 4 halvings) and land where they first hit; water that strikes from below runs along it and drips down. Water leaving the body it starts in (a floor jet's cover plate) is not stopped. Only jets with a model within reach pay for it. Switch: **Water hits objects** (`look.collide`, on by default).
- **Studio look:** the same rule on the CPU (`frontend/src/components/preview/waterCollision.js`), a top-down field of the models rebuilt when they change; streams and drops land on what they hit.
- **Checked:** a jet under a parasol: with collision on it stops at the cloth's underside and drips down, with it off it goes through (Render stills at 2.7 m and 5 m, real and Clean water; in the Studio 0 drops above the cloth, against 381). Render 23 files / 230 tests, frontend preview/designer/water park 101 files / 1,179 tests passed. A park with many models renders about 1.7 times slower with it on; the Bellagio show (no models) costs the same.
- **Limits:** the map sees five surfaces per spot from above, so in very cluttered places (a figure under a roof under a sail) the lowest things merge into one solid; water does not yet run down the slides.
- Bridge report: not written (manual session).

## 2026-12-29 — Realistic water park: sunlit water, heavy bucket dumps, wet pads, a park round it (Studio 1.2.128, Render 1.9.5)

- **Asked:** AquaFlow should create a realistic water park; the water too must look real.
- **Water (Render):** in daylight the sun now lights every jet, curtain and mist where nothing shades it (sun shadow map): white glow with the sun behind the water, sparkling drops, a faint rainbow in mist opposite the sun. Night shows unchanged. Tipping buckets pour a thick streaky sheet (narrow aim, 6 cm stream, 3× particles); mushroom and umbrella curtains run as fat ribbons.
- **Ground:** site surfaces can be wet (`wet` 0..1): darker and glossy, mirroring equipment and sky; the splash pads use 0.85.
- **Park furniture** (Library → Water park → "Park furniture (no water)"): parasol, shade sail (smooth twisted cloth, new `sheet` part), sun lounger, bench, palm tree, pool fence, lifeguard chair.
- **Splash_Park.aquapkg rebuilt:** lawn to the horizon, 34 trees, 19 people (parents and children), shade sails, parasols with loungers, palms, benches, lifeguard chairs, fence; sunny day with little haze; light-blue pool floors. 1080p pictures of all 7 views in `Shows\Water Park\Pictures`. Guide updated.
- **Also:** regenerated the CAD layer standard (it was stale after the water-play nozzle was added on the same day).
- **Checked:** water park 92 tests, Render 226 passed; frontend suites pass, with the known canvas tests that time out under load passing alone.
- **Limits:** the Studio look was not checked in pictures; water does not yet run down the slides; children are scaled adult figures.
- Bridge report: not written (manual session).

## 2026-12-29 — Water parks: design and simulate splash pads and play equipment (Studio 1.2.127, Render 1.9.4)

- **Asked:** look at the water park items in the Chongming "AS spraying series" quotation (PDF) and make AquaFlow able to design and simulate a full water park.
- **Catalogue** (`frontend/src/engineering/waterPark/catalog.js`): all items in the PDF plus 6 extras (floor jets, floor jet ring, floor geyser, mist ring, octopus slide, body-slide tower), each built from parts with its water outlets, tipping buckets and spinners, sized as quoted.
- **Studio:** Library → "Water park" (drag or double-click); inspector "Water play" section (flow, outlets, water strength, 4 colours). Each outlet group of an item is its own valve with timeline tracks (`playFixtures`, fixture type `nozzle_play_spray`); `playProgram` writes a ready water-play show (floor looks, curtains, spinners, bucket dumps).
- **Render and Studio look:** the water leaves from each outlet on the body and falls until it lands; buckets tip and spinners turn with the show.
- **File:** `Desktop\AquaFlow\Shows\Water Park\Splash_Park.aquapkg`: 63 items in 4 zones (toddler pad, splash pad, kids' pool, slide tower), 73 valves, 625 outlets, ~175 m³/h, 4 zone pumps, 240 s loop, sunny day. Guide: `Desktop\AquaFlow\Guides\Water park design.md`.
- **Checked:** new tests (83 water park, 3 Render); frontend 148 files / 1,644 tests and Render 23 files / 223 tests passed; Render stills of the splash pad, bucket, pool and overview.
- **Limits:** the Studio look was not checked in pictures; the classic 3D view shows the equipment but not its water; flows are estimates from nozzle size and height.
- Bridge report: not written (manual session).

## 2026-12-28 — Bellagio: real water, falling back to the lake (Studio 1.2.126, Render 1.9.3)

- **Asked:** a power cut stopped the film; make a video of the finished frames with the song. Then: water that ends at the top does not look real; bring the falling water back as before, but more realistic.
- **Video so far:** 3,955 of 7,036 frames were done; joined with the song into `Bellagio_Tiesto_Clean_Water_1080p_first_2m44s.mp4`. That film was not continued.
- **New look "Real water"** (`renderStudio.look.jetLook: "real"`; "Jets" in Render and in the Studio's Render tab): full jets that break into clumps, end at ragged tops and rain back down, slowed by the air; lit by their lamps only; no fog. Natural and Clean water are unchanged.
- **Files:** `Bellagio_Tiesto_Real_Water_With_Patterns.aquapkg` and `..._No_Patterns.aquapkg`. The 208 swing nozzles show their falling water again. Older files are unchanged.
- **Checked:** Render tests 220 passed; frontend 2,974 of 2,976, and the two that failed under load (pool line array) pass alone; stills across the show from both renderers.
- **Limits:** the Studio draws this look as its natural water, much brighter than Render. The Studio installer was not opened. The full film with the new water is not rendered yet.
- Bridge report: not written (manual session).

## 2026-12-25 — Bellagio: swings as on the film, water that looks like water (Studio 1.2.125, Render 1.9.2)

- **Asked:** the 1D nozzles swing differently from the film; water a little fatter, smooth and fast, no loose drops, nothing falling back after the top, no fog; then: it must look like real fountain water, not like light, and be lit by the lamps instead of glowing; then a video.
- **Swings:** smooth curves instead of sharp back-and-forth, mostly 14–28°, new dances at the film's times (bouquets, leaning waves, crossing pairs, long arcs, rowing, fan). No angle jumps; fastest 47°/s.
- **Bug fixed:** a water clip's own aim (0°) overrode a held lean, so the ring's dome and crown stood upright in Render (`evaluateShowFrame.js`).
- **New look "Clean water"** in Studio and Render (project setting `renderStudio.look.jetLook` / `jetWidth`; "Jets" and "Jet thickness" in Render): one unbroken stream per jet, bright at the nozzle, grainy higher up, ending in a ragged top. Other projects keep the natural look.
- **Light on the water:** the jets are lit by their lamps only: hot at the base, dimmer with height, shaded on the side away from the lamps.
- **Bug fixed in Render:** the lake reflected nothing when the site has its own water sheet at water level; now it mirrors the jets. This also changes other projects built that way.
- **Pattern shelf:** 13 new Bellagio patterns (192 in all); 20 older swings softened.
- **Files:** `Bellagio_Tiesto_Clean_Water_With_Patterns.aquapkg` and `Bellagio_Tiesto_Clean_Water_No_Patterns.aquapkg`. The 4-lamp and 3-ring files are unchanged.
- **Video:** 1080p, 24 fps, about 15–20 hours; started 2026-12-25 19:36 in `Shows\Bellagio Tiesto\Video render` (numbered frames; `Continue render.cmd` resumes it). It writes `Bellagio_Tiesto_Clean_Water_1080p.mp4` at the end. In progress when this was written.
- **Checked:** frontend and Render test suites; stills in both renderers; a 2 s clip from the packaged Render (steady, no flicker); an older file still draws its jets in the natural look. The new Studio installer was not opened.
- **Limit:** the ring's sideways sway on the film needs a second axis; ours are 1D.
- Bridge report: not written (manual session; drive E: is not connected).

## 2026-12-25 — Bellagio: four lamps round each oarsman, playing with its power (Studio 1.2.124, Render 1.9.1)

- **Asked:** on the real fountain one nozzle has 4 lights round it that play with its power; look at the official film closely and fix our Bellagio patterns.
- **Film (1:33–1:36, 0:24, 0:56):** confirmed for the oarsmen and the tall centre jets: a square of 4 lamps, nozzle in the middle, all 4 rising and falling together, never out, amber when dimmed. The shooter rows have single lamps.
- **Show:** `Shows\Bellagio Tiesto\Bellagio_Tiesto_4_Lamp_Clusters.aquapkg` (the old file is kept): 1,886 lamps, a lamp-power twin for the oarsman water patterns, power surges along the line at 1:16–1:38, single clusters flaring round the ring at 1:35–1:50. Ring entry and two accent shots corrected to the film.
- **Renderers:** a jet is lit by all lamps paired with it (`lightIds`), each lamp drawn as its own point, in the Studio look and in Render. Before, only one paired lamp counted.
- **Pattern shelf:** 19 new Bellagio patterns (179 in all).
- **Checked:** stills of the old and new show side by side in both renderers; frontend and Render test suites. Not watched as a film with sound.
- **Then (same day):** second small ring added, as in the film; two new files, `Bellagio_Tiesto_3_Rings_With_Patterns.aquapkg` and `Bellagio_Tiesto_3_Rings_No_Patterns.aquapkg` (for practice). The 4-lamp file is unchanged. Checked with stills in both programs, not as a film with sound.
- Bridge report: not written (manual session; drive E: is not connected).

## 2026-12-24 — Empty 3D space, shapes, object animation, LED facades, film camera (Studio 1.2.123, Render 1.9.0)

- **Empty space:** a new project (`blank_site`) opens with bare ground, a floor grid and axes, in the 3D view, the Studio look and AquaFlow Render. Older files open as before.
- **Fixed site origin** for new projects (`params.siteOrigin`): a pool stays where it is drawn. New Pool and Ground tools in the 3D workspace.
- **Shapes** (box, slab, wall, column, ball, cone, stairs), a look per object, a Size tool (R) and scale per axis. Grouped models keep their place after reopening.
- **Object animation:** movement keys for models, shapes and groups (`object_tracks`), object lanes in the timeline, and animations inside model files. Plays in the Studio and in Render.
- **LED facades** (`led_facades`): pixel lines and grids on buildings, effects, mapped pictures and video, cues, patch table with CSV, output over Art-Net, sACN or USB-DMX behind the lighting safety gates.
- **Render:** depth of field with focus per camera key, camera motion blur (on by default in films), films written to disk while rendering, PNG sequences that continue where they stopped, all saved views in one go.
- **Fixes:** autosave and the designer's export keep movement keys, the blank site and the fixed origin; camera keys taken in Edit mode look at the right point.
- **Guides:** Desktop\AquaFlow\Guides: "Designing in the 3D space.md", "LED facade.md".
- **Tests:** Render 217, Studio 291 files and the backend suite all pass. River Study stills match Render 1.8.0 to 1 LSB.
- **Not verified:** facade output was proven only on this PC (loopback, decoded packets). No real pixel controller or USB cable was driven, and output during live playback was not run.
- **Limits:** the Studio look draws only the first pool; lights and screens on a moving object follow it only in the classic 3D view, facade pixels nowhere; no transparent background in Render.
- **Known bug, not fixed:** `backend/protocols/sacn_driver.build_sacn_packet` (used by the DMX output dialog's sACN nodes) puts the CID in the framing layer too, so standard sACN receivers will probably reject it. The facade output has its own correct encoder.
- Bridge report: not written (manual session, CLAUDE.md rule 3).

## 2026-12-23 — Realistic water from reference photos; easy water and daylight settings (Render 1.8.0, Studio 1.2.122)

- **Clear water:** rivers and natural basins show the modelled bed through the water, with refraction, colour absorbed by depth, in-scatter, and caustics lit by the sun. Fountain basins stay as before; a basin can be set to Clear water Auto / On / Off.
- **White water:** river foam is carried by the current. There is foam round stones, bow waves and wakes behind stones in the current; fast water gets streaks. Coverage is capped, so rapids never turn into one solid white sheet.
- **Falls:** a core and two spray veils, long strands, a glassy lip, rock gaps (columns), frayed sides and a ragged foot. Lit by the day sky and the real sun; balanced for daylight.
- **Daylight:** overcast, sunny and golden-hour skies with a sun shadow map. Water, spray and falls are lit by the sky.
- **Settings for users (Studio and Render):**
  - per fall: rock gaps, glassy lip, spray veils, foam and mist at the foot, plus presets;
  - per river: white water, foam round stones, wakes, plus presets (calm to white-water);
  - for the whole look: sky, sun, clouds, haze, water colour (clear / green / glacial / peat), clarity, caustics, wet ground.
  - Guide: Desktop\AquaFlow\Guides\Water and daylight settings.md
- **Studio fix:** the first basin no longer loses its water level and clear-water flag when it is rebuilt from geometry.
- **River Study scene** (curtain fall, basalt steps, pebble river, rapids, mossy chute): Desktop\AquaFlow\Shows\River Study (package + stills).
- **Limits:** falls still read as stiff white bands up close, and the top of a fall is thin; no cloud shadows; refraction only uses what is on screen; the River Study basalt steps look built and the moss is too even.
- **Tests:** Render 155 pass. Studio 2643/2644: the DMX dialog test timed out under load and passes alone (18/18).
- Bridge report: not written (manual session, CLAUDE.md rule 3).

## 2026-12-23 — Water meets stones, River tool, Fallowmere river town (Studio 1.2.121, AquaFlow Render 1.7.0)

- **Render 1.7.0: stones in the water.** Any model face that breaks a water surface (stone, rock, pier, bank) now meets the water: a thin broken collar of froth, a bow wave on the upstream side, a wake of white streaks and standing waves downstream (longer the faster the river), and the stone dark and glossy at the waterline. Found automatically once per scene (`_contact` in `render/src/engine/engine.js`, contact shaders in `siteShaders.js`); tests in `render/tests/contact.test.js` (126 Render tests pass).
- **Studio 1.2.121: River tool.** "＋ River" in the water tool: click along a model's river bed; width, depth, speed, flow and stone banks; "Make it a fall" for drops; point table; undo for all water kinds (`engineering/waterRivers.js`, `waterFlowTool.js`, `WaterFlowPanel.jsx`, `waterFlowLayer.js`).
- **Fallowmere river town** (`Desktop\AquaFlow\Shows\Fallowmere\`): cliff with three waterfalls, plunge pool, river with two weirs and 219 boulders, 11 buildings with real CC0 textures (ambientCG), arched bridge, plaza fountain, LED screen, design lights; six stills rendered at Good. Rebuild scripts: `frontend/scripts/make-rivertown.sh` and the `rivertown-*` files.
- Limits: no spray off stones; the current does not bend around a stone; boulders are rounded shapes; the plaza show has no music file.
- Bridge report: not written (manual session, CLAUDE.md rule 3).

**2026-12-22 (Lighting design, stage three): models from any program with their materials, lights and screens that stay on their building, and a Render that shows metal, glass and mirror images; Studio 1.2.120, AquaFlow Render 1.6.0**

- **Asked:** continue with the lights and LED screens; let AquaFlow import 3D models from any software with their original textures; make the rendering engine better than other 3D engines (Depence R4 was named) on lighting, water, LED screens and texture.
- **Import (Studio):**
  - **More files:** GLB/glTF also when packed with Draco, meshopt or KTX2; FBX with embedded pictures; OBJ with the PBR lines of its .mtl; and new: 3DM (Rhino), KMZ, WRL, LWO, AMF. 30 kinds of program files that cannot be read (SketchUp, 3ds Max, Blender, Revit and others) get a message naming the export to use.
  - **Materials:** colour, picture, normal or bump, roughness, metal, occlusion, glow, cut-outs and glass are carried as far as the file has them. Roughness, metal, normal and occlusion pictures lying beside the model under the usual names are attached. Colours of files written by Blender (FBX, OBJ, DAE) now equal the glTF route exactly (they came in darker).
  - **Pictures:** TGA, TIFF, DDS (DXT1/3/5), EXR, HDR, KTX2, BMP, WebP and GIF are read; the size limit is 4096 px (was 2048), dropping to 2048 only when the model would pass 60 MB.
  - **Finding pictures:** new "Import a folder…" button and a drop zone; in the desktop program the pictures next to a picked model are found by themselves (read-only bridge `desktop/model-files.js`, limited to the model's folder, its sub-folders and a textures folder beside it). Wrong extension, wrong case and absolute paths from another PC resolve. Missing pictures are named.
  - **Bug found on the way:** in the current Edge every picked file failed ("bytes.subarray is not a function"); fixed, with a test.
- **Lights and screens stay on their building (Studio):** a light or LED screen placed on a site model remembers it (`attachedTo`). Moving, turning or scaling the building takes them along; deleting or duplicating it takes them too, in one undo step. The Light and Screens panels show "On: <model>" with Detach / Attach to nearest model. The world numbers are still written, so Render and older Studios read the project as before.
- **Render 1.6.0** (`aquaflow/render/src/engine/siteShaders.js`, `engine.js`, `main.js`):
  - A model's metal share, roughness and occlusion pictures are used; highlights follow them.
  - Smooth surfaces mirror the scene: level ground near the water level through the pool's mirrored view (it shows the jets, lights and screens), everything else by rays through the finished picture.
  - Glass is see-through with a mirror image; other see-through materials are stippled.
  - New slider **Wet ground**: paving as after rain, dark and glossy with puddles.
  - Beams of old spots and street lamps in the air were blocky specks (seen beside the Afar fountain); now smooth.
- **Checked:**
  - Render tests 118 of 118; Studio 2,610 of 2,610; desktop 66 of 66.
  - Stills looked at: test plaza before and after (glass, metals, polished granite mirroring fountain and screen, brick with its maps); wet paving in front of the screens building; the Afar beams; one Blender scene imported from GLB, FBX, OBJ and DAE and rendered (colours equal on all four).
  - A still rendered with the built Render 1.6.0 program without a window.
  - Old projects against the released engine at 960×540 Good: Afar option 2 and the screens project look the same (mean difference under 0.4 of 255); Lagoon changed (8.5): its pool now reflects jets that the model's level faces hid.
  - The follow feature was driven in the real Studio headless (place by click, drag, rotate, undo, delete, duplicate, save and reopen).
- **Not run:** no video; the installers were not installed; 3DS, 3MF and USDZ imports (no sample files); a light on a building imported from a file (a built-in building was used); dropping a real folder from Windows Explorer (the folder button was run).
- **Limits:**
  - Mirror images away from level ground show only what the camera sees, without the jets. Paving modelled stone by stone (the Afar ring) shows little of the wet look.
  - Glass does not bend or blur what is behind it. A Blender FBX carries no glass (export GLB). OBJ and DAE do not carry the strength of a glowing picture. DAE carries no roughness or metal.
  - IFC and DXF are not read. Animations are dropped.
  - Screen Detach / Attach are not undo steps (as every edit in the Screens panel).
- **For the user:** `Desktop\AquaFlow\Installers\AquaFlowSetup-1.2.120.exe` and `Desktop\AquaFlow\Installers\AquaFlow Render Setup\` (1.6.0); older ones moved to `Older versions`. `Desktop\AquaFlow\Guides\Render 1.6.0 before and after.png`.
- **Bridge report:** not written (manual session, CLAUDE.md rule 3).

**2026-12-22 (Render: pool water looked like ice under many jets): white water only where water lands; AquaFlow Render 1.5.1**

- **Asked:** in a render of `Afar_Walallay_Volcano_Show.aquapkg` the pool water "became like ice" in the ring between the jets and the rim (marked on a picture); make the water realistic. The user also asked where the file went: it is in `Desktop\AquaFlow\Shows\Afar\` since the Desktop tidy-up.
- **Cause:** each running jet marked the pool as stirred out to 2.2 m + 0.35 m per metre of height (6.4 m for a 12 m jet), and foam was drawn wherever the pool was stirred. With 120 jets in a ring the whole pool counted as fully churned, so it got one continuous, flat, pale foam layer with a few dark holes: the "ice".
- **Fix** (`aquaflow/render/src/engine/siteShaders.js`, `engine.js`; the project file is unchanged):
  - The pool's stir map has a second channel for **where water lands**: a patch of 0.3 m + 0.075 m per metre of the jet's current height (`landRadius`), and 0.6 × the stir radius at the foot of a fall. Waves are still stirred far round a jet.
  - Foam is drawn from that channel only, as **froth**: patches of bubbles with dark water between them, at most about half the surface even where every jet of a ring lands, each patch grainy with fine bubbles.
  - Landing water also breaks the surface into short ripples (the small wave field again at a third of its size).
  - A river's own white water (rapids, weirs) is drawn as before.
- **Checked:**
  - Stills of the Afar project at 20 s and 70 s, close on the pool and with the show camera, at Good and Final: the pale sheet is gone; the pool is dark, rough water that reflects the jets, with froth at their foot. Final is clean; Good shows a fine sparkle grain in the reflections.
  - Option 2 (`Afar_Walallay_Volcano_Show_OP2.aquapkg`, no open pool in view) looks as before.
  - Render tests: 96 of 96 (3 new in `tests/poolFoam.test.js`).
  - Not rendered as a video (stills only).
- **For the user:** `Desktop\AquaFlow\Shows\Afar\Afar_Walallay_water_before_after.png` (before / after). `Desktop\AquaFlow\Installers\AquaFlow Render Setup\` holds 1.5.1 (1.5.0 moved to `Older versions`); the other PC needs it to get the new water. Not installed or run; tested in the dev build.
- **Limits:** every project with jets in a pool renders with the new water, so films rendered before 1.5.1 show more foam than the same project now. Foam does not flow outward from the jets; it drifts and changes in place.
- **Bridge report:** not written (manual session, CLAUDE.md rule 3).

**2026-12-22 (Lighting design, stage two): shadows, IES/LDT files, projectors, LED screens and a media library; Studio 1.2.119, AquaFlow Render 1.5.0**

- **Asked:** "continue with the next stage add shadows and ies files". Then: users import a building, add lights on it, project any photo or video on it, add LED screens of different types on it (including folding screens), adjust them as they want, play video on them, and get a realistic render with all of it. Reference photos: a facade screen with a vertical banner, a tower wrapped in a flag, LED line bars on a tower, a curved transparent mesh, a curved corner wrap.
- **What the user gets:**
  - **Shadows:** design lights now cast shadows from buildings, trees and models. A "Shadows on" switch sits in the Light panel. The lux meter also respects them.
  - **IES / LDT files:** "Photometry file" in a light's settings loads an IES LM-63 (types A, B, C) or EULUMDAT file. The light then uses the file's real intensity in every direction, its lumens and its watts. The panel shows a polar curve, beam and field angles, or the peak direction for asymmetric (street-light) files.
  - **Projector** (new light kind, 20,000 lm): aims at a facade and projects a photo, a video or an alignment test chart. Throw ratio and aspect are adjustable, and the readout shows picture size and lux. "＋ Import photo / video" sits in the projector settings.
  - **▣ Screens** button (also in the Add menu): LED screens on any surface, placed by clicks.
    - Shapes: flat, curved, corner wrap, folding panels (any number of hinges, each fold angle), column wrap, and a free outline.
    - LED types, with presets: outdoor P10 and P6, fine P3, flexible P4, transparent mesh P25, glass P7, and LED line bars P50.
    - Every number is adjustable: size, curve, folds, pixel pitch, LED fill, cabinet size, transparency, bar width and gap, nits, white point, gamma, contrast, viewing angles, mount offset, depth and frame.
    - Content: test patterns, a colour, or a photo or video from the project's media library. Options: fit, fill, stretch, crop or tile; across the whole face or per panel; offset, scale and rotation; in and out points, speed and loop. Cues switch content on the show clock.
    - The readout gives the resolution in pixels, the cabinet count, weight, and power (white, typical video, maximum).
  - **Screens light the scene:** each screen's content colour lights the building and the ground in front of it, in both Studio views and in Render.
  - **Media library:** photos and videos are stored on this PC and listed in the project. Package Project puts them in the .aquapkg, and opening the package restores them.
- **Studio** (`aquaflow/frontend/src`):
  - **New files:**
    - `engineering/photometry.js`: IES/LDT parser, profile grid, flux, polar curve.
    - `engineering/mediaSurfaces.js`: the pure screen model and geometry. Render imports it.
    - `components/preview/mediaLibrary.js`, `projectorMedia.js` and `screenLayer.js`.
    - `editor/screenTool.js` and `editor/ui/ScreenPanel.jsx`.
  - **Changed:**
    - `engineering/lightDesign.js`: profile and projector beams, Lambertian patches, visibility in `illuminanceAt`.
    - `surfaceLighting.js`: profile atlas; a per-light shadow atlas (2048², 64 lights, 256-px tiles drawn only on change); projector media atlas; Lambertian patches with a near-field disk term d² + A/π.
    - `lightTool.js` and `LightPanel.jsx`.
    - `FountainScene_v6.js`, `EasyScene.js`, `StudioShowView.jsx`, `PreviewPanel_v5.jsx`, `sceneEditor.js`.
    - The store, project, autosave, asset manifest and persistence code, for `media_surfaces` and `media_library`. Unknown project keys are now kept on save.
    - `hooks/fixtureTypeMap.js` and `sceneData.js`: projectors are lights.
    - `venueModels.js`: the night venue's lawn and paving take design light.
  - **Fixed along the way:** the SceneGraph id counter restarted in a reopened project, so new lights replaced light-1 and light-2 (new `_freshId`).
- **AquaFlow Render 1.5.0** (`aquaflow/render`, by a second agent):
  - IES/LDT profile beams (type 3) and shadow maps (`engine/lightMaps.js`): 256 px in Draft, 512 px with PCF in Good and Final.
  - Projectors (type 4) with picture beams on surfaces and in the haze. The haze march of design lights now stays inside the beam, so shafts are smooth.
  - LED screens (`src/screens.js`):
    - the face shows LED dots, seams, mesh strips and bars that resolve up close with no moiré;
    - a hue-keeping shoulder keeps colours saturated at 1,000+ nits;
    - screen patches (type 5) light the scene.
  - `src/media.js`: the package's media library, pictures and videos seeked to show time.
- **Split of the work:** I did the Studio photometry, shadows, projector and Lambertian light. A second agent did the Studio screens, the media library and the panels. A third did everything in Render.
- **Checked:**
  - **Tests:** the Studio full suite: 2,541 of 2,542. The one failure is the usual DMX-dialog load timeout, and that file passes alone (18/18). Render: 93 of 93.
  - **Old projects in Render** (Afar op2 in three views, Lagoon) match the previous build within 1/255.
  - **Dev Studio, headless, on the sample building:**
    - a pole light's shadow from Tree 2 in the lux view and in the Studio look;
    - an asymmetric street-light IES (4,596 lm) loaded through the panel;
    - the Ethiopian flag projected on the facade, upright;
    - a flat P10 screen with colour bars and an orange folding screen, both lighting the facade and ground, and the folding screen shadowing a pole light;
    - an MP4 playing on a screen and through a projector.
  - **Render stills:** the flag projector and the test chart; a test video projected (frames change, timecode upright); flat, bar, mesh, folding, column, corner and polygon screens; LED dots up close; colours saturated at default nits.
- **In `Desktop\AquaFlow\Installers`:** `AquaFlowSetup-1.2.119.exe` (Studio; 1.2.118 moved to `Older versions`). `AquaFlow Render Setup\` holds 1.5.0 (1.4.0 moved to `Older versions`). Neither was installed or run; everything was tested in the dev builds.
- **Not done / limits:**
  - Shadows have jagged edges at 256 px.
  - The screens' light casts no shadows in the Studio, and only screen-space shadows in Render.
  - At most 16 different pictures per view.
  - No keystone, edge blending or warping for projectors.
  - Screens are placed in world coordinates and don't follow a model that is moved.
  - No Programmer clips for screen or projector content yet (screens have their own cues; projector videos loop on show time).
  - Frame-exact video export with screen and projector videos is covered by code and tests, but was not run live.
  - In Render, 450-nit and 1,200-nit faces look alike (the throw differs), and a screen's reflection in the pool skips the shoulder.
  - Studio 1.2.118 and older drop the screens when they save a project.
- **Bridge report:** not written (manual session, CLAUDE.md rule 3).

**2026-12-22 (Lighting design, stage one): a Light tool with real photometry, a lux meter and a lux view; Studio 1.2.118, AquaFlow Render 1.4.0**

- **Asked:** make AquaFlow's lighting better than Depence R4, which people use to design light for many kinds of places (design left to us).
- **What the user gets:** a **✺ Light** button in the 3D preview (also in the Add menu) opens the LIGHT panel.
  - **Nine kinds of light**, each with real catalogue numbers: uplight (2,400 lm, 15°), wall washer (4,800 lm, 70×25°), floodlight (12,000 lm, 60°), narrow spot (4,500 lm, 8°), linear grazer (2,200 lm per metre, 60×10°), wash light (6,500 lm, 45°), moving head (14,000 lm, 8°), pole light (5,400 lm, 110°, on a 4 m pole) and underwater light (1,800 lm, 30°).
  - **Placing:** click any surface (ground, wall, roof, model), then click what the light should hit; it aims there. Each kind can also aim straight up, straight down or out of the wall.
  - **Light colour:** 2700–6500 K whites or any colour. Whites keep their rated lumens.
  - **Numbers per light:** lumens, watts, dimmer, beam (round or oval, two angles), soft edge, tilt, pan, height and bar length.
  - **Lux meter:** click any surface to read lux. Readings are judged against recommended targets, from paths (5–10 lx) and city facades (50–150 lx) to monuments, fountains, sport and stages.
  - **Lux view:** false colour on every surface on a log scale, with contour lines at 1-2-5 steps and an adjustable top of the scale.
  - **Totals:** watts, lumens and lm/W for the whole project.
  - **Preview choice:** "As designed" (every light at its dimmer) or "Follow the show".
  - **Programmer:** lights are placed in a group ("Lighting" by default) that the Programmer can give a pattern.
- **Where the light shows:** lights now light buildings, models and the ground (not only the water) in the classic editing view, the Studio look and AquaFlow Render, with the same physics in all three.
  - The physics: peak intensity is 0.8 × lumens ÷ the beam's solid angle; illuminance is I × beam × cos ÷ d²; the beam is elliptical with a soft edge; a linear bar is one emitter per 0.5 m.
  - Only "design lights" (lights with `engineering.lightKind` or `lumens`) light surfaces, so older projects look exactly as before.
- **Studio** (`aquaflow/frontend/src`):
  - `engineering/lightDesign.js` (new): kinds, photometry, white balance, lux targets, false colour, `lightSpecOf`.
  - `components/preview/surfaceLighting.js` (new): a clustered surface light field (up to 1,024 emitters, 16 per cell) injected into lit three.js materials. A material may give a real reflectance (`userData.dlAlbedo`); the Studio-look night ground uses 16 %.
  - `editor/lightTool.js` and `editor/ui/LightPanel.jsx` (new).
  - Wired in `FountainScene_v6.js` (surface light, lux view, design preview, pole meshes), `sceneLighting.js` (`surfaceLightOf`), `hooks/fixtureTypeMap.js` (`lightConfigOf`), `editor/fixtureBridge.js`, `PreviewPanel_v5.jsx`, `studio/showHistory.js` (`drives`), and `panels/designer/easy/EasyScene.js` with `sceneData.js` (Studio look).
- **AquaFlow Render 1.4.0** (`aquaflow/render`; most of it by a second agent):
  - Design lights are drawn from the same `lightDesign.js` maths: elliptical beams in the light pass and in the glow of the air, power = cd × 0.01.
  - A design light the show has no clips for is always on at its dimmer, in its own colour.
  - A project with site models and design lights gets a paving floor under them (pools cut out).
  - Fixed during checks: lights that are always on took the show's white instead of their own colour; site models had no floor, so pole lights lit nothing.
- **Checked:**
  - **Tests:** the Studio full suite passes, 249 files and 2,460 tests (new: lightDesign 13, surfaceLighting 6, lightTool 7, LightPanel 3). Render passes 45 tests (12 new).
  - **Dev Studio, headless, through the real buttons on the sample building at night:** one floodlight, three 4000 K wall washers and two 3000 K pole lights were placed and aimed by clicks.
    - Meter readings: 722 lx and 432 lx on the facade, and 157 lx on the ground under each pole. The 157 lx is about 101 lx from the pole's own 1,612 cd at 4 m plus about 56 lx from the second pole.
    - Totals read 6 lights, 468 W, 37,200 lm.
    - Pictures of the editing view (warm facade, poles drawn), the lux view (false colour and contours) and the Studio look (facade and pole pools).
  - **Render:** the same project, packaged by the Studio's own `packageProject`, rendered in dev Render with the warm flood oval, the washers and the pole pools on the floor.
- **In `Desktop\AquaFlow\Installers`:** `AquaFlowSetup-1.2.118.exe` (Studio; 1.2.117 moved to `Older versions`). `AquaFlow Render Setup\` holds 1.4.0 (installer, portable, notes; 1.3.0 moved to `Older versions`). Neither was installed or run; everything was tested in the dev builds.
- **Not done / limits:**
  - No shadows: light passes through walls.
  - No IES/LDT photometry import, no gobos and no GDTF/MVR yet. Lux readings are an estimate from lumens and beam angles.
  - The pan and tilt of a moving head from the show move its beam in Render only. The Studio views keep it at its designed aim.
  - The Studio look and Render draw no pole mesh (only the classic view does).
  - Render shows the same lux about five times darker than the Studio views (Render 0.0032 × albedo per lx, the Studio 0.016) (its exposure can be raised in its Look panel); the two are not calibrated to each other.
  - Proposed next stages: shadows, IES/LDT import, a lux grid report (min/avg/uniformity per area), GDTF/MVR exchange, moving-head animation in the Studio and gobos.
- **Bridge report:** not written (manual session, CLAUDE.md rule 3).

**2026-12-22 (Water tool, part two): waterfalls, cascades, spouts, nozzles on an object, and numbers for everything; Studio 1.2.117, AquaFlow Render 1.3.0**

- **Asked:** let users add water falling from objects, mountains or cascades as they want; water flowing out of a sculpture; nozzles on a sculpture that can be given a pattern; and more parameter numbers for patterns and for everything, easy to change (design left to us).
- **What the user gets:** the **≋ Water** button of the 3D preview (was "Water flow") now offers five things. Each is added by clicking the 3D view and changed afterwards with a slider and a number field per value.
  - **Stream** and **Spring** (as before), now also with white water, wave fronts, and the points as numbers (X, Y, height; a point can be taken out), so a flow can be reshaped without drawing it again.
  - **Waterfall:** click along the edge the water goes over, double-click to end. The side it pours to is taken from the face clicked (an edge drawn on a wall pours out of the wall), else from the lower ground, else toward the viewer; the height is read from the ground below. On level ground it hangs as a 2 m curtain. Numbers: height of the fall, amount of water (L/s per metre), throw (from the amount, or its own speed), steps and depth of each step (a **cascade**), white water, height of the edge, smooth sheet or separate streams, other side, the edge's points.
  - **Spout:** click where the water comes out, then where it lands; the speed is set so it lands there. Numbers: width of the opening, amount, speed, height, white water.
  - **Nozzles on an object:** choose kind, jet height, straight up or out of the surface (with the largest lean) and a group name; every click puts a nozzle on the surface at that height. They are ordinary fixtures in one group (default "Sculpture jets"), so the Programmer lists that group as a pattern target. Afterwards per nozzle: kind, jet height, lean, direction of the lean, height above the ground, name, delete.
  - **Pattern numbers** (inline inspector of the 3D show timeline, second agent): custom wave blocks show their movement numbers (seconds per cycle, start point, waves, crest width, rise, delay to the far end, jets per block, drift, shuffle, jets per group, direction and the switches); every wave block has a start point and a different height at the far end; pattern builder blocks have a "Pattern numbers" section (speed, lowest, highest, crests, crest shape, direction, mirror, shuffle, fade, colours); curve, builder and beat blocks have fade in, fade out and the level at the faded ends; beat blocks lowest and highest per row; motion blocks centre, spiral turns, head mode and angles, start point, waves, nozzles per group.
- **How it is stored:** falls are the `water_features` type AquaFlow Render already drew: `{ type: "fall", lip, level, drop, flow, side, style }`, now with optional `speed`, `steps`, `stepRun`, `foam`, `spout`. Flows gained `foam` and `waves` (0 to 2, 1 when absent). A nozzle on an object is a fixture with `z` = its height and `engineering: { placedOn: "object", support: "none", mountHeightM, jetHeightM, aimDeg, aimAzimuthDeg }`.
- **Studio** (`aquaflow/frontend/src`):
  - `engineering/waterFalls.js` (new, no three.js): fall data, weir speed and throw, spout from two clicks, cascade steps (`fallTiers`), the sheet mesh, side and drop from the ground (`probeFall`).
  - `components/preview/waterFlowLayer.js`: draws falls (sheet, streaks that travel with the water, white water at the foot); `editor/waterFlowTool.js`: the five drawing modes and the edits; `editor/ui/WaterFlowPanel.jsx`: the panel; `editor/sceneEditor.js`: a click now also gives the face normal and the view direction, and `placeNode` puts an object into a group at any height; wired in `FountainScene_v6.js`, `PreviewPanel_v5.jsx`, `studio/StudioShowView.jsx`.
  - Pattern numbers: `components/programmer/studio/PreviewSequence.jsx`, `PatternCreator.jsx`, `show/showBlocks.js` (`updateBuilderUnit`, `blockEase`), `show/showModel.js` (`edgeEase` takes `lead`/`trail` so a block cut into pieces fades as one), `show/patterns/*`, `music/beatPattern.js`.
- **Fix found on the way** (`hooks/useEngineeringSync.js`): in a project with **no pool drawn**, the classic 3D view drew every nozzle and light half a default pool (6 m, 4 m) away from where the editor, the Studio look and the camera place it, so a jet came out beside its nozzle. The view now uses the same centre (`poolCenter()`) as everything else. Projects with a drawn pool were not affected. No unit test for it; checked live (scene position = editor position for the pool nozzles and the wall nozzles) and by the full suite.
- **AquaFlow Render 1.3.0** (`aquaflow/render`): a fall with `speed` is thrown that far; a fall with `steps` is drawn as one fall per step; a flow's `foam` and `waves` scale its white water and wave fronts (third flow-map texture `tFlowK`).
- **Checked:**
  - Tests: Studio full suite 245 files, 2,431 tests pass (new: falls 14, tool 5 more, panel 5, pattern numbers 37). Render 33 pass (was 31).
  - Dev Studio, headless, through the real buttons: on a building of the sample site, a waterfall drawn across a wall poured out of the wall with the height read from the ground (7.1 m); a spout from the wall landed where clicked; nozzles were placed on the wall and the ground; the wall nozzles fired from their place on the wall, leaning out 45° and falling to the ground (picture, after the fix below); typed numbers changed height, amount, steps, step depth, jet height and lean. Save and reopen gave back identical falls and nozzles. On the Afar option-one project: waterfall, cascade, spout and three nozzles created on the monument; the Studio look shows cascade, spout, a thrown fall and the terrace overflow.
  - Render: dev stills of a cascade, a spout and a thrown fall on the Afar monument, and a stream with white water 2 and waves 0; the installed 1.3.0 rendered a still of that project with `--job`, no warnings.
  - Pattern numbers (second agent, headless on two real projects): typed values changed the compiled clips for custom, builder, beat and finale blocks; one Undo restored them.
- **In `Desktop\AquaFlow\Installers`:** `AquaFlowSetup-1.2.117.exe` (Studio; 1.2.116 moved to `Older versions`); `AquaFlow Render Setup\` holds 1.3.0 (installer, portable, updated notes; 1.2.0 moved to `Older versions`). AquaFlow Render 1.3.0 is installed on this PC.
- **Not done / limits:**
  - The Studio installer 1.2.117 was built (after the last code change) but not installed or run; everything was tested in the dev build.
  - Nozzles on an object: their jets were seen in the editing view only (sample site, which runs its demo pattern). In a project with a show they fire once a pattern is given to their group. For the Studio look and Render, height and lean are covered by a test of the data path, not by a picture.
  - A cascade drawn where the model has no steps stands in the air: the steps are water only. In the classic view of the Afar project the floodlit pylons are white, so water in front of them is hard to see there (it shows in the Studio look and in Render).
  - Render ignores a fall's white-water number (Studio picture only). The pool's mirror image of drawn falls, final quality and video were not checked.
  - Adding or removing a flow or a fall is still not on the Undo list (placing a nozzle is). Rivers and water walls are still project-file only.
  - Pattern numbers: layers inside the Layers panel did not get them; a music-synced builder block does not re-snap its speed inline; static blocks have no fade. Motion blocks and slider dragging were checked by UI tests only.
  - Projects using spouts, cascades or the white-water numbers need AquaFlow Render 1.3.0; 1.2.0 draws them as plain waterfalls.
- **Bridge report:** not written (manual session, CLAUDE.md rule 3).

**2026-12-22 (Desktop tidy-up): the AquaFlow files on the Desktop now live in `C:\Users\user\Desktop\AquaFlow\`**

- **Asked:** put the files that AquaFlow work left on the Desktop into a folder, so the Desktop is clear.
- **Done:** 141 items moved, nothing deleted. Layout of `Desktop\AquaFlow\`: `Shows\<project>` (Afar, Crossed Spires, Odaa, Bellagio Tiesto, Lebu Fountain, Emblem, Feature Pool, Other shows), `Installers` (current: Studio 1.2.116, `AquaFlow Render Setup` 1.2.0, AutoCAD plug-in 1.2.0, licence file; `Older versions` below it), `Guides`, `Blender scenes`.
- **Paths in the older entries below:** `C:\Users\user\Desktop\<file>` now means `Desktop\AquaFlow\...\<file>`. New build outputs go to `Desktop\AquaFlow\Shows\<project>\`, not to the Desktop itself.
- **Kept working:** the recent-file lists of Studio and Studio Pro point at the new places (`%APPDATA%\AquaFlow Studio\project-recovery\recent-files.json` and `clean-saves.json`); a hidden junction `Desktop\aquaflow_cache` leads to `Desktop\AquaFlow\Blender scenes\aquaflow_cache`, because the November .blend scenes store that cache path in full; `frontend/scripts/render-odaa-cad.py` reads and writes in `Shows\Odaa`.
- **Left on the Desktop:** shortcuts, `PLC`, `Office 2024`, `cv`, the PLC-board supplier files (`RFQ_*.zip`, `NDA_*.pdf`, `AI_BRIEFING_*.txt`, `JLCPCB_*`), the `abaybank anime` Blender files with their two .mkv, and the Airforce proposal PDF.

**2026-12-22 (Water flow tool): users add running water anywhere by clicking the 3D view; Studio 1.2.116, AquaFlow Render 1.2.0**

- **Asked:** an option in AquaFlow so users can easily add water flow wherever they want (design left to us).
- **What the user gets:** in the 3D preview, a **≋ Water flow** button next to ＋ Add (also the first entry of the Add menu). Two choices: **Stream** (click where the water starts, click along its way, double-click or Enter to end) and **Spring** (one click; the water spreads out from that spot). The water lies on whatever is there (site model, paving, steps, open ground) and runs over edges on its own. Per flow: name, width or size, speed, amount of water, other direction, delete. Backspace takes back a point, Esc cancels. A click on a flow in the view opens it in the panel.
- **How it is stored:** `engineering.water_features` entries `{ type: "flow", shape: "path" | "spread", path: [{x, y, level}], width, radius, speed, amount }` (plan metres; level = height of the clicked surface). Saved with the project; save and reopen checked.
- **Studio** (`aquaflow/frontend`):
  - `src/engineering/waterFlow.js` (new, no three.js): flow data, centreline, the height grid of the surface under a flow, the draped film, and the flow map AquaFlow Render reads.
  - `src/components/preview/flowSurface.js`, `waterFlowLayer.js` (new): reads the triangles of the placed models under a flow and draws a see-through film with lines and wave fronts travelling downstream, white water on steep faces. One layer in the classic view (`FountainScene_v6.js`) and one in the Studio look (`StudioShowView.jsx`).
  - `editor/sceneEditor.js`: click-to-place on model surfaces (`beginSurfacePick`); `editor/waterFlowTool.js` and `editor/ui/WaterFlowPanel.jsx` (new): the tool and its panel; wired in `PreviewPanel_v5.jsx`.
- **AquaFlow Render 1.2.0** (`aquaflow/render`, second agent, then tuned): drawn flows wet the surfaces under them from a flow map seen from above (`flowMapTextures` in `engine.js`, `flowAt` in `siteShaders.js`), with the same fronts and white water as the Afar salt, plus lines along the flow and a faint self-light so the water shows where no lamp reaches. A flow on open ground gets a stone bed (`flowBeds` in `project.js`). Water features kept in a model's props are now merged by id with the project's list (`withKept`), so a fall an older Studio dropped is not lost when a flow is added.
- **Checked:**
  - Tests: 24 new Studio tests (flow geometry, layer, tool) pass; preview, engineering, project and designer suites 1,227 pass (3 line-array tests failed once while a headless browser ran beside them and pass alone). Render 31 pass (was 23).
  - Dev Studio, headless: drew a stream (four clicks and a double-click) and a spring (one click) through the real buttons on an empty project and on the Afar option-one model; changed the width and the direction in the panel. On the Afar model the stream crosses the paving, drops over the kerb with white water and runs onto the grass, in the classic view and in the Studio look.
  - Render: stills of a stream and a spring on the paving, a stream running paving → lawn → kerb → road, flows 340 m out on open ground; the pattern moves downstream between two stills 0.1 s apart. The Afar project without drawn flows renders as before (agent's before/after comparison: at most 1/255 on 34 of 518,400 pixels, taken before the look of drawn flows was tuned; one still looked at after).
  - Installed AquaFlow Render 1.2.0 (`--job`): a still of the drawn stream renders correctly.
- **On the Desktop:** `AquaFlowSetup-1.2.116.exe` (Studio); `AquaFlow Render Setup\` now holds 1.2.0 (installer, portable, updated notes).
- **Not done / limits:**
  - The Studio installer 1.2.116 was built but not installed or run; the tool was tested in the dev build only.
  - A flow cannot be reshaped after drawing (delete and draw again); adding or removing a flow is not on the Undo list.
  - Water lies on placed 3D models or the ground at height 0; it does not follow the Studio's own pool walls or decks. The Easy Fountain Design view does not show site models, so it does not show flows.
  - In Render a flow is subtle on strongly patterned paving (the Afar checker tiles); it reads well on plain and dark ground. Everything under a flow gets wet (grass, nozzle bodies). Final quality, video and the pool's mirror image of a drawn flow were not checked.
  - Projects with drawn flows need AquaFlow Render 1.2.0; 1.1.0 ignores them.
- **Bridge report:** not written (manual session, CLAUDE.md rule 3).

**2026-12-21 (Afar volcano show, both options): jets to the pylon shoulder; option two rebuilt with water in the nozzle channel and the geometry audit's fixes**

- **Asked:** jets as high as the place the user marked on a picture (the shoulder of the pylons, "more than 10 m"), for both options; in option two water where the nozzles stand, nozzles that show fully, and a check of the model's geometry; several agents to finish fast.
- **Jets, both options:** the shoulder is measured from the monument model (11.41 m). At full level the water tops 1 m above it: 12.07 m over the nozzles (was 8.47 m), 1.57 bar, 49.8 L/min per nozzle. Low patterns lifted to 85 %, so every pattern peaks between 10.3 and 12.1 m. Earlier tries today (13 m, 9 m, 20.7 m to the finials) were dropped as the user corrected them.
- **Option two** (`afar-op2-models.py`, `build-afar-op2.mjs`):
  - Cause of the dry channel: the Studio draws one water plane at world height 0, a disc of `params.radius`; basins and water levels are not used there, and the models stood 0.12 m up. The site is now lowered so the channel water is that plane; pool radius 8.75 m; the ditch has its own level (0.13).
  - Cause of the half-shown nozzles: the fixtures stood at the model nozzles' tip height, so the Studio's nozzle stood on top of the model's. Now the Studio nozzle's outlet lands on the model's tip (z 0.012), ring lights under water.
  - Water film over the salt as its own model, with falls into the ditch and into the channel; springs removed; nothing stands on the salt (the build throws if a fixture lands there).
  - Audit fixes: 10,223 terrace triangles (11.5 m²) were wound backwards and the Studio hid them (brown patches): terrace materials are now double-sided. Monument spots lifted out of the rock. Close-up orbit narrowed from 84° to 56° so a pylon no longer covers the cone. Coping level corrected to 0.600.
  - Render block and water features copied into the terraces model's props, so a Studio save no longer loses them.
- **Audit found correct:** the five GLB files hold all 3,199,859 triangles of the OBJ; centre, metres and Y-up are right (113 nozzles on r 8.100 ± 1.5 mm); both falls start on the real lips and land in water.
- **Checked:**
  - Option one: side views at 30, 70, 110 and 125 s show the water at the pylon shoulder.
  - Option two, dev servers: loads with no warnings (120 jets, 6 models, 2 falls); the stripped-copy test gives the same counts; side views 1.5 and 2.2 s after a 100 % pattern show the water at the shoulder in Render and in the Studio view; the Studio view shows water in the channel with the nozzles standing in it and the film on the salt.
  - Option two, installed AquaFlow Render 1.1.0: a still at 30 s renders correctly.
- **Files on the Desktop:** `Afar_Walallay_Volcano_Show.aquapkg` (19:23) and `Afar_Walallay_Volcano_Show_OP2.aquapkg` (19:29, 197 MB). Both need AquaFlow Render 1.1.0 (`AquaFlow Render Setup\`).
- **Not done / limits:**
  - Neither file was opened in the installed Studio (17 Dec build); only the dev build.
  - Option one still has the Studio's water plane under its channel floor (same cause as option two); the user asked for that fix in option two only.
  - Option two: slabs bridge about 20 % of the ditch ring and hide the rim fall there; the Studio shows the ditch dry; a few ragged shards show along the terrace crest in the Studio top view.
  - No video rendered.
- **Bridge report:** not written (manual session, CLAUDE.md rule 3).

**2026-12-21 (Afar volcano show, option one): why the water did not show on the other PC, water film for the Studio, AquaFlow Render 1.1.0**

- **Asked:** flowing water that shows; jets above 6 m but not much taller; no nozzles or lights on the salt; why the water flow is missing when rendering on another PC.
- **Cause found:** the Desktop project had been saved from the installed Studio at 18:14. That Studio does not know the `renderStudio` block or `engineering.water_features` and drops both on save, so the render lost the edge fall, the night look, the lamps and the lava glows. Site model props (and so `waterFlow`) survive a save.
- **Fix, AquaFlow Render 1.1.0** (`render/src/project.js`, `engine.js`, `desktop/main.cjs`, `desktop/package.json`):
  - Reads a copy of the render block and the water features from a site model's props (`props.renderStudio`, `props.waterFeatures`) when the project's own are missing.
  - The window title shows the version, so the copy on another PC can be checked. A title without a number is 1.0.0.
  - Leaves out model materials marked `extras.aquaflowFilm` (the Studio water film) and draws that water itself.
- **Water that shows in the Studio:** new `frontend/scripts/afar_water_film.py` makes a see-through film model with foam streaks on polar UVs that lies on the salt, runs outward and down the terrace edge; the Studio scrolls it (`aquaflowFlow`). Option one carries it as `Terrace-water.glb`.
- **Option one project** (`afar-volcano-models.py`, `fix-afar-volcano.mjs`):
  - Springs and their lights removed; the monument spots moved from the salt to the paving outside the channel (r 11.6 m). Nothing stands on the salt.
  - Jets: 9 m at full level (was 8.47) and low patterns lifted to 71 %, so every pattern peaks between 6.4 and 9 m. A first build at 13 m was dropped when the user said not that tall.
  - Render block and water features copied into the terraces model's props.
  - 250 fixtures, 406 patterns, none longer than 4 s.
- **Checked:**
  - Render tests: 23 passed.
  - Studio 3D view (dev build, headless GPU), close view of the salt at 12 and 13 s: white streaks on the salt and down the edge, salt still visible, film texture moved 0.14 per second; show camera at 12 and 30 s.
  - A copy of the project with the render block and water features stripped, as the Studio save does, loads with 1 fall, 5 glows, 22 lamps and 5 views, and renders correctly from the installed 1.1.0.
  - Installed 1.1.0: two stills 0.6 s apart differ on 9 % of the pixels (the water moves); the film is not drawn there.
- **Files on the Desktop:** `Afar_Walallay_Volcano_Show.aquapkg` (145 MB, 19:04); the user's Studio save kept as `Afar_Walallay_Volcano_Show_studio_save_18h14.aquapkg`; `AquaFlow Render Setup\` now holds 1.1.0 only.
- **Not done / limits:**
  - Not checked in the installed Studio (1.2.x from 17 Dec), only in the dev build. Flowing model materials exist since 1.2.111, so the film should move there too.
  - A project with the film opened in AquaFlow Render 1.0.0 would show the film as a pale opaque sheet; 1.1.0 is required.
  - No video rendered.
  - Option two is still in work (film, springs removed, jets, nozzle channel, geometry audit).
- **Bridge report:** not written (manual session, CLAUDE.md rule 3).

**2026-12-21 (Afar volcano show, option two): the same show built on the second site model from `OP2.rar`**

- **Asked:** extract `Desktop\OP2.rar` (option two of the model) with a second agent, understand it, use the same patterns and effects, and work out where the flowing water belongs; real water on the salt for both projects.
- **The model:** one Rhino OBJ (518 MB, 3.2 million triangles, Y up, metres). Laid out the other way round from option one:
  - centre: a small cone (lake at 2.55 m) on a flat lava field out to 7.7 m;
  - 7.6–8.6 m: an 11-sided channel about 1 m wide; the 113 nozzles moved to a ring of 8.10 m;
  - 8.6–10.75 m: the salt terraces, outside the nozzles, highest at the inner edge;
  - outside the coping: a ring ditch leading to four covered pump rooms.
- **Water path:** 8 springs come up in the larger spring pools, the water runs outward over the salt, falls over the coping into the ditch (10 L/s per metre), and a thinner veil falls from the inner shelf back into the nozzle channel (7 L/s per metre). Channel and ditch are pools at one level (0.40 m).
- **Rest as option one:** lava lake (the model's own lake surface) and lava flows, spatter and steam, night look, ring and monument lights, glows, circling close-ups on the two open sides, same song and the same 62 water patterns. 266 fixtures, 514 patterns, none longer than 4 s.
- **Scripts:** `frontend/scripts/afar-op2-models.py` cuts the OBJ into five GLB files (the Studio refuses a model over 60 MB); `frontend/scripts/build-afar-op2.mjs` builds the package from the original project.
- **Changed from the model:** the ditch material came out pure white and was made dark concrete; a dark ground ring was added beyond the road, as option one has.
- **Checked:**
  - Loads in the render with no warnings (128 jets, 5 models, 18 wet materials, 2 falls).
  - Twelve stills looked at: salt with white wave fronts, glassy pools and springs; both falls; lava lake; four circling frames; three wide shots.
  - A still at 56 s from the installed AquaFlow Render shows the volcano between the pylons with the terrace ring in frame.
- **File on the Desktop:** `Afar_Walallay_Volcano_Show_OP2.aquapkg` (195 MB).
- **Not done / limits:**
  - Not opened in the Studio's own 3D view.
  - No video rendered (the user renders on another PC).
  - The 10 cm step from the crust down to the inner shelf has no fall of its own; the shelf fall covers it.
- **Bridge report:** not written (manual session, CLAUDE.md rule 3).

**2026-12-21 (Afar volcano show, water on the salt): real water now runs over the salt terraces; springs added**

- **Asked:** "there isn't flow water on the salt ... I need real water flowing on the salt", for both Afar projects (option one and option two).
- **Before:** the salt only had a faint gloss; the spring pools looked like flat paint.
- **Render engine** (`render/src/engine/siteShaders.js`, `engine.js`, `project.js`):
  - Water running outward (`waterFlow.radial`) is now a thin sheet in travelling wave fronts with white crests, a net of fine white lines, and white water where it drops over a lip.
  - New `waterFlow.pools`: the materials named there are standing water, glassy and deep in colour, crossed by slow ripples and glints.
- **Option one project** (`frontend/scripts/afar-volcano-models.py`, `fix-afar-volcano.mjs`):
  - The five mineral-pool materials are pools; all salt materials carry the running sheet (amount 1, speed 0.8).
  - 7 springs: one foam jet (0.45 m) with a small light in the middle of each larger spring pool, found from the model's geometry. They run all through the show and swell on the beat. Groups *Terrace springs* and *Terrace springs lights*.
  - The fall from the terrace edge into the channel carries 10 L/s per metre (was 7).
  - Now 264 fixtures (113 ring nozzles as before), 514 patterns, none longer than 4 s.
- **Checked:**
  - Render tests: 23 passed.
  - Close-up stills of the salt before and after: wet salt, white wave lines, springs, rippling pools, the edge fall.
  - AquaFlow Render rebuilt and silently reinstalled; a still at 12 s from the installed program shows the springs and the water lines from the circling camera.
- **Files on the Desktop:** `Afar_Walallay_Volcano_Show.aquapkg` replaced with this build (145 MB); `AquaFlow Render Setup\` has the new installer and portable program, which this project needs.
- **Not done / limits:**
  - No video was rendered here (the user renders on another PC), so the motion of the water was judged from stills only.
  - The Studio's 3D view shows the springs but not the sheet of water on the salt; that is drawn by AquaFlow Render.
  - Option two (from `OP2.rar`) is being built by a second agent and is not in this commit.
- **Bridge report:** not written (manual session, CLAUDE.md rule 3).

**2026-12-21 (Afar volcano show): volcano effect, close-up camera, flowing water and the white light fixed; AquaFlow Render learned lava, glows and outward-running water**

- **Asked:** open `Desktop\Afar_Walallay_Volcano_Show.aquapkg` and fix the volcano effect, the camera shot of the volcano, the flowing water (make it look real) and the white light of the environment. Then: frame the close-ups like the user's reference picture (from above, about 40°, whole terrace ring in view) and circle.
- **Causes found:**
  - White light: every site material glowed at about 0.72 of its own colour, the ground and channel were unlit white and blue, and the project had no lamps at all.
  - Volcano: the lava was a spiral texture with grey runoff meshes.
  - Camera: the close-up looked straight down from inside the monument.
- **Fix, in the project** (`frontend/scripts/afar-volcano-models.py` patches the models, `frontend/scripts/fix-afar-volcano.mjs` rebuilds the package):
  - Models: glow removed from all site materials; dark night ground and a tiled channel floor; the caldera and fissures become lava flow materials; a new lava lake disc sits in the caldera.
  - Water: the channel is now a real pool (ring, water level 0.40 m) with the cone as an island; water runs outward over the terraces and falls from the terrace edge into the channel as a thin veil.
  - Light: night look, 12 bollard lights and 10 small terrace lights, a flickering crater glow and 4 flank glows.
  - Fixtures added to the design: 113 ring lights (one per nozzle), 5 small spatter jets and 2 fog nozzles in the crater each with a light, 10 monument spots. Total 250 fixtures (113 nozzles as before).
  - Show: the 62 water patterns are unchanged; each got a matching ring-light pattern, and steady patterns were added for the monument, lava light, steam and spatter. 406 patterns, none longer than 4 s.
  - Camera: the four close-ups are now orbits of 19 keys, 29.5 to 26.5 m away, 40° above, on the two sides where the pylons do not block the view. Wide shots are kept.
- **Render engine:**
  - Lava: a material named "Lava lake" / "Lava flow" (or `extras.aquaflowLava`) glows as drifting crust plates with bright cracks, or as a flow creeping downhill (`siteShaders.js`, `engine.js`).
  - `renderStudio.glows`: lights with no fitting, for fire and lava.
  - `waterFlow.radial`: water running outward from a point, with white lines where it breaks.
  - A pool's holes are islands (`levelAt`), and a fall under 20 L/s per metre only lightly stirs the pool.
- **Checked:**
  - Render tests: 23 passed (1 new). Studio tests over preview, easy designer and project: 773 passed.
  - AquaFlow Render rebuilt and silently reinstalled; stills at 12 s and 56 s from the installed program show the night scene, the lava cone and lake, the wet terraces, the lit channel and the framing of the reference picture.
  - The fixed project opens in the Studio (headless, on the GPU) with no errors other than the missing backend: Easy Fountain Design lists 120 nozzles and 130 lights, and the full 3D preview shows the dark site, the lit ring, the monument and the lava on the cone.
  - No video was rendered: a preview clip was started and stopped at the user's request; they render on another PC.
- **Files on the Desktop:** `Afar_Walallay_Volcano_Show.aquapkg` is the fixed project (143 MB); the untouched original is `Afar_Walallay_Volcano_Show_original.aquapkg`. `AquaFlow Render Setup\` has the new installer and portable program; the fixed project needs this version.
- **Limits:**
  - The Studio's own 3D view does not draw the veil fall or the moving lava; it shows the lake's crust picture. The full look is in AquaFlow Render.
  - The file grew from 114 MB to 143 MB (42,452 clips).
- **Bridge report:** not written (manual session, CLAUDE.md rule 3).

**2026-12-21 (render, swing nozzles): AquaFlow Render now has its own Falling water control for swing nozzles**

- **Asked:** add the swing-nozzle Falling water Show / Hide option to AquaFlow Render itself.
- **Window:** a new *Swing nozzles* section in the side panel appears when the project has 1D/2D/3D swing nozzles. *Falling water* can be:
  - *As in the project:* each nozzle's own Studio setting;
  - *Show on all*;
  - *Hide on all*;
  - *Choose by group:* the project's show groups, then engineering groups, then zones, each set to As in the project / Show / Hide.
  A line under it gives how many are hidden. It applies to the live view, stills and videos (`render/src/swing.js`).
- **Batch:** `--job` takes `"fallingWater": "project" | "show" | "hide"` or `{ "<group>": "hide", "<nozzle id>": "show" }` (a nozzle wins over its group). An unknown name stops the job with a clear error. The job result reports `fallingWaterHidden`.
- **Checked:**
  - Render tests: 22 passed (4 new).
  - Headless check of the window with River Park: the section shows *Dancers (9)*, and setting it to Hide hides all 9 in the frame.
  - Installed exe rebuilt and silently reinstalled. A `--job` still with `{ Dancers: hide, dance-5: show }` hid 8, and a job with an unknown group failed with the right message.
- **Bridge report:** not written (manual session, CLAUDE.md rule 3).

**2026-12-21 (swing nozzles): new per-nozzle option "Falling water: Show / Hide" for 1D, 2D and 3D swing nozzles**

- **Asked:** when swing nozzles move, the water falling back from the top of the arc clutters the look; add an option to make it disappear.
- **Setting:** every swing nozzle (1D, 2D, 3D) now has *Falling water* in its properties: *Show* (default, as before) or *Hide (vanishes after the top)*. Stored as `engineering.fallingWater: "hide"`; `motionOf()` gives `hideFall`, `showJets()` passes it on.
- **Where it applies:** with *Hide* the water rises as before and then dissolves within about 0.35 s past the top of its arc (drops vary a little so there is no hard edge). No water comes back down, there is no landing splash, and no spray is left where it would have landed. This works in:
  - the Studio 3D view (show and design modes, `EasyScene.js`, `fallVanish()`);
  - the full preview (`FountainScene_v6.js`);
  - AquaFlow Render (`waterShader.js`, outlet row texel 6 .y).
- **Checked:**
  - Studio tests: 77 files, 830 passed, including new tests for the field, the flag and the fade.
  - Render tests: 18 passed.
  - River Park render stills of the 9 swinging Dancers side by side, Show against Hide: the falling curtains under the arcs are gone with Hide.
  - AquaFlow Render rebuilt and silently reinstalled.
- **Not done / limits:** the setting only hides water in the picture; hydraulics, pumps and the show timing are unchanged. The Studio 3D view was checked by tests only, not in a screenshot.
- **Bridge report:** not written; this was a manual session, not a `LUXHUB-AUTO-2026:` task (CLAUDE.md rule 3).

**2026-12-21 (render): AquaFlow can now make rivers, falls, water walls and water running over sculptures, and import 3D models from other programs with their textures; "River Park" demo built and filmed**

- **Asked:** before a big project with buildings, rivers, pools, fountains, sculptures with water running over them, and water running down walls and over land, make sure AquaFlow can make all of it, can import 3D models from any program with their textures, and build a very realistic scene showing everything.
- **Import:** the Studio's *Import 3D model…* now takes GLB/glTF, FBX, OBJ+MTL, DAE, 3DS, STL, PLY, 3MF, USDZ or a ZIP (`frontend/src/project/modelImport.js`). Pictures can come in the ZIP or be picked with the model. Units are read from the file or guessed from the size, and Z-up models are stood upright. The result is one GLB with its pictures inside. Tested headless with FBX (with and without its picture), OBJ+MTL, a deflated ZIP, DAE, STL in mm, PLY and separate glTF. SKP (SketchUp) and Revit cannot be read: export them to FBX/OBJ/DAE first.
- **Render:**
  - Every pool now has its own water level (`basins[i].waterLevel`).
  - New `engineering.water_features` (`render/src/waterFeatures.js`):
    - **river:** sloped water whose waves and foam move with the current, rapids where it is steep, steps that become falls, stone banks;
    - **fall:** a sheet thrown from the lip at the speed the flow gives it, aerated lower down, with spray and stirred water where it lands;
    - **wall:** a water film down a face.
  - Weir and curtain fixtures are now drawn as falls instead of bubblers.
  - Site models with `props.waterFlow` look wet, with running streaks.
  - Water away from the main mirror level gets screen-space reflections.
  - Fixed blocky foam noise.
  - The Studio store, autosave and designer export now keep `water_features`.
- **Demo:** `frontend/scripts/make-riverpark.sh` builds the River Park (146 fixtures, 8 water features, 104 models, 20 bars at 120 BPM, 8 camera shots):
  - a building with a 9 m water wall on its facade;
  - a terrace pool falling 3 m into a plunge pool;
  - a river with a step weir and rapids;
  - a stepped rill down a grass slope;
  - an FBX sculpture (travertine colour + normal map) brought in through the importer, with water over its three bowls;
  - a plaza water wall;
  - a lake with fountains.
  The project is on the Desktop as `River_Park_Demo.aquapkg`; the film is `River_Park_Demo_720p.mp4` (40 s, 1280x720, Good quality, 960 frames, 47 min on the GT 730; the 6–10 s rapids shot was re-rendered with a better camera and spliced in).
- **Installed:** AquaFlow Render rebuilt and reinstalled with these changes; a still was checked through `--job`.
- **Checked:** render tests 18 passed (5 new), model-import tests 3 new, Studio store/project/designer/preview tests passed. Stills of every shot were looked at during tuning, and the film was checked on a contact sheet.
- **Not done / limits:**
  - The Studio has no tool yet to draw rivers, falls and water walls, and its 3D preview does not show them; for now they come from the project file.
  - Reflections in water away from the mirror level show only what the camera itself sees (no jets).
  - Terrain edges in the demo are on a 0.5 m grid.
- `session-report.json` not written: the session was not a LUXHUB-AUTO task (rule 3).

**2026-12-21 (research only): Erta Ale lava lake and Dallol brine springs as a fountain look; no code changed**

- **Asked:** find videos and photos of Erta Ale (Afar), understand the textures and the movement of the lava and the salt water, and think how to create that effect in AquaFlow.
- **Looked at:** 21 Wikimedia Commons photos (lava lake by day and night, spattering, Dallol vents and pools, Gaet'ale pond) and one 98 s night video of the lava lake (`Erta Ale Volcano, Ethiopia.webm`), measured frame by frame. No video of the brine springs was found (Commons search was down); the brine movement is taken from photos and published descriptions.
- **Measured on the lava video (close shots):** about 60 % black crust, 26 % dull red, 10 % orange, 3 % yellow, 1 % white-hot. The crack pattern is half changed after 2 s and fully new after about 8 s. Crust drifts 0.5-0.8 % of the frame width per second, faster toward the fountain, which swallows it. Fountain surges every 0.6-2.6 s; almost all flicker is below 1 Hz. Small flare-ups along the cracks live about 0.45 s.
- **Proposed (not built):** a "seethe" field kind in `frontend/src/show/patterns/waveLibrary.js` (moving cell seams + sink point + short burst events), lamps carrying the cracks and low frothy jets carrying only the bursts; a Dallol look with terraced pools, pulsing bubblers and lit fog; renderer work for pool colour per zone and a show-driven crust glow.
- **Limits:** on/off valves need 1 s on and 1 s off, so the fast spatter needs per-jet level control or pop-jet valves. The lava lake's present state is unclear in the sources (2025 dike intrusion, Hayli Gubbi eruption in November 2025).
- `session-report.json` not written: the session was not a LUXHUB-AUTO task (rule 3).

**2026-12-18 (PLC project): LC-C24 / LC-C60 release Stage 6 (RFQ package) done: all stages of the release plan finished; not released for production**

- **Asked:** Stage 6: RFQ package for the PCB / PCBA company and one command that makes every output again.
- **Decided:** Stage 5 approved; DP-18 A (IPC-A-610 Class 2 everywhere for the EVT lot). All 19 owner decisions are now taken.
- **Made:** `LuxuryCon-PLC/13_Manufacturing_RFQ/RFQ_LC-C24_C60_P2/` (cover letter, scope by phase A-E, response form XLSX with empty price fields, rules, 27 factory questions, PDF, all board files, design PDFs, calcs without our cost estimate, test and compliance documents, manifest, hashes) and its ZIP (46 MB, not in git). Generators `tools/lcplc/rfq_p2.py` and `tools/lcplc/build_all.py`. Final report `LuxuryCon-PLC/release/STAGE_6_REPORT.md`.
- **Checked:** `release/` deleted, `build_all.py` rebuilt everything in 10.4 min with every step passing (ERC 0, DRC 0 errors / 0 unconnected on all seven boards, release folders consistent), then check_release 71 passed, 0 failed. Rebuilt boards equal the committed ones; A-C24T only has some tracks cut into more pieces, with the same copper.
- **Not done / gates:** package not sent (needs contact data, NDA, owner approval). Before production: independent engineer review, maker DFM, EVT tests, certifier safety review, EMC and LVD lab tests, signed CE file, written release. Nothing tested.
- `session-report.json` not written: the session was not a LUXHUB-AUTO task (rule 3).

**2026-12-18 (PLC project): LC-C24 / LC-C60 release Stage 5 (production test, EVT plan, compliance plan, release check) done, approved 2026-12-18**

- **Asked:** Stage 5 of the release plan: production test specification and fixture, production-test firmware spec, EVT plan, CE compliance plan with draft DoC, and `check_release.py`.
- **Decided before the stage (2026-12-18):** Stage 4 approved; DP-16 A (buy an IEEE MA-S block), DP-17 A (acrylic coating, EVT lot half coated), DP-19 A (makers confirm 0.20 / 0.15 mm in 70 um copper in the RFQ).
- **Made:** `LuxuryCon-PLC/09_Testing_Validation/PT-SPEC-C24.md`, `PT-SPEC-C60.md`, `EVT-PLAN-C24-C60.md`; `05_Firmware/LCP-FW-PT-01_Production_Test_Firmware.md`; `10_Compliance/LCP-CMP-001_Compliance_Plan.md`, `DoC_DRAFT_LC-C24.md`, `DoC_DRAFT_LC-C60.md` (DRAFT, not signed); `99_Research_Evidence/RE-11_compliance.md`. Generators `tools/lcplc/test_docs.py` and `compliance_docs.py`; check `tools/lcplc/check_release.py` (also run by `design_check.py`). Report `LuxuryCon-PLC/release/STAGE_5_REPORT.md`.
- **Checked:** check_release 71 passed, 0 failed (designators, MPN and quantity across schematic, BOM, pick-and-place and PDF; .ioc pins; ratings vs calculations; evidence labels; TBD only with an owner). design_check exit 0, DRC still 0 errors / 0 unconnected.
- **Found:** BOM lines without evidence labels and TBDs without owners (fixed in the generators); EN 61131-2 is listed only as the 2007 edition and the EMC list found still names the 2005/2007 generic standards, so the lab must confirm the editions; an EU importer or authorised representative is needed.
- **Open:** DP-18 (IPC-A-610 Class 3). EMC test levels must come from the bought standards. No lab contacted.
- **Not done:** Stage 6 (RFQ pack) waits for approval. Nothing tested; no certificate.
- `session-report.json` not written: the session was not a LUXHUB-AUTO task (rule 3).

**2026-12-18 (PLC project): LC-C24 / LC-C60 release Stage 4 (manufacturing and assembly files) done, approved 2026-12-18**

- **Asked:** Stage 4 of the release plan: fabrication and assembly files per board, programming notes, STEP files.
- **Made:** `LuxuryCon-PLC/release/<board>_P2/` for all seven boards: Gerber X2, Excellon (plated and non-plated apart), IPC-D-356, ODB++, fabrication drawing PDF, BOM (CSV and XLSX), pick-and-place, assembly drawing PDF with pad-1 marks, assembly notes, `PROGRAMMING.md` (boards B), board STEP, SHA256SUMS. Assembly STEP per product in `release/products/` (not in git, made again by the script). Generator `LuxuryCon-PLC/tools/lcplc/fab/release.py`, check `fab/verify.py`. Report `LuxuryCon-PLC/release/STAGE_4_REPORT.md`.
- **Checked:** release.py 0 failed checks; BOM and pick-and-place name the same parts on every board; verify.py consistent; design_check passes (DRC still 0 errors / 0 unconnected).
- **Found:** the PCB maker's 2 oz copper guide asks for tracks above 8 mil (0.203 mm). Board A uses 0.20 mm, and the C60 input sections 0.15 mm. Routing the C60 boards with 0.20 mm left 5 and 3 crossings, so the Stage 3 boards stay and the owner decides (DP-19).
- **Open decisions:** DP-16 MAC address source, DP-17 conformal coating, DP-18 IPC-A-610 Class 3, DP-19 narrow tracks in 70 um copper.
- **Not done:** Gerbers not opened in an independent viewer; lifecycle, RoHS, MSL and most prices NOT VERIFIED; Stages 5-6 wait for approval; nothing tested. Stage 3 commit not yet on GitHub (push timed out).
- `session-report.json` not written: the session was not a LUXHUB-AUTO task (rule 3).

**2026-12-18 (PLC project): LC-C24 / LC-C60 release Stage 3 (PCB layout) done, waiting for the owner's approval**

- **Asked:** Stage 3 of the release plan: place and route the seven boards with real footprints, isolation rules, Ethernet stack, DRC zero errors.
- **Made:** layouts of A-C24R, A-C24T, A-C60R, A-C60T, B-C24, B60, C-LCBUS in `LuxuryCon-PLC/03_PCB_Design/KiCad/`, made by `LuxuryCon-PLC/tools/lcplc/pcb/` (own footprints, placer and grid router; `build_pcb.py <board>` in KiCad's Python). Ethernet stack and width `05_Engineering_Calcs/impedance.md`; board stack against the housing `board_stack.json` and STEP files in `export/`; layer pictures `release/stage3_layers/`; report `LuxuryCon-PLC/release/STAGE_3_REPORT.md`.
- **Checked:** `kicad-cli pcb drc` with schematic parity: 0 errors and 0 unconnected items on all seven boards (only silkscreen warnings). Stack and housing check, relay_fit, insulation (11 of 11) and impedance checks pass.
- **Corrected on the way:** real relay terminal pads, C60 input section arranged again, parts off the PS1 courtyard and the mounting hole, input series resistors 1.3 mm from the next group, router search limit and plane connections.
- **Open:** input groups 1.3 mm apart (not 4 mm, enough for 30 V functional); USB-C socket made for 1.0 mm boards; DMCV plug height; Samtec and Phoenix land patterns and some part heights NOT VERIFIED; the PCB maker must confirm the 6-layer stack with Tg 170. The layout areas in the report (Ethernet, regulators, isolation gaps, mains and relay copper, STM32 decoupling and crystals, heat) need review by an experienced layout engineer.
- **Not done:** Stages 4-6 wait for approval. No Gerber files; nothing tested.
- `session-report.json` not written: the session was not a LUXHUB-AUTO task (rule 3).

**2026-12-17 (PLC project): LC-C24 / LC-C60 release Stage 2 done, waiting for the owner's approval**

- **Asked:** Stage 2 of the release plan: pin-level schematics in KiCad with checks.
- **Made:** seven KiCad 9 projects in `LuxuryCon-PLC/03_PCB_Design/KiCad/` with PDF, netlist, BOM and ERC report per board; generator in `LuxuryCon-PLC/tools/lcplc/kicad/`; component values `05_Engineering_Calcs/schematic_values.md`; report `LuxuryCon-PLC/release/STAGE_2_REPORT.md`. KiCad 9.0.9 is installed for the current Windows user. Rebuild and check: `python design_check.py` in `LuxuryCon-PLC/tools/lcplc`.
- **Checked:** ERC 0 errors on all boards; 113 warnings, all for footprints that Stage 3 draws. KiCad netlists equal the circuit data and the `.ioc` pin files. BOMs are now made from the schematic data.
- **Corrected:** Ethernet current setting and centre taps, analog reference (new part U19), shared interrupt lines, different processor pins on the two products, R11 pulse load, RUN/STOP switch type. Full-load rating now 45 degC (C24R), 57 (C24T), 51 (C60R), 63 (C60T).
- **Open:** DP-15 (clock backup C10) before Stage 3; eleven parts without stock at the one assembler checked; some data sheets not opened (report, open items); review by a qualified electronics engineer before the layout.
- **Not done:** Stages 3-6 wait for approval. No layout or Gerber files; nothing tested. Do not send the P2 RFQ packs.
- `session-report.json` not written: the session was not a LUXHUB-AUTO task (rule 3).

**2026-12-17 (AquaFlow Render): separate render program with realistic water and light, plus the Lagoon film study**

- **Asked:** plan and build a render-only .exe with the picture quality of two reference films (made in other software); the scenes may be designed in AquaFlow.
- **Made:**
  - `aquaflow/render/`: own WebGL2 render engine and Windows program "AquaFlow Render" 1.0.0 (installer and portable exe in `aquaflow/render/dist`, not in git). Opens AquaFlow projects, live preview, stills, MP4 with the song, batch mode `--job`. Plan and result: `docs/design/AQUAFLOW-RENDER-PLAN.md`; use and build: `aquaflow/render/README.md`.
  - Film B as an AquaFlow project: `frontend/scripts/make-lagoon.sh` (187 jets, 259 lights, flames, water screen, 24 patterns on the film's own beat, camera track).
- **Checked:** 13 tests pass. The packaged exe made a full-HD still and a video with sound without a window. Pictures compared with the film by eye. The Odaa project (706 jets) renders too. GT 730: 2.6 s per 720p frame and 3.9 s per full-HD frame at quality Good.
- **Limits:** waves do not react to single jets; shadows only from what the camera sees; moving-head beams not checked in a picture.
- **Not done:** film A (building facade, half-round lake) is not designed yet. The exe is not code-signed and not installed. The field patterns of the Show Programmer make no clips for flames; the Lagoon uses plain bursts.
- `session-report.json` not written: the session was not a LUXHUB-AUTO task (rule 3).

**2026-12-17 (PLC project): LC-C24 / LC-C60 release Stage 1 done, waiting for the owner's approval**

- **Asked:** Stage 1 of the release plan: calculations as code, part choice, and the 14 owner decisions applied to the design.
- **Made:** six new calculation scripts in `LuxuryCon-PLC/tools/lcplc/calc/` (fuses, relay space, relay tracks, inputs, timers, cost), `LuxuryCon-PLC/release/STAGE_1_REPORT.md`, RE-10 v0.2, D-026 to D-029, and all P2 sheets, plans, BOMs, PDFs, RFQ packs, 3D models and renders built again. Rebuild and check: `python design_check.py` in `LuxuryCon-PLC/tools/lcplc` (was `stage0_check.py`).
- **Results (CALC):** full load up to 46 degC cabinet air (C24R), 57 (C24T), 52 (C60R), 63 (C60T). R variants up to 2,000 m, T variants up to 3,000 m. DP-14 B: housing 158 mm high (was 125) for both products, so all 250 V relay tracks stay on the outer layers. LC-C60R: outputs Q2.0 to Q2.7 moved to the top edge, analog and RS-485/DMX plugs to the bottom right.
- **Corrected:** the fast transistor outputs of Stage 0 could not switch off at 24 V; one DRV8844 replaces that circuit.
- **Open:** 2.6 mm gap between output groups at the relay terminals (certifier, before Stage 3); quote for the new mould and cover; mains fuse breaks 200 A only; parts listed as NOT VERIFIED in RE-10.
- **Not done:** Stages 2-6 wait for approval. No pin-level schematic, layout or Gerber files; nothing tested. Do not send the P2 RFQ packs yet.
- `session-report.json` not written: the session was not a LUXHUB-AUTO task (rule 3).

**2026-12-17 (PLC project): LC-C24 / LC-C60 revision P2, release Stage 0 done, waiting for the owner's approval**

- **Asked:** take both compact controllers from the design package to a PCBA-ready release, in stages, with an approval after each stage. Stage 0 corrects the P1 errors.
- **Made:** P2 of both design packages and RFQ packs; `LuxuryCon-PLC/release/STAGE_0_REPORT.md`, `DECISIONS_PENDING.md` (13 decisions), `12_Documentation/P2_change_log.md`, RE-10, LCP-FW-REQ-01, `05_Engineering_Calcs/` from 7 scripts in `tools/lcplc/calc/`. Rebuild and check: `python tools/lcplc/stage0_check.py`.
- **Main finding (CALC):** full load only up to about 25 degC cabinet air (C24R), 56 (C24T), 37 (C60R), 62 (C60T), with vent slots. The AC/DC modules are stated for 2,000 m only.
- **Not done:** Stages 1-6 wait for approval. No pin-level schematic, layout or Gerber files; nothing tested. Do not send the P2 RFQ packs before DP-01 to DP-03 are decided.
- `session-report.json` not written: the session was not a LUXHUB-AUTO task (rule 3).

**2026-12-17: Jumping jets can be turned, Edit in the 3D preview works, and patterns can jump (1.2.114)**

- **Asked:** in the user's project (obn.aqua) the jumping jets throw out of the pool and cannot be turned, Edit in the 3D preview does nothing, and a pattern makes the water slide over the land instead of jumping.
- **Causes:** jets imported from CAD have rotation 0. The Studio look covered the editor, and Edit framed every tree and building, so the fountain was a dark speck 118 m away. Pattern waves lowered the jet's level instead of cutting the water.
- **Made:**
  - Jet direction controls in Site Design and in 3D Edit: Aim into the pool, turn, landing distance, and a green / red landing arc (`engineering/jetAim.js`). New and CAD-imported jumping jets that would water the land are aimed into the pool.
  - Edit opens on the fountain with work light, pool outline, grid and its own sidebar tab. Turning past 90 degrees is saved correctly, and the 3D turn now matches the plan.
  - Patterns: a Jump switch with leap length (`show/patterns/jumps.js`), on by default for jumping jets, and a Jumps tab with 11 looks. Lamps stay on while the water is in the air.
- **Verified:** 2337 tests pass. Headless run with the user's file: select, aim, typed angle, gizmo drag, Jump switch, Jumps shelf, 2D aim, and the water lands in the pool.
- **Not done:** 1.2.114 installer is built in `aquaflow/desktop/dist` but not installed (the app was open). Landing distances are calculated with simple air drag, not measured on a real nozzle.

**2026-12-16 (PLC project): LC-C60 compact controller (LCP-DP-003) and manufacturing request packages for LC-C24 and LC-C60**

- **Asked:** from photos of a Siemens S7-200 SMART CPU SR60, research it and build our own version, then make files for both PLCs that can be sent to a PCB / PCBA company.
- **Made:**
  - `LuxuryCon-PLC/12_Documentation/LC-C60_Compact_Controller_Design_Package_P1.pdf` (LCP-DP-003, 38 pages, PROPOSED). LC-C60R (AC, 24 relays in 6 commons of 4, IRM-60-24) and LC-C60T (24 V DC, 4 fast + 20 high-side outputs). 36 DI in 5 isolated groups with 18 x ISO1212. Same CPU circuit and firmware as the LC-C24.
  - RE-09 (SR60 / ST60 facts from the maker's manual, IRM-45/60, ISO1212, output drivers, Finder 34.51 heat and spacing).
  - 6 C60 schematic sheets (+ 5 shared), 3 placement plans, 2 BOMs, 2 drawings, Blender model, glTF family, renders 21-25.
  - RFQ packages `LuxuryCon-PLC/07_Manufacturing_China/RFQ_LC-C24/` and `RFQ_LC-C60/`: request for quotation PDF, PCBA BOM per board, manifest, and a zip with the full design basis.
  - D-022, D-023; HW-131 to HW-140; R-26. LC-C24 schematics now mark the sheets shared with the LC-C60.
- **Not done / honest status:** no Gerber files and no routed layout. The PCB company makes the layout (RFQ line 1), and LuxuryCon approves the Gerbers before fabrication (gate G2). Nothing is tested or certified.
- **Open:** relay spacing (Finder asks 5 mm, layout has 1.6 mm); C60R heat 21.2 W against a 21.5 W limit (vent slots, thermal test first); ISO1212 stock; IRM-60 fuse rule and 115 V AC efficiency; RFQ contact and due date to fill in; NDA before sending.

**2026-12-16 (PLC project): LC-C24 compact controller, design package LCP-DP-002**

- **Asked:** from photos of a Siemens S7-200 SMART CPU SR20, study what it can do and design our own PLC of this type, programmable from AquaFlow, with everything a PLC manufacturer needs.
- **Made:**
  - `LuxuryCon-PLC/12_Documentation/LC-C24_Compact_Controller_Design_Package_P1.pdf` (LCP-DP-002, 37 pages, PROPOSED). Two variants:
    - LC-C24R: 100-240 V AC supply, 10 relays.
    - LC-C24T: 24 V DC supply, 10 transistor outputs.
  - Both variants: 14 DI, 2 AI, 2 x Ethernet, RS-485, DMX, LC-BUS for up to 8 LC-PLC modules, an option slot, and an STM32H563 with no Linux.
  - RE-07 (SR20 / ST20 study, from the maker's manual) and RE-08 (component evidence and Digi-Key prices).
  - Drawings and models: 10 schematic sheets, 4 placement plans, 2 BOMs, 2 drawings, a Blender model, glTF with modules, and renders 11-16.
  - Requirements HW-121 to HW-130, risk R-25, decisions D-020 / D-021.
- **Corrections from RE-08:**
  - Inputs: 14 x ISO1211, because the ISO1228 needs a field supply and has no stock.
  - Ethernet switch: KSZ8863RLLI (industrial temperature).
  - Power supply: the IRM-30 is 69.5 x 39 mm and gives about 23 W at 60 degC, so the C24R expansion feed is limited to 0.25 A.
  - FRAM: FM25V02A, so retentive memory is 16 KB.
  - RTC backup target is 7 days. The part is TBD, because a 1 F supercap gives only about 2.8 days.
  - RS-485 is rated 500 kbit/s.
- **DP-001 fix (rev P1a):** LC-DI32 / DI16 had "no field supply needed" for the ISO1228, which is wrong. Each group now has L+ and M on P40. The schematic, BOM and PDF were rebuilt.
- **AquaFlow link:** AquaFlow's Modbus TCP driver reads and writes holding registers only (FC03 / FC06). The C24 therefore mirrors all I/O into holding registers 40001-40099, so it works with AquaFlow without new code.
- **Verified:**
  - Every regenerated schematic, placement plan and render was looked at.
  - PDF pages were checked for overflow.
  - Workbooks were recalculated with 0 formula errors.
- **Not done / limits:**
  - No pin-level schematic, no layout and no Gerbers. Nothing is tested.
  - C24R heat is 12.1 W (CALC, with the PSU at 80 % worst case) against the 12.9 W plastic limit, so the thermal test comes first.
  - The PS1 61010 acceptance and its external fuse are open.
  - Many prices are "Quote".
  - `session-report.json` was not written (not a LUXHUB-AUTO task).

**2026-12-16 (PLC project): Siemens benchmark and a design package for the LC-PLC module family**

- **Asked:** research Siemens PLCs, design something better, with 3D (Blender), circuits and a detailed PDF to send to a manufacturer. The owner set the module family (DI 16/32, DQ 16/32, relay 8/16, AI 8/16, AQ 4/8, temperature 8/16, HSC 4/8), with 32-channel DI/DQ primary.
- **Made:**
  - `LuxuryCon-PLC/12_Documentation/LC-PLC_Design_Package_P1.pdf` (LCP-DP-001, 70 pages, PROPOSED).
  - RE-05 Siemens benchmark and RE-06 component evidence.
  - 11 functional schematic sheets, 17 PCB placement plans and 17 BOMs.
  - Blender model, glTF and 7 renders.
  - Generators in `LuxuryCon-PLC/tools/lcplc/`.
  - Requirements HW-100 to HW-120 (153 in all) and decisions D-017 to D-019.
- **Engineering changes, with reasons:**
  - DQ16 becomes DQ16H at 2 A per channel; a 16 x 0.5 A module would only be half of a DQ32.
  - DQ32 rated 1 A per channel only in the proposed aluminium housing; 0.5 A per channel in ME MAX.
  - DR16 rated 2 A per contact with all 16 on, as one column of relays across an 8 mm reinforced gap.
  - Temperature modules get one isolated area per module.
  - DQ32 plug pins: one L+ and one M per group, since 40 poles = 32 + 4 + 4.
  - Up to 40 modules per HEAD, matching SYS-004.
- **Verified:** workbooks recalculated with 0 formula errors; every schematic, placement plan, render and PDF page looked at; Blender renders with Cycles on the CPU (no Vulkan GPU on this PC).
- **Not done / limits:**
  - No pin-level schematic, no PCB layout and no Gerbers. Nothing is tested.
  - Driver, relay and plug prices are "Quote".
  - The aluminium housing (D-017) needs an owner decision and a thermal test.
  - The 6 W aluminium limit is an assumption.
- **Next:** send the PDF for phase A review and quotation; insulation coordination by a qualified engineer; site survey for valve data.

**2026-12-15 (PLC project): engineering foundation for LuxuryCon's own PLC, milestone M0**

- **Asked:** the master brief for a complete own-brand PLC (hardware, firmware, runtime, AquaFlow Engineering Studio), boards from China, product completed in Ethiopia. First assignment: twelve foundation documents, no boards yet.
- **Made** `LuxuryCon-PLC/` (start with its `README.md`): charter, four audits, 138 requirements, 24 risks, roadmap with milestone M1 task by task, decision log, first-prototype scope, site survey form, four architecture documents with five diagrams, technology selection, component research, China-Ethiopia matrix, cost model, four evidence notes with sources.
- **Proposed, not approved:** HEAD of two boards (Linux board and real-time board); PLC program runs on the real-time board; Raspberry Pi CM5, STM32H563, STM32G0B1, CAN FD, TI TPS274C65; own small runtime with bytecode; the first prototype is driven by today's AquaFlow through the existing S7 contract.
- **Corrects the earlier design pack:** valve outputs need an external freewheel path (driver chips alone fail with 20 W coils at 5 operations a second, 0.5 H assumed); ME-IO housing allows too little heat for DO-16; DMX data needs its own bus.
- **Cost estimate, no quotes:** first prototype about $114k-328k, without own staff, instruments, standards and lawyer. First real pump and valves after about 11-19 months, if the missing roles are filled.
- **Verified:** workbooks recalculated in Excel with 0 formula errors; links, document IDs, decision and requirement references checked by script; all five diagrams looked at.
- **Not done / limits:** no schematic, board, firmware or test. Blocked on valve voltage and current, pump drive type, a qualified electronics engineer, and a qualified review of the fountain wiring rules. Ethiopian duty rates are from 2019. The 3D models still show the old housing sizes.
- **Next:** milestone M1 in `Development_Roadmap.xlsx`; the first three tasks are the site survey, hiring the engineer, and running the existing contract on the purchased S7-1215C.
- `session-report.json` not written: drive E: is not connected and this was not a hub task.

**2026-12-15 (hardware research 2): own-brand controller — research report, modular design pack with eight diagrams and 3D, module specs, quote requests**

- **Asked:** deep research on building a PLC for AquaFlow that controls the fountain and the lights, ready for manufacture, with diagrams, 3D and everything needed. Kimi worked on the same question at the same time (`aquaflow/hardware/afc-1/`, not touched here).
- **Research:** six threads (fountain controllers on the market, platform routes, I/O circuits, standards and certification, manufacturing, what AquaFlow's own code expects). Report: `reports/AquaFlow fountain controller hardware.md` (about 12,000 words, sources on every figure); notes in `research_notes/AquaFlow fountain controller hardware/`.
- **Recommendation:** a family of modules around a bought-in computer module (Raspberry Pi CM5 + an output microcontroller), valve outputs first; sell a branded cabinet on the Siemens S7-1215C as the bridge. Every packaged fountain controller found is a DMX show player that switches no valves. AquaFlow's Siemens contract fixes the size: 16 pumps, 512 valves, 32 lights, 10 ms. IEC 60364-7-702 allows only unearthed SELV in the water (30 V DC max where people enter), which forces two separate 24 V domains.
- **Estimates (not quotes):** head + valve module 12-18 months and about $100k-250k outside spend; full five-module family about $180k-560k; cabinet bridge 2-5 months.
- **Made** `aquaflow/hardware/controller-family/`: `design-pack.html` (eight diagrams: system layout, two 24 V domains, valve output channel, safety chain and watchdogs, DMX port, rack sizing, cabinet power flow, timeline; a 3D view of modules, the 64-valve rack and its cabinet; parts, manufacturing data package, budget, next steps), `01-module-specifications.md` (targets for HEAD, DO-16, DI-16, AIO-4, DMX-4, PWR-MON), `02-quote-requests.md` (test lab, assembler, design partner), `data/terminals.csv` (98 terminals), `data/key-parts.csv`, `data/site-sizing.csv`, three `.glb` concept models, and the generator in `tools/`.
- **Against AFC-1:** the report supports its safety boundary, Verify-Arm-Start contract and security model, and lists seven changes: valve module first (8 outputs at 0.5 A against sites with 64-134 valves), write in the SELV rule, no flyback diodes, 1 s stream timeout, add the S7 / Art-Net / Modbus compatibility interfaces, drop PTP and 64 universes, reconsider the single-microcontroller platform.
- **Published:** the design pack as a private page, https://claude.ai/artifact/3yzwP6wLY9H3pfAJmxn6X3
- **Verified:** the page rendered once in headless Edge on the GPU and looked at: all eight diagrams, the 3D rack and the 3D cabinet. The three `.glb` files parse (header, lengths, 65 / 116 / 177 parts).
- **Not done / limits:** no schematics, board layouts or firmware. The 3D models are boxes at assumed sizes, not manufacturing CAD; they were not opened in another viewer, and turning and pointing at parts in the page was not tried (still frames only). No supplier, lab or design house was asked for a quote. PWR-MON differs from the report on purpose (monitoring only; valve current goes through fuse terminals in the cabinet). AFC-1 was read while it was still being written. `session-report.json` not written: drive E: is not connected.

**2026-12-15: AutoCAD plugin 1.2.0 — click anything in an existing drawing and say what it is; 1D/2D/3D nozzles have their own buttons (app 1.2.113)**

- **Asked:** all nozzles and items of AquaFlow in the plugin (1D, 2D, 3D and others); use an existing AutoCAD file: click lines, assign what they are, select similar ones.
- **Items:** the plugin already held all 893 catalogue items, but moving nozzles were hidden under "More…". New item window: Kind (24 groups, "Moving nozzles 1D / 2D / 3D" separate), Type, and a search over everything. New buttons: 1D, 2D, 3D nozzle, Fireworks, Air shooter, All other items. Groups come from the generated catalogue (`AF_PICK_GROUPS` in `cadLayerStandard.js`).
- **New** `tools/autocad/aquaflow_assign.lsp`, button "CLICK IT AND SAY WHAT IT IS" (replaces the two "I already drew…" buttons): click → which ones (everything connected / all that look the same, also turned symbols made of loose lines / only the clicked ones / whole layer) → what is it (basin, island, depth, land, pipe with size, guide, measurement, any item, or nothing). Small gaps can be closed, items can be spread along a line, an earlier choice is replaced, Undo takes it all back. The user's own objects are never changed. Send follows later edits, now also for pipes and loose-line symbols.
- **App 1.2.113:** "Update my design" now changes an item's type when it was changed in AutoCAD (`withCadType` in `cadExchange.js`; addresses kept, control review flagged). A type changed in AquaFlow is still kept.
- **Verified:** frontend 2,324 tests passed; plugin file tests passed. AutoCAD 2024 on a hidden desktop, real windows: basin, island, land, pipe, nozzles, lights, pumps assigned in an existing drawing, then moved/copied/deleted/changed and sent three times; the older buttons too. In a hidden copy of the 1.2.113 build: import 20 items, update → 13 nozzles became "Symphony 3D".
- **Installed on this PC:** AquaFlow 1.2.113 and plugin 1.2.0. Desktop: `AquaFlow-AutoCAD-Plugin-1.2.0.zip` (replaces 1.1.2) and both PDF guides.
- **Not done / limits:** AutoCAD asks "Always Load" again for the new files; the tests loaded the code directly, not through that question. The highlight of the chosen objects could not be seen on the hidden desktop. Lines inside a block need EXPLODE. Items deleted in AutoCAD stay in AquaFlow after an update. Very large drawings not tried. `session-report.json` not written: drive E: is not connected.

**2026-12-14 (15): Crossed Spires F2 music show — a camera track for the whole song (25 shots, smooth moves, cuts on the music)**

- **Asked:** add camera movement to the F2 music show, smooth, shot like a professional cameraman.
- **Done** (`frontend/scripts/program-crossed-spires-f2-music.mjs`, section "The camera"; no app source changed, the installed 1.2.112 plays it): one camera track over the 298 s (`render.cameraTrack`, camera mode "animated"), 25 shots, 319 keys. The package now opens following the camera; the fixed view "Music show" is still in the list of views.
  - *How it is shot:* the camera always moves (crane, dolly, slow orbit) and never jerks; it cuts only on a bar line where the music changes part, and on the air blasts; the wide shots stay in front of or behind the sculpture, where the two spires read as an X (from the sides they stand one behind the other).
  - *The shots:* down from the night sky to the road for the first blast · dolly behind the boxes · straight down for the boxes firing in turn (three times, also for two blasts) · push in on the smoking volcano · low and wide from the road for the blasts · beside a box along its five jets · crane moves in the choruses · a long lens from 32 m · the rods from the side over the walkway · low over the salt · and in the three quiet parts the camera walks on the walkway at eye height (1.72 m) under the laser arches, the water passing over the lens. It ends rising away into the night.
- **Checks built into the script (it stops if one fails), on the track as the app plays it, 20 samples a second:** the camera is never lower than 1.2 m, never inside the ring of jets, a box or the water of a laser arch (at least 0.5 m from the arch); never faster than 4 m/s or turning more than 20°/s inside a shot (actual: 0.1–1.5 m/s, most 2.7 m/s in the opening descent); at every one of the 15 blasts the foot and the 12.9 m top of the column are inside the picture 0.2, 0.8, 1.4 and 2.0 s after the shot.
- **Two faults the checks and the frames found:** the first curve dipped the camera under its lowest point on the way up (replaced by a curve that cannot pass a point's value between two points); nine shots were re-aimed after looking at the frames (two were washed out by standing too close to the ring, the others saw the spires edge-on).
- **Out (Desktop):** `Crossed_Spires_Roundabout_F2_Music_Show.aquapkg` rebuilt (replaces my build from (13); same show: 400 fixtures, 590 recipes, 43,304 cues, 0 issues, longest pattern 7.12 s); three frames `Crossed_Spires_F2_Music_camera_*.png`.
- **Verified:** read back from the package: camera mode "animated", 319 keys, 24 cuts, track from 0 to 298.4 s; largest camera step between two frames at 30 fps inside a shot 9 cm. Dev build, headless Edge on the GPU, Studio look, following the track: 75 frames (three per shot) and 15 blast frames looked at, then the 45 frames of the changed shots again, then 6 frames from the final package.
- **Not done / limits:** paused frames only — the moving picture was not watched and not played in the installed app. The picture test for the blasts assumes a 16:9 window. The camera is a picture of the show, not a site survey: on the real roundabout the road positions are in traffic.

**2026-12-14 (14): Crossed Spires new-music show — rebuilt on the song's true beat: patterns of 2-6 beats (max 3.4 s), water and lamps on the beat**

- **Asked:** the different patterns are good, but they are not in sync with the song's beat; the beat and the music must be felt; no pattern longer than 4 seconds; more happening — water that falls and rises again, spirals, ups and downs, shooting.
- **Why it was out of sync (measured, not guessed):**
  - The beat grid was wrong. The show used a beat tracker's result: 107.6 BPM and bar lines that jitter by up to ±0.17 s. The song is a steady **107.0 BPM** (0 ms drift over five minutes, beat 0 at 0.145 s).
  - The bars were wrong. The song is in bars of **six** beats and repeats one 13-bar round of 78 beats seven times (full band 28 beats → kick on every second beat for 22 → calm part, no drums, 28). Four-beat bars can never line up with it.
  - Water was commanded early by its flight time (up to 1.24 s), and most looks had periods of 5-20 s with no relation to the beat.
  - Measured on the old show: launches and lamp flashes were spread evenly through the beat (10 % within ±40 ms of a beat, where an even spread gives 14 %), best match with the kick half a second off.
- **New** `frontend/scripts/analyze-song-grid.py`: finds one tempo for the whole song (a comb over the onsets), takes the beat's place from the kick, reports the drift, and prints a per-beat chart (kick, bass, voice, loudness) from which the bar length and the parts are read. Result in `frontend/scripts/data/crossed-spires-new-music-grid.json`.
- **Show** (`frontend/scripts/program-crossed-spires-new-music.mjs`, rewritten): 136 patterns, each 2, 3, 4 or 6 beats (1.12-3.43 s), every one starting on a beat. Every look's period is a whole number of beats and its hit is placed on the pattern's first beat; water is commanded ON the beat (the launch is what is seen with the drum). Each round: a hit with the whole ring (lifted two beats earlier so its top stands on the hit) → a burst → full-band bars (spirals, turning half rings, running gaps, walls that stand and drop) → a run into the drive → the drive in two-beat moves (pulses, alternating jets, shots round the ring, a bouncing ball on every kick) → the water comes down → calm looks that sway in three beats → a rise → the lift. All 50 looks of the shelf's Water tab are used (1 to 6 times each), none twice in a row or within five patterns. In the band sections the lamps also beat (full on every beat, fading to the next: a "cut" layer on the lights only).
- **Also set in the project:** the Studio timeline's tempo map (107 BPM from 0.145 s) and the cached beat list, so snapping and the beat marks match the song. 21 section markers (Band in / Full band / Drive / Calm per round, Ending). The camera track keeps its 18 shots; its points were moved to the true beats and its cuts to the changes of part.
- **Out:** `Desktop\Crossed_Spires_Volcano_New_Music_Show.aquapkg` replaced (78 MB). The user's own `Crossed_Spires_Volcano_New_Music.aquapkg` is untouched.
- **Verified:** 46,170 clips, 0 compile issues (the limit is 50,000); longest pattern 3.43 s; model and song bytes identical to the user's file, engineering JSON unchanged. Sync measured from the compiled show against the audio: lamp flashes 42 % within ±40 ms of a beat (old show 10 %), water launches 27 %; best match with the kick at 0 ms for both. Tops 6.4-6.5 m in the band sections. About 20 paused Studio-look frames across one round rendered headlessly and looked at: the ring's top arriving with a white flash on the round's first hit, the lift before it, burst, travelling wave, surf, running gaps, shots round the ring just before and just after a beat (dim, then lit), bouncing rings, two-beat shots, the salt close-up and the view from above on the camera track.
- **Not done / limits:** not played in the installed app and not heard: the sync is proven by measurement against the audio file, not by ear. The app itself holds the song to the picture only within about ±40 ms in the 3D preview (`music/previewAudio.js` corrects larger drift), and Show Studio's own play button starts song and clock together without correcting; sound-card or Bluetooth delay comes on top and is not known here. A 6.5 m jet needs two beats to reach its top, so the top of a shot is seen two beats after its launch (on a beat again). The calm looks (Lake, Moving spot, Sparkle, Rain) flow and do not pulse — there are no drums there. If the lamp beat is too strong or too weak it is one number per kind of part (`PUMP` in the script). The frames are stills from builds made during the work; only three were rendered again from the final build. Another session was changing the app (1.2.112) and rendering at the same time; its files and processes were left alone. No app source changed, no test suite run. `session-report.json` not written (not a hub task).

**2026-12-14 (13): Crossed Spires F2 music show — volcano smoke (fog cloud) in the middle; laser jets no longer drop water on the walkway when they start or stop (app 1.2.112)**

- **Asked:** add mist (a cloud) in the middle to show the volcano's smoke; and the laser jumping jets must not touch the paving between the boxes and the salt pool when they start or end — the water has to go straight over the walkway into the salt pool, so people can pass under it.
- **Laser jets — cause and fix (app source):** in the Studio look the show is sampled 20 times a second and the levels are joined with straight lines, so a jet that is switched on or off passed through "half open" for 50 ms. The first and last water of every rod was drawn leaving slowly and fell short, on the paving. New `cut()` in `preview/studio/showHistory.js`: a jet that crosses open/closed between two samples switches at once, no in-between level. `EasyScene.js` uses it for jumping (laser) jets — stream, edges and drops. Other jets are unchanged. The classic view did not have the fault (its particles keep their launch speed).
- **Volcano smoke:** 12 high-pressure fog heads (`nozzle_fog_highpressure`, 10 nozzles each) on a ring of r 2.95 m around the sculpture base, 12 RGB lamps under them, one mist pump (`pump_high_pressure_mist_2_2kw`; the ring needs 10.6 L/min at 70 bar, the pump gives 11). In the show the smoke runs in 9 parts (intro, before each air blast group, the breaks, the end), each cue 2–3 bars, with flickering ember-coloured lamps (red, orange, amber) and a glow that fades after each part.
- **Smoke drawing (app source):** the Studio look had no drawing for fog nozzles (they showed as thin water jets). `EasyScene.js` now draws a fog nozzle as a cloud of soft puffs that rise, widen, drift with the wind, take the colour of their lamp, and hang on for 8 s after the nozzle closes. It does not depend on the optional "spray mist" setting.
- **Show now:** 400 fixtures, 590 recipes (ring 122, laser boxes 396, air 30, smoke 42), 43,304 cues, 0 issues, longest pattern 7.12 s (limit 8 s). The package opens in the Studio look (`render.studioLook: true`).
- **Out (Desktop):** `Crossed_Spires_Roundabout_F2_Music_Show.aquapkg` rebuilt (it replaces my build from (12)); new frames `Crossed_Spires_F2_Music_volcano_smoke.png`, `Crossed_Spires_F2_Music_laser_over_walkway.png`. The F2 base package and the two original Volcano files are untouched.
- **Verified:** frontend tests 234 files / 2,322 passed (one new test for `cut()`). In the page, on the final package: three laser jets checked every 7 ms over the whole song — `cut()` gave only closed or open (71,805 / 55,911 samples); the old joined level had 8,806 in-between samples. Paused frames (dev build, headless Edge on the GPU, Studio look): side view of box 1 at 8.9, 9.1 and 9.6 s — the rods leave the box, pass about 2.1–2.5 m over the walkway and land in the salt pool, nothing on the paving; smoke at 6, 10, 119 and 272 s — an orange-red glowing cloud around and above the sculpture, the air blasts break through it.
- **Built and installed:** `desktop\dist\AquaFlowSetup-1.2.112.exe` (replaces 1.2.111). Installed on this PC, silent install, exit 0 (AquaFlow was not open); product version reads 1.2.112 and the installed web bundle contains both changes (the cloud drawing and the `cut` switch for jumping jets).
- **Not done / limits:** not played in the installed app; paused frames only, no moving playback watched. In the classic view the fog shows only as a faint low spray — the tall cloud is drawn in the Studio look only. The 6 m cloud height is a picture target: real fog height depends on wind and air humidity. Fog heads and mist pump are library template parts, not a supplier's selection. On site, whether the first and last water of a real laminar jet clears the walkway depends on the nozzle's cutter and valve — the fix here is in the drawing, not in hardware.

**2026-12-14 (12): Crossed Spires F2 — music show for the Afar song, no pattern over 8 s, 12 m air blasts with the blast sound**

- **Asked:** a full pattern show on the F2 design (9) for the song at `youtu.be/eR9PhweCJk0`; no pattern longer than 8 s; good patterns with good lighting; the "compressors" (air shooters) must blast higher than 10 m, all six together, with a loud blast sound.
- **Song:** "Mayyu Kolle" (Afar, 2023), 298.4 s, 117.5 BPM, 147 bars of 2.03 s (`analyze-song.py`; kept in `frontend/scripts/data/crossed-spires-f2-music-analysis.json`). The song file itself is not in the repo.
- **Show** (`frontend/scripts/program-crossed-spires-f2-music.mjs`, new): every pattern lasts 1, 2 or 3 bars; the longest is 7.12 s. 548 recipes, 41,900 cues, 0 compile issues (the app's limit is 50,000 cues; a first version with more and smaller blocks hit it).
  - *Ring (90 jets):* 61 looks from the pattern shelf, each with its lights (`lookRecipes`), commanded early by the flight time. Lighting: colour by water height, two-colour swaps in the bass parts, cold colours in the breaks, white on the hits, green-gold-red in the finale; lamps at 70 %.
  - *Laser boxes (30 jets):* on/off only (the script stops if any laser cue is not plain 100 %): arches open / stand / fan open, rods on every second beat, darts on every beat, rods here and there, boxes firing in turn, boxes 1·3·5 against 2·4·6. Box lamps in three sets of opposite boxes, three colours that move one box on with each pattern.
  - *Air shooters:* raised from 9 m to 12 m in this package; 15 blasts, always all six in the same instant, never closer than 6.09 s (OASE refill 6 s), on the bars where the music hits (8.8, 47.5, 86.1, 92.2, 122.7, 132.8, 163.3, 177.6, 204.0, 220.3, 240.6, 246.7, 254.8, 275.2, 289.4 s). Six new 72 W RGBW lamps, one under each shooter, light the column.
- **Blast sound** (`frontend/scripts/mix-blast-sound.py`, new): AquaFlow has no sound effects, so the blast is synthesised (crack, deep thump, air rush, water column, the water falling back 3 s later; six shots a few ms apart) and mixed into the song at the blast times; the song is turned down under each blast. Measured: the first 0.3 s of a blast is about 11 dB louder than the song around it, no clipping (peak 0.99). Times in `data/crossed-spires-f2-music-blasts.json`; the show script fires the shooters from that file, so sound and water cannot drift apart.
- **Out (Desktop, all new files):** `Crossed_Spires_Roundabout_F2_Music_Show.aquapkg` (101.6 MB: model 50 MB, show 44 MB, song 7 MB), `Crossed_Spires_F2_song_with_air_blasts.m4a`, three frames `Crossed_Spires_F2_Music_*.png`. The F2 package and the two original Volcano files are unchanged (sha256 checked for the Volcano files).
- **Verified:** read back from the package: 375 fixtures, no recipe over 8 s, 15 air shots × 6 shooters at 100 %, 6,680 laser cues all on/off. Dev build, headless Edge on the GPU, Studio look, 18 paused frames at 9 moments from two cameras: the air columns stand about twice as high as the 6.5 m ring; arches, rods and box colours show.
- **Not done / limits:** not played in the installed app and the mix was not listened to (levels measured only). The 12 m in the classic view is taken from the 9 m measurement in (9) (9.05 m at 9), not measured again. Paused stills only, no moving playback. A new camera view "music-show" is the active view; no camera track. No app source changed, so no test suite run. `session-report.json` not written: drive E: is not connected.

**2026-12-14 (11): Crossed Spires new-music show — every block a different pattern (all 50 water looks, each once)**

- **Asked:** the "+ Add pattern" shelf has many more patterns, but the show in (10) kept repeating the same ones for the water; use different types of patterns.
- **What was wrong:** the 56-pattern show used only 30 of the shelf's 50 water looks and repeated several (Rolling wave 5×, Travelling wave 4×, Wave packet / Stadium wave / Tidal bore 3× each).
- **Change** (`frontend/scripts/program-crossed-spires-new-music.mjs`): the score is now 50 blocks, one for each of the 50 looks on the shelf's Water tab (24 wave kinds + 26 ready water looks), each used exactly once; the script stops if a look repeats and prints the unused ones (none). Looks are still placed by what the music does: slow looks that follow the melody in the calm parts (Lake, Moving spot, Soft breath, Pyramid, Grand swell, Valley), runs up to each drop (Sawtooth, Domino, Flame flicker), all-jets hits on the drops (Shot from the middle, Pulse, Water wall), sweeps on the vocal calls (Tidal bore, Surf break, Leap frog), stepping looks in the bass grooves, Ringdown and Echo on the last note. New score option `cycles` (a look runs a set number of times inside its block). Layers removed (they repeated looks). The user's five looks are still in. 27,000 clips, 0 compile issues.
- **Kept as in (10):** lighting (colour by height, deep palettes, lamps at 70 %), the 18-shot / 128-key camera track, 28 section markers, model, song, fixtures, groups.
- **Out:** `Desktop\Crossed_Spires_Volcano_New_Music_Show.aquapkg` replaced with the new version (69.1 MB). The user's own `Crossed_Spires_Volcano_New_Music.aquapkg` is untouched.
- **Verified:** model and song bytes identical to the user's file; engineering JSON unchanged; 271 fixtures, 12 groups, 100 recipes (50 water + 50 lights). Per-pattern heights from the compiled show: every pattern tops between 4.95 m (Heartbeat's narrow spike) and 6.5 m. Ring profile of each pattern printed at three moments: 50 different shapes. 22 paused Studio-look frames of the newly used looks rendered headlessly and looked at (Out from the middle, Radial ripple, Two running gaps, Sparkle, Soft breath, Crossfire, Firework burst, Heartbeat lub-dub, Pyramid, Domino, Standing wave, Ping-pong, Staircase, Spiral arms, Running gap, Rain, Valley, Flame flicker, Water wall): each reads as a different shape.
- **Not done / limits:** still not played in the installed app or heard against the sound; frames are paused stills, so the motion of each look was judged from the compiled levels, not from watching it move. 17 of the frames come from the build before two small fixes (Soft breath crests 0.5 → 1 to close a seam on the ring; Heartbeat lub-dub width 0.2); those two looks were then rendered again from the final build (5 frames), the other 31 looks not shown in a frame were checked by numbers only. No app source changed, no test suite run. `session-report.json` not written (not a hub task).

**2026-12-14 (10): Crossed Spires — full show for the new song from AquaFlow's own ready looks, with lighting and a camera track**

- **Asked:** look at the five patterns the user added by hand in `Desktop\Crossed_Spires_Volcano_New_Music.aquapkg`, then fill the whole song with AquaFlow's own patterns so it follows the music as people hear it (not only the beat), with good lighting. Added while working: a smooth camera flow, with close shots of the water running over the salt.
- **The user's file (read only, not changed):** five ready looks from the shelf back to back over 0-30 s (Rolling wave, Tidal bore, Shot from the middle, Heartbeat, Interference), each a `field` water recipe on the ring plus its paired light recipe; lights at the shelf's dim default (20-56 %); not placed on the music. The save also carried another project's show name, a 30 s song length and three foreign pattern definitions; the new file sets these right.
- **Song map** (`frontend/scripts/analyze-song-bars.py`, new: band energy per bar + a melody envelope): 132 bars at 107.6 BPM. Three rounds of calm part (no bass, melody alone, 6-7 bars) → sung chorus (6 bars) → bass groove (6 bars), alternately entered by a one-bar vocal call (bars 20, 59, 98) or a drop (bars 40, 79, 118), then a 6-bar last chorus and a fade from 291 s.
- **Show** (`frontend/scripts/program-crossed-spires-new-music.mjs`, new; data in `frontend/scripts/data/crossed-spires-new-music-*.json`): 56 patterns, all made by the shelf's own `lookRecipes` (30 different looks), water + lights pairs like the user's. Calm parts: slow looks whose height follows the melody (`field.music`), cool colours. Builds into every chorus; Tidal bore as the call; every jet at once on a drop; Rolling wave as the chorus figure each time (with Sparkle as a layer later); stepping looks in the grooves, commanded one flight time (1.24 s to 6.5 m) early so the top is seen on the bar line. The user's five looks are all used. 28 section markers. 30,240 clips, 0 compile issues.
- **Lighting:** colour follows the water height (red → orange in the choruses, blue / violet / green / ice in the calm parts), two-colour swaps in the grooves, white only on drops and the last note, green-gold-red on the last chorus. Lamp levels 70 % and deep colours: at 100 % the Studio look burns 90 close jets to pale white (seen in test renders at 22, 32, 45, 65, 100 %).
- **Camera:** `render.cameraTrack`, 18 shots, 128 keys, camera mode "animated". Cuts only where the music changes part; low and wide for a chorus; a crane from straight above down to the drop; three close passes over the salt showing the running water (33-42 s, 121-130 s, 208-217 s).
- **Out:** `Desktop\Crossed_Spires_Volcano_New_Music_Show.aquapkg` (73.9 MB, a new file; the user's own file is untouched) and four frames `Desktop\Crossed_Spires_show_camera_*.png`.
- **Verified:** model and song bytes identical to the user's file; fixtures, groups and engineering unchanged; dev build, headless Edge on the GPU, Studio look, 42 paused frames along the camera track looked at. Per-pattern top heights from the compiled show: choruses and drops 6.4-6.5 m, calm parts 5.1-6.1 m, heartbeat spikes about 5 m.
- **Not done / limits:** not played in the installed app and not heard against the sound (checked from the analysis and still frames only, no moving playback). Warm colours still read paler in the Studio look than the colour that is sent. The melody-following patterns keep their envelope if they are moved in time. No app source changed, so no test suite run. `session-report.json` not written (not a hub task).

**2026-12-14 (9): Crossed Spires F2 — the client's six boxes, 30 laser jumping jets, 6 air shooters**

- **Asked:** read (without touching) `Desktop\Crossed_Spires_Roundabout_Volcano.glb` / `.aquapkg` and the client's `Crossed-spires-roundabout f2.obj` / `.mtl`; give f2 the first model's textures; on each of its six boxes 5 laser jumping jets flowing to the salt pool; 6 "compressors" circling the sculpture.
- **f2 read:** Rhino OBJ, 1.06 M vertices, no object names, centre x 80 (the GLB's is x 40). It is the same roundabout (checked: one-sided parts sit in the same place to 0.1 mm) plus six "Concrete paving" boxes 2.0 x 1.17 x 0.66 m on r 8.90 - 10.07, every 60 degrees from the east, top level with the coping (+0.857 m), each on a low "Default" base.
- **Model** (`frontend/scripts/crossed-spires-f2-model.py`, plain Python, no Blender): the volcano GLB byte for byte with the boxes appended, so its textures and water materials are not re-encoded. `Desktop\Crossed_Spires_Roundabout_F2.glb`, 50.3 MiB.
- **Box texture:** first built with the volcano crust; the user corrected this: the boxes keep their own material. They now carry the MTL's "Concrete paving" on the OBJ's own UVs (one tile = 1.2 m). The two images the MTL names (`concrete_paving_1_2.png`, `concrete_paving_3.png`) were not sent (the Telegram archive holds only the OBJ and MTL files; nothing by that name on this PC), so a plain light-concrete tile is generated to the MTL's colour, after the client's own render (even light-grey blocks). The script embeds the real PNGs instead when they lie next to the OBJ.
- **Project** (`frontend/scripts/build-crossed-spires-f2.mjs`): reads the first package and keeps its 271 fixtures and 90 s show; adds 30 `nozzle_laser_laminar` (5 across each box, 0.36 m apart, leaning 35.5 degrees toward the centre, 3.8 m arch) each with a valve and an RGB light, a 4 kW VFD pump (1,654 L/min at 7.7 m), 6 OASE AirNozzle 24 air shooters on r 3.3 set to 9 m, and a 7.5 kW air compressor. 369 fixtures, 37 patterns, 15,300 cues, 0 compile issues. `Desktop\Crossed_Spires_Roundabout_F2.aquapkg`, 63.5 MiB.
- **Interpretation:** "compressor" was read as compressed-air shooters (water shots driven by a compressor), fed by one compressor in the plant area. Laser jets only switch on and off at full speed in the show (a slower jet would fall short, onto the paving).
- **Verified:** dev build, headless Edge on the GPU. Studio look at 36.9 s: concrete boxes, five arches per box landing on the salt slope, air shots above the ring. Classic view, measured from the scene's own emitters: arches land at r 5.5 m (slope is r 5.0 - 6.35), air shots peak at 9.05 m. The two original Desktop files have the same sha256 as before. Renders: `Desktop\Crossed_Spires_F2_overview.png`, `_laser_box.png`, `_plan.png`.
- **Not done:** not opened in the installed app; no test suite run (no app source changed). In the classic view the laminar arches are drawn thin and faint. The hub's `session-report.json` was not written: drive E: is not connected.

**2026-12-14 (8): Crossed Spires — new song from a video, no patterns (the user programs the show)**

- **Asked:** remove all patterns; turn `Downloads\video_2026-12-14_11-25-18.mp4` into a music file and put it in the project; leave the flowing water alone.
- **Song:** the video's AAC track copied out without re-encoding (ffmpeg `-vn -c:a copy`): 297.8 s, 128 kb/s stereo. Analysis: 107.6 BPM, 529 beats, 132 bars; drops near 46.6, 91.5, 134.1, 179.0, 221.6, 266.4 s.
- **Project** (`frontend/scripts/blank-crossed-spires-music.mjs`): `Desktop\Crossed_Spires_Volcano_New_Music.aquapkg` (54.3 MB): the model copied byte for byte from the last build (same sha256, water unchanged), the song embedded, tempo 107.6 BPM, show length 297.8 s, 0 patterns, 0 cues, no markers. 10 fixture groups kept for programming: ring, odd, even, six sectors, ring lights. Jets stay 6.5 m.
- **Verified:** dev build, headless GPU: model and song both found, 271 fixtures, 0 clips; water still moving. Not opened in the installed app; the song was not listened to.
- **Kept:** the earlier Tadele Roba show and the 90 s eruption design file on the Desktop are untouched.

**2026-12-14 (7): Crossed Spires music show — every section reaches 6 m**

- **Asked:** in `Crossed_Spires_Volcano_Afar_Music_Show.aquapkg`, make the water go up to 6 m.
- **Found:** the jets are 6.5 m, but the intro played at 35 % (2.3 m), the quiet sections at 45 % (2.9 m) and the mid sections at 75 % (4.9 m).
- **Changed** (`program-crossed-spires-music.mjs`): those sections now play at 6 m (`SOFT_M`, 92 % of the jet height); loud sections, drops and the finale stay at 6.5 m. Rebuilt the package on the Desktop.
- **Verified:** the compiled show sampled every 0.05 s: in every section every jet peaks at 6.0 - 6.5 m. Not re-rendered.

**2026-12-14 (6): Crossed Spires — real refracting water: calm pool, overflow running from the ring down the salt slope**

- **Asked:** the painted flow streaks were wrong: realistic water in the pool; the flow starts at the volcano's outer ring and runs down the diagonal salt slope; the glowing texture must show through; animated.
- **Model only** (`crossed-spires-volcano-model.py`; no app change, the installed 1.2.111 plays it): the two water parts are now transmission materials (ior 1.33, KHR_materials_volume written into the GLB after export), so the lava and the Dallol floor are seen through the water and bend with its ripples. "Pool water": flat ring r 0.9 - 5.0 at the coping level, round ripples drifting ~2.5 cm/s. "Overflow water": from r 5.0 down to r 6.335 following the client's sheet, ripples drawn out along the flow plus light foam, running downhill at 0.55 m/s (`aquaflowFlow`). Both rebuilt as clean polar grids (24,300 vertices) that meet in one circle. GLB 51.8 MB.
- **Verified:** Studio look and classic view, dev build, headless GPU: floor and lava visible through the water in both; two frames 0.7 s apart differ (the water moves). Frame rate in the headless test fell from about 2.4 to 1.8 per second (25 - 30 %) with the refraction; not measured in the installed app.
- **Limits:** in the classic view the salt floor reads brighter and more saturated than in Studio look. The foam is a moving texture, not simulated water; the pool does not splash where jets land.

**2026-12-14 (5): Crossed Spires — 6.5 m jets; running water from the volcano pool over the ring and down the salt; installer 1.2.111 built**

- **Asked:** pattern water higher than 6 m; a water flow from the volcano pool.
- **Jets:** full height 6.5 m (was 2.2 m). Lean cut from 4 to 2 degrees so the water still lands on the crust ring (~0.9 m out), not on the salt. Ring pump now 3,287 L/min at 13.6 m, ~11.3 kW: the build picks `pump_dry_centrifugal_15kw` (template values; verify with the supplier).
- **Water flow (model):** the client's two water sheets ("26 - Water over lava", "27 - Overflow water"), removed earlier because they were opaque, are back as a see-through film with soft foam streaks on polar UVs: from the volcano pool outward, over the ring, down the salt slope. Thinned from ~220,000 to 39,483 vertices; GLB 52.4 MB.
- **Water flow (app):** a model material with the custom property `aquaflowFlow: [du, dv]` (glTF extras, UV units per second) has its textures scrolled each frame in both views (`flowOf`, `applyFlow`, `ModelLayer.advance` in `modelLibrary.js`; hooks in `FountainScene_v6._update` and `EasyScene.onFrame`). Here 0.22 m/s outward.
- **Interpretation:** "from the volcano pool to the volcano" was read as the pool's water running outward and downhill (as the client's own overflow sheet has it). Reversing it is the sign of `aquaflowFlow` in `crossed-spires-volcano-model.py`.
- **Verified:** frontend 234 files / 2,321 passed (1 new). Studio look renders (dev build, headless GPU) at 41 and 46 s: streaks visible on the lava, ring and slope; jets 6.5 m. The movement itself is covered by the unit test and the UV check in the GLB (v grows outward), not watched as video.
- **Built:** `desktop\dist\AquaFlowSetup-1.2.111.exe` (replaces 1.2.110). **Installed on this PC (2026-12-14):** AquaFlow Studio 1.2.111, silent install, exit 0; the installed web bundle contains the flow code. Not opened and checked by hand in the installed app.

**2026-12-14 (4): Crossed Spires — coping ring as volcano crust; the salt floor glows in its own colours**

- **Asked:** the white ring between the volcano and the salt should look like the volcano; the salt texture should glow by its colours.
- **Model:** "10 - Coping stones" (r 4.73 - 5.0) now has the volcano crust material; the volcano texture covers r 5.05 so the fissures run across the ring. Dallol floor emission is now its colour map (a little more saturated; brightest on rim lips and knob tops), strength 1.5. GLB 50.5 MB.
- **Rebuilt:** the GLB and both packages on the Desktop. Checked in Studio look (dev build, headless GPU) at 30 and 41 s.

**2026-12-14 (3): Studio look shows the site's 3D models and the project's own layout; installer 1.2.110 built**

- **Asked:** with Studio look on, the sculpture and the 3D surroundings were missing and the show looked different from the classic view.
- **Found:** the show data and timing were the same in both views (checked paused at 20, 41 and 47 s). The picture differed: no site models, a circular pool drawn as its bounding square, the Studio camera ignored the saved camera views, and a leaning jet ignored `aimAzimuthDeg`.
- **Fixed:** `StudioShowView` draws the site models with the classic view's `ModelLayer` (from `siteModels`) and stands at the chosen saved camera view (`EasyScene.setView`); `poolShape` keeps a circular pool round; `showJets` / `outletsOf` lean a fixed jet toward its aim azimuth.
- **Verified:** frontend 234 files / 2,320 passed (3 new). Dev build, headless Edge (GPU), Crossed Spires in Studio look: sculpture, roundabout, lava and Dallol floor visible; same pattern as the classic view at the same times. Renders on the Desktop.
- **Built:** `desktop\dist\AquaFlowSetup-1.2.110.exe` (replaces 1.2.109, which was never installed). Not installed: AquaFlow was open on this PC. Not checked in the installed app.
- **Limits:** in Studio look the water still falls to pool level under an imported model's raised floor (hidden by the model) instead of splashing on it; the Studio's own basin water stays under the model.

**2026-12-14 (2): Crossed Spires — the 90 jets on a circle halfway between the sculpture and the inner coping**

- **Asked:** jets in a circle instead of the rounded square, right in the middle between the inner coping ring (the one closest to the sculpture) and the sculpture.
- **Measured in the GLB:** plinth corners reach r 2.83 m; the inner coping's inner edge is at r 4.725 m. Jets now on r 3.78 m, every 4 degrees (~0.26 m), same 90 jets, valves and paired lights; no nozzles added.
- **Lean cut from 10 to 4 degrees:** at r 3.78 the 10-degree lean threw the water ~1.5 m out onto the salt slope; at 4 degrees it lands ~0.6 m out (r ~4.4), inside the coping.
- **Rebuilt:** `Desktop\Crossed_Spires_Roundabout_Volcano.aquapkg` and `Desktop\Crossed_Spires_Volcano_Afar_Music_Show.aquapkg` (42,300 cues). Headless GPU renders (plan, close, overview at the eruption): water stays inside the volcano circle.

**2026-12-14: AquaFlow Studio 1.2.109 — installer built (imported models keep their own glow)**

- **In it:** `applyNightFill` (the classic view no longer overwrites a GLB's own emission, and leaves see-through materials alone), so the Crossed Spires lava, Dallol floor light and white-hot core show in the installed app.
- **Built:** `desktop\dist\AquaFlowSetup-1.2.109.exe` (181 MB). Frontend 234 files / 2,317 passed.
- **Not installed:** AquaFlow was open on this PC, so the install waits until it is closed. Not checked in the installed app yet.

**2026-12-12 (4): Crossed Spires — Dallol lit floor on the slope; 90 jets moved round the sculpture with a small eruption**

- **Asked:** after the client's two Dallol photos, make the salt slope's floor that kind of lit, detailed texture; remove the old lights and the nozzles in the centre; move the 90 jets to 0.5 m from the sculpture with a little volcano-eruption effect; no extra nozzles.
- **Floor** (`frontend/scripts/dallol_salt_texture.py`, used by `crossed-spires-volcano-model.py`): sulphur rimstone terraces round the ring with curvy cross rims, green / teal pools (lighter at the shallow edge, yellow-green film), popcorn crust (knobs at 3, 7 and 16 cm plus clusters), ochre / rust / white patches. Made in ring space (8192 round × 512 down the slope, no seam) on ring UVs. The light is in the floor itself: pools glow from below, rim lips are backlit, the crust glows softly (emission map, strength 1.2), plus relief normal and roughness maps. GLB 50.3 MB (`Desktop\Crossed_Spires_Roundabout_Volcano.glb`).
- **Removed:** the two slope LED rings in the model, the 72 salt LED bars, the 8 centre vents (fog, flame, red light) and the fog pump.
- **Jets:** the same 90 jets, valves and paired lights, now on a rounded rectangle 0.5 m out from the plinth (half-sides 3.14 × 1.52 m, corner r 0.5 m, one jet every 0.198 m), leaning 10° outward; lights 6 cm inside each jet, aimed outward 12°. 271 fixtures. Ring pump unchanged (5.5 kW VFD).
- **Shows:** 90 s design show re-written as an eruption (rumble, lava running round, spits, white-hot eruption, lava fountain throbs, flow back, ash bursts, final eruption). Music show re-made with the jets and their lights only: drops are now one bar of white-hot full ring then a bar of lava bursts; a new "eruption" look (random bursts) in the high-phrase rotation; low phrases throb lava red. 74 patterns, 42,300 cues, 90.4 MB. New camera view "Dallol floor close-up".
- **Verified:** headless Edge (GPU) renders of the design show (t 30, 40, 41) and the music show at drop 1 (95.6, 97.8 s): assets OK, no compile issues. Renders on the Desktop.
- **Limits:** the floor's knob relief is too fine to see from the road; the near-white eruption flash blooms strongly round the plinth (planned for the eruption moment). Still not in an installer.

**2026-12-12 (3): Crossed Spires — wet Afar salt after the client's picture; music show to "Tadele Roba — Afar"**

- **Salt slope** (`frontend/scripts/afar_salt_texture.py`, used by `crossed-spires-volcano-model.py`): replaced the polygon crust with the client's reference look — wet, glossy cream salt with a blue-grey water sheen and flow ripples running round the ring, pale tan staining, soft green Dallol pools (lime rim, dark green heart), a few rust specks. Made in ring coordinates (periodic, no seam) and resampled to the plan projection; glossy (roughness 0.32 / 0.2) with self-light 0.3 / 0.26 so it reads cream at night.
- **Song analysis** (`frontend/scripts/analyze-song.py`, numpy / scipy, no librosa): Tadele Roba — Afar (YouTube BKJZeVbHlow, downloaded with yt-dlp), 371.2 s, **123 BPM** (beat interval 0.476–0.500 s), 754 beats, 189 bars in 4/4. 18 sections; drops (energy comes in) at **95.1 s** (0.30 → 0.63) and **232.8 s** (0.31 → 0.61); energy falls away at **219.0 s** (0.67 → 0.25). Saved as `Desktop\Tadele_Roba_Afar_music_analysis.json` and inside the package.
- **Music show** (`frontend/scripts/program-crossed-spires-music.mjs`): `Desktop\Crossed_Spires_Volcano_Afar_Music_Show.aquapkg` (92 MB, model + song inside). 25 phrases (8 bars, cut at sections), 138 patterns, 44,048 cues. Low: slow ripples at reduced height, vents breathe red on the bar. Mid: odd / even jets on alternate beats. High: rotating looks (one lap a bar, sectors running back, halves trading on the beat, double ripple), flames on the downbeat, salt LEDs on the beat, ring colour per phrase. Drops: whole ring, flames, white flash on the salt for two bars. Breakdown: ripple, red throb, salt wave. Water leads the beat by 0.2 s; beat pulses land within 4 ms (median) / 21 ms (p95) of the analysed beats.
- **Verified:** dev build in headless Edge (real GPU): both assets OK, 44,048 cues; renders at 96 s (drop 1), 118 s (high), 224 s (breakdown), 240 s (after drop 2), and a day view. Renders on the Desktop.
- **Capture note:** Playwright `route.fulfill` cannot carry a ~90 MB package (the page closes during fetch): copy it into `frontend/public/` temporarily and fetch it from the dev server.
- **Limits:** the beat grid and sections come from DSP, not from a listened-through edit; check the phrase colours and looks by ear in Show Studio. Daylight still overexposes the light salt. Not in an installer (the installed 1.2.108 still overwrites model glow).

**2026-12-12 (2): Crossed Spires Roundabout — volcano centre, 90 running jets, Afar salt slope lit for the night**

- **Asked:** make the roundabout look like the client's two pictures; give the centre circle the volcano effect from the two videos (`VID_20191113_190553 (1).mp4`, `VID_20191113_190602.mp4`: a dark basalt crater with a glowing red-orange spiral of fissures, a white-hot core, a red plume of steam or flame); 90 running nozzles round it; the slope ring textured like Afar salt and lit to be seen at night.
- **Model** (`frontend/scripts/crossed-spires-volcano-model.py`, Blender 5.3 background): removes the two opaque light-blue "water" sheets that hid the lava and the slope in AquaFlow (in the client's pictures they were see-through). Centre: crust texture with spiral fissures and fine crust cracks, glow map, molten lava under the cracks, the old blue rim light turned into the white-hot core. Slope: Afar salt crust (polygons with raised white ridges, a little sulphur-yellow / ochre / brine staining, relief normal map, low self-light). Two warm-white LED rings (slope top and foot). Textures are made with numpy (fixed seed) and embedded as JPEG. `Desktop\Crossed_Spires_Roundabout_Volcano.glb`, 47.8 MB.
- **Project** (`frontend/scripts/build-crossed-spires.mjs`): `Desktop\Crossed_Spires_Roundabout_Volcano.aquapkg`. Circular pool r 4.8 m. 90 DN20 jets (2.2 m) on r 4.6 m, each with a valve and an aimed paired RGB light; 8 lava vents round the plinth (high-pressure fog + red light + flame jet); 32 + 40 linear RGBW bars on the salt slope; ring pump 5.5 kW VFD (1,912 L/min, 7.9 m), fog pump. 90 s show: steam and red light all through; the ring runs clockwise (wave), back counter-clockwise in the eruption with flames, ripples while a white wave runs round the salt foot, then a full ring with flames. 4 camera views made for the site.
- **Preview facts found:** elevated fixtures sit at `engineering.mountHeightM` above the preview water (y 0.02), not at fixture `z`; `catchAtM` stops the water at the crust. A light colours a jet only when aimed (`aimDeg` > 0). A chase gives each of 90 jets 1/90 of a lap (too short for water to rise): use a wave. The flame emitter ignores mount height and rises with level (100 % reaches ~8 m); 30 % gives a ~1 m tongue. Studio look does not draw site models: the project opens in the classic view. In a headless capture, classic-view water only runs when the show is loaded into `useICANPreviewStore` (`createFullShowPreview` + seek + play).
- **App change** (`components/preview/modelLibrary.js`, `applyNightFill`): the night fill no longer overwrites a model's own glow (emissive colour or map) and is not added to see-through materials. Test added.
- **Verified:** frontend 234 files / 2,317 passed. Dev build, headless Edge on the real GPU, medium quality: asset 1/1 OK, 368 fixtures, 3,728 cues; night renders at 16, 38, 60, 77 s (renders `Crossed_Spires_Volcano_*_night.png` on the Desktop).
- **Not done / limits:** not in an installer — the installed 1.2.108 still overwrites model glow, so the lava and LED rings look weaker there until the next installer. Daylight overexposes the white salt (as it does the white pylons). Real flame jets in a public roundabout need a fire-safety approval; the steam vents alone give the look. Hydraulics and light photometry are AquaFlow template values.

**2026-12-12: Crossed Spires Roundabout - an imported GLB site as an AquaFlow project**

- **Asked:** import `Crossed-spires-roundabout f(1).glb` (Telegram Downloads) with its textures and make an AquaFlow file.
- **Made:** `C:\Users\user\Desktop\Crossed_Spires_Roundabout.aquapkg` (55.9 MB) by `frontend/scripts/build-crossed-spires.mjs <template.aquapkg> <model.glb> <out.aquapkg>`. The GLB is inside the package as an imported library model (`assets/model_custom_2f680081-…`), with its SHA-256 in the asset manifest, so opening it on any PC puts the model in that PC's library. Project: no fixtures or cues yet, a 10 x 10 m rectangular pool, 0.6 m deep, on the model's volcano basin. The model is moved -40 m in X because its basin centre is at glTF (40, 0, 0), and it is locked.
- **Textures:** the GLB has no image textures; its look is 52 PBR materials (colours, metal, clearcoat, transmission). All of them are kept.
- **Model:** 2,920 meshes, about 1.87 M triangles, about 34 x 34 m, monument 10 m high. It is 3 MB under the 60 MB library limit.
- **Studio look off** in this project: the Studio look renderer (`StudioShowView`) does not draw site models; only the classic 3D view (`ModelLayer`) does. Turning Studio look on hides the roundabout.
- **Verified:** dev build in headless Edge. `openProjectBytes`: asset report 1/1 OK, model restored to the library (58,665,396 bytes), 1 site model. The front view shows the monument, coloured facets, paving, kerbs and lawn around the pool (`Crossed_Spires_Roundabout_Front_real_world.png` on the Desktop). Not opened in the installed app.

**2026-12-11: DMX output from the computer - Art-Net and sACN nodes, pumps and valves on DMX, a channel console**

- **Why:** the next jobs are fountains and lighting on DMX. Until now only lights on a USB-DMX cable ran from Show Studio; Art-Net output of Show Studio lights was "not done", and pumps or valves on DMX were refused.
- **Outputs** (`protocols/net_dmx.py`, new): one universe to an Art-Net or sACN (E1.31) node, 40 packets a second, same interface as the USB cable. Node address, or empty for broadcast (Art-Net) / multicast (sACN). The universe number on the network can be typed; without it Art-Net is universe - 1 and sACN is the universe. Optional own address for a PC with several network cards. On close: darkness, and for sACN the "stream ended" packets. Up to 16 universes in all, 4 of them USB cables.
- **Water on DMX** (`engine/usb_lights.py`): pumps, valves and nozzles with the channel layouts `V` (level 0-255) and `S` (on / off), plus fixed values. They follow the same show frame as the 3D preview. They need the safety kernel's permit (`pump_enable` for pumps, `valve_enable` for valves, both for nozzles); no kernel or an unreadable permit means 0. Flame, fog, laser, fireworks and plain equipment are refused. A colour test never starts water; a water test names one device, at a chosen level, with the permit.
- **Channels:** `GET /api/usb-dmx/frames` (what every universe sends now), `POST /api/usb-dmx/channels` (one channel by hand, back to the show after 30 s), `/channels/clear`. A hand value on a pump or valve channel needs the permit; on a channel with no device it needs a confirmation, because nobody knows what is wired there.
- **Show Studio:** the toolbar button is now **DMX output** (`studio/UsbLightsButton.jsx`, rules in `hardware/usbDmx.js`; settings stay in `studio.site.usbDmx`, old USB settings still load): 1 Outputs (USB cable or network node), 2 Lights, 3 Water on DMX (only when the design has pumps, valves or nozzles; off DMX until it has an address), 4 Test the lights, 5 Channels (512 cells, set one by hand). The status says when water is off and why, and that a network node does not answer.
- **Device Discovery:** the "Test" button no longer says "responded OK" when the engine refused the test; "Full On" in DMX Monitor now really sends; a line says what DMX Monitor is (a quick Art-Net broadcast test).
- **Verified:** backend full suite passed (64 tests in `test_usb_dmx.py`), frontend 234 files / 2,316 passed, production build OK. The real engine on a spare port with listeners on this PC: Art-Net universe 0 got `[128, 255, 0, 0]` for a red light at 50 %, sACN universe 2 got white on the W channel, 40 packets/s; the pump channel stayed 0 and its test and hand value were refused (no permit); a hand value on channel 50 reached the wire; E-stop put every channel to 0.
- **Not verified:** no physical node, cable, light, pump or valve. Broadcast and multicast on a real network (only unicast to this PC was sent). Water with the permit given was checked in tests only, not in the running engine. Not in an installer yet.
- **Limits:** Show Studio must stay open (3 s without it and everything is 0); scheduled shows do not use this output. No pan / tilt / gobo / 16-bit channels. No RDM, and no Art-Net node search in this dialog. The older Art-Net path in `engine/protocol_bus.py` (4 channels per light) is unchanged.
- **Session report:** not written - `E:\Burook platform development\Luxurycon\LuxuryCon-AI-Hub\bridge\` does not exist on this PC now.

**2026-12-11: AutoCAD plugin 1.1.2 - existing drawings follow the user's edits; second PDF guide**

- **Why:** the user asked how to edit an existing AutoCAD design for AquaFlow. The AquaFlow objects the plugin puts on top of the user's symbols and lines did not follow later edits: a moved symbol left its item behind, a copied one needed converting again, a changed pool kept the old outline.
- **Plugin** (`aquaflow_easy.lsp`, `af:follow`): items made with "I already drew them" carry `src=<handle>`, `sym=` and `all=` in AQUAFLOW XDATA; outlines made with "I already drew it" carry `src=` handles and `fp=` (size and place). On Send the plugin moves and turns items to their symbol, removes items whose symbol was deleted, adds items on new copies (when "all that look the same" was chosen), and copies changed outlines again. The Send message says what it followed. Clicking an AquaFlow item on top now counts as clicking the user's symbol. Ids keep the other XDATA strings.
- **Guide:** `docs/autocad-plugin-guide/existing-drawing.html` and its PDF (6 pages, real pictures). ZIP 1.1.2 with both PDFs on the user's Desktop; plugin 1.1.2 installed on this PC.
- **Verified:** real AutoCAD Electrical 2024, hidden: an existing drawing (pool of 4 separate lines, island, grass, 12 + 6 + 2 own blocks, pipe). Converted, sent, then edited (move, copy, delete, rotate, pool 1 m longer, island deleted): "2 moved, 1 removed, 1 added, 1 outline updated, 1 outline removed", every item on its symbol, basin 288 to 312 m2; a send without changes changed nothing; converting again added 0. Both sends imported in the installed 1.2.106: update matched 19 of 20 (the copy is new), basin 24 x 13 m.
- **Limits:** an item deleted in AutoCAD stays in AquaFlow after an update (delete it there too). Existing pipes and depth areas are drawn over, not converted. Items drawn as loose lines do not follow. Not tested: other AutoCAD versions, another PC, XREFs.
- **Note for tests:** a test AutoCAD stopped inside AF leaves DYNMODE at 3 in the user's profile; the test drawing script now sets it to 0 first, and the last run ended with 0.

**2026-12-11: 54 more ready-made patterns, and a search on the looks shelf**

- **New** (`show/patterns/readyLooks.js`): water 13 (Domino, Zipper, Crossfire, Ping-pong, Rain, Build-up, Echo, Threes, Two running gaps, Pyramid, Valley, Staircase, Heartbeat), 1D 8 (Metronome, Gate, Ripple fan, Rowing, Pendulum chain, Swinging pairs, Shiver, Breathing fan), 2D 10 (Lighthouse, Blooming circles, Square, Triangle, Nod, Diagonal, Gears, Snakes, Flower, Wild dance), 3D 7 (Drill, Whirlpool, Fan dance, Twin propellers, Helix, Rocking heads, Box step), lights 14 (Red and blue, Sunrise, Sunset, Aurora, Lightning, Strobe, Candle, Red heartbeat, Scanner, Three-colour step, Breathing rainbow, Ice crystals, Party, Forest). 126 looks in all. Each is changed like the others, in the side panel or the pattern creator.
- **Shelf** (`studio/LooksShelf.jsx`): a Find box (name and text, inside the chosen tab) and the number of looks on each tab.
- **Verified:** frontend 234 files / 2,308 passed; the new looks are in the tests for 8 jets in a line, 8 nozzles of each kind and 8 lamps. Dev build in a headless browser: one new look of each kind tried in 3D, and the search.
- **Installed:** AquaFlow Studio 1.2.108 on this PC. The installed app started on a hidden desktop with separate data: 126 looks on the shelf, Rowing added on 8 placed 1D nozzles.
- **Not verified:** real hardware.

**2026-12-10: AquaFlow Studio 1.2.107 - installer built and installed on this PC**

- **In it:** pattern layers, nozzles in a line, the 1D / 2D / 3D and light patterns (both below), and round depth areas in the CAD import.
- **Fixed before the build:**
  - The side panel says when a swing throws water outside the pool, with the button Make the swing smaller (`show/patterns/swingReach.js`; air drag is not counted). Only for moving patterns in the 3D show timeline.
  - Changing a nozzle's kind in the 3D editor keeps its height and valve link, and a fixed kind loses the swing data (`changeNozzleKind`).
  - A 3D head set to counter-clockwise turned clockwise.
- **Verified:** frontend 234 files / 2,307 passed. The installed app started on a hidden desktop with separate data: 8 generic 1D nozzles placed in a line in Site Design, a 1D look tried in 3D and added, and the warning for water outside the pool. These nozzles are 9.8 m high by default: in the 12 x 8 m start pool no swing stays inside, and the panel then says to make the water lower.
- **Not verified:** real hardware, another PC. Backend and desktop tests were not run again; their code did not change since 1.2.106.

**2026-12-10: Nozzles in a line, patterns for 1D / 2D / 3D nozzles, more light patterns**

- **Fixed, 8 nozzles in one line:** "clockwise" has no meaning on a line, so the jets ran in the order of their ids and the line closed like a ring. A line now has its own order and two ends, whichever way it lies (`show/patterns/lineGeometry.js`). Centre-out patterns move both sides together. The mirror pattern halves a line along the line.
- **Fixed, too many waves:** a ready-made wave starts with no more waves than the group can show, at least 4 jets per wave (`fitPattern.js`), also in shows made from music. The user can still set more; the panel then gives a hint.
- **New looks** (`readyLooks.js`): 11 for water (some for shooters, jumping jets, foam, mist, curtains), 9 for 1D, 9 for 2D, 6 for 3D nozzles and 13 for lights. The shelf has tabs, and looks that suit the chosen group come first. 1D looks also play on 2D and 3D nozzles.
- **Change them:** swing, path, left and right side (same, mirrored, fan), speed, heights and colours in the side panel; everything in the pattern creator, which now also takes lamp groups and shows the user's own jets. Colours: one, rainbow, running, fading, every other lamp, by height, in order.
- **Fixed, moving patterns:** a timing change now changes the movement too, not only the water.
- **Site Design:** the 1D, 2D and 3D nozzles were under Equipment. They are now under Nozzle, with buttons All / Fixed / 1D / 2D / 3D. The three generic ones got height, flow and pressure (estimates). The 3D editor's list has them too; its "Jet (1D/2D/3D)" were fixed jets and have new names.
- **3D head:** the turning head is now visible: three jets in the Studio look, a flat jet in the classic view.
- **Verified:** frontend 233 files / 2,299 passed, production build OK. Tests play every water look on 8 jets in a line, left to right, front to back and diagonal, with mixed-up ids; every moving look on 8 nozzles of each kind that can play it; every light look on 8 lamps. Headless browser: a 2D nozzle placed in Site Design, and one look of each kind tried and added.
- **Limits:** patterns already in a saved show on jets in a line will look different (the corrected order). Not tried on real hardware.

**2026-12-10: Easier timeline, stage 2 (first part) - layers in a pattern**

- **What:** select a wave pattern in the 3D show timeline and press **+ Add layer** (also on right-click). The looks shelf opens in layer mode: every picture, and the 3D view on pointing, shows this pattern with the look mixed in. Click adds it. Up to 4 layers on one pattern.
- **Each layer:** Highest wins / Add / Cut out, an amount, its own light colour (for example white sparkle on a blue wave), on/off, remove. The main wave has an amount too. **Watch** loops only this pattern in 3D while it is tuned.
- **New looks:** Sparkle and Pulse, also in "+ Add pattern".
- **How** (`layeredWave` in `show/patterns/wavePatterns.js`, editing in `show/patterns/layers.js`, `studio/LayersPanel.jsx`): `field.layers` and `field.mainAmount` in the wave recipe. Waves are mixed as 0..1 before lowest…highest, so each jet or lamp gets one curve, the pattern's height limits hold, and layers add no overlapping clips for the PLC. Valve times and pump flow are worked out on the mixed curve as before. Patterns without layers compile as before.
- **Kept in:** pattern files, My patterns, duplicate, the pattern creator, and a change of the main wave.
- **Speed:** a moving slider works out only the selected pattern; the show is compiled once on release.
- **Verified:** frontend 231 files / 2,274 passed. Production build in a headless browser with the Lebu 4-stems show: Rolling wave with white Sparkle tried, added, tuned, played, opened and updated in the pattern creator, undone to the original 59 patterns. On an existing on/off-valve pattern of that show the shortest valve opening stayed 1 s.
- **Limits:** wave patterns only, not recorded cues, beat patterns or Pattern builder curves. Where the lights of a pattern have their own curve (most of the Lebu 4-stems show) a layer changes the water only. A layer uses the same jets as its pattern. Not in Show Programming. Not tried on real hardware. Not in an installer yet.
- **Next:** idea 1 (one pattern maker) or idea 4 (every 2nd jet, the others, mirror) in `docs/research/easy-pattern-and-timeline-design.md`.

**2026-12-10: AutoCAD plugin 1.1.1 - user guide (PDF), ZIP for other PCs, round depth areas fixed**

- **Guide:** `aquaflow/docs/autocad-plugin-guide/` (`guide.html`, `build-pdf.py`, the PDF). 7 pages in simple English, with pictures of the real AF window and the real import of one worked example.
- **ZIP:** INSTALL, UNINSTALL, READ ME FIRST (`aquaflow/tools/autocad/package/`), the plugin files and the PDF. On the user's Desktop.
- **Fixed:** Other depth with the shape Circle was lost on import without a message (`cadExchange.js` read only polylines). The plugin now draws it as a closed outline, which 1.2.106 reads. The importer also accepts circles, from the next installer on.
- **Verified:** Circle, Free shape, Island, Other depth and Land in real AutoCAD Electrical 2024 (exact areas), then imported in the installed 1.2.106 and sent again: 14 of 14 items matched. Plugin 1.1.1 installed on this PC from the ZIP. Tests for `src/engineering` pass.
- **Seen once, cause not found:** in one test run the window came back before the circle and line clicks. The same step then worked in every later run, 20 of 20 in a repeat test. The guide says: press the button again.
- **Not verified:** another PC, other AutoCAD versions.

**2026-12-10: AquaFlow Studio 1.2.106 - AutoCAD made simple: type AF, press Send to AquaFlow**

- **Why:** the plugin needed a template, layer names and a dozen commands. In the user's AutoCAD Electrical the template made an Electrical project, and the command line and cursor prompts were hidden, so printed instructions were never seen.
- **Plugin** (`aquaflow/tools/autocad/aquaflow_easy.lsp`): `AF` opens one window in any drawing. Basin (rectangle, circle, free shape, island), items (one by one, in a circle, in a line), outlines and symbols that are already drawn, pipe, other depth, land, undo, Send. Sizes in metres. Prompts show at the cursor while it runs. The user's own objects are not changed.
- **Send:** writes only the AF- objects to `Documents\AquaFlow Drawings\<drawing> - AquaFlow.dwg` and starts AquaFlow with it. Items carry a permanent id (`cad-<drawing>-<handle>`), so sending again updates the same items.
- **Desktop:** `.dwg` / `.dxf` on the command line or from a second instance go through the open queue. The main process reads the file and sends `{ name, bytes }` (`open-drawing`).
- **Import:** a drawing made only with AF- layers shows a short list (`engineering/cadReadySummary.js`) and, when a design is open, asks: update / add, or start new. The full review is behind Show details and unchanged for other drawings.
- **Verified:** frontend 230 files / 2,262, desktop 61 and the full backend suite passed. Most of the AF window in real AutoCAD Electrical 2024 (rectangle, circle and line placement, one by one, undo, Esc, pipe, existing symbols, outline from separate lines, Send). That sent DWG in the installed 1.2.106: opened at start, imported 17 items, sent again to the running app, 17 of 17 matched.
- **Not verified:** Circle, Free shape, Island, Other depth and Land buttons were not pressed in AutoCAD. The Send button and the installed app were tested one after the other with the same file, not in one click. AutoCAD versions other than 2024.
- **Know:** AutoCAD asks about unsigned files in the plugin folder after each plugin update; the user chooses Always Load. An update keeps items that were deleted in AutoCAD, and keeps the AquaFlow type when an item was changed to another type in AutoCAD.
- **Also in 1.2.106:** the USB-DMX lights and the live looks below (first installer with them).

**2026-12-10: Easier timeline, stage 1 - the five fixes and live looks on the real fountain**

- **Live looks** (`studio/LooksShelf.jsx`, `show/patterns/looks.js`): "+ Add pattern" in the 3D show timeline opens a shelf over the lanes. Every ready-made wave and "My pattern" is a moving picture of the project's own jets. Point at one: it plays in the 3D view without the song, and the playhead stays where it is. Click: it is added at the playhead. Choose the group, the lights, the colour, or lights only. A label says when on/off valves or a shared pump limit the real water.
- **Trying a look** is `audition()` / `endAudition()` in `icanPreviewStore.js`: the show waits in `held` and comes back on close, on any transport action, on a button elsewhere and on leaving the panel. It is refused while the show plays. Preview only, no hardware output.
- **Fix 1, target:** waves and "All water jets" use jets only (`isJetItem`), never the pump and solenoid group.
- **Fix 2, time:** new patterns start at the playhead on the beat, and stop at the next pattern on the same jets (`show/placePattern.js`). A message says what plays at the same time.
- **Fix 3, covered buttons:** the pattern creator, builder, beat pad and menus are above the guidance bar.
- **Fix 4, undo:** one history for Show Programming and the 3D timeline (`store/studioHistory.js`), with Redo and Ctrl+Z / Ctrl+Y in the 3D timeline.
- **Fix 5, visible patterns:** a low 3D timeline shows only the song line (the Music button changes it). Show Programming folds groups without patterns, and the camera lane opens by itself only when there are camera keys.
- **Verified:** frontend 230 files / 2,262 passed, production build OK. Real UI with the Lebu 4-stems show at 1600 x 950: added at 60.07 s on the 134 perimeter jets (before: 256 s on the pumps), undo and redo across both views, 110 px of pattern lanes (before 14), 8 patterns in view in Show Programming (before 0).
- **Not verified / limits:** not tried on real hardware. In installer 1.2.106, installed on this PC: its own web files were checked in a headless browser with the Lebu show (try a look, add at the playhead, undo). The looks shelf is in the 3D show timeline only, not in Show Programming. Patterns added on top of others are not cut or replaced automatically.
- **Next:** the later stages in `docs/research/easy-pattern-and-timeline-design.md` (not started).

**2026-12-10: Show Studio lights straight from the computer on a USB-DMX cable (no Art-Net node, no PLC)**

- **Found:** Show Studio light programming never reached any PC light output. Studio clips live in `programmer.timelineClips`, which is not sent to the show engine, and the Art-Net path drops the type `lighting_master`. The site sync option "Art-Net from the AquaFlow PC" only changes timing.
- **New:** toolbar button **USB lights** (`studio/UsbLightsButton.jsx`, rules in `hardware/usbDmx.js`, saved in `studio.site.usbDmx`): choose the cable, channels and address of each light, "Give every light its own address", test colours, blackout. The lights follow the playhead and hold the look when paused.
- **Engine:** `protocols/usb_dmx.py` (DMX USB Pro type and Open DMX / FTDI type, found automatically), `engine/usb_lights.py` (the canonical show frame at 40 Hz, channel layouts with D R G B W and fixed values), `/api/usb-dmx/*`. New dependency: pyserial (requirements and engine spec).
- **Safety:** lights only. Dark on E-stop, blackout (held until "Lights on again"), dry run, 3 s without Show Studio, and on exit. Uses `lighting_enable`, not the master permit, so it never arms the water.
- **Limits:** 4 cables (about 512 four-channel lights). No pan / tilt / gobo. Show Studio must stay open; scheduled shows do not use the cable.
- **Verified:** backend 1,572 passed, frontend 226 files / 2,230 passed, production build OK. The real UI and API with the Lebu 4-groups show and a simulated Pro box: 128 lights, every channel equal to the app's own evaluator at three paused times, about 38 frames/s.
- **Not verified:** no physical cable or light. The Open DMX timing on real hardware. Not in an installer yet.
- **Not done:** Art-Net output of Show Studio lights (same cause as above); Art-Net channel layouts and universe numbering.

**2026-12-10: Research - easier water patterns, light patterns and timeline (no product code changed)**

- Report: `docs/research/easy-pattern-and-timeline-design.md` (walkthrough of the dev build with the Lebu 4-stems show, comparison with other tools, 10 ideas, staged order).
- **Found, not fixed:** "+ Add pattern" targets pumps and solenoids instead of jets; it places the pattern after the last one, not at the playhead; the guidance bar covers the pattern creator's name and Close button; undo is lost between Show Studio and the 3D timeline; the 3D timeline shows only 14 px of the pattern lanes at 1600 x 950 when the music lanes are open.
- **Next:** choose the first stage (recommended: the five fixes, then looks that play on the real fountain).

**2026-12-09 (late night): AquaFlow Studio 1.2.105 - AquaFlow CAD layer standard (AF- layers) and the AquaFlow AutoCAD plugin**

- **Goal:** draw in AutoCAD on AquaFlow's layers, then import the DWG and get every item as the exact AquaFlow item with no mapping step. Before, import reduced everything to 8 coarse types (a geyser and a laminar jet were both "nozzle") unless the drawing came from AquaFlow.
- **Layer standard** (`frontend/src/engineering/cadLayerStandard.js`, the single source):
  - 934 layers: 20 site layers (`AF-BASIN`, `AF-BASIN-ISLAND`, `AF-DEPTH-<ZONE>`, `AF-LAND-<SURFACE>` incl. `AUDIENCE`, `AF-PIPE-<TYPE>[-DN<n>]`, `AF-GUIDE`, `AF-MEASURE`, `AF-TEXT`), 21 family layers (`AF-NOZ`, `AF-LGT`, …, each with a default item) and one layer for each of the 893 catalogue items (`AF-NOZ-GEYSER`, `AF-LGT-UW_RGB_36W`, …).
  - Names are case-insensitive; an XREF prefix and a trailing `-note` are ignored.
  - Priority on one symbol: AquaFlow XDATA > exact item layer > `AF_ITEM` attribute > family layer > keywords.
  - The list for designers: `aquaflow/docs/AQUAFLOW-CAD-LAYERS.md`, `aquaflow/tools/autocad/AquaFlow-Layer-Standard.csv` (and `.json`).
  - Generated by `frontend/scripts/build-cad-layer-standard.mjs`: the plugin data, the lists and the backend table `backend/services/cad/af_layer_standard.py`. A test fails while they are stale.
- **Import:**
  - Backend (`services/cad/af_layers.py`, `recognition.py`, `importer.py`): exact `af_item` per candidate; AF-BASIN / AF-BASIN-ISLAND outlines; other AF outlines are never basins; pipe type and DN from the layer; land from closed outlines and hatches; guide lines; plugin symbols grouped by item layer.
  - Frontend (`cadExchange.js`, `CADImportDialog.jsx`): the exact library type, depth zone and depth, pipe type, guide paths, basin depth and name from the plugin's XDATA. The review shows "AquaFlow item: …". The client fallback reader also knows AF layers.
- **AutoCAD plugin** (`aquaflow/tools/autocad`):
  - AutoLISP commands: AFLAYERS, AFITEM (dialog: family + search over every item), -AFITEM, AFCHANGE, AFBASIN, AFISLAND, AFDEPTH, AFLAND, AFPIPE, AFGUIDE, AFMEASURE, AFCHECK, AFHELP.
  - Autoloader bundle (`PackageContents.xml`) and `install-autocad-plugin.cmd`.
  - Template `AquaFlow-Template.dwg/.dwt` (mm), `AquaFlow-Template-AllLayers.dwg`, and `AquaFlow-Example.dwg/.dxf`, all built by AutoCAD 2024 itself (`build_templates.py`).
  - **Installed on this PC** in `%APPDATA%\Autodesk\ApplicationPlugins\AquaFlow.bundle`. Remove with `install-autocad-plugin.cmd /uninstall`.
- **Verified:**
  - Backend: full suite passes; new `tests/test_cad_af_layers.py` (8 tests, including the AutoCAD-made example DXF).
  - Frontend: 225 files / 2,220 tests pass; new `cadLayerStandard.test.js` (12, real backend response). The production build passes.
  - AutoCAD 2024 console: the plugin created the layers, drew basin, island, depth zone (1.8 m), paving, DN65 supply pipe and guide, placed 6 items plus a plain circle in a millimetre drawing; AFCHECK reported 0 problems.
  - That DWG through backend and frontend: 7 exact items at exact positions and rotations, basin "Main basin" 200 m² with its island, deep zone 1.8 m, DN65 supply pipe, paving, 1 guide.
  - Installed app 1.2.105, real DWG path (AutoCAD conversion, packaged engine): the review lists Layer AF-NOZ-GEYSER ×2, AF-LGT-UW_RGB_36W, AF-LSR-RGB_20W, AF-PMP-SUBMERSIBLE_3KW, AF-VLV-SOLENOID_DN25_24V and AF-FOG-MIST_RING_PRO, all high confidence; 1 basin, 1 island, 1 pipe, 1 land area. Nothing was imported into the current project; no page errors.
  - Installer `aquaflow/desktop/dist/AquaFlowSetup-1.2.105.exe`: 181,069,969 bytes; SHA-256 `9f84455380d192cb7270b172568c8785871773088e096eb38ff18c7ed474227b`. Unsigned, no update feed published. 1.2.104 (built and installed in between) lacked the per-layer grouping.
- **Not verified:** the plugin inside full AutoCAD (Autoloader start, the AFITEM dialog, the interactive drawing commands). The core console has no Autoloader and no dialogs; only the script API was run.
- **Not done:** the desktop installer does not ship the AutoCAD plugin (it lives in the repository); AQFEXPORT (JSON) still exports blocks only.

**2026-12-09 (night): AquaFlow Studio 1.2.103 - AutoCAD ARC / ELLIPSE / POLYGON methods with exact measurements; the Studio Pro Pen tool in AquaFlow**

- **Research:** `docs/research/autocad-arc-ellipse-polygon.md`. It records each AutoCAD rule from the Autodesk 2025 help (ARC, ELLIPSE, POLYGON) and the two rules Autodesk leaves unstated, which AquaFlow decides: elliptical-arc angles are measured from the first axis, and an Edge polygon is built on the left of its edge.
- **ARC** (`engineering/drafting/shapeDraft.js`): before, only 3-Point. Now all 11 AutoCAD methods:
  - 3-Point; Start, Center, End / Angle / Length; Start, End, Angle / Direction / Radius / Center; Center, Start, End / Angle / Length; Continue (Enter at the first prompt, tangent to the last open line or arc).
  - AutoCAD's sign rules: a negative angle draws clockwise; a negative chord or radius gives the major arc. "Length" is the chord. Ctrl on the click (and in the preview) switches the direction.
  - The result reports radius, included angle and direction, arc length, chord and centre, plus the segment area when the arc is closed by its chord.
- **ELLIPSE:**
  - **Changed:** `EL` now starts with AutoCAD's default, Axis-End (two ends of one axis). Center is the `C` option or the Center method.
  - New: Rotation (0–89.4°) and Elliptical Arc (Angle and Parameter modes, Included angle).
  - The result reports major × minor, area πab, perimeter (Ramanujan II) and arc length (Simpson's rule).
  - A level ellipse now becomes an exact *Elliptical* basin. Before, it became a 72-sided freeform outline.
- **POLYGON:**
  - AutoCAD prompt order: sides → center or [Edge] → [Inscribed/Circumscribed] → radius.
  - New Edge method.
  - **Changed:** a *typed* radius draws the bottom edge level, as in AutoCAD. Before, it followed the cursor. To set a rotation, type `2<90` or pick the radius.
  - The result reports side, circumradius, apothem, perimeter and area, computed from the exact side length.
- **Designer:**
  - An "AutoCAD method…" list under every shape grid (pool, land, depth). It answers the options for you; typing the options by hand gives the same result.
  - Ctrl+K entries such as "Arc: Start, End, Radius".
  - A live radius/angle label in the preview.
- **Pen tool from AquaFlow Studio Pro** (aquaflow-ui-pro `d3c27f4`):
  - `freehand.js` and its 46 tests, `penOverlay.js`, `PenToolPanel.jsx` (native controls replace the Pro `ui/` kit), and the CSS block in `styles/globals.css`.
  - Wiring as in Pro: Pen tool button, Shift+P, `PEN` command, Pen cell in the shape grids, Pen button in the command bar, Pen settings and the fix bar (smooth, perfect shape, straighten, as drawn, undo fix, accept).
  - Ported with its 6 UI tests.
- **Bug found by the new UI test and fixed:** after choosing from the method list, focus stayed on the list, and the designer ignores keys while a list has focus, so typed points were lost.
- **Verified:**
  - frontend 224 files / 2,208 tests pass (was 220 / 2,121). New: `autocadMethods.test.js` (31 tests, hand-computed values), `PoolGeometryDesigner.autocadMethods.test.js` (4), the pen tests (52). The production build passes.
  - Headless Edge on the dev app: Ellipse ▸ Center gave an exact 12 × 7 m elliptical basin with area and perimeter; the Start, Center, End preview flips to clockwise with Ctrl; a freehand loop became a clean basin outline with the Pen bar. No page errors.
- **Installed 1.2.103 on this PC** over 1.2.102 (Studio Pro 1.3.0 untouched):
  - Installer `aquaflow/desktop/dist/AquaFlowSetup-1.2.103.exe`: 181,032,740 bytes; SHA-256 `2c75fa5a0dfad52465f2fff4ee03774cd843b5a35a3b73df3faa20212f1dc75a`. Unsigned, no update feed published.
  - Fresh Python 3.12 engine, which also ships today's backend restructure and the merged AI show generator. The packaged engine answered `/api/health` with 200 in 4 s.
  - Installed-app check, on the current project with every drawing undone and nothing saved:
    - Ellipse ▸ Center: 12 × 7 m, area 65.973 m², perimeter 30.364 m.
    - Polygon ▸ Edge: hexagon with side 4 m, area 41.569 m².
    - Arc ▸ Start, End, Radius −5: 253.740°, length 22.143 m, centre (8, 9).
    - Pen: a loop became a smooth outline and the fix bar appeared.
    - Afterwards the basin was back to 96.0 m². No page errors; the app closed cleanly.
  - Observed: an arc basin outline is stepped every 5°, so the canvas shows 67.288 m² where the exact area in the command line is 67.357 m² (0.1 %).
- **Not verified:** the pen with a real stylus or touch screen; Ctrl direction switching by hand (only scripted, and in the dev app).
- **Not done:** ARC Continue is offered only after an open line or arc drawn in this designer session, not from imported CAD entities; there is no isometric ellipse (AutoCAD's Isocircle).

**2026-12-09 (evening): Show Studio logic out of components/; the three AI show generators merged into one**

- **Show Studio:** `components/programmer/studio/` held 23 React components and 51 logic modules (an earlier note said about 100; it was 51). The logic now lives with its domain:
  - `show/` (showModel, showBlocks, compile.worker)
  - `show/generator/` (arc planner → phrase search → plan render, site capability, fountain design reader, light script, metrics, eval corpus)
  - `show/patterns/` (pattern libraries, presets, motion and wave patterns)
  - `music/` (beat sync, beat pattern, FFT, music and stem analysis plus their three workers)
  - `ai/` (compose, critic), `hardware/` (PLC and site sync, hardware follow), `hooks/` (useShowDocument)
  - The studio folder keeps only components and CSS, and a structure test enforces that. 22 logic tests moved with their modules; 15 UI tests stay with the components.
- **AI show generators:** `audio_choreography.ChoreographyGenerator` (Phase 1, behind `/api/ai/generate`, used by Show Studio), `prompt_show_generator` (AQ-S3-001, `/api/ai-show/*`) and `fixture_choreography` (AQ-S3-003, `/api/choreography/*`) are now one engine, `backend/services/ai/show_generator.py`:
  - one prompt interpreter, one section arc, one fixture-aware track builder, revisions, and `generate_show(prompt, fixtures=None, ...)`;
  - without fixtures it choreographs a generic fountain (pump, lighting and the effects asked for);
  - all three endpoints keep their response shapes;
  - visible change: Show Studio's rule-based composer now gets sections that follow the prompt's mood (intro / build / peak / release / rise / finale / outro) instead of a fixed intro / verse / chorus / outro;
  - also fixed: "no lights" and "no water" now switch those tracks off, and explicit durations under 8 s are honoured.
  - `audio_choreography.py` became `show_analysis.py` (the analyzer and suggestions only).
  - The learned-pattern generator (`/api/ai/learned/*`) is a different approach and stays separate.
- **Verified:**
  - backend 1,522 passed / 0 skipped (new: the `/api/ai/generate` contract test, which also passed on the old engine before the change, and 7 merged-engine tests). The original tests of both merged generators pass with their assertions unchanged.
  - `validate_ai_show_generator` and `validate_choreography_engine` pass.
  - frontend 220 files / 2,121 passed; production build bundles all four workers.
  - `npm run eval:shows` runs (plan-v1 72.8, 100 % pass).
- **Not verified:** Show Studio's AI composer in the installed app (it needs a rebuild); the composer's proposals now have up to 7 sections instead of 4, a deliberate change worth a look by eye.

**2026-12-09 (later): Code structure: grouped by domain (ADR 0001); DevTools no longer open at startup**

- **Research:** convention sources for large FastAPI apps (group by domain, not by file type), feature-first React (Bulletproof React), PyPA flat vs src layout, lean repository root plus ADRs. Summary, sources and decision: `aquaflow/docs/adr/0001-repository-structure.md`. Rules for new code: `aquaflow/docs/STRUCTURE.md`. Every moved path (423): `aquaflow/docs/adr/0001-file-moves.md`.
- **Repository root:** now only README, CLAUDE.md, CURRENT_STATUS.md, `aquaflow/`, `docs/`. Guides are in `docs/guides/`, design contracts in `docs/design/`, research in `docs/research/`, release notes in `docs/releases/`, and old plans, audits and hand-overs in `docs/archive/` (marked non-authoritative). `install.py` moved to `aquaflow/`; the water-renderer prototype moved to `aquaflow/tools/`.
- **Backend:** `engine/` split into `ican/`, `siemens/`, `discovery/` and `simulators/`. `services/` split into 11 domain packages. The top-level `ai/` package merged into `services/ai/`. 48 loose scripts moved to `scripts/` (validators in `scripts/validation/`). Routes renamed to `<domain>.py`, so `phase6/7/9_routes` are now `safety_transport`, `compiler_diagnostics` and `geometry`. The engine no longer imports the HTTP layer (I-CAN status provider hook).
- **Frontend:** `src/utils/` dissolved into `api/`, `project/`, `show/`, `runtime/`, `hardware/`, `telemetry/` and `rendering/`. `components/panels/` grouped into 9 domain folders. All tests are now in `__tests__/`.
- **Enforced by:** `backend/tests/test_code_structure.py` (17 tests) and `frontend/src/__tests__/codeStructure.test.js` (4 tests), both checked by planting violations.
- **DevTools fix:** the app opened the Chromium inspector on every launch (`AQUAFLOW_DEVTOOLS !== "0"`). DevTools are now opt-in with `AQUAFLOW_DEVTOOLS=1`, and View → Toggle Developer Tools (Ctrl+Shift+I) opens them on demand. It takes effect in the installed app after the next build.
- **Verified:** backend 1,511 passed / 0 skipped (was 1,473 / 21 skipped; the fix-strategy tests now find their report). Frontend 220 files / 2,120 passed. Desktop 58 passed. Production build OK. All 44 validators return the same exit codes as before the move, except `validate_step2_contracts`, which now passes. `validate_fountain_run`, `validate_multiuniverse_audio` and `tools/validate_lebu_fountain.mjs` fail before and after the move alike.
- **Not done:** splitting the Show Studio logic (`components/programmer/studio/`, about 100 modules) into `show/`; consolidating the three AI show generators; moving `services/show/programmer.py`'s router into `api/routes`. All moves are `git mv`, so `git log --follow` keeps each file's history.

**2026-12-09: Engineering audit — network admission control, path safety, hardware-value validation**

- **Report:** `aquaflow/docs/ENGINEERING-AUDIT-2026-12-09.md` (findings F1–F17, changes, test commands, remaining issues, readiness, handoff). New `aquaflow/docs/ARCHITECTURE.md`, `aquaflow/docs/SECURITY.md`, root `README.md`; `aquaflow/README.md` rewritten (the old one marked every module "✅ Complete").
- **Security:** new `backend/security/request_guard.py`. Cross-site POSTs and WebSockets are refused, the `"null"` origin is no longer allowed, DNS-rebinding Host names are refused, and an optional `AQUAFLOW_API_TOKEN` is supported (the UI sends it via `src/utils/apiAuth.js`). The default bind is `127.0.0.1` everywhere; a non-loopback bind needs a token. `start-backend.cmd` no longer uses `--reload` / `0.0.0.0`. `start-all.cmd` was empty and now works.
- **Path traversal fixed:** audio upload (arbitrary file write), show, program, geometry and compiled-bundle id routes, show-programmer upload and export (`backend/security/paths.py`).
- **Hardware values:** a NaN intensity, ceiling or VFD speed no longer becomes full output (`safety/numeric.py`). S7 writes refuse out-of-range integers instead of wrapping. PLC tag writes are validated against type and limits. `write_device_output` is now safety-gated. The snap7 bit write is atomic. The PLC link-loss state is honest, with reconnect. The E-stop awaits the VFD stop. The safety fault log is bounded, and its history survives a reset.
- **Bugs:** WebSocket survives bad frames; shows saved as UTF-8; `/shows/{id}/play` returns 409 when blocked; `sync-to-show` pump clips had no start; placeholder `analyze-audio` labelled and its RAM leak removed; `/api/health` reports the real version.
- **Verified:** backend 1,473 passed / 21 skipped (was 1,352 / 21); frontend 2,116 passed (was 2,112); desktop 53 passed; production build OK. All offline, against simulators.
- **Not verified:** nothing was run against a physical PLC, VFD, DMX node or the I-CAN site. `npm audit` for desktop and `pip-audit` were not run (registry connection resets / tool not installed).
- **Not done:** user accounts and roles, Ed25519 licensing, storage-root consolidation (`backend/backend/data`), one S7 transport per CPU, persisted PLC connections, splitting the god modules. See the report, section 6.

**2026-12-08: AquaFlow Studio 1.2.102 - Lights: colour-changing beat rows, water reflections that break into glints**

- **How light programming reaches DMX (checked, not changed):**
  - A light pattern is a recipe on a group of lights → `compileStudio` → one timed clip per light on `lighting_master` (level 0–100 plus a `color`) or on `lighting_red/green/blue`.
  - `show/evaluateShowFrame.js` decides each frame: highest level wins per light; colour comes from the RGB channels if any are active, else from the winning master clip's colour; output = colour × level; `lightBytes` rounds it to three bytes 0–255.
  - To the site: either inside the Siemens PLC show data (site sync `lights.via = 'plc'`, the PLC drives DMX) or Art-Net from the PC. Backend `engine/protocol_bus.py` looks the fixture up in the DMX map (universe, start channel), fails closed if it has no address, and writes four channels: dimmer, red, green, blue. `services/dmx_assigner.py` hands out addresses without overlaps.
  - **Limit found:** the Art-Net path always writes 4 channels (dimmer + RGB), whatever the fixture profile. RGBW, 3-channel RGB and moving-head profiles get addresses of the right width but not the right channel layout.
- **Light patterns in the Beat pad:** a light row now has a **Colours** line: up to 4 colours, ready sets (Fire, Ocean, Party, Green · yellow · red, White & blue), changing **every flash** or **every bar**. The squares show the colour each flash gets. Colours keep turning from loop to loop. Engine: `colorEnvelopes` in `beatPattern.js` (one curve recipe per colour and piece; a colour holds a moment into the next so highest-wins never dips).
- **3D lights:** reflections of lit jets on the lake were clean sine "snakes". Now three octaves of drifting wind chop break each reflection into separate glints, with dark water between; distortion is smaller when looking down (`WATER_SHADER` in `EasyScene.js`, show mode only; the design view keeps its calm mirror).
- **Verified:** 218 test files / 2,112 tests pass (new: colour-change engine test, colour-set UI test). Stills before/after on `Odaa_3Obsa_10_Patterns.aquapkg` at 25, 85, 110, 175 s; Beat pad with the Party set screenshotted in the dev app. **Installed 1.2.102** on a copy of the Odaa show: Colours line, Party set (4 colours), each beat in its own colour, Add (10,532 clips), Play it with the lit column following the show, Undo; no page errors. App closed cleanly, no recovery prompt on the next launch.
- **Not verified:** colour-changing rows on real DMX fixtures; the new reflections in motion (stills only) and their cost on a slow GPU.
- **Not done:** per-profile DMX channel layouts (RGBW, 3-channel) in the Art-Net path; light from a lamp falling on neighbouring jets (each jet is lit by its own lamp only).

**2026-12-08: AquaFlow Studio 1.2.101 - Beat pattern: make patterns by watching beats 1 · 2 · 3 · 4**

- **Research (as a user):** seven buttons and three editors make "a pattern"; every time is typed in seconds; music sync is a tick box below the fold; the beat of the bar is never shown; correcting the beat grid is done blind.
- **Beat pad** (`programmer/studio/BeatPad.jsx`, logic in `beatPattern.js`): the gold **♩ Beat pattern** button in the 3D show timeline and in Show Programming.
  - One row per group of jets or lights, one square per beat (or half beat) of 1, 2 or 4 bars. Click: strong → soft → off.
  - Moves per row: Jump / Roll / Hold (lights: Flash / Roll / On); ready rhythms (every beat, 1 & 3, 2 & 4 …); low and high level; colour.
  - The column under the music lights up while the show plays; **▶ Watch the beats** runs it without playing the show. Each row has a live level meter.
  - Placement is in bars: start bar, "plays for N bars", to the end of the section, whole song. Clip count is shown (warning above 20,000).
  - "Beats look off?": nudge ◀ ▶ and **This is beat 1** correct the song's beat grid while watching the count.
  - Output is ordinary curve recipes (one unit, pieces ≤ 16 s so hits stay sharp at 25 samples/s). It reopens in the pad by double-click, follows drags and resizes in whole loops.
- **Beat counter** 1 · 2 · 3 · 4 with the bar number on both transport bars, once the song's beats are known.
- **Pattern made before the beats were found:** the pad says it is not on the song's bars and **Move it onto the song's beats** fixes it in one click. "Find the beats" is the gold button until the song has beats.
- **Verified:** 218 test files / 2,110 tests pass (new: `beatPattern.test.js`, `BeatPad.test.jsx`); production build. **Installed 1.2.101 driven end to end** on a copy of `Odaa_3Obsa_10_Patterns.aquapkg`: 37 of 37 checks (tick cycle, Watch the beats, bars / half beats, rhythms, valve warning and fix, add, update, Play it with the lit column following the show, Find the beats, nudge, reopen by double-click, move onto the song's beats, delete, Show Programming add and undo), no page errors.
- **Not verified:** by ear, whether the found beats sit on the music (no audio in the automated run); **This is beat 1**; resizing a beat block by dragging in the installed app (unit-tested only); a 6/8 song.
- **Not done yet (from the research):** bar numbers on the timeline ruler, one "Add pattern" entry instead of seven buttons, the Pattern builder split into "one pattern" and "whole show from music".

**2026-11-25: AquaFlow Studio 1.2.100 - Depence R4 look, measured side by side; the Odaa film show**

- **New show** `Desktop/Odaa_3Obsa_Depence_Film.aquapkg`, built by `aquaflow/frontend/scripts/build-odaa-depence-f1.mjs` (fill data `scripts/data/odaa-depence-f1-fill.json`) on `Odaa_3Obsa_Music_Synced_Pattern.aquapkg`, which is unchanged.
  - **Source:** the LuxuryCon Depence film of fountain F1 (151.8 s), studied second by second and frame by frame. Its soundtrack is an edit of the 3Obsa song: film 0–12.9 s → song +9.80, 12.9–64.8 → +26.35, 64.8–117.3 → +51.20, 117.3–149.6 → +171.20.
  - **Fill:** song stretches the film skips repeat its choreography from the most similar music (2-bar spectral match, clip-budgeted). Song 245 s is a true chorus repeat (match 0.91).
  - **Left out:** the image projections and the laser line.
  - **Blasts:** copied unchanged; the build verifies the 1,020 blast clips are identical. Sun-ray jets raised to 16 m for the film's shooters.
  - **Size:** 48,606 clips, under the 50,000 limit. Fastest 1D swing 55°/s (drives 88°/s).
- **Renderer, from side-by-side stills with the film:**
  - Jets are solid lit bodies (even body plus a glassy core), about 0.3 m wide at 8 m and 0.4 m at 14 m, white-hot at the nozzle.
  - A wider body spreads the same light, so dense white shows (Bellagio) no longer burn to a white wall.
  - An open Vario is a filled translucent cone (54 overlapping sheet outlets, each at 2 % light and ambient), coloured, not white.
  - Lamp light on the lake is local (pool gain 0.5).
- **Verified:** 216 files / 2,097 tests pass. Stills compared at 10 film moments (Odaa) and Bellagio 26/125/230 s.
- **Not verified:** the new show played end to end in the installed app; live playback speed on a slow GPU.

**2026-11-25: AquaFlow Studio 1.2.99 - Depence R4-style water in the Studio renderer**

- **Reference:** LuxuryCon's Depence R4 film "Ethiopia 13 Fountains" (10.5 min, 13,297 frames), studied in contact sheets and frame-by-frame crops. Depence draws every jet as a continuous glowing stream, keeps loose drops for the crown spray, lights jets full height and breaks lamp light on the water into glints.
- **Continuous streams** (`components/panels/easy/streamRibbons.js`): each outlet's water is one lit ribbon through the drops that left over the last flight, so 1D/2D/3D swings draw arches, X-shapes and S-curves. Switch-on/off edges are found by bisection (rising heads, detached falling tails). The quad is the geometry's `position` attribute; without it three.js draws nothing.
- **Widths:** water jets about 0.15 m at 8 m up to 0.35 m, widening as they break up. Air cannons (`nozzle_air_shooter_*`, flagged `blast` in `showJets`) are about 1 m wide at 50 m and spray wider.
- **Crown:** past the apex, 70 % of a vertical jet's drops fade within 0.6 s and 30 % fall back and splash (`crownFade`). Angled arcs fall back whole. The top fifth of the rise is softened.
- **Look:** finer spray dots, dimmer streak lines, softer guided-light fade, stronger bloom, rippled glints in the lamp pools, and no design-mode base discs in shows.
- **Kimi's 1.2.95–1.2.98 work** (Studio preview in Show Programming, light-only Pattern Builder, video save dialog, supersampled Studio video) is included in this build.
- **Verified:** 216 test files / 2,097 tests pass (new: `streamRibbons.test.js`, crown fade, blast detection) and the 7 desktop render-export tests. Stills of Odaa (25/31/85/145/175 s) and Bellagio (26/125/230 s) were compared before and after.
- **Not verified:** live playback speed on a slow GPU (up to 120,000 stream segments per frame) and a full exported video.

**2026-11-24: AquaFlow Studio 1.2.94 - Odaa · 3Obsa ten-pattern show (client running order) + rainbow sketch from the front**

- **New show** `Desktop/Odaa_3Obsa_10_Patterns.aquapkg`, built by `aquaflow/frontend/scripts/build-odaa-3obsa-patterns.mjs` on the same site and song. It follows the client's ten patterns in order:
  1. light only: the sun, Odaa and Gadaa;
  2. the rainbow sketch;
  3. the 1D circle crossing, with the Varios at 1 m, wide and thick, and the bokku waves;
  4. the ∞ in warm colours;
  5. the ∞ swinging waves with the 1D circle;
  6. the ∞ in a new wave under three kinds of lighting (turning rainbow, colour bands, a two-colour strobe), with the bokku moving;
  7. the ∞ with Odaa and Gadaa;
  8. the ∞ dancing in warm colours;
  9. a camera at 27° on the ∞ with Odaa and Gadaa;
  10. the sun, Gadaa, Odaa and the bokku together.

  It ends with a last climb that uses everything.
- **Rainbow sketch:** the six diagonal nozzles are aimed sideways, and each arc is solved with the preview's drag model to land on the next nozzle, with tops at 9 / 15 / 22 m. The inner pair peak over the middle, so seen from the front they draw the client's drawing: low shoulders, high shoulders and a tall arch. It plays whenever the camera is at the front (23–44 s, 268–281 s, 307.5–320 s).
- **Proportion with the blasts:** the blasts are unchanged. The water is raised: ∞ 9 m, circle 14 m, Vario 12 m, rays 7 m, bokku 8 m.
- **Renderer:** `engineering.varioSpanDeg` sets a Vario's full V (default 40°, so earlier shows are unchanged). This show uses 80°, and wide cones get a thick third ring of spray.
- **Checks:**
  - 329 blasts with 0 refill violations; fastest swing 85°/s.
  - 2,547 patterns, 32,449 clips, 55.2 MB.
  - Headless frames checked for every pattern.
  - 1,330 tests pass in the panels, preview, programmer, utils and show suites.
- **Client fixes:** the ∞ only ever runs travelling stadium, pyramid and comet waves (never all at once). Blasts are whole circles only: both 20 m circles together, plus the 50 m circle on 10 moments at least 25 s apart (30 moments, 740 shots). The rainbow arcs now cross each other as in the sketch.
- **Camera:** re-planned as a 37-shot list. Floor light is shot from above, the ∞ high and wide or tracked, the circle and Varios low and close, the bokku from three-quarters. Every all-30 blast gets a wide frame. The front axis is used only with the rainbow sketch, and pattern 9 stays at 27°.
- **Installer:** another session's concurrent `npm run dist` collided with mine; its build picked up 1.2.94.

**2026-11-24: AquaFlow Studio 1.2.93 - Odaa · 3Obsa third pass: real Vario jets, low rainbow arcs into the centre, mixed lamp colours, 30 air cannons**

- **User feedback:** Varios as in `Downloads/wNNrBx.mp4`; diagonal rainbows flowing diagonally into the centre (not up into the sky); different colours per DMX lamp; more rainbow and 1D-circle patterns from `qXsjNI.mp4` and `BgQpGF.mp4`; more air blasts.
- **New fixture type** `nozzle_vario_jet` with a `fan_angle` cone channel, built on the uncommitted 1.2.90 `fan_angle` work. The Studio renderer draws a core column plus two rings that open into a V of up to 40°. `aimDeg` is accepted as the Studio tilt, and `fullShowPreview` passes Vario `fan_angle` clips.
- **Show** `Desktop/Odaa_3Obsa_Dance_Show.aquapkg`:
  - Varios bloom (column → flame → V → column), chase, race and snap on the beat.
  - Rainbows launch at 38° and grow into the centre.
  - The circle does a spiral twist, travelling high halves, sways and lean-across arcs.
  - Lamp colours come from per-lamp slots per section; the circle and Vario lamps run turning rainbows.
  - Cannons go from 5 to 10 per circle (30): all-30 volleys, spinning blasts, 440 blasts in all, 0 refill violations.
  - 2,920 patterns, 38,824 clips, 73.5 MB. Fastest swing 75°/s.
- **Verified:** headless frames of the full show, plus isolated frames (Vario only; rainbows and circle only) confirming the cone cycle, the low arcs and the circle dances. 1,328 tests in the affected suites pass.

**2026-11-23: AquaFlow Studio 1.2.90 - Vario wide-to-thick-to-wide fan modulation**

- **Reference:** `Downloads/wNNrBx.mp4` was reviewed in 16 frames. The Vario pattern now combines independent fan-angle modulation, smooth height breathing, and blue → cyan → green → yellow → orange → red transitions over **4.4 seconds**. It is not merely a height or color change.
- **Renderer:** the new `fan_angle` channel flows through show evaluation and Studio history. Curtain outlets scale their spread directly from 0–100°, without the legacy 1D angle offset. The Vario ring visibly opens wide, becomes thick/narrow, and opens again from a straight-on front camera.
- **Show:** **461 patterns and 49,984 clips**, 1,846 fixtures, 1,140 DMX lights and 706 nozzles. Final package: `Documents/Odaa_3Obsa_Final_Output.aquapkg`; front-view color/width preview: `Documents/Odaa_3Obsa_Final_Preview.png`. Package SHA-256 `11b444a75d96a7c70016dc2589e7be85ebd26bfe0486827916a4c7a11c096fd8`.
- **Installer:** `Desktop/AquaFlowSetup-1.2.90.exe` and `aquaflow/desktop/dist/AquaFlowSetup-1.2.90.exe` (SHA-256 `1304cae872f173c773c7e225f5bca0cefa1af209da117c8121fc3510839c84c8`). Fresh frontend and backend build passed; packaged-engine simulation and safe stop passed. The unpacked production app confirmed version 1.2.90 and the VarioJet fan-angle pattern. Installer is unsigned; no update feed was published.
- **Verification:** three focused fan-angle tests pass, plus the four pool-reflection tests. Front-view renders confirm wide, narrow and reopened fans with the color sequence. The unrelated `PoolGeometryDesigner.lineArray` test fails on this branch; its files were not changed by this work, so the full suite is not claimed green.

**2026-11-23: Odaa · 3Obsa simultaneous air blasts corrected**

- **All 30 cannons now fire together** at the Bulloo drop (246 s), the finale opening (288 s), and the hard-freeze volley (321 s). The Bulloo cue uses the correct 3.8 s 50 m and 2.4 s 20 m pulse lengths; the opening includes both 20 m circles at the same timestamp.
- **Refill validation:** intentional same-time cues are allowed without floating-point false positives; genuine intervals below 6 s at 20 m and 25 s at 50 m are still rejected. The show compiles with **431 patterns and 49,918 clips**, and all 30 blast levels were verified at full intensity in the real renderer.
- **Files:** updated `Desktop/Odaa_3Obsa_Show.aquapkg` and `Desktop/Odaa_Elder_Infinity_Design.aquapkg`. `Desktop/Odaa_3Obsa_Preview.png` now shows four simultaneous-blast frames. Package SHA-256 `fc384cc45d513243f8598ac10d12770d7ba9a5db5d59da3f4fab9fc48f0ee89f`. This was a show-data correction; no application rebuild was required.

**2026-11-23: AquaFlow Studio 1.2.89 - adjustable pool water reflection**

- **New setting:** **Pool water reflection** adjusts fountain reflection strength from **0–100%** in the Preview's Water section and the Easy Fountain Design toolbar. **0% disables the fountain reflection while keeping the basin water visible**; 100% restores the existing look. The value is saved in the project and defaults to 100% for older shows.
- **Rendering:** the Studio water shader scales reflection strength and skips its mirror pass at zero. The classic renderer disables and disposes its planar reflection probe at zero, rebuilding it when reflection is restored. Both support partial strength.
- **Verified:** four focused tests pass; full frontend **2,074 tests across 214 files** pass. Actual rendered frames at 0%, 50% and 100% were reviewed. The unpacked desktop UI passed value changes at 0%, 50%, 100% and back to 0%, then restored 100%. Evidence: `docs/evidence/2026-11-23-pool-reflection-1.2.89.png`.
- **Installer:** `Desktop/AquaFlowSetup-1.2.89.exe` and `aquaflow/desktop/dist/AquaFlowSetup-1.2.89.exe` (172 MB; SHA-256 `cd486d17859aba1f434e61eab19be6306ad4d666c4f7b145e929be8412fce7a5`). Fresh frontend and backend engine built successfully. Packaged-engine simulation and safe stop passed. Installer is unsigned; no update feed was published.

**2026-11-23: AquaFlow Studio 1.2.89 - Odaa · 3Obsa second pass: Vario mushrooms, a tall dancing circle, rainbow arcs into the centre**

- **User feedback:** the Varios were wrong, the circle's 1D nozzles needed tall front/back/left/right dances, and the diagonal rainbows should flow into the centre. The patterns come from the two reference renders (`Downloads/qXsjNI.mp4`, `BgQpGF.mp4`).
- **Cause of the Vario problem:** the compiler drops wave patterns on solenoid devices, so each Vario ran only twice. The Varios are now keyed on/off curves (chases, blooms, answers, pops), each head has 19 clips, and they render as mushroom bells.
- **Circle:** 9 m jets doing crown↔funnel, a rotating tilt, front/back and left/right sways, odd/even crossing, and leaning toward the caller.
- **Rainbows:** aimed 45° at the centre with calculated reach. They flow outer→middle→inner and cross on the big moments, each in its own rainbow colour.
- **Lights:** colours cycle on the bar.
- **Renderer:** tilted fixed jets, bell heads, and a weighted drop budget.
- **Show:** `Desktop/Odaa_3Obsa_Dance_Show.aquapkg` with 1,737 patterns, 38,533 clips, 70.8 MB. The fastest swing is 75°/s and there are no refill violations. The user reviews it in the 3D Preview; no video was rendered.

**2026-11-23: AquaFlow Studio 1.2.88 - Bellagio light play and film cameras, no fog; new Odaa · 3Obsa water, light and air dance**

- **Bellagio (user request: no fog, light-only patterns, a camera that went under the water, better shots):**
  - There are no fog fixtures. The Studio look's spray-mist clouds are now a Render-tab option ("Spray mist clouds"), off by default.
  - **Lamps follow their own water:** the water is compiled first and each jet is read every 0.1 s. Shooter lamps blast; the others follow the house level.
  - **Light-only moments and light dances:**
    - the ring lamps circle in the dark at the opening;
    - a running light along the still line;
    - light waves over the still curtain row;
    - curtain light bands;
    - odd and even oarsmen flashing on the beat;
    - a ring that breathes, and ring lamps that kick with the bass;
    - a strobe build into the 3:36 flash;
    - double rings spinning in opposite directions;
    - crossing light;
    - flashes at 1:12, 3:36 and 4:30.
  - **Cameras:** a film edit of moving shots cut on the music, every key at least 3 m up. The size is 33,514 clips, 65.2 MB.
  - **Video:** `Desktop/Bellagio_Tiesto_LightPlay_1080p.mp4` (1920 × 1080, 30 fps, 293.2 s, with music).
- **Camera fix (app):** a cut or hold in a camera track now breaks the spline, so the keys across a cut no longer bend a shot. Sampled cameras never go below 0.5 m (or below their own keys). The old Bellagio track overshot from a 210 m top view to under the water. New tests cover both.
- **Studio renderer:**
  - Vario solenoid nozzles (classed as valves) now throw their water.
  - Light-only floor artwork (lights with no jet) gets small, sharp glows, so the Odaa portrait stays readable.
  - Water brightness scales with jet density (a compact 1,400 m² pool versus a lake), so dense fountains don't wash out. Lake shows are unchanged.
- **Odaa · 3Obsa (new show):** `Desktop/Odaa_3Obsa_Dance_Show.aquapkg`, built by `frontend/scripts/build-odaa-3obsa.mjs`.
  - Only the fountain design (1,816 fixtures) and the song were taken from `Desktop/Odaa_3Obsa_Show.aquapkg` as it was at 10:15 on 2026-11-23. The other agent has since rewritten that file with more cannons; this show keeps the 1,816-fixture design.
  - **Music map** (`scripts/data/odaa-3obsa-music.json`, measured from the audio): about 75 BPM, 174 hits, 547 kicks, 40 sung phrases; music runs 7.59–320.3 s.
  - **Show:** 19 sections with ∞ 1D dances:
    - X lattice, weave, travelling cross, rowing gallop, fans, sweeping comet loops;
    - the portrait circle's dome and crown;
    - Vario pops, sunbursts and sword chases;
    - 64 air blasts within the refill rules: 20 m cannons at least 6 s apart, 50 m at least 25 s.
  - **Light:**
    - lamps follow their own water in each section's colour;
    - light-only opening, breaks and strobe;
    - colour-band chases round the ∞;
    - the green portrait follows the voice and fades after the hard stop.
  - **Size:** 736 patterns, 34,103 clips, 66.1 MB. The fastest swing is 75°/s, under the 88°/s drives. Notes are in `reports/Odaa 3Obsa dance show.md`.
  - **Video:** not rendered; the user is reviewing the show in the 3D Preview.
- **Verified:**
  - Headless GPU frames of both shows were reviewed and tuned.
  - Full frontend tests passed: 2,069 of 2,069, plus 792 of 792 in the panel and preview subsets after the last renderer change.
  - In browser dev mode, autosave reports the 65 MB+ projects as too large for IndexedDB (133 MB limit). The desktop app writes its snapshots to files, so it is not affected.

**2026-11-23: Reference-corrected 3Obsa fan sprays, Odaa diagonal arcs and circular 1D dances**

- **Music and timing:** Yosan Getahun – 3Obsa, **328.144 seconds**, measured **77.1 BPM**. The extracted audio is embedded and verified in the package. Twelve editable sections cover the intro, horn stabs, portrait verse, Vario build, call/response, central 50 m crown, guitar weave, Vario blooms, gallop, Geerarsa, Obsa canopy, and finale/hard freeze.
- **Editable show:** **445 source patterns and 49,718 resolved clips** across **1,846 fixtures / 1,140 DMX lights / 706 nozzles**. The 22 Vario fixtures are now real **fan jets** with broad **4.8 m** crowns and partial-close blooms, not vertical columns. Each of the six Diagonal Rainbow nozzles has its own inward azimuth and a true **45° high arc** toward the Odaa portrait, with distance-scaled height and sides → center → sides activation. The 22 circular 1D nozzles perform right-to-left, left-to-right, front-back, scissor, vortex and return swings. All refill gaps pass; maximum 1D speed is **88.973°/s**.
- **Reference looks:** `Downloads/qXsjNI.mp4` and `Downloads/BgQpGF.mp4` were reviewed frame by frame. Their white fan crowns, green/yellow arches over red, blue combinations and magenta/gold finale inform the new lighting. The 30 air blasts retain their 2.4 s and 3.8 s full-height pulses, and the 38-key Bellagio-inspired camera path is retained.
- **Files:** `Desktop/Odaa_3Obsa_Show.aquapkg` is the direct musical show. The same corrected show is also written to `Desktop/Odaa_Elder_Infinity_Design.aquapkg`. `Desktop/Odaa_3Obsa_Preview.png` contains twelve verified reference-corrected frames. Audio SHA-256 `9b7e39d7e1915364588e77e27d43745b8ae1016f53916f7b3fc80e9a3c0178e9`.
- **Verified:** real package import and compilation passed with no issues; embedded audio reports `ok` via package. All six rainbows have actual 45° motion clips. Vario water curves, circular swing ranges, high inward arcs, blasts and finale were rendered and inspected. No application rebuild was needed for this show-data update. Programming script: `frontend/scripts/program-odaa-music.mjs`.

**2026-11-20: DWG-corrected design-only Odaa / Elder infinity fountain**

- **Authoritative layout:** `Downloads/F1 dry fountain (2).dwg` was converted and inspected directly, not inferred from screenshot scaling. The E33 pool is **70.118 × 23.422 m** with exact bulge arcs; FC6 supplies an exact **240-point infinity path**. Named `yiweipentou` blocks supply **22 1D nozzles on the 5.5 m guide**, and the Vario annotation plus 10.3 m guide supplies **22 VarioDrop positions**.
- **Equipment:** 130 central straight adjustable nozzles, 123 straight-nozzle positions per pillar, and **three circular air-blast arrays**: 5 × 20 m left, 5 × 20 m right and 5 × 50 m center, all using the 3.3659 m DWG circle radius. Total **1,816 fixtures**, including **1,125 DMX lights**. Every array has individually addressable nozzles and paired lights.
- **Diagonal Rainbow and DMX:** exactly one new Diagonal Rainbow nozzle and one paired DMX light is placed at each of the **six blue-box centers**, replacing the nearest-nozzle placeholders. The portrait remains **434 light-only fixtures** (227 face, 184 hair and 23 star), centered at the DWG center with a uniform 0.55 scale and rotated **180°** to match the supplied reference orientation. No other fixture moved.
- **Design only:** `Desktop/Odaa_Elder_Infinity_Design.aquapkg` now contains the corrected geometry and an intentionally empty pattern timeline, ready for choreography after approval. `Desktop/Odaa_Elder_Infinity_CAD_Portrait_Rotated.png` is the regenerated full-site preview with exact diagonal, circular air-blast and portrait placements. The previous 4-minute video remains a record of the older concept, not this DWG layout.
- **Verified:** the package passes real AquaFlow deserialization and compilation with **zero issues and zero timeline clips**. Existing installed product **1.2.87.0** opens the design; no application rebuild was required. Build scripts: `frontend/scripts/extract-odaa-dwg.py`, `build-odaa-dwg.mjs` and `render-odaa-dwg-cad.py`.

**2026-11-20: AquaFlow Studio 1.2.87 - every project pattern is searchable and editable**

- **Import finding:** the exact `Desktop/Odaa_Elder_Infinity_Design.aquapkg` was never missing show data. Real deserialization and project loading returned **240 seconds, 111 recipes, 103 editable timeline blocks and 28,348 clips with zero issues**. The later blocks were hard to discover because Fit only adjusts time; the lanes also require vertical scrolling.
- **Project-pattern browser:** the 3D show timeline now has **Project patterns (103)** beside the reusable asset library. Search by name or filter by moving nozzles, waves, curves/static cues or recorded cues. Choosing a result reveals its timeline block and opens the existing editor, including Start, Length, target group and pattern-specific controls.
- **Verified end to end:** the exact package was loaded through the real project importer; the browser found `Outer 14 · high arcs flow to the center` and opened its editor. A late-block search/edit regression test was added. Full frontend **2,065 passed (212 files)**, production build and packaged-engine simulated safe start/stop passed. Evidence: `Desktop/Odaa_Elder_Infinity_Edit_Patterns.png`.
- **Installed:** product **1.2.87.0**, with the new browser confirmed in the installed frontend bundle. Installer `aquaflow/desktop/dist/AquaFlowSetup-1.2.87.exe` (179,950,578 bytes; SHA-256 `710439e23879cbaff3891cb7c2159288b84b6dcfd8b59cfce2eb0119296ec8fc`). The 240-second project and existing 4-minute MP4 are unchanged.

**2026-11-20: AquaFlow Studio 1.2.86 - four-minute Odaa / Elder show, readable high-swing dances and full-scene MP4**

- **Slower, clearer choreography:** the 15-second portrait opening is retained; all later acts run three times longer. Infinity traveling, stadium, pyramid and double-pyramid waves use 3.6-4.8 second periods plus explicit 44-52 degree 1D swing layers. Actual Bellagio curve envelopes drive X-lattice crosses, high scissors, traveling crosses, fans, rowing and finale sweeps with slower retiming and readable gain.
- **High outer-circle dances:** exactly 14 radial 1D nozzles with 9 m nominal jets perform two 9-second inward/outward cycles, a high alternating weave, center-converging golden arcs, traveling inward swings and a final crown. Verified ranges include ±50 degrees for the high outer swings and −57.85 to −2.15 degrees for center convergence. All compiled motion remains within the concept drive limits; measured maximum is 89.997 degrees/second.
- **Editable show:** **240 seconds, 2,792 fixtures, 111 source patterns, 28,348 resolved clips and 31 reusable 1D assets**. Updated files: `Desktop/Odaa_Elder_Infinity_Design.aquapkg`, `Desktop/Odaa_Elder_Infinity_CAD.png`, `Desktop/Odaa_Elder_Infinity_Patterns.png`, `Desktop/Odaa_Elder_Infinity_1D_Dance.png` and `outputs/Odaa_1D_Crossing_Assets.aqpattern.json`.
- **Full-scene video:** `Desktop/Odaa_Elder_Infinity_4min_720p.mp4` — H.264, 1280 x 720, 24 fps, exactly 240.000 seconds and 5,760 frames, 157,546,555 bytes. Full decode passed and wave/cross/center-swing/finale frames were visually reviewed. SHA-256 `8b85ec17def93d7519552590ecff3626415043e4d85efec23bac7a3ecddb07d7`.
- **Verified and installed:** full frontend **2,064 passed (212 files)**, production build green, packaged-engine simulated start and safe stop passed. Installed product **1.2.86.0**. Installer `aquaflow/desktop/dist/AquaFlowSetup-1.2.86.exe` (179,949,419 bytes; SHA-256 `9ed3843b31da49fcb3c9baf91aab4bab7e56dd8f0f9aee5fbc05222bab50e8d4`). Simulation remains uncommissioned; no hardware outputs were used.

**2026-11-19: AquaFlow Studio 1.2.84 - corrected Odaa / Elder lighting, enclosed side pillars and reference-informed show**

- **Lighting corrected:** dense-site pool illumination is limited by lamps per square metre, show exposure is 0.8, bloom strength 0.28 and bloom threshold 0.95. Individual streams and colours remain readable instead of forming a white-green cloud. Independent lamp lenses and auras still render with water stopped; focused tests cover water-free lights, full water, dense-site suppression and sparse-site passthrough.
- **Layout corrected:** both straight-nozzle pillar assemblies and their inner lights are exact mirrors, compressed 15% in height and moved 1 m toward the audience. Generator boundary checks reject fixtures outside the D-shaped pool. Current design: **2,792 fixtures, 62 editable source patterns and 19,251 resolved clips**, including 190 infinity-path 1D nozzles, 28 portrait-circle 1D nozzles, 14 VarioDrop nozzles and nine 50 m compressor sprays.
- **Reference-informed choreography:** the supplied video was reviewed from 11 seconds onward, including crossing/dome arcs, red/green crossings, blue/green walls, blue/yellow columns, multicolor straight jets and the quiet interval. Formation-specific white, red/green, blue/green, yellow/blue and pink/green cues were applied while retaining editable stream detail. The infinity choreography is original AquaFlow work, not presented as a pattern visible in the video. Notes: `reports/Odda reference video analysis.md`; contact sheet: `Desktop/Odaa_reference_contact_sheet.png`.
- **Deliverables:** `Desktop/Odaa_Elder_Infinity_Design.aquapkg`, `Desktop/Odaa_Elder_Infinity_CAD.png`, `Desktop/Odaa_Elder_Infinity_Studio_Corrected.png` and `Desktop/Odaa_Elder_Infinity_Light_Only.png`. Reusable 14-block 1D crossing pack: `outputs/Odaa_1D_Crossing_Assets.aqpattern.json`.
- **Verified and installed:** full frontend **2,064 passed (212 files)**, production Vite build green, packaged-engine health and simulated safe start/stop green. Corrected 00:18 water frame and 00:01 light-only frame visually reviewed. Installed product version **1.2.84.0**, with no test windows left running. Installer: `aquaflow/desktop/dist/AquaFlowSetup-1.2.84.exe` (179,949,803 bytes; SHA-256 `3fcab479f6acd0f7e894d6fdb797ed90b92d1b2ec571f9e586a69d1e21c3b8c8`). Simulation remains uncommissioned and hardware outputs were not used.

**2026-11-19: AquaFlow Studio 1.2.83 - standalone 3D lights and expanded 1D crossing choreography**

- **Standalone-light root cause:** EasyScene hid lamp housings and reduced pool glow to 5% with no running jet; there was no separate lens layer. New `showLampLevels()` drives emissive lens/aura points, surface pools and indirect light directly from each light's level and colour. Water-off lights remain visible; running water strengthens the effect.
- **Mirrored side shapes:** the design generator now applies x/y/z/rotation overrides to actual fixture coordinates, not only Engineering metadata. The right pillar and inner-light shape are exact mirrors of the left instead of being stacked on it; generator invariants enforce this.
- **Expanded editable 1D choreography:** cross opening, scissors, opening/closing fan, rowing, traveling cross and crown run on both the portrait circle and infinity path. Fourteen motion blocks are exported to `outputs/Odaa_1D_Crossing_Assets.aqpattern.json` for reuse in compatible groups.
- **Updated design:** 2,806 fixtures, 62 source patterns, 12,294 resolved clips, 45 s. CAD plan regenerated with both side shapes visible. Full frontend **2,062 passed (212 files)**; production build green.

**2026-11-19 design deliverable: corrected Odaa / Elder infinity fountain**

- **User-corrected layer model:** D-shaped pool; red infinity line = 190 tangent-aligned 1D nozzles; all nine blue dots = 50 m compressor sprays; Old Man + Oddaa portrait = green light only; portrait circle = 28 1D nozzles; sun = straight nozzles; separate outer circle = 14 VarioDrop nozzles; side pillar outlines = straight nozzles with inner integrated lights.
- **Files:** `Desktop/Odaa_Elder_Infinity_Design.aquapkg` and `Desktop/Odaa_Elder_Infinity_CAD.png`. Rebuild with `frontend/scripts/build-odaa-infinity.mjs` and `render-odaa-cad.py`.
- **Design:** 2,806 fixtures, 30 editable source patterns, 9,404 resolved clips, 45 s presentation. Installed AquaFlow 1.2.82 opened the corrected package and all expected groups/cues passed. CAD image visually reviewed. Concept dimensions and equipment are explicitly not commissioned or construction-ready.

**2026-11-19: AquaFlow Studio 1.2.82 - guided Water / 1D / 2D / 3D pattern designer and asset remixing**

- **Research:** `reports/Pattern design workspace.md` draws on Depence, Adobe After Effects, Apple Motion and OASE motion-drive documentation. The design separates temporal curves from spatial paths, keeps guided templates, and retains real range/speed limits.
- **Four modes:** Water, 1D Swing, 2D Aim and 3D Head. Users explicitly choose the target group and duration. Moving-nozzle blocks coordinate water, motion and optional lights instead of leaving water off while motion runs.
- **Creative tools:** per-key linear / smooth / ease-in / ease-out / hold curves; key add/remove; parametric circle, figure-8, cross, spiral and free-dance paths; a draggable custom 2D/3D path; amplitude, centre, offset, direction, grouping, opposite phase and third-axis hold / spin / oscillation controls.
- **Live and hardware-aware:** schematic water/motion previews, peak-speed estimate, and coherent group slowdown to the slowest rated drive. Actual 3D preview and commissioning remain separate checks.
- **Real third axis:** `motion_roll` now flows through track generation, motion recipes, exact degree-mapped keyed clips, JS/Python show frames, Studio history and EasyScene's multi-outlet head renderer. Existing ±45° legacy clips remain compatible.
- **Assets:** every Bellagio asset has **Customize** as well as Add / drag-and-drop. A customization is an independent editable copy. New motion types can be saved in My patterns and exported with the existing type format.
- **Verified:** focused 1D/2D/3D creation, editing, compilation, continuous roll, speed limiting, asset remix and cross-site retargeting tests; full frontend **2,058 passed (211 files)**, full backend pytest green, production Vite build green.
- **Installed on this PC:** `aquaflow/desktop/dist/AquaFlowSetup-1.2.82.exe` (179,950,051 bytes; SHA-256 `617d69f6b08509cea7505887b4c5c96b33086436d3c16222032d9542ab2046cc`), built with a fresh Python 3.12 engine. Packaged engine health + simulated safe start/stop PASS. Installed product version **1.2.82.0**; isolated installed-UI smoke PASS for all four modes, 160 assets and Customize. No save, hardware arm or hardware output. The installer is intentionally unsigned (checksum-only); no update feed was published.

**2026-11-19: AquaFlow Studio 1.2.81 - all 160 Bellagio patterns packaged as reusable, editable assets**

- **Complete asset pack:** every editable recipe in `Desktop/Bellagio_Tiesto_Real_Layout.aquapkg` is preserved: 100 wave-field, 41 keyed-curve and 19 static patterns (117 water, 14 lighting and 29 moving-nozzle assets). The original show is unchanged.
- **Pattern assets browser:** the 3D show timeline has a searchable, category-filtered **Pattern assets (160)** catalogue. Drag an asset to any timeline position, or double-click / press ＋ to add it at the playhead.
- **Other designs and sites:** water, light and motion recipes retarget to compatible destination groups, preferring existing show groups over generated quick groups. Motion assets report when a site has no moving-nozzle group instead of silently targeting ordinary jets.
- **Editable copies:** source assets stay unchanged. Placed copies can be moved, resized, duplicated, deleted and assigned to another group. Wave fields open in the existing field editor / pattern creator; static and curve assets now have direct level, colour, cycle, spread, order and curve-key editing.
- **Portable package:** `outputs/Bellagio_Tiesto_160_Pattern_Assets.aqpattern.json` (249,341 bytes) uses the existing `aquaflow-show-patterns` format and can be imported through the timeline. Rebuild the pack with `frontend/scripts/extract-bellagio-pattern-assets.mjs`.
- **Verified:** all 160 assets imported and compiled against a separate test site; search, double-click, drag-and-drop and curve editing tested. Full frontend suite **2,050 passed (210 files)**; production Vite build green. Desktop installer not rebuilt.

**2026-11-19: AquaFlow Studio 1.2.80 - Real-world fountain lighting in the 3D Preview Studio look; Bellagio lit like the film**

- **Request:** after the water patterns were approved, make the lighting look like the original video, based on how light really behaves on water.
- **Study:** frames from the official film (iNQpcDuE6e4) and both audience videos.
  - Every jet has a hot, near-white core at the water line, turning gold higher up and pale at a tall shooter's crown.
  - Lit spray mist hangs over the jets and glows.
  - Golden pools sit on the lake around the lamps, and reflections are smeared into broken vertical streaks.
  - Unlit water is almost invisible.
  - Light follows the water.
- **Renderer** (`EasyScene` show mode, used by the Studio look and its video export):
  - **Per-drop light** from the jet's paired lamp:
    - A light-guide term: light enters the coherent stream at the base and leaks out where it breaks up, fading with the metres travelled.
    - A hot core near the lamp.
    - A faint city-light ambient, so unlit water nearly vanishes.
  - **Camera-exposure streaks** (1/40 s) behind each drop, so streams read continuous; they fade where the stream has broken into spray.
  - **Lit spray mist:** crown and landing puffs that linger and drift, lit inside each lamp's upward beam cone (custom point shader).
  - **Lamp pools** on the lake: an instanced layer that the mirror camera does not reflect.
  - **Reflections:** gusty ripples with vertical streak sampling and crest banding.
  - **Night lighting:** no daylight or sky light, a dark promenade and tuned bloom.
  - Underwater lamp housings are hidden. Jets without a lamp keep a neutral work light.
- **Bellagio show:**
  - **Lamps:** one under every nozzle, 1,214 in total, each paired with its jet. Colour `#ffca82`, the film's gold.
  - **House levels follow the song:**
    - 90 % for the opening and the groove
    - 50 % for the breakdown
    - 95 % for the walls
    - 55 % for the bass section
    - 100 % from the big hit to the end
  - **Hit flashes:** all lamps at 1:12, 2:00, 3:16, 3:36, 4:30 and 4:49.
  - **Size:** 2,428 fixtures, 160 patterns, 31,772 clips, 62.7 MB. Copying every water pattern onto the lamps made an 88 MB show that crashed the browser on load, so I dropped that approach.
  - Notes are in `reports/Bellagio Tiesto rebuild.md` ("Lighting").
- **Verified:**
  - Headless Edge renders on the GT 730 at 0:07, 0:41, 2:05, 2:20, 2:40, 3:05, 3:36 and 4:36, compared with the film frames over seven tuning rounds.
  - A 6 s 1080p test clip: no frame-to-frame flicker, 0.57 s per frame.
  - All 2,043 frontend tests pass.
- **Not checked:** the classic preview with the new 1,214 lamps.

**2026-11-18: AquaFlow Studio 1.2.79 - 3D Preview "Studio look" (the Easy Fountain Design renderer), 1D crossing dances, lyric-synced Bellagio show, video**

- **Why:** the user's 1D oarsmen did not read as crossing jets in the 3D Preview, which drew tall vertical columns, and the user preferred the Easy Fountain Design rendering.
- **Root causes found in the classic preview:** (1) the advanced (datasheet) jet model drew moving nozzles straight up, ignoring the show's swing; (2) a model's outlet socket overwrote the swing direction; (3) the CPU motion paths ignored fixture rotation; (4) the swing plane of 1D jets ignored rotation (1.2.78). All fixed in `nozzleEmitters.js` (`motionDirectionOf`) and `FountainScene_v6.js`, with tests. A headless export that never started the show preview falls back to generic timeline signals with no per-nozzle swing; the render driver now starts the preview first.
- **Studio look (new, on by default; Render tab checkbox; "Classic view" button):** `preview/studio/StudioShowView.jsx` plays the show with the Easy Fountain Design renderer (`EasyScene` show mode). `studio/showHistory.js` samples each fixture's level, swing and light colour at 20 Hz (show frame evaluator, 1.8 ms per sample), so every drop leaves with the level and swing its nozzle had when it was fired: crossing jets interlock into a lattice, sweeps trace curves. The view follows the preview clock and the project camera track, has bloom, a reflective rippled basin, indirect light and a night sky, and renders frame-exact video with the song ("Render studio video", app encoder; about 0.5 s per 1080p frame on a GT 730). Shared scene data in `panels/easy/sceneData.js`.
- **Bellagio show:** fog removed (user request); 1D dances along the line: cross (odd/even mirror, X lattice), scissors, fan (halves open and close), rowing, travelling cross, crossing finale; amplitudes up to ±42° while every swing stays under the 90°/s drive (fastest 54°/s measured); sweeps that asked 100-256°/s were slowed. The water follows the lyrics: 15 sung phrases and 232 word onsets estimated from the song's centre channel (`scripts/data/bellagio-tiesto-vocals.json`) drive "Sung line" patterns (20 samples/s) on the inner ring, small ring and line centre; the film starts its ring and crown on the vocal entries (12.7 s, 24.4 s). Lights at 45 %. 1,422 fixtures, 185 patterns, 22,292 clips.
- **Video:** `Desktop/Bellagio_Tiesto_Studio_1080p.mp4`, the full show in the Studio look, 1920x1080, 30 fps, with the song, rendered through "Render studio video".
- **Repository:** `.gitignore` now excludes local caches/tools (`.build-cache`, `.tmp`, `.tools`) and `aquaflow_packages/` (extracted shows can hold licensed music); the Blender add-on, the standalone water renderer, docs and reports are committed.

**2026-11-18: AquaFlow Studio 1.2.78 - Fountains of Bellagio · Tiësto rebuilt on the real layout**

- **Request:** Kimi's `Bellagio_Tiesto_Full_Site_Show.aquapkg` used a 360 x 180 m rectangle, scattered nozzles, 2D movers and one "recorded" block of 21,692 cues. Rebuilt from the three films and research; notes in `reports/Bellagio Tiesto rebuild.md`.
- **Evidence:** official Bellagio film of this show (YouTube iNQpcDuE6e4; its soundtrack is identical to Kimi's audio, lag 0.0 s) gives the layout from drone shots: one ~300 m curved line, a big double ring and a small ring tangent to it, fog, white light only. Published counts: 208 oarsmen, 798 mini-, 192 super-, 16 extreme-shooters. Song: Tiësto 2014 medley (Footprints / Rocky / Red Lights), 128.02 BPM, first beat 0.239 s.
- **Build:** `frontend/scripts/build-bellagio-tiesto.mjs` → `Desktop/Bellagio_Tiesto_Real_Layout.aquapkg` (1,214 nozzles + 208 warm-white lights + 24 fog; oarsmen as 1D swing nozzles, along the line / radial on the rings). 156 named editable patterns in 28 groups (draw-ons, crowns, domes, sweeps, curtains, chases, shooter shots, fog, the 216 s flash), 19,938 clips, section markers, animated camera following the film's angles, 4 saved views. Checks: census, compile, shooter refill (no refire within 3.5 s: 0 violations).
- **Preview fix:** 1D/2D/3D swing jets now turn their swing plane with the fixture's rotation (`nozzleEmitters.js`, rotation 0 unchanged), so ring oarsmen form domes and crowns; new test.
- **Verified:** loaded in the full app headless (1,446 fixtures, no errors) and rendered at 0:26 (crown), 2:05 (drop, from the Strip) and 3:50 (double ring); all 2,036 frontend tests + 1 new pass (the designer tests time out only while a software-GPU render runs beside them). Not verified: dimensions are estimated from video, not surveyed.

**2026-11-18: AquaFlow Studio 1.2.77 - Easy Fountain Design: water attached to moving heads, Depence-style realistic render**

- **Gap fix (user report):** moving nozzles turned the whole model about its foot while the water left from a fixed point 0.55 m up (about 0.5 m gap at 60 deg tilt). Now the GLB rig is driven (`readRig`: Pan_Z about +Y, Tilt_X about +X, NozzleSocket outlet; 3D head spins on Tilt_X; lift raises only the head on a drawn telescopic column) and every drop leaves from the outlet position it had when fired. Rotating baskets use their real Outlet_1..3 on the turning Rotor_Z. Measured outlet-to-water distance in headless Edge: 0-2 cm (was 19-50 cm).
- **Depence R4 study:** vendor/help pages (Pangolin, Syncronorm help "Indirect Lighting") and the R4 brochure renders (extracted images): glow/bloom on bright sources, water lit in its light colour lighting its surroundings, mirror-like rippled water, night sky, tone mapping.
- **Realistic render** (toolbar toggle, on by default, remembered per PC): UnrealBloom (threshold 0.9 so lit water keeps its colour) + OutputPass tone mapping; basin water as a Reflector with animated ripples and Fresnel; indirect lighting (6 point lights at the brightest lit jets and flames); night sky dome with horizon glow and stars; design grid and light cones hidden in this mode. Fast mode keeps the previous look.
- **Verified:** hero renders of the starter fountain + laser (low and high angle, realistic vs fast) reviewed and tuned; all 2,036 frontend tests pass. Not checked: frame rate of the reflection + bloom passes on the user's GPU.

**2026-11-18: AquaFlow Studio 1.2.76 - Easy Fountain Design: real-world motion, water, laser and flame looks**

- **User report:** some 3D objects too big, some visuals poor, no visible difference between 1D, 2D and 3D nozzles.
- **Research** (Huaxin, Himalaya, Symphony product pages; jet drag/breakup papers): 1D = one swing axis (about +/-60 deg, sweeps in one vertical plane); 2D = tilt (up to +/-80 deg) + 360 deg rotation (any direction in a cone); 3D = 2D + a 360 deg spinning nozzle head (a multi-outlet/fan head twists the water). Real jets: glassy stream near the nozzle breaking into spray, drag shortens reach, splashes on landing.
- **Motion** (`fx/easyDesigner.js` motionOf, `EasyScene.js` motionState/outletDir): patterns by axes (1D sweep/wave; 2D rotating cone, figure 8, cross, free dance, spiral); 3D adds head spin (rpm), outlets on the head and their splay; motion slowed to the drive's top speed in deg/s (shown when it limits); the nozzle model now tilts, rotates and spins with its head.
- **Water:** drops keep the direction they left with; tight core breaking up into spray (10 m jet spreads about 1-1.5 m), horizontal air drag, landing splashes; water leaves from the real nozzle outlet height; moving heads get a full particle budget per outlet.
- **Sizes:** equipment at real size (was 2.5x), smaller base discs, name labels a constant size on screen.
- **Lasers:** thin cores (14 mm) with a faint haze glow fading with distance; visibility follows the Haze slider (new in the toolbar, shared with the full preview's render.laserHaze).
- **Flame:** fine particles in licking tongues, yellow root, orange body, see-through red tips (no longer a white blob).
- **Verified:** study scene in headless Edge (pump, 1D/2D/3D nozzles, straight jet with light, laser, flame), close-ups reviewed and tuned over three rounds; 2 new/updated tests; all 2,036 frontend tests pass.

**2026-11-18: AquaFlow Studio 1.2.75 - Easy Fountain Design: moving 1D/2D/3D nozzles, laser beams, flames and fog in 3D**

- **User report:** 1D/2D/3D nozzles were missing from the list (they were under Effects), and lasers/effects showed only their model in 3D.
- **Tray:** new tabs Moving 1D/2D/3D (33 items: motion_nozzle_*, OASE/Huaxin/Longxin/ICONVINA/… swing drives, dancing jets; All/1D/2D/3D chips), Lasers (38), Flame & fog. Motor-only actuators are no longer offered as nozzles; items that are not water outlets (control panels, tanks) never spray.
- **Moving water** (`EasyScene.js` motionDir): each drop keeps the direction the nozzle had when it was fired, so swinging jets trace real curving ropes. Patterns sweep, wave (offset along the row), circle, figure 8, cross (2D) and spiral + lift (3D); 1D nozzles only sweep. Sidebar: motion, speed (Hz), swing range, pan range, lift stroke, jet height (6 m default when the datasheet has none). Rotating baskets now spiral too.
- **Lasers:** driven by the shared `preview/laser/laserRig.js` laserFrame (same looks and the same 3 m audience rule as the full preview) and drawn as glowing camera-facing ribbons with sheets, cone, firefly dots and graphics outlines. Sidebar: look, colour, output, fan width, scan speed, tilt, pan, mount height, and the safety status (beams, raised beams, blanked + "Mount on a 3.5 m truss"). A laser dropped outside the basin is put on a 3.5 m truss (with a mast drawn) and the user is told why. Beam show lasers default to a fan.
- **Flames and fog:** flame column (white core → orange → red, steady or bursts, height/size) and a drifting fog cloud (density, spread).
- **Render fix:** the basin water surface is drawn before all particles, so jets, flames and beams above the water are no longer dimmed by it.
- **Verified:** 3 new tests; all 2,035 frontend tests pass; headless Edge: 1D/2D/3D nozzles dropped from the tray, figure-8 selected live, two lasers firing (1 and 9 beams, none blanked, the outside one on its truss), flame and fog visible. Not checked: real-GPU frame rate with many lasers.

**2026-11-18: AquaFlow Studio 1.2.74 - Easy Fountain Design: lights colour only the water their beam reaches**

- **Bug (user report):** a light moved to another area still coloured its old jet, because the colour followed the light's pairing (and an unpaired light followed the nearest jet at any distance).
- **Fix** (`fx/easyDesigner.js`): `lightCoverage()` models the beam as a cone up from the light (beam angle, 0.15 m lens, jet spread by nozzle kind); a jet takes a light's colour only for the share of its height inside the cone. Moving a light (drag or X/Y fields) re-pairs it to the jet its beam reaches best, or unpairs it; moving a jet re-checks its lights; dropping a light and Auto-connect all pair only within reach; plugging a light into an out-of-reach jet says so.
- **Verified:** 2 new tests (light beside jet A colours A only; moved to an empty corner colours nothing and unpairs; moved beside jet B colours B); all 2,032 frontend tests pass; installer rebuilt and installed on this PC.

**2026-11-18: AquaFlow Studio 1.2.73 - Easy Fountain Design: drag-and-drop 3D designer with live connections**

- **Why:** the Easy Fountain window was a small settings form. It is now a full-workspace designer: big 3D space, asset tray below, properties on the right (`components/panels/EasyFountainPanel.jsx`, `panels/easy/EasyScene.js`, logic in `fx/easyDesigner.js`, 8 tests). Menu entry renamed "Easy Fountain Design".
- **Assets:** tray tabs Nozzles / Pumps / Valves / Lights / Effects with search, straight from the fixture library (600+ items). Drag a card into the 3D space (or double-click to add at the view centre). Items use the procedural GLB equipment models (2.5× size so they can be grabbed).
- **Auto-connect:** a new nozzle joins the nearest pump (through a free valve standing next to it); a new pump picks up every nozzle/valve without one; a valve plugs into the nearest jet without a valve; a light pairs with the nearest jet. Written only through `engineering/connections.js`, so Show Programming, Siemens I/O and the compiler read the same links.
- **Lines and plugs:** connections are drawn as cables (blue water supply, purple valve outlet, yellow light pairing) with a white plug at each end. Drag a plug onto another item to re-plug (green = allowed, red = not), drop it on empty ground to unplug; or edit the line in the sidebar.
- **Live properties:** pump power kW and VFD speed (jet height scales with speed squared; when the jets ask more than the motor gives, heights drop by (P_have/P_need)^(2/3) and the pump shows its load %), jet height/flow/bore/pressure, light colour/intensity/beam, valve open/closed, on/off switches, position/rotation, plus every other datasheet field under "All properties". Water particles ease to the new height like a pump ramp and take their paired lights' colour.
- **Also:** basin rectangle/circle sizing, problems list with one-click fixes, undo (Ctrl+Z), Delete, Ctrl+D, starter fountain (old one-click builder; now a 7.5 kW pump so it is not overloaded, and real library light types). Committed the earlier uncommitted Easy Fountain / equipment-model work (`src/fx/`, `equipmentAssets.js`, `public/models/equipment/`, `tools/generate_fountain_assets.py`) that this depends on.
- **Verified:** production build; all 2,030 frontend tests pass; headless Edge with real mouse drags: tray drop → auto-connect, plug dragged from pump 1 onto pump 2 re-plugs, item drag moves, pump speed 100→55 % lowers jets and load 83→14 %. Not checked by hand: real GPU frame rate with large designs, touch input.

**2026-11-14: AquaFlow Studio 1.2.72 - Laser and Fireworks designer tools with full catalogues**

- **Designer tools:** ◆ Laser and ✷ Fireworks next to Nozzle/Light (`designerCatalog.js` PLACEMENT_TOOLS). Each lists only its catalogue, grouped by family; placement, arrays, properties, undo work like nozzles; lasers/pyro/sfx may stand outside the basin; new LASERS and FIREWORKS layers; plan symbols for lasers, pyro and sfx.
- **Laser catalogue:** `data/laserLibrary.js`, 38 products (RGB show 1-60 W, single colour, water-screen graphics, fan/sheet, liquid sky, sky/searchlight, firefly/star-field, moving head, facade mapping) with power, kpps, divergence, class, NOHD estimate, control. New looks: water-screen graphics, firefly, searchlight, liquid sky, moving head; sky lasers get an aviation note in preflight.
- **Fireworks catalogue:** `data/pyroLibrary.js`, 141 products: shells 50-150 mm in 18 effects, cakes, comets/candles, mines, gerbs/waterfalls/wheels/lancework, close-proximity stage pyro, water-surface pyro, plus 11 non-pyro special effects (`sfx_*`: cold spark, flame, CO2/cryo, confetti/streamer, smoke/haze) on normal DMX-style channels. Each effect has its own 3D look. Real pyro stays export-only.

**2026-11-13: AquaFlow Studio 1.2.71 - real lasers, fireworks (export-only), Codex lighting and Siemens work**

- **Lasers:** `preview/laser/` - each placed laser projector emits from its own position (mount height), channels `laser_intensity`, RGB, `laser_pattern` (beam/fan/cone/sheet/scan), `laser_pan/tilt/size/speed`; Show Studio `laser` effect with six looks; beams visible only with haze (new Haze slider). Safety: beams kept above `minBeamHeightM` (3 m) over audience areas (new "Audience area" land surface), preflight warns. Not yet mapped to the projectors' 8 DMX channels; Python show-frame mirror has no laser clamp.
- **Fireworks:** `data/pyroLibrary.js` (31 products, NFPA 1123 rule-of-thumb estimates), `show/pyro.js`, `preview/pyro/` particles on show time. Cues are placed at the burst; ignition = burst - lift time. Safety circles in the 2D plan, preflight (audience/building/walkway inside circle, wind > 9 m/s). AquaFlow never fires pyro: clips are stripped from `compileForSite` and backend preflight; "EXPORT PYRO FIRING SCRIPT (CSV)" for the operator's firing system.
- **Codex work committed:** film-water layer, fountain indirect light, advanced lighting, motion blur, RGBW lights, photometry/luminaire models, special-nozzle simulation (frontend + backend), Siemens buffered runtime/TIA package updates; electron-builder now packages the freshly built engine.

**2026-11-13: AquaFlow Studio 1.2.70 - installer back to 179 MB, clean camera playback, emblem client show**

- **Installer size:** 1.2.69/1.2.70 builds were 1.93 GB because the build Python (3.12) has CUDA torch 2.5.1 + transformers/datasets installed, and PyInstaller bundled them (3.5 GB) although no engine code imports them. `backend/aquaflow-engine.spec` now excludes torch*, transformers, datasets, tensorflow, tokenizers, tiktoken, huggingface_hub, hf_xet, pyarrow, pandas, fitz/pymupdf. Engine 113 MB, installer 179 MB. librosa/numba/scipy stay (audio routes import librosa lazily).
- **Camera playback:** key markers and the dashed path no longer show while viewing through the animated camera (they sat in front of the lens); they show only in a free view while the Camera lane is open.
- **Emblem client show:** `frontend/scripts/build-emblem-show.mjs` writes a 30 s show onto the emblem pipe .aquapkg (sun ring, rays, hair, face, small star, staff, crescent, cup groups; 96 editable patterns; camera track from the curved side; slew and flow checks).

**2026-11-04: AquaFlow Studio 1.2.69 - Depence-style camera animation and reliable 3D zoom**

- **Why:** the 3D view only had hard-coded fly paths round one point and a wheel zoom limited to 3-25 m. Research: `reports/Depence camera animation for AquaFlow.md`.
- **Camera track:** `preview/camera/cameraTrack.js` (keys with position, target, FOV, ease; Catmull-Rom path; 8 site-sized moves), saved in `render.cameraTrack` with the project and .aquapkg. Sampled at show time, so video export is frame-exact.
- **Show timeline Camera lane** (`preview/camera/CameraLane.jsx`): diamonds to drag or click, + Camera key, Camera moves (including Rail along a guide line), Saved view -> key, View through camera, Keep horizon level, undo/redo, key inspector. Path and key markers in 3D (hidden in video). "Free view - Back to camera" chip after a free look.
- **Navigation** (`preview/camera/navMath.js`): zoom toward the cursor, eased, limits from site size; pivot orbit, right-drag pan, double-click pivot, Shift+wheel lens, F frame all, Home; Ctrl+1..9 / 1..9 saved views. The editor uses the same zoom rule. F over a 3D view no longer also fits the 2D plan.
- **Verified** in a headless browser with real mouse and keys on Odaa Tree (`Desktop/Camera_Anim_*.png`); all 1,817 frontend tests pass. Not checked by hand: the Studio's own 3D view following the track (scene test only), real trackpad, a finished video through the camera.

**2026-10-29: AquaFlow Studio 1.2.67 — AutoCAD-style drawing in the Site & Basin Designer**

- **Why:** typed lengths only worked for pipes; pool, land and depth outlines could only be clicked. Research: `reports/AutoCAD drafting methods for the basin designer.md`.
- **Shape engine** `engineering/drafting/shapeDraft.js` (pure, 40 tests): Polyline (line + tangent / 3-point / radius arcs, Close, Undo, click start to close), Rectangle (corners, `12,8`, Dimensions, Fillet), Circle (radius, Diameter, 2P, 3P), Polygon (sides, inscribed/circumscribed), Ellipse, Arc. Typed `5`, `5<30`, `@dx,dy`, `x,y`.
- **Command line** under the plan (`commandLine.js`, `CommandLineBar.jsx`, 11 tests): prompt with clickable options, typed text, history, live length/angle; idle shape buttons; aliases L, PL, REC, C, POL, EL, A; Enter/Space submits or finishes, empty Enter repeats, Backspace undoes a point, Esc clears then cancels.
- **Designer:** one draft session for pool / land / depth targets; sidebar shape buttons for each; the Rectangle/Circle/Polyline/Land/Depth tools start it; rubber band with edge lengths and a CLOSE ring. A rectangle stays a rectangular pool (W × L params), a circle a circular one; other shapes become freeform. Snaps and 15° polar tracking still apply.
- **Verified** in a headless browser: `REC` → corner → `12,8` → 12 × 8 m (96 m²); `L` → 5 → 4 → A → C closed shape; `C` → 4 → R 4 m. Screenshots `Desktop/Designer_Drawing_*.png`.

**2026-10-27 (evening): Green Tree Fountain from the user's concept sheet, CSV schedule and PDF plan**

- **New site:** `Desktop/Green_Tree_Fountain.aquapkg`, built by `frontend/scripts/build-green-tree.mjs` from `frontend/scripts/data/green-tree-nozzles.csv` (the user's 65-nozzle schedule, verbatim).
  - 65 vertical clear jets on a 13 × 5 grid (0.50 m × 0.75 m), 6 × 3 m footprint, 0.36–4.5 m. Rows taper 100 / 82 / 60 % per the PDF.
  - 3 VFD zones (centre row, inner rows, outer rows), about 42 m³/h, one solenoid per jet. Basin 9 × 6 m, 400 mm.
  - Lights: an 8° spot under every jet (yellow centre peak, orange side edges |x| ≥ 2.5 m, green canopy) and three purple 30° trunk-wash spots behind the centre. 60 s show.
  - Renders on the Desktop: `Green_Tree_Front/Angled/Side/Top_real_world.png`.
- **Deviations from the concept sheet:**
  - The sheet's tree-shaped top view and trunk jets are not in the schedule. The trunk is a light layer.
  - Colours follow regions, not the legend's height bands, because a spot's field reaches neighbours at 0.5 m pitch.
- **Preview finding (not fixed):** `utils/fullShowPreview.js` tints all water with the first lit light's colour ("representative", 0.12 wash). With mixed colours the first light in fixture order paints every column. The build script lists the green canopy lights first as a workaround.

**2026-10-27 (later): Green Dome design traced from the user's reference photo**

- **New site:** `Desktop/Green_Dome_Fountain.aquapkg`, built by `frontend/scripts/build-green-dome.mjs` (same pipeline as the Green Crown and tree designs: vite-node script → `.aquapkg`).
  - Read from the photo (basin ≈ 14 m across): dome 11.8 m wide × 7.6 m tall, every jet rising from a centre cluster of radius ≤ 1.4 m, arches landing on an oval 5.9 × 4.0 m.
  - 101 DN20 clear jets: a 9-jet centre bundle (7.6 / 7.2 m) and five rings A–E (12/16/20/24/20 jets, apex 6.8 → 2.5 m), each arc solved with the renderer's own physics for its apex and landing point.
  - Lights: an 18 W green light behind every jet aimed up along its arc, plus 26 × 36 W edge lights on the landing oval aimed inward (the photo's lit floor row). 127 lights in all.
  - 3 VFD pumps (core + A, B + C, D + E), 195 m³/h; basin 14 × 10 m, 500 mm; a 60 s show (core rises, rings open from the centre out, dome breathes, finale).
  - Renders on the Desktop: `Green_Dome_Front_real_world.png`, `Green_Dome_ThreeQuarter_real_world.png`, `Green_Dome_Side_real_world.png` (headless Edge, low quality, paused at 20 s).

**2026-10-27: AquaFlow Studio 1.2.66 — framing projectors, exit turbulence, viewpoint tree v3 from research**

- **Research:** `reports/Viewpoint tree fountain front view.md` (4 note files). Main conclusions:
  - The canopy can only come from plain smooth-bore jet crowns, backlit along a sight plane. Foam is white from the nozzle; fog cannot hold an elevated canopy outdoors.
  - Crown width is unmeasured: night-test 10/12/14/16 mm jets at 2.2/4/6.4 m before ordering.
- **Real-world light** (`lightFraming.js`):
  - Product `light_projector_framing_5200lm`.
  - `engineering.framing.blades` (half-space cut-offs, soft edge, ≤ 4).
  - Unpaired lights now light jets, weighted by a Henyey–Greenstein forward-scatter factor (g 0.8) toward the STAND HERE view.
  - `engineering.exitTurbulence`, with turbulent break-up x_b/d = 3.61·Tu^-0.275·We^0.334 (Trettel/Kusui) and an estimated crown width 0.3–1.0 m.
- **Viewpoint tree v3:**
  - Canopy: 81 plain jets (10–16 mm by row, half-pitch stagger), 344 m³/h, 9 VFD groups.
  - Lights: two green framing projectors behind the pool with the lower blade on the canopy-floor sight plane; 11° fill spots behind the jets.
  - Trunk: foam trunk with two 25° spots, and a 70 bar fog skirt.
  - Basin: 13 × 15.5 m for the splash margins.
  - Real-world STAND HERE view: a lit dome of green columns on a foam trunk, not the reference's solid canopy (estimated crowns too small).

**2026-10-26 (later): AquaFlow Studio 1.2.65 — real-world simulation by default**

- **Real-world mode** (`render.realWorld`, default on; `components/preview/realWorldLook.js`):
  - **Jets:** look comes from the product and physics only. Break-up uses Weber/Ohnesorge regimes (Reitz), L/d = 8.51·We^0.32 for clear jets (Grant & Middleman) and Weber/Rayleigh for laminar jets. A clear jet stays a column and gets a narrow droplet head near its apex. Foam/aerated families draw frothy columns.
  - **Lights:** water is lit only by real lights — beam angle, field angle, lumens (or W × 40 lm/W), inverse-square, aim — plus spill and 0.06 ambient.
  - **Overrides:** free `crownTuft` / `topLitFraction` / `columnGlow` are ignored, and the Realism report (Render tab) lists them and any generic data.
  - **Artistic preview:** the old look, stamped "Artistic preview — not real-world" in the viewport and in every export.
- **Also new:**
  - Lit band / bushy crown / foam look (`jetLook.js`), honoured only in artistic mode or where the product makes a head.
  - Saved camera views can carry a lens angle (`fov`).
- **Viewpoint tree** (`scripts/build-viewpoint-tree.mjs` + `scripts/data/viewpoint-tree-layout.json`):
  - 82 lance jets in 8 rows traced from the user's reference outline via the perspective formula, 4 foam trunk jets, 11° spots, 9 VFD groups (~300 m³/h).
  - In real-world mode it shows thin columns with lit droplet tops, not the reference's fluffy canopy (clear jets cannot make those heads).

**2026-10-26: AquaFlow Studio 1.2.63 — front-facing water sculptures (Odaa tree in the sun)**

- **Elevated and aimed nozzles** (`components/preview/elevatedNozzles.js`), all under `engineering.*` and all optional:
  - `mountHeightM`; `aimDeg` (0 up, 90 level, 180 down) + `aimAzimuthDeg` (plan degrees from +x); `reachM`; `fanAngleDeg` / `fanPlane`;
  - `catchAtM` (catch tray: the water stops there);
  - true dandelion spheres (`sphereRadiusM`, `sphereCoverageDeg`);
  - `steel_frame` fixtures (`tubes`), and automatic support pipes.
  - Absent fields give emitters identical to before (snapshot test).
- **New site:** `Desktop/Odaa_Tree_in_the_Sun.aquapkg`, built by `frontend/scripts/build-odaa-tree.mjs` and traced from the user's emblem.
  - A 24-ray sun: fans aimed inward from a 6 m ring, plus a disc that is a curtain caught by a curved gutter.
  - A canopy of 28 dandelion lobes plus green mist, and a trunk of 3 downward fans caught by a tray.
  - 256 fixtures, 9 VFD pumps of ≤ 15 kW each, and a 75 s presentation show.
  - Video: `Desktop/Odaa_Tree_in_the_Sun_Simulation.mp4`.
- **Fixes:**
  - The frontend now prefers the engine URL passed by the desktop app (`?api=`) over `.env.local`. The licence screen failed when port 8000 was taken by another program.
  - `crash-log.js` / `memory-check.js` are now packaged; they were missing, so the 1.2.63 build hung on start.
  - A stray apostrophe in plcSync.js.
- **Also shipped, partly finished (from the 3 interrupted agents):**
  - The stability work: main-process log, crash records, memory banner, save-with-song.
  - The Connections editor files.
  - The pump-flow preflight check, not yet wired into the gate.
  - The PLC frame-accurate timing: frontend only. The backend contract-v3 changes are uncommitted and not in the engine (engine stays 1.2.62).
- **Tests:** frontend all chunks pass.

**2026-10-21 (evening): AquaFlow Studio 1.2.62 — Site sync on every PLC path**

- **One helper for every path** (`studio/plcSync.js`): every way of sending the timeline to the PLC now applies Site sync — "Play on PLC" and Advanced PLC controls → "Compile current clips" (Show Studio and Show Programmer).
- **Never twice:** already-shifted clips (marked with `siteShiftMs`) are not shifted again. The 60-second device test and "Recompile previous show" are left unshifted on purpose.
- **Engine keeps the timing:** a compiled show keeps a numbers-only `sync` summary (music start offset, shift per output kind). An edit keeps it as `previous_show_sync`, so a recompile reuses it.
- **TIA package:** carries `siteSync` in AquaFlowShow.json and a plain `SITE-SYNC.txt` ("START THE MUSIC N ms AFTER THE PLC SHOW STARTS"). ShowTimeline.csv holds the shifted cue times.
- **Tests:** frontend 1,510 pass; backend 1,322 pass (21 skipped). Engine 1.2.62 rebuilt and installed; it starts with the AI configured.

**2026-10-21 (later): AquaFlow Studio 1.2.61 — React 19, Claude in four more places, sound ↔ fountain sync**

- **React 19.3.1:** no source changes needed. Frontend 1,506 tests pass (149 files).
- **One AI call for every feature:** `backend/services/ai_common.py`. The key is kept in `~/.aquaflow/director_key`; a key saved from the UI now also goes there.
  - **Words → patterns** (Show Studio AI tab, `/api/ai/compose`): plain words become placements, rendered through `renderPlan` so they respect the hardware. The rule-based composer is the fallback.
  - **AI critic** (plan strip, `/api/ai/critique`): findings with one-click fixes (swap look / retime / mute / level). Checked in the installed app on Lebu: 16 s, real findings (weak climax, idle centre baskets).
  - **AI design review** (Design → Engineering Tools, `/api/ai/design-review`): on Lebu it flagged pumps at 118–147 % of rated flow, wind height loss, overlapping groups and the baskets on Pump 4.
  - **Commissioning helper** ("✦ Ask AI" in Preflight and on PLC faults, `/api/ai/commissioning-help`): secrets are redacted and fixed safety rules apply (never bypass interlocks, never remote start). Advice only.
- **Site sync** (`siteSync.js`, "⏱ Site sync" in Show Studio and in the PLC panel):
  - **Model:** every output's delay (PLC frame, network, valve / VFD, water rise, DMX) against the music's delay (player, DSP, amplifier, speakers → listener at c = 331.3 + 0.606·T).
  - **Applied** only to what is sent to the PLC (`compileForSite`), without counting the water lead twice. Recommended music start offset; optional "play the music from this PC when the PLC show starts"; "Preview as heard at the audience".
  - **On site:** sync test (click track WAV + PLC test cues) and a video / tap measurement that saves corrections.
  - **Lebu defaults:** jets +763 ms, baskets +837 ms, lights +71 ms; audience spread 60 ms; music starts 127 ms after the PLC.
  - **Defaults need measuring on site.** PLC frames are about 100 ms, so cue jitter is about ±75 ms.
- **Engine 1.2.61** rebuilt (PyInstaller); backend full test suite passes.

**2026-10-21: AquaFlow Studio 1.2.60 — AI director key survives updates**

- The desktop app reads `%USERPROFILE%\.aquaflow\director_key` (next to the licence) and gives it to the engine only, as `ANTHROPIC_API_KEY` (`desktop/main.js` `directorKeyEnv`). The engine's own `data/director_key` is lost on reinstall.
- Key installed for this PC; the engine reports `/api/director/status` configured (claude-opus-5-5). The key is never in the repo.

**2026-10-20 (late night): AquaFlow Studio 1.2.59 — water follows its stem, and videos with sound**

- **Water follows its stem** (`stemShow.js`):
  - A tick box next to "♫ Create patterns from the music" builds the stems4-style show in the app.
  - Every linked group plays all song long with its own family of waves (`STEM_LOOK_FAMILIES`). Each wave's level follows its stem moment by moment (`field.music`).
  - Lights follow the song.
  - "Song" (the whole mix) can now be picked as a music part. Links are suggested from group names (bass / vocal / song / drum). The tick is saved in `studio.site.followStems`.
  - On Lebu it scores 64.2 with every hard gate passing (the script scored 62.4). Checked in the installed app on the new-song Lebu show: 14 waves per group, 26 light phrases.
- **Video export with sound:**
  - The song is encoded as AAC 48 kHz stereo with WebCodecs, cut to the export range and in sync with frame 0 (`video/soundtrack.js`, `bakedEncoder.js`).
  - New "Include music" tick box (setting key `includeMusic`). The old `bakeAudio:false` saved in older projects no longer silences exports.
  - If audio fails, the video is still saved, with the reason shown.
  - Checked in the app: a 20 s render from 0:40 gives h264 20.000 s + aac 48000 Hz 2 ch 19.989 s.
- **Tests:** studio + video + store + preview, 34 files / 434 tests pass. Built with two parallel agents.

**2026-10-20 (late night): AquaFlow Studio 1.2.58 — group check (shared jets and pumps)**

- **`groupAdvisor.js`:** finds pairs of water groups that cannot move on their own:
  - shared jets (a jet can only do one thing at a time);
  - shared pumps (jets on one pump rise to the same height).
  It suggests the fix: separate groups, and one pump with a VFD per group.
- **Which groups it compares:** only groups that matter — groups linked to music parts, groups with patterns, and the group being made. Groups whose patterns never play at the same time, supersets (All jets ⊇ a side) and folder/child pairs are skipped.
- **Where it shows:**
  - a one-line warning when a group is created;
  - a "Group check" box in the Group tab of Show Studio;
  - in the Pattern builder, only for stem links made by hand, with a count on "Link parts by hand".
- **On real shows:**
  - Lebu 4 stems: 6 pairs, e.g. "Group 2 and Group 4 share 44 jets and 4 pumps".
  - Original Lebu: 1 pair, the baskets share Pump 4.
  - Grand Lake: none.
- **Tests:** `groupAdvisor.test.js` (5); studio 165 tests pass. Checked in the installed app (Group 2 → 3 warnings).
- **Also:** new song show `Desktop/Lebu_Fountain_4_Stems_Live_Music_New_Song.aquapkg` (6493786.mp3, score 66.3) with its video. Test kit for another PC: `Desktop/AquaFlow_Test_Package` (installer 1.2.57 + shows with songs embedded). The crashes come from Windows having no page file (the commit limit equals the RAM).

**2026-10-20 (night): AquaFlow Studio 1.2.57 — stems drive the waves (music envelope)**

- **`wavePatterns.js`:** a field can carry `music = {rate, values, floor, source}`. `musicGain` scales the wave's level moment by moment by its stem, and the field is sampled at 0.1 s while it is set. Test added (studio 160 tests pass).
- **Lebu 4 stems show:** `Desktop/Lebu_Fountain_4_Stems_Live_Music.aquapkg`. All 4 groups play together all song long again (G1 bass, G2 vocals, G3 song/mix, G4 drums). Each group gets wave looks from its own family, shaped by its stem. 40 waves shaped; score 62.4; every hard gate passes. Lights follow the song.
- **Known limit:** every jet belongs to two groups (the user's design), and jets share pumps, so visible per-group following is weaker than the per-group pattern (bass 0.40, vocals 0.18, song 0.40, drums 0.05 correlation).
- **Full simulation video** rendered in the installed app (Video export, whole show).

**2026-10-20 (evening): AquaFlow Studio 1.2.56 — world wave library**

- **Research:** `reports/Wave pattern catalogue for fountains.md` (+ notes): 21 mathematical, 16 natural / crowd and console / pixel-engine waves; formulas, tempo rules, music parts, solenoid / VFD limits.
- **`waveLibrary.js`:** 16 new wave kinds, each a closed form in 0..1, with editor controls:
  - radial ripple (real distance), spiral arms, moving spot (Lissajous), two-source interference, lake / aurora (flowing noise);
  - standing wave (mode), ocean sets, sawtooth run, wave packet (beats), bounce, ringdown, surf break, tidal bore, firework burst (peony / willow), flame, heartbeat (lub-dub on alternating jets).
- **Wave engine:** `memberGeometry` now gives every jet its real plan position (nx, ny), radius, angle and distance from the start jet. New origin: "Centre of the group".
- **Look library:** 15 new looks tied to bars, with music parts, controls and valve mode.
- **Heartbeat fix:** lub and dub now play on alternating jets. On solenoids the old version merged into one thump.
- **The planner** picks the new looks automatically: plan-v1 scores 73.4 (was 72.9), 100 % of cases pass (`eval/waves`).
- **Lebu 4 groups show:** `Desktop/Lebu_Fountain_4_Groups_Wave_Library.aquapkg`. The groups take turns about every 15 s, each with waves from the new library. Score 60.5 (was 54.3); every hard gate passes. Checked in the installed app (moving spot, spiral arms).
- **Tests:** studio 24 files / 159 tests pass (one parallel run hit a worker out-of-memory crash and passed on the rerun).

**2026-10-20 (later): AquaFlow Studio 1.2.55 — new showpiece site "AquaFlow Grand Lake" designed and programmed to the DJ Milla mashup**

- **Saved show:** `Desktop/AquaFlow_Grand_Lake_DJ_Milla_Mashup.aquapkg`. Rebuild it with `aquaflow/frontend/scripts/build-grand-lake.mjs`.
- **The site:** a 72 × 36 m lake with 266 fixtures, read by the planner as 9 areas.
  - 32 front comet jets (5 m, solenoids, 2 pumps), 16 Huaxin 2D swing nozzles (9 m, sway), a 14 m grand geyser and two 10 m geysers (own VFDs).
  - 2 peacock crowns of 8 (7 m, one pump each), 24 back comet jets (9 m, solenoids, 2 pumps), 5 OASE air shooters (30 m), 105 RGB/RGBW lights.
  - Promenade, seating steps, lawn and planting beds around the lake.
- **The show:**
  - Score 76.7 (best of 6); every hard gate passes.
  - Arc: intro → drops at 0:34 / 2:07 with shooters → build at 1:41 → climax at 3:17 with a shooter salvo.
  - Checked in the installed app at 0:44, 2:02 and 3:23.
- **Fixes this uncovered:**
  - The planner added a mirror partner twice, so coverage looked met early and the last areas (heroes) never played. Hero areas now always join the climax and drop sections.
  - Straight lines and compact clusters stay one area; only big rings and perimeters split by side (Lebu unchanged).
  - Swing nozzles count as water and sway on the pan axis. Keyed motion curves animate in the JS and Python frame evaluators.
  - Air shooters fire at least one refill cycle apart (≥ 6 s).
- **Tests:** 629 studio, preview and show-frame tests and the backend frame tests pass.

**2026-10-20: Automatic show plan built (Phases 0–5 of reports/Automatic fountain shows for any site.md) — AquaFlow Studio 1.2.54**

- **Research:** `reports/Automatic fountain shows for any site.md` (+ notes). Conclusion: plan the arc, search the phrases, compile the physics; no training data needed; avoid NC-licensed models.
- **Phase 0 — measurement:**
  - `showMetrics.js`: hard gates (valve dwell, pump ramp, flow budget, light overlap, splash at the site wind) and 8 metrics on the compiled show.
  - `evalCorpus.js`: licence-free synthetic songs (pop, ballad, EDM build/drop, 6/8) and sites (ring, lake front, plaza).
  - `npm run eval:shows`: writes a scorecard to `aquaflow/frontend/eval/`.
- **Phases 1–2 — the planner:**
  - `siteCapability.js`: pumps as sources, coupled outlets, layers, audience front, mirror areas, limits, wind.
  - `arcPlanner.js`: energy-ranked arc, coverage and layer targets, casting rotated by seed, a dip before the climax, hero budget, repeats.
  - `lightScript.js`: one colour story per song.
  - `lookLibrary.js`: 22 looks, including the new Running gap and Wall pulse.
  - `phraseSearch.js`: beam search with costs, locks and variants.
  - `planRender.js` / `autoShow.js`; `musicMeter.js`: 3/4, 4/4, 6/8 felt in two, 12/8, bar shift, nudge, tap, accent that rises or bends.
  - UI: plan strip in the 3D timeline (Variant A/B/C, New show, locks), meter row, audience side, wind and allowed splash in the Pattern builder.
- **Phase 3 — deep analysis:**
  - Engine `services/deep_music.py` (numpy only, about 1 s per song) and `/api/music/deep`: K-weighted loudness, structure with repeat groups, build-ups and drops, mood and key, vocal phrases.
  - Merged into the plan: drops land with a hero and a dip before; the palette comes from the mood.
  - `docs/MODEL_LICENSES.md`: register of model licences.
- **Phase 4 — physics:**
  - `preview/waterPhysics.js`: jet column rise with closed-form drag, drops by terminal speed, wind drift, splash footprint, wind-safe height, visible lead, and a calibration fit from video.
  - The site model keeps every area's water inside the basin (calm air too) and explains lowered areas in tips. Shared pumps never run above the lowest cap of their open jets. The flow budget is counted on the valves' real open times.
  - New "Calibrate from video…" dialog.
- **Phase 5 — learning:**
  - `preferences.js`: A/B choices fit metric weights; look favour from locks and deletions.
  - Best of 4.
  - Optional AI director: engine `show_director.py` + `/api/director` (anthropic SDK, claude-opus-5-5, structured JSON limited to the real ids, server-side fallbacks; key stored by the engine on the machine, git-ignored). Merged by `directorPlan.js`; the rule planner remains the fallback.
- **Scorecard `eval/phase5`:**
  - New planner: 72.9, 100 % of cases pass every hard gate.
  - 1.2.52 rules: 56.3, 92 % pass.
  - Lebu with its real basin: 75.1 vs 48.0 for the old rules, which fail splash on all 137 jets.
  - The ring-site ballad is the one case where the old rules score higher (71.8 vs 64.1).
- **Finding on Lebu:** the perimeter jets stand 0.30 m from the basin edge. In calm air the planner keeps them at about 2 m (35–50 % of the 4–6 m design) and the baskets at about 3.2 m; at 4 m/s wind almost everything must be lowered or off. For full height, move or angle the nozzles inward or allow more splash.
- **Checked in the installed 1.2.54 (Lebu + DJ Milla mashup):**
  - Find beats 2 s; deep analysis 7 s (9 sections, 4 drops, 4 build-ups, A# minor).
  - Create patterns: a planned show in 6 s (intro → builds → highs → rest → climax at 3:16, 38 famous looks).
  - Variant B re-arranges; a locked phrase survives Best of 4 (5 s).
  - The music graph shows the deep sections with repeat groups.
  - Engine 1.2.53 packaged smoke: health, deep analysis and director status all answer.
- **Tests:** frontend 142 files / 1416 tests pass; backend deep music 7 and director 4 pass.
- **Needs the user / site:**
  - Legal check before bundling beat_this / HTDemucs.
  - People to rate A/B videos.
  - Calibration videos of the real nozzles.
  - Wind thresholds for the site.
  - An Anthropic API key, only if the AI director is wanted.
  - 20–50 annotated Ethiopian / Arabic songs.

**2026-10-19 (night, after 1.2.51): AquaFlow Studio 1.2.52 installed — patterns from the music understand the fountain design; world-famous looks**

- **Design reader** (`fountainDesign.js`) builds the fountain's structure from the Engineering design:
  - Nozzle kinds: straight jet, rotating basket, moving, shooter, geyser, mist, curtain/fan, ring/flower, jumping.
  - Solenoids, pumps and lights, and how they connect: nozzle → `solenoidValveId` / `linkedValveId` / the valve's `controlledFixtureId`; nozzle → `pumpId` / the pump's `servesValveIds`; light → `pairedNozzleId`, else the nearest nozzle.
  - Areas by where the jets stand (centre / front / back / left / right; a compact centre piece stays whole), and what each area can really do:
    - `switch`: own solenoid, height from the pump.
    - `pump`: no valve, shares a pump.
    - `height`: own height control.
  - Design tips, e.g. Lebu's 3 rotating baskets share Pump 4 with 33 perimeter jets, so they rise whenever those jets fire.
- **Design-aware generator** (`musicPatterns.js`, `designRows`, `fitToControl`):
  - Every area gets a part: melody on moving nozzles, bass on the tallest, kick on the biggest switched area, hats on the low jets; left/right pairs share a part, mirrored.
  - Lights follow their own area.
  - Pump-only jets breathe together; solenoid hits are at least 2.2 s apart.
  - A resting part gives its area a calm slow wave instead of going dark.
  - Fixed "valves open / pumps 85 %" recipes on the driven hardware are muted (and reported).
- **World-famous looks** (`famousPatterns.js`, 13): shooter salvo, stadium wave, swaying arcs, peacock fan, crossing waves, rolling sea, see-saw, rain, waterfall steps, heartbeat, lotus bloom, grand swell, and a grand finale for the last chorus.
  - Every other phrase uses one the area can perform.
- **Hardware follow** (`hardwareFollow.js`, called by `compileStudio` for recipes with `hardware`):
  - Each jet's pattern becomes real solenoid open spans (1 s minimum on and off).
  - Each pump's VFD speed is the highest open jet's level, ramped at 40 %/s up (pre-ramped) and 30 %/s down, and it stops when its outlets are closed.
  - Nozzle clips are rewritten to the water they will really get (valve × pump) for the preview. Jets with their own solenoid are marked `asBuilt` and skipped by the PLC; valve-less jets keep their clips, which open their implied Siemens valves.
- PLC: `nozzleLinks` reads `engineering.solenoidValveId`; `clipsForPlc` maps nozzles through the site's `nozzle_ids` too; gaps under one scan (10 ms) are not reported as closings.
- Lebu result (`Downloads/Lebu_Fountain_DJ_Milla_Mashup_Vol4_Design_Aware.aquapkg`):
  - Every output is driven: 134/134 jets, 3/3 baskets, 134/134 solenoids, 4/4 pumps, 146/146 lights. Before, the solenoids were held open, the pumps were fixed at 85 % and 40 lights were never used.
  - 63 patterns, 29 of them famous looks; 5,331 valve openings with no on or off time under 1 s.
  - PLC check against a site built from the design: 0 errors, 0 warnings.
- Checked in the installed 1.2.52: Pattern builder → "Your fountain" lists the 5 areas and the tip; links are suggested per area; Create patterns from the music → 63 patterns.
- Tests: new `fountainDesign.test.js` (10); full frontend suite 137 files / 1392 tests pass.

**2026-10-20: AquaFlow Studio 1.2.51 installed — smooth pattern changes**

- Patterns from the music now change smoothly:
  - Phrases are 16 bars (8 in choruses), and the effect family rotates every 2 phrases.
  - Laps are calmer: kick pulses every 2 beats, chases over 2 bars, breathing over 2–4 bars.
  - Each part's peak changes by at most 15 points per phrase.
  - Every pattern eases in and out over one bar towards 45 % of its level (new `recipe.ease` in the show compiler), so neighbours hand over at the same height.
- Overlap fixes (the Siemens compiler rejects overlapping clips on one output):
  - Patterns on one group never overlap after the early-start shift; this was a real bug that left about 6,000 overlaps in the earlier HIGH show.
  - Each jet or light belongs to one linked part only; later links get the free fixtures and are reported as skipped when none are left.
  - The chorus burst uses only free jets.
- New show: `Downloads/Lebu_Fountain_DJ_Milla_Mashup_Vol4_HIGH_Smooth.aquapkg`, with 0 overlaps.
  - On the stair jets: 12 changes instead of 22; mean jump at a change 10 % instead of 28 %, maximum 44 % instead of 88 %.
- Checked in the installed app: Load song → Find beats (2 s) → Split the song (15 s) → Create patterns from the music (50 patterns).

**2026-10-19 (late night 2): AquaFlow Studio 1.2.50 installed — timeline music graph as lines; much higher water**

- Music graph: each lane (Song, Drums, Bass, Vocals) is now one loudness line that rises and falls with the music, with a light fill and faint bar, beat and section lines behind it. The colour band heat map was removed at the user's request.
- Generated music patterns now peak at no less than 70 % of the jets' design height (`PEAK_FLOOR`), with louder phrases reaching 100 %.
- New show: `Downloads/Lebu_Fountain_DJ_Milla_Mashup_Vol4_HIGH.aquapkg`.
  - The Lebu jets were redesigned: perimeter 0.65 → 4 m, back row → 6 m, centre baskets 0.9 → 8 m, with pressure and flow recomputed for the same nozzles.
  - The pumps became 4 × Inline VFD 18.5 kW (111 m³/h at 37.8 m).
  - Hydraulic solve: about 22 m of head at the operating point, so every jet can reach about 10 m (design heights reachable).
  - The solve warns of high pipe velocities on its assumed pipe sizes: real pipework must be sized for about 500 m³/h. Spray may also leave the 16.8 × 10 m basin in wind; check the splash envelope on site.

**2026-10-19 (late night): AquaFlow Studio 1.2.49 installed — music frequency graph in the timeline, patterns from the music**

- Research report: `reports/Music frequency fountain choreography.md` (industry practice, MIR features, hydraulic limits, auto-choreography, timeline UI). Key point: top shows are hand-programmed against a timeline; band-to-nozzle automation alone reads as "jumping water", so a good editor graph and section/phrase-based pattern choice matter most.
- **Frequency bands** (`stemBands.js`): sub 20–60 / bass 60–250 / low-mid 250–500 / mid 500–2k / high-mid 2–4k / presence 4–6k / brilliance 6k+ Hz, at 20 frames per second, normalised per band, stored compactly (base64). Stems and the split now run at 22 kHz so the hi-hat bands exist; the split also stores the whole-song ("mix") graph.
- **Music graph in the 3D show timeline** (`MusicLanes.jsx`): Song, Drums, Bass and Vocals lanes as band heat maps (low at the bottom), kick and hat ticks when zoomed in, bar and beat lines, section names. The "♫ Music" toggle shows or hides it; "♫ Music graph" analyses the song when no graph exists. Dragged blocks snap to beats (hold Alt for free movement).
- **Create patterns from the music** (`musicPatterns.js`): real, editable pattern-builder units per phrase (8 bars, 4 in choruses) and per linked group.
  - Kick → pulse, chase or ripple; hats → sparkle or chase; bass → breathing or wave (slow, pump-level); melody → wave, mirror or breathing while singing, resting when silent.
  - The effect family rotates every 2 phrases; repeated sections match; a jump into a chorus fires a 1-bar burst with a white flash.
  - Every pattern starts early by 0.1 + 1.2·√(2h/g) s for its tallest jet; lights follow in section colours.
  - "Follow exactly" (the curve mode) is kept as a secondary option.
- Ready show: `Downloads/Lebu_Fountain_DJ_Milla_Mashup_Vol4_Music_Patterns.aquapkg` — 110 patterns, 6,744 cues.
  - Kick: 18 pulse / 14 chase / 10 ripple. Hats: 16 sparkle / 7 chase. Melody: 14 mirror / 9 wave / 5 breathing. Bass: 15 breathing / 7 wave.
- Tests: programmer 20 files / 125 tests pass; other frontend folders pass.

**2026-10-19 (night): AquaFlow Studio 1.2.48 installed — shows programmed from music stems**

- Pattern builder → **Stems**:
  - **Load stems** (separate tracks; the part is guessed from the file name) or **Split the song**, which estimates drums, bass and the lead melody from the full mix with no AI model (`stemSplit.js`: STFT, median-filter harmonic/percussive separation, frequency bands).
  - **Link** each part to a water or light group and set its level range, then **Program from stems**.
- What each part does (`stemProgram.js`): kicks and hats lift the jets on every hit, then they fall away; bass and other parts follow their loudness; a melody moves the jets with the notes (YIN pitch) and rests where nobody sings.
- How it is stored: keyed curve recipes in 16 s blocks at 20 per second (`recipe.sampleRate`, new in the show compiler).
- Suggestions: melody to moving or rotating jets, bass to the tallest jets, kick to the biggest nozzle group. Pump/valve groups and overlapping groups are never suggested.
- Stems are saved in `programmer.stems` (curves only, about 50 KB per stem).
- Your song: `Downloads/Lebu_Fountain_DJ_Milla_Mashup_Vol4_Stems.aquapkg` (256 s, 93 BPM).
  - Links: vocals melody → baskets; bass → back row; kicks → left/right stairs; hats → front point; lights follow the matching parts; pumps run and valves stay open.
  - Checked: stairs jump on 35/40 strong kicks; baskets rest in 40/40 silent and play in 40/40 sung moments; the song attaches and verifies in the app.
- Tests: stem analysis, split, programming and builder UI pass; all frontend folders pass.

**2026-10-19 (evening): AquaFlow Studio 1.2.47 installed — whole simulation for 3D software (D5 Render, Max, Maya, C4D, Unreal, Blender, Houdini)**

- 3D Export → "Whole simulation for 3D software" has three one-click targets:
  - **D5 Render · 3ds Max · Maya · Cinema 4D · Unreal:** an Alembic water mesh (`_water.abc`) plus the pool and site (`_scene.fbx`). D5 imports animation only as Alembic.
  - **Blender — complete scene:**
    - VDB water with a `Cd` grid of the RGB fixtures' light;
    - the RGB fixtures as spot lights keyed from the show (identical neighbours merged to stay under EEVEE's 128-light limit);
    - the pool and site (`.glb`), camera and render settings;
    - a `.py` that builds and saves the `.blend`.
  - **Houdini / VFX:** VDB (density, vel, Cd) plus PLY particles.
- New native Alembic (Ogawa) writer `export3d/alembic.js`, built from the reference library source (Ogawa groups and data, AbcCoreOgawa headers, PolyMesh and Xform schemas). It is streamed frame by frame; the desktop writer gained append and patch modes.
- Water surface per frame from the density grid (`surfaceNets.js`). A test sphere is closed and outward-facing.
- Verified with Blender 3.3's Alembic library: import has 0 errors; one animated mesh, 25–151 frames, Cd vertex colours; the water sits inside the FBX basin. Full Blender package built and rendered (548 objects, 120 animated lights). D5, Max and Maya aren't installed here, so they were not tested directly.
- Size at Standard (5 cm) detail is about 2 MB per frame of Alembic; use Light (8 cm) or shorter ranges for long shows.
- EEVEE crashed on the GT 730 with 2 px volumetric tiles and 120 lights; the builder now uses 4 px tiles and no light shadows.
- Ready export of Lebu 0–5 s: `Pictures/render/Lebu_full_export/`.

**2026-10-19 (later): AquaFlow Studio 1.2.46 installed — VDB density visible in Blender**

- A user export (5 s of Lebu) showed nothing in Blender. The files were valid, but:
  - frame 1 is empty (the show starts with the jets off);
  - the water sits at its design position (about −14, −23 m), not the origin;
  - the raw water fraction peaked near 0.03–0.05 in 5 cm voxels.
- `density` is now the water fraction divided by the fraction of a 10 mm stream, so a jet core is about 1 at any voxel size. It renders at Principled Volume Density 20–50, and the manifest records the reference. A ready scene for that export: `Pictures/render/Lebu_Fountain_Water.blend`.

**2026-10-19 (afternoon): AquaFlow Studio 1.2.45 installed — OpenVDB simulation export; pumps drive the 3D preview**

- **OpenVDB simulation cache:** new section in 3D Export. It replays the show through the 3D preview's own emitters and physics (fixed 1/60 s step, seeded, so repeat exports are byte-identical) and writes one `.vdb` per frame plus a JSON manifest.
  - Each frame has a `density` grid (water volume fraction) and an optional `vel` grid.
  - Optional PLY particle cache.
  - Axis presets: Y-up metres (Houdini, Maya), Z-up metres (Blender), Z-up centimetres (Unreal).
  - Native writer (`export3d/openvdb.js`): format 224, active-mask compression.
  - Verified in Blender 3.3 (real OpenVDB library): grids load, a thresholded test sphere comes back in place, and the Lebu frames sit exactly over the design.
  - Speed on Lebu: about 64 ms and 0.6 MB per frame at 5 cm voxels, so the full 160 s show at 24 fps takes about 4 minutes and 2.3 GB.
  - Desktop file writer now accepts `.vdb`, `.ply` and `.json`.
- **Pump fix:** the preview's hydraulic solve used a fixed supply head (`design_head_m`) and ignored placed pumps. It now:
  - solves the operating point of the placed pumps' combined curve (generic quadratic from flow and head, run in parallel);
  - slows a pump when power × efficiency cannot supply its rated duty (affinity laws);
  - makes the edited Flow (m³/h) win over the library's derived L/min.
  The pump properties panel shows what the pump delivers. On Lebu, the 4 pumps give 7.8 m of head, so jets now reach their 3 m design height; the old 4 m fixed head had capped them at about 1.9 m.
- **Basket search really fixed:** the designer's library list dropped `family`, `model` and `tags`, so "basket" found nothing in 1.2.44. 1.2.44 also packaged a stale web build (`npm run build` instead of `build:web`). Both are fixed; the installed app finds 6 basket nozzles.
- **Engine rebuilt** (`resources/engine-1.2.45`, smoke-tested). The installer had been shipping the 1.2.37 engine, so last session's backend swing-range change also ships now.
- Tests: frontend all folders pass; backend full suite passes; desktop render-export tests pass.
- Note for scripted launches: VS Code sets `ELECTRON_RUN_AS_NODE=1`; clear it or the app exits at once.

**2026-10-19: AquaFlow Studio 1.2.43 installed — 132 real catalogue products, solenoid jets, real swing ranges**

- New `frontend/src/data/fixtureReferenceProducts.js`, merged into the library (595 → 728 items). It covers real products from OASE, Safe-Rain, Longxin, Huaxin, Himalaya, Fontana, ICONVINA, TNC, Pudisc, Symphony, Crystal Fountains, Atlantic, LSI, Kasco, Kvant, Christie, Bürkert and Airkert:
  - Water nozzles: clear and hollow jets, foam and frothy columns, bells, flowers, spheres, crowns, fans, willows, laminar, jumping and deck jets, rotating nozzles, water screens, a digital curtain.
  - Solenoid jets (new family) and 20 1D/2D/3D swing drives.
  - Effects: air shooters, fire-water, fog, lasers, a projector.
  - Equipment: lights, DMX pumps, fast solenoid valves and diverters, show control, level and wind control, underwater electrical, strainers.
- How the data is recorded: each item carries one catalogue operating point, the published range, its source URL and an "est." note. Items stay flagged generic until a datasheet is attached. For water nozzles, the orifice size is the equivalent that reproduces the catalogue flow, so the physics checks hold.
- Moving nozzles: the JS and Python show frames now clamp pan and tilt to half the fixture's published range (at most 90°) instead of a fixed ±45°. Fixtures without a range are unchanged.
- Swing drives carry their rated jet (height, flow and pressure), so they draw at real height and count in the water network.
- Frontend 1,329 tests passed; backend show-frame and motion-range tests passed.
- Not done: solenoid valves (plant equipment) are still not linked to the jets they feed, so switching a valve does not switch its jet in the preview.

**2026-10-16 (evening): AquaFlow Studio 1.2.42 installed — 3D exports that open in other software**

- FBX was ASCII (Blender, Unity and Unreal refuse ASCII FBX) and malformed. It is now **binary FBX 7.4** (Y-up, metres, materials).
- New formats: COLLADA (.dae), AutoCAD 3D DXF (3DFACE on AQF_ layers, Z-up, overlays the 2D CAD export), binary STL, binary PLY with colours, and "All formats (.zip)". Existing: glTF/GLB, OBJ+MTL, USD, LUXEXCHANGE.
- Scene fixes in every format: the pool basin sat ~14 m from the jets (footprint translated twice). It is now an open basin shell with the water surface at −0.05 m. Site surfaces (lawn, garden, island) and water jets at design height are added, with toggles in the panel.
- Validated on the Lebu design: Blender 5.2 imports FBX, GLB, glTF, OBJ, STL, PLY and USD (563 meshes, 48,424 triangles, identical extents; basin 16.35 × 9.95 m with the jets inside). The DXF passes the ezdxf audit with 0 errors and the DAE parses in pycollada (Y_UP, metres). Blender 5.2 has no COLLADA importer, and AutoCAD's console would not run scripts here, so check the DAE in SketchUp and the DXF in AutoCAD by hand once.
- Sample: `Downloads\Lebu_Fountain_3D_All_Formats.zip`. Frontend 1,316 tests passed.
- (1.2.41, same day: desktop-style workspace menus and unnumbered tabs; colours unchanged.)

**2026-10-16 (afternoon): AquaFlow Studio 1.2.40 installed — rotating baskets, true design heights**

- `rotating_jet` (rotating basket) is now a known, programmable nozzle type (it was "unknown type", so patterns could not drive it); the 3D preview accepts pump-speed channels on any water nozzle.
- 3D preview fix: the scene dropped every nozzle's design height, so all jets were drawn at generic heights. Nozzles now draw at their engineering jet height. GPU emitter limit raised 96 → 512 (large designs lost their last streams). Rotating baskets draw `outletCount` streams leaning half the spray angle, turning at `rotationRpm`.
- `Downloads\Lebu_Fountain_160s_Baskets_Rising.aquapkg`: baskets 2.0 m, 24° spray (crowns land within 1.7 m, inside the basin), editable "Baskets · rising one after another" (0–140 s, left → front → right, 8 s) and "Baskets · rise together (finale)" (140–160 s); basket 03 moved 1.0 m forward off the sculpture island; 134 edge jets raised 0.65 → 2.5 m (user's choice — verify nozzles/pumps with the supplier). Other patterns unchanged.
- Frontend 1,310 tests passed. Final in-app visual check of the full show was interrupted: the graphics driver became unstable after many automated launches (app "unable to start correctly"); restart the PC before reopening.

**2026-10-16: AquaFlow Studio 1.2.39 installed — every Lebu pattern editable**

- Pattern creator gains: "Straight up and down" (triangle) shape, jets moving in groups with every other group opposite, a start point in the cycle, and a light colour sequence.
- `Downloads\Lebu_Fountain_160s_All_Patterns_Editable.aquapkg`: the user's 160 s show with recorded P2, P3, P4 rebuilt as editable custom patterns (rebuilt at original settings they match the recording within 1–4.5 % average), then raised and sped up: P2 6 s per cycle (0–100 %), P3 40–100 % at 4.5 s, P4 20–100 % with a 12 s lap and red → green → blue lights. P1, P5–P9 unchanged. 6.6 MB (was 33.8 MB).
- Frontend 1,306 tests passed (run with --no-file-parallelism: parallel jsdom workers crash under Node 26 on this PC).

**2026-10-15: editable 3D show timeline and lean show files — AquaFlow Studio 1.2.38 installed**

- The 3D preview timeline now shows one block per pattern as it plays (move, resize, duplicate, delete, edit in a side inspector); the group/channel rows stay behind "Programming view".
- New wave-field patterns stored as parameters (rolling, travelling, see-saw, swell, converge & split, crossing, stadium, finale) with lights following in a solid colour or a moving rainbow.
- Keyed (keyframe) clips in the canonical show frame, its Python mirror and every hardware compiler: wave shows went from 72–127 MB to 5–9 MB. Autosave writes only on real changes, serialises once and prunes old snapshots (691 MB → 22 MB on this PC).
- Gates: frontend 1,295 passed; backend full suite passed; desktop 36 passed. Engine 1.2.37 staged (`resources/engine-1.2.37`), packaged health check 200.
- Lebu shows on the Desktop rebuilt as editable patterns: `Lebu_Fountain_80s_Four_Wave_Patterns.aquapkg`, `Lebu_Fountain_160s_Wave_Patterns_Plus_Famous.aquapkg` (Pattern 4 kept as the original recorded cues).
- Hardware still **not commissioned**. Smooth per-jet waves on site need proportional valves or VFD-driven jets.
- Later the same day (still 1.2.38): **Pattern creator** (✎ Create pattern) builds patterns from five pieces — movement shape (incl. hand-drawn), path across the jets, timing, height, lights — with live preview, "My patterns" (project + this computer), and pattern-type export/import (.aqtypes.json). Show patterns export/import (.aqpattern.json) on the 3D timeline. Designer array type **Along edge** places jets/lights evenly around any basin outline. Frontend 1,305 tests passed.
- Guide on the Desktop: `AquaFlow_Guide_Design_and_Create_Patterns.pdf` (41 pages, real screenshots), practice file `Lebu_Fountain_Pattern_Guide_Start.aquapkg`.

**2026-10-13: AF-NEXT release programme — AquaFlow Studio 1.2.33 installed**

- AF-NEXT-001 through AF-NEXT-015 are implemented and evidenced under `docs/evidence/`.
- Full release gates: backend **1,248 passed / 21 skipped**; frontend **1,104 passed**; packaged engine plus unpacked and installed desktop smoke passed.
- 1.2.33 adds the guided four-workspace flow, unified timeline/3D frame and colour pipeline, CAD/drafting round-trip, data provenance, hydraulics/preflight, recovery, GT 730 adaptive-quality cap and honest per-controller commissioning-evidence labels. Customer-specific pilot content is not bundled; the Start screen is generic.
- Offline desktop startup no longer requests Google Fonts. Startup resources are loopback-only; updates and intentional online services remain optional network features.
- Hardware stays **not commissioned**. I-CAN's exact recorded path is **bench verified**; no controller is labeled site commissioned.
- Installer: `aquaflow/desktop/dist/AquaFlowSetup-1.2.33.exe`; SHA-256 `152933742F2B131E09CD7910791124C561ACB2E4B7AE224E52A0C337B2909CAF`. 1.2.32 is retained for rollback.

**Earlier 2026-10-13 status: AutoCAD import + rendering programme (AF-CAD / AF-3D) — installed as 1.2.32**

- **Installed on this PC as 1.2.32** (silent NSIS upgrade). New engine `resources/engine-1.2.32` bundles ezdxf; packaged smoke test PASS (health, `/api/cad/import` recognises the round-trip test design, `/api/cad/export.dxf` 200). Not yet exercised by hand in the installed UI.

Plan: `AF-CAD-DESIGN-RENDER-PLAN.md` (research report + 45-task phased plan). API
contract: `docs/CAD-IMPORT-CONTRACT.md`.

- **AutoCAD import (backend, ezdxf 1.4, MIT).** `POST /api/cad/import` reads ASCII/binary
  DXF up to 100 MB: units ($INSUNITS, unitless → suggested unit + warning), nested /
  mirrored / dynamic blocks (effective names), ATTRIBs, AQUAFLOW XDATA, curves flattened,
  hatches, text, closed outlines with islands, ACAD_TABLE + text-grid schedules, XREF list
  (`services/cad_import.py`). Recognition with confidence + reasons, multilingual keywords,
  geometry signatures, tag↔schedule join with field provenance, saved mapping templates
  (`services/cad_recognition.py`, AF-CAD-010/012/016). Re-import diff (AF-CAD-017).
  Pipe topology → pump/valve/nozzle groups → hydraulic solver input
  (`services/cad_topology.py`, AF-CAD-015). AutoLISP `AQFEXPORT` plugin for the
  zero-licence DWG path (`aquaflow/tools/autocad/`, AF-CAD-019 — **not yet run inside
  AutoCAD**).
- **One DXF writer** (`services/cad_export.py`, AC1027, blocks `AQF_<TYPE>_<MODEL>` with
  ID/MODEL/HEIGHT/CHANNEL attributes, XDATA). The engineering package, `/api/cad/layout`
  and the designer export now produce the same DXF; legacy R12 is opt-in
  (AF-CAD-003/020). **Behaviour change:** `/api/cad/layout` returns AC1027 by default.
- **Import UI.** `CADImportDialog.jsx` uses the backend (offline fallback to the old
  client parser): review by confidence, apply-to-all-instances, basin/island choice,
  wall height / floor level, land from hatches, diff before apply, optional hydraulic
  network confirmation. Fixture IDs and hardware addresses are preserved; addresses are
  never invented. Whole drawing kept as a locked per-layer underlay in 2D and 3D
  (AF-CAD-011). One CAD → plan → 3D frame in `geometryContract.js` (AF-CAD-001). SNAP-off
  drag keeps full precision (AF-CAD-002). ODA converter gated for commercial editions
  (AF-CAD-018). d92c329 is in installer 1.2.31.
- **Rendering.** Freeform/L-shaped basins and islands now use a polygon mask for
  particles, splash and ripples instead of a rectangle (AF-3D-017; circle/rect pools
  unchanged). Tone mapping ACES/AgX/Neutral (AF-3D-024). Up to 1024 fixture lights via a
  light texture with HG scattering (AF-3D-022). Half-res spray pass (AF-3D-008).
  Instanced light bodies — 300 lights: high 1994 → 503 draw calls, medium 854 → 258
  (AF-3D-019). `FountainScene_v6.js` 4387 → 3173 lines, split into scenePost / sceneLighting /
  sceneBasin / sceneShaders / sceneQuality, with a line-count guard test (AF-3D-021/018).
- **AF-3D-020 benchmark (software renderer, fps not meaningful):** 64 valves, 7 pumps,
  300 fixtures — low 703 draw calls / 251k tris, medium 844 / 956k, high 1562 / 3.31M.
  Real-GPU fps still to be measured.
- **Tests:** frontend 812 passed, 2 failed (`referenceFountainShow.test.js`: missing
  `outputs/Reference_Keyhole_Crown_Fountain.aqua`, pre-existing); `vite build` OK.
  Backend 1137 passed, 21 skipped, 1 failed (`test_loopback_output_timing_within_spec`,
  also fails on clean HEAD).
- **Open:** AF-CAD-013 multi-basin data model; Phase 2 CAD designer tools (AF-CAD-030…041);
  AF-3D-023 three.js/WebGPU spike; dense all-on lighting washes the pool near-white under
  ACES (needs real-GPU tuning); test against a real customer fountain DXF.

**2026-10-09 (later): Siemens device model + setup wizard — installed as 1.2.21**

- **New screens.** Devices → PLC opens on **Siemens Setup**, a 7-step wizard: Design →
  Hardware → Wiring → Export to TIA → Connect → Test → Run show. Siemens terms such as
  PUT/GET, DB, rack/slot and watchdog show a plain-language explanation.
  - **I/O Map** tab: device → PLC tag → address → module/channel → live value, a Test
    button per device, a printable wiring sheet, and TIA tag-table export/import.
  - The old long page is still available as **Advanced Site**.
  - The Engineering inspector shows each item's real Siemens tags. The free-text field is
    renamed "PLC note".
- **Device model** (`backend/engine/siemens_devices.py`): the site is built from the
  Engineering design, without replacing the layout.
  - A nozzle uses its linked valve, else the nearest placed valve, else gets its own valve.
  - Each valve is fed by its nearest pump unless the operator chooses another.
  - Unsupported items (fog, flame, etc.) are listed with a reason.
  - Tag convention: `P01_Speed`, `P01_Run`, `V03_Open`, `L02_Red`, `SAFE_EStopOK`.
  - `sync-design` keeps existing wiring and reports any change to the program signature.
- **Hardware catalog.** Classic S7-1200 G1 CPUs, signal boards and signal modules, with order
  numbers and the TIA default addresses.
  - Addresses are assigned automatically.
  - When something doesn't fit, AquaFlow names the part to add (e.g. 1212C → SB 1232 AQ1)
    and produces a parts list.
  - G2 / V1.x firmware is refused.
- **TIA tag tables.** Export as .xlsx for TIA import; the TIA package now also contains the
  tag table and `WIRING-SCHEDULE.csv`.
  - Import reads a TIA tag export and recognises roles from the naming convention or from
    names/comments (pump speed/run/fault, valve, light, safety).
  - Each guess shows a confidence and a reason. Nothing is applied until the operator
    confirms it.
- **Show translation.** Compile now accepts Show Programmer clips on nozzles:
  - nozzle clips become valve windows, with minimum on/off times enforced;
  - a pump without its own clips follows its outlets at its show speed;
  - a plain-language report says what changed.
- **Acceptance runner.** One button runs: verify → pulse each valve (with its pump) and each
  light → 1.6 s communication silence (PLC must trip with watchdog fault 2, then recover
  on a fresh OFF) → all OFF.
  - Results are stored per site in `siemens_acceptance.json`.
  - A PLCSIM pass proves the program, mapping and communication, not the wiring.
- **Quick fixes:**
  - S7 tag-profile polling no longer crashes (`PLCTag` had no `access` / `profile_id`
    fields).
  - Generic tag writes are refused for read-only tags or without the safety permit.
    Writing 0 is always allowed.
  - Monitor shows no fake demo values.
  - Tag Browser asks for confirmation before a write.
  - Garbled characters in SiemensSitePanel fixed.
- **Engine switch.** The installer now ships `resources/engine-1.2.21`, replacing the pinned
  pre-1.2.16 engine, which stays in `resources/` for rollback. Checked first:
  - every saved site keeps its signature (`0x6A3198F3` and `0x4794E8BA` unchanged);
  - the packaged Siemens smoke test passes;
  - the packaged engine passes the acceptance run over real S7comm.
- **Validation:**
  - Backend: Siemens/PLC suite **175 passed**, including 13 new device-model tests and an
    acceptance test against a Python twin of the generated PLC function block.
  - Frontend: **644 passed (63 files)**; production build green.
  - Browser e2e through the wizard against a stand-in PLCSIM passed with zero page errors.
  - Not yet tested: real PLCSIM / TIA, and a real S7-1200.
- **Also fixed in 1.2.20:** a Show Programming black screen caused by `e.currentTarget`
  being read inside a setState updater. A `PanelErrorBoundary` now wraps the workspace.
- **1.2.22 follow-up (operator report: "PLCSIM doesn't connect; preview asks to compile").**
  - **Diagnosis:** NetToPLCsim (listening on 192.168.43.41:102) answers the network handshake
    (COTP connect confirm) but closes as soon as the S7 setup is forwarded. AquaFlow's own
    client and an independent snap7 client fail the same way, so the NetToPLCsim → PLCSIM link
    is down; AquaFlow's S7 client code has not changed since the working version. The training
    site had also been saved with DB102; its proven signature 0x4794E8BA requires DB100.
  - **Compiled shows.** Saving any setting still clears the compiled show (deliberate safety
    rule), but the clips are kept as `previous_show_clips` and there is a one-click
    "Recompile previous show".
  - **Connect step:** offers "Use this PC's address" from the network adapters, warns when the
    saved IP is not on this PC and when the DB is not 100, and explains raw S7 errors in plain
    language (`explainS7Error`).
  - **Validation:** 647 frontend tests; Siemens backend suites green; packaged 1.2.22 smoke
    PASS; acceptance PASS over S7 at 192.168.43.41.
- **1.2.23 (operator: "playback says AquaFlow-only, DB100 will not change").**
  - **Cause:** the start happened while the site was still in internal-preview mode, where
    Verify always passes. Meanwhile the real PLCSIM Verify was failing on the NetToPLCsim
    hang-up. After NetToPLCsim was restarted, a read-only check shows DB100 = `AF03 0002`.
  - **PLCSIM is now the default test PLC.** The Connect step preselects it with this PC's
    address. Internal preview is renamed "AquaFlow animation only (no PLC; TIA does not
    change)", and the Run step offers a "Switch to the PLCSIM test PLC" button.
  - **Live PLC monitor:** `GET /{sid}/plc-live` → `SiemensRuntime.peek()`. A read-only DB read
    when idle; while a show runs it returns the play loop's last frame. The UI watch table shows
    heartbeat, Ready/Running, watchdog, permits, command/ack and per-device command vs PLC
    feedback.
  - **Validation:** browser e2e against the stand-in PLCSIM showed "PLCSIM playback started" and
    the monitor reading "Main pump RUNNING 30% / Centre valve OPEN". Frontend 648 passed;
    Siemens backend suites green; packaged smoke PASS.
- **1.2.24: Show Programming → PLC in one click.** The operator confirmed AquaFlow now drives
  real PLCSIM (TIA shows DB100 changing).
  - **Play on PLC:** the Show Studio Compile tab has a "Play on Siemens PLC" section
    (`studio/StudioPlcPanel.jsx`). It uses the project's site and a confirmation tick, and
    "▶ Play this show on PLCSIM" runs compile (with translation) → verify → master safety
    arm → site arm → start, stopping at the first failure with a plain explanation. It also
    has "■ Stop PLC".
  - **Follow mode:** while the PLC plays, the playhead, 2D plan and 3D preview follow the PLC's
    show time. The transport bar shows "PLC ▶ n.ns". The live DB monitor sits in the same tab.
  - **Clearer compile error:** compiling a timeline from a different design now says so
    plainly instead of "Provide between 1 and 20000 clips".
  - **Validation:**
    - browser e2e: 3 timeline clips → "Compiled 4 PLC commands; 2 nozzle clips became valve
      commands; Main pump runs at 30%". The monitor showed Centre valve OPEN and Ring valve
      CLOSED at 2 s (its jet starts at 3 s), and Stop acknowledged OFF;
    - frontend 651 passed; Siemens backend suites green; packaged smoke PASS; installed 1.2.24.
- **Training show:** wrote `Desktop/AquaFlow-PLCSIM-Training-Fountain-60s-Show.aqua`, 96 clips
  in 7 sections at 120 BPM.
  - It respects pump ≤ 40 % and valve 500 ms on/off, and a jet is always open while the pump
    runs.
  - Compiled against the real site; played on the stand-in PLCSIM; the operator confirmed it on
    real PLCSIM.
- **1.2.25: easier timeline editing** (frontend only; engine unchanged).
  - **Rows:** fixture clips show one row per device channel by default ("Main Pump · Speed",
    "Center Jet A Valve · Open", …) in Engineering order.
  - **Live limit check:** `studio/plcLimits.js` checks every resolved clip against the selected
    site, mirroring backend translate + compile:
    - errors: overlapping light clips, more than 30 min;
    - warnings: valve shorter than min-on, gap shorter than min-off, pump above its ceiling,
      pump commanded while all its jets are closed;
    - info: clips the PLC skips.
  - **Display:** clips get amber/red edges with tooltips, the inspector shows the explanation,
    and the arrangement strip has a "⚠ N PLC warnings / ✓ PLC limits OK" button whose list jumps
    to the clip.
  - **Bug fixed while testing:** older sites have no `nozzle_ids`, so nozzle clips (e.g. a
    pattern on the Training Fountain's "center jets" group) were silently skipped by Play on
    PLC. Engineering `linkedValveId` now maps them onto their valve (`clipsForPlc`).
  - **Validation:** 657 frontend tests and production build green. Browser e2e with the 60 s show
    gave "✓ PLC limits OK"; shortening Jet A to 0.2 s gave "⚠ 3 PLC warnings" (min-on, plus the
    pump running dry for 3.5 s and 4 s).
- **1.2.26: groups by tick box** (frontend only). Show Explorer items have tick boxes (no
  Ctrl/Shift needed), and group rows have a tick-all box. A "N ticked · Clear" bar and the
  footer "Create group from N ticked" make the group, which gets its own timeline row at once.
  Group rows have a ＋ button (pattern at the playhead), double-click adds a pattern at that
  time, and an empty group row shows a hint. Browser e2e on the 60 s Training show: tick 2
  nozzles → "Both jets" → ＋ → Traveling wave → PLC limits OK → Play on PLCSIM compiled 91
  commands. 657 frontend tests, build green.
- **1.2.27: audit fixes (plan items 1, 2, 3, 4 and 6)**, installed.
  - **Safety:** Calibration "START SIM" used to POST all-OK safety inputs every second, and
    "CLEAR ALL FAULTS" forced every input including `estop_chain_closed` to true.
    - The simulation is now display-only, which a test checks.
    - Clearing restores only the inputs the panel itself injected, after a confirmation.
    - The panel lists the open design's nozzles.
    - Browser check: 0 POSTs during simulation.
  - **Edit commands:** the Engineering Designer and global Timeline acted on Edit → Delete while
    hidden; they are now gated to their own active panel.
  - **G2 protection:** `siemens_hardware.classify_s7_1200`. G1 is `-x40`, G2 is `-x50` (its
    FW V4.1 looks like G1), F is `-1xF40`. Identify CPU reports the generation. The hardware
    picker and glossary give a "no G2 substitution" warning and the G1 end-of-sale dates
    (announced 1 Nov 2026, orderable until 1 Oct 2027).
  - **Fixed gate bug:** the G1 CPU 1214C (`214-1AG40`) was rejected.
  - **Equipment library (596 items):**
    - all flagged `generic` with a "verify with supplier datasheet" note;
    - physics consistent: jet height ≤ 0.9·head with η per type, orifice flow, pumps 50–65 %
      wire-to-water;
    - duplicate labels fixed; `plcChannel` defaults removed;
    - realistic DMX footprints; currents include motor efficiency;
    - totals, BOM and DMX patch now count generated pumps and lights;
    - unknown types no longer silently copy Straight Jet DN15;
    - Show Programming resolves library categories (RGB lights get R/G/B; the dosing pump is
      not a pump);
    - the hydraulic solve uses connection DN, not the orifice, as pipe size and only takes
      water nozzles;
    - validator: 28/28.
  - **Menus:** Cut/Copy/Paste/Select All via edit-command with a "not available in X" notice.
    New Preferences modal (grid, snap, timeline zoom, analytics) and About modal (versions,
    backend, license). Import/Export Show use real .aqua files. AI menu gains "AI Assistant
    (learned patterns)". The AI/Music Show Builder opens the AI tab. The dead Dry-Run Preview
    toggle is replaced with a hint.
  - **Validation:** frontend 713 tests in 70 files; Siemens backend suites green; full UI crawl
    (61 menu entries, 416 tabs) with no crashes, exceptions or failed API calls; targeted
    browser checks all pass; engine 1.2.27 smoke PASS.
  - **Open:**
    - item 5, real supplier catalogs, needs the brand list;
    - item 7, S7-1500/ET 200SP on S7comm;
    - item 8, OPC UA transport for G2/S7-1500;
    - LOGO! via Modbus (optional).
- **2026-10-10: 1.2.28 S7-1500 / ET 200SP and 1.2.29 stable license fingerprint**, both
  installed.
- **S7-1500 / ET 200SP (plan item 7)** run on the unchanged DB100 v2 contract (PUT/GET,
  non-optimized DB, rack 0 / slot 1, OB200 cyclic, all valid on S7-1500).
  - **Catalog:** the order numbers below were checked against Siemens Mall and distributor
    listings on 2026-10-10.
    - CPUs: 1511-1 PN `6ES7 511-1AL03-0AB0`, 1513-1 PN `513-1AM03`, 1511C-1 PN `511-1CL03`
      (16 DI / 16 DQ / 5 AI / 2 AQ), 1512C-1 PN `512-1CM03`, ET 200SP 1510SP-1 PN `510-1DK03`.
    - S7-1500 modules: DI16 `521-1BH10`, DQ16 `522-1BH10`, AI8 `531-7KF00`, AQ4 `532-5HD00`.
    - ET 200SP modules: DI8/16 `131-6BF01/6BH01`, DQ8/16 `132-6BF01/6BH01`, AQ2 HS `135-6HB00`.
    - Not added, numbers unverified: 1512SP and 1515-2.
  - **Addressing:** TIA sequential addressing from 0 in slot order. Compact CPUs keep their
    built-in analog at 0 and digital at bytes 10 (in) / 4 (out).
  - **Rules:** firmware V2.8–V4.x; the family must match between CPU and modules; no signal
    boards.
  - **Recognition:** `classify_s7_1200` recognises S7-1500, ET 200SP CPU, F/TF and R/H;
    `supported_s7_identifier` is used by readiness.
  - **Picker:** CPUs grouped by family, family-specific modules and firmware, an "Add all
    suggested parts" button, and an automatic preview refresh.
  - **Validation:** tests include a full acceptance run against the FB twin with a 1511C
    configuration. **Not yet proven on PLCSIM Advanced or a real S7-1500.**
- **License fingerprint bug (found while testing):** the installed app reported `INVALID_HW` on
  the licensed PC.
  - **Cause:** v1 fingerprint = sha256(uuid.getnode() MAC | CPU | board | host), and getnode
    picks whichever adapter comes first. A USB adapter present on 10/09 gave 142ca354; the
    Wi-Fi adapter gives c3c9454f.
  - **Fix:** new `license/fingerprint.py`, with a PowerShell CIM fallback for wmic.
    - **v2** stable ID = sha256("aquaflow-fp-v2|CPU|board|host"), no MAC. This is what
      `/api/license/fingerprint`, `get_fingerprint.py` and the License Manager now issue.
    - **`validate_for_this_machine`** also accepts legacy v1 licenses for any present adapter
      MAC. Explicit remote validation with a fingerprint still uses only that fingerprint.
    - **License Manager** (rebuilt) treats every fingerprint of this PC as "this PC".
  - **Tests:** `test_license_fingerprint_stability.py`; existing license/installer suites green.
  - **Real-machine check:** packaged engine v2 id `e5631edf…`; current license VALID.
  - **Doc:** LICENSE-ADMIN.md has a note on the change.
- Guide: `aquaflow/docs/SIEMENS-SETUP-WIZARD.md`. The License Manager desktop tool was built
  outside this repo on purpose.

**2026-10-09: Show Programming full-screen workspace — implemented in frontend**

- Added the dedicated Show Studio shell with Engineering inventory, searchable and
  virtualized groups/items, 2D plan, matrix, embedded 3D water preview, and timeline.
  The standard Device/Inspector panels no longer constrain this workspace.
- Added persistent ordered/nested groups, Engineering-linked membership, frozen
  selections, reusable presets, recipe pattern editing, mute/solo/lock inheritance,
  background resolution to existing runtime clips, and missing-item/group diagnostics.
- Added custom level envelopes, tempo-map beat snapping, timeline marquee/multiple
  selection, batch movement, copy/paste, duplicate and delete as undoable transactions.
- Preview works without music. Music can be relinked with an arrangement waveform.
  Existing array/music tools, full video-render handoff, and Siemens controls remain
  accessible. AI proposals are scoped to a group and applied as one undo transaction.
- Existing clip-only programs migrate without changing clip values. Save/Open retains
  groups, recipes, presets, markers, layout, and resolved clips in the `.aqua` document.
- Validation: full frontend suite **629 passed (61 files)**, including 17 new
  recipe/group/curve/tempo/batch-edit tests. Production Vite build passed.
  Final browser acceptance passed with zero page errors (selection, playback, save,
  reopen, undo/redo, scoped AI approval, curves, batch timeline edits, and embedded 3D).
  Browser checks use 320 synthetic fixtures and a mock AI response; no PLC was run.
- Guide: `aquaflow/docs/SHOW-STUDIO-GUIDE.md`. Remaining advanced roadmap features are
  identified there. This update is built locally, not yet packaged or installed.

**2026-10-09: Engineering Designer ↔ editable 3D viewport synchronization — implemented**

- The existing 3D scene graph now follows live Engineering changes without recreating
  the viewport. Switching workspaces or editing the pool, fixtures, or venue content
  preserves the camera, valid selections, hierarchy/inspector subscriptions, and gizmos.
- Added the inverse world-to-engineering coordinate contract. Moving a fixture in the
  centered 3D pool now saves the correct plan coordinate instead of accumulating the
  pool-center offset on repeated saves.
- Persisted group IDs remain stable, explicit ungrouping remains ungrouped, and textured
  site-model hierarchy, visibility, and lock state round-trip in the unified project.
- Engineering refreshes are applied as one atomic scene-graph transaction, preventing
  intermediate partial graphs from being published back to Engineering. Renderer cache
  invalidation now includes fixture height, visibility, tilt, rotation, color, intensity,
  radius, zone, and grouping.
- Validation: frontend **603 passed (59 files)**; focused sync suite **80 passed**;
  production Vite build green. Existing Three.js/mediabunny chunk-size warnings remain
  advisory. This increment is built in the workspace and is not yet packaged/installed.

**2026-10-08: Unified AquaFlow project core + Water Realism V2 — implemented**

- Desktop update packaged and installed as **1.2.18**. Fixed a packaged-Electron
  startup crash where debug logging to a closed parent console raised `EPIPE` in the
  main process. Normal Desktop-shortcut launch stays running and `/api/health` reports
  API/runtime healthy. The installer deliberately pins the known-working pre-1.2.16
  Siemens/PLCSIM engine (SHA-256 `F234DC567927EE47E63BA13DDC7060E752AEB9FDBE0CA836E02B4E5B15B1F682`).
- Migrated the 20-second Siemens training fountain into one AquaFlow 1.1 `.aqua`
  project: 6 fixtures, 14 clips, 7 generated tracks, 4 cues, DB100, site revision 2
  and signature `0x4794E8BA`. A verified byte-identical copy is on the Desktop.
- Added one versioned `.aqua` project document for engineering geometry, show data,
  programmer/timeline state, 3D render settings and Siemens-site selection. Opening,
  saving and autosaving now restore those workspaces as one project instead of relying
  on panel-local browser state. Legacy `.aqua` files remain importable.
- The Programmer workspace now restores clips, cues, beat markers, timeline position,
  zoom and selection. Audio binary data is intentionally excluded; a safe file
  reference is retained in the project document.
- Added a coupled, damped height-field simulation to the 3D water surface. Real jet
  impacts feed the wave solver; basin masks, boundary reflection, damping and impact
  response are available in the Render sidebar and persist with the project.
- Water height and finite-difference normals are sampled in the existing shader so
  disturbances affect surface shape, foam, reflections and refraction rather than
  appearing as an isolated overlay.
- Validation: frontend **597 passed (59 files)**; production Vite build green. Existing
  chunk-size warnings for Three.js and mediabunny remain advisory.

**2026-09-24 (later): PLC integration libraries bundled — snap7, asyncua, pycomm3 (1.2.5)**

- The PLC panel's "Required Libraries" block used to tell the operator to
  `pip install python-snap7 / asyncua / pycomm3`. All three now ship inside the
  PyInstaller engine (`requirements.txt`, `aquaflow-engine.spec` hidden imports +
  asyncua's address-space pickle). python-snap7 3.x is pure Python — no snap7.dll.
- `plc/plc_engine.py`:
  - **Siemens** `SiemensS7Driver`: snap7 is the preferred transport again and now
    honours `config.port` (NetToPLCsim), reads `DBB`, and writes by tag type/area
    (REAL→`set_real`, DWORD, BOOL as read-modify-write of the byte). Fixed a
    pre-existing bug where every snap7 bit read (`DB1.DBX8.3`) raised IndexError.
  - **OPC UA** `OPCUADriver` → **REAL**: typed reads (bool stays bool, numerics
    scaled), writes typed from the node's own DataType (Boolean/IntN/Float/Double/
    String) instead of always Double; the IP field may hold a full `opc.tcp://…/path`.
  - **Allen-Bradley** `AllenBradleyDriver` → **REAL** (new): pycomm3 LogixDriver,
    address = Logix tag name, path `ip[:port][/slot]`, one tag per request behind a
    lock in the executor, controller tag list when served else the operator's
    declared type injected as pycomm3's definition (BOOL/INT/DINT/REAL).
  - `PLC_SUPPORT`: opc_ua and allen_bradley REAL; `_create_driver` routes them.
- Discovery: an identified Logix (ListIdentity) is now configurable ("Configure PLC →",
  prefill allen_bradley/44818/slot 0); catalog entries gained default_config/configure_in.
  `/api/plc/types`, the frontend type list and the bundled-libraries block updated.
- Evidence (honest): snap7 path vs `FakeS7Server` (INT/REAL/BOOL round trip); OPC UA vs
  an in-process asyncua Server (Double/Boolean/Int32/Float typed writes); Allen-Bradley
  vs the **cpppo** Logix simulator (connect, identity, typed reads) — the simulator
  rejects pycomm3's connected Write Tag, so **AB writes are unit-tested with a stub only**.
  No physical Logix, OPC UA server or S7-1200 has been driven. `docs/PLC_LIBRARIES.md`.
- Validation: frontend **532 passed (43 files)**; backend **905 passed, 50 skipped, 0 failed**; web build
  green (zero circular chunks); engine rebuilt (py -3.12) with the three libraries;
  installer **AquaFlowSetup-1.2.5.exe**; release folder
  `release/AquaFlow-1.2.5-PLC-Libraries/`. Installed on this PC via silent NSIS upgrade: version 1.2.5.0, engine boots, `/api/plc/types` lists siemens_s7, modbus_tcp, opc_ua, allen_bradley as usable. Packaged-engine smoke: snap7 → FakeS7Server (read 4321, write 777 read back), asyncua → OPC UA server (read 12.5, write 31.5 read back), pycomm3 → cpppo Logix sim (connect + reads; write refused by the simulator as documented).

**2026-09-24: First PLCSIM contact — S7 identity read fixed, diagnostics surfaced (1.2.4)**

- The operator ran the generated TIA project in PLCSIM successfully. Device Discovery →
  Controllers → DETECT found the endpoint and confirmed S7comm, but showed no CPU identity.
  Root-caused in `engine/s7_identify.py` (verified against snap7's client):
  1. **Multi-part SZL replies were rejected.** A CPU whose list does not fit one PDU answers
     with "last data unit = 1" and a sequence number; the client must send the SZL-NEXT
     telegram (12-byte param, `0a 00 00 00` data) until the flag clears. A real S7-1200
     negotiates PDU 240 and ALWAYS splits its 0x001C component list. We read only the first
     part and refused it as "record length × count != bytes". Continuation is now
     implemented (bounded at 16 parts) and pinned by test.
  2. **Firmware version decoded from the wrong bytes.** Index 7 carries Ausbg1 = 'V'<<8|major,
     Ausbe = minor<<8|patch; the parser printed "V86.4.2" for V4.5.2. Fixed; `FakeS7Server`
     now encodes the wire format so the tests cannot mask it again.
  3. **The reason was invisible.** SZL failures were logged as a bare warning with no bytes.
     Every SZL reply frame is now kept (`szl_frames`), the warning carries the reason plus
     a hex excerpt, and discovery adds a plain-language note that identity is optional:
     Verify checks the AquaFlow DB contract directly. Siemens site → Identify CPU reports
     stage, PDU and reasons instead of only "identity unavailable".
- Discovery now lists a host that speaks ISO-on-TCP on 102 but refuses S7 setup as
  "not an S7 CPU (setup refused)" with the NetToPLCsim / PLCSIM Advanced hint (a TIA
  Portal PC's S7ONLINE service is the usual cause). Junk/silence on 102 stays unlisted.
- Docs: `SIEMENS-RUNTIME-COMMISSIONING.md` §6a — simulator reachability table (standard
  S7-PLCSIM is unreachable without NetToPLCsim; PLCSIM Advanced is S7-1500 only), what each
  discovery label means, and `Test-NetConnection <ip> -Port 102` as the first check.
- Validation: backend **897 passed, 50 skipped**; frontend **531 passed (43 files)**; web
  build green with zero circular-chunk warnings; PyInstaller engine rebuilt (py -3.12);
  installer **AquaFlowSetup-1.2.4.exe** built. End-to-end through the packaged engine
  against a fake PLC serving SZL in 60-byte parts: `identity_confirmed`, 0x0011 in 2 parts,
  0x001C in 4 parts, order number and `V4.5.2` decoded, zero warnings.
- Release folder: `release/AquaFlow-1.2.4-Siemens-PLCSIM-Identity/` (installer, SHA256SUMS,
  INSTALL-README, Siemens docs, PLCSIM test guide PDF).
- Still unverified: PLCSIM and physical S7-1200 rows stay UNVERIFIED until the operator
  re-runs DETECT with 1.2.4 and reports the warning text; identity may legitimately be
  absent on a simulator, in which case Verify is the path forward.

**2026-09-17 → 09-24 (catch-up, previously undocumented here):** AutoCAD DXF/DWG design
exchange (`AUTOCAD-DESIGN-EXCHANGE.md`, `desktop/cad-native.js`, `CADImportDialog`);
Siemens investigation (TIA Openness bridge — never compiled; independent-programming
feasibility audit — not viable without Siemens tooling; SIMATIC AX gate plan; TIA project
file dossier); pivot to **TIA Portal engineers once, AquaFlow operates the runtime**
(`SIEMENS-RUNTIME-AUDIT/ARCHITECTURE/COMMISSIONING.md`, contract v2 in
`engine/siemens_contract.py`, `siemens_runtime.py`, `SiemensSitePanel`); Electron
will-download handler fixing every export button; releases 1.2.3 and 1.2.3-fixed.

**2026-09-16: Unified AI/music block authoring in Show Programmer**

- Replaced the unconnected Show Programmer AI tab with an offline supported-style
  prompt/music builder using existing read-only choreography APIs. Generate a proposal,
  preview it in local 3D, then explicitly append prompt blocks or replace the timeline
  with a music dance. Applying participates in undo/redo; no automatic save or run.
- WAV analysis uses the configured local backend URL, real analysis jobs and measured
  beat objects. Metadata-only estimates are rejected for music choreography. Duration
  selects an excerpt from the start of the track at timeline 0. Valve changes, OFF
  gaps, phrase lead-ins and terminal OFF remain, with a minimum 100-ms physical state.
  Sustained ON runs coalesce within editable phrases. Beats use measured timestamps.
- Proposal/settings/music survive in-session 3D navigation. File changes invalidate
  analysis/proposal, engineering mapping/track changes require regeneration, and
  pending request cancellation cannot apply late results to the timeline. Music
  decoding now handles errors/stale selection and releases audio objects/contexts.
  The local timeline uses detected tempo and labels source music vs water-dance length.
- JSON/local saves retain clip blocks, beat markers and source provenance. WAV files
  require separate transfer/reselection. Generated phrases have explicit clips rather
  than array recipes; individual editing/duplication works, and movement regeneration
  uses the existing Arrays editor. Libraries and layering use the same block format.
- Validation: **506 frontend tests passed (41 files)**; production desktop web build
  passed. Native desktop checks cover prompt append/undo, measured PCM WAV analysis,
  music replacement, proposal and applied-show 3D round trips, beat retention and
  terminal OFF. Additional native checks reject a late response after cancellation,
  round-trip the one-minute music-6 example through JSON import/export, show its
  detected BPM and verify OFF at 59.95 seconds. Observed zero hardware requests,
  global playback frames or renderer exceptions; original saved show and reusable
  section library preserved and restored in the current session.
- Added `C:/Users/buroo/Downloads/4KILO-60-second-AI-music-6.json` using the site's
  existing measured music-6 analysis: seven blocks/788 clips, 194 beat markers and
  51 exact states over 60 seconds. Existing backend normalization accepts it; groups
  2, 17 and 25 remain empty and the final state is all OFF. No physical outputs ran.
- Installed web backup:
  `C:/Users/buroo/AppData/Local/Temp/aquaflow-web-before-ai-blocks-20260916-085652`.
  All 47 installed web files match the build; all six protected I-CAN control file
  hashes match the pre-change values. Gateway/runner remain idle and disarmed with
  zero streamed frames and an empty audit.
  Remaining work includes calibrated 3D/hydraulic response, additional physical
  commissioning and site rehearsal. This phase does not add unrestricted AI reasoning
  or independent pump/frequency choreography; protected Fountain Control is preserved.

**2026-09-16: Layered reusable show sections**

- Added Show Sections and block-selection checkboxes. Sequence selected blocks with
  a gap, align their starts for simultaneous zone patterns, or move the selection
  while preserving internal offsets. Each operation participates in undo/redo.
- Save selected combinations to a persistent named library, export/import individual
  sections or the library, and insert repeated sections with independent editable
  blocks. Relative timings, OFF intervals, recipes and individual clip edits remain.
  Insertion verifies outlet identities and matching tracks in the current engineering
  project. Missing outlets are rejected rather than remapped. Existing saved section
  names are not automatically overwritten; invalid imports preserve stored data.
- Fixed generated block clip identity collisions when a plan is reused rapidly.
  New blocks receive independent IDs, and copying large sections avoids counting
  temporary template clips against the destination show's 20,000-clip limit.
- Validation: **497 frontend tests passed (40 files)**; desktop production web build
  passed. Desktop checks cover checkbox selection, sequence/layer/move, persistent
  library save/remount, repeated insertion, undo/redo, 3D preview/Stop, draft settings,
  site handoff and section export/import. Network monitoring observed 45 requests in
  the main workflow and 30 in the examples/import workflow, with zero hardware
  requests, global playback frames or renderer exceptions. Gateway idle/disarmed,
  zero streamed frames and empty audit; original I-CAN control hashes unchanged.
- Added two section-library examples: **4KILO 60-second three-block section** and
  **4KILO 20-second valve duet**. Preserved the operator's existing local show.
  Download exports: `C:/Users/buroo/Downloads/4KILO-show-section-library.json` and
  `C:/Users/buroo/Downloads/4KILO-60-second-layered-valve-duet.json`. The latter has
  six blocks/1,920 clips and converts to 240 exact states over 60 seconds, accepted
  by the existing backend normalizer. Support defaults OFF; protected frequency/fire
  groups and final state remain OFF. No physical outputs activated.
- Installed web backup:
  `C:/Users/buroo/AppData/Local/Temp/aquaflow-web-before-show-sections-20260916-083131`.
  All 47 installed web files match the build. Final desktop checks verify keyboard
  undo/redo retains the block selection, both library examples survive reload, and
  the original saved show/library data stays unchanged during verification.
  Remaining phases: unified AI/music block authoring, calibrated 3D response and
  remaining physical commissioning/rehearsals. Section libraries are local exports;
  they do not bundle WAV files or automatically adapt to a different fountain.

**2026-09-16: Whole pattern-block editing in Show Programmer**

- Generated arrays now appear as named pattern blocks containing their outlet clips.
  Move, proportionally stretch, rename, change array cycles, duplicate, delete or
  regenerate the selected block's movement/outlet selection. Detailed clips remain
  available for individual changes; these changes disable cycle regeneration so
  it cannot silently replace them. Duplication preserves individual edits.
- Blocks, recipes and programmed trailing OFF intervals persist within the existing
  local/backend save and JSON import/export format. Existing exported arrays group
  by generation stamp without altering their timing. Partial target replacement
  preserves remaining clips and marks their block as individually edited.
- Added Fit show, adaptive ruler/measure labels and collapsible 3D/site controls
  to keep block timing controls accessible. In-session preview navigation preserves
  unsaved edits even when a different local show was previously saved.
- Validation: frontend **484 passed (39 files)**, desktop production web build
  passed. Installed-desktop checks cover native pointer move/resize, cycles,
  duplication, undo/redo, selected-block regeneration, detailed view, JSON round
  trip, exact 3D preview and site handoff. Zero hardware requests, global playback
  frames or renderer exceptions. The original I-CAN control file hashes match.
- Installed all 47 generated web files and verified matching hashes. Backup:
  `C:/Users/buroo/AppData/Local/Temp/aquaflow-web-before-pattern-blocks-20260916-080159`.
  Saved a new 60-second, three-block example locally because no operator local show
  existed: Traveling blocks (0-20s), Mirrored blocks (20-40s), Return blocks (40-60s).
  It contains 1,280 outlet clips and converts to 240 exact valve states, accepted
  by the existing backend normalizer. Support defaults OFF; groups 2 and 25 remain
  empty and the final state is all OFF. No physical outputs activated.
- Remaining boss-request phases include reusable layered show sections, a unified
  AI/music block workflow, calibrated 3D response and remaining site commissioning.

**2026-09-16: Visual Show Programmer arrays and Site I-CAN handoff**

- Added clickable engineering-plan outlet selection, keyboard selection, odd/even,
  half-array and invert tools, named persistent zones, array ordering and a stage
  scrubber with physical outlet names. The library now includes 16 movements,
  including mirrored blocks, traveling windows and fill/drain. Custom stages
  preserve OFF intervals and report invalid selectors. Reusable presets include
  selection and mode; generated arrays are limited to 20,000 clips per action.
- Site water tracks now distinguish mapped Valve ON/OFF from uncommissioned design
  intensity, and separate physical pump equipment. A compact toolbar with expandable
  additional tools and the program's own timeline keeps the array editor visible.
  Preview navigation preserves
  timeline, local WAV, builder settings and site conversion options in-session.
- Added all-outlet local design simulation and exact mapped-valve timeline
  conversion to the existing Site I-CAN editor. Unsupported or unresolved tracks,
  fades/analogue values, effects and incompatible timing block real-run conversion.
  Overlapping ON clips combine, gaps stay OFF, trailing programmed OFF stages remain,
  and every converted pattern ends OFF. Captured support is optional, defaults OFF
  and stays steady through valve gaps; no independent pump/frequency commands added.
- Validation: frontend **472 passed (38 files)**; desktop production web build
  passed. Existing backend normalization accepts the 60-second, 240-state,
  960-clip demo. Installed-desktop UI checks passed for keyboard/visual selection,
  saved zones/presets, settings and timeline preservation, both 3D preview modes,
  editor handoff and blocked unresolved foam conversion, with zero hardware requests,
  global playback WebSocket frames or renderer exceptions.
  Protected transport, mapping, routes and Fountain Control panel
  hashes still match their pre-task values. No physical outputs activated.
- Updated installed desktop web assets with a backup at
  `C:/Users/buroo/AppData/Local/Temp/aquaflow-web-before-array-tools-20260916-042244`.
  Step-by-step instructions and 60-second settings are in
  `SITE-ICAN-DESIGN-TEST-GUIDE.md`.

**2026-09-16: Site I-CAN pattern simulation**

- Added **PREVIEW THIS PATTERN IN 3D** to the site step editor. A separate local playback
  clock supports play, pause, replay, seek, repeat, stop and selected-WAV playback.
- Preview animates the 64 capture-mapped running valves by engineering fixture ID and
  explicit address metadata. Corrected positions and basin geometry remain unchanged.
  Unmapped outlets remain off; water heights and pump/frequency behavior are not calibrated.
- Saved/manual/AI/music/imported patterns use the same preview path. Drafts survive editor
  and preview navigation. Main toolbar and ruler seeking stay local while simulation is active.
- Renderer OFF states suppress decorative idle water. Engineering layout sync now recognizes
  a recreated renderer when quality changes.
- Proven I-CAN control transport, mapping, backend routes and Fountain Control panel were
  left unchanged during this task. No physical outputs were activated.
- Validation: frontend suite **457 passed (37 files)**; focused mapping, timing, isolation
  and renderer tests passed; desktop production web build passed. Installed-desktop UI
  check passed for play/pause/seek/replay/stop, main toolbar, draft preservation, and CPU
  render quality changes, with zero renderer exceptions, hardware requests, or global
  playback WebSocket frames. Control-file hashes match their pre-task values; gateway
  remains idle/disarmed with zero streamed frames and zero audit actions.


> **AUTHORITATIVE (2026-09-08, manual I-CAN patterns):** backend pytest
> **831 passed, 21 skipped**; frontend vitest **440 passed (34 files)**;
> `npm run build` green; desktop **1.2.1**. Single source of truth:
> `AQUAFLOW_STATUS_CANONICAL.md`. Test/task numbers in the dated entries below are
> point-in-time snapshots; the line above is current.

**Date:** 2026-09-08 (operator-authored manual patterns for the site fountain)
**Summary:** Fountain Control now includes a persistent, server-timed manual pattern
editor for the proven I-CAN output path. It records the photographed physical layout as
9 front outputs on one pump, two rear high sides on one pump, and 64 middle nozzles on
four pumps. Patterns can be built, saved, repeated, started, monitored and stopped.

- **Pattern controls:** an operator can create absolute-state steps, set each duration,
  select any channel 1-40 in captured groups 1, 2, 9, 17 and 25, copy/off/remove steps,
  repeat a pattern and save it as this site's hardware-profile pattern data.
- **Photo/capture presets:** the exact opening state from the hardware-proven capture is
  marked proven. Groups 1 and 9 each expose 32 channels and are offered as four
  provisional 16-nozzle middle banks. Group 2 channels 1-8 are provisional front
  candidates; group 25 channels 33-34 are provisional rear-high candidates.
- **Cabinet evidence:** the blue I-CAN NETCAN converter feeds the black Music Fountain
  Control System, which drives rows of JGX4080 solid-state relays and separate CHINT
  multi-pole power circuits. The labels still do not reveal the I-CAN address translation.
- **Unknown wiring stays explicit:** the ninth front address, all six pump addresses,
  pump start/stop order and group 17 functions remain unassigned. The editor labels all
  inferred physical presets provisional; photographs cannot reveal electrical addresses.
  Until commissioning, group 17 is restricted to all-off or its exact captured support
  state so it cannot be arbitrarily rapid-pulsed as a possible pump/contactor circuit.
- **Output safeguards:** every step is normalized to a complete state for all five site
  groups. Playback clears all five before step 1 and blackouts on completion, Stop,
  safety loss, disarm, disconnect, shutdown or error. Individual channel controls are
  rejected while automated playback runs. Hardware Run requires connection, safety
  permit, output arm and the separate phrase `RUN MANUAL PATTERN`.
- **Commissioning boundary:** no inferred manual pattern was actuated during development.
  The proven one-minute demo remains available. Physical one-channel-at-a-time
  commissioning is still required before treating the front/rear/middle presets as the
  final hardware map or adding pump sequencing.

**Date:** 2026-09-08 (I-CAN hardware-proven one-minute site demo)
**Summary:** Fountain Control can now start and stop a server-side one-minute replay of
the real fountain choreography. The embedded 2,503-event segment is byte-derived from
the site `changes.txt` capture and spans groups 1, 2, 9, 17 and 25. Its source and event
hashes are asserted by test.

- **Operator controls:** `START 1-MINUTE DEMO`, live countdown/progress and `STOP DEMO`
  are in Fountain Control. The demo needs a connected gateway, safety permit and the
  existing typed `ARM OUTPUT` gate; channel mapping/attachment is not required.
- **Backend authority:** playback timing stays in the backend if the panel is closed.
  Start/status/stop APIs expose progress, outcome, frames sent and the last event.
- **Stop contract:** normal completion, manual stop, safety-permit loss, disarm,
  disconnect, application shutdown and playback errors all issue per-group all-off.
- **Hardware evidence:** the source capture was shortened and replayed from this PC on
  2026-09-08; the physical fountain ran correctly. The one-minute embedded segment
  begins at capture time 17.45 s and contains the same proven choreography. Packaged
  AquaFlow 1.1.9 then completed all 2,503 events through the verified site gateway and
  the manual Stop path interrupted a second run after five seconds before blackout.

**Date:** 2026-09-07 (AF-DISC — evidence-based PLC/controller discovery, read-only)
**Summary:** Device Discovery → Controllers now identifies real hardware by protocol
exchange, on a selected adapter/subnet, as a cancellable job with progress — and never
claims more than the evidence supports. The Fountain Control I-CAN implementation
(`ican_reference_client.py`, `ican_connection.py`, `ican_routes.py`,
`FountainControlPanel.jsx`, the `ican-music-fountain` catalog profile) is **unchanged**.

- **I-CAN aggregation bug fixed.** `controller_identify.py` listed every probe candidate
  (it checked a `protocol_valid` field that never existed) — 253 timeouts became 253
  "probable" DRIVABLE gateways. Now only `accepted == true` candidates are controllers;
  timeouts/junk stay in diagnostics; duplicates collapse. Regression tests:
  253 timeouts + 1 valid reply → exactly one; all timeouts → zero.
- **I-CAN discovery socket coordination** (`engine/ican_discovery.py`, discovery-only):
  ONE shared UDP socket per run instead of 16 SO_REUSEADDR sockets on 2002 (which could
  steal the control client's datagrams); a busy 2002 is reported, never squatted; an
  active Fountain Control connection is detected via its read-only status and the scan
  does not bind or send at all. Probe bytes (`03 00 00 00 01 …`) and the 0x07 validation
  rule are untouched; opcode 0x08 is not referenced by any discovery module (tokenised
  source check in `test_ican_discovery_readonly.py`).
- **Adapters + subnet selection** (`engine/net_adapters.py`): real IPv4 adapters with
  real masks (ipconfig / ip / ifconfig parsing, no psutil), kind classification
  (physical/virtual/vpn/loopback/link-local), explicit adapter or CIDR (scans ONLY that
  range), ranges > /22 refused, bounded concurrency + time budget, cancel + progress via
  `/api/controllers/discover/start|jobs/{id}|cancel`.
- **Siemens**: `engine/s7_identify.py` strict COTP/S7 setup validation (every field), SZL
  0x0011/0x001C identity (order number, module, firmware) — a bare handshake never claims
  a CPU model; rack/slot profiles 0/1 then 0/2. `engine/profinet_dcp.py` sends one
  read-only DCP Identify-All on Windows through an operator-installed Npcap runtime,
  bound to the selected adapter. It finds devices with no IP or a foreign IP; without
  Npcap it fails closed with an installation hint. A Siemens DCP identity alone stays
  identify-only because it may be remote I/O; only a validated S7comm handshake promotes
  it to a configurable S7 PLC. Stages: tcp_open → cotp_connected → s7_confirmed →
  identity_confirmed.
- **Modbus**: FC43/14 fully validated (MEI echo, conformity, more-follows +
  continuation, object lengths, trailing bytes) via
  `ModbusTCPClient.read_device_identification_full`; configurable unit-id list (default 1);
  a well-formed exception = generic Modbus, vendor NOT identified.
- **EtherNet/IP**: `engine/enip_identify.py` strict ListIdentity (encap status, lengths,
  item count/type/bounds, name bounds); Allen-Bradley remains identify-only; an open 44818
  with junk behind it is not a PLC.
- **S7 profile conflict fixed**: versioned `plc/s7_profiles.py` `aquaflow-s7-1215c-v1`
  matching `docs/S7_DB_CONTRACT.md` (asserted by test against the doc table); the old
  Siemens default tags (pump speed at DB1.DBW0 = HEARTBEAT) are gone; a profile must be
  selected AND confirmed (`profile_id` + `confirm_profile`) — never assigned silently.
- **Read-only verification** (`engine/plc_verify.py`, `POST /api/plc/verify`,
  `/verify-modbus`): reads only declared input fields, classifies unreachable /
  wrong rack-slot / not-S7 / access denied / missing DB / optimized-or-short DB /
  timeout / malformed separately, and calls the PLC verified ONLY when HEARTBEAT changes
  across samples. Modbus reads only operator-listed points. Zero writes (asserted).
- **UI**: Controllers tab shows adapter/subnet, progress + cancel, evidence, stage,
  confidence, warnings; "Configure PLC →" pre-fills the PLC panel (IP/port/rack/slot/
  unit id/vendor/model) without connecting; I-CAN rows show the validated reply and link
  to Fountain Control (navigation only). Network Scan adds hosts as **unverified** with
  no health value. Non-2xx responses surface as text.
- Also fixed in passing: `S7Client.read_bit` checked reply length before the return code,
  so a real ACCESS_DENIED on a BOOL read as a frame error and marked the link down.

**Physical commissioning still required:** DCP on the plant Ethernet, S7 SZL on the real
1215C, the I-CAN gateway on 192.168.5.2 and Modbus units have only been exercised
against the fake servers (`fake_s7_server.py`, `ScriptedModbusServer`,
`FakeICANGateway`, constructed ENIP/DCP frames).

---

**Date:** 2026-09-07 (AF-3D R3 + HUD — refraction, ripples, and the striped water solved)
**Summary:** Phase R3 of the realism plan, plus the performance HUD, plus three real
bugs found along the way.

- **AF-3D-013 performance HUD.** The tiers are a frame-budget trade and the budget
  was invisible — including to the user I had asked for a frame rate. `getPerfStats()`
  reports FPS (averaged over a second), worst frame, particles by backend, draw calls,
  triangles and which features the tier enabled; a toggleable HUD sits top-right of
  the preview. Fixed the counter too: three.js clears `renderer.info` on every
  `render()` and a frame runs several passes, so it first reported only the last pass
  (one draw). `autoReset` off with one reset per frame gives honest totals
  (medium 343 draws / 814k tris, high 528, low 199).
- **AF-3D-009 refraction.** The basin is a known flat plane, so the refracted view ray
  is intersected with it analytically and the lining sampled directly — no second
  scene pass, and the wobble is the physically right shape rather than a scrolling
  normal-map trick. Beer-Lambert extinction along the true path length (red stripped
  ~8x faster than blue) is why depth now reads blue-green instead of merely darker.
- **AF-3D-010 caustics + impact ripples.** Caustics moved to where they physically
  belong — focused on the floor, sampled through the refracted ray — instead of being
  painted on the surface. Ripple rings are seeded from the SAME impact events the
  splash map records, rate-limited to ~9/s (a ring per droplet would boil the surface
  rather than read as rings) into an 8-slot buffer, with the slope differentiated
  analytically so the normal stays exact.

**Three bugs fixed, all pre-existing:**
1. **The striped water — root cause found.** Wall maps were cloned at repeat
   `16 x 0.4`. A rectangular pool's "wall" is a solid Box whose top face sits at
   y=0.445, ABOVE the water at y=0.02, and box-face UVs are 0..1 regardless of size —
   so that anisotropic tiling smeared into parallel bands across the pool interior.
   It survived every earlier attempt to blame the water, the basin floor, shadows or
   post-processing because it was none of them. Wall tiling is now per shape and
   near-isotropic (cylinder 18x1, box 5x5).
2. **Gerstner waves were one-dimensional.** A PlaneGeometry's local position lies in
   XY with z identically zero, so `position.xz` fed every wave `(x, 0)` and each
   reduced to `dir.x * x` — varying along X, constant along Z. Now driven by world XZ.
3. **The water normal was in the wrong space.** It was pushed through `normalMatrix`
   (object -> VIEW space) then dotted against world-space view and light vectors,
   quietly corrupting every fresnel, specular and refraction term. Now world-space.

Circular pools also gain a real water surface: they were drawn with `CircleGeometry`,
a fan with vertices only on its rim and no interior to displace, so waves and ripples
were invisible on them by construction. Both shapes now use a tessellated plane, cut
to a circle in the fragment stage.

Frontend **418 passed (33 files)**, build green, verified live on both pool shapes
with zero GL errors.

**Date:** 2026-09-07 (AF-3D R2 — GPU particle simulation, ~200k droplets)
**Summary:** Phase R2 of the realism plan. Particle state moved into floating-point
textures and is advanced by shaders, lifting the count from the CPU field's ~82k
ceiling to **131k water + 66k spray on `medium`** and 262k + 131k on `high`.

- `particlesGPU.js` (AF-3D-007) — ping-ponged RGBA32F state (posLife / velLife),
  a static per-particle meta texture (emitter index + seed), and a 6-row emitter
  parameter texture re-uploaded each frame (~5 KB). Two passes advance it, one
  writing velocity and one position; both recompute the FULL step from the same
  previous state through a shared `simulate()`, so they cannot disagree about a
  death, respawn or bounce. MRT would save the duplicated arithmetic but costs a
  GLSL3 path — a second fullscreen pass over a 363-square texture is far cheaper.
  No append: the pool is fixed, each particle belongs permanently to one emitter,
  and dead particles respawn gated by that emitter's `density`, so live density
  tracks show intensity while the allocation stays stable.
- `nozzleEmitters.js` (AF-3D-006) — the insight that made this tractable: the
  seventeen tuned nozzle behaviours are only FIVE emission primitives (CONE, RING,
  FAN, CASCADE, MIST) with different parameters. Per-type knowledge stays in plain,
  unit-tested JavaScript instead of being re-encoded — and almost certainly
  regressed — in GLSL. Solved hydraulic launch speed, wind and animated aiming all
  stay on the CPU. 18 new tests; one caught a real bug pre-merge (`fan_jet` passed
  `dy: 0`, and the shader reads `dir.y` as fan compression — the sweep would have
  collapsed to a vertical line).
- Droplet opacity and size dropped hard (alpha 0.9 -> 0.17, size 0.55 -> 0.30):
  optical depth is count x alpha x area, and at the old values an order of
  magnitude more droplets integrated to solid white and lost the jet's shape.
- **The splash/containment analysis is preserved.** It converts impacts into
  calibrated litres/minute of spill — commissioning output, not decoration. Rather
  than drop it, the CPU field keeps running as an INVISIBLE statistical sample at
  1/16 (`CPU_SAMPLE_FRACTION`), sampled inside `spawn()` so it stays unbiased across
  nozzles. Calibration divides solved flow by the spawn rate it actually measures,
  so thinning the sample changes the per-impact volume and leaves reported litres
  unchanged. Verified live: 39% outside, wetness field active.
- `low` tier is untouched and keeps the CPU path; the GPU path also self-disables
  without WebGL2 + `EXT_color_buffer_float`.

Verified in the running app: backend reports WebGL2 + float RTs, 131406/65536
particles live, 19 water + 23 spray emitters, zero GL errors. Frontend **418 passed
(33 files)**, build green. Remaining from R2: AF-3D-008 (half-res particle pass).

**Date:** 2026-09-07 (AF-3D-012 — stone/tile PBR surfaces, and the vertical pool rim)
**Summary:** Pulled `AF-3D-012` forward from Phase R4 after on-hardware review: with
R1's lighting in place the untextured ground was the loudest remaining CGI cue.
New `groundTextures.js` generates complete PBR sets (albedo + normal + roughness,
all derived from one seeded height field so they agree by construction) into
canvases at startup — no binary assets, deterministic, analytic fallback when
headless. Applied to deck and pool wall (dark granite pavers), coping (polished
stone — its 0.7 metalness had to drop to 0.22 or a real albedo read as smoked
mirror), basin floor (mosaic tiles, coarsened to 12/edge at repeat 2 because a
fine mosaic seen through the animated surface is sub-pixel and moirés), and the
venue stage. Clones share canvases, so the wall reuses the deck stone at wall
scale for three texture objects rather than a regeneration.

Also fixed a **pre-existing bug** the user's circular-pool screenshot exposed:
`_buildPool` built the circular coping as a `TorusGeometry` without rotating it.
Three.js generates a torus standing in the XY plane, so the pool rim was installed
VERTICALLY — a large translucent archway hooping over the water, its lower half
buried under the deck. Only circular pools build a torus coping (rectangular ones
use box copings), which is why it had never surfaced. Diagnosed by bisection with
a new dev-only `window.__aquaflowScene` handle: with particles, glows, cones and
core columns all hidden the arch survived, proving solid geometry.

Frontend **400 passed (32 files)**, build green. Verified on the user's GPU at
60 fps. Next: AF-3D-006/007 (GPU particle sim, 500k particles) per the plan.

**Date:** 2026-09-05 (AF-3D R1 — the Depence night look: soft particles, billboard droplets, sky, beam cones)
**Summary:** First phase of the 3D-preview realism programme (`AF-3D-REALISM-PLAN.md`,
new at repo root — the full Depence-benchmarked 5-phase plan). Phase R1 lands the
five "night look" upgrades in four new modules plus integration, keeping
`FountainScene_v6.js` as orchestrator:

- **AF-3D-001 soft particles** — `sceneDepth.js` renders an opaque-scene depth
  probe (half-res, override material, shadow-frozen — WaterReflectionProbe
  pattern); particle and cone fragments fade as they approach scene depth, killing
  the hard sprite cuts at the pool rim. Disabled during reflection/quad/VR passes
  where gl_FragCoord no longer maps to the probe.
- **AF-3D-002 billboard droplets** — `particlesBillboard.js` replaces gl_Points
  with instanced camera-facing quads, velocity-aligned and speed-stretched (width
  narrows to conserve volume); no driver point-size clamp. Simulation untouched.
  Plus a sub-frame spawn advance in `GPUParticleSystem.spawn` — a fast jet no
  longer renders as a chain of pearls one frame-step apart.
- **AF-3D-003 sprite textures** — `particleTextures.js` draws droplet/mist/foam/
  flame sprites into canvases at startup (deterministic, no assets to ship);
  headless/jsdom gets the analytic fallback automatically.
- **AF-3D-004 sky dome + starfield + matched IBL** — `skyDome.js`: per-environment
  gradient dome (night/dusk/day/arena) with a twinkling 1100-star field at night
  (`sceneModes.js`'s `starfield: true` finally consumed), and the *same dome*
  PMREM-filtered as the environment map, replacing the bright RoomEnvironment
  studio probe that fought the night mood (kept only as fallback).
- **AF-3D-005 volumetric beam cones** — `lightCones.js`: analytic light shafts for
  up to 16 RGB fixtures (optical-depth shading, axial falloff, scrolling haze,
  soft-depth fade), intensity scaled by live spray activity so light and water
  cues visibly interact; synthesized at the default underwater ring when no
  engineering lights are placed.

Quality gating: new `softDepth/softScale/cones/stars` flags in `QUALITY_CONFIG`;
`low` unchanged by design. Verified end-to-end in the running app (vite dev +
backend on :8010, headless Chrome via playwright-core): night/dusk screenshots,
zero shader/GL console errors. Frontend **400 passed (32 files)**, build green.
Next: AF-3D-006/007 (GPU particle sim, 500k particles) per the plan.

**Date:** 2026-09-04 (AF-CAT-001 — plug in the cable and AquaFlow tells you what's there)
**Summary:** The controller catalog + auto-detection. `engine/controller_catalog.py`
ships 18 entries covering the fountain-control ecosystem (researched 2026-09:
Siemens/AB PLC plants, the OASE/Safe-Rain DMX show layer, the Chinese
music-fountain controller class, ADAM/Moxa remote I/O, fountain VFDs) — each with
vendor/model, category, detection method, config prefill, and an **honest
drivability tier** that a test asserts equal to the runtime support matrices: the
catalog can never advertise a driver the runtime lacks. Detectable ≠ drivable, and
the UI shows the difference (DRIVABLE / GATED / IDENTIFY-ONLY badges).

The reverse-engineered I-CAN site profile is now a first-class catalog entry, not
commit-message folklore: gateway 192.168.5.2:200, mandatory local port 2002,
group 0, channels 1-32, 10 Hz refresh — with the capture-derived protocol facts
(fire-and-forget, BE-uint32 group, stream-don't-silence, the SO_REUSEADDR trap)
preserved in its notes and pinned by test.

`engine/controller_identify.py` does the auto-detection, **read-only by
construction** (the AF-ICAN-005 lesson kept): subnet sweep of the catalog ports,
then protocol-level identification — a full COTP+S7 handshake for Siemens; Modbus
FC43/14 device identification (new, read-only, in modbus_client) with vendor-string
mapping to specific entries, and a well-formed ILLEGAL_FUNCTION counting as
confirmed *generic* Modbus; EtherNet/IP ListIdentity naming AB gear it cannot
drive; the existing safe I-CAN probe folded in. Port-only matches report
"port match only", never confirmation. New `/api/controllers/{catalog,discover}`
routes and a Controllers tab in the Device Discovery panel (detect + browsable
catalog with config templates).

12 backend + 2 frontend tests. Backend **685 passed / 21 skipped / 0 failures
(706)**; frontend **396 passed (31 files)**. Next up when authorised: AF-S7OUT
(the S7 channel-mask output path to replace/parallel NETCAN).

---

**Date:** 2026-09-03 (AF-IO-009 — the write path, and the one command that is never refused)
**Summary:** The final AF-IO package. `engine/vfd_command.py` — `VFDCommander`, the
one writer to the PLC command area (`DB1.DBW12` speed reference 0..27648 +
`DB1.DBX14.0` enable, per the contract). The gate in one sentence: **a speed
command needs the safety kernel's permit AND pump_enable at call time; a STOP
needs nothing.** No kernel, no permit, half-declared config, kernel unreadable —
`stop()` still zeroes the reference and clears the enable bit, because refusing to
stop is exactly backwards. The lifespan also hooks the kernel's state changes:
FAULT or EMERGENCY_STOP drives an automatic VFD stop. Command points are ordinary
FieldPoints with reserved ids (`cmd_pump_speed`/`cmd_enable`, added to the DB
contract), so one JSON file describes the whole rack, and both transports write
correctly (S7 DB address / Modbus FC06+FC05 — pinned by test, including "a refused
command leaves ZERO frames on the wire"). Every command and refusal is audited;
`/api/field-io/vfd/{status,audit,speed,stop}` expose it. The 0-20 mA AO vs 0-10 V
ZONCEN reference caveat stays flagged in the contract for the electrician.

7 new tests. Backend **673 passed / 21 skipped / 0 failures (694)**; frontend
**394 passed**.

**AF-IO series complete — all nine packages (001-009) landed 2026-09-03.** AquaFlow
now has a real input side for the purchased S7-1215C rack: a validated Modbus
client, quality-tagged field points, a reader loop whose staleness needs no
observer, a safety kernel that withdraws the permit when a required sensor goes
blind, a corrected S7 driver with a published DB contract, an honest PLC matrix,
live Field I/O telemetry, and a safety-gated VFD write path — all proven against
the bench harness (fake S7 PLC + pymodbus cross-validation). **Not yet verified on
the physical rack**: the decisive step is the commissioning checklist at the end of
`docs/S7_DB_CONTRACT.md`, whose acceptance test is "pull a sensor plug → the
permit drops".

---

**Date:** 2026-09-03 (AF-IO-007 — day one on site is always "is this number real")
**Summary:** The input side becomes visible. A `field_io` websocket message rides
the existing telemetry loop's 2 s cadence (broadcast only when points are declared,
so a stock install sends nothing new), carrying `points_payload()` — every declared
point with `{value, quality, raw, age_s, required, binds_to}` — plus the manager
status. New `/api/field-io` routes: `GET status`/`points` for the panel, `POST
points` / `DELETE points/{id}` for the operator's inventory edits, persisting to
`data/field_points.json` and hot-reloading the poll loop; malformed definitions are
a 400 at the form.

The AF-ICAN-006 lesson carried over: both clients (`modbus_client`, `s7_client`) now
record the **last raw TX/RX frame as hex**, surfaced per source — "what did you
send" stays readable at the cabinet without a packet capture. `PLCPanel` gains a
**Field I/O** tab: per-point quality badge (only GOOD looks calm — STALE amber,
FAULT red, UNKNOWN purple; pinned by test), scaled value + unit, raw counts, age,
a `●req` marker on permit-gating points, the `binds_to` target, the per-source
frame hex, and the heartbeat verdict spelled out ("counter frozen — halted CPU?").
Null values render as "—", never as zero — the honesty rule reaches the pixels.

2 backend tests (payload + frame hex against the scripted server; route
upsert/reload/delete with a monkeypatched manager) and 3 frontend helper tests in
the FixtureLibraryBrowser pattern. Backend **666 passed / 21 skipped / 0 failures
(687)**; frontend **394 passed (30 files)**. Next: AF-IO-009 (VFD write-back), the
final package.

---

**Date:** 2026-09-03 (AF-IO-006 — the PLC subsystem stops advertising what it doesn't have)
**Summary:** AF-HUB-014 gave the protocol bus a four-tier honesty matrix; the PLC
subsystem never got the same treatment. `/api/plc/types` advertised Allen Bradley,
OPC UA, Mitsubishi, Delta, Omron and Beckhoff — and `_create_driver`'s fallback
handed a **Modbus TCP driver to anything it didn't recognise**, so "Beckhoff
TwinCAT" quietly opened Modbus to port 4840 and reported whatever came back.

Now `PLC_SUPPORT` classifies every `PLCType` member (nothing falls through to a
default — pinned by test): `siemens_s7` and `modbus_tcp` **REAL** (AF-IO-005/001
drivers), `opc_ua` **GATED** (driver code exists but asyncua is undeclared and it
is untested), `delta`/`mitsubishi`/`omron` **GATED** with the refusal message
pointing at the honest route — "if this unit speaks Modbus TCP, add it explicitly
as modbus_tcp" — and `allen_bradley`/`beckhoff` **UNSUPPORTED**. `_create_driver`
raises instead of substituting; `add_plc` refuses BEFORE storing anything (no
connection entry, no driver, no socket) and the route turns that into a 400.
`/api/plc/types` offers only the usable two and carries the full matrix;
`PLCPanel`'s type picker is trimmed to match.

6 new tests. Backend **664 passed / 21 skipped / 0 failures (685)**; frontend
**391 passed** (PLCPanel touched, suite re-run). Next: AF-IO-007 (field-I/O
telemetry + panel).

---

**Date:** 2026-09-03 (AF-IO-005 — an S7 client that addresses what it names)
**Summary:** The old raw S7comm path encoded the DB address as
`(offset>>5, (offset&0x1f)<<3)` — S7 addresses in BITS (`byte_offset*8 + bit`), so
the two encodings coincide ONLY at offset 0. Every read past `DB1.DBW0` silently
returned the wrong location, and offset 0 is exactly what everyone smoke-tests
with. The regression test reads DBW34, where the old math lands 18 bytes away.

New `engine/s7_client.py`, built to the modbus_client standard: exact TPKT-framed
reads, pdu_ref echo + header error-class + per-item return-code validation,
`S7ItemError` (device up, item refused — connection STAYS up) vs `S7FrameError`
(marks down), one request in flight, `ensure_connected()` backoff. Typed
DBX/DBB/DBW/DBD reads AND writes incl. INT/DINT/REAL, and the
`DB<n>.DB[XBWD]<offset>[.<bit>]` dialect used by field points — parser refuses
malformed addresses instead of stripping digits and hoping. All proven against
AF-IO-008's fake PLC, including the halted-CPU heartbeat via a FieldIOManager
poll of an `s7:` source (now a real transport, not UNKNOWN).

`SiemensS7Driver`: the raw fallback delegates to the client — and can finally
WRITE without snap7 (the old raw path returned False for every write, so BOOL
tags like `DB1.DBX2.0` were silently unwritable); the snap7 path's DBD read now
returns a REAL as a float instead of its raw dword bit pattern. snap7 stays the
preferred transport (optional in requirements, with the snap7.dll bundling note).

Deliverable for the site: **`docs/S7_DB_CONTRACT.md`** — the non-optimized DB1
layout (heartbeat counter word, E-stop/VFD/thermal bits, raw AI words, the
AF-IO-009 command area), the three settings that break everything (non-optimized
block, PUT/GET permit, counter-not-constant heartbeat), the 0-10 V vs 4-20 mA
honesty note, matching field-point JSON, and the TIA commissioning checklist whose
acceptance step is "pull a sensor plug → the permit drops".

11 new tests. Backend **658 passed / 21 skipped / 0 failures (679)**; frontend
untouched. Next: AF-IO-006 (honest PLC support matrix).

---

**Date:** 2026-09-03 (AF-IO-004 — the safety kernel gets eyes, and the bypass loses its cloak)
**Summary:** The package the whole series exists for. Until today every safety input
(`water_level_ok`, `pressure_ok`, `estop_chain_closed`, ...) defaulted `True` and
nothing ever wrote them — the interlocks guarded a board nobody was reading.
`_ingest_field_io()` now runs at the top of the kernel's 50 Hz tick, pulling from
FieldIOManager's sync accessors (dict lookups — the tick still never awaits):

- A **GOOD boolean reading drives the real interlock**: a bound E-stop DI reading
  `False` takes the kernel through its genuine `EMERGENCY_STOP` transition (pinned
  by test, not assumed).
- A **REQUIRED point that is not GOOD** — UNKNOWN, STALE, FAULT, or a dead required
  heartbeat — joins `blind_required`, raises the new `SENSOR_FAULT` (edge-detected,
  once, not at 50 Hz), and **withdraws the master permit** in `_build_outputs()`.
  Non-latched by design: the state machine is untouched and the permit returns BY
  ITSELF the moment the sensor reads GOOD again. Non-required points never touch
  the permit — they are listed `unmonitored` in the status so a green board can't
  be mistaken for a guarded one.
- **PLC liveness is the heartbeat counter CHANGING** (`heartbeat_alive()`), feeding
  the previously-faked `update_plc_heartbeat()` path with something real.
- `get_status()` now carries `safety_bypass` and a `field_io` block
  (monitored / unmonitored / blind_required / heartbeat_alive) — the dev bypass can
  no longer scrub faults invisibly.

Migration stays per-point: nothing attached or nothing `required` is bit-identical
to the old kernel (pinned by test). The end-to-end test runs the real FieldIOManager
against the scripted Modbus server: rack live → permit holds; rack goes dark →
nothing notices explicitly, aging demotes to STALE, next tick withdraws the permit —
`blind_required: ["pressure(STALE)"]`. 9 new tests. Backend **647 passed / 21
skipped / 0 failures (668)**; frontend untouched. Next: AF-IO-005 (the S7 driver,
against AF-IO-008's fake PLC).

---

**Date:** 2026-09-03 (AF-IO-008 — a test double that is not ours, and a PLC that lies usefully)
**Summary:** The bench harness, landed deliberately BEFORE the safety wiring so
AF-IO-004 can be proven against faults instead of assumed. Two halves.

**Cross-validation.** `tests/bench_harness.py` runs pymodbus's OWN TCP server (now an
explicitly TEST-ONLY dependency — moved in requirements.txt; nothing shipped imports
it) against `engine/modbus_client.py` on all five function codes. The point of a
second implementation that shares no code with ours is that it cannot share our
misreading of the spec — and it earned its keep immediately: **pymodbus 3.13's
deprecated `ModbusDeviceContext` shim serves the `hr=` block for FC04 and `ir=` for
FC03 — swapped.** Our client sends the spec-correct codes; the harness uses the new
SimData/SimDevice API (block order co/di/hr/ir), which maps correctly. The comment in
the harness warns the next person off "simplifying" back to the deprecated context.

**The fake PLC.** `engine/fake_s7_server.py` (the fake_ican_gateway pattern) speaks
enough S7comm for the real work: COTP + setup handshake, Read/Write Var against
non-optimized DBs with **correct BIT addressing** (address = byte_offset*8 + bit — the
encoding the current raw driver gets wrong at every offset except 0), WORD and BIT
transports. Halted-CPU is modelled by NOT ticking the heartbeat counter — the server
answers every read forever, because that is exactly what a halted CPU does, and the
test pins that reads keep SUCCEEDING while the value freezes. Fault modes (error
item / short frame / dropped connection) trigger only in the data phase; the
handshake always succeeds, the way a PLC that fails mid-session behaves. The tests
carry a byte-exact reference request encoder — AF-IO-005's fixed driver must produce
identical frames.

6 new tests. Backend **638 passed / 21 skipped / 0 failures (659)**; frontend
untouched. Next: AF-IO-004 — wiring FieldIOManager into the safety kernel.

---

**Date:** 2026-09-03 (AF-IO-003 — the reader loop, and staleness that needs no observer)
**Summary:** `engine/field_io.py` — `FieldIOManager` owns one Modbus client per
declared source, polls every AI/DI point at the scan rate (FC03 holding by default,
FC04 for classic `3xxxx` addresses, FC02 for DIs), and keeps the latest
quality-tagged `Reading` per point in plain memory. Consumers PULL: `snapshot()` /
`bound_snapshot()` / `heartbeat_alive()` are sync, await-free dict work, so the
safety kernel's 50 Hz tick (AF-IO-004) can never block on a network call.

The design point: **staleness is applied at read time**, via `Reading.aged()` against
3× the scan period. When a device dies, nothing has to notice — the passage of time
demotes its readings to STALE on the next look. A source with no available transport
(`s7:` until AF-IO-005, or a typo) reads UNKNOWN loudly rather than crashing or
silently skipping; a device answering "illegal address" is config trouble → UNKNOWN;
a transport drop leaves the last reading to age. `bound_snapshot()` reports the
WORST reading per bound safety input — two sensors on one interlock, and the
unhealthy one speaks for the pair. PLC liveness is judged on the heartbeat counter
CHANGING, not on reads succeeding — a halted CPU serves static reads forever
(`test_heartbeat_judged_on_change_not_on_read_success` pins exactly that).

Wired as the module singleton `field_io_manager` (imported in `app_state`, started/
stopped in the lifespan). With an empty inventory it starts zero poll tasks, so a
checkout without `field_points.json` behaves exactly as before. 9 new tests
(`tests/test_field_io.py`) reusing AF-IO-001's fault-injecting server. Backend
**632 passed / 21 skipped / 0 failures (653)**; frontend untouched. Next: AF-IO-008
(bench harness) before the safety wiring.

---

**Date:** 2026-09-03 (AF-IO-002 — a reading you don't have is not a permit)
**Summary:** The input-side data model. `engine/field_points.py` declares the physical
points on the field rack (`FieldPoint`: source driver, address, AI/DI/AO/DO, raw type,
scaling, `required`, `binds_to` a named safety-kernel input) with a persisted JSON
inventory (`FieldPointStore`, same load/save shape as the I-CAN channel map). Every
observation is a `Reading {value, quality, ts, raw}` — the quality is part of the
datum: **GOOD / STALE** (device stopped answering; last value kept but demoted) /
**FAULT** / **UNKNOWN** (never read — and never a zero).

The safety-relevant physics is in the model, not bolted on later: a 4-20 mA sample
below **3.5 mA** is `FAULT` with `value None` — a cut wire reads ~0 mA while a genuine
zero reads 4 mA, and reporting 0.0 would tell the safety kernel "tank empty" when the
truth is "blind". A 0-10 V point performs NO such detection, because the physics
doesn't provide one — 0 V is a legitimate zero; the model refuses to fake a diagnostic
(this is exactly why the SM 1231 4-20 mA module is specified over the 1215C's two
onboard 0-10 V inputs). Malformed definitions (unknown signal type, unknown
`binds_to`, inverted span) are rejected at the form; a corrupt persisted entry is
dropped LOUDLY on load without taking the inventory down. `required` defaults False —
day-one behaviour is identical to today, and each sensor flips it on as it is
physically commissioned (AF-IO-004 consumes it).

12 new tests (`tests/test_field_points.py`). Backend **623 passed / 21 skipped /
0 failures (644)**; frontend untouched. Next: AF-IO-003 (FieldIOManager poll loop).

---

**Date:** 2026-09-03 (AF-IO-001 — one Modbus TCP client that can actually read)
**Summary:** Start of the AF-IO series (plan: `AF-IO-PLAN.md`, driven by the `/af-io`
loop): give AquaFlow a real INPUT side for the purchased S7-1215C field-I/O rack. The
platform's safety kernel models every sensor it needs — and nothing has ever written
those inputs; they default to `True` and stay there. Before wiring anything to them,
the transport had to stop lying.

The codebase carried **two** hand-rolled Modbus implementations
(`engine/protocol_bus.ModbusTCPDriver`, `plc/plc_engine.ModbusTCPPLCDriver`), both
with the same read defect: `read(256)` and unpack at byte 9 with no check of
transaction id, protocol id, declared length, function code or the exception bit — a
short frame, an exception response or an out-of-order reply was parsed as register
data. Also FC03/FC06 only (the ADAM/Moxa remote-I/O class needs FC02/FC04/FC05),
and `_parse_modbus_address` turned a bare `"45"` into register **-39956** via
`startswith("4")`.

New `engine/modbus_client.py` is the ONE Modbus TCP client: FC02/03/04/05/06; exact
framed reads (`readexactly` the MBAP header, then exactly the declared remainder);
txid/protocol-id/unit-id/byte-count validation; exception replies decoded to named
errors — and NOT treated as a dead link (the device answering "illegal address" is a
healthy conversation); an `asyncio.Lock` so one request is in flight per connection;
`ensure_connected()` reconnect with capped exponential backoff (the old drivers
stayed down forever after one error); address parsing that raises on anything
malformed so callers refuse instead of silently touching register 0. Both drivers now
delegate with their public interfaces unchanged.

18 new tests (`tests/test_modbus_client.py`) cover each validation path with a
scripted fault-injecting server — exception reply, short frame, txid mismatch, bad
protocol id, byte-count lie, silent timeout, mid-session death + recovery — plus the
"45" regression and both drivers end-to-end. (One test initially deadlocked in
teardown: Python 3.12+ `Server.wait_closed()` also waits for live handler tasks; the
scripted server now tracks and drops connections.) Backend **611 passed / 21 skipped /
0 failures (632)**; frontend untouched.

---

**Date:** 2026-09-01 (AF-ICAN-008 — stream the output state, the way the vendor software does)
**Summary:** The 1.1.4 site screenshot closed out most of the remaining possibilities and
pointed at the one thing left undone. It showed **`gateway replied`** (the relaxed
source-port filter from AF-ICAN-006 fixed the false `unverified` — the link is two-way),
**`sending from local port 2002`** (so `SO_REUSEADDR` was not the cause after all), and a
successful capture import listing ~30 channels, **all on group 0**. The capture tool decodes
the group from `payload[4]`, which is the correct byte, so group 0 is real. Correct frames,
leaving the machine, to a gateway that answers — and still nothing moving.

**The remaining difference: the vendor software STREAMS.** The site capture holds **19,152
OUTPUT frames**, roughly 250 ms apart, each carrying the full absolute channel state.
AquaFlow sent exactly one frame per command and then went silent. A relay controller with an
output watchdog drops its relays when that stream stops, which is indistinguishable from
"the command was sent and nothing happened". `protocols/artnet_driver.py:231` already
re-sends on a keepalive for precisely this reason; I-CAN never did.

`ICANConnection` now streams the current state of every driven group at **10 Hz** the whole
time output is armed (`refresh_interval`, replacing the dead `keepalive_interval`), through
the reference client's `set_channels()`. Blackout streams **off** rather than going quiet —
silence is not an off command if the controller latches. Refresh frames are not audited (10 Hz
would bury the operator's real commands); `status()` exposes `streaming` / `refresh_hz` /
`frames_streamed`, and the panel shows a live counter next to OUTPUT ARMED so a stalled
stream is visible rather than assumed.

Two end-to-end tests asserted an exact frame count per batch and were rewritten to compare
**state transitions** with streamed repeats collapsed — the invariant they actually protect
(a group's channels never accumulate `[1] → [1,2] → [1,2,3]`) is unchanged and still enforced.

Backend **593 passed / 21 skipped / 0 failures (614)**; frontend **391 passed**; build green;
packaged **1.1.5**. **Still not confirmed on hardware.** The decisive site test is now single-
shot vs streaming replay from `ican_client.py` — if the replay drives the fountain and a single
`--on` does not, the watchdog theory is confirmed and this build is the fix.

---

**Date:** 2026-09-01 (AF-ICAN-007 — build the channel map from the original software's capture)
**Summary:** Follow-on to AF-ICAN-006. The remaining unknown was never the protocol, it was
channel identity: `group 1 / channel 9` came from the test instructions, not from anything
confirmed to be wired to equipment, and a channel connected to nothing looks exactly like a
broken control path — every step green, nothing moves. The capture of the ORIGINAL fountain
software already answers it: every (group, channel) it drove is wired to something.

New `engine/ican_capture_import.py` parses both artifacts from `tools/ican_capture.py` —
`changes.txt` (using the SAME `LINE_RE` the reference client uses for `--replay`, so there is
no second dialect to keep in sync) and `capture.jsonl` — into `[{group, channels}]`, taking the
union per group and ignoring GW→PC replies. New `POST /api/ican/map/import-capture` accepts the
raw text; the panel reads the file with `FileReader` and posts it, so it works the same in the
packaged app as in a browser.

**The bug that would have made the feature useless:** `import_detections()` created assignments
with an empty label, and `to_device_registry()` skips unlabelled ones — so importing a capture
produced a screen full of correct channel numbers that Attach silently ignored. Imported
channels now carry a placeholder label (`G1 C9`), and out-of-range channels are dropped rather
than mapped. `test_registry_bridge_only_labelled` asserted the old behaviour and was rewritten:
identification is not what makes a channel safe — arming, the typed confirmation and a
deliberate press of that channel's button are. The registry is what can be ADDRESSED, not what
will fire; an explicitly cleared label is still excluded.

Backend **591 passed / 21 skipped / 0 failures (612)**; frontend **391 passed**; build green;
packaged **1.1.4**. **Still not confirmed on hardware.**

---

**Date:** 2026-09-01 (AF-ICAN-006 — the proven client becomes the live transport)
**Summary:** 1.1.2 went to the site. It connected to `192.168.5.2:200`, armed, and logged
every frame as sent — and the fountain did not move. The screenshots showed `connected ·
unverified · OUTPUT ARMED`, safety permit granted, and a clean activity log. Ruled out from
the evidence: the `HARDWARE NOT COMMISSIONED — SIMULATED OUTPUT ONLY` banner is **not** in
this path (`is_hardware_commissioned()` is consulted only by `show_engine.play()` and
`bench_safety`, never by `_safety_gate` or the I-CAN branch), and the channel map resolved
correctly (`ican-1-9` → group 1 / channel 9 → the right frame).

**AquaFlow no longer reimplements the protocol.** `ican_client.py` — the script that ran the
real fountain — is now `engine/ican_reference_client.py` and is the LIVE TRANSPORT.
`ICANConnection` instantiates its `ICANClient` and calls `set_channels()` / `all_off()` /
`poll()`. A test fails the build if a hand-rolled socket reappears beside it.

**The likely root cause, found by diffing the two socket setups:** AquaFlow set
`SO_REUSEADDR`; the client does not. On Windows that let AquaFlow **bind port 2002 while the
vendor I-CAN software still owned it** — the bind succeeded, so the silent ephemeral-port
fallback never fired and no warning was shown, yet the frames had no effect. The client
refuses to start in that case. Now so does AquaFlow, with the port named in the error.

Also: dropped rate-limiting and duplicate suppression (the reference has neither, and the
vendor software repeats identical frames back to back); relaxed the reply filter to validate
the source **address** only — requiring source port 200 discarded valid replies from a device
answering on an ephemeral port and reported a reachable gateway as `unverified`; the panel now
prints the exact frame hex per command and the actually-bound local port, so "what did you
send" is readable at the cabinet without a packet capture.

**Still open — the channel identity question.** `group 1 / channel 9` was an example from the
test instructions, not a channel confirmed to be wired to equipment. The site's `changes.txt`
holds the real ones; `/api/ican/map/import` already accepts decoded detections and should be
wired to it. Backend **586 passed / 21 skipped / 0 failures (607)**; frontend **391 passed**;
build green; packaged **1.1.3**. **Still not confirmed on hardware.**

---

**Date:** 2026-08-31 (AF-ICAN-005 — protocol parity with the hardware-proven client)
**Summary:** The fountain ran from a 40-line standalone script (`ican_client.py`) against the
site gateway (192.168.5.2:200 from 192.168.5.200:2002) and would not run from AquaFlow. This
closes that gap. **Root cause: `ICANConnection.connect()` demanded a reply.** It sent a `0x08`
probe and dropped to `ERROR` with the socket closed unless the gateway answered — but the
gateway does **not** acknowledge `0x08` output frames. I-CAN control is fire-and-forget UDP,
which is exactly why the script works: it never reads anything back. AquaFlow could never open
that gate, so every `send_output` was refused with `REFUSED: state error`. Discovery had the
same flaw, and worse — it probed with the *output* opcode, spraying the relay-driving command
across every host on the subnet during a scan.

Fixed, with the working client as the authority:
- **Group is a big-endian uint32 at bytes[1..4]**, not `group & 0xFF` in byte[4]. Identical for
  groups 0–255 (which is why the old reading survived), but group 256 silently drove group 0.
- **Probe is now `0x03` channel-address**, the only exchange the gateway answers (`0x07` back,
  idle payload `AA AA AA AA 00`). Safer *and* it actually gets a reply.
- **A silent gateway connects UNVERIFIED, not ERROR.** Reachability is a quality signal, not a
  precondition for control. `verified` is surfaced in `/api/ican/status` and in the panel.
- **Blackout covers every group driven**, not just group 0 — the previous behaviour was an
  E-stop that left jets on groups 1 and 9 running.
- **A suppressed duplicate reports success.** Reporting failure kept the group dirty so the bus
  re-sent the identical frame every flush, where the same rate window suppressed it again.
- **Out-of-range channels are refused** at map time (400) instead of silently dropped, which
  had meant a mapped jet that never fires and never errors.
- The fake gateway now models the real one — answers `0x03`, stays silent on `0x08`. A fake that
  politely acked everything is why the broken connect path passed every test.
- "Confirmed" language corrected throughout: a lit button means the frame was **sent**, not that
  the relay closed. The gateway does not ack.

**Verification:** byte-for-byte parity tests against the working client and the captured wire
vectors (`08 00 00 00 09 00 02 00 00 40 00 00 00`; `--group 1 --on 9,13` →
`08 00 00 00 01 00 11 00 00 00 00 00 00`), plus a regression test that drives output through a
*silent* gateway and asserts the exact bytes reach the wire. Backend **581 passed / 21 skipped /
0 failures**; frontend **391 passed (29 files)**; `npm run build` green. Packaged as **1.1.2**.
**Not yet run against the real gateway — hardware validation is pending on the site PC.**

---

**Date:** 2026-08-21 (3D preview review upgrade)
**Summary:** Improved the 3D Preview after reviewing current Three.js/WebGL preview practices
and the runtime screenshot showing a WebGL shader compile failure. Fixed the glow billboard
shader by removing duplicate built-in `position`/`uv` declarations, added sRGB renderer output
color handling, made quality presets affect pixel ratio/shadows/exposure, stabilized the venue
background with deterministic seeded placement, softened the floor/grid treatment, added a
review overlay layer for pool bounds plus fixture reach/safety rings, added a fit-to-design
camera helper, and exposed Review UI / Scale Overlays controls with a client-facing 3D Review
HUD in the preview panel. Verification: `npm run build` green; frontend `npm test` green
with **231 passed (20 files)**. Packaged a slim local install ZIP at
`release/AquaFlow-3DPreview-ReviewUpgrade-SLIM-20260821-053944.zip`.

---

**Date:** 2026-07-07 (later — branding, update server, license clarification)
**Summary:** Closed out the CEO's "logo / update-server / license" follow-up. **(1) Branding:**
new `aquaflow/desktop/scripts/generate_brand_assets.py` (Pillow) builds the real app identity
from the LuxuryCon shield + an AquaFlow water droplet (blue `#1E88E5`) — `AquaFlow.ico`
(6 sizes), `aquashow.ico`, `icon.png`, `shield.png`, `splash.png`, and NSIS installer
sidebar/header BMPs; all generated + committed and wired into `electron-builder.yml`, `main.js`,
`menu.js`, `splash.html`; `BRAND.md` documents the shield-constant + element + accent system.
Also **fixed the `files[]` globs** that had omitted `menu.js`/`launcher.js`/`app-config.js`/
`updater.js`/`splash.html`/`assets` (the packaged app would have failed to load them).
**(2) Update server:** feed now `https://luxuryconworld.com/updates/aquaflow/` (hardcoded,
admin-overridable), installer renamed `AquaFlowSetup-<version>.exe`; hub task **LP-UPDATE-001**
added for the shared LuxuryCon update-server hosting. **(3) License:** confirmed the engine is
**HMAC-SHA256** (not Ed25519); corrected the hub's 3 Ed25519 claims and the AF-HUB-012 note;
added a **one-command** non-interactive generator CLI (local — the minting tool is intentionally
`.gitignore`d) and wrote `LICENSE-ADMIN.md` (CEO self-service issuance) — engine round-trip
verified (VALID/INVALID_HW/INVALID_SIG), license tests 22/22. **(4) Code signing:** SKIPPED for
Tier A (CEO decision) — documented SmartScreen "Run anyway" + checksum-only integrity.
**(5)** `FIRST-BUILD-GUIDE.md` — a zero-experience, copy-paste CEO build guide. Commits
`765d7e8 → 9541472` (aquaflow) + `f272f4d` (hub). Backend unchanged (532); GUI/installer/
clean-machine still build-machine-pending.

---

**Date:** 2026-07-07
**Summary (latest — AF-PKG standalone packaging):** AquaFlow now has a full **desktop-app
packaging layer** in `aquaflow/desktop/` (delivery track, separate from AF-HUB product
hardening). **All 10 AF-PKG tasks are CODE-COMPLETE and pushed** — 001 scaffolding · 002
PyInstaller engine bundle (`aquaflow-engine.spec` + frozen `engine_entry.py`) · 003 Vite web
build (`--base=./`) · 004 startup orchestration (free-port → spawn engine → health-poll →
window; env scrubbing; graceful shutdown) · 005 branding (placeholder icon/splash/menu/About)
· 006 `.aquashow` file association · 007 auto-update (electron-updater, admin-only feed URL =
MITM guard) · 008 NSIS installer config (per-user default, data-preserving upgrade) · 009
`AF-PKG-VERIFICATION-REPORT.md` · 010 `BUILD.md` + `RELEASE.md`. The existing frontend/backend
were **wrapped, not modified** (backend still **532 passed**). **Environment ceiling (honest):**
this sandbox cannot download the Electron binary (an in-sandbox `npm install` failed on exactly
that), run a PyInstaller `.exe` (PyInstaller needs a 3.10–3.12 build venv, not the repo's 3.14),
build/run NSIS, or test on a clean machine — so **every GUI/build/installer/clean-machine
acceptance item is written+wired but marked PENDING for a human on a Windows build machine; none
self-marked done.** CEO assets still needed: real logo/icon, installer graphics, per-user vs
per-machine decision, internal HTTPS update-server URL, code-signing cert. Commits `c82b28b →
b6f629c`; hub `aq-doc-5` updated (migration v28).

---

**Date:** 2026-07-05
**Summary:** AQ-X-016 — AquaFlow 3D Export Bridge implemented (the last open AQ-X recovery task).
The live 3D preview scene (pool + water + fixtures + lights) now exports to **glTF/GLB, OBJ+MTL,
USD (USDA), FBX**, and a **LUXEXCHANGE v1** envelope for import into LuxuryForm/LuxuryScape —
fixture positions + basic PBR materials preserved in every format. Dependency-free serializers
(no three.js/exporter libs), new `Export3DPanel` (Design → 3D Export). Nodes also carry
Y-rotation + scale and a rich engineering-identity extras record (DMX patch, protocol,
flow/pressure/power, group) with NaN/Inf coordinate hardening — folded in from a duplicate
backend attempt that was then removed. Frontend vitest **190 passing** (+25),
`validate_export3d.mjs` **56/56**, `npm run build` warning-clean (main chunk 181 kB; export
panel is its own 29 kB lazy chunk). Backend pytest unchanged at **437**.

## Completed
- **AQ-X-016 AquaFlow 3D Export Bridge — DONE on `main`.**
  - New `src/export3d/` module — a serializer-agnostic scene-graph builder plus five dependency-free
    writers, all runnable headlessly (vitest env = node):
    - [sceneGraph.js](aquaflow/frontend/src/export3d/sceneGraph.js) — `buildSceneGraph(design)` reuses
      the app's canonical transforms ([fixtureTypeMap.js](aquaflow/frontend/src/hooks/fixtureTypeMap.js):
      `fixturePlanCoords`, `classifyFixtureType`, `resolveFixtureType`, `geometryToPoolConfig`) so an
      export matches the live preview exactly. Emits an IR of nodes (pool basin + water surface +
      per-fixture glyphs) each carrying translation, mesh, PBR material and (for lights) a punctual
      light record. **Fixture positions preserved** (plan x → world x, plan y → world z); fixtures
      classified by their **original** type (fixed the lossy `type`→`jet_3d` overwrite so pumps/valves
      export as equipment, not nozzles).
    - [primitives.js](aquaflow/frontend/src/export3d/primitives.js) — box/cylinder/cone/disc/plane/
      prism/sphere triangle-mesh generators with flat normals (no three.js).
    - [gltf.js](aquaflow/frontend/src/export3d/gltf.js) — **glTF 2.0** (`toGLTF`, self-contained JSON
      with a base64-embedded buffer) and **GLB** (`toGLB`, binary container: 12-byte header + 4-aligned
      JSON + BIN chunks). PBR metallic-roughness materials, sRGB→linear conversion, punctual lights via
      **KHR_lights_punctual**. Pure base64 encoder (node + browser).
    - [obj.js](aquaflow/frontend/src/export3d/obj.js) — **Wavefront OBJ + MTL** (world-space verts,
      per-node `o`/`usemtl`, material library).
    - [usd.js](aquaflow/frontend/src/export3d/usd.js) — **USD (USDA ASCII)** with `def Mesh` prims
      (points/faceVertexIndices/normals) + `UsdPreviewSurface` materials + translate xformOps.
    - [fbx.js](aquaflow/frontend/src/export3d/fbx.js) — **ASCII FBX 7.3** (Geometry/Model/Material
      objects + Connections; polygon-boundary bit-inversion; Lcl Translation).
    - [luxexchange.js](aquaflow/frontend/src/export3d/luxexchange.js) — **LUXEXCHANGE v1** envelope
      `{platform, version, payload_type, payload}` embedding the glTF **and** a design-level fixture
      manifest (positions + materials + lights) — the verified import path into LuxuryForm/LuxuryScape.
    - [index.js](aquaflow/frontend/src/export3d/index.js) — `exportScene(design, format)` →
      `{filename, mimeType, data, companions}` (OBJ ships its MTL companion); `EXPORT_FORMATS` list.
  - New [Export3DPanel.jsx](aquaflow/frontend/src/components/panels/Export3DPanel.jsx) — reads the live
    engineering design (engineeringStore, falling back to showStore), shows scene stats
    (nodes/fixtures/lights/triangles), format picker and one-click download; wired into `App.jsx` +
    the TopBar (Design → 3D Export). AquaFlow stays control software — this is presentation export only.
  - **Folded in from a duplicate backend attempt (then removed):** every node also carries a
    Y-rotation + per-axis scale and a rich `extras` engineering record (fixture id, DMX universe/
    channel/count, protocol, flow/pressure/power, group id) that rides on glTF `node.extras.aquaflow`,
    USD custom attrs, FBX Lcl Rotation/Scaling, and the LUXEXCHANGE fixture manifest — the round-trip
    identity LuxuryForm/LuxuryScape match on. Coordinates are hardened (`safeNum`) so a stray NaN/Inf
    can't corrupt a file. An unintegrated parallel `backend/services/export_3d_service.py` (no route/
    UI/tests, and it stubbed FBX+USD) was deleted after its good ideas were ported here.
  - **Verification:** [export3d.test.js](aquaflow/frontend/src/export3d/__tests__/export3d.test.js) **25
    cases** → frontend vitest **190 passing** (was 165); [validate_export3d.mjs](aquaflow/frontend/validate_export3d.mjs)
    **56/56** (parses every format back — GLB magic/version/chunk alignment, glTF accessors + rotation
    quaternion + extras, OBJ↔MTL material closure, USDA prims + xformOps, FBX blocks, NaN hardening,
    LUXEXCHANGE round-trip of fixture positions + transforms + materials + lights + engineering identity);
    `npm run build` warning-clean (main chunk 181 kB, Export3DPanel a 29 kB lazy chunk). Frontend-only
    change; backend pytest unaffected at **437**.

- **EVAL-AQ-003 Implement Fixes — DONE on `main`.** Worked the prioritised queue in
  [fix_strategy_report.md](docs/archive/audits/fix_strategy_report.md):
  - **AQ-FIX-002 (bundle, P2) — DONE.** Route-level code-split: every conditionally-rendered panel is
    now a `lazy()` chunk behind one `<Suspense>` in [App.jsx](aquaflow/frontend/src/App.jsx); three.js /
    react are isolated vendor chunks ([vite.config.js](aquaflow/frontend/vite.config.js) `manualChunks`).
    Main app chunk **1.87 MB → 181 kB**; `npm run build` is **warning-clean**.
  - **AQ-FIX-007 + AQ-FIX-006 (integration seams, P2) — DONE.** New
    [tests/test_journeys_e2e.py](aquaflow/backend/tests/test_journeys_e2e.py) — 5 cross-feature journeys
    driving the real FastAPI stack (brief→engineering+construction packages; fleet register→E-stop→
    dashboard→alert→ack; twin ingest→forecast; cloud backup→restore→remote diagnostics; cross-tenant
    isolation). Frontend component-DOM testing needs jsdom (not installed) — recorded as a follow-up in
    the coverage map; the seams are covered via the journey suite instead.
  - **AQ-FIX-004 + AQ-FIX-005 (VR / 4K caveats, P2) — DONE.** New
    [caveatFallbacks.test.js](aquaflow/frontend/src/__tests__/caveatFallbacks.test.js) pins graceful
    degradation with no WebXR headset and no `MediaRecorder` (7 cases).
  - **AQ-FIX-009 (time-based timers, P3) — DONE.** New
    [tests/test_time_based_metrics.py](aquaflow/backend/tests/test_time_based_metrics.py) makes the
    "time advances → state changes" contract explicit (fault escalation tiers, fleet heartbeat timeout,
    cloud reachability window) via injected clocks.
  - **AQ-FIX-008 (duplicate files, P3) — DONE.** The dead second preview panel
    (`components/panels/PreviewPanel.jsx`, actually a v4 copy) is archived to `frontend/_archive/`; the
    mounted source of truth is `preview/PreviewPanel_v5`; grep + build clean.
  - **AQ-FIX-003 (service/test naming, P2) — DONE.** New
    [docs/TEST_COVERAGE_MAP.md](aquaflow/docs/TEST_COVERAGE_MAP.md) maps every "orphan" service to its
    real covering suite and honestly lists the 2–3 genuine gaps; recommends `pytest --cov`.
  - **AQ-FIX-001 (physical-hardware verification, P0) — CODE/DOC PORTION DONE; physical bring-up
    pending.** New [docs/commissioning_checklist.md](aquaflow/docs/commissioning_checklist.md) turns the
    first real-fixture bring-up into a formal test (levels, 15-bit universes, ≤44 Hz, safety-gate
    no-permit=all-zero incl. colour channels, flame-duration). The physical session requires real
    hardware and an authorised on-site operator — it cannot run in CI, so the honest status remains
    **loopback-verified, physical-pending**; the loopback + safety suites stay green
    (`validate_hardware_output.py` 20/20, `validate_safety_output_limits.py` 15/15).
  - **Verification:** backend pytest **437 passing** (+10: journeys + time-based), frontend vitest
    **165 passing** (+7: caveat fallbacks); `npm run build` warning-clean (main chunk 181 kB). No
    safety limit weakened; all changes additive/config-only.


- **EVAL-AQ-002 Fix Strategy — DONE on `main` (Stage 8 evaluation track).**
  - New [services/fix_strategy_engine.py](aquaflow/backend/services/fix_strategy_engine.py) — a
    deterministic rule-based + heuristic engine that turns [EVALUATION_REPORT.md](EVALUATION_REPORT.md)
    into an implementation-ready fix plan (issue → diagnosis → fix approach → criticality → effort →
    dependency → owner → acceptance test). No ML: triage/safety/priority must be explainable.
  - Extracts + de-duplicates 9 issues (merging the physical-hardware item that appears in §3/§4/§5),
    scores a weighted priority with mandatory safety/blocker overrides, estimates effort (bands +
    person-hours), and generates acceptance criteria, test plan, rollback plan and a safety gate for
    hardware/safety issues. One P0 (physical-hardware commissioning) → BLOCK-release verdict.
  - Emits [fix_strategy_report.md](docs/archive/audits/fix_strategy_report.md), [fix_strategy_queue.json](docs/archive/audits/fix_strategy_queue.json)
    and [fix_strategy_acceptance_matrix.csv](docs/archive/audits/fix_strategy_acceptance_matrix.csv).
  - Verified: [validate_fix_strategy.py](aquaflow/backend/validate_fix_strategy.py) 88/88 +
    [tests/test_fix_strategy_engine.py](aquaflow/backend/tests/test_fix_strategy_engine.py) 25/25;
    full backend suite **428 passed** (403 baseline + 25 new, no regressions).

- **AQ-S5-006 Generative Fountain Designer — DONE on `main` (Stage 5).**
  - New backend [services/generative_designer.py](aquaflow/backend/services/generative_designer.py) —
    turns a short brief (venue, area, budget, style, theme) into complete fountain concepts and the two
    downstream deliverable packages.
  - **Generates fountain concepts** — `generate_concepts` synthesises distinct, reproducible concepts
    across three spatial archetypes (radial rotunda / grand canal / clustered cascade), each with a
    laid-out fixture set from a costed component catalog, a sized pool, a written narrative, signature
    elements, and a budget-aware estimate (trims the priciest fixtures to stay under budget).
  - **Produces an engineering package** — `build_engineering_package` projects a concept to the canonical
    design and reuses the existing engineering packager (CAD DXF, BOM XLSX, P&ID SVG, cover PDF,
    dependency graph, manifest with checksums).
  - **Produces a construction package** — `build_construction_package` emits a construction ZIP: civil
    works (excavation/concrete/waterproofing/rebar quantities), structural spec, equipment room,
    electrical connected-load, plumbing schedule, a phased install programme (CSV), a safety plan, a
    cover PDF and a checksummed manifest.
  - New [GenerativeDesignerPanel.jsx](aquaflow/frontend/src/components/panels/GenerativeDesignerPanel.jsx) —
    brief form → concept cards (palette, narrative, cost) → download engineering/construction ZIPs;
    wired into `App.jsx` + the TopBar (AI → Generative Designer).
  - API: `POST /api/generative/concepts|engineering-package|construction-package`
    ([generative_routes.py](aquaflow/backend/api/routes/generative_routes.py)), wired in main.py.
  - **Verification: 22/22** ([validate_generative_designer.py](aquaflow/backend/validate_generative_designer.py))
    + **10 pytest cases** ([test_generative_designer.py](aquaflow/backend/tests/test_generative_designer.py)) →
    backend pytest **403 passing** (was 393); frontend **158 vitest passing**; **`npm run build` succeeds**.


- **AQ-S5-005 Global Asset Cloud — DONE on `main` (Stage 5).**
  - New backend [services/asset_cloud.py](aquaflow/backend/services/asset_cloud.py) — a multi-tenant
    cloud store: companies own assets, whose backups are versioned + SHA-256 checksummed; sites report
    diagnostics that support can pull remotely.
  - **Cloud backups work** — `create_backup` stores a versioned, checksummed snapshot; `restore_backup`
    / `latest_backup` return it and verify the checksum (corruption is caught); retention prunes to the
    newest 10 versions per asset.
  - **Multi-company support exists** — every company is an isolated tenant namespace; assets, backups
    and diagnostics are scoped per company and never leak across tenants (a backup id can't be restored
    under another company).
  - **Remote diagnostics supported** — a site reports its operator status (condensed via the mobile
    monitor); `run_remote_diagnostic` collects a full bundle (health, severity-ranked alerts,
    reachability with a 300 s timeout, backup freshness, and actionable recommendations).
  - New [CloudPanel.jsx](aquaflow/frontend/src/components/panels/CloudPanel.jsx) — a tenant console:
    pick a company, browse/restore its cloud backups, and run remote diagnostics on its sites; wired
    into `App.jsx` + the TopBar (Runtime → Global Asset Cloud).
  - API: `/api/cloud/companies[...]/backups`, `/diagnostics` ([cloud_routes.py](aquaflow/backend/api/routes/cloud_routes.py)),
    wired in main.py.
  - **Verification: 25/25** ([validate_asset_cloud.py](aquaflow/backend/validate_asset_cloud.py))
    + **10 pytest cases** ([test_asset_cloud.py](aquaflow/backend/tests/test_asset_cloud.py)) →
    backend pytest **393 passing** (was 383); frontend **158 vitest passing**; **`npm run build` succeeds**.


- **AQ-S5-004 Fleet Management System — DONE on `main` (Stage 5).**
  - New backend [services/fleet_manager.py](aquaflow/backend/services/fleet_manager.py) — persists one
    JSON per site and mirrors each site's health by reusing the AQ-X-020 `mobile_monitor`
    (`build_snapshot`/`evaluate_alerts`), so fleet health matches the single-site monitor.
  - **Multiple sites monitored** — `register_site` + `report_status` ingest each site's operator status;
    a clock-injected 120 s heartbeat timeout marks silent (or never-reporting) sites offline.
  - **Central dashboard works** — `dashboard()` rolls up site count, online/offline split, a
    live/warning/critical/estop/idle/offline health breakdown, the critical-alert count, and per-site rows.
  - **Alerts centralised** — `central_alerts()` merges every online site's alerts (attributed to
    `site_id`/`site_name`), injects a synthetic `SITE_OFFLINE` alert for stale sites, sorts critical-first,
    and supports acknowledge (persisted, and pruned automatically when the underlying alert clears).
  - New [FleetPanel.jsx](aquaflow/frontend/src/components/panels/FleetPanel.jsx) — a live (5 s poll)
    central dashboard: stat tiles, per-site health cards, and the centralised alert feed with Ack; wired
    into `App.jsx` + the TopBar (Runtime → Fleet Management).
  - API: `POST /api/fleet/sites`, `POST /api/fleet/sites/{id}/status`, `GET /api/fleet/sites/{id}`,
    `GET /api/fleet/dashboard`, `GET /api/fleet/alerts`, `POST /api/fleet/alerts/ack`
    ([fleet_routes.py](aquaflow/backend/api/routes/fleet_routes.py)), wired in main.py.
  - **Verification: 19/19** ([validate_fleet_manager.py](aquaflow/backend/validate_fleet_manager.py))
    + **9 pytest cases** ([test_fleet_manager.py](aquaflow/backend/tests/test_fleet_manager.py)) →
    backend pytest **383 passing** (was 374); frontend **158 vitest passing**; **`npm run build` succeeds**.


- **AQ-S5-003 Autonomous Show Adaptation — DONE on `main` (Stage 5).**
  - New backend [services/show_adaptation.py](aquaflow/backend/services/show_adaptation.py) — from live
    context it produces an adaptation plan that re-scales the running show (intensity, jet height, tempo,
    enabled/disabled effects), reusing the AQ-X-012 wind thresholds.
  - **Weather adaptation** — high wind (≥12 m/s) cuts jet height to 0.4 and disables mist/laminar/fine
    jets + flame; moderate wind trims height to 0.7; rain reduces intensity and drops fog; storm/dense-fog
    is flagged unsafe with a near-shutdown; night (low ambient lux) boosts lighting.
  - **Crowd adaptation** — scales intensity with crowd density (eco 0.5× when empty → boost 1.2× when
    packed); density derived from level, or count/capacity.
  - **Event adaptation** — profiles per event (quiet-hours dims + disables flame/laser; celebration/VIP
    boost; finale boosts + enables flame/laser/fog; countdown speeds tempo).
  - **Safety precedence** — weather caps are applied last, so a finale can never raise jets or ignite
    flame in high wind, and intensity is capped at 1.5×.
  - New [AdaptationPanel.jsx](aquaflow/frontend/src/components/panels/AdaptationPanel.jsx) — live
    wind/crowd/condition/event controls that recompute the plan (scale bars, effect toggles, triggers,
    safety badge); wired into `App.jsx` + the TopBar (Runtime → Autonomous Adaptation).
  - API: `POST /api/adaptation/plan` ([adaptation_routes.py](aquaflow/backend/api/routes/adaptation_routes.py)),
    wired in main.py.
  - **Verification: 25/25** ([validate_show_adaptation.py](aquaflow/backend/validate_show_adaptation.py))
    + **15 pytest cases** ([test_show_adaptation.py](aquaflow/backend/tests/test_show_adaptation.py)) →
    backend pytest **374 passing** (was 359); **`npm run build` succeeds**.


- **AQ-S5-002 AI Optimization Engine — DONE on `main` (Stage 5).**
  - New backend [services/optimization_engine.py](aquaflow/backend/services/optimization_engine.py) —
    analyses a design/show and recommends changes, each grounded in real physics so the savings are
    concrete.
  - **Energy optimised** — pump power follows the affinity laws (P∝N³), so trimming a pump's speed to the
    flow actually needed yields large savings (4 kW @ 80% flow → 48.8% less); incandescent→LED (~80%) and
    off-peak scheduling add more; reports baseline/optimized kWh + cost saving.
  - **Water optimised** — an open (non-recirculating) design wastes all pumped water, so recirculation
    cuts makeup to just evaporation + drift (>90% saving); a recirculating design trims wind-driven drift
    (lower tall jets) and evaporation (timing).
  - **Performance optimised** — trims low impact-per-flow jets to raise the show's visual efficiency
    (impact per flow) while keeping most of the impact, and caps output to the 44 Hz Art-Net ceiling.
  - New [OptimizationPanel.jsx](aquaflow/frontend/src/components/panels/OptimizationPanel.jsx) — edit a
    design and see the three savings cards + recommendations; wired into `App.jsx` + the TopBar
    (AI → AI Optimization).
  - API: `POST /api/optimize/analyze|energy|water|performance`
    ([optimize_routes.py](aquaflow/backend/api/routes/optimize_routes.py)), wired in main.py.
  - **Verification: 20/20** ([validate_optimization_engine.py](aquaflow/backend/validate_optimization_engine.py),
    every saving cross-checked against physics) + **10 pytest cases**
    ([test_optimization_engine.py](aquaflow/backend/tests/test_optimization_engine.py)) → backend pytest
    **359 passing** (was 349); **`npm run build` succeeds**.


- **AQ-S5-001 Digital Twin Engine — DONE on `main` (Stage 5).**
  - New backend [services/digital_twin.py](aquaflow/backend/services/digital_twin.py) — a live mirror of
    the physical assets fed by telemetry.
  - **Real assets mirrored** — `register_asset()` + `ingest()` keep a live mirrored state (running,
    runtime hours, temperature, pressure, cycles) for every asset; `mirror()` gives the fleet view. New
    [DigitalTwinPanel.jsx](aquaflow/frontend/src/components/panels/DigitalTwinPanel.jsx) shows the live
    mirror + fleet summary (polling), wired into `App.jsx` + the TopBar (Runtime → Digital Twin).
  - **Historical replay supported** — every telemetry sample is appended to a time-series history;
    `replay_at(ts)` returns the state as-of any past moment (last sample ≤ target) and `replay_range()`
    returns a window.
  - **Predictive maintenance supported** — `maintenance_forecast()` computes hours-remaining vs the
    service interval and extrapolates the runtime-accrual rate into a days-to-service / estimated service
    date (ok / due-soon / overdue; `mark_serviced()` resets the countdown); `predict_anomalies()` fits the
    temperature trend and flags an asset projected to reach its limit within the horizon (no false alert
    when stable).
  - API: `POST /api/twin/assets|ingest|assets/{id}/service`, `GET /api/twin/mirror|assets/{id}|assets/{id}/replay|assets/{id}/forecast|summary`
    ([twin_routes.py](aquaflow/backend/api/routes/twin_routes.py)), wired in main.py.
  - **Verification: 22/22** ([validate_digital_twin.py](aquaflow/backend/validate_digital_twin.py))
    + **10 pytest cases** ([test_digital_twin.py](aquaflow/backend/tests/test_digital_twin.py)) →
    backend pytest **349 passing** (was 339); the API was exercised end-to-end via TestClient (register →
    ingest 31 days → mirror → replay@day10 → forecast with a temperature-trend alert → summary);
    **`npm run build` succeeds**.


- **AQ-S4-006 Documentation Center — DONE on `main` (Stage 4).**
  - New `src/docs/` module ([articles.js](aquaflow/frontend/src/docs/articles.js),
    [search.js](aquaflow/frontend/src/docs/search.js)) — the help content ships **bundled with the app**
    (16 articles across Basics/Design/Programming/Hardware/Engineering/Safety/Runtime/Account) so the
    center works with **no network**.
  - **Search supported** — a pure, dependency-free ranked full-text search (title/tag weighted over body,
    substring boost, snippets); empty/stopword queries return nothing.
  - **Offline mode supported** — search + article retrieval are entirely client-side over the bundled
    docs (`OFFLINE_AVAILABLE`, verified to work with no `fetch`); the panel shows an "Offline ready" badge.
  - **Context-sensitive help supported** — each article maps to the UI panels it explains; `contextHelp()`
    returns the relevant articles for a panel key, and [helpContext.js](aquaflow/frontend/src/docs/helpContext.js)
    records the last panel the user was on (set in `TopBar`) so opening the docs shows help for that area.
  - New [DocumentationPanel.jsx](aquaflow/frontend/src/components/panels/DocumentationPanel.jsx) — search
    box, category browse, context-help section, and an article viewer; wired into `App.jsx` + the TopBar
    (Help → Documentation Center).
  - **Verification: 10 vitest cases** ([docs.test.js](aquaflow/frontend/src/docs/__tests__/docs.test.js)) →
    frontend vitest **158 passing** (was 148); **`npm run build` succeeds**. Frontend-only change (backend
    unaffected at 339).


- **AQ-S4-005 Training Academy — DONE on `main` (Stage 4).**
  - New backend [services/training_academy.py](aquaflow/backend/services/training_academy.py) — a built-in
    curriculum of 4 courses (Fundamentals, Show Programming, Hardware & Safety, Hydraulic Design), each a
    set of lessons with an interactive quiz.
  - **Interactive lessons available** — `get_lesson()` serves lesson content + quiz **without the answer
    key**; `submit_lesson()` grades the answers server-side and returns per-question feedback (best score
    kept). New [TrainingAcademyPanel.jsx](aquaflow/frontend/src/components/panels/TrainingAcademyPanel.jsx)
    renders the courses/lessons, lets the learner answer the quiz and see feedback, and shows progress +
    the earned certificate; wired into `App.jsx` + the TopBar (Help → Training Academy).
  - **Progress tracking supported** — `progress()` reports per-course completion %, lesson scores, and an
    overall percentage; progress persists per learner.
  - **Certification supported** — `issue_certificate()` awards a certificate only when every lesson is
    completed and the average meets the course pass threshold (the safety course requires a stricter 80%);
    certificates are idempotent and **verifiable by code** (`verify_certificate`).
  - API: `GET /api/academy/courses|courses/{id}|courses/{id}/lessons/{lid}|progress/{learner}|verify/{code}`,
    `POST /api/academy/submit|certificate`
    ([academy_routes.py](aquaflow/backend/api/routes/academy_routes.py)), wired in main.py.
  - **Verification: 21/21** ([validate_training_academy.py](aquaflow/backend/validate_training_academy.py))
    + **10 pytest cases** ([test_training_academy.py](aquaflow/backend/tests/test_training_academy.py)) →
    backend pytest **339 passing** (was 329); the API was exercised end-to-end via TestClient (courses →
    lesson with answers hidden → submit → progress → certificate → verify valid); **`npm run build` succeeds**.


- **AQ-S4-004 Online License Portal — DONE on `main` (Stage 4).**
  - New backend [services/license_portal.py](aquaflow/backend/services/license_portal.py) — server-side
    multi-seat license accounts on top of the existing license engine.
  - **Online activation supported** — `activate(key, fingerprint)` binds a machine to a free seat and
    issues a **signed, fingerprint-bound license** (via `create_license`) that validates on that machine
    and is rejected elsewhere; re-activating the same machine is idempotent; activation is rejected once
    all seats are used.
  - **License transfer supported** — `transfer(key, from_fp, to_fp)` frees the source machine's seat,
    binds the destination, issues it a fresh license, and records the transfer history; transfer from an
    inactive or identical machine is rejected.
  - **Seat management supported** — `seats()` lists usage + active machines; `deactivate()` frees a seat;
    `add_seats()`/`set_seats()` grow/shrink the pool (never below the active-seat count). Accounts persist
    as one JSON file each.
  - API: `POST /api/portal/accounts|activate|deactivate|transfer|seats`, `GET /api/portal/accounts/{key}|seats/{key}`
    ([portal_routes.py](aquaflow/backend/api/routes/portal_routes.py)), wired in main.py.
  - **Verification: 21/21** ([validate_license_portal.py](aquaflow/backend/validate_license_portal.py))
    + **13 pytest cases** ([test_license_portal.py](aquaflow/backend/tests/test_license_portal.py)) →
    backend pytest **329 passing** (was 316); the API was exercised end-to-end via TestClient (activate,
    seat-limit 409, transfer, seat management). Backend-only change; `npm run build` not applicable.


- **AQ-S4-003 Usage Analytics Engine — DONE on `main` (Stage 4).**
  - New backend [services/analytics_engine.py](aquaflow/backend/services/analytics_engine.py).
  - **Anonymous usage collected** — `track()` one-way hashes the session id and sanitises properties
    (email/name/ip/path/license/… dropped; identifier values hashed) before appending an event;
    collection is **consent-gated** (persisted) and a no-op when disabled. The frontend
    [utils/analytics.js](aquaflow/frontend/src/utils/analytics.js) generates a random, non-identity
    session id and posts feature usage to `/api/analytics/track` (fire-and-forget, consent-aware),
    wired to record `app_open` (`main.jsx`) and panel opens (`TopBar`).
  - **Feature statistics collected** — `feature_stats()` gives per-feature count, unique sessions, and
    first/last seen, sorted by usage.
  - **Adoption metrics available** — `adoption_metrics()` gives total + active sessions (DAU/WAU/MAU
    windows measured back from the latest event), per-feature adoption rate (unique sessions using it /
    total), and the top features.
  - API: `POST /api/analytics/track|consent`, `GET /api/analytics/feature-stats|adoption|summary`
    ([analytics_routes.py](aquaflow/backend/api/routes/analytics_routes.py)), wired in main.py.
  - **Verification: 20/20** ([validate_analytics_engine.py](aquaflow/backend/validate_analytics_engine.py))
    + **8 pytest cases** ([test_analytics_engine.py](aquaflow/backend/tests/test_analytics_engine.py)) →
    backend pytest **316 passing** (was 308); **6 vitest cases**
    ([analytics.test.js](aquaflow/frontend/src/utils/__tests__/analytics.test.js)) → frontend vitest
    **148 passing** (was 142); **`npm run build` succeeds**.


- **AQ-S4-002 Crash Reporting System — DONE on `main` (Stage 4).**
  - New backend [services/crash_reporter.py](aquaflow/backend/services/crash_reporter.py).
  - **Automatic logs uploaded** — `CrashReporter.report()` builds a structured crash report with the
    recent log lines auto-attached, spools it, and uploads it via a pluggable transport (local sink by
    default); a failed upload stays in an **offline outbox** and `flush()` retries it. New frontend
    [utils/crashReporter.js](aquaflow/frontend/src/utils/crashReporter.js) installs global
    `window.onerror` / `unhandledrejection` handlers (wired in `main.jsx`) so uncaught UI errors are
    captured and POSTed to `/api/crash/report` automatically (with client-side dedupe).
  - **Crash fingerprints generated** — `crash_fingerprint()` hashes the exception type + the normalised
    traceback frames (paths → basenames, line numbers/addresses stripped), so the same bug shares one id
    across machines and minor code drift; `summary()` groups reports by fingerprint (recurring-crash view).
  - **Support reports generated** — `generate_support_report()` produces a readable report (system info,
    app version, fingerprint, traceback, recent logs, how-to-send instructions).
  - API: `POST /api/crash/report|flush`, `GET /api/crash/reports|summary|support/{id}`
    ([crash_routes.py](aquaflow/backend/api/routes/crash_routes.py)), wired in main.py.
  - **Verification: 19/19** ([validate_crash_reporter.py](aquaflow/backend/validate_crash_reporter.py)) +
    **11 pytest cases** ([test_crash_reporter.py](aquaflow/backend/tests/test_crash_reporter.py)) →
    backend pytest **308 passing** (was 297); **5 vitest cases**
    ([crashReporter.test.js](aquaflow/frontend/src/utils/__tests__/crashReporter.test.js)) → frontend
    vitest **142 passing** (was 137); **`npm run build` succeeds**.


- **AQ-S4-001 Installer Framework — DONE on `main` (Stage 4).**
  - New [services/installer.py](aquaflow/backend/services/installer.py) — the machine-facing lifecycle.
  - **One-click installation** — `InstallManager.install(root)` idempotently provisions the directory
    layout (config/data/logs/compiled/cache), writes a default config + an install manifest (install id,
    version, edition, timestamp), and verifies the result in a single call. A cross-platform
    [install.py](aquaflow/install.py) one-click installer runs provisioning → pip deps → frontend build.
  - **Auto updates supported** — semantic-version parse/compare, `check_for_update` against an update
    manifest (with mandatory-when-below-min-supported), and `apply_update` / `rollback` that record an
    update history and keep the app config version in sync.
  - **License activation supported** — `activate_license` wraps the existing license engine
    (hardware-fingerprint validation + cache); a signed key activates on the matching machine and is
    rejected (INVALID_HW) on another.
  - API: `GET /api/installer/version|activation`, `POST /api/installer/install|check-update|apply-update|activate`
    ([installer_routes.py](aquaflow/backend/api/routes/installer_routes.py)), wired in main.py.
  - **Verification: 28/28** ([validate_installer.py](aquaflow/backend/validate_installer.py)) + **15
    pytest cases** ([test_installer.py](aquaflow/backend/tests/test_installer.py)) → backend pytest now
    **297 passing** (was 282); the `install.py` one-click flow provisions a full install into a temp dir.
    Backend + install script; no frontend source changed, so `npm run build` not applicable.


- **AQ-S3-008 Environment and Material Library — DONE on `main` (Stage 3).**
  - New `src/environment/` library module ([index.js](aquaflow/frontend/src/environment/index.js)).
  - **20 environments included** — [environments.js](aquaflow/frontend/src/environment/environments.js)
    ships ENV001–ENV020 (urban plaza, hotel courtyard, public square, mall atrium, resort lagoon,
    desert, mountain, tropical, waterfront, civic plaza, studio black) each with the spec parameters
    (ambient lux, sun elevation/azimuth, sky turbidity, fog density, wind, temperature, humidity), all
    within the research ranges.
  - **20 materials included** — [materials.js](aquaflow/frontend/src/environment/materials.js) ships
    MAT001–MAT020 (stainless variants, powder-coated steel, aluminium, brass, bronze, granite, marble,
    concrete incl. wet, glass clear/frosted, water surface, pool tile) with the Three.js
    MeshPhysicalMaterial constants (roughness/metalness/ior/transmission/clearcoat/reflectivity);
    polished-stainless and water-surface match the spec exactly. `buildThreeMaterial` emits a renderer
    config.
  - **User customization supported** — [customLibrary.js](aquaflow/frontend/src/environment/customLibrary.js)
    saves/edits/deletes custom presets (localStorage with in-memory fallback), clamps values to the
    ranges, and enforces the **50 custom environment / 100 custom material** slot limits. New
    [EnvironmentMaterialPanel.jsx](aquaflow/frontend/src/components/panels/EnvironmentMaterialPanel.jsx)
    browses/edits/saves presets with a live PBR swatch, wired into `App.jsx` + the TopBar
    (Design → Environments & Materials).
  - Physics formulas ([formulas.js](aquaflow/frontend/src/environment/formulas.js)) — Fresnel/water
    reflection, wind-ripple amplitude, mist visibility, inverse-square attenuation, and the hard limits
    (wind 25 m/s cutoff, 8-surface reflection budget, HDR/texture resolutions, FPS targets).
  - **Verification: 18 vitest cases**
    ([materialLibrary.test.js](aquaflow/frontend/src/environment/__tests__/materialLibrary.test.js)) →
    frontend vitest now **137 passing** (was 119); **`npm run build` succeeds**. Frontend-only change.


- **AQ-X-015 Replace Old Hydraulic Engine — DONE on `main`.**
  - **geometry_service.py uses the new solver** — the old inline linear approximation
    (`turnover_rate_hint_hours = volume·1000 / (nozzles·5)`) is removed and replaced by a real
    hydraulic solve: `_solve_pool_hydraulics` builds a supply network (pump → manifold → per-nozzle
    demand branches) and solves it with [hydraulic_solver.solve_network](aquaflow/backend/services/hydraulic_solver.py),
    returning the real total design flow, a physically-correct pool turnover time, and the full solution
    (per-node pressure, per-pipe flow/velocity/head loss).
  - **phase9_routes.py uses the new solver** — the `/geometry/projects/{id}/export` endpoint now returns
    the real-solver hydraulics (via geometry_service), and a new `POST /geometry/hydraulics/solve`
    endpoint calls `solve_network` directly.
  - **Old incorrect hydraulic code removed** — the linear `len(nozzles)·5` turnover approximation is
    gone (only a docstring notes what it replaced).
  - **All existing tests still pass** — full backend pytest **282 passing** (unchanged; the acceptance's
    "108" baseline has since grown), no regressions from the replacement.
  - **New `validate_hydraulic` harness** — [validate_hydraulic.py](aquaflow/backend/validate_hydraulic.py)
    **18/18** cross-checks the solver's head loss against the **Hazen-Williams** (1.9017 m) and
    **Darcy-Weisbach** (1.6525 m) equations computed by hand, confirms geometry_service now returns a
    converged solver solution, and asserts the old approximation is gone. `validate_hydraulic_solver.py`
    still 26/26. Backend-only change; `npm run build` not applicable.


- **AQ-X-014 Backend API Frontend Integration — DONE on `main`.**
  - New shared [utils/apiClient.js](aquaflow/frontend/src/utils/apiClient.js) (`apiGet`/`apiPost`/
    `apiPostText`, error surfacing) behind three new panels wiring the built-but-unconnected engines to
    the UI.
  - **Engineering Tools** ([EngineeringToolsPanel.jsx](aquaflow/frontend/src/components/panels/EngineeringToolsPanel.jsx))
    — tabbed access to the hydraulic solver (`POST /api/hydraulics/solve`), pipe sizing
    (`/api/hydraulics/size` — the actual pipe-sizing endpoint), nozzle database (`GET /api/nozzles/models`
    + `POST /api/nozzles/query`), BOM generator (`POST /api/bom/generate` from the design fixtures),
    P&ID generator (`POST /api/pid/generate?format=svg`, rendered inline), energy model
    (`POST /api/energy/model`) and weather simulation (`POST /api/weather/simulate`).
  - **Mobile Monitoring** ([MobileMonitorPanel.jsx](aquaflow/frontend/src/components/panels/MobileMonitorPanel.jsx))
    — live snapshot + alerts with acknowledge (`GET /api/mobile/status|alerts`, `POST /api/mobile/alerts/ack`),
    polling every 4 s.
  - **Cloud Collaboration** ([CollaborationPanel.jsx](aquaflow/frontend/src/components/panels/CollaborationPanel.jsx))
    — open/join a shared document, apply a field edit, and view version/active-users/history
    (`/api/collab/open|join|edit`, `GET /api/collab/doc|users|history`).
  - All three wired into `App.jsx` + the TopBar (Design → Engineering Tools / Collaboration; Runtime →
    Mobile Monitoring).
  - **Verification:** every endpoint hit end-to-end with the exact panel payloads via FastAPI TestClient
    — hydraulics, pipe-sizing, nozzles, BOM, weather, energy, P&ID, mobile status/alerts/ack and collab
    all return 200; **4 vitest cases**
    ([apiClient.test.js](aquaflow/frontend/src/utils/__tests__/apiClient.test.js)) → frontend vitest
    **119 passing** (was 115); **`npm run build` succeeds**. Frontend-only change (backend pytest
    unaffected at 282).


- **AQ-X-013 Beat Detection Engine (recovery) — DONE on `main`.**
  - New [services/beat_detection.py](aquaflow/backend/services/beat_detection.py): a dependency-free
    (numpy-only) tempo/beat engine, independent of the heavy offline-only librosa path in the audio
    route.
  - **BPM detection works correctly** — an energy-flux onset envelope + weighted autocorrelation
    (octave-corrected toward the musical range via a log-tempo preference) estimates the tempo; verified
    against synthesised click tracks from 90–140 BPM (within ±2 BPM), with correct beat count/spacing and
    noise tolerance. A `generate_click_track` helper provides ground truth.
  - **Beat detection latency under 50 ms** — the streaming `LiveBeatDetector` processes one hop per call
    (default hop 512 @ 44.1 kHz ≈ 11.6 ms algorithmic latency) and reports each call's wall-clock time;
    steady-state per-frame processing is ~0.1 ms (median/p95 asserted < 50 ms).
  - **Works with live and recorded audio** — `detect_beats(samples, sr)` analyses a whole buffer;
    `LiveBeatDetector.push(frame)` handles a real-time stream frame by frame and locks onto the tempo
    (verified at 100 and 120 BPM).
  - API: `POST /api/beat/detect` (recorded buffer) and `GET /api/beat/demo` (self-test on a click track)
    ([beat_routes.py](aquaflow/backend/api/routes/beat_routes.py)), wired in main.py.
  - **Verification: 19/19** ([validate_beat_detection.py](aquaflow/backend/validate_beat_detection.py));
    **16 pytest cases** ([test_beat_detection.py](aquaflow/backend/tests/test_beat_detection.py)) →
    backend pytest now **282 passing** (was 266). Backend-only change; `npm run build` not applicable.


- **AQ-X-012 Wind Drift Calculation Engine (recovery) — DONE on `main`.**
  - New backend [services/wind_drift.py](aquaflow/backend/services/wind_drift.py) + mirrored frontend
    [weather/windDrift.js](aquaflow/frontend/src/weather/windDrift.js), building a safety layer on the
    AQ-S3-005 weather wind physics.
  - **Wind drift calculated from weather data** — per jet, drift = coupling · wind · flight-time (with a
    gust case), the downwind unit vector from the meteorological wind direction, and the landing +
    farthest-wet points.
  - **Safety zones updated in real-time** — `compute_safety_zones` recomputes each jet's wet zone
    (circle of splash radius around the drifted landing point) and the aggregate exclusion radius from
    the fountain centre on every weather change (pure O(n)); keep-clear and named-barrier breaches are
    detected with their overshoot.
  - **Operator warnings displayed** — `operator_warnings` emits severity-ranked warnings (keep-clear /
    barrier / gust breach, high & moderate wind); the new
    [WindDriftPanel.jsx](aquaflow/frontend/src/components/panels/WindDriftPanel.jsx) shows them live with
    a top-down exclusion-zone map and wind arrow, driven by live wind/keep-clear sliders, wired into
    `App.jsx` and the TopBar (Runtime → Wind Drift Safety).
  - API: `POST /api/wind/drift` ([wind_routes.py](aquaflow/backend/api/routes/wind_routes.py)), wired in
    main.py.
  - **Verification: backend 22/22** ([validate_wind_drift.py](aquaflow/backend/validate_wind_drift.py),
    every zone/warning cross-checked against hand physics) + **13 pytest cases**
    ([test_wind_drift.py](aquaflow/backend/tests/test_wind_drift.py)) → backend pytest **266 passing**
    (was 253); **13 vitest cases**
    ([windDrift.test.js](aquaflow/frontend/src/weather/__tests__/windDrift.test.js)) → frontend vitest
    **115 passing** (was 102); **`npm run build` succeeds**.


- **AQ-X-011 Real-Time Validation Display (recovery) — DONE on `main`.**
  - New pure engine [validation/liveValidation.js](aquaflow/frontend/src/validation/liveValidation.js):
    `validateSystem(state)` returns a prioritised list of errors/warnings from the current fixtures +
    optional live safety status — fixture identity (duplicate/missing id), value ranges (DMX
    channel 1–512, universe 0–32767, intensity 0–1), placement completeness, dependency-graph
    conflicts (address clash / cycle / SPOF / orphan, reusing AQ-X-008), and safety (E-stop, no-permit,
    hardware conflicts, PLC loss). Every result carries a **target fixture id** and the call measures its
    own `durationMs` / `withinLatencyBudget`.
  - **Real-time validation shown in UI** — new
    [RealtimeValidationPanel.jsx](aquaflow/frontend/src/components/panels/RealtimeValidationPanel.jsx)
    re-validates via `useMemo` on every fixture change (synchronous, no network) and lists results live
    with a status pill and a latency badge; wired into `App.jsx` and the TopBar (Runtime → Live
    Validation).
  - **Errors highlighted immediately** — each error is rendered red with its offending fixture id and is
    clickable to jump/select it; warnings amber. Updates instantly as the design changes.
  - **Performance within 100 ms latency** — validation is O(n) and local; a 500-fixture design validates
    well under budget (measured `durationMs` **and** wall-clock asserted < 100 ms in tests).
  - **Verification: 14 vitest cases**
    ([liveValidation.test.js](aquaflow/frontend/src/validation/__tests__/liveValidation.test.js)) →
    frontend vitest now **102 passing** (was 88); **`npm run build` succeeds**. Frontend-only change.


- **AQ-X-010 Engineering Package Export (recovery) — DONE on `main`.**
  - New [services/engineering_package.py](aquaflow/backend/services/engineering_package.py): the
    capstone that aggregates every engineering generator into one downloadable ZIP.
  - **Full engineering package exported** — `build_package(design)` returns a valid ZIP containing the
    CAD layout (DXF), Bill of Materials (XLSX, via the AQ-S2-009 generator), P&ID drawing (SVG, via the
    AQ-S2-007 generator), equipment dependency graph + hydraulic-solver results (JSON), a README, a
    cover-sheet PDF, and a manifest.
  - **All required documents included** — a fixed `REQUIRED_DOCUMENTS` set is always present; the
    manifest lists every document with its format, byte size and SHA-256, and reports `complete` /
    `missing_documents`. Each generator is wrapped so a bad input degrades gracefully without breaking
    the package.
  - **PDF and DXF formats supported** — a **dependency-free, hand-built PDF writer** (`build_pdf`)
    produces a valid cover sheet (%PDF header, uncompressed content stream, byte-accurate xref, trailer,
    %%EOF) alongside the R12 DXF layout; no reportlab/CAD engine required. Formats: pdf, dxf, xlsx, svg,
    json, txt.
  - API: `POST /api/engineering/package` (manifest JSON) and `POST /api/engineering/package.zip`
    (download) ([engineering_routes.py](aquaflow/backend/api/routes/engineering_routes.py)), wired in
    main.py.
  - **Verification: 26/26** ([validate_engineering_package.py](aquaflow/backend/validate_engineering_package.py));
    **14 pytest cases** ([test_engineering_package.py](aquaflow/backend/tests/test_engineering_package.py)) →
    backend pytest now **253 passing** (was 239). Backend-only change; `npm run build` not applicable.


- **AQ-X-009 CAD Layout Generator (recovery) — DONE on `main`.**
  - New [services/cad_layout.py](aquaflow/backend/services/cad_layout.py): exports a pool design to a
    dependency-free, standards-compliant **AutoCAD R12 (AC1009) ASCII DXF**.
  - **DXF/DWG export supported** — emits valid DXF (HEADER/TABLES/ENTITIES + EOF) with no external CAD
    engine; DXF is the vendor-neutral exchange format every DWG application (AutoCAD/BricsCAD/DraftSight)
    imports, so the payload documents DWG compatibility and serves the file as `.dxf`.
  - **Layout accurate to design** — fixture circles are centred on the exact design coordinates
    (metres), the pool boundary (rectangular/circular/elliptical/freeform) matches the pool parameters,
    pipework connects fixtures, an overall-width dimension is drawn, and `$INSUNITS` = metres.
  - **Layer structure correct** — a proper LAYER table (POOL_OUTLINE, WATER_SURFACE, NOZZLES, LIGHTS,
    PIPEWORK, EQUIPMENT, MEASUREMENTS, ANNOTATIONS) each with its ACI colour, and every entity assigned
    to the right layer by fixture type (nozzles→NOZZLES, lights→LIGHTS, pumps/valves→EQUIPMENT,
    labels→ANNOTATIONS, dimensions→MEASUREMENTS).
  - API: `POST /api/cad/layout` (JSON) and `POST /api/cad/layout.dxf` (file download)
    ([cad_routes.py](aquaflow/backend/api/routes/cad_routes.py)), wired in main.py.
  - **Verification: 26/26** ([validate_cad_layout.py](aquaflow/backend/validate_cad_layout.py) — the DXF
    is parsed back and every coordinate/layer checked); **21 pytest cases**
    ([test_cad_layout.py](aquaflow/backend/tests/test_cad_layout.py)) → backend pytest now
    **239 passing** (was 218). Backend-only change; `npm run build` not applicable.


- **AQ-X-008 Equipment Dependency Graph (recovery) — DONE on `main`.**
  - **Dependency graph generated from system data** — new
    [services/dependency_graph.py](aquaflow/backend/services/dependency_graph.py) and the mirrored
    frontend [dependency/dependencyGraph.js](aquaflow/frontend/src/dependency/dependencyGraph.js) turn
    designed fixtures into a directed graph: fixture / control-group / PLC-host / DMX-universe nodes,
    with `member_of`, `controlled_by` and explicit `depends_on` edges; nodes carry a `layer` for layout.
  - **Visual representation in UI** — new
    [DependencyGraphPanel.jsx](aquaflow/frontend/src/components/panels/DependencyGraphPanel.jsx) renders
    the graph as an SVG (nodes coloured by kind, edges by relationship, conflicts highlighted red) with
    a legend + conflict list, wired into `App.jsx` and the TopBar (Devices → Dependencies).
  - **Dependency conflicts flagged** — duplicate DMX/Modbus addresses (critical), dangling
    dependencies, circular dependencies (DFS, no false positives on a DAG), single points of failure
    (one controller ≥ N devices, warning), and orphaned equipment; a clean design flags nothing.
  - API: `POST /api/dependencies/graph`
    ([dependency_routes.py](aquaflow/backend/api/routes/dependency_routes.py)), wired in main.py.
  - **Verification: backend 17/17** ([validate_dependency_graph.py](aquaflow/backend/validate_dependency_graph.py))
    + **13 pytest cases** ([test_dependency_graph.py](aquaflow/backend/tests/test_dependency_graph.py)) →
    backend pytest **218 passing** (was 205); **14 vitest cases**
    ([dependencyGraph.test.js](aquaflow/frontend/src/dependency/__tests__/dependencyGraph.test.js)) →
    frontend vitest **88 passing** (was 74); **`npm run build` succeeds**.


- **AQ-X-007 Valve Authority Engine (recovery) — DONE on `main`.**
  - New [services/valve_authority.py](aquaflow/backend/services/valve_authority.py): control-valve
    authority for modulating flow control.
  - **Valve authority calculated correctly** — β = ΔP_valve(open)/(ΔP_valve+ΔP_rest) at design flow,
    the Kv relation Q=Kv·√(ΔP/SG) (both directions), authority classification (good ≥0.5 / acceptable
    ≥0.25 / poor), and the standard installed-characteristic distortion
    q(φ)=φ/√(β+(1−β)·φ²) with linear / equal-percentage / quick-opening inherent curves.
  - **Flow control recommendations generated** — `recommend` rates the authority, picks the inherent
    characteristic whose installed curve is closest to linear (equal-% for lower authority), flags an
    oversized valve, and computes the target Kv / valve ΔP to reach good authority.
  - **Integration with hydraulic solver verified** — `kv_to_minor_loss` converts a valve Kv into the
    solver's dimensionless minor-loss K, so a valve drops into a network as a pipe; `authority_from_network`
    runs [hydraulic_solver](aquaflow/backend/services/hydraulic_solver.py) and derives β from the solved
    head losses. Cross-checked: the solver's valve head loss equals the Kv formula at the solved flow
    (10.9383 m both ways), and a larger Kv correctly gives lower authority.
  - API: `POST /api/valves/authority`, `POST /api/valves/authority-network`
    ([valve_routes.py](aquaflow/backend/api/routes/valve_routes.py)), wired in main.py.
  - **Verification: 27/27** ([validate_valve_authority.py](aquaflow/backend/validate_valve_authority.py));
    **19 pytest cases** ([test_valve_authority.py](aquaflow/backend/tests/test_valve_authority.py)) →
    backend pytest now **205 passing** (was 186). Backend-only change; `npm run build` not applicable.


- **AQ-X-006 Pump Curve Engine (recovery) — DONE on `main`.**
  - New [services/pump_curve.py](aquaflow/backend/services/pump_curve.py): proper centrifugal-pump
    hydraulics (SI units) — a real advance over the linear approximations flagged in the known issues.
  - **Pump curve data integrated** — `PumpCurve.from_points` least-squares fits manufacturer H–Q (and
    optional efficiency) points to a quadratic characteristic H(Q)=c0+c1·Q+c2·Q²; a built-in
    `PUMP_CATALOG` (small/medium/large fountain pumps) ships real H–Q data; `flow_at_head` inverts the
    curve; `max_flow`/`shutoff_head` derived.
  - **Operating point calculation correct** — `operating_point` finds the true intersection of the
    pump curve and the system curve (H_sys=static+k·Q²) by a robust bracketed root find, returns the
    duty flow/head with hydraulic + shaft power and efficiency, and reports no-duty when the pump can't
    overcome the static head. Cross-checked against hand-solved algebra (Q=0.1 m³/s, H=40 m).
  - **Multiple pump configurations supported** — `PumpSystem` handles pumps in **parallel** (flows add
    at equal head, split reported per pump) and **series** (heads add at equal flow), and `at_speed`
    scales a curve by the **affinity laws** (Q∝N, H∝N², P∝N³).
  - API: `GET /api/pumps/catalog`, `POST /api/pumps/operating-point`
    ([pump_routes.py](aquaflow/backend/api/routes/pump_routes.py)), wired in main.py.
  - **Verification: 23/23** ([validate_pump_curve.py](aquaflow/backend/validate_pump_curve.py), every
    duty point cross-checked against algebra); **17 pytest cases**
    ([test_pump_curve.py](aquaflow/backend/tests/test_pump_curve.py)) → backend pytest now
    **186 passing** (was 169). Backend-only change; `npm run build` not applicable.


- **AQ-X-005 Fault Alerting and Maintenance Log (recovery) — DONE on `main`.**
  - New [services/fault_alerting.py](aquaflow/backend/services/fault_alerting.py): the authoritative,
    stateful fault-alert engine on top of the mobile monitor's alert *derivation*.
  - **Fault alerts trigger correctly** — `raise_fault`/`clear_fault`/`acknowledge` manage a
    de-duplicated store (re-raises count occurrences and bump severity; a cleared alert reopens), and
    `ingest_status` folds the live safety-kernel conditions (via the shared `evaluate_alerts`) so real
    faults raise alerts and resolved conditions clear.
  - **Maintenance log persists** — a `MaintenanceLog` appends every raise/recur/acknowledge/clear/
    escalation plus explicit maintenance actions (component, performed-by, downtime, notes) to a JSON
    file on disk that reloads on startup, so the history survives a restart.
  - **Alert escalation** — an unacknowledged alert escalates through tiers over time
    (operator → supervisor after 60 s → on-call after 300 s, which forces critical), and a persistently
    recurring fault escalates on occurrence count; acknowledging freezes escalation. Escalation events
    are logged. Clock-injectable (`now` passed in) so escalation is deterministic.
  - API: `GET /api/faults/alerts|summary|maintenance-log`, `POST /api/faults/raise|ingest|
    maintenance-log`, `POST /api/faults/{code}/acknowledge|clear`
    ([fault_routes.py](aquaflow/backend/api/routes/fault_routes.py)), wired in main.py.
  - **Verification: 20/20** ([validate_fault_alerting.py](aquaflow/backend/validate_fault_alerting.py));
    **11 pytest cases** ([test_fault_alerting.py](aquaflow/backend/tests/test_fault_alerting.py)) →
    backend pytest now **169 passing** (was 158). Backend-only change; `npm run build` not applicable.


- **AQ-X-004 Cue Stack and Scene Recall (recovery) — DONE on `main`.**
  - New [services/cue_engine.py](aquaflow/backend/services/cue_engine.py): the theatrical playback
    model on top of the timeline — `Scene` (a named snapshot of per-target levels), `Cue` (a numbered
    step: scene + fade time), `CueStack` (ordered cues + live playhead + crossfade engine), and
    `CueStackManager` (many independent stacks).
  - **Cue stack saves and recalls correctly** — GO / GO-TO / BACK / RELEASE drive the playhead; when a
    fade completes the output equals the target scene exactly (`recalled_values`). Everything
    round-trips through `to_dict`/`from_dict` for persistence (cues, scenes, numbers, fade times).
  - **Scene transitions smooth** — `crossfade` interpolates every target between the current look and
    the cue's scene (targets present on only one side fade to/from 0, so nothing snaps); linear +
    smoothstep/ease-in/ease-out curves, exact endpoints and midpoint, verified monotonic.
  - **Multiple cue stacks supported** — the manager holds any number of named stacks that run
    independently (a GO on one never affects another); the whole manager round-trips too.
  - Clock-injectable (every time-dependent call takes an explicit `now`) so fades are deterministic
    and unit-testable without sleeping. A `scene_values_from_commands` helper captures a live look
    from emitted output.
  - API: `POST/GET /api/cues/stacks`, `POST /api/cues/stacks/{id}/cues|go|go-to|back|release`,
    `GET /api/cues/stacks/{id}/output` ([cue_routes.py](aquaflow/backend/api/routes/cue_routes.py)),
    wired in main.py.
  - **Verification: 20/20** ([validate_cue_engine.py](aquaflow/backend/validate_cue_engine.py));
    **14 pytest cases** ([test_cue_engine.py](aquaflow/backend/tests/test_cue_engine.py)) → backend
    pytest now **158 passing** (was 144). Backend-only change; `npm run build` not applicable.


- **AQ-X-003 Compile and Deploy Bundle (recovery) — DONE on `main`.**
  - **luxshow_compiler produces a valid bundle** — new `load_luxshow`
    ([luxshow_compiler.py](aquaflow/backend/services/luxshow_compiler.py)) opens and VERIFIES a
    `.luxshow`: ZIP integrity, all required members present, and every manifest checksum matching the
    SHA-256 of the member it covers (tampering/corruption is rejected before a show reaches hardware).
    **Bug fixed:** on Windows the packager wrote bundle files with `\n`→`\r\n` translation while the
    checksums were computed on the `\n` strings, so every Windows-compiled bundle failed its own
    checksum. Files are now written with `newline=""` so on-disk bytes match the hashed content.
  - **runtime_exporter works end-to-end** — export → `persist_compiled_artifacts` → reload
    (`load_bundle_manifest`/`load_bundle_artifact`) → verify internal consistency: canonical
    `compile.validated`, the deployment-bundle checksum equals the canonical signature, and the
    persisted `RuntimeSession` revalidates against its contract.
  - **On-site playback verified** — new [services/deploy_verifier.py](aquaflow/backend/services/deploy_verifier.py)
    adapts a compiled bundle (`bundle_to_playable_show`, ms→seconds) and runs it on the real
    `ShowEngine` (load→play→tick→stop): the playhead advances, timeline clips are emitted, and the
    pump clip reaches the output at intensity 0.8.
  - API: `GET /api/deploy/verify` (full compile→export→playback report with `deploy_ready`),
    `POST /api/deploy/verify-bundle` ([deploy_routes.py](aquaflow/backend/api/routes/deploy_routes.py)),
    wired in main.py.
  - **Verification: 17/17** ([validate_deploy_bundle.py](aquaflow/backend/validate_deploy_bundle.py),
    `deploy_ready: True`, incl. a tamper-detection check); **8 pytest cases**
    ([test_deploy_bundle.py](aquaflow/backend/tests/test_deploy_bundle.py)) → backend pytest now
    **144 passing** (was 136). Backend-only change; `npm run build` not applicable.


- **AQ-X-002 Hardware Output Verification (CRITICAL) — DONE on `main`.**
  - New [services/hardware_verifier.py](aquaflow/backend/services/hardware_verifier.py): a
    `VirtualDMXNode` — a real UDP receiver on 127.0.0.1 that stands in for a DMX/Art-Net/sACN
    fixture node — plus a verification engine that drives the production drivers and decodes the
    frames that actually leave the socket.
  - **DMX + Art-Net output verified** — commanded channels arrive intact and decode to spec, incl.
    15-bit universes (> 255) surviving the net/sub/low split. New `parse_artdmx`/`extract_artnet_dmx`
    ([artnet_driver.py](aquaflow/backend/protocols/artnet_driver.py)) round-trip `build_artdmx`.
  - **Art-Net + sACN output verified** — `parse_sacn_packet`
    ([sacn_driver.py](aquaflow/backend/protocols/sacn_driver.py)) round-trips `build_sacn_packet`;
    E1.31 frames verified on the wire via unicast loopback.
  - **Safety gate tested on hardware** — routed a real lighting command through the ProtocolBus
    output-path gate to a loopback node: no permit ⇒ **all** emitted channels are zero, permit ⇒ the
    commanded value reaches the wire. This surfaced and fixed a real safety bug — the gate scaled the
    master/dimmer but not the R/G/B colour channels, so a fixture with no dimmer channel would still
    emit light without a permit. Colour channels are now scaled by the gated intensity
    ([protocol_bus.py](aquaflow/backend/engine/protocol_bus.py)).
  - **Output timing verified within spec** — the transmit cadence stays within the Art-Net 44 Hz
    ceiling and respects the ~22.7 ms DMX512 physical frame floor (`analyze_timing`).
  - API: `GET /api/hardware/verify` (runs the suite, returns a `deployment_ready` report),
    `GET /api/hardware/spec` ([hardware_routes.py](aquaflow/backend/api/routes/hardware_routes.py)),
    wired in main.py.
  - **Verification: 20/20** ([validate_hardware_output.py](aquaflow/backend/validate_hardware_output.py),
    `deployment_ready: True`, 5/5 live loopback checks pass); **19 pytest cases**
    ([test_hardware_output.py](aquaflow/backend/tests/test_hardware_output.py)) → backend pytest now
    **136 passing** (was 117). Backend-only change; `npm run build` not applicable.


- **AQ-X-001 Automatic DMX Address Assignment (recovery) — DONE on `main`.**
  - New [services/dmx_assigner.py](aquaflow/backend/services/dmx_assigner.py): the conflict-free DMX
    allocator that turns a set of fixtures into concrete (universe, channel) addresses.
  - **Auto-assignment for all fixture types** — a profile/type → channel-width map (`channels_for`)
    sizes dimmers, RGB/RGBW/RGBA, moving heads, lasers, fog/haze, pixel bars, etc.; unknown fixtures
    fall back through a type-token guess to a safe default of 1.
  - **Conflict-free allocation** — a channel-occupancy grid reserves every used slot, unlocked
    fixtures are first-fit packed into the free gaps, universes roll at 512, and no two fixtures ever
    share a channel; genuine overlaps are reported rather than silently overwritten.
  - **Manual override** — any fixture with an explicit universe+channel (or `locked`) keeps its
    address; everything else packs *around* it. This closes the prior gap where
    `DeviceRegistry.auto_assign_dmx` packed from channel 1 and could land on top of a manually-pinned
    fixture. `auto_assign_dmx` now reserves already-registered DMX devices before packing, so the
    fixture-bridge path is conflict-free with manual addresses.
  - API: `POST /api/dmx/auto-assign`, `GET /api/dmx/profiles`
    ([dmx_routes.py](aquaflow/backend/api/routes/dmx_routes.py)), wired in main.py.
  - **Verification: 24/24** ([validate_dmx_assigner.py](aquaflow/backend/validate_dmx_assigner.py));
    **9 pytest cases** ([test_dmx_assigner.py](aquaflow/backend/tests/test_dmx_assigner.py)) →
    backend pytest now **117 passing**. Backend-only change; `npm run build` not applicable.


- **AQ-S3-010 Cloud Collaboration System — DONE on `main` (Stage 3).**
  - New [services/collaboration.py](aquaflow/backend/services/collaboration.py): shared show documents
    with optimistic concurrency (`CollabDocument` + `CollaborationHub`).
  - **Multi-user editing** — users join with presence + cursors; each edit is a dot-path field patch
    applied against the base version the user last saw; concurrent edits to different fields merge.
  - **Version history** — every applied change creates an immutable version (author, ts, message,
    snapshot, changed paths); inspect any version and `revert` to it (itself a new version).
  - **Conflict resolution** — three-way, field-level merge: patches to fields nobody else changed
    since base auto-merge; a field changed to a different value returns a conflict (base/mine/theirs);
    same-value edits are idempotent; `resolve_conflicts` force-applies the chosen values. Partial
    merges apply the clean fields and conflict only the rest.
  - API: `POST /api/collab/open|join|leave|cursor|edit|resolve|revert`, `GET /doc|history|users/{id}`
    ([collab_routes.py](aquaflow/backend/api/routes/collab_routes.py)), wired in main.py.
  - **Verification: 18/18** ([validate_collaboration.py](aquaflow/backend/validate_collaboration.py));
    **9 pytest cases** ([test_collaboration.py](aquaflow/backend/tests/test_collaboration.py)) → backend pytest now **108 passing**.

- **AQ-S3-009 Mobile Monitoring App — DONE on `main` (Stage 3).**
  - New [services/mobile_monitor.py](aquaflow/backend/services/mobile_monitor.py): turns the operator
    status into a phone-friendly monitoring feed, raises alerts, and gates remote commands.
  - **Live monitoring** — `build_snapshot(status)` condenses safety/transport/engine into a compact
    payload (health = estop/critical/warning/live/idle, playing, progress %, permit, fault count,
    per-subsystem enables, PLC online).
  - **Alerts** — `evaluate_alerts` derives prioritized alerts (E-stop, critical faults, hardware
    conflicts → critical; PLC comm loss → warning) and an `AlertManager` de-duplicates by code,
    tracks acknowledge, clears resolved conditions, and sorts critical-first.
  - **Remote control** — `validate_remote_command(cmd, status)` only allows commands the safety
    state permits (E-stop/stop always allowed; play blocked on hardware conflict / no permit / E-stop,
    tying into AQ-S1-003 + AQ-S1-007).
  - API: `GET /api/mobile/status|alerts`, `POST /api/mobile/command|alerts/ack`
    ([mobile_routes.py](aquaflow/backend/api/routes/mobile_routes.py)), wired in main.py; commands
    dispatch to the live safety/transport singletons.
  - **Verification: 25/25** ([validate_mobile_monitor.py](aquaflow/backend/validate_mobile_monitor.py));
    **7 pytest cases** ([test_mobile_monitor.py](aquaflow/backend/tests/test_mobile_monitor.py)) → backend pytest now **99 passing**.

- **AQ-S3-007 4K Video Export Engine — DONE on `main` (Stage 3).**
  - New testable engine [frontend/src/video/videoExport.js](aquaflow/frontend/src/video/videoExport.js)
    — pure, framework-agnostic export config + A/V sync:
    - **4K supported** — resolution presets incl. 4K UHD (3840×2160), `is4K`, custom `{w,h}`.
    - **60 FPS supported** — framerate presets (24/30/60), `frameCount`/`frameDurationMs`, and a
      resolution×fps bitrate estimate; `buildExportConfig` carries fps + bitrate + frame count.
    - **Audio synchronized** — `audioVideoSync` (A/V offset, in-tolerance flag, correction, latency)
      and `combineStreams` to mux a canvas video stream with an audio stream; MIME selection.
  - Wired into [FountainScene_v6.js](aquaflow/frontend/src/components/preview/FountainScene_v6.js):
    `startRecording({resolution,fps,audioStream})` renders at the export resolution (true 4K), sets
    fps + bitrate + MIME, and muxes audio; restores the preview size on stop. PreviewPanel adds
    resolution + fps selectors on the record button.
  - **Verification: 15 vitest cases**
    ([videoExport.test.js](aquaflow/frontend/src/video/__tests__/videoExport.test.js)) → frontend
    vitest now **74 passing**; `npm run build` clean.

- **AQ-S3-006 VR Walkthrough Mode — DONE on `main` (Stage 3).**
  - New testable engine [frontend/src/walkthrough/](aquaflow/frontend/src/walkthrough) — pure,
    framework-agnostic:
    - **Navigation supported** — `navigation.js`: first-person movement (`firstPersonStep` with
      heading + bounds clamp), waypoint-path interpolation for tours, look-at yaw, `NAV_MODES`.
    - **VR mode supported** — `vrMode.js`: WebXR capability detection (`isVRSupported`) + immersive-vr
      session options; `FountainScene` gained `renderer.xr.enabled`, `supportsVR()`, `enterVR()`,
      `exitVR()` (real WebXR session, headset-driven camera).
    - **Client presentation mode supported** — `presentationMode.js`: a scripted, auto-advancing,
      captioned cinematic tour (`DEFAULT_TOUR`, `tourStepAt`, looped). `FountainScene.startPresentation`
      cycles cinematic cameras + captions; PreviewPanel adds Present (fullscreen + caption overlay) and
      Enter-VR buttons.
  - Wired into [FountainScene_v6.js](aquaflow/frontend/src/components/preview/FountainScene_v6.js) and
    [PreviewPanel_v5.jsx](aquaflow/frontend/src/components/preview/PreviewPanel_v5.jsx).
  - **Verification: 19 vitest cases**
    ([walkthrough.test.js](aquaflow/frontend/src/walkthrough/__tests__/walkthrough.test.js)) →
    frontend vitest now **59 passing**; `npm run build` clean.

- **AQ-S3-005 Weather Simulation Engine — DONE on `main` (Stage 3).**
  - New [services/weather_engine.py](aquaflow/backend/services/weather_engine.py): computes the three
    weather effects on an outdoor show from ambient conditions.
  - **Wind simulated** — wind vector (from-direction → blows-toward), per-jet horizontal drift over
    flight time (`drift = coupling·wind·2√(2h/g)`), downwind landing offset, growing splash radius,
    gust drift, and a wind advisory.
  - **Evaporation estimated** — standard mass-transfer Θ model `E = (25+19v)·A·(x_s−x_air)` with
    Tetens saturation pressure + humidity ratios; reported as kg/h, L/day, and mm/day (verified
    ~0.3–0.6 kg/m²/h, zero at saturation).
  - **Visibility impact calculated** — Koschmieder visual range `V = 3.912/β` (β from condition +
    humidity + fountain spray) plus a show-clarity score from contrast transmission over the viewing
    distance (excellent on a clear night, poor in fog), and a show-suitability advisory.
  - API: `POST /api/weather/simulate` ([weather_routes.py](aquaflow/backend/api/routes/weather_routes.py)),
    wired in main.py.
  - **Verification: 25/25** ([validate_weather_engine.py](aquaflow/backend/validate_weather_engine.py))
    vs independent hand calcs; **11 pytest cases**
    ([test_weather_engine.py](aquaflow/backend/tests/test_weather_engine.py)) → backend pytest now **92 passing**.

- **AQ-S3-004 Photorealistic Rendering Engine — DONE on `main` (Stage 3).**
  - New testable engine under [frontend/src/rendering/](aquaflow/frontend/src/rendering) — pure,
    framework-agnostic, and the single source of truth for the 3D preview:
    - **Water physics rendered** — `waterPhysics.js`: projectile droplet trajectories (`dropletPosition`,
      `simulateJet`), apex height, time-of-flight, launch velocity from jet height. The scene's
      `GPUParticleSystem` gravity is now sourced from the engine (`RE_GRAVITY`).
    - **Reflections rendered** — `reflections.js`: water-surface mirror matrix + `reflectPoint`, and
      Schlick **Fresnel** reflectance (near-mirror at grazing angles, ~2% looking straight down).
    - **Night scenes supported** — `sceneModes.js`: day/dusk/night/arena presets (dark sky, low
      ambient, starfield, stronger bloom/fixture-glow for night); `FountainScene.ENVIRONMENTS` is now
      sourced from the engine.
    - `index.js`: `buildRenderConfig()` aggregates scene mode + reflection + per-jet water physics
      into one renderer-agnostic config.
  - Wired into [FountainScene_v6.js](aquaflow/frontend/src/components/preview/FountainScene_v6.js)
    (imports `ENVIRONMENTS` + `GRAVITY` from the engine).
  - **Verification: 16 vitest cases**
    ([renderingEngine.test.js](aquaflow/frontend/src/rendering/__tests__/renderingEngine.test.js)) vs
    hand calcs → frontend vitest now **40 passing**; `npm run build` clean (116 modules).

- **AQ-S3-003 AI Choreography Engine — DONE on `main` (Stage 3).**
  - New [services/choreography_engine.py](aquaflow/backend/services/choreography_engine.py): builds a
    full show timeline from a prompt + the *designed fixtures*, and revises an existing show from a
    follow-up prompt.
  - **Full timelines generated** — multi-track (pump/lighting + requested effects) over a mood-shaped
    arc; pump track covers the whole duration; output loads into a real `ShowEngine` and plays.
  - **Fixture constraints respected** — only choreographs track types with fixtures present (a prompt
    asking for fire with no flame fixture is skipped + warned); clip intensity clamped to each
    fixture's `maxIntensity`; flame bursts never exceed the hardware max on-time (`FLAME_MAX_ON_TIME`,
    with cooldown gaps).
  - **Prompt revisions supported** — `revise_show` applies calmer/energetic intensity scaling,
    add/remove effect tracks (honouring fixtures — can't add a laser with no laser fixture), and
    tempo changes, with a revision history.
  - API: `POST /api/choreography/generate` + `/revise`
    ([choreography_routes.py](aquaflow/backend/api/routes/choreography_routes.py)), wired in main.py.
  - **Verification: 22/22** ([validate_choreography_engine.py](aquaflow/backend/validate_choreography_engine.py))
    incl. real ShowEngine playback; **8 pytest cases**
    ([test_choreography_engine.py](aquaflow/backend/tests/test_choreography_engine.py)) → backend pytest now **81 passing**.

- **AQ-S3-001 AI Show Generator — DONE on `main` (Stage 3).**
  - New [services/ai_show_generator.py](aquaflow/backend/services/ai_show_generator.py): interprets a
    natural-language prompt into a `ShowIntent` (mood, energy, tempo, duration, effects, palette,
    name) and generates a timeline over a mood-shaped energy arc.
  - **Supports text prompts** — extracts effects (flame/fog/laser/lighting/water incl. negation like
    "no fire"), explicit BPM/duration, and a show name from free text; deterministic (seeded).
  - **Supports mood descriptions** — a mood lexicon maps phrases ("serene zen" → calm, "high-energy
    party" → energetic, "romantic wedding" → romantic, "epic cinematic" → dramatic, mysterious,
    patriotic); mood sets energy, tempo, palette, and effect emphasis.
  - **Generates playable timelines** — output is the canonical show payload (`{show, timelineTracks}`)
    that **loads into a real `ShowEngine` and drives clips during playback** (proven in the harness).
  - API: `POST /api/ai-show/generate` + `/interpret`, `GET /api/ai-show/moods`
    ([ai_show_routes.py](aquaflow/backend/api/routes/ai_show_routes.py)), wired in main.py.
  - **Verification: 22/22** ([validate_ai_show_generator.py](aquaflow/backend/validate_ai_show_generator.py))
    incl. a real ShowEngine load→play→tick; **7 pytest cases**
    ([test_ai_show_generator.py](aquaflow/backend/tests/test_ai_show_generator.py)) → backend pytest now **73 passing**.

- **AQ-S2-013 Energy Consumption Modelling — DONE on `main` (Stage 2).**
  - New [services/energy_model.py](aquaflow/backend/services/energy_model.py): builds a load model
    (each load has power, schedule/duty or a 24-h profile) and evaluates it against a tariff.
  - **kWh calculated** — per-load and total daily/monthly/annual energy (`E = P·hours·duty`, or
    `P·Σprofile`).
  - **Annual operating cost generated** — energy charge + demand charge (peak·$/kW/mo·12) +
    standing charge, plus annual CO₂.
  - **Peak demand calculated** — maximum *coincident* load across the 24-h day: overlapping loads
    sum, non-coincident profiles take the max (not the sum); optional simultaneity factor. Also
    reports connected load, load factor, diversity factor.
  - Pulls loads straight from fixture `electrical.powerW` (AQ-S2-011) via `model_from_fixtures`.
    API: `POST /api/energy/model` and `/from-fixtures`
    ([energy_routes.py](aquaflow/backend/api/routes/energy_routes.py)), wired in main.py.
  - **Verification: 17/17** ([validate_energy_model.py](aquaflow/backend/validate_energy_model.py))
    against independent hand-calcs; **8 pytest cases**
    ([test_energy_model.py](aquaflow/backend/tests/test_energy_model.py)) → backend pytest now **66 passing**.

- **AQ-S2-011 Fixture Library Expansion — DONE on `main` (Stage 2).**
  - Deterministic generator [tools/generate_fixture_library.py](aquaflow/tools/generate_fixture_library.py)
    emits **524 fixtures** across 16 categories (jets/nozzles, lights, pumps, valves, flame, fog,
    laser, sensors, controls, power, filtration, air, water treatment, effects, motion, safety) to
    [fixture_library_expanded.json](aquaflow/frontend/src/data/fixture_library_expanded.json).
  - **Minimum 500 fixtures** — merged `FIXTURE_LIBRARY` (curated + generated) = **596**
    ([fixtureLibrary.js](aquaflow/frontend/src/data/fixtureLibrary.js) normalizes both sets).
  - **Hydraulic metadata** on every fixture (flow, pressure, jet height, nozzle dia, connection
    size, K factor Q=K√P) and **electrical metadata** on every fixture (voltage, power, computed
    current, phase, control protocol, DMX channels, IP rating).
  - **Verification: 7/7** ([tools/validate_fixture_library.py](aquaflow/tools/validate_fixture_library.py))
    + **7 vitest cases** ([data/__tests__/fixtureLibrary.test.js](aquaflow/frontend/src/data/__tests__/fixtureLibrary.test.js))
    → frontend vitest now **24 passing**; production build clean.

- **AQ-S2-009 Automatic BOM Generator — DONE on `main` (Stage 2).**
  - New [services/bom_generator.py](aquaflow/backend/services/bom_generator.py): rolls a design
    (equipment, pipes, nozzles, valves, fittings, instruments — or a hydraulic network) into a
    costed bill of materials.
  - **Quantities generated automatically** — identical items counted, pipe runs summed by
    diameter/material, nozzles grouped by model.
  - **Supplier references supported** — each line enriched with manufacturer / part number /
    supplier / unit cost from [data/parts_catalog.json](aquaflow/backend/data/parts_catalog.json)
    + the nozzle DB; per-line and category cost roll-ups.
  - **Excel export supported** — a **self-contained minimal XLSX writer** (zip of OOXML, no runtime
    dependency) plus CSV/JSON; the `.xlsx` reads back cleanly in openpyxl (independent verifier).
  - API: `POST /api/bom/generate` and `/from-network` (`?format=json|csv|xlsx`, xlsx downloads)
    ([bom_routes.py](aquaflow/backend/api/routes/bom_routes.py)), wired in main.py.
  - **Verification: 19/19** ([validate_bom_generator.py](aquaflow/backend/validate_bom_generator.py))
    incl. openpyxl read-back and hand-calc totals; **8 pytest cases**
    ([test_bom_generator.py](aquaflow/backend/tests/test_bom_generator.py)) → backend pytest now **58 passing**.

- **AQ-S2-007 Automatic P&ID Generator — DONE on `main` (Stage 2).**
  - New [services/pid_generator.py](aquaflow/backend/services/pid_generator.py): builds a printable
    P&ID from an equipment model or straight from a hydraulic network.
  - **Generates ISA symbols automatically** — each equipment/instrument type maps to a standard
    ISA-5.1 symbol (centrifugal pump, valve bow-tie, vessel/reservoir, nozzle, instrument balloons
    PT/FT/LT/…) with no manual drawing; type aliases normalized automatically.
  - **Produces printable output** — well-formed **SVG** (validated as XML) with drawing border +
    title block, plus a **print-ready HTML** wrapper (`@page` A3, `@media print`, `window.print()`).
  - **Supports revision tracking** — auto-incrementing revisions (0,1,2 or A,B,C), a revision-history
    table, and the current revision stamped into the title block.
  - API: `POST /api/pid/generate` and `/from-network` (`?format=json|svg|html`)
    ([pid_routes.py](aquaflow/backend/api/routes/pid_routes.py)), wired in main.py.
  - **Verification: 25/25** ([validate_pid_generator.py](aquaflow/backend/validate_pid_generator.py))
    (XML-parsed structure checks); **7 pytest cases**
    ([test_pid_generator.py](aquaflow/backend/tests/test_pid_generator.py)) → backend pytest now **50 passing**.

- **AQ-S2-005 Nozzle Performance Database — DONE on `main` (Stage 2).**
  - New [services/nozzle_database.py](aquaflow/backend/services/nozzle_database.py): nozzle models
    keyed by manufacturer catalog, built on the orifice law **Q = K·√P**.
  - **Stores K factors** (explicit, or least-squares-derived from a catalog curve).
  - **Pressure-flow interpolation** across tabulated manufacturer points in the **sqrt(P) domain**
    (exact for an ideal nozzle), with a self-consistent forward/inverse round-trip and jet-height
    interpolation.
  - **Manufacturer catalogs** — multiple catalogs loadable from JSON; seed catalogs in
    [data/nozzle_catalogs.json](aquaflow/backend/data/nozzle_catalogs.json) (AquaFlow Standard + OASE).
  - API: `GET /api/nozzles/manufacturers|models|models/{id}`, `POST /api/nozzles/query|catalog`
    ([nozzles_routes.py](aquaflow/backend/api/routes/nozzles_routes.py)), wired in main.py.
  - **Verification: 18/18** ([validate_nozzle_database.py](aquaflow/backend/validate_nozzle_database.py))
    against independent Q=K√P + interpolation hand-calcs; **9 pytest cases**
    ([test_nozzle_database.py](aquaflow/backend/tests/test_nozzle_database.py)) → backend pytest now **43 passing**.

- **AQ-S2-003 Pipe Sizing Engine — DONE on `main` (Stage 2).**
  - New [services/pipe_sizing.py](aquaflow/backend/services/pipe_sizing.py): velocity-based sizing
    (`v = Q/A`) against a configurable [v_min, v_max, v_target] band and a standard DN catalog.
  - **Suggests optimal diameter** — rounds the target-velocity diameter up to the next standard
    size (velocity lands at/just below v_target, with head-loss margin).
  - **Detects undersized** (v > v_max) and **oversized** (v < v_min) pipes, each with a suggested
    replacement size and a clear message; limits fully configurable.
  - Integrates with the hydraulic solver: `size_network()` solves for flows (AQ-S2-001) then sizes
    every pipe. API: `POST /api/hydraulics/size` and `/size-network`
    ([hydraulics_routes.py](aquaflow/backend/api/routes/hydraulics_routes.py)).
  - **Verification: 18/18** ([validate_pipe_sizing.py](aquaflow/backend/validate_pipe_sizing.py))
    against independent velocity hand-calcs; **8 pytest cases**
    ([test_pipe_sizing.py](aquaflow/backend/tests/test_pipe_sizing.py)) → backend pytest now **34 passing**.

- **AQ-S2-001 Hydraulic Network Solver — DONE on `main` (Stage 2).**
  - New [services/hydraulic_solver.py](aquaflow/backend/services/hydraulic_solver.py): steady-state
    pipe-network solver via the **Global Gradient Algorithm** (Todini-Pilati, the EPANET method) —
    a Newton-Raphson solve of the coupled energy+continuity system on the weighted graph Laplacian,
    so branched (tree), looped, and closed-loop recirculating topologies are handled uniformly.
  - Computes **flow at every pipe/node** (mass conserved at every node) and **head/pressure at every
    node** (reported in m, kPa, bar). Hazen-Williams (default) and Darcy-Weisbach head-loss models,
    optional minor losses; topology auto-classified (independent loops via circuit rank).
  - API: `POST /api/hydraulics/solve` ([hydraulics_routes.py](aquaflow/backend/api/routes/hydraulics_routes.py)),
    wired in [main.py](aquaflow/backend/main.py).
  - **Verification: 26/26** ([validate_hydraulic_solver.py](aquaflow/backend/validate_hydraulic_solver.py)) —
    each scenario checked against an independent hand calc + conservation laws (series, branched tree,
    symmetric loop even-split, asymmetric loop analytic split under Darcy, pump recirculation loop).
    Also **7 pytest cases** ([test_hydraulic_solver.py](aquaflow/backend/tests/test_hydraulic_solver.py))
    folded into the suite → backend pytest now **26 passing**.

## Prior (Stage 1)
- **AQ-S1-009 Automated test harness — DONE on `main`.**
  - **Backend pytest suite** (`backend/tests/`, config [pytest.ini](aquaflow/backend/pytest.ini)) —
    schema/runtime contracts (aqua↔canonical round-trip, `RuntimeSession`/
    `RuntimeCommand`), fixture→registry routing + conflict flagging, output-path safety gate,
    and an **end-to-end playback smoke test** ([test_e2e_playback_smoke.py](aquaflow/backend/tests/test_e2e_playback_smoke.py))
    driving the real `ShowEngine` load→play→tick→stop with a capturing bus.
  - **Frontend vitest suite** (`src/utils/__tests__/`, config [vitest.config.js](aquaflow/frontend/vitest.config.js)) —
    **17 passing**: the fixture-type **resolver** and the runtime-signal **projection**
    (`deriveRuntimeSignals`).
  - Test deps added to [requirements.txt](aquaflow/backend/requirements.txt) (pytest, httpx) and
    `package.json` (vitest); `.venv`/`.pytest_cache`/coverage gitignored; how-to in
    [TESTING.md](aquaflow/TESTING.md).

- **AQ-S1-007 Safety limits in output path — DONE on `main`.**
  - `ProtocolBus._route_command` now routes every command through `_safety_gate()`,
    the single choke point before hardware emit
    ([protocol_bus.py](aquaflow/backend/engine/protocol_bus.py)).
  - **Per-fixture intensity clamped:** per-fixture ceilings (`set_fixture_limit`) plus a
    global cap are applied and clamped to [0,1]; caps are carried from designed fixtures'
    `maxIntensity` in `apply_show_payload` ([app_state.py](aquaflow/backend/app_state.py)).
  - **Flame duration enforced at hardware level:** `_enforce_flame_duration` cuts a flame
    off after `FLAME_MAX_DURATION` (3 s) of continuous on-time and latches it off until the
    show drops it to zero / a command gap ends the burst — independent of the safety kernel.
  - **Safety kernel active during all output:** the bus is wired to the kernel at startup
    ([main.py](aquaflow/backend/main.py)); no master permit → all output zeroed, and each
    per-subsystem enable (pump/valve/flame/laser/fog/lighting) gates its emits.
  - **Validation harness: 15 / 15 PASS** ([validate_safety_output_limits.py](aquaflow/backend/validate_safety_output_limits.py)).

- **AQ-S1-005 Multi-universe + audio end-to-end — DONE on `main`.**
  - Art-Net `ArtNetDriver` no longer wraps universes at `% 4`; buffers are allocated
    on demand across the full 15-bit space (0–32767), with out-of-range frames rejected
    ([protocol_bus.py:37](aquaflow/backend/engine/protocol_bus.py#L37)).
  - Audio route hardened so the **real** librosa/numpy path is actually taken:
    tempo unwrapped for numpy 2.x (`np.atleast_1d(tempo)[0]`), profile normalizers
    guarded against divide-by-zero, and section segmentation isolated so a
    sklearn/segmentation hiccup can no longer discard real BPM/beats
    ([audio.py](aquaflow/backend/api/routes/audio.py)).
  - numpy 2.4.5 / librosa 0.11.0 / soundfile / scikit-learn 1.8.0 all present and exercised.
  - **Validation harness: 18 / 18 PASS** ([validate_multiuniverse_audio.py](aquaflow/backend/validate_multiuniverse_audio.py)) — 8 live universes with no aliasing + a generated 120 BPM click track analysed to real beats (confidence 0.92, BPM ≈ 117).

- **AQ-S1-003 Hardware conflict detection — DONE on `main`.**
  - `ShowEngine.get_hardware_conflicts()` derives duplicate/overflow addresses from the
    DeviceRegistry validation computed at show-apply time
    ([show_engine.py:161](aquaflow/backend/engine/show_engine.py#L161)).
  - `ShowEngine.play()` is now a pre-flight gate: it refuses to start and returns `False`
    when conflicts exist, setting a clear operator error in `last_error`
    ([show_engine.py:181](aquaflow/backend/engine/show_engine.py#L181)).
  - `get_state()` exposes `hardware_conflicts` + `error`; `load_show()` clears the block for a fresh show.
  - `main.py` WS `play` handler and `scheduler_start_show` broadcast the error and abort when blocked.
  - `/operator/status` returns an explicit `hardware_conflicts` list
    ([phase7_routes.py:184](aquaflow/backend/api/routes/phase7_routes.py#L184)).
  - Operator panel shows a red **HARDWARE ADDRESS CONFLICT — SHOW BLOCKED** banner and
    disables PLAY while conflicts exist
    ([OperatorPanel.jsx](aquaflow/frontend/src/components/panels/OperatorPanel.jsx)).
  - **Validation harness: 9 / 9 PASS** ([validate_hardware_conflict.py](aquaflow/backend/validate_hardware_conflict.py)); AQ-S1-001 harness still 21 / 21; frontend build clean.

- **AQ-S1-001 Backend fixture-aware architecture — verified DONE on `main` (commit `118ba6e`).**
  - `show_engine.get_snapshot()` carries `fixtures` + `groups` + `deviceRegistry` summary
    ([show_engine.py:492-494](aquaflow/backend/engine/show_engine.py#L492)).
  - `protocol_bus.configure_from_fixtures()` populates `_fixture_registers` from the designed
    fixtures, and `_route_command` routes Modbus to those first
    ([protocol_bus.py:292](aquaflow/backend/engine/protocol_bus.py#L292),
    [:394](aquaflow/backend/engine/protocol_bus.py#L394)).
  - `apply_show_payload` builds a `DeviceRegistry` via the new
    `services/fixture_registry_bridge.py` and hands it to the bus, so a designed show reaches
    real hardware addresses.
  - **Validation harness: 21 / 21 PASS** ([validate_fixture_aware.py](aquaflow/backend/validate_fixture_aware.py)).

## Prior sessions (recap)
- 2026-07-02: full setup — repo, Claude Code, 3 bug fixes, codebase audit (33%),
  AI Command Hub v2.9 (8 tabs, 129 tasks, DeepSeek Forex math framework, auto-report bridge).
- Detailed engineering audit preserved in [aquaflow/docs/AUDIT_20260702.md](aquaflow/docs/AUDIT_20260702.md).
- Chief Architect roadmap preserved in [aquaflow/docs/MASTER_ROADMAP_ChatGPT_v1.0.txt](aquaflow/docs/MASTER_ROADMAP_ChatGPT_v1.0.txt).

## Next session starts with
**AQ-S3-003 (next Stage 3 item) or AQ-S2-002 — Pump curve import & duty-point (Stage 2).**
AQ-S2-002 depends on AQ-S2-001 (done).
Acceptance: imports manufacturer pump curves · auto-calculates duty point · flags off-curve
operation. The hydraulic solver's system head (from
[hydraulic_solver.py](aquaflow/backend/services/hydraulic_solver.py)) provides the system curve
to intersect with the pump curve for the duty point. The pipe sizing engine (AQ-S2-003) sizes the
network, and the nozzle database (AQ-S2-005) provides nozzle Q=K√P demands feeding the system curve.

Also still open in Stage 1: **AQ-S1-002 — Automatic DMX address assignment** (foundation exists in
`fixture_registry_bridge.build_registry_from_fixtures()`; extends into the UI + WS surface).

## Standing workflow
Defined in [CLAUDE.md](CLAUDE.md): update `CURRENT_STATUS.md`, write
`session-report.json` (in the hub's bridge folder), commit, push — every session end.
