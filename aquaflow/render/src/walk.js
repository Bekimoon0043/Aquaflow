// Walk through: explore the site on foot, at eye height. Arrow keys or WASD walk, Shift runs, the mouse looks round,
// the wheel takes a few steps. The walker follows the ground (terrain, decks, steps up to STEP high) and stops at what
// is higher (a wall, a pool edge raised above the deck, equipment). Pure apart from the ground probe the page hands in.

export const EYE = 1.65, STEP = 0.45, WALK = 1.4, RUN = 4.5;   // metres; m/s

/** The heading (radians, from +z toward +x) and pitch of a camera. */
export function aimOf(cam) {
  const p = cam.position, g = cam.target, dx = g.x - p.x, dy = g.y - p.y, dz = g.z - p.z, r = Math.hypot(dx, dz) || 1e-6;
  return { yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, r) };
}

/** A camera at position p looking along yaw and pitch (a target 10 m ahead). */
export function camAt(p, yaw, pitch, fov = 60) {
  const c = Math.cos(pitch);
  return { position: { ...p }, target: { x: p.x + Math.sin(yaw) * c * 10, y: p.y + Math.sin(pitch) * 10, z: p.z + Math.cos(yaw) * c * 10 }, fov, roll: 0 };
}

/** Turn the view: the mouse moved dx, dy pixels. */
export function look(cam, dx, dy) {
  const a = aimOf(cam);
  return camAt(cam.position, a.yaw - dx * 0.004, Math.max(-1.35, Math.min(1.35, a.pitch - dy * 0.003)), cam.fov);
}

/**
 * One step of walking: input { f (forward -1..1), s (right -1..1), run } for dt seconds. groundAt(x, z, fromY) is the
 * height of what is under (x, z) below fromY, or null. Returns the new camera (it stays put where the way is barred).
 */
export function walk(cam, input, dt, groundAt) {
  const a = aimOf(cam), sp = (input.run ? RUN : WALK) * dt, f = input.f || 0, s = input.s || 0;
  if (!f && !s) return cam;
  const L = Math.hypot(f, s), dx = ((Math.sin(a.yaw) * f - Math.cos(a.yaw) * s) / L) * sp, dz = ((Math.cos(a.yaw) * f + Math.sin(a.yaw) * s) / L) * sp;
  const feet = cam.position.y - EYE, try1 = (x, z) => { const g = groundAt(x, z, feet + STEP + 0.05); return g === null ? feet : g; };
  let x = cam.position.x + dx, z = cam.position.z + dz, g = try1(x, z);
  // a wall: something higher than a step ahead (groundAt found nothing under the probe, so check just over the step)
  const blocked = (gx, gz) => { const over = groundAt(gx, gz, feet + 2.2); return over !== null && over > feet + STEP; };
  if (blocked(x, z)) { // slide along it: try the two halves of the move
    if (!blocked(cam.position.x + dx, cam.position.z)) { x = cam.position.x + dx; z = cam.position.z; }
    else if (!blocked(cam.position.x, cam.position.z + dz)) { x = cam.position.x; z = cam.position.z + dz; }
    else return cam;
    g = try1(x, z);
  }
  // down steps and slopes: follow; a drop of more than 1.2 m (a pool, a ledge) is not walked into
  if (g < feet - 1.2) return cam;
  return camAt({ x, y: g + EYE, z }, a.yaw, a.pitch, cam.fov);
}

/** Keys held → walking input. */
export function keyInput(keys) {
  const k = (...c) => c.some((x) => keys.has(x));
  return { f: (k("KeyW", "ArrowUp") ? 1 : 0) - (k("KeyS", "ArrowDown") ? 1 : 0), s: (k("KeyD", "ArrowRight") ? 1 : 0) - (k("KeyA", "ArrowLeft") ? 1 : 0), run: k("ShiftLeft", "ShiftRight") };
}
