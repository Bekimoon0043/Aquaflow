// Water that is not a jet: pools at their own level, rivers and streams, falls over an edge,
// films down walls, and the mist and stirred water they make. Pure geometry from project data;
// the engine draws it (engine.js / siteShaders.js).
//
// Project data (plan metres, y down the screen as everywhere in AquaFlow; levels in metres above 0):
//   engineering.basins[i].waterLevel        water surface of that pool (default 0)
//   engineering.water_features = [
//     { type: "river", id, name, path: [{x, y, level, width, drop?}], depth?, speed?, banks? }
//         speed = surface speed on flat stretches (m/s); steeper stretches run faster and whiter.
//         drop  = a step right after that point (m): a fall across the full width.
//     { type: "fall", id, name, lip: [{x, y}], level, drop, flow?, side?, style?, fixtureId? }
//         water leaves the lip (a line) and falls `drop` metres. flow: litres per second per metre
//         of lip (default 60). side: which side of the lip it pours to, "left" | "right" walking
//         along the lip (default "left"). style: "sheet" (smooth) | "rain" (separate streams).
//     { type: "wall", id, name, top: [{x, y}], level, height, side?, flow?, fixtureId? }
//         a water film running down the face of a wall from its top edge.
//     { type: "flow", ... }   water drawn over the site in the Studio: not built here. It has no geometry of its own;
//         project.js passes it on (scene.flows) and the engine wets the surfaces under it (frontend engineering/waterFlow.js).
//   ]
//   Look settings (all optional, frontend engineering/waterLooks.js): a fall, and a river for its steps, may carry
//     columns (0..1, rock gaps; absent = automatic), glassyLip, veils, footFoam, footMist (0..2, × the usual);
//     a river whiteWater, stoneFoam, wakes (0..2). Sheets carry `look` {columns, glassyLip, veils} (engine uniforms), river
//     surfaces `look` [whiteWater, stoneFoam, wakes] (the aLook attribute of their geometry, POOL_VERT).
//   site_models[i].props.waterFlow = { amount: 0..1, speed?, fixtureId? }   water runs over that model
//   Fixtures nozzle_cascade_weir / nozzle_cascade_curtain become falls the show switches.
import * as THREE from "three";
import { fallTiers } from "@af/engineering/waterFalls.js";
import { FALL_LOOK_KEYS, lookValue } from "@af/engineering/waterLooks.js";

const G = 9.81, num = (v, d = 0) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : d);
const RAD = Math.PI / 180;

/** Points of a polyline, every `step` metres, with the original points kept. */
export function resample(pts, step) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(l / step));
    for (let k = 0; k < n; k++) { const t = k / n, o = {}; for (const key of Object.keys(a)) o[key] = typeof a[key] === "number" && typeof b[key] === "number" ? a[key] + (b[key] - a[key]) * t : a[key]; o.src = k === 0 ? i : -1; out.push(o); }
  }
  out.push({ ...pts.at(-1), src: pts.length - 1 });
  return out;
}

/** Critical depth and speed of water leaving a lip with flow q (m³/s per m). */
export function lipFlow(q) { const hc = Math.cbrt((q * q) / G); return { hc, v: Math.sqrt(G * hc) }; }

/**
 * features: engineering.water_features in world frame already ({x, z} points).
 * Returns { surfaces: [{geometry, level, outline}], sheets: [...], stirs: [{x, z, r, k}], mists: [...], banks: [Mesh] }
 */
