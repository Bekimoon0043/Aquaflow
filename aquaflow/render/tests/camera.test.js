import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { DOF_SUB, dofSub, lensPoint, lensRadius, blurPixels, shearForLens, viewForLens, eyeForLens, shutterShare, scramble, fillShare } from "../src/engine/lens.js";
import { QUALITY } from "../src/engine/engine.js";
import { LENS, withLens, shutterSeconds, shutterTime, savedViews, fileStem, projectPoint, jetDepthAt } from "../src/camera.js";

const camera = (fov = 50, aspect = 16 / 9, roll = 0) => { const pc = new THREE.PerspectiveCamera(fov, aspect, 0.15, 2000); pc.position.set(3, 4, 20); pc.lookAt(0, 2, 0); if (roll) pc.rotateZ((roll * Math.PI) / 180); pc.updateMatrixWorld(true); return pc; };
/** Pixel of a world point through the lens place (dx, dy) of a camera focused at `focus`. */
const pixel = (pc, p, dx, dy, focus, w = 1920, h = 1080) => {
  const P = shearForLens(pc.projectionMatrix.clone(), dx, dy, focus), v = new THREE.Vector4(p.x, p.y, p.z, 1).applyMatrix4(viewForLens(pc.matrixWorldInverse, dx, dy)).applyMatrix4(P);
  return { x: (v.x / v.w * 0.5 + 0.5) * w, y: (v.y / v.w * 0.5 + 0.5) * h, w: v.w };
};
/** A world point `depth` metres in front of the camera, off the axis by (ox, oy) metres. */
const pointAt = (pc, depth, ox = 0, oy = 0) => new THREE.Vector3(ox, oy, -depth).applyMatrix4(pc.matrixWorld);

describe("the lens: depth of field", () => {
  it("a point at the focus distance stays on its pixel from every place on the lens", () => {
    for (const roll of [0, 17]) {
      const pc = camera(42, 16 / 9, roll), focus = 12.5, R = lensRadius(3, focus, pc.fov, pc.aspect);
      for (const [ox, oy] of [[0, 0], [4, -2], [-6, 3]]) {
        const p = pointAt(pc, focus, ox, oy), a = pixel(pc, p, 0, 0, focus);
        for (let i = 0; i < 21; i++) { const [lx, ly] = lensPoint(i, 21), b = pixel(pc, p, lx * R, ly * R, focus); expect(b.x).toBeCloseTo(a.x, 6); expect(b.y).toBeCloseTo(a.y, 6); expect(b.w).toBeCloseTo(a.w, 9); }
      }
    }
  });
  it("a point off the focus plane spreads over a disc as wide as the blur says: width × blur × |1 − focus / depth|", () => {
    const pc = camera(50), focus = 10, blur = 2, R = lensRadius(blur, focus, pc.fov, pc.aspect), W = 1920;
    for (const depth of [5, 20, 1e6, 2.5]) {
      const p = pointAt(pc, depth, 1, 0.5), a = pixel(pc, p, -R, 0, focus), b = pixel(pc, p, R, 0, focus), c = pixel(pc, p, 0, -R, focus), d = pixel(pc, p, 0, R, focus);
      expect(Math.abs(b.x - a.x)).toBeCloseTo(blurPixels(blur, focus, depth, W), 4); expect(Math.abs(d.y - c.y)).toBeCloseTo(blurPixels(blur, focus, depth, W), 4);   // a round disc: the same in pixels both ways
    }
    expect(blurPixels(2, 10, 1e9, 1920)).toBeCloseTo(38.4, 3); expect(blurPixels(2, 10, 5, 1920)).toBeCloseTo(38.4, 3); expect(blurPixels(2, 10, 10, 1920)).toBe(0);
  });
  it("the moved eye is where the moved view looks from", () => {
    const pc = camera(50, 1.5, 9), eye = eyeForLens(pc, 0.3, -0.2), v = eye.clone().applyMatrix4(viewForLens(pc.matrixWorldInverse, 0.3, -0.2));
    expect(v.length()).toBeLessThan(1e-9); expect(eye.distanceTo(pc.position)).toBeCloseTo(Math.hypot(0.3, 0.2), 9);
  });
  it("the lens places cover the disc evenly, also for every share of the lamps and for the mirrored view", () => {
    for (const [name, q] of Object.entries(QUALITY)) {
      const n = dofSub(q.sub); if (n === 1) continue; expect(n).toBeGreaterThan(q.sub);
      const pts = Array.from({ length: n }, (_, i) => lensPoint(i, n));
      for (const [x, y] of pts) expect(Math.hypot(x, y)).toBeLessThan(1);
      expect(new Set(pts.map(([x, y]) => `${x.toFixed(6)},${y.toFixed(6)}`)).size, name).toBe(n);
      const mean = (list) => Math.hypot(list.reduce((s, p) => s + p[0], 0), list.reduce((s, p) => s + p[1], 0)) / list.length;
      expect(mean(pts)).toBeLessThan(0.08); expect(pts.reduce((s, [x, y]) => s + x * x + y * y, 0) / n).toBeCloseTo(0.5, 1);   // a uniform disc: mean r² = 1/2
      for (const K of [2, q.share || 1]) for (let ph = 0; ph < K; ph++) expect(mean(pts.filter((_, i) => i % K === ph)), `${name} share ${ph}/${K}`).toBeLessThan(0.3);
    }
    expect(DOF_SUB[QUALITY.live.sub]).toBe(1); expect(dofSub(6)).toBe(12);
  });
  it("one sample's patch on the screen has the area of the blur disc over the sample count, and a little over", () => {
    for (const n of [8, 21, 48]) { expect(fillShare(n) ** 2 * n).toBeGreaterThan(1); expect(fillShare(n) ** 2 * n).toBeLessThan(2); }
  });
});

