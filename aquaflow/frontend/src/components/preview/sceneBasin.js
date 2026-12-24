/**
 * sceneBasin.js — basin, water surface and site-surface construction for
 * FountainScene (AF-3D-021: moved out of FountainScene_v6.js).
 *
 * Functions take the live FountainScene as `scene` and set the same fields the
 * methods always did. AF-3D-017 / AF-CAD-013 additions: islands (geometry.holes)
 * cut the floor, water and basin mask; optional geometry.floorLevel / wallHeight
 * drive the floor and wall heights.
 */
import {
  basinRings,
  centeredPoolPoints,
  centeredPoolHoles,
  deckWithOpening,
  discWaterGeometry,
  maskedWaterGeometry,
  mergeFlatGeometries,
  polygonWaterGeometry,
  poolPerimeterSegments,
  poolPolygonBounds,
  poolShapeGeometry,
} from "./basinGeometry";
import { basinMaskForPool, clipGeometryToMask, createBasinMask } from "./basinMask";
import { basinsInWorld, geometryToBasin, tessellateGeometry } from "../../engineering/basins";
import { poolCenter, usesSiteOrigin } from "../../engineering/geometryContract";
import { cutGroundGeometry } from "../../engineering/surfaceCut";

/**
 * AF-NEXT-010: every basin of a multi-basin design in the world frame. The world origin
 * stays the primary basin's centre (poolCenter(geometry)), the same shift fixtures use, so
 * extra basins and their islands sit exactly where the designer drew them. Null for a
 * single-basin design (which keeps the historical path bit-for-bit).
 */
export function multiBasinWorld(geom) {
  const basins = geom?.basins;
  if (!Array.isArray(basins) || basins.length < 2 || !geom.geometry) return null;
  const world = basinsInWorld(basins, poolCenter(geom.geometry, geom.params || {}, geom.poolType));
  if (world.length < 2) return null;
  let ex = 0, ez = 0;
  basinRings(world).forEach(ring => ring.forEach(p => { ex = Math.max(ex, Math.abs(p.x)); ez = Math.max(ez, Math.abs(p.y)); }));
  return { primary: world[0], extra: world.slice(1), all: world, width: ex * 2, length: ez * 2 };
}

/** Corners of a round pool's outline in a site-origin project: fine enough that its floor, opening and water edge read as round. */
export const ROUND_POOL_SEGMENTS = 128;

/**
 * Site-origin projects (params.siteOrigin, geometryContract.js): engineering coordinates are world coordinates,
 * so every pool, the first one included, is built where its outline lies. Same shape as multiBasinWorld(), plus
 *   round  on a basin drawn as a circle: { x, z, radius }, so its wall and coping are built round, not from corners;
 *   focus  { x, z, halfW, halfL }: the box round every pool, which the camera, the shadows and the pool glow centre on.
 * `width` / `length` stay extents symmetric about the origin: the splash field and the particle bounds are centred there.
 * Null for a project without the flag, or with no pool drawn.
 */
export function sitePoolsWorld(geom) {
  if (!geom || !usesSiteOrigin(geom.params)) return null;
  const list = (Array.isArray(geom.basins) && geom.basins.length ? geom.basins : geom.geometry ? [geometryToBasin(geom.geometry)] : []).filter(Boolean);
  const world = list.map((b) => {
    const native = (b.type === "circle" && Number(b.radius) > 0) || (b.type === "ellipse" && Number(b.rx) > 0 && Number(b.ry) > 0);
    const [w] = basinsInWorld([native && b.center ? { ...b, outer: tessellateGeometry(b, ROUND_POOL_SEGMENTS) } : b]);
    if (w && b.type === "circle" && native && b.center) w.round = { x: Number(b.center.x) || 0, z: Number(b.center.y) || 0, radius: Number(b.radius) };
    return w;
  }).filter(Boolean);
  if (!world.length) return null;
  let ex = 0, ez = 0, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  basinRings(world).forEach(ring => ring.forEach(p => {
    ex = Math.max(ex, Math.abs(p.x)); ez = Math.max(ez, Math.abs(p.y));
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.y); z1 = Math.max(z1, p.y);
  }));
  return { primary: world[0], extra: world.slice(1), all: world, width: ex * 2, length: ez * 2, site: true,
    focus: { x: (x0 + x1) / 2, z: (z0 + z1) / 2, halfW: (x1 - x0) / 2, halfL: (z1 - z0) / 2 } };
}
import { applyStoneMaps } from "./groundTextures";
import { WATER_VERT_V2, WATER_FRAG_V2, MAX_RIPPLES } from "./sceneShaders";
import { createCadUnderlay3D } from "./cadUnderlay3D";

