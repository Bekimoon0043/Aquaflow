"""IO / power boards (board A): C24R, C24T, C60R, C60T."""
import json
import os
import re

import engine as E
from engine import B, F, Layout

CALC = os.path.join(E.ROOT, "05_Engineering_Calcs")
REINF, BASIC, FUNC, PORT = 6.3, 3.0, 3.5, 4.0      # mm: calc/insulation.py; FUNC = land pattern of the ISO1212, 3.6 mm between the pad rows
GROUP = 1.3        # mm between input groups at the terminal pins (3.5 mm pitch, pad 2.1); 1.25 mm is needed (30 V functional, calc/insulation.py)
RULES = {"min_clearance": 0.15, "min_track_width": 0.15, "min_via_diameter": 0.5, "min_through_hole_diameter": 0.2, "min_via_annular_width": 0.1, "min_copper_edge_clearance": 0.3,
         "min_hole_clearance": 0.2, "min_hole_to_hole": 0.25, "min_connection": 0.0, "min_resolved_spokes": 1, "min_text_height": 0.7, "min_text_thickness": 0.08, "min_silk_clearance": 0.0,
         "solder_mask_to_copper_clearance": 0.0, "use_height_for_length_calcs": True}


def relay(L, k, x, y, up):
    """Relay on the rear, 5 x 28 mm body with its top left corner at x, y. Contacts down, or up when 'up'."""
    ref, want = f"K{k}", (x + 5 - 1.3, y + 1.9) if up else (x + 1.3, y + 28 - 1.9)
    for rot in (0, 90, 180, 270):
        p = {n: (a, b) for n, a, b in L.geo(ref).v[B, rot][0]}
        if abs(p["14"][0] - p["A1"][0]) < 0.1 and (p["14"][1] < p["A1"][1]) == up:
            L.at(ref, *want, rot, B, by="14")
            b = L.box(ref)
            assert b[0] > x - 0.6 and b[2] < x + 5.6, (ref, b)


def contacts(L, files, groups):
    """Tracks of the relay contacts from calc/relay_fit.py, fixed; one net class for each group."""
    for f in files:
        d = json.load(open(os.path.join(CALC, f"relay_tracks_{f}.json")))
        for n, l, w, pts in d["tracks"]:
            net = next(k for k in L.nets if k.split("/")[-1] == n)
            L.tracks.append((net, "FB"[l], w, [tuple(p) for p in pts]))
        for n, l, w, pts in d["tracks"]:          # change of side inside a track: one large via, about 4.4 mm of plated wall
            for m, k, _, q in d["tracks"]:
                for e in (pts[0], pts[-1]):
                    if m == n and l == 0 and k == 1 and any(max(abs(e[0] - z[0]), abs(e[1] - z[1])) < 0.01 for z in (q[0], q[-1])):
                        net = next(x for x in L.nets if x.split("/")[-1] == n)
                        if not any(abs(e[0] - x) + abs(e[1] - y) < 2.5 for r, pin in L.nets[net] for pp, x, y in L.pads(r) if pp == pin):
                            L.vias.append((net, *e, 2.4, 1.4))
    for g, (com, outs, ks) in groups.items():
        L.classes[g] = dict(nets=[com, *outs, *(f"unconnected-(K{k}-Pad12)" for k in ks)], track=1.5, neck=1.5, clear=2.4, via=1.2, drill=0.6, prio=0)
    for k in (x for _, _, ks in groups.values() for x in ks):        # slot between coil and contact pins
        p = {n: (a, b) for n, a, b in L.pads(f"K{k}")}
        y = (p["12"][1] + p["A1"][1]) / 2
        L.cuts.append((max(1.5, p["A1"][0] - 2), y - 0.6, min(L.w - 1.5, p["A1"][0] + 2), y + 0.6))


def custom_rules(L):
    """Pair clearances as KiCad custom rules, so that DRC checks the same distances as the router uses."""
    o = []
    for i, (a, b, d) in enumerate(L.pairs):
        q = lambda s, cs: "(" + " || ".join(f"{s}.NetClass == '{c}'" for c in cs) + ")"
        o.append(f'(rule "iso_{i + 1}_{a[0]}_{b[0]}"\n  (constraint clearance (min {d}mm))\n  (condition "{q("A", a)} && {q("B", b)}"))')
    L.dru = "\n".join(o) + "\n"


def supply(L):
    """Net classes that all IO boards share."""
    v = dict(via=0.6, drill=0.3)
    L.classes.update({
        "Default": dict(nets=[], track=0.2, clear=0.2, neck=0.2, **v),
        "FE": dict(nets=["FE"], track=1.0, neck=0.4, clear=0.4, prio=2, via=0.8, drill=0.4),
        "P24": dict(nets=["+24V_INT", "24V_RLY", "24V_SYS", "24V_SENSOR", "VHOLD", "CHOLD", "DC_*", "Q3_*"], track=1.0, neck=0.3, clear=0.2, prio=1, via=0.8, drill=0.4),
        "SW": dict(nets=["U5_SW", "U6_SW", "U57_SW", "U89_SW"], track=1.0, neck=0.25, clear=0.2, prio=0, **v),
        "SUP": dict(nets=["+3V3", "+5V", "M", "U1_RTN", "U2_RTN", "3V3_F", "M_F", "VF", "U6?_VDD"], track=0.4, neck=0.25, clear=0.2, prio=3, **v),
        "COIL": dict(nets=["K_*"], track=0.3, neck=0.25, clear=0.2, prio=4, **v)})


DI1 = {"1M", *(f"I0.{i}" for i in range(6)), *(f"I0_{i}_{k}" for i in range(6) for k in ("S", "IN"))}
DI2 = {"2M", *(f"I{a}" for a in ("0.6", "0.7", *(f"1.{i}" for i in range(6)))), *(f"I{a}_{k}" for a in ("0_6", "0_7", *(f"1_{i}" for i in range(6))) for k in ("S", "IN"))}
P60 = {"U60_VO", "U60_VI", "U60_G2", "U60_GI", "RS485_A", "RS485_B", "RS485_T"}
P61 = {"U61_VO", "U61_VI", "U61_G2", "U61_GI", "DMX_A", "DMX_B", "DMX_T"}
SMALL = dict(via=0.6, drill=0.3, clear=0.2, track=0.25, neck=0.2, prio=3)


