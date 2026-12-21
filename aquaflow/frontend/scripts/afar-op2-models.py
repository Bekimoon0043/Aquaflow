# Afar / Semera roundabout, option two ("circular centre 2"): models for the night show, from the Rhino OBJ.
#   python afar-op2-models.py <folder with the .obj, .mtl and pictures> <out dir> [cache.npz]
# The OBJ is one object split only by material, 3.2 million triangles, Y up, metres, centred far from zero.
# Option two is laid out the other way round from option one:
#   centre        a small Erta Ale cone (lake at 2.55 m, rim to 2.95 m) on a low lava field out to 7.7 m
#   7.6 … 8.6 m   the fountain channel, an 11-sided ring 1 m wide with the 113 nozzles on a circle of 8.10 m
#   8.6 … 10.75 m the Dallol salt terraces, OUTSIDE the nozzles, highest at their inner edge (0.72 m) and
#                 falling gently outward (0.61 m at the rim)
#   10.9 … 11.05 m a ring ditch outside the coping (floor 0.16 m) that leads to four covered pump rooms
# So water that wells up on the terraces runs outward, over the coping, into the ditch; a little runs back
# over the inner shelf into the nozzle channel. This script cuts the model along that path:
#   Roundabout.glb  roads, lawns, paving, pool shell, nozzles, ditch and pump-room covers
#   Monument.glb    the two pylons and their plinths (the Studio takes models up to 60 MB, so the site is two files)
#   Volcano.glb     the lava field and cone; molten rock is marked aquaflowLava: "flow"
#   Terraces.glb    salt crusts, chimneys, the inner shelf and the coping (water runs over them) and the level
#                   mineral and spring pools between them (standing water)
#   Lava-lake.glb   the lake in the caldera, cut from the model's own lake surface, marked aquaflowLava: "lake"
#   Terrace-water.glb  running water for the Studio's 3D view: a see-through film over the salt that travels
#                   outward, over the coping into the ditch and over the inner shelf into the channel
#                   (afar_water_film.py). AquaFlow Render leaves it out and draws that water itself.
#   models.json     the measured geometry the show script places things by
# Nothing glows by itself except molten rock. Colours are the model's (Kd, sRGB) converted to linear.
import io, json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
src, out = Path(sys.argv[1]), Path(sys.argv[2])
cache = Path(sys.argv[3]) if len(sys.argv) > 3 else None
out.mkdir(parents=True, exist_ok=True)


def one(pattern):
    hits = sorted(src.glob(pattern))
    if len(hits) != 1: raise SystemExit(f"expected one {pattern} in {src}, found {len(hits)}")
    return hits[0]


# ── read the OBJ ─────────────────────────────────────────────────────────────────────────────
def parse(path):
    V, VT, VN, segs, names, tri = [], [], [], [], [], None
    with open(path, "rb") as f:
        for line in f:
            c = line[0:2]
            if c == b"v ": V.append(line[2:])
            elif c == b"vt": VT.append(line[3:])
            elif c == b"vn": VN.append(line[3:])
            elif c == b"f ":
                a = line[2:].split()
                for i in range(1, len(a) - 1): tri.extend((a[0], a[i], a[i + 1]))
            elif line.startswith(b"usemtl"):
                tri = []; segs.append(tri); names.append(line[7:].decode("utf-8", "replace").strip())
    V = np.array(b" ".join(V).split(), dtype=np.float64).reshape(-1, 3)
    VT = np.array(b" ".join(VT).split(), dtype=np.float64).reshape(len(VT), -1)[:, :2]
    VN = np.array(b" ".join(VN).split(), dtype=np.float32).reshape(-1, 3)
    idx, off = [], [0]
    for t in segs:
        a = np.zeros((len(t), 3), dtype=np.int32)
        for i, s in enumerate(t):
            q = s.split(b"/"); a[i, 0] = int(q[0]); a[i, 1] = int(q[1]) if len(q) > 1 and q[1] else 0; a[i, 2] = int(q[2]) if len(q) > 2 and q[2] else 0
        idx.append(a); off.append(off[-1] + len(a))
    return V, VT, VN, np.concatenate(idx), np.array(off), np.array(names)


