/**
 * drawings.js - the drawing set of a water park, made from its design: A1 sheets as SVG (millimetres), ready to
 * print or save as PDF.
 *
 *   WP-001  Site plan: pools, decks, landscape, buildings, the equipment with its tags, grid, overall dimensions
 *   WP-002  Equipment layout and schedule: tags, zones, flows, pressures, heights, footings
 *   WP-003  Elevations: every kind of equipment from the front, with its height
 *   WP-004  Sections: through every pool (depths, shell, water level) and the typical footing
 *   WP-005  Hydraulic schematic and schedules: pumps, filters, tanks, pipes
 *   WP-006  Structural schedules: columns, masts, footings, base plates, canopy fittings
 *   WP-007  Cost summary
 *
 * drawingSet(engineering, { hydraulics, structure, cost, date }) → [{ number, title, scale, svg }]
 * drawingSetHtml(sheets, title) → one HTML page of all sheets (print it to PDF, one sheet a page).
 * Pure.
 */
import { readPark, POOL_USES } from "./parkModel.js";
import { buildPlayFeature } from "./playFeature.js";
import { bodyBox } from "./structure.js";
import { waterParkHydraulics } from "./hydraulics.js";
import { waterParkStructure } from "./structure.js";
import { waterParkCost } from "./cost.js";
import { landscapeOf, stripEdges, parkingBays } from "./terrain.js";

export const SHEET = { w: 841, h: 594, margin: 10 };   // A1 landscape, mm
const D2R = Math.PI / 180, f1 = (v) => (Math.round(v * 10) / 10).toFixed(1), f2 = (v) => (Math.round(v * 100) / 100).toFixed(2);
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const money = (v) => Math.round(v).toLocaleString("en-US");
const INK = "#1a1a1a", THIN = 0.18, MID = 0.35, BOLD = 0.6, WATER = "#bfe3f2", HATCH = "#7fb5cc";

const t = (x, y, s, { size = 2.5, anchor = "start", weight = 400, fill = INK, rot = 0 } = {}) => `<text x="${f2(x)}" y="${f2(y)}" font-size="${size}" text-anchor="${anchor}" font-weight="${weight}" fill="${fill}"${rot ? ` transform="rotate(${rot} ${f2(x)} ${f2(y)})"` : ""}>${esc(s)}</text>`;
const line = (x1, y1, x2, y2, w = THIN, extra = "") => `<line x1="${f2(x1)}" y1="${f2(y1)}" x2="${f2(x2)}" y2="${f2(y2)}" stroke="${INK}" stroke-width="${w}"${extra}/>`;
const rect = (x, y, w, h, { sw = THIN, fill = "none", stroke = INK, extra = "" } = {}) => `<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${extra}/>`;
const poly = (pts, { sw = THIN, fill = "none", stroke = INK, close = true, extra = "" } = {}) => `<${close ? "polygon" : "polyline"} points="${pts.map(([x, y]) => `${f2(x)},${f2(y)}`).join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${extra}/>`;

/** A dimension line between two paper points, its text the real length (m), offset `off` mm to its left. */
function dim(x1, y1, x2, y2, label, off = 6) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, ax = x1 + nx * off, ay = y1 + ny * off, bx = x2 + nx * off, by = y2 + ny * off;
  const ang = (Math.atan2(dy, dx) * 180) / Math.PI, a = ang > 90 || ang < -90 ? ang + 180 : ang, tick = (x, y) => line(x - 1, y + 1, x + 1, y - 1, MID);
  return [line(x1, y1, ax + nx * 1.5, ay + ny * 1.5), line(x2, y2, bx + nx * 1.5, by + ny * 1.5), line(ax, ay, bx, by), tick(ax, ay), tick(bx, by), t((ax + bx) / 2 + nx * 1.2, (ay + by) / 2 + ny * 1.2, label, { size: 2.2, anchor: "middle", rot: a })].join("");
}

/** The frame, the title block and the notes of a sheet. */
function frame(body, { project, title, number, scale, date, notes = [] }) {
  const { w, h, margin: m } = SHEET, tbW = 180, tbH = 52, x0 = w - m - tbW, y0 = h - m - tbH;
  const tb = [rect(x0, y0, tbW, tbH, { sw: BOLD }), line(x0, y0 + 14, x0 + tbW, y0 + 14), line(x0, y0 + 30, x0 + tbW, y0 + 30), line(x0 + 120, y0 + 30, x0 + 120, y0 + tbH), line(x0 + 120, y0 + 41, x0 + tbW, y0 + 41),
    t(x0 + 3, y0 + 6, "PROJECT", { size: 2 }), t(x0 + 3, y0 + 11.5, project, { size: 4, weight: 700 }), t(x0 + 3, y0 + 18.5, "DRAWING", { size: 2 }), t(x0 + 3, y0 + 26, title, { size: 4.5, weight: 700 }),
    t(x0 + 3, y0 + 35, "Made by AquaFlow from the 3D design. PRELIMINARY: NOT FOR CONSTRUCTION.", { size: 2.2 }), t(x0 + 3, y0 + 40, "Dimensions in metres unless noted. Levels to the pool water level (±0.00).", { size: 2.2 }),
    t(x0 + 3, y0 + 45, "Check all sizes with the suppliers and the engineers before ordering.", { size: 2.2 }), t(x0 + 3, y0 + 50, `Date ${date}`, { size: 2.2 }),
    t(x0 + 123, y0 + 35, "SCALE", { size: 2 }), t(x0 + 123, y0 + 39.5, scale, { size: 3.2, weight: 700 }), t(x0 + 123, y0 + 45, "SHEET", { size: 2 }), t(x0 + 123, y0 + 50.5, number, { size: 4.5, weight: 700 })];
  const nb = notes.length ? [t(x0, y0 - 6 - notes.length * 4.2, "NOTES", { size: 2.8, weight: 700 }), ...notes.map((n, i) => t(x0, y0 - 2 - (notes.length - i) * 4.2, `${i + 1}. ${n}`, { size: 2.3 }))] : [];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}" font-family="Arial, Helvetica, sans-serif"><rect width="${w}" height="${h}" fill="#ffffff"/>${rect(m, m, w - 2 * m, h - 2 * m, { sw: BOLD })}${body}${tb.join("")}${nb.join("")}</svg>`;
}

