# Crossed Spires Roundabout -> volcano + Afar salt version of the GLB.
#   blender --background --factory-startup --python crossed-spires-volcano-model.py -- <in.glb> <out.glb> <work dir>
#
# Centre circle (r < 4.8 m round the monument): the client's volcano video - dark basalt crust
# with glowing spiral fissures, a white-hot core at the monument foot, lava glowing in the cracks.
# Slope ring (r 5.0 -> 6.35 m, falling 0.63 -> 0.16 m): Dallol floor after the client's photos -
# sulphur rimstone terraces with green / teal pools and popcorn crust, lit from within (pools glow
# from below, rim lips backlit); no separate LED rings.
# The two opaque "water" sheets that hid the lava and the slope are removed.
# Textures are generated here with numpy (deterministic seed) and embedded as JPEG.
import sys, os, math
import numpy as np
import bpy

argv = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT, WORK = argv[0], argv[1], argv[2]
os.makedirs(WORK, exist_ok=True)
CX, CY = 40.0, 0.0           # basin centre in Blender XY (glTF x, -z)
rng = np.random.default_rng(20261212)

# ---------------------------------------------------------------- noise helpers
def upsample(grid, n):
    """Bilinear, tileable-free upsample of a small grid to n x n."""
    g = grid.shape[0]
    t = np.linspace(0, g - 1.0001, n)
    i = np.floor(t).astype(int); f = t - i
    f = f * f * (3 - 2 * f)
    a = grid[np.ix_(i, i)]; b = grid[np.ix_(i, i + 1)]
    c = grid[np.ix_(i + 1, i)]; d = grid[np.ix_(i + 1, i + 1)]
    fy, fx = f[:, None], f[None, :]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy

def fbm(n, base, octaves=5, gain=0.5):
    out = np.zeros((n, n), np.float32); amp = 1.0; tot = 0.0
    for o in range(octaves):
        g = base * (2 ** o) + 1
        out += amp * upsample(rng.random((g, g)).astype(np.float32), n); tot += amp; amp *= gain
    return out / tot

def voronoi_edges(n, half, cell):
    """Distance (m) from each pixel to the nearest Voronoi edge, jittered square grid seeds."""
    coords = (np.arange(n) + 0.5) / n * 2 * half - half
    X, Y = np.meshgrid(coords, coords)
    m = int(math.ceil(2 * half / cell)) + 3
    jit = rng.random((m, m, 2)) * 0.8 + 0.1
    gx = np.floor((X + half) / cell).astype(int) + 1
    gy = np.floor((Y + half) / cell).astype(int) + 1
    d1 = np.full((n, n), 1e9, np.float32); d2 = np.full((n, n), 1e9, np.float32)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            cx_ = np.clip(gx + dx, 0, m - 1); cy_ = np.clip(gy + dy, 0, m - 1)
            sx = (cx_ - 1 + jit[cy_, cx_, 0]) * cell - half
            sy = (cy_ - 1 + jit[cy_, cx_, 1]) * cell - half
            d = np.hypot(X - sx, Y - sy).astype(np.float32)
            closer = d < d1
            d2 = np.where(closer, d1, np.minimum(d2, d)); d1 = np.where(closer, d, d1)
    return (d2 - d1) * 0.5, X, Y

def ramp(h, stops):
    h = np.clip(h, 0, 1); out = np.zeros(h.shape + (3,), np.float32)
    for (a, ca), (b, cb) in zip(stops[:-1], stops[1:]):
        t = np.clip((h - a) / (b - a), 0, 1)[..., None]
        inside = ((h >= a) & (h <= b))[..., None]
        out = np.where(inside, np.array(ca) * (1 - t) + np.array(cb) * t, out)
    return out

