import { describe, expect, it } from "vitest";
import { buildRenderScene, siteLights, lightHeight, RENDER_PER_CD } from "../src/project.js";
import { LIGHT_FRAG, LIGHT_VERT } from "../src/engine/siteShaders.js";
import { peakCandela, beamFactor } from "@af/engineering/lightDesign.js";

const square = [{ x: -5, y: -5 }, { x: 5, y: -5 }, { x: 5, y: 5 }, { x: -5, y: 5 }];
const source = { level: () => 1, pan: () => 0, tilt: () => 0, roll: () => 0, color: () => null, fan: () => 90 };
const build = (fixtures, options) => buildRenderScene({ fixtures, geometry: { type: "polygon", closed: true, points: square }, params: {}, poolType: "polygon", basins: [], source, options });
const P = { x: 20, z: 3 };
const design = (eng = {}, extra = {}) => ({ id: "d", type: "light_spotlight_rgbw_36w", color: "#ffffff", x: 20, y: 3, z: 2, ...extra,
  engineering: { lightKind: "spot", lumens: 3000, beamAngleDeg: 40, beamSoftness: 0.25, aimDeg: 90, aimAzimuthDeg: 0, ...eng } });

describe("light height", () => {
  it("a light put on an object has its height once; others stand mountHeightM above z", () => {
    expect(lightHeight({ z: 2.5, engineering: { placedOn: "object", mountHeightM: 2.5 } })).toBeCloseTo(2.5);
    expect(lightHeight({ z: 2.5, engineering: { mountHeightM: 2.5 } })).toBeCloseTo(5);
    expect(lightHeight({ z: 1, engineering: {} })).toBeCloseTo(1.15);
    expect(siteLights(design({ placedOn: "object", mountHeightM: 2 }), P)[0].y).toBeCloseTo(2);
  });
});

describe("old lights", () => {
  it("a fixture without lumens or lightKind gives exactly the old spot", () => {
    const f = { id: "s", type: "light_spot_50w", color: "#ff0000", x: 20, y: 0, z: 1, rotation: 30, engineering: { aimTiltDeg: 45, mountHeightM: 0.5 } };
    const s = siteLights(f, P); expect(s).toHaveLength(1);
    const half = 20 * Math.PI / 180, tilt = Math.PI / 4, az = 30 * Math.PI / 180;
    expect(s[0]).toEqual({ id: "s", x: 20, y: 1.5, z: 3, rot: az, moving: false, color: "#ff0000", half, dir: [Math.sin(tilt) * Math.cos(az), Math.cos(tilt), Math.sin(tilt) * Math.sin(az)], range: 16, power: 45 / (2 * half) });
  });
  it("old lights in a scene keep their place: spot on the site, pool lamp in the pool", () => {
    const s = build([{ id: "s", type: "light_spot_50w", x: 20, y: 0, engineering: {} }, { id: "p", type: "light_uw_rgb_18w", x: 0, y: 0, engineering: {} }]);
    expect(s.spots.map((x) => x.id)).toEqual(["s"]); expect(s.lamps.map((x) => x.id)).toEqual(["p"]); expect(s.lamps[0].gain).toBeUndefined(); expect(s.spots[0].design).toBeUndefined();
  });
});

