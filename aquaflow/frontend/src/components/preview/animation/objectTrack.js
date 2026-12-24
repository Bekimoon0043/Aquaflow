/**
 * animation/objectTrack.js — keyframed movement of a placed object (a model, a shape or a group).
 *
 * Pure: plain numbers and {x,y,z} objects, no three.js, no DOM, no store. Metres, degrees and seconds
 * of SHOW time; the same sampler serves the 3D view, the Studio look, the film bake and AquaFlow Render.
 * Modelled on camera/cameraTrack.js (same eases, same smooth path).
 *
 * A track is { keys: [{ id, t, ease, position?, rotation?, scale? }], alongPath, turnDeg }.
 *   position  {x, y, z} in metres, in the frame of the object's parent (the world for an object that is in no group)
 *   rotation  {x, y, z} in degrees, the same Euler turn the scene graph uses (about X, then Y, then Z)
 *   scale     one number, or {x, y, z}
 * Any of the three may be absent on a key: a channel is animated through the keys that carry it and is
 * left alone (the object's own value) when no key carries it. Before the first key and after the last
 * the object holds that key's value.
 *   - positions follow a centripetal Catmull-Rom path through the keys (no overshoot loops);
 *   - rotations turn the short way round (350° to 10° is a 20° turn);
 *   - each segment is timed by the OUTGOING key's ease: smooth / linear / easeIn / easeOut / hold / cut.
 * alongPath: the object turns about its up axis to face the way it travels (boats, vehicles, people
 * walking); turnDeg is added for a model whose front is not its +Z side.
 *
 * The project keeps the tracks in engineering.object_tracks: { [node id]: track } (see objectTracks below).
 */

export const EASES = ["smooth", "linear", "easeIn", "easeOut", "hold", "cut"];
export const CHANNELS = ["position", "rotation", "scale"];
const SAME_T = 1e-3;
const D2R = Math.PI / 180, R2D = 180 / Math.PI;

const r6 = (v) => Math.round(v * 1e6) / 1e6;        // key positions set aside keep no float noise
const lerp = (a, b, u) => a + (b - a) * u;
const lerpV = (a, b, u) => ({ x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), z: lerp(a.z, b.z, u) });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const vec = (v) => {
  if (!v || typeof v !== "object") return null;
  const x = Number(v.x ?? 0), y = Number(v.y ?? 0), z = Number(v.z ?? 0);
  return Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z) ? { x, y, z } : null;
};
/** A scale as stored: one number while all sides agree, else {x, y, z}; null when it is not a size. */
function scaleOf(s) {
  const one = (v) => { const n = Number(v); return Number.isFinite(n) && n !== 0 ? n : null; };
  if (s && typeof s === "object") {
    const x = one(s.x ?? 1), y = one(s.y ?? 1), z = one(s.z ?? 1);
    if (x === null || y === null || z === null) return null;
    return x === y && y === z ? x : { x, y, z };
  }
  return s === undefined || s === null || s === "" ? null : one(s);
}
const scaleVec = (s) => (typeof s === "object" && s ? { x: s.x, y: s.y, z: s.z } : { x: s, y: s, z: s });

let idSeq = 0;
const newId = () => `ok-${Date.now().toString(36)}-${(idSeq++).toString(36)}`;

function normalizeKey(k) {
  if (!k || typeof k !== "object") return null;
  const t = Number(k.t);
  if (!Number.isFinite(t) || t < 0) return null;
  const out = { id: k.id ? String(k.id) : newId(), t, ease: EASES.includes(k.ease) ? k.ease : "smooth" };
  const position = vec(k.position), rotation = vec(k.rotation), scale = scaleOf(k.scale);
  if (position) out.position = position;
  if (rotation) out.rotation = rotation;
  if (scale !== null) out.scale = scale;
  return position || rotation || scale !== null ? out : null;
}