def save_png(name, rgb, non_color=False):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    rgba = np.concatenate([np.clip(rgb, 0, 1), np.ones((h, w, 1), np.float32)], axis=2)
    img.pixels.foreach_set(rgba[::-1].astype(np.float32).ravel())   # Blender rows start at the bottom
    path = os.path.join(WORK, name + ".png")
    img.filepath_raw = path; img.file_format = "PNG"; img.save()
    if non_color: img.colorspace_settings.name = "Non-Color"
    img.pack()
    return img

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# ---------------------------------------------------------------- volcano textures (half 5.05 m:
# out to the coping ring's outer edge, r 5.0, so the ring carries the same crust)
LAVA_HALF, N = 5.05, 2048
coords = (np.arange(N) + 0.5) / N * 2 * LAVA_HALF - LAVA_HALF
X, Y = np.meshgrid(coords, coords)
R = np.hypot(X, Y); TH = np.arctan2(Y, X)
warp = (fbm(N, 6) - 0.5) * 1.6
arms = 5
phase = (TH * arms / (2 * math.pi)) - 1.9 * np.log(np.maximum(R, 0.25)) + warp
frac = np.abs(phase - np.round(phase))                       # 0 on a fissure
width = 0.05 + 0.035 * smooth(4.5, 1.0, R)                   # wider fissures near the core
fiss = np.exp(-(frac / width) ** 2)
# broken, ragged fissures: chop them with noise so they read as cracks, not painted stripes
chop = smooth(0.38, 0.62, fbm(N, 10, 4))
fiss *= 0.35 + 0.65 * chop
edges, _, _ = voronoi_edges(N, LAVA_HALF, 0.55)
web = np.exp(-(edges / 0.014) ** 2) * smooth(0.5, 0.75, fbm(N, 8, 3)) * 0.25   # fine crust cracks
heat_r = np.clip(1.15 - R / 4.6, 0, 1) ** 1.3                # hot centre, dull red rim
core = smooth(2.0, 1.05, R)                                  # white-hot pool at the monument foot
heat = np.clip(np.maximum(fiss, web) * (0.35 + 0.75 * heat_r) + core * 0.95, 0, 1)
FIRE = [(0.0, (0, 0, 0)), (0.18, (0.32, 0.01, 0.0)), (0.45, (0.95, 0.16, 0.01)),
        (0.72, (1.0, 0.45, 0.04)), (0.9, (1.0, 0.78, 0.25)), (1.0, (1.0, 0.95, 0.72))]
rock_emit = ramp(heat, FIRE)
grain = fbm(N, 24, 4)
basalt = np.stack([0.030 + 0.03 * grain, 0.031 + 0.03 * grain, 0.036 + 0.032 * grain], axis=2)
rock_base = np.where((heat > 0.2)[..., None], rock_emit * 0.6 + basalt * 0.4, basalt)
lava_heat = np.clip(0.38 + 0.45 * heat_r + 0.25 * (fbm(N, 12, 4) - 0.5) + core, 0, 1)
lava_emit = ramp(lava_heat, FIRE)
img_rock_base = save_png("volcano_crust_base", rock_base)
img_rock_emit = save_png("volcano_crust_glow", rock_emit)
img_lava = save_png("volcano_lava_glow", lava_emit)
del X, Y, R, TH, warp, phase, frac, fiss, chop, edges, web, heat, rock_base, lava_heat

# ---------------------------------------------------------------- Dallol floor for the salt slope
# After the client's Dallol photos (dallol_salt_texture.py): sulphur rimstone terraces holding green /
# teal pools, popcorn crust, ochre and rust; the floor carries its own light (pools lit from below,
# rim lips backlit). Ring-space texture: 8192 round x 512 down the slope, on ring UVs.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dallol_salt_texture import dallol
SALT_RIN, SALT_ROUT = 4.95, 6.42
d_col, d_emit, d_h, d_rough, (du, dv) = dallol(512, 8192, SALT_RIN, SALT_ROUT)
gr_, gu_ = np.gradient(d_h, dv, du)                           # per metre: rows = down the slope, cols = round
k = 0.01                                                     # relief ~1 cm
# tangent = +u (round the ring), bitangent = +UV v = up the slope (rows decreasing)
nx, ny, nz = -gu_ * k, gr_ * k, np.ones_like(d_h)
ln = np.sqrt(nx * nx + ny * ny + nz * nz)
img_salt = save_png("dallol_floor", d_col)
img_salt_e = save_png("dallol_floor_light", d_emit)
img_salt_n = save_png("dallol_floor_relief", np.stack([nx / ln, ny / ln, nz / ln], axis=2) * 0.5 + 0.5, non_color=True)
img_salt_r = save_png("dallol_floor_roughness", np.stack([np.ones_like(d_rough), d_rough, np.zeros_like(d_rough)], axis=2), non_color=True)
del d_col, d_emit, d_h, d_rough, gr_, gu_, nx, ny, nz, ln

