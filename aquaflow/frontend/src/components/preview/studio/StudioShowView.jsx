// Studio renderer of the 3D preview: plays the show with the Easy Fountain Design renderer
// (EasyScene): particle water where every drop keeps the level and swing it left its nozzle
// with, bloom, a reflective rippled basin, indirect light from lit water and a night sky.
// It follows the preview clock and the project's camera track, and renders frame-exact video.

import * as THREE from "three";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { EasyScene } from "../../panels/designer/easy/EasyScene";
import { sitePool, basinPolygon, sceneItems, showJets, siteGround } from "../../panels/designer/easy/sceneData";
import { createShowHistory } from "./showHistory";
import { ModelLayer } from "../modelLibrary";
import { WaterFlowLayer } from "../waterFlowLayer";
import { worldFalls, worldFlows, worldRivers } from "../editor/waterFlowTool";
import { SceneGraph } from "../editor/sceneGraph";
import { importSiteModels } from "../editor/fixtureBridge";
import { previewPlanProject } from "../../../show/fullShowPreview";
import { poolCenter } from "../../../engineering/geometryContract";
import { useICANPreviewStore } from "../../../store/icanPreviewStore";
import { useShowStore } from "../../../store/showStore";
import useEngineeringStore from "../../../store/engineeringStore";
// LED screens and projector pictures (screenLayer.js, projectorMedia.js, mediaLibrary.js).
import { ScreenLayer } from "../screenLayer";
import { FacadeLayer } from "../facadeLayer";          // LED facade: pixels on the buildings (engineering/ledFacade.js)
import { createProjectorMedia } from "../projectorMedia";
import { rememberProjectMedia } from "../mediaLibrary";
import { screensOf } from "../../../engineering/mediaSurfaces";

const now = () => performance.now();
const btn = { padding: "4px 9px", borderRadius: 5, border: "1px solid #24405e", background: "rgba(11,18,32,0.9)", color: "#cde", fontSize: 11, cursor: "pointer" };

/** Clips of the show, in the show-frame shape: the active preview plan, else the timeline. */
function showClips(plan, timelineTracks) {
  if (plan?.visualClips?.length) return null;   // previewPlanProject handles it
  return (timelineTracks || []).flatMap((t) => (t.clips || []).map((c) => {
    const start = Number(c.startTime ?? c.start) || 0, dur = Number(c.duration) || 0;
    return { ...c, fixtureId: c.fixtureId || t.fixtureId, type: c.type || t.type, start, end: start + dur };
  }));
}

