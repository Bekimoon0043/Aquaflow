/**
 * catalog.js - water play equipment for splash pads and water parks.
 *
 * Every item is a recipe: build(opts) returns what AquaFlow draws and what sprays.
 *   parts     the body, as simple solids in the item's own frame (metres; x right, y up, z front;
 *             the origin is the middle of the base, on the ground):
 *               tube   { pts: [[x,y,z]...], r }                a bent pipe through the points
 *               cyl    { p, r, r2?, h }                         upright column / drum / frustum (r2 = top radius)
 *               ball   { p, r, s?: [sx, sy, sz] }               ball or egg (scaled)
 *               lathe  { p, prof: [[r, y]...] }                 a turned solid (dome, bucket, bowl, plate, bell)
 *               torus  { p, R, r, arc?, rot? }                  ring (arc in degrees, in its x-y plane before rot)
 *               box    { p, s: [w, h, d], rot? }                 block, centred on p
 *               cone   { p, r, h, down? }                       cone standing on p (down: hanging from p)
 *               petal  { p, s: [a, b, c], rot? }                flat leaf / wing / petal (a flattened ball)
 *               trough { pts, w, h }                            an open slide channel along the points
 *             c: colour, a palette index (0..3, the item's colours, which the designer can change) or "#rrggbb";
 *             glass: true for clear PC plates; m: the key of the move that carries the part.
 *   moves     moving parts: { key, kind: "spin", at, rpm } turns about the upright through `at`;
 *             { key, kind: "tip", at, axis: "x" | "z", deg, emitter, fillS } a tipping bucket, tipped by `deg`
 *             while its dump emitter runs (the show programs the dumps), filling again in fillS seconds.
 *   eng       engineering data where the body alone does not tell it (optional):
 *               slide   { platformM, lanes, lengthM, flowLpm, ridersPerHour, kind }   water per lane and rider capacity
 *               wave    { frontM, chambers, kwPerChamber, heightM, periodS }           a wave machine
 *               current { flowLpm, kw }                                                 a lazy river booster
 *   emitters  water, one valve each: { key, label, role, H, dmm, outlets: [{ p, th, az, s }], spin? }
 *               H    design height of the nozzles (m): the water leaves at sqrt(2 g H)
 *               th   aim from straight up, degrees: 0 up, 90 level, 180 straight down
 *               az   plan direction in the item's frame, degrees from +x toward +z
 *               s    spread of the water (radians), how loose the stream is
 *               role spray | curtain | dump | floor | mist; spin: the move that turns the outlets with it
 *
 * The sizes are the supplier's (CMWaterparks spraying series quotation, 2026-10-19); the bodies are simplified
 * look-alikes, good for layout, sight lines and show design, not for manufacture.
 */

const PI = Math.PI, D2R = PI / 180;
const r3 = (v) => Math.round(v * 1000) / 1000;

/** Points round an arc in the x-y plane: centre (cx, cy), radius R, a0 → a1 degrees, n + 1 points, at depth z. */
export function arcPts(cx, cy, R, a0, a1, n = 16, z = 0) {
  return Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + ((a1 - a0) * i) / n) * D2R; return [r3(cx + R * Math.cos(a)), r3(cy + R * Math.sin(a)), z]; });
}
/** Outlets round a level ring at p (centre), radius R: n of them, aimed th from up, outward (or inward). */
export function ringOut(p, R, n, th, { inward = false, phase = 0, s = 0.03 } = {}) {
  return Array.from({ length: n }, (_, i) => { const a = phase + (360 * i) / n; return { p: [r3(p[0] + R * Math.cos(a * D2R)), p[1], r3(p[2] + R * Math.sin(a * D2R))], th, az: inward ? a + 180 : a, s }; });
}
/** Outlets on the straight line a → b, n of them (ends included), aimed th, az. */
export function lineOut(a, b, n, th, az, s = 0.03) {
  return Array.from({ length: n }, (_, i) => { const k = n > 1 ? i / (n - 1) : 0.5; return { p: [0, 1, 2].map((j) => r3(a[j] + (b[j] - a[j]) * k)), th, az, s }; });
}
/** Outlets on the given points, all aimed th, az (or each from a function of the point). */
export const ptsOut = (pts, th, az, s = 0.03) => pts.map((p, i) => ({ p, th: typeof th === "function" ? th(p, i) : th, az: typeof az === "function" ? az(p, i) : az, s }));
/** A fan of n outlets at one point, from th0 to th1 at plan direction az. */
export const fanOut = (p, n, th0, th1, az, s = 0.03) => Array.from({ length: n }, (_, i) => ({ p, th: th0 + ((th1 - th0) * i) / Math.max(1, n - 1), az, s }));

// ── reusable bodies ───────────────────────────────────────────────────────────────────────────────
const foot = (x, z, r = 0.22, c = 0, h = 0.16) => ({ t: "lathe", p: [x, 0, z], prof: [[0, 0], [r, 0], [r * 0.85, h * 0.45], [r * 0.35, h], [0, h]], c });
const post = (x, z, h, r = 0.055, c = 0) => ({ t: "cyl", p: [x, 0, z], r, h, c });
/** A dome cap (mushroom, umbrella): radius R, height H over its rim at y, thickness k. */
const dome = (p, R, H, c = 1, k = 0.05) => ({ t: "lathe", p, prof: [[0, H + k], ...Array.from({ length: 9 }, (_, i) => { const a = (i + 1) / 9; return [r3(R * Math.sin((a * PI) / 2)), r3(H * Math.cos((a * PI) / 2) + k)]; }), [R, 0], [R * 0.92, 0], ...Array.from({ length: 6 }, (_, i) => { const a = 1 - (i + 1) / 7; return [r3(R * 0.9 * Math.sin((a * PI) / 2)), r3(H * 0.8 * Math.cos((a * PI) / 2))]; }), [0, H * 0.8]], c });
/** An open bucket standing on p: bottom radius r, top radius r2, height h, wall k. */
const bucketShell = (p, r, r2, h, c = 2, k = 0.025, m) => ({ t: "lathe", p, prof: [[0, 0], [r, 0], [r2, h], [r2 - k, h], [r - k, k], [0, k]], c, ...(m ? { m } : {}) });
/** A flat plate / dish with a rim. */
const dish = (p, R, c = 1, depth = 0.08, k = 0.03) => ({ t: "lathe", p, prof: [[0, 0], [R * 0.3, 0], [R, depth], [R, depth + k], [R - k, depth + k], [R * 0.3 - k, k], [0, k]], c });
/** A bell (upside-down cup) hanging at p: mouth radius R, height H. */
const bell = (p, R, H, c = 1, k = 0.03) => ({ t: "lathe", p: [p[0], p[1] - H, p[2]], prof: [[0, H + k], [R * 0.45, H + k], [R * 0.8, H * 0.55], [R, 0], [R - k, 0], [R * 0.8 - k, H * 0.55], [R * 0.45 - k, H], [0, H]], c });
/** A flower of n petals round p, petals tilted out by tilt degrees, length L. */
const flower = (p, n, L, c = 1, tilt = 20, w = 0.45, phase = 0, glass = false) => Array.from({ length: n }, (_, i) => {
  const a = phase + (360 * i) / n;
  if (tilt === "face") return { t: "petal", p: [r3(p[0] + Math.cos(a * D2R) * L * 0.5), r3(p[1] + Math.sin(a * D2R) * L * 0.5), p[2]], s: [L * 0.5, L * w * 0.5, 0.025], rot: [0, 0, a], c, ...(glass ? { glass: true } : {}) };
  const cx = p[0] + Math.cos(a * D2R) * L * 0.5, cz = p[2] + Math.sin(a * D2R) * L * 0.5;
  return { t: "petal", p: [r3(cx), r3(p[1] + Math.sin(tilt * D2R) * L * 0.5), r3(cz)], s: [L * 0.5, 0.025, L * w * 0.5], rot: [0, -a, tilt], c, ...(glass ? { glass: true } : {}) };
});
/** Eyes on a face at p, looking along az (degrees), apart by w. */
const eyes = (p, az, w = 0.16, r = 0.07) => {
  const nx = Math.cos(az * D2R), nz = Math.sin(az * D2R), sx = -nz, sz = nx;
  return [-1, 1].flatMap((k) => [
    { t: "ball", p: [r3(p[0] + sx * k * w / 2), p[1], r3(p[2] + sz * k * w / 2)], r, c: "#ffffff" },
    { t: "ball", p: [r3(p[0] + sx * k * w / 2 + nx * r * 0.75), p[1], r3(p[2] + sz * k * w / 2 + nz * r * 0.75)], r: r * 0.45, c: "#16161c" },
  ]);
};

// ── the items ─────────────────────────────────────────────────────────────────────────────────────
// Each: id, name, zh (supplier's Chinese name), cat, size (as quoted), material, colors (default palette), build().
const steelFrp = "Carbon steel (hot-dip galvanised) + FRP";

/** A post with a spray head that rains a curtain round it (bells, matchsticks, rattles). */
function headCurtain({ R = 0.22, n = 14, y, x = 0, z = 0, th = 172, H = 0.12, label = "Curtain" }) {
  return { key: "curtain", label, role: "curtain", H, dmm: 4, outlets: ringOut([x, y, z], R, n, th, { s: 0.02 }) };
}

/** A tipping bucket hung on a pivot at `at` (its centre), bottom radius r, top r2, height h; dumps toward +z. */
function tipBucket(key, at, r, r2, h, c = 2, { deg = 125, fillS = 24, n = 18, H = 0.35 } = {}) {
  const [x, y, z] = at, bottom = y - h * 0.55;
  const parts = [bucketShell([x, bottom, z], r, r2, h, c, 0.03, key), { t: "torus", p: [x, y, z], R: r2 + 0.03, r: 0.022, rot: [0, 90, 0], arc: 360, c: 3, m: key }];
  // Where the rim is once the bucket has tipped: the top centre turned about the pivot's x axis.
  const top = h * 0.45, a = deg * D2R, lipY = y + top * Math.cos(a) - r2 * Math.sin(a) * 0.4, lipZ = z + top * Math.sin(a) + r2 * 0.5;
  const outlets = Array.from({ length: n }, (_, i) => ({ p: [r3(x + (i / (n - 1) - 0.5) * r2 * 1.6), r3(lipY), r3(lipZ)], th: 155 + (i % 3) * 8, az: 90, s: 0.06 }));
  return { parts, move: { key, kind: "tip", at, axis: "x", deg, emitter: `${key}-dump`, fillS, h, r2, bottom: bottom - y },
    emitter: { key: `${key}-dump`, label: "Bucket dump", role: "dump", H, dmm: 30, outlets } };
}

/** A cartoon animal (or object) on a post that squirts from its mouth: head ball, body, eyes, mouth jet. */
function sprayer({ body = [], head, mouth, aim = 30, az = 90, H = 1.2, n = 1, label = "Mouth jet" }) {
  return { parts: [...body, ...(head ? [head] : [])], emitters: [{ key: "spray", label, role: "spray", H, dmm: 10, outlets: fanOut(mouth, n, aim, aim + (n > 1 ? 18 : 0), az, 0.03) }] };
}

export const PLAY_CATEGORIES = [
  { id: "arches", label: "Spray arches" },
  { id: "small", label: "Small sprays" },
  { id: "buckets", label: "Rattles & buckets" },
  { id: "rotating", label: "Rotating sprays" },
  { id: "flowers", label: "Flowers & umbrellas" },
  { id: "characters", label: "Characters" },
  { id: "floor", label: "Floor jets" },
  { id: "slides", label: "Slides & towers" },
  { id: "fountains", label: "Fountains" },
  { id: "pools", label: "Pool equipment" },
  { id: "park", label: "Park furniture (no water)" },
];