/** A table at (x, y): columns [{ head, w, key | fn, align }], rows; returns { svg, h }. */
function table(x, y, cols, rows, { size = 2.2, rowH = 4.2, title = null, max = 999 } = {}) {
  const out = [], W = cols.reduce((a, c) => a + c.w, 0), shown = rows.slice(0, max);
  let yy = y;
  if (title) { out.push(t(x, yy + 3.5, title, { size: 3.2, weight: 700 })); yy += 6; }
  out.push(rect(x, yy, W, rowH + 0.8, { fill: "#e8eef2" }));
  let cx = x; for (const c of cols) { out.push(t(cx + 1, yy + rowH - 0.6, c.head, { size, weight: 700 })); cx += c.w; }
  yy += rowH + 0.8;
  shown.forEach((r, i) => {
    if (i % 2) out.push(rect(x, yy, W, rowH, { sw: 0, fill: "#f6f8f9" }));
    let xx = x; for (const c of cols) { const v = c.fn ? c.fn(r) : r[c.key]; out.push(t(c.align === "right" ? xx + c.w - 1 : xx + 1, yy + rowH - 1.1, v, { size, anchor: c.align === "right" ? "end" : "start" })); xx += c.w; }
    yy += rowH;
  });
  if (rows.length > shown.length) { out.push(t(x + 1, yy + rowH - 1, `… and ${rows.length - shown.length} more (see the CSV schedules)`, { size, fill: "#555" })); yy += rowH; }
  out.push(rect(x, y + (title ? 6 : 0), W, yy - y - (title ? 6 : 0), { sw: MID }));
  return { svg: out.join(""), h: yy - y };
}

/** A view of plan coordinates on paper: fits box (with margin) into the area at the first standard scale that fits. */
function planView(box, area, margin = 6) {
  const w = box.maxX - box.minX + 2 * margin, d = box.maxY - box.minY + 2 * margin;
  const scale = [50, 100, 200, 250, 500, 1000, 2000, 5000].find((s) => (w * 1000) / s <= area.w && (d * 1000) / s <= area.h) || 5000, k = 1000 / scale;
  const cx = (box.minX + box.maxX) / 2, cy = (box.minY + box.maxY) / 2, ox = area.x + area.w / 2, oy = area.y + area.h / 2;
  return { scale, k, X: (x) => ox + (x - cx) * k, Y: (y) => oy + (y - cy) * k, P: (x, y) => [ox + (x - cx) * k, oy + (y - cy) * k] };
}

/** An item's footprint on the plan: its body's outline turned and placed. */
function footprint(f) {
  const b = bodyBox(buildPlayFeature({ item: f.item })?.parts || []), s = f.scale || 1, a = (f.turn || 0) * D2R, c = Math.cos(a), sn = Math.sin(a);
  return [[b.minX, b.minZ], [b.maxX, b.minZ], [b.maxX, b.maxZ], [b.minX, b.maxZ]].map(([x, z]) => [f.x + (x * c - z * sn) * s, f.y + (x * sn + z * c) * s]);
}

const tagOf = (features) => { const m = new Map(); features.forEach((f, i) => m.set(f.id, `E${String(i + 1).padStart(2, "0")}`)); return m; };

