/**
 * playFeatures.js - the bodies of water play equipment (engineering/waterPark), as three.js objects.
 *
 * playFeatureObject(T, spec) builds the parts of one item (catalog.js) into a group, origin at the middle of its
 * base, +Y up, coloured by the feature's palette. Moving parts hang in pivot groups:
 *   spin  turns about its upright at the item's rpm (the same turn the water renderers give its outlets);
 *   tip   a bucket, tipped while its dump nozzle runs and filling again after (its water shows inside it).
 * group.userData.animate(t, level) puts them at show time t; level(fixtureId, t) is the show's level of a nozzle
 * (0..1), or null without a show. ModelLayer (modelLibrary.js) owns the objects, so the 3D view, the Studio look
 * and AquaFlow Render draw the same bodies.
 */
import { buildPlayFeature, bucketTip, bucketFill } from "../../engineering/waterPark/playFeature.js";
import { SHAPE_NIGHT_FILL } from "./objectMaterial.js";
import { applyFinish } from "./materialLibrary.js";

const D2R = Math.PI / 180;

/** Geometry of one part in the item's frame (catalog.js), or null for a part it cannot read. */
export function partGeometry(T, p) {
  const V3 = (q) => new T.Vector3(Number(q[0]) || 0, Number(q[1]) || 0, Number(q[2]) || 0);
  let g = null;
  switch (p.t) {
    case "tube": {
      const pts = (p.pts || []).map(V3);
      if (pts.length < 2) return null;
      const curve = pts.length === 2 ? new T.LineCurve3(pts[0], pts[1]) : new T.CatmullRomCurve3(pts, false, "centripetal");
      g = new T.TubeGeometry(curve, Math.max(6, pts.length * 6), p.r || 0.05, 12, false);
      return g;                                                 // already in place
    }
    case "trough": return troughGeometry(T, (p.pts || []).map(V3), p.w || 0.7, p.h || 0.25);
    case "sheet": return sheetGeometry(T, p.corners || [], p.sag || 0, p.k ?? 0.015);
    case "cyl": g = new T.CylinderGeometry(p.r2 ?? p.r, p.r, p.h || 0.1, 24, 1); g.translate(0, (p.h || 0.1) / 2, 0); break;
    case "cone": g = new T.ConeGeometry(p.r || 0.1, p.h || 0.2, 20, 1); g.translate(0, (p.h || 0.2) / 2, 0); if (p.down) g.rotateX(Math.PI); break;
    case "ball": g = new T.SphereGeometry(p.r || 0.1, 24, 16); break;
    case "petal": g = new T.SphereGeometry(1, 20, 12); break;
    case "lathe": g = new T.LatheGeometry((p.prof || []).map(([r, y]) => new T.Vector2(Math.max(0, Number(r) || 0), Number(y) || 0)), 36); break;
    case "torus": g = new T.TorusGeometry(p.R || 0.3, p.r || 0.03, 10, 48, (p.arc ?? 360) * D2R); break;
    case "box": g = new T.BoxGeometry(...(p.s || [0.2, 0.2, 0.2])); break;
    default: return null;
  }
  const s = p.t === "petal" ? (p.s || [0.2, 0.02, 0.1]) : p.s && p.t !== "box" ? p.s : null;
  if (s) g.scale(s[0], s[1], s[2]);
  if (p.rot) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler((p.rot[0] || 0) * D2R, (p.rot[1] || 0) * D2R, (p.rot[2] || 0) * D2R)));
  const at = p.p || [0, 0, 0];
  g.translate(at[0] || 0, at[1] || 0, at[2] || 0);
  return g;
}

/**
 * A tensioned cloth between four corners (a shade sail): the twisted surface through them, sagging by `sag` (m) in the
 * middle, `k` thick (both faces drawn, so it shows from above and below). Already in place.
 */
