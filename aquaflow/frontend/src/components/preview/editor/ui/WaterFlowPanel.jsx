// "Water flow" panel of the 3D view: add running water anywhere by clicking the scene.
// The logic is in ../waterFlowTool.js; the water itself in engineering/waterFlow.js.
import { useEffect, useState } from "react";
import { FLOW_LIMITS } from "../../../../engineering/waterFlow";

const C = { line: "rgba(88,199,255,0.30)", text: "#cfe0f0", dim: "#8ea4b8", water: "#58c7ff", warn: "#ff8a7a" };
const box = { position: "absolute", top: 54, left: 12, zIndex: 30, width: 318, maxWidth: "calc(100% - 24px)", maxHeight: "min(600px, calc(100% - 76px))",
  overflowY: "auto", padding: 10, borderRadius: 7, background: "rgba(3,8,18,0.96)", border: `1px solid ${C.line}`,
  boxShadow: "0 18px 50px rgba(0,0,0,0.55)", backdropFilter: "blur(10px)", fontFamily: "var(--font-mono), monospace", color: C.text, fontSize: 11 };
const btn = (on = false, color = C.water) => ({ padding: "5px 9px", fontSize: 11, cursor: "pointer", borderRadius: 4, fontFamily: "inherit",
  background: on ? `${color}26` : "rgba(255,255,255,0.03)", color: on ? color : C.text, border: `1px solid ${on ? color : "rgba(255,255,255,0.14)"}` });
const big = (on) => ({ ...btn(on), flex: 1, padding: "9px 8px", textAlign: "left", lineHeight: 1.35 });

function Slider({ label, low, high, value, limits, step, unit, onChange }) {
  return (
    <label style={{ display: "block", marginTop: 8 }}>
      <span style={{ display: "flex", justifyContent: "space-between", color: C.dim }}>
        <span>{label}</span><span style={{ color: C.text }}>{unit === "%" ? `${Math.round(value * 100)} %` : `${Number(value).toFixed(2)} ${unit}`}</span>
      </span>
      <input type="range" min={limits[0]} max={limits[1]} step={step} value={value} aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))} style={{ width: "100%", margin: "3px 0 0" }} />
      <span style={{ display: "flex", justifyContent: "space-between", color: "#5f7488", fontSize: 9 }}><span>{low}</span><span>{high}</span></span>
    </label>
  );
}

/**
 * @param tool    WaterFlowTool
 * @param flows   the project's flows (normalised), from the engineering store
 * @param onClose close the panel
 */
