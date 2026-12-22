import { describe, it, expect } from "vitest";
import {
  normalizeScreen, screensOf, screenFrame, screenProfile, profileAt, screenGeometry, screenResolution, screenPower,
  screenLightSamples, screenIlluminanceAt, contentTransform, applyTransform, mediaTimeAt, contentAt, whiteRgb, viewFalloff,
  flatFromCorners, cornerFromClicks, foldingFromPoints, curvedFromPoints, cylinderFromClicks, polygonFromPoints, placeByStart,
  withKind, triangulate, toWorld, SCREEN_KINDS,
} from "../mediaSurfaces";

const scr = (o) => normalizeScreen({ id: "s1", origin: { x: 0, y: 0, z: 0 }, facingDeg: 90, ...o });
const close = (a, b, d = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(d);
const at = (arr, i) => ({ x: arr[i * 3], y: arr[i * 3 + 1], z: arr[i * 3 + 2] });
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;

/** Every triangle's winding agrees with its stored vertex normals (it faces where its normals point). */
function windingAgrees(mesh) {
  let bad = 0, total = 0;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => mesh.indices[i + k]);
    const g = cross(sub(at(mesh.positions, b), at(mesh.positions, a)), sub(at(mesh.positions, c), at(mesh.positions, a)));
    if (Math.hypot(g.x, g.y, g.z) < 1e-12) continue;
    total++;
    const n = at(mesh.normals, a);
    if (dot(g, n) <= 0) bad++;
  }
  return { bad, total };
}

describe("screens: data model", () => {
  it("fills every field and keeps numbers in range; drops what is not a screen", () => {
    const s = normalizeScreen({ id: "a", widthM: -4, pixelPitchMm: 0.1, brightnessNits: 99999, maxNits: 5000, content: { source: "media" }, cues: [{ atS: 5, pattern: "bars" }, { atS: "x" }] });
    expect(s).toMatchObject({ type: "led_screen", version: 1, shape: "flat", widthM: 0.2, pixelPitchMm: 0.9, brightnessNits: 5000, led: "cabinet" });
    expect(s.content.source).toBe("pattern");                      // media without a media id falls back
    expect(s.cues).toEqual([{ atS: 5, pattern: "bars" }]);
    expect(normalizeScreen({ shape: "flat" })).toBeNull();
    expect(screensOf([{ type: "led_screen", id: "x" }, { type: "flow", id: "y" }, null]).map((x) => x.id)).toEqual(["x"]);
  });

  it("a kind of screen brings its LED numbers, not its shape", () => {
    const s = withKind(scr({ shape: "corner", legAM: 3 }), "bars_p50");
    expect(s).toMatchObject({ shape: "corner", legAM: 3, led: "bars", pixelPitchMm: 50, barWidthMm: 60, barGapMm: 240, kind: "bars_p50" });
    for (const k of SCREEN_KINDS) expect(normalizeScreen({ id: "k", ...k }).led).toBe(k.led);
  });

  it("frame: facing 90° looks along +z with its right along +x; tilt and roll turn it", () => {
    let f = screenFrame(scr({}));
    close(f.N.z, 1); close(f.S.x, 1); close(f.T.y, 1);
    f = screenFrame(scr({ facingDeg: 0 }));
    close(f.N.x, 1); close(f.S.z, -1);
    f = screenFrame(scr({ tiltDeg: 30 }));
    close(f.N.y, 0.5); close(f.T.z, -0.5);                           // looks up, top leans back
    f = screenFrame(scr({ rollDeg: 90 }));
    close(f.S.y, 1); close(f.T.x, -1);                               // turned a quarter counter-clockwise
    const p = toWorld(screenFrame(scr({ origin: { x: 1, y: 2, z: 3 } })), 1, 2, 3);
    expect(p).toEqual({ x: 2, y: 4, z: 6 });
  });
});

