/**
 * fixtureTypeMap.js — Engineering fixture type → 3D nozzle behavior
 *
 * Maps every engineering fixture type string to:
 *  - NOZZLE_TYPE for the 3D particle system
 *  - tilt angles (for arch, fan jets)
 *  - visual scale modifier
 *  - water color
 *  - whether it's a light (not a water nozzle)
 */
import { DESIGN_HEIGHT_RANGE_M } from "../components/preview/jetPhysics.js";
import { REFERENCE_PREVIEW_3D } from "../data/fixtureReferenceProducts.js";
import { aimOf, mountHeightOf, isSteelFrameType } from "../components/preview/elevatedNozzles.js";
import { aimedEngineering } from "../engineering/jetAim.js";
import { parseFraming, framingForRenderer } from "../components/preview/lightFraming.js";
import { lightSpecOf } from "../engineering/lightDesign.js";

export const NOZZLE_3D = {
  JET_1D:     "jet_1d",
  JET_2D:     "jet_2d",
  JET_3D:     "jet_3d",
  GEYSER:     "geyser",
  ARCH:       "arch",
  LAMINAR:    "laminar",
  MIST:       "mist",
  CASCADE:    "cascade",
  RING:       "ring",
    PIROUETTE:  "pirouette",
  FAN:        "fan_jet",
  MOTION_1D:  "motion_1d",
  MOTION_2D:  "motion_2d",
  MOTION_3D:  "motion_3d",
  FLAME:      "flame",
  LASER:      "laser",
  SCREEN:     "screen",
  SPHERE:     "sphere",   // crystal ball / dandelion / water sphere
};

/**
 * Master mapping table.
 * Key = fixture type string from Engineering Designer
 * Value = 3D rendering config
 */
