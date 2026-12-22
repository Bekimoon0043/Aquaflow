// AquaFlow project → render scene. Uses AquaFlow Studio's own loaders and show code (imported from
// ../../frontend/src), so what is rendered is exactly what the Studio and the PLC would play.
import { swingGroups } from "./swing.js";
import * as THREE from "three";
import { openProjectBytes, parsePackage } from "@af/project/projectPersistence.js";
import { takeAttachedAudio } from "./audio.js";
import useEngineeringStore from "@af/store/engineeringStore.js";
import { useShowStore } from "@af/store/showStore.js";
import useProjectStore from "@af/store/projectStore.js";
import { poolCenter, engineeringToWorld } from "@af/engineering/geometryContract.js";
import { basinsInWorld } from "@af/engineering/basins.js";
import { poolShape, basinPolygon, showJets } from "@af/components/panels/designer/easy/sceneData.js";
import { outletsOf } from "@af/components/panels/designer/easy/EasyScene.js";
import { roleOf, effectOf, lightColorOf, flameOf } from "@af/fx/easyDesigner.js";
import { createShowHistory } from "@af/components/preview/studio/showHistory.js";
import { createFullShowPreview, previewPlanProject } from "@af/show/fullShowPreview.js";
import { normalizeCameraTrack, sampleCameraTrack } from "@af/components/preview/camera/cameraTrack.js";
import { ModelLayer } from "@af/components/preview/modelLibrary.js";
import { buildWaterFeatures, weirsOf } from "./waterFeatures.js";
import { SceneGraph } from "@af/components/preview/editor/sceneGraph.js";
import { importSiteModels } from "@af/components/preview/editor/fixtureBridge.js";
import { isFlow, flowInWorld, drapeFlow } from "@af/engineering/waterFlow.js";
import { surfaceGrid } from "@af/components/preview/flowSurface.js";

const RAD = Math.PI / 180, num = (v, d = 0) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : d);

/** Flat timeline clips → show-frame clips. */
export function clipsOf(tracks) {
  return (tracks || []).flatMap((t) => (t.clips || []).map((c) => { const start = num(c.startTime ?? c.start), d = num(c.duration); return { ...c, fixtureId: c.fixtureId || t.fixtureId, type: c.type || t.type, start, end: start + d }; }));
}

const ringDirs = new Map();
/** Outlets of a jet now. Ring heads get their separate fine arcs; everything else as in the Studio. */
export function outletsFor(j, t, source) {
  if (j.virtual) return [{ th: 0, ph: 0, spread: 0.35, k: 0 }];
  if (j.swing) { const n = j.axes >= 3 ? Math.max(1, j.outlets || 1) : 1; return Array.from({ length: n }, (_, k) => ({ th: 0, ph: 0, spread: 0.02, splay: (j.splayDeg || 0) * RAD, k })); }
  if (j.kind === "ring" && !j.bell) {
    const n = j.outlets > 1 ? j.outlets : 30, th = j.aimTiltDeg > 0 ? j.aimTiltDeg * RAD : 0.42, key = `${n}|${th}`;
    if (!ringDirs.has(key)) ringDirs.set(key, Array.from({ length: n }, (_, i) => ({ th, ph: (i * 2 * Math.PI) / n, spread: 0.010 })));
    return ringDirs.get(key);
  }
  if (j.kind === "basket") return outletsOf({ ...j, motion: null }, t, j.rot, source).map((o) => ({ ...o, ph: o.ph0 + t * 2.4 }));
  return outletsOf({ ...j, motion: null }, t, j.rot, source).map((o) => (o.foam ? { ...o, spread: 0.16 } : o));
}

/** A fixture that has no nozzle of its own and stands outside the water lights the site. */
function siteLight(f, p) {
  const e = f.engineering || {}, type = String(f.type);
  const moving = /moving_head/i.test(type), tilt = num(e.aimTiltDeg ?? e.aimDeg, 0) * RAD, az = num(e.aimAzimuthDeg, num(f.rotation)) * RAD;
  const half = Math.max(3, num(e.beamAngleDeg, moving ? 12 : 40) / 2) * RAD, watts = num(e.powerW, num(e.wattage, num((type.match(/(\d+)w/i) || [])[1], 50)));
  return { id: f.id, x: p.x, y: num(f.z) + num(e.mountHeightM, 0.15), z: p.z, rot: num(f.rotation) * RAD, moving, color: lightColorOf(f), half, dir: [Math.sin(tilt) * Math.cos(az), Math.cos(tilt), Math.sin(tilt) * Math.sin(az)], range: num(e.throwM, 10 + watts * 0.12), power: (watts * 0.9) / Math.max(0.25, half * 2) };
}