export default function WaterFlowPanel({ tool, flows, onClose }) {
  const [, setTick] = useState(0);
  useEffect(() => tool?.subscribe(() => setTick((n) => n + 1)), [tool]);
  if (!tool) return null;
  const drawing = tool.drawing, selected = flows.find((f) => f.id === tool.selectedId) || null;
  // A stream may be up to 30 m wide and a spring 40 m, but the sliders cover the usual sizes
  // finely; a flow that is already larger keeps its size on the slider.
  const widthMax = Math.max(8, selected?.width || 0), radiusMax = Math.max(12, selected?.radius || 0);

  return (
    <div style={box} data-testid="water-flow-panel">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
        <strong style={{ letterSpacing: ".06em" }}>WATER FLOW</strong>
        <button onClick={onClose} style={{ ...btn(), padding: "2px 6px" }} aria-label="Close">✕</button>
      </div>
      <div style={{ color: C.dim, marginBottom: 8, lineHeight: 1.4 }}>Running water anywhere: on a model, on the paving, on the ground. It follows the surface under it.</div>

      <div style={{ display: "flex", gap: 6 }}>
        <button data-testid="flow-add-stream" style={big(drawing?.shape === "path")} onClick={() => tool.start("path")}>
          <strong>＋ Stream</strong><br /><span style={{ color: C.dim }}>water along a path you click</span>
        </button>
        <button data-testid="flow-add-spring" style={big(drawing?.shape === "spread")} onClick={() => tool.start("spread")}>
          <strong>＋ Spring</strong><br /><span style={{ color: C.dim }}>water spreading out from one spot</span>
        </button>
      </div>

      {drawing && (
        <div data-testid="flow-drawing" style={{ marginTop: 8, padding: 8, borderRadius: 5, border: `1px dashed ${C.water}`, background: "rgba(88,199,255,0.07)", lineHeight: 1.5 }}>
          {drawing.shape === "path" ? (
            <>
              <div><strong>{drawing.points.length === 0 ? "Click where the water starts." : drawing.points.length === 1 ? "Now click along the way the water runs." : "Keep clicking, or double-click where it ends."}</strong></div>
              <div style={{ color: C.dim }}>Enter finishes · Backspace takes back a point · Esc cancels · right-drag and Alt-drag still move the view</div>
              <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                <button data-testid="flow-finish" style={{ ...btn(tool.canFinish()), opacity: tool.canFinish() ? 1 : 0.45 }} disabled={!tool.canFinish()} onClick={() => tool.finish()}>✓ Finish ({drawing.points.length} points)</button>
                <button style={btn()} disabled={!drawing.points.length} onClick={() => tool.undoPoint()}>↶ Point</button>
                <button style={btn()} onClick={() => tool.cancel()}>Cancel</button>
              </div>
            </>
          ) : (
            <>
              <div><strong>Click the spot the water comes out of.</strong></div>
              <div style={{ color: C.dim }}>Esc cancels. The size can be changed afterwards.</div>
              <div style={{ marginTop: 6 }}><button style={btn()} onClick={() => tool.cancel()}>Cancel</button></div>
            </>
          )}
        </div>
      )}

      <div style={{ marginTop: 10, color: C.dim, letterSpacing: ".06em" }}>IN THIS PROJECT ({flows.length})</div>
      {!flows.length && !drawing && <div style={{ color: "#5f7488", marginTop: 4 }}>No water flows yet. Choose Stream or Spring and click in the 3D view.</div>}
      <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 5 }}>
        {flows.map((f) => (
          <button key={f.id} data-testid={`flow-row-${f.id}`} style={{ ...btn(f.id === tool.selectedId), textAlign: "left", display: "flex", justifyContent: "space-between" }}
            onClick={() => tool.select(f.id === tool.selectedId ? null : f.id)}>
            <span>{f.shape === "spread" ? "◎" : "〰"} {f.name || f.id}</span>
            <span style={{ color: C.dim }}>{f.shape === "spread" ? `${(f.radius * 2).toFixed(1)} m across` : `${f.width.toFixed(1)} m wide`}</span>
          </button>
        ))}
      </div>

      {selected && (
        <div data-testid="flow-settings" style={{ marginTop: 8, padding: 8, borderRadius: 5, border: "1px solid rgba(255,255,255,0.12)" }}>
          <input value={selected.name || ""} aria-label="Name" onChange={(e) => tool.update(selected.id, { name: e.target.value })}
            style={{ width: "100%", boxSizing: "border-box", padding: "4px 6px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 4, color: C.text, fontFamily: "inherit", fontSize: 11 }} />
          {selected.shape === "spread"
            ? <Slider label="Size (radius)" low="small" high="large" unit="m" value={selected.radius} limits={[FLOW_LIMITS.radius[0], radiusMax]} step={0.1} onChange={(v) => tool.update(selected.id, { radius: v })} />
            : <Slider label="Width" low="narrow" high="wide" unit="m" value={selected.width} limits={[FLOW_LIMITS.width[0], widthMax]} step={0.1} onChange={(v) => tool.update(selected.id, { width: v })} />}
          <Slider label="Speed" low="slow" high="fast" unit="m/s" value={selected.speed} limits={FLOW_LIMITS.speed} step={0.05} onChange={(v) => tool.update(selected.id, { speed: v })} />
          <Slider label="Amount of water" low="thin film" high="full sheet" unit="%" value={selected.amount} limits={FLOW_LIMITS.amount} step={0.05} onChange={(v) => tool.update(selected.id, { amount: v })} />
          <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
            {selected.shape === "path" && <button data-testid="flow-reverse" style={btn()} onClick={() => tool.reverse(selected.id)} title="Make the water run the other way">⇄ Other direction</button>}
            <button data-testid="flow-delete" style={{ ...btn(false), color: C.warn, marginLeft: "auto" }} onClick={() => tool.remove(selected.id)}>Delete</button>
          </div>
        </div>
      )}
      <div style={{ color: "#5f7488", marginTop: 10, lineHeight: 1.4 }}>Saved with the project. Shown here, in the Studio look and in AquaFlow Render.</div>
    </div>
  );
}
