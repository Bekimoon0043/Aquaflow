// The site origin (params.siteOrigin === true): engineering coordinates are world coordinates, nothing is
// shifted, a pool is shown where it was drawn. New projects have it; every project saved before it keeps
// the old rule (the pool's own centre lies on the world origin) exactly.
import { describe, it, expect, beforeEach } from "vitest";
import {
  poolCenter, poolOwnCenter, poolWorldOffset, poolBounds, usesSiteOrigin,
  engineeringToWorld, worldToEngineering, centerToWorld,
} from "../geometryContract.js";
import { createDefaultEngineeringProject, normalizeEngineeringProject } from "../engineeringProject";
import { synchronizePoolGeometry } from "../poolGeometry";
import { sitePoolsBox } from "../sitePools";
import { applyCadImport } from "../cadExchange";
import { siemensEngineeringLayout } from "../../hardware/siemensSite";
import useEngineeringStore from "../../store/engineeringStore";

const SITE = { width: 12, length: 8, radius: 6, depth: 0.8, siteOrigin: true };
const OLD = { width: 12, length: 8, radius: 6, depth: 0.8 };
const circle = (x, y, r = 5) => ({ type: "circle", center: { x, y }, radius: r });
const rect = (x0, y0, w, l) => ({ type: "rectangle", closed: true, points: [{ x: x0, y: y0 }, { x: x0 + w, y: y0 }, { x: x0 + w, y: y0 + l }, { x: x0, y: y0 + l }] });

describe("the centre rule", () => {
  it("only the exact flag turns the site origin on", () => {
    expect(usesSiteOrigin(SITE)).toBe(true);
    for (const p of [OLD, {}, null, undefined, { siteOrigin: "true" }, { siteOrigin: 1 }, { siteOrigin: false }]) expect(usesSiteOrigin(p)).toBe(false);
  });

  it("without the flag the shift is the pool's own centre, as it always was", () => {
    expect(poolCenter(circle(25, 10), OLD, "circular")).toEqual({ cx: 25, cy: 10 });
    expect(poolCenter(rect(20, 6, 12, 8), OLD, "rectangular")).toEqual({ cx: 26, cy: 10 });
    expect(poolCenter(null, OLD, "rectangular")).toEqual({ cx: 6, cy: 4 });
    expect(poolCenter(null, OLD, "circular")).toEqual({ cx: 0, cy: 0 });
    expect(poolWorldOffset(circle(25, 10), OLD, "circular")).toEqual({ x: 0, z: 0 });
    expect(engineeringToWorld({ x: 27, y: 11 }, poolCenter(circle(25, 10), OLD, "circular"))).toEqual({ x: 2, z: 1 });
  });

  it("with the flag nothing is shifted, whatever is drawn", () => {
    for (const [g, t] of [[circle(25, 10), "circular"], [rect(20, 6, 12, 8), "rectangular"], [null, "rectangular"], [null, "circular"], [circle(0, 0), "circular"]]) {
      const c = poolCenter(g, SITE, t);
      expect(c).toEqual({ cx: 0, cy: 0 });
      expect(engineeringToWorld({ x: 27, y: 11 }, c)).toEqual({ x: 27, z: 11 });
      expect(centerToWorld({ x: 27, z: 11 }, c)).toMatchObject({ x: 27, z: 11 });
      expect(worldToEngineering({ x: 27, y: 0.4, z: 11 }, c)).toEqual({ x: 27, y: 11, z: 0.4 });
    }
  });

  it("the pool itself is where its outline lies", () => {
    expect(poolOwnCenter(circle(25, 10), SITE, "circular")).toEqual({ cx: 25, cy: 10 });
    expect(poolWorldOffset(circle(25, 10), SITE, "circular")).toEqual({ x: 25, z: 10 });
    expect(poolWorldOffset(rect(20, 6, 12, 8), SITE, "rectangular")).toEqual({ x: 26, z: 10 });
    expect(poolOwnCenter(null, SITE, "rectangular")).toEqual({ cx: 0, cy: 0 });   // nothing drawn: the stand-in stands on the origin
    // poolBounds reports the pool's own extent and centre under either rule
    for (const p of [SITE, OLD]) expect(poolBounds(circle(25, 10), p, "circular")).toEqual({ minX: 20, maxX: 30, minY: 5, maxY: 15, cx: 25, cy: 10, radius: 5 });
  });

  it("a change of pool type keeps the pool where it is", () => {
    const g = synchronizePoolGeometry({ geometry: circle(25, 10), previousType: "circular", poolType: "rectangular", params: { ...SITE, width: 10, length: 6 } });
    expect(poolOwnCenter(g, SITE, "rectangular")).toEqual({ cx: 25, cy: 10 });
  });

  it("the box round the pools is only given for a site-origin project", () => {
    expect(sitePoolsBox({ params: SITE, geometry: circle(25, 10), poolType: "circular" })).toEqual({ minX: 20, maxX: 30, minZ: 5, maxZ: 15 });
    expect(sitePoolsBox({ params: OLD, geometry: circle(25, 10), poolType: "circular" })).toBeNull();
    expect(sitePoolsBox({ params: SITE, geometry: null })).toBeNull();
  });
});

