"""One river run of the Gefersa model as height grids and a solved flow.

python gefersa_read.py <npy folder> <out folder> <run> <from m> <to m> <flow m3/s> [seconds]
npy folder: gefersa_obj.py. Writes <out>/<run>.npz: origin, dir (x, z of the run's axis, downhill), side, dx, half, start, bed,
model (the modelled water level), h, u, v (along, across), q.
"""
import sys, os
import numpy as np
from gefersa_flow import raster_top, solve

# x0, x1, z0, z1 of each run in the model's own metres (y up)
BOX = {"S1": (1150, 1295, -748, -530), "S2": (1046, 1155, -748, -600), "S3": (936, 996, -748, -661), "S4": (947, 1033, -666, -604), "S5": (1051, 1137, -594, -532)}
SOLID = ["River_boulder_brown", "River_boulder_dark", "River_boulder_light", "River_bed_cobbles", "River_shell_concrete", "River_rock_banks_wet", "River_rock_banks",
         "River_crest_honed_basalt", "River_split_rock_face", "River_cast_rock_glide"] + [f"S{k}_green_{s}_bank" for k in range(1, 6) for s in ("road", "garden")]
HALF = 3.2   # m either side of the axis


def frame(v, f, box):
    """Axis of a run from its water: origin (x, z at the upstream end), dir downhill, side (across), length."""
    w = v[f].mean(1); w = w[(w[:, 0] > box[0]) & (w[:, 0] < box[1]) & (w[:, 2] > box[2]) & (w[:, 2] < box[3])]
    p = w[:, [0, 2]]; c = (p.min(0) + p.max(0)) / 2; q = p[::7]; _, _, vt = np.linalg.svd(q - q.mean(0), full_matrices=False); d = vt[0]
    s = (p - c) @ d
    if w[s < np.quantile(s, 0.1), 1].mean() < w[s > np.quantile(s, 0.9), 1].mean(): d = -d; s = -s
    side = np.array([-d[1], d[0]]); n = (p - c) @ side; return c + d * s.min() + side * (np.quantile(n, 0.01) + np.quantile(n, 0.99)) / 2, d, side, float(s.max() - s.min())


def local(v, f, o, d, side, s0, s1, half=HALF, pad=0.5):
    q = v[f]; rel = q[:, :, [0, 2]] - o; s = rel @ d; n = rel @ side
    k = (s.max(1) > s0 - pad) & (s.min(1) < s1 + pad) & (n.max(1) > -half - pad) & (n.min(1) < half + pad)
    return np.stack([s[k] - s0, n[k] + half, q[k][:, :, 1]], 2), k


def main():
    src, out, run = sys.argv[1:4]; s0, s1, q = map(float, sys.argv[4:7]); sec = float(sys.argv[7]) if len(sys.argv) > 7 else 40.0; dx = 0.05
    v = np.load(f"{src}/v.npy").astype(float); F = lambda k: np.load(f"{src}/f_{k}.npy")
    o, d, side, L = frame(v, F("River_pool_water"), BOX[run]); s1 = min(s1, L); shape = (int((s1 - s0) / dx), int(2 * HALF / dx))
    top = lambda names: raster_top(np.concatenate([local(v, F(k), o, d, side, s0, s1)[0] for k in names if os.path.exists(f"{src}/f_{k}.npy")]), shape, dx)
    bed, model = top(SOLID), top(["River_pool_water"])
    last = np.where(np.isfinite(model).any(1))[0][-1] - 1; bed, model = bed[:last], model[:last]   # the grid ends where the modelled water ends
    print(run, "length", round(L, 1), "grid", shape, "bed holes", int(np.isnan(bed).sum()), flush=True)
    h, u, w, qo = solve(bed, dx, q, sec, level=model + (float(sys.argv[8]) if len(sys.argv) > 8 else 0.08 if run in ("S1", "S2", "S3") else 0.03), outlet=float(np.nanmin(model[-20:])), log=lambda t: print(run, t, flush=True), manning=0.03 if run in ("S1", "S2", "S3") else 0.02)
    wet = h > 0.004; sp = np.hypot(u, w)[wet]
    print(run, f"out {qo * 1000:.1f} of {q * 1000:.0f} L/s | wet {wet.sum() * dx * dx:.0f} m2 | depth median {np.median(h[wet]):.3f} | speed median {np.median(sp):.2f}, 99 % {np.quantile(sp, 0.99):.2f} m/s", flush=True)
    os.makedirs(out, exist_ok=True); np.savez_compressed(f"{out}/{run}.npz", origin=o, dir=d, side=side, dx=dx, half=HALF, start=s0, bed=bed, model=model, h=h, u=u, v=w, q=q)


if __name__ == "__main__": main()
