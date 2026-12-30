/**
 * landscape.js - the meshes of the land round a site (engineering/waterPark/terrain.js): terrain, roads, paths,
 * car parks, planting beds and hedges. ModelLayer (modelLibrary.js) draws them like shapes, so the 3D view, the
 * Studio look and AquaFlow Render show them. Material names tell AquaFlow Render what each surface is (grass,
 * paving, concrete); the finishes (materialLibrary.js) give asphalt, stone and timber their grain.
 *
 * landscapeObject(T, spec) → THREE.Group; disposeLandscape(group).
 */
import { normalizeLandscape, terrainGrid, polygonDistance, stripEdges, parkingBays, polyArea } from "../../engineering/waterPark/terrain.js";
import { applyFinish } from "./materialLibrary.js";

const hash = (i, s = 0) => { let h = (i * 374761393 + s * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };

function material(T, name, color, roughness, { finish = null, repeat = [1, 1], vcol = false, metalness = 0 } = {}) {
  const m = new T.MeshStandardMaterial({ color, roughness, metalness, vertexColors: vcol });
  m.name = name;
  if (finish) applyFinish(T, m, finish, repeat);
  return m;
}
function mesh(T, geo, mat, name) { const o = new T.Mesh(geo, mat); o.name = name; o.castShadow = true; o.receiveShadow = true; return o; }

/** One geometry of many copies of `base` (non-indexed), each moved by its matrix and coloured. */
function merged(T, base, list) {
  const src = base.index ? base.toNonIndexed() : base, P = src.attributes.position, N = src.attributes.normal, n = P.count;
  const pos = new Float32Array(n * 3 * list.length), nor = new Float32Array(n * 3 * list.length), col = new Float32Array(n * 3 * list.length);
  const v = new T.Vector3(), nm = new T.Matrix3();
  list.forEach(({ matrix, color }, k) => {
    nm.getNormalMatrix(matrix);
    for (let i = 0; i < n; i++) {
      const o = (k * n + i) * 3;
      v.fromBufferAttribute(P, i).applyMatrix4(matrix); pos[o] = v.x; pos[o + 1] = v.y; pos[o + 2] = v.z;
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[o] = v.x; nor[o + 1] = v.y; nor[o + 2] = v.z;
      col[o] = color.r; col[o + 1] = color.g; col[o + 2] = color.b;
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setAttribute("normal", new T.BufferAttribute(nor, 3)); g.setAttribute("color", new T.BufferAttribute(col, 3));
  g.setAttribute("uv", new T.BufferAttribute(new Float32Array(n * 2 * list.length), 2));
  return g;
}
const mat4 = (T, x, y, z, s = [1, 1, 1], ry = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ry), new T.Vector3(...s));

/** A flat strip along plan points at height y (uv: u along in metres, v across). */
function stripGeometry(T, pts, width, y = 0.02) {
  const e = stripEdges(pts, width), pos = [], uv = [], idx = [];
  e.forEach((s, i) => { pos.push(s.l[0], y, s.l[1], s.r[0], y, s.r[1]); uv.push(s.u, 0, s.u, width); if (i) { const a = 2 * (i - 1); idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } });
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** A flat polygon at height y (uv in metres). */
function polygonGeometry(T, pts, y = 0.02) {
  const shape = new T.Shape(pts.map(([x, z]) => new T.Vector2(x, -z))), g = new T.ShapeGeometry(shape);
  g.rotateX(-Math.PI / 2); g.translate(0, y, 0);
  const P = g.attributes.position, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getX(i); uv[i * 2 + 1] = P.getZ(i); }
  g.setAttribute("uv", new T.BufferAttribute(uv, 2)); g.computeVertexNormals();
  return g;
}

function terrainMesh(T, s) {
  const g = terrainGrid(s), pos = new Float32Array(g.nx * g.ny * 3), col = new Float32Array(g.nx * g.ny * 3), uv = new Float32Array(g.nx * g.ny * 2), idx = [];
  const grass = new T.Color("#5a8a3c"), dry = new T.Color("#8c8a4e"), soil = new T.Color("#7a6248"), c = new T.Color();
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    const k = j * g.nx + i, x = g.x0 + i * g.cell, z = g.y0 + j * g.cell, inside = polygonDistance(x, z, g.platform) < 0;
    const h = inside ? g.level - 0.04 : g.h[k];   // under the park's own surfaces on the platform
    pos.set([x, h, z], k * 3); uv.set([x / 4, z / 4], k * 2);
    const hx = g.h[j * g.nx + Math.min(g.nx - 1, i + 1)] - g.h[j * g.nx + Math.max(0, i - 1)], hz = g.h[Math.min(g.ny - 1, j + 1) * g.nx + i] - g.h[Math.max(0, j - 1) * g.nx + i];
    const steep = Math.min(1, Math.hypot(hx, hz) / (2 * g.cell) / 0.5), n = hash(k, s.seed);
    c.copy(grass).lerp(dry, 0.35 * n + 0.15 * Math.sin(x * 0.05 + z * 0.03)).lerp(soil, steep * 0.7); col.set([c.r, c.g, c.b], k * 3);
  }
  for (let j = 0; j < g.ny - 1; j++) for (let i = 0; i < g.nx - 1; i++) {
    const a = j * g.nx + i, b = a + 1, cc = a + g.nx, d = cc + 1, mx = g.x0 + (i + 0.5) * g.cell, mz = g.y0 + (j + 0.5) * g.cell;
    if (polygonDistance(mx, mz, g.platform) < -g.cell * 1.5) continue;   // the park's middle: its own ground is there
    idx.push(a, cc, b, b, cc, d);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(pos, 3)); geo.setAttribute("color", new T.BufferAttribute(col, 3)); geo.setAttribute("uv", new T.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const o = mesh(T, geo, material(T, "terrain grass lawn", "#ffffff", 0.95, { vcol: true }), "Terrain"); o.castShadow = false;
  return o;
}

function roadGroup(T, s, group) {
  const L = s.pts.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - s.pts[i - 1][0], p[1] - s.pts[i - 1][1]) : a), 0);
  group.add(mesh(T, stripGeometry(T, s.pts, s.width, 0.03), material(T, "road asphalt", "#5a5a5c", 0.95, { finish: "asphalt", repeat: [1, 1] }), "Road"));
  const boxes = [], white = new T.Color("#f2f2ee"), grey = new T.Color("#c9c6bf");
  for (let i = 1; i < s.pts.length; i++) {
    const [ax, ay] = s.pts[i - 1], [bx, by] = s.pts[i], len = Math.hypot(bx - ax, by - ay), ang = Math.atan2(-(by - ay), bx - ax), dx = (bx - ax) / len, dy = (by - ay) / len;
    if (s.kerb) for (const side of [-1, 1]) { const off = side * (s.width / 2 + 0.08); boxes.push({ matrix: mat4(T, (ax + bx) / 2 - dy * off, 0.07, (ay + by) / 2 + dx * off, [len, 0.14, 0.16], ang), color: grey }); }
    if (s.lines) for (let u = 1.5; u < len - 1; u += 6) boxes.push({ matrix: mat4(T, ax + dx * (u + 1.5), 0.036, ay + dy * (u + 1.5), [3, 0.004, 0.12], ang), color: white });
  }
  if (boxes.length) group.add(mesh(T, merged(T, new T.BoxGeometry(1, 1, 1), boxes), material(T, "kerb concrete", "#ffffff", 0.8, { vcol: true }), "Kerbs and lines"));
  group.userData.lengthM = L;
}

