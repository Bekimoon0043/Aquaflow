"""python gefersa_clear.py <glb folder> <file.aquapkg>: how near the film camera comes to anything solid (or the water), shot by shot."""
import sys, json, struct, zipfile, glob, os
import numpy as np
D = {5126: "f4", 5125: "u4", 5121: "u1"}; C = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def parts(p):
    b = open(p, "rb").read(); n = struct.unpack("<I", b[12:16])[0]; j = json.loads(b[20:20 + n]); o = 28 + n
    def acc(i): a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]; return np.frombuffer(b, D[a["componentType"]], a["count"] * C[a["type"]], o + v.get("byteOffset", 0)).reshape(a["count"], -1)
    for nd in j["nodes"]:
        pr = j["meshes"][nd["mesh"]]["primitives"][0]; v = acc(pr["attributes"]["POSITION"]).astype(float); f = acc(pr["indices"]).reshape(-1, 3); g = nd.get("extensions", {}).get("EXT_mesh_gpu_instancing"); yield nd["name"], v, f, tuple(acc(g["attributes"][k]).astype(float) for k in ("TRANSLATION", "ROTATION", "SCALE")) if g else None


def tri_dist(p, T):
    """Distance from a point to triangles (n x 3 x 3)."""
    a, b, c = T[:, 0], T[:, 1], T[:, 2]; n = np.cross(b - a, c - a); l = np.linalg.norm(n, axis=1); n = n / np.maximum(l, 1e-12)[:, None]; h = np.sum((p - a) * n, 1); q = p - h[:, None] * n
    inside = (l > 1e-12) & np.all([np.sum(np.cross(y - x, q - x) * n, 1) >= 0 for x, y in ((a, b), (b, c), (c, a))], 0)
    seg = lambda x, y: np.linalg.norm(p - x - np.clip(np.sum((p - x) * (y - x), 1) / np.maximum(np.sum((y - x) ** 2, 1), 1e-12), 0, 1)[:, None] * (y - x), axis=1)
    return np.where(inside, np.abs(h), np.min([seg(a, b), seg(b, c), seg(c, a)], 0))


def main():
    keys = json.loads(zipfile.ZipFile(sys.argv[2]).read("project.aqua"))["render"]["cameraTrack"]["keys"]; P = []; W = []; name = ""
    for a, b in zip(keys, keys[1:] + keys[-1:]):
        name = a.get("label", name); m = 1 if a["ease"] == "cut" else 6; A, B = (np.array([k["position"][c] for c in "xyz"]) for k in (a, b))
        for k in range(m): P.append(A + (B - A) * k / m); W.append((name, a["t"] + (b["t"] - a["t"]) * k / m))
    P = np.array(P); best = np.full(len(P), 9.0); what = [""] * len(P); R = 1.2
    for path in sorted(glob.glob(f"{sys.argv[1]}/*.glb")):
        for nm, v, f, inst in parts(path):
            if inst: r = np.linalg.norm(v, axis=1).max(); t, q, s = inst; near = np.array([np.min(np.linalg.norm(P - x, axis=1)) < r * k.max() + R for x, k in zip(t, s)]) if len(t) else []; todo = [(t[i], q[i], s[i]) for i in np.nonzero(near)[0]]
            else: todo = [None]
            for I in todo:
                w = v
                if I: a = 2 * np.arctan2(I[1][1], I[1][3]); w = v * I[2]; w = np.column_stack([w[:, 0] * np.cos(a) + w[:, 2] * np.sin(a), w[:, 1], -w[:, 0] * np.sin(a) + w[:, 2] * np.cos(a)]) + I[0]
                T = w[f]; lo, hi = T.min(1) - R, T.max(1) + R; keep = np.all((hi > P.min(0)) & (lo < P.max(0)), 1); T, lo, hi = T[keep], lo[keep], hi[keep]
                if not len(T): continue
                for i in np.nonzero(np.all((P > lo.min(0)) & (P < hi.max(0)), 1))[0]:
                    k = np.all((P[i] > lo) & (P[i] < hi), 1)
                    if k.any():
                        d = tri_dist(P[i], T[k]).min()
                        if d < best[i]: best[i] = d; what[i] = nm
    for n in dict.fromkeys(x[0] for x in W):
        i = min((k for k in range(len(P)) if W[k][0] == n), key=lambda k: best[k]); print(f"{n:42s} nearest {best[i]:.2f} m at {W[i][1]:6.2f} s: {what[i]}")


if __name__ == "__main__": main()