if cache and cache.exists():
    d = np.load(cache); V, VT, VN, idx, off, names = d["V"], d["VT"], d["VN"], d["idx"], d["off"], d["names"]
else:
    V, VT, VN, idx, off, names = parse(one("*.obj"))
    if cache: np.savez(cache, V=V, VT=VT, VN=VN, idx=idx, off=off, names=names)
if idx.min() < 0: raise SystemExit("relative OBJ indices are not handled")
names = [str(n) for n in names]
corners = idx.reshape(-1, 3, 3)                       # triangle, corner, (v, vt, vn), 1-based, 0 = none
tri_mat = np.zeros(len(corners), dtype=np.int32)
mats = sorted(set(names))
for s, n in enumerate(names): tri_mat[off[s] // 3:off[s + 1] // 3] = mats.index(n)

# materials
kd, tex, cur = {}, {}, None
for line in one("*.mtl").read_text(encoding="utf-8", errors="replace").splitlines():
    w = line.split(None, 1)
    if not w: continue
    if w[0] == "newmtl": cur = w[1].strip()
    elif w[0] == "Kd" and cur: kd[cur] = [float(x) for x in w[1].split()[:3]]
    elif w[0] == "map_Kd" and cur: tex[cur] = w[1].strip()
lin = lambda c: [round(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92, 5) for x in c]

# ── centre: the middle of the nozzle ring (brass bodies) ─────────────────────────────────────
tris_of = lambda name: np.where(tri_mat == mats.index(name))[0]
brass = [np.unique(corners[off[s] // 3:off[s + 1] // 3, :, 0]) - 1 for s, n in enumerate(names) if n == "Gille | Brass"]
tips = np.array([[V[b][:, 0].mean(), V[b][:, 2].mean(), V[b][:, 1].max()] for b in brass])
tips = tips[tips[:, 2] > tips[:, 2].max() - 0.01]                       # the upper piece of each nozzle
C = np.round([tips[:, 0].mean(), tips[:, 1].mean()], 3)
P = V.copy(); P[:, 0] -= C[0]; P[:, 2] -= C[1]
T = P[corners[:, :, 0] - 1]                                             # triangle corner positions
cen = T.mean(1); rad = np.hypot(cen[:, 0], cen[:, 2])
nrm = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-12
az = lambda x, z: np.degrees(np.arctan2(z, x)) % 360

# ── which triangle goes where ────────────────────────────────────────────────────────────────
LAVA = ["Afar | Hot core", "Afar | Lava flow", "Afar | Fissure ember", "Afar | Oxidised margin", "Afar | Caldera glass"]      # molten or just set
ROCK = ["Afar | Dark clinker", "Afar | Rough clinker", "Afar | Fractured rind", "Afar | Red scoria", "Afar | Ash on basalt", "Afar | Cooled plates", "Afar | Vesicular basalt", "Afar | Basalt wall face"]
LAKE = ["Afar | Lake vermilion", "Afar | Lake orange", "Afar | Lake gold"]
CRUST = ["Afar | White efflorescence", "Afar | Ochre chimney", "Afar | Yellow chimney", "Afar | White salt lip", "Afar | Cream halite", "Afar | Sulphur bloom", "Afar | Sulphur yellow",
         "Afar | Amber deposits", "Afar | Ferric crust", "Afar | Copper oxide", "Afar | Salt bed fill"]
POOLS = ["Afar | Pale brine", "Afar | Olive shallows", "Afar | Acid green", "Afar | Jade spring", "Afar | Deep spring"]
COPING = ["Gille | Granite", "Gille | Granite ash"]                     # the pool's coping stones, where they ring the terraces
PYLONS = ["Gille | Pale metal", "Gille | Satin silver", "Gille | Slate", "Gille | Pewter", "Gille | Ivory", "Gille | Emerald", "Gille | Lime", "Gille | Vermilion", "Gille | Ultramarine", "Gille | Amber",
          "Gille | Petrol", "Gille | Cobalt", "Gille | Coral"]
FEET = ["Gille | Dark nickel", "Gille | Tape", "Gille | Granite", "Gille | Granite ash", "Gille | Plinth"]      # used on the monument and elsewhere: the part inside the lava field
for n in LAVA + ROCK + LAKE + CRUST + POOLS + COPING + ["Circular ditch with concrete pump-room walls", "Gille | Blue pool paint"]:
    if n not in mats: raise SystemExit(f"material missing from the model: {n}")
rim_out = max(rad[tris_of(n)].max() for n in CRUST)                     # outer edge of the salt crusts (10.75)
model_of = np.full(len(corners), 0, dtype=np.int8)                      # 0 roundabout, 1 volcano, 2 terraces, 4 lake, 5 monument
for n in PYLONS: model_of[tris_of(n)] = 5
model_of[np.isin(tri_mat, [mats.index(n) for n in FEET]) & (rad < 7.0)] = 5
for n in LAVA + ROCK: model_of[tris_of(n)] = 1
for n in CRUST + POOLS: model_of[tris_of(n)] = 2
for n in LAKE: model_of[tris_of(n)] = 4
coping = np.isin(tri_mat, [mats.index(n) for n in COPING]) & (rad > rim_out - 0.2) & (rad < rim_out + 0.25) & (T[:, :, 1].min(1) > 0.3)
model_of[coping] = 2

# ── GLB writing ──────────────────────────────────────────────────────────────────────────────
def write_glb(path, doc, binary):
    s = json.dumps(doc, separators=(",", ":")).encode(); s += b" " * (-len(s) % 4)
    binary = bytes(binary) + b"\0" * (-len(binary) % 4)
    path.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(s) + len(binary)) + struct.pack("<II", len(s), 0x4E4F534A) + s + struct.pack("<II", len(binary), 0x004E4942) + binary)


class Glb:
    def __init__(self): self.buf, self.views, self.acc, self.meshes, self.nodes, self.materials, self.images, self.textures = bytearray(), [], [], [], [], [], [], []

    def view(self, data, target=None):
        self.views.append({"buffer": 0, "byteOffset": len(self.buf), "byteLength": len(data), **({"target": target} if target else {})})
        self.buf.extend(data); self.buf.extend(b"\0" * (-len(self.buf) % 4)); return len(self.views) - 1

    def picture(self, data, mime):
        self.images.append({"bufferView": self.view(data), "mimeType": mime}); self.textures.append({"source": len(self.images) - 1, "sampler": 0}); return len(self.textures) - 1

    def mesh(self, name, pos, nor, uv, ind, material):
        a = {"POSITION": len(self.acc)}
        self.acc.append({"bufferView": self.view(pos.astype("<f4").tobytes(), 34962), "componentType": 5126, "count": len(pos), "type": "VEC3", "min": pos.astype("<f4").min(0).astype(float).tolist(), "max": pos.astype("<f4").max(0).astype(float).tolist()})
        a["NORMAL"] = len(self.acc); self.acc.append({"bufferView": self.view(nor.astype("<f4").tobytes(), 34962), "componentType": 5126, "count": len(nor), "type": "VEC3"})
        if uv is not None: a["TEXCOORD_0"] = len(self.acc); self.acc.append({"bufferView": self.view(uv.astype("<f4").tobytes(), 34962), "componentType": 5126, "count": len(uv), "type": "VEC2"})
        self.acc.append({"bufferView": self.view(ind.astype("<u4").tobytes(), 34963), "componentType": 5125, "count": len(ind), "type": "SCALAR"})
        self.materials.append(material); self.meshes.append({"name": name, "primitives": [{"attributes": a, "indices": len(self.acc) - 1, "material": len(self.materials) - 1}]})
        self.nodes.append({"name": name, "mesh": len(self.meshes) - 1})

    def save(self, path):
        doc = {"asset": {"version": "2.0", "generator": "AquaFlow afar-op2-models.py"}, "scene": 0, "scenes": [{"nodes": list(range(len(self.nodes)))}], "nodes": self.nodes, "meshes": self.meshes,
               "materials": self.materials, "accessors": self.acc, "bufferViews": self.views, "buffers": [{"byteLength": len(self.buf)}]}
        if self.images: doc.update(images=self.images, textures=self.textures, samplers=[{"wrapS": 10497, "wrapT": 10497}])
        write_glb(path, doc, self.buf)
        return sum(a["count"] for a in self.acc if a["type"] == "SCALAR") // 3


VN0 = np.vstack([[0, 1, 0], VN]).astype(np.float32)                    # index 0: no normal given
VT0 = np.vstack([[0, 0], VT])


def geometry(sel, textured):
    """Welded vertices and indices for the chosen triangles."""
    c = corners[sel].reshape(-1, 3).astype(np.int64)
    key = c[:, 0] * (len(VN0) + 1) + c[:, 2]
    if textured: key = key * (len(VT0) + 1) + c[:, 1]
    _, first, inv = np.unique(key, return_index=True, return_inverse=True)
    u = c[first]; nor = VN0[u[:, 2]].copy()
    flat = np.repeat(nrm[sel], 3, axis=0)[first]; nor[u[:, 2] == 0] = flat[u[:, 2] == 0]
    uv = None
    if textured: uv = VT0[u[:, 1]].copy(); uv[:, 1] = 1 - uv[:, 1]
    return P[u[:, 0] - 1], nor, uv, inv


METAL = ("steel", "silver", "nickel", "Brass", "Pewter", "metal")
def material(name, shown=None):
    return {"name": shown or name, "pbrMetallicRoughness": {"baseColorFactor": lin(kd.get(name, [0.5, 0.5, 0.5])) + [1], "metallicFactor": 0.6 if any(w in name for w in METAL) else 0,
            "roughnessFactor": 0.4 if any(w in name for w in METAL) else 0.5 if "paint" in name or "tile" in name else 0.9 if name.startswith("Afar") else 0.8}}


pictures = {}
def picture_for(glb, seen, file):
    """One copy of each picture per model, as JPEG (the terrace picture is 4096 px, 15 MB as PNG)."""
    if file not in seen:
        if file not in pictures:
            im = Image.open(src / file).convert("RGB"); b = io.BytesIO(); im.save(b, format="JPEG", quality=90, optimize=True); pictures[file] = b.getvalue()
        seen[file] = glb.picture(pictures[file], "image/jpeg")
    return seen[file]


LIMIT = 60 * 1048576                                                    # the Studio's limit for one model
def build(file, which, rename=lambda n: n, tweak=lambda n, m: m, extra=None):
    glb, seen = Glb(), {}
    for k, n in enumerate(mats):
        sel = np.where((tri_mat == k) & (model_of == which))[0]
        if not len(sel): continue
        pos, nor, uv, ind = geometry(sel, n in tex)
        m = material(n, rename(n))
        if n in tex: m["pbrMetallicRoughness"]["baseColorTexture"] = {"index": picture_for(glb, seen, tex[n])}
        glb.mesh(rename(n), pos, nor, uv, ind, tweak(n, m))
    if extra: extra(glb)
    n = glb.save(out / file); print(f"{file}: {len(glb.meshes)} materials, {n} triangles, {len(glb.buf) / 1048576:.1f} MB")
    if (out / file).stat().st_size > LIMIT: raise SystemExit(f"{file} is over 60 MB: the Studio will not take it")
    return [m["name"] for m in glb.materials]


# Roundabout: the ditch is exported as pure white (a layer colour); it is cast concrete. A dark ground beyond the road.
def night_ground(glb):
    a = np.linspace(0, 2 * np.pi, 97)[:-1]; r0, r1, y = 34.4, 330.0, -0.07
    pos = np.concatenate([np.stack([r0 * np.cos(a), np.full(96, y), r0 * np.sin(a)], 1), np.stack([r1 * np.cos(a), np.full(96, y), r1 * np.sin(a)], 1)])
    i = np.arange(96); j = (i + 1) % 96
    ind = np.stack([i, j, i + 96, j, j + 96, i + 96], 1).ravel()        # faces up
    glb.mesh("Night ground", pos, np.tile([0.0, 1.0, 0.0], (192, 1)), None, ind, {"name": "Night ground", "pbrMetallicRoughness": {"baseColorFactor": [0.085, 0.07, 0.058, 1], "metallicFactor": 0, "roughnessFactor": 1}})


def roundabout(n, m):
    if n.startswith("Circular ditch"): m["pbrMetallicRoughness"]["baseColorFactor"] = [0.16, 0.16, 0.15, 1]
    return m


build("Roundabout.glb", 0, rename=lambda n: "Ditch and pump-room walls" if n.startswith("Circular ditch") else n, tweak=roundabout, extra=night_ground)
build("Monument.glb", 5)


def lava(n, m):
    if n in LAVA:
        m["emissiveFactor"] = [min(1, c) for c in m["pbrMetallicRoughness"]["baseColorFactor"][:3]]; m["extras"] = {"aquaflowLava": "flow"}
    return m


build("Volcano.glb", 1, rename=lambda n: n.replace("Afar | ", "Lava flow | ") if n in LAVA else n, tweak=lava)
def two_sided(n, m):
    # About 10,000 terrace triangles (11.5 m²) are wound against their normals; one-sided, the Studio shows them as holes in the crust.
    if n.startswith("Afar |"): m["doubleSided"] = True
    return m


wet_names = build("Terraces.glb", 2, rename=lambda n: n + " coping" if n in COPING else n, tweak=two_sided)

# ── the lava lake: the model's own lake surface as one sheet ─────────────────────────────────
sel = np.where(model_of == 4)[0]
pos, nor, _, ind = geometry(sel, False)
lake_c = [float((pos[:, 0].min() + pos[:, 0].max()) / 2), float((pos[:, 2].min() + pos[:, 2].max()) / 2)]
lake_r = float(max(np.ptp(pos[:, 0]), np.ptp(pos[:, 2])) / 2)
uv = np.stack([(pos[:, 0] - lake_c[0]) / (2 * lake_r) * 1.6 + 0.5, (pos[:, 2] - lake_c[1]) / (2 * lake_r) * 1.6 + 0.5], 1)
# Crust picture for the Studio: plates split by glowing cracks (the renderer draws its own, moving).
rng = np.random.default_rng(7); N = 512
gy, gx = np.mgrid[:N, :N] / N
dd = np.full((2, N, N), 9.0)
for sx, sy in rng.random((70, 2)):
    dx = np.abs(gx - sx); dx = np.minimum(dx, 1 - dx); dy = np.abs(gy - sy); dy = np.minimum(dy, 1 - dy)   # wraps: the picture tiles
    dist = np.hypot(dx, dy); far = np.maximum(dd[0], np.minimum(dd[1], dist)); dd[0] = np.minimum(dd[0], dist); dd[1] = far
edge = (dd[1] - dd[0]) * 9
grain = rng.random((N, N)); grain = (grain + np.roll(grain, 1, 0) + np.roll(grain, 1, 1) + np.roll(grain, (1, 1), (0, 1))) / 4
t = np.clip(np.exp(-edge * 30) + 0.3 * np.exp(-edge * 7) + 0.05 * grain, 0, 1.2)
heat = np.stack([np.clip(t / 0.30, 0, 1), 0.82 * np.clip((t - 0.18) / 0.77, 0, 1) ** 1.7, 0.5 * np.clip((t - 0.62) / 0.58, 0, 1) ** 2.2], -1)
crust = np.stack([0.05 + 0.03 * grain] * 3, -1)
png = io.BytesIO(); Image.fromarray(np.uint8(255 * np.clip(np.maximum(heat, crust * (t[..., None] < 0.25)), 0, 1) ** (1 / 2.2))).save(png, format="PNG", optimize=True)
g = Glb(); ti = g.picture(png.getvalue(), "image/png")
g.mesh("Lava lake", pos, nor, uv, ind, {"name": "Lava lake", "pbrMetallicRoughness": {"baseColorTexture": {"index": ti}, "metallicFactor": 0, "roughnessFactor": 0.45},
       "emissiveTexture": {"index": ti}, "emissiveFactor": [1, 1, 1], "extras": {"aquaflowLava": "lake", "aquaflowFlow": [0.012, 0.008]}})
print(f"Lava-lake.glb: {g.save(out / 'Lava-lake.glb')} triangles")

# ── measure what the show script needs ───────────────────────────────────────────────────────
r3 = lambda v: round(float(v), 3)
tip_r = np.hypot(tips[:, 0] - C[0], tips[:, 1] - C[1]); tip_a = np.sort(az(tips[:, 0] - C[0], tips[:, 1] - C[1]))


def wall(name, r_max):
    """The plan outline of a vertical wall: its corner points and their distance from the centre."""
    s = tris_of(name); s = s[(np.abs(nrm[s, 1]) < 0.1) & (rad[s] < r_max)]
    xz = np.unique(np.round(T[s].reshape(-1, 3)[:, [0, 2]], 3), axis=0)
    return xz, np.hypot(xz[:, 0], xz[:, 1])


def spring_pools(words=("Afar | Deep spring", "Afar | Jade spring"), least=0.6, apart=1.2, most=10):
    """Middle (x, z), level (model y) and area of each connected patch of spring-pool surface, largest first, then by bearing."""
    found = []
    for n in words:
        s = tris_of(n); tv = corners[s][:, :, 0]; ids, tv = np.unique(tv, return_inverse=True); tv = tv.reshape(-1, 3)
        parent = np.arange(len(ids))
        def root(x):
            while parent[x] != x: parent[x] = parent[parent[x]]; x = parent[x]
            return x
        for a0, b0, c0 in tv: q = root(a0); parent[root(b0)] = q; parent[root(c0)] = q
        patch = np.array([root(x) for x in tv[:, 0]])
        for q in np.unique(patch):
            m = s[patch == q]; A = area[m].sum()
            if A >= least: c = (cen[m] * area[m, None]).sum(0) / A; found.append((float(A), float(c[0]), float(c[2]), float(c[1])))
    kept = []
    for A, x, z, y in sorted(found, reverse=True):
        if len(kept) < most and all(np.hypot(x - k["x"], z - k["y"]) > apart for k in kept): kept.append({"x": r3(x), "y": r3(z), "modelY": r3(y), "area": round(A, 2)})
    return sorted(kept, key=lambda k: np.arctan2(k["y"], k["x"]))


xz, r = wall("Afar | Basalt wall face", 99); island = xz[r > r.max() - 0.02]                 # the lava field's wall, channel side
xz, r = wall("Afar | Salt bed fill", rim_out - 1); shelf = xz[r < r.min() + 0.02]             # the terraces' inner wall, channel side
order = lambda q: [[r3(x), r3(z)] for x, z in q[np.argsort(az(q[:, 0], q[:, 1]))]]
field, crusts, up = model_of == 1, model_of == 2, nrm[:, 1] > 0.9
band = lambda lo, hi, m: float(np.median(cen[m & up & (rad >= lo) & (rad < hi), 1]))
radii = lambda s: np.hypot(T[s].reshape(-1, 3)[:, 0], T[s].reshape(-1, 3)[:, 2])
ditch = tris_of("Circular ditch with concrete pump-room walls"); floor = ditch[np.abs(nrm[ditch, 1]) > 0.99]
floor = floor[cen[floor, 1] > np.percentile(cen[floor, 1], 5) + 0.02]   # the ring's own floor, not the deeper pump-room sumps
floor_y = float(cen[floor, 1].min())
dv = np.unique(T[ditch].reshape(-1, 3), axis=0); dr = np.hypot(dv[:, 0], dv[:, 2]); ring_r = dr[(np.abs(dv[:, 1] - floor_y) < 0.005) & (dr < rim_out + 0.6)]   # the ring between coping and paving
cop = np.where(coping & up)[0]; fill = tris_of("Afar | Salt bed fill")
area = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2
hot = np.isin(tri_mat, [mats.index(n) for n in LAVA[:3]])
hot_az = np.histogram(az(cen[hot, 0], cen[hot, 2]), bins=36, range=(0, 360), weights=area[hot])[0]
pylon = (model_of == 5) & (T[:, :, 1].min(1) > 3)
pyl_az = np.histogram(az(cen[pylon, 0], cen[pylon, 2]), bins=36, range=(0, 360), weights=area[pylon])[0]
info = {
    "centreInModel": [r3(C[0]), r3(C[1])],
    "nozzles": {"count": len(tips), "radius": r3(tip_r.mean()), "tipY": r3(tips[:, 2].max()), "firstAzimuthDeg": r3(tip_a[0])},
    "channel": {"floorY": r3(band(7.8, 8.0, tri_mat == mats.index("Gille | Blue pool paint"))), "islandWall": order(island), "shelfWall": order(shelf)},
    "lavaField": {"edgeRadius": r3(np.percentile(radii(np.where(field)[0]), 99.9)), "edgeY": r3(band(7.0, 7.5, field)), "topY": r3(T[field][:, :, 1].max())},
    "terraces": {"shelfY": r3(np.median(cen[fill[up[fill] & (cen[fill, 1] > 0.3)], 1])), "crestRadius": 8.8, "crestY": r3(band(8.7, 8.9, crusts)), "midY": r3(band(9.5, 9.8, crusts)),
                 "rimRadius": r3(rim_out), "rimY": r3(band(rim_out - 0.2, rim_out, crusts))},
    "coping": {"outerRadius": r3(radii(cop).max()), "topY": r3(T[cop][:, :, 1].max())},
    "ditch": {"innerRadius": r3(ring_r.min()), "outerRadius": r3(ring_r.max()), "floorY": r3(floor_y), "pavingY": r3(band(12.5, 14, tri_mat >= 0))},
    "lake": {"x": r3(lake_c[0]), "z": r3(lake_c[1]), "radius": r3(lake_r), "y": r3(np.median(T[sel][:, :, 1])), "lowY": r3(T[sel][:, :, 1].min())},
    "hotAzimuths": [int(a) * 10 + 5 for a in np.argsort(hot_az)[::-1][:8]], "pylonAzimuths": [int(a) * 10 + 5 for a in np.argsort(pyl_az)[::-1][:6]],
    "wetMaterials": wet_names, "poolMaterials": POOLS, "springs": spring_pools(),
}
# Water levels (model heights). The Studio draws one water plane at world zero and stands its own nozzle (0.22 m from
# inlet to outlet) on each fixture, so the channel water is set 1.2 cm above that inlet: the show script lowers the
# site until this level is world zero, and the Studio's nozzle then ends exactly at the model nozzle's tip.
# The ditch floor lies above that level, so the ditch holds its own water, 8 cm deep.
# The monument: its highest point, and its shoulder (where the pylons' outer faces stop being vertical and bend
# inward): of the vertices above 4 m, the highest one within 0.3 m of the largest radius.
mon = T[model_of == 5].reshape(-1, 3); mon_hi = mon[mon[:, 1] > 4]; mon_r = np.hypot(mon_hi[:, 0], mon_hi[:, 2])
info["monument"] = {"topY": r3(mon[:, 1].max()), "shoulderY": r3(mon_hi[mon_r > mon_r.max() - 0.3, 1].max()), "shoulderRadius": r3(mon_r.max())}
info["water"] = {"channelY": r3(tips[:, 2].max() - 0.22 - 0.012), "ditchY": r3(floor_y + 0.08), "studioNozzleM": 0.22}
# Monument spots: on the dry edge of the lava field, each on the rock under it (the highest point within 15 cm).
rock = T[model_of == 1].reshape(-1, 3)
def ground(x, z, reach=0.15):
    d = np.hypot(rock[:, 0] - x, rock[:, 2] - z); near = d < reach
    if not near.any(): near = d < 2 * reach
    if not near.any(): raise SystemExit(f"no rock under a monument spot at {x:.2f}, {z:.2f}")
    return float(rock[near, 1].max())
edge = info["lavaField"]["edgeRadius"]
info["monumentSpots"] = [{"kind": kind, "azimuthDeg": a, "radius": r3(rr), "groundY": r3(ground(rr * np.cos(np.radians(a)), rr * np.sin(np.radians(a))))}
                         for kind, rr, bearings in (("leg", edge - 0.6, (20, 70, 200, 250)), ("wash", edge - 0.4, (45, 112, 158, 225, 292, 338))) for a in bearings]

# ── running water for the Studio: a film over the salt, from the inner wall to the coping ────
sys.path.insert(0, str(Path(__file__).resolve().parent))
from afar_water_film import film_glb

FILM = {"cell": 0.05, "turns": 24, "length": 2.5, "speed": 0.35, "alpha": 0.28, "glow": 2.2}      # 24 turns: a tile as wide as it is long at 9.8 m radius
wall11 = shelf[np.argsort(az(shelf[:, 0], shelf[:, 1]))]                # the terraces' inner wall, corners counter-clockwise


def beyond_wall(X, Z, by=0.035):
    """True on the terrace side of the 11-sided inner wall, with `by` m of overhang toward the channel."""
    inner = np.ones(np.shape(X), bool)
    for a, b in zip(wall11, np.roll(wall11, -1, 0)):
        e = b - a; n = np.array([-e[1], e[0]]) / np.hypot(*e)           # points to the centre
        if -(a @ n) < 0: raise SystemExit("inner wall corners are not counter-clockwise")
        inner &= (X - a[0]) * n[0] + (Z - a[1]) * n[1] > by
    return ~inner


# The inner shelf is one flat face (corner vertices only): lay points on it so the film reaches the wall.
ga, gr = np.meshgrid(np.linspace(0, 2 * np.pi, 3000, endpoint=False), np.arange(np.hypot(wall11[:, 0], wall11[:, 1]).min() * np.cos(np.pi / len(wall11)) - 0.1, info["terraces"]["crestRadius"], 0.02))
sx, sz = gr * np.cos(ga), gr * np.sin(ga); on = beyond_wall(sx, sz)
shelf_pts = np.stack([sx[on], np.full(on.sum(), info["terraces"]["shelfY"]), sz[on]], 1)
# The film lies on the salt, not over its spikes: the few points that stand more than 5 cm above the crest poke through it.
salt_pts = T[model_of == 2].reshape(-1, 3); salt_pts = salt_pts[salt_pts[:, 1] < info["terraces"]["crestY"] + 0.05]
# Over the coping down to the ditch water; over the inner shelf down to the channel water.
FALLS = [{"side": "out", "to": info["water"]["ditchY"]}, {"side": "in", "to": info["water"]["channelY"]}]
film = film_glb(np.concatenate([salt_pts, shelf_pts]), (0.0, 0.0), float(gr.min()), info["coping"]["outerRadius"], inside=beyond_wall,
                falls=FALLS, name="Terrace water film", **FILM)
(out / "Terrace-water.glb").write_bytes(film); print(f"Terrace-water.glb: {len(film) / 1048576:.1f} MB")
info["film"] = {**FILM, "falls": FALLS}
(out / "models.json").write_text(json.dumps(info, indent=1))
print(json.dumps({k: v for k, v in info.items() if k not in ("wetMaterials", "poolMaterials")})[:3200])
print("models ->", out)
