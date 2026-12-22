// "On: <model>" row of the Light and Screens panels: the site model a light or a screen sits on
// (it moves, turns, is deleted and is copied with that model), a button to take it off, and for a
// free one a button to put it on the model next to it. Logic: ../attachments.js.
import { useEffect, useState } from "react";

const C = { text: "#cfe0f0", dim: "#8ea4b8", faint: "#5f7488", warn: "#ff8a7a", ok: "#5be49b" };
const btn = { padding: "3px 8px", fontSize: 11, cursor: "pointer", borderRadius: 4, fontFamily: "inherit",
  background: "rgba(255,255,255,0.03)", color: C.text, border: "1px solid rgba(255,255,255,0.14)", whiteSpace: "nowrap" };

/**
 * @param tool   LightTool or ScreenTool: attachedTo(id) → { id, name } | null, detach(id), attachNearest(id) → { ok, name | error }
 * @param id     the light or the screen
 * @param testId prefix of the test ids ("light" or "screen")
 * @param what   "light" or "screen", for the wording
 */
export default function AttachRow({ tool, id, testId, what }) {
  const [msg, setMsg] = useState(null);
  useEffect(() => setMsg(null), [id]);
  if (typeof tool?.attachedTo !== "function") return null;
  const on = tool.attachedTo(id);
  return (
    <div style={{ marginTop: 8 }} data-testid={`${testId}-attach`}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        {on ? (
          <>
            <span style={{ color: C.dim, flex: "none" }}>On:</span>
            <span data-testid={`${testId}-attached-name`} title={on.name} style={{ color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginRight: "auto" }}>{on.name}</span>
            <button style={btn} data-testid={`${testId}-detach`} title={`The ${what} stays here and no longer moves with the model`}
              onClick={() => { tool.detach(id); setMsg({ ok: true, text: `Free now. The ${what} stays where it is.` }); }}>Detach</button>
          </>
        ) : (
          <>
            <span data-testid={`${testId}-free`} style={{ color: C.dim, marginRight: "auto" }}>Not on a model</span>
            <button style={btn} data-testid={`${testId}-attach-nearest`} title={`Put the ${what} on the model next to it, so it moves with that model`}
              onClick={() => { const r = tool.attachNearest(id); setMsg(r?.ok ? { ok: true, text: `Now on ${r.name}.` } : { ok: false, text: r?.error || "No model found." }); }}>Attach to nearest model</button>
          </>
        )}
      </div>
      {on && !msg && <div style={{ color: C.faint, marginTop: 3 }}>Moves, turns and is deleted with this model.</div>}
      {msg && <div style={{ marginTop: 3, color: msg.ok ? C.ok : C.warn }} data-testid={`${testId}-attach-msg`}>{msg.text}</div>}
    </div>
  );
}
