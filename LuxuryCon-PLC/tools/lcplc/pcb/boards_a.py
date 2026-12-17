"""IO / power boards (board A): C24R, C24T, C60R, C60T."""
import json
import os
import re

import engine as E
from engine import B, F, Layout

CALC = os.path.join(E.ROOT, "05_Engineering_Calcs")
REINF, BASIC, FUNC, PORT = 6.3, 3.0, 3.5, 4.0      # mm: calc/insulation.py; FUNC = land pattern of the ISO1212, 3.6 mm between the pad rows
GROUP = 1.4        # mm between input groups at the terminal pins (3.5 mm pitch, pad 2.1); 1.25 mm is needed (30 V functional, calc/insulation.py)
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
    for g, (com, outs, ks) in groups.items():
        L.classes[g] = dict(nets=[com, *outs, *(f"unconnected-(K{k}-Pad12)" for k in ks)], track=1.5, neck=1.5, clear=2.4, via=1.2, drill=0.6, prio=0)
    for k in (x for _, _, ks in groups.values() for x in ks):        # slot between coil and contact pins
        p = {n: (a, b) for n, a, b in L.pads(f"K{k}")}
        y = (p["12"][1] + p["A1"][1]) / 2
        L.cuts.append((max(1.5, p["A1"][0] - 2), y - 0.6, p["A1"][0] + 2, y + 0.6))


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
        "SW": dict(nets=["U5_SW", "U6_SW", "U57_SW", "U89_SW"], track=1.0, neck=0.3, clear=0.25, prio=0, **v),
        "SUP": dict(nets=["+3V3", "+5V", "M", "U1_RTN", "U2_RTN", "3V3_F", "M_F", "VF", "U6?_VDD"], track=0.4, neck=0.25, clear=0.2, prio=3, **v),
        "COIL": dict(nets=["K_*"], track=0.3, neck=0.25, clear=0.2, prio=4, **v)})


DI1 = {"1M", *(f"I0.{i}" for i in range(6)), *(f"I0_{i}_{k}" for i in range(6) for k in ("S", "IN"))}
DI2 = {"2M", *(f"I{a}" for a in ("0.6", "0.7", *(f"1.{i}" for i in range(6)))), *(f"I{a}_{k}" for a in ("0_6", "0_7", *(f"1_{i}" for i in range(6))) for k in ("S", "IN"))}
P60 = {"U60_VO", "U60_VI", "U60_G2", "U60_GI", "RS485_A", "RS485_B", "RS485_T"}
P61 = {"U61_VO", "U61_VI", "U61_G2", "U61_GI", "DMX_A", "DMX_B", "DMX_T"}
SMALL = dict(via=0.6, drill=0.3, clear=0.2, track=0.25, neck=0.2, prio=3)


def ports(L, dx=0.0, dy=0.0):
    """Port corner at the bottom right: U60 (RS-485) front, U61 (DMX) rear. The DMX pins of X20 are the lower row, so RS-485 stays above y 147.5."""
    m = lambda *r: tuple((a + dx, b + dy, c + dx, d + dy) for a, b, c, d in r)
    L.at("X20", 79.55 + dx, 144.75, 0, F, by="1")
    L.at("U60", 82.6 + dx, 133.7 + dy, 270, F), L.at("U61", 94 + dx, 133.7 + dy, 270, B)
    L.area("L", *m((89.6, 127.9, 100.4, 130.5), (97, 130.5, 100.4, 133.5)), side=F), L.area("L", *m((76.4, 127.9, 86.9, 133.5)), side=B)
    L.area("P60", *m((76.1, 137.5, 85.4, 142), (76.1, 142, 90.0, 147.4)), side=B), L.area("P60", *m((89.3, 134.6, 94.2, 142.1)), side=F)
    L.area("P61", *m((92.0, 140.4, 100.4, 153.4), (76.1, 149, 92, 153.4)), side=B), L.area("P61", *m((95.2, 137.5, 100.4, 141.9)), side=F)
    L.at("TP56", 88.3 + dx, 147.5, 0, B)
    L.at("S2", 94.5 + dx, 147.3, 90, F), L.at("S3", 98.6 + dx, 147.3, 90, F)
    L.at("FID3", 99 + dx, 135.2 + dy, 0, F), L.at("FID6", 85.6 + dx, 135.4 + dy, 0, B)
    L.sides["R605"] = (F,)
    L.prefer["FB60"], L.prefer["FB63"] = (80 + dx, 131 + dy, 1.0), (92 + dx, 129 + dy, 1.0)
    v = dict(SMALL, neck=0.25, track=0.3)
    L.classes["P60"], L.classes["P61"] = dict(nets=sorted(P60), **v), dict(nets=sorted(P61), **v)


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
    L.post = lambda q: [pour(q, "U1_RTN", ("U1", "R30", "C30", "R31"))]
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
    L.classes["FSW"] = dict(nets=["U57_SW", "U89_SW"], track=1.0, neck=0.3, clear=0.25, prio=0, via=0.6, drill=0.3)
    L.classes["FSUP"] = dict(nets=["M_F", "3V3_F", "VF"], track=0.4, neck=0.25, clear=0.2, prio=3, via=0.6, drill=0.3)
    L.classes["FLD"] = dict(nets=[*sorted(FLD - {"M_F", "3V3_F", "VF", "1L+", "2L+", "3L+"}), "PP?", "U53_*", "U55_*", "U56_V*", "U56_S*", "U56_L?", "U56_E?", "U56_DE", "U56_F_N", "U57_*", "U89_*", "U59_*", *(p for p in pins)], **SMALL)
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
    L.area("L", (71.6, 12.6, 100.4, 127), (0.6, 27.4, 71.6, 113), (0.6, 12.6, 19, 27.4))
    L.area("FE", (80, 12.6, 100.4, 40)), L.area("FE+L", (80, 12.6, 100.4, 40))
    L.area("FLD", (0.6, 119.4, 71.2, 141.8)), L.area("FLD", (0.6, 141.8, 71.2, 153), side=B)
    L.sides = {"*": (F, B), "C3": (B,), "C11": (B,), "C50": (B,), "S2": (F,), "S3": (F,), "L": (F,), "TP": (B, F), "Q3": (F,), "U57": (B,), "L50": (B,)}
    for r, x, y in (("F2", 8, 16), ("Q3", 14, 22), ("U1", 62, 33), ("U2", 70, 62), ("C3", 12, 40), ("U5", 60, 64), ("U6", 45, 64), ("C11", 85, 35), ("U80", 76, 18), ("U81", 76, 26), ("Q80", 85, 17), ("Q81", 93, 33), ("U7", 30, 58),
                    ("C50", 12, 138), ("U57", 62, 135), ("D90", 5, 138), ("D91", 32, 138)):
        L.prefer[r] = (x, y, 1.0)
    supply(L)
    ports(L)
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
        pour(q, "U1_RTN", ("U1",)), pour(q, "U2_RTN", ("U2",))
    L.post = post
    return L


def pour(L, net, refs, layers="FB", grow=1.0):
    """Local copper area around the placed parts, for heat and short returns."""
    b = [L.box(r) for r in refs[:1]]
    x0, y0, x1, y1 = min(q[0] for q in b) - grow, min(q[1] for q in b) - grow, max(q[2] for q in b) + grow, max(q[3] for q in b) + grow
    n = next(k for k in L.nets if k.split("/")[-1] == net)
    L.zones.append((n, layers, (x0, y0, x1, y1), 5, 0.25, 0.25, True))


ALL = {"A-C24R": c24r, "A-C24T": c24t}