// ── Pool / surface / lasers / venue ─────────────────────────────────────
export function buildPool(scene) {
  const T=scene.THREE;
  const geom=scene.poolGeometry;
  if (scene._poolObjects) scene._poolObjects.forEach(o => { if(o.parent) o.parent.remove(o); });
  scene._poolObjects = [];

  let poolRadius=6, poolW=12, poolL=8, poolType='circular', poolPoints=[], poolHoles=[];
  if (geom?.params) {
    poolRadius=geom.params.radius||6;
    poolW=geom.params.width||12;
    poolL=geom.params.length||8;
    const t=geom.poolType||'circular';
    const polygon = centeredPoolPoints(geom.geometry?.points || []);
    const polygonal = (t==='lshape'||t==='freeform'||t==='false_lake'||t==='false_river') && polygon.length >= 3;
    poolType = polygonal ? 'freeform' : t==='rectangular' || t==='lshape' || t==='freeform'
      || t==='false_lake' || t==='false_river' ? 'rectangular' : t==='elliptical' ? 'ellipse' : t;
    if (polygonal) {
      poolPoints = polygon;
      // Islands, centred by the same rule as the outline (AF-CAD-013).
      poolHoles = centeredPoolHoles(geom.geometry?.points || [], geom.geometry?.holes || []);
      const bounds = poolPolygonBounds(poolPoints);
      poolW = bounds?.width || poolW;
      poolL = bounds?.length || poolL;
    }
  }
  // Blank site without a drawn pool: bare ground with the floor grid, nothing else. The stand-in
  // dimensions above still size the camera fit, the shadow frustum and the splash field.
  scene._noPool = scene._blankSite === true && !geom?.geometry && !(geom?.basins?.length);
  scene._floorGrid = null;
  // Site-origin project: the pools where they were drawn (sitePoolsWorld). _siteFocus is what the views centre on.
  scene._sitePools = null; scene._siteFocus = null;
  if (scene._noPool) { buildEmptyGround(scene, { poolRadius, poolW, poolL, poolType }); return; }
  const site = sitePoolsWorld(geom);
  scene._sitePools = site; scene._siteFocus = site ? site.focus : null;
  const multi = site || multiBasinWorld(geom);
  if (multi) {
    // Symmetric extents about the origin: splash bounds, height field and venue cover every basin.
    poolType = 'freeform'; poolPoints = multi.primary.outer; poolHoles = multi.primary.holes;
    poolW = multi.width; poolL = multi.length;
  }
  scene._poolRadius=poolRadius; scene._poolW=poolW; scene._poolL=poolL; scene._poolType=poolType;
  scene._poolPoints=poolPoints;
  scene._poolHoles=poolHoles;
  scene._extraBasins = multi ? multi.extra : [];
  scene._basinMask?.dispose?.();
  scene._basinMask = multi
    ? createBasinMask(multi.all.map(b => ({ outer: b.outer, holes: b.holes })))
    : poolType === 'freeform'
      ? basinMaskForPool({ type: 'freeform', points: poolPoints, holes: poolHoles }) : null;

  // Optional design heights. Defaults reproduce the historical basin exactly: floor
  // at -0.45 m, wall from the floor up to the 0.45 m kerb, coping on top.
  const levels = basinLevels(geom?.geometry);
  scene._poolFloorY = levels.floorY;
  scene._poolKerbY = levels.kerbY;

  const gt = scene._ensureGroundTextures();

  const deckMat = new T.MeshStandardMaterial({ color:0x10151b, roughness:0.78, metalness:0.12 });
  if (gt) { applyStoneMaps(deckMat, gt.deck); deckMat.metalness = 0.05; }
  const deckExtent = multi ? Math.max(80, Math.max(poolW, poolL) + 20) : 80;
  const openings = { poolType, radius: poolRadius, width: poolW, length: poolL, points:poolPoints, extraBasins: scene._extraBasins };
  if (site && scene._blankSite) {
    // A pool drawn in the empty space: the space stays as it was, bare ground with its floor grid and axes,
    // with the pools cut out of it. No paved deck nobody drew.
    addEmptyGround(scene, openings, site.all);
  } else {
    const deck = new T.Mesh(deckWithOpening(T, openings, deckExtent), deckMat);
    deck.rotation.x=-Math.PI/2; deck.position.y=-0.02; deck.receiveShadow=true;
    scene.scene.add(deck); scene._poolObjects.push(deck);
  }
  // A round pool of a site-origin project keeps a round wall and coping where it stands.
  const round = site?.primary.round || null;

  const wallGeo = poolType==='circular'
    ? new T.CylinderGeometry(poolRadius+0.18, poolRadius+0.18, 0.45, 64, 1, true)
    : new T.BoxGeometry(poolW+0.35, 0.45, poolL+0.35);
  const wallMat = new T.MeshStandardMaterial({ color:0x252535, roughness:0.65, metalness:0.25 });
  if (gt) {
    applyStoneMaps(wallMat, poolType === 'circular' ? gt.wallCyl : gt.wallBox, { normalScale: 0.6 });
    wallMat.metalness = 0.08;
  }
  const wall = new T.Group();
  if (poolType === 'circular') {
    const shell = new T.Mesh(wallGeo, wallMat);
    wallMat.side = T.DoubleSide;
    wall.add(shell);
  } else if (poolType === 'freeform') {
    wallGeo.dispose();
    if (round) wall.add(roundWall(T, round, levels, roundWallMaterial(T, wallMat, gt)));
    (round ? poolHoles : [poolPoints, ...poolHoles]).flatMap(ring => poolPerimeterSegments(ring)).forEach(segment => {
      const side = new T.Mesh(new T.BoxGeometry(segment.length + 0.14, levels.wallHeight, 0.18), wallMat);
      side.position.set(segment.x, levels.wallCenterY, segment.z);
      side.rotation.y = -segment.rotation;
      side.castShadow = true;
      wall.add(side);
    });
  } else {
    wallGeo.dispose();
    // Four walls, not a solid box whose top occludes the whole basin.
    for (const [w, l, x, z] of [[poolW+0.35,0.18,0,poolL/2+0.09], [poolW+0.35,0.18,0,-poolL/2-0.09], [0.18,poolL,poolW/2+0.09,0], [0.18,poolL,-poolW/2-0.09,0]]) {
      const side = new T.Mesh(new T.BoxGeometry(w, levels.wallHeight, l), wallMat);
      side.position.set(x, levels.wallCenterY, z); side.castShadow = true; wall.add(side);
    }
  }
  wall.position.y=0;
  scene.scene.add(wall); scene._poolObjects.push(wall);

  const copingMat = new T.MeshStandardMaterial({color:0x999aaa,roughness:0.2,metalness:0.7});
  // Polished stone, not chrome: with a real albedo the high metalness read as
  // smoked mirror and swallowed the texture.
  if (gt) { applyStoneMaps(copingMat, gt.coping, { normalScale: 0.4 }); copingMat.metalness = 0.22; }
  if (poolType==='circular') {
    const coping = new T.Mesh(new T.TorusGeometry(poolRadius+0.18,0.09,8,64), copingMat);
    // A torus is generated standing in the XY plane. Without this rotation the pool
    // rim was installed VERTICALLY — a giant archway hooping over the water, its
    // lower half buried under the deck. Only circular pools build a torus coping,
    // which is why rectangular layouts (box copings) never showed it.
    coping.rotation.x = -Math.PI/2;
    coping.position.y=0.46; scene.scene.add(coping); scene._poolObjects.push(coping);
  } else if (poolType==='freeform') {
    if (round) { const coping = roundCoping(T, round, levels, copingMat); scene.scene.add(coping); scene._poolObjects.push(coping); }
    (round ? poolHoles : [poolPoints, ...poolHoles]).flatMap(ring => poolPerimeterSegments(ring)).forEach(segment => {
      const coping = new T.Mesh(new T.BoxGeometry(segment.length + 0.12, 0.09, 0.22), copingMat);
      coping.position.set(segment.x, levels.copingY, segment.z);
      coping.rotation.y = -segment.rotation;
      scene.scene.add(coping); scene._poolObjects.push(coping);
    });
  } else {
    const s1 = poolW + 0.35;
    const s2 = poolL + 0.35;
    const c1 = new T.Mesh(new T.BoxGeometry(s1,0.09,0.18), copingMat);
    c1.position.set(0,levels.copingY, poolL/2+0.175); scene.scene.add(c1); scene._poolObjects.push(c1);
    const c2 = new T.Mesh(new T.BoxGeometry(s1,0.09,0.18), copingMat);
    c2.position.set(0,levels.copingY,-poolL/2-0.175); scene.scene.add(c2); scene._poolObjects.push(c2);
    const c3 = new T.Mesh(new T.BoxGeometry(0.18,0.09,s2), copingMat);
    c3.position.set(poolW/2+0.175,levels.copingY,0); scene.scene.add(c3); scene._poolObjects.push(c3);
    const c4 = new T.Mesh(new T.BoxGeometry(0.18,0.09,s2), copingMat);
    c4.position.set(-poolW/2-0.175,levels.copingY,0); scene.scene.add(c4); scene._poolObjects.push(c4);
  }

  const floorGeo = poolType==='circular' ? new T.CircleGeometry(poolRadius,64)
    : poolType==='freeform' ? poolShapeGeometry(T, poolPoints, poolHoles)
    : new T.PlaneGeometry(poolW,poolL);
  const floorMat = new T.MeshStandardMaterial({color:0x08101e,roughness:0.95});
  // Mosaic basin lining — visible through the water and under the caustics.
  if (gt) applyStoneMaps(floorMat, gt.basin, { normalScale: 0.45 });
  const floor = new T.Mesh(floorGeo,floorMat);
  floor.rotation.x=-Math.PI/2; floor.position.y=levels.floorY;
  scene.scene.add(floor); scene._poolObjects.push(floor);

  // Island tops: solid deck at kerb height inside each hole.
  poolHoles.forEach(hole => {
    const top = new T.Mesh(poolShapeGeometry(T, hole), deckMat);
    top.rotation.x = -Math.PI / 2; top.position.y = levels.kerbY; top.receiveShadow = true;
    scene.scene.add(top); scene._poolObjects.push(top);
  });

  // AF-NEXT-010: extra basins — floor, walls, coping and island tops at their own levels.
  scene._extraBasins.forEach(b => buildExtraBasin(scene, b, { wallMat, copingMat, floorMat, deckMat }));

  // The helper grid under the deck of a centred pool; a site-origin blank site has its floor grid on the ground instead.
  if (!(site && scene._blankSite)) {
    const gridHelper = new T.GridHelper(40,40,0x263447,0x101b29);
    gridHelper.material.transparent = true;
    gridHelper.material.opacity = 0.32;
    gridHelper.position.y=-0.5; scene.scene.add(gridHelper); scene._poolObjects.push(gridHelper);
  }

  // The shadow frustum is sized from the pool, which only exists now.
  scene._refitShadows();
}

