/**
 * animation/AnimationSection.jsx — the Inspector's Movement block for one selected object.
 *
 *   Movement         Add key (K) at the playhead, Auto key, the object's keys (click one to jump there),
 *                    what the key at the playhead holds (place / turn / size), how it moves on, delete,
 *                    "Face the way it moves" with a turn, Remove movement.
 *   Model animation  for a model file that brings clips (a walking figure, a flag): which clip, play,
 *                    loop, speed, start (animation/modelClips.js; stored in the node's props.clip).
 */
import { useEffect, useState } from "react";
import { NODE_TYPES } from "../editor/sceneGraph";
import { EASES, objectKeyAt, trackChannels } from "./objectTrack";
import { EASE_HINT, EASE_LABELS, changeKey, neighbourKey, removeKey } from "./objectLaneModel";
import { clipProps, normalizeClip } from "./modelClips";

const MONO = "monospace";
const C = { line: "#0a2030", dim: "#334455", text: "#8ea4b8", bright: "#cfe0f0", accent: "#ffb020", ok: "#3ddc84" };
const label = { color: C.dim, fontSize: 9, letterSpacing: "0.06em", textTransform: "uppercase", marginBottom: 5, fontFamily: MONO };
const small = { color: C.dim, fontSize: 9, fontFamily: MONO, lineHeight: 1.45 };
const box = { boxSizing: "border-box", padding: "2px 4px", background: "#010409", border: `1px solid ${C.line}`, borderRadius: 3, color: C.bright, fontSize: 10, fontFamily: MONO, outline: "none" };
const btn = (on, color = C.accent) => ({ padding: "3px 8px", fontSize: 10, cursor: "pointer", borderRadius: 3, background: on ? `${color}22` : "transparent", color: on ? color : C.text, border: `1px solid ${on ? `${color}66` : C.line}`, fontFamily: MONO });

/** A number typed in full, written on Enter or when the field is left. */
function Num({ name, value, onCommit, title, width = 52 }) {
  const [text, setText] = useState(null);
  return (
    <input aria-label={name} title={title} value={text ?? Math.round(value * 1000) / 1000} style={{ ...box, width }}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => { if (text !== null) { const v = parseFloat(text); if (Number.isFinite(v)) onCommit(v); setText(null); } }}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setText(null); }} />
  );
}

/** Re-render with the animation (keys, auto key, the pose at a new time) and when the playhead moves. */
function useAnimation(animation) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!animation) return undefined;
    const bump = () => setTick((n) => n + 1);
    const off = animation.subscribe(bump);
    let last = animation.time();
    const timer = setInterval(() => { const t = animation.time(); if (t !== last) { last = t; bump(); } }, 150);
    return () => { off(); clearInterval(timer); };
  }, [animation]);
}

export default function AnimationSection({ editor, node }) {
  const animation = editor?.animation || null;
  useAnimation(animation);
  if (!animation || !node) return null;
  const can = animation.canAnimate(node.id);
  const isModel = node.type === NODE_TYPES.MODEL;
  if (!can.ok && !can.why) return null;
  return (
    <>
      <Movement animation={animation} node={node} can={can} />
      {isModel && node.props?.assetId && <ClipSection editor={editor} node={node} />}
    </>
  );
}

