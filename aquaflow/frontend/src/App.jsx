import { useState, useRef, useEffect, lazy, Suspense } from "react";
import { Component } from "react";
import { WebSocketProvider } from "./hooks/WebSocketContext";
import { useAutoSave } from "./hooks/useAutoSave";
import { useServerShowSync } from "./hooks/useServerShowSync";
import { useICANPreviewClock } from "./hooks/useICANPreviewClock";
import TopBar from "./components/TopBar";
import NodeEditor from "./components/nodes/NodeEditor";
import Timeline from "./components/timeline/Timeline";
import DevicePanel from "./components/panels/hardware/DevicePanel";
import InspectorPanel from "./components/panels/show/InspectorPanel";
// AQ-FIX-002 — panels are route-level code-split: each is a lazy() chunk fetched
// only when its panel is first opened, so heavy panels (preview/three.js,
// geometry designer, show programmer, fixture library) stay out of the initial
// bundle. The switch below is wrapped in a single <Suspense> boundary.
const PreviewPanel = lazy(() => import("./components/preview/PreviewPanel_v5"));
const EasyFountainPanel = lazy(() => import("./components/panels/designer/EasyFountainPanel"));
const AIPanel = lazy(() => import("./components/panels/ai/AIPanel"));
const DeviceDiscoveryPanel = lazy(() => import("./components/panels/hardware/DeviceDiscoveryPanel"));
const AudioPanel = lazy(() => import("./components/panels/show/AudioPanel"));
const PLCPanel = lazy(() => import("./components/panels/hardware/PLCPanel"));
const SchedulerPanel = lazy(() => import("./components/panels/operations/SchedulerPanel"));
const SafetyMonitorPanel = lazy(() => import("./components/panels/operations/SafetyMonitorPanel"));
const OperatorPanel = lazy(() => import("./components/panels/operations/OperatorPanel"));
const DiagnosticsPanel = lazy(() => import("./components/panels/operations/DiagnosticsPanel"));
const DependencyGraphPanel = lazy(() => import("./components/panels/engineering/DependencyGraphPanel"));
const RealtimeValidationPanel = lazy(() => import("./components/panels/engineering/RealtimeValidationPanel"));
const WindDriftPanel = lazy(() => import("./components/panels/engineering/WindDriftPanel"));
const EngineeringToolsPanel = lazy(() => import("./components/panels/engineering/EngineeringToolsPanel"));
const MobileMonitorPanel = lazy(() => import("./components/panels/operations/MobileMonitorPanel"));
const CollaborationPanel = lazy(() => import("./components/panels/product/CollaborationPanel"));
const EnvironmentMaterialPanel = lazy(() => import("./components/panels/designer/EnvironmentMaterialPanel"));
const TrainingAcademyPanel = lazy(() => import("./components/panels/product/TrainingAcademyPanel"));
const DocumentationPanel = lazy(() => import("./components/panels/product/DocumentationPanel"));
const DigitalTwinPanel = lazy(() => import("./components/panels/operations/DigitalTwinPanel"));
const OptimizationPanel = lazy(() => import("./components/panels/engineering/OptimizationPanel"));
const AdaptationPanel = lazy(() => import("./components/panels/show/AdaptationPanel"));
const FleetPanel = lazy(() => import("./components/panels/operations/FleetPanel"));
const CloudPanel = lazy(() => import("./components/panels/product/CloudPanel"));
const GenerativeDesignerPanel = lazy(() => import("./components/panels/engineering/GenerativeDesignerPanel"));
const CompilePanel = lazy(() => import("./components/panels/show/CompilePanel"));
const PresetBrowser = lazy(() => import("./components/panels/show/PresetBrowser"));
const CalibrationPanel = lazy(() => import("./components/panels/engineering/CalibrationPanel"));
const KeyframeEditor = lazy(() => import("./components/timeline/KeyframeEditor"));
const PoolGeometryDesigner = lazy(() => import("./components/panels/designer/PoolGeometryDesigner"));
const PatternDesignerPanel = lazy(() => import("./components/panels/show/PatternDesignerPanel"));
const Export3DPanel = lazy(() => import("./components/panels/show/Export3DPanel"));
const ShowProgrammerPanel = lazy(() => import("./components/programmer/studio/ShowStudio"));
const PreviewShowTimeline = lazy(() => import("./components/programmer/studio/PreviewShowTimeline"));
const FountainControlPanel = lazy(() => import("./components/panels/hardware/ican/FountainControlPanel"));
import ResizeHandle from "./components/layout/ResizeHandle";
import { useResizableLayout } from "./components/layout/useResizableLayout";
import StatusBar from "./components/StatusBar";
import ConnectionBanner from "./components/ConnectionBanner";
import CommissioningBanner from "./components/CommissioningBanner";
import LogPanel from "./components/LogPanel";
import ShowBrowser from "./components/ShowBrowser";
import ProjectRecoveryHost from "./components/ProjectRecoveryHost"; // AF-NEXT-006
import { useShowStore } from "./store/showStore";
import useProjectStore from "./store/projectStore";
import "./styles/globals.css";
import PanelErrorBoundary from "./components/PanelErrorBoundary";
// AF-NEXT-014 — guided Design / Program / Commission / Operate workspaces over the same panels.
import WorkspaceSwitcher from "./components/workspace/DesktopWorkspaces";
import GuidanceStrip from "./components/workspace/GuidanceStrip";
import StartCard from "./components/workspace/StartCard";
import useWorkspaceController from "./workspaces/useWorkspaceController";

