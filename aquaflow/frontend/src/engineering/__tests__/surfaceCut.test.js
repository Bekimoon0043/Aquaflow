// A piece of ground with the pools cut out (engineering/surfaceCut.js).
import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { cutGroundGeometry, cutPolygon, flatGeometry, pieceTriangles, piecesArea, triangulate } from "../surfaceCut";

const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const circle = (cx, cy, r, n = 64) => Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * 2 * Math.PI) * r, cy + Math.sin((i / n) * 2 * Math.PI) * r]);
const polyArea = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const inRing = (x, y, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const centroids = (pieces) => pieces.map((p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length]);

describe("cutting pools out of a piece of ground", () => {
  it("with no pool the ground is its own triangles", () => {
    const pieces = cutPolygon(rect(0, 0, 10, 6));
    expect(pieces).toHaveLength(2);
    expect(piecesArea(pieces)).toBeCloseTo(60, 9);
    expect(pieceTriangles(pieces)).toHaveLength(12);
    expect(cutPolygon(rect(0, 0, 10, 6), [rect(20, 20, 24, 24)])).toHaveLength(2);     // a pool elsewhere changes nothing
  });

  it("a pool inside the ground leaves a hole of exactly its size", () => {
    const pool = circle(5, 3, 2), pieces = cutPolygon(rect(0, 0, 10, 6), [pool]);
    expect(piecesArea(pieces)).toBeCloseTo(60 - polyArea(pool), 6);
    for (const [x, y] of centroids(pieces)) expect(inRing(x, y, pool)).toBe(false);
    expect(pieces.length).toBeLessThan(2500);
  });

  it("a pool across the edge takes only the part that overlaps", () => {
    const pieces = cutPolygon(rect(0, 0, 10, 6), [rect(8, 2, 14, 4)]);
    expect(piecesArea(pieces)).toBeCloseTo(60 - 4, 9);
    // edges and corners shared exactly (everything is drawn on the same 1 m grid)
    expect(piecesArea(cutPolygon(rect(0, 0, 10, 6), [rect(0, 0, 4, 6)]))).toBeCloseTo(36, 9);
    expect(piecesArea(cutPolygon(rect(0, 0, 10, 6), [rect(10, 0, 14, 6)]))).toBeCloseTo(60, 9);
    expect(cutPolygon(rect(0, 0, 10, 6), [rect(0, 0, 10, 6)])).toEqual([]);                // a pool over all of it
    expect(cutPolygon(rect(2, 2, 4, 4), [circle(3, 3, 5)])).toEqual([]);
  });

  it("two pools, a concave ground and a concave pool", () => {
    const L = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]];                       // an L of 64 m²
    expect(piecesArea(cutPolygon(L))).toBeCloseTo(64, 9);
    const u = [[1, 1], [3, 1], [3, 2], [2, 2], [2, 3], [3, 3], [3, 4], [1, 4]];            // a C-shaped pool of 5 m²
    const pieces = cutPolygon(L, [u, circle(7, 2, 1.5, 48)]);
    expect(piecesArea(pieces)).toBeCloseTo(64 - 5 - polyArea(circle(7, 2, 1.5, 48)), 6);
    // the notch of the C is ground, not pool
    expect(pieces.some((p) => inRing(2.5, 2.5, p))).toBe(true);
    for (const [x, y] of centroids(pieces)) { expect(inRing(x, y, u)).toBe(false); expect(inRing(x, y, L)).toBe(true); }
  });

  it("takes points as {x, y} or {x, z}, either way round, with a closing repeat", () => {
    const a = cutPolygon([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 6 }, { x: 0, y: 6 }, { x: 0, y: 0 }], [[{ x: 2, z: 2 }, { x: 2, z: 4 }, { x: 4, z: 4 }, { x: 4, z: 2 }]]);
    expect(piecesArea(a)).toBeCloseTo(56, 9);
    expect(triangulate([[0, 0], [0, 6], [10, 6], [10, 0]]).every((t) => (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) > 0)).toBe(true);
    expect(cutPolygon([[0, 0], [1, 1]])).toEqual([]);
  });

  it("the mesh lies flat at its height and faces up", () => {
    const g = flatGeometry(pieceTriangles(cutPolygon(rect(0, 0, 10, 6))), 0.02);
    g.computeBoundingBox();
    expect(g.boundingBox.min.toArray()).toEqual([0, expect.closeTo(0.02, 6), 0]);
    expect(g.boundingBox.max.toArray()).toEqual([10, expect.closeTo(0.02, 6), 6]);
    const p = g.attributes.position, a = new THREE.Vector3().fromBufferAttribute(p, 0), b = new THREE.Vector3().fromBufferAttribute(p, 1), c = new THREE.Vector3().fromBufferAttribute(p, 2);
    expect(b.sub(a).cross(c.sub(a)).y).toBeGreaterThan(0);                                 // wound to face the sky
    expect(g.attributes.normal.getY(0)).toBe(1);
    expect(cutGroundGeometry(rect(0, 0, 2, 2), [rect(-1, -1, 3, 3)])).toBeNull();
    expect(cutGroundGeometry(rect(0, 0, 2, 2), [], 0.1).attributes.position.count).toBe(6);
  });
});
