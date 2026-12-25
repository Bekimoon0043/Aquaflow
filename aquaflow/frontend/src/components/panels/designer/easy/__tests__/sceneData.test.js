import { describe, it, expect } from "vitest";
import { showJets, poolShape, sceneItems } from "../sceneData";
import { outletsOf, clusterLight } from "../EasyScene";

describe("show jets for the Studio renderer", () => {
  const fixtures = [
    { id: "vario", type: "nozzle_solenoid_variodrop_oase", x: 0, y: 0, engineering: { jetHeightM: 7, nozzleStyle: "mushroom bell (Vario)" } },
    { id: "rainbow", type: "nozzle_straight_dn15", x: 9, y: 0, rotation: 180, engineering: { jetHeightM: 12, aimTiltDeg: 45 } },
    { id: "jet", type: "nozzle_straight_dn15", x: 2, y: 0, engineering: { jetHeightM: 3 } },
    { id: "lamp", type: "light_uw_rgb_36w", x: 2, y: 0, engineering: { pairedNozzleId: "jet" } },
  ];
  it("draws a solenoid nozzle's jet although it is classed as a valve", () => {
    const vario = showJets(fixtures).find((j) => j.id === "vario");
    expect(vario).toBeTruthy();
    expect(vario.nominalHeightM).toBe(7);
  });
  it("pairs a jet with its own light", () => {
    expect(showJets(fixtures).find((j) => j.id === "jet").lightId).toBe("lamp");
  });
  it("marks mushroom heads as bells and keeps a fixed jet's aim", () => {
    const jets = showJets(fixtures);
    expect(jets.find((j) => j.id === "vario").bell).toBe(true);
    expect(jets.find((j) => j.id === "jet").bell).toBe(false);
    expect(jets.find((j) => j.id === "rainbow").aimTiltDeg).toBe(45);
  });
  it("flags Vario jets and reads the classic renderer's aim field", () => {
    const jets = showJets([
      { id: "v", type: "nozzle_vario_jet", x: 0, y: 0, engineering: { jetHeightM: 8 } },
      { id: "d", type: "nozzle_straight_dn15", x: 4, y: 0, engineering: { jetHeightM: 12, aimDeg: 52 } },
    ]);
    expect(jets.find((j) => j.id === "v").vario).toBe(true);
    expect(jets.find((j) => j.id === "d").aimTiltDeg).toBe(52);
  });
  it("reads a Vario's cone span (default 40°)", () => {
    const jets = showJets([
      { id: "v", type: "nozzle_vario_jet", x: 0, y: 0, engineering: { jetHeightM: 8 } },
      { id: "w", type: "nozzle_vario_jet", x: 4, y: 0, engineering: { jetHeightM: 12, varioSpanDeg: 80 } },
    ]);
    expect(jets.find((j) => j.id === "v").varioSpanDeg).toBe(40);
    expect(jets.find((j) => j.id === "w").varioSpanDeg).toBe(80);
  });
  it("flags air cannons as blasts (drawn as a wide foaming column), not plain jets", () => {
    const jets = showJets([
      { id: "a50", type: "nozzle_air_shooter_50e_50m_oase", x: 0, y: 0, engineering: { jetHeightM: 50 } },
      { id: "a20", type: "nozzle_air_shooter_24e_30m_oase", x: 4, y: 0, engineering: { jetHeightM: 20 } },
      { id: "jet", type: "nozzle_straight_dn15", x: 8, y: 0, engineering: { jetHeightM: 12 } },
    ]);
    expect(jets.find((j) => j.id === "a50").blast).toBe(true);
    expect(jets.find((j) => j.id === "a20").blast).toBe(true);
    expect(jets.find((j) => j.id === "jet").blast).toBe(false);
  });
  it("carries a swing nozzle's Falling water: Hide to the renderers", () => {
    const jets = showJets([
      { id: "hide", type: "motion_nozzle_2d_pan_tilt_motor", x: 0, y: 0, engineering: { fallingWater: "hide" } },
      { id: "show", type: "motion_nozzle_1d_tilt_motor", x: 3, y: 0, engineering: {} },
      { id: "fixed", type: "nozzle_straight_dn15", x: 6, y: 0, engineering: { jetHeightM: 4, fallingWater: "hide" } },
    ]);
    expect(jets.find((j) => j.id === "hide").hideFall).toBe(true);
    expect(jets.find((j) => j.id === "show").hideFall).toBe(false);
    expect(jets.find((j) => j.id === "fixed").hideFall).toBe(false);
  });
});

