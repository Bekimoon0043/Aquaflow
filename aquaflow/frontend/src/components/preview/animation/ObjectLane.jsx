/**
 * animation/ObjectLane.jsx — the show timeline's Objects lanes: one row per animated object, under the
 * Camera lane (modelled on camera/CameraLane.jsx).
 *
 * ObjectLaneRows      a diamond per key: click to select and jump there, drag to change its time
 *                     (it snaps like the patterns do: a tenth of a second, or the beats with Beat snap).
 * ObjectLaneControls  the strip above: + Key for the selected object, Auto key, and the selected key
 *                     (time, how it moves on, copy to the playhead, delete).
 * The tracks live in the engineering project (object_tracks), so they are saved with the project and
 * the .aquapkg; every edit is one step of the shared undo history.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import useEngineeringStore from "../../../store/engineeringStore";
import { EASES, normalizeObjectTracks } from "./objectTrack";
import { EASE_HINT, EASE_LABELS, OBJECT_ROW_HEIGHT, changeKey, copyKeyTo, dragKeyTime, laneRows, lanesHeight, moveKey, removeKey } from "./objectLaneModel";
import { activeAnimation, commitObjectTracks, readObjectTracks } from "./objectTrackStore";

export { OBJECT_ROW_HEIGHT, lanesHeight };
const C = { accent: "#ffb020", sel: "#ffffff", text: "#cde6f2", dim: "#6f8a9c", bg: "#0a1118", line: "#24405e" };

function useTracks() {
  const raw = useEngineeringStore((s) => s.objectTracks);
  return useMemo(() => normalizeObjectTracks(raw), [raw]);
}

/** Names of the animated objects: the project's site models; a group goes by the name the 3D editor shows. */
function useRows() {
  const tracks = useTracks();
  const models = useEngineeringStore((s) => s.siteModels);
  return useMemo(() => {
    const byId = new Map((models || []).map((m) => [String(m.id), m.name]));
    const graph = activeAnimation()?.graph || null;
    return laneRows(tracks, (id) => byId.get(id) || graph?.get(id)?.name || (id.startsWith("group") ? `Group ${id.replace(/^group-?/, "")}` : id));
  }, [tracks, models]);
}

/** How many animated objects the project has (the timeline keeps room for their rows). */
export function useObjectLaneCount() { return Object.keys(useTracks()).length; }

