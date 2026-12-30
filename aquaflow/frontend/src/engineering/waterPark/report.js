/**
 * report.js - the whole engineering of a water park in one go, and its report.
 *
 * waterParkDesign(engineering, { windMs, soilKpa, prices }) → { park, hydraulics, structure, cost, checks }
 * waterParkReportHtml(design, { date }) → a printable HTML report: the summary, the checks, the pools, the water
 *   (pumps, filters, tanks, pipes), the structure (columns, footings, canopies, slabs) and the bill of quantities.
 * Pure.
 */
import { readPark, POOL_USES } from "./parkModel.js";
import { waterParkHydraulics } from "./hydraulics.js";
import { waterParkStructure } from "./structure.js";
import { waterParkCost } from "./cost.js";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const money = (v) => Math.round(v).toLocaleString("en-US");

export function waterParkDesign(engineering = {}, options = {}) {
  const e = engineering.engineering && !engineering.basins ? engineering.engineering : engineering;
  const park = readPark(e), hydraulics = waterParkHydraulics(e, options), structure = waterParkStructure(e, options), cost = waterParkCost(e, { hydraulics, structure, prices: options.prices });
  return { park, hydraulics, structure, cost, checks: [...hydraulics.checks, ...structure.checks] };
}

/** The short numbers of a design, for a panel: [[label, value]]. */
export function designSummary(d) {
  const H = d.hydraulics.totals, S = d.structure.totals;
  return [
    ["Equipment", `${d.park.features.length} pieces · ${d.park.fixtures.filter((f) => f.engineering?.playFeatureId).length} valves`],
    ["Pools", `${d.park.pools.length} · ${H.poolM3} m³ · ${H.bathers} bathers at once`],
    ["Tanks", `${H.tankM3} m³`],
    ["Feature water", `${Math.round(H.featureLpm)} L/min (${Math.round(H.featureLpm * 0.06)} m³/h)`],
    ["Filtration", `${H.filtrationM3h} m³/h`],
    ["Slides", `${Math.round(H.slideLpm)} L/min`],
    ["Pumps", `${H.pumpKw} kW used · ${H.installedKw} kW installed`],
    ["Pipes", `${Math.round(H.pipeM)} m`],
    ["Fresh water", `${H.makeupM3Day} m³ a day`],
    ["Footings", `${S.footings} pads · ${S.concreteM3} m³ concrete · ${Math.round(S.steelKg / 100) / 10} t steel`],
    ["Cost", `${d.cost.currency} ${money(d.cost.total)} (works ${money(d.cost.subtotal)})`],
  ];
}

