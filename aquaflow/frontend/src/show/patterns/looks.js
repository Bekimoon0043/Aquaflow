// Looks: the ready-made waves and "My patterns" as one list, aimed at a real group of jets or
// lamps. The same recipes are tried in the 3D view and placed on the timeline, so what you
// see while choosing is what you get.
import { fieldUnitRecipes } from '../showBlocks';
import { compileStudio, orderMembers, readStudio, resolveMembers } from '../showModel';
import { createFullShowPreview } from '../fullShowPreview';
import { nozzleKind, readFountainDesign } from '../generator/fountainDesign';
import { FIELD_KINDS, defaultField, fieldGeometry, fieldLevel, lampColour, layeredColour } from './wavePatterns';
import { myTypes } from './customPatterns';
import { cleanMotion, motionAxesOf, motionPatternRecipes, motionPoint } from './motionPatterns';
import { fitField, fitInfo } from './fitPattern';
import { JUMP_LOOKS, LIGHT_LOOKS, MOTION_LOOKS, WATER_LOOKS } from './readyLooks';
import { jumpEdge, jumps } from './jumps';
import { builderGroups, isJetItem, isLightItem, isWaterItem } from './patternPresets';

/** The shelf's tabs. A look is in one of them (`look.tab`). */
export const LOOK_TABS = [['all', 'All'], ['mine', '★ Mine'], ['water', 'Water'], ['jump', 'Jumps'], ['1d', '1D swing'], ['2d', '2D aim'], ['3d', '3D head'], ['lights', 'Lights']];

const ready = l => { const kind = l.field.kind || 'custom'; return { light: null, accent: false, ...l, mine: false, kind, field: defaultField(kind, l.field), motion: l.motion ? cleanMotion(l.motion) : null }; };
const READY = [...WATER_LOOKS, ...JUMP_LOOKS, ...MOTION_LOOKS, ...LIGHT_LOOKS].map(ready);

/** Every look: my patterns first, then the ready-made ones. */
export function lookList(studio) {
  return [
    ...myTypes(studio).map(t => ({ id: `my:${t.id}`, name: t.name, mine: true, hint: t.patternKind === 'motion' ? `Your moving-nozzle pattern (${t.motion?.axes || 1}D)` : t.lamps ? 'Your own light pattern' : 'Your own pattern', tab: 'mine',
      kind: 'custom', field: t.field, light: t.light, lamps: !!t.lamps, motion: t.patternKind === 'motion' ? t.motion : null })),
    ...FIELD_KINDS.map(k => ({ id: k.id, name: k.label, mine: false, hint: k.hint, tab: 'water', kind: k.id, field: defaultField(k.id), light: null, motion: null })),
    ...READY,
  ];
}

/** Is this look made for these nozzles (or lamps)? Such looks come first on the shelf. */
export function suits(look, target, onLamps) {
  if (onLamps) return !!look.lamps;
  if (look.lamps) return false;
  return target?.axes ? look.motion?.axes === target.axes : !!look.for?.includes(target?.nozzle);
}

/** Groups a look can go to: { jets, lamps }, each group with `count` fixtures. */
export function lookGroups(studio, items) {
  const byId = new Map(items.map(i => [i.id, i]));
  const jets = [], lamps = [];
  for (const g of builderGroups(studio, items)) {
    const members = resolveMembers(g, items).map(id => byId.get(id)).filter(Boolean);
    if (!members.length) continue;
    if (members.every(isLightItem)) lamps.push({ ...g, ...fitInfo(members) });
    else if (members.every(isWaterItem) && members.some(isJetItem)) {
      const kinds = [...new Set(members.filter(isJetItem).map(i => nozzleKind(i).id))];
      jets.push({ ...g, ...fitInfo(members.filter(isJetItem)), axes: Math.min(...members.map(motionAxesOf)), nozzle: kinds.length === 1 ? kinds[0] : null, jumps: members.some(jumps) });
    }
  }
  return { jets, lamps };
}

export const groupForStudio = ({ source, quick, count, line, axes, nozzle, jumps: _jumps, ...group }) => group;

/** The group a look really uses: a moving look needs nozzles that can move, a light look needs lamps. Null = it cannot run here. */
export function lookTarget(look, target, groups, lights = null) {
  if (look.lamps) return groups.lamps.find(g => g.id === target?.id) || lights || groups.lamps[0] || null;
  if (!look.motion) return target;
  const need = look.motion.axes || 1;
  return target?.axes >= need ? target : groups.jets.find(g => g.axes >= need) || null;
}

