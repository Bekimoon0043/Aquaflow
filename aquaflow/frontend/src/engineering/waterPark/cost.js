/**
 * cost.js - the bill of quantities and the cost of a water park, from its design: the equipment placed, the
 * pools and their shells, the pipes, pumps and filters the hydraulics chose, the steel and concrete the
 * structure needs, the land (terrain.js) and the buildings.
 *
 * waterParkCost(engineering, { hydraulics, structure, prices, currency }) → {
 *   currency, lines: [{ section, code, item, qty, unit, rate, amount, basis }],
 *   sections: [{ section, amount }], subtotal, addOns: [{ item, pct, amount }], total, notes
 * }
 *
 * The rates are INDICATIVE (2026, supply and install, USD, a mid-range market): a budget to compare designs
 * with, not a tender. Every rate can be replaced: prices = { [code]: rate } (engineering.cost_prices keeps the
 * project's own), equipment by item id ("equip:<id>").
 * Pure.
 */
import { readPark, r2 } from "./parkModel.js";
import { landscapeQuantities, landscapeOf } from "./terrain.js";
import { waterParkHydraulics } from "./hydraulics.js";
import { waterParkStructure } from "./structure.js";

const num = (v, d = 0) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
const r0 = (v) => Math.round(v);

/** The price book: code → { item, unit, rate, section }. */
export const PRICE_BOOK = {
  // earthworks and site
  "ew.excavate": { section: "Earthworks", item: "Excavation for pools, tanks and footings", unit: "m³", rate: 14 },
  "ew.cut": { section: "Earthworks", item: "Site grading: cut", unit: "m³", rate: 6 },
  "ew.fill": { section: "Earthworks", item: "Site grading: compacted fill", unit: "m³", rate: 11 },
  // concrete
  "rc.concrete": { section: "Concrete and structure", item: "Concrete C30/37, supplied and placed", unit: "m³", rate: 185 },
  "rc.rebar": { section: "Concrete and structure", item: "Reinforcing bars B500, fixed", unit: "kg", rate: 1.6 },
  "rc.formwork": { section: "Concrete and structure", item: "Formwork to pool walls", unit: "m²", rate: 38 },
  "st.steel": { section: "Concrete and structure", item: "Structural steel S355, galvanised, fabricated and erected", unit: "kg", rate: 4.8 },
  "st.bolt": { section: "Concrete and structure", item: "Anchor bolts with base plate grout", unit: "nr", rate: 32 },
  // pools
  "pl.waterproof": { section: "Pools", item: "Pool waterproofing membrane", unit: "m²", rate: 22 },
  "pl.tiles": { section: "Pools", item: "Pool mosaic tiles, floor and walls", unit: "m²", rate: 68 },
  "pl.gutter": { section: "Pools", item: "Overflow gutter with grating", unit: "m", rate: 145 },
  "pl.wave": { section: "Pools", item: "Wave machine chamber (fan, valves, controls)", unit: "kW", rate: 2400 },
  "pl.jet": { section: "Pools", item: "Lazy river current jet with booster pump", unit: "nr", rate: 9500 },
  // water treatment and pipework
  "wt.pump": { section: "Pumps and water treatment", item: "Pump with motor and VFD", unit: "kW", rate: 620 },
  "wt.pumpBase": { section: "Pumps and water treatment", item: "Pump set (base, valves, strainer, gauges)", unit: "nr", rate: 1800 },
  "wt.filter": { section: "Pumps and water treatment", item: "Sand filter vessel with media and valves", unit: "m²", rate: 4200 },
  "wt.tank": { section: "Pumps and water treatment", item: "Balance / collection tank, built in concrete", unit: "m³", rate: 420 },
  "wt.dosing": { section: "Pumps and water treatment", item: "Chemical dosing and controller (per pool or pad system)", unit: "nr", rate: 9500 },
  "wt.uv": { section: "Pumps and water treatment", item: "UV disinfection", unit: "m³/h", rate: 75 },
  "pp.pipe": { section: "Pipework and valves", item: "PVC-U pipe PN10 with fittings, laid", unit: "m·mm", rate: 0.42 },
  "pp.valve": { section: "Pipework and valves", item: "Play valve (actuated) with manifold port", unit: "nr", rate: 420 },
  "pp.drain": { section: "Pipework and valves", item: "Splash pad drain with grating", unit: "nr", rate: 160 },
  // surfaces and landscape
  "sf.deck": { section: "Surfaces and landscape", item: "Pool deck finish, non-slip paving", unit: "m²", rate: 48 },
  "sf.pad": { section: "Surfaces and landscape", item: "Splash pad safety surface (coloured)", unit: "m²", rate: 88 },
  "sf.lawn": { section: "Surfaces and landscape", item: "Lawn: topsoil and turf", unit: "m²", rate: 9 },
  "ls.road": { section: "Surfaces and landscape", item: "Asphalt road on sub-base", unit: "m²", rate: 42 },
  "ls.kerb": { section: "Surfaces and landscape", item: "Precast concrete kerb", unit: "m", rate: 30 },
  "ls.line": { section: "Surfaces and landscape", item: "Road and bay markings", unit: "m", rate: 3 },
  "ls.path": { section: "Surfaces and landscape", item: "Footpath", unit: "m²", rate: 46 },
  "ls.bed": { section: "Surfaces and landscape", item: "Planting bed: soil, mulch, edging", unit: "m²", rate: 32 },
  "ls.plant": { section: "Surfaces and landscape", item: "Shrubs and flowers", unit: "nr", rate: 14 },
  "ls.hedge": { section: "Surfaces and landscape", item: "Hedge plants", unit: "m", rate: 38 },
  "ls.tree": { section: "Surfaces and landscape", item: "Trees, semi-mature, planted", unit: "nr", rate: 480 },
  // buildings
  "bd.changing": { section: "Buildings", item: "Changing rooms", unit: "m²", rate: 1150 },
  "bd.cafe": { section: "Buildings", item: "Café", unit: "m²", rate: 1350 },
  "bd.plant": { section: "Buildings", item: "Plant room", unit: "m²", rate: 950 },
  "bd.other": { section: "Buildings", item: "Other buildings", unit: "m²", rate: 1000 },
  // add-ons, % of the works
  "add.mep": { section: "Add-ons", item: "Electrical, lighting and controls", unit: "%", rate: 9 },
  "add.prelim": { section: "Add-ons", item: "Preliminaries and site set-up", unit: "%", rate: 8 },
  "add.design": { section: "Add-ons", item: "Design and engineering fees", unit: "%", rate: 7 },
  "add.contingency": { section: "Add-ons", item: "Contingency", unit: "%", rate: 10 },
};