const FIXTURE_MAP = {
  // ─── Straight / vertical jets ─────────────────────────────────────────────
  "straight_jet_dn25":    { nozzleType: NOZZLE_3D.JET_3D,    tiltX:0,  tiltZ:0,  scale:1.0, color:"#88ccff", heightMult:1.0 },
  "straight_jet_dn32":    { nozzleType: NOZZLE_3D.JET_3D,    tiltX:0,  tiltZ:0,  scale:1.2, color:"#88ccff", heightMult:1.2 },
  "straight_jet_dn50":    { nozzleType: NOZZLE_3D.JET_3D,    tiltX:0,  tiltZ:0,  scale:1.5, color:"#88ccff", heightMult:1.4 },
  "nozzle_jet":           { nozzleType: NOZZLE_3D.JET_3D,    tiltX:0,  tiltZ:0,  scale:1.0, color:"#88ccff", heightMult:1.0 },
  "nozzle_jet_3d":        { nozzleType: NOZZLE_3D.JET_3D,    tiltX:10, tiltZ:0,  scale:1.0, color:"#88ccff", heightMult:1.0 },
  "jet_3d":               { nozzleType: NOZZLE_3D.JET_3D,    tiltX:10, tiltZ:0,  scale:1.0, color:"#88ccff", heightMult:1.0 },
  "jet_1d":               { nozzleType: NOZZLE_3D.JET_1D,    tiltX:0,  tiltZ:0,  scale:0.8, color:"#88ccff", heightMult:0.9 },
  "jet_2d":               { nozzleType: NOZZLE_3D.JET_2D,    tiltX:5,  tiltZ:0,  scale:0.9, color:"#88ccff", heightMult:0.95 },

  // ─── Geyser / turbulent vertical ─────────────────────────────────────────
  "geyser":               { nozzleType: NOZZLE_3D.GEYSER,    tiltX:0,  tiltZ:0,  scale:1.4, color:"#66aaff", heightMult:1.5 },
  "nozzle_geyser":        { nozzleType: NOZZLE_3D.GEYSER,    tiltX:0,  tiltZ:0,  scale:1.4, color:"#66aaff", heightMult:1.5 },
  "compressed_air_burst": { nozzleType: NOZZLE_3D.GEYSER,    tiltX:0,  tiltZ:0,  scale:1.8, color:"#aaddff", heightMult:2.0 },
  "air_burst":            { nozzleType: NOZZLE_3D.GEYSER,    tiltX:0,  tiltZ:0,  scale:1.8, color:"#aaddff", heightMult:2.0 },

  // ─── Laminar / smooth arc ─────────────────────────────────────────────────
  "laminar_jet":          { nozzleType: NOZZLE_3D.LAMINAR,   tiltX:0,  tiltZ:0,  scale:0.6, color:"#00ffcc", heightMult:1.3 },
  "laminar":              { nozzleType: NOZZLE_3D.LAMINAR,   tiltX:0,  tiltZ:0,  scale:0.6, color:"#00ffcc", heightMult:1.3 },
  "nozzle_laminar":       { nozzleType: NOZZLE_3D.LAMINAR,   tiltX:0,  tiltZ:0,  scale:0.6, color:"#00ffcc", heightMult:1.3 },

  // ─── Arch jets ────────────────────────────────────────────────────────────
  "arch_jet":             { nozzleType: NOZZLE_3D.ARCH,      tiltX:35, tiltZ:0,  scale:0.9, color:"#88ccff", heightMult:1.0 },
  "nozzle_arch":          { nozzleType: NOZZLE_3D.ARCH,      tiltX:35, tiltZ:0,  scale:0.9, color:"#88ccff", heightMult:1.0 },
  "arch":                 { nozzleType: NOZZLE_3D.ARCH,      tiltX:35, tiltZ:0,  scale:0.9, color:"#88ccff", heightMult:1.0 },

  // ─── Fan jets ─────────────────────────────────────────────────────────────
  "fan_jet":              { nozzleType: NOZZLE_3D.FAN,       tiltX:15, tiltZ:0,  scale:1.1, color:"#99ccff", heightMult:0.9 },
  "nozzle_fan":           { nozzleType: NOZZLE_3D.FAN,       tiltX:15, tiltZ:0,  scale:1.1, color:"#99ccff", heightMult:0.9 },
  "fan":                  { nozzleType: NOZZLE_3D.FAN,       tiltX:15, tiltZ:0,  scale:1.1, color:"#99ccff", heightMult:0.9 },

  // ─── Mist / fog nozzles ───────────────────────────────────────────────────
  "mist":                 { nozzleType: NOZZLE_3D.MIST,      tiltX:0,  tiltZ:0,  scale:1.2, color:"#cceeFF", heightMult:0.5 },
  "nozzle_mist":          { nozzleType: NOZZLE_3D.MIST,      tiltX:0,  tiltZ:0,  scale:1.2, color:"#cceeFF", heightMult:0.5 },
  "fog_nozzle":           { nozzleType: NOZZLE_3D.MIST,      tiltX:0,  tiltZ:0,  scale:1.5, color:"#ddeeff", heightMult:0.4 },

  // ─── Cascade / waterfall ─────────────────────────────────────────────────
  "cascade":              { nozzleType: NOZZLE_3D.CASCADE,   tiltX:85, tiltZ:0,  scale:1.0, color:"#aaccff", heightMult:0.6 },
  "nozzle_cascade":       { nozzleType: NOZZLE_3D.CASCADE,   tiltX:85, tiltZ:0,  scale:1.0, color:"#aaccff", heightMult:0.6 },
  "waterfall":            { nozzleType: NOZZLE_3D.CASCADE,   tiltX:85, tiltZ:0,  scale:1.3, color:"#aaccff", heightMult:0.5 },

  // ─── Ring jets ────────────────────────────────────────────────────────────
  "ring":                 { nozzleType: NOZZLE_3D.RING,      tiltX:45, tiltZ:0,  scale:0.8, color:"#88ccff", heightMult:0.8 },
  "nozzle_ring":          { nozzleType: NOZZLE_3D.RING,      tiltX:45, tiltZ:0,  scale:0.8, color:"#88ccff", heightMult:0.8 },

  // ─── Crystal ball / dandelion / water sphere ───────────────────────────────
  "sphere":               { nozzleType: NOZZLE_3D.SPHERE,    tiltX:0,  tiltZ:0,  scale:1.0, color:"#bfe6ff", heightMult:1.0 },
  "sphere_jet":           { nozzleType: NOZZLE_3D.SPHERE,    tiltX:0,  tiltZ:0,  scale:1.0, color:"#bfe6ff", heightMult:1.0 },
  "nozzle_sphere":        { nozzleType: NOZZLE_3D.SPHERE,    tiltX:0,  tiltZ:0,  scale:1.0, color:"#bfe6ff", heightMult:1.0 },
  "water_sphere":         { nozzleType: NOZZLE_3D.SPHERE,    tiltX:0,  tiltZ:0,  scale:1.0, color:"#bfe6ff", heightMult:1.0 },
  "nozzle_dandelion":     { nozzleType: NOZZLE_3D.SPHERE,    tiltX:0,  tiltZ:0,  scale:1.0, color:"#bfe6ff", heightMult:1.0 },

  // ─── Pirouette / rotating ─────────────────────────────────────────────────
  "pirouette":            { nozzleType: NOZZLE_3D.PIROUETTE, tiltX:20, tiltZ:0,  scale:1.0, color:"#88ccff", heightMult:1.0 },
  "nozzle_pirouette":     { nozzleType: NOZZLE_3D.PIROUETTE, tiltX:20, tiltZ:0,  scale:1.0, color:"#88ccff", heightMult:1.0 },
    "rotating_jet":         { nozzleType: NOZZLE_3D.PIROUETTE, tiltX:20, tiltZ:0,  scale:1.0, color:"#88ccff", heightMult:1.0 },

    // ─── Motion nozzles (1D tilt / 2D pan-tilt / 3D robotic) ──────────────────
  "motion_1d":                           { nozzleType: NOZZLE_3D.MOTION_1D, tiltX:0,  tiltZ:0,  scale:0.9, color:"#88ccff", heightMult:0.95 },
  "motion_2d":                           { nozzleType: NOZZLE_3D.MOTION_2D, tiltX:5,  tiltZ:0,  scale:1.0, color:"#88ccff", heightMult:1.0 },
  "motion_3d":                           { nozzleType: NOZZLE_3D.MOTION_3D, tiltX:8,  tiltZ:0,  scale:1.1, color:"#88ccff", heightMult:1.05 },
  "motion_nozzle_1d":                    { nozzleType: NOZZLE_3D.MOTION_1D, tiltX:0,  tiltZ:0,  scale:0.9, color:"#88ccff", heightMult:0.95 },
  "motion_nozzle_2d":                    { nozzleType: NOZZLE_3D.MOTION_2D, tiltX:5,  tiltZ:0,  scale:1.0, color:"#88ccff", heightMult:1.0 },
  "motion_nozzle_3d":                    { nozzleType: NOZZLE_3D.MOTION_3D, tiltX:8,  tiltZ:0,  scale:1.1, color:"#88ccff", heightMult:1.05 },
  "motion_nozzle_1d_tilt_motor":         { nozzleType: NOZZLE_3D.MOTION_1D, tiltX:0,  tiltZ:0,  scale:0.9, color:"#88ccff", heightMult:0.95 },
  "motion_nozzle_2d_pan_tilt":           { nozzleType: NOZZLE_3D.MOTION_2D, tiltX:5,  tiltZ:0,  scale:1.0, color:"#88ccff", heightMult:1.0 },
  "motion_nozzle_2d_pan_tilt_motor":     { nozzleType: NOZZLE_3D.MOTION_2D, tiltX:5,  tiltZ:0,  scale:1.0, color:"#88ccff", heightMult:1.0 },
  "motion_nozzle_3d_robotic":            { nozzleType: NOZZLE_3D.MOTION_3D, tiltX:8,  tiltZ:0,  scale:1.1, color:"#88ccff", heightMult:1.05 },
  "robotic_nozzle":                      { nozzleType: NOZZLE_3D.MOTION_3D, tiltX:8,  tiltZ:0,  scale:1.1, color:"#88ccff", heightMult:1.05 },

  // ─── Lights (rendered as light sources, not water) ────────────────────────
  "light_uw":             { isLight:true, lightType:"point",    color:"#0066ff", intensity:4.0 },
  "light_spot":           { isLight:true, lightType:"spot",     color:"#ffcc00", intensity:5.0 },
  "light_moving":         { isLight:true, lightType:"moving",   color:"#ff00ff", intensity:6.0 },
  "underwater_light":     { isLight:true, lightType:"point",    color:"#0066ff", intensity:4.0 },
  "spotlight":            { isLight:true, lightType:"spot",     color:"#ffcc00", intensity:5.0 },
  "rgb_light":            { isLight:true, lightType:"point",    color:"#ffffff", intensity:3.5 },
    "nozzle_light":         { isLight:true, lightType:"point",    color:"#0088ff", intensity:4.0 },

  // ─── Explicit fixtureLibrary key mappings ─────────────────────────────────
  "nozzle_straight_dn15":        { nozzleType: NOZZLE_3D.JET_1D,    tiltX:0,  tiltZ:0,  scale:0.7, color:"#88ccff", heightMult:0.7 },
  "nozzle_straight_dn40":        { nozzleType: NOZZLE_3D.JET_3D,    tiltX:0,  tiltZ:0,  scale:1.3, color:"#88ccff", heightMult:1.3 },
  "nozzle_foam_dn40":            { nozzleType: NOZZLE_3D.GEYSER,    tiltX:0,  tiltZ:0,  scale:1.6, color:"#aaddff", heightMult:1.3 },
  "nozzle_jumping_jet":          { nozzleType: NOZZLE_3D.LAMINAR,   tiltX:0,  tiltZ:0,  scale:0.7, color:"#00ffee", heightMult:1.5 },
  "nozzle_volcano":              { nozzleType: NOZZLE_3D.GEYSER,    tiltX:0,  tiltZ:0,  scale:2.0, color:"#ffaa55", heightMult:2.5 },
  "nozzle_fan_small":            { nozzleType: NOZZLE_3D.FAN,       tiltX:10, tiltZ:0,  scale:0.8, color:"#99ccff", heightMult:0.7 },
  "nozzle_fan_medium":           { nozzleType: NOZZLE_3D.FAN,       tiltX:15, tiltZ:0,  scale:1.0, color:"#99ccff", heightMult:0.9 },
  "nozzle_fan_large":            { nozzleType: NOZZLE_3D.FAN,       tiltX:20, tiltZ:0,  scale:1.3, color:"#99ccff", heightMult:1.1 },
  "nozzle_arch_small":           { nozzleType: NOZZLE_3D.ARCH,      tiltX:25, tiltZ:0,  scale:0.7, color:"#88ccff", heightMult:0.8 },
  "nozzle_arch_medium":          { nozzleType: NOZZLE_3D.ARCH,      tiltX:35, tiltZ:0,  scale:0.9, color:"#88ccff", heightMult:1.0 },
  "nozzle_arch_large":           { nozzleType: NOZZLE_3D.ARCH,      tiltX:45, tiltZ:0,  scale:1.1, color:"#88ccff", heightMult:1.2 },
  "nozzle_mist_ring":            { nozzleType: NOZZLE_3D.MIST,      tiltX:0,  tiltZ:0,  scale:1.0, color:"#cceeFF", heightMult:0.4 },
  "nozzle_fog_highpressure":     { nozzleType: NOZZLE_3D.MIST,      tiltX:0,  tiltZ:0,  scale:1.8, color:"#e8f4ff", heightMult:0.3 },
  "nozzle_water_screen":         { nozzleType: NOZZLE_3D.SCREEN,    tiltX:0,  tiltZ:0,  scale:1.8, color:"#bbddff", heightMult:1.2 },
  "light_uw_white_18w":          { isLight:true, lightType:"point",  color:"#ffffee", intensity:2.5 },
  "light_uw_rgb_18w":            { isLight:true, lightType:"point",  color:"#ffffff", intensity:2.5 },
  "light_uw_rgb_36w":            { isLight:true, lightType:"point",  color:"#ffffff", intensity:3.5 },
  "light_uw_rgb_54w":            { isLight:true, lightType:"point",  color:"#ffffff", intensity:4.5 },
  "light_spot_50w":              { isLight:true, lightType:"spot",   color:"#ffeeaa", intensity:4.0 },
  "light_spot_100w":             { isLight:true, lightType:"spot",   color:"#ffee88", intensity:6.0 },
  "light_moving_head_150w":      { isLight:true, lightType:"moving", color:"#ff99ff", intensity:5.0 },
  "light_moving_head_350w":      { isLight:true, lightType:"moving", color:"#ff66ff", intensity:7.0 },
  "light_projector_framing_5200lm": { isLight:true, lightType:"spot", color:"#44ff66", intensity:6.0 },
  "light_video_projector_20k":   { isLight:true, lightType:"spot",   color:"#ffffff", intensity:6.0 },
  "laser_rgb_5w":                { isLight:true, lightType:"laser",  color:"#ff00ff", intensity:3.0 },
  "laser_rgb_20w":               { isLight:true, lightType:"laser",  color:"#ff00cc", intensity:5.0 },
  "motion_nozzle_2d_pan_tilt_motor": { nozzleType: NOZZLE_3D.MOTION_2D, tiltX:5, tiltZ:0, scale:1.0, color:"#88ccff", heightMult:1.0 },
  "motion_nozzle_3d_robotic_module": { nozzleType: NOZZLE_3D.MOTION_3D, tiltX:8, tiltZ:0, scale:1.1, color:"#88ccff", heightMult:1.05 },

  // ─── Flame effects ─────────────────────────────────────────────────
  "flame":                { nozzleType: NOZZLE_3D.FLAME, tiltX:0, tiltZ:0, scale:1.2, color:"#ff6622", heightMult:0.7 },
  "effect_flame":         { nozzleType: NOZZLE_3D.FLAME, tiltX:0, tiltZ:0, scale:1.0, color:"#ff6622", heightMult:0.6 },
// ─── Cascade / waterfall nozzles ─────────────────────────────────────────
  "nozzle_cascade_weir":     { nozzleType: NOZZLE_3D.CASCADE, tiltX:85, tiltZ:0, scale:1.2, color:"#aaccff", heightMult:0.7 },
  "nozzle_cascade_curtain":  { nozzleType: NOZZLE_3D.CASCADE, tiltX:88, tiltZ:0, scale:1.6, color:"#aaccff", heightMult:0.6 },
};