function parkingGroup(T, s, group) {
  const p = parkingBays(s), slab = new T.BoxGeometry(p.w + 2, 0.05, p.d + 2); slab.translate(0, 0.005, 0);
  const uv = slab.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (p.w + 2) / 4, uv.getY(i) * (p.d + 2) / 4);
  group.add(mesh(T, slab, material(T, "car park asphalt", "#565658", 0.95, { finish: "asphalt", repeat: [1, 1] }), "Car park"));
  const white = new T.Color("#f4f4f0"), lines = [];
  for (const b of p.bays) { const z0 = b.y; for (const sx of [-0.5, 0.5]) lines.push({ matrix: mat4(T, b.x + sx * s.bayW, 0.034, z0, [0.1, 0.004, s.bayL * 0.95]), color: white }); }
  group.add(mesh(T, merged(T, new T.BoxGeometry(1, 1, 1), lines), material(T, "road marking paint", "#ffffff", 0.6, { vcol: true }), "Bay lines"));
}

function bedGroup(T, s, group) {
  const top = polygonGeometry(T, s.pts, s.height);
  group.add(mesh(T, top, material(T, "planting soil mulch", "#5b4330", 1, { finish: "concrete", repeat: [1, 1] }), "Planting bed"));
  // an edge of timber or stone round it, as high as the bed
  const edge = [], timber = new T.Color("#8a6446"), ring = [...s.pts, s.pts[0]];
  for (let i = 1; i < ring.length; i++) { const [ax, ay] = ring[i - 1], [bx, by] = ring[i], len = Math.hypot(bx - ax, by - ay); edge.push({ matrix: mat4(T, (ax + bx) / 2, s.height / 2, (ay + by) / 2, [len + 0.12, Math.max(0.08, s.height + 0.04), 0.12], Math.atan2(-(by - ay), bx - ax)), color: timber }); }
  if (s.height > 0.02) group.add(mesh(T, merged(T, new T.BoxGeometry(1, 1, 1), edge), material(T, "bed edging timber", "#ffffff", 0.8, { vcol: true }), "Bed edging"));
  // the plants, scattered over the bed (a jittered grid, so they do not clump)
  const A = polyArea(s.pts), n = Math.max(1, Math.round(A * s.density)), xs = s.pts.map((p) => p[0]), ys = s.pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], step = Math.sqrt(((x1 - x0) * (y1 - y0)) / n);
  const greens = ["#3f6f2c", "#4d7f35", "#2f5f2a", "#5b8a3a", "#6a7f3a"].map((c) => new T.Color(c)), blooms = ["#e84393", "#f5c518", "#ffffff", "#e8622a", "#9b59b6", "#ff7aa8"].map((c) => new T.Color(c));
  const shrubs = [], flowers = [];
  let k = 0;
  for (let y = y0 + step / 2; y < y1; y += step) for (let x = x0 + step / 2; x < x1; x += step) {
    k += 1; const px = x + (hash(k, 1) - 0.5) * step * 0.8, py = y + (hash(k, 2) - 0.5) * step * 0.8;
    if (polygonDistance(px, py, s.pts) > -0.25) continue;
    const kind = s.plants === "mixed" ? (hash(k, 3) < 0.5 ? "shrubs" : "flowers") : s.plants;
    if (kind === "shrubs") { const r = 0.35 + 0.35 * hash(k, 4); shrubs.push({ matrix: mat4(T, px, s.height + r * 0.6, py, [r, r * (0.75 + 0.3 * hash(k, 5)), r], hash(k, 6) * 6), color: greens[k % greens.length] }); }
    else if (kind === "grasses") { const r = 0.25 + 0.15 * hash(k, 4); shrubs.push({ matrix: mat4(T, px, s.height + r, py, [r * 0.7, r * 2.2, r * 0.7], hash(k, 6) * 6), color: new T.Color("#9aa65a").lerp(new T.Color("#c8b878"), hash(k, 7)) }); }
    else { const r = 0.16 + 0.06 * hash(k, 4); shrubs.push({ matrix: mat4(T, px, s.height + r * 0.5, py, [r * 1.4, r, r * 1.4], 0), color: greens[(k + 2) % greens.length] });
      for (let f = 0; f < 5; f++) flowers.push({ matrix: mat4(T, px + (hash(k * 7 + f, 8) - 0.5) * r * 2, s.height + r * 1.1, py + (hash(k * 7 + f, 9) - 0.5) * r * 2, [0.05, 0.05, 0.05]), color: blooms[(k + f) % blooms.length] }); }
  }
  if (shrubs.length) group.add(mesh(T, merged(T, new T.IcosahedronGeometry(1, 1), shrubs), material(T, "shrub leaves", "#ffffff", 0.9, { vcol: true }), "Plants"));
  if (flowers.length) group.add(mesh(T, merged(T, new T.IcosahedronGeometry(1, 0), flowers), material(T, "flower petals", "#ffffff", 0.7, { vcol: true }), "Flowers"));
}

