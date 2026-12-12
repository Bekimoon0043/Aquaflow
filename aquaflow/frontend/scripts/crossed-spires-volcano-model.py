# Crossed Spires Roundabout -> volcano + Afar salt version of the GLB.
#   blender --background --factory-startup --python crossed-spires-volcano-model.py -- <in.glb> <out.glb> <work dir>
#
# Centre circle (r < 4.8 m round the monument): the client's volcano video - dark basalt crust
# with glowing spiral fissures, a white-hot core at the monument foot, lava glowing in the cracks.
# Slope ring (r 5.0 -> 6.35 m, falling 0.63 -> 0.16 m): Afar salt flat - white polygon crust with
# raised ridges, a little yellow / ochre / brine staining, relief normal map, soft self-light.
# Two warm-white LED rings light the slope at night (top edge under the coping, foot at the edging).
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
    n = rgb.shape[0]
    img = bpy.data.images.new(name, n, n, alpha=False)
    rgba = np.concatenate([np.clip(rgb, 0, 1), np.ones((n, n, 1), np.float32)], axis=2)
    img.pixels.foreach_set(rgba[::-1].astype(np.float32).ravel())   # Blender rows start at the bottom
    path = os.path.join(WORK, name + ".png")
    img.filepath_raw = path; img.file_format = "PNG"; img.save()
    if non_color: img.colorspace_settings.name = "Non-Color"
    img.pack()
    return img

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# ---------------------------------------------------------------- volcano textures (half 4.9 m)
LAVA_HALF, N = 4.9, 2048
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

# ---------------------------------------------------------------- Afar salt texture (half 6.45 m)
SALT_HALF = 6.45
edges, SX, SY = voronoi_edges(N, SALT_HALF, 0.42)
ridge = np.exp(-(edges / 0.022) ** 2)
fine_e, _, _ = voronoi_edges(N, SALT_HALF, 0.11)
fine = np.exp(-(fine_e / 0.008) ** 2) * 0.35
g1 = fbm(N, 40, 3); g2 = fbm(N, 5, 5); g3 = fbm(N, 7, 5); g4 = fbm(N, 9, 4)
white = np.array([0.76, 0.75, 0.71]); ridge_c = np.array([0.985, 0.98, 0.96])
salt = white[None, None] * (0.93 + 0.1 * g1[..., None])
yellow = smooth(0.62, 0.74, g2)[..., None] * 0.75             # sulphur-yellow staining (Dallol hint)
ochre = smooth(0.68, 0.80, g3)[..., None] * 0.6
brine = smooth(0.72, 0.80, g4)[..., None] * 0.7               # shallow turquoise brine patches
salt = salt * (1 - yellow) + np.array([0.93, 0.83, 0.42]) * yellow
salt = salt * (1 - ochre) + np.array([0.78, 0.52, 0.27]) * ochre
salt = salt * (1 - brine) + np.array([0.62, 0.84, 0.80]) * brine
rmask = np.maximum(ridge, fine)[..., None]
salt = salt * (1 - rmask * 0.8) + ridge_c * rmask * 0.8
height = ridge * 1.0 + fine * 0.4 + g1 * 0.15 - brine[..., 0] * 0.3
px = 2 * SALT_HALF / N
gy_, gx_ = np.gradient(height, px)
k = 0.02                                                     # ridge height ~2 cm
nx, ny, nz = -gx_ * k, gy_ * k, np.ones_like(height)         # image rows run -Y
ln = np.sqrt(nx * nx + ny * ny + nz * nz)
normal = np.stack([nx / ln, ny / ln, nz / ln], axis=2) * 0.5 + 0.5
img_salt = save_png("afar_salt_crust", salt)
img_salt_n = save_png("afar_salt_relief", normal, non_color=True)
del edges, SX, SY, ridge, fine_e, fine, height, normal

# ---------------------------------------------------------------- import
for ob in list(bpy.data.objects): bpy.data.objects.remove(ob)
bpy.ops.import_scene.gltf(filepath=SRC)

def top(ob):
    while ob.parent: ob = ob.parent
    return ob.name

def group(prefix):
    return [ob for ob in bpy.data.objects if top(ob).startswith(prefix) and ob.type == "MESH"]

# Remove the opaque water sheets.
for prefix in ("26 - Water over lava", "27 - Overflow water"):
    for ob in [o for o in bpy.data.objects if top(o).startswith(prefix)]:
        bpy.data.objects.remove(ob, do_unlink=True)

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
crust = group("28 - Volcano rock")
lava = group("29 - Volcano lava")
project_uv(crust + lava, LAVA_HALF)
assign(crust, material("Volcano crust", base_img=img_rock_base, emit_img=img_rock_emit, strength=3.0, rough=0.9))
assign(lava, material("Molten lava", base=(0.9, 0.3, 0.03), emit_img=img_lava, strength=1.3, rough=0.5))
assign(group("32 - Blue rim light"), material("White-hot core", base=(1, 0.8, 0.4), emit=(1.0, 0.72, 0.28), strength=6.0))
assign(group("31 - Volcano basalt blocks"), material("Basalt", base=(0.035, 0.036, 0.04), rough=0.85))

# Slope ring: Afar salt.
slope = group("24 - Sulphur spring crust") + group("25 - Sulphur spring pools")
project_uv(slope, SALT_HALF)
assign(group("24 - Sulphur spring crust"), material("Afar salt crust", base_img=img_salt, emit_img=img_salt,
       strength=0.14, rough=0.75, normal_img=img_salt_n))
assign(group("25 - Sulphur spring pools"), material("Afar salt brine", base_img=img_salt, emit_img=img_salt,
       strength=0.12, rough=0.25, normal_img=img_salt_n))

# LED rings on the slope (warm white, self-lit).
led = material("LED strip warm white", base=(1, 0.93, 0.8), emit=(1.0, 0.86, 0.62), strength=8.0, rough=0.3)
for name, r, z in (("33 - Salt slope LED top", 5.05, 0.645), ("34 - Salt slope LED foot", 6.31, 0.20)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=0.022, major_segments=360, minor_segments=6,
                                     location=(CX, CY, z))
    ob = bpy.context.active_object; ob.name = name
    ob.data.materials.append(led)

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_image_format="JPEG",
                          export_jpeg_quality=88, export_cameras=False, export_lights=False,
                          export_yup=True, export_apply=False)
print("EXPORTED", OUT, os.path.getsize(OUT))
