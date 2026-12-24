/**
 * sceneEditor.js — turns the 3D view into a workspace.
 *
 * The old preview could do exactly one thing: orbit. Every fixture position came from a
 * separate 2D panel, and nothing in the 3D view was clickable. This module supplies what
 * Depence's Project View has and ours did not — pick an object, see it highlighted, grab
 * a handle, move or rotate it with snapping, type exact numbers, duplicate it, delete it,
 * drop a new one in from the library, and navigate the way a 3D tool is expected to.
 *
 * The SceneGraph is the source of truth for layout. This class edits the graph; the
 * renderer follows it. Keeping that one-directional means the tree, the inspector, the
 * gizmo and the render can never disagree about where a fixture is.
 *
 * Navigation matches Depence's documented scheme so a designer's hands transfer:
 *   scroll            → zoom toward/away from the focus point
 *   ALT + left/middle → orbit about the picked point of interest
 *   right-drag        → pan
 *   click             → set the point of interest AND select
 */

import { TransformGizmo } from "./transformGizmo";
import { SceneGraph, NODE_TYPES } from "./sceneGraph";
import { SceneHistory } from "./sceneHistory";
import { AimGuides, fixtureOfNode } from "./aimGuides";
import { isJumpingJet, poolsOf } from "../../../engineering/jetAim";
import { basinOuterPoints } from "../../../engineering/basins";
import {
  TOOLS, DEFAULT_TOOL, readModifiers, matchShortcut, shouldDuplicate, GRID_SNAP_M,
} from "./editorSnapping";
// AF-CAD-032/033: the shared drafting kernel (object snap + typed pipe drawing).
import { buildSnapScene } from "../../../engineering/drafting/snap";
import { DraftingSession } from "../../../engineering/drafting/session";
import { clampDistance, dampTo, distanceLimits, wheelNotches, zoomStep } from "../camera/navMath";
import { copyPairs } from "./attachments";
import { resizeShape, shapeOf, shapeSize } from "../shapes";

/** Ids of the stand-in surroundings an old project is given (modelLibrary defaultVenueModels). */
const STAND_IN = /^venue-(person|building|tree)-\d+$/;

/** A scale with one side changed: `axis` "x" | "y" | "z", or "xyz" for every side. One number while all sides agree. */
export function scaledBy(scale, axis, factor) {
  const s = typeof scale === "object" && scale ? { x: scale.x ?? 1, y: scale.y ?? 1, z: scale.z ?? 1 } : { x: scale ?? 1, y: scale ?? 1, z: scale ?? 1 };
  for (const k of ["x", "y", "z"]) if (axis === "xyz" || axis === k) s[k] = Math.round(s[k] * factor * 1e4) / 1e4 || 1e-4;
  return s.x === s.y && s.y === s.z ? s.x : s;
}

const SELECT_COLOR = 0xffb020;
const HOVER_COLOR = 0x66ccff;

export class SceneEditor {
  /**
   * @param {object} deps { THREE, scene, camera, renderer, canvas, graph? }
   */
  constructor({ THREE, scene, camera, renderer, canvas, graph = null, history = null }) {
    this.T = THREE;
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.canvas = canvas;
    this.graph = graph || new SceneGraph();

    this.enabled = false;
    this.tool = DEFAULT_TOOL;
    this.orthographic = false;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    // Everything the editor draws lives here, so the renderer can exclude it from the
    // water reflection and from screenshots meant for a client.
    this.root = new THREE.Group();
    this.root.name = "__editor";
    this.proxyGroup = new THREE.Group();
    this.root.add(this.proxyGroup);

    this.gizmo = new TransformGizmo(THREE);
    this.root.add(this.gizmo.root);
    this.aimGuides = new AimGuides(THREE);
    this.root.add(this.aimGuides.group);
    // Work light, pool outline and 1 m grid: a night scene is too dark to edit in.
    this.workGroup = new THREE.Group();
    this.workGroup.name = "editor-work-view";
    this.root.add(this.workGroup);
    this.root.visible = false;
    this.scene.add(this.root);

    this.proxies = new Map();   // nodeId -> Mesh
    this.hoveredId = null;
    this._listeners = new Set();
    // AF-CAD-031: the host may inject the shared 2D/3D command history (SharedSceneHistory);
    // otherwise the editor keeps its own bounded graph history.
    if (history) {
      this.history = history;
      history.setOnChange?.(() => this._emit("history-state"));
    } else {
      this.history = new SceneHistory(this.graph, {
        limit: 100,
        onChange: () => this._emit("history-state"),
      });
    }
    // AF-CAD-032/033: plan frame for object snapping and drafting (setPlanFrame).
    this.planFrame = null;
    this.drafting = null;
    this._osnap = null;
    // Lights and screens that sit on a site model (attachments.js); the host sets it.
    this.attachments = null;
    // Keyframed movement of placed objects (animation/objectAnimation.js); the host sets it.
    this.animation = null;
    this.lastChannels = [];     // what the last move changed: "position" | "rotation" | "scale" (for Auto key)

    // Camera navigation state.
    this.focus = new THREE.Vector3(0, 1.2, 0);
    this._nav = null;
    // The floor grid (G): the editor's own 1 m grid and, on an empty site, the scene's floor grid.
    this.gridVisible = true;

    this._dragMoved = false;
    this._pendingDuplicate = false;

    this._bind();
    this.gizmo.setMode(this.tool);
  }

  // ── events out ────────────────────────────────────────────────────────────
  subscribe(fn) { this._listeners.add(fn); return () => this._listeners.delete(fn); }
  _emit(reason) { for (const fn of this._listeners) { try { fn(reason, this); } catch { /* never let a listener break editing */ } } }

  setEnabled(on) {
    this.enabled = !!on;
    this.root.visible = this.enabled;
    if (!this.enabled) this.gizmo.root.visible = false;
    this._syncAim();
    this._syncWorkView();
    this._emit("enabled");
  }

  _clearWorkView() {
    for (const o of [...this.workGroup.children]) { o.geometry?.dispose(); o.material?.dispose(); this.workGroup.remove(o); }
  }