const StudioShowView = forwardRef(function StudioShowView({ cameraTrack, followCamera = true, song = null, render = {}, namedView = null, hidden = false, onClose }, ref) {
  const hostRef = useRef(null);
  const sceneRef = useRef(null);
  const loadRef = useRef(useEngineeringStore.getState().loadRevision);   // the project load this view last framed
  const fixtures = useEngineeringStore((s) => s.fixtures);
  const geometry = useEngineeringStore((s) => s.geometry);
  const params = useEngineeringStore((s) => s.params);
  const poolType = useEngineeringStore((s) => s.poolType);
  const blankSite = useEngineeringStore((s) => s.blankSite);   // blank site: no stand-in pool (sceneData.sitePool)
  const siteModels = useEngineeringStore((s) => s.siteModels);
  const objectTracks = useEngineeringStore((s) => s.objectTracks);   // movement of placed objects (animation/objectTrack.js)
  const siteSurfaces = useEngineeringStore((s) => s.siteSurfaces);   // ground drawn on the site (sceneData.siteGround)
  const waterFeatures = useEngineeringStore((s) => s.waterFeatures);
  const modelsRef = useRef(null);
  const flowsRef = useRef(null);
  const screensRef = useRef(null);                       // LED screens
  const mediaSurfaces = useEngineeringStore((s) => s.mediaSurfaces);
  const facadesRef = useRef(null);                       // LED facade
  const ledFacades = useEngineeringStore((s) => s.ledFacades);
  const mediaLibraryList = useEngineeringStore((s) => s.mediaLibrary);
  const plan = useICANPreviewStore((s) => s.plan);
  const timelineTracks = useShowStore((s) => s.timelineTracks);
  const [job, setJob] = useState(null);
  const [msg, setMsg] = useState("");

  const center = useMemo(() => poolCenter(geometry, params, poolType), [geometry, params, poolType]);
  const pool = useMemo(() => sitePool(geometry, params, poolType, center, blankSite), [geometry, params, poolType, center, blankSite]);
  const ground = useMemo(() => siteGround(siteSurfaces, center, blankSite, pool), [siteSurfaces, center, blankSite, pool]);
  const history = useMemo(() => {
    const clips = showClips(plan, timelineTracks);
    const project = clips ? { fixtures, clips } : previewPlanProject(plan, fixtures);
    return createShowHistory(project);
  }, [plan, timelineTracks, fixtures]);

  useEffect(() => {
    if (!hostRef.current) return undefined;
    // A large show (Bellagio: 1,214 jets) needs many more drops than a design view.
    const scene = new EasyScene(hostRef.current, {}, { maxParticles: 240000 });
    scene.setRealistic(true);
    sceneRef.current = scene;
    if (import.meta.env?.DEV) window.__aquaflowStudio = scene;
    // The site's 3D models (sculpture, buildings, the imported surroundings), as in the classic view.
    modelsRef.current = new ModelLayer(THREE, scene.scene);
    // Water flows the designer drew (engineering/waterFlow.js), lying on those models.
    flowsRef.current = new WaterFlowLayer(THREE, scene.scene);
    flowsRef.current.setSurfaces(() => modelsRef.current?.root.children || []);
    // The water hits those models: it splashes on them and drips from what it strikes from below (waterCollision.js).
    scene.collisionRoot = () => modelsRef.current?.root;
    // LED screens on the buildings and projector pictures: content and videos on the show clock (scene.time).
    const screens = new ScreenLayer(THREE, scene.scene, { source: "studio" });
    const projectors = createProjectorMedia();
    screensRef.current = screens;
    const glow = () => (screens.count ? screens.glowEmitters() : null);
    // LED facade: the same pixels as the editing view; their light is added to the screens' glow.
    const facades = new FacadeLayer(THREE, scene.scene, { source: "studio" });
    facadesRef.current = facades;
    const glowAll = () => [...(glow() || []), ...facades.glowEmitters()];
    const mediaFrame = () => {
      if (scene.surfaceLight && scene.surfaceLight.mediaResolver !== projectors.resolve) scene.surfaceLight.setMediaResolver(projectors.resolve);
      if (!!screens.count !== (scene.extraSurfaceEmitters === glow)) scene.setExtraSurfaceEmitters(screens.count ? glow : null);
      if (facades.count) {                                   // LED facade: on the show clock; a baked frame was prepared before
        scene.setExtraSurfaceEmitters(glowAll);
        const live = useICANPreviewStore.getState();
        facades.update(scene.time, { playing: !scene.baking && (live.active && live.plan ? live.playback === "playing" : useShowStore.getState().playbackState === "playing") });
      } else if (scene.extraSurfaceEmitters === glowAll) scene.setExtraSurfaceEmitters(screens.count ? glow : null);
      projectors.sweep();
      if (scene.baking) { if (screens.count) screens.update(scene.time, { playing: false }); return; }
      const site = useICANPreviewStore.getState();
      const playing = site.active && site.plan ? site.playback === "playing" : useShowStore.getState().playbackState === "playing";
      if (screens.count) screens.update(scene.time, { playing }); else projectors.sync(scene.time, playing, { source: "studio" });
    };
    scene.__prepareMediaFrame = async (t) => { await screens.prepareFrame(t); if (projectors.active()) await projectors.prepareFrame(t); };
    { const prepare = scene.__prepareMediaFrame; scene.__prepareMediaFrame = async (t) => { await prepare(t); if (facades.count) await facades.prepareFrame(t); }; }   // LED facade videos at the frame's time
    scene.onFrame = (dt) => { modelsRef.current?.advance(dt, scene.time); flowsRef.current?.advance(dt); try { mediaFrame(); } catch { /* draw without screens */ } };
    return () => { facades.dispose(); facadesRef.current = null; projectors.dispose(); screens.dispose(); screensRef.current = null; flowsRef.current?.dispose(); flowsRef.current = null; modelsRef.current?.dispose(); modelsRef.current = null; scene.dispose(); sceneRef.current = null; };
  }, []);

  // Animated objects and the clips of model files play at the show time of each frame (ModelLayer.advance).
  useEffect(() => { modelsRef.current?.setTracks(objectTracks); }, [objectTracks]);
  // Tipping buckets of water play equipment follow their dump nozzles in the show (playFeatures.js).
  useEffect(() => { if (modelsRef.current) { modelsRef.current.playLevel = (id, t) => history.level(id, t); modelsRef.current.invalidatePose(); } }, [history]);

  useEffect(() => {
    const layer = modelsRef.current;
    if (!layer) return;
    const graph = new SceneGraph();
    try { importSiteModels(graph, Array.isArray(siteModels) ? siteModels : []); } catch { /* a malformed model list shows no models */ }
    // The water is laid again once the models it lies on are loaded and in place.
    Promise.resolve(layer.syncGraph(graph)).then(() => flowsRef.current?.refresh(), () => {});
  }, [siteModels]);

  useEffect(() => {
    flowsRef.current?.sync(worldFlows({ waterFeatures, geometry, params, poolType }));
    flowsRef.current?.syncFalls(worldFalls({ waterFeatures, geometry, params, poolType }));
    flowsRef.current?.syncRivers(worldRivers({ waterFeatures, geometry, params, poolType }));
  }, [waterFeatures, geometry, params, poolType]);

  // LED screens of the project (engineering.media_surfaces), with the media they show.
  useEffect(() => {
    rememberProjectMedia(Array.isArray(mediaLibraryList) ? mediaLibraryList : []);
    screensRef.current?.sync(screensOf(mediaSurfaces));
  }, [mediaSurfaces, mediaLibraryList]);

  // LED facade of the project (engineering.led_facades).
  useEffect(() => { facadesRef.current?.sync(Array.isArray(ledFacades) ? ledFacades : []); }, [ledFacades, mediaLibraryList]);

  // A saved camera view chosen in the panel moves this camera too.
  useEffect(() => { if (namedView) sceneRef.current?.setView(namedView); }, [namedView]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    // Another project was opened: a fixed-origin site is framed where its pool lies (drawing or moving a pool never moves the view).
    const eng = useEngineeringStore.getState();
    if (eng.loadRevision !== loadRef.current) { loadRef.current = eng.loadRevision; if (eng.params?.siteOrigin === true) scene.reframeOnNextPool?.(); }
    scene.setData({ items: sceneItems(fixtures, center), links: [], jets: showJets(fixtures), effects: [], pool, ground,
      safetyBasin: basinPolygon(pool), haze: Number(render.laserHaze ?? 0.35), poolReflection: Number(render.poolReflection ?? 1),
      selectedId: null, selectedLinkId: null, showLinks: false, showLabels: false });
    scene.setShowSource(history);
  }, [fixtures, center, pool, ground, history, render.laserHaze, render.poolReflection]);

  useEffect(() => { sceneRef.current?.setMist(render.studioMist === true); }, [render.studioMist]);
  const jets = render.renderStudio?.look;   // "Jets" and "Jet thickness" of the Render tab
  useEffect(() => { sceneRef.current?.setJetLook({ smooth: jets?.jetLook === "smooth", width: jets?.jetWidth }); }, [jets?.jetLook, jets?.jetWidth]);

  useEffect(() => { sceneRef.current?.setCameraTrack(cameraTrack, followCamera); }, [cameraTrack, followCamera]);

  // Live playback follows the preview clock (else the timeline playhead).
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return undefined;
    scene.setClock(() => {
      const st = useICANPreviewStore.getState();
      if (st.active && st.plan) {
        const t = st.playback === "playing" ? Math.min(st.plan.duration, st.anchorPosition + (now() - st.anchorTime) / 1000) : st.position;
        history.prune(t);
        return t;
      }
      return Number(useShowStore.getState().playhead) || 0;
    });
    return () => scene.setClock(null);
  }, [history]);

  /** Frame-exact video through the app's encoder (video/bakedEncoder.js), with the song. */
  const renderVideo = async () => {
    const scene = sceneRef.current;
    if (!scene || job) return;
    const { planBake, frameShowTime, frameTimestamp } = await import("../../../video/bakedTimeline");
    const { openBakedEncoder } = await import("../../../video/bakedEncoder");
    const { createFrameCapture, gpuMaxSize, studioExportPixelRatio, chooseVideoDestination, cancelVideoDestination } = await import("../finalRender");
    const total = Number(plan?.duration) || Math.max(1, ...((timelineTracks || []).flatMap((t) => (t.clips || []).map((c) => (Number(c.startTime) || 0) + (Number(c.duration) || 0)))));
    const startS = Math.min(Math.max(0, Number(render.bakeStart) || 0), Math.max(0, total - 0.1));
    const durationS = Number(render.bakeDuration) > 0 ? Number(render.bakeDuration) : Math.max(0.1, total - startS);
    const bake = planBake({ resolution: render.exportResolution || "1080p", fps: render.exportFps || 30, startS, durationS, prerollS: 0 });
    const abort = { aborted: false };
    const started = Date.now();
    setJob({ frame: 0, frames: bake.frames, abort });
    setMsg("");
    scene.setClock(null);
    scene.baking = true;
    const canvas = scene.renderer.domElement;
    const keep = { w: hostRef.current.clientWidth, h: hostRef.current.clientHeight, pr: scene.renderer.getPixelRatio() };
    let destination = null;
    try {
      const pr = studioExportPixelRatio({ quality: render.exportQuality, previewRatio: keep.pr,
        width: bake.width, height: bake.height, maxSize: gpuMaxSize(scene) });
      const capture = pr !== 1 ? createFrameCapture(canvas, bake.width, bake.height) : null;
      scene.renderer.setPixelRatio(pr);
      scene.renderer.setSize(bake.width, bake.height, false);
      scene.composer?.setPixelRatio?.(pr);
      scene.composer?.setSize(bake.width, bake.height);
      scene.camera.aspect = bake.width / bake.height;
      scene.camera.updateProjectionMatrix();
      const encoder = await openBakedEncoder(capture?.canvas || canvas, bake, { audio: song?.file ? { file: song.file, loopS: song.loopS || 0 } : null });
      const name = `aquaflow-studio-${bake.width}x${bake.height}-${Date.now()}.${encoder.codec?.ext || "mp4"}`;
      destination = await chooseVideoDestination(name);
      if (!destination) { await encoder.cancel?.(); throw Object.assign(new Error("cancelled"), { name: "AbortError" }); }
      for (let i = 0; i < bake.frames; i++) {
        if (abort.aborted) { encoder.cancel?.(); throw Object.assign(new Error("cancelled"), { name: "AbortError" }); }
        await scene.__prepareMediaFrame?.(frameShowTime(bake, i));   // LED screen / projector videos exactly at this frame
        scene.renderAt(frameShowTime(bake, i), 1 / bake.fps);
        capture?.capture();
        await encoder.addFrame(frameTimestamp(bake, i), 1 / bake.fps);
        if (i % 15 === 0) { setJob((j) => j && { ...j, frame: i }); await new Promise((r) => setTimeout(r, 0)); }
      }
      const out = await encoder.finish();
      const url = URL.createObjectURL(out.blob);
      const a = document.createElement("a"); a.href = url; a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setMsg(`✓ ${bake.width}×${bake.height} · ${bake.fps} fps · ${bake.durationS.toFixed(1)} s · ${pr}× detail${encoder.hasAudio ? " · with music" : ""} · ${Math.round((Date.now() - started) / 1000)} s → ${destination.path || name}`);
    } catch (e) {
      cancelVideoDestination(destination);
      setMsg(e?.name === "AbortError" ? "Render cancelled." : `Render failed: ${e?.message || e}`);
    } finally {
      scene.baking = false;
      scene.renderer.setPixelRatio(keep.pr);
      scene.resize();
      setJob(null);
      scene.setClock(() => {
        const st = useICANPreviewStore.getState();
        return st.active && st.plan ? (st.playback === "playing" ? Math.min(st.plan.duration, st.anchorPosition + (now() - st.anchorTime) / 1000) : st.position)
          : Number(useShowStore.getState().playhead) || 0;
      });
    }
  };

  useImperativeHandle(ref, () => ({ renderVideo }));

  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 5, background: "#050b16", ...(hidden ? { visibility: "hidden", pointerEvents: "none" } : {}) }}>
      <div ref={hostRef} style={{ position: "absolute", inset: 0 }} />
      <div style={{ position: "absolute", left: 12, bottom: 12, display: "flex", gap: 6, alignItems: "center", zIndex: 6 }}>
        <span style={{ fontSize: 11, color: "#9fd8ff", background: "rgba(11,18,32,0.85)", padding: "4px 8px", borderRadius: 5 }}>Studio look</span>
        {!job && <button style={btn} onClick={renderVideo} title="Frame-exact video of the show in the Studio look, with the song (resolution, fps and range from Video export)">Render studio video</button>}
        {job && <><span style={{ fontSize: 11, color: "#cde" }}>Rendering {job.frame} / {job.frames}</span>
          <button style={btn} onClick={() => { job.abort.aborted = true; }}>Cancel</button></>}
        {onClose && !job && <button style={btn} onClick={onClose} title="Back to the classic renderer">Classic view</button>}
        {msg && <span data-testid="studio-msg" style={{ fontSize: 11, color: "#cde", background: "rgba(11,18,32,0.85)", padding: "4px 8px", borderRadius: 5 }}>{msg}</span>}
      </div>
    </div>
  );
});

export default StudioShowView;
