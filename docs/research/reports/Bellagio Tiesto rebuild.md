# Fountains of Bellagio · Tiësto — rebuilt on the real layout

**Output:** `Desktop/Bellagio_Tiesto_Real_Layout.aquapkg`, built by `aquaflow/frontend/scripts/build-bellagio-tiesto.mjs` from Kimi's `Bellagio_Tiesto_Full_Site_Show.aquapkg` (only its song is reused).

## The show

Tiësto's Bellagio show premiered on 17 Sept 2014. It is a medley of three tracks from *A Town Called Paradise*: "Footprints", "Rocky" and "Red Lights". WET choreographed it, and it is the only EDM show the fountain has run ([Las Vegas Sun](https://lasvegassun.com/blogs/kats-report/2014/sep/15/tiesto-wades-new-production-bellagio-fountains-sho/), [Dancing Astronaut](https://dancingastronaut.com/2014/09/watch-tiestos-town-called-paradise-makes-bellagio-fountains-debut/), [Travel Weekly](https://www.travelweekly.com/North-America-Travel/Tiesto-medley-now-playing-at-Bellagio-Fountains)).

Three films were used:

- **Official film:** "Tiesto - Bellagio Fountains, Las Vegas", YouTube `iNQpcDuE6e4`, 293 s. Its soundtrack is bit-identical to the reference audio in Kimi's package (cross-correlation 1.0, lag 0.0 s), so a moment in the film is the same moment in the show.
- **Front view at night:** YouTube `DS_Z432yaiE`. This is a different song, used for the hardware seen from the Strip.
- **Third film:** YouTube `bu7JAXaaGyE`.

## Layout, read from the films

The official film's drone shots (0:15–0:33 from the south-east, top-down at 2:42) give the layout:

- **One long line** of nozzles runs across the lake, about 300 m long. Its ends curve back toward the hotel.
- **A big ring** sits tangent to the audience side of the line. It is double: an outer circle of oarsmen and shooters, and an inner circle of mini-shooters. Extreme-shooters stand in the centre.
- **A smaller ring** sits tangent further south and has its own centre column.
- **Fog** rolls over the lake around the ring at 1:30–1:45, 2:45–3:00 and 3:45.
- **White light only.** It reads warm gold on camera ([Wikipedia](https://en.wikipedia.org/wiki/Fountains_of_Bellagio)).

The equipment counts are Bellagio's published ones: 208 oarsmen, 798 mini-shooters, 192 super-shooters and 16 extreme-shooters, which is 1,214 nozzles. Their reach is 100, 240 and 460 ft ([Wikipedia](https://en.wikipedia.org/wiki/Fountains_of_Bellagio)). An air shooter must refill its 200 psi receiver after each shot ([phcppros](https://www.phcppros.com/articles/2835-an-engineering-marvel)), so the build checks that no shooter refires within 3.5 s.

| Family | Model in AquaFlow | Count | Where |
|---|---|---|---|
| Oarsmen | 1D swing nozzle (`motion_nozzle_1d_tilt_motor`), 22 m jet, ±60° | 208 | 128 on the line (swing along the line), 48 on the big ring and 32 on the small ring (swing radially: in = dome, out = crown) |
| Mini-shooters | Comet jet DN25 set to 30 m | 798 | a row in front of the line, the outer and inner rings of the big ring, the small ring |
| Super-shooters | Comet jet DN80 set to 73 m | 192 | a row behind the line; the big and small rings |
| Extreme-shooters | Comet jet DN80 set to 140 m | 16 | 6 at the big ring centre, 4 at the small ring centre, 3 at each line end |
| Lights | warm white `#ffca82` (gold on the film) | 1,214 | one underwater lamp under every nozzle, paired with it |
| Fog | fog unit | 24 | along the line and round the big ring |

## Choreography: song time = film time

The tempo is 128.02 BPM, with the first beat at 0.239 s (1 bar = 1.875 s). The hits come from the song's energy curve.

| Time (s) | Section | Patterns |
|---|---|---|
| 0–6 | Intro | the rings glow in the dark |
| 6.24 | Opening hit | two columns from the big- and small-ring extremes (the film shows two columns from the air) |
| 13–24 | Ring draws on | the outer ring draws clockwise and the inner ring rises; a second column at 12.96 |
| 24–37 | Crown | the ring oarsmen lean out; the line draws on from the north end to the south |
| 37–60 | Build | the ring oarsmen cross (X), the crown rotates, the small ring wakes; shooters at 56.7 |
| 60–72 | Curtain | the line becomes a mini-shooter wall with the oarsmen combing it |
| 72 | Impact | every super-shooter, the ring and end extremes, fog rolls in |
| 76–120 | Footprints groove | leaning arcs travel along the line, the curtain chases, the ring forms a dome; fog and shooters at 110 |
| 120–134 | Drop | line and rings pump on the beat, fast sweeps; shooters fire in alternating halves |
| 134–150 | Breakdown | fog, the ring alone with a dome, slow columns in the haze |
| 150–180 | Walls | the wall rises, arcs lean and travel, shooters race the line, tall shooters behind the wall |
| 180–196 | Bass section | fog bank, deep dome, a slow ripple along the line |
| 195.6 | Big hit | all super-shooters and all extremes |
| 198–227 | Build and drop | arcs swing across, shooter chases, a light **flash** at 216.24 (seen in the film), converge-and-split |
| 227–250 | Double ring | the outer and inner rings spin opposite ways under a tall crown, then a dip with fog and a dome |
| 250–270 | Red Lights | the line returns, rings with shooters, finale build |
| 270.5–289 | Finale | everything; shooter waves; peak at 286; last shot at 289.18; then the lake goes still |

## 1D dances and the sung words (second pass)

**1D oarsman dances along the line.** Every swing is checked against a 90°/s drive limit; the fastest is 52°/s.

| Time | Dance |
|---|---|
| 0:37 | **Cross**: odd and even oarsmen swing in mirror image, so neighbouring jets cross into an X lattice |
| 1:38 | **Scissors**: mirror-image pairs snap past each other |
| 2:00 | **Scissors on the beat** for the drop |
| 2:30 | **Fan**: the north and south halves open outward and close back |
| 3:37 | **Rowing**: the whole line leans together |
| 4:10 | **Travelling cross**: the X points run along the line |
| 4:30 | Crossing sweeps in the finale |

Before this pass, three sweeps asked for 100–256°/s. They were slowed to within the drive's rating.

**The water follows the lyrics.** No captions exist for the film. Sung phrases were found in the song's centre channel instead: vocals are mixed in the centre and the synths are wide. The detector looked at voiced frames in the 250–3500 Hz band.

- **What was found:** 15 phrases and 232 word onsets, stored in `scripts/data/bellagio-tiesto-vocals.json`.
- **Check against the film:** the film starts drawing the ring on the first vocal entry (12.7 s) and raises the crown on the next one (24.4 s).
- **How it plays:** each phrase is a "Sung line" pattern, sampled 20 times a second. Each word gives a pulse that ripples out from the centre of a singer group, and that group's lights flash with it.
- **Singer groups:**
  - **Footprints verses:** the inner ring.
  - **Calls at 1:28–2:36:** the small ring and the centre of the line.
  - **Vocal run at 3:15–3:45:** the middle 80 m of the line.
- **Limit:** word timing is estimated from audio energy, not transcribed lyrics.

## Lighting (third pass)

Read from the official film and the two audience videos:

- **Every jet has a hot core at the water line.** A lamp sits under each nozzle and shines up into the aerated base, so the bottom metres glow almost white.
- **The stream carries the light up.** A coherent jet works like a light guide. Light enters at the base and travels inside the stream, leaking out where the surface roughens and the stream breaks into drops. A 22 m oarsman arc stays lit end to end. A 73 m super-shooter's crown is a dim glow over a blazing base.
- **Spray mist glows.** Fine spray hangs over the crowns and boils up where the water lands. It drifts for seconds and glows only where the lamps' upward beams reach it.
- **The lake glows around the lamps.** Pools of light sit on the surface around each running jet.
- **Reflections are streaks.** Wind ripples smear every lit jet into broken vertical streaks.
- **Unlit water is almost invisible** at night.
- **The light follows the water.** It flashes on the biggest hits, such as the 3:36 flash.

How AquaFlow does it:

- **The show:** 1,214 lamps, one paired with each nozzle. Each lamp is lit only where water is in its light, so every water pattern is also the light pattern.
- **House level:**
  - 90 % for the opening and the groove
  - 50 % for the breakdown
  - 95 % for the walls
  - 55 % for the bass section
  - 100 % from the big hit to the end
- **Hit flashes:** every lamp punches to full and settles within a second at 1:12, 2:00, 3:16, 3:36, 4:30 and 4:49.
- **The Studio renderer** (`EasyScene` show mode):
  - per-drop light from its lamp: a light-guide term that fades with the metres travelled, plus the hot core near the lamp;
  - a camera-exposure streak behind each drop (1/40 s), so streams read continuous as on film;
  - lit mist puffs inside the lamps' beam cones;
  - lamp pools on the lake;
  - streaked, gusty reflections;
  - moonlight-only night lighting, with bloom on the hot cores.
- **Size:** 2,428 fixtures, 160 patterns and 31,772 clips. The lamps hold one clip per section rather than copying every water pattern; copying put the show over 88 MB and 41,900 clips, and it would not open.

## Light play, no fog, new cameras (fourth pass)

- **No fog anywhere:** there are no fog fixtures. The Studio look's spray-mist clouds are now a Render-tab option ("Spray mist clouds"), off by default, so the air is clear.
- **Lamps follow their own water:** each lamp burns only while its jet runs, plus the seconds its water is still in the air. AquaFlow compiles the water first, reads each jet's level every 0.1 s, and turns that into the lamp's on/off times, rounded to 0.5 s and grouped so lamps that behave alike share one editable group.
  - Shooter lamps blast at full.
  - Oarsmen and mini-shooters follow the section's house level.
- **Light plays on its own,** as in the film:
  - Light only, on a still lake:
    - 0:00–0:06: the ring lamps circle in the dark.
    - 2:15–2:29: a running light along the still line.
    - 3:00–3:16: light waves over the still curtain row.
  - Light dances over the water:
    - 1:00: bands of light run along the curtain.
    - 1:38: odd and even oarsmen flash alternately on the beat.
    - 2:14: the ring breathes.
    - 3:00: the ring lamps kick with the bass.
    - 3:18: a strobe builds into the 3:36 flash.
    - 3:47: the double ring's lamps spin in opposite directions.
    - 4:10: crossing light.
  - Every lamp flashes at the three biggest hits: 1:12, 3:36 and 4:30.
- **Cameras:** a film edit, with one moving shot per section (glides, orbits, crane-ups, push-ins) and cuts on the music. Every key is at least 3 m up.
  - The old track dipped under the water because the spline overshot between a 210 m top view and a 5 m low shot.
  - The app now stops a cut from bending the shots on either side of it, and never lets the camera sample below 0.5 m.
- **Size:** 2,428 fixtures, 1,373 patterns, 33,514 clips, 65.2 MB.

## Four lamps round each oarsman (fifth pass, 2026-12-25)

**File:** `Desktop/AquaFlow/Shows/Bellagio Tiesto/Bellagio_Tiesto_4_Lamp_Clusters.aquapkg`. This pass replaces the "one lamp per nozzle" of the passes above for the oarsmen and the extreme-shooters.

Read from the 1080p official film, frame by frame:

- **Clusters (1:33–1:36, also 0:24, 0:56, 1:44):** every oarsman stands in the middle of a square of 4 lamps. The side of the square is about 0.22 of the spacing between oarsmen. The tall jets in the ring centre stand in clusters too.
- **Shooter rows (0:58, 1:36):** single lamps in rows, not clusters.
- **Power:** the 4 lamps of a cluster rise and fall together. They never go out while the group plays. At 1:34 a surge runs along the line at about 10 clusters a second; each cluster swells in about 0.3–0.4 s and sinks back within about 1.2 s.
- **Dimmed lamps turn amber** (2:08–2:10, on the beat). At 1:44 single clusters flare on their own round the ring.

In the show:

- **Lamps:** 1,886 instead of 1,214: 4 at each of the 208 oarsmen and 16 extreme-shooters, 1 at each of the 990 shooters.
- **Lamp power patterns:** each oarsman water pattern has a lamp twin with the same wave and timing, from a 14 % amber glow to the section's full level. The light-play windows of the fourth pass still own the lamps in their sections.
- **1:16–1:38:** power surges run along the line in water and light together, 11.4 nozzles a second.
- **1:35–1:50:** single clusters flare round the ring.
- **Corrected to the film:** the ring now waits until 1:35 and its outer shooters stop at 1:44; the two accent shots at 1:20 and 1:28 are gone (the film has none there).
- **Renderers:** the Studio look and AquaFlow Render lit a jet with one lamp only. Both now add up all lamps paired with it and draw each lamp as its own point (Studio 1.2.124, Render 1.9.1).
- **Size:** 3,100 fixtures, 1,245 patterns, 47,842 clips (the app's limit is 50,000), 83 MB.

The published 4,792 lamps are not reached.

## Two small rings, and a practice file (sixth pass, 2026-12-25)

- **Film (0:06, 0:55, 4:17, 4:45):** a small ring stands on each side of the big one. The opening hit is those two rings, every tall shooter at once.
- **Model:** the small ring is mirrored to the north side. The published totals stay (1,214 nozzles): each small ring has 16 oarsmen, 64 mini-shooters, 16 super-shooters and 2 extreme-shooters; the line gave up 64 mini-shooters and 16 super-shooters. This split is an estimate.
- **Show:** every small-ring pattern plays on both rings at the same moment; the opening hit is on both rings; one more shot of both at 4:43. Groups exist for both rings together and for each one.
- **Files:** `Bellagio_Tiesto_3_Rings_With_Patterns.aquapkg` and `Bellagio_Tiesto_3_Rings_No_Patterns.aquapkg` (same fountain, groups, song and section markers, empty timeline; third argument of the build script).

## Swings as on the film, and clean water (seventh pass, 2026-12-25)

**Swings.** Our oarsmen swung in straight back-and-forth strokes with sharp turns, up to 60°. On the film they move smoothly, mostly 14–28° from upright, and neighbours differ a little, so the line reads as bouquets, leaning waves and crossing pairs.

- **New dances, at the film's times:** bouquets (1:16, 2:31, 2:46), leaning waves (1:27 from the south, 1:38 from the north, 2:38), pairs that cross (1:50, 2:00), slow rocking (3:02), long arcs (3:18), rowing (3:37), a fan (4:10), a crossing finale (4:31).
- **Drives:** every swing starts and ends upright, so no angle jumps between patterns. The fastest is 47°/s.
- **Fixed in the app:** a nozzle's water clip carries its own aim (0°), and this overrode a held lean. The ring's dome and crown stood upright in Render. A motion clip now always wins.

**Water.** On close shots a jet is a narrow bright cord at the nozzle, turns grainy and ragged from about a third of its height, and opens into a soft plume. The new look "Clean water" draws that: one unbroken stream per jet, no loose drops, no fog, and it ends at the top so nothing falls back.

- **Light:** the water has no light of its own. The clear cord carries the lamp's light up inside and loses it on the way; the spray shows only what the lamp's beam reaches, so it dims with height and outside the beam. The side of a leaning jet that faces the lamps is lit, the other side is in shade.
- **Lake:** Render now mirrors the jets as broken streaks. Before, the show's own water sheet covered the mirrored picture, so the lake reflected nothing. The show uses calmer waves (`chop: 0.45`) and a lower exposure (`exposure: 0.55`), so the bases do not burn out.
- It is a setting of the project (`renderStudio.look`: `jetLook: "smooth"`, `jetWidth`). Other projects keep the natural look.
- It needs Studio 1.2.125 and Render 1.9.2.

**Files:** `Bellagio_Tiesto_Clean_Water_With_Patterns.aquapkg` (1,326 patterns, 48,000 clips) and `Bellagio_Tiesto_Clean_Water_No_Patterns.aquapkg` (77 groups, empty timeline).

**Limit:** on the film the ring's oarsmen also sway sideways. Ours have one axis and swing only in and out.

### Real water (2026-12-28)

After seeing the film rendered so far, the user found that water which stops at the top does not look real. The show now uses a third look, "Real water" (`jetLook: "real"`, `jetWidth: 1.6`, `exposure: 0.75`), built on the older drop engine:

- **Up:** the jets are full and rough, break into clumps, and end at ragged tops because the drops tire at different heights.
- **Down:** the torn water rains back to the lake as fine streaks. The air holds the drops at a steady speed (about 8 to 14 m/s, by jet height and drop size). Swinging nozzles show their falling water again (`fallingWater: "show"`).
- **Light:** only from the lamps, strongest near them. There is still no fog.
- **Files:** `Bellagio_Tiesto_Real_Water_With_Patterns.aquapkg` and `Bellagio_Tiesto_Real_Water_No_Patterns.aquapkg`; same design and patterns as the Clean_Water files. They need Studio 1.2.126 and Render 1.9.3. The Studio draws this look as natural water.

## Simplifications (not verified against WET's data)

- **Dimensions:** the lake outline, the 300 m line, the 48 m and 22 m rings and the spacings are estimated from the drone footage, not surveyed.
- **Oarsmen:** modelled as one-axis swing nozzles, as the user asked. WET's real oarsman mechanism is proprietary.
- **Shooters:** modelled as water jets whose level pulses. The real ones are air-powered bursts.
- **Lights:** 1,886 lamps stand in for Bellagio's 4,792. The light model is tuned by eye against the films, not measured.
- **Pumps:** no pumps are modelled, so the show plays from its timeline. The Easy Fountain Design panel will report the nozzles as "no pump".
