// DMX output from this computer: which device sits on which universe / address, and what its
// channels mean. Pure logic for the Show Studio "DMX output" dialog. The engine
// (backend/engine/usb_lights.py) checks the same rules again before anything is sent.
// Settings live in studio.site.usbDmx = {
//   cables: [{ type, universe, port }                         a USB-DMX cable
//          | { type: 'artnet'|'sacn', universe, host, net_universe, bind }],   a network node
//   lights: { id: { universe, address, layout } } }           lights, and pumps / valves / nozzles on DMX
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
/** V = level 0–255 (pump speed, proportional valve), S = on / off (255 or 0), a number = fixed value. */
export const WATER_LAYOUTS = Object.freeze([
  { value: 'V', label: '1 ch · level 0–255' },
  { value: 'S', label: '1 ch · on / off' },
]);
export const CABLE_TYPES = Object.freeze([
  { value: 'auto', label: 'USB cable · find out the type' },
  { value: 'pro', label: 'USB · DMX USB Pro (ENTTEC, DMXking…)' },
  { value: 'open', label: 'USB · Open DMX / FTDI cable' },
  { value: 'artnet', label: 'Network · Art-Net' },
  { value: 'sacn', label: 'Network · sACN (E1.31)' },
]);
export const MAX_UNIVERSE = 32;
export const MAX_CABLES = 4;     // USB cables
export const MAX_OUTPUTS = 16;   // cables + network universes

export const isNetOutput = cable => cable?.type === 'artnet' || cable?.type === 'sacn';
/** The universe number a network output uses on the wire: Art-Net counts from 0, sACN from 1. */
export const wireUniverse = cable => (cable.net_universe ?? '') !== '' ? Number(cable.net_universe)
  : Number(cable.universe) - (cable.type === 'artnet' ? 1 : 0);
const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

/** What stops Connect: '' when every output is complete. */
export function outputProblem(cables) {
  for (const [i, c] of cables.entries()) {
    if (!isNetOutput(c)) { if (!c.port) return `Output ${i + 1}: choose the cable.`; continue; }
    for (const field of ['host', 'bind']) if (c[field] && !IPV4.test(c[field].trim())) return `Output ${i + 1}: ${c[field]} is not an address like 192.168.1.50.`;
    const wire = wireUniverse(c), [low, high] = c.type === 'artnet' ? [0, 32767] : [1, 63999];
    if (!Number.isInteger(wire) || wire < low || wire > high) return `Output ${i + 1}: the universe on the network must be ${low} to ${high}.`;
  }
  if (cables.filter(c => !isNetOutput(c)).length > MAX_CABLES) return `At most ${MAX_CABLES} USB cables.`;
  if (new Set(cables.map(c => Number(c.universe))).size !== cables.length) return 'Each output needs its own universe.';
  return '';
}

/** Body for POST /usb-dmx/connect. */
export function connectBody(cables) {
  return { cables: cables.map(c => (isNetOutput(c)
    ? { type: c.type, universe: Number(c.universe), host: (c.host || '').trim(), net_universe: wireUniverse(c), bind: (c.bind || '').trim() }
    : { port: c.port, type: c.type || 'auto', universe: Number(c.universe) })) };
}

/** "d,r,g,b 0" → ['D','R','G','B','0']; null when a channel is unknown, when no channel does
 *  anything, or when light channels (D R G B W) and water channels (V S) are mixed. */
export function parseLayout(text) {
  const tokens = String(text || '').toUpperCase().split(/[\s,]+/).filter(Boolean);
  const valid = tokens.every(t => /^[DRGBWVS]$/.test(t) || (/^\d{1,3}$/.test(t) && Number(t) <= 255));
  const light = tokens.some(t => /^[DRGBW]$/.test(t)), water = tokens.some(t => /^[VS]$/.test(t));
  return valid && light !== water && tokens.length <= DMX_CHANNELS_PER_UNIVERSE ? tokens : null;
}
export const isWaterLayout = tokens => Boolean(tokens?.some(t => /^[VS]$/.test(t)));