export function ObjectLaneRows({ zoom, labelWidth, scrollX, width, time, onSeek, snap, selected, onSelect, top = 0 }) {
  const rows = useRows();
  const [ghost, setGhost] = useState(null);
  const drag = useRef(null);
  const tAt = (clientX, el) => Math.max(0, (clientX - el.getBoundingClientRect().left - labelWidth) / zoom);
  const selectObject = (id) => {
    const editor = activeAnimation()?.editor;
    if (!editor?.graph.get(id)) return;
    editor.graph.select([id]);
    editor._repaintAll?.(); editor._updateGizmo?.(); editor._emit?.("selection");
  };
  if (!rows.length) {
    return (
      <div data-testid="object-lanes" aria-label="Object lanes" style={{ position: "absolute", top, left: 0, width, height: OBJECT_ROW_HEIGHT, background: C.bg, borderBottom: `1px solid ${C.line}` }}>
        <div style={{ position: "absolute", left: scrollX, width: labelWidth, height: "100%", display: "flex", alignItems: "center", gap: 6, paddingLeft: 8, boxSizing: "border-box", background: "#0b1a26", borderRight: `1px solid ${C.line}`, zIndex: 2, color: C.text, fontSize: 11 }}>
          <span aria-hidden style={{ color: C.accent }}>◆</span><strong>Objects</strong><span style={{ color: C.dim }}>no keys</span>
        </div>
        <span style={{ position: "absolute", left: scrollX + labelWidth + 10, top: 6, fontSize: 10, color: C.dim, whiteSpace: "nowrap" }}>In the 3D view (Edit), select a model or shape and press K: it gets a key here. Move the playhead, move the object, press K again.</span>
      </div>
    );
  }
  return (
    <div data-testid="object-lanes" aria-label="Object lanes" style={{ position: "absolute", top, left: 0, width, height: rows.length * OBJECT_ROW_HEIGHT }}>
      {rows.map((row, index) => {
        const keys = row.track.keys.map((k) => (ghost && ghost.nodeId === row.id && ghost.id === k.id ? { ...k, t: ghost.t } : k));
        return (
          <div key={row.id} data-testid="object-lane" data-node={row.id} aria-label={`Movement of ${row.name}`}
            style={{ position: "absolute", top: index * OBJECT_ROW_HEIGHT, left: 0, width, height: OBJECT_ROW_HEIGHT, background: C.bg, borderBottom: `1px solid ${C.line}` }}
            onPointerDown={(e) => { if (e.button !== 0 || e.target.closest("button,[data-lane-label]")) return; e.stopPropagation(); onSeek?.(tAt(e.clientX, e.currentTarget)); }}>
            <div data-lane-label title={`${row.name}: ${row.track.keys.length} key${row.track.keys.length === 1 ? "" : "s"}${row.track.alongPath ? ", faces the way it moves" : ""}\nClick: select it in the 3D view`}
              onClick={() => selectObject(row.id)}
              style={{ position: "absolute", left: scrollX, width: labelWidth, height: "100%", display: "flex", alignItems: "center", gap: 6, paddingLeft: 8, boxSizing: "border-box", background: "#0b1a26", borderRight: `1px solid ${C.line}`, zIndex: 2, color: C.text, fontSize: 11, cursor: "pointer", overflow: "hidden", whiteSpace: "nowrap" }}>
              <span aria-hidden style={{ color: C.accent }}>◆</span><strong style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{row.name}</strong>
              <span style={{ color: C.dim }}>{row.track.keys.length} key{row.track.keys.length === 1 ? "" : "s"}</span>
            </div>
            {keys.slice(1).map((k, i) => {
              const a = keys[i], jump = a.ease === "hold" || a.ease === "cut";
              return <div key={`seg-${k.id}`} style={{ position: "absolute", left: labelWidth + a.t * zoom, width: Math.max(0, (k.t - a.t) * zoom), top: OBJECT_ROW_HEIGHT / 2, borderTop: `2px ${jump ? "dashed" : "solid"} ${jump ? "#7c8fa0" : "#a8791f"}` }} />;
            })}
            {keys.map((k) => {
              const on = selected?.nodeId === row.id && selected?.id === k.id;
              const what = [k.position && "place", k.rotation && "turn", k.scale !== undefined && "size"].filter(Boolean).join(", ");
              return (
                <button key={k.id} type="button" data-testid="object-key" aria-label={`Key of ${row.name} at ${k.t.toFixed(2)} s`} aria-pressed={on}
                  title={`${row.name} · ${k.t.toFixed(2)} s · ${what} · ${EASE_LABELS[k.ease] || k.ease}\nClick: select and jump · drag: change its time`}
                  style={{ position: "absolute", left: labelWidth + k.t * zoom - 5, top: OBJECT_ROW_HEIGHT / 2 - 5, width: 10, height: 10, minWidth: 0, minHeight: 0, padding: 0, margin: 0, borderRadius: 0, boxShadow: "none", boxSizing: "border-box",
                    border: `1px solid ${on ? C.sel : "#5a3f0c"}`, transform: "rotate(45deg)", background: on ? C.sel : C.accent, cursor: "ew-resize", zIndex: 1 }}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    onSelect?.({ nodeId: row.id, id: k.id });
                    drag.current = { nodeId: row.id, id: k.id, x: e.clientX, t: k.t, moved: false };
                  }}
                  onPointerMove={(e) => {
                    const d = drag.current; if (!d) return;
                    if (Math.abs(e.clientX - d.x) > 2) d.moved = true;
                    if (d.moved) setGhost({ nodeId: d.nodeId, id: d.id, t: dragKeyTime(d.t, e.clientX - d.x, zoom, snap) });
                  }}
                  onPointerUp={() => {
                    const d = drag.current; drag.current = null;
                    if (!d) return;
                    if (d.moved && ghost) commitObjectTracks(moveKey(readObjectTracks(), d.nodeId, d.id, ghost.t), "Move key");
                    else onSeek?.(d.t);
                    setGhost(null);
                  }}
                  onPointerCancel={() => { drag.current = null; setGhost(null); }} />
              );
            })}
            <div style={{ position: "absolute", left: labelWidth + time * zoom, top: 0, height: "100%", borderLeft: "1px solid #ff5d73", pointerEvents: "none" }} />
          </div>
        );
      })}
    </div>
  );
}

const btn = (on, color = C.accent) => ({ background: on ? "#33260a" : "#0b1a26", color: on ? color : C.text, border: `1px solid ${on ? color : C.line}`, borderRadius: 3, padding: "0 8px", height: 24, minHeight: 0, margin: 0, fontSize: 11, whiteSpace: "nowrap", cursor: "pointer" });
const field = { background: "#07111a", color: C.text, border: `1px solid ${C.line}`, borderRadius: 3, fontSize: 11, padding: "2px 4px", width: "auto", minWidth: 0, height: 24, minHeight: 0, margin: 0, boxSizing: "border-box" };
const inline = { display: "inline-flex", alignItems: "center", gap: 4, margin: 0, whiteSpace: "nowrap", color: C.text, fontSize: 11, fontWeight: 400, textTransform: "none", letterSpacing: 0 };

/** Re-render when the open 3D editor's animation (selection, auto key) changes. */
function useAnimationTick() {
  const [, setTick] = useState(0);
  useEffect(() => {
    let off = null, offEditor = null, seen = null;
    const hook = () => {
      const a = activeAnimation();
      if (a === seen) return;
      off?.(); offEditor?.(); seen = a;
      off = a ? a.subscribe(() => setTick((n) => n + 1)) : null;
      offEditor = a ? a.editor.subscribe((reason) => { if (reason === "selection" || reason === "structure") setTick((n) => n + 1); }) : null;
      setTick((n) => n + 1);
    };
    hook();
    const timer = setInterval(hook, 500);     // a 3D view opened or closed
    return () => { clearInterval(timer); off?.(); offEditor?.(); };
  }, []);
}