/** A ready-made look with as many waves as this group can show. The user's own looks stay as they are. */
export const lookField = (look, info) => (look.mine ? look.field : fitField(look.field, info));

/** Ready-made water looks on jumping jets cut the water, so it leaps instead of sinking back over the land. */
export const jumpField = (look, field) => (look.mine || look.motion || look.lamps || field.jump !== undefined ? field : { ...field, jump: true });

const LAMP_LEVELS = { low: 10, high: 100, lowFar: 10, highFar: 100, stairs: 0 };

/**
 * Recipes of a look on `target` (jets or lamps) with optional matching `lights`.
 * `light`: { color, colorMode } chosen by the user, or null for the look's own colour.
 */
export function lookRecipes(look, { target, onLamps = false, lights = null, light = null, start = 0, duration = 15, field = {} }) {
  const L = { ...(look.light || {}), ...(light || {}) };
  const order = target.orderMode === 'counter-clockwise' ? 'counter-clockwise' : 'clockwise';
  const common = { start, duration, name: look.name };
  look = { ...look, field: lookField(look, target) };
  if (target.jumps && !onLamps) look = { ...look, field: jumpField(look, look.field) };
  if (look.motion) return motionPatternRecipes({ ...common, groupId: target.id, lightGroupId: lights?.id, field: { ...look.field, ...field }, motion: look.motion, light: L, order });
  if (onLamps) {
    // Lights only: the wave runs over the lamps' brightness.
    const colour = { colorMode: L.colorMode || 'solid', ...(L.colors ? { colors: L.colors } : {}), ...(L.rainbowPeriod !== undefined ? { rainbowPeriod: L.rainbowPeriod } : {}) };
    const levels = look.lamps && look.mine ? {} : look.lamps ? { lowFar: look.field.low, highFar: look.field.high, stairs: 0 } : LAMP_LEVELS;
    return fieldUnitRecipes({ ...common, kind: look.kind, waterGroupId: target.id, lightGroupId: null, order,
      field: { ...look.field, ...levels, ...colour, ...field }, light: { color: L.color || '#4f8cff' } });
  }
  return fieldUnitRecipes({ ...common, kind: look.kind, waterGroupId: target.id, lightGroupId: lights?.id, order, field: { ...look.field, ...field }, light: L });
}

export const TRY_SECONDS = 40;
/** A look alone on the design, as a 3D preview pattern. Throws when nothing can be shown. */
export function lookPreview(look, options, items, fixtures) {
  const { recipes } = lookRecipes(look, { ...options, start: 0, duration: TRY_SECONDS, field: { ease: 0 } });
  const groups = [options.target, options.lights].filter(Boolean)
    .map(g => ({ ...groupForStudio(g), muted: false, solo: false, parentId: null })); // a muted group can still be tried
  const { clips } = compileStudio(readStudio({ studio: { groups, recipes, legacyClips: [], markers: [] } }), items);
  return createFullShowPreview(clips, fixtures, `Trying: ${look.name}`, { skipUnsupported: true });
}

/** One pattern of the show alone, from its start, as a 3D preview pattern. It plays also when it is muted. */
export function blockPreview(studio, block, items, fixtures, name = `Watching: ${block.name}`) {
  const recipes = studio.recipes.filter(r => block.recipeIds.includes(r.id)).map(r => ({ ...r, start: Math.max(0, r.start - block.start), muted: false, solo: false }));
  const groups = studio.groups.map(g => ({ ...g, muted: false, solo: false }));
  const { clips } = compileStudio({ ...studio, groups, recipes, legacyClips: [], markers: [] }, items);
  return createFullShowPreview(clips, fixtures, name, { skipUnsupported: true });
}

/**
 * What the valves and pumps allow. Null when each jet has its own height control, else
 * { short, text }: the 3D view shows the programmed height, the real water may do less.
 */
export function hardwareNote(target, items) {
  const ids = new Set(resolveMembers(target, items));
  const jets = (readFountainDesign(items).nozzles || []).filter(n => ids.has(n.id));
  const share = control => jets.filter(n => n.control === control).length / Math.max(1, jets.length);
  if (share('switch') > 0.5) return { short: 'On/off valves: real water opens and closes', text: 'The 3D view shows the programmed height. These jets have on/off valves: the real water opens and closes, and its height follows the pump.' };
  if (share('pump') > 0.5) return { short: 'Shared pump: real water moves together', text: 'The 3D view shows the programmed height. These jets share a pump: the real water rises and falls together.' };
  return null;
}

