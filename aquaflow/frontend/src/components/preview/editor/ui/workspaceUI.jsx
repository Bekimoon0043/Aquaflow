/**
 * workspaceUI.jsx — the panels that make the 3D view a workspace.
 *
 * Depence surrounds its Project View with a Library to drag fixtures from, a 3D-Hierarchy
 * showing the scene graph, a Transformation window for exact numbers, and a tool strip.
 * Those four are what let a designer BUILD rather than just look, so these are the four
 * built here.
 *
 * Presentational only. Every one of these takes the editor and renders from it — none
 * holds design state of its own, so the tree, the inspector and the viewport are always
 * showing the same graph rather than three drifting copies.
 */

import { useEffect, useState, useCallback, useRef } from "react";
import { NODE_TYPES } from "../sceneGraph";
import { FIXTURE_PALETTE, changeNozzleKind, paletteSpec } from "../fixtureBridge";
import { TOOLS, SHORTCUTS } from "../editorSnapping";
import JetAimSection from "../../../panels/designer/JetAimSection";
import { BUILTIN_MODELS, IMPORT_ACCEPT, filesFromDrop, importModelFiles, listImportedModels } from "../../modelLibrary";
import { importMessage as describeImport } from "../../../../project/modelImportText.js";
import { SHAPES, SHAPE_KINDS, countShapes, setShapeField, shapeOf, shapeSize, shapeSpec } from "../../shapes";
import { MAX_GLOW, MIN_OPACITY, SHAPE_MATERIAL, normalizeMaterial, setMaterialField } from "../../objectMaterial";
import { FINISHES, FINISH_IDS, MATERIAL_PRESETS, PRESET_BY_ID, PRESET_GROUPS, presetOf } from "../../materialLibrary";
import AnimationSection from "../../animation/AnimationSection";
import { SiteTools, LandscapeSection, WaterParkEngineering } from "./WaterParkEngineering";
import { landscapeOf } from "../../../../engineering/waterPark/terrain.js";
import { PLAY_ITEMS, PLAY_CATEGORIES, PLAY_ITEM_BY_ID, POWER_MIN, POWER_MAX, countPlayFeatures, paletteOf, playFeatureOf, playFeatureSpec, playFeatureSummary } from "../../../../engineering/waterPark/playFeature.js";

const MONO = "monospace";
const C = {
  line: "#0a2030",
  dim: "#334455",
  text: "#8ea4b8",
  bright: "#cfe0f0",
  accent: "#00aaff",
  panel: "#030812",
};

const label = {
  color: C.dim, fontSize: 9, letterSpacing: "0.06em",
  textTransform: "uppercase", marginBottom: 5, fontFamily: MONO,
};

function btn(active, color = C.accent) {
  return {
    padding: "3px 8px", fontSize: 10, cursor: "pointer", borderRadius: 3,
    background: active ? `${color}22` : "transparent",
    color: active ? color : C.text,
    border: `1px solid ${active ? color + "66" : C.line}`,
    fontFamily: MONO, flexShrink: 0,
  };
}

/** Re-render whenever the editor or its graph changes. */
function useEditorTick(editor) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!editor) return;
    const bump = () => setTick(t => t + 1);
    const offEditor = editor.subscribe(bump);
    const offGraph = editor.graph.subscribe(bump);
    return () => { offEditor(); offGraph(); };
  }, [editor]);
}

// ── Toolbar ─────────────────────────────────────────────────────────────────
export function EditorToolbar({ editor, onExitEditor, onSave, saveLabel = "Save", scene }) {
  useEditorTick(editor);
  const [quad, setQuad] = useState(false);
  if (!editor) return null;
  const sel = editor.graph.selected();
  const history = editor.history.state();
  const canUngroup = sel.some(id => editor.graph.get(id)?.type === NODE_TYPES.GROUP);

  const Tool = ({ id, glyph, title }) => (
    <button title={title} onClick={() => editor.setTool(id)} style={btn(editor.tool === id)}>{glyph}</button>
  );

  return (
    <div style={{
      position: "absolute", bottom: 12, left: "50%", transform: "translateX(-50%)", zIndex: 22,
      display: "flex", gap: 4, alignItems: "center", padding: "6px 8px", borderRadius: 6,
      background: "rgba(3,8,18,0.88)", border: `1px solid ${C.line}`, backdropFilter: "blur(6px)",
    }}>
      <Tool id={TOOLS.SELECT} glyph="⬚ Select" title="Select (Q)" />
      <Tool id={TOOLS.MOVE} glyph="✥ Move" title="Move (W)" />
      <Tool id={TOOLS.ROTATE} glyph="⟳ Turn" title="Rotate (E)" />
      <Tool id={TOOLS.SCALE} glyph="⤢ Size" title="Resize a model or shape: drag a coloured cube for one side, the white cube for all sides (R)" />
      <span style={{ width: 1, height: 16, background: C.line, margin: "0 3px" }} />
      <button title="Show the selection, or the whole design when nothing is selected (F)" onClick={() => editor.focusSelection()} style={btn(false)}>◎</button>
      <button title="Show or hide the floor grid (G)" aria-pressed={editor.gridVisible !== false}
        onClick={() => editor.setGridVisible(editor.gridVisible === false)} style={btn(editor.gridVisible !== false)}>▦</button>
      <button title={history.undoLabel ? `Undo ${history.undoLabel} (Ctrl+Z)` : "Nothing to undo"}
        disabled={!history.canUndo} onClick={() => editor.undo()} style={btn(false)}>↶</button>
      <button title={history.redoLabel ? `Redo ${history.redoLabel} (Ctrl+Y)` : "Nothing to redo"}
        disabled={!history.canRedo} onClick={() => editor.redo()} style={btn(false)}>↷</button>
      <button title="Duplicate (Ctrl+D)" disabled={!sel.length}
        onClick={() => editor.duplicateSelection()} style={btn(false)}>⧉</button>
      <button title="Group selection (Ctrl+G)" disabled={sel.length < 2}
        onClick={() => editor.groupSelection()} style={btn(false)}>⊞</button>
      <button title="Ungroup selection (Ctrl+Shift+G)" disabled={!canUngroup}
        onClick={() => editor.ungroupSelection()} style={btn(false)}>⊟</button>
      <button title="Delete (Del)" disabled={!sel.length}
        onClick={() => editor.deleteSelection()} style={btn(false, "#ff5c6c")}>🗑</button>
      <span style={{ width: 1, height: 16, background: C.line, margin: "0 3px" }} />
      <button title="Quad view — perspective + top / front / side"
        onClick={() => { const on = !quad; setQuad(on); scene?.setQuadView?.(on); }}
        style={btn(quad)}>⊞⊞</button>
      {onSave && <button title="Commit viewport layout to Engineering Design"
        onClick={onSave} style={btn(false, "#3ddc84")}>✓ {saveLabel}</button>}
      <span style={{ width: 1, height: 16, background: C.line, margin: "0 3px" }} />
      <span style={{ color: C.dim, fontSize: 9, fontFamily: MONO }}>
        {sel.length ? `${sel.length} selected` : "nothing selected"}
      </span>
      {onExitEditor && (
        <>
          <span style={{ width: 1, height: 16, background: C.line, margin: "0 3px" }} />
          <button title="Leave edit mode" onClick={onExitEditor} style={btn(false)}>✕</button>
        </>
      )}
    </div>
  );
}