/**
 * Resolve a fixture type string to its 3D config.
 * Falls back to a sensible default if type is unknown.
 */
export function resolveFixtureType(typeString) {
  if (!typeString) return getDefault();
  const key = typeString.toLowerCase().trim();
  if (FIXTURE_MAP[key]) return FIXTURE_MAP[key];
  // Catalogue products declare how they draw ("pirouette", "ring", or "like:<map key>").
  const hint = REFERENCE_PREVIEW_3D[key];
  if (hint) {
    const like = hint.startsWith("like:") ? hint.slice(5) : hint;
    return FIXTURE_MAP[like] || { ...getDefault(), nozzleType: like };
  }
  // Fuzzy match
  if ((key.includes("sphere") && !key.includes("hemisphere")) || key.includes("dandelion") || key.includes("crystal_ball")) {
    return FIXTURE_MAP["sphere"];
  }
  if (key.includes("geyser"))   return FIXTURE_MAP["geyser"];
  if (key.includes("laminar"))  return FIXTURE_MAP["laminar_jet"];
  if (key.includes("arch"))     return FIXTURE_MAP["arch_jet"];
  if (key.includes("fan"))      return FIXTURE_MAP["fan_jet"];
  if (key.includes("mist") && !key.startsWith("pump_"))     return FIXTURE_MAP["mist"];
  if (key.includes("cascade"))  return FIXTURE_MAP["cascade"];
  if (key.includes("light"))    return FIXTURE_MAP["light_uw"];
  if (key.includes("ring"))     return FIXTURE_MAP["ring"];
  if (key.includes("fog"))      return FIXTURE_MAP["fog_nozzle"];
  if (key.includes("water_screen")) return FIXTURE_MAP["nozzle_water_screen"];  // upward SCREEN sheet
  if (key.includes("cascade_weir") || key.includes("cascade_curtain")) return FIXTURE_MAP["nozzle_cascade_weir"];
  if (key.includes("volcano"))  return FIXTURE_MAP["nozzle_volcano"];
  if (key.includes("foam"))     return FIXTURE_MAP["nozzle_foam_dn40"];
  if (key.includes("jumping"))  return FIXTURE_MAP["nozzle_jumping_jet"];
  if (key.includes("motion_1d") || key.includes("tilt_motor"))  return FIXTURE_MAP["motion_1d"];
  if (key.includes("motion_2d") || key.includes("pan_tilt"))    return FIXTURE_MAP["motion_2d"];
  if (key.includes("motion_3d") || key.includes("robotic"))     return FIXTURE_MAP["motion_3d"];
  if (key.includes("laser"))    return FIXTURE_MAP["laser_rgb_5w"];
  // Flame / fire effects
  if (key.includes("flame") || key.includes("fire")) return FIXTURE_MAP["flame"];
  // Air burst / compressed air → explosive geyser
  if (key.includes("air_burst") || key.includes("compressed")) return FIXTURE_MAP["compressed_air_burst"];
  // Straight jets by bore size
  if (key.includes("straight")) {
    if (key.includes("dn15") || key.includes("dn10")) return FIXTURE_MAP["jet_1d"];
    if (key.includes("dn40") || key.includes("dn50")) return FIXTURE_MAP["straight_jet_dn50"];
    return FIXTURE_MAP["straight_jet_dn25"];
  }
  return getDefault();
}

