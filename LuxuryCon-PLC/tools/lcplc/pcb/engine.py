"""Layout engine of the seven boards. Runs in KiCad's own Python (module pcbnew).

1. reads the circuit data (kicad/sheets.py) and the footprints,
2. puts the parts with a fixed place (terminals, relays, modules, ICs) where boards.py says,
3. finds a free place for every other part: right area, right side, shortest connections,
4. draws zones, keep-outs, fixed tracks and writes the .kicad_pcb.
Coordinates in mm from the top left corner of the board, seen from the front, as in the placement plans.
"""
import hashlib
import json
import os
import re
import sys
import uuid

import numpy as np
import pcbnew as P

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.dirname(HERE)
for _d in (os.path.join(TOOLS, "kicad"), os.path.join(TOOLS, "calc"), TOOLS, HERE):
    if _d not in sys.path:
        sys.path.insert(0, _d)
import gen  # noqa: E402
import parts as LIB  # noqa: E402
import sheets as SH  # noqa: E402

ROOT = os.path.abspath(os.path.join(TOOLS, "..", ".."))
KI = os.path.join(ROOT, "03_PCB_Design", "KiCad")
STOCK = os.path.abspath(os.path.join(os.path.dirname(sys.executable), "..", "share", "kicad", "footprints"))
NS = uuid.UUID("6f1c0d3e-2b7a-5c11-9a52-4c43504c4334")
OX, OY = 50.0, 50.0        # place of the board on the KiCad sheet
G = 0.2                    # placement grid, mm
F, B = "F", "B"
PLANE = ("M", "M_F")
MM = P.FromMM


def vec(x, y):
    return P.VECTOR2I(MM(float(x) + OX), MM(float(y) + OY))


def load_fp(name):
    lib, fp = name.split(":")
    d = os.path.join(KI, "lib", "LC_PLC.pretty") if lib == "LC_PLC" else os.path.join(STOCK, lib + ".pretty")
    f = P.FootprintLoad(d, fp)
    if f is None:
        raise RuntimeError("footprint not found: " + name)
    f.SetFPID(P.LIB_ID(lib, fp))
    return f


_SCRATCH = []


def posed(name, side, rot):
    """Footprint at the origin, on a scratch board (Flip needs a board)."""
    if not _SCRATCH:
        _SCRATCH.append(P.CreateEmptyBoard())
    f = load_fp(name)
    _SCRATCH[0].Add(f)
    f.SetPosition(P.VECTOR2I(0, 0))
    if side == B:
        f.Flip(P.VECTOR2I(0, 0), P.FLIP_DIRECTION_LEFT_RIGHT)
    f.SetOrientationDegrees(rot)
    return f


def through(p, side):
    """Pad that also needs room on the other side: through-hole pins and thermal pads with vias."""
    return p.GetAttribute() in (P.PAD_ATTRIB_PTH, P.PAD_ATTRIB_NPTH) or p.IsOnLayer(P.B_Cu if side == F else P.F_Cu)


class Geo:
    """Pads and courtyard of a footprint for every rotation and side, relative to the footprint origin."""
    cache = {}

    def __init__(self, name):
        self.v, self.tht = {}, False
        for side in (F, B):
            for rot in (0, 90, 180, 270):
                f = posed(name, side, rot)
                pads = [(p.GetNumber(), p.GetPosition().x / 1e6, p.GetPosition().y / 1e6) for p in f.Pads() if p.GetNumber()]
                self.tht |= any(through(p, side) for p in f.Pads())
                c = f.GetCourtyard(P.F_CrtYd if side == F else P.B_CrtYd)
                if c.OutlineCount():
                    b = c.BBox()
                else:
                    b = f.GetBoundingBox(False)
                box = (b.GetLeft() / 1e6, b.GetTop() / 1e6, b.GetRight() / 1e6, b.GetBottom() / 1e6)
                self.v[side, rot] = (pads, box)

    @classmethod
    def get(cls, name):
        if name not in cls.cache:
            cls.cache[name] = cls(name)
        return cls.cache[name]


