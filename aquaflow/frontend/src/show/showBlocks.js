// Show blocks: what the 3D preview timeline shows — one block per pattern as it plays.
//   field     a wave-field unit (water recipe + optional lights recipe), fully editable
//   builder   a Pattern builder unit (edit in the builder)
//   motion    coordinated water + 1D/2D/3D motion + optional lights
//   recipe    a hand-made Show Programming recipe
//   recorded  imported/recorded clips grouped by patternBlockId (move or delete only)
import { newRecipe, uid } from './showModel';
import { defaultField, fieldKind } from './patterns/wavePatterns';
import { PATTERN_PRESETS, buildPatternUnit, builderGroups, builderStateFromUnit, isJetItem, isLightItem, isWaterItem, patternUnit, snapCycles } from './patterns/patternPresets';
import { motionAxesOf } from './patterns/motionPatterns';
import { BEAT_PRESET, cleanEase, resizeBeatUnit, setBeatEase } from '../music/beatPattern';

const r3 = v => Math.round(v * 1000) / 1000;
const MAX_END = 600;

const layerLabel = f => !f?.layers?.length ? '' : f.layers.length === 1 ? ` + ${f.layers[0].name}` : ` + ${f.layers.length} layers`;
const recordedKey = clip => clip.patternBlockId || clip.pattern || null;

/** Every block in the show, sorted by start, with lanes so overlapping blocks stack. */
export function showBlocks(studio, definitions = []) {
  const names = new Map((definitions || []).map(d => [d.id, d.name]));
  const blocks = [];
  const units = new Map();
  for (const recipe of studio.recipes) {
    const unitId = recipe.pattern?.id || (recipe.effect === 'field' ? recipe.id : null);
    const key = unitId ? `unit:${unitId}` : `recipe:${recipe.id}`;
    if (!units.has(key)) units.set(key, { key, recipes: [] });
    units.get(key).recipes.push(recipe);
  }
  for (const { key, recipes } of units.values()) {
    const water = recipes.find(r => !['lights', 'accent', 'motion'].includes(r.pattern?.role)) || recipes[0];
    const lights = recipes.find(r => r.pattern?.role === 'lights' && r !== water) || null;
    const motion = recipes.find(r => r.effect === 'motion') || null;
    const start = Math.min(...recipes.map(r => r.start)), end = Math.max(...recipes.map(r => r.start + r.duration));
    const type = motion ? 'motion' : water.effect === 'field' ? 'field' : water.pattern ? 'builder' : 'recipe';
    // A mirror unit is two half-recipes: show it as one pattern.
    const name = recipes.filter(r => !['lights', 'accent', 'motion'].includes(r.pattern?.role)).length > 1 ? water.name.replace(/ · (left|right|front|back)$/, '') : water.name;
    blocks.push({ id: key, type, name, start, duration: r3(end - start),
      color: (lights || water).color || '#65d9d0', muted: recipes.every(r => r.muted),
      kindLabel: type === 'motion' ? `${motion.motion?.axes || 1}D motion` : type === 'field' ? `${fieldKind(water.field?.kind).label}${layerLabel(water.field)}` : type === 'builder' ? (water.pattern.preset === BEAT_PRESET ? 'Beat pattern' : 'Pattern builder') : water.effect,
      recipeIds: recipes.map(r => r.id), legacyIds: [], water, lights, motion, unitId: water.pattern?.id || null });
  }
  const recorded = new Map();
  for (const clip of studio.legacyClips) {
    const key = recordedKey(clip) || 'recorded:other';
    if (!recorded.has(key)) recorded.set(key, []);
    recorded.get(key).push(clip);
  }
  for (const [key, clips] of recorded) {
    const start = Math.min(...clips.map(c => c.startTime)), end = Math.max(...clips.map(c => c.startTime + c.duration));
    const coloured = clips.find(c => /^lighting_/.test(c.type) && c.color) || clips[0];
    blocks.push({ id: `recorded:${key}`, type: 'recorded', name: names.get(key) || clips[0].name || (key === 'recorded:other' ? 'Recorded cues' : key.replace(/[-_]+/g, ' ')),
      start, duration: r3(end - start), color: coloured?.color || '#8a94a6', kindLabel: `Recorded · ${clips.length} cues`,
      recipeIds: [], legacyIds: clips.map(c => c.id) });
  }
  blocks.sort((a, b) => a.start - b.start || a.name.localeCompare(b.name));
  // Recorded cues that run the whole show (pumps, ambient lights) are background, not patterns.
  const showEnd = Math.max(1, ...blocks.map(b => b.start + b.duration));
  for (const b of blocks) b.background = b.type === 'recorded' && b.start <= 0.01 && b.duration >= 0.9 * showEnd;
  // Lanes: greedy interval packing; whole-show background blocks go below the patterns.
  const laneEnds = [];
  for (const block of blocks.filter(b => !b.background)) {
    let lane = laneEnds.findIndex(end => end <= block.start + 1e-6);
    if (lane < 0) { lane = laneEnds.length; laneEnds.push(0); }
    laneEnds[lane] = block.start + block.duration;
    block.lane = lane;
  }
  let lane = laneEnds.length;
  for (const block of blocks.filter(b => b.background)) block.lane = lane++;
  return blocks;
}

