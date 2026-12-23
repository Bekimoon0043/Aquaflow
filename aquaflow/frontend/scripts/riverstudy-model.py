# "River Study" site model for AquaFlow Render: a natural river landscape in daylight, modelled on reference photos.
# Terrain with the river beds carved in (a real pebble bed under the shallow reach, gravel under the rapids, basalt ledges
# with a narrow deep channel, the plunge pool with its flat rock shelf), the curtain ledge (lip exactly on the plan's lip),
# rock knuckles between the columns of the fall, the tall layered cliff, angular fractured rocks (convex hulls cut by
# planes; moss baked onto the tops of the mossy ones), thousands of instanced pebbles and cobbles, trees and bushes made
# of leaf cards (painted from real leaf photos), distant forested hills and mountains.
# Real-world PBR textures (ambientCG, CC0) at real scale; ORM pictures (R occlusion, G roughness, B metal).
# Rocks, pebbles, trees and bushes are glTF GPU instances (EXT_mesh_gpu_instancing).
#   blender -b --factory-startup --python riverstudy-model.py -- <plan.json> <texture dir> <out.glb> [<out.blend>]
# plan.json comes from riverstudy-plan.mjs --write; textures from riverstudy-textures.py (see make-riverstudy.sh).
# Plan (x east, y south) -> Blender (x, -y, z); glTF export turns it y-up.
import bpy, bmesh, sys, json, math, random, os, time
import numpy as np
from mathutils import Vector, Matrix, Euler, Quaternion
from mathutils.bvhtree import BVHTree

T0 = time.time()
argv = sys.argv[sys.argv.index("--") + 1:]
plan_path, TEX, out = argv[:3]; blend_out = argv[3] if len(argv) > 3 else None
WORK = os.path.join(os.path.dirname(os.path.abspath(out)), "bake"); os.makedirs(WORK, exist_ok=True)
P = json.load(open(plan_path)); random.seed(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
LV = P["LEVELS"]
ss = lambda t: (lambda u: u * u * (3 - 2 * u))(np.clip(t, 0, 1))
def B(x, y, z): return (float(x), float(-y), float(z))
def log(*a): print(f"[{time.time() - T0:6.1f}s]", *a, flush=True)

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
def pbr_mat(name, col, nrm, orm, tile=1.0, tint=None):
    """A material from colour / normal / ORM picture files. tile = metres one picture covers."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; TILE[name] = tile
    tc = nt.nodes.new("ShaderNodeTexImage"); tc.image = img(col)
    if tint:
        mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"; mx.inputs["Factor"].default_value = 1.0
        nt.links.new(tc.outputs["Color"], mx.inputs[6]); mx.inputs[7].default_value = (*tint, 1); nt.links.new(mx.outputs[2], b.inputs["Base Color"])
    else: nt.links.new(tc.outputs["Color"], b.inputs["Base Color"])
    tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = img(nrm, False)
    nm = nt.nodes.new("ShaderNodeNormalMap"); nt.links.new(tn.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    to = nt.nodes.new("ShaderNodeTexImage"); to.image = img(orm, False)
    sp = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(to.outputs["Color"], sp.inputs["Color"])
    nt.links.new(sp.outputs["Green"], b.inputs["Roughness"]); nt.links.new(sp.outputs["Blue"], b.inputs["Metallic"])
    go = nt.nodes.new("ShaderNodeGroup"); go.node_tree = gltf_group(); nt.links.new(sp.outputs["Red"], go.inputs["Occlusion"])
    return m
def tex_mat(name, aid, tile, tint=None):
    return pbr_mat(name, os.path.join(TEX, f"{aid}_col.jpg"), os.path.join(TEX, f"{aid}_nrm.jpg"), os.path.join(TEX, f"{aid}_orm.jpg"), tile, tint)
def leaf_mat(name, png, bark_nrm=None):
    """Leaf cards: colour with alpha, cut out (glTF MASK through a Round node), two-sided."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; TILE[name] = 1.0
    tc = nt.nodes.new("ShaderNodeTexImage"); tc.image = img(os.path.join(TEX, png))
    ca = nt.nodes.new("ShaderNodeVertexColor"); ca.layer_name = "Col"
    mul = nt.nodes.new("ShaderNodeMix"); mul.data_type = "RGBA"; mul.blend_type = "MULTIPLY"; mul.inputs["Factor"].default_value = 1.0
    nt.links.new(tc.outputs["Color"], mul.inputs[6]); nt.links.new(ca.outputs["Color"], mul.inputs[7]); nt.links.new(mul.outputs[2], b.inputs["Base Color"])
    rd = nt.nodes.new("ShaderNodeMath"); rd.operation = "ROUND"; nt.links.new(tc.outputs["Alpha"], rd.inputs[0]); nt.links.new(rd.outputs[0], b.inputs["Alpha"])
    b.inputs["Roughness"].default_value = 0.62; m.use_backface_culling = False
    try: m.blend_method = "CLIP"
    except Exception: pass
    return m

M = {}
M["meadow"] = tex_mat("meadow turf", "Grass004", 2.6, tint=(0.6, 0.62, 0.48))
M["forest"] = tex_mat("forest floor", "Ground085", 2.8, tint=(0.8, 0.76, 0.7))
M["mossy"] = tex_mat("mossy ground", "Ground037", 2.6, tint=(0.78, 0.84, 0.72))
M["peb"] = tex_mat("river bed pebbles", "Rocks022", 2.8, tint=(0.55, 0.53, 0.49))
M["bar"] = tex_mat("gravel bar dry", "Rocks022", 2.8, tint=(0.74, 0.72, 0.68))
M["grav"] = tex_mat("river bed gravel", "Gravel022", 1.4, tint=(0.5, 0.48, 0.44))
M["basalt"] = tex_mat("basalt ledge", "Rock031", 3.2, tint=(0.62, 0.62, 0.64))
M["basaltwet"] = tex_mat("basalt channel wet", "Rock035", 2.6, tint=(0.55, 0.6, 0.6))
M["cliff"] = tex_mat("cliff rock", "Rock022", 5.0, tint=(0.42, 0.42, 0.43))
M["rock"] = tex_mat("bank rock", "Rock030", 2.6, tint=(0.85, 0.83, 0.8))
M["mossrock"] = tex_mat("mossy rock shelf", "Rock012", 2.4)
M["ledgewet"] = tex_mat("fall ledge rock wet", "Rock035", 2.8, tint=(0.42, 0.44, 0.44))
M["canopy"] = tex_mat("far forest canopy", "Moss003", 26.0, tint=(0.36, 0.44, 0.33))
M["farrock"] = tex_mat("far mountain rock", "Rock022", 40.0, tint=(0.55, 0.55, 0.56))
M["farmeadow"] = tex_mat("far meadow", "Grass004", 30.0, tint=(0.45, 0.48, 0.36))

# ── river centre lines ───────────────────────────────────────────────────────────────────────
def samples(feat, step=0.3):
    """x, y, level, half width, depth, along (m), tx, ty for points every `step` along a river (levels across steps as the Render does)."""
    path = feat["path"]; outl = []; acc = 0.0
    for i in range(len(path) - 1):
        a, b = path[i], path[i + 1]; l0 = a["level"] - a.get("drop", 0); L = math.hypot(b["x"] - a["x"], b["y"] - a["y"]); n = max(1, int(L / step))
        tx, ty = (b["x"] - a["x"]) / L, (b["y"] - a["y"]) / L
        for k in range(n):
            t = k / n; lv = a["level"] if k == 0 else l0 + (b["level"] - l0) * t
            outl.append((a["x"] + (b["x"] - a["x"]) * t, a["y"] + (b["y"] - a["y"]) * t, lv, (a["width"] + (b["width"] - a["width"]) * t) / 2, feat.get("depth", 0.6), acc + L * t, tx, ty))
        acc += L
    e = path[-1]; outl.append((e["x"], e["y"], e["level"], e["width"] / 2, feat.get("depth", 0.6), acc, outl[-1][6], outl[-1][7]))
    return np.array(outl)
CH = {"E": samples(P["CHUTE"]), "D": samples(P["RAPIDS"]), "W": samples(P["UPPER"]), "B": samples(P["CHANNEL"]), "C": samples(P["PEBBLE"])}
LEDGE = {"N": samples(P["LEDGE_N"]), "S": samples(P["LEDGE_S"])}
# along-distance of each step of the basalt channel (where the ledges break)
_bp = P["CHANNEL"]["path"]; _acc = [0.0]
for i in range(1, len(_bp)): _acc.append(_acc[-1] + math.hypot(_bp[i]["x"] - _bp[i - 1]["x"], _bp[i]["y"] - _bp[i - 1]["y"]))
STEP_S = np.array([_acc[i] + 0.15 for i in range(len(_bp)) if _bp[i].get("drop")]); TOPS = np.array(P["LEDGE_TOPS"])
def nearest(ch, X, Y):
    X = np.asarray(X, float).ravel(); Y = np.asarray(Y, float).ravel(); D = np.empty(X.size); I = np.empty(X.size, int)
    for s in range(0, X.size, 4000):
        dx = X[s:s + 4000, None] - ch[None, :, 0]; dy = Y[s:s + 4000, None] - ch[None, :, 1]; d2 = dx * dx + dy * dy
        I[s:s + 4000] = np.argmin(d2, 1); D[s:s + 4000] = np.sqrt(d2[np.arange(d2.shape[0]), I[s:s + 4000]])
    return D, I
def polyline(pts, step=0.25):
    o = []
    for a, b in zip(pts, pts[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1]); n = max(1, int(L / step))
        for k in range(n): t = k / n; o.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (b[0] - a[0]) / L, (b[1] - a[1]) / L, a[2] + (b[2] - a[2]) * t))
    o.append((*pts[-1][:2], o[-1][2], o[-1][3], pts[-1][2])); return np.array(o)
def inside_poly(poly, X, Y):
    X = np.asarray(X, float); Y = np.asarray(Y, float); c = np.zeros(X.shape, bool); n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]; x2, y2 = poly[(i + 1) % n]
        if y1 == y2: continue
        hit = ((y1 > Y) != (y2 > Y)) & (X < (x2 - x1) * (Y - y1) / (y2 - y1) + x1); c ^= hit
    return c
