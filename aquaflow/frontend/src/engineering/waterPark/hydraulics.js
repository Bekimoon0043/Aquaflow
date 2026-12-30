/**
 * hydraulics.js - the water of a water park: what every piece of equipment and every pool needs, the pipes
 * that carry it, the pumps that push it, the filters that clean it and the tanks that hold it.
 *
 * waterParkHydraulics(engineering, options) → {
 *   zones    feature pumps: one per pump the project links (fixture.engineering.pumpId), else one per zone
 *            { id, name, valves, flowLpm, flowM3h, staticM, frictionM, nozzleM, headM, kw, motorKw, main, branches }
 *   pools    { id, name, use, area, volume, turnoverH, filtrationM3h, filters, balanceM3, bathers, pump, suction, return }
 *   pads     the splash pads' collection tank (equipment that stands on dry ground drains to it)
 *   slides   slide water pumps { id, name, lanes, flowLpm, headM, kw, motorKw, pipe }
 *   waves    wave pools: { pool, heightM, periodS, wavelengthM, breakDepthM, kw, machines, checks }
 *   rivers   lazy rivers: { pool, speedMs, riverM3s, lapM, lossM, flowLpm (the jets'), jets, jetsPlaced, kw, motorKw }
 *   pipes    the pipe schedule: [{ ref, service, from, to, flowLpm, od, id, velocity, length, frictionM }]
 *   totals   { waterM3, poolM3, tankM3, featureLpm, filtrationM3h, pumpKw, installedKw, makeupM3Day, bathers }
 *   checks   [{ level: "ok" | "warn" | "fail", text }]
 * }
 * Methods: Hazen-Williams friction (PVC-U, C 150), 30 % extra for fittings; velocities ≤ 1.5 m/s suction and
 * ≤ 2.0 m/s delivery; sand filters at 30 m/h; turnover by pool use (parkModel.js POOL_USES), as the usual
 * guidance for public pools (PWTAG / APSP) gives. A preliminary design: the supplier and a pool engineer confirm it.
 * Pure.
 */
import { readPark, poolAt, POOL_USES, r2, r3 } from "./parkModel.js";
import { PLAY_ITEM_BY_ID } from "./catalog.js";

const G = 9.81, num = (v, d = 0) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
const r1 = (v) => Math.round(v * 10) / 10;

/** PVC-U pressure pipe, PN10 (SDR 21): outside diameters, mm. */
export const PIPE_OD = [32, 40, 50, 63, 75, 90, 110, 125, 140, 160, 200, 225, 250, 315, 355, 400, 450, 500];
export const V_SUCTION = 1.5, V_DELIVERY = 2.0, HW_C = 150, FITTINGS = 1.3;
/** Standard motor sizes, kW (IEC). */
export const MOTOR_KW = [0.37, 0.55, 0.75, 1.1, 1.5, 2.2, 3, 4, 5.5, 7.5, 11, 15, 18.5, 22, 30, 37, 45, 55, 75, 90, 110, 132, 160, 200, 250];
/** Sand filter vessels, diameter m. */
export const FILTER_D = [0.9, 1.2, 1.6, 2.0, 2.35, 2.5, 3.0];
export const FILTER_RATE = 30;          // m/h, medium-rate sand
export const BACKWASH = { rate: 45, minutes: 5 };

/** The smallest pipe that carries flowLpm at no more than vmax m/s: { od, id (mm), velocity }. */
export function pipeFor(flowLpm, vmax = V_DELIVERY) {
  const q = Math.max(0, num(flowLpm)) / 60000;
  for (const od of PIPE_OD) { const id = od * (1 - 2 / 21), v = q / ((Math.PI * (id / 1000) ** 2) / 4); if (v <= vmax) return { od, id: r1(id), velocity: r2(v) }; }
  const od = PIPE_OD.at(-1), id = od * (1 - 2 / 21);
  return { od, id: r1(id), velocity: r2(q / ((Math.PI * (id / 1000) ** 2) / 4)), parallel: Math.ceil(q / (vmax * (Math.PI * (id / 1000) ** 2) / 4)) };
}