describe("screens: shapes", () => {
  it("flat: centred on its origin, facing front", () => {
    const p = screenProfile(scr({ widthM: 10 }));
    close(p.length, 10); close(p.points[0].s, -5); close(p.points.at(-1).s, 5);
    for (const q of p.points) { close(q.w, 0); close(q.nw, 1); }
  });

  it("curved: its length is the width; convex ends fall back, concave come forward; the middle faces front", () => {
    const c = screenProfile(scr({ shape: "curved", widthM: 12, curveDeg: 60 }));
    close(c.length, 12, 1e-9);
    expect(c.points[0].w).toBeLessThan(-0.5); expect(c.points.at(-1).w).toBeLessThan(-0.5);
    const mid = profileAt(c, 6); close(mid.s, 0, 1e-3); close(mid.w, 0, 1e-3); close(mid.nw, 1, 1e-4);
    // The ends' normals are turned ±30° from the middle's.
    close(Math.atan2(c.points[0].ns, c.points[0].nw) * 180 / Math.PI, -30, 1e-6);
    close(Math.atan2(c.points.at(-1).ns, c.points.at(-1).nw) * 180 / Math.PI, 30, 1e-6);
    const v = screenProfile(scr({ shape: "curved", widthM: 12, curveDeg: -60 }));
    expect(v.points[0].w).toBeGreaterThan(0.5);
    // Radius 12 / (π/3): chord length 2 R sin 30°.
    const R = 12 / (Math.PI / 3);
    close(Math.hypot(c.points[0].s - c.points.at(-1).s, c.points[0].w - c.points.at(-1).w), 2 * R * Math.sin(Math.PI / 6), 1e-6);
  });

  it("corner wrap: flat – rounded corner – flat, the legs at the corner's angle", () => {
    const s = scr({ shape: "corner", legAM: 5, legBM: 3, cornerRadiusM: 1, cornerDeg: 90 });
    const p = screenProfile(s);
    close(p.length, 5 + Math.PI / 2 + 3, 1e-9);
    expect(p.panels.length).toBe(3);
    const a = p.points[0], b = p.points.at(-1);
    // The legs meet at a right angle: their normals are perpendicular.
    close(a.ns * b.ns + a.nw * b.nw, 0, 1e-9);
    // The geometry is one continuous face: uv runs 0 → 1 and the arc joins the legs without a gap.
    const g = screenGeometry(s);
    expect(Math.max(...g.face.uvs.filter((_, i) => i % 2 === 0))).toBeCloseTo(1, 9);
    const sharp = screenProfile(scr({ shape: "corner", legAM: 2, legBM: 2, cornerRadiusM: 0, cornerDeg: 90 }));
    close(sharp.length, 4, 1e-9);
  });

  it("folding: hinges at the fold angles, the content continuous across them", () => {
    const s = scr({ shape: "folding", panels: [{ widthM: 2 }, { widthM: 3, foldDeg: 40 }, { widthM: 2, foldDeg: -25 }] });
    const p = screenProfile(s);
    close(p.length, 7, 1e-9);
    const hinges = p.points.filter((q, i) => i && Math.abs(q.l - p.points[i - 1].l) < 1e-9);
    expect(hinges.length).toBe(2);
    for (const q of hinges) {
      const prev = p.points[p.points.indexOf(q) - 1];
      close(q.s, prev.s, 1e-9); close(q.w, prev.w, 1e-9);                 // same place
    }
    const ang = (q) => Math.atan2(q.ns, q.nw) * 180 / Math.PI;
    const i1 = p.points.indexOf(hinges[0]), i2 = p.points.indexOf(hinges[1]);
    close(ang(p.points[i1]) - ang(p.points[i1 - 1]), 40, 1e-9);           // convex: the normal turns with the travel
    close(ang(p.points[i2]) - ang(p.points[i2 - 1]), -25, 1e-9);
    // uv: the same u on both sides of each hinge, rising along the face; per panel 0 → 1 again.
    const g = screenGeometry(s), us = [];
    for (let i = 0; i < g.face.uvs.length; i += 4) us.push(g.face.uvs[i]);          // bottom vertex of each column
    for (let i = 1; i < us.length; i++) expect(us[i]).toBeGreaterThanOrEqual(us[i - 1]);
    close(us[i1], us[i1 - 1], 1e-12); close(us[i1], 2 / 7, 1e-12);
    const panelU = []; for (let i = 0; i < g.face.uvPanels.length; i += 4) panelU.push(g.face.uvPanels[i]);
    close(panelU[i1 - 1], 1, 1e-12); close(panelU[i1], 0, 1e-12);
    // A single fold of +30° brings the hinge toward the viewer: the ends lie behind it.
    const two = screenProfile(scr({ shape: "folding", panels: [{ widthM: 2 }, { widthM: 2, foldDeg: 30 }] }));
    close(two.points[1].s, 0, 1e-9); close(two.points[1].w, 0, 1e-9);
    expect(two.points[0].w).toBeLessThan(-0.2); expect(two.points.at(-1).w).toBeLessThan(-0.2);
    close(two.points[0].w, -Math.sin(15 * Math.PI / 180) * 2, 1e-9);
  });

  it("column wrap: a closed ring of the radius, axis behind the origin", () => {
    const s = scr({ shape: "cylinder", radiusM: 3, wrapDeg: 360, heightM: 5 });
    const p = screenProfile(s);
    close(p.length, 2 * Math.PI * 3, 1e-9);
    close(p.points[0].s, p.points.at(-1).s, 1e-9); close(p.points[0].w, p.points.at(-1).w, 1e-9);
    for (const q of p.points) close(Math.hypot(q.s, q.w + 3), 3, 1e-9);
    const half = screenProfile(scr({ shape: "cylinder", radiusM: 3, wrapDeg: 180 }));
    close(half.points[0].s, -3, 1e-9); close(half.points[0].w, -3, 1e-9);
  });

  it("free outline: triangulated, its size from the outline", () => {
    const s = scr({ shape: "polygon", outline: [{ s: -2, t: 0 }, { s: 2, t: 0 }, { s: 2, t: 3 }, { s: 0, t: 5 }, { s: -2, t: 3 }] });
    expect(s.heightM).toBe(5); expect(s.widthM).toBe(4);
    const g = screenGeometry(s);
    expect(g.face.indices.length).toBe(9);
    expect(screenResolution(s).areaM2).toBe(16);
    expect(triangulate([{ s: 0, t: 0 }, { s: 0, t: 1 }, { s: 1, t: 1 }, { s: 1, t: 0 }]).length).toBe(6);
  });

  it("every triangle of the face and the body faces where its normals point", () => {
    const shapes = [
      { shape: "flat" }, { shape: "curved", curveDeg: 90 }, { shape: "curved", curveDeg: -70 }, { shape: "corner", cornerDeg: 90 },
      { shape: "corner", cornerDeg: -90, cornerRadiusM: 0 }, { shape: "folding", panels: [{ widthM: 2 }, { widthM: 2, foldDeg: 50 }, { widthM: 2, foldDeg: -50 }] },
      { shape: "cylinder", wrapDeg: 270 }, { shape: "polygon", outline: [{ s: -1, t: 0 }, { s: 1, t: 0 }, { s: 0, t: 2 }] },
    ];
    for (const led of ["cabinet", "mesh", "bars"]) for (const sh of shapes) {
      const g = screenGeometry(scr({ ...sh, led, facingDeg: 37, tiltDeg: 10, frameMm: 40, mountOffsetM: 0.3 }));
      const f = windingAgrees(g.face), b = windingAgrees(g.body);
      expect(f.bad, `${led} ${sh.shape} face`).toBe(0); expect(f.total).toBeGreaterThan(0);
      expect(b.bad, `${led} ${sh.shape} body`).toBe(0); expect(b.total).toBeGreaterThan(0);
    }
  });
});

