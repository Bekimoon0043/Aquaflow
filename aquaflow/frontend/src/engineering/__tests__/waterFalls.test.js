import { describe, it, expect } from "vitest";
import {
  normalizeFall, fallsOf, createFall, createSpout, fallInWorld, fallSpeed, fallReach, weirSpeed, lipPoints, lipWidth, withLipWidth,
  fallSheet, probeFall, fallTiers, fallRun, stepRunOf,
} from "../waterFalls";

const fall = (over = {}) => ({ type: "fall", id: "fall-1", lip: [{ x: 0, z: 0 }, { x: 4, z: 0 }], level: 3, drop: 2, flow: 40, side: "left", style: "sheet", ...over });

describe("falls: project data", () => {
  it("keeps a usable fall, numbers in range, and what AquaFlow Render reads", () => {
    const f = normalizeFall({ type: "fall", id: "a", lip: [{ x: 0, y: 0 }, { x: "2", y: 1 }, { x: "bad" }], level: "2.5", drop: 500, flow: 0, side: "right", style: "rain", fixtureId: "weir-1" });
    expect(f).toMatchObject({ lip: [{ x: 0, y: 0 }, { x: 2, y: 1 }], level: 2.5, drop: 80, flow: 2, side: "right", style: "rain", fixtureId: "weir-1" });
    expect("speed" in f).toBe(false);
    expect(normalizeFall({ type: "fall", lip: [{ x: 0, y: 0 }] })).toBeNull();
    expect(fallsOf([{ type: "flow" }, { type: "fall", lip: [{ x: 0, y: 0 }, { x: 1, y: 0 }] }]).length).toBe(1);
  });
  it("makes a waterfall from the clicked edge", () => {
    const f = createFall([{ x: 1, y: 2, level: 3 }, { x: 5, y: 2, level: 3.4 }], [{ id: "fall-1", name: "Waterfall 1" }], { drop: 2.5, side: "right" });
    expect(f).toMatchObject({ id: "fall-2", name: "Waterfall 2", level: 3.2, drop: 2.5, side: "right", flow: 40, style: "sheet" });
  });
  it("makes a spout that lands where the designer clicked", () => {
    const s = createSpout({ x: 0, y: 0, level: 2 }, { x: 1.5, y: 0, level: 0.2 }, [], { width: 0.2 });
    expect(s).toMatchObject({ name: "Spout 1", spout: true, level: 2, drop: 1.8, side: "left" });
    expect("width" in s).toBe(false);
    expect(lipWidth(s)).toBeCloseTo(0.2, 3);
    expect(fallReach(s).reach).toBeCloseTo(1.5, 2);                       // thrown exactly that far
    const w = fallInWorld(s, (p) => ({ x: p.x, z: p.y })), n = lipPoints(w)[0];
    expect(n.nx).toBeCloseTo(1, 5); expect(n.nz).toBeCloseTo(0, 5);        // and in that direction
    expect(createSpout({ x: 0, y: 0, level: 2 }, { x: 0, y: 0, level: 0 }, [])).toBeNull();
    expect(lipWidth(withLipWidth(s, 0.5))).toBeCloseTo(0.5, 3);
  });
  it("takes its speed from the flow unless one is given", () => {
    expect(fallSpeed(fall())).toBeCloseTo(weirSpeed(40), 6); expect(weirSpeed(40)).toBeGreaterThan(0.5); expect(weirSpeed(40)).toBeLessThan(1);
    expect(fallSpeed(fall({ speed: 3 }))).toBe(3);
  });
});

describe("falls: the sheet", () => {
  it("leaves the lip level and lands a drop below, thrown out by its speed", () => {
    const f = fall({ speed: 2 }), sh = fallSheet(f), { T, reach } = fallReach(f);
    expect(T).toBeCloseTo(Math.sqrt(4 / 9.81), 6); expect(reach).toBeCloseTo(2 * T, 6);
    const row = (j) => { const o = j * sh.cols * 3; return { y: sh.positions[o + 1], z: sh.positions[o + 2] }; };
    expect(row(0)).toEqual({ y: 3, z: 0 });
    expect(row(sh.rows).y).toBeCloseTo(1, 4); expect(Math.abs(row(sh.rows).z)).toBeCloseTo(reach, 4);
    expect(row(sh.rows + sh.foot).y).toBeCloseTo(1.02, 4);                // the white water at its foot lies on the ground
    expect(sh.length).toBe(4); expect(sh.indices.length % 3).toBe(0);
    expect(Math.max(...sh.uvs.filter((_, i) => i % 2 === 1))).toBe(2);
  });
  it("pours to the other side when turned", () => {
    const a = fallSheet(fall()), b = fallSheet(fall({ side: "right" })), last = a.rows * a.cols * 3 + 2;
    expect(Math.sign(a.positions[last])).toBe(-Math.sign(b.positions[last]));
  });
  it("keeps a narrow spout fine and a long edge within its columns", () => {
    expect(fallSheet(fall({ lip: [{ x: 0, z: 0 }, { x: 0.15, z: 0 }] })).cols).toBeGreaterThanOrEqual(6);
    expect(fallSheet(fall({ lip: [{ x: 0, z: 0 }, { x: 300, z: 0 }] })).cols).toBeLessThanOrEqual(402);
  });
});