/** The plan body (pools, surfaces, landscape, buildings, equipment): the site plan and the equipment layout. */
function planBody(park, e, v, { tags, labels = true }) {
  const out = [], P = v.P, late = [];
  // ground surfaces (only those near the park; the endless lawn is left out)
  for (const s of park.surfaces) {
    if (s.area > 50000) continue;
    const fill = s.type === "grass" ? "#e4f0da" : /pad/i.test(`${s.id} ${s.label}`) ? "#d6eef0" : "#f1eee8";
    out.push(poly(s.points.map((p) => P(p.x, p.y)), { fill, sw: THIN }));
  }
  // landscape nodes: roads, paths, car parks, beds, hedges
  for (const m of e.site_models || []) {
    const L = landscapeOf(m.props); if (!L || L.kind === "terrain") continue;
    const pos = m.transform?.position || {}, a = -(Number(m.transform?.rotation?.y) || 0) * D2R, c = Math.cos(a), sn = Math.sin(a);
    const W = ([x, y]) => P((pos.x || 0) + x * c - y * sn, (pos.z || 0) + x * sn + y * c);
    if (L.kind === "road" || L.kind === "path") { const ed = stripEdges(L.pts, L.width); out.push(poly([...ed.map((q) => W(q.l)), ...ed.reverse().map((q) => W(q.r))], { fill: L.kind === "road" ? "#d9d9d9" : "#eee7da", sw: MID })); if (L.kind === "road" && L.lines) out.push(poly(L.pts.map(W), { close: false, sw: THIN, extra: ' stroke-dasharray="3 3"' })); }
    if (L.kind === "parking") { const pb = parkingBays(L); out.push(poly([[-pb.w / 2 - 1, -pb.d / 2 - 1], [pb.w / 2 + 1, -pb.d / 2 - 1], [pb.w / 2 + 1, pb.d / 2 + 1], [-pb.w / 2 - 1, pb.d / 2 + 1]].map(W), { fill: "#dcdcdc", sw: MID }));
      for (const b of pb.bays) out.push(poly([[b.x - L.bayW / 2, b.y - L.bayL / 2], [b.x + L.bayW / 2, b.y - L.bayL / 2], [b.x + L.bayW / 2, b.y + L.bayL / 2], [b.x - L.bayW / 2, b.y + L.bayL / 2]].map(W), { sw: THIN })); if (labels) { const [x, y] = W([0, 0]); out.push(t(x, y, `CAR PARK · ${pb.bays.length} BAYS`, { size: 2.4, anchor: "middle", weight: 700 })); } }
    if (L.kind === "bed") out.push(poly(L.pts.map(W), { fill: "#cfe3bf", sw: THIN, extra: ' stroke-dasharray="1 0.6"' }));
    if (L.kind === "hedge") out.push(poly(L.pts.map(W), { close: false, sw: Math.max(0.8, L.width * v.k), stroke: "#7fa86a" }));
  }
  // pools: water hatched, outline bold, name and depth
  park.pools.forEach((p) => {
    out.push(poly(p.outer.map((q) => P(q.x, q.y)), { fill: WATER, sw: BOLD }));
    for (const h of p.holes) out.push(poly(h.map((q) => P(q.x, q.y)), { fill: "#ffffff", sw: BOLD }));
    if (labels) { const c = p.outer.reduce((s, q) => ({ x: s.x + q.x / p.outer.length, y: s.y + q.y / p.outer.length }), { x: 0, y: 0 }), [x, y] = P(c.x, c.y), yy = p.use === "river" ? y - (Math.max(...p.outer.map((q) => q.y)) - c.y) * v.k + 3 : y;
      late.push(rect(x - p.name.length * 0.95, yy - 4.4, p.name.length * 1.9, 7.6, { fill: "#ffffff", sw: 0, extra: ' fill-opacity="0.75"' }), t(x, yy - 1.5, p.name.toUpperCase(), { size: 2.6, anchor: "middle", weight: 700, fill: "#174a63" }), t(x, yy + 2, `${p.area.toFixed(0)} m² · ${p.volume.toFixed(0)} m³ · floor −${f2(p.deep)}`, { size: 2.1, anchor: "middle", fill: "#174a63" })); }
  });
  // buildings and other library models
  for (const d of park.decor) {
    if (/building/i.test(d.assetId || "")) { const s = /medium/.test(d.assetId) ? [20, 16] : /large/.test(d.assetId) ? [30, 22] : [12, 11.5]; const [x, y] = P(d.x, d.y);
      out.push(rect(x - (s[0] * v.k) / 2, y - (s[1] * v.k) / 2, s[0] * v.k, s[1] * v.k, { fill: "#d8d4cc", sw: BOLD }), t(x, y + 1, d.name.toUpperCase(), { size: 2.4, anchor: "middle", weight: 700 })); }
    else if (/tree/i.test(d.assetId || "")) { const [x, y] = P(d.x, d.y); out.push(`<circle cx="${f2(x)}" cy="${f2(y)}" r="${f2(Math.max(0.8, 2.5 * v.k * (d.scale || 1)))}" fill="#cfe3bf" stroke="#6e9a5a" stroke-width="${THIN}"/>`); }
    else if (d.primitive) { const [x, y] = P(d.x, d.y), w = (d.primitive.width || d.primitive.length || 1) * v.k, h = (d.primitive.depth || d.primitive.thickness || 1) * v.k; out.push(rect(x - w / 2, y - h / 2, w, h, { fill: "#e6d6c3", sw: THIN })); }
  }
  // equipment: footprint, tag
  for (const f of park.features) {
    const fp = footprint(f).map(([x, y]) => P(x, y)), dry = f.catalog.dry;
    out.push(poly(fp, { fill: dry ? "#f7f7f7" : "#fff5d6", sw: dry ? THIN : MID }));
    if (tags) { const [x, y] = P(f.x, f.y), tag = tags.get(f.id); out.push(`<circle cx="${f2(x)}" cy="${f2(y)}" r="2.1" fill="#ffffff" stroke="${INK}" stroke-width="${MID}"/>`, t(x, y + 0.8, tag, { size: 1.8, anchor: "middle", weight: 700 })); }
  }
  return out.join("") + late.join("");
}

/** Clip what is drawn to an area of the sheet (trees and roads beyond it are cut off at its edge). */
const clipped = (id, area, body) => `<defs><clipPath id="${id}"><rect x="${area.x}" y="${area.y}" width="${area.w}" height="${area.h}"/></clipPath></defs><g clip-path="url(#${id})">${body}</g>${rect(area.x, area.y, area.w, area.h, { sw: THIN })}`;

