"""Shallow water over a height field: the current of the Gefersa river over its modelled stones.

raster_top(tri, shape, dx)      highest face seen from above, metres (nan where nothing is)
solve(bed, dx, q, seconds, ...) h, u, v after `seconds`: Audusse hydrostatic reconstruction (a lake at rest stays at rest, wet and
                                dry cells), HLL fluxes, Manning friction. Axis 0 = down the run (inflow at row 0, free outflow at the
                                last row), axis 1 = across. q = inflow in m3/s.
"""
import math
import numpy as np
from numba import njit, prange, set_num_threads, get_num_threads

G = 9.81; DRY = 1e-4


@njit(cache=True)
def _raster(t, ny, nx, dx, out):
    for k in range(len(t)):
        a, b, c = t[k, 0], t[k, 1], t[k, 2]
        y0 = max(0, int(math.ceil(min(a[0], b[0], c[0]) / dx - 0.5))); y1 = min(ny - 1, int(math.floor(max(a[0], b[0], c[0]) / dx - 0.5)))
        x0 = max(0, int(math.ceil(min(a[1], b[1], c[1]) / dx - 0.5))); x1 = min(nx - 1, int(math.floor(max(a[1], b[1], c[1]) / dx - 0.5)))
        det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-14: continue
        for i in range(y0, y1 + 1):
            for j in range(x0, x1 + 1):
                p = (i + 0.5) * dx - a[0]; r = (j + 0.5) * dx - a[1]
                w1 = (p * (c[1] - a[1]) - (c[0] - a[0]) * r) / det; w2 = ((b[0] - a[0]) * r - p * (b[1] - a[1])) / det
                if w1 >= -1e-6 and w2 >= -1e-6 and w1 + w2 <= 1 + 1e-6:
                    z = a[2] + w1 * (b[2] - a[2]) + w2 * (c[2] - a[2])
                    if not (out[i, j] >= z): out[i, j] = z


def raster_top(tri, shape, dx):
    """tri: (n, 3, 3) of (along, across, height)."""
    out = np.full(shape, np.nan); _raster(np.ascontiguousarray(tri, np.float64), shape[0], shape[1], dx, out); return out


@njit(cache=True)
def _flux(hl, ul, vl, hr, ur, vr):
    if hl < DRY and hr < DRY: return 0.0, 0.0, 0.0
    cl, cr = math.sqrt(G * hl), math.sqrt(G * hr)
    sl, sr = min(ul - cl, ur - cr, 0.0), max(ul + cl, ur + cr, 0.0)
    if sr - sl < 1e-9: return 0.0, 0.0, 0.0
    ql, qr = hl * ul, hr * ur
    f0 = (sr * ql - sl * qr + sl * sr * (hr - hl)) / (sr - sl)
    f1 = (sr * (ql * ul + 0.5 * G * hl * hl) - sl * (qr * ur + 0.5 * G * hr * hr) + sl * sr * (qr - ql)) / (sr - sl)
    return f0, f1, f0 * (vl if f0 >= 0 else vr)