# ---------------------------------------------------------------- water (tileable ripple maps)
# Real water is drawn by refraction: the glowing floor shows through and bends with the ripples.
# So the water needs ripple normal maps (moving, see "Water" below), not painted streaks.
# Periodic both ways: noise filtered in the frequency domain.
def tile_noise(n, su, sv, seed):
    rng = np.random.default_rng(seed)
    f = np.fft.fft2(rng.standard_normal((n, n)))
    fv, fu = np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n), indexing="ij")     # rows = v, cols = u
    f *= np.exp(-2 * (math.pi ** 2) * ((fu * su) ** 2 + (fv * sv) ** 2))
    x = np.real(np.fft.ifft2(f)); return (x - x.mean()) / x.std()
def ripple_normal(name, h, tilt):
    """Normal map of a height field; `tilt` = typical slope of the ripples (0.2 ~ 11 degrees)."""
    gv, gu = np.gradient(h)
    k = tilt / max(1e-9, float(np.sqrt((gu ** 2 + gv ** 2).mean())))
    nx, ny, nz = -gu * k, gv * k, np.ones_like(h)
    ln = np.sqrt(nx ** 2 + ny ** 2 + nz ** 2)
    return save_png(name, np.stack([nx / ln, ny / ln, nz / ln], axis=2).astype(np.float32) * 0.5 + 0.5, non_color=True)
FN = 1024
# Pool: calm water, round ripples of ~8 cm on a slow 25 cm swell (one tile = POOL_TILE m).
img_pool_n = ripple_normal("pool_water_ripples", tile_noise(FN, 14, 14, 5) + 0.8 * tile_noise(FN, 42, 42, 6) + 0.35 * tile_noise(FN, 5, 5, 8), 0.13)
# Overflow: a thin sheet running downhill: ripples drawn out along the flow (v), a little foam.
fa, fb, fc = tile_noise(FN, 11, 55, 15), tile_noise(FN, 5, 22, 16), tile_noise(FN, 60, 200, 17)
img_over_n = ripple_normal("overflow_water_ripples", fa + 0.5 * fb, 0.2)
foam = np.clip(np.exp(-(fa / 0.26) ** 2) * smooth(-0.3, 1.0, fc) + 0.5 * np.exp(-(fb / 0.2) ** 2) * smooth(0.2, 1.4, fc), 0, 1)
img_over_foam = save_png("overflow_water_foam", (foam[..., None] * np.array([0.85, 0.95, 1.0])).astype(np.float32))
del fa, fb, fc, foam

# ---------------------------------------------------------------- import
for ob in list(bpy.data.objects): bpy.data.objects.remove(ob)
bpy.ops.import_scene.gltf(filepath=SRC)

def top(ob):
    while ob.parent: ob = ob.parent
    return ob.name

def group(prefix):
    return [ob for ob in bpy.data.objects if top(ob).startswith(prefix) and ob.type == "MESH"]

# The two water sheets of the client's model ("26 - Water over lava": a film over the volcano pool,
# r 0 - 5; "27 - Overflow water": the same film running over the ring and down the salt slope,
# r 5 - 6.34) were opaque light blue and hid everything. They stay, as see-through running water:
# see "Flowing water" below.

