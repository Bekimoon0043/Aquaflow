// The parts of the model import that are plain arithmetic on names, numbers and pixels: finding a
// picture by name, reading the PBR lines of an .mtl, recognising a texture set by its file names,
// turning old shininess into roughness, height maps into normal maps, DDS blocks into pixels, and
// swapping the pictures inside a GLB. No 3D library and no browser objects, so all of it is tested
// directly.
import { PICTURE_EXTENSIONS } from "./modelImportText.js";

export const extOf = (name) => (String(name).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || "";
export const cleanPath = (name) => { let s = String(name).split(/[?#]/)[0]; try { s = decodeURIComponent(s); } catch { /* a bare % in a file name */ } return s.replace(/\\/g, "/").replace(/^file:\/+/i, "").replace(/^(\.\/)+/, "").trim(); };
export const baseOf = (name) => cleanPath(name).split("/").pop().toLowerCase();
export const stemOf = (name) => baseOf(name).replace(/\.[a-z0-9]+$/, "");
const isPicture = (name) => PICTURE_EXTENSIONS.includes(extOf(name));

/** What a picture file's first bytes say it is (the extension is often wrong). null when unknown. */
export function sniffPicture(bytes, name = "") {
  const b = bytes, at = (i, s) => { for (let k = 0; k < s.length; k++) if (b[i + k] !== s.charCodeAt(k)) return false; return true; };
  if (!b || b.length < 12) return null;
  if (b[0] === 0x89 && at(1, "PNG")) return "png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (at(0, "GIF8")) return "gif";
  if (at(0, "RIFF") && at(8, "WEBP")) return "webp";
  if (at(4, "ftypavif") || at(4, "ftypavis")) return "avif";
  if (at(0, "DDS ")) return "dds";
  if ((at(0, "II") && b[2] === 42 && b[3] === 0) || (at(0, "MM") && b[2] === 0 && b[3] === 42)) return "tiff";
  if (b[0] === 0x76 && b[1] === 0x2f && b[2] === 0x31 && b[3] === 0x01) return "exr";
  if (at(0, "#?RADIANCE") || at(0, "#?RGBE")) return "hdr";
  if (b[0] === 0xab && at(1, "KTX 20")) return "ktx2";
  if (at(0, "8BPS")) return "psd";
  if (at(0, "BM") && extOf(name) !== "tga") return "bmp";
  if (extOf(name) === "tga") return "tga";
  return null;
}
/** Kinds the browser decodes by itself. The others are decoded here first. */
export const BROWSER_PICTURES = ["png", "jpeg", "gif", "webp", "avif", "bmp"];

/**
 * An index of the supplied files for finding what a model asks for. Models name pictures with the
 * path of the PC they were made on, with another letter case, or with another type than the user
 * has (wall.tga asked, wall.png supplied).
 */
export function makeFileIndex(files) {
  const byPath = new Map(), byBase = new Map(), byStem = new Map();
  for (const f of files) {
    const p = cleanPath(f.name).toLowerCase(), b = baseOf(f.name);
    if (!byPath.has(p)) byPath.set(p, f);
    (byBase.get(b) || byBase.set(b, []).get(b)).push(f);
    if (isPicture(f.name)) { const s = stemOf(f.name); (byStem.get(s) || byStem.set(s, []).get(s)).push(f); }
  }
  return { byPath, byBase, byStem };
}
const EXT_ORDER = ["png", "jpg", "jpeg", "tga", "tif", "tiff", "bmp", "webp", "dds", "exr", "hdr", "ktx2", "gif", "avif"];
/** How many folders two paths share, counted from the file name backwards. */
const sharedTail = (a, b) => { const x = a.split("/").reverse(), y = b.split("/").reverse(); let n = 0; while (n < x.length && n < y.length && x[n] === y[n]) n++; return n; };
/** The supplied file a model means by `asked`, or null. */
export function findFile(index, asked) {
  const p = cleanPath(asked).toLowerCase(); if (!p) return null;
  const exact = index.byPath.get(p); if (exact) return exact;
  const best = (list) => list.slice().sort((a, b) => sharedTail(cleanPath(b.name).toLowerCase(), p) - sharedTail(cleanPath(a.name).toLowerCase(), p))[0];
  const same = index.byBase.get(baseOf(p)); if (same?.length) return best(same);
  if (!isPicture(p)) return null;
  const alike = index.byStem.get(stemOf(p)); if (!alike?.length) return null;
  const want = cleanPath(p).replace(/\.[a-z0-9]+$/, "");
  return alike.slice().sort((a, b) => sharedTail(cleanPath(b.name).toLowerCase().replace(/\.[a-z0-9]+$/, ""), want) - sharedTail(cleanPath(a.name).toLowerCase().replace(/\.[a-z0-9]+$/, ""), want)
    || EXT_ORDER.indexOf(extOf(a.name)) - EXT_ORDER.indexOf(extOf(b.name)))[0];
}

// ── .mtl ─────────────────────────────────────────────────────────────────────
const MAP_OPTION_ARGS = { bm: 1, blendu: 1, blendv: 1, boost: 1, cc: 1, clamp: 1, imfchan: 1, mm: 2, texres: 1, type: 1, o: 3, s: 3, t: 3 };
/** A map line of an .mtl: its options and the file name (which may hold spaces). */
export function parseMtlMap(value) {
  const items = String(value).trim().split(/\s+/), out = { file: "", scale: [1, 1], offset: [0, 0] };
  let i = 0;
  while (i < items.length && /^-[a-z]+$/i.test(items[i]) && items[i].slice(1).toLowerCase() in MAP_OPTION_ARGS && i < items.length - 1) {
    const key = items[i].slice(1).toLowerCase(), max = MAP_OPTION_ARGS[key], args = []; i++;
    // -s, -o and -t take one to three numbers; the others take exactly their count.
    if (max === 3) while (args.length < 3 && i < items.length - 1 && /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(items[i])) args.push(Number(items[i++]));
    else while (args.length < max && i < items.length - 1) args.push(items[i++]);
    if (key === "bm") out.bump = Number(args[0]);
    else if (key === "s") out.scale = [args[0] ?? 1, args[1] ?? args[0] ?? 1];
    else if (key === "o") out.offset = [args[0] ?? 0, args[1] ?? 0];
    else if (key === "clamp") out.clamp = /^on$/i.test(args[0]);
    else if (key === "imfchan") out.channel = String(args[0]).toLowerCase();
  }
  out.file = items.slice(i).join(" ").replace(/^"(.*)"$/, "$1");
  return out;
}
const MTL_MAPS = ["map_kd", "map_ks", "map_ke", "map_ns", "map_d", "map_bump", "bump", "norm", "map_pr", "map_pm", "map_ps", "map_pc", "map_orm", "disp", "map_disp", "refl", "map_refl", "map_ka"];
const MTL_NUMBERS = ["pr", "pm", "ps", "pc", "pcr", "ni", "d", "tr", "ns", "illum", "aniso"];
const MTL_COLOURS = ["ke", "ka", "kd", "ks", "tf"];
/**
 * Everything in an .mtl by material name, with the PBR lines three's reader skips:
 * Pr (roughness), Pm (metal), Ps (sheen), Pc / Pcr (clear coat), Ke, Ni, d / Tr, and the maps
 * map_Pr, map_Pm, map_Ke, norm, map_Bump / bump, map_d, disp.
 * Returns { materials: { name: {...} }, blender: true when Blender wrote the file }.
 */
export function parseMtlPbr(text) {
  const materials = {}; let cur = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim(); if (!line || line[0] === "#") continue;
    const sp = line.search(/\s/), key = (sp < 0 ? line : line.slice(0, sp)).toLowerCase(), value = sp < 0 ? "" : line.slice(sp + 1).trim();
    if (key === "newmtl") { cur = materials[value] = { name: value }; continue; }
    if (!cur || !value) continue;
    if (MTL_MAPS.includes(key)) { const k = key === "bump" ? "map_bump" : key === "map_disp" ? "disp" : key === "map_refl" ? "refl" : key; if (!cur[k]) cur[k] = parseMtlMap(value); }
    else if (MTL_NUMBERS.includes(key)) { const n = Number(value.split(/\s+/)[0]); if (Number.isFinite(n)) cur[key] = n; }
    else if (MTL_COLOURS.includes(key)) { const v = value.split(/\s+/).map(Number); if (Number.isFinite(v[0])) cur[key] = [v[0], v[1] ?? v[0], v[2] ?? v[0]]; }
  }
  return { materials, blender: /^#\s*Blender/im.test(String(text).slice(0, 400)) };
}
// Colour numbers. three's FBX, OBJ and COLLADA readers take every colour number in the file for sRGB and
// turn it to linear (0.7 becomes 0.448). Blender writes the linear numbers of its materials into these
// files (the same numbers it writes into a glTF), so for a file Blender wrote that step darkens the colour.
export const srgbToLinear = (c) => (c < 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export const linearToSrgb = (c) => (c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
/** The reader's colour back to the numbers that stand in the file: the right colour when Blender wrote the file. */
export const asWritten = (rgb) => rgb.map((v) => linearToSrgb(Math.max(0, v)));
/**
 * A glow colour as the file has it → { color: linear, nothing above 1, intensity }. Numbers above 1 are
 * colour × strength (Blender writes Ke 5 2.5 0.5 for an orange glow of strength 5): the strength goes
 * to intensity and the colour keeps its hue. linear: the file's numbers are linear already (Blender).
 */
export function glowFromFile(rgb, linear) {
  const top = Math.max(rgb[0], rgb[1], rgb[2]), k = top > 1 ? 1 / top : 1, c = [rgb[0], rgb[1], rgb[2]].map((v) => Math.max(0, v * k));
  return { color: linear ? c : c.map(srgbToLinear), intensity: top > 1 ? top : 1 };
}
/** True for a COLLADA file that Blender wrote. */
export const blenderDae = (text) => /<authoring_tool>\s*Blender/i.test(String(text).slice(0, 6000));
/**
 * The same .mtl with every map line reduced to what three's reader understands (-bm, -s, -o and the
 * file name), so options like -clamp or -imfchan do not end up inside the file name.
 */
export function cleanMtl(text) {
  return String(text).split(/\r?\n/).map((raw) => {
    const line = raw.trim(), sp = line.search(/\s/), key = sp < 0 ? "" : line.slice(0, sp).toLowerCase();
    if (!MTL_MAPS.includes(key) || !/\s-[a-z]/i.test(` ${line.slice(sp)}`)) return raw;
    const m = parseMtlMap(line.slice(sp + 1));
    return `${line.slice(0, sp)}${m.bump != null ? ` -bm ${m.bump}` : ""}${m.scale[0] !== 1 || m.scale[1] !== 1 ? ` -s ${m.scale[0]} ${m.scale[1]} 1` : ""}${m.offset[0] || m.offset[1] ? ` -o ${m.offset[0]} ${m.offset[1]} 0` : ""} ${m.file}`;
  }).join("\n");
}

// ── Old shading to PBR ───────────────────────────────────────────────────────
const clamp01 = (v) => Math.max(0, Math.min(1, v));
/**
 * Roughness and metal for a Phong / Lambert material.
 *   shininess: the specular exponent (FBX Shininess, OBJ Ns); specular: [r,g,b] linear;
 *   range: the exponent that means a perfect polish in that file type (1000 for OBJ, 100 otherwise);
 *   reflectivity: FBX ReflectionFactor; writer: "blender-fbx" | "blender-obj" | undefined.
 * Blender writes its roughness (and, in FBX, its metal) into these old fields by a fixed rule, which
 * is undone exactly: Ns 250 in an .mtl, or Shininess 25 in an FBX, is a plain material of roughness 0.5.
 * For other programs the same rule is used with care, because the renderer shows a mirror image on
 * anything smoother than about 0.5 and exporters write high exponents on ordinary materials:
 *   a material lands at 0.5 or rougher, and matt when its highlight colour is dark;
 *   only a high exponent together with a strong highlight colour (a polished surface) goes below 0.5.
 * Metal is never guessed from shine.
 */
export function phongToPbr({ shininess, specular, reflectivity, writer, lambert, range = 100 } = {}) {
  if (lambert || shininess == null) return { roughness: lambert ? 0.9 : 0.8, metalness: 0 };
  const n = Math.max(0, Number(shininess) || 0);
  if (writer === "blender-fbx") return { roughness: clamp01(1 - Math.sqrt(Math.min(n, 100)) / 10), metalness: clamp01(Number(reflectivity) || 0) };
  if (writer === "blender-obj") return { roughness: clamp01(1 - Math.sqrt(Math.min(n, 1000) / 1000)), metalness: 0 };
  const t = clamp01(n / range), base = 1 - Math.sqrt(t), step = (v, a, b) => { const x = clamp01((v - a) / (b - a)); return x * x * (3 - 2 * x); };
  const level = specular ? Math.max(specular[0], specular[1], specular[2]) : 0;   // how bright the highlight was meant to be (linear)
  const rough = 1 - (1 - base) * clamp01(level / 0.05);                           // no highlight colour: matt
  const polish = step(level, 0.3, 0.6) * step(t, 0.4, 0.6);                       // 1 only for a strong highlight on a high exponent
  return { roughness: clamp01(Math.max(0.5 - 0.38 * polish, rough)), metalness: 0 };
}

// ── Texture sets by file name ────────────────────────────────────────────────
const ROLE_WORDS = {
  color: ["basecolor", "basecolour", "basecol", "albedo", "alb", "diffuse", "diffusecolor", "diff", "dif", "color", "colour", "col", "bc", "d", "albedotransparency"],
  normal: ["normal", "normals", "normalmap", "nrm", "nor", "norm", "nml", "n"],
  roughness: ["roughness", "rough", "rgh", "r"],
  gloss: ["glossiness", "gloss", "gls", "smoothness", "smooth"],
  metal: ["metallic", "metalness", "metal", "met", "mtl", "m"],
  ao: ["ao", "ambientocclusion", "occlusion", "occ"],
  orm: ["orm", "arm", "occlusionroughnessmetallic", "occlusionroughnessmetalness", "aorm"],
  mr: ["metallicroughness", "roughnessmetallic"],
  emissive: ["emissive", "emission", "emit", "emis", "glow", "selfillum", "selfillumination", "e"],
  opacity: ["opacity", "alpha", "mask", "cutout"],
  height: ["height", "displacement", "disp", "bump", "h"],
  specular: ["specular", "spec", "reflection", "refl", "s"],
};
const ROLE_OF = new Map(Object.entries(ROLE_WORDS).flatMap(([role, words]) => words.map((w) => [w, role])));
const NOISE = /^(\d{1,2}k|\d{3,5}|\d+px|jpe?g|png|tga|tiff?|exr|bmp|map|tex|texture|8bit|16bit)$/;
const GL_DX = { gl: "gl", ogl: "gl", opengl: "gl", dx: "dx", directx: "dx" };
const tokens = (stem) => String(stem).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
/** A name reduced to what identifies it: lower case, no separators, no size or file type words. */
export const nameKey = (name) => tokens(name).filter((t) => !NOISE.test(t)).join("");

/**
 * What a picture's file name says it is: { role, key, dx } or null when the name ends in no known word.
 *   role: color | normal | roughness | gloss | metal | ao | orm | mr | emissive | opacity | height | specular
 *   key: the name before the role word (wall_01 for wall_01_Normal_2k.png), reduced by nameKey
 *   dx: a DirectX normal map, whose green must be turned over
 */
export function textureRole(fileName) {
  let t = tokens(cleanPath(fileName).split("/").pop().replace(/\.[a-z0-9]+$/i, "")), dx = false, gl = false;
  // Size, type and GL / DX words may follow the role word: brick_nor_gl_2k, Wall_Normal_DirectX.
  while (t.length > 1 && (NOISE.test(t[t.length - 1]) || GL_DX[t[t.length - 1]])) { const w = GL_DX[t.pop()]; if (w === "dx") dx = true; if (w === "gl") gl = true; }
  for (let take = Math.min(3, t.length); take >= 1; take--) {
    let word = t.slice(t.length - take).join(""), d = dx;
    const glued = word.match(/^(normal|nor|nrm)(gl|dx|opengl|directx|ogl)$/); if (glued) { word = "normal"; if (GL_DX[glued[2]] === "dx") d = true; }
    const role = ROLE_OF.get(word); if (!role) continue;
    if ((gl || d) && role !== "normal") continue;
    return { role, key: t.slice(0, t.length - take).filter((x) => !NOISE.test(x)).join(""), dx: role === "normal" && d };
  }
  return null;
}
/** Supplied pictures grouped into sets: Map(key → { color, normal, normalDx, roughness, gloss, metal, ao, orm, mr, emissive, opacity, height } of file names). */
export function groupTextureSets(names) {
  const sets = new Map();
  for (const name of names) {
    if (!isPicture(name)) continue;
    const r = textureRole(name); if (!r || r.role === "specular") continue;
    const set = sets.get(r.key) || sets.set(r.key, {}).get(r.key);
    if (r.role === "normal") { if (!set.normal || (set.normalDx && !r.dx)) { set.normal = name; set.normalDx = r.dx; } }   // an OpenGL normal map wins over a DirectX one
    else if (!set[r.role]) set[r.role] = name;
  }
  return sets;
}
/**
 * The set that belongs to a material: its name, or the name of its colour picture, is the set's key.
 * With one material and one set in the whole model the names need not agree.
 */
export function textureSetFor(sets, { materialName, colourFile, onlyMaterial = false } = {}) {
  const keys = [];
  if (colourFile) { const r = textureRole(colourFile); keys.push(r && r.role === "color" ? r.key : nameKey(stemOf(colourFile))); }
  if (materialName) keys.push(nameKey(materialName));
  for (const k of keys) if (k && sets.has(k)) return { key: k, set: sets.get(k) };
  if (onlyMaterial && sets.size === 1) { const [key, set] = [...sets][0]; return { key, set }; }
  return null;
}

// ── Pixels (RGBA, 8 bits, rows from the top) ─────────────────────────────────
/**
 * A height (bump) picture as a normal map in the glTF / OpenGL convention: red to the right, green
 * up the picture. strength 1 suits an ordinary bump map; edges wrap, as tiled pictures do.
 */
export function heightToNormal(src, w, h, strength = 1) {
  const out = new Uint8ClampedArray(w * h * 4), H = new Float32Array(w * h), S = 4 * strength;
  for (let i = 0, p = 0; i < w * h; i++, p += 4) H[i] = (src[p] * 0.299 + src[p + 1] * 0.587 + src[p + 2] * 0.114) / 255;
  for (let y = 0; y < h; y++) {
    const yu = ((y - 1 + h) % h) * w, yd = ((y + 1) % h) * w, y0 = y * w;
    for (let x = 0; x < w; x++) {
      const xl = (x - 1 + w) % w, xr = (x + 1) % w;
      const dx = (H[y0 + xr] - H[y0 + xl]) * 0.5 * S, dyDown = (H[yd + x] - H[yu + x]) * 0.5 * S;
      const nx = -dx, ny = dyDown, k = 1 / Math.sqrt(nx * nx + ny * ny + 1), o = (y0 + x) * 4;
      out[o] = (nx * k * 0.5 + 0.5) * 255 + 0.5; out[o + 1] = (ny * k * 0.5 + 0.5) * 255 + 0.5; out[o + 2] = (k * 0.5 + 0.5) * 255 + 0.5; out[o + 3] = 255;
    }
  }
  return out;
}
/**
 * Whether a picture found in a bump (height) slot is really a normal map, as many exporters write it:
 * a normal map is bluish (blue high, red and green around the middle), a height map is grey.
 */
export function looksLikeNormalMap(data) {
  let r = 0, g = 0, b = 0, tint = 0, n = 0;
  for (let p = 0; p < data.length; p += 4 * Math.max(1, Math.floor(data.length / 4 / 4096))) { r += data[p]; g += data[p + 1]; b += data[p + 2]; tint += Math.abs(data[p + 2] - data[p]) + Math.abs(data[p + 2] - data[p + 1]); n++; }
  r /= n; g /= n; b /= n; tint /= n;
  return b > 170 && r > 80 && r < 175 && g > 80 && g < 175 && tint > 60;
}
/** DirectX normal map → OpenGL: green turned over, in place. */
export function flipGreen(data) { for (let i = 1; i < data.length; i += 4) data[i] = 255 - data[i]; return data; }
/**
 * One picture for glTF's packed slot: red = ambient occlusion, green = roughness, blue = metal.
 * Each source is an RGBA array of the same size or null. gloss is the inverse of roughness;
 * spec is a specular map (bright = shiny) turned into roughness around baseRoughness.
 */
export function packOrm(w, h, { ao = null, rough = null, gloss = null, metal = null, spec = null, baseRoughness = 0.5 } = {}) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let p = 0; p < out.length; p += 4) {
    out[p] = ao ? ao[p] : 255;
    out[p + 1] = rough ? rough[p + 1] : gloss ? 255 - gloss[p + 1] : spec ? 255 * (1 - (1 - baseRoughness) * ((spec[p] * 0.299 + spec[p + 1] * 0.587 + spec[p + 2] * 0.114) / 255)) : 255;
    out[p + 2] = metal ? metal[p + 2] : 255;
    out[p + 3] = 255;
  }
  return out;
}
/** How see-through a picture is: { any, cutout, share } from its alpha. */
export function alphaStats(data) {
  let clear = 0, soft = 0, min = 255; const n = data.length / 4;
  for (let i = 3; i < data.length; i += 4) { const a = data[i]; if (a < min) min = a; if (a < 128) clear++; if (a > 15 && a < 240) soft++; }
  return { any: min < 250, min, share: clear / n, soft: soft / n, cutout: min < 128 && clear / n > 0.005 && clear / n < 0.97 && soft / n < 0.1 };
}
/**
 * Colour and a separate opacity picture as one RGBA picture, which is how glTF carries opacity.
 * The opacity is the mask's alpha when it has one, otherwise its brightness. colour may be null (white).
 */
export function mergeAlpha(colour, mask, w, h) {
  const out = new Uint8ClampedArray(w * h * 4); let ownAlpha = false;
  for (let i = 3; i < mask.length; i += 4) if (mask[i] < 250) { ownAlpha = true; break; }
  for (let p = 0; p < out.length; p += 4) {
    out[p] = colour ? colour[p] : 255; out[p + 1] = colour ? colour[p + 1] : 255; out[p + 2] = colour ? colour[p + 2] : 255;
    out[p + 3] = ownAlpha ? mask[p + 3] : mask[p] * 0.299 + mask[p + 1] * 0.587 + mask[p + 2] * 0.114;
  }
  return out;
}
/** Bright (HDR / EXR) pixels brought into 8 bits: values above white are rolled off, then sRGB. */
export function toneMapFloat(src, w, h, channels = 4) {
  const out = new Uint8ClampedArray(w * h * 4); let peak = 0;
  for (let i = 0; i < w * h; i++) for (let c = 0; c < Math.min(3, channels); c++) { const v = src[i * channels + c]; if (v > peak && Number.isFinite(v)) peak = v; }
  const roll = peak > 1.0001, enc = (v) => { v = Number.isFinite(v) ? Math.max(0, v) : 0; if (roll) v = v / (1 + v) * (1 + 1 / peak); return (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255 + 0.5; };
  for (let i = 0, p = 0; i < w * h; i++, p += 4) {
    const q = i * channels, r = src[q], g = channels > 1 ? src[q + 1] : r, b = channels > 2 ? src[q + 2] : r;
    out[p] = enc(r); out[p + 1] = enc(g); out[p + 2] = enc(b); out[p + 3] = channels > 3 ? Math.max(0, Math.min(1, src[q + 3])) * 255 + 0.5 : 255;
  }
  return out;
}

// ── DDS ──────────────────────────────────────────────────────────────────────
const c565 = (c) => [((c >> 11) & 31) * 255 / 31, ((c >> 5) & 63) * 255 / 63, (c & 31) * 255 / 31];
function alphaBlock(b, p) {            // BC3 alpha / BC4 block: two end values and sixteen 3 bit picks
  const a0 = b[p], a1 = b[p + 1], pal = [a0, a1], out = new Uint8Array(16);
  if (a0 > a1) for (let i = 1; i < 7; i++) pal.push(((7 - i) * a0 + i * a1) / 7); else { for (let i = 1; i < 5; i++) pal.push(((5 - i) * a0 + i * a1) / 5); pal.push(0, 255); }
  let bits = 0n; for (let i = 5; i >= 0; i--) bits = (bits << 8n) | BigInt(b[p + 2 + i]);
  for (let i = 0; i < 16; i++) out[i] = pal[Number((bits >> BigInt(3 * i)) & 7n)];
  return out;
}
/**
 * A .dds picture as RGBA pixels: { width, height, data }. Reads DXT1 / DXT3 / DXT5 (BC1 to BC3),
 * ATI1 / ATI2 (BC4, BC5: BC5 is a two channel normal map whose blue is worked out) and plain
 * 24 / 32 bit colour. Throws in words for the newer BC6 / BC7 packing.
 */
export function decodeDds(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 128 || v.getUint32(0, true) !== 0x20534444) throw new Error("This .dds picture is damaged.");
  const height = v.getUint32(12, true), width = v.getUint32(16, true), pfFlags = v.getUint32(80, true), fourCC = String.fromCharCode(b[84], b[85], b[86], b[87]), bitCount = v.getUint32(88, true);
  const masks = [v.getUint32(92, true), v.getUint32(96, true), v.getUint32(100, true), v.getUint32(104, true)];
  let off = 128, kind = null;
  if (pfFlags & 4) {
    if (fourCC === "DX10") { const f = v.getUint32(128, true); off = 148; kind = { 70: "DXT1", 71: "DXT1", 72: "DXT1", 73: "DXT3", 74: "DXT3", 75: "DXT3", 76: "DXT5", 77: "DXT5", 78: "DXT5", 79: "BC4", 80: "BC4", 82: "BC5", 83: "BC5", 27: "RGBA", 28: "RGBA", 29: "RGBA", 87: "BGRA", 91: "BGRA", 88: "BGRX", 93: "BGRX" }[f]; if (!kind) throw new Error(`This .dds picture uses a packing (DXGI ${f}) AquaFlow cannot read. Save it as PNG or TGA.`); }
    else kind = { DXT1: "DXT1", DXT2: "DXT3", DXT3: "DXT3", DXT4: "DXT5", DXT5: "DXT5", ATI1: "BC4", BC4U: "BC4", ATI2: "BC5", BC5U: "BC5" }[fourCC];
    if (!kind) throw new Error(`This .dds picture uses a packing (${fourCC.trim() || "unknown"}) AquaFlow cannot read. Save it as PNG or TGA.`);
  }
  const data = new Uint8ClampedArray(width * height * 4);
  if (!kind || kind === "RGBA" || kind === "BGRA" || kind === "BGRX") {        // plain pixels
    const bytesPer = kind ? 4 : bitCount / 8; if (![1, 2, 3, 4].includes(bytesPer)) throw new Error("This .dds picture uses a colour depth AquaFlow cannot read. Save it as PNG or TGA.");
    const m = kind === "RGBA" ? [0xff, 0xff00, 0xff0000, 0xff000000] : kind === "BGRA" ? [0xff0000, 0xff00, 0xff, 0xff000000] : kind === "BGRX" ? [0xff0000, 0xff00, 0xff, 0] : masks;
    const lum = !kind && !(pfFlags & 0x40) && (pfFlags & 0x20000), part = (px, mask) => { if (!mask) return null; let s = 0; while (!((mask >>> s) & 1)) s++; const max = (mask >>> s); return ((px & mask) >>> s) * 255 / max; };
    for (let i = 0, p = off; i < width * height; i++, p += bytesPer) {
      let px = 0; for (let k = 0; k < bytesPer; k++) px |= b[p + k] << (8 * k); px >>>= 0;
      const r = part(px, m[0]) ?? 0, a = part(px, m[3]);
      data[i * 4] = r; data[i * 4 + 1] = lum ? r : part(px, m[1]) ?? 0; data[i * 4 + 2] = lum ? r : part(px, m[2]) ?? 0; data[i * 4 + 3] = a ?? 255;
    }
    return { width, height, data };
  }
  const blockBytes = kind === "DXT1" || kind === "BC4" ? 8 : 16, bw = Math.ceil(width / 4), bh = Math.ceil(height / 4);
  if (off + bw * bh * blockBytes > b.length) throw new Error("This .dds picture is cut short.");
  for (let by = 0, p = off; by < bh; by++) for (let bx = 0; bx < bw; bx++, p += blockBytes) {
    const px = new Uint8Array(64);
    if (kind === "BC4" || kind === "BC5") {
      const r = alphaBlock(b, p), g = kind === "BC5" ? alphaBlock(b, p + 8) : null;
      for (let i = 0; i < 16; i++) {
        if (!g) { px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = r[i]; }
        else { const x = r[i] / 127.5 - 1, y = g[i] / 127.5 - 1; px[i * 4] = r[i]; px[i * 4 + 1] = g[i]; px[i * 4 + 2] = (Math.sqrt(Math.max(0, 1 - x * x - y * y)) * 0.5 + 0.5) * 255; }
        px[i * 4 + 3] = 255;
      }
    } else {
      const cp = kind === "DXT1" ? p : p + 8, c0 = b[cp] | (b[cp + 1] << 8), c1 = b[cp + 2] | (b[cp + 3] << 8), A = c565(c0), B = c565(c1);
      const four = kind !== "DXT1" || c0 > c1, pal = [[...A, 255], [...B, 255], four ? [...A.map((x, i) => (2 * x + B[i]) / 3), 255] : [...A.map((x, i) => (x + B[i]) / 2), 255], four ? [...A.map((x, i) => (x + 2 * B[i]) / 3), 255] : [0, 0, 0, 0]];
      const alpha = kind === "DXT5" ? alphaBlock(b, p) : null;
      for (let i = 0; i < 16; i++) {
        const c = pal[(b[cp + 4 + (i >> 2)] >> ((i & 3) * 2)) & 3];
        px[i * 4] = c[0]; px[i * 4 + 1] = c[1]; px[i * 4 + 2] = c[2];
        px[i * 4 + 3] = kind === "DXT1" ? c[3] : kind === "DXT3" ? ((b[p + (i >> 1)] >> ((i & 1) * 4)) & 15) * 17 : alpha[i];
      }
    }
    for (let y = 0; y < 4 && by * 4 + y < height; y++) for (let x = 0; x < 4 && bx * 4 + x < width; x++) { const o = ((by * 4 + y) * width + bx * 4 + x) * 4, s = (y * 4 + x) * 4; data[o] = px[s]; data[o + 1] = px[s + 1]; data[o + 2] = px[s + 2]; data[o + 3] = px[s + 3]; }
  }
  return { width, height, data };
}

// ── GLB ──────────────────────────────────────────────────────────────────────
/** A .glb as its JSON and its binary part. */
export function parseGlb(buffer) {
  const b = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 20 || v.getUint32(0, true) !== 0x46546c67) throw new Error("This is not a .glb file.");
  const jl = v.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + jl)));
  let bin = new Uint8Array(0);
  if (20 + jl + 8 <= b.length && v.getUint32(20 + jl + 4, true) === 0x004e4942) bin = b.subarray(28 + jl, 28 + jl + v.getUint32(20 + jl, true));
  return { json, bin };
}
/** JSON and a binary part as one .glb (ArrayBuffer). */
export function buildGlb(json, bin) {
  let text = new TextEncoder().encode(JSON.stringify(json)); const jp = (4 - (text.length % 4)) % 4, bp = (4 - (bin.length % 4)) % 4;
  const total = 12 + 8 + text.length + jp + (bin.length ? 8 + bin.length + bp : 0), out = new Uint8Array(total), v = new DataView(out.buffer);
  v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, total, true);
  v.setUint32(12, text.length + jp, true); v.setUint32(16, 0x4e4f534a, true); out.set(text, 20); out.fill(0x20, 20 + text.length, 20 + text.length + jp);
  if (bin.length) { const o = 20 + text.length + jp; v.setUint32(o, bin.length + bp, true); v.setUint32(o + 4, 0x004e4942, true); out.set(bin, o + 8); }
  return out.buffer;
}
/**
 * A .glb with some of its pictures replaced: images = Map(image index → { bytes, mimeType }).
 * The binary part is laid out again, so other data keeps its place in the list and its 4 byte steps.
 */
