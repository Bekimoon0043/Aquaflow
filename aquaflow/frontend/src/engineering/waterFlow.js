// Water flow drawn by the designer: running water laid over whatever is there (a site model,
// the paving, the ground). Two shapes:
//   "path"    a stream: clicked points from where the water starts to where it ends, with a width
//   "spread"  a spring: one clicked point, the water runs outward from it over a radius
// The water follows the surface under it, so it runs over steps and down faces on its own.
//
// Project data (engineering.water_features, with the rivers, falls and wall films):
//   { type: "flow", id, name, shape: "path" | "spread", path: [{x, y, level}], width, radius, speed, amount }
//     path    plan metres (x right, y down the screen, as everywhere in AquaFlow); level = height of the
//             clicked surface above 0 (m). A spread uses path[0] only.
//     width   of a stream (m);  radius of a spread (m)
//     speed   how fast the water runs (m/s);  amount 0..1 how much water (thin film .. full sheet)
//     foam    white water, 0..2 (1 = as designed, 0 = glassy);  waves  wave fronts, 0..2 (0 = smooth)
//
// Pure geometry: no three.js, no DOM. The Studio drapes a see-through film over the surface
// (components/preview/waterFlowLayer.js); AquaFlow Render wets the surfaces themselves from a
// flow map (render/src/engine). Both work from the functions here, in the world frame
// ({x, z} metres, level up).

const num = (v, d = 0) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const FLOW_TYPE = "flow";
export const FLOW_LIMITS = { width: [0.2, 30], radius: [0.3, 40], speed: [0.05, 3], amount: [0.1, 1], foam: [0, 2], waves: [0, 2] };
export const FLOW_DEFAULTS = { width: 1.2, radius: 3, speed: 0.6, amount: 0.8, foam: 1, waves: 1 };
/** A surface this far above the clicked level still carries the water; anything higher is overhead. */
export const FLOW_HEADROOM = 0.6;
/** The film lies this far above the surface (m), clear of depth fighting. */
export const FLOW_LIFT = 0.012;

export const isFlow = (f) => f?.type === FLOW_TYPE;

/** A usable flow with every number in range, or null. Points keep their own frame ({x, y} or {x, z}). */
export function normalizeFlow(f) {
  if (!isFlow(f)) return null;
  const shape = f.shape === "spread" ? "spread" : "path";
  const path = (Array.isArray(f.path) ? f.path : [])
    .filter((p) => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y ?? p.z)))
    .map((p) => ({ ...p, x: Number(p.x), ...("z" in p && !("y" in p) ? { z: Number(p.z) } : { y: Number(p.y) }), level: num(p.level) }));
  if (path.length < (shape === "spread" ? 1 : 2)) return null;
  const lim = (key) => clamp(num(f[key], FLOW_DEFAULTS[key]), ...FLOW_LIMITS[key]);
  return { ...f, type: FLOW_TYPE, shape, path: shape === "spread" ? path.slice(0, 1) : path,
    width: lim("width"), radius: lim("radius"), speed: lim("speed"), amount: lim("amount"), foam: lim("foam"), waves: lim("waves") };
}

/** The flows among a project's water features, normalised. */
export function flowsOf(features) { return (features || []).map(normalizeFlow).filter(Boolean); }

/** A new flow from clicked points (plan frame, with levels); named and numbered after the ones there. */
export function createFlow(shape, points, features = [], settings = {}) {
  const spread = shape === "spread", word = spread ? "Spring" : "Stream";
  const ids = new Set((features || []).map((f) => f?.id)), names = new Set((features || []).map((f) => f?.name));
  let n = 1, k = 1; while (ids.has(`flow-${n}`)) n++; while (names.has(`${word} ${k}`)) k++;
  return normalizeFlow({ type: FLOW_TYPE, id: `flow-${n}`, name: `${word} ${k}`, shape: spread ? "spread" : "path",
    path: points.map((p) => ({ x: p.x, y: p.y, level: num(p.level) })), ...FLOW_DEFAULTS, ...settings });
}

/** The same flow running the other way (a spread stays as it is). */
export function reverseFlow(f) { return f.shape === "path" ? { ...f, path: [...f.path].reverse() } : f; }

