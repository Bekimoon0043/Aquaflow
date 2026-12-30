"""What stands round the Gefersa rivers: the rest of the client's model, lighter, with real materials, and green hills with trees round it.

python gefersa_site.py <npy folder> <model.mtl> <river glb folder (S*.json)> <texture folder> <out folder> <blender.exe>
Writes site.glb (ground, roads, hills, trees), site_b.glb (buildings) and site_c.glb (facade lattices, signs, fences) with a .json each. World frame as gefersa_river.py.
"""
import sys, os, json, re, subprocess, math
import numpy as np
from scipy import ndimage
from PIL import Image, ImageEnhance
from gefersa_flow import raster_top
from gefersa_glb import Glb
from gefersa_plants import tree
from gefersa_read import local
from gefersa_river import O, weld, crease, smooth_normals, pictures, lin, WIDE

# left out: the river's own surfaces (gefersa_river.py builds them), a building that does not exist yet, openings of 3 cm
SKIP = re.compile(r"^(River_(pool_water|white_falls)|Future_extension_glass|Lattice_small_openings)$")
RIVER = re.compile(r"^(River_|Garden_wall|S\d_green|Wall_weep)")
GROUND = re.compile(r"^(Site_green|S\d_green\w*|Road_asphalt|Parking_asphalt|Yellow_road_paint|Grey_paving|Plaza_paving|Red_paver_walkway|Retaining_edge_concrete|Steps_and_platforms|Sports_court_surface|Court_\w+|Pond_\w+|River_\w+|Garden_wall\w*|Wall_weep_pipe|Planter_soil_green)$")
KEEP = {"Lattice_facade_panel": 0.36, "Lattice_panel_edges": 0.5, "Sign_letters": 0.16, "Emblem_blue": 0.12, "White_render": 0.6, "River_boulder_brown": 0.1, "River_boulder_dark": 0.1, "River_boulder_light": 0.1, "Garden_wall_stone_light": 0.2, "Garden_wall_stone_dark": 0.2}
# material -> (picture, metres a picture); the client's colour tints it
PIC = [(r"green$|green_|_green", ("lawn", 2.4)), (r"asphalt", ("asphalt", 2.2)), (r"Grey_paving|Plaza|Ward_terrace|walkway_pavers|Red_paver|floor_tiles|Dark_grey_tile", ("paving", 1.8)), (r"render|stucco", ("plaster", 2.5)), (r"oncrete|Steps|kerb|Court_edge|Grey_roof", ("concrete", 2.6)), (r"brick", ("brick", 1.5)), (r"roof_tiles|Pavilion_roof", ("tiles", 2.0)), (r"boulder|wall_stone|Ashlar|rock_|basalt|granite", ("stone", 1.2)), (r"cobbles", ("cobble", 1.15))]


def colours(mtl):
    out, k = {}, None
    for l in open(mtl, encoding="utf8", errors="replace"):
        if l.startswith("newmtl"): k = re.sub(r"\W+", "_", l[7:].strip()); out[k] = [np.array([0.7] * 3), 0.0]
        elif l.startswith("Kd"): out[k][0] = np.array([float(x) for x in l.split()[1:4]])
        elif l.startswith("Ns"): out[k][1] = float(l.split()[1])
    return out


def grey(tex, src, out, name, size=1024):
    """A picture without a colour of its own (mean 0.8), so the material's colour gives the hue."""
    a = np.asarray(ImageEnhance.Color(Image.open(f"{tex}/{src}_col.jpg").convert("RGB").resize((size, size), Image.LANCZOS)).enhance(0.45)).astype(float); a *= 205 / a.mean((0, 1)); Image.fromarray(np.clip(a, 0, 255).astype("u1")).save(f"{out}/{name}_col.jpg", quality=86)
    for k in ("nrm", "orm"): Image.open(f"{tex}/{src}_{k}.jpg").convert("RGB").resize((512, 512), Image.LANCZOS).save(f"{out}/{name}_{k}.jpg", quality=86)
    return tuple(f"{out}/{name}_{k}.jpg" for k in ("col", "nrm", "orm"))


