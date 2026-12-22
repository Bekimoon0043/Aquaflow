import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { SurfaceLightField, patchSurfaceMaterial, patchSurfaceObject, canSurfaceLight, SURFACE_LIGHT_GLSL, DL_ROWS, MAX_SURFACE_EMITTERS } from "../surfaceLighting";
import { emittersOf } from "../../../engineering/lightDesign";
import { parseIES, profileOf, PROFILE_NG, PROFILE_NC } from "../../../engineering/photometry";
import * as SL from "../surfaceLighting";
import { surfaceLightOf } from "../sceneLighting";

describe("surface light field", () => {
  it("packs emitters into the texture rows the shader reads", () => {
    const f = new SurfaceLightField(THREE);
    const em = emittersOf({ id: "a", x: 1, y: 2, z: 3, lumens: 3000, beamDeg: 40, beam2Deg: 20, aimDeg: 90, aimAzimuthDeg: 0, color: [1, 0.5, 0.25], level: 1 });
    f.setEmitters(em);
    const W = MAX_SURFACE_EMITTERS, d = f.data, e = em[0];
    expect([d[0], d[1], d[2], d[3]]).toEqual([1, 2, 3, Math.fround(e.range)]);
    expect(d[W * 4 + 3]).toBeCloseTo(e.tanA, 6);
    expect(d[2 * W * 4]).toBeCloseTo(e.rgb[0], 1);
    expect(d[2 * W * 4 + 3]).toBeCloseTo(e.tanB, 6);
    expect(d[3 * W * 4 + 3]).toBeCloseTo(e.soft, 6);
    expect(f.uniforms.uDLCount.value).toBe(1);
    expect(f.tex.image.height).toBe(DL_ROWS);
    // the cell under the light lists it
    expect(f.clusters.cells.some((c) => c === 1)).toBe(true);
    f.setMode("lux", { maxLux: 300 });
    expect(f.uniforms.uDLMode.value).toBe(1); expect(f.uniforms.uDLLuxRange.value.y).toBe(300);
  });

  it("does not rebuild the grid when only the level changes a little", () => {
    const f = new SurfaceLightField(THREE);
    const mk = (level) => emittersOf({ id: "a", x: 0, y: 1, z: 0, lumens: 2000, beamDeg: 30, aimDeg: 0, color: [1, 1, 1], level });
    f.setEmitters(mk(1)); const first = f.clusters;
    f.setEmitters(mk(0.97)); expect(f.clusters).toBe(first);
  });

  it("patches lit materials once and leaves unlit ones alone", () => {
    const f = new SurfaceLightField(THREE);
    const std = new THREE.MeshStandardMaterial(), basic = new THREE.MeshBasicMaterial(), opted = new THREE.MeshStandardMaterial();
    opted.userData.noSurfaceLight = true;
    expect(canSurfaceLight(basic)).toBe(false);
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), std), new THREE.Mesh(new THREE.BoxGeometry(), basic), new THREE.Mesh(new THREE.BoxGeometry(), opted));
    expect(patchSurfaceObject(root, f)).toBe(1);
    expect(patchSurfaceObject(root, f)).toBe(0);
    expect(std.customProgramCacheKey()).toContain("surfaceLight2");
    // the injected shader keeps three's own chunks and adds the surface light before the output
    const shader = { uniforms: {}, vertexShader: "#include <common>\nvoid main(){\n#include <project_vertex>\n}", fragmentShader: "#include <common>\nvoid main(){\n#include <opaque_fragment>\n}" };
    std.onBeforeCompile(shader);
    expect(shader.uniforms.uDLTex).toBe(f.uniforms.uDLTex);
    expect(shader.vertexShader).toContain("vDLWorldPos = (modelMatrix * dlp).xyz;");
    expect(shader.fragmentShader).toContain("dlIlluminance(vDLWorldPos, dlN)");
    expect(shader.fragmentShader.indexOf("dlIlluminance(vDLWorldPos")).toBeLessThan(shader.fragmentShader.indexOf("#include <opaque_fragment>"));
    expect(patchSurfaceMaterial(std, f)).toBe(false);
  });

  it("a material drawn darker than the real surface lights with its real reflectance", () => {
    const f = new SurfaceLightField(THREE);
    const ground = new THREE.MeshStandardMaterial({ color: 0x0c100e });
    ground.userData.dlAlbedo = [0.16, 0.16, 0.15];
    patchSurfaceMaterial(ground, f);
    const shader = { uniforms: {}, vertexShader: "#include <common>\n#include <project_vertex>", fragmentShader: "#include <common>\n#include <opaque_fragment>" };
    ground.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain("vec3 dlAlb = vec3(0.1600, 0.1600, 0.1500);");
    expect(ground.customProgramCacheKey()).toContain("vec3(0.1600");
    const plain = new THREE.MeshStandardMaterial(), sh2 = { ...shader, fragmentShader: "#include <common>\n#include <opaque_fragment>" };
    patchSurfaceMaterial(plain, f); plain.onBeforeCompile(sh2);
    expect(sh2.fragmentShader).toContain("vec3 dlAlb = diffuseColor.rgb;");
  });

  it("the GLSL has the false colour ramp with every stop", () => {
    expect(SURFACE_LIGHT_GLSL).toContain("vec3 dlFalseColor(float t)");
    expect((SURFACE_LIGHT_GLSL.match(/if \(t <= /g) || []).length).toBe(7);
  });
});

