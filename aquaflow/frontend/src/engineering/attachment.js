/**
 * attachment.js — lights and LED screens that sit on a site model and go where it goes.
 *
 * Pure: no three.js, no DOM, no store. The scene editor's glue is components/preview/editor/attachments.js.
 *
 * A light or a screen put on a site model (a building, a sculpture) keeps its ordinary WORLD numbers
 * in the project, exactly as before; AquaFlow Render and every older reader use those and need no
 * change. Next to them it carries `attachedTo`, which only this module reads:
 *
 *   attachedTo: {
 *     nodeId   id of the site model (its scene-graph node, an entry of site_models)
 *     local    the pose in the model's own frame (below)
 *     at       the model's world matrix when the world numbers were last brought in line with
 *              `local`: 12 numbers, rows 0..2 of the 4 × 4 (row-major, column vectors)
 *   }
 *   light  (fixtures[i].engineering.attachedTo)   local: { position {x, y, z}, aim [x, y, z], right [x, y, z] }
 *   screen (media_surfaces[i].attachedTo)         local: { anchor {x, y, z}, s [x, y, z], t [x, y, z] }
 *
 * `aim` / `right` are the beam's axis and its "right" (the bar of a linear light, the picture's
 * width) as directions in the model's frame. `anchor` is the point of the wall behind the screen's
 * origin (origin − (mountOffsetM + depthM) · N), `s` / `t` the face's right and up.
 *
 * The rule (followLight, followScreen), from the world pose W now, the model's matrix M now, and
 * the stored local pose L and matrix A:
 *   1. W = M·L            in place: nothing moves (A is brought up to date);
 *   2. W = A·L, M ≠ A     the model moved, turned or was scaled and this did not: it goes to M·L;
 *   3. otherwise          the light / screen itself was moved or turned: it stays where it is and
 *                         L is taken again from W (nothing jumps, nothing is guessed).
 * Because the world numbers come from L every time, a hundred steps of a drag do not add up errors.
 *
 * Scale. Positions always follow the model. A light keeps its lumens and its beam. A screen keeps
 * its size in metres, except when the model is scaled by the same factor on all three axes: then
 * its lengths (width, height, legs, radii, panels, outline) take that factor too. The mount gap and
 * the cabinet depth are hardware and never scale: the face stays that far off the wall.
 * Directions go through the model's matrix as directions (a light keeps aiming at the same point
 * of the model; a screen stays in the plane of its wall, also under an uneven scale).
 */
import { aimVector, rightVector } from "./lightDesign.js";
import { screenFrame, normalizeScreen } from "./mediaSurfaces.js";

const DEG = Math.PI / 180;
/** Two positions closer than this are the same (m). */
export const SAME_M = 1e-4;
/** Two unit directions closer than this are the same (about 0.01°). */
export const SAME_DIR = 2e-4;
const rnd = (v, k) => Math.round(v * k) / k;
const pos6 = (p) => ({ x: rnd(p.x, 1e6), y: rnd(p.y, 1e6), z: rnd(p.z, 1e6) });
const ang = (deg) => { let v = ((deg + 180) % 360 + 360) % 360 - 180; if (v === -180) v = 180; return rnd(v, 1e4) + 0; };

// ── matrices: 12 numbers, rows 0..2 of a row-major 4 × 4 ───────────────────────────────────
export const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

/** The 12 numbers of a matrix given as 12 or 16 (row-major); null when it is not a usable matrix. */
export function matrix12(m) {
  if (!Array.isArray(m) || m.length < 12) return null;
  const out = m.slice(0, 12).map((v) => Number(v) + 0);
  return out.every(Number.isFinite) ? out : null;
}

