# Running water for the Studio's 3D view: a see-through film that lies on a terrace and runs outward.
#   from afar_water_film import film_glb
#   glb = film_glb(points, centre=(cx, cz), r_in=4.8, r_out=8.25, falls=[{"side": "out", "to": 0.28}])
# The Studio scrolls the textures of a material that carries extras.aquaflowFlow [du, dv] (UV units per second),
# so the foam streaks travel outward over the salt and down the edge. AquaFlow Render leaves the film out
# (extras.aquaflowFilm) and draws the water itself (site model props.waterFlow).
import io, json, math, struct
import numpy as np
from PIL import Image


def _tile_noise(n, su, sv, seed):
    """Noise that repeats both ways; su, sv: feature size in pixels across (u) and along the flow (v)."""
    rng = np.random.default_rng(seed)
    f = np.fft.fft2(rng.standard_normal((n, n)))
    fv, fu = np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n), indexing="ij")     # rows = v, columns = u
    f *= np.exp(-2 * (math.pi ** 2) * ((fu * su) ** 2 + (fv * sv) ** 2))
    x = np.real(np.fft.ifft2(f)); return (x - x.mean()) / x.std()


def _smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def _png(a, mode):
    b = io.BytesIO(); Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), mode).save(b, "PNG", optimize=True); return b.getvalue()


def flow_textures(n=1024):
    """(foam picture, ripple normal map) as PNG bytes: white streaks long in v, with scalloped wave fronts across."""
    fa, fb, fc = _tile_noise(n, 16, 130, 5), _tile_noise(n, 8, 60, 6), _tile_noise(n, 40, 180, 7)
    lines = np.exp(-(fa / 0.34) ** 2) * _smooth(-0.8, 0.4, fc) + 0.55 * np.exp(-(fb / 0.25) ** 2) * _smooth(-0.3, 0.8, fc)
    # Wave fronts: thin bright arcs across the flow, six to the tile, bent by slow noise.
    v = np.arange(n)[:, None] / n
    w = (v * 6 + 0.35 * _tile_noise(n, 150, 110, 9) + 0.08 * fb) % 1.0
    fronts = _smooth(0.80, 0.95, w) * (1 - _smooth(0.95, 1.0, w)) * _smooth(-0.6, 0.5, _tile_noise(n, 120, 70, 11))
    foam = np.clip(0.8 * lines + 0.55 * fronts, 0, 1)
    sheen = 0.10 + 0.08 * _smooth(-1.0, 1.5, fc)
    glow = np.clip(foam * 0.9 + sheen, 0, 1)[..., None] * np.array([0.78, 0.93, 1.0])
    h = fa * 0.6 + fb * 0.4 + 1.4 * fronts
    gv, gu = np.gradient(h); k = 2.2
    nx, ny, nz = -gu * k, gv * k, np.ones_like(h); L = np.sqrt(nx ** 2 + ny ** 2 + nz ** 2)
    return _png(glow, "RGB"), _png(np.stack([nx / L, ny / L, nz / L], axis=2) * 0.5 + 0.5, "RGB")


