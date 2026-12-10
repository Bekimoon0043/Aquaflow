// USB-DMX lights: which light sits on which universe / address, and what its channels mean.
// Pure logic for the Show Studio "USB lights" dialog. The engine (backend/engine/usb_lights.py)
// checks the same rules again before anything reaches a cable.
// Settings live in studio.site.usbDmx = { cables: [{ port, type, universe }], lights: { id: { universe, address, layout } } }.
import { classifyFixtureType } from '../hooks/fixtureTypeMap';
import { DMX_CHANNELS_PER_UNIVERSE, readPatch } from '../runtime/dmxPatch';

/** D = dimmer, R/G/B/W = colour, a number = fixed value (e.g. "D R G B 0" with a strobe channel kept at 0). */
export const LAYOUTS = Object.freeze([
  { value: 'D', label: '1 ch · dimmer' },
  { value: 'R G B', label: '3 ch · RGB' },
  { value: 'D R G B', label: '4 ch · dimmer, RGB' },
  { value: 'R G B D', label: '4 ch · RGB, dimmer' },
  { value: 'R G B W', label: '4 ch · RGBW' },
  { value: 'D R G B W', label: '5 ch · dimmer, RGBW' },
  { value: 'R G B W D', label: '5 ch · RGBW, dimmer' },
]);
export const CABLE_TYPES = Object.freeze([
  { value: 'auto', label: 'Find out' },
  { value: 'pro', label: 'DMX USB Pro (ENTTEC, DMXking…)' },
  { value: 'open', label: 'Open DMX / FTDI cable' },
]);
export const MAX_UNIVERSE = 32;
export const MAX_CABLES = 4;

/** "d,r,g,b 0" → ['D','R','G','B','0']; null when a channel is unknown or no channel gives light. */
export function parseLayout(text) {
  const tokens = String(text || '').toUpperCase().split(/[\s,]+/).filter(Boolean);
  const valid = tokens.every(t => /^[DRGBW]$/.test(t) || (/^\d{1,3}$/.test(t) && Number(t) <= 255));
  return valid && tokens.some(t => /^[DRGBW]$/.test(t)) && tokens.length <= DMX_CHANNELS_PER_UNIVERSE ? tokens : null;
}

export const isUsbLight = item => classifyFixtureType(item?.type) === 'light' && !/laser/i.test(item.type);

/** Layout guessed from the light's channel count; '' when the count says nothing safe (moving heads, 8 ch…). */
export function defaultLayout(item) {
  const count = readPatch(item).channelCount;
  if (count === 1) return 'D';
  if (count === 3) return 'R G B';
  if (count === 4) return /rgbw/i.test(`${item.type} ${item.engineering?.colorMode || ''}`) ? 'R G B W' : 'D R G B';
  if (count === 5) return 'D R G B W';
  return '';
}

/** Every light with its effective universe, address and layout: the dialog's value, else the design's. */
export function resolveLights(items, settings) {
  return (items || []).filter(isUsbLight).map(item => {
    const own = settings?.lights?.[item.id] || {};
    const patch = readPatch(item);
    const layout = own.layout ?? defaultLayout(item);
    return { id: item.id, label: item.label || item.name || item.id, type: item.type, layout, tokens: parseLayout(layout),
      universe: Number(own.universe ?? patch.universe ?? 1),
      address: Number(own.address ?? item.engineering?.dmxAddress ?? patch.startChannel ?? 0) };
  });
}

const inRange = l => Number.isInteger(l.universe) && l.universe >= 1 && l.universe <= MAX_UNIVERSE
  && Number.isInteger(l.address) && l.address >= 1 && l.address + l.tokens.length - 1 <= DMX_CHANNELS_PER_UNIVERSE;

/**
 * Split the lights for the given universes into what can be sent and what is wrong.
 * Same address + same layout = the lights follow each other (allowed, counted in `shared`).
 * @returns {{ ready: object[], problems: {id:string,text:string}[], shared: number, elsewhere: number }}
 */
export function checkLights(lights, universes) {
  const on = new Set(universes), owner = new Map(), ready = [], problems = [], sharing = new Set();
  let elsewhere = 0;
  for (const light of lights) {
    if (!on.has(light.universe)) { elsewhere++; continue; }
    if (!light.tokens) { problems.push({ id: light.id, text: `${light.label}: choose its channels.` }); continue; }
    if (!inRange(light)) { problems.push({ id: light.id, text: `${light.label}: address ${light.address || '—'} does not fit (1–512).` }); continue; }
    const key = `${light.address}|${light.tokens.join(' ')}`;
    let clash = null;
    for (let i = 0; i < light.tokens.length; i++) {
      const other = owner.get(`${light.universe}|${light.address + i}`);
      if (other && other.key !== key) { clash = other.light; break; }
      if (other) { sharing.add(other.light.id); sharing.add(light.id); }
    }
    if (clash) { problems.push({ id: light.id, text: `${light.label} (address ${light.address}) overlaps ${clash.label} (address ${clash.address}).` }); continue; }
    for (let i = 0; i < light.tokens.length; i++) {
      const slot = `${light.universe}|${light.address + i}`;
      if (!owner.has(slot)) owner.set(slot, { key, light });
    }
    ready.push(light);
  }
  return { ready, problems, shared: sharing.size, elsewhere };
}

/** Pack every light one after the other: the cables' universes first, then the next free numbers. */
export function autoAddress(lights, universes) {
  const order = [...new Set(universes)].sort((a, b) => a - b);
  for (let u = 1; u <= MAX_UNIVERSE; u++) if (!order.includes(u)) order.push(u);
  const out = {};
  let at = 0, next = 1;
  for (const light of lights) {
    if (!light.tokens) continue;
    if (next + light.tokens.length - 1 > DMX_CHANNELS_PER_UNIVERSE) { at++; next = 1; }
    if (at >= order.length) break;
    out[light.id] = { layout: light.layout, universe: order[at], address: next };
    next += light.tokens.length;
  }
  return out;
}

/** Body for POST /usb-dmx/show: only the lights on the cables and only the fields the engine reads. */
export function showBody(showId, ready, clips) {
  const ids = new Set(ready.map(l => l.id));
  const list = (clips || []).filter(c => ids.has(c.fixtureId) && /^(lighting_|device_intensity)/.test(c.type || ''));
  return { show_id: showId,
    lights: ready.map(({ id, label, type, universe, address, tokens }) => ({ id, label, type, universe, address, layout: tokens })),
    clips: list.map(c => ({ id: c.id, fixtureId: c.fixtureId, type: c.type, startTime: c.startTime, duration: c.duration, value: c.value,
      fadeIn: c.fadeIn, fadeOut: c.fadeOut, curveType: c.curveType, color: c.color, muted: c.muted, isMuted: c.isMuted, disabled: c.disabled,
      ...(c.keys ? { keys: c.keys, keyMode: c.keyMode } : {}) })) };
}
