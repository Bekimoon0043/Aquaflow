/**
 * photometry.js — real light distributions from manufacturers' files (no three.js).
 *
 * Reads IES LM-63 (.ies, 1995/2002/2019) and EULUMDAT (.ldt) files into one stored form, and
 * turns that into a PROFILE every part of AquaFlow uses the same way (lux meter, the Studio's
 * surface light, AquaFlow Render):
 *
 *   stored (engineering.photometry, saved with the fixture):
 *     { format: "IES"|"LDT", name, file, type: "C"|"B"|"A", vAngles[], hAngles[], candela[h][v] (cd), watts? }
 *
 *   profile (profileOf(stored), cached):
 *     { key, grid: Float32Array((PROFILE_NC + 1) × PROFILE_NG), peakCd, lumens, beamDeg, fieldDeg,
 *       beamC0, beamC90, fieldC0, fieldC90 }
 *     grid[row × NG + col] = intensity / peakCd toward the direction with
 *       γ = 180° · (col / (NG − 1))²        angle from the beam axis (fine near the axis, for narrow spots)
 *       C = 360° · row / NC                  angle round the axis from the fixture's right axis toward its up axis
 *     Row NC repeats row 0, so a linear lookup across C wraps without a second fetch.
 *
 * Frame of a fixture (as lightDesign.emittersOf): dir = beam axis = photometric nadir (γ 0),
 * right = C 0°, up = cross(right, dir) = C 90°. A file whose C 0° runs the other way is turned with rollDeg.
 */

export const PROFILE_NG = 64;
export const PROFILE_NC = 32;
const DEG = Math.PI / 180;
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

// ── parsing ────────────────────────────────────────────────────────────────
/** Parse a photometric file by its content (or name): IES LM-63 or EULUMDAT. Throws with a plain message. */
export function parsePhotometry(text, fileName = "") {
  const t = String(text || "").replace(/^\uFEFF/, "");
  if (/TILT\s*=/i.test(t) || /^\s*IESNA/i.test(t)) return parseIES(t, fileName);
  if (/\.ldt$/i.test(fileName) || t.split(/\r?\n/).length > 40) return parseLDT(t, fileName);
  throw new Error("This is neither an IES (.ies) nor a EULUMDAT (.ldt) file.");
}

/** IES LM-63 → stored photometry. Candela are multiplied by the file's multiplier and ballast factor. */
export function parseIES(text, fileName = "") {
  const lines = String(text).replace(/\r\n?/g, "\n").split("\n");
  const keys = {};
  let i = 0;
  for (; i < lines.length; i++) {
    const l = lines[i].trim();
    const k = /^\[([A-Z0-9_]+)\]\s*(.*)$/i.exec(l);
    if (k) { const name = k[1].toUpperCase(); keys[name] = keys[name] ? `${keys[name]} ${k[2]}` : k[2]; continue; }
    if (/^TILT\s*=/i.test(l)) break;
  }
  if (i >= lines.length) throw new Error("Not an IES file: no TILT= line.");
  const tilt = lines[i].trim().replace(/^TILT\s*=\s*/i, "").toUpperCase();
  const nums = lines.slice(i + 1).join(" ").split(/[\s,]+/).filter(Boolean).map(Number);
  let p = 0;
  if (tilt === "INCLUDE") { p += 1; const n = num(nums[p]); p += 1 + 2 * n; }
  if (nums.length < p + 13) throw new Error("IES file ends too early.");
  const [, lumensPerLamp, multiplier, nV, nH, photType] = nums.slice(p, p + 10);
  p += 10;
  const ballast = num(nums[p], 1) || 1, factor2 = num(nums[p + 1], 1) || 1, watts = num(nums[p + 2]);
  p += 3;
  const nv = Math.round(nV), nh = Math.round(nH);
  if (!(nv > 0 && nh > 0) || nums.length < p + nv + nh + nv * nh) throw new Error("IES file: the candela table is incomplete.");
  const vAngles = nums.slice(p, p + nv); p += nv;
  const hAngles = nums.slice(p, p + nh); p += nh;
  const k = (num(multiplier, 1) || 1) * ballast * factor2;
  const candela = [];
  for (let h = 0; h < nh; h++) { candela.push(nums.slice(p, p + nv).map((v) => Math.max(0, v * k))); p += nv; }
  if (candela.some((row) => row.some((v) => !Number.isFinite(v)))) throw new Error("IES file: a candela value is not a number.");
  const name = [keys.MANUFAC, keys.LUMCAT, keys.LUMINAIRE].filter(Boolean).join(" · ") || baseName(fileName) || "IES light";
  return {
    format: "IES", name: name.slice(0, 120), file: baseName(fileName), type: photType === 2 ? "B" : photType === 3 ? "A" : "C",
    vAngles, hAngles, candela, watts: watts > 0 ? watts : null, lampLumens: lumensPerLamp > 0 ? lumensPerLamp : null,
  };
}