def project_uv(objs, half):
    for ob in objs:
        if ob.data.users > 1: ob.data = ob.data.copy()
        me = ob.data
        while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
        uv = me.uv_layers.new(name="UVMap")
        mw = ob.matrix_world
        co = [mw @ v.co for v in me.vertices]
        vi = np.empty(len(me.loops), np.int64); me.loops.foreach_get("vertex_index", vi)
        u = np.array([(c.x - CX) / (2 * half) + 0.5 for c in co])
        v = np.array([(c.y - CY) / (2 * half) + 0.5 for c in co])
        uv.data.foreach_set("uv", np.stack([u[vi], v[vi]], axis=1).ravel())

def material(name, base=None, base_img=None, emit=None, emit_img=None, strength=1.0,
             rough=0.8, normal_img=None, metallic=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; p = nt.nodes["Principled BSDF"]
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metallic
    if base is not None: p.inputs["Base Color"].default_value = (*base, 1)
    if base_img is not None:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = base_img
        nt.links.new(t.outputs["Color"], p.inputs["Base Color"])
    if emit is not None: p.inputs["Emission Color"].default_value = (*emit, 1)
    if emit_img is not None:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = emit_img
        nt.links.new(t.outputs["Color"], p.inputs["Emission Color"])
    if emit is not None or emit_img is not None: p.inputs["Emission Strength"].default_value = strength
    if normal_img is not None:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = normal_img
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(t.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], p.inputs["Normal"])
    return m

def assign(objs, mat):
    for ob in objs:
        ob.data.materials.clear(); ob.data.materials.append(mat)

# Centre circle: volcano crust + lava.
# The coping ring between the volcano and the salt slope (r 4.73 - 5.0) is volcano crust too.
crust = group("28 - Volcano rock") + group("10 - Coping stones")
lava = group("29 - Volcano lava")
project_uv(crust + lava, LAVA_HALF)
assign(crust, material("Volcano crust", base_img=img_rock_base, emit_img=img_rock_emit, strength=3.0, rough=0.9))
assign(lava, material("Molten lava", base=(0.9, 0.3, 0.03), emit_img=img_lava, strength=1.3, rough=0.5))
assign(group("32 - Blue rim light"), material("White-hot core", base=(1, 0.8, 0.4), emit=(1.0, 0.72, 0.28), strength=6.0))
assign(group("31 - Volcano basalt blocks"), material("Basalt", base=(0.035, 0.036, 0.04), rough=0.85))

# Slope ring: Dallol floor on ring UVs (u round the ring, v up the slope). A face that straddles the
# u = 0 / 1 seam gets u + 1 on its low side; the texture repeats, so it stays continuous.
def ring_uv(objs):
    for ob in objs:
        if ob.data.users > 1: ob.data = ob.data.copy()
        me = ob.data
        while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
        uv = me.uv_layers.new(name="UVMap")
        mw = ob.matrix_world
        co = np.array([tuple(mw @ v.co) for v in me.vertices], np.float64)
        vu = (np.arctan2(co[:, 1] - CY, co[:, 0] - CX) / (2 * math.pi)) % 1.0
        vv = 1.0 - np.clip((np.hypot(co[:, 0] - CX, co[:, 1] - CY) - SALT_RIN) / (SALT_ROUT - SALT_RIN), 0, 1)
        vi = np.empty(len(me.loops), np.int64); me.loops.foreach_get("vertex_index", vi)
        lu = vu[vi].copy(); lv = vv[vi]
        for poly in me.polygons:
            a, b = poly.loop_start, poly.loop_start + poly.loop_total
            seg = lu[a:b]
            if seg.max() - seg.min() > 0.5: lu[a:b] = np.where(seg < 0.5, seg + 1.0, seg)
        uv.data.foreach_set("uv", np.stack([lu, lv], axis=1).ravel())

def dallol_material(name, strength):
    m = material(name, base_img=img_salt, emit_img=img_salt_e, strength=strength, rough=0.6, normal_img=img_salt_n)
    nt = m.node_tree; p = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = img_salt_r
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(t.outputs["Color"], sep.inputs["Color"]); nt.links.new(sep.outputs["Green"], p.inputs["Roughness"])
    return m

