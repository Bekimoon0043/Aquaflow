// "Pool" and "Ground" panels of the 3D view: draw a pool or a piece of ground on the site by
// clicking, then edit it by numbers. The logic is in ../siteTools.js; the data in
// engineering/sitePools.js (pools) and engineering/siteSurfaces.js (ground).
import { useEffect, useState } from "react";
import { POOL_LIMITS } from "../../../../engineering/sitePools";
import { LAND_SURFACE_TYPES } from "../../../../engineering/siteSurfaces";
import { GROUND_KINDS, GROUND_LIMITS } from "../siteTools";

const C = { text: "#cfe0f0", dim: "#8ea4b8", faint: "#5f7488", pool: "#58c7ff", ground: "#9ad17a", warn: "#ff8a7a" };
const boxOf = (color) => ({ position: "absolute", top: 54, left: 12, zIndex: 30, width: 336, maxWidth: "calc(100% - 24px)", maxHeight: "min(680px, calc(100% - 76px))",
  overflowY: "auto", padding: 10, borderRadius: 7, background: "rgba(3,8,18,0.96)", border: `1px solid ${color}4d`,
  boxShadow: "0 18px 50px rgba(0,0,0,0.55)", backdropFilter: "blur(10px)", fontFamily: "var(--font-mono), monospace", color: C.text, fontSize: 11 });
const btn = (on = false, color = C.pool) => ({ padding: "5px 9px", fontSize: 11, cursor: "pointer", borderRadius: 4, fontFamily: "inherit",
  background: on ? `${color}26` : "rgba(255,255,255,0.03)", color: on ? color : C.text, border: `1px solid ${on ? color : "rgba(255,255,255,0.14)"}` });
const big = (on, color) => ({ ...btn(on, color), padding: "8px 8px", textAlign: "left", lineHeight: 1.35 });
const field = { boxSizing: "border-box", padding: "3px 5px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 4,
  color: C.text, fontFamily: "inherit", fontSize: 11 };
const card = { marginTop: 8, padding: 8, borderRadius: 5, border: "1px solid rgba(255,255,255,0.12)" };
const hintBox = (color) => ({ marginTop: 8, padding: 8, borderRadius: 5, border: `1px dashed ${color}`, background: `${color}12`, lineHeight: 1.5 });
const note = { margin: "6px 0 0", color: C.dim, lineHeight: 1.45 };
const clamp = (v, [a, b]) => Math.min(b, Math.max(a, v));

/** The tool's state, read again whenever the tool or the project says it changed. */
function useTool(tool, deps = []) {
  const [, tick] = useState(0);
  useEffect(() => tool?.subscribe(() => tick((n) => n + 1)), [tool]);
  // The outline of what is open follows the project (an undo, an edit in the 2D designer).
  useEffect(() => { tool?.refresh?.(); }, deps);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => tool?.close?.(), [tool]);
}

/**
 * One number to type. Typing a valid number changes the value at once; an empty field gives null
 * when `blank` names what that means (the standard level), else it is ignored.
 */
function Num({ label, value, onChange, limits, step = 0.1, unit = "m", blank = null, id, title, disabled = false }) {
  const [text, setText] = useState(null);                 // what is being typed; null when not typing
  const shown = value === null || value === undefined ? "" : String(Number(Number(value).toFixed(3)));
  return (
    <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, marginTop: 6, color: C.dim, opacity: disabled ? 0.5 : 1 }}
      title={title} data-testid={id ? `num-${id}` : undefined}>
      <span>{label}</span>
      <span style={{ display: "flex", alignItems: "center", gap: 4, color: C.text, whiteSpace: "nowrap" }}>
        <input type="number" aria-label={label} value={text ?? shown} step={step} min={limits?.[0]} max={limits?.[1]} placeholder={blank || ""} disabled={disabled}
          onFocus={() => setText(shown)} onBlur={() => setText(null)}
          onChange={(e) => {
            setText(e.target.value);
            if (e.target.value === "") { if (blank) onChange(null); return; }
            const v = Number(e.target.value);
            if (Number.isFinite(v)) onChange(limits ? clamp(v, limits) : v);
          }}
          style={{ ...field, width: 76, textAlign: "right" }} />
        <span style={{ minWidth: 14, color: C.dim }}>{unit}</span>
      </span>
    </label>
  );
}

const Name = ({ value, onChange, label = "Name" }) => (
  <input value={value || ""} aria-label={label} onChange={(e) => onChange(e.target.value)} style={{ ...field, width: "100%", padding: "4px 6px" }} />
);

