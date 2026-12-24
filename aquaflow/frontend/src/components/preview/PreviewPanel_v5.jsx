/**
 * PreviewPanel_v5.jsx — Full 3D Preview with Engineering Sync
 * - Proper mouse orbit (drag to rotate, scroll to zoom, right-click pan)
 * - Full rendering options panel
 * - Engineering design live sync
 * - Quality presets
 * - Screenshot and video export
 */
import { deriveRuntimeSignals } from "../../runtime/runtimeSignalSelector";
import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { FountainScene, ENVIRONMENTS, CAMERA_MODES, RENDER_QUALITY } from "./FountainScene_v6";
import { useEngineeringSync } from "../../hooks/useEngineeringSync";
import { normalizeCameraViews, resolveCameraView, NAMED_CAMERA_MODE } from "../../rendering/cameraViews";
import {
  CAMERA_MOVES, addCameraKey, buildCameraMove, cameraKeyAt, normalizeCameraTrack, removeCameraKey, updateCameraKey,
} from "./camera/cameraTrack";
import { clearActiveScene, setActiveScene } from "./camera/activeScene";
import { bindViewSlots } from "./camera/CameraLane";
import useEngineeringStore from "../../store/engineeringStore";
import { useShowStore } from "../../store/showStore";
import useProjectStore from "../../store/projectStore";
import { useICANPreviewStore } from "../../store/icanPreviewStore";
import { createICANPreviewPlan, evaluateICANPreview } from "../../hardware/icanPatternPreview";
import { createFullShowPreview } from "../../show/fullShowPreview";
import ICANPreviewControls from "./ICANPreviewControls";
import HydraulicPreviewPanel, { useEngineeringPreview } from "./HydraulicPreviewPanel";
// AF-3D-VID-001 - baked (frame-exact) video render.
import { planBake } from "../../video/bakedTimeline";
import { createBakeSampler } from "../../video/bakeSignalSampler";
import { resolveExportSong } from "../../video/soundtrack";
import StudioShowView from "./studio/StudioShowView";
import { useProgrammerSong, SONG_ASSET } from "../../music/musicSync";
import { liveAssetFiles } from "../../project/assetManifest";
// AQ-S3-013 — the 3D view as an editing workspace, not just a render.
import { SceneEditor } from "./editor/sceneEditor";
import { SceneGraph } from "./editor/sceneGraph";
import { defaultVenueModels } from "./modelLibrary";
// AF-NEXT-013: GPU-aware starting tier, eco extras and adaptive quality.
import { detectGpuProfile, resolveStartTier, resolveTierLimit } from "./gpuTier";
import { applyTierExtras, applyRenderScale, AdaptiveQualityController } from "./sceneAdaptive";
// AF-3D-VID-002: Final render quality, PNG sequence, render progress/summary.
import { adaptiveAllowed, EXPORT_QUALITY_OPTIONS, EXPORT_FORMAT_OPTIONS, renderStats, formatClock, tierLabel } from "./finalRender";
import { useBakeTier } from "./useBakeTier";
// Real-world simulation (default) vs artistic preview, and the realism report.
import RealismReport from "./RealismReport";
import { ARTISTIC_STAMP_TEXT } from "./artisticStamp";
import {
  importDesign, importEngineeringFixtures, importSiteModels, graphToNozzles, graphToLights,
  graphToEngineeringFixtures, graphToSiteModels, reconcileEngineeringGraph,
} from "./editor/fixtureBridge";
import { poolCenter, engineeringToWorld } from "../../engineering/geometryContract";
import { pyroCuesFromClips } from "../../show/pyro";
// AF-CAD-031..033: shared 2D/3D command history + plan frame for snapping and drafting.
import { createPlanFrame, createStoreSceneHistory } from "./editor/engineeringDraftingBridge";
import { WaterFlowTool, worldFalls, worldFlows, worldRivers } from "./editor/waterFlowTool";
import WaterFlowPanel from "./editor/ui/WaterFlowPanel";
// Pool and ground drawn on the site by clicking: editor/siteTools.js.
import { PoolTool, GroundTool } from "./editor/siteTools";
import { SiteDraftLayer } from "./editor/siteDraftLayer";
import { PoolPanel, GroundPanel } from "./editor/ui/SitePanels";
import { LightTool } from "./editor/lightTool";
import LightPanel from "./editor/ui/LightPanel";
// LED screens and media (engineering/mediaSurfaces.js, editor/screenTool.js, mediaLibrary.js).
import { ScreenTool } from "./editor/screenTool";
import ScreenPanel from "./editor/ui/ScreenPanel";
import { screensOf } from "../../engineering/mediaSurfaces";
// Lights and screens that sit on a site model go where it goes (editor/attachments.js).
import { Attachments } from "./editor/attachments";
import { ObjectAnimation } from "./animation/objectAnimation";
import { seekShowClock, showClockPlaying, showClockTime } from "./animation/showClock";
import { rememberProjectMedia } from "./mediaLibrary";
// LED facade: pixels on the buildings, their effects, patch and real output (engineering/ledFacade.js).
import { FacadeTool } from "./editor/facadeTool";
import FacadePanel from "./editor/ui/FacadePanel";
import { FacadeAttachments } from "./editor/facadeAttachments";
import { pixelOutput } from "../../hardware/pixelOutput";
import { flowsOf } from "../../engineering/waterFlow";
import { fallsOf } from "../../engineering/waterFalls";
import { riversOf } from "../../engineering/waterRivers";
import { sharedDraftingHistory } from "../../engineering/drafting/commands";
import {
  EditorToolbar, LibraryPalette, SceneTree, Inspector, ShortcutHint, useLibraryDrop,
} from "./editor/ui/workspaceUI";
import ResizeHandle from "../layout/ResizeHandle";
import RenderLookSection from "./RenderLookSection";
import { useResizableLayout } from "../layout/useResizableLayout";

// ─── NEW: Dry-run preview support ──────────────────────────────────────────
// This will be populated by ShowProgrammerPanel via prop or context
// For now, we'll check for a global variable
const getDryRunSession = () => {
  if (typeof window !== 'undefined' && window.__dryRunSession) {
    return window.__dryRunSession;
  }
  return null;
};

const ENVS = [
  { key:"night", label:"Night",  color:"#030810" },
  { key:"dusk",  label:"Dusk",   color:"#180820" },
  { key:"day",   label:"Day",    color:"#6ab4d8" },
  { key:"arena", label:"Arena",  color:"#010305" },
];
const CAMS = [
  { key:"orbit",      label:"Orbit",    icon:"↻" },
  { key:"animated",   label:"Camera track", icon:"◆" },
  { key:"front",      label:"Front",    icon:"▣" },
  { key:"top",        label:"Top",      icon:"⬆" },
  { key:"aerial",     label:"Aerial",   icon:"◎" },
  { key:"flythrough", label:"Fly",      icon:"→" },
  { key:"dramatic",   label:"Rise",     icon:"↑" },
  { key:"audience",   label:"Crowd",    icon:"👥" },
];
const PATTERNS = ["none","wave","pulse","ripple","chase","burst","alternate","spiral","firework"];
const LIGHT_PRESETS = [
  { color:"#0066ff", label:"Blue" },
  { color:"#00aaff", label:"Cyan" },
  { color:"#00ffcc", label:"Teal" },
  { color:"#ffffff", label:"White" },
  { color:"#ff6600", label:"Amber" },
  { color:"#ff0088", label:"Pink" },
  { color:"#aa00ff", label:"Purple" },
  { color:"#ffcc00", label:"Gold" },
];