def ports(L, dx=0.0, dy=0.0, flip=False):
    """Port corner around X20: one isolator in front (the port on the inner terminal row), one on the rear (outer row). Numbers for the bottom right
    corner of the C24; dx, dy move it, flip mirrors it to the top edge, where the DMX row is the inner one."""
    def m(*r):
        out = []
        for a, b, c, d in r:
            b, d = (q + dy if q < 140 else q for q in (b, d))
            out.append((a + dx, 154 - d, c + dx, 154 - b) if flip else (a + dx, b, c + dx, d))
        return out
    y = lambda v: 154 - v if flip else v
    rot = 90 if flip else 270
    (ui, uo), (pi, po), (ti, to), (si, so), (ri, ro), (fi, fo) = [q[::-1] if flip else q for q in (("U60", "U61"), ("P60", "P61"), ("TP56", "TP57"), ("S2", "S3"), ("R605", "R625"), ("FB60", "FB63"))]
    L.at("X20", 79.55 + dx, 3.75 if flip else 144.75, 0, F, by="1")
    L.at(ui, 83.0 + dx, y(133.7 + dy), rot, F), L.at(uo, 94 + dx, y(133.7 + dy), rot, B)
    L.edge = 0.35
    L.area("PL", *m((89.6, 127.9, 100.4, 130.5), (97, 130.5, 100.4, 133.5)), side=F), L.area("PL", *m((76.4, 127.9, 86.9, 133.5)), side=B)
    L.sheet_dom.update({r: "PL" for r in ("FB60", "FB63", "R600", "R620", *(f"C{q + i}" for q in (600, 620) for i in range(4)))})
    L.area(pi, *m((76.1, 137.5, 85.4, 142), (76.1, 142, 90.0, 147.4)), side=B), L.area(pi, *m((89.3, 134.6, 94.2, 142.1)), side=F)
    L.area(po, *m((92.0, 140.4, 100.4, 153.4), (76.1, 149, 92, 153.4)), side=B), L.area(po, *m((95.2, 137.5, 100.4, 141.9)), side=F)
    L.at(ti, 88.3 + dx, y(147.5), 0, B)
    L.at(si, 94.5 + dx, y(147.3), 90, F), L.at(so, 98.6 + dx, y(147.3), 90, F)
    L.at("FID3", 99 + dx, y(135.2 + dy), 0, F), L.at("FID6", 85.6 + dx, y(135.4 + dy), 0, B)
    L.sides[ri] = (F,)
    L.prefer[fi], L.prefer[fo] = (80 + dx, y(131 + dy), 1.0), (92 + dx, y(129 + dy), 1.0)
    v = dict(SMALL, neck=0.25, track=0.3)
    L.classes["P60"], L.classes["P61"] = dict(nets=sorted(P60), **v), dict(nets=sorted(P61), **v)


def buck(L, u, l, c, r, x, y, side=F):
    """Step-down regulator as TI shows it for the RNX package (LMR36015 / LMR36006): a small input capacitor at each VIN / PGND pin pair, the boot
    capacitor beside pins 3 and 4, the inductor over pin 12, VCC and feedback parts below. c, r: first number of its capacitors and resistors."""
    m = -1 if side == B else 1

    def put(ref, dx, dy, pin, to):          # middle of the part; the pad 'pin' points to the side 'to'
        v = {"u": (0, -1), "d": (0, 1), "l": (-m, 0), "r": (m, 0)}[to]
        w = {}
        for q in (0, 90, 180, 270):
            pads, b = L.geo(ref).v[side, q]
            px, py = next((i, j) for n, i, j in pads if n == pin)
            w[q] = (px - (b[0] + b[2]) / 2) * v[0] + (py - (b[1] + b[3]) / 2) * v[1]
        L.at(ref, x + m * dx, y + dy, max(w, key=w.get), side)
    L.at(u, x, y, next(q for q in (0, 180) if (lambda p: p["12"][1] < 0 and (p["2"][0] < 0) == (m > 0))({n: (i, j) for n, i, j in L.geo(u).v[side, q][0]})), side, by="org")
    k = L.geo(l).v[side, 90][1]
    h = k[3] - k[1]
    put(l, 0, -3.3 - h / 2, "1", "d")
    put(f"C{c + 4}", -2.65, -1.5, "1", "d"), put(f"C{c + 5}", 2.65, -1.5, "1", "d"), put(f"C{c + 3}", -5.3, -1.9, "1", "d")
    put(f"C{c}", -3.3, 1.35, "1", "r"), put(f"C{c + 1}", -1.4, 3.1, "1", "l")
    put(f"R{r + 1}", 1.1, 3.8, "1", "u"), put(f"R{r}", 2.7, 3.8, "2", "u"), put(f"C{c + 2}", 4.3, 3.8, "2", "u")
    put(f"R{r + 3}", 3.7, 1.15, "1", "l"), put(f"R{r + 2}", 7.1, 1.15, "2", "l")
    out = [f"C{c + i}" for i in ((6, 7, 8) if u == "U5" else (6, 7))]
    for i, q in enumerate(out):
        put(q, (i - (len(out) - 1) / 2) * 3.2, -3.3 - h - 2.45, "1", "d")


PORT_PARTS = (("R620", 96.3, 128.9, 0, F), ("C623", 99.2, 129.7, 270, F), ("FB63", 91.9, 128.9, 0, F), ("C621", 98.7, 132.5, 180, F), ("C603", 78.6, 131.7, 270, B), ("C600", 85.3, 130.7, 180, B),
              ("C620", 85.3, 132.5, 180, B), ("C601", 81.5, 130.7, 0, B), ("R600", 81.5, 128.9, 180, B), ("C602", 81.5, 132.5, 0, B), ("C622", 85.3, 128.9, 180, B), ("FB60", 78.1, 128.9, 180, B))


