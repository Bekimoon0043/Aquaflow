/**
 * AquaFlow CAD layer standard (AF- layers).
 *
 * One layer name for everything AquaFlow can hold, so a drawing made in AutoCAD with
 * these layers imports into AquaFlow item for item, with no mapping step:
 *
 *   AF-BASIN                     closed polyline / circle / ellipse  → basin (pool) outline
 *   AF-BASIN-ISLAND              closed polyline inside a basin      → island (hole)
 *   AF-DEPTH-<ZONE>              closed polyline                     → depth zone (SHALLOW, MEDIUM, DEEP, DISPLAY)
 *   AF-LAND-<SURFACE>            closed polyline or hatch            → land surface (GRASS, PAVING, SOIL, ROCK, SAND, AUDIENCE)
 *   AF-PIPE-<TYPE>[-DN<size>]    open polyline / line / arc          → pipe (SUPPLY, RETURN, DRAIN, CHEMICAL, AIR)
 *   AF-GUIDE                     any line / polyline                 → designer guide line
 *   AF-MEASURE                   2-point line                        → measurement
 *   AF-TEXT                      text / notes                        → drawing underlay only
 *   AF-<CODE>                    block / circle / point              → the family's default item (e.g. AF-NOZ)
 *   AF-<CODE>-<ITEM>             block / circle / point              → that exact catalogue item
 *
 * <ITEM> is the catalogue key in capitals with the family word removed, e.g.
 * nozzle_geyser → AF-NOZ-GEYSER, light_uw_rgb_18w → AF-LGT-UW_RGB_18W. Underscores are kept
 * so the key stays readable; names are matched case-insensitively. Anything after the item
 * name, separated by "-", is a free note (AF-NOZ-GEYSER-RING1 is still nozzle_geyser), and an
 * XREF prefix ("SITE|AF-NOZ-GEYSER") is ignored.
 *
 * The AutoCAD plugin (tools/autocad/AquaFlow.bundle), the layer list (docs/AQUAFLOW-CAD-LAYERS.md,
 * tools/autocad/AquaFlow-Layer-Standard.csv) and the backend table
 * (backend/services/cad/af_layer_standard.py) are generated from this file by
 * frontend/scripts/build-cad-layer-standard.mjs; a test keeps them in step.
 */
import { FIXTURE_LIBRARY } from "../data/fixtureLibrary";
import { LAND_SURFACE_TYPES } from "./siteSurfaces";
import { DEFAULT_DEPTH_ZONES } from "./engineeringProject";

export const AF_LAYER_VERSION = 1;
export const AF_PREFIX = "AF-";

/**
 * Catalogue category → layer code, the recognition type the backend reports, the family word(s)
 * removed from keys to make the layer name, the default item of the family layer and an
 * AutoCAD colour index.
 */