describe("design lights", () => {
  it("intensity follows lumens and dimmer", () => {
    const a = siteLights(design(), P)[0], b = siteLights(design({ lumens: 6000 }), P)[0], c = siteLights(design({ dimmer: 0.5 }), P)[0];
    expect(a.design).toBe(true); expect(a.cd).toBeCloseTo(peakCandela(3000, 40), 6); expect(a.power).toBeCloseTo(a.cd * RENDER_PER_CD, 9);
    expect(b.power / a.power).toBeCloseTo(2, 9); expect(c.power / a.power).toBeCloseTo(0.5, 9);
  });
  it("a 3000 lm 40° spot is within 5 % of the old 50 W 40° spot", () => {
    const old = siteLights({ id: "o", type: "light_spot_50w", engineering: { beamAngleDeg: 40 } }, P)[0], neu = siteLights(design(), P)[0];
    expect(Math.abs(neu.power / old.power - 1)).toBeLessThan(0.05);
  });
  it("carries an elliptical beam with its right axis", () => {
    const s = siteLights(design({ lightKind: "wallwasher", beamAngleDeg: 70, beamHeightDeg: 25, rollDeg: 0, aimDeg: 70, aimAzimuthDeg: 90 }), P)[0];
    expect(s.tanA).toBeCloseTo(Math.tan(35 * Math.PI / 180)); expect(s.tanB).toBeCloseTo(Math.tan(12.5 * Math.PI / 180)); expect(s.soft).toBeCloseTo(0.25);
    expect(s.right[0]).toBeCloseTo(-1); expect(s.right[2]).toBeCloseTo(0, 6);
    // the shader's beam is lightDesign.beamFactor: wide across, narrow up and down
    const tilt = (v, k) => { const c = Math.cos(k * Math.PI / 180), n = Math.sin(k * Math.PI / 180); return s.dir.map((d, i) => d * c + v[i] * n); };
    const up = [s.right[1] * s.dir[2] - s.right[2] * s.dir[1], s.right[2] * s.dir[0] - s.right[0] * s.dir[2], s.right[0] * s.dir[1] - s.right[1] * s.dir[0]];
    expect(beamFactor(s, s.dir)).toBeCloseTo(1); expect(beamFactor(s, tilt(s.right, 20))).toBeGreaterThan(0.9); expect(beamFactor(s, tilt(up, 20))).toBe(0);
  });
  it("aims past 90° point down (a pole light)", () => {
    const s = siteLights(design({ lightKind: "pole", beamAngleDeg: 110, aimDeg: 180 }), P)[0];
    expect(s.dir[1]).toBeCloseTo(-1);
  });
  it("a 2 m linear bar is 4 parts along its right axis, sharing the flux", () => {
    const one = siteLights(design({ lightKind: "linear", lengthM: 0.5, beamAngleDeg: 60, beamHeightDeg: 10, aimDeg: 0 }), P);
    const s = siteLights(design({ lightKind: "linear", lengthM: 2, beamAngleDeg: 60, beamHeightDeg: 10, aimDeg: 0 }), P);
    expect(one).toHaveLength(1); expect(s).toHaveLength(4);
    expect(s.map((x) => x.z)).toEqual([3 - 0.75, 3 - 0.25, 3 + 0.25, 3 + 0.75].map((v) => expect.closeTo(v, 9)));
    expect(s[0].power * 4).toBeCloseTo(one[0].power, 6);   // the 2 m bar shares the same 3000 lm over its 4 parts
  });
  it("goes to the site even in the water; an underwater one in the pool stays a pool lamp with its lumens", () => {
    const s = build([design({}, { x: 0, y: 0 }), { id: "u", type: "light_underwater_par_rgbw_36w", x: 1, y: 1, z: 0, engineering: { lightKind: "underwater", lumens: 3600 } }]);
    expect(s.spots.map((x) => x.id)).toEqual(["d"]); expect(s.lamps.map((x) => x.id)).toEqual(["u"]); expect(s.lamps[0].gain).toBeCloseTo(2);
  });
  it("is always on unless the show drives it", () => {
    expect(build([design()], { showFixtures: new Set() }).spots[0].steady).toBe(true);
    expect(build([design()], { showFixtures: new Set(["d"]) }).spots[0].steady).toBe(false);
  });
});

describe("light shader", () => {
  it("reads six texels a light and shades spots with the elliptical beam", () => {
    expect(LIGHT_VERT).toContain("texelFetch(tLights,ivec2(5,i),0)");
    expect(LIGHT_FRAG).toContain("float beamOf(vec3 ld)"); expect(LIGHT_FRAG).toContain("at*=beamOf(-l)"); expect(LIGHT_FRAG).toContain("acc+=beamOf(x/d)");
  });
});

describe("design ground", () => {
  const withModels = (fixtures) => buildRenderScene({ fixtures, geometry: { type: "polygon", closed: true, points: square }, params: {}, poolType: "polygon", basins: [], source, hasModels: true, options: {} });
  it("a project with site models gets paving under them only when it has design lights", () => {
    const lit = withModels([design()]), old = withModels([{ id: "s", type: "light_spot_50w", x: 20, y: 0, engineering: {} }]);
    const floor = lit.envMeshes.find((m) => m.name === "design ground");
    expect(floor).toBeTruthy(); expect(floor.userData.kind).toBe(1);
    expect(old.envMeshes.some((m) => m.name === "design ground")).toBe(false);
    // the pool is cut out of it, so the water still shows
    expect(floor.geometry.parameters.shapes.holes).toHaveLength(1);
  });
});