/** The wall material of a round pool: the stone of the other walls, mapped round a cylinder and seen from both sides. */
function roundWallMaterial(T, wallMat, gt) {
  const m = wallMat.clone();
  if (gt) { applyStoneMaps(m, gt.wallCyl, { normalScale: 0.6 }); m.metalness = 0.08; }
  m.side = T.DoubleSide;
  return m;
}

/** Wall of a round pool standing at round.{x, z}: from its floor to its kerb, as smooth as a centred round pool's. */
function roundWall(T, round, levels, material) {
  const shell = new T.Mesh(new T.CylinderGeometry(round.radius, round.radius, levels.wallHeight, ROUND_POOL_SEGMENTS, 1, true), material);
  shell.name = "Round pool wall";
  shell.position.set(round.x, levels.wallCenterY, round.z);
  shell.castShadow = true;
  return shell;
}

/** Coping of a round pool: a stone ring 0.22 m wide and 0.09 m high on the kerb, the section a polygon pool's coping has. */
function roundCoping(T, round, levels, copingMat) {
  const r0 = Math.max(0.01, round.radius - 0.11), r1 = round.radius + 0.11, n = ROUND_POOL_SEGMENTS;
  const group = new T.Group();
  group.name = "Round pool coping";
  const top = new T.Mesh(new T.RingGeometry(r0, r1, n, 1), copingMat);
  top.rotation.x = -Math.PI / 2; top.position.y = 0.045;
  const outer = new T.Mesh(new T.CylinderGeometry(r1, r1, 0.09, n, 1, true), copingMat);
  const innerMat = copingMat.clone(); innerMat.side = T.BackSide;
  const inner = new T.Mesh(new T.CylinderGeometry(r0, r0, 0.09, n, 1, true), innerMat);
  group.add(top, outer, inner);
  group.position.set(round.x, levels.copingY, round.z);
  return group;
}