describe("the shutter: camera motion blur", () => {
  it("every sub-frame gets its own even step of the shutter, in an order that mixes the lamp shares", () => {
    for (const [n, K] of [[10, 5], [4, 2], [24, 4], [21, 5], [48, 4], [8, 2]]) {
      const s = Array.from({ length: n }, (_, i) => shutterShare(i, n));
      expect([...s].sort((a, b) => a - b).map((x) => +x.toFixed(6))).toEqual(Array.from({ length: n }, (_, i) => +((i + 0.5) / n).toFixed(6)));
      for (let ph = 0; ph < K; ph++) { const part = s.filter((_, i) => i % K === ph); expect(Math.abs(part.reduce((a, b) => a + b, 0) / part.length - 0.5), `${n}/${K}`).toBeLessThan(0.21); }
    }
    expect(new Set(Array.from({ length: 49 }, (_, i) => scramble(i, 49, 7))).size).toBe(49);   // 7 divides 49: the next coprime step is taken
  });
  it("180 degrees is half the frame time; the samples end at the frame's own time", () => {
    expect(shutterSeconds(180, 30)).toBeCloseTo(1 / 60); expect(shutterSeconds(360, 24)).toBeCloseTo(1 / 24); expect(shutterSeconds(0, 30)).toBe(0); expect(shutterSeconds(999, 60)).toBeCloseTo(1 / 60);
    const keys = [{ t: 0, ease: "smooth" }, { t: 10, ease: "smooth" }];
    expect(shutterTime(keys, 5, 0.02, 1)).toBe(5); expect(shutterTime(keys, 5, 0.02, 0)).toBeCloseTo(4.98); expect(shutterTime(keys, 5, 0.02, 0.5)).toBeCloseTo(4.99); expect(shutterTime(keys, 0.005, 0.02, 0)).toBe(0);
  });
  it("never blurs across a cut: the first frame after it sees only the new shot", () => {
    const keys = [{ t: 0, ease: "linear" }, { t: 4, ease: "cut" }, { t: 4.02, ease: "linear" }, { t: 8, ease: "hold" }, { t: 9, ease: "smooth" }];
    expect(shutterTime(keys, 4.03, 0.02, 0)).toBe(4.03);        // would fall at 4.01, before the cut at 4.02
    expect(shutterTime(keys, 4.03, 0.02, 0.75)).toBeCloseTo(4.025);   // after the cut: blurred as usual
    expect(shutterTime(keys, 9.01, 0.02, 0)).toBe(9.01);        // a hold jumps at the next key too
    expect(shutterTime(keys, 6, 0.02, 0)).toBeCloseTo(5.98);
  });
});

describe("the camera with its lens", () => {
  const cam = { position: { x: 0, y: 2, z: 20 }, target: { x: 0, y: 2, z: 0 }, fov: 45 };
  it("off by default: no aperture, so the engine renders as before", () => {
    expect(LENS.dof).toBe(false); expect(withLens(cam, {}).aperture).toBe(0); expect(withLens({ ...cam, focus: 5, aperture: 3 }, { dof: false }).aperture).toBe(0);
    expect(withLens(cam, { ...LENS })).toMatchObject({ position: cam.position, fov: 45, aperture: 0 });
  });
  it("focuses where the camera looks unless a distance is set; a camera key's own focus wins", () => {
    expect(withLens(cam, { dof: true })).toMatchObject({ focus: 20, aperture: LENS.aperture });
    expect(withLens(cam, { dof: true, focus: 7, aperture: 2.5 })).toMatchObject({ focus: 7, aperture: 2.5 });
    expect(withLens({ ...cam, focus: 3 }, { dof: true, focus: 7 }).focus).toBe(3);
  });
  it("a key's blur counts by its share against the Render's own", () => {
    expect(withLens({ ...cam, aperture: 4, apertureShare: 1 }, { dof: true, aperture: 1 }).aperture).toBe(4);
    expect(withLens({ ...cam, aperture: 4, apertureShare: 0.25 }, { dof: true, aperture: 1 }).aperture).toBeCloseTo(1.75);
    expect(withLens({ ...cam, aperture: 0 }, { dof: true, aperture: 2 }).aperture).toBe(0);   // a key can switch the blur off
    const out = withLens({ ...cam, aperture: 4, apertureShare: 0.5, focus: 9 }, { dof: true }); expect("apertureShare" in out).toBe(false);
  });
});

