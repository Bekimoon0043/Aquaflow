// "Light" panel of the 3D view: lighting design in real units. Put lights anywhere by clicking
// the scene and aim them by clicking what they light; every number (lumens, beam, colour,
// dimmer, aim, height) can be typed or slid; read lux with the meter; see lux in false colour.
// Logic: ../lightTool.js; photometry: engineering/lightDesign.js; drawing: surfaceLighting.js.
import { useEffect, useState } from "react";
import { Num, Choice, Name } from "./WaterFlowPanel";
import AttachRow from "./AttachRow";
import { aimModeFor } from "../lightTool";
import { LIGHT_KINDS, LIGHT_LIMITS, LUX_TARGETS, lightKind, peakCandela, luxLegend, emittersOf, beamFactor, rectSolidAngle } from "../../../../engineering/lightDesign";

const C = { line: "rgba(255,196,92,0.32)", text: "#cfe0f0", dim: "#8ea4b8", faint: "#5f7488", light: "#ffc45c", warn: "#ff8a7a", ok: "#5be49b" };
const box = { position: "absolute", top: 54, left: 12, zIndex: 30, width: 348, maxWidth: "calc(100% - 24px)", maxHeight: "min(720px, calc(100% - 76px))",
  overflowY: "auto", padding: 10, borderRadius: 7, background: "rgba(3,8,18,0.96)", border: `1px solid ${C.line}`,
  boxShadow: "0 18px 50px rgba(0,0,0,0.55)", backdropFilter: "blur(10px)", fontFamily: "var(--font-mono), monospace", color: C.text, fontSize: 11 };
const btn = (on = false, color = C.light) => ({ padding: "5px 9px", fontSize: 11, cursor: "pointer", borderRadius: 4, fontFamily: "inherit",
  background: on ? `${color}26` : "rgba(255,255,255,0.03)", color: on ? color : C.text, border: `1px solid ${on ? color : "rgba(255,255,255,0.14)"}` });
const field = { boxSizing: "border-box", padding: "3px 5px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 4,
  color: C.text, fontFamily: "inherit", fontSize: 11 };
const card = { marginTop: 8, padding: 8, borderRadius: 5, border: "1px solid rgba(255,255,255,0.12)" };
const hintBox = { marginTop: 8, padding: 8, borderRadius: 5, border: `1px dashed ${C.light}`, background: "rgba(255,196,92,0.07)", lineHeight: 1.5 };
const head = { color: C.dim, marginTop: 12, letterSpacing: ".05em", fontSize: 10 };
const WHITES = [2700, 3000, 4000, 5000, 6500];
const fmt = (v) => (v >= 1000 ? `${Math.round(v).toLocaleString("en")}` : v >= 10 ? String(Math.round(v)) : String(Math.round(v * 10) / 10));

function ColorRow({ color, colorTempK, onColor, onTemp }) {
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, color: C.dim }}>
        <span style={{ marginRight: "auto" }}>Colour</span>
        <input type="color" value={color} aria-label="Colour" data-testid="light-color" onChange={(e) => onColor(e.target.value)}
          style={{ width: 36, height: 22, padding: 0, border: "1px solid rgba(255,255,255,0.2)", background: "none" }} />
        <span style={{ color: C.text }}>{colorTempK ? `${colorTempK} K` : color}</span>
      </div>
      <div style={{ display: "flex", gap: 4, marginTop: 5, flexWrap: "wrap" }}>
        {WHITES.map((k) => <button key={k} style={btn(colorTempK === k)} data-testid={`light-white-${k}`} onClick={() => onTemp(k)}>{k} K</button>)}
      </div>
    </div>
  );
}

/** Relative intensity (0..1) in the plane across the fixture (C 0–180) and along it (C 90–270): [[angleDeg, r]]. */
export function polarOf(l) {
  const [e] = emittersOf({ id: "polar", x: 0, y: 0, z: 0, aimDeg: 180, aimAzimuthDeg: 0, lumens: 1000, color: "#ffffff",
    beamDeg: l.beamDeg, beam2Deg: l.beam2Deg, softness: l.softness, photometry: l.photometry || undefined,
    projector: l.projector, throwRatio: l.throwRatio, aspect: l.aspect });
  if (!e) return { c0: [], c90: [] };
  const up = [e.right[1] * e.dir[2] - e.right[2] * e.dir[1], e.right[2] * e.dir[0] - e.right[0] * e.dir[2], e.right[0] * e.dir[1] - e.right[1] * e.dir[0]];
  const plane = (ax) => {
    const pts = [];
    for (let s = -180; s <= 180; s += 2) {
      const g = s * Math.PI / 180, c = Math.cos(g), k = Math.sin(g);
      pts.push([s, beamFactor(e, [e.dir[0] * c + ax[0] * k, e.dir[1] * c + ax[1] * k, e.dir[2] * c + ax[2] * k])]);
    }
    const m = Math.max(1e-9, ...pts.map((p) => p[1]));
    return pts.map(([a, r]) => [a, r / m]);
  };
  return { c0: plane(e.right), c90: plane(up) };
}

