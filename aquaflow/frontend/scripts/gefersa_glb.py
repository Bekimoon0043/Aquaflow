"""A small GLB writer (glTF 2.0) for large meshes with own vertex attributes, PBR materials, pictures and GPU instances."""
import json, struct
import numpy as np

CT = {np.dtype("f4"): 5126, np.dtype("u4"): 5125, np.dtype("u1"): 5121}
KIND = {1: "SCALAR", 2: "VEC2", 3: "VEC3", 4: "VEC4"}


class Glb:
    def __init__(s):
        s.j = dict(asset=dict(version="2.0", generator="AquaFlow Gefersa"), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], materials=[], textures=[], images=[],
                   samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)]); s.b = []; s.n = 0; s.pic = {}; s.tris = 0
    def view(s, data, target=None):
        pad = -len(data) % 4; s.b.append(data + b"\0" * pad); v = dict(buffer=0, byteOffset=s.n, byteLength=len(data)); s.n += len(data) + pad
        if target: v["target"] = target
        s.j["bufferViews"].append(v); return len(s.j["bufferViews"]) - 1
    def acc(s, a, target=None, norm=False, box=False):
        a = np.ascontiguousarray(a); n = 1 if a.ndim == 1 else a.shape[1]; c = dict(bufferView=s.view(a.tobytes(), target), componentType=CT[a.dtype], count=len(a), type=KIND[n])
        if norm: c["normalized"] = True
        if box: c["min"], c["max"] = np.atleast_1d(a.min(0)).tolist(), np.atleast_1d(a.max(0)).tolist()
        s.j["accessors"].append(c); return len(s.j["accessors"]) - 1
    def picture(s, path):
        if path not in s.pic:
            d = open(path, "rb").read(); s.j["images"].append(dict(bufferView=s.view(d), mimeType="image/png" if d[:4] == b"\x89PNG" else "image/jpeg", name=path.replace("\\", "/").split("/")[-1].rsplit(".", 1)[0]))
            s.j["textures"].append(dict(sampler=0, source=len(s.j["images"]) - 1)); s.pic[path] = len(s.j["textures"]) - 1
        return dict(index=s.pic[path])
    def material(s, name, color=(1, 1, 1), rough=0.8, tex=None, extras=None, alpha=None, cut=False, normal=1.0, double=False):
        """tex: (colour, normal, orm) paths, any of them None. color: linear."""
        p = dict(baseColorFactor=[*map(float, color), 1.0 if alpha is None else alpha], metallicFactor=0.0, roughnessFactor=rough); m = dict(name=name, pbrMetallicRoughness=p)
        if tex:
            if tex[0]: p["baseColorTexture"] = s.picture(tex[0])
            if len(tex) > 1 and tex[1]: m["normalTexture"] = dict(s.picture(tex[1]), scale=normal)
            if len(tex) > 2 and tex[2]: p["metallicRoughnessTexture"] = s.picture(tex[2]); p["roughnessFactor"] = 1.0 if rough is None else rough; m["occlusionTexture"] = s.picture(tex[2])
        if alpha is not None: m["alphaMode"] = "BLEND"
        if cut: m["alphaMode"] = "MASK"; m["alphaCutoff"] = 0.45
        if double or cut: m["doubleSided"] = True
        if extras: m["extras"] = extras
        s.j["materials"].append(m); return len(s.j["materials"]) - 1
    def mesh(s, name, pos, idx, mat, normal=None, uv=None, color=None, **own):
        """own: _WET=..., _FLOW=..., _FOAM=... float arrays. color: 0..1 linear rgb."""
        A = dict(POSITION=s.acc(pos.astype("f4"), 34962, box=True))
        if normal is not None: A["NORMAL"] = s.acc(normal.astype("f4"), 34962)
        if uv is not None: A["TEXCOORD_0"] = s.acc(uv.astype("f4"), 34962)
        if color is not None: A["COLOR_0"] = s.acc(np.concatenate([np.clip(color * 255 + 0.5, 0, 255), np.full((len(color), 1), 255)], 1).astype("u1"), 34962, norm=True)
        for k, a in own.items(): A[k] = s.acc(a.astype("f4"), 34962)
        s.j["meshes"].append(dict(name=name, primitives=[dict(attributes=A, indices=s.acc(idx.astype("u4").ravel(), 34963), material=mat)])); s.last = idx.size // 3; return len(s.j["meshes"]) - 1
    def node(s, name, mesh, inst=None):
        """inst: (translation n x 3, quaternion n x 4 xyzw, scale n x 3) for GPU instances."""
        n = dict(name=name, mesh=mesh)
        prim = s.j["meshes"][mesh]["primitives"][0]; t = s.j["accessors"][prim["indices"]]["count"] // 3
        if inst is not None:
            T, Q, S = inst; n["extensions"] = dict(EXT_mesh_gpu_instancing=dict(attributes=dict(TRANSLATION=s.acc(T.astype("f4")), ROTATION=s.acc(Q.astype("f4")), SCALE=s.acc(S.astype("f4")))))
            s.j["extensionsUsed"] = s.j["extensionsRequired"] = ["EXT_mesh_gpu_instancing"]; t *= len(T)
        s.tris += t; s.j["nodes"].append(n); s.j["scenes"][0]["nodes"].append(len(s.j["nodes"]) - 1)
    def save(s, path):
        s.j["buffers"] = [dict(byteLength=s.n)]; j = {k: v for k, v in s.j.items() if v != []}; js = json.dumps(j, separators=(",", ":")).encode(); js += b" " * (-len(js) % 4)
        with open(path, "wb") as f:
            f.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(js) + 8 + s.n)); f.write(struct.pack("<I4s", len(js), b"JSON") + js + struct.pack("<I4s", s.n, b"BIN\0"))
            for b in s.b: f.write(b)
        return 28 + len(js) + s.n
