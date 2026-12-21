# Afar / Semera roundabout: models for the night show.
#   python afar-volcano-models.py <dir with the package's assets> <out dir>
# 1. The two site models glowed by themselves (every material carried 72 % of its colour as emission, and the
#    ground and the channel were unlit white and blue): that is the flat white light. Here real light does the
#    work: emission goes, the ground becomes dark earth, the channel floor dark tile.
#    Only molten rock keeps its glow: the caldera and the fissures are marked as flowing lava (aquaflowLava: "flow").
# 2. Lava-lake.glb: the lake in the caldera, marked aquaflowLava: "lake" (AquaFlow Render draws drifting crust
#    plates and glowing cracks); for the Studio it carries a crust picture that drifts (aquaflowFlow).
import io, json, struct, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
from PIL import Image

src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)


def read_glb(path):
    b = path.read_bytes(); n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20:20 + n]), b[20 + n + 8:]


def write_glb(path, doc, binary):
    s = json.dumps(doc, separators=(",", ":")).encode(); s += b" " * (-len(s) % 4)
    binary = bytes(binary) + b"\0" * (-len(binary) % 4)
    path.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(s) + len(binary)) + struct.pack("<II", len(s), 0x4E4F534A) + s + struct.pack("<II", len(binary), 0x004E4942) + binary)


def find(pattern):
    hits = sorted(src.glob(pattern))
    if len(hits) != 1: raise SystemExit(f"expected one {pattern} in {src}, found {len(hits)}")
    return hits[0]


def materials_of(doc, words):
    used = set()
    for node in doc["nodes"]:
        if "mesh" in node and any(w in node.get("name", "") for w in words):
            used.update(p["material"] for p in doc["meshes"][node["mesh"]]["primitives"])
    return used


def unlight(m):
    m.pop("emissiveFactor", None); m.pop("emissiveTexture", None)
    if "extensions" in m:
        m["extensions"].pop("KHR_materials_unlit", None)
        if not m["extensions"]: del m["extensions"]


# ── site: Dallol terraces and the Erta Ale cone ──────────────────────────────────────────────
doc, binary = read_glb(find("*Dallol*.glb"))
lava = materials_of(doc, ["Caldera", "Incandescent fissures"])
for i, m in enumerate(doc["materials"]):
    if i in lava:
        c = m["pbrMetallicRoughness"].get("baseColorFactor", [1, 1, 1, 1])
        m["name"] = f"Lava flow {i:02d}"; m["emissiveFactor"] = [min(1, c[0]), min(1, c[1]), min(1, c[2])]
        m.setdefault("extras", {})["aquaflowLava"] = "flow"
    else:
        unlight(m)
        if not m.get("name"): m["name"] = f"Afar | Rock {i:02d}"
write_glb(out / "Dallol.glb", doc, binary)
wet = sorted(doc["materials"][i]["name"] for i in materials_of(doc, ["Salt terraces", "Mineral pools", "Crystal outcrops"]))
# The mineral pools hold standing water; the larger spring pools each get a spring (a foam jet) in the middle.
pools = sorted(doc["materials"][i]["name"] for i in materials_of(doc, ["Mineral pools"]))


def accessor(doc, binary, i):
    a = doc["accessors"][i]; v = doc["bufferViews"][a["bufferView"]]
    n = {"SCALAR": 1, "VEC3": 3}[a["type"]]; t = {5126: "<f4", 5125: "<u4", 5123: "<u2", 5121: "u1"}[a["componentType"]]
    off = v.get("byteOffset", 0) + a.get("byteOffset", 0)
    assert not v.get("byteStride") or v["byteStride"] == np.dtype(t).itemsize * n
    return np.frombuffer(binary, dtype=t, count=a["count"] * n, offset=off).reshape(a["count"], n)


