/**
 * materialLibrary.js - ready-made materials for a water park (and any site): water, concrete, fiberglass, metal,
 * fabric, plastic, stone, timber, tiles. A preset is a props.material (objectMaterial.js) with a `finish`: the
 * surface's grain, drawn as pictures made here (colour, bumps and shine), so concrete looks cast, a gel coat shines
 * with a faint orange peel, galvanised steel shows its spangle and shade cloth its weave. The 3D view, the Studio
 * look and AquaFlow Render all read those pictures (map, normalMap, roughnessMap).
 *
 * finishPixels(finish, size) is pure (typed arrays); finishTextures(T, finish) makes three.js textures of them,
 * once per finish.
 */

/** The finishes a material can have. scale: metres one picture covers, as made. */
export const FINISHES = {
  none: { label: "Smooth (no grain)", scale: 1 },
  concrete: { label: "Cast concrete", scale: 1.5 },
  fiberglass: { label: "Fiberglass gel coat", scale: 0.6 },
  brushed: { label: "Brushed stainless", scale: 0.4 },
  galvanised: { label: "Hot-dip galvanised", scale: 0.8 },
  fabric: { label: "Woven fabric / shade cloth", scale: 0.12 },
  plastic: { label: "Moulded plastic (HDPE)", scale: 0.3 },
  water: { label: "Rippled water", scale: 2 },
  tiles: { label: "Mosaic tiles", scale: 0.4 },
  timber: { label: "Timber grain", scale: 0.8 },
  asphalt: { label: "Asphalt", scale: 1 },
  stone: { label: "Stone paving", scale: 1.8 },
};
export const FINISH_IDS = Object.keys(FINISHES);

/** Presets, by group, in the order the Inspector shows them. */
export const MATERIAL_PRESETS = [
  { id: "water-clear", group: "Water", label: "Clear pool water", material: { color: "#7cc6d6", roughness: 0.04, metalness: 0, opacity: 0.35, finish: "water" } },
  { id: "water-deep", group: "Water", label: "Deep blue water", material: { color: "#1f6f9a", roughness: 0.05, metalness: 0, opacity: 0.6, finish: "water" } },
  { id: "water-natural", group: "Water", label: "Natural pond water", material: { color: "#4f7a5a", roughness: 0.06, metalness: 0, opacity: 0.7, finish: "water" } },
  { id: "concrete-fair", group: "Concrete", label: "Fair-faced concrete", material: { color: "#bdb8ae", roughness: 0.88, metalness: 0, finish: "concrete" } },
  { id: "concrete-white", group: "Concrete", label: "White pool render", material: { color: "#e9e7e1", roughness: 0.8, metalness: 0, finish: "concrete" } },
  { id: "concrete-exposed", group: "Concrete", label: "Exposed aggregate deck", material: { color: "#c9bda6", roughness: 0.92, metalness: 0, finish: "stone", scale: 0.6 } },
  { id: "frp-gloss", group: "Fiberglass", label: "FRP gel coat, gloss", material: { color: "#2f80ed", roughness: 0.22, metalness: 0, finish: "fiberglass" } },
  { id: "frp-satin", group: "Fiberglass", label: "FRP gel coat, satin", material: { color: "#f5c518", roughness: 0.4, metalness: 0, finish: "fiberglass" } },
  { id: "steel-stainless", group: "Metal", label: "Stainless steel 316, brushed", material: { color: "#c9ccd0", roughness: 0.32, metalness: 1, finish: "brushed" } },
  { id: "steel-galvanised", group: "Metal", label: "Hot-dip galvanised steel", material: { color: "#a9adb1", roughness: 0.5, metalness: 0.85, finish: "galvanised" } },
  { id: "steel-powder", group: "Metal", label: "Powder-coated steel", material: { color: "#3a4048", roughness: 0.55, metalness: 0.1, finish: "plastic" } },
  { id: "aluminium", group: "Metal", label: "Anodised aluminium", material: { color: "#d7d9dc", roughness: 0.38, metalness: 1, finish: "brushed", scale: 0.8 } },
  { id: "fabric-hdpe", group: "Fabric", label: "HDPE shade cloth", material: { color: "#f1ece2", roughness: 0.95, metalness: 0, finish: "fabric" } },
  { id: "fabric-pvc", group: "Fabric", label: "PVC-coated polyester membrane", material: { color: "#fafafa", roughness: 0.6, metalness: 0, finish: "fabric", scale: 0.05 } },
  { id: "plastic-hdpe", group: "Plastic", label: "HDPE play panel", material: { color: "#e23b3b", roughness: 0.62, metalness: 0, finish: "plastic" } },
  { id: "plastic-pc", group: "Plastic", label: "Clear polycarbonate", material: { color: "#dff3ff", roughness: 0.08, metalness: 0, opacity: 0.3, finish: "none" } },
  { id: "plastic-epdm", group: "Plastic", label: "EPDM safety surface", material: { color: "#3fb6a8", roughness: 0.95, metalness: 0, finish: "asphalt", scale: 0.3 } },
  { id: "tiles-pool", group: "Tiles and stone", label: "Pool mosaic tiles", material: { color: "#8fd0e6", roughness: 0.25, metalness: 0, finish: "tiles" } },
  { id: "stone-paving", group: "Tiles and stone", label: "Sandstone paving", material: { color: "#d3c4a6", roughness: 0.85, metalness: 0, finish: "stone" } },
  { id: "asphalt-road", group: "Tiles and stone", label: "Asphalt road", material: { color: "#4a4a4c", roughness: 0.95, metalness: 0, finish: "asphalt" } },
  { id: "timber-deck", group: "Timber", label: "Hardwood decking", material: { color: "#9b6a3f", roughness: 0.75, metalness: 0, finish: "timber" } },
];
export const PRESET_BY_ID = new Map(MATERIAL_PRESETS.map((p) => [p.id, p]));
export const PRESET_GROUPS = [...new Set(MATERIAL_PRESETS.map((p) => p.group))];

