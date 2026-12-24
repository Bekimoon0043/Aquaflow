// The camera of a picture or a film: its lens (depth of field), its shutter (camera motion blur), the saved views,
// and what a click in the picture focuses on. Pure: plain numbers and { x, y, z } points, no three.js.

/**
 * Look keys of the lens (renderStudio.look, a job's "look", the Camera controls):
 *   dof       depth of field on / off (off: everything sharp, as before)
 *   focus     metres from the camera to what is sharp; 0 = the point the camera looks at
 *   aperture  the blur: % of the picture's width that a far-away light spreads over (1 gentle, 3 strong)
 * A camera key with its own `focus` / `aperture` (the Studio's key inspector) wins over these.
 */
export const LENS = { dof: false, focus: 0, aperture: 1 };
export const MAX_APERTURE = 10;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/**
 * The camera with its lens for the engine: `focus` (m) and `aperture` (%), or aperture 0 when depth of field is off.
 * cam: { position, target, fov, roll?, focus?, aperture?, apertureShare? } (the last three from camera keys).
 */
export function withLens(cam, look = {}) {
  if (!cam) return cam; const { focus: f, aperture: a, apertureShare: w, ...c } = cam;
  if (!look.dof) return { ...c, aperture: 0 };
  const own = Number.isFinite(Number(look.aperture)) && look.aperture !== null && look.aperture !== "" ? Math.max(0, Number(look.aperture)) : LENS.aperture;
  const share = Number.isFinite(a) ? clamp(Number.isFinite(w) ? w : 1, 0, 1) : 0, aperture = clamp(share ? own + (a - own) * share : own, 0, MAX_APERTURE);
  const focus = f > 0 ? f : Number(look.focus) > 0 ? Number(look.focus) : Math.max(0.1, dist(cam.position, cam.target));
  return { ...c, focus, aperture };
}

/** Shutter angles a film can be rendered with (degrees: 180 = open for half the time of a frame). */
export const SHUTTER_ANGLES = [90, 180, 270, 360];
/** Seconds the shutter is open: angle / 360 of a frame. */
export function shutterSeconds(angleDeg, fps) { return (clamp(Number(angleDeg) || 0, 0, 360) / 360) / Math.max(1, Number(fps) || 30); }
/**
 * Show time the camera is sampled at for share k (0..1) of a shutter that closes at the frame's time t (the water's
 * streaks end there too). A cut in the camera track is never blurred across: a sample that would fall before a cut
 * the frame is already past stays at t. keys: the track's keys, sorted.
 */
export function shutterTime(keys, t, shutterS, k) {
  const tau = t - Math.max(0, shutterS) * (1 - clamp(k, 0, 1)); if (!(tau < t)) return t;
  for (let i = 0; i + 1 < (keys || []).length; i++) if ((keys[i].ease === "cut" || keys[i].ease === "hold") && keys[i + 1].t > tau && keys[i + 1].t <= t) return t;
  return Math.max(0, tau);
}

/**
 * The views a project offers: those a design script wrote (renderStudio.views) and those saved in the Studio
 * (render.cameraViews: { id, name, position, target, fov? }, the same world frame). A Studio view that repeats a
 * script view (same name, same place) is listed once. Each gets a `file` name of its own for "Render all views".
 */
export function savedViews(scriptViews, studioViews) {
  const ok = (p) => p && [p.x, p.y, p.z].every((n) => Number.isFinite(Number(n))), pt = (p) => ({ x: Number(p.x), y: Number(p.y), z: Number(p.z) });
  const out = [], files = new Set();
  const add = (v, from) => {
    if (!v || !ok(v.position) || !ok(v.target)) return; const name = String(v.name || v.id || `View ${out.length + 1}`).trim() || `View ${out.length + 1}`;
    const w = { ...v, name, position: pt(v.position), target: pt(v.target), from }; if (Number.isFinite(Number(v.fov)) && Number(v.fov) > 0) w.fov = Number(v.fov); else delete w.fov;
    if (out.some((o) => o.name === name && dist(o.position, w.position) < 1e-3 && dist(o.target, w.target) < 1e-3)) return;
    let file = fileStem(name), n = 1; while (files.has(file.toLowerCase())) file = `${fileStem(name)}_${++n}`; files.add(file.toLowerCase()); out.push({ ...w, file });
  };
  for (const v of Array.isArray(scriptViews) ? scriptViews : []) add(v, "script"); for (const v of Array.isArray(studioViews) ? studioViews : []) add(v, "studio");
  return out;
}
/** A name that is safe as a file name on Windows (letters, digits, - and _; at most 60). */
export function fileStem(name, fallback = "AquaFlow") { return String(name ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || fallback; }

/**
 * Where a camera sees a world point: { u, v } in the picture (0..1 from the top left) and its depth in metres along
 * the view, or null behind the camera. The same camera as the engine's (three.js lookAt, then roll).
 */
export function projectPoint(cam, aspect, p) {
  const z = norm(sub(cam.position, cam.target)), x0 = norm(cross({ x: 0, y: 1, z: 0 }, z)), y0 = cross(z, x0), r = ((cam.roll || 0) * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const x = { x: x0.x * c + y0.x * s, y: x0.y * c + y0.y * s, z: x0.z * c + y0.z * s }, y = { x: y0.x * c - x0.x * s, y: y0.y * c - x0.y * s, z: y0.z * c - x0.z * s };
  const d = sub(p, cam.position), depth = -dot(d, z); if (!(depth > 0.05)) return null;
  const th = Math.tan(((cam.fov || 50) * Math.PI) / 360);
  return { u: 0.5 + dot(d, x) / (depth * th * aspect) / 2, v: 0.5 - dot(d, y) / (depth * th) / 2, depth };
}
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z, cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const norm = (a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };

/**
 * Depth (m) of the running jet under a click, or null. The picture's depth knows walls and ground but not water, so
 * a click on a jet would focus on what stands behind it: each running jet counts as its upright stem (nozzle to the
 * height it reaches now); the nearest one within `reach` (a share of the picture's height) of the click wins.
 * jets: [{ x, y, z, H, kind? }]; levelOf(jet): 0..1 now.
 */
export function jetDepthAt(jets, levelOf, cam, aspect, u, v, reach = 0.025) {
  let best = null;
  for (const j of jets || []) {
    if (j.kind === "mist" || j.virtual) continue; const lv = clamp(Number(levelOf(j)) || 0, 0, 1), h = (Number(j.H) || 0) * lv; if (!(h > 0.05)) continue;
    const a = projectPoint(cam, aspect, { x: j.x, y: j.y || 0, z: j.z }), b = projectPoint(cam, aspect, { x: j.x, y: (j.y || 0) + h, z: j.z }); if (!a || !b) continue;
    // the nearest point of the stem's line in the picture (x in units of the picture's height)
    const ax = a.u * aspect, bx = b.u * aspect, px = u * aspect, l2 = (bx - ax) ** 2 + (b.v - a.v) ** 2, k = l2 > 0 ? clamp(((px - ax) * (bx - ax) + (v - a.v) * (b.v - a.v)) / l2, 0, 1) : 0;
    const depth = a.depth + (b.depth - a.depth) * k;
    if (Math.hypot(ax + (bx - ax) * k - px, a.v + (b.v - a.v) * k - v) <= reach && (best === null || depth < best)) best = depth;
  }
  return best;
}
