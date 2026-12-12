"""Afar (Dallol) salt slope texture for the Crossed Spires roundabout, after the client's picture:
a wet, glossy salt slope - cream-white crust with a blue-grey water sheen, streaks and ripples
running round the ring (water flowing over the slope), pale yellow-tan staining, and bright green
mineral pools with darker green hearts and lime rims.

Made in ring coordinates (arc length x radius, periodic round the ring, so no seam) and resampled
onto the planar top-view projection the model uses. numpy only (runs in Blender's Python).

    rgb, height = afar_salt(n, half, r_in, r_out, seed)
rgb: n x n x 3 in 0..1, image row 0 = +Y (top of the plan); height: n x n for a normal map.
"""
import math
import numpy as np


def _smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def _periodic_noise(rng, shape, cells_r, cells_a):
    """Value noise on an (radius x angle) grid, periodic in angle, smooth-step interpolated."""
    nr, na = shape
    g = rng.random((cells_r + 2, cells_a)).astype(np.float32)
    g = np.concatenate([g, g[:, :1]], axis=1)                      # wrap round the ring
    tr = np.linspace(0, cells_r, nr, endpoint=False) + 0.5
    ta = np.linspace(0, cells_a, na, endpoint=False)
    ir = np.floor(tr).astype(int); fr = tr - ir
    ia = np.floor(ta).astype(int); fa = ta - ia
    fr = (fr * fr * (3 - 2 * fr))[:, None]; fa = (fa * fa * (3 - 2 * fa))[None, :]
    a = g[np.ix_(ir, ia)]; b = g[np.ix_(ir, ia + 1)]
    c = g[np.ix_(ir + 1, ia)]; d = g[np.ix_(ir + 1, ia + 1)]
    return (a * (1 - fa) + b * fa) * (1 - fr) + (c * (1 - fa) + d * fa) * fr


def _fbm(rng, shape, cells_r, cells_a, octaves=5, gain=0.5):
    out = np.zeros(shape, np.float32); amp = 1.0; tot = 0.0
    for o in range(octaves):
        out += amp * _periodic_noise(rng, shape, cells_r * 2 ** o, cells_a * 2 ** o)
        tot += amp; amp *= gain
    return out / tot


def afar_salt(n=2048, half=6.45, r_in=4.95, r_out=6.42, seed=7):
    rng = np.random.default_rng(seed)
    nr, na = 384, 4096
    width = r_out - r_in
    circ = 2 * math.pi * (r_in + r_out) / 2
    iso = circ / width                                             # angle cells per radial cell for round blobs
    def blobs(cr, octaves=5): return _fbm(rng, (nr, na), cr, max(2, int(round(cr * iso))), octaves)
    def streaks(cr, stretch, octaves=4): return _fbm(rng, (nr, na), cr, max(2, int(round(cr * iso / stretch))), octaves)

    R = np.linspace(r_in, r_out, nr)[:, None]
    rad = (R - r_in) / width                                       # 0 at the top edge, 1 at the foot

    # Base: cream salt with a cool water sheen in long streaks round the ring.
    sheen = streaks(3, 9)
    mott = blobs(4)
    base = np.array([0.90, 0.905, 0.86]) * (0.9 + 0.12 * mott[..., None])
    water = np.array([0.74, 0.82, 0.85])
    wmask = _smooth(0.4, 0.68, sheen)[..., None] * 0.7
    col = base * (1 - wmask) + water * wmask

    # Ripples / flow lines: thin bright rings, wobbling, broken up.
    warp = (streaks(2, 6) - 0.5) * 0.25
    ring = np.sin(2 * math.pi * (R * 9.0 + warp * 14))
    rip = np.exp(-((1 - ring) / 0.3) ** 2) * _smooth(0.4, 0.7, streaks(4, 5))
    fine = np.exp(-((1 - np.sin(2 * math.pi * (R * 23 + warp * 30))) / 0.15) ** 2) * 0.35 * _smooth(0.5, 0.75, streaks(8, 3))
    col = col * (1 - (rip * 0.45 + fine * 0.25)[..., None]) + np.array([0.97, 0.985, 0.98]) * (rip * 0.45 + fine * 0.25)[..., None]

    # Pale yellow-tan staining, softer and wider.
    tan = _smooth(0.5, 0.72, blobs(2, 3))[..., None] * 0.55
    col = col * (1 - tan) + np.array([0.86, 0.79, 0.56]) * tan

    # Green mineral pools: lime rim -> bright green -> dark green heart, some along the foot.
    g = blobs(2, 3) + 0.08 * rad - 0.02
    gfine = blobs(9, 2)
    gv = g + (gfine - 0.5) * 0.05
    rim = _smooth(0.50, 0.58, gv)[..., None]
    body = _smooth(0.55, 0.66, gv)[..., None]
    heart = _smooth(0.64, 0.80, gv)[..., None]
    col = col * (1 - rim * 0.8) + np.array([0.64, 0.80, 0.44]) * rim * 0.8
    col = col * (1 - body) + np.array([0.30, 0.62, 0.22]) * body
    col = col * (1 - heart * 0.85) + np.array([0.12, 0.40, 0.12]) * heart * 0.85
    # light caught on the wet green (the specular dapples in the picture)
    dap = _smooth(0.66, 0.8, blobs(6, 2))[..., None] * body * 0.4
    col = col * (1 - dap) + np.array([0.85, 0.95, 0.80]) * dap

    # A few rust-brown specks, as in the picture's warmer patches.
    rust = _smooth(0.78, 0.86, blobs(4, 3))[..., None] * 0.35
    col = col * (1 - rust) + np.array([0.70, 0.48, 0.32]) * rust

    height_p = rip * 0.6 + fine * 0.25 + (mott - 0.5) * 0.3 - body[..., 0] * 0.4

    # Resample ring -> plan (row 0 = +Y).
    coords = (np.arange(n) + 0.5) / n * 2 * half - half
    X, Y = np.meshgrid(coords, -coords)
    rr = np.hypot(X, Y); th = (np.arctan2(Y, X) / (2 * math.pi)) % 1.0
    fr = np.clip((rr - r_in) / width, 0, 1) * (nr - 1)
    fa = th * na
    i0 = np.floor(fr).astype(int); i1 = np.minimum(i0 + 1, nr - 1); wr = (fr - i0)[..., None]
    j0 = np.floor(fa).astype(int) % na; j1 = (j0 + 1) % na; wa = (fa - np.floor(fa))[..., None]
    def samp(P):
        P3 = P if P.ndim == 3 else P[..., None]
        out = (P3[i0, j0] * (1 - wa) + P3[i0, j1] * wa) * (1 - wr) + (P3[i1, j0] * (1 - wa) + P3[i1, j1] * wa) * wr
        return out if P.ndim == 3 else out[..., 0]
    rgb = samp(col.astype(np.float32))
    height = samp(height_p.astype(np.float32))
    return np.clip(rgb, 0, 1), height


if __name__ == "__main__":                                       # preview: python -I afar_salt_texture.py out.rgb
    import sys
    rgb, h = afar_salt(1024)
    (np.clip(rgb, 0, 1) * 255).astype(np.uint8).tofile(sys.argv[1])