/** A flow in the world frame: path points {x, z, level}. toWorld({x, y}) → {x, z}. */
export function flowInWorld(f, toWorld) {
  const n = normalizeFlow(f); if (!n) return null;
  return { ...n, path: n.path.map((p) => { const w = toWorld({ x: p.x, y: p.y }); return { x: w.x, z: w.z, level: p.level }; }) };
}

/** Length of a world-frame path (m). */
export function pathLength(path) { let l = 0; for (let i = 1; i < path.length; i++) l += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z); return l; }

/**
 * Centreline of a stream: corners rounded, a point every `step` metres.
 * Each point: {x, z, level, top, s}: top = the highest surface that still belongs to the stream
 * there (the higher end of that stretch plus headroom), s = distance from the start.
 */
export function flowCenterline(flow, step = 0.25) {
  const src = flow.path, n = src.length;
  let pts = src.map((p, i) => ({ x: p.x, z: p.z, level: p.level,
    top: Math.max(p.level, src[Math.max(0, i - 1)].level, src[Math.min(n - 1, i + 1)].level) + FLOW_HEADROOM }));
  const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, level: a.level + (b.level - a.level) * t, top: a.top + (b.top - a.top) * t });
  for (let r = 0; r < 2 && pts.length > 2; r++) {     // Chaikin: round the corners, keep the ends
    const o = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) o.push(mix(pts[i], pts[i + 1], 0.25), mix(pts[i], pts[i + 1], 0.75));
    o.push(pts.at(-1)); pts = o;
  }
  const out = []; let s = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
    if (l < 1e-6) continue;
    const k = Math.max(1, Math.ceil(l / step));
    for (let j = 0; j < k; j++) { const q = mix(a, b, j / k); q.s = s + l * (j / k); out.push(q); }
    s += l;
  }
  const last = { ...pts.at(-1), s }; out.push(last);
  return out;
}

/** World box a flow can wet: {x0, z0, x1, z1}. */
export function flowBounds(flow, margin = 0) {
  if (flow.shape === "spread") { const c = flow.path[0], r = flow.radius + margin; return { x0: c.x - r, z0: c.z - r, x1: c.x + r, z1: c.z + r }; }
  const h = flow.width / 2 + margin; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const p of flow.path) { x0 = Math.min(x0, p.x - h); x1 = Math.max(x1, p.x + h); z0 = Math.min(z0, p.z - h); z1 = Math.max(z1, p.z + h); }
  return { x0, z0, x1, z1 };
}

/** How strong the water is across and along a stream: 1 in the body, 0 at the banks and ends. */
function pathFade(s, len, across, half) {
  const e = Math.abs(across) / half, bank = 1 - e * e * e * e;
  const head = clamp(s / Math.min(0.5, len * 0.15 + 1e-6), 0, 1), tail = clamp((len - s) / Math.min(1.0, len * 0.25 + 1e-6), 0, 1);
  return clamp(bank, 0, 1) * head * tail;
}
/** The same for a spread: full at the spring, thinning out over the last third of the radius. */
function spreadFade(r, radius) { return clamp((radius - r) / (radius * 0.35), 0, 1); }

/**
 * Visit every cell of a regular grid that a flow covers, with the flow's own coordinates there.
 * grid: {x0, z0, cell, nx, nz} (cell centres at x0 + (i + 0.5) * cell).
 * visit(index, {s, across, ox, oz, top, fade}): s = distance run (m), across = offset from the
 * centreline (m; for a spread the angle in turns), (ox, oz) = direction of flow.
 */
