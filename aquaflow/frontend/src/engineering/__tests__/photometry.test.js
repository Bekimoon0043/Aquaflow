import { describe, it, expect } from "vitest";
import { parsePhotometry, parseIES, parseLDT, profileOf, profileFactor, candelaToward, fluxOf, polarCurve, compactPhotometry, validPhotometry, photometryKey, PROFILE_NG, PROFILE_NC } from "../photometry";
import { emittersOf, illuminanceAt, lightSpecOf, isDesignLight } from "../lightDesign";

const DEG = Math.PI / 180;
const range = (a, b, s) => { const o = []; for (let x = a; x <= b + 1e-9; x += s) o.push(Math.round(x * 100) / 100); return o; };

/** A rotationally symmetric downlight I(γ) = I0 cosⁿγ (γ < 90°) as an IES LM-63 file. */
function iesCosine(n = 1, I0 = 1000, { multiplier = 1, h = [0], tilt = "NONE" } = {}) {
  const v = range(0, 180, 2.5);
  const row = v.map((g) => (g < 90 ? I0 * Math.cos(g * DEG) ** n : 0) / multiplier);
  return ["IESNA:LM-63-2002", "[MANUFAC] Test Lights", "[LUMCAT] DL-1", `TILT=${tilt}`,
    ...(tilt === "INCLUDE" ? ["1", "2", "0 90", "1 1"] : []),
    `1 -1 ${multiplier} ${v.length} ${h.length} 1 2 0 0 0`, "1 1 20",
    v.join(" "), h.join(" "), ...h.map(() => row.map((x) => x.toFixed(3)).join(" "))].join("\r\n");
}

describe("IES files", () => {
  it("read a downlight: candela, flux and beam angle as the formula says", () => {
    const ph = parsePhotometry(iesCosine(1), "dl.ies");
    expect(ph.format).toBe("IES"); expect(ph.type).toBe("C"); expect(ph.name).toBe("Test Lights · DL-1"); expect(ph.watts).toBe(20);
    expect(candelaToward(ph, 0, 0, 1)).toBeCloseTo(1000, 3);
    // Lambertian: Φ = π · I0; beam (50 %) = 120°
    expect(fluxOf(ph)).toBeCloseTo(Math.PI * 1000, -1);
    const prof = profileOf(ph);
    expect(prof.peakCd).toBeCloseTo(1000, 3);
    expect(prof.beamDeg).toBeCloseTo(120, 0);
    expect(prof.grid).toHaveLength((PROFILE_NC + 1) * PROFILE_NG);
    // no light above the horizon
    expect(candelaToward(ph, 0, Math.sin(100 * DEG), Math.cos(100 * DEG))).toBe(0);
  });

  it("applies the multiplier and reads TILT=INCLUDE", () => {
    const ph = parseIES(iesCosine(1, 1000, { multiplier: 2, tilt: "INCLUDE" }));
    expect(candelaToward(ph, 0, 0, 1)).toBeCloseTo(1000, 2);
  });

  it("a narrow spot keeps its beam in the profile (fine steps near the axis)", () => {
    const n = Math.log(0.5) / Math.log(Math.cos(4 * DEG));        // 50 % at 4° → 8° beam
    const prof = profileOf(parseIES(iesCosine(n, 50000)));
    expect(prof.beamDeg).toBeCloseTo(8, 0);
    const at = (g) => profileFactor(prof, Math.sin(g * DEG), 0, Math.cos(g * DEG));
    expect(at(0)).toBeCloseTo(1, 3); expect(at(4)).toBeCloseTo(0.5, 1); expect(at(12)).toBeLessThan(0.02);
  });

  it("quadrant-symmetric files are mirrored round the circle", () => {
    // more light in C 0° than in C 90°
    const v = range(0, 90, 5), h = [0, 45, 90];
    const rows = h.map((c) => v.map((g) => (1000 + 500 * Math.cos(2 * c * DEG)) * Math.cos(g * DEG)));
    const text = ["IESNA:LM-63-1995", "TILT=NONE", `1 -1 1 ${v.length} ${h.length} 1 2 0 0 0`, "1 1 10", v.join(" "), h.join(" "), ...rows.map((r) => r.join(" "))].join("\n");
    const ph = parseIES(text), s = Math.sin(30 * DEG), c = Math.cos(30 * DEG);
    const toward = (C) => candelaToward(ph, s * Math.cos(C * DEG), s * Math.sin(C * DEG), c);
    expect(toward(0)).toBeCloseTo(1500 * c, 3); expect(toward(180)).toBeCloseTo(1500 * c, 3);
    expect(toward(90)).toBeCloseTo(500 * c, 3); expect(toward(270)).toBeCloseTo(500 * c, 3);
    expect(toward(135)).toBeCloseTo(toward(45), 6);
  });

  it("type B (floodlight) files: H across the beam, V up and down", () => {
    const v = range(-90, 90, 5), h = range(-90, 90, 5);
    const rows = h.map((H) => v.map((V) => (Math.abs(H) <= 20 && Math.abs(V) <= 10 ? 8000 : 0)));
    const text = ["IESNA:LM-63-2002", "TILT=NONE", `1 -1 1 ${v.length} ${h.length} 2 2 0 0 0`, "1 1 100", v.join(" "), h.join(" "), ...rows.map((r) => r.join(" "))].join("\n");
    const ph = parseIES(text); expect(ph.type).toBe("B");
    const dir = (H, V) => [Math.sin(H * DEG), Math.cos(H * DEG) * Math.sin(V * DEG), Math.cos(H * DEG) * Math.cos(V * DEG)];
    expect(candelaToward(ph, ...dir(15, 0))).toBeCloseTo(8000, 6);   // 15° across: inside (±20°)
    expect(candelaToward(ph, ...dir(0, 15))).toBeCloseTo(0, 6);      // 15° up: outside (±10°)
    expect(candelaToward(ph, ...dir(0, 0))).toBeCloseTo(8000, 6);
  });

  it("rejects what is not a photometric file", () => {
    expect(() => parsePhotometry("hello")).toThrow();
    expect(() => parseIES("TILT=NONE\n1 2 3")).toThrow(/early|incomplete/);
  });
});

