// "Water" panel of the 3D view: add water anywhere by clicking the scene: a stream, a spring,
// a waterfall over an edge, a spout out of a sculpture, a river over a river bed, nozzles on an object. Every value has a
// slider and a number field. The logic is in ../waterFlowTool.js; the water itself in
// engineering/waterFlow.js, waterFalls.js and waterRivers.js.
import { useEffect, useState } from "react";
import { FLOW_LIMITS } from "../../../../engineering/waterFlow";
import { FALL_LIMITS, fallReach, fallRun, fallSpeed, lipWidth, stepRunOf, weirSpeed } from "../../../../engineering/waterFalls";
import { RIVER_LIMITS, STEP_MIN, heldPoints, riverLength, riverWidth, stepCandidates } from "../../../../engineering/waterRivers";
import { NOZZLE_LIMITS, OBJECT_NOZZLES } from "../waterFlowTool";
import { FALL_LOOK_FIELDS, FALL_LOOK_KEYS, FALL_PRESETS, LOOK_DEFAULTS, RIVER_LOOK_FIELDS, RIVER_LOOK_KEYS, RIVER_PRESETS, lookValue, presetOf, presetPatch } from "../../../../engineering/waterLooks";

const C = { line: "rgba(88,199,255,0.30)", text: "#cfe0f0", dim: "#8ea4b8", faint: "#5f7488", water: "#58c7ff", warn: "#ff8a7a" };
const box = { position: "absolute", top: 54, left: 12, zIndex: 30, width: 336, maxWidth: "calc(100% - 24px)", maxHeight: "min(680px, calc(100% - 76px))",
  overflowY: "auto", padding: 10, borderRadius: 7, background: "rgba(3,8,18,0.96)", border: `1px solid ${C.line}`,
  boxShadow: "0 18px 50px rgba(0,0,0,0.55)", backdropFilter: "blur(10px)", fontFamily: "var(--font-mono), monospace", color: C.text, fontSize: 11 };
const btn = (on = false, color = C.water) => ({ padding: "5px 9px", fontSize: 11, cursor: "pointer", borderRadius: 4, fontFamily: "inherit",
  background: on ? `${color}26` : "rgba(255,255,255,0.03)", color: on ? color : C.text, border: `1px solid ${on ? color : "rgba(255,255,255,0.14)"}` });
const big = (on) => ({ ...btn(on), padding: "8px 8px", textAlign: "left", lineHeight: 1.35 });
const field = { boxSizing: "border-box", padding: "3px 5px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 4,
  color: C.text, fontFamily: "inherit", fontSize: 11 };
const card = { marginTop: 8, padding: 8, borderRadius: 5, border: "1px solid rgba(255,255,255,0.12)" };
const hintBox = { marginTop: 8, padding: 8, borderRadius: 5, border: `1px dashed ${C.water}`, background: "rgba(88,199,255,0.07)", lineHeight: 1.5 };
const clamp = (v, [a, b]) => Math.min(b, Math.max(a, v));

/**
 * One number: a slider for the usual range and a field to type any allowed value.
 * limits: what is allowed; range: what the slider covers (the limits when absent); scale: the field
 * shows value × scale (100 for a share shown as per cent).
 */
function Num({ label, value, onChange, limits, range, step = 0.1, unit = "", scale = 1, digits = 2, low, high, slider = true, id }) {
  const [text, setText] = useState(null);                 // what is being typed; null when not typing
  const shown = (v) => String(Number((v * scale).toFixed(digits)));
  const r = range || limits, sliderMax = Math.max(r[1], value);
  return (
    <label style={{ display: "block", marginTop: 8 }} data-testid={id ? `num-${id}` : undefined}>
      <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, color: C.dim }}>
        <span>{label}</span>
        <span style={{ display: "flex", alignItems: "center", gap: 4, color: C.text, whiteSpace: "nowrap" }}>
          <input type="number" aria-label={`${label} (number)`} value={text ?? shown(value)} step={step * scale} min={limits[0] * scale} max={limits[1] * scale}
            onFocus={() => setText(shown(value))} onBlur={() => setText(null)}
            onChange={(e) => { setText(e.target.value); const v = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(v)) onChange(clamp(v / scale, limits)); }}
            style={{ ...field, width: 68, textAlign: "right" }} />
          <span style={{ minWidth: 26, color: C.dim }}>{unit}</span>
        </span>
      </span>
      {slider && <input type="range" min={r[0]} max={sliderMax} step={step} value={value} aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))} style={{ width: "100%", margin: "3px 0 0" }} />}
      {slider && (low || high) && <span style={{ display: "flex", justifyContent: "space-between", color: C.faint, fontSize: 9 }}><span>{low}</span><span>{high}</span></span>}
    </label>
  );
}

