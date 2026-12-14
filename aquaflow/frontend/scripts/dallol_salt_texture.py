"""Dallol (Afar) floor for the Crossed Spires salt slope, after the client's two photos.

Structure (as in the photos):
  * rimstone terraces - raised, knobbly sulphur-yellow rims running round the slope (along the
    contours), each holding a pool on its uphill side; lobed, wavy edges; small cross rims split
    the long pools into lobes
  * pools - glassy green (photo 1) or turquoise-teal (photo 2) water, lighter where shallow near
    the rim, a thin yellow-green film at the edge
  * popcorn crust - small knobs everywhere outside the pools: sulphur yellow / lime with cream
    highlights on the knob tops and olive-ochre in the crevices; ochre-orange and rust-brown
    patches; a little white salt
Lighting structure (emission): every part glows in its own colour - pools green / teal, rim lips
warm yellow (backlit), the sulphur crust glows softly, brightest on its knob tops - so the floor reads at night as in the photos.

Made in ring space: rows = radius (top edge of the slope first), columns = angle round the ring
(periodic, no seam). Returns float32 arrays (nr, na, 3) colour / emission, (nr, na) height and
roughness. numpy only (runs inside Blender).
"""
import math
import numpy as np


def _smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Ring:
    def __init__(self, nr, na, r_in, r_out, seed):
        self.nr, self.na, self.rng = nr, na, np.random.default_rng(seed)
        self.w = r_out - r_in
        self.C = 2 * math.pi * (r_in + r_out) / 2                 # arc length at mid slope, m
        self.U = (np.arange(na, dtype=np.float32) + 0.5) / na * self.C   # m round the ring
        self.V = (np.arange(nr, dtype=np.float32) + 0.5) / nr * self.w   # m down the slope

    def noise(self, size_u, size_v=None, octaves=4, gain=0.5):
        """fbm value noise with features of size_u x size_v metres, periodic round the ring."""
        size_v = size_v or size_u
        out = np.zeros((self.nr, self.na), np.float32); amp, tot = 1.0, 0.0
        for o in range(octaves):
            cu = max(2, int(round(self.C / (size_u / 2 ** o))))
            cv = max(1, int(math.ceil(self.w / (size_v / 2 ** o))))
            g = self.rng.random((cv + 2, cu)).astype(np.float32)
            g = np.concatenate([g, g[:, :1]], axis=1)
            tv = self.V / self.w * cv; tu = self.U / self.C * cu
            iv = np.floor(tv).astype(int); fv = tv - iv; iu = np.floor(tu).astype(int); fu = tu - iu
            fv = (fv * fv * (3 - 2 * fv))[:, None]; fu = (fu * fu * (3 - 2 * fu))[None, :]
            a = g[np.ix_(iv, iu)]; b = g[np.ix_(iv, iu + 1)]; c = g[np.ix_(iv + 1, iu)]; d = g[np.ix_(iv + 1, iu + 1)]
            out += amp * ((a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv); tot += amp; amp *= gain
        return out / tot

    def cells(self, size, wu=0.0, wv=0.0):
        """Voronoi in metres, periodic round the ring: (d1, edge distance d2-d1). wu / wv: domain warp (m)."""
        cu = max(3, int(round(self.C / size))); su = self.C / cu
        cv = int(math.ceil(self.w / size)) + 2
        jit = self.rng.random((cv + 2, cu, 2)).astype(np.float32) * 0.85 + 0.075
        U, V = self.U[None, :] + wu, self.V[:, None] + wv
        gu = np.floor(U / su).astype(int); gv = np.floor(V / size).astype(int) + 1
        d1 = np.full((self.nr, self.na), 1e9, np.float32); d2 = d1.copy()
        for dv in (-1, 0, 1):
            for du in (-1, 0, 1):
                ju = gu + du; jv = np.clip(gv + dv, 0, cv + 1)
                ju_w = ju % cu
                sx = (ju + jit[jv, ju_w, 0]) * su
                sy = (jv - 1 + jit[jv, ju_w, 1]) * size
                d = np.sqrt((U - sx) ** 2 + (V - sy) ** 2).astype(np.float32)
                closer = d < d1
                d2 = np.where(closer, d1, np.minimum(d2, d)); d1 = np.where(closer, d, d1)
        return d1, d2 - d1


def dallol(nr=512, na=8192, r_in=4.95, r_out=6.42, seed=11):
    R = Ring(nr, na, r_in, r_out, seed)
    V = np.broadcast_to(R.V[:, None], (nr, na))
    vn = V / R.w                                                 # 0 top edge -> 1 foot

    # ---- terraces: rims along the contours, lobed
    tiers = 3.2
    warp = (R.noise(0.9, 0.35, 3) - 0.5) * 0.9 + (R.noise(0.22, 0.12, 2) - 0.5) * 0.25
    s = vn * tiers + warp
    t = s - np.floor(s)                                          # 0 just below a rim -> 1 at the next rim
    rim = _smooth(0.80, 0.86, t) * (1 - _smooth(0.95, 0.985, t))
    lip = _smooth(0.86, 0.9, t) * (1 - _smooth(0.92, 0.95, t))   # crest of the rim
    keep = _smooth(0.36, 0.46, R.noise(1.6, 0.8, 3))             # not every tier holds water
    pool_zone = _smooth(0.22, 0.32, t) * (1 - _smooth(0.78, 0.82, t)) * keep
    # cross rims split long pools into lobes
    wu = (R.noise(0.35, 0.25, 3) - 0.5) * 0.35; wv = (R.noise(0.35, 0.25, 3) - 0.5) * 0.2
    _, ce = R.cells(0.75, wu, wv)
    thick = 0.035 + 0.03 * R.noise(0.3, 0.2, 2)
    cross = np.exp(-(ce / thick) ** 2) * keep
    rim = np.maximum(rim, cross * _smooth(0.15, 0.3, t))
    pool = np.clip(pool_zone - cross * 1.3, 0, 1)
    pool = _smooth(0.35, 0.65, pool)
    depth = pool * _smooth(0.25, 0.6, t) * (1 - _smooth(0.7, 0.8, t))   # deepest mid-pool

    # ---- popcorn knobs (two sizes)
    k1, _ = R.cells(0.028); k2, _ = R.cells(0.07)
    k3, _ = R.cells(0.16)
    cluster = np.clip(1 - k3 / 0.13, 0, 1) ** 0.6                     # cauliflower clusters
    amp = 0.45 + 0.55 * R.noise(0.25, 0.2, 3)
    knob = (np.clip(1 - k1 / 0.022, 0, 1) ** 0.7 * 0.35 + np.clip(1 - k2 / 0.055, 0, 1) ** 0.8 * 0.3) * amp + cluster * 0.45
    knob = np.clip(knob, 0, 1) * (1 - pool)

    # ---- colours
    hue = R.noise(1.2, 0.6, 4)
    yellow = np.array([0.95, 0.84, 0.20]); lime = np.array([0.78, 0.86, 0.22])
    cream = np.array([0.98, 0.95, 0.74]); olive = np.array([0.50, 0.44, 0.10])
    ochre = np.array([0.86, 0.55, 0.16]); rust = np.array([0.52, 0.25, 0.10]); white = np.array([0.93, 0.92, 0.86])
    mix = _smooth(0.35, 0.65, hue)[..., None]
    crust = yellow * (1 - mix) + lime * mix
    crust = crust * (0.6 + 0.4 * knob[..., None]) + cream * (_smooth(0.65, 1.0, knob)[..., None] * 0.35)
    crev = (1 - _smooth(0.05, 0.35, knob))[..., None] * 0.55
    crust = crust * (1 - crev) + olive * crev
    och = _smooth(0.58, 0.72, R.noise(0.8, 0.5, 4) + 0.15 * vn)[..., None] * 0.8
    crust = crust * (1 - och) + ochre * och * (0.75 + 0.35 * knob[..., None])
    rst = _smooth(0.66, 0.8, R.noise(0.6, 0.4, 4) + 0.2 * vn)[..., None] * 0.75
    crust = crust * (1 - rst) + rust * rst * (0.8 + 0.3 * knob[..., None])
    wht = _smooth(0.7, 0.82, R.noise(0.5, 0.3, 3))[..., None] * 0.7
    crust = crust * (1 - wht) + white * wht
    # rims: bright, crisp sulphur-cream
    rimc = np.array([0.98, 0.90, 0.42]) * (0.8 + 0.25 * knob[..., None]) + cream * lip[..., None] * 0.25
    col = crust * (1 - rim[..., None]) + rimc * rim[..., None]
    shade = (_smooth(0.74, 0.8, t) * (1 - _smooth(0.8, 0.84, t)) * keep)[..., None] * 0.45   # rim shadow on the pool side
    col = col * (1 - shade) + olive * shade
    # pools: green or teal, lighter when shallow, yellow-green film at the edge
    kind = _smooth(0.4, 0.6, R.noise(2.5, 1.0, 2))[..., None]
    deep = np.array([0.08, 0.42, 0.26]) * (1 - kind) + np.array([0.16, 0.48, 0.56]) * kind
    shallow = np.array([0.42, 0.78, 0.55]) * (1 - kind) + np.array([0.50, 0.80, 0.78]) * kind
    pc = shallow * (1 - depth[..., None]) + deep * depth[..., None]
    ripple = R.noise(0.12, 0.05, 2)
    pc = pc * (0.93 + 0.12 * ripple[..., None])
    film = (pool * (1 - _smooth(0.0, 0.25, depth)) * (1 - depth))[..., None] * 0.5
    pc = pc * (1 - film) + np.array([0.78, 0.82, 0.30]) * film
    col = col * (1 - pool[..., None]) + pc * pool[..., None]

    # ---- light structure (emission)
    # Every part glows in its own colour: the floor's light map is its colour map, a little more
    # saturated, brightest on the rim lips and knob tops, a touch lower in the crevices.
    luma = (col @ np.array([0.30, 0.59, 0.11]))[..., None]
    vivid = np.clip(luma + (col - luma) * 1.3, 0, 1)
    gain = (0.72 + 0.28 * _smooth(0.3, 1.0, knob)) * (1 - pool) * (1 - rim) + rim * (0.85 + 0.15 * lip) + pool * (0.80 + 0.20 * depth)
    emit = np.clip(vivid * np.clip(gain, 0, 1)[..., None], 0, 1)

    # ---- relief and roughness
    height = knob * 0.6 + rim * 1.4 + lip * 0.4 - pool * 1.0 + (R.noise(0.3, 0.2, 3) - 0.5) * 0.3
    rough = np.clip(0.85 - 0.8 * pool - 0.25 * rim, 0.05, 1.0)
    return (np.clip(col, 0, 1).astype(np.float32), emit.astype(np.float32),
            height.astype(np.float32), rough.astype(np.float32), (R.C / na, R.w / nr))


if __name__ == "__main__":      # preview strip: python -I dallol_salt_texture.py out_prefix
    import sys
    col, emit, h, rough, _ = dallol(512, 8192)
    for name, a in (("col", col), ("emit", emit)):
        (a[:, :2048] * 255).astype(np.uint8).tofile(f"{sys.argv[1]}_{name}.rgb")