/** Sorted, valid keys with unique ids; of two keys at the same time the last one stays. */
export function normalizeObjectTrack(track) {
  const raw = Array.isArray(track?.keys) ? track.keys : [];
  const keys = [], ids = new Set();
  for (const k of raw.map(normalizeKey).filter(Boolean)) {
    if (ids.has(k.id)) k.id = newId();
    ids.add(k.id);
    const same = keys.findIndex((o) => Math.abs(o.t - k.t) <= SAME_T);
    if (same >= 0) keys[same] = k; else keys.push(k);
  }
  keys.sort((a, b) => a.t - b.t);
  const turn = Number(track?.turnDeg);
  return { keys, alongPath: track?.alongPath === true, turnDeg: Number.isFinite(turn) ? turn : 0 };
}

/** The project's tracks: { [node id]: track }, tracks without keys left out. Anything else reads as none. */
export function normalizeObjectTracks(tracks) {
  const out = {};
  if (!tracks || typeof tracks !== "object" || Array.isArray(tracks)) return out;
  for (const [id, track] of Object.entries(tracks)) {
    const n = normalizeObjectTrack(track);
    if (n.keys.length) out[id] = n;
  }
  return out;
}

/** Which of position / rotation / scale the track animates. */
export function trackChannels(track) {
  const keys = Array.isArray(track?.keys) ? track.keys : [];
  return { position: keys.some((k) => k.position), rotation: keys.some((k) => k.rotation), scale: keys.some((k) => k.scale !== undefined && k.scale !== null) };
}

/** Time of the last key of any track (0 when there is none). */
export function tracksEnd(tracks) {
  let end = 0;
  for (const track of Object.values(tracks || {})) for (const k of track?.keys || []) if (Number(k.t) > end) end = Number(k.t);
  return end;
}

// ── editing ─────────────────────────────────────────────────────────────────

/** Add a key; a key already at that time is replaced (it keeps its id and its ease unless the new key names one). */
export function addObjectKey(track, key) {
  const base = normalizeObjectTrack(track);
  const here = base.keys.find((o) => Math.abs(o.t - Number(key?.t)) <= SAME_T);
  const k = normalizeKey({ ...key, id: key?.id || here?.id, ease: key?.ease || here?.ease });
  if (!k) return base;
  return normalizeObjectTrack({ ...base, keys: [...base.keys.filter((o) => Math.abs(o.t - k.t) > SAME_T && o.id !== k.id), k] });
}

/** Change fields of a key. A channel set to null is taken off the key; a key left without a channel is removed. */
export function updateObjectKey(track, id, patch = {}) {
  const base = normalizeObjectTrack(track);
  return normalizeObjectTrack({ ...base, keys: base.keys.map((k) => {
    if (k.id !== id) return k;
    const next = { ...k, ...patch, id };
    for (const c of CHANNELS) if (patch[c] === null) delete next[c];
    return next;
  }) });
}

export function removeObjectKey(track, id) {
  const base = normalizeObjectTrack(track);
  return normalizeObjectTrack({ ...base, keys: base.keys.filter((k) => k.id !== id) });
}

/** Move a key in time; a key already at the new time is replaced. */
export function moveObjectKey(track, id, t) {
  const base = normalizeObjectTrack(track);
  const key = base.keys.find((k) => k.id === id);
  if (!key || !Number.isFinite(Number(t))) return base;
  const nt = Math.max(0, Number(t));
  return normalizeObjectTrack({ ...base, keys: [...base.keys.filter((k) => k.id !== id && Math.abs(k.t - nt) > SAME_T), { ...key, t: nt }] });
}

/** A copy of a key at another time (a new id); returns { track, id } with the copy's id, or id null. */
export function copyObjectKey(track, id, t) {
  const base = normalizeObjectTrack(track);
  const key = base.keys.find((k) => k.id === id);
  if (!key || !Number.isFinite(Number(t))) return { track: base, id: null };
  const copy = { ...structuredCloneKey(key), id: newId(), t: Math.max(0, Number(t)) };
  const next = normalizeObjectTrack({ ...base, keys: [...base.keys.filter((k) => Math.abs(k.t - copy.t) > SAME_T), copy] });
  return { track: next, id: next.keys.some((k) => k.id === copy.id) ? copy.id : null };
}
const structuredCloneKey = (k) => JSON.parse(JSON.stringify(k));

