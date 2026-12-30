"""Smooth rock banks carved into natural fitted stones: every stone bulges out of the old surface, joints stay on it (so water still meets rock)."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree


def split_long(v, f, limit):
    """One pass: halve every edge longer than limit(midpoints); neighbours split alike, so no cracks open."""
    e = np.sort(np.stack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]], 1).reshape(-1, 2), 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.reshape(-1, 3)
    mid = (v[u[:, 0]] + v[u[:, 1]]) / 2; cut = np.linalg.norm(v[u[:, 0]] - v[u[:, 1]], axis=1) > limit(mid)
    if not cut.any(): return v, f, False
    new = np.full(len(u), -1); new[cut] = len(v) + np.arange(cut.sum()); m = new[inv]; out = []
    for code in range(8):
        on = [(code >> k) & 1 for k in range(3)]; t = np.all((m >= 0) == np.array(on, bool), axis=1)
        if not t.any(): continue
        F, M = f[t], m[t]; n = sum(on)
        if n == 0: out.append(F)
        elif n == 3: out += [np.column_stack([F[:, 0], M[:, 0], M[:, 2]]), np.column_stack([M[:, 0], F[:, 1], M[:, 1]]), np.column_stack([M[:, 2], M[:, 1], F[:, 2]]), M]
        else:   # turn the triangle so that edge 0 (0-1) is cut and, with two cuts, edge 1 (1-2) too
            r = on.index(1) if n == 1 else next(k for k in range(3) if on[k] and on[(k + 1) % 3]); F, M = np.roll(F, -r, 1), np.roll(M, -r, 1)
            if n == 1: out += [np.column_stack([F[:, 0], M[:, 0], F[:, 2]]), np.column_stack([M[:, 0], F[:, 1], F[:, 2]])]
            else: out += [np.column_stack([M[:, 0], F[:, 1], M[:, 1]]), np.column_stack([F[:, 0], M[:, 0], M[:, 1]]), np.column_stack([F[:, 0], M[:, 1], F[:, 2]])]
    return np.concatenate([v, mid[cut]]), np.concatenate(out), True


def noise(p, size, rng, vol={}):
    """Smooth noise about -1..1, features `size` metres."""
    if "a" not in vol: a = ndimage.gaussian_filter(np.random.default_rng(5).normal(size=(48,) * 3), 1.0, mode="wrap"); vol["a"] = a / a.std() / 2
    return ndimage.map_coordinates(vol["a"], (p / size * 2.0 + 100.3).T % 48, order=1, mode="grid-wrap")


def carve(v, f, normals, rng, size=0.52, joint=0.055, rise=(0.03, 0.085)):
    """-> v, f, normal, stone number of each vertex, joint 0..1 (1 in a joint). normals(v, f): smooth normals."""
    for _ in range(3):   # an even net first, so the stones are spread over the surface and not over its triangles
        v, f, more = split_long(v, f, lambda m: np.full(len(m), 0.16))
        if not more: break
    order = rng.permutation(len(v)); tree = cKDTree(v[order]); off = np.zeros(len(v), bool); seeds = []
    for k in range(len(v)):
        if off[k]: continue
        seeds.append(v[order[k]]); off[tree.query_ball_point(v[order[k]], size * rng.uniform(0.72, 1.25))] = True
    seeds = np.array(seeds); st = cKDTree(seeds); n = len(seeds)
    warp = lambda p: p + 0.07 * np.column_stack([noise(p + o, 0.35, rng) for o in (0.0, 7.7, 15.1)]) + 0.018 * np.column_stack([noise(p + o, 0.09, rng) for o in (3.0, 9.7, 21.1)])
    def cell(p):
        q = warp(p); d, i = st.query(q, k=2); gap = np.linalg.norm(seeds[i[:, 0]] - seeds[i[:, 1]], axis=1); return i[:, 0], (d[:, 1] ** 2 - d[:, 0] ** 2) / (2 * np.maximum(gap, 1e-6))
    for _ in range(7):
        v, f, more = split_long(v, f, lambda m: np.where(cell(m)[1] < joint * 1.5, 0.034, 0.085))
        if not more: break
    c, e = cell(v); nn = normals(v, f); t = np.clip(e / joint, 0, 1); up = np.sqrt(1 - (1 - t) ** 2); tilt = rng.normal(size=(n, 3)) * 0.07; high = rng.uniform(*rise, n)
    h = up * np.maximum(0.012, high[c] + np.sum((v - seeds[c]) * tilt[c], 1) + 0.012 * noise(v, 0.16, rng) + 0.005 * noise(v, 0.05, rng))
    v = v + nn * h[:, None]; nn = normals(v, f); gap = 1 - np.clip(e / (joint * 0.55), 0, 1)
    mid = c[f]; own = np.where(mid[:, 1] == mid[:, 2], mid[:, 1], mid[:, 0])   # a face belongs to the stone of most of its corners
    key = f.ravel().astype(np.int64) * n + own.repeat(3); _, first, inv = np.unique(key, return_index=True, return_inverse=True); src = f.ravel()[first]
    return v[src], inv.reshape(-1, 3), nn[src], own.repeat(3)[first], gap[src]