const ids = list => new Set(list);

/** Move a block so it starts at `start` (clamped to the show). */
export function moveBlock(studio, block, start) {
  const delta = r3(Math.max(0, Math.min(MAX_END - block.duration, start)) - block.start);
  if (!delta) return studio;
  const r = ids(block.recipeIds), l = ids(block.legacyIds);
  return { ...studio,
    recipes: studio.recipes.map(x => r.has(x.id) ? { ...x, start: r3(x.start + delta) } : x),
    legacyClips: studio.legacyClips.map(x => l.has(x.id) ? { ...x, startTime: r3(x.startTime + delta) } : x) };
}

/** Change a pattern's length (recipes only; recorded cues cannot be stretched). */
export function resizeBlock(studio, block, duration) {
  if (block.type === 'recorded') return studio;
  // A beat pattern keeps whole loops: it is rebuilt at the new length.
  if (block.water?.pattern?.preset === BEAT_PRESET) return resizeBeatUnit(studio, block.recipeIds[0], duration);
  const d = r3(Math.max(1, Math.min(MAX_END - block.start, duration)));
  const r = ids(block.recipeIds);
  return { ...studio, recipes: studio.recipes.map(x => {
    if (!r.has(x.id)) return x;
    const next = { ...x, duration: d };
    if (x.pattern?.options) next.pattern = { ...x.pattern, options: { ...x.pattern.options, duration: d } };
    return next;
  }) };
}

export function deleteBlock(studio, block) {
  const r = ids(block.recipeIds), l = ids(block.legacyIds);
  return { ...studio, recipes: studio.recipes.filter(x => !r.has(x.id)), legacyClips: studio.legacyClips.filter(x => !l.has(x.id)) };
}

/** Copy a block to start right after itself (or at `start`). Returns { studio, blockId }. */
export function duplicateBlock(studio, block, start = block.start + block.duration) {
  const at = r3(Math.min(MAX_END - block.duration, start)), delta = at - block.start;
  const unit = uid('pattern');
  const recipes = studio.recipes.filter(x => block.recipeIds.includes(x.id)).map(x => ({ ...x, id: uid('recipe'), start: r3(x.start + delta), locked: false,
    ...(x.pattern ? { pattern: { ...x.pattern, id: unit, ...(x.pattern.options ? { options: { ...x.pattern.options, start: r3(x.start + delta) } } : {}) } } : {}) }));
  const key = `copy-${uid('rec')}`;
  const legacy = studio.legacyClips.filter(x => block.legacyIds.includes(x.id)).map(x => ({ ...x, id: uid('clip'), startTime: r3(x.startTime + delta), patternBlockId: key }));
  const blockId = recipes.length ? (recipes[0].pattern ? `unit:${unit}` : `recipe:${recipes[0].id}`) : `recorded:${key}`;
  return { studio: { ...studio, recipes: [...studio.recipes, ...recipes], legacyClips: [...studio.legacyClips, ...legacy] }, blockId };
}