// ── Library ─────────────────────────────────────────────────────────────────
export function LibraryPalette({ editor, compact = false }) {
  const [dragKey, setDragKey] = useState(null);
  const [imported, setImported] = useState([]);
  const [importMessage, setImportMessage] = useState("");
  const [category, setCategory] = useState("Nozzles");
  const fileRef = useRef(null);
  const folderRef = useRef(null);
  const [dropping, setDropping] = useState(false);

  useEffect(() => { listImportedModels().then(setImported).catch(error => setImportMessage(error.message)); }, []);

  // Drag from the palette, drop into the 3D view — the way fixtures get into a scene
  // in Depence. The drop lands where the pointer meets the ground plane.
  const onDragStart = (key) => (e) => {
    setDragKey(key);
    e.dataTransfer.setData("text/aquaflow-fixture", key);
    e.dataTransfer.effectAllowed = "copy";
  };

  const grouped = FIXTURE_PALETTE.reduce((acc, f) => {
    const g = f.type === NODE_TYPES.NOZZLE ? "Nozzles"
      : f.type === NODE_TYPES.LIGHT ? "Lighting" : "Hydraulics";
    (acc[g] = acc[g] || []).push(f);
    return acc;
  }, {});
  const models = [...BUILTIN_MODELS, ...imported];
  const categories = ["Nozzles", "Lighting", "Hydraulics", "Shapes", "Water park", "People", "Landscaping", "Buildings", "Imported"];
  const modelCategory = !["Nozzles", "Lighting", "Hydraulics", "Shapes", "Water park"].includes(category);
  // Water play equipment (engineering/waterPark): dragged onto the ground, or double-clicked to stand where the view looks.
  const addPlay = (id) => {
    if (!editor?.enabled) return;
    editor.addAtFocus(playFeatureSpec(id, countPlayFeatures(editor.graph, id) + 1));
  };
  // A shape: dragged onto the ground, or double-clicked to stand where the view is looking.
  const addShape = (kind) => {
    if (!editor?.enabled) return;
    editor.addAtFocus(shapeSpec(kind, countShapes(editor.graph, kind) + 1));
  };
  // One model with its pictures: picked files, a whole export folder, a .zip, or a drop of any of these.
  const importFiles = async (files) => {
    if (!files.length) return;
    setImportMessage("Reading the model…");
    try {
      const asset = await importModelFiles(files);
      setImported(list => [...list, asset]);
      setCategory("Imported");
      setImportMessage(describeImport(asset));
    } catch (error) { setImportMessage(error?.message || "Could not import model."); }
  };
  const addFile = (event) => {
    const files = [...(event.target.files || [])];
    event.target.value = "";
    return importFiles(files);
  };
  const hasFiles = (event) => [...(event.dataTransfer?.types || [])].includes("Files");
  const onDropFiles = async (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setDropping(false);
    try { await importFiles(await filesFromDrop(event.dataTransfer)); }
    catch (error) { setImportMessage(error?.message || "Could not read the dropped files."); }
  };

  return (
    <div>
      <div style={label}>Library</div>
      <div style={{ color: C.dim, fontSize: 9, fontFamily: MONO, marginBottom: 6 }}>
        Drag into the 3D view
      </div>
      <div style={{ display:"flex", gap:3, flexWrap:"wrap", paddingBottom:5, marginBottom:5 }}>
        {categories.map(name => <button key={name} onClick={() => setCategory(name)}
          style={{ ...btn(category === name), padding:"3px 6px", whiteSpace:"nowrap" }}>{name}</button>)}
      </div>
      {Object.entries(grouped).filter(([group]) => group === category).map(([group, items]) => (
        <div key={group} style={{ marginBottom: 8 }}>
          <div style={{ color: C.text, fontSize: 9, fontFamily: MONO, marginBottom: 3 }}>{group}</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 3 }}>
            {items.map(f => (
              <div key={f.key}
                draggable
                onDragStart={onDragStart(f.key)}
                onDragEnd={() => setDragKey(null)}
                title={`Drag ${f.label} into the scene`}
                style={{
                  ...btn(dragKey === f.key), cursor: "grab", textAlign: "center",
                  padding: "4px 2px", userSelect: "none",
                }}>
                {f.label}
              </div>
            ))}
          </div>
        </div>
      ))}
      {category === "Shapes" && <div style={{ marginBottom: 8 }}>
        <div style={{ color: C.text, fontSize: 9, fontFamily: MONO, marginBottom: 3 }}>Shapes</div>
        <div style={{ color: C.dim, fontSize: 9, fontFamily: MONO, marginBottom: 5 }}>
          Build from nothing. Drag a shape onto the ground, or double-click it. Then type its size in metres and pick its colour.
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 3 }}>
          {SHAPE_KINDS.map(kind => (
            <div key={kind} draggable data-testid={`shape-${kind}`}
              onDragStart={event => {
                setDragKey(`shape:${kind}`);
                event.dataTransfer.setData("text/aquaflow-shape", kind);
                event.dataTransfer.effectAllowed = "copy";
              }}
              onDragEnd={() => setDragKey(null)}
              onDoubleClick={() => addShape(kind)}
              title={`${SHAPES[kind].hint}. Drag it into the 3D view, or double-click.`}
              style={{ ...btn(dragKey === `shape:${kind}`), cursor: "grab", textAlign: "center", padding: "4px 2px", userSelect: "none" }}>
              {SHAPES[kind].label}
            </div>
          ))}
        </div>
      </div>}
      {category === "Water park" && <div style={{ marginBottom: 8 }} data-testid="play-library">
        <div style={{ color: C.dim, fontSize: 9, fontFamily: MONO, marginBottom: 5 }}>
          Splash pad and water park equipment with its own nozzles. Drag onto the ground or double-click. Its water plays in the show like any nozzle.
        </div>
        {PLAY_CATEGORIES.map(cat => {
          const items = PLAY_ITEMS.filter(item => item.cat === cat.id);
          if (!items.length) return null;
          return <div key={cat.id} style={{ marginBottom: 6 }}>
            <div style={{ color: C.text, fontSize: 9, fontFamily: MONO, marginBottom: 3 }}>{cat.label}</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 3 }}>
              {items.map(item => (
                <div key={item.id} draggable data-testid={`play-${item.id}`}
                  onDragStart={event => {
                    setDragKey(`play:${item.id}`);
                    event.dataTransfer.setData("text/aquaflow-play", item.id);
                    event.dataTransfer.effectAllowed = "copy";
                  }}
                  onDragEnd={() => setDragKey(null)}
                  onDoubleClick={() => addPlay(item.id)}
                  title={`${item.name} (${item.zh}). ${item.size}. ${item.material}. Drag it into the 3D view, or double-click.`}
                  style={{ ...btn(dragKey === `play:${item.id}`), cursor: "grab", textAlign: "center", padding: "4px 2px", userSelect: "none" }}>
                  {item.name}
                </div>
              ))}
            </div>
          </div>;
        })}
        <SiteTools editor={editor} />
        <WaterParkEngineering />
      </div>}
      <div style={{ marginTop: compact ? 2 : 10, borderTop: `1px solid ${C.line}`, paddingTop: 8 }}>
        {modelCategory && <>
        <div style={label}>3D Models · {category}</div>
        <div style={{ color: C.dim, fontSize: 9, fontFamily: MONO, marginBottom: 5 }}>
          Drag a person, tree or building into the view. Select it to move, rotate or resize.
        </div>
        </>}
        {!modelCategory && <div style={label}>Your own 3D model</div>}
        {modelCategory && [category].map(group => {
          const items = models.filter(asset => asset.category === group);
          if (!items.length) return null;
          return <div key={group} style={{ marginBottom: 7 }}>
            <div style={{ color: C.text, fontSize: 9, fontFamily: MONO, marginBottom: 3 }}>{group}</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 3 }}>
              {items.map(asset => <div key={asset.id} draggable
                onDragStart={event => {
                  setDragKey(asset.id);
                  event.dataTransfer.setData("text/aquaflow-model", asset.id);
                  event.dataTransfer.effectAllowed = "copy";
                }}
                onDragEnd={() => setDragKey(null)}
                title={`Drag ${asset.name} into the 3D view`}
                style={{ ...btn(dragKey === asset.id), cursor: "grab", textAlign: "center", padding: "4px 2px" }}>
                {asset.name}
              </div>)}
            </div>
          </div>;
        })}
        <div data-testid="import-drop"
          onDragOver={event => { if (hasFiles(event)) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; setDropping(true); } }}
          onDragLeave={() => setDropping(false)} onDrop={onDropFiles}
          style={{ border: `1px dashed ${dropping ? C.text : C.line}`, borderRadius: 3, padding: 5 }}>
          <input ref={fileRef} data-testid="import-files-input" type="file" multiple accept={IMPORT_ACCEPT} onChange={addFile} style={{ display: "none" }} />
          <input ref={folderRef} data-testid="import-folder-input" type="file" multiple webkitdirectory="" directory="" onChange={addFile} style={{ display: "none" }} />
          <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
            <button data-testid="import-files" onClick={() => fileRef.current?.click()} style={btn(false)} title="FBX, OBJ + MTL, DAE, KMZ, 3DS, Rhino 3DM, STL, PLY, 3MF, USDZ, glTF or GLB. Select the model together with its texture pictures, or one .zip.">
              Import 3D model…
            </button>
            <button data-testid="import-folder" onClick={() => folderRef.current?.click()} style={btn(false)} title="Pick the folder that holds the model and its pictures. Pictures in sub-folders such as textures or maps are found too.">
              Import a folder…
            </button>
          </div>
          <div style={{ color: C.dim, fontSize: 9, fontFamily: MONO, marginTop: 4 }}>
            Or drop a model, its folder or a .zip here.
          </div>
        </div>
        {importMessage && <div role="status" data-testid="import-message" style={{ color: C.text, fontSize: 9, marginTop: 5 }}>{importMessage}</div>}
      </div>
    </div>
  );
}