describe("the flag in the project file", () => {
  it("a new project has it; it survives normalising, saving and reopening", () => {
    const fresh = createDefaultEngineeringProject();
    expect(fresh.params.siteOrigin).toBe(true);
    const once = normalizeEngineeringProject(fresh);
    expect(once.params.siteOrigin).toBe(true);
    expect(normalizeEngineeringProject(JSON.parse(JSON.stringify(once))).params.siteOrigin).toBe(true);
  });

  it("a file saved before the flag never gets it", () => {
    for (const old of [
      { pool_type: "circular", params: { radius: 5 }, fixtures: [] },
      { pool_type: "rectangular", fixtures: [] },                      // no params at all: the defaults fill in, the flag does not
      { params: { ...OLD, siteOrigin: "true" } }, { params: { ...OLD, siteOrigin: 1 } }, { params: { ...OLD, siteOrigin: false } },
      {},
    ]) {
      const n = normalizeEngineeringProject(old);
      expect("siteOrigin" in n.params).toBe(false);
      expect("siteOrigin" in normalizeEngineeringProject(n).params).toBe(false);
    }
  });

  it("a project made from a CAD drawing is centred on its pool; updating a project keeps that project's rule", () => {
    const pts = [{ x: 1000, y: 2000 }, { x: 1012, y: 2000 }, { x: 1012, y: 2008 }, { x: 1000, y: 2008 }];
    const preview = () => ({ fixtures: [], boundary: { points: pts, geometry: { type: "polygon", closed: true, points: pts } } });
    const made = applyCadImport({ fixtures: [] }, preview(), { mode: "new" });
    expect("siteOrigin" in made.params).toBe(false);
    expect(poolCenter(made.geometry, made.params, made.pool_type)).toEqual({ cx: 1006, cy: 2004 });
    const mine = { ...createDefaultEngineeringProject(), geometry: circle(25, 10) };
    expect(applyCadImport(mine, preview(), { mode: "update" }).params.siteOrigin).toBe(true);
    const old = normalizeEngineeringProject({ pool_type: "circular", params: OLD, geometry: circle(8, 5), fixtures: [] });
    expect("siteOrigin" in applyCadImport(old, preview(), { mode: "update" }).params).toBe(false);
  });

  it("a project built for the Siemens demo site stays centred on its stand-in pool", () => {
    const layout = siemensEngineeringLayout({ id: "s", name: "S", channels: [] });
    expect("siteOrigin" in (layout.params || {})).toBe(false);
  });
});

describe("the flag in the store", () => {
  const st = () => useEngineeringStore.getState();
  beforeEach(() => st().resetProject());

  it("a new project uses the site origin, and it is saved with the project", () => {
    expect(st().params.siteOrigin).toBe(true);
    expect(st().getProjectPayload().params.siteOrigin).toBe(true);
    st().loadProject(st().getProjectPayload());
    expect(st().params.siteOrigin).toBe(true);
  });

  it("whatever rebuilds the params cannot drop the flag", () => {
    st().updateEngineering({ params: { width: 20, length: 10, radius: 4, depth: 1 } });
    expect(st().params).toEqual({ width: 20, length: 10, radius: 4, depth: 1, siteOrigin: true });
    st().updateEngineering({ geometry: circle(25, 10), poolType: "circular", params: { ...OLD, radius: 5 } });
    expect(st().params.siteOrigin).toBe(true);
    expect(poolCenter(st().geometry, st().params, st().poolType)).toEqual({ cx: 0, cy: 0 });
  });

  it("an older project stays as it was: loaded, edited, saved and loaded again", () => {
    st().loadProject({ pool_type: "circular", params: { radius: 5 }, geometry: circle(8, 5), fixtures: [] });
    expect("siteOrigin" in st().params).toBe(false);
    // a writer that copies params from somewhere else cannot invent the flag either
    st().updateEngineering({ params: { ...SITE } });
    expect("siteOrigin" in st().params).toBe(false);
    expect(poolCenter(st().geometry, st().params, st().poolType)).toEqual({ cx: 8, cy: 5 });
    const saved = st().getProjectPayload();
    expect("siteOrigin" in saved.params).toBe(false);
    st().loadProject(saved);
    expect("siteOrigin" in st().params).toBe(false);
    // and a new project after it has the flag again
    st().resetProject();
    expect(st().params.siteOrigin).toBe(true);
  });

  it("setSiteOrigin is the one deliberate switch", () => {
    st().setSiteOrigin(false);
    expect("siteOrigin" in st().params).toBe(false);
    st().setSiteOrigin(true);
    expect(st().params.siteOrigin).toBe(true);
  });
});
