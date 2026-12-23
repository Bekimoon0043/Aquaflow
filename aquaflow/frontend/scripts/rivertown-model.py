# "Fallowmere" site model for AquaFlow Render: terrain with the plunge pool, river bed and plateau stream, the rock
# cliff the falls leave from (lips exactly on the plan's fall lips), cascade ledges, boulders in and along the water,
# stone quay walls, two weir sills, an arched stone bridge, old-town buildings with recessed windows, shop fronts,
# balconies, cornices, tiled roofs and chimneys, the plaza with its fountain basin, lamps, railings, benches, planters.
# Real-world PBR textures (ambientCG, CC0) mapped at real scale; ORM pictures (R occlusion, G roughness, B metal).
#   blender -b --factory-startup --python rivertown-model.py -- <plan.json> <texture dir> <out.glb> [<out.blend>]
# plan.json comes from rivertown-plan.mjs --write; textures from the ambientCG zips (see make-rivertown.sh).
# Plan (x east, y south) -> Blender (x, -y, z); glTF export turns it y-up.
import bpy, bmesh, sys, json, math, random, os
import numpy as np

argv = sys.argv[sys.argv.index("--") + 1:]
plan_path, TEX, out = argv[:3]; blend_out = argv[3] if len(argv) > 3 else None
P = json.load(open(plan_path)); random.seed(11); rng = np.random.default_rng(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
L = P["LEVELS"]; CL = P["CLIFF"]; STREET = L["street"]
ss = lambda t: (lambda u: u * u * (3 - 2 * u))(np.clip(t, 0, 1))
def B(x, y, z): return (float(x), float(-y), float(z))          # plan -> Blender

# ── noise ────────────────────────────────────────────────────────────────────────────────────
def _hash(ix, iy, seed):
    h = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFF) / 65535.0
def vnoise(x, y, seed=0):
    x = np.asarray(x, float); y = np.asarray(y, float); ix = np.floor(x); iy = np.floor(y); fx = x - ix; fy = y - iy
    ux = fx * fx * (3 - 2 * fx); uy = fy * fy * (3 - 2 * fy)
    a = _hash(ix, iy, seed); b = _hash(ix + 1, iy, seed); c = _hash(ix, iy + 1, seed); d = _hash(ix + 1, iy + 1, seed)
    return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy
def fbm(x, y, oct=4, seed=0):
    s, amp, f, tot = 0.0, 1.0, 1.0, 0.0
    for o in range(oct): s = s + amp * (vnoise(x * f, y * f, seed + o * 17) * 2 - 1); tot += amp; amp *= 0.5; f *= 2.03
    return s / tot

# ── materials ────────────────────────────────────────────────────────────────────────────────
_imgs = {}
def img(path, color=True):
    if path not in _imgs:
        im = bpy.data.images.load(path); im.colorspace_settings.name = "sRGB" if color else "Non-Color"; _imgs[path] = im
    return _imgs[path]
def gltf_group():
    g = bpy.data.node_groups.get("glTF Material Output")
    if g: return g
    g = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    g.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat"); g.nodes.new("NodeGroupInput"); return g
TILE = {}
def tex_mat(name, aid, tile, tint=None, metal=None, rough=None):
    """A textured material. tile = metres one picture covers (real scale)."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; TILE[name] = tile
    tc = nt.nodes.new("ShaderNodeTexImage"); tc.image = img(os.path.join(TEX, f"{aid}_col.jpg"))
    if tint:
        mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"; mx.inputs["Factor"].default_value = 1.0
        nt.links.new(tc.outputs["Color"], mx.inputs["A"]); mx.inputs["B"].default_value = (*tint, 1); nt.links.new(mx.outputs["Result"], b.inputs["Base Color"])
    else: nt.links.new(tc.outputs["Color"], b.inputs["Base Color"])
    tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = img(os.path.join(TEX, f"{aid}_nrm.jpg"), False)
    nm = nt.nodes.new("ShaderNodeNormalMap"); nt.links.new(tn.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    to = nt.nodes.new("ShaderNodeTexImage"); to.image = img(os.path.join(TEX, f"{aid}_orm.jpg"), False)
    sp = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(to.outputs["Color"], sp.inputs["Color"])
    nt.links.new(sp.outputs["Green"], b.inputs["Roughness"]); nt.links.new(sp.outputs["Blue"], b.inputs["Metallic"])
    go = nt.nodes.new("ShaderNodeGroup"); go.node_tree = gltf_group(); nt.links.new(sp.outputs["Red"], go.inputs["Occlusion"])
    return m
def plain(name, rgb, rough=0.6, metal=0.0, emis=None, strength=1.0, alpha=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]; TILE[name] = 1.0
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if emis: b.inputs["Emission Color"].default_value = (*emis, 1); b.inputs["Emission Strength"].default_value = strength
    if alpha is not None: b.inputs["Alpha"].default_value = alpha; m.blend_method = "BLEND"
    return m

M = {}
M["brick"] = tex_mat("brick wall", "Bricks094", 1.9)
M["ashlar"] = tex_mat("stone ashlar", "Bricks113A", 2.6)
M["quay"] = tex_mat("quay wall stone", "Bricks076A", 2.4)
M["roof"] = tex_mat("roof tiles", "RoofingTiles012A", 2.2)
M["roof2"] = tex_mat("roof tiles old", "RoofingTiles012A", 2.2, tint=(0.66, 0.52, 0.46))
M["wood"] = tex_mat("wood door", "Planks037A", 1.6, tint=(0.55, 0.42, 0.32))
M["shutter"] = tex_mat("wood shutters", "Planks037A", 1.6, tint=(0.32, 0.48, 0.38))
M["bench"] = tex_mat("bench wood", "Planks037A", 1.6)
M["cobbles"] = tex_mat("street paving", "PavingStones070", 2.2)
M["plaza"] = tex_mat("plaza paving stone", "PavingStones128", 3.0)
M["rock"] = tex_mat("river rock", "Rock030", 1.8)
M["cliff"] = tex_mat("cliff rock", "Rock051", 4.0)
M["cliffwet"] = tex_mat("cliff rock wet", "Rock051", 4.0, tint=(0.62, 0.62, 0.62))
M["bed"] = tex_mat("river bed gravel", "Gravel023", 2.0, tint=(0.36, 0.34, 0.3))
M["grass"] = tex_mat("grass", "Grass005", 3.0, tint=(0.8, 0.85, 0.75))
M["trim"] = tex_mat("stone trim", "Concrete034", 2.0, tint=(0.86, 0.80, 0.70))
M["weir"] = tex_mat("weir stone wet", "Bricks076A", 2.4, tint=(0.6, 0.6, 0.6))
M["metal"] = tex_mat("dark metal", "Metal027", 1.0, tint=(0.35, 0.35, 0.37))
PLASTER = {}
def plaster(t):
    k = tuple(round(c, 2) for c in t)
    if k not in PLASTER: PLASTER[k] = tex_mat(f"plaster {len(PLASTER) + 1}", "Plaster003", 3.0, tint=k)
    return PLASTER[k]
M["glass"] = plain("window glass", (0.05, 0.06, 0.07), rough=0.06, alpha=0.28)
M["frame"] = plain("window frame paint", (0.78, 0.76, 0.7), rough=0.5)
M["frame_dark"] = plain("window frame dark", (0.12, 0.16, 0.13), rough=0.45)
M["room_dark"] = plain("room dark", (0.035, 0.03, 0.028), rough=0.9)
M["room_lit"] = [plain("room lit warm", (0.9, 0.62, 0.36), 0.8, emis=(1.0, 0.62, 0.32), strength=1.6),
                 plain("room lit soft", (0.85, 0.7, 0.5), 0.8, emis=(1.0, 0.75, 0.48), strength=1.1),
                 plain("room lit amber", (0.8, 0.5, 0.25), 0.8, emis=(1.0, 0.5, 0.2), strength=1.3),
                 plain("room lit dim", (0.6, 0.45, 0.32), 0.8, emis=(0.9, 0.6, 0.38), strength=0.55)]
M["shop_lit"] = plain("shop lit", (0.95, 0.85, 0.7), 0.7, emis=(1.0, 0.82, 0.6), strength=2.4)
M["awning"] = [plain("awning red", (0.42, 0.06, 0.05), 0.85), plain("awning green", (0.08, 0.22, 0.14), 0.85), plain("awning blue", (0.07, 0.12, 0.28), 0.85)]
M["lampglow"] = plain("lamp lantern glow", (1, 0.85, 0.6), 0.4, emis=(1.0, 0.78, 0.5), strength=6.0)
M["pooltile"] = plain("fountain pool tile", (0.06, 0.12, 0.13), 0.35)
M["soil"] = plain("planter soil", (0.06, 0.045, 0.03), 0.95)

# ── geometry buffers: one per material ───────────────────────────────────────────────────────
class Geo:
    def __init__(s): s.v = []; s.f = []; s.uv = []; s.sm = []
GEO = {}
def geo(m): return GEO.setdefault(m.name, (m, Geo()))[1]
def newell(pts):
    n = np.zeros(3)
    for i in range(len(pts)):
        a, b = np.array(pts[i]), np.array(pts[(i + 1) % len(pts)])
        n += [(a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1])]
    l = np.linalg.norm(n); return n / l if l > 1e-12 else n
def auto_uv(pts, tile, n=None):
    n = newell(pts) if n is None else n; ax = np.abs(n)
    if ax[2] > 0.7: return [(p[0] / tile, p[1] / tile) for p in pts]
    if ax[0] >= ax[1]: return [(p[1] / tile * (1 if n[0] > 0 else -1), p[2] / tile) for p in pts]
    return [(p[0] / tile * (-1 if n[1] > 0 else 1), p[2] / tile) for p in pts]
def face(m, pts, uvs=None, out=None, smooth=False):
    """A face in Blender coords; `out` (vector) flips it to face that way."""
    if out is not None and np.dot(newell(pts), out) < 0: pts = pts[::-1]; uvs = uvs[::-1] if uvs else None
    g = geo(m); i0 = len(g.v); g.v.extend(pts); g.f.append(tuple(range(i0, i0 + len(pts)))); g.uv.append(uvs or auto_uv(pts, TILE[m.name])); g.sm.append(smooth)
def solid(m, verts, faces, smooth=False, uvf=None):
    """A closed convex-ish solid: faces turned outward from its centre."""
    c = np.mean(np.array(verts), 0)
    for f in faces:
        pts = [verts[i] for i in f]; fc = np.mean(np.array(pts), 0)
        face(m, pts, uvf(pts) if uvf else None, out=fc - c, smooth=smooth)
BOXF = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
def bbox(m, x0, x1, y0, y1, z0, z1):
    """Axis box in Blender coords."""
    x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); z0, z1 = sorted((z0, z1))
    v = [(x, y, z) for z in (z0, z1) for (x, y) in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    solid(m, v, BOXF)
def obox(m, p0, p1, half, z0, z1, z0b=None, z1b=None):
    """A beam between two plan points (half width), bottom/top z at each end."""
    z0b = z0 if z0b is None else z0b; z1b = z1 if z1b is None else z1b
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]; l = math.hypot(dx, dy) or 1; nx, ny = -dy / l * half, dx / l * half
    c = [(p0[0] + nx, p0[1] + ny), (p1[0] + nx, p1[1] + ny), (p1[0] - nx, p1[1] - ny), (p0[0] - nx, p0[1] - ny)]
    zb = [z0, z0b, z0b, z0]; zt = [z1, z1b, z1b, z1]
    v = [B(x, y, zb[i]) for i, (x, y) in enumerate(c)] + [B(x, y, zt[i]) for i, (x, y) in enumerate(c)]
    solid(m, v, BOXF)
def add_grid(m, V, UV, smooth=True, mats=None):
    """A grid of shared vertices (R, C, 3) in Blender coords, faces (r,c)->(r+1,c+1) wound for the given order."""
    g = geo(m); R, C = V.shape[:2]; i0 = len(g.v); g.v.extend(map(tuple, V.reshape(-1, 3)))
    for r in range(R - 1):
        for c in range(C - 1):
            a = i0 + r * C + c; g.f.append((a, a + 1, a + C + 1, a + C)); g.sm.append(smooth)
            g.uv.append([tuple(UV[r, c]), tuple(UV[r, c + 1]), tuple(UV[r + 1, c + 1]), tuple(UV[r + 1, c])])

# ── river and stream centre lines ──────────────────────────────────────────────────────────────
def channel(path, depth, step=0.25):
    out = []
    for i in range(len(path) - 1):
        a, b = path[i], path[i + 1]; l0 = a["level"] - a.get("drop", 0); n = max(1, int(math.hypot(b["x"] - a["x"], b["y"] - a["y"]) / step))
        for k in range(n):
            t = k / n; out.append((a["x"] + (b["x"] - a["x"]) * t, a["y"] + (b["y"] - a["y"]) * t, l0 + (b["level"] - l0) * t, (a["width"] + (b["width"] - a["width"]) * t) / 2, depth))
    e = path[-1]; out.append((e["x"], e["y"], e["level"], e["width"] / 2, depth)); return np.array(out)
RPATH = P["RIVER"]["path"] + [{"x": 10.5, "y": 85, "level": 1.4, "width": 8.6}]
RIV = channel(RPATH, P["RIVER"]["depth"]); UPS = channel([{"x": -4.5, "y": -92, "level": 13.8, "width": 5.2}] + P["UPPER"]["path"], P["UPPER"]["depth"])
TOWN_Y = P["TOWN_FROM_Y"]
RIV[:, 4] = 0.62 + (RIV[:, 4] - 0.62) * ss((RIV[:, 1] - (TOWN_Y - 5)) / 5)          # the natural stretch is shallow, the town channel deep
def nearest(ch, X, Y):
    """Distance to a channel's centre line and the index of the nearest sample (chunked)."""
    X = np.asarray(X, float).ravel(); Y = np.asarray(Y, float).ravel(); D = np.empty(X.size); I = np.empty(X.size, int)
    for s in range(0, X.size, 3000):
        dx = X[s:s + 3000, None] - ch[None, :, 0]; dy = Y[s:s + 3000, None] - ch[None, :, 1]; d2 = dx * dx + dy * dy
        I[s:s + 3000] = np.argmin(d2, 1); D[s:s + 3000] = np.sqrt(d2[np.arange(d2.shape[0]), I[s:s + 3000]])
    return D, I