describe("falls: which way and how far", () => {
  it("pours to the lower side and falls to the ground there", () => {
    // a terrace at 3 m for z > 0, ground at 0.5 m for z < 0; the lip runs along x
    const surface = (x, z) => (z > 0 ? 3 : 0.5);
    const lip = [{ x: 0, z: 0 }, { x: 4, z: 0 }], side = probeFall(lip, 3, surface);
    expect(side.drop).toBeCloseTo(2.5, 3);
    const n = lipPoints({ lip, side: side.side })[0]; expect(n.nz).toBeLessThan(0);   // toward the low ground
    expect(probeFall([{ x: 4, z: 0 }, { x: 0, z: 0 }], 3, surface).side).not.toBe(side.side);   // drawn the other way round: the other "side", same direction
  });
  it("falls to height 0 where nothing lies below, and takes 1 m on level ground", () => {
    expect(probeFall([{ x: 0, z: 0 }, { x: 2, z: 0 }], 4, () => NaN).drop).toBe(4);
    expect(probeFall([{ x: 0, z: 0 }, { x: 2, z: 0 }], 0.5, () => 0.5)).toMatchObject({ drop: 1, found: false });
    expect(probeFall([{ x: 0, z: 0 }, { x: 2, z: 0 }], 4, () => NaN).found).toBe(true);
  });
  it("pours out of the wall the edge was drawn on, and toward the viewer where the ground is the same", () => {
    const lip = [{ x: 0, z: 0 }, { x: 4, z: 0 }], flat = () => 0, dir = (side) => lipPoints({ lip, side })[0].nz;
    expect(dir(probeFall(lip, 3, flat, { face: { x: 0, z: 1 } }).side)).toBeGreaterThan(0);
    expect(dir(probeFall(lip, 3, flat, { face: { x: 0, z: -1 } }).side)).toBeLessThan(0);
    expect(dir(probeFall(lip, 3, flat, { face: { x: 0, z: 0 }, view: { x: 0.2, z: 0.9 } }).side)).toBeGreaterThan(0);
    expect(dir(probeFall(lip, 3, flat, { view: { x: 0, z: -1 } }).side)).toBeLessThan(0);
    // the wall wins over the ground, and the drop is the one on that side
    const stepped = (x, z) => (z > 0 ? 1 : 0), p = probeFall(lip, 3, stepped, { face: { x: 0, z: 1 } });
    expect(dir(p.side)).toBeGreaterThan(0); expect(p.drop).toBeCloseTo(2);
    // the lower ground wins over the viewer
    expect(dir(probeFall(lip, 3, stepped, { view: { x: 0, z: 1 } }).side)).toBeLessThan(0);
  });
});

describe("falls: cascade and white water", () => {
  it("keeps steps, step depth and white water in range; a spout has no steps", () => {
    expect(normalizeFall(fall({ steps: 99, stepRun: 50, foam: 9 }))).toMatchObject({ steps: 20, stepRun: 10, foam: 2 });
    const plain = normalizeFall(fall({ steps: 1, stepRun: 2 })); expect("steps" in plain).toBe(false); expect("stepRun" in plain).toBe(false); expect("foam" in plain).toBe(false);
    expect("stepRun" in normalizeFall(fall({ steps: 3, stepRun: 0 }))).toBe(false);          // 0: as far as the water lands
    expect("steps" in normalizeFall(fall({ steps: 4, spout: true }))).toBe(false);
  });
  it("divides a cascade into steps, each lower and further out the way it pours", () => {
    const f = fall({ steps: 4, stepRun: 0.5, drop: 2 }), tiers = fallTiers(f), n = lipPoints(f)[0];
    expect(tiers.map((t) => t.id)).toEqual(["fall-1", "fall-1~2", "fall-1~3", "fall-1~4"]);
    expect(tiers.map((t) => t.level)).toEqual([3, 2.5, 2, 1.5]); for (const t of tiers) { expect(t.drop).toBe(0.5); expect("steps" in t).toBe(false); }
    expect(tiers[2].lip[0].x).toBeCloseTo(0); expect(tiers[2].lip[0].z).toBeCloseTo(n.nz * 1.0);
    expect(tiers[0].footTo).toBe(0.5); expect(tiers[3].footTo).toBeUndefined();
    expect(fallTiers(fall())).toEqual([fall()]);
    // the same in the plan frame ({x, y})
    const plan = fallTiers({ ...f, lip: [{ x: 0, y: 0 }, { x: 4, y: 0 }] }); expect(plan[1].lip[1]).toEqual({ x: 4, y: +(n.nz * 0.5).toFixed(3) });
    // round a corner the step keeps its depth on both legs
    const bent = fallTiers(fall({ steps: 2, stepRun: 1, lip: [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 4 }] }))[1].lip;
    expect(Math.abs(bent[1].x - 4)).toBeCloseTo(1); expect(Math.abs(bent[1].z)).toBeCloseTo(1);
  });
  it("sets the step depth just past where the water lands when none is given", () => {
    const f = fall({ steps: 4, drop: 2 }), reach = fallReach({ ...f, drop: 0.5 }).reach;
    expect(stepRunOf(f)).toBeCloseTo(reach + 0.3, 2);
    expect(fallRun(f)).toBeCloseTo(3 * stepRunOf(f) + reach, 5); expect(fallRun(fall())).toBeCloseTo(fallReach(fall()).reach, 6);
  });
  it("draws a cascade as one mesh of all its steps", () => {
    const one = fallSheet(fall()), sh = fallSheet(fall({ steps: 3, stepRun: 0.8, drop: 3 }));
    expect(sh.tiers).toBe(3); expect(sh.drop).toBe(1); expect(one.tiers).toBe(1); expect(one.drop).toBe(2);
    let lo = Infinity, hi = -Infinity; for (let i = 1; i < sh.positions.length; i += 3) { lo = Math.min(lo, sh.positions[i]); hi = Math.max(hi, sh.positions[i]); }
    expect(hi).toBeCloseTo(3); expect(lo).toBeCloseTo(0, 1);
    expect(Math.max(...sh.indices)).toBeLessThan(sh.positions.length / 3);
  });
});
