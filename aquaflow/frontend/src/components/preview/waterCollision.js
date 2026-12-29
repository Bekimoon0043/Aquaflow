/**
 * Water that hits things (Show Studio's water, EasyScene). The site's models seen from straight above: per cell of a
 * grid every surface over it, sorted from the top. Surfaces closer than SLAB (6 cm) are one slab: the cloth, ribs and
 * seams of a parasol, a cover plate. A slab with an even number of surfaces is closed on itself (solid on its own); one
 * with an odd number is the top or the underside of something taller, so it pairs with the next odd slab below (a
 * post: its cap and its foot). That gives up to K solid intervals a cell (hi > lo, at least 5 cm thick), so a parasol
 * over a floor jet leaves the air between them open, and a person under a roof is a column of its own.
 * A drop's last step hits a solid it ends in or crosses, so a thin roof or cap is not jumped over, unless the step
 * started inside it: water leaving a body (the cover plate a floor jet stands in) is not stopped by it. AquaFlow Render does the same on the GPU
 * (engine._colMap: depth peeling, WATER_VERT solidAt).
 *
 * collisionField(root) rasterises the lying triangles of every visible mesh under root (world space); walls show only
 * through their tops and bottoms, as from above. A dense mesh (a scanned figure, a detailed tree) is a solid column
 * from its lowest to its highest vertex in each cell. firstHit() finds the first time a flight enters something solid
 * after it has been in the open once: water leaving a nozzle on a body starts inside that body.
 */

const NONE = -1e9, EPS = 0.004, SLAB = 0.06, THIN = 0.05, DENSE_TRIS = 20000, DENSE_POINTS = 60000, K = 4;

/**
 * The field of the meshes under root: { x0, z0, cell, nx, nz, s, ct, cb, count } (s: K intervals a cell, hi then lo) or null when there is
 * nothing (ct / cb: the columns of dense meshes). cell (m) grows when the site is large, so the grid stays within maxCells.
 */