function Choice({ label, value, options, onChange }) {
  return (
    <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
      <span style={{ color: C.dim, marginRight: "auto" }}>{label}</span>
      {options.map((o) => <button key={o.value} style={btn(o.value === value)} onClick={() => onChange(o.value)} aria-pressed={o.value === value}>{o.label}</button>)}
    </div>
  );
}

const Name = ({ value, onChange }) => (
  <input value={value || ""} aria-label="Name" onChange={(e) => onChange(e.target.value)} style={{ ...field, width: "100%", padding: "4px 6px" }} />
);

const KindSelect = ({ value, onChange }) => (
  <label style={{ marginTop: 8, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, color: C.dim }}>
    <span>Kind of nozzle</span>
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Kind of nozzle" style={{ ...field, background: "#0a1626" }}>
      {!OBJECT_NOZZLES.some((k) => k.key === value) && <option value={value}>{value || "other"}</option>}
      {OBJECT_NOZZLES.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
    </select>
  </label>
);

/**
 * The clicked points as numbers (plan metres; height where the point has one), to move a point
 * exactly or take one out. min: how few points may remain.
 */
function Points({ points, min, onChange, heights = true }) {
  const cell = { ...field, width: heights ? 64 : 92, textAlign: "right" };
  const set = (i, key, text) => { const v = Number(text); if (text === "" || !Number.isFinite(v)) return; onChange(points.map((p, k) => (k === i ? { ...p, [key]: v } : p))); };
  return (
    <details style={{ marginTop: 8 }} data-testid="flow-points">
      <summary style={{ cursor: "pointer", color: C.dim }}>Points ({points.length}): position{heights ? " and height" : ""} in metres</summary>
      <div style={{ display: "grid", gridTemplateColumns: `18px repeat(${heights ? 3 : 2}, 1fr) 22px`, gap: 4, alignItems: "center", marginTop: 5, color: C.faint }}>
        <span /><span>X</span><span>Y</span>{heights && <span>Height</span>}<span />
        {points.map((p, i) => (
          <div key={i} style={{ display: "contents" }}>
            <span style={{ color: C.dim }}>{i + 1}</span>
            <input type="number" step={0.1} aria-label={`Point ${i + 1} X`} value={p.x} onChange={(e) => set(i, "x", e.target.value)} style={cell} />
            <input type="number" step={0.1} aria-label={`Point ${i + 1} Y`} value={p.y} onChange={(e) => set(i, "y", e.target.value)} style={cell} />
            {heights && <input type="number" step={0.05} aria-label={`Point ${i + 1} height`} value={p.level} onChange={(e) => set(i, "level", e.target.value)} style={cell} />}
            <button aria-label={`Remove point ${i + 1}`} title="Take this point out" disabled={points.length <= min} onClick={() => onChange(points.filter((_, k) => k !== i))}
              style={{ ...btn(), padding: "1px 5px", opacity: points.length <= min ? 0.35 : 1 }}>×</button>
          </div>
        ))}
      </div>
    </details>
  );
}

/**
 * One look setting of AquaFlow Render (waterLooks.js): a slider with a one-line hint. Left at its default it is not saved;
 * "↺" takes a changed value back out. auto: the setting has an automatic value (null) the user may replace.
 */
function LookNum({ field, f, set }) {
  const [key, label, hint, range, step] = field, saved = Number.isFinite(Number(f[key])) && f[key] !== null && f[key] !== "";
  const def = LOOK_DEFAULTS[key], auto = def === null, value = lookValue(f, key);
  return (
    <div style={{ marginTop: 8 }} data-testid={`look-${key}`} title={hint}>
      <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, color: C.dim }}>
        <span>{label}</span>
        <span style={{ display: "flex", alignItems: "center", gap: 4, color: saved ? C.text : C.faint, whiteSpace: "nowrap" }}>
          {auto && !saved ? "automatic" : `${Math.round(value * 100)} %${saved ? "" : " (default)"}`}
          {auto && !saved && <button style={{ ...btn(), padding: "1px 5px" }} aria-label={`${label}: set it`} onClick={() => set({ [key]: 0.3 })}>Set</button>}
          {saved && <button style={{ ...btn(), padding: "1px 5px" }} aria-label={`${label}: back to ${auto ? "automatic" : "default"}`} title={auto ? "Back to automatic" : "Back to the default"} onClick={() => set({ [key]: undefined })}>↺</button>}
        </span>
      </span>
      {(!auto || saved) && <input type="range" min={range[0]} max={range[1]} step={step} value={value ?? 0} aria-label={label}
        onChange={(e) => set({ [key]: Number(e.target.value) })} style={{ width: "100%", margin: "3px 0 0" }} />}
      <div style={{ color: C.faint, fontSize: 9, lineHeight: 1.3 }}>{hint}</div>
    </div>
  );
}