/** Default show groups for new wave patterns: the largest all-jet and all-light groups. */
export function defaultFieldGroups(studio, items) {
  const byId = new Map(items.map(i => [i.id, i]));
  const groups = builderGroups(studio, items);
  const pick = test => groups
    .map(g => ({ g, members: (g.memberFixtureIds || []).map(id => byId.get(id)).filter(Boolean) }))
    .filter(({ members }) => members.length && members.every(test))
    .sort((a, b) => (a.g.quick ? 2 : a.g.linkedQuery ? 1 : 0) - (b.g.quick ? 2 : b.g.linkedQuery ? 1 : 0) || b.members.length - a.members.length)[0]?.g || null;
  // Never a pump or solenoid group while the design has jets: a wave on those moves no water.
  const still = i => isJetItem(i) && !motionAxesOf(i);
  const moving = i => isWaterItem(i) && motionAxesOf(i) > 0;
  return { water: pick(still) || pick(isJetItem) || pick(isWaterItem), lights: pick(isLightItem), motion: pick(moving),
    motionByAxes: { 1: pick(i => motionAxesOf(i) >= 1), 2: pick(i => motionAxesOf(i) >= 2), 3: pick(i => motionAxesOf(i) >= 3) } };
}

// The lamps stay on while the jets jump: water in the air is lit only by a lamp that is on now.
const litJumps = ({ jump, jumpShare, ...field }) => field; // eslint-disable-line no-unused-vars

/** Recipes for a new wave-field pattern (water + matching lights). */
export function fieldUnitRecipes({ kind, start, duration, name, waterGroupId, lightGroupId, field = {}, light = {}, order = 'clockwise', unitId = null }) {
  const unit = unitId || uid('pattern');
  const f = defaultField(kind, field);
  const base = groupId => ({ ...newRecipe(groupId, r3(start)), effect: 'field', duration: r3(duration), cycles: 1, spread: 1, intensity: 100, order });
  const recipes = [];
  if (waterGroupId) recipes.push({ ...base(waterGroupId), name: name || fieldKind(kind).label, color: light.color || '#65d9d0',
    attribute: 'level', field: f, pattern: { id: unit, role: 'water', kind: f.kind } });
  if (lightGroupId) recipes.push({ ...base(lightGroupId), name: `${name || fieldKind(kind).label} · lights`, color: light.color || '#4f8cff',
    attribute: 'level', field: { ...litJumps(f), low: f.jump ? light.high ?? 20 : light.low ?? 6, high: light.high ?? 20, lowFar: f.jump ? light.high ?? 20 : light.low ?? 6, highFar: light.high ?? 20, stairs: 0,
      colorMode: light.colorMode || 'solid', rainbowPeriod: light.rainbowPeriod ?? 10, ...(light.colors ? { colors: light.colors } : {}) },
    pattern: { id: unit, role: 'lights', kind: f.kind } });
  return { recipes, unitId: unit };
}

/**
 * Edit a wave-field unit. patch: { name, groupId, kind, field: {...}, light: { color, low, high, colorMode } }.
 * Changing the kind resets the kind-specific settings to that kind's defaults (heights kept).
 */
