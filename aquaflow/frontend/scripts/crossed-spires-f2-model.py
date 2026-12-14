# Crossed Spires Roundabout "f2" -> GLB with the volcano model's textures.
#   python -I crossed-spires-f2-model.py <volcano.glb> <f2.obj> <out.glb>
#
# The client's f2 OBJ (Rhino export, no object names) is the roundabout of the volcano GLB plus six
# boxes round it: "Concrete paving" blocks 2.0 x 1.17 x 0.66 m on a circle of r 9.46 m, one every
# 60 degrees, each on a low "Default" base. Everything else in f2 already exists, textured, in
# <volcano.glb> (made by crossed-spires-volcano-model.py), so the result is that GLB, byte for byte,
# with the six boxes added.
# The boxes keep their own material from the f2 MTL: "Concrete paving" (Kd, map_Kd, map_Bump) on the
# OBJ's own UVs (Rhino box mapping, one tile = 1.2 m). The two images named in the MTL are embedded
# when they lie next to the OBJ; the client sent the OBJ and MTL without them, so until then a
# plain light-concrete tile is generated here to the MTL's colour, after the client's render of
# the model (even light-grey blocks); deterministic.
# The OBJ's centre is x 80; the GLB's is x 40 (SHIFT_X). No Blender: the GLB is patched directly,
# so the images, the water materials and their extensions are not re-encoded.
import sys, os, io, json, struct, math
import numpy as np
from PIL import Image

SRC_GLB, SRC_OBJ, OUT = sys.argv[1:4]
OBJ_CX, GLB_CX = 80.0, 40.0
SHIFT_X = GLB_CX - OBJ_CX
BOX_MATERIALS = ("Concrete paving", "Default")
TILE_M = 1.2                  # metres per UV unit on the boxes (measured in the OBJ)

# ---------------------------------------------------------------- OBJ
V, VT, VN = [], [], []
sections = []                 # [material, [corner (v, vt, vn) index triples per triangle]]
with open(SRC_OBJ, "r", encoding="utf-8", errors="replace") as fh:
    keep = None
    for line in fh:
        c = line[:2]
        if c == "v ": V.append(line[2:].split())
        elif c == "vt": VT.append(line[3:].split()[:2])
        elif c == "vn": VN.append(line[3:].split())
        elif c == "f " and keep is not None:
            p = [q.split("/") for q in line[2:].split()]
            for i in range(1, len(p) - 1):
                keep.append([(int(q[0]) - 1, int(q[1]) - 1, int(q[2]) - 1) for q in (p[0], p[i], p[i + 1])])
        elif line.startswith("usemtl"):
            name = line[7:].strip()
            keep = None
            if name in BOX_MATERIALS:
                keep = []; sections.append((name, keep))
V = np.array(V, np.float64); VT = np.array(VT, np.float64); VN = np.array(VN, np.float64)
sections = [s for s in sections if s[1]]          # Rhino also writes "usemtl" lines with no faces
print("OBJ", len(V), "vertices; box sections", [(n, len(t)) for n, t in sections])
assert sum(n == "Concrete paving" for n, _ in sections) == 6, "expected six boxes"

# ---------------------------------------------------------------- MTL: the boxes' own material
def read_mtl(path):
    mats, cur = {}, None
    with open(path, "r", encoding="utf-8", errors="replace") as fh:
        for line in fh:
            k, _, rest = line.strip().partition(" ")
            if k == "newmtl": cur = mats.setdefault(rest.strip(), {})
            elif cur is not None and k in ("Kd", "Ks"): cur[k] = [float(x) for x in rest.split()]
            elif cur is not None and k == "Ns": cur[k] = float(rest)
            elif cur is not None and k in ("map_Kd", "map_Bump"): cur[k] = rest.split()[-1]
    return mats