// ── Scene tree ──────────────────────────────────────────────────────────────
export function SceneTree({ editor }) {
  useEditorTick(editor);
  const [filter, setFilter] = useState("");
  if (!editor) return null;
  const graph = editor.graph;
  const rows = graph.flatten(filter ? { text: filter } : null);

  const glyph = (type) => ({
    [NODE_TYPES.GROUP]: "▣",
    [NODE_TYPES.NOZZLE]: "▲",
    [NODE_TYPES.LIGHT]: "◉",
    [NODE_TYPES.PUMP]: "⬢",
    [NODE_TYPES.VALVE]: "⬡",
    [NODE_TYPES.DISTRIBUTOR]: "⊟",
  }[type] || "◇");

  return (
    <div>
      <div style={label}>3D Hierarchy</div>
      <input
        value={filter}
        onChange={e => setFilter(e.target.value)}
        placeholder="filter…"
        style={{
          width: "100%", boxSizing: "border-box", marginBottom: 5, padding: "3px 6px",
          background: "#010409", border: `1px solid ${C.line}`, borderRadius: 3,
          color: C.bright, fontSize: 10, fontFamily: MONO, outline: "none",
        }} />
      <div style={{ maxHeight: 190, overflowY: "auto", border: `1px solid ${C.line}`, borderRadius: 3 }}>
        {rows.length === 0 && (
          <div style={{ padding: "8px 6px", color: C.dim, fontSize: 10, fontFamily: MONO }}>
            {filter ? "no match" : "scene is empty — drag a fixture in"}
          </div>
        )}
        {rows.map(({ node, depth }) => {
          const selected = graph.selection.has(node.id);
          const visible = node.visible;
          return (
            <div key={node.id}
              onClick={(e) => {
                graph.select([node.id], { additive: e.ctrlKey || e.metaKey || e.shiftKey });
                editor._repaintAll(); editor._updateGizmo(); editor._emit("selection");
              }}
              style={{
                display: "flex", alignItems: "center", gap: 4, cursor: "pointer",
                padding: "2px 5px", paddingLeft: 5 + depth * 12,
                background: selected ? "#00aaff22" : "transparent",
                color: selected ? C.accent : (visible ? C.text : C.dim),
                fontSize: 10, fontFamily: MONO,
                borderBottom: `1px solid #06121c`,
              }}>
              <span style={{ opacity: 0.8 }}>{glyph(node.type)}</span>
              <span style={{
                flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                textDecoration: visible ? "none" : "line-through",
              }}>{node.name}</span>
              <span title={visible ? "Hide" : "Show"}
                onClick={(e) => {
                  e.stopPropagation();
                  editor.setNodeVisible(node.id, !node.visible);
                }}
                style={{ opacity: visible ? 0.85 : 0.35, padding: "0 2px" }}>👁</span>
            </div>
          );
        })}
      </div>
      <div style={{ color: C.dim, fontSize: 9, fontFamily: MONO, marginTop: 4 }}>
        {graph.count()} objects
      </div>
    </div>
  );
}