export function updateFieldUnit(studio, block, patch) {
  const r = ids(block.recipeIds);
  return { ...studio, recipes: studio.recipes.filter(x => !(r.has(x.id) && x.pattern?.role === 'lights' && patch.lightGroupId === null)).map(x => {
    if (!r.has(x.id)) return x;
    // Accent lights (a steady colour on another light group) follow the pattern's light colour.
    if (x.pattern?.role === 'accent') return patch.light?.color ? { ...x, color: patch.light.color } : x;
    const lights = x.pattern?.role === 'lights';
    if (lights && patch.lightGroupId) x = { ...x, groupId: patch.lightGroupId };
    if (patch.groupId && !lights) x = { ...x, groupId: patch.groupId };
    if (patch.order && !lights) x = { ...x, order: patch.order };
    if (x.effect !== 'field') return x;
    let field = { ...x.field };
    if (patch.kind && patch.kind !== field.kind) {
      const keep = { low: field.low, high: field.high, lowFar: field.lowFar, highFar: field.highFar, stairs: field.stairs, ease: field.ease, colorMode: field.colorMode, rainbowPeriod: field.rainbowPeriod, colors: field.colors, layers: field.layers, mainAmount: field.mainAmount, jump: field.jump, jumpShare: field.jumpShare };
      field = { ...defaultField(patch.kind), ...Object.fromEntries(Object.entries(keep).filter(([, v]) => v !== undefined)) };
    }
    const shared = { ...(patch.field || {}) };
    if (lights) for (const k of ['low', 'high', 'lowFar', 'highFar', 'stairs']) delete shared[k];
    if (lights && shared.jump) field = { ...field, low: field.high, lowFar: field.high };
    if (lights) { delete shared.jump; delete shared.jumpShare; }
    field = { ...field, ...shared };
    let color = x.color;
    if (lights && patch.light) {
      const L = patch.light;
      if (L.low !== undefined) field = { ...field, low: L.low, lowFar: L.low };
      if (L.high !== undefined) field = { ...field, high: L.high, highFar: L.high };
      if (L.colorMode) field = { ...field, colorMode: L.colorMode };
      if (L.colors) field = { ...field, colors: L.colors };
      if (L.rainbowPeriod !== undefined) field = { ...field, rainbowPeriod: L.rainbowPeriod };
      if (L.color) color = L.color;
    }
    if (!lights && patch.light?.color) color = patch.light.color;
    const name = patch.name !== undefined ? (lights ? `${patch.name} · lights` : patch.name) : x.name;
    return { ...x, name, color, field, pattern: { ...x.pattern, kind: field.kind } };
  }) };
}

/**
 * Edit a static or keyed-curve pattern, including its destination group and envelope.
 * `patch.ease` = { in, out, floor } (seconds, seconds, 0..1 — any of them) fades every keyed curve
 * of the block in and out at its ends. Builder patterns keep it in their options and beat patterns
 * in their spec, so a rebuild in the builder or the Beat pad keeps the fade.
 */
export function updateRecipeBlock(studio, block, patch) {
  const selected = ids(block.recipeIds);
  if (patch.ease && block.water?.pattern?.preset === BEAT_PRESET) {
    const { ease, ...rest } = patch;
    const faded = setBeatEase(studio, block.recipeIds[0], ease);
    return Object.keys(rest).length ? updateRecipeBlock(faded, block, rest) : faded;
  }
  return { ...studio, recipes: studio.recipes.map(recipe => {
    if (!selected.has(recipe.id)) return recipe;
    const next = { ...recipe };
    for (const key of ['name', 'groupId', 'color', 'order']) if (patch[key] !== undefined) next[key] = patch[key];
    for (const key of ['intensity', 'cycles', 'spread']) if (Number.isFinite(patch[key])) next[key] = patch[key];
    if (patch.jump !== undefined) next.jump = !!patch.jump;
    if (Array.isArray(patch.envelope)) next.envelope = patch.envelope.map(p => ({ time: Number(p.time), value: Number(p.value) }));
    if (patch.ease && recipe.effect === 'curve') {
      const ease = cleanEase({ ...(recipe.ease || {}), ...patch.ease }, recipe.duration);
      if (ease) next.ease = ease; else delete next.ease;
      if (recipe.pattern?.options) {
        const { ease: old, ...options } = recipe.pattern.options; // eslint-disable-line no-unused-vars
        next.pattern = { ...recipe.pattern, options: ease ? { ...options, ease } : options };
      }
    }
    return next;
  }) };
}

/** The fade of a block's keyed curves as the inspector shows it ({ in, out, floor }), or null when it has none to fade. */
export function blockEase(studio, block) {
  const selected = ids(block?.recipeIds || []);
  const curves = studio.recipes.filter(r => selected.has(r.id) && r.effect === 'curve');
  if (!curves.length) return null;
  const head = curves.find(r => r.pattern?.beat);
  const ease = head ? head.pattern.beat.spec?.ease : curves.find(r => r.ease)?.ease;
  // A fade is at most as long as the block (a beat pattern is cut into pieces, and fades over them as one).
  const longest = head ? block.duration : Math.min(...curves.map(r => r.duration));
  return { in: Number(ease?.in) || 0, out: Number(ease?.out) || 0, floor: Number.isFinite(Number(ease?.floor)) ? Number(ease.floor) : 0.45, longest };
}