def dist_poly(poly, X, Y):
    X = np.asarray(X, float); Y = np.asarray(Y, float); d = np.full(X.shape, 1e9); n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]; x2, y2 = poly[(i + 1) % n]; dx, dy = x2 - x1, y2 - y1; l2 = dx * dx + dy * dy or 1e-9
        t = np.clip(((X - x1) * dx + (Y - y1) * dy) / l2, 0, 1); d = np.minimum(d, np.hypot(X - x1 - t * dx, Y - y1 - t * dy))
    return d
POOL = [(p["x"], p["y"]) for p in P["POOL_OUTLINE"]]
CLF = P["CLIFF"]
# the cliff foot, extended at both ends with lower tops so it dies out into the hills
CLIFF_PTS = [(-50, -2, 12.5)] + [(p["x"], p["y"], t) for p, t in zip(CLF["foot"], CLF["top"])] + [(28, -21.5, 22.5), (38, -24.5, 19)]
CLINE = polyline(CLIFF_PTS, 0.25)
SH = P["SHELF"]
KNOLLS = [(-46.5, -47.5, 7.5, 9.0), (-58, -38, 4.0, 10.0), (63, -43.5, 1.6, 2.6)]   # x, y, height, radius: the curtain view's hill; the chute view's rock

# ── terrain ──────────────────────────────────────────────────────────────────────────────────
def terrain(X, Y, full=False):
    X = np.asarray(X, float).ravel(); Y = np.asarray(Y, float).ravel(); n = X.size
    N1 = fbm(X * 0.045, Y * 0.045, 4, 1); N2 = fbm(X * 0.28, Y * 0.28, 3, 2); N3 = fbm(X * 1.3, Y * 1.3, 2, 3)
    h = np.full(n, 1e9); wl = np.full(n, -1.0); zone = np.zeros(n, int); edge = np.full(n, 99.0); bar = np.zeros(n, bool)
    for zi, z in enumerate(("E", "D", "W", "C")):
        ch = CH[z]; D, I = nearest(ch, X, Y); s = ch[I]; L, hw, dp = s[:, 2], s[:, 3], s[:, 4]; u = D / hw; d = D - hw
        side = s[:, 6] * (Y - s[:, 1]) - s[:, 7] * (X - s[:, 0])                          # > 0: right of the flow
        rise = 0.22 * ss((u - 0.78) / 0.22) + 0.1 * N3 * ss((u - 0.55) / 0.45)            # the shore climbs out of the water unevenly
        if z == "C":
            bed = L - dp * (1 - u * u) ** 0.8 - 0.04 + 0.07 * N2 + 0.04 * N3 + 0.6 * rise * 0.5
            i_ = I.astype(float) / len(ch) * (len(P["PEBBLE"]["path"]) - 1); gb = P["GRAVEL_BAR"]
            wb = (side < 0) * ss((i_ - gb["i0"]) / 1.2) * ss((gb["i1"] - i_) / 1.2); wide = 0.3 + gb["wide"] * (0.75 + 0.35 * (N1 + 1) / 2) * wb
            b_bar = 0.05 + 0.04 * np.minimum(np.maximum(d, 0), wide) + 0.03 * N3 + 0.3 * np.maximum(0, d - wide)
            b_n = np.minimum(0.45, 0.4 * d) + 0.1 * np.maximum(0, d - 1.2) + 0.22 * np.maximum(0, d - 12)
            bank = b_n + (b_bar - b_n) * wb; isbar = wb > 0.5
            bar |= isbar & (d < wide) & (d > -0.5)
        elif z == "W":
            bed = L - dp * (1 - u * u) ** 0.6 + rise
            bed = np.maximum(bed, 16.28 - 0.25 * np.maximum(0, X + 1.6))                 # the lip shelf
            bank = 0.25 * np.minimum(d, 4) + 0.42 * np.maximum(0, d - 4)
        elif z == "D":
            bed = L - dp * (1 - u * u) ** 0.5 + 0.15 * N3 + rise
            bank = 0.85 * np.minimum(d, 3.5) + 0.48 * np.maximum(0, d - 3.5)
        else:
            bed = L - dp * (1 - u * u) ** 0.45 + 0.1 * N3 + rise
            bank = 1.3 * np.minimum(d, 1.8) + 0.6 * np.maximum(0, d - 1.8)
        amp = np.minimum(1, np.maximum(0, d) / 7)
        bank = bank + np.maximum(-0.7 * bank, amp * (2.2 * N1 + 0.5 * N2) + 0.12 * N3 * np.minimum(1, np.maximum(0, d) / 1.5))
        v = np.where(D < hw, bed, L + bank)
        take = v < h; h = np.where(take, v, h); zone = np.where(take, zi + 1, zone)
        w_ = (D < hw + 0.05) & (L > wl); wl = np.where(w_, L, wl); edge = np.minimum(edge, d)
    # basalt steps: a flat ledged platform with the channel cut into it
    ch = CH["B"]; D, I = nearest(ch, X, Y); s = ch[I]; L, hw, dp, al = s[:, 2], s[:, 3], s[:, 4], s[:, 5]
    wig = 0.9 * fbm(X * 0.22, Y * 0.22, 2, 7) + 0.3 * fbm(X * 1.0, Y * 1.0, 2, 8)
    seg = np.searchsorted(STEP_S, al + wig); top = TOPS[np.minimum(seg, len(TOPS) - 1)]
    top_s = np.interp(al, np.concatenate([[0], STEP_S]), TOPS[:len(STEP_S) + 1]); top = top + (top_s - top) * ss((D - 12.5) / 4)
    plat = top - 0.045 - 0.05 * (fbm(X * 0.7, Y * 0.7, 2, 9) + 1) / 2 + 0.07 * np.maximum(0, fbm(X * 0.35, Y * 0.35, 2, 19)) ** 1.5 * 3
    far = np.maximum(0, D - 12.5); plat = plat + 0.32 * far + np.minimum(1, far / 6) * (1.6 * N1 + 0.4 * N2)
    bedB = L - dp + 0.25 * (D / hw) ** 4 + 0.06 * N3
    vB = np.where(D < hw, bedB, np.where(D < hw + 0.3, bedB + (plat - bedB) * ss((D - hw) / 0.3), plat))
    take = vB < h; h = np.where(take, vB, h); zone = np.where(take, 5, zone)
    wl = np.where((D < hw + 0.05) & (L > wl), L, wl); edge = np.minimum(edge, D - hw)
    bd = D
    # the plunge pool and its flat rock rim
    ins = inside_poly(POOL, X, Y); dpool = dist_poly(POOL, X, Y)
    east = (X > -1.85) & (Y > -44.5) & (Y < -9)
    vP = np.where(ins, LV["pool"] - (LV["pool"] - LV["poolBed"]) * ss(dpool / 5.0) + 0.1 * N3,
                  LV["pool"] + 0.1 + 0.08 * N3 + 0.32 * ss(dpool / 4) + 0.3 * np.maximum(0, dpool - 5) + np.minimum(1, np.maximum(0, dpool - 5) / 8) * 1.8 * N1)
    vP = np.where(east, 1e9, vP)
    take = vP < h; h = np.where(take, vP, h); zone = np.where(take, 6, zone)
    wl = np.where(ins & (LV["pool"] > wl), LV["pool"], wl); edge = np.minimum(edge, np.where(ins, -dpool, dpool))
    # the flat rock shelf in the pool
    ct, st = math.cos(math.radians(SH["turn"])), math.sin(math.radians(SH["turn"]))
    ex = ((X - SH["x"]) * ct + (Y - SH["y"]) * st) / SH["rx"]; ey = (-(X - SH["x"]) * st + (Y - SH["y"]) * ct) / SH["ry"]
    e = np.hypot(ex, ey) * (1 + 0.12 * fbm(X * 0.5, Y * 0.5, 2, 33)); shelf = e < 1.08
    h = np.where(e < 1, np.maximum(h, SH["top"] - 0.06 * (N3 + 1) - 0.1 * ss((e - 0.6) / 0.4)), np.where(e < 1.3, np.maximum(h, SH["top"] - 0.1 - (e - 1) / 0.3 * 0.4), h))
    # knolls
    for (kx, ky, kh, kr) in KNOLLS:
        r = np.hypot(X - kx, Y - ky) / kr; h = h + kh * np.exp(-r * r * 2.2) * (1 + 0.1 * N2)
    # the cliff: steep south of its foot line, then a plateau falling away to the south
    Dc, Ic = nearest(CLINE, X, Y); c = CLINE[Ic]; sgn = np.sign(c[:, 2] * (Y - c[:, 1]) - c[:, 3] * (X - c[:, 0])); dc = Dc * sgn
    ctop = np.interp(X, [q[0] for q in CLIFF_PTS], [q[2] for q in CLIFF_PTS]) + 1.2 * fbm(X * 0.08, Y * 0.08, 3, 40); nC = len(CLINE); fade = ss(Ic / 40.0) * ss((nC - 1 - Ic) / 40.0)
    cl = np.where(dc > 0, h + (np.maximum(h, ctop - 0.7 * np.maximum(0, dc - 4) + 0.8 * N1) - h) * ss(dc / 2.4) * fade, h)
    cliffy = (dc > -0.5) & (dc < 2.6) & (ctop > h + 3) & (fade > 0.5)
    h = np.maximum(h, cl)
    if not full: return h
    return h, dict(wl=wl, zone=zone, edge=edge, bar=bar, bd=bd, shelf=shelf, dpool=np.where(ins, -dpool, dpool), cliffy=cliffy, N1=N1, N2=N2)