/** The preset a material is (same finish and colour), or null. */
export function presetOf(material) {
  if (!material?.finish) return null;
  return MATERIAL_PRESETS.find((p) => p.material.finish === material.finish && p.material.color === material.color) || null;
}

// ── the pictures ─────────────────────────────────────────────────────────────────────────────────
const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
/** Value noise that tiles over `period` cells. */
function vnoise(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const w = (i) => ((i % period) + period) % period;
  const a = hash(w(xi), w(yi), seed), b = hash(w(xi + 1), w(yi), seed), c = hash(w(xi), w(yi + 1), seed), d = hash(w(xi + 1), w(yi + 1), seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const fbm = (u, v, base, oct, seed) => { let s = 0, amp = 0.5, f = base; for (let o = 0; o < oct; o++) { s += amp * vnoise(u * f, v * f, f, seed + o); amp *= 0.5; f *= 2; } return s; };
/** Distance to the nearest of a tiling grid of jittered points (cells per side n): [nearest, second, id]. */
function cells(u, v, n, seed) {
  const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y); let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j, wx = ((cx % n) + n) % n, wy = ((cy % n) + n) % n, px = cx + hash(wx, wy, seed), py = cy + hash(wx, wy, seed + 7), d = Math.hypot(px - x, py - y);
    if (d < d1) { d2 = d1; d1 = d; id = hash(wx, wy, seed + 3); } else if (d < d2) d2 = d;
  }
  return [d1, d2, id];
}

/**
 * The finish at one point (u, v in 0..1, tiling): { a: colour factor 0..1, h: height 0..1, r: roughness factor 0..1 }.
 */
function sample(finish, u, v) {
  switch (finish) {
    case "concrete": { const n = fbm(u, v, 4, 5, 11), pore = hash(Math.floor(u * 256), Math.floor(v * 256), 5) > 0.985 ? 0.35 : 0, blot = fbm(u, v, 2, 3, 19);
      return { a: 0.8 + 0.14 * n + 0.06 * blot - pore, h: 0.5 + 0.35 * (n - 0.5) - pore, r: 0.85 + 0.15 * n }; }
    case "fiberglass": { const n = fbm(u, v, 16, 3, 23); return { a: 0.97 + 0.02 * n, h: 0.5 + 0.2 * (n - 0.5), r: 0.85 + 0.15 * fbm(u, v, 4, 2, 29) }; }
    case "brushed": { const n = fbm(u * 0.05, v, 64, 4, 31), s = vnoise(u * 2, v * 512, 512, 37); return { a: 0.9 + 0.08 * n, h: 0.5 + 0.25 * (s - 0.5), r: 0.7 + 0.3 * s }; }
    case "galvanised": { const [d1, d2, id] = cells(u, v, 9, 41), edge = Math.min(1, (d2 - d1) * 6); return { a: 0.78 + 0.2 * id - 0.06 * (1 - edge), h: 0.5 + 0.1 * id, r: 0.6 + 0.4 * (1 - id) }; }
    case "fabric": { const N = 24, x = u * N, y = v * N, wx = Math.sin(Math.PI * x) ** 2, wy = Math.sin(Math.PI * y) ** 2, over = (Math.floor(x) + Math.floor(y)) % 2 ? wx : wy, gap = Math.min(wx + 0.25, 1) * Math.min(wy + 0.25, 1);
      return { a: 0.72 + 0.26 * over * gap, h: 0.25 + 0.7 * over, r: 0.9 + 0.1 * (1 - over) }; }
    case "plastic": { const n = fbm(u, v, 32, 2, 43); return { a: 0.95 + 0.03 * n, h: 0.5 + 0.3 * (n - 0.5), r: 0.85 + 0.15 * n }; }
    case "water": { const k = 2 * Math.PI; const h = 0.5 + 0.18 * Math.sin(k * (3 * u + 2 * v)) + 0.12 * Math.sin(k * (-4 * u + 5 * v)) + 0.2 * (fbm(u, v, 8, 3, 47) - 0.5); return { a: 1, h, r: 1 }; }
    case "tiles": { const N = 8, fx = (u * N) % 1, fy = (v * N) % 1, g = Math.min(fx, 1 - fx, fy, 1 - fy) < 0.05, id = hash(Math.floor(u * N), Math.floor(v * N), 53);
      return { a: g ? 0.62 : 0.86 + 0.12 * id, h: g ? 0.2 : 0.6, r: g ? 1 : 0.45 + 0.2 * id }; }
    case "timber": { const n = fbm(u, v * 0.1, 8, 4, 59), ring = 0.5 + 0.5 * Math.sin((v * 18 + n * 6) * Math.PI), board = (Math.floor(u * 4) + 1) % 4 === 0 && (u * 4) % 1 < 0.04;
      return { a: board ? 0.45 : 0.74 + 0.2 * ring, h: board ? 0.1 : 0.5 + 0.15 * ring, r: 0.85 + 0.15 * ring }; }
    case "asphalt": { const s = hash(Math.floor(u * 256), Math.floor(v * 256), 61), n = fbm(u, v, 16, 3, 67); return { a: 0.75 + 0.2 * s * s + 0.05 * n, h: 0.3 + 0.6 * s, r: 0.9 + 0.1 * s }; }
    case "stone": { const [d1, d2, id] = cells(u, v, 4, 71), joint = d2 - d1 < 0.06, n = fbm(u, v, 8, 4, 73);
      return { a: joint ? 0.55 : 0.8 + 0.12 * id + 0.08 * n, h: joint ? 0.15 : 0.55 + 0.2 * n, r: joint ? 1 : 0.85 + 0.1 * n }; }
    default: return { a: 1, h: 0.5, r: 1 };
  }
}