function Choice({ label, value, options, onChange, color, title }) {
  return (
    <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }} title={title}>
      <span style={{ color: C.dim, marginRight: "auto" }}>{label}</span>
      {options.map((o) => <button key={o.value} style={btn(o.value === value, color)} onClick={() => onChange(o.value)} aria-pressed={o.value === value}>{o.label}</button>)}
    </div>
  );
}

/** What to do next while a shape is being drawn. */
function Drawing({ tool, color, what }) {
  const d = tool.drawing, n = d.points.length;
  const step = d.shape === "rect" ? (n ? "Click the opposite corner." : "Click one corner on the ground.")
    : d.shape === "circle" ? (n ? "Click where the rim is." : "Click the centre on the ground.")
      : n < 3 ? `Click the corners in turn (${n} so far).` : "Click more corners, or double-click (or Enter) to close it.";
  return (
    <div style={hintBox(color)} data-testid="site-drawing">
      <div><strong style={{ color }}>Drawing {what}.</strong> {step}</div>
      <div style={{ color: C.dim }}>Snaps to 1 m; hold Shift for 10 cm. Esc cancels{d.shape === "outline" ? ", Backspace takes a corner back" : ""}.</div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6 }}>
        <span data-testid="site-readout" style={{ marginRight: "auto", color: C.text }}>{tool.readout()}</span>
        {d.shape === "outline" && <button style={btn(false, color)} disabled={!tool.canFinish()} onClick={() => tool.finish()}>Close outline</button>}
        <button style={btn(false, color)} onClick={() => tool.cancel()}>Cancel</button>
      </div>
    </div>
  );
}

const POOL_KIND = { circle: "Round", ellipse: "Oval", rect: "Rectangle", outline: "Outline" };
const CLEAR = [{ value: "auto", label: "Auto" }, { value: "on", label: "On" }, { value: "off", label: "Off" }];

/**
 * @param tool   PoolTool
 * @param basins the project's basins (so the panel follows every change, an undo included)
 */