/** Pure part: engineering data + show source → what the engine draws. */
/**
 * The project's water features plus those of the copy a site model keeps (props.waterFeatures) that the
 * project no longer lists: an older Studio dropped the list on save, and a newer one then adds to an empty list.
 */
export function withKept(features, keptCopy) {
  const ids = new Set((features || []).map((f) => f?.id));
  return [...(features || []), ...(Array.isArray(keptCopy) ? keptCopy : []).filter((f) => f && !ids.has(f.id))];
}

export function buildRenderScene({ fixtures, geometry, params, poolType, basins, source, hasModels = false, waterFeatures = [], options = {} }) {
  const center = poolCenter(geometry, params, poolType), pool = poolShape(geometry, params, poolType, center);
  const at = (f) => engineeringToWorld(f, center), byId = new Map(fixtures.map((f) => [f.id, f]));
  const visible = fixtures.filter((f) => f.visible !== false), isScreen = (f) => /water_?screen/i.test(f.type), isWeir = (f) => /cascade_weir|cascade_curtain|weir|spillway/i.test(f.type);
  // Pools stand at their own water level; rivers slope. A fixture without a height sits at the water it stands in.
  const levels = new Map((basins || []).map((b) => [b.id, num(b.waterLevel)]));
  const ring = basinsInWorld(basins || [], center).map((b) => ({ ...b, level: levels.get(b.id) || 0 }));
  const world = (pts) => (pts || []).map((q) => ({ ...q, x: q.x - center.cx, z: (q.y ?? q.z) - center.cy }));
  const feats = (waterFeatures || []).map((f) => ({ ...f, path: world(f.path), lip: world(f.lip), top: world(f.top) }));
  // Water the designer drew over the site (type "flow"): world frame, every number in range. The engine wets the surfaces under it.
  const flows = (waterFeatures || []).filter(isFlow).map((f) => flowInWorld(f, (q) => ({ x: q.x - center.cx, z: q.y - center.cy }))).filter(Boolean);
  const rivers0 = buildWaterFeatures(feats.filter((f) => f.type === "river"), {}).surfaces;
  // Pools may lie inside pools (the bowls of a sculpture in a lake): the highest water not above `below` wins.
  const levelAt = (x, z, below = Infinity) => {
    let best = -Infinity; for (const b of ring) if (b.level <= below && b.level > best && inside(b.outer.map((q) => ({ x: q.x, z: q.y })), x, z) && !(b.holes || []).some((h) => inside(h.map((q) => ({ x: q.x, z: q.y })), x, z))) best = b.level;   // an island is not water
    for (const r of rivers0) if (inside(r.outline, x, z)) { const lv = r.levelAt(x, z); if (lv <= below && lv > best) best = lv; }
    return best > -Infinity ? best : 0;
  };
  const water = buildWaterFeatures(feats, { weirs: weirsOf(visible, at, levelAt), source });
  const baseY = (f, p) => (num(f.z) !== 0 ? num(f.z) : levelAt(p.x, p.z));
  const jets = showJets(visible.filter((f) => !isScreen(f) && !isWeir(f))).map((j) => {
    const f = byId.get(j.id), p = at(f), e = f.engineering || {};
    return { ...j, label: f.label || f.id, uuid: f.uuid || null, zone: f.zone || null, x: p.x, z: p.z, water: levelAt(p.x, p.z, num(f.z) !== 0 ? num(f.z) + 0.3 : Infinity), y: baseY(f, p) + (j.swing ? 0.1 : 0.06), H: Math.max(0.15, j.nominalHeightM), rot: num(f.rotation) * RAD, lamp: -1, foam: j.kind === "geyser" || /foam|bubbl/i.test(f.type), outletCount: j.kind === "ring" ? 30 : 1, stemM: num(e.streamDiameterM, 0) };
  });
  const jetOfLight = new Map(); jets.forEach((j, i) => { if (j.lightId && !jetOfLight.has(j.lightId)) jetOfLight.set(j.lightId, i); });
  const outlines = ring.length ? ring.map((b) => ({ outer: b.outer.map((p) => ({ x: p.x, z: p.y })), holes: (b.holes || []).map((h) => h.map((p) => ({ x: p.x, z: p.y }))), level: b.level })) : [{ outer: basinPolygon(pool).map(([x, z]) => ({ x, z })), holes: [], level: 0 }];
  const inWater = (p) => outlines.some((b) => inside(b.outer, p.x, p.z) && !b.holes.some((h) => inside(h, p.x, p.z))) || water.surfaces.some((r) => inside(r.outline, p.x, p.z));
  const lamps = [], spots = [];
  for (const f of visible) {
    if (roleOf(f) !== "light") continue; const p = at(f), ji = jetOfLight.has(f.id) ? jetOfLight.get(f.id) : -1;
    if (ji < 0 && (/spot|moving|linear|wash|flood|par/i.test(f.type) || !inWater(p))) { spots.push(siteLight(f, p)); continue; }
    const top = num(f.z); lamps.push({ id: f.id, x: p.x, z: p.z, y: top > 0.1 ? top : levelAt(p.x, p.z) - 0.25, H: ji >= 0 ? jets[ji].H : 1, jet: ji, color: lightColorOf(f) });
  }
  const lampRow = new Map(lamps.map((l, i) => [l.id, i])); jets.forEach((j) => { if (j.lightId && lampRow.has(j.lightId)) j.lamp = lampRow.get(j.lightId); });
  // Spray of tall falls: mist that is not a nozzle, coloured by the nearest pool lamp.
  for (const m of water.mists) { let li = -1, bd = 6; lamps.forEach((l, i) => { const d = Math.hypot(l.x - m.x, l.z - m.z); if (d < bd) { bd = d; li = i; } }); jets.push({ id: m.id, kind: "mist", x: m.x, z: m.z, water: m.y, y: m.y + 0.1, H: m.H, rot: 0, lamp: li, foam: false, outletCount: 1, stemM: 0, virtual: true, mistK: 0.45, levelOf: m.level01 }); }
  for (const s of water.splashes) { let li = -1, bd = 1.2; lamps.forEach((l, i) => { const d = Math.hypot(l.x - s.x, l.z - s.z); if (d < bd) { bd = d; li = i; } }); jets.push({ id: s.id, kind: "mist", x: s.x, z: s.z, water: s.y, y: s.y + 0.03, H: s.H * 1.6, rot: 0, lamp: li, foam: false, outletCount: 1, stemM: 0, virtual: true, weight: 0.35, mistK: 0.3, levelOf: s.level01 }); }
  const flames = []; for (const f of visible) if (effectOf(f) === "flame") { const p = at(f); flames.push({ id: f.id, x: p.x, z: p.z, water: levelAt(p.x, p.z), y: baseY(f, p) + 0.1, H: flameOf(f).heightM, row: jets.length + flames.length, kind: "flame" }); }
  const rows = [...jets, ...flames];           // history rows: jets, then flames
  const screens = visible.filter(isScreen).map((f) => { const p = at(f), e = f.engineering || {}, h = num(e.jetHeightM, num(e.screenHeightM, 8)), w = num(e.screenWidthM, h * 2); return { id: f.id, x: p.x, z: p.z, y: baseY(f, p), rotation: -num(f.rotation) * RAD, width: w, height: h, level: (t) => source.level(f.id, t), tint: [1, 0.6, 0.14] }; });
  const env = [...(options.environment === false || hasModels ? [] : defaultSite(outlines)), ...water.banks];
  return { center, pool, jets: Object.assign(jets, {}), rows, lamps, spots, flames, screens, basins: outlines, rivers: water.surfaces, sheets: water.sheets, stirs: water.stirs, flows, levelAt, streetLamps: options.streetLamps || [], glows: options.glows || [], envMeshes: env, models: null, source, outletsFor: (j, t) => outletsFor(j, t, source) };
}

