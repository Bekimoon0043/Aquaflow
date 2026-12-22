import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { SurfaceLightField, patchSurfaceMaterial, patchSurfaceObject, canSurfaceLight, SURFACE_LIGHT_GLSL, DL_ROWS, MAX_SURFACE_EMITTERS } from "../surfaceLighting";
import { emittersOf } from "../../../engineering/lightDesign";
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
    expect(std.customProgramCacheKey()).toContain("surfaceLight1");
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
