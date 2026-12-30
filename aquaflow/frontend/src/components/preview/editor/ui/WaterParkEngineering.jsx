/**
 * WaterParkEngineering.jsx - the water park's engineering in the Library's "Water park" page, and the land.
 *
 *   SiteTools          add terrain, roads, paths, a car park, planting beds and hedges (engineering/waterPark/terrain.js)
 *   LandscapeSection   the Inspector of one of them: its sizes
 *   WaterParkEngineering  work out the hydraulics, structure and cost of the park (report.js) and export the
 *                      drawing set, the report and the bill of quantities
 */
import { useState } from "react";
import useEngineeringStore from "../../../../store/engineeringStore.js";
import { LANDSCAPE_KINDS, PLANTS, PATH_SURFACES, landscapeSpec } from "../../../../engineering/waterPark/terrain.js";
import { POOL_USES, poolUse } from "../../../../engineering/waterPark/parkModel.js";
import { waterParkDesign, designSummary, waterParkReportHtml } from "../../../../engineering/waterPark/report.js";
import { drawingSet, drawingSetHtml } from "../../../../engineering/waterPark/drawings.js";
import { costCsv } from "../../../../engineering/waterPark/cost.js";

const MONO = "'JetBrains Mono', 'Fira Code', monospace";
const C = { line: "#0a2030", dim: "#334455", text: "#8ea4b8", bright: "#cfe0f0", accent: "#00aaff", panel: "#030812", ok: "#5fd28a", warn: "#f0b429", fail: "#ff6b6b" };
const btn = { background: "#06121e", color: C.text, border: `1px solid ${C.line}`, borderRadius: 3, fontSize: 9, fontFamily: MONO, padding: "4px 6px", cursor: "pointer" };
const small = { color: C.dim, fontSize: 9, fontFamily: MONO, marginBottom: 5 };
const row = { display: "grid", gridTemplateColumns: "70px 1fr", gap: 5, alignItems: "center", color: C.text, fontSize: 9, fontFamily: MONO, marginBottom: 3 };

function download(name, text, type = "text/html") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const stem = (s) => String(s || "Water_park").replace(/[^\w]+/g, "_").replace(/^_|_$/g, "").slice(0, 60) || "Water_park";

/** Add the land round the park. */
export function SiteTools({ editor }) {
  const count = (kind) => { let n = 0; for (const node of editor?.graph?.nodes?.values?.() || []) if (node.props?.landscape?.kind === kind) n += 1; return n; };
  return (
    <div style={{ marginBottom: 8 }} data-testid="site-tools">
      <div style={{ color: C.text, fontSize: 9, fontFamily: MONO, marginBottom: 3 }}>Site and landscaping</div>
      <div style={small}>Double-click to add where the view looks; set its sizes in the Inspector.</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 3 }}>
        {Object.entries(LANDSCAPE_KINDS).map(([kind, def]) => (
          <div key={kind} data-testid={`land-${kind}`} style={{ ...btn, textAlign: "center", userSelect: "none" }} title={`Add a ${def.label.toLowerCase()}`}
            onDoubleClick={() => editor?.enabled && editor.addAtFocus(landscapeSpec(kind, count(kind) + 1))}>{def.label}</div>
        ))}
      </div>
    </div>
  );
}

