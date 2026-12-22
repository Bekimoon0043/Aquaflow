import { describe, it, expect } from "vitest";
import {
  attachLight, followLight, lightWorld, lightAngles, attachScreen, followScreen, screenWorld, screenLocal, attachmentOf,
  matrix12, invert, applyPoint, applyDir, uniformScale, sameMatrix, shiftFace, detached, IDENTITY,
} from "../attachment";
import { compose, multiply } from "../../components/preview/editor/sceneGraph";
import { aimVector, rightVector } from "../lightDesign";
import { normalizeScreen, screenFrame, screenGeometry } from "../mediaSurfaces";

const M = (t) => compose(t);
const at = (m, p) => applyPoint(matrix12(m), p);
const close = (a, b, d = 6) => { expect(a.x).toBeCloseTo(b.x, d); expect(a.y).toBeCloseTo(b.y, d); expect(a.z).toBeCloseTo(b.z, d); };
/** The change a model makes going from matrix a to matrix b, as one matrix (12 numbers). */
const delta = (a, b) => { const i = invert(matrix12(a)); return matrix12(multiply(b, [...i, 0, 0, 0, 1])); };

describe("matrices", () => {
  it("inverts a move, a turn and an uneven scale; refuses a scale of 0", () => {
    const m = matrix12(M({ position: { x: 3, y: 1, z: -2 }, rotation: { x: 10, y: 40, z: -5 }, scale: { x: 2, y: 1, z: 0.5 } }));
    const p = { x: 1.5, y: 2, z: -7 };
    close(applyPoint(invert(m), applyPoint(m, p)), p, 9);
    expect(invert(matrix12(M({ scale: { x: 1, y: 0, z: 1 } })))).toBeNull();
    expect(matrix12([1, 2, 3])).toBeNull();
    expect(matrix12(M({}))).toEqual(IDENTITY);
  });
  it("knows a scale that is the same on all axes from one that is not", () => {
    expect(uniformScale(matrix12(M({ rotation: { y: 33, x: 12 }, scale: 2.5 })))).toBeCloseTo(2.5, 9);
    expect(uniformScale(matrix12(M({ scale: { x: 2, y: 2, z: 3 } })))).toBeNull();
    expect(sameMatrix(matrix12(M({ position: { x: 1 } })), matrix12(M({ position: { x: 1 + 1e-12 } })))).toBe(true);
    expect(sameMatrix(matrix12(M({ position: { x: 1 } })), matrix12(M({ position: { x: 1.001 } })))).toBe(false);
  });
});

