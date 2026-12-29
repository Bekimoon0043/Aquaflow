import { describe, expect, it } from "vitest";
import { buildRenderScene, outletsFor } from "../src/project.js";
import { playFixtures } from "@af/engineering/waterPark/playFeature.js";
import { WATER_VERT } from "../src/engine/waterShader.js";

// Water play equipment (the Studio's engineering/waterPark): its nozzles stand on the body and may aim down.
const site = [
  { id: "mush", name: "Rain Mushroom", transform: { position: { x: 2, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } }, props: { playFeature: { item: "rain_mushroom" } } },
  { id: "deck", name: "Bucket on a deck", transform: { position: { x: -3, y: 0.4, z: 1 }, rotation: { x: 0, y: -90, z: 0 } }, props: { playFeature: { item: "rattle_tumble_bucket" } } },
];
const source = { level: () => 1, levelAt: () => 1, pan: () => 0, tilt: () => 0 };

describe("water play nozzles in Render", () => {
  const scene = buildRenderScene({ fixtures: playFixtures(site), geometry: null, params: {}, poolType: "rectangular", basins: [], blankSite: true, source });

  it("are jets standing at their feature's foot, not lifted to a water level", () => {
    const rain = scene.jets.find((j) => j.id === "mush~curtain"), dump = scene.jets.find((j) => j.id === "deck~bucket-dump");
    expect(rain.play.outlets).toHaveLength(26);
    expect(rain.y).toBe(0);
    expect(dump.y).toBe(0.4);
    expect(rain.H).toBeGreaterThanOrEqual(0.15);
  });

  it("throw each outlet's water from its place on the body, down when it says so", () => {
    const rain = scene.jets.find((j) => j.id === "mush~curtain"), os = outletsFor(rain, 0);
    expect(os).toHaveLength(26);
    for (const o of os) {
      expect(o.play).toBe(true);
      expect(o.dy).toBeCloseTo(1.84, 2);                     // the rim of the cap
      expect(Math.hypot(o.dx, o.dz)).toBeCloseTo(0.77, 2);
      expect(Math.cos(o.th)).toBeLessThan(-0.99);            // straight down
    }
  });

  it("the water shader lets play water fly until it has fallen to the ground", () => {
    expect(WATER_VERT).toContain("O(row,6).z>0.5");
  });
});
