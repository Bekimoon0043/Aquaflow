"""Track search for the relay contact side (decision DP-14 B): two outer layers only, no inner layers.

Every output and every common is searched on a 0.25 mm grid inside the contact areas. Outside these areas no contact copper is
allowed, and no low-voltage copper may come nearer than the reinforced distance. This is a proof of space, not a layout.
Method: negotiated congestion. Nets may first overlap at a price; the price grows until no two nets are too close.
"""
import heapq
import math

import numpy as np

G = 0.25
W_OUT, W_COM = 1.5, 2.4      # mm track width: 2 A output, 8 A common (70 um outer copper), PROPOSED
GAP_OWN, GAP_GRP = 2.5, 3.0  # mm: inside a group = the gap between the relay's own pins (5 mm pitch); group to group = basic insulation
VIA_R, VIA_COST = 0.8, 12.0
STEPS = [(1, 0, 1.0), (-1, 0, 1.0), (0, 1, 1.0), (0, -1, 1.0), (1, 1, 1.42), (1, -1, 1.42), (-1, 1, 1.42), (-1, -1, 1.42)]


class Router:
    """areas: [(x0, y0, x1, y1)] where contact copper may be. pads: [(net, group, x, y, r)] through both layers.
    Pads of the group "pole" are terminal pins: their pitch of 5.08 mm fixes the gap, so GAP_OWN counts there."""

    def __init__(self, areas, pads, x0, y0, keep=()):
        self.areas, self.pads, self.keep = areas, pads, keep      # keep: (x, y, r) free of copper, for example screws
        self.x0, self.y0 = x0 % G, y0 % G
        self.nx, self.ny = int(max(a[2] for a in areas) / G) + 2, int(max(a[3] for a in areas) / G) + 2
        self.X = self.x0 + G * np.arange(self.nx)[:, None]
        self.Y = self.y0 + G * np.arange(self.ny)[None, :]
        self.rounds = 0
        self.paths = {}      # net -> (group, width, [runs: (layer, cells)], [via cells])

    def xy(self, i, j):
        return self.x0 + i * G, self.y0 + j * G

    def cell(self, x, y):
        return round((x - self.x0) / G), round((y - self.y0) / G)

    def hard(self, net, grp, hw):
        ok = np.ones((self.nx, self.ny), bool)
        for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (.7, .7), (.7, -.7), (-.7, .7), (-.7, -.7)):
            x, y = self.X + hw * dx, self.Y + hw * dy
            ok &= np.logical_or.reduce([(x >= a[0] - 1e-6) & (x <= a[2] + 1e-6) & (y >= a[1] - 1e-6) & (y <= a[3] + 1e-6) for a in self.areas])
        for x, y, r in self.keep:
            ok &= np.hypot(self.X - x, self.Y - y) >= r + hw - 1e-6
        for n, g, x, y, r in self.pads:
            if n != net:
                ok &= np.hypot(self.X - x, self.Y - y) >= r + hw + (GAP_OWN if g in (grp, "pole") else GAP_GRP) - 1e-6
        return ok

    def stamp(self, out, cells, r):
        n = int(r / G) + 1
        for i, j in cells:
            a, b, c, d = max(0, i - n), min(self.nx, i + n + 1), max(0, j - n), min(self.ny, j + n + 1)
            out[a:b, c:d] |= np.hypot(self.X[a:b] - self.X[i, 0], self.Y[:, c:d] - self.Y[0, j]) < r - 1e-6

    def near(self, net, grp, hw):
        """Number of other nets that are too close, per layer and cell."""
        t = np.zeros((2, self.nx, self.ny))
        for n, (g, w, runs, vias) in self.paths.items():
            if n == net:
                continue
            m = np.zeros((2, self.nx, self.ny), bool)
            r = hw + (GAP_OWN if g == grp else GAP_GRP)
            for L, cells in runs:
                self.stamp(m[L], cells, r + w / 2)
            for L in (0, 1):
                self.stamp(m[L], vias, r + VIA_R)
            t += m
        return t

    def route(self, net, grp, points, w, pen, hist):
        hw = w / 2
        ok = self.hard(net, grp, hw)
        cost = 1 + pen * self.near(net, grp, hw) + hist
        own = np.zeros((self.nx, self.ny), bool)
        for n, _, x, y, r in self.pads:
            if n == net:
                own |= np.hypot(self.X - x, self.Y - y) <= r
        pts = [self.cell(*p) for p in points]
        ok[tuple(np.array(pts).T)] = True
        okl, cl, ownl = ok.tolist(), cost.tolist(), own.tolist()
        tree, runs, vias = {(0, *pts[0]), (1, *pts[0])}, [], []
        for ti, tj in pts[1:]:
            h = lambda i, j: math.hypot(i - ti, j - tj)
            q = [(h(c[1], c[2]), 0.0, c, c) for c in tree]
            heapq.heapify(q)
            prev, end = {}, None
            while q:
                _, d, c, p = heapq.heappop(q)
                if c in prev:
                    continue
                prev[c] = p
                L, i, j = c
                if (i, j) == (ti, tj):
                    end = c
                    break
                for di, dj, co in STEPS:
                    a, b = i + di, j + dj
                    if 0 <= a < self.nx and 0 <= b < self.ny and okl[a][b] and (L, a, b) not in prev:
                        nd = d + co * cl[L][a][b]
                        heapq.heappush(q, (nd + h(a, b), nd, (L, a, b), c))
                if (1 - L, i, j) not in prev:
                    nd = d + (0.0 if ownl[i][j] else VIA_COST + pen * (cost[1 - L, i, j] > 1) * 2)
                    heapq.heappush(q, (nd + h(i, j), nd, (1 - L, i, j), c))
            if end is None:
                return False
            path = [end]
            while prev[path[-1]] != path[-1]:
                path.append(prev[path[-1]])
            tree |= set(path)
            cur = [path[0][1:]]
            for a, b in zip(path, path[1:]):
                if a[0] != b[0]:
                    runs.append((a[0], cur)); cur = []
                    if not ownl[a[1]][a[2]]:
                        vias.append(a[1:])
                cur.append(b[1:])
            runs.append((path[-1][0], cur))
        self.paths[net] = (grp, w, runs, vias)
        return True

    def conflicts(self):
        out = []
        for n, (g, w, runs, vias) in self.paths.items():
            t = self.near(n, g, w / 2)
            tv = self.near(n, g, VIA_R) if vias else None
            hit = [(L, i, j) for L, cells in runs for i, j in cells if t[L, i, j]] + [(L, i, j) for i, j in vias for L in (0, 1) if tv[L, i, j]]
            if hit:
                out.append((n, hit))
        return out

    def solve(self, nets, rounds=70):
        """nets: [(net, group, points, width)]. Returns the names of nets without a legal path."""
        hist = np.zeros((2, self.nx, self.ny))
        todo, pen = list(nets), 0.5
        for k in range(rounds):
            for n in todo:
                if not self.route(*n, pen, hist):
                    return [n[0] + " (no path at all)"]
            bad = self.conflicts()
            if not bad:
                self.rounds = k + 1
                return []
            for _, hit in bad:
                for c in hit:
                    hist[c] += 1.0
            names = {b[0] for b in bad}
            todo = [n for n in nets if n[0] in names or k % 4 == 3]
            pen = min(pen * 1.15, 12)
        self.rounds = rounds
        return [b[0] for b in bad]

    def measured(self):
        """Smallest copper gap between different nets, measured again from the result: (same group, group to group). Pin to pin is not counted."""
        it = [(n, g, L, w / 2, np.array([self.xy(*c) for c in cells])) for n, (g, w, runs, _) in self.paths.items() for L, cells in runs if cells] + \
             [(n, g, L, VIA_R, np.array([self.xy(*c)])) for n, (g, _, _, vias) in self.paths.items() for c in vias for L in (0, 1)]
        pads = [(n, g, L, r, np.array([(x, y)])) for n, g, x, y, r in self.pads for L in (0, 1)]
        m = {True: 99.0, False: 99.0}
        for i, a in enumerate(it):
            for b in it[i + 1:] + pads:
                if a[0] != b[0] and a[2] == b[2]:
                    d = np.sqrt(((a[4][:, None] - b[4][None]) ** 2).sum(-1)).min() - a[3] - b[3]
                    k = a[1] == b[1] or b[1] == "pole"
                    m[k] = min(m[k], float(d))
        return m[True], m[False]

    def lines(self):
        """[(net, layer, width, [(x, y), ...])] with the corner points only, and [(net, x, y)] for vias."""
        out, via = [], []
        for n, (_, w, runs, vias) in self.paths.items():
            for L, c in runs:
                p = [self.xy(*q) for q in c]
                k = [p[0]] + [b for a, b, d in zip(p, p[1:], p[2:]) if abs((b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0])) > 1e-6] + [p[-1]]
                if len(p) > 1:
                    out.append((n, L, w, k))
            via += [(n, *self.xy(*c)) for c in vias]
        return out, via