describe("scene light → design light", () => {
  it("uses the spec, the level the show set and the aim", () => {
    const L = { id: "x", x: 1, y: 3, z: 2, intensity: 2, baseIntensity: 4, color: new THREE.Color(1, 0, 0),
      aimDir: [0, -1, 0], aimDeg: 180, aimAzimuthDeg: 0, spec: { lumens: 5000, beamDeg: 50, beam2Deg: null, softness: 0.2, lengthM: 0, rollDeg: 0 } };
    const d = surfaceLightOf(L);
    expect(d).toMatchObject({ lumens: 5000, level: 0.5, beamDeg: 50, color: [1, 0, 0], dir: [0, -1, 0], y: 3 });
    // an old underwater light without a spec: flux from its watts, straight up
    const old = surfaceLightOf({ id: "u", x: 0, z: 0, intensity: 1, baseIntensity: 1, wattage: 36, color: "#ffffff" });
    expect(old.lumens).toBe(36 * 60); expect(old.dir).toBeUndefined(); expect(old.aimDeg).toBe(0);
  });
});

describe("measured light, shadows and projectors in the field", () => {
  const { DL_SHADOW_MAX, DL_MAX_PROFILES } = SL;
  const W = MAX_SURFACE_EMITTERS;
  const row = (f, r, i) => Array.from(f.data.slice((r * W + i) * 4, (r * W + i) * 4 + 4));
  const ies = (n) => {
    const v = []; for (let g = 0; g <= 180; g += 2.5) v.push(g);
    const c = v.map((g) => (g < 90 ? 1000 * Math.cos(g * Math.PI / 180) ** n : 0));
    return parseIES(["TILT=NONE", `1 -1 1 ${v.length} 1 1 2 0 0 0`, "1 1 10", v.join(" "), "0", c.join(" ")].join("\n"));
  };

  it("a measured light gets a profile slot whose half floats decode to the profile", () => {
    const f = new SurfaceLightField(THREE);
    const ph = ies(4), prof = profileOf(ph);
    f.setEmitters([...emittersOf({ id: "m", x: 0, y: 4, z: 0, aimDeg: 180, color: "#ffffff", photometry: ph }), ...emittersOf({ id: "p", x: 3, y: 4, z: 0, aimDeg: 180, lumens: 1000, beamDeg: 30, color: "#ffffff" })]);
    expect(row(f, 4, 0)[0]).toBe(0); expect(row(f, 4, 1)[0]).toBe(-1);
    const n = PROFILE_NG * (PROFILE_NC + 1);
    for (const i of [0, 5, 40, n - 1]) expect(THREE.DataUtils.fromHalfFloat(f.profileData[i])).toBeCloseTo(prof.grid[i], 2);
    // the same profile again does not take a second slot
    f.setEmitters(emittersOf({ id: "m2", x: 0, y: 4, z: 0, aimDeg: 180, color: "#ffffff", photometry: ph }));
    expect(f.profileSlots.size).toBe(1); expect(DL_MAX_PROFILES).toBeGreaterThan(8);
  });

  it("each light gets a shadow tile, kept while it stays, drawn again only when it moves", () => {
    const f = new SurfaceLightField(THREE);
    const bar = emittersOf({ id: "bar", x: 0, y: 0, z: 0, aimDeg: 0, lumens: 2000, beamDeg: 60, beam2Deg: 10, lengthM: 2, color: "#ffffff" });
    const spot = emittersOf({ id: "s", x: 5, y: 3, z: 0, aimDeg: 90, lumens: 9000, beamDeg: 20, color: "#ffffff" });
    f.setEmitters([...bar, ...spot]);
    expect(f.shadowLights.size).toBe(2);
    const tBar = f.shadowLights.get("bar"), tSpot = f.shadowLights.get("s");
    expect(tBar.tile).not.toBe(tSpot.tile);
    // the bar's parts share its tile and its centre
    for (let i = 0; i < bar.length; i++) { expect(row(f, 4, i)[1]).toBe(tBar.tile); expect(row(f, 5, i).slice(0, 3).map((v) => +v.toFixed(4))).toEqual([0, 0, 0]); }
    expect(row(f, 4, bar.length)[1]).toBe(tSpot.tile);
    expect(row(f, 4, bar.length)[2]).toBeCloseTo(Math.tan((10 * 1.25 + 2) * Math.PI / 180), 2);
    tBar.dirty = tSpot.dirty = false;
    f.setEmitters([...bar, ...spot]);
    expect(tBar.dirty || tSpot.dirty).toBe(false);
    f.setEmitters([...bar, ...emittersOf({ id: "s", x: 5, y: 3, z: 0, aimDeg: 100, lumens: 9000, beamDeg: 20, color: "#ffffff" })]);
    expect(f.shadowLights.get("s").dirty).toBe(true); expect(f.shadowLights.get("s").tile).toBe(tSpot.tile); expect(tBar.dirty).toBe(false);
    expect(DL_SHADOW_MAX).toBe(64);
  });

  it("the brightest lights get the tiles when there are too many", () => {
    const f = new SurfaceLightField(THREE), list = [];
    for (let i = 0; i < 70; i++) list.push(...emittersOf({ id: `l${i}`, x: i, y: 3, z: 0, aimDeg: 180, lumens: 1000 + i * 100, beamDeg: 40, color: "#ffffff" }));
    f.setEmitters(list);
    expect(f.shadowLights.size).toBe(64); expect(f.shadowLights.has("l69")).toBe(true); expect(f.shadowLights.has("l0")).toBe(false);
    expect(row(f, 4, 0)[1]).toBe(-1);
  });

  it("casters: solid lit meshes, not glass, water, screens or what is marked", () => {
    const f = new SurfaceLightField(THREE), root = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1, 3, 6), new THREE.MeshStandardMaterial());
    const glass = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.3 }));
    const leaves = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0.5 }));
    const screen = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); screen.userData.noSurfaceLight = true;
    const marked = new THREE.Group(); marked.userData.noShadowCast = true; marked.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    const hidden = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); hidden.visible = false;
    const water = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    root.add(wall, glass, leaves, screen, marked, hidden, water);
    expect(f.collectCasters(root)).toEqual([wall, leaves]);
    // the lux meter's shadow ray: a wall between the light and the point blocks it
    wall.position.set(2, 1.5, 0); root.updateMatrixWorld(true);
    const e = { x: 4, y: 1, z: 0 };
    expect(f.visibleFrom(e, { x: 0, y: 1, z: 0 }, null, root)).toBe(0);
    expect(f.visibleFrom(e, { x: 4, y: 0, z: 3 }, null, root)).toBe(1);
    f.setShadows(false);
    expect(f.visibleFrom(e, { x: 0, y: 1, z: 0 }, null, root)).toBe(1); expect(f.uniforms.uDLShadowOn.value).toBe(0);
  });

  it("a projector emitter takes a media slot; the slot is freed when it goes", () => {
    const f = new SurfaceLightField(THREE), img = { width: 4, height: 4 };
    const e = { ...emittersOf({ id: "pj", x: 0, y: 2, z: 0, aimDeg: 90, lumens: 20000, beamDeg: 30, color: "#ffffff" })[0], media: { key: "m1", source: img } };
    f.setEmitters([e]);
    expect(row(f, 4, 0)[3]).toBe(0); expect(f.mediaSlots.get("m1").source).toBe(img);
    f.setEmitters([]);
    expect(f.mediaSlots.size).toBe(0);
  });

  it("the GLSL samples the profile atlas, the shadow atlas and the media atlas", () => {
    expect(SURFACE_LIGHT_GLSL).toContain("float dlProfile(");
    expect(SURFACE_LIGHT_GLSL).toContain("float dlShadow(");
    expect(SURFACE_LIGHT_GLSL).toContain("texture2D(uDLMedia");
    expect(DL_ROWS).toBe(6);
  });
});