export function objectKeyAt(track, t, tol = 0.05) {
  let best = null;
  for (const k of track?.keys || []) {
    const d = Math.abs(k.t - t);
    if (d <= tol && (!best || d < Math.abs(best.t - t))) best = k;
  }
  return best;
}

/** The same track with every key position moved by `offset` (a copy of an object stands beside it). */
export function shiftObjectTrack(track, offset = {}) {
  const base = normalizeObjectTrack(track);
  const dx = Number(offset.x) || 0, dy = Number(offset.y) || 0, dz = Number(offset.z) || 0;
  return { ...base, keys: base.keys.map((k) => ({ ...structuredCloneKey(k), id: newId(), ...(k.position ? { position: { x: r6(k.position.x + dx), y: r6(k.position.y + dy), z: r6(k.position.z + dz) } } : {}) })) };
}

/**
 * A key holding an object's pose. `transform` = { position, rotation, scale } as the scene graph keeps it;
 * `channels` = which of them go on the key (default: position and rotation).
 */
export function poseKey(transform, t, { channels = ["position", "rotation"], ease, id } = {}) {
  const key = { t: Math.max(0, Number(t) || 0) };
  if (id) key.id = id;
  if (ease) key.ease = ease;
  if (channels.includes("position") && transform?.position) key.position = { ...transform.position };
  if (channels.includes("rotation") && transform?.rotation) key.rotation = { ...transform.rotation };
  if (channels.includes("scale") && transform?.scale !== undefined) key.scale = typeof transform.scale === "object" && transform.scale ? { ...transform.scale } : transform.scale;
  return key;
}

// ── turning: Euler (about X, then Y, then Z; degrees) ⇄ quaternion ──────────

/** Quaternion [x, y, z, w] of the scene graph's turn R = Rz · Ry · Rx. */
export function quatOfEuler(r) {
  const hx = (r.x || 0) * D2R / 2, hy = (r.y || 0) * D2R / 2, hz = (r.z || 0) * D2R / 2;
  const cx = Math.cos(hx), sx = Math.sin(hx), cy = Math.cos(hy), sy = Math.sin(hy), cz = Math.cos(hz), sz = Math.sin(hz);
  return [
    sx * cy * cz - cx * sy * sz,
    cx * sy * cz + sx * cy * sz,
    cx * cy * sz - sx * sy * cz,
    cx * cy * cz + sx * sy * sz,
  ];
}

/** Euler {x, y, z} in degrees (the upright spelling) of a unit quaternion [x, y, z, w]. */
export function eulerOfQuat(q) {
  const [x, y, z, w] = q;
  const r00 = 1 - 2 * (y * y + z * z), r10 = 2 * (x * y + z * w), r20 = 2 * (x * z - y * w);
  const r11 = 1 - 2 * (x * x + z * z), r21 = 2 * (y * z + x * w);
  const r12 = 2 * (y * z - x * w), r22 = 1 - 2 * (x * x + y * y);
  const ey = Math.asin(Math.max(-1, Math.min(1, -r20))), cy = Math.cos(ey);
  let ex = Math.abs(cy) > 1e-6 ? Math.atan2(r21, r22) : Math.atan2(-r12, r11);
  let ez = Math.abs(cy) > 1e-6 ? Math.atan2(r10, r00) : 0;
  let yy = ey;
  // One turn has two spellings (215° about Y reads as -35° with X and Z at 180°): take the upright one.
  if (Math.abs(ex) + Math.abs(ez) > Math.PI + 1e-6) {
    const back = (a) => (a > 0 ? a - Math.PI : a + Math.PI);
    ex = back(ex); ez = back(ez); yy = back(-ey);
  }
  return { x: ex * R2D + 0, y: yy * R2D + 0, z: ez * R2D + 0 };
}

function slerp(a, b, u) {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = dot < 0 ? -1 : 1;                                    // the short way round
  dot = Math.min(1, Math.abs(dot));
  let ka = 1 - u, kb = u;
  if (dot < 1 - 1e-9) {
    const th = Math.acos(dot), st = Math.sin(th);
    ka = Math.sin((1 - u) * th) / st; kb = Math.sin(u * th) / st;
  }
  const q = [ka * a[0] + s * kb * b[0], ka * a[1] + s * kb * b[1], ka * a[2] + s * kb * b[2], ka * a[3] + s * kb * b[3]];
  const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
}