# ── the cliff: top height per angle, lips ─────────────────────────────────────────────────────
DEG = math.pi / 180
FALLS = {f["id"]: f for f in P["FALLS"]}
def ell_point(a):  return np.array([CL["cx"] + CL["rx"] * math.cos(a * DEG), CL["cy"] + CL["ry"] * math.sin(a * DEG)])
def ell_in(a):
    """Inward unit normal of the cliff ellipse at angle a (plan)."""
    g = np.array([math.cos(a * DEG) / CL["rx"], math.sin(a * DEG) / CL["ry"]]); return -g / np.linalg.norm(g)
_as = np.linspace(CL["a0"], CL["a1"], 4000); _pts = np.array([ell_point(a) for a in _as]); _s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(_pts, axis=0).T))])
def arc_s(a): return float(np.interp(a, _as, _s))
FR = [dict(fr, s=arc_s(fr["a"])) for fr in P["FALL_ROCK"]]
def cliff_top(a):
    a = np.asarray(a, float); t = np.minimum(a - CL["a0"], CL["a1"] - a) / 44.0
    H = CL["endTop"] + (CL["top"] - CL["endTop"]) * ss(t) + (0.7 + 0.8 * (1 - ss(t))) * fbm(np.interp(a, _as, _s) * 0.22, 3.3, 4, 5)
    s = np.interp(a, _as, _s)
    for fr in FR:
        d = np.abs(s - fr["s"]) - fr["half"]; trans = 0.9 + 0.25 * (CL["top"] - fr["rock"])
        H = np.where(d < 0, fr["rock"], np.minimum(H, fr["rock"] + (H - fr["rock"]) * ss(d / trans)))
    return H

# ── terrain ──────────────────────────────────────────────────────────────────────────────────
PS = P["POOL_SHAPE"]; FO = P["FOUNTAIN"]; PZ = P["PLAZA"]
def terrain(X, Y, with_class=False):
    X = np.asarray(X, float); Y = np.asarray(Y, float)
    w_town = ss((Y + 22.5) / 3.0)
    nat = STREET + 2.7 * ss((-19 - Y) / 15) + 1.8 * ss((np.abs(X + 4) - 20) / 16) + 0.55 * fbm(X * 0.07, Y * 0.07, 4, 1) * (1 - w_town)
    h = w_town * STREET + (1 - w_town) * nat
    edge = np.maximum(np.maximum(np.abs(X) - 52, 0) / 20, np.maximum(-82 - Y, 0) / 12) * ss((56 - Y) / 12)
    h = h + 30 * ss(edge * 0.8) * (0.75 + 0.35 * fbm(X * 0.03, Y * 0.03, 3, 44)) + 2.5 * ss(edge * 3) * fbm(X * 0.08, Y * 0.08, 3, 45)
    # behind the cliff: the plateau
    ex, ey = (X - CL["cx"]) / CL["rx"], (Y - CL["cy"]) / CL["ry"]; r = np.hypot(ex, ey); a = np.degrees(np.arctan2(ey, ex))
    inr = (a >= CL["a0"]) & (a <= CL["a1"]); dout = (r - 1) * 9.5
    plat = cliff_top(np.clip(a, CL["a0"], CL["a1"])) + 0.25 * fbm(X * 0.15, Y * 0.15, 3, 2) + 0.03 * np.maximum(0, dout)
    h = np.where(inr & (dout > 0.6), np.maximum(plat, h * 0), h)
    h = np.where(inr & (dout > 0) & (dout <= 0.6), 2.0, h)
    # the plunge pool and its rocky shore
    north = Y < CL["cy"]; crx = np.where(north, PS["coreN"]["rx"], PS["coreS"]["rx"]); cry = np.where(north, PS["coreN"]["ry"], PS["coreS"]["ry"])
    rc = np.hypot((X - CL["cx"]) / crx, (Y - CL["cy"]) / cry) * (1 + 0.04 * fbm(X * 0.2, Y * 0.2, 3, 3))
    pool_h = np.where(rc <= 1, L["poolBed"] + (L["pool"] - L["poolBed"]) * ss((rc - 0.5) / 0.5), L["pool"] + (rc - 1) * 9 * 0.85 + 0.3 * fbm(X * 0.4, Y * 0.4, 3, 4))
    front = ~(inr & (dout > 0))
    h = np.where(front, np.minimum(h, pool_h), h)
    # rivers
    wl = np.full(X.shape, -1.0); dch = np.full(X.shape, 99.0); town_ch = np.zeros(X.shape, bool); rhw = np.ones(X.shape)
    for ch in (RIV, UPS):
        D, I = nearest(ch, X, Y); D = D.reshape(X.shape); I = I.reshape(X.shape); s = ch[I]; lv, hw, dp = s[..., 2], s[..., 3], s[..., 4]
        town = (s[..., 1] >= TOWN_Y) & (ch is RIV)
        nat_bed = np.where(D < 0.92 * hw, lv - dp + dp * (D / (0.92 * hw)) ** 2, lv + (D - 0.92 * hw) * 0.8 - np.maximum(0, D - 0.92 * hw - 0.8) * 0.4) + 0.12 * fbm(X * 0.5, Y * 0.5, 3, 6)
        town_bed = np.where(D < hw + 0.4, lv - dp + 0.25 * (D / hw) ** 2, 99)
        h = np.minimum(h, np.where(town, town_bed, nat_bed))
        near = D < hw + 3.5; take = near & (D < dch)
        wl = np.where(take, lv, wl); dch = np.where(take, D, dch); town_ch = np.where(take, town, town_ch); rhw = np.where(take, hw, rhw)
    # fountain basin
    rf = np.hypot(X - FO["x"], Y - FO["y"]); h = np.where(rf < FO["r"], FO["bed"], h)
    if not with_class: return h
    cls = np.zeros(X.shape, int)                                                     # 0 grass
    paved = (w_town > 0.5) & (X > -27) & (X < 49) & (Y < 58)
    cls = np.where(paved, 1, cls)                                                    # 1 street paving
    cls = np.where(paved & (X > PZ["x0"]) & (X < PZ["x1"] + 12) & (Y > PZ["y0"]) & (Y < PZ["y1"]), 2, cls)  # 2 plaza
    shore = front & (rc > 0.85) & (rc < 1.32) & (h > L["pool"] - 0.6)
    cls = np.where(shore, 4, cls)                                                    # 4 rock
    cls = np.where(~town_ch & (dch < rhw + 2.2) & (h > wl - 0.3), 4, cls)
    wet = ((dch < rhw + 0.6) & (h < wl - 0.06)) | (front & (rc < 0.97) & (h < L["pool"] - 0.06))
    cls = np.where(wet, 3, cls)                                                      # 3 river bed
    cls = np.where(rf < FO["r"], 5, cls)                                             # 5 pool tile
    return h, cls