/**
 * The empty space of a blank site: a plain matte ground that light and shadows can land on, a floor
 * grid (1 m cells, heavier lines every 10 m) and the two axis lines through the origin, as in a 3D
 * modelling program. The grid is a viewport aid: it is left out of baked films (bakeVideo overlays).
 */
export function buildEmptyGround(scene, { poolRadius, poolW, poolL, poolType }) {
  const T = scene.THREE;
  scene._poolRadius = poolRadius; scene._poolW = poolW; scene._poolL = poolL; scene._poolType = poolType;
  scene._poolPoints = []; scene._poolHoles = []; scene._extraBasins = [];
  scene._basinMask?.dispose?.();
  scene._basinMask = null;
  const levels = basinLevels(null);
  scene._poolFloorY = levels.floorY;
  scene._poolKerbY = levels.kerbY;

  addEmptyGround(scene);
  scene._refitShadows();
}

/**
 * The ground and floor grid of the empty space. With pools drawn in it (a site-origin project): `openings` is what
 * deckWithOpening cuts out of the ground, `pools` the world basins ([{ outer: [{x, y}] }]) the grid lines stop at.
 */
export function addEmptyGround(scene, openings = null, pools = []) {
  const T = scene.THREE;
  const ground = new T.Mesh(openings ? deckWithOpening(T, openings, EMPTY_GROUND_M) : new T.PlaneGeometry(EMPTY_GROUND_M, EMPTY_GROUND_M),
    new T.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.94, metalness: 0 }));
  ground.name = "Empty ground";
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true;
  scene.scene.add(ground); scene._poolObjects.push(ground);

  const rings = (pools || []).map((b) => b.outer).filter((r) => r?.length >= 3);
  const grid = new T.Group();
  grid.name = "Floor grid";
  const lines = (step, color, opacity, skip) => {
    const half = EMPTY_GRID_M / 2, pts = [];
    for (let v = -half; v <= half + 1e-6; v += step) {
      if (skip(Math.round(v))) continue;
      if (!rings.length) { pts.push(-half, 0, v, half, 0, v, v, 0, -half, v, 0, half); continue; }
      for (const [a, b] of gridLineOutside(rings, v, half, false)) pts.push(a, 0, v, b, 0, v);
      for (const [a, b] of gridLineOutside(rings, v, half, true)) pts.push(v, 0, a, v, 0, b);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    const mesh = new T.LineSegments(geo, new T.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: true }));
    grid.add(mesh);
    return mesh;
  };
  lines(1, 0x4a5563, 0.34, (v) => v % 10 === 0).name = "Grid 1 m";
  lines(10, 0x7c8a9c, 0.55, (v) => v === 0).name = "Grid 10 m";
  const axis = (color, x, z, name) => {
    const geo = new T.BufferGeometry();
    // The axis lines stop at a pool like the grid lines do.
    const pts = !rings.length ? [-x, 0, -z, x, 0, z]
      : gridLineOutside(rings, 0, EMPTY_GRID_M / 2, x === 0).flatMap(([a, b]) => (x === 0 ? [0, 0, a, 0, 0, b] : [a, 0, 0, b, 0, 0]));
    geo.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    const line = new T.LineSegments(geo, new T.LineBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    line.name = name; grid.add(line);
  };
  axis(0xe0535f, EMPTY_GRID_M / 2, 0, "X axis");   // red: X (east)
  axis(0x4f8fe6, 0, EMPTY_GRID_M / 2, "Z axis");   // blue: Z (plan Y)
  grid.position.y = 0.004;
  grid.visible = scene._floorGridWanted !== false;
  scene.scene.add(grid); scene._poolObjects.push(grid);
  scene._floorGrid = grid;
}
export const EMPTY_GROUND_M = 400, EMPTY_GRID_M = 200;