// ── Inspector / Transformation ──────────────────────────────────────────────
export function Inspector({ editor }) {
  useEditorTick(editor);
  const [draft, setDraft] = useState(null);
  const [keepChoice, setKeepChoice] = useState(null);   // null: the default for the kind of object

  const graph = editor?.graph;
  const ids = graph?.selected() || [];
  const single = ids.length === 1 ? graph.get(ids[0]) : null;

  // Reset the draft whenever the selection changes, so the fields show the new object
  // rather than half-typed values from the previous one.
  useEffect(() => { setDraft(null); setKeepChoice(null); }, [ids.join(",")]);

  const commit = useCallback((patch) => {
    if (!single) return;
    editor.setNodeTransform(single.id, patch);
  }, [single, graph, editor]);

  if (!editor) return null;
  const aim = <JetAimSection fixtures={editor.aimJets()} pools={editor.aimPools()} onChange={(change, text) => editor.changeJets(change, text)} />;
  if (ids.length === 0) {
    return (
      <div>
        <div style={label}>Transformation</div>
        <div style={{ color: C.dim, fontSize: 10, fontFamily: MONO }}>
          Select an object in the viewport or the hierarchy.
        </div>
      </div>
    );
  }
  if (!single) {
    return (
      <div>
        <div style={label}>Transformation</div>
        <div style={{ color: C.text, fontSize: 10, fontFamily: MONO }}>
          {ids.length} objects selected. The gizmo moves them together; select one to type
          exact values.
        </div>
        {aim}
      </div>
    );
  }

  const t = single.transform;
  const world = graph.worldPosition(single.id);

  // Scale: one number per side. A model file keeps its proportions unless told otherwise; a shape
  // already has its sizes in metres, so its scale is free per side (a ball into an egg).
  const isShape = single.type === NODE_TYPES.MODEL && !!shapeOf(single.props);
  const canResize = editor.canResize ? editor.canResize(single.id) : true;
  const keepShape = keepChoice ?? !isShape;
  const scaleVec = typeof t.scale === "object" && t.scale
    ? { x: t.scale.x ?? 1, y: t.scale.y ?? 1, z: t.scale.z ?? 1 }
    : { x: t.scale ?? 1, y: t.scale ?? 1, z: t.scale ?? 1 };
  const commitScale = (axis, v) => {
    if (!(v > 0)) return;                                        // a size of nothing would hide the object
    const next = { ...scaleVec };
    if (keepShape) { const k = v / (scaleVec[axis] || 1); for (const a of ["x", "y", "z"]) next[a] = scaleVec[a] * k; }
    else next[axis] = v;
    commit({ scale: next.x === next.y && next.y === next.z ? next.x : next });
  };

  // Plain functions, not components: a component made anew on every render would lose the text being typed.
  const numBox = (group, axis, value, onCommit = null) => {
    const key = `${group}.${axis}`;
    const shown = draft && draft.key === key ? draft.value : (Math.round(value * 1000) / 1000);
    return (
      <input key={axis} aria-label={`${group} ${axis}`}
        value={shown}
        onChange={e => setDraft({ key, value: e.target.value })}
        onBlur={() => {
          if (draft && draft.key === key) {
            const v = parseFloat(draft.value);
            // An unparseable entry reverts rather than writing NaN into the scene.
            if (Number.isFinite(v)) { if (onCommit) onCommit(axis, v); else commit({ [group]: { [axis]: v } }); }
            setDraft(null);
          }
        }}
        onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setDraft(null); }}
        style={{
          width: "100%", boxSizing: "border-box", padding: "2px 4px",
          background: "#010409", border: `1px solid ${C.line}`, borderRadius: 3,
          color: C.bright, fontSize: 10, fontFamily: MONO, outline: "none",
        }} />
    );
  };

  const row = (title, group, vec, unit) => (
    <div style={{ marginBottom: 6 }}>
      <div style={{ color: C.text, fontSize: 9, fontFamily: MONO, marginBottom: 2 }}>
        {title} <span style={{ color: C.dim }}>{unit}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 3 }}>
        {["x", "y", "z"].map(a => numBox(group, a, vec[a] || 0))}
      </div>
    </div>
  );

  return (
    <div>
      <div style={label}>Transformation</div>
      <input
        value={single.name}
        onChange={e => editor.setNodeName(single.id, e.target.value)}
        style={{
          width: "100%", boxSizing: "border-box", marginBottom: 6, padding: "3px 6px",
          background: "#010409", border: `1px solid ${C.line}`, borderRadius: 3,
          color: C.accent, fontSize: 11, fontFamily: MONO, outline: "none",
        }} />

      {aim}
      {row("Position", "position", t.position, "m")}
      {row("Rotation", "rotation", t.rotation, "deg")}

      {canResize && <div style={{ marginBottom: 6 }} data-testid="scale-row">
        <div style={{ display: "flex", alignItems: "center", gap: 6, color: C.text, fontSize: 9, fontFamily: MONO, marginBottom: 2 }}
          title={isShape ? "Stretches the shape on top of its sizes in metres: across (X), up (Y), front to back (Z). 1 = as sized." : "Across (X), up (Y), front to back (Z). 1 = the size the model was made, 2 = twice as large."}>
          <span>Scale <span style={{ color: C.dim }}>×</span></span>
          <label style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 3, color: C.dim, cursor: "pointer" }}
            title="On: typing one side changes all three by the same amount. Off: each side on its own.">
            <input type="checkbox" aria-label="Keep proportions" checked={keepShape} onChange={e => setKeepChoice(e.target.checked)} style={{ margin: 0 }} />
            keep proportions
          </label>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 3 }}>
          {["x", "y", "z"].map(a => numBox("scale", a, scaleVec[a], commitScale))}
        </div>
      </div>}

      {single.parentId && (
        <div style={{ color: C.dim, fontSize: 9, fontFamily: MONO, marginBottom: 6 }}>
          World: {world.x.toFixed(2)}, {world.y.toFixed(2)}, {world.z.toFixed(2)} m
          <br />(local values shown above are relative to the parent)
        </div>
      )}

      <div style={{ display: "flex", gap: 4, marginBottom: 8 }}>
        <button onClick={() => editor.setNodeVisible(single.id, !single.visible)}
          style={{ ...btn(false), flex: 1 }}>{single.visible ? "Hide" : "Show"}</button>
        <button onClick={() => editor.setNodeLocked(single.id, !single.locked)}
          style={{ ...btn(single.locked, "#ffaa33"), flex: 1 }}>{single.locked ? "Locked" : "Lock"}</button>
      </div>

      <AnimationSection editor={editor} node={single} />

      <FixtureProps editor={editor} node={single} />
    </div>
  );
}

