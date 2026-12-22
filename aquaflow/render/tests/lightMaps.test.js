import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { siteLights, isDesignLight, RENDER_PER_CD } from "../src/project.js";
import { LIGHT_FRAG, LIGHT_VERT, SHADOW_VERT, SHADOW_FRAG } from "../src/engine/siteShaders.js";
import { QUALITY } from "../src/engine/engine.js";
import { profileAtlas, profileTexel, planShadowTiles, shadowFrustum, shadowMatrix, texelTangent, tileKey, SHADOW_MAX_HALF_DEG, SHADOW_NEAR } from "../src/engine/lightMaps.js";
import { parseIES, profileOf, profileFactor, PROFILE_NG, PROFILE_NC } from "@af/engineering/photometry.js";

const P = { x: 20, z: 3 };
const DEG = Math.PI / 180;

/** An IES LM-63 file: candela(v, h) over v = 0..180 by 5°, h = 0..360 by 15°. */
function ies(candela) {
  const V = Array.from({ length: 37 }, (_, i) => i * 5), H = Array.from({ length: 25 }, (_, i) => i * 15);
  const rows = H.map((h) => V.map((v) => candela(v, h).toFixed(1)).join(" ")).join("\n");
  return `IESNA:LM-63-2002\n[MANUFAC] Test\nTILT=NONE\n1 -1 1 ${V.length} ${H.length} 1 2 0 0 0\n1 1 20\n${V.join(" ")}\n${H.join(" ")}\n${rows}\n`;
}
// An asymmetric street light: a lobe at 60° toward C 90°, a little light behind the fixture (γ > 90°).
const street = parseIES(ies((v, h) => (v > 150 ? 0 : 900 * Math.exp(-(((v - 60) / 18) ** 2)) * (0.2 + 0.8 * Math.max(0, Math.sin(h * DEG))) + 120 * Math.max(0, Math.cos(v * DEG)) + (v > 95 ? 25 : 0))), "street.ies");
// A round batwing: dim on the axis, brightest at 45°.
const batwing = parseIES(ies((v) => (v > 90 ? 0 : 300 * Math.cos(v * DEG) + 1500 * Math.exp(-(((v - 45) / 14) ** 2)))), "bat.ies");

const measured = (ph, eng = {}, extra = {}) => ({ id: "m", type: "light_flood_light_rgbw_54w", color: "#ffffff", x: 20, y: 3, z: 4, ...extra,
  engineering: { lightKind: "pole", placedOn: "object", mountHeightM: 4, aimDeg: 180, aimAzimuthDeg: 0, photometry: ph, ...eng } });

describe("measured lights (IES / LDT)", () => {
  it("a fixture with only a photometric file is a design light", () => {
    expect(isDesignLight({ engineering: { photometry: batwing } })).toBe(true);
    expect(isDesignLight({ engineering: { photometry: { vAngles: [0], hAngles: [0], candela: [] } } })).toBe(false);   // broken file: plain light
  });
  it("its spot carries the profile and cd = the file's peak × lumens / file flux", () => {
    const prof = profileOf(street), [s] = siteLights(measured(street, { lumens: undefined, dimmer: 0.5 }), P);
    expect(s.profile).toBe(prof);
    expect(s.cd).toBeCloseTo(prof.peakCd * Math.round(prof.lumens) / prof.lumens, 6);
    expect(s.power).toBeCloseTo(s.cd * 0.5 * RENDER_PER_CD, 9);
    expect(s.soft).toBe(0);
    const [s2] = siteLights(measured(street, { lumens: 2 * prof.lumens }), P);
    expect(s2.cd).toBeCloseTo(2 * prof.peakCd, 6);
  });
  it("a measured linear bar shares the file's peak over its parts", () => {
    const prof = profileOf(batwing), s = siteLights(measured(batwing, { lengthM: 1, lumens: prof.lumens }), P);
    expect(s.length).toBeGreaterThan(1);
    for (const x of s) { expect(x.profile).toBe(prof); expect(x.cd).toBeCloseTo(prof.peakCd / s.length, 6); }
  });
  it("a design light without a file has no profile key (its record is as before)", () => {
    const [s] = siteLights({ id: "d", type: "light_spotlight_rgbw_36w", color: "#ffffff", x: 20, y: 3, z: 2, engineering: { lightKind: "spot", lumens: 3000, beamAngleDeg: 40 } }, P);
    expect("profile" in s).toBe(false);
  });
});

/** Bilinear sample of the decoded atlas at texel coordinates (as WebGL LINEAR with clamp-to-edge). */
function sample(atlas, x, y) {
  const at = (i, j) => THREE.DataUtils.fromHalfFloat(atlas.data[Math.min(atlas.height - 1, Math.max(0, j)) * atlas.width + Math.min(atlas.width - 1, Math.max(0, i))]);
  const fx = x - 0.5, fy = y - 0.5, i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
  return (at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - ty) + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * ty;
}