def port_parts(L, dx, flip=False):
    """Supply parts of the two port isolators as the engine found them for the C24R; mirrored for the top edge, where U60 and U61 change sides."""
    sw = lambda r: ({"FB60": "FB63", "FB63": "FB60"}.get(r) or r[:2] + {"0": "2", "2": "0"}[r[2]] + r[3:]) if flip else r
    for r, x, y, q, s in PORT_PARTS:
        L.at(sw(r), x + dx, 154 - y if flip else y, (-q) % 360 if flip else q, s)


def logic(L):
    return tuple(c for c in L.classes if c not in L.iso)


def c24r():
    L = Layout("A-C24R", 101, 154, 4)
    w = L.w
    ac = {"AC_L", "AC_N", "AC_LF"}
    L.dom_of = lambda n: "AC" if n in ac else "DI1" if n in DI1 else "DI2" if n in DI2 else "P60" if n in P60 else "P61" if n in P61 else "FE" if n == "FE" else "RL" if re.fullmatch(r"\dL|Q\d\.\d", n) else "L"
    groups = {"RL1": ("1L", [f"Q0.{i}" for i in range(4)], range(1, 5)), "RL2": ("2L", [f"Q0.{i}" for i in range(4, 8)], range(5, 9)), "RL3": ("3L", ["Q1.0", "Q1.1"], range(9, 11))}
    # fixed places
    for r, x, y in (("X10", 5.34, 6.5), ("X11", 33.55, 3.75), ("X12", 69.55, 6.5), ("X13", 5.34, 147.5)):
        L.at(r, x, y, 0, F, by="1")
    for i, p in enumerate(((3, 75), (98, 25), (98, 75), (72.8, 133), (3, 133))):
        L.at(f"H{i + 1}", *p)
    L.at("J60", 42, 46.5, 270, F), L.at("J61", 80, 46.5, 270, F)
    L.at("PS1", 71.5, 69, 0, B, by="org")
    L.at("F1", 3.2, 19.5, 270, B), L.at("RV1", 10.4, 21, 90, B)
    import compact_layout as CL
    for k, (x, y) in enumerate(CL.RELAYS24):
        relay(L, k + 1, x, y, False)
    for i, x in enumerate((27.4, 33.2, 39.0, 48.4, 54.2, 60.0, 65.8)):
        L.at(f"U{30 + i}", x, 25.4, 90, F)
    L.at("J62", 93, 17.5, 0, B)
    for i, x, y, s in ((1, 97.5, 4, F), (2, 25, 3, F), (4, 97.5, 4, B), (5, 25, 3, B)):
        L.at(f"FID{i}", x, y, 0, s)
    # areas of the circuits
    L.area("DI1", (22.4, 12.6, 43.2, 23.8)), L.area("DI2", (46.2, 12.6, 68.6, 23.8))
    L.area("L", (71.6, 12.6, 100.4, 87.3), (22.4, 27.4, 71.6, 87.3))
    L.area("FE", (80, 12.6, 100.4, 40)), L.area("FE+L", (80, 12.6, 100.4, 40)), L.area("AC", (0.6, 11, 13.6, 72))
    buck(L, "U5", "L1", 60, 20, 60, 74), buck(L, "U6", "L2", 70, 25, 40, 74)
    L.sides = {"*": (F, B), "C2": (B,), "C11": (B,), "S2": (F,), "S3": (F,), "L": (F,), "TP": (B, F), "di_c24": (F, B)}
    for r, x, y in (("U1", 60, 33), ("U46", 34, 73), ("U47", 60, 73), ("Q1", 50, 82), ("U5", 60, 58), ("U6", 80, 60), ("C2", 78, 60), ("C11", 85, 35), ("U80", 76, 18), ("U81", 76, 26), ("Q80", 85, 17), ("Q81", 93, 33)):
        L.prefer[r] = (x, y, 1.0)
    # copper
    supply(L)
    ports(L)
    L.classes["AC1"] = dict(nets=["AC_L"], track=2.0, neck=1.2, clear=BASIC, prio=0, via=1.2, drill=0.6)
    L.classes["AC2"] = dict(nets=["AC_N"], track=2.0, neck=1.2, clear=BASIC, prio=0, via=1.2, drill=0.6)
    L.classes["AC3"] = dict(nets=["AC_LF"], track=2.0, neck=1.2, clear=BASIC, prio=0, via=1.2, drill=0.6)
    v = dict(via=0.6, drill=0.3, clear=0.2, track=0.25, neck=0.2, prio=3)
    L.classes["DI1"] = dict(nets=[*sorted(DI1), *(f"unconnected-(U{u}-SUB*" for u in (30, 31, 32))], **v)
    L.classes["DI2"] = dict(nets=[*sorted(DI2), *(f"unconnected-(U{u}-SUB*" for u in (33, 34, 35, 36))], **v)
    contacts(L, ["C24R"], groups)
    L.iso = ("AC1", "AC2", "AC3", "DI1", "DI2", "P60", "P61", "FE", *groups)
    lo, AC, RL, PP = logic(L), ("AC1", "AC2", "AC3"), tuple(groups), ("P60", "P61")
    L.pairs = [(AC, lo + ("DI1", "DI2") + PP + RL, REINF), (AC, ("FE",), BASIC - 0.02), (RL, lo + PP + ("DI1", "DI2"), REINF), (RL, ("FE",), BASIC),
               (("RL1",), ("RL2", "RL3"), 2.95), (("RL2",), ("RL3",), 2.95), (("DI1", "DI2"), lo + PP, FUNC), (("DI1",), ("DI2",), GROUP), (PP, lo, PORT), (("P60",), ("P61",), GROUP), (("FE",), ("DI1", "DI2") + PP, 0.8)]
    L.keep = [("F12B", (14, 12, 22, 72), "all", "PS1 isolation band")]
    M = [(71.2, 0.5, w - 0.5, 28), (22.3, 28, w - 0.5, 87.4), (99.4, 87.4, w - 0.4, 128), (76.2, 127.8, w - 0.4, 130.6)]
    poly = [(71.2, 0.5), (w - 0.5, 0.5), (w - 0.5, 87), (w - 0.4, 87.4), (w - 0.4, 130.6), (76.2, 130.6), (76.2, 127.8), (99.4, 127.8), (99.4, 87.4), (22.3, 87.4), (22.3, 28), (71.2, 28)]
    L.zones = [("M", "1", poly, 0, 0.25, 0.2), ("M", "2FB", poly, 0, 0.25, 0.25)]
    L.planes = [("M", "1", r) for r in M]
    L.route_layers = {"F": (100, 0), "2": (110, 0), "B": (105, 0)}
    L.rules = RULES
    L.texts = [(86, 124.5, L.copper, 0.9, B)]
    L.post = lambda q: (pour(q, "U1_RTN", ("U1",)), fans(q, ("U1", "Q1", "U5")))
    return L