/** How strong the bumps of a finish are (the normal map's slope per unit of height). */
const BUMP = { concrete: 2.5, fiberglass: 0.6, brushed: 0.8, galvanised: 0.8, fabric: 4, plastic: 0.8, water: 3, tiles: 3, timber: 2, asphalt: 3, stone: 4 };

/**
 * The pictures of a finish, size × size: { map, normal, rough } as RGBA bytes (map grey, normal tangent space,
 * roughness in green as three.js reads it), or null for no finish. Pure.
 */
export function finishPixels(finish, size = 256) {
  if (!FINISHES[finish] || finish === "none") return null;
  const N = size, H = new Float32Array(N * N), map = new Uint8Array(N * N * 4), normal = new Uint8Array(N * N * 4), rough = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const s = sample(finish, x / N, y / N), i = y * N + x, a = Math.max(0, Math.min(1, s.a)) * 255, r = Math.max(0, Math.min(1, s.r)) * 255;
    H[i] = s.h; map[i * 4] = map[i * 4 + 1] = map[i * 4 + 2] = a; map[i * 4 + 3] = 255;
    rough[i * 4] = rough[i * 4 + 2] = 0; rough[i * 4 + 1] = r; rough[i * 4 + 3] = 255;
  }
  const k = BUMP[finish] || 1;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const h = (xx, yy) => H[((yy + N) % N) * N + ((xx + N) % N)], dx = (h(x + 1, y) - h(x - 1, y)) * k, dy = (h(x, y + 1) - h(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
    normal[i] = ((-dx / l) * 0.5 + 0.5) * 255; normal[i + 1] = ((-dy / l) * 0.5 + 0.5) * 255; normal[i + 2] = ((1 / l) * 0.5 + 0.5) * 255; normal[i + 3] = 255;
  }
  return { map, normal, rough, size: N };
}

const made = new Map();
/** three.js textures of a finish (cached, shared): { map, normalMap, roughnessMap }, or null. */
export function finishTextures(T, finish) {
  if (!FINISHES[finish] || finish === "none") return null;
  if (made.has(finish)) return made.get(finish);
  const px = finishPixels(finish, 256), tex = (data, srgb) => {
    const t = new T.DataTexture(data, px.size, px.size, T.RGBAFormat);
    t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
    if (srgb && T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
    t.userData.finish = finish; t.needsUpdate = true; return t;
  };
  const out = { map: tex(px.map, true), normalMap: tex(px.normal, false), roughnessMap: tex(px.rough, false) };
  made.set(finish, out);
  return out;
}

/**
 * Put a finish on a material (its own copies of the shared pictures, repeated `repeat` times), or take one away.
 * repeat: [u, v]. Returns the material.
 */
export function applyFinish(T, material, finish, repeat = [1, 1]) {
  const own = material.userData.finishMaps;
  if (own) { for (const t of Object.values(own)) t.dispose(); delete material.userData.finishMaps; for (const k of ["map", "normalMap", "roughnessMap"]) if (material[k]?.userData?.finish) material[k] = null; }
  const base = finishTextures(T, finish);
  if (!base) { material.needsUpdate = true; return material; }
  const maps = {};
  for (const [k, t] of Object.entries(base)) { const c = t.clone(); c.repeat.set(repeat[0], repeat[1]); c.needsUpdate = true; c.userData.finish = finish; maps[k] = c; material[k] = c; }
  material.userData.finishMaps = maps;
  if (material.normalScale) material.normalScale.set(1, 1);
  material.needsUpdate = true;
  return material;
}