function getDefault() {
  return { nozzleType: NOZZLE_3D.JET_3D, tiltX:0, tiltZ:0, scale:1.0, color:"#88ccff", heightMult:1.0 };
}

/**
 * fixturePlanCoords(fixture) → { x, z }
 *
 * CANONICAL AXIS CONVENTION — single source of truth for the whole app:
 *   Engineering / plan space : (x, y)            — y is the depth axis
 *   3D / world space         : (x, height, z)    — z is the depth axis (z === engineering y)
 *   Nozzle Map (top view)    : (x, y)            — its y is the depth axis (=== engineering y)
 *
 * Every consumer (3D scene, Pattern Designer groups, Nozzle Map) MUST derive the
 * depth coordinate through this helper so the 2D top view and the 3D view can never
 * disagree. Do NOT re-introduce ad-hoc `?? fixture.z ??` fallbacks: `z` is a *derived*
 * world coordinate, so reading it back as a source re-introduces drift between views.
 * Uses `??` (not `||`) so an explicit 0 coordinate is respected.
 */
export function fixturePlanCoords(fixture) {
  const f = fixture || {};
  const x = f.x ?? f.position?.x ?? 0;
  const z = f.y ?? f.position?.y ?? 0; // engineering Y → plan / 3D depth axis
  return { x, z };
}

