/**
 * playFeature.js - a piece of water play equipment placed on the site (catalog.js), and the nozzles it brings.
 *
 * A play feature is a scene-graph node of type "model" whose props carry
 *   playFeature: { item, colors?, power? }
 *     item    the catalogue id (catalog.js PLAY_ITEMS)
 *     colors  up to four "#rrggbb", replacing the item's own colours one by one
 *     power   0.5 .. 1.5, the water's strength (1 = as designed): the nozzles' design height times power
 * ModelLayer draws its body (components/preview/playFeatures.js) in the 3D view, the Studio look and AquaFlow Render.
 *
 * Its water is real fixtures, one per emitter (one valve each), derived from the placed features and never edited
 * on their own: id "<node id>~<emitter key>", type PLAY_NOZZLE_TYPE, standing at the feature's place and turn,
 * engineering.playOutlets = the outlets in the feature's own frame. The show programs them like any nozzle, the
 * hydraulics count their flow, and the renderers throw each outlet's water from where it is on the body
 * (playOutletsAt), at any aim, even straight down.
 *
 * Pure: no three.js.
 */
import { PLAY_ITEMS, PLAY_ITEM_BY_ID, PLAY_CATEGORIES } from "./catalog.js";
import { worldToEngineering } from "../geometryContract.js";

export { PLAY_ITEMS, PLAY_CATEGORIES, PLAY_ITEM_BY_ID };
export const PLAY_NOZZLE_TYPE = "nozzle_play_spray";
export const POWER_MIN = 0.5, POWER_MAX = 1.5;
const G = 9.81, HEX = /^#[0-9a-f]{6}$/i, D2R = Math.PI / 180;
const num = (v, d = 0) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
const r3 = (v) => Math.round(v * 1000) / 1000;

/** A valid play feature ({ item, colors?, power? }), or null when the item is not in the catalogue. */
export function normalizePlayFeature(spec) {
  if (!spec || typeof spec !== "object" || !PLAY_ITEM_BY_ID.has(spec.item)) return null;
  const out = { item: spec.item };
  if (Array.isArray(spec.colors)) {
    const colors = spec.colors.slice(0, 4).map((c) => (typeof c === "string" && HEX.test(c) ? c.toLowerCase() : null));
    if (colors.some(Boolean)) out.colors = colors;
  }
  const p = num(spec.power, 1);
  if (p !== 1) out.power = Math.max(POWER_MIN, Math.min(POWER_MAX, p));
  return out;
}

/** The play feature of a node's props, or null: a model file or a shape is not one. */
export function playFeatureOf(props) {
  if (!props || props.assetId) return null;
  return normalizePlayFeature(props.playFeature);
}

/** Text that changes exactly when the drawn body changes (the item and its colours). */
export function playFeatureKey(spec) {
  const s = normalizePlayFeature(spec);
  return s ? `${s.item}|${(s.colors || []).join(",")}` : "";
}

/** The item's colours with the feature's own over them: four "#rrggbb". */
export function paletteOf(spec) {
  const s = normalizePlayFeature(spec), item = s && PLAY_ITEM_BY_ID.get(s.item);
  if (!item) return [];
  return [0, 1, 2, 3].map((i) => s.colors?.[i] || item.colors[i] || item.colors[0]);
}

const built = new Map();
/**
 * What the feature is: { item, parts, moves, emitters } in its own frame (catalog.js), the colours resolved to
 * "#rrggbb" and the design heights times the power. Built once per item, colours and power.
 */
export function buildPlayFeature(spec) {
  const s = normalizePlayFeature(spec);
  if (!s) return null;
  const key = `${playFeatureKey(s)}|${s.power || 1}`;
  if (built.has(key)) return built.get(key);
  const item = PLAY_ITEM_BY_ID.get(s.item), raw = item.build({}), pal = paletteOf(s);
  const colour = (c) => (typeof c === "string" && HEX.test(c) ? c.toLowerCase() : pal[Math.max(0, Math.min(3, Math.round(num(c, 0))))]);
  const power = s.power || 1;
  const out = {
    item,
    parts: (raw.parts || []).map((p) => ({ ...p, c: colour(p.c) })),
    moves: raw.moves || [],
    emitters: (raw.emitters || []).map((e) => ({ ...e, H: r3(num(e.H, 1) * power), dmm: num(e.dmm, 6) })),
  };
  built.set(key, out);
  return out;
}

/** The node spec of a new play feature, ready for SceneEditor.dropAt / addAtFocus. */
export function playFeatureSpec(itemId, index = 0) {
  const item = PLAY_ITEM_BY_ID.get(itemId);
  if (!item) return null;
  return { type: "model", name: index > 0 ? `${item.name} ${index}` : item.name, props: { playFeature: { item: itemId } } };
}

/** How many features of this item the graph already holds (for the name of the next one). */
export function countPlayFeatures(graph, itemId) {
  let n = 0;
  for (const node of graph?.nodes?.values?.() || []) if (playFeatureOf(node.props)?.item === itemId) n += 1;
  return n;
}

