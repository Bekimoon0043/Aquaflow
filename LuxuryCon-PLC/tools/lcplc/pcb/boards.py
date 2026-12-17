"""Board descriptions: outline, fixed places, areas, zones, net classes, rules."""
import re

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
    L.route_layers = {"F": (100, 0), "B": (220, 0)}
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
                 "ETH": dict(nets=["TXP?", "TXM?", "RXP?", "RXM?"], track=0.17, neck=0.15, clear=0.15, prio=0, dw=0.17, dg=0.2, **v),
                 "CLK": dict(nets=["HSE_*", "LSE_*", "K_X1", "K_X2", "VCAP1", "VCAP2"], track=0.2, neck=0.15, clear=0.15, prio=1, **v),
                 "PWR": dict(nets=["24V_SYS", "24V_SENSOR", "+24V_INT", "VBUS", "VDDA", "VREF+", "+3V3A", "+1V8", "K_1V8A", "VBAT", "OB_VBAT", "FE"], track=0.35, neck=0.2, clear=0.15, prio=2, via=0.6, drill=0.3),
                 "SUP": dict(nets=["+3V3", "+5V", "M"], track=0.3, neck=0.2, clear=0.14, prio=3, **v)}
    L.rules = dict(BASE, min_clearance=0.13, min_via_diameter=0.45)
    L.texts = [(w / 2, 64.4, L.copper, 0.9, B)]
    return L


ALL = {"C-LCBUS": board_c, "B-C24": board_b, "B60": lambda: board_b("B60", 171)}