describe("screens: numbers", () => {
  it("resolution and cabinets from the pitch and the cabinet size", () => {
    const r = screenResolution(scr({ widthM: 10, heightM: 4, pixelPitchMm: 10, cabinetWMm: 960, cabinetHMm: 960 }));
    expect(r).toMatchObject({ pixelsWide: 1000, pixelsHigh: 400, pixels: 400000, cabinetsWide: 11, cabinetsHigh: 5, cabinets: 55, areaM2: 40 });
    const bars = screenResolution(scr({ widthM: 10, heightM: 20, led: "bars", barWidthMm: 60, barGapMm: 240, pixelPitchMm: 50 }));
    expect(bars).toMatchObject({ bars: 34, pixelsWide: 34, pixelsHigh: 400, coverage: 0.2 });
    expect(screenResolution(scr({ led: "mesh", transparency: 0.7 })).coverage).toBe(0.3);
  });

  it("power from the luminance: π · L · A / efficacy plus standby", () => {
    const p = screenPower(scr({ widthM: 10, heightM: 4, brightnessNits: 1200, maxNits: 6500, efficacyLmW: 28, led: "cabinet" }));
    expect(p.standbyW).toBe(1000);
    expect(p.atBrightnessW).toBe(Math.round(Math.PI * 1200 * 40 / 28 + 1000));
    expect(p.maxW).toBe(Math.round(Math.PI * 6500 * 40 / 28 + 1000));
    expect(p.maxWPerM2).toBeGreaterThan(700); expect(p.maxWPerM2).toBeLessThan(800);   // as a spec sheet says
    expect(p.typicalW).toBeLessThan(p.atBrightnessW); expect(p.weightKg).toBe(1280);
  });

  it("white point and viewing angle", () => {
    expect(whiteRgb(6500)).toEqual([1, 1, 1]);
    const warm = whiteRgb(3000); expect(warm[0]).toBe(1); expect(warm[2]).toBeLessThan(0.6);
    const s = scr({ viewingAngleHDeg: 140, viewingAngleVDeg: 120 });
    close(viewFalloff(s, 0, 0, 1), 1);
    const h = 70 * Math.PI / 180; close(viewFalloff(s, Math.sin(h), 0, Math.cos(h)), 0.5, 1e-9);
    const v = 60 * Math.PI / 180; close(viewFalloff(s, 0, Math.sin(v), Math.cos(v)), 0.5, 1e-9);
    expect(viewFalloff(s, 0, 0, -1)).toBe(0);
  });
});