@njit(cache=True, parallel=True)
def _step(b, h, u, v, H, U, V, dx, dt, n2):
    ny, nx = b.shape
    for i in prange(ny):
        for j in range(nx):
            hc, uc, vc, bc = h[i, j], u[i, j], v[i, j], b[i, j]; d0 = 0.0; d1 = 0.0; d2 = 0.0
            for s in range(4):
                ii = i + (1 if s == 0 else -1 if s == 1 else 0); jj = j + (1 if s == 2 else -1 if s == 3 else 0)
                sg = 1.0 if s in (0, 2) else -1.0; al = s < 2
                if jj < 0 or jj >= nx or ii < 0: hn, un, vn, bn = hc, (uc if not al else -uc), (vc if al else -vc), bc   # walls
                elif ii >= ny: hn, un, vn, bn = hc, uc, vc, bc                                                       # free outlet
                else: hn, un, vn, bn = h[ii, jj], u[ii, jj], v[ii, jj], b[ii, jj]
                bm = max(bc, bn); hm = max(0.0, hc + bc - bm); hp = max(0.0, hn + bn - bm)
                nc, tc, nn, tn = (sg * uc, vc, sg * un, vn) if al else (sg * vc, uc, sg * vn, un)
                f0, f1, f2 = _flux(hm, nc, tc, hp, nn, tn)
                f1 += 0.5 * G * (hc * hc - hm * hm)
                d0 += f0; 
                if al: d1 += sg * f1; d2 += f2
                else: d2 += sg * f1; d1 += f2
            hn_ = max(0.0, hc - dt / dx * d0)
            if hn_ < DRY: H[i, j] = hn_; U[i, j] = 0.0; V[i, j] = 0.0; continue
            un_ = (hc * uc - dt / dx * d1) / hn_; vn_ = (hc * vc - dt / dx * d2) / hn_
            sp = math.sqrt(un_ * un_ + vn_ * vn_); k = 1.0 / (1.0 + dt * G * n2 * sp / max(hn_, 0.004) ** (4.0 / 3.0))
            if sp * k > 5.0: k = 5.0 / sp
            H[i, j] = hn_; U[i, j] = un_ * k; V[i, j] = vn_ * k


@njit(cache=True)
def _cmax(h, u, v):
    m = 0.05
    for i in range(h.shape[0]):
        for j in range(h.shape[1]):
            if h[i, j] > DRY: m = max(m, max(abs(u[i, j]), abs(v[i, j])) + math.sqrt(G * h[i, j]))
    return m


def solve(bed, dx, q, seconds, level=None, manning=0.03, average=0.25, outlet=None, log=None):
    """Returns h, u, v averaged over the last `average` of the time (steady picture of a slightly unsteady stream), and the outflow m3/s.
    outlet: water level the last rows are held to (a run that ends in a basin or at a wall); without it the water leaves freely."""
    b = np.where(np.isfinite(bed), bed, np.nanmax(bed) + 2.0).astype(np.float64)
    h = np.zeros_like(b) if level is None else np.maximum(0.0, np.where(np.isfinite(level), level, -1e9) - b)
    u = np.zeros_like(b); v = np.zeros_like(b); H = h.copy(); U = u.copy(); V = v.copy(); t = 0.0; k = 0
    set_num_threads(min(get_num_threads(), 5 if b.size > 60000 else 1))   # small grids are faster on one core
    sh = np.zeros_like(b); sq = np.zeros_like(b); sr = np.zeros_like(b); w = 0.0; out = 0.0; dt = 0.0
    lo = np.sort(b[0])[max(1, b.shape[1] // 4)]; inlet = b[0] <= lo + 0.05   # the inflow goes into the lower part of the first rows
    while t < seconds:
        dt = min(0.22 * dx / _cmax(h, u, v), 0.004)   # every step: on dry ground the first wave is much faster than what was there
        if q > 0: h[:3, inlet] += q * dt / (3 * inlet.sum() * dx * dx)
        _step(b, h, u, v, H, U, V, dx, dt, manning * manning); h, H, u, U, v, V = H, h, U, u, V, v; t += dt; k += 1
        gone = float((h[-1] * u[-1]).sum()) * dx * dt
        if outlet is not None:
            e = h[-6:]; keep = np.minimum(e, np.maximum(0.0, outlet - b[-6:])); gone = float((e - keep).sum()) * dx * dx; h[-6:] = keep
        if t > seconds * (1 - average): sh += h * dt; sq += h * u * dt; sr += h * v * dt; out += gone; w += dt
        if log and k % 2000 == 0: log(f"t {t:.1f} s, step {k}, volume {h.sum() * dx * dx:.2f} m3")
    sh /= w; m = np.maximum(sh, 1e-6)
    return sh, np.where(sh > DRY, sq / w / m, 0), np.where(sh > DRY, sr / w / m, 0), out / w