/** Polar intensity diagram as photometric reports draw it: the beam's axis points down. */
function Polar({ l }) {
  const { c0, c90 } = polarOf(l), R = 58, cx = 70, cy = 70;
  const path = (pts) => pts.map(([a, r], i) => `${i ? "L" : "M"}${(cx + R * r * Math.sin(a * Math.PI / 180)).toFixed(1)},${(cy + R * r * Math.cos(a * Math.PI / 180)).toFixed(1)}`).join(" ");
  return (
    <svg width="140" height="140" viewBox="0 0 140 140" data-testid="light-polar" style={{ display: "block", margin: "6px auto 0" }} aria-label="Polar intensity diagram">
      {[0.25, 0.5, 0.75, 1].map((k) => <circle key={k} cx={cx} cy={cy} r={R * k} fill="none" stroke="rgba(255,255,255,0.12)" />)}
      {[0, 30, 60, 90, 120, 150].map((a) => { const t = a * Math.PI / 180; return <line key={a} x1={cx - R * Math.sin(t)} y1={cy - R * Math.cos(t)} x2={cx + R * Math.sin(t)} y2={cy + R * Math.cos(t)} stroke="rgba(255,255,255,0.08)" />; })}
      <path d={path(c0)} fill="rgba(255,196,92,0.12)" stroke={C.light} strokeWidth="1.5" />
      <path d={path(c90)} fill="none" stroke="#7cc8ff" strokeWidth="1.2" strokeDasharray="3 2" />
      <text x="4" y="12" fill={C.light} fontSize="9">across (C0–180)</text>
      <text x="4" y="134" fill="#7cc8ff" fontSize="9">along (C90–270)</text>
    </svg>
  );
}

