import { describe, expect, it } from "vitest";
import { filterFixtureLibrary, fixtureMatchesTool, fixtureToolForKey, nozzleAxes } from "../FixtureLibraryBrowser.jsx";
import { FIXTURE_LIBRARY } from "../../../../data/fixtureLibrary";
import { FIXTURE_TYPES } from "../../../../engineering/drafting/designerCatalog";

const fixtures = [
  { key: "nozzle_geyser_acme", label: "Geyser 100", category: "Nozzles", manufacturer: "Acme" },
  { key: "light_rgb_marine", label: "RGB Marine", category: "Lighting", manufacturer: "Luma" },
  { key: "pump_variable", label: "Variable Pump", category: "Pumps", manufacturer: "Acme" },
  { key: "nozzle_rotating_spinner", label: "Rotating Spinner DN80", category: "Nozzles", family: "Rotating Nozzles", tags: ["basket", "spinner"] },
];

describe("searchable categorized fixture library", () => {
  it("scopes models to the active placement tool", () => {
    expect(fixtureMatchesTool(fixtures[0], "nozzle")).toBe(true);
    expect(fixtureMatchesTool(fixtures[1], "nozzle")).toBe(false);
    expect(filterFixtureLibrary(fixtures, { tool: "equipment" })).toEqual([fixtures[2]]);
  });

  it("identifies the placement tool for a dragged library model", () => {
    expect(fixtureToolForKey("nozzle_geyser_acme", fixtures)).toBe("nozzle");
    expect(fixtureToolForKey("light_rgb_marine", fixtures)).toBe("light");
    expect(fixtureToolForKey("pump_variable", fixtures)).toBe("equipment");
    expect(fixtureToolForKey("missing", fixtures)).toBe(null);
  });

  it("searches label, model key, category, and manufacturer", () => {
    expect(filterFixtureLibrary(fixtures, { tool: "nozzle", query: "acme" })).toEqual([fixtures[0]]);
    expect(filterFixtureLibrary(fixtures, { tool: "light", category: "Lighting" })).toEqual([fixtures[1]]);
  });

  it("searches tags and family so 'basket' finds rotating nozzles", () => {
    expect(filterFixtureLibrary(fixtures, { tool: "nozzle", query: "basket" })).toEqual([fixtures[3]]);
    expect(filterFixtureLibrary(fixtures, { tool: "nozzle", query: "rotating nozzles" })).toEqual([fixtures[3]]);
    expect(filterFixtureLibrary(fixtures, { tool: "nozzle", query: "spinner" })).toEqual([fixtures[3]]);
  });

  it("finds the rotating (basket) nozzles in the list the Engineering Designer actually passes", () => {
    const hits = filterFixtureLibrary(FIXTURE_TYPES, { tool: "nozzle", query: "basket" });
    expect(hits.length).toBeGreaterThanOrEqual(6);
    expect(hits.map((f) => f.key)).toContain("nozzle_twister_g3_saferain");
    expect(filterFixtureLibrary(FIXTURE_TYPES, { tool: "nozzle", query: "rotating nozzles" }).length).toBeGreaterThanOrEqual(6);
  });

  it("lists the 1D, 2D and 3D moving nozzles as nozzles, each with a jet height", () => {
    for (const axes of [1, 2, 3]) {
      const hits = filterFixtureLibrary(FIXTURE_TYPES, { tool: "nozzle", axes });
      expect(hits.length).toBeGreaterThanOrEqual(4);
      expect(hits.every((f) => nozzleAxes(f) === axes && f.key.includes(`${axes}d`))).toBe(true);
      expect(hits.every((f) => fixtureToolForKey(f.key, FIXTURE_TYPES) === "nozzle")).toBe(true);
      for (const f of hits) expect(FIXTURE_LIBRARY.find((x) => x.key === f.key).engineering.jetHeightM, f.key).toBeGreaterThan(0);
    }
    expect(filterFixtureLibrary(FIXTURE_TYPES, { tool: "nozzle", axes: 0 }).some((f) => f.key.startsWith("motion_"))).toBe(false);
    expect(filterFixtureLibrary(FIXTURE_TYPES, { tool: "equipment" }).some((f) => f.key.startsWith("motion_nozzle_"))).toBe(false);
  });
});