describe("a light on a model", () => {
  const A = M({ position: { x: 10, y: 0, z: 5 }, rotation: { y: 0 } });
  const pose = { x: 12, y: 6, z: 9.15, aimDeg: 70, aimAzimuthDeg: 90, rollDeg: 0 };      // on a wall facing +z, aimed out and up

  it("nothing changes while the model and the light stay", () => {
    const att = attachLight(pose, "b1", A);
    expect(att).toMatchObject({ nodeId: "b1" }); expect(att.at).toHaveLength(12);
    close(att.local.position, { x: 2, y: 6, z: 4.15 });
    expect(followLight(pose, att, A)).toBeNull();
  });

  it("moves with the model; the aim keeps its direction", () => {
    const att = attachLight(pose, "b1", A), B = M({ position: { x: -4, y: 2, z: 5 } });
    const r = followLight(pose, att, B);
    close(r.pose, { x: -2, y: 8, z: 9.15 });
    expect(r.pose).toMatchObject({ aimDeg: 70, aimAzimuthDeg: 90, rollDeg: 0 });
    expect(sameMatrix(r.attachedTo.at, matrix12(B))).toBe(true);
    expect(r.attachedTo.local).toEqual(att.local);                                       // the place on the model is the same
    expect(followLight(r.pose, r.attachedTo, B)).toBeNull();
  });

  it("turns with the model: place and aim go round its origin", () => {
    const att = attachLight(pose, "b1", A), B = M({ position: { x: 10, y: 0, z: 5 }, rotation: { y: 90 } });
    const r = followLight(pose, att, B), D = delta(A, B);
    close(r.pose, applyPoint(D, pose));
    const want = applyDir(D, aimVector(70, 90)), got = aimVector(r.pose.aimDeg, r.pose.aimAzimuthDeg);
    want.forEach((v, i) => expect(got[i]).toBeCloseTo(v, 5));
    expect(r.pose.aimDeg).toBeCloseTo(70, 4);                                             // a turn about the vertical keeps the tilt
    expect(r.pose.rollDeg).toBeCloseTo(0, 4);
  });

  it("a model that leans over tilts the aim and keeps the bar of a linear light on its wall", () => {
    const bar = { x: 12, y: 0.05, z: 9.05, aimDeg: 0, aimAzimuthDeg: 90, rollDeg: 0 };    // a grazer at the foot of the wall, straight up
    const att = attachLight(bar, "b1", A), B = M({ position: { x: 10, y: 0, z: 5 }, rotation: { x: 30 } });
    const r = followLight(bar, att, B), D = delta(A, B);
    const aim = aimVector(r.pose.aimDeg, r.pose.aimAzimuthDeg), right = rightVector(r.pose.aimDeg, r.pose.aimAzimuthDeg, r.pose.rollDeg);
    applyDir(D, aimVector(0, 90)).forEach((v, i) => expect(aim[i]).toBeCloseTo(v, 5));
    applyDir(D, rightVector(0, 90, 0)).forEach((v, i) => expect(right[i]).toBeCloseTo(v, 5));
    expect(r.pose.aimDeg).toBeCloseTo(30, 3);
  });

  it("an uplight under a turning model keeps pointing up and turns its oval beam with the model", () => {
    const up = { x: 11, y: 0.05, z: 10, aimDeg: 0, aimAzimuthDeg: 20, rollDeg: 15 };
    const att = attachLight(up, "b1", A), B = M({ position: { x: 10, y: 0, z: 5 }, rotation: { y: -40 } });
    const r = followLight(up, att, B), D = delta(A, B);
    expect(r.pose.aimDeg).toBeCloseTo(0, 4); expect(r.pose.rollDeg).toBeCloseTo(15, 4);
    const right = rightVector(r.pose.aimDeg, r.pose.aimAzimuthDeg, r.pose.rollDeg);
    applyDir(D, rightVector(0, 20, 15)).forEach((v, i) => expect(right[i]).toBeCloseTo(v, 5));
    expect(r.pose.aimAzimuthDeg).toBeCloseTo(60, 3);                                      // a turn of −40° about the 3D up axis is +40° in plan
  });

  it("scaling the model carries the place; the aim and the light itself stay", () => {
    const att = attachLight(pose, "b1", A);
    const twice = followLight(pose, att, M({ position: { x: 10, y: 0, z: 5 }, scale: 2 }));
    close(twice.pose, { x: 14, y: 12, z: 13.3 });
    expect(twice.pose).toMatchObject({ aimDeg: 70, aimAzimuthDeg: 90 });
    const tall = followLight(pose, att, M({ position: { x: 10, y: 0, z: 5 }, scale: { x: 1, y: 3, z: 1 } }));
    close(tall.pose, { x: 12, y: 18, z: 9.15 });
    expect(tall.pose.aimAzimuthDeg).toBe(90);
  });

  it("a light moved or aimed by hand stays where it was put and is on the model from there", () => {
    const att = attachLight(pose, "b1", A);
    const moved = { ...pose, x: 13, aimDeg: 45 };
    const r = followLight(moved, att, A);
    expect(r.pose).toBeNull();                                                            // it does not jump back
    close(r.attachedTo.local.position, { x: 3, y: 6, z: 4.15 });
    const B = M({ position: { x: 20, y: 0, z: 5 } });
    const next = followLight(moved, r.attachedTo, B);
    close(next.pose, { x: 23, y: 6, z: 9.15 }); expect(next.pose.aimDeg).toBeCloseTo(45, 4);
  });

  it("a light already carried along with its model (same group, moved together) is not moved twice", () => {
    const att = attachLight(pose, "b1", A), B = M({ position: { x: 13, y: 0, z: 5 } });
    const r = followLight({ ...pose, x: 15 }, att, B);
    expect(r.pose).toBeNull(); expect(sameMatrix(r.attachedTo.at, matrix12(B))).toBe(true);
    expect(r.attachedTo.local).toEqual(att.local);
  });

  it("when both were changed apart from each other nothing is guessed: the light stays, on the model from there", () => {
    const att = attachLight(pose, "b1", A), B = M({ position: { x: 30, y: 0, z: 5 } });
    const r = followLight({ ...pose, x: 14, y: 7 }, att, B);
    expect(r.pose).toBeNull();
    close(lightWorld(r.attachedTo.local, B, pose), { x: 14, y: 7, z: 9.15 });
  });

  it("a pool centre that moved carried the light off its model: it is put back", () => {
    const att = attachLight(pose, "b1", A);
    // Everything saved in plan coordinates now stands 2 m further along x and 1 m back along z; the model did not move.
    const r = followLight({ ...pose, x: pose.x + 2, z: pose.z - 1 }, att, A, { shift: { x: 2, z: -1 } });
    close(r.pose, pose);
    // Without that knowledge the same numbers read as a light moved by hand.
    expect(followLight({ ...pose, x: pose.x + 2, z: pose.z - 1 }, att, A).pose).toBeNull();
  });

  it("three hundred small steps of a drag end exactly where one big step ends", () => {
    let att = attachLight(pose, "b1", A), p = pose;
    for (let i = 1; i <= 300; i++) {
      const r = followLight(p, att, M({ position: { x: 10 + i * 0.0137, y: 0, z: 5 - i * 0.0071 }, rotation: { y: i * 0.3 } }));
      p = r.pose; att = r.attachedTo;
    }
    const once = followLight(pose, attachLight(pose, "b1", A), M({ position: { x: 10 + 300 * 0.0137, y: 0, z: 5 - 300 * 0.0071 }, rotation: { y: 90 } }));
    close(p, once.pose, 6);
    expect(p.aimAzimuthDeg).toBeCloseTo(once.pose.aimAzimuthDeg, 4); expect(p.aimDeg).toBeCloseTo(once.pose.aimDeg, 4);
  });

  it("angles of a beam from its axis and its right", () => {
    expect(lightAngles(aimVector(120, -35), rightVector(120, -35, 25))).toEqual({ aimDeg: 120, aimAzimuthDeg: -35, rollDeg: 25 });
    expect(lightAngles([0, -1, 0], rightVector(180, 50, 0), { rollDeg: 0 })).toMatchObject({ aimDeg: 180, aimAzimuthDeg: 50 });
  });
});

