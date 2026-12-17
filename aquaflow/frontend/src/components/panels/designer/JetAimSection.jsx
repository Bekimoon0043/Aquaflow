// "Jet direction" of jumping jets: turn them, set where the water lands, or aim them into the pool.
// Used by the Site Design properties and by Edit in the 3D preview. Works on one or many jets.
import { useEffect, useState } from "react";
import { aimIntoPool, isJumpingJet, landsInPool, setJetThrow, throwOfJet, turn360, turnJet } from "../../../engineering/jetAim";

const C = { text: "#9fc3d4", bright: "#dff4ff", line: "#16415a", bg: "#06121c", ok: "#3ddc84", bad: "#ff7a6b" };
const button = { padding: "5px 4px", background: C.bg, color: "#7fd8ff", border: `1px solid ${C.line}`, borderRadius: 3, cursor: "pointer", fontSize: 10 };
const same = (list) => (list.every((v) => Math.abs(v - list[0]) < 0.06) ? list[0] : null);

/** A number box that keeps what is being typed and applies it on Enter or when the box is left. */
function Box({ label, value, step, min, max, unit, onCommit }) {
  const [draft, setDraft] = useState(null);
  useEffect(() => setDraft(null), [value]);
  const commit = () => {
    const v = parseFloat(draft);
    if (draft !== null && Number.isFinite(v)) onCommit(v);
    setDraft(null);
  };
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 6, color: C.text, fontSize: 10, marginBottom: 5 }}>
      <span style={{ flex: 1 }}>{label}</span>
      <input type="number" aria-label={label} step={step} min={min} max={max} placeholder="mixed"
        value={draft ?? (value === null ? "" : Math.round(value * 10) / 10)}
        onChange={(e) => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setDraft(null); }}
        style={{ width: 70, padding: "3px 5px", background: "#010409", color: C.bright, border: `1px solid ${C.line}`, borderRadius: 3, fontSize: 11 }} />
      <span style={{ width: 12 }}>{unit}</span>
    </label>
  );
}

/**
 * @param fixtures  selected fixtures (others than jumping jets are ignored)
 * @param pools     basins of the design (poolsOf)
 * @param onChange  (change: fixture => fixture, label) — apply to every selected jumping jet
 */
export default function JetAimSection({ fixtures = [], pools = [], onChange }) {
  const jets = fixtures.filter(isJumpingJet);
  if (!jets.length) return null;
  const turn = same(jets.map((f) => turn360(f.rotation))), reach = same(jets.map((f) => throwOfJet(f)));
  const outside = jets.filter((f) => landsInPool(f, pools) === false).length;
  const one = jets.length === 1;
  const turnBy = (deg) => onChange((f) => turnJet(f, (Number(f.rotation) || 0) + deg), "Turn jets");
  return (
    <div data-testid="jet-aim" style={{ margin: "8px 0", padding: 8, background: "#050d14", border: `1px solid ${C.line}`, borderRadius: 4 }}>
      <div style={{ color: "#00ffee", fontSize: 10, fontWeight: "bold", marginBottom: 6 }}>↷ Jet direction{one ? "" : ` (${jets.length} jets)`}</div>
      {pools.length > 0 && <button type="button" style={{ ...button, width: "100%", marginBottom: 6, color: C.ok }}
        title="Turn the jets away from the nearest wall into the water, and shorten the throw if it passes the far side"
        onClick={() => onChange((f) => aimIntoPool(f, pools), "Aim jets into the pool")}>Aim into the pool</button>}
      <Box label="Turn" value={turn} step={5} unit="°" onCommit={(v) => onChange((f) => turnJet(f, v), "Turn jets")} />
      <input type="range" aria-label="Turn the jet" min={0} max={360} step={1} value={turn ?? 0} style={{ width: "100%" }}
        onChange={(e) => { const v = Number(e.target.value); onChange((f) => turnJet(f, v), "Turn jets"); }} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4, margin: "4px 0 7px" }}>
        {[[-90, "−90°"], [-15, "−15°"], [15, "+15°"], [90, "+90°"]].map(([d, l]) => <button key={d} type="button" style={button} onClick={() => turnBy(d)}>{l}</button>)}
      </div>
      <Box label="Water lands after" value={reach} step={0.1} min={0.3} max={60} unit="m" onCommit={(v) => onChange((f) => setJetThrow(f, v), "Set jet throw")} />
      {pools.length > 0 && <div role="status" style={{ fontSize: 10, lineHeight: 1.4, color: outside ? C.bad : C.ok }}>
        {outside ? (one ? "The water lands outside the pool." : `${outside} of ${jets.length} jets land outside the pool.`) : (one ? "The water lands in the pool." : "All jets land in the pool.")}</div>}
    </div>
  );
}