# ── ground mesh: the core at 0.4 m, then decimated ─────────────────────────────────────────────
X0, X1, Y0, Y1 = -84.0, 96.0, -72.0, 72.0
S = 0.4; xs = np.arange(X0, X1 + S / 2, S); ys = np.arange(Y0, Y1 + S / 2, S); GX, GY = np.meshgrid(xs, ys)
GH = terrain(GX, GY).reshape(GX.shape)
cxg, cyg = (GX[:-1, :-1] + GX[1:, 1:]) / 2, (GY[:-1, :-1] + GY[1:, 1:]) / 2
hc, F = terrain(cxg, cyg, True)
gzx = (GH[:-1, 1:] - GH[:-1, :-1] + GH[1:, 1:] - GH[1:, :-1]) / (2 * S); gzy = (GH[1:, :-1] - GH[:-1, :-1] + GH[1:, 1:] - GH[:-1, 1:]) / (2 * S)
SLOPE = np.hypot(gzx, gzy).ravel()
log("terrain", GX.shape, f"{GH.min():.2f}..{GH.max():.2f}")
# classes: 0 meadow, 1 forest floor, 2 mossy ground, 3 pebble bed, 4 dry gravel bar, 5 gravel bed, 6 basalt, 7 wet basalt,
# 8 cliff rock, 9 bank rock, 10 mossy rock shelf
GM = [M["meadow"], M["forest"], M["mossy"], M["peb"], M["bar"], M["grav"], M["basalt"], M["basaltwet"], M["cliff"], M["rock"], M["mossrock"]]
def classify(h, F, slope, X, Y):
    z, wl, edge, N1, N2 = F["zone"], F["wl"], F["edge"], F["N1"], F["N2"]
    pat = fbm(X * 0.09, Y * 0.09, 3, 55) + 0.3 * fbm(X * 0.6, Y * 0.6, 2, 56)
    cls = np.where(pat > 0.12, 2, 1)                                                     # forest floor with mossy patches
    open_ = ((z == 6) | (z == 5) | (z == 3)) & (edge > 3)
    cls = np.where(open_ & (pat < 0.35), 0, cls)                                          # meadow round the pool and the ledges
    cls = np.where((F["bd"] < 13.5) & (z == 5), 6, cls)                                   # the basalt platform
    cls = np.where((z == 6) & (F["dpool"] > -0.4) & (F["dpool"] < 5.5 + 2.5 * N2), 6, cls)  # flat rock round the pool
    cls = np.where(((z == 1) | (z == 2)) & (edge < 2.2 + 1.5 * N2), 9, cls)                # rocky banks of the chute and the rapids
    cls = np.where((z == 4) & (edge < 1.6 + 1.2 * N2), 4, cls)                            # pebbly banks of the shallow reach
    cls = np.where(F["bar"], 4, cls)
    cls = np.where((slope > 0.95) & (z != 5), 9, cls)
    cls = np.where(F["cliffy"] | (slope > 1.6), 8, cls)
    wet = h < wl - 0.02
    cls = np.where(wet, np.where(z == 4, 3, np.where(z == 5, 7, np.where(z == 6, 5, 5))), cls)
    cls = np.where(F["shelf"] & ~wet, 2, cls)
    return cls
CLS = classify(hc, F, SLOPE, cxg.ravel(), cyg.ravel())
if os.environ.get("RS_PROBE"):
    pts = np.array(json.loads(os.environ["RS_PROBE"])); hh, FF = terrain(pts[:, 0], pts[:, 1], True)
    for k, q in enumerate(pts): print("PROBE", q, round(float(hh[k]), 2), {n: (round(float(v[k]), 2) if v.dtype != bool else bool(v[k])) for n, v in FF.items()})
if os.environ.get("RS_DEBUG"):
    np.savez_compressed(os.path.join(WORK, "terrain.npz"), H=GH, C=CLS.reshape(cxg.shape), W=F["wl"].reshape(cxg.shape)); log("debug: terrain saved"); sys.exit(0)

def grid_object(name, GX, GH, GY, cls, mats, skirt=None):
    ny, nx = GX.shape
    verts = np.stack([GX.ravel(), -GY.ravel(), GH.ravel()], 1)
    i0 = (np.arange(ny - 1)[:, None] * nx + np.arange(nx - 1)[None, :]).ravel()
    faces = np.stack([i0, i0 + nx, i0 + nx + 1, i0 + 1], 1)
    me = bpy.data.meshes.new(name); me.vertices.add(len(verts)); me.vertices.foreach_set("co", verts.astype(np.float32).ravel())
    me.loops.add(faces.size); me.loops.foreach_set("vertex_index", faces.astype(np.int32).ravel()); me.polygons.add(len(faces))
    me.polygons.foreach_set("loop_start", (np.arange(len(faces)) * 4).astype(np.int32)); me.polygons.foreach_set("loop_total", np.full(len(faces), 4, np.int32))
    for m in mats: me.materials.append(m)
    me.polygons.foreach_set("material_index", cls.ravel().astype(np.int32)); me.polygons.foreach_set("use_smooth", np.ones(len(faces), bool))
    tiles = np.array([TILE[m.name] for m in mats]); lt = np.repeat(tiles[cls.ravel()], 4); lv_ = faces.ravel()
    me.update(calc_edges=True); uvl = me.uv_layers.new(name="UVMap"); uvl.data.foreach_set("uv", np.stack([verts[lv_, 0] / lt, verts[lv_, 1] / lt], 1).astype(np.float32).ravel())
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
ground = grid_object("ground", GX, GH, GY, CLS, GM)
# a skirt round the core down to datum 0: hides cracks against the coarse outer ground and makes 0 the model's lowest point
bm = bmesh.new(); bm.from_mesh(ground.data)
ring = [(x, Y0) for x in xs] + [(X1, y) for y in ys[1:]] + [(x, Y1) for x in xs[::-1][1:]] + [(X0, y) for y in ys[::-1][1:]]
top = [bm.verts.new(B(x, y, float(terrain([x], [y])[0]) - 0.02)) for (x, y) in ring]; bot = [bm.verts.new(B(x, y, 0.0)) for (x, y) in ring]
bm.verts.ensure_lookup_table(); uvl = bm.loops.layers.uv.active
for i in range(len(ring)):
    j = (i + 1) % len(ring); f = bm.faces.new((top[i], top[j], bot[j], bot[i])); f.material_index = 8
    for lp in f.loops: lp[uvl].uv = (lp.vert.co.x / 5 + lp.vert.co.y / 5, lp.vert.co.z / 5)
bm.to_mesh(ground.data); bm.free()
bpy.context.view_layer.objects.active = ground; ground.select_set(True)
dm = ground.modifiers.new("dec", "DECIMATE"); dm.ratio = float(os.environ.get("RS_DECIMATE", "0.5")); dm.use_collapse_triangulate = True
bpy.ops.object.modifier_apply(modifier="dec"); ground.select_set(False)
log("ground", len(ground.data.polygons), "faces after decimation")

# outer ground: the same landscape at 4 m out to 520 m, with hills and mountains rising beyond the core
def mountains(X, Y):
    r = np.hypot(X - 5, Y + 5); a = np.arctan2(Y + 5, X - 5)
    ridge = 0.5 + 0.5 * np.cos(a - math.radians(-25)) ** 3 * (np.cos(a - math.radians(-25)) > 0)          # high to the east and north-east
    base = (40 + 160 * ridge) * ss((r - 110) / 260) * (0.65 + 0.45 * (fbm(X * 0.006, Y * 0.006, 4, 61) + 1) / 2)
    peaks = 70 * np.maximum(0, fbm(X * 0.011, Y * 0.011, 5, 62)) * ss((r - 160) / 200)
    valley = 1 - 0.75 * np.exp(-((Y - 48 - 0.08 * (X - 80)) / 45) ** 2) * ss((X - 60) / 80)              # the river leaves to the east
    return (base + peaks) * valley + 14 * ss((r - 90) / 120) * (fbm(X * 0.02, Y * 0.02, 3, 63) + 1)
So = 5.0; oxs = np.arange(-520, 520 + 1, So); oys = np.arange(-520, 520 + 1, So); OX, OY = np.meshgrid(oxs, oys)
inner = (OX > X0 + 0.1) & (OX < X1 - 0.1) & (OY > Y0 + 0.1) & (OY < Y1 - 0.1)
OH = terrain(OX, OY).reshape(OX.shape)
dbox = np.maximum(np.maximum(X0 - OX, OX - X1), np.maximum(Y0 - OY, OY - Y1)); dbox = np.maximum(dbox, 0)
OH = OH * (1 - ss(dbox / 60)) + np.minimum(OH, 32 + 0.2 * dbox) * ss(dbox / 60) + mountains(OX, OY) * ss(dbox / 50)
OH = np.where(inner, OH - 3, OH)
ocx, ocy = (OX[:-1, :-1] + OX[1:, 1:]) / 2, (OY[:-1, :-1] + OY[1:, 1:]) / 2; och = (OH[:-1, :-1] + OH[1:, 1:]) / 2
og = np.hypot((OH[:-1, 1:] - OH[:-1, :-1]) / So, (OH[1:, :-1] - OH[:-1, :-1]) / So)
ocls = np.where((og > 0.75) | (och > 120 + 30 * fbm(ocx * 0.01, ocy * 0.01, 2, 64)), 1, 0)
ocls = np.where((och < 40) & (fbm(ocx * 0.02, ocy * 0.02, 3, 65) < -0.55) & (og < 0.2), 2, ocls)
outer = grid_object("outer ground", OX, OH, OY, ocls, [M["canopy"], M["farrock"], M["farmeadow"]])
bm = bmesh.new(); bm.from_mesh(outer.data); inner_v = inner.ravel()
bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(inner_v[v.index] for v in f.verts)], context="FACES"); bm.to_mesh(outer.data); bm.free()
for q in bpy.context.view_layer.objects: q.select_set(False)
bpy.context.view_layer.objects.active = outer; outer.select_set(True); dm = outer.modifiers.new("dec", "DECIMATE"); dm.ratio = 0.55; dm.use_collapse_triangulate = True
bpy.ops.object.modifier_apply(modifier="dec"); outer.select_set(False)
log("outer ground", len(outer.data.polygons), "faces")

# ── static geometry buffers (one per material): cliff face, ledge face, knuckles ────────────────
class Geo:
    def __init__(s): s.v = []; s.f = []; s.uv = []; s.sm = []