slope = group("24 - Sulphur spring crust") + group("25 - Sulphur spring pools")
ring_uv(slope)
floor = dallol_material("Dallol floor", 1.5)
assign(slope, floor)
# (The LED rings of the earlier version are gone: the floor carries its own light.)

# Water. Two parts of the client's model:
#   "26 - Water over lava"  the volcano pool (r 0 - 5, level with the coping ring's top): calm water
#   "27 - Overflow water"   from the ring's outer edge (r 5.0) down the diagonal salt slope to r 6.34
# Both are real see-through water (transmission, ior 1.33): what glows beneath shows through and is
# bent by the ripples. AquaFlow scrolls the textures of a material that carries "aquaflowFlow"
# [du, dv] (UV units per second, glTF UV space; the exporter flips v): the pool's ripples drift
# slowly, the overflow runs downhill at OVER_SPEED.
POOL_TILE = 1.5                                         # metres per ripple tile in the pool
OVER_TURNS, OVER_LEN, OVER_SPEED = 24, 1.4, 0.55        # tiles round the ring, metres per tile downhill, m/s
OVER_R0 = 5.0
def pool_uv(objs):
    for ob in objs:
        me = ob.data
        while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
        uv = me.uv_layers.new(name="UVMap")
        mw = ob.matrix_world
        co = np.array([tuple(mw @ v.co) for v in me.vertices], np.float64)
        vi = np.empty(len(me.loops), np.int64); me.loops.foreach_get("vertex_index", vi)
        uv.data.foreach_set("uv", np.stack([(co[vi, 0] - CX) / POOL_TILE, (co[vi, 1] - CY) / POOL_TILE], axis=1).ravel())
def overflow_uv(objs):
    for ob in objs:
        me = ob.data
        while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
        uv = me.uv_layers.new(name="UVMap")
        mw = ob.matrix_world
        co = np.array([tuple(mw @ v.co) for v in me.vertices], np.float64)
        vu = ((np.arctan2(co[:, 1] - CY, co[:, 0] - CX) / (2 * math.pi)) % 1.0) * OVER_TURNS
        vv = -(np.hypot(co[:, 0] - CX, co[:, 1] - CY) - OVER_R0) / OVER_LEN     # after the export's flip: grows downhill
        vi = np.empty(len(me.loops), np.int64); me.loops.foreach_get("vertex_index", vi)
        lu = vu[vi].copy(); lv = vv[vi]
        for poly in me.polygons:
            a, b = poly.loop_start, poly.loop_start + poly.loop_total
            seg = lu[a:b]
            if seg.max() - seg.min() > OVER_TURNS / 2: lu[a:b] = np.where(seg < OVER_TURNS / 2, seg + OVER_TURNS, seg)
        uv.data.foreach_set("uv", np.stack([lu, lv], axis=1).ravel())

# The client's sheets are far denser than smooth water needs (~220,000 vertices, 13 MB) and are
# replaced by clean polar grids with exact edges: the pool a flat ring (its middle is under the
# plinth), the overflow following the client's sheet (height from its nearest vertex), so the two
# meet in one circle at r 5.0 and the GLB stays under AquaFlow's 60 MB model limit.
from mathutils import kdtree
def world_points(objs):
    pts = []
    for ob in objs:
        mw = ob.matrix_world
        pts.extend(tuple(mw @ v.co) for v in ob.data.vertices)
    return np.array(pts, np.float64)
def polar_grid(name, radii, seg, height):
    """A ring of quads: radii (list, inner to outer) x seg steps round the centre; height(x, y) -> z."""
    verts, faces = [], []
    for r in radii:
        for k in range(seg):
            a = 2 * math.pi * k / seg
            x, y = CX + r * math.cos(a), CY + r * math.sin(a)
            verts.append((x, y, height(x, y)))
    for j in range(len(radii) - 1):
        for k in range(seg):
            k2 = (k + 1) % seg
            faces.append((j * seg + k, (j + 1) * seg + k, (j + 1) * seg + k2, j * seg + k2))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    for poly in me.polygons: poly.use_smooth = True
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    return ob
old_pool, old_over = group("26 - Water over lava"), group("27 - Overflow water")
pool_pts, over_pts = world_points(old_pool), world_points(old_over)
LIFT = 0.004                                              # clear of the coping top and the crust (no z-fight)
pool_z = float(pool_pts[:, 2].max()) + LIFT
tree = kdtree.KDTree(len(over_pts))
for i, q in enumerate(over_pts): tree.insert((q[0], q[1], 0.0), i)
tree.balance()
def over_z(x, y):
    return float(over_pts[tree.find((x, y, 0.0))[1], 2]) + LIFT