export function ObjectLaneControls({ time, onSeek, selected, onSelect }) {
  const tracks = useTracks();
  const rows = useRows();
  useAnimationTick();
  const [note, setNote] = useState("");
  const animation = activeAnimation();
  const row = selected ? rows.find((r) => r.id === selected.nodeId) : null;
  const key = row ? row.track.keys.find((k) => k.id === selected.id) || null : null;
  useEffect(() => { if (selected && !key) onSelect?.(null); }, [selected, key, onSelect]);

  const picked = animation ? animation.graph.selected().filter((id) => animation.canAnimate(id).ok) : [];
  const addKey = () => {
    if (!animation) { setNote("Open the 3D view in Edit mode, select a model or shape, then press + Key."); return; }
    if (!picked.length) { setNote("Select a model, a shape or a group of them in the 3D view first."); return; }
    const ids = animation.addKey(picked);
    const t = animation.time(), id = ids[0], k = id && animation.trackOf(id)?.keys.find((x) => Math.abs(x.t - t) <= 0.05);
    if (k) onSelect?.({ nodeId: id, id: k.id });
    setNote(`Key at ${t.toFixed(2)} s for ${ids.length === 1 ? (animation.graph.get(id)?.name || "the object") : `${ids.length} objects`}.`);
  };
  const write = (next, label) => commitObjectTracks(next, label);

  return (
    <div className="sp-object-strip" aria-label="Object movement" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, padding: "4px 8px", background: "#0c0f12", borderBottom: `1px solid ${C.line}`, color: C.text, fontSize: 11 }}>
      <strong style={{ color: C.accent }}>◆ OBJECTS</strong>
      <button type="button" style={btn(false, "#00dca0")} onClick={addKey} title="Store where the selected object stands now as a key at the playhead (K in the 3D view). A key already there is replaced.">+ Key</button>
      {animation && <button type="button" aria-pressed={animation.autoKey} style={btn(animation.autoKey)} onClick={() => animation.setAutoKey(!animation.autoKey)}
        title="On: moving an object that already has keys writes a key at the playhead by itself. Off: press K to keep a move.">Auto key</button>}
      <span style={{ color: C.dim }}>{Object.keys(tracks).length ? `${Object.keys(tracks).length} moving object${Object.keys(tracks).length === 1 ? "" : "s"}` : "nothing moves yet"}</span>
      {note && <span role="status" style={{ color: C.dim }}>{note}</span>}
      {!key && <div style={{ flexBasis: "100%", height: 30, boxSizing: "border-box", display: "flex", alignItems: "center", paddingTop: 4, borderTop: `1px dashed ${C.line}`, color: C.dim }}>Click a ◆ key in an object's row to edit it. Drag it to change its time.</div>}
      {key && (
        <div aria-label="Object key" style={{ flexBasis: "100%", height: 30, boxSizing: "border-box", display: "flex", flexWrap: "nowrap", overflow: "hidden", alignItems: "center", gap: 6, paddingTop: 4, borderTop: `1px dashed ${C.line}` }}>
          <span style={{ color: C.accent }}>◆ {row.name}</span>
          <label style={inline}>Time <input aria-label="Object key time (s)" type="number" min="0" step="0.05" value={Number(key.t.toFixed(3))} style={{ ...field, width: 64 }}
            onChange={(e) => { const t = Number(e.target.value); if (Number.isFinite(t) && e.target.value !== "") write(moveKey(readObjectTracks(), row.id, key.id, t), "Move key"); }} /> s</label>
          <label style={inline} title={EASE_HINT}>Then <select aria-label="Object key ease" value={key.ease} style={field} onChange={(e) => write(changeKey(readObjectTracks(), row.id, key.id, { ease: e.target.value }), "Change key")}>
            {EASES.map((x) => <option key={x} value={x}>{EASE_LABELS[x]}</option>)}
          </select></label>
          <span style={{ color: C.dim }}>{[key.position && "place", key.rotation && "turn", key.scale !== undefined && "size"].filter(Boolean).join(" · ")}</span>
          <button type="button" style={btn(false)} title="Put a copy of this key at the playhead (the object comes back to this pose there)"
            onClick={() => { const r = copyKeyTo(readObjectTracks(), row.id, key.id, time); if (r.id && write(r.tracks, "Copy key")) onSelect?.({ nodeId: row.id, id: r.id }); else setNote("Move the playhead away from this key first."); }}>Copy to playhead</button>
          <button type="button" style={btn(false)} onClick={() => onSeek?.(key.t)}>Go to key</button>
          <button type="button" style={btn(false, "#ff6677")} onClick={() => { write(removeKey(readObjectTracks(), row.id, key.id), "Delete key"); onSelect?.(null); }}>Delete</button>
        </div>
      )}
    </div>
  );
}