/** Measured light: load an IES / LDT file for this light, or go back to the beam numbers. */
function Photometry({ tool, l }) {
  const [msg, setMsg] = useState(null);
  const read = async (file) => {
    if (!file) return;
    const text = await file.text();
    const r = tool.loadPhotometry(l.id, text, file.name);
    setMsg(r.ok ? { ok: true, text: `Loaded: ${r.name}` } : { ok: false, text: r.error });
  };
  const p = l.profile;
  return (
    <div style={{ marginTop: 8 }} data-testid="light-photometry">
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ color: C.dim, marginRight: "auto" }}>Light distribution</span>
        <label style={{ ...btn(!!p), display: "inline-block" }}>
          {p ? "Other file…" : "Load IES / LDT…"}
          <input type="file" accept=".ies,.IES,.ldt,.LDT" data-testid="light-ies-file" style={{ display: "none" }} onChange={(e) => { read(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {p && <button style={btn(false, C.warn)} data-testid="light-ies-remove" onClick={() => { tool.update(l.id, { photometry: null }); setMsg(null); }}>Remove</button>}
      </div>
      {p ? (
        <div style={{ color: C.dim, marginTop: 5, lineHeight: 1.5 }} data-testid="light-ies-info">
          <div style={{ color: C.text }}>{l.photometry.name || l.photometry.file}</div>
          {l.photometry.format} file · {fmt(p.lumens)} lm in the file · peak {fmt(p.peakCd)} cd
          {p.symmetric ? ` · beam ${p.beamC0}° × ${p.beamC90}° (50 %) · field ${p.fieldC0}° × ${p.fieldC90}° (10 %).`
            : ` toward ${p.peakGammaDeg}° from the axis, C ${p.peakCDeg}° (asymmetric, e.g. a street light) · spread to 10 %: ${p.fieldC0}° × ${p.fieldC90}°.`}
          The light output below scales the file; turn the file with Roll if its C 0° runs the other way.
        </div>
      ) : <div style={{ color: C.faint, marginTop: 4 }}>Beam from the numbers below; load the maker's photometric file for the real light.</div>}
      {msg && <div style={{ marginTop: 4, color: msg.ok ? C.ok : C.warn }} data-testid="light-ies-msg">{msg.text}</div>}
      <Polar l={l} />
    </div>
  );
}

const ASPECTS = [{ value: 16 / 9, label: "16:9" }, { value: 16 / 10, label: "16:10" }, { value: 4 / 3, label: "4:3" }, { value: 2.39, label: "2.39:1" }, { value: 1, label: "1:1" }];

/** Projector lens and picture: throw ratio, aspect, the picture's size and brightness at a distance. */
function ProjectorSettings({ tool, l }) {
  const set = (patch) => tool.update(l.id, patch);
  const tanA = 1 / (2 * l.throwRatio), tanB = tanA / l.aspect, cd = (l.lumens * l.dimmer) / rectSolidAngle(tanA, tanB);
  const media = typeof tool.mediaList === "function" ? tool.mediaList() : [];
  const at = (d) => `${fmt(2 * d * tanA)} × ${fmt(2 * d * tanB)} m, ${fmt(cd / (d * d))} lx`;
  return (
    <div style={{ marginTop: 8 }} data-testid="light-projector">
      <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, color: C.dim }}>
        <span>Picture</span>
        <select value={l.mediaId || ""} onChange={(e) => set({ mediaId: e.target.value || null })} aria-label="Picture" data-testid="light-media" style={{ ...field, background: "#0a1626", maxWidth: 190 }}>
          <option value="">Test grid (alignment chart)</option>
          {media.map((m) => <option key={m.id} value={m.id}>{m.kind === "video" ? "▶ " : ""}{m.name}</option>)}
        </select>
      </label>
      {!media.length && <div style={{ color: C.faint, marginTop: 3 }}>Photos and videos imported in the Screens panel appear here.</div>}
      {typeof tool.importMedia === "function" && (
        // A photo or video for this projector: into the project's media library (mediaLibrary.js), then picked.
        <label style={{ display: "inline-block", marginTop: 4, color: "#ffc45c", cursor: "pointer" }} data-testid="light-media-import">
          ＋ Import photo / video
          <input type="file" accept="image/*,video/*" style={{ display: "none" }} data-testid="light-media-import-file"
            onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const info = await tool.importMedia(f); if (info?.id) set({ mediaId: info.id }); }} />
        </label>
      )}
      <Num id="light-throw" label="Throw ratio (distance ÷ picture width)" value={l.throwRatio} limits={LIGHT_LIMITS.throwRatio} range={[0.3, 4]} step={0.05} digits={2} low="wide lens" high="long lens" onChange={(v) => set({ throwRatio: v })} />
      <Choice label="Picture shape" value={ASPECTS.find((a) => Math.abs(a.value - l.aspect) < 0.01)?.value ?? l.aspect}
        options={ASPECTS} onChange={(v) => set({ aspect: Number(v) })} />
      <div style={{ marginTop: 6, color: C.dim, lineHeight: 1.5 }} data-testid="light-projector-readout">
        Picture at 10 m: {at(10)} (white). At 25 m: {at(25)}. At 50 m: {at(50)}.
      </div>
    </div>
  );
}

