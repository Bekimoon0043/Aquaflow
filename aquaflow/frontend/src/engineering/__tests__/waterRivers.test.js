import { describe, it, expect } from "vitest";
import {
  normalizeRiver, riversOf, createRiver, clampLevels, stepCandidates, setStep, heldPoints, relevel, riverInWorld, riverRuns, riverRibbons,
  riverWidth, riverLength, RIVER_DEFAULTS, STEP_MIN,
} from "../waterRivers";
import { fallSheet } from "../waterFalls";
import useEngineeringStore from "../../store/engineeringStore";

// A river written by a script (frontend/scripts/riverpark-plan.mjs): no beds, a step after point 2.
const SCRIPTED = { id: "river", type: "river", name: "River", depth: 0.7, speed: 0.75, flow: 110, banks: true, path: [
  { x: 12.5, y: -20, level: 1.2, width: 4.2 }, { x: 19, y: -19.4, level: 1.16, width: 4.4 },
  { x: 28.6, y: -10.5, level: 1.02, width: 5.2, drop: 0.6 }, { x: 29.6, y: -5, level: 0.4, width: 5 }, { x: 18, y: 10.5, level: 0, width: 5 },
] };

describe("rivers: project data", () => {
  it("reads a river as AquaFlow Render does and keeps what a script wrote", () => {
    const r = normalizeRiver(SCRIPTED);
    expect(r).toMatchObject({ type: "river", id: "river", depth: 0.7, speed: 0.75, flow: 110, banks: true });
    expect(r.path.map((p) => [p.x, p.y, p.level, p.width, p.drop])).toEqual(SCRIPTED.path.map((p) => [p.x, p.y, p.level, p.width, p.drop]));
    expect(normalizeRiver({ type: "river", path: [{ x: 0, y: 0 }] })).toBeNull();
    // Render's defaults where a field is missing: width 3, depth 0.6, speed 0.6, no banks
    const bare = normalizeRiver({ type: "river", id: "r", path: [{ x: 0, y: 0, level: 1 }, { x: "4", y: 0, level: "0.5" }] });
    expect(bare).toMatchObject({ depth: 0.6, speed: 0.6, banks: false, path: [{ x: 0, y: 0, level: 1, width: 3 }, { x: 4, y: 0, level: 0.5, width: 3 }] });
    expect("flow" in bare).toBe(false);
    expect(riversOf([{ type: "flow" }, SCRIPTED, { type: "fall" }]).length).toBe(1);
  });

  it("makes a river from points clicked on the bed: the water stands the depth above them", () => {
    const r = createRiver([{ x: 0, y: 0, level: 2, onSurface: true }, { x: 5, y: 0, level: 1.9, onSurface: true }, { x: 10, y: 1, level: 1.8, onSurface: false }],
      [{ id: "river-1", name: "River 1" }], { width: 4 });
    expect(r).toMatchObject({ type: "river", id: "river-2", name: "River 2", depth: RIVER_DEFAULTS.depth, speed: RIVER_DEFAULTS.speed, flow: RIVER_DEFAULTS.flow, banks: false });
    expect(r.path).toEqual([{ x: 0, y: 0, level: 2.35, width: 4, bed: 2 }, { x: 5, y: 0, level: 2.25, width: 4, bed: 1.9 }, { x: 10, y: 1, level: 2.15, width: 4, bed: 1.8 }]);
    // stone banks: on for a river clicked on bare ground only
    expect(createRiver([{ x: 0, y: 0, level: 0 }, { x: 4, y: 0, level: 0 }], []).banks).toBe(true);
    expect(createRiver([{ x: 0, y: 0, level: 0 }, { x: 4, y: 0, level: 0 }], [], { banks: false }).banks).toBe(false);
    expect(createRiver([{ x: 0, y: 0, level: 0 }], [])).toBeNull();
  });

  it("never lets the water run uphill", () => {
    const { path, clamped } = clampLevels([{ level: 2 }, { level: 2.3 }, { level: 1.5, drop: 0.4 }, { level: 1.4 }, { level: 0.5 }]);
    expect(path.map((p) => p.level)).toEqual([2, 2, 1.5, 1.1, 0.5]);       // after a step, at most the step's foot
    expect(clamped).toEqual([1, 3]);
    const r = createRiver([{ x: 0, y: 0, level: 1 }, { x: 4, y: 0, level: 1.4, onSurface: true }, { x: 8, y: 0, level: 0.8 }], []);
    expect(r.path.map((p) => p.level)).toEqual([1.35, 1.35, 1.15]);
    expect(heldPoints(r)).toEqual([{ index: 1, bed: 1.4, level: 1.35 }]);
  });

  it("offers a drop of more than 0.3 m as a step, and makes it one", () => {
    const r = createRiver([{ x: 0, y: 0, level: 3 }, { x: 3, y: 0, level: 2.9 }, { x: 4, y: 0, level: 2.2 }, { x: 8, y: 0, level: 2.0 }, { x: 9, y: 0, level: 1.75 }], []);
    expect(STEP_MIN).toBe(0.3);
    expect(stepCandidates(r.path)).toEqual([{ index: 1, drop: 0.7 }]);       // 0.2 and 0.25 m stay rapids
    const s = setStep(r, 1);
    expect(s.path[1].drop).toBe(0.7);
    expect(stepCandidates(s.path)).toEqual([]);
    expect("drop" in setStep(s, 1, false).path[1]).toBe(false);
    expect(r.path[1].drop).toBeUndefined();                                // the river itself is not changed
  });

  it("changes the depth over the beds clicked, and moves a scripted river with it", () => {
    const r = createRiver([{ x: 0, y: 0, level: 1 }, { x: 4, y: 0, level: 0.5 }], []);
    expect(relevel({ ...r, depth: 0.8 }).path.map((p) => p.level)).toEqual([1.8, 1.3]);
    const s = relevel(normalizeRiver(SCRIPTED));
    expect(s.path.map((p) => p.level)).toEqual(SCRIPTED.path.map((p) => p.level));   // no beds: kept as written
    expect(s.path[2].drop).toBe(0.6);
  });

  it("goes into the world frame and is cut into runs at its steps, as Render cuts it", () => {
    const w = riverInWorld(SCRIPTED, (p) => ({ x: p.x - 10, z: p.y + 20 }));
    expect(w.path[0]).toEqual({ x: 2.5, z: 0, level: 1.2, width: 4.2 });
    const { runs, steps } = riverRuns(w);
    expect(runs.length).toBe(2);
    expect(runs[0].length).toBe(3); expect(runs[1][0].level).toBeCloseTo(0.42, 6);   // the run below starts at the foot of the step
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({ level: 1.02, drop: 0.6, flow: 110, side: "left" });
    // the step pours downstream: the sheet ends further along the river than its lip
    const sh = fallSheet(steps[0]), last = sh.positions.length - 3, p2 = w.path[2], p3 = w.path[3];
    const along = (x, z) => (x - p2.x) * (p3.x - p2.x) + (z - p2.z) * (p3.z - p2.z);
    expect(along(sh.positions[last], sh.positions[last + 2])).toBeGreaterThan(0);
    expect(riverWidth(normalizeRiver(SCRIPTED))).toBeCloseTo(4.76, 2);
    expect(riverLength(w)).toBeGreaterThan(40);
  });

  it("draws a ribbon at the river's levels, sloped and stepped", () => {
    const w = riverInWorld(SCRIPTED, (p) => ({ x: p.x, z: p.y }));
    const ribbons = riverRibbons(w);
    expect(ribbons.length).toBe(2);
    const ys = (r) => { const out = []; for (let i = 1; i < r.positions.length; i += 3) out.push(r.positions[i]); return out; };
    expect(Math.max(...ys(ribbons[0]))).toBeCloseTo(1.2, 3); expect(Math.min(...ys(ribbons[0]))).toBeCloseTo(1.02, 3);
    expect(Math.max(...ys(ribbons[1]))).toBeCloseTo(0.42, 3); expect(Math.min(...ys(ribbons[1]))).toBeCloseTo(0, 3);
    expect(ribbons[0].indices.length % 3).toBe(0);
    expect(Math.max(...ribbons[0].indices)).toBeLessThan(ribbons[0].positions.length / 3);
    // as wide as the river: the first row spans 4.2 m
    const r0 = ribbons[0].positions, k = 8 * 3;
    expect(Math.hypot(r0[k] - r0[0], r0[k + 2] - r0[2])).toBeCloseTo(4.2, 2);
  });

  it("survives a save and a reopen of the project unchanged", () => {
    const made = createRiver([{ x: 1, y: 2, level: 0.3, onSurface: true }, { x: 6, y: 2, level: -0.2, onSurface: true }], []);
    const st = useEngineeringStore.getState();
    st.loadProject({ name: "t", id: "t", pool_type: "circle", params: {}, water_features: [SCRIPTED, made, { type: "fall", id: "fall-1", lip: [{ x: 0, y: 0 }, { x: 1, y: 0 }], level: 1, drop: 1 }] });
    const saved = JSON.parse(JSON.stringify(useEngineeringStore.getState().getProjectPayload()));
    expect(saved.water_features[0]).toEqual(SCRIPTED);
    expect(saved.water_features[1]).toEqual(made);
    useEngineeringStore.getState().loadProject(saved);
    expect(riversOf(useEngineeringStore.getState().waterFeatures)).toEqual(riversOf([SCRIPTED, made]));
  });
});