// ── Pattern builder blocks: change their numbers without opening the builder ──
/** What makes two builds of a recipe the same movement (names, colours, fades and tags are not part of it). */
const buildSignature = r => JSON.stringify([r.effect, r.groupId, r.cycles, r.spread, r.intensity, r.order, r.effect === 'sparkle' ? r.seed : 0, r.envelope || null, r.frozenIds || null]);
/** Laps of a fading "breathing" pattern: they are drawn into one long cycle (32 points a lap). */
const drawnLaps = recipe => Math.max(1, Math.min(32, Math.round(((recipe.envelope?.length || 33) - 1) / 32)));

function rebuildBuilderUnit(studio, info, patch, items) {
  const { lights: lightPatch = {}, ...optionPatch } = patch || {};
  const options = { ...info.options, ...optionPatch };
  options.maxLevel = Math.min(100, Math.max(0, Number(options.maxLevel) || 0));
  if (optionPatch.minLevel !== undefined || optionPatch.maxLevel !== undefined) options.minLevel = Math.min(Math.max(0, Number(options.minLevel) || 0), options.maxLevel);
  if (optionPatch.fade !== undefined && !['in', 'out'].includes(optionPatch.fade)) delete options.fade;
  const lights = info.lightGroup ? { group: info.lightGroup, color: lightPatch.color ?? info.lights.color, level: lightPatch.level ?? info.lights.level } : null;
  const source = info.source;
  const built = buildPatternUnit(studio, { preset: info.preset, options, group: info.group, items, lights,
    unitId: info.unit.id, replaceIds: info.unit.recipeIds, jump: info.unit.recipes.some(r => r.jump),
    name: info.preset === 'mirror' ? source.name.replace(/ · (left|right|front|back)$/, '') : source.name });
  // What the builder does not make stays: names, mute and lock, fades, hardware following and the tags of a generated show.
  const old = new Map(info.unit.recipes.map(r => [r.id, r])), mine = new Set(built.recipeIds);
  const keep = recipe => {
    const was = old.get(recipe.id);
    if (!was) return recipe;
    const extra = Object.fromEntries(Object.entries(was).filter(([key]) => !(key in recipe) && !['envelope', 'frozenIds'].includes(key)));
    const tags = Object.fromEntries(Object.entries(was.pattern || {}).filter(([key]) => !(key in recipe.pattern)));
    return { ...extra, ...recipe, name: was.name, muted: was.muted, locked: was.locked, pattern: { ...tags, ...recipe.pattern } };
  };
  return { ...built.studio, recipes: built.studio.recipes.map(r => (mine.has(r.id) ? keep(r) : r)) };
}

/**
 * A Pattern builder block as its numbers stand now: { preset, options, lights, laps, synced, exact } or
 * null when the block was not made by the builder (or its groups are gone). `options.lapSeconds` is
 * the real lap time of the block as it plays (it may have been stretched on the timeline since).
 * `exact` = rebuilding it gives the same movement: false when its curve was changed by hand, and
 * then a rebuild would undo that change.
 */
