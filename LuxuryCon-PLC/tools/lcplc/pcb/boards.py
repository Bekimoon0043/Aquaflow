"""Board descriptions: outline, fixed places, areas, zones, net classes, rules."""
import re

import numpy as np

import engine as E
from engine import B, F, Layout

BASE = {"min_clearance": 0.15, "min_track_width": 0.15, "min_via_diameter": 0.5, "min_through_hole_diameter": 0.2, "min_via_annular_width": 0.1, "min_copper_edge_clearance": 0.3,
        "min_hole_clearance": 0.2, "min_hole_to_hole": 0.25, "min_connection": 0.0, "min_resolved_spokes": 1, "min_text_height": 0.7, "min_text_thickness": 0.08, "min_silk_clearance": 0.0,
        "solder_mask_to_copper_clearance": 0.0, "use_height_for_length_calcs": True}


def board_c():
    L = Layout("C-LCBUS", 22, 34, 2)
    L.dom_of = lambda n: "L"
    L.area("L", (0.8, 0.8, 21.2, 33.2))
    L.at("H1", 3.6, 3.6)
    L.at("H2", 18.4, 3.6)
    L.at("J40", 13.3, 10.65, 0, F, by=1)
    L.at("J63", 5.9, 28.6)
    L.at("J62", 16.5, 29.4, 0)
    L.at("FID1", 8.5, 1.8), L.at("FID2", 9.0, 20.6), L.at("FID3", 1.8, 22)
    L.sides = {"TP": (B,)}
    L.zones = [("M", "FB", (0.5, 0.5, 21.5, 33.5), 0, 0.25, 0.25)]
    L.planes = [("M", "B", (0.5, 0.5, 21.5, 33.5))]
    L.route_layers = {"F": (100, 0), "B": (500, 0)}        # the back is the earth plane: tracks there only where they must be
    L.classes = {"Default": dict(nets=[], track=0.25, clear=0.2), "PWR": dict(nets=["24V_SYS"], track=1.2, neck=0.6, clear=0.25, via=0.8, drill=0.4, prio=1),
                 "SUP": dict(nets=["+3V3", "+5V", "M", "FE"], track=0.4, neck=0.3, clear=0.2, prio=3), "CAN": dict(nets=["CANH", "CANL", "CAN_T"], track=0.25, clear=0.2, prio=2)}
    L.rules = dict(BASE)
    L.texts = [(11, 1.4, L.copper, 0.8, B)]
    return L


def leds(L, rows, pitch, x0):
    """I/O LEDs in two rows; the same places are the light pipes of the front cover."""
    for y, names in rows:
        for i, n in enumerate(names):
            ref = next(r for r, p in L.parts.items() if r.startswith("LED") and any(v and v.split("/")[-1] == "L_" + n for v in p.full.values()))
            L.at(ref, x0 + i * pitch, y, 90, F)


def pair(L, p, n, layer, side, pts, p0, n0, p1, n1, w=0.14, gap=0.25):
    """Differential pair as fixed tracks: pts = middle line; p runs on the right-hand side (seen in the direction of travel, board seen from the front)
    when side = 1, on the left when -1. p0, n0, p1, n1: points before and after the coupled part. No part may stand on the pair."""
    net = lambda a: next(k for k in L.nets if k.split("/")[-1] == a)
    pts = np.array(pts, float)
    u = np.diff(pts, axis=0)
    u /= np.hypot(*u.T)[:, None]
    nr = np.c_[-u[:, 1], u[:, 0]]           # right-hand side with y downwards
    off = [nr[0]] + [(a + b) / (1 + a @ b) for a, b in zip(nr, nr[1:])] + [nr[-1]]
    for name, s, a, b in ((p, side, p0, p1), (n, -side, n0, n1)):
        q = [tuple(map(float, x)) for x in a] + [tuple(x + s * (w + gap) / 2 * o) for x, o in zip(pts, off)] + [tuple(map(float, x)) for x in b]
        L.tracks.append((net(name), layer, w, q))
        for c, d in zip(q, q[1:]):
            m = int(np.hypot(d[0] - c[0], d[1] - c[1]) / 0.2) + 1
            for i in range(m + 1):
                x, y = c[0] + (d[0] - c[0]) * i / m, c[1] + (d[1] - c[1]) * i / m
                L.block_off((x - 0.35, y - 0.35, x + 0.35, y + 0.35), side=F if layer == "F" else B)


