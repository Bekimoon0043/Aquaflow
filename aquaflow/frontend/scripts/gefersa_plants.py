"""Plants of the Gefersa river banks as plain meshes: dict kind -> list of parts (pos, idx, normal, uv, colour, material key), z... y up, metres, foot at 0.
Real blades and petals (vertex colours) for grasses, agapanthus, red hot poker and fern; leaf cards (foliage_*.png) for shrubs and trees."""
import math
import numpy as np

lin = lambda *c: np.array([((v / 255 + 0.055) / 1.055) ** 2.4 if v > 10 else v / 3294.6 for v in c])
unit = lambda a: a / (np.linalg.norm(a) or 1.0)
UP = np.array([0, 1.0, 0])


class Part:
    def __init__(s, mat): s.p, s.i, s.n, s.t, s.c, s.mat, s.k = [], [], [], [], [], mat, 0
    def add(s, p, i, n, t, c):
        s.p.append(np.asarray(p, float)); s.i.append(np.asarray(i, int) + s.k); s.n.append(np.asarray(n, float)); s.t.append(np.asarray(t, float)); s.c.append(np.asarray(c, float)); s.k += len(p)
    def done(s): return tuple(np.concatenate(x) for x in (s.p, s.i, s.n, s.t, s.c)) + (s.mat,)


def blade(P, base, az, length, width, lean, bend, c0, c1, seg=4, fold=0.25):
    """An arching leaf: leans out by `lean` rad at the foot and bends over by `bend` more to the tip."""
    d = np.array([math.cos(az), 0, math.sin(az)]); side = np.array([-math.sin(az), 0, math.cos(az)]); q = np.array(base, float); pos, nrm, col, uv = [], [], [], []
    for k in range(seg + 1):
        t = k / seg; a = lean + bend * t ** 1.4; dr = d * math.sin(a) + UP * math.cos(a); nn = unit(-d * math.cos(a) + UP * math.sin(a)); w = width * 0.5 * min(1, 0.55 + 1.6 * t) * (1 - t ** 2.6)
        n2 = unit(nn * 0.55 + UP * 0.75); c = c0 + (c1 - c0) * t
        for sg in (-1, 1): pos.append(q + side * w * sg + nn * (-fold * w)); nrm.append(unit(n2 + side * sg * 0.35)); col.append(c); uv.append((0, 0))
        q = q + dr * length / seg
    i = []
    for k in range(seg): a = 2 * k; i += [(a, a + 1, a + 3), (a, a + 3, a + 2)]
    P.add(pos, i, nrm, uv, col); return q


def stem(P, base, az, length, r, lean, c):
    d = np.array([math.cos(az), 0, math.sin(az)]); top = np.array(base) + length * (d * math.sin(lean) + UP * math.cos(lean)); a = np.array([1.0, 0, 0]); b = np.array([0, 0, 1.0]); pos, nrm = [], []
    for q in (np.array(base, float), top):
        for k in range(4): v = a * math.cos(k * math.pi / 2) + b * math.sin(k * math.pi / 2); pos.append(q + v * r); nrm.append(unit(v + UP * 0.4))
    i = []
    for k in range(4): m = (k + 1) % 4; i += [(k, m, 4 + m), (k, 4 + m, 4 + k)]
    P.add(pos, i, nrm, np.zeros((8, 2)), np.tile(c, (8, 1))); return top


def petal(P, c, d, up, L, w, c0, c1):
    s = unit(np.cross(d, up) + 1e-6); n = unit(np.cross(s, d)); n = n if n[1] >= 0 else -n
    P.add([c, c + d * L * 0.6 + s * w / 2, c + d * L, c + d * L * 0.6 - s * w / 2], [(0, 1, 2), (0, 2, 3)], [unit(n + 0.5 * UP + 0.3 * d)] * 4, np.zeros((4, 2)), [c0, c1, c1, c1])


def grass(seed, n, L, w, cols, spread=0.10, bend=(0.9, 1.9), seg=4):
    r = np.random.default_rng(seed); P = Part("blade")
    for k in range(n):
        az = r.uniform(0, 6.283); rr = spread * math.sqrt(r.random()); c = cols[r.integers(len(cols))] * r.uniform(0.75, 1.2)
        blade(P, (rr * math.cos(az), 0, rr * math.sin(az)), az + r.normal() * 0.5, r.uniform(*L), r.uniform(*w), r.uniform(0.03, 0.42), r.uniform(*bend), c * 0.42, c, seg)
    return [P.done()]


G1, G2, G3, G4 = lin(98, 118, 58), lin(76, 100, 50), lin(134, 142, 82), lin(58, 82, 44)