def spring_pools(doc, binary, words=("Deep spring", "Jade spring"), least=0.6, apart=1.2, most=8):
    """Middle (x, z), level (model y) and area of each connected patch of spring-pool surface."""
    found = []
    for node in doc["nodes"]:
        if "mesh" not in node: continue
        for prim in doc["meshes"][node["mesh"]]["primitives"]:
            if not any(w in doc["materials"][prim["material"]]["name"] for w in words): continue
            v = accessor(doc, binary, prim["attributes"]["POSITION"]).astype(float); tri = accessor(doc, binary, prim["indices"]).reshape(-1, 3).astype(int)
            _, same = np.unique(np.round(v * 500).astype(np.int64), axis=0, return_inverse=True); tri_v = same.ravel()[tri]
            parent = np.arange(tri_v.max() + 1)
            def root(x):
                while parent[x] != x: parent[x] = parent[parent[x]]; x = parent[x]
                return x
            for a0, b0, c0 in tri_v: r = root(a0); parent[root(b0)] = r; parent[root(c0)] = r
            patch = np.array([root(x) for x in tri_v[:, 0]]); t = v[tri]
            area = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) / 2; mid = t.mean(1)
            for r in np.unique(patch):
                m = patch == r; A = area[m].sum()
                if A >= least: c = (mid[m] * area[m, None]).sum(0) / A; found.append((A, c[0], c[2], c[1]))
    kept = []
    for A, x, z, y in sorted(found, reverse=True):
        if len(kept) < most and all(np.hypot(x - k["x"], z - k["y"]) > apart for k in kept): kept.append({"x": round(x, 3), "y": round(z, 3), "modelY": round(y, 3), "area": round(A, 2)})
    return sorted(kept, key=lambda k: np.arctan2(k["y"], k["x"]))


springs = spring_pools(doc, binary)

# ── running water for the Studio's 3D view: a see-through film over the salt, out over the terrace edge ──
# (AquaFlow Render leaves this model out and draws the water itself.)
from afar_water_film import film_glb
salt = np.concatenate([accessor(doc, binary, prim["attributes"]["POSITION"]) for node in doc["nodes"] if "mesh" in node
                       for prim in doc["meshes"][node["mesh"]]["primitives"] if doc["materials"][prim["material"]]["name"] in wet])
reach = np.hypot(salt[:, 0], salt[:, 2])
FILM = {"rIn": round(float(reach.min()), 2), "rOut": round(float(reach.max()), 2), "fallTo": 0.28}      # 0.28: the channel water (0.40) in model height
(out / "Terrace-water.glb").write_bytes(film_glb(salt, (0, 0), FILM["rIn"], FILM["rOut"], falls=[{"side": "out", "to": FILM["fallTo"]}]))
print("Dallol: lava materials", sorted(lava), "| wet materials", len(wet))

# ── site: the roundabout and the monument ────────────────────────────────────────────────────
doc, binary = read_glb(find("*Roundabout*.glb"))
for m in doc["materials"]:
    name = m.get("name") or ""
    unlight(m)
    pbr = m.setdefault("pbrMetallicRoughness", {})
    if name == "White presentation ground":
        m["name"] = "Night ground"; pbr["baseColorFactor"] = [0.085, 0.07, 0.058, 1]; pbr["roughnessFactor"] = 1; pbr["metallicFactor"] = 0
    elif name == "Blue channel":
        m["name"] = "Channel floor tile"; pbr["baseColorFactor"] = [0.02, 0.09, 0.15, 1]; pbr["roughnessFactor"] = 0.45; pbr["metallicFactor"] = 0
if "extensionsUsed" in doc:
    doc["extensionsUsed"] = [e for e in doc["extensionsUsed"] if e != "KHR_materials_unlit"]
    if not doc["extensionsUsed"]: del doc["extensionsUsed"]
write_glb(out / "Roundabout.glb", doc, binary)
# The shoulder of the pylons (model height): where their outer face stops being vertical and bends inward.
# The jets are made to reach just above it. Of the monument's points above 4 m: the highest one near the largest radius.
tall = np.concatenate([accessor(doc, binary, prim["attributes"]["POSITION"]) for mesh in doc["meshes"] for prim in mesh["primitives"]
                       if doc["accessors"][prim["attributes"]["POSITION"]]["max"][1] > 4])
tall = tall[tall[:, 1] > 4]; reach_m = np.hypot(tall[:, 0], tall[:, 2])
SHOULDER = round(float(tall[reach_m > reach_m.max() - 0.3, 1].max()), 3)

# ── the lava lake ────────────────────────────────────────────────────────────────────────────
# The caldera floor is level at 2.545 (model height) out to 0.8 m; its wall rises from there. The lake lies
# 4 cm above the floor and runs into the wall, so no gap shows. It stands 3 cm higher in the middle, as a
# lake fed from below does (and a model without any height is refused as empty).
R, Y, RINGS, SEG = 1.0, 2.585, 24, 96
rng = np.random.default_rng(7)

# Crust picture for the Studio: plates split by glowing cracks (the renderer draws its own, moving).
N = 512
gy, gx = np.mgrid[:N, :N] / N
seeds = rng.random((70, 2))
d = np.full((2, N, N), 9.0)
for sx, sy in seeds:
    dx = np.abs(gx - sx); dx = np.minimum(dx, 1 - dx); dy = np.abs(gy - sy); dy = np.minimum(dy, 1 - dy)   # wraps: the picture tiles
    dist = np.hypot(dx, dy); far = np.maximum(d[0], np.minimum(d[1], dist)); d[0] = np.minimum(d[0], dist); d[1] = far
