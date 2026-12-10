// Looks: the ready-made waves and "My patterns" as one list, aimed at a real group of jets or
// lamps. The same recipes are tried in the 3D view and placed on the timeline, so what you
// see while choosing is what you get.
import { fieldUnitRecipes } from '../showBlocks';
import { compileStudio, orderMembers, readStudio, resolveMembers } from '../showModel';
import { createFullShowPreview } from '../fullShowPreview';
import { readFountainDesign } from '../generator/fountainDesign';
import { FIELD_KINDS, defaultField, fieldLevel, memberGeometry } from './wavePatterns';
import { myTypes } from './customPatterns';
import { motionAxesOf, motionPatternRecipes } from './motionPatterns';
import { builderGroups, isJetItem, isLightItem, isWaterItem } from './patternPresets';

/** Every look: my patterns first, then the ready-made ones. */
export function lookList(studio) {
  return [
    ...myTypes(studio).map(t => ({ id: `my:${t.id}`, name: t.name, mine: true, hint: t.patternKind === 'motion' ? `Your moving-nozzle pattern (${t.motion?.axes || 1}D)` : 'Your own pattern',
      kind: 'custom', field: t.field, light: t.light, motion: t.patternKind === 'motion' ? t.motion : null })),
    ...FIELD_KINDS.map(k => ({ id: k.id, name: k.label, mine: false, hint: k.hint, kind: k.id, field: defaultField(k.id), light: null, motion: null })),
  ];
}

/** Groups a look can go to: { jets, lamps }, each group with `count` fixtures. */
export function lookGroups(studio, items) {
  const byId = new Map(items.map(i => [i.id, i]));
  const jets = [], lamps = [];
  for (const g of builderGroups(studio, items)) {
    const members = resolveMembers(g, items).map(id => byId.get(id)).filter(Boolean);
    if (!members.length) continue;
    if (members.every(isLightItem)) lamps.push({ ...g, count: members.length });
    else if (members.every(isWaterItem) && members.some(isJetItem)) jets.push({ ...g, count: members.filter(isJetItem).length, axes: Math.min(...members.map(motionAxesOf)) });
  }
  return { jets, lamps };
}

export const groupForStudio = ({ source, quick, count, axes, ...group }) => group;

/** The group a look really uses: a moving look needs nozzles that can move. Null = it cannot run here. */
export function lookTarget(look, target, groups) {
  if (!look.motion) return target;
  const need = look.motion.axes || 1;
  return target?.axes >= need ? target : groups.jets.find(g => g.axes >= need) || null;
}

const LAMP_LEVELS = { low: 10, high: 100, lowFar: 10, highFar: 100, stairs: 0 };

/**
 * Recipes of a look on `target` (jets or lamps) with optional matching `lights`.
 * `light`: { color, colorMode } chosen by the user, or null for the look's own colour.
 */
export function lookRecipes(look, { target, onLamps = false, lights = null, light = null, start = 0, duration = 15, field = {} }) {
  const L = { ...(look.light || {}), ...(light || {}) };
  const order = target.orderMode === 'counter-clockwise' ? 'counter-clockwise' : 'clockwise';
  const common = { start, duration, name: look.name };
  if (look.motion) return motionPatternRecipes({ ...common, groupId: target.id, lightGroupId: lights?.id, field: { ...look.field, ...field }, motion: look.motion, light: L, order: target.orderMode || 'engineering' });
  if (onLamps) {
    // Lights only: the wave runs over the lamps' brightness.
    const colour = { colorMode: L.colorMode || 'solid', ...(L.colors ? { colors: L.colors } : {}) };
    return fieldUnitRecipes({ ...common, kind: look.kind, waterGroupId: target.id, lightGroupId: null, order,
      field: { ...look.field, ...LAMP_LEVELS, ...colour, ...field }, light: { color: L.color || '#4f8cff' } });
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

/** Positions and wave geometry of a group's jets (or lamps), thinned for a small picture. */
export function lookStage(target, items) {
  const order = target?.orderMode === 'counter-clockwise' ? 'counter-clockwise' : 'clockwise';
  const members = target ? orderMembers(resolveMembers(target, items), items, order).filter(i => isJetItem(i) || isLightItem(i)) : [];
  const step = Math.max(1, members.length / MAX_DOTS);
  const keep = Array.from({ length: Math.min(members.length, MAX_DOTS) }, (_, i) => Math.floor(i * step));
  const cache = new Map();
  return {
    size: members.length,
    /** Geometry for a wave that starts at `origin` (same numbers as the compiled show). */
    dots(origin = 'tip') {
      if (!cache.has(origin)) { const all = memberGeometry(members, { origin, ring: true }); cache.set(origin, keep.map(i => all[i])); }
      return cache.get(origin);
    },
  };
}

const hue = (p, t) => `hsl(${Math.round((((p - t / 10) % 1) + 1) % 1 * 360)} 90% 62%)`;

/** Draw one frame of a look. Plain canvas calls, in CSS pixels. */
export function drawLook(ctx, stage, look, { t, width, height, light = null, onLamps = false }) {
  ctx.clearRect(0, 0, width, height);
  const L = { color: '#4f8cff', ...(look.light || {}), ...(light || {}) };
  const field = { ...look.field, ease: 0 };
  const dots = stage.dots(field.origin || 'tip');
  const rx = width / 2 - 8, tall = onLamps ? 0 : height * 0.4, ry = (height - tall) / 2 - 7, cy = height - 7 - ry;
  ctx.lineCap = 'round';
  // Far jets first, so near ones stand in front.
  for (const g of [...dots].sort((a, b) => a.ny - b.ny)) {
    const level = fieldLevel(field, g, t, 1e6) / 100;
    const x = width / 2 + g.nx * rx, y = cy + g.ny * ry;
    const colour = L.colorMode === 'rainbow' ? hue(g.p, t) : L.colorMode === 'sequence' && L.colors?.length ? L.colors[Math.floor(t / 2) % L.colors.length] : L.color;
    ctx.strokeStyle = ctx.fillStyle = colour;
    if (onLamps) {
      ctx.globalAlpha = 0.15 + 0.85 * level;
      ctx.beginPath(); ctx.arc(x, y, 1.6 + 2.4 * level, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.globalAlpha = 0.4 + 0.6 * level; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - Math.max(1, level * tall)); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}