export function collisionField(T, root, { cell = 0.08, maxCells = 2_000_000, skip = null } = {}) {
  if (!root) return null;
  root.updateMatrixWorld(true);
  const meshes = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    for (let p = o; p; p = p.parent) if (p.visible === false) return;
    if (skip?.(o)) return;
    meshes.push(o);
  });
  if (!meshes.length) return null;
  const box = new T.Box3(), bb = new T.Box3(), mi = new T.Matrix4(), mats = [];
  for (const o of meshes) {
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const list = [];
    if (o.isInstancedMesh) for (let i = 0; i < o.count; i += 1) { o.getMatrixAt(i, mi); list.push(new T.Matrix4().multiplyMatrices(o.matrixWorld, mi)); }
    else list.push(o.matrixWorld);
    for (const w of list) { box.union(bb.copy(o.geometry.boundingBox).applyMatrix4(w)); mats.push([o, w]); }
  }
  if (box.isEmpty()) return null;
  const sx = box.max.x - box.min.x, sz = box.max.z - box.min.z;
  const c = Math.max(cell, Math.sqrt((sx * sz) / maxCells));
  const nx = Math.max(1, Math.ceil(sx / c) + 1), nz = Math.max(1, Math.ceil(sz / c) + 1), x0 = box.min.x, z0 = box.min.z, N = nx * nz;
  const ct = new Float32Array(N).fill(NONE), cb = new Float32Array(N).fill(-NONE);
  // Every surface sample: its cell and height (grown as needed), sorted per cell afterwards.
  let ks = new Int32Array(1 << 16), ys = new Float32Array(1 << 16), m = 0;
  const surf = (k, y) => {
    if (m === ks.length) { const k2 = new Int32Array(m * 2), y2 = new Float32Array(m * 2); k2.set(ks); y2.set(ys); ks = k2; ys = y2; }
    ks[m] = k; ys[m] = y; m += 1;
  };
  const cellOf = (x, z) => { const i = Math.floor((x - x0) / c), j = Math.floor((z - z0) / c); return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i; };
  const a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3();
  for (const [o, w] of mats) {
    const pos = o.geometry.attributes.position, idx = o.geometry.index, n = idx ? idx.count : pos.count;
    if (n / 3 > DENSE_TRIS) {
      const stride = Math.max(1, Math.ceil(pos.count / DENSE_POINTS));
      for (let v = 0; v < pos.count; v += stride) {
        a.fromBufferAttribute(pos, v).applyMatrix4(w); const k = cellOf(a.x, a.z); if (k < 0) continue;
        if (a.y > ct[k]) ct[k] = a.y; if (a.y < cb[k]) cb[k] = a.y;
      }
      continue;
    }
    for (let t = 0; t + 2 < n; t += 3) {
      const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(w); b.fromBufferAttribute(pos, i1).applyMatrix4(w); d.fromBufferAttribute(pos, i2).applyMatrix4(w);
      const den = (b.z - d.z) * (a.x - d.x) + (d.x - b.x) * (a.z - d.z);
      if (Math.abs(den) < 1e-10) continue;   // a wall: from above it has no area
      const i0c = Math.max(0, Math.floor((Math.min(a.x, b.x, d.x) - x0) / c)), i1c = Math.min(nx - 1, Math.floor((Math.max(a.x, b.x, d.x) - x0) / c));
      const j0c = Math.max(0, Math.floor((Math.min(a.z, b.z, d.z) - z0) / c)), j1c = Math.min(nz - 1, Math.floor((Math.max(a.z, b.z, d.z) - z0) / c));
      let hit = false;
      for (let j = j0c; j <= j1c; j += 1) for (let i = i0c; i <= i1c; i += 1) {
        const px = x0 + (i + 0.5) * c, pz = z0 + (j + 0.5) * c;
        const l1 = ((b.z - d.z) * (px - d.x) + (d.x - b.x) * (pz - d.z)) / den, l2 = ((d.z - a.z) * (px - d.x) + (a.x - d.x) * (pz - d.z)) / den, l3 = 1 - l1 - l2;
        if (l1 < 0 || l2 < 0 || l3 < 0) continue;
        surf(j * nx + i, l1 * a.y + l2 * b.y + l3 * d.y); hit = true;
      }
      // A triangle smaller than a cell covers no cell centre: its middle stands for it.
      if (!hit) { const k = cellOf((a.x + b.x + d.x) / 3, (a.z + b.z + d.z) / 3); if (k >= 0) surf(k, (a.y + b.y + d.y) / 3); }
    }
  }
  return { x0, z0, cell: c, nx, nz, s: intervals(N, ks, ys, m), ct, cb, count: meshes.length };
}

/** The solid intervals of each cell from its surface samples: K pairs (hi, lo) a cell, NONE where there are fewer. */
function intervals(N, ks, ys, m) {
  const start = new Int32Array(N + 1);
  for (let i = 0; i < m; i += 1) start[ks[i] + 1] += 1;
  for (let k = 0; k < N; k += 1) start[k + 1] += start[k];
  const at = start.slice(0, N), Y = new Float32Array(m);
  for (let i = 0; i < m; i += 1) Y[at[ks[i]]++] = ys[i];
  const S = new Float32Array(N * K * 2).fill(NONE), col = [];
  for (let k = 0; k < N; k += 1) {
    const a = start[k], b = start[k + 1]; if (a === b) continue;
    const ys1 = Y.subarray(a, b).sort().reverse();
    // slabs from the top: [hi, lo, distinct surfaces]
    col.length = 0; let hi = ys1[0], lo = hi, n = 1;
    for (let i = 1; i < ys1.length; i += 1) {
      const y = ys1[i];
      if (lo - y > SLAB) { col.push(hi, lo, n); hi = lo = y; n = 1; } else { if (lo - y > EPS) n += 1; lo = y; }
    }
    col.push(hi, lo, n);
    let q = 0, open = NONE, openLo = NONE; const o = k * K * 2;
    const put = (h, l) => {
      l = Math.min(l, h - THIN);
      if (q < K) { S[o + q * 2] = h; S[o + q * 2 + 1] = l; q += 1; } else S[o + K * 2 - 1] = Math.min(S[o + K * 2 - 1], l);
    };
    for (let i = 0; i < col.length; i += 3) {
      const h = col[i], l = col[i + 1], odd = col[i + 2] % 2 === 1;
      if (open > NONE) { if (odd) { put(open, l); open = NONE; } }   // inside: even slabs belong to it
      else if (odd) { open = h; openLo = l; } else put(h, l);
    }
    if (open > NONE) put(open, openLo);   // a sheet with nothing to close it: itself
  }
  return S;

}