OBJ_DIR = os.path.dirname(os.path.abspath(SRC_OBJ))
MTL = read_mtl(os.path.splitext(SRC_OBJ)[0] + ".mtl")
PAVING, DEFAULT = MTL["Concrete paving"], MTL["Default"]
print("MTL Concrete paving:", PAVING)
to_linear = lambda c: [((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c]

def tile_noise(n, sigma_px, seed):
    """Tileable noise (filtered in the frequency domain), zero mean, unit deviation."""
    rng = np.random.default_rng(seed)
    f = np.fft.fft2(rng.standard_normal((n, n)))
    fy, fx = np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n), indexing="ij")
    f *= np.exp(-2 * (math.pi ** 2) * (fx ** 2 + fy ** 2) * sigma_px ** 2)
    x = np.real(np.fft.ifft2(f)); return (x - x.mean()) / x.std()

def generated_paving(n=1024):
    """Plain light concrete, one 1.2 m tile, to the MTL's Kd: in the client's own render the boxes
    are even light-grey blocks with no visible joints, so the tile has grain and pores only."""
    px = TILE_M / n                                             # metres per pixel
    grain = 0.022 * tile_noise(n, 1.2, 11) + 0.020 * tile_noise(n, 6, 12) + 0.028 * tile_noise(n, 45, 13)
    pores = np.clip(tile_noise(n, 1.6, 14) - 2.2, 0, 1)         # small dark pits
    lum = 1.0 + grain - 0.18 * pores
    rgb = np.array(PAVING["Kd"])[None, None, :] * lum[..., None]
    height = (0.0005 * tile_noise(n, 1.2, 11) + 0.0004 * tile_noise(n, 6, 12) - 0.001 * pores) / px   # in pixels
    return np.clip(rgb, 0, 1), height

def normal_from_height(h_px):
    gy, gx = np.gradient(h_px)                                  # rows grow down the image
    gx = (np.roll(h_px, -1, 1) - np.roll(h_px, 1, 1)) / 2; gy = (np.roll(h_px, -1, 0) - np.roll(h_px, 1, 0)) / 2   # tileable
    nx, ny, nz = -gx, gy, np.ones_like(h_px)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    return np.stack([nx / ln, ny / ln, nz / ln], axis=2) * 0.5 + 0.5

def jpeg(rgb):
    buf = io.BytesIO(); Image.fromarray((np.clip(rgb, 0, 1) * 255 + 0.5).astype(np.uint8), "RGB").save(buf, "JPEG", quality=92, subsampling=0)
    return buf.getvalue()

kd_path = os.path.join(OBJ_DIR, PAVING.get("map_Kd", ""))
bump_path = os.path.join(OBJ_DIR, PAVING.get("map_Bump", ""))
if os.path.isfile(kd_path):
    TEXTURE_SOURCE = "the client's " + os.path.basename(kd_path)
    color_rgb = np.asarray(Image.open(kd_path).convert("RGB"), np.float32) / 255
    normal_rgb = None
    if os.path.isfile(bump_path):
        bump = np.asarray(Image.open(bump_path).convert("L"), np.float32) / 255
        normal_rgb = normal_from_height(bump * 0.004 / (TILE_M / bump.shape[1]))      # white = 4 mm proud
else:
    TEXTURE_SOURCE = "generated stand-in (%s was not sent)" % PAVING.get("map_Kd")
    color_rgb, height = generated_paving()
    normal_rgb = normal_from_height(height)
print("box texture:", TEXTURE_SOURCE)

# ---------------------------------------------------------------- GLB
with open(SRC_GLB, "rb") as fh: blob = fh.read()
magic, version, _ = struct.unpack_from("<III", blob, 0)
assert magic == 0x46546C67 and version == 2
jlen = struct.unpack_from("<I", blob, 12)[0]
doc = json.loads(blob[20:20 + jlen].decode("utf-8"))
blen = struct.unpack_from("<I", blob, 20 + jlen)[0]
bin_chunk = bytearray(blob[28 + jlen:28 + jlen + blen])
assert len(doc["buffers"]) == 1

