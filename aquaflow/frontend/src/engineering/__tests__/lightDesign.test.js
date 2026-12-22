import { describe, it, expect } from "vitest";
import {
  LIGHT_KINDS, beamSolidAngle, peakCandela, aimBetween, aimVector, aimForKind, rightVector, emittersOf,
  illuminanceAt, beamFactor, cctToHex, hexToLinear, linearToHex, luxScale, falseColor, luxLegend, lightTotals,
  lightSpecOf, kindOfFixture, luxStats, judgeLux, LUX_TARGETS, MAX_LINEAR_PARTS,
} from "../lightDesign.js";

const white = (o) => ({ id: "L", x: 0, y: 0, z: 0, color: [1, 1, 1], level: 1, softness: 0.05, ...o });

describe("photometry", () => {
  it("peak candela follows flux over the beam's solid angle", () => {
    expect(beamSolidAngle(60)).toBeCloseTo(2 * Math.PI * (1 - Math.cos(Math.PI / 6)), 6);
    expect(peakCandela(2000, 40) / peakCandela(1000, 40)).toBeCloseTo(2, 6);
    expect(peakCandela(1000, 10)).toBeGreaterThan(peakCandela(1000, 40) * 10);
    // an oval beam is between its two round ones
    const oval = peakCandela(1000, 60, 20);
    expect(oval).toBeGreaterThan(peakCandela(1000, 60)); expect(oval).toBeLessThan(peakCandela(1000, 20));
  });

  it("inverse-square law and cosine on the axis of a beam", () => {
    const em = emittersOf(white({ lumens: 3000, beamDeg: 30, aimDeg: 180 }));        // 1 emitter pointing down
    expect(em).toHaveLength(1);
    const cd = em[0].cd;
    const e3 = illuminanceAt(em, { x: 0, y: -3, z: 0 }, { x: 0, y: 1, z: 0 }).lux;
    const e6 = illuminanceAt(em, { x: 0, y: -6, z: 0 }, { x: 0, y: 1, z: 0 }).lux;
    expect(e3).toBeCloseTo(cd / 9, 3);
    expect(e3 / e6).toBeCloseTo(4, 2);
    // the same point on a surface tilted 60° away gets half
    const tilted = illuminanceAt(em, { x: 0, y: -3, z: 0 }, { x: Math.sin(Math.PI / 3), y: Math.cos(Math.PI / 3), z: 0 }).lux;
    expect(tilted / e3).toBeCloseTo(0.5, 3);
    // the back of a surface and a point behind the light get nothing
    expect(illuminanceAt(em, { x: 0, y: -3, z: 0 }, { x: 0, y: -1, z: 0 }).lux).toBe(0);
    expect(illuminanceAt(em, { x: 0, y: 3, z: 0 }, null).lux).toBe(0);
  });

  it("the beam edge is half intensity, outside is dark, an oval beam is wider one way", () => {
    const [e] = emittersOf(white({ lumens: 1000, beamDeg: 40, aimDeg: 90, aimAzimuthDeg: 0 }));   // level, toward +x
    const at = (deg, axis) => { const a = deg * Math.PI / 180; return axis === "h" ? [Math.cos(a), 0, Math.sin(a)] : [Math.cos(a), Math.sin(a), 0]; };
    expect(beamFactor(e, [1, 0, 0])).toBe(1);
    expect(beamFactor(e, at(20, "h"))).toBeCloseTo(0.5, 2);
    expect(beamFactor(e, at(30, "h"))).toBe(0);
    const [o] = emittersOf(white({ lumens: 1000, beamDeg: 60, beam2Deg: 20, aimDeg: 90, aimAzimuthDeg: 0 }));
    expect(beamFactor(o, at(25, "h"))).toBeGreaterThan(0.5);   // inside the 60° width
    expect(beamFactor(o, at(25, "v"))).toBe(0);                // outside the 20° height
  });

  it("a linear bar is split along its length, its flux shared", () => {
    const parts = emittersOf(white({ lumens: 2000, beamDeg: 60, beam2Deg: 10, aimDeg: 0, aimAzimuthDeg: 0, lengthM: 2 }));
    expect(parts).toHaveLength(4);
    const xs = parts.map((p) => p.z);                         // right axis of an upward light at azimuth 0 is +z
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(1.5, 6);
    const one = emittersOf(white({ lumens: 2000, beamDeg: 60, beam2Deg: 10, aimDeg: 0 }))[0];
    expect(parts[0].cd * 4).toBeCloseTo(one.cd, 6);
    expect(emittersOf(white({ lumens: 1000, beamDeg: 30, lengthM: 30 }))).toHaveLength(MAX_LINEAR_PARTS);
  });

  it("dimmer and colour scale the light; an off light has no emitters", () => {
    const full = emittersOf(white({ lumens: 1000, beamDeg: 30 }))[0], half = emittersOf(white({ lumens: 1000, beamDeg: 30, level: 0.5 }))[0];
    expect(half.cd / full.cd).toBeCloseTo(0.5, 6);
    expect(emittersOf(white({ lumens: 1000, beamDeg: 30, level: 0 }))).toEqual([]);
    const red = emittersOf(white({ lumens: 1000, beamDeg: 30, color: "#ff0000" }))[0];
    expect(red.rgb[1]).toBe(0); expect(red.rgb[0]).toBeCloseTo(red.cd, 6);
  });

  it("a white of any temperature keeps the rated flux; a saturated colour gives its share", () => {
    const lum = (e) => e.rgb[0] * 0.2126 + e.rgb[1] * 0.7152 + e.rgb[2] * 0.0722;
    for (const k of [2700, 3000, 4000, 6500]) {
      const e = emittersOf(white({ lumens: 1000, beamDeg: 30, color: cctToHex(k) }))[0];
      expect(lum(e)).toBeCloseTo(e.cd, 3);
    }
    const blue = emittersOf(white({ lumens: 1000, beamDeg: 30, color: "#0000ff" }))[0];
    expect(lum(blue) / blue.cd).toBeCloseTo(0.0722, 3);
  });
});

