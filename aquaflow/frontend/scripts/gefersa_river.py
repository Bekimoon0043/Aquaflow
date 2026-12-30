"""One river run of Gefersa as a GLB: the client's stones, banks and walls with real materials, wet stone, solved water, plants.

python gefersa_river.py <npy folder> <flow folder> <texture folder> <out folder> <blender.exe> <run> [<from m> <to m>]
Writes <out>/<run>.glb and <run>.json (levels along the axis for the views). World frame: x - 1040, y - 2129, z + 640 (y up).
"""
import sys, os, json, subprocess, math
import numpy as np
from numba import njit
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from PIL import Image, ImageEnhance
from gefersa_flow import raster_top
from gefersa_read import local, SOLID
from gefersa_glb import Glb
from gefersa_plants import library
from gefersa_stone import carve

O = np.array([1040.0, 2129.0, -640.0]); G = 9.81
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
lin = lambda *c: np.array([((v / 255 + 0.055) / 1.055) ** 2.4 for v in c])


# ── meshes ───────────────────────────────────────────────────────────────────────────────────
def weld(tri, eps=5e-4):
    q = np.round(tri.reshape(-1, 3) / eps).astype(np.int64); q -= q.min(0); key = (q[:, 0] << 42) | (q[:, 1] << 21) | q[:, 2]; _, first, inv = np.unique(key, return_index=True, return_inverse=True)
    f = inv.reshape(-1, 3); f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]; return tri.reshape(-1, 3)[first], f


def smooth_normals(v, f):
    a = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); n = np.zeros_like(v)
    for k in range(3): np.add.at(n, f[:, k], a)
    return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]


@njit(cache=True)
def _corner(f, fn, start, item, cosv, out):
    for t in range(len(f)):
        for c in range(3):
            p = f[t, c]; x = y = z = 0.0
            for k in range(start[p], start[p + 1]):
                m = item[k]; l = math.sqrt(fn[m, 0] ** 2 + fn[m, 1] ** 2 + fn[m, 2] ** 2) * math.sqrt(fn[t, 0] ** 2 + fn[t, 1] ** 2 + fn[t, 2] ** 2)
                if l > 0 and fn[m, 0] * fn[t, 0] + fn[m, 1] * fn[t, 1] + fn[m, 2] * fn[t, 2] >= cosv * l: x += fn[m, 0]; y += fn[m, 1]; z += fn[m, 2]
            l = math.sqrt(x * x + y * y + z * z) or 1.0; out[t, c, 0] = x / l; out[t, c, 1] = y / l; out[t, c, 2] = z / l


def crease(v, f, deg=38):
    """Smooth where faces meet at less than deg, hard elsewhere: split vertices."""
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); o = np.argsort(f.ravel(), kind="stable"); start = np.concatenate([[0], np.cumsum(np.bincount(f.ravel(), minlength=len(v)))]); cn = np.empty(f.shape + (3,))
    _corner(f, fn, start, o // 3, math.cos(math.radians(deg)), cn); q = np.round(cn.reshape(-1, 3) * 60).astype(np.int64) + 64; key = (f.ravel().astype(np.int64) << 21) | (q[:, 0] << 14) | (q[:, 1] << 7) | q[:, 2]
    _, first, inv = np.unique(key, return_index=True, return_inverse=True); return v[f.ravel()[first]], cn.reshape(-1, 3)[first], inv.reshape(-1, 3)


def pieces(n, f):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]]]); return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), False)[1]


# ── water ────────────────────────────────────────────────────────────────────────────────────
@njit(cache=True)
def _carry(src, u, v, wet, dx, tau, steps):
    """White water made at src, carried by the current and fading in tau seconds (upwind, to a steady state)."""
    F = src.copy(); ny, nx = src.shape; sp = 0.3
    for i in range(ny):
        for j in range(nx): sp = max(sp, abs(u[i, j]) + abs(v[i, j]))
    dt = 0.8 * dx / sp
    for _ in range(steps):
        N = F.copy()
        for i in range(1, ny - 1):
            for j in range(1, nx - 1):
                if not wet[i, j]: continue
                a, b = u[i, j], v[i, j]; gi = F[i, j] - F[i - 1, j] if a > 0 else F[i + 1, j] - F[i, j]; gj = F[i, j] - F[i, j - 1] if b > 0 else F[i, j + 1] - F[i, j]
                N[i, j] = max(src[i, j], F[i, j] - dt * ((a * gi + b * gj) / dx + F[i, j] / tau))
        F = N
    return F