# ── ground mesh ──────────────────────────────────────────────────────────────────────────────
S = 0.4; xs = np.arange(-72, 72 + S / 2, S); ys = np.arange(-96, 70 + S / 2, S); X, Y = np.meshgrid(xs, ys)
H = terrain(X, Y)
cx_, cy_ = (X[:-1, :-1] + X[1:, 1:]) / 2, (Y[:-1, :-1] + Y[1:, 1:]) / 2
_, CLS = terrain(cx_, cy_, True)
# steep faces are rock
gzx = (H[:-1, 1:] - H[:-1, :-1] + H[1:, 1:] - H[1:, :-1]) / (2 * S); gzy = (H[1:, :-1] - H[:-1, :-1] + H[1:, 1:] - H[:-1, 1:]) / (2 * S)
steep = np.hypot(gzx, gzy) > 0.85
CLS = np.where(steep & (CLS == 0) & (np.hypot((cx_ - CL["cx"]) / CL["rx"], (cy_ - CL["cy"]) / CL["ry"]) < 1.7), 6, CLS)
ny, nx = X.shape
gm = [M["grass"], M["cobbles"], M["plaza"], M["bed"], M["rock"], M["pooltile"], M["cliff"]]
verts = np.stack([X.ravel(), -Y.ravel(), H.ravel()], 1)
i0 = (np.arange(ny - 1)[:, None] * nx + np.arange(nx - 1)[None, :]).ravel()
faces = np.stack([i0, i0 + nx, i0 + nx + 1, i0 + 1], 1)                            # CCW seen from above in Blender coords (y flipped)
me = bpy.data.meshes.new("ground"); me.vertices.add(len(verts)); me.vertices.foreach_set("co", verts.astype(np.float32).ravel())
me.loops.add(faces.size); me.loops.foreach_set("vertex_index", faces.astype(np.int32).ravel()); me.polygons.add(len(faces))
me.polygons.foreach_set("loop_start", (np.arange(len(faces)) * 4).astype(np.int32)); me.polygons.foreach_set("loop_total", np.full(len(faces), 4, np.int32))
for m in gm: me.materials.append(m)
me.polygons.foreach_set("material_index", CLS.ravel().astype(np.int32)); me.polygons.foreach_set("use_smooth", np.ones(len(faces), bool))
tiles = np.array([TILE[m.name] for m in gm]); lt = tiles[CLS.ravel()]
lv_ = faces.ravel(); uvx = verts[lv_, 0] / np.repeat(lt, 4); uvy = verts[lv_, 1] / np.repeat(lt, 4)
me.update(calc_edges=True); uvl = me.uv_layers.new(name="UVMap"); uvl.data.foreach_set("uv", np.stack([uvx, uvy], 1).astype(np.float32).ravel())
ground = bpy.data.objects.new("ground", me); bpy.context.scene.collection.objects.link(ground)
def gh(x, y): return float(terrain(np.array([x]), np.array([y]))[0])
def river_at(x, y):
    """Water level, half width, bed and 'town' at a plan point near the river (nearest sample)."""
    D, I = nearest(RIV, [x], [y]); s = RIV[I[0]]; return s[2], s[3], D[0], s[1] >= TOWN_Y

# ── the cliff face ───────────────────────────────────────────────────────────────────────────
def lip_hit(fid, b, n):
    """Displacement along n from b to the fall's lip line, and where along the lip (0..1)."""
    lp = FALLS[fid]["lip"]; p0 = np.array([lp[0]["x"], lp[0]["y"]]); p1 = np.array([lp[-1]["x"], lp[-1]["y"]]); d = p1 - p0
    A = np.array([[n[0], -d[0]], [n[1], -d[1]]]); sol = np.linalg.solve(A, p0 - b); return sol[0], sol[1]
cols = int(_s[-1] / 0.15); ROWS = 96; ZB = 0.6
def rock_disp(s, z):
    """How far the rock face stands out from the cliff line (m): bedded layers, joints, cracks, lumps, a talus foot."""
    zw = z + 0.45 * np.sin(s * 0.09) + 0.5 * fbm(s * 0.04, 1.7, 2, 21)
    th = 0.78; layer = np.floor(zw / th); jl = zw / th - layer
    seg = s / 4.8 + layer * 0.61; k0 = np.floor(seg); u = ss((seg - k0 - 0.75) / 0.25)
    lay = (_hash(layer, k0, 9) * (1 - u) + _hash(layer, k0 + 1, 9) * u) * 0.55
    crack_h = 0.16 * (1 - ss(jl / 0.14))                                             # bedding joints: thin recessed lines
    cv = s / 3.3 + 0.35 * fbm(z * 0.25, s * 0.05, 2, 23); crack_v = 0.14 * np.exp(-((cv - np.floor(cv) - 0.5) / 0.05) ** 2)
    d = 0.2 + lay - crack_h - crack_v + 0.42 * fbm(s * 0.33, z * 0.33, 4, 8) + 0.1 * fbm(s * 1.7, z * 1.7, 3, 31) + 0.75 * (fbm(s * 0.06, z * 0.045, 2, 12) + 0.5)
    d = d + np.maximum(0, L["pool"] + 1.0 - z) * 0.45                                # the foot flares out into a talus under the water line
    return np.maximum(0.02, d)
CV = np.zeros((ROWS + 1, cols + 1, 3)); CUV = np.zeros((ROWS + 1, cols + 1, 2)); WETC = np.zeros(cols + 1, bool); CAP = []
for c in range(cols + 1):
    s = c / cols * _s[-1]; a = float(np.interp(s, _s, _as)); b = ell_point(a); n = ell_in(a); Hc = float(cliff_top(a)); tg = np.array([-n[1], n[0]])
    lip = None; near_lip = 9.0
    for fr in FR:
        if abs(s - fr["s"]) <= fr["half"] + 0.05:
            dl, t = lip_hit(fr["id"], b, n)
            if -0.05 <= t <= 1.05: lip = (dl, fr["rock"])
        if abs(s - fr["s"]) <= fr["half"] + 1.6: WETC[c] = True
        near_lip = min(near_lip, abs(s - fr["s"]) - fr["half"])
    zs = ZB + (Hc - ZB) * np.arange(ROWS + 1) / ROWS
    ds = rock_disp(np.full(zs.shape, s), zs); sl = 0.35 * fbm(np.full(zs.shape, s * 0.2), zs * 0.2, 3, 41)   # sideways wander of the face
    for r in range(ROWS + 1):
        z = zs[r]; d = float(ds[r]); side = float(sl[r]) * float(ss(np.array((near_lip - 0.2) / 0.8)))
        if lip:
            dl, rock = lip
            if z >= rock - 0.12: d = dl
            elif z >= rock - 0.5: d = max(0.0, dl - 0.3)
            else: d = max(0.0, min(d, dl - 0.55))
        p = b + n * d + tg * side; CV[r, c] = B(p[0], p[1], z); CUV[r, c] = ((s + side) / 4.0, z / 4.0)
    top = CV[ROWS, c]; bk = b - n * 1.2; CAP.append((top, B(bk[0], bk[1], Hc + 0.02)))