// ── water ────────────────────────────────────────────────────────────────────────────────────────

/** Speed the water leaves an outlet with, m/s. */
export const exitSpeed = (H) => Math.sqrt(2 * G * Math.max(0.01, H));

/**
 * Water an emitter needs, L/min. A dump emitter is a bucket: what reaches it is the pipe that fills it, the bucket's
 * volume over its fill time (the dump itself is the stored water let go at once).
 */
export function emitterFlowLpm(emitter, move = null) {
  if (emitter.role === "dump" && move) {
    const r = num(move.r2, 0.3), h = num(move.h, 0.5), litres = Math.PI * r * r * h * 0.8 * 1000;
    return r3((litres / Math.max(4, num(move.fillS, 20))) * 60);
  }
  const d = num(emitter.dmm, 6) / 1000, area = (Math.PI * d * d) / 4;
  return r3(0.9 * area * exitSpeed(emitter.H) * 60000 * (emitter.outlets?.length || 1));
}

/** Pressure at the outlets, bar (head of the design height plus 20 % losses, at least 0.3 bar). */
export const emitterPressureBar = (emitter) => r3(Math.max(0.3, (num(emitter.H, 1) * 1.2) / 10.197));

/** Totals for one feature: { outlets, flowLpm, valves, maxHeightM }. */
export function playFeatureSummary(spec) {
  const f = buildPlayFeature(spec);
  if (!f) return null;
  const moveOf = (e) => f.moves.find((m) => m.emitter === e.key) || null;
  let top = 0;
  for (const p of f.parts) top = Math.max(top, partTop(p));
  return {
    outlets: f.emitters.reduce((n, e) => n + e.outlets.length, 0),
    flowLpm: r3(f.emitters.reduce((s, e) => s + emitterFlowLpm(e, moveOf(e)), 0)),
    valves: f.emitters.length,
    heightM: r3(top),
    buckets: f.moves.filter((m) => m.kind === "tip").length,
    spinners: f.moves.filter((m) => m.kind === "spin").length,
  };
}

/** About how high a part reaches (for the summary). */
function partTop(p) {
  const y = num(p.p?.[1]);
  switch (p.t) {
    case "sheet": return Math.max(...(p.corners || [[0, 0, 0]]).map((q) => num(q[1])));
    case "tube": case "trough": return Math.max(...(p.pts || []).map((q) => num(q[1]))) + num(p.r, 0);
    case "cyl": case "cone": return y + num(p.h);
    case "ball": return y + num(p.r) * num(p.s?.[1], 1);
    case "lathe": return y + Math.max(...(p.prof || []).map((q) => num(q[1])));
    case "torus": return y + num(p.R) + num(p.r);
    case "box": return y + num(p.s?.[1]) / 2;
    case "petal": return y + Math.max(...(p.s || [0]).map((v) => num(v)));
    default: return y;
  }
}

const scaleOf = (s) => (s && typeof s === "object" ? (Math.abs(num(s.x, 1)) + Math.abs(num(s.y, 1)) + Math.abs(num(s.z, 1))) / 3 : Math.abs(num(s, 1)) || 1);

/**
 * The fixtures of the play features among a project's site models (graphToSiteModels records): one per emitter.
 * existing: the project's fixtures now; a derived fixture keeps what the designer added to it there (a lamp
 * paired to it, its zone, its pump and valve links), the rest is rebuilt from the feature.
 */
export function playFixtures(siteModels = [], center = { cx: 0, cy: 0 }, existing = []) {
  const before = new Map((existing || []).filter((f) => f?.engineering?.playFeatureId).map((f) => [f.id, f]));
  const out = [];
  for (const model of siteModels || []) {
    const spec = playFeatureOf(model?.props);
    if (!spec) continue;
    const f = buildPlayFeature(spec), t = model.transform || {}, pos = t.position || model.position || {}, rot = t.rotation || model.rotation || {};
    const plan = worldToEngineering({ x: num(pos.x), y: num(pos.y), z: num(pos.z) }, center), scale = scaleOf(t.scale ?? model.scale);
    // A plan rotation runs from +x toward +y (= world +z); the node's turn about the up axis runs the other way.
    const rotation = r3(-num(rot.y));
    for (const e of f.emitters) {
      const id = `${model.id}~${e.key}`, prev = before.get(id) || {}, move = f.moves.find((m) => m.emitter === e.key) || null;
      const spin = e.spin ? f.moves.find((m) => m.key === e.spin && m.kind === "spin") : null;
      const pe = prev.engineering || {};
      out.push({
        ...prev,
        id, type: PLAY_NOZZLE_TYPE, label: `${model.name || f.item.name} · ${e.label}`,
        x: r3(plan.x), y: r3(plan.y), z: r3(plan.z), rotation, tiltX: 0, tiltZ: 0,
        groupId: prev.groupId ?? null, zone: prev.zone ?? "water-play", visible: model.visible !== false, locked: true,
        engineering: {
          ...pe,
          playFeatureId: model.id, playItem: f.item.id, playEmitter: e.key, playRole: e.role || "spray",
          playOutlets: e.outlets.map((o) => ({ x: r3(num(o.p[0]) * scale), y: r3(num(o.p[1]) * scale), z: r3(num(o.p[2]) * scale), th: r3(num(o.th)), az: r3(num(o.az)), s: r3(num(o.s, 0.03)) })),
          ...(spin ? { playSpin: { rpm: num(spin.rpm, 10), x: r3(num(spin.at[0]) * scale), z: r3(num(spin.at[2]) * scale) } } : { playSpin: null }),
          jetHeightM: r3(e.H * scale), outletCount: e.outlets.length, nozzleDiameterMm: e.dmm,
          flowLpm: emitterFlowLpm(e, move), pressureBar: emitterPressureBar(e),
          support: "none", nozzleStyle: "water play outlet",
          designStatus: pe.designStatus || `Water play: ${f.item.name} (${f.item.zh}) — verify flow and pressure with the supplier`,
        },
      });
    }
  }
  return out;
}

