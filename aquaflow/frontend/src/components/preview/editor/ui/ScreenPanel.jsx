// "Screens" panel of the 3D view: LED screens on buildings. Choose a shape, click the facade, then change
// every number: size, curve, folds, pixel pitch, brightness in nits, white point, content, playback, cues.
// Logic: ../screenTool.js; data model: engineering/mediaSurfaces.js; drawing: ../../screenLayer.js;
// photos and videos: ../../mediaLibrary.js.
import { useEffect, useRef, useState } from "react";
import { Num, Choice, Name } from "./WaterFlowPanel";
import AttachRow from "./AttachRow";
import { SCREEN_SHAPES, SCREEN_KINDS, LED_TYPES, PATTERNS, SCREEN_LIMITS as L, screensOf } from "../../../../engineering/mediaSurfaces";
import { MEDIA_ACCEPT } from "../../mediaLibrary";

const C = { line: "rgba(180,140,255,0.34)", text: "#cfe0f0", dim: "#8ea4b8", faint: "#5f7488", acc: "#b48cff", warn: "#ff8a7a", ok: "#5be49b" };
const box = { position: "absolute", top: 54, left: 12, zIndex: 30, width: 360, maxWidth: "calc(100% - 24px)", maxHeight: "min(760px, calc(100% - 76px))",
  overflowY: "auto", padding: 10, borderRadius: 7, background: "rgba(3,8,18,0.96)", border: `1px solid ${C.line}`,
  boxShadow: "0 18px 50px rgba(0,0,0,0.55)", backdropFilter: "blur(10px)", fontFamily: "var(--font-mono), monospace", color: C.text, fontSize: 11 };
const btn = (on = false, color = C.acc) => ({ padding: "5px 9px", fontSize: 11, cursor: "pointer", borderRadius: 4, fontFamily: "inherit",
  background: on ? `${color}26` : "rgba(255,255,255,0.03)", color: on ? color : C.text, border: `1px solid ${on ? color : "rgba(255,255,255,0.14)"}` });
const field = { boxSizing: "border-box", padding: "3px 5px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 4,
  color: C.text, fontFamily: "inherit", fontSize: 11 };
const card = { marginTop: 8, padding: 8, borderRadius: 5, border: "1px solid rgba(255,255,255,0.12)" };
const hintBox = { marginTop: 8, padding: 8, borderRadius: 5, border: `1px dashed ${C.acc}`, background: "rgba(180,140,255,0.07)", lineHeight: 1.5 };
const head = { color: C.dim, marginTop: 12, letterSpacing: ".05em", fontSize: 10 };
const sum = { cursor: "pointer", color: C.acc, marginTop: 8, letterSpacing: ".04em" };
const fmt = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)} M` : v >= 1000 ? Math.round(v).toLocaleString("en") : String(Math.round(v * 10) / 10));
const time = (s) => (s === null || s === undefined ? "—" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`);

function Select({ label, value, options, onChange, id }) {
  return (
    <label style={{ marginTop: 8, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, color: C.dim }}>
      <span>{label}</span>
      <select value={value ?? ""} onChange={(e) => onChange(e.target.value)} aria-label={label} data-testid={id} style={{ ...field, background: "#0a1626", maxWidth: 210 }}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

function ImportButton({ tool, screenId = null, label = "＋ Import photo or video", id = "screen-import" }) {
  const ref = useRef(null);
  return (
    <>
      <button style={btn()} data-testid={id} onClick={() => ref.current?.click()}>{label}</button>
      <input ref={ref} type="file" accept={MEDIA_ACCEPT} style={{ display: "none" }} data-testid={`${id}-file`}
        onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) await tool.importMedia(f, screenId); }} />
    </>
  );
}