/** EULUMDAT (.ldt) → stored photometry (type C). Intensities cd/klm × the lamp flux of the first lamp set. */
export function parseLDT(text, fileName = "") {
  const L = String(text).replace(/\r\n?/g, "\n").split("\n");
  const n = (i) => num(String(L[i] ?? "").trim().replace(",", "."), NaN);
  const isym = Math.round(n(2)), mc = Math.round(n(3)), ng = Math.round(n(5));
  if (!(mc > 0 && ng > 0) || !(isym >= 0 && isym <= 4)) throw new Error("Not a EULUMDAT file: the plane counts are missing.");
  const sets = Math.max(1, Math.round(n(25)));
  const lamps = n(26), flux = n(26 + 2 * sets), watts = n(26 + 5 * sets);
  const conv = n(23) || 1;
  let p = 26 + 6 * sets + 10;            // after the lamp sets and the 10 direct ratios
  const cAll = []; for (let c = 0; c < mc; c++) cAll.push(n(p + c)); p += mc;
  const gAll = []; for (let g = 0; g < ng; g++) gAll.push(n(p + g)); p += ng;
  // Planes stored: all, one (rotationally symmetric), C0–C180, C90–C270, C0–C90.
  const first = isym === 3 ? Math.round(mc / 4) : 0;
  const count = isym === 1 ? 1 : isym === 0 ? mc : isym === 4 ? Math.floor(mc / 4) + 1 : Math.floor(mc / 2) + 1;
  const scale = (Math.abs(flux) > 0 ? Math.abs(flux) : 1000) / 1000 * conv;
  const candela = [];
  for (let c = 0; c < count; c++) { const row = []; for (let g = 0; g < ng; g++) row.push(Math.max(0, n(p + g) * scale)); candela.push(row); p += ng; }
  if (candela.some((row) => row.some((v) => !Number.isFinite(v)))) throw new Error("EULUMDAT file: the intensity table is incomplete.");
  const hAngles = isym === 1 ? [0] : cAll.slice(first, first + count);
  return {
    format: "LDT", name: [String(L[0] || "").trim(), String(L[8] || "").trim()].filter(Boolean).join(" · ").slice(0, 120) || baseName(fileName) || "LDT light",
    file: baseName(fileName), type: "C", vAngles: gAll, hAngles, candela, watts: watts > 0 ? watts : null, lampLumens: lamps < 0 ? null : (flux > 0 ? flux : null),
  };
}

const baseName = (f) => String(f || "").split(/[\\/]/).pop();

// ── lookup in the stored table ─────────────────────────────────────────────
/** Index and weight of x in ascending angles a (clamped; -1 outside when strict). */
function bracket(a, x) {
  const n = a.length;
  if (n === 1) return [0, 0, 0];
  if (x <= a[0]) return [0, 0, x < a[0] - 1e-6 ? -1 : 0];
  if (x >= a[n - 1]) return [n - 1, 0, x > a[n - 1] + 1e-6 ? 1 : 0];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] <= x) lo = m; else hi = m; }
  return [lo, (x - a[lo]) / ((a[lo + 1] - a[lo]) || 1), 0];
}

/** Horizontal angle folded into the range the file covers (its symmetry). */
function foldC(h, c) {
  const lo = h[0], hi = h[h.length - 1];
  c = ((c % 360) + 360) % 360;
  if (h.length === 1) return lo;
  if (lo >= -1e-6 && hi <= 90 + 1e-6) { c %= 180; return c > 90 ? 180 - c : c; }                     // quadrants
  if (lo >= -1e-6 && hi <= 180 + 1e-6) return c > 180 ? 360 - c : c;                                    // C0–C180
  if (lo >= 90 - 1e-6 && hi <= 270 + 1e-6) return c < 90 ? 180 - c : c > 270 ? 540 - c : c;             // C90–C270
  return c;
}