r_out = float(np.hypot(over_pts[:, 0] - CX, over_pts[:, 1] - CY).max())
for prefix in ("26 - Water over lava", "27 - Overflow water"):
    for ob in [o for o in bpy.data.objects if top(o).startswith(prefix)]:
        bpy.data.objects.remove(ob, do_unlink=True)
pool_w = [polar_grid("Volcano pool water", list(np.linspace(0.9, OVER_R0, 15)), 180, lambda x, y: pool_z)]
over_radii = list(np.linspace(OVER_R0, r_out, 30))
over_ob = polar_grid("Overflow water sheet", over_radii, 720, over_z)
# The first ring is the pool's edge itself: the water leaves the pool there.
for k in range(720): over_ob.data.vertices[k].co.z = pool_z
over_w = [over_ob]
print("WATER VERTS", sum(len(ob.data.vertices) for ob in pool_w + over_w), "pool level", round(pool_z, 3), "overflow to r", round(r_out, 3))
pool_uv(pool_w); overflow_uv(over_w)

def water_material(name, normal_img, flow, emit_img=None, strength=0.0):
    m = material(name, base=(0.80, 0.95, 0.97), rough=0.04, normal_img=normal_img, emit_img=emit_img, strength=strength)
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Transmission Weight"].default_value = 1.0
    p.inputs["IOR"].default_value = 1.33
    m["aquaflowFlow"] = [float(flow[0]), float(flow[1])]
    return m
assign(pool_w, water_material("Pool water", img_pool_n, (0.014, 0.009)))                       # ~2.5 cm/s drift
assign(over_w, water_material("Overflow water", img_over_n, (0.0, OVER_SPEED / OVER_LEN), emit_img=img_over_foam, strength=0.6))
# Depth of the water for the refraction (KHR_materials_volume; written into the GLB after the export).
WATER_VOLUME = {"Pool water": 0.14, "Overflow water": 0.09}

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_image_format="JPEG",
                          export_jpeg_quality=88, export_cameras=False, export_lights=False,
                          export_yup=True, export_apply=False, export_extras=True)
print("EXPORTED", OUT, os.path.getsize(OUT))

# The Blender exporter writes transmission and ior, but a volume only from its own node group:
# add the water's thickness and tint to the GLB's JSON directly.
import json, struct
with open(OUT, "rb") as fh: blob = fh.read()
jlen = struct.unpack_from("<I", blob, 12)[0]
doc = json.loads(blob[20:20 + jlen].decode("utf-8"))
for m in doc.get("materials", []):
    if m.get("name") in WATER_VOLUME:
        assert "KHR_materials_transmission" in m.get("extensions", {}), m
        m["extensions"]["KHR_materials_volume"] = {"thicknessFactor": WATER_VOLUME[m["name"]],
            "attenuationColor": [0.72, 0.93, 0.90], "attenuationDistance": 2.0}
        print("WATER MATERIAL", json.dumps(m))
doc["extensionsUsed"] = sorted(set(doc.get("extensionsUsed", [])) | {"KHR_materials_volume"})
body = json.dumps(doc, separators=(",", ":")).encode("utf-8")
body += b" " * (-len(body) % 4)
rest = blob[20 + jlen:]
with open(OUT, "wb") as fh:
    fh.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(body) + len(rest)))
    fh.write(struct.pack("<II", len(body), 0x4E4F534A)); fh.write(body); fh.write(rest)
print("FINAL", OUT, os.path.getsize(OUT))