// ── Thumbnails: the group's real layout, seen a little from above ──────────────
const MAX_DOTS = 72;

const startKey = field => `${field?.origin || 'tip'}(${(field?.layers || []).map(l => startKey(l.field)).join()})`;
/** Positions and wave geometry of a group's jets (or lamps), thinned for a small picture. */
export function lookStage(target, items, order = target?.orderMode === 'counter-clockwise' ? 'counter-clockwise' : 'clockwise') {
  const members = target ? orderMembers(resolveMembers(target, items), items, order).filter(i => isJetItem(i) || isLightItem(i)) : [];
  const step = Math.max(1, members.length / MAX_DOTS);
  const keep = Array.from({ length: Math.min(members.length, MAX_DOTS) }, (_, i) => Math.floor(i * step));
  const cache = new Map();
  return {
    size: members.length,
    info: fitInfo(members),
    /** Geometry for a wave and its layers (same numbers as the compiled show). */
    dots(field) {
      const key = startKey(field);
      if (!cache.has(key)) { const all = fieldGeometry(members, field, { ring: /clockwise/.test(order) }); cache.set(key, keep.map(i => (jumps(members[i]) ? { ...all[i], jumps: true } : all[i]))); }
      return cache.get(key);
    },
  };
}

const hexRgb = hex => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16) / 2.55);
/** The lamp colour of a wave at time t as a CSS colour (same colours as the compiled lights). */
export function cssColour(field, light, g, t, duration = 1e6) {
  const f = { ...field, colorMode: light.colorMode || 'solid', colors: light.colors, rainbowPeriod: light.rainbowPeriod ?? 10 };
  // A colour sequence shares the pattern's length; a picture has none, so it takes 12 seconds.
  const lamp = lampColour(f, g, f.colorMode === 'sequence' ? t % 12 : t, f.colorMode === 'sequence' ? 12 : duration, hexRgb(/^#[0-9a-f]{6}$/i.test(light.color || '') ? light.color : '#4f8cff'));
  return `rgb(${layeredColour(f, g, t, duration, lamp).map(v => Math.round(v * 2.55)).join()})`;
}

/** Draw one frame of a look. Plain canvas calls, in CSS pixels. */
export function drawLook(ctx, stage, look, { t, width, height, light = null, onLamps = false }) {
  ctx.clearRect(0, 0, width, height);
  const L = { ...(look.light || {}), ...(light || {}) };
  const field = { ...(onLamps ? lookField(look, stage.info) : jumpField(look, lookField(look, stage.info))), ease: 0 };
  const lowest = field.low ?? 0, highest = field.high ?? 100, edge = lowest + (highest - lowest) * jumpEdge(field.jumpShare);
  const dots = stage.dots(field);
  const rx = width / 2 - 8, tall = onLamps ? 0 : height * 0.4, ry = (height - tall) / 2 - 7, cy = height - 7 - ry;
  ctx.lineCap = 'round';
  // Far jets first, so near ones stand in front.
  for (const g of [...dots].sort((a, b) => a.ny - b.ny)) {
    const wave = fieldLevel(field, g, t, 1e6);
    const level = (field.jump && g.jumps && !onLamps ? (wave >= edge ? highest : 0) : wave) / 100;
    const x = width / 2 + g.nx * rx, y = cy + g.ny * ry;
    ctx.strokeStyle = ctx.fillStyle = cssColour(field, L, g, t);
    if (onLamps) {
      ctx.globalAlpha = 0.15 + 0.85 * level;
      ctx.beginPath(); ctx.arc(x, y, 1.6 + 2.4 * level, 0, Math.PI * 2); ctx.fill();
      continue;
    }
    ctx.globalAlpha = 0.4 + 0.6 * level; ctx.lineWidth = 2;
    const tip = Math.max(1, level * tall), aim = look.motion ? motionPoint(look.motion, field, g, t) : null, rad = Math.PI / 180;
    const top = aim ? [x + Math.sin(aim.pan * rad) * tip, y - Math.cos(aim.pan * rad) * tip + Math.sin(aim.tilt * rad) * tip * 0.5] : [x, y - tip];
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(...top); ctx.stroke();
    if (look.motion?.axes === 3) { // its turning head
      const r = 4 * Math.cos(aim.roll * rad);
      ctx.beginPath(); ctx.moveTo(top[0] - r, top[1]); ctx.lineTo(top[0] + r, top[1]); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}