/** True for a fixture derived from a play feature (it is not edited or listed on its own in the 3D editor). */
export const isPlayFixture = (f) => !!f?.engineering?.playFeatureId;

/** The project's fixtures with the play nozzles rebuilt from its site models: others kept, derived ones replaced. */
export function withPlayFixtures(fixtures = [], siteModels = [], center = { cx: 0, cy: 0 }) {
  const own = (fixtures || []).filter((f) => !isPlayFixture(f));
  return [...own, ...playFixtures(siteModels, center, fixtures)];
}

/** What the show jets need to know of a play nozzle (sceneData.showJets): its outlets and spin, or null. */
export function playJetOf(fixture) {
  const e = fixture?.engineering || {};
  if (!Array.isArray(e.playOutlets) || !e.playOutlets.length) return null;
  return { outlets: e.playOutlets, spin: e.playSpin && num(e.playSpin.rpm) ? e.playSpin : null, role: e.playRole || "spray" };
}

/**
 * The half width (m) of the water leaving one outlet of a play nozzle, for AquaFlow Render, or null for the usual jet.
 * A bucket pours over its whole lip at once: a thick, heavy gush, not a thin jet. A curtain runs off a rim in ribbons.
 */
export function playStreamRadius(play) {
  // A curtain is a ring of streams that run off a cap's rim: fat, glassy ribbons rather than fine jets.
  return play?.role === "dump" ? 0.06 : play?.role === "curtain" ? 0.014 : null;
}

/**
 * Outlets of a play nozzle at time t, for the water renderers (EasyScene, AquaFlow Render): its aim
 * (th from up, ph plan direction from +x toward +z, radians, in the world) and where on the body it is (dx, dy, dz,
 * metres from the fixture, in the world). rot: the fixture's turn (radians, from +x toward +z). A spinning emitter
 * turns its outlets about its axis at its rpm.
 */
export function playOutletsAt(play, t, rot = 0) {
  const spin = play.spin, a = spin ? (num(spin.rpm) / 60) * 2 * Math.PI * (Number(t) || 0) : 0;
  const ca = Math.cos(a), sa = Math.sin(a), cr = Math.cos(rot), sr = Math.sin(rot), rad = playStreamRadius(play);
  return play.outlets.map((o) => {
    let lx = num(o.x), lz = num(o.z);
    if (spin) { const px = lx - num(spin.x), pz = lz - num(spin.z); lx = num(spin.x) + px * ca - pz * sa; lz = num(spin.z) + px * sa + pz * ca; }
    const out = { th: num(o.th) * D2R, ph: num(o.az) * D2R + a + rot, spread: num(o.s, 0.03), dx: lx * cr - lz * sr, dy: num(o.y), dz: lx * sr + lz * cr, play: true };
    if (rad) out.rad = rad;
    return out;
  });
}

/**
 * The tip of a bucket at time t (0 upright .. 1 fully tipped) from its dump nozzle's level: it goes over while
 * the dump runs and swings back in about half a second after. level(t) 0..1.
 */
export function bucketTip(level, t) {
  if (typeof level !== "function") return 0;
  let s = 0; const n = 6;
  for (let k = 0; k < n; k++) s += Math.max(0, Math.min(1, num(level(t - k * 0.1))));
  const k = s / n;
  return k * k * (3 - 2 * k);
}

/**
 * How full a bucket is at time t (0..1): it fills in fillS seconds after its last dump ended. Without a show
 * (no level) it stands nearly full.
 */
export function bucketFill(level, t, fillS = 20) {
  if (typeof level !== "function") return 0.85;
  const step = 0.25, span = Math.max(4, fillS);
  for (let back = 0; back <= span; back += step) if (num(level(t - back)) > 0.05) return Math.min(0.9, (back / span) * 0.9);
  return 0.9;
}
