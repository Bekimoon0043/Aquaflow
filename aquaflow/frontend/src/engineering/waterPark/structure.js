/**
 * structure.js - preliminary structural design of a water park: what holds the equipment up and down.
 *
 * waterParkStructure(engineering, options) → {
 *   basis      { windMs, qpKpa, soilKpa, concrete, steel, liveKpa }
 *   members    one row per column, mast or slide support:
 *              { ref, owner, kind, x, y, heightM, N (kN, factored), M (kNm, factored), section, util,
 *                footing: { B, D, volumeM3, bearingKpa, fos }, plate, bolts }
 *   canopies   shade sails and parasols: { ref, name, areaM2, windKn, cornerKn, shackle, turnbuckle }
 *   slabs      pool shells and decks: { ref, name, wallMm, floorMm, concreteM3, rebarKg }
 *   totals     { footings, concreteM3, rebarKg, steelKg, anchorBolts }
 *   checks     [{ level, text }]
 * }
 *
 * The method (Eurocode style, simplified, for sizing and cost, not for construction):
 *   wind       qp = 0.613 · vb² · ce(z), ce = 1.9 up to 5 m and (z/5)^0.25 more above; canopies cf 1.2 (a parasol
 *              open up to 15 m/s, closed above),
 *              frames cf 1.0 on half their outline (solidity 0.5), solid bodies cf 1.0
 *   loads      dead from the body's size (0.25 kN per m³ of its outline, steel columns by their section),
 *              water in the buckets, 4 kN/m² on platforms and stairs, 1 kN a rider every 3 m of slide;
 *              factored 1.35 G + 1.5 Q, wind 1.5
 *   columns    S355 circular hollow sections, bending and buckling (curve a, k 2.0 for a cantilever mast,
 *              1.0 for a braced tower leg) at most 90 % used
 *   footings   square concrete pads: overturning safety ≥ 1.5 (unfactored), bearing ≤ the soil's allowable
 *   bases      a plate 200 mm wider than the tube; 4 or 8 anchors, grade 8.8, by the uplift of the moment
 *   pools      reinforced concrete shells: walls 250 / 300 / 350 mm and floors 200 / 250 / 300 mm by depth,
 *              110 kg of bars per m³
 * Pure.
 */
import { readPark, pointInRing, r2, r3 } from "./parkModel.js";
import { buildPlayFeature } from "./playFeature.js";

const num = (v, d = 0) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
const r1 = (v) => Math.round(v * 10) / 10, D2R = Math.PI / 180;

/** S355 circular hollow sections: { name, d (mm), t (mm), A (mm²), I (mm⁴), W (mm³), kg (per m) }. */
export const CHS = [[60.3, 4], [76.1, 5], [88.9, 5], [114.3, 6.3], [139.7, 8], [168.3, 8], [219.1, 10], [273, 10], [323.9, 12.5], [406.4, 12.5]].map(([d, t]) => {
  const di = d - 2 * t, A = (Math.PI / 4) * (d * d - di * di), I = (Math.PI / 64) * (d ** 4 - di ** 4);
  return { name: `CHS ${d} × ${t}`, d, t, A, I, W: I / (d / 2), kg: r1((A / 1e6) * 7850) };
});
/** Anchor bolts, grade 8.8: tension capacity kN (0.9 fub As / 1.25). */
export const BOLTS = [["M16", 157], ["M20", 245], ["M24", 353], ["M30", 561], ["M36", 817]].map(([n, As]) => ({ name: n, As, kN: r1((0.9 * 800 * As) / 1.25 / 1000) }));
/** Bow shackles (working load, kN) and turnbuckles for sail corners. */
export const SHACKLES = [[20, "2 t"], [32, "3.25 t"], [47, "4.75 t"], [64, "6.5 t"], [83, "8.5 t"], [118, "12 t"]];
export const TURNBUCKLES = [[12, "M12"], [20, "M16"], [32, "M20"], [47, "M24"], [70, "M30"]];

/** Peak wind pressure, kPa, at height z m for a basic wind speed of vb m/s. */
export const qp = (vb, z) => r3((0.613 * vb * vb * (1.9 * Math.max(1, z / 5) ** 0.25)) / 1000);