describe("screens: light on the surroundings", () => {
  it("a grid of patches on the face, covering its area", () => {
    const s = scr({ widthM: 12, heightM: 6, brightnessNits: 1000 });
    const smp = screenLightSamples(s, { cellM: 2, max: 48 });
    expect(smp.length).toBe(18);
    close(smp.reduce((a, p) => a + p.areaM2, 0), 72, 1e-9);
    for (const p of smp) { close(p.normal.z, 1); close(p.position.z, 0); expect(p.nits).toBe(1000); }
    expect(screenLightSamples(s, { cellM: 0.5, max: 20 }).length).toBeLessThanOrEqual(20);
    // Curved: the patches follow the face.
    const c = scr({ shape: "cylinder", radiusM: 2, wrapDeg: 360 });
    for (const p of screenLightSamples(c, { cellM: 1 })) close(Math.hypot(p.position.x, p.position.z + 2), 2, 0.02);
    expect(screenLightSamples(scr({ on: false }))[0].nits).toBe(0);
  });

  it("a 1 m² patch of 1000 nits lights a wall 10 m in front of it with about 10 lx", () => {
    const smp = [{ position: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 0, z: 1 }, areaM2: 1, nits: 1000 }];
    close(screenIlluminanceAt(smp, { x: 0, y: 0, z: 10 }, { x: 0, y: 0, z: -1 }).lux, 10, 1e-9);
    expect(screenIlluminanceAt(smp, { x: 0, y: 0, z: -10 }, null).lux).toBe(0);       // behind it
    const rgb = screenIlluminanceAt([{ ...smp[0], rgbNits: [1000, 0, 0] }], { x: 0, y: 0, z: 10 }).rgb;
    expect(rgb[1]).toBe(0); close(rgb[0], 10, 1e-9);
  });
});