  _syncWorkView() {
    this._clearWorkView();
    if (!this.enabled) return;
    const T = this.T, pools = poolsOf(this.planFrame?.getDesign?.() || {});
    this.workGroup.add(new T.AmbientLight(0xffffff, 1.6));
    const box = this._designBox(), size = box ? Math.max(8, Math.ceil(Math.max(box.max.x - box.min.x, box.max.z - box.min.z)) + 8) : 12;
    const n = Math.min(80, 2 * Math.ceil(size / 2)), grid = new T.GridHelper(n, n, 0x4a6f8c, 0x27394a);
    if (box) grid.position.set(Math.round((box.min.x + box.max.x) / 2), 0.02, Math.round((box.min.z + box.max.z) / 2));
    grid.material.transparent = true; grid.material.opacity = 0.55; grid.material.depthWrite = false; grid.material.toneMapped = false;
    grid.name = "editor-grid"; grid.visible = this.gridVisible;
    this.workGroup.add(grid);
    for (const pool of pools) {
      const ring = basinOuterPoints(pool).map((p) => this.planFrame.toWorld(p));
      if (ring.length < 3) continue;
      const line = new T.Line(new T.BufferGeometry().setFromPoints([...ring, ring[0]].map((p) => new T.Vector3(p.x, 0.05, p.z))),
        new T.LineBasicMaterial({ color: 0x7fd4ff, depthTest: false, toneMapped: false }));
      line.renderOrder = 8900;
      this.workGroup.add(line);
    }
  }

  /** Show or hide the floor grid: the editor's 1 m grid and the scene's floor grid of an empty site. */
  setGridVisible(on) {
    this.gridVisible = on !== false;
    const grid = this.workGroup.children.find((o) => o.name === "editor-grid");
    if (grid) grid.visible = this.gridVisible;
    this._viewportSource?.setFloorGrid?.(this.gridVisible);
    this._emit("view");
    return this.gridVisible;
  }

  /**
   * World box of one node: [min, max] corners. A placed model or shape gives its real outline (the
   * drawn object when the scene has it, else the shape's own sizes); everything else is its point.
   */
  _nodeBounds(id) {
    const node = this.graph.get(id);
    if (!node) return [];
    if (node.type === NODE_TYPES.MODEL) {
      const drawn = (this._viewportSource?.flowSurfaces?.() || []).find((o) => o.userData?.nodeId === id);
      if (drawn) {
        drawn.updateWorldMatrix?.(true, true);
        const box = new this.T.Box3().setFromObject(drawn);
        if (!box.isEmpty()) return [{ x: box.min.x, y: box.min.y, z: box.min.z }, { x: box.max.x, y: box.max.y, z: box.max.z }];
      }
      const shape = shapeOf(node.props);
      if (shape) {
        const s = shapeSize(shape), m = this.graph.worldMatrix(id), corners = [];
        for (const x of [-s.x / 2, s.x / 2]) for (const y of [0, s.y]) for (const z of [-s.z / 2, s.z / 2]) {
          corners.push({ x: m[0] * x + m[1] * y + m[2] * z + m[3], y: m[4] * x + m[5] * y + m[6] * z + m[7], z: m[8] * x + m[9] * y + m[10] * z + m[11] });
        }
        return corners;
      }
    }
    return [this.graph.worldPosition(id)];
  }

  /**
   * Box round the pools and the fountain hardware. `models`: also what the designer placed (model
   * files and shapes, at their real size); the stand-in people, trees and buildings of an old
   * project stay out, so the view is not pulled back to a ring of buildings.
   */
  _designBox({ models = false } = {}) {
    const pts = poolsOf(this.planFrame?.getDesign?.() || {}).flatMap((pool) => basinOuterPoints(pool)).map((p) => ({ y: 0, ...this.planFrame.toWorld(p) }));
    for (const n of this.graph.nodes.values()) {
      if (n.type === NODE_TYPES.MODEL) { if (models && !STAND_IN.test(n.id) && this.graph.isVisible(n.id)) pts.push(...this._nodeBounds(n.id)); }
      else if (![NODE_TYPES.GROUP, NODE_TYPES.CAMERA].includes(n.type)) pts.push(this.graph.worldPosition(n.id));
    }
    if (!pts.length) return null;
    const of = (f, k) => f(...pts.map((p) => Number(p[k]) || 0));
    return { min: { x: of(Math.min, "x"), y: of(Math.min, "y"), z: of(Math.min, "z") }, max: { x: of(Math.max, "x"), y: of(Math.max, "y"), z: of(Math.max, "z") } };
  }