describe("profile atlas", () => {
  const pa = profileOf(street), pb = profileOf(batwing);
  const atlas = profileAtlas([{ profile: pa }, { id: "plain" }, { profile: pb }, { profile: pa }]);
  it("gives one block of NC + 1 rows per distinct profile", () => {
    expect(atlas.width).toBe(PROFILE_NG); expect(atlas.height).toBe(2 * (PROFILE_NC + 1));
    expect([...atlas.slots]).toEqual([[pa.key, 0], [pb.key, 1]]);
    expect(profileAtlas([]).height).toBe(PROFILE_NC + 1);
    expect(profileAtlas(Array.from({ length: 5 }, (_, i) => ({ profile: { key: `k${i}`, grid: new Float32Array((PROFILE_NC + 1) * PROFILE_NG) } })), 3).slots.size).toBe(3);
  });
  it("sampled as the shader does, it matches photometry.profileFactor (half-float precision)", () => {
    const dirs = [[0, 0, 1], [0.5, 0.5, 0.707], [0, 0.866, 0.5], [0, -0.866, 0.5], [0.9, 0.1, 0.42], [0.2, 0.6, -0.77], [Math.cos(-0.01), Math.sin(-0.01), 0.05], [0.3, -0.2, 0.93]];
    for (const [slot, prof] of [[0, pa], [1, pb]]) for (const d0 of dirs) {
      const n = Math.hypot(...d0), [a, b, c] = d0.map((v) => v / n), [x, y] = profileTexel(slot, a, b, c);
      expect(sample(atlas, x, y)).toBeCloseTo(profileFactor(prof, a, b, c), 2);
      expect(Math.abs(sample(atlas, x, y) - profileFactor(prof, a, b, c))).toBeLessThan(2e-3);
    }
  });
  it("the street light is asymmetric in the atlas too: more light toward C 90° than C 270°", () => {
    const s = Math.sin(60 * DEG), c = Math.cos(60 * DEG);
    expect(sample(atlas, ...profileTexel(0, 0, s, c))).toBeGreaterThan(3 * sample(atlas, ...profileTexel(0, 0, -s, c)));
  });
});

const spot = (id, cd, extra = {}) => ({ id, x: 0, y: 4, z: 0, dir: [0, -1, 0], right: [0, 0, 1], tanA: 0.4, tanB: 0.4, soft: 0.25, cd, dimmer: 1, range: 30, design: true, ...extra });

