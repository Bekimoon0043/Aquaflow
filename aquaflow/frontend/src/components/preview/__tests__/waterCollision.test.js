import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { collisionField, firstHit, solidAt } from "../waterCollision.js";

// A 2 × 2 m roof 4 cm thick at 2.5 m, and a post 0.1 m wide, 2 m tall, beside it.
const root = new THREE.Group();
const roof = new THREE.Mesh(new THREE.BoxGeometry(2, 0.04, 2)); roof.position.set(0, 2.5, 0); root.add(roof);
const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2, 0.1)); post.position.set(3, 1, 0); root.add(post);
// Under the roof: a flush floor-jet cover (1 cm) at the middle and a 1.7 m figure off to one side.
const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 16)); cover.position.set(0, 0.006, 0); root.add(cover);
const figure = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.7, 0.3)); figure.position.set(0.6, 0.85, 0.6); root.add(figure);
const field = collisionField(THREE, root);
const G = 9.81;
const flight = (x, z, vx, vy, vz, y0 = 0) => (A, o) => { o[0] = x + vx * A; o[1] = y0 + vy * A - 0.5 * G * A * A; o[2] = z + vz * A; };

describe("water collision field (Studio)", () => {
  it("knows the solid's top and bottom from above", () => {
    expect(solidAt(field, 0, 2.5, 0)).toBe(true);
    expect(solidAt(field, 0, 1.0, 0)).toBe(false);          // under the roof is open, though a cover lies on the floor
    expect(solidAt(field, 0, 0.005, 0)).toBe(true);         // the cover itself
    expect(solidAt(field, 0.6, 1.0, 0.6)).toBe(true);       // the figure under the roof
    expect(solidAt(field, 0.6, 2.0, 0.6)).toBe(false);      // and the air between its head and the roof
    expect(solidAt(field, 3, 1.0, 0)).toBe(true);           // inside the post
    expect(solidAt(field, 6, 1.0, 0)).toBe(false);
  });

  it("stops a jet rising from a floor cover under the roof at the roof's underside", () => {
    const vy = Math.sqrt(2 * G * 4), tLand = (2 * vy) / G;   // a 4 m jet
    const hit = firstHit(field, flight(0, 0, 0, vy, 0), tLand, tLand);
    expect(hit).not.toBeNull();
    expect(hit.up).toBe(true);
    const y = vy * hit.t - 0.5 * G * hit.t * hit.t;
    expect(y).toBeGreaterThan(2.4); expect(y).toBeLessThan(2.6);
  });

  it("lands falling water on the roof, not through it, even in big steps", () => {
    const tLand = Math.sqrt((2 * 6) / G);                   // dropped from 6 m
    const hit = firstHit(field, flight(0.3, 0.3, 0, 0, 0, 6), tLand, tLand);
    expect(hit.up).toBe(false);
    const y = 6 - 0.5 * G * hit.t * hit.t;
    expect(y).toBeGreaterThan(2.45); expect(y).toBeLessThan(2.6);
  });

  it("hits a post from the side, and lets water out of a body it starts in", () => {
    const hit = firstHit(field, flight(1.5, 0, 3, 4, 0, 0.5), 1.2, 1.2);
    expect(hit).not.toBeNull();
    expect(1.5 + 3 * hit.t).toBeGreaterThan(2.85); expect(1.5 + 3 * hit.t).toBeLessThan(3.1);
    // a nozzle inside the post throws water out sideways: it is not stopped where it starts
    expect(firstHit(field, flight(3, 0, 3, 3, 0, 1.5), 1.0, 1.0)).toBeNull();
  });

  it("is nothing without meshes, and only as far as the water has flown", () => {
    expect(collisionField(THREE, new THREE.Group())).toBeNull();
    const vy = Math.sqrt(2 * G * 4), tLand = (2 * vy) / G;
    expect(firstHit(field, flight(0, 0, 0, vy, 0), tLand, 0.05)).toBeNull();
  });

  it("lands water thrown at a figure under the roof on the figure", () => {
    const hit = firstHit(field, flight(-1, 0.6, 3, 2, 0, 0.5), 1.0, 1.0);
    expect(hit).not.toBeNull();
    const x = -1 + 3 * hit.t; expect(x).toBeGreaterThan(0.3); expect(x).toBeLessThan(0.5);
  });

  it("keeps the air open under a canopy with a rib beneath it, over a floor cover", () => {
    const g = new THREE.Group();
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(2, 0.006, 2)); cloth.position.set(0, 2.6, 0); g.add(cloth);
    const rib = new THREE.Mesh(new THREE.BoxGeometry(2, 0.02, 0.1)); rib.position.set(0, 2.58, 0); g.add(rib);
    const cov = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 16)); cov.position.set(0, 0.006, 0); g.add(cov);
    const f = collisionField(THREE, g);
    expect(solidAt(f, 0, 1.2, 0)).toBe(false);
    expect(solidAt(f, 0, 2.585, 0)).toBe(true);
    const vy = Math.sqrt(2 * G * 2.7), tl = (2 * vy) / G, hit = firstHit(f, flight(0, 0, 0, vy, 0, 0.02), tl, tl);
    expect(hit?.up).toBe(true);
    expect(0.02 + vy * hit.t - 0.5 * G * hit.t * hit.t).toBeGreaterThan(2.5);
  });

  it("keeps the air open under a canopy of many close sheets (cloth, ribs, seams), and a lone sheet is only itself", () => {
    const g = new THREE.Group();
    for (let i = 0; i < 6; i += 1) { const sh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)); sh.position.set(0, 2.6 - i * 0.005, 0); g.add(sh); }
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)); sheet.position.set(3, 1.5, 0); g.add(sheet);
    const cov = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 16)); cov.position.set(0, 0.006, 0); g.add(cov);
    const f = collisionField(THREE, g);
    expect(solidAt(f, 0, 1.2, 0)).toBe(false);
    expect(solidAt(f, 0, 2.59, 0)).toBe(true);
    expect(solidAt(f, 3, 1.48, 0)).toBe(true);
    expect(solidAt(f, 3, 0.8, 0)).toBe(false);
    const vy = Math.sqrt(2 * G * 2.7), tl = (2 * vy) / G, hit = firstHit(f, flight(0, 0, 0, vy, 0, 0.02), tl, tl, 8);
    expect(hit?.up).toBe(true);
    expect(0.02 + vy * hit.t - 0.5 * G * hit.t * hit.t).toBeGreaterThan(2.5);
  });

  it("stops a jet whose first step already ends inside the roof (it left its cover plate in the open)", () => {
    const g = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(2, 0.2, 2)); slab.position.set(0, 1.8, 0); g.add(slab);
    const cov = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 16)); cov.position.set(0, 0.006, 0); g.add(cov);
    const f = collisionField(THREE, g), vy = Math.sqrt(2 * G * 5), tl = (2 * vy) / G;
    const y1 = 0.02 + vy * (tl / 10) - 0.5 * G * (tl / 10) ** 2;
    expect(y1 > 1.7 && y1 < 1.9).toBe(true);   // step 1 lands in the slab
    const hit = firstHit(f, flight(0, 0, 0, vy, 0, 0.02), tl, tl, 10);
    expect(hit?.up).toBe(true);
    expect(0.02 + vy * hit.t - 0.5 * G * hit.t * hit.t).toBeLessThan(1.75);
  });
});