export function replaceGlbImages(glb, images) {
  const { json, bin } = parseGlb(glb), views = json.bufferViews || [], swap = new Map();
  for (const [i, img] of images) { const def = json.images?.[i]; if (!def || def.bufferView == null) continue; swap.set(def.bufferView, img.bytes); def.mimeType = img.mimeType; }
  // The writer names the UV set of the roughness and metal picture "channel"; glTF calls it "texCoord".
  let fixed = false;
  for (const m of json.materials || []) { const t = m.pbrMetallicRoughness?.metallicRoughnessTexture; if (t && "channel" in t) { if (t.channel) t.texCoord = t.channel; delete t.channel; fixed = true; } }
  if (!swap.size) return !fixed && glb instanceof ArrayBuffer ? glb : buildGlb(json, bin);
  const parts = [], sizes = []; let total = 0;
  views.forEach((view, i) => {
    if ((view.buffer || 0) !== 0) throw new Error("The model file keeps its data in more than one part.");
    const bytes = swap.get(i) || bin.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
    view.byteOffset = total; view.byteLength = bytes.length; parts.push(bytes); sizes.push(total); total += bytes.length + ((4 - (bytes.length % 4)) % 4);
  });
  const out = new Uint8Array(total); parts.forEach((p, i) => out.set(p, sizes[i]));
  json.buffers = [{ byteLength: total }];
  return buildGlb(json, out);
}
/**
 * Old glTF files (many Sketchfab downloads) describe materials as diffuse + specular + glossiness
 * (KHR_materials_pbrSpecularGlossiness), which today's reader ignores: such a model arrives white.
 * This rewrites those materials as metal / roughness in the JSON: the diffuse picture and colour are
 * kept, glossiness becomes roughness (0.5 when the file gives none), and only a black diffuse colour under a
 * bright specular colour, without a picture, becomes metal.
 * The specular + glossiness picture is noted in extras.aquaflowGloss for the roughness to be baked from.
 * Returns the number of materials changed.
 */
