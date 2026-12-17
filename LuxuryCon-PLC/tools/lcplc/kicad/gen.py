"""Schematic engine: turns the circuits of sheets.py into KiCad 9 files.

A Sheet holds blocks; a block holds ICs, chains (parts in series) and capacitor banks. Connections are nets by name.
Nets used on more than one sheet become global labels, rails become power symbols, the rest are local labels.
Everything is deterministic: same input, same files, same UUIDs.
"""
import math
import os
import re
import uuid

import parts as LIB

NS = uuid.UUID("6f1c0d3e-2b7a-5c11-9a52-4c43504c4332")
G = 1.27
DATE = "2026-12-17"
RAIL = {"+24V_INT", "VHOLD", "+3V3", "+3V3A", "+5V", "24V_RLY", "24V_SYS", "24V_SENSOR", "3V3_F", "1L+", "2L+", "3L+", "VREF+", "VBAT", "+1V8"}
GND = {"M", "M_F", "FE"}
POL = ("D", "TVS", "Z", "LED")       # pin 1 = K, pin 2 = A


def uid(*a):
    return str(uuid.uuid5(NS, "/".join(map(str, a))))


def q(s):
    return '"' + str(s).replace("\\", "\\\\").replace('"', '\\"') + '"'


def n(x):
    return f"{round(x, 4):g}" if abs(x) < 1e5 else str(x)


def snap(x):
    return round(x / G) * G


def grid_up(x, g=2.54):
    return math.ceil(x / g - 1e-9) * g


def tw(s, size=1.27):
    return len(str(s)) * size * 0.95


# ------------------------------------------------------------------ circuit model
class Part:
    def __init__(self, ref, kind, value, pins, **f):
        self.ref, self.kind, self.value, self.pins, self.f = ref, kind, value, pins, f     # pins: {number: net, None = no-connect}


def pinlist(p):
    """[(number, name, type, side)] per unit."""
    out = []
    for u in (p["pins"] if isinstance(p["pins"], list) else [p["pins"]]):
        L = []
        for side, half in zip("LR", u.split("|")):
            for s in half.split(";"):
                nums, name, t = s.split()
                L += [(x, name, "p" if k and t in "oW" else t, side) for k, x in enumerate(nums.split(","))]     # parallel output pins: one output, the others passive
        out.append(L)
    return out


class Sheet:
    def __init__(self, name, title, *notes):
        self.name, self.title, self.notes, self.blocks, self.parts = name, title, list(notes), [], []

    def block(self, title, *notes):
        self.blocks.append((title, notes, []))
        return self

    def _add(self, item, *ps):
        self.blocks[-1][2].append(item)
        self.parts += ps

    def ic(self, ref, part, nets, dnp=False, value=None):
        """nets by pin name; '#17' addresses one pin number. None = no connection on purpose. Every pin must be named."""
        L = LIB.P[part]
        pins, used = {}, set()
        for u in pinlist(L):
            for num, name, t, _ in u:
                k = "#" + num if "#" + num in nets else name
                if k not in nets:
                    if t == "n":
                        pins[num] = None
                        continue
                    raise KeyError(f"{self.name} {ref} {part}: pin {num} {name} not assigned")
                used.add(k)
                pins[num] = nets[k]
        if set(nets) - used:
            raise KeyError(f"{self.name} {ref}: unknown pins {set(nets) - used}")
        p = Part(ref, "IC", value or L["value"], pins, lib=part, mfr=L["mfr"], mpn=L["mpn"], fp=L["fp"], ds=L["ds"], ev=L["ev"], second=L["second"], dnp=dnp)
        self._add(("ic", p), p)

    def _two(self, t, a, b):
        ref, v, *o = t
        dnp, rev = "DNP" in o, "rev" in o
        o = [x for x in o if x not in ("DNP", "rev")]
        kind = o[0] if o else re.match(r"[A-Z]+", ref).group(0)
        mfr, mpn, fp, second, ev = LIB.two(kind, v)
        shown = v
        if kind == "R":
            shown = re.sub(r" (0603|0805|1206|2512|0\.1%.*|MELF)$", "", v)
            shown += "" if v == "0R" else " 0.1%" if "0.1%" in v else " 1%"
        if v.startswith("25MHz"):
            pins = {"1": a, "3": b, "2": "M", "4": "M"}
        elif kind in POL:
            pins = {"1": a, "2": b} if rev else {"2": a, "1": b}
        else:
            pins = {"1": a, "2": b}
        return Part(ref, kind, shown, pins, mfr=mfr, mpn=mpn, fp=fp, ds="", ev=ev, second=second, dnp=dnp, rev=rev)

    def chain(self, *a):
        """chain(net, (ref, value[, kind][, 'DNP'][, 'rev']), net, part, net ...). Diodes: anode first, 'rev' = cathode first."""
        ps = [self._two(a[i], a[i - 1], a[i + 1]) for i in range(1, len(a), 2)]
        self._add(("chain", [a[i] for i in range(0, len(a), 2)], ps), *ps)

    def bank(self, top, bottom, *caps):
        for i in range(0, len(caps), 8):
            ps = [self._two(c, top, bottom) for c in caps[i:i + 8]]
            self._add(("bank", top, bottom, ps), *ps)

    def _pcb(self, ref, kind, value, fp, pins):
        return Part(ref, kind, value, pins, mfr="-", mpn="-", fp=fp, ds="", ev="PCB feature, no part", second="-", dnp=False)

    def tp(self, *nets):
        """Test points: (ref, net)."""
        ps = [self._pcb(r, "TP", net, "TestPoint:TestPoint_Pad_D1.0mm", {"1": net}) for r, net in nets]
        for i in range(0, len(ps), 12):
            self._add(("tps", ps[i:i + 12]), *ps[i:i + 12])

    def mech(self, fids, holes):
        ps = [self._pcb(f"FID{i + 1}", "FID", "Fiducial", "Fiducial:Fiducial_1mm_Mask2mm", {}) for i in range(fids)]
        ps += [self._pcb(f"H{i + 1}", "MH", "M3 hole", "MountingHole:MountingHole_3.2mm_M3", {}) for i in range(holes)]
        for i in range(0, len(ps), 12):
            self._add(("tps", ps[i:i + 12]), *ps[i:i + 12])

    def nets(self):
        d = {}
        for p in self.parts:
            for num, net in p.pins.items():
                if net:
                    d.setdefault(net, set()).add((p.ref, num))
        return d