export default function PreviewPanel() {
  const canvasRef    = useRef(null);
  const sceneRef     = useRef(null);
  const studioShowRef = useRef(null);
  const containerRef = useRef(null);

  // View state belongs to the unified AquaFlow project, not to this component.
  // Changing workspaces or reopening the .aqua file now restores the same view,
  // quality, environment and export settings the designer was using.
  const renderSettings = useProjectStore((state) => state.render);
  const updateRender = useProjectStore((state) => state.updateRender);
  const setRenderField = (key) => (value) => {
    const current = useProjectStore.getState().render[key];
    updateRender({ [key]: typeof value === "function" ? value(current) : value });
  };
  const env = renderSettings.environment;
  const cam = renderSettings.cameraMode;
  const quality = renderSettings.quality;
  const pattern = renderSettings.pattern;
  const lightCol = renderSettings.lightColor;
  const windX = renderSettings.windX;
  const windZ = renderSettings.windZ;
  const waveResponse = renderSettings.waveResponse;
  const waveDamping = renderSettings.waveDamping;
  const waveBoundaryDamping = renderSettings.waveBoundaryDamping;
  const reviewMode = renderSettings.reviewMode;
  const reviewOverlays = renderSettings.reviewOverlays;
  const showPerf = renderSettings.showPerformance;
  const setEnv = setRenderField("environment");
  const setCam = setRenderField("cameraMode");
  // AF-NEXT-002: project-saved named views (render.cameraViews / activeCameraView).
  const cameraViews = normalizeCameraViews(renderSettings.cameraViews);
  const activeCameraView = renderSettings.activeCameraView || null;
  const selectCameraView = (id) => updateRender({ cameraMode: NAMED_CAMERA_MODE, activeCameraView: id });
  // The Studio look stands at the same saved view (stable object: it only moves when the choice changes).
  const studioNamedView = useMemo(() => (renderSettings.cameraMode === NAMED_CAMERA_MODE ? cameraViews.find((v) => v.id === activeCameraView) || null : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [renderSettings.cameraMode, activeCameraView, JSON.stringify(renderSettings.cameraViews || [])]);
  const cameraTrack = useMemo(() => normalizeCameraTrack(renderSettings.cameraTrack), [renderSettings.cameraTrack]);
  const [freeLook, setFreeLook] = useState(false);
  const setQuality = setRenderField("quality");
  // AF-NEXT-013: the tier actually rendered. Starts from the GPU profile (auto) or the
  // user's choice, then adaptive quality may step it down/up at runtime. Not saved.
  const adaptiveQuality = renderSettings.adaptiveQuality !== false;
  const setAdaptiveQuality = setRenderField("adaptiveQuality");
  const gpuProfile = useMemo(() => detectGpuProfile(), []);
  const startTier = resolveStartTier({ quality, adaptive: adaptiveQuality, profile: gpuProfile });
  const tierLimit = resolveTierLimit({ quality, adaptive: adaptiveQuality, profile: gpuProfile });
  const [effectiveQuality, setEffectiveQuality] = useState(startTier);
  // Re-sync on every quality/adaptive change, not only when startTier changes: after adaptive
  // climbed eco → low, unticking Adaptive (start tier still eco) used to leave the preview on
  // "low · fixed" while the panel showed Eco selected.
  useEffect(() => { setEffectiveQuality(startTier); }, [startTier, quality, adaptiveQuality]);
  // AF-3D-VID-002: a Final render may rebuild the scene at high/ultra for the bake only.
  // `sceneTier` is what the scene is built with; effectiveQuality is never touched.
  const bakeTier = useBakeTier(sceneRef);
  const sceneTier = bakeTier.tier || effectiveQuality;
  const toneMapping = renderSettings.toneMapping || "aces";
  const setToneMapping = setRenderField("toneMapping");
  const halfResSpray = !!renderSettings.halfResSpray;
  const setHalfResSpray = setRenderField("halfResSpray");
  // realWorldLook.js: absent → real-world simulation; false → artistic preview (stamped).
  const realWorld = renderSettings.realWorld !== false;
  const setRealWorld = setRenderField("realWorld");
  const setPattern = setRenderField("pattern");
  const setLightCol = setRenderField("lightColor");
  const setWindX = setRenderField("windX");
  const laserHaze = Number.isFinite(Number(renderSettings.laserHaze)) ? Number(renderSettings.laserHaze) : 0.35;
  const setLaserHaze = setRenderField("laserHaze");
  const poolReflection = Number.isFinite(Number(renderSettings.poolReflection)) ? Number(renderSettings.poolReflection) : 1;
  const setPoolReflection = setRenderField("poolReflection");
  const setWindZ = setRenderField("windZ");
  const setWaveResponse = setRenderField("waveResponse");
  const setWaveDamping = setRenderField("waveDamping");
  const setWaveBoundaryDamping = setRenderField("waveBoundaryDamping");
  const fountainIndirect = renderSettings.fountainIndirect !== false;
  const setFountainIndirect = setRenderField("fountainIndirect");
  const setReviewMode = setRenderField("reviewMode");
  const setReviewOverlays = setRenderField("reviewOverlays");
  const setShowPerf = setRenderField("showPerformance");
  const [perfStats, setPerfStats] = useState(null);
  const sidebarOpen = renderSettings.sidebarOpen;
  const setSidebarOpen = setRenderField("sidebarOpen");

  // Panel visibility
  const tab = renderSettings.sidebarTab;
  const setTab = setRenderField("sidebarTab"); // render | design | signals | info
  // Edit brings its own controls (position, jet direction, library) into view.
  const toggleEdit = () => {
    if (!editMode) { setSidebarOpen(true); setTab("design"); }
    setEditMode(!editMode);
  };

  // Sidebar width is draggable and shared with the shell's persisted layout, so the
  // preview remembers it the same way every other panel does.
  const { layout, resize, beginDrag, endDrag, resetPanel } = useResizableLayout();

  /**
   * Match the renderer's drawing buffer and camera aspect to the canvas's real size.
   * Measured after a frame so the browser has finished laying the flex row out —
   * reading immediately returns the pre-drag width and the 3D view stays stretched.
   */
  const syncCanvasSize = useCallback(() => {
    requestAnimationFrame(() => {
      const c = canvasRef.current, s = sceneRef.current;
      if (!c || !s) return;
      const w = c.clientWidth, h = c.clientHeight;
      if (w > 0 && h > 0) s.resize(w, h);
    });
  }, []);

  // A sidebar drag changes the canvas width without any event the observer above sees,
  // so drive the resize from the width itself.
  useEffect(() => { syncCanvasSize(); }, [layout.previewSidebar, syncCanvasSize]);

  // ── 3D editing workspace (AQ-S3-013) ──────────────────────────────────────
  const editorRef = useRef(null);
  // Direct manipulation is the primary viewport mode: click an object immediately,
  // then W/E (or the toolbar) moves/rotates it. Review mode remains one click away.
  const editMode = renderSettings.editMode;
  const setEditMode = setRenderField("editMode");
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  // Water flow tool (running water drawn by clicking the scene): editor/waterFlowTool.js.
  const flowToolRef = useRef(null);
  const [flowPanelOpen, setFlowPanelOpen] = useState(false);
  // Lighting design tool (lights placed and aimed by clicking the scene, lux meter, lux view): editor/lightTool.js.
  const lightToolRef = useRef(null);
  const [lightPanelOpen, setLightPanelOpen] = useState(false);
  useEffect(() => {
    if (lightPanelOpen && editMode) return;
    lightToolRef.current?.cancel();
    if (lightToolRef.current?.luxView?.on) lightToolRef.current.setLuxView({ on: false });
    if (lightPanelOpen && !editMode) setLightPanelOpen(false);
  }, [lightPanelOpen, editMode]);
  // LED screens tool (screens of any shape on the buildings, pictures and videos on them): editor/screenTool.js.
  const screenToolRef = useRef(null);
  const [screenPanelOpen, setScreenPanelOpen] = useState(false);
  const mediaSurfaces = useEngineeringStore(s => s.mediaSurfaces);
  const mediaLibraryList = useEngineeringStore(s => s.mediaLibrary);
  useEffect(() => {
    if (screenPanelOpen && editMode) return;
    screenToolRef.current?.cancel();
    if (screenToolRef.current?.playing) screenToolRef.current.play(false);
    if (screenPanelOpen && !editMode) setScreenPanelOpen(false);
  }, [screenPanelOpen, editMode]);
  // LED facade tool (pixel lines and grids on the buildings, effects, patch, output): editor/facadeTool.js.
  const facadeToolRef = useRef(null);
  const [facadePanelOpen, setFacadePanelOpen] = useState(false);
  const ledFacades = useEngineeringStore(s => s.ledFacades);
  useEffect(() => {
    const on = facadePanelOpen && editMode;
    facadeToolRef.current?.setActive(on);
    if (on) return;
    facadeToolRef.current?.cancel();
    if (facadeToolRef.current?.playing) facadeToolRef.current.play(false);
    if (facadePanelOpen && !editMode) setFacadePanelOpen(false);
  }, [facadePanelOpen, editMode]);
  const waterFeatures = useEngineeringStore(s => s.waterFeatures);
  const projectFlows = useMemo(() => flowsOf(waterFeatures), [waterFeatures]);
  const projectFalls = useMemo(() => fallsOf(waterFeatures), [waterFeatures]);
  const projectRivers = useMemo(() => riversOf(waterFeatures), [waterFeatures]);
  useEffect(() => {
    // Leaving the panel or Edit ends a drawing and clears the mark on the selected flow.
    if (flowPanelOpen && editMode) return;
    flowToolRef.current?.cancel(); flowToolRef.current?.select(null);
    if (flowPanelOpen && !editMode) setFlowPanelOpen(false);
  }, [flowPanelOpen, editMode]);
  // Pool and ground tools (a pool or a piece of ground drawn by clicking the site): editor/siteTools.js.
  const poolToolRef = useRef(null);
  const groundToolRef = useRef(null);
  const [sitePanel, setSitePanel] = useState(null);          // "pool" | "ground" | null
  const projectBasins = useEngineeringStore(s => s.basins);
  const projectGeometry = useEngineeringStore(s => s.geometry);
  const projectSurfaces = useEngineeringStore(s => s.siteSurfaces);
  useEffect(() => {
    // Leaving a panel or Edit ends a drawing and clears the outline of what was open.
    if (sitePanel !== "pool" || !editMode) poolToolRef.current?.close();
    if (sitePanel !== "ground" || !editMode) groundToolRef.current?.close();
    if (sitePanel && !editMode) setSitePanel(null);
  }, [sitePanel, editMode]);
  // One panel at a time: opening Add, Water, Light or Screens puts the pool / ground panel away.
  useEffect(() => {
    if (addMenuOpen || flowPanelOpen || lightPanelOpen || screenPanelOpen) setSitePanel(null);
  }, [addMenuOpen, flowPanelOpen, lightPanelOpen, screenPanelOpen]);
  // One panel at a time: Facade and the others put each other away.
  useEffect(() => { if (facadePanelOpen) { setAddMenuOpen(false); setFlowPanelOpen(false); setLightPanelOpen(false); setScreenPanelOpen(false); setSitePanel(null); } }, [facadePanelOpen]);
  useEffect(() => { if (addMenuOpen || flowPanelOpen || lightPanelOpen || screenPanelOpen || sitePanel) setFacadePanelOpen(false); }, [addMenuOpen, flowPanelOpen, lightPanelOpen, screenPanelOpen, sitePanel]);
  const openSitePanel = (which) => {
    setEditMode(true); setAddMenuOpen(false); setFlowPanelOpen(false); setLightPanelOpen(false); setScreenPanelOpen(false);
    setSitePanel(v => (v === which ? null : which));
  };
  const [engineeringSaveState, setEngineeringSaveState] = useState("Synced");
  // Bumped once the editor exists, so the workspace panels mount after it rather than
  // rendering against a null ref on the first pass.
  const [editorReady, setEditorReady] = useState(0);

  // Signals for manual override
  const [signals, setSignals] = useState({
    pump:0.75, valve:0.5, lighting:0.65, flame:0, fog:0, laser:0
  });
  const [recording, setRecording] = useState(false);
  
  // ─── NEW: Dry-run preview state ──────────────────────────────────────────
  const [useDryRunPreview, setUseDryRunPreview] = useState(false);
  const [dryRunState, setDryRunState] = useState(null);
  const lastDryRunRef = useRef(null);

  // 4K Video Export (AQ-S3-007)
  const exportRes = renderSettings.exportResolution;
  const setExportRes = setRenderField("exportResolution");
  const exportFps = renderSettings.exportFps;
  const setExportFps = setRenderField("exportFps");
  // Baked render: the scene is stepped on a virtual clock and every frame is encoded
  // with an exact timestamp, so the file is smooth regardless of GPU speed.
  const bakeStart = renderSettings.bakeStart;
  const setBakeStart = setRenderField("bakeStart");
  const bakeDuration = renderSettings.bakeDuration;   // 0 = whole show
  const setBakeDuration = setRenderField("bakeDuration");
  const motionBlur = renderSettings.motionBlur;
  const setMotionBlur = setRenderField("motionBlur");
  const motionBlurSamples = renderSettings.motionBlurSamples;
  const setMotionBlurSamples = setRenderField("motionBlurSamples");
  const shutterAngle = renderSettings.shutterAngle;
  const setShutterAngle = setRenderField("shutterAngle");
  // "Include music" (default on). Its own key: older projects saved bakeAudio:false from the
  // retired site-audio "♪" box, which must not silently drop the song from new exports.
  const bakeAudio = renderSettings.includeMusic !== false;
  const setBakeAudio = setRenderField("includeMusic");
  const programmerSong = useProgrammerSong();             // the show's song (Show Programmer → Music)
  const [bake, setBake] = useState(null);              // { frame, frames, phase, eta } | null
  const [bakeMsg, setBakeMsg] = useState(null);       // { text, tip, error, file } | null
  // AF-3D-VID-002: "preview" | "high" | "ultra", and "video" | "png" (image sequence).
  const exportQuality = renderSettings.exportQuality || "preview";
  const setExportQuality = setRenderField("exportQuality");
  const exportFormat = renderSettings.exportFormat || "video";
  const setExportFormat = setRenderField("exportFormat");
  // Ticks once a second while rendering so elapsed time moves between slow frames.
  const [, setBakeTick] = useState(0);
  const bakeAbortRef = useRef(null);

  // VR Walkthrough (AQ-S3-006)
  const [vrSupported, setVrSupported] = useState(false);
  const [presenting,  setPresenting]  = useState(false);
  const [tourCaption, setTourCaption] = useState("");

  const enterVR = useCallback(() => { sceneRef.current?.enterVR?.(); }, []);
  const togglePresentation = useCallback(() => {
    const scene = sceneRef.current; if (!scene) return;
    if (presenting) {
      scene.stopPresentation?.();
      setPresenting(false); setTourCaption("");
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    } else {
      scene.startPresentation?.(null, (cap) => setTourCaption(cap || ""));
      setPresenting(true);
      containerRef.current?.requestFullscreen?.().catch(() => {});
    }
  }, [presenting]);
  
  // Check for dry-run session every second when mode is enabled
  useEffect(() => {
    if (!useDryRunPreview) {
      setDryRunState(null);
      lastDryRunRef.current = null;
      return;
    }

    const interval = setInterval(() => {
      const session = getDryRunSession();

      if (session !== lastDryRunRef.current) {
        lastDryRunRef.current = session;
        setDryRunState(session || null);
      }
    }, 250);

    return () => {
      clearInterval(interval);
    };
  }, [useDryRunPreview]);

  // Engineering store
  const projectName = useEngineeringStore(s => s.projectName);
  const engineeringFixtures = useEngineeringStore(s => s.fixtures);
  const fixtureCount = engineeringFixtures.length;
  const siteWaterCount = engineeringFixtures.filter(fixture =>
    ["running-fountain", "foam", "peacock"].includes(fixture.engineering?.siteFunction)
      && String(fixture.type || "").startsWith("nozzle_")
  ).length;
  const sitePumpCount = engineeringFixtures.filter(fixture => fixture.type === "pump").length;
  const hydraulics = useEngineeringStore(s => s.hydraulicSummary);
  const poolType     = useEngineeringStore(s => s.poolType);
  const params       = useEngineeringStore(s => s.params);
  const timelineTracks = useShowStore(s => s.timelineTracks);
  const programmerClips = useProjectStore(s => s.programmer?.timelineClips);
const playhead = useShowStore(s => s.playhead);
const showDuration = useShowStore(s => Math.max(1, Number(s.currentShow?.duration) || 60));
const cameraKeyHere = cameraKeyAt(cameraTrack, playhead);
const saveCameraKey = () => {
  const view = sceneRef.current?.getCameraState?.();
  if (!view) return;
  const key = { id: cameraKeyHere?.id || `camera-${Date.now().toString(36)}`, t: playhead, ...view, ease: cameraKeyHere?.ease || "smooth", label: cameraKeyHere?.label || `Camera ${cameraTrack.keys.length + 1}` };
  updateRender({ cameraTrack: addCameraKey(cameraTrack, key), cameraMode: CAMERA_MODES.ANIMATED });
};
const deleteCameraKey = (id) => updateRender({ cameraTrack: removeCameraKey(cameraTrack, id) });
const addCameraMove = (moveKey) => {
  const scene = sceneRef.current;
  const bounds = scene?.getCameraBounds?.();
  if (!bounds) return;
  const keys = buildCameraMove(moveKey, { bounds, start: playhead, duration: 10, from: scene.getCameraState?.() });
  const next = keys.reduce((track, key) => addCameraKey(track, key), cameraTrack);
  updateRender({ cameraTrack: next, cameraMode: CAMERA_MODES.ANIMATED });
};
const playbackState = useShowStore(s => s.playbackState);
const manualPatterns = useShowStore(s => s.manualPatterns);
const manualPatternMeta = useShowStore(s => s.manualPatternMeta);
const manualPriority = useShowStore(s => s.manualPriority);
const sitePreview = useICANPreviewStore();
const timelinePreviewPlan = useMemo(() => {
  if (pattern !== "none" || !timelineTracks?.length || !engineeringFixtures?.length) return null;
  const clips = timelineTracks.flatMap(track => track?.clips || track?.items || track?.events || []);
  if (!clips.length) return null;
  try {
    return createICANPreviewPlan(createFullShowPreview(clips, engineeringFixtures,
      "3D Preview · Project timeline", { skipUnsupported: true }), 1);
  } catch {
    return null;
  }
}, [pattern, timelineTracks, engineeringFixtures]);

// ─── NEW: Use dry-run session if enabled ──────────────────────────────────
let engineSignals;

if (sitePreview.active && sitePreview.plan) {
  engineSignals = evaluateICANPreview(sitePreview.plan, sitePreview.position, engineeringFixtures,
    sitePreview.playback === "stopped");
} else if (useDryRunPreview && dryRunState && dryRunState.evaluateAllChannels) {
  // Use dry-run preview session instead of timeline
  const channelState = dryRunState.evaluateAllChannels(playhead);
  
  // Convert channel state to expected signal format
  let pumpValue = 0;
  let valveValue = 0;
  let lightingIntensity = 0;
  let lightingR = 1, lightingG = 1, lightingB = 1;
  let flameValue = 0;
  let fogValue = 0;
  let laserValue = 0;
  
  // Extract values from channel state
  for (const [deviceId, channels] of Object.entries(channelState)) {
    for (const [channelId, value] of Object.entries(channels)) {
      if (channelId === 'intensity') lightingIntensity = Math.max(lightingIntensity, value);
      if (channelId === 'r') lightingR = value;
      if (channelId === 'g') lightingG = value;
      if (channelId === 'b') lightingB = value;
      if (channelId === 'pump_speed') pumpValue = Math.max(pumpValue, value);
      if (channelId === 'enable') valveValue = Math.max(valveValue, value);
      if (channelId === 'flame') flameValue = Math.max(flameValue, value);
      if (channelId === 'fog_density') fogValue = Math.max(fogValue, value);
      if (channelId === 'laser_beam' || channelId === 'laser_pattern') laserValue = Math.max(laserValue, value);
    }
  }
  
  engineSignals = {
    source: 'dry-run-preview',
    pump: pumpValue,
    valve: valveValue,
    lighting: lightingIntensity,
    flame: flameValue,
    fog: fogValue,
    laser: laserValue,
    lightingColor: { r: lightingR, g: lightingG, b: lightingB },
  activeClips: dryRunState.getAllEvents().filter(
    e => Math.abs((e.time ?? 0) - playhead) <= 0.05
  ),
    groups: {
      center_jets: pumpValue * 0.8,
      arch_jets: valveValue,
      rgb_lights: lightingIntensity,
      flame_units: flameValue,
      fog_machines: fogValue,
      laser_units: laserValue,
    },
    effectivePriority: 2,
  };
} else if (pattern === "none" && timelinePreviewPlan) {
  // Use the same per-fixture canonical frame as Show Programmer. This preserves
  // individual jet heights and RGB states in both the live 3D view and final render.
  engineSignals = evaluateICANPreview(timelinePreviewPlan, playhead, engineeringFixtures,
    playbackState === "stopped");
} else {
  // Normal mode: use timeline signals
  engineSignals = deriveRuntimeSignals({
    timelineTracks,
    playhead,
    playbackState,
    manualPatterns,
    manualPatternMeta,
    manualPriority,
    manualSignals: signals,
    mode: manualPriority ? "manualPattern" : pattern === "none" ? "timeline" : "manual",
  });
}

  // Live engineering sync
  const { hasData } = useEngineeringSync(sceneRef);
  // AF-NEXT-007/008: creative vs engineering water response + splash envelope.
  const engineeringPreview = useEngineeringPreview({ sceneRef, sitePreview, wind: { x: windX, z: windZ } });

  // Init scene
  useEffect(() => {
    if (!canvasRef.current) return;
    let scene = null;
    try {
      scene = new FountainScene(canvasRef.current, {
        environment: env, quality: sceneTier, cameraMode: cam, lightColor: lightCol,
        toneMapping: useProjectStore.getState().render.toneMapping,
        halfResSpray: !!useProjectStore.getState().render.halfResSpray,
        realWorld: useProjectStore.getState().render.realWorld !== false,
        advancedNozzles: true,
        blankSite: useEngineeringStore.getState().blankSite === true,
      });
      scene.init();
      applyTierExtras(scene);   // AF-NEXT-013: eco water/particles + particle budget
    } catch (err) {
      // A Final-render tier the GPU cannot allocate falls back (finalRender.js) instead of crashing.
      try { scene?.dispose(); } catch { /* partially built */ }
      if (!bakeTier.tierRef.current) throw err;
      bakeTier.failed(err);
      return undefined;
    }
    scene.setWaterSimulation?.({
      response: waveResponse,
      damping: waveDamping,
      boundaryDamping: waveBoundaryDamping,
      fountainIndirect,
    });
    scene.setReviewOverlays?.(reviewOverlays);
    scene.fitCameraToDesign?.();
    if (useProjectStore.getState().render.cameraMode === CAMERA_MODES.ANIMATED) scene.setCameraMode?.(CAMERA_MODES.ANIMATED);
    sceneRef.current = scene;
    scene.onLeaveCameraTrack = () => setFreeLook(true);
    bindViewSlots(scene);
    setActiveScene(scene);

    // ── Editing workspace ────────────────────────────────────────────────────
    // Seed the scene graph from whatever design already exists, so switching into
    // edit mode never presents an empty scene to someone who has already laid out
    // a fountain in the Engineering Designer.
    const graph = new SceneGraph();
    try {
      const eng = useEngineeringStore.getState?.();
      const center = poolCenter(eng?.geometry, eng?.params, eng?.poolType);
      if (eng?.fixtures?.length) importEngineeringFixtures(graph, eng.fixtures, { center });
      else importDesign(graph, {
        nozzles: eng?.design?.nozzles || eng?.nozzles || scene.getNozzles?.() || [],
        lights: eng?.design?.lights || eng?.lights || [],
      });
    } catch {
      // A malformed store must not stop the workspace opening; it just starts empty.
    }
    const modelLayoutKey = `aquaflow:venue-models:v2:${projectName}`;
    const legacyModelLayoutKey = `aquaflow:venue-models:v1:${projectName}`;
    let modelSpecs;
    modelSpecs = Array.isArray(useEngineeringStore.getState().siteModels)
      && useEngineeringStore.getState().siteModels.length
      ? useEngineeringStore.getState().siteModels
      : null;
    // A blank site has only the models the project owns: no stand-in audience, trees and buildings,
    // and no layout left in this browser by another project of the same name.
    const blankSite = useEngineeringStore.getState().blankSite === true;
    if (!modelSpecs && blankSite) modelSpecs = [];
    if (!modelSpecs) {
      try { modelSpecs = JSON.parse(localStorage.getItem(modelLayoutKey)); } catch { modelSpecs = null; }
    }
    const venueDefaults = defaultVenueModels({
      poolType, radius: params?.radius, width: params?.width, length: params?.length,
    }, sceneTier);
    if (!Array.isArray(modelSpecs)) {
      // Preserve already-arranged people/buildings from v1, but migrate the scene to
      // real editable tree models once. Subsequent user deletions stay deleted in v2.
      let legacySpecs;
      try { legacySpecs = JSON.parse(localStorage.getItem(legacyModelLayoutKey)); } catch { legacySpecs = null; }
      modelSpecs = Array.isArray(legacySpecs)
        ? [...legacySpecs, ...venueDefaults.filter(spec => spec.id.startsWith("venue-tree-"))]
        : venueDefaults;
    }
    importSiteModels(graph, modelSpecs);
    // Venue defaults and migrated v1 layouts become project-owned immediately. This
    // prevents the first Engineering edit from treating them as stale local-only data.
    if (!useEngineeringStore.getState().siteModels?.length && modelSpecs?.length) {
      useEngineeringStore.getState().updateEngineering({ siteModels: graphToSiteModels(graph) });
    }
    let publishTimer = null;
    let publishGraphToEngineering = () => {};
    // AF-CAD-031: 3D edits of engineering entities share the designer's command history.
    const sharedSceneHistory = createStoreSceneHistory(useEngineeringStore, {
      flush: () => { if (publishTimer) { clearTimeout(publishTimer); publishTimer = null; publishGraphToEngineering(); } },
    });
    const editor = new SceneEditor({
      THREE: scene.THREE, scene: scene.scene, camera: scene.camera,
      renderer: scene.renderer, canvas: canvasRef.current, graph, history: sharedSceneHistory,
    });
    editor.setPlanFrame(createPlanFrame(useEngineeringStore));
    // Lights and LED screens put on a building move, turn, go and are copied with it.
    const attachments = new Attachments({ graph, store: useEngineeringStore,
      onLiveScreens: (list) => { try { scene.setScreens?.(screensOf(list)); } catch (e) { console.warn("[PreviewPanel] screens", e); } } });
    editor.attachments = attachments;
    // Keyframed movement of placed objects (animation/): keys from the editor, tracks saved and undone with the scene.
    const objectAnimation = new ObjectAnimation({ editor, store: useEngineeringStore, layer: () => scene.modelLayer?.() || null,
      clock: showClockTime, seek: seekShowClock, playing: showClockPlaying,
      onLights: () => scene.setEngineeringLights?.(graphToLights(graph)) });     // lights on a moving model are drawn where it stands now
    scene.attachEditor(editor);
    editor.attachViewportSource(scene);
    editor.syncProxies();
    editorRef.current = editor;
    setEditorReady(n => n + 1);

    // Push the imported design once up front. Without this the viewport shows nothing
    // until the first edit fires an event, which reads as "my design disappeared".
    if (graph.count() > 0) {
      scene.setNozzlesFromEngineering(graphToNozzles(graph));
      scene.setEngineeringLights?.(graphToLights(graph));
    }

    // The graph is the source of truth for layout; push every structural change
    // straight into the renderer so the viewport always shows the real model.
    const offEditor = editor.subscribe((reason) => {
      if (reason === "structure" || reason === "transform" || reason === "transform-live"
        || reason === "props" || reason === "visibility" || reason === "history") {
        scene.setNozzlesFromEngineering(graphToNozzles(graph));
        scene.setEngineeringLights?.(graphToLights(graph));
      }
    });
    let publishingToEngineering = false;
    let facadeAttachments = null;                           // LED facade elements on a model (made further down)
    publishGraphToEngineering = () => {
      publishTimer = null;
      const store = useEngineeringStore.getState();
      const center = poolCenter(store.geometry, store.params, store.poolType);
      // Screens that followed, went or were copied with a model are saved and undone with it.
      const screens = attachments.takeScreens();
      const quiet = attachments.takeSilent();
      const before = { fixtures: store.fixtures || [], siteModels: store.siteModels || [], ...(screens ? { mediaSurfaces: screens.before } : {}), ...objectAnimation.publishBefore() };
      const after = {
        fixtures: graphToEngineeringFixtures(graph, store.fixtures, { center }),
        siteModels: graphToSiteModels(graph),
        ...(screens ? { mediaSurfaces: screens.after } : {}),
        ...objectAnimation.publishAfter(),                  // tracks of copied / deleted / auto-keyed objects: same undo step
      };
      publishingToEngineering = true;
      try {
        store.updateEngineering(after);
      } finally {
        publishingToEngineering = false;
      }
      // One gizmo drag / duplicate / typed edit = one shared transaction (coalesced). A light put back
      // on its model after a project was opened or the pool's centre moved is no step of the user's.
      if (!quiet) sharedSceneHistory.recordPublish(before, after);
      if (!quiet) facadeAttachments?.afterPublish();        // facade elements that followed a model: same undo step
      setEngineeringSaveState("Synced");
    };
    const offModels = graph.subscribe((reason) => {
      if (!["add", "remove", "transform", "visibility", "reparent", "group", "ungroup",
        "props", "rename", "lock", "history"].includes(reason)) return;
      scene.syncModelGraph(graph);
      setEngineeringSaveState("Unsaved");
      clearTimeout(publishTimer);
      publishTimer = setTimeout(publishGraphToEngineering, reason === "transform" ? 60 : 0);
      try {
        const saved = graphToSiteModels(graph);
        localStorage.setItem(modelLayoutKey, JSON.stringify(saved));
      } catch (error) { console.warn("[PreviewPanel] Could not save model layout", error); }
    });

    // Engineering is the project source of truth. Keep this existing SceneGraph
    // instance in sync rather than recreating the viewport (which would lose camera,
    // selection and editor subscriptions whenever a designer changes workspace).
    const offEngineering = useEngineeringStore.subscribe((next, previous) => {
      if (publishingToEngineering) return;
      const graphDataChanged = next.fixtures !== previous.fixtures
        || next.siteModels !== previous.siteModels
        || next.geometry !== previous.geometry
        || next.params !== previous.params
        || next.poolType !== previous.poolType
        || next.loadRevision !== previous.loadRevision;
      if (!graphDataChanged) return;
      if (next.loadRevision !== previous.loadRevision) sharedDraftingHistory.clear("load");

      clearTimeout(publishTimer);
      const center = poolCenter(next.geometry, next.params, next.poolType);
      reconcileEngineeringGraph(graph, {
        fixtures: next.fixtures,
        siteModels: next.siteModels,
        center,
      });
      editor.clearHistory();
      editor.syncProxies();
      scene.setNozzlesFromEngineering(graphToNozzles(graph));
      scene.setEngineeringLights?.(graphToLights(graph));
      scene.syncModelGraph(graph);
      setEngineeringSaveState("Synced from Engineering");
    });

    // A project saved by an older Studio may have moved a building without its lights and screens.
    attachments.sync("start");
    if (graph.count() > 0) scene.setEngineeringLights?.(graphToLights(graph));

    // AF-CAD-011: the locked CAD underlay on the 3D ground plane, in the same frame
    // as the pool. The scene rebuilds it only when its items or the pool centre move.
    const syncCadUnderlay = (st) => {
      const center = poolCenter(st.geometry, st.params, st.poolType);
      scene.setCadUnderlay?.(st.cadUnderlay || null, {
        toWorld: (p) => engineeringToWorld(p, center),
        centerKey: `${center.cx},${center.cy}`,
      });
    };
    try { syncCadUnderlay(useEngineeringStore.getState()); } catch (e) { console.warn("[PreviewPanel] CAD underlay", e); }
    const offUnderlay = useEngineeringStore.subscribe((next, previous) => {
      if (next.cadUnderlay === previous.cadUnderlay && next.geometry === previous.geometry
        && next.params === previous.params && next.poolType === previous.poolType) return;
      try { syncCadUnderlay(next); } catch (e) { console.warn("[PreviewPanel] CAD underlay", e); }
    });

    // Water flows the designer drew lie on the placed models; the tool draws new ones by clicks.
    const syncWaterFlows = (st) => { scene.setWaterFlows?.(worldFlows(st)); scene.setWaterFalls?.(worldFalls(st)); scene.setRivers?.(worldRivers(st)); };
    try { syncWaterFlows(useEngineeringStore.getState()); } catch (e) { console.warn("[PreviewPanel] water flows", e); }
    const offFlows = useEngineeringStore.subscribe((next, previous) => {
      if (next.waterFeatures === previous.waterFeatures && next.geometry === previous.geometry
        && next.params === previous.params && next.poolType === previous.poolType) return;
      try { syncWaterFlows(next); } catch (e) { console.warn("[PreviewPanel] water flows", e); }
    });
    const flowTool = new WaterFlowTool({ store: useEngineeringStore, editor, layer: scene.waterFlowLayer?.() || null,
      surface: (flow) => scene.surfaceUnderFlow?.(flow) || null });
    flowToolRef.current = flowTool;
    // Pool and ground tools: their drawing lines live in the editing view only.
    const siteDraft = new SiteDraftLayer(scene.THREE, scene.scene);
    poolToolRef.current = new PoolTool({ store: useEngineeringStore, editor, layer: siteDraft });
    groundToolRef.current = new GroundTool({ store: useEngineeringStore, editor, layer: siteDraft });
    lightToolRef.current = new LightTool({ editor, scene, layer: scene.waterFlowLayer?.() || null });
    // A click on a flow in the viewport opens it in the panel.
    const offFlowPick = editor.subscribe((reason) => {
      if (reason !== "flow-pick" || !editor.pickedFlowId) return;
      flowTool.select(editor.pickedFlowId); setAddMenuOpen(false); setScreenPanelOpen(false); setFlowPanelOpen(true);
    });
    // LED screens: drawn from the project, videos on the show clock (audition plan or show playhead).
    const syncScreens = (st) => { rememberProjectMedia(st.mediaLibrary || []); scene.setScreens?.(screensOf(st.mediaSurfaces)); };
    try { syncScreens(useEngineeringStore.getState()); } catch (e) { console.warn("[PreviewPanel] screens", e); }
    const offScreens = useEngineeringStore.subscribe((next, previous) => {
      if (next.mediaSurfaces === previous.mediaSurfaces && next.mediaLibrary === previous.mediaLibrary) return;
      try { syncScreens(next); } catch (e) { console.warn("[PreviewPanel] screens", e); }
    });
    const screenClock = () => {
      const site = useICANPreviewStore.getState();
      if (site.active && site.plan) {
        const playing = site.playback === "playing";
        const t = playing ? Math.min(site.plan.duration, site.anchorPosition + (performance.now() - site.anchorTime) / 1000) : site.position;
        return { t: Number(t) || 0, playing };
      }
      const show = useShowStore.getState();
      return { t: Number(show.playhead) || 0, playing: show.playbackState === "playing" };
    };
    scene.setScreenClock?.(screenClock);
    screenToolRef.current = new ScreenTool({ store: useEngineeringStore, editor, layer: scene.screenLayer?.() || null,
      marks: scene.waterFlowLayer?.() || null, clock: () => screenClock().t });
    // Projectors pick their picture from the same media library (LightPanel "Picture"; import there too).
    if (lightToolRef.current) {
      const lt = lightToolRef.current;
      lt.mediaList = () => (Array.isArray(useEngineeringStore.getState().mediaLibrary) ? useEngineeringStore.getState().mediaLibrary : []);
      lt.importMedia = async (file) => { const r = await screenToolRef.current?.importMedia(file); lt._emit?.(); return r; };
    }
    const offScreenPick = editor.subscribe((reason) => {
      if (reason !== "screen-pick" || !editor.pickedScreenId) return;
      screenToolRef.current?.select(editor.pickedScreenId); setAddMenuOpen(false); setFlowPanelOpen(false); setLightPanelOpen(false); setScreenPanelOpen(true);
    });
    // LED facade: drawn from the project on the same show clock; elements on a building go where it goes.
    const showFacades = (list) => { try { scene.setFacades?.(list || []); } catch (e) { console.warn("[PreviewPanel] facade", e); } };
    showFacades(useEngineeringStore.getState().ledFacades);
    const offFacades = useEngineeringStore.subscribe((next, previous) => { if (next.ledFacades !== previous.ledFacades) showFacades(next.ledFacades); });
    facadeAttachments = new FacadeAttachments({ graph, store: useEngineeringStore, history: () => editor.history, onLive: showFacades });
    facadeToolRef.current = new FacadeTool({ store: useEngineeringStore, editor, layer: scene.facadeLayer?.() || null,
      marks: scene.waterFlowLayer?.() || null, attachments: facadeAttachments, clock: () => screenClock().t });
    const offFacadeClicks = facadeToolRef.current.watchClicks(canvasRef.current);

    // VR Walkthrough (AQ-S3-006): probe headset availability for the toolbar.
    if (scene.supportsVR) scene.supportsVR().then(setVrSupported).catch(() => setVrSupported(false));
    // Size the renderer from the CANVAS, not the container. The container includes the
    // sidebar, so feeding its width to the renderer sized the drawing buffer and camera
    // aspect for a viewport ~200px wider than the canvas really is — a stretch that was
    // easy to miss with a fixed sidebar and impossible to miss once it became draggable.
    //
    // The observer is attached to the CONTAINER rather than the canvas: a ResizeObserver
    // on a flex-sized <canvas> does not reliably re-fire when a sibling's width changes,
    // so watching the canvas alone silently left the drawing buffer at its old size.
    // The container reliably reports window resizes; sidebar drags are handled by the
    // effect below, which calls the same function.
    const ro = new ResizeObserver(() => syncCanvasSize());
    if (containerRef.current) ro.observe(containerRef.current);
    syncCanvasSize();
    bakeTier.ready(scene);
    return () => {
      ro.disconnect();
      offEditor();
      offModels();
      offEngineering();
      offUnderlay();
      offFlows();
      offFlowPick();
      flowTool.dispose();
      flowToolRef.current = null;
      poolToolRef.current?.dispose(); poolToolRef.current = null;
      groundToolRef.current?.dispose(); groundToolRef.current = null;
      siteDraft.dispose();
      lightToolRef.current?.dispose();
      lightToolRef.current = null;
      offScreens(); offScreenPick();                       // LED screens
      screenToolRef.current?.dispose(); screenToolRef.current = null;
      scene.setScreenClock?.(null);
      offFacades(); offFacadeClicks(); facadeAttachments.dispose();   // LED facade
      facadeToolRef.current?.dispose(); facadeToolRef.current = null;
      clearTimeout(publishTimer);
      attachments.dispose();
      objectAnimation.dispose();
      editor.dispose();
      sharedSceneHistory.dispose();
      editorRef.current = null;
      clearActiveScene(scene);
      scene.dispose();
      sceneRef.current = null;
    };
  }, [sceneTier, projectName]);

  // AF-NEXT-013 adaptive quality: if the median frame time stays above 33 ms for ~2 s,
  // step the render scale 1 → 0.8 → 0.6, then drop a tier; step back up with headroom
  // (never above the user's/auto tier). Off = the user's tier at full scale, exactly.
  const adaptiveRef = useRef(null);
  const [renderScale, setRenderScaleState] = useState(1);
  useEffect(() => {
    adaptiveRef.current = adaptiveQuality
      ? new AdaptiveQualityController({ tier: startTier, ceiling: tierLimit, floor: "eco" })
      : null;
  }, [adaptiveQuality, startTier, tierLimit]);
  useEffect(() => {
    const scene = sceneRef.current;
    const ctl = adaptiveRef.current;
    if (!scene || bakeTier.tier) return undefined;   // a Final render owns the scene
    if (!ctl) { applyRenderScale(scene, 1); setRenderScaleState(1); return undefined; }
    ctl.tier = effectiveQuality;
    ctl.settle(performance.now());
    applyRenderScale(scene, ctl.scale);
    setRenderScaleState(ctl.scale);
    let raf = 0, prev = performance.now(), warm = 0;
    const tick = now => {
      const dt = now - prev; prev = now;
      // Skip the first frames after a rebuild (shader compiles) and baked renders.
      if (++warm > 30 && adaptiveAllowed({ bakeTier: bakeTier.tierRef.current, baking: scene._baking }) && !document.hidden) {
        const action = ctl.sample(dt, now);
        if (action?.type === "scale") { applyRenderScale(scene, action.scale); setRenderScaleState(action.scale); }
        else if (action?.type === "tier") { setEffectiveQuality(action.tier); return; }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sceneTier, effectiveQuality, adaptiveQuality, startTier, tierLimit, bakeTier.tier]);

  // Entering edit mode hands the viewport's pointer and camera to the editor.
  useEffect(() => {
    sceneRef.current?.setEditorMode?.(editMode);
    if (editMode) editorRef.current?.focusSelection?.();
  }, [editMode, editorReady]); // editorReady: a rebuilt scene has a new editor, which must be switched on too

  useEffect(() => { sceneRef.current?.setEnvironment(env); }, [env]);
  useEffect(() => { sceneRef.current?.setCameraMode(cam); setFreeLook(false); }, [cam]);
  useEffect(() => { sceneRef.current?.setHorizonLock?.(renderSettings.cameraHorizonLock !== false); }, [renderSettings.cameraHorizonLock, sceneTier]);
  useEffect(() => { sceneRef.current?.setCameraTrack?.(cameraTrack); }, [cameraTrack, sceneTier]);
  useEffect(() => { sceneRef.current?.setCameraTime?.(playhead); }, [playhead, sceneTier]);
  // Fireworks follow the project timeline's pyro cues (drawn from the show time, so bakes match).
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene?.setPyroCues) return;
    const eng = useEngineeringStore.getState();
    const fromTracks = (timelineTracks || []).flatMap(track => track?.clips || track?.items || track?.events || []);
    // pyro_fire cues plus the level clips of the fireworks-like effects (cold spark, CO2, confetti, smoke, flame).
    const byId = new Map([...fromTracks, ...(programmerClips || [])].filter(c => c?.id && c.fixtureId).map(c => [c.id, c]));
    scene.setPyroCues(pyroCuesFromClips([...byId.values()], engineeringFixtures || [], poolCenter(eng.geometry, eng.params, eng.poolType)));
  }, [timelineTracks, programmerClips, engineeringFixtures, sceneTier]);
  useEffect(() => {
    if (cam !== NAMED_CAMERA_MODE) return;
    sceneRef.current?.setNamedView?.(resolveCameraView(useProjectStore.getState().render, activeCameraView));
  }, [cam, activeCameraView]);
  useEffect(() => { sceneRef.current?.setLightColor(lightCol); }, [lightCol]);
  useEffect(() => { sceneRef.current?.setWind(windX, windZ); }, [windX, windZ]);
  useEffect(() => {
    sceneRef.current?.setWaterSimulation?.({
      response: waveResponse,
      damping: waveDamping,
      boundaryDamping: waveBoundaryDamping,
      fountainIndirect,
    });
  }, [waveResponse, waveDamping, waveBoundaryDamping, fountainIndirect]);
  useEffect(() => { sceneRef.current?.setReviewOverlays?.(reviewOverlays); }, [reviewOverlays]);
  useEffect(() => { sceneRef.current?.setToneMapping?.(toneMapping); }, [toneMapping]);
  useEffect(() => { sceneRef.current?.setHalfResSpray?.(halfResSpray); }, [halfResSpray]);
  useEffect(() => { sceneRef.current?.setRealWorld?.(realWorld); }, [realWorld, sceneTier]);
  useEffect(() => { sceneRef.current?.setLaserHaze?.(laserHaze); }, [laserHaze, sceneTier]);
  useEffect(() => { sceneRef.current?.setPoolReflection?.(poolReflection); }, [poolReflection, sceneTier]);
  // Real-world forward scatter is judged from the project's "STAND HERE" view when it has
  // one (realWorldLook.selectLitBeams), else from the live camera.
  const standHere = cameraViews.find(v => /stand[\s_-]*here/i.test(`${v.name} ${v.id}`))?.position || null;
  const standKey = standHere ? `${standHere.x},${standHere.y},${standHere.z}` : "";
  useEffect(() => {
    const [x, y, z] = standKey ? standKey.split(",").map(Number) : [];
    sceneRef.current?.setScatterViewer?.(standKey ? { x, y, z } : null);
  }, [standKey, sceneTier]);

  // Poll the renderer's own counters while the HUD is up. 4 Hz: the scene already
  // averages FPS over a second, so sampling faster would only add React renders.
  useEffect(() => {
    if (!showPerf) { setPerfStats(null); return; }
    const id = setInterval(() => {
      const s = sceneRef.current?.getPerfStats?.();
      if (s) setPerfStats({ ...s, renderScale: sceneRef.current?._renderScale ?? 1 });
    }, 250);
    return () => clearInterval(id);
  }, [showPerf]);
  useEffect(() => {
  if (!sceneRef.current) return;

  // When Pattern Designer has manual priority, Runtime Signal Selector controls the scene.
  // Do not also run FountainScene's internal pattern engine.
  if (manualPriority || sitePreview.active) {
    sceneRef.current.stopPattern();
    return;
  }

  if (pattern === "none") sceneRef.current.stopPattern();
  else sceneRef.current.playPattern(pattern, 0.88);
}, [pattern, manualPriority, sitePreview.active, sceneTier]);
  useEffect(() => {
  if (!sceneRef.current) return;
  sceneRef.current.setSignals({ ...engineSignals,
    fixtureIntensities: engineSignals.fixtureIntensities || null,
    fixtureLightStates: engineSignals.fixtureLightStates || null,
    fixtureMotion: engineSignals.fixtureMotion || null });
}, [engineSignals, sceneTier]);

  const screenshot = () => {
    const url = canvasRef.current?.toDataURL("image/png");
    if (url) { const a=document.createElement("a"); a.href=url; a.download=`aquaflow-${Date.now()}.png`; a.click(); }
  };

  const renderSmoothVideo = async () => {
    if (renderSettings.studioLook !== false && exportFormat === "video" && studioShowRef.current?.renderVideo) {
      await studioShowRef.current.renderVideo();
      return;
    }
    const scene = sceneRef.current;
    if (!scene || bake) return;
    if (recording) { scene.stopRecording(); setRecording(false); }
    setBakeMsg(null);
    const site = useICANPreviewStore.getState();
    const show = useShowStore.getState();
    const sampler = createBakeSampler({
      sitePreview: site,
      fixtures: useEngineeringStore.getState().fixtures,
      timelinePreviewPlan,
      timeline: {
        timelineTracks: show.timelineTracks, manualPatterns: show.manualPatterns,
        manualPatternMeta: show.manualPatternMeta, manualPriority: show.manualPriority,
        manualSignals: signals,
        mode: show.manualPriority ? "manualPattern" : pattern === "none" ? "timeline" : "manual",
        showDuration: show.currentShow?.duration,
      },
    });
    const total = sampler.defaultDurationS || 10;
    const startS = Math.min(Math.max(0, Number(bakeStart) || 0), Math.max(0, total - 0.1));
    const durationS = Number(bakeDuration) > 0 ? Number(bakeDuration) : Math.max(0.1, total - startS);
    // Final quality warms the water a little longer so dense high/ultra fields are full on frame 0.
    const plan = planBake({ resolution: exportRes, fps: exportFps, startS, durationS, ...(exportQuality !== "preview" ? { prerollS: 4 } : {}) });
    plan.motionBlur = {
      enabled: !!renderSettings.motionBlur,
      samples: Math.max(1, Math.min(64, Math.round(Number(renderSettings.motionBlurSamples) || 8))),
      shutterAngle: Number(renderSettings.shutterAngle) || 180,
      seed: 2026,
    };
    // The song the preview plays, cut to [startS, startS + length) and aligned to frame 0.
    const song = resolveExportSong({ source: sampler.source, site, programmerSong: programmerSong || liveAssetFiles.get(SONG_ASSET) || null });
    const audio = bakeAudio && song ? { file: song.file, loopS: song.loopS } : null;
    const musicSkipped = !song ? "no song attached" : !bakeAudio ? "Include music is off" : null;

    const abort = { aborted: false };
    bakeAbortRef.current = abort;
    const startedAt = Date.now();
    setBake({ frame: 0, frames: plan.frames, phase: "prepare", startedAt });
    // Freeze the live preview clock so nothing else advances while baking.
    if (site.active && site.playback === "playing") site.pause();
    // "View through camera": the render follows the camera track even after a free look.
    if (cam === CAMERA_MODES.ANIMATED && cameraTrack.keys.length) { scene.resumeCameraTrack?.(); setFreeLook(false); }
    let notice = "";
    try {
      const { runBakeJob } = await import("./finalRenderJob");
      const r = await runBakeJob({
        scene, plan, sampler, audio, exportQuality, format: exportFormat, effectiveQuality, bakeTier,
        wind: [windX, windZ], gpuClass: gpuProfile.gpuClass, projectName: useProjectStore.getState().metadata?.name || projectName, abort,
        onProgress: (p) => setBake(b => ({ ...(b || {}), ...p, startedAt })),
        onNotice: (m) => { notice = m; setBake(b => ({ ...(b || {}), notice: m })); },
      });
      if (r.cancelled) { setBakeMsg(null); return; }
      const mb = r.bytes ? ` · ${(r.bytes / 1e6).toFixed(1)} MB` : "";
      const music = r.hasAudio
        ? (r.audioInfo ? `♪ Music included (${r.audioInfo.codec.toUpperCase()} ${r.audioInfo.sampleRate / 1000} kHz stereo, ${r.audioInfo.durationS.toFixed(2)} s)`
          : "♪ Music included (WAV next to the frames)")
        : `No music: ${musicSkipped || r.audioNote || "the song could not be added"}`;
      setBakeMsg({
        text: `✓ ${r.width}×${r.height} · ${r.fps} fps · ${r.quality} · ${r.durationS.toFixed(1)} s`,
        music, musicWarn: !r.hasAudio && !!audio,
        tip: [
          r.format === "png" ? `${r.frames} PNG frames → ${r.file}` : `Saved to Downloads: ${r.file}`,
          `${r.codec}${r.hasAudio ? " + audio" : ""}${mb}${r.supersample > 1 ? ` · ${r.supersample}× supersampled` : ""}`,
          music,
          `Rendered in ${formatClock(r.tookS)} (${(r.tookS / r.frames).toFixed(2)} s/frame)`,
          ...r.fallbacks,
        ].join("\n"),
        file: r.file,
      });
    } catch (e) {
      const cancelled = e?.name === "AbortError";
      setBakeMsg({ text: cancelled ? "Render cancelled." : `Render failed: ${e?.message || e}`, tip: notice, error: !cancelled });
    } finally {
      bakeAbortRef.current = null;
      setBake(null);
    }
  };
  const cancelBake = () => { if (bakeAbortRef.current) bakeAbortRef.current.aborted = true; };
  useEffect(() => () => cancelBake(), []);
  useEffect(() => {
    if (!bake) return undefined;
    const id = setInterval(() => setBakeTick(n => n + 1), 1000);
    return () => clearInterval(id);
  }, [!!bake]);

  const toggleRecord = () => {
    if (!recording) {
      // 4K Video Export (AQ-S3-007) — capture at the chosen resolution + fps.
      if (sceneRef.current?.startRecording({ resolution: exportRes, fps: exportFps })) setRecording(true);
    } else { sceneRef.current?.stopRecording(); setRecording(false); }
  };

  const poolDesc = poolType === "circular"
    ? `Ø ${((params?.radius||6)*2).toFixed(1)}m`
    : `${(params?.width||12).toFixed(1)}×${(params?.length||8).toFixed(1)}m`;

  // Library drag-and-drop into the viewport. Declared here so the container element
  // below can carry the handlers; a no-op until edit mode is on.
  const libraryDrop = useLibraryDrop(editorRef.current);
  const saveViewportToEngineering = useCallback(() => {
    const graph = editorRef.current?.graph;
    if (!graph) return;
    const store = useEngineeringStore.getState();
    const center = poolCenter(store.geometry, store.params, store.poolType);
    store.updateEngineering({
      fixtures: graphToEngineeringFixtures(graph, store.fixtures, { center }),
      siteModels: graphToSiteModels(graph),
    });
    setEngineeringSaveState("Saved to Engineering");
    setTimeout(() => setEngineeringSaveState("Synced"), 1800);
  }, []);

  // ── Styles ──────────────────────────────────────────────────────────────────
  const btnSm = (active, color="#00aaff") => ({
    padding:"3px 8px", fontSize:10, cursor:"pointer", borderRadius:3,
    background: active ? `${color}22` : "transparent",
    color: active ? color : "#556677",
    border: `1px solid ${active ? color+"66" : "#0a2030"}`,
    fontFamily:"monospace", flexShrink:0,
  });

  const sectionLabel = { color:"#334455", fontSize:9, letterSpacing:"0.06em",
    textTransform:"uppercase", marginBottom:5, fontFamily:"monospace" };
  const subLabel = { color:"#4f6474", fontSize:9, marginBottom:4 };

  return (
    <div ref={containerRef}
      onDragOver={libraryDrop.onDragOver}
      onDrop={libraryDrop.onDrop}
      style={{ position:"relative", width:"100%", height:"100%", background:"#030806", overflow:"hidden", display:"flex" }}>

      {/* ── 3D Canvas ── (the Studio look, the Easy Fountain Design renderer, draws over it) */}
      <div style={{ position:"relative", flex:1, minWidth:0, display:"flex" }}>
        <canvas ref={canvasRef} aria-label="Interactive 3D fountain viewport" style={{ flex:1, display:"block", minWidth:0 }}
          onPointerEnter={() => sceneRef.current && setActiveScene(sceneRef.current)} />
        {renderSettings.studioLook !== false && (
          <StudioShowView ref={studioShowRef} cameraTrack={cameraTrack} followCamera={cam === CAMERA_MODES.ANIMATED}
            song={resolveExportSong({ source: sitePreview.active && sitePreview.plan ? "site-preview" : "timeline", site: sitePreview, programmerSong: programmerSong || liveAssetFiles.get(SONG_ASSET) || null })}
            render={renderSettings} namedView={studioNamedView} hidden={editMode} /* Edit works in the view below this one */ onClose={() => updateRender({ studioLook: false })} />
        )}
      </div>
      {freeLook && cam === CAMERA_MODES.ANIMATED && (
        <button type="button" onClick={() => { sceneRef.current?.resumeCameraTrack?.(); setFreeLook(false); }}
          style={{ position:"absolute", top:44, left:"50%", transform:"translateX(-50%)", zIndex:20, background:"#0f3346", color:"#33d6ff", border:"1px solid #33d6ff", borderRadius:12, padding:"3px 12px", fontSize:11, cursor:"pointer" }}>
          Free view · Back to camera
        </button>
      )}

      {/* Compact DCC-style header: mode and scene state remain visible while the
          viewport keeps almost all available screen area. */}
      <div style={{
        position:"absolute", top:10, left:12, zIndex:21, display:"flex", alignItems:"center", gap:5,
        padding:"5px 6px", borderRadius:6, background:"rgba(5,8,7,0.88)",
        border:"1px solid rgba(26,107,58,0.38)", boxShadow:"0 10px 28px rgba(0,0,0,0.28)",
        backdropFilter:"blur(8px)", fontFamily:"var(--font-mono)",
      }}>
        <button onClick={toggleEdit} title={editMode ? "Return to review mode" : "Edit objects in the viewport"} style={{
          ...btnSm(editMode, "#c9a227"), minWidth:52, padding:"4px 8px", color:editMode?"#e8d5a0":"#9aaa96",
        }}>{editMode ? "✓ Done" : "✎ Edit"}</button>
        <button onClick={() => { setEditMode(true); setFlowPanelOpen(false); setLightPanelOpen(false); setScreenPanelOpen(false); setAddMenuOpen(v => !v); }}
          aria-expanded={addMenuOpen} title="Add fixtures and 3D models"
          style={{ ...btnSm(addMenuOpen, "#3ddc84"), padding:"4px 9px", color:addMenuOpen?"#9fffc1":"#9aaa96", fontWeight:800 }}>
          ＋ Add
        </button>
        <button data-testid="water-flow-button" onClick={() => { setEditMode(true); setAddMenuOpen(false); setLightPanelOpen(false); setScreenPanelOpen(false); setFlowPanelOpen(v => !v); }}
          aria-expanded={flowPanelOpen} title="Add water anywhere: a stream, a spring, a waterfall or cascade, a spout out of a sculpture, nozzles on an object"
          style={{ ...btnSm(flowPanelOpen, "#58c7ff"), padding:"4px 9px", color:flowPanelOpen?"#bfe9ff":"#9aaa96", fontWeight:800 }}>
          ≋ Water
        </button>
        {/* Pool and ground: editor/ui/SitePanels.jsx */}
        <button data-testid="pool-button" onClick={() => openSitePanel("pool")}
          aria-expanded={sitePanel === "pool"} title="Draw a pool on the ground: rectangle, round or any outline; then set its size, place and levels by numbers"
          style={{ ...btnSm(sitePanel === "pool", "#58c7ff"), padding:"4px 9px", color:sitePanel === "pool"?"#bfe9ff":"#9aaa96", fontWeight:800 }}>
          ◯ Pool
        </button>
        <button data-testid="ground-button" onClick={() => openSitePanel("ground")}
          aria-expanded={sitePanel === "ground"} title="Draw the ground: grass, paving, soil, rock or sand"
          style={{ ...btnSm(sitePanel === "ground", "#9ad17a"), padding:"4px 9px", color:sitePanel === "ground"?"#d6f5c4":"#9aaa96", fontWeight:800 }}>
          ▦ Ground
        </button>
        <button data-testid="light-button" onClick={() => { setEditMode(true); setAddMenuOpen(false); setFlowPanelOpen(false); setScreenPanelOpen(false); setLightPanelOpen(v => !v); }}
          aria-expanded={lightPanelOpen} title="Lighting design: put lights anywhere and aim them, real lumens and beams, lux meter and lux view"
          style={{ ...btnSm(lightPanelOpen, "#ffc45c"), padding:"4px 9px", color:lightPanelOpen?"#ffe3a8":"#9aaa96", fontWeight:800 }}>
          ✺ Light
        </button>
        {/* LED screens: editor/ui/ScreenPanel.jsx */}
        <button data-testid="screen-button" onClick={() => { setEditMode(true); setAddMenuOpen(false); setFlowPanelOpen(false); setLightPanelOpen(false); setScreenPanelOpen(v => !v); }}
          aria-expanded={screenPanelOpen} title="LED screens on the buildings: flat, curved, corner wrap, folding, cylinder, mesh, LED bars; pictures and videos on them"
          style={{ ...btnSm(screenPanelOpen, "#b48cff"), padding:"4px 9px", color:screenPanelOpen?"#e2d2ff":"#9aaa96", fontWeight:800 }}>
          ▣ Screens
        </button>
        {/* LED facade (pixel lines and grids on the buildings): editor/ui/FacadePanel.jsx */}
        <button data-testid="facade-button" onClick={() => { setEditMode(true); setFacadePanelOpen(v => !v); }}
          aria-expanded={facadePanelOpen} title="LED facade: lines and grids of LED pixels on the buildings, effects and pixel-mapped video, patch and Art-Net / sACN output"
          style={{ ...btnSm(facadePanelOpen, "#5cd6ff"), padding:"4px 9px", color:facadePanelOpen?"#c9f1ff":"#9aaa96", fontWeight:800 }}>
          ⁞ Facade
        </button>
        <span style={{ width:1, height:16, background:"rgba(26,107,58,0.35)" }} />
        <button onClick={() => sceneRef.current?.fitCameraToDesign?.()} title="Frame all objects" style={{ ...btnSm(false), padding:"4px 7px", color:"#9aaa96" }}>⤢</button>
        <span title={sitePreview.active ? "Simulation running — no hardware output" : `Signal source: ${engineSignals?.source || "preview"}`}
          style={{ width:7, height:7, borderRadius:"50%", margin:"0 4px", background:sitePreview.active ? "#34d399" : "#c9a227" }} />
        <button onClick={() => setSidebarOpen(v => !v)} title={sidebarOpen ? "Hide properties sidebar" : "Show properties sidebar"}
          aria-expanded={sidebarOpen} style={{ ...btnSm(sidebarOpen), padding:"4px 7px", color:sidebarOpen?"#58c7ff":"#607264" }}>
          ◧
        </button>
      </div>

      {addMenuOpen && editMode && editorRef.current && <div style={{
        position:"absolute", top:54, left:12, zIndex:30, width:360, maxWidth:"calc(100% - 24px)",
        maxHeight:"min(520px, calc(100% - 76px))", overflowY:"auto", padding:10,
        borderRadius:7, background:"rgba(3,8,18,0.96)", border:"1px solid rgba(61,220,132,0.38)",
        boxShadow:"0 18px 50px rgba(0,0,0,0.55)", backdropFilter:"blur(10px)",
      }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:7 }}>
          <strong style={{ color:"#cfe0f0", fontSize:11, letterSpacing:".06em" }}>ADD TO SCENE</strong>
          <button onClick={() => setAddMenuOpen(false)} style={{ ...btnSm(false), padding:"2px 6px" }}>✕</button>
        </div>
        <button onClick={() => { setAddMenuOpen(false); setFlowPanelOpen(true); }}
          style={{ ...btnSm(true, "#58c7ff"), width:"100%", padding:"7px 9px", marginBottom:8, textAlign:"left", fontSize:11 }}>
          ≋ Water — stream, spring, waterfall, spout, nozzles on an object
        </button>
        <button onClick={() => { setAddMenuOpen(false); setLightPanelOpen(true); }}
          style={{ ...btnSm(true, "#ffc45c"), width:"100%", padding:"7px 9px", marginBottom:8, textAlign:"left", fontSize:11 }}>
          ✺ Light — uplights, wall washers, floods, spots, grazers, moving heads; lux meter
        </button>
        <button onClick={() => { setAddMenuOpen(false); setScreenPanelOpen(true); }}
          style={{ ...btnSm(true, "#b48cff"), width:"100%", padding:"7px 9px", marginBottom:8, textAlign:"left", fontSize:11 }}>
          ▣ LED screen — flat, curved, corner wrap, folding, cylinder, mesh, LED bars; pictures and videos
        </button>
        <LibraryPalette editor={editorRef.current} compact />
      </div>}

      {lightPanelOpen && editMode && editorRef.current && lightToolRef.current && (
        <LightPanel tool={lightToolRef.current} onClose={() => setLightPanelOpen(false)} />
      )}

      {screenPanelOpen && editMode && editorRef.current && screenToolRef.current && (
        <ScreenPanel tool={screenToolRef.current} screens={mediaSurfaces} media={mediaLibraryList} onClose={() => setScreenPanelOpen(false)} />
      )}

      {facadePanelOpen && editMode && editorRef.current && facadeToolRef.current && (
        <FacadePanel tool={facadeToolRef.current} facades={ledFacades} media={mediaLibraryList} output={pixelOutput} onClose={() => setFacadePanelOpen(false)} />
      )}

      {sitePanel === "pool" && editMode && editorRef.current && poolToolRef.current && (
        <PoolPanel tool={poolToolRef.current} basins={projectBasins} geometry={projectGeometry} onClose={() => setSitePanel(null)} />
      )}

      {sitePanel === "ground" && editMode && editorRef.current && groundToolRef.current && (
        <GroundPanel tool={groundToolRef.current} surfaces={projectSurfaces} onClose={() => setSitePanel(null)} />
      )}

      {flowPanelOpen && editMode && editorRef.current && flowToolRef.current && (
        <WaterFlowPanel tool={flowToolRef.current} flows={projectFlows} falls={projectFalls} rivers={projectRivers} onClose={() => setFlowPanelOpen(false)} />
      )}

      {/* ── Editing workspace chrome ── */}
      {editMode && editorRef.current && (
        <EditorToolbar editor={editorRef.current} scene={sceneRef.current}
          onSave={saveViewportToEngineering} saveLabel={engineeringSaveState}
          onExitEditor={() => { sceneRef.current?.setQuadView?.(false); setEditMode(false); }} />
      )}

      {reviewMode && (
        <div style={{
          position:"absolute", top:54, left:12, zIndex:14, pointerEvents:"none",
          padding:"7px 10px", borderRadius:6, background:"rgba(4,10,16,0.72)",
          border:"1px solid rgba(215,185,87,0.28)", backdropFilter:"blur(6px)",
        }}>
          <div style={{ color:"#e8eef6", fontSize:12, fontWeight:700, lineHeight:1.2 }}>{projectName || "AquaFlow Scene"}</div>
          <div style={{ color:"#8ea4b8", fontSize:10, fontFamily:"monospace", marginTop:3 }}>
            {fixtureCount} fixtures · {poolDesc} · {(hydraulics?.totalFlowM3Hr||0).toFixed(1)} m³/h
          </div>
        </div>
      )}

      {/* ── Performance HUD (AF-3D-013) ──
          The realism tiers are a frame-budget trade, so the budget has to be visible:
          without it, "is High affordable on this machine?" is guesswork. Polled at
          4 Hz — the scene already averages over a one-second window, and re-rendering
          this overlay every frame would itself cost frames. */}
      {/* Artistic preview badge: nobody should mistake it for a real-world simulation. */}
      {!realWorld && (
        <div data-testid="artistic-badge" title="Manual looks (crownTuft, topLitFraction, columnGlow) are drawn as set. Turn on Real-world simulation in Render ▸ Real-world."
          style={{
            position:"absolute", top:12, left:"50%", transform:"translateX(-50%)", zIndex:16, pointerEvents:"auto",
            padding:"5px 12px", borderRadius:14, fontSize:11, fontWeight:700, color:"#fff",
            background:"rgba(40,26,4,0.82)", border:"1px solid rgba(255,190,70,0.9)", whiteSpace:"nowrap",
          }}>
          ⚠ {ARTISTIC_STAMP_TEXT}
        </div>
      )}

      {showPerf && perfStats && (
        <div title={[
            `${perfStats.ms} ms · peak ${perfStats.worstMs} ms`,
            `Tier: ${perfStats.quality} · ${perfStats.backend} · ${adaptiveQuality ? "adaptive" : "fixed"}`,
            `Particles: ${perfStats.particles.toLocaleString()}`,
            `Draws: ${perfStats.drawCalls} · ${Math.round(perfStats.triangles / 1000)}k tris`,
            `Pixel ratio: ${perfStats.features.pixelRatio.toFixed(1)}x`,
          ].join("\n")}
          style={{
            position:"absolute", top:12, right:(sidebarOpen ? layout.previewSidebar : 0) + 20, zIndex:15,
            display:"flex", alignItems:"baseline", gap:6, padding:"4px 9px", borderRadius:6, fontFamily:"monospace",
            background:"rgba(4,10,16,0.72)", border:"1px solid rgba(88,199,255,0.22)", backdropFilter:"blur(6px)",
          }}>
          <span style={{ fontSize:14, fontWeight:700,
            color: perfStats.fps >= 55 ? "#3ddc84" : perfStats.fps >= 30 ? "#ffcc00" : "#ff5544" }}>{perfStats.fps}</span>
          <span style={{ fontSize:9, color:"#8ea4b8" }}>fps</span>
          <span style={{ fontSize:9, color:"#58c7ff", textTransform:"capitalize" }}>{perfStats.quality}</span>
          {perfStats.renderScale < 1 && <span style={{ fontSize:9, color:"#ffcc00" }}>{Math.round(perfStats.renderScale * 100)}%</span>}
        </div>
      )}

      {/* ── Presentation caption overlay (AQ-S3-006) ── */}
      {presenting && tourCaption && (
        <div style={{
          position:"absolute", left:0, right:0, bottom:24, display:"flex", justifyContent:"center",
          pointerEvents:"none", zIndex:20,
        }}>
          <div style={{
            maxWidth:"80%", padding:"10px 18px", borderRadius:10, textAlign:"center",
            background:"rgba(2,6,16,0.72)", color:"#eaf2ff", fontSize:15, letterSpacing:0.2,
            border:"1px solid rgba(120,150,200,0.3)", backdropFilter:"blur(4px)",
          }}>{tourCaption}</div>
        </div>
      )}

      {/* ── Right sidebar (drag its left edge to resize) ── */}
      {sidebarOpen && <ResizeHandle
        axis="x"
        title="Drag to resize the preview sidebar · double-click to reset"
        onStart={() => beginDrag("previewSidebar")}
        onEnd={endDrag}
        onReset={() => resetPanel("previewSidebar")}
        onResize={(d) => resize("previewSidebar", d, {
          invert: true, containerPx: containerRef.current?.clientWidth || 0,
        })}
      />}
      {sidebarOpen && <div style={{ width:layout.previewSidebar, flexShrink:0, background:"linear-gradient(180deg,#0c1410 0%,#080e0a 100%)", borderLeft:"1px solid rgba(26,107,58,0.25)", display:"flex", flexDirection:"column", overflow:"hidden", boxShadow:"-12px 0 30px rgba(0,0,0,0.18)" }}>

        {/* Tabs */}
        <div style={{ display:"flex", borderBottom:"1px solid #0a2030" }}>
          {[["render","Render"],["design","Edit"],["signals","Live"],["info","Eng"]].map(([key,label])=>(
            <button key={key} onClick={()=>setTab(key)} title={key==="info" ? "Engineering" : undefined} style={{
              flex:1, minWidth:0, padding:"6px 0", background:"transparent", border:"none",
              borderBottom: tab===key ? "2px solid #c9a227" : "2px solid transparent",
              color: tab===key ? "#d4ac3a" : "#607264",
              fontSize:10, cursor:"pointer",
            }}>{label}</button>
          ))}
        </div>

        <div style={{ flex:1, minHeight:0, overflowY:"auto", padding:"8px 10px" }}>
          <ICANPreviewControls />

          {/* ── DESIGN TAB — the 3D editing workspace ── */}
          {tab==="design" && (<>
            <button
              onClick={toggleEdit}
              title="Select fixtures, move or rotate them with the gizmo, drag in new fixtures and type exact coordinates"
              style={{
                ...btnSm(editMode), width:"100%", textAlign:"center",
                padding:"6px 0", marginBottom:8, fontSize:11,
              }}>
              {editMode ? "Exit edit mode" : "Edit objects"}
            </button>

            {editMode && editorRef.current && (<>
              <div style={{ marginBottom:10 }}><Inspector editor={editorRef.current} /></div>
              <div style={{ marginBottom:10 }}><LibraryPalette editor={editorRef.current} /></div>
              <div style={{ marginBottom:10 }}><SceneTree editor={editorRef.current} /></div>
              <div style={{ marginBottom:10 }}><ShortcutHint /></div>
            </>)}
          </>)}

          {/* ── RENDER TAB ── */}
          {tab==="render" && (<>
            <Section title="Real-world" defaultOpen>
              <label title="Play the show with the Easy Fountain Design renderer: drops keep the swing they left with, bloom, reflective water, night sky"
                style={{ display:"flex", alignItems:"center", gap:6, fontSize:11, color:"#cde", margin:"2px 0 6px" }}>
                <input type="checkbox" checked={renderSettings.studioLook !== false} onChange={(e) => updateRender({ studioLook: e.target.checked })} />
                Studio look (Easy Fountain Design renderer)
              </label>
              <label title="Lit spray clouds drifting over the jets (Studio look). Off: clear night air, no haze or fog."
                style={{ display:"flex", alignItems:"center", gap:6, fontSize:11, color:"#cde", margin:"0 0 6px 18px", opacity: renderSettings.studioLook !== false ? 1 : 0.5 }}>
                <input type="checkbox" checked={renderSettings.studioMist === true} disabled={renderSettings.studioLook === false}
                  onChange={(e) => updateRender({ studioMist: e.target.checked })} />
                Spray mist clouds
              </label>
              <RealismReport fixtures={engineeringFixtures} realWorld={realWorld} onToggle={setRealWorld} />
            </Section>
            <Section title="View" defaultOpen>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:3, marginBottom:10 }}>
              {ENVS.map(e=>(
                <button key={e.key} onClick={()=>setEnv(e.key)} style={{
                  ...btnSm(env===e.key), padding:"5px 4px",
                  borderLeft: `3px solid ${e.color==='#030810'?'#0066ff':e.color==='#180820'?'#8800cc':e.color==='#6ab4d8'?'#ffaa00':'#ff2200'}`,
                }}>{e.label}</button>
              ))}
            </div>

            <div style={subLabel}>Camera</div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:3, marginBottom:8 }}>
              <button onClick={() => sceneRef.current?.fitCameraToDesign?.()} style={{
                ...btnSm(false,"#00ff88"), textAlign:"left", padding:"4px 6px",
              }}>Fit design</button>
              {CAMS.map(c=>(
                <button key={c.key} onClick={()=>setCam(c.key)} title={c.key==="orbit" ? "Drag to orbit · scroll to zoom · right-drag to pan" : c.label} style={{
                  ...btnSm(cam===c.key), textAlign:"left", padding:"4px 6px",
                }}>{c.icon} {c.label}</button>
              ))}
            </div>
            {cameraViews.length > 0 && (
              <>
                <div style={subLabel}>Saved views</div>
                <div style={{ display:"flex", flexDirection:"column", gap:2, marginBottom:10 }} data-testid="saved-camera-views">
                  {cameraViews.map(view => (
                    <button key={view.id} onClick={() => selectCameraView(view.id)} title={view.note || view.name} style={{
                      ...btnSm(cam === NAMED_CAMERA_MODE && activeCameraView === view.id), textAlign:"left", padding:"4px 6px",
                    }}>⌖ {view.name}</button>
                  ))}
                </div>
              </>
            )}

            <div style={subLabel}>Camera animation</div>
            <div style={{ display:"flex", gap:3, marginBottom:5 }}>
              <button onClick={saveCameraKey} style={{ ...btnSm(!!cameraKeyHere, "#00dca0"), flex:1 }}>
                {cameraKeyHere ? "Update key" : "+ Camera key"}
              </button>
              {cameraKeyHere && <button onClick={() => deleteCameraKey(cameraKeyHere.id)} style={btnSm(false, "#ff6677")}>Delete</button>}
            </div>
            {cameraKeyHere && <select value={cameraKeyHere.ease} onChange={e => updateRender({ cameraTrack: updateCameraKey(cameraTrack, cameraKeyHere.id, { ease: e.target.value }) })}
              title="How the camera leaves this key" style={{ width:"100%", marginBottom:5, background:"#0b1220", color:"#cde", border:"1px solid #24405e", fontSize:10 }}>
              {["smooth","linear","easeIn","easeOut","hold","cut"].map(e => <option key={e} value={e}>{e}</option>)}
            </select>}
            <div title="Camera row — click a diamond to move the show playhead" style={{ position:"relative", height:22, marginBottom:6, border:"1px solid #24405e", borderRadius:3, background:"#08111d" }}>
              <span style={{ position:"absolute", left:3, top:3, fontSize:8, color:"#61798d" }}>Camera</span>
              {cameraTrack.keys.map(key => <button key={key.id} onClick={() => { useShowStore.getState().setPlayhead(key.t); setCam(CAMERA_MODES.ANIMATED); }}
                title={`${key.label || "Camera key"} · ${key.t.toFixed(2)} s · ${key.ease}`}
                style={{ position:"absolute", left:`calc(${Math.min(100, key.t / showDuration * 100)}% - 5px)`, top:8, width:10, height:10, padding:0, border:0,
                  transform:"rotate(45deg)", background:cameraKeyHere?.id === key.id ? "#fff" : "#33d6ff", cursor:"pointer" }} />)}
            </div>
            <select defaultValue="" onChange={e => { if (e.target.value) addCameraMove(e.target.value); e.target.value = ""; }}
              style={{ width:"100%", marginBottom:8, background:"#0b1220", color:"#cde", border:"1px solid #24405e", fontSize:10 }}>
              <option value="">Add 10 s camera move…</option>
              {CAMERA_MOVES.map(move => <option key={move.key} value={move.key}>{move.label}</option>)}
            </select>

            </Section>
            <Section title="Quality" defaultOpen>
            <div style={{ display:"flex", gap:3, marginBottom:10 }}>
              {["auto","eco","low","medium","high"].map(q=>(
                <button key={q} onClick={()=>setQuality(q)} title={q==="auto" ? `Detected for this GPU: ${gpuProfile.tier}` : q==="eco" ? "Entry GPUs: small particle budget, no shadows/reflection" : undefined}
                  style={{ ...btnSm((quality || "auto")===q), flex:1, flexShrink:1, minWidth:0, padding:"3px 0", textAlign:"center", textTransform:"capitalize" }}>{q}</button>
              ))}
            </div>
            <label title={`Lowers resolution, then quality, when below 30 fps.\nGPU: ${gpuProfile.renderer || "unknown"} (${gpuProfile.gpuClass}) · rendering ${effectiveQuality}${renderScale < 1 ? ` at ${Math.round(renderScale * 100)}%` : ""}`}
              style={{ display:"flex", alignItems:"center", gap:6, marginBottom:8, color:"#71869a", fontSize:9 }}>
              <input type="checkbox" checked={adaptiveQuality} onChange={e=>setAdaptiveQuality(e.target.checked)} />
              Adaptive
            </label>

            </Section>
            <Section title="Look">
            <div style={subLabel}>Tone mapping</div>
            <div style={{ display:"flex", gap:3, marginBottom:6 }}>
              {[["aces","ACES"],["acescg","ACEScg"],["agx","AgX"],["neutral","Neutral"]].map(([id,label])=>(
                <button key={id} onClick={()=>setToneMapping(id)} title={id==="aces" ? "Default look" : id==="acescg" ? "ACEScg working colour space" : id==="agx" ? "Saturated night LED colour without hue skew" : "Hue-preserving daytime colour"}
                  style={{ ...btnSm(toneMapping===id), flex:1, textAlign:"center" }}>{label}</button>
              ))}
            </div>
            {effectiveQuality === "medium" && (
              <label style={{ display:"flex", alignItems:"center", gap:6, marginBottom:10, color:"#71869a", fontSize:9 }}>
                <input type="checkbox" checked={halfResSpray} onChange={e=>setHalfResSpray(e.target.checked)} />
                Half-res spray
              </label>
            )}

            <div style={subLabel}>Light colour</div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:3, marginBottom:6 }}>
              {LIGHT_PRESETS.map(lp=>(
                <div key={lp.color} onClick={()=>setLightCol(lp.color)} title={lp.label} style={{
                  width:"100%", paddingBottom:"100%", background:lp.color, borderRadius:3,
                  cursor:"pointer", border:lightCol===lp.color?"2px solid #fff":"1px solid #222",
                  position:"relative",
                }}/>
              ))}
            </div>
            <input type="color" value={lightCol} onChange={e=>setLightCol(e.target.value)}
              style={{ width:"100%", height:22, cursor:"pointer", border:"none", background:"none", marginBottom:10 }}/>

            <div style={subLabel}>Pattern</div>
            <select value={pattern} onChange={e => setPattern(e.target.value)}
              style={{ width:"100%", fontSize:10, padding:"3px 4px", marginBottom:6, background:"#0b1220", color:"#cde", border:"1px solid #24405e", borderRadius:4, textTransform:"capitalize" }}>
              {PATTERNS.map(p => <option key={p} value={p}>{p === "none" ? "Project timeline" : p}</option>)}
            </select>
            </Section>
            <Section title="Look for AquaFlow Render">
              <RenderLookSection renderStudio={renderSettings.renderStudio} onChange={(renderStudio) => updateRender({ renderStudio })} />
            </Section>
            <Section title="Water">
            {[
              ["Impact response", waveResponse, setWaveResponse, 0, 2, 0.05, value => `${value.toFixed(2)}×`],
              ["Surface damping", waveDamping, setWaveDamping, 0.94, 0.999, 0.001, value => value.toFixed(3)],
              ["Edge reflection", waveBoundaryDamping, setWaveBoundaryDamping, 0.5, 1, 0.01, value => `${Math.round(value * 100)}%`],
            ].map(([label, value, setter, min, max, step, format]) => (
              <label key={label} style={{ display:"block", marginBottom:6 }}>
                <span style={{ display:"flex", justifyContent:"space-between", color:"#71869a", fontSize:9 }}>
                  <span>{label}</span><span style={{ color:"#58c7ff" }}>{format(value)}</span>
                </span>
                <input type="range" min={min} max={max} step={step} value={value}
                  onChange={event => setter(Number(event.target.value))}
                  style={{ width:"100%", accentColor:"#21b6d7" }} />
              </label>
            ))}

            <label title="Strength of the fountain reflected in the pool. 0% disables the reflection; the pool water stays visible." style={{ display:"block", marginBottom:8 }}>
              <span style={{ display:"flex", justifyContent:"space-between", color:"#71869a", fontSize:9 }}>
                <span>Pool water reflection</span><span style={{ color:"#58c7ff" }}>{Math.round(poolReflection * 100)}%</span>
              </span>
              <input type="range" aria-label="Pool water reflection" min={0} max={1} step={0.05} value={poolReflection}
                onChange={event => setPoolReflection(Number(event.target.value))} style={{ width:"100%", accentColor:"#21b6d7" }} />
            </label>

            <label title="Virtual point-light clusters around illuminated jets. This is a real-time approximation, not path-traced water illumination." style={{ display:"flex", alignItems:"center", gap:6, marginBottom:8, color:"#71869a", fontSize:9 }}>
              <input type="checkbox" aria-label="Fountain indirect lighting" checked={fountainIndirect} onChange={event => setFountainIndirect(event.target.checked)} />
              Fountain indirect light · approximation
            </label>

            <div style={subLabel}>Wind</div>
            {[["X",windX,setWindX],["Z",windZ,setWindZ]].map(([axis,val,setter])=>(
              <div key={axis} style={{ marginBottom:6 }}>
                <div style={{ display:"flex", justifyContent:"space-between", marginBottom:2 }}>
                  <span style={{ color:"#556677", fontSize:9 }}>{axis}-axis</span>
                  <span style={{ color:"#00aaff", fontSize:9 }}>{val.toFixed(1)} m/s</span>
                </div>
                <input type="range" min={-4} max={4} step={0.1} value={val}
                  onChange={e=>setter(parseFloat(e.target.value))}
                  style={{ width:"100%", accentColor:"#00aaff" }}/>
              </div>
            ))}
            <div style={subLabel} title="Laser beams are only visible where light scatters: haze machines, water mist or fog. 0 = clear air (only the spots on the water show).">Haze (laser beams)</div>
            <div style={{ display:"flex", justifyContent:"space-between", marginBottom:2 }}>
              <span style={{ color:"#556677", fontSize:9 }}>{laserHaze < 0.1 ? "Clear air" : laserHaze < 0.5 ? "Light haze" : "Heavy haze"}</span>
              <span style={{ color:"#ec4899", fontSize:9 }}>{Math.round(laserHaze * 100)}%</span>
            </div>
            <input type="range" aria-label="Haze for laser beams" min={0} max={1} step={0.05} value={laserHaze}
              onChange={e=>setLaserHaze(parseFloat(e.target.value))} style={{ width:"100%", accentColor:"#ec4899" }}/>
            </Section>
            <Section title="Overlays">
            {[
              ["Info card", reviewMode, setReviewMode],
              ["Scale overlays", reviewOverlays, setReviewOverlays],
              ["Performance", showPerf, setShowPerf],
            ].map(([label, on, setter]) => (
              <label key={label} style={{ display:"flex", alignItems:"center", gap:6, marginBottom:4, color:"#71869a", fontSize:9 }}>
                <input type="checkbox" checked={!!on} onChange={e => setter(e.target.checked)} />{label}
              </label>
            ))}
            </Section>
            <Section title="Present">
            <div style={{ display:"flex", flexDirection:"column", gap:3, marginBottom:10 }}>
              <button onClick={togglePresentation} style={{ ...btnSm(presenting), textAlign:"left", padding:"4px 6px" }}>
                {presenting ? "■ Stop presentation" : "▶ Present to client"}
              </button>
              <button onClick={enterVR} disabled={!vrSupported} title={vrSupported ? "Enter immersive VR" : "No VR headset detected"} style={{
                ...btnSm(false), textAlign:"left", padding:"4px 6px",
                opacity: vrSupported ? 1 : 0.5, cursor: vrSupported ? "pointer" : "not-allowed",
              }}>🥽 Enter VR {vrSupported ? "" : "(unavailable)"}</button>
            </div>

            </Section>
          </>)}

          {/* ── SIGNALS TAB ── */}
          {tab==="signals" && (<>

<div style={{ color:"#00aaff", fontSize:9, marginBottom:8, fontFamily:"monospace" }}>
  Source: {engineSignals?.source || "—"} · Active clips: {engineSignals?.activeClips?.length || 0}
</div>
<div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:8 }}>
  <div style={{
    width:18,
    height:18,
    borderRadius:3,
    border:"1px solid #334455",
    background:`rgb(
      ${Math.round((engineSignals?.lightingColor?.r ?? 1) * 255)},
      ${Math.round((engineSignals?.lightingColor?.g ?? 1) * 255)},
      ${Math.round((engineSignals?.lightingColor?.b ?? 1) * 255)}
    )`
  }} />
  <div style={{ color:"#778899", fontSize:9, fontFamily:"monospace" }}>
    RGB: R{Math.round((engineSignals?.lightingColor?.r ?? 1) * 255)}
    {" "}G{Math.round((engineSignals?.lightingColor?.g ?? 1) * 255)}
    {" "}B{Math.round((engineSignals?.lightingColor?.b ?? 1) * 255)}
  </div>