describe("the Studio renderer follows the project's site", () => {
  it("draws a circular pool round, not as its bounding square", () => {
    expect(poolShape(null, { radius: 4.8, width: 9.6, length: 9.6 }, "circular", { cx: 0, cy: 0 })).toEqual({ shape: "circle", radius: 4.8 });
    expect(poolShape(null, { width: 12, length: 8 }, "rectangular", { cx: 0, cy: 0 }).shape).toBe("poly");
  });
  it("leans a fixed jet toward its aim azimuth, as the classic view does", () => {
    const [jet] = showJets([{ id: "j", type: "nozzle_straight_dn15", x: 0, y: -3, rotation: 0, engineering: { jetHeightM: 2, aimDeg: 4, aimAzimuthDeg: 270 } }]);
    expect(jet.aimAzimuthDeg).toBe(270);
    const [out] = outletsOf({ ...jet, motion: null }, 0, 0);
    expect(out.th).toBeCloseTo((4 * Math.PI) / 180, 6);
    expect(out.ph).toBeCloseTo((270 * Math.PI) / 180, 6);
  });
  it("keeps leaning toward the rotation when no azimuth is given", () => {
    const [jet] = showJets([{ id: "j", type: "nozzle_straight_dn15", x: 0, y: 0, engineering: { jetHeightM: 2, aimTiltDeg: 30 } }]);
    expect(jet.aimAzimuthDeg).toBeNull();
    expect(outletsOf({ ...jet, motion: null }, 0, 1.2)[0].ph).toBe(1.2);
  });
});

describe("a cluster of lamps round one nozzle", () => {
  const lamp = (id, nozzle) => ({ id, type: "light_uw_rgb_54w", x: 0, y: 0, engineering: { pairedNozzleId: nozzle } });
  it("gives the jet every lamp paired with it", () => {
    const jets = showJets([{ id: "oar", type: "motion_nozzle_1d_tilt_motor", x: 0, y: 0, engineering: { jetHeightM: 22 } },
      { id: "dry", type: "nozzle_straight_dn15", x: 50, y: 0, engineering: { jetHeightM: 3 } }, ...["a", "b", "c", "d"].map((id) => lamp(id, "oar"))]);
    expect(jets.find((j) => j.id === "oar").lightIds).toEqual(["a", "b", "c", "d"]);
    expect(jets.find((j) => j.id === "dry").lightIds).toEqual([]);
    expect(jets.find((j) => j.id === "dry").lightId).toBeNull();
  });
  it("adds the power of its lamps and mixes their colours by level", () => {
    const at = (...ks) => clusterLight(ks.map((k) => ({ k, r: 1, g: 0.5, b: 0.2 })));
    expect(at(1, 1, 1, 1).k).toBeCloseTo(2);
    expect(at(1, 0, 0, 0).k).toBeCloseTo(0.5);
    expect(at(0, 0, 0, 0).k).toBe(0);
    expect(clusterLight([{ k: 1, r: 1, g: 0, b: 0 }, { k: 0, r: 0, g: 0, b: 1 }])).toMatchObject({ r: 1, g: 0, b: 0 });
  });
});

describe("designed lights in the Studio renderer", () => {
  it("a projector is a light with its picture beam, not an effect", () => {
    const f = { id: "light-8", type: "light_video_projector_20k", x: 10, y: 5,
      engineering: { lightKind: "projector", lumens: 20000, throwRatio: 1.6, aspect: 16 / 9, aim: { x: 12, y: 9, z: 4 }, projection: { mediaId: "m1" } } };
    const [it] = sceneItems([f], { x: 0, y: 0 });
    expect(it.role).toBe("light");
    expect(it.design?.projector).toBe(true);
    expect(it.design?.mediaId).toBe("m1");
  });
});
