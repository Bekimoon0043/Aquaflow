import { describe, it, expect } from "vitest";
import { readPark } from "../parkModel.js";
import { pipeFor, frictionM, filtersFor, wavelength, waterParkHydraulics } from "../hydraulics.js";
import { bodyBox, qp, waterParkStructure } from "../structure.js";
import { waterParkCost, costCsv } from "../cost.js";
import { terrainHeight, earthworks, landscapeQuantities, parkingBays, normalizeLandscape } from "../terrain.js";
import { drawingSet, drawingSetHtml } from "../drawings.js";
import { waterParkDesign, waterParkReportHtml } from "../report.js";
import { buildPlayFeature } from "../playFeature.js";

const rect = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const node = (id, props, x = 0, y = 0, turn = 0) => ({ id, name: id, type: "model", transform: { position: { x, y: 0, z: y }, rotation: { x: 0, y: -turn, z: 0 }, scale: 1 }, props });
const play = (item, x, y, turn = 0) => node(`play-${item}-${x}`, { playFeature: { item } }, x, y, turn);
const eng = {
  name: "Test park",
  basins: [
    { id: "leisure", name: "Leisure pool (1.2 m)", outer: rect(0, 0, 20, 10), holes: [] },
    { id: "kids", name: "Kids' pool (0.35 m)", outer: rect(30, 0, 40, 10), holes: [] },
    { id: "wave", name: "Wave pool", use: "wave", outer: rect(-40, -30, -20, 10), holes: [], params: { shallow: 0, deep: 2 }, waves: { heightM: 1, periodS: 4, dir: 90 } },
  ],
  site_models: [
    play("rain_mushroom", 50, 5), play("octopus_slide", 35, 5), play("shade_sail", 55, 0), play("toilet_block", 70, 0), play("entrance_gate", 0, 30), play("wave_machine", -30, -32), play("parked_car", 0, 50),
    node("terrain", { landscape: { kind: "terrain", size: [300, 300], cell: 10, relief: 8, platform: [[-60, -60], [90, -60], [90, 60], [-60, 60]], blend: 20 } }),
    node("road", { landscape: { kind: "road", pts: [[-100, 70], [100, 70]], width: 7 } }),
    node("carpark", { landscape: { kind: "parking", rows: 1, bays: 10 } }, 0, 50),
    node("bed", { landscape: { kind: "bed", pts: [[0, 0], [4, 0], [4, 2], [0, 2]], plants: "flowers", density: 2 } }, 10, 20),
  ],
  site_surfaces: [{ id: "deck", label: "Deck", type: "paving", points: rect(-45, -35, 80, 20) }],
  fixtures: [],
};

describe("water park design methods", () => {
  it("sizes pipes for velocity and friction by Hazen-Williams", () => {
    const p = pipeFor(600, 2.0);
    expect(p.velocity).toBeLessThanOrEqual(2.0);
    expect(pipeFor(600, 1.5).od).toBeGreaterThanOrEqual(p.od);
    expect(frictionM(600, p.id, 100)).toBeGreaterThan(frictionM(600, p.id, 50));
  });
  it("filters at 30 m/h or less; waves shorten in shallow water", () => {
    const f = filtersFor(200);
    expect(f.rateMh).toBeLessThanOrEqual(30.01);
    expect(wavelength(4, 0.5)).toBeLessThan(wavelength(4, 3));
    expect(wavelength(4, 100)).toBeCloseTo(24.98, 0);
  });
  it("reads pool uses and depths", () => {
    const park = readPark(eng), by = new Map(park.pools.map((p) => [p.id, p]));
    expect(by.get("kids").use).toBe("kids");
    expect(by.get("leisure").deep).toBeCloseTo(1.2, 2);
    expect(by.get("wave").use).toBe("wave");
  });
  it("works out the hydraulics: turnover, pumps, wave power", () => {
    const h = waterParkHydraulics(eng);
    expect(h.pools.length).toBe(3);
    const kids = h.pools.find((p) => p.id === "kids"), leisure = h.pools.find((p) => p.id === "leisure");
    expect(kids.filtrationM3h).toBeGreaterThan(0);
    expect(kids.filtrationM3h / kids.volume).toBeGreaterThan(leisure.filtrationM3h / leisure.volume);   // a kids' pool turns over faster
    expect(h.waves.length).toBe(1);
    expect(h.totals.waterM3).toBeGreaterThan(400);
  });
  it("designs footings that pass, with buildings on strip footings and the gate on two towers", () => {
    const s = waterParkStructure(eng);
    expect(s.checks.filter((c) => c.level === "fail")).toEqual([]);
    expect(s.members.find((m) => /toilet/i.test(m.owner)).kind).toBe("strip footing");
    expect(s.members.filter((m) => m.kind === "tower").length).toBe(2);
    expect(s.members.some((m) => /car/i.test(m.owner))).toBe(false);
    expect(s.totals.concreteM3).toBeGreaterThan(50);
    expect(qp(28, 10)).toBeGreaterThan(qp(28, 2));
  });
  it("measures a box's height without its plan radius", () => {
    const b = bodyBox(buildPlayFeature({ item: "entrance_gate" }).parts);
    expect(b.maxY).toBeLessThan(7.5);
  });
  it("grades the terrain flat on the platform and natural beyond", () => {
    const t = normalizeLandscape({ kind: "terrain", size: [300, 300], cell: 10, relief: 8, platform: [[-60, -60], [90, -60], [90, 60], [-60, 60]], blend: 20 });
    expect(terrainHeight(t, 0, 0)).toBe(0);
    expect(Math.abs(terrainHeight(t, 140, 140))).toBeGreaterThan(0.01);
    const e = earthworks(t);
    expect(e.cutM3 + e.fillM3).toBeGreaterThan(0);
    expect(parkingBays({ rows: 1, bays: 10 }).bays.length).toBe(20);
    expect(landscapeQuantities({ kind: "road", pts: [[0, 0], [100, 0]], width: 7 }).areaM2).toBe(700);
  });
  it("prices the works with add-ons, as CSV too", () => {
    const c = waterParkCost(eng);
    expect(c.total).toBeGreaterThan(c.subtotal);
    expect(c.lines.some((l) => l.code === "ls.road")).toBe(true);
    expect(costCsv(c).split("\n").length).toBeGreaterThan(10);
  });
  it("draws the sheet set and writes the report", () => {
    const d = waterParkDesign(eng), sheets = drawingSet(eng, { hydraulics: d.hydraulics, structure: d.structure, cost: d.cost, date: "2026-12-30" });
    expect(sheets.map((s) => s.number)).toEqual(expect.arrayContaining(["WP-001", "WP-002", "WP-004", "WP-005", "WP-006", "WP-007"]));
    for (const s of sheets) expect(s.svg.startsWith("<svg")).toBe(true);
    expect(drawingSetHtml(sheets, "Test")).toContain("WP-001");
    expect(waterParkReportHtml(d, { date: "2026-12-30" })).toContain("Test park");
  });
});
