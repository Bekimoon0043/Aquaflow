import { describe, expect, it } from "vitest";
import { buildRenderScene, RENDER_PER_CD } from "../src/project.js";
import { LIGHT_FRAG, LED_VERT, LED_FRAG, FILM_FRAG } from "../src/engine/siteShaders.js";
import { ledScreensOf, ledNumbers, ledPatches, patchLights, patchColor, displayed, linearHex, linearPixels, patternSize, drawPattern, contentKey, panelWidthOf, shoulderOf, faceShoulder, SCREEN_RENDER_PER_NIT, SCREEN_PATCHES } from "../src/screens.js";
import { mediaCatalog, createMediaResolver, packagedName } from "../src/media.js";
import { screenResolution, screenIlluminanceAt, contentTransform, normalizeScreen, screenFrame, screenGeometry } from "@af/engineering/mediaSurfaces.js";
import { packagedMemberName } from "@af/project/assetManifest.js";

const screen = (o = {}) => normalizeScreen({ id: "s1", type: "led_screen", name: "Test", shape: "flat", widthM: 8, heightM: 4, origin: { x: 0, y: 1, z: 0 }, facingDeg: 90, ...o });
const square = [{ x: -5, y: -5 }, { x: 5, y: -5 }, { x: 5, y: 5 }, { x: -5, y: 5 }];
const source = { level: () => 1, pan: () => 0, tilt: () => 0, roll: () => 0, color: () => null, fan: () => 90 };