describe("shadow tiles", () => {
  it("one tile a design light, brightest first; old spots get none", () => {
    const plan = planShadowTiles([spot("a", 100), { ...spot("old", 1e6), design: undefined }, spot("b", 900), spot("c", 400, { dimmer: 0.1 })], { tile: 512 });
    expect(plan.list.map((e) => e.id)).toEqual(["b", "a", "c"]);
    expect(plan.list.map((e) => e.index)).toEqual([0, 1, 2]);
    expect(plan.tile).toBe(512); expect(plan.perRow).toBe(4); expect(plan.byId.has("old")).toBe(false);
  });
  it("the parts of a linear bar share one tile from the bar's centre", () => {
    const parts = [-0.75, -0.25, 0.25, 0.75].map((z) => spot("bar", 50, { z }));
    const plan = planShadowTiles(parts, { tile: 512 });
    expect(plan.list).toHaveLength(1); expect(plan.list[0].z).toBeCloseTo(0, 9); expect(plan.list[0].far).toBeCloseTo(30.75, 9);
  });
  it("halves the tile to 256 past 16 lights and stops at 64; tile 0 = no shadow maps", () => {
    const many = (n) => Array.from({ length: n }, (_, i) => spot(`l${i}`, 1000 - i));
    expect(planShadowTiles(many(16), { tile: 512 }).tile).toBe(512);
    const p17 = planShadowTiles(many(17), { tile: 512 }); expect(p17.tile).toBe(256); expect(p17.perRow).toBe(8); expect(p17.list).toHaveLength(17);
    const p80 = planShadowTiles(many(80), { tile: 256 }); expect(p80.list).toHaveLength(64); expect(p80.list.at(-1).id).toBe("l63");
    expect(planShadowTiles(many(3), { tile: 0 }).list).toEqual([]);
  });
  it("covers the beam out to its soft edge, at most 75° from the axis", () => {
    const f = shadowFrustum(spot("a", 1, { tanA: 0.5, tanB: 0.2, soft: 0.25 }));
    expect(f.r).toBeGreaterThan(0.5 * 1.25); expect(f.l).toBeCloseTo(-f.r, 9); expect(f.t).toBeGreaterThan(0.2 * 1.25); expect(f.t).toBeLessThan(f.r);
    const wide = shadowFrustum(spot("w", 1, { tanA: 20, tanB: 20 }));
    expect(wide.r).toBeCloseTo(Math.tan(SHADOW_MAX_HALF_DEG * DEG), 9);
  });
  it("a measured light's camera follows its profile (the street light throws toward up = C 90°)", () => {
    const f = shadowFrustum({ profile: profileOf(batwing) }), cap = Math.tan(SHADOW_MAX_HALF_DEG * DEG);
    expect(f.r).toBeCloseTo(-f.l, 6); expect(f.r).toBeGreaterThan(Math.tan(50 * DEG)); expect(f.r).toBeLessThanOrEqual(cap + 1e-9);
    const g = shadowFrustum({ profile: profileOf(street) });
    expect(g.t).toBeCloseTo(cap, 6);
  });
  it("its matrix looks along dir with right = x and cross(right, dir) = y", () => {
    const e = planShadowTiles([spot("a", 1, { dir: [1, 0, 0], right: [0, 0, 1], x: 2, y: 3, z: 4 })], { tile: 512 }).list[0];
    const clip = (p) => new THREE.Vector4(p[0], p[1], p[2], 1).applyMatrix4(shadowMatrix(e));
    const ahead = clip([12, 3, 4]); expect(ahead.x / ahead.w).toBeCloseTo(0, 9); expect(ahead.y / ahead.w).toBeCloseTo(0, 9); expect(Math.abs(ahead.z / ahead.w)).toBeLessThan(1);
    expect(clip([12, 3, 6]).x).toBeGreaterThan(0);                      // toward right (+z)
    expect(clip([12, 5, 4]).y).toBeGreaterThan(0);                      // toward up = cross(right, dir) = (0,0,1)×(1,0,0) = +y
    expect(clip([-5, 3, 4]).w).toBeLessThan(0);                         // behind the light
    expect(clip([2 + SHADOW_NEAR * 0.5, 3, 4]).z / clip([2 + SHADOW_NEAR * 0.5, 3, 4]).w).toBeLessThan(-1);   // closer than near
    expect(texelTangent(e, 512)).toBeCloseTo((e.frustum.r - e.frustum.l) / 512, 12);
  });
  it("a tile is drawn again only when its light moves or turns", () => {
    const e = planShadowTiles([spot("a", 1)], { tile: 512 }).list[0];
    expect(tileKey(e, e.dir, e.right, 512)).toBe(tileKey(e, [0, -1, 0], [0, 0, 1], 512));
    expect(tileKey(e, [0.1, -0.99, 0], e.right, 512)).not.toBe(tileKey(e, e.dir, e.right, 512));
    expect(tileKey(e, e.dir, e.right, 256)).not.toBe(tileKey(e, e.dir, e.right, 512));
  });
});

describe("quality presets", () => {
  it("live has no shadow maps, draft small tiles without PCF, good and final 512 with PCF", () => {
    expect(QUALITY.live.smTile).toBe(0);
    expect(QUALITY.draft).toMatchObject({ smTile: 256, smPcf: false });
    expect(QUALITY.good).toMatchObject({ smTile: 512, smPcf: true }); expect(QUALITY.final).toMatchObject({ smTile: 512, smPcf: true });
  });
});

describe("light shader: profiles and shadow maps", () => {
  it("reads the profile atlas for type 3 and the shadow tile of a design light", () => {
    expect(LIGHT_FRAG).toContain("uniform sampler2D tPos, tNor, tAlb, tEmi, tProf, tSmap, tMedia;");
    for (const u of ["uProfH", "uSmN", "uSmTile", "uSmPcf"]) expect(LIGHT_FRAG).toContain(u);
    expect(LIGHT_FRAG).toContain("if(vB.w>2.5)"); expect(LIGHT_FRAG).toContain("texture(tProf,");
    expect(LIGHT_FRAG).toContain("float smapAt(vec3 p, float bias, bool pcf)");
    expect(LIGHT_FRAG).toContain("flat in mat4 vSM; flat in vec4 vSL;");
    expect(LIGHT_VERT).toContain("uniform sampler2D tLights, tSmInfo;"); expect(LIGHT_VERT).toContain("flat out mat4 vSM; flat out vec4 vSL;");
  });
  it("the glow in the air asks the shadow map at every step; old lights keep the screen-space march", () => {
    const air = LIGHT_FRAG.slice(LIGHT_FRAG.indexOf("if(uAir>0.0){"));
    expect(air).toContain("smapAt(w,"); expect(air).toContain("acc+=beamOf(x/d)*g");
    expect(LIGHT_FRAG).toContain("} else if(uShadow>0.5&&vD.z>0.5){");
  });
  it("casters write their distance to the light", () => {
    expect(SHADOW_VERT).toContain("gl_Position=uSVP*w"); expect(SHADOW_VERT).toContain("USE_INSTANCING");
    expect(SHADOW_FRAG).toContain("length(vP-uLP)"); expect(SHADOW_FRAG).toContain("discard");
  });
});
