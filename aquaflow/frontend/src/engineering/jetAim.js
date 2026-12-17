// Where a jumping (laminar) jet throws its water, and how to turn it.
//
// Plan frame: `rotation` is the direction of the throw, in degrees from +x toward +y. It is the only
// direction a jumping jet has: both 3D views, the 3D editor and the Site Design plan read it.
// The throw follows from the lean (engineering.aimDeg, from vertical) and the launch speed
// √(2·g·jetHeightM), with the same air drag as the Studio look, so the numbers here are what it draws.
import { nozzleKind } from "../show/generator/fountainDesign";
import { basinForPoint, basinOuterPoints, geometryToBasin } from "./basins";

const DEG = Math.PI / 180, G = 9.81, DRAG = 0.35;
const OUTLET_M = 0.15;              // the water leaves a little above the fixture's own level
/** Degrees from vertical of a jumping jet that has no lean of its own. */
export const JUMP_LEAN_DEG = 35.5;
const ROOM = 0.85;                  // aimed jets land at most this far across the free water
const MIN_THROW_M = 0.3;

const num = (v, d = 0) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
const r3 = (v) => Math.round(v * 1000) / 1000;
export const turn360 = (deg) => r3(((num(deg) % 360) + 360) % 360);

/** Does this fixture throw a jumping jet? */
export const isJumpingJet = (f) => /^nozzle|jump|laminar/i.test(String(f?.type || ""))
  && !/light|valve|pump/i.test(String(f?.type || "")) && nozzleKind(f).id === "jumping";

export const leanOf = (f) => { const a = num(f?.engineering?.aimDeg); return a > 0 ? Math.min(80, a) : JUMP_LEAN_DEG; };

function runOf(heightM, leanDeg, y0) {
  const v = Math.sqrt(2 * G * Math.max(0, heightM)), vy = v * Math.cos(leanDeg * DEG);
  const t = (vy + Math.sqrt(vy * vy + 2 * G * Math.max(0, y0))) / G;
  return v * Math.sin(leanDeg * DEG) * (1 - Math.exp(-DRAG * t)) / DRAG;
}
const startOf = (f) => Math.max(0, num(f?.z)) + OUTLET_M;

/** Distance on the plan between the jet and the place its water lands (m), at a part `level` of full power. */
export const throwOfJet = (f, level = 1) => runOf(num(f?.engineering?.jetHeightM, 2) * level, leanOf(f), startOf(f));

/** Landing point on the plan. */
export function jetLanding(f, level = 1) {
  const d = throwOfJet(f, level), a = num(f?.rotation) * DEG;
  return { x: num(f?.x) + d * Math.cos(a), y: num(f?.y) + d * Math.sin(a) };
}

/** Points of the arc: { d: metres along the throw, y: height above the water }. */
export function jetArc(f, steps = 24) {
  const v = Math.sqrt(2 * G * num(f?.engineering?.jetHeightM, 2)), lean = leanOf(f) * DEG, y0 = startOf(f);
  const vy = v * Math.cos(lean), T = (vy + Math.sqrt(vy * vy + 2 * G * y0)) / G;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = (i / steps) * T;
    return { d: v * Math.sin(lean) * (1 - Math.exp(-DRAG * t)) / DRAG, y: Math.max(0, y0 + vy * t - 0.5 * G * t * t) };
  });
}

/** The same jet turned to `rotationDeg`. */
export function turnJet(f, rotationDeg) {
  const rotation = turn360(rotationDeg), e = f.engineering || {};
  return { ...f, rotation, ...(e.aimAzimuthDeg != null && e.aimAzimuthDeg !== "" ? { engineering: { ...e, aimAzimuthDeg: rotation } } : {}) };
}