def agapanthus(seed, heads=4):
    r = np.random.default_rng(seed); P = Part("blade")
    for k in range(34):
        az = r.uniform(0, 6.283); c = (G2, G4, G1)[r.integers(3)] * r.uniform(0.85, 1.15); blade(P, (0.07 * math.cos(az), 0, 0.07 * math.sin(az)), az, r.uniform(0.38, 0.62), r.uniform(0.022, 0.036), r.uniform(0.1, 0.5), r.uniform(1.1, 1.9), c * 0.5, c, 5)
    for h in range(heads):
        az = r.uniform(0, 6.283); top = stem(P, (0.05 * math.cos(az), 0, 0.05 * math.sin(az)), az, r.uniform(0.68, 0.95), 0.0055, r.uniform(0.02, 0.22), lin(96, 134, 62)); R = r.uniform(0.065, 0.085)
        for k in range(46):
            d = unit(r.normal(size=3) + [0, 0.35, 0]); q = top + d * R * r.uniform(0.75, 1.05); hue = r.uniform(0, 1); c1 = lin(120, 112, 180) * (1 - hue) + lin(158, 152, 208) * hue; e1 = unit(np.cross(d, [0.3, 0.5, 0.8])); e2 = np.cross(d, e1)
            for j in range(5): a = j * 1.2566 + hue; petal(P, q - d * 0.012, unit(d * 0.75 + e1 * math.cos(a) + e2 * math.sin(a)), d, 0.026, 0.011, lin(88, 78, 152), c1)
    return [P.done()]


def poker(seed, heads=4):
    r = np.random.default_rng(seed); P = Part("blade")
    for k in range(46):
        az = r.uniform(0, 6.283); c = (G1, G2, G3)[r.integers(3)] * r.uniform(0.8, 1.1); blade(P, (0.08 * math.cos(az), 0, 0.08 * math.sin(az)), az, r.uniform(0.5, 0.9), r.uniform(0.011, 0.019), r.uniform(0.05, 0.4), r.uniform(0.7, 1.9), c * 0.45, c, 5)
    for h in range(heads):
        az = r.uniform(0, 6.283); L = r.uniform(0.75, 1.05); top = stem(P, (0.06 * math.cos(az), 0, 0.06 * math.sin(az)), az, L, 0.007, r.uniform(0.0, 0.16), lin(108, 120, 60)); H = r.uniform(0.13, 0.19)
        for k in range(150):
            t = k / 149; a = k * 2.39996; R = 0.024 * math.sin(math.pi * (0.16 + 0.80 * t)) ** 0.7; d = np.array([math.cos(a), 0, math.sin(a)]); c = lin(236, 170, 54) * max(0, 1 - 3.2 * t) + lin(222, 72, 30) * min(1, 3.2 * t)
            petal(P, top + UP * H * t + d * R * 0.5, unit(d * 0.75 - UP * (0.85 - 0.9 * t)), UP, 0.034 * (1 - 0.45 * t), 0.009, c * 0.8, c)
    return [P.done()]


def fern(seed):
    r = np.random.default_rng(seed); P = Part("blade")
    for k in range(13):
        az = k * 6.283 / 13 + r.normal() * 0.2; L = r.uniform(0.34, 0.55); q = np.zeros(3); d = np.array([math.cos(az), 0, math.sin(az)]); s = np.array([-math.sin(az), 0, math.cos(az)]); a = r.uniform(0.3, 0.6); N = 17; c = (G1 if k % 2 else G2) * r.uniform(0.9, 1.15)
        for j in range(N):
            t = j / N; a += 1.25 / N; dr = d * math.sin(a) + UP * math.cos(a); q = q + dr * L / N; w = 0.10 * math.sin(math.pi * (0.12 + 0.86 * t)) ** 0.9
            for sg in (-1, 1): petal(P, q, unit(s * sg + dr * 0.35 - UP * 0.12), UP, w, L / N * 1.15, c * 0.55, c)
    return [P.done()]


def cards(seed, n, C, R, size, mat, shell=0.4, up=0.3, y0=None):
    r = np.random.default_rng(seed); P = Part(mat); out = []
    for k in range(n):
        dv = unit(r.normal(size=3) + UP * up); rr = r.random() ** shell; p = C + dv * R * rr; nn = unit(dv * 0.5 + r.normal(size=3) * 0.7); o = unit(p - C + UP * 0.3); v = unit(o - nn * (o @ nn)); u = np.cross(v, nn); s = size * r.uniform(0.75, 1.2); sh = (0.40 + 0.60 * rr) * (0.72 + 0.28 * (p[1] - C[1] + R[1]) / (2 * R[1])) * r.uniform(0.85, 1.1)
        b = p - v * s * 0.35; P.add([b - u * s / 2, b + u * s / 2, b + u * s / 2 + v * s, b - u * s / 2 + v * s], [(0, 1, 2), (0, 2, 3)], [unit(o * 0.85 + UP * 0.25)] * 4, [(0.02, 1), (0.98, 1), (0.98, 0), (0.02, 0)], [np.array([sh, sh, sh * 0.95])] * 4); out.append((p + dv * s * 0.35, dv))
    return P, out


