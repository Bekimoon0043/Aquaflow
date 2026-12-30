import { describe, it, expect } from "vitest";
import * as T from "three";
import { partSurface, playFeatureObject } from "../playFeatures.js";
import { PLAY_ITEMS } from "../../../engineering/waterPark/catalog.js";

describe("play equipment surfaces", () => {
  it("reads the surface from what the item is made of", () => {
    expect(partSurface({ material: "FRP" }, { c: "#f5c518" })).toBe("frp");
    expect(partSurface({ material: "FRP + galvanised steel" }, { c: "#9aa3ab" })).toBe("galvanised");
    expect(partSurface({ material: "Aluminium + textilene" }, { c: "#3d6fb6", t: "sheet" })).toBe("fabric");
    expect(partSurface({ material: "Carbon steel (hot-dip galvanised)" }, { c: "#e23b3b" })).toBe("painted");
    expect(partSurface({ material: "Cast stone (GRC)" }, { c: "#d8d0c0" })).toBe("concrete");
    expect(partSurface({ material: "Stainless steel 316" }, { c: "#c9ccd1" })).toBe("stainless");
  });
  it("gives the bodies textured finishes", () => {
    const item = PLAY_ITEMS.find((i) => /FRP \\+ galvanised/.test(i.material)) || PLAY_ITEMS[0];
    const g = playFeatureObject(T, { item: item.id, colors: item.colors });
    const names = new Set(); let mapped = 0;
    g.traverse((o) => { if (o.isMesh) { names.add(o.material.name); if (o.material.map || o.material.normalMap) mapped++; } });
    expect(mapped).toBeGreaterThan(0);
    expect([...names].some((n) => /FRP|galvanised|steel/.test(n))).toBe(true);
  });
});