export const AF_FAMILIES = [
  { code: "NOZ", category: "Nozzles", type: "nozzle", strip: ["nozzle_"], defaultKey: "nozzle_geyser", color: 4 },
  { code: "LGT", category: "Lights", type: "light", strip: ["light_"], defaultKey: "light_uw_rgb_18w", color: 2 },
  { code: "LSR", category: "Laser", type: "laser", strip: ["laser_"], defaultKey: "laser_rgb_5w", color: 6 },
  { code: "FIR", category: "Flame", type: "fire", strip: ["flame_"], defaultKey: "effect_flame_single", color: 1 },
  { code: "FX", category: "Effects", type: "equipment", strip: ["effects_", "effect_"], defaultKey: "effects_bubble_generator", color: 30 },
  { code: "FOG", category: "Fog", type: "mist", strip: ["fog_"], defaultKey: "fog_mist_ring_standard", color: 9 },
  { code: "PMP", category: "Pumps", type: "pump", strip: ["pump_"], defaultKey: "pump_submersible_3kw", color: 5 },
  { code: "VLV", category: "Valves", type: "valve", strip: ["valve_"], defaultKey: "valve_solenoid_dn25_24v", color: 3 },
  { code: "MOT", category: "Motion Systems", type: "nozzle", strip: ["motion_systems_", "motion_"], defaultKey: "motion_nozzle_2d_pan_tilt_motor", color: 140 },
  { code: "AIR", category: "Air Systems", type: "equipment", strip: ["air_systems_", "air_"], defaultKey: "air_compressor_2_2kw", color: 151 },
  { code: "SAF", category: "Safety", type: "equipment", strip: ["safety_"], defaultKey: "safety_emergency_stop", color: 10 },
  { code: "CTL", category: "Controls", type: "equipment", strip: ["controls_", "control_"], defaultKey: "control_plc_main_32io", color: 50 },
  { code: "PWR", category: "Power", type: "equipment", strip: ["power_"], defaultKey: "power_supply_24v_20a", color: 40 },
  { code: "ELE", category: "Electrical", type: "equipment", strip: [], defaultKey: "junction_box_ip68", color: 42 },
  { code: "SNS", category: "Sensors", type: "equipment", strip: ["sensor_"], defaultKey: "sensor_water_level", color: 92 },
  { code: "FLT", category: "Filtration", type: "equipment", strip: ["filtration_", "filter_"], defaultKey: "filter_sand_dn650", color: 132 },
  { code: "WTR", category: "Water Treatment", type: "equipment", strip: ["water_treatment_"], defaultKey: "dosing_chlorine_pump", color: 172 },
  { code: "FLO", category: "Floating Fountains", type: "nozzle", strip: ["floating_fountain_"], defaultKey: "floating_fountain_geyser_jet_maxi_oase", color: 122 },
  { code: "PRJ", category: "Projection", type: "equipment", strip: ["projector_"], defaultKey: "projector_water_screen_20k_christie", color: 212 },
  { code: "HYD", category: "Hydraulic Accessories", type: "equipment", strip: [], defaultKey: "pipe_flow_stabiliser_g1_saferain", color: 162 },
  { code: "PYR", category: "Pyro", type: "fire", strip: ["pyro_"], defaultKey: null, color: 240 },
];
const FAMILY_BY_CODE = new Map(AF_FAMILIES.map(f => [f.code, f]));
const FAMILY_BY_CATEGORY = new Map(AF_FAMILIES.map(f => [f.category, f]));

/**
 * Groups of the AutoCAD plugin's item list, in the order they are shown. They only help to find
 * an item: layers and families are not affected. Moving nozzles are split by their axes.
 */
export const AF_PICK_GROUPS = [
  ["NOZ", "Nozzles (fixed)"], ["M1", "Moving nozzles 1D"], ["M2", "Moving nozzles 2D"], ["M3", "Moving nozzles 3D"],
  ["LGT", "Lights"], ["LSR", "Lasers"], ["FIR", "Flame"], ["PYR", "Fireworks and stage effects"], ["FOG", "Fog and mist"],
  ["FX", "Air shooters and effects"], ["FLO", "Floating fountains"], ["PRJ", "Projectors"], ["PMP", "Pumps"], ["VLV", "Valves"],
  ["AIR", "Compressed air"], ["MOT", "Other motion drives"], ["SNS", "Sensors"], ["CTL", "Controls"], ["PWR", "Power supplies"],
  ["ELE", "Electrical"], ["FLT", "Filters"], ["WTR", "Water treatment"], ["HYD", "Hydraulic accessories"], ["SAF", "Safety"],
].map(([code, label]) => ({ code, label }));

/** The list group of an item: its family, or M1 / M2 / M3 for 1D / 2D / 3D motion. */
export function afPickGroup(item) {
  const axes = item.code === "MOT" && /_([123])d_/.exec(item.key);
  return axes ? `M${axes[1]}` : item.code;
}

/** AquaFlow pipe types (PipePropertiesPanel keys) and their layer words. */
export const AF_PIPE_TYPES = [
  { word: "SUPPLY", pipeType: "supply", label: "Supply", color: 5 },
  { word: "RETURN", pipeType: "return_", label: "Return / overflow", color: 4 },
  { word: "DRAIN", pipeType: "drain", label: "Drain", color: 34 },
  { word: "CHEMICAL", pipeType: "chemical", label: "Chemical", color: 6 },
  { word: "AIR", pipeType: "air", label: "Compressed air", color: 8 },
];
export const AF_PIPE_SIZES_DN = [20, 25, 32, 40, 50, 65, 80, 100, 125, 150];
const LAND_COLORS = { grass: 82, paving: 252, soil: 34, rock: 8, sand: 42, audience: 202 };
const DEPTH_COLORS = { shallow: 131, medium: 150, deep: 170, display: 140 };

