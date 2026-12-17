# AquaFlow Render

A separate Windows program that turns an AquaFlow project into realistic night pictures and films.
It opens the same `.aquapkg` / `.aqua` files as the Studio and plays the same show code, so the
water does what the Studio and the PLC do. It cannot edit a show.

## Use

1. Open a project (button, drop, or the file as a program argument).
2. Choose the view: the show's camera track, a saved view, or a free view (drag, right-drag, wheel).
3. Set light and water with the sliders. 100 % is the look tuned against the reference films.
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
of `LOOK` in `src/engine/engine.js`.

## How it works

- **Water** (`src/engine/waterShader.js`): 100,000 to 400,000 particles per sample. Each one finds out
  when it left its nozzle, reads how open the nozzle was and where it pointed at that moment, and flies
  from there. Classes: stem, loose drops, mist, flame. Nothing is stored between frames, so any frame
  can be rendered alone.
- **Light** (`siteShaders.js`): every lamp and every lit jet lights the site, with screen-space shadows
  and glow in the damp air. Lamps under water light the pool from below.
- **Pool**: wind waves by FFT, a mirrored scene, and slope statistics for waves finer than a pixel.
- **Film**: each frame is the average of many jittered samples in linear light, then glare and a curve
  that keeps the colour and lets only the hottest light go white.
- A project may carry a `renderStudio` block: `views`, `streetLamps`, water-screen `pictures`, `look`.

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

## Limits

- Waves do not react to single jets; stirred water and foam round a jet are drawn from the jet's power.
- Shadows only come from what the camera sees.
- Reflections show on the pool only, not on wet paving or glass.
- The video is kept in memory until it is finished; stopping a render loses it.