/** The same jet with the launch speed (and so pressure and flow) that lands its water `throwM` away. */
export function setJetThrow(f, throwM) {
  const want = Math.min(60, Math.max(MIN_THROW_M, num(throwM, MIN_THROW_M))), lean = leanOf(f), y0 = startOf(f);
  let lo = 0.01, hi = 100;
  for (let i = 0; i < 50; i += 1) { const m = (lo + hi) / 2; if (runOf(m, lean, y0) < want) lo = m; else hi = m; }
  const e = f.engineering || {}, H = (lo + hi) / 2, k = H / (num(e.jetHeightM) || H);
  return { ...f, engineering: { ...e, aimDeg: lean, jetHeightM: r3(H),
    ...(num(e.pressureBar) > 0 ? { pressureBar: r3(e.pressureBar * k) } : {}),
    ...(num(e.flowLpm) > 0 ? { flowLpm: r3(e.flowLpm * Math.sqrt(k)) } : {}),
    ...(num(e.reachM) > 0 ? { reachM: r3(e.reachM * k) } : {}) } };
}

/** The pools of a design: its basins, else the one outline. */
export function poolsOf({ basins, geometry } = {}) {
  if (Array.isArray(basins) && basins.length) return basins;
  const one = geometry ? geometryToBasin(geometry) : null;
  return one ? [one] : [];
}

/** True / false: the water lands in a pool. Null when the design has no pool. */
export const landsInPool = (f, pools, level = 1) => (pools?.length ? !!basinForPoint(pools, jetLanding(f, level)) : null);

/** The nearest pool wall: its direction into the water, and the pool. */
function nearestWall(p, pools) {
  let best = null;
  const own = basinForPoint(pools, p);
  for (const pool of own ? [own] : pools) {
    const ring = basinOuterPoints(pool);
    for (let i = 0; i < ring.length; i += 1) {
      const a = ring[i], b = ring[(i + 1) % ring.length], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy);
      if (l < 1e-6) continue;
      const u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (l * l)));
      const foot = { x: a.x + u * dx, y: a.y + u * dy }, d = Math.hypot(p.x - foot.x, p.y - foot.y);
      if (best && d >= best.d) continue;
      // Of the wall's two normals, the one that enters the water.
      let nx = -dy / l, ny = dx / l;
      const s = Math.min(0.05, l / 10), mid = { x: a.x + dx * Math.min(0.98, Math.max(0.02, u)), y: a.y + dy * Math.min(0.98, Math.max(0.02, u)) };
      if (!basinForPoint([pool], { x: mid.x + nx * s, y: mid.y + ny * s })) { nx = -nx; ny = -ny; }
      best = { d, nx, ny, pool };
    }
  }
  return best;
}

/** Farthest distance along a direction that is still water (a ray may start on the deck). */
function waterAhead(p, nx, ny, pool) {
  let last = 0, entered = false;
  for (let d = 0.05; d < 200; d += 0.05) {
    if (basinForPoint([pool], { x: p.x + nx * d, y: p.y + ny * d })) { last = d; entered = true; }
    else if (entered) break;
    else if (d > 20) break;
  }
  return last;
}

/**
 * Turn a jet away from its nearest wall, into the water, and shorten its throw when it would
 * pass the far side. Jets in a row stay parallel; jets round a circle look at its middle.
 */
export function aimIntoPool(f, pools) {
  const p = { x: num(f?.x), y: num(f?.y) }, wall = pools?.length ? nearestWall(p, pools) : null;
  if (!wall) return f;
  const turned = turnJet(f, Math.atan2(wall.ny, wall.nx) / DEG);
  const room = waterAhead(p, wall.nx, wall.ny, wall.pool) * ROOM;
  return room > MIN_THROW_M && throwOfJet(turned) > room ? setJetThrow(turned, room) : turned;
}

/** New jumping jets nobody has turned yet, and that would water the land, are aimed into the pool. */
export function aimNewJets(fixtures, pools) {
  return fixtures.map((f) => (!num(f.rotation) && isJumpingJet(f) && landsInPool(f, pools) === false ? aimIntoPool(f, pools) : f));
}

/** Engineering data for the classic 3D view: the jet's one direction and its lean in the fields that view reads. */
export function aimedEngineering(type, engineering, rotation) {
  const f = { type, engineering, rotation };
  const own = engineering?.aimDeg !== undefined && engineering?.aimDeg !== null && engineering?.aimDeg !== "";
  if (!isJumpingJet(f) || !(own || /jump/i.test(String(type)))) return engineering;
  return { ...(engineering || {}), aimDeg: leanOf(f), aimAzimuthDeg: num(rotation) };
}
