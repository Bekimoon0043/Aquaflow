import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  SHAPE_MATERIAL, SHAPE_NIGHT_FILL, applyMaterialOverride, applyShapeMaterial, materialKey, normalizeMaterial,
  setMaterialField, shapeMaterial,
} from "../objectMaterial";
import { applyNightFill } from "../modelLibrary";

/** The test AquaFlow Render uses to tell the loader's night fill from a real glow (render/src/engine/engine.js _siteMaterial). */
const readsAsNightFill = (m) => Boolean((m.emissiveMap && m.emissiveMap === m.map) || (!m.map && !m.emissiveMap && (m.emissiveIntensity ?? 1) < 1 && m.emissive?.equals(m.color)));

describe("the look of one object", () => {
  it("keeps only valid fields", () => {
    expect(normalizeMaterial({ color: "#FF8800", roughness: 2, metalness: -1, glow: "red", glowStrength: 99, opacity: 0, junk: 1 }))
      .toEqual({ color: "#ff8800", roughness: 1, metalness: 0, glowStrength: 20, opacity: 0.05 });
    expect(normalizeMaterial({})).toBeNull();
    expect(normalizeMaterial(null)).toBeNull();
    expect(normalizeMaterial({ roughness: "" })).toBeNull();
    expect(shapeMaterial({ color: "#112233" })).toEqual({ ...SHAPE_MATERIAL, color: "#112233" });
    expect(materialKey({ roughness: 0.2, color: "#112233" })).toBe(materialKey({ color: "#112233", roughness: 0.2 }));
    expect(materialKey(undefined)).toBe("");
  });

  it("a shape takes the whole material: colour, roughness, metal, glow, opacity", () => {
    const mat = new THREE.MeshStandardMaterial();
    applyShapeMaterial(mat, { color: "#ff0000", roughness: 0.2, metalness: 0.9 });
    expect(mat.color.getHexString()).toBe("ff0000");
    expect(mat.roughness).toBe(0.2);
    expect(mat.metalness).toBe(0.9);
    expect(mat.transparent).toBe(false);
    // No glow: the faint night fill of placed models, which AquaFlow Render reads as "no glow".
    expect(mat.emissiveIntensity).toBe(SHAPE_NIGHT_FILL);
    expect(readsAsNightFill(mat)).toBe(true);

    applyShapeMaterial(mat, { color: "#ff0000", glow: "#ff0000", glowStrength: 0.5 });
    expect(mat.emissive.r).toBeCloseTo(0.5, 5);
    expect(mat.emissiveIntensity).toBe(1);
    expect(readsAsNightFill(mat)).toBe(false);     // a glow in the base colour is still a glow

    applyShapeMaterial(mat, { opacity: 0.4 });
    expect(mat.transparent).toBe(true);
    expect(mat.opacity).toBe(0.4);
    expect(mat.depthWrite).toBe(true);             // a solid body: a later see-through ground must not paint over it
    expect(readsAsNightFill(mat)).toBe(true);      // a see-through shape keeps the night fill, or it is black after dark
    applyShapeMaterial(mat, null);
    expect(mat.color.getHexString()).toBe(new THREE.Color(SHAPE_MATERIAL.color).getHexString());
    expect(mat.transparent).toBe(false);
    expect(mat.depthWrite).toBe(true);
  });

  it("a model file changes only the fields that are set, and its night fill follows the new colour", () => {
    const mat = new THREE.MeshStandardMaterial({ color: 0x336699, roughness: 0.6, metalness: 0.1 });
    applyNightFill(THREE, mat, 0.3);
    applyMaterialOverride(mat, { color: "#aa2200" });
    expect(mat.color.getHexString()).toBe("aa2200");
    expect(mat.roughness).toBe(0.6);
    expect(mat.metalness).toBe(0.1);
    expect(readsAsNightFill(mat)).toBe(true);
    applyMaterialOverride(mat, { roughness: 0.1, metalness: 1, glow: "#00ff00", glowStrength: 2 });
    expect(mat.roughness).toBe(0.1);
    expect(mat.metalness).toBe(1);
    expect(mat.emissive.g).toBeCloseTo(2, 5);
    expect(readsAsNightFill(mat)).toBe(false);

    // A model's own glow stays when only the colour is changed.
    const lava = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xff5500, emissiveIntensity: 4 });
    applyMaterialOverride(lava, { color: "#222222" });
    expect(lava.emissive.getHex()).toBe(0xff5500);
    expect(lava.emissiveIntensity).toBe(4);

    const glass = new THREE.MeshStandardMaterial({ color: 0xffffff });
    applyMaterialOverride(glass, { opacity: 0.3 });
    expect(glass.transparent).toBe(true);
    expect(glass.opacity).toBe(0.3);

    // A model made see-through keeps its night fill.
    const ghost = new THREE.MeshStandardMaterial({ color: 0x336699, emissive: 0x336699, emissiveIntensity: 0.3 });
    applyMaterialOverride(ghost, { opacity: 0.5 });
    expect(readsAsNightFill(ghost)).toBe(true);
    expect(ghost.depthWrite).toBe(true);
  });

  it("the Inspector's fields: neutral values leave no trace on a model file", () => {
    expect(setMaterialField(null, "color", "#123456")).toEqual({ color: "#123456" });
    expect(setMaterialField({ glow: "#ff0000", glowStrength: 2 }, "glowStrength", 0)).toBeNull();
    expect(setMaterialField({ color: "#123456", opacity: 0.5 }, "opacity", 1)).toEqual({ color: "#123456" });
    // A shape owns its whole material, so its fields stay as typed.
    expect(setMaterialField({ glow: "#ff0000", glowStrength: 2 }, "glowStrength", 0, { shape: true })).toEqual({ glow: "#ff0000", glowStrength: 0 });
    expect(setMaterialField(null, "opacity", 1, { shape: true })).toEqual({ opacity: 1 });
  });
});