describe("LED screens: the face's numbers", () => {
  it("are the Studio's: LED cell, structure of mesh and bars, viewing angle, white, gamma, black level", () => {
    const c = ledNumbers(screen());
    expect(c.cell).toEqual([0.01, 0.01]); expect(c.struct).toEqual([1, 1]); expect(c.see).toBe(false); expect(c.coverage).toBe(1);
    expect(c.level).toBeCloseTo(1200 * 0.01, 12); expect(c.black).toBeCloseTo(1 / 5000, 12); expect(c.gammaAdj).toBe(1); expect(c.white).toEqual([1, 1, 1]);
    // viewing angle 120° full: half at 60° from the normal, cos 60° = 0.5 → cos^1
    expect(ledNumbers(screen({ viewingAngleHDeg: 120 })).viewM[0]).toBeCloseTo(1, 9);
    const bars = ledNumbers(screen({ led: "bars", barDir: "vertical", barWidthMm: 60, barGapMm: 240, pixelPitchMm: 50 }));
    expect(bars.cell[0]).toBeCloseTo(0.3, 12); expect(bars.cell[1]).toBeCloseTo(0.05, 12); expect(bars.struct[0]).toBeCloseTo(0.2, 12); expect(bars.struct[1]).toBe(1); expect(bars.see).toBe(true);
    const hb = ledNumbers(screen({ led: "bars", barDir: "horizontal", barWidthMm: 60, barGapMm: 240, pixelPitchMm: 50 }));
    expect(hb.cell[1]).toBeCloseTo(0.3, 12); expect(hb.struct[1]).toBeCloseTo(0.2, 12);
    const mesh = ledNumbers(screen({ led: "mesh", transparency: 0.7 }));
    expect(mesh.struct[0]).toBe(1); expect(mesh.struct[1]).toBeCloseTo(0.3, 12); expect(mesh.coverage).toBeCloseTo(0.3, 12);
    expect(ledNumbers(screen({ on: false })).level).toBe(0);
  });
  it("the face luminance is brightnessNits in the design lights' units (1 cd/m² → 0.01, as RENDER_PER_CD)", () => {
    expect(SCREEN_RENDER_PER_NIT).toBe(RENDER_PER_CD);
  });
  it("mesh and bars are averaged over the whole face: the strips shine brighter by 1/coverage", () => {
    expect(LED_FRAG).toContain("float ic=uSee>0.5?1.0/max(cover,1e-3):1.0;"); expect(LED_FRAG).toContain("vec3 e=base*dots*ic;");
    expect(LED_FRAG).toContain("fract(hh(gl_FragCoord.xy)+(uSub+0.5)/uSubN)>=alpha) discard;");
  });
  it("draws the dots and seams up close only, and the averaged content where a cell is under a pixel", () => {
    expect(LED_FRAG).toContain("float far=smoothstep(0.22,0.7,max(fw.x,fw.y));");
    expect(LED_FRAG).toContain("inStrip=mix(inStrip,uStruct,smoothstep(0.22,0.7,fw));");
    expect(LED_FRAG).toContain("float dots=mix(dm/min(1.0,3.14159265*rr*rr),1.0,max(far,step(0.999,uFill)));");
    expect(LED_FRAG).toContain("textureGrad(uMap,tuv,dFdx(muvC),dFdy(muvC))");
    expect(LED_FRAG).toContain("oP=vec4(vP,vW); oN=vec4(N,0.55); oA=vec4(vec3(uAlbedo),0.0); oE=vec4(e,0.0);");
    expect(LED_VERT).toContain("in vec2 uvPanel, metres; in float panelLength;");
  });
  it("patterns: the Studio's sizes and drawings; content keys", () => {
    expect(patternSize(screenResolution(screen()))).toEqual({ w: 800, h: 400 });
    expect(patternSize({ pixelsWide: 5000, pixelsHigh: 100 })).toEqual({ w: 2048, h: 41 });
    const calls = [], g = new Proxy({}, { get: (_, k) => (k === "createLinearGradient" ? () => ({ addColorStop: () => {} }) : (...a) => calls.push([k, ...a])), set: (_, k, v) => { calls.push([`=${String(k)}`, v]); return true; } });
    drawPattern(g, "checker", screen(), screenResolution(screen()), 64, 32);
    expect(calls.filter((c) => c[0] === "fillRect")).toHaveLength(64 / 4 * (32 / 4)); expect(calls).toContainEqual(["=fillStyle", "#f2f2f2"]);
    calls.length = 0; drawPattern(g, "black", screen(), screenResolution(screen()), 10, 10); expect(calls).toEqual([["=fillStyle", "#000"], ["fillRect", 0, 0, 10, 10]]);
    expect(contentKey({ source: "media", mediaId: "a", pattern: "grid", color: "#fff" })).not.toBe(contentKey({ source: "media", mediaId: "b", pattern: "grid", color: "#fff" }));
    expect(panelWidthOf(screen({ shape: "folding", panels: [{ widthM: 1 }, { widthM: 2, foldDeg: 20 }] }))).toBe(1.5); expect(panelWidthOf(screen())).toBeNull();
  });
});

