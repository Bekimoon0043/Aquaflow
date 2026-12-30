# blender -b --factory-startup --python gefersa_decimate.py -- <in.npz> <out.npz>
# in: v_<name>, f_<name>, r_<name> (share of the triangles to keep); out: v_, f_ of the lighter meshes.
import bpy, sys, numpy as np
src, out = sys.argv[sys.argv.index("--") + 1:][:2]; z = np.load(src); res = {}
bpy.ops.wm.read_factory_settings(use_empty=True)
for k in [n[2:] for n in z.files if n.startswith("v_")]:
    v, f, r = z["v_" + k], z["f_" + k], float(z["r_" + k]); me = bpy.data.meshes.new(k)
    me.vertices.add(len(v)); me.vertices.foreach_set("co", v.astype("f").ravel()); me.loops.add(f.size); me.loops.foreach_set("vertex_index", f.astype("i").ravel())
    me.polygons.add(len(f)); me.polygons.foreach_set("loop_start", np.arange(0, f.size, 3, dtype="i")); me.update(calc_edges=True)
    o = bpy.data.objects.new(k, me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new("d", "DECIMATE"); m.ratio = r; m.use_collapse_triangulate = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles()
    a = np.empty(len(e.vertices) * 3, "f"); e.vertices.foreach_get("co", a); t = np.empty(len(e.loop_triangles) * 3, "i"); e.loop_triangles.foreach_get("vertices", t)
    res["v_" + k], res["f_" + k] = a.reshape(-1, 3), t.reshape(-1, 3); print("decimate", k, len(f), "->", len(t) // 3, flush=True); bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
np.savez(out, **res)
