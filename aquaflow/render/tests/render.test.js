import { describe, expect, it } from "vitest";
import { createWavePatch } from "../src/engine/waves.js";
import { halton, shareBase, QUALITY } from "../src/engine/engine.js";
import { buildRenderScene, clipsOf, inside, outletsFor } from "../src/project.js";
import { CHUNK } from "../src/engine/waterShader.js";

const square = [{ x: -5, y: -5 }, { x: 5, y: -5 }, { x: 5, y: 5 }, { x: -5, y: 5 }];
const source = { level: () => 1, pan: () => 0, tilt: () => 0, roll: () => 0, color: () => null, fan: () => 90 };
const build = (fixtures, extra = {}) => buildRenderScene({ fixtures, geometry: { type: "polygon", closed: true, points: square }, params: {}, poolType: "polygon", basins: [], source, ...extra });

describe("waves", () => {
  it("has the asked slope, zero mean, and second moments that match the slopes", () => {
    const w = createWavePatch({ size: 10, wind: 3, rms: 0.1, seed: 2 }); w.update(3.7); const n = w.n * w.n; let m = 0, v = 0, worst = 0;
    for (let i = 0; i < n; i++) { const a = w.data[i * 4], b = w.data[i * 4 + 1]; m += a + b; v += a * a + b * b; worst = Math.max(worst, Math.abs(w.data[i * 4 + 2] - a * a), Math.abs(w.data[i * 4 + 3] - b * b)); }
    expect(Math.abs(m / n)).toBeLessThan(1e-3); expect(Math.sqrt(v / n)).toBeGreaterThan(0.06); expect(Math.sqrt(v / n)).toBeLessThan(0.16); expect(worst).toBeLessThan(1e-6);
  });
  it("depends only on the time, not on the way there", () => {
    const a = createWavePatch({ size: 10, wind: 3, rms: 0.1, seed: 2 }), b = createWavePatch({ size: 10, wind: 3, rms: 0.1, seed: 2 }); a.update(1); a.update(9); a.update(4); b.update(4); expect(Array.from(a.data)).toEqual(Array.from(b.data));
  });
});

describe("nozzles on an object", () => {
  it("a nozzle the Studio put on a sculpture starts at its height and leans the way it was aimed", () => {
    // what the Studio's water tool writes: the height as the fixture's z, the aim in engineering (degrees from vertical; plan direction from +x toward +y)
    const f = { id: "nozzle-1", type: "nozzle_straight_dn15", x: 13, y: 4, z: 2.18, groupId: "Sculpture jets", engineering: { placedOn: "object", support: "none", mountHeightM: 2.18, jetHeightM: 3, aimDeg: 45, aimAzimuthDeg: 90 } };
    const up = { ...f, id: "nozzle-2", x: 14, engineering: { ...f.engineering, aimDeg: 0, aimAzimuthDeg: 0 } };
    const jets = build([f, up]).jets, a = jets.find((j) => j.id === "nozzle-1"), b = jets.find((j) => j.id === "nozzle-2");
    expect(a.y).toBeCloseTo(2.24, 2); expect(a.H).toBeCloseTo(3);
    const o = outletsFor(a, 0, source); expect(o).toHaveLength(1); expect(o[0].th).toBeCloseTo(Math.PI / 4); expect(o[0].ph).toBeCloseTo(Math.PI / 2);
    expect(outletsFor(b, 0, source)[0].th).toBe(0);
  });
});

describe("sampling", () => {
  it("splits the lamps over the sub-frames without a rest, so the average is exact", () => { for (const q of Object.values(QUALITY)) { expect(q.sub % (q.share || 1)).toBe(0); expect(Math.ceil(q.sub / 2) % (q.share || 1)).toBe(0); } });   // the mirror runs on every second sub-frame
  it("gives a jet the same share while other jets start and stop within one halving", () => {
    expect(shareBase(100, 90)).toBe(100); expect(shareBase(100, 60)).toBe(100); expect(shareBase(100, 50)).toBe(50); expect(shareBase(100, 20)).toBe(25); expect(shareBase(100, 0)).toBe(0);
    for (let a = 1; a < 200; a++) expect(shareBase(100, a)).toBeGreaterThanOrEqual(a);
  });
  it("halton points fill the pixel", () => { const p = Array.from({ length: 64 }, (_, i) => halton(i + 1, 2)); expect(Math.min(...p)).toBeLessThan(0.02); expect(Math.max(...p)).toBeGreaterThan(0.98); });
  it("water is drawn in whole chunks", () => { expect(49152 % CHUNK).toBe(0); });
});

describe("scene", () => {
  const jet = { id: "j", type: "nozzle_straight_dn40", x: 1, y: 2, engineering: { jetHeightM: 9 } };
  it("a lamp belongs to its nozzle and jets and flames share one history table", () => {
    const s = build([jet, { id: "l", type: "light_uw_rgb_36w", x: 1, y: 2, engineering: { pairedNozzleId: "j" } }, { id: "f", type: "effect_flame_single", x: 0, y: 0, engineering: {} }]);
    expect(s.jets).toHaveLength(1); expect(s.jets[0]).toMatchObject({ H: 9, lamp: 0 }); expect(s.lamps[0].jet).toBe(0); expect(s.flames[0].row).toBe(1); expect(s.rows[s.flames[0].row].id).toBe("f");
  });
  it("a spot outside the water lights the site, an unpaired lamp in the pool stays a pool lamp", () => {
    const s = build([{ id: "s", type: "light_spot_50w", x: 20, y: 0, engineering: { aimTiltDeg: 0 } }, { id: "p", type: "light_uw_rgb_18w", x: 0, y: 0, engineering: {} }]);
    expect(s.spots.map((x) => x.id)).toEqual(["s"]); expect(s.spots[0].dir[1]).toBeCloseTo(1); expect(s.lamps.map((x) => x.id)).toEqual(["p"]);
  });
  it("a water screen is a screen, not a jet; hidden fixtures are left out", () => {
    const s = build([{ id: "w", type: "nozzle_water_screen", x: 0, y: 0, engineering: { jetHeightM: 12, screenWidthM: 24 } }, { ...jet, visible: false }]);
    expect(s.jets).toHaveLength(0); expect(s.screens[0]).toMatchObject({ width: 24, height: 12 });
  });
  it("a project without models gets its own site, one with models does not", () => { expect(build([jet]).envMeshes.length).toBeGreaterThan(2); expect(build([jet], { hasModels: true }).envMeshes).toHaveLength(0); });
  it("a ring nozzle is 30 separate arcs at equal angles", () => { const o = outletsFor({ kind: "ring", outlets: 1, aimTiltDeg: 36 }, 0, source); expect(o).toHaveLength(30); expect(o[1].ph - o[0].ph).toBeCloseTo((2 * Math.PI) / 30); expect(o[0].th).toBeCloseTo(0.628, 3); });
  it("finds points in a pool", () => { const p = square.map((q) => ({ x: q.x, z: q.y })); expect(inside(p, 0, 0)).toBe(true); expect(inside(p, 6, 0)).toBe(false); });
  it("turns timeline clips into show clips with an end", () => { expect(clipsOf([{ fixtureId: "a", type: "pump_speed", clips: [{ startTime: 1, duration: 2 }] }])[0]).toMatchObject({ fixtureId: "a", type: "pump_speed", start: 1, end: 3 }); });
});
