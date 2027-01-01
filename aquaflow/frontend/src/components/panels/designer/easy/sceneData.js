// What the Easy renderer (EasyScene) draws, built from the Engineering project. Shared by the
// Easy Fountain Design panel and the Studio renderer of the 3D preview.

import { poolBounds, poolOwnCenter, usesSiteOrigin, engineeringToWorld } from "../../../../engineering/geometryContract";
import { roleOf, modelKindOf, effectOf, lightColorOf, motionOf, isMovingNozzle } from "../../../../fx/easyDesigner";
import { nozzleKind } from "../../../../show/generator/fountainDesign";
import { lightSpecOf, isDesignLight } from "../../../../engineering/lightDesign";
import { aimOf, mountHeightOf } from "../../../preview/elevatedNozzles";
import { LAND_SURFACE_TYPES, toPreviewSiteSurfaces } from "../../../../engineering/siteSurfaces";
import { cutPolygon, pieceTriangles } from "../../../../engineering/surfaceCut";
import { playJetOf } from "../../../../engineering/waterPark/playFeature.js";

/**
 * Where a round or oval pool stands in world space: nothing ({}) when it is centred on the origin, as every
 * pool of a project without the site origin is; else { x, z } (a site-origin project, geometryContract.js).
 */
function placeOf(geometry, params, poolType, center) {
  const own = poolOwnCenter(geometry, params, poolType), x = own.cx - (Number(center?.cx) || 0), z = own.cy - (Number(center?.cy) || 0);
  return x || z ? { x, z } : {};
}

/**
 * Basin outline in world space: centred on the origin, or in a site-origin project where it was drawn
 * (a polygon by its points, a circle / ellipse by x, z; `site: true` tells the viewer to frame the pool, not the origin).
 */
export function poolShape(geometry, params, poolType, center) {
  const site = usesSiteOrigin(params) && geometry ? { site: true } : {};
  if (geometry?.type === "circle") return { shape: "circle", radius: Number(geometry.radius) || Number(params?.radius) || 6, ...placeOf(geometry, params, poolType, center), ...site };
  if (geometry?.type === "ellipse") return { shape: "ellipse", rx: Number(geometry.rx) || 6, ry: Number(geometry.ry) || 4, ...placeOf(geometry, params, poolType, center), ...site };
  if (Array.isArray(geometry?.points) && geometry.points.length >= 3) {
    return { shape: "poly", points: geometry.points.map((p) => ({ x: Number(p.x) - center.cx, z: Number(p.y) - center.cy })), ...site };
  }
  // A circular pool without drawn geometry is still round (params.radius), not its bounding square.
  if (!geometry && /^circ/i.test(String(poolType || "")) && Number(params?.radius) > 0) return { shape: "circle", radius: Number(params.radius) };
  const b = poolBounds(geometry, params, poolType);
  if (b.radius) return { shape: "circle", radius: b.radius };
  const w = (b.maxX - b.minX) / 2, l = (b.maxY - b.minY) / 2;
  return { shape: "poly", points: [{ x: -w, z: -l }, { x: w, z: -l }, { x: w, z: l }, { x: -w, z: l }] };
}

/**
 * The pool a viewer draws: the drawn basin, else the stand-in pool of the params; or null on a blank site
 * (engineering.blank_site, the store's blankSite) where no basin was drawn. A blank site shows only what was
 * drawn or placed, so it gets no stand-in pool: bare ground, and the fixtures stand on it. A project saved
 * before the flag is not blank and keeps its stand-in pool.
 */
export function sitePool(geometry, params, poolType, center, blankSite = false) {
  if (blankSite === true && !geometry) return null;
  return poolShape(geometry, params, poolType, center);
}

/** World-space basin outline [[x, z], ...] for the laser safety rule. */
export function basinPolygon(pool) {
  if (!pool) return null;
  if (pool.shape === "poly") return pool.points.map((p) => [p.x, p.z]);
  const rx = pool.shape === "circle" ? pool.radius : pool.rx, rz = pool.shape === "circle" ? pool.radius : pool.ry;
  const ring = Array.from({ length: 48 }, (_, i) => [rx * Math.cos((i / 48) * 2 * Math.PI), rz * Math.sin((i / 48) * 2 * Math.PI)]);
  // A pool drawn away from the origin (site-origin project); a centred pool keeps the exact ring it always had.
  return pool.x || pool.z ? ring.map(([x, z]) => [x + (pool.x || 0), z + (pool.z || 0)]) : ring;
}

/**
 * Ground drawn on the site (engineering.site_surfaces: grass, paving, soil, rock, sand) for the Studio look: one flat
 * piece per surface in world space, the pool cut out of it, as triangle corners [x, z, x, z, ...] (surfaceCut.js).
 * Only on a blank site (engineering.blank_site, new projects): a project saved before it keeps the look it had.
 */
export function siteGround(surfaces, center, blankSite = false, pool = null) {
  if (blankSite !== true) return [];
  const holes = pool ? [basinPolygon(pool)] : [];
  return toPreviewSiteSurfaces(surfaces, center).filter((s) => s.visible !== false).map((s) => ({
    id: s.id, label: s.label, type: s.type, color: s.color, elevation: s.elevation,
    roughness: LAND_SURFACE_TYPES.find((k) => k.key === s.type)?.roughness ?? 0.95,
    triangles: pieceTriangles(cutPolygon(s.points.map((p) => [p.x, p.z]), holes)),
  })).filter((s) => s.triangles.length > 0);
}

