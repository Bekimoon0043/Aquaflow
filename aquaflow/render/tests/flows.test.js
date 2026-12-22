import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildRenderScene, flowBeds, withKept } from "../src/project.js";
import { flowMapTextures } from "../src/engine/engine.js";
import { GEO_FRAG } from "../src/engine/siteShaders.js";
import { FLOW_HEADROOM } from "@af/engineering/waterFlow.js";

const source = { level: () => 1, pan: () => 0, tilt: () => 0, roll: () => 0, color: () => null, fan: () => 90 };
// A pool that does not sit on the plan's zero, so plan and world frame differ.
const square = [{ x: 10, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 10 }, { x: 10, y: 10 }];
const build = (waterFeatures) => buildRenderScene({ fixtures: [], geometry: { type: "polygon", closed: true, points: square }, params: {}, poolType: "polygon", basins: [], source, waterFeatures });
const stream = { type: "flow", id: "flow-1", name: "Stream 1", shape: "path", path: [{ x: 30, y: 4, level: 0.5 }, { x: 36, y: 4, level: 0.2 }], width: 1.5, radius: 3, speed: 0.6, amount: 0.8 };
const spring = { type: "flow", id: "flow-2", name: "Spring 1", shape: "spread", path: [{ x: 40, y: 12, level: 0.3 }, { x: 99, y: 99, level: 9 }], width: 1.2, radius: 2.5, speed: 99, amount: 0.5 };
const river = { type: "river", id: "r", path: [{ x: 0, y: 30, level: 1, width: 3 }, { x: 10, y: 30, level: 0.8, width: 3 }] };

/** The map's texel at a world point: [a, b] (4 floats each). */
const texel = (m, x, z) => {
  const w = m.a.image.width, h = m.a.image.height, i = Math.floor(((x - m.box.x) / m.box.z) * w), k = Math.floor(((z - m.box.y) / m.box.w) * h), o = (k * w + i) * 4;
  return [Array.from(m.a.image.data.slice(o, o + 4)), Array.from(m.b.image.data.slice(o, o + 4))];
};