const fieldBox = {
  width: "100%", boxSizing: "border-box", padding: "2px 4px",
  background: "#010409", border: `1px solid ${C.line}`, borderRadius: 3,
  color: C.bright, fontSize: 10, fontFamily: MONO, outline: "none",
};

/** A number the designer types: kept as text while typing, written on Enter or when the field is left. */
function NumField({ name, value, onCommit, title }) {
  const [text, setText] = useState(null);
  return (
    <input aria-label={name} title={title}
      value={text ?? Math.round(value * 1000) / 1000}
      onChange={e => setText(e.target.value)}
      onBlur={() => {
        if (text !== null) {
          const v = parseFloat(text);
          // An unparseable entry reverts rather than writing NaN into the scene.
          if (Number.isFinite(v)) onCommit(v);
          setText(null);
        }
      }}
      onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setText(null); }}
      style={fieldBox} />
  );
}

/** The sizes of a shape, in metres (shapes.js). */
function ShapeSection({ editor, node, shape }) {
  const def = SHAPES[shape.kind], size = shapeSize(shape);
  const set = (key, v) => editor.setNodeProps(node.id, { primitive: setShapeField(shape, key, v) }, `primitive:${key}`);
  return (
    <div style={{ marginBottom: 8 }} data-testid="shape-section">
      <div style={label}>{def.label} · size</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px 6px" }}>
        {def.fields.map(field => (
          <label key={field.key} title={field.hint || `${field.label} in metres`} style={{ color: C.text, fontSize: 9, fontFamily: MONO }}>
            {field.label} <span style={{ color: C.dim }}>{field.unit}</span>
            <NumField name={`${def.label} ${field.label}`} value={shape[field.key]} onCommit={v => set(field.key, v)} />
          </label>
        ))}
      </div>
      <div style={{ color: C.dim, fontSize: 9, fontFamily: MONO, marginTop: 4 }}>
        {size.x.toFixed(2)} × {size.z.toFixed(2)} m on the ground, {size.y.toFixed(2)} m high. The Size tool (R) changes these numbers.
      </div>
    </div>
  );
}