# ------------------------------------------------------------------ symbols
TY = dict(i="input", o="output", b="bidirectional", t="tri_state", c="open_collector", p="passive", w="power_in", W="power_out", n="no_connect")
FX = "(effects (font (size 1.27 1.27)))"


def prop(k, v, x=0.0, y=0.0, a=0, hide=False, just=""):
    e = f"(effects (font (size 1.27 1.27)){f' (justify {just})' if just else ''}{' (hide yes)' if hide else ''})"
    return f"(property {q(k)} {q(v)} (at {n(x)} {n(y)} {a}) {e})"


def pin(t, x, y, a, name, num, ln=2.54):
    return f"(pin {t} line (at {n(x)} {n(y)} {a}) (length {n(ln)}) (name {q(name)} {FX}) (number {q(num)} {FX}))"


def poly(pts, fill="none", w=0.254):
    return f"(polyline (pts {' '.join(f'(xy {n(x)} {n(y)})' for x, y in pts)}) (stroke (width {w}) (type default)) (fill (type {fill})))"


def box(x0, y0, x1, y1, fill="none"):
    return f"(rectangle (start {n(x0)} {n(y0)}) (end {n(x1)} {n(y1)}) (stroke (width 0.254) (type default)) (fill (type {fill})))"


def ic_geo(name, unit):
    """Half width, top, bottom and {number: (x, y, side, name, type)} of one unit; y up."""
    L = LIB.P[name]
    ps = pinlist(L)[unit]
    left, right = [p for p in ps if p[3] == "L"], [p for p in ps if p[3] == "R"]
    w = L["width"] or max(20.32, grid_up(max([tw(p[1]) for p in left] or [0]) + max([tw(p[1]) for p in right] or [0]) + 7.62, 5.08))
    rows = max(len(left), len(right))
    hw, top = w / 2, 2.54 * ((rows + 1) // 2)
    pos = {}
    for side, col in (("L", left), ("R", right)):
        for i, p in enumerate(col):
            pos[p[0]] = ((-hw - 2.54) if side == "L" else (hw + 2.54), top - 2.54 * (i + 1), side, p[1], p[2])
    return hw, top, top - 2.54 * (rows + 1), pos


def sym_head(name, ref, value, fp="", ds="~", desc="", opt="", ry=2.54, vy=-2.54, sim="no", bom="yes", hide_ref=False):
    return (f"(symbol {q('LC_PLC:' + name)} {opt} (exclude_from_sim {sim}) (in_bom {bom}) (on_board yes)\n"
            + "\n".join([prop("Reference", ref, 0, ry, hide=hide_ref), prop("Value", value, 0, vy), prop("Footprint", fp, hide=True), prop("Datasheet", ds, hide=True), prop("Description", desc, hide=True)]))


NOTXT = "(pin_numbers (hide yes)) (pin_names (offset 0) (hide yes))"
END = "(embedded_fonts no))"


def sym_ic(name):
    L = LIB.P[name]
    o = [sym_head(name, L["prefix"], L["value"], L["fp"], L["ds"] or "~", L["desc"], "(pin_names (offset 0.762))")]
    for u in range(len(pinlist(L))):
        hw, top, bot, pos = ic_geo(name, u)
        o.append(f"(symbol {q(f'{name}_{u + 1}_1')} {box(-hw, top, hw, bot, 'background')}")
        o += [pin(TY[t], x, y, 0 if s == "L" else 180, nm, num) for num, (x, y, s, nm, t) in pos.items()]
        o.append(")")
    return "\n".join(o + [END])


_ax = poly([(-2.54, 0), (2.54, 0)], w=0)
_tri = poly([(1.27, 1.27), (1.27, -1.27), (-1.27, 0), (1.27, 1.27)])          # anode right, cathode (pin 1) left
BODY = {
    "R": box(-2.54, 1.016, 2.54, -1.016),
    "F": box(-2.54, 0.762, 2.54, -0.762) + _ax,
    "RV": box(-2.54, 1.016, 2.54, -1.016) + poly([(-2.54, -1.778), (-1.524, -1.778), (2.032, 1.778)]),
    "FB": box(-2.54, 0.889, 2.54, -0.889, "outline"),
    "C": poly([(-.508, 1.778), (-.508, -1.778)], w=.508) + poly([(.508, 1.778), (.508, -1.778)], w=.508) + poly([(-2.54, 0), (-.508, 0)], w=0) + poly([(2.54, 0), (.508, 0)], w=0),
    "CP": box(-1.016, 1.778, -.508, -1.778) + box(.508, 1.778, 1.016, -1.778, "outline") + poly([(-2.54, 0), (-1.016, 0)], w=0) + poly([(2.54, 0), (1.016, 0)], w=0)
          + poly([(-2.286, 1.016), (-1.524, 1.016)]) + poly([(-1.905, 1.397), (-1.905, .635)]),
    "L": "".join(f"(arc (start {n(x)} 0) (mid {n(x + .635)} 0.635) (end {n(x + 1.27)} 0) (stroke (width 0.254) (type default)) (fill (type none)))" for x in (-2.54, -1.27, 0, 1.27)),
    "SW": poly([(-2.54, 0), (-1.524, 0), (1.27, 1.524)]) + poly([(1.524, 0), (2.54, 0)]),
    "Y": poly([(-1.27, 1.27), (-1.27, -1.27)], w=.508) + poly([(1.27, 1.27), (1.27, -1.27)], w=.508) + box(-.635, 1.524, .635, -1.524) + poly([(-2.54, 0), (-1.27, 0)], w=0) + poly([(2.54, 0), (1.27, 0)], w=0),
    "D": _tri + _ax + poly([(-1.27, 1.27), (-1.27, -1.27)]),
    "Z": _tri + _ax + poly([(-.762, 1.27), (-1.27, 1.27), (-1.27, -1.27), (-1.778, -1.27)]),
    "TVSB": poly([(0, 0), (1.778, 1.016), (1.778, -1.016), (0, 0)]) + poly([(0, 0), (-1.778, 1.016), (-1.778, -1.016), (0, 0)]) + poly([(0, 1.27), (0, -1.27)]) + _ax,
}
BODY["LED"] = BODY["D"] + poly([(-.508, 1.778), (-1.524, 2.794)]) + poly([(.508, 1.778), (-.508, 2.794)])


def sym_two(kind, y4=False):
    nm = "Y4" if y4 else kind
    names = ("K", "A") if kind in ("D", "Z", "LED") else ("~", "~")
    o = [sym_head(nm, {"CP": "C", "Z": "D", "TVSB": "D", "SW": "S", "LED": "D"}.get(kind, kind), kind, opt=NOTXT), f"(symbol {q(nm + '_0_1')} {BODY[kind]})", f"(symbol {q(nm + '_1_1')}",
         pin("passive", -3.81, 0, 0, names[0], "1", 1.27), pin("passive", 3.81, 0, 180, names[1], "3" if y4 else "2", 1.27)]
    if y4:
        o += [pin("passive", 0, -5.08, 90, "G", "2", 2.54), pin("passive", 2.54, -5.08, 90, "G", "4", 2.54)]
    return "\n".join(o + [")", END])


def sym_misc(kind):
    g = {"TP": "(circle (center 0 1.778) (radius 0.762) (stroke (width 0) (type default)) (fill (type none)))", "FID": "(circle (center 0 0) (radius 1.27) (stroke (width 0.508) (type default)) (fill (type background)))",
         "MH": "(circle (center 0 0) (radius 1.27) (stroke (width 1.27) (type default)) (fill (type none)))"}[kind]
    o = [sym_head(kind, {"MH": "H"}.get(kind, kind), kind, opt=NOTXT, ry=5.08, vy=-3.81, sim="yes", bom="no"), f"(symbol {q(kind + '_0_1')} {g})"]
    if kind == "TP":
        o.append(f"(symbol {q('TP_1_1')} {pin('passive', 0, 0, 90, '~', '1', 1.016)})")
    return "\n".join(o + [END])


def sym_pwr(net):
    """Power symbol: pin at the origin, body upwards (rail) or downwards (ground)."""
    g = net in GND
    if not g:
        b = poly([(0, 0), (0, 1.27)], w=0) + poly([(-1.016, 1.27), (1.016, 1.27)])
    elif net == "FE":
        b = poly([(0, 0), (0, -1.27)], w=0) + poly([(-1.27, -1.27), (1.27, -1.27)]) + "".join(poly([(x, -1.27), (x - .508, -2.286)]) for x in (-1.27, 0, 1.27))
    else:
        b = poly([(0, 0), (0, -1.27)], w=0) + poly([(-1.27, -1.27), (1.27, -1.27)]) + poly([(-.762, -1.778), (.762, -1.778)]) + poly([(-.254, -2.286), (.254, -2.286)])
    s = "PWR_" + net
    return "\n".join([sym_head(s, "#PWR", net, ds="", desc="Power net " + net, opt="(power) " + NOTXT, vy=-3.81 if g else 2.54, hide_ref=True),
                      f"(symbol {q(s + '_0_1')} {b})", f"(symbol {q(s + '_1_1')} {pin('power_in', 0, 0, 270 if g else 90, net, '1', 0)})", END])


SYM_FLAG = "\n".join([sym_head("PWR_FLAG", "#FLG", "PWR_FLAG", ds="", desc="Tells the rules check where a power net is fed", opt="(power) " + NOTXT, vy=3.81, hide_ref=True),
                      '(symbol "PWR_FLAG_0_0" ' + pin("power_out", 0, 0, 90, "~", "1", 0) + ")",
                      '(symbol "PWR_FLAG_0_1" ' + poly([(0, 0), (0, 1.27), (-1.016, 1.905), (0, 2.54), (1.016, 1.905), (0, 1.27)], w=0) + ")", END])


# ------------------------------------------------------------------ drawing one sheet
class Draw:
    def __init__(self, sheet, glob, paths):
        """paths: [(project, '/root/sheet')] of every project that uses this file."""
        self.s, self.glob, self.paths, self.o, self.syms, self.k, self.npwr = sheet, glob, paths, [], {}, 0, 0

    def u(self, *a):
        self.k += 1
        return uid(self.s.name, self.k, *a)

    def wire(self, x0, y0, x1, y1):
        if abs(x0 - x1) + abs(y0 - y1) > 1e-6:
            self.o.append(f"(wire (pts (xy {n(x0)} {n(y0)}) (xy {n(x1)} {n(y1)})) (stroke (width 0) (type default)) (uuid {q(self.u('w'))}))")

    def dot(self, x, y):
        self.o.append(f"(junction (at {n(x)} {n(y)}) (diameter 0) (color 0 0 0 0) (uuid {q(self.u('j'))}))")

    def text(self, x, y, s, size=1.27, bold=False):
        self.o.append(f"(text {q(s)} (exclude_from_sim no) (at {n(x)} {n(y)} 0) (effects (font (size {size} {size}){' (bold yes)' if bold else ''}) (justify left top)) (uuid {q(self.u('t'))}))")

    def rect(self, x0, y0, x1, y1):
        self.o.append(f"(rectangle (start {n(x0)} {n(y0)}) (end {n(x1)} {n(y1)}) (stroke (width 0) (type dash)) (fill (type none)) (uuid {q(self.u('r'))}))")

    def inst(self, lib, x, y, rot, unit, ref, props, pins, dnp=False, bom=True):
        k = uid(self.s.name, ref, unit)
        ins = "".join(f"(project {q(pr)} (path {q(pa)} (reference {q(ref)}) (unit {unit})))" for pr, pa in self.paths)
        self.o.append(f"(symbol (lib_id {q('LC_PLC:' + lib)}) (at {n(x)} {n(y)} {rot}) (unit {unit}) (exclude_from_sim {'no' if bom else 'yes'}) (in_bom {'yes' if bom else 'no'}) (on_board yes) (dnp {'yes' if dnp else 'no'}) (uuid {q(k)})\n"
                      + "\n".join(props) + "\n" + "".join(f"(pin {q(p)} (uuid {q(uid(k, p))}))" for p in pins) + f"\n(instances {ins}))")

    def plain(self, ref, val, x, y, vx, vy, a=0, hide=False):
        h = lambda k: prop(k, "", x, y, hide=True)
        return [prop("Reference", ref, x, y, hide=True), prop("Value", val, vx, vy, a, hide=hide), h("Footprint"), h("Datasheet"), h("Description")]

    def power(self, net, x, y, d):
        """d: direction the symbol points to: L R U D."""
        self.syms.setdefault("PWR_" + net, sym_pwr(net))
        self.npwr += 1
        g = net in GND
        rot = ({"D": 0, "R": 90, "U": 180, "L": 270} if g else {"U": 0, "L": 90, "D": 180, "R": 270})[d]
        off = 2.54 + tw(net) / 2 if d in "LR" else (3.81 if g else 2.54)
        vx, vy = {"L": (x - off, y), "R": (x + off, y), "U": (x, y - off), "D": (x, y + off)}[d]
        ref = f"#PWR_{self.s.name}_{self.npwr}"
        self.inst("PWR_" + net, x, y, rot, 1, ref, self.plain(ref, net, x, y, vx, vy, 90 if rot in (90, 270) else 0), ["1"])

    def net(self, net, x, y, d):
        """No-connect, power symbol or label at a point, pointing to d."""
        if net is None:
            self.o.append(f"(no_connect (at {n(x)} {n(y)}) (uuid {q(self.u('nc'))}))")
        elif net in RAIL | GND:
            self.power(net, x, y, d)
        else:
            a, j = {"L": (180, "right"), "R": (0, "left"), "U": (90, "left"), "D": (270, "right")}[d]
            if net in self.glob:
                self.o.append(f"(global_label {q(net)} (shape passive) (at {n(x)} {n(y)} {a}) (fields_autoplaced yes) (effects (font (size 1.27 1.27)) (justify {j})) (uuid {q(self.u('g', net))}))")
            else:
                self.o.append(f"(label {q(net)} (at {n(x)} {n(y)} {a}) (effects (font (size 1.27 1.27)) (justify {j} bottom)) (uuid {q(self.u('l', net))}))")

    def lw(self, net):
        return 5.08 if net is None else tw(net) + (5 if net in self.glob | RAIL | GND else 2)

    def fields(self, p, rx, ry, vx, vy, a=0, just="", hide_value=False):
        f = p.f
        h = lambda k, v: prop(k, v, rx, ry, hide=True)
        return [prop("Reference", p.ref, rx, ry, a, just=just), prop("Value", p.value, vx, vy, a, just=just, hide=hide_value), h("Footprint", f["fp"]), h("Datasheet", f["ds"] or "~"), h("Description", ""),
                h("Manufacturer", f["mfr"]), h("MPN", f["mpn"]), h("Second-source MPN", f["second"]), h("Evidence", f["ev"]), h("DNP", "yes" if f["dnp"] else "no")]

    # ---- items: size first, then drawing with the upper left corner given
    def ends(self, p, pos, side):
        return max([self.lw(p.pins[k]) + self.stub(p, pos, k) for k, v in pos.items() if v[2] == side] or [0])

    def stub(self, p, pos, k):
        """Wire length of a local label at pin k: past the frame or symbol of the pin above."""
        framed = self.glob | RAIL | GND
        if not p.pins[k] or p.pins[k] in framed:
            return 0
        x, y, side = pos[k][:3]
        up = [p.pins[j] for j, v in pos.items() if v[2] == side and abs(v[1] - y - 2.54) < .01]
        return 2.54 if not up or up[0] not in framed else grid_up(self.lw(up[0]), 1.27)

    def size(self, it):
        if it[0] == "ic":
            p, W, H = it[1], 0, 0
            for u in range(len(pinlist(LIB.P[p.f["lib"]]))):
                hw, top, bot, pos = ic_geo(p.f["lib"], u)
                W += 2 * hw + self.ends(p, pos, "L") + self.ends(p, pos, "R") + 12.7
                H = max(H, top - bot + 11.43)
            return W, H
        if it[0] == "chain":
            mid = sum(7.62 if x in RAIL | GND else grid_up(max(5.08, tw(x) + (5 if x in self.glob else 2.54)), 1.27) for x in it[1][1:-1])
            tall = 5.08 if any(len(p.pins) == 4 for p in it[2]) else 2.54 if set(it[1][1:-1]) & (RAIL | GND) else 0
            tall += max([tw(x) for x in it[1][1:-1] if x in self.glob] or [0])
            return self.lw(it[1][0]) + self.lw(it[1][-1]) + 7.62 * len(it[2]) + mid + 7.62, 11.43 + tall
        if it[0] == "bank":
            return 15.24 * len(it[3]) + 5.08, 24.13
        return 15.24 * len(it[1]), 17.78

    def put(self, it, X, Y):
        getattr(self, "put_" + it[0])(it, grid_up(X, 1.27), grid_up(Y, 1.27))

    def put_ic(self, it, X, Y):
        p = it[1]
        name = p.f["lib"]
        self.syms.setdefault(name, sym_ic(name))
        for u in range(len(pinlist(LIB.P[name]))):
            hw, top, bot, pos = ic_geo(name, u)
            cx, cy = grid_up(X + self.ends(p, pos, "L") + 2.54 + hw, 1.27), grid_up(Y + top + 6.35, 1.27)
            self.inst(name, cx, cy, 0, u + 1, p.ref, self.fields(p, cx - hw, cy - top - 3.302, cx - hw, cy - top - 1.27, just="left"), [v[0] for v in pinlist(LIB.P[name])[u]], dnp=p.f["dnp"])
            for k, (x, y, s, _, _) in pos.items():
                a, b, net = cx + x, cy - y, p.pins[k]
                if net and net not in self.glob | RAIL | GND:           # local label on a short wire, clear of the symbols of the next pins
                    c = a + self.stub(p, pos, k) * (1 if s == "R" else -1)
                    self.wire(a, b, c, b)
                    a = c
                self.net(net, a, b, s)
            X = cx + hw + 2.54 + self.ends(p, pos, "R") + 5.08

    def part2(self, p, x, y, rot):
        kind = {"TVS": "Z"}.get(p.kind, p.kind)
        y4 = len(p.pins) == 4
        nm = "Y4" if y4 else kind
        self.syms.setdefault(nm, sym_two(kind, y4))
        if rot in (0, 180):
            props = self.fields(p, x, y - (2.54 if kind != "LED" else 3.81), x, y + (4.064 if kind == "LED" else 2.54 if not y4 else -4.572))
        else:
            props = self.fields(p, x + 2.54, y - 1.27, x + 2.54, y + 1.27, 90, "left")
        self.inst(nm, x, y, rot, 1, p.ref, props, list(p.pins), dnp=p.f["dnp"])
        if y4:
            for dx in (0, 2.54):
                self.power("M", x + dx, y + 5.08, "D")

    def put_chain(self, it, X, Y):
        nets, ps = it[1], it[2]
        y = Y + 5.08 + (2.54 if set(nets[1:-1]) & (RAIL | GND) else 0)
        x = grid_up(X + self.lw(nets[0]), 1.27)
        self.net(nets[0], x, y, "L")
        for i, p in enumerate(ps):
            if i == 0:
                self.wire(x, y, x + 1.27, y)
                x += 1.27
            c = x + 3.81
            self.part2(p, c, y, 180 if p.kind in POL and not p.f["rev"] else 0)
            x, b = c + 3.81, nets[i + 1]
            if i == len(ps) - 1:
                self.wire(x, y, x + 1.27, y)
                self.net(b, x + 1.27, y, "R")
            elif b in RAIL | GND:
                self.wire(x, y, x + 3.81, y)
                self.wire(x + 3.81, y, x + 7.62, y)
                self.dot(x + 3.81, y)
                self.power(b, x + 3.81, y, "D" if b in GND else "U")
                x += 7.62
            else:
                w = grid_up(max(5.08, tw(b) + (5 if b in self.glob else 2.54)), 1.27)
                self.wire(x, y, x + w, y)
                if b in self.glob:
                    self.net(b, x + 1.27, y, "D")
                else:
                    self.o.append(f"(label {q(b)} (at {n(x + 1.27)} {n(y)} 0) (effects (font (size 1.27 1.27)) (justify left bottom)) (uuid {q(self.u('l', b))}))")
                x += w

    def put_bank(self, it, X, Y):
        _, top, bot, ps = it
        y0, y1 = Y + 7.62, Y + 15.24
        xs = [grid_up(X + 5.08, 1.27) + 15.24 * i for i in range(len(ps))]
        for i, (x, p) in enumerate(zip(xs, ps)):
            self.part2(p, x, y0 + 3.81, 270)          # pin 1 up
            if i:
                self.wire(xs[i - 1], y0, x, y0)
                self.wire(xs[i - 1], y1, x, y1)
            if 0 < i < len(ps) - 1 or (i == 0 and len(ps) > 1):
                self.dot(x, y0)
                self.dot(x, y1)
        for net, y, d in ((top, y0, "U"), (bot, y1, "D")):
            self.net(net, xs[0], y, d if net in RAIL | GND else "L")

    def put_tps(self, it, X, Y):
        for i, p in enumerate(it[1]):
            x, y = grid_up(X + 5.08, 1.27) + 15.24 * i, Y + 7.62
            self.syms.setdefault(p.kind, sym_misc(p.kind))
            self.inst(p.kind, x, y, 0, 1, p.ref, self.fields(p, x, y - 4.318, x, y + 3.81, hide_value=p.kind == "TP"), list(p.pins), bom=False)
            if p.kind == "TP":
                self.net(p.pins["1"], x, y, "D")

    # ---- page
    def layout(self, W, H):
        """Items flow in blocks, blocks in columns. False when the page is too small."""
        bx = []
        for title, notes, items in self.s.blocks:
            sz = [self.size(i) for i in items]
            maxw = max([self.colw] + [w for w, _ in sz])
            x = y = rowh = usedw = 0
            pos = []
            for w, h in sz:
                if x and x + w > maxw:
                    x, y, rowh = 0, y + rowh, 0
                pos.append((x, y))
                x, rowh, usedw = x + w + 2.54, max(rowh, h), max(usedw, x + w)
            usedw = max([usedw, tw(title, 1.8)] + [tw(t) for t in notes])
            bx.append((usedw + 6, y + rowh + 8 + 2.3 * len(notes), pos))
        y00 = 17.78 + 2.6 * len(self.s.notes)
        place, x, y, colw = [], 12.7, y00, 0
        for w, h, pos in bx:
            if y > y00 and y + h > H - (40 if x + w > W - 122 else 12):
                x, y, colw = x + colw + 5.08, y00, 0
            if y + h > H - (40 if x + w > W - 122 else 12) or x + w > W - 12:
                return False
            place.append((x, y, w, h, pos))
            y, colw = y + h + 3.81, max(colw, w)
        self.place = place
        return True

    def fits(self, c, W, H):
        self.colw = c
        return c < W - 30 and self.layout(W, H)

    def render(self):
        for size, W, H in (("A4", 297, 210), ("A3", 420, 297), ("A2", 594, 420), ("A1", 841, 594), ("A0", 1189, 841)):
            if any(self.fits(c, W, H) for c in (120, 170, 230, 300, 380)):
                break
        else:
            raise RuntimeError(self.s.name + " does not fit")
        self.text(12.7, 12.2, self.s.title, 2.2, True)
        for i, t in enumerate(self.s.notes):
            self.text(12.7, 16.6 + 2.6 * i, t)
        for (bt, notes, items), (x, y, w, h, pos) in zip(self.s.blocks, self.place):
            self.rect(x, y, x + w, y + h)
            self.text(x + 1.5, y + 1.2, bt, 1.8, True)
            for i, t in enumerate(notes):
                self.text(x + 1.5, y + 4.4 + 2.3 * i, t)
            for (px, py), it in zip(pos, items):
                self.put(it, x + 3 + px, y + 5 + 2.3 * len(notes) + py)
        return self.file(uid("file", self.s.name), size, self.s.title)

    def file(self, fu, size, title, tail=""):
        return (f'(kicad_sch (version 20250114) (generator "eeschema") (generator_version "9.0") (uuid {q(fu)}) (paper {q(size)})\n'
                f'(title_block (title {q(title if len(title) < 46 else re.split(r" [(]|, |: ", title)[0])}) (date "{DATE}") (rev "P2") (company "LuxuryCon") (comment 1 "PROPOSED: for review. Nothing tested. Not for production.") (comment 2 "Generated by tools/lcplc/kicad. Do not edit by hand."))\n'
                "(lib_symbols\n" + "\n".join(self.syms[k] for k in sorted(self.syms)) + "\n)\n" + "\n".join(self.o) + "\n" + tail + "\n(embedded_fonts no)\n)\n")


# ------------------------------------------------------------------ projects
def power_need(parts):
    """Nets with a power input, and nets with a power output, by pin type (as the rules check sees them)."""
    need, have = set(), set()
    for p in parts:
        if p.kind == "IC":
            for u in pinlist(LIB.P[p.f["lib"]]):
                for num, _, t, _ in u:
                    if p.pins[num] and t in "wW":
                        (need if t == "w" else have).add(p.pins[num])
        need |= {x for x in p.pins.values() if x in RAIL | GND}
    return need, have


def write(*a):
    f = os.path.join(*a[:-1])
    os.makedirs(os.path.dirname(f), exist_ok=True)
    with open(f, "w", encoding="utf-8", newline="\n") as h:
        h.write(a[-1])


def table(kind, ext, descr):
    return f'({kind}_lib_table\n  (version 7)\n  (lib (name "LC_PLC")(type "KiCad")(uri "${{KIPRJMOD}}/../lib/LC_PLC.{ext}")(options "")(descr "{descr}"))\n)\n'


def build(out, sheets, projects, sources):
    """sheets: {name: Sheet}; projects: {name: (title, [sheet names], copper label)}; sources: {net: where it is fed when no pin drives it}."""
    glob = set()                       # nets on two or more sheets of one board
    for _, ns, _ in projects.values():
        lists = [set(sheets[x].nets()) for x in ns]
        glob |= {k for L in lists for k in L if sum(k in M for M in lists) > 1}
    for _, ns, _ in projects.values():
        a, b = power_need([p for x in ns for p in sheets[x].parts])
        glob |= a - b
    glob -= RAIL | GND
    root = {p: uid("root", p) for p in projects}
    users = {s: [(p, f"/{root[p]}/{uid('sheet', p, s)}") for p, (_, ns, _) in projects.items() if s in ns] for s in sheets}
    lib = {}
    for s in sheets.values():
        if not users[s.name]:
            raise RuntimeError(s.name + " is used by no project")
        d = Draw(s, glob, users[s.name])
        write(out, "shared", s.name + ".kicad_sch", d.render())
        lib.update(d.syms)
    report = {}
    for p, (title, ns, label) in projects.items():
        allp = [(s, x) for s in ns for x in sheets[s].parts]
        refs = [x.ref for _, x in allp]
        dup = sorted({r for r in refs if refs.count(r) > 1})
        if dup:
            raise RuntimeError(f"{p}: designators used twice: {dup}")
        need, have = power_need([x for _, x in allp])
        flags = sorted(need - have)
        if [f for f in flags if f not in sources]:
            raise RuntimeError(f"{p}: no source named for {[f for f in flags if f not in sources]}")
        d = Draw(Sheet("root_" + p, title), glob, [(p, "/" + root[p])])
        d.text(12.7, 12.7, title, 3, True)
        for i, t in enumerate((f"Copper label (top layer): {label}", "Sheets are shared by several boards. Change them in tools/lcplc/kicad/sheets.py, never here.",
                               "M = internal ground, M_F = field ground (isolated from M), FE = functional earth. Labels in frames are global nets.",
                               "Field 'Evidence' of each part: READ, EXTRACT, CODE RULE, NOT VERIFIED or TBD.")):
            d.text(12.7, 19 + 3 * i, t, 1.6)
        tail = []
        for i, s in enumerate(ns):
            x, y, su = 12.7 + 76.2 * (i % 5), 38.1 + 33.02 * (i // 5), uid("sheet", p, s)
            tail.append(f"(sheet (at {n(x)} {n(y)}) (size 71.12 20.32) (exclude_from_sim no) (in_bom yes) (on_board yes) (dnp no) (stroke (width 0.1524) (type solid)) (fill (color 0 0 0 0.0000)) (uuid {q(su)})"
                        f"(property \"Sheetname\" {q(s)} (at {n(x)} {n(y - .7)} 0) (effects (font (size 1.6 1.6)) (justify left bottom))) (property \"Sheetfile\" {q('../shared/' + s + '.kicad_sch')} (at {n(x)} {n(y + 20.9)} 0) (effects (font (size 1.27 1.27)) (justify left top)))"
                        f"(instances (project {q(p)} (path {q('/' + root[p])} (page {q(i + 2)})))))")
            line, k = "", 0
            for w in sheets[s].title.split() + [None]:
                if w is None or len(line) + len(w) > 50:
                    d.text(x + 2, y + 3 + 3 * k, line)
                    line, k = "", k + 1
                line += (w or "") + " "
        y = 38.1 + 33.02 * ((len(ns) + 4) // 5) + 6
        d.text(12.7, y, "Where each rail is fed (PWR_FLAG for the electrical rules check)", 1.8, True)
        d.syms["PWR_FLAG"] = SYM_FLAG
        for i, f in enumerate(flags):
            fx, fy = grid_up(20 + 132.08 * (i // 8), 1.27), grid_up(y + 10 + 10.16 * (i % 8), 1.27)
            d.inst("PWR_FLAG", fx, fy, 90, 1, f"#FLG{i + 1}", d.plain(f"#FLG{i + 1}", "PWR_FLAG", fx, fy, fx, fy, hide=True), ["1"])
            d.wire(fx, fy, fx + 15.24, fy)
            if f in RAIL | GND:
                d.o.append(f"(label {q(f)} (at {n(fx + 1.27)} {n(fy)} 0) (effects (font (size 1.27 1.27)) (justify left bottom)) (uuid {q(d.u('l', f))}))")      # KiCad reports a wire with only power symbols as not connected
            d.net(f, fx + 15.24, fy, "R")
            d.text(fx + 39, fy - .8, sources[f])
        lib.update(d.syms)
        write(out, p, p + ".kicad_sch", d.file(root[p], "A3" if len(ns) < 16 else "A2", title, "\n".join(tail) + '\n(sheet_instances (path "/" (page "1")))'))
        if not os.path.exists(os.path.join(out, p, p + ".kicad_pro")):      # pcb/build_pcb.py adds the design rules to this file
            write(out, p, p + ".kicad_pro", '{\n  "meta": {"filename": "%s.kicad_pro", "version": 3},\n  "sheets": []\n}\n' % p)
        write(out, p, "sym-lib-table", table("sym", "kicad_sym", "Symbols of the LC-C24 / LC-C60"))
        write(out, p, "fp-lib-table", table("fp", "pretty", "Footprints of the LC-C24 / LC-C60, drawn in Stage 3"))
        nets = {}
        for s, x in allp:
            for num, net in x.pins.items():
                if net:
                    nets.setdefault(net if net in glob | RAIL | GND else f"/{s}/{net}", set()).add((x.ref, num))
        report[p] = dict(parts=[x for _, x in allp], nets=nets, flags=flags, sheets=ns)
    write(out, "lib", "LC_PLC.kicad_sym", '(kicad_symbol_lib (version 20241209) (generator "kicad_symbol_editor") (generator_version "9.0")\n' + "\n".join(lib[k].replace('(symbol "LC_PLC:', '(symbol "', 1) for k in sorted(lib)) + "\n)\n")
    return report
