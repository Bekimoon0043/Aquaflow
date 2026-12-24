// "Facade" panel of the 3D view: LED building facades. Lay out pixel strips and grids on the building, give
// them effects and cues on the show clock, patch them to DMX universes and send them to the controllers.
// Logic: ../facadeTool.js; data model, frame and patch: engineering/ledFacade.js; drawing: ../../facadeLayer.js;
// real output: hardware/pixelOutput.js (the engine sends Art-Net / sACN).
import { useEffect, useRef, useState } from "react";
import { Num, Choice, Name } from "./WaterFlowPanel";
import AttachRow from "./AttachRow";
import { FACADE_SHAPES, PIXEL_TYPES, BEAMS, EFFECTS, COLOR_ORDERS, STARTS, FACADE_LIMITS as L, facadesOf, cuesOf, MAX_PIXELS, MAX_USB_CABLES } from "../../../../engineering/ledFacade";
import { MEDIA_ACCEPT } from "../../mediaLibrary";

const C = { line: "rgba(255,170,90,0.36)", text: "#cfe0f0", dim: "#8ea4b8", faint: "#5f7488", acc: "#ffab5a", warn: "#ff8a7a", ok: "#5be49b" };
const box = { position: "absolute", top: 54, left: 12, zIndex: 30, width: 372, maxWidth: "calc(100% - 24px)", maxHeight: "min(780px, calc(100% - 76px))",
  overflowY: "auto", padding: 10, borderRadius: 7, background: "rgba(3,8,18,0.96)", border: `1px solid ${C.line}`,
  boxShadow: "0 18px 50px rgba(0,0,0,0.55)", backdropFilter: "blur(10px)", fontFamily: "var(--font-mono), monospace", color: C.text, fontSize: 11 };
const btn = (on = false, color = C.acc) => ({ padding: "5px 9px", fontSize: 11, cursor: "pointer", borderRadius: 4, fontFamily: "inherit",
  background: on ? `${color}26` : "rgba(255,255,255,0.03)", color: on ? color : C.text, border: `1px solid ${on ? color : "rgba(255,255,255,0.14)"}` });
const field = { boxSizing: "border-box", padding: "3px 5px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 4,
  color: C.text, fontFamily: "inherit", fontSize: 11 };