def blur(a, w, s):
    """Gaussian over the cells of w only."""
    k = ndimage.gaussian_filter(w.astype(float), s); return np.where(k > 1e-3, ndimage.gaussian_filter(np.where(w, a, 0.0), s) / np.maximum(k, 1e-3), a)


def water(z, run):
    """The solved flow as fields on the grid's cell centres: level, u, v, depth, white, turbulence, across, along, wet."""
    b, h, u, v, dx = z["bed"], z["h"], z["u"], z["v"], float(z["dx"]); b = np.where(np.isfinite(b), b, np.nanmax(b) + 2)
    wet = h > 0.006; lab, n = ndimage.label(wet); size = ndimage.sum(wet, lab, range(1, n + 1)); wet = np.isin(lab, 1 + np.where(size * dx * dx > 0.25)[0])   # no lost puddles on the stones
    eta = blur(b + h, wet, 0.8); u, v = blur(u, wet, 0.9), blur(v, wet, 0.9); sp = np.hypot(u, v) * wet
    gi, gj = np.gradient(np.where(wet, eta, np.nan), dx); slope = np.nan_to_num(np.hypot(gi, gj)); si, sj = np.gradient(blur(sp, wet, 1.0), dx); decel = np.maximum(0, -(u * si + v * sj) / np.maximum(sp, 0.1)) * wet
    A = run in ("S1", "S2", "S3")
    src = np.clip(0.95 * smooth(0.22, 0.75, slope) * smooth(0.45, 1.1, sp) + 1.0 * smooth(1.6, 6.0, decel) * smooth(0.25, 0.8, sp), 0, 1) * wet
    white = np.clip(_carry(src, u, v, wet, dx, 0.75 if A else 0.35, 500), 0, 1) * (1.0 if A else 0.5); turb = np.clip(_carry(np.maximum(src, 0.5 * smooth(0.5, 1.4, sp)), u, v, wet, dx, 2.2 if A else 1.0, 900), 0, 1)
    white, turb = blur(white, wet, 0.8), blur(turb, wet, 1.6)
    q = np.maximum(0, h * u); c = np.cumsum(q, 1) - q / 2; tot = np.maximum(q.sum(1), 1e-6)[:, None]; W = 2.6 if A else 1.7; across = np.arange(b.shape[1])[None] * dx; psi = ndimage.gaussian_filter1d(c / tot * W, 3, axis=0); psi = 0.6 * psi + 0.4 * across
    lv = np.where(wet, eta, np.nan); ii = ndimage.distance_transform_edt(~wet, return_distances=False, return_indices=True); full = eta[ii[0], ii[1]]; ds = np.gradient(ndimage.gaussian_filter(full, 1.0), dx, axis=0); along = np.cumsum(np.sqrt(1 + ds ** 2), 0) * dx
    return dict(b=b, h=np.where(wet, h, 0), eta=eta, u=u, v=v, wet=wet, white=white, turb=turb, psi=psi, along=along, full=full, near=ii, dx=dx)