/** The angle nearest to `ref` that is the same turn as `deg`. */
const near = (deg, ref) => deg + 360 * Math.round((ref - deg) / 360);
/** The shortest signed step from angle a to angle b (degrees). */
const step = (a, b) => { const d = ((b - a) % 360 + 540) % 360 - 180; return d === -180 ? 180 : d; };

// ── interpolation ───────────────────────────────────────────────────────────

/** Centripetal Catmull-Rom (Barry–Goldman) between p1 and p2, u in [0,1]. */
function catmullRom(p0, p1, p2, p3, u) {
  const knot = (a, b) => Math.max(Math.sqrt(dist(a, b)), 1e-4);
  const t0 = 0, t1 = t0 + knot(p0, p1), t2 = t1 + knot(p1, p2), t3 = t2 + knot(p2, p3);
  const t = lerp(t1, t2, u);
  const mix = (a, b, ta, tb) => lerpV(a, b, (t - ta) / (tb - ta));
  const a1 = mix(p0, p1, t0, t1), a2 = mix(p1, p2, t1, t2), a3 = mix(p2, p3, t2, t3);
  const b1 = mix(a1, a2, t0, t2), b2 = mix(a2, a3, t1, t3);
  return mix(b1, b2, t1, t2);
}
const reflect = (a, b) => ({ x: 2 * a.x - b.x, y: 2 * a.y - b.y, z: 2 * a.z - b.z });
// A hold or a cut ends a move: keys across it must not bend the next or the previous one.
const breaksAt = (keys, i) => keys[i] && (keys[i].ease === "cut" || keys[i].ease === "hold");

function splineAt(keys, i, u) {
  const p1 = keys[i].v, p2 = keys[i + 1].v;
  if (dist(p1, p2) < 1e-9) return { ...p1 };
  const p0 = i > 0 && !breaksAt(keys, i - 1) ? keys[i - 1].v : reflect(p1, p2);
  const p3 = i + 2 < keys.length && !breaksAt(keys, i + 1) ? keys[i + 2].v : reflect(p2, p1);
  return catmullRom(p0, p1, p2, p3, u);
}

const smoothstep = (u) => u * u * (3 - 2 * u);
// Cubic halves of smoothstep rescaled so the speed matches the linear middle at the join.
const easeInHalf = (u) => u * u * (2 - u);
const easeOutHalf = (u) => u * (1 + u - u * u);

function easedU(keys, i, u) {
  const ease = keys[i].ease;
  if (ease === "hold" || ease === "cut") return 0;
  if (ease === "linear") return u;
  if (ease === "easeIn") return u * u;
  if (ease === "easeOut") return 1 - (1 - u) * (1 - u);
  // smooth: ease only where a run of smooth keys starts and ends; constant speed through the keys between.
  const startsRun = i === 0 || keys[i - 1].ease !== "smooth";
  const endsRun = i + 1 >= keys.length - 1 || keys[i + 1].ease !== "smooth";
  if (startsRun && endsRun) return smoothstep(u);
  if (startsRun) return easeInHalf(u);
  if (endsRun) return easeOutHalf(u);
  return u;
}

/** Where time t falls among a channel's keys: { i, e } = segment and eased share, or { at } = on one key. */
function locate(keys, time) {
  const last = keys.length - 1;
  if (last === 0 || time <= keys[0].t) return { at: 0 };
  if (time >= keys[last].t) return { at: last };
  let i = 0;
  while (i < last - 1 && time >= keys[i + 1].t) i += 1;
  const span = keys[i + 1].t - keys[i].t;
  const u = span > 0 ? Math.min(1, Math.max(0, (time - keys[i].t) / span)) : 1;
  const e = easedU(keys, i, u);
  return e <= 0 ? { at: i, i } : { i, e };
}

const compiled = new WeakMap();
/**
 * A track prepared for sampling (the keys of each channel on their own, turns as quaternions). Kept per
 * track object, so sampling the same stored track every frame does this once.
 */
