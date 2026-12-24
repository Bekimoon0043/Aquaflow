import { describe, it, expect } from "vitest";
import {
  normalizeElement, normalizeCue, normalizeFx, normalizeOutput, universeDestination, facadesOf, cuesOf, outputOf, facadeList, pixelsAlong, gridOrder, pixelLayout, pixelCount, lineLength,
  compileFacades, mappingOf, facadeFrame, cueWeight, fxMediaTime, fitUv, hash01, facadeGlowPatches, patchLinear,
  patchRuns, patchTable, autoPatch, patchCsv, compilePatch, packUniverses, pixelsPerUniverse,
  lineFromPoints, gridFromCorners, frameFromCorners, rectFromCorners, attachFacade, followFacade, moveFacade, facadeMediaAt, MAX_PIXELS,
} from "../ledFacade";

const N = [0, 0, 1];
const line = (o = {}) => normalizeElement({ id: "l1", shape: "line", points: [{ x: 0, y: 0, z: 0, n: N }, { x: 10, y: 0, z: 0, n: N }], pitchM: 1, ...o });
const grid = (o = {}) => normalizeElement({ id: "g1", shape: "grid", origin: { x: 0, y: 0, z: 0 }, s: [1, 0, 0], t: [0, 1, 0], widthM: 4, heightM: 3, pitchM: 1, pitchVM: 1, ...o });
const px = (rgb, i) => [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]].map((v) => Math.round(v * 1000) / 1000);

describe("layout", () => {
  it("puts pixels along a line at the pitch, centred", () => {
    expect(pixelsAlong(10, 1)).toEqual({ n: 10, pitch: 1, first: 0.5 });
    expect(pixelsAlong(10.4, 1).n).toBe(10);
    expect(pixelsAlong(10.4, 1).first).toBeCloseTo(0.7);
    expect(pixelsAlong(10, 1, 4)).toEqual({ n: 4, pitch: 2.5, first: 1.25 });
    const lay = pixelLayout(line());
    expect(lay.count).toBe(10);
    expect([...lay.positions.slice(0, 6)]).toEqual([0.5, 0, 0, 1.5, 0, 0]);
    expect(lay.x[9]).toBeCloseTo(9.5); expect(lay.W).toBe(10); expect(lay.H).toBe(0);
    expect([...lay.normals.slice(0, 3)]).toEqual([0, 0, 1]);
  });
  it("follows a polyline round its corners, and closes it", () => {
    const pts = [{ x: 0, y: 0, z: 0, n: N }, { x: 4, y: 0, z: 0, n: N }, { x: 4, y: 3, z: 0, n: N }, { x: 0, y: 3, z: 0, n: N }];
    const open = normalizeElement({ id: "a", shape: "line", points: pts, pitchM: 1 });
    expect(lineLength(open)).toBe(11); expect(pixelCount(open)).toBe(11);
    const closed = normalizeElement({ id: "a", shape: "line", points: pts, pitchM: 1, closed: true });
    expect(lineLength(closed)).toBe(14);
    const lay = pixelLayout(closed);
    expect(lay.count).toBe(14);
    expect([...lay.positions.slice(4 * 3, 4 * 3 + 3)].map((v) => +v.toFixed(3))).toEqual([4, 0.5, 0]);   // 4.5 m along: 0.5 m up the second side
    expect([...lay.positions.slice(13 * 3, 13 * 3 + 3)].map((v) => +v.toFixed(3))).toEqual([0, 0.5, 0]);  // the closing side
  });
  it("takes an exact pixel count, and reverses the data direction", () => {
    const lay = pixelLayout(line({ count: 4, reverse: true }));
    expect(lay.count).toBe(4);
    expect(lay.positions[0]).toBeCloseTo(8.75);      // pixel 1 is at the far end
    expect(lay.positions[9]).toBeCloseTo(1.25);
    expect(lay.x[0]).toBeCloseTo(8.75);              // its place along the strip stays geometric
  });
  it("wires a grid by rows or columns, snake or not, from any corner", () => {
    expect([...gridOrder(3, 2, { wiring: "rows", snake: false, start: "bl" })]).toEqual([0, 1, 2, 3, 4, 5]);
    expect([...gridOrder(3, 2, { wiring: "rows", snake: true, start: "bl" })]).toEqual([0, 1, 2, 5, 4, 3]);
    expect([...gridOrder(3, 2, { wiring: "rows", snake: true, start: "tr" })]).toEqual([5, 4, 3, 0, 1, 2]);
    expect([...gridOrder(3, 2, { wiring: "columns", snake: true, start: "bl" })]).toEqual([0, 3, 4, 1, 2, 5]);
    expect([...gridOrder(3, 2, { wiring: "columns", snake: false, start: "br" })]).toEqual([2, 5, 1, 4, 0, 3]);
    for (const wiring of ["rows", "columns"]) for (const snake of [true, false]) for (const start of ["bl", "br", "tl", "tr"]) {
      expect(new Set(gridOrder(7, 5, { wiring, snake, start })).size).toBe(35);
    }
  });
  it("lays a grid out in its plane, in data order", () => {
    const lay = pixelLayout(grid({ snake: true }));
    expect([lay.cols, lay.rows, lay.count]).toEqual([4, 3, 12]);
    expect([...lay.positions.slice(0, 3)]).toEqual([0.5, 0.5, 0]);
    expect([...lay.positions.slice(4 * 3, 4 * 3 + 3)]).toEqual([3.5, 1.5, 0]);      // second row runs back
    expect([lay.x[4], lay.y[4]]).toEqual([3.5, 1.5]);
    const tilted = pixelLayout(grid({ origin: { x: 5, y: 2, z: 1 }, s: [0, 0, -1], t: [0, 1, 0] }));
    expect([...tilted.positions.slice(0, 3)]).toEqual([5, 2.5, 0.5]);
    expect([...tilted.normals.slice(0, 3)].map((v) => v + 0)).toEqual([1, 0, 0]);                      // s × t
  });
  it("keeps to the pixel limits", () => {
    const big = grid({ widthM: 100, heightM: 100, pitchM: 0.01, pitchVM: 0.01 });
    expect(pixelLayout(big, 5000).count).toBeLessThanOrEqual(5000);
    const m = compileFacades([big, line()], { maxPixels: 2000 });
    expect(m.count).toBeLessThanOrEqual(2000); expect(m.cut).toBe(true);
    expect(MAX_PIXELS).toBeGreaterThanOrEqual(50000);
  });
});