export function buildWaterFeatures(features, { weirs = [], source = null } = {}) {
  const surfaces = [], sheets = [], stirs = [], mists = [], splashes = [], banks = [];
  const levelOf = (fid) => (fid && source ? (t) => source.level(fid, t) : () => 1);
  const addFall = (f, lip, level, drop, style, fid, sideSign) => {
    if (lip.length < 2 || !(drop > 0.05)) return;
    // The water leaves the edge at the speed its flow gives it, or at the speed set for it (a spout, a fall thrown further).
    const q = num(f.flow, 60) / 1000, { hc, v: own } = lipFlow(q), v = num(f.speed) > 0 ? num(f.speed) : own, pts = resample(lip, 0.2);
    const T = Math.sqrt((2 * drop) / G), reach = v * T;
    // A thin veil (under 20 L/s per metre) barely stirs the pool; above that it churns it fully.
    const thin = Math.min(1, 0.25 + (0.75 * q) / 0.02);
    const look = fallLook(f), foamK = look.footFoam, mistK = look.footMist;
    sheets.push({ id: f.id, kind: 0, style: style === "rain" ? 1 : 0, lip: pts.map((p) => ({ x: p.x, z: p.z })), level, drop, v, thick: hc, side: sideSign, level01: levelOf(fid), look: { columns: look.columns, glassyLip: look.glassyLip, veils: look.veils } });
    // Where it lands: stirred, foaming water; on tall falls a cloud of spray.
    for (const [k, p] of resample(lip, 1.0).entries()) {
      const n = normalOf(lip, p, sideSign), x = p.x + n.x * reach, z = p.z + n.z * reach;
      if (foamK > 0) stirs.push({ x, z, r: (0.9 + 0.25 * drop) * thin, k: Math.min(1.6, 0.6 + 0.35 * drop) * thin * foamK, level01: levelOf(fid) });
      if (mistK > 0 && drop > 2 && k % 2 === 0) splashes.push({ id: `${f.id}~splash${splashes.length}`, x, z, y: level - drop, H: Math.min(0.4, 0.08 + 0.1 * drop) * mistK, level01: levelOf(fid) });   // white water where it lands
      if (mistK > 0 && drop > 1.4 && k % 4 === 1) mists.push({ id: `${f.id}~mist${mists.length}`, x, z, y: level - drop, H: Math.min(4, 0.25 * drop + 0.3) * mistK, level01: levelOf(fid) });   // spray: a little, every 3 m
    }
  };
  for (const f of features || []) {
    if (f.type === "river") {
      const path = (f.path || []).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.z));
      if (path.length < 2) continue;
      // A step splits the river: each run is its own sloped surface, joined by a fall.
      let run = [];
      const flush = () => { if (run.length >= 2) surfaces.push(riverSurface(run, f)); };
      for (let i = 0; i < path.length; i++) {
        const p = { width: 3, level: 0, ...path[i] }; run.push(p);
        if (num(p.drop) > 0 && i < path.length - 1) {
          flush(); const q = path[i + 1], d = Math.hypot(q.x - p.x, q.z - p.z) || 1, dir = { x: (q.x - p.x) / d, z: (q.z - p.z) / d }, w = num(p.width, 3) / 2;
          const lip = [{ x: p.x + dir.z * w, z: p.z - dir.x * w }, { x: p.x - dir.z * w, z: p.z + dir.x * w }];   // across the river
          addFall({ id: `${f.id}~step${i}`, flow: num(f.flow, 90), ...Object.fromEntries(FALL_LOOK_KEYS.map((k) => [k, f[k]])) }, lip, num(p.level), num(p.drop), "sheet", f.fixtureId, 1);
          run = [{ ...p, level: num(p.level) - num(p.drop) }];
        }
      }
      flush();
      if (f.banks) banks.push(...riverBanks(path, f));
    } else if (f.type === "fall") {
      // A cascade (steps) is its single falls, each standing further out and lower.
      const lip = (f.lip || []).map((p) => ({ x: p.x, z: p.z }));
      for (const t of lip.length >= 2 ? fallTiers({ ...f, lip, level: num(f.level), drop: num(f.drop, 1) }) : []) addFall(t, t.lip, t.level, t.drop, f.style, f.fixtureId, f.side === "right" ? -1 : 1);
    }
    else if (f.type === "wall") {
      const top = resample(f.top || [], 0.2); if (top.length < 2) continue;
      sheets.push({ id: f.id, kind: 1, style: 0, lip: top.map((p) => ({ x: p.x, z: p.z })), level: num(f.level, 3), drop: num(f.height, 3), v: 0.6, thick: 0.004, side: f.side === "right" ? -1 : 1, level01: levelOf(f.fixtureId) });
      for (const p of resample(f.top, 1.2)) { const n = normalOf(f.top, p, f.side === "right" ? -1 : 1); stirs.push({ x: p.x + n.x * 0.3, z: p.z + n.z * 0.3, r: 0.7, k: 0.5, level01: levelOf(f.fixtureId) }); }
    }
  }
  for (const w of weirs) addFall({ id: w.id, flow: w.flow }, w.lip, w.level, w.drop, w.style, w.id, 1);
  return { surfaces, sheets, stirs, mists, splashes, banks };
}