def hills(v, faces, step=12.0, reach=1500.0):
    """A height field round the site: at the site's edge its own ground, a little under the site itself, then rolling hills."""
    lo, hi = np.array([755.0, -760.0]) - reach, np.array([1320.0, -310.0]) + reach; shape = tuple(((hi - lo) / step).astype(int)); q = v[faces]; loc = np.stack([q[:, :, 0] - lo[0], q[:, :, 2] - lo[1], q[:, :, 1]], 2)
    top = raster_top(loc, shape, step); known = np.isfinite(top) & (top > 1000); i = ndimage.distance_transform_edt(~known, return_distances=False, return_indices=True); near = top[i[0], i[1]]; d = ndimage.distance_transform_edt(~known) * step
    wide = ndimage.gaussian_filter(near, 9); k = np.clip(d / 260, 0, 1); base = near * (1 - k) + wide * k; r = np.random.default_rng(3); h = np.zeros(shape)
    for s, a in ((26, 1.0), (11, 0.34), (4.5, 0.10)): n = ndimage.gaussian_filter(r.normal(size=shape), s); h += a * n / n.std()
    lift = np.clip((d - 90) / 900, 0, 1); lift = lift * lift * (3 - 2 * lift); y = base + lift * (52 + 44 * h) + np.clip(d / 120, 0, 1) * 1.2 * h
    low = ndimage.minimum_filter(np.where(known, top, np.inf), 3); y = np.where(np.isfinite(low), np.minimum(y, low) - 1.6, y - 0.4 * np.exp(-d / 40))   # never through the site's own ground
    x, z = np.meshgrid(lo[0] + (np.arange(shape[0]) + 0.5) * step, lo[1] + (np.arange(shape[1]) + 0.5) * step, indexing="ij"); p = np.column_stack([x.ravel(), y.ravel(), z.ravel()]); n = np.arange(p.shape[0]).reshape(shape); a, b, c, e = n[:-1, :-1].ravel(), n[1:, :-1].ravel(), n[:-1, 1:].ravel(), n[1:, 1:].ravel()
    return p, np.concatenate([np.column_stack([a, c, b]), np.column_stack([b, c, e])]), d, y, lo, step