/**
 * The parts of one grid line that lie outside every pool: the line x = v (alongZ) or z = v, from -half to +half.
 * rings: pool outlines [{x, y}] (y = world z). Returns [[from, to], ...] along the line.
 */
export function gridLineOutside(rings, v, half, alongZ) {
  const cuts = [-half, half];
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      const a0 = alongZ ? p.x : p.y, a1 = alongZ ? q.x : q.y, b0 = alongZ ? p.y : p.x, b1 = alongZ ? q.y : q.x;
      if ((a0 > v) === (a1 > v)) continue;
      const t = b0 + ((v - a0) / (a1 - a0)) * (b1 - b0);
      if (t > -half && t < half) cuts.push(t);
    }
  }
  cuts.sort((a, b) => a - b);
  const inside = (t) => rings.some((ring) => {
    const x = alongZ ? v : t, z = alongZ ? t : v;
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if (((a.y > z) !== (b.y > z)) && (x < ((b.x - a.x) * (z - a.y)) / ((b.y - a.y) || 1e-12) + a.x)) c = !c;
    }
    return c;
  });
  const out = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i], b = cuts[i + 1];
    if (b - a < 1e-6 || inside((a + b) / 2)) continue;
    if (out.length && Math.abs(out[out.length - 1][1] - a) < 1e-9) out[out.length - 1][1] = b; else out.push([a, b]);
  }
  return out;
}