/** Where the picture comes from: a test pattern, a colour, or a photo / video of the project. */
function ContentSource({ tool, value, media, onChange, screenId, idPrefix = "content" }) {
  return (
    <>
      <Choice label="Shows" value={value.source} options={[{ value: "pattern", label: "Test pattern" }, { value: "color", label: "Colour" }, { value: "media", label: "Photo / video" }]}
        onChange={(source) => onChange(source === "media" ? { source, mediaId: value.mediaId || media[0]?.id || null } : { source })} />
      {value.source === "pattern" && <Select id={`${idPrefix}-pattern`} label="Pattern" value={value.pattern} options={PATTERNS.map((p) => ({ value: p.key, label: p.label }))} onChange={(pattern) => onChange({ pattern })} />}
      {value.source === "color" && (
        <label style={{ marginTop: 8, display: "flex", alignItems: "center", justifyContent: "space-between", color: C.dim }}>
          <span>Colour</span>
          <input type="color" value={value.color || "#ffffff"} aria-label="Screen colour" data-testid={`${idPrefix}-color`} onChange={(e) => onChange({ color: e.target.value })}
            style={{ width: 40, height: 22, padding: 0, border: "1px solid rgba(255,255,255,0.2)", background: "none" }} />
        </label>
      )}
      {value.source === "media" && (
        <>
          <Select id={`${idPrefix}-media`} label="Photo or video" value={value.mediaId || ""} onChange={(mediaId) => onChange({ mediaId: mediaId || null })}
            options={[{ value: "", label: media.length ? "choose…" : "none imported yet" }, ...media.map((m) => ({ value: m.id, label: `${m.kind === "video" ? "▶" : "▣"} ${m.name}` }))]} />
          {screenId && <div style={{ marginTop: 6 }}><ImportButton tool={tool} screenId={screenId} id={`${idPrefix}-import`} label="＋ Import another" /></div>}
        </>
      )}
    </>
  );
}