/** A select of ready-made looks; choosing one sets its settings (fine-tune them afterwards). */
function LookPreset({ id, label, presets, f, keys, set }) {
  const now = presetOf(f, presets, keys);
  return (
    <label style={{ marginTop: 8, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, color: C.dim }}>
      <span>{label}</span>
      <select data-testid={id} aria-label={label} value={now || ""} onChange={(e) => { const p = presets.find((x) => x.key === e.target.value); if (p) set(presetPatch(p, keys)); }}
        style={{ ...field, background: "#0a1626", maxWidth: 190 }}>
        {!now && <option value="">Your own settings</option>}
        {presets.map((p) => <option key={p.key} value={p.key} title={p.hint}>{p.label}</option>)}
      </select>
    </label>
  );
}

/** How a fall (or a river's steps) looks in AquaFlow Render: a preset and the five settings. */
function FallLook({ f, set, title = "How it looks in AquaFlow Render" }) {
  return (
    <details style={{ marginTop: 8 }} data-testid="fall-look" open>
      <summary style={{ cursor: "pointer", color: C.dim }}>{title}</summary>
      <LookPreset id="fall-look-preset" label="Look of the fall" presets={FALL_PRESETS} f={f} keys={FALL_LOOK_KEYS} set={set} />
      {FALL_LOOK_FIELDS.map((field) => <LookNum key={field[0]} field={field} f={f} set={set} />)}
    </details>
  );
}

function FlowSettings({ tool, f }) {
  // A stream may be up to 30 m wide and a spring 40 m, but the sliders cover the usual sizes finely.
  const set = (patch) => tool.update(f.id, patch);
  return (
    <div data-testid="flow-settings" style={card}>
      <Name value={f.name} onChange={(name) => set({ name })} />
      {f.shape === "spread"
        ? <Num id="radius" label="Size (radius)" low="small" high="large" unit="m" value={f.radius} limits={FLOW_LIMITS.radius} range={[FLOW_LIMITS.radius[0], 12]} onChange={(v) => set({ radius: v })} />
        : <Num id="width" label="Width" low="narrow" high="wide" unit="m" value={f.width} limits={FLOW_LIMITS.width} range={[FLOW_LIMITS.width[0], 8]} onChange={(v) => set({ width: v })} />}
      <Num id="speed" label="Speed" low="slow" high="fast" unit="m/s" value={f.speed} limits={FLOW_LIMITS.speed} step={0.05} onChange={(v) => set({ speed: v })} />
      <Num id="amount" label="Amount of water" low="thin film" high="full sheet" unit="%" scale={100} digits={0} value={f.amount} limits={FLOW_LIMITS.amount} step={0.05} onChange={(v) => set({ amount: v })} />
      <Num id="foam" label="White water" low="clear" high="foaming" unit="%" scale={100} digits={0} value={f.foam ?? 1} limits={FLOW_LIMITS.foam} step={0.05} onChange={(v) => set({ foam: v })} />
      <Num id="waves" label="Wave fronts" low="smooth" high="rolling" unit="%" scale={100} digits={0} value={f.waves ?? 1} limits={FLOW_LIMITS.waves} step={0.05} onChange={(v) => set({ waves: v })} />
      <Points points={f.shape === "spread" ? f.path.slice(0, 1) : f.path} min={f.shape === "spread" ? 1 : 2} onChange={(path) => set({ path })} />
      <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
        {f.shape === "path" && <button data-testid="flow-reverse" style={btn()} onClick={() => tool.reverse(f.id)} title="Make the water run the other way">⇄ Other direction</button>}
        <button data-testid="flow-delete" style={{ ...btn(false), color: C.warn, marginLeft: "auto" }} onClick={() => tool.remove(f.id)}>Delete</button>
      </div>
    </div>
  );
}