describe("normalising and the list", () => {
  it("rejects what is not an element and fills the rest", () => {
    expect(normalizeElement(null)).toBe(null);
    expect(normalizeElement({ id: "x", shape: "line", points: [{ x: 0, y: 0, z: 0 }] })).toBe(null);
    const e = line({ pixel: "rgbw", patch: { order: "grbw", universe: 3, address: 600, perUniverse: 900 } });
    expect(e.patch).toMatchObject({ order: "GRBW", universe: 3, address: 512, perUniverse: 128 });
    expect(line({ patch: { order: "RGBW" } }).patch.order).toBe("RGB");
    expect(normalizeFx({ effect: "media" }).effect).toBe("solid");
    expect(normalizeCue({ id: "c", targets: ["a", "a", "group:North"] }).targets).toEqual(["a", "group:North"]);
  });
  it("splits a list into elements, cues and output and puts it together again, unknown entries kept", () => {
    const list = [line(), { id: "c2", type: "facade_cue", startS: 5 }, { id: "c1", type: "facade_cue", startS: 1 }, { type: "facade_output", protocol: "sacn", host: "10.0.0.5" }, { id: "x", type: "from_the_future", a: 1 }];
    expect(facadesOf(list).map((e) => e.id)).toEqual(["l1"]);
    expect(cuesOf(list).map((c) => c.id)).toEqual(["c1", "c2"]);
    expect(outputOf(list)).toMatchObject({ protocol: "sacn", host: "10.0.0.5", fps: 40 });
    const again = facadeList(list);
    expect(again.find((m) => m.type === "from_the_future")).toEqual({ id: "x", type: "from_the_future", a: 1 });
    expect(JSON.parse(JSON.stringify(facadeList(again)))).toEqual(JSON.parse(JSON.stringify(again)));    // stable: saving and opening changes nothing
    expect(facadesOf(undefined)).toEqual([]); expect(compileFacades([]).count).toBe(0);
  });
});