export function compileObjectTrack(track) {
  if (track && typeof track === "object") { const hit = compiled.get(track); if (hit) return hit; }
  const n = normalizeObjectTrack(track);
  const of = (channel, value) => n.keys.filter((k) => k[channel] !== undefined).map((k) => ({ t: k.t, ease: k.ease, v: value(k[channel]) }));
  const out = {
    position: of("position", (p) => p),
    rotation: of("rotation", (r) => ({ e: r, q: quatOfEuler(r) })),
    scale: of("scale", scaleVec),
    alongPath: n.alongPath, turnDeg: n.turnDeg, count: n.keys.length,
    start: n.keys.length ? n.keys[0].t : 0, end: n.keys.length ? n.keys.at(-1).t : 0,
  };
  if (track && typeof track === "object") compiled.set(track, out);
  return out;
}

/** The way the path runs (level direction, unit {x, z}) in segment i at share e; null where it does not move level. */
function levelTangent(keys, i, e) {
  if (dist(keys[i].v, keys[i + 1].v) < 1e-9) return null;
  const h = 1e-3, a = splineAt(keys, i, Math.max(0, e - h)), b = splineAt(keys, i, Math.min(1, e + h));
  const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
  return len > 1e-9 ? { x: dx / len, z: dz / len } : null;
}

/** Heading (degrees about the up axis; 0 = facing +Z) of travel at time t, or null when the path never moves level. */
function headingAt(keys, time) {
  if (keys.length < 2) return null;
  const at = locate(keys, time), last = keys.length - 2;
  let dir = null;
  if (at.e !== undefined) dir = levelTangent(keys, at.i, at.e);
  else if (at.at >= keys.length - 1) dir = breaksAt(keys, last) ? null : levelTangent(keys, last, 1);       // after the last key: as it arrived
  else if (at.i !== undefined || at.at > 0) {                                                                // standing on a key (a hold): as it arrived there
    const i = at.at;
    dir = i > 0 && !breaksAt(keys, i - 1) ? levelTangent(keys, i - 1, 1) : null;
    if (!dir && !breaksAt(keys, i)) dir = levelTangent(keys, i, 0);
  } else dir = breaksAt(keys, 0) ? null : levelTangent(keys, 0, 0);                                          // before the first key: as it will leave
  if (!dir) {
    // Standing still or moving straight up: the nearest move before, else the nearest after.
    const from = Math.min(last, at.i ?? Math.max(0, at.at - 1));
    for (let i = from; i >= 0 && !dir; i -= 1) if (!breaksAt(keys, i)) dir = levelTangent(keys, i, 1);
    for (let i = from + 1; i <= last && !dir; i += 1) if (!breaksAt(keys, i)) dir = levelTangent(keys, i, 0);
    // Only jumps (holds, cuts): face the next key.
    for (let i = Math.min(last, at.at ?? at.i); i <= last && !dir; i += 1) { const dx = keys[i + 1].v.x - keys[i].v.x, dz = keys[i + 1].v.z - keys[i].v.z, len = Math.hypot(dx, dz); if (len > 1e-9) dir = { x: dx / len, z: dz / len }; }
  }
  return dir ? Math.atan2(dir.x, dir.z) * R2D : null;
}

/**
 * The object at show time t: { position?, rotation?, scale?, heading? }; a channel no key carries is absent
 * (the object keeps its own value). `heading` (degrees about the up axis) is set when the track follows its
 * path: it replaces the y of the rotation. null when the track has no keys.
 */
export function sampleObjectTrack(track, t) {
  const c = compileObjectTrack(track);
  if (!c.count) return null;
  const time = Number(t) || 0, out = {};
  if (c.position.length) {
    const at = locate(c.position, time);
    out.position = at.e === undefined ? { ...c.position[at.at].v } : splineAt(c.position, at.i, at.e);
    if (c.alongPath) { const h = headingAt(c.position, time); if (h !== null) out.heading = h + c.turnDeg; }
  }
  if (c.rotation.length) {
    const at = locate(c.rotation, time);
    if (at.e === undefined) out.rotation = { ...c.rotation[at.at].v.e };
    else {
      const a = c.rotation[at.i].v, b = c.rotation[at.i + 1].v, r = eulerOfQuat(slerp(a.q, b.q, at.e));
      // The same turn, written near the numbers of the two keys (so a field showing it does not jump by 360).
      out.rotation = { x: near(r.x, a.e.x + step(a.e.x, b.e.x) * at.e), y: near(r.y, a.e.y + step(a.e.y, b.e.y) * at.e), z: near(r.z, a.e.z + step(a.e.z, b.e.z) * at.e) };
    }
  }
  if (c.scale.length) {
    const at = locate(c.scale, time);
    const v = at.e === undefined ? c.scale[at.at].v : lerpV(c.scale[at.i].v, c.scale[at.i + 1].v, at.e);
    out.scale = v.x === v.y && v.y === v.z ? v.x : { ...v };
  }
  return out;
}

