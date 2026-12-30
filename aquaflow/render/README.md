# AquaFlow Render

A separate Windows program that turns an AquaFlow project into realistic night (and day) pictures and films.
It opens the same `.aquapkg` / `.aqua` files as the Studio and plays the same show code, so the
water does what the Studio and the PLC do. It cannot edit a show.

## Use

1. Open a project (button, drop, or the file as a program argument).
2. Choose the view: the show's camera track, a saved view, or a free view (drag, right-drag, wheel).
3. Set light and water with the sliders. 100 % is the look tuned against the reference films.
   *Wet ground* (0 to 100 %) makes the paving look as after rain: dark, glossy, with puddles that mirror the show.
   *Swing nozzles → Falling water* (shown when the project has 1D/2D/3D swing nozzles): keep what the
   project sets per nozzle, show or hide it on all of them, or choose group by group. Hidden water
   vanishes just past the top of its arc, so nothing rains back through the moving jets.
4. *Save still…* or *Render video…* (MP4, 24 / 30 / 60 frames per second, with the project's song).
   *Film as*: a film file, or an *image sequence* (one numbered PNG per frame in a folder, with the song as WAV).
   *Render all views…*: one still of every saved view, into a folder. See *Camera and output* below.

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

`kind` can also be `still` with `t` (seconds), `sequence` (`out` is a folder: numbered PNG frames, continued when the
job is started again) or `views` (`out` is a folder: one still of every saved view at `t`). `motionBlur` (default
true) and `shutter` (degrees, default 180) are the camera motion blur of a film. `view` names a saved view (a
script's or one saved in the Studio); `look` overrides the values
of `LOOK` in `src/engine/engine.js` (`"look": { "sky": "sunny" }` for daylight, `"look": { "dof": true, "focus": 12, "aperture": 2 }` for depth of field, see below). `fallingWater` is `"project"` (default), `"show"`, `"hide"`, or per
group or nozzle: `{ "Dancers": "hide", "dance-5": "show" }` (a nozzle wins over its group).

## Camera and output

- **Depth of field** (*Camera → Depth of field*; look keys `dof`, `focus`, `aperture`; off by default, and off a
  picture is exactly as before). *Focus (m)* is the distance from the camera to what is sharp; empty means the point
  the camera looks at. *Focus here* then a click in the picture sets it to what is there: a wall, the ground, or a
  running jet (the nearest jet whose stem passes within 2.5 % of the picture's height of the click wins over what
  stands behind it). *Blur* is how far a far-away light spreads, in % of the picture's width (1 % gentle, 3 %
  strong): the blur disc of a point at distance d is `width × blur × |1 − focus / d|` pixels across, whatever the
  lens angle, so a point at half the focus distance is as soft as the far background and nearer ones softer.
  How (`src/engine/lens.js`): each sub-frame looks through another place of the lens opening (the eye moves, the
  view is sheared so the focus plane stays on its pixels: a thin lens), and the sub-frames are doubled:

  | Quality | Samples per frame | with depth of field |
  |---|---|---|
  | Draft | 4 | 8 |
  | Good | 10 | 21 |
  | Final | 24 | 48 |

  So a frame takes about twice as long. To make the blur smooth at these counts, each sub-frame's solid scene
  (everything in the depth picture) is spread over the small patch its lens place stands for (`LENS_FILL_FRAG`,
  by its own depth; sharp things are untouched, a blurred thing in front spreads over what is behind it, not the
  other way), and every water drop looks through its own point of that patch (`uLens` in `waterShader.js`). The
  moving preview has one sample and stays sharp; the blur shows when the picture stands still.
- **Focus per camera key**: a key of the Studio's camera track may carry `focus` (m) and `aperture` (%, the same
  unit; the key inspector's *Focus* and *Blur*). They glide from key to key as the lens angle does (the key's
  ease), so the focus can be pulled during a film. A key without `focus` focuses on the point it looks at; a key
  without `aperture` uses the Render's *Blur* (between a key that has one and a key that has none it fades over).
  Keys win over the *Focus (m)* field. Depth of field itself is switched on in the Render (or `look.dof`).
- **Camera motion blur** (*Output → Camera motion blur*, on by default; job: `motionBlur`, `shutter`): in a film
  each sub-frame takes the camera track at another moment of the shutter, so a moving camera blurs the whole
  picture. *Shutter* is the angle: 180° is open for half the frame's time (1/60 s at 30 frames per second), 90°,
  270° and 360° are there too. The shutter closes at the frame's own time, where the water's streaks end; the
  water keeps its own streaks of 1/48 s. A cut in the camera track is never blurred across. Only the show's
  camera track moves: a free or saved view is not blurred, and stills never are.
- **Films cannot be lost** (desktop program): *Render video…* asks for the file first and writes the film into it
  while it renders (a fragmented MP4, pushed to the disk every few seconds, a key frame every second). Whatever
  ends the render, the film up to its last full second is in the file and plays. *Stop rendering* closes it into
  a proper film of what was rendered (the song cut to that length). At the end, and after a stop, the file is
  rewritten as a standard MP4 without encoding again (films over 1.2 GB stay fragmented: they play, but some
  editing programs do not open them). In a browser the film is held in memory as before, and stopping loses it.