function gridAndDims(park, v, area) {
  const out = [], b = park.box, step = v.scale <= 200 ? 10 : v.scale <= 500 ? 20 : 50;
  for (let x = Math.ceil((b.minX - 6) / step) * step; x <= b.maxX + 6; x += step) { const X = v.X(x); if (X < area.x || X > area.x + area.w) continue; out.push(line(X, area.y, X, area.y + area.h, 0.1, ' stroke-dasharray="4 2" stroke-opacity="0.4"'), t(X, area.y - 1.5, `${x}`, { size: 2, anchor: "middle" })); }
  for (let y = Math.ceil((b.minY - 6) / step) * step; y <= b.maxY + 6; y += step) { const Y = v.Y(y); if (Y < area.y || Y > area.y + area.h) continue; out.push(line(area.x, Y, area.x + area.w, Y, 0.1, ' stroke-dasharray="4 2" stroke-opacity="0.4"'), t(area.x - 1.5, Y + 0.8, `${y}`, { size: 2, anchor: "end" })); }
  // overall dimensions of the water areas
  const x0 = v.X(b.minX), x1 = v.X(b.maxX), y0 = v.Y(b.minY), y1 = v.Y(b.maxY);
  out.push(dim(x0, y1, x1, y1, `${f1(b.maxX - b.minX)} m overall`, 10), dim(x0, y1, x0, y0, `${f1(b.maxY - b.minY)} m overall`, 10));
  // north arrow and scale bar
  const nx = area.x + area.w - 14, ny = area.y + 16;
  out.push(`<circle cx="${nx}" cy="${ny}" r="7" fill="none" stroke="${INK}" stroke-width="${MID}"/>`, poly([[nx, ny - 9], [nx + 3, ny + 4], [nx, ny + 2], [nx - 3, ny + 4]], { fill: INK }), t(nx, ny - 10.5, "N", { size: 3.2, anchor: "middle", weight: 700 }));
  const bar = step * v.k, sx = area.x + 4, sy = area.y + area.h - 6;
  for (let i = 0; i < 4; i++) out.push(rect(sx + (i * bar) / 2, sy, bar / 2, 1.6, { fill: i % 2 ? "#ffffff" : INK, sw: THIN }));
  out.push(t(sx, sy - 1.5, "0", { size: 2 }), t(sx + 2 * bar, sy - 1.5, `${step * 2} m`, { size: 2 }), t(sx + 2 * bar + 4, sy + 1.6, `1:${v.scale}`, { size: 2.4, weight: 700 }));
  return out.join("");
}

// ── elevation silhouettes ────────────────────────────────────────────────────────────────────────
/** An item's parts drawn from the front (x across, y up) at k mm a metre, its base at (ox, oy). */
function elevation(item, ox, oy, k) {
  const parts = buildPlayFeature({ item })?.parts || [], out = [];
  const P = (x, y) => [ox + x * k, oy - y * k];
  for (const p of parts) {
    const [x, y] = (p.p || [0, 0, 0]).map(Number), sw = THIN, fill = p.glass ? "#e6f3fa" : "#ffffff";
    switch (p.t) {
      case "cyl": { const r = p.r || 0.1, r2 = p.r2 ?? r, h = p.h || 0.1; out.push(poly([P(x - r, y), P(x + r, y), P(x + r2, y + h), P(x - r2, y + h)], { fill, sw })); break; }
      case "cone": { const r = p.r || 0.1, h = p.h || 0.2; out.push(poly(p.down ? [P(x - r, y), P(x + r, y), P(x, y - h)] : [P(x - r, y), P(x + r, y), P(x, y + h)], { fill, sw })); break; }
      case "box": { const [w, h] = p.s || [0.2, 0.2], a = (p.rot?.[2] || 0) * D2R, c = Math.cos(a), s = Math.sin(a); out.push(poly([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([u, q]) => P(x + u * c - q * s, y + u * s + q * c)), { fill, sw })); break; }
      case "ball": case "petal": { const sx = p.t === "petal" ? (p.s?.[0] || 0.1) : (p.r || 0.1) * (p.s?.[0] || 1), sy = p.t === "petal" ? (p.s?.[1] || 0.1) : (p.r || 0.1) * (p.s?.[1] || 1); const [cx, cy] = P(x, y); out.push(`<ellipse cx="${f2(cx)}" cy="${f2(cy)}" rx="${f2(Math.max(0.2, sx * k))}" ry="${f2(Math.max(0.2, sy * k))}" fill="${fill}" stroke="${INK}" stroke-width="${sw}"/>`); break; }
      case "lathe": { const pr = p.prof || []; out.push(poly([...pr.map(([r, h]) => P(x + r, y + h)), ...pr.slice().reverse().map(([r, h]) => P(x - r, y + h))], { fill, sw })); break; }
      case "torus": { const [cx, cy] = P(x, y); out.push(`<ellipse cx="${f2(cx)}" cy="${f2(cy)}" rx="${f2((p.R || 0.3) * k)}" ry="${f2((p.R || 0.3) * k * (Math.abs(p.rot?.[0] || 0) === 90 ? 0.15 : 1))}" fill="none" stroke="${INK}" stroke-width="${MID}"/>`); break; }
      case "tube": case "trough": out.push(poly((p.pts || []).map(([px, py]) => P(px, py)), { close: false, sw: Math.max(0.3, (p.t === "trough" ? 0.25 : (p.r || 0.03) * 2) * k), stroke: "#444", extra: ' stroke-linejoin="round" stroke-linecap="round"' })); break;
      case "sheet": out.push(poly((p.corners || []).map(([px, py]) => P(px, py)), { fill: "#f4f4f4", sw })); break;
      default: break;
    }
  }
  return out.join("");
}