def accessor(i):
    a = doc["accessors"][i]; bv = doc["bufferViews"][a["bufferView"]]
    n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[a["type"]]
    dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a["componentType"]]
    off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    assert "byteStride" not in bv or bv["byteStride"] == n * np.dtype(dt).itemsize
    return np.frombuffer(bin_chunk, dt, a["count"] * n, off).reshape(-1, n)

def world_matrices():
    out = {}
    def local(nd):
        if "matrix" in nd: return np.array(nd["matrix"], np.float64).reshape(4, 4).T
        m = np.eye(4)
        if "scale" in nd: m = np.diag([*nd["scale"], 1.0]) @ m
        if "rotation" in nd:
            x, y, z, w = nd["rotation"]
            r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 0],
                          [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 0],
                          [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), 0], [0, 0, 0, 1]])
            m = r @ m
        if "translation" in nd:
            t = np.eye(4); t[:3, 3] = nd["translation"]; m = t @ m
        return m
    def walk(i, parent):
        m = parent @ local(doc["nodes"][i]); out[i] = m
        for c in doc["nodes"][i].get("children", []): walk(c, m)
    for r in doc["scenes"][doc.get("scene", 0)]["nodes"]: walk(r, np.eye(4))
    return out
WORLD = world_matrices()
mat_index = {m.get("name"): i for i, m in enumerate(doc["materials"])}

def material_points(index):
    pts = []
    for ni, nd in enumerate(doc["nodes"]):
        if "mesh" not in nd or ni not in WORLD: continue
        for prim in doc["meshes"][nd["mesh"]]["primitives"]:
            if prim.get("material") != index: continue
            p = accessor(prim["attributes"]["POSITION"]).astype(np.float64)
            pts.append(p @ WORLD[ni][:3, :3].T + WORLD[ni][:3, 3])
    return np.concatenate(pts)

# f2 is the same roundabout: one-sided parts must sit in the same place after the shift.
def obj_material_bbox(name):
    lo, hi = np.full(3, 1e9), np.full(3, -1e9)
    with open(SRC_OBJ, "r", encoding="utf-8", errors="replace") as fh:
        on = False
        for line in fh:
            if line.startswith("usemtl"): on = line[7:].strip() == name
            elif on and line[:2] == "f ":
                idx = [int(q.split("/")[0]) - 1 for q in line[2:].split()]
                lo = np.minimum(lo, V[idx].min(0)); hi = np.maximum(hi, V[idx].max(0))
    return lo + [SHIFT_X, 0, 0], hi + [SHIFT_X, 0, 0]
for name in ("Mortar", "Vermilion"):
    g = material_points(mat_index[name]); lo, hi = obj_material_bbox(name)
    d = max(np.abs(g.min(0) - lo).max(), np.abs(g.max(0) - hi).max())
    print("same place in both models: %-10s bbox difference %.4f m" % (name, d))
    assert d < 0.01, name + " differs between f2 and the volcano model"

# ---------------------------------------------------------------- the boxes, with their own UVs
def gather(material):
    pos, nrm, uv, info = [], [], [], []
    for name, tris in sections:
        if name != material: continue
        t = np.array(tris)                                # (T, 3 corners, 3 indices)
        P = V[t[..., 0]] + [SHIFT_X, 0, 0]
        uvs = VT[t[..., 1]]
        pos.append(P.reshape(-1, 3)); nrm.append(VN[t[..., 2]].reshape(-1, 3))
        uv.append(np.stack([uvs[..., 0].ravel(), 1.0 - uvs[..., 1].ravel()], axis=1))      # glTF v runs down
        c = P.reshape(-1, 3).mean(0); r = np.hypot(P[..., 0] - GLB_CX, P[..., 2])
        info.append((round(math.degrees(math.atan2(c[2], c[0] - GLB_CX))) % 360, r.min(), r.max(), P[..., 1].min(), P[..., 1].max()))
    return np.concatenate(pos).astype(np.float32), np.concatenate(nrm).astype(np.float32), np.concatenate(uv).astype(np.float32), info