export function scanFlow(flow, grid, visit, margin = 0) {
  const { x0, z0, cell, nx, nz } = grid, out = { s: 0, across: 0, ox: 0, oz: 0, top: 0, fade: 0 };
  const span = (lo, hi, o, n) => [Math.max(0, Math.floor((lo - o) / cell)), Math.min(n - 1, Math.ceil((hi - o) / cell))];
  if (flow.shape === "spread") {
    const c = flow.path[0], R = flow.radius + margin, [i0, i1] = span(c.x - R, c.x + R, x0, nx), [k0, k1] = span(c.z - R, c.z + R, z0, nz);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const dx = x0 + (i + 0.5) * cell - c.x, dz = z0 + (k + 0.5) * cell - c.z, r = Math.hypot(dx, dz);
      if (r > R) continue;
      out.s = r; out.across = Math.atan2(dz, dx) / (2 * Math.PI); out.ox = r > 1e-6 ? dx / r : 1; out.oz = r > 1e-6 ? dz / r : 0;
      out.top = c.level + FLOW_HEADROOM; out.fade = spreadFade(Math.min(r, flow.radius), flow.radius);
      visit(k * nx + i, out);
    }
    return;
  }
  const line = flowCenterline(flow, Math.max(0.1, cell * 2)), len = line.at(-1).s, half = flow.width / 2, reach = half + margin;
  const b = flowBounds(flow, margin + cell), [gi0, gi1] = span(b.x0, b.x1, x0, nx), [gk0, gk1] = span(b.z0, b.z1, z0, nz);
  const w = gi1 - gi0 + 1, h = gk1 - gk0 + 1; if (w <= 0 || h <= 0) return;
  const best = new Float32Array(w * h).fill(Infinity), seg = new Int32Array(w * h), par = new Float32Array(w * h);
  for (let n = 0; n < line.length - 1; n++) {
    const a = line[n], c = line[n + 1], dx = c.x - a.x, dz = c.z - a.z, l2 = dx * dx + dz * dz; if (l2 < 1e-12) continue;
    const [i0, i1] = span(Math.min(a.x, c.x) - reach, Math.max(a.x, c.x) + reach, x0, nx), [k0, k1] = span(Math.min(a.z, c.z) - reach, Math.max(a.z, c.z) + reach, z0, nz);
    for (let k = Math.max(k0, gk0); k <= Math.min(k1, gk1); k++) for (let i = Math.max(i0, gi0); i <= Math.min(i1, gi1); i++) {
      const px = x0 + (i + 0.5) * cell - a.x, pz = z0 + (k + 0.5) * cell - a.z, t = clamp((px * dx + pz * dz) / l2, 0, 1);
      const d = Math.hypot(px - dx * t, pz - dz * t), j = (k - gk0) * w + (i - gi0);
      if (d <= reach && d < best[j]) { best[j] = d; seg[j] = n; par[j] = t; }
    }
  }
  for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) {
    const j = k * w + i; if (best[j] === Infinity) continue;
    const a = line[seg[j]], c = line[seg[j] + 1], t = par[j], dx = c.x - a.x, dz = c.z - a.z, l = Math.hypot(dx, dz);
    const px = x0 + (gi0 + i + 0.5) * cell - a.x, pz = z0 + (gk0 + k + 0.5) * cell - a.z, side = px * dz - pz * dx >= 0 ? 1 : -1;
    out.s = a.s + l * t; out.across = best[j] * side; out.ox = dx / l; out.oz = dz / l; out.top = a.top + (c.top - a.top) * t;
    out.fade = pathFade(out.s, len, Math.min(best[j], half), half);
    visit((gk0 + k) * nx + gi0 + i, out);
  }
}

// ── the surface under a flow ─────────────────────────────────────────────────────────────

/**
 * An empty height grid over a flow: for every cell the flow covers, the highest surface under the
 * flow's ceiling will be kept (rasterTriangle). Cells the flow does not cover take no surface.
 */
export function createHeightGrid(flow, { maxCells = 560, minCell = 0.05 } = {}) {
  const b = flowBounds(flow, 0.3), cell = Math.max(minCell, Math.max(b.x1 - b.x0, b.z1 - b.z0) / maxCells);
  const nx = Math.max(2, Math.ceil((b.x1 - b.x0) / cell)), nz = Math.max(2, Math.ceil((b.z1 - b.z0) / cell));
  const grid = { x0: b.x0, z0: b.z0, x1: b.x0 + nx * cell, z1: b.z0 + nz * cell, cell, nx, nz,
    h: new Float32Array(nx * nz).fill(-Infinity), top: new Float32Array(nx * nz).fill(-Infinity), hits: 0 };
  scanFlow(flow, grid, (j, c) => { grid.top[j] = c.top; }, 0.3);
  return grid;
}