/** Indicative prices of the equipment (supply, delivery and installation), USD each. */
export const EQUIPMENT_PRICE = {
  body_slide_tower: 165000, tube_slide: 230000, mat_racer: 280000, octopus_slide: 48000, toddler_slide: 7500,
  strawberry: 26000, pineapple: 28000, grape: 26000, rattle_tumble_bucket: 21000, six_bucket_spray: 26000, leaf_rattles_turning_buckets: 19000,
  two_bucket_spray: 9500, rattlesnake_small_tipping_bucket: 9000, water_droplet: 12500, water_mill: 15000, sailing_combination: 38000,
  wave_machine: 0, river_current_jet: 0,   // priced by their power and number (pl.wave, pl.jet)
  floor_jet: 750, floor_jet_ring: 5200, floor_geyser: 1100, mist_ring: 2600, jumping_jets: 9800, bubbler_row: 4200, tiered_fountain: 18500,
  parasol: 1150, shade_sail: 9800, sun_lounger: 290, bench: 680, palm_tree: 1400, pool_fence: 270, lifeguard_chair: 1900, pool_ladder: 950,
  entrance_gate: 46000, ticket_kiosk: 24000, food_kiosk: 16000, toilet_block: 52000, lamp_post: 1300, parked_car: 0,
};
/** A price for equipment the list does not name: by its kind and size. */
export function equipmentPrice(f, prices = {}) {
  const own = prices[`equip:${f.item}`];
  if (Number.isFinite(Number(own))) return Number(own);
  if (EQUIPMENT_PRICE[f.item] !== undefined) return EQUIPMENT_PRICE[f.item];
  const s = f.summary || {}, H = num(s.heightM, 2);
  return r0(Math.max(1500, 1800 + 2600 * H + 60 * num(s.outlets) + 4500 * num(s.buckets) + 2500 * num(s.spinners)));
}

/** Building floor areas from the library's models, m². */
const BUILDING_M2 = { "venue:building-small": 140, "venue:building-medium": 320, "venue:building-large": 650 };

/**
 * The cost of a water park. options: { hydraulics, structure (results, else worked out here), prices
 * ({ code: rate }), currency ("USD"), addOns (false to leave them out) }.
 */