- **Image sequence** (*Film as → Image sequence (PNG)*, desktop program; job `kind: "sequence"`): choose a folder;
  every frame is written as `<project>_00000.png`, `_00001.png`, … as soon as it is rendered (whole files only: a
  frame that is there is complete), then the song as `<project>_audio.wav` and a `_README.txt` with the ffmpeg
  line that joins them. `<project>_sequence.json` records what the frames were rendered with. Rendering into
  the same folder again with the same project file, size, rate, range, quality, view, look and shutter continues
  after the last finished frame (the unbroken run from frame 0); with other settings the program asks before it
  renders over the frames. A continued frame is the same picture as in one go: every frame depends only on its time.
- **Saved views**: the *View* list shows the views a design script wrote (`renderStudio.views`) and the views saved
  in the Studio (`render.cameraViews`; `src/camera.js savedViews`), and a job's `view` finds both by name or id.
  *Render all views…* (job `kind: "views"`) renders one still of each at the chosen size and quality, at the time
  shown, into a folder: `<project>_<view>.png`.
- The desktop program writes only into a file or folder chosen in its dialogs or named as a job's `out`
  (`desktop/main.cjs`).

## How it works

- **Water** (`src/engine/waterShader.js`): 100,000 to 400,000 particles per sample. Each one finds out
  when it left its nozzle, reads how open the nozzle was and where it pointed at that moment, and flies
  from there. Classes: stem, loose drops, mist, flame. Nothing is stored between frames, so any frame
  can be rendered alone. A swing nozzle (1D, 2D, 3D) with `engineering.fallingWater: "hide"` (Studio:
  *Falling water: Hide*) loses its water within about 0.35 s past the top of the arc: no water falls
  back through the moving jets, and none lands.
- **Light** (`siteShaders.js`): every lamp and every lit jet lights the site, with screen-space shadows
  (design lights: shadow maps, below) and glow in the damp air. Lamps under water light the pool from below.
- **Design lights** (the Studio's lighting tool; a light fixture with `engineering.lumens`,
  `engineering.lightKind` or a valid `engineering.photometry`) are drawn in real units, with the maths of `frontend/src/engineering/lightDesign.js`:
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
- **Measured lights (IES / LDT)**: a design light whose fixture carries `engineering.photometry` (an IES LM-63 or
  EULUMDAT file as the Studio stores it, `frontend/src/engineering/photometry.js`) shines with that file's
  distribution instead of the elliptical beam. Its parts carry the resampled profile (`profileOf`) and
  `cd = file peak × lumens / file flux` (`lumens` defaults to the file's flux, `engineering.lumens` scales it;
  `dimmer` as above). The engine packs one block of 33 × 64 half floats per distinct profile (up to 64) into a
  profile atlas (`engine/lightMaps.js profileAtlas`); such a light is type 3 in the light table, and `beamOf()`
  reads its slot with linear filtering exactly as `profileFactor` does, for the surface light and the glow in
  the air, including light behind the fixture. A file that does not parse lights as a plain beam.
- **Projectors** (projection mapping; `lightKind: "projector"`, type `light_video_projector_*`, a light for Render
  even though the fixture library does not file it as lighting): one spot whose beam is the picture's rectangle,
  `tanA = 1 / (2 · throwRatio)` across `right`, `tanB = tanA / aspect` along `up = cross(right, dir)`, all of its
  lumens (ANSI) inside it: `cd = lumens / rectSolidAngle` (`lightDesign.emittersOf`). In the light table it is
  type 4; `picOf()` colours its light by the picture's texel at `uv = q · 0.5 + 0.5`,
  `q = (a / (c · tanA), b / (c · tanB))`, upright, as the Studio's surface light does: a white pixel gets the full
  light. Its beam in the haze takes the picture's colours too, and it has a shadow tile of exactly its rectangle.
  The picture is `engineering.projection.mediaId`; without one the Studio's test chart (dark ground, 32 px grid,
  circle, centre cross) is projected. Pictures go into one 2048² media atlas (`src/media.js`; 1 picture: the whole
  atlas, up to 4: 1024² each, up to 16: 512² each, stretched to the rectangle). `scene.mediaFor(mediaId, t)` finds
  them (see *Media* below). A video shows its frame at the frame's show time (looping); a picture is drawn once.
  A missing picture projects the test chart and adds a warning.
- **Media** (`src/media.js`): the Studio's media library lists a project's photos and videos in
  `engineering.media_library` (`{ id: "media:<uuid>", name, kind: "image" | "video", mime, width, height,
  duration }`); a package carries their bytes as asset-manifest entries (role `media`, source `library`,
  `locator { mediaId }`) at `assets/<id sanitised>--<name sanitised>` (often without a file extension: the kind or
  mime says what it is). `mediaCatalog(raw)` reads that and `createMediaResolver({ catalog })` loads a media id
  from it: a picture decoded once, a video seeked to the time asked. An older project that names a file in the
  package (`flag.png`) still works: the file name is the fallback. Projectors and LED screens share the resolver.