export const isUsbLight = item => classifyFixtureType(item?.type) === 'light' && !/laser/i.test(item.type);
/** A pump, valve or nozzle: it can sit on DMX, and then needs the water permit. Never effects or fireworks. */
export function isDmxWater(item) {
  const type = String(item?.type || '').toLowerCase(), kind = classifyFixtureType(type);
  if (/laser|^pyro_|^sfx_|steel|truss/.test(type)) return false;
  return kind === 'nozzle' || (kind === 'equipment' && /pump|valve/.test(type));
}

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
    const tokens = parseLayout(layout);
    return { id: item.id, label: item.label || item.name || item.id, type: item.type, layout, tokens: isWaterLayout(tokens) ? null : tokens,
      universe: Number(own.universe ?? patch.universe ?? 1),
      address: Number(own.address ?? item.engineering?.dmxAddress ?? patch.startChannel ?? 0) };
  });
}

/** Pumps, valves and nozzles. Only those with an address are on DMX; the others run from the PLC. */
export function resolveWater(items, settings) {
  return (items || []).filter(isDmxWater).map(item => {
    const own = settings?.lights?.[item.id] || {};
    const patch = readPatch(item);
    const layout = own.layout ?? (/valve/i.test(item.type) ? 'S' : 'V');
    const tokens = parseLayout(layout);
    return { id: item.id, label: item.label || item.name || item.id, type: item.type, water: true, layout,
      tokens: isWaterLayout(tokens) ? tokens : null,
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

/** Pack every light one after the other: the cables' universes first, then the next free numbers.
 *  Channels of `taken` devices (pumps and valves the user addressed) are stepped over. */
export function autoAddress(lights, universes, taken = []) {
  const order = [...new Set(universes)].sort((a, b) => a - b);
  for (let u = 1; u <= MAX_UNIVERSE; u++) if (!order.includes(u)) order.push(u);
  const used = new Set();
  for (const t of taken) for (let i = 0; i < (t.tokens?.length || 0); i++) used.add(`${t.universe}|${t.address + i}`);
  const free = (u, from, size) => { for (let i = 0; i < size; i++) if (used.has(`${u}|${from + i}`)) return false; return true; };
  const out = {};
  let at = 0, next = 1;
  for (const light of lights) {
    if (!light.tokens) continue;
    const size = light.tokens.length;
    while (at < order.length) {
      if (next + size - 1 > DMX_CHANNELS_PER_UNIVERSE) { at++; next = 1; } else if (!free(order[at], next, size)) next++; else break;
    }
    if (at >= order.length) break;
    out[light.id] = { layout: light.layout, universe: order[at], address: next };
    next += size;
  }
  return out;
}

/** Body for POST /usb-dmx/show: only the devices on the outputs and only the fields the engine reads.
 *  A light takes its light clips; a pump, valve or nozzle takes its water clips (never colour or aim). */
export function showBody(showId, ready, clips) {
  const water = new Map(ready.map(l => [l.id, Boolean(l.water)]));
  const list = (clips || []).filter(c => water.has(c.fixtureId) && (water.get(c.fixtureId)
    ? !/^(lighting_|motion_(pan|tilt|angle|roll)$)/.test(c.type || '')
    : /^(lighting_|device_intensity)/.test(c.type || '')));
  return { show_id: showId,
    lights: ready.map(({ id, label, type, universe, address, tokens }) => ({ id, label, type, universe, address, layout: tokens })),
    clips: list.map(c => ({ id: c.id, fixtureId: c.fixtureId, type: c.type, startTime: c.startTime, duration: c.duration, value: c.value,
      fadeIn: c.fadeIn, fadeOut: c.fadeOut, curveType: c.curveType, color: c.color, muted: c.muted, isMuted: c.isMuted, disabled: c.disabled,
      ...(c.keys ? { keys: c.keys, keyMode: c.keyMode } : {}) })) };
}