function LightSettings({ tool, l }) {
  const set = (patch) => tool.update(l.id, patch);
  const kind = lightKind(l.kind);
  const cd = l.profile ? l.profile.peakCd * (l.lumens * l.dimmer) / Math.max(1, l.profile.lumens)
    : l.projector ? (l.lumens * l.dimmer) / rectSolidAngle(1 / (2 * l.throwRatio), 1 / (2 * l.throwRatio * l.aspect))
      : peakCandela(l.lumens * l.dimmer, l.beamDeg, l.beam2Deg);
  const shaped = !l.profile && !l.projector;
  return (
    <div style={card} data-testid="light-settings">
      <Name value={l.name} onChange={(v) => set({ name: v })} />
      {l.designed && <AttachRow tool={tool} id={l.id} testId="light" what="light" />}
      <label style={{ marginTop: 8, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, color: C.dim }}>
        <span>Kind of light</span>
        <select value={l.kind} onChange={(e) => set({ kind: e.target.value })} aria-label="Kind of light" data-testid="light-kind" style={{ ...field, background: "#0a1626" }}>
          {LIGHT_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
        </select>
      </label>
      <ColorRow color={l.color} colorTempK={l.colorTempK} onColor={(c) => set({ color: c })} onTemp={(k) => set({ colorTempK: k })} />
      <Num id="light-lumens" label="Light output" value={l.lumens} limits={LIGHT_LIMITS.lumens} range={[100, 40000]} step={50} digits={0} unit="lm" onChange={(v) => set({ lumens: v })} />
      <Num id="light-watts" label="Power" value={l.watts} limits={LIGHT_LIMITS.watts} range={[1, 1000]} step={1} digits={0} unit="W" onChange={(v) => set({ watts: v })} />
      <Num id="light-dimmer" label="Dimmer" value={l.dimmer} limits={LIGHT_LIMITS.dimmer} step={0.01} scale={100} digits={0} unit="%" onChange={(v) => set({ dimmer: v })} />
      {l.projector ? <ProjectorSettings tool={tool} l={l} /> : <Photometry tool={tool} l={l} />}
      {shaped && <>
      <Num id="light-beam" label={l.beam2Deg ? "Beam, across" : "Beam angle"} value={l.beamDeg} limits={LIGHT_LIMITS.beamDeg} range={[2, 120]} step={1} digits={1} unit="°"
        low="narrow spot" high="wide flood" onChange={(v) => set({ beamDeg: v })} />
      <Choice label="Beam shape" value={l.beam2Deg ? "oval" : "round"}
        options={[{ value: "round", label: "Round" }, { value: "oval", label: "Oval" }]}
        onChange={(v) => set({ beam2Deg: v === "oval" ? Math.max(2, Math.round(l.beamDeg / 3)) : null })} />
      {l.beam2Deg ? <Num id="light-beam2" label="Beam, up and down" value={l.beam2Deg} limits={LIGHT_LIMITS.beam2Deg} range={[2, 120]} step={1} digits={1} unit="°" onChange={(v) => set({ beam2Deg: v })} /> : null}
      <Num id="light-soft" label="Edge of the beam" value={l.softness} limits={LIGHT_LIMITS.softness} step={0.01} digits={2} low="sharp" high="soft" onChange={(v) => set({ softness: v })} />
      </>}
      <Num id="light-tilt" label="Tilt (0 up, 90 level, 180 down)" value={l.aimDeg} limits={LIGHT_LIMITS.aimDeg} step={1} digits={1} unit="°" onChange={(v) => set({ aimDeg: v })} />
      <Num id="light-pan" label="Direction" value={l.aimAzimuthDeg} limits={LIGHT_LIMITS.aimAzimuthDeg} step={1} digits={1} unit="°" onChange={(v) => set({ aimAzimuthDeg: v })} />
      <Num id="light-height" label="Height above the ground" value={l.height} limits={LIGHT_LIMITS.height} range={[0, 30]} step={0.05} unit="m" onChange={(v) => set({ height: v })} />
      {(l.kind === "linear" || l.lengthM > 0) && <Num id="light-length" label="Length of the bar" value={l.lengthM || 1} limits={LIGHT_LIMITS.lengthM} range={[0.1, 6]} step={0.1} unit="m" onChange={(v) => set({ lengthM: v })} />}
      <div style={{ marginTop: 8, color: C.dim, lineHeight: 1.5 }} data-testid="light-readout">
        Peak {fmt(cd)} cd · on the beam's axis {fmt(cd / 25)} lx at 5 m, {fmt(cd / 100)} lx at 10 m, {fmt(cd / 400)} lx at 20 m.
        {kind?.zoom && <span> Zoom range {kind.zoom[0]}–{kind.zoom[1]}°.</span>}
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 9 }}>
        <button style={btn(tool.aimOnly === l.id)} data-testid="light-aim" onClick={() => tool.aim(l.id)}>◎ Aim: click what it lights</button>
        <button style={{ ...btn(false, C.warn), color: C.warn, marginLeft: "auto" }} data-testid="light-delete" onClick={() => tool.remove(l.id)}>Delete</button>
      </div>
    </div>
  );
}