describe("screens: content", () => {
  const wide = scr({ widthM: 16, heightM: 4.5 });                    // 32:9
  it("fill covers the face (cropping), fit shows it all (black borders), stretch maps corner to corner", () => {
    const media = { width: 1920, height: 1080 };
    let t = contentTransform(wide, { fit: "fill" }, media);
    let a = applyTransform(t, 0, 0), b = applyTransform(t, 1, 1);
    close(a.u, 0); close(b.u, 1); close(a.v, 0.25); close(b.v, 0.75);
    t = contentTransform(wide, { fit: "fit" }, media);
    a = applyTransform(t, 0, 0); b = applyTransform(t, 1, 1);
    close(a.v, 0); close(b.v, 1); close(a.u, -0.5); close(b.u, 1.5);
    expect(t.repeat).toBe(false);
    t = contentTransform(wide, { fit: "stretch" }, media);
    expect(applyTransform(t, 0.25, 0.75)).toEqual({ u: 0.25, v: 0.75 });
  });

  it("crop shows one picture pixel per LED pixel; tile repeats; offset, scale and rotation move the picture", () => {
    let t = contentTransform(wide, { fit: "crop" }, { width: 800, height: 450 });   // P10: 8 × 4.5 m
    close(applyTransform(t, 0.25, 0).u, 0); close(applyTransform(t, 0.75, 1).u, 1);
    t = contentTransform(wide, { fit: "tile" }, { width: 450, height: 450 });
    expect(t.repeat).toBe(true); close(applyTransform(t, 1, 0).u - applyTransform(t, 0, 0).u, 16 / 4.5, 1e-9);
    t = contentTransform(wide, { fit: "stretch", offsetU: 0.25 }, null);
    close(applyTransform(t, 0.25, 0.5).u, 0);
    t = contentTransform(wide, { fit: "stretch", scale: 2 }, null);
    close(applyTransform(t, 1, 0.5).u, 0.75);
    t = contentTransform(scr({ widthM: 4, heightM: 4 }), { fit: "stretch", rotationDeg: 90 }, null);
    const r = applyTransform(t, 1, 0.5); close(r.u, 0.5); close(r.v, 0);              // the right edge shows the picture's bottom
    // Per panel: the box is one panel wide.
    t = contentTransform(scr({ shape: "folding", panels: [{ widthM: 2 }, { widthM: 2, foldDeg: 20 }], heightM: 2 }), { fit: "fill", span: "panel" }, { width: 100, height: 100 }, { panelM: 2 });
    close(applyTransform(t, 1, 1).u, 1); close(applyTransform(t, 0, 0).v, 0);
  });

  it("media time follows the show clock: start, speed, loop, in and out points", () => {
    const c = { startS: 10, speed: 1, loop: true, inS: 2, outS: 6 };
    expect(mediaTimeAt(c, 5, 30)).toEqual({ time: 2, visible: true, playing: false });
    expect(mediaTimeAt({ ...c, beforeStart: "black" }, 5, 30).visible).toBe(false);
    close(mediaTimeAt(c, 11, 30).time, 3); close(mediaTimeAt(c, 15, 30).time, 3);       // looped back
    expect(mediaTimeAt({ ...c, loop: false }, 30, 30)).toEqual({ time: 6, visible: true, playing: false });
    close(mediaTimeAt({ ...c, speed: 2, outS: null }, 12, 30).time, 6);
    close(mediaTimeAt({ startS: 0, inS: 0, outS: null, loop: true, speed: 1 }, 25, 10).time, 5);
    close(mediaTimeAt({ startS: 0, inS: 0, outS: null, loop: true, speed: 1 }, 25, null).time, 25);  // length not known yet
  });

  it("cues switch the content on the show clock", () => {
    const s = scr({ content: { source: "color", color: "#ff0000" }, cues: [{ atS: 20, source: "media", mediaId: "m2", fit: "fit" }, { atS: 10, pattern: "bars", source: "pattern" }] });
    expect(contentAt(s, 5)).toMatchObject({ cue: -1, content: { source: "color" } });
    expect(contentAt(s, 12).content).toMatchObject({ source: "pattern", pattern: "bars", startS: 10 });
    expect(contentAt(s, 25).content).toMatchObject({ source: "media", mediaId: "m2", fit: "fit", startS: 20, color: "#ff0000" });
  });
});