def ethernet(L):
    """Four 100 ohm pairs (calc/impedance.py) from U20 to the two jacks, always over a ground plane: port 1 on the rear, port 2 on the front.
    The 49.9 ohm resistors stand beside the pairs."""
    pad = {n: (x, y) for n, x, y in L.pads("U20")}
    j = {k: {n: (x, y) for n, x, y in L.pads(f"X{k}")} for k in (1, 2)}
    y0 = 36.5
    down = lambda k: [pad[k], (pad[k][0], y0)]
    pair(L, "TXP1", "TXM1", "B", 1, [(25.5, y0 + 0.3), (25.5, 38.6), (23.5, 40.6), (17.4, 40.6), (15.75, 42.25), (15.75, 47.3)], down("4"), down("3"),
         [(15.2, 48.06), j[1]["1"]], [(15.555, 50.235), j[1]["3"]])
    pair(L, "RXP1", "RXM1", "B", 1, [(26.5, y0 + 0.3), (26.5, 40.1), (23.6, 43.0), (20.3, 43.0), (18.7, 44.6), (18.7, 50.8)], down("2"), down("1"),
         [(17.14 + 0.2, 52.27), j[1]["4"]], [(18.505, 53.635), j[1]["6"]])
    v = {"RXP2": (22.5, 37.0), "RXM2": (23.35, 37.0), "TXM2": (24.5, 37.6), "TXP2": (24.5, 38.35)}
    net = lambda a: next(k for k in L.nets if k.split("/")[-1] == a)
    for n, q in v.items():
        L.vias.append((net(n), *q, 0.5, 0.25))
        L.block_off((q[0] - 0.45, q[1] - 0.45, q[0] + 0.45, q[1] + 0.45))
    for n, k in (("RXP2", "9"), ("RXM2", "8")):
        x, y = pad[k]
        L.tracks.append((net(n), "B", 0.14, [pad[k], (x, v[n][1] - abs(x - v[n][0])), v[n]]))
    L.tracks.append((net("TXP2"), "B", 0.14, [pad["12"], (21.25, 37.7), (21.65, 38.1), (24.25, 38.1), v["TXP2"]]))
    L.tracks.append((net("TXM2"), "B", 0.14, [pad["11"], (21.75, 37.46), (22.0, 37.71), (24.39, 37.71), v["TXM2"]]))
    L.block_off((20.9, 36, 24.6, 38.5), side=B)
    pair(L, "RXP2", "RXM2", "F", 1, [(22.9, 37.9), (22.9, 38.4), (19.9, 41.4), (19.9, 49.6)], [v["RXP2"], (22.705, 37.205)], [v["RXM2"], (23.095, 37.255)],
         [(19.705, 52.125), j[2]["4"]], [(20.095, 49.975), j[2]["6"]])
    pair(L, "TXP2", "TXM2", "F", -1, [(24.0, 39.2), (24.0, 46.3), (25.4, 47.7), (25.4, 53.5)], [v["TXP2"], (24.195, 38.655)], [v["TXM2"], (23.805, 38.295)],
         [(25.595, 55.805), j[2]["1"]], [(25.205, 53.645), j[2]["3"]])
    for r, pin, x, y, s, to in (("R230", "1", 19.0, 38.9, B, (19, 41)), ("R231", "2", 18.9, 41.8, B, (21, 41)), ("R232", "1", 22.0, 41.8, B, (24, 43)), ("R233", "2", 22.0, 44.5, B, (24, 43)),
                                ("R240", "1", 25.9, 41.0, F, (24, 41)), ("R241", "2", 22.2, 46.3, B, (24, 46)), ("R242", "1", 18.2, 42.8, F, (20, 43)), ("R243", "2", 21.7, 42.9, F, (20, 43))):
        rots = (0, 180) if r != "R230" else (90, 270)
        d = lambda q: min((x + a - to[0]) ** 2 + (y + b - to[1]) ** 2 for n, a, b in L.geo(r).v[s, q][0] if n == pin)
        L.at(r, x, y, min(rots, key=d), s)