function PlacingHint({ tool }) {
  const s = tool.settings, kind = lightKind(s.kind), aimMode = aimModeFor(s, s.kind);
  return (
    <div style={hintBox} data-testid="light-placing">
      <strong style={{ color: C.light }}>{kind?.label}</strong>
      <div style={{ marginTop: 4 }}>
        {tool.pending ? "Now click what this light should light (a wall, a tree, the water). Esc stops."
          : tool.mode === "aim" ? "Click what this light should light."
            : `Click where a light goes: the ground, a wall, a roof, a sculpture. ${aimMode === "target" ? "Then click what it lights." : "It is aimed as its kind: up, down or out of the surface (change it after)."}`}
      </div>
      {tool.mode === "place" && <>
        <ColorRow color={s.color} colorTempK={s.colorTempK} onColor={(c) => tool.setPlacing({ color: c, colorTempK: null })} onTemp={(k) => tool.setPlacing({ colorTempK: k })} />
        <Choice label="Aim" value={aimMode} options={[{ value: "target", label: "Click the target" },
          { value: "kind", label: kind?.aim === "up" ? "Straight up" : kind?.aim === "down" ? "Straight down" : "Out of the surface" }]}
          onChange={(v) => tool.setPlacing({ aimMode: v })} />
        <label style={{ marginTop: 8, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, color: C.dim }}>
          <span>Group (for the show)</span>
          <input value={s.group} aria-label="Group" data-testid="light-group" onChange={(e) => tool.setPlacing({ group: e.target.value })} style={{ ...field, width: 150 }} />
        </label>
      </>}
      <div style={{ display: "flex", alignItems: "center", marginTop: 8 }}>
        <span style={{ color: C.dim }}>{tool.placed ? `${tool.placed} placed` : ""}</span>
        <button style={{ ...btn(true), marginLeft: "auto" }} data-testid="light-done" onClick={() => tool.cancel()}>✓ Done</button>
      </div>
    </div>
  );
}

