import { describe, it, expect } from "vitest";
import {
  normalizeFlow, flowsOf, createFlow, reverseFlow, flowInWorld, flowCenterline, flowBounds, scanFlow,
  createHeightGrid, rasterTriangle, heightAt, drapeFlow, buildFlowMap, FLOW_LIFT, FLOW_HEADROOM,
} from "../waterFlow";

const stream = (over = {}) => ({ type: "flow", id: "f1", shape: "path", width: 2, speed: 0.6, amount: 1,
  path: [{ x: 0, z: 0, level: 1 }, { x: 10, z: 0, level: 1 }], ...over });
const spring = (over = {}) => ({ type: "flow", id: "s1", shape: "spread", radius: 3, speed: 0.6, amount: 1, path: [{ x: 5, z: 5, level: 2 }], ...over });
/** Fill a grid from a height function, as two triangles per square metre. */
function fill(grid, fn, x0 = -20, x1 = 30, step = 1) {
  for (let x = x0; x < x1; x += step) for (let z = x0; z < x1; z += step) {
    rasterTriangle(grid, x, fn(x, z), z, x + step, fn(x + step, z), z, x, fn(x, z + step), z + step);
    rasterTriangle(grid, x + step, fn(x + step, z), z, x + step, fn(x + step, z + step), z + step, x, fn(x, z + step), z + step);
  }
}

describe("water flow: project data", () => {
  it("keeps a usable flow and puts numbers in range", () => {
    const f = normalizeFlow({ type: "flow", shape: "path", path: [{ x: 0, y: 0 }, { x: 5, y: 1, level: "0.4" }, { x: "bad" }], width: 500, speed: -1 });
    expect(f.path).toEqual([{ x: 0, y: 0, level: 0 }, { x: 5, y: 1, level: 0.4 }]);
    expect(f.width).toBe(30); expect(f.speed).toBe(0.05); expect(f.amount).toBe(0.8);
  });
  it("drops what cannot be drawn and what is not a flow", () => {
    expect(normalizeFlow({ type: "flow", shape: "path", path: [{ x: 0, y: 0 }] })).toBeNull();
    expect(normalizeFlow({ type: "river", path: [{ x: 0, y: 0 }, { x: 1, y: 1 }] })).toBeNull();
    expect(flowsOf([{ type: "fall" }, { type: "flow", shape: "spread", path: [{ x: 1, y: 2, level: 3 }] }]).length).toBe(1);
  });
  it("names new flows after the ones already there", () => {
    const a = createFlow("path", [{ x: 0, y: 0, level: 0 }, { x: 3, y: 0, level: 0 }], []);
    const b = createFlow("path", [{ x: 0, y: 1, level: 0 }, { x: 3, y: 1, level: 0 }], [a]);
    const c = createFlow("spread", [{ x: 0, y: 0, level: 1 }], [a, b]);
    expect([a.id, a.name, b.id, b.name, c.name]).toEqual(["flow-1", "Stream 1", "flow-2", "Stream 2", "Spring 1"]);
    expect(c.shape).toBe("spread"); expect(c.id).toBe("flow-3");
  });
  it("reverses a stream and moves a flow into the world frame", () => {
    const f = createFlow("path", [{ x: 1, y: 2, level: 0.5 }, { x: 4, y: 6, level: 0 }], []);
    expect(reverseFlow(f).path[0]).toEqual({ x: 4, y: 6, level: 0 });
    const w = flowInWorld(f, (p) => ({ x: p.x - 10, z: p.y - 20 }));
    expect(w.path).toEqual([{ x: -9, z: -18, level: 0.5 }, { x: -6, z: -14, level: 0 }]);
  });
});