def stitch(L, net, spots, d=0.6, h=0.3):
    """Fixed vias of a pour or plane."""
    n = next(k for k in L.nets if k.split("/")[-1] == net)
    L.vias += [(n, x, y, d, h) for x, y in spots]


FLD = {"M_F", "3V3_F", "EN_F", "F_MISO", "F_MOSI", "F_SCK", "F_CS_N", "F_FLT_N", "1L+", "2L+", "3L+", "VF"}


def is_field(n):
    return n in FLD or bool(re.fullmatch(r"Q\d\.\d|PP\d|U5[35-9]_.*|U57_.*|U89_.*", n)) and n not in ("U56_DIA", "U56_FLT")


def field(L, ics):
    """Net classes of the transistor output side. ics: parts whose open pins belong to it."""
    pins = [f"unconnected-({u}-*" for u in ics]
    L.classes["VL"] = dict(nets=["1L+", "2L+", "3L+"], track=2.0, neck=0.25, clear=0.2, prio=1, via=0.8, drill=0.4)
    L.classes["OUT"] = dict(nets=["Q?.?"], track=1.2, neck=0.25, clear=0.2, prio=1, via=0.8, drill=0.4)
    L.classes["FSW"] = dict(nets=["U57_SW", "U89_SW"], track=1.0, neck=0.25, clear=0.2, prio=0, via=0.6, drill=0.3)
    L.classes["FSUP"] = dict(nets=["M_F", "3V3_F", "VF"], track=0.4, neck=0.25, clear=0.2, prio=3, via=0.6, drill=0.3)
    L.classes["FLD"] = dict(nets=[*sorted(FLD - {"M_F", "3V3_F", "VF", "1L+", "2L+", "3L+"}), "PP?", "U53_*", "U55_*", "U56_V*", "U56_S*", "U56_L?", "U56_E?", "U56_DE", "U56_F_N", "U57_*", "U89_*", "U59_*", *(p for p in pins)], **dict(SMALL, track=0.2))
    return ("VL", "OUT", "FSW", "FSUP", "FLD")