// The last step (py to y) hits a solid it ends in or crosses, unless it started inside it in the same cell (leaving a
// body is no hit; coming from the side into a post is). py null: is y inside?
const within = (y, lo, hi, py, same) => py == null ? y >= lo - 0.01 && y <= hi + 0.01
  : !(same && py <= hi + 0.01 && py >= lo - 0.01) && Math.max(y, py) >= lo - 0.01 && Math.min(y, py) <= hi + 0.01;
const cellAt = (f, x, z) => { const i = Math.floor((x - f.x0) / f.cell), j = Math.floor((z - f.z0) / f.cell); return i < 0 || j < 0 || i >= f.nx || j >= f.nz ? -1 : j * f.nx + i; };

/** Is (x, y, z) inside something? With the point one step before (px, py, pz): does that step hit something? */
export function solidAt(f, x, y, z, py = null, px = x, pz = z) {
  const k = cellAt(f, x, z); if (k < 0) return false;
  const o = k * K * 2, s = f.s, same = cellAt(f, px, pz) === k;
  if (f.ct[k] > NONE && within(y, f.cb[k], f.ct[k], py, same)) return true;
  for (let q = 0; q < K; q += 1) {
    const hi = s[o + q * 2]; if (hi <= NONE) return false;
    if (within(y, s[o + q * 2 + 1], hi, py, same)) return true;
  }
  return false;
}

/** Is (x, y, z) itself inside something (no margin)? */
function insideAt(f, x, y, z) {
  const k = cellAt(f, x, z); if (k < 0) return false;
  if (f.ct[k] > NONE && y <= f.ct[k] && y >= f.cb[k]) return true;
  const o = k * K * 2, s = f.s;
  for (let q = 0; q < K; q += 1) { const hi = s[o + q * 2]; if (hi <= NONE) return false; if (y <= hi && y >= s[o + q * 2 + 1]) return true; }
  return false;
}

/**
 * The first time in (0, min(age, tLand)] the flight at(A, out) — out: a 3-array it fills with the point — enters
 * something solid, once armed: at once when it starts in the open, else after it has been in the open once (a nozzle on
 * a body): { t, up } (up: it struck from below), or null.
 * Steps of tLand / steps, then 5 halvings, as in AquaFlow Render.
 */
const P = [0, 0, 0], Q = [0, 0, 0];
export function firstHit(f, at, tLand, age, steps = 14) {
  if (!f || !(tLand > 0)) return null;
  const dt = tLand / steps;
  at(0, P); let px = P[0], py = P[1], pz = P[2], armed = !insideAt(f, px, py, pz);
  for (let s = 1; s <= steps; s += 1) {
    const A = dt * s; if (A > age + dt) break;
    at(A, P); const inside = solidAt(f, P[0], P[1], P[2], py, px, pz);
    if (inside && armed) {
      let a0 = A - dt, a1 = A; at(a0, Q); let ax = Q[0], ay = Q[1], az = Q[2];
      for (let h = 0; h < 5; h += 1) { const mid = (a0 + a1) / 2; at(mid, Q); if (solidAt(f, Q[0], Q[1], Q[2], ay, ax, az)) a1 = mid; else { a0 = mid; ax = Q[0]; ay = Q[1]; az = Q[2]; } }
      at(a1, Q); const up = Q[1] > ay;
      return a1 < tLand ? { t: a1, up } : null;
    }
    if (!armed && !insideAt(f, P[0], P[1], P[2])) armed = true;
    px = P[0]; py = P[1]; pz = P[2];
  }
  return null;
}