/**
 * Beds for flows drawn on open ground. Bare ground has no geometry here, so a flow with nothing under it
 * (no site model, no paving) gets a flat patch of dark stone at its clicked levels for the water to run over.
 * roots: what the scene stands on (Object3D). Returns site meshes for scene.envMeshes.
 */
export function flowBeds(flows, roots = []) {
  const out = [];
  for (const flow of flows || []) {
    if (surfaceGrid(THREE, flow, roots).hits) continue;
    const d = drapeFlow(flow, null, { lift: 0 }), g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(d.positions, 3)); g.setIndex(new THREE.BufferAttribute(d.indices, 1)); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: 0x3b3936, roughness: 0.85 }); m.name = "flow bed stone";
    const o = new THREE.Mesh(g, m); o.name = `flow bed ${flow.id || ""}`.trim(); o.userData.flowBed = flow.id || true; out.push(o);
  }
  return out;
}

export function inside(poly, x, z) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c; } return c; }

/** A project without site models still stands somewhere: coping, paving, grass. */
function defaultSite(basins) {
  const mat = (name, color, roughness) => { const m = new THREE.MeshStandardMaterial({ color, roughness }); m.name = name; return m; };
  let R = 0; for (const b of basins) for (const p of b.outer) R = Math.max(R, Math.hypot(p.x, p.z));
  const plane = (r0, r1, y, kind, m) => { const s = new THREE.Shape(); s.absarc(0, 0, r1, 0, 2 * Math.PI); if (r0 > 0) { const h = new THREE.Path(); h.absarc(0, 0, r0, 0, 2 * Math.PI, true); s.holes.push(h); } else for (const b of basins) s.holes.push(new THREE.Path(b.outer.map((p) => new THREE.Vector2(p.x, -p.z)))); const g = new THREE.ShapeGeometry(s, 96); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); const o = new THREE.Mesh(g, m); o.userData.kind = kind; return o; };
  const out = [plane(0, R * 1.5 + 6, 0.18, 1, mat("paving", 0x8a8580, 0.6)), plane(R * 1.5 + 6, R * 1.5 + 260, 0.14, 2, mat("grass", 0x2c4a1c, 1))];
  for (const b of basins) {
    const n = b.outer.length, pos = []; const cop = 0.35; let area = 0; b.outer.forEach((p, i) => { const q = b.outer[(i + 1) % n]; area += p.x * q.z - q.x * p.z; }); const sg = area > 0 ? 1 : -1;
    const nrm = (i) => { const a = b.outer[(i + n - 1) % n], c = b.outer[(i + 1) % n]; const dx = c.x - a.x, dz = c.z - a.z, l = Math.hypot(dx, dz) || 1; return [(dz / l) * sg, (-dx / l) * sg]; };
    for (let i = 0; i < n; i++) { const p = b.outer[i], q = b.outer[(i + 1) % n], a = nrm(i), c = nrm((i + 1) % n); const A = [p.x, p.z], B = [q.x, q.z], C = [q.x + c[0] * cop, q.z + c[1] * cop], D = [p.x + a[0] * cop, p.z + a[1] * cop]; const h = 0.30; const quad = (a1, y1, b1, y2, c1, y3, d1, y4) => pos.push(a1[0], y1, a1[1], b1[0], y2, b1[1], c1[0], y3, c1[1], a1[0], y1, a1[1], c1[0], y3, c1[1], d1[0], y4, d1[1]); quad(A, h, B, h, C, h, D, h); quad(A, -0.4, B, -0.4, B, h, A, h); quad(D, 0, C, 0, C, h, D, h); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); g.computeVertexNormals(); const o = new THREE.Mesh(g, mat("stone coping", 0xb9b2a6, 0.5)); o.userData.kind = 3; out.push(o);
  }
  return out;
}