function FallSettings({ tool, f }) {
  const set = (patch) => tool.update(f.id, patch);
  const own = f.speed > 0, steps = f.steps || 1, tier = { ...f, drop: f.drop / steps };
  return (
    <div data-testid="fall-settings" style={card}>
      <Name value={f.name} onChange={(name) => set({ name })} />
      <Num id="drop" label="Height of the fall" low="low" high="tall" unit="m" value={f.drop} limits={FALL_LIMITS.drop} range={[FALL_LIMITS.drop[0], 12]} onChange={(v) => set({ drop: v })} />
      <Num id="flow" label="Amount of water" low="thin veil" high="heavy" unit="L/s·m" digits={0} step={1} value={f.flow} limits={FALL_LIMITS.flow} range={[FALL_LIMITS.flow[0], 200]} onChange={(v) => set({ flow: v })} />
      <Choice label="How far it is thrown" value={own ? "own" : "auto"} options={[{ value: "auto", label: "From the amount" }, { value: "own", label: "Set it" }]}
        onChange={(v) => set({ speed: v === "own" ? Number(fallSpeed(f).toFixed(2)) : 0 })} />
      {own && <Num id="fall-speed" label="Speed off the edge" low="drops straight" high="shoots out" unit="m/s" step={0.05} value={f.speed} limits={FALL_LIMITS.speed} range={[FALL_LIMITS.speed[0], 6]} onChange={(v) => set({ speed: v })} />}
      <div style={{ color: C.faint, marginTop: 3 }}>
        Leaves the edge at {(own ? f.speed : weirSpeed(f.flow)).toFixed(2)} m/s and lands {fallReach(tier).reach.toFixed(2)} m out{steps > 1 ? ` on each step; the last step is ${fallRun(f).toFixed(2)} m from the edge` : ""}.
      </div>
      {f.spout
        ? <Num id="spout-width" label="Width of the opening" low="thin" high="wide" unit="m" step={0.01} value={lipWidth(f)} limits={FALL_LIMITS.width} range={[FALL_LIMITS.width[0], 1.5]} onChange={(v) => set({ width: v })} />
        : <>
          <Num id="steps" label="Steps (cascade)" low="one fall" high="many steps" unit="" digits={0} step={1} value={steps} limits={FALL_LIMITS.steps} range={[1, 12]} onChange={(v) => set({ steps: Math.round(v) })} />
          {steps > 1 && <Num id="step-run" label="Depth of each step" low="close" high="far apart" unit="m" step={0.05} value={stepRunOf(f)} limits={[0.05, FALL_LIMITS.stepRun[1]]} range={[0.05, 4]} onChange={(v) => set({ stepRun: v })} />}
        </>}
      <Num id="fall-foam" label="White water" low="glassy" high="foaming" unit="%" scale={100} digits={0} step={0.05} value={f.foam ?? 1} limits={FALL_LIMITS.foam} onChange={(v) => set({ foam: v })} />
      <Num id="level" label="Height of the edge above the ground" unit="m" step={0.05} slider={false} value={f.level} limits={FALL_LIMITS.level} onChange={(v) => set({ level: v })} />
      {!f.spout && <Points points={f.lip} min={2} heights={false} onChange={(lip) => set({ lip })} />}
      <Choice label="Look" value={f.style} options={[{ value: "sheet", label: "Smooth sheet" }, { value: "rain", label: "Separate streams" }]} onChange={(style) => set({ style })} />
      {!f.spout && <FallLook f={f} set={set} />}
      <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
        <button data-testid="fall-reverse" style={btn()} onClick={() => tool.reverse(f.id)} title="Make the water fall to the other side of the edge">⇄ Other side</button>
        <button data-testid="fall-delete" style={{ ...btn(false), color: C.warn, marginLeft: "auto" }} onClick={() => tool.remove(f.id)}>Delete</button>
      </div>
    </div>
  );
}

/** The points of a river: where it lies, its water level and width there, a new place by a click, or out. */
function RiverPoints({ tool, f }) {
  const points = f.path, cell = { ...field, width: 52, textAlign: "right" };
  const set = (i, key, text) => { const v = Number(text); if (text === "" || !Number.isFinite(v)) return; tool.update(f.id, { path: points.map((p, k) => (k === i ? { ...p, [key]: v } : p)) }); };
  return (
    <details style={{ marginTop: 8 }} data-testid="river-points">
      <summary style={{ cursor: "pointer", color: C.dim }}>Points ({points.length}): position, water level and width in metres</summary>
      <div style={{ color: C.faint, marginTop: 4, lineHeight: 1.4 }}>Point 1 is where the water comes from. ⌖ puts a point somewhere else: click the bed there.</div>
      <div style={{ display: "grid", gridTemplateColumns: "16px repeat(4, 1fr) 22px 22px", gap: 3, alignItems: "center", marginTop: 5, color: C.faint }}>
        <span /><span>X</span><span>Y</span><span>Water</span><span>Width</span><span /><span />
        {points.map((p, i) => (
          <div key={i} style={{ display: "contents" }}>
            <span style={{ color: C.dim }}>{i + 1}</span>
            <input type="number" step={0.1} aria-label={`Point ${i + 1} X`} value={p.x} onChange={(e) => set(i, "x", e.target.value)} style={cell} />
            <input type="number" step={0.1} aria-label={`Point ${i + 1} Y`} value={p.y} onChange={(e) => set(i, "y", e.target.value)} style={cell} />
            <input type="number" step={0.05} aria-label={`Point ${i + 1} water level`} value={p.level} onChange={(e) => set(i, "level", e.target.value)} style={cell} />
            <input type="number" step={0.1} aria-label={`Point ${i + 1} width`} value={p.width} onChange={(e) => set(i, "width", e.target.value)} style={cell} />
            <button aria-label={`Move point ${i + 1}`} data-testid={`river-move-${i + 1}`} title="Click a new place for this point" onClick={() => tool.movePoint(f.id, i)} style={{ ...btn(), padding: "1px 4px" }}>⌖</button>
            <button aria-label={`Remove point ${i + 1}`} title="Take this point out" disabled={points.length <= 2} onClick={() => tool.update(f.id, { path: points.filter((_, k) => k !== i) })}
              style={{ ...btn(), padding: "1px 5px", opacity: points.length <= 2 ? 0.35 : 1 }}>×</button>
          </div>
        ))}
      </div>
    </details>
  );
}