describe("a screen on a model", () => {
  const A = M({ position: { x: 10, y: 0, z: 5 } });
  const flat = normalizeScreen({ id: "s1", shape: "flat", widthM: 8, heightM: 4, origin: { x: 12, y: 2, z: 9.31 }, facingDeg: 90, mountOffsetM: 0.15, depthM: 0.16 });
  const shapes = [
    flat,
    normalizeScreen({ id: "s2", shape: "curved", widthM: 9, heightM: 3, curveDeg: 60, origin: { x: 12, y: 2, z: 9.5 }, facingDeg: 80 }),
    normalizeScreen({ id: "s3", shape: "corner", legAM: 4, legBM: 3, cornerRadiusM: 1, cornerDeg: 90, heightM: 5, origin: { x: 14.5, y: 1, z: 9.5 }, facingDeg: 45 }),
    normalizeScreen({ id: "s4", shape: "folding", heightM: 3, panels: [{ widthM: 2 }, { widthM: 2, foldDeg: 30 }, { widthM: 1.5, foldDeg: -45 }], origin: { x: 11, y: 0.5, z: 9.4 }, facingDeg: 100, tiltDeg: 5 }),
    normalizeScreen({ id: "s5", shape: "cylinder", radiusM: 1.4, wrapDeg: 270, heightM: 6, origin: { x: 16, y: 0, z: 7 }, facingDeg: -20 }),
    normalizeScreen({ id: "s6", shape: "polygon", outline: [{ s: -2, t: 0 }, { s: 2, t: 0 }, { s: 3, t: 2 }, { s: 0, t: 4 }, { s: -3, t: 2 }], origin: { x: 12, y: 3, z: 9.3 }, facingDeg: 90, rollDeg: 10 }),
  ];
  const on = (s, m = A) => ({ ...s, attachedTo: attachScreen(s, "b1", m) });
  const facePoints = (s) => { const p = screenGeometry(s).face.positions, out = []; for (let i = 0; i < p.length; i += 3) out.push({ x: p[i], y: p[i + 1], z: p[i + 2] }); return out; };

  it("nothing changes while the model and the screen stay; attachedTo survives normalising", () => {
    const s = on(flat);
    expect(followScreen(s, A)).toBeNull();
    expect(normalizeScreen(s).attachedTo).toEqual(s.attachedTo);
    expect(normalizeScreen({ ...s, attachedTo: null }).attachedTo).toBeUndefined();
    expect(attachmentOf(s)).toBe(s.attachedTo);
    expect(attachmentOf({ attachedTo: { nodeId: "b1" } })).toBeNull();                    // no pose: not an attachment
    expect(detached(s).attachedTo).toBeUndefined(); expect(detached(s).widthM).toBe(8);
  });

  it("every point of every shape goes with a model that is moved, turned and leaned over", () => {
    const B = M({ position: { x: -3, y: 1.5, z: 20 }, rotation: { x: 8, y: 130, z: -4 } }), D = delta(A, B);
    for (const shape of shapes) {
      const s = on(shape), r = followScreen(s, B);
      expect(r, shape.shape).toBeTruthy();
      const before = facePoints(shape), after = facePoints(r);
      expect(after.length).toBe(before.length);
      before.forEach((p, i) => { const w = applyPoint(D, p); expect(Math.hypot(after[i].x - w.x, after[i].y - w.y, after[i].z - w.z), `${shape.shape} point ${i}`).toBeLessThan(2e-4); });
      for (const k of ["widthM", "heightM", "legAM", "legBM", "radiusM", "cornerRadiusM", "curveDeg", "cornerDeg", "wrapDeg"]) expect(r[k]).toBe(shape[k]);
      expect(r.attachedTo.local).toEqual(s.attachedTo.local);
      expect(followScreen(r, B)).toBeNull();
    }
  });

  it("a turn about the vertical turns the facing by the same angle and leaves the tilt and roll", () => {
    const r = followScreen(on(flat), M({ position: { x: 10, y: 0, z: 5 }, rotation: { y: 90 } }));
    expect(r.facingDeg).toBeCloseTo(0, 4); expect(r.tiltDeg).toBeCloseTo(0, 4); expect(r.rollDeg).toBeCloseTo(0, 4);
    close(r.origin, { x: 14.31, y: 2, z: 3 });
  });

  it("a model scaled alike on all axes scales the screen; the face stays its real gap off the wall", () => {
    const g = flat.mountOffsetM + flat.depthM, wall = { x: 12, y: 2, z: 9.31 - g };
    const B = M({ position: { x: 10, y: 0, z: 5 }, scale: 2 });
    const r = followScreen(on(flat), B);
    expect(r.widthM).toBeCloseTo(16, 9); expect(r.heightM).toBeCloseTo(8, 9);
    expect(r.mountOffsetM).toBe(0.15); expect(r.depthM).toBe(0.16);
    const w = applyPoint(delta(A, B), wall);
    close(r.origin, { x: w.x, y: w.y, z: w.z + g });
    // A column wrap: the column is twice as thick, the screen still the same gap off it, round the same axis.
    const col = shapes[4], gc = col.mountOffsetM + col.depthM, f = screenFrame(col);
    const axis = { x: col.origin.x - col.radiusM * f.N.x, y: col.origin.y, z: col.origin.z - col.radiusM * f.N.z };
    const rc = followScreen(on(col), B), fc = screenFrame(rc);
    expect(rc.radiusM).toBeCloseTo(2 * (col.radiusM - gc) + gc, 6);
    close({ x: rc.origin.x - rc.radiusM * fc.N.x, y: rc.origin.y, z: rc.origin.z - rc.radiusM * fc.N.z }, applyPoint(delta(A, B), axis), 5);
    expect(rc.heightM).toBeCloseTo(12, 9);
    // Back to the first size: the numbers come back.
    const back = followScreen(r, A);
    expect(back.widthM).toBeCloseTo(8, 9); close(back.origin, flat.origin);
  });

  it("an uneven scale carries the place and keeps the size in metres", () => {
    const g = flat.mountOffsetM + flat.depthM;
    const r = followScreen(on(flat), M({ position: { x: 10, y: 0, z: 5 }, scale: { x: 1, y: 2, z: 3 } }));
    expect(r.widthM).toBe(8); expect(r.heightM).toBe(4);
    close(r.origin, { x: 12, y: 4, z: 5 + (4.31 - g) * 3 + g });                           // the wall went out to three times its depth; the face is still g off it
    expect(r.facingDeg).toBeCloseTo(90, 4);
  });

  it("a screen moved by hand stays there and is on the model from there", () => {
    const s = on(flat), moved = { ...s, origin: { x: 13, y: 5, z: 9.31 }, facingDeg: 80 };
    const r = followScreen(moved, A);
    expect(r.origin).toEqual(moved.origin); expect(r.facingDeg).toBe(80);
    expect(r.attachedTo.local).not.toEqual(s.attachedTo.local);
    const next = followScreen(r, M({ position: { x: 10, y: 3, z: 5 } }));
    close(next.origin, { x: 13, y: 8, z: 9.31 }); expect(next.facingDeg).toBeCloseTo(80, 4);
    // Changing only its size is no move.
    expect(followScreen({ ...s, widthM: 5 }, A)).toBeNull();
  });

  it("a mirrored model keeps the face looking out of the wall and its picture the right way round", () => {
    const r = followScreen(on(flat), M({ position: { x: 10, y: 0, z: 5 }, scale: { x: 1, y: 1, z: -1 } }));
    const f = screenFrame(r);
    expect(f.N.z).toBeCloseTo(-1, 5);                                                      // the wall now faces −z, and so does the screen
    expect(r.origin.z).toBeLessThan(5 - 4);
    const again = followScreen(r, M({ position: { x: 12, y: 0, z: 5 }, scale: { x: 1, y: 1, z: -1 } }));
    expect(screenFrame(again).N.z).toBeCloseTo(-1, 5); expect(again.origin.x).toBeCloseTo(r.origin.x + 2, 6);
  });

  it("local pose and back", () => {
    const B = M({ position: { x: 1, y: 2, z: 3 }, rotation: { x: 20, y: -70, z: 15 }, scale: 1.7 });
    for (const s of shapes) {
      const w = screenWorld(s, screenLocal(s, B), B);
      close(w.origin, s.origin, 5);
      expect(w.facingDeg).toBeCloseTo(s.facingDeg, 3); expect(w.tiltDeg).toBeCloseTo(s.tiltDeg, 3); expect(w.rollDeg).toBeCloseTo(s.rollDeg, 3);
    }
  });

  it("shiftFace moves a face off its wall the way each shape needs", () => {
    expect(shiftFace(flat, 0.1).origin.z).toBeCloseTo(9.41, 9);
    expect(shiftFace(shapes[4], 0.1).radiusM).toBeCloseTo(1.5, 9);
    expect(shiftFace(flat, 0.12345, 1000).origin.z).toBe(9.433);
    expect(shiftFace(flat, 0)).toBe(flat);
  });
});