# faces of the cliff: wet near falls; rows wound so the face looks to the pool (Blender y flipped)
for c in range(cols):
    m = M["cliffwet"] if WETC[c] or WETC[c + 1] else M["cliff"]; g = geo(m)
    for r in range(ROWS):
        q = [tuple(CV[r, c]), tuple(CV[r, c + 1]), tuple(CV[r + 1, c + 1]), tuple(CV[r + 1, c])]
        uvs = [tuple(CUV[r, c]), tuple(CUV[r, c + 1]), tuple(CUV[r + 1, c + 1]), tuple(CUV[r + 1, c])]
        a = float(np.interp((c + 0.5) / cols * _s[-1], _s, _as)); n = ell_in(a)
        face(m, q, uvs, out=np.array([n[0], -n[1], 0.0]), smooth=True)
    t0, b0 = CAP[c]; t1, b1 = CAP[c + 1]
    face(M["cliff"], [t0, t1, b1, b0], out=np.array([0, 0, 1.0]), smooth=True)

# cascade ledges under the east fall: one per step, top just under the water of that step
def lip_frame(fid):
    lp = FALLS[fid]["lip"]; p0 = np.array([lp[0]["x"], lp[0]["y"]]); p1 = np.array([lp[-1]["x"], lp[-1]["y"]]); d = (p1 - p0) / np.linalg.norm(p1 - p0)
    return p0, p1, d, np.array([-d[1], d[0]])                                        # "right" of the walking direction (plan, y south)
def rough_block(m, p0, p1, nrm, front, back, z0, z1, jag=0.12, seed=0):
    """A rock block: across p0..p1, from `back` behind to `front` ahead of the line (along nrm), flat top z1, rough sides."""
    lr = random.Random(seed); pts = []
    for (pp, sgn) in ((p0, -1), (p1, 1)):
        pass
    c = [p0 + nrm * front, p1 + nrm * front, p1 - nrm * back, p0 - nrm * back]
    v = [B(*q, z0) for q in c] + [B(*q, z1) for q in c]
    solid(m, v, BOXF)
    for k in range(5):                                                               # rough lumps against the sides and front (below the top)
        t = lr.random(); q = p0 + (p1 - p0) * (0 if k < 2 else 1) + nrm * (front - 0.4 - lr.random() * (front + back) * 0.6)
        stone(q[0], q[1], 0.5 + lr.random() * 0.5, z1 - 0.35 - lr.random() * 0.8, seed=seed * 7 + k, mat=m)

# ── stones ───────────────────────────────────────────────────────────────────────────────────
_ico = {}
def unit_ico(sub):
    if sub not in _ico:
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
        _ico[sub] = (np.array([v.co[:] for v in bm.verts]), [tuple(v.index for v in f.verts) for f in bm.faces]); bm.free()
    return _ico[sub]
STONES = []
def stone(x, y, r, zc, az=0.65, seed=0, mat=None):
    """A lumpy boulder of horizontal radius r centred at plan (x, y), centre height zc."""
    lr = np.random.default_rng(seed + 1000); V, F = unit_ico(3 if r > 0.55 else 2)
    k = lr.normal(size=(6, 3)); k /= np.linalg.norm(k, axis=1)[:, None]; ph = lr.uniform(0, 6.28, 6); fr = lr.uniform(1.2, 3.2, 6)
    bump = sum((0.16 / (1 + i * 0.5)) * np.sin(V @ k[i] * fr[i] + ph[i]) for i in range(6))
    ax = lr.uniform(0.75, 1.45); ay = lr.uniform(0.6, 1.05); yaw = lr.uniform(0, 6.28)
    W = V * (1 + bump)[:, None] * np.array([ax * r, ay * r, az * r])
    W[:, 2] = np.where(W[:, 2] < -0.55 * az * r, -0.55 * az * r + (W[:, 2] + 0.55 * az * r) * 0.3, W[:, 2])   # flatter bottom
    for _ in range(int(lr.integers(3, 7))):                                         # broken faces: cut by planes
        pn = lr.normal(size=3); pn[2] = abs(pn[2]) * 0.6 + 0.1 if lr.random() < 0.5 else pn[2]; pn /= np.linalg.norm(pn)
        ext = np.array([ax * r, ay * r, az * r]); off = lr.uniform(0.55, 0.85) * float(np.abs(pn) @ ext)
        over = W @ pn - off; W = W - np.maximum(0, over)[:, None] * pn[None, :]
    cs, sn = math.cos(yaw), math.sin(yaw); X_ = W[:, 0] * cs - W[:, 1] * sn; Y_ = W[:, 0] * sn + W[:, 1] * cs
    pts = [B(x + X_[i], y + Y_[i], zc + W[i, 2]) for i in range(len(W))]
    m = mat or M["rock"]; g = geo(m); i0 = len(g.v); g.v.extend(pts)
    for f in F:
        q = [pts[i] for i in f]; n = newell(q); c = np.mean(np.array(q), 0); ctr = np.array(B(x, y, zc))
        if np.dot(n, c - ctr) < 0: f = f[::-1]; q = q[::-1]
        g.f.append(tuple(i0 + i for i in f)); g.uv.append(auto_uv(q, TILE[m.name])); g.sm.append(True)
    STONES.append((x, y, r, zc))
def place_stone(x, y, r, kind, water, seed):
    """Put a boulder in water of level `water` so that it breaks the surface (emerge, awash) or lies under it (sub)."""
    bed = gh(x, y); lr = random.Random(seed)
    top = {"emerge": water + lr.uniform(0.12, 0.25 + 0.55 * r), "awash": water + lr.uniform(0.0, 0.07), "sub": water - lr.uniform(0.15, 0.45)}[kind]
    az = lr.uniform(0.7, 1.05) if r > 0.5 else lr.uniform(0.55, 0.85); zc = top - r * az                     # the rest is buried in the bed
    if zc - r * az > bed - 0.1: zc = bed - 0.1 + r * az
    stone(x, y, r, zc, az, seed)

def ok_spot(x, y, r):
    if any(math.hypot(x - q["x"], y - q["y"]) < r + 0.9 for q in P["CLIFF_LIGHTS"]): return False
    if any(math.hypot(x - sx, y - sy) < (r + sr) * 0.85 for (sx, sy, sr, _) in STONES): return False
    if abs(y - P["BRIDGE"]["y"]) < P["BRIDGE"]["half"] + r + 0.4: return False
    for i, p in enumerate(P["RIVER"]["path"]):
        if p.get("drop") and math.hypot(x - p["x"], y - p["y"]) < 2.0 + r: return False       # not on the weir sill
    return True
def river_stones(y0, y1, n, rmin, rmax, seed, bank_bias=0.5, kinds=(0.5, 0.2, 0.3)):
    lr = random.Random(seed); placed = 0
    for _ in range(n * 30):
        if placed >= n: break
        y = lr.uniform(y0, y1); D, I = nearest(RIV, [0], [y]); s = RIV[I[0]]
        hw = s[3]; side = lr.choice((-1, 1)); u = lr.random() ** (1 - bank_bias * 0.7)
        # across: from the middle (u=0) to the bank (u=1)
        i = I[0]; a = RIV[max(0, i - 2)]; b = RIV[min(len(RIV) - 1, i + 2)]; t = np.array([b[0] - a[0], b[1] - a[1]]); t /= np.linalg.norm(t); nrm = np.array([-t[1], t[0]])
        r = rmin + (rmax - rmin) * lr.random() ** 1.5
        town = s[1] >= TOWN_Y; lim = hw - (r * 0.9 if town else 0.2)
        p = np.array([s[0], s[1]]) + nrm * side * u * lim
        if not ok_spot(p[0], p[1], r): continue
        lvl, _, _, _ = river_at(p[0], p[1]); k = lr.random()
        kind = "emerge" if k < kinds[0] else "awash" if k < kinds[0] + kinds[1] else "sub"
        if r < 0.45 and kind == "emerge" and u < 0.7: kind = "awash"
        place_stone(p[0], p[1], r, kind, lvl, seed * 1000 + placed); placed += 1
river_stones(-38.5, -20.5, 64, 0.22, 1.7, 1, bank_bias=0.25)
river_stones(-14.2, -4.5, 34, 0.25, 1.3, 2, kinds=(0.55, 0.25, 0.2))
river_stones(13.8, 24, 30, 0.25, 1.2, 3, kinds=(0.55, 0.25, 0.2))
river_stones(26, 58, 10, 0.3, 1.0, 4, kinds=(0.3, 0.3, 0.4))
# dry stones on the natural banks
lr = random.Random(5)
for k in range(40):
    y = lr.uniform(-38, -21); D, I = nearest(RIV, [0], [y]); s = RIV[I[0]]; side = lr.choice((-1, 1))
    x = s[0] + side * (s[3] + lr.uniform(-0.6, 3.2)); r = 0.3 + 1.1 * lr.random() ** 2
    if not ok_spot(x, y, r): continue
    g_ = gh(x, y); lvl = s[2]
    if g_ < lvl + 0.05: place_stone(x, y, r, "emerge", lvl, 5000 + k)
    else: stone(x, y, r, g_ + r * 0.25, 0.6, 5000 + k)