def c24t():
    L = Layout("A-C24T", 101, 154, 4)
    w = L.w
    L.dom_of = lambda n: "DI1" if n in DI1 else "DI2" if n in DI2 else "P60" if n in P60 else "P61" if n in P61 else "FE" if n == "FE" else "FLD" if is_field(n) else "L"
    for r, x, y in (("X10", 5.34, 6.5), ("X11", 33.55, 3.75), ("X12", 69.55, 6.5), ("X13", 5.34, 147.5)):
        L.at(r, x, y, 0, F, by="1")
    for i, p in enumerate(((3, 73), (98, 50), (98, 74), (73, 112), (3, 110))):
        L.at(f"H{i + 1}", *p)
    L.at("J60", 42, 46.5, 270, F), L.at("J61", 80, 46.5, 270, F)
    for i, x in enumerate((27.4, 33.2, 39.0, 48.4, 54.2, 60.0, 65.8)):
        L.at(f"U{30 + i}", x, 25.4, 90, F)
    L.at("J62", 94, 68, 0, B), L.at("J63", 83, 64.5, 0, B)
    for i, x, y, s in ((1, 97.5, 4, F), (2, 25, 3, F), (4, 97.5, 4, B), (5, 25, 3, B)):
        L.at(f"FID{i}", x, y, 0, s)
    Y = 116.2
    for r, x in (("U50", 12), ("U52", 23), ("U51", 38), ("U58", 56)):
        L.at(r, x, Y, 270, F)
    L.at("U53", 14, 127, 90, F), L.at("U55", 40, 127.5, 0, F), L.at("U56", 56, 127.5, 90, F)
    L.area("DI1", (22.4, 12.6, 43.2, 23.8)), L.area("DI2", (46.2, 12.6, 68.6, 23.8))
    L.area("L", (71.6, 12.6, 100.4, 127), (0.6, 27.4, 71.6, 111.2), (0.6, 12.6, 19, 27.4))
    L.area("FE", (80, 12.6, 100.4, 40)), L.area("FE+L", (80, 12.6, 100.4, 40))
    L.at("F2", 7.5, 15, 180, F), L.at("Q3", 10, 22, 0, F)
    L.area("FLD", (0.6, 120.8, 71.2, 141.8)), L.area("FLD", (0.6, 141.8, 71.2, 153), side=B)
    for x0, x1, y0, y1 in ((8, 20, 130.8, 137.5), (35.5, 44.5, 131.2, 137.5), (36.5, 43.5, 120.8, 123.9), (52.5, 59.5, 130.2, 137.5), (31.5, 36.2, 124.6, 130.6)):      # output copper and supply vias beside the drivers
        L.block_off((x0, y0, x1, y1), side=F)
    buck(L, "U5", "L1", 60, 20, 60, 86), buck(L, "U6", "L2", 70, 25, 40, 86)
    L.sides = {"*": (F, B), "C3": (B,), "C11": (B,), "C50": (B,), "S2": (F,), "S3": (F,), "L": (F,), "TP": (B, F), "D2": (B,), "D5": (B,), "U57": (B,), "L50": (B,)}
    for r, x, y in (("D2", 4, 22), ("D5", 12, 22), ("U4", 16, 24), ("U1", 62, 33), ("U2", 70, 62), ("C3", 12, 34), ("U5", 60, 64), ("U6", 45, 64), ("C11", 85, 35), ("U80", 76, 18), ("U81", 76, 26), ("Q80", 85, 17), ("Q81", 93, 33), ("U7", 30, 58),
                    ("C50", 12, 138), ("U57", 62, 135), ("D90", 5, 138), ("D91", 32, 138)):
        L.prefer[r] = (x, y, 1.0)
    supply(L)
    ports(L)
    L.area("PL", (89.6, 125.4, 100.4, 127.9), side=F), L.area("PL", (76.4, 125.4, 86.9, 127.9), side=B)
    L.classes["DI1"] = dict(nets=[*sorted(DI1), *(f"unconnected-(U{u}-SUB*" for u in (30, 31, 32))], **SMALL)
    L.classes["DI2"] = dict(nets=[*sorted(DI2), *(f"unconnected-(U{u}-SUB*" for u in (33, 34, 35, 36))], **SMALL)
    L.classes["SUP"]["nets"] = [n for n in L.classes["SUP"]["nets"] if n not in ("3V3_F", "M_F", "VF")]
    L.classes["SW"]["nets"] = ["U5_SW", "U6_SW"]
    fl = field(L, ("U53", "U55", "U56", "U57"))
    L.iso = ("DI1", "DI2", "P60", "P61", "FE", *fl)
    lo, PP = logic(L), ("P60", "P61")
    L.pairs = [(("DI1", "DI2"), lo + PP + fl, FUNC), (("DI1",), ("DI2",), GROUP), (PP, lo + fl, PORT), (("P60",), ("P61",), GROUP), (fl, lo, FUNC), (("FE",), ("DI1", "DI2") + PP + fl, 0.8)]
    y0, y1 = 119.0, 153.5
    L.keep = [("2", (0.5, y0, 72, y1), "track", "In2: load supply planes")]
    poly = [(71.2, 0.5), (w - 0.5, 0.5), (w - 0.5, 130.6), (76.2, 130.6), (76.2, 113.4), (0.5, 113.4), (0.5, 0.5), (22, 0.5), (22, 28), (71.2, 28)]
    L.zones = [("M", "1", poly, 0, 0.25, 0.2), ("M", "2FB", poly, 0, 0.25, 0.25), ("M_F", "1", (0.5, y0, 72, y1), 0, 0.25, 0.2), ("M_F", "FB", (0.5, y0, 72, y1), 0, 0.25, 0.25),
               ("1L+", "2", (0.5, y0, 26.5, y1), 0, 0.25, 0.25), ("2L+", "2", (27, y0, 72, y1), 0, 0.25, 0.25)]
    L.planes = [("M", "1", r) for r in ((71.2, 0.5, w - 0.5, 130.6), (0.5, 28, w - 0.5, 113.4), (0.5, 0.5, 22, 28.5))]
    L.planes += [("M_F", "1", (0.5, y0, 72, y1)), ("1L+", "2", (0.5, y0, 26.5, y1)), ("2L+", "2", (27, y0, 72, y1))]
    L.route_layers = {"F": (100, 0), "2": (110, 0), "B": (105, 0)}
    L.rules = RULES
    L.texts = [(88, 125, L.copper, 0.9, B)]

    def post(q):
        pour(q, "U1_RTN", ("U1",)), pour(q, "U2_RTN", ("U2",)), fans(q, ("U1", "U2", "Q1", "Q3", "U5", "U53", "U55", "U56"))
    L.post = post
    return L


DIG = [{f"{g + 1}M", *(f"I{g}.{i}" for i in range(8)), *(f"I{g}_{i}_{k}" for i in range(8) for k in ("S", "IN"))} for g in range(5)]


SPAN60 = ((22.4, 35.8), (37.8, 51.2), (53.2, 66.6), (68.6, 82.0), (83.6, 91.0))      # x range of the five input groups on the C60 boards


def group_planes(L, y0=11.0, y1=29.0):
    """Common return 1M to 5M of every input group as a copper area on In1 under its own group (In1 is free there).
    The router reaches it with vias; y1 keeps the 3.5 mm to the earth plane M of the logic, which starts at y 33."""
    for g, (x0, x1) in enumerate(SPAN60):
        n = next(k for k in L.nets if k.split("/")[-1] == f"{g + 1}M")
        r = (x0 + 0.2, y0, x1 - 0.2, y1)
        L.zones.append((n, "1", r, 0, 0.25, 0.25)), L.planes.append((n, "1", r))


def inputs60(L, rear=24.4, last=(87.0, 27.9)):
    """rear: y of the rear ICs, last: y of the front IC of group 5 (the C60R needs them clear of PS1 and H1). 36 inputs: half of each group in front, half on the rear, in one x range for each group. Terminals, series resistors and ICs have fixed places; the small parts are placed by the engine."""
    cols = ((25.9, 32.3), (41.3, 47.7), (56.7, 63.1), (72.1, 78.5), (87.0,))
    span = SPAN60
    for g, (c, (x0, x1)) in enumerate(zip(cols, span)):
        for k in range(2 * len(c)):
            front = k < len(c)
            x, y = ((c[k % len(c)], 30.6) if g < 4 else last) if front else (c[k % len(c)], rear)
            L.at(f"U{300 + 4 * g + k}", x, y, 90, F if front else B)
            if front:
                L.block_off((x - 2.9, y - 4.1, x + 2.9, y - 3.5), side=F)      # free strip in front of the field-side pins: room for their vias
        for k in range(2 * len(c)):          # series resistors upright in a row below the terminals, terminal side up
            for i in (0, 1):
                ref, side = f"R{300 + 4 * (4 * g + k) + i}", F if k < len(c) else B
                rot = next(q for q in (90, 270) if next(y for n, x, y in L.geo(ref).v[side, q][0] if n == "1") < 0)
                L.at(ref, c[k % len(c)] + (-1.3, 1.3)[i], 15.4 if side == F else 14.1, rot, side)      # rear: 1.3 mm from the terminal pins of the next group
        L.at(f"TP{20 + g}", *((24.2, 6.5), (29.3, 6.7), (60.3, 6.5), (67.5, 6.7), (83.4, 14))[g], 0, B)
        L.area(f"DI{g + 1}", (x0, 12.6, x1, 26.8 if g < 4 else 24.0), side=F), L.area(f"DI{g + 1}", (x0, 11.6, x1, 22.4), side=B)
        ics = [300 + 4 * g + k for k in range(2 * len(c))]
        L.classes[f"DI{g + 1}"] = dict(nets=[*sorted(DIG[g]), *(f"unconnected-(U{u}-SUB*" for u in ics)], **dict(SMALL, track=0.2, neck=0.15))      # input currents of a few mA; 0.15 mm necks between pads: DP-19 (70 um copper)
    for i, x in enumerate((24.6, 29.1, 33.6)):        # group 1M: dual surge diodes instead of the filter capacitors
        L.at(f"D{300 + i}", x, 20.2, 90, F)
    L.at("C300", 35.55, 12.75, 90, B), L.at("C301", 35.55, 15.85, 90, B)
    L.area("L", (22.4, 28.6, 91, 29.8), side=B)


