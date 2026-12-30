import { describe, expect, it } from "vitest";
import { EYE, STEP, aimOf, camAt, look, walk } from "../src/walk.js";
import { buildRenderScene } from "../src/project.js";

const flat = () => 0;
const start = () => camAt({ x: 0, y: EYE, z: 0 }, 0, 0);   // looking along +z

describe("walk through", () => {
  it("walks forward at walking pace and keeps the eye height", () => {
    const c = walk(start(), { f: 1 }, 1, flat);
    expect(c.position.z).toBeCloseTo(1.4, 3);
    expect(c.position.y).toBeCloseTo(EYE, 3);
    expect(walk(start(), { f: 1, run: true }, 1, flat).position.z).toBeGreaterThan(4);
  });
  it("follows the ground and climbs steps", () => {
    const slope = (x, z) => z * 0.1, c = walk(start(), { f: 1 }, 2, slope);
    expect(c.position.y).toBeCloseTo(EYE + 0.28, 2);
    const step = (x, z, from) => (z > 0.5 && from >= STEP * 0.5 ? STEP * 0.6 : 0);
    expect(walk(start(), { f: 1 }, 1, step).position.y).toBeGreaterThan(EYE);
  });
  it("stops at a wall", () => {
    const wall = (x, z, from) => (z > 0.5 ? (from > 2 ? 2 : null) : 0);
    const c = walk(start(), { f: 1 }, 1, wall);
    expect(c.position.z).toBeLessThan(0.5);
  });
  it("looks round without moving", () => {
    const c = look(start(), 100, 0);
    expect(c.position).toEqual(start().position);
    expect(Math.abs(aimOf(c).yaw)).toBeGreaterThan(0.3);
  });
});

describe("terrain as the ground", () => {
  const source = { level: () => 1, pan: () => 0, tilt: () => 0, roll: () => 0, color: () => null, fan: () => 90 };
  it("leaves the grey blank ground out when a site model brings a terrain", () => {
    const base = { fixtures: [], geometry: null, params: { depth: 1 }, poolType: "polygon", basins: [], blankSite: true, source };
    const plain = buildRenderScene({ ...base }), terrain = buildRenderScene({ ...base, options: { terrain: true } });
    expect(plain.envMeshes.some((m) => m.userData.blankGround)).toBe(true);
    expect(terrain.envMeshes.some((m) => m.userData.blankGround)).toBe(false);
  });
});