function RiverSettings({ tool, f }) {
  const set = (patch) => tool.update(f.id, patch);
  const width = riverWidth(f), even = f.path.every((p) => Math.abs(p.width - f.path[0].width) < 0.01);
  const held = heldPoints(f), offered = stepCandidates(f.path), steps = f.path.map((p, i) => ({ i, drop: p.drop })).filter((s) => s.drop > 0);
  const fall = f.path[0].level - f.path.at(-1).level;
  return (
    <div data-testid="river-settings" style={card}>
      <Name value={f.name} onChange={(name) => set({ name })} />
      <div style={{ color: C.faint, marginTop: 4 }}>{riverLength(f).toFixed(1)} m long, the water falls {Math.max(0, fall).toFixed(2)} m from point 1 to point {f.path.length}.</div>
      <Num id="river-width" label={even ? "Width" : "Width (all points; now they differ)"} low="narrow" high="wide" unit="m" value={width} limits={RIVER_LIMITS.width} range={[RIVER_LIMITS.width[0], 20]} onChange={(v) => set({ width: v })} />
      <Num id="river-depth" label="Water depth above the bed" low="shallow" high="deep" unit="m" step={0.05} value={f.depth} limits={RIVER_LIMITS.depth} range={[0.05, 2]} onChange={(v) => set({ depth: v })} />
      <Num id="river-speed" label="Speed" low="slow" high="fast" unit="m/s" step={0.05} value={f.speed} limits={RIVER_LIMITS.speed} range={[0.05, 3]} onChange={(v) => set({ speed: v })} />
      <Num id="river-flow" label="Amount of water" low="little" high="a lot" unit="L/s" digits={0} step={5} value={f.flow ?? 90} limits={RIVER_LIMITS.flow} range={[5, 1000]} onChange={(v) => set({ flow: v })} />
      <details style={{ marginTop: 8 }} data-testid="river-look" open>
        <summary style={{ cursor: "pointer", color: C.dim }}>How it looks in AquaFlow Render</summary>
        <LookPreset id="river-look-preset" label="Kind of river" presets={RIVER_PRESETS} f={f} keys={RIVER_LOOK_KEYS} set={set} />
        {RIVER_LOOK_FIELDS.map((field) => <LookNum key={field[0]} field={field} f={f} set={set} />)}
      </details>
      <Choice label="Stone banks" value={f.banks ? "on" : "off"} options={[{ value: "off", label: "No (the model has them)" }, { value: "on", label: "Yes" }]} onChange={(v) => set({ banks: v === "on" })} />
      <div style={{ color: C.faint, marginTop: 3, lineHeight: 1.4 }}>With stone banks AquaFlow Render builds simple banks and a bed under the water. A river bed you imported has its own: stones in it stand out of the water where they are higher than the water level.</div>
      {held.length > 0 && (
        <div data-testid="river-held" style={{ ...hintBox, borderColor: C.warn, background: "rgba(255,138,122,0.07)" }}>
          Water does not run uphill: at {held.length === 1 ? "point" : "points"} {held.map((h) => h.index + 1).join(", ")} the bed is higher than the water before it, so the water there is held at the level before ({held.map((h) => `${h.level.toFixed(2)} m`).join(", ")}).
        </div>
      )}
      {offered.length > 0 && (
        <div data-testid="river-offer-steps" style={hintBox}>
          {offered.map((o) => (
            <div key={o.index} style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3 }}>
              <span style={{ marginRight: "auto" }}>From point {o.index + 1} to {o.index + 2} the water drops {o.drop.toFixed(2)} m.</span>
              <button data-testid={`river-step-${o.index + 1}`} style={btn()} onClick={() => tool.setRiverStep(f.id, o.index, true)}>Make it a fall</button>
            </div>
          ))}
          {offered.length > 1 && <div style={{ marginTop: 6 }}><button data-testid="river-steps-all" style={btn()} onClick={() => tool.setRiverSteps(f.id, offered.map((o) => o.index))}>Make all {offered.length} falls</button></div>}
          <div style={{ color: C.dim, marginTop: 4 }}>A drop of more than {STEP_MIN} m can be a step: the water falls over it across the river. Left as it is, the water runs down it as a rapid.</div>
        </div>
      )}
      {steps.length > 0 && (
        <div style={{ marginTop: 8 }}>
          {steps.map((s) => (
            <div key={s.i} style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3, color: C.dim }}>
              <span style={{ marginRight: "auto" }}>Fall of {s.drop.toFixed(2)} m after point {s.i + 1}</span>
              <button data-testid={`river-unstep-${s.i + 1}`} style={btn()} onClick={() => tool.setRiverStep(f.id, s.i, false)}>No fall here</button>
            </div>
          ))}
        </div>
      )}
      {steps.length > 0 && <FallLook f={f} set={set} title={`How its ${steps.length === 1 ? "fall looks" : `${steps.length} falls look`} in AquaFlow Render`} />}
      <RiverPoints tool={tool} f={f} />
      <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
        <button data-testid="river-delete" style={{ ...btn(false), color: C.warn, marginLeft: "auto" }} onClick={() => tool.remove(f.id)}>Delete</button>
      </div>
    </div>
  );
}