describe("screens: placing from clicks", () => {
  const wall = { x: 0, y: 0, z: 1 };                                  // a wall facing +z
  it("flat: two opposite corners on a wall", () => {
    const r = flatFromCorners({ x: -3, y: 2, z: 0, normal: wall }, { x: 5, y: 7, z: 0, normal: wall }, { gapM: 0.3 });
    expect(r).toMatchObject({ facingDeg: 90, tiltDeg: 0, widthM: 8, heightM: 5, origin: { x: 1, y: 2, z: 0.3 } });
    const level = flatFromCorners({ x: 0, y: 1, z: 0, normal: wall }, { x: 4, y: 1, z: 0, normal: wall }, { gapM: 0, defaultHeightM: 3 });
    expect(level.heightM).toBe(3);
    const back = flatFromCorners({ x: 5, y: 7, z: 0, normal: wall }, { x: -3, y: 2, z: 0, normal: wall }, { gapM: 0.3 });
    expect(back.origin).toEqual(r.origin);
  });

  it("corner wrap round an outside corner, clicked in either order", () => {
    // A building with corner at (0, 0): its front faces +z (x < 0), its side faces +x (z < 0).
    const a = { x: -6, y: 1, z: 0, normal: { x: 0, y: 0, z: 1 } }, b = { x: 0, y: 6, z: -4, normal: { x: 1, y: 0, z: 0 } };
    for (const [p, q] of [[a, b], [b, a]]) {
      const r = cornerFromClicks(p, q, { gapM: 0.5, radiusM: 1 });
      expect(r.cornerDeg).toBe(90); expect(r.heightM).toBe(5);
      close(r.legAM, 6 + 0.5 - 1, 1e-9); close(r.legBM, 4 + 0.5 - 1, 1e-9);
      const g = screenGeometry(normalizeScreen({ id: "c", ...r }));
      const first = at(g.face.positions, 0), last = at(g.face.positions, g.face.positions.length / 3 - 2);
      close(first.x, -6, 1e-3); close(first.z, 0.5, 1e-3); close(first.y, 1, 1e-6);   // origin kept to the mm
      close(last.x, 0.5, 1e-3); close(last.z, -4, 1e-3);
    }
    expect(cornerFromClicks({ ...a }, { ...a, x: 3 })).toBeNull();             // two faces in line: no corner
  });

  it("folding: the clicks become panels and folds, the face standing off the wall", () => {
    const pts = [{ x: 0, y: 0, z: 0, normal: { x: 0, y: 0, z: 1 } }, { x: 2, y: 0, z: 0, normal: { x: 0, y: 0, z: 1 } }, { x: 4, y: 0, z: -2, normal: { x: -0.7, y: 0, z: 0.7 } }];
    const r = foldingFromPoints(pts, { gapM: 0 });
    expect(r.panels.length).toBe(2);
    close(r.panels[0].widthM, 2, 1e-9); close(r.panels[1].widthM, Math.hypot(2, 2), 1e-3);
    expect(r.panels[1].foldDeg).toBe(45);                               // turning away from the viewer: convex
    const g = screenGeometry(normalizeScreen({ id: "f", shape: "folding", heightM: 2, ...r }));
    const first = at(g.face.positions, 0); close(first.x, 0, 1e-3); close(first.z, 0, 1e-3);
    // Clicked right to left: the same screen.
    const rev = foldingFromPoints([...pts].reverse(), { gapM: 0 });
    expect(rev.panels.map((p) => p.foldDeg)).toEqual(r.panels.map((p) => p.foldDeg));
    const off = foldingFromPoints(pts.slice(0, 2), { gapM: 0.4 });
    close(off.origin.z, 0.4, 1e-9);
  });

  it("curved: the circle through the start, a middle point and the end", () => {
    // Round tower of radius 10 about (0, −10): the facade bulges toward +z.
    const R = 10, p = (deg) => { const a = deg * Math.PI / 180; return { x: R * Math.sin(a), y: 0, z: -R + R * Math.cos(a), normal: { x: Math.sin(a), y: 0, z: Math.cos(a) } }; };
    const r = curvedFromPoints(p(-30), p(5), p(30), { gapM: 0.5 });
    close(r.curveDeg, 60, 1e-2); close(r.widthM, 10.5 * Math.PI / 3, 1e-2);
    close(r.origin.x, 0, 1e-3); close(r.origin.z, 0.5, 1e-3); close(r.facingDeg, 90, 1e-2);
    // The same arc seen from the other side (its front toward +z, the middle farthest away): concave.
    const concave = curvedFromPoints({ ...p(-30), z: -p(-30).z, normal: { x: 0, y: 0, z: 1 } }, { ...p(0), z: 0, normal: { x: 0, y: 0, z: 1 } }, { ...p(30), z: -p(30).z, normal: { x: 0, y: 0, z: 1 } }, { gapM: 0 });
    expect(concave.curveDeg).toBeLessThan(-50);
  });

  it("column wrap: two clicks give the axis and the radius", () => {
    const c = { x: 5, z: 5 }, R = 1.5;
    const on = (deg) => { const a = deg * Math.PI / 180; return { x: c.x + R * Math.cos(a), y: 2, z: c.z + R * Math.sin(a), normal: { x: Math.cos(a), y: 0, z: Math.sin(a) } }; };
    const r = cylinderFromClicks([on(90), on(200)], { gapM: 0.1 });
    close(r.radiusM, 1.6, 1e-3); close(r.axis.x, 5, 1e-3); close(r.axis.z, 5, 1e-3); close(r.facingDeg, 90, 1e-2);
    close(r.origin.z, 5 + 1.6, 1e-3); expect(r.origin.y).toBe(2);
    const one = cylinderFromClicks([on(0)], { gapM: 0, radiusM: 3 });
    close(one.axis.x, 5 + 1.5 - 3, 1e-9);
  });

  it("free outline: the corners in the facade's plane", () => {
    const pts = [{ x: 0, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }, { x: 4, y: 3, z: 0 }, { x: 2, y: 5, z: 0 }].map((p) => ({ ...p, normal: { x: 0, y: 0, z: 1 } }));
    const r = polygonFromPoints(pts, { gapM: 0.2 });
    expect(r.origin).toEqual({ x: 2, y: 0, z: 0.2 });
    expect(r.outline).toEqual([{ s: -2, t: 0 }, { s: 2, t: 0 }, { s: 2, t: 3 }, { s: 0, t: 5 }]);
  });

  it("placeByStart puts the face's left end where asked, running the given way", () => {
    const s = { shape: "curved", widthM: 8, curveDeg: 90, id: "x" };
    const pl = placeByStart(s, { x: 3, y: 1, z: -2 }, 0);
    const g = screenGeometry(normalizeScreen({ ...s, ...pl }));
    const p0 = at(g.face.positions, 0), p1 = at(g.face.positions, 2);
    close(p0.x, 3, 1e-3); close(p0.z, -2, 1e-3); close(p0.y, 1, 1e-3);
    expect(p1.x).toBeGreaterThan(p0.x); close(p1.z, p0.z, 0.05);
  });

  it("light samples of a free polygon lie inside it and share its area", () => {
    // An L-shaped outline (area 12 m² of a 4 × 4 bounding box).
    const outline = [{ s: -2, t: 0 }, { s: 2, t: 0 }, { s: 2, t: 2 }, { s: 0, t: 2 }, { s: 0, t: 4 }, { s: -2, t: 4 }];
    const smp = screenLightSamples({ shape: "polygon", outline, heightM: 4, origin: { x: 0, y: 0, z: 0 }, facingDeg: 90, brightnessNits: 800 }, { max: 16 });
    expect(smp.length).toBeGreaterThan(4); expect(smp.length).toBeLessThanOrEqual(16);
    for (const p of smp) expect(!(p.position.x > 0.01 && p.position.y > 2.01)).toBe(true);   // none in the cut-out corner
    close(smp.reduce((a, p) => a + p.areaM2, 0), 12, 1e-6);
  });
});