def dom60(n):
    g = next((i for i, s in enumerate(DIG) if n in s), None)
    return f"DI{g + 1}" if g is not None else "P60" if n in P60 else "P61" if n in P61 else "FE" if n == "FE" else None


DIS = tuple(f"DI{i}" for i in range(1, 6))


def c60r():
    L = Layout("A-C60R", 171, 154, 4)
    w = L.w
    ac = {"AC_L", "AC_N", "AC_LF"}
    L.dom_of = lambda n: dom60(n) or ("AC" if n in ac else "RL" if re.fullmatch(r"\dL|Q\d\.\d", n) else "L")
    groups = {f"RL{g + 1}": (f"{g + 1}L", [f"Q{g // 2}.{4 * (g % 2) + i}" for i in range(4)], range(4 * g + 1, 4 * g + 5)) for g in range(6)}
    import c60_layout as C6
    x0 = {k: x for r in C6.ROWS["R"] for k, x in r}
    for r, y in (("X10", 6.5), ("X11", 3.75), ("X14", 3.75), ("X15", 6.5), ("X13", 147.5), ("X12", 147.5)):
        L.at(r, x0[r] + 1.8 + (2.54 if r in ("X10", "X13", "X15") else 1.75), y, 0, F, by="1")
    for i, p in enumerate(((92, 33), (3, 133), (166.5, 75), (167.5, 135), (111, 135))):
        L.at(f"H{i + 1}", *p)
    L.at("J60", 42, 46.5, 270, F), L.at("J61", 80, 46.5, 270, F)
    L.at("PS1", 89.0, 79, 0, B, by="org")
    L.at("F1", 3.2, 18.5, 270, B), L.at("RV1", 10.4, 18.6, 90, B)
    for k, (x, y, d) in enumerate(C6.RELAYS60):
        relay(L, k + 1, x, y, d < 0)
    L.at("J62", 153.5, 72, 0, B), L.at("J63", 142, 72, 0, B)
    for i, x, y, s in ((1, 107, 14, F), (2, 21.9, 3, F), (4, 107, 14, B), (5, 21.9, 3, B)):
        L.at(f"FID{i}", x, y, 0, s)
    L.at("C35", 97.6, 55.9, 90, B)          # DVDT capacitor beside the ILIM resistor: the two neighbouring pins of U2 leave the same way
    inputs60(L, 23.0, (87.0, 26.6))          # clear of the PS1 courtyard (y 26.7) and of H1
    L.at("U313", 78.5, 29.9, 90, F)          # 3.5 mm from the +V pin of PS1
    L.area("DI5", (91.0, 10.6, 97.0, 19.0)), L.area("DI5", (91.0, 10.6, 97.0, 19.0), side=B)      # beside X14 (I4.1 to I4.3); 7 mm from the contact pin of K17
    L.area("L", (22.4, 33, 91.2, 88.3), (91.2, 44.2, 170.2, 88.3)), L.area("AN", (115.8, 129.8, 135, 141.8)), L.area("AN", (115.8, 129.8, 135, 153.2), side=B)
    L.sheet_dom["analog"] = "AN"
    L.sheet_dom.update({r: "L" for r in ("U80", "U81", "Q80", "Q81")})        # no room beside X12: these sit higher up, in the logic area
    for d in ("FE", "FE+L"):
        L.area(d, (115.8, 129.8, 135, 141.8)), L.area(d, (115.8, 129.8, 135, 153.2), side=B)
    L.area("AC", (0.6, 11, 13.6, 80))
    buck(L, "U5", "L1", 60, 20, 128.5, 70), buck(L, "U6", "L2", 70, 25, 112.6, 70)
    L.sides = {"*": (F, B), "C2": (B,), "C11": (B,), "S2": (F,), "S3": (F,), "L": (F,), "TP": (B, F)}
    for r, x, y in (("U1", 100, 58), ("U2", 116, 58), ("U5", 130, 62), ("U6", 70, 58), ("U7", 160, 60), ("C2", 110, 70), ("C11", 98, 70), ("U98", 40, 60), ("U99", 56, 60), ("Q1", 96, 80),
                    ("U91", 40, 76), ("U92", 80, 76), ("U93", 120, 76), ("U94", 135, 56), ("U80", 120, 84), ("U81", 126, 84), ("Q80", 132, 84), ("Q81", 138, 84)):
        L.prefer[r] = (x, y, 1.0)
    supply(L)
    ports(L, 63.0)
    port_parts(L, 63.0)
    for i, n in enumerate(("AC_L", "AC_N", "AC_LF")):
        L.classes[f"AC{i + 1}"] = dict(nets=[n], track=2.0, neck=1.2, clear=BASIC, prio=0, via=1.2, drill=0.6)
    contacts(L, ["C60R_low", "C60R_up"], groups)
    AC, RL, PP = ("AC1", "AC2", "AC3"), tuple(groups), ("P60", "P61")
    L.iso = (*AC, *DIS, *PP, "FE", *RL)
    lo = logic(L)
    L.pairs = [(AC, lo + DIS + PP + RL, REINF), (AC, ("FE",), BASIC - 0.02), (RL, lo + PP + DIS, REINF), (RL, ("FE",), BASIC), *((RL[i:i + 1], RL[i + 1:], 2.95) for i in range(5)),
               (DIS, lo + PP, FUNC), *((DIS[i:i + 1], DIS[i + 1:], GROUP) for i in range(4)), (PP, lo, PORT), (("P60",), ("P61",), GROUP), (("FE",), DIS + PP, 0.8)]
    L.keep = [("F12B", (13.9, 11.9, 22.1, 80.1), "all", "PS1 isolation band")]      # 0.1 mm more than the band: the router works on a 0.1 mm grid
    e = w - 0.5
    poly = [(22.3, 33), (91, 33), (91, 44), (e, 44), (e, 132), (115.6, 132), (115.6, 129.6), (162.8, 129.6), (162.8, 88.6), (22.3, 88.6)]
    poly = [(22.3, 33), (91, 33), (91, 44), (e, 44), (e, 132), (135.2, 132), (135.2, 153.5), (115.6, 153.5), (115.6, 129.6), (162.8, 129.6), (162.8, 88.6), (22.3, 88.6)]
    L.zones = [("M", "1", poly, 0, 0.25, 0.2), ("M", "2FB", poly, 0, 0.25, 0.25)]
    L.planes = [("M", "1", r) for r in ((22.3, 33, 91, 88.6), (22.3, 44, e, 88.6), (162.8, 88, e, 132))]      # the pour under the analog part is joined by tracks: the 2.4 mm strip to it does not fill
    L.route_layers = {"F": (100, 0), "2": (110, 0), "B": (105, 0)}
    group_planes(L)
    L.rules = RULES
    L.texts = [(150, 126, L.copper, 0.9, B)]
    L.post = lambda q: (pour(q, "U1_RTN", ("U1",)), pour(q, "U2_RTN", ("U2",)), fans(q, ("U1", "U2", "Q1", "U5")))
    L.seconds = 7000
    return L