function ShapeNumbers({ s, set, tool }) {
  const H = <Num id="scr-height" label="Height" unit="m" value={s.heightM} limits={L.heightM} range={[0.5, 40]} step={0.05} onChange={(v) => set({ heightM: v })} />;
  switch (s.shape) {
    case "curved": return <>
      <Num id="scr-width" label="Width along the face" unit="m" value={s.widthM} limits={L.widthM} range={[0.5, 80]} step={0.05} onChange={(v) => set({ widthM: v })} />
      {H}
      <Num id="scr-curve" label="Curve (+ bulges out, − hollow)" unit="°" value={s.curveDeg} limits={L.curveDeg} range={[-180, 180]} step={1} digits={1} low="hollow" high="bulging" onChange={(v) => set({ curveDeg: v })} />
      <div style={{ color: C.faint, marginTop: 3 }}>Radius {s.curveDeg ? fmt(s.widthM / (Math.abs(s.curveDeg) * Math.PI / 180)) : "∞"} m</div>
    </>;
    case "corner": return <>
      <Num id="scr-legA" label="Left face" unit="m" value={s.legAM} limits={L.legM} range={[0, 40]} step={0.05} onChange={(v) => set({ legAM: v })} />
      <Num id="scr-legB" label="Right face" unit="m" value={s.legBM} limits={L.legM} range={[0, 40]} step={0.05} onChange={(v) => set({ legBM: v })} />
      <Num id="scr-corner-r" label="Radius of the corner" unit="m" value={s.cornerRadiusM} limits={L.cornerRadiusM} range={[0, 10]} step={0.05} low="sharp" high="round" onChange={(v) => set({ cornerRadiusM: v })} />
      <Num id="scr-corner-deg" label="Corner angle (+ outside, − inside)" unit="°" value={s.cornerDeg} limits={L.cornerDeg} step={1} digits={1} onChange={(v) => set({ cornerDeg: v })} />
      {H}
    </>;
    case "folding": return <>
      {H}
      <div style={{ marginTop: 8, color: C.dim }}>Panels, left to right (fold: + the hinge comes forward, − it goes back)</div>
      <div data-testid="scr-panels" style={{ display: "grid", gridTemplateColumns: "18px 1fr 1fr 44px", gap: 4, alignItems: "center", marginTop: 4, color: C.faint }}>
        <span /><span>Width m</span><span>Fold °</span><span />
        {s.panels.map((p, i) => (
          <div key={i} style={{ display: "contents" }}>
            <span style={{ color: C.dim }}>{i + 1}</span>
            <input type="number" step={0.05} aria-label={`Panel ${i + 1} width`} value={p.widthM} style={{ ...field, width: "100%" }}
              onChange={(e) => { const v = Number(e.target.value); if (e.target.value !== "" && v > 0) tool.updatePanel(s.id, i, { widthM: v }); }} />
            <input type="number" step={1} aria-label={`Panel ${i + 1} fold`} value={i ? p.foldDeg : 0} disabled={!i} style={{ ...field, width: "100%", opacity: i ? 1 : 0.4 }}
              onChange={(e) => { const v = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(v)) tool.updatePanel(s.id, i, { foldDeg: v }); }} />
            <span style={{ display: "flex", gap: 2 }}>
              <button style={{ ...btn(), padding: "1px 5px" }} aria-label={`Add a panel after ${i + 1}`} onClick={() => tool.updatePanel(s.id, i, "add")}>＋</button>
              <button style={{ ...btn(), padding: "1px 5px", opacity: s.panels.length > 1 ? 1 : 0.35 }} disabled={s.panels.length <= 1} aria-label={`Remove panel ${i + 1}`} onClick={() => tool.updatePanel(s.id, i, "remove")}>×</button>
            </span>
          </div>
        ))}
      </div>
      <Choice label="All folds" value="" options={[{ value: "flat", label: "Flat" }, { value: "zig", label: "Zig-zag" }, { value: "fan", label: "Fan" }]}
        onChange={(v) => set({ panels: s.panels.map((p, i) => ({ ...p, foldDeg: !i || v === "flat" ? 0 : v === "zig" ? (i % 2 ? 30 : -30) : -15 })) })} />
    </>;
    case "cylinder": return <>
      <Num id="scr-radius" label="Radius" unit="m" value={s.radiusM} limits={L.radiusM} range={[0.2, 30]} step={0.05} onChange={(v) => set({ radiusM: v })} />
      <Num id="scr-wrap" label="Wrapped round" unit="°" value={s.wrapDeg} limits={L.wrapDeg} step={1} digits={0} low="a strip" high="all round" onChange={(v) => set({ wrapDeg: v })} />
      {H}
    </>;
    case "polygon": return <>
      <div style={{ marginTop: 8, color: C.dim }}>Corners (m, across and up from the bottom middle)</div>
      <div data-testid="scr-outline" style={{ display: "grid", gridTemplateColumns: "18px 1fr 1fr 22px", gap: 4, alignItems: "center", marginTop: 4 }}>
        {s.outline.map((p, i) => (
          <div key={i} style={{ display: "contents" }}>
            <span style={{ color: C.dim }}>{i + 1}</span>
            <input type="number" step={0.05} aria-label={`Corner ${i + 1} across`} value={p.s} style={{ ...field, width: "100%" }} onChange={(e) => { const v = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(v)) tool.updateOutline(s.id, i, { s: v }); }} />
            <input type="number" step={0.05} aria-label={`Corner ${i + 1} up`} value={p.t} style={{ ...field, width: "100%" }} onChange={(e) => { const v = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(v)) tool.updateOutline(s.id, i, { t: v }); }} />
            <button style={{ ...btn(), padding: "1px 5px" }} disabled={s.outline.length <= 3} aria-label={`Remove corner ${i + 1}`} onClick={() => tool.updateOutline(s.id, i, "remove")}>×</button>
          </div>
        ))}
      </div>
    </>;
    default: return <>
      <Num id="scr-width" label="Width" unit="m" value={s.widthM} limits={L.widthM} range={[0.5, 60]} step={0.05} onChange={(v) => set({ widthM: v })} />
      {H}
    </>;
  }
}

