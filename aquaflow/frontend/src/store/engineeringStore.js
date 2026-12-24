/**
 * engineeringStore.js — AquaFlow Engineering ↔ 3D Bridge
 *
 * This is the SINGLE source of truth for all engineering project data.
 *
 * Architecture rule (from spec):
 *   Engineering Design = Master Data Source
 *   3D Preview         = Visualization Layer only
 *
 * The Engineering Designer writes here.
 * The 3D Preview reads from here.
 * Neither owns the other's data.
 */

import { create } from "zustand";
// AF-HUB-003 — pool bounds/center come from the single canonical geometry contract,
// so the 3D-centering shift here and the conversion in useEngineeringSync can't drift.
import { poolBounds as canonicalPoolBounds } from "../engineering/geometryContract";
import {
  DEFAULT_DEPTH_ZONES,
  createDefaultEngineeringProject,
  normalizeEngineeringProject,
  selectEngineeringPipes,
} from "../engineering/engineeringProject";
import { reconcileBasins } from "../engineering/basins";

const DEFAULT_ENGINEERING_LAYERS = [
  { key: "pool_outline", label: "Pool Outline", visible: true, locked: false, color: "#00aaff" },
  { key: "water_surface", label: "Water Surface", visible: true, locked: false, color: "#0044aa" },
  { key: "landscape", label: "Landscape / Land", visible: true, locked: false, color: "#65a30d" },
  { key: "nozzles", label: "Nozzles", visible: true, locked: false, color: "#00ccaa" },
  { key: "lights", label: "Lights", visible: true, locked: false, color: "#ffcc00" },
  { key: "measurements", label: "Measurements", visible: true, locked: false, color: "#ffcc00" },
  { key: "annotations", label: "Annotations", visible: true, locked: false, color: "#ffcc00" },
  { key: "pipework", label: "Pipework", visible: true, locked: false, color: "#ff8800" },
  { key: "equipment", label: "Equipment", visible: true, locked: false, color: "#888888" },
];

const mergeEngineeringLayers = (layers = []) => DEFAULT_ENGINEERING_LAYERS.map((fallback) => ({
  ...fallback,
  ...(layers.find((layer) => layer.key === fallback.key) || {}),
}));

/** Engineering project keys this Studio reads (and their old spellings). Any other key is kept as it is. */
const KNOWN_PROJECT_KEYS = new Set([
  "format", "version", "name", "id", "pool_type", "params", "geometry", "basins", "blank_site", "blankSite", "fixtures", "groups", "site_models", "site_surfaces",
  "cad_underlay", "layers", "measurements", "guide_paths", "water_features", "media_surfaces", "media_library", "led_facades", "ledFacades", "object_tracks", "objectTracks", "depth_zones", "hydraulics",
  "solved_hydraulics", "bom", "manualPipes", "pipes", "exported_at",
  "projectName", "projectId", "poolType", "siteModels", "siteSurfaces", "cadUnderlay", "guidePaths", "waterFeatures", "mediaSurfaces",
  "mediaLibrary", "depthZones", "manual_pipes", "hydraulicSummary", "solvedHydraulics", "bomItems",
]);
export function unknownKeysOf(project) {
  const out = {};
  for (const [k, v] of Object.entries(project || {})) if (!KNOWN_PROJECT_KEYS.has(k) && v !== undefined) out[k] = v;
  return out;
}