describe("the frame", () => {
  const frame = (els, t, o) => facadeFrame(compileFacades(els), t, o);
  it("solid, off and an element switched off", () => {
    expect(px(frame([line({ content: { effect: "solid", color: "#ff8000", brightness: 0.5 } })], 0), 3)).toEqual([0.5, 0.251, 0]);
    expect(px(frame([line({ content: { effect: "off" } })], 0), 3)).toEqual([0, 0, 0]);
    expect(px(frame([line({ on: false })], 0), 3)).toEqual([0, 0, 0]);
  });
  it("gradient along the line and across a grid, in any direction", () => {
    const g = frame([line({ content: { effect: "gradient", color: "#ff0000", color2: "#0000ff", speed: 0 } })], 0);
    expect(px(g, 0)).toEqual([0.95, 0, 0.05]); expect(px(g, 9)).toEqual([0.05, 0, 0.95]);
    const back = frame([line({ content: { effect: "gradient", color: "#ff0000", color2: "#0000ff", speed: 0, directionDeg: 180 } })], 0);
    expect(px(back, 9)).toEqual([0.95, 0, 0.05]);
    const up = compileFacades([grid({ snake: false, content: { effect: "gradient", color: "#ffffff", color2: "#000000", speed: 0, directionDeg: 90 } })]);
    const f = facadeFrame(up, 0);
    expect(px(f, 0)[0]).toBeCloseTo(1 - 0.5 / 3, 2); expect(px(f, 8)[0]).toBeCloseTo(1 - 2.5 / 3, 2);    // bottom row bright, top row dark
    expect(px(f, 0)).toEqual(px(f, 3));                                                                     // the same along a row
  });
  it("chase: a lit run with a tail that moves with the speed", () => {
    const el = line({ content: { effect: "chase", color: "#ffffff", color2: "#000000", speed: 1, widthM: 2, gapM: 0 } });
    const at = (t) => [...Array(10)].map((_, i) => px(frame([el], t), i)[0]);
    expect(at(3)).toEqual([0, 0.25, 0.75, 0, 0, 0, 0, 0, 0, 0]);         // head at 3 m: pixels at 2.5 (bright) and 1.5 (tail)
    expect(at(5)).toEqual([0, 0, 0, 0.25, 0.75, 0, 0, 0, 0, 0]);         // 2 s later 2 m on
    const rep = line({ content: { effect: "chase", speed: 1, widthM: 1, gapM: 3 } });
    const r = [...Array(10)].map((_, i) => px(frame([rep], 0.75), i)[0] > 0);
    expect(r).toEqual([true, false, false, false, true, false, false, false, true, false]);                  // every 4 m
  });
  it("wave, rainbow, wipe, breathing", () => {
    const wave = frame([line({ content: { effect: "wave", color: "#ffffff", color2: "#000000", speed: 0, widthM: 4 } })], 0);
    expect(px(wave, 0)[0]).toBeCloseTo(0.5 + 0.5 * Math.cos((2 * Math.PI * 0.5) / 4), 3);
    expect(px(wave, 2)[0]).toBeCloseTo(0.5 + 0.5 * Math.cos((2 * Math.PI * 2.5) / 4), 3);
    const rb = frame([line({ content: { effect: "rainbow", speed: 0, widthM: 10 } })], 0);
    expect(px(rb, 0)).toEqual([1, 0.3, 0]); expect(px(rb, 5)).toEqual([0, 0.7, 1]);
    const wipe = (t) => [...Array(10)].map((_, i) => px(frame([line({ content: { effect: "wipe", color: "#00ff00", color2: "#000000", speed: 2 } })], t), i)[1]);
    expect(wipe(0)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(wipe(1.3)).toEqual([1, 1, 1, 0, 0, 0, 0, 0, 0, 0]);
    expect(wipe(9)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
    const br = (t) => px(frame([line({ content: { effect: "breathe", color: "#ffffff", color2: "#000000", speed: 0.5 } })], t), 0)[0];
    expect([br(0), br(1), br(2)]).toEqual([0, 1, 0]);
  });
  it("sparkle lights about its density of the pixels, differently in time, and repeats exactly", () => {
    const el = normalizeElement({ id: "s", shape: "line", points: [{ x: 0, y: 0, z: 0, n: N }, { x: 400, y: 0, z: 0, n: N }], pitchM: 0.1, content: { effect: "sparkle", speed: 3, density: 0.2 } });
    const m = compileFacades([el]), a = facadeFrame(m, 12.34), b = facadeFrame(m, 12.34), c = facadeFrame(m, 13.9);
    expect(m.count).toBe(4000);
    let lit = 0, differ = 0;
    for (let i = 0; i < m.count; i++) { if (a[i * 3] > 0) lit++; if ((a[i * 3] > 0) !== (c[i * 3] > 0)) differ++; }
    expect(lit / m.count).toBeGreaterThan(0.14); expect(lit / m.count).toBeLessThan(0.26);
    expect(differ).toBeGreaterThan(400);
    expect([...a]).toEqual([...b]);                              // the same time, the same frame: no clock, no random numbers
    expect(hash01(5, 9)).toBe(hash01(5, 9));
  });
  it("mixes a cue in by its fades and takes it away after its time", () => {
    const cue = normalizeCue({ id: "c", startS: 10, durationS: 4, fadeInS: 1, fadeOutS: 2, content: { effect: "solid", color: "#0000ff" } });
    expect([9.9, 10, 10.5, 11, 12, 13, 14].map((t) => cueWeight(cue, t))).toEqual([0, 0, 0.5, 1, 1, 0.5, 0]);
    const els = [line({ content: { effect: "solid", color: "#ff0000" } }), cue];
    expect(px(frame(els, 9), 0)).toEqual([1, 0, 0]);
    expect(px(frame(els, 10.5), 0)).toEqual([0.5, 0, 0.5]);
    expect(px(frame(els, 12), 0)).toEqual([0, 0, 1]);
    expect(px(frame(els, 20), 0)).toEqual([1, 0, 0]);
    expect(cueWeight(normalizeCue({ id: "e", startS: 2, durationS: 0, fadeInS: 0, fadeOutS: 5 }), 9999)).toBe(1);        // no end: no fade out
  });
  it("a cue covers only its targets, by id or by group; a later cue covers an earlier one", () => {
    const a = line({ id: "a", group: "North" }), b = line({ id: "b", group: "South", points: [{ x: 0, y: 5, z: 0, n: N }, { x: 10, y: 5, z: 0, n: N }] });
    const red = { id: "c1", type: "facade_cue", targets: ["group:North"], startS: 0, durationS: 0, fadeInS: 0, fadeOutS: 0, content: { effect: "solid", color: "#ff0000" } };
    const blue = { id: "c2", type: "facade_cue", targets: ["a", "b"], startS: 5, durationS: 0, fadeInS: 0, fadeOutS: 0, content: { effect: "solid", color: "#0000ff" } };
    const m = compileFacades([a, b, blue, red]);
    expect(px(facadeFrame(m, 1), 0)).toEqual([1, 0, 0]); expect(px(facadeFrame(m, 1), 10)).toEqual([1, 1, 1]);
    expect(px(facadeFrame(m, 6), 0)).toEqual([0, 0, 1]); expect(px(facadeFrame(m, 6), 10)).toEqual([0, 0, 1]);
  });
  it("runs a cue's clock from its start, across the group or along each element", () => {
    const a = line({ id: "a" }), b = line({ id: "b", points: [{ x: 10, y: 0, z: 0, n: N }, { x: 20, y: 0, z: 0, n: N }] });
    const wipe = (space) => ({ id: "w", type: "facade_cue", targets: "all", space, startS: 100, durationS: 0, fadeInS: 0, fadeOutS: 0, content: { effect: "wipe", color: "#ffffff", color2: "#000000", speed: 1 } });
    const lit = (space, t) => { const m = compileFacades([a, b, wipe(space)]), f = facadeFrame(m, t); return [...Array(20)].map((_, i) => (f[i * 3] > 0 ? 1 : 0)).join(""); };
    expect(lit("group", 103)).toBe("11110000000000000000");        // one wipe over both strips: 3 m of the 19 m between the first and the last pixel
    expect(lit("group", 113)).toBe("11111111111111000000");
    expect(lit("each", 103)).toBe("11100000001110000000");         // each strip its own wipe
  });
  it("maps a group onto its wall: the box of its pixels, right and up as seen from the front", () => {
    // a wall facing +x: seen from the front, right is −z
    const g1 = grid({ id: "a", origin: { x: 2, y: 1, z: 0 }, s: [0, 0, -1], t: [0, 1, 0], widthM: 4, heightM: 2 });
    const g2 = grid({ id: "b", origin: { x: 2, y: 4, z: -6 }, s: [0, 0, -1], t: [0, 1, 0], widthM: 4, heightM: 2 });
    const m = compileFacades([g1, g2]), map = mappingOf(m, [0, 1]);
    expect(map.n.map((v) => Math.round(v))).toEqual([1, 0, 0]); expect(map.s.map((v) => Math.round(v))).toEqual([0, 0, -1]);
    expect(map.W).toBeCloseTo(9); expect(map.H).toBeCloseTo(4);
    expect([map.x.get(0)[0], map.y.get(0)[0]]).toEqual([0, 0]);
    expect(map.x.get(1)[0]).toBeCloseTo(6); expect(map.y.get(1)[0]).toBeCloseTo(3);
    expect(map.origin.map((v) => +v.toFixed(3))).toEqual([2, 1.5, -0.5]);
  });
  it("pixel-maps a picture over a group: every pixel takes the picture's colour at its place", () => {
    // a 2 × 2 picture: top row red, green; bottom row blue, white
    const pic = { w: 2, h: 2, data: new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]) };
    const media = { info: () => ({ width: 2, height: 2, duration: null }), sample: (id) => (id === "media:p" ? pic : null) };
    const g = grid({ widthM: 4, heightM: 4, pitchM: 1, pitchVM: 1, snake: false, content: { effect: "media", mediaId: "media:p", fit: "stretch" } });
    const f = facadeFrame(compileFacades([g]), 0, { media });
    expect(px(f, 0)).toEqual([0, 0, 1]); expect(px(f, 3)).toEqual([1, 1, 1]);             // bottom row: blue … white
    expect(px(f, 12)).toEqual([1, 0, 0]); expect(px(f, 15)).toEqual([0, 1, 0]);           // top row: red … green
    expect(px(f, 5)).toEqual([0.375, 0.25, 0.75]);                                        // between the four
    // over a group of two strips: the upper strip shows the top of the picture, the lower its bottom
    const top = line({ id: "t", points: [{ x: 0, y: 4, z: 0, n: N }, { x: 4, y: 4, z: 0, n: N }] }), bot = line({ id: "b", points: [{ x: 0, y: 0, z: 0, n: N }, { x: 4, y: 0, z: 0, n: N }] });
    const cue = { id: "c", type: "facade_cue", targets: "all", space: "group", startS: 0, durationS: 0, fadeInS: 0, fadeOutS: 0, content: { effect: "media", mediaId: "media:p", fit: "stretch" } };
    const m = facadeFrame(compileFacades([top, bot, cue]), 3, { media });
    expect(px(m, 0)).toEqual([1, 0, 0]); expect(px(m, 3)).toEqual([0, 1, 0]); expect(px(m, 4)).toEqual([0, 0, 1]); expect(px(m, 7)).toEqual([1, 1, 1]);
    expect(px(facadeFrame(compileFacades([g]), 0, {}), 0)).toEqual([0, 0, 0]);          // no picture: black, not a crash
  });
  it("fits a picture: stretch, fill (cropped), fit (black borders), offset and scale", () => {
    expect(fitUv({ fit: "stretch", scale: 1 }, 0.25, 0.75, 2, 1)).toEqual([0.25, 0.75]);
    expect(fitUv({ fit: "fill", scale: 1 }, 0, 0.5, 1, 2)).toEqual([0.25, 0.5]);          // a wide picture on a square: the sides are cut
    expect(fitUv({ fit: "fit", scale: 1 }, 0.5, 0, 1, 2)).toBe(null);                     // … or it gets borders above and below
    expect(fitUv({ fit: "fit", scale: 1 }, 0.5, 0.5, 1, 2)).toEqual([0.5, 0.5]);
    expect(fitUv({ fit: "stretch", scale: 2, offsetU: 0.25 }, 0.75, 0.5, 1, 1)).toEqual([0.5, 0.5]);
  });
  it("plays a video on the cue's clock: speed, loop, in point", () => {
    expect(fxMediaTime({ mediaSpeed: 1, loop: true, inS: 0 }, 13, 10)).toBeCloseTo(3);
    expect(fxMediaTime({ mediaSpeed: 1, loop: false, inS: 0 }, 13, 10)).toBe(10);
    expect(fxMediaTime({ mediaSpeed: 2, loop: true, inS: 2 }, 3, 10)).toBeCloseTo(8);
    expect(fxMediaTime({ mediaSpeed: 1, loop: true, inS: 0 }, 5, null)).toBe(5);
    const g = grid({ content: { effect: "media", mediaId: "media:v" } });
    const cue = { id: "c", type: "facade_cue", startS: 20, durationS: 10, content: { effect: "media", mediaId: "media:w", mediaSpeed: 1 } };
    const info = () => ({ duration: 8 });
    expect(facadeMediaAt([g, cue], 5, info)).toEqual([{ mediaId: "media:v", timeS: 5 }]);
    expect(facadeMediaAt([g, cue], 23, info)).toEqual([{ mediaId: "media:v", timeS: 7 }, { mediaId: "media:w", timeS: 3 }]);
  });
  it("a single-colour pixel carries its level in its own colour", () => {
    const f = frame([line({ pixel: "mono", color: "#ffcc80", content: { effect: "solid", color: "#808080" } })], 0);
    expect(px(f, 0)).toEqual([0.502, 0.402, 0.252]);
  });
  it("50 000 pixels in a few milliseconds", () => {
    const big = grid({ widthM: 25, heightM: 20, pitchM: 0.1, pitchVM: 0.1, content: { effect: "rainbow" } });
    const cue = { id: "c", type: "facade_cue", targets: "all", space: "group", startS: 0, durationS: 0, content: { effect: "chase", speed: 3 } };
    const m = compileFacades([big, cue]);
    expect(m.count).toBe(50000);
    const out = new Float32Array(m.count * 3), t0 = performance.now();
    for (let i = 0; i < 10; i++) facadeFrame(m, i * 0.033, { out });
    expect((performance.now() - t0) / 10).toBeLessThan(60);
  });
});

