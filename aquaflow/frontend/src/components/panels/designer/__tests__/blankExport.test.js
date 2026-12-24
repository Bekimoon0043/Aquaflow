// The designer's export and the autosave carry what a new (blank, site-origin, animated) project adds.
import { describe, it, expect } from "vitest";
import { buildProjectPayload } from "../designerExport";
import { normalizeEngineeringProject } from "../../../../engineering/engineeringProject";
import { PROJECT_CONTENT_KEYS } from "../../../../project/autosavePolicy";

const base = { projectName: "P", primaryBasin: { poolType: "rectangular", params: { width: 6, length: 4 }, geometry: null }, basins: [], fixtures: [], hydraulicSummary: {}, baseBomItems: [] };
const tracks = { "model-1": { keys: [{ id: "k1", t: 0, position: { x: 0, y: 0, z: 0 } }, { id: "k2", t: 5, position: { x: 4, y: 0, z: 0 } }] } };

describe("designer export of a new project", () => {
  it("opens again as a blank site with its fixed origin and its movement keys", () => {
    const back = normalizeEngineeringProject(JSON.parse(JSON.stringify(buildProjectPayload({ ...base, blankSite: true, siteOrigin: true, objectTracks: tracks }))));
    expect(back.blank_site).toBe(true);
    expect(back.params).toMatchObject({ width: 6, length: 4, siteOrigin: true });
    expect(Object.keys(back.object_tracks)).toEqual(["model-1"]);
    expect(back.object_tracks["model-1"].keys).toHaveLength(2);
  });
  it("an older project exports without the new keys", () => {
    const out = buildProjectPayload({ ...base, blankSite: false, siteOrigin: false, objectTracks: {} });
    expect(out).not.toHaveProperty("blank_site");
    expect(out).not.toHaveProperty("object_tracks");
    expect(out.params).toEqual({ width: 6, length: 4 });
  });
  it("autosave notices a change of movement keys alone", () => {
    expect(PROJECT_CONTENT_KEYS.engineering).toEqual(expect.arrayContaining(["objectTracks", "blankSite"]));
  });
});
