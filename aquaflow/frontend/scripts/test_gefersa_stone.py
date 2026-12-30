import numpy as np
from gefersa_stone import carve, split_long
from gefersa_river import smooth_normals

def sheet(n=12, d=0.25):
    x, z = np.meshgrid(np.arange(n) * d, np.arange(n) * d, indexing="ij"); v = np.column_stack([x.ravel(), 0 * x.ravel(), z.ravel()]); i = np.arange(n * n).reshape(n, n); a, b, c, e = i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel()
    return v, np.concatenate([np.column_stack([a, c, b]), np.column_stack([b, c, e])])

area = lambda v, f: np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1).sum() / 2

def test_splitting_keeps_the_surface_and_opens_no_cracks():
    v, f = sheet(); a = area(v, f)
    for _ in range(6): v, f, _m = split_long(v, f, lambda m: np.where(m[:, 0] < 1, 0.05, 0.2))
    assert abs(area(v, f) - a) < 1e-9; assert (np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])[:, 1] > 0).all()
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); u, k = np.unique(e, axis=0, return_counts=True); rim = v[u[k == 1]].reshape(-1, 6)
    assert k.max() == 2 and all(any(abs(r[c] - w) < 1e-9 and abs(r[c + 3] - w) < 1e-9 for c in (0, 2) for w in (0, 2.75)) for r in rim)

def test_stones_only_rise_and_have_one_number_each():
    v, f = sheet(); p, i, n, stone, gap = carve(v, f, smooth_normals, np.random.default_rng(1))
    assert p[:, 1].min() > -0.03 and 0.03 < p[:, 1].max() < 0.2; assert len(np.unique(stone)) > 12; assert (stone[i] == stone[i][:, :1]).all(); assert p[gap > 0.95, 1].mean() < p[gap == 0, 1].mean() * 0.5
