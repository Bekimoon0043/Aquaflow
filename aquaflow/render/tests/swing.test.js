import { describe, expect, it } from "vitest";
import { swingGroups, applyFallingWater, applyJobFallingWater } from "../src/swing.js";

const jets = () => [
  { id: "d1", swing: true, hideFall: true },
  { id: "d2", swing: true, hideFall: false },
  { id: "d3", swing: true, uuid: "u-3" },
  { id: "w1", swing: true, zone: "West" },
  { id: "fixed", swing: false },
  { id: "mist", swing: true, virtual: true },
];
const groups = [{ name: "Dancers", memberFixtureIds: ["d1", "d2"] }, { name: "Third", members: ["u-3"] }, { name: "Empty", memberFixtureIds: [] }];

describe("swing nozzles in the render", () => {
  it("groups swing nozzles by the project's groups, then their zone", () => {
    const g = swingGroups(jets(), groups);
    expect(g.map((x) => [x.name, x.ids, x.hidden])).toEqual([["Dancers", ["d1", "d2"], 1], ["Third", ["d3"], 0], ["West", ["w1"], 0]]);
  });
  it("keeps what the project sets, or shows / hides it on all", () => {
    const j = jets();
    expect(applyFallingWater(j, "project")).toBe(1);
    expect(applyFallingWater(j, "hide")).toBe(4);
    expect(j.find((x) => x.id === "fixed").hideFall).toBeUndefined();
    expect(j.find((x) => x.id === "mist").hideFall).toBeUndefined();
    expect(applyFallingWater(j, "show")).toBe(0);
    expect(applyFallingWater(j, "project")).toBe(1);        // back to the project's own setting
    expect(j[0].hideFall).toBe(true);
  });
  it("sets it group by group", () => {
    const j = jets(), g = swingGroups(j, groups);
    expect(applyFallingWater(j, "groups", { Dancers: "show", West: "hide" }, g)).toBe(1);
    expect(j.filter((x) => x.hideFall).map((x) => x.id)).toEqual(["w1"]);
  });
  it("takes a job's fallingWater by word, group or nozzle id", () => {
    const j = jets(), g = swingGroups(j, groups);
    expect(applyJobFallingWater(j, g, undefined)).toBe(1);
    expect(applyJobFallingWater(j, g, "hide")).toBe(4);
    expect(applyJobFallingWater(j, g, { Dancers: "hide", d2: "show" })).toBe(1);
    expect(j.filter((x) => x.hideFall).map((x) => x.id)).toEqual(["d1"]);
    expect(() => applyJobFallingWater(j, g, "maybe")).toThrow(/project/);
    expect(() => applyJobFallingWater(j, g, { Nobody: "hide" })).toThrow(/Nobody/);
  });
});