function ScreenSettings({ tool, s, media }) {
  const set = (patch) => tool.update(s.id, patch);
  const setC = (patch) => tool.setContent(s.id, patch);
  const n = tool.numbers(s), c = s.content, video = c.source === "media" && media.find((m) => m.id === c.mediaId)?.kind === "video";
  const kindOptions = [...(SCREEN_KINDS.some((k) => k.key === s.kind) ? [] : [{ value: s.kind, label: "own numbers" }]), ...SCREEN_KINDS.map((k) => ({ value: k.key, label: k.label }))];
  return (
    <div style={card} data-testid="screen-settings">
      <Name value={s.name} onChange={(name) => set({ name })} />
      <AttachRow tool={tool} id={s.id} testId="screen" what="screen" />
      <Choice label="Power" value={s.on ? "on" : "off"} options={[{ value: "on", label: "On" }, { value: "off", label: "Off" }]} onChange={(v) => set({ on: v === "on" })} />
      <div style={{ marginTop: 8, color: C.dim, lineHeight: 1.5 }} data-testid="screen-readout">
        {fmt(n.pixelsWide)} × {fmt(n.pixelsHigh)} px ({fmt(n.pixels)}) · {n.faceLengthM} × {n.heightM} m = {n.areaM2} m²{n.bars ? ` · ${n.bars} bars` : ""}<br />
        {n.cabinets} cabinets of {s.cabinetWMm}×{s.cabinetHMm} mm · ~{fmt(n.weightKg)} kg<br />
        Power: {fmt(n.atBrightnessW)} W white at {fmt(s.brightnessNits)} nits, ~{fmt(n.typicalW)} W with video, {fmt(n.maxW)} W max ({fmt(n.maxWPerM2)} W/m²; spec sheets ~{n.typicalMaxWPerM2})
      </div>

      <details open><summary style={sum}>SHAPE · {SCREEN_SHAPES.find((x) => x.key === s.shape)?.label}</summary>
        <ShapeNumbers s={s} set={set} tool={tool} />
      </details>

      <details><summary style={sum}>WHERE</summary>
        <Num id="scr-x" label="X" unit="m" slider={false} value={s.origin.x} limits={[-1e5, 1e5]} step={0.05} onChange={(v) => set({ x: v })} />
        <Num id="scr-y" label="Bottom above the ground" unit="m" slider={false} value={s.origin.y} limits={[-1000, 2000]} step={0.05} onChange={(v) => set({ y: v })} />
        <Num id="scr-z" label="Z" unit="m" slider={false} value={s.origin.z} limits={[-1e5, 1e5]} step={0.05} onChange={(v) => set({ z: v })} />
        <Num id="scr-facing" label="Facing (plan direction)" unit="°" value={s.facingDeg} limits={L.facingDeg} step={0.5} digits={1} onChange={(v) => set({ facingDeg: v })} />
        <Num id="scr-tilt" label="Tilt (+ looks up)" unit="°" value={s.tiltDeg} limits={L.tiltDeg} step={0.5} digits={1} onChange={(v) => set({ tiltDeg: v })} />
        <Num id="scr-roll" label="Roll" unit="°" value={s.rollDeg} limits={L.rollDeg} step={0.5} digits={1} onChange={(v) => set({ rollDeg: v })} />
        <Num id="scr-offset" label="Gap to the wall (brackets)" unit="m" value={s.mountOffsetM} limits={L.mountOffsetM} range={[0, 2]} step={0.01} onChange={(v) => set({ mountOffsetM: v })} />
        <Num id="scr-depth" label="Cabinet depth" unit="m" value={s.depthM} limits={L.depthM} range={[0, 0.5]} step={0.01} onChange={(v) => set({ depthM: v })} />
        <Num id="scr-frame" label="Frame round the face" unit="mm" value={s.frameMm} limits={L.frameMm} range={[0, 200]} step={1} digits={0} onChange={(v) => set({ frameMm: v })} />
      </details>

      <details><summary style={sum}>LED</summary>
        <Select id="scr-kind" label="Kind of screen" value={s.kind} options={kindOptions} onChange={(kind) => set({ kind })} />
        <Choice label="Build" value={s.led} options={LED_TYPES.map((t) => ({ value: t.key, label: t.label }))} onChange={(led) => set({ led })} />
        <Num id="scr-pitch" label="Pixel pitch" unit="mm" value={s.pixelPitchMm} limits={L.pixelPitchMm} range={[1, 100]} step={0.1} digits={2} low="fine" high="coarse" onChange={(v) => set({ pixelPitchMm: v })} />
        <Num id="scr-fill" label="LED size in its pixel" unit="%" scale={100} digits={0} value={s.ledFill} limits={L.ledFill} step={0.01} onChange={(v) => set({ ledFill: v })} />
        <Num id="scr-cab-w" label="Cabinet width" unit="mm" slider={false} digits={0} step={10} value={s.cabinetWMm} limits={L.cabinetMm} onChange={(v) => set({ cabinetWMm: v })} />
        <Num id="scr-cab-h" label="Cabinet height" unit="mm" slider={false} digits={0} step={10} value={s.cabinetHMm} limits={L.cabinetMm} onChange={(v) => set({ cabinetHMm: v })} />
        {s.led === "mesh" && <Num id="scr-transparency" label="See-through" unit="%" scale={100} digits={0} value={s.transparency} limits={L.transparency} step={0.01} onChange={(v) => set({ transparency: v })} />}
        {s.led === "bars" && <>
          <Choice label="Bars" value={s.barDir} options={[{ value: "vertical", label: "Vertical" }, { value: "horizontal", label: "Horizontal" }]} onChange={(barDir) => set({ barDir })} />
          <Num id="scr-bar-w" label="Bar width" unit="mm" value={s.barWidthMm} limits={L.barWidthMm} range={[10, 300]} step={1} digits={0} onChange={(v) => set({ barWidthMm: v })} />
          <Num id="scr-bar-gap" label="Gap between bars" unit="mm" value={s.barGapMm} limits={L.barGapMm} range={[0, 2000]} step={5} digits={0} onChange={(v) => set({ barGapMm: v })} />
        </>}
        <Num id="scr-nits" label="Brightness (night 800–1500, day 5000+)" unit="nits" value={s.brightnessNits} limits={[0, s.maxNits]} step={10} digits={0} onChange={(v) => set({ brightnessNits: v })} />
        <Num id="scr-max-nits" label="Panel maximum" unit="nits" slider={false} value={s.maxNits} limits={L.maxNits} step={100} digits={0} onChange={(v) => set({ maxNits: v })} />
        <Num id="scr-white" label="White point" unit="K" value={s.whitePointK} limits={L.whitePointK} step={100} digits={0} low="warm" high="cold" onChange={(v) => set({ whitePointK: v })} />
        <Num id="scr-gamma" label="Gamma" value={s.gamma} limits={L.gamma} step={0.05} onChange={(v) => set({ gamma: v })} />
        <Num id="scr-contrast" label="Contrast (white : black)" unit=": 1" slider={false} value={s.contrast} limits={L.contrast} step={100} digits={0} onChange={(v) => set({ contrast: v })} />
        <Num id="scr-view-h" label="Viewing angle, across" unit="°" value={s.viewingAngleHDeg} limits={L.viewingAngleDeg} step={1} digits={0} onChange={(v) => set({ viewingAngleHDeg: v })} />
        <Num id="scr-view-v" label="Viewing angle, up and down" unit="°" value={s.viewingAngleVDeg} limits={L.viewingAngleDeg} step={1} digits={0} onChange={(v) => set({ viewingAngleVDeg: v })} />
        <Num id="scr-efficacy" label="Efficacy (for the power)" unit="lm/W" slider={false} value={s.efficacyLmW} limits={L.efficacyLmW} step={1} digits={0} onChange={(v) => set({ efficacyLmW: v })} />
      </details>

      <details open><summary style={sum}>CONTENT</summary>
        <ContentSource tool={tool} value={c} media={media} screenId={s.id} onChange={setC} />
        <Choice label="Fit" value={c.fit} options={[{ value: "fill", label: "Fill" }, { value: "fit", label: "Fit" }, { value: "stretch", label: "Stretch" }, { value: "crop", label: "1:1 px" }, { value: "tile", label: "Tile" }]} onChange={(fit) => setC({ fit })} />
        {["folding", "corner", "curved"].includes(s.shape) && <Choice label="Across the panels" value={c.span} options={[{ value: "continuous", label: "One picture" }, { value: "panel", label: "On each" }]} onChange={(span) => setC({ span })} />}
        <Num id="c-offset-u" label="Move across" unit="%" scale={100} digits={0} value={c.offsetU} limits={L.offset} range={[-1, 1]} step={0.01} onChange={(v) => setC({ offsetU: v })} />
        <Num id="c-offset-v" label="Move up" unit="%" scale={100} digits={0} value={c.offsetV} limits={L.offset} range={[-1, 1]} step={0.01} onChange={(v) => setC({ offsetV: v })} />
        <Num id="c-scale" label="Size" unit="×" value={c.scale} limits={L.scale} range={[0.1, 4]} step={0.01} onChange={(v) => setC({ scale: v })} />
        <Num id="c-rotation" label="Turn" unit="°" value={c.rotationDeg} limits={L.rotationDeg} range={[-180, 180]} step={1} digits={0} onChange={(v) => setC({ rotationDeg: v })} />
        {video && <>
          <div style={head}>PLAYBACK (on the show clock)</div>
          <Num id="c-start" label="Starts at show time" unit="s" slider={false} value={c.startS} limits={L.startS} step={0.1} onChange={(v) => setC({ startS: v })} />
          <Num id="c-speed" label="Speed" unit="×" value={c.speed} limits={L.speed} range={[0, 4]} step={0.05} onChange={(v) => setC({ speed: v })} />
          <Num id="c-in" label="In point" unit="s" slider={false} value={c.inS} limits={L.mediaS} step={0.1} onChange={(v) => setC({ inS: v })} />
          <Num id="c-out" label="Out point (0 = to the end)" unit="s" slider={false} value={c.outS ?? 0} limits={L.mediaS} step={0.1} onChange={(v) => setC({ outS: v > 0 ? v : null })} />
          <Choice label="Loop" value={c.loop ? "yes" : "no"} options={[{ value: "yes", label: "Loop" }, { value: "no", label: "Once" }]} onChange={(v) => setC({ loop: v === "yes" })} />
          <Choice label="Before the start" value={c.beforeStart} options={[{ value: "first", label: "First frame" }, { value: "black", label: "Black" }]} onChange={(beforeStart) => setC({ beforeStart })} />
        </>}
      </details>

      <details><summary style={sum}>CUES ({s.cues.length}) · switch the content on the show clock</summary>
        {s.cues.map((q, i) => (
          <div key={i} style={{ ...card, padding: 6 }} data-testid={`scr-cue-${i}`}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ color: C.dim }}>From</span>
              <input type="number" step={0.1} aria-label={`Cue ${i + 1} time`} value={q.atS} style={{ ...field, width: 70 }}
                onChange={(e) => { const v = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(v)) tool.updateCue(s.id, i, { atS: v }); }} />
              <span style={{ color: C.dim }}>s</span>
              <button style={{ ...btn(), marginLeft: "auto", padding: "1px 6px", color: C.warn }} aria-label={`Remove cue ${i + 1}`} onClick={() => tool.removeCue(s.id, i)}>×</button>
            </div>
            <ContentSource tool={tool} value={{ ...c, ...q, source: q.source || c.source }} media={media} idPrefix={`cue-${i}`} onChange={(patch) => tool.updateCue(s.id, i, patch)} />
          </div>
        ))}
        <button style={{ ...btn(), marginTop: 6 }} data-testid="scr-add-cue" onClick={() => tool.addCue(s.id)}>＋ Cue at {tool.now().toFixed(1)} s</button>
      </details>

      <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
        <button style={btn()} data-testid="screen-duplicate" onClick={() => tool.duplicate(s.id)}>⧉ Duplicate</button>
        <button style={{ ...btn(false, C.warn), color: C.warn, marginLeft: "auto" }} data-testid="screen-delete" onClick={() => tool.remove(s.id)}>Delete</button>
      </div>
    </div>
  );
}