describe("drawn water flows", () => {
  it("a flow in water_features reaches the scene in the world frame, its numbers in range", () => {
    const s = build([stream, spring]), c = s.center;
    expect(Math.abs(c.cx) + Math.abs(c.cy)).toBeGreaterThan(1);          // the frames really differ
    expect(s.flows).toHaveLength(2);
    expect(s.flows[0]).toMatchObject({ id: "flow-1", shape: "path", width: 1.5, speed: 0.6, amount: 0.8 });
    expect(s.flows[0].path).toEqual([{ x: 30 - c.cx, z: 4 - c.cy, level: 0.5 }, { x: 36 - c.cx, z: 4 - c.cy, level: 0.2 }]);
    // a spring is its first point only; a speed out of range is brought back
    expect(s.flows[1].path).toEqual([{ x: 40 - c.cx, z: 12 - c.cy, level: 0.3 }]);
    expect(s.flows[1].speed).toBeLessThanOrEqual(3); expect(s.flows[1].radius).toBe(2.5);
  });

  it("no flows: no flow list entries and no map; a broken flow is left out", () => {
    expect(build([]).flows).toEqual([]); expect(build(undefined).flows).toEqual([]);
    expect(build([{ type: "flow", shape: "path", path: [{ x: 1, y: 1, level: 0 }] }]).flows).toEqual([]);   // a stream needs two points
    expect(flowMapTextures([])).toBeNull(); expect(flowMapTextures(undefined)).toBeNull(); expect(flowMapTextures(build([river]).flows)).toBeNull();
  });

  it("flows and the other water features do not disturb each other", () => {
    const alone = build([river]), both = build([stream, river, spring]);
    expect(both.rivers).toHaveLength(alone.rivers.length); expect(alone.rivers.length).toBeGreaterThan(0);
    expect(both.sheets).toHaveLength(alone.sheets.length); expect(both.envMeshes).toHaveLength(alone.envMeshes.length);
    expect(both.flows.map((f) => f.id)).toEqual(["flow-1", "flow-2"]);
  });

  it("the flow map lies over the flows: water, direction and speed on a stream, dry beside it", () => {
    const s = build([stream, spring]), m = flowMapTextures(s.flows), [f, g] = s.flows;
    // white water and wave fronts of each flow, as half in 8 bit (1 when the flow does not say)
    expect(m.k.type).toBe(THREE.UnsignedByteType); expect(m.k.image.width).toBe(m.a.image.width);
    const kAt = (x, z) => { const w = m.k.image.width, h = m.k.image.height, i = Math.floor(((x - m.box.x) / m.box.z) * w), j = Math.floor(((z - m.box.y) / m.box.w) * h); return Array.from(m.k.image.data.slice((j * w + i) * 4, (j * w + i) * 4 + 2)); };
    expect(kAt(f.path[0].x + 1, f.path[0].z)).toEqual([128, 128]);
    const m2 = flowMapTextures(build([{ ...stream, foam: 2, waves: 0 }]).flows); expect(Array.from(m2.k.image.data).some((v, i) => i % 4 === 0 && v === 255)).toBe(true); expect(Array.from(m2.k.image.data).every((v, i) => i % 4 !== 1 || v === 0)).toBe(true);
    for (const t of [m.a, m.b]) { expect(t.type).toBe(THREE.FloatType); expect(t.format).toBe(THREE.RGBAFormat); expect(t.magFilter).toBe(THREE.LinearFilter); expect(t.wrapS).toBe(THREE.ClampToEdgeWrapping); }
    // the box holds both flows
    expect(m.box.x).toBeLessThan(f.path[0].x); expect(m.box.x + m.box.z).toBeGreaterThan(g.path[0].x + g.radius);
    expect(m.box.y).toBeLessThan(f.path[0].z - f.width / 2); expect(m.box.y + m.box.w).toBeGreaterThan(g.path[0].z + g.radius);
    // the middle of the stream: 3 m run, on the centreline, full water, running +x at its own speed
    const [a, b] = texel(m, f.path[0].x + 3, f.path[0].z);
    expect(a[0]).toBeGreaterThan(2.8); expect(a[0]).toBeLessThan(3.2); expect(Math.abs(a[1])).toBeLessThan(0.1); expect(a[2]).toBeCloseTo(0.8, 1);
    expect(a[3]).toBeCloseTo(0.5 + FLOW_HEADROOM, 5);                    // ceiling: the higher end plus headroom
    expect(b[0]).toBeCloseTo(1, 3); expect(b[1]).toBeCloseTo(0, 3); expect(b[2]).toBe(0); expect(b[3]).toBeCloseTo(0.6, 5);
    // beside the stream: dry
    expect(texel(m, f.path[0].x + 3, f.path[0].z + 1.2)[0][2]).toBe(0);
    // the spring: marked as a spread, running outward
    const [sa, sb] = texel(m, g.path[0].x, g.path[0].z + 1);
    expect(sa[2]).toBeGreaterThan(0.3); expect(sb[2]).toBe(1); expect(sb[1]).toBeGreaterThan(0.9);
  });

  it("flows far apart along one direction keep fine texels", () => {
    const far = { ...stream, id: "flow-9", path: [{ x: 330, y: 4, level: 0 }, { x: 336, y: 4, level: 0 }] };
    const m = flowMapTextures(build([stream, far]).flows);
    expect(m.cell).toBeLessThan(0.05); expect(m.a.image.width * m.a.image.height).toBeLessThan(1536 * 1536 * 1.05);
    expect(flowMapTextures(build([stream, far]).flows, 2048).a.image.width).toBeLessThanOrEqual(2048);   // never wider than the card takes
  });

  it("a flow on open ground gets a bed at its clicked levels; one with a surface under it does not", () => {
    const s = build([stream, spring]), [f, g] = s.flows;
    const beds = flowBeds(s.flows, []);
    expect(beds).toHaveLength(2);
    const bb = new THREE.Box3().setFromObject(beds[0]);
    expect(bb.min.x).toBeCloseTo(f.path[0].x, 1); expect(bb.max.x).toBeCloseTo(f.path[1].x, 1);
    expect(bb.max.z - bb.min.z).toBeCloseTo(f.width, 1); expect(bb.max.y).toBeCloseTo(0.5, 5); expect(bb.min.y).toBeCloseTo(0.2, 5);
    expect(beds[0].geometry.index.count).toBeGreaterThan(0); expect(beds[0].geometry.attributes.normal).toBeTruthy();
    const sb = new THREE.Box3().setFromObject(beds[1]);
    expect(sb.max.x - sb.min.x).toBeCloseTo(2 * g.radius, 1); expect(sb.min.y).toBeCloseTo(0.3, 5); expect(sb.max.y).toBeCloseTo(0.3, 5);
    // paving under the stream: it carries the water itself
    const plane = (y) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(10, 6).rotateX(-Math.PI / 2)); p.position.set(f.path[0].x + 3, y, f.path[0].z); p.updateMatrixWorld(true); return p; };
    expect(flowBeds(s.flows, [plane(0.3)]).map((o) => o.userData.flowBed)).toEqual(["flow-2"]);
    // a roof over it is no ground
    expect(flowBeds([f], [plane(4)])).toHaveLength(1);
  });

  it("the site shader reads the flow map", () => {
    for (const u of ["tFlowA", "tFlowB", "uFlowBox"]) expect(GEO_FRAG).toContain(u);
    expect(GEO_FRAG).toContain(`#define FLOW_HEADROOM ${FLOW_HEADROOM.toFixed(3)}`);
  });
});

describe("water features an older Studio dropped", () => {
  it("come back from the copy a site model keeps, next to what the project lists now", () => {
    const fall = { type: "fall", id: "terrace-veil" }, flow = { type: "flow", id: "flow-1" };
    expect(withKept([flow], [fall, { type: "flow", id: "flow-1", old: true }])).toEqual([flow, fall]);   // the project's own entry wins
    expect(withKept([], [fall])).toEqual([fall]);
    expect(withKept([flow], undefined)).toEqual([flow]);
  });
});
