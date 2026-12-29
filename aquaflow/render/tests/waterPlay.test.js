import { describe, expect, it } from "vitest";
import { buildRenderScene, groundSurfaces, outletsFor } from "../src/project.js";
import { playFixtures } from "@af/engineering/waterPark/playFeature.js";
import { WATER_VERT } from "../src/engine/waterShader.js";
import { COL_PACK_FRAG } from "../src/engine/siteShaders.js";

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

  it("pours a bucket as a thick, heavy gush and runs a curtain in ribbons", () => {
    const rain = scene.jets.find((j) => j.id === "mush~curtain"), dump = scene.jets.find((j) => j.id === "deck~bucket-dump");
    expect(outletsFor(dump, 0)[0].rad).toBe(0.06);
    expect(outletsFor(rain, 0)[0].rad).toBe(0.014);
    expect(dump.weight).toBe(3);
  });
});

describe("daylight on the water and wet ground", () => {
  it("lights the water by the sun where nothing shades it", () => {
    expect(WATER_VERT).toContain("uniform vec3 uSunC");
    expect(WATER_VERT).toContain("sunVis(p,uSunL)");
  });

  it("draws a wet surface darker and glossier than a dry one", () => {
    const pts = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }];
    const [dry, wet] = groundSurfaces([{ id: "a", type: "paving", color: "#3fb6a8", points: pts }, { id: "b", type: "paving", color: "#3fb6a8", wet: 0.85, points: pts }], { cx: 0, cy: 0 });
    expect(wet.material.roughness).toBeLessThan(dry.material.roughness);
    expect(wet.material.color.g).toBeLessThan(dry.material.color.g);
  });
});

describe("water collision", () => {
  it("tests each flight against the collision map of the models and lands it where it first enters one", () => {
    expect(WATER_VERT).toContain("bool solidAt(vec3 p, vec3 pr)");
    expect(WATER_VERT).toContain("COLLIDE(flyReal(A,org,dd,vv,vt))");
    expect(WATER_VERT).toContain("COLLIDE(FLY(A,dd,vv))");
    // only for jets with a model in reach (row texel 6 w), and water struck from below drips down
    expect(WATER_VERT).toContain("O(row,6).w>0.5");
    expect(WATER_VERT).toContain("hitUp?up*s-0.5*G*s*s");
  });
  it("arms the water from its nozzle, lets it out of the body it starts in, and stops its spray too", () => {
    expect(WATER_VERT).toContain("bool armed=!insideAt(org)");
    expect(WATER_VERT).toContain("!(same&&py<=hi+0.01&&py>=lo-0.01)");   // leaving a body (same texel) is no hit
    expect(WATER_VERT).toContain("float age=det, vv=v0, tFree=tLand; COLLIDE(FLY(A,dd,vv))");
    expect(WATER_VERT).toContain("vv=v0; vec3 dd=d; COLLIDE(FLY(A,dd,vv))");   // Clean water streams end where they hit
  });
  it("packs the peeled surfaces into solid intervals: close ones are one slab, odd slabs pair up", () => {
    expect(COL_PACK_FRAG).toContain("lo-s[i]<=0.06");
    expect(COL_PACK_FRAG).toContain("if(open>-1e4){ if(odd){ put(open,lo); open=-6e4; } }");
    expect(COL_PACK_FRAG).toContain("uPart<0.5?vec4(I[0],I[1],I[2],I[3]):vec4(I[4],I[5],0.0,1.0)");
  });
});

