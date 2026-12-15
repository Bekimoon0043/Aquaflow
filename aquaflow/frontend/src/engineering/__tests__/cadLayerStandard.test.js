/**
 * AquaFlow CAD layer standard (AF- layers): every catalogue item and every site element has one
 * layer; a drawing made with them imports item for item. The import fixture is the REAL
 * /api/cad/import response for backend/tests/test_cad_af_layers.py::af_site (regenerate there).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import importResponse from "./fixtures/cad_af_layers_import_response.json";
import { FIXTURE_LIBRARY } from "../../data/fixtureLibrary";
import { LAND_SURFACE_TYPES } from "../siteSurfaces";
import { DEFAULT_DEPTH_ZONES } from "../engineeringProject";
import {
  AF_ITEM_LAYERS, AF_PICK_GROUPS, afPickGroup, AF_FAMILY_LAYERS, AF_SITE_LAYERS, afLayerStandard, resolveAfLayer, afItemForSymbol, afLayerForItem, resolveAfItemValue,
} from "../cadLayerStandard";
import { cadLayerStandardFiles } from "../cadLayerStandardFiles";
import { previewCadImportResponse, applyCadImport, defaultCadRole } from "../cadExchange";

const clone = v => structuredClone(v);

describe("AF layer standard", () => {
  it("gives every catalogue item exactly one valid, unique layer", () => {
    expect(AF_ITEM_LAYERS.length).toBe(FIXTURE_LIBRARY.length);
    const all = afLayerStandard();
    expect(new Set(all.map(l => l.name)).size).toBe(all.length);
    for (const l of all) {
      expect(l.name).toMatch(/^AF-[A-Z0-9_-]+$/);
      expect(l.name.length).toBeLessThanOrEqual(255);
    }
    for (const f of FIXTURE_LIBRARY) {
      const name = afLayerForItem(f.key);
      expect(resolveAfLayer(name)).toMatchObject({ kind: "item", key: f.key, exact: true });
    }
  });

  it("covers every site element AquaFlow holds", () => {
    const names = AF_SITE_LAYERS.map(l => l.name);
    expect(names).toEqual(expect.arrayContaining(["AF-BASIN", "AF-BASIN-ISLAND", "AF-GUIDE", "AF-MEASURE", "AF-TEXT"]));
    for (const z of DEFAULT_DEPTH_ZONES) expect(names).toContain(`AF-DEPTH-${z.zone.toUpperCase()}`);
    for (const s of LAND_SURFACE_TYPES) expect(names).toContain(`AF-LAND-${s.key.toUpperCase()}`);
    for (const p of ["SUPPLY", "RETURN", "DRAIN", "CHEMICAL", "AIR"]) expect(names).toContain(`AF-PIPE-${p}`);
  });

  it("family layers default to a real catalogue item", () => {
    const keys = new Set(FIXTURE_LIBRARY.map(f => f.key));
    for (const f of AF_FAMILY_LAYERS) {
      expect(keys.has(f.key)).toBe(true);
      expect(resolveAfLayer(f.name)).toMatchObject({ kind: "item", key: f.key, exact: false });
    }
  });

  it("reads names case-insensitively, ignores XREF prefixes and trailing notes", () => {
    expect(resolveAfLayer("af-noz-geyser")).toMatchObject({ key: "nozzle_geyser", exact: true });
    expect(resolveAfLayer("SITE|AF-NOZ-GEYSER-RING1")).toMatchObject({ key: "nozzle_geyser" });
    expect(resolveAfLayer("AF-PIPE-RETURN-DN80")).toEqual({ kind: "pipe", pipeType: "return_", dn: 80 });
    expect(resolveAfLayer("AF-PIPE-AIR")).toEqual({ kind: "pipe", pipeType: "air", dn: null });
    expect(resolveAfLayer("AF-DEPTH-DEEP")).toEqual({ kind: "depth", zone: "deep", depth: 1.5 });
    expect(resolveAfLayer("AF-BASIN-ISLAND")).toEqual({ kind: "island" });
    expect(resolveAfLayer("NOZZLES")).toBeNull();
    expect(resolveAfLayer("AF-NOPE")).toBeNull();
  });

  it("an exact item layer beats the AF_ITEM attribute, which beats a family layer", () => {
    expect(afItemForSymbol({ layer: "AF-NOZ-GEYSER", attribs: { AF_ITEM: "nozzle_laminar" } }).key).toBe("nozzle_geyser");
    expect(afItemForSymbol({ layer: "AF-NOZ", attribs: { AF_ITEM: "nozzle_laminar" } }).key).toBe("nozzle_laminar");
    expect(afItemForSymbol({ layer: "AF-NOZ", attribs: {} }).key).toBe("nozzle_geyser");
    expect(afItemForSymbol({ layer: "0", attribs: { af_item: "AF-LGT-UW_RGB_36W" } }).key).toBe("light_uw_rgb_36w");
    expect(afItemForSymbol({ layer: "0", attribs: {} })).toBeNull();
    expect(resolveAfItemValue("Nozzle_Geyser")).toBe("nozzle_geyser");
  });

  it("maps AF layers to client-import roles", () => {
    expect(defaultCadRole("AF-BASIN")).toBe("pool");
    expect(defaultCadRole("AF-BASIN-ISLAND")).toBe("island");
    expect(defaultCadRole("AF-DEPTH-SHALLOW")).toBe("depth");
    expect(defaultCadRole("AF-PIPE-SUPPLY-DN50")).toBe("pipe");
    expect(defaultCadRole("AF-MEASURE")).toBe("measurement");
    expect(defaultCadRole("AF-NOZ-GEYSER")).toBe("nozzle");
    expect(defaultCadRole("AF-LGT")).toBe("light");
    expect(defaultCadRole("AF-PMP-SUBMERSIBLE_3KW")).toBe("equipment");
    expect(defaultCadRole("AF-LAND-GRASS")).toBe("ignore");
    expect(defaultCadRole("POOL_OUTLINE")).toBe("pool");
  });

  it("the plugin's item list shows every catalogue item, with 1D, 2D and 3D nozzles as own groups", () => {
    const groups = new Set(AF_PICK_GROUPS.map(g => g.code));
    expect(AF_ITEM_LAYERS.filter(l => !groups.has(afPickGroup(l)))).toEqual([]);
    for (const g of groups) expect(AF_ITEM_LAYERS.some(l => afPickGroup(l) === g), g).toBe(true);
    const group = key => afPickGroup(AF_ITEM_LAYERS.find(l => l.key === key));
    expect(["motion_nozzle_1d_tilt_motor", "motion_nozzle_2d_pan_tilt_motor", "motion_nozzle_3d_robotic_module"].map(group)).toEqual(["M1", "M2", "M3"]);
    expect(group("nozzle_geyser")).toBe("NOZ");
  });

  it("generated files (plugin data, layer list, backend table) are up to date", () => {
    const root = resolve(__dirname, "../../../..");
    const norm = s => s.replace(/\r\n/g, "\n");
    for (const [rel, content] of Object.entries(cadLayerStandardFiles())) {
      const onDisk = readFileSync(resolve(root, rel), "utf8");
      expect(norm(onDisk), `${rel} is stale: run "npx vite-node --root . scripts/build-cad-layer-standard.mjs" in frontend`).toBe(norm(content));
    }
  });
});

describe("importing a drawing made with AF layers (real backend response)", () => {
  const preview = () => previewCadImportResponse(clone(importResponse), { filename: "af.dxf" });

  it("every symbol becomes its exact catalogue item", () => {
    const p = preview();
    const types = Object.fromEntries(p.fixtures.map(f => [f.label, f.type]));
    expect(types).toMatchObject({ N1: "nozzle_geyser", L1: "light_uw_rgbw_72w", X1: "fog_mist_ring_pro" });
    expect(p.fixtures.map(f => f.type).sort()).toEqual(
      ["fog_mist_ring_pro", "light_uw_rgbw_72w", "nozzle_geyser", "nozzle_straight_dn15", "pump_submersible_3kw"]);
  });

  it("review groups plugin blocks by their item layer, not by the shared AF_FIXTURE block", () => {
    const keys = preview().groups.map(g => g.key);
    expect(keys).toEqual(expect.arrayContaining(["layer:AF-NOZ-GEYSER", "layer:AF-PMP-SUBMERSIBLE_3KW"]));
    expect(preview().groups.find(g => g.key === "layer:AF-NOZ-GEYSER").type).toBe("nozzle");
  });

  it("a type the user overrides in review falls back to that category's choice", () => {
    const p0 = preview();
    const n1 = p0.reviewCandidates.find(c => c.tag === "N1");
    const p = previewCadImportResponse(clone(importResponse), { candidateTypes: { [n1.id]: "light" }, fixtureTypes: { light: "light_uw_rgb_36w" } });
    expect(p.fixtures.find(f => f.label === "N1").type).toBe("light_uw_rgb_36w");
  });

  it("basin, island, depth zone, pipes, land and guides come from their layers", () => {
    const p = preview();
    expect(p.basins).toHaveLength(1);
    expect(p.basins[0].islands).toHaveLength(1);
    expect(p.depthZones).toHaveLength(1);
    expect(p.depthZones[0]).toMatchObject({ zone: "deep", depth: 1.5, label: "Deep" });
    const pipes = p.pipes.map(x => [x.pipeType, x.diameterMm]).sort();
    expect(pipes).toEqual([["return_", 50], ["supply", 50]]);
    expect(p.pipes.find(x => x.pipeType === "supply").label).toBe("DN50");
    expect(p.landSurfaces.map(s => s.type).sort()).toEqual(["audience", "grass"]);
    expect(p.guidePaths).toHaveLength(1);
    expect(p.guidePaths[0]).toMatchObject({ kind: "guide", closed: false });
    expect(p.guidePaths[0].points).toHaveLength(2);
  });

  it("a depth zone drawn as a circle is imported too", () => {
    const r = clone(importResponse);
    r.entities.push({ handle: "DC1", layer: "AF-DEPTH-SHALLOW", kind: "circle", center: [1, 2], radius: 0.5, closed: true });
    const p = previewCadImportResponse(r, { filename: "af.dxf" });
    expect(p.depthZones).toHaveLength(2);
    const round = p.depthZones.find(z => z.zone === "shallow");
    const xs = round.points.map(q => q.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(1, 6);
  });

  it("applies to a project with every item, zone, pipe, surface and guide", () => {
    const project = applyCadImport({}, preview(), { depth: 1.2 });
    expect(project.fixtures).toHaveLength(5);
    expect(project.fixtures.every(f => f.engineering && f.cadLayer)).toBe(true);
    expect(project.depth_zones.some(z => z.zone === "deep" && z.points.length >= 3)).toBe(true);
    expect(project.pipes).toHaveLength(2);
    expect(project.site_surfaces).toHaveLength(2);
    expect(project.guide_paths).toHaveLength(1);
    expect(project.guide_paths[0].uuid).toBeTruthy();
  });

  it("an update follows an item changed in AutoCAD, but keeps a type changed in AquaFlow", () => {
    const first = preview(), id = "cad-12345678-2A";
    first.fixtures[0] = { ...first.fixtures[0], id, hasIdentity: true, type: "nozzle_geyser", cadLayer: "AF-NOZ-GEYSER" };
    const project = applyCadImport({}, first, { depth: 1.2 });
    const placed = project.fixtures.find(f => f.id === id);
    placed.engineering.dmxUniverse = 3;
    const update = (current, type, cadLayer) => {
      const p = preview();
      p.fixtures = [{ ...p.fixtures[0], id, hasIdentity: true, type, cadLayer }];
      return applyCadImport(current, p, { mode: "update" }).fixtures.find(f => f.id === id);
    };
    const changed = update(project, "motion_nozzle_3d_robotic_module", "AF-MOT-NOZZLE_3D_ROBOTIC_MODULE");
    expect(changed).toMatchObject({ type: "motion_nozzle_3d_robotic_module", cadLayer: "AF-MOT-NOZZLE_3D_ROBOTIC_MODULE" });
    expect(changed.engineering.dmxUniverse).toBe(3);
    const edited = clone(project);
    edited.fixtures.find(f => f.id === id).type = "nozzle_straight_jet_dn15";
    expect(update(edited, "nozzle_geyser", "AF-NOZ-GEYSER").type).toBe("nozzle_straight_jet_dn15");
  });
});