/**
 * The object's whole transform at time t: the track's channels over `rest` (the object's own
 * { position, rotation, scale }). The same object comes back when the track has no keys.
 */
export function poseAt(track, t, rest) {
  const s = sampleObjectTrack(track, t);
  if (!s) return rest;
  let rotation = s.rotation || rest?.rotation || { x: 0, y: 0, z: 0 };
  if (s.heading !== undefined) rotation = { ...rotation, y: s.heading };
  return { position: s.position || rest?.position || { x: 0, y: 0, z: 0 }, rotation, scale: s.scale ?? rest?.scale ?? 1 };
}

/** Dense polyline of the object's path (parent frame), for drawing it in the 3D view. */
export function objectPathPolyline(track, { samplesPerSegment = 16 } = {}) {
  const keys = compileObjectTrack(track).position;
  if (keys.length < 2) return keys.map((k) => ({ ...k.v }));
  const n = Math.max(1, Math.round(samplesPerSegment)), out = [];
  for (let i = 0; i < keys.length - 1; i += 1) {
    if (breaksAt(keys, i)) { out.push({ ...keys[i].v }); continue; }
    for (let s = 0; s < n; s += 1) out.push(splineAt(keys, i, s / n));
  }
  out.push({ ...keys.at(-1).v });
  return out;
}

// ── the project's tracks ────────────────────────────────────────────────────

/** tracks with the track of `id` replaced (a track without keys is taken out). Always a new object. */
export function withTrack(tracks, id, track) {
  const out = { ...(tracks || {}) };
  const n = track ? normalizeObjectTrack(track) : null;
  if (n?.keys.length) out[id] = n; else delete out[id];
  return out;
}

/** Only the tracks whose object still exists: has(id) → boolean. The same object comes back when nothing goes. */
export function pruneTracks(tracks, has) {
  const ids = Object.keys(tracks || {});
  if (ids.every((id) => has(id))) return tracks || {};
  const out = {};
  for (const id of ids) if (has(id)) out[id] = tracks[id];
  return out;
}

/**
 * Tracks for copies of objects: pairs = [[id, id of its copy]]; the copy of an animated object gets its
 * track, moved by `offset` for the pairs listed in `shifted` (the copies that were themselves set aside).
 */
export function copyTracks(tracks, pairs, { offset = null, shifted = null } = {}) {
  let out = tracks || {};
  for (const [from, to] of pairs || []) {
    const track = out[from];
    if (!track) continue;
    const move = offset && (!shifted || shifted.has(String(to)));
    out = withTrack(out, to, move ? shiftObjectTrack(track, offset) : shiftObjectTrack(track, {}));
  }
  return out;
}

/**
 * The same track seen from another parent frame: every key position goes through `m` (row-major 4 × 4,
 * old frame → new frame), so an object that joins or leaves a group keeps its path in the world.
 * Turns and scales are left as they are (right while the two frames differ by a move only).
 */
export function reframeObjectTrack(track, m) {
  const base = normalizeObjectTrack(track);
  const at = (p) => ({
    x: r6(m[0] * p.x + m[1] * p.y + m[2] * p.z + m[3]),
    y: r6(m[4] * p.x + m[5] * p.y + m[6] * p.z + m[7]),
    z: r6(m[8] * p.x + m[9] * p.y + m[10] * p.z + m[11]),
  });
  return { ...base, keys: base.keys.map((k) => (k.position ? { ...k, position: at(k.position) } : k)) };
}