/** Friction head, m, of flowLpm in lengthM of pipe with inside diameter idMm (Hazen-Williams), fittings included. */
export function frictionM(flowLpm, idMm, lengthM, C = HW_C) {
  const q = Math.max(0, num(flowLpm)) / 60000, d = Math.max(1, num(idMm)) / 1000;
  return r2(FITTINGS * lengthM * (10.67 * q ** 1.852) / (C ** 1.852 * d ** 4.87));
}

/** Shaft power, kW, to lift flowLpm by headM at efficiency eta (larger pumps are better). */
export function pumpKw(flowLpm, headM, eta = null) {
  const q = Math.max(0, num(flowLpm)) / 60000, e = eta || Math.min(0.8, 0.55 + 0.06 * Math.log10(1 + q * 3600));
  return r2((1000 * G * q * Math.max(0, headM)) / e / 1000);
}
/** The standard motor for a shaft power, with 15 % margin. */
export const motorFor = (kw) => MOTOR_KW.find((m) => m >= kw * 1.15) || r1(kw * 1.15);

/** Filters for a flow: the fewest vessels (of one size, up to 2.5 m) that keep the rate ≤ 30 m/h. */
export function filtersFor(m3h) {
  const area = Math.max(0, m3h) / FILTER_RATE;
  for (let n = 1; n <= 12; n++) for (const d of FILTER_D) if (d <= 2.5 && (n * Math.PI * d * d) / 4 >= area) return { count: n, diameterM: d, areaM2: r2((n * Math.PI * d * d) / 4), rateMh: r1(m3h / ((n * Math.PI * d * d) / 4)) };
  return { count: Math.ceil(area / 4.9), diameterM: 2.5, areaM2: r2(Math.ceil(area / 4.9) * 4.9), rateMh: FILTER_RATE };
}

/** Wavelength, m, of a wave of period T s in water depth d m (linear theory, solved by iteration). */
export function wavelength(T, d) {
  const L0 = (G * T * T) / (2 * Math.PI); let L = L0;
  for (let i = 0; i < 50; i++) L = L0 * Math.tanh((2 * Math.PI * Math.max(0.05, d)) / L);
  return r2(L);
}

const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);   // pipes run along the paths, not across

/** Where the plant room is: a pump's place, a model called "plant room", else beside the park. */
function plantOf(park) {
  const pr = park.decor.find((d) => /plant/i.test(d.name));
  if (pr) return { x: pr.x, y: pr.y, name: pr.name };
  const p = park.pumps.find((f) => Number.isFinite(Number(f.x)));
  if (p) return { x: num(p.x), y: num(p.y), name: "Plant room" };
  return { x: park.box.minX - 5, y: park.box.minY - 5, name: "Plant room" };
}

/**
 * The hydraulics of a water park. engineering: the project's engineering object. options: { plant: {x, y} }
 * to put the plant room somewhere else.
 */