# the plunge pool: boulders at the foot of the falls and round the shore
def pool_stone(x, y, r, kind, seed):
    if ok_spot(x, y, r): place_stone(x, y, r, kind, L["pool"], seed)
for (x, y, r, k) in [(-9.4, -53.2, 1.9, "emerge"), (1.6, -53.0, 1.7, "emerge"), (-8.2, -49.6, 1.1, "emerge"), (-0.2, -49.3, 1.3, "emerge"), (-5.6, -49.0, 0.7, "awash"),
                      (-3.0, -48.4, 0.8, "emerge"), (-11.5, -50.8, 1.2, "emerge"), (3.5, -51.0, 1.0, "awash"), (-6.8, -47.0, 0.6, "sub"), (-1.4, -46.6, 0.9, "sub")]:
    pool_stone(x, y, r, k, int(abs(x * 100 + y)))
for fid in ("west-fall", "east-cascade"):
    p0, p1, d, nrm = lip_frame(fid); mid = (p0 + p1) / 2; reach = 2.2 + (2 * 1.4 if fid == "east-cascade" else 0)
    for j, (off, fw, r, k) in enumerate([(-1.0, 1.0, 1.0, "emerge"), (1.0, 1.0, 1.1, "emerge"), (-0.4, 2.2, 0.7, "awash"), (0.6, 2.6, 0.6, "emerge")]):
        q = mid + d * off * (np.linalg.norm(p1 - p0) / 2 + 0.6) + nrm * (reach * 0.5 + fw); pool_stone(q[0], q[1], r, k, 7000 + j + (50 if fid == "west-fall" else 0))
# talus: big blocks fallen at the foot of the cliff, away from where the falls land
lr = random.Random(12)
for k in range(60):
    sv = lr.uniform(1.0, _s[-1] - 1.0)
    if any(abs(sv - fr["s"]) < fr["half"] + 2.2 for fr in FR): continue
    a = float(np.interp(sv, _s, _as)); b = ell_point(a); n = ell_in(a); p_ = b + n * lr.uniform(0.9, 2.6); r = 0.5 + 1.4 * lr.random() ** 1.5
    pool_stone(p_[0], p_[1], r, lr.choice(("emerge", "emerge", "emerge", "awash")), 7600 + k)
lr = random.Random(8)
for k in range(46):
    a = lr.uniform(0, 2 * math.pi); north = math.sin(a) < 0
    if north and lr.random() < 0.6: continue
    cr = PS["coreN"] if north else PS["coreS"]; rr = lr.uniform(0.9, 1.08)
    x = CL["cx"] + cr["rx"] * rr * math.cos(a); y = CL["cy"] + cr["ry"] * rr * math.sin(a)
    if y > -40 and abs(x - (-3)) < 6: continue                                      # the river's way out
    r = 0.35 + 1.3 * lr.random() ** 2; pool_stone(x, y, r, lr.choice(("emerge", "emerge", "awash", "sub")), 7100 + k)
# east cascade ledges (stones for their rough sides come from rough_block)
p0, p1, d, nrm = lip_frame("east-cascade"); fe = FALLS["east-cascade"]; nst = fe["steps"]; run = fe["stepRun"]; dz = fe["drop"] / nst
for i in range(1, nst):
    top = fe["level"] - i * dz - 0.12
    rough_block(M["cliffwet"], p0 - d * 0.45 + nrm * (i * run), p1 + d * 0.45 + nrm * (i * run), nrm, 0.0, i * run + 1.6, ZB, top, seed=300 + i)

# ── quay walls, coping, railings ─────────────────────────────────────────────────────────────
BR = P["BRIDGE"]
def tangent(i, ch=RIV):
    a = ch[max(0, i - 3)]; b = ch[min(len(ch) - 1, i + 3)]; t = np.array([b[0] - a[0], b[1] - a[1]]); return t / np.linalg.norm(t)
idx = [i for i in range(len(RIV)) if TOWN_Y <= RIV[i][1] <= 69][::2]
for side in (-1, 1):
    face_pts, cop_in, cop_out, arc = [], [], [], [0.0]
    for i in idx:
        s = RIV[i]; t = tangent(i); n = np.array([-t[1], t[0]]) * side; c = np.array([s[0], s[1]])
        face_pts.append((c + n * (s[3] - 0.05), s[2] - s[4] - 0.3)); cop_in.append(c + n * (s[3] - 0.14)); cop_out.append(c + n * (s[3] + 0.95))
        if len(face_pts) > 1: arc.append(arc[-1] + float(np.linalg.norm(face_pts[-1][0] - face_pts[-2][0])))
    for k in range(len(face_pts) - 1):
        (pa, za), (pb, zb) = face_pts[k], face_pts[k + 1]; top = STREET + 0.02
        q = [B(*pa, za), B(*pb, zb), B(*pb, top), B(*pa, top)]
        uv = [(arc[k] / 2.4, za / 2.4), (arc[k + 1] / 2.4, zb / 2.4), (arc[k + 1] / 2.4, top / 2.4), (arc[k] / 2.4, top / 2.4)]
        mid = (pa + pb) / 2; i = idx[k]; cc = np.array([RIV[i][0], RIV[i][1]]); o = cc - mid
        face(M["quay"], q, uv, out=np.array([o[0], -o[1], 0.0]))
        # coping slab
        ci, co, cj, cq = cop_in[k], cop_out[k], cop_in[k + 1], cop_out[k + 1]
        v = [B(*ci, STREET - 0.1), B(*cj, STREET - 0.1), B(*cq, STREET - 0.1), B(*co, STREET - 0.1), B(*ci, STREET + 0.12), B(*cj, STREET + 0.12), B(*cq, STREET + 0.12), B(*co, STREET + 0.12)]
        solid(M["trim"], v, BOXF)
    # railing: posts every ~2 m, two rails; none across the bridge
    posts = []
    for k, i in enumerate(idx):
        if k % 8: continue
        s = RIV[i]; t = tangent(i); n = np.array([-t[1], t[0]]) * side; p = np.array([s[0], s[1]]) + n * (s[3] + 0.35)
        if abs(p[1] - BR["y"]) < BR["half"] + 0.3: posts.append(None); continue
        posts.append(p); bbox(M["metal"], p[0] - 0.045, p[0] + 0.045, -p[1] - 0.045, -p[1] + 0.045, STREET + 0.12, STREET + 1.1)
    for a, b in zip(posts, posts[1:]):
        if a is None or b is None: continue
        obox(M["metal"], a, b, 0.03, STREET + 1.06, STREET + 1.14); obox(M["metal"], a, b, 0.012, STREET + 0.55, STREET + 0.58)
        for k in range(1, 12):                                                       # balusters
            q = a + (b - a) * k / 12; bbox(M["metal"], q[0] - 0.011, q[0] + 0.011, -q[1] - 0.011, -q[1] + 0.011, STREET + 0.12, STREET + 1.06)

# ── weir sills ───────────────────────────────────────────────────────────────────────────────
rp = P["RIVER"]["path"]
for i, p in enumerate(rp):
    if not p.get("drop"): continue
    q = rp[i + 1]; t = np.array([q["x"] - p["x"], q["y"] - p["y"]]); t /= np.linalg.norm(t); n = np.array([-t[1], t[0]]); c = np.array([p["x"], p["y"]])
    hw = p["width"] / 2 + 0.6; lo = p["level"] - p["drop"]
    a0, a1 = c + n * hw, c - n * hw
    top = p["level"] - 0.16
    v = [B(*(a0 - t * 2.2), lo - 1.4), B(*(a1 - t * 2.2), lo - 1.4), B(*a1, lo - 1.4), B(*a0, lo - 1.4), B(*(a0 - t * 2.2), top - 0.25), B(*(a1 - t * 2.2), top - 0.25), B(*a1, top), B(*a0, top)]
    solid(M["weir"], v, BOXF)
    # an apron of rough stones just below the step
    lr = random.Random(40 + i)
    for k in range(9):
        u = lr.uniform(-0.85, 0.85); qq = c + n * (p["width"] / 2) * u + t * lr.uniform(1.6, 2.6)
        stone(qq[0], qq[1], lr.uniform(0.25, 0.45), lo - p.get("depth", 1.0) * 0 - 0.75, 0.6, 9000 + i * 20 + k)