export function disposeSiteSurfaces(scene) {
  if (!scene._siteSurfaceGroup) return;
  scene._siteSurfaceGroup.traverse((object) => {
    object.geometry?.dispose?.();
    if (Array.isArray(object.material)) object.material.forEach((material) => material?.dispose?.());
    else object.material?.dispose?.();
  });
  scene._siteSurfaceGroup.parent?.remove(scene._siteSurfaceGroup);
  scene._siteSurfaceGroup = null;
}

export function buildSiteSurfaces(scene) {
  scene._disposeSiteSurfaces();
  if (!scene.scene || !Array.isArray(scene._siteSurfaces) || !scene._siteSurfaces.length) return;
  const T = scene.THREE;
  const group = new T.Group();
  group.name = "Engineering Site Surfaces";

  const presets = {
    grass:  { color: 0x4f8a3c, roughness: 0.96, metalness: 0.0 },
    paving: { color: 0x999287, roughness: 0.82, metalness: 0.03 },
    soil:   { color: 0x775137, roughness: 1.0, metalness: 0.0 },
    rock:   { color: 0x6f747b, roughness: 0.9, metalness: 0.02 },
    sand:   { color: 0xc4ad78, roughness: 1.0, metalness: 0.0 },
  };

  scene._siteSurfaces.forEach((surface, surfaceIndex) => {
    const points = Array.isArray(surface?.points) ? surface.points : [];
    if (surface?.visible === false || points.length < 3) return;
    const shape = new T.Shape();
    shape.moveTo(Number(points[0].x || 0), -Number(points[0].z || 0));
    points.slice(1).forEach((point) => shape.lineTo(Number(point.x || 0), -Number(point.z || 0)));
    shape.closePath();

    const preset = presets[surface.type] || presets.grass;
    const material = new T.MeshStandardMaterial({
      color: surface.color || preset.color,
      roughness: preset.roughness,
      metalness: preset.metalness,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    // Site-origin project: the pools are cut out of the ground drawn round or across them (surfaceCut.js),
    // so paving round a pool does not cover its water. Any other project keeps the plain outline.
    const cut = scene._sitePools
      ? cutGroundGeometry(points.map((p) => [Number(p.x || 0), Number(p.z || 0)]), scene._sitePools.all.map((b) => b.outer.map((q) => [q.x, q.y])), 0, T)
      : undefined;
    if (cut === null) return;                       // the whole surface lies in a pool
    const mesh = new T.Mesh(cut || new T.ShapeGeometry(shape), material);
    mesh.name = surface.label || `Site Surface ${surfaceIndex + 1}`;
    if (!cut) mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.012 + Math.max(-0.01, Math.min(2, Number(surface.elevation || 0)));
    mesh.receiveShadow = true;
    group.add(mesh);

    const borderPoints = points.map((point) => new T.Vector3(
      Number(point.x || 0),
      mesh.position.y + 0.008,
      Number(point.z || 0),
    ));
    borderPoints.push(borderPoints[0].clone());
    const border = new T.Line(
      new T.BufferGeometry().setFromPoints(borderPoints),
      new T.LineBasicMaterial({ color: material.color.clone().multiplyScalar(1.35) }),
    );
    border.name = `${mesh.name} Border`;
    group.add(border);
  });

  scene._siteSurfaceGroup = group;
  scene.scene.add(group);
}

export function buildWaterSurface(scene) {
  const T=scene.THREE;
  scene._syncHeightFieldPool();
  // Ground drawn on the site has the pools cut out of it: lay it again when the pools of a site-origin project change.
  const cutKey = scene._sitePools ? JSON.stringify(scene._sitePools.all.map((b) => b.outer)) : "";
  if ((scene._groundCutKey || "") !== cutKey) {
    scene._groundCutKey = cutKey;
    if (scene._siteSurfaces?.length) scene._buildSiteSurfaces?.();
  }
  if (scene.waterSurface?.parent) scene.waterSurface.parent.remove(scene.waterSurface);
  const segs=48;
  // Both shapes use a tessellated PLANE; a circular basin is cut to shape in the
  // fragment stage. CircleGeometry is a fan with vertices only on its rim, so it
  // had no interior to displace — round pools were flat no matter how the waves
  // were tuned, and ripples would have been invisible on them entirely.
  const geo = scene._sitePools
    ? siteWaterGeometry(T, scene._sitePools.all, scene._basinMask)   // site-origin project: each pool where it lies, round ones with a round edge
    : scene._poolType==='circular'
    ? new T.PlaneGeometry(scene._poolRadius*2, scene._poolRadius*2, 96, 96)
    : scene._poolType==='freeform' && scene._extraBasins?.length
      ? maskedWaterGeometry(T, scene._basinMask, 160)       // every basin, islands cut out
      : scene._poolType==='freeform'
        ? clipGeometryToMask(polygonWaterGeometry(T, scene._poolPoints, 112), scene._basinMask)
        : new T.PlaneGeometry(scene._poolW, scene._poolL, segs, segs);

  scene.waterMat = new T.ShaderMaterial({
    vertexShader: WATER_VERT_V2, fragmentShader: WATER_FRAG_V2,
    transparent:true, side:T.FrontSide, depthWrite:false,
    uniforms:{
      uTime:           {value:0},
      uIntensity:      {value:1.0},
      uWind:           {value:0},
      uLightColor:     {value:new T.Color(0x0066ff)},
      uLightIntensity: {value:0.5},
      uDeepColor:      {value:new T.Color(0x010c1c)},
      uShallowColor:   {value:new T.Color(0x0c3558)},
      uSkyColor:       {value:new T.Color(0x030810)},
      uRoughness:      {value:0.3},
      uCameraPos:      {value:new T.Vector3()},
      // Planar reflection. Strength stays 0 until a probe has actually rendered a
      // frame, so the water falls back to the flat sky term rather than sampling an
      // empty target and going black.
      uReflectTex:      {value: scene._reflection ? scene._reflection.texture : null},
      uReflectMatrix:   {value: scene._reflection ? scene._reflection.textureMatrix : new T.Matrix4()},
      uReflectStrength: {value: 0.0},
      // Refraction onto the basin floor + the impact-ripple ring buffer (R3).
      uFloorTex:    {value: scene._groundTex?.basin?.map || null},
      uHasFloorTex: {value: scene._groundTex?.basin?.map ? 1.0 : 0.0},
      uFloorY:      {value: scene._poolFloorY ?? -0.45},
      uFloorScale:  {value: 2.0},
      // Water's extinction coefficients: red is absorbed roughly an order of
      // magnitude faster than blue, which is why depth reads blue-green.
      uAbsorb:      {value: new T.Vector3(0.46, 0.09, 0.06)},
      uPoolShape:   {value: new T.Vector4(
        scene._poolType === 'circular' ? 1 : 0,
        scene._poolRadius || 6, scene._poolW || 12, scene._poolL || 8)},
      uRipples:     {value: Array.from({length: MAX_RIPPLES}, () => new T.Vector4())},
      uRippleCount: {value: 0},
      uHeightTex:   {value: scene._heightTex || null},
      uHeightEnabled: {value: scene._heightTex ? 1.0 : 0.0},
      uHeightTexel: {value: 1 / Math.max(1, scene._heightField?.resolution || 1)},
      uWaveExtent:  {value: scene._heightField?.extent || 32},
      uWaveCenter:  {value: new T.Vector2(scene._heightField?.centerX || 0, scene._heightField?.centerZ || 0)},
      uWaveHeightScale: {value: scene._heightField?.maxHeight || 0.22},
      ...scene._fieldLights.uniforms,
    }
  });
  scene.waterSurface = new T.Mesh(geo, scene.waterMat);
  scene.waterSurface.rotation.x=-Math.PI/2;
  scene.waterSurface.position.y=0.02;
  if (scene._noPool) {
    // No pool was drawn: the surface is kept for the code that reads it but never drawn. An
    // invisible parent holds it, since the depth and mirror passes switch its own flag back on.
    if (!scene._noPoolHolder) { scene._noPoolHolder = new T.Group(); scene._noPoolHolder.name = "No pool"; scene._noPoolHolder.visible = false; }
    if (!scene._noPoolHolder.parent) scene.scene.add(scene._noPoolHolder);
    scene._noPoolHolder.add(scene.waterSurface);
  } else scene.scene.add(scene.waterSurface);
  // Environment is built before the water on init; initialize these here too.
  scene._setWaterPalette();
}

/**
 * Water of the pools of a site-origin project, one mesh: a round pool is a disc with a true round edge, any other
 * a grid cut to its outline (islands cut out with the shared basin mask). Each pool has its own depth shading (uv).
 */
export function siteWaterGeometry(T, basins = [], mask = null) {
  const parts = basins.map((b) => {
    if (b.round && !(b.holes || []).length) return discWaterGeometry(T, b.round);
    const box = poolPolygonBounds(b.outer);
    if (!box) return null;
    // About 12 cm cells for a small pool, never more than 112 along the longer side.
    const res = Math.max(24, Math.min(112, Math.round(Math.max(box.width, box.length) / 0.12)));
    return clipGeometryToMask(polygonWaterGeometry(T, b.outer, res), mask);
  }).filter(Boolean);
  return mergeFlatGeometries(T, parts);
}

/** One extra basin of a multi-basin design (world-centred plan rings, own levels). */
export function buildExtraBasin(scene, basin, { wallMat, copingMat, floorMat, deckMat }) {
  const T = scene.THREE;
  const levels = basinLevels(basin);
  const add = (mesh) => { scene.scene.add(mesh); scene._poolObjects.push(mesh); return mesh; };
  // A round pool of a site-origin project (basin.round): a round wall and coping; only its islands are built from corners.
  const rings = basin.round ? [...(basin.holes || [])] : [basin.outer, ...(basin.holes || [])];
  const wall = new T.Group();
  if (basin.round) {
    wall.add(roundWall(T, basin.round, levels, roundWallMaterial(T, wallMat, scene._groundTex || null)));
    wall.add(roundCoping(T, basin.round, levels, copingMat));
  }
  rings.flatMap(ring => poolPerimeterSegments(ring)).forEach(segment => {
    const side = new T.Mesh(new T.BoxGeometry(segment.length + 0.14, levels.wallHeight, 0.18), wallMat);
    side.position.set(segment.x, levels.wallCenterY, segment.z);
    side.rotation.y = -segment.rotation;
    side.castShadow = true;
    wall.add(side);
    const coping = new T.Mesh(new T.BoxGeometry(segment.length + 0.12, 0.09, 0.22), copingMat);
    coping.position.set(segment.x, levels.copingY, segment.z);
    coping.rotation.y = -segment.rotation;
    wall.add(coping);
  });
  add(wall);
  const floor = add(new T.Mesh(poolShapeGeometry(T, basin.outer, basin.holes || []), floorMat));
  floor.rotation.x = -Math.PI / 2; floor.position.y = levels.floorY;
  (basin.holes || []).forEach(hole => {
    const top = add(new T.Mesh(poolShapeGeometry(T, hole), deckMat));
    top.rotation.x = -Math.PI / 2; top.position.y = levels.kerbY; top.receiveShadow = true;
  });
}

/**
 * Basin heights from optional geometry fields. Defaults are the historical constants
 * (floor -0.45 m, kerb 0.45 m, wall 0.9 m centred on y = 0, coping at 0.46 m).
 */
export function basinLevels(geometry = {}) {
  const fl = Number(geometry?.floorLevel);
  const floorY = Number.isFinite(fl) && fl < 0 ? Math.max(-10, fl) : -0.45;
  const wh = Number(geometry?.wallHeight);
  const wallHeight = Number.isFinite(wh) && wh > 0 ? Math.min(10, wh) : 0.45 - floorY;
  const kerbY = floorY + wallHeight;
  return { floorY, wallHeight, wallCenterY: floorY + wallHeight / 2, kerbY, copingY: kerbY + 0.01 };
}

/**
 * AF-CAD-011 wiring: show (or replace / clear) the locked CAD underlay on the ground
 * plane. Rebuilds only when the underlay's `items` or the pool centre changes; a
 * visibility-only change re-syncs the existing batches.
 *
 * @param {object|null} underlay  engineeringStore.cadUnderlay (plan frame)
 * @param {object} opts { toWorld: plan {x,y} → world {x,z}, centerKey: string }
 */
export function setCadUnderlay(scene, underlay, { toWorld, centerKey = "" } = {}) {
  const items = underlay?.items || null;
  const prev = scene._cadUnderlay;
  if (prev && prev.items === items && prev.centerKey === centerKey) {
    prev.group.applyVisibility(underlay);
    return prev.group;
  }
  if (prev) { prev.group.parent?.remove(prev.group); prev.group.dispose(); }
  scene._cadUnderlay = null;
  if (!scene.scene || !items?.length) return null;
  const group = createCadUnderlay3D(underlay, { toWorld, elevation: 0.015 });
  scene.scene.add(group);
  scene._cadUnderlay = { group, items, centerKey };
  return group;
}