/** Site / geometry layers (everything that is not a catalogue item). */
export const AF_SITE_LAYERS = [
  { name: "AF-BASIN", kind: "basin", color: 5, draw: "Closed polyline, circle or ellipse", becomes: "Basin (pool) outline. Several basins are allowed." },
  { name: "AF-BASIN-ISLAND", kind: "island", color: 3, draw: "Closed polyline inside a basin", becomes: "Island (a hole in the basin)" },
  ...DEFAULT_DEPTH_ZONES.map(z => ({ name: `AF-DEPTH-${z.zone.toUpperCase()}`, kind: "depth", zone: z.zone, depth: z.depth,
    color: DEPTH_COLORS[z.zone] ?? 150, draw: "Closed polyline inside a basin", becomes: `Depth zone "${z.label}" (${z.depth} m unless the plugin stored another depth)` })),
  ...LAND_SURFACE_TYPES.map(s => ({ name: `AF-LAND-${s.key.toUpperCase()}`, kind: "land", surface: s.key, color: LAND_COLORS[s.key] ?? 8,
    draw: "Closed polyline or hatch", becomes: `Land surface: ${s.label}` })),
  ...AF_PIPE_TYPES.map(p => ({ name: `AF-PIPE-${p.word}`, kind: "pipe", pipeType: p.pipeType, color: p.color,
    draw: "Polyline, line or arc (add -DN<size> for the size, e.g. AF-PIPE-" + p.word + "-DN50)", becomes: `${p.label} pipe` })),
  { name: "AF-GUIDE", kind: "guide", color: 8, draw: "Line, polyline, arc or circle", becomes: "Designer guide line (for arraying fixtures along it)" },
  { name: "AF-MEASURE", kind: "measure", color: 7, draw: "Two-point line", becomes: "Measurement" },
  { name: "AF-TEXT", kind: "text", color: 7, draw: "Text, notes, title block", becomes: "Shown on the drawing underlay only" },
];
const SITE_BY_NAME = new Map(AF_SITE_LAYERS.map(l => [l.name, l]));

/** The layer name of one catalogue item (the family word removed when that stays unique). */
function stripFamilyWord(key, family) {
  for (const word of family.strip) if (key.startsWith(word) && key.length > word.length) return key.slice(word.length);
  return key;
}

function buildItemLayers() {
  const used = new Set([...SITE_BY_NAME.keys(), ...AF_FAMILIES.map(f => AF_PREFIX + f.code)]);
  const items = [];
  // Two passes: stripped names first (library order), then the full key for any clash.
  const pending = [];
  for (const f of FIXTURE_LIBRARY) {
    const family = FAMILY_BY_CATEGORY.get(f.category);
    if (!family) continue;
    const name = `${AF_PREFIX}${family.code}-${stripFamilyWord(f.key, family).toUpperCase()}`;
    if (used.has(name)) { pending.push({ f, family }); continue; }
    used.add(name);
    items.push({ name, key: f.key, code: family.code, category: f.category, label: f.label, type: f.family || "", color: family.color });
  }
  for (const { f, family } of pending) {
    let name = `${AF_PREFIX}${family.code}-${f.key.toUpperCase()}`;
    for (let n = 2; used.has(name); n++) name = `${AF_PREFIX}${family.code}-${f.key.toUpperCase()}_${n}`;
    used.add(name);
    items.push({ name, key: f.key, code: family.code, category: f.category, label: f.label, type: f.family || "", color: family.color });
  }
  return items;
}

/** Every catalogue item with its layer: [{ name, key, code, category, label, color }]. */
export const AF_ITEM_LAYERS = buildItemLayers();
const ITEM_BY_NAME = new Map(AF_ITEM_LAYERS.map(l => [l.name, l]));
const ITEM_BY_KEY = new Map(AF_ITEM_LAYERS.map(l => [l.key, l]));

/** Family layers (AF-NOZ, AF-LGT, …): a symbol here becomes the family's default item. */
export const AF_FAMILY_LAYERS = AF_FAMILIES.map(f => ({
  name: AF_PREFIX + f.code, code: f.code, category: f.category, type: f.type, color: f.color,
  key: f.defaultKey ?? AF_ITEM_LAYERS.find(l => l.code === f.code)?.key ?? null,
}));
const FAMILY_LAYER_BY_NAME = new Map(AF_FAMILY_LAYERS.map(l => [l.name, l]));

/** The AF- layer for a catalogue key (null when the key is not in the catalogue). */
export function afLayerForItem(key) {
  return ITEM_BY_KEY.get(String(key || ""))?.name || null;
}