# ── the bridge ───────────────────────────────────────────────────────────────────────────────
a_ = BR["span"] / 2; rise = BR["crown"] - BR["spring"]; Rr = (a_ * a_ + rise * rise) / (2 * rise); zc = BR["crown"] - Rr
xsB = np.linspace(-BR["reach"], BR["reach"], 69)
def intra(x): return zc + math.sqrt(max(0.0, Rr * Rr - x * x)) if abs(x) < a_ else 0.9
def deck(x): return BR["deckEnd"] + (BR["deckTop"] - BR["deckEnd"]) * (1 - (x / BR["reach"]) ** 2)
yN, yS = BR["y"] - BR["half"], BR["y"] + BR["half"]
for k in range(len(xsB) - 1):
    x0, x1 = xsB[k], xsB[k + 1]; X0, X1 = BR["cx"] + x0, BR["cx"] + x1
    for (yy, sg) in ((yN, 1), (yS, -1)):                                             # elevations (plan north face looks to -y plan = +y Blender)
        q = [B(X0, yy, intra(x0)), B(X1, yy, intra(x1)), B(X1, yy, deck(x1)), B(X0, yy, deck(x0))]
        face(M["ashlar"], q, out=np.array([0, sg, 0.0]))
    if abs(x0) < a_ and abs(x1) < a_:
        q = [B(X0, yN, intra(x0)), B(X1, yN, intra(x1)), B(X1, yS, intra(x1)), B(X0, yS, intra(x0))]
        face(M["ashlar"], q, out=np.array([0, 0, -1.0]))
    q = [B(X0, yN, deck(x0)), B(X1, yN, deck(x1)), B(X1, yS, deck(x1)), B(X0, yS, deck(x0))]
    face(M["cobbles"], q, out=np.array([0, 0, 1.0]))
    for (yy, sg) in ((yN, 1), (yS, -1)):                                             # parapets
        yi = yy + (0.42 if sg == 1 else -0.42)
        v = [B(X0, yy, deck(x0) - 0.05), B(X1, yy, deck(x1) - 0.05), B(X1, yi, deck(x1) - 0.05), B(X0, yi, deck(x0) - 0.05),
             B(X0, yy, deck(x0) + 0.95), B(X1, yy, deck(x1) + 0.95), B(X1, yi, deck(x1) + 0.95), B(X0, yi, deck(x0) + 0.95)]
        solid(M["ashlar"], v, BOXF)
        v = [B(X0, yy - sg * 0.04, deck(x0) + 0.95), B(X1, yy - sg * 0.04, deck(x1) + 0.95), B(X1, yi + sg * 0.04, deck(x1) + 0.95), B(X0, yi + sg * 0.04, deck(x0) + 0.95),
             B(X0, yy - sg * 0.04, deck(x0) + 1.07), B(X1, yy - sg * 0.04, deck(x1) + 1.07), B(X1, yi + sg * 0.04, deck(x1) + 1.07), B(X0, yi + sg * 0.04, deck(x0) + 1.07)]
        solid(M["trim"], v, BOXF)
# voussoir ring on both faces
angs = np.linspace(math.atan2(-zc + BR["spring"], -a_), math.atan2(-zc + BR["spring"], a_), 40)
for (yy, sg) in ((yN, 1), (yS, -1)):
    for k in range(len(angs) - 1):
        def rp_(t, rr): return (BR["cx"] + rr * math.cos(t), zc + rr * math.sin(t))
        (xa, za), (xb, zb_), (xc, zc2), (xd, zd) = rp_(angs[k], Rr), rp_(angs[k + 1], Rr), rp_(angs[k + 1], Rr + 0.62), rp_(angs[k], Rr + 0.62)
        yo = yy - sg * 0.06
        v = [B(xa, yy, za), B(xb, yy, zb_), B(xc, yy, zc2), B(xd, yy, zd), B(xa, yo, za), B(xb, yo, zb_), B(xc, yo, zc2), B(xd, yo, zd)]
        solid(M["trim"], v, [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])

# ── buildings ────────────────────────────────────────────────────────────────────────────────
class Frame:
    """Local wall frame: plan point = o + s*S + w*W (axis aligned); z absolute."""
    def __init__(s, o, S, W): s.o = np.array(o, float); s.S = np.array(S, float); s.W = np.array(W, float)
    def p(s, sv, wv, z): q = s.o + s.S * sv + s.W * wv; return B(q[0], q[1], z)
    def box(s, m, s0, s1, w0, w1, z0, z1):
        a = s.p(s0, w0, z0); b = s.p(s1, w1, z1); bbox(m, a[0], b[0], a[1], b[1], z0, z1)
    def quad(s, m, pts, out_w=1.0, uvs=None):
        q = [s.p(*pt) for pt in pts]; o = s.W * out_w; face(m, q, uvs, out=np.array([o[0], -o[1], 0.0]))
def wall_openings(F, m, length, z0, z1, ops, t):
    """Wall slab of thickness t (w from -t to 0) with rectangular openings [(s0, s1, zb, zt)] cut through."""
    xs_ = sorted(set([0.0, length] + [o[0] for o in ops] + [o[1] for o in ops]))
    for a, b in zip(xs_, xs_[1:]):
        if b - a < 1e-4: continue
        cut = sorted([(max(z0, o[2]), min(z1, o[3])) for o in ops if o[0] <= a + 1e-6 and o[1] >= b - 1e-6 and o[3] > z0 and o[2] < z1])
        z = z0
        for (zb, zt) in cut + [(z1, z1)]:
            if zb - z > 1e-4: F.box(m, a, b, -t, 0, z, zb)
            z = max(z, zt)
WIN = []
def window(F, s0, s1, zb, zt, t, kind, fm, lr, lit_p=0.45):
    """Frame, glass and the room behind an opening; kind: window | door | shop | french."""
    if kind == "door":
        F.box(M["wood"], s0, s1, -t * 0.55, -t * 0.45, zb, zt); F.box(fm, s0 - 0.0, s1, -t * 0.45, -t * 0.38, zt - 0.08, zt)
        F.box(M["trim"], s0 - 0.12, s1 + 0.12, 0, 0.06, zt, zt + 0.25); return
    gw = -0.17; back = -t - (1.4 if kind == "shop" else 0.9)
    room = M["shop_lit"] if kind == "shop" else (lr.choice(M["room_lit"]) if lr.random() < lit_p else M["room_dark"])
    F.quad(room, [(s0, back, zb), (s1, back, zb), (s1, back, zt), (s0, back, zt)])
    for (sa, sb) in ((s0, s0), (s1, s1)):
        F.quad(M["room_dark"], [(sa, -t, zb), (sa, back, zb), (sa, back, zt), (sa, -t, zt)], out_w=0.0)
    F.box(M["room_dark"], s0, s1, back, -t, zb - 0.05, zb); F.box(M["room_dark"], s0, s1, back, -t, zt, zt + 0.05)
    F.quad(M["glass"], [(s0, gw, zb), (s1, gw, zb), (s1, gw, zt), (s0, gw, zt)])
    fw = 0.07 if kind != "shop" else 0.1
    F.box(fm, s0, s1, gw - 0.05, gw + 0.04, zb, zb + fw); F.box(fm, s0, s1, gw - 0.05, gw + 0.04, zt - fw, zt)
    F.box(fm, s0, s0 + fw, gw - 0.05, gw + 0.04, zb, zt); F.box(fm, s1 - fw, s1, gw - 0.05, gw + 0.04, zb, zt)
    mid = (s0 + s1) / 2
    if kind in ("window", "french"):
        F.box(fm, mid - 0.03, mid + 0.03, gw - 0.04, gw + 0.03, zb, zt)
        tz = zb + (zt - zb) * 0.72; F.box(fm, s0, s1, gw - 0.04, gw + 0.03, tz - 0.03, tz + 0.03)
    else:
        F.box(fm, mid - 0.04, mid + 0.04, gw - 0.04, gw + 0.03, zb, zt)
    WIN.append(room)