/** Light-config fields for engineering.framing: `framing` (renderer form) and `framingIssues`. */
function framingFieldsOf(raw, planX, planY) {
  if (raw == null) return {};
  const parsed = parseFraming(raw);
  const fr = framingForRenderer(raw, planX, planY);
  return {
    ...(fr ? { framing: fr } : {}),
    ...(parsed?.invalid?.length ? { framingIssues: parsed.invalid } : {}),
  };
}

/**
 * The scene light record of a light fixture at world/plan position (planX, planZ): the one
 * mapping both the synced view (fixturesToNozzleConfigs) and the 3D editor (graphToLights) use.
 * `spec` carries the lighting-design numbers (engineering/lightDesign.js lightSpecOf): lumens,
 * beams, softness, dimmer, length, roll; aimDeg/aimAzimuthDeg the raw aim.
 */
export function lightConfigOf(f, planX, planZ, map = resolveFixtureType(f.type)) {
  return {
    id:        f.id,
    x:         planX,
    y:         0,
    z:         planZ, // Engineering uses Y for depth-axis, 3D uses Z (see fixturePlanCoords)
    // Use fixture-configured color if set, else fall back to library default
    color:     f.color || f.params?.color || f.engineering?.color || map.color,
    intensity: (f.engineering?.wattage ? f.engineering.wattage / 18.0 : map.intensity),
    radius:    f.engineering?.beamRadiusM || 4.5,
    lightType: map.lightType,
    // Elevated / aimed light (engineering.mountHeightM, aimDeg, aimAzimuthDeg).
    ...(mountHeightOf(f) > 0 ? { mountHeightM: mountHeightOf(f) } : {}),
    ...(aimOf(f) ? { aimDir: aimOf(f).dir } : {}),
    // An aimed light's real beam (beamAngleDeg) and the nozzle it is paired with: a
    // spot aimed at a jet's top lights only the band its beam hits (jetLook.js).
    ...(aimOf(f) && Number(f.engineering?.beamAngleDeg) > 0 ? { beamAngleDeg: Number(f.engineering.beamAngleDeg) } : {}),
    ...(aimOf(f) ? { aimDeg: aimOf(f).aimDeg } : {}),
    ...((f.engineering?.pairedNozzleId || f.pairedNozzleId) ? { pairedNozzleId: f.engineering?.pairedNozzleId || f.pairedNozzleId } : {}),
    // Photometry for the real-world preview (realWorldLook.js): flux and data provenance.
    ...(Number(f.engineering?.wattage) > 0 ? { wattage: Number(f.engineering.wattage) } : {}),
    ...(Number(f.engineering?.lumens) > 0 ? { lumens: Number(f.engineering.lumens) } : {}),
    ...(f.engineering?.dataSource ? { dataSource: f.engineering.dataSource } : {}),
    photometry: f.photometry || f.engineering?.photometry || null,
    luminaireType: f.luminaireType || f.engineering?.luminaireType || f.type,
    area: f.area || f.engineering?.area || null,
    areaLight: f.areaLight || f.engineering?.areaLight || false,
    gobo: f.gobo || f.engineering?.gobo || null,
    projection: f.projection || f.engineering?.projection || null,
    goboRotationDeg: f.goboRotationDeg || f.engineering?.goboRotationDeg || 0,
    // Framing blades (engineering.framing, plan coords) → relative world planes
    // (lightFraming.js); malformed blades are kept as issues for the realism report.
    ...framingFieldsOf(f.engineering?.framing, planX, planZ),
    spec: lightSpecOf(f),
    ...(aimOf(f) ? { aimAzimuthDeg: aimOf(f).azimuthDeg } : {}),
    ...(f.engineering?.placedOn ? { placedOn: f.engineering.placedOn } : {}),
    // A pole light stands on a pole from engineering.poleBaseM (the surface it was put on) up to the lamp.
    ...(f.engineering?.support === "pole" ? { pole: { baseM: Number(f.engineering.poleBaseM) || 0 } } : {}),
    // A light put on an object (3D Light tool) sits at its fixture height (the node's height in the editor).
    ...(f.engineering?.placedOn === "object" && Number.isFinite(Number(f.z)) ? { mountHeightM: Math.max(0, Number(f.z)) } : {}),
  };
}