edge = (d[1] - d[0]) * 9
grain = rng.random((N, N)); grain = (grain + np.roll(grain, 1, 0) + np.roll(grain, 1, 1) + np.roll(grain, (1, 1), (0, 1))) / 4
t = np.clip(np.exp(-edge * 30) + 0.3 * np.exp(-edge * 7) + 0.05 * grain, 0, 1.2)
heat = np.stack([np.clip(t / 0.30, 0, 1), 0.82 * np.clip((t - 0.18) / 0.77, 0, 1) ** 1.7, 0.5 * np.clip((t - 0.62) / 0.58, 0, 1) ** 2.2], -1)
crust = np.stack([0.05 + 0.03 * grain] * 3, -1)
picture = np.clip(np.maximum(heat, crust * (t[..., None] < 0.25)), 0, 1) ** (1 / 2.2)
png = io.BytesIO(); Image.fromarray(np.uint8(255 * picture)).save(png, format="PNG", optimize=True)

r = np.linspace(0, R, RINGS + 1)[:, None]; a = np.linspace(0, 2 * np.pi, SEG + 1)[None, :]
x, z = r * np.cos(a), r * np.sin(a)
pos = np.stack([x, Y + 0.03 * (1 - (r / R) ** 2) + 0 * a, z], -1).astype("<f4").reshape(-1, 3)
nrm = np.stack([0.06 * x / R, np.ones_like(x), 0.06 * z / R], -1); nrm = (nrm / np.linalg.norm(nrm, axis=-1, keepdims=True)).astype("<f4").reshape(-1, 3)
uv = np.stack([x / (2 * R) * 1.6 + 0.5, z / (2 * R) * 1.6 + 0.5], -1).astype("<f4").reshape(-1, 2)
j = (np.arange(RINGS)[:, None] * (SEG + 1) + np.arange(SEG)[None, :]).ravel()
idx = (j[:, None] + np.array([0, SEG + 1, 1, 1, SEG + 1, SEG + 2])).astype("<u4").ravel()   # faces up

buf, views = bytearray(), []


def view(data, target=None):
    views.append({"buffer": 0, "byteOffset": len(buf), "byteLength": len(data), **({"target": target} if target else {})})
    buf.extend(data); buf.extend(b"\0" * (-len(buf) % 4)); return len(views) - 1


acc = [
    {"bufferView": view(pos.tobytes(), 34962), "componentType": 5126, "count": len(pos), "type": "VEC3", "min": pos.min(0).tolist(), "max": pos.max(0).tolist()},
    {"bufferView": view(nrm.tobytes(), 34962), "componentType": 5126, "count": len(nrm), "type": "VEC3"},
    {"bufferView": view(uv.tobytes(), 34962), "componentType": 5126, "count": len(uv), "type": "VEC2"},
    {"bufferView": view(idx.tobytes(), 34963), "componentType": 5125, "count": len(idx), "type": "SCALAR"},
]
image = view(png.getvalue())
lake = {
    "asset": {"version": "2.0", "generator": "AquaFlow afar-volcano-models.py"}, "scene": 0, "scenes": [{"nodes": [0]}],
    "nodes": [{"name": "Lava lake", "mesh": 0}],
    "meshes": [{"name": "Lava lake", "primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "TEXCOORD_0": 2}, "indices": 3, "material": 0}]}],
    "materials": [{"name": "Lava lake", "pbrMetallicRoughness": {"baseColorTexture": {"index": 0}, "metallicFactor": 0, "roughnessFactor": 0.45},
                   "emissiveTexture": {"index": 0}, "emissiveFactor": [1, 1, 1], "extras": {"aquaflowLava": "lake", "aquaflowFlow": [0.012, 0.008]}}],
    "textures": [{"source": 0, "sampler": 0}], "samplers": [{"wrapS": 10497, "wrapT": 10497}], "images": [{"bufferView": image, "mimeType": "image/png"}],
    "accessors": acc, "bufferViews": views, "buffers": [{"byteLength": len(buf)}],
}
write_glb(out / "Lava-lake.glb", lake, buf)
(out / "models.json").write_text(json.dumps({"wetMaterials": wet, "poolMaterials": pools, "springs": springs, "film": FILM, "shoulderY": SHOULDER, "lake": {"radius": R, "modelY": Y}}))
print("models ->", out)
