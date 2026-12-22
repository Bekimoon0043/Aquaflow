// Measured light distributions and shadow maps of design lights: the pure parts (no WebGL), so they can be tested.
//
// Profile atlas: one block of PROFILE_NC + 1 rows × PROFILE_NG columns per distinct photometric profile (photometry.js
// profileOf), half floats, red channel, read with linear filtering by LIGHT_FRAG beamOf() for type-3 lights.
// Shadow plan: which design lights get a tile in the shadow atlas, where, and through which perspective camera.
import * as THREE from "three";
import { PROFILE_NG, PROFILE_NC, gridDirection } from "@af/engineering/photometry.js";

export const MAX_PROFILES = 64;
export const SHADOW_ATLAS = 2048;
/** Widest shadow camera: half angle from the beam axis, degrees (150° in all). */
export const SHADOW_MAX_HALF_DEG = 75;
export const SHADOW_NEAR = 0.25;
/** Texels a shadow tile takes in the tile table: its view-projection matrix (4 columns), then light position + tangent per texel. */
export const SHADOW_INFO_TEXELS = 5;
const DEG = Math.PI / 180;

/**
 * Profiles of the spots (s.profile), one slot per distinct key, at most MAX_PROFILES.
 * Returns { data: Uint16Array (half floats, R), width: NG, height, slots: Map(key → slot) }.
 * Texel (col, slot·(NC+1) + row) = profile.grid[row·NG + col].
 */
export function profileAtlas(spots, max = MAX_PROFILES) {
  const slots = new Map(), list = [];
  for (const s of spots || []) { const p = s?.profile; if (!p?.grid || slots.has(p.key) || list.length >= max) continue; slots.set(p.key, list.length); list.push(p); }
  const NG = PROFILE_NG, rows = PROFILE_NC + 1, height = Math.max(1, list.length) * rows, data = new Uint16Array(NG * height);
  list.forEach((p, k) => { for (let i = 0; i < rows * NG; i++) data[k * rows * NG + i] = THREE.DataUtils.toHalfFloat(p.grid[i]); });
  return { data, width: NG, height, slots };
}

/** Texel coordinates (x over NG, y over the atlas height) LIGHT_FRAG samples for fixture-frame direction (a right, b up, c axis). */
export function profileTexel(slot, a, b, c) {
  const x = Math.sqrt(Math.acos(Math.max(-1, Math.min(1, c))) / Math.PI) * (PROFILE_NG - 1) + 0.5;
  let C = Math.atan2(b, a) / (2 * Math.PI); C -= Math.floor(C);
  return [x, slot * (PROFILE_NC + 1) + C * PROFILE_NC + 0.5];
}

/**
 * Tangents of a design light's shadow camera, { l, r, b, t } across right (l < r) and up (b < t): the whole
 * beam out to where it is dark, at most SHADOW_MAX_HALF_DEG from the axis. A measured light: every direction where
 * its profile is above 2 % of the peak (light behind the cap is not shadowed). A projector: its picture rectangle.
 */
const frustumCache = new Map();
export function shadowFrustum(s) {
  const cap = SHADOW_MAX_HALF_DEG * DEG, pad = 4 * DEG, T = (x) => Math.tan(Math.max(-cap, Math.min(cap, x)));
  if (s.profile?.grid) {
    if (frustumCache.has(s.profile.key)) return frustumCache.get(s.profile.key);
    let a0 = 0, a1 = 0, b0 = 0, b1 = 0, any = false;
    const g = s.profile.grid, NG = PROFILE_NG;
    for (let row = 0; row < PROFILE_NC; row++) for (let col = 0; col < NG; col++) {
      if (!(g[row * NG + col] > 0.02)) continue;
      let [a, b, c] = gridDirection(row, col); const gam = Math.acos(Math.max(-1, Math.min(1, c)));
      if (gam > cap) { const k = Math.sin(cap) / (Math.hypot(a, b) || 1); a *= k; b *= k; c = Math.cos(cap); }
      const x = Math.atan2(a, c), y = Math.atan2(b, c);
      if (!any) { a0 = a1 = x; b0 = b1 = y; any = true; } else { a0 = Math.min(a0, x); a1 = Math.max(a1, x); b0 = Math.min(b0, y); b1 = Math.max(b1, y); }
    }
    const f = { l: T(a0 - pad), r: T(a1 + pad), b: T(b0 - pad), t: T(b1 + pad) };
    frustumCache.set(s.profile.key, f); return f;
  }
  // A projector: its picture's rectangle (a hard edge), with half a degree to spare.
  const k = 1 + Math.max(0, s.soft || 0), m = s.projector ? 0.5 * DEG : pad * 0.75, ha = Math.atan((s.tanA || 0.4) * k) + m, hb = Math.atan((s.tanB || s.tanA || 0.4) * k) + m;
  return { l: -T(ha), r: T(ha), b: -T(hb), t: T(hb) };
}