const tbl = (head, rows) => `<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td${typeof c === "number" ? ' class="n"' : ""}>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

export function waterParkReportHtml(d, { date = new Date().toISOString().slice(0, 10) } = {}) {
  const H = d.hydraulics, S = d.structure, C = d.cost;
  const body = [
    `<h1>${esc(d.park.name)}</h1><p class="sub">Water park engineering report · ${esc(date)} · made by AquaFlow from the 3D design · preliminary, not for construction</p>`,
    `<h2>Summary</h2>${tbl(["", ""], designSummary(d))}`,
    `<h2>Checks</h2><ul>${d.checks.map((c) => `<li class="${c.level}">${esc(c.text)}</li>`).join("")}</ul>`,
    `<h2>Pools</h2>${tbl(["Pool", "Use", "Area m²", "Perimeter m", "Depth m", "Volume m³", "Turnover h", "Filtration m³/h", "Filters", "Balance tank m³", "Bathers"], H.pools.map((p) => [p.name, POOL_USES[p.use].label, p.area, p.perimeter, p.depth, p.volume, p.turnoverH, p.filtrationM3h, `${p.filters.count} × Ø${p.filters.diameterM} m (${p.filters.rateMh} m/h)`, p.balanceM3, p.bathers]))}`,
    H.pads ? `<h3>Splash pads</h3><p>${H.pads.valves} valves, ${Math.round(H.pads.flowLpm)} L/min, drain to a ${H.pads.tankM3} m³ collection tank; treated at ${H.pads.treatmentM3h} m³/h through ${H.pads.filters.count} × Ø${H.pads.filters.diameterM} m filters.</p>` : "",
    H.waves.length ? `<h3>Wave pools</h3>${tbl(["Pool", "Wave m", "Period s", "Wavelength m", "Breaks at m", "Machines", "kW"], H.waves.map((w) => [w.pool, w.heightM, w.periodS, w.wavelengthM, w.breakDepthM, w.machines, w.kw]))}` : "",
    H.rivers.length ? `<h3>Lazy rivers</h3>${tbl(["River", "Width m", "Depth m", "Speed m/s", "River m³/s", "Lap m", "Jets", "Jets placed", "Jet flow L/min", "kW"], H.rivers.map((r) => [r.pool, r.widthM, r.depthM, r.speedMs, r.riverM3s, r.lapM, r.jets, r.jetsPlaced, r.flowLpm, r.kw]))}` : "",
    `<h2>Pumps</h2>${tbl(["Pump", "Flow L/min", "Head m", "Shaft kW", "Motor kW", "Main"], [...H.zones.map((z) => [z.name, z.flowLpm, z.headM, z.kw, z.motorKw, `Ø${z.main.od} mm, ${z.main.velocity} m/s, ${z.main.length} m`]), ...H.slides.map((s) => [`${s.name}: slide water`, s.flowLpm, s.headM, s.kw, s.motorKw, `Ø${s.pipe.od} mm`]), ...H.pools.map((p) => [`${p.name}: circulation (duty + standby)`, p.pump.flowLpm, p.pump.headM, p.pump.kw, p.pump.motorKw, `suction Ø${p.suction.od}, return Ø${p.return.od}`])])}`,
    `<h2>Pipe schedule</h2>${tbl(["Ref", "Service", "Flow L/min", "OD mm", "ID mm", "m/s", "Length m", "Friction m"], H.pipes.map((p) => [p.ref, p.service, p.flowLpm, p.od, p.id, p.velocity, p.length, p.frictionM]))}`,
    `<h2>Structure</h2><p>Wind ${S.basis.windMs} m/s (qp ${S.basis.qpKpa} kPa at 5 m) · soil ${S.basis.soilKpa} kPa · ${esc(S.basis.concrete)} · ${esc(S.basis.steel)}</p>${tbl(["Ref", "Item", "Kind", "H m", "N kN", "M kNm", "Section", "Used", "Pad B m", "Depth m", "kPa", "Overturning", "Base plate", "Anchors"], S.members.map((m) => [m.ref, m.owner, m.kind, m.heightM, m.N, m.M, m.section, `${Math.round(m.util * 100)} %`, m.footing.B, m.footing.D, m.footing.bearingKpa, m.footing.fos, m.plate, m.bolts]))}`,
    S.canopies.length ? `<h3>Canopies</h3>${tbl(["Canopy", "Kind", "Area m²", "Wind kN", "Corner kN", "Shackle", "Turnbuckle"], S.canopies.map((c) => [c.name, c.kind, c.areaM2, c.windKn, c.cornerKn, c.shackle, c.turnbuckle]))}` : "",
    `<h3>Slabs and pool shells</h3>${tbl(["Slab", "Wall mm", "Floor mm", "Concrete m³", "Bars kg"], S.slabs.map((s) => [s.name, s.wallMm, s.floorMm, s.concreteM3, s.rebarKg]))}`,
    `<h2>Bill of quantities (${esc(C.currency)}, indicative)</h2>${tbl(["Section", "Item", "Qty", "Unit", "Rate", "Amount"], C.lines.map((l) => [l.section, l.item, l.qty, l.unit, l.rate, money(l.amount)]))}${tbl(["", "Amount"], [...C.sections.map((s) => [s.section, money(s.amount)]), ["Works", money(C.subtotal)], ...C.addOns.map((a) => [`${a.item} (${a.pct} %)`, money(a.amount)]), ["TOTAL", money(C.total)]])}<p class="sub">${C.notes.map(esc).join(" ")}</p>`,
  ].join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(d.park.name)}: engineering report</title><style>body{font:12px/1.45 Arial,Helvetica,sans-serif;color:#1a1a1a;max-width:1100px;margin:24px auto;padding:0 16px}h1{font-size:22px;margin:0}h2{font-size:16px;margin:22px 0 6px;border-bottom:2px solid #1a1a1a}h3{font-size:13px;margin:14px 0 4px}.sub{color:#555}table{border-collapse:collapse;width:100%;margin:4px 0 10px}th,td{border:1px solid #ccd;padding:2px 5px;text-align:left}th{background:#e8eef2}td.n{text-align:right}li.ok{color:#215a2a}li.warn{color:#8a5a00}li.fail{color:#a01818;font-weight:700}@media print{h2{page-break-after:avoid}}</style></head><body>${body}</body></html>`;
}