export function applyPoint(m, p) {
  return { x: m[0] * p.x + m[1] * p.y + m[2] * p.z + m[3], y: m[4] * p.x + m[5] * p.y + m[6] * p.z + m[7], z: m[8] * p.x + m[9] * p.y + m[10] * p.z + m[11] };
}
/** A direction (array of 3) through the matrix, without its translation. */
export function applyDir(m, v) {
  return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[4] * v[0] + m[5] * v[1] + m[6] * v[2], m[8] * v[0] + m[9] * v[1] + m[10] * v[2]];
}
export function determinant(m) {
  return m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]);
}
/** The inverse, or null when the matrix squashes space flat (a scale of 0). */
export function invert(m) {
  const det = determinant(m);
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
  const k = 1 / det;
  const b = [
    (m[5] * m[10] - m[6] * m[9]) * k, (m[2] * m[9] - m[1] * m[10]) * k, (m[1] * m[6] - m[2] * m[5]) * k,
    (m[6] * m[8] - m[4] * m[10]) * k, (m[0] * m[10] - m[2] * m[8]) * k, (m[2] * m[4] - m[0] * m[6]) * k,
    (m[4] * m[9] - m[5] * m[8]) * k, (m[1] * m[8] - m[0] * m[9]) * k, (m[0] * m[5] - m[1] * m[4]) * k,
  ];
  return [
    b[0], b[1], b[2], -(b[0] * m[3] + b[1] * m[7] + b[2] * m[11]),
    b[3], b[4], b[5], -(b[3] * m[3] + b[4] * m[7] + b[5] * m[11]),
    b[6], b[7], b[8], -(b[6] * m[3] + b[7] * m[7] + b[8] * m[11]),
  ];
}
export function sameMatrix(a, b, tol = 1e-7) {
  if (!a || !b) return false;
  for (let i = 0; i < 12; i++) if (Math.abs(a[i] - b[i]) > tol * Math.max(1, Math.abs(a[i]), Math.abs(b[i]))) return false;
  return true;
}
/** The one scale factor of a matrix that scales all three axes alike (a turn and a move besides), else null. */
export function uniformScale(m) {
  const cols = [[m[0], m[4], m[8]], [m[1], m[5], m[9]], [m[2], m[6], m[10]]];
  const len = cols.map((c) => Math.hypot(c[0], c[1], c[2]));
  const s = (len[0] + len[1] + len[2]) / 3;
  if (!(s > 1e-9) || len.some((l) => Math.abs(l - s) > 1e-6 * s)) return null;
  for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) if (Math.abs(dot(cols[i], cols[j])) > 1e-6 * s * s) return null;
  return s;
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const n = Math.hypot(v[0], v[1], v[2]); return n > 1e-12 ? [v[0] / n, v[1] / n, v[2] / n] : null; };
const arr = (p) => [p.x, p.y, p.z];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < SAME_DIR;
const vec3 = (v) => (Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(Number(n))) ? v.map(Number) : null);
const point3 = (p) => (p && [p.x, p.y, p.z].every((n) => Number.isFinite(Number(n))) ? { x: Number(p.x), y: Number(p.y), z: Number(p.z) } : null);

/** A usable attachment (a model id, a local pose, a matrix), else null. */
export function attachmentOf(holder) {
  const a = holder?.attachedTo;
  if (!a || typeof a !== "object" || a.nodeId === undefined || a.nodeId === null || a.nodeId === "") return null;
  if (!a.local || typeof a.local !== "object" || !matrix12(a.at)) return null;
  return a;
}

// ── lights ─────────────────────────────────────────────────────────────────────────────────
/**
 * A light's world pose: { x, y, z, aimDeg, aimAzimuthDeg, rollDeg } (engineering/lightDesign.js:
 * aimDeg from vertical, aimAzimuthDeg in plan from +x toward +z, rollDeg about the aim).
 */
const lightAxes = (pose) => ({
  aim: aimVector(Number(pose.aimDeg) || 0, Number(pose.aimAzimuthDeg) || 0),
  right: rightVector(Number(pose.aimDeg) || 0, Number(pose.aimAzimuthDeg) || 0, Number(pose.rollDeg) || 0),
});