describe("the light it throws", () => {
  it("gathers pixels into patches: dots look out of the wall, washers stand back and look at it", () => {
    const m = compileFacades([line({ cd: 5, content: { effect: "solid", color: "#ff0000" } }), grid({ id: "g", beam: "wash", cd: 10 })]);
    const p = facadeGlowPatches(m, { maxTotal: 8 });
    expect(p.length).toBeGreaterThan(1); expect(p.length).toBeLessThanOrEqual(10);
    const dots = p.filter((q) => !q.wash), wash = p.filter((q) => q.wash);
    expect(dots.reduce((s, q) => s + q.n, 0)).toBe(10); expect(dots.reduce((s, q) => s + q.cd, 0)).toBe(50);
    expect(dots[0].normal).toEqual([0, 0, 1]);
    expect(wash[0].normal).toEqual([-0, -0, -1]); expect(wash[0].position.z).toBeGreaterThan(0.29);
    expect(wash.reduce((s, q) => s + q.cd, 0)).toBe(120);
    const c = patchLinear(dots[0], facadeFrame(m, 0));
    expect(c.map((v) => +v.toFixed(3))).toEqual([1, 0, 0]);
    expect(facadeGlowPatches(compileFacades([line({ on: false })]))).toEqual([]);
  });
});

describe("patch", () => {
  it("rolls a string over into the next universes: 170 RGB, 128 RGBW, 512 single colour", () => {
    const rgb = line({ count: 400, patch: { universe: 1, address: 1 } });
    expect(pixelsPerUniverse(rgb)).toBe(170);
    expect(patchRuns(rgb, 400)).toEqual([
      { first: 1, last: 170, universe: 1, address: 1, channels: 510 }, { first: 171, last: 340, universe: 2, address: 1, channels: 510 }, { first: 341, last: 400, universe: 3, address: 1, channels: 180 }]);
    expect(patchRuns(line({ pixel: "rgbw", patch: { universe: 5, address: 1 } }), 300).map((r) => [r.first, r.last, r.universe])).toEqual([[1, 128, 5], [129, 256, 6], [257, 300, 7]]);
    expect(patchRuns(line({ pixel: "mono", patch: { universe: 1 } }), 600).map((r) => r.channels)).toEqual([512, 88]);
    // from a start address: the first universe takes what still fits whole, the rest go on from address 1
    expect(patchRuns(line({ patch: { universe: 2, address: 500 } }), 10)).toEqual([{ first: 1, last: 4, universe: 2, address: 500, channels: 12 }, { first: 5, last: 10, universe: 3, address: 1, channels: 18 }]);
    expect(patchRuns(line({ patch: { universe: 1, perUniverse: 150 } }), 400).map((r) => r.last)).toEqual([150, 300, 400]);
    expect(patchRuns(line({ patch: { universe: 0 } }), 10)).toEqual([]);
  });
  it("auto-patches element after element, each from a new universe or packed", () => {
    const a = line({ id: "a", count: 200 }), b = line({ id: "b", count: 100, pixel: "rgbw" }), c = line({ id: "c", count: 50 });
    const own = autoPatch([a, b, c], { fromUniverse: 10 });
    expect(own.map((e) => [e.patch.universe, e.patch.address])).toEqual([[10, 1], [12, 1], [13, 1]]);
    const packed = autoPatch([a, b, c], { fromUniverse: 1, pack: true });
    expect(packed.map((e) => [e.patch.universe, e.patch.address])).toEqual([[1, 1], [2, 91], [2, 491]]);  // c starts straight after b; its pixels that do not fit go on in universe 3
    const t = patchTable(packed);
    expect(t.problems).toEqual([]);
    expect(t.rows.map((r) => [r.element, r.string, r.first, r.last, r.universe, r.address, r.lastAddress])).toEqual([
      ["Line", 1, 1, 170, 1, 1, 510], ["Line", 2, 171, 200, 2, 1, 90], ["Line", 1, 1, 100, 2, 91, 490], ["Line", 1, 1, 7, 2, 491, 511], ["Line", 2, 8, 50, 3, 1, 129]]);
    expect(t.universes).toEqual([1, 2, 3]); expect(t.channels).toBe(600 + 400 + 150);
  });
  it("reports elements that share channels or are not patched, and writes the table as CSV", () => {
    const a = line({ id: "a", name: "Roof", patch: { universe: 1, address: 1 } }), b = line({ id: "b", name: "Door", patch: { universe: 1, address: 10 } }), c = line({ id: "c", name: "Sign" });
    const t = patchTable([a, b, c, { type: "facade_output", host: "10.0.0.20" }]);
    expect(t.problems).toEqual(["Door and Roof share channels in universe 1.", "Sign: not patched."]);
    const other = patchTable([a, { ...b, patch: { ...b.patch, host: "10.0.0.21" } }]);
    expect(other.problems).toEqual([]);                           // the same universe on another controller is another cable
    const csv = patchCsv(t.rows).split("\r\n");
    expect(csv[0]).toBe("Element,Group,String,First pixel,Last pixel,Pixels,Universe,Art-Net universe,Start address,Last address,Channels,Colour order,Controller IP");
    expect(csv[1]).toBe("Roof,,1,1,10,10,1,0,1,30,30,RGB,10.0.0.20");
    expect(patchCsv([{ element: 'A "big", one', group: "", string: 1 }]).split("\r\n")[1].startsWith('"A ""big"", one"')).toBe(true);
  });
  it("packs a frame into universes: addresses, colour order, RGBW, single colour, gamma and limit", () => {
    const a = line({ id: "a", count: 3, patch: { universe: 2, address: 11, order: "GRB" }, content: { effect: "solid", color: "#ff8040" } });
    const w = line({ id: "w", count: 2, pixel: "rgbw", patch: { universe: 2, address: 101, order: "WRGB" }, content: { effect: "solid", color: "#ff8040" } });
    const mono = line({ id: "m", count: 2, pixel: "mono", patch: { universe: 3, address: 1 }, content: { effect: "solid", color: "#ff8040" } });
    const dim = line({ id: "d", count: 1, patch: { universe: 3, address: 20, gamma: 2, limit: 0.5 }, content: { effect: "solid", color: "#ff8000" } });
    const list = [a, w, mono, dim], m = compileFacades(list), plan = compilePatch(m, list), buf = packUniverses(plan, facadeFrame(m, 0));
    expect(plan.universes).toEqual([{ universe: 2, host: "" }, { universe: 3, host: "" }]);
    expect(buf.length).toBe(1024);
    expect([...buf.slice(10, 19)]).toEqual([128, 255, 64, 128, 255, 64, 128, 255, 64]);       // G R B at address 11
    expect([...buf.slice(0, 10)]).toEqual(Array(10).fill(0));
    expect([...buf.slice(100, 108)]).toEqual([64, 191, 64, 0, 64, 191, 64, 0]);                // W R G B: white 64 taken out of the colour
    expect([...buf.slice(512, 514)]).toEqual([255, 255]);                                      // single colour: the highest channel
    expect([...buf.slice(512 + 19, 512 + 22)]).toEqual([128, 32, 0]);                          // limit 0.5, gamma 2: 255·1²·0.5, 255·0.502²·0.5
  });
  it("puts a long string through the universes exactly, and a controller's universes together", () => {
    const long = line({ id: "x", count: 400, patch: { universe: 7, address: 1, host: "10.0.0.9" }, content: { effect: "gradient", color: "#ffffff", color2: "#000000", speed: 0 } });
    const near = line({ id: "y", count: 2, patch: { universe: 1, address: 1 } });
    const list = [long, near, { type: "facade_output", host: "10.0.0.5" }], m = compileFacades(list), plan = compilePatch(m, list);
    expect(plan.universes).toEqual([{ universe: 1, host: "10.0.0.5" }, { universe: 7, host: "10.0.0.9" }, { universe: 8, host: "10.0.0.9" }, { universe: 9, host: "10.0.0.9" }]);
    const rgb = facadeFrame(m, 0), buf = packUniverses(plan, rgb);
    const want = (i) => Math.round(rgb[i * 3] * 255);
    expect(buf[512 + 0]).toBe(want(0)); expect(buf[512 + 169 * 3 + 2]).toBe(want(169));
    expect([buf[512 + 510], buf[512 + 511]]).toEqual([0, 0]);                                  // 170 × 3 = 510: the last two channels stay empty
    expect(buf[1024 + 0]).toBe(want(170)); expect(buf[1536 + 59 * 3]).toBe(want(399));
    expect(buf[0]).toBe(255);
  });
});

