import { cutJumps } from './patterns/jumps';
import { generateAutoTracks } from '../runtime/autoTrackGenerator';
import { createSiteWaterTrack } from './siteShowCompiler';
import { getFixtureInfo } from './fixtureTypeResolver';
import { evaluateShowFrameAt, groupInherits, recipeAudible } from './evaluateShowFrame';
import { fieldChannels, fieldGeometry } from './patterns/wavePatterns';
import { followHardware } from '../hardware/hardwareFollow';
import { applySiteSync, buildSyncModel } from '../hardware/siteSync';
import { compileLaserRecipe } from '../components/preview/laser/laserLooks';
import { compilePyroRecipe, isPyroClip, isPyroType, validatePyroCues } from './pyro';
import { compileMotionRecipe } from './patterns/motionPatterns';
import { centreOutPhases, lineOf, lineOrder } from './patterns/lineGeometry';

export const EFFECTS = ['wave', 'chase', 'ripple', 'pulse', 'static', 'staircase', 'sparkle', 'color', 'curve', 'field', 'motion', 'laser', 'pyro'];
export const ORDERS = ['engineering', 'left-to-right', 'right-to-left', 'front-to-back', 'clockwise', 'counter-clockwise', 'center-out'];
export const uid = (prefix = 'show') => `${prefix}-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
const num = (x, fallback = 0) => Number.isFinite(Number(x)) ? Number(x) : fallback;
const round = n => Math.round(n * 1000) / 1000;
const title = text => String(text || 'Ungrouped').replaceAll('_', ' ');

export function inventory(fixtures, models = [], center = { cx: 0, cy: 0 }) {
  const { tracks } = generateAutoTracks({ fixtures });
  const byFixture = new Map();
  for (const track of tracks) {
    if (!byFixture.has(track.fixtureId)) byFixture.set(track.fixtureId, []);
    byFixture.get(track.fixtureId).push(track);
  }
  return [...fixtures.map(f => {
    const info = getFixtureInfo(f.type);
    const water = createSiteWaterTrack(f);
    const fan = info?.channels?.includes('fan_angle') ? [{ id: `${f.id}-fan-angle`, fixtureId: f.id,
      type: 'fan_angle', label: `${f.label || f.name || f.type} · Fan angle`, color: '#38bdf8' }] : [];
    const available = [...(water ? [water] : byFixture.get(f.id) || []), ...fan];
    const unknown = !info || info.deviceType === 'unknown';
    const scenery = info?.category === 'scenery';   // steel frames: structure, no channels
    const readOnly = unknown || scenery || info.category === 'sensor' || info.runtimeType === 'sensor';
    return { ...f, label: f.label || f.name || f.type, tracks: readOnly ? [] : available,
      status: scenery ? 'Scenery' : unknown ? 'Needs mapping' : readOnly ? 'Read only' : available.length ? 'Programmable' : 'Read only',
      category: info?.category || 'unknown' };
  }), ...models.map(m => ({ ...m, id: `scenery:${m.id}`, label: m.name || m.label || 'Site model',
    x: (m.transform?.position?.x ?? m.position?.x ?? m.position?.[0] ?? m.x ?? 0) + center.cx,
    y: (m.transform?.position?.z ?? m.position?.z ?? m.position?.[2] ?? m.y ?? 0) + center.cy,
    type: 'scenery', category: 'scenery', status: 'Scenery', tracks: [] }))];
}

export function autoGroups(items, dimension = 'groupId') {
  const groups = new Map();
  for (const item of items) {
    const key = dimension === 'system' ? (item.supplyingPumpId || item.engineering?.manifoldId || item.siemensSiteId || 'Unassigned system')
      : item[dimension] || (dimension === 'groupId' ? 'Ungrouped' : 'Unassigned');
    const id = `auto:${dimension}:${key}`;
    if (!groups.has(id)) groups.set(id, { id, name: title(key), linkedQuery: { field: dimension, value: key }, memberFixtureIds: [], orderMode: 'engineering', color: '#65d9d0' });
    groups.get(id).memberFixtureIds.push(item.id);
  }
  return [...groups.values()];
}

export function resolveMembers(group, items) {
  if (!group) return [];
  if (group.linkedQuery) {
    const { field, value } = group.linkedQuery;
    if (field === 'all') return items.map(i => i.id);
    return autoGroups(items, field).find(g => g.linkedQuery.value === value)?.memberFixtureIds || [];
  }
  return group.memberFixtureIds || [];
}

export function orderMembers(ids, items, order = 'engineering') {
  const map = new Map(items.map(i => [i.id, i]));
  const members = [...new Set(ids)].map(id => map.get(id)).filter(Boolean);
  if (order === 'engineering') return members;
  const cx = members.reduce((s, f) => s + num(f.x), 0) / (members.length || 1);
  const cy = members.reduce((s, f) => s + num(f.y), 0) / (members.length || 1);
  const line = order === 'center-out' ? null : lineOf(members);
  const along = line && lineOrder(line, order);
  if (along) return members.sort((a, b) => along(a) - along(b) || String(a.id).localeCompare(String(b.id)));
  const value = f => order === 'left-to-right' ? num(f.x) : order === 'right-to-left' ? -num(f.x)
    : order === 'front-to-back' ? num(f.y) : order === 'center-out' ? Math.hypot(num(f.x) - cx, num(f.y) - cy)
      : Math.atan2(num(f.y) - cy, num(f.x) - cx) * (order === 'counter-clockwise' ? -1 : 1);
  return members.sort((a, b) => value(a) - value(b) || String(a.id).localeCompare(String(b.id)));
}

export const newRecipe = (groupId, start = 0) => ({ id: uid('recipe'), version: 1, groupId,
  name: 'Traveling wave', effect: 'wave', start, duration: 8, cycles: 2, spread: 1, intensity: 80,
  color: '#65d9d0', attribute: 'level', order: 'left-to-right', seed: 1, muted: false, locked: false });

// Inherited group flags (muted/solo/locked) — one implementation, shared with the
// canonical show-frame evaluator (AF-NEXT-004).
export function groupFlag(groups, groupId, flag) {
  return groupInherits(groups, groupId, flag);
}

export function editableClip(studio, clip) {
  return !clip.locked && !groupFlag(studio.groups, clip.groupId, 'locked');
}

// Batch edits preserve relative offsets and commit once, including mixed recipe/fixture selections.
export function moveStudioClips(studio, selectedIds, delta) {
  const ids = new Set(selectedIds);
  const selected = [...studio.recipes, ...studio.legacyClips].filter(c => ids.has(c.id) && editableClip(studio, c));
  if (!selected.length || !Number.isFinite(delta)) return studio;
  const minimum = Math.min(...selected.map(c => c.start ?? c.startTime));
  const maximum = Math.max(...selected.map(c => (c.start ?? c.startTime) + c.duration));
  const offset = Math.max(-minimum, Math.min(600 - maximum, delta));
  const move = (clip, key) => ids.has(clip.id) && editableClip(studio, clip) ? { ...clip, [key]: round(clip[key] + offset) } : clip;
  return { ...studio, recipes: studio.recipes.map(c => move(c, 'start')), legacyClips: studio.legacyClips.map(c => move(c, 'startTime')) };
}

export function copyStudioClips(studio, selectedIds) {
  const ids = new Set(selectedIds);
  return JSON.parse(JSON.stringify({ recipes: studio.recipes.filter(c => ids.has(c.id)), legacyClips: studio.legacyClips.filter(c => ids.has(c.id)) }));
}

export function pasteStudioClips(studio, clipboard, time) {
  const recipes = (clipboard?.recipes || []).filter(c => studio.groups.some(g => g.id === c.groupId) && !groupFlag(studio.groups, c.groupId, 'locked'));
  const legacy = clipboard?.legacyClips || [];
  const all = [...recipes, ...legacy];
  if (!all.length) return { studio, selectedIds: [] };
  const first = Math.min(...all.map(c => c.start ?? c.startTime));
  const span = Math.max(...all.map(c => (c.start ?? c.startTime) + c.duration)) - first;
  const offset = Math.max(0, Math.min(600 - span, time)) - first;
  const clone = (clip, key) => ({ ...clip, id: uid(key === 'start' ? 'recipe' : 'clip'), [key]: round(clip[key] + offset), locked: false });
  const addedRecipes = recipes.map(c => clone(c, 'start')), addedLegacy = legacy.map(c => clone(c, 'startTime'));
  return { studio: { ...studio, recipes: [...studio.recipes, ...addedRecipes], legacyClips: [...studio.legacyClips, ...addedLegacy] }, selectedIds: [...addedRecipes, ...addedLegacy].map(c => c.id) };
}

export function readStudio(draft) {
  const studio = draft?.studio || {};
  return { version: 1, groups: studio.groups || [], recipes: studio.recipes || [], presets: studio.presets || [], tempo: studio.tempo || [{ time: 0, bpm: 120 }],
    legacyClips: studio.legacyClips || (draft?.timelineClips || []).filter(c => !c.studioRecipeId),
    markers: studio.markers || (draft?.cues || []).map(c => ({ ...c, time: c.time ?? c.startTime ?? 0 })),
    layout: { preset: 'Compose', left: 250, right: 292, timeline: 310, view: 'plan', ...(studio.layout || {}) },
    // Automatic show: the Show Plan, the song's meter settings and the site settings (front, wind).
    ...(studio.plan ? { plan: studio.plan } : {}), ...(studio.meter ? { meter: studio.meter } : {}), ...(studio.site ? { site: studio.site } : {}),
    ...(studio.preferences ? { preferences: studio.preferences } : {}) };
}

export function primaryTrack(item, attribute = 'level') {
  const tracks = item.tracks || [];
  if (attribute !== 'level') return tracks.find(t => t.type === attribute);
  return tracks.find(t => /^(device_intensity|lighting_master|motion_intensity|pump_speed|solenoid_open|fog_density|fire_intensity|laser_intensity)$/.test(t.type)) || null;
}

export function envelopeValue(points, time) {
  const keys = points || [{ time: 0, value: 0 }, { time: .5, value: 1 }, { time: 1, value: 0 }];
  if (time <= keys[0].time) return keys[0].value;
  for (let i = 1; i < keys.length; i++) {
    if (time <= keys[i].time) {
      const left = keys[i - 1], right = keys[i];
      return left.value + (right.value - left.value) * (time - left.time) / (right.time - left.time);
    }
  }
  return keys.at(-1).value;
}

export function snapBeat(time, tempo = [{ time: 0, bpm: 120 }]) {
  const ordered = [...tempo].filter(t => Number.isFinite(t.time) && t.time >= 0 && t.bpm >= 20 && t.bpm <= 300).sort((a, b) => a.time - b.time);
  const section = ordered.filter(t => t.time <= time).at(-1) || { time: 0, bpm: 120 };
  const step = 60 / section.bpm / 4;
  return round(Math.max(0, section.time + Math.round((time - section.time) / step) * step));
}

/**
 * Edge ease of a curve recipe: `ease = { in, out, floor }` (seconds, seconds, 0..1). The level
 * glides from `floor` x to full over the first `in` seconds and back to `floor` x over the last
 * `out` seconds (smoothstep), so neighbouring patterns hand over at the same height without
 * overlapping clips. A block cut into several recipes fades as one: `lead` = seconds of the fade in
 * that passed before this recipe starts, `trail` = seconds of the fade out left after it ends.
 * Returns offset -> gain.
 */
export function edgeEase(ease, duration) {
  const fin = Math.max(0, Number(ease?.in) || 0), fout = Math.max(0, Number(ease?.out) || 0);
  if (!(fin > 0 || fout > 0)) return () => 1;
  const floor = Math.min(1, Math.max(0, Number.isFinite(Number(ease?.floor)) ? Number(ease.floor) : 0.45));
  const lead = Math.max(0, Number(ease?.lead) || 0), trail = Math.max(0, Number(ease?.trail) || 0);
  const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
  return (offset) => {
    let g = 1;
    if (fin > 0) g = Math.min(g, smooth((offset + lead) / fin));
    if (fout > 0) g = Math.min(g, smooth((duration - offset + trail) / fout));
    return floor + (1 - floor) * g;
  };
}

export function compileStudio(studio, items) {
  const groups = new Map(studio.groups.map(g => [g.id, g]));
  const ids = new Set(items.map(i => i.id));
  let clips = [...studio.legacyClips];
  const issues = [];
  studio.legacyClips.forEach(c => {
    if (!ids.has(c.fixtureId)) issues.push(`Missing fixture for ${c.name || c.id}`);
    if (![c.startTime, c.duration, c.value].every(Number.isFinite) || c.startTime < 0 || c.duration <= 0 || c.startTime + c.duration > 600
      || (c.fadeIn || 0) < 0 || (c.fadeOut || 0) < 0 || (c.fadeIn || 0) + (c.fadeOut || 0) > c.duration)
      issues.push(`${c.name || c.id}: invalid clip timing or fades.`);
  });
  for (const recipe of studio.recipes) {
    const group = groups.get(recipe.groupId);
    if (!group) { issues.push(`${recipe.name}: group is missing.`); continue; }
    if (!recipeAudible(recipe, groups)) continue;
    if (!EFFECTS.includes(recipe.effect)) { issues.push(`${recipe.name}: unsupported effect.`); continue; }
    if (recipe.effect === 'curve' && recipe.envelope && (recipe.envelope.length < 2 || recipe.envelope.some((p, i, list) => !Number.isFinite(p.time) || !Number.isFinite(p.value) || p.time < 0 || p.time > 1 || p.value < 0 || p.value > 1 || (i > 0 && p.time <= list[i - 1].time)))) {
      issues.push(`${recipe.name}: curve points must have increasing times and levels between 0 and 100%.`); continue;
    }
    const { start, duration, cycles, intensity, spread } = recipe;
    if (![start, duration, cycles, intensity, spread].every(Number.isFinite) || start < 0 || duration < .1 || start + duration > 600
      || cycles < 1 || cycles > 32 || !Number.isInteger(cycles) || intensity < 0 || intensity > 100 || spread < 0 || spread > 1) {
      issues.push(`${recipe.name}: timing, cycles or level is outside the supported range.`); continue;
    }
    const memberIds = recipe.frozenIds || resolveMembers(group, items);
    const missing = memberIds.filter(id => !ids.has(id));
    if (missing.length) issues.push(`${recipe.name}: ${missing.length} fixture(s) removed from Engineering.`);
    const ordered = orderMembers(memberIds, items, recipe.effect === 'ripple' ? 'center-out' : recipe.order || group.orderMode);
    // Firework positions only take pyro patterns; water and light patterns pass over them.
    const members = recipe.effect === 'pyro' ? ordered : ordered.filter(i => !isPyroType(i.type));
    if (!members.length) issues.push(`${recipe.name}: group is empty.`);
    const cycle = duration / cycles;
    if (recipe.effect === 'pyro') {
      // Fireworks (show/pyro.js): one cue per position, ignition = burst − lift.
      const made = compilePyroRecipe(recipe, members);
      issues.push(...made.issues);
      clips.push(...made.clips);
      continue;
    }
    if (recipe.effect === 'laser') {
      // Laser looks (laser/laserLooks.js): keyed clips on each projector's laser channels.
      const made = compileLaserRecipe(recipe, members, { round });
      if (!made.length) issues.push(`${recipe.name}: the group has no laser projectors.`);
      clips.push(...made);
      continue;
    }
    if (recipe.effect === 'motion') {
      const made = compileMotionRecipe(recipe, members);
      issues.push(...made.issues);
      clips.push(...made.clips);
      continue;
    }
    if (recipe.effect === 'field') {
      // Wave field: one keyed clip per member and channel (wavePatterns.js).
      const order = recipe.order || group.orderMode;
      const geometry = fieldGeometry(members, recipe.field, { ring: /clockwise/.test(order || '') });
      const byId = new Map(items.map(i => [i.id, i]));
      const opened = new Set();
      members.forEach((item, index) => {
        const channels = fieldChannels(recipe, geometry[index], item);
        if (!channels.length) return;
        // A water wave needs its jet's solenoid open for the whole pattern.
        const valve = byId.get(item.engineering?.solenoidValveId);
        const valveTrack = valve?.tracks?.find(t => t.type === 'solenoid_open');
        if (valveTrack && recipe.field?.openValves !== false && !opened.has(valve.id)) {
          opened.add(valve.id);
          clips.push({ id: `${recipe.id}:${valve.id}:open`, studioRecipeId: recipe.id, patternBlockId: recipe.id, fixtureId: valve.id,
            trackId: valveTrack.id, type: 'solenoid_open', name: recipe.name, startTime: round(start), duration: round(duration),
            value: 100, color: recipe.color, source: 'show-studio' });
        }
        for (const ch of channels) {
          if (clips.length >= 50000) { issues.push('Show exceeds 50,000 resolved clips. Reduce cycles or split the show.'); return; }
          const values = ch.keys.filter((_, k) => k % 2);
          clips.push({ id: `${recipe.id}:${item.id}:${ch.type}`, studioRecipeId: recipe.id, patternBlockId: recipe.id,
            fixtureId: item.id, trackId: ch.trackId, type: ch.type, name: recipe.name, startTime: round(start), duration: round(duration),
            value: round(Math.max(...values)), keys: ch.keys, ...(ch.keyMode ? { keyMode: ch.keyMode } : {}), color: ch.color, source: 'show-studio' });
        }
      });
      continue;
    }
    const turns = (recipe.effect === 'ripple' || (recipe.order || group.orderMode) === 'center-out') ? centreOutPhases(members) : null;
    members.forEach((item, index) => {
      const track = primaryTrack(item, recipe.attribute);
      if (!track) { issues.push(`${recipe.name}: ${item.label} has no compatible ${recipe.attribute || 'level'} channel.`); return; }
      const phase = turns ? turns[index] : members.length > 1 ? index / members.length : 0;
      const emit = (offset, span, level, fade = false, n = 0) => {
        if (clips.length >= 50000) {
          if (!issues.includes('Show exceeds 50,000 resolved clips. Reduce cycles or split the show.')) issues.push('Show exceeds 50,000 resolved clips. Reduce cycles or split the show.');
          return;
        }
        const end = Math.min(duration, offset + span);
        if (end - offset < .001 || offset < 0 || offset >= duration) return;
        const length = round(end - offset);
        clips.push({ id: `${recipe.id}:${item.id}:${n}`, studioRecipeId: recipe.id, patternBlockId: recipe.id,
          fixtureId: item.id, trackId: track.id, type: track.type, name: recipe.name,
          startTime: round(start + offset), duration: length, value: /motion_(pan|tilt|angle)/.test(track.type) ? round(-45 + level * .9) : round(level), color: recipe.color,
          fadeIn: fade && !/solenoid|enable/.test(track.type) ? round(length * .45) : 0,
          fadeOut: fade && !/solenoid|enable/.test(track.type) ? round(length * .45) : 0,
          curveType: 'linear', effects: [], source: 'show-studio' });
      };
      if (recipe.effect === 'curve') {
        // One keyed clip per fixture; the show frame interpolates between samples.
        // 10 samples a second by default; stem curves ask for up to 25 (drum hits).
        const rate = Math.min(25, Math.max(1, Number(recipe.sampleRate) || 10));
        const samples = Math.min(400, Math.max(20, Math.ceil(duration * rate)));
        const keys = [];
        const easeGain = edgeEase(recipe.ease, duration);
        for (let n = 0; n <= samples; n++) {
          const offset = n * duration / samples;
          const local = ((offset / cycle - phase * spread) % 1 + 1) % 1;
          keys.push(round(offset), round(Math.max(0, Math.min(100, envelopeValue(recipe.envelope, local) * intensity * easeGain(offset)))));
        }
        const before = clips.length;
        emit(0, duration, Math.max(...keys.filter((_, k) => k % 2)), false, 0);
        if (clips.length > before) Object.assign(clips.at(-1), { keys });
      } else if (['static', 'color'].includes(recipe.effect)) emit(0, duration, intensity);
      else if (recipe.effect === 'staircase') emit(phase * duration * .8, duration, intensity);
      else for (let n = 0; n < cycles; n++) {
        const randomPhase = ((index * 1103515245 + num(recipe.seed, 1) * 12345 + n * 2654435761) >>> 0) / 4294967296;
        const shift = recipe.effect === 'pulse' ? 0 : recipe.effect === 'sparkle' ? randomPhase : phase;
        const offset = n * cycle + shift * Math.min(1, spread) * cycle * .7;
        const span = recipe.effect === 'chase' ? Math.max(.05, cycle / Math.max(1, members.length)) : cycle * .3;
        emit(offset, span, intensity, ['wave', 'ripple', 'pulse'].includes(recipe.effect), n);
      }
    });
    if (clips.length > 50000) { issues.push('Show exceeds 50,000 resolved clips. Reduce cycles or split the show.'); break; }
  }
  clips = cutJumps(clips, studio.recipes, items); // jumping jets: full power or nothing (patterns/jumps.js)
  for (const issue of validatePyroCues(clips, items)) issues.push(issue.message);
  // Generated patterns already start early by the water's rise (pattern.leadS): every clip of
  // such a pattern carries it, so the site sync never adds the rise twice (siteSync.js).
  const leads = new Map(studio.recipes.filter(r => Number(r.pattern?.leadS) > 0).map(r => [r.id, Number(r.pattern.leadS)]));
  if (leads.size) for (let i = studio.legacyClips.length; i < clips.length; i++) if (leads.has(clips[i].studioRecipeId)) clips[i].leadS = leads.get(clips[i].studioRecipeId);
  // Design-aware patterns drive the real solenoids and pumps (hardwareFollow.js).
  const modes = new Map(studio.recipes.filter(r => (r.hardware === 'hits' || r.hardware === 'open') && recipeAudible(r, groups))
    .map(r => [r.id, Number.isFinite(r.hardwareCap) ? { mode: r.hardware, cap: r.hardwareCap } : r.hardware]));
  if (modes.size) {
    // Pump flow limits: the report says which pumps were kept inside their rated flow and how.
    const followed = followHardware(clips, items, modes, undefined, { marginPct: Number(studio.site?.flowMarginPct) || undefined });
    const routed = followed.clips;
    if (routed.length > 50000) issues.push('Show exceeds 50,000 resolved clips. Reduce cycles or split the show.');
    return { clips: routed, issues: [...new Set(issues)], ...(followed.flowCap ? { flowCap: followed.flowCap } : {}) };
  }
  return { clips, issues: [...new Set(issues)] };
}

/**
 * The clips the PLC / DMX get on the real site: compiled clips shifted by the site sync model
 * (siteSync.js) so the audience hears each beat as it sees the water peak / light hit.
 * Returns { clips, audioStartMs, recommendedAudioStartMs, trimmed, dropped, byKind, enabled, model }.
 */
export function compileForSite(studio, items, clips = compileStudio(studio, items).clips, site = studio?.site) {
  const model = buildSyncModel(items, site || {});
  // Pyro is never output by AquaFlow: it leaves only as the exported firing script.
  return { ...applySiteSync(clips.filter(c => !isPyroClip(c)), model), model };
}

// Timeline/plan sampler. Evaluated by the canonical show frame (AF-NEXT-004):
// value = highest active channel level of the fixture, colour = its evaluated colour
// (lights) or the winning clip colour. Projects are cached per clips array.
const clipProjects = new WeakMap();
export function clipProject(clips) {
  if (!Array.isArray(clips)) return { clips: [] };
  if (!clipProjects.has(clips)) clipProjects.set(clips, { clips });
  return clipProjects.get(clips);
}

export function sampleClips(clips, time) {
  const frame = evaluateShowFrameAt(clipProject(clips), Number(time) || 0);
  const levels = {};
  for (const [id, fixture] of Object.entries(frame.fixtures)) {
    const values = Object.values(fixture.channels);
    if (!values.length) continue;
    levels[id] = { value: Math.max(...values), color: fixture.color?.hex || '#65d9d0' };
  }
  return levels;
}

/** Canonical show-frame project for the Studio document (resolved clips + groups). */
export function studioShowProject(studio, items, clips) {
  return { fixtures: items, clips, groups: studio.groups, recipes: studio.recipes, tempo: studio.tempo };
}

// Translate the existing AI engine's section proposal into editable group recipes.
export function aiRecipes(response, groupId, prompt, start, duration) {
  const sections = response?.analysis?.sections;
  if (!Array.isArray(sections) || !sections.length) throw new Error('The AI engine returned no sections.');
  const effect = /chase/i.test(prompt) ? 'chase' : /ripple|radial/i.test(prompt) ? 'ripple' : /pulse/i.test(prompt) ? 'pulse' : /sparkle|random/i.test(prompt) ? 'sparkle' : 'wave';
  const color = /blue/i.test(prompt) ? '#529bff' : /green/i.test(prompt) ? '#66ef89' : /red/i.test(prompt) ? '#fb7185' : '#65d9d0';
  return sections.filter(s => Number.isFinite(s.start) && Number.isFinite(s.end) && s.end > s.start && s.start < duration).map((s, index) => ({
    ...newRecipe(groupId, start + Math.max(0, s.start)), name: `${s.label || 'AI section'} · ${effect}`,
    effect, color, duration: round(Math.min(duration, s.end) - Math.max(0, s.start)),
    intensity: Math.round(Math.min(90, Math.max(20, num(s.energy, .65) * 100))),
    cycles: Math.max(1, Math.min(8, Math.round((s.end - s.start) / 4))), seed: index + 1,
    provenance: { prompt, engine: 'AquaFlow choreography engine', notes: response.show?.notes || '', generatedAt: new Date().toISOString() }
  }));
}