export const PLAY_ITEMS = [
  // ── spray arches ──
  { id: "rainbow_spray", name: "Rainbow Spray", zh: "彩虹喷淋", cat: "arches", size: "W 2.19 m · H 1.905 m", material: "Carbon steel", colors: ["#e8622a", "#e8622a", "#f0b429", "#d94c1a"],
    build: () => {
      const R = 0.86, cy = 1.0;
      return { parts: [{ t: "tube", pts: arcPts(0, cy, R, -62, 242, 28), r: 0.06, c: 0 }, { t: "cone", p: [-0.62, 0, 0], r: 0.26, h: 0.5, c: 3 }, { t: "cone", p: [0.62, 0, 0], r: 0.26, h: 0.5, c: 3 }],
        emitters: [{ key: "spray", label: "Rainbow rain", role: "curtain", H: 0.6, dmm: 4,
          outlets: arcPts(0, cy, R - 0.06, 20, 160, 10).map(([x, y]) => ({ p: [x, y, 0], th: 155, az: x > 0 ? 180 : 0, s: 0.04 }))}] };
    } },
  { id: "cloud_arch", name: "Cloud Arch", zh: "云朵拱门", cat: "arches", size: "H 2.1 m · L 2.5 m · pipe Ø110", material: steelFrp, colors: ["#3f7fc4", "#2a4fa8", "#ffffff", "#1f3e86"],
    build: () => ({ parts: [post(-1.2, 0, 2.0, 0.055), post(1.2, 0, 2.0, 0.055), { t: "tube", pts: [[-1.2, 1.95, 0], [-1.1, 2.08, 0], [1.1, 2.08, 0], [1.2, 1.95, 0]], r: 0.055, c: 0 },
      ...[-0.75, -0.25, 0.25, 0.75].map((x) => ({ t: "ball", p: [x, 2.1, 0], r: 0.24, s: [1.2, 0.8, 0.8], c: 1 })), foot(-1.2, 0, 0.16, 1), foot(1.2, 0, 0.16, 1)],
      emitters: [{ key: "spray", label: "Cloud rain", role: "curtain", H: 0.15, dmm: 4, outlets: lineOut([-0.95, 1.95, 0], [0.95, 1.95, 0], 9, 178, 90, 0.02) }] }) },
  { id: "space_time_portal", name: "Space-time Portal", zh: "时空门", cat: "arches", size: "L 2.89 m · W 0.6 m · H 2.51 m", material: steelFrp, colors: ["#f4f4f4", "#e0445c", "#3aa0ff", "#f5c518"],
    build: () => {
      const arches = [-0.95, 0, 0.95];
      return { parts: arches.flatMap((x, i) => [{ t: "tube", pts: arcPts(x, 1.25, 0.95, 0, 180, 20), r: 0.07, c: 0 }, foot(x - 0.95, 0, 0.2, 1 + (i % 3), 0.42), foot(x + 0.95, 0, 0.2, 1 + ((i + 1) % 3), 0.42),
          post(x - 0.95, 0, 1.25, 0.07), post(x + 0.95, 0, 1.25, 0.07)]),
        emitters: [{ key: "spray", label: "Portal rain", role: "curtain", H: 0.4, dmm: 4, outlets: arches.flatMap((x) => arcPts(x, 1.25, 0.92, 25, 155, 6).map(([px, py]) => ({ p: [px, py, 0], th: 165, az: px > x ? 180 : 0, s: 0.03 }))) }] };
    } },
  { id: "ringing_bell_arch", name: "Ringing Bell Arch", zh: "摇铃拱门", cat: "arches", size: "H 2.1 m", material: steelFrp, colors: ["#f5a623", "#e23b3b", "#2f80ed", "#27ae60"],
    build: () => ({ parts: [{ t: "tube", pts: [[-1.0, 0, 0], [-1.08, 1.0, 0], [-0.9, 1.85, 0]], r: 0.075, c: 0 }, { t: "tube", pts: [[1.0, 0, 0], [1.08, 1.0, 0], [0.9, 1.85, 0]], r: 0.075, c: 0 },
      { t: "tube", pts: [[-0.9, 1.92, 0], [0.9, 1.92, 0]], r: 0.09, c: 1 }, ...[[-0.9, 1.92], [0.9, 1.92], [-1.05, 1.0], [1.05, 1.0]].map(([x, y], i) => ({ t: "ball", p: [x, y, 0], r: 0.11, c: 2 + (i % 2) })),
      foot(-1.0, 0, 0.24, 1), foot(1.0, 0, 0.24, 1)],
      emitters: [{ key: "spray", label: "Bell curtain", role: "curtain", H: 0.1, dmm: 3, outlets: lineOut([-0.7, 1.85, 0], [0.7, 1.85, 0], 12, 180, 90, 0.012) }] }) },
  { id: "swing_rattle", name: "Swing (rattle)", zh: "摇铃秋千", cat: "arches", size: "H 2.15 m", material: steelFrp, colors: ["#1e9e5a", "#e23b3b", "#2f80ed", "#f5a623"],
    build: () => ({ parts: [{ t: "tube", pts: [[-0.75, 0, 0], [-0.78, 1.4, 0], ...arcPts(0, 1.4, 0.78, 180, 0, 14).slice(1, -1), [0.78, 1.4, 0], [0.75, 0, 0]], r: 0.08, c: 0 },
      { t: "ball", p: [0, 2.2, 0], r: 0.14, c: 1 }, { t: "box", p: [0, 0.45, 0], s: [0.55, 0.06, 0.32], c: 2 }, { t: "tube", pts: [[-0.24, 0.46, 0], [-0.2, 2.1, 0]], r: 0.012, c: "#999999" }, { t: "tube", pts: [[0.24, 0.46, 0], [0.2, 2.1, 0]], r: 0.012, c: "#999999" },
      foot(-0.75, 0, 0.22, 3), foot(0.75, 0, 0.22, 3)],
      emitters: [{ key: "spray", label: "Swing shower", role: "curtain", H: 0.12, dmm: 4, outlets: ringOut([0, 2.08, 0], 0.12, 8, 175, { s: 0.03 }) }] }) },
  { id: "alien_spray_a", name: "Alien Water Spray A", zh: "异形喷水A", cat: "arches", size: "L 1.28 m · W 0.61 m · H 2.26 m", material: steelFrp, colors: ["#ffffff", "#e85a9b", "#3aa0ff", "#5b2a86"],
    build: () => ({ parts: [{ t: "tube", pts: [[-0.4, 0.4, 0], [-0.42, 1.5, 0], ...arcPts(0, 1.5, 0.42, 180, 0, 10).slice(1, -1), [0.42, 1.5, 0], [0.42, 0.4, 0]], r: 0.13, c: 0 },
      { t: "lathe", p: [-0.4, 0, 0], prof: [[0, 0], [0.32, 0], [0.18, 0.25], [0.14, 0.45], [0, 0.45]], c: 1 }, { t: "lathe", p: [0.42, 0, 0], prof: [[0, 0], [0.34, 0], [0.2, 0.25], [0.14, 0.45], [0, 0.45]], c: 3 },
      { t: "cyl", p: [-0.4, 0.9, 0], r: 0.14, h: 0.3, c: 2 }],
      emitters: [{ key: "spray", label: "Mist arch", role: "curtain", H: 0.9, dmm: 3, outlets: arcPts(0, 1.5, 0.55, 20, 160, 9).map(([x, y]) => ({ p: [x, y, 0], th: 30, az: x > 0 ? 0 : 180, s: 0.05 })) }] }) },

  // ── small sprays (ground level, toddlers) ──
  ...[
    ["crown_sand_hammer", "Crown Sand Hammer", "皇冠沙锤", ["#f08a24", "#f5b041", "#ffffff", "#d35400"], "crown"],
    ["steering_wheel_sand_hammer", "Steering Wheel Sand Hammer", "方向盘沙锤", ["#e84393", "#c2185b", "#ffffff", "#ad1457"], "wheel"],
    ["solid_sand_hammer", "Solid Sand Hammer", "实心沙锤", ["#e84393", "#c2185b", "#ffffff", "#ad1457"], "disc"],
    ["round_sand_hammer", "Round Sand Hammer", "圆形沙锤", ["#f5b800", "#1f6f78", "#ffffff", "#e67e22"], "round"],
  ].map(([id, name, zh, colors, head]) => ({ id, name, zh, cat: "small", size: head === "round" ? "H 0.5 m · Ø 0.51 m" : "H 0.5 m", material: head === "round" ? "Fiberglass" : steelFrp, colors,
    build: () => {
      const top = 0.5;
      const body = head === "round"
        ? [{ t: "lathe", p: [0, 0, 0], prof: [[0, 0], [0.2, 0], [0.12, 0.12], [0.09, 0.22], [0.16, 0.32], [0.25, 0.42], [0.25, 0.47], [0, 0.47]], c: 0 }, { t: "lathe", p: [0, 0.42, 0], prof: [[0, 0], [0.25, 0], [0.25, 0.06], [0, 0.06]], c: 1 }]
        : [foot(0, 0, 0.16, 0, 0.12), { t: "lathe", p: [0, 0, 0], prof: [[0, 0], [0.09, 0], [0.05, 0.15], [0.05, top - 0.08], [0, top - 0.08]], c: 0 },
          ...(head === "crown" ? [{ t: "ball", p: [0, top - 0.05, 0], r: 0.09, c: 1 }, ...Array.from({ length: 7 }, (_, i) => ({ t: "cone", p: [r3(0.07 * Math.cos(i * 0.9)), top - 0.04, r3(0.07 * Math.sin(i * 0.9))], r: 0.035, h: 0.12, c: 1 }))]
            : head === "wheel" ? [{ t: "torus", p: [0, top, 0], R: 0.16, r: 0.03, rot: [90, 0, 0], c: 1 }, { t: "tube", pts: [[-0.16, top, 0], [0.16, top, 0]], r: 0.02, c: 1 }]
              : [{ t: "lathe", p: [0.02, top - 0.12, 0], prof: [[0, 0], [0.2, 0], [0.2, 0.05], [0, 0.05]], c: 1, rot: [0, 0, 70] }])];
      const n = head === "disc" ? 7 : 10;
      const outlets = head === "disc" ? fanOut([0.06, top, 0], n, 35, 75, 0, 0.03).map((o, i) => ({ ...o, az: -40 + i * 13 }))
        : ringOut([0, top + 0.02, 0], head === "wheel" ? 0.16 : 0.1, n, 62, { s: 0.03 });
      return { parts: body, emitters: [{ key: "spray", label: "Sand-hammer arcs", role: "spray", H: 0.55, dmm: 4, outlets }] };
    } })),
  { id: "y_bar", name: "Y-Bar", zh: "Y型棒", cat: "small", size: "H 1.3 m · reach 0.785 m", material: "Fiberglass", colors: ["#f5b800", "#e23b3b", "#2bb673", "#e67e22"],
    build: () => ({ parts: [foot(0, 0, 0.22, 3, 0.1), { t: "tube", pts: [[0, 0, 0], [0, 0.6, 0], [-0.1, 0.9, 0], [-0.32, 1.15, 0]], r: 0.06, c: 0 }, { t: "tube", pts: [[0, 0.6, 0], [0.12, 0.9, 0], [0.3, 1.05, 0]], r: 0.05, c: 0 },
      { t: "ball", p: [-0.35, 1.2, 0], r: 0.13, c: 1 }, { t: "ball", p: [0.32, 1.08, 0], r: 0.08, c: 2 }],
      emitters: [{ key: "spray", label: "Y arcs", role: "spray", H: 0.9, dmm: 6, outlets: [{ p: [-0.45, 1.25, 0], th: 55, az: 180, s: 0.03 }, { p: [0.4, 1.1, 0], th: 50, az: 0, s: 0.03 }] }] }) },
  { id: "compact_car", name: "Compact Car", zh: "小汽车", cat: "small", size: "L 2.0 m · W 0.325–0.69 m", material: "Fiberglass", colors: ["#e23b3b", "#f5b800", "#2f80ed", "#1e9e5a"],
    build: () => ({ parts: [{ t: "ball", p: [0, 0.35, 0], r: 0.5, s: [2.0, 0.55, 0.7], c: 0 }, { t: "ball", p: [0.1, 0.52, 0], r: 0.22, s: [1.2, 0.8, 1.0], c: 1 },
      ...[[-0.65, 0.32], [-0.65, -0.32], [0.6, 0.32], [0.6, -0.32]].map(([x, z], i) => ({ t: "torus", p: [x, 0.2, z], R: 0.14, r: 0.07, rot: [0, 0, 0], c: i % 2 ? 2 : 3 })), { t: "tube", pts: [[-0.7, 0.55, 0], [-0.8, 0.95, 0]], r: 0.03, c: 2 }, { t: "ball", p: [-0.8, 0.98, 0], r: 0.06, c: 0 }],
      emitters: [{ key: "spray", label: "Car arch jets", role: "spray", H: 1.0, dmm: 5, outlets: fanOut([-0.8, 1.0, 0], 4, 25, 50, 0, 0.03).map((o, i) => ({ ...o, p: [-0.8, 1.0, r3(-0.06 + i * 0.04)] })) }] }) },
  { id: "water_cannon", name: "Water Cannon", zh: "水炮", cat: "small", size: "L 0.7 m · W 0.3 m · H 1.2 m", material: steelFrp, colors: ["#ffffff", "#f5c518", "#2f80ed", "#e23b3b"],
    build: () => ({ parts: [post(0, 0, 0.9, 0.05, 2), foot(0, 0, 0.16, 2, 0.1), { t: "cyl", p: [0, 0.86, 0], r: 0.12, h: 0.12, c: 1 },
      { t: "tube", pts: [[-0.3, 1.02, 0], [0.38, 1.1, 0]], r: 0.07, c: 0 }, { t: "torus", p: [-0.05, 1.03, 0], R: 0.16, r: 0.035, rot: [0, 90, 0], c: 1 }, { t: "cyl", p: [0.38, 1.04, 0], r: 0.045, h: 0.12, c: 3, rot: [0, 0, -84] }],
      emitters: [{ key: "spray", label: "Cannon shot", role: "spray", H: 2.6, dmm: 10, outlets: [{ p: [0.48, 1.11, 0], th: 78, az: 0, s: 0.015 }] }] }) },
  { id: "hedgehog_spray", name: "Hedgehog Spray", zh: "水刺猬", cat: "small", size: "Ø 0.8 m", material: "FRP", colors: ["#f5c518", "#e8a317", "#ffffff", "#c47f00"],
    build: () => {
      const spikes = []; for (let i = 0; i < 30; i++) { const a = i * 137.5, e = 12 + (i % 5) * 15; const x = 0.4 * Math.cos(e * D2R) * Math.cos(a * D2R), z = 0.4 * Math.cos(e * D2R) * Math.sin(a * D2R), y = 0.4 * Math.sin(e * D2R) * 0.85; spikes.push([r3(x), r3(y), r3(z), e, a]); }
      return { parts: [{ t: "ball", p: [0, 0, 0], r: 0.4, s: [1, 0.85, 1], c: 0 }, ...spikes.map(([x, y, z, e, a]) => ({ t: "cone", p: [x, y, z], r: 0.025, h: 0.1, c: 1, rot: [0, -a, -(90 - e)] }))],
        emitters: [{ key: "spray", label: "Hedgehog spines", role: "spray", H: 0.45, dmm: 3, outlets: spikes.filter((_, i) => i % 2 === 0).map(([x, y, z, e, a]) => ({ p: [x, y + 0.03, z], th: 90 - e * 0.8, az: a, s: 0.03 })) }] };
    } },
  { id: "pencil", name: "Pencil", zh: "铅笔", cat: "small", size: "H 2.4 m · Ø 0.5 m", material: "FRP", colors: ["#7b4fc9", "#f5b800", "#e84393", "#ffffff"],
    build: () => ({ parts: [{ t: "cyl", p: [0, 0, 0], r: 0.25, h: 1.9, c: 0 }, { t: "cone", p: [0, 1.9, 0], r: 0.25, h: 0.35, c: 1 }, { t: "cone", p: [0, 2.13, 0], r: 0.07, h: 0.12, c: 3 }, { t: "cyl", p: [0, 0, 0], r: 0.27, h: 0.18, c: 2 }, ...eyes([0, 1.4, 0.24], 90, 0.18, 0.07)],
      emitters: [{ key: "spray", label: "Pencil tip spray", role: "spray", H: 0.8, dmm: 4, outlets: ringOut([0, 2.2, 0], 0.03, 6, 40, { s: 0.04 }) }] }) },

  // ── rattles and tipping buckets ──
  ...(() => {
    const one = (id, name, zh, H, arms, colors) => ({ id, name, zh, cat: "buckets", size: `H ${H.toFixed(1)} m`, material: "Fiberglass", colors,
      build: () => {
        const parts = [{ t: "tube", pts: [[0, 0, 0], [0.05, H * 0.45, 0], [-0.03, H * 0.85, 0], [0, H - 0.1, 0]], r: 0.07, c: 0 }, foot(0, 0, 0.3, 1, 0.12), { t: "ball", p: [0, H, 0], r: 0.14, c: 2 }];
        const outlets = [];
        for (const side of arms) {
          const x = side * 0.5;
          parts.push({ t: "tube", pts: [[0, H - 0.35, 0], [x * 0.6, H - 0.33, 0], [x, H - 0.3, 0]], r: 0.04, c: 0 }, { t: "lathe", p: [x, H - 0.33, 0], prof: [[0, 0], [0.32, 0], [0.32, 0.05], [0, 0.07]], c: 3 });
          outlets.push(...ringOut([x, H - 0.34, 0], 0.27, 16, 179, { s: 0.012 }));
        }
        return { parts, emitters: [{ key: "curtain", label: "Rattle curtain", role: "curtain", H: 0.08, dmm: 3, outlets }] };
      } });
    return [one("unilateral_ringer", "Unilateral Ringer", "单侧摇铃", 3.0, [1], ["#c0392b", "#1f3e86", "#222222", "#e23b3b"]),
      one("bilateral_rattles", "Bilateral Rattles", "双侧摇铃", 3.0, [-1, 1], ["#1f3e86", "#c0392b", "#e67e22", "#1e9e5a"])];
  })(),
  { id: "bell_peg", name: "Bell Peg", zh: "摇铃锤", cat: "buckets", size: "H 2.95 m", material: "Fiberglass", colors: ["#f5a623", "#e85a9b", "#2f80ed", "#c0392b"],
    build: () => ({ parts: [post(0, 0, 2.7, 0.07, 0), foot(0, 0, 0.22, 3, 0.12), { t: "tube", pts: [[-0.45, 2.75, 0], [0.45, 2.75, 0]], r: 0.04, c: 2 }, { t: "ball", p: [-0.45, 2.75, 0], r: 0.17, c: 1 }, { t: "ball", p: [0.45, 2.75, 0], r: 0.17, c: 1 }, { t: "ball", p: [0, 2.8, 0], r: 0.1, c: 3 }, { t: "torus", p: [0.05, 1.1, 0.07], R: 0.08, r: 0.025, c: 1 }],
      emitters: [{ key: "spray", label: "Bell arcs", role: "spray", H: 0.5, dmm: 5, outlets: [-1, 1].flatMap((k) => fanOut([k * 0.5, 2.7, 0], 4, 95, 130, k > 0 ? 0 : 180, 0.04).map((o, i) => ({ ...o, p: [k * 0.5, 2.7, r3(-0.12 + i * 0.08)] }))) }] }) },
  { id: "rattlesnake_small_tipping_bucket", name: "Small Tipping Bucket Rattle", zh: "摇铃小翻桶", cat: "buckets", size: "H 3.3 m", material: "Fiberglass", colors: ["#1f6f4a", "#c0392b", "#1f3e86", "#f5a623"],
    build: () => {
      const b = tipBucket("bucket", [0.42, 2.55, 0], 0.16, 0.24, 0.38, 2, { deg: 120, fillS: 14, n: 10, H: 0.25 });
      return { parts: [{ t: "tube", pts: [[0, 0, 0], [0.06, 1.6, 0], [-0.04, 2.8, 0], [0, 3.15, 0]], r: 0.07, c: 0 }, foot(0, 0, 0.3, 1, 0.12), { t: "ball", p: [0, 3.2, 0], r: 0.13, c: 3 },
        { t: "tube", pts: [[0, 2.6, 0], [0.42, 2.58, 0]], r: 0.03, c: 0 }, { t: "tube", pts: [[0, 2.9, 0], [-0.3, 3.0, 0]], r: 0.03, c: 0 }, { t: "ball", p: [-0.32, 3.02, 0], r: 0.1, c: 1 }, ...b.parts],
        moves: [b.move], emitters: [b.emitter, { key: "drip", label: "Rattle drips", role: "curtain", H: 0.1, dmm: 3, outlets: ringOut([-0.32, 2.95, 0], 0.08, 6, 178, { s: 0.02 }) }] };
    } },
  { id: "rattle_tumble_bucket", name: "Rattle Tumble Bucket", zh: "摇铃大翻桶", cat: "buckets", size: "H 3.95 m · bucket Ø 0.9 m", material: "Fiberglass", colors: ["#f5a623", "#1f6f78", "#c0392b", "#2f80ed"],
    build: () => {
      const b = tipBucket("bucket", [0, 3.15, 0], 0.32, 0.45, 0.62, 2, { deg: 130, fillS: 30, n: 22, H: 0.35 });
      return { parts: [{ t: "tube", pts: [[-0.7, 0, 0], [-0.78, 2.2, 0], [-0.6, 3.75, 0]], r: 0.09, c: 0 }, { t: "tube", pts: [[0.7, 0, 0], [0.78, 2.2, 0], [0.6, 3.75, 0]], r: 0.09, c: 1 },
        { t: "tube", pts: [[-0.62, 3.7, 0], [0.62, 3.7, 0]], r: 0.07, c: 3 }, { t: "tube", pts: [[-0.66, 3.15, 0], [0.66, 3.15, 0]], r: 0.035, c: "#9aa3ab" }, foot(-0.7, 0, 0.3, 2), foot(0.7, 0, 0.3, 2),
        dish([0, 1.5, 0], 0.55, 1), post(0, 0, 1.5, 0.05, 1), ...b.parts], moves: [b.move],
        emitters: [b.emitter, { key: "dish", label: "Dish overflow", role: "curtain", H: 0.08, dmm: 3, outlets: ringOut([0, 1.6, 0], 0.55, 18, 176, { s: 0.015 }) }] };
    } },
  { id: "leaf_rattles_turning_buckets", name: "Leaf Rattles Turning Buckets", zh: "树叶摇铃翻水桶", cat: "buckets", size: "H 3.86 m · bucket Ø 0.9 m", material: steelFrp, colors: ["#2f9bd6", "#3cb371", "#d94c1a", "#1f6f78"],
    build: () => {
      const b = tipBucket("bucket", [0.1, 3.0, 0.2], 0.32, 0.45, 0.6, 2, { deg: 130, fillS: 30, n: 22, H: 0.35 });
      return { parts: [{ t: "tube", pts: [[-0.6, 0, 0], [-0.7, 2.0, 0], [-0.4, 3.3, 0], [0.1, 3.5, 0.2]], r: 0.08, c: 0 }, { t: "tube", pts: [[0.7, 0, 0], [0.75, 1.8, 0], [0.5, 3.0, 0.2]], r: 0.08, c: 0 },
        foot(-0.6, 0, 0.26, 3), foot(0.7, 0, 0.26, 3), { t: "petal", p: [-0.6, 3.75, 0], s: [0.45, 0.03, 0.25], rot: [0, 30, 25], c: 1 }, { t: "petal", p: [0.95, 2.35, 0.1], s: [0.55, 0.03, 0.4], rot: [0, -20, -8], c: 1 },
        { t: "tube", pts: [[0.1, 3.5, 0.2], [0.1, 3.0, 0.2]], r: 0.03, c: "#9aa3ab" }, ...b.parts], moves: [b.move],
        emitters: [b.emitter, { key: "leaf", label: "Leaf rain", role: "curtain", H: 0.1, dmm: 3, outlets: ringOut([0.95, 2.3, 0.1], 0.32, 14, 177, { s: 0.015 }) }] };
    } },
  { id: "two_bucket_spray", name: "2 Bucket Spray", zh: "趣味翻水桶", cat: "buckets", size: "H 3.0 m · W 2.6 m · buckets Ø 0.4 × 0.4 m", material: steelFrp, colors: ["#f5c518", "#e8622a", "#e23b3b", "#9aa3ab"],
    build: () => {
      const b1 = tipBucket("bucketA", [-0.55, 2.45, 0], 0.15, 0.2, 0.4, 1, { deg: 120, fillS: 12, n: 10, H: 0.25 }), b2 = tipBucket("bucketB", [0.55, 2.45, 0], 0.15, 0.2, 0.4, 1, { deg: 120, fillS: 16, n: 10, H: 0.25 });
      return { parts: [{ t: "tube", pts: [[-1.3, 0, 0], [-1.3, 2.75, 0], [-1.15, 2.95, 0], [1.15, 2.95, 0], [1.3, 2.75, 0], [1.3, 0, 0]], r: 0.075, c: 0 },
        { t: "tube", pts: [[-0.55, 2.95, 0], [-0.55, 2.45, 0]], r: 0.015, c: 3 }, { t: "tube", pts: [[0.55, 2.95, 0], [0.55, 2.45, 0]], r: 0.015, c: 3 }, { t: "torus", p: [-1.3, 1.3, 0.12], R: 0.09, r: 0.02, c: 2 }, ...b1.parts, ...b2.parts],
        moves: [b1.move, b2.move], emitters: [b1.emitter, b2.emitter] };
    } },
  { id: "six_bucket_spray", name: "6 Bucket Spray", zh: "水翻阵", cat: "buckets", size: "H 4.0 m · short column 1.1 m · 6 buckets Ø 0.4 × 0.4 m", material: "Carbon steel (hot-dip galvanised)", colors: ["#1e9e5a", "#2f80ed", "#e8622a", "#f5c518"],
    build: () => {
      const bs = [0, 60, 120, 180, 240, 300].map((a, i) => { const R = 0.9, y = i % 2 ? 2.7 : 3.4, x = r3(R * Math.cos(a * D2R)), z = r3(R * Math.sin(a * D2R)); const b = tipBucket(`bucket${i + 1}`, [x, y, z], 0.15, 0.2, 0.4, 1 + (i % 3), { deg: 120, fillS: 10 + i * 3, n: 8, H: 0.25 }); return { a, x, y, z, b }; });
      return { parts: [post(0, 0, 4.0, 0.08, 0), foot(0, 0, 0.3, 0, 0.12), post(1.4, 0.6, 1.1, 0.06, 1), { t: "ball", p: [0, 4.05, 0], r: 0.12, c: 3 },
        ...bs.flatMap(({ x, y, z, b }) => [{ t: "tube", pts: [[0, y + 0.45, 0], [x * 0.7, y + 0.5, z * 0.7], [x, y + 0.45, z], [x, y + 0.05, z]], r: 0.03, c: 0 }, ...b.parts])],
        moves: bs.map(({ b }) => b.move), emitters: bs.map(({ b }) => b.emitter) };
    } },
  { id: "water_droplet", name: "Water Droplet", zh: "水滴", cat: "buckets", size: "L 2.0 m · W 0.6 m · H 4.0 m", material: steelFrp, colors: ["#ffffff", "#e85a9b", "#3aa0ff", "#f5c518"],
    build: () => {
      const b = tipBucket("bucket", [-0.55, 3.1, 0], 0.18, 0.26, 0.42, 3, { deg: 120, fillS: 18, n: 12, H: 0.25 });
      return { parts: [post(0, 0, 3.7, 0.09, 0), foot(0, 0, 0.25, 2, 0.12), { t: "tube", pts: [[-0.95, 3.6, 0], [0.75, 3.6, 0]], r: 0.07, c: 1 }, { t: "cone", p: [0.75, 3.6, 0], r: 0.08, h: 0.22, c: 2, rot: [0, 0, -90] },
        { t: "tube", pts: [[-0.55, 3.6, 0], [-0.55, 3.3, 0]], r: 0.02, c: 0 }, ...b.parts], moves: [b.move],
        emitters: [b.emitter, { key: "spray", label: "Droplet spout", role: "spray", H: 0.6, dmm: 8, outlets: [{ p: [0.96, 3.6, 0], th: 100, az: 0, s: 0.05 }] }] };
    } },
  { id: "water_plate", name: "Water Plate", zh: "水盘", cat: "buckets", size: "H 3.0 m · Ø 0.8 m", material: steelFrp, colors: ["#2b5fa8", "#d9e6f2", "#1f3e86", "#9aa3ab"],
    build: () => ({ parts: [post(0, 0, 2.85, 0.08, 0), foot(0, 0, 0.3, 2, 0.12), dish([0, 2.8, 0], 0.8, 1, 0.1)],
      emitters: [{ key: "curtain", label: "Plate overflow", role: "curtain", H: 0.06, dmm: 3, outlets: ringOut([0, 2.92, 0], 0.8, 32, 100, { s: 0.012 }) }] }) },
  { id: "water_mill", name: "Water Mill", zh: "水磨", cat: "rotating", size: "L 2.0 m · W 2.0 m · H 4.3 m", material: steelFrp, colors: ["#ffffff", "#2f80ed", "#f5c518", "#e8622a"],
    build: () => ({ parts: [post(0, 0, 4.0, 0.09, 0), foot(0, 0, 0.3, 3, 0.15), ...[2.3, 2.6, 2.9, 3.2].map((y, i) => ({ t: "torus", p: [0, y, 0], R: 0.16, r: 0.05, rot: [90, 0, 0], c: 1 + (i % 2) })),
      { t: "ball", p: [0, 3.6, 0], r: 0.22, c: 2 }, ...[0, 90, 180, 270].map((a) => ({ t: "tube", pts: [[0, 4.05, 0], [r3(0.8 * Math.cos(a * D2R)), 4.15, r3(0.8 * Math.sin(a * D2R))]], r: 0.03, c: 3, m: "rotor" })),
      { t: "ball", p: [0, 4.1, 0], r: 0.1, c: 3, m: "rotor" }],
      moves: [{ key: "rotor", kind: "spin", at: [0, 4.1, 0], rpm: 20 }],
      emitters: [{ key: "spray", label: "Mill arms", role: "spray", H: 0.6, dmm: 5, spin: "rotor", outlets: [0, 90, 180, 270].map((a) => ({ p: [r3(0.82 * Math.cos(a * D2R)), 4.15, r3(0.82 * Math.sin(a * D2R))], th: 115, az: a + 70, s: 0.05 })) }] }) },

  // ── rotating sprays ──
  { id: "high_rotate_spray", name: "High Rotate Spray", zh: "高位旋转喷淋", cat: "rotating", size: "H 3.0 m · Ø 0.5 m", material: "Carbon steel (hot-dip galvanised)", colors: ["#e84393", "#c2185b", "#f5c518", "#9aa3ab"],
    build: () => ({ parts: [post(0, 0, 2.55, 0.06, 0), foot(0, 0, 0.22, 1, 0.1), { t: "torus", p: [0, 2.8, 0], R: 0.22, r: 0.04, rot: [90, 0, 0], c: 0, m: "rotor" }, { t: "tube", pts: [[0, 2.55, 0], [0, 2.8, 0]], r: 0.03, c: 0 }],
      moves: [{ key: "rotor", kind: "spin", at: [0, 2.8, 0], rpm: 24 }],
      emitters: [{ key: "spray", label: "Spinning ring", role: "spray", H: 1.1, dmm: 4, spin: "rotor", outlets: ringOut([0, 2.8, 0], 0.22, 8, 95, { s: 0.03 }).map((o) => ({ ...o, az: o.az + 60 })) }] }) },
  ...[
    ["rotating_snail_b", "Rotating Snail Spray B (upright)", "竖蜗牛", 1.09, ["#f5c518", "#e8622a", "#ffffff", "#c47f00"], "snailUp"],
    ["rotating_snail_a", "Rotating Snail Spray A (level)", "横蜗牛", 1.265, ["#f08a24", "#f5c518", "#ffffff", "#d35400"], "snail"],
    ["rotating_frog", "Rotating Frog Spray", "旋转青蛙", 0.6, ["#3cb043", "#2a8c34", "#ffffff", "#e84393"], "frog"],
    ["rotating_fish", "Rotating Fish Spray", "旋转小鱼", 0.7, ["#2f9bd6", "#e8622a", "#ffffff", "#1f6fa8"], "fish"],
    ["rotating_giraffe", "Rotating Giraffe Spray", "旋转长颈鹿", 1.35, ["#e8622a", "#f5c518", "#ffffff", "#c0392b"], "giraffe"],
  ].map(([id, name, zh, H, colors, kind]) => ({ id, name, zh, cat: "rotating", size: `H ${H} m · Ø 0.55 m`, material: steelFrp, colors,
    build: () => {
      const m = "rotor", top = H;
      const body = kind === "frog" ? [{ t: "lathe", p: [0, 0, 0], prof: [[0, 0], [0.12, 0], [0.08, 0.3], [0, 0.3]], c: 1 }, { t: "ball", p: [0, top - 0.18, 0], r: 0.28, s: [1, 0.45, 1], c: 0, m }, ...eyes([0.18, top - 0.02, 0], 0, 0.22, 0.08).map((e) => ({ ...e, m }))]
        : kind === "fish" ? [{ t: "lathe", p: [0, 0, 0], prof: [[0, 0], [0.12, 0], [0.06, 0.35], [0, 0.35]], c: 3 }, { t: "ball", p: [0, top - 0.25, 0], r: 0.25, c: 0, m }, { t: "petal", p: [-0.3, top - 0.25, 0], s: [0.14, 0.16, 0.02], c: 1, m }, ...eyes([0.15, top - 0.18, 0.16], 60, 0.1, 0.06).map((e) => ({ ...e, m }))]
          : kind === "giraffe" ? [{ t: "tube", pts: [[0, 0, 0], [0.04, 0.7, 0], [0, 1.15, 0]], r: 0.06, c: 0 }, foot(0, 0, 0.18, 3, 0.08), { t: "lathe", p: [0, 1.15, 0], prof: [[0, 0], [0.27, 0.06], [0.25, 0.1], [0, 0.12]], c: 1, m }, { t: "ball", p: [0, 1.27, 0], r: 0.07, c: 0, m }]
            : kind === "snail" ? [post(0, 0, 0.9, 0.05, 1), { t: "torus", p: [0, top - 0.25, 0], R: 0.18, r: 0.09, rot: [0, 0, 0], c: 0, m }, { t: "ball", p: [0, top - 0.25, 0], r: 0.11, c: 1, m }, { t: "tube", pts: [[0.25, top - 0.3, 0], [0.4, top - 0.1, 0]], r: 0.03, c: 1, m }]
              : [post(0, 0, 0.6, 0.05, 1), { t: "torus", p: [0, top - 0.3, 0], R: 0.17, r: 0.1, rot: [90, 0, 0], c: 0, m }, { t: "ball", p: [0, top - 0.3, 0], r: 0.1, c: 1, m }];
      const y = kind === "giraffe" ? 1.2 : kind === "fish" ? top - 0.2 : kind === "frog" ? top - 0.12 : top - 0.25;
      const R = kind === "giraffe" ? 0.27 : 0.28;
      return { parts: body, moves: [{ key: m, kind: "spin", at: [0, y, 0], rpm: 12 }],
        emitters: [{ key: "spray", label: "Spinning spray", role: "spray", H: kind === "giraffe" ? 0.35 : 0.8, dmm: 6, spin: m, outlets: (kind === "giraffe" ? ringOut([0, y, 0], R, 10, 110) : [{ p: [R, y, 0], th: 70, az: 20, s: 0.04 }, { p: [-R, y, 0], th: 75, az: 200, s: 0.04 }]) }] };
    } })),
  { id: "rotating_water_gun", name: "Rotating Water Gun", zh: "水枪组合", cat: "rotating", size: "H 1.2 m", material: "Carbon steel (hot-dip galvanised)", colors: ["#e23b3b", "#c0392b", "#f5c518", "#9aa3ab"],
    build: () => ({ parts: [post(0, 0, 0.75, 0.05, 3), foot(0, 0, 0.16, 3, 0.08), { t: "tube", pts: [[0, 0.75, 0], [0.12, 0.95, 0], ...arcPts(0.05, 0.95, 0.22, 0, 270, 10).slice(1)], r: 0.045, c: 0, m: "rotor" }],
      moves: [{ key: "rotor", kind: "spin", at: [0, 0.8, 0], rpm: 4 }],
      emitters: [{ key: "spray", label: "Gun jet", role: "spray", H: 1.8, dmm: 8, spin: "rotor", outlets: [{ p: [0.05, 0.73, 0], th: 72, az: 0, s: 0.015 }] }] }) },

  // ── flowers, umbrellas and mushrooms ──
  { id: "umbrella_rattles", name: "Umbrella Rattles", zh: "伞状摇铃", cat: "flowers", size: "H 3.1 m · Ø 1.8 m", material: "Fiberglass", colors: ["#e8622a", "#2a6f8a", "#f5c518", "#c0392b"],
    build: () => ({ parts: [{ t: "tube", pts: [[0, 0, 0], [0.12, 1.2, 0], [-0.05, 2.3, 0], [0, 2.75, 0]], r: 0.06, c: 0 }, foot(0, 0, 0.35, 3, 0.1), dome([0, 2.7, 0], 0.9, 0.32, 1), { t: "ball", p: [0, 3.08, 0], r: 0.1, c: 2 }],
      emitters: [{ key: "curtain", label: "Umbrella rain", role: "curtain", H: 0.1, dmm: 3, outlets: ringOut([0, 2.68, 0], 0.86, 28, 176, { s: 0.015 }) }] }) },
  { id: "water_umbrella", name: "Water Umbrella", zh: "水伞", cat: "flowers", size: "L 2.4 m · W 2.4 m · H 2.98 m", material: steelFrp, colors: ["#f2a7c3", "#e88db0", "#ffffff", "#d9608f"],
    build: () => ({ parts: [post(0, 0, 2.6, 0.08, 2), foot(0, 0, 0.3, 1, 0.12), dome([0, 2.55, 0], 1.2, 0.42, 0)],
      emitters: [{ key: "curtain", label: "Umbrella sheet", role: "curtain", H: 0.12, dmm: 3, outlets: ringOut([0, 2.56, 0], 1.18, 40, 150, { s: 0.02 }) }] }) },
  { id: "rain_mushroom", name: "Rain Mushroom", zh: "雨蘑菇", cat: "flowers", size: "H 2.3 m · Ø 1.6 m (sold as a set of 3)", material: "FRP", colors: ["#f5b800", "#e8622a", "#7b4fc9", "#2f80ed"],
    build: () => ({ parts: [{ t: "lathe", p: [0, 0, 0], prof: [[0, 0], [0.28, 0], [0.18, 0.2], [0.16, 1.9], [0, 1.9]], c: 2 }, dome([0, 1.85, 0], 0.8, 0.42, 0), ...[0, 72, 144, 216, 288].map((a, i) => ({ t: "ball", p: [r3(0.5 * Math.cos(a * D2R)), 2.12 - (i % 2) * 0.05, r3(0.5 * Math.sin(a * D2R))], r: 0.09, s: [1, 0.5, 1], c: 1 }))],
      emitters: [{ key: "curtain", label: "Mushroom rain", role: "curtain", H: 0.1, dmm: 3, outlets: ringOut([0, 1.84, 0], 0.77, 26, 176, { s: 0.015 }) }] }) },
  { id: "large_flower_a", name: "Large Flower A", zh: "大花朵A", cat: "flowers", size: "L 2.4 m · W 2.4 m · H 2.98 m", material: steelFrp, colors: ["#f2a7c3", "#ffffff", "#f5c518", "#e85a9b"],
    build: () => ({ parts: [post(0, 0, 2.7, 0.08, 1), foot(0, 0, 0.3, 0, 0.12), { t: "cyl", p: [0, 2.65, 0], r: 0.22, h: 0.15, c: 2 }, ...flower([0, 2.75, 0], 10, 1.2, 0, 18, 0.4), ...flower([0, 2.85, 0], 8, 0.5, 3, 25, 0.5, 20)],
      emitters: [{ key: "curtain", label: "Petal rain", role: "curtain", H: 0.15, dmm: 3, outlets: ringOut([0, 2.85, 0], 1.12, 20, 165, { s: 0.03 }) }] }) },
  { id: "flower_fountain", name: "Flower Fountain", zh: "花朵喷水", cat: "flowers", size: "L 1.2 m · W 0.7 m · H 3.4 m", material: steelFrp, colors: ["#f5c518", "#ffffff", "#5a3b1a", "#2bb673"],
    build: () => ({ parts: [post(0, 0, 2.9, 0.08, 1), foot(0, 0, 0.3, 3, 0.12), { t: "cyl", p: [0, 2.95, 0], r: 0.18, h: 0.12, c: 2, rot: [90, 0, 0] }, ...flower([0, 2.95, 0.05], 12, 0.6, 0, "face", 0.35)],
      emitters: [{ key: "spray", label: "Flower face spray", role: "spray", H: 0.8, dmm: 4, outlets: fanOut([0, 2.95, 0.12], 5, 60, 100, 90, 0.05).map((o, i) => ({ ...o, az: 60 + i * 15 })) }] }) },
  { id: "anthurium_flower", name: "Anthurium Flower Spray", zh: "红掌花", cat: "flowers", size: "H 3.0 m · flower 0.9 × 0.7 m", material: "Carbon steel (hot-dip galvanised) + PC", colors: ["#2bb673", "#f5c518", "#e8622a", "#1e9e5a"],
    build: () => ({ parts: [{ t: "tube", pts: [[0, 0, 0], [0.1, 1.5, 0], [0.4, 2.6, 0], [0.75, 2.85, 0]], r: 0.06, c: 0 }, foot(0, 0, 0.2, 3, 0.1), { t: "petal", p: [0.8, 2.85, 0], s: [0.45, 0.02, 0.35], rot: [0, 0, -25], c: 1, glass: true }, { t: "cone", p: [0.8, 2.86, 0], r: 0.04, h: 0.3, c: 2, rot: [0, 0, -50] }],
      emitters: [{ key: "spray", label: "Flower spray", role: "spray", H: 0.4, dmm: 4, outlets: fanOut([1.0, 2.95, 0], 4, 70, 110, 0, 0.05).map((o, i) => ({ ...o, az: -30 + i * 20 })) }] }) },
  { id: "sail_banner", name: "Sail Banner Spray", zh: "帆旗帜", cat: "flowers", size: "H 3.2 m · W 1.3 m", material: "Carbon steel (hot-dip galvanised)", colors: ["#2f80ed", "#ffffff", "#e8622a", "#1f3e86"],
    build: () => ({ parts: [post(0, 0, 3.2, 0.05, 0), foot(0, 0, 0.18, 0, 0.08), { t: "petal", p: [0.55, 2.4, 0], s: [0.55, 0.65, 0.01], c: 1, glass: true }, { t: "tube", pts: [[0, 1.75, 0], [1.2, 2.0, 0]], r: 0.025, c: 0 }],
      emitters: [{ key: "spray", label: "Mast spray", role: "spray", H: 1.2, dmm: 4, outlets: fanOut([0, 3.2, 0], 4, 30, 60, 180, 0.04).map((o, i) => ({ ...o, az: 150 + i * 20 })) }] }) },
  ...[["frangipani_3", "Frangipani Spray (three flowers)", "鸡蛋花（三片）", 3], ["frangipani_2", "Frangipani Spray (two flowers)", "鸡蛋花（双片）", 2], ["frangipani_1", "Frangipani Spray (one flower)", "单头鸡蛋花", 1]].map(([id, name, zh, n]) => ({
    id, name, zh, cat: "flowers", size: "H 3.0 m · flower Ø 0.72 m", material: "Carbon steel (hot-dip galvanised) + PC", colors: ["#2bb673", "#2f80ed", "#f5c518", "#e8622a"],
    build: () => {
      const heads = [[0.45, 2.9, 0, 1], [-0.5, 2.5, 0.2, 2], [0.1, 2.2, -0.45, 3]].slice(0, n);
      return { parts: [foot(0, 0, 0.22, 0, 0.1), ...heads.flatMap(([x, y, z, c]) => [{ t: "tube", pts: [[0, 0, 0], [0, 1.2, 0], [x * 0.6, y - 0.4, z * 0.6], [x, y, z]], r: 0.05, c: 0 }, ...flower([x, y + 0.04, z], 5, 0.36, c, 25, 0.6, 0, true), { t: "ball", p: [x, y + 0.05, z], r: 0.05, c: 2 }])],
        emitters: [{ key: "spray", label: "Flower sprays", role: "spray", H: 0.5, dmm: 4, outlets: heads.flatMap(([x, y, z]) => ringOut([x, y + 0.08, z], 0.05, 5, 55, { s: 0.04 })) }] };
    } })),
  { id: "sunflower_spray", name: "Sunflower Spray", zh: "太阳花喷淋", cat: "flowers", size: "H 2.65 m · ring Ø 1.5 m", material: "Carbon steel (hot-dip galvanised) + PC", colors: ["#f5c518", "#e8622a", "#2bb673", "#c47f00"],
    build: () => ({ parts: [{ t: "tube", pts: arcPts(0, 1.85, 0.75, 0, 360, 36), r: 0.04, c: 3 }, post(-0.75, 0, 1.85, 0.05, 2), post(0.75, 0, 1.85, 0.05, 2),
      ...flower([0, 1.85, 0], 8, 0.55, 0, "face", 0.5), { t: "cyl", p: [0, 1.85, -0.05], r: 0.12, h: 0.1, c: 1, rot: [90, 0, 0] },
      ...flower([0.5, 0.7, 0.1], 6, 0.35, 1, 20, 0.6, 0, true)],
      emitters: [{ key: "spray", label: "Sunflower ring", role: "spray", H: 0.5, dmm: 4, outlets: arcPts(0, 1.85, 0.75, 200, 340, 7).map(([x, y]) => ({ p: [x, y, 0], th: 160, az: x > 0 ? 180 : 0, s: 0.04 })) }] }) },
  { id: "bell_spray_a", name: "Bell Spray A (morning glory)", zh: "牵牛花", cat: "flowers", size: "H 2.7 m · W 1.5 m", material: "FRP", colors: ["#9bd13a", "#e85a9b", "#f5c518", "#2bb673"],
    build: () => ({ parts: [{ t: "tube", pts: [[0, 0, 0], [0.1, 1.2, 0], [-0.05, 2.1, 0], ...arcPts(0.3, 2.3, 0.3, 160, -30, 10).slice(1)], r: 0.08, c: 0 }, foot(0, 0, 0.3, 3, 0.1), bell([0.58, 2.15, 0], 0.32, 0.38, 1)],
      emitters: [{ key: "curtain", label: "Bell curtain", role: "curtain", H: 0.08, dmm: 3, outlets: ringOut([0.58, 1.78, 0], 0.3, 22, 178, { s: 0.012 }) }] }) },
  { id: "bell_spray_b", name: "Bell Spray B (phoenix bells)", zh: "凤舞铃", cat: "flowers", size: "H 3.1 m", material: "FRP", colors: ["#f5c518", "#e8622a", "#2f80ed", "#2bb673"],
    build: () => ({ parts: [{ t: "tube", pts: [[0, 0, 0], [0.05, 1.5, 0], [0, 2.7, 0], [0.5, 3.0, 0], [0.9, 2.85, 0]], r: 0.08, c: 0 }, { t: "tube", pts: [[0, 2.4, 0], [-0.4, 2.65, 0], [-0.7, 2.55, 0]], r: 0.06, c: 3 }, foot(0, 0, 0.3, 2, 0.1),
      bell([0.95, 2.82, 0], 0.22, 0.3, 1), bell([-0.72, 2.52, 0], 0.18, 0.25, 2)],
      emitters: [{ key: "curtain", label: "Bell curtains", role: "curtain", H: 0.08, dmm: 3, outlets: [...ringOut([0.95, 2.52, 0], 0.2, 16, 178, { s: 0.012 }), ...ringOut([-0.72, 2.27, 0], 0.16, 12, 178, { s: 0.012 })] }] }) },
  { id: "matchstick_a", name: "Matchstick A", zh: "火柴棒A", cat: "flowers", size: "H 2.36 m · L 1.0 m · Ø 110–300", material: steelFrp, colors: ["#f2a07b", "#e23b3b", "#d94c1a", "#ffffff"],
    build: () => ({ parts: [{ t: "tube", pts: [[0.4, 0, 0], [0.45, 0.9, 0], [0.15, 1.7, 0], [-0.2, 2.15, 0], [-0.45, 2.2, 0]], r: 0.06, c: 0 }, { t: "cone", p: [0.4, 0, 0], r: 0.15, h: 0.3, c: 2 }, { t: "ball", p: [-0.5, 2.22, 0], r: 0.15, s: [1.3, 0.9, 0.9], c: 1 }],
      emitters: [{ key: "curtain", label: "Match-head rain", role: "curtain", H: 0.35, dmm: 3, outlets: ringOut([-0.55, 2.12, 0], 0.1, 10, 165, { s: 0.03 }) }] }) },
  { id: "matchstick_b", name: "Matchstick B", zh: "火柴棒B", cat: "flowers", size: "H 1.96 m · L 0.865 m · Ø 110–300", material: steelFrp, colors: ["#5a8f3a", "#9bd13a", "#3a6b2a", "#ffffff"],
    build: () => ({ parts: [{ t: "tube", pts: [[-0.2, 0, 0], [-0.25, 0.7, 0], [0.0, 1.5, 0], [0.35, 1.85, 0]], r: 0.06, c: 0 }, { t: "cone", p: [-0.2, 0, 0], r: 0.15, h: 0.3, c: 2 }, { t: "lathe", p: [0.4, 1.6, 0], prof: [[0, 0], [0.12, 0.1], [0.14, 0.3], [0, 0.35]], c: 1 }],
      emitters: [{ key: "curtain", label: "Head curtain", role: "curtain", H: 0.4, dmm: 3, outlets: ringOut([0.4, 1.9, 0], 0.08, 10, 140, { s: 0.03 }) }] }) },
  { id: "butterfly_spray", name: "Butterfly Spray", zh: "蝴蝶喷水", cat: "flowers", size: "L 1.8 m · W 0.7 m · H 3.0 m", material: steelFrp, colors: ["#ffffff", "#e85a9b", "#7b4fc9", "#3aa0ff"],
    build: () => ({ parts: [{ t: "tube", pts: [[0, 0, 0], [0, 2.2, 0], [0.4, 2.85, 0], [0.9, 2.7, 0]], r: 0.08, c: 0 }, foot(0, 0, 0.25, 2, 0.12), { t: "petal", p: [1.05, 2.75, 0.25], s: [0.3, 0.02, 0.25], rot: [0, -30, 20], c: 1 }, { t: "petal", p: [1.05, 2.75, -0.25], s: [0.3, 0.02, 0.25], rot: [0, 30, 20], c: 2 }, { t: "ball", p: [1.0, 2.72, 0], r: 0.06, s: [2, 1, 1], c: 3 }],
      emitters: [{ key: "spray", label: "Wing drips", role: "curtain", H: 0.15, dmm: 4, outlets: [...ringOut([1.05, 2.7, 0.25], 0.18, 6, 170), ...ringOut([1.05, 2.7, -0.25], 0.18, 6, 170)] }] }) },
  ...[["butterfly_a", "Butterfly A", "蝴蝶A", 3.76], ["butterfly_b", "Butterfly B", "蝴蝶B", 3.33]].map(([id, name, zh, H]) => ({ id, name, zh, cat: "flowers", size: `H ${H} m · W 1.2 m · pipe Ø 89 × 4`, material: "Carbon steel (hot-dip galvanised) + FRP + PC", colors: ["#f5c518", "#e8622a", "#2bb673", "#9aa3ab"],
    build: () => ({ parts: [{ t: "tube", pts: [[0, 0, 0], [0.05, H - 0.9, 0], [0.3, H - 0.4, 0]], r: 0.045, c: 2 }, foot(0, 0, 0.18, 3, 0.08), { t: "petal", p: [0.3, H - 0.3, 0.35], s: [0.45, 0.01, 0.35], rot: [70, 0, 10], c: 0, glass: true }, { t: "petal", p: [0.3, H - 0.3, -0.35], s: [0.45, 0.01, 0.35], rot: [-70, 0, 10], c: 1, glass: true }, { t: "ball", p: [0.3, H - 0.3, 0], r: 0.06, s: [1, 3, 1], c: 2 }],
      emitters: [{ key: "spray", label: "Butterfly spray", role: "spray", H: 0.7, dmm: 4, outlets: [{ p: [0.3, H - 0.05, 0], th: 35, az: 0, s: 0.05 }, { p: [0.3, H - 0.05, 0], th: 35, az: 180, s: 0.05 }] }] }) })),
  { id: "alien_spout_b", name: "Alien Water Spout B", zh: "异形喷水B", cat: "small", size: "L 1.28 m · W 0.61 m · H 2.26 m", material: steelFrp, colors: ["#3aa0ff", "#f5c518", "#ffffff", "#e8622a"],
    build: () => ({ parts: [{ t: "lathe", p: [0, 0, 0], prof: [[0, 0], [0.3, 0], [0.16, 0.3], [0, 0.3]], c: 0 }, { t: "tube", pts: [[0, 0.3, 0], [0, 0.9, 0], [0.35, 1.3, 0], [0.0, 1.7, 0], [-0.3, 2.0, 0], [0.1, 2.2, 0]], r: 0.1, c: 1 }, { t: "cyl", p: [0, 0.6, 0], r: 0.11, h: 0.18, c: 2 }],
      emitters: [{ key: "spray", label: "Spout arcs", role: "spray", H: 1.0, dmm: 5, outlets: [{ p: [0.2, 2.2, 0], th: 60, az: 0, s: 0.03 }, { p: [-0.35, 2.0, 0], th: 65, az: 180, s: 0.03 }, { p: [0.35, 1.3, 0], th: 55, az: 20, s: 0.03 }] }] }) },
  { id: "alien_spout_c", name: "Alien Water Spout C", zh: "异形喷水C", cat: "small", size: "L 0.4 m · W 1.0 m · H 3.8 m", material: steelFrp, colors: ["#f5c518", "#ffffff", "#3aa0ff", "#e8622a"],
    build: () => ({ parts: [post(0, 0, 2.0, 0.12, 1), foot(0, 0, 0.3, 2, 0.12), { t: "tube", pts: Array.from({ length: 25 }, (_, i) => [r3(0.25 * Math.cos(i * 0.55)), r3(2.0 + i * 0.065), r3(0.25 * Math.sin(i * 0.55))]), r: 0.12, c: 0 }, { t: "ball", p: [0.2, 3.65, 0.1], r: 0.15, c: 3 }],
      emitters: [{ key: "spray", label: "Spiral top shower", role: "curtain", H: 0.4, dmm: 4, outlets: ringOut([0.2, 3.55, 0.1], 0.14, 10, 150, { s: 0.04 }) }] }) },

  // ── characters ──
  { id: "snail_spray", name: "Snail Spray", zh: "蜗牛戏水", cat: "characters", size: "H 2.1 m · W 1.8 m", material: "FRP", colors: ["#f5c518", "#d93b3b", "#e23b3b", "#ffffff"],
    build: () => ({ parts: [{ t: "ball", p: [0, 0.25, 0], r: 0.5, s: [1.8, 0.45, 0.8], c: 2 }, { t: "torus", p: [-0.25, 1.0, 0], R: 0.48, r: 0.22, rot: [0, 0, 0], c: 1 }, { t: "torus", p: [-0.25, 1.0, 0], R: 0.22, r: 0.16, c: 0 }, { t: "ball", p: [-0.25, 1.0, 0], r: 0.12, c: 1 },
      { t: "ball", p: [0.75, 1.0, 0], r: 0.3, c: 2 }, { t: "tube", pts: [[0.7, 1.25, 0.1], [0.75, 1.75, 0.18]], r: 0.03, c: 2 }, { t: "tube", pts: [[0.7, 1.25, -0.1], [0.75, 1.75, -0.18]], r: 0.03, c: 2 }, ...eyes([0.82, 1.82, 0], 0, 0.36, 0.11)],
      emitters: [{ key: "spray", label: "Antenna sprays", role: "spray", H: 1.4, dmm: 5, outlets: [{ p: [0.78, 1.82, 0.2], th: 35, az: 40, s: 0.03 }, { p: [0.78, 1.82, -0.2], th: 35, az: -40, s: 0.03 }, { p: [1.04, 0.95, 0], th: 60, az: 0, s: 0.03 }] }] }) },
  { id: "frog_prince", name: "Frog Prince Spray", zh: "青蛙王子", cat: "characters", size: "H 1.8 m · W 1.6 m", material: "FRP", colors: ["#3cb043", "#ffffff", "#f5c518", "#2a8c34"],
    build: () => ({ parts: [{ t: "ball", p: [0, 0, 0], r: 0.55, s: [1.2, 0.75, 1], c: 0 }, { t: "ball", p: [0.05, 0.95, 0], r: 0.48, s: [1, 0.8, 0.9], c: 0 }, { t: "ball", p: [0.15, 0.6, 0], r: 0.3, s: [1, 1.1, 0.8], c: 1 }, ...eyes([0.15, 1.48, 0], 0, 0.42, 0.14),
      { t: "torus", p: [0.05, 1.42, 0], R: 0.16, r: 0.04, rot: [90, 0, 0], c: 2 }, ...[[0.5, 0.15, 0.45], [0.5, 0.15, -0.45]].map((p) => ({ t: "ball", p, r: 0.18, s: [1.4, 0.5, 1], c: 3 }))],
      emitters: [{ key: "spray", label: "Frog mouth jet", role: "spray", H: 1.6, dmm: 8, outlets: [{ p: [0.5, 1.05, 0], th: 55, az: 0, s: 0.02 }] }] }) },
  { id: "lotus_leaf_frog", name: "Lotus Leaf Frog Spray", zh: "荷叶青蛙", cat: "characters", size: "H 1.8 m · leaf 1.0 m · frog 0.8 m", material: "FRP", colors: ["#3cb043", "#2a8c34", "#ffffff", "#7b4fc9"],
    build: () => ({ parts: [{ t: "lathe", p: [0, 0, 0], prof: [[0, 0], [1.0, 0.05], [1.0, 0.12], [0, 0.1]], c: 1 }, { t: "ball", p: [0, 0.5, 0], r: 0.4, s: [1, 1.1, 0.9], c: 0 }, { t: "ball", p: [0.05, 1.25, 0], r: 0.38, s: [1.1, 0.85, 1], c: 0 }, ...eyes([0.2, 1.6, 0], 0, 0.36, 0.13), { t: "torus", p: [0.1, 0.9, 0], R: 0.22, r: 0.05, rot: [90, 0, 0], c: 3 }],
      emitters: [{ key: "spray", label: "Frog mouth jet", role: "spray", H: 1.4, dmm: 8, outlets: [{ p: [0.42, 1.2, 0], th: 55, az: 0, s: 0.02 }] }] }) },
  { id: "kangaroo_spray", name: "Kangaroo Spray", zh: "袋鼠喷水", cat: "characters", size: "H 1.8 m · L 1.5 m · W 0.85 m", material: "FRP", colors: ["#8e6cc9", "#b49ae0", "#ffffff", "#5b3fa0"],
    build: () => ({ parts: [{ t: "ball", p: [0, 0.2, 0], r: 0.4, s: [1, 1.5, 0.8], c: 0 }, { t: "tube", pts: [[-0.3, 0.3, 0], [-0.7, 0.15, 0], [-0.9, 0.3, 0]], r: 0.08, c: 0 }, { t: "ball", p: [0.15, 1.25, 0], r: 0.2, s: [1.4, 1, 0.9], c: 0 }, { t: "petal", p: [0.05, 1.55, 0.08], s: [0.05, 0.18, 0.03], c: 1 }, { t: "petal", p: [0.05, 1.55, -0.08], s: [0.05, 0.18, 0.03], c: 1 }, ...eyes([0.3, 1.35, 0], 0, 0.16, 0.05), { t: "ball", p: [0.25, 0.6, 0], r: 0.15, c: 1 }],
      emitters: [{ key: "spray", label: "Kangaroo jet", role: "spray", H: 1.3, dmm: 8, outlets: [{ p: [0.45, 1.22, 0], th: 60, az: 0, s: 0.02 }] }] }) },
  { id: "hippocampal_spray", name: "Seahorse Spray", zh: "卡通海马", cat: "characters", size: "H 2.1 m · L 0.7 m · W 0.4 m", material: "FRP", colors: ["#2f80ed", "#e85a9b", "#f5c518", "#1f6fa8"],
    build: () => ({ parts: [{ t: "tube", pts: [[0.1, 0.1, 0], [-0.15, 0.2, 0], [-0.05, 0.5, 0], [0.1, 1.0, 0], [0.0, 1.5, 0], [0.15, 1.8, 0]], r: 0.16, c: 0 }, { t: "ball", p: [0.2, 1.85, 0], r: 0.2, s: [1.3, 1, 0.8], c: 0 }, { t: "tube", pts: [[0.35, 1.8, 0], [0.55, 1.75, 0]], r: 0.06, c: 0 },
      { t: "petal", p: [-0.18, 1.3, 0], s: [0.06, 0.35, 0.02], c: 1 }, { t: "ball", p: [0.18, 2.06, 0], r: 0.08, c: 2 }, ...eyes([0.3, 1.92, 0], 0, 0.2, 0.06), { t: "lathe", p: [0, 0, 0], prof: [[0, 0], [0.3, 0], [0.25, 0.12], [0, 0.12]], c: 3 }],
      emitters: [{ key: "spray", label: "Seahorse jet", role: "spray", H: 1.3, dmm: 8, outlets: [{ p: [0.58, 1.76, 0], th: 70, az: 0, s: 0.02 }] }] }) },
  ...[["dolphin_spray", "Dolphin Spray", "海豚喷淋", 1.32, 0.85, ["#c9ced6", "#ffffff", "#e8622a", "#7f8a96"]], ["clownfish_spray", "Clownfish Spray", "小丑鱼喷淋", 1.48, 0.8, ["#f5c518", "#ffffff", "#e8622a", "#e23b3b"]], ["swordfish_spray", "Swordfish Spray", "箭鱼喷淋", 1.28, 0.7, ["#f5c518", "#2f80ed", "#2bb673", "#e8622a"]]].map(([id, name, zh, H, L, colors]) => ({
    id, name, zh, cat: "characters", size: `L ${L} m · H ${H} m`, material: steelFrp, colors,
    build: () => ({ parts: [{ t: "tube", pts: [[0, 0, 0], [0.05, H * 0.5, 0], [0, H - 0.25, 0]], r: 0.05, c: 3 }, foot(0, 0, 0.16, 3, 0.08), { t: "ball", p: [0, H - 0.15, 0], r: L / 2, s: [1, id === "clownfish_spray" ? 0.55 : 0.32, 0.3], c: 0 },
      { t: "petal", p: [-L / 2, H - 0.12, 0], s: [0.14, 0.14, 0.02], rot: [0, 0, 20], c: 1 }, ...(id === "swordfish_spray" ? [{ t: "cone", p: [L / 2 - 0.02, H - 0.15, 0], r: 0.03, h: 0.4, c: 1, rot: [0, 0, -90] }] : []), ...eyes([L * 0.3, H - 0.08, 0], 0, 0.16, 0.05)],
      emitters: [{ key: "spray", label: "Fish jet", role: "spray", H: 1.1, dmm: 6, outlets: [{ p: [L / 2 + (id === "swordfish_spray" ? 0.4 : 0.02), H - 0.1, 0], th: 62, az: 0, s: 0.02 }] }] }) })),
  ...[["grape", "Grape (slide)", "葡萄", 3.3, 2.152, ["#6b3fa0", "#2bb673", "#f5c518", "#8e5cc9"], "grape"], ["pineapple", "Pineapple (slide)", "菠萝", 3.68, 2.1, ["#f5b800", "#2bb673", "#e8622a", "#c47f00"], "pineapple"], ["strawberry", "Strawberry (slide)", "草莓", 3.23, 2.15, ["#e23b3b", "#2bb673", "#f5c518", "#ffffff"], "strawberry"]].map(([id, name, zh, H, W, colors, kind]) => ({
    id, name, zh, cat: "characters", size: `W ${W} m · H ${H} m`, material: "FRP", colors,
    build: () => {
      const body = kind === "grape" ? Array.from({ length: 14 }, (_, i) => { const row = [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 3, 3, 4][i], k = i - [0, 0, 0, 0, 4, 4, 4, 4, 8, 8, 8, 11, 11, 13][i]; const n = [4, 4, 3, 2, 1][row], a = (k / n) * 360 + row * 30, R = [0.55, 0.5, 0.4, 0.25, 0][row]; return { t: "ball", p: [r3(R * Math.cos(a * D2R)), r3(2.6 - row * 0.45), r3(R * Math.sin(a * D2R))], r: 0.45, c: 0 }; })
        : kind === "pineapple" ? [{ t: "ball", p: [0, 1.7, 0], r: 0.85, s: [1, 1.25, 1], c: 0 }, ...Array.from({ length: 9 }, (_, i) => ({ t: "petal", p: [r3(0.2 * Math.cos(i * 0.7)), 3.05, r3(0.2 * Math.sin(i * 0.7))], s: [0.08, 0.5, 0.02], rot: [0, -(i * 40), 15 + (i % 3) * 10], c: 1 }))]
          : [{ t: "ball", p: [0, 1.65, 0], r: 0.95, s: [1, 1.15, 1], c: 0 }, ...Array.from({ length: 6 }, (_, i) => ({ t: "petal", p: [r3(0.3 * Math.cos(i * 1.05)), 2.72, r3(0.3 * Math.sin(i * 1.05))], s: [0.3, 0.02, 0.1], rot: [0, -(i * 60), -15], c: 1 })), { t: "cyl", p: [0, 2.7, 0], r: 0.05, h: 0.3, c: 1 }];
      return { parts: [...body, ...eyes([0.25, 2.25, 0.8], 90, 0.4, 0.15), { t: "trough", pts: [[0, 1.4, 0.55], [0, 0.9, 1.3], [0, 0.25, 2.0], [0, 0.15, 2.3]], w: 0.55, h: 0.18, c: 2 }],
        emitters: [{ key: "spray", label: "Top spray", role: "spray", H: 0.8, dmm: 5, outlets: ringOut([0, kind === "pineapple" ? 3.4 : 3.1, 0], 0.08, 6, 50, { s: 0.04 }) }, { key: "slide", label: "Slide water", role: "spray", H: 0.12, dmm: 8, outlets: [{ p: [0, 1.5, 0.55], th: 120, az: 90, s: 0.05 }] }] };
    } })),
  { id: "sailing_combination", name: "Sailing Combination", zh: "帆船组合", cat: "characters", size: "H 3.184 m · L 5.535 m · W 1.714 m", material: "Carbon steel (hot-dip galvanised) + PC", colors: ["#e8622a", "#ffffff", "#f5c518", "#2f80ed"],
    build: () => ({ parts: [{ t: "lathe", p: [0, 0, 0], prof: [[0, 0], [0.8, 0], [0.86, 0.5], [0.82, 0.55], [0.76, 0.06], [0, 0.06]], c: 0, s: [3.2, 1, 1] }, post(0.5, 0, 3.15, 0.05, 1), { t: "petal", p: [0.95, 2.1, 0], s: [0.45, 0.95, 0.01], c: 1, glass: true },
      { t: "tube", pts: [[-2.2, 0.5, -0.6], ...arcPts(-1.6, 1.6, 0.6, 180, 0, 10).map(([x, y]) => [x, y, -0.6]).slice(1), [-1.0, 0.5, -0.6]], r: 0.06, c: 3 }, { t: "tube", pts: [[-1.2, 0.5, 0.6], ...arcPts(-0.7, 1.5, 0.5, 180, 0, 10).map(([x, y]) => [x, y, 0.6]).slice(1), [-0.2, 0.5, 0.6]], r: 0.06, c: 2 }, { t: "ball", p: [1.7, 1.2, 0], r: 0.25, c: 2 }],
      emitters: [{ key: "spray", label: "Boat sprays", role: "spray", H: 0.7, dmm: 4, outlets: [...arcPts(-1.6, 1.6, 0.6, 30, 150, 4).map(([x, y]) => ({ p: [x, y, -0.6], th: 160, az: x > -1.6 ? 180 : 0, s: 0.04 })), ...arcPts(-0.7, 1.5, 0.5, 30, 150, 4).map(([x, y]) => ({ p: [x, y, 0.6], th: 160, az: x > -0.7 ? 180 : 0, s: 0.04 })), { p: [0.5, 3.15, 0], th: 30, az: 0, s: 0.04 }] }] }) },

  // ── floor jets (splash pad deck) ──
  { id: "floor_jet", name: "Floor Jet", zh: "地面喷泉", cat: "floor", size: "Flush deck nozzle, 0.3 m cover", material: "Stainless steel", colors: ["#c8ccd0", "#8a9096", "#ffffff", "#5c6268"],
    build: () => ({ parts: [{ t: "cyl", p: [0, 0, 0], r: 0.15, h: 0.012, c: 0 }], emitters: [{ key: "spray", label: "Floor jet", role: "floor", H: 1.8, dmm: 8, outlets: [{ p: [0, 0.02, 0], th: 0, az: 0, s: 0.015 }] }] }) },
  { id: "floor_jet_ring", name: "Floor Jet Ring (8)", zh: "地面喷泉环", cat: "floor", size: "Ring Ø 2.4 m, 8 flush jets", material: "Stainless steel", colors: ["#c8ccd0", "#8a9096", "#ffffff", "#5c6268"],
    build: () => ({ parts: Array.from({ length: 8 }, (_, i) => ({ t: "cyl", p: [r3(1.2 * Math.cos((i * 45) * D2R)), 0, r3(1.2 * Math.sin((i * 45) * D2R))], r: 0.12, h: 0.012, c: 0 })),
      emitters: [{ key: "spray", label: "Ring jets (leaning in)", role: "floor", H: 1.6, dmm: 8, outlets: ringOut([0, 0.02, 0], 1.2, 8, 14, { inward: true, s: 0.015 }) }] }) },
  { id: "floor_geyser", name: "Floor Geyser", zh: "地面涌泉", cat: "floor", size: "Flush deck geyser, 0.4 m cover", material: "Stainless steel", colors: ["#c8ccd0", "#8a9096", "#ffffff", "#5c6268"],
    build: () => ({ parts: [{ t: "cyl", p: [0, 0, 0], r: 0.2, h: 0.012, c: 0 }], emitters: [{ key: "spray", label: "Foam geyser", role: "floor", H: 1.2, dmm: 14, outlets: fanOut([0, 0.02, 0], 5, 0, 10, 0, 0.08).map((o, i) => ({ ...o, az: i * 72 })) }] }) },
  { id: "mist_ring", name: "Mist Ring", zh: "喷雾环", cat: "floor", size: "Ring Ø 1.6 m, 12 mist heads", material: "Stainless steel", colors: ["#c8ccd0", "#8a9096", "#ffffff", "#5c6268"],
    build: () => ({ parts: [{ t: "torus", p: [0, 0.03, 0], R: 0.8, r: 0.03, rot: [90, 0, 0], c: 0 }], emitters: [{ key: "mist", label: "Cool mist", role: "mist", H: 0.6, dmm: 1, outlets: ringOut([0, 0.05, 0], 0.8, 12, 10, { s: 0.3 }) }] }) },

  // ── slides and towers ──
  { id: "octopus_slide", name: "Octopus Slide", zh: "章鱼滑梯", cat: "slides", size: "H 3.8 m · Ø 8 m (about 10 m with steps)", material: "FRP", colors: ["#2f80ed", "#6fb4f0", "#f5c518", "#1f4fa8"],
    eng: { slide: { platformM: 2.65, lanes: 4, lengthM: 4.2, flowLpm: 120, ridersPerHour: 480, kind: "children's slides" } },
    build: () => {
      const legs = [45, 135, 225, 315], parts = [{ t: "cyl", p: [0, 0, 0], r: 0.35, h: 2.8, c: 0 }, { t: "cyl", p: [0, 2.6, 0], r: 1.4, h: 0.15, c: 3 }, ...[0, 90, 180, 270].map((a) => post(r3(1.2 * Math.cos(a * D2R)), r3(1.2 * Math.sin(a * D2R)), 2.6, 0.08, 0)),
        { t: "cyl", p: [0, 2.75, 0], r: 0.15, h: 0.6, c: 0 }, dome([0, 3.3, 0], 1.5, 0.5, 1), { t: "ball", p: [0, 3.85, 0], r: 0.18, c: 2 }];
      for (const a of legs) {
        const c = Math.cos(a * D2R), s = Math.sin(a * D2R);
        parts.push({ t: "trough", pts: [[r3(1.3 * c), 2.65, r3(1.3 * s)], [r3(2.4 * c), 1.9, r3(2.4 * s)], [r3(3.4 * c), 0.7, r3(3.4 * s)], [r3(4.0 * c), 0.25, r3(4.0 * s)]], w: 0.75, h: 0.25, c: 0 });
      }
      for (const a of [0, 180]) { const c = Math.cos(a * D2R), s = Math.sin(a * D2R); for (let k = 0; k < 9; k++) parts.push({ t: "box", p: [r3((1.5 + k * 0.3) * c), r3(2.45 - k * 0.28), r3((1.5 + k * 0.3) * s)], s: [0.3, 0.06, 0.8], rot: [0, -a, 0], c: 2 }); }
      return { parts, emitters: [{ key: "curtain", label: "Dome rain", role: "curtain", H: 0.12, dmm: 3, outlets: ringOut([0, 3.3, 0], 1.48, 32, 170, { s: 0.015 }) },
        { key: "slides", label: "Slide water", role: "spray", H: 0.15, dmm: 10, outlets: legs.map((a) => ({ p: [r3(1.35 * Math.cos(a * D2R)), 2.75, r3(1.35 * Math.sin(a * D2R))], th: 120, az: a, s: 0.06 })) }] };
    } },
  { id: "body_slide_tower", name: "Body Slide Tower", zh: "滑梯塔", cat: "slides", size: "Platform 6 m · open spiral body slide, run-out pool", material: "FRP + galvanised steel", colors: ["#f5c518", "#e8622a", "#2f80ed", "#9aa3ab"],
    eng: { slide: { platformM: 6, lanes: 1, lengthM: 36, flowLpm: 600, ridersPerHour: 300, kind: "open body slide" } },
    build: () => {
      const Hp = 6, parts = [...[[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]].map(([x, z]) => post(x, z, Hp + 1.1, 0.1, 3)), { t: "box", p: [0, Hp, 0], s: [2.0, 0.15, 2.0], c: 2 }, { t: "box", p: [0, Hp + 1.05, 0], s: [2.1, 0.08, 2.1], c: 1 }];
      for (let k = 0; k < 18; k++) { const a = k * 40, y = r3(0.33 * (k + 1)), R = 1.6; parts.push({ t: "box", p: [r3(R * Math.cos(a * D2R) - 0), y, r3(R * Math.sin(a * D2R))], s: [0.9, 0.06, 0.4], rot: [0, -a - 90, 0], c: 3 }); }
      const path = []; for (let i = 0; i <= 40; i++) { const k = i / 40, a = 90 + k * 540, R = 2.6 + k * 1.2; path.push([r3(R * Math.cos(a * D2R) + 1.0 + k * 3), r3(Hp - k * (Hp - 0.6)), r3(R * Math.sin(a * D2R) + 2.5 + k * 3)]); }
      path.unshift([0, Hp + 0.05, 1.0]);
      parts.push({ t: "trough", pts: path, w: 0.8, h: 0.3, c: 0 });
      for (let i = 4; i < path.length - 2; i += 5) parts.push({ t: "cyl", p: [path[i][0], 0, path[i][2]], r: 0.08, h: path[i][1] - 0.15, c: 3 });
      return { parts, emitters: [{ key: "slides", label: "Slide start water", role: "spray", H: 0.2, dmm: 15, outlets: [{ p: [0, Hp + 0.25, 1.05], th: 110, az: 90, s: 0.05 }] }] };
    } },
  { id: "tube_slide", name: "Tube Slide (closed flume)", zh: "封闭滑道", cat: "slides", size: "Platform 8 m · Ø 1.0 m closed spiral flume, 52 m", material: "FRP flume + galvanised steel tower", colors: ["#2f80ed", "#f5c518", "#9aa3ab", "#e8622a"],
    eng: { slide: { platformM: 8, lanes: 1, lengthM: 52, flowLpm: 1200, ridersPerHour: 240, kind: "closed flume" } },
    build: () => {
      const Hp = 8, parts = [...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => post(x, z, Hp + 1.2, 0.12, 2)), { t: "box", p: [0, Hp, 0], s: [2.4, 0.15, 2.4], c: 2 }, { t: "box", p: [0, Hp + 1.15, 0], s: [2.5, 0.08, 2.5], c: 3 }];
      // stairs: a square stair tower beside the platform, landings every 2 m
      for (let k = 0; k < 24; k++) { const y = r3(0.33 * (k + 1)), side = Math.floor(k / 6) % 4, u = (k % 6) / 6 - 0.4; const [x, z, a] = [[2.2, -1.3 + u * 2.6, 0], [1.6 - u * 2.6 + 0.5, 2.0, 90], [-1.4, 1.3 - u * 2.6, 180], [-0.5 + u * 2.6, -2.0, 270]][side]; parts.push({ t: "box", p: [r3(x), y, r3(z)], s: [0.9, 0.06, 0.35], rot: [0, -a, 0], c: 2 }); }
      // the flume: a closed tube spiralling down two and a half turns to a run-out at the far side
      const path = [[0, Hp + 0.45, 1.2]]; for (let i = 0; i <= 48; i++) { const k = i / 48, a = 90 + k * 900, R = 3.2 + k * 0.6; path.push([r3(R * Math.cos(a * D2R) + k * 5), r3(Hp + 0.2 - k * (Hp - 0.9)), r3(R * Math.sin(a * D2R) + 3 + k * 6)]); }
      parts.push({ t: "tube", pts: path, r: 0.5, c: 0 });
      for (let i = 3; i < path.length - 2; i += 4) parts.push({ t: "cyl", p: [path[i][0], 0, path[i][2]], r: 0.1, h: path[i][1] - 0.5, c: 2 });
      return { parts, emitters: [{ key: "slides", label: "Flume water", role: "spray", H: 0.3, dmm: 40, outlets: [{ p: [0, Hp + 0.5, 1.2], th: 100, az: 90, s: 0.05 }] }] };
    } },
  { id: "mat_racer", name: "Mat Racer (4 lanes)", zh: "竞速滑道", cat: "slides", size: "Platform 7 m · 4 lanes × 1.2 m · 38 m long", material: "FRP + galvanised steel", colors: ["#e23b3b", "#f5c518", "#2f80ed", "#2bb673"],
    eng: { slide: { platformM: 7, lanes: 4, lengthM: 38, flowLpm: 450, ridersPerHour: 720, kind: "multi-lane mat racer" } },
    build: () => {
      const Hp = 7, W = 1.2, parts = [...[[-2.8, -1], [2.8, -1], [-2.8, 1], [2.8, 1]].map(([x, z]) => post(x, z, Hp + 1.1, 0.12, 3)), { t: "box", p: [0, Hp, 0], s: [5.8, 0.15, 2.2], c: 3 }, { t: "box", p: [0, Hp + 1.05, 0], s: [5.9, 0.08, 2.3], c: 3 }];
      for (let k = 0; k < 21; k++) parts.push({ t: "box", p: [3.6, r3(0.33 * (k + 1)), r3(-1 - k * 0.3)], s: [1.0, 0.06, 0.32], c: 3 });
      // four lanes down a hump profile (drop, a bump, a run-out), each its own colour
      const prof = [[0, Hp + 0.05], [3, Hp - 1.2], [9, 3.2], [13, 2.4], [17, 2.8], [24, 0.9], [32, 0.3], [38, 0.25]];
      for (let l = 0; l < 4; l++) { const x = r3(-1.8 + l * W); parts.push({ t: "trough", pts: prof.map(([z, y]) => [x, r3(y), r3(1.1 + z)]), w: W - 0.05, h: 0.28, c: l % 4 });
        for (const [z, y] of prof.slice(1, -1)) parts.push({ t: "cyl", p: [x, 0, r3(1.1 + z)], r: 0.07, h: r3(Math.max(0.1, y - 0.2)), c: 3 }); }
      return { parts, emitters: [{ key: "slides", label: "Lane water", role: "spray", H: 0.15, dmm: 12, outlets: [0, 1, 2, 3].map((l) => ({ p: [r3(-1.8 + l * W), Hp + 0.2, 1.15], th: 110, az: 90, s: 0.05 })) }] };
    } },
  { id: "toddler_slide", name: "Toddler Slide", zh: "幼儿滑梯", cat: "slides", size: "Deck 1.2 m · slide 2.8 m", material: "FRP + galvanised steel", colors: ["#2bb673", "#f5c518", "#2f80ed", "#9aa3ab"],
    eng: { slide: { platformM: 1.2, lanes: 1, lengthM: 2.8, flowLpm: 60, ridersPerHour: 180, kind: "toddler slide" } },
    build: () => ({ parts: [...[[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([x, z]) => post(x, z, 2.1, 0.05, 3)), { t: "box", p: [0, 1.2, 0], s: [1.2, 0.08, 1.2], c: 1 }, dome([0, 2.1, 0], 0.9, 0.35, 2),
      ...Array.from({ length: 4 }, (_, k) => ({ t: "box", p: [0, r3(0.25 + k * 0.25), r3(-0.75 - k * 0.22)], s: [0.7, 0.05, 0.25], c: 1 })),
      { t: "trough", pts: [[0, 1.25, 0.6], [0, 0.9, 1.3], [0, 0.35, 2.4], [0, 0.2, 3.1]], w: 0.6, h: 0.2, c: 0 }],
      emitters: [{ key: "slides", label: "Slide water", role: "spray", H: 0.1, dmm: 6, outlets: [{ p: [0, 1.35, 0.6], th: 120, az: 90, s: 0.05 }] }] }) },

  // ── fountains ──
  { id: "tiered_fountain", name: "Tiered Plaza Fountain", zh: "叠水喷泉", cat: "fountains", size: "Ø 4.0 m basin · 3 tiers · H 3.2 m", material: "Cast stone (GRC)", colors: ["#d8d0c0", "#c4b9a5", "#9aa3ab", "#f4efe6"],
    build: () => ({ parts: [{ t: "lathe", p: [0, 0, 0], prof: [[0, 0], [2.0, 0], [2.0, 0.5], [1.85, 0.5], [1.85, 0.12], [0, 0.12]], c: 0 },
      { t: "lathe", p: [0, 0, 0], prof: [[0, 0], [0.35, 0], [0.25, 0.6], [0.2, 1.6], [0.16, 2.6], [0, 2.6]], c: 1 },
      dish([0, 1.2, 0], 1.25, 0, 0.18), dish([0, 2.05, 0], 0.8, 0, 0.14), dish([0, 2.75, 0], 0.45, 0, 0.1), { t: "ball", p: [0, 2.95, 0], r: 0.09, c: 1 }],
      emitters: [{ key: "top", label: "Crown jet", role: "spray", H: 0.8, dmm: 12, outlets: [{ p: [0, 3.0, 0], th: 0, az: 0, s: 0.04 }] },
        { key: "curtain", label: "Overflow curtains", role: "curtain", H: 0.08, dmm: 4, outlets: [...ringOut([0, 2.92, 0], 0.46, 16, 170, { s: 0.01 }), ...ringOut([0, 2.22, 0], 0.81, 24, 170, { s: 0.01 }), ...ringOut([0, 1.41, 0], 1.26, 32, 170, { s: 0.01 })] }] }) },
  { id: "jumping_jets", name: "Jumping Jets (laminar)", zh: "跳泉", cat: "fountains", size: "3 deck nozzles · arcs 4 m long, 1.6 m high", material: "Stainless steel", colors: ["#c8ccd0", "#8a9096", "#ffffff", "#5c6268"],
    build: () => ({ parts: [-2, 0, 2].map((x) => ({ t: "cyl", p: [x, 0, 0], r: 0.18, h: 0.02, c: 0 })),
      emitters: [{ key: "spray", label: "Laminar arcs", role: "spray", H: 1.6, dmm: 14, outlets: [-2, 0, 2].map((x, i) => ({ p: [x, 0.03, 0], th: 45, az: i === 1 ? 90 : i === 0 ? 70 : 110, s: 0.004 })) }] }) },
  { id: "bubbler_row", name: "Bubbler Row (5)", zh: "涌泉排", cat: "fountains", size: "5 bubblers · 1 m apart", material: "Stainless steel", colors: ["#c8ccd0", "#8a9096", "#ffffff", "#5c6268"],
    build: () => ({ parts: [-2, -1, 0, 1, 2].map((x) => ({ t: "cyl", p: [x, 0, 0], r: 0.12, h: 0.015, c: 0 })),
      emitters: [{ key: "spray", label: "Bubblers", role: "floor", H: 0.45, dmm: 22, outlets: [-2, -1, 0, 1, 2].map((x) => ({ p: [x, 0.02, 0], th: 0, az: 0, s: 0.12 })) }] }) },

  // ── pool equipment ──
  { id: "wave_machine", name: "Wave Machine (pneumatic)", zh: "造浪机", cat: "pools", size: "Caisson 12 m wide · 4 chambers · plant room over", material: "Reinforced concrete + stainless grilles", colors: ["#cfcac0", "#5c6268", "#2f80ed", "#9aa3ab"], dry: true,
    eng: { wave: { frontM: 12, chambers: 4, kwPerChamber: 55, heightM: 1.0, periodS: 4 } },
    build: () => ({ parts: [{ t: "box", p: [0, 1.0, 0], s: [12.4, 3.6, 4.2], c: 0 }, { t: "box", p: [0, 3.4, -0.3], s: [12.6, 0.25, 4.8], c: 3 },
      ...[-4.5, -1.5, 1.5, 4.5].flatMap((x) => [{ t: "box", p: [x, -0.4, 2.12], s: [2.6, 1.4, 0.06], c: 1 }, ...Array.from({ length: 6 }, (_, k) => ({ t: "box", p: [x, r3(-1.0 + k * 0.22), 2.16], s: [2.6, 0.05, 0.05], c: 3 }))]),
      ...[-6, 6].map((x) => ({ t: "box", p: [x, 4.3, -1.6], s: [0.4, 1.6, 0.4], c: 3 })), { t: "box", p: [0, 4.0, 2.0], s: [12.4, 0.06, 0.06], c: 2 }], emitters: [] }) },
  { id: "river_current_jet", name: "Lazy River Current Jet", zh: "漂流推流器", cat: "pools", size: "Wall inlet 0.6 × 0.4 m · 6000 L/min booster", material: "Stainless steel", colors: ["#c8ccd0", "#5c6268", "#ffffff", "#8a9096"], dry: true,
    eng: { current: { flowLpm: 6000, kw: 11 } },
    build: () => ({ parts: [{ t: "box", p: [0, -0.45, 0], s: [0.6, 0.4, 0.06], c: 0 }, ...Array.from({ length: 5 }, (_, k) => ({ t: "box", p: [r3(-0.24 + k * 0.12), -0.45, 0.04], s: [0.03, 0.36, 0.03], c: 1 }))], emitters: [] }) },
  { id: "pool_ladder", name: "Pool Ladder", zh: "泳池扶梯", cat: "pools", size: "3 treads · H 1.3 m over the deck", material: "Stainless steel 316", colors: ["#d0d4d8", "#9aa3ab", "#ffffff", "#5c6268"], dry: true,
    build: () => ({ parts: [-0.25, 0.25].map((x) => ({ t: "tube", pts: [[x, -1.0, 0.15], [x, 0.2, 0.15], [x, 0.85, 0.0], [x, 0.85, -0.25], [x, 0, -0.3]], r: 0.022, c: 0 })).concat([-0.8, -0.5, -0.2].map((y) => ({ t: "box", p: [0, y, 0.18], s: [0.48, 0.03, 0.08], c: 0 }))), emitters: [] }) },

  // ── park furniture and landscaping (no water): what makes a play area look like a real park ──
  { id: "parasol", name: "Parasol", zh: "遮阳伞", cat: "park", size: "Ø 3 m · H 2.6 m", material: "Aluminium + polyester canopy", colors: ["#f4efe6", "#d94f3d", "#9aa3ab", "#3a3a3a"], dry: true,
    build: () => ({ parts: [{ t: "cyl", p: [0, 0, 0], r: 0.25, r2: 0.2, h: 0.12, c: 3 }, post(0, 0, 2.6, 0.025, 2),
      { t: "lathe", p: [0, 2.15, 0], prof: [[0, 0.55], [0.3, 0.5], [0.9, 0.35], [1.5, 0.05], [1.5, 0], [1.45, 0.02], [0.88, 0.32], [0.3, 0.47], [0, 0.52]], c: 0 },
      ...Array.from({ length: 8 }, (_, i) => { const a = i * 45 * D2R; return { t: "tube", pts: [[0, 2.68, 0], [r3(0.75 * Math.cos(a)), 2.52, r3(0.75 * Math.sin(a))], [r3(1.48 * Math.cos(a)), 2.17, r3(1.48 * Math.sin(a))]], r: 0.012, c: 1 }; }),
      { t: "ball", p: [0, 2.72, 0], r: 0.05, c: 2 }], emitters: [] }) },
  { id: "shade_sail", name: "Shade Sail", zh: "遮阳帆", cat: "park", size: "6 × 6 m on 4 masts (3.0 / 4.2 m)", material: "HDPE shade cloth + galvanised masts", colors: ["#f4efe6", "#2a9d8f", "#9aa3ab", "#3a3a3a"], dry: true,
    build: () => {
      const c = [[-3, -3, 3.0], [3, -3, 4.2], [3, 3, 3.0], [-3, 3, 4.2]], parts = c.map(([x, z, h]) => post(x, z, h + 0.2, 0.06, 2));
      // The sail: a twisted square (hypar) between the mast tops, its edges pulled in a little, sagging in the middle.
      parts.push({ t: "sheet", corners: c.map(([x, z, h]) => [r3(x * 0.97), h, r3(z * 0.97)]), sag: 0.25, c: 1 });
      return { parts, emitters: [] };
    } },
  { id: "sun_lounger", name: "Sun Lounger", zh: "躺椅", cat: "park", size: "1.95 × 0.7 m", material: "Aluminium + textilene", colors: ["#f4efe6", "#3d6fb6", "#c9ccd1", "#3a3a3a"], dry: true,
    build: () => ({ parts: [...[[-0.85, -0.3], [-0.85, 0.3], [0.55, -0.3], [0.55, 0.3]].map(([x, z]) => post(x, z, 0.32, 0.018, 2)),
      { t: "box", p: [-0.15, 0.34, 0], s: [1.4, 0.05, 0.66], c: 1 }, { t: "box", p: [0.75, 0.6, 0], s: [0.62, 0.05, 0.66], rot: [0, 0, 50], c: 1 },
      { t: "box", p: [-0.15, 0.3, -0.33], s: [1.5, 0.04, 0.03], c: 2 }, { t: "box", p: [-0.15, 0.3, 0.33], s: [1.5, 0.04, 0.03], c: 2 }], emitters: [] }) },
  { id: "bench", name: "Park Bench", zh: "长椅", cat: "park", size: "1.8 m", material: "Hardwood slats + cast iron", colors: ["#9b6a3f", "#2f3a33", "#9aa3ab", "#3a3a3a"], dry: true,
    build: () => ({ parts: [...[-0.75, 0.75].flatMap((x) => [{ t: "box", p: [x, 0.22, 0], s: [0.06, 0.44, 0.5], c: 1 }, { t: "box", p: [x, 0.62, 0.2], s: [0.06, 0.4, 0.06], rot: [-12, 0, 0], c: 1 }]),
      ...[-0.15, 0, 0.15].map((z) => ({ t: "box", p: [0, 0.46, z], s: [1.8, 0.035, 0.11], c: 0 })),
      ...[0.58, 0.72].map((y) => ({ t: "box", p: [0, y, r3(0.22 + (y - 0.5) * 0.2)], s: [1.8, 0.1, 0.03], rot: [-12, 0, 0], c: 0 }))], emitters: [] }) },
  { id: "palm_tree", name: "Palm Tree", zh: "棕榈树", cat: "park", size: "H 6 m", material: "Planting", colors: ["#8a7458", "#3f7d2c", "#5c9a3a", "#6b5a44"], dry: true,
    build: () => {
      const top = [0.5, 5.6, 0.2], parts = [{ t: "tube", pts: [[0, 0, 0], [0.12, 2, 0.05], [0.35, 4, 0.15], top], r: 0.17, c: 0 }];
      for (let k = 1; k < 14; k++) parts.push({ t: "torus", p: [r3(0.5 * (k / 14) ** 2), r3(0.4 * k), r3(0.2 * (k / 14) ** 2)], R: 0.17, r: 0.025, rot: [90, 0, 0], c: 3 });
      for (let i = 0; i < 11; i++) { const a = (i * 360) / 11 + 12 * Math.sin(i), cs = Math.cos(a * D2R), sn = Math.sin(a * D2R), L = 2.4 + 0.3 * Math.sin(i * 1.7), droop = 0.55 + 0.3 * Math.cos(i * 2.3);
        parts.push({ t: "tube", pts: [top, [r3(top[0] + cs * L * 0.4), r3(top[1] + 0.35), r3(top[2] + sn * L * 0.4)], [r3(top[0] + cs * L * 0.75), r3(top[1] + 0.05), r3(top[2] + sn * L * 0.75)], [r3(top[0] + cs * L), r3(top[1] - droop), r3(top[2] + sn * L)]], r: 0.02, c: 3 });
        for (let k = 1; k <= 6; k++) { const u = k / 7, r = L * (0.15 + 0.8 * u), y = top[1] + 0.35 * Math.sin(u * PI * 0.9) - droop * u ** 2.2;
          for (const sd of [-1, 1]) parts.push({ t: "petal", p: [r3(top[0] + cs * r - sn * sd * 0.22), r3(y - 0.08), r3(top[2] + sn * r + cs * sd * 0.22)], s: [0.13, 0.01, 0.5 - 0.3 * u], rot: [0, r3(-a), r3(sd * -12)], c: k % 2 ? 1 : 2 }); } }
      return { parts, emitters: [] };
    } },
  { id: "pool_fence", name: "Pool Fence", zh: "泳池护栏", cat: "park", size: "2.4 m panel · H 1.2 m", material: "Powder-coated aluminium", colors: ["#f4f4f2", "#f4f4f2", "#9aa3ab", "#3a3a3a"], dry: true,
    build: () => ({ parts: [post(-1.2, 0, 1.2, 0.035, 0), post(1.2, 0, 1.2, 0.035, 0), { t: "box", p: [0, 1.15, 0], s: [2.4, 0.04, 0.04], c: 1 }, { t: "box", p: [0, 0.1, 0], s: [2.4, 0.04, 0.04], c: 1 },
      ...Array.from({ length: 23 }, (_, i) => ({ t: "box", p: [r3(-1.1 + i * 0.1), 0.62, 0], s: [0.016, 1.04, 0.016], c: 1 }))], emitters: [] }) },
  { id: "lifeguard_chair", name: "Lifeguard Chair", zh: "救生员椅", cat: "park", size: "H 2.2 m", material: "Galvanised steel + HDPE", colors: ["#f4f4f2", "#d94f3d", "#9aa3ab", "#3a3a3a"], dry: true,
    build: () => ({ parts: [...[[-0.35, -0.3], [0.35, -0.3]].map(([x, z]) => ({ t: "tube", pts: [[x, 0, z - 0.25], [x, 1.5, z]], r: 0.03, c: 2 })), ...[[-0.35, 0.3], [0.35, 0.3]].map(([x, z]) => ({ t: "tube", pts: [[x, 0, z + 0.35], [x, 1.5, z]], r: 0.03, c: 2 })),
      ...[0.4, 0.8, 1.2].map((y) => ({ t: "box", p: [0, y, r3(0.3 + 0.35 * (1 - y / 1.5))], s: [0.7, 0.03, 0.12], c: 0 })),
      { t: "box", p: [0, 1.52, 0], s: [0.8, 0.05, 0.7], c: 0 }, { t: "box", p: [0, 1.85, -0.33], s: [0.8, 0.6, 0.04], c: 1 },
      { t: "box", p: [-0.4, 1.7, 0], s: [0.04, 0.04, 0.7], c: 2 }, { t: "box", p: [0.4, 1.7, 0], s: [0.04, 0.04, 0.7], c: 2 }], emitters: [] }) },
  // ── facilities round the park (no water) ──
  { id: "entrance_gate", name: "Entrance Gate", zh: "入口大门", cat: "park", size: "W 12 m · H 6.5 m · 2 towers, canopy beam", material: "Steel frame + FRP cladding", colors: ["#2f80ed", "#f5c518", "#ffffff", "#3a3a3a"], dry: true,
    build: () => ({ parts: [...[-5.2, 5.2].flatMap((x) => [{ t: "box", p: [x, 3.0, 0], s: [1.6, 6.0, 1.6], c: 0 }, { t: "cyl", p: [x, 6.0, 0], r: 1.0, r2: 0.2, h: 1.2, c: 1 }, { t: "box", p: [x, 0.25, 0], s: [1.9, 0.5, 1.9], c: 2 }]),
      { t: "box", p: [0, 5.2, 0], s: [10.6, 1.2, 0.9], c: 2 }, ...[-3.2, -1.6, 0, 1.6, 3.2].map((x, i) => ({ t: "ball", p: [x, 5.2, 0.5], r: 0.42, s: [1, 1, 0.3], c: i % 2 ? 1 : 0 })),
      ...[-2.6, 0, 2.6].flatMap((x) => [{ t: "box", p: [x, 0.5, 0], s: [0.25, 1.0, 1.1], c: 3 }, { t: "box", p: [x + 0.65, 0.85, 0], s: [1.0, 0.05, 0.05], c: 2 }])], emitters: [] }) },
  { id: "ticket_kiosk", name: "Ticket Office", zh: "售票亭", cat: "park", size: "4 × 3 m · H 3.4 m · 2 windows", material: "Rendered blockwork + timber canopy", colors: ["#f4efe6", "#2a9d8f", "#8a6446", "#3a3a3a"], dry: true,
    build: () => ({ parts: [{ t: "box", p: [0, 1.4, 0], s: [4, 2.8, 3], c: 0 }, { t: "box", p: [0, 3.0, 0.4], s: [4.8, 0.2, 4.0], c: 2 }, { t: "box", p: [0, 3.25, 0.4], s: [4.4, 0.3, 3.6], c: 1 },
      ...[-1, 1].map((x) => ({ t: "box", p: [x, 1.5, 1.51], s: [1.1, 0.9, 0.04], c: "#9fc6d8", glass: true })), { t: "box", p: [0, 0.95, 1.65], s: [3.6, 0.06, 0.35], c: 2 }], emitters: [] }) },
  { id: "food_kiosk", name: "Food Kiosk", zh: "小吃亭", cat: "park", size: "5 × 3 m · awning", material: "Steel container + canvas awning", colors: ["#e8622a", "#f4efe6", "#3a3a3a", "#d94f3d"], dry: true,
    build: () => ({ parts: [{ t: "box", p: [0, 1.3, 0], s: [5, 2.6, 2.6], c: 0 }, { t: "box", p: [0, 1.2, 1.31], s: [3.6, 1.0, 0.04], c: 2 },
      ...Array.from({ length: 7 }, (_, i) => ({ t: "box", p: [r3(-2.1 + i * 0.7), 2.45, 1.75], s: [0.7, 0.06, 1.1], rot: [-18, 0, 0], c: i % 2 ? 1 : 3 })), { t: "box", p: [0, 0.95, 1.55], s: [3.8, 0.06, 0.45], c: 1 }], emitters: [] }) },
  { id: "toilet_block", name: "Toilet and Shower Block", zh: "卫生间淋浴", cat: "park", size: "8 × 5 m · H 3.2 m", material: "Blockwork + metal roof", colors: ["#e9e4da", "#5c6268", "#2a9d8f", "#3a3a3a"], dry: true,
    build: () => ({ parts: [{ t: "box", p: [0, 1.4, 0], s: [8, 2.8, 5], c: 0 }, { t: "box", p: [0, 3.0, 0], s: [8.8, 0.25, 5.8], rot: [4, 0, 0], c: 1 },
      ...[-2.5, 2.5].map((x) => ({ t: "box", p: [x, 1.05, 2.51], s: [1.0, 2.1, 0.05], c: 2 })), ...[-3.5, 0, 3.5].map((x) => ({ t: "box", p: [x, 2.4, 2.51], s: [1.2, 0.35, 0.04], c: "#9fc6d8", glass: true }))], emitters: [] }) },
  { id: "lamp_post", name: "Lamp Post", zh: "路灯", cat: "park", size: "H 5 m · LED lantern", material: "Galvanised steel, powder-coated", colors: ["#2f3a33", "#f4efe6", "#9aa3ab", "#3a3a3a"], dry: true,
    build: () => ({ parts: [{ t: "cyl", p: [0, 0, 0], r: 0.12, r2: 0.09, h: 0.4, c: 0 }, { t: "cyl", p: [0, 0, 0], r: 0.06, r2: 0.045, h: 5.0, c: 0 }, { t: "tube", pts: [[0, 4.9, 0], [0.25, 5.15, 0], [0.7, 5.15, 0]], r: 0.035, c: 0 },
      { t: "lathe", p: [0.75, 4.85, 0], prof: [[0, 0.32], [0.22, 0.3], [0.28, 0.05], [0.2, 0], [0, 0]], c: 0 }, { t: "cyl", p: [0.75, 4.86, 0], r: 0.19, h: 0.04, c: 1 }], emitters: [] }) },
  { id: "parked_car", name: "Parked Car", zh: "轿车", cat: "park", size: "4.5 × 1.8 m", material: "—", colors: ["#c0392b", "#20262c", "#c9ccd1", "#111111"], dry: true,
    build: () => ({ parts: [{ t: "box", p: [0, 0.55, 0], s: [1.78, 0.6, 4.4], c: 0 }, { t: "box", p: [0, 1.05, -0.2], s: [1.6, 0.5, 2.3], c: 0 }, { t: "box", p: [0, 1.05, -0.2], s: [1.62, 0.42, 2.0], c: 1 },
      ...[[-0.82, -1.35], [0.82, -1.35], [-0.82, 1.4], [0.82, 1.4]].map(([x, z]) => ({ t: "torus", p: [x, 0.34, z], R: 0.24, r: 0.1, rot: [0, 90, 0], c: 3 })), { t: "box", p: [0, 0.6, 2.21], s: [1.5, 0.15, 0.04], c: 2 }], emitters: [] }) },
];


/** Items by id. */
export const PLAY_ITEM_BY_ID = new Map(PLAY_ITEMS.map((item) => [item.id, item]));