describe("water flow: geometry", () => {
  it("rounds corners, keeps the ends and measures the run", () => {
    const line = flowCenterline(stream({ path: [{ x: 0, z: 0, level: 2 }, { x: 4, z: 0, level: 2 }, { x: 4, z: 4, level: 0 }] }), 0.25);
    expect(line[0]).toMatchObject({ x: 0, z: 0, s: 0 }); expect(line.at(-1)).toMatchObject({ x: 4, z: 4 });
    expect(line.at(-1).s).toBeGreaterThan(7); expect(line.at(-1).s).toBeLessThan(8);
    for (let i = 1; i < line.length; i++) expect(line[i].s).toBeGreaterThan(line[i - 1].s);
    // the ceiling stays above the higher end of each stretch
    for (const p of line) expect(p.top).toBeGreaterThanOrEqual(p.level + FLOW_HEADROOM - 1e-9);
  });
  it("covers exactly its footprint, with flow coordinates", () => {
    const grid = { x0: -2, z0: -3, cell: 0.1, nx: 140, nz: 60 }, seen = new Map();
    scanFlow(stream(), grid, (j, c) => seen.set(j, { ...c }));
    const at = (x, z) => seen.get(Math.floor((z - grid.z0) / grid.cell) * grid.nx + Math.floor((x - grid.x0) / grid.cell));
    expect(at(5, 0.5)).toMatchObject({ ox: 1, oz: 0 });
    expect(at(5, 0.5).s).toBeCloseTo(5.05, 1);
    expect(Math.abs(at(5, 0.55).across)).toBeCloseTo(0.55, 1);
    expect(Math.sign(at(5, 0.55).across)).toBe(-Math.sign(at(5, -0.55).across));
    expect(at(5, 1.5)).toBeUndefined(); expect(at(-1.5, 0)).toBeUndefined();
    expect(at(5, 0.05).fade).toBeGreaterThan(0.95); expect(at(5, 0.95).fade).toBeLessThan(0.4);
    expect(at(0.05, 0).fade).toBeLessThan(0.3);          // the water starts thin
  });
  it("drapes a stream over a stepped surface and leaves overhead things out", () => {
    const f = stream(), grid = createHeightGrid(f);
    fill(grid, (x) => (x < 5 ? 1 : 0.4));                       // a drop between x = 4 and 5
    rasterTriangle(grid, -5, 6, -5, 20, 6, -5, 5, 6, 20);        // a roof 5 m above: not part of it
    expect(heightAt(grid, 2, 0)).toBeCloseTo(1, 5); expect(heightAt(grid, 8, 0.4)).toBeCloseTo(0.4, 5);
    const film = drapeFlow(f, (x, z) => heightAt(grid, x, z));
    expect(film.bare).toBe(false); expect(film.indices.length).toBeGreaterThan(300);
    for (let i = 0; i < film.positions.length; i += 3) {
      const x = film.positions[i], y = film.positions[i + 1];
      if (x < 3.9) expect(y).toBeCloseTo(1 + FLOW_LIFT, 4);
      if (x > 5.2) expect(y).toBeCloseTo(0.4 + FLOW_LIFT, 4);
    }
  });
  it("lies flat at the clicked levels on open ground", () => {
    const film = drapeFlow(stream({ path: [{ x: 0, z: 0, level: 0 }, { x: 6, z: 0, level: 0 }] }), () => NaN);
    expect(film.bare).toBe(true);
    for (let i = 1; i < film.positions.length; i += 3) expect(film.positions[i]).toBeCloseTo(FLOW_LIFT, 5);
    expect(film.indices.length % 3).toBe(0);
  });
  it("cuts the film where the model ends", () => {
    const f = stream(), grid = createHeightGrid(f);
    fill(grid, () => 1, -20, 6);                                 // the model stops at x = 6
    const film = drapeFlow(f, (x, z) => heightAt(grid, x, z));
    let far = 0; for (const i of film.indices) far = Math.max(far, film.positions[i * 3]);
    expect(far).toBeGreaterThan(5.5); expect(far).toBeLessThan(6.6);
  });
  it("spreads a spring outward from its point", () => {
    const f = spring(), grid = createHeightGrid(f);
    fill(grid, (x, z) => 2 - 0.1 * Math.hypot(x - 5, z - 5));    // a low cone
    const film = drapeFlow(f, (x, z) => heightAt(grid, x, z));
    let rMax = 0; for (let i = 0; i < film.positions.length; i += 3) rMax = Math.max(rMax, Math.hypot(film.positions[i] - 5, film.positions[i + 2] - 5));
    expect(rMax).toBeCloseTo(3, 3);
    expect(film.fades[0]).toBe(1); expect(film.fades.at(-1)).toBe(0);
    expect(Math.max(...film.uvs.filter((_, i) => i % 2 === 0))).toBe(1);   // the seam closes the ring
  });
  it("stays within a vertex budget on a very long stream", () => {
    const film = drapeFlow(stream({ width: 6, path: [{ x: 0, z: 0, level: 0 }, { x: 900, z: 0, level: 0 }] }), null, { maxVerts: 20000 });
    expect(film.positions.length / 3).toBeLessThanOrEqual(20100);
  });
});

describe("water flow: the map AquaFlow Render reads", () => {
  it("is null without flows", () => { expect(buildFlowMap([])).toBeNull(); expect(buildFlowMap([stream({ amount: 0 })])).toBeNull(); });
  it("holds direction, run, amount and ceiling per texel", () => {
    const m = buildFlowMap([stream(), spring({ path: [{ x: 5, z: 12, level: 2 }] })], { texel: 0.1 });
    expect(flowBounds(stream()).x0).toBe(-1);
    const px = (x, z) => (Math.floor((z - m.box.z0) / m.cell) * m.w + Math.floor((x - m.box.x0) / m.cell)) * 4;
    const o = px(5, 0.05);
    expect(m.a[o]).toBeCloseTo(5.05, 1); expect(m.a[o + 2]).toBeGreaterThan(0.95); expect(m.a[o + 3]).toBeCloseTo(1 + FLOW_HEADROOM, 5);
    expect([m.b[o], m.b[o + 1], m.b[o + 2]]).toEqual([1, 0, 0]); expect(m.b[o + 3]).toBeCloseTo(0.6, 5);
    const s = px(6.05, 12.05);                                    // 1 m east of the spring
    expect(m.b[s]).toBeGreaterThan(0.99); expect(m.b[s + 2]).toBe(1); expect(m.a[s]).toBeCloseTo(1.05, 1);
    expect(m.a[px(5, 6) + 2]).toBe(0);                            // dry between them
  });
});