def building(bd):
    lr = random.Random(hash(bd["id"]) & 0xFFFF); f = bd["face"]; X = bd["x"]; Y0, Y1 = bd["y0"], bd["y1"]; Wd = Y1 - Y0; D = bd["depth"]
    base = STREET; gH = 4.3; fH = 3.25; nF = bd["floors"]; t = 0.45
    top = base + gH + (nF - 1) * fH + 0.5
    upper = M["brick"] if bd["wall"] == "brick" else plaster(bd["tint"])
    fm = M["frame"] if lr.random() < 0.6 else M["frame_dark"]
    # walls: front (to the river), right side, back, left side
    xa = X - f * D
    fronts = [Frame((X, Y0), (0, 1), (f, 0)), Frame((X, Y1), (-f, 0), (0, 1)), Frame((xa, Y1), (0, -1), (-f, 0)), Frame((xa, Y0), (f, 0), (0, -1))]
    lens = [Wd, D, Wd, D]
    if f < 0: fronts = [Frame((X, Y1), (0, -1), (-1, 0)), Frame((X, Y0), (1, 0), (0, -1)), Frame((xa, Y0), (0, 1), (1, 0)), Frame((xa, Y1), (-1, 0), (0, 1))]
    for wi, (F, ln) in enumerate(zip(fronts, lens)):
        front = wi == 0; nb = max(2, round(ln / (2.75 if front else 3.4))); bay = ln / nb
        ops_g, ops_u = [], []
        for k in range(nb):
            c = (k + 0.5) * bay
            if front and bd["shop"]:
                if k == nb // 2 and nb > 2: ops_g.append((c - 0.65, c + 0.65, base + 0.05, base + 2.75, "door"))
                else: ops_g.append((c - min(1.15, bay / 2 - 0.35), c + min(1.15, bay / 2 - 0.35), base + 0.45, base + 3.3, "shop"))
            elif front or wi == 2:
                if k == nb // 2: ops_g.append((c - 0.65, c + 0.65, base + 0.05, base + 2.75, "door"))
                else: ops_g.append((c - 0.6, c + 0.6, base + 1.1, base + 2.9, "window"))
            elif k % 2 == 0: ops_g.append((c - 0.55, c + 0.55, base + 1.2, base + 2.9, "window"))
            for fl in range(1, nF):
                fz = base + gH + (fl - 1) * fH
                if front and fl in bd["balcony"]: ops_u.append((c - 0.6, c + 0.6, fz + 0.05, fz + 2.45, "french", fl))
                elif front or (k + fl) % 3: ops_u.append((c - 0.58, c + 0.58, fz + 0.85, fz + 2.65, "window", fl))
        if bd.get("screen") and front:                                               # the LED screen covers the middle of floors 1-2
            sc = P["SCREEN"]; mid = (Y1 - sc["y"]) if f < 0 else (sc["y"] - Y0)
            ops_u = [o for o in ops_u if not (abs(o[0] + 0.58 - mid) < sc["width"] / 2 + 0.6 and o[5] <= 2)]
        gz = base + gH
        wall_openings(F, M["ashlar"], ln, base - 0.4, gz, [o[:4] for o in ops_g], t)
        wall_openings(F, upper, ln, gz, top, [o[:4] for o in ops_u], t)
        for o in ops_g: window(F, o[0], o[1], o[2], o[3], t, o[4], fm, lr, 0.5)
        for o in ops_u:
            window(F, o[0], o[1], o[2], o[3], t, o[4], fm, lr, 0.42 if front else 0.3)
            if o[4] == "window": F.box(M["trim"], o[0] - 0.1, o[1] + 0.1, 0, 0.09, o[2] - 0.09, o[2])           # sill
            if front and o[4] == "window" and bd["wall"] != "brick": F.box(M["trim"], o[0] - 0.14, o[1] + 0.14, 0, 0.06, o[3], o[3] + 0.22)
            if front and o[4] == "window" and bd["wall"] == "brick": F.box(M["trim"], o[0] - 0.08, o[1] + 0.08, 0, 0.03, o[3], o[3] + 0.16)
            if front and o[4] == "window" and bd["wall"] != "brick" and bay > 2.6 and lr.random() < 0.7:     # shutters, open
                F.box(M["shutter"], o[0] - 0.62, o[0] - 0.04, 0, 0.04, o[2], o[3]); F.box(M["shutter"], o[1] + 0.04, o[1] + 0.62, 0, 0.04, o[2], o[3])
            if o[4] == "french":                                                     # balcony: slab, railing
                fz = o[2] - 0.05; s0, s1 = o[0] - 0.55, o[1] + 0.55
                F.box(M["trim"], s0, s1, 0, 0.95, fz - 0.16, fz + 0.02)
                F.box(M["metal"], s0, s1, 0.86, 0.9, fz + 0.98, fz + 1.02); F.box(M["metal"], s0, s0 + 0.04, 0, 0.9, fz + 0.98, fz + 1.02); F.box(M["metal"], s1 - 0.04, s1, 0, 0.9, fz + 0.98, fz + 1.02)
                nbal = int((s1 - s0) / 0.13)
                for j in range(nbal + 1):
                    sj = s0 + (s1 - s0) * j / nbal; F.box(M["metal"], sj - 0.012, sj + 0.012, 0.86, 0.885, fz + 0.02, fz + 0.98)
                for j in range(1, 7):
                    wj = 0.9 * j / 7; F.box(M["metal"], s0, s0 + 0.024, wj - 0.012, wj + 0.012, fz + 0.02, fz + 0.98); F.box(M["metal"], s1 - 0.024, s1, wj - 0.012, wj + 0.012, fz + 0.02, fz + 0.98)
        if front:
            for o in ops_g:
                if o[4] == "shop" and lr.random() < 0.75:                             # awning over the shop window
                    am = lr.choice(M["awning"]); zt = o[3] + 0.35
                    F.quad(am, [(o[0] - 0.15, 0.02, zt), (o[1] + 0.15, 0.02, zt), (o[1] + 0.15, 1.35, zt - 0.6), (o[0] - 0.15, 1.35, zt - 0.6)], out_w=1.0)
                    F.box(am, o[0] - 0.15, o[1] + 0.15, 1.33, 1.37, zt - 0.85, zt - 0.6)
        # string course, plinth, cornice
        F.box(M["trim"], -0.02, ln + 0.02, 0, 0.12, gz - 0.06, gz + 0.22)
        F.box(M["ashlar"], -0.02, ln + 0.02, 0, 0.07, base - 0.4, base + 0.45)
        if not (bd["roof"] == "gable" and wi in (0, 2)):
            F.box(M["trim"], -0.1, ln + 0.1, 0, 0.32, top - 0.3, top); F.box(M["trim"], -0.05, ln + 0.05, 0, 0.18, top - 0.55, top - 0.3)
        else:
            F.box(M["trim"], -0.02, ln + 0.02, 0, 0.1, top - 0.22, top)
    # roof
    roofed(bd, fronts, lens, top, t, upper, lr)
def roofed(bd, fronts, lens, top, t, upper, lr):
    M["roof"], M["roof2"] = (M["roof2"], M["roof"]) if lr.random() < 0.5 else (M["roof"], M["roof2"])
    F = fronts[0]; ln = lens[0]; D = lens[1]; pitch = math.radians(37 if bd["roof"] == "eaves" else 42); ov = 0.55; th = 0.2
    if bd["roof"] == "eaves":
        hr = (D / 2) * math.tan(pitch); zr = top + hr
        for (w_e, w_r) in ((ov, -D / 2), (-D - ov, -D / 2)):
            ze = top - ov * math.tan(pitch); sl = math.hypot(w_e - w_r, ze - zr)
            uvs = [(-0.35 / 2.2, 0), ((ln + 0.35) / 2.2, 0), ((ln + 0.35) / 2.2, sl / 2.2), (-0.35 / 2.2, sl / 2.2)]
            F.quad(M["roof"], [(-0.35, w_e, ze), (ln + 0.35, w_e, ze), (ln + 0.35, w_r, zr), (-0.35, w_r, zr)], out_w=1.0 if w_e > 0 else -1.0, uvs=uvs)
            q = [F.p(-0.35, w_e, ze - th), F.p(ln + 0.35, w_e, ze - th), F.p(ln + 0.35, w_r, zr - th), F.p(-0.35, w_r, zr - th)]
            face(M["wood"], q, out=np.array([0, 0, -1.0]))
            F.box(M["wood"], -0.35, ln + 0.35, w_e - 0.03, w_e + 0.03, ze - th, ze)        # fascia
            for (sv, sg) in ((-0.35, -1), (ln + 0.35, 1)):                           # verge
                q = [F.p(sv, w_e, ze - th), F.p(sv, w_r, zr - th), F.p(sv, w_r, zr), F.p(sv, w_e, ze)]; o = F.S * sg; face(M["wood"], q, out=np.array([o[0], -o[1], 0]))
        F.box(M["roof"], -0.4, ln + 0.4, -D / 2 - 0.16, -D / 2 + 0.16, zr - 0.05, zr + 0.14)
        for (sv, sg) in ((0.0, -1), (ln, 1)):                                         # gable ends
            q = [F.p(sv, 0, top), F.p(sv, -D, top), F.p(sv, -D / 2, zr)]; o = F.S * sg; face(upper, q, out=np.array([o[0], -o[1], 0]))
        for k in range(1 + (ln > 9)):                                                 # chimneys
            sv = ln * (0.25 + 0.5 * k) + lr.uniform(-0.8, 0.8); wv = -D / 2 - 1.3 - lr.uniform(0, 1.0)
            F.box(M["brick"], sv - 0.35, sv + 0.35, wv - 0.3, wv + 0.3, top, zr + 0.9); F.box(M["trim"], sv - 0.42, sv + 0.42, wv - 0.37, wv + 0.37, zr + 0.9, zr + 1.02)
    else:
        hr = (ln / 2) * math.tan(pitch); zr = top + hr
        for (s_e, s_r, sg) in ((-ov, ln / 2, -1), (ln + ov, ln / 2, 1)):
            ze = top - ov * math.tan(pitch); sl = math.hypot(s_e - s_r, ze - zr)
            uvs = [(0.45 / 2.2, 0), ((-D - 0.45) / 2.2, 0), ((-D - 0.45) / 2.2, sl / 2.2), (0.45 / 2.2, sl / 2.2)]
            q = [F.p(s_e, 0.45, ze), F.p(s_e, -D - 0.45, ze), F.p(s_r, -D - 0.45, zr), F.p(s_r, 0.45, zr)]
            o = F.S * sg; face(M["roof"], q, uvs, out=np.array([o[0], -o[1], 1.0]))
            q = [F.p(s_e, 0.45, ze - th), F.p(s_e, -D - 0.45, ze - th), F.p(s_r, -D - 0.45, zr - th), F.p(s_r, 0.45, zr - th)]
            face(M["wood"], q, out=np.array([0, 0, -1.0]))
            a = F.p(s_e - 0.03 * sg, 0.45, ze - th); b = F.p(s_e + 0.03 * sg, -D - 0.45, ze); bbox(M["wood"], a[0], b[0], a[1], b[1], ze - th, ze)
            for (wv, wg) in ((0.45, 1), (-D - 0.45, -1)):
                q = [F.p(s_e, wv, ze - th), F.p(s_r, wv, zr - th), F.p(s_r, wv, zr), F.p(s_e, wv, ze)]; o = F.W * wg; face(M["wood"], q, out=np.array([o[0], -o[1], 0]))
        F.box(M["roof"], ln / 2 - 0.16, ln / 2 + 0.16, -D - 0.5, 0.5, zr - 0.05, zr + 0.14)
        for (wv, wg) in ((0.0, 1), (-D, -1)):                                         # gable walls, front and back
            q = [F.p(0, wv, top), F.p(ln, wv, top), F.p(ln / 2, wv, zr)]; o = F.W * wg; face(upper, q, out=np.array([o[0], -o[1], 0]))
            q = [F.p(0, wv - wg * t, top), F.p(ln, wv - wg * t, top), F.p(ln / 2, wv - wg * t, zr)]; face(upper, q, out=np.array([-o[0], o[1], 0]))
        # an attic window in the front gable
        zb = top + 0.5; zt = min(zr - 0.9, zb + 1.3)
        if zt - zb > 0.6:
            F.box(M["room_lit"][1] if lr.random() < 0.5 else M["room_dark"], ln / 2 - 0.45, ln / 2 + 0.45, 0, 0.02, zb, zt)
            F.quad(M["glass"], [(ln / 2 - 0.45, 0.05, zb), (ln / 2 + 0.45, 0.05, zb), (ln / 2 + 0.45, 0.05, zt), (ln / 2 - 0.45, 0.05, zt)])
            F.box(M["frame"], ln / 2 - 0.52, ln / 2 + 0.52, 0, 0.08, zb - 0.07, zb); F.box(M["frame"], ln / 2 - 0.52, ln / 2 + 0.52, 0, 0.08, zt, zt + 0.07)
            F.box(M["frame"], ln / 2 - 0.52, ln / 2 - 0.45, 0, 0.08, zb, zt); F.box(M["frame"], ln / 2 + 0.45, ln / 2 + 0.52, 0, 0.08, zb, zt)
            F.box(M["frame"], ln / 2 - 0.03, ln / 2 + 0.03, 0, 0.07, zb, zt)
        sv = ln / 2 + 1.0; wv = -D * 0.65
        F.box(M["brick"], sv - 0.35, sv + 0.35, wv - 0.3, wv + 0.3, top, zr + 0.6); F.box(M["trim"], sv - 0.42, sv + 0.42, wv - 0.37, wv + 0.37, zr + 0.6, zr + 0.72)
    # a flat ceiling inside so no sky is seen through the rooms
    a = F.p(0, -t, top - 0.3); b = F.p(ln, -D + t, top - 0.25); bbox(M["room_dark"], a[0], b[0], a[1], b[1], top - 0.3, top - 0.25)