/** Intensity (cd) of stored photometry toward fixture-frame direction (a: right, b: up, c: axis). */
export function candelaToward(ph, a, b, c) {
  const V = ph.vAngles, H = ph.hAngles, T = ph.candela;
  let v, h;
  // Type B (floodlights): V tilts the measuring plane about the horizontal axis, H runs across inside it:
  // direction = (sin H, cos H · sin V, cos H · cos V). Type A: the same with the axes turned (polar axis vertical).
  if (ph.type === "B") { v = Math.atan2(b, c) / DEG; h = Math.asin(Math.max(-1, Math.min(1, a))) / DEG; }
  else if (ph.type === "A") { v = Math.asin(Math.max(-1, Math.min(1, b))) / DEG; h = Math.atan2(a, c) / DEG; }
  else { v = Math.acos(Math.max(-1, Math.min(1, c))) / DEG; h = Math.atan2(b, a) / DEG; }
  if (ph.type !== "C") {
    // Type A/B: angles −90..90; a file with 0..90 only is symmetric about the axis.
    if (V[0] >= -1e-6) v = Math.abs(v);
    if (H[0] >= -1e-6) h = Math.abs(h);
  } else h = foldC(H, h);
  const [vi, vt, vout] = bracket(V, v);
  if (vout) return 0;                                         // beyond the measured angles: no light
  let hi, ht;
  if (H.length === 1) { hi = 0; ht = 0; }
  else if (ph.type === "C" && H[0] <= 1e-6 && H[H.length - 1] >= 360 - 1e-6) [hi, ht] = bracket(H, h);
  else if (ph.type === "C" && H[0] <= 1e-6 && H[H.length - 1] < 360 - 1e-6 && H[H.length - 1] > 180 + 1e-6) {
    // full circle without the closing 360° plane: wrap between the last and the first
    if (h > H[H.length - 1]) { const span = 360 - H[H.length - 1]; const t = (h - H[H.length - 1]) / span; const r0 = T[H.length - 1], r1 = T[0]; return mixRow(r0, vi, vt) * (1 - t) + mixRow(r1, vi, vt) * t; }
    [hi, ht] = bracket(H, h);
  } else { const r = bracket(H, h); if (r[2]) return 0; [hi, ht] = r; }
  const r0 = T[hi], r1 = T[Math.min(hi + 1, H.length - 1)];
  return mixRow(r0, vi, vt) * (1 - ht) + mixRow(r1, vi, vt) * ht;
}
const mixRow = (row, i, t) => (t > 0 && i + 1 < row.length ? row[i] * (1 - t) + row[i + 1] * t : row[i]);

// ── profile ────────────────────────────────────────────────────────────────
const cache = new Map();

/** Key of stored photometry (content, not identity: a saved and reloaded file gives the same key). */
export function photometryKey(ph) {
  if (!ph) return "";
  if (ph._key) return ph._key;
  let h = 2166136261;
  const add = (x) => { const s = String(Math.round(num(x) * 1000)); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= 44; };
  add(ph.vAngles?.length); add(ph.hAngles?.length);
  (ph.vAngles || []).forEach(add); (ph.hAngles || []).forEach(add);
  for (const row of ph.candela || []) row.forEach(add);
  const key = `${ph.type || "C"}:${(h >>> 0).toString(36)}`;
  try { Object.defineProperty(ph, "_key", { value: key, enumerable: false }); } catch { /* frozen */ }
  return key;
}

/** Check stored photometry; returns it or null (and never throws), so a bad file in a project lights as a plain beam. */
export function validPhotometry(ph) {
  if (!ph || !Array.isArray(ph.vAngles) || !Array.isArray(ph.hAngles) || !Array.isArray(ph.candela)) return null;
  if (!ph.vAngles.length || !ph.hAngles.length || ph.candela.length !== ph.hAngles.length) return null;
  if (ph.candela.some((r) => !Array.isArray(r) || r.length !== ph.vAngles.length)) return null;
  return ph;
}

/** Direction (fixture frame) of grid sample (row, col). */
export function gridDirection(row, col) {
  const u = col / (PROFILE_NG - 1), g = 180 * u * u * DEG, c = (360 * row / PROFILE_NC) * DEG;
  return [Math.sin(g) * Math.cos(c), Math.sin(g) * Math.sin(c), Math.cos(g)];
}