describe("aim", () => {
  it("aim between two points matches the aim vector", () => {
    const a = aimBetween({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 });
    expect(a.aimDeg).toBeCloseTo(36.9, 1); expect(a.aimAzimuthDeg).toBe(0);
    const v = aimVector(a.aimDeg, a.aimAzimuthDeg);
    expect(v[0]).toBeCloseTo(0.6, 2); expect(v[1]).toBeCloseTo(0.8, 2);
    expect(aimBetween({ x: 0, y: 5, z: 0 }, { x: 0, y: 0, z: 0 }).aimDeg).toBe(180);
    expect(aimBetween({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 2 }).aimAzimuthDeg).toBe(90);
  });

  it("each kind starts with a sensible aim", () => {
    expect(aimForKind("uplight", { x: 0, y: 1, z: 0 }).aimDeg).toBe(0);
    expect(aimForKind("pole", { x: 0, y: 1, z: 0 }).aimDeg).toBe(180);
    const wall = aimForKind("flood", { x: 0, y: 0, z: -1 });
    expect(wall.aimDeg).toBe(70); expect(wall.aimAzimuthDeg).toBe(-90);
  });

  it("the right axis is horizontal and across the aim", () => {
    for (const [a, p] of [[0, 0], [45, 30], [170, -120]]) {
      const r = rightVector(a, p), d = aimVector(a, p);
      expect(r[1]).toBeCloseTo(0, 9);
      expect(r[0] * d[0] + r[1] * d[1] + r[2] * d[2]).toBeCloseTo(0, 9);
    }
  });
});

describe("colour and false colour", () => {
  it("colour temperature: warm is red-heavy, cool is blue-heavy", () => {
    const warm = hexToLinear(cctToHex(2700)), cool = hexToLinear(cctToHex(6500));
    expect(warm[0]).toBeGreaterThan(warm[2] * 2);
    expect(cool[2]).toBeGreaterThan(warm[2]);
    expect(linearToHex(hexToLinear("#80c0ff"))).toBe("#80c0ff");
  });

  it("the lux scale is logarithmic and the legend has rising colours", () => {
    expect(luxScale(1, 1000, 1)).toBe(0); expect(luxScale(1000, 1000, 1)).toBe(1);
    expect(luxScale(31.6, 1000, 1)).toBeCloseTo(0.5, 2);
    expect(falseColor(1)).toEqual([1, 1, 1]);
    const legend = luxLegend(500);
    expect(legend[0].lux).toBe(1); expect(legend.at(-1).lux).toBe(500);
    expect(legend.length).toBeLessThanOrEqual(9);
  });
});

describe("project numbers", () => {
  it("totals, spec and kind of fixtures", () => {
    const fx = [
      { type: "light_flood_light_rgbw_144w", engineering: { lumens: 12000, wattage: 144 } },
      { type: "light_uw_rgb_18w", engineering: { wattage: 18 } },
      { type: "nozzle_jet_3d", engineering: {} },
    ];
    expect(lightTotals(fx)).toEqual({ count: 2, watts: 162, lumens: 13080, lmPerW: 81 });
    expect(kindOfFixture(fx[0])).toBe("flood");
    expect(kindOfFixture({ type: "light_wall_washer_rgbw_72w" })).toBe("wallwasher");
    const s = lightSpecOf({ type: "light_linear_bar_rgbw_36w", engineering: { lightKind: "linear" } });
    expect(s).toMatchObject({ kind: "linear", beamDeg: 60, beam2Deg: 10, lengthM: 1, dimmer: 1 });
    expect(LIGHT_KINDS.every((k) => k.type.startsWith("light_") && k.lumens > 0)).toBe(true);
  });

  it("statistics and judging against a target", () => {
    expect(luxStats([10, 20, 30])).toEqual({ min: 10, avg: 20, max: 30, uniformity: 0.5 });
    const path = LUX_TARGETS.find((t) => t.key === "path");
    expect(judgeLux(2, path)).toBe("low"); expect(judgeLux(8, path)).toBe("ok"); expect(judgeLux(60, path)).toBe("high");
  });
});

describe("projector light spec", () => {
  it("a projector with no lumens set gets its kind's 20,000 lm and its lens rectangle", () => {
    const s = lightSpecOf({ id: "p", type: "light_video_projector_20k", x: 0, y: 0, engineering: { lightKind: "projector", throwRatio: 1.6, aspect: 2 } });
    expect(s.lumens).toBe(20000);
    expect(s.projector).toBe(true);
    expect(kindOfFixture({ type: "light_video_projector_20k" })).toBe("projector");
  });
});