// ── the set ──────────────────────────────────────────────────────────────────────────────────────
export function drawingSet(engineering = {}, options = {}) {
  const e = engineering.engineering && !engineering.basins ? engineering.engineering : engineering;
  const park = readPark(e), H = options.hydraulics || waterParkHydraulics(e), S = options.structure || waterParkStructure(e), C = options.cost || waterParkCost(e, { hydraulics: H, structure: S });
  const date = options.date || new Date().toISOString().slice(0, 10), project = park.name, sheets = [];
  const tags = tagOf(park.features), area = { x: 26, y: 22, w: 600, h: 548 };
  const box = { ...park.box };
  for (const s of park.surfaces) if (s.area < 50000) for (const p of s.points) { box.minX = Math.min(box.minX, p.x); box.maxX = Math.max(box.maxX, p.x); box.minY = Math.min(box.minY, p.y); box.maxY = Math.max(box.maxY, p.y); }
  for (const d of park.decor) if (/building/i.test(d.assetId || "")) { box.minX = Math.min(box.minX, d.x - 10); box.maxX = Math.max(box.maxX, d.x + 10); box.minY = Math.min(box.minY, d.y - 9); box.maxY = Math.max(box.maxY, d.y + 9); }
  const v = planView(box, area);
  const sheet = (number, title, scale, body, notes) => sheets.push({ number, title, scale, svg: frame(body, { project, title, number, scale, date, notes }) });

  // WP-001 site plan, with the legend and the pools' table
  const legend = [t(640, 30, "LEGEND", { size: 3, weight: 700 }), rect(640, 34, 8, 5, { fill: WATER, sw: BOLD }), t(651, 38, "Pool water (level ±0.00)", { size: 2.4 }), rect(640, 42, 8, 5, { fill: "#d6eef0" }), t(651, 46, "Splash pad, wet deck", { size: 2.4 }),
    rect(640, 50, 8, 5, { fill: "#f1eee8" }), t(651, 54, "Pool deck, paving", { size: 2.4 }), rect(640, 58, 8, 5, { fill: "#e4f0da" }), t(651, 62, "Lawn, planting", { size: 2.4 }), rect(640, 66, 8, 5, { fill: "#fff5d6", sw: MID }), t(651, 70, "Water play equipment (tag Exx)", { size: 2.4 }),
    rect(640, 74, 8, 5, { fill: "#d8d4cc", sw: BOLD }), t(651, 78, "Building", { size: 2.4 })].join("");
  const pools = table(640, 88, [{ head: "Pool", w: 58, key: "name" }, { head: "Use", w: 30, fn: (p) => POOL_USES[p.use].label.split(" ")[0] }, { head: "Area m²", w: 18, fn: (p) => p.area.toFixed(0), align: "right" }, { head: "Depth", w: 14, fn: (p) => f2(p.deep), align: "right" }, { head: "m³", w: 14, fn: (p) => p.volume.toFixed(0), align: "right" }], park.pools, { title: "POOLS" });
  sheet("WP-001", "Site plan", `1:${v.scale} (A1)`, [clipped("plan1", area, planBody(park, e, v, { tags: null })), gridAndDims(park, v, area), legend, pools.svg].join(""),
    [`${park.features.length} pieces of equipment, ${park.pools.length} pools, ${H.totals.poolM3} m³ of pool water.`, "Grid in metres from the site origin. North is up.", "Ground levels: deck ±0.00 to +0.02, falls to drains on the splash pads."]);

  // WP-002 equipment layout and schedule
  const groups = new Map(); for (const f of park.features) { const g = groups.get(f.item) || { f, tags: [], n: 0 }; g.tags.push(tags.get(f.id)); g.n += 1; groups.set(f.item, g); }
  const fx = new Map(); for (const x of park.fixtures) if (x.engineering?.playFeatureId) { const a = fx.get(x.engineering.playFeatureId) || []; a.push(x); fx.set(x.engineering.playFeatureId, a); }
  const foot = new Map(); for (const m of S.members) if (!foot.has(m.owner)) foot.set(m.owner, m);
  const rows = [...groups.values()].map(({ f, tags: tg, n }) => { const nozz = fx.get(f.id) || [], ft = foot.get(f.name); return { tags: tg.length > 3 ? `${tg[0]}–${tg.at(-1)}` : tg.join(", "), name: f.catalog.name, qty: n, size: f.catalog.size, valves: f.summary.valves, flow: f.summary.flowLpm ? Math.round(f.summary.flowLpm) : "—", bar: nozz.length ? f2(Math.max(...nozz.map((z) => z.engineering.pressureBar || 0))) : "—", h: f2(f.summary.heightM), footing: ft ? `${f2(ft.footing.B)}×${f2(ft.footing.B)}×${f2(ft.footing.D)}` : "in slab" }; });
  const v2 = planView(box, { x: 26, y: 22, w: 400, h: 548 });
  const sched = table(436, 22, [{ head: "Tag", w: 22, key: "tags" }, { head: "Equipment", w: 62, key: "name" }, { head: "Qty", w: 9, key: "qty", align: "right" }, { head: "Valves", w: 12, key: "valves", align: "right" }, { head: "L/min", w: 14, key: "flow", align: "right" }, { head: "bar", w: 11, key: "bar", align: "right" }, { head: "H m", w: 11, key: "h", align: "right" }, { head: "Footing m", w: 27, key: "footing" }], rows, { title: "EQUIPMENT SCHEDULE", size: 2, rowH: 3.8, max: 92 });
  sheet("WP-002", "Equipment layout and schedule", `1:${v2.scale} (A1)`, [clipped("plan2", { x: 26, y: 22, w: 400, h: 548 }, planBody(park, e, v2, { tags, labels: false })), sched.svg].join(""), ["Flows and pressures at the nozzles, as designed (power 100 %). Footing: pad B × B × depth, see WP-006."]);

  // WP-003 elevations: every kind once, in rows, scaled to fit
  const kinds = [...groups.values()].map((g) => g.f), cols = 6, cellW = 132, cellH = 120, out3 = [];
  const pages = []; for (let i = 0; i < kinds.length; i += cols * 4) pages.push(kinds.slice(i, i + cols * 4));
  pages.forEach((list, pi) => {
    const body = list.map((f, i) => {
      const cx = 22 + (i % cols) * cellW, cy = 22 + Math.floor(i / cols) * (cellH + 8), b = bodyBox(buildPlayFeature({ item: f.item }).parts), Hh = b.maxY - b.minY, Ww = b.maxX - b.minX;
      const sc = [20, 25, 50, 75, 100, 200].find((s) => (Hh * 1000) / s <= cellH - 30 && (Ww * 1000) / s <= cellW - 26) || 200, k = 1000 / sc, ox = cx + cellW / 2 - ((b.minX + b.maxX) / 2) * k, oy = cy + cellH - 14;
      return [rect(cx, cy, cellW - 4, cellH, { sw: THIN }), line(cx + 4, oy, cx + cellW - 8, oy, MID), elevation(f.item, ox, oy, k), dim(cx + cellW - 14, oy, cx + cellW - 14, oy - Hh * k, `${f2(Hh)}`, -3),
        t(cx + 3, cy + 5, `${tags.get(f.id)}  ${f.catalog.name}`, { size: 2.6, weight: 700 }), t(cx + 3, cy + 9, f.catalog.size, { size: 2 }), t(cx + 3, cy + cellH - 3, `${f.catalog.material} · 1:${sc}`, { size: 2 })].join("");
    }).join("");
    out3.push(body);
    sheet(`WP-003${pages.length > 1 ? String.fromCharCode(65 + pi) : ""}`, `Elevations of the equipment${pages.length > 1 ? ` (${pi + 1} of ${pages.length})` : ""}`, "As noted", body, ["Front views (looking at the face the item shows the park). Heights over the finished deck or pool floor."]);
  });

  // WP-004 sections: every pool, then the typical footing
  const secs = []; let sy = 26;
  for (const p of park.pools) {
    const xs = p.outer.map((q) => q.x), L = Math.max(...xs) - Math.min(...xs), sc = [50, 100, 200, 250].find((s) => (L * 1000) / s <= 440) || 500, k = 1000 / sc, vk = 40;   // depths at 1:25
    const x0 = 40, y0 = sy + 24, wall = (S.slabs.find((s) => s.name === p.name)?.wallMm || 250) / 1000, floor = (S.slabs.find((s) => s.name === p.name)?.floorMm || 200) / 1000;
    const dShallow = p.shallow, dDeep = p.deep, W = L * k;
    const fl = (u) => dShallow + (dDeep - dShallow) * u;   // depth along the section (wave pools slope)
    const inner = [[x0, y0], ...Array.from({ length: 11 }, (_, i) => [x0 + (W * i) / 10, y0 + fl(i / 10) * vk]), [x0 + W, y0]];
    const outerLine = [[x0 - wall * vk, y0], [x0 - wall * vk, y0 + (fl(0) + floor) * vk], [x0 + W + wall * vk, y0 + (fl(1) + floor) * vk], [x0 + W + wall * vk, y0]];
    secs.push(poly([...outerLine, ...inner.slice().reverse()], { fill: "#d9d4ca", sw: BOLD }), poly(inner, { fill: WATER, sw: MID }),
      line(x0 - 20, y0, x0 + W + 20, y0, MID, ' stroke-dasharray="6 2"'), t(x0 + W + 22, y0 + 1, "WL ±0.00", { size: 2.4 }), t(x0, sy + 6, `SECTION THROUGH ${p.name.toUpperCase()}`, { size: 3, weight: 700 }),
      t(x0, sy + 10.5, `${POOL_USES[p.use].label} · walls ${Math.round(wall * 1000)} mm, floor ${Math.round(floor * 1000)} mm RC C30/37, tiled · horizontal 1:${sc}, vertical 1:25`, { size: 2.2 }),
      dim(x0, y0, x0 + W, y0, `${f1(L)}`, -5), dim(x0 + W, y0, x0 + W, y0 + dDeep * vk, `${f2(dDeep)}`, 6), ...(Math.abs(dDeep - dShallow) > 0.05 ? [dim(x0, y0, x0, y0 + dShallow * vk, `${f2(dShallow)}`, -6)] : []));
    sy += 24 + (dDeep + floor) * vk + 18;
    if (sy > 470) break;
  }
  // typical footing: the largest pad
  const big = S.members.reduce((m, x) => (x.footing.volumeM3 > (m?.footing.volumeM3 || 0) && x.kind !== "caisson" ? x : m), null);
  if (big) {
    const k = 1000 / 25, fx0 = 560, fy0 = 120, B = big.footing.B * k, D = big.footing.D * k, plate = (big.plate.match(/\d+/)?.[0] || 400) / 1000 * k, d = (Number(/CHS ([\d.]+)/.exec(big.section)?.[1]) || 168) / 1000 * k;
    secs.push(t(fx0 - B / 2, 30, `TYPICAL FOOTING ${big.ref}: ${big.owner} (${big.kind})`, { size: 3, weight: 700 }), t(fx0 - B / 2, 34.5, "1:25", { size: 2.2 }),
      line(fx0 - B / 2 - 20, fy0, fx0 + B / 2 + 20, fy0, MID), rect(fx0 - B / 2, fy0, B, D, { fill: "#d9d4ca", sw: BOLD }), rect(fx0 - plate / 2, fy0 - 1.2, plate, 1.2, { fill: "#777", sw: MID }), rect(fx0 - d / 2, fy0 - 60, d, 58.8, { fill: "#ffffff", sw: BOLD }),
      ...[-1, 1].map((sgn) => line(fx0 + sgn * (plate / 2 - 3), fy0 - 2, fx0 + sgn * (plate / 2 - 3), fy0 + Math.min(D - 4, 18), BOLD)),
      dim(fx0 - B / 2, fy0 + D, fx0 + B / 2, fy0 + D, `${f2(big.footing.B)} square`, -6), dim(fx0 + B / 2, fy0, fx0 + B / 2, fy0 + D, `${f2(big.footing.D)}`, -6),
      t(fx0 + d / 2 + 3, fy0 - 40, big.section, { size: 2.4 }), t(fx0 + plate / 2 + 3, fy0 - 3, `Plate ${big.plate}`, { size: 2.4 }), t(fx0 + plate / 2 + 3, fy0 + 6, `${big.bolts} anchors`, { size: 2.4 }), t(fx0 - B / 2, fy0 + D + 14, `C30/37 pad on 75 mm blinding; bearing ${big.footing.bearingKpa} kPa ≤ ${S.basis.soilKpa}; safety against overturning ${big.footing.fos}.`, { size: 2.2 }));
  }
  sheet("WP-004", "Pool sections and typical footing", "As noted", secs.join(""), ["Pool depths are to the finished floor. Gutter level = water level.", "Pool shells: watertight concrete, waterproofed and tiled (see the cost plan for areas)."]);

  // WP-005 hydraulic schematic and schedules
  const hx = [], plantX = 40, plantY = 60;
  hx.push(rect(plantX - 6, plantY - 26, 70, 52, { sw: BOLD, fill: "#f2f2f2" }), t(plantX, plantY - 20, H.plant.name?.toUpperCase() || "PLANT ROOM", { size: 3, weight: 700 }), t(plantX, plantY - 15, `${H.zones.length + H.slides.length} feature pumps · ${H.pools.length} circulation sets`, { size: 2.2 }), t(plantX, plantY - 11, `${H.totals.installedKw} kW installed`, { size: 2.2 }));
  const branches = [...H.zones.map((z) => ({ name: z.name, sub: `${z.valves} valves · ${Math.round(z.flowLpm)} L/min · ${z.headM} m · ${z.motorKw} kW`, pipe: z.main })), ...H.slides.map((s) => ({ name: s.name, sub: `slide water · ${Math.round(s.flowLpm)} L/min · ${s.headM} m · ${s.motorKw} kW`, pipe: s.pipe })), ...H.pools.map((p) => ({ name: p.name, sub: `circulation ${p.filtrationM3h} m³/h · ${p.filters.count} × Ø${p.filters.diameterM} m filter · tank ${p.balanceM3} m³`, pipe: p.return }))];
  branches.forEach((b, i) => { const y = 30 + i * 13, x = 200; hx.push(line(plantX + 64, plantY, x - 30, plantY, BOLD), line(x - 30, plantY, x - 30, y, BOLD), line(x - 30, y, x, y, BOLD), `<circle cx="${x - 22}" cy="${y}" r="2.2" fill="#fff" stroke="${INK}" stroke-width="${MID}"/>`, t(x - 22, y + 0.8, "P", { size: 2, anchor: "middle", weight: 700 }), t(x - 16, y - 1.5, `Ø${b.pipe.od}`, { size: 2.1 }), rect(x, y - 5, 175, 10, { sw: MID }), t(x + 2, y - 1, b.name, { size: 2.6, weight: 700 }), t(x + 2, y + 3.4, b.sub, { size: 2.1 })); });
  const pumpRows = [...H.zones.map((z) => ({ ref: z.id, name: z.name, q: Math.round(z.flowLpm), h: z.headM, kw: z.kw, m: z.motorKw, pipe: `Ø${z.main.od} (${f2(z.main.velocity)} m/s)` })), ...H.slides.map((s) => ({ ref: s.id, name: `${s.name} slide water`, q: Math.round(s.flowLpm), h: s.headM, kw: s.kw, m: s.motorKw, pipe: `Ø${s.pipe.od}` })), ...H.pools.map((p) => ({ ref: p.id, name: `${p.name} circulation (duty + standby)`, q: Math.round(p.pump.flowLpm), h: p.pump.headM, kw: p.pump.kw, m: p.pump.motorKw, pipe: `S Ø${p.suction.od} / R Ø${p.return.od}` })), ...H.rivers.map((r) => ({ ref: "river", name: `${r.pool}: ${r.jets} current jets`, q: Math.round(r.flowLpm), h: "—", kw: r.kw, m: r.motorKw, pipe: "—" }))];
  const tbl1 = table(400, 22, [{ head: "Pump", w: 78, key: "name" }, { head: "L/min", w: 14, key: "q", align: "right" }, { head: "Head m", w: 14, key: "h", align: "right" }, { head: "kW", w: 12, key: "kw", align: "right" }, { head: "Motor", w: 12, key: "m", align: "right" }, { head: "Pipe mm", w: 30, key: "pipe" }], pumpRows, { title: "PUMP SCHEDULE", size: 2, rowH: 3.8 });
  const poolRows = [...H.pools.map((p) => ({ name: p.name, v: p.volume.toFixed(0), to: p.turnoverH, q: p.filtrationM3h, f: `${p.filters.count} × Ø${p.filters.diameterM} (${p.filters.rateMh} m/h)`, tank: p.balanceM3, b: p.bathers })), ...(H.pads ? [{ name: "Splash pads (collection tank)", v: "—", to: 0.5, q: H.pads.treatmentM3h, f: `${H.pads.filters.count} × Ø${H.pads.filters.diameterM} (${H.pads.filters.rateMh} m/h)`, tank: H.pads.tankM3, b: "—" }] : [])];
  const tbl2 = table(400, 30 + tbl1.h, [{ head: "Water treatment", w: 56, key: "name" }, { head: "m³", w: 12, key: "v", align: "right" }, { head: "Turnover h", w: 17, key: "to", align: "right" }, { head: "m³/h", w: 13, key: "q", align: "right" }, { head: "Filters", w: 40, key: "f" }, { head: "Tank m³", w: 15, key: "tank", align: "right" }, { head: "Bathers", w: 13, key: "b", align: "right" }], poolRows, { title: "FILTRATION AND TANKS", size: 2, rowH: 3.8 });
  const pipeSum = new Map(); for (const p of H.pipes) pipeSum.set(p.od, (pipeSum.get(p.od) || 0) + p.length);
  const tbl3 = table(400, 38 + tbl1.h + tbl2.h, [{ head: "Pipe PVC-U PN10", w: 40, fn: (r) => `Ø${r[0]} mm` }, { head: "Length m", w: 20, fn: (r) => r[1].toFixed(0), align: "right" }], [...pipeSum.entries()].sort((a, b) => a[0] - b[0]), { title: "PIPE TOTALS", size: 2, rowH: 3.8 });
  sheet("WP-005", "Hydraulic schematic and schedules", "Not to scale", [hx.join(""), tbl1.svg, tbl2.svg, tbl3.svg].join(""), [`Water: ${H.totals.poolM3} m³ in the pools, ${H.totals.tankM3} m³ in the tanks; fresh water about ${H.totals.makeupM3Day} m³ a day.`, "Velocities ≤ 1.5 m/s suction, ≤ 2.0 m/s delivery; Hazen-Williams C 150 with 30 % for fittings.", "Sand filters ≤ 30 m/h; backwash 45 m/h for 5 minutes."]);

  // WP-006 structural schedules
  const stRows = S.members.map((m) => ({ ref: m.ref, owner: m.owner, kind: m.kind, h: f2(m.heightM), N: m.N, M: m.M, sec: m.section, u: `${Math.round(m.util * 100)} %`, pad: `${f2(m.footing.B)} × ${f2(m.footing.B)} × ${f2(m.footing.D)}`, q: m.footing.bearingKpa, plate: m.plate, bolts: m.bolts }));
  const tbl4 = table(20, 22, [{ head: "Ref", w: 10, key: "ref" }, { head: "Item", w: 56, key: "owner" }, { head: "Kind", w: 22, key: "kind" }, { head: "H m", w: 11, key: "h", align: "right" }, { head: "N kN", w: 12, key: "N", align: "right" }, { head: "M kNm", w: 13, key: "M", align: "right" }, { head: "Section S355", w: 30, key: "sec" }, { head: "Used", w: 11, key: "u", align: "right" }, { head: "Pad m", w: 30, key: "pad" }, { head: "kPa", w: 10, key: "q", align: "right" }, { head: "Base plate", w: 30, key: "plate" }, { head: "Anchors", w: 26, key: "bolts" }], stRows, { title: "COLUMNS, MASTS, SUPPORTS AND FOOTINGS", size: 1.9, rowH: 3.5, max: 118 });
  const tbl5 = table(300, 22, [{ head: "Canopy", w: 44, key: "name" }, { head: "m²", w: 11, key: "areaM2", align: "right" }, { head: "Wind kN", w: 14, key: "windKn", align: "right" }, { head: "Corner kN", w: 15, key: "cornerKn", align: "right" }, { head: "Shackle", w: 34, key: "shackle" }, { head: "Turnbuckle", w: 38, key: "turnbuckle" }], S.canopies, { title: "CANOPY FITTINGS", size: 2, rowH: 3.8 });
  sheet("WP-006", "Structural schedules", "—", [tbl4.svg, tbl5.svg, table(300, 32 + tbl5.h, [{ head: "Slab / shell", w: 60, key: "name" }, { head: "Wall mm", w: 15, key: "wallMm", align: "right" }, { head: "Floor mm", w: 15, key: "floorMm", align: "right" }, { head: "Concrete m³", w: 20, key: "concreteM3", align: "right" }, { head: "Bars kg", w: 18, key: "rebarKg", align: "right" }], S.slabs, { title: "SLABS AND POOL SHELLS", size: 2, rowH: 3.8 }).svg].join(""),
    [`Basic wind speed ${S.basis.windMs} m/s (qp ${S.basis.qpKpa} kPa at 5 m); soil ${S.basis.soilKpa} kPa allowable; live load ${S.basis.liveKpa} kN/m² on platforms.`, "N, M factored (1.35 G + 1.5 Q, 1.5 W). Pads checked unfactored: overturning ≥ 1.5, bearing ≤ allowable.", "Preliminary sizes: the structural engineer designs and signs the final structure."]);

  // WP-007 cost summary
  const tbl6 = table(20, 22, [{ head: "Section", w: 70, key: "section" }, { head: `Amount ${C.currency}`, w: 34, fn: (s) => money(s.amount), align: "right" }, { head: "Share", w: 16, fn: (s) => `${Math.round((s.amount / C.total) * 100)} %`, align: "right" }], [...C.sections, { section: "WORKS", amount: C.subtotal }, ...C.addOns.map((a) => ({ section: `${a.item} (${a.pct} %)`, amount: a.amount })), { section: "TOTAL", amount: C.total }], { title: "COST PLAN (INDICATIVE)", size: 2.6, rowH: 5 });
  const tbl7 = table(160, 22, [{ head: "Item", w: 120, key: "item" }, { head: "Qty", w: 18, fn: (l) => (l.qty >= 100 ? Math.round(l.qty).toLocaleString("en-US") : l.qty), align: "right" }, { head: "Unit", w: 12, key: "unit" }, { head: "Rate", w: 18, fn: (l) => money(l.rate), align: "right" }, { head: "Amount", w: 22, fn: (l) => money(l.amount), align: "right" }], [...C.lines].sort((a, b) => b.amount - a.amount), { title: "LARGEST ITEMS", size: 2, rowH: 3.8, max: 110 });
  sheet("WP-007", "Cost plan", "—", [tbl6.svg, tbl7.svg].join(""), C.notes);
  return sheets;
}

/** All the sheets in one HTML page, one A1 sheet a printed page (print to PDF from a browser). */
export function drawingSetHtml(sheets, title = "Drawings") {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>@page { size: 841mm 594mm; margin: 0 } body { margin: 0; background: #888 } .sheet { width: 841mm; height: 594mm; page-break-after: always; background: #fff; margin: 0 auto 10mm } .sheet svg { display: block; width: 841mm; height: 594mm } @media print { body { background: none } .sheet { margin: 0 } }</style></head><body>${sheets.map((s) => `<div class="sheet" id="${esc(s.number)}">${s.svg}</div>`).join("")}</body></html>`;
}
