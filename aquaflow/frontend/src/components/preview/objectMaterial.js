/**
 * objectMaterial.js - the look of one placed object, set in the Inspector.
 *
 * Kept on the scene-graph node as
 *   props.material = { color, roughness, metalness, glow, glowStrength, opacity }
 * with every field optional. For a shape (shapes.js) it is the whole material: a missing field takes
 * SHAPE_MATERIAL. For a model file it changes only the fields that are there, on all the model's
 * materials; taking props.material away brings the model's own materials back.
 *
 *   color         "#rrggbb"  base colour (it tints a model's pictures)
 *   roughness     0..1       0 = polished, 1 = matt
 *   metalness     0..1       0 = stone, paint, plastic; 1 = bare metal
 *   glow          "#rrggbb"  colour the surface gives off by itself
 *   glowStrength  0..20      0 = no glow
 *   opacity       0.05..1    1 = solid
 *   finish        the grain of the surface (materialLibrary.js FINISHES): "concrete", "fiberglass", "brushed", …
 *   scale         0.02..50   metres one picture of the finish covers (default: the finish's own)
 */
import { FINISHES, applyFinish } from "./materialLibrary.js";

export const SHAPE_MATERIAL = Object.freeze({ color: "#b9b4a8", roughness: 0.85, metalness: 0, glow: "#ffffff", glowStrength: 0, opacity: 1 });

/** Night fill of a shape: the same faint self-light the model loader gives (modelLibrary applyNightFill). */
export const SHAPE_NIGHT_FILL = 0.3;
export const MAX_GLOW = 20;
export const MIN_OPACITY = 0.05;

const HEX = /^#[0-9a-f]{6}$/i;
const unit = (v, lo = 0, hi = 1) => { const n = Number(v); return v === null || v === undefined || v === "" || !Number.isFinite(n) ? null : Math.max(lo, Math.min(hi, n)); };

/** The valid fields of a stored material, or null when none is left. */
export function normalizeMaterial(material) {
  if (!material || typeof material !== "object") return null;
  const out = {};
  if (typeof material.color === "string" && HEX.test(material.color)) out.color = material.color.toLowerCase();
  const rough = unit(material.roughness); if (rough !== null) out.roughness = rough;
  const metal = unit(material.metalness); if (metal !== null) out.metalness = metal;
  if (typeof material.glow === "string" && HEX.test(material.glow)) out.glow = material.glow.toLowerCase();
  const glow = unit(material.glowStrength, 0, MAX_GLOW); if (glow !== null) out.glowStrength = glow;
  const opacity = unit(material.opacity, MIN_OPACITY, 1); if (opacity !== null) out.opacity = opacity;
  if (typeof material.finish === "string" && FINISHES[material.finish]) out.finish = material.finish;
  const scale = unit(material.scale, 0.02, 50); if (scale !== null && out.finish) out.scale = scale;
  return Object.keys(out).length ? out : null;
}

/** The whole material of a shape: its stored fields over the defaults. */
export function shapeMaterial(material) {
  return { ...SHAPE_MATERIAL, ...(normalizeMaterial(material) || {}) };
}

/** Text that changes exactly when the look changes. */
export function materialKey(material) {
  const m = normalizeMaterial(material);
  return m ? JSON.stringify(Object.keys(m).sort().map((k) => [k, m[k]])) : "";
}

/**
 * props.material after one field was set in the Inspector. Values that mean "nothing special"
 * (for a model file: no glow, solid) drop their field, and an empty material is null (no key at all).
 */
export function setMaterialField(material, key, value, { shape = false } = {}) {
  const next = { ...(normalizeMaterial(material) || {}), [key]: value };
  if (!shape) {
    if (key === "glowStrength" && !(Number(value) > 0)) { delete next.glowStrength; delete next.glow; }
    if (key === "opacity" && !(Number(value) < 1)) delete next.opacity;
  }
  return normalizeMaterial(next);
}

/** A glowing surface: the colour times the strength, at intensity 1 (so nothing takes it for a night fill). */
function setGlow(material, glow, strength) {
  material.emissive.set(glow).multiplyScalar(strength);
  material.emissiveMap = null;
  material.emissiveIntensity = 1;
}

/**
 * See-through, but still written to the depth buffer: a solid body that wrote no depth would be painted
 * over by any see-through surface drawn after it (a ground or water plane), and vanish.
 */
function setOpacity(material, opacity) {
  material.opacity = opacity;
  material.transparent = opacity < 1;
  material.depthWrite = true;
}

/** How often a finish repeats over a surface of `size` metres ({x, y, z} or a number): [u, v]. */
export function finishRepeat(m, size = 1) {
  const s = Number(m?.scale) > 0 ? Number(m.scale) : FINISHES[m?.finish]?.scale || 1;
  const L = typeof size === "number" ? size : Math.max(Number(size?.x) || 1, Number(size?.z) || 1, Number(size?.y) || 1);
  const k = Math.max(0.05, Math.min(400, L / s));
  return [k, k];
}

/**
 * Give a shape's own MeshStandardMaterial the look of `fields` (the whole material). T (three.js) and the shape's
 * size are needed for a finish (materialLibrary.js); without T the finish is left as it was.
 */
export function applyShapeMaterial(material, fields, { T = null, size = 1 } = {}) {
  const m = shapeMaterial(fields);
  if (T) applyFinish(T, material, m.finish, finishRepeat(m, size));
  material.color.set(m.color);
  material.roughness = m.roughness;
  material.metalness = m.metalness;
  setOpacity(material, m.opacity);
  if (m.glowStrength > 0) setGlow(material, m.glow, m.glowStrength);
  else {
    // The night fill of placed models, so a shape reads the same after dark. A see-through shape keeps it:
    // without it a glass ball is black in the night views (the blend thins the fill with the rest).
    material.emissiveMap = null;
    material.emissive.copy(material.color);
    material.emissiveIntensity = SHAPE_NIGHT_FILL;
  }
  material.needsUpdate = true;
  return material;
}

/**
 * Change the fields that are set on a copy of one of a model's materials. `material` must be the
 * object's own copy, never the material shared by every copy of the model.
 */
export function applyMaterialOverride(material, fields, { T = null } = {}) {
  const m = normalizeMaterial(fields);
  if (!m || !material) return material;
  // A model's own pictures are mapped over each of its surfaces: the finish once per surface, more often when made finer.
  if (T && m.finish) { const k = FINISHES[m.finish].scale / (Number(m.scale) || FINISHES[m.finish].scale); applyFinish(T, material, m.finish, [k, k]); }
  // The loader's night fill follows the base colour (modelLibrary applyNightFill).
  const filled = material.emissive && material.emissiveIntensity < 1
    && ((material.emissiveMap && material.emissiveMap === material.map) || (!material.emissiveMap && material.emissive.equals(material.color)));
  if (m.color && material.color) {
    material.color.set(m.color);
    if (filled) material.emissive.copy(material.color);
  }
  if (m.roughness !== undefined && "roughness" in material) material.roughness = m.roughness;
  if (m.metalness !== undefined && "metalness" in material) material.metalness = m.metalness;
  if (m.glowStrength > 0 && material.emissive) setGlow(material, m.glow || "#ffffff", m.glowStrength);
  // The night fill stays on an object made see-through here, so it does not go black after dark.
  if (m.opacity !== undefined && m.opacity < 1) setOpacity(material, m.opacity);
  material.needsUpdate = true;
  return material;
}