box_pos, box_nrm, box_uv, box_info = gather("Concrete paving")
base_pos, base_nrm, base_uv, _ = gather("Default")
for b in sorted(box_info): print("box at %3d deg  r %.3f - %.3f  y %.3f - %.3f" % b)

# ---------------------------------------------------------------- append to the GLB
def add_bytes(data, target=None):
    bin_chunk.extend(b"\0" * (-len(bin_chunk) % 4))
    doc["bufferViews"].append({"buffer": 0, "byteOffset": len(bin_chunk), "byteLength": len(data), **({"target": target} if target else {})})
    bin_chunk.extend(data)
    return len(doc["bufferViews"]) - 1
def add_accessor(arr, kind, extra=None):
    doc["accessors"].append({"bufferView": add_bytes(arr.tobytes(), 34962), "componentType": 5126, "count": len(arr), "type": kind, **(extra or {})})
    return len(doc["accessors"]) - 1
def add_texture(name, rgb):
    doc.setdefault("images", []).append({"name": name, "mimeType": "image/jpeg", "bufferView": add_bytes(jpeg(rgb))})
    doc.setdefault("textures", []).append({"source": len(doc["images"]) - 1, "sampler": sampler})
    return len(doc["textures"]) - 1
def primitive(pos, nrm, uv, material):
    return {"attributes": {"POSITION": add_accessor(pos, "VEC3", {"min": pos.min(0).tolist(), "max": pos.max(0).tolist()}),
                           "NORMAL": add_accessor(nrm, "VEC3"), "TEXCOORD_0": add_accessor(uv, "VEC2")}, "material": material, "mode": 4}
doc.setdefault("samplers", []).append({"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497})   # the tile repeats
sampler = len(doc["samplers"]) - 1
# Ns 10.2 of 1000 is a matt surface: rough concrete.
paving = {"name": "Concrete paving", "pbrMetallicRoughness": {"baseColorTexture": {"index": add_texture("concrete_paving", color_rgb)},
                                                             "metallicFactor": 0, "roughnessFactor": 0.88},
          "extras": {"textureSource": TEXTURE_SOURCE}}
if normal_rgb is not None: paving["normalTexture"] = {"index": add_texture("concrete_paving_relief", normal_rgb), "scale": 1.0}
doc["materials"].append(paving)
doc["materials"].append({"name": "Default", "pbrMetallicRoughness": {"baseColorFactor": [*to_linear(DEFAULT["Kd"]), 1.0], "metallicFactor": 0, "roughnessFactor": 0.9}})
doc["meshes"].append({"name": "Jet boxes", "primitives": [primitive(box_pos, box_nrm, box_uv, len(doc["materials"]) - 2),
                                                             primitive(base_pos, base_nrm, base_uv, len(doc["materials"]) - 1)]})
doc["nodes"].append({"name": "33 - Jet boxes", "mesh": len(doc["meshes"]) - 1})
doc["scenes"][doc.get("scene", 0)]["nodes"].append(len(doc["nodes"]) - 1)
bin_chunk.extend(b"\0" * (-len(bin_chunk) % 4))
doc["buffers"][0]["byteLength"] = len(bin_chunk)
body = json.dumps(doc, separators=(",", ":")).encode("utf-8")
body += b" " * (-len(body) % 4)
with open(OUT, "wb") as fh:
    fh.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(body) + 8 + len(bin_chunk)))
    fh.write(struct.pack("<II", len(body), 0x4E4F534A)); fh.write(body)
    fh.write(struct.pack("<II", len(bin_chunk), 0x004E4942)); fh.write(bin_chunk)
print("WROTE", OUT, "%.1f MiB" % ((28 + len(body) + len(bin_chunk)) / 1048576), "-", (len(box_pos) + len(base_pos)) // 3, "box triangles added")