/** The sizes of one piece of land. */
export function LandscapeSection({ editor, node, land }) {
  const set = (patch) => editor.setNodeProps(node.id, { landscape: { ...node.props.landscape, ...patch } }, "landscape");
  const numField = (key, label, { min = 0, max = 500, step = 0.1, hint = "" } = {}) => (
    <label style={row} title={hint}><span>{label}</span>
      <input type="number" aria-label={label} min={min} max={max} step={step} value={land[key]} onChange={(e) => set({ [key]: Number(e.target.value) })}
        style={{ background: C.panel, color: C.bright, border: `1px solid ${C.line}`, fontSize: 9, fontFamily: MONO, width: "100%" }} /></label>
  );
  const pick = (key, label, options) => (
    <label style={row}><span>{label}</span><select aria-label={label} value={land[key]} onChange={(e) => set({ [key]: e.target.value })}
      style={{ background: C.panel, color: C.text, border: `1px solid ${C.line}`, fontSize: 9, fontFamily: MONO }}>{Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
  );
  const lengthOf = (pts) => pts.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
  // a straight road, path or hedge is made longer or shorter by moving its last point along its line
  const setLength = (L) => { const p = land.pts, a = p.at(-2), b = p.at(-1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, rest = lengthOf(p) - l, k = Math.max(0.5, L - rest) / l; set({ pts: [...p.slice(0, -1), [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]] }); };
  return (
    <div style={{ marginBottom: 8 }} data-testid="landscape-section">
      <div style={{ color: C.dim, fontSize: 9, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 5, fontFamily: MONO }}>{LANDSCAPE_KINDS[land.kind].label}</div>
      {land.kind === "terrain" && <>
        {numField("relief", "Hills (m)", { max: 80, hint: "How high the natural hills and dips are" })}
        <label style={row}><span>Size (m)</span><span style={{ display: "flex", gap: 3 }}>{[0, 1].map((i) => <input key={i} type="number" min="10" max="2000" step="10" value={land.size[i]} aria-label={i ? "Depth" : "Width"} onChange={(e) => { const s = [...land.size]; s[i] = Number(e.target.value); set({ size: s }); }} style={{ background: C.panel, color: C.bright, border: `1px solid ${C.line}`, fontSize: 9, fontFamily: MONO, width: "50%" }} />)}</span></label>
        {numField("cell", "Grid (m)", { min: 0.5, max: 20, step: 0.5, hint: "Finer = smoother hills, more to draw" })}
        {numField("blend", "Batter (m)", { min: 1, max: 200, step: 1, hint: "How far round the platform the ground slopes back to its natural level" })}
        {numField("seed", "Variant", { min: 0, max: 999, step: 1, hint: "Another arrangement of the hills" })}
        <div style={small}>The park stands on a level platform of {land.platform.length} corners; the land round it follows the hills.</div>
      </>}
      {["road", "path", "hedge"].includes(land.kind) && <>
        <label style={row}><span>Length (m)</span><input type="number" min="1" max="2000" step="0.5" value={Math.round(lengthOf(land.pts) * 10) / 10} aria-label="Length" onChange={(e) => setLength(Number(e.target.value))} style={{ background: C.panel, color: C.bright, border: `1px solid ${C.line}`, fontSize: 9, fontFamily: MONO }} /></label>
        {numField("width", "Width (m)", { min: 0.3, max: 40 })}
        {land.kind === "hedge" && numField("height", "Height (m)", { min: 0.3, max: 4 })}
        {land.kind === "path" && pick("surface", "Surface", PATH_SURFACES)}
        {land.kind === "road" && <label style={row}><span>Kerbs, lines</span><input type="checkbox" checked={land.kerb} onChange={(e) => set({ kerb: e.target.checked, lines: e.target.checked })} /></label>}
      </>}
      {land.kind === "parking" && <>{numField("rows", "Rows", { min: 1, max: 10, step: 1 })}{numField("bays", "Bays a side", { min: 1, max: 60, step: 1 })}{numField("bayW", "Bay width", { min: 2, max: 4 })}{numField("bayL", "Bay length", { min: 4, max: 7 })}{numField("aisle", "Aisle (m)", { min: 3, max: 10 })}</>}
      {land.kind === "bed" && <>{pick("plants", "Plants", PLANTS)}{numField("density", "Plants / m²", { min: 0.1, max: 6 })}{numField("height", "Raised (m)", { min: 0, max: 1, step: 0.05 })}</>}
    </div>
  );
}

/** The park's engineering: results, checks and the documents. */
export function WaterParkEngineering() {
  const [design, setDesign] = useState(null), [opts, setOpts] = useState({ windMs: 28, soilKpa: 150 }), [busy, setBusy] = useState(false);
  const basins = useEngineeringStore((s) => s.basins) || [];
  const payload = () => useEngineeringStore.getState().getProjectPayload();
  const run = () => { setBusy(true); try { setDesign(waterParkDesign(payload(), opts)); } finally { setBusy(false); } };
  const setUse = (id, use) => { useEngineeringStore.setState((s) => ({ basins: (s.basins || []).map((b) => (b.id === id ? { ...b, use } : b)), lastUpdated: Date.now() })); setDesign(null); };
  const name = stem(payload().projectName || payload().name);
  return (
    <div style={{ marginTop: 8, borderTop: `1px solid ${C.line}`, paddingTop: 8 }} data-testid="water-park-engineering">
      <div style={{ color: C.text, fontSize: 9, fontFamily: MONO, marginBottom: 3 }}>Water park engineering</div>
      <div style={small}>Flows, pipes, pumps, filters, tanks; structure and footings; quantities and cost; the drawing set. Preliminary: engineers confirm it.</div>
      {basins.length > 0 && <div style={{ marginBottom: 5 }}>{basins.map((b) => (
        <label key={b.id} style={row} title="What the pool is for: sets its turnover, bather load and checks"><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.name}</span>
          <select aria-label={`Use of ${b.name}`} value={poolUse(b)} onChange={(e) => setUse(b.id, e.target.value)} style={{ background: C.panel, color: C.text, border: `1px solid ${C.line}`, fontSize: 9, fontFamily: MONO }}>
            {Object.entries(POOL_USES).filter(([k]) => k !== "pad").map(([k, u]) => <option key={k} value={k}>{u.label}</option>)}</select></label>))}</div>}
      <label style={row}><span>Wind (m/s)</span><input type="number" min="15" max="60" value={opts.windMs} onChange={(e) => setOpts({ ...opts, windMs: Number(e.target.value) })} style={{ background: C.panel, color: C.bright, border: `1px solid ${C.line}`, fontSize: 9, fontFamily: MONO }} /></label>
      <label style={row}><span>Soil (kPa)</span><input type="number" min="50" max="600" value={opts.soilKpa} onChange={(e) => setOpts({ ...opts, soilKpa: Number(e.target.value) })} style={{ background: C.panel, color: C.bright, border: `1px solid ${C.line}`, fontSize: 9, fontFamily: MONO }} /></label>
      <button data-testid="wp-run" onClick={run} disabled={busy} style={{ ...btn, width: "100%", color: C.bright, borderColor: C.accent, marginBottom: 5 }}>{design ? "Work it out again" : "Work out the engineering"}</button>
      {design && <>
        <div data-testid="wp-summary">{designSummary(design).map(([k, v]) => <div key={k} style={{ ...row, gridTemplateColumns: "70px 1fr", marginBottom: 1 }}><span style={{ color: C.dim }}>{k}</span><span style={{ color: C.bright }}>{v}</span></div>)}</div>
        <div style={{ margin: "5px 0" }}>{design.checks.map((c, i) => <div key={i} style={{ color: C[c.level], fontSize: 9, fontFamily: MONO, marginBottom: 2 }}>{c.level === "ok" ? "✓" : c.level === "warn" ? "!" : "✗"} {c.text}</div>)}</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 3 }}>
          <button style={btn} data-testid="wp-drawings" title="Site plan, equipment layout and schedule, elevations, sections, hydraulics, structure, cost: A1 sheets, print to PDF"
            onClick={() => download(`${name}_drawings.html`, drawingSetHtml(drawingSet(payload(), { hydraulics: design.hydraulics, structure: design.structure, cost: design.cost }), `${name}: drawings`))}>Drawings</button>
          <button style={btn} data-testid="wp-report" onClick={() => download(`${name}_engineering.html`, waterParkReportHtml(design))}>Report</button>
          <button style={btn} data-testid="wp-cost" onClick={() => download(`${name}_cost.csv`, costCsv(design.cost), "text/csv")}>Cost CSV</button>
        </div>
      </>}
    </div>
  );
}