def water_mesh(w, z):
    """Quads between cell centres; two rows of cells run on under the stones so the stone itself cuts the waterline."""
    wet, dx, (I, J) = w["wet"], w["dx"], w["near"]; ext = ndimage.binary_dilation(wet, iterations=2); y = np.where(wet, w["eta"], w["full"]); take = lambda a: np.where(wet, a, a[I, J])
    dep = np.where(wet, w["h"], np.where(w["full"] - w["b"] > 0.05, 0.0, 0.7 * w["h"][I, J]))
    ny, nx = wet.shape; q = ext[:-1, :-1] & ext[1:, :-1] & ext[:-1, 1:] & ext[1:, 1:]; use = np.zeros_like(ext)
    for a, b in ((0, 0), (1, 0), (0, 1), (1, 1)): use[a:ny - 1 + a, b:nx - 1 + b] |= q
    ids = -np.ones(wet.shape, int); ids[use] = np.arange(use.sum()); i, j = np.nonzero(q); a, b, c, d = ids[i, j], ids[i + 1, j], ids[i, j + 1], ids[i + 1, j + 1]
    s, n = np.nonzero(use); S, N = (s + 0.5) * dx + float(z["start"]), (n + 0.5) * dx - float(z["half"]); P = z["origin"] + S[:, None] * z["dir"] + N[:, None] * z["side"]; pos = np.column_stack([P[:, 0], y[use], P[:, 1]]) - O
    f = np.concatenate([np.column_stack([a, c, b]), np.column_stack([b, c, d])]); nr = np.cross(pos[f[0, 1]] - pos[f[0, 0]], pos[f[0, 2]] - pos[f[0, 0]]); f = f if nr[1] > 0 else f[:, ::-1]
    U, V = take(w["u"])[use], take(w["v"])[use]; vel = U[:, None] * z["dir"] + V[:, None] * z["side"]
    return pos, f, smooth_normals(pos, f), np.column_stack([vel, dep[use]]), np.column_stack([take(w["white"])[use], take(w["turb"])[use], w["psi"][use], w["along"][use]])


def wetness(w, z, pos):
    """0..1 at points: 1 under water, fading with height above the nearest water, further up where it splashes."""
    p = pos + O; rel = p[:, [0, 2]] - z["origin"]; s = (rel @ z["dir"] - float(z["start"])) / w["dx"] - 0.5; n = (rel @ z["side"] + float(z["half"])) / w["dx"] - 0.5; ny, nx = w["wet"].shape
    i, j = np.clip(np.round(s), 0, ny - 1).astype(int), np.clip(np.round(n), 0, nx - 1).astype(int); I, J = w["near"][0][i, j], w["near"][1][i, j]; d = np.hypot(i - I, j - J) * w["dx"]
    t = w["turb"][I, J]; e = p[:, 1] - w["eta"][I, J]; return (1 - smooth(0.0, 0.05 + 0.16 * t + 0.03, e)) * (1 - smooth(0.25, 0.7, d)) * ((s > -8) & (s < ny + 8))


# ── pictures ─────────────────────────────────────────────────────────────────────────────────
def pictures(tex, out):
    os.makedirs(out, exist_ok=True)
    def one(name, src, size, gain=1.0, sat=1.0, tint=(1, 1, 1), nsize=None):
        p = f"{out}/{name}_col.jpg"
        im = np.asarray(ImageEnhance.Color(Image.open(f"{tex}/{src}_col.jpg").convert("RGB").resize((size, size), Image.LANCZOS)).enhance(sat)).astype(float) * gain * np.array(tint); Image.fromarray(np.clip(im, 0, 255).astype("u1")).save(p, quality=86)
        for k in ("nrm", "orm"): Image.open(f"{tex}/{src}_{k}.jpg").convert("RGB").resize((nsize or min(size, 1024),) * 2, Image.LANCZOS).save(f"{out}/{name}_{k}.jpg", quality=87)
        return tuple(f"{out}/{name}_{k}.jpg" for k in ("col", "nrm", "orm"))
    T = dict(boulder=one("boulder", "Rock030", 1024, 2.3, 0.5), slab=one("slab", "Rock030", 1024, 2.3, 0.4, (1.0, 0.975, 0.935)), cobble=one("cobble", "Rocks022", 2048, 0.95, 0.8, (1.0, 0.93, 0.80), 1024), soil=one("soil", "Ground037", 1024, 0.62, 0.75), wall=one("wall", "Rock030", 1024, 2.0, 0.7), paver=one("paver", "PavingStones128", 1024, 1.0, 0.55), kerb=one("kerb", "Concrete034", 512, 0.95))
    for k in ("broadleaf", "light", "bush"): Image.open(f"{tex}/foliage_{k}.png").save(f"{out}/foliage_{k}.png")
    T["bark"] = one("bark", "Bark001", 512, 0.8); T["leaf"] = {k: f"{out}/foliage_{k}.png" for k in ("broadleaf", "light", "bush")}; return T