describe("from clicks", () => {
  it("a line stands off the surface it was clicked on", () => {
    const l = lineFromPoints([{ x: 0, y: 1, z: 5, normal: { x: 0, y: 0, z: 1 } }, { x: 4, y: 1, z: 5, normal: { x: 0, y: 0, z: 1 } }], { standoffM: 0.1 });
    expect(l.points.map((p) => [p.x, p.y, p.z])).toEqual([[0, 1, 5.1], [4, 1, 5.1]]);
    expect(lineFromPoints([{ x: 0, y: 0, z: 0 }])).toBe(null);
    expect(lineFromPoints([{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }]).points[0]).toMatchObject({ y: 0.05, n: [0, 1, 0] });   // on the ground: up
  });
  it("a grid and an outline between two corners on a wall, whichever corners were clicked", () => {
    const n = { x: 1, y: 0, z: 0 };                                    // a wall facing +x: right is −z
    const g = gridFromCorners({ x: 3, y: 5, z: -4, normal: n }, { x: 3, y: 1, z: 2, normal: n }, { standoffM: 0.1 });
    expect(g).toMatchObject({ origin: { x: 3.1, y: 1, z: 2 }, widthM: 6, heightM: 4 });
    expect(g.s.map((v) => Math.round(v))).toEqual([0, 0, -1]); expect(g.t.map((v) => Math.round(v))).toEqual([0, 1, 0]);
    const f = frameFromCorners({ x: 3, y: 1, z: 2, normal: n }, { x: 3, y: 5, z: -4, normal: n }, { standoffM: 0 });
    expect(f.closed).toBe(true);
    expect(f.points.map((p) => [p.x, p.y, p.z])).toEqual([[3, 1, 2], [3, 1, -4], [3, 5, -4], [3, 5, 2]]);
    expect(gridFromCorners({ x: 0, y: 0, z: 0, normal: n }, { x: 0, y: 0, z: 3, normal: n })).toBe(null);              // no height: not a rectangle
    const roof = rectFromCorners({ x: 0, y: 9, z: 0, normal: { x: 0, y: 1, z: 0 }, view: { x: 0, y: 0.5, z: 1 } }, { x: 4, y: 9, z: -3, normal: { x: 0, y: 1, z: 0 } });
    expect([roof.widthM, roof.heightM]).toEqual([4, 3]); expect(roof.origin.y).toBeCloseTo(9.05);
  });
});

