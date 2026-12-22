// Layers of a wave pattern: add, change and remove the extra waves that are mixed into it.
// The mixing itself is in wavePatterns.js (layeredWave), so the 3D view, the DMX lights and the
// PLC all get one finished curve per jet or lamp and never two patterns on one output.
import { MIXES, defaultField, fieldKind } from './wavePatterns';

export const MAX_LAYERS = 4;
const MAX_DEPTH = 2; // a saved layered look can be a layer itself, once
const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
const percent = v => Math.round(Math.min(100, Math.max(0, num(v, 100))));
const colour = v => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : null);
const NUMBERS = ['period', 'crests', 'width', 'rise', 'spread', 'block', 'drift', 'direction', 'accel', 'group', 'offset', 'lag', 'mode', 'twist', 'fadeOut', 'sets', 'decay', 'seed'];
const WORDS = ['shape', 'path', 'motion', 'origin'], SWITCHES = ['bothWays', 'grow', 'opposite', 'inward'];

/** Only the movement of a wave: heights, soft edges and music stay with the pattern it is added to. */
function movement(field, depth) {
  const kind = field?.kind === 'custom' ? 'custom' : fieldKind(field?.kind).id;
  const all = { ...defaultField(kind), ...field }, f = { kind };
  for (const k of NUMBERS) if (all[k] !== undefined && Number.isFinite(Number(all[k]))) f[k] = Number(all[k]);
  for (const k of WORDS) if (typeof all[k] === 'string') f[k] = all[k];
  for (const k of SWITCHES) if (all[k]) f[k] = true;
  if (Array.isArray(all.points)) f.points = all.points;
  const layers = cleanLayers(all.layers, depth + 1);
  if (layers.length) { f.layers = layers; f.mainAmount = percent(all.mainAmount); }
  return f;
}

/** Complete, safe layers from anything (a saved pattern, a file). */
export function cleanLayers(raw, depth = 0) {
  if (!Array.isArray(raw) || depth >= MAX_DEPTH) return [];
  return raw.filter(l => l?.field).slice(0, MAX_LAYERS).map((l, k) => ({
    id: String(l.id || `layer-${k + 1}`), name: String(l.name || fieldKind(l.field.kind).label).slice(0, 60), field: movement(l.field, depth),
    mix: MIXES.some(([id]) => id === l.mix) ? l.mix : 'max', amount: percent(l.amount), color: colour(l.color), ...(l.off ? { off: true } : {}),
  }));
}

/** Waves can take layers; recorded cues and hand-made curves cannot. */
export const canLayer = block => block?.water?.effect === 'field';
export const blockLayers = block => block?.water?.field?.layers || [];
/** The pattern's lights that follow the same wave, or null (none, or lights with their own curve). */
export const layerLights = block => (block?.lights?.effect === 'field' ? block.lights : null);

export function layerFromLook(look, { mix = 'max', amount = 100, color = null } = {}, taken = []) {
  let n = taken.length + 1;
  while (taken.some(l => l.id === `layer-${n}`)) n++;
  return cleanLayers([{ id: `layer-${n}`, name: look.name, field: look.field, mix, amount, color }])[0];
}

/** Write layers and the main wave's share to every wave of the pattern (water and its lights). */
export function setLayers(studio, block, { layers, mainAmount }) {
  const ids = new Set(block.recipeIds);
  return { ...studio, recipes: studio.recipes.map(r => {
    if (!ids.has(r.id) || r.effect !== 'field' || r.pattern?.role === 'accent') return r;
    const { layers: old, mainAmount: main, ...field } = r.field || {};
    const next = layers || old || [];
    return { ...r, field: next.length ? { ...field, layers: next, mainAmount: percent(mainAmount ?? main) } : field };
  }) };
}
export const addLayer = (studio, block, look, choice) => {
  const layers = blockLayers(block);
  return layers.length >= MAX_LAYERS ? studio : setLayers(studio, block, { layers: [...layers, layerFromLook(look, choice, layers)] });
};
