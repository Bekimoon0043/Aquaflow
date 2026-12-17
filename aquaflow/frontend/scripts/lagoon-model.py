# Lagoon site model for AquaFlow: plaza, pool rims, colonnade, street lamps.
#   blender -b --factory-startup --python lagoon-model.py -- <plan.json> <out.glb>
# plan.json comes from lagoon-plan.mjs --write. Blender is z-up: plan (x, y) -> Blender (x, -y).
import bpy, bmesh, sys, json, math, random
from mathutils import Vector
plan_path, out = sys.argv[sys.argv.index("--") + 1:][:2]
P = json.load(open(plan_path)); random.seed(11)
bpy.ops.wm.read_factory_settings(use_empty=True); col = bpy.context.scene.collection

def mat(name, rgb, rough=0.7, emis=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough
    if emis: b.inputs["Emission Color"].default_value = (*emis, 1); b.inputs["Emission Strength"].default_value = 1.0
    return m
M = dict(paving=mat("paving", (.21, .20, .19), .6), band=mat("concrete band", (.62, .60, .57), .6), grass=mat("grass", (.045, .085, .022), 1),
         rim=mat("stone rim", (.40, .38, .35), .45), wall=mat("concrete pool wall", (.05, .06, .065), .5), white=mat("concrete white", (.66, .63, .58), .65),
         steel=mat("lamp steel", (.08, .08, .085), .4), lens=mat("lamp lens", (.9, .9, .9), .3, (9, 8.3, 7)))

def mesh(name, verts, faces, m, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.materials.append(m); me.update(); o = bpy.data.objects.new(name, me); col.objects.link(o)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    return o
def fill(name, rings, z, m):
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "2D"; cu.fill_mode = "BOTH"
    for r in rings:
        s = cu.splines.new("POLY"); s.points.add(len(r) - 1); s.use_cyclic_u = True
        for p, q in zip(s.points, r): p.co = (q[0], q[1], 0, 1)
    o = bpy.data.objects.new(name, cu); col.objects.link(o); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    for v in me.vertices: v.co.z = z
    me.materials.clear(); me.materials.append(m); n = bpy.data.objects.new(name, me); col.objects.link(n); return n
circle = lambda r, n=160: [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)]
pools = {k: [(p["x"], -p["y"]) for p in v] for k, v in P["POOLS"].items()}

def offset(r, d):
    n = len(r); a = sum(r[i][0] * r[(i + 1) % n][1] - r[(i + 1) % n][0] * r[i][1] for i in range(n)); s = 1 if a > 0 else -1; o = []
    for i in range(n):
        p, q, w = Vector(r[i - 1]), Vector(r[i]), Vector(r[(i + 1) % n]); e = (q - p).normalized() + (w - q).normalized()
        e = e.normalized() if e.length > 1e-6 else (w - q).normalized(); o.append((q.x + e.y * d * s, q.y - e.x * d * s))
    return o
RIM = .38; G = .12; T = .24
fill("plaza", [circle(P["BAND"][0])] + [offset(r, RIM - .02) for r in pools.values()], G, M["paving"])
fill("band", [circle(P["BAND"][1]), circle(P["BAND"][0])], G + .012, M["band"])
fill("plaza edge", [circle(P["PLAZA_R"]), circle(P["BAND"][1])], G, M["paving"])
fill("lawn", [circle(420, 96), circle(P["PLAZA_R"])], G - .05, M["grass"])
for k, r in pools.items():
    n = len(r); o = offset(r, RIM); v = [(*p, -.5) for p in r] + [(*p, T) for p in r] + [(*p, T) for p in o] + [(*p, 0) for p in o]
    quad = lambda a, b: [(a * n + i, a * n + (i + 1) % n, b * n + (i + 1) % n, b * n + i) for i in range(n)]
    mesh("wall " + k, v, quad(0, 1), M["wall"]); mesh("rim " + k, v, quad(1, 2) + quad(2, 3), M["rim"])

# colonnade: an arc slab with a deeper middle, on pairs of columns that widen upwards
C = P["COLONNADE"]; A = lambda d: math.radians(d); N = 124
def inner(d): k = max(0, 1 - abs((d + 90) / C["bulgeHalf"])); return C["inner"] - C["bulge"] * math.sqrt(1 - (1 - k) ** 2)
def ztop(d): return C["top"] + (.28 if abs(d + 90) < C["bulgeHalf"] else 0)
deg = sorted([C["from"] + (C["to"] - C["from"]) * i / N for i in range(N + 1)] + [-90 - C["bulgeHalf"] - .01, -90 - C["bulgeHalf"] + .01, -90 + C["bulgeHalf"] - .01, -90 + C["bulgeHalf"] + .01]); v, f = [], []
pt = lambda r, d, z: (r * math.cos(A(d)), -r * math.sin(A(d)), z)
for d in deg: v += [pt(inner(d), d, C["under"]), pt(inner(d), d, ztop(d)), pt(C["outer"], d, ztop(d)), pt(C["outer"], d, C["under"])]
for i in range(len(deg) - 1):
    for j in range(4): f.append((i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j))
e = len(v) - 4; f += [(0, 1, 2, 3), (e, e + 1, e + 2, e + 3)]; mesh("roof", v, f, M["white"])
v, f = [], []                                            # a shadow-gap line under the slab
for i in range(C["columns"]):
    d = C["from"] + 2.2 + (C["to"] - C["from"] - 4.4) * i / (C["columns"] - 1)
    for r in (inner(d) + .62, C["outer"] - .42):
        c = Vector((r * math.cos(A(d)), -r * math.sin(A(d)))); u = Vector((math.cos(A(d)), -math.sin(A(d)))); w = Vector((-u.y, u.x))
        for z, hw, hd in ((G, .17, .17), (3.6, .40, .27), (3.6, .52, .34), (C["under"] + .01, .52, .34)):
            v += [(*(c + w * (a * hw) + u * (b * hd)), z) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        b = len(v) - 16
        for k in range(3):
            for j in range(4): f.append((b + k * 4 + j, b + k * 4 + (j + 1) % 4, b + k * 4 + 4 + (j + 1) % 4, b + k * 4 + 4 + j))
mesh("columns", v, f, M["white"])

# street lamps round the plaza
for i in range(9):
    a = math.radians(20 + i * 40); x, y = 34 * math.cos(a), 34 * math.sin(a)
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=.06, depth=5.2, location=(x, y, 2.7)); bpy.context.object.data.materials.append(M["steel"])
    for s in (-.45, 0, .45):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=.13, location=(x - s * math.sin(a), y + s * math.cos(a), 5.3)); bpy.context.object.data.materials.append(M["lens"])

for o in list(col.objects): o.select_set(o.type == "MESH")
bpy.context.view_layer.objects.active = next(o for o in col.objects if o.type == "MESH"); bpy.ops.object.join()
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True, export_apply=True)
print("model ->", out)