const useEngineeringStore = create((set, get) => ({
  // ─── Project metadata ────────────────────────────────────────────────────────
  projectName: "New Pool Project",
  projectId:   null,
  lastUpdated:  null,
  loadRevision: 0,

  // ─── Pool geometry ───────────────────────────────────────────────────────────
  // geometry: { type, points?, center?, radius?, rx?, ry?, closed? }
  geometry: null,

  // AF-NEXT-010: all basins (engineering/basins.js). basins[0] === geometry (legacy view).
  basins: [],

  // A blank site shows only what was drawn or placed (engineering.blank_site): no stand-in pool,
  // demo jets or surroundings. True for new projects; false for files saved before the key existed.
  blankSite: true,

  // poolType: "rectangular" | "circular" | "elliptical" | "lshape" |
  //           "freeform" | "false_lake" | "false_river"
  poolType: "rectangular",

  // params: { width, length, radius, depth, siteOrigin? }
  // siteOrigin (new projects): engineering coordinates are world coordinates, see geometryContract.js.
  params: { width: 12, length: 8, radius: 6, depth: 0.8, siteOrigin: true },

  // ─── Depth zones ─────────────────────────────────────────────────────────────
  depthZones: DEFAULT_DEPTH_ZONES.map((zone) => ({ ...zone, points: [] })),

  // ─── Fixtures ────────────────────────────────────────────────────────────────
  // Each fixture: { id, type, label, x, y, z, rotation, zone, engineering:{}, symbol:{} }
  // Symbol metadata automatically derived from type via getEngineeringSymbol()
  fixtures: [],

  // AF-CAD-034: fixture groups stored as ID lists ({ id, uuid, owner, name, members: [entityKey] }).
  groups: [],

  // Editable venue content placed in the 3D workspace (people, trees, buildings, GLB).
  siteModels: [],

  // Editable site-plan polygons (grass, paving, soil, rock and sand).
  siteSurfaces: [],

  // AF-CAD-011: locked CAD underlay (plan-frame reference drawing, engineering/cadUnderlay.js).
  // Kept out of the designer's undo snapshots; persisted as `cad_underlay` in .aqua.
  cadUnderlay: null,

  // ─── Layers ──────────────────────────────────────────────────────────────────
  // Each layer: { key, label, visible, locked, color }
  layers: DEFAULT_ENGINEERING_LAYERS.map((layer) => ({ ...layer })),

  // ─── Hydraulic results (from hydraulic engine) ───────────────────────────────
  hydraulicSummary: {
    totalFlowM3Hr:       0,
    recommendedPipeMm:   50,
    totalDynamicHeadM:   0,
    recommendedPumpKw:   0,
    totalWatts:          0,
  },
  solvedHydraulics: null,

  // ─── BOM (from BOM engine) ───────────────────────────────────────────────────
    bomItems: [],

  // Manual pipe drawings (from usePipeDrawing)
manualPipes: [],
pipes: [],

  // ─── Measurements ────────────────────────────────────────────────────────────
  measurements: [],
  // Guide lines drawn only as paths for fixture arrays.
  guidePaths: [],

  // Rivers, falls and water films over walls (engineering.water_features).
  waterFeatures: [],

  // LED screens on buildings (engineering.media_surfaces, engineering/mediaSurfaces.js) and the photos and
  // videos the project shows (engineering.media_library, components/preview/mediaLibrary.js).
  mediaSurfaces: [],
  mediaLibrary: [],

  // LED building facades: pixel strips and grids, their cues and patch (engineering.led_facades, engineering/ledFacade.js).
  ledFacades: [],

  // Movement of placed objects: { [scene node id]: { keys, alongPath, turnDeg } } (engineering.object_tracks,
  // components/preview/animation/objectTrack.js).
  objectTracks: {},

  // Keys of a loaded project this Studio does not know (written by a newer Studio): written back unchanged
  // on save, so opening and saving a project here never drops what a newer version added.
  unknownProjectKeys: {},

  // ─── Actions ─────────────────────────────────────────────────────────────────

  /**
   * Called by Engineering Designer whenever ANYTHING changes.
   * Accepts a partial update — only provided keys are merged.
   */
  updateEngineering: (patch) => {
    set(state => {
      const next = { ...state, ...patch, lastUpdated: Date.now() };
      // The site-origin rule (params.siteOrigin) belongs to the project, not to a pool's sizes: whatever
      // rebuilds `params` (the designer, a pool type change, an undo) can neither drop it nor invent it.
      // Only a project load or setSiteOrigin() changes it.
      if (patch && "params" in patch) {
        const on = state.params?.siteOrigin === true;
        if (on !== (next.params?.siteOrigin === true)) {
          next.params = { ...(next.params || {}) };
          if (on) next.params.siteOrigin = true; else delete next.params.siteOrigin;
        }
      }
      // A writer that is not multi-basin aware may patch `geometry` alone: keep basins[0]
      // in step (geometry wins for the primary basin; other basins are untouched).
      // Depth zones are re-scoped onto their basins whenever either side changes.
      if (patch && ("geometry" in patch || "depthZones" in patch || "basins" in patch)) {
        const source = "basins" in patch ? patch.basins : state.basins;
        next.basins = next.geometry
          ? reconcileBasins({ basins: source, geometry: next.geometry, poolType: next.poolType, params: next.params,
            depthZones: next.depthZones })
          : ("basins" in patch ? reconcileBasins({ basins: source, depthZones: next.depthZones }) : []);
      }
      return next;
    });
  },

  /**
   * Full project load — replaces entire state.
   */
    loadProject: (project) => {
    const normalized = normalizeEngineeringProject(project);
    const projectPipes = selectEngineeringPipes(normalized);
    set({
      projectName:       normalized.name,
      projectId:         normalized.id,
      geometry:          normalized.geometry || null,
      basins:            normalized.basins || [],
      blankSite:         normalized.blank_site === true,
      poolType:          normalized.pool_type,
      params:            normalized.params,
      fixtures:          normalized.fixtures,
      groups:            normalized.groups,
      siteModels:        normalized.site_models,
      siteSurfaces:      normalized.site_surfaces,
      cadUnderlay:       normalized.cad_underlay,
      layers:            mergeEngineeringLayers(normalized.layers),
      measurements:      normalized.measurements,
      guidePaths:        normalized.guide_paths || [],
      waterFeatures:     normalized.water_features || [],
      mediaSurfaces:     normalized.media_surfaces || [],
      mediaLibrary:      normalized.media_library || [],
      ledFacades:        normalized.led_facades || [],
      objectTracks:      normalized.object_tracks || {},
      unknownProjectKeys: unknownKeysOf(normalized),
      depthZones:        normalized.depth_zones,
      hydraulicSummary:  normalized.hydraulics || get().hydraulicSummary,
      solvedHydraulics:   normalized.solved_hydraulics,
      bomItems:          normalized.bom,
      manualPipes:       projectPipes,
      pipes:             projectPipes,
      lastUpdated:       Date.now(),
      loadRevision:      get().loadRevision + 1,
    });
  },

  resetProject: () => {
    const project = createDefaultEngineeringProject();
    get().loadProject(project);
  },

  /**
   * Switch the project's frame rule: on = engineering coordinates are world coordinates
   * (geometryContract.js). Stored coordinates are not converted here.
   */
  setSiteOrigin: (on) => {
    set(state => {
      const params = { ...(state.params || {}) };
      if (on === true) params.siteOrigin = true; else delete params.siteOrigin;
      return { params, lastUpdated: Date.now() };
    });
  },

  /**
   * Returns the full project payload — used for export/save.
   */
    getProjectPayload: () => {
    const s = get();
    return {
      ...(s.unknownProjectKeys || {}),
      format:      "AquaFlowPoolGeometry",
      version:     "0.11A",
      name:        s.projectName,
      id:          s.projectId,
      pool_type:   s.poolType,
      params:      s.params,
      geometry:    s.geometry,
      blank_site:  s.blankSite === true,
      basins:      s.geometry
        ? reconcileBasins({ basins: s.basins, geometry: s.geometry, poolType: s.poolType, params: s.params, depthZones: s.depthZones })
        : [],
      fixtures:    s.fixtures,
      groups:      s.groups,
      site_models: s.siteModels,
      site_surfaces: s.siteSurfaces,
      cad_underlay: s.cadUnderlay,
      layers:      s.layers,
      measurements:s.measurements,
      guide_paths: s.guidePaths || [],
      water_features: s.waterFeatures || [],
      media_surfaces: s.mediaSurfaces || [],
      media_library: s.mediaLibrary || [],
      // Written only when the project has a facade: a project without one saves exactly as before.
      ...(Array.isArray(s.ledFacades) && s.ledFacades.length ? { led_facades: s.ledFacades } : {}),
      // Written only when an object is animated: a project without movement saves exactly as before.
      ...(s.objectTracks && Object.keys(s.objectTracks).length ? { object_tracks: s.objectTracks } : {}),
      depth_zones: s.depthZones,
      hydraulics:  s.hydraulicSummary,
      solved_hydraulics: s.solvedHydraulics,
      bom:         s.bomItems,
      manualPipes: s.manualPipes,
      pipes:       s.pipes,
      exported_at: new Date().toISOString(),
    };
  },

  /**
   * Returns fixtures filtered by layer visibility.
   */
  getVisibleFixtures: () => {
    const { fixtures, layers } = get();
    const layerVisible = (key) => layers.find(l => l.key === key)?.visible !== false;
    return fixtures.filter(f => {
      if (f.type?.startsWith("light"))  return layerVisible("lights");
      if (f.type?.startsWith("nozzle")) return layerVisible("nozzles");
      return true;
    });
  },

  /**
   * Returns pool bounds in world coordinates.
   */
  getPoolBounds: () => {
    // AF-HUB-003 — delegate to the single canonical geometry contract. Returns null
    // only when there is no geometry AND no usable params (preserves prior callers
    // that treat null as "no pool yet").
    const { geometry, params, poolType } = get();
    if (!geometry) return null;  // no pool drawn yet — preserve prior "no bounds" contract
    return canonicalPoolBounds(geometry, params, poolType);
  },
}));

export default useEngineeringStore;