/** Outline of an item's body (its parts), metres: { minX, maxX, minY, maxY, minZ, maxZ }. */
export function bodyBox(parts = []) {
  const b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
  const add = (x, y, z, r = 0, ry = r) => { b.minX = Math.min(b.minX, x - r); b.maxX = Math.max(b.maxX, x + r); b.minY = Math.min(b.minY, y); b.maxY = Math.max(b.maxY, y + ry); b.minZ = Math.min(b.minZ, z - r); b.maxZ = Math.max(b.maxZ, z + r); };
  for (const p of parts) {
    const [x, y, z] = (p.p || [0, 0, 0]).map(Number);
    switch (p.t) {
      case "tube": case "trough": for (const q of p.pts || []) add(q[0], q[1], q[2], num(p.r, num(p.w, 0.5) / 2)); break;
      case "sheet": for (const q of p.corners || []) add(q[0], q[1], q[2]); break;
      case "cyl": case "cone": add(x, y, z, num(p.r), 0); add(x, y + num(p.h), z, num(p.r), 0); break;
      case "lathe": { const R = Math.max(...(p.prof || [[0, 0]]).map((q) => num(q[0]))), H = Math.max(...(p.prof || [[0, 0]]).map((q) => num(q[1]))); add(x, y, z, R, 0); add(x, y + H, z, R, 0); break; }
      case "box": { const [w, h, d] = (p.s || [0, 0, 0]).map(Number), r = Math.hypot(w, d) / 2; add(x, y - h / 2, z, r, 0); add(x, y + h / 2, z, r, 0); break; }
      case "torus": add(x, y - num(p.R), z, num(p.R) + num(p.r)); add(x, y + num(p.R), z, num(p.R)); break;
      default: { const r = num(p.r, Math.max(...(p.s || [0.2]).map(Number))); add(x, y - r, z, r); add(x, y + r, z, r); }
    }
  }
  if (!Number.isFinite(b.minX)) return { minX: -0.5, maxX: 0.5, minY: 0, maxY: 1, minZ: -0.5, maxZ: 0.5 };
  b.minY = Math.max(0, b.minY);
  return b;
}

/** The columns of a body: upright cylinders standing on the ground, tall and thin (posts, masts, legs). */
export function columnsOf(parts = []) {
  return parts.filter((p) => p.t === "cyl" && num(p.p?.[1]) <= 0.05 && num(p.h) >= 1.2 && num(p.r) <= 0.2).map((p) => ({ x: num(p.p[0]), z: num(p.p[2]), h: num(p.h), r: num(p.r) }));
}

/** The lightest CHS that carries N kN and M kNm over a buckling length Lcr m at ≤ 90 % (S355). */
export function chsFor(N, M, Lcr) {
  const fy = 355;
  for (const s of CHS) {
    const i = Math.sqrt(s.I / s.A), lam = (Lcr * 1000) / i / (93.9 * Math.sqrt(235 / fy)), phi = 0.5 * (1 + 0.21 * (lam - 0.2) + lam * lam);
    const chi = Math.min(1, 1 / (phi + Math.sqrt(Math.max(0, phi * phi - lam * lam)))), Nb = (chi * s.A * fy) / 1000, Mr = (s.W * fy) / 1e6;   // kN, kNm
    const util = N / Nb + (1.5 * M) / Mr / 1.5;
    if (util <= 0.9) return { ...s, util: r2(util) };
  }
  const s = CHS.at(-1); return { ...s, util: 9.99 };
}

/**
 * A square pad under a column: the smallest B (m, steps of 0.1) of depth D that keeps the column from
 * overturning (safety 1.5 on the unfactored moment) and the soil within soilKpa. N, M unfactored, kN and kNm.
 */
export function padFor(N, M, soilKpa = 150, D = null) {
  for (let B = 0.6; B <= 6; B = Math.round((B + 0.1) * 10) / 10) {
    const d = D || Math.max(0.6, Math.min(1.5, 0.45 + B * 0.35)), W = 24 * B * B * d, P = N + W, e = M / P;
    const fos = (P * B) / 2 / Math.max(1e-6, M), q = e <= B / 6 ? (P / (B * B)) * (1 + (6 * e) / B) : (2 * P) / (3 * B * (B / 2 - e));
    if (fos >= 1.5 && q <= soilKpa && e < B / 3) return { B, D: r2(d), volumeM3: r2(B * B * d), bearingKpa: r1(q), fos: r2(Math.min(99, fos)) };
  }
  return { B: 6, D: 1.5, volumeM3: 54, bearingKpa: 999, fos: 0, fails: true };
}

