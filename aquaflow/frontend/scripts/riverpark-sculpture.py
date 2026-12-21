# River Park sculpture: a stem with three stone bowls, water spilling over every rim.
# Written as FBX with separate pictures (colour + normal map), the way a model comes from another program,
# so it goes into AquaFlow through the model importer.
#   blender -b --factory-startup --python riverpark-sculpture.py -- <plan.json> <out dir>
# Model z = 0 is the stem's foot, 0.8 m under the lake's water: place it at y = -0.8.
import bpy, sys, json, math, os
import numpy as np
plan_path, out_dir = sys.argv[sys.argv.index("--") + 1:][:2]
P = json.load(open(plan_path)); SC = P["SCULPTURE"]; FOOT = 0.8
bpy.ops.wm.read_factory_settings(use_empty=True); col = bpy.context.scene.collection
os.makedirs(out_dir, exist_ok=True)

# ── pictures: travertine colour and a normal map from the same height field ────────────────
rng = np.random.default_rng(5); N = 1024
def octave(n, k):
    g = rng.random((k, k)); y = np.linspace(0, k - 1, n, endpoint=False); i = y.astype(int); f = y - i; f = f * f * (3 - 2 * f); j = (i + 1) % k
    a = g[i][:, i] * (1 - f)[None, :] + g[i][:, j] * f[None, :]; b = g[j][:, i] * (1 - f)[None, :] + g[j][:, j] * f[None, :]
    return a * (1 - f)[:, None] + b * f[:, None]
h = sum(octave(N, k) / (i + 1) ** 1.1 for i, k in enumerate((4, 8, 16, 32, 64, 128, 256)))
h = (h - h.min()) / (h.max() - h.min())
band = 0.5 + 0.5 * np.sin(np.linspace(0, 1, N)[:, None] * 60 + h * 9)                            # travertine layers
pores = (octave(N, 300) > 0.86).astype(float) * 0.5
hh = h * 0.6 + band * 0.3 - pores
col_ = np.stack([0.60 + 0.16 * hh, 0.52 + 0.14 * hh, 0.40 + 0.11 * hh], -1); col_ *= (1 - 0.35 * pores)[..., None]
gy, gx = np.gradient(hh); nrm = np.stack([-gx * 18, -gy * 18, np.ones_like(hh)], -1); nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
def save(name, rgb):
    img = bpy.data.images.new(name, N, N, alpha=False); px = np.concatenate([np.clip(rgb, 0, 1), np.ones((N, N, 1))], -1).astype(np.float32)
    img.pixels.foreach_set(px.ravel()); img.filepath_raw = os.path.join(out_dir, name + ".png"); img.file_format = "PNG"; img.save(); return img
img_c = save("sculpture_travertine", col_); img_n = save("sculpture_travertine_normal", nrm * 0.5 + 0.5); img_n.colorspace_settings.name = "Non-Color"

m = bpy.data.materials.new("sculpture stone"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = 0.55
tc = nt.nodes.new("ShaderNodeTexImage"); tc.image = img_c; nt.links.new(tc.outputs["Color"], b.inputs["Base Color"])
tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = img_n; nm = nt.nodes.new("ShaderNodeNormalMap"); nt.links.new(tn.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])

# ── shapes turned on a lathe: profile (r, z) round the z axis, UVs by angle and length ─────
def lathe(name, prof, seg=72):
    v, f, uv = [], [], []; n = len(prof); L = [0.0]
    for i in range(1, n): L.append(L[-1] + math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]))
    for s in range(seg + 1):
        a = 2 * math.pi * s / seg
        for (r, z) in prof: v.append((r * math.cos(a), r * math.sin(a), z))
    for s in range(seg):
        for i in range(n - 1): f.append((s * n + i, (s + 1) * n + i, (s + 1) * n + i + 1, s * n + i + 1))
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.materials.append(m)
    lay = me.uv_layers.new(name="UVMap")
    for p in me.polygons:
        p.use_smooth = True
        for li in p.loop_indices:
            vi = me.loops[li].vertex_index; s, i = divmod(vi, n); lay.data[li].uv = (s / seg * 3.0, L[i] / 1.6)
    me.update(); o = bpy.data.objects.new(name, me); col.objects.link(o); return o

top = SC["spout"] + FOOT
lathe("stem", [(0.0, 0.0), (0.62, 0.0), (0.62, 0.22), (0.42, 0.34), (0.34, 0.9), (0.27, top - 0.35), (0.21, top - 0.12), (0.12, top), (0.0, top + 0.02)])
for bw in SC["bowls"]:
    r, H = bw["r"], bw["h"] + FOOT
    lathe(f"bowl {r}", [(0.3, H - 0.27), (r * 0.6, H - 0.21), (r - 0.09, H - 0.05), (r - 0.05, H + 0.01), (r - 0.02, H + 0.02), (r, H),
                        (r - 0.012, H - 0.06), (r * 0.86, H - 0.2), (r * 0.56, H - 0.38), (0.3, H - 0.5 - 0.1 * r)])

for o in col.objects: o.select_set(True)
bpy.context.view_layer.objects.active = col.objects[0]; bpy.ops.object.join(); bpy.context.object.name = "Tiered bowls"
fbx = os.path.join(out_dir, "tiered_bowls.fbx")
bpy.ops.export_scene.fbx(filepath=fbx, use_selection=True, path_mode="STRIP", embed_textures=False, axis_forward="-Z", axis_up="Y", apply_unit_scale=True)
print("sculpture ->", fbx)