GEO = {}
def geo(m): return GEO.setdefault(m.name, (m, Geo()))[1]
def add_grid(m, V, UV):
    """A grid of vertices (R, C, 3) in Blender coords; faces wound (r,c)->(r,c+1)->(r+1,c+1)->(r+1,c)."""
    g = geo(m); R, C = V.shape[:2]; i0 = len(g.v); g.v.extend(map(tuple, V.reshape(-1, 3)))
    for r in range(R - 1):
        for c in range(C - 1):
            a = i0 + r * C + c; g.f.append((a, a + 1, a + C + 1, a + C)); g.sm.append(True)
            g.uv.append([tuple(UV[r, c]), tuple(UV[r, c + 1]), tuple(UV[r + 1, c + 1]), tuple(UV[r + 1, c])])
def th(x, y): return float(terrain(np.array([x]), np.array([y]))[0])
def layered(s, z, seed):
    """How far a bedded rock face stands out (m): layers, joints, lumps."""
    zw = z + 0.4 * np.sin(s * 0.08) + 0.5 * fbm(s * 0.04, 1.7, 2, seed); thk = 0.7; layer = np.floor(zw / thk); jl = zw / thk - layer
    k0 = np.floor(s / 3.6 + layer * 0.61); lay = _hash(layer, k0, seed + 1) * 0.45
    crack_h = 0.14 * (1 - ss(jl / 0.13)); cv = s / 2.9 + 0.35 * fbm(z * 0.25, s * 0.05, 2, seed + 2); crack_v = 0.12 * np.exp(-((cv - np.floor(cv) - 0.5) / 0.05) ** 2)
    return lay - crack_h - crack_v + 0.35 * fbm(s * 0.3, z * 0.3, 4, seed + 3) + 0.08 * fbm(s * 1.6, z * 1.6, 3, seed + 4)

# the cliff face along its foot (the part beside the pool and the upper reach)
foot = [(p["x"], p["y"], t) for p, t in zip(CLF["foot"], CLF["top"])]
FL = polyline(foot, 0.3); arc = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(FL[:, :2], axis=0).T))]); ROWS = 64
V = np.zeros((ROWS + 1, len(FL), 3)); UV = np.zeros((ROWS + 1, len(FL), 2))
for c, (x, y, tx, ty, _) in enumerate(FL):
    n = np.array([ty, -tx]); p = np.array([x, y])                                       # outward: north of the foot line
    zb = th(*(p + n * 1.2)) - 0.9; zt = th(*(p - n * 3.2)) - 0.05
    if zt < zb + 1: zt = zb + 1
    zs = zb + (zt - zb) * np.arange(ROWS + 1) / ROWS; s_ = np.full(zs.shape, arc[c])
    d = 0.45 + 0.9 * (fbm(s_ * 0.05, zs * 0.05, 2, 70) + 0.5) + layered(s_, zs, 71)
    d = np.maximum(0.05, d) * (1 - ss((zs - (zt - 2.2)) / 2.2)) - 3.2 * ss((zs - (zt - 1.0)) / 1.0)   # the top folds back onto the plateau
    d = d + np.maximum(0, zb + 1.6 - zs) * 0.5                                         # a talus foot
    for r in range(ROWS + 1):
        q = p + n * d[r]; V[r, c] = B(q[0], q[1], zs[r]); UV[r, c] = (arc[c] / 5.0, zs[r] / 5.0)
V = V[:, ::-1]; UV = UV[:, ::-1]                                                        # wind the faces to look north
add_grid(M["cliff"], V, UV)

# the curtain ledge face: x = LIP.x from just north of the lip to the cliff, down to the pool bed
LIP = P["LIP"]; lys = np.arange(-43.4, -9.6, 0.25); ROWS = 40
V = np.zeros((ROWS + 1, len(lys), 3)); UV = np.zeros((ROWS + 1, len(lys), 2)); CAP = []
for c, y in enumerate(lys):
    zt = max(th(-1.6, y), LV["pool"] + 0.4) - 0.02; zb = LV["poolBed"] - 0.3
    zs = zb + (zt - zb) * np.arange(ROWS + 1) / ROWS; s_ = np.full(zs.shape, y)
    d = 0.12 + 0.55 * np.maximum(0, layered(s_, zs, 81) + 0.25)
    d = np.minimum(d, 0.42 * np.sqrt(np.maximum(0, zt - zs)))                           # stays behind the falling water
    d = d + np.maximum(0, LV["pool"] - 0.6 - zs) * 0.35
    for r in range(ROWS + 1): V[r, c] = B(LIP["x"] - d[r], y, zs[r]); UV[r, c] = (y / 3.0, zs[r] / 3.0)
    CAP.append((B(LIP["x"], y, zt), B(-1.55, y, th(-1.55, y))))
add_grid(M["ledgewet"], V, UV)
g = geo(M["ledgewet"])
for c in range(len(lys) - 1):                                                          # the narrow strip between the face's top and the bed behind
    (a0, b0), (a1, b1) = CAP[c], CAP[c + 1]; i0 = len(g.v); g.v.extend([a0, a1, b1, b0]); g.f.append((i0, i0 + 1, i0 + 2, i0 + 3)); g.sm.append(True)
    g.uv.append([(a0[1] / 3, a0[0] / 3), (a1[1] / 3, a1[0] / 3), (b1[1] / 3, b1[0] / 3), (b0[1] / 3, b0[0] / 3)])
log("faces built")

# ── rocks: convex hulls cut by planes (flat fractured faces), a little roughness ────────────────
COL = bpy.data.collections.new("River Study"); bpy.context.scene.collection.children.link(COL)
def link(o): COL.objects.link(o); return o
def rock_bm(seed, dims, cuts=2, planes=6, jitter=0.025, flat_top=0.0, pts=34, round_=0.0):
    rng = np.random.default_rng(seed); ext = np.array(dims) / 2
    v = rng.normal(size=(pts, 3)); v /= np.linalg.norm(v, axis=1)[:, None]; v *= rng.uniform(0.8, 1.0, (pts, 1)) * ext
    bm = bmesh.new(); vs = [bm.verts.new(q) for q in v]
    res = bmesh.ops.convex_hull(bm, input=vs)
    bmesh.ops.delete(bm, geom=list({g for g in res["geom_interior"] + res["geom_unused"] if isinstance(g, bmesh.types.BMVert)}), context="VERTS")
    if cuts: bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.verts.ensure_lookup_table()
    co = np.array([q.co[:] for q in bm.verts])
    if round_ > 0:                                                                   # river-worn: pulled toward an ellipsoid
        u = co / ext; r = np.linalg.norm(u, axis=1)[:, None]; co = co * (1 - round_) + (u / r * ext) * round_
    for k in range(planes):
        pn = rng.normal(size=3)
        if k == 0 and flat_top: pn = np.array([rng.normal() * 0.15, rng.normal() * 0.15, 1.0])
        pn /= np.linalg.norm(pn); off = (flat_top if k == 0 and flat_top else rng.uniform(0.55, 0.85)) * float(np.abs(pn) @ ext)
        co = co - np.maximum(0, co @ pn - off)[:, None] * pn[None, :]
    co[:, 2] = np.where(co[:, 2] < -0.55 * ext[2], -0.55 * ext[2] + (co[:, 2] + 0.55 * ext[2]) * 0.25, co[:, 2])
    nz = np.stack([fbm(co[:, 0] * 3 + co[:, 2] * 1.7, co[:, 1] * 3 - co[:, 2] * 1.3, 3, seed + 5), fbm(co[:, 1] * 3 + 7, co[:, 2] * 3, 3, seed + 6), fbm(co[:, 2] * 3 + 3, co[:, 0] * 3, 3, seed + 7)], 1)
    co = co + nz * jitter * float(ext.max())
    for i, q in enumerate(bm.verts): q.co = co[i]
    return bm
def finish_mesh(name, bm, sharp_deg=34, smooth_all=False):
    me = bpy.data.meshes.new(name); bm.normal_update()
    for f in bm.faces: f.smooth = True
    if not smooth_all:
        for e in bm.edges:
            if e.is_manifold and e.calc_face_angle(0) > math.radians(sharp_deg): e.smooth = False
    bm.to_mesh(me); bm.free(); return me
def unwrap(me, tile, uv01=False):
    """Smart UV project; scaled to real size (tile metres a picture) unless uv01. Returns metres per UV unit."""
    o = bpy.data.objects.new("_uv", me); bpy.context.scene.collection.objects.link(o)
    for q in bpy.context.view_layer.objects: q.select_set(False)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.02, scale_to_bounds=False); bpy.ops.object.mode_set(mode="OBJECT")
    uv = np.zeros(len(me.loops) * 2); me.uv_layers.active.data.foreach_get("uv", uv); uv = uv.reshape(-1, 2)
    A = sum(p.area for p in me.polygons); a_uv = 0.0
    for p in me.polygons:
        q = uv[p.loop_start:p.loop_start + p.loop_total]; a_uv += 0.5 * abs(np.dot(q[:, 0], np.roll(q[:, 1], 1)) - np.dot(q[:, 1], np.roll(q[:, 0], 1)))
    U = math.sqrt(A / max(a_uv, 1e-9))
    if not uv01: me.uv_layers.active.data.foreach_set("uv", (uv * U / tile).astype(np.float32).ravel())
    bpy.data.objects.remove(o); return U

