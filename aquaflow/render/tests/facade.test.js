import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RENDER_PER_CD } from "../src/project.js";
import { pixelLook, facadeData, facadeLights, mediaSource, createFacade, FACADE_RENDER_PER_CD, FACADE_PATCHES, FACADE_FAR_MAX, FACADE_WASH_SEEN, FACADE_MEDIA_PX, FACADE_VERT, FACADE_FRAG } from "../src/facade.js";
import { normalizeElement, normalizeCue, facadeFrame, compileFacades } from "@af/engineering/ledFacade.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const grid = (o = {}) => normalizeElement({ id: "g", type: "led_facade", name: "Wall", shape: "grid", origin: { x: 0, y: 2, z: 5 }, s: [1, 0, 0], t: [0, 1, 0], widthM: 4, heightM: 2, pitchM: 0.5, pitchVM: 0.5,
  cd: 5, dotMm: 30, content: { effect: "solid", color: "#ff0000" }, ...o });
const line = (o = {}) => normalizeElement({ id: "l", type: "led_facade", name: "Strip", shape: "line", points: [{ x: 0, y: 6, z: 5, n: [0, 0, 1] }, { x: 4, y: 6, z: 5, n: [0, 0, 1] }], pitchM: 0.25,
  cd: 10, dotMm: 20, content: { effect: "solid", color: "#ffffff" }, ...o });

describe("LED facade in Render: how a pixel is drawn", () => {
  it("uses the design lights' units: 1 cd → 0.01", () => { expect(FACADE_RENDER_PER_CD).toBe(RENDER_PER_CD); });
  it("a pixel's luminance is its candela over the lit dot; a wall of pixels far away stays under the film's white", () => {
    const p = pixelLook(grid());
    expect(p.r).toBeCloseTo(0.015, 12);
    expect(p.level).toBeCloseTo((5 / (Math.PI * 0.015 ** 2)) * 0.01, 9);              // 7074 cd/m² → 70.7
    // drawn: the same flux held to FACADE_FAR_MAX over the pixel's cell (pitch × pitch)
    expect(p.drawn).toBeCloseTo(p.level, 9);                                           // 5 cd on a 500 mm pitch: 20 cd/m² far away, as it is
    const dense = pixelLook(grid({ pitchM: 0.1, pitchVM: 0.1 }));                      // 5 cd on a 100 mm pitch: 500 cd/m² far away
    expect(dense.drawn * Math.PI * dense.r ** 2).toBeCloseTo(FACADE_FAR_MAX * 0.1 * 0.1, 9);
    expect(dense.level).toBeCloseTo(p.level, 9);                                       // the glare and the light keep the true value
    // a dim pixel on a wide pitch is drawn as it is
    const dim = pixelLook(grid({ cd: 0.01, pitchM: 1, pitchVM: 1 }));
    expect(dim.drawn).toBeCloseTo(dim.level, 12);
    expect(pixelLook(grid({ on: false })).level).toBe(0);
    expect(pixelLook(grid({ beam: "wash" })).level).toBeCloseTo(p.level * FACADE_WASH_SEEN, 9);
  });
});

describe("LED facade in Render: the scene's data", () => {
  it("a project without a facade has none: nothing is made, drawn or lit", () => {
    expect(facadeData(undefined)).toBeNull();
    expect(facadeData([])).toBeNull();
    expect(facadeData([normalizeCue({ id: "c", type: "facade_cue", targets: "all", content: { effect: "solid" } })])).toBeNull();      // cues without pixels
    expect(createFacade({})).toBeNull();
    expect(createFacade({ facades: [] })).toBeNull();
  });
  it("every pixel gets its dot radius, drawn level and true level; the patches cover all pixels", () => {
    const d = facadeData([grid(), line()]);
    expect(d.model.count).toBe(8 * 4 + 16);
    expect(d.look.length).toBe(d.model.count * 3);
    expect(d.look[0]).toBeCloseTo(0.015, 6); expect(d.look[2]).toBeCloseTo(pixelLook(grid()).level, 3);
    const first = d.model.elements[1].start;
    expect(d.look[first * 3]).toBeCloseTo(0.01, 6); expect(d.look[first * 3 + 2]).toBeCloseTo(pixelLook(line()).level, 2);
    expect(d.patches.length).toBeGreaterThan(1); expect(d.patches.length).toBeLessThanOrEqual(FACADE_PATCHES);
    expect(d.patches.reduce((a, p) => a + p.n, 0)).toBe(d.model.count);
  });
});