# ── plants ───────────────────────────────────────────────────────────────────────────────────
def planting(w, z, ground, other, run, seed):
    """Where each plant stands: ground / other = highest green and highest other face on a wide grid (half width WIDE)."""
    r = np.random.default_rng(seed); dx = w["dx"]; ny, nx = ground.shape; pad = (nx - w["wet"].shape[1]) // 2; wet = np.zeros(ground.shape, bool); wet[:, pad:pad + w["wet"].shape[1]] = w["wet"]
    free = np.isfinite(ground) & ~(np.nan_to_num(other, nan=-1e9) > ground - 0.03) & ~wet; edge = ndimage.distance_transform_edt(free) * dx; dw = ndimage.distance_transform_edt(~wet) * dx; A = run in ("S1", "S2", "S3")
    walk = np.nan_to_num(other, nan=-1e9) > -1e8; got = {}; H = {}
    zone = [ndimage.gaussian_filter(r.normal(size=ground.shape), (22, 14)) for _ in range(5)]; zone = [q / q.std() for q in zone]
    def put(kind, i, j, s): g = got.setdefault(kind, []); g.append((i, j, s))
    def clear(i, j, rad, key):
        c = int(rad / dx) + 1; k = H.setdefault(key, np.zeros(ground.shape, bool)); a = k[max(0, i - c):i + c + 1, max(0, j - c):j + c + 1]
        if a.any(): return False
        k[i, j] = True; return True
    ii, jj = np.nonzero(free & (edge > 0.04) & (dw < 6)); o = r.permutation(len(ii)); near = 1.9 if A else 2.1
    for k in o:
        i, j = ii[k], jj[k]; d, e = dw[i, j], edge[i, j]; g, sh, fl, wh, yl = (q[i, j] for q in zone); u = r.random(); sc = r.uniform(0.8, 1.2)
        if d > near + 0.8:
            if clear(i, j, 0.30, "low"): put("cover", i, j, sc * 1.1)
            continue
        if A:
            if e > 0.12 and d > 0.12 and fl > 0.15 and clear(i, j, 0.30, "big"): put("agapanthus" if u < 0.7 else "agapanthus_b", i, j, sc)
            elif e > 0.28 and d > 0.35 and sh > 0.35 and clear(i, j, 0.62, "big"): put("shrub" if u < 0.4 else "shrub_b" if u < 0.7 else "yellow", i, j, sc)
            elif e > 0.12 and d > 0.15 and wh > 0.45 and clear(i, j, 0.32, "big"): put("poker" if u < 0.5 else "poker_b", i, j, sc)
            elif e > 0.10 and yl > 0.2 and d < 1.4 and clear(i, j, 0.38, "big"): put("fern", i, j, sc)
            elif e > 0.05 and clear(i, j, 0.20, "big"): put("grass_b" if u < 0.35 and d > 0.3 else "grass_a" if u < 0.7 else "sedge", i, j, sc * (0.55 if d < 0.25 else 0.8))
            elif clear(i, j, 0.095, "low"): put("cover", i, j, sc)
        else:
            if e > 0.22 and d > 0.25 and (wh > 0.0 or yl > 0.5) and clear(i, j, 0.44, "big"): put("white" if wh > yl else "yellow", i, j, sc)
            elif e > 0.28 and d > 0.4 and sh > 0.6 and clear(i, j, 0.6, "big"): put("shrub" if u < 0.4 else "shrub_b", i, j, sc)
            elif e > 0.12 and fl > 1.1 and clear(i, j, 0.38, "big"): put("poker" if u < 0.6 else "agapanthus", i, j, sc)
            elif e > 0.05 and clear(i, j, 0.24, "big"): put("sedge" if u < 0.45 else "grass_a", i, j, sc * 0.85)
            elif clear(i, j, 0.12, "low"): put("cover", i, j, sc)
    return got