def bake_moss(me, name, rock_aid, U, size=1024, rock_tile=2.2, moss_tile=1.2, tint=(1, 1, 1), moss_amt=0.0, seed=0):
    """Bake rock with moss on the tops (Cycles) into colour / normal / roughness pictures; returns the export material."""
    m = bpy.data.materials.new(name + " bake"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; L = nt.links.new
    uvn = nt.nodes.new("ShaderNodeUVMap")
    def mapped(aid, kind, tile, color):
        mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (U / tile, U / tile, 1); L(uvn.outputs["UV"], mp.inputs["Vector"])
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = img(os.path.join(TEX, f"{aid}_{kind}.jpg"), color); L(mp.outputs["Vector"], t.inputs["Vector"]); return t
    rc, rn, ro = mapped(rock_aid, "col", rock_tile, True), mapped(rock_aid, "nrm", rock_tile, False), mapped(rock_aid, "orm", rock_tile, False)
    mc, mn = mapped("Moss002", "col", moss_tile, True), mapped("Moss002", "nrm", moss_tile, False)
    geo_ = nt.nodes.new("ShaderNodeNewGeometry"); sep = nt.nodes.new("ShaderNodeSeparateXYZ"); L(geo_.outputs["Normal"], sep.inputs["Vector"])
    tx = nt.nodes.new("ShaderNodeTexNoise"); tx.inputs["Scale"].default_value = 2.2; tx.inputs["Detail"].default_value = 6; tx.noise_dimensions = "4D"; tx.inputs["W"].default_value = seed
    L(geo_.outputs["Position"], tx.inputs["Vector"])
    add = nt.nodes.new("ShaderNodeMath"); add.operation = "MULTIPLY_ADD"; L(tx.outputs["Fac"], add.inputs[0]); add.inputs[1].default_value = 0.9; L(sep.outputs["Z"], add.inputs[2])
    mr = nt.nodes.new("ShaderNodeMapRange"); L(add.outputs[0], mr.inputs["Value"]); mr.inputs["From Min"].default_value = 0.86 - moss_amt; mr.inputs["From Max"].default_value = 1.05 - moss_amt
    tr = nt.nodes.new("ShaderNodeMix"); tr.data_type = "RGBA"; tr.blend_type = "MULTIPLY"; tr.inputs["Factor"].default_value = 1; L(rc.outputs["Color"], tr.inputs[6]); tr.inputs[7].default_value = (*tint, 1)
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"; L(mr.outputs["Result"], mix.inputs[0]); L(tr.outputs[2], mix.inputs[6]); mt = nt.nodes.new("ShaderNodeMix"); mt.data_type = "RGBA"; mt.blend_type = "MULTIPLY"; mt.inputs[0].default_value = 1; L(mc.outputs["Color"], mt.inputs[6]); mt.inputs[7].default_value = (0.5, 0.56, 0.4, 1); L(mt.outputs[2], mix.inputs[7])
    L(mix.outputs[2], b.inputs["Base Color"])
    n1 = nt.nodes.new("ShaderNodeNormalMap"); L(rn.outputs["Color"], n1.inputs["Color"]); n2 = nt.nodes.new("ShaderNodeNormalMap"); L(mn.outputs["Color"], n2.inputs["Color"])
    nm = nt.nodes.new("ShaderNodeMix"); nm.data_type = "VECTOR"; L(mr.outputs["Result"], nm.inputs[0]); L(n1.outputs["Normal"], nm.inputs[4]); L(n2.outputs["Normal"], nm.inputs[5])
    L(nm.outputs[1], b.inputs["Normal"])
    sp = nt.nodes.new("ShaderNodeSeparateColor"); L(ro.outputs["Color"], sp.inputs["Color"])
    rm = nt.nodes.new("ShaderNodeMix"); rm.data_type = "FLOAT"; L(mr.outputs["Result"], rm.inputs[0]); L(sp.outputs["Green"], rm.inputs[2]); rm.inputs[3].default_value = 0.95
    L(rm.outputs[0], b.inputs["Roughness"])
    o = bpy.data.objects.new("_bake", me); bpy.context.scene.collection.objects.link(o); me.materials.clear(); me.materials.append(m)
    for q in bpy.context.view_layer.objects: q.select_set(False)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 1; sc.render.bake.margin = 6
    files = {}
    for kind, btype in (("col", "DIFFUSE"), ("nrm", "NORMAL"), ("rough", "ROUGHNESS")):
        im = bpy.data.images.new(f"{name}_{kind}", size, size); im.colorspace_settings.name = "sRGB" if kind == "col" else "Non-Color"
        tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = im; nt.nodes.active = tn
        if btype == "DIFFUSE": bpy.ops.object.bake(type="DIFFUSE", pass_filter={"COLOR"}, use_clear=True)
        else: bpy.ops.object.bake(type=btype, use_clear=True)
        files[kind] = im; nt.nodes.remove(tn)
    path = lambda k: os.path.join(WORK, f"{name.replace(' ', '_')}_{k}.jpg")
    for k in ("col", "nrm"):
        im = files[k]; im.filepath_raw = path(k); im.file_format = "JPEG"; sc.render.image_settings.quality = 88; im.save()
    px = np.array(files["rough"].pixels[:]).reshape(size, size, 4); orm = np.ones((size, size, 4)); orm[..., 1] = px[..., 0]; orm[..., 2] = 0
    oi = bpy.data.images.new(f"{name}_orm", size, size); oi.pixels.foreach_set(orm.ravel().astype(np.float32)); oi.filepath_raw = path("orm"); oi.file_format = "JPEG"; oi.save()
    bpy.data.objects.remove(o)
    for k in ("col", "nrm", "rough"): bpy.data.images.remove(files[k])
    bpy.data.images.remove(oi)
    me.materials.clear(); em = pbr_mat(name, path("col"), path("nrm"), path("orm"), 1.0); me.materials.append(em); return em

# rock kinds: unit size (about 1 m across), several variants each
RK = {}
def rock_kind(kind, n, mk):
    RK[kind] = []
    for i in range(n):
        me = mk(i); co = np.array([v.co[:] for v in me.vertices]); RK[kind].append(dict(me=me, zmin=float(co[:, 2].min()), zmax=float(co[:, 2].max()), inst=[]))
def mk_plain(kind, mat, tile, seed0, dims, **kw):
    def f(i):
        rng = np.random.default_rng(seed0 + i); d = np.array(dims) * rng.uniform(0.85, 1.15, 3); d /= d.max()
        me = finish_mesh(f"{kind} {i + 1}", rock_bm(seed0 + i, d, **kw)); unwrap(me, tile); me.materials.append(mat); return me
    return f
def mk_moss(kind, rock_aid, seed0, dims, tint, moss_amt, **kw):
    def f(i):
        rng = np.random.default_rng(seed0 + i); d = np.array(dims) * rng.uniform(0.85, 1.15, 3); d /= d.max()
        me = finish_mesh(f"{kind} {i + 1}", rock_bm(seed0 + i, d, **kw)); U = unwrap(me, 1.0, uv01=True)
        bake_moss(me, f"{kind} {i + 1}", rock_aid, U, tint=tint, moss_amt=moss_amt, seed=i * 3.1); return me
    return f
rock_kind("grey", 6, mk_plain("boulder grey", M["rock"], 2.2, 100, (1.0, 0.82, 0.68), cuts=2, planes=7))
rock_kind("basalt", 5, mk_plain("basalt block", M["basalt"], 2.4, 200, (1.0, 0.8, 0.42), cuts=1, planes=8, flat_top=0.62, jitter=0.02))
rock_kind("darkwet", 3, mk_plain("dark boulder wet", M["basaltwet"], 2.0, 300, (1.0, 0.85, 0.7), cuts=2, planes=6))
rock_kind("mossy", 4, mk_moss("boulder mossy", "Rock012", 400, (1.0, 0.85, 0.72), (0.75, 0.75, 0.75), 0.12, cuts=2, planes=6, jitter=0.03))
rock_kind("mossgrey", 3, mk_moss("boulder moss top", "Rock030", 500, (1.0, 0.8, 0.66), (0.8, 0.79, 0.76), -0.06, cuts=2, planes=7))
log("rock kinds", {k: len(v) for k, v in RK.items()})
# knuckles of rock between the columns of the curtain: unique blocks standing up through the lip
for i, k in enumerate(P["KNUCKLES"]):
    w = k["y1"] - k["y0"] + 0.3; hgt = k["top"] - (LV["pool"] - 0.5); dpt = 2.4 + k["out"]
    bm = rock_bm(600 + i, (dpt, w, hgt), cuts=2, planes=6, flat_top=0.85, jitter=0.02, pts=40); me = finish_mesh(f"lip knuckle {i + 1}", bm)
    unwrap(me, 2.4); me.materials.append(M["ledgewet"]); co = np.array([v.co[:] for v in me.vertices])
    o = link(bpy.data.objects.new(me.name, me)); o.location = (LIP["x"] - k["out"] + dpt / 2 - 0.6, -(k["y0"] + k["y1"]) / 2, k["top"] - co[:, 2].max())
log("knuckles")

# rounded river stones for the pebble reach: four colours of a smooth stone, a few shapes, three sizes
PEB_MATS = [tex_mat(f"river stone {n}", "Rock041", 0.5, tint=t) for n, t in (("light", (0.96, 0.94, 0.9)), ("grey", (0.7, 0.69, 0.67)), ("brown", (0.8, 0.64, 0.5)), ("slate", (0.44, 0.45, 0.47)))]
def pebble_mesh(name, seed, dims, segs, rings, mat, jitter=0.07):
    rng = np.random.default_rng(seed); bm = bmesh.new(); bm.loops.layers.uv.new("UVMap"); bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=0.5, calc_uvs=True)
    for v in bm.verts:
        c = np.array(v.co[:]) * np.array(dims); c *= 1 + jitter * (fbm(c[0] * 4 + seed, c[1] * 4 + c[2] * 3, 2, seed) )
        if c[2] < -0.3 * dims[2]: c[2] = -0.3 * dims[2] + (c[2] + 0.3 * dims[2]) * 0.4
        v.co = c
    me = finish_mesh(name, bm, smooth_all=True); uvl = me.uv_layers.active
    uv = np.zeros(len(me.loops) * 2); uvl.data.foreach_get("uv", uv); uvl.data.foreach_set("uv", (uv * np.array([3.0, 1.5] * len(me.loops))).astype(np.float32))
    me.materials.append(mat); return me
def round_kind(kind, shapes, segs, rings, dims):
    RK[kind] = []
    for mi, mat in enumerate(PEB_MATS):
        for si in range(shapes):
            rng = np.random.default_rng(700 + mi * 10 + si + len(kind)); d = np.array(dims) * rng.uniform(0.8, 1.2, 3); d /= d.max()
            me = pebble_mesh(f"{kind} {mi + 1}.{si + 1}", 700 + mi * 10 + si, d, segs, rings, mat); co = np.array([v.co[:] for v in me.vertices])
            RK[kind].append(dict(me=me, zmin=float(co[:, 2].min()), zmax=float(co[:, 2].max()), inst=[]))