function NozzleSettings({ tool, n }) {
  const set = (patch) => tool.updateNozzle(n.id, patch);
  return (
    <div data-testid="nozzle-settings" style={card}>
      <Name value={n.name} onChange={(name) => set({ name })} />
      <KindSelect value={n.kind} onChange={(kind) => set({ kind })} />
      <Num id="nozzle-jet" label="Height of the jet" low="low" high="high" unit="m" value={n.jetHeightM} limits={NOZZLE_LIMITS.jetHeightM} range={[NOZZLE_LIMITS.jetHeightM[0], 12]} onChange={(v) => set({ jetHeightM: v })} />
      <Num id="nozzle-lean" label="Lean" low="straight up" high="level" unit="°" digits={0} step={1} value={n.aimDeg} limits={NOZZLE_LIMITS.aimDeg} onChange={(v) => set({ aimDeg: v })} />
      <Num id="nozzle-direction" label="Direction of the lean" low="−180°" high="180°" unit="°" digits={0} step={1} value={n.aimAzimuthDeg} limits={NOZZLE_LIMITS.aimAzimuthDeg} onChange={(v) => set({ aimAzimuthDeg: v })} />
      <Num id="nozzle-height" label="Height above the ground" unit="m" step={0.05} slider={false} value={n.height} limits={NOZZLE_LIMITS.height} onChange={(v) => set({ height: v })} />
      <div style={{ color: C.faint, marginTop: 6, lineHeight: 1.4 }}>
        {n.group ? <>In the group <strong style={{ color: C.text }}>{n.group}</strong>. To give it a pattern, choose that group in the Programmer.</> : "Not in a group."}
        {" "}The move tool of the view moves it like any other object.
      </div>
      <div style={{ display: "flex", marginTop: 8 }}>
        <button data-testid="nozzle-delete" style={{ ...btn(false), color: C.warn, marginLeft: "auto" }} onClick={() => tool.removeNozzle(n.id)}>Delete</button>
      </div>
    </div>
  );
}