for bd in P["BUILDINGS"]: building(bd)

# ── fountain basin ───────────────────────────────────────────────────────────────────────────
N = 96
for k in range(N):
    a0, a1 = 2 * math.pi * k / N, 2 * math.pi * (k + 1) / N
    def rp2(a, r): return (FO["x"] + r * math.cos(a), FO["y"] + r * math.sin(a))
    ri, ro = FO["r"], FO["r"] + 0.6
    p_i0, p_i1, p_o0, p_o1 = rp2(a0, ri), rp2(a1, ri), rp2(a0, ro), rp2(a1, ro)
    v = [B(*p_i0, STREET - 0.05), B(*p_i1, STREET - 0.05), B(*p_o1, STREET - 0.05), B(*p_o0, STREET - 0.05), B(*p_i0, FO["coping"]), B(*p_i1, FO["coping"]), B(*p_o1, FO["coping"]), B(*p_o0, FO["coping"])]
    solid(M["trim"], v, BOXF)
    q = [B(*p_i0, FO["bed"]), B(*p_i1, FO["bed"]), B(*p_i1, STREET - 0.05), B(*p_i0, STREET - 0.05)]
    face(M["pooltile"], q, out=np.array([-math.cos((a0 + a1) / 2), math.sin((a0 + a1) / 2), 0]))
# central pedestal under the water
for k in range(24):
    a0, a1 = 2 * math.pi * k / 24, 2 * math.pi * (k + 1) / 24; r = 0.9
    v = [B(FO["x"] + r * math.cos(a0), FO["y"] + r * math.sin(a0), FO["bed"]), B(FO["x"] + r * math.cos(a1), FO["y"] + r * math.sin(a1), FO["bed"]), B(FO["x"], FO["y"], FO["bed"]),
         B(FO["x"] + r * math.cos(a0), FO["y"] + r * math.sin(a0), FO["level"] - 0.12), B(FO["x"] + r * math.cos(a1), FO["y"] + r * math.sin(a1), FO["level"] - 0.12), B(FO["x"], FO["y"], FO["level"] - 0.12)]
    solid(M["trim"], v, [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1)])

# ── street furniture ─────────────────────────────────────────────────────────────────────────
def cyl(m, x, y, z0, z1, r, n=8):
    for k in range(n):
        a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
        q = [B(x + r * math.cos(a0), y + r * math.sin(a0), z0), B(x + r * math.cos(a1), y + r * math.sin(a1), z0), B(x + r * math.cos(a1), y + r * math.sin(a1), z1), B(x + r * math.cos(a0), y + r * math.sin(a0), z1)]
        face(m, q, out=np.array([math.cos((a0 + a1) / 2), -math.sin((a0 + a1) / 2), 0]), smooth=True)
for lp in P["LAMPS"]:
    x, y = lp["x"], lp["y"]; z = STREET + 0.12 if abs(gh(x, y) - STREET) < 0.3 else gh(x, y)
    cyl(M["metal"], x, y, z, z + 0.5, 0.13, 10); cyl(M["metal"], x, y, z + 0.5, z + 3.55, 0.06, 10)
    bbox(M["metal"], x - 0.2, x + 0.2, -y - 0.2, -y + 0.2, z + 3.55, z + 3.6)
    for (sx, sy) in ((-1, -1), (1, -1), (1, 1), (-1, 1)): bbox(M["metal"], x + sx * 0.17 - 0.02, x + sx * 0.17 + 0.02, -y + sy * 0.17 - 0.02, -y + sy * 0.17 + 0.02, z + 3.6, z + 4.15)
    bbox(M["lampglow"], x - 0.15, x + 0.15, -y - 0.15, -y + 0.15, z + 3.62, z + 4.12)
    v = [B(x - 0.26, y - 0.26, z + 4.15), B(x + 0.26, y - 0.26, z + 4.15), B(x + 0.26, y + 0.26, z + 4.15), B(x - 0.26, y + 0.26, z + 4.15), B(x, y, z + 4.5)]
    solid(M["metal"], v, [(0, 1, 2, 3), (0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)])
for bn in P["BENCHES"]:
    x, y = bn["x"], bn["y"]; turn = math.radians(bn.get("turn", 0 if bn.get("face", 1) > 0 else 180)) if "turn" in bn else (0.0 if bn["face"] > 0 else math.pi)
    # the bench runs along y (plan) facing +x (to the river on the west bank) unless turned
    ca, sa = math.cos(turn), math.sin(turn)
    def R(u, v): return (x + u * ca - v * sa, y + u * sa + v * ca)
    z = STREET + 0.12 if abs(gh(x, y) - STREET) < 0.3 else gh(x, y)
    for k in range(3):                                                               # seat slats
        u = -0.2 + k * 0.14; obox(M["bench"], R(u, -0.9), R(u, 0.9), 0.055, z + 0.43, z + 0.47)
    for k in range(2):                                                               # back slats
        u = -0.3; obox(M["bench"], R(u - 0.01 * k, -0.9), R(u - 0.01 * k, 0.9), 0.025, z + 0.6 + k * 0.17, z + 0.72 + k * 0.17)
    for v_ in (-0.75, 0.75):
        obox(M["metal"], R(-0.25, v_), R(0.15, v_), 0.025, z, z + 0.43); obox(M["metal"], R(-0.32, v_ - 0.0), R(-0.28, v_), 0.025, z, z + 0.92)
for tr in P["TREES"]:
    x, y = tr["x"], tr["y"]
    bbox(M["trim"], x - 0.75, x + 0.75, -y - 0.75, -y + 0.75, STREET - 0.1, STREET + 0.55)
    bbox(M["soil"], x - 0.62, x + 0.62, -y - 0.62, -y + 0.62, STREET + 0.4, STREET + 0.5)

# ── one object, one GLB ──────────────────────────────────────────────────────────────────────
col = bpy.context.scene.collection; objs = [ground]
for name, (m, g) in GEO.items():
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in g.v], [], g.f); me.materials.append(m); me.update(calc_edges=True)
    uvl = me.uv_layers.new(name="UVMap"); flat = [uv for f in g.uv for uv in f]
    uvl.data.foreach_set("uv", np.array(flat, np.float32).ravel()); me.polygons.foreach_set("use_smooth", np.array(g.sm, bool))
    o = bpy.data.objects.new(name, me); col.objects.link(o); objs.append(o)
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active = ground; bpy.ops.object.join()
site = bpy.context.view_layer.objects.active; site.name = "Fallowmere site"
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.remove_doubles(threshold=0.0005); bpy.ops.object.mode_set(mode="OBJECT")
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_apply=True, export_image_format="AUTO")
# ground heights the project builder needs (design lights round the pool, trees on natural ground)
info = {"heights": {**{f"light:{q['id']}": round(gh(q["x"], q["y"]), 3) for q in P["CLIFF_LIGHTS"]}, **{f"tree:{i}": round(gh(q["x"], q["y"]), 3) for i, q in enumerate(P["WILD_TREES"])}, **{f"lamp:{i}": round(gh(q["x"], q["y"]), 3) for i, q in enumerate(P["LAMPS"])}}}
info["stones"] = [[round(float(v), 2) for v in st] for st in STONES]
json.dump(info, open(out + ".info.json", "w"), indent=1)
if blend_out: bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=blend_out, compress=True)
print("model ->", out, len(site.data.polygons), "faces", len(STONES), "stones", f"{os.path.getsize(out) / 1048576:.1f} MB")