/** Put one triangle of a surface (world metres, y up) into a height grid. */
export function rasterTriangle(g, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const lox = Math.min(ax, bx, cx), hix = Math.max(ax, bx, cx), loz = Math.min(az, bz, cz), hiz = Math.max(az, bz, cz);
  if (hix < g.x0 || lox > g.x1 || hiz < g.z0 || loz > g.z1) return;
  const { x0, z0, cell, nx, nz, h, top } = g;
  const put = (i, k, y) => { if (i < 0 || k < 0 || i >= nx || k >= nz) return; const j = k * nx + i; if (y <= top[j] && y > h[j]) { h[j] = y; g.hits++; } };
  // Its corners always count, so a triangle smaller than a cell is not lost.
  put(Math.floor((ax - x0) / cell), Math.floor((az - z0) / cell), ay);
  put(Math.floor((bx - x0) / cell), Math.floor((bz - z0) / cell), by);
  put(Math.floor((cx - x0) / cell), Math.floor((cz - z0) / cell), cy);
  const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  if (Math.abs(det) < 1e-12) return;      // on edge seen from above (a wall): its corners are enough
  const i0 = Math.max(0, Math.floor((lox - x0) / cell)), i1 = Math.min(nx - 1, Math.floor((hix - x0) / cell));
  const k0 = Math.max(0, Math.floor((loz - z0) / cell)), k1 = Math.min(nz - 1, Math.floor((hiz - z0) / cell));
  for (let k = k0; k <= k1; k++) {
    const pz = z0 + (k + 0.5) * cell;
    for (let i = i0; i <= i1; i++) {
      const j = k * nx + i; if (top[j] === -Infinity) continue;
      const px = x0 + (i + 0.5) * cell;
      const u = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / det, v = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / det, w = 1 - u - v;
      if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue;
      const y = u * ay + v * by + w * cy;
      if (y <= top[j] && y > h[j]) { h[j] = y; g.hits++; }
    }
  }
}

/** Height of the surface at a point of a filled grid, or NaN where the flow has nothing under it. */
export function heightAt(g, x, z) {
  const fx = (x - g.x0) / g.cell - 0.5, fz = (z - g.z0) / g.cell - 0.5, i = Math.floor(fx), k = Math.floor(fz), { nx, nz, h } = g;
  const at = (a, b) => (a < 0 || b < 0 || a >= nx || b >= nz ? -Infinity : h[b * nx + a]);
  const q = [at(i, k), at(i + 1, k), at(i, k + 1), at(i + 1, k + 1)], ok = q.filter((v) => v > -Infinity);
  if (ok.length === 4) {
    const hi = Math.max(...q), lo = Math.min(...q);
    if (hi - lo > g.cell * 0.75) return hi;      // at a step: stay on the upper surface until past its edge
    const tx = fx - i, tz = fz - k;
    return (q[0] * (1 - tx) + q[1] * tx) * (1 - tz) + (q[2] * (1 - tx) + q[3] * tx) * tz;
  }
  if (ok.length) return Math.max(...ok);
  let best = NaN, bd = Infinity;                 // a small gap in the model: the nearest surface beside it
  for (let b = k - 2; b <= k + 3; b++) for (let a = i - 2; a <= i + 3; a++) { const v = at(a, b); if (v === -Infinity) continue; const d = (a - fx) ** 2 + (b - fz) ** 2; if (d < bd) { bd = d; best = v; } }
  return best;
}

// ── the film the Studio draws ─────────────────────────────────────────────────────────────

/**
 * The sheet of water of one flow, lying on the surface.
 * surface(x, z) → height of what is under the water there, or NaN for nothing (see heightAt).
 * Without a surface function, or when nothing at all lies under the flow, the water lies flat at
 * the clicked levels (a flow drawn on open ground).
 * Returns { positions, uvs, fades, indices, bare }: uv = (across, along) in metres for a stream,
 * (turns round the spring, distance from it) for a spread; fade 1 = full water, 0 = edge.
 */