export function waterParkHydraulics(engineering = {}, options = {}) {
  const park = readPark(engineering), plant = options.plant || plantOf(park), checks = [], pipes = [];
  const ok = (t) => checks.push({ level: "ok", text: t }), warn = (t) => checks.push({ level: "warn", text: t }), fail = (t) => checks.push({ level: "fail", text: t });
  const pipe = (ref, service, from, to, flowLpm, length, vmax = V_DELIVERY) => { const p = pipeFor(flowLpm, vmax), f = frictionM(flowLpm, p.id, length); const row = { ref, service, from, to, flowLpm: r1(flowLpm), ...p, length: r1(length), frictionM: f }; pipes.push(row); return row; };

  // ── feature pumps: the play nozzles by pump (or zone) ──
  const play = park.fixtures.filter((f) => f?.engineering?.playFeatureId);
  const featureById = new Map(park.features.map((f) => [f.id, f]));
  const byKey = new Map();
  for (const f of play) { const k = f.engineering.pumpId || f.zone || "water-play"; (byKey.get(k) || byKey.set(k, []).get(k)).push(f); }
  const zones = [];
  let zi = 0;
  for (const [key, list] of byKey) {
    zi += 1;
    const pumpFx = park.pumps.find((p) => p.id === key), name = pumpFx?.label || `Feature zone ${zi}`;
    const flow = list.reduce((s, f) => s + num(f.engineering.flowLpm), 0);
    const pts = list.map((f) => featureById.get(f.engineering.playFeatureId) || { x: num(f.x), y: num(f.y), h: 0 });
    const c = { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
    const main = pipe(`M${zi}`, `${name}: delivery main`, plant.name, `${name} manifold`, flow, dist(plant, c) * 1.1 + 6);
    // the branches: one per valve, from the zone's manifold to its equipment
    const branches = list.map((f, i) => { const p = pts[i]; return pipe(`M${zi}.${i + 1}`, `${f.label}`, `${name} manifold`, f.label, num(f.engineering.flowLpm), dist(c, p) + 3); });
    const worst = list.reduce((m, f, i) => { const p = pts[i], e = f.engineering, br = branches[i]; const need = num(p.h) + Math.max(...(e.playOutlets || [{ y: 0 }]).map((o) => num(o.y))) + num(e.pressureBar, 0.5) * 10.197 + br.frictionM; return need > m.need ? { need, f, br } : m; }, { need: 0, f: null, br: null });
    const staticM = 2.5;   // from the low water level in the tank to the deck
    const headM = r1(staticM + main.frictionM + worst.need + 3);   // + 3 m strainer, valve and manifold losses
    const kw = pumpKw(flow, headM);
    zones.push({ id: key, name, valves: list.length, flowLpm: r1(flow), flowM3h: r1(flow * 0.06), staticM, frictionM: r2(main.frictionM + (worst.br?.frictionM || 0)), nozzleM: r1(worst.need - (worst.br?.frictionM || 0)), headM, kw, motorKw: motorFor(kw), main, branches: branches.length, worstValve: worst.f?.label || null });
    if (pumpFx) {
      const m = /(\d+)_(\d+)kw/.exec(pumpFx.type || ""), fitted = m ? Number(`${m[1]}.${m[2]}`) : null;
      if (fitted && fitted < kw) warn(`${name}: the ${fitted} kW pump fitted is smaller than the ${r1(kw)} kW the zone needs (${Math.round(flow)} L/min at ${headM} m).`);
    }
  }

  // ── pools: filtration, filters, balance tanks ──
  const pools = park.pools.filter((p) => p.use !== "pad").map((p, i) => {
    const U = POOL_USES[p.use], turnoverH = num(engineering.turnover?.[p.id], U.turnoverH);
    const m3h = r1(p.volume / turnoverH), filters = filtersFor(m3h), bathers = Math.floor(p.area / U.m2PerBather);
    const backwashM3 = r1(filters.areaM2 * BACKWASH.rate * (BACKWASH.minutes / 60));
    const surge = p.use === "wave" ? p.area * num(p.waves?.heightM, 1) * 0.12 : p.perimeter * 0.04;
    const balanceM3 = r1((0.075 * bathers + surge + backwashM3) * 1.1);
    const c = p.outer.reduce((s, q) => ({ x: s.x + q.x / p.outer.length, y: s.y + q.y / p.outer.length }), { x: 0, y: 0 }), run = dist(plant, c) + 10;
    const lpm = m3h * 1000 / 60;
    const suction = pipe(`P${i + 1}S`, `${p.name}: main drain and gutter to balance tank`, p.name, "Balance tank", lpm, run, V_SUCTION);
    const ret = pipe(`P${i + 1}R`, `${p.name}: treated water return`, "Filters", p.name, lpm, run + p.perimeter * 0.5);
    const headM = r1(3 + suction.frictionM + ret.frictionM + 6 + 2 + 3);   // static, pipes, filters (6), heat exchanger (2), inlets and valves (3)
    const kw = pumpKw(lpm, headM);
    return { id: p.id, name: p.name, use: p.use, label: p.label, area: p.area, perimeter: p.perimeter, depth: p.depth, volume: p.volume, turnoverH, filtrationM3h: m3h, filters, bathers, balanceM3, backwashM3,
      pump: { flowLpm: r1(lpm), headM, kw, motorKw: motorFor(kw), duty: "duty + standby" }, suction, return: ret };
  });

  // ── the splash pads: the equipment on dry ground drains to one collection tank ──
  const dry = play.filter((f) => { const p = featureById.get(f.engineering.playFeatureId); return p && !poolAt(park, p.x, p.y); });
  const padFlow = dry.reduce((s, f) => s + num(f.engineering.flowLpm), 0);
  let pads = null;
  if (dry.length) {
    const pipeworkM3 = zones.reduce((s, z) => s + (Math.PI * (z.main.id / 1000) ** 2 / 4) * z.main.length, 0);
    // the tank holds 3 minutes of the pads' flow, what drains back from the pipes, a filter backwash and 2 m³ reserve
    const treatM3h = r1(Math.max((padFlow * 3 / 1000 + pipeworkM3 + 2) / POOL_USES.pad.turnoverH, padFlow * 0.06));
    const filters = filtersFor(treatM3h), backwashM3 = r1(filters.areaM2 * BACKWASH.rate * (BACKWASH.minutes / 60));
    const tankM3 = r1(padFlow * 3 / 1000 + pipeworkM3 + backwashM3 + 2);
    pads = { valves: dry.length, flowLpm: r1(padFlow), tankM3, treatmentM3h: treatM3h, filters, backwashM3,
      drain: pipe("SP-D", "Splash pad drains to collection tank", "Splash pad drains", "Collection tank", padFlow, 25, 0.9) };
    ok(`Splash pads: ${dry.length} valves drain to a ${tankM3} m³ collection tank, treated at ${treatM3h} m³/h before it is used again.`);
  }

  // ── slides: water down every lane ──
  const slides = park.features.filter((f) => f.catalog?.eng?.slide).map((f, i) => {
    const s = f.catalog.eng.slide, flow = s.flowLpm * s.lanes, len = dist(plant, f) + s.platformM + 8;
    const p = pipe(`S${i + 1}`, `${f.name}: slide water`, plant.name, `${f.name} start tub`, flow, len);
    const headM = r1(s.platformM * num(f.scale, 1) + 1.5 + p.frictionM + 2.5 + 2);   // platform, start tub, pipe, strainer, a 2 m spout
    const kw = pumpKw(flow, headM), landing = poolAt(park, f.x, f.y);
    return { id: f.id, name: f.name, kind: s.kind, lanes: s.lanes, platformM: s.platformM, flowLpm: r1(flow), headM, kw, motorKw: motorFor(kw), pipe: p, ridersPerHour: s.ridersPerHour, landing: landing?.name || null };
  });

  // ── wave pools ──
  const machines = park.features.filter((f) => f.catalog?.eng?.wave);
  const waves = park.pools.filter((p) => p.use === "wave").map((p) => {
    const W = p.waves, mine = machines.filter((m) => dist(m, p.outer.reduce((s, q) => ({ x: s.x + q.x / p.outer.length, y: s.y + q.y / p.outer.length }), { x: 0, y: 0 })) < Math.sqrt(p.area) * 1.5);
    const front = mine.reduce((s, m) => s + m.catalog.eng.wave.frontM, 0), kw = mine.reduce((s, m) => s + m.catalog.eng.wave.chambers * m.catalog.eng.wave.kwPerChamber, 0);
    const L = wavelength(W.periodS, p.deep), breakDepthM = r2(W.heightM / 0.78);
    const out = { pool: p.name, heightM: W.heightM, periodS: W.periodS, wavelengthM: L, breakDepthM, deepM: p.deep, machines: mine.length, frontM: front, kw };
    if (!mine.length) fail(`${p.name}: no wave machine stands at it (Water park → Pool equipment → Wave Machine).`);
    else ok(`${p.name}: ${mine.length} wave machine${mine.length > 1 ? "s" : ""}, ${front} m of front, ${kw} kW: ${W.heightM} m waves every ${W.periodS} s, ${L} m apart; they break where the water is ${breakDepthM} m deep.`);
    if (p.deep < W.heightM * 1.6) warn(`${p.name}: the deep end (${p.deep} m) is shallow for ${W.heightM} m waves: they break at once. Make it ${r1(W.heightM * 1.8)} m deep or lower the waves.`);
    return out;
  });

  // ── lazy rivers ──
  const jets = park.features.filter((f) => f.catalog?.eng?.current);
  // The jets do not pump the river round: they push it. Their momentum (ρ q v) holds the river's friction over one
  // lap (Manning, n 0.025 with bathers and tubes in it), so they carry a fraction of the river's own flow.
  const rivers = park.pools.filter((p) => p.use === "river").map((p) => {
    const C = p.current, w = C.widthM, d = p.depth, A = w * d, R = A / (w + 2 * d), lap = p.perimeter / 2;
    const slope = ((0.025 * C.speedMs) / R ** (2 / 3)) ** 2, lossM = slope * lap, force = 1000 * G * A * lossM;
    const JET = PLAY_ITEM_BY_ID.get("river_current_jet").eng.current, vJet = 6, jetQ = force / (1000 * vJet);
    const need = Math.max(2, Math.ceil((jetQ * 60000) / JET.flowLpm)), flowLpm = r1(need * JET.flowLpm);
    const placed = jets.filter((j) => poolAt(park, j.x, j.y) === p || p.outer.some((q) => Math.hypot(q.x - j.x, q.y - j.y) < 1.5)).length;
    const kw = pumpKw(flowLpm, (vJet * vJet) / (2 * G) + 3);
    if (placed < need) warn(`${p.name}: a ${C.speedMs} m/s current (${w} × ${d} m, ${Math.round(lap)} m a lap) needs ${need} current jets of ${JET.flowLpm} L/min; ${placed} are placed.`);
    else ok(`${p.name}: ${placed} current jets keep it flowing at ${C.speedMs} m/s; a lap takes ${Math.round(lap / C.speedMs / 60 * 10) / 10} min.`);
    return { pool: p.name, widthM: w, depthM: d, speedMs: C.speedMs, riverM3s: r2(A * C.speedMs), lapM: r1(lap), lossM: r3(lossM), flowLpm, jets: need, jetsPlaced: placed, kw, motorKw: motorFor(kw), lapS: Math.round(lap / C.speedMs) };
  });

  // ── checks ──
  for (const z of zones) {
    if (z.main.velocity > V_DELIVERY) fail(`${z.name}: the main is too small even at ${z.main.od} mm: run two.`);
    if (z.headM > 60) warn(`${z.name}: ${z.headM} m of head is high for play equipment: check the worst valve (${z.worstValve}).`);
  }
  for (const p of pools) if (p.filters.rateMh > FILTER_RATE) warn(`${p.name}: the filters run at ${p.filters.rateMh} m/h, over ${FILTER_RATE}.`);
  for (const p of pools) if (p.use === "kids" && p.depth > 0.6) warn(`${p.name}: ${p.depth} m is deep for a children's pool (0.6 m at most).`);
  if (!pools.length && !pads) warn("No pools or splash pads to treat.");

  const poolM3 = pools.reduce((s, p) => s + p.volume, 0), tankM3 = pools.reduce((s, p) => s + p.balanceM3, 0) + (pads?.tankM3 || 0);
  const all = [...zones, ...pools.map((p) => p.pump), ...slides];
  const pumpKwSum = all.reduce((s, x) => s + x.kw, 0) + waves.reduce((s, w) => s + w.kw, 0) + rivers.reduce((s, r) => s + r.kw, 0);
  const installed = all.reduce((s, x) => s + x.motorKw, 0) + waves.reduce((s, w) => s + w.kw, 0) + rivers.reduce((s, r) => s + r.motorKw, 0);
  const area = pools.reduce((s, p) => s + p.area, 0), bathers = pools.reduce((s, p) => s + p.bathers, 0);
  const makeup = r1(area * 0.006 + pools.reduce((s, p) => s + p.backwashM3, 0) + (pads?.backwashM3 || 0) + bathers * 4 * 0.03);
  ok(`${r1(poolM3)} m³ of pool water and ${r1(tankM3)} m³ in the tanks; about ${makeup} m³ of fresh water a day (evaporation, backwash, carry-out).`);
  return { plant, zones, pools, pads, slides, waves, rivers, pipes,
    totals: { waterM3: r1(poolM3 + tankM3), poolM3: r1(poolM3), tankM3: r1(tankM3), featureLpm: r1(zones.reduce((s, z) => s + z.flowLpm, 0)), filtrationM3h: r1(pools.reduce((s, p) => s + p.filtrationM3h, 0) + (pads?.treatmentM3h || 0)),
      slideLpm: r1(slides.reduce((s, x) => s + x.flowLpm, 0)), pumpKw: r1(pumpKwSum), installedKw: r1(installed), makeupM3Day: makeup, bathers, pipeM: r1(pipes.reduce((s, p) => s + p.length, 0)) },
    checks };
}