WIDE = 6.4
def main():
    src, flow, tex, out, blender, run = sys.argv[1:7]; z = dict(np.load(f"{flow}/{run}.npz")); dx = float(z["dx"])
    if len(sys.argv) > 8:   # a stretch of the run
        a, b = (int((float(q) - float(z["start"])) / dx) for q in sys.argv[7:9]); z["start"] = float(z["start"]) + a * dx
        for k in ("bed", "h", "u", "v", "model"): z[k] = z[k][a:b]
    L = z["h"].shape[0] * dx; s0 = float(z["start"]); s1 = s0 + L; V = np.load(f"{src}/v.npy").astype(float); F = lambda k: np.load(f"{src}/f_{k}.npy") if os.path.exists(f"{src}/f_{k}.npy") else np.zeros((0, 3), int)
    os.makedirs(out, exist_ok=True); w = water(z, run); fr = (z["origin"], z["dir"], z["side"], s0, s1); print(run, f"{L:.0f} m, wet {w['wet'].sum() * dx * dx:.0f} m2, white {(w['white'] > 0.3).sum() / w['wet'].sum() * 100:.0f} %", flush=True)
    def part(names, half=WIDE, pad=0.0):
        t = [];
        for k in names:
            f = F(k)
            if len(f): _, m = local(V, f, *fr, half=half, pad=pad); t.append(V[f[m]] - O)
        return np.concatenate(t) if t else np.zeros((0, 3, 3))
    n = run[1]; green = [f"S{n}_green_road_bank", f"S{n}_green_garden_bank", f"S{n}_green_lawn"]
    GROUP = {"b_brown": ["River_boulder_brown"], "b_dark": ["River_boulder_dark"], "b_light": ["River_boulder_light"], "cobble": ["River_bed_cobbles"], "shell": ["River_shell_concrete"], "slab": ["River_rock_banks_wet", "River_rock_banks"], "glide": ["River_crest_honed_basalt", "River_split_rock_face", "River_cast_rock_glide"],
             "green": green, "w_light": ["Garden_wall_stone_light"], "w_dark": ["Garden_wall_stone_dark"], "core": ["Garden_wall_core"], "paver": ["River_walkway_pavers"], "kerb": ["River_walkway_kerb"], "pipe": ["Wall_weep_pipe"]}
    KEEP = {"b_brown": 0.30, "b_dark": 0.30, "b_light": 0.30, "slab": 0.5, "w_light": 0.32, "w_dark": 0.32, "green": 0.6}
    M = {k: weld(t) for k, t in ((k, part(v)) for k, v in GROUP.items()) if len(t)}
    np.savez(f"{out}/_in.npz", **{f"{p}_{k}": q for k, (v, f) in M.items() if k in KEEP for p, q in (("v", v), ("f", f), ("r", KEEP[k]))})
    r = subprocess.run([blender, "-b", "--factory-startup", "--python-exit-code", "1", "--python", os.path.join(os.path.dirname(os.path.abspath(__file__)), "gefersa_decimate.py"), "--", f"{out}/_in.npz", f"{out}/_out.npz"], capture_output=True, text=True)
    if r.returncode: sys.exit(r.stdout[-1500:] + r.stderr[-1500:])
    d = np.load(f"{out}/_out.npz"); M.update({k: (d["v_" + k].astype(float), d["f_" + k].astype(int)) for k in KEEP if k in M}); d.close(); os.remove(f"{out}/_in.npz"); os.remove(f"{out}/_out.npz")
    T = pictures(tex, f"{out}/tex"); g = Glb(); rng = np.random.default_rng(int(n)); tri = lambda tile, moss=0.0: dict(aquaflowTri=dict(tile=tile, moss=moss))
    MAT = dict(boulder=g.material("river boulders", rough=0.95, tex=T["boulder"], extras=tri(0.8, 0.6), normal=1.0), slab=g.material("river rock banks", rough=0.85, tex=T["slab"], extras=tri(1.0, 0.45), normal=0.9), cobble=g.material("river bed cobbles", rough=0.9, tex=T["cobble"], extras=tri(1.15), normal=1.0),
               soil=g.material("bank soil", rough=1.0, tex=T["soil"], extras=tri(1.7)), wall=g.material("garden wall stones", rough=0.95, tex=T["wall"], extras=tri(1.0, 0.35), normal=0.9), paver=g.material("walkway pavers", rough=0.9, tex=T["paver"], extras=tri(1.6)), kerb=g.material("walkway kerb", rough=0.9, tex=T["kerb"], extras=tri(1.8)), core=g.material("wall joints", lin(92, 86, 76), 1.0), pipe=g.material("weep pipes", lin(70, 68, 64), 0.6))
    uvof = lambda p, t: np.column_stack([p[:, 0] + 0.6 * p[:, 1], p[:, 2] + 0.6 * p[:, 1]]) / t
    def solid(key, name, mat, tint, jitter=0.0, hard=None, wet=True, tile=1.0):
        if key not in M or not len(M[key][1]): return
        v, f = M[key]; c = pieces(len(v), f) if jitter else np.zeros(len(v), int); k = c.max() + 1; col = np.clip(np.array(tint) * (1 + rng.uniform(-jitter, jitter, (k, 1))) * (1 + rng.uniform(-jitter, jitter, (k, 3)) * 0.18), 0.02, 1)
        cols = col[c]
        if hard: vv = np.arange(len(v)); pv = v; v2, nn, f2 = crease(v, f, hard); key_ = {}; from scipy.spatial import cKDTree; cols = cols[cKDTree(pv).query(v2)[1]] if jitter else np.repeat(col, len(v2), 0); v, f = v2, f2
        else: nn = smooth_normals(v, f)
        own = dict(_WET=wetness(w, z, v)) if wet else {}
        g.node(name, g.mesh(name, v, f, MAT[mat], nn, uvof(v, tile), cols, **own))
    solid("b_brown", "boulders brown", "boulder", (0.78, 0.71, 0.62), 0.24); solid("b_dark", "boulders dark", "boulder", (0.52, 0.50, 0.47), 0.22); solid("b_light", "boulders light", "boulder", (0.93, 0.89, 0.82), 0.14)
    solid("cobble", "river bed", "cobble", (1, 1, 1)); solid("shell", "river shell", "cobble", (0.8, 0.78, 0.74), hard=40); solid("glide", "rock glides", "slab", (0.70, 0.67, 0.62), hard=40)
    if "slab" in M and len(M["slab"][1]) and run in ("S1", "S2", "S3"): solid("slab", "rock banks", "slab", (0.80, 0.775, 0.73))
    elif "slab" in M and len(M["slab"][1]):   # S4, S5: the smooth banks as natural fitted stones, damp moss in the joints
        v, f, nn, stone, gap = carve(*M["slab"], smooth_normals, rng); k = stone.max() + 1; pal = np.array([(0.66, 0.62, 0.56), (0.52, 0.50, 0.47), (0.78, 0.73, 0.65), (0.60, 0.55, 0.48)])
        col = pal[rng.integers(4, size=k)] * rng.uniform(0.85, 1.15, (k, 1)) * rng.uniform(0.97, 1.03, (k, 3)); g.node("rock banks", g.mesh("rock banks", v, f, MAT["slab"], nn, uvof(v, 1.0), np.clip(col, 0.02, 1)[stone], _WET=np.maximum(wetness(w, z, v), 0.62 * gap)))
    solid("green", "planted banks", "soil", (0.85, 0.85, 0.8), wet=False); solid("w_light", "wall stones light", "wall", (0.95, 0.90, 0.80), 0.2, wet=False); solid("w_dark", "wall stones dark", "wall", (0.66, 0.62, 0.55), 0.2, wet=False); solid("core", "wall core", "core", (1, 1, 1), hard=40, wet=False)
    solid("paver", "walkway", "paver", (0.95, 0.92, 0.88), hard=40, wet=False); solid("kerb", "kerb", "kerb", (0.9, 0.88, 0.84), hard=40, wet=False); solid("pipe", "weep pipes", "pipe", (1, 1, 1), hard=40, wet=False); solids = g.tris
    A = run in ("S1", "S2", "S3"); p, f, nn, fl, fo = water_mesh(w, z); wm = g.material("river water", lin(196, 214, 208), 0.04, alpha=0.35, extras=dict(aquaflowRiver=dict(ripples=0.45 if A else 1.35)))
    g.node("river water", g.mesh("river water", p, f, wm, nn, uvof(p, 1), None, _FLOW=fl, _FOAM=fo)); wt = g.tris - solids
    # plants
    shape = (z["h"].shape[0], int(2 * WIDE / dx)); top = lambda names: raster_top(np.concatenate([np.zeros((1, 3, 3))] + [local(V, F(k), *fr, half=WIDE)[0] for k in names if len(F(k))]), shape, dx)
    allm = [q[2:-4] for q in os.listdir(src) if q.startswith("f_")]; grs = green + ["Site_green"]; skip = set(grs) | {"River_pool_water", "River_white_falls", "Future_extension_glass"} | {k for k in allm if k.startswith(("Lattice", "Sign", "Emblem"))}
    ground, other = top(grs), top([k for k in allm if k not in skip]); ground[ground < 1000] = np.nan; other[other < 1000] = np.nan
    got = planting(w, z, ground, other, run, 40 + int(n)); lib = library(); pm = {"blade": g.material("plant blades", rough=0.55, double=True, extras=dict(aquaflowLeaf=True)), "bark": g.material("tree bark", rough=0.95, tex=T["bark"])}
    for k, q in T["leaf"].items(): pm[k] = g.material(f"leaves {k}", rough=0.6, tex=(q,), cut=True, extras=dict(aquaflowLeaf=True))
    # trees behind the planting, on open green, 7 m apart
    free = np.isfinite(ground) & ~(np.nan_to_num(other, nan=-1e9) > ground - 0.1); room = ndimage.distance_transform_edt(free) * dx; cw = w["wet"].shape[1] // 2; far = np.abs(np.arange(shape[1]) - shape[1] / 2) * dx; high = np.nan_to_num(ground, nan=-1e9) > np.median(w["full"], 1)[:, None] - 0.2   # not below the river: its crown would hang in the water
    ti, tj = np.nonzero((room > 0.45) & (far[None] > 3.0) & high); trees = []
    for k in rng.permutation(len(ti))[:4000]:
        q = np.array([ti[k], tj[k]]) * dx
        if all(np.hypot(*(q - t)) > (6.5 if A else 7.5) for t in trees): trees.append(q); got.setdefault("tree_a" if rng.random() < 0.55 else "tree_b", []).append((ti[k], tj[k], rng.uniform(0.8, 1.15)))
    cnt = {}
    for kind, a in got.items():
        a = np.array(a, float); i, j = a[:, 0].astype(int), a[:, 1].astype(int); S, N = (i + rng.uniform(0, 1, len(a))) * dx + s0, (j + rng.uniform(0, 1, len(a))) * dx - WIDE; P = z["origin"] + S[:, None] * z["dir"] + N[:, None] * z["side"]; pos = np.column_stack([P[:, 0], ground[i, j] - 0.015, P[:, 1]]) - O
        an = rng.uniform(0, 2 * math.pi, len(a)); Q = np.column_stack([0 * an, np.sin(an / 2), 0 * an, np.cos(an / 2)]); sc = np.column_stack([a[:, 2], a[:, 2] * rng.uniform(0.85, 1.15, len(a)), a[:, 2]]); cnt[kind] = len(a)
        for k, (pp, ii, nn, uv, c, mat) in enumerate(lib[kind]): g.node(f"{kind} {k}", g.mesh(f"{kind} {k}", pp, ii, pm[mat], nn, uv, np.clip(c, 0, 1)), (pos, Q, sc))
    size = g.save(f"{out}/{run}.glb"); lev = np.array([np.nanmedian(np.where(w["wet"][i], w["eta"][i], np.nan)) if w["wet"][i].any() else np.nan for i in range(0, len(w["wet"]), 10)]) - O[1]
    json.dump(dict(run=run, start=s0, length=L, origin=(z["origin"] - O[[0, 2]]).tolist(), dir=z["dir"].tolist(), side=z["side"].tolist(), step=10 * dx, level=[None if not np.isfinite(q) else round(float(q), 3) for q in lev], lowest=float(min(m[0][:, 1].min() for m in M.values() if len(m[0]))), triangles=g.tris, plants=cnt), open(f"{out}/{run}.json", "w"))
    print(run, f"{size / 1048576:.1f} MB, triangles: solids {solids}, water {wt}, all {g.tris}", cnt, flush=True)


if __name__ == "__main__": main()
