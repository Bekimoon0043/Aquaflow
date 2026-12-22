import { describe, expect, it } from "vitest";
import { buildRenderScene, siteLights, isRenderLight, isDesignLight, RENDER_PER_CD } from "../src/project.js";
import { LIGHT_FRAG } from "../src/engine/siteShaders.js";
import { shadowFrustum, planShadowTiles } from "../src/engine/lightMaps.js";
import { mediaLayout, mediaKey, slotRect, mediaFile, videoTime, drawTestGrid, createMediaResolver, MEDIA_ATLAS, MAX_MEDIA } from "../src/media.js";
import { rectSolidAngle, beamFactor } from "@af/engineering/lightDesign.js";

const P = { x: 20, z: 3 };
const DEG = Math.PI / 180;
const projector = (eng = {}, extra = {}) => ({ id: "pj", type: "light_video_projector_20k", x: 20, y: 3, z: 1.2, ...extra,
  engineering: { lightKind: "projector", lumens: 20000, throwRatio: 1.6, aspect: 2, placedOn: "object", mountHeightM: 1.2, aimDeg: 75, aimAzimuthDeg: 20, projection: { mediaId: "flag.png" }, ...eng } });

describe("projectors", () => {
  it("are lights for Render (the fixture library does not file them as lighting)", () => {
    expect(isDesignLight(projector())).toBe(true); expect(isRenderLight(projector())).toBe(true);
    expect(isRenderLight({ type: "nozzle_jet_3d", engineering: { lumens: 100 } })).toBe(false);
    const square = [{ x: -5, y: -5 }, { x: 5, y: -5 }, { x: 5, y: 5 }, { x: -5, y: 5 }];
    const source = { level: () => 1, pan: () => 0, tilt: () => 0, roll: () => 0, color: () => null, fan: () => 90 };
    const s = buildRenderScene({ fixtures: [projector()], geometry: { type: "polygon", closed: true, points: square }, params: {}, poolType: "polygon", basins: [], source, options: {} });
    expect(s.spots.map((x) => x.id)).toEqual(["pj"]); expect(s.jets).toHaveLength(0);
  });
  it("its spot is the picture rectangle: tanA = 1/(2·throw ratio), tanB = tanA/aspect, all lumens inside", () => {
    const [s] = siteLights(projector({ dimmer: 0.5 }), P), tanA = 1 / 3.2, tanB = tanA / 2;
    expect(s.projector).toBe(true); expect(s.mediaId).toBe("flag.png");
    expect(s.tanA).toBeCloseTo(tanA, 12); expect(s.tanB).toBeCloseTo(tanB, 12); expect(s.soft).toBe(0);
    expect(s.cd).toBeCloseTo(20000 / rectSolidAngle(tanA, tanB), 6); expect(s.power).toBeCloseTo(s.cd * 0.5 * RENDER_PER_CD, 9);
    expect(s.color).toBe("#ffffff"); expect("profile" in s).toBe(false);
    expect(beamFactor(s, s.dir)).toBe(1);
  });
  it("without a picture it carries mediaId null (the test grid); a design spot has no projector key", () => {
    expect(siteLights(projector({ projection: {} }), P)[0].mediaId).toBeNull();
    const [d] = siteLights({ id: "d", type: "light_spotlight_rgbw_36w", color: "#ffffff", x: 20, y: 3, z: 2, engineering: { lightKind: "spot", lumens: 3000, beamAngleDeg: 40 } }, P);
    expect("projector" in d).toBe(false); expect("mediaId" in d).toBe(false);
  });
  it("its shadow tile's camera is the picture rectangle (half a degree to spare)", () => {
    const [s] = siteLights(projector(), P), f = shadowFrustum(s);
    expect(f.r).toBeCloseTo(Math.tan(Math.atan(s.tanA) + 0.5 * DEG), 12); expect(f.t).toBeCloseTo(Math.tan(Math.atan(s.tanB) + 0.5 * DEG), 12);
    expect(planShadowTiles([s], { tile: 512 }).list[0].id).toBe("pj");
  });
});