describe("LED facade in Render: the light it throws", () => {
  it("a patch is a light of its pixels' candela × 0.01 in the colour they show now, out of the wall", () => {
    const d = facadeData([grid()]);
    facadeFrame(d.model, 0, { out: d.colors });
    const L = facadeLights(d);
    expect(L.length).toBe(d.patches.length);
    const total = L.reduce((a, l) => a + l.rgb[0], 0);
    expect(total).toBeCloseTo(32 * 5 * 0.01, 6);                                       // 32 red pixels of 5 cd
    for (const l of L) { expect(l.rgb[1]).toBe(0); expect(l.rgb[2]).toBe(0); expect(l.dir).toEqual([0, 0, 1]); expect(l.z).toBeGreaterThan(5); expect(l.size).toBeGreaterThan(0); expect(l.range).toBeGreaterThanOrEqual(2); }
    // dark pixels throw nothing
    const off = facadeData([grid({ content: { effect: "off" } })]);
    facadeFrame(off.model, 0, { out: off.colors });
    expect(facadeLights(off)).toEqual([]);
  });
  it("half brightness in the picture is a fifth of the light (the colours are sRGB)", () => {
    const d = facadeData([grid({ content: { effect: "solid", color: "#808080" } })]);
    facadeFrame(d.model, 0, { out: d.colors });
    const total = facadeLights(d).reduce((a, l) => a + l.rgb[0], 0);
    expect(total / (32 * 5 * 0.01)).toBeCloseTo(0.2158, 3);
  });
  it("a wall-washer's light goes into the wall, from in front of it", () => {
    const d = facadeData([line({ beam: "wash", cd: 60 })]);
    facadeFrame(d.model, 0, { out: d.colors });
    const L = facadeLights(d);
    expect(L.length).toBeGreaterThan(0);
    for (const l of L) { expect(l.dir[2]).toBeCloseTo(-1, 6); expect(l.z).toBeGreaterThan(5.2); }
  });
});

describe("LED facade in Render: pictures and videos", () => {
  const pic = { width: 64, height: 32 };                                               // a drawable (an ImageBitmap in the app)
  const draw = (src, w, h) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y * w + x) * 4; d[k] = x < w / 2 ? 255 : 0; d[k + 2] = x < w / 2 ? 0 : 255; d[k + 3] = 255; } return d; };
  const asked = [];
  const mediaFor = Object.assign(async (id, t) => { asked.push([id, t]); return id === "m1" ? pic : null; }, { info: (id) => (id === "m1" ? { id, kind: "image", width: 64, height: 32, duration: null } : null) });

  it("the picture is read once into a small copy and mapped over the element: left half red, right half blue", async () => {
    const list = [grid({ content: { effect: "media", mediaId: "m1", fit: "stretch" } })];
    const m = mediaSource(mediaFor, { draw }), model = compileFacades(list);
    expect(m.sample("m1")).toBeNull();
    expect(await m.prepare(list, 2)).toBe(1);
    const got = m.sample("m1");
    expect([got.w, got.h]).toEqual([64, 32]);
    expect(Math.max(got.w, got.h)).toBeLessThanOrEqual(FACADE_MEDIA_PX);
    const c = facadeFrame(model, 2, { media: m });
    // pixel 0 is the bottom-left of the grid: red; the last of the first row: blue
    expect([c[0], c[1], c[2]]).toEqual([1, 0, 0]);
    expect([c[7 * 3], c[7 * 3 + 1], c[7 * 3 + 2]]).toEqual([0, 0, 1]);
    expect(await m.prepare(list, 3)).toBe(0);                                          // a still picture is not read again
    // a missing picture: dark, no error
    const gone = [grid({ content: { effect: "media", mediaId: "nope" } })];
    await m.prepare(gone, 0);
    expect(Math.max(...facadeFrame(compileFacades(gone), 0, { media: m }))).toBe(0);
  });
  it("a video is asked for at its own time on the show clock (the cue's start, in point and speed)", async () => {
    asked.length = 0;
    const list = [grid(), normalizeCue({ id: "c", type: "facade_cue", targets: "all", startS: 10, durationS: 20, content: { effect: "media", mediaId: "m1", inS: 1, mediaSpeed: 2 } })];
    const m = mediaSource(mediaFor, { draw });
    await m.prepare(list, 5);
    expect(asked).toEqual([]);                                                         // before the cue: nothing to read
    await m.prepare(list, 13);
    expect(asked).toEqual([["m1", 1 + 3 * 2]]);
  });
});

describe("LED facade in Render: the engine draws and lights it", () => {
  const engine = fs.readFileSync(path.join(here, "../src/engine/engine.js"), "utf8"), project = fs.readFileSync(path.join(here, "../src/project.js"), "utf8");
  it("the shaders: mirrored with the pool, hidden behind nearer things, added to the picture", () => {
    expect(FACADE_VERT).toMatch(/uMirror>0\.5/); expect(FACADE_VERT).toMatch(/2\.0\*uMH-w\.y/);
    expect(FACADE_FRAG).toMatch(/texelFetch\(tPos,ivec2\(gl_FragCoord\.xy\),0\)\.w-vW/);
    expect(FACADE_FRAG).toMatch(/outC=vec4\(c,0\.0\)/);
  });
  it("the engine makes it for a scene, takes its colours at the frame's time, puts its patches as type 5 lights and draws it before the water", () => {
    expect(engine).toMatch(/this\.facade = createFacade\(sc\)/);
    expect(engine).toMatch(/this\.maxLights \+= this\.facade\.maxLights/);
    expect(engine).toMatch(/if \(this\.facade\) await this\.facade\.update\(t\);/);
    expect(engine).toMatch(/for \(const p of this\.facade\.lights\(\)\) put\(p\.x, p\.y, p\.z, p\.range, p\.rgb\[0\], p\.rgb\[1\], p\.rgb\[2\], 5,/);
    const draw = engine.indexOf("this.facade.draw(this, set, vp, cam, mirror)"), water = engine.indexOf("const w = this.water.u; set4(w);"), lights = engine.indexOf("this._draw(this.lightPass, set.hdr);");
    expect(draw).toBeGreaterThan(lights); expect(water).toBeGreaterThan(draw);
    expect(project).toMatch(/scene\.facades = \[raw\?\.engineering\?\.led_facades, eng\.ledFacades\]/);
  });
});