def c60t():
    L = Layout("A-C60T", 171, 154, 4)
    w = L.w
    L.dom_of = lambda n: dom60(n) or ("FLD" if is_field(n) else "L")
    import c60_layout as C6
    x0 = {k: x for r in C6.ROWS["T"] for k, x in r}
    for r, y in (("X10", 6.5), ("X11", 3.75), ("X14", 3.75), ("X12", 6.5), ("X13", 147.5), ("X15", 147.5)):
        L.at(r, x0[r] + 1.8 + (2.54 if r in ("X10", "X13", "X15") else 1.75), y, 0, F, by="1")
    for i, p in enumerate(((3, 78), (168, 58), (100, 72), (168, 30), (3, 111), (167.5, 111))):
        L.at(f"H{i + 1}", *p)
    L.at("J60", 42, 46.5, 270, F), L.at("J61", 80, 46.5, 270, F)
    L.at("J62", 164, 68, 0, B), L.at("J63", 153, 68, 0, B)
    for i, x, y, s in ((1, 106, 14, F), (2, 21.9, 3, F), (4, 106, 14, B), (5, 21.9, 3, B)):
        L.at(f"FID{i}", x, y, 0, s)
    inputs60(L, 23.0)          # rear ICs as on the C60R: more room for their logic-side tracks
    L.at("F2", 7.5, 15, 180, F), L.at("Q3", 10, 22, 0, F)
    for r, x in (("U50", 14), ("U52", 26), ("U51", 60)):
        L.at(r, x, 116.2, 270, F)
    L.at("U53", 14, 127, 90, F)
    for i, x in enumerate((36, 62, 96, 122, 144)):
        L.at(f"U{55 + i}", x, 127.5, 0, F)
    L.area("L", (0.6, 33, 170.4, 111.2)), L.area("L", (0.6, 12.6, 18.8, 33)), L.area("L", (94.8, 12.6, 138.6, 33)), L.area("AN", (94.8, 12.6, 138.4, 37)), L.area("L", (138.6, 26.2, 170.4, 33)), L.area("L", (22.4, 28.6, 91, 33), side=B)
    L.sheet_dom["analog"] = "AN"
    for d in ("FE", "FE+L"):
        L.area(d, (108, 12.6, 138.6, 36))
    L.area("FLD", (0.6, 120.8, 170.4, 141.8)), L.area("FLD", (0.6, 141.8, 170.4, 153), side=B)
    L.block_off((8, 130.8, 20, 137.5), side=F)          # output copper and supply vias beside the drivers
    for x in (36, 62, 96, 122, 144):
        L.block_off((x - 4.5, 131.2, x + 4.5, 137.5), (x - 3.5, 120.8, x + 3.5, 123.9), side=F)
        if x != 62:          # TPS274C65: room for the ten signal tracks of its left pin row
            L.block_off((x - 8.5, 124.6, x - 3.8, 130.6), side=F)
    buck(L, "U5", "L1", 60, 20, 112, 72), buck(L, "U6", "L2", 70, 25, 72, 72), buck(L, "U89", "L50", 590, 590, 79, 136, B)
    L.sides = {"*": (F, B), "C3": (B,), "C11": (B,), "C50": (B,), "S2": (F,), "S3": (F,), "L": (F,), "TP": (B, F), "Q3": (F,), "D2": (B,), "D5": (B,), "U89": (B,), "L50": (B,)}
    for r, x, y in (("D2", 4, 22), ("D5", 12, 22), ("U4", 16, 24), ("U1", 112, 50), ("U2", 135, 60), ("C3", 12, 42), ("U5", 110, 62), ("U6", 70, 62), ("C11", 125, 50), ("U98", 40, 62), ("U99", 56, 62), ("U7", 20, 60),
                    ("U80", 112, 20), ("U81", 112, 28), ("Q80", 124, 18), ("Q81", 124, 27), ("C50", 12, 138), ("U89", 79, 130), ("D90", 5, 138), ("D91", 52, 138), ("D92", 109, 138)):
        L.prefer[r] = (x, y, 1.0)
    supply(L)
    ports(L, 63.0, 0.0, True)
    port_parts(L, 63.0, True)
    L.classes["SUP"]["nets"] = [n for n in L.classes["SUP"]["nets"] if n not in ("3V3_F", "M_F", "VF")]
    L.classes["SW"]["nets"] = ["U5_SW", "U6_SW"]
    fl, PP = field(L, ("U53", "U55", "U56", "U57", "U58", "U59", "U89")), ("P60", "P61")
    L.classes["FLD"]["nets"] += ["U57_*", "U58_*", "U56_*"]
    L.iso = (*DIS, *PP, "FE", *fl)
    lo = logic(L)
    L.pairs = [(DIS, lo + PP + fl, FUNC), *((DIS[i:i + 1], DIS[i + 1:], GROUP) for i in range(4)), (PP, lo + fl, PORT), (("P60",), ("P61",), GROUP), (fl, lo, FUNC), (("FE",), DIS + PP + fl, 0.8)]
    y0, y1, e = 119.0, 153.5, w - 0.5
    L.keep = [("2", (0.5, y0, e, y1), "track", "In2: load supply planes")]
    poly = [(0.5, 0.5), (22, 0.5), (22, 33), (94.5, 33), (94.5, 0.5), (138.8, 0.5), (138.8, 23.2), (e, 23.2), (e, 113.4), (0.5, 113.4)]
    L.zones = [("M", "1", poly, 0, 0.25, 0.2), ("M", "2FB", poly, 0, 0.25, 0.25), ("M_F", "1", (0.5, y0, e, y1), 0, 0.25, 0.2), ("M_F", "FB", (0.5, y0, e, y1), 0, 0.25, 0.25)]
    L.planes = [("M", "1", r) for r in ((0.5, 0.5, 22, 34), (0.5, 33, e, 113.4), (94.5, 0.5, 138.8, 34), (94.5, 23.2, e, 34))] + [("M_F", "1", (0.5, y0, e, y1))]
    for n, a, b in (("1L+", 0.5, 47), ("2L+", 47.5, 106), ("3L+", 106.5, e)):
        L.zones.append((n, "2", (a, y0, b, y1), 0, 0.25, 0.25)), L.planes.append((n, "2", (a, y0, b, y1)))
    L.route_layers = {"F": (100, 0), "2": (110, 0), "B": (105, 0)}
    group_planes(L)
    L.rules = RULES
    L.texts = [(120, 100, L.copper, 0.9, B)]
    L.post = lambda q: (pour(q, "U1_RTN", ("U1",)), pour(q, "U2_RTN", ("U2",)), fans(q, ("U1", "U2", "Q1", "Q3", "U5", "U53", "U55", "U56", "U57", "U58", "U59")))
    L.seconds = 7000
    return L