def film_glb(points, centre, r_in, r_out, *, lift=0.008, cell=0.06, turns=16, length=2.5, speed=0.35, falls=(), inside=None,
             alpha=0.28, glow=2.2, name="Flowing water"):
    """A film over the surface given by `points` (N x 3, model metres, y up), between r_in and r_out round `centre`.

    The film follows the highest point of the surface in each 6 cm cell, lifted 8 mm. Cells with no surface are
    left open. `inside(x, z) -> bool array` can cut the footprint further (a wall that is not a circle).
    falls: {"side": "out" | "in", "to": y} lets the film run over that edge and down to height `to`
    (the level of the water below), 3 cm clear of the wall.
    UV: u = `turns` repeats round the centre (16: a tile about as wide as it is long at 6-7 m radius), v = radius / `length`, so with aquaflowFlow [0, speed / length] the
    picture travels outward at `speed` m/s (about three times faster down a fall).
    Returns the GLB as bytes; its lowest point is the lowest film vertex.
    """
    p = np.asarray(points, np.float64); cx, cz = centre
    dx, dz = p[:, 0] - cx, p[:, 2] - cz; r = np.hypot(dx, dz); a = np.arctan2(dz, dx) % (2 * math.pi)
    nr = int(math.ceil((r_out - r_in) / cell)) + 1; na = int(math.ceil(2 * math.pi * r_out / (cell * 1.5)))
    rs = np.linspace(r_in, r_out, nr); dr = rs[1] - rs[0]
    keep = (r >= r_in - dr / 2) & (r <= r_out + dr / 2)
    ir = np.clip(np.rint((r[keep] - r_in) / dr).astype(int), 0, nr - 1); ia = np.rint(a[keep] / (2 * math.pi) * na).astype(int) % na
    H = np.full((nr, na), -np.inf); np.maximum.at(H, (ir, ia), p[keep, 1])
    have = np.isfinite(H)
    # Fill short gaps from the neighbours, then lay the film over the bumps: never below the surface it covers.
    F = np.where(have, H, np.nan)
    for _ in range(3):
        nb = np.stack([np.roll(F, 1, 1), np.roll(F, -1, 1), np.vstack([F[:1], F[:-1]]), np.vstack([F[1:], F[-1:]])])
        cnt = np.sum(np.isfinite(nb), 0); fill = np.where(cnt > 0, np.nansum(nb, 0) / np.maximum(cnt, 1), np.nan)
        F = np.where(np.isfinite(F), F, fill)
    ok = np.isfinite(F); F = np.where(ok, F, 0.0)
    blur = (F + np.roll(F, 1, 1) + np.roll(F, -1, 1) + np.vstack([F[:1], F[:-1]]) + np.vstack([F[1:], F[-1:]])) / 5
    Y = np.maximum(F, blur) + lift
    ang = np.arange(na) / na * 2 * math.pi
    X = cx + rs[:, None] * np.cos(ang)[None, :]; Z = cz + rs[:, None] * np.sin(ang)[None, :]
    if inside is not None: ok &= np.asarray(inside(X, Z), bool)
    V = np.repeat((rs / length)[:, None], na, 1)
    pos, uv, idx_out = [], [], []

    def add_grid(Xg, Yg, Zg, Vg, okg, flip):
        """One sheet: rows x bearings, closed round the circle. flip turns the faces over."""
        n0 = sum(len(q) for q in pos); m, n = Xg.shape
        wrap = lambda G: np.concatenate([G, G[:, :1]], 1)
        U = np.tile((np.arange(n + 1) / n * turns)[None, :], (m, 1))
        pos.append(np.stack([wrap(Xg), wrap(Yg), wrap(Zg)], 2).reshape(-1, 3)); uv.append(np.stack([U, wrap(Vg)], 2).reshape(-1, 2))
        okw = wrap(okg); q = okw[:-1, :-1] & okw[1:, :-1] & okw[:-1, 1:] & okw[1:, 1:]
        i, j = np.nonzero(q); a0 = n0 + i * (n + 1) + j; b0 = a0 + 1; c0 = a0 + (n + 1); d0 = c0 + 1
        tri = np.stack([a0, b0, c0, b0, d0, c0], 1) if flip else np.stack([a0, c0, b0, b0, c0, d0], 1)
        idx_out.append(tri.reshape(-1))

    add_grid(X, Y, Z, V, ok, True)                      # faces up
    # Falls: the film runs over the edge of its footprint and down the wall to the water below.
    col = np.arange(nr)[:, None] * np.ones((1, na), int)
    for f in falls:
        out = f.get("side", "out") == "out"; sgn = 1.0 if out else -1.0
        i_e = np.where(ok, col, -1).max(0) if out else np.where(ok, col, nr).min(0)      # per bearing: the edge row
        oke = (i_e >= 0) & (i_e < nr); i_e = np.clip(i_e, 0, nr - 1)
        re = rs[i_e]; ye = Y[i_e, np.arange(na)]; drop = np.maximum(ye - f["to"], 0.02)
        steps = [(0.0, 0.0), (0.035, 0.01)] + [(0.04, t) for t in (0.25, 0.5, 0.75, 1.0)]    # (clear of the wall, part of the drop)
        Xg, Yg, Zg, Vg = [], [], [], []
        for k, (clear, t) in enumerate(steps):
            rr = re + sgn * clear; y = ye - (0.01 if k == 1 else 0.0) - (drop * t if k > 1 else 0.0)
            Xg.append(cx + rr * np.cos(ang)); Yg.append(y); Zg.append(cz + rr * np.sin(ang))
            Vg.append(re / length + (clear + (ye - y) / 3) / length)          # v goes on rising, so the picture runs down, three times faster
        add_grid(np.stack(Xg), np.stack(Yg), np.stack(Zg), np.stack(Vg), np.tile(oke[None, :], (len(steps), 1)), out)
    P = np.concatenate(pos).astype(np.float32); T = np.concatenate(uv).astype(np.float32); I = np.concatenate(idx_out).astype(np.uint32)
    # Normals from the triangles (area weighted), turned up/outward.
    tri = P[I.reshape(-1, 3)]; fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    N = np.zeros_like(P); [np.add.at(N, I.reshape(-1, 3)[:, c], fn) for c in range(3)]
    L = np.linalg.norm(N, axis=1, keepdims=True); N = np.where(L > 1e-12, N / np.maximum(L, 1e-12), [0, 1, 0]).astype(np.float32)
    used = np.zeros(len(P), bool); used[I] = True; remap = np.cumsum(used) - 1
    P, T, N, I = P[used], T[used], N[used], remap[I].astype(np.uint32)
    foam, ripple = flow_textures()
    chunks, views = [], []
    def view(data, target=None):
        off = sum(len(c) for c in chunks); chunks.append(data + b"\0" * (-len(data) % 4))
        views.append({"buffer": 0, "byteOffset": off, "byteLength": len(data), **({"target": target} if target else {})}); return len(views) - 1
    acc = [
        {"bufferView": view(P.tobytes(), 34962), "componentType": 5126, "count": len(P), "type": "VEC3", "min": P.min(0).tolist(), "max": P.max(0).tolist()},
        {"bufferView": view(N.tobytes(), 34962), "componentType": 5126, "count": len(N), "type": "VEC3"},
        {"bufferView": view(T.tobytes(), 34962), "componentType": 5126, "count": len(T), "type": "VEC2"},
        {"bufferView": view(I.tobytes(), 34963), "componentType": 5125, "count": len(I), "type": "SCALAR"},
    ]
    img = [view(foam), view(ripple)]
    doc = {
        "asset": {"version": "2.0", "generator": "AquaFlow afar_water_film.py"}, "scene": 0, "scenes": [{"nodes": [0]}],
        "nodes": [{"name": name, "mesh": 0}],
        "meshes": [{"name": name, "primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "TEXCOORD_0": 2}, "indices": 3, "material": 0}]}],
        "materials": [{"name": name, "alphaMode": "BLEND", "doubleSided": True,
                       "pbrMetallicRoughness": {"baseColorFactor": [0.55, 0.82, 0.95, alpha], "metallicFactor": 0, "roughnessFactor": 0.06},
                       "emissiveTexture": {"index": 0}, "emissiveFactor": [1, 1, 1], "normalTexture": {"index": 1, "scale": 1.0},
                       "extensions": {"KHR_materials_emissive_strength": {"emissiveStrength": glow}},
                       "extras": {"aquaflowFlow": [0.0, round(speed / length, 4)], "aquaflowFilm": True}}],
        "extensionsUsed": ["KHR_materials_emissive_strength"],
        "textures": [{"source": 0, "sampler": 0}, {"source": 1, "sampler": 0}], "samplers": [{"wrapS": 10497, "wrapT": 10497, "magFilter": 9729, "minFilter": 9987}],
        "images": [{"bufferView": img[0], "mimeType": "image/png"}, {"bufferView": img[1], "mimeType": "image/png"}],
        "accessors": acc, "bufferViews": views, "buffers": [{"byteLength": sum(len(c) for c in chunks)}],
    }
    js = json.dumps(doc, separators=(",", ":")).encode(); js += b" " * (-len(js) % 4); binary = b"".join(chunks)
    return struct.pack("<III", 0x46546C67, 2, 28 + len(js) + len(binary)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(binary), 0x004E4942) + binary