/** The angles of a beam whose axis is `aim` and whose right is `right` (unit, world). `prev`: the angles before. */
export function lightAngles(aim, right, prev = {}) {
  const d = unit(aim) || [0, 1, 0];
  let r = unit(right);
  const aimDeg = Math.acos(Math.max(-1, Math.min(1, d[1]))) / DEG;
  const level = Math.hypot(d[0], d[2]);
  if (r) { const k = dot(r, d); r = unit([r[0] - k * d[0], r[1] - k * d[1], r[2] - k * d[2]]); }
  if (level > 1e-6) {
    const az = Math.atan2(d[2], d[0]);
    const r0 = [-Math.sin(az), 0, Math.cos(az)], u0 = cross(d, r0);
    const roll = r ? Math.atan2(dot(r, u0), dot(r, r0)) / DEG : Number(prev.rollDeg) || 0;
    return { aimDeg: rnd(aimDeg, 1e4), aimAzimuthDeg: ang(az / DEG), rollDeg: ang(roll) };
  }
  // Straight up or down: the plan direction is free, so the roll stays and the direction takes the turn.
  const roll = (Number(prev.rollDeg) || 0) * DEG;
  if (!r) return { aimDeg: rnd(aimDeg, 1e4), aimAzimuthDeg: ang(Number(prev.aimAzimuthDeg) || 0), rollDeg: ang(roll / DEG) };
  const u = cross(d, r), c = Math.cos(roll), s = Math.sin(roll);
  const r0 = [r[0] * c - u[0] * s, r[1] * c - u[1] * s, r[2] * c - u[2] * s];
  return { aimDeg: rnd(aimDeg, 1e4), aimAzimuthDeg: ang(Math.atan2(-r0[0], r0[2]) / DEG), rollDeg: ang(roll / DEG) };
}

/** The pose of a light in the frame of a model whose world matrix is M: { position, aim, right }, or null. */
export function lightLocal(pose, M) {
  const m = matrix12(M), inv = m && invert(m);
  if (!inv) return null;
  const { aim, right } = lightAxes(pose);
  const a = unit(applyDir(inv, aim)), r = unit(applyDir(inv, right));
  if (!a || !r) return null;
  return { position: applyPoint(inv, { x: Number(pose.x) || 0, y: Number(pose.y) || 0, z: Number(pose.z) || 0 }), aim: a, right: r };
}

/** The world pose of a light whose local pose is `local` on a model at M. `prev`: its angles before. */
export function lightWorld(local, M, prev = {}) {
  const m = matrix12(M), p = point3(local?.position), a = vec3(local?.aim), r = vec3(local?.right);
  if (!m || !p || !a) return null;
  const aim = unit(applyDir(m, a));
  if (!aim) return null;
  return { ...pos6(applyPoint(m, p)), ...lightAngles(aim, r ? applyDir(m, r) : null, prev) };
}

/** The attachment of a light at `pose` to the model `nodeId` at M, or null (a model scaled to nothing). */
export function attachLight(pose, nodeId, M) {
  const local = lightLocal(pose, M);
  return local ? { nodeId, local, at: matrix12(M) } : null;
}

const sameLightPose = (a, b) => {
  if (!a || !b || dist(a, b) > SAME_M) return false;
  const x = lightAxes(a), y = lightAxes(b);
  return near(x.aim, y.aim) && near(x.right, y.right);
};

/**
 * Bring an attached light in line with its model (the rule in the header).
 *   pose   the light's world pose now
 *   att    its attachedTo
 *   M      the model's world matrix now (12 or 16 numbers)
 *   shift  {x, z}: how far everything in plan coordinates has been carried in the world since `att`
 *          was written (the pool's centre moved); the light is "where it was" when pose − shift = A·L
 * Returns null when nothing changes, else { pose: new world pose | null (it stays), attachedTo }.
 */
export function followLight(pose, att, M, { shift = null } = {}) {
  const m = matrix12(M), A = matrix12(att?.at);
  if (!m || !A || !att?.local) return null;
  const target = lightWorld(att.local, m, pose);
  const moved = !sameMatrix(A, m);
  if (target && sameLightPose(pose, target)) return moved ? { pose: null, attachedTo: { ...att, at: m } } : null;
  const was = lightWorld(att.local, A, pose);
  const carried = shift && (Math.abs(shift.x) > SAME_M || Math.abs(shift.z) > SAME_M) ? { ...pose, x: pose.x - shift.x, z: pose.z - shift.z } : null;
  if (target && was && ((moved && sameLightPose(pose, was)) || (carried && sameLightPose(carried, was)))) return { pose: target, attachedTo: { ...att, at: m } };
  const again = attachLight(pose, att.nodeId, m);
  return again ? { pose: null, attachedTo: { ...att, ...again } } : null;
}