/** Resampled profile of stored photometry (cached by content), or null. */
export function profileOf(ph) {
  if (!validPhotometry(ph)) return null;
  const key = photometryKey(ph);
  if (cache.has(key)) return cache.get(key);
  const NG = PROFILE_NG, NC = PROFILE_NC, grid = new Float32Array((NC + 1) * NG);
  let peak = 0, peakAt = [0, 0];
  for (let r = 0; r < NC; r++) for (let c = 0; c < NG; c++) {
    const [a, b, z] = gridDirection(r, c), v = candelaToward(ph, a, b, z);
    grid[r * NG + c] = v; if (v > peak) { peak = v; peakAt = [r, c]; }
  }
  for (let c = 0; c < NG; c++) grid[NC * NG + c] = grid[c];
  if (!(peak > 0)) return null;
  for (let i = 0; i < grid.length; i++) grid[i] /= peak;
  const lumens = fluxOf(ph);
  const spread = (cDeg, share) => {
    // the largest angle from the axis in plane C (and C + 180) where the light is still `share` of the peak
    let best = 0;
    for (const cc of [cDeg, cDeg + 180]) {
      const ca = Math.cos(cc * DEG), sa = Math.sin(cc * DEG);
      for (let g = 0; g <= 180; g += 0.25) { const s = Math.sin(g * DEG); if (candelaToward(ph, s * ca, s * sa, Math.cos(g * DEG)) >= share * peak) best = Math.max(best, g); }
    }
    return best;
  };
  const b0 = spread(0, 0.5), b90 = spread(90, 0.5), f0 = spread(0, 0.1), f90 = spread(90, 0.1);
  const prof = {
    key, grid, peakCd: peak, lumens, name: ph.name || "",
    beamC0: Math.min(360, 2 * b0), beamC90: Math.min(360, 2 * b90), fieldC0: Math.min(360, 2 * f0), fieldC90: Math.min(360, 2 * f90),
  };
  // Where the peak points (γ from the axis, C round it): an asymmetric light (a street light) has no axial beam.
  prof.peakGammaDeg = Math.round(180 * (peakAt[1] / (NG - 1)) ** 2);
  prof.peakCDeg = prof.peakGammaDeg ? Math.round(360 * peakAt[0] / NC) : 0;
  prof.symmetric = prof.peakGammaDeg <= 2;
  prof.beamDeg = Math.round((prof.beamC0 + prof.beamC90) / 2 * 10) / 10;
  prof.fieldDeg = Math.round((prof.fieldC0 + prof.fieldC90) / 2 * 10) / 10;
  cache.set(key, prof);
  return prof;
}

/** Luminous flux (lm) of stored photometry: ∫ I sinγ dγ dC over the sphere (1° × 2.5° steps). */
export function fluxOf(ph) {
  let s = 0;
  const dg = 1 * DEG, dc = 2.5 * DEG;
  for (let g = 0.5; g < 180; g += 1) {
    const sg = Math.sin(g * DEG), cg = Math.cos(g * DEG);
    for (let c = 1.25; c < 360; c += 2.5) s += candelaToward(ph, sg * Math.cos(c * DEG), sg * Math.sin(c * DEG), cg) * sg;
  }
  return s * dg * dc;
}

/**
 * Relative intensity (0..1 of peakCd) of a profile toward fixture-frame direction (a right, b up, c axis):
 * the same bilinear lookup the shaders do (γ through √, C wrapping by the repeated row).
 */
export function profileFactor(prof, a, b, c) {
  const NG = PROFILE_NG, NC = PROFILE_NC, g = prof.grid;
  const gam = Math.acos(Math.max(-1, Math.min(1, c))) / Math.PI;     // 0..1 of 180°
  const x = Math.sqrt(gam) * (NG - 1);
  let C = Math.atan2(b, a) / (2 * Math.PI); if (C < 0) C += 1;
  const y = C * NC;
  const x0 = Math.min(NG - 2, Math.floor(x)), tx = x - x0, y0 = Math.min(NC - 1, Math.floor(y)), ty = y - y0;
  const v00 = g[y0 * NG + x0], v01 = g[y0 * NG + x0 + 1], v10 = g[(y0 + 1) * NG + x0], v11 = g[(y0 + 1) * NG + x0 + 1];
  return (v00 * (1 - tx) + v01 * tx) * (1 - ty) + (v10 * (1 - tx) + v11 * tx) * ty;
}

/** Intensity curve of a profile in plane C (and C + 180, as negative angles): [[angleDeg, cd]] for a polar plot. */
export function polarCurve(prof, cDeg = 0, step = 2.5) {
  const out = [];
  for (let s = -180; s <= 180; s += step) {
    const g = Math.abs(s) * DEG, c = (s < 0 ? cDeg + 180 : cDeg) * DEG;
    out.push([s, prof.peakCd * profileFactor(prof, Math.sin(g) * Math.cos(c), Math.sin(g) * Math.sin(c), Math.cos(g))]);
  }
  return out;
}

/** Stored photometry trimmed for saving: numbers rounded (0.01°, 0.1 cd), no derived fields. */
export function compactPhotometry(ph) {
  const r = (x, k) => Math.round(num(x) * k) / k;
  return {
    format: ph.format, name: ph.name, file: ph.file, type: ph.type || "C",
    vAngles: ph.vAngles.map((x) => r(x, 100)), hAngles: ph.hAngles.map((x) => r(x, 100)),
    candela: ph.candela.map((row) => row.map((x) => r(x, 10))),
    ...(ph.watts ? { watts: ph.watts } : {}),
  };
}