function Movement({ animation, node, can }) {
  const id = node.id, track = animation.trackOf(id), t = animation.time();
  const keys = track?.keys || [], here = track ? objectKeyAt(track, t) : null;
  const has = trackChannels(track);
  if (!can.ok) {
    return <div style={{ marginBottom: 8 }} data-testid="movement-section"><div style={label}>Movement</div><div style={small}>{can.why}</div></div>;
  }
  const write = (next, text) => animation.commit(next, text);
  const jump = (key) => key && animation.seek(key.t);
  const chip = (channel, text, hint) => {
    const on = here ? here[channel] !== undefined : false;
    return (
      <button key={channel} data-testid={`key-channel-${channel}`} aria-pressed={on} disabled={!here} title={hint}
        onClick={() => animation.setKeyChannel(id, channel, !on)} style={{ ...btn(on, C.ok), opacity: here ? 1 : 0.5 }}>{on ? "◆" : "◇"} {text}</button>
    );
  };
  return (
    <div style={{ marginBottom: 8 }} data-testid="movement-section">
      <div style={label}>Movement</div>
      <div style={{ display: "flex", gap: 4, alignItems: "center", marginBottom: 4 }}>
        <button data-testid="add-key" onClick={() => animation.addKey([id])} style={{ ...btn(true), flex: 1 }}
          title="Store where this object stands now (place and turn) as a key at the playhead. Shortcut: K. A key already there is replaced.">
          ◆ {here ? "Update key" : "Add key"} at {t.toFixed(2)} s
        </button>
        <label style={{ ...small, color: animation.autoKey ? C.accent : C.dim, display: "flex", alignItems: "center", gap: 3, cursor: "pointer" }}
          title="On: when you move an object that already has keys, a key is written at the playhead by itself. Off: press K to keep a move.">
          <input type="checkbox" aria-label="Auto key" checked={animation.autoKey} onChange={(e) => animation.setAutoKey(e.target.checked)} style={{ margin: 0 }} />
          auto key
        </label>
      </div>
      {!keys.length && <div style={small}>A key stores where the object stands at the playhead. Add one, move the playhead in the show timeline, move the object and add another: it travels between them when the show plays.</div>}
      {keys.length > 0 && (
        <>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 3, alignItems: "center", marginBottom: 4 }} data-testid="key-list">
            <button title="Previous key" disabled={!neighbourKey(track, t, -1)} onClick={() => jump(neighbourKey(track, t, -1))} style={btn(false)}>◀</button>
            {keys.slice(0, 24).map((k) => (
              <button key={k.id} data-testid="key-chip" title={`Jump to ${k.t.toFixed(2)} s · ${EASE_LABELS[k.ease]}`} onClick={() => jump(k)} style={btn(here?.id === k.id)}>{Number(k.t.toFixed(2))}</button>
            ))}
            {keys.length > 24 && <span style={small}>+{keys.length - 24}</span>}
            <button title="Next key" disabled={!neighbourKey(track, t, 1)} onClick={() => jump(neighbourKey(track, t, 1))} style={btn(false)}>▶</button>
          </div>
          <div style={{ ...small, marginBottom: 3 }}>{here ? `The key at ${here.t.toFixed(2)} s holds:` : keys.length === 1 ? "One key: the object stands there. Move the playhead and add another to make it travel." : "Between keys. Click a time above to jump to a key."}</div>
          <div style={{ display: "flex", gap: 3, marginBottom: 4 }}>
            {chip("position", "Place", "The key holds where the object stands. Click to take the place off this key (or put it on).")}
            {chip("rotation", "Turn", "The key holds how the object is turned. Click to take the turn off this key (or put it on).")}
            {chip("scale", "Size", "The key holds the object's scale, so it can grow or shrink between keys. Click to put the size on this key (or take it off).")}
          </div>
          {here && (
            <div style={{ display: "flex", gap: 4, alignItems: "center", marginBottom: 4 }}>
              <label style={{ ...small, color: C.text, display: "flex", alignItems: "center", gap: 4, flex: 1 }} title={EASE_HINT}>then
                <select aria-label="Key ease" value={here.ease} onChange={(e) => write(changeKey(animation.tracks(), id, here.id, { ease: e.target.value }), "Change key")} style={{ ...box, flex: 1 }}>
                  {EASES.map((x) => <option key={x} value={x}>{EASE_LABELS[x]}</option>)}
                </select>
              </label>
              <button data-testid="delete-key" title="Delete the key at the playhead" onClick={() => write(removeKey(animation.tracks(), id, here.id), "Delete key")} style={btn(false, "#ff5c6c")}>Delete key</button>
            </div>
          )}
          {has.position && keys.filter((k) => k.position).length > 1 && (
            <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 4 }}>
              <label style={{ ...small, color: C.text, display: "flex", alignItems: "center", gap: 3, cursor: "pointer", flex: 1 }}
                title="The object turns to look where it is going, like a boat, a car or someone walking. Its own turn about the up axis is replaced.">
                <input type="checkbox" aria-label="Face the way it moves" checked={!!track.alongPath} onChange={(e) => animation.setTrackOptions(id, { alongPath: e.target.checked })} style={{ margin: 0 }} />
                face the way it moves
              </label>
              {track.alongPath && <label style={{ ...small, color: C.text, display: "flex", alignItems: "center", gap: 3 }} title="Extra turn in degrees, for a model whose front is not the side that should lead (90 or 180 are usual)">
                turn <Num name="Turn offset" value={track.turnDeg || 0} onCommit={(v) => animation.setTrackOptions(id, { turnDeg: v })} width={44} />°
              </label>}
            </div>
          )}
          {animation.offTrack(id) && <div data-testid="off-track" style={{ ...small, color: C.accent, marginBottom: 4 }}>Moved, not keyed: press K (or Update key) to keep it. It goes back to its path when the time changes.</div>}
          <button data-testid="clear-movement" onClick={() => animation.clear([id])} title="Delete every key of this object: it stays where it stands now" style={{ ...btn(false), width: "100%" }}>Remove movement</button>
        </>
      )}
    </div>
  );
}