const card = { marginTop: 8, padding: 8, borderRadius: 5, border: "1px solid rgba(255,255,255,0.12)" };
const hintBox = { marginTop: 8, padding: 8, borderRadius: 5, border: `1px dashed ${C.acc}`, background: "rgba(255,170,90,0.07)", lineHeight: 1.5 };
const head = { color: C.dim, marginTop: 12, letterSpacing: ".05em", fontSize: 10 };
const sum = { cursor: "pointer", color: C.acc, marginTop: 8, letterSpacing: ".04em" };
const row = { marginTop: 8, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, color: C.dim };
const fmt = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)} M` : Math.round(v).toLocaleString("en"));

function Select({ label, value, options, onChange, id, title }) {
  return (
    <label style={row} title={title}>
      <span>{label}</span>
      <select value={value ?? ""} onChange={(e) => onChange(e.target.value)} aria-label={label} data-testid={id} style={{ ...field, background: "#0a1626", maxWidth: 210 }}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}
function Colour({ label, value, onChange, id }) {
  return (
    <label style={row}>
      <span>{label}</span>
      <input type="color" value={value || "#ffffff"} aria-label={label} data-testid={id} onChange={(e) => onChange(e.target.value)}
        style={{ width: 40, height: 22, padding: 0, border: "1px solid rgba(255,255,255,0.2)", background: "none" }} />
    </label>
  );
}
function Text({ label, value, onChange, id, placeholder, width = 130, title }) {
  return (
    <label style={row} title={title}>
      <span>{label}</span>
      <input value={value || ""} placeholder={placeholder} aria-label={label} data-testid={id} onChange={(e) => onChange(e.target.value)} style={{ ...field, width }} />
    </label>
  );
}
function ImportButton({ tool, onDone, id = "facade-import" }) {
  const ref = useRef(null);
  return (
    <>
      <button style={btn()} data-testid={id} onClick={() => ref.current?.click()}>＋ Import photo or video</button>
      <input ref={ref} type="file" accept={MEDIA_ACCEPT} style={{ display: "none" }} data-testid={`${id}-file`}
        onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) { const info = await tool.importMedia(f); if (info) onDone?.(info); } }} />
    </>
  );
}

const DIRECTIONS = [{ value: 0, label: "→" }, { value: 180, label: "←" }, { value: 90, label: "↑" }, { value: 270, label: "↓" }];
const dirOf = (deg) => { const d = ((Math.round(deg / 90) * 90) % 360 + 360) % 360; return d; };

/** The fields of an effect block: what it shows and how it moves. */
function FxFields({ tool, fx, set, media, id = "fx", flat = false }) {
  const e = fx.effect, has = (...list) => list.includes(e);
  return (
    <>
      <Select id={`${id}-effect`} label="Effect" value={e} options={EFFECTS.map((x) => ({ value: x.key, label: x.label }))}
        onChange={(effect) => set(effect === "media" ? { effect, mediaId: fx.mediaId || media[0]?.id || null } : { effect })} />
      {e === "media" && (
        <>
          <Select id={`${id}-media`} label="Photo or video" value={fx.mediaId || ""} onChange={(mediaId) => set({ mediaId: mediaId || null, effect: "media" })}
            options={[{ value: "", label: media.length ? "choose…" : "none imported yet" }, ...media.map((m) => ({ value: m.id, label: `${m.kind === "video" ? "▶" : "▣"} ${m.name}` }))]} />
          <div style={{ marginTop: 6 }}><ImportButton tool={tool} id={`${id}-import`} onDone={(info) => set({ effect: "media", mediaId: info.id })} /></div>
          <Choice label="Fit" value={fx.fit} options={[{ value: "fill", label: "Fill" }, { value: "fit", label: "Fit" }, { value: "stretch", label: "Stretch" }]} onChange={(fit) => set({ fit })} />
          <Num id={`${id}-offset-u`} label="Move across" unit="%" scale={100} digits={0} value={fx.offsetU} limits={L.offset} range={[-1, 1]} step={0.01} onChange={(v) => set({ offsetU: v })} />
          <Num id={`${id}-offset-v`} label="Move up" unit="%" scale={100} digits={0} value={fx.offsetV} limits={L.offset} range={[-1, 1]} step={0.01} onChange={(v) => set({ offsetV: v })} />
          <Num id={`${id}-scale`} label="Size" unit="×" value={fx.scale} limits={L.scale} range={[0.1, 4]} step={0.01} onChange={(v) => set({ scale: v })} />
          <Num id={`${id}-media-speed`} label="Video speed" unit="×" value={fx.mediaSpeed} limits={L.mediaSpeed} range={[0, 4]} step={0.05} onChange={(v) => set({ mediaSpeed: v })} />
          <Choice label="Video" value={fx.loop ? "yes" : "no"} options={[{ value: "yes", label: "Loop" }, { value: "no", label: "Once" }]} onChange={(v) => set({ loop: v === "yes" })} />
        </>
      )}
      {!has("media", "off", "rainbow") && <Colour id={`${id}-color`} label="Colour" value={fx.color} onChange={(color) => set({ color })} />}
      {has("gradient", "chase", "wave", "sparkle", "wipe", "breathe") && <Colour id={`${id}-color2`} label={e === "gradient" ? "To colour" : "Background"} value={fx.color2} onChange={(color2) => set({ color2 })} />}
      {has("gradient", "chase", "wave", "rainbow", "wipe") && <Num id={`${id}-speed`} label="Speed" unit="m/s" value={fx.speed} limits={L.speed} range={[e === "wipe" ? 0 : -20, 20]} step={0.1} low={e === "wipe" ? "still" : "backwards"} high="fast" onChange={(v) => set({ speed: v })} />}
      {has("sparkle", "breathe") && <Num id={`${id}-rate`} label={e === "sparkle" ? "Twinkles" : "Breaths"} unit="/s" value={fx.speed} limits={[0, 30]} range={[0, e === "sparkle" ? 12 : 2]} step={0.05} low="slow" high="fast" onChange={(v) => set({ speed: v })} />}
      {has("chase", "wave", "rainbow") && <Num id={`${id}-width`} label={e === "chase" ? "Length of the lit run" : "Length of one wave"} unit="m" value={fx.widthM} limits={L.widthM} range={[0.1, 40]} step={0.1} onChange={(v) => set({ widthM: v })} />}
      {e === "chase" && <Num id={`${id}-gap`} label="Gap to the next run (0 = one run)" unit="m" value={fx.gapM} limits={L.gapM} range={[0, 40]} step={0.1} onChange={(v) => set({ gapM: v })} />}
      {e === "sparkle" && <Num id={`${id}-density`} label="Pixels lit at a time" unit="%" scale={100} digits={0} value={fx.density} limits={L.density} step={0.01} onChange={(v) => set({ density: v })} />}
      {has("gradient", "chase", "wave", "rainbow", "wipe") && (
        <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ color: C.dim, marginRight: "auto" }}>Direction</span>
          {(flat ? DIRECTIONS.slice(0, 2) : DIRECTIONS).map((o) => <button key={o.value} style={btn(dirOf(fx.directionDeg) === o.value)} aria-pressed={dirOf(fx.directionDeg) === o.value} aria-label={`Direction ${o.value}`} onClick={() => set({ directionDeg: o.value })}>{o.label}</button>)}
        </div>
      )}
      {e !== "off" && <Num id={`${id}-brightness`} label="Brightness" unit="%" scale={100} digits={0} value={fx.brightness} limits={L.brightness} step={0.01} onChange={(v) => set({ brightness: v })} />}
    </>
  );
}

function ElementSettings({ tool, el }) {
  const set = (changes) => tool.update(el.id, changes), n = tool.numbers(el);
  const ref = el.shape === "grid" ? el.origin : el.points[0];
  return (
    <div style={card} data-testid="facade-settings">
      <Name value={el.name} onChange={(name) => set({ name })} />
      <div style={{ color: C.dim, marginTop: 6, lineHeight: 1.5 }} data-testid="facade-numbers">
        <strong style={{ color: C.text }}>{fmt(n.pixels)} pixels</strong>{n.lengthM !== null ? ` · ${n.lengthM} m` : ` · ${el.widthM} × ${el.heightM} m`} · {fmt(n.channels)} channels · {n.universes} universe{n.universes === 1 ? "" : "s"}
      </div>
      <Choice label="Lit" value={el.on ? "on" : "off"} options={[{ value: "on", label: "On" }, { value: "off", label: "Off" }]} onChange={(v) => set({ on: v === "on" })} />
      <AttachRow tool={tool} id={el.id} testId="facade" what="element" />
      <Text id="facade-group" label="Group" value={el.group} placeholder="e.g. North wall" title="Elements of one group can be programmed together" onChange={(group) => set({ group })} />

      <details open><summary style={sum}>PIXELS</summary>
        {el.shape === "line" ? (
          <>
            <Num id="fac-pitch" label="Pixel pitch" unit="mm" scale={1000} digits={0} value={el.pitchM} limits={L.pitchM} range={[0.01, 1]} step={0.005} low="dense" high="wide" onChange={(v) => set({ pitchM: v, count: null })} />
            <Num id="fac-count" label="…or exactly this many pixels (0 = from the pitch)" slider={false} digits={0} step={1} value={el.count || 0} limits={[0, L.count[1]]} onChange={(v) => set({ count: v >= 1 ? Math.round(v) : null })} />
            <Choice label="Data enters at" value={el.reverse ? "end" : "start"} options={[{ value: "start", label: "First point" }, { value: "end", label: "Last point" }]} onChange={(v) => set({ reverse: v === "end" })} />
            <Choice label="Ends" value={el.closed ? "closed" : "open"} options={[{ value: "open", label: "Open" }, { value: "closed", label: "Closed loop" }]} onChange={(v) => set({ closed: v === "closed" })} />
          </>
        ) : (
          <>
            <Num id="fac-width" label="Width" unit="m" value={el.widthM} limits={L.sizeM} range={[0.2, 80]} step={0.05} onChange={(v) => set({ widthM: v })} />
            <Num id="fac-height" label="Height" unit="m" value={el.heightM} limits={L.sizeM} range={[0.2, 80]} step={0.05} onChange={(v) => set({ heightM: v })} />
            <Num id="fac-pitch" label="Pitch across" unit="mm" scale={1000} digits={0} value={el.pitchM} limits={L.pitchM} range={[0.01, 1]} step={0.005} onChange={(v) => set({ pitchM: v })} />
            <Num id="fac-pitch-v" label="Pitch up" unit="mm" scale={1000} digits={0} value={el.pitchVM} limits={L.pitchM} range={[0.01, 1]} step={0.005} onChange={(v) => set({ pitchVM: v })} />
            <Choice label="Strings run" value={el.wiring} options={[{ value: "rows", label: "Along rows" }, { value: "columns", label: "Along columns" }]} onChange={(wiring) => set({ wiring })} />
            <Choice label="Every second run" value={el.snake ? "snake" : "same"} options={[{ value: "snake", label: "Comes back (snake)" }, { value: "same", label: "Same way" }]} onChange={(v) => set({ snake: v === "snake" })} />
            <Select id="fac-start" label="Pixel 1 is at" value={el.start} options={STARTS.map((s) => ({ value: s.key, label: s.label }))} onChange={(start) => set({ start })} />
          </>
        )}
        <Choice label="Pixel" value={el.pixel} options={PIXEL_TYPES.map((p) => ({ value: p.key, label: p.label }))} onChange={(pixel) => set({ pixel })} />
        {el.pixel === "mono" && <Colour id="fac-mono" label="Its colour" value={el.color} onChange={(color) => set({ color })} />}
        <Choice label="Looks" value={el.beam} options={[{ value: "dot", label: "Out (dot)" }, { value: "wash", label: "At the wall (washer)" }]} onChange={(beam) => set({ beam })} />
        <Num id="fac-cd" label="Brightness of one pixel, full white" unit="cd" value={el.cd} limits={L.cd} range={[0.5, 200]} step={0.5} digits={1} low="pixel dot ≈ 5" high="washer 50–200" onChange={(v) => set({ cd: v })} />
        <Num id="fac-dot" label="Size of a pixel" unit="mm" value={el.dotMm} limits={L.dotMm} range={[5, 200]} step={1} digits={0} onChange={(v) => set({ dotMm: v })} />
      </details>

      <details><summary style={sum}>WHERE</summary>
        <div style={{ color: C.faint, marginTop: 4 }}>{el.shape === "grid" ? "Bottom-left corner" : "First point"} (m). Changing it moves the whole element.</div>
        <Num id="fac-x" label="X" unit="m" slider={false} value={ref.x} limits={[-1e5, 1e5]} step={0.05} onChange={(v) => set({ dx: v - ref.x })} />
        <Num id="fac-y" label="Height above the ground" unit="m" slider={false} value={ref.y} limits={[-1000, 2000]} step={0.05} onChange={(v) => set({ dy: v - ref.y })} />
        <Num id="fac-z" label="Z" unit="m" slider={false} value={ref.z} limits={[-1e5, 1e5]} step={0.05} onChange={(v) => set({ dz: v - ref.z })} />
      </details>

      <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
        <button style={btn()} data-testid="facade-duplicate" onClick={() => tool.duplicate(el.id)}>⧉ Duplicate</button>
        <button style={{ ...btn(false, C.warn), color: C.warn, marginLeft: "auto" }} data-testid="facade-delete" onClick={() => tool.remove(el.id)}>Delete</button>
      </div>
    </div>
  );
}

function CueCard({ tool, cue, elements, groups, media, open }) {
  const set = (changes) => tool.updateCue(cue.id, changes);
  const all = cue.targets === "all", has = (t) => !all && cue.targets.includes(t);
  const toggle = (t) => { const list = all ? [] : cue.targets.filter((x) => x !== t); if (!has(t)) list.push(t); set({ targets: list.length ? list : "all" }); };
  const chip = (on) => ({ ...btn(on), padding: "2px 6px" });
  return (
    <div style={{ ...card, padding: 6, borderColor: open ? C.acc : "rgba(255,255,255,0.12)" }} data-testid={`facade-cue-${cue.id}`}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <button style={{ ...btn(open), flex: 1, textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", opacity: cue.on ? 1 : 0.5 }} onClick={() => tool.selectCue(open ? null : cue.id)}>
          {cue.startS.toFixed(1)} s · {cue.name} · {EFFECTS.find((e) => e.key === cue.content.effect)?.label}
        </button>
        <button style={{ ...btn(), padding: "1px 6px", color: C.warn }} aria-label={`Remove ${cue.name}`} onClick={() => tool.removeCue(cue.id)}>×</button>
      </div>
      {open && (
        <>
          <div style={{ marginTop: 6 }}><Name value={cue.name} onChange={(name) => set({ name })} /></div>
          <Num id="cue-start" label="Starts at show time" unit="s" slider={false} value={cue.startS} limits={L.timeS} step={0.1} onChange={(v) => set({ startS: v })} />
          <Num id="cue-duration" label="Lasts (0 = to the end)" unit="s" slider={false} value={cue.durationS} limits={L.timeS} step={0.1} onChange={(v) => set({ durationS: v })} />
          <Num id="cue-fade-in" label="Fade in" unit="s" value={cue.fadeInS} limits={L.fadeS} range={[0, 10]} step={0.1} onChange={(v) => set({ fadeInS: v })} />
          <Num id="cue-fade-out" label="Fade out" unit="s" value={cue.fadeOutS} limits={L.fadeS} range={[0, 10]} step={0.1} onChange={(v) => set({ fadeOutS: v })} />
          <div style={{ marginTop: 8, color: C.dim }}>On</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }} data-testid="cue-targets">
            <button style={chip(all)} aria-pressed={all} onClick={() => set({ targets: "all" })}>Everything</button>
            {groups.map((g) => <button key={`g:${g}`} style={chip(has(`group:${g}`))} aria-pressed={has(`group:${g}`)} onClick={() => toggle(`group:${g}`)}>Group {g}</button>)}
            {elements.map((e) => <button key={e.id} style={chip(has(e.id))} aria-pressed={has(e.id)} onClick={() => toggle(e.id)}>{e.name}</button>)}
          </div>
          <Choice label="Runs" value={cue.space} options={[{ value: "group", label: "Across them all" }, { value: "each", label: "Along each" }]} onChange={(space) => set({ space })} />
          <div style={{ color: C.faint, marginTop: 3 }}>{cue.space === "group" ? "One picture or one movement over all of them, in the plane of their wall." : "Every element runs the effect along its own length."}</div>
          <FxFields tool={tool} fx={cue.content} media={media} id="cue-fx" set={(content) => set({ content })} />
          <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
            <button style={btn()} onClick={() => tool.duplicateCue(cue.id)}>⧉ Duplicate</button>
            <button style={btn(!cue.on)} aria-pressed={!cue.on} onClick={() => set({ on: !cue.on })}>{cue.on ? "Switch off" : "Off: switch on"}</button>
          </div>
        </>
      )}
    </div>
  );
}

const STATE_TEXT = { off: "Not sending.", connecting: "Connecting…", live: "Sending.", error: "Stopped." };

/** Patch and real output. `output`: hardware/pixelOutput.js (start / stop / blackout / test / status / subscribe). */
/** Universes that leave on a USB-DMX cable (plain DMX512) instead of the network: one universe a cable. */
function UsbCables({ tool, out, output }) {
  const cables = out.usb || [], [ports, setPorts] = useState([]);
  const set = (i, changes) => tool.setOutput({ usb: cables.map((c, k) => (k === i ? { ...c, ...changes } : c)) });
  const find = async () => { let list = []; try { list = (await output?.ports?.()) || []; } catch { /* no engine: the port is typed by hand */ } if (list.length) setPorts(list); };
  const next = () => { let u = 1; while (cables.some((c) => c.universe === u)) u++; return u; };
  return (
    <>
      <div style={head}>USB-DMX CABLES (DMX512)</div>
      <div style={{ color: C.faint, lineHeight: 1.5 }}>A cable carries one universe: 170 RGB pixels. Up to {MAX_USB_CABLES} cables; the other universes go to the network.</div>
      {cables.map((c, i) => (
        <div key={i} style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4 }} data-testid={`facade-usb-${i}`}>
          <span>Universe</span>
          <input type="number" min={1} value={c.universe} aria-label={`USB cable ${i + 1}: universe`} data-testid={`facade-usb-${i}-universe`} style={{ ...field, width: 52 }}
            onChange={(e) => { const universe = Math.round(Number(e.target.value)); if (universe >= 1 && !cables.some((x, k) => k !== i && x.universe === universe)) set(i, { universe }); }} />
          <span>on</span>
          <input value={c.port} placeholder="COM5" list="facade-usb-ports" aria-label={`USB cable ${i + 1}: port`} data-testid={`facade-usb-${i}-port`} style={{ ...field, width: 86 }}
            onFocus={find} onChange={(e) => set(i, { port: e.target.value })} />
          <button style={{ ...btn(), padding: "2px 7px" }} title="Remove this cable" aria-label={`Remove USB cable ${i + 1}`} onClick={() => tool.setOutput({ usb: cables.filter((_, k) => k !== i) })}>✕</button>
        </div>
      ))}
      <datalist id="facade-usb-ports">{ports.map((p) => <option key={p.port} value={p.port}>{p.description || p.port}</option>)}</datalist>
      {cables.length < MAX_USB_CABLES && <button style={{ ...btn(), marginTop: 6 }} data-testid="facade-usb-add" onClick={() => { find(); tool.setOutput({ usb: [...cables, { universe: next(), port: "", type: "auto" }] }); }}>＋ USB-DMX cable</button>}
    </>
  );
}

function PatchTab({ tool, el, output }) {
  const [from, setFrom] = useState(1), [pack, setPack] = useState(false), [, tick] = useState(0);
  useEffect(() => output?.subscribe?.(() => tick((k) => k + 1)), [output]);
  const out = tool.output(), t = tool.table(), st = output?.status || { state: "off" };
  const live = st.state === "live" || st.state === "connecting";
  const save = () => {
    const blob = new Blob([tool.csv()], { type: "text/csv" }), url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = "led-facade-patch.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  const setP = (patch) => el && tool.update(el.id, { patch });
  return (
    <>
      <div style={head}>PATCH</div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
        <span style={{ color: C.dim }}>From universe</span>
        <input type="number" min={1} max={32768} value={from} aria-label="Patch from universe" data-testid="facade-patch-from" onChange={(e) => setFrom(Math.max(1, Math.round(Number(e.target.value)) || 1))} style={{ ...field, width: 60 }} />
        <button style={btn()} data-testid="facade-autopatch" title="Gives every element its universes and addresses, one after the other" onClick={() => tool.autoPatch({ fromUniverse: from, pack })}>Patch everything</button>
      </div>
      <label style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 6, color: C.dim }}>
        <input type="checkbox" checked={pack} onChange={(e) => setPack(e.target.checked)} />
        Pack tightly (the next element follows on the same universe). Off: every element starts a new universe.
      </label>
      {el && (
        <details open style={{ marginTop: 4 }}><summary style={sum}>{el.name.toUpperCase()}</summary>
          <Num id="patch-universe" label="Universe (0 = not patched)" slider={false} digits={0} step={1} value={el.patch.universe} limits={L.universe} onChange={(v) => setP({ universe: Math.round(v) })} />
          <Num id="patch-address" label="Start address" slider={false} digits={0} step={1} value={el.patch.address} limits={L.address} onChange={(v) => setP({ address: Math.round(v) })} />
          <Select id="patch-order" label="Colour order" value={el.patch.order} options={(COLOR_ORDERS[el.pixel] || []).map((o) => ({ value: o, label: o }))} onChange={(order) => setP({ order })} />
          <Num id="patch-per" label="Pixels a universe (0 = as many as fit)" slider={false} digits={0} step={1} value={el.patch.perUniverse} limits={L.perUniverse} onChange={(v) => setP({ perUniverse: Math.round(v) })} />
          <Num id="patch-limit" label="Brightness limit" unit="%" scale={100} digits={0} value={el.patch.limit} limits={L.limit} step={0.01} onChange={(v) => setP({ limit: v })} />
          <Choice label="Gamma" value={el.patch.gamma > 1.05 ? "22" : "1"} options={[{ value: "1", label: "None (controller does it)" }, { value: "22", label: "2.2" }]} onChange={(v) => setP({ gamma: v === "22" ? 2.2 : 1 })} />
          <Text id="patch-host" label="Controller IP (empty = the default below)" value={el.patch.host} placeholder={out.host || "192.168.1.50"} onChange={(host) => setP({ host })} />
        </details>
      )}
      {!el && <div style={{ color: C.faint, marginTop: 6 }}>Select an element in Layout to change its universe, address and colour order by hand.</div>}

      <div style={head} data-testid="facade-patch-summary">TABLE · {t.universes.length} UNIVERSE{t.universes.length === 1 ? "" : "S"} · {fmt(t.channels)} CHANNELS</div>
      {t.problems.map((p) => <div key={p} style={{ color: C.warn, marginTop: 4 }} data-testid="facade-patch-problem">{p}</div>)}
      <div style={{ maxHeight: 190, overflowY: "auto", marginTop: 5 }}>
        <table data-testid="facade-patch-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: 10 }}>
          <thead><tr style={{ color: C.dim, textAlign: "left" }}><th>Element</th><th>Pixels</th><th>Univ.</th><th>Addr.</th><th>Order</th><th>Controller</th></tr></thead>
          <tbody>
            {t.rows.slice(0, 400).map((r) => (
              <tr key={`${r.elementId}:${r.string}`} style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
                <td style={{ maxWidth: 96, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={r.element}>{r.element}</td>
                <td>{r.first}–{r.last}</td><td>{r.universe}</td><td>{r.address}–{r.lastAddress}</td><td>{r.order}</td><td>{r.host || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {t.rows.length > 400 && <div style={{ color: C.faint }}>… {t.rows.length - 400} more rows in the CSV.</div>}
        {!t.rows.length && <div style={{ color: C.faint }}>Nothing patched yet. “Patch everything” does it in one step.</div>}
      </div>
      <button style={{ ...btn(), marginTop: 6 }} data-testid="facade-csv" disabled={!t.rows.length} onClick={save}>⭳ Export table (CSV)</button>

      <div style={head}>OUTPUT TO THE CONTROLLERS</div>
      <Choice label="Protocol" value={out.protocol} options={[{ value: "artnet", label: "Art-Net" }, { value: "sacn", label: "sACN (E1.31)" }]} onChange={(protocol) => tool.setOutput({ protocol })} />
      <Text id="facade-host" label="Controller IP" value={out.host} placeholder="192.168.1.50" title="Where the universes are sent. An element can name its own controller in its patch." onChange={(host) => tool.setOutput({ host })} />
      <Text id="facade-bind" label="This PC's address on that network" value={out.bind} placeholder="automatic" title="Only needed when this PC has several network cards" onChange={(bind) => tool.setOutput({ bind })} />
      <Num id="facade-fps" label="Frames a second" slider={false} digits={0} step={1} value={out.fps} limits={L.fps} onChange={(v) => tool.setOutput({ fps: Math.round(v) })} />
      <div style={{ color: C.faint, marginTop: 4, lineHeight: 1.5 }}>Art-Net sends universe − 1 (universe 1 is Art-Net 0); sACN sends the number itself. Every universe needs a controller IP: nothing is broadcast.</div>
      <UsbCables tool={tool} out={out} output={output} />
      {output ? (
        <>
          <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
            {!live && <button style={btn(true, C.ok)} data-testid="facade-connect" onClick={() => output.start()}>▶ Send to the controllers</button>}
            {live && <button style={btn(true, C.warn)} data-testid="facade-disconnect" onClick={() => output.stop()}>■ Stop sending</button>}
            {live && <button style={btn(!!st.blackout)} aria-pressed={!!st.blackout} data-testid="facade-blackout" onClick={() => output.blackout(!st.blackout)}>{st.blackout ? "Blackout: lights on again" : "Blackout"}</button>}
          </div>
          {live && (
            <div style={{ display: "flex", gap: 4, marginTop: 6, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ color: C.dim }}>Test all pixels</span>
              {[["Red", "#ff0000"], ["Green", "#00ff00"], ["Blue", "#0000ff"], ["White", "#ffffff"]].map(([name, color]) => <button key={name} style={{ ...btn(st.test === color), padding: "2px 7px" }} onClick={() => output.test(st.test === color ? null : color)}>{name}</button>)}
              {st.test && <button style={{ ...btn(), padding: "2px 7px" }} onClick={() => output.test(null)}>Show again</button>}
            </div>
          )}
          <div style={{ marginTop: 6, lineHeight: 1.5, color: st.state === "error" || st.blocked ? C.warn : st.state === "live" ? C.ok : C.dim }} data-testid="facade-output-status">
            {st.message || STATE_TEXT[st.state]}{st.state === "live" ? ` ${st.universes} universes · ${fmt(st.pixels || 0)} pixels · ${st.fps || 0} frames/s` : ""}
            {st.blocked ? <div data-testid="facade-output-dark">The pixels are kept dark: {st.blocked}</div> : null}
            {st.state === "live" && st.fps > 0 && st.frameMs != null && st.fps < out.fps - 4 ? <div style={{ color: C.dim }} data-testid="facade-output-pace">New pictures come slower than the {out.fps} asked for: one takes {st.frameMs} ms to work out and {st.postMs} ms to hand over. The controllers still get {out.fps} packets a second.</div> : null}
          </div>
          {live && <div style={{ color: C.warn, marginTop: 4 }}>This is real output: the pixels on the building follow the show now.</div>}
        </>
      ) : <div style={{ color: C.faint, marginTop: 6 }}>Real output is not available in this view.</div>}
    </>
  );
}

function DrawingHint({ tool }) {
  const d = tool.drawing, n = d.points.length;
  const say = {
    line: ["Click where the strip starts.", "Click its next corner, or double-click where it ends.", "Keep clicking corners; double-click the last."],
    grid: ["Click one corner of the grid on the wall.", "Now click the opposite corner."],
    frame: ["Click one corner of the window or wall.", "Now click the opposite corner."],
  }[d.shape];
  return (
    <div style={hintBox} data-testid="facade-drawing">
      <strong>{say[Math.min(n, say.length - 1)]}</strong>
      <div style={{ color: C.dim }}>Esc cancels · Backspace takes back a point · right-drag and Alt-drag still move the view. Every number can be changed afterwards.</div>
      <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
        {d.shape === "line" && <button data-testid="facade-finish" style={{ ...btn(tool.canFinish()), opacity: tool.canFinish() ? 1 : 0.45 }} disabled={!tool.canFinish()} onClick={() => tool.finish()}>✓ Finish ({n} points)</button>}
        <button style={btn()} disabled={!n} onClick={() => tool.undoPoint()}>↶ Point</button>
        <button style={btn()} onClick={() => tool.cancel()}>Cancel</button>
      </div>
    </div>
  );
}

/**
 * @param tool    FacadeTool
 * @param facades the project's led_facades (from the engineering store; re-renders the panel)
 * @param media   the project's media_library
 * @param output  hardware/pixelOutput.js pixelOutput (optional: without it the Patch tab shows no Send button)
 */
export default function FacadePanel({ tool, facades: raw, media: rawMedia, output = null, onClose }) {
  const [, setTick] = useState(0), [tab, setTab] = useState("layout");
  useEffect(() => tool?.subscribe(() => setTick((k) => k + 1)), [tool]);
  if (!tool) return null;
  const elements = raw ? facadesOf(raw) : tool.elements(), cues = raw ? cuesOf(raw) : tool.cues();
  const media = Array.isArray(rawMedia) ? rawMedia : tool.mediaList();
  const sel = elements.find((e) => e.id === tool.selectedId), st = tool.settings, totals = tool.totals(), groups = tool.groups();
  return (
    <div style={box} data-testid="facade-panel" onKeyDown={(e) => e.stopPropagation()}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <strong style={{ letterSpacing: ".06em" }}>LED FACADE</strong>
        <button style={{ ...btn(false), padding: "2px 6px" }} onClick={() => { tool.cancel(); onClose?.(); }} aria-label="Close">✕</button>
      </div>
      <div style={{ color: C.dim, marginTop: 6, lineHeight: 1.5 }}>Pixel strips, bars and grids on the building: every pixel its own colour, on the show clock, sent to the controllers over Art-Net or sACN.</div>
      <div style={{ display: "flex", gap: 5, marginTop: 8 }} role="tablist">
        {[["layout", "1 Layout"], ["program", "2 Program"], ["patch", "3 Patch & output"]].map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} data-testid={`facade-tab-${k}`} style={{ ...btn(tab === k), flex: 1 }} onClick={() => { if (k !== "layout") tool.cancel(); setTab(k); }}>{label}</button>
        ))}
      </div>

      {tab === "layout" && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 5, marginTop: 8 }}>
            {FACADE_SHAPES.map((k) => (
              <button key={k.key} data-testid={`facade-add-${k.key}`} title={k.hint} onClick={(e) => { e.currentTarget.blur(); tool.start(k.key); }}
                style={{ ...btn(tool.drawing?.shape === k.key), padding: "7px 8px", textAlign: "left", lineHeight: 1.3 }}>
                <strong>＋ {k.label}</strong><br /><span style={{ color: C.dim, fontSize: 10 }}>{k.hint.split(":")[0]}</span>
              </button>
            ))}
          </div>
          <details style={{ marginTop: 6 }} open={!!tool.drawing}><summary style={{ ...sum, marginTop: 4 }}>NEW ELEMENTS</summary>
            <Num id="new-pitch" label="Pixel pitch" unit="mm" scale={1000} digits={0} value={st.pitchM} limits={L.pitchM} range={[0.01, 1]} step={0.005} low="dense" high="wide" onChange={(v) => tool.setPlacing({ pitchM: v, pitchVM: v })} />
            <Choice label="Pixel" value={st.pixel} options={PIXEL_TYPES.map((p) => ({ value: p.key, label: p.label }))} onChange={(pixel) => tool.setPlacing({ pixel })} />
            <Choice label="Looks" value={st.beam} options={BEAMS.map((b) => ({ value: b.key, label: b.key === "dot" ? "Out (dot)" : "At the wall (washer)" }))} onChange={(beam) => tool.setPlacing({ beam, cd: beam === "wash" ? 60 : 5 })} />
            <Num id="new-standoff" label="Gap to the wall" unit="mm" scale={1000} digits={0} value={st.standoffM} limits={L.standoffM} range={[0, 0.5]} step={0.005} onChange={(v) => tool.setPlacing({ standoffM: v })} />
            <Text id="new-group" label="Group" value={st.group} placeholder="e.g. North wall" onChange={(group) => tool.setPlacing({ group })} />
          </details>
          {tool.drawing && <DrawingHint tool={tool} />}
          {tool.error && <div style={{ marginTop: 8, color: C.warn }} data-testid="facade-error">{tool.error}</div>}

          <div style={head} data-testid="facade-totals">IN THIS PROJECT: {totals.elements} ELEMENTS · {fmt(totals.pixels)} PIXELS · {fmt(totals.channels)} CHANNELS</div>
          {totals.pixels > MAX_PIXELS && <div style={{ color: C.warn, marginTop: 4 }}>More than {fmt(MAX_PIXELS)} pixels: the last ones are not drawn. Use a wider pitch.</div>}
          <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 5, maxHeight: 170, overflowY: "auto" }}>
            {elements.map((e) => (
              <button key={e.id} data-testid={`facade-row-${e.id}`} onClick={() => tool.select(e.id === tool.selectedId ? null : e.id)}
                style={{ ...btn(e.id === tool.selectedId), textAlign: "left", display: "flex", justifyContent: "space-between", gap: 6 }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", opacity: e.on ? 1 : 0.5 }}>{e.shape === "grid" ? "▦" : "━"} {e.name}{e.group ? ` · ${e.group}` : ""}</span>
                <span style={{ color: C.dim, whiteSpace: "nowrap" }}>{fmt(tool.numbers(e).pixels)} px</span>
              </button>
            ))}
            {!elements.length && !tool.drawing && <span style={{ color: C.faint }}>No elements yet. Choose Line, Grid or Outline, then click the building.</span>}
          </div>
          {sel && <ElementSettings tool={tool} el={sel} />}
        </>
      )}

      {tab === "program" && (
        <>
          <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button style={btn(tool.playing)} data-testid="facade-play" aria-pressed={tool.playing} title="Runs the effects here without playing the show" onClick={() => tool.play()}>{tool.playing ? "❚❚ Stop preview" : "▶ Preview"}</button>
            <ImportButton tool={tool} />
            <span style={{ color: C.faint }}>{media.length} photo{media.length === 1 ? "" : "s"} / video{media.length === 1 ? "" : "s"}</span>
          </div>
          <div style={head}>ALWAYS (when no cue runs)</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 5 }}>
            {elements.map((e) => <button key={e.id} style={{ ...btn(e.id === tool.selectedId), padding: "2px 7px" }} onClick={() => tool.select(e.id)}>{e.name}</button>)}
          </div>
          {sel ? (
            <div style={card} data-testid="facade-content">
              <strong>{sel.name}</strong>
              <FxFields tool={tool} fx={sel.content} media={media} id="fx" flat={sel.shape === "line"} set={(content) => tool.update(sel.id, { content })} />
            </div>
          ) : <div style={{ color: C.faint, marginTop: 6 }}>{elements.length ? "Choose an element to set what it shows by itself." : "Lay out an element first (Layout)."}</div>}

          <div style={head}>CUES ({cues.length}) · on the show clock, over the elements' own content</div>
          {cues.map((c) => <CueCard key={c.id} tool={tool} cue={c} elements={elements} groups={groups} media={media} open={tool.selectedCueId === c.id} />)}
          <button style={{ ...btn(), marginTop: 6 }} data-testid="facade-add-cue" disabled={!elements.length} onClick={() => tool.addCue()}>＋ Cue at {tool.now().toFixed(1)} s</button>
          <div style={{ color: C.faint, marginTop: 6, lineHeight: 1.5 }}>A cue starts at its show time, fades in, runs and fades out. A later cue covers an earlier one. Cues play with the fountain and the music.</div>
        </>
      )}

      {tab === "patch" && <PatchTab tool={tool} el={sel} output={output} />}

      <div style={{ color: C.faint, marginTop: 10, lineHeight: 1.5 }}>Saved with the project. Shown here, in the Studio look and in AquaFlow Render.</div>
    </div>
  );
}