describe("on a building", () => {
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  const moved = [1, 0, 0, 5, 0, 1, 0, 0, 0, 0, 1, -2];
  const turned = [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0];             // a quarter turn about y
  it("goes with a model that moved or turned, and stays when nothing moved", () => {
    const l = line(); l.attachedTo = attachFacade(l, "m1", I);
    expect(followFacade(l, I)).toBe(null);
    const a = followFacade(l, moved);
    expect(a.points.map((p) => [p.x, p.y, p.z])).toEqual([[5, 0, -2], [15, 0, -2]]);
    expect(followFacade(a, moved)).toBe(null);
    const g = grid(); g.attachedTo = attachFacade(g, "m1", I);
    const t = followFacade(g, turned);
    expect(t.s.map((v) => Math.round(v))).toEqual([0, 0, -1]); expect(t.t).toEqual([0, 1, 0]);
    expect([...pixelLayout(normalizeElement(t)).normals.slice(0, 3)].map((v) => Math.round(v) + 0)).toEqual([1, 0, 0]);
  });
  it("grows with a model scaled alike on all axes", () => {
    const g = grid(); g.attachedTo = attachFacade(g, "m1", I);
    const big = followFacade(g, [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0]);
    expect([big.widthM, big.heightM]).toEqual([8, 6]);
    const l = line(); l.attachedTo = attachFacade(l, "m1", I);
    expect(followFacade(l, [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0]).points[1].x).toBe(20);
  });
  it("keeps its own move: its place on the model is taken again", () => {
    const l = line(); l.attachedTo = attachFacade(l, "m1", I);
    const own = { ...moveFacade(l, { y: 3 }), attachedTo: l.attachedTo };
    const again = followFacade(own, I);
    expect(again.points[0].y).toBe(3);
    expect(again.attachedTo.local.points[0].y).toBe(3);
    expect(followFacade(again, I)).toBe(null);
    expect(followFacade(again, moved).points[0]).toMatchObject({ x: 5, y: 3, z: -2 });
  });
});