def main():
    src, mtl, rivers, tex, out, blender = sys.argv[1:7]; v = np.load(f"{src}/v.npy").astype(float); C = colours(mtl); rng = np.random.default_rng(12); os.makedirs(out, exist_ok=True)
    runs = [json.load(open(f"{rivers}/S{k}.json")) for k in range(1, 6)]; M = {}
    for f_ in sorted(os.listdir(src)):
        if not f_.startswith("f_"): continue
        k = f_[2:-4]
        if SKIP.match(k): continue
        f = np.load(f"{src}/{f_}")
        if RIVER.match(k):   # what a river GLB already holds stays out
            for r in runs: f = f[~local(v, f, np.array(r["origin"]) + O[[0, 2]], np.array(r["dir"]), np.array(r["side"]), r["start"], r["start"] + r["length"], half=WIDE, pad=0.0)[1]]
        if len(f): M[k] = weld(v[f] - O, 1e-3)
    keep = {k: r for k, r in KEEP.items() if k in M and len(M[k][1]) > 500}; np.savez(f"{out}/_in.npz", **{f"{p}_{k}": q for k, r in keep.items() for p, q in (("v", M[k][0]), ("f", M[k][1]), ("r", r))})
    r = subprocess.run([blender, "-b", "--factory-startup", "--python-exit-code", "1", "--python", os.path.join(os.path.dirname(os.path.abspath(__file__)), "gefersa_decimate.py"), "--", f"{out}/_in.npz", f"{out}/_out.npz"], capture_output=True, text=True)
    if r.returncode: sys.exit(r.stdout[-1500:] + r.stderr[-1500:])
    d = np.load(f"{out}/_out.npz"); M.update({k: (d["v_" + k].astype(float), d["f_" + k].astype(int)) for k in keep}); d.close(); os.remove(f"{out}/_in.npz"); os.remove(f"{out}/_out.npz")
    t = f"{out}/tex_site"; os.makedirs(t, exist_ok=True); T = {n: grey(tex, s, t, n) for n, s in dict(lawn="Grass004", asphalt="Gravel022", paving="PavingStones070", plaster="Plaster003", concrete="Concrete034", brick="Bricks076A", tiles="RoofingTiles012A", stone="Rock030", cobble="Rocks022").items()}; T["lawn"] = T["lawn"][:2]   # grass is never glossy: no roughness picture
    G = {"site": Glb(), "site_b": Glb(), "site_c": Glb()}; low = dict.fromkeys(G, 1e9)
    for k, (p, f) in M.items():
        part = "site" if GROUND.match(k) else "site_c" if re.match("Lattice|Sign|Emblem|Fence", k) else "site_b"; g = G[part]; kd, ns = C.get(k, [np.array([0.6] * 3), 0]); col = np.array([((c + 0.055) / 1.055) ** 2.4 for c in kd]); rough = float(np.clip(0.92 - ns / 300, 0.12, 0.95)); pic = next((q for rx, q in PIC if re.search(rx, k)), None); ex = None
        if re.search("green", k) and not re.search("roof|Enamel", k): col = lin(96, 112, 58)   # grass, not paint
        if re.search("water|glazing|Blue_roof_glass", k): rough, pic = 0.06, None
        if k == "Red_roof_tiles": col = lin(150, 84, 64)
        if k == "Pond_water": col = lin(58, 92, 96)
        if pic: ex = dict(aquaflowTri=dict(tile=pic[1], moss=0.0))
        metal = re.search("steel|Metal|bronze|gold|brass|nozzle", k); m = g.material(k.replace("_", " ").replace("green", "greenery"), np.clip(col / (0.62 if pic else 1), 0, 1), 0.95 if pic else rough, tex=T[pic[0]] if pic else None, extras=ex, normal=0.8, double=True)
        if metal: g.j["materials"][m]["pbrMetallicRoughness"]["metallicFactor"] = 0.8
        p, n, f = crease(p, f, 35); low[part] = min(low[part], p[:, 1].min()); g.node(k, g.mesh(k, p, f, m, n, np.column_stack([p[:, 0] + p[:, 1], p[:, 2]]) if pic else None))
    # hills and trees
    g = G["site"]; F = lambda k: np.load(f"{src}/f_{k}.npy"); p, f, dist, y, lo, step = hills(v, np.concatenate([F("Site_green"), F("Road_asphalt"), F("Retaining_edge_concrete"), F("Grey_paving")]))
    used = np.zeros(y.shape, bool); q = np.concatenate([np.load(f"{src}/{n}").ravel() for n in os.listdir(src) if n.startswith("f_")]); used[((v[q, 0] - lo[0]) / step).astype(int), ((v[q, 2] - lo[1]) / step).astype(int)] = True; used = ndimage.binary_closing(used, iterations=2) | used
    clear = ndimage.distance_transform_edt(~used) * step   # trees of the hills keep away from everything the model holds
    p = p - O; f = f if np.cross(p[f[0, 1]] - p[f[0, 0]], p[f[0, 2]] - p[f[0, 0]])[1] > 0 else f[:, ::-1]; nn = smooth_normals(p, f); q = ndimage.gaussian_filter(rng.normal(size=y.shape), 5); q = (q / q.std()).ravel()[:, None]; dry = np.clip(0.42 + 0.3 * q, 0, 1); tint = (lin(78, 94, 48) * (1 - dry) + lin(118, 116, 70) * dry) / 0.62
    # vertex colours would move the triplanar picture about (GEO_FRAG TRI): plain mapping here
    hm = g.material("far hills", rough=1.0, tex=T["lawn"], normal=0.5); g.node("far hills", g.mesh("far hills", p, f, hm, nn, p[:, [0, 2]] / 9.0, np.clip(tint, 0, 1))); low["site"] = min(low["site"], p[:, 1].min())
    leaf = {k: f"{t}/foliage_{k}.png" for k in ("broadleaf", "light")}
    for k, w in leaf.items(): Image.open(f"{tex}/foliage_{k}.png").save(w)
    bark = g.material("far tree bark", lin(92, 80, 66), 0.95); lm = {k: g.material(f"far leaves {k}", rough=0.7, tex=(w,), cut=True, extras=dict(aquaflowLeaf=True)) for k, w in leaf.items()}; count = 0
    grove = ndimage.gaussian_filter(rng.normal(size=y.shape), 3.2); grove /= grove.std()
    for kind, (H, cr, mat) in enumerate(((8.5, 3.6, "broadleaf"), (10.5, 3.3, "light"), (6.5, 3.4, "broadleaf"))):
        I, J = np.nonzero((clear > 18) & (dist < 900) & (rng.random(y.shape) < np.clip(0.05 + 0.33 * (grove > 0.7), 0, 1) * np.exp(-dist / 650))); u = rng.uniform(-0.5, 0.5, (len(I), 2)); i, j = np.clip(I + 0.5 + u[:, 0], 0, y.shape[0] - 1), np.clip(J + 0.5 + u[:, 1], 0, y.shape[1] - 1)
        yy = ndimage.map_coordinates(y, [i - 0.5, j - 0.5], order=1, mode="nearest"); pos = np.column_stack([lo[0] + i * step, yy - 0.25, lo[1] + j * step]) - O; a = rng.uniform(0, 6.283, len(I)); s = rng.uniform(0.7, 1.35, len(I)); Q = np.column_stack([0 * a, np.sin(a / 2), 0 * a, np.cos(a / 2)]); S = np.column_stack([s, s * rng.uniform(0.85, 1.15, len(I)), s]); count += len(I)
        for n, (pp, ii, nr, uv, c, mm) in enumerate(tree(60 + kind, H, cr, 90, cr * 0.72, mat)): g.node(f"far tree {kind} {n}", g.mesh(f"far tree {kind} {n}", pp, ii, bark if mm == "bark" else lm[mm], nr, uv, np.clip(c, 0, 1)), (pos, Q, S))
    for k, q in G.items(): size = q.save(f"{out}/{k}.glb"); json.dump(dict(run=k, lowest=float(low[k]), triangles=q.tris), open(f"{out}/{k}.json", "w")); print(k, f"{size / 1048576:.1f} MB, {q.tris} triangles", flush=True)
    print("trees", count)


if __name__ == "__main__": main()