/** Upper-cased layer name without an XREF prefix ("SITE|AF-NOZ" → "AF-NOZ"). */
export function normalizeAfLayer(layer) {
  const s = String(layer ?? "").trim();
  return s.slice(s.lastIndexOf("|") + 1).trim().toUpperCase();
}

const DN_SUFFIX = /^DN(\d{2,4})$/;

/**
 * What an AF- layer means, or null for any other layer:
 *   { kind: "item", key, code, category, exact: true }        AF-NOZ-GEYSER
 *   { kind: "item", key, code, category, exact: false }       AF-NOZ (family default)
 *   { kind: "basin" | "island" | "guide" | "measure" | "text" }
 *   { kind: "depth", zone, depth }
 *   { kind: "land", surface }
 *   { kind: "pipe", pipeType, dn }                            dn: number | null
 */
export function resolveAfLayer(layer) {
  const name = normalizeAfLayer(layer);
  if (!name.startsWith(AF_PREFIX)) return null;
  const parts = name.split("-");
  // Longest match first, so "AF-NOZ-GEYSER-RING1" is still the geyser item.
  for (let n = parts.length; n >= 2; n--) {
    const head = parts.slice(0, n).join("-");
    const site = SITE_BY_NAME.get(head);
    if (site) {
      const rest = parts.slice(n);
      if (site.kind === "pipe") {
        const dn = rest.map(p => DN_SUFFIX.exec(p)).find(Boolean);
        return { kind: "pipe", pipeType: site.pipeType, dn: dn ? Number(dn[1]) : null };
      }
      if (site.kind === "depth") return { kind: "depth", zone: site.zone, depth: site.depth };
      if (site.kind === "land") return { kind: "land", surface: site.surface };
      if (site.kind === "basin" && rest[0] === "ISLAND") return { kind: "island" };
      return { kind: site.kind };
    }
    const item = ITEM_BY_NAME.get(head);
    if (item) return { kind: "item", key: item.key, code: item.code, category: item.category, exact: true };
    const family = FAMILY_LAYER_BY_NAME.get(head);
    if (family && family.key) return { kind: "item", key: family.key, code: family.code, category: family.category, exact: false };
  }
  return null;
}

/**
 * The catalogue key named by an AF_ITEM block attribute (the key itself, its layer name, or
 * the item's label), or null.
 */
export function resolveAfItemValue(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (ITEM_BY_KEY.has(lower)) return lower;
  const fromLayer = resolveAfLayer(raw);
  if (fromLayer?.kind === "item" && fromLayer.exact) return fromLayer.key;
  const byLabel = AF_ITEM_LAYERS.find(l => String(l.label || "").toLowerCase() === lower);
  return byLabel ? byLabel.key : null;
}

/** AutoCAD attribute tag the plugin's AF_FIXTURE block carries with the catalogue key. */
export const AF_ITEM_ATTRIBUTE = "AF_ITEM";

/**
 * The exact catalogue item for a CAD symbol: specific AF item layer > AF_ITEM attribute >
 * AF family layer. Returns { key, source } or null.
 */
export function afItemForSymbol({ layer, attribs } = {}) {
  const fromLayer = resolveAfLayer(layer);
  if (fromLayer?.kind === "item" && fromLayer.exact) return { key: fromLayer.key, source: `AF layer ${normalizeAfLayer(layer)}` };
  const attr = Object.entries(attribs || {}).find(([k]) => String(k).toUpperCase() === AF_ITEM_ATTRIBUTE);
  const fromAttr = attr ? resolveAfItemValue(attr[1]) : null;
  if (fromAttr) return { key: fromAttr, source: `attribute ${AF_ITEM_ATTRIBUTE}=${attr[1]}` };
  if (fromLayer?.kind === "item") return { key: fromLayer.key, source: `AF family layer ${normalizeAfLayer(layer)} (default item)` };
  return null;
}

/** All AF- layers: site, family and item layers, each { name, group, kind, color, … }. */
export function afLayerStandard() {
  return [
    ...AF_SITE_LAYERS.map(l => ({ ...l, group: "Site and geometry" })),
    ...AF_FAMILY_LAYERS.map(l => ({ ...l, kind: "family", group: "Item families (default item)" })),
    ...AF_ITEM_LAYERS.map(l => ({ ...l, kind: "item", group: l.category })),
  ];
}