</div>
<div style={{ color:"#00ff88", fontSize:9, fontFamily:"monospace", marginBottom:8 }}>
  Manual Priority: {manualPriority ? "ON" : "OFF"} · Playback: {playbackState || "—"}
</div>
{engineSignals?.activeClips?.length > 0 && (
  <div style={{ marginBottom:8 }}>
    <div style={{ color:"#334455", fontSize:9, marginBottom:4, textTransform:"uppercase" }}>
      Active Clips
    </div>
    {engineSignals.activeClips.slice(0, 5).map((clip, idx) => (
      <div key={`${clip.id || idx}`} style={{ color:"#99aabb", fontSize:9, fontFamily:"monospace", marginBottom:2 }}>
        {clip.type} · {Math.round((clip.intensity || 0) * 100)}%
      </div>
    ))}
  </div>
)}
<div style={{ color:"#334455", fontSize:9, margin:"8px 0 4px", textTransform:"uppercase" }}>
  Device Groups
</div>

{Object.entries(engineSignals?.groups || {}).map(([groupId, value]) => (
  <div key={groupId} style={{ marginBottom:6 }}>
    <div style={{ display:"flex", justifyContent:"space-between", marginBottom:2 }}>
      <span style={{ color:"#778899", fontSize:9 }}>
        {groupId.replaceAll("_", " ")}
      </span>
      <span style={{ color:"#00aaff", fontSize:9, fontFamily:"monospace" }}>
        {Math.round((value || 0) * 100)}%
      </span>
    </div>
    <div style={{ height:3, background:"#0a1825", borderRadius:1, overflow:"hidden" }}>
      <div style={{
        width:`${(value || 0) * 100}%`,
        height:"100%",
        background:"#00aaff",
        borderRadius:1
      }}/>
    </div>
  </div>
))}
            {[
              ["pump","Pump",       "#00aaff"],
              ["valve","Valve",     "#00ccaa"],
              ["lighting","Lights", "#ffcc00"],
              ["flame","Flame",     "#ff6600"],
              ["fog","Fog",         "#aabbcc"],
              ["laser","Laser",     "#ff00ff"],
            ].map(([key,label,color])=>(
              <div key={key} style={{ marginBottom:8 }}>
                <div style={{ display:"flex", justifyContent:"space-between", marginBottom:2 }}>
                  <span style={{ color, fontSize:9 }}>{label}</span>
                  <span style={{ color, fontSize:9, fontFamily:"monospace" }}>{Math.round((engineSignals?.[key] ?? 0)*100)}%</span>
                </div>
                <div style={{ height:3, background:"#0a1825", borderRadius:1, marginBottom:3, overflow:"hidden" }}>
                  <div style={{ width:`${(engineSignals?.[key] ?? 0)*100}%`, height:"100%", background:color, borderRadius:1 }}/>
                </div>
                <input type="range" min={0} max={1} step={0.01} value={engineSignals?.[key] ?? 0}
                  onChange={e => {
                                              if (useDryRunPreview) return;

                                             setSignals(s => ({
                                                    ...s,
                                                   [key]: parseFloat(e.target.value)
                                               }));
                                             }}
                  style={{ width:"100%", accentColor:color }}/>
              </div>
            ))}
          </>)}

          {/* ── ENGINEERING INFO TAB ── */}
          {tab==="info" && (<>
            <HydraulicPreviewPanel {...engineeringPreview} />
            <div style={{ color: hasData?"#00ff88":"#334455", fontSize:9, marginBottom:6 }}>
              {hasData ? "● Live sync active" : "○ No project loaded"}
            </div>
            <div style={{ color:"#556677", fontSize:9, marginBottom:2 }}>Project</div>
            <div style={{ color:"#7ab", fontSize:10, marginBottom:8, wordBreak:"break-word" }}>{projectName||"—"}</div>
            {[
              ["Pool type", poolType||"—",     "#00ccaa"],
              ["Dimensions", poolDesc,          "#00ccaa"],
              ["Fixtures",   `${fixtureCount}`, "#00aaff"],
              ...(siteWaterCount > 0 ? [["Site outlets", `${siteWaterCount}`, "#3ddc84"]] : []),
              ...(sitePumpCount > 0 ? [["Site pumps", `${sitePumpCount}`, "#ffcc55"]] : []),
              ["Flow",  `${(hydraulics?.totalFlowM3Hr||0).toFixed(2)} m³/h`, "#ffcc00"],
              ["Pipe",  `DN${hydraulics?.recommendedPipeMm||50}`,            "#ff8800"],
              ["Pump",  `${(hydraulics?.recommendedPumpKw||0).toFixed(2)} kW`,"#ff8800"],
              ["TDH",   `${(hydraulics?.totalDynamicHeadM||0).toFixed(1)} m`, "#ffcc00"],
              ["Power", `${(hydraulics?.totalWatts||0).toFixed(0)} W`,        "#ff4444"],
            ].map(([label,val,color])=>(
              <div key={label} style={{ display:"flex", justifyContent:"space-between", padding:"3px 0", borderBottom:"1px solid #0a1520" }}>
                <span style={{ color:"#334455", fontSize:9 }}>{label}</span>
                <span style={{ color, fontSize:9, fontFamily:"monospace" }}>{val}</span>
              </div>
            ))}
            {!hasData && (
              <div style={{ marginTop:8, color:"#223344", fontSize:9, lineHeight:1.5 }}>
                No design loaded
              </div>
            )}
          </>)}
        </div>

        {/* Bottom actions */}
        <div style={{ flexShrink:0, borderTop:"1px solid #0a2030", padding:"6px 8px", display:"flex", flexDirection:"column", gap:4 }}>
          {/* The old "Dry-Run Preview" toggle was removed: its session producer lived in the
              retired ShowProgrammerPanel, so it could never receive data. */}
          <div style={{ display:"flex", gap:4 }}>
            <button onClick={screenshot} title="Save a PNG screenshot" style={{ ...btnSm(false,"#00ff88"), color:"#00ff88", flex:1, textAlign:"center" }}>
              Screenshot
            </button>
            <button onClick={toggleRecord} disabled={!!bake} title={`Live screen capture at ${exportRes==="4k"?"4K":exportRes} · ${exportFps} fps (real time — may stutter on heavy scenes)`}
              style={{ ...btnSm(recording,"#ff4444"), color:recording?"#ff4444":"#ff8866", flex:1, textAlign:"center" }}>
              {recording ? "⏹ Stop" : "⏺ Record"}
            </button>
          </div>
          <details>
            <summary style={{ color:"#71869a", fontSize:9, cursor:"pointer", padding:"2px 0" }}>Video export</summary>
            <div style={{ display:"flex", flexDirection:"column", gap:4, marginTop:4 }}>
          {!recording && (
            <div style={{ display:"flex", gap:3 }}>
              <select value={exportRes} onChange={e=>setExportRes(e.target.value)} title="Export resolution"
                style={{ flex:1, fontSize:11, padding:"3px 4px", background:"#0b1220", color:"#cde", border:"1px solid #24405e", borderRadius:4 }}>
                <option value="720p">720p</option>
                <option value="1080p">1080p</option>
                <option value="1440p">1440p</option>
                <option value="4k">4K UHD</option>
              </select>
              <select value={exportFps} onChange={e=>setExportFps(Number(e.target.value))} title="Export frame rate"
                style={{ width:74, fontSize:11, padding:"3px 4px", background:"#0b1220", color:"#cde", border:"1px solid #24405e", borderRadius:4 }}>
                <option value={24}>24 fps</option>
                <option value={30}>30 fps</option>
                <option value={60}>60 fps</option>
              </select>
            </div>
          )}
          <div style={{ border:"1px solid #1d4d3a", borderRadius:4, padding:6, display:"flex", flexDirection:"column", gap:4 }}>
            {!bake && (
              <div style={{ display:"flex", gap:3 }}>
                {EXPORT_QUALITY_OPTIONS.map(o => (
                  <button key={o.id} onClick={() => setExportQuality(o.id)} title={o.tip}
                    style={{ ...btnSm(exportQuality === o.id, "#3ddc84"), flex:1, minWidth:0, padding:"3px 0", textAlign:"center" }}>{o.label}</button>
                ))}
                <select value={exportFormat} onChange={e=>setExportFormat(e.target.value)}
                  title={EXPORT_FORMAT_OPTIONS.map(o => `${o.label}: ${o.tip}`).join("\n")}
                  style={{ width:66, fontSize:10, padding:"2px 2px", background:"#0b1220", color:"#cde", border:"1px solid #24405e", borderRadius:4 }}>
                  {EXPORT_FORMAT_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              </div>
            )}
            {!bake && (
              <div style={{ display:"flex", gap:5, fontSize:10, color:"#8ea4b8", alignItems:"center" }}>
                <label title="Render deterministic subframes and average them, like a camera shutter">
                  <input type="checkbox" checked={!!motionBlur} onChange={e=>setMotionBlur(e.target.checked)} /> Motion blur
                </label>
                <select value={motionBlurSamples} disabled={!motionBlur} onChange={e=>setMotionBlurSamples(Number(e.target.value))}
                  title="Subframes per output frame" style={{ fontSize:10, background:"#0b1220", color:"#cde", border:"1px solid #24405e", borderRadius:3 }}>
                  <option value={4}>4 samples</option><option value={8}>8 samples</option><option value={16}>16 samples</option><option value={32}>32 samples</option>
                </select>
                <select value={shutterAngle} disabled={!motionBlur} onChange={e=>setShutterAngle(Number(e.target.value))}
                  title="Camera shutter angle" style={{ fontSize:10, background:"#0b1220", color:"#cde", border:"1px solid #24405e", borderRadius:3 }}>
                  <option value={90}>90°</option><option value={180}>180°</option><option value={270}>270°</option><option value={360}>360°</option>
                </select>
              </div>
            )}
            {!bake && (
              <div style={{ display:"flex", gap:3, fontSize:10, color:"#8ea4b8", alignItems:"center" }}>
                <span>from</span>
                <input type="number" min={0} step={0.5} value={bakeStart} onChange={e=>setBakeStart(e.target.value)}
                  title="Start time (s)" style={{ width:44, fontSize:10, background:"#0b1220", color:"#cde", border:"1px solid #24405e", borderRadius:3 }} />
                <span>len</span>
                <input type="number" min={0} step={1} value={bakeDuration} onChange={e=>setBakeDuration(e.target.value)}
                  title="Length in seconds (0 = to end of show)" style={{ width:44, fontSize:10, background:"#0b1220", color:"#cde", border:"1px solid #24405e", borderRadius:3 }} />
              </div>
            )}
            {!bake && (() => {
              const song = resolveExportSong({ source: sitePreview.active && sitePreview.plan ? "site-preview" : "timeline", site: sitePreview, programmerSong });
              const hint = !song ? "Attach a song (Show Programmer → Music) to put it in the video."
                : exportFormat === "png" ? `Write "${song.file.name || "the song"}" as a WAV next to the frames, cut to the same range.`
                  : `Put "${song.file.name || "the song"}" in the video as its sound track, cut to the same range and in sync with frame 1.`;
              return (
                <label title={hint} style={{ display:"flex", alignItems:"center", gap:4, fontSize:10, color: song ? "#8ea4b8" : "#4f6475", cursor: song ? "pointer" : "default" }}>
                  <input type="checkbox" checked={bakeAudio && !!song} disabled={!song} onChange={e=>setBakeAudio(e.target.checked)} />
                  <span>Include music</span>
                  <span style={{ overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", color:"#5f7f94" }}>{song ? `♪ ${song.file.name || "song"}` : "(no song attached)"}</span>
                </label>
              );
            })()}
            {bake ? (() => {
              const st = renderStats({ frame: bake.frame, frames: bake.frames, frameMs: bake.elapsedMs || 0 });
              const elapsed = formatClock((Date.now() - (bake.startedAt || Date.now())) / 1000);
              const label = { switch: `Loading ${tierLabel(bake.tier)}…`, restore: "Restoring preview…", recover: "Recovering GPU…", warmup: "Warming up water…",
                prepare: "Preparing…", finalize: "Writing file…" }[bake.phase];
              return (
              <>
                <div style={{ height:6, background:"#0b1220", borderRadius:3, overflow:"hidden" }}>
                  <div style={{ height:"100%", width:`${st.pct}%`, background:"#3ddc84" }} />
                </div>
                <div style={{ fontSize:10, color:"#bce2d9", fontFamily:"monospace" }}
                  title={`${tierLabel(bake.tier)}${bake.supersample > 1 ? ` · ${bake.supersample}× supersampled` : ""}${st.secPerFrame ? ` · ${st.secPerFrame.toFixed(2)} s/frame` : ""}\nElapsed ${elapsed}`}>
                  {label && bake.phase !== "render" ? `${label} ${elapsed}`
                    : `${bake.frame}/${bake.frames} · ${elapsed} · ~${formatClock(st.etaS)} left`}
                </div>
                {bake.notice && <div style={{ fontSize:9, color:"#e8c06a" }} title={bake.notice}>⚠ {bake.notice}</div>}
                <button onClick={cancelBake} style={{ ...btnSm(true,"#ff4444"), color:"#ff6666", textAlign:"center" }}>Cancel</button>
              </>
              );
            })() : (
              <button onClick={renderSmoothVideo} disabled={recording}
                title={`Renders every frame at exact show time${exportQuality !== "preview" ? " at final quality (the live view returns afterwards)" : ""}. Smooth at any resolution; slower than real time on slow GPUs.`}
                style={{ ...btnSm(false,"#3ddc84"), color:"#3ddc84", textAlign:"center" }}>
                {exportFormat === "png" ? "Render frames" : "Render video"}
              </button>
            )}
            {bakeMsg && <div title={bakeMsg.tip || ""} style={{ fontSize:9, color: bakeMsg.error ? "#ff8866" : "#8ea4b8", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{bakeMsg.text}{bakeMsg.music && <div style={{ color: bakeMsg.musicWarn ? "#e8c06a" : "#5f9f84", overflow:"hidden", textOverflow:"ellipsis" }}>{bakeMsg.music}</div>}{bakeMsg.file && <div style={{ color:"#5f7f94", overflow:"hidden", textOverflow:"ellipsis" }}>{String(bakeMsg.file).split(/[\\/]/).pop()}</div>}</div>}
          </div>
            </div>
          </details>
        </div>
      </div>}

    </div>
  );
}

/** Collapsible sidebar group — keeps the inspector short; detail is one click away. */
function Section({ title, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ borderBottom:"1px solid #0c1c26", marginBottom:6 }}>
      <button onClick={() => setOpen(v => !v)} aria-expanded={open} style={{
        display:"flex", width:"100%", alignItems:"center", justifyContent:"space-between", padding:"5px 0",
        background:"transparent", border:"none", cursor:"pointer", color: open ? "#9fb3c4" : "#5f7384",
        fontSize:10, fontWeight:600, letterSpacing:"0.04em",
      }}>
        <span>{title}</span><span style={{ fontSize:8 }}>{open ? "▾" : "▸"}</span>
      </button>
      {open && <div style={{ paddingBottom:6 }}>{children}</div>}
    </div>
  );
}