describe("USB-DMX cables in the output", () => {
  it("keeps at most four cables, one universe each, and writes nothing when there is none", () => {
    expect(normalizeOutput({})).toEqual({ id: "facade-output", type: "facade_output", protocol: "artnet", host: "", fps: 40, bind: "" });
    const out = normalizeOutput({ usb: [{ universe: 2, port: " COM5 ", type: "pro" }, { universe: 2, port: "COM6" }, { universe: 3, port: "/dev/ttyUSB0" }, { universe: 4, port: "a;b" }, { universe: 5 }, { universe: 6, port: "COM8", type: "x" }, { universe: 7, port: "COM9" }] });
    expect(out.usb).toEqual([{ universe: 2, port: "COM5", type: "pro" }, { universe: 3, port: "/dev/ttyUSB0", type: "auto" }, { universe: 5, port: "", type: "auto" }, { universe: 6, port: "COM8", type: "auto" }]);
    expect(universeDestination(out, 2, "10.0.0.5")).toBe("usb:COM5");
    expect(universeDestination(out, 5, "10.0.0.5")).toBe("10.0.0.5");        // no port yet: still the network
    expect(universeDestination({ host: "10.0.0.9" }, 1)).toBe("10.0.0.9");
  });
  it("shows the cable in the patch table and finds two elements on the same cable", () => {
    const a = line({ id: "a", name: "Sign", patch: { universe: 1, address: 1, host: "10.0.0.5" } }), b = line({ id: "b", name: "Door", patch: { universe: 1, address: 1, host: "10.0.0.6" } });
    const usb = { type: "facade_output", usb: [{ universe: 1, port: "COM5" }] };
    const t = patchTable([a, b, usb]);
    expect(t.rows.map((r) => r.host)).toEqual(["USB COM5", "USB COM5"]);
    expect(t.problems).toEqual(["Door and Sign share channels in universe 1."]);      // one cable: the two controllers no longer keep them apart
    expect(patchTable([a, b]).problems).toEqual([]);
    const m = compileFacades([a, b, usb]);
    expect(compilePatch(m, [a, b, usb]).universes).toEqual([{ universe: 1, host: "usb:COM5" }]);
  });
});