function DrawingHint({ tool }) {
  const d = tool.drawing, n = d.points.length, shape = d.shape;
  const say = {
    flat: ["Click one corner of the screen on the wall.", "Now click the opposite corner."],
    curved: ["Click one end of the screen along the curved facade.", "Now click a point in the middle.", "Now click the other end."],
    corner: ["Click the first face, where the screen starts (its bottom).", "Now click the face across the corner, where the screen ends."],
    folding: ["Click where the screen starts.", "Click each hinge along the facade, then the end.", "Keep clicking, or double-click the end."],
    cylinder: ["Click the column where the screen goes.", "Click the column on another side (Enter: use the radius set below)."],
    polygon: ["Click the first corner on the facade.", "Click the next corner.", "Keep clicking corners, or double-click the last."],
  }[shape];
  const free = shape === "folding" || shape === "polygon" || (shape === "cylinder" && n === 1);
  return (
    <div style={hintBox} data-testid="screen-drawing">
      <strong>{say[Math.min(n, say.length - 1)]}</strong>
      <div style={{ color: C.dim }}>Esc cancels · Backspace takes back a point · right-drag and Alt-drag still move the view. Every number can be changed afterwards.</div>
      <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
        {free && <button data-testid="screen-finish" style={{ ...btn(tool.canFinish()), opacity: tool.canFinish() ? 1 : 0.45 }} disabled={!tool.canFinish()} onClick={() => tool.finish()}>✓ Finish ({n} points)</button>}
        <button style={btn()} disabled={!n} onClick={() => tool.undoPoint()}>↶ Point</button>
        <button style={btn()} onClick={() => tool.cancel()}>Cancel</button>
      </div>
    </div>
  );
}