describe("EULUMDAT files", () => {
  /** A rotationally symmetric LDT: cd/klm = 318.3 cosγ of a 1000 lm lamp (Lambertian, Φ = 1000 lm). */
  function ldt(isym = 1) {
    const mc = 24, ng = 19, c = range(0, 345, 15), g = range(0, 90, 5);
    const planes = isym === 1 ? 1 : isym === 4 ? mc / 4 + 1 : mc;
    const L = ["Test Lighting AB", "1", String(isym), String(mc), "15", String(ng), "5", "report", "Downlight 1000", "DL1000", "dl.ldt", "2026",
      "100", "100", "50", "90", "0", "0", "0", "0", "0", "100", "100", "1.0", "0", "1", "1", "LED", "1000", "3000K", "80", "12",
      ...Array(10).fill("0.5"), ...c.map(String), ...g.map(String)];
    for (let p = 0; p < planes; p++) for (const a of g) L.push((318.31 * Math.cos(a * DEG)).toFixed(2));
    return L.join("\r\n");
  }
  it("reads the planes, scales cd/klm by the lamp flux and gives the flux back", () => {
    for (const isym of [1, 4, 0]) {
      const ph = parsePhotometry(ldt(isym), "dl.ldt");
      expect(ph.format).toBe("LDT"); expect(ph.watts).toBe(12);
      expect(candelaToward(ph, 0, 0, 1)).toBeCloseTo(318.31, 1);
      expect(fluxOf(ph)).toBeCloseTo(1000, -1);
    }
    expect(parseLDT(ldt(1)).name).toBe("Test Lighting AB · Downlight 1000");
  });
});

describe("profile in the light maths", () => {
  const ph = compactPhotometry(parseIES(iesCosine(1)));
  it("compact storage keeps the light; the key follows the content", () => {
    expect(validPhotometry(ph)).toBeTruthy();
    expect(photometryKey(ph)).toBe(photometryKey(compactPhotometry(parseIES(iesCosine(1)))));
    expect(photometryKey(ph)).not.toBe(photometryKey(compactPhotometry(parseIES(iesCosine(2)))));
    expect(validPhotometry({ vAngles: [0], hAngles: [0, 1], candela: [[1]] })).toBeNull();
  });

  it("emitters use the file: lux under the downlight is I0 / h², and lumens scale it", () => {
    const light = { id: "a", x: 0, y: 4, z: 0, aimDeg: 180, aimAzimuthDeg: 0, color: "#ffffff", photometry: ph };
    const e = emittersOf(light);
    expect(e).toHaveLength(1); expect(e[0].profile).toBeTruthy();
    const under = illuminanceAt(e, { x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }).lux;
    expect(under).toBeCloseTo(1000 / 16, 0);
    // 3 m to the side: γ = atan(3/4), I = 1000 cosγ, E = I cos γ / d²
    const d2 = 25, cg = 4 / 5;
    expect(illuminanceAt(e, { x: 3, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }).lux).toBeCloseTo(1000 * cg * cg / d2, 0);
    const twice = illuminanceAt(emittersOf({ ...light, lumens: 2 * profileOf(ph).lumens }), { x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }).lux;
    expect(twice / under).toBeCloseTo(2, 3);
  });

  it("a shadow test can block an emitter", () => {
    const e = emittersOf({ id: "a", x: 0, y: 4, z: 0, aimDeg: 180, color: "#ffffff", photometry: ph });
    expect(illuminanceAt(e, { x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, () => 0).lux).toBe(0);
    expect(illuminanceAt(e, { x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, () => 0.5).lux).toBeCloseTo(1000 / 32, 0);
  });

  it("a fixture with a file is a design light and its spec takes the file's flux and beam", () => {
    const f = { id: "f", type: "light_spotlight_rgbw_36w", engineering: { photometry: ph } };
    expect(isDesignLight(f)).toBe(true);
    const s = lightSpecOf(f);
    expect(s.photometry).toBe(ph); expect(s.lumens).toBeCloseTo(Math.PI * 1000, -1); expect(s.beamDeg).toBeCloseTo(120, 0);
    expect(lightSpecOf({ ...f, engineering: { photometry: { bad: 1 } } }).photometry).toBeNull();
  });

  it("polar curve: symmetric, peak on the axis", () => {
    const pc = polarCurve(profileOf(ph), 0, 5);
    const at = (a) => pc.find(([x]) => x === a)[1];
    expect(at(0)).toBeCloseTo(1000, 0); expect(at(60)).toBeCloseTo(500, -1); expect(at(-60)).toBeCloseTo(at(60), 3); expect(at(120)).toBe(0);
  });
});