// Panels that take the whole workspace (no device list, inspector or timeline beside them).
const FULL_WORKSPACE_PANELS = new Set(["geometry", "show_programmer", "easybuilder"]);

function StudioApp() {
  useICANPreviewClock();
  // Panel sizes are now draggable and persisted, rather than the frozen literal this
  // used to be. Defaults are unchanged (260 / 300 / 280), so a first run looks identical.
  const { layout, resize, beginDrag, endDrag, resetPanel } = useResizableLayout();
  // Measured at drag time so a panel can never be dragged wide enough to collapse the
  // centre workspace — the limit depends on the current window, not on a fixed constant.
  const workspaceRef = useRef(null);
  const centerRef = useRef(null);
  const workspacePx = () => workspaceRef.current?.clientWidth || 0;
  const centerHeightPx = () => centerRef.current?.clientHeight || 0;
  // Workspace navigation is part of the project document. Keeping it in a shared
  // store lets Save/Open restore the designer's working context and gives every
  // workspace one navigation authority instead of isolated component state.
  const activePanel = useProjectStore((state) => state.workspace.activePanel);
  const setActivePanel = useProjectStore((state) => state.setActivePanel);
  // Keep a panel mounted after its first visit. PLC verification/arming, selected
  // Siemens sites, show-programmer drafts, undo history and viewport context are
  // workspace state; changing tools must not silently destroy that state.
  const visitedPanelsRef = useRef(new Set([activePanel]));
  visitedPanelsRef.current.add(activePanel);
  const keepAlivePanel = (panel, content) => visitedPanelsRef.current.has(panel) ? (
    <div
      key={panel}
      className="workspace-panel-slot"
      hidden={activePanel !== panel}
      aria-hidden={activePanel !== panel}
    >
      {content}
    </div>
  ) : null;
  useEffect(() => {
    try { window.sessionStorage.setItem("aquaflow.activePanel", activePanel); }
    catch {}
  }, [activePanel]);
  // AF-DISC — Device Discovery can hand the operator to the PLC panel (with a
  // prefill) or to Fountain Control. Navigation only: nothing connects or arms.
  useEffect(() => {
    const onOpen = (e) => { if (e?.detail?.panel) setActivePanel(e.detail.panel); };
    window.addEventListener("aquaflow:open-panel", onOpen);
    return () => window.removeEventListener("aquaflow:open-panel", onOpen);
  }, []);
  const [showLogs, setShowLogs] = useState(false);
  const [showBrowser, setShowBrowser] = useState(null);
  const { isDirty } = useShowStore();
  const projectDirty = useProjectStore((state) => state.dirty);
  const { lastSaved } = useAutoSave();
  useServerShowSync();
  const guided = useWorkspaceController({ activePanel, setActivePanel });

  return (
    <div className="app-shell">
      {/* AF-HUB-000C — persistent "simulated output only" banner until hardware is commissioned. */}
      <CommissioningBanner />
      <ConnectionBanner />
      <TopBar
        activePanel={activePanel}
        setActivePanel={setActivePanel}
        onToggleLogs={() => setShowLogs((v) => !v)}
        onOpenBrowser={(mode) => setShowBrowser(mode)}
        isDirty={isDirty || projectDirty}
        lastSaved={lastSaved}
        workspaceSwitcher={<WorkspaceSwitcher workspace={guided.workspace} activePanel={activePanel} onSelect={guided.selectWorkspace} onOpen={guided.open} onStart={() => guided.setStartOpen(true)} />}
      />
      <GuidanceStrip
        workspace={guided.workspace}
        steps={guided.steps}
        diagnostics={guided.diagnostics}
        onGo={guided.goStep}
        onDiagnostic={guided.runDiagnostic}
        onRunPreflight={guided.runPreflightNow}
        preflightBusy={guided.preflightBusy}
        preflightError={guided.preflightError}
      />
      <div className="workspace-frame">
      <div className={`workspace${activePanel === "geometry" || activePanel === "easybuilder" ? " engineering-workspace" : ""}`} ref={workspaceRef}>
        {visitedPanelsRef.current.has("geometry") && (
          <div className="engineering-workspace-content" hidden={activePanel !== "geometry"} aria-hidden={activePanel !== "geometry"}>
            <Suspense fallback={<div style={{ padding: 24, color: "var(--text-muted)", fontSize: 12 }}>Loading…</div>}>
              <PoolGeometryDesigner />
            </Suspense>
          </div>
        )}
        {/* Easy Fountain Design: the 3D space, asset tray and properties need the whole workspace. */}
        {visitedPanelsRef.current.has("easybuilder") && (
          <div className="engineering-workspace-content" hidden={activePanel !== "easybuilder"} aria-hidden={activePanel !== "easybuilder"}>
            <PanelErrorBoundary name="Easy Fountain Design">
              <Suspense fallback={<div style={{ padding: 24 }}>Loading Easy Fountain Design…</div>}>
                <EasyFountainPanel />
              </Suspense>
            </PanelErrorBoundary>
          </div>
        )}
        {visitedPanelsRef.current.has("show_programmer") && (
          <div className="engineering-workspace-content" hidden={activePanel !== "show_programmer"} aria-hidden={activePanel !== "show_programmer"}>
            <PanelErrorBoundary name="Show Programming">
              <Suspense fallback={<div style={{ padding: 24 }}>Loading Show Programming…</div>}>
                <ShowProgrammerPanel />
              </Suspense>
            </PanelErrorBoundary>
          </div>
        )}
        <div className="standard-workspace-content" hidden={FULL_WORKSPACE_PANELS.has(activePanel)} aria-hidden={FULL_WORKSPACE_PANELS.has(activePanel)}>
        {/* The 3D preview carries its own inspector sidebar, so the device list and the
            general inspector are hidden there to give the viewport the room. */}
        {activePanel !== "preview" && <DevicePanel width={layout.leftWidth} />}
        {activePanel !== "preview" && <ResizeHandle
          axis="x"
          title="Drag to resize the device panel · double-click to reset"
          onStart={() => beginDrag("leftWidth")}
          onEnd={endDrag}
          onReset={() => resetPanel("leftWidth")}
          onResize={(d) => resize("leftWidth", d, {
            containerPx: workspacePx(), otherPanelsPx: layout.rightWidth,
          })}
        />}
        <div className="center-stack" ref={centerRef}>
          <div className="editor-area">
           <Suspense fallback={<div style={{ padding: 24, color: "var(--text-muted)", fontSize: 12 }}>Loading…</div>}>
            {keepAlivePanel("nodes", <NodeEditor />)}
            {keepAlivePanel("preview", <PreviewPanel />)}
            {keepAlivePanel("ai", <AIPanel />)}
            {keepAlivePanel("devices", <DeviceDiscoveryPanel />)}
            {keepAlivePanel("fountain", <FountainControlPanel />)}
            {keepAlivePanel("audio", <AudioPanel />)}
            {keepAlivePanel("plc", <PLCPanel />)}
            {keepAlivePanel("scheduler", <SchedulerPanel />)}
            {keepAlivePanel("safety", <SafetyMonitorPanel />)}
            {keepAlivePanel("operator", <OperatorPanel />)}
            {keepAlivePanel("diagnostics", <DiagnosticsPanel />)}
            {keepAlivePanel("dependencies", <DependencyGraphPanel />)}
            {keepAlivePanel("validation", <RealtimeValidationPanel />)}
            {keepAlivePanel("wind", <WindDriftPanel />)}
            {keepAlivePanel("engtools", <EngineeringToolsPanel />)}
            {keepAlivePanel("mobilemon", <MobileMonitorPanel />)}
            {keepAlivePanel("collab", <CollaborationPanel />)}
            {keepAlivePanel("envmaterial", <EnvironmentMaterialPanel />)}
            {keepAlivePanel("academy", <TrainingAcademyPanel />)}
            {keepAlivePanel("docs", <DocumentationPanel />)}
            {keepAlivePanel("twin", <DigitalTwinPanel />)}
            {keepAlivePanel("optimize", <OptimizationPanel />)}
            {keepAlivePanel("adaptation", <AdaptationPanel />)}
            {keepAlivePanel("fleet", <FleetPanel />)}
            {keepAlivePanel("cloud", <CloudPanel />)}
            {keepAlivePanel("generative", <GenerativeDesignerPanel />)}
            {keepAlivePanel("compile", <CompilePanel />)}
            {keepAlivePanel("presets", <PresetBrowser />)}
            {keepAlivePanel("calibration", <CalibrationPanel />)}
            {keepAlivePanel("keyframes", <KeyframeEditor durationMs={8000} />)}
            {keepAlivePanel("patterns", <PatternDesignerPanel />)}
            {keepAlivePanel("export3d", <Export3DPanel />)}
           </Suspense>
          </div>
          <div className="workspace-timeline-slot" hidden={activePanel === "show_programmer"} aria-hidden={activePanel === "show_programmer"}>
          <ResizeHandle
            axis="y"
            title="Drag to resize the timeline · double-click to reset"
            onStart={() => beginDrag("timelineHeight")}
            onEnd={endDrag}
            onReset={() => resetPanel("timelineHeight")}
            // Inverted: the handle sits on the timeline's TOP edge, so dragging down
            // must make it shorter, not taller.
            onResize={(d) => resize("timelineHeight", d, {
              invert: true, containerPx: centerHeightPx(), otherPanelsPx: 0,
            })}
          />
          {activePanel === "preview"
            ? <Suspense fallback={<div style={{ height: layout.timelineHeight, padding: 16 }}>Loading show timeline…</div>}><PreviewShowTimeline height={layout.timelineHeight} /></Suspense>
            : <Timeline height={layout.timelineHeight} />}
          </div>
        </div>
        {activePanel !== "preview" && <ResizeHandle
          axis="x"
          title="Drag to resize the inspector · double-click to reset"
          onStart={() => beginDrag("rightWidth")}
          onEnd={endDrag}
          onReset={() => resetPanel("rightWidth")}
          // Inverted: this handle is on the inspector's LEFT edge.
          onResize={(d) => resize("rightWidth", d, {
            invert: true, containerPx: workspacePx(), otherPanelsPx: layout.leftWidth,
          })}
        />}
        {activePanel !== "preview" && <InspectorPanel width={layout.rightWidth} />}
        </div>
      </div>
      </div>
      {showLogs && <LogPanel onClose={() => setShowLogs(false)} />}
      {showBrowser && <ShowBrowser mode={showBrowser} onClose={() => setShowBrowser(null)} />}
      <StatusBar onToggleLogs={() => setShowLogs((v) => !v)} lastSaved={lastSaved} />
      {guided.startOpen && (
        <StartCard
          onImportCad={() => { guided.setStartOpen(false); guided.selectWorkspace("design"); guided.open({ panel: "geometry", action: "cad-import" }); }}
          onOpenProject={() => { guided.setStartOpen(false); setShowBrowser("open"); }}
          onOpen3D={() => { guided.setStartOpen(false); guided.selectWorkspace("design"); window.dispatchEvent(new CustomEvent("aquaflow:open-panel", { detail: { panel: "preview" } })); }}
          onClose={() => guided.setStartOpen(false)}
        />
      )}
      <ProjectRecoveryHost onOpenDrawing={(file) => { guided.setStartOpen(false); guided.selectWorkspace("design"); guided.open({ panel: "geometry", action: "cad-import", detail: { file } }); }} />
    </div>
  );
}

export default function App() {
  return (
    <WebSocketProvider>
      <StudioApp />
    </WebSocketProvider>
  );
}