function hedgeGroup(T, s, group) {
  const parts = [], greens = ["#2f5a26", "#36652b", "#2b5223"].map((c) => new T.Color(c)), base = new T.IcosahedronGeometry(1, 1);
  let k = 0;
  for (let i = 1; i < s.pts.length; i++) {
    const [ax, ay] = s.pts[i - 1], [bx, by] = s.pts[i], len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / (s.width * 0.7)));
    for (let j = 0; j <= n; j++) { k += 1; const u = j / n, x = ax + (bx - ax) * u, z = ay + (by - ay) * u, w = s.width * (0.55 + 0.1 * hash(k, 1));
      parts.push({ matrix: mat4(T, x, s.height / 2, z, [w, s.height / 2 + 0.05 * hash(k, 2), w], hash(k, 3) * 6), color: greens[k % 3] }); }
  }
  group.add(mesh(T, merged(T, base, parts), material(T, "hedge leaves", "#ffffff", 0.92, { vcol: true }), "Hedge"));
}

/** The group of meshes of a landscape spec. */
export function landscapeObject(T, spec) {
  const s = normalizeLandscape(spec), group = new T.Group();
  group.name = s ? `Landscape: ${s.kind}` : "Landscape";
  if (!s) return group;
  if (s.kind === "terrain") group.add(terrainMesh(T, s));
  else if (s.kind === "road") roadGroup(T, s, group);
  else if (s.kind === "path") group.add(mesh(T, stripGeometry(T, s.pts, s.width, 0.025), s.surface === "timber" ? material(T, "boardwalk timber", "#9b6a3f", 0.75, { finish: "timber", repeat: [0.4, 0.4] }) : s.surface === "gravel" ? material(T, "gravel path", "#bfb39a", 1, { finish: "asphalt", repeat: [0.8, 0.8] }) : material(T, "paving path", "#cfc6b4", 0.85, { finish: "stone", repeat: [0.5, 0.5] }), "Path"));
  else if (s.kind === "parking") parkingGroup(T, s, group);
  else if (s.kind === "bed") bedGroup(T, s, group);
  else if (s.kind === "hedge") hedgeGroup(T, s, group);
  return group;
}

/** Free what a landscape group owns. */
export function disposeLandscape(group) {
  group?.traverse?.((o) => { if (!o.isMesh) return; o.geometry?.dispose?.(); for (const t of Object.values(o.material?.userData?.finishMaps || {})) t.dispose(); o.material?.dispose?.(); });
}