/** A fall's look settings with their defaults (columns: -1 = automatic, the shader's own rule). */
export function fallLook(f) {
  const c = lookValue(f, "columns");
  return { columns: c === null ? -1 : c, glassyLip: lookValue(f, "glassyLip"), veils: lookValue(f, "veils"), footFoam: lookValue(f, "footFoam"), footMist: lookValue(f, "footMist") };
}

/** Outward direction (xz) of a lip at point p: to the left of the walking direction for side = 1. */
export function normalOf(line, p, side = 1) {
  let best = 0, bd = Infinity; for (let i = 0; i < line.length - 1; i++) { const d = Math.hypot((line[i].x + line[i + 1].x) / 2 - p.x, (line[i].z + line[i + 1].z) / 2 - p.z); if (d < bd) { bd = d; best = i; } }
  const a = line[best], b = line[best + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
  return { x: (dz / l) * side, z: (-dx / l) * side };
}

/** Sloped ribbon of river water: flow direction and speed and foam per vertex. */
function riverSurface(run, f) {
  const pts = smooth(resample(run, 0.5)), across = 6, pos = [], flow = [], foam = [], idx = [], base = num(f.speed, 0.6);
  const look = ["whiteWater", "stoneFoam", "wakes"].map((k) => lookValue(f, k));
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, tx = dx / l, tz = dz / l;
    const slope = Math.max(0, (num(a.level) - num(b.level)) / l), sp = base * (1 + 9 * Math.min(0.25, slope)), w = num(pts[i].width, 3) / 2, white = Math.min(1, slope * 12);
    if (i) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    for (let k = 0; k <= across; k++) {
      const s = (k / across) * 2 - 1, edge = Math.abs(s), along = 1 - 0.55 * edge * edge;   // water is fastest in the middle
      pos.push(pts[i].x - tz * w * s, num(pts[i].level), pts[i].z + tx * w * s); flow.push(tx * sp * along, tz * sp * along, sp * along);
      foam.push(Math.min(1, white * (0.6 + 0.4 * along) + 0.22 * Math.pow(edge, 6) + (i < 3 && run[0].level < (f.path?.[0]?.level ?? 1e9) ? 0.9 * (1 - i / 3) : 0)));
    }
  }
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < across; k++) { const a = i * (across + 1) + k, b = a + across + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aFlow", new THREE.Float32BufferAttribute(flow, 3)); g.setAttribute("aFoam", new THREE.Float32BufferAttribute(foam, 1));
  g.setAttribute("aLook", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 3).map((_, i) => look[i % 3]), 3)); g.setIndex(idx); g.computeBoundingBox();
  const left = [], right = []; for (let i = 0; i < pts.length; i++) { left.push({ x: pos[(i * (across + 1)) * 3], z: pos[(i * (across + 1)) * 3 + 2] }); right.push({ x: pos[(i * (across + 1) + across) * 3], z: pos[(i * (across + 1) + across) * 3 + 2] }); }
  return { geometry: g, level: Math.min(...run.map((p) => num(p.level))), outline: [...left, ...right.reverse()], look, levelAt: (x, z) => { let bd = Infinity, lv = 0; for (const p of pts) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; lv = num(p.level); } } return lv; }, river: true };
}