function DrawingHint({ tool }) {
  const d = tool.drawing, n = d.points.length;
  const line = (first, second, more) => (n === 0 ? first : n === 1 ? second : more);
  const keys = "Enter finishes · Backspace takes back a point · Esc cancels · right-drag and Alt-drag still move the view";
  if (d.shape === "nozzle") {
    const z = tool.nozzle;
    return (
      <div data-testid="flow-drawing" style={hintBox}>
        <div><strong>Click the object wherever a nozzle should sit.</strong></div>
        <div style={{ color: C.dim }}>Each click puts one there, at that height. {tool.placed ? `${tool.placed} placed.` : ""}</div>
        <div data-testid="nozzle-place-settings">
          <KindSelect value={z.kind} onChange={(kind) => tool.setNozzle({ kind })} />
          <Num id="place-jet" label="Height of the jet" low="low" high="high" unit="m" value={z.jetHeightM} limits={NOZZLE_LIMITS.jetHeightM} range={[NOZZLE_LIMITS.jetHeightM[0], 12]} onChange={(v) => tool.setNozzle({ jetHeightM: v })} />
          <Choice label="It points" value={z.aim} options={[{ value: "up", label: "Straight up" }, { value: "out", label: "Out of the surface" }]} onChange={(aim) => tool.setNozzle({ aim })} />
          {z.aim === "out" && <Num id="place-lean" label="Lean at most" low="up" high="level" unit="°" digits={0} step={1} value={z.aimDeg} limits={NOZZLE_LIMITS.aimDeg} onChange={(v) => tool.setNozzle({ aimDeg: v })} />}
          <label style={{ marginTop: 8, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, color: C.dim }}>
            <span>Group (for patterns)</span>
            <input value={z.group} aria-label="Group" onChange={(e) => tool.setNozzle({ group: e.target.value })} style={{ ...field, width: 150 }} />
          </label>
        </div>
        <div style={{ marginTop: 8 }}><button data-testid="flow-finish" style={btn(true)} onClick={() => tool.cancel()}>✓ Done</button></div>
      </div>
    );
  }
  if (d.shape === "move") return (
    <div data-testid="flow-drawing" style={hintBox}>
      <div><strong>Click the river bed where point {d.index + 1} should be.</strong></div>
      <div style={{ color: C.dim }}>The water stands its depth above the bed there. Esc keeps the point where it is.</div>
      <div style={{ marginTop: 6 }}><button style={btn()} onClick={() => tool.cancel()}>Cancel</button></div>
    </div>
  );
  if (d.shape === "spread") return (
    <div data-testid="flow-drawing" style={hintBox}>
      <div><strong>Click the spot the water comes out of.</strong></div>
      <div style={{ color: C.dim }}>Esc cancels. The size can be changed afterwards.</div>
      <div style={{ marginTop: 6 }}><button style={btn()} onClick={() => tool.cancel()}>Cancel</button></div>
    </div>
  );
  if (d.shape === "spout") return (
    <div data-testid="flow-drawing" style={hintBox}>
      <div><strong>{n === 0 ? "Click where the water comes out (on the sculpture)." : "Now click where the water lands."}</strong></div>
      <div style={{ color: C.dim }}>Esc cancels. Width, amount and throw can be changed afterwards.</div>
      <div style={{ marginTop: 6 }}><button style={btn()} onClick={() => tool.cancel()}>Cancel</button></div>
    </div>
  );
  return (
    <div data-testid="flow-drawing" style={hintBox}>
      <div><strong>{d.shape === "fall"
        ? line("Click one end of the edge the water falls over.", "Now click along the edge.", "Keep clicking along the edge, or double-click its end.")
        : d.shape === "river"
          ? line("Click the river bed where the water comes from.", "Now click along the bed, down the river.", "Keep clicking along the bed, or double-click where the river ends.")
          : line("Click where the water starts.", "Now click along the way the water runs.", "Keep clicking, or double-click where it ends.")}</strong></div>
      {d.shape === "river" && <div style={{ color: C.dim }}>Click the bottom of the river (between the stones): the water stands {tool.riverSettings.depth.toFixed(2)} m above what you click, {tool.riverSettings.width.toFixed(1)} m wide. Depth, width and falls can be changed afterwards.</div>}
      {d.shape === "fall" && <div style={{ color: C.dim }}>The side it falls to and the height are read from the ground; both can be changed afterwards.</div>}
      <div style={{ color: C.dim }}>{keys}</div>
      <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
        <button data-testid="flow-finish" style={{ ...btn(tool.canFinish()), opacity: tool.canFinish() ? 1 : 0.45 }} disabled={!tool.canFinish()} onClick={() => tool.finish()}>✓ Finish ({n} points)</button>
        <button style={btn()} disabled={!n} onClick={() => tool.undoPoint()}>↶ Point</button>
        <button style={btn()} onClick={() => tool.cancel()}>Cancel</button>
      </div>
    </div>
  );
}

/**
 * @param tool    WaterFlowTool
 * @param flows   the project's flows (normalised), from the engineering store
 * @param falls   the project's waterfalls and spouts (normalised)
 * @param onClose close the panel
 */