  /** Look at the whole design (pools, fountain hardware, placed models and shapes) from above one side. False when it is empty. */
  frameDesign() {
    const box = this._designBox({ models: true });
    if (!box) return false;
    const r = Math.max(1.5, Math.hypot(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z) / 2);
    this.focus.set((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, (box.min.z + box.max.z) / 2);
    const dir = this.camera.position.clone().set(0.55, 0.75, 0.75).normalize();
    this.camera.position.copy(this.focus).addScaledVector(dir, r * 2.5);
    this.camera.lookAt(this.focus);
    this._emit("camera");
    return true;
  }

  setTool(tool) {
    this.tool = tool || DEFAULT_TOOL;
    this.gizmo.setMode(this.tool);
    this._emit("tool");
  }

  setOrthographic(on) { this.orthographic = !!on; }

  // ── proxies: one pickable marker per editable node ────────────────────────
  /**
   * Rebuild the pickable proxies from the graph. Called whenever the graph's structure
   * changes; cheap because proxies are shared-geometry billboarded markers, not models.
   */
  syncProxies() {
    const T = this.T;
    const seen = new Set();

    for (const { node } of this.graph.flatten()) {
      if (node.type === NODE_TYPES.GROUP) continue;   // groups are picked via the tree
      seen.add(node.id);
      let mesh = this.proxies.get(node.id);
      if (!mesh) {
        // A small octahedron reads as a handle at any angle and costs nothing.
        const geo = new T.OctahedronGeometry(0.13, 0);
        const mat = new T.MeshBasicMaterial({
          color: this._baseColorFor(node.type),
          transparent: true, opacity: 0.85, depthTest: node.type === NODE_TYPES.MODEL, toneMapped: false,
          wireframe: false,
        });
        mesh = new T.Mesh(geo, mat);
        mesh.userData.nodeId = node.id;
        mesh.renderOrder = 9000;
        this.proxyGroup.add(mesh);
        this.proxies.set(node.id, mesh);
      }
      const p = this.graph.worldPosition(node.id);
      mesh.position.set(p.x, p.y, p.z);
      mesh.visible = this.graph.isVisible(node.id);
      this._paint(node.id);
    }

    // Drop proxies for nodes that no longer exist.
    for (const [id, mesh] of [...this.proxies]) {
      if (seen.has(id)) continue;
      this.proxyGroup.remove(mesh);
      mesh.geometry.dispose(); mesh.material.dispose();
      this.proxies.delete(id);
    }
    this._updateGizmo();
    this._syncAim();
  }

  /**
   * Animated nodes were put at another show time (animation/objectAnimator.js writes the graph without an
   * event): the handles and the gizmo go to where the nodes stand now. Cheap: no handle is made or removed.
   */
  refreshPoses(ids = null) {
    for (const id of ids || this.proxies.keys()) {
      const mesh = this.proxies.get(id);
      if (!mesh) continue;
      const p = this.graph.worldPosition(id);
      mesh.position.set(p.x, p.y, p.z);
    }
    if (!this.gizmo.isDragging()) this._updateGizmo();
  }

  /** The arcs of the jumping jets: only drawn while editing. */
  _syncAim() { if (this.enabled) this.aimGuides.sync(this.graph, this.planFrame); }

  _baseColorFor(type) {
    switch (type) {
      case NODE_TYPES.NOZZLE: return 0x3fa9ff;
      case NODE_TYPES.LIGHT: return 0xffd54a;
      case NODE_TYPES.PUMP: return 0x9b7bff;
      case NODE_TYPES.VALVE: return 0x59d98a;
      case NODE_TYPES.DISTRIBUTOR: return 0xff8a5c;
      default: return 0xaab4c4;
    }
  }

  _paint(id) {
    const mesh = this.proxies.get(id);
    const node = this.graph.get(id);
    if (!mesh || !node) return;
    const selected = this.graph.selection.has(id);
    const hovered = this.hoveredId === id;
    const color = selected ? SELECT_COLOR : (hovered ? HOVER_COLOR : this._baseColorFor(node.type));
    mesh.material.color.setHex(color);
    mesh.material.opacity = selected ? 1.0 : 0.85;
    mesh.scale.setScalar(selected ? 1.45 : 1.0);
  }

  _repaintAll() { for (const id of this.proxies.keys()) this._paint(id); this._syncAim(); }

  _updateGizmo() {
    const center = this.graph.selectionCenter();
    const sizing = this.tool === TOOLS.SCALE;
    const editable = this.graph.selected().some(id => !this.graph.isLocked(id) && (!sizing || this.canResize(id)));
    this.gizmo.update(editable ? center : null, this.camera, sizing ? this._selectionOrientation() : null);
  }

  /**
   * Can this node be resized? Placed models, shapes and groups can. A nozzle, light, pump or valve
   * is a real product with one size, and the project keeps no scale for it.
   */
  canResize(id) {
    const type = this.graph.get(id)?.type;
    return type === NODE_TYPES.MODEL || type === NODE_TYPES.GROUP;
  }

  /** The turn of the first selected object in the world, as a quaternion: the size tool lies along its sides. */
  _selectionOrientation() {
    const id = this.graph.selected()[0];
    if (!id) return null;
    const m = this.graph.worldMatrix(id), T = this.T;
    const x = new T.Vector3(m[0], m[4], m[8]), y = new T.Vector3(m[1], m[5], m[9]), z = new T.Vector3(m[2], m[6], m[10]);
    if (!(x.lengthSq() > 0 && y.lengthSq() > 0 && z.lengthSq() > 0)) return null;
    x.normalize(); y.normalize();
    // Square the axes up (a group scaled unevenly skews its children) and keep them right-handed.
    z.crossVectors(x, y).normalize(); y.crossVectors(z, x).normalize();
    return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
  }

  /** Where every selected node stands when a drag begins. */
  _snapshotStarts() {
    return this.graph.selected().map(id => {
      const node = this.graph.get(id), scale = node.transform.scale;
      return {
        id, pos: { ...node.transform.position }, rot: { ...node.transform.rotation },
        scale: typeof scale === "object" && scale ? { ...scale } : scale,
        primitive: node.type === NODE_TYPES.MODEL ? shapeOf(node.props) : null,
      };
    });
  }

  /** Call once per frame so the gizmo keeps a constant on-screen size. */
  update() {
    if (!this.enabled) return;
    const now = (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000;
    const dt = this._lastUpdate ? Math.min(0.1, now - this._lastUpdate) : 1 / 60;
    this._lastUpdate = now;
    this._stepDolly(dt);
    this._updateGizmo();
  }

  /**
   * The scene supplies the quad layout when four-pane mode is on. Wiring it lets a click
   * be resolved against the camera of the pane it actually landed in; without this,
   * picking in the Top view would silently raycast from the perspective camera and
   * select whatever happened to line up there instead.
   */
  attachViewportSource(scene) { this._viewportSource = scene || null; }

  /** Which pane is this client point in, and what camera and rect does it use? */
  _paneAt(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const src = this._viewportSource;
    if (!src?.isQuadView?.()) {
      return { camera: this.camera, rect, orthographic: false };
    }
    const fx = (clientX - rect.left) / rect.width;
    // Canvas Y grows downward; viewport fractions grow upward.
    const fy = 1 - (clientY - rect.top) / rect.height;
    for (const p of src.quadLayout()) {
      if (fx >= p.x && fx < p.x + p.w && fy >= p.y && fy < p.y + p.h) {
        return {
          camera: src.quadCamera(p.key),
          orthographic: p.key !== "persp",
          paneKey: p.key,
          rect: {
            left: rect.left + p.x * rect.width,
            // The pane's top edge in client coordinates.
            top: rect.top + (1 - (p.y + p.h)) * rect.height,
            width: p.w * rect.width,
            height: p.h * rect.height,
          },
        };
      }
    }
    return { camera: this.camera, rect, orthographic: false };
  }

  // ── pointer plumbing ──────────────────────────────────────────────────────
  _setPointer(e) {
    const pane = this._paneAt(e.clientX, e.clientY);
    const r = pane.rect;
    this.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    this.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    this.activePane = pane;
    // The CAD axis-lock rule applies only in an orthographic pane, exactly as in Depence.
    this.orthographic = !!pane.orthographic;
    this.raycaster.setFromCamera(this.pointer, pane.camera);
  }

  /** Topmost editable node under the pointer, or null. */
  _pickNode(includeModels = false) {
    const meshes = [...this.proxies.values()].filter(m => m.visible);
    // Detailed imported meshes are raycast only on click, not on every hover
    // frame, so a crowd of textured people does not slow camera navigation.
    const models = includeModels ? (this._viewportSource?.pickableModels?.() || []) : [];
    const hits = this.raycaster.intersectObjects([...meshes, ...models], true);
    for (const h of hits) {
      // Fountain hardware is instanced for performance. An InstancedMesh has one
      // Object3D but the raycast tells us exactly which physical fixture was hit.
      const instanceId = Number.isInteger(h.instanceId) ? h.instanceId : null;
      const instancedNodeId = instanceId === null ? null : h.object?.userData?.nodeIds?.[instanceId];
      if (instancedNodeId && !this.graph.isLocked(instancedNodeId)) return instancedNodeId;
      let object = h.object;
      while (object && !object.userData.nodeId) object = object.parent;
      const id = object?.userData.nodeId;
      if (id && !this.graph.isLocked(id)) return id;
    }
    return null;
  }

  /** Where the pointer meets the ground plane — used for library drops and panning. */
  groundPoint(y = 0) {
    const T = this.T;
    const plane = new T.Plane(new T.Vector3(0, 1, 0), -y);
    const out = new T.Vector3();
    return this.raycaster.ray.intersectPlane(plane, out) ? out : null;
  }

  _bind() {
    const c = this.canvas;
    this._onPointerDown = (e) => {
      if (!this.enabled) return;
      this._setPointer(e);
      const mods = readModifiers(e);
      this._dragMoved = false;

      // Right button, or ALT+left: navigation, never editing.
      if (e.button === 2 || (mods.freeform && e.button === 0) || e.button === 1) {
        this._nav = {
          mode: (e.button === 2) ? "pan" : "orbit",
          x: e.clientX, y: e.clientY,
        };
        e.preventDefault();
        return;
      }

      if (e.button !== 0) return;

      // Placing points on the scene's surfaces (drawing a water flow): every left click is a point.
      if (this.surfacePick) {
        const now = (typeof performance !== "undefined" ? performance.now() : Date.now()), last = this._lastPick;
        const double = !!last && now - last.t < 380 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 7;
        this._lastPick = { t: now, x: e.clientX, y: e.clientY };
        const p = this.surfacePoint();
        if (p) this.surfacePick.onPoint?.(p, { double, shift: !!e.shiftKey });
        e.preventDefault();
        return;
      }

      // AF-CAD-033: while a pipe is being drafted, a left click picks a ground point.
      if (this.drafting) {
        const gp = this.groundPoint(0);
        if (gp) this.draftClick({ x: gp.x, z: gp.z }, { shift: !!e.shiftKey });
        e.preventDefault();
        return;
      }

      // A gizmo handle wins over everything behind it.
      const handle = this.gizmo.pick(this.raycaster);
      if (handle) {
        const center = this.graph.selectionCenter();
        if (center && this.gizmo.beginDrag(handle, this.raycaster, center)) {
          this._pendingDuplicate = shouldDuplicate(mods);
          this._dragCheckpointed = false;
          this._osnap = this._osnapContext(this.graph.selected());
          this._dragStart = this._snapshotStarts();
          e.preventDefault();
          return;
        }
      }

      // An LED screen in front of the building it hangs on opens in the Screens panel (screenLayer.js).
      const screenHit = this._viewportSource?.screenLayer?.()?.pickHit?.(this.raycaster) || null;
      if (screenHit) {
        const solid = [...[...this.proxies.values()].filter((m) => m.visible), ...(this._viewportSource?.pickableModels?.() || [])];
        const near = this.raycaster.intersectObjects(solid, true)[0];
        if (!near || near.distance > screenHit.distance - 0.05) {
          this.graph.clearSelection();
          this.pickedScreenId = screenHit.id; this._emit("screen-pick");
          this._repaintAll(); this._updateGizmo(); this._emit("selection");
          return;
        }
      }

      const id = this._pickNode(true);
      if (id) {
        this.graph.select([id], { additive: mods.snap || mods.duplicate });
        // Clicking an object also makes it the navigation pivot, as Depence does.
        const p = this.graph.worldPosition(id);
        this.focus.set(p.x, p.y, p.z);
      } else {
        this.graph.clearSelection();
        const gp = this.groundPoint(0);
        if (gp) this.focus.copy(gp);
        // No object there: a water flow under the pointer is opened in its panel.
        const flowId = this._viewportSource?.waterFlowLayer?.()?.pick?.(this.raycaster) || null;
        if (flowId) { this.pickedFlowId = flowId; this._emit("flow-pick"); }
      }
      this._repaintAll();
      this._updateGizmo();
      this._emit("selection");
    };

    this._onPointerMove = (e) => {
      if (!this.enabled) return;

      if (this._nav) {
        const dx = e.clientX - this._nav.x;
        const dy = e.clientY - this._nav.y;
        this._nav.x = e.clientX; this._nav.y = e.clientY;
        if (this._nav.mode === "orbit") this.orbit(dx, dy);
        else this.pan(dx, dy);
        return;
      }

      this._setPointer(e);

      if (this.surfacePick) {
        // The models can be millions of triangles: the pointer is followed on a level plane
        // (the height of the last point), and only a click is cast onto the surfaces.
        const y = Number(this.surfacePick.hoverLevel?.()) || 0, gp = this.groundPoint(y);
        if (gp) this.surfacePick.onMove?.({ x: gp.x, y, z: gp.z });
        return;
      }

      if (this.drafting) {
        const gp = this.groundPoint(0);
        if (gp) this.draftPointer({ x: gp.x, z: gp.z }, { shift: !!e.shiftKey });
        return;
      }

      if (this.gizmo.isDragging()) {
        this._dragMoved = true;
        const mods = readModifiers(e);
        const res = this.gizmo.updateDrag(this.raycaster, mods, { orthographic: this.orthographic, osnap: this._osnap });
        if (res) this._applyDrag(res);
        return;
      }

      // Hover feedback: gizmo handle first, then objects.
      const handle = this.gizmo.pick(this.raycaster);
      this.gizmo.setHovered(handle);
      const id = handle ? null : this._pickNode();
      if (id !== this.hoveredId) {
        this.hoveredId = id;
        this._repaintAll();
        this.canvas.style.cursor = handle ? "grab" : (id ? "pointer" : "default");
      }
    };

    this._onPointerUp = () => {
      this._nav = null;
      if (this.gizmo.isDragging()) {
        this.gizmo.endDrag();
        this._pendingDuplicate = false;
        this._dragStart = null;
        this._dragCheckpointed = false;
        this._osnap = null;
        if (this._dragMoved) this._emit("transform");
      }
    };

    this._onWheel = (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      this._setPointer(e);
      this.dolly(e.deltaY, { deltaMode: e.deltaMode, pivot: this.activePane?.orthographic ? null : this._navPoint() });
    };

    this._onContextMenu = (e) => { if (this.enabled) e.preventDefault(); };

    this._onKeyDown = (e) => {
      if (!this.enabled) return;
      const target = e.target;
      // Never steal keys from a field the designer is typing in. A slider, a colour swatch or a tick
      // box takes no letters, so the shortcuts still work right after one was used in the Inspector.
      if (target && /^(TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (target && target.tagName === "INPUT" && !/^(range|color|checkbox|radio|button)$/.test(target.type)) return;
      if (this.surfacePick && !(e.ctrlKey || e.metaKey) && this.surfacePick.onKey?.(e.key)) { e.preventDefault(); return; }
      if (this.drafting && !(e.ctrlKey || e.metaKey)) {
        const res = this.draftKey(e.key);
        if (res?.handled) { e.preventDefault(); return; }
      }
      const cmd = matchShortcut(e);
      if (!cmd) return;
      e.preventDefault();
      this.command(cmd);
    };

    c.addEventListener("pointerdown", this._onPointerDown);
    window.addEventListener("pointermove", this._onPointerMove);
    window.addEventListener("pointerup", this._onPointerUp);
    c.addEventListener("wheel", this._onWheel, { passive: false });
    c.addEventListener("contextmenu", this._onContextMenu);
    window.addEventListener("keydown", this._onKeyDown);
  }

  /** Apply a gizmo drag result to every selected node. */
  _applyDrag(res) {
    const ids = this.graph.selected();
    if (ids.length === 0) return;

    // One drag = one undo step, no matter how many pointermove events it produces.
    if (!this._dragCheckpointed) {
      this.history.checkpoint(this._pendingDuplicate ? "Duplicate and move" : "Transform objects");
      this._dragCheckpointed = true;
    }
    this.lastChannels = [res.type === "translate" ? "position" : res.type === "rotate" ? "rotation" : "scale"];

    // CTRL+drag duplicates: swap the selection for fresh copies once, at the first
    // movement, then carry on dragging those.
    if (this._pendingDuplicate) {
      this._pendingDuplicate = false;
      const copies = this._duplicate(ids, undefined, { dragging: true });
      this.graph.select(copies.map(c => c.id));
      this.syncProxies();
      this._dragStart = this._snapshotStarts();
      this._emit("structure");
    }

    const starts = this._dragStart || [];
    if (res.type === "translate") {
      const center = this.graph.selectionCenter();
      if (!center) return;
      // Move by the delta of the gizmo centre, so a multi-selection keeps its shape.
      const dx = res.position.x - center.x;
      const dy = res.position.y - center.y;
      const dz = res.position.z - center.z;
      // One change of the graph for the whole selection: a building and a light on it that are moved
      // together are then seen together (attachments.js), not one after the other.
      this.graph.transaction(() => {
        for (const id of this.graph.selected()) {
          const t = this.graph.get(id)?.transform?.position;
          if (!t) continue;
          this.graph.setTransform(id, { position: { x: t.x + dx, y: t.y + dy, z: t.z + dz } });
        }
      }, "transform");
    } else if (res.type === "rotate") {
      this.graph.transaction(() => {
        for (const s of starts) {
          const base = s.rot || { x: 0, y: 0, z: 0 };
          this.graph.setTransform(s.id, {
            rotation: { ...base, [res.axis]: (base[res.axis] || 0) + res.deltaDeg },
          });
        }
      }, "transform");
    } else if (res.type === "scale") {
      // Each object grows about its own origin. A shape changes its sizes in metres (its numbers in
      // the Inspector stay true and a round shape stays round); a model file changes its scale.
      this.graph.transaction(() => {
        for (const s of starts) {
          const node = this.graph.get(s.id);
          if (!node || node.locked || !this.canResize(s.id)) continue;
          if (s.primitive) {
            this.graph.setProps(s.id, { primitive: resizeShape(s.primitive, res.axis, res.rawFactor ?? res.factor, { snap: res.snap ? GRID_SNAP_M : 0 }) });
          } else {
            this.graph.setTransform(s.id, { scale: scaledBy(s.scale, res.axis, res.factor) });
          }
        }
      }, "transform");
    }
    this.syncProxies();
    this._emit("transform-live");
  }

  // ── camera navigation ─────────────────────────────────────────────────────
  orbit(dx, dy) {
    this._dollyAnim = null;
    const cam = this.camera;
    const off = cam.position.clone().sub(this.focus);
    const radius = off.length();
    let theta = Math.atan2(off.x, off.z);
    let phi = Math.acos(Math.max(-1, Math.min(1, off.y / radius)));
    theta -= dx * 0.005;
    phi -= dy * 0.005;
    // Stop just short of the poles, where the up vector flips and the view rolls.
    phi = Math.max(0.05, Math.min(Math.PI - 0.05, phi));
    cam.position.set(
      this.focus.x + radius * Math.sin(phi) * Math.sin(theta),
      this.focus.y + radius * Math.cos(phi),
      this.focus.z + radius * Math.sin(phi) * Math.cos(theta),
    );
    cam.lookAt(this.focus);
    this._emit("camera");
  }

  pan(dx, dy) {
    this._dollyAnim = null;
    const cam = this.camera;
    const dist = cam.position.distanceTo(this.focus);
    // Scale panning by distance so it feels the same close up and far away.
    const k = dist * 0.0016;
    const right = new this.T.Vector3().setFromMatrixColumn(cam.matrix, 0);
    const up = new this.T.Vector3().setFromMatrixColumn(cam.matrix, 1);
    const move = right.multiplyScalar(-dx * k).add(up.multiplyScalar(dy * k));
    cam.position.add(move);
    this.focus.add(move);
    cam.lookAt(this.focus);
    this._emit("camera");
  }

  /**
   * Wheel zoom: multiplicative per notch, toward `pivot` (the point under the cursor, which
   * stays under the cursor; null = the focus point), limited by the site's size and eased
   * in over a few frames by update(). `immediate` applies it at once.
   */
  dolly(deltaY, { deltaMode = 0, pivot = null, immediate = false } = {}) {
    const factor = zoomStep(wheelNotches(deltaY, deltaMode));
    if (factor === 1) return;
    const cam = this.camera;
    const prev = this._dollyAnim;
    const remaining = prev ? prev.goal / prev.s : 1;
    const d0 = cam.position.distanceTo(this.focus);
    const goal = clampDistance(d0 * remaining * factor, this._navLimits()) / Math.max(d0, 1e-9);
    const p = pivot || this.focus;
    this._dollyAnim = {
      pivot: { x: p.x, y: p.y, z: p.z }, s: 1, goal,
      c0: cam.position.clone(), f0: this.focus.clone(),
    };
    if (immediate) this._stepDolly(Infinity);
  }

  _stepDolly(dt) {
    const a = this._dollyAnim;
    if (!a) return;
    a.s = Number.isFinite(dt) ? dampTo(a.s, a.goal, 14, dt) : a.goal;
    if (Math.abs(a.s - a.goal) <= 1e-3 * a.goal) { a.s = a.goal; this._dollyAnim = null; }
    const { pivot: p, s, c0, f0 } = a;
    this.camera.position.set(p.x + (c0.x - p.x) * s, p.y + (c0.y - p.y) * s, p.z + (c0.z - p.z) * s);
    this.focus.set(p.x + (f0.x - p.x) * s, p.y + (f0.y - p.y) * s, p.z + (f0.z - p.z) * s);
    this.camera.lookAt(this.focus);
    this._emit("camera");
  }

  /** Zoom limits from the site: the scene's bounds when attached, else the graph's spread. */
  _navLimits() {
    const fromScene = this._viewportSource?._navBounds?.();
    if (fromScene?.limits) return fromScene.limits;
    let r = 10;
    const pts = [...this.graph.nodes.keys()].map((id) => this.graph.worldPosition(id)).filter(Boolean);
    for (const q of pts) r = Math.max(r, Math.hypot(q.x, q.z));
    return distanceLimits(r);
  }

  /** The point under the pointer: an object first, else the ground plane. */
  _navPoint() {
    const meshes = [...this.proxies.values()].filter((m) => m.visible);
    const hit = this.raycaster.intersectObjects(meshes, true)[0];
    if (hit?.point) return hit.point.clone();
    const gp = this.groundPoint(0);
    const { max } = this._navLimits();
    return gp && gp.distanceTo(this.camera.position) <= max * 1.5 ? gp : null;
  }

  /** Frame the current selection (a model or shape at its real size), or the whole design when nothing is selected. */
  focusSelection() {
    const ids = this.graph.selected();
    if (!ids.length && this.frameDesign()) return;
    const inside = (id) => { const n = this.graph.get(id); return !n ? [] : n.type === NODE_TYPES.GROUP ? n.childIds.flatMap(inside) : [id]; };
    const pts = (ids.length ? ids.flatMap(inside) : [...this.graph.nodes.keys()])
      .flatMap(id => this._nodeBounds(id));
    if (pts.length === 0) return;
    let min = { x: Infinity, y: Infinity, z: Infinity };
    let max = { x: -Infinity, y: -Infinity, z: -Infinity };
    for (const p of pts) {
      min = { x: Math.min(min.x, p.x), y: Math.min(min.y, p.y), z: Math.min(min.z, p.z) };
      max = { x: Math.max(max.x, p.x), y: Math.max(max.y, p.y), z: Math.max(max.z, p.z) };
    }
    const c = { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 };
    const span = Math.max(max.x - min.x, max.y - min.y, max.z - min.z, 1.5);
    this.focus.set(c.x, c.y, c.z);
    const dir = this.camera.position.clone().sub(this.focus).normalize();
    if (dir.lengthSq() < 1e-6) dir.set(0.6, 0.5, 0.6).normalize();
    this.camera.position.copy(this.focus).addScaledVector(dir, span * 2.2);
    this.camera.lookAt(this.focus);
    this._emit("camera");
  }

  // ── commands ──────────────────────────────────────────────────────────────
  command(cmd) {
    switch (cmd) {
      case "tool:move":   this.setTool(TOOLS.MOVE); break;
      case "tool:rotate": this.setTool(TOOLS.ROTATE); break;
      case "tool:select": this.setTool(TOOLS.SELECT); break;
      case "tool:scale":  this.setTool(TOOLS.SCALE); break;
      case "edit:duplicate": this.duplicateSelection(); break;
      case "edit:delete": this.deleteSelection(); break;
      case "edit:undo": this.undo(); break;
      case "edit:redo": this.redo(); break;
      case "edit:group": this.groupSelection(); break;
      case "edit:ungroup": this.ungroupSelection(); break;
      case "select:all": this.selectAll(); break;
      case "view:focus": this.focusSelection(); break;
      case "view:grid": this.setGridVisible(!this.gridVisible); break;
      case "anim:key": this.animation?.addKey(); break;
      default: return false;
    }
    return true;
  }

  duplicateSelection() {
    const ids = this.graph.selected();
    if (!ids.length) return [];
    this.history.checkpoint("Duplicate objects");
    // Offset by one grid step so the copy is visibly separate rather than hidden
    // exactly behind the original.
    const copies = this._duplicate(ids, { x: GRID_SNAP_M * 3, z: GRID_SNAP_M * 3 });
    this.graph.select(copies.map(c => c.id));
    this.syncProxies();
    this._emit("structure");
    return copies;
  }

  /** Copies of these nodes; the lights and screens on a copied model are copied onto its copy (attachments.js). */
  _duplicate(ids, offset, { dragging = false } = {}) {
    return this.graph.transaction(() => {
      const pairs = [], copies = [];
      for (const id of ids) {
        const copy = this.graph.duplicate(id, offset);
        if (!copy) continue;
        copies.push(copy);
        pairs.push(...copyPairs(this.graph, id, copy.id));
      }
      this.attachments?.duplicateWith(pairs);
      // The copy of an animated object moves like it (animation/objectAnimation.js).
      this.animation?.duplicateWith(pairs, offset, { dragging });
      return copies;
    }, "add");
  }

  deleteSelection() {
    const ids = this.graph.selected().filter(id => !this.graph.isLocked(id));
    if (!ids.length) return 0;
    this.history.checkpoint("Delete objects");
    this.graph.transaction(() => {
      // A building takes the lights and screens on it along, in this same undo step.
      this.attachments?.removeWith(ids);
      for (const id of ids) this.graph.remove(id);
    }, "remove");
    this.graph.clearSelection();
    this.syncProxies();
    this._emit("structure");
    return ids.length;
  }

  selectAll() {
    this.graph.select([...this.graph.nodes.keys()].filter(id => !this.graph.isLocked(id)));
    this._repaintAll();
    this._updateGizmo();
    this._emit("selection");
  }

  groupSelection(name = "Group") {
    const selected = this.graph.selected();
    if (!selected.length) return null;
    this.history.checkpoint("Group objects");
    const g = this.graph.group(selected, name);
    if (g) { this.graph.select([g.id]); this.syncProxies(); this._emit("structure"); }
    return g;
  }

  ungroupSelection() {
    const groups = this.graph.selected()
      .map(id => this.graph.get(id))
      .filter(node => node?.type === NODE_TYPES.GROUP);
    if (!groups.length) return 0;
    const children = groups.flatMap(group => [...group.childIds]);
    this.history.checkpoint("Ungroup objects");
    this.graph.transaction(() => {
      for (const group of groups) this.graph.ungroup(group.id);
      this.graph.select(children.filter(id => this.graph.get(id)));
    }, "ungroup");
    this.syncProxies();
    this._emit("structure");
    return groups.length;
  }

  /**
   * Drop a new fixture at a screen position — the library drag-and-drop landing.
   * @returns the created node, or null if the pointer was not over the ground
   */
  dropAt(clientX, clientY, spec) {
    this._setPointer({ clientX, clientY });
    const p = this.groundPoint(0);
    if (!p) return null;
    this.history.checkpoint(`Add ${spec?.name || "object"}`);
    const node = this.graph.add({
      ...spec,
      position: { x: p.x, y: spec?.position?.y ?? 0, z: p.z },
    });
    this.graph.select([node.id]);
    this.syncProxies();
    this._emit("structure");
    return node;
  }

  /**
   * Add an object on the ground where the view is looking, and select it (a double-click in the
   * Library). When something already stands on that spot the new one goes a metre to the side.
   */
  addAtFocus(spec) {
    if (!spec) return null;
    const at = { x: Math.round(this.focus.x * 10) / 10, y: spec.position?.y ?? 0, z: Math.round(this.focus.z * 10) / 10 };
    const taken = () => [...this.graph.nodes.values()].some((n) => { const p = this.graph.worldPosition(n.id); return Math.hypot(p.x - at.x, p.z - at.z) < 0.05; });
    for (let i = 0; i < 50 && taken(); i++) at.x += 1;
    const node = this.placeNode({ ...spec, position: at });
    if (!node) return null;
    this.graph.select([node.id]);
    this._repaintAll();
    this._updateGizmo();
    this._emit("selection");
    return node;
  }

  setNodeTransform(id, patch) {
    this.history.checkpoint("Edit transform", { coalesceKey: `transform:${id}` });
    this.lastChannels = Object.keys(patch || {});
    const changed = this.graph.setTransform(id, patch);
    if (changed) { this.syncProxies(); this._emit("transform"); }
    return changed;
  }

  // ── jumping jets: direction and throw (engineering/jetAim.js) ─────────────
  /** Selected jumping jets as plan fixtures; a selected group stands for the jets in it. */
  aimJets() {
    const inside = (id) => { const n = this.graph.get(id); return !n ? [] : n.type === NODE_TYPES.GROUP ? n.childIds.flatMap(inside) : [n]; };
    return [...new Set(this.graph.selected().flatMap(inside))].filter((n) => n.type === NODE_TYPES.NOZZLE && !this.graph.isLocked(n.id))
      .map((n) => fixtureOfNode(this.graph, n, this.planFrame)).filter(isJumpingJet);
  }

  aimPools() { return poolsOf(this.planFrame?.getDesign?.() || {}); }

  /** Apply change(fixture) => fixture to the turn and the engineering data of every selected jumping jet. */
  changeJets(change, label = "Turn jets") {
    const jets = this.aimJets();
    if (!jets.length) return 0;
    this.history.checkpoint(label, { coalesceKey: `jets:${label}:${jets.map((f) => f.id).join()}` });
    this.graph.transaction(() => {
      for (const f of jets) {
        const next = change(f), rot = this.graph.get(f.id).transform.rotation;
        // The plan turns the other way round than the 3D up axis.
        this.graph.setTransform(f.id, { rotation: { ...rot, y: rot.y - (next.rotation - f.rotation) } });
        this.graph.setProps(f.id, { engineering: next.engineering });
      }
    }, "transform");
    this.syncProxies();
    this._emit("transform");
    return jets.length;
  }

  setNodeVisible(id, visible) {
    this.history.checkpoint(visible ? "Show object" : "Hide object");
    const changed = this.graph.setVisible(id, visible);
    if (changed) { this.syncProxies(); this._emit("visibility"); }
    return changed;
  }

  setNodeLocked(id, locked) {
    this.history.checkpoint(locked ? "Lock object" : "Unlock object");
    const changed = this.graph.setLocked(id, locked);
    if (changed) { this._updateGizmo(); this._emit("lock"); }
    return changed;
  }

  setNodeName(id, name) {
    this.history.checkpoint("Rename object", { coalesceKey: `rename:${id}` });
    const changed = this.graph.setName(id, name);
    if (changed) this._emit("rename");
    return changed;
  }

  setNodeProps(id, patch, propertyKey = "properties") {
    this.history.checkpoint("Edit properties", { coalesceKey: `props:${id}:${propertyKey}` });
    const changed = this.graph.setProps(id, patch);
    if (changed) this._emit("props");
    return changed;
  }

  undo() {
    if (!this.history.undo()) return false;
    this.syncProxies();
    this._emit("history");
    return true;
  }

  redo() {
    if (!this.history.redo()) return false;
    this.syncProxies();
    this._emit("history");
    return true;
  }

  clearHistory() { this.history.clear(); }

  // ── AF-CAD-032/033: plan frame, object snap and pipe drafting ─────────────
  /**
   * frame = { toPlan({x,z}) → {x,y}, toWorld({x,y}) → {x,z}, getDesign() → engineering
   * design {fixtures, pipes, geometry, basins, siteSurfaces}, commitPipe(pipe) }.
   */
  setPlanFrame(frame) { this.planFrame = frame || null; }

  /** Metres per screen pixel at the focus distance (snap aperture conversion). */
  _worldPerPx() {
    const cam = this.camera;
    const h = this.canvas?.clientHeight || this.canvas?.height || 800;
    if (cam?.isOrthographicCamera) return Math.abs((cam.top - cam.bottom) / (cam.zoom || 1)) / h;
    const dist = cam?.position && this.focus ? cam.position.distanceTo(this.focus) : 20;
    return (2 * dist * Math.tan(((cam?.fov || 50) * Math.PI) / 360)) / h;
  }

  _osnapContext(excludeIds = []) {
    const f = this.planFrame;
    if (!f?.getDesign) return null;
    const design = f.getDesign() || {};
    return {
      scene: buildSnapScene(design, { exclude: excludeIds }),
      worldPerPx: this._worldPerPx(),
      toPlan: (p) => f.toPlan({ x: p.x, z: p.z }),
      toWorld: (p) => f.toWorld(p),
    };
  }

  /** Start drafting a pipe on the ground plane (same session rules as the 2D designer). */
  beginPipeDraft(settings = {}) {
    const f = this.planFrame;
    if (!f) return null;
    this.drafting = new DraftingSession({
      getDesign: () => f.getDesign?.() || {},
      onCreate: (pipe) => { f.commitPipe?.(pipe); this._emit("structure"); },
      settings,
    });
    this._emit("tool");
    return this.drafting;
  }

  endPipeDraft() { this.drafting?.cancel(); this.drafting = null; this._emit("tool"); }

  draftPointer(world, { shift = false } = {}) {
    if (!this.drafting || !this.planFrame) return null;
    return this.drafting.pointer(this.planFrame.toPlan(world), { worldPerPx: this._worldPerPx(), shift });
  }

  draftClick(world, { shift = false } = {}) {
    if (!this.drafting || !this.planFrame) return null;
    return this.drafting.click(this.planFrame.toPlan(world), { worldPerPx: this._worldPerPx(), shift });
  }

  draftKey(key) {
    if (!this.drafting) return { handled: false };
    if (key === "Escape" && !this.drafting.active) { this.endPipeDraft(); return { handled: true, type: "end" }; }
    return this.drafting.key(key);
  }

  // ── placing points on the scene's surfaces (water flow) ───────────────────
  /**
   * Every left click becomes a point on the surface under the pointer until endSurfacePick().
   * handlers: { onPoint(p, {double, shift}), onMove(p), onKey(key) → true when handled,
   * hoverLevel() → height of the plane the pointer is followed on }.  p = {x, y, z, onSurface}.
   */
  beginSurfacePick(handlers) {
    this.endPipeDraft?.();
    this.surfacePick = handlers || null;
    this._lastPick = null;
    this.graph.clearSelection?.();
    this._repaintAll(); this._updateGizmo();
    this.canvas.style.cursor = this.surfacePick ? "crosshair" : "default";
    this._emit("tool");
  }

  endSurfacePick() {
    if (!this.surfacePick) return;
    this.surfacePick = null;
    this.canvas.style.cursor = "default";
    this._emit("tool");
  }

  /**
   * Where the pointer meets a surface water can lie on (a placed model), else the ground.
   * normal: the way the surface faces there; view: the way to the viewer (both world, unit).
   */
  surfacePoint() {
    const roots = this._viewportSource?.flowSurfaces?.() || [];
    const d = this.raycaster.ray.direction, view = { x: -d.x, y: -d.y, z: -d.z };
    for (const h of this.raycaster.intersectObjects(roots, true)) {
      let o = h.object, seen = true;
      while (o) { if (o.visible === false) { seen = false; break; } o = o.parent; }
      if (!seen || [].concat(h.object.material || []).some((m) => m?.userData?.aquaflowFilm)) continue;
      // The way the surface faces there (world), for what is aimed out of it.
      let normal = { x: 0, y: 1, z: 0 };
      if (h.face?.normal) {
        const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
        if (n.dot(this.raycaster.ray.direction) > 0) n.negate();
        normal = { x: n.x, y: n.y, z: n.z };
      }
      // nodeId: the site model that was hit, so what is put there can go with it (attachments.js).
      return { x: h.point.x, y: h.point.y, z: h.point.z, onSurface: true, normal, view, nodeId: this._modelIdOf(h.object) };
    }
    const g = this.groundPoint(0);
    return g ? { x: g.x, y: 0, z: g.z, onSurface: false, normal: { x: 0, y: 1, z: 0 }, view, nodeId: null } : null;
  }

  /** Id of the site model a drawn object belongs to, or null. */
  _modelIdOf(object) {
    let o = object;
    while (o && !o.userData?.nodeId) o = o.parent;
    const node = o ? this.graph.get(o.userData.nodeId) : null;
    return node?.type === NODE_TYPES.MODEL ? node.id : null;
  }

  /**
   * The site model nearest to a world point, looking along `prefer` first (unit directions, the first
   * that meets a model wins), then level along both axes, up and down: { nodeId, distance } or null.
   */
  nearestModel(point, { rangeM = 6, prefer = [] } = {}) {
    const roots = this._viewportSource?.flowSurfaces?.() || [];
    if (!roots.length || !point) return null;
    const T = this.T, ray = new T.Raycaster(), from = new T.Vector3(point.x, point.y, point.z);
    ray.far = rangeM;
    const cast = (d) => {
      ray.set(from, new T.Vector3(d.x, d.y, d.z).normalize());
      for (const h of ray.intersectObjects(roots, true)) {
        const nodeId = this._modelIdOf(h.object);
        if (nodeId && this.graph.isVisible(nodeId)) return { nodeId, distance: h.distance };
      }
      return null;
    };
    for (const d of prefer) { const hit = d && cast(d); if (hit) return hit; }
    let best = null;
    for (const d of [{ x: 0, y: -1, z: 0 }, { x: 1, y: 0, z: 0 }, { x: -1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 1, z: 0 }]) {
      const hit = cast(d);
      if (hit && (!best || hit.distance < best.distance)) best = hit;
    }
    return best;
  }

  /**
   * Add an object where the designer clicked, at any height (a nozzle on a sculpture).
   * spec: a node spec (fixtureBridge paletteSpec) with position / rotation; groupId: put it in this
   * group, made when it does not exist (the group is what a show pattern is given to).
   */
  placeNode(spec, { groupId = null, groupName = null } = {}) {
    if (!spec) return null;
    this.history.checkpoint(`Add ${spec.name || "object"}`);
    let parentId;
    if (groupId) {
      const existing = this.graph.get(String(groupId));
      parentId = existing?.type === NODE_TYPES.GROUP ? existing.id
        : this.graph.add({ id: existing ? undefined : String(groupId), type: NODE_TYPES.GROUP, name: groupName || String(groupId) }).id;
    }
    const node = this.graph.add({ ...spec, parentId });
    this.syncProxies();
    this._emit("structure");
    return node;
  }

  dispose() {
    const c = this.canvas;
    c.removeEventListener("pointerdown", this._onPointerDown);
    window.removeEventListener("pointermove", this._onPointerMove);
    window.removeEventListener("pointerup", this._onPointerUp);
    c.removeEventListener("wheel", this._onWheel);
    c.removeEventListener("contextmenu", this._onContextMenu);
    window.removeEventListener("keydown", this._onKeyDown);
    for (const m of this.proxies.values()) { m.geometry.dispose(); m.material.dispose(); }
    this.proxies.clear();
    this.gizmo.dispose();
    this.aimGuides.clear();
    this._clearWorkView();
    this.scene.remove(this.root);
  }
}