// ── screens ────────────────────────────────────────────────────────────────────────────────
const gapOf = (s) => (Number(s.mountOffsetM) || 0) + (Number(s.depthM) || 0);

/** facingDeg, tiltDeg, rollDeg of a face whose right is S and up is T (world). `prev`: the angles before. */
export function screenAngles(S, T, prev = {}) {
  const s = unit(S) || [1, 0, 0];
  let t = unit(T) || [0, 1, 0];
  const k = dot(t, s);
  t = unit([t[0] - k * s[0], t[1] - k * s[1], t[2] - k * s[2]]) || [0, 1, 0];
  const n = cross(s, t);
  const tilt = Math.asin(Math.max(-1, Math.min(1, n[1])));
  // A face lying flat has no plan direction: it keeps the one it had and the roll takes the turn.
  const f = Math.hypot(n[0], n[2]) > 1e-6 ? Math.atan2(n[2], n[0]) : (Number(prev.facingDeg) || 0) * DEG;
  const N0 = [Math.cos(f), 0, Math.sin(f)], S0 = [Math.sin(f), 0, -Math.cos(f)];
  const T1 = [-N0[0] * Math.sin(tilt), Math.cos(tilt), -N0[2] * Math.sin(tilt)];
  return { facingDeg: ang(f / DEG), tiltDeg: rnd(tilt / DEG, 1e4) + 0, rollDeg: ang(Math.atan2(dot(s, T1), dot(s, S0)) / DEG) };
}

/** The pose of a screen in the frame of a model at M: { anchor, s, t }, or null. */
export function screenLocal(screen, M) {
  const m = matrix12(M), inv = m && invert(m);
  if (!inv) return null;
  const f = screenFrame(screen), g = gapOf(screen);
  const s = unit(applyDir(inv, arr(f.S))), t = unit(applyDir(inv, arr(f.T)));
  if (!s || !t) return null;
  return { anchor: applyPoint(inv, { x: f.origin.x - g * f.N.x, y: f.origin.y - g * f.N.y, z: f.origin.z - g * f.N.z }), s, t };
}

/**
 * Where a screen with this local pose is on a model at M: { origin, facingDeg, tiltDeg, rollDeg }.
 * The screen gives the gap to the wall and its angles before. `mirrored`: the model has been mirrored
 * since `local` was taken, which turns the wall's "right" round: the face must still look out of the wall.
 */
export function screenWorld(screen, local, M, mirrored = false) {
  const m = matrix12(M), a = point3(local?.anchor), ls = vec3(local?.s), lt = vec3(local?.t);
  if (!m || !a || !ls || !lt) return null;
  let S = unit(applyDir(m, ls));
  const T = applyDir(m, lt);
  if (!S || !unit(T)) return null;
  if (mirrored) S = [-S[0], -S[1], -S[2]];
  const angles = screenAngles(S, T, screen);
  const f = screenFrame({ ...angles, origin: { x: 0, y: 0, z: 0 } }), g = gapOf(screen), w = applyPoint(m, a);
  return { origin: pos6({ x: w.x + g * f.N.x, y: w.y + g * f.N.y, z: w.z + g * f.N.z }), ...angles };
}

export function attachScreen(screen, nodeId, M) {
  const local = screenLocal(screen, M);
  return local ? { nodeId, local, at: matrix12(M) } : null;
}

const sameScreenPose = (a, b) => {
  if (!a || !b || dist(a.origin, b.origin) > SAME_M) return false;
  const x = screenFrame(a), y = screenFrame(b);
  return near(arr(x.S), arr(y.S)) && near(arr(x.T), arr(y.T));
};

/**
 * Move a screen's face along its front by d metres (− toward the wall), keeping what it is mounted on
 * where it is: a column's screen changes its radius, a curved one its width, a corner slides along its
 * bisector. `digits`: the origin and the width are rounded to 1 / digits (0: not rounded).
 */