export function builderUnitInfo(studio, block, items, groups = builderGroups(studio, items)) {
  if (block?.type !== 'builder' || !block.recipeIds?.length) return null;
  const unit = patternUnit(studio, block.recipeIds[0]);
  const source = unit?.water[0] || unit?.recipes[0];
  if (!unit?.id || !source?.pattern?.options || !PATTERN_PRESETS.some(p => p.id === source.pattern.preset)) return null;
  const state = builderStateFromUnit(unit, groups);
  const group = groups.find(g => g.id === state.groupId);
  // Mirror plays on two half-groups: the builder needs the whole group they were cut from.
  if (!group || (state.preset === 'mirror' && unit.water.some(r => r.groupId === group.id))) return null;
  const lightGroup = unit.lights.length ? groups.find(g => g.id === state.lights.groupId) || null : null;
  if (unit.lights.length && !lightGroup) return null;
  const start = Math.min(...unit.recipes.map(r => r.start)), duration = source.duration;
  const drawn = state.preset === 'breathing' && ['in', 'out'].includes(state.options.fade);
  const laps = drawn ? drawnLaps(source) : Math.max(1, Math.round(Number(source.cycles) || 1));
  const options = { ...state.options, start, duration, lapSeconds: r3(duration / laps) };
  const info = { unit, source, preset: state.preset, options, group, lightGroup, lights: { ...state.lights, enabled: !!lightGroup },
    laps: snapCycles(duration, options.lapSeconds).cycles, synced: !!options.sync };
  const again = new Map(rebuildBuilderUnit(studio, info, {}, items).recipes.map(r => [r.id, r]));
  info.exact = unit.recipes.every(r => again.has(r.id) && buildSignature(again.get(r.id)) === buildSignature(r));
  return info;
}

/**
 * Change the numbers of a Pattern builder block in place: the unit is rebuilt the way the builder's
 * Update does it, and keeps its id, start, length, group and place in the list.
 * `optionsPatch`: any of { lapSeconds, minLevel, maxLevel, crests, smoothness, order, axis, seed, fade, color,
 * lights: { level, color } }. `groups`: the groups the builder offers (default: builderGroups).
 */
export function updateBuilderUnit(studio, block, optionsPatch, items, groups = builderGroups(studio, items)) {
  const info = builderUnitInfo(studio, block, items, groups);
  return info ? rebuildBuilderUnit(studio, info, optionsPatch, items) : studio;
}

/** Edit the coordinated water, motion and light layers of a moving-nozzle block. */
export function updateMotionUnit(studio, block, patch) {
  const selected = ids(block.recipeIds);
  return { ...studio, recipes: studio.recipes.filter(recipe => !(selected.has(recipe.id) && recipe.pattern?.role === 'lights' && patch.lightGroupId === null)).map(recipe => {
    if (!selected.has(recipe.id)) return recipe;
    const role = recipe.pattern?.role;
    if (role === 'lights') {
      let field = { ...recipe.field };
      let color = recipe.color;
      if (patch.field) {
        const { low, high, lowFar, highFar, stairs, ...timing } = patch.field; // the water's heights are not the lamps' brightness
        field = { ...field, ...timing };
      }
      if (patch.light) {
        const light = patch.light;
        if (light.low !== undefined) field = { ...field, low: light.low, lowFar: light.low };
        if (light.high !== undefined) field = { ...field, high: light.high, highFar: light.high };
        for (const key of ['colorMode', 'colors', 'rainbowPeriod']) if (light[key] !== undefined) field[key] = light[key];
        if (light.color) color = light.color;
      }
      return { ...recipe, name: patch.name !== undefined ? `${patch.name} · lights` : recipe.name,
        groupId: patch.lightGroupId || recipe.groupId, color, field };
    }
    const next = { ...recipe, name: patch.name ?? recipe.name, groupId: patch.groupId || recipe.groupId,
      color: patch.light?.color || recipe.color, order: patch.order || recipe.order };
    if (recipe.effect === 'motion' && patch.motion) next.motion = patch.motion;
    // The movement and its water share one timing (period, waves, path). Layers are water only.
    if (patch.field && (role === 'motion-water' || recipe.effect === 'motion')) {
      const { layers, mainAmount, ...timing } = patch.field;
      next.field = recipe.effect === 'motion' ? timing : patch.field;
    }
    return next;
  }) };
}

// ── Pattern files: export blocks to JSON and import them into any show ──────────
export const PATTERN_FILE_FORMAT = 'aquaflow-show-patterns';

const strip = ({ id, studioRecipeId, ...rest }) => rest;