/** The look of one placed object: a shape's whole material, or changes on top of a model's own (objectMaterial.js). */
function MaterialSection({ editor, node, shape }) {
  const stored = normalizeMaterial(node.props.material);
  const shown = shape ? { ...SHAPE_MATERIAL, ...(stored || {}) } : (stored || {});
  const set = (key, value) => editor.setNodeProps(node.id, { material: setMaterialField(node.props.material, key, value, { shape }) || undefined }, "material");
  // Picking a glow colour while the glow is off switches it on, so the pick shows.
  const setGlowColour = (value) => {
    let next = setMaterialField(node.props.material, "glow", value, { shape });
    if (!(shown.glowStrength > 0)) next = setMaterialField(next, "glowStrength", 1, { shape });
    editor.setNodeProps(node.id, { material: next || undefined }, "material");
  };
  const slider = (key, title, hint, { min = 0, max = 1, step = 0.05, idle, asMade = "as made" }) => {
    const has = shown[key] !== undefined;
    return (
      <label title={hint} style={{ display: "grid", gridTemplateColumns: "62px 1fr 44px", gap: 5, alignItems: "center", color: C.text, fontSize: 9, fontFamily: MONO, marginBottom: 3 }}>
        <span>{title}</span>
        <input type="range" aria-label={title} min={min} max={max} step={step} value={has ? shown[key] : idle}
          onChange={e => set(key, parseFloat(e.target.value))} style={{ width: "100%", opacity: has ? 1 : 0.55 }} />
        <span style={{ color: has ? C.bright : C.dim, textAlign: "right" }}>{has ? Number(shown[key]).toFixed(2) : asMade}</span>
      </label>
    );
  };
  const swatch = { width: 32, height: 20, padding: 0, background: "none", border: `1px solid ${C.line}`, borderRadius: 3, cursor: "pointer" };
  return (
    <div style={{ marginBottom: 8 }} data-testid="material-section">
      <div style={label}>Material</div>
      {!shape && <div style={{ color: C.dim, fontSize: 9, fontFamily: MONO, marginBottom: 5 }}>
        Changes every surface of this one model. Other copies keep their look.
      </div>}
      <label title="A ready-made material: water, concrete, fiberglass, metal, fabric, plastic, stone or timber, with its grain"
        style={{ display: "grid", gridTemplateColumns: "62px 1fr", gap: 5, alignItems: "center", color: C.text, fontSize: 9, fontFamily: MONO, marginBottom: 4 }}>
        <span>Preset</span>
        <select data-testid="material-preset" aria-label="Material preset" value={presetOf(stored)?.id || ""}
          onChange={e => { const p = PRESET_BY_ID.get(e.target.value); if (p) editor.setNodeProps(node.id, { material: normalizeMaterial(p.material) }, "material-preset"); }}
          style={{ background: C.panel, color: C.text, border: `1px solid ${C.line}`, fontSize: 9, fontFamily: MONO }}>
          <option value="">{stored?.finish ? "(own)" : "Choose…"}</option>
          {PRESET_GROUPS.map(g => <optgroup key={g} label={g}>{MATERIAL_PRESETS.filter(p => p.group === g).map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</optgroup>)}
        </select>
      </label>
      <label title="The grain of the surface, drawn in every view and in AquaFlow Render"
        style={{ display: "grid", gridTemplateColumns: "62px 1fr", gap: 5, alignItems: "center", color: C.text, fontSize: 9, fontFamily: MONO, marginBottom: 4 }}>
        <span>Finish</span>
        <select data-testid="material-finish" aria-label="Finish" value={shown.finish || "none"} onChange={e => set("finish", e.target.value)}
          style={{ background: C.panel, color: C.text, border: `1px solid ${C.line}`, fontSize: 9, fontFamily: MONO }}>
          {FINISH_IDS.map(k => <option key={k} value={k}>{FINISHES[k].label}</option>)}
        </select>
      </label>
      {shown.finish && shown.finish !== "none" && slider("scale", "Grain (m)", "How many metres one picture of the grain covers: smaller = finer", { min: 0.05, max: 5, step: 0.05, idle: FINISHES[shown.finish].scale, asMade: `${FINISHES[shown.finish].scale}` })}
      <label title={shape ? "Colour of the shape" : "Tints the whole model. White leaves its own colours as they are."}
        style={{ display: "grid", gridTemplateColumns: "62px 1fr", gap: 5, alignItems: "center", color: C.text, fontSize: 9, fontFamily: MONO, marginBottom: 4 }}>
        <span>Colour</span>
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <input type="color" aria-label="Colour" value={shown.color || "#ffffff"} onChange={e => set("color", e.target.value)} style={swatch} />
          <span style={{ color: shown.color ? C.bright : C.dim }}>{shown.color || "as made"}</span>
        </span>
      </label>
      {slider("roughness", "Roughness", "0 = polished and mirror-like, 1 = matt like raw concrete", { idle: 0.8 })}
      {slider("metalness", "Metal", "0 = stone, paint or plastic, 1 = bare metal", { idle: 0 })}
      <label title="The surface gives off light of its own, like a lit sign or an LED strip"
        style={{ display: "grid", gridTemplateColumns: "62px 32px 1fr 44px", gap: 5, alignItems: "center", color: C.text, fontSize: 9, fontFamily: MONO, marginBottom: 3 }}>
        <span>Glow</span>
        <input type="color" aria-label="Glow colour" value={shown.glow || "#ffffff"} onChange={e => setGlowColour(e.target.value)} style={swatch} />
        <input type="range" aria-label="Glow strength" min="0" max={Math.min(MAX_GLOW, 5)} step="0.05" value={Math.min(5, shown.glowStrength || 0)}
          onChange={e => set("glowStrength", parseFloat(e.target.value))} style={{ width: "100%" }} />
        <span style={{ color: shown.glowStrength > 0 ? C.bright : C.dim, textAlign: "right" }}>{shown.glowStrength > 0 ? Number(shown.glowStrength).toFixed(2) : "off"}</span>
      </label>
      {slider("opacity", "Opacity", "1 = solid. Lower lets you see through it, like glass", { min: MIN_OPACITY, idle: 1, asMade: "as made" })}
      <button data-testid="material-reset" disabled={!stored}
        onClick={() => editor.setNodeProps(node.id, { material: undefined }, "material-reset")}
        title={shape ? "Back to the plain grey the shape started with" : "Back to the model's own materials"}
        style={{ ...btn(false), width: "100%", marginTop: 3, opacity: stored ? 1 : 0.5 }}>
        Reset look
      </button>
    </div>
  );
}

/** A piece of water play equipment: what it is, its water, its colours (engineering/waterPark). */
function PlaySection({ editor, node, play }) {
  const item = PLAY_ITEM_BY_ID.get(play.item), sum = playFeatureSummary(play), colors = paletteOf(play);
  const set = (patch, key) => editor.setNodeProps(node.id, { playFeature: { ...play, ...patch } }, `playFeature:${key}`);
  const line = (k, v) => <div style={{ display: "flex", gap: 6, fontSize: 9, fontFamily: MONO }}><span style={{ color: C.dim, minWidth: 64 }}>{k}</span><span style={{ color: C.text }}>{v}</span></div>;
  return (
    <div style={{ marginBottom: 8 }} data-testid="play-section">
      <div style={label}>Water play</div>
      <div style={{ color: C.bright, fontSize: 10, fontFamily: MONO, marginBottom: 3 }}>{item.name} <span style={{ color: C.dim }}>{item.zh}</span></div>
      {line("Size", item.size)}
      {line("Material", item.material)}
      {line("Water", `${sum.valves} valve${sum.valves > 1 ? "s" : ""} · ${sum.outlets} outlets · ${Math.round(sum.flowLpm)} L/min`)}
      {sum.buckets > 0 && line("Buckets", `${sum.buckets} tipping (program their dumps in the show)`)}
      {sum.spinners > 0 && line("Turning", `${sum.spinners} spinning head${sum.spinners > 1 ? "s" : ""}`)}
      <div style={{ color: C.text, fontSize: 9, fontFamily: MONO, margin: "6px 0 2px" }} title="How hard the water is thrown. 1 = as designed.">Water strength ×</div>
      <input type="range" aria-label="Water strength" min={POWER_MIN} max={POWER_MAX} step={0.05} value={play.power || 1}
        onChange={e => set({ power: Number(e.target.value) }, "power")} style={{ width: "100%" }} />
      <div style={{ color: C.text, fontSize: 9, fontFamily: MONO, margin: "6px 0 2px" }}>Colours</div>
      <div style={{ display: "flex", gap: 4 }}>
        {colors.map((c, i) => <input key={i} type="color" aria-label={`Colour ${i + 1}`} value={c}
          onChange={e => { const next = [...(play.colors || [null, null, null, null])]; while (next.length < 4) next.push(null); next[i] = e.target.value; set({ colors: next }, `color${i}`); }}
          style={{ width: 28, height: 20, padding: 0, border: `1px solid ${C.line}`, background: "none" }} />)}
        {play.colors && <button onClick={() => { const { colors: _drop, ...rest } = play; editor.setNodeProps(node.id, { playFeature: rest }, "playFeature:colors"); }} style={{ ...btn(false), padding: "1px 6px" }}>Reset</button>}
      </div>
      <div style={{ color: C.dim, fontSize: 9, fontFamily: MONO, marginTop: 6 }}>
        Its nozzles move and turn with it. Program them in the show: they are listed as "{node.name} · …".
      </div>
    </div>
  );
}

/** Type-specific properties, below the shared transform block. */
function FixtureProps({ editor, node }) {
  const set = (k, v) => editor.setNodeProps(node.id, { [k]: v }, k);

  if (node.type === NODE_TYPES.MODEL) {
    const play = playFeatureOf(node.props);
    if (play) return <PlaySection editor={editor} node={node} play={play} />;
    const land = landscapeOf(node.props);
    if (land) return <LandscapeSection editor={editor} node={node} land={land} />;
    const shape = shapeOf(node.props);
    if (!shape && !node.props.assetId) return null;
    return (
      <div>
        {shape && <ShapeSection editor={editor} node={node} shape={shape} />}
        <MaterialSection editor={editor} node={node} shape={!!shape} />
      </div>
    );
  }

  if (node.type === NODE_TYPES.NOZZLE) {
    const types = FIXTURE_PALETTE.filter(f => f.type === NODE_TYPES.NOZZLE);
    return (
      <div>
        <div style={label}>Nozzle</div>
        <select
          value={node.props.nozzleType || "jet_1d"}
          onChange={e => editor.setNodeProps(node.id, changeNozzleKind(node.props, e.target.value), "nozzleType")}
          style={{
            width: "100%", padding: "3px 4px", background: "#010409",
            border: `1px solid ${C.line}`, borderRadius: 3, color: C.bright,
            fontSize: 10, fontFamily: MONO, outline: "none",
          }}>
          {types.map(t => <option key={t.key} value={t.props.nozzleType}>{t.label}</option>)}
        </select>
      </div>
    );
  }

  if (node.type === NODE_TYPES.LIGHT) {
    return (
      <div>
        <div style={label}>Light</div>
        <div style={{ display: "flex", gap: 4, alignItems: "center", marginBottom: 4 }}>
          <input type="color" value={node.props.color || "#3aa0ff"}
            onChange={e => set("color", e.target.value)}
            style={{ width: 32, height: 22, background: "none", border: `1px solid ${C.line}`, borderRadius: 3 }} />
          <input type="range" min="0" max="1" step="0.05"
            value={node.props.intensity ?? 0.85}
            onChange={e => set("intensity", parseFloat(e.target.value))}
            style={{ flex: 1 }} />
        </div>
        <div style={{ color: C.dim, fontSize: 9, fontFamily: MONO }}>
          Intensity {(node.props.intensity ?? 0.85).toFixed(2)}
        </div>
      </div>
    );
  }
  return null;
}

/** Compact keyboard reference, generated from the same table that dispatches them. */
export function ShortcutHint() {
  return (
    <div>
      <div style={label}>Shortcuts</div>
      <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "2px 6px" }}>
        {SHORTCUTS.map(s => (
          <RowHint key={s.command + s.key} k={s.label} d={s.desc} />
        ))}
        <RowHint k="Shift" d="Snap 10cm / 5°" />
        <RowHint k="Ctrl+drag" d="Duplicate while moving" />
        <RowHint k="Alt+drag" d="Orbit / free placement" />
        <RowHint k="Right-drag" d="Pan" />
      </div>
    </div>
  );
}