export function shiftFace(s, d, digits = 0) {
  if (!d) return s;
  const r = (v) => (digits ? Math.round(v * digits) / digits : v);
  const f = screenFrame(s), out = { ...s };
  let k = d;
  if (s.shape === "corner") k = d / Math.max(0.2, Math.cos((Math.abs(s.cornerDeg) * Math.PI) / 360));
  if (s.shape === "cylinder") out.radiusM = Math.max(0.1, s.radiusM + d);
  if (s.shape === "curved" && Math.abs(s.curveDeg) > 0.01) {
    const th = (Math.abs(s.curveDeg) * Math.PI) / 180, R = s.widthM / th, Rn = Math.max(0.1, R + Math.sign(s.curveDeg) * d);
    out.widthM = r(Rn * th);
  }
  out.origin = { x: r(s.origin.x + f.N.x * k), y: r(s.origin.y + f.N.y * k), z: r(s.origin.z + f.N.z * k) };
  return out;
}

/** Every length of a screen's shape times k (the mount gap, the cabinet depth and the frame stay). */
export function scaleScreenSize(s, k) {
  if (!(k > 0) || Math.abs(k - 1) < 1e-9) return s;
  return {
    ...s, heightM: s.heightM * k, widthM: s.widthM * k, legAM: s.legAM * k, legBM: s.legBM * k, cornerRadiusM: s.cornerRadiusM * k, radiusM: s.radiusM * k,
    panels: (s.panels || []).map((p) => ({ ...p, widthM: p.widthM * k })),
    outline: (s.outline || []).map((p) => ({ s: p.s * k, t: p.t * k })),
  };
}

/** The screen (normalised) as it stands on its model at M, the model having been at A when `local` was in line. */
function screenOn(screen, local, A, m, mirrored) {
  const pose = screenWorld(screen, local, m, mirrored);
  if (!pose) return null;
  const from = uniformScale(A), to = uniformScale(m), k = from && to ? to / from : 1;
  if (Math.abs(k - 1) < 1e-9) return normalizeScreen({ ...screen, ...pose });
  // Scaled alike on all axes: the screen grows with its wall, then its face is put back the real gap off it.
  const g = gapOf(screen), f = screenFrame(pose);
  const grown = scaleScreenSize({ ...screen, ...pose, origin: { x: pose.origin.x + (k - 1) * g * f.N.x, y: pose.origin.y + (k - 1) * g * f.N.y, z: pose.origin.z + (k - 1) * g * f.N.z } }, k);
  const back = shiftFace(grown, -(k - 1) * g);
  return normalizeScreen({ ...back, origin: pos6(back.origin) });
}

/**
 * Bring an attached screen (normalised, with attachedTo) in line with its model at M (the rule in
 * the header). Returns null when nothing changes, else the new screen (normalised, with attachedTo).
 */
export function followScreen(screen, M) {
  const att = attachmentOf(screen), m = matrix12(M), A = matrix12(att?.at);
  if (!att || !m || !A) return null;
  const moved = !sameMatrix(A, m), mirrored = determinant(A) * determinant(m) < 0;
  const here = screenWorld(screen, att.local, m, mirrored);
  if (!moved) {
    if (here && sameScreenPose(screen, here)) return null;
  } else {
    const was = screenWorld(screen, att.local, A);
    if ((here && sameScreenPose(screen, here)) || (was && sameScreenPose(screen, was))) {
      const next = screenOn(screen, att.local, A, m, mirrored);
      // After a mirror the local pose is taken again, so the next step needs no turn-round.
      const local = next && (mirrored ? screenLocal(next, m) : att.local);
      if (local) return { ...next, attachedTo: { ...att, local, at: m } };
    }
  }
  const again = attachScreen(screen, att.nodeId, m);
  return again ? { ...screen, attachedTo: { ...att, ...again } } : null;
}

/** The same light / screen data without its attachment. */
export function detached(holder) {
  if (!holder || !("attachedTo" in holder)) return holder;
  const { attachedTo, ...rest } = holder;
  return rest;
}