/** Portable file for the given blocks (times kept as in the show). */
export function exportPatterns(studio, blocks) {
  const groupsById = new Map(studio.groups.map(g => [g.id, g]));
  const role = r => r.pattern?.role || 'water';
  const patterns = blocks.filter(b => !b.background).map(b => {
    const recipes = studio.recipes.filter(r => b.recipeIds.includes(r.id)).map(r => ({
      ...strip(r), role: role(r), groupName: groupsById.get(r.groupId)?.name || r.groupId,
    }));
    const clips = studio.legacyClips.filter(c => b.legacyIds.includes(c.id)).map(c => ({ ...strip(c), startTime: c.startTime }));
    return { name: b.name, type: b.type, start: b.start, duration: b.duration, color: b.color, recipes, clips };
  });
  return { format: PATTERN_FILE_FORMAT, version: 1, exportedAt: new Date().toISOString(), patterns };
}

/**
 * Add patterns from a pattern file. Recipe groups are matched by id, then by name, then
 * to this show's compatible water / light / moving-nozzle group (unsupported roles are skipped).
 * Recorded cues are kept only for fixtures that exist here. `at` moves the earliest
 * pattern to that time (null = original times). Also returns the newly added recipe / clip ids.
 */
export function importPatterns(studio, file, items, { at = null } = {}) {
  const data = typeof file === 'string' ? JSON.parse(file) : file;
  if (data?.format !== PATTERN_FILE_FORMAT || !Array.isArray(data.patterns)) throw new Error('This is not an AquaFlow show-pattern file.');
  const known = new Set(items.map(i => i.id));
  const groups = defaultFieldGroups(studio, items);
  const newGroups = [];
  const groupFor = (r) => {
    if (studio.groups.some(g => g.id === r.groupId)) return r.groupId;
    const byName = studio.groups.find(g => g.name === r.groupName);
    if (byName) return byName.id;
    const role = ['motion', 'motion-water'].includes(r.role) || r.attribute === 'motion_angle' ? 'motion' : r.role;
    const axes = Math.max(1, Math.min(3, Number(r.motion?.axes || r.pattern?.axes) || 1));
    const fallback = role === 'lights' ? groups.lights : role === 'accent' ? null : role === 'motion' ? groups.motionByAxes[axes] : groups.water;
    if (!fallback) return null;
    if (!studio.groups.some(g => g.id === fallback.id) && !newGroups.some(g => g.id === fallback.id)) {
      const { source, quick, ...plain } = fallback; newGroups.push(plain);
    }
    return fallback.id;
  };
  const first = Math.min(...data.patterns.map(p => Number(p.start) || 0));
  const shift = at === null || !Number.isFinite(Number(at)) ? 0 : Number(at) - first;
  const recipes = [], clips = [], notes = [];
  let added = 0, skipped = 0;
  for (const p of data.patterns) {
    const unit = uid('pattern');
    let used = 0;
    for (const r of p.recipes || []) {
      const groupId = groupFor(r);
      if (!groupId) {
        const target = r.role === 'motion' || r.attribute === 'motion_angle' ? 'moving-nozzle' : r.role === 'accent' ? 'accent-light' : r.role || 'water';
        notes.push(`${r.name}: no matching ${target} group, left out.`); continue;
      }
      const { role, groupName, ...rest } = r;
      const start = r3(Math.max(0, Math.min(MAX_END - rest.duration, rest.start + shift)));
      recipes.push({ ...rest, id: uid('recipe'), groupId, start, locked: false,
        ...(rest.pattern ? { pattern: { ...rest.pattern, id: unit, ...(rest.pattern.options ? { options: { ...rest.pattern.options, start } } : {}) } } : {}) });
      used++;
    }
    const key = `import-${uid('rec')}`;
    for (const c of p.clips || []) {
      if (!known.has(c.fixtureId)) continue;
      clips.push({ ...c, id: uid('clip'), name: p.name, patternBlockId: key, startTime: r3(Math.max(0, c.startTime + shift)) });
      used++;
    }
    if (used) added++; else { skipped++; notes.push(`${p.name}: its fixtures are not in this design.`); }
  }
  const next = { ...studio, groups: [...studio.groups, ...newGroups], recipes: [...studio.recipes, ...recipes], legacyClips: [...studio.legacyClips, ...clips] };
  return { studio: next, added, skipped, notes, addedRecipeIds: recipes.map(r => r.id), addedLegacyIds: clips.map(c => c.id) };
}