describe("LED screens: the face's shoulder (colours kept at a screen's default luminance)", () => {
  const sh = shoulderOf(6500), max = (e) => Math.max(...e);
  it("is unchanged below the knee (100 cd/m² a channel) and when the screen can never pass the film's white", () => {
    for (const e of [[0, 0, 0], [0.3, 0.1, 0.9], [1, 1, 1], [0.999, 0.2, 0]]) expect(faceShoulder(e, sh)).toEqual(e);
    const dim = shoulderOf(150); expect(dim.a).toBe(0); expect(faceShoulder([1.4, 0.2, 0], dim)).toEqual([1.4, 0.2, 0]);
  });
  it("is smooth at the knee (slope 1) and reaches the white at the kind's maxNits", () => {
    const at = (m) => max(faceShoulder([m, m * 0.5, 0], sh));
    expect((at(1.0001) - 1) / 0.0001).toBeCloseTo(1, 3); expect(at(sh.top)).toBeCloseTo(sh.white, 9);
  });
  it("is monotone, and keeps the hue and saturation up to 0.9 of the top", () => {
    let last = 0;
    for (let m = 0; m <= sh.top * 1.2; m += 0.05) { const v = max(faceShoulder([m, m * 0.3, m * 0.1], sh)); expect(v).toBeGreaterThanOrEqual(last - 1e-12); last = v; }
    for (const m of [1.5, 4.5, 12, 30, 0.89 * sh.top]) {
      const e = [m, m * 0.35, m * 0.05], o = faceShoulder(e, sh);           // an orange
      expect(o[1] / o[0]).toBeCloseTo(0.35, 12); expect(o[2] / o[0]).toBeCloseTo(0.05, 12); expect(o[0]).toBeLessThan(sh.white + 1e-9);
    }
    // a 1200-nit screen's yellow and white: yellow stays yellow below the film's whitening (1.1 a channel… slightly over), white stays white
    const y = faceShoulder([12, 12, 0], sh); expect(y[2]).toBe(0); expect(y[0]).toBeGreaterThan(1.5);
    const w = faceShoulder([12, 12, 12], sh); expect(w[0]).toBe(w[2]);
  });
  it("only full white at the top goes white; the film adds the face's correction, the glare keeps the true light", () => {
    const o = faceShoulder([sh.top, sh.top * 0.35, 0], sh); expect(o[1]).toBeCloseTo(o[0], 9); expect(o[2]).toBeCloseTo(o[0], 9);
    expect(LED_FRAG).toContain("oF=vec4((shoulder(base*dots*icR)*(ic/icR)-min(e,vec3(60.0)))*uFixK,0.0);"); expect(LED_FRAG).toContain("return mix(e/m,vec3(1.0),smoothstep(0.9,1.0,m/uShTop))*m2;");
    expect(FILM_FRAG).toContain("vec3 c=texture(tSrc,vUv).rgb+texture(tFix,vUv).rgb+texture(tBloom,vUv).rgb*uBloom");
  });
});