export default function WaterFlowPanel({ tool, flows, falls = [], rivers = [], onClose }) {
  const [, setTick] = useState(0);
  useEffect(() => tool?.subscribe(() => setTick((n) => n + 1)), [tool]);
  // Nozzles are objects of the scene: moved, renamed or deleted there too.
  useEffect(() => tool?.editor?.subscribe?.(() => setTick((n) => n + 1)), [tool, tool?.editor]);
  if (!tool) return null;
  const drawing = tool.drawing, nozzles = tool.objectNozzles();
  const flow = flows.find((f) => f.id === tool.selectedId), fall = falls.find((f) => f.id === tool.selectedId), nozzle = nozzles.find((n) => n.id === tool.selectedId);
  const river = rivers.find((f) => f.id === tool.selectedId);
  const total = flows.length + falls.length + rivers.length + nozzles.length;
  const row = (id, icon, name, note) => (
    <button key={id} data-testid={`flow-row-${id}`} style={{ ...btn(id === tool.selectedId), textAlign: "left", display: "flex", justifyContent: "space-between", gap: 6 }}
      onClick={() => tool.select(id === tool.selectedId ? null : id)}>
      <span>{icon} {name || id}</span><span style={{ color: C.dim, whiteSpace: "nowrap" }}>{note}</span>
    </button>
  );

  return (
    <div style={box} data-testid="water-flow-panel">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
        <strong style={{ letterSpacing: ".06em" }}>WATER</strong>
        <button onClick={onClose} style={{ ...btn(), padding: "2px 6px" }} aria-label="Close">✕</button>
      </div>
      <div style={{ color: C.dim, marginBottom: 8, lineHeight: 1.4 }}>Choose what to add, then click in the 3D view: on a model, a rock, a sculpture, the paving or the ground.</div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
        <button data-testid="flow-add-stream" style={big(drawing?.shape === "path")} onClick={() => tool.start("path")}>
          <strong>＋ Stream</strong><br /><span style={{ color: C.dim }}>water running along a path</span>
        </button>
        <button data-testid="flow-add-spring" style={big(drawing?.shape === "spread")} onClick={() => tool.start("spread")}>
          <strong>＋ Spring</strong><br /><span style={{ color: C.dim }}>water spreading from one spot</span>
        </button>
        <button data-testid="flow-add-fall" style={big(drawing?.shape === "fall")} onClick={() => tool.start("fall")}>
          <strong>＋ Waterfall</strong><br /><span style={{ color: C.dim }}>water falling over an edge; steps make a cascade</span>
        </button>
        <button data-testid="flow-add-spout" style={big(drawing?.shape === "spout")} onClick={() => tool.start("spout")}>
          <strong>＋ Spout</strong><br /><span style={{ color: C.dim }}>water pouring out of a sculpture</span>
        </button>
        <button data-testid="flow-add-river" style={big(drawing?.shape === "river")} onClick={() => tool.start("river")}>
          <strong>＋ River</strong><br /><span style={{ color: C.dim }}>water over a river bed, around its stones; steps make falls</span>
        </button>
        <button data-testid="flow-add-nozzle" style={big(drawing?.shape === "nozzle")} onClick={() => tool.start("nozzle")}>
          <strong>＋ Nozzles on an object</strong><br /><span style={{ color: C.dim }}>jets on a sculpture, a rock or a wall, in a group you give a pattern</span>
        </button>
      </div>

      {drawing && <DrawingHint tool={tool} />}

      <div style={{ marginTop: 10, color: C.dim, letterSpacing: ".06em" }}>IN THIS PROJECT ({total})</div>
      {!total && !drawing && <div style={{ color: C.faint, marginTop: 4 }}>No water added yet.</div>}
      <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 5 }}>
        {flows.map((f) => row(f.id, f.shape === "spread" ? "◎" : "〰", f.name, f.shape === "spread" ? `${(f.radius * 2).toFixed(1)} m across` : `${f.width.toFixed(1)} m wide`))}
        {falls.map((f) => row(f.id, f.spout ? "⤵" : "▥", f.name, `${f.drop.toFixed(1)} m ${f.steps > 1 ? `in ${f.steps} steps` : "fall"}`))}
        {rivers.map((f) => row(f.id, "≋", f.name, `${riverWidth(f).toFixed(1)} m wide${f.path.some((p) => p.drop > 0) ? `, ${f.path.filter((p) => p.drop > 0).length} falls` : ""}`))}
        {nozzles.map((n) => row(n.id, "⇡", n.name, `${n.height.toFixed(1)} m up`))}
      </div>

      {flow && <FlowSettings tool={tool} f={flow} />}
      {fall && <FallSettings tool={tool} f={fall} />}
      {river && <RiverSettings tool={tool} f={river} />}
      {nozzle && <NozzleSettings tool={tool} n={nozzle} />}
      <div style={{ color: C.faint, marginTop: 10, lineHeight: 1.4 }}>Saved with the project. Shown here, in the Studio look and in AquaFlow Render.</div>
    </div>
  );
}

// Shared with the Light panel (LightPanel.jsx).
export { Num, Choice, Name };