/**
 * Which design lights get a shadow tile. One tile per fixture (the parts of a linear bar share one, from the bar's
 * centre), the brightest first (cd × parts × dimmer). tile: texels a side as the quality asks (0 = no shadow maps);
 * it halves down to 256 while more lights want a tile than the atlas holds.
 * Returns { tile, perRow, list: [{ id, index, x, y, z, dir, right, far, frustum }], byId: Map(id → entry) }.
 */
export function planShadowTiles(spots, { tile = 512, atlas = SHADOW_ATLAS } = {}) {
  const groups = new Map();
  for (const s of spots || []) {
    if (!s?.design) continue;
    let g = groups.get(s.id);
    if (!g) groups.set(s.id, (g = { id: s.id, parts: [], weight: 0 }));
    g.parts.push(s); g.weight += (s.cd || 0) * (s.dimmer ?? 1);
  }
  const want = [...groups.values()].sort((a, b) => b.weight - a.weight || String(a.id).localeCompare(String(b.id)));
  if (!(tile > 0) || !want.length) return { tile: 0, perRow: 0, list: [], byId: new Map() };
  while (tile > 256 && (atlas / tile) ** 2 < want.length) tile /= 2;
  const perRow = Math.floor(atlas / tile), list = [];
  for (const g of want.slice(0, perRow * perRow)) {
    const n = g.parts.length, s0 = g.parts[0];
    const c = g.parts.reduce((m, p) => [m[0] + p.x / n, m[1] + p.y / n, m[2] + p.z / n], [0, 0, 0]);
    const reach = Math.max(...g.parts.map((p) => Math.hypot(p.x - c[0], p.y - c[1], p.z - c[2]) + (p.range || 0)));
    list.push({ id: g.id, index: list.length, x: c[0], y: c[1], z: c[2], dir: s0.dir, right: s0.right, far: Math.max(SHADOW_NEAR * 4, reach), frustum: shadowFrustum(s0) });
  }
  return { tile, perRow, list, byId: new Map(list.map((e) => [e.id, e])) };
}

/** Up axis of a light frame: cross(right, dir) (photometry's C 90°). */
export function upOf(right, dir) { return [right[1] * dir[2] - right[2] * dir[1], right[2] * dir[0] - right[0] * dir[2], right[0] * dir[1] - right[1] * dir[0]]; }

/**
 * View-projection matrix of a shadow tile: a camera at the light looking along dir, its x axis `right` and its y axis
 * cross(right, dir), the frustum's tangents, near SHADOW_NEAR, far e.far. dir/right: the light's aim now (a moving head turns).
 */
export function shadowMatrix(e, dir = e.dir, right = e.right) {
  const d = new THREE.Vector3(...dir).normalize(), r0 = new THREE.Vector3(...right);
  const r = r0.addScaledVector(d, -r0.dot(d)).normalize(), u = new THREE.Vector3().crossVectors(r, d);
  const world = new THREE.Matrix4().makeBasis(r, u, d.clone().negate()).setPosition(e.x, e.y, e.z), n = SHADOW_NEAR, f = e.frustum;
  const proj = new THREE.Matrix4().makePerspective(f.l * n, f.r * n, f.t * n, f.b * n, n, e.far);
  return proj.multiply(world.invert());
}

/** Tangent one shadow texel spans (the larger of the two axes): the shader's distance-proportional bias. */
export const texelTangent = (e, tile) => Math.max(e.frustum.r - e.frustum.l, e.frustum.t - e.frustum.b) / Math.max(1, tile);

/** Key of what a tile shows: it is drawn again only when this changes (or the scene does). */
export const tileKey = (e, dir, right, tile) => [e.x, e.y, e.z, ...dir, ...right].map((v) => v.toFixed(4)).join(",") + `|${tile}`;