export function sheetGeometry(T, corners, sag = 0, k = 0.015) {
  if (corners.length !== 4) return null;
  const N = 16, pos = [], idx = [], c = corners.map((q) => q.map((v) => Number(v) || 0));
  for (const side of [0, 1]) for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const u = i / N, v = j / N, w = [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v];
    const P = [0, 1, 2].map((a) => w.reduce((s, x, n) => s + x * c[n][a], 0));
    pos.push(P[0], P[1] - sag * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) - side * k, P[2]);
  }
  const at = (side, i, j) => side * (N + 1) * (N + 1) + i * (N + 1) + j;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const a = at(0, i, j), b = at(0, i + 1, j), d = at(0, i, j + 1), e = at(0, i + 1, j + 1);
    idx.push(a, d, b, b, d, e);
    const A = at(1, i, j), B = at(1, i + 1, j), D = at(1, i, j + 1), E = at(1, i + 1, j + 1);
    idx.push(A, B, D, B, E, D);
  }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/**
 * An open slide channel along the points: a half pipe of width w (inside), walls h high, 4 cm thick, its floor on
 * the points. Ends open.
 */
export function troughGeometry(T, pts, w = 0.7, h = 0.25) {
  if (pts.length < 2) return null;
  const curve = new T.CatmullRomCurve3(pts, false, "centripetal"), n = Math.max(12, pts.length * 10), R = w / 2, k = 0.04;
  const ring = 14, pos = [], idx = [], up = new T.Vector3(0, 1, 0);
  // Cross-section: the inner half circle (wall tops at height h over the floor), then back along the outer one.
  const half = (rad) => Array.from({ length: ring + 1 }, (_, i) => { const a = Math.PI + (Math.PI * i) / ring; return [Math.cos(a) * rad, R + Math.sin(a) * rad]; });
  const top = Math.max(h, R);
  const prof = [[-R, top], ...half(R), [R, top], [R + k, top], ...half(R + k).reverse(), [-(R + k), top]];
  for (let i = 0; i <= n; i++) {
    const u = i / n, c = curve.getPointAt(u), tan = curve.getTangentAt(u), side = new T.Vector3().crossVectors(up, tan);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
    const lift = new T.Vector3().crossVectors(tan, side).normalize();
    for (const [x, y] of prof) pos.push(c.x + side.x * x + lift.x * y, c.y + side.y * x + lift.y * y, c.z + side.z * x + lift.z * y);
  }
  const m = prof.length;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const a = i * m + j, b = i * m + ((j + 1) % m), c = (i + 1) * m + j, d = (i + 1) * m + ((j + 1) % m);
    idx.push(a, c, b, b, c, d);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/**
 * The water running down a slide: a thin curved sheet lying in the bottom of the trough (troughGeometry, same
 * points and width), 1.2 cm over its floor, across the lower 100° of the half pipe.
 */
export function slideWaterGeometry(T, pts, w = 0.7) {
  if (pts.length < 2) return null;
  const curve = new T.CatmullRomCurve3(pts, false, "centripetal"), n = Math.max(12, pts.length * 10), R = w / 2, r = R - 0.012;
  const ring = 8, pos = [], idx = [], up = new T.Vector3(0, 1, 0), span = (100 * Math.PI) / 180;
  const prof = Array.from({ length: ring + 1 }, (_, i) => { const a = 1.5 * Math.PI - span / 2 + (span * i) / ring; return [Math.cos(a) * r, R + Math.sin(a) * r]; });
  for (let i = 0; i <= n; i++) {
    const u = i / n, c = curve.getPointAt(u), tan = curve.getTangentAt(u), side = new T.Vector3().crossVectors(up, tan);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
    const lift = new T.Vector3().crossVectors(tan, side).normalize();
    for (const [x, y] of prof) pos.push(c.x + side.x * x + lift.x * y, c.y + side.y * x + lift.y * y, c.z + side.z * x + lift.z * y);
  }
  const m = prof.length;
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + 1, c = a + m, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** Material name of the water in a slide (AquaFlow Render runs it downhill: site model props.waterFlow.materials). */
export const SLIDE_WATER_MATERIAL = "play slide water";

/**
 * A material for a part: glossy painted FRP / steel, or clear PC plate. A slide's trough has a name of its own
 * ("play slide"), so a project can run water down the slides only (site model props.waterFlow.materials).
 */
export const SLIDE_MATERIAL = "play slide";
/**
 * The surface of a part, from what the item is made of (catalog.js material) and the part itself: "frp" (gel coat),
 * "galvanised" or "stainless" (grey metal parts of a steel item), "fabric" (shade cloth), "plastic", "timber".
 */
function hexHsl(hex) {
  const n = parseInt(String(hex || "#888888").replace("#", "").padEnd(6, "8").slice(0, 6), 16) || 0;
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d < 1e-6) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h / 6, s, l };
}
export function partSurface(item, p) {
  const made = String(item?.material || ""), hsl = hexHsl(p.c);
  if (p.t === "sheet") return "fabric";
  if (item?.id === "parked_car") return hsl.l < 0.2 ? "plastic" : "painted";
  if (/hardwood|timber/i.test(made) && hsl.h > 0.04 && hsl.h < 0.12 && hsl.s > 0.25) return "timber";
  if (hsl.s < 0.12 && hsl.l > 0.35 && /stainless/i.test(made)) return "stainless";
  if (hsl.s < 0.12 && hsl.l > 0.3 && /steel|galvanis|aluminium/i.test(made)) return /aluminium/i.test(made) ? "stainless" : "galvanised";
  if (/cast stone|grc|concrete|blockwork/i.test(made) && hsl.s < 0.35) return "concrete";
  if (/frp|fiberglass|fibreglass/i.test(made)) return "frp";
  if (/steel/i.test(made)) return "painted";
  if (/hdpe|polyester|textilene|plastic/i.test(made)) return "plastic";
  return "frp";
}
const SURFACES = {
  frp: { name: "play painted FRP", roughness: 0.3, metalness: 0, finish: "fiberglass", repeat: 2 },
  galvanised: { name: "play galvanised steel", roughness: 0.45, metalness: 0.85, finish: "galvanised", repeat: 2 },
  stainless: { name: "play stainless steel", roughness: 0.3, metalness: 1, finish: "brushed", repeat: 2 },
  fabric: { name: "play shade cloth fabric", roughness: 0.92, metalness: 0, finish: "fabric", repeat: 30 },
  plastic: { name: "play painted FRP", roughness: 0.55, metalness: 0, finish: "plastic", repeat: 3 },
  painted: { name: "play powder coated steel", roughness: 0.38, metalness: 0.25, finish: "plastic", repeat: 3 },
  concrete: { name: "play cast stone", roughness: 0.9, metalness: 0, finish: "concrete", repeat: 0.35 },
  timber: { name: "play timber", roughness: 0.75, metalness: 0, finish: "timber", repeat: 2 },
};
function partMaterial(T, color, glass, slide = false, surface = "frp") {
  const S = SURFACES[surface] || SURFACES.frp;
  const m = new T.MeshStandardMaterial({ color, roughness: glass ? 0.12 : slide ? 0.3 : S.roughness, metalness: glass || slide ? 0 : S.metalness });
  m.name = glass ? "play PC panel" : slide ? SLIDE_MATERIAL : S.name;
  if (!glass && T.DataTexture) applyFinish(T, m, slide ? "fiberglass" : S.finish, [S.repeat, S.repeat]);
  if (glass) { m.transparent = true; m.opacity = 0.6; m.depthWrite = false; }
  else { m.emissive.copy(m.color); m.emissiveIntensity = SHAPE_NIGHT_FILL; }      // the night fill of placed shapes
  return m;
}

