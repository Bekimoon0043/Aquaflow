# River Park site model for AquaFlow: ground with terrace, slopes and river valleys, pool copings,
# retaining walls, the building with its water-wall panel, boulders, the plaza wall and lamp posts.
#   blender -b --factory-startup --python riverpark-model.py -- <plan.json> <out.glb>
# plan.json comes from riverpark-plan.mjs --write. Blender is z-up: plan (x, y) -> Blender (x, -y).
import bpy, sys, json, math, random
import numpy as np
plan_path, out = sys.argv[sys.argv.index("--") + 1:][:2]
P = json.load(open(plan_path)); random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True); col = bpy.context.scene.collection
G = P["GROUND"]

def mat(name, rgb, rough=0.7, emis=None, strength=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough
    if emis: b.inputs["Emission Color"].default_value = (*emis, 1); b.inputs["Emission Strength"].default_value = strength
    return m
# Names matter: the renderer gives "grass", "paving" and "stone/concrete" their own detail; "stone wet" is where water runs.
M = dict(grass=mat("grass", (.05, .09, .025), 1), paving=mat("paving", (.25, .235, .215), .6), bed=mat("river bed stone", (.16, .15, .13), .9),
         coping=mat("stone coping", (.52, .49, .44), .45), poolwall=mat("concrete pool wall", (.05, .06, .065), .5), lip=mat("bronze lip", (.09, .07, .05), .3),
         wet=mat("stone wet", (.16, .15, .14), .5), facade=mat("stone facade", (.58, .53, .46), .65), cornice=mat("stone cornice", (.66, .62, .55), .6),
         glass=mat("glass dark", (.02, .025, .03), .08), lit=mat("window lit", (.9, .7, .45), .3, (1.0, .66, .36), 2.2),
         boulder=mat("stone boulder", (.12, .115, .105), .75), steel=mat("lamp steel", (.08, .08, .085), .4), lens=mat("lamp lens", (.9, .9, .9), .3, (9, 8.3, 7)))

parts = []
def mesh(name, verts, faces, m):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    if isinstance(m, list):
        for x in m: me.materials.append(x)
    else: me.materials.append(m)
    me.update(); o = bpy.data.objects.new(name, me); col.objects.link(o); parts.append(o); return o
def box(name, x0, y0, z0, x1, y1, z1, m):
    """Axis box in plan coordinates (y south)."""
    v = [(x, -y, z) for z in (z0, z1) for (x, y) in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return mesh(name, v, f, m)

# ── channels: river and rill centre lines with their water level (steps drop at once) ─────────────
def channel(c, step=0.25):
    pts = c["path"]; out = []
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]; l0 = a["level"] - a.get("drop", 0); n = max(1, int(math.hypot(b["x"] - a["x"], b["y"] - a["y"]) / step))
        for k in range(n):
            t = k / n; out.append((a["x"] + (b["x"] - a["x"]) * t, a["y"] + (b["y"] - a["y"]) * t, l0 + (b["level"] - l0) * t, (a["width"] + (b["width"] - a["width"]) * t) / 2, c["depth"]))
    e = pts[-1]; out.append((e["x"], e["y"], e["level"], e["width"] / 2, c["depth"])); return np.array(out)
CH = [channel(P["RIVER"]), channel(P["RILL"])]

def inside(poly, X, Y):
    c = np.zeros(X.shape, bool); n = len(poly)
    for i in range(n):
        a, b = poly[i], poly[i - 1]
        hit = ((a["y"] > Y) != (b["y"] > Y)) & (X < (b["x"] - a["x"]) * (Y - a["y"]) / ((b["y"] - a["y"]) or 1e-9) + a["x"]); c ^= hit
    return c
def edge_dist(poly, X, Y):
    d = np.full(X.shape, 1e9); n = len(poly)
    for i in range(n):
        a, b = poly[i], poly[(i + 1) % n]; dx, dy = b["x"] - a["x"], b["y"] - a["y"]; L = dx * dx + dy * dy or 1e-9
        t = np.clip(((X - a["x"]) * dx + (Y - a["y"]) * dy) / L, 0, 1); d = np.minimum(d, np.hypot(a["x"] + dx * t - X, a["y"] + dy * t - Y))
    return d
ss = lambda t: (lambda u: u * u * (3 - 2 * u))(np.clip(t, 0, 1))

def ground(X, Y):
    """Ground height before the water is cut in."""
    slope = G["terrace"] + (G["plaza"] - G["terrace"]) * ss((Y - G["terraceEdge"]) / (G["slopeEnd"] - G["terraceEdge"]))
    plunge = np.where(Y <= -14, G["plunge"], G["plunge"] + (G["plaza"] - G["plunge"]) * ss((Y + 14) / 4))
    h = np.where(np.abs(X) <= G["plungeHalf"], plunge, slope)
    return np.where(Y < G["terraceEdge"], G["terrace"], h)

def carve(X, Y, h):
    """Rivers cut their valleys; pools sit below their water. Returns heights and 'in a channel'."""
    wet = np.zeros(X.shape, bool)
    for c in CH:
        best = np.full(X.shape, 1e9); lv = np.zeros(X.shape); hw = np.zeros(X.shape); dp = c[0][4]
        for (x, y, l, w, d) in c:
            dd = np.hypot(X - x, Y - y); m = dd < best; best = np.where(m, dd, best); lv = np.where(m, l, lv); hw = np.where(m, w, hw)
        inn = best < hw + 0.5; wet |= inn
        h = np.where(inn, np.minimum(h, lv - dp - 0.15), h)
        h = np.where(~inn & (best < hw + 9), np.minimum(h, lv + 0.28 + np.maximum(0, best - hw - 1.0) * 0.55), h)   # under the bank stones, then up the bank
    for p in P["POOLS"]:
        if p["rim"]: h = np.where(inside(p["outer"], X, Y) | (edge_dist(p["outer"], X, Y) < 0.36), np.minimum(h, p["level"] - 1.0), h)   # also under the coping: no ground pokes into the pool
    return h, wet

# ── ground ───────────────────────────────────────────────────────────────────────────────────
S = 0.5; xs = np.arange(-72, 72 + S, S); ys = np.arange(-62, 44 + S, S); X, Y = np.meshgrid(xs, ys); H, WET = carve(X, Y, ground(X, Y))
nx, ny = len(xs), len(ys); verts = np.stack([X.ravel(), -Y.ravel(), H.ravel()], 1)
i0 = (np.arange(ny - 1)[:, None] * nx + np.arange(nx - 1)[None, :]).ravel(); faces = np.stack([i0, i0 + 1, i0 + nx + 1, i0 + nx], 1)
me = bpy.data.meshes.new("ground"); me.vertices.add(len(verts)); me.vertices.foreach_set("co", verts.astype(np.float32).ravel())
me.loops.add(faces.size); me.loops.foreach_set("vertex_index", faces.astype(np.int32).ravel()); me.polygons.add(len(faces))
me.polygons.foreach_set("loop_start", (np.arange(len(faces)) * 4).astype(np.int32)); me.polygons.foreach_set("loop_total", np.full(len(faces), 4, np.int32))
for k in ("grass", "paving", "bed"): me.materials.append(M[k])
cx = (X[:-1, :-1] + X[1:, 1:]).ravel() / 2; cy = (Y[:-1, :-1] + Y[1:, 1:]).ravel() / 2; wetf = (WET[:-1, :-1] | WET[1:, 1:]).ravel()
lake = next(p for p in P["POOLS"] if p["id"] == "lake")["outer"]; lx = np.array([q["x"] for q in lake]); ly = np.array([q["y"] for q in lake])
near_lake = np.min(np.hypot(cx[:, None] - lx[None, :], cy[:, None] - ly[None, :]), 1) < 7.5
pav = ((cy < -24) & (cy > -54) & (np.abs(cx) < 30)) | (near_lake & (cy > -9)) | ((np.abs(cx) <= 16.4) & (cy >= -24) & (cy < -10)) | ((cx > -43) & (cx < -33) & (cy > -7) & (cy < 17))
me.polygons.foreach_set("material_index", np.where(wetf, 2, np.where(pav, 1, 0)).astype(np.int32)); me.update(calc_edges=True)
o = bpy.data.objects.new("ground", me); col.objects.link(o); parts.append(o)

def gh(x, y):
    a, b = np.array([[x]]), np.array([[y]]); return float(carve(a, b, ground(a, b))[0][0, 0])
def river_near(x, y, extra=0.8):
    for c in CH:
        d = np.hypot(c[:, 0] - x, c[:, 1] - y); i = int(np.argmin(d))
        if d[i] < c[i, 3] + extra: return c[i, 2]
    return None

# ── pools: inner wall and coping, cut open where a river runs in or out ──────────────────────
def dense(r, step=0.5):
    out = []
    for i in range(len(r)):
        a, b = r[i], r[(i + 1) % len(r)]; n = max(1, int(math.hypot(b["x"] - a["x"], b["y"] - a["y"]) / step))
        out += [(a["x"] + (b["x"] - a["x"]) * k / n, a["y"] + (b["y"] - a["y"]) * k / n) for k in range(n)]
    return out
def ringmesh(p):
    r = dense(p["outer"]); n = len(r); lv = p["level"]; area = sum(r[i][0] * r[(i + 1) % n][1] - r[(i + 1) % n][0] * r[i][1] for i in range(n)); s = 1 if area > 0 else -1
    inner, outer = [], []
    for i in range(n):
        (ax, ay), (bx, by), (cx_, cy_) = r[i - 1], r[i], r[(i + 1) % n]
        ex, ey = (bx - ax) + (cx_ - bx), (by - ay) + (cy_ - by); l = math.hypot(ex, ey) or 1; nx_, ny_ = ey / l * s, -ex / l * s
        width, top, lipm = 0.4, lv + 0.3, M["coping"]
        if p["id"] == "terrace" and abs(by + 24) < 0.01 and abs(bx) < 11.05: width, top = 0.05, lv           # the weir: a thin bronze lip at the water
        if p["id"] == "trough": top = lv + 0.16
        if river_near(bx + nx_ * 0.2, by + ny_ * 0.2) is not None: top = lv - 0.3                         # a river passes: no stone across it
        inner.append((bx, by, top)); outer.append((bx + nx_ * width, by + ny_ * width, top))
    v = [(x, -y, p["level"] - 0.7) for (x, y, _) in inner] + [(x, -y, z) for (x, y, z) in inner] + [(x, -y, z) for (x, y, z) in outer] + [(x, -y, min(z, gh(x, y)) - 0.05) for (x, y, z) in outer]
    quad = lambda a, b: [(a * n + i, a * n + (i + 1) % n, b * n + (i + 1) % n, b * n + i) for i in range(n)]
    mesh("pool wall " + p["id"], v, quad(0, 1), M["poolwall"]); mesh("coping " + p["id"], v, quad(1, 2) + quad(2, 3), M["coping"])
for p in P["POOLS"]:
    if p["rim"]: ringmesh(p)
box("weir lip", -11.05, -24.0, 3.9, 11.05, -23.95, 4.25, M["lip"])

# ── retaining walls round the plunge pool ────────────────────────────────────────────────────
box("retaining wall", -16.4, -24.4, 0.5, 16.4, -24.0, 4.25, M["wet"])
for side in (-1, 1):
    ys_ = np.linspace(-24, -10, 29); v, f = [], []
    for y in ys_:
        top = max(gh(side * 16.6, y), gh(side * 15.8, y)) + 0.12; x0, x1 = (16.0, 16.4) if side > 0 else (-16.4, -16.0)
        v += [(x0, -y, 0.2), (x1, -y, 0.2), (x1, -y, top), (x0, -y, top)]
    for k in range(len(ys_) - 1):
        y = (ys_[k] + ys_[k + 1]) / 2
        if side > 0 and -22.9 < y < -17.1: continue                                                       # the river goes out here
        a = k * 4; f += [(a + j, a + (j + 1) % 4, a + 4 + (j + 1) % 4, a + 4 + j) for j in range(4)]
    mesh(f"side wall {side}", v, f, M["coping"])

# ── the building: stone, glass bands, a granite panel for the water wall ────────────────────
B = P["BUILDING"]; T0 = G["terrace"]
box("building", B["x0"], B["y0"], T0, B["x1"], B["y1"], T0 + B["height"], M["facade"])
box("cornice", B["x0"] - 0.3, B["y1"] - 0.6, T0 + B["height"] - 0.4, B["x1"] + 0.3, B["y1"] + 0.35, T0 + B["height"] + 0.15, M["cornice"])
pn = B["panel"]; box("water wall panel", pn["x0"], B["y1"] - 0.05, T0 - 0.2, pn["x1"], B["y1"] + 0.08, pn["top"], M["wet"])
box("spout ledge", pn["x0"] - 0.15, B["y1"] - 0.05, pn["top"], pn["x1"] + 0.15, B["y1"] + 0.45, pn["top"] + 0.3, M["cornice"])
for fl in range(4):
    z0 = T0 + 0.5 + fl * 3.9; z1 = z0 + (3.0 if fl == 0 else 2.2)
    x = B["x0"] + 0.9
    while x + 2.0 < B["x1"] - 0.6:
        if not (x + 2.0 > pn["x0"] - 0.5 and x < pn["x1"] + 0.5):
            box("window", x, B["y1"] - 0.02, z0, x + 2.0, B["y1"] + 0.03, z1, M["lit"] if random.random() < 0.42 else M["glass"])
            box("mullion", x + 0.97, B["y1"] + 0.03, z0, x + 1.03, B["y1"] + 0.08, z1, M["cornice"])
        x += 2.6
    for (a, b) in ((B["x0"], pn["x0"] - 0.15), (pn["x1"] + 0.15, B["x1"])): box("floor band", a, B["y1"], z1 + 0.25, b, B["y1"] + 0.12, z1 + 0.55, M["cornice"])   # not across the water wall

# ── boulders in the rapids ───────────────────────────────────────────────────────────────────
for (x, y, r) in P["BOULDERS"]:
    lv = river_near(x, y, 2.0) or 0.0
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=r, location=(x, -y, lv - 0.3 * r)); b = bpy.context.object
    for v in b.data.vertices: k = 1 + 0.22 * (random.random() - 0.5); v.co.x *= k * 1.25; v.co.y *= k; v.co.z *= 0.8 * k
    b.data.materials.append(M["boulder"]); parts.append(b)
    for p in b.data.polygons: p.use_smooth = True

# ── plaza water wall ─────────────────────────────────────────────────────────────────────────
W = P["WALL"]; box("plaza wall", W["x"] - W["thick"] / 2, W["y0"], 0.2, W["x"] + W["thick"] / 2, W["y1"], W["top"], M["wet"])
box("plaza wall cap", W["x"] - W["thick"] / 2 - 0.08, W["y0"] - 0.08, W["top"], W["x"] + W["thick"] / 2 - 0.02, W["y1"] + 0.08, W["top"] + 0.09, M["cornice"])

# ── lamp posts ───────────────────────────────────────────────────────────────────────────────
for q in P["POSTS"]:
    x, y = q["x"], q["y"]; z = gh(x, y)
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=.06, depth=4.6, location=(x, -y, z + 2.3)); bpy.context.object.data.materials.append(M["steel"]); parts.append(bpy.context.object)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=.17, location=(x, -y, z + 4.7)); bpy.context.object.data.materials.append(M["lens"]); parts.append(bpy.context.object)

for o in list(col.objects): o.select_set(o in parts)
bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_apply=True)
print("model ->", out, len(bpy.context.view_layer.objects.active.data.polygons), "faces")