class Layout:
    def __init__(self, name, w, h, layers):
        self.name, self.w, self.h, self.layers = name, w, h, layers
        self.title, self.sheets, self.copper = SH.PROJECTS[name]
        self.parts, self.sheet, self.block = {}, {}, {}
        pin = self._netlist()
        self.nets = {}
        for s in self.sheets:
            for bi, (_, _, items) in enumerate(SH.S[s].blocks):
                for it in items:
                    for p in self._parts(it):
                        self.parts[p.ref], self.sheet[p.ref], self.block[p.ref] = p, s, (s, bi)
                        p.full = {k: pin.get((p.ref, k)) for k in p.pins}
                        for k, n in p.full.items():
                            if n:
                                self.nets.setdefault(n, []).append((p.ref, k))
        self.pos = {}                      # ref: (x, y, rot, side) of the footprint origin
        self.fixed = set()
        nx, ny = int(round(w / G)), int(round(h / G))
        self.occ = {s: np.zeros((ny, nx), bool) for s in (F, B)}
        self.region, self.dom_of, self.zones, self.keep, self.cuts, self.tracks, self.texts, self.classes = {}, {}, [], [], [], [], [], {}
        self.planes, self.vias, self.pairs, self.route_layers, self.dru = [], [], [], {"F": (100, 0), "B": (100, 0)}, ""
        self.edge = 0.45        # mm, router: copper to the board edge
        self.sheet_dom = {}                # sheet: own area for its logic parts
        self.margin, self.sides, self.prefer, self.fast = 0.1, {}, {}, layers == 4

    def _netlist(self):
        """{(ref, pin): net} from the netlist that KiCad exported from the schematic (kicad/build.py)."""
        t = open(os.path.join(KI, "export", self.name, self.name + ".net"), encoding="utf-8").read()
        t = t[t.index("(nets"):]
        out = {}
        for m in re.split(r"\(net\s", t)[1:]:
            name = re.search(r'\(name "((?:[^"\\]|\\.)*)"', m).group(1)
            for r, k in re.findall(r'\(node\s+\(ref "([^"]+)"\)\s+\(pin "([^"]+)"\)', m):
                out[r, k] = name
        return out

    @staticmethod
    def _parts(it):
        out = []
        for a in it[1:]:
            for p in (a if isinstance(a, (list, tuple)) else [a]):
                if hasattr(p, "ref") and p not in out:
                    out.append(p)
        return out

    # -------------------------------------------------------------- geometry
    def geo(self, ref):
        return Geo.get(self.parts[ref].f["fp"])

    def pads(self, ref, pos=None):
        x, y, rot, side = pos or self.pos[ref]
        return [(n, x + a, y + b) for n, a, b in self.geo(ref).v[side, rot][0]]

    def box(self, ref, pos=None):
        x, y, rot, side = pos or self.pos[ref]
        b = self.geo(ref).v[side, rot][1]
        return x + b[0], y + b[1], x + b[2], y + b[3]

    def _cells(self, b, m=0.0):
        return max(0, int(np.floor((b[0] - m) / G + 1e-6))), max(0, int(np.floor((b[1] - m) / G + 1e-6))), int(np.ceil((b[2] + m) / G - 1e-6)), int(np.ceil((b[3] + m) / G - 1e-6))

    def _mark(self, ref, val=True):
        g, b = self.geo(ref), self.box(ref)
        x0, y0, x1, y1 = self._cells(b)
        side = self.pos[ref][3]
        self.occ[side][y0:y1, x0:x1] = val
        if g.tht:
            o = self.occ[B if side == F else F]
            if self.parts[ref].kind == "MH":
                o[y0:y1, x0:x1] = val
            for p in self._tht(ref):
                a = self._cells((p[0] - p[2], p[1] - p[3], p[0] + p[2], p[1] + p[3]))
                o[a[1]:a[3], a[0]:a[2]] = val

    def _tht(self, ref):
        """(x, y, half width, half height) of the pads on the other side."""
        if not hasattr(self, "_thc"):
            self._thc = {}
        x, y, rot, side = self.pos[ref]
        k = (self.parts[ref].f["fp"], rot, side)
        if k not in self._thc:
            f = posed(k[0], side, rot)
            self._thc[k] = [(p.GetPosition().x / 1e6, p.GetPosition().y / 1e6, p.GetBoundingBox().GetWidth() / 2e6 + 0.25, p.GetBoundingBox().GetHeight() / 2e6 + 0.25)
                            for p in f.Pads() if through(p, side)]
        return [(x + a, y + b, r, q) for a, b, r, q in self._thc[k]]

    # -------------------------------------------------------------- fixed places
    def at(self, ref, x, y, rot=0, side=F, by="box"):
        """by='box': x, y is the middle of the courtyard; by=pad number: that pad sits at x, y; by='org': footprint origin."""
        g = self.geo(ref).v[side, rot]
        if by == "box":
            x, y = x - (g[1][0] + g[1][2]) / 2, y - (g[1][1] + g[1][3]) / 2
        elif by != "org":
            px, py = next((a, b) for n, a, b in g[0] if n == str(by))
            x, y = x - px, y - py
        self.pos[ref] = (round(x, 4), round(y, 4), rot, side)
        self.fixed.add(ref)
        b = self.geo(ref).v[side, rot][1]
        c = self._cells((x + b[0] + 0.3, y + b[1] + 0.3, x + b[2] - 0.3, y + b[3] - 0.3))
        if self.occ[side][c[1]:c[3], c[0]:c[2]].any():
            near = [r for r in self.pos if r != ref and self.pos[r][3] == side and (lambda q: q[0] < x + b[2] and x + b[0] < q[2] and q[1] < y + b[3] and y + b[1] < q[3])(self.box(r))]
            print(f"   {self.name} {ref} stands on something", near)
        self._mark(ref)

    def turn(self, ref, x, y, side=F):
        """Fixed place, but the rotation with the shortest connections to the parts placed so far."""
        best = None
        for rot in (0, 90, 180, 270):
            b = self.geo(ref).v[side, rot][1]
            p = (x - (b[0] + b[2]) / 2, y - (b[1] + b[3]) / 2, rot, side)
            pads, c = {n: (a, q) for n, a, q in self.pads(ref, p)}, 0
            for k, net in self.parts[ref].full.items():
                if net and net not in PLANE and len(self.nets[net]) < 8:
                    t = [(a, q) for r, n in self.nets[net] if r != ref and r in self.pos for m, a, q in self.pads(r) if m == n]
                    if t:
                        c += min(abs(a - pads[k][0]) + abs(q - pads[k][1]) for a, q in t)
            if best is None or c < best[0]:
                best = (c, rot)
        self.at(ref, x, y, best[1], side)

    def area(self, dom, *rects, side=None):
        """Allowed area of a domain (list of x0, y0, x1, y1)."""
        for s in ([side] if side else [F, B]):
            m = self.region.setdefault((dom, s), np.zeros_like(self.occ[F]))
            for r in rects:
                x0, y0, x1, y1 = self._cells(r)
                m[y0:y1, x0:x1] = True

    def block_off(self, *rects, side=None):
        for s in ([side] if side else [F, B]):
            for r in rects:
                x0, y0, x1, y1 = self._cells(r)
                self.occ[s][y0:y1, x0:x1] = True

    # -------------------------------------------------------------- automatic places
    def domain(self, ref):
        d = {self.dom(n) for n in self.parts[ref].full.values() if n and not n.startswith("unconnected-")}
        if d == {"L"}:
            return self.sheet_dom.get(ref) or self.sheet_dom.get(self.sheet[ref]) or "L"
        return next(iter(d)) if len(d) == 1 else "+".join(sorted(d))

    def dom(self, net):
        return self.dom_of(net.split("/")[-1])

    def weight(self, net):
        n = len(self.nets[net])
        return 0.06 if net in PLANE else 0.25 if n > 12 else 1.0

    def targets(self, ref):
        """{pad: [(x, y)]} of the placed pads on the same net; for supply nets the pads of the own block come first."""
        out = {}
        for k, net in self.parts[ref].full.items():
            if not net:
                continue
            t = [(r, n) for r, n in self.nets[net] if r != ref and r in self.pos]
            own = [(r, n) for r, n in t if self.block[r] == self.block[ref] and self.parts[r].kind == "IC"]
            if own and len(self.nets[net]) > 6:
                t = own
            pts = []
            for r, n in t:
                pts += [(x, y) for m, x, y in self.pads(r) if m == n]
            if pts:
                out[k] = (pts, self.weight(net))
        return out

    def best(self, ref, near=None, span=40.0):
        dom = self.domain(ref)
        tg = dict(self.targets(ref))
        if near:
            tg["*"] = ([near[:2]], near[2] if len(near) > 2 else 1.0)
        sides = self.sides.get(ref) or self.sides.get(self.parts[ref].kind) or self.sides.get(self.block[ref]) or self.sides.get(self.sheet[ref]) or self.sides.get("*", (F,))
        best = (1e9, None)
        ny, nx = self.occ[F].shape
        for side in sides:
            reg = self.region.get((dom, side)) if dom else np.logical_or.reduce([m for (_, s), m in self.region.items() if s == side])
            if reg is None and any(d == dom for d, _ in self.region):
                continue
            if reg is None:
                raise RuntimeError(f"{self.name} {ref}: no area for domain {dom}")
            free = reg & ~self.occ[side]
            other = None
            I = np.pad(np.cumsum(np.cumsum(~free, 0), 1), ((1, 0), (1, 0)))
            if self.geo(ref).tht:
                o = self.occ[B if side == F else F]
                other = np.pad(np.cumsum(np.cumsum(o, 0), 1), ((1, 0), (1, 0)))
            for rot in (0, 90, 180, 270):
                pads, b = self.geo(ref).v[side, rot]
                m = self.margin
                wc, hc = int(np.ceil((b[2] - b[0] + 2 * m) / G - 1e-6)), int(np.ceil((b[3] - b[1] + 2 * m) / G - 1e-6))
                if wc > nx or hc > ny:
                    continue
                S = I[hc:, wc:] - I[:-hc, wc:] - I[hc:, :-wc] + I[:-hc, :-wc]
                ok = S == 0
                if other is not None:
                    ok &= (other[hc:, wc:] - other[:-hc, wc:] - other[hc:, :-wc] + other[:-hc, :-wc]) == 0
                if not ok.any():
                    continue
                jj, ii = np.nonzero(ok)
                ox, oy = ii * G + wc * G / 2 - (b[0] + b[2]) / 2, jj * G + hc * G / 2 - (b[1] + b[3]) / 2
                cost = np.zeros(len(ii))
                for k, (pts, w) in tg.items():
                    pp = [(a, c) for n, a, c in pads if n == k] or ([((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)] if k == "*" else [])
                    d = None
                    for a, c in pp[:1]:
                        for x, y in pts[:60 if not self.fast or w > 0.1 else 8]:
                            e = np.abs(ox + a - x) + np.abs(oy + c - y)
                            d = e if d is None else np.minimum(d, e)
                    if d is not None:
                        cost += w * d
                cost += 1e-4 * (ox + oy)
                i = int(np.argmin(cost))
                if cost[i] < best[0]:
                    best = (float(cost[i]), (round(float(ox[i]), 3), round(float(oy[i]), 3), rot, side))
        return best

    def auto(self, passes=3):
        """Place every part that has no place yet, then improve. The same start gives the same result, so it is kept in _tmp."""
        h = hashlib.sha256(repr((passes, self.margin, self.fast, self.sides, self.prefer, sorted(self.pos.items()), sorted(self.nets.items()), self.sheet_dom,
                                 [(r, self.domain(r), self.parts[r].f["fp"], self.geo(r).v[F, 0]) for r in self.parts])).encode())
        for m in [self.occ[F], self.occ[B]] + [self.region[k] for k in sorted(self.region)]:
            h.update(m.tobytes())
        f = os.path.join(HERE, "_tmp", f"place_{self.name}.json")
        if os.path.exists(f):
            d = json.load(open(f))
            if d["key"] == h.hexdigest():
                for r, p in d["pos"].items():
                    if r not in self.pos:
                        self.pos[r] = tuple(p)
                        self._mark(r)
                return d["missing"]
        missing = self._auto(passes)
        json.dump({"key": h.hexdigest(), "pos": self.pos, "missing": missing}, open(f, "w"))
        return missing

    def _auto(self, passes):
        todo = [r for r in self.parts if r not in self.pos]
        size = lambda r: (lambda b: (b[2] - b[0]) * (b[3] - b[1]))(self.geo(r).v[F, 0][1])
        missing = []
        while todo:
            def pri(r):
                t = self.targets(r)
                return (self.parts[r].kind != "IC", self.parts[r].kind in ("TP", "FID"), -sum(w for _, w in t.values()) - 0.02 * size(r))
            todo.sort(key=pri)
            r = todo.pop(0)
            c, p = self.best(r, self.prefer.get(r))
            if p is None:           # no room with the usual margin: courtyards may touch
                m, self.margin = self.margin, 0.0
                c, p = self.best(r, self.prefer.get(r))
                self.margin = m
            if p is None:
                missing.append(r)
                continue
            self.pos[r] = p
            self._mark(r)
        mov = [r for r in self.pos if r not in self.fixed]
        for k in range(passes):
            n = 0
            for r in sorted(mov, key=lambda r: (self.parts[r].kind in ("TP", "FID"), -size(r))):
                old = self.pos[r]
                self._mark(r, False)
                # _mark(False) may clear cells of touching neighbours: the margin keeps parts apart, so no cell is shared
                c, p = self.best(r, self.prefer.get(r))
                if p is None:
                    p = old
                n += p != old
                self.pos[r] = p
                self._mark(r)
            print(f"   pass {k + 1}: {n} of {len(mov)} parts moved, wire length {self.length():.0f} mm")
        if missing:
            print("   NOT PLACED:", missing)
        return missing

    def length(self):
        tot = 0
        for net, pins in self.nets.items():
            if net in PLANE:
                continue
            xy = [next((x, y) for m, x, y in self.pads(r) if m == n) for r, n in pins if r in self.pos]
            if len(xy) > 1:
                xs, ys = zip(*xy)
                tot += max(xs) - min(xs) + max(ys) - min(ys)
        return tot

    # -------------------------------------------------------------- output
    def uid(self, *a):
        return P.KIID(str(uuid.uuid5(NS, "/".join(map(str, (self.name,) + a)))))

    def paths(self):
        """{ref: (path, sheet name)} from the KiCad netlist, so that the board and the schematic belong together."""
        t = open(os.path.join(KI, "export", self.name, self.name + ".net"), encoding="utf-8").read()
        t = t[t.index("(components"):t.index("(libparts")]
        out = {}
        for c in re.split(r"\(comp\s", t)[1:]:
            ref = re.search(r'\(ref "([^"]+)"\)', c).group(1)
            sh = re.search(r'\(sheetpath\s+\(names "([^"]*)"\)\s+\(tstamps "([^"]*)"\)', c)
            ts = re.search(r'\(tstamps "([0-9a-f-]{36})', c[sh.end():]).group(1)
            out[ref] = (sh.group(2) + ts, sh.group(1))
        return out

    def build(self, stack):
        """Write <name>.kicad_pcb without tracks of the router."""
        b = P.CreateEmptyBoard()
        b.SetCopperLayerCount(self.layers)
        ds = b.GetDesignSettings()
        ds.SetBoardThickness(MM(1.6))
        ds.SetAuxOrigin(vec(0, self.h))
        ni = {}
        for i, n in enumerate(sorted(self.nets)):
            ni[n] = P.NETINFO_ITEM(b, n)
            b.Add(ni[n])
        path = self.paths()
        for ref, (x, y, rot, side) in self.pos.items():
            q = self.parts[ref]
            f = load_fp(q.f["fp"])
            f.SetReference(ref)
            f.SetValue(q.value)
            b.Add(f)
            f.SetPosition(vec(x, y))
            if side == B:
                f.Flip(vec(x, y), P.FLIP_DIRECTION_LEFT_RIGHT)
            f.SetOrientationDegrees(rot)
            if ref in path:
                f.SetPath(P.KIID_PATH(path[ref][0]))
                f.SetSheetname(path[ref][1])
                f.SetSheetfile("../shared/" + path[ref][1].strip("/") + ".kicad_sch")
            f.SetDNP(bool(q.f.get("dnp")))
            f.SetExcludedFromBOM(q.kind in ("TP", "FID", "MH"))
            for p in f.Pads():
                n = q.full.get(p.GetNumber())
                if n:
                    p.SetNet(ni[n])
            t = f.Reference()
            t.SetTextSize(P.VECTOR2I(MM(0.8), MM(0.8)))
            t.SetTextThickness(MM(0.1))
            if q.kind in ("R", "C", "FB", "TP", "FID", "MH", "L", "D", "LED", "Z", "TVS", "CP"):
                t.SetLayer(P.F_Fab if side == F else P.B_Fab)       # too dense for silkscreen: the assembly drawing shows them
                t.SetPosition(f.GetPosition())
            f.Value().SetVisible(False)
        self.ni, self.b = ni, b
        pts = [(0, 0), (self.w, 0), (self.w, self.h), (0, self.h)]
        self._poly(P.Edge_Cuts, pts, 0.1)
        for c in self.cuts:
            x0, y0, x1, y1 = c
            self._poly(P.Edge_Cuts, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 0.1)
        for z in self.zones:
            self._zone(*z)
        for k in self.keep:
            self._keep(*k)
        for t in self.tracks:
            self._track(*t)
        for v in self.vias:
            self._via(*v)
        for x, y in self.holes():
            self._keep("F1234B"[:1] + "1234"[:self.layers - 2] + "B", [(x + self.HOLE_R * np.cos(a), y + self.HOLE_R * np.sin(a)) for a in np.arange(24) * np.pi / 12], "all", "screw head")
        for x, y, s, size, side in self.texts:
            t = P.PCB_TEXT(b)
            t.SetText(s)
            t.SetPosition(vec(x, y))
            t.SetLayer({F: P.F_SilkS, B: P.B_SilkS, "FC": P.F_Cu, "BC": P.B_Cu}[side])
            t.SetMirrored(side in (B, "BC"))
            t.SetTextSize(P.VECTOR2I(MM(size), MM(size)))
            t.SetTextThickness(MM(max(0.1, size * 0.15)))
            b.Add(t)
        return b

    HOLE_R = 2.95        # mm, free of copper around an M3 screw

    def holes(self):
        return [self.pos[r][:2] for r, p in self.parts.items() if p.kind == "MH" and r in self.pos]

    def _poly(self, layer, pts, w):
        for a, c in zip(pts, pts[1:] + pts[:1]):
            s = P.PCB_SHAPE(self.b)
            s.SetShape(P.SHAPE_T_SEGMENT)
            s.SetStart(vec(*a))
            s.SetEnd(vec(*c))
            s.SetLayer(layer)
            s.SetWidth(MM(w))
            self.b.Add(s)

    LAY = {"F": P.F_Cu, "B": P.B_Cu, "1": P.In1_Cu, "2": P.In2_Cu, "3": P.In3_Cu, "4": P.In4_Cu}

    def _outline(self, z, pts):
        o = z.Outline()
        o.NewOutline()
        for x, y in pts:
            o.Append(vec(x, y))

    @staticmethod
    def rect(r):
        x0, y0, x1, y1 = r
        return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]

    def _zone(self, net, layers, pts, prio=0, clear=0.25, minw=0.25, solid=False, name=""):
        if not isinstance(pts[0], (tuple, list)):
            pts = self.rect(pts)
        for l in layers:
            z = P.ZONE(self.b)
            z.SetLayer(self.LAY[l])
            z.SetNet(self.ni[net])
            self._outline(z, pts)
            z.SetAssignedPriority(prio)
            z.SetLocalClearance(MM(clear))
            z.SetMinThickness(MM(minw))
            z.SetThermalReliefGap(MM(0.25))
            z.SetThermalReliefSpokeWidth(MM(0.4))
            z.SetPadConnection(P.ZONE_CONNECTION_FULL if solid else P.ZONE_CONNECTION_THT_THERMAL)
            z.SetIslandRemovalMode(P.ISLAND_REMOVAL_MODE_ALWAYS)
            z.SetZoneName(name or f"{net}_{l}")
            self.b.Add(z)

    def _keep(self, layers, pts, what="all", name="", ok=()):
        """what: 'all' = no copper at all; 'route' = no tracks and vias; 'pour' = no zone copper. ok: classes that may enter (router only; DRC uses the custom rules)."""
        if ok:
            return
        if not isinstance(pts[0], (tuple, list)):
            pts = self.rect(pts)
        z = P.ZONE(self.b)
        z.SetIsRuleArea(True)
        ls = P.LSET()
        for l in layers:
            ls.AddLayer(self.LAY[l])
        z.SetLayerSet(ls)
        self._outline(z, pts)
        z.SetDoNotAllowTracks(what in ("all", "route", "track"))
        z.SetDoNotAllowVias(what in ("all", "route"))
        z.SetDoNotAllowCopperPour(what in ("all", "pour"))
        z.SetDoNotAllowPads(False)
        z.SetDoNotAllowFootprints(False)
        z.SetZoneName(name)
        self.b.Add(z)

    def _track(self, net, layer, w, pts, lock=True):
        for a, c in zip(pts, pts[1:]):
            t = P.PCB_TRACK(self.b)
            t.SetStart(vec(*a))
            t.SetEnd(vec(*c))
            t.SetLayer(self.LAY[layer])
            t.SetWidth(MM(w))
            t.SetNet(self.ni[net])
            t.SetLocked(lock)
            self.b.Add(t)

    def _via(self, net, x, y, d=0.6, h=0.3, lock=True):
        v = P.PCB_VIA(self.b)
        v.SetPosition(vec(x, y))
        v.SetWidth(MM(d))
        v.SetDrill(MM(h))
        v.SetNet(self.ni[net])
        v.SetLocked(lock)
        self.b.Add(v)

    # -------------------------------------------------------------- router
    def net_class(self, net):
        s = net.split("/")[-1]
        for n, c in self.classes.items():
            for p in c["nets"]:
                if re.fullmatch(re.escape(p).replace(r"\*", ".*").replace(r"\?", "."), net) or re.fullmatch(re.escape(p).replace(r"\*", ".*").replace(r"\?", "."), s):
                    return n
        return "Default"

    def router_input(self, f, grid=0.1):
        b, cn = self.b, list(self.classes)
        lay = [P.F_Cu] + [P.In1_Cu, P.In2_Cu, P.In3_Cu, P.In4_Cu][:self.layers - 2] + [P.B_Cu]
        key = "F" + "1234"[:self.layers - 2] + "B"
        mask = lambda s: sum(1 << i for i, k in enumerate(key) if k in s)
        o = [("board", self.w, self.h, self.layers, grid, self.edge)]
        for i, k in enumerate(key):
            o.append(("layer", i, *self.route_layers.get(k, (0, 0))))
        o.append(("classes", len(cn)))
        for i, a in enumerate(cn):
            for j, c in enumerate(cn[i:], i):
                v = max(self.classes[a]["clear"], self.classes[c]["clear"])
                for x, y, d in self.pairs:
                    if (a in x and c in y) or (c in x and a in y):
                        v = d
                o.append(("clear", i, j, v + 0.01))
        idx = {}
        for n in sorted(self.nets):
            c = self.classes[self.net_class(n)]
            idx[n] = len(idx)
            o.append(("net", n, cn.index(self.net_class(n)), c["track"], c.get("neck", min(c["track"], 0.2)), c.get("via", 0.6), c.get("drill", 0.3), c.get("prio", 5)))
        for fp in b.GetFootprints():
            for p in fp.Pads():
                m = sum(1 << i for i, l in enumerate(lay) if p.IsOnLayer(l))
                bb = p.GetBoundingBox()
                w, h = bb.GetWidth() / 1e6, bb.GetHeight() / 1e6
                s = p.GetShape()
                r = min(w, h) / 2 if s in (P.PAD_SHAPE_CIRCLE, P.PAD_SHAPE_OVAL) else p.GetRoundRectCornerRadius() / 1e6 if s == P.PAD_SHAPE_ROUNDRECT else 0
                npth = p.GetAttribute() == P.PAD_ATTRIB_NPTH
                if not m and not npth:
                    continue
                if npth:
                    m = (1 << self.layers) - 1
                n = p.GetNetname()
                c = bb.GetCenter()
                o.append(("pad", idx.get(n, -1), m, c.x / 1e6 - OX, c.y / 1e6 - OY, w, h, r, p.GetDrillSizeX() / 1e6 if p.HasHole() else 0, 0.65 if fp.GetReference().startswith("FID") else 0.35 if npth else 0.3))
        for fp in b.GetFootprints():
            for z in fp.Zones():        # rule areas inside a footprint, for example under a card socket
                if not (z.GetDoNotAllowTracks() or z.GetDoNotAllowVias()):
                    continue
                bb = z.GetBoundingBox()
                m = sum(1 << i for i, l in enumerate(lay) if z.IsOnLayer(l))
                o.append(("keep", m, int(z.GetDoNotAllowTracks()), int(z.GetDoNotAllowVias()), bb.GetLeft() / 1e6 - OX, bb.GetTop() / 1e6 - OY, bb.GetRight() / 1e6 - OX, bb.GetBottom() / 1e6 - OY, 0))
        for k in self.keep:
            layers, pts, what, ok = k[0], k[1], k[2] if len(k) > 2 else "all", k[4] if len(k) > 4 else ()
            if what == "pour":
                continue
            o.append(("keep", mask(layers), 1, int(what != "track"), *pts, sum(1 << cn.index(c) for c in ok)))
        for x0, y0, x1, y1 in self.cuts:
            o.append(("keep", (1 << self.layers) - 1, 1, 1, x0 - 0.45, y0 - 0.45, x1 + 0.45, y1 + 0.45, 0))
        for x, y in self.holes():
            for i in range(12):
                a, c = (np.pi / 2 * (2 * i / 12 - 1), np.pi / 2 * (2 * (i + 1) / 12 - 1))
                dx = self.HOLE_R * max(np.cos(a), np.cos(c))
                o.append(("keep", (1 << self.layers) - 1, 1, 1, x - dx, y + self.HOLE_R * np.sin(a), x + dx, y + self.HOLE_R * np.sin(c), 0))
        for n, l, w, pts in self.tracks:
            o += [("track", idx[n], key.index(l), w, *a, *c) for a, c in zip(pts, pts[1:])]
        for n, x, y, d, h in self.vias:
            o.append(("via", idx[n], x, y, d, h))
        for n, l, r in self.planes:
            o.append(("plane", idx[n], key.index(l), *r))
        with open(f, "w", encoding="utf-8", newline="\n") as h:
            h.write("\n".join("\t".join(x if isinstance(x, str) else f"{x:.5g}" if isinstance(x, float) else str(x) for x in q) for q in o) + "\n")
        self._key = key

    def _prune(self, rows):
        """Without track ends that touch nothing (left over when a connection was taken up again)."""
        by = {}
        rows = [list(q) for q in dict.fromkeys(tuple(q[:4] + q[6:8] + q[4:6] if q[0] == "track" and q[4:6] > q[6:8] else q) for q in rows)]      # the same piece only once
        for q in rows:
            if q[0] in ("track", "via"):
                by.setdefault(q[1], []).append(q)
        fix = {}
        for n, l, w, pts in self.tracks:
            fix.setdefault(n, []).extend((self._key.index(l), *a, *c) for a, c in zip(pts, pts[1:]))
        pads, drop = {}, set()
        for fp in self.b.GetFootprints():
            for p in fp.Pads():
                b = p.GetBoundingBox()
                pads.setdefault(p.GetNetname(), []).append((b.GetLeft() / 1e6 - OX, b.GetTop() / 1e6 - OY, b.GetRight() / 1e6 - OX, b.GetBottom() / 1e6 - OY))

        def near(x, y, a, b, c, d):
            t = max(0, min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 or 1)))
            return abs(x - a - t * (c - a)) + abs(y - b - t * (d - b)) < 0.02
        for n, qs in by.items():
            again = True
            while again:
                again = False
                for q in qs:
                    if q[0] != "track" or id(q) in drop:
                        continue
                    v = [float(x) for x in q[4:]]
                    for x, y in (v[:2], v[2:]):
                        if not (any(b[0] <= x <= b[2] and b[1] <= y <= b[3] for b in pads.get(n, ())) or any(l == int(q[2]) and near(x, y, *r) for l, *r in fix.get(n, ())) or
                                any(abs(x - a) + abs(y - b) < 0.02 for m, a, b, *_ in self.vias if m == n) or
                                any(r is not q and id(r) not in drop and (abs(x - float(r[2])) + abs(y - float(r[3])) < 0.02 if r[0] == "via" else r[2] == q[2] and near(x, y, *map(float, r[4:]))) for r in qs)):
                            drop.add(id(q))
                            again = True
                            break
        return [q for q in rows if id(q) not in drop]

    @staticmethod
    def _split(rows):
        """A track that ends on the middle of another track of its net and layer: split the other one there, so KiCad sees the joint."""
        again = True
        while again:
            again = False
            ends = {}
            for q in rows:
                if q[0] == "track":
                    for i in (4, 6):
                        ends.setdefault((q[1], q[2]), set()).add((round(float(q[i]), 4), round(float(q[i + 1]), 4)))
            for k, q in enumerate(rows):
                if q[0] != "track":
                    continue
                a, b, c, d = map(float, q[4:8])
                for x, y in ends.get((q[1], q[2]), ()):
                    t = ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 or 1)
                    if 1e-6 < t < 1 - 1e-6 and abs(x - a - t * (c - a)) + abs(y - b - t * (d - b)) < 1e-4:
                        m = [f"{x:.4f}", f"{y:.4f}"]
                        rows[k:k + 1] = [q[:4] + q[4:6] + m, q[:4] + m + q[6:8]]
                        again = True
                        break
                if again:
                    break
        return rows

    def router_output(self, f):
        """Add the found tracks to the board; returns the nets that are not finished."""
        left = []
        for q in self._split(self._prune([q.rstrip("\n").rstrip("\r").split("\t") for q in open(f, encoding="utf-8")])):
            if q[0] == "track":
                v = [float(x) for x in q[3:]]
                self._track(q[1], self._key[int(q[2])], v[0], [(v[1], v[2]), (v[3], v[4])], lock=False)
            elif q[0] == "via":
                self._via(q[1], *[float(x) for x in q[2:]], lock=False)
            elif q[0] in ("open", "conflict"):
                left.append((q[0], q[1]))
        return left
