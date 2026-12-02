import { describe, expect, it } from 'vitest';
import { createStreamMesh, createStreamWriter, streamSegments, streamWidth } from '../streamRibbons';

const segmentsOf = (mesh) => {
  const g = mesh.geometry, out = [];
  for (let i = 0; i < g.instanceCount; i += 1) {
    out.push({ a: Array.from(g.attributes.aStart.array.slice(i * 3, i * 3 + 3)), b: Array.from(g.attributes.aEnd.array.slice(i * 3, i * 3 + 3)) });
  }
  return out;
};

describe('continuous water streams', () => {
  it('joins consecutive samples into segments and starts a new stream after a cut', () => {
    const mesh = createStreamMesh(16), w = createStreamWriter(mesh);
    w.point(0, 0, 0, 0.1, 1, 1, 1); w.point(0, 1, 0, 0.1, 1, 1, 1); w.point(0, 2, 0, 0.1, 1, 1, 1);
    w.cut();
    // A switched-off gap: the next stream must not be joined to the last one.
    w.point(5, 0, 0, 0.1, 1, 1, 1); w.point(5, 1, 0, 0.1, 1, 1, 1);
    expect(w.finish()).toBe(3);
    expect(segmentsOf(mesh)).toEqual([
      { a: [0, 0, 0], b: [0, 1, 0] }, { a: [0, 1, 0], b: [0, 2, 0] }, { a: [5, 0, 0], b: [5, 1, 0] },
    ]);
  });

  it('skips unlit segments and stops at the buffer size', () => {
    const mesh = createStreamMesh(2), w = createStreamWriter(mesh);
    w.point(0, 0, 0, 0.1, 0, 0, 0); w.point(0, 1, 0, 0.1, 0, 0, 0);   // dark water: nothing to draw
    w.point(0, 2, 0, 0.1, 1, 0, 0); w.point(0, 3, 0, 0.1, 1, 0, 0); w.point(0, 4, 0, 0.1, 1, 0, 0); w.point(0, 5, 0, 0.1, 1, 0, 0);
    expect(w.full).toBe(true);
    expect(w.finish()).toBe(2);
    expect(mesh.geometry.instanceCount).toBe(2);
  });

  it('shares the segment budget across a crowded show and gives swinging heads finer curves', () => {
    expect(streamSegments({ activeJets: 1, outlets: 1 })).toBe(28);
    expect(streamSegments({ activeJets: 1, outlets: 1, swing: true })).toBe(48);
    expect(streamSegments({ activeJets: 10000, outlets: 1 })).toBe(12);
    expect(streamSegments({ activeJets: 100, outlets: 35 })).toBe(4);       // a Vario head's many outlets
    // The whole show never exceeds the budget by more than the per-jet floor.
    const jets = 1200, outlets = 3, per = streamSegments({ activeJets: jets, outlets });
    expect(jets * outlets * (per + 1)).toBeLessThan(200000);
  });

  it('a stream widens as it breaks up into spray, and a spraying head is wider than a glassy jet', () => {
    expect(streamWidth(10, 1)).toBeCloseTo(streamWidth(10, 0) * 2.2, 6);
    expect(streamWidth(10, 0.5)).toBeGreaterThan(streamWidth(10, 0));
    expect(streamWidth(10, 0, 0.11)).toBeGreaterThan(streamWidth(10, 0, 0.015));
    expect(streamWidth(500, 0)).toBeCloseTo(0.6, 6);                     // capped for very tall shooters
    expect(streamWidth(8, 0)).toBeCloseTo(0.312, 6);                     // an 8 m jet: core plus lit sheath (Depence R4)
    expect(streamWidth(14, 0)).toBeCloseTo(0.396, 6);                    // a 14 m jet reads ~0.4 m wide
  });

  it('an air blast is a thick foaming column, much wider than any water jet', () => {
    expect(streamWidth(50, 0, 0.02, true)).toBeCloseTo(1.4, 6);
    expect(streamWidth(20, 0, 0.02, true)).toBeGreaterThan(streamWidth(500, 0) * 1.5);
    expect(streamWidth(50, 1, 0.02, true)).toBeCloseTo(4.9, 6);           // spreads wide as it breaks up
  });

  it('draws: the quad is the geometry position attribute (three.js counts vertices from it)', () => {
    const mesh = createStreamMesh(4);
    expect(mesh.geometry.attributes.position.count).toBe(6);
  });
});