round_kind("pebble", 2, 6, 4, (1.0, 0.72, 0.42)); round_kind("cobble", 2, 8, 6, (1.0, 0.78, 0.5))
RK["stone"] = []
for mi, mat in enumerate(PEB_MATS):
    for si in range(2):
        me = finish_mesh(f"stone {mi + 1}.{si + 1}", rock_bm(800 + mi * 7 + si, np.array((1.0, 0.8, 0.55)), cuts=1, planes=3, jitter=0.03, round_=0.75), sharp_deg=60)
        unwrap(me, 0.6); me.materials.append(mat); co = np.array([v.co[:] for v in me.vertices]); RK["stone"].append(dict(me=me, zmin=float(co[:, 2].min()), zmax=float(co[:, 2].max()), inst=[]))
log("round stones")

# ── placing: on the real ground (ray cast on the decimated mesh) ──────────────────────────────
dg = bpy.context.evaluated_depsgraph_get(); BVH = BVHTree.FromObject(ground, dg)
def gz(x, y):
    hit = BVH.ray_cast(Vector((x, -y, 300.0)), Vector((0, 0, -1)))
    return hit[0].z if hit[0] is not None else th(x, y)
STONES = []
def free(x, y, r, k=0.8): return not any((x - a) ** 2 + (y - b) ** 2 < ((r + c) * k) ** 2 for (a, b, c) in STONES[-400:])
def put(kind, x, y, size, top=None, bury=0.35, seed=0, tilt=6.0, flat=1.0, check=True, var=None):
    rr = random.Random(seed); vv = RK[kind][rr.randrange(len(RK[kind])) if var is None else var]
    if check and not free(x, y, size * 0.5): return False
    sx, sy, sz = size * rr.uniform(0.85, 1.15), size * rr.uniform(0.8, 1.1), size * flat * rr.uniform(0.8, 1.15)
    g = gz(x, y); zmin, zmax = vv["zmin"], vv["zmax"]
    if top is not None:
        need = (top - g + 0.1) / ((zmax - zmin) * sz)
        if need > 1: k = min(need, 2.6); sx, sy, sz = sx * k, sy * k, sz * k                   # a bigger rock, mostly under water, not a post
        z = top - zmax * sz
    else: z = g - zmin * sz - bury * (zmax - zmin) * sz
    rot = Euler((math.radians(rr.uniform(-tilt, tilt)), math.radians(rr.uniform(-tilt, tilt)), rr.uniform(0, 2 * math.pi)))
    vv["inst"].append((B(x, y, z), rot, (sx, sy, sz))); STONES.append((x, y, size * 0.5)); return True
def full_at(xs_, ys_): return terrain(np.array(xs_, float), np.array(ys_, float), True)
def path_frame(ch, i):
    s = ch[i]; return np.array([s[0], s[1]]), np.array([s[6], s[7]]), np.array([-s[7], s[6]]), s[2], s[3]   # point, tangent, left normal (plan), level, half width

lr = random.Random(21)
# A: boulders at the foot of the curtain, round the pool, talus under the cliff
for k in range(12):
    y = lr.uniform(-41, -12.5); x = lr.uniform(-8.5, -4.0); put("darkwet", x, y, lr.uniform(0.9, 2.0), top=LV["pool"] + lr.uniform(-0.2, 0.35), seed=3000 + k, flat=0.55, tilt=10)
for k in range(120):
    if sum(1 for s in STONES) > 160: break
    a = lr.uniform(0, len(POOL) - 1); i = int(a); p0, p1 = np.array(POOL[i]), np.array(POOL[(i + 1) % len(POOL)]); p = p0 + (p1 - p0) * (a - i)
    if p[0] > -2.5: continue
    c = np.array([-16.5, -26.2]); n = (p - c) / np.linalg.norm(p - c); q = p + n * lr.uniform(-1.2, 3.0); sz = 0.4 + 1.3 * lr.random() ** 2
    if abs(q[1] + 26) < 3.5 and q[0] < -26: continue                                      # the channel's way out
    put("basalt" if lr.random() < 0.7 else "darkwet", q[0], q[1], sz, bury=0.45, seed=3100 + k, flat=0.7)
for k in range(70):
    a = lr.uniform(0, 1); i = int(a * (len(FL) - 1)); x, y, tx, ty, _ = FL[i]; n = np.array([ty, -tx]); q = np.array([x, y]) + n * lr.uniform(0.8, 4.5); sz = 0.7 + 2.6 * lr.random() ** 2
    if q[0] > -2.4 and q[0] < 1 and q[1] < -11: continue
    wl_ = LV["pool"] if q[0] < -2 else LV["upper"]
    put(lr.choice(("grey", "darkwet", "darkwet")), q[0], q[1], sz, bury=0.4, seed=3200 + k, tilt=15)
# W: a few stones at the edges of the wide reach
ch = CH["W"]
for k in range(30):
    i = lr.randrange(len(ch)); p, t, n, L, hw = path_frame(ch, i); side = lr.choice((-1, 1)); q = p + n * side * (hw - lr.uniform(-1.5, 2.5)); sz = lr.uniform(0.4, 1.4)
    if q[0] < 0.5: continue
    put(lr.choice(("grey", "darkwet")), q[0], q[1], sz, top=L + lr.uniform(-0.1, 0.5), seed=3300 + k)
# B: basalt blocks along the ledge edges, the channel walls, over the platform
ch = CH["B"]
for si, s_ in enumerate(STEP_S):
    i = int(np.argmin(np.abs(ch[:, 5] - s_))); p, t, n, L, hw = path_frame(ch, i)
    for k in range(14):
        side = lr.choice((-1, 1)); q = p + n * side * lr.uniform(hw + 0.3, 12) + t * lr.uniform(-0.6, 0.6)
        put("basalt", q[0], q[1], lr.uniform(0.35, 1.2), bury=0.45, seed=3400 + si * 50 + k, flat=0.6, tilt=10)
for k in range(70):
    i = lr.randrange(len(ch)); p, t, n, L, hw = path_frame(ch, i); side = lr.choice((-1, 1)); q = p + n * side * (hw + lr.uniform(0.05, 0.6))
    put("basalt", q[0], q[1], lr.uniform(0.4, 0.9), bury=0.5, seed=3700 + k, flat=0.6, tilt=12)
for k in range(60):
    i = lr.randrange(len(ch)); p, t, n, L, hw = path_frame(ch, i); side = lr.choice((-1, 1)); q = p + n * side * lr.uniform(hw + 1, 14)
    put("basalt", q[0], q[1], lr.uniform(0.3, 1.5), bury=0.55, seed=3800 + k, flat=0.55, tilt=8)
for k in range(10):                                                                       # a few blocks fallen into the channel
    i = lr.randrange(len(ch) - 20); p, t, n, L, hw = path_frame(ch, i); q = p + n * lr.uniform(-0.6, 0.6) * hw
    put("darkwet", q[0], q[1], lr.uniform(0.5, 0.9), top=L + lr.uniform(-0.25, 0.25), seed=3900 + k)
# D: big angular boulders in the rapids and along the banks
ch = CH["D"]
for k in range(260):
    if len([1 for kk in ("grey", "mossgrey") for v in RK[kk] for _ in v["inst"]]) > 150: break
    i = lr.randrange(len(ch)); p, t, n, L, hw = path_frame(ch, i); u = lr.uniform(-1, 1); q = p + n * u * hw * 0.95
    sz = 0.4 + 2.0 * lr.random() ** 1.6; r = lr.random()
    top = L + (lr.uniform(0.15, 0.3 + 0.45 * sz) if r < 0.6 else lr.uniform(-0.05, 0.08) if r < 0.8 else -lr.uniform(0.12, 0.35))
    put("grey" if lr.random() < 0.75 else "mossgrey", q[0], q[1], sz, top=top, seed=4000 + k, tilt=12)
for k in range(110):
    i = lr.randrange(len(ch)); p, t, n, L, hw = path_frame(ch, i); side = lr.choice((-1, 1)); q = p + n * side * (hw + lr.uniform(-0.6, 4.5)); sz = 0.6 + 2.4 * lr.random() ** 1.5
    put(lr.choice(("grey", "mossgrey", "mossy")), q[0], q[1], sz, bury=0.35, seed=4300 + k, tilt=14)
# E: the chute between big mossy boulders, the dark pool, the stream above
cp = [q for q in P["CHUTE"]["path"] if q.get("drop") and q["drop"] > 1][0]; ch = CH["E"]; ic = int(np.argmin(np.hypot(ch[:, 0] - cp["x"], ch[:, 1] - cp["y"])))
p, t, n, L, hw = path_frame(ch, ic)
for side, along, sz, up, var in ((1, 0.4, 3.6, 1.7, 0), (-1, 0.2, 3.9, 2.1, 1), (1, -2.6, 3.0, 1.4, 2), (-1, -2.9, 3.3, 1.2, 3), (1, 2.9, 2.8, 0.9, 1), (-1, 3.2, 3.2, 0.8, 2)):
    q = p + n * side * (hw + sz * 0.42) + t * along; put("mossy", q[0], q[1], sz, top=L + up, seed=4500 + int(along * 10) + side, tilt=6, check=False, var=var)
put("mossy", 58.0, -40.1, 2.4, top=24.5, seed=4590, tilt=4, check=False, var=0)               # the boulder the close-up is taken from
for k in range(90):
    i = lr.randrange(len(ch)); p, t, n, L, hw = path_frame(ch, i); side = lr.choice((-1, 1)); r = lr.random()
    if r < 0.25: q = p + n * lr.uniform(-0.8, 0.8) * hw; put("mossgrey", q[0], q[1], lr.uniform(0.4, 1.2), top=L + lr.uniform(-0.2, 0.35), seed=4600 + k, tilt=10)
    else:
        q = p + n * side * (hw + lr.uniform(-0.4, 3.5)); put("mossy" if lr.random() < 0.7 else "mossgrey", q[0], q[1], 0.7 + 2.3 * lr.random() ** 1.4, bury=0.35, seed=4600 + k, tilt=10)