describe("focus here", () => {
  const cam = { position: { x: 0, y: 2, z: 20 }, target: { x: 0, y: 2, z: 0 }, fov: 50 }, aspect = 16 / 9;
  it("projects as the engine's camera does (three.js lookAt and roll)", () => {
    for (const roll of [0, 25]) {
      const pc = new THREE.PerspectiveCamera(50, aspect, 0.15, 2000); pc.position.set(0, 2, 20); pc.lookAt(0, 2, 0); if (roll) pc.rotateZ((roll * Math.PI) / 180); pc.updateMatrixWorld(true);
      for (const p of [{ x: 3, y: 5, z: 1 }, { x: -8, y: 0, z: -30 }]) {
        const n = new THREE.Vector3(p.x, p.y, p.z).project(pc), q = projectPoint({ ...cam, roll }, aspect, p);
        expect(q.u).toBeCloseTo(n.x * 0.5 + 0.5, 6); expect(q.v).toBeCloseTo(0.5 - n.y * 0.5, 6); expect(q.depth).toBeCloseTo(20 - p.z, 6);
      }
    }
    expect(projectPoint(cam, aspect, { x: 0, y: 2, z: 30 })).toBeNull();
  });
  it("a click on a running jet gives the jet's distance, the nearest one first; a jet that is off or far from the click gives none", () => {
    const jets = [{ id: "far", x: 0, y: 0, z: -10, H: 12 }, { id: "near", x: 0, y: 0, z: 8, H: 6 }, { id: "side", x: 9, y: 0, z: 0, H: 6 }, { id: "mist", kind: "mist", x: 0, y: 0, z: 15, H: 3 }];
    const mid = projectPoint(cam, aspect, { x: 0, y: 3, z: 8 });
    expect(jetDepthAt(jets, () => 1, cam, aspect, mid.u, mid.v)).toBeCloseTo(12, 3);
    expect(jetDepthAt(jets, (j) => (j.id === "near" ? 0 : 1), cam, aspect, mid.u, mid.v)).toBeCloseTo(30, 3);
    expect(jetDepthAt(jets, () => 0, cam, aspect, mid.u, mid.v)).toBeNull();
    expect(jetDepthAt(jets, () => 1, cam, aspect, 0.2, 0.1)).toBeNull();
    const high = projectPoint(cam, aspect, { x: 0, y: 5.5, z: -10 }); expect(jetDepthAt(jets, () => 0.5, cam, aspect, high.u, high.v)).toBeCloseTo(30, 3);   // the near jet only reaches 3 m now
  });
});

describe("saved views", () => {
  const P = { x: 1, y: 2, z: 3 }, T = { x: 0, y: 1, z: 0 };
  it("lists the script's views and the Studio's saved views together", () => {
    const v = savedViews([{ id: "front", name: "Front", position: P, target: T, fov: 50 }], [{ id: "v1", name: "Plaza side", position: { x: 9, y: 2, z: 3 }, target: T }, { id: "v2", name: "Top", position: { x: 0, y: 40, z: 0.1 }, target: T, fov: 30 }]);
    expect(v.map((x) => [x.name, x.from, x.file])).toEqual([["Front", "script", "Front"], ["Plaza side", "studio", "Plaza_side"], ["Top", "studio", "Top"]]);
    expect(v[1].fov).toBeUndefined(); expect(v[2].fov).toBe(30); expect(v[1].id).toBe("v1");
  });
  it("a project without either has none; broken views are left out; a repeated view is listed once", () => {
    expect(savedViews(undefined, undefined)).toEqual([]); expect(savedViews(null, [{ id: "x", name: "No target", position: P }])).toEqual([]);
    expect(savedViews([{ name: "Front", position: P, target: T }], [{ id: "a", name: "Front", position: P, target: T }])).toHaveLength(1);
  });
  it("every view gets a file name of its own that Windows accepts", () => {
    const v = savedViews([], [{ id: "a", name: "North / East: night?", position: P, target: T }, { id: "b", name: "north east night", position: { x: 5, y: 2, z: 3 }, target: T }, { id: "c", name: "***", position: { x: 6, y: 2, z: 3 }, target: T }]);
    expect(v.map((x) => x.file)).toEqual(["North_East_night", "north_east_night_2", "AquaFlow"]);
    expect(fileStem("Café Müller – bühne")).toBe("Cafe_Muller_buhne"); expect(fileStem("")).toBe("AquaFlow");
  });
});