function RowHint({ k, d }) {
  return (
    <>
      <span style={{ color: C.accent, fontSize: 9, fontFamily: MONO, whiteSpace: "nowrap" }}>{k}</span>
      <span style={{ color: C.dim, fontSize: 9, fontFamily: MONO }}>{d}</span>
    </>
  );
}

/** Drop target wrapper for the viewport — accepts library drags. */
export function useLibraryDrop(editor) {
  const onDragOver = useCallback((e) => {
    if (!editor?.enabled) return;
    if (e.dataTransfer.types.includes("text/aquaflow-fixture") || e.dataTransfer.types.includes("text/aquaflow-model") || e.dataTransfer.types.includes("text/aquaflow-shape") || e.dataTransfer.types.includes("text/aquaflow-play")) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    }
  }, [editor]);

  const onDrop = useCallback((e) => {
    if (!editor?.enabled) return;
    const shapeKind = e.dataTransfer.getData("text/aquaflow-shape");
    if (shapeKind) {
      e.preventDefault();
      const spec = shapeSpec(shapeKind, countShapes(editor.graph, shapeKind) + 1);
      if (spec) editor.dropAt(e.clientX, e.clientY, spec);
      return;
    }
    const playId = e.dataTransfer.getData("text/aquaflow-play");
    if (playId) {
      e.preventDefault();
      const spec = playFeatureSpec(playId, countPlayFeatures(editor.graph, playId) + 1);
      if (spec) editor.dropAt(e.clientX, e.clientY, spec);
      return;
    }
    const modelId = e.dataTransfer.getData("text/aquaflow-model");
    if (modelId) {
      e.preventDefault();
      const model = BUILTIN_MODELS.find(asset => asset.id === modelId);
      editor.dropAt(e.clientX, e.clientY, {
        type: NODE_TYPES.MODEL, name: model?.name || "Imported 3D model", props: { assetId: modelId },
      });
      return;
    }
    const key = e.dataTransfer.getData("text/aquaflow-fixture");
    if (!key) return;
    e.preventDefault();
    const count = editor.graph.byType(paletteSpec(key)?.type || "").length;
    const spec = paletteSpec(key, count + 1);
    if (spec) editor.dropAt(e.clientX, e.clientY, spec);
  }, [editor]);

  return { onDragOver, onDrop };
}