# C: a few big stones in the shallow reach and on the bar
ch = CH["C"]
for k in range(200):
    i = lr.randrange(len(ch)); p, t, n, L, hw = path_frame(ch, i); u = lr.uniform(-1.1, 1.6); q = p + n * u * hw; sz = 0.35 + 0.8 * lr.random() ** 2
    put("stone", q[0], q[1], sz, bury=0.4, seed=5000 + k, tilt=10)
# rocks scattered through the woods
cand = np.array([(lr.uniform(X0 + 2, X1 - 2), lr.uniform(Y0 + 2, Y1 - 2)) for _ in range(900)]); hh, FF = full_at(cand[:, 0], cand[:, 1])
for k, (x, y) in enumerate(cand):
    if FF["wl"][k] > hh[k] - 0.2 or FF["edge"][k] < 2 or FF["zone"][k] == 5: continue
    if lr.random() < 0.45: put(lr.choice(("grey", "mossgrey", "mossy")), x, y, 0.4 + 1.8 * lr.random() ** 2, bury=0.5, seed=5500 + k, tilt=15)
log("rocks placed", {k: sum(len(v["inst"]) for v in RK[k]) for k in RK})

# pebbles and cobbles: thousands on the bed and the bar of the shallow reach, dense round the pebble view
PV = [v for v in P["VIEWS"] if v["id"] == "pebbles"][0]["at"]
cand = np.column_stack([np.random.default_rng(31).uniform(-75, 95, 90000), np.random.default_rng(32).uniform(-25, 70, 90000)])
hh, FF = full_at(cand[:, 0], cand[:, 1])
ok = (FF["zone"] == 4) & ((FF["edge"] < 2.0) | FF["bar"]) & (cand[:, 0] < X1 - 1) & (cand[:, 1] < Y1 - 1)
dcam = np.hypot(cand[:, 0] - PV["x"], cand[:, 1] - PV["y"]); w = (0.06 + np.exp(-(dcam / 20) ** 2) + 0.5 * np.exp(-(dcam / 40) ** 2)) * ok
rng = np.random.default_rng(33); prob = w / w.sum()
NPEB, NCOB = int(os.environ.get("RS_PEBBLES", "4200")), int(os.environ.get("RS_COBBLES", "1700"))
pick = rng.choice(len(cand), NPEB + NCOB, replace=False, p=prob)
for j, ci in enumerate(pick):
    x, y = cand[ci]; small = j < NPEB; sz = rng.uniform(0.07, 0.17) if small else 0.16 + 0.32 * rng.random() ** 1.5
    put("pebble" if small else "cobble", x, y, sz, bury=0.3, seed=6000 + j, tilt=14, check=False)
log("pebbles", NPEB, "cobbles", NCOB)

# ── trees and bushes: bark tubes and leaf cards (cut-out sprays painted from real leaves) ─────────
LEAF = {k: leaf_mat(f"leaves {k}", f"foliage_{k}.png") for k in ("broadleaf", "light", "conifer", "bush")}
BARK = {"brown": tex_mat("bark brown", "Bark012", 1.2, tint=(0.75, 0.72, 0.68)), "grey": tex_mat("bark grey", "Bark001", 1.2, tint=(0.85, 0.85, 0.82))}
class Part:
    def __init__(s): s.v = []; s.f = []; s.uv = []; s.col = []; s.nrm = []
def tube(W, pts, radii, sides, tile=1.2):
    pts = [np.array(p, float) for p in pts]; i0 = len(W.v)
    for k, (p, r) in enumerate(zip(pts, radii)):
        d = pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]; d /= np.linalg.norm(d)
        a = np.cross(d, [0.3, 0.2, 1.0] if abs(d[2]) < 0.9 else [1, 0, 0]); a /= np.linalg.norm(a); b = np.cross(d, a)
        for j in range(sides + 1):
            th_ = 2 * math.pi * j / sides; W.v.append(tuple(p + r * (math.cos(th_) * a + math.sin(th_) * b)))
    ring = sides + 1; zacc = [0.0]
    for k in range(1, len(pts)): zacc.append(zacc[-1] + float(np.linalg.norm(pts[k] - pts[k - 1])))
    for k in range(len(pts) - 1):
        for j in range(sides):
            a_ = i0 + k * ring + j; W.f.append((a_, a_ + 1, a_ + ring + 1, a_ + ring))
            c0 = 2 * math.pi * radii[k] / tile; c1 = 2 * math.pi * radii[k + 1] / tile
            W.uv.append([(j / sides * c0, zacc[k] / tile), ((j + 1) / sides * c0, zacc[k] / tile), ((j + 1) / sides * c1, zacc[k + 1] / tile), (j / sides * c1, zacc[k + 1] / tile)])
def card(Lf, c, u, v, w, h, nrm, shade, base=0.0):
    """A leaf card: centre c, axes u (width) and v (height, the twig's base at the bottom of the picture)."""
    i0 = len(Lf.v); Lf.v.extend([tuple(c - u * w / 2 - v * h * base), tuple(c + u * w / 2 - v * h * base), tuple(c + u * w / 2 + v * h * (1 - base)), tuple(c - u * w / 2 + v * h * (1 - base))])
    Lf.f.append((i0, i0 + 1, i0 + 2, i0 + 3)); Lf.uv.append([(0.02, 0.0), (0.98, 0.0), (0.98, 1.0), (0.02, 1.0)]); Lf.col.append(shade); Lf.nrm.extend([tuple(nrm)] * 4)
def unit(a): a = np.asarray(a, float); return a / (np.linalg.norm(a) or 1)
def broadleaf(seed, H, cr, ncards, cs):
    rng = np.random.default_rng(seed); W, Lf = Part(), Part(); r0 = 0.018 * H + 0.08
    trunk = [(rng.normal() * 0.12 * k, rng.normal() * 0.12 * k, H * 0.82 * k / 6) for k in range(7)]
    tube(W, trunk, [r0 * (1.15 - 0.9 * k / 6) for k in range(7)], 8)
    C = np.array([0, 0, H * 0.63]); R = np.array([cr, cr, H * 0.37])
    nb = rng.integers(5, 8)
    for b in range(nb):
        h0 = H * rng.uniform(0.36, 0.62); az = 2 * math.pi * b / nb + rng.normal() * 0.3; el = math.radians(rng.uniform(35, 62)); L = cr * rng.uniform(0.9, 1.25)
        d = np.array([math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)]); s = np.array([0, 0, h0])
        pts = [s + d * L * t + np.array([0, 0, -0.12 * L * t * t]) + rng.normal(size=3) * 0.15 * t for t in (0, 0.33, 0.66, 1.0)]
        tube(W, pts, [r0 * 0.5, r0 * 0.34, r0 * 0.2, r0 * 0.06], 5)
        for t in (0.5, 0.8):
            o = pts[0] + (pts[-1] - pts[0]) * t; d2 = unit(d + rng.normal(size=3) * 0.6 + [0, 0, 0.3])
            tube(W, [o, o + d2 * L * 0.32, o + d2 * L * 0.55], [r0 * 0.14, r0 * 0.07, r0 * 0.03], 3)
    for k in range(ncards):
        dvec = unit(rng.normal(size=3) * [1, 1, 0.8] + [0, 0, 0.25]); rr = rng.random() ** 0.38
        p = C + dvec * R * rr * 0.95; n = unit(dvec * 0.55 + rng.normal(size=3) * 0.7); out = unit(p - C + [0, 0, 0.2])
        v = unit(out - n * np.dot(out, n)); u = np.cross(v, n); s = cs * rng.uniform(0.75, 1.2)
        shade = 0.42 + 0.58 * rr ** 1.3 * (0.65 + 0.35 * (p[2] - C[2] + R[2]) / (2 * R[2])); shade *= rng.uniform(0.9, 1.08)
        card(Lf, p, u, v, s, s, unit(out * 0.8 + n * 0.2), (shade * rng.uniform(0.95, 1.05), shade, shade * rng.uniform(0.9, 1.0)), base=0.3)
    return W, Lf
def conifer(seed, H, R):
    rng = np.random.default_rng(seed); W, Lf = Part(), Part(); r0 = 0.016 * H + 0.06
    tube(W, [(0, 0, H * k / 5) for k in range(6)], [r0 * (1.1 - k / 5.5) for k in range(6)], 7)
    z = 1.8; k = 0
    while z < H - 0.5:
        f = (z - 1.8) / (H - 1.8); Lb = R * (1 - f) ** 0.9 + 0.35
        for j in range(5):
            az = k * 2.39996 + j * 2 * math.pi / 5 + rng.normal() * 0.2; dh = np.array([math.cos(az), math.sin(az), 0.0])
            u = unit(dh + [0, 0, -rng.uniform(0.15, 0.4)]); side = np.cross([0, 0, 1.0], dh); v = unit(side * math.cos(0.5) + np.array([0, 0, 1.0]) * math.sin(0.5))
            n = unit(np.cross(u, v)); c = np.array([0, 0, z]) + u * Lb * 0.55
            shade = (0.45 + 0.55 * f ** 0.6) * rng.uniform(0.9, 1.08)
            card(Lf, c, u, v, Lb * 1.15, Lb * 0.75, unit(dh * 0.6 + [0, 0, 0.5]), (shade * 0.95, shade, shade * 0.97), base=0.5)
        z += rng.uniform(0.45, 0.62); k += 1
    for a in (0, math.pi / 2):
        u = np.array([math.cos(a), math.sin(a), 0]); card(Lf, np.array([0, 0, H - 1.3]), np.array([0, 0, 1.0]), u, 2.0, 0.9, [0, 0, 1], (1, 1, 1), base=0.5)
    return W, Lf
