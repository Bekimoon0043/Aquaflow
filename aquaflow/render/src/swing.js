// Swing nozzles (1D, 2D, 3D) and their "Falling water" setting, for the window and --job.
//
// The project sets it per nozzle (Studio: Falling water: Show / Hide → jet.hideFall). The render
// can keep that, show or hide it on every swing nozzle, or set it group by group.

const idsOf = (g) => [].concat(g.memberFixtureIds || g.fixtureIds || g.members || []).map(String);

/**
 * Swing nozzles grouped the way the project groups them: the show's groups first, then the
 * engineering groups, then the fixture's zone. Each nozzle is in one group only (the first).
 * @returns {{ key: string, name: string, ids: string[], hidden: number }[]}
 */
export function swingGroups(jets, groups = []) {
  const out = new Map(), named = groups.filter((g) => g && g.name && idsOf(g).length);
  for (const j of jets) {
    if (!j.swing || j.virtual) continue;
    const g = named.find((x) => { const ids = idsOf(x); return ids.includes(String(j.id)) || (j.uuid && ids.includes(String(j.uuid))); });
    const name = g?.name || j.zone || "Swing nozzles", key = name;
    if (!out.has(key)) out.set(key, { key, name, ids: [], hidden: 0 });
    const e = out.get(key); e.ids.push(j.id); if (projectHides(j)) e.hidden += 1;
  }
  return [...out.values()];
}

/** What the project itself says for this jet (kept the first time the render changes it). */
const projectHides = (j) => (j.hideFallProject ?? !!j.hideFall);

/**
 * Set jet.hideFall on every swing nozzle.
 * @param mode  "project" (as the project sets it), "show", "hide", or "groups"
 * @param byGroup  for "groups": { [group key]: "project" | "show" | "hide" }
 * @param groups  swingGroups(...) of the same jets
 * @returns the number of swing nozzles whose falling water is hidden
 */
export function applyFallingWater(jets, mode = "project", byGroup = {}, groups = []) {
  const groupOf = new Map(); for (const g of groups) for (const id of g.ids) groupOf.set(id, g.key);
  let hidden = 0;
  for (const j of jets) {
    if (!j.swing || j.virtual) continue;
    if (j.hideFallProject === undefined) j.hideFallProject = !!j.hideFall;
    const m = mode === "groups" ? byGroup[groupOf.get(j.id)] || "project" : mode;
    j.hideFall = m === "hide" ? true : m === "show" ? false : j.hideFallProject;
    if (j.hideFall) hidden += 1;
  }
  return hidden;
}

/**
 * A --job's `fallingWater`: "project" | "show" | "hide", or { "<group name or nozzle id>": "show" | "hide", ... }
 * (a nozzle id wins over its group). Returns the number hidden; throws on a name that is not there.
 */
export function applyJobFallingWater(jets, groups, opt) {
  if (opt === undefined || opt === null) return applyFallingWater(jets, "project");
  if (typeof opt === "string") {
    if (!["project", "show", "hide"].includes(opt)) throw new Error(`fallingWater must be "project", "show" or "hide", not "${opt}".`);
    return applyFallingWater(jets, opt);
  }
  const byGroup = {}, byJet = {};
  for (const [k, v] of Object.entries(opt)) {
    if (!["project", "show", "hide"].includes(v)) throw new Error(`fallingWater "${k}" must be "project", "show" or "hide".`);
    const g = groups.find((x) => x.key === k || x.name === k);
    if (g) byGroup[g.key] = v;
    else if (jets.some((j) => j.swing && String(j.id) === k)) byJet[k] = v;
    else throw new Error(`fallingWater: there is no swing nozzle or group "${k}".`);
  }
  applyFallingWater(jets, "groups", byGroup, groups);
  let hidden = 0;
  for (const j of jets) {
    if (!j.swing || j.virtual) continue;
    const v = byJet[j.id]; if (v) j.hideFall = v === "hide" ? true : v === "show" ? false : j.hideFallProject;
    if (j.hideFall) hidden += 1;
  }
  return hidden;
}
