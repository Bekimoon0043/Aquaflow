# Easier water patterns, light patterns and timeline — research and ideas

2026-12-10. Method: read the pattern/timeline code, drove the dev build (1600 × 950, no backend, no hardware)
with `Lebu_Fountain_4_Stems_Live_Music.aquapkg` (422 items, 26 groups, 59 patterns), and read the documentation of
comparable tools. No product code was changed. No other users were interviewed or observed.

> **Update, 2026-12-10:** the five problems (wrong target, wrong time, covered buttons, lost undo, hidden patterns) are fixed, and looks that play on the real fountain are built in the 3D show timeline. Layers (idea 3) are built for wave patterns. The text below describes the app before that. Details: `CURRENT_STATUS.md`.

## What gets in the way today

Measured by clicking through the app:

| # | Finding | Evidence |
|---|---|---|
| 1 | "+ Add pattern" targets the wrong equipment | Rolling wave went to "CONTROL · Pumps and solenoids" (134 solenoids, 4 pumps), not the jets. `defaultFieldGroups` (showBlocks.js) prefers the largest all-"water" group and `isWaterItem` counts pumps and valves. "All water jets" shows 275 for the same reason. |
| 2 | It also ignores the playhead | Playhead at 60 s; the pattern was added at 256.25 s, after the last pattern (`nextStart` in PreviewSequence.jsx). Pattern assets do use the playhead. |
| 3 | The guidance bar covers the pattern editors | Name, Start from and Close in the pattern creator are under `.ws-guidance` (z-index 450 against 70). The pattern builder and the Add menu are covered too. |
| 4 | Undo is lost between views | An edit in the 3D timeline could not be undone in Show Studio, nor in the 3D timeline after coming back. Each view keeps its own history. |
| 5 | Patterns are hard to see on the timeline | 3D timeline: 14 px of the pattern lanes visible under the music lanes. Show Studio: 11 rows rendered, 0 of 59 patterns in view on opening. |

From the code and the same session:

- 14 ways to make a pattern: Beat pattern, + Pattern / effect grid, Pattern builder, Create pattern, ready-made menu (30 entries
  in the Add menu), Pattern assets (160), AI compose, rule-based composer, music choreography, array sequence, Fill the song,
  Create patterns from the music, Follow exactly, Pattern Designer. They have different words, controls and defaults.
- 3 timelines: Timeline.jsx, StudioTimeline.jsx, PreviewSequence.jsx.
- The pattern builder holds 100 controls in a 372 px column (1,517 px of content in 854 px).
- The builder and creator preview is always 48 jets on a triangle, whatever the fountain. Nothing plays on the real jets before Apply.
- Timeline blocks and the 160 assets show a name and a colour, not the movement.
- Patterns cannot really be layered. Preview uses highest-takes-precedence per channel; `plcLimits.js` reports overlapping light clips as
  an error because the PLC compile refuses them, and on a pump the later speed clip wins.
- The Lebu show has hand-made groups named "select 1 skip 1", "the skipped of group 1", "select 3 skip 3": selection rules built by hand.

## What other tools do

| Tool | Useful idea |
|---|---|
| Depence (vendor page) | Selection tools for runs and chases in any geometry; wave FX engine; 2D matrix on any fixture arrangement; scenes inserted into timeline tracks; nested sequences |
| grandMA3 | An effect is steps + phase + width + speed. MAtricks divides a selection (blocks, groups, wings). A recipe = group + preset + MAtricks + timing |
| Finale 3D | Click a thumbnail: inserted at the playhead on all selected positions. Then turn the selection into a sequence or a fan; the two combine |
| xLights | Effects in layers with a blend rule and a mix slider |
| Ableton Live | Launch clips and scenes while the music plays; every launch is recorded into the arrangement |
| K-Sketch (study) | Novices who demonstrated motion by hand worked three times faster than in PowerPoint and needed half the learning time |
| Kerr & Pellacini (study, 20 novices) | Direct and indirect manipulation of lights worked well; painting the wanted result was significantly worse |

The last two set a design rule: let the user draw the **movement** and drag handles; do not ask them to paint the finished picture.

## Ideas

1. **One pattern maker, five questions.** Who (jets) · Move (one jet) · Path (how it spreads) · Time (beats) · Lights. Everything else under "More".
   The current tools become tabs or starting points of this one panel.
2. **Looks that play on the real fountain.** Every look has a moving thumbnail made with the project's own layout. Hover = plays in 3D,
   click = placed at the playhead. Only looks the selected hardware can perform are offered first (`siteCapability.js`).
3. **Layers.** One block holds Base + Movement + Accent, each with Highest / Add / Cut out and an amount. AquaFlow bakes the result to one curve
   per output, so the PLC never receives overlapping clips from a block. Valve and pump limits are checked on the baked result.
4. **Split buttons.** Every 2nd · The others · Blocks of 3 · Mirror · From the middle · Random. A rule on the pattern, not a new group.
5. **Lights follow the water.** Same · Opposite · A little later · Height → brightness · Height → colour, with each light paired to its nearest jet,
   and palettes of 3–5 colours for the whole show. Change the palette once, every pattern follows.
6. **Draw the movement on the fountain.** Drag across the plan: the wave follows the line at the speed of the hand, then snaps to whole beats.
   Handles change width, height and direction.
7. **One timeline that shows the water.** Blocks drawn as a small picture (jets × time, brightness = height, real light colours). Lanes: Water, Lights,
   Special. Overlap two blocks = crossfade. Empty and control groups hidden. One undo.
8. **Linked repeats.** "Use in every chorus" places linked copies; edit one, all change; "Make this one different" breaks the link.
9. **Perform and record.** Looks on pads, launched on the next bar while the song plays, recorded as normal editable blocks.
10. **Variations.** Six versions of the selected pattern playing side by side; pick one.

## Order

| Stage | Work | Why |
|---|---|---|
| 0 | Findings 1–5 | Small fixes; they spoil every first attempt |
| 1 | Ideas 2, 4, 5 and 7 | Seeing and choosing instead of configuring |
| 2 | Ideas 3 and 1 | Complex patterns from simple ones; then retire duplicate tools |
| 3 | Ideas 8, 6, 9, 10 | Speed and expression |

Check after each stage with 3–5 people: "put a blue wave on the back row with sparkle on top, in every chorus". Record time, wrong clicks and
whether they needed help.

## Sources

- https://www.syncronorm.com/products/depence/show-control (vendor marketing, not tested)
- https://help.malighting.com/grandMA3/2.5/HTML/phaser.html, .../matricks.html, .../matricks_wings.html, .../recipes.html
- https://finale3d.com/documentation/getting-started-basic-instructions/, .../make-into-sequence/, .../make-into-fan/
- https://manual.xlights.org/xlights/chapters/chapter-four-sequencer/layers/layer-blending
- https://www.ableton.com/en/live-manual/12/session-view/
- https://www2.eecs.berkeley.edu/Pubs/TechRpts/2008/EECS-2008-171.html (abstract)
- https://history.siggraph.org/?p=108784 (abstract)