def fans(L, refs, out=2.2):
    """Copper areas from the supply and output pins of the power parts outwards, on the side of the part: the tracks there are only as wide as the pin."""
    wide, k = {c for c in ("P24", "VL", "OUT") if c in L.classes}, 20
    for ref in (r for r in refs if r in L.pos):
        x0, y0, x1, y1 = L.box(ref)
        cx, cy, side, f = (x0 + x1) / 2, (y0 + y1) / 2, L.pos[ref][3], E.posed(L.parts[ref].f["fp"], L.pos[ref][3], L.pos[ref][2])
        ox, oy = L.pos[ref][:2]
        rows = {}
        for p in f.Pads():
            net = L.parts[ref].full.get(p.GetNumber())
            if net and L.net_class(net) in wide:
                b = p.GetBoundingBox()
                q = (ox + b.GetLeft() / 1e6, oy + b.GetTop() / 1e6, ox + b.GetRight() / 1e6, oy + b.GetBottom() / 1e6)
                mx, my = (q[0] + q[2]) / 2 - cx, (q[1] + q[3]) / 2 - cy
                d = "x" if abs(mx) / (x1 - x0) > abs(my) / (y1 - y0) else "y"
                rows.setdefault((net, d, (mx if d == "x" else my) > 0), []).append(q)
        for (net, d, pos), qs in sorted(rows.items()):
            lo = 0 if d == "y" else 1             # pads of the row in order; pads of one net that are neighbours get one area
            qs.sort(key=lambda q: q[lo])
            gs = [[qs[0]]]
            for q in qs[1:]:
                gs[-1].append(q) if q[lo] - gs[-1][-1][lo + 2] < 0.5 else gs.append([q])
            for g in gs:
                r = [min(q[0] for q in g) - 0.1, min(q[1] for q in g) - 0.1, max(q[2] for q in g) + 0.1, max(q[3] for q in g) + 0.1]
                if d == "x":
                    r[2 if pos else 0] += out if pos else -out
                else:
                    r[3 if pos else 1] += out if pos else -out
                r = (max(r[0], 0.5), max(r[1], 0.5), min(r[2], L.w - 0.5), min(r[3], L.h - 0.5))
                L.zones.append((net, side, r, k, 0.2, 0.2, True, f"pins_{ref}_{k}"))
                k += 1


def pour(L, net, refs, layers="FB", grow=1.0):
    """Local copper area around the placed parts, for heat and short returns."""
    b = [L.box(r) for r in refs[:1]]
    x0, y0, x1, y1 = min(q[0] for q in b) - grow, min(q[1] for q in b) - grow, max(q[2] for q in b) + grow, max(q[3] for q in b) + grow
    n = next(k for k in L.nets if k.split("/")[-1] == net)
    L.zones.append((n, layers, (x0, y0, x1, y1), 5, 0.25, 0.25, True))


ALL = {"A-C24R": c24r, "A-C24T": c24t, "A-C60R": c60r, "A-C60T": c60t}