/** The clips a model file brings: listed once the model is loaded. */
function ClipSection({ editor, node }) {
  const layer = editor._viewportSource?.modelLayer?.() || null;
  const [clips, setClips] = useState(() => layer?.clipsOf(node.id) || []);
  useEffect(() => {
    let alive = true, tries = 0;
    const read = () => {
      if (!alive) return;
      const list = layer?.clipsOf(node.id) || [];
      setClips((old) => (old.length === list.length && old.every((c, i) => c.name === list[i].name) ? old : list));
      if (!list.length && tries++ < 20) setTimeout(read, 300);          // the model file is still loading
    };
    read();
    return () => { alive = false; };
  }, [layer, node.id, node.props?.assetId]);
  if (!clips.length) return null;
  const state = normalizeClip(node.props?.clip, clips.map((c) => c.name));
  const current = clips.find((c) => c.name === state.name) || clips[0];
  // The first clip of the file is the default: it is stored without its name, so an untouched model keeps no setting.
  const set = (patch) => { const next = { ...state, ...patch }; if (next.name === clips[0].name) next.name = ""; editor.setNodeProps(node.id, { clip: clipProps(next) }, "clip"); };
  const tick = (key, text, hint) => (
    <label style={{ ...small, color: C.text, display: "flex", alignItems: "center", gap: 3, cursor: "pointer" }} title={hint}>
      <input type="checkbox" aria-label={text} checked={state[key]} onChange={(e) => set({ [key]: e.target.checked })} style={{ margin: 0 }} />{text}
    </label>
  );
  return (
    <div style={{ marginBottom: 8 }} data-testid="clip-section">
      <div style={label}>Model animation</div>
      <div style={{ display: "flex", gap: 4, alignItems: "center", marginBottom: 4 }}>
        <select aria-label="Clip" value={current.name} onChange={(e) => set({ name: e.target.value })} style={{ ...box, flex: 1, minWidth: 0 }} title="The animation this model file brings along">
          {clips.map((c) => <option key={c.name} value={c.name}>{c.name || "Animation"} · {c.duration.toFixed(1)} s</option>)}
        </select>
        {tick("play", "play", "Off: the model stands as it was modelled")}
        {tick("loop", "loop", "On: over and over. Off: once, then it stays on the last frame")}
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <label style={{ ...small, color: C.text, display: "flex", alignItems: "center", gap: 3 }} title="1 = as made, 2 = twice as fast, 0.5 = half speed, a negative number plays it backwards">
          speed <Num name="Clip speed" value={state.speed} onCommit={(v) => set({ speed: v })} width={40} />×
        </label>
        <label style={{ ...small, color: C.text, display: "flex", alignItems: "center", gap: 3 }} title="Show time at which the clip starts. For a looping clip it shifts the step, so copies of one figure do not move alike.">
          starts at <Num name="Clip start" value={state.offset} onCommit={(v) => set({ offset: v })} width={44} />s
        </label>
      </div>
      <div style={{ ...small, marginTop: 3 }}>Plays with the show time, in the 3D view and in films.</div>
    </div>
  );
}
