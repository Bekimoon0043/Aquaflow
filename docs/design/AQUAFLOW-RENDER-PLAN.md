# AquaFlow Render: plan

A separate Windows program (`AquaFlow Render.exe`) that opens an AquaFlow project and only renders it: stills and video in the quality of the two reference films (Optimum Show / LuxuryCon, 960 x 544). Design and programming stay in AquaFlow Studio.

## 1. What the reference films do

Measured on full frames of `5845777246672921161.mp4` (film A, building facade) and `...162.mp4` (film B, colonnade lagoon).

| Element | What is seen | What it means for the renderer |
|---|---|---|
| Moving jets | Thin, bright, unbroken stem. It loses its edge at about half height and ends in soft mist that hangs for 1 s or more and drifts. | Water keeps the aim it left the nozzle with. Stem, drops and mist are three different things. |
| Switching | A closed jet falls away as a detached column. Mist stays and fades. | Every drop depends on the nozzle state at its own launch time. |
| Edge bubblers | 0.5 to 1 m cones: white base, saturated body, halo. Row of pixels: (97,77,25), (255,248,217), (122,96,25). | HDR light. Hot parts go white, the halo keeps the pure colour. |
| Ring fountains | About 30 separate fine arcs, not a sheet. | Every outlet is drawn. |
| Pool | Nearly black, with fine wind chop. Reflections are broken into short horizontal dashes. Brightness p5 / p50 / p95 = 54 / 96 / 225 near lit jets. | Real wave slopes, true mirror image, no blur. |
| Surroundings | Jets and lamps colour the colonnade, walls, paving and people. Frame median 38 to 89 of 255, sky 6 to 13. | Lamps must light the models, and the site needs a low base light. |
| Glare | Tight glow on lamps, wide weak veil. 1.3 to 4.7 % of pixels are clipped. | Multi-scale bloom, controlled exposure. |
| Water screen | Fan of spray with a projected picture, rays and sparkles at the edge. | Picture light scattered by a moving spray sheet. |

## 2. Engine choice

| Option | Result |
|---|---|
| Unreal Engine 5 | Rejected for now. It is not installed, its main lighting features need a far newer card than this PC's GeForce GT 730, and every show rule would have to be rewritten. |
| Blender Cycles | Rejected for shows. Path tracing on this CPU takes minutes per frame; a 150 s film has 4,500 frames. The existing add-on stays for hero stills. |
| **Own engine on WebGL 2 / Direct3D 11, offline** | **Chosen.** Runs on this card, uses AquaFlow's own show code (same frame logic as the PLC), and gets its quality from time per frame, not from a fast card. |

The main idea: the films were made with a real-time program. An offline renderer may spend seconds on a frame, so each frame is the average of many sub-frames. That gives true motion blur, anti-aliasing, soft shadows and noise-free glitter.

## 3. How a frame is made

1. **Show state.** `evaluateShowFrame` gives level, aim and colour of every fixture for the last 10 s, stored in a texture.
2. **Water** (GPU, no stored simulation). Each particle finds its launch time, reads the nozzle state of that moment and solves its flight. Classes: stem, drops, mist, landing splash. Same speed law as AquaFlow Studio, so landing points do not move.
3. **Site.** Models go to a G-buffer (position, normal, colour, emission). Lamps and glowing jets are then added as light volumes, with ambient occlusion and screen-space shadows.
4. **Mirror.** The scene is drawn again from below the water line.
5. **Pool.** Wave heights from a wind spectrum (FFT). Detail too fine for a pixel becomes random slope per sub-frame. Fresnel, light from underwater lamps, rings where jets land.
6. **Air.** Scattered light around lamps, beams.
7. **Film.** Average of the sub-frames, bloom, exposure, tone curve that keeps hue, grain, optional logo.
8. **Output.** PNG still, or MP4 with the song.

## 4. Stages

| Stage | Content | Accepted when |
|---|---|---|
| R1 | Engine: steps 1 to 7 | Side-by-side stills against film A and film B |
| R2 | Program: open project, look around, still, video with song, presets | The .exe renders a project on this PC |
| R3 | Film B design as an AquaFlow project: lagoon, colonnade, people, patterns | Opens in AquaFlow Studio and in AquaFlow Render |
| R4 | Film A design: facade, half-round lake, side pools | Same |
| R5 | Water screen, flames, beams, shadows from models | Side-by-side stills |

## 5. Limits

- A GT 730 cannot play final quality live. The window shows a light preview; stills and video are rendered frame by frame.
- Water is calculated from flight physics with break-up noise. It is not a fluid simulation (CFD).
- Film quality also depends on the models. A bare project gets a simple night setting, not a building.

## Result (2026-12-17)

| Stage | State |
|---|---|
| R1 engine | Done. Runs on the GeForce GT 730: 3.9 s per full-HD frame at 10 samples (first version: 25 s). |
| R2 program | Done. Installer and portable exe; window, stills, video with song, batch mode. |
| R3 film B as a project | Done: `Lagoon_Film_Study.aquapkg`, 187 jets, 24 patterns, 64 s. |
| R4 film A as a project | Not started (facade, half-round lake, side pools). |
| R5 water screen, flames | Done. Moving-head beams are in the engine but were not checked in a picture. |

What made the difference, compared side by side with the film: solid cones for the bubblers; hardly any
loose drops; mist that keeps the jet's light; no artificial fill light on the models; lamps computed in
shares over the samples instead of all in each one.