/**
 * @param tool    ScreenTool
 * @param screens the project's media_surfaces (from the engineering store; re-renders the panel)
 * @param media   the project's media_library
 */
export default function ScreenPanel({ tool, screens: rawScreens, media: rawMedia, onClose }) {
  const [, setTick] = useState(0);
  useEffect(() => tool?.subscribe(() => setTick((k) => k + 1)), [tool]);
  if (!tool) return null;
  const screens = rawScreens ? screensOf(rawScreens) : tool.screens();
  const media = Array.isArray(rawMedia) ? rawMedia : tool.mediaList();
  const sel = screens.find((s) => s.id === tool.selectedId), st = tool.settings, totals = tool.totals();
  return (
    <div style={box} data-testid="screen-panel" onKeyDown={(e) => e.stopPropagation()}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <strong style={{ letterSpacing: ".06em" }}>SCREENS</strong>
        <button style={{ ...btn(false), padding: "2px 6px" }} onClick={() => { tool.cancel(); onClose?.(); }} aria-label="Close">✕</button>
      </div>
      <div style={{ color: C.dim, marginTop: 6, lineHeight: 1.5 }}>LED screens on the building. Choose a shape, then click the facade. Real numbers: metres, pixel pitch, nits, watts.</div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5, marginTop: 8 }}>
        {SCREEN_SHAPES.map((k) => (
          <button key={k.key} data-testid={`screen-add-${k.key}`} title={k.hint} onClick={() => tool.start(k.key)}
            style={{ ...btn(tool.drawing?.shape === k.key), padding: "7px 8px", textAlign: "left", lineHeight: 1.3 }}>
            <strong>＋ {k.label}</strong><br /><span style={{ color: C.dim, fontSize: 10 }}>{k.hint.split(":")[0]}</span>
          </button>
        ))}
      </div>
      <details style={{ marginTop: 6 }} open={!!tool.drawing}><summary style={{ ...sum, marginTop: 4 }}>NEW SCREENS</summary>
        <Select id="screen-kind-new" label="Kind of screen" value={st.kind} options={SCREEN_KINDS.map((k) => ({ value: k.key, label: k.label }))} onChange={(kind) => tool.setPlacing({ kind })} />
        <Num id="new-height" label="Height (when not clicked)" unit="m" value={st.heightM} limits={L.heightM} range={[0.5, 40]} step={0.1} onChange={(v) => tool.setPlacing({ heightM: v })} />
        <Num id="new-offset" label="Gap to the wall" unit="m" value={st.mountOffsetM} limits={L.mountOffsetM} range={[0, 2]} step={0.01} onChange={(v) => tool.setPlacing({ mountOffsetM: v })} />
        <Num id="new-corner-r" label="Corner radius (corner wrap)" unit="m" value={st.cornerRadiusM} limits={L.cornerRadiusM} range={[0, 10]} step={0.05} onChange={(v) => tool.setPlacing({ cornerRadiusM: v })} />
        <Num id="new-radius" label="Column radius (one click)" unit="m" value={st.radiusM} limits={L.radiusM} range={[0.2, 20]} step={0.05} onChange={(v) => tool.setPlacing({ radiusM: v })} />
        <Num id="new-wrap" label="Wrapped round (column)" unit="°" value={st.wrapDeg} limits={L.wrapDeg} step={1} digits={0} onChange={(v) => tool.setPlacing({ wrapDeg: v })} />
      </details>
      {tool.drawing && <DrawingHint tool={tool} />}
      {tool.error && <div style={{ marginTop: 8, color: C.warn }} data-testid="screen-error">{tool.error}</div>}

      <div style={head}>PHOTOS AND VIDEOS ({media.length})</div>
      <div style={{ display: "flex", gap: 6, marginTop: 5, flexWrap: "wrap" }}>
        <ImportButton tool={tool} screenId={sel && sel.content.source === "media" && !sel.content.mediaId ? sel.id : null} />
        <button style={btn(tool.playing)} data-testid="screen-play" aria-pressed={tool.playing} onClick={() => tool.play()}>{tool.playing ? "❚❚ Stop" : "▶ Play videos"}</button>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 5 }}>
        {media.map((m) => (
          <div key={m.id} data-testid={`media-row-${m.id}`} style={{ display: "flex", alignItems: "center", gap: 6, padding: "2px 0", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
            <span>{m.kind === "video" ? "▶" : "▣"}</span>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }} title={m.name}>{m.name}</span>
            <span style={{ color: C.dim, whiteSpace: "nowrap" }}>{m.width}×{m.height}{m.kind === "video" ? ` · ${time(m.duration)}` : ""}</span>
            {sel && <button style={{ ...btn(), padding: "1px 6px" }} title="Show it on the selected screen" onClick={() => tool.setContent(sel.id, { source: "media", mediaId: m.id })}>use</button>}
            <button style={{ ...btn(), padding: "1px 6px", color: C.warn }} aria-label={`Remove ${m.name}`} onClick={() => tool.removeMedia(m.id)}>×</button>
          </div>
        ))}
        {!media.length && <span style={{ color: C.faint }}>None yet. Screens show a test pattern until a photo or video is chosen.</span>}
      </div>

      <div style={head} data-testid="screen-totals">IN THIS PROJECT: {totals.count} SCREENS · {fmt(totals.pixels)} PX · {totals.areaM2} M² · {fmt(totals.watts)} W</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 5, maxHeight: 170, overflowY: "auto" }}>
        {screens.map((s) => (
          <button key={s.id} data-testid={`screen-row-${s.id}`} onClick={() => tool.select(s.id === tool.selectedId ? null : s.id)}
            style={{ ...btn(s.id === tool.selectedId), textAlign: "left", display: "flex", justifyContent: "space-between", gap: 6 }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", opacity: s.on ? 1 : 0.5 }}>▣ {s.name}</span>
            <span style={{ color: C.dim, whiteSpace: "nowrap" }}>{SCREEN_SHAPES.find((x) => x.key === s.shape)?.label} · P{s.pixelPitchMm}</span>
          </button>
        ))}
        {!screens.length && !tool.drawing && <span style={{ color: C.faint }}>No screens yet.</span>}
      </div>
      {sel && <ScreenSettings tool={tool} s={sel} media={media} />}
      <div style={{ color: C.faint, marginTop: 10, lineHeight: 1.5 }}>Saved with the project; photos and videos go inside a packaged project (.aquapkg). Shown here, in the Studio look and in AquaFlow Render.</div>
    </div>
  );
}