export function specGlossToMetalRough(json) {
  const NAME = "KHR_materials_pbrSpecularGlossiness"; let n = 0;
  for (const m of json.materials || []) {
    const sg = m.extensions?.[NAME]; if (!sg) continue; n++;
    const diffuse = sg.diffuseFactor || [1, 1, 1, 1], spec = sg.specularFactor || [1, 1, 1], gloss = sg.glossinessFactor ?? 1, pbr = m.pbrMetallicRoughness = {};
    const sMax = Math.max(...spec), dMax = Math.max(diffuse[0], diffuse[1], diffuse[2]);
    let metal = 0, base = diffuse.slice(0, 3);
    if (!sg.specularGlossinessTexture && sg.specularFactor && sMax > 0.5 && dMax < 0.25) { metal = 1; base = spec.slice(0, 3); }   // black diffuse under a bright coloured mirror: that is how this form writes metal
    pbr.baseColorFactor = [...base, diffuse[3] ?? 1]; pbr.metallicFactor = metal; pbr.roughnessFactor = sg.specularGlossinessTexture ? 1 : sg.glossinessFactor == null ? 0.5 : clamp01(1 - gloss);
    if (sg.diffuseTexture) pbr.baseColorTexture = sg.diffuseTexture;
    if (sg.specularGlossinessTexture) m.extras = { ...(m.extras || {}), aquaflowGloss: { texture: sg.specularGlossinessTexture.index, factor: gloss } };
    delete m.extensions[NAME]; if (!Object.keys(m.extensions).length) delete m.extensions;
  }
  if (n) for (const k of ["extensionsUsed", "extensionsRequired"]) if (json[k]) { json[k] = json[k].filter((e) => e !== NAME); if (!json[k].length) delete json[k]; }
  return n;
}
