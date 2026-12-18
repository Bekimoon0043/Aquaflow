"""Ethernet pairs on board B: differential impedance on the outer layers, solved from the cross-section (2D field, finite differences).

Stack and material values are the ones a PCB maker publishes; the PCB maker that gets the order must confirm them with its own calculator.
"""
import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as la

import common as K

E0, C0 = 8.8541878128e-12, 299792458.0
MIL = 0.0254
STACK = [("L1 signal", "copper", 0.035), ("Prepreg 3313", 4.1, 0.0994), ("L2 ground", "copper", 0.0152), ("Core", 4.6, 0.55), ("L3 signal", "copper", 0.0152), ("Prepreg 2116", 4.16, 0.1088),
         ("L4 supply", "copper", 0.0152), ("Core", 4.6, 0.55), ("L5 ground", "copper", 0.0152), ("Prepreg 3313", 4.1, 0.0994), ("L6 signal", "copper", 0.035)]
T, MASK_BASE, MASK_TOP, ER_MASK, ETCH = 1.6 * MIL, 1.2 * MIL, 0.6 * MIL, 3.8, 0.7 * MIL      # finished 1 oz copper, solder mask, top of the track narrower
W, S = 0.14, 0.25       # mm, as routed: track width (base) and gap


def zdiff(w, s, h=0.0994, er=4.1, g=0.005, odd=True):
    """Odd-mode field of two tracks over a ground plane; the plane of symmetry is at 0 V. Returns the differential impedance in ohm."""
    X, Y = 1.6, 1.1
    nx, ny = int(X / g) + 1, int(Y / g) + 1
    x, y = np.arange(nx) * g, np.arange(ny) * g
    xc, yc = (x[:-1] + x[1:]) / 2, (y[:-1] + y[1:]) / 2        # material of every cell
    XX, YY = np.meshgrid(xc, yc)
    eps = np.ones_like(XX)
    eps[YY < h + MASK_BASE] = ER_MASK
    a, b = s / 2, s / 2 + w
    eps[(XX > a - MASK_TOP) & (XX < b + MASK_TOP) & (YY < h + T + MASK_TOP)] = ER_MASK
    eps[YY < h] = er
    Xn, Yn = np.meshgrid(x, y)
    f = np.clip((Yn - h) / T, 0, 1) * ETCH / 2
    cu = (Yn >= h - 1e-9) & (Yn <= h + T + 1e-9) & (Xn >= a + f - 1e-9) & (Xn <= b - f + 1e-9)
    wall = (Yn < g / 2) | (Xn < g / 2) | (Xn > X - g) | (Yn > Y - g)

    def cap(e):
        n = nx * ny
        idx = np.arange(n).reshape(ny, nx)
        p = np.pad(e, 1, mode="edge")
        ex = (p[:-1, 1:-1] + p[1:, 1:-1]) / 2       # links in x: cells below and above
        ey = (p[1:-1, :-1] + p[1:-1, 1:]) / 2       # links in y: cells left and right
        i = np.r_[idx[:, :-1].ravel(), idx[:-1, :].ravel()]
        j = np.r_[idx[:, 1:].ravel(), idx[1:, :].ravel()]
        v = np.r_[ex.ravel(), ey.ravel()]
        A = sp.coo_matrix((np.r_[-v, -v, v, v], (np.r_[i, j, i, j], np.r_[j, i, i, j])), shape=(n, n)).tocsr()
        u = np.where(cu, 1.0, 0.0).ravel()
        free = ~(cu | wall).ravel()
        u[free] = la.spsolve(A[free][:, free], -A[free][:, ~free] @ u[~free])
        return E0 * float(u @ (A @ u))               # F/m, from the field energy at 1 V
    c, c0 = cap(eps), cap(np.ones_like(eps))
    return 2 / (C0 * np.sqrt(c * c0)), c / c0


if __name__ == "__main__":
    z, ee = zdiff(W, S)
    rows = [[f"{w:.2f}", f"{s:.2f}", f"{zdiff(w, s)[0]:.1f}"] for w, s in ((0.12, 0.25), (0.13, 0.2), (0.14, 0.2), (0.14, 0.25), (0.16, 0.25), (0.16, 0.3))]
    tot = sum(t for _, _, t in STACK)
    ok = 90 <= z <= 110
    body = f"""**Result: {W} mm tracks with a {S} mm gap give {z:.0f} Ω differential (target 100 Ω ±10 %): {'OK' if ok else '**FAIL**'}.** CALC; the PCB maker must confirm it for its own stack.

## Stack of board B that the PCB maker must use or match

{K.table(["Layer", "Dielectric constant", "Thickness (mm)"], [[n, e if e != 'copper' else 'copper', f"{t:.4f}"] for n, e, t in STACK])}

Sum {tot:.2f} mm without solder mask; nominal board thickness 1.6 mm. Source: "JLC06161H-3313" on https://jlcpcb.com/impedance (layer thicknesses, dielectric constants 4.1 / 4.16 / 4.6; READ 2026-12-18).
Solder mask 1.2 mil on the laminate, 0.6 mil on copper, dielectric constant 3.8; outer copper 1.6 mil; top of a track 0.7 mil narrower than its base: the same maker's calculator guide (READ 2026-12-18).
The material there is standard FR-4 of that maker. This project asks for Tg 170: the maker must confirm the values for its Tg 170 laminate.

## Width and gap

{K.table(["Track (mm)", "Gap (mm)", "Differential impedance (Ω)"], rows)}

Method: 2D field of the cross-section, odd mode, 5 µm grid, solder mask and sloped track edges included. Effective dielectric constant {ee:.2f}. The maker's own calculator was NOT run: its page is interactive."""
    K.write("LCP-CAL-IMP", "impedance", "Ethernet pairs: stack and differential impedance", body)
    print("checks failed:", int(not ok))
    raise SystemExit(not ok)