describe("LED screens: the light they throw", () => {
  it("patches cover the face: at most 16, areas add up, the right axis along the face", () => {
    const s = screen(), p = ledPatches(s);
    expect(p.length).toBeGreaterThan(1); expect(p.length).toBeLessThanOrEqual(SCREEN_PATCHES);
    expect(p.reduce((a, x) => a + x.areaM2, 0)).toBeCloseTo(32, 9);
    const S = screenFrame(s).S;
    for (const x of p) { expect(x.right[0]).toBeCloseTo(S.x, 9); expect(x.right[2]).toBeCloseTo(S.z, 9); expect(x.normal[0] * x.right[0] + x.normal[1] * x.right[1] + x.normal[2] * x.right[2]).toBeCloseTo(0, 9); }
    expect(p[0].halfW * 2 * p[0].halfH * 2).toBeCloseTo(p[0].areaM2, 9);
    const big = ledPatches(screen({ widthM: 40, heightM: 12 })); expect(big.length).toBeLessThanOrEqual(SCREEN_PATCHES);
  });
  it("a white patch lights as mediaSurfaces.screenIlluminanceAt (lux × 0.01), Lambertian, nothing behind", () => {
    const s = screen(), n = ledNumbers(s), patches = ledPatches(s), lights = patchLights(patches, n, n.level, () => [1, 1, 1], 0);
    const smp = patches.map((p) => ({ position: p.position, normal: { x: p.normal[0], y: p.normal[1], z: p.normal[2] }, areaM2: p.areaM2, nits: 1200 }));
    for (const P of [{ x: 25, y: 2, z: 3 }, { x: 12, y: 1, z: -14 }]) {
      // as LIGHT_FRAG: rgb · beam (cos about the patch normal) · cos at the surface / (d² + size²); the surface faces the patch
      let e = 0; for (const l of lights) { const dx = P.x - l.x, dy = P.y - l.y, dz = P.z - l.z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2); const cs = (l.dir[0] * dx + l.dir[1] * dy + l.dir[2] * dz) / d; if (cs > 0) e += (l.rgb[1] * cs) / (d2 + l.size * l.size); }
      expect(e).toBeCloseTo(screenIlluminanceAt(smp, P).lux * 0.01, 2);
    }
    expect(lights[0].rgb[0]).toBeCloseTo(1200 * 0.01 * patches[0].areaM2 * (1 / 5000 + (1 - 1 / 5000)), 9);
    expect(LIGHT_FRAG).toContain("if(vB.w>4.5) return max(cs,0.0);");
    expect(patchLights(patches, n, 0, () => [1, 1, 1])).toEqual([]);
  });
  it("near a patch it stays finite: d² + A/π, exact on a disk's axis, never above π·L (the Studio's form)", () => {
    const s = screen(), n = ledNumbers(s), [l] = patchLights(ledPatches(s), n, n.level, () => [1, 1, 1], 0), A = ledPatches(s)[0].areaM2;
    expect(l.size * l.size).toBeCloseTo(A / Math.PI, 12);
    const L = 1200 * 0.01, disk = (d) => Math.PI * L * (A / Math.PI) / (d * d + A / Math.PI);   // a Lambertian disk of radius √(A/π), on its axis
    for (const d of [0, 0.1, 0.5, 2, 10]) expect(l.rgb[1] / (d * d + l.size * l.size)).toBeCloseTo(disk(d), 9);
    expect(l.rgb[1] / (l.size * l.size)).toBeLessThanOrEqual(Math.PI * L * (1 + 1e-12));
    expect(LIGHT_FRAG).toContain("float h=sqrt(max(cc-b*b,0.0)+(vB.w>4.5?vD.w*vD.w:0.25))");
  });
  it("its colour is the content's mean over the patch, through the screen's gamma, white point and black level", () => {
    const solid = { px: new Float32Array(4 * 2 * 3).fill(0.5), w: 4, h: 2 }, tr = contentTransform(screen(), { fit: "stretch" }, { width: 4, height: 2 });
    expect(patchColor(solid, tr, { u: 0.5, v: 0.5 }, 0.5, 0.5)).toEqual([0.5, 0.5, 0.5]);
    // "fit" a square picture into a 2:1 face: the sides are black, a patch over the edge gets part of it
    const fit = contentTransform(screen(), { fit: "fit" }, { width: 4, height: 4 }), sq = { px: new Float32Array(4 * 4 * 3).fill(1), w: 4, h: 4 };
    expect(patchColor(sq, fit, { u: 0.05, v: 0.5 }, 0.1, 0.5)).toEqual([0, 0, 0]); expect(patchColor(sq, fit, { u: 0.5, v: 0.5 }, 0.1, 0.5)).toEqual([1, 1, 1]);
    const n = ledNumbers(screen({ gamma: 2.6, whitePointK: 3200, contrast: 1000 })), d = displayed([0.5, 0.5, 0.5], n);
    expect(d[0]).toBeCloseTo(0.001 + 0.999 * Math.pow(0.5, 2.6 / 2.2) * n.white[0], 12); expect(d[2]).toBeLessThan(d[0]);
    expect(linearHex("#ffffff")).toEqual([1, 1, 1]); expect(linearHex("#808080")[0]).toBeCloseTo(0.2158605, 6);
    const lp = linearPixels(new Uint8Array([255, 0, 128, 255]), 1, 1); expect(lp.px[0]).toBe(1); expect(lp.px[1]).toBe(0); expect(lp.px[2]).toBeCloseTo(0.2158605, 6);
  });
  it("the shader: type 5 marches its shadow toward a point spread over the patch, and keeps the projector's paths apart", () => {
    expect(LIGHT_FRAG).toContain("if(vB.w>4.5){");
    expect(LIGHT_FRAG).toContain("vec3 lc=vB.rgb; if(vB.w>3.5&&vB.w<4.5) lc*=picOf(-l,-1.0);");
    expect(LIGHT_FRAG).toContain("bool sm=vF.w>0.5, pic=vB.w>3.5&&vB.w<4.5;");
    expect(LIGHT_FRAG).toContain("for(int i=0;i<8;i++){ vec3 q=o+sl*ml*(float(i)+jit)/8.0;");
  });
});