/** Open .aqua / .aquapkg bytes and build everything the program needs. */
export async function loadRenderProject(bytes, name = "project.aquapkg") {
  await openProjectBytes({ bytes, name });
  const eng = useEngineeringStore.getState(), show = useShowStore.getState(), doc = useProjectStore.getState();
  let raw = null, files = null; try { ({ data: raw, files } = parsePackage(bytes)); } catch { try { raw = JSON.parse(new TextDecoder().decode(bytes)); } catch { /* loader already checked it */ } }
  // The Show Programmer's clips are the show; an old project only has the flat timeline.
  const programmed = raw?.programmer?.timelineClips || []; let clips = clipsOf(show.timelineTracks), skipped = 0, source = { fixtures: eng.fixtures, clips };
  if (programmed.length) { const plan = createFullShowPreview(programmed, eng.fixtures, "render", { skipUnsupported: true }); clips = plan.visualClips; skipped = plan.skippedClips || 0; source = previewPlanProject(plan, eng.fixtures); }
  const duration = clips.reduce((m, c) => Math.max(m, c.end), 1), history = createShowHistory(source);
  const root = new THREE.Scene(), layer = new ModelLayer(THREE, root), graph = new SceneGraph();
  const warnings = skipped ? [`${skipped} clips use a channel the 3D view cannot show and are left out.`] : []; const warn = console.warn; console.warn = (...a) => { if (String(a[0]).includes("ModelLayer")) warnings.push(`Model not loaded: ${a[1]?.message || a[1]}`); warn(...a); };
  try { importSiteModels(graph, eng.siteModels || []); await layer.syncGraph(graph); } finally { console.warn = warn; }
  layer.root.updateMatrixWorld(true);
  // Optional block written by design scripts: look, street lamps, glows, views, water-screen pictures. A Studio that does not know
  // it (or water features) drops it when it saves the project, so design scripts also keep a copy in a site model's props,
  // which every Studio keeps: props.renderStudio and props.waterFeatures.
  const kept = (key) => (eng.siteModels || []).map((m) => m?.props?.[key]).find((v) => v && (!Array.isArray(v) || v.length));
  const studio = raw?.renderStudio || kept("renderStudio") || {};
  const scene = buildRenderScene({ fixtures: eng.fixtures, geometry: eng.geometry, params: eng.params, poolType: eng.poolType, basins: eng.basins, source: history, hasModels: layer.instances.size > 0, waterFeatures: withKept([eng.waterFeatures, raw?.engineering?.water_features].find((v) => Array.isArray(v) && v.length) || [], kept("waterFeatures")), options: { streetLamps: studio.streetLamps, glows: studio.glows } });
  // Water running over a model (sculpture, rocks, a wall): its surfaces get a flowing water film.
  for (const [id, entry] of layer.instances) { const m = (eng.siteModels || []).find((x) => x.id === id), wf = m?.props?.waterFlow; if (!wf || !(num(wf.amount, 1) > 0)) continue; const lv = wf.fixtureId ? (t) => history.level(wf.fixtureId, t) : () => 1; entry.object.traverse((o) => { if (o.isMesh && (!wf.materials || [].concat(o.material).some((mt) => wf.materials.includes(mt.name)))) o.userData.waterFlow = { amount: num(wf.amount, 1), speed: num(wf.speed, 1), level: lv, materials: wf.materials || null, pools: Array.isArray(wf.pools) ? wf.pools : null, radial: wf.radial && Number.isFinite(wf.radial.x) && Number.isFinite(wf.radial.z) ? { x: wf.radial.x, z: wf.radial.z } : null }; }); }
  scene.envMeshes.push(...flowBeds(scene.flows, [layer.root, ...scene.envMeshes]));
  scene.models = layer.instances.size ? layer.root : null;
  await attachPictures(scene, studio, files, warnings);
  const track = normalizeCameraTrack(doc.render?.cameraTrack), song = await takeAttachedAudio(raw, files);
  const swing = swingGroups(scene.jets, [...(raw?.programmer?.studio?.groups || []), ...(eng.groups || []), ...(raw?.engineering?.groups || [])]);
  return { name: raw?.show?.name || name, scene, history, swing, duration: Math.max(duration, song ? Math.min(song.duration || 0, duration + 5) : 0), track, song, studio, layer, warnings,
    views: studio.views || [], cameraAt: (t) => (track.enabled && track.keys.length ? sampleCameraTrack(track, t) : null), counts: { jets: scene.jets.length, lamps: scene.lamps.length, clips: clips.length, models: layer.instances.size } };
}

async function attachPictures(scene, studio, files, warnings) {
  for (const s of scene.screens) {
    const list = (studio.pictures || []).filter((p) => !p.screen || p.screen === s.id), shown = [];
    for (const p of list) {
      const b = p.file && files?.get(p.file); if (!b) { warnings.push(`Water-screen picture missing: ${p.file}`); continue; }
      shown.push({ start: p.start ?? 0, end: p.end ?? 1e9, texture: await pictureTexture(new Blob([b])) });
    }
    s.picture = (t) => shown.find((p) => t >= p.start && t < p.end)?.texture || null;
  }
}
export async function pictureTexture(blob) { const img = await createImageBitmap(blob, { imageOrientation: "flipY" }); const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }

/** A good first view of any fountain: from the front, at a standing person's distance and above. */
export function defaultView(scene) {
  let R = 4, H = 2; for (const b of scene.basins) for (const p of b.outer) R = Math.max(R, Math.hypot(p.x, p.z)); for (const j of scene.jets) H = Math.max(H, Math.min(40, j.H));
  return { position: { x: R * 0.25, y: 1.7 + R * 0.28, z: R * 1.75 + H * 0.5 }, target: { x: 0, y: H * 0.3, z: 0 }, fov: 45 };
}