describe("Lambertian patches (the glow of LED screens)", () => {
  it("light with cd·cos, are packed with soft −1 and take no shadow tile", async () => {
    const { beamFactor, illuminanceAt } = await import("../../../engineering/lightDesign");
    const e = { id: "screen-1", x: 0, y: 2, z: 0, dir: [0, 0, 1], right: [1, 0, 0], tanA: 1, tanB: 1, soft: 1, cd: 1000, rgb: [1000, 1000, 1000], range: 40, lambert: true };
    expect(beamFactor(e, [0, 0, 1])).toBeCloseTo(1, 6);
    expect(beamFactor(e, [Math.sin(1), 0, Math.cos(1)])).toBeCloseTo(Math.cos(1), 6);
    expect(beamFactor(e, [0, 0, -1])).toBe(0);
    // 10 m in front, a wall facing it: E = I / d²
    expect(illuminanceAt([e], { x: 0, y: 2, z: 10 }, { x: 0, y: 0, z: -1 }).lux).toBeCloseTo(10, 1);
    const f = new SurfaceLightField(THREE);
    f.setEmitters([e]);
    expect(f.data[(3 * MAX_SURFACE_EMITTERS) * 4 + 3]).toBe(-1);
    expect(f.shadowLights.size).toBe(0);
    expect(SURFACE_LIGHT_GLSL).toContain("r3.w < 0.0");
  });
});

describe("a Lambertian patch near by is a disk", () => {
  it("E = L·A / (d² + A/π): never above π·L, a point far away", async () => {
    const { illuminanceAt } = await import("../../../engineering/lightDesign");
    const L = 400, A = 4;
    const e = { id: "s", x: 0, y: 0, z: 0, dir: [0, 0, 1], right: [1, 0, 0], tanA: 1, tanB: 1, soft: 0, lambert: true, areaM2: A, cd: L * A, rgb: [L * A, L * A, L * A], range: 120 };
    const at = (z) => illuminanceAt([e], { x: 0, y: 0, z }, { x: 0, y: 0, z: -1 }).lux;
    expect(at(0.01)).toBeLessThan(Math.PI * L * 1.001);
    expect(at(0.5)).toBeCloseTo(L * A / (0.25 + A / Math.PI), 3);
    expect(at(30) / (L * A / 900)).toBeGreaterThan(0.99);
    const f = new SurfaceLightField(THREE);
    f.setEmitters([e]);
    expect(f.data[(MAX_SURFACE_EMITTERS) * 4 + 3]).toBeCloseTo(A / Math.PI, 5);
  });
});