def shrub(seed, H, n, mat, flower=None, nf=0, size=0.42):
    C, R = np.array([0, H * 0.45, 0]), np.array([H * 0.62, H * 0.5, H * 0.62]); P, _ = cards(seed, n, C, R, H * size, mat); res = [P.done()]
    if flower is not None:
        r = np.random.default_rng(seed + 99); F = Part("blade")
        for k in range(nf):
            d = unit(r.normal(size=3) + UP * 0.7); q = C + d * R * r.uniform(1.0, 1.22); e1 = unit(np.cross(d, [0.3, 0.2, 0.9])); e2 = np.cross(d, e1); s = r.uniform(0.017, 0.026); c = flower * r.uniform(0.85, 1.05)
            for j in range(7): a = j * 0.8976 + k; petal(F, q, unit(e1 * math.cos(a) + e2 * math.sin(a) + d * 0.35), d, s, s * 0.62, c * 0.8, c)
            petal(F, q + d * 0.004, e1, d, 0.008, 0.012, lin(214, 160, 30), lin(214, 160, 30))
        res.append(F.done())
    return res


def tube(P, pts, rad, sides=7, tile=1.2):
    pts = [np.array(p, float) for p in pts]; pos, nrm, uv, i = [], [], [], []; L = 0
    for k, p in enumerate(pts):
        d = unit(pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]); a = unit(np.cross(d, [0.3, 0.2, 1.0])); b = np.cross(d, a); L += np.linalg.norm(p - pts[k - 1]) if k else 0
        for j in range(sides + 1): t = 6.28319 * j / sides; v = a * math.cos(t) + b * math.sin(t); pos.append(p + v * rad[k]); nrm.append(v); uv.append((j / sides * max(1, round(6.283 * rad[0] / tile * 2)) * 0.5, L / tile))
    for k in range(len(pts) - 1):
        for j in range(sides): q = k * (sides + 1) + j; i += [(q, q + sides + 1, q + 1), (q + 1, q + sides + 1, q + sides + 2)]
    P.add(pos, i, nrm, uv, np.full((len(pos), 3), 0.85))


def tree(seed, H, cr, n, size, mat):
    r = np.random.default_rng(seed); W = Part("bark"); r0 = 0.012 * H + 0.05; tr = [np.array([r.normal() * 0.05 * k, H * 0.8 * k / 6, r.normal() * 0.05 * k]) for k in range(7)]; tube(W, tr, [r0 * (1.2 - 0.95 * k / 6) for k in range(7)], 9)
    C, R = np.array([0, H * 0.66, 0]), np.array([cr, H * 0.34, cr])
    for b in range(8):
        az = b * 0.7854 + r.normal() * 0.3; el = math.radians(r.uniform(30, 60)); d = np.array([math.cos(az) * math.cos(el), math.sin(el), math.sin(az) * math.cos(el)]); s = tr[2 + b % 3]; L = cr * r.uniform(0.75, 1.0)
        tube(W, [s, s + d * L * 0.5 + r.normal(size=3) * 0.08, s + d * L], [r0 * 0.45, r0 * 0.26, r0 * 0.06], 5)
    P, _ = cards(seed + 5, n, C, R, size, mat, 0.42, 0.2); return [P.done(), W.done()]


def library():
    return {"grass_a": grass(1, 80, (0.35, 0.72), (0.005, 0.009), [G1, G2, G3]), "grass_b": grass(2, 70, (0.45, 0.95), (0.005, 0.010), [G1, G3], 0.12, (0.6, 1.6)), "sedge": grass(3, 60, (0.25, 0.5), (0.007, 0.012), [G2, G4], 0.09, (1.2, 2.2)),
            "cover": grass(4, 46, (0.08, 0.20), (0.005, 0.010), [G1, G2, G4], 0.16, (0.6, 1.7), 2), "agapanthus": agapanthus(5), "agapanthus_b": agapanthus(6, 2), "poker": poker(7), "poker_b": poker(8, 2), "fern": fern(9),
            "shrub": shrub(10, 0.95, 90, "bush"), "shrub_b": shrub(11, 0.7, 70, "broadleaf"), "yellow": shrub(12, 0.55, 60, "bush", lin(246, 206, 44), 46), "white": shrub(13, 0.6, 66, "broadleaf", lin(244, 242, 236), 60),
            "tree_a": tree(14, 7.0, 2.3, 260, 1.05, "light"), "tree_b": tree(15, 8.5, 2.9, 330, 1.15, "broadleaf")}


if __name__ == "__main__":
    for k, v in library().items(): print(k, sum(len(p[1]) for p in v), "triangles")
