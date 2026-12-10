/**
 * cadReadySummary.js — plain-language summary of a drawing made with the AquaFlow AutoCAD
 * plugin (AF- layers). Such a drawing says exactly what every object is, so the import dialog
 * can show "what you will get" instead of the recognition review.
 */
import { resolveAfLayer } from "./cadLayerStandard";
import { getFixtureLibraryEntry } from "../data/fixtureLibrary";
import { matchCadIdentity } from "./cadExchange";

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const metres = v => String(Number(v.toFixed(2)));

/** null unless every basin and every symbol of the drawing is on the AquaFlow layer standard. */
export function cadReadySummary(preview) {
  const basins = (preview?.outlines || []).filter(o => o.role === "basin");
  const symbols = preview?.reviewCandidates;
  if (!basins.length || !symbols || !preview.boundary) return null;
  if (!basins.every(o => resolveAfLayer(o.layer)?.kind === "basin")) return null;
  if (!symbols.every(c => c.afItem && !c.overridden)) return null;

  const lines = basins.map((o, i) => {
    const xs = o.points.map(p => p.x), ys = o.points.map(p => p.y);
    const depth = Number(preview.basins?.find(b => b.handle === o.id)?.depth);
    return `Basin${basins.length > 1 ? ` ${i + 1}` : ""}: ${metres(Math.max(...xs) - Math.min(...xs))} × ${metres(Math.max(...ys) - Math.min(...ys))} m${depth > 0 ? `, ${metres(depth)} m deep` : ""}`;
  });
  const items = new Map();
  preview.fixtures.forEach(f => items.set(f.type, (items.get(f.type) || 0) + 1));
  [...items].sort((a, b) => b[1] - a[1]).forEach(([type, n]) => lines.push(`${n} × ${getFixtureLibraryEntry(type)?.label || type}`));
  const extras = [[preview.islands?.length, "island", "islands"], [preview.pipes?.length, "pipe", "pipes"],
    [preview.depthZones?.length, "area with another depth", "areas with another depth"], [preview.landSurfaces?.length, "land area", "land areas"]];
  extras.forEach(([n, one, many]) => { if (n) lines.push(plural(n, one, many)); });
  return { lines, itemCount: preview.fixtures.length };
}

/** Does the current design already hold items of this drawing (an earlier send)? */
export function drawingAlreadyInDesign(preview, currentFixtures) {
  const ids = new Set((currentFixtures || []).map(f => String(f.id)));
  return (preview?.reviewCandidates || []).some(c => matchCadIdentity(c.aquaflow_id, ids));
}