/**
 * Convert engineering fixture array to FountainScene_v6 nozzle config array.
 * This is the main translation function called by useEngineeringSync.
 */
export function fixturesToNozzleConfigs(fixtures) {
  const nozzleConfigs = [];
  const lightConfigs  = [];

  fixtures.forEach(f => {
    const map = resolveFixtureType(f.type);

    // Plant equipment has no particle emitter. Keep it in the engineering
    // model and show tracks without drawing a fictitious water nozzle.
    if (classifyFixtureType(f.type) === "equipment") return;

    const { x: planX, z: planZ } = fixturePlanCoords(f);

    if (map.isLight) {
      lightConfigs.push(lightConfigOf(f, planX, planZ, map));
    } else {
      // Apply engineering data to scale the 3D effect
      const eng = f.engineering || {};
      // The design jet height is rendered faithfully (jetPhysics.launchSpeed draws the
      // 100 % apex at designHeightM). Only nonsense values are bounded — the old 0.2 floor
      // drew a 0.58 m jet at 0.6 m and every bubbler below that at the same height.
      const designHeightM = Number(eng.jetHeightM) > 0
        ? Math.min(DESIGN_HEIGHT_RANGE_M.max, Math.max(DESIGN_HEIGHT_RANGE_M.min, Number(eng.jetHeightM))) : null;
      const pressureScale = eng.pressureBar   ? Math.min(4.0, Math.max(0.02, eng.pressureBar / 3.0))  : 1.0;
      const heightScale   = designHeightM != null ? designHeightM / 3.0 : map.heightMult;
      const flowScale     = eng.flowLpm       ? Math.min(4.0, Math.max(0.02, eng.flowLpm     / 80.0)) : 1.0;

      nozzleConfigs.push({
        id:       f.id,
        type:     map.nozzleType,
        // The product key: the real-world preview reads the nozzle family from it.
        ...(f.type ? { fixtureType: f.type } : {}),
        // Engineering Y axis = 3D Z axis (plan view) — via canonical fixturePlanCoords
        x:        planX,
        z:        planZ,
        rotation: f.rotation || 0,
        tiltX:    map.tiltX  || 0,
        tiltZ:    map.tiltZ  || 0,
        // Scale effects from engineering data
        intensityScale: pressureScale * flowScale,
        heightScale,
        designHeightM,
        color:    map.color,
        label:    f.label,
        zone:     f.zone,
groupId: f.groupId || resolveFixtureGroup(f.type),
        // Pass engineering data through for reference
        engineering: aimedEngineering(f.type, eng, f.rotation),
        // Foam / frothy jets draw as thick white aerated columns (nozzleEmitters geyser).
        ...(eng.aerated === true || /foam|frothy|snowy|schaum/.test(String(f.type || "").toLowerCase()) ? { aerated: true } : {}),
      });
    }
  });

  return { nozzleConfigs, lightConfigs };
}