def bush(seed, H, ncards):
    rng = np.random.default_rng(seed); Lf = Part(); C = np.array([0, 0, H * 0.42]); R = np.array([H * 0.65, H * 0.65, H * 0.5])
    for k in range(ncards):
        dvec = unit(rng.normal(size=3) + [0, 0, 0.4]); rr = rng.random() ** 0.4; p = C + dvec * R * rr; n = unit(dvec * 0.5 + rng.normal(size=3) * 0.7)
        out = unit(p - C + [0, 0, 0.3]); v = unit(out - n * np.dot(out, n)); u = np.cross(v, n); s = H * rng.uniform(0.55, 0.8); sh = (0.45 + 0.55 * rr) * rng.uniform(0.9, 1.05)
        card(Lf, p, u, v, s, s, unit(out), (sh, sh, sh * 0.95), base=0.35)
    return None, Lf
def part_mesh(name, Pt, mat, leafy):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, q)) for q in Pt.v], [], Pt.f); me.materials.append(mat); me.update(calc_edges=True)
    uvl = me.uv_layers.new(name="UVMap"); uvl.data.foreach_set("uv", np.array([c for f in Pt.uv for c in f], np.float32).ravel())
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    if leafy:
        ca = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER"); cols = np.array([(*np.clip(c, 0, 1), 1.0) for c in Pt.col for _ in range(4)], np.float32)
        ca.data.foreach_set("color", cols.ravel()); me.normals_split_custom_set([tuple(unit(n)) for n in Pt.nrm])
    return me
TREES = {}
def tree_kind(kind, maker, leaf, bark, H):
    W, Lf = maker
    TREES[kind] = dict(H=H, parts=[part_mesh(f"{kind} leaves", Lf, LEAF[leaf], True)] + ([part_mesh(f"{kind} wood", W, BARK[bark], False)] if W else []), inst=[])
tree_kind("oak", broadleaf(901, 17, 5.2, 190, 2.3), "broadleaf", "brown", 17)
tree_kind("alder", broadleaf(902, 13, 3.4, 150, 1.9), "light", "grey", 13)
tree_kind("beech", broadleaf(903, 20, 6.2, 230, 2.6), "broadleaf", "grey", 20)
tree_kind("spruce", conifer(904, 21, 3.4), "conifer", "brown", 21)
tree_kind("pine", conifer(905, 15, 2.6), "conifer", "brown", 15)
tree_kind("bush", bush(906, 2.2, 46), "bush", None, 2.2)
tree_kind("shrub", bush(907, 1.3, 26), "broadleaf", None, 1.3)
log("tree kinds", {k: [len(p.polygons) for p in v["parts"]] for k, v in TREES.items()})

# where trees grow: woods on the banks of the chute, the rapids and the shallow reach, on the ridge and the hills;
# few on the basalt and round the pool; none in the water, on the gravel bar, on the cliff, or across a view
VIEWS = P["VIEWS"]; CORR = {"curtain": 16, "basalt": 13, "pebbles": 9, "rapids": 13, "chute": 15, "closeup": 30, "overview": 0}
def blocks_view(x, y):
    for vw in VIEWS:
        a = vw["at"]; t = vw["to"]; dx, dy = t["x"] - a["x"], t["y"] - a["y"]; L = math.hypot(dx, dy); px, py = x - a["x"], y - a["y"]; d = math.hypot(px, py)
        if vw["id"] != "overview" and d < 7: return True
        if CORR[vw["id"]] and d < L + 4 and d > 0.5 and math.degrees(math.acos(max(-1, min(1, (px * dx + py * dy) / (d * L))))) < CORR[vw["id"]] * (1 if d > 20 else 1.4): return True
    return False
rngT = np.random.default_rng(41); sp = float(os.environ.get("RS_TREE_SPACING", "4.6"))
gx_, gy_ = np.meshgrid(np.arange(X0 + 2, X1 - 1, sp), np.arange(Y0 + 2, Y1 - 1, sp)); cand = np.column_stack([gx_.ravel(), gy_.ravel()]) + rngT.uniform(-sp * 0.45, sp * 0.45, (gx_.size, 2))
hh, FF = full_at(cand[:, 0], cand[:, 1]); hx = terrain(cand[:, 0] + 1, cand[:, 1]); hy = terrain(cand[:, 0], cand[:, 1] + 1); slope = np.hypot(hx - hh, hy - hh)
for k, (x, y) in enumerate(cand):
    z_, e_ = FF["zone"][k], FF["edge"][k]
    if FF["wl"][k] > hh[k] - 0.3 or e_ < 1.8 or FF["bar"][k] or FF["cliffy"][k] or slope[k] > 1.1: continue
    dens = 0.85
    if z_ == 5 and FF["bd"][k] < 16: dens = 0.0
    if z_ == 6 and FF["dpool"][k] < 9: dens = 0.05
    if z_ == 3 and e_ < 8: dens = 0.3
    if rngT.random() > dens or blocks_view(x, y): continue
    if z_ in (1, 2): kind = rngT.choice(["spruce", "pine", "oak", "alder", "beech"], p=[0.25, 0.15, 0.25, 0.2, 0.15])
    elif z_ == 4: kind = rngT.choice(["oak", "beech", "alder", "pine"], p=[0.35, 0.3, 0.25, 0.1])
    else: kind = rngT.choice(["spruce", "oak", "beech", "pine", "alder"], p=[0.3, 0.25, 0.2, 0.15, 0.1])
    s = rngT.uniform(0.7, 1.25) * (0.85 if e_ < 4 else 1.0)
    TREES[kind]["inst"].append((B(x, y, gz(x, y) - 0.15), Euler((math.radians(rngT.normal() * 2), math.radians(rngT.normal() * 2), rngT.uniform(0, 6.28))), (s, s, s * rngT.uniform(0.9, 1.1))))
# bushes on the banks and in front of the curtain view
cand = np.column_stack([rngT.uniform(X0 + 2, X1 - 2, 5000), rngT.uniform(Y0 + 2, Y1 - 2, 5000)]); hh, FF = full_at(cand[:, 0], cand[:, 1])
nb = 0
for k, (x, y) in enumerate(cand):
    e_ = FF["edge"][k]
    if FF["wl"][k] > hh[k] - 0.15 or FF["bar"][k] or FF["cliffy"][k]: continue
    w_ = 0.5 if 0.8 < e_ < 6 and FF["zone"][k] in (1, 2, 4) else 0.08
    if FF["zone"][k] == 5 and FF["bd"][k] < 14: w_ = 0.03
    if rngT.random() > w_ or nb > 420: continue
    vwclose = any(math.hypot(x - v["at"]["x"], y - v["at"]["y"]) < 3.5 for v in VIEWS)
    if vwclose: continue
    kind = "bush" if rngT.random() < 0.6 else "shrub"; s = rngT.uniform(0.7, 1.4); nb += 1
    TREES[kind]["inst"].append((B(x, y, gz(x, y) - 0.1), Euler((0, 0, rngT.uniform(0, 6.28))), (s, s, s * rngT.uniform(0.8, 1.15))))
cv = [v for v in VIEWS if v["id"] == "curtain"][0]
for k in range(14):                                                                       # 2.png: leafy bushes in the foreground below the viewpoint
    a = math.atan2(cv["to"]["y"] - cv["at"]["y"], cv["to"]["x"] - cv["at"]["x"]) + rngT.uniform(-0.5, 0.5); d = rngT.uniform(5, 13)
    x, y = cv["at"]["x"] + math.cos(a) * d, cv["at"]["y"] + math.sin(a) * d; s = rngT.uniform(1.0, 1.8)
    TREES["bush"]["inst"].append((B(x, y, gz(x, y) - 0.1), Euler((0, 0, rngT.uniform(0, 6.28))), (s, s, s)))
log("trees", {k: len(v["inst"]) for k, v in TREES.items()})

# ── objects, instances, GLB ─────────────────────────────────────────────────────────────────────
for name, (m, g) in GEO.items():
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in g.v], [], g.f); me.materials.append(m); me.update(calc_edges=True)
    uvl = me.uv_layers.new(name="UVMap"); uvl.data.foreach_set("uv", np.array([uv for f in g.uv for uv in f], np.float32).ravel()); me.polygons.foreach_set("use_smooth", np.array(g.sm, bool))
    link(bpy.data.objects.new(name, me))
for o in (ground, outer): bpy.context.scene.collection.objects.unlink(o); link(o)
TRI = {"static": 0}
for o in COL.objects:
    if o.type == "MESH": TRI["static"] += sum(len(p.vertices) - 2 for p in o.data.polygons)
def instances(label, me, inst):
    if not inst: return 0
    par = link(bpy.data.objects.new(f"{label} (instances)", None))
    for i, (loc, rot, sc) in enumerate(inst):
        o = bpy.data.objects.new(f"{label}.{i}", me); o.parent = par; o.location = loc; o.rotation_euler = rot; o.scale = sc; COL.objects.link(o)
    return sum(len(p.vertices) - 2 for p in me.polygons) * len(inst)
TRI["rocks"] = sum(instances(v["me"].name, v["me"], v["inst"]) for k in ("grey", "basalt", "darkwet", "mossy", "mossgrey") for v in RK[k])
TRI["pebbles"] = sum(instances(v["me"].name, v["me"], v["inst"]) for k in ("pebble", "cobble", "stone") for v in RK[k])
TRI["trees"] = sum(instances(p.name, p, t["inst"]) for t in TREES.values() for p in t["parts"])
TRI["total"] = sum(TRI.values()); log("triangles", TRI)
for o in bpy.context.view_layer.objects: o.select_set(o.name in COL.objects)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_apply=False, export_image_format="AUTO", export_gpu_instances=True)
info = {"views": {v["id"]: round(gz(v["at"]["x"], v["at"]["y"]), 3) for v in P["VIEWS"]}, "triangles": TRI, "lowest": 0.0,
        "counts": {**{k: sum(len(v["inst"]) for v in RK[k]) for k in RK}, **{k: len(t["inst"]) for k, t in TREES.items()}}}
json.dump(info, open(out + ".info.json", "w"), indent=1)
if blend_out: bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=blend_out, compress=True)
log("model ->", out, f"{os.path.getsize(out) / 1048576:.1f} MB")
