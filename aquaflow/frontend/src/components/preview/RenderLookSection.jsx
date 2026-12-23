// "Look for AquaFlow Render" (the 3D view's Render tab): the sky, the sun and the water of the pictures AquaFlow Render
// makes of this project. Saved with the project as render.renderStudio.look (only what is changed: a setting left at
// "As the project" is not written, so an old project renders as before). AquaFlow Render reads it over the look a
// design script wrote (render/src/project.js); its own sliders then fine-tune it.
import { RENDER_LOOK_FIELDS, SKY_DEFAULTS, renderLookValue, setRenderLook } from "../../engineering/waterLooks";

const C = { dim: "#71869a", faint: "#556677", value: "#58c7ff", text: "#cde" };
const sel = { width: "100%", fontSize: 10, padding: "3px 4px", background: "#0b1220", color: "#cde", border: "1px solid #24405e", borderRadius: 4 };
const small = { fontSize: 9, padding: "0 5px", background: "transparent", color: "#9fb3c4", border: "1px solid #24405e", borderRadius: 3, cursor: "pointer" };

const shown = (key, v) => (v === null || v === undefined ? "" : key === "sunEl" || key === "sunAz" ? `${Math.round(v)}°` : `${Math.round(v * 100)} %`);

/**
 * @param renderStudio  the project's render.renderStudio ({ look })
 * @param onChange      (renderStudio) => void: the new block (undefined when nothing is set any more)
 */
export default function RenderLookSection({ renderStudio, onChange }) {
  const look = renderStudio?.look || {};
  const set = (key, value) => {
    const next = setRenderLook(look, key, value), rest = { ...(renderStudio || {}) };
    if (Object.keys(next).length) rest.look = next; else delete rest.look;
    onChange(Object.keys(rest).length ? rest : undefined);
  };
  const day = !!SKY_DEFAULTS[look.sky];
  return (
    <div data-testid="render-look">
      <div style={{ color: C.faint, fontSize: 9, lineHeight: 1.4, marginBottom: 6 }}>
        How AquaFlow Render draws this project. Left at the default, a setting is not saved and Render uses its own.
      </div>
      {RENDER_LOOK_FIELDS.map(([key, label, hint, kind, range, step, , dayOnly]) => {
        if (dayOnly && !day) return null;
        const value = renderLookValue(look, key), saved = look[key] !== undefined;
        if (kind === "select") return (
          <label key={key} title={hint} style={{ display: "block", marginBottom: 6 }}>
            <span style={{ display: "block", color: C.dim, fontSize: 9, marginBottom: 2 }}>{label}</span>
            <select aria-label={label} value={value} onChange={(e) => set(key, e.target.value)} style={sel}>
              <option value="">As the project (default)</option>
              {range.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <span style={{ display: "block", color: C.faint, fontSize: 8, marginTop: 1 }}>{hint}</span>
          </label>
        );
        return (
          <label key={key} title={hint} style={{ display: "block", marginBottom: 6 }} data-testid={`render-look-${key}`}>
            <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", color: C.dim, fontSize: 9 }}>
              <span>{label}</span>
              <span style={{ display: "flex", gap: 4, alignItems: "center" }}>
                <span style={{ color: saved ? C.value : C.faint }}>{shown(key, value)}{saved ? "" : " (default)"}</span>
                {saved && <button type="button" style={small} aria-label={`${label}: back to the default`} title="Back to the default (not saved)" onClick={(e) => { e.preventDefault(); set(key, null); }}>↺</button>}
              </span>
            </span>
            <input type="range" aria-label={label} min={range[0]} max={range[1]} step={step} value={value ?? range[0]}
              onChange={(e) => set(key, Number(e.target.value))} style={{ width: "100%", accentColor: "#21b6d7" }} />
            <span style={{ display: "block", color: C.faint, fontSize: 8 }}>{hint}</span>
          </label>
        );
      })}
    </div>
  );
}