/** Items (models, base discs, labels) of the visible fixtures. */
export function sceneItems(fixtures, center, live = {}) {
  return fixtures.filter((f) => f.visible !== false).map((f) => {
    const w = engineeringToWorld(f, center);
    // A designed light (a lightKind or a photometry file) is a light whatever the library calls its type (a projector).
    const role = isDesignLight(f) ? "light" : roleOf(f);
    const e = f.engineering || {};
    const laser = effectOf(f) === "laser";
    // A play nozzle is part of its play feature's body: no nozzle model of its own.
    return { id: f.id, label: f.label || f.type, role, modelKind: playJetOf(f) ? null : modelKindOf(f), x: w.x, z: w.z,
      elevation: laser ? Math.max(Number(f.z) || 0, Number(e.mountHeightM ?? 0.5)) : Number(f.z) || 0,
      rotation: Number(f.rotation) || 0, on: live[f.id]?.on !== false,
      color: role === "light" ? lightColorOf(f) : null, intensity: Number(e.intensityPct ?? 100), beamDeg: Number(e.beamAngleDeg) || 40,
      ...(role === "light" && isDesignLight(f) ? { design: designLightOf(f, w) } : {}) };
  });
}

/**
 * A designed light (engineering/lightDesign.js) in the world frame, without its level and colour
 * (the show or its dimmer give those): for emittersOf. Height: an object-mounted light's z, else its mount.
 */
export function designLightOf(f, w) {
  const s = lightSpecOf(f), aim = aimOf(f), e = f.engineering || {};
  const y = e.placedOn === "object" ? Math.max(0, Number(f.z) || 0) : (mountHeightOf(f) || Number(f.z) || 0);
  return { id: f.id, x: w.x, y, z: w.z, lumens: s.lumens, beamDeg: s.beamDeg, beam2Deg: s.beam2Deg, softness: s.softness,
    lengthM: s.lengthM, rollDeg: s.rollDeg, dimmer: s.dimmer, aimDeg: aim ? aim.aimDeg : 0, aimAzimuthDeg: aim ? aim.azimuthDeg : 0,
    ...(s.photometry ? { photometry: s.photometry } : {}),
    ...(s.projector ? { projector: true, throwRatio: s.throwRatio, aspect: s.aspect, mediaId: s.mediaId } : {}) };
}

/**
 * The jets of a show for EasyScene's show mode: nominal (100 %) height, nozzle kind, whether it
 * swings (its swing comes from the show), and the light that colours it (paired, else the
 * nearest light within 1.5 m). lightIds: every lamp paired with it — a cluster of lamps round one
 * nozzle (Bellagio's oarsmen: 4 in a square) lights the jet together.
 */
export function showJets(fixtures) {
  const lights = fixtures.filter((f) => roleOf(f) === "light");
  const pairedTo = new Map();
  for (const l of lights) {
    const n = l.engineering?.pairedNozzleId || l.pairedNozzleId;
    if (n) (pairedTo.get(n) || pairedTo.set(n, []).get(n)).push(l.id);
  }
  const nearestLight = (f) => {
    let best = null, d = 1.5;
    for (const l of lights) {
      const dd = Math.hypot((Number(l.x) || 0) - (Number(f.x) || 0), (Number(l.y) || 0) - (Number(f.y) || 0));
      if (dd < d) { d = dd; best = l.id; }
    }
    return best;
  };
  // A solenoid nozzle (Vario) is classed as a valve but throws its own jet.
  const throwsWater = (f) => roleOf(f) === "nozzle" || (roleOf(f) === "valve" && Number(f.engineering?.jetHeightM) > 0);
  return fixtures.filter((f) => f.visible !== false && throwsWater(f)).map((f) => {
    const paired = pairedTo.get(f.id), near = paired ? null : nearestLight(f);
    const e = f.engineering || {};
    const moving = isMovingNozzle({ type: f.type, key: f.type });
    const H = Number(e.jetHeightM) > 0 ? Number(e.jetHeightM) : moving ? 6 : 2;
    const motion = motionOf(f), play = playJetOf(f);
    if (play) return { id: f.id, kind: "jet", nominalHeightM: H, swing: false, axes: 0, hideFall: false, splayDeg: 0, aimTiltDeg: 0, aimAzimuthDeg: null, vario: false, varioSpanDeg: 40, bell: false, blast: false,
      outlets: play.outlets.length, play, lightId: paired ? paired[paired.length - 1] : near, lightIds: paired || (near ? [near] : []) };
    return { id: f.id, kind: nozzleKind(f).id, nominalHeightM: H, swing: !!motion || moving,
      axes: motion?.axes || 0, hideFall: !!motion?.hideFall, splayDeg: motion?.splayDeg || 0, aimTiltDeg: Number(e.aimTiltDeg) || Number(e.aimDeg) || 0,
      // Plan direction of the lean (degrees from +x toward +y), as the classic view reads it; else the rotation.
      aimAzimuthDeg: Number.isFinite(Number(e.aimAzimuthDeg)) && e.aimAzimuthDeg !== null && e.aimAzimuthDeg !== "" ? Number(e.aimAzimuthDeg) : null,
      vario: /vario_jet/i.test(String(f.type || "")), varioSpanDeg: Number(e.varioSpanDeg) > 0 ? Number(e.varioSpanDeg) : 40, ...(e.varioBall ? { varioBall: true } : {}),
      bell: /mushroom|bell|umbrella/i.test(String(e.nozzleStyle || "")),
      // An air cannon / air shooter throws a thick, foaming column, much wider than a water jet.
      blast: /air_?shooter|air_?burst|cannon|blast/i.test(String(f.type || "")),
      outlets: motion?.outlets || Math.max(1, Math.round(Number(e.outletCount) || 1)), lightId: paired ? paired[paired.length - 1] : near, lightIds: paired || (near ? [near] : []) };
  });
}