/** Rounds the corners of a path (Chaikin), keeping its ends. */
function smooth(pts, n = 2) {
  let p = pts; for (let r = 0; r < n; r++) { const o = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1], mix = (t) => { const q = {}; for (const k of Object.keys(a)) q[k] = typeof a[k] === "number" ? a[k] + (b[k] - a[k]) * t : a[k]; return q; }; o.push(mix(0.25), mix(0.75)); } o.push(p.at(-1)); p = o; } return p;
}

/** A simple bed and stone banks for a river drawn without a site model. */
function riverBanks(path, f) {
  // A step drops the bed at once (just past the lip), not over the whole next stretch.
  const stepped = []; path.forEach((p, i) => { const q = { width: 3, level: 0, ...p }; stepped.push(q); const n = path[i + 1]; if (num(p.drop) > 0 && n) { const d = Math.hypot(n.x - p.x, n.z - p.z) || 1; stepped.push({ ...q, x: p.x + ((n.x - p.x) / d) * 0.06, z: p.z + ((n.z - p.z) / d) * 0.06, level: num(p.level) - num(p.drop), drop: 0 }); } });
  const pts = smooth(resample(stepped, 0.5), 1), depth = num(f.depth, 0.6), stone = new THREE.MeshStandardMaterial({ color: 0x8d8678, roughness: 0.7 }), bed = new THREE.MeshStandardMaterial({ color: 0x3b3a34, roughness: 0.9 });
  stone.name = "river stone"; bed.name = "river bed";
  const mk = (rows, mat, kind) => { const pos = [], idx = []; rows.forEach((r) => pos.push(...r.flat())); const n = rows[0].length; for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < n - 1; k++) { const a = i * n + k, b = a + n; idx.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.userData.kind = kind; return m; };
  const rows = (fn) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return fn(p, -dz / l, dx / l, num(p.width, 3) / 2, num(p.level)); });
  return [
    mk(rows((p, nx, nz, w, lv) => [-1, -0.7, 0, 0.7, 1].map((s) => [p.x + nx * w * s, lv - depth * (1 - s * s * 0.6), p.z + nz * w * s])), bed, 0),
    ...[1, -1].map((side) => mk(rows((p, nx, nz, w, lv) => [[w, lv - depth], [w, lv + 0.35], [w + Math.min(0.9, 0.25 * w * 2 + 0.3), lv + 0.35], [w + Math.min(0.9, 0.25 * w * 2 + 0.3), lv + 0.05]].map(([r, y]) => [p.x + nx * r * side, y, p.z + nz * r * side])), stone, 3)),
  ];
}

/** Weir and curtain fixtures as falls: the lip runs across the fixture's facing. */
export function weirsOf(fixtures, at, levelAt) {
  return fixtures.filter((f) => /cascade_weir|cascade_curtain|weir|spillway/i.test(f.type)).map((f) => {
    const p = at(f), e = f.engineering || {}, w = num(e.widthM, num(e.lipWidthM, 1.2)), a = num(f.rotation) * RAD, top = num(f.z) || levelAt(p.x, p.z) + 0.5;
    const dx = Math.cos(a) * w / 2, dz = -Math.sin(a) * w / 2;
    return { id: f.id, lip: [{ x: p.x - dx, z: p.z - dz }, { x: p.x + dx, z: p.z + dz }], level: top, drop: num(e.dropM, Math.max(0.3, top - levelAt(p.x, p.z))), flow: num(e.flowLpm, 120) / 60 / w, style: /curtain/i.test(f.type) ? "rain" : "sheet" };
  });
}