def board_b(name="B-C24", w=101):
    """CPU board. Same CPU core on both boards."""
    L = Layout(name, w, 66, 6)
    wide = w > 101
    L.dom_of = lambda n: "L"
    L.area("L", (0.8, 0.8, w - 0.8, 65.2))
    for i, (x, y) in enumerate(((4, 40), (97, 26.5), (97, 62), (4, 20)) if not wide else ((4, 40), (167, 26.5), (167, 62), (4, 20))):
        L.at(f"H{i + 1}", x, y)
    L.at("J60", 42, 15.5, 90, B)
    L.at("J61", 80, 15.5, 90, B)
    L.at("X1", 9.95, 53.1, 90, F)
    L.at("X2", 28.5, 53.1, 270, F)
    L.at("X50", 45, 55.5, 0, F)
    L.at("S1", 45, 47, 0, F)
    L.at("X30", 71, 44, 90, F)
    L.at("X51", 11.5, 8.7, 0, B)
    for i in range(6):
        L.at(f"LED{i + 1}", 6 + 5 * i, 6, 90, F)
    from sheets import C24, C60
    if wide:
        leds(L, ((5, C60.DI), (11, C60.DQ + ["AI_FAULT"])), 3.5, 41.5)
    else:
        leds(L, ((5, [f"I{i // 8}.{i % 8}" for i in range(14)]), (11, [f"Q{i // 8}.{i % 8}" for i in range(10)] + ["AI_FAULT"])), 4.0, 42)
    L.turn("U20", 24, 31, B)
    L.turn("U10", 51.5, 31, B)
    ethernet(L)
    L.at("J50", 90, 33, 0, B)
    for i, (x, y, s) in enumerate(((1.8, 1.8, F), (w - 1.8, 1.8, F), (36, 64, F), (1.8, 1.8, B), (w - 1.8, 1.8, B), (40, 63, B))):
        L.at(f"FID{i + 1}", x, y, 0, s)
    L.block_off((58, 36, 98, 64), side=F)                       # under the option board: no parts
    L.block_off((2, 2.5, 33, 9.5), (38, 2.5, w - 4, 14), side=F)      # light pipes
    L.sides = {"*": (B, F), "TP": (B,), "IC": (B,)}
    pw = {"17": 0, "30": 1, "39": 2, "52": 3, "62": 4, "72": 5, "84": 6, "95": 7, "108": 8, "131": 9, "144": 10, "106": 11, "121": 12}
    pad = {n: (x, y) for n, x, y in L.pads("U10")}
    for n, i in pw.items():
        L.prefer[f"C{100 + i}"] = (*pad[n], 2.0)
    k = {n: (x, y) for n, x, y in L.pads("U20")}
    for ref, n in (("C203", "22"), ("C204", "40"), ("C206", "5"), ("C208", "32"), ("C209", "42"), ("C211", "7")):
        L.prefer[ref] = (*k[n], 2.0)
    for ref, x, y in (("U11", 68, 23), ("U12", 76, 23), ("U13", 84, 23), ("U14", 88, 27), ("U15", 93, 23), ("U16", 69, 32), ("U17", 78, 32), ("U19", 64.5, 36)):
        L.prefer[ref] = (x, y, 1.0)
    if wide:
        for ref, x in (("U16", 106), ("U17", 115), ("U86", 125), ("U87", 137), ("U88", 149)):
            L.prefer[ref] = (x, 22, 1.5)
    m = (0.5, 0.5, w - 0.5, 65.5)
    y5 = 18.8
    L.zones = [("M", "14", m, 0, 0.2, 0.2), ("M", "FB", m, 0, 0.2, 0.2), ("+3V3", "3", (0.5, y5 + 0.3, w - 0.5, 65.5), 0, 0.2, 0.2), ("+5V", "3", (0.5, 0.5, w - 0.5, y5), 0, 0.2, 0.2)]
    L.planes = [("M", "1", m), ("M", "4", m), ("+3V3", "3", (0.5, y5 + 0.3, w - 0.5, 65.5)), ("+5V", "3", (0.5, 0.5, w - 0.5, y5))]
    L.route_layers = {"F": (100, 0), "2": (110, 1), "B": (100, 0)}
    v = dict(via=0.5, drill=0.25)
    L.classes = {"Default": dict(nets=[], track=0.15, clear=0.14, neck=0.15, **v),
                 "ETH": dict(nets=["TXP?", "TXM?", "RXP?", "RXM?"], track=0.14, neck=0.14, clear=0.15, prio=0, dw=0.14, dg=0.25, **v),
                 "CLK": dict(nets=["HSE_*", "LSE_*", "K_X1", "K_X2", "VCAP1", "VCAP2"], track=0.2, neck=0.15, clear=0.15, prio=1, **v),
                 "PWR": dict(nets=["24V_SYS", "24V_SENSOR", "+24V_INT", "VBUS", "VDDA", "VREF+", "+3V3A", "+1V8", "K_1V8A", "VBAT", "OB_VBAT", "FE"], track=0.35, neck=0.2, clear=0.14, prio=2, via=0.6, drill=0.3),
                 "SUP": dict(nets=["+3V3", "+5V", "M"], track=0.3, neck=0.2, clear=0.14, prio=3, **v)}
    L.rules = dict(BASE, min_clearance=0.13, min_track_width=0.13, min_via_diameter=0.45)
    L.dru = """(rule "pair_to_pour"\n  (constraint clearance (min 0.4mm))\n  (condition "A.NetClass == 'ETH' && B.Type == 'Zone'"))\n"""
    L.texts = [(w / 2, 64.4, L.copper, 0.9, B)]
    return L


ALL = {"C-LCBUS": board_c, "B-C24": board_b, "B60": lambda: board_b("B60", 171)}