/**
 * The body of a play feature. nodeId: the scene node (its nozzles are "<nodeId>~<emitter>", for the buckets).
 * Returns a group with userData.animate(t, level) and userData.moving (true when it has moving parts).
 */
export function playFeatureObject(T, spec, nodeId = "") {
  const f = buildPlayFeature(spec);
  const group = new T.Group();
  group.name = "Play feature";
  if (!f) return group;
  group.name = f.item.name;
  const materials = new Map(), mat = (c, glass, slide, surface) => { const key = `${c}|${glass ? 1 : 0}|${slide ? 1 : 0}|${surface}`; if (!materials.has(key)) materials.set(key, partMaterial(T, c, glass, slide, surface)); return materials.get(key); };
  const pivots = new Map();
  for (const mv of f.moves) {
    const pivot = new T.Group(); pivot.name = `${mv.kind} ${mv.key}`; pivot.position.set(mv.at[0], mv.at[1], mv.at[2]);
    group.add(pivot); pivots.set(mv.key, { move: mv, pivot, water: null });
  }
  for (const p of f.parts) {
    const geo = partGeometry(T, p);
    if (!geo) continue;
    const mesh = new T.Mesh(geo, mat(p.c, p.glass, !p.glass && p.t === "trough", partSurface(f.item, p)));
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = p.t;
    const pv = p.m && pivots.get(p.m);
    if (pv) { mesh.position.set(-pv.move.at[0], -pv.move.at[1], -pv.move.at[2]); pv.pivot.add(mesh); } else group.add(mesh);
    if (p.t === "trough" && !p.dry) {
      // Water runs down every slide: a clear, glossy sheet in the bottom of the trough.
      // Clear water over the slide: the slide's own colour, a little lighter and bluer, and polished.
      const key = `slide water|${p.c}`;
      if (!materials.has(key)) { const w = new T.MeshStandardMaterial({ color: new T.Color(p.c).lerp(new T.Color(0xdff3f6), 0.3), roughness: 0.03, metalness: 0 }); w.name = SLIDE_WATER_MATERIAL; materials.set(key, w); }
      const water = new T.Mesh(slideWaterGeometry(T, (p.pts || []).map((q) => new T.Vector3(Number(q[0]) || 0, Number(q[1]) || 0, Number(q[2]) || 0)), p.w || 0.7), materials.get(key));
      water.name = "slide water"; water.receiveShadow = true; group.add(water);
    }
  }
  // Water standing in each bucket: a disc that rises as it fills.
  for (const pv of pivots.values()) {
    if (pv.move.kind !== "tip") continue;
    const r = (pv.move.r2 || 0.3) * 0.92, water = new T.Mesh(new T.CircleGeometry(r, 28).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x7fb8d8, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.75 }));
    water.material.name = "play bucket water"; water.name = "bucket water"; pv.pivot.add(water); pv.water = water;
  }
  group.traverse((o) => { if (o.isMesh) o.userData.nodeId = nodeId; });
  const moving = [...pivots.values()];
  group.userData.moving = moving.length > 0;
  group.userData.animate = (t, level) => {
    for (const { move, pivot, water } of moving) {
      if (move.kind === "spin") { pivot.rotation.y = -((Number(move.rpm) || 0) / 60) * 2 * Math.PI * t; continue; }
      const lv = level ? (tt) => level(`${nodeId}~${move.emitter}`, tt) : null;
      const tip = bucketTip(lv, t) * (move.deg || 120) * D2R;
      if (move.axis === "z") pivot.rotation.z = -tip; else pivot.rotation.x = tip;
      if (water) {
        const fill = tip > 0.3 ? 0 : bucketFill(lv, t, move.fillS);
        water.visible = fill > 0.02;
        water.position.y = (move.bottom || -0.3) + 0.03 + fill * (move.h || 0.5);
      }
    }
  };
  group.userData.animate(0, null);
  return group;
}

/** Free what a play feature object owns. */
export function disposePlayFeature(group) {
  const seen = new Set();
  group?.traverse?.((o) => { if (!o.isMesh) return; o.geometry?.dispose?.(); if (!seen.has(o.material)) { seen.add(o.material); for (const t of Object.values(o.material?.userData?.finishMaps || {})) t.dispose(); o.material?.dispose?.(); } });
}