/** Base plate and anchors for a tube of d mm under a factored moment M kNm and axial N kN. */
export function baseFor(d, M, N) {
  const plate = Math.ceil((d + 200) / 50) * 50, lever = (plate - 60) / 1000;
  const least = d >= 168 ? 2 : d >= 114 ? 1 : 0;   // no smaller than M24 under a big tube, M20 under a middling one
  for (const n of [4, 8]) for (const b of BOLTS.slice(least)) {
    const T = Math.max(0, M / lever - N / 2) / (n / 2);
    if (T <= b.kN) return { plate: `${plate} × ${plate} × ${plate >= 500 ? 40 : plate >= 400 ? 30 : 25} mm`, plateMm: plate, bolts: `${n} × ${b.name} (8.8)`, boltCount: n, boltKn: r1(T) };
  }
  return { plate: `${plate} × ${plate} × 40 mm`, plateMm: plate, bolts: "8 × M36 (8.8): check", boltCount: 8, boltKn: 999 };
}

/** Wall and floor of a pool shell by its depth, mm. */
export const shellOf = (deep) => (deep <= 1.0 ? { wallMm: 250, floorMm: 200 } : deep <= 2.0 ? { wallMm: 300, floorMm: 250 } : { wallMm: 350, floorMm: 300 });

/**
 * The structure of a water park. options: { windMs: 28 (basic wind speed), soilKpa: 150 (allowable bearing),
 * deckMm: 150 (deck slab) }.
 */