export function drapeFlow(flow, surface = null, { lift = FLOW_LIFT, maxVerts = 60000 } = {}) {
  const pos = [], uv = [], fade = [], valid = [], level = [];
  let cols, rows;
  if (flow.shape === "spread") {
    const c = flow.path[0], R = flow.radius;
    let ringStep = clamp(R / 40, 0.06, 0.3), spokes = clamp(Math.ceil((2 * Math.PI * R) / 0.14), 24, 240);
    rows = Math.max(6, Math.ceil(R / ringStep)); while ((rows + 1) * (spokes + 1) > maxVerts) { rows = Math.ceil(rows * 0.8); spokes = Math.ceil(spokes * 0.8); }
    cols = spokes;
    for (let j = 0; j <= rows; j++) for (let k = 0; k <= cols; k++) {
      const r = (R * j) / rows, a = (2 * Math.PI * k) / cols, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
      pos.push(x, 0, z); uv.push(k / cols, r); fade.push(spreadFade(r, R)); level.push(c.level);
    }
  } else {
    const W = flow.width, across = clamp(W / 14, 0.06, 0.3); cols = clamp(Math.ceil(W / across), 4, 60);
    let line = flowCenterline(flow, clamp(W / 14, 0.08, 0.25));
    if (line.length * (cols + 1) > maxVerts) line = flowCenterline(flow, (line.at(-1).s * (cols + 1)) / maxVerts);
    rows = line.length - 1; const len = line.at(-1).s;
    for (let j = 0; j <= rows; j++) {
      const a = line[Math.max(0, j - 1)], b = line[Math.min(rows, j + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, p = line[j];
      for (let k = 0; k <= cols; k++) {
        const o = ((k / cols) * 2 - 1) * (W / 2);
        pos.push(p.x + (dz / l) * o, 0, p.z - (dx / l) * o); uv.push(o, p.s); fade.push(pathFade(p.s, len, o, W / 2)); level.push(p.level);
      }
    }
  }
  const n = level.length; let found = 0;
  for (let i = 0; i < n; i++) {
    const y = surface ? surface(pos[i * 3], pos[i * 3 + 2]) : NaN;
    valid.push(Number.isFinite(y)); if (valid[i]) { found++; pos[i * 3 + 1] = y + lift; }
  }
  const bare = found === 0;
  if (bare) for (let i = 0; i < n; i++) { pos[i * 3 + 1] = level[i] + lift; valid[i] = true; }
  const idx = [], row = cols + 1;
  for (let j = 0; j < rows; j++) for (let k = 0; k < cols; k++) {
    const a = j * row + k, b = a + row;
    if (valid[a] && valid[b] && valid[a + 1]) idx.push(a, b, a + 1);
    if (valid[a + 1] && valid[b] && valid[b + 1]) idx.push(a + 1, b, b + 1);
  }
  return { positions: new Float32Array(pos), uvs: new Float32Array(uv), fades: new Float32Array(fade), indices: new Uint32Array(idx), bare, shape: flow.shape };
}

// ── the flow map AquaFlow Render wets surfaces from ────────────────────────────────────────

/**
 * One map over all flows, seen from above.
 * Returns null without flows, else { box: {x0, z0, x1, z1}, w, h, a, b }:
 *   a (RGBA float): distance run (m), across (m; turns for a spread), water amount 0..1, ceiling (m)
 *   b (RGBA float): flow direction x, z, 1 for a spread else 0, speed (m/s)
 *   c (RGBA float): white water 0..2, wave fronts 0..2, 0, 0
 * Row 0 is z0. Where flows overlap the stronger water wins.
 */
export function buildFlowMap(flows, { maxSize = 1536, texel = 0.04 } = {}) {
  const list = (flows || []).filter((f) => f && f.amount > 0); if (!list.length) return null;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const f of list) { const b = flowBounds(f, 0.2); x0 = Math.min(x0, b.x0); z0 = Math.min(z0, b.z0); x1 = Math.max(x1, b.x1); z1 = Math.max(z1, b.z1); }
  const cell = Math.max(texel, Math.max(x1 - x0, z1 - z0) / maxSize), w = Math.max(2, Math.ceil((x1 - x0) / cell)), h = Math.max(2, Math.ceil((z1 - z0) / cell));
  const a = new Float32Array(w * h * 4), b = new Float32Array(w * h * 4), c = new Float32Array(w * h * 4), grid = { x0, z0, cell, nx: w, nz: h };
  for (const f of list) scanFlow(f, grid, (j, q) => {
    const k = f.amount * q.fade, o = j * 4; if (k <= a[o + 2]) return;
    a[o] = q.s; a[o + 1] = q.across; a[o + 2] = k; a[o + 3] = q.top;
    b[o] = q.ox; b[o + 1] = q.oz; b[o + 2] = f.shape === "spread" ? 1 : 0; b[o + 3] = f.speed;
    c[o] = f.foam ?? 1; c[o + 1] = f.waves ?? 1;
  });
  return { box: { x0, z0, x1: x0 + w * cell, z1: z0 + h * cell }, w, h, cell, a, b, c };
}