/**
 * Convert engineering geometry to FountainScene_v6 poolGeometry config.
 */
export function geometryToPoolConfig(geometry, params, poolType, basins = null) {
  if (!geometry && !params) return null;
  return {
    poolType: poolType || "rectangular",
    params:   params   || { width:12, length:8, radius:6, depth:0.8 },
    geometry: geometry || null,
    // AF-NEXT-010: every basin (basins[0] === geometry); only multi-basin designs carry it,
    // so a single-basin config (and the scene's change detection) is unchanged.
    ...(Array.isArray(basins) && basins.length > 1 ? { basins } : {}),
  };
}
/**
 * resolveFixtureGroup(typeString) → professional show group id (or null)
 * Accepts library keys ("nozzle_arch_large", "effect_flame_single") AND
 * bare tokens ("arch", "lighting"). Returns null for plant/control equipment.
 * This is the SINGLE place fixture-type → show-group routing is decided.
 */
export function resolveFixtureGroup(typeString) {
  const k = String(typeString || "").trim().toLowerCase();
  if (!k) return null;

  if (k.includes("running")) return "running_fountain_jets";
  if (k.includes("foam")) return "foam_jets";
  if (k.includes("peacock")) return "peacock_jets";

  const EQUIP_PREFIXES = [
    "pump_", "valve_", "filter_", "fuel_", "air_compressor", "air_tank",
    "control_", "sensor_", "safety_", "dosing_", "uv_", "power_",
    "junction_", "manifold_",
  ];
  if (EQUIP_PREFIXES.some(p => k.startsWith(p))) return null;
  if (["pump", "valve", "filter", "sensor", "compressor", "tank"].includes(k)) return null;

  if (
  k.startsWith("light_") ||
  k.includes("underwater_light") ||
  k.includes("spotlight") ||
  k.includes("moving_head") ||
  k.includes("rgb") ||
  k.includes("rgbw") ||
  k.includes("led") ||
  k.includes("dmx") ||
  k === "light" ||
  k === "lighting"
) {
  return "rgb_lights";
}

  if (k.startsWith("laser_") || k === "laser") return "laser_units";

  if (k.includes("flame") || k.includes("fire")) return "flame_units";

    if ((k.includes("fog_machine") || k.includes("smoke_machine") || k === "fog" || k === "smoke") && !k.startsWith("nozzle_")) {
    return "fog_machines";
  }

  // Motion nozzles (1D tilt / 2D pan-tilt / 3D robotic) — check before generic jets
  if (k.includes("motion") || k.includes("robotic") || k.includes("pan_tilt") || k.includes("gimbal")) {
    if (k.includes("3d") || k.includes("robotic") || k.includes("gimbal")) return "motion_3d_jets";
    if (k.includes("2d") || k.includes("pan_tilt"))                        return "motion_2d_jets";
    if (k.includes("1d") || k.includes("tilt"))                            return "motion_1d_jets";
    return "motion_2d_jets";
  }
if (k.includes("arch"))                                   return "arch_jets";
  if (k.includes("mist"))                                   return "mist_jets";
  if (k.includes("fog"))                                    return "mist_jets";
  if (k.includes("water_screen"))                           return "screen_jets";
  if (k.includes("cascade") || k.includes("waterfall"))    return "cascade_jets";
  if (k.includes("ring"))                                   return "outer_ring_jets";

  return "center_jets";
}