export function waterParkStructure(engineering = {}, options = {}) {
  const park = readPark(engineering), vb = num(options.windMs, 28), soil = num(options.soilKpa, 150), deckMm = num(options.deckMm, 150);
  const members = [], canopies = [], checks = [];
  const ok = (t) => checks.push({ level: "ok", text: t }), warn = (t) => checks.push({ level: "warn", text: t }), fail = (t) => checks.push({ level: "fail", text: t });
  let n = 0;
  const member = (owner, kind, x, y, H, Gk, Qk, Wk, Mw, braced = false) => {
    // N, M factored for the section; unfactored for the footing
    const N = 1.35 * Gk + 1.5 * Qk, M = 1.5 * Mw, sec = chsFor(N, M, braced ? Math.min(H, 3) : 2 * H);
    const Gcol = (sec.kg * H * 9.81) / 1000, foot = padFor(Gk + Gcol, Mw, soil), base = baseFor(sec.d, M, Gk);
    n += 1; const row = { ref: `F${n}`, owner, kind, x: r2(x), y: r2(y), heightM: r2(H), N: r1(N + 1.35 * Gcol), M: r1(M), section: sec.name, util: sec.util, steelKg: r1(sec.kg * H), footing: foot, plate: base.plate, bolts: base.bolts, boltCount: base.boltCount };
    members.push(row);
    if (sec.util > 0.9) fail(`${owner} (${kind}): no tube up to ${CHS.at(-1).name} carries ${r1(N)} kN with ${r1(M)} kNm: add bracing.`);
    if (foot.fails) fail(`${owner}: no pad up to 6 m holds it on ${soil} kPa soil: piles needed.`);
    return row;
  };

  for (const f of park.features) {
    const built = buildPlayFeature({ item: f.item });
    if (!built) continue;
    const s = num(f.scale, 1), turn = f.turn * D2R, at = (lx, lz) => ({ x: f.x + (lx * Math.cos(turn) - lz * Math.sin(turn)) * s, y: f.y + (lx * Math.sin(turn) + lz * Math.cos(turn)) * s });
    const box = bodyBox(built.parts), H = (box.maxY - box.minY) * s, W = Math.max(box.maxX - box.minX, box.maxZ - box.minZ) * s, Dp = Math.min(box.maxX - box.minX, box.maxZ - box.minZ) * s;
    const q = qp(vb, H), slide = f.catalog.eng?.slide, isSail = f.item === "shade_sail", isParasol = f.item === "parasol";
    if (f.catalog.cat === "floor" || f.item === "river_current_jet" || f.item === "pool_ladder" || f.item === "jumping_jets" || f.item === "bubbler_row") continue;   // set in the slab
    if (f.item === "sun_lounger" || f.item === "bench" || f.item === "pool_fence" || f.item === "palm_tree" || f.item === "parked_car") continue;           // free-standing, bolted or planted
    if (f.item === "wave_machine") { const sh = shellOf(4); members.push({ ref: `F${++n}`, owner: f.name, kind: "caisson", x: f.x, y: f.y, heightM: r2(H), N: 0, M: 0, section: `RC caisson, walls ${sh.wallMm + 100} mm`, util: 0, steelKg: 0, footing: { B: r2(W), D: 0.6, volumeM3: r2(W * Dp * 0.6 + 2 * (W + Dp) * H * 0.4), bearingKpa: 0, fos: 99 }, plate: "—", bolts: "—", boltCount: 0 }); continue; }
    if (f.item === "toilet_block" || f.item === "ticket_kiosk" || f.item === "food_kiosk") {
      // a small building: walls on a strip footing 600 wide × 600 deep round its outline (roof 1.5 kPa, walls 2.5 kPa)
      const Lx = (box.maxX - box.minX) * s, Lz = (box.maxZ - box.minZ) * s, per = 2 * (Lx + Lz), wq = 1.5 * Math.min(Lx, Lz) / 2 + 2.5 * H;
      const bearing = (wq + 0.6 * 0.6 * 24) / 0.6;
      members.push({ ref: `F${++n}`, owner: f.name, kind: "strip footing", x: f.x, y: f.y, heightM: r2(H), N: r1(wq), M: 0, section: `wall line ${r1(per)} m`, util: 0, steelKg: 0,
        footing: { B: 0.6, D: 0.6, volumeM3: r2(per * 0.36), bearingKpa: r1(bearing), fos: 99 }, plate: "—", bolts: "—", boltCount: 0 });
      if (bearing > soil) fail(`${f.name}: strip footing bears ${r1(bearing)} kPa on ${soil} kPa soil: widen it.`);
      continue;
    }
    if (f.item === "entrance_gate") {
      // two towers carry the canopy beam; the wind on the whole face (solidity 0.6) is shared by them, the beam braces them as a portal
      const W0 = (box.maxX - box.minX) * s, Fw = 1.3 * qp(vb, H) * W0 * H * 0.6, G = 0.6 * W0 * 1.2 + 6;
      for (const sx of [-1, 1]) { const p = at(sx * (W0 / 2 - 0.6), 0.25); member(f.name, "tower", p.x, p.y, H, G / 2, 0, Fw / 2, (Fw / 2) * H * 0.55, true); }
      continue;
    }
    const cols = columnsOf(built.parts);
    if (isSail || isParasol) {
      // canopy: the wind on the cloth, shared by its masts; the corner pulls of a sail
      const top = box.maxY * s, area = isSail ? (box.maxX - box.minX) * (box.maxZ - box.minZ) * s * s * 0.94 : Math.PI * ((box.maxX - box.minX) / 2 * s) ** 2;
      // a parasol is closed in a storm: it is designed open for 15 m/s, and closed above that
      const Fw = 1.2 * qp(isParasol ? Math.min(vb, 15) : vb, top) * area, perMast = Fw / Math.max(1, cols.length);
      const corner = isSail ? r1(Math.hypot(perMast, perMast * 1.8) + 5) : 0;   // wind share plus the pull to hold the sag, plus 5 kN pretension
      const sh = isSail ? SHACKLES.find(([k]) => k >= corner * 1.25) || SHACKLES.at(-1) : null, tb = isSail ? TURNBUCKLES.find(([k]) => k >= corner * 1.25) || TURNBUCKLES.at(-1) : null;
      canopies.push({ ref: `C${canopies.length + 1}`, name: f.name, kind: isSail ? "shade sail" : "parasol", areaM2: r1(area), qpKpa: qp(vb, top), windKn: r1(Fw), cornerKn: corner, shackle: sh ? `${sh[1]} bow shackle` : "—", turnbuckle: tb ? `${tb[1]} jaw–jaw turnbuckle` : "—" });
      for (const c of cols) { const p = at(c.x, c.z), Hm = c.h * s; member(f.name, isSail ? "sail mast" : "parasol pole", p.x, p.y, Hm, 0.5, 0, perMast, perMast * Hm); }
      continue;
    }
    if (slide) {
      // a slide: the tower legs carry the platform (dead + crowd) and the wind on the tower; the slide's own supports
      // its span of flume, water and riders
      const Hp = slide.platformM * s, legs = cols.filter((c) => c.h >= Hp * 0.8), supports = cols.filter((c) => c.h < Hp * 0.8);
      const plat = (box.maxX - box.minX) > 3 ? 2.4 * 2.4 : 2.2 * 2.2, Gp = 0.8 * plat * 2 + 0.6 * slide.platformM * 2, Qp = 4 * plat + 4 * 1.0 * slide.platformM;   // two decks + the stair; crowd on deck and stair
      const Ftower = 1.0 * qp(vb, Hp) * Hp * 2.6 * 0.5;
      for (const c of legs) { const p = at(c.x, c.z); member(f.name, "tower leg", p.x, p.y, c.h * s, Gp / legs.length, Qp / legs.length, Ftower / legs.length, (Ftower * Hp * 0.5) / Math.max(1, legs.length) / 2, true); }
      const span = slide.lengthM / Math.max(1, supports.length + 1);
      for (const c of supports) { const p = at(c.x, c.z), G = (0.45 + 0.15) * span * Math.max(1, slide.lanes / 2), Q = slide.lanes * (span / 3) * 1.0, Fw = 1.0 * qp(vb, c.h * s) * span * 0.6; member(f.name, "slide support", p.x, p.y, Math.max(0.5, c.h * s), G, Q, Fw, Fw * c.h * s * 0.5, true); }
      continue;
    }
    // other equipment: its columns, or one base under it; wind on the body, water in the buckets off centre when tipped
    const buckets = built.moves.filter((m) => m.kind === "tip").map((m) => ({ W: Math.PI * num(m.r2, 0.3) ** 2 * num(m.h, 0.5) * 0.8 * 9.81, e: num(m.r2, 0.3) + 0.3, y: num(m.at?.[1]) }));
    const G = Math.max(1, 0.25 * W * Dp * H) + buckets.reduce((a, b) => a + b.W, 0), Fw = 1.0 * q * H * W * (cols.length > 1 ? 0.5 : 0.8);
    const Mw = Fw * H * 0.55 + buckets.reduce((a, b) => a + b.W * b.e, 0);
    const list = cols.length ? cols : [{ x: 0, z: 0, h: H / s, r: 0.15 }];
    for (const c of list) { const p = at(c.x, c.z); member(f.name, cols.length ? "post" : "base", p.x, p.y, Math.max(0.6, c.h * s), G / list.length, 0, Fw / list.length, Mw / list.length, false); }
  }

  // pool shells and the deck
  const slabs = park.pools.map((p, i) => {
    const sh = shellOf(p.deep), walls = p.perimeter * (p.deep + 0.3) * (sh.wallMm / 1000), floor = p.area * (sh.floorMm / 1000) * 1.05, c = walls + floor;
    return { ref: `S${i + 1}`, name: p.name, deepM: p.deep, ...sh, concreteM3: r1(c), rebarKg: Math.round(c * 110), formworkM2: r1(p.perimeter * (p.deep + 0.3) * 2) };
  });
  // the deck: paving that does not lie on other paving (a splash pad's colour on the deck is a finish, not more slab)
  const paving = park.surfaces.filter((s) => s.type === "paving"), mid = (pts) => pts.reduce((c, q, _, a) => ({ x: c.x + q.x / a.length, y: c.y + q.y / a.length }), { x: 0, y: 0 });
  const slabsOwn = paving.filter((s) => !paving.some((o) => o !== s && o.area > s.area && pointInRing(mid(s.points), o.points)));
  const deck = slabsOwn.reduce((a, s) => a + s.area, 0) - park.pools.reduce((a, p) => a + p.area, 0);
  if (deck > 0) slabs.push({ ref: `S${slabs.length + 1}`, name: "Pool deck and splash pads", deepM: 0, wallMm: 0, floorMm: deckMm, concreteM3: r1(deck * (deckMm / 1000)), rebarKg: Math.round(deck * (deckMm / 1000) * 60), formworkM2: 0, areaM2: r1(deck) });

  const footings = members.filter((m) => m.footing);
  const concrete = footings.reduce((a, m) => a + m.footing.volumeM3, 0) + slabs.reduce((a, s) => a + s.concreteM3, 0);
  const rebar = footings.reduce((a, m) => a + m.footing.volumeM3 * 80, 0) + slabs.reduce((a, s) => a + s.rebarKg, 0);
  const steel = members.reduce((a, m) => a + m.steelKg, 0), bolts = members.reduce((a, m) => a + m.boltCount, 0);
  const worst = members.reduce((m, x) => (x.util > (m?.util || 0) ? x : m), null);
  if (worst) ok(`${members.length} columns, masts and supports on ${footings.length} pads; the most used is ${worst.ref} (${worst.owner}, ${worst.section}) at ${Math.round(worst.util * 100)} %.`);
  for (const c of canopies) if (c.cornerKn > 60) warn(`${c.name}: ${c.cornerKn} kN at each corner is a lot for a shade sail: lower its corners or use a smaller sail.`);
  ok(`Wind ${vb} m/s (qp ${qp(vb, 5)} kPa at 5 m), soil ${soil} kPa allowable. Preliminary: a structural engineer checks and signs the final design.`);
  return { basis: { windMs: vb, qpKpa: qp(vb, 5), soilKpa: soil, concrete: "C30/37", steel: "S355, hot-dip galvanised", liveKpa: 4, deckMm }, members, canopies, slabs,
    totals: { footings: footings.length, concreteM3: r1(concrete), rebarKg: Math.round(rebar), steelKg: Math.round(steel), anchorBolts: bolts }, checks };
}