export function waterParkCost(engineering = {}, options = {}) {
  const e = engineering.engineering && !engineering.basins ? engineering.engineering : engineering;
  const park = readPark(e), H = options.hydraulics || waterParkHydraulics(e), S = options.structure || waterParkStructure(e);
  const prices = { ...(e.cost_prices || {}), ...(options.prices || {}) }, rate = (code) => (Number.isFinite(Number(prices[code])) ? Number(prices[code]) : PRICE_BOOK[code].rate);
  const lines = [];
  const line = (code, qty, { item = null, basis = "", rateOf = null } = {}) => {
    if (!(qty > 0)) return;
    const b = PRICE_BOOK[code] || { section: "Equipment", item: code, unit: "nr" }, r = rateOf ?? rate(code);
    lines.push({ section: b.section, code, item: item || b.item, qty: r2(qty), unit: b.unit, rate: r, amount: r0(qty * r), basis });
  };

  // equipment, grouped by item
  const byItem = new Map();
  for (const f of park.features) { const k = f.item; (byItem.get(k) || byItem.set(k, []).get(k)).push(f); }
  for (const [id, list] of byItem) {
    const f = list[0], p = equipmentPrice(f, prices);
    if (!(p > 0)) continue;
    lines.push({ section: f.catalog.dry ? "Park furniture and facilities" : "Water play equipment", code: `equip:${id}`, item: `${f.catalog.name} (${f.catalog.size})`, qty: list.length, unit: "nr", rate: p, amount: r0(p * list.length), basis: f.catalog.material });
  }

  // pools: excavation, shells, finishes
  const shellBy = new Map(S.slabs.map((s) => [s.name, s]));
  let excav = 0;
  for (const p of park.pools) {
    const sh = shellBy.get(p.name), tiles = p.area + p.perimeter * p.deep;
    excav += p.area * (p.deep + 0.5) * 1.15;
    line("pl.waterproof", tiles * 1.05, { item: `Waterproofing: ${p.name}`, basis: `${p.area} m² floor, ${r2(p.perimeter * p.deep)} m² walls` });
    line("pl.tiles", tiles, { item: `Mosaic tiles: ${p.name}` });
    line("pl.gutter", p.perimeter, { item: `Overflow gutter: ${p.name}` });
    if (sh) { line("rc.formwork", sh.formworkM2, { item: `Wall formwork: ${p.name}` }); }
  }
  for (const w of H.waves) line("pl.wave", w.kw, { item: `Wave machine: ${w.pool}`, basis: `${w.machines} machine(s), ${w.heightM} m waves every ${w.periodS} s` });
  for (const r of H.rivers) line("pl.jet", Math.max(r.jets, r.jetsPlaced), { item: `Current jets: ${r.pool}`, basis: `${r.speedMs} m/s, ${Math.round(r.flowLpm)} L/min` });

  // concrete and steel (structure.js)
  const tanks = H.totals.tankM3;
  excav += S.members.reduce((a, m) => a + m.footing.volumeM3 * 1.3, 0) + tanks * 1.4;
  line("ew.excavate", excav, { basis: "pools + 0.5 m, footings, tanks" });
  line("rc.concrete", S.totals.concreteM3, { basis: `${S.totals.footings} footings, ${S.slabs.length} slabs and shells` });
  line("rc.rebar", S.totals.rebarKg);
  line("st.steel", S.totals.steelKg, { basis: "columns, masts, slide supports" });
  line("st.bolt", S.totals.anchorBolts);

  // pumps, filters, tanks, treatment (hydraulics.js)
  const pumps = [...H.zones, ...H.pools.map((p) => ({ ...p.pump, name: `${p.name} circulation` })), ...H.slides];
  for (const p of pumps) line("wt.pump", p.motorKw * (p.duty ? 2 : 1), { item: `Pump: ${p.name}`, basis: `${Math.round(p.flowLpm)} L/min at ${p.headM} m${p.duty ? ", duty + standby" : ""}` });
  line("wt.pumpBase", pumps.length + H.pools.length, { basis: "one set a pump, standby pumps included" });
  const filterM2 = H.pools.reduce((a, p) => a + p.filters.areaM2, 0) + (H.pads?.filters.areaM2 || 0);
  line("wt.filter", filterM2, { basis: `${H.pools.reduce((a, p) => a + p.filters.count, 0) + (H.pads?.filters.count || 0)} vessels at ≤ 30 m/h` });
  line("wt.tank", tanks, { basis: "balance tanks and the splash pad collection tank" });
  line("wt.dosing", H.pools.length + (H.pads ? 1 : 0));
  line("wt.uv", H.totals.filtrationM3h);
  line("pp.pipe", H.pipes.reduce((a, p) => a + p.length * p.od, 0), { basis: `${Math.round(H.totals.pipeM)} m in ${new Set(H.pipes.map((p) => p.od)).size} sizes` });
  line("pp.valve", H.zones.reduce((a, z) => a + z.valves, 0));
  line("pp.drain", Math.ceil((H.pads?.valves || 0) / 3));

  // surfaces
  const pav = S.slabs.find((s) => /deck/i.test(s.name));
  if (pav) line("sf.deck", pav.areaM2);
  const pads = park.surfaces.filter((s) => s.type === "paving" && /pad/i.test(`${s.label} ${s.id}`)).reduce((a, s) => a + s.area, 0);
  line("sf.pad", pads);
  const lawn = park.surfaces.filter((s) => s.type === "grass" && s.area < 20000).reduce((a, s) => a + s.area, 0);
  line("sf.lawn", lawn);

  // the land: terrain, roads, beds, hedges, trees (terrain.js)
  for (const m of e.site_models || []) {
    const q = landscapeQuantities(landscapeOf(m.props));
    if (!q) continue;
    if (q.kind === "terrain") { line("ew.cut", q.cutM3, { basis: "grading to the platform" }); line("ew.fill", q.fillM3); line("sf.lawn", Math.min(q.areaM2, 60000) * 0.25, { item: "Lawn on the graded banks", basis: "a quarter of the land round the park" }); }
    if (q.kind === "road") { line("ls.road", q.areaM2, { item: `Road: ${m.name}` }); line("ls.kerb", q.kerbM); line("ls.line", q.lineM); }
    if (q.kind === "parking") { line("ls.road", q.areaM2, { item: `Car park: ${m.name} (${q.bays} bays)` }); line("ls.line", q.lineM); }
    if (q.kind === "path") line("ls.path", q.areaM2, { item: `Footpath: ${m.name} (${q.surface})` });
    if (q.kind === "bed") { line("ls.bed", q.areaM2, { item: `Planting bed: ${m.name}` }); line("ls.plant", q.count, { item: `Plants (${q.plants})` }); }
    if (q.kind === "hedge") line("ls.hedge", q.lengthM, { item: `Hedge: ${m.name}` });
  }
  line("ls.tree", park.decor.filter((d) => /tree/i.test(d.assetId || "")).length);

  // buildings: by their names
  for (const d of park.decor.filter((x) => /building/i.test(x.assetId || ""))) {
    const area = BUILDING_M2[d.assetId] || 200, code = /chang/i.test(d.name) ? "bd.changing" : /caf|restaurant|food/i.test(d.name) ? "bd.cafe" : /plant/i.test(d.name) ? "bd.plant" : "bd.other";
    line(code, area, { item: `${PRICE_BOOK[code].item}: ${d.name}`, basis: `${area} m² floor` });
  }

  // totals by section, then the add-ons
  const order = ["Water play equipment", "Pools", "Pumps and water treatment", "Pipework and valves", "Concrete and structure", "Earthworks", "Surfaces and landscape", "Park furniture and facilities", "Buildings"];
  const merged = new Map();
  for (const l of lines) {
    const k = `${l.section}|${l.code}|${l.item}`;
    if (merged.has(k)) { const m = merged.get(k); m.qty = r2(m.qty + l.qty); m.amount += l.amount; } else merged.set(k, { ...l });
  }
  const all = [...merged.values()].sort((a, b) => order.indexOf(a.section) - order.indexOf(b.section));
  const sections = order.map((sec) => ({ section: sec, amount: all.filter((l) => l.section === sec).reduce((a, l) => a + l.amount, 0) })).filter((s) => s.amount > 0);
  const subtotal = sections.reduce((a, s) => a + s.amount, 0);
  const addOns = options.addOns === false ? [] : ["add.mep", "add.prelim", "add.design", "add.contingency"].map((code) => ({ code, item: PRICE_BOOK[code].item, pct: rate(code), amount: 0 }));
  let running = subtotal;
  for (const a of addOns) { a.amount = r0((a.code === "add.contingency" ? running : subtotal) * (a.pct / 100)); running += a.amount; }
  return { currency: options.currency || e.cost_currency || "USD", lines: all, sections, subtotal, addOns, total: running,
    perM2: park.pools.length ? r0(running / Math.max(1, park.surfaces.filter((s) => s.type === "paving").reduce((a, s) => Math.max(a, s.area), 0))) : null,
    notes: ["Indicative 2026 rates, supply and install, mid-range market. Replace them with quotes (engineering.cost_prices) before a budget is fixed.", "Quantities come from the design: the hydraulics (pumps, filters, pipes), the preliminary structure (concrete, steel) and the landscape."] };
}

/** The bill as CSV text. */
export function costCsv(c) {
  const q = (v) => (typeof v === "string" && /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const rows = [["Section", "Code", "Item", "Quantity", "Unit", `Rate (${c.currency})`, `Amount (${c.currency})`, "Basis"], ...c.lines.map((l) => [l.section, l.code, l.item, l.qty, l.unit, l.rate, l.amount, l.basis]),
    [], ...c.sections.map((s) => ["Subtotal", "", s.section, "", "", "", s.amount, ""]), ["Works", "", "", "", "", "", c.subtotal, ""],
    ...c.addOns.map((a) => ["Add-on", a.code, a.item, a.pct, "%", "", a.amount, ""]), ["TOTAL", "", "", "", "", "", c.total, ""]];
  return rows.map((r) => r.map(q).join(",")).join("\n");
}
