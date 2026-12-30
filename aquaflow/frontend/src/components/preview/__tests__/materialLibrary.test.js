import { describe, it, expect } from "vitest";
import * as T from "three";
import { FINISHES, MATERIAL_PRESETS, PRESET_GROUPS, presetOf, finishPixels, applyFinish } from "../materialLibrary.js";
import { normalizeMaterial } from "../objectMaterial.js";

describe("material library", () => {
  it("has presets for water, concrete, fiberglass, metal, fabric and plastic, each with a known finish", () => {
    for (const g of ["Water", "Concrete", "Fiberglass", "Metal", "Fabric", "Plastic"]) expect(PRESET_GROUPS).toContain(g);
    for (const p of MATERIAL_PRESETS) expect(FINISHES[p.material.finish]).toBeTruthy();
    expect(presetOf(MATERIAL_PRESETS[0].material)?.id).toBe(MATERIAL_PRESETS[0].id);
  });
  it("makes a varied surface for each finish", () => {
    for (const f of Object.keys(FINISHES).filter((k) => k !== "none")) {
      const px = finishPixels(f, 32), v = new Set();
      for (let i = 0; i < px.normal.length; i += 4) v.add(px.normal[i]);
      expect(v.size, f).toBeGreaterThan(2);
    }
    expect(finishPixels("none")).toBeNull();
  });
  it("puts the maps on a material and keeps the finish through normalisation", () => {
    const m = new T.MeshStandardMaterial();
    applyFinish(T, m, "brushed", [2, 2]);
    expect(m.map && m.normalMap && m.roughnessMap).toBeTruthy();
    expect(normalizeMaterial({ color: "#ffffff", finish: "fabric", scale: 0.5 })).toMatchObject({ finish: "fabric", scale: 0.5 });
  });
});