export function PoolPanel({ tool, basins, geometry, onClose }) {
  useTool(tool, [basins, geometry]);
  if (!tool) return null;
  const pools = tool.pools(), open = pools.find((p) => p.id === tool.selectedId) || null, siteOrigin = tool.siteOrigin();
  const set = (edit) => tool.update(open.id, edit);
  return (
    <div style={boxOf(C.pool)} data-testid="pool-panel" onKeyDown={(e) => e.stopPropagation()}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <strong style={{ letterSpacing: ".06em" }}>POOL</strong>
        <button onClick={onClose} style={{ ...btn(), padding: "2px 6px" }} aria-label="Close the pool panel">✕</button>
      </div>
      <p style={note}>Draw a pool on the ground, then set its size and levels by numbers.</p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6, marginTop: 8 }}>
        <button data-testid="pool-draw-rect" style={big(tool.drawing?.shape === "rect", C.pool)} onClick={() => tool.start("rect")}><strong>▭ Rectangle</strong><br /><span style={{ color: C.dim }}>two corners</span></button>
        <button data-testid="pool-draw-circle" style={big(tool.drawing?.shape === "circle", C.pool)} onClick={() => tool.start("circle")}><strong>◯ Round</strong><br /><span style={{ color: C.dim }}>centre, then rim</span></button>
        <button data-testid="pool-draw-outline" style={big(tool.drawing?.shape === "outline", C.pool)} onClick={() => tool.start("outline")}><strong>✎ Outline</strong><br /><span style={{ color: C.dim }}>any shape</span></button>
      </div>
      {!siteOrigin && <p style={{ ...note, color: "#e6c98a" }} data-testid="pool-legacy-note">This project keeps its first pool in the middle of the 3D space: wherever you draw it, it is shown there.</p>}
      {tool.drawing && <Drawing tool={tool} color={C.pool} what="a pool" />}
      {tool.message && !tool.drawing && <p style={{ ...note, color: C.warn }}>{tool.message}</p>}

      <div style={{ marginTop: 10, color: C.dim }}>{pools.length ? `Pools (${pools.length})` : "No pool yet."}</div>
      {pools.map((p) => (
        <div key={p.id} style={{ ...card, borderColor: p.id === open?.id ? C.pool : "rgba(255,255,255,0.12)" }} data-testid={`pool-row-${p.index}`}>
          <button onClick={() => tool.select(p.id === open?.id ? null : p.id)} aria-expanded={p.id === open?.id}
            style={{ ...btn(p.id === open?.id, C.pool), width: "100%", display: "flex", justifyContent: "space-between", gap: 6, border: "none", background: "transparent", padding: 0 }}>
            <span>{p.name}</span>
            <span style={{ color: C.dim }}>{POOL_KIND[p.kind]} · {p.kind === "circle" ? `Ø ${Number((p.radius * 2).toFixed(2))} m` : `${Number(p.width.toFixed(2))} × ${Number(p.length.toFixed(2))} m`}</span>
          </button>
          {p.id === open?.id && (
            <div style={{ marginTop: 8 }}>
              <Name value={p.name} onChange={(name) => set({ name })} label="Pool name" />
              {p.kind === "circle"
                ? <Num id="pool-radius" label="Radius" value={p.radius} limits={POOL_LIMITS.radius} onChange={(radius) => set({ radius })} />
                : <>
                  <Num id="pool-width" label="Width (X)" value={p.width} limits={POOL_LIMITS.size} onChange={(width) => set({ width })} />
                  <Num id="pool-length" label="Length (Y)" value={p.length} limits={POOL_LIMITS.size} onChange={(length) => set({ length })} />
                </>}
              {(siteOrigin || p.index > 0) && <>
                <Num id="pool-x" label="Centre X" value={p.x} limits={POOL_LIMITS.position} step={0.5} onChange={(x) => set({ x })} />
                <Num id="pool-y" label="Centre Y" value={p.y} limits={POOL_LIMITS.position} step={0.5} onChange={(y) => set({ y })} />
                <p style={note} data-testid="pool-move-hint">
                  {tool.moved?.id === p.id
                    ? `Moved with the ${tool.moved.fixtures} fixture${tool.moved.fixtures === 1 ? "" : "s"} standing in it.`
                    : "Moving a pool takes the fixtures standing in it along."}
                </p>
              </>}
              <Num id="pool-floor" label="Floor level" value={p.floorLevel} limits={POOL_LIMITS.floorLevel} step={0.05} blank="-0.45"
                title="Height of the pool floor; the ground is 0. Empty = the standard 0.45 m below ground." onChange={(floorLevel) => set({ floorLevel })} />
              <Num id="pool-wall" label="Wall height" value={p.wallHeight} limits={POOL_LIMITS.wallHeight} step={0.05} blank="0.9"
                title="Height of the wall from the floor to the top of the kerb. Empty = up to the standard kerb, 0.45 m above ground." onChange={(wallHeight) => set({ wallHeight })} />
              <Num id="pool-water" label="Water level" value={p.waterLevel} limits={POOL_LIMITS.waterLevel} step={0.05}
                title="Height of the water surface in AquaFlow Render; the ground is 0." onChange={(waterLevel) => set({ waterLevel: waterLevel ?? 0 })} />
              <Choice label="Clear water" value={p.clearWater} options={CLEAR} color={C.pool} onChange={(clearWater) => set({ clearWater })}
                title="AquaFlow Render. Auto: clear when no fountain jet stands in the pool. On: the floor is seen through the water. Off: dark show water." />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, color: C.faint }}>
                <span>{p.area} m²{p.islands ? ` · ${p.islands} island${p.islands > 1 ? "s" : ""}` : ""}</span>
                <button data-testid="pool-delete" style={btn(false, C.warn)} onClick={() => tool.remove(p.id)} title="Delete this pool. The fixtures in it stay.">Delete pool</button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * @param tool     GroundTool
 * @param surfaces the project's site surfaces (so the panel follows every change)
 */
export function GroundPanel({ tool, surfaces, onClose }) {
  useTool(tool, [surfaces]);
  if (!tool) return null;
  const rows = tool.surfaces(), open = rows.find((s) => s.id === tool.selectedId) || null;
  const set = (edit) => tool.update(open.id, edit);
  const kindOf = (key) => LAND_SURFACE_TYPES.find((k) => k.key === key) || LAND_SURFACE_TYPES[0];
  const swatch = (color) => <span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: color, marginRight: 5, verticalAlign: "-1px" }} />;
  return (
    <div style={boxOf(C.ground)} data-testid="ground-panel" onKeyDown={(e) => e.stopPropagation()}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <strong style={{ letterSpacing: ".06em" }}>GROUND</strong>
        <button onClick={onClose} style={{ ...btn(), padding: "2px 6px" }} aria-label="Close the ground panel">✕</button>
      </div>
      <p style={note}>Choose what the ground is, then draw it: grass, paving, soil, rock or sand.</p>
      <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 8 }}>
        {GROUND_KINDS.map((k) => (
          <button key={k.key} data-testid={`ground-kind-${k.key}`} style={btn(tool.settings.type === k.key, C.ground)} aria-pressed={tool.settings.type === k.key}
            onClick={() => tool.setSettings({ type: k.key })}>{swatch(k.color)}{k.label}</button>
        ))}
      </div>
      <Num id="ground-next-height" label="Height above the ground" value={tool.settings.elevation} limits={GROUND_LIMITS.elevation} step={0.01}
        title="How far the surface stands above level 0: 0.02 m lies flat on the ground, 0.15 m is a raised kerb." onChange={(elevation) => tool.setSettings({ elevation: elevation ?? 0.02 })} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 8 }}>
        <button data-testid="ground-draw-rect" style={big(tool.drawing?.shape === "rect", C.ground)} onClick={() => tool.start("rect")}><strong>▭ Rectangle</strong><br /><span style={{ color: C.dim }}>two corners</span></button>
        <button data-testid="ground-draw-outline" style={big(tool.drawing?.shape === "outline", C.ground)} onClick={() => tool.start("outline")}><strong>✎ Outline</strong><br /><span style={{ color: C.dim }}>any shape</span></button>
      </div>
      {tool.drawing && <Drawing tool={tool} color={C.ground} what={kindOf(tool.settings.type).label.toLowerCase()} />}
      {tool.message && !tool.drawing && <p style={{ ...note, color: C.warn }}>{tool.message}</p>}

      <div style={{ marginTop: 10, color: C.dim }}>{rows.length ? `Ground surfaces (${rows.length})` : "No ground drawn yet."}</div>
      {rows.map((s) => (
        <div key={s.id} style={{ ...card, borderColor: s.id === open?.id ? C.ground : "rgba(255,255,255,0.12)", opacity: s.visible ? 1 : 0.6 }} data-testid={`ground-row-${s.index}`}>
          <button onClick={() => tool.select(s.id === open?.id ? null : s.id)} aria-expanded={s.id === open?.id}
            style={{ ...btn(s.id === open?.id, C.ground), width: "100%", display: "flex", justifyContent: "space-between", gap: 6, border: "none", background: "transparent", padding: 0 }}>
            <span>{swatch(kindOf(s.type).color)}{s.name}</span>
            <span style={{ color: C.dim }}>{Number(s.width.toFixed(2))} × {Number(s.length.toFixed(2))} m</span>
          </button>
          {s.id === open?.id && (
            <div style={{ marginTop: 8 }}>
              <Name value={s.name} onChange={(name) => set({ name })} label="Surface name" />
              <label style={{ marginTop: 6, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, color: C.dim }}>
                <span>Kind</span>
                <select value={s.type} onChange={(e) => set({ type: e.target.value })} aria-label="Kind of ground" style={{ ...field, background: "#0a1626" }}>
                  {!GROUND_KINDS.some((k) => k.key === s.type) && <option value={s.type}>{kindOf(s.type).label}</option>}
                  {GROUND_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
                </select>
              </label>
              <Num id="ground-height" label="Height above the ground" value={s.elevation} limits={GROUND_LIMITS.elevation} step={0.01} onChange={(elevation) => set({ elevation })} />
              <Num id="ground-width" label="Width (X)" value={s.width} limits={GROUND_LIMITS.size} step={0.5} onChange={(width) => set({ width })} />
              <Num id="ground-length" label="Length (Y)" value={s.length} limits={GROUND_LIMITS.size} step={0.5} onChange={(length) => set({ length })} />
              <Num id="ground-x" label="Centre X" value={s.x} limits={GROUND_LIMITS.position} step={0.5} onChange={(x) => set({ x })} />
              <Num id="ground-y" label="Centre Y" value={s.y} limits={GROUND_LIMITS.position} step={0.5} onChange={(y) => set({ y })} />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, color: C.faint }}>
                <label style={{ display: "flex", alignItems: "center", gap: 5, color: C.dim }}>
                  <input type="checkbox" checked={s.visible} onChange={(e) => set({ visible: e.target.checked })} /> Shown
                </label>
                <span>{s.area} m² · {s.corners} corners</span>
                <button data-testid="ground-delete" style={btn(false, C.warn)} onClick={() => tool.remove(s.id)}>Delete</button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