describe("LED screens in the project", () => {
  it("come from engineering.media_surfaces (other entries left out), and give site models a floor", () => {
    const list = [{ id: "a", type: "led_screen", shape: "flat", widthM: 4, heightM: 2 }, { id: "b", type: "something_else" }];
    expect(ledScreensOf(list).map((s) => s.id)).toEqual(["a"]); expect(ledScreensOf(null)).toEqual([]);
    const sc = buildRenderScene({ fixtures: [], geometry: { type: "polygon", closed: true, points: square }, params: {}, poolType: "polygon", basins: [], source, hasModels: true, options: { leds: list } });
    expect(sc.leds.map((s) => s.id)).toEqual(["a"]); expect(sc.envMeshes.some((m) => m.name === "design ground")).toBe(true);
    const old = buildRenderScene({ fixtures: [], geometry: { type: "polygon", closed: true, points: square }, params: {}, poolType: "polygon", basins: [], source, hasModels: true, options: {} });
    expect(old.leds).toEqual([]); expect(old.envMeshes.some((m) => m.name === "design ground")).toBe(false);
  });
  it("the face geometry has what LED_VERT reads", () => {
    const g = screenGeometry(screen({ shape: "curved", curveDeg: -40 }));
    expect(g.face.uvPanels.length).toBe(g.face.uvs.length); expect(g.face.metres.length).toBe(g.face.uvs.length); expect(g.face.panelLengths.length * 2).toBe(g.face.uvs.length);
  });
});

describe("media library in the package", () => {
  const raw = {
    engineering: { media_library: [
      { id: "media:1111-aa", name: "Flag photo.png", kind: "image", mime: "image/png", width: 1200, height: 600 },
      { id: "media:2222-bb", name: "clip", mime: "video/webm", width: 640, height: 360, duration: 6 },
      { id: "media:3333-cc", name: "moved", kind: "image", mime: "image/jpeg" }] },
    assetManifest: { assets: [{ id: "media:3333-cc", role: "media", source: "library", locator: { mediaId: "media:3333-cc" }, packaged: "assets/elsewhere.jpg" }, { id: "x", role: "audio", packaged: "song.mp3" }] },
  };
  it("lists ids, kinds, sizes, and the package member of the bytes (the Studio's name, or the manifest's)", () => {
    const c = mediaCatalog(raw);
    expect([...c.keys()]).toEqual(["media:1111-aa", "media:2222-bb", "media:3333-cc"]);
    expect(c.get("media:1111-aa")).toMatchObject({ kind: "image", width: 1200, height: 600, duration: null, member: "assets/media_1111-aa--Flag_photo.png" });
    expect(c.get("media:1111-aa").member).toBe(packagedMemberName({ id: "media:1111-aa", name: "Flag photo.png" }));
    expect(c.get("media:2222-bb")).toMatchObject({ kind: "video", duration: 6, member: "assets/media_2222-bb--clip" });
    expect(c.get("media:3333-cc").member).toBe("assets/elsewhere.jpg");
    expect(packagedName("media:2222-bb", "clip")).toBe(packagedMemberName({ id: "media:2222-bb", name: "clip" }));
    expect(mediaCatalog(null).size).toBe(0);
  });
  it("the resolver knows the library's entries, and reports media whose bytes are not in the package", async () => {
    const warnings = [], r = createMediaResolver({ files: new Map([["project.aqua", new Uint8Array(1)]]), warnings, catalog: mediaCatalog(raw) });
    expect(r.info("media:2222-bb").duration).toBe(6); expect(r.info("nope")).toBeNull();
    expect(await r("media:1111-aa", 0)).toBeNull(); expect(await r("media:1111-aa", 1)).toBeNull();
    expect(warnings).toEqual(["Picture or video missing: media:1111-aa"]);
  });
});