/**
 * classifyFixtureType(typeString)
 *
 * Unified engineering/runtime/AI fixture classification.
 *
 * Returns:
 *   "nozzle"
 *   "light"
 *   "equipment"
 *   "effect"
 */
export function classifyFixtureType(typeString) {
  const k = String(typeString || "").trim().toLowerCase();

  if (!k) return "nozzle";

  // Steel frames are structure (scenery): never water, light or a programmable output.
  if (isSteelFrameType(k)) return "equipment";

  // Fireworks firing positions: drawn by the pyro system, never as a water jet or a light.
  // Fireworks-like special effects (cold spark, CO2, confetti, smoke, flame) are drawn by the same system.
  if (k.startsWith("pyro_") || k.startsWith("sfx_")) return "equipment";

  // A framing projector LIGHT (light_projector_*) is a DMX light, not the video-projector
  // equipment the "projector" keyword below means.
  if (k.startsWith("light_projector")) return "light";
  // The Light tool's video projector (projection mapping): a light whose beam is a picture.
  if (k.startsWith("light_video_projector")) return "light";

  // ─── Equipment ─────────────────────────────────────────────
  const equipmentKeywords = [
    "pump",
    "valve",
    "filter",
    "sensor",
    "control",
    "controller",
    "panel",
    "plc",
    "vfd",
    "manifold",
    "air_compressor",
    "compressor",
    "air_tank",
    "tank",
    "chemical",
    "dosing",
    "uv",
    "junction",
    "projector",
    "power",
    "cable",
    "pipe",
    "return",
    "drain",
    "supply",
  ];

  if (equipmentKeywords.some(w => k.includes(w))) {
    return "equipment";
  }

  // ─── Effects ───────────────────────────────────────────────
  const effectKeywords = [
  "flame",
  "fire",
  "fog",
  "smoke",
  "haze",
  "fog_machine",
  "smoke_machine",
  "laser",
  "laser_",
  "co2",
  "spark",
  "special_fx",
  "effect_",
];

  if (effectKeywords.some(w => k.includes(w))) {
    return "effect";
  }

  // ─── Lights ────────────────────────────────────────────────
  const lightKeywords = [
    "light",
    "rgb",
    "rgbw",
    "led",
    "moving_head",
    "spot",
    "spotlight",
    "underwater",
  ];

  if (lightKeywords.some(w => k.includes(w))) {
    return "light";
  }

  // ─── Default = nozzle/water device ─────────────────────────
  return "nozzle";
}