function LuxTools({ tool }) {
  const lv = tool.luxView, band = tool.targetBand();
  const legend = luxLegend(lv.maxLux, lv.minLux);
  return (
    <div style={card}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <button style={btn(lv.on)} data-testid="lux-view" aria-pressed={lv.on} onClick={() => tool.setLuxView({ on: !lv.on })}>▦ Lux view</button>
        <button style={btn(tool.mode === "meter")} data-testid="lux-meter" aria-pressed={tool.mode === "meter"} onClick={() => (tool.mode === "meter" ? tool.cancel() : tool.meter())}>⌖ Lux meter</button>
        <button style={btn(tool.shadows !== false)} data-testid="light-shadows" aria-pressed={tool.shadows !== false} title="Walls, models and trees block light (the 64 brightest lights)"
          onClick={() => tool.setShadows(tool.shadows === false)}>◐ Shadows {tool.shadows === false ? "off" : "on"}</button>
      </div>
      {lv.on && <>
        <Num id="lux-max" label="Top of the scale" value={lv.maxLux} limits={LIGHT_LIMITS.luxMax} range={[10, 3000]} step={10} digits={0} unit="lx" onChange={(v) => tool.setLuxView({ maxLux: v })} />
        <div style={{ display: "flex", marginTop: 6, borderRadius: 3, overflow: "hidden" }} data-testid="lux-legend">
          {legend.map((s) => <span key={s.lux} title={`${s.lux} lx`} style={{ flex: 1, background: s.hex, color: "#000", fontSize: 9, textAlign: "center", padding: "2px 0" }}>{fmt(s.lux)}</span>)}
        </div>
        <div style={{ color: C.faint, marginTop: 3 }}>Lux on every surface (log scale); thin lines at 1-2-5 steps.</div>
      </>}
      <label style={{ marginTop: 8, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, color: C.dim }}>
        <span>Target</span>
        <select value={tool.target || ""} onChange={(e) => tool.setTarget(e.target.value || null)} aria-label="Target" data-testid="lux-target" style={{ ...field, background: "#0a1626", maxWidth: 210 }}>
          <option value="">none</option>
          {LUX_TARGETS.map((t) => <option key={t.key} value={t.key}>{t.label} ({t.min}–{t.max} lx)</option>)}
        </select>
      </label>
      {tool.mode === "meter" && <div style={{ ...hintBox, marginTop: 6 }}>Click any surface to read its lux. Backspace removes the last reading, Esc stops.</div>}
      {tool.readings.length > 0 && <div style={{ marginTop: 6 }} data-testid="lux-readings">
        {tool.readings.map((r) => {
          const j = tool.judge(r.lux);
          return (
            <div key={r.n} style={{ display: "flex", justifyContent: "space-between", padding: "2px 0", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
              <span style={{ color: C.dim }}>#{r.n} at {r.x}, {r.z} ({r.y} m up)</span>
              <span style={{ color: j === "low" ? C.warn : j === "ok" ? C.ok : j === "high" ? C.light : C.text }}>
                {fmt(r.lux)} lx{j === "low" ? " · too dark" : j === "high" ? " · very bright" : j === "ok" ? " · ok" : ""}
              </span>
            </div>
          );
        })}
        <div style={{ display: "flex", marginTop: 4, color: C.dim }}>
          <span>{band ? `Target ${band.label}: ${band.min}–${band.max} lx` : ""}</span>
          <button style={{ ...btn(false), marginLeft: "auto", padding: "2px 7px" }} onClick={() => tool.clearReadings()}>Clear</button>
        </div>
      </div>}
    </div>
  );
}

export default function LightPanel({ tool, onClose }) {
  const [, setTick] = useState(0);
  useEffect(() => tool?.subscribe(() => setTick((n) => n + 1)), [tool]);
  // The view shows the lights as the panel says ("As designed" when it opens); back to the show on close.
  useEffect(() => { tool?.setPreview(tool.preview); return () => tool?.scene?.setLightPreview?.("show"); }, [tool]);
  // Lights are objects of the scene: moved, renamed or deleted there too.
  useEffect(() => tool?.editor?.subscribe?.(() => setTick((n) => n + 1)), [tool, tool?.editor]);
  if (!tool) return null;
  const lights = tool.lights(), totals = tool.totals();
  const cur = tool.currentId(), sel = lights.find((l) => l.id === cur);
  const placing = tool.mode === "place" || tool.mode === "aim";
  return (
    <div style={box} data-testid="light-panel" onKeyDown={(e) => e.stopPropagation()}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <strong style={{ color: C.text, letterSpacing: ".06em" }}>LIGHT</strong>
        <button style={{ ...btn(false), padding: "2px 6px" }} onClick={() => { tool.cancel(); onClose?.(); }} aria-label="Close">✕</button>
      </div>
      <div style={{ color: C.dim, marginTop: 6, lineHeight: 1.5 }}>Choose a light, click where it goes, then click what it lights. Numbers are real: lumens, degrees, lux.</div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5, marginTop: 8 }}>
        {LIGHT_KINDS.map((k) => (
          <button key={k.key} data-testid={`light-add-${k.key}`} title={k.hint}
            style={{ ...btn(placing && tool.settings.kind === k.key), padding: "7px 8px", textAlign: "left", lineHeight: 1.3 }}
            onClick={() => tool.start(k.key)}>
            <strong>+ {k.label}</strong><br /><span style={{ color: C.dim, fontSize: 10 }}>{fmt(k.lumens)} lm · {k.beam2Deg ? `${k.beamDeg}×${k.beam2Deg}` : k.beamDeg}°</span>
          </button>
        ))}
      </div>
      {placing && <PlacingHint tool={tool} />}

      <Choice label="Lights in the view" value={tool.preview}
        options={[{ value: "design", label: "As designed" }, { value: "show", label: "Follow the show" }]}
        onChange={(v) => tool.setPreview(v)} />

      <div style={head}>LUX</div>
      <LuxTools tool={tool} />

      <div style={head} data-testid="light-totals">IN THIS PROJECT: {totals.count} LIGHTS · {fmt(totals.watts)} W · {fmt(totals.lumens)} lm{totals.lmPerW ? ` · ${totals.lmPerW} lm/W` : ""}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 5, maxHeight: 190, overflowY: "auto" }}>
        {lights.slice(0, 200).map((l) => (
          <button key={l.id} data-testid={`light-row-${l.id}`} onClick={() => tool.select(l.id === cur ? null : l.id)}
            style={{ ...btn(l.id === cur), textAlign: "left", display: "flex", justifyContent: "space-between", gap: 6 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 6, overflow: "hidden" }}>
              <span style={{ width: 9, height: 9, borderRadius: "50%", background: l.color, flex: "none" }} />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.name}</span>
            </span>
            <span style={{ color: C.dim, whiteSpace: "nowrap" }}>{fmt(l.lumens * l.dimmer)} lm</span>
          </button>
        ))}
        {lights.length > 200 && <span style={{ color: C.faint }}>… and {lights.length - 200} more (select them in the view)</span>}
      </div>
      {sel && <LightSettings tool={tool} l={sel} />}
      <div style={{ color: C.faint, marginTop: 10, lineHeight: 1.5 }}>Saved with the project. Lights sit in a group the Programmer can give a pattern. Shown here, in the Studio look and in AquaFlow Render.</div>
    </div>
  );
}