describe("media atlas", () => {
  const pj = (mediaId) => ({ projector: true, mediaId });
  it("one tile per distinct picture; the tile size follows the count", () => {
    const one = mediaLayout([pj("a.png"), pj("a.png"), { id: "spot" }]);
    expect([...one.slots]).toEqual([[mediaKey("a.png"), 0]]); expect(one.perRow).toBe(1); expect(one.tile).toBe(MEDIA_ATLAS);
    const three = mediaLayout([pj("a"), pj(null), pj("b")]);
    expect(three.list.map((m) => m.key)).toEqual(["m:a", "grid", "m:b"]); expect(three.perRow).toBe(2);
    const many = mediaLayout(Array.from({ length: 20 }, (_, i) => pj(`p${i}`)));
    expect(many.list).toHaveLength(MAX_MEDIA); expect(many.perRow).toBe(4); expect(many.tile).toBe(MEDIA_ATLAS / 4);
    expect(mediaLayout([]).list).toEqual([]);
  });
  it("slot k is drawn where the shader reads it (canvas rows from the top, texture flipped)", () => {
    expect(slotRect(0, 2)).toEqual({ x: 0, y: 1024, w: 1024, h: 1024 });       // tile row 0 = bottom of the texture
    expect(slotRect(1, 2)).toEqual({ x: 1024, y: 1024, w: 1024, h: 1024 });
    expect(slotRect(2, 2)).toEqual({ x: 0, y: 0, w: 1024, h: 1024 });
    expect(slotRect(5, 4)).toEqual({ x: 512, y: 1024, w: 512, h: 512 });
  });
  it("finds a picture in the package by name or file name (case ignored)", () => {
    const files = new Map([["project.aqua", 1], ["media/Flag.PNG", 2], ["clip.webm", 3]]);
    expect(mediaFile(files, "media/Flag.PNG")).toBe("media/Flag.PNG"); expect(mediaFile(files, "flag.png")).toBe("media/Flag.PNG");
    expect(mediaFile(files, "clip.webm")).toBe("clip.webm"); expect(mediaFile(files, "none.png")).toBeNull(); expect(mediaFile(null, "x")).toBeNull();
  });
  it("a video loops over the show time", () => {
    expect(videoTime(7.5, 6)).toBeCloseTo(1.5, 12); expect(videoTime(3, 6)).toBe(3); expect(videoTime(2, NaN)).toBe(2);
  });
  it("the resolver asks the media library first, and reports a missing picture once", async () => {
    const warnings = [], lib = (id) => (id === "lib:1" ? { fromLibrary: true } : null);
    const r = createMediaResolver({ files: new Map([["notes.txt", new Uint8Array(1)]]), library: lib, warnings });
    expect(await r("lib:1", 0)).toEqual({ fromLibrary: true });
    expect(await r(null, 0)).toBeNull(); expect(await r("notes.txt", 0)).toBeNull(); expect(await r("notes.txt", 1)).toBeNull();
    expect(warnings).toEqual(["Picture or video missing: notes.txt"]);
  });
  it("draws the Studio's test chart: dark ground, a 32 px grid on 512 × 288, circle, cross", () => {
    const calls = []; const g = new Proxy({}, { get: (_, k) => (k in g0 ? g0[k] : (...a) => calls.push([k, ...a])), set: (_, k, v) => { calls.push([`=${String(k)}`, v]); return true; } }), g0 = {};
    drawTestGrid(g, 0, 0, 1024, 576);
    expect(calls).toContainEqual(["=fillStyle", "#141414"]); expect(calls).toContainEqual(["scale", 2, 2]);
    expect(calls.filter((c) => c[0] === "stroke")).toHaveLength(17 + 10 + 2);
    expect(calls).toContainEqual(["arc", 256, 144, 120, 0, 2 * Math.PI]);
  });
});

describe("light shader: projectors", () => {
  it("type 4 is the picture rectangle, coloured by the media atlas on surfaces and in the air", () => {
    expect(LIGHT_FRAG).toContain("uniform sampler2D tPos, tNor, tAlb, tProf, tSmap, tMedia;"); expect(LIGHT_FRAG).toContain("uniform float uMediaN;");
    expect(LIGHT_FRAG).toContain("if(vB.w>3.5){"); expect(LIGHT_FRAG).toContain("vec3 picOf(vec3 ld, float lod)");
    expect(LIGHT_FRAG).toContain("vec3 lc=vB.rgb; if(vB.w>3.5&&vB.w<4.5) lc*=picOf(-l,-1.0);"); expect(LIGHT_FRAG).toContain("c+=lc*at*nl*sh*");
    expect(LIGHT_FRAG).toContain("accC+=(acc-a0)*picOf(x/d,2.0)");
  });
  it("old spots keep their air march; design beams march only inside their pyramid, equiangular", () => {
    expect(LIGHT_FRAG).toContain("if(t1>t0&&vB.w<1.5){ float st=(t1-t0)/10.0, acc=0.0;");
    expect(LIGHT_FRAG).toContain("acc+=beamOf(x/d)/(d*d+0.25)*pow(clamp(1.0-d/vA.w,0.0,1.0),2.0); }\n        c+=vB.rgb*uAir*acc*st*0.0796*2.0;".replace(/\n/g, LIGHT_FRAG.includes("\r\n") ? "\r\n" : "\n"));
    expect(LIGHT_FRAG).toContain("if((vB.w>1.5&&vB.w<2.5)||(vB.w>3.5&&vB.w<4.5)){");
    expect(LIGHT_FRAG).toContain("x=cam+V*(h*tan(th)-b)-vA.xyz");
  });
});