- **LED screens** (`engineering.media_surfaces`, the Studio's `engineering/mediaSurfaces.js`; `src/screens.js`):
  flat, curved, corner wrap, folding, column and free-outline screens on the buildings, of LED cabinets,
  see-through mesh or LED line bars. Each is drawn from `screenGeometry`: the face, and the back box with its
  frame (cabinets) or rails (mesh, bars) and the brackets to the wall (`mountOffsetM`), a site material of
  `frameColor` that takes light and casts design-light shadows. The face (`LED_VERT` / `LED_FRAG`) writes the
  G-buffer: a dark glossy surface (2 % albedo) whose emission is the content at the screen's luminance,
  `brightnessNits × 0.01` render units, the units of the design lights (a 450 cd/m² screen is as bright as a
  white wall under 1400 lx). The content is a test pattern (the Studio's grid, colour bars, grey ramp, checker,
  black), a colour or a picture or video of the media library, placed by `contentTransform` (fit, span over the
  whole face or each panel, offset, scale, rotation, tile), switched by its cues at show time (`contentAt`), a
  video at its time in the media (`mediaTimeAt`: start, speed, in and out, loop, black before the start). Then,
  as the Studio draws it: display gamma, white point (`whiteRgb`), black level `1 / contrast`, brightness falling
  with the viewing angle across and up the face (`viewFalloff`). Up close the round LEDs (`pixelPitchMm`,
  `ledFill`, as bright as the face's luminance over their share) and the cabinet seams show, each LED showing
  the content at its centre, and cabinets differ by ±1.5 %; where an LED cell is under a pixel the face averages
  to the plain content (no moiré). Mesh strips and line bars (`barDir`, `barWidthMm`, `barGapMm`) have real gaps
  you see the wall through; where they are finer than a pixel, a pixel keeps the face in the share of its
  sub-frames the LEDs cover (stratified), so the average is the see-through face. `brightnessNits` is the
  luminance averaged over the whole face, so the strips shine brighter by 1 / coverage.

  So a screen at its kind's default luminance (900–1200 cd/m²) shows its colours through the film, only its face
  gets a shoulder (`screens.js faceShoulder`, the same in `LED_FRAG`): on the brightest channel, unchanged up to
  1 render unit (100 cd/m²), then a logarithmic roll (slope 1 at the knee) to 2 (the film's near-white) at the
  kind's `maxNits`; the colour is scaled, not mixed, so hue and saturation stay, and only above 0.9 of `maxNits`
  does it go toward white (full white still clips white). The G-buffer keeps the true luminance: the glare (bloom,
  wide glow) and the haze come from it, and the screen lights the scene with it. The face is drawn a second time
  after each sub-frame into a target of what the shoulder takes off (`engine.ledFix`), which the film adds before
  its curve; dots and strips the camera resolves count in the shoulder, gaps averaged by the sub-frames after it.

  Their light: each screen is cut into at most 16 patches (`screenLightSamples`, about 2 m) that light the scene
  as Lambertian area lights (light type 5: `cos` about the patch's normal, nothing behind it), of the content's
  mean colour over the patch (from a 32 × 18 copy of the picture, through gamma, white point and black level) ×
  `brightnessNits × area × 0.01`. A patch of area A lights with `E = I·cos·cosθ / (d² + A/π)` (its size² = A/π,
  as the Studio): exact on the axis of a disk of that area, never above π·L, so a screen standing on the ground
  puts no hot spot at its foot; far away it is `screenIlluminanceAt` (lux) × 0.01. Its halo in the haze uses the
  same offset. They reach to where a white
  patch gives 0.3 lx (at most 80 m), have screen-space shadows marched toward a point spread over the patch
  (soft over the sub-frames), and a soft halo in the haze. A video's patches change colour with its frames.
- **Shadows of design lights**: every design light gets a shadow map, one tile per fixture (a bar's parts share
  one from its centre), brightest first, in one 2048² float atlas (`engine/lightMaps.js planShadowTiles`,
  `engine.js _shadowMaps`). A tile holds the distance from the light to the nearest solid surface (site models,
  environment meshes, the design ground; not water surfaces, jets, mist, particles or glass, i.e. materials
  named glass/glazing, transmissive, or transparent below 70 % opacity without a texture; cut-out textures keep
  their holes), seen through a camera at the light along its aim: x = right, y = cross(right, dir), the whole
  beam out to its soft edge or, for a measured light, every direction with more than 2 % of its peak, at most
  75° from the axis; near 0.25 m, so the fixture's own housing casts nothing. Surfaces test it with a bias and a
  normal offset that grow with the texel size at that distance, and the glow in the air tests it at each of its
  20 steps, so a building in a beam cuts it into light shafts. The glow of a design light marches only the part of
  the view ray inside its beam's pyramid (types 2 and 4) and spaces its steps evenly in the angle seen from the
  light (equiangular sampling), so even a 250 m reach gives a smooth beam. A point outside the tile's camera is lit. The
  maps are drawn when the scene, the quality's tile size or a light's position or aim changes (a moving head in
  a film), not every frame. Lamps, old spots and design lights without a tile keep the screen-space march.

  | Quality | Shadow maps |
  |---|---|
  | Live | none (the preview; design lights unshadowed, as before) |
  | Draft | 256² tiles (up to 64 lights), one tap |
  | Good, Final | 512² tiles for up to 16 lights, 256² for up to 64; 2×2 filtered taps on surfaces |
- **Height of a light**: `z + mountHeightM` (default 0.15), except `placedOn: "object"`, where the Studio writes
  the same height to both: it is used once.
- **Materials of a model** (`surfaceOf` in `engine.js`, `SURFACE` in `siteShaders.js`): a model's own colour,
  picture, bump (normal) map, roughness, metal share, roughness/metal picture, occlusion picture and glow are
  read as the file gives them (glTF metal/roughness). Roughness decides how sharp a highlight and a mirror
  image are; a metal takes its mirror colour from its own colour and loses its matt share. Pictures are
  filtered at up to 8× anisotropy so paving stays sharp at a low angle.
- **Mirror images on stone, metal and glass** (`MIRROR`, `REFL_FRAG`): every surface smoother than roughness
  0.55 mirrors the scene, more at a glancing angle (Fresnel), sharp when polished and blurred when satin. Level
  ground between 0.7 m below and 3 m above the pool's water level reads the same mirrored view as the pool, so
  a polished plaza shows the jets, the lights and the LED screens upside down as real stone does. Everything
  else (walls, balls, raised decks) follows a ray through the finished picture (`ssr` steps per quality) and
  falls back to the sky and the ground's light when the ray leaves the picture.
- **Glass** (`GLASS_FRAG`): a see-through material that is smooth, or has glTF transmission, or is named glass,
  is drawn after the scene in two steps: it tints what is behind it, then adds its mirror image (4 % head on,
  rising to a full mirror at a glancing angle). Glass casts no shadow. Other see-through materials (fabric,
  fences, leaves with a soft edge) are drawn as a fine stipple that the frame's samples average out.
- **Wet ground** (look value `wet`, 0–1; slider *Wet ground*): the level ground after rain. The stone turns
  darker and glossy, low spots fill up to puddles that are flat mirrors, and the show's lights and screens
  stretch over the paving. Water, lava and screens are left alone.
- **Pool**: wind waves by FFT, a mirrored scene, and slope statistics for waves finer than a pixel.
  Every pool stands at its own water level (`basins[i].waterLevel`). The largest is the mirror; water at
  other levels finds its reflections in the picture itself (screen-space).
- **Wave pool** (a basin with `use: "wave"` or "wave" in its name): a swell from the machine end toward the beach
  (`waves: {heightM, periodS, dir}`, plan degrees, 90 = +y; the wavelength from the depth `params.deep`), its
  slopes growing and its crests steepening as the water shoals, breaking into white lace near the beach (engine `swellOf`).
- **Terrain** (a site model with `landscape.kind: "terrain"`, Studio Water park page): it is the ground, so a
  blank site draws no grey plane through its valleys. Roads, paths, car parks, beds and hedges are site models too.
- **Walk through** (checkbox): explore at eye height (1.65 m). W A S D or the arrows walk, Shift runs, drag to look
  round, the wheel takes steps. The walker follows the ground and steps up to 0.45 m; walls, pool edges and equipment
  stop it (`src/walk.js`).
- **Rivers, falls, water walls** (`src/waterFeatures.js`): see *Water features* below. Running water
  carries its waves and foam with the current; falls are sheets thrown from the lip at the speed the flow
  gives them (or at their own `speed`: a spout, a fall thrown further), smooth at the lip and white with air
  lower down; they stir the water where they land. A fall with `steps` is a cascade: one fall per step.
- **Stones in the water** (`_contact` in `engine.js`, `CONTACT_*` in `siteShaders.js`): wherever a model's stone, rock,
  pier or bank breaks a water surface (a river, a pool, a plunge pool), the water meets it: a collar of froth hugging it, a
  bow wave heaped on the side the current comes from, and behind it a wake of white streaks and standing waves, longer the
  faster the river runs (1.2 m + 2.6 m per m/s). In still water only a thin lapping collar. The stone is dark and glossy
  under the water and a hand's width above it. Nothing has to be marked: the engine finds, once a scene, every face within
  0.2 m below and 1.6 m above the water there, seen from above at about 4.5 cm a texel (6 cm on a site wider than 90 m).
- **Clear water** (`_contact` bed map, `BED_*` and `POOL_FRAG` in `siteShaders.js`): a river, and a pool without fountain jets
  in it (a natural pool, the plunge pool of a fall; a pool can choose with `basin.clearWater: true/false`), is seen through
  wherever the model has a bed under it (up to 12 m down). The bed is drawn and lit like the rest of the site; the water looks
  down at it through its waves (bent by refraction), dims and tints it by the water the light crosses down and back
  (`look.absorb`, per metre, red first), adds the light the water itself scatters (`look.scatter`) and, under a strong sun,
  moving caustics on the bed (`look.caustics`, 0 = none). The bed is wet at any depth. A fountain's pool keeps its show look.
- **White water of a river**: froth carried by the current (flow-mapped, it never smears), dense where the water is torn up
  (below a step or a fall, against a stone and behind it), a few rafts on calm stretches, thin lines along fast water. A bank
  along the current gets hardly any collar and no wake; only what stands across the current leaves one.
- **Falls**: the water comes over the lip as a glassy tongue (longer over a low step) that mirrors the sky, then breaks white;
  a wide fall (over 5 m) comes over in columns with rock between them, a "rain" fall more so. By day the white water and the
  spray are lit by the whole sky, not only the site light.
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
- **Jets** (Water section, `look.jetLook`): `natural` (drops and spray, the default), `real` (Real water: a full jet that
  roughens, tears into spray at a ragged top and rains back down, slowed by the air to a steady speed; `flyReal` in
  `waterShader.js`, 3.5 times the stem particles, shared by height; the Studio look draws it as natural water) or `smooth` (Clean water: one unbroken
  stream per jet, a bright cord that turns grainy and opens into a soft plume; no loose drops or spray, and it ends at the
  top, so nothing falls back). `look.jetWidth` (0.5–6) is its thickness, `look.mist` 0 leaves out the fog. The Studio look
  reads the same settings. The jets are lit by their lamps only: light inside the cord fades on the way up, the spray shows what
  the beam reaches, and the side away from the lamp is shaded. The shape and the lighting are in `frontend/src/engineering/waterGrain.js`, shared by both.
- **Water on the slides**: every slide of the water play catalogue (its trough, `play slide`) carries a sheet of water
  in its bottom (`play slide water`, `frontend/src/components/preview/playFeatures.js slideWaterGeometry`): the slide's
  colour, lighter and polished. A project runs it downhill with `props.waterFlow = { amount, speed, materials:
  ["play slide water"] }` on the slide's site model (the Splash Park example does: speed 3): darker, glossy streaks that
  move down the slide, as on any model that carries water.
- **Water hits objects** (Water section, `look.collide`, on by default): water stops where it meets a model (play
  equipment, parasols, shade sails, people, slides, caps) and splashes there; water that strikes something from below
  runs a little along it and drips down. Every frame `engine._colMap` looks at the solid models from straight above
  (five depth-peeling passes and the lowest point, 2048² over the site) and packs each texel into up to three solid
  intervals (`COL_PACK_FRAG`: surfaces closer than 6 cm are one slab, a slab with an odd number of surfaces pairs with
  the next one below, so a parasol over a floor jet leaves the air between them open and a post is solid from cap to
  foot). Each drop, stream and spray (`COLLIDE` in `waterShader.js`) tests its flight in 10 steps and 4 halvings. A step
  that leaves the body the water starts in (the cover plate of a floor jet) is no hit. Only jets with a model's box
  within reach do it, so a fountain without models costs nothing extra; a park with many models renders about 1.7 times
  slower. Off: the water passes through everything, as before. The Studio look does the same on the CPU
  (`frontend/src/components/preview/waterCollision.js`, a top-down field of the models rebuilt when they change).
- A Studio that does not know the `renderStudio` block or water features drops them when it saves the project.
  Site model props are kept by every Studio, so a copy in any site model's `props.renderStudio` and
  `props.waterFeatures` is read when the project's own are missing. Design scripts should write both.
- A model material with glTF `extras.aquaflowFilm` (a see-through running-water film made for the Studio's 3D
  view, see `frontend/scripts/afar_water_film.py`) is left out here: this engine draws that water itself.
- The window title shows the version ("AquaFlow Render 1.9.10"), so the copy on another PC can be checked.
- A surface lying within 3 cm of the main pool's water level is left out of the mirrored view: it would hide everything the
  water reflects.
- **Water play equipment** (splash pads, tipping buckets, rotating sprays): a site model with `props.playFeature`
  (`{ item, colors?, power? }`, items in `frontend/src/engineering/waterPark/catalog.js`) is built from its catalogue
  parts; each of its water outlets is a play fixture (`engineering.playOutlets`, made by `playFixtures`) whose drops leave
  from their place on the body and fly until they land. Buckets tip and spinners turn with the show (`layer.playLevel`).
  A bucket pours a thick gush (outlet `rad` 6 cm, three times the particles); a curtain runs in fat ribbons.
- **Daylight on the water:** with a sky preset the sun lights every jet, mist and drop where nothing shades it (the
  sun's shadow map): most strongly with the sun behind the water, a few drops flash, and mist opposite the sun shows a
  faint rainbow. Night shows are unchanged.
- A ground surface may be wet (`site_surfaces[].wet` 0..1, a splash pad): darker and glossy, it mirrors the sky.
- A pool's `holes` are islands: fixtures there stand on the ground, not on the water level.
- A fall under 20 L/s per metre is a thin veil and only lightly stirs the water where it lands.

## Rivers and planted sites (1.9.9)

A site model (`.glb`) can bring its own river, solved over its real stones:

- **Water**: a mesh whose material has `extras.aquaflowRiver` (`{ "ripples": 0..2 }`, long ripple lines of a thin sheet) with the vertex
  attributes `_FLOW` (velocity x, z in m/s; depth in m) and `_FOAM` (white water, turbulence, metres across, metres down the stream).
  Drawn by `src/riverMesh.js`: ripples ride with the current, clear water over the bed, reflections, threads and froth where it falls.
- **Wet stone**: vertex attribute `_WET` (0..1) on any solid mesh. Dark, richer in colour and glossy at the waterline.
- **Stone without stretched pictures**: material `extras.aquaflowTri` (`{ "tile": metres, "moss": 0..1 }`) lays the pictures on in world space.
- **Leaves**: material `extras.aquaflowLeaf: true`. Sunlight comes through them instead of leaving their back black.
- With a river in the project the sun's shadow map follows the camera (90 m round it), so stones keep fine shadows.

The Gefersa scripts in `../frontend/scripts` (`gefersa_*.py`, `build-gefersa.mjs`) make all of these from a client's model.
The flow is for looks: it is not a hydraulic design.

Large planted sites (`src/cull.js`): instanced plants are cut into patches; patches and meshes outside the view are not drawn, and patches whose plants are
under 14 pixels tall draw only a share of them. Shadow maps always get every plant.

A project without any show clips (a river or a site alone) plays to the last key of its camera track (since 1.9.10; before, 1 s).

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

The Studio's **Import 3D model…** and **Import a folder…** (site models, also by dropping files or a folder on
the library) take GLB/glTF (also packed with Draco, meshopt or KTX2), FBX (with embedded pictures), OBJ + MTL
(also the PBR lines `Pr`, `Pm`, `Ke`, `norm`, `map_Pr`, `map_Pm`), DAE, 3DS, 3DM (Rhino), KMZ, WRL, LWO, AMF,
STL, PLY, 3MF, USDZ, or a ZIP with the model and its pictures. Program files that cannot be read (SketchUp,
3ds Max, Blender, Revit, Cinema 4D and others) get a message that names the export to use.

- **Materials**: colour, picture, normal or bump, roughness, metal, occlusion, glow, cut-outs (leaves) and glass
  come along as far as the file carries them. A material that names only a colour picture gets its roughness,
  metal, normal and occlusion pictures when they lie beside it under the usual names (`_roughness`, `_metallic`,
  `_normal`, `_ao`, `ARM`/`ORM`, and the like).
- **Pictures**: PNG, JPEG, WebP, BMP, GIF, TGA, TIFF, DDS (DXT1/3/5), EXR, HDR and KTX2; largest side 4096 px
  (2048 when the model would pass 60 MB). Pictures that were not picked with the model are looked for in its
  folder, its sub-folders and a `textures` folder beside it (desktop program), also under another extension,
  another case or an absolute path from another PC. A picture that is truly missing is named in the message.
- Units come from the file (FBX, DAE, glTF, 3DM) or are guessed from the size; Z-up formats are turned upright.
  Lights, cameras and hidden parts of the file are left out. The model is stored as one GLB with its pictures
  inside, which is what this engine reads.
- **Animations** of the file (glTF, GLB, FBX, Collada: moving parts and figures with a skeleton) are kept in the
  GLB and play with the show time; see *Moving objects* below.
- Not carried: glass from a Blender FBX (that file has no transmission; export GLB instead),
  roughness and metal pictures embedded in an FBX, IFC and DXF.

`frontend/scripts/import-model.mjs` does the same without a window.

### Moving objects

Models, shapes and groups that the Studio animates move here too, in films and stills (`src/motion.js`):

- **Object keys** (Studio: select an object, press K; `engineering.object_tracks`): every frame and still shows each
  object where its keys put it at that show time, on the same smooth path as in the Studio (one sampler,
  the Studio's `components/preview/animation/objectTrack.js`, played by the Studio's own model layer).
- **Animations inside a model file** play at show time with the settings of the Studio's Inspector
  (`props.clip`: which clip, play, loop, speed, start). Figures with a skeleton are drawn bent by their bones, also in
  the shadow maps.
- What is drawn from the models once a scene is drawn again when they move: the sun's shadow map, the design lights'
  shadow maps, glass panes, and, while a mover stands in or at the water, the waterline maps (foam collar, wet stone,
  the bed). A project that animates nothing does none of this and renders exactly as before.
- Not carried: lights, LED screens and facade pixels put on a moving model stay where the project saved them; water
  drawn over a moving model stays where it was laid; a moving object is sharp in a frame (the shutter blurs the
  camera's movement only); the wake behind a mover is the collar of foam at its waterline, not a trail.

## Daylight

*Sky* (Night, Overcast, Sunny, Golden hour) turns the night engine into a day one. Night is the default and
looks exactly as before. A day sky shows four more sliders: *Sun height* (degrees above the horizon), *Sun
direction* (degrees from north, the plan's -y / the scene's -z, toward east, +x), *Clouds* and *Haze* (0 to 100 %).

| Sky | Sun height | Direction | Clouds | Haze | Exposure | Show lights |
|---|---|---|---|---|---|---|
| Overcast | 40° | 160° | 100 % (a closed grey deck) | 35 % | 1.1 | 30 % |
| Sunny | 48° | 125° | 35 % (cumulus) | 15 % | 0.9 | 12 % |
| Golden hour | 9° | 250° | 30 % | 25 % | 1.35 | 40 % |

- **Sun**: its colour follows from its height (the air it crosses reddens it), its strength from the clouds:
  under a closed deck (clouds 65 % and more close it) there is practically no direct sun, only the soft light of
  the grey sky, and no hard shadows. *Site light* scales the sun.
- **Sun shadows**: one 4096² map over the site (2048² in the live preview), drawn once for a scene and again only
  when the sun moves; soft edges from six taps turned every sample. Models, ground and LED frames cast; water and
  glass do not.
- **Sky**: blue toward the zenith, pale at the horizon, the sun's disc and glow (water and glass glint in it),
  cumulus lit from the sun's side; overcast a mottled grey deck. *Haze* also fades what lies far toward the
  horizon's colour (aerial perspective), so distant hills go pale.
- **Sky light**: light from the whole sky above, the ground's bounce below, deeper corner shading than at night.
- In a project: `renderStudio.look` takes `sky`, `sunAz`, `sunEl`, `clouds`, `haze`. A preset fills only what the
  project leaves at the night defaults; any value the project sets (exposure, site, ...) stays.
- For shaders: `SUN` in `siteShaders.js` gives `float sunVis(vec3 P, vec3 N)` (1 = in the sun); the engine's
  `_sun(uniforms)` fills its uniforms, `_sky(uniforms)` those of `SKY`, both before each draw.

## Settings for users

Every realism setting has a plain name in the Studio and in AquaFlow Render. All are optional: left out (or
set back to their default) a project renders exactly as before. Names, ranges, presets and defaults live in one
file, `frontend/src/engineering/waterLooks.js`, read by the Studio panels and by this renderer.

| Setting | Where | Data key | Range | Default | What it does |
|---|---|---|---|---|---|
| Rock gaps | Studio Water panel, a fall (and a river with steps) | `columns` | 0 – 1 | automatic (separate streams 0.8, lip over 5 m 0.4, else 0) | Dry rock between columns of water along the lip |
| Glassy lip | same | `glassyLip` | 0 – 2 | 1 | Length of the smooth, clear tongue before the water breaks white |
| Spray veils | same | `veils` | 0 – 2 | 1 | Strength and spread of the loose strands in front of and behind the fall |
| Foam at the foot | same | `footFoam` | 0 – 2 | 1 | White, stirred water where the fall lands (0: none) |
| Mist at the foot | same | `footMist` | 0 – 2 | 1 | Spray cloud and splashes at the foot (0: none) |
| White water | Studio Water panel, a river | `whiteWater` | 0 – 2 | 1 | All of the river's foam |
| Foam round stones | same | `stoneFoam` | 0 – 2 | 1 | Collar of froth round stones and the bow wave in front of them |
| Wakes behind stones | same | `wakes` | 0 – 2 | 1 | White wake and standing waves behind stones |
| Clear water | Studio Designer, Basins list | `basins[i].clearWater` | Auto / On / Off | Auto (clear when no fountain jet stands in the basin) | The bed seen through the water, or a fountain pool's dark show water |
| Sky, Sun height, Sun direction, Clouds, Haze | Studio Render tab, *Look for AquaFlow Render*; Render *Sky* | `look.sky`, `sunEl`, `sunAz`, `clouds`, `haze` | see *Daylight* | Night | Daylight |
| Water colour | Studio *Look for AquaFlow Render*; Render *Water* | `look.waterColour` | Clear mountain / Green river / Turquoise glacial / Brown peat | Clear mountain (`LOOK.absorb`, `LOOK.scatter`) | Absorption and scatter of natural water |
| Water clarity | same | `look.clarity` | 0.2 – 3 | 1 | Divides the absorption: lower murkier, higher clearer |
| Caustics | same | `look.caustics` | 0 – 2 | 1 | The sun's net of light on the bed |
| Wet ground | Studio *Look for AquaFlow Render*; Render *Light and water* | `look.wet` | 0 – 1 | 0 | Ground after rain |
| Depth of field | Render *Camera* | `look.dof` | on / off | off | Sharp at the focus distance, soft before and behind it |
| Focus (m) | Render *Camera*, *Focus here*; Studio camera key *Focus* | `look.focus`; key `focus` | from 0.1 m | empty: the point the camera looks at | Distance to what is sharp |
| Blur | Render *Camera*; Studio camera key *Blur* | `look.aperture`; key `aperture` | 0 – 5 % (key: to 10 %) | 1 % | How far a far-away light spreads, in % of the picture's width |
| Camera motion blur, Shutter | Render *Output* | job `motionBlur`, `shutter` | on / off; 90°, 180°, 270°, 360° | on, 180° | A moving camera blurs a film's frames |
| Film as | Render *Output* (desktop program) | job `kind` | Film file (MP4) / Image sequence (PNG) | Film file | One file, or numbered frames that can be continued |

Presets: a fall's *Look of the fall* (Silky long exposure, Natural, Broken rocky curtain, Thin veil) sets the five
fall settings; a river's *Kind of river* (Calm, Flowing, Rapids, White-water) sets its speed, white water, foam
round stones and wakes. Both can be fine-tuned afterwards.

Where they are read: falls → `waterFeatures.js` (stirs, mists, splashes; `sheet.look`) → uniforms `uCols`,
`uGlass`, `uVeils` of each sheet (`SHEET_VERT/FRAG`); rivers → the `aLook` attribute of each river surface
(1, 1, 1 on pools) → `vLook` in `POOL_FRAG`. The Studio saves the picture's look as `render.renderStudio.look`;
`project.js` lays it over the `renderStudio.look` a design script wrote, `engine.waterLook()` turns the colour and
clarity into `absorb` / `scatter`, and the Render's sliders then scale what the project sets.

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

- Daylight: the sun map covers at most 260 m × 260 m round the water (about 5 cm a texel on a 200 m site);
  outside it everything is in the sun. Cloud shadows are not drawn. Mirror images on glossy stone and glass are
  not shadowed (a glossy surface in the shade can still show the sun). The haze is laid over the finished picture
  by the depth of the site behind, so spray in front of a far hill fades with the hill. Spray particles, falls
  and the pool surface are lit by the site light only (no sun shadows on the water yet). One sun, no moon.

- Waves do not react to single jets; stirred water and foam round a jet are drawn from the jet's power.
  The waves are stirred metres round a jet, but white water lies only where the jet's water lands (a patch
  of 0.3 m + 0.075 m per metre of height) and at the foot of a fall. It is froth: patches of bubbles with dark
  water between them, at most about half the surface even under a ring of jets (before 1.5.1 the whole pool
  of a big show turned into one pale sheet that looked like ice). Landing water also breaks the surface into
  short ripples.
- Shadows of lamps, old spots and jets only come from what the camera sees. Design lights have shadow maps,
  but only within 75° of their aim: light a measured light sends further out (an uplight share, light behind a
  street light) is not shadowed. Lights past the 64th design light fall back to the screen-space march. The
  glow in the air samples its shadow map with one tap, so shaft edges are soft and a little noisy in Draft.
  A moving head's map follows its aim per frame, not per sub-frame.
- Projectors: at most 16 different pictures (more projectors share the first); a picture is stretched to the
  lens's aspect; no keystone, edge blending or warping. A video is seeked for every frame, which is slow in the
  preview.
- LED screens: the face's shoulder compresses the screen's brightness range (a 450 and a 1200 cd/m² screen look
  much alike; their glare and light differ). Very close to a big bright screen the glare, which keeps the true
  luminance, covers the face and pales its colours. Mirrored views (reflections in the pool) draw the face at its
  true luminance, without the shoulder. A screen's light is 16 patches at most, so the colours it
  throws are coarse (a 2 m patch has one colour), its shadows come only from what the camera sees, and the
  folding screen's "panel" span uses equal panels for the light. In Live and Draft (1 and 4 sub-frames) mesh and
  bars finer than a pixel show their stratified pattern as a fine grain.
- Mirror images away from level ground (walls, glass, metal balls, decks more than 3 m above the water, ground
  made of 3D cobbles) only show what the camera itself sees: no jets (water is drawn after them), nothing
  behind the camera, nothing hidden behind another object. Level ground near the water level and the pool
  show the jets too. Satin surfaces and wet paving show grain in Live and Draft; Good and Final smooth it.
- Glass does not bend what is behind it, frosted glass is not blurred, and glass panes do not light each
  other. Glass in a model drawn many times (instanced) is drawn as the fine stipple instead.
- On a site with polished level ground or with *Wet ground* on, the mirrored view leaves the ground out so
  the pool and the ground can share it; a pool on such a site now reflects jets that the ground hid before
  1.6.0 (the Lagoon example changed that way).
- Clear water is seen through on the screen only: what lies under the water outside the picture, or behind a stone standing
  in front, is not bent by refraction. The bed is lit by the sun as if no water were above it, then dimmed; no light is
  scattered sideways under the water. A pool with jets is never clear unless it says so.
- Stones in the water: no spray is thrown off them (only white water on the surface); a stone smaller than about 10 cm,
  or a thin pier seen exactly edge-on, may be missed. The water does not flow around a stone (the current keeps its direction);
  only the foam and waves show it. A stone under a fall does not split the falling sheet.
- Wet ground needs level faces: paving modelled stone by stone shows little of it at a low angle.
- The Studio's water tool draws flows (`type: "flow"`) and falls (`type: "fall"`: waterfalls, cascades,
  spouts) and shows them in its 3D views. Since Studio 1.2.121 it also draws rivers (`type: "river"`, clicked along the river
  bed of a model; `bed` per point is the Studio's own and ignored here). Water walls come from the project file only
  (`water_features`) and the Studio does not draw them. A fall's `foam` (the Studio's "White water") changes
  the Studio's picture only.
- A drawn flow wets what is there; it is not a body of water: no depth, no mirror image, no spray, and it
  does not follow a show fixture. Partly off the site model, only the part over the model shows (the stone
  bed is made only when nothing at all lies under the flow). On strongly patterned paving it is subtle.
- In a browser the video is kept in memory until it is finished and stopping a render loses it; the desktop program
  writes it to disk as it renders (see *Camera and output*). What a crash leaves is the film up to its last full
  second, as a fragmented MP4.
- Depth of field: falls, water walls and water screens are drawn after the gaps between the lens samples are
  closed (they are not in the depth picture), so far out of focus they show the samples as faint repeats; so do
  things seen only in a mirror image (the pool's reflections are sampled through half of the lens places). The gap
  filling is capped at 3.5 % of the picture's height, so a very near thing with *Blur* over 3 % keeps a trace of
  its samples in Draft. *Focus here* does not see falls or spray. The preview while moving shows no blur.
- Camera motion blur follows the camera only: lights that move during a frame (moving heads) are still drawn at one
  moment, and each lamp's light is sampled at two moments of the shutter in Good (six in Final). A very fast pan
  (over about 30 pixels a frame) shows its 10 samples as fine steps in Good; Final has 24.
- Transparent backgrounds (a PNG with alpha where there is only sky) are not made: the sky is part of the lit
  picture (haze, glow, reflections), and the jets against it would need their own coverage.
