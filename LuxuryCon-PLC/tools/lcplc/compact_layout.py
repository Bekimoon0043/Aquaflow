"""LC-C24 compact controller: PCB placement plans (PROPOSED floor plans), rev P2.

Placement and zoning drawings for the layout engineer: outline, zones, isolation gaps, connector
positions, main parts and which side they sit on. NOT a PCB layout, NOT Gerber data, NOT for fabrication.

Coordinates in mm, seen from the FRONT of the controller: x from the left edge, y from the top edge.
'F' = part on the front side of the board, 'R' = rear side (drawn with a dashed outline).
Usage: python compact_layout.py <out_dir>
"""
import html
import json
import os
import sys

import compact as C

INK = "#22303c"
ZONE = {"logic": "#e7f0f8", "field": "#fdeee6", "mains": "#fde3e0", "contact": "#fbe0d6", "port": "#f3ecfa"}
KIND = {"ic": "#3b4a57", "pwr": "#8a6d3b", "conn": "#6b7a86", "relay": "#3f73b8", "passive": "#9aa5ad", "iso": "#b23a2b", "mcu": "#1f5f8b", "mech": "#c9ced3"}


QUIET = ("relay", "ISO1212", "RTHR x2", "RSENSE x2", "surge parts", "TPS274C65")


class Plan:
    def __init__(self, code, title, w, h, k):
        self.code, self.title, self.W, self.H, self.K = code, title, w, h, k
        self.OX, self.OY = 70, 110
        self.o, self.parts, self.notes, self.geo, self.holes = [], [], [], [], []

    def mm(self, x, y):
        return self.OX + x * self.K, self.OY + y * self.K

    def rect(self, x, y, w, h, fill="none", stroke=INK, sw=1.0, dash=None):
        X, Y = self.mm(x, y)
        d = f' stroke-dasharray="{dash}"' if dash else ""
        self.o.append(f'<rect x="{X:.1f}" y="{Y:.1f}" width="{w * self.K:.1f}" height="{h * self.K:.1f}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')

    def text(self, x, y, s, size=10, anchor="start", weight="400", color=INK):
        X, Y = self.mm(x, y)
        self.o.append(f'<text x="{X:.1f}" y="{Y:.1f}" font-size="{size}" text-anchor="{anchor}" font-weight="{weight}" fill="{color}">{html.escape(s)}</text>')

    def zone(self, x, y, w, h, kind, label=None):
        self.rect(x, y, w, h, fill=ZONE[kind], sw=0)
        if label:
            self.text(x + 1, y + 3.2, label, 9, weight="700", color="#7a3b12" if kind != "logic" else "#1f4e79")

    def gap(self, x, y, w, h, label):
        self.rect(x, y, w, h, fill="#ffffff", stroke="#b23a2b", sw=1.3, dash="5 3")
        self.text(x + w / 2, y + h / 2 + 1.2, label, 8, "middle", "700", "#b23a2b")

    def part(self, ref, x, y, w, h, label, kind="ic", side="F"):
        X, Y = self.mm(x, y)
        if side == "F":
            self.rect(x, y, w, h, fill=KIND[kind], stroke="#111", sw=0.6)
            col = "#fff"
        else:
            self.rect(x, y, w, h, fill=KIND[kind], stroke="#111", sw=1.2, dash="3 2")
            self.o[-1] = self.o[-1].replace('fill="', 'fill-opacity="0.45" fill="')
            col = "#111"
        if w * self.K > 24 and h * self.K > 11:
            self.text(x + w / 2, y + h / 2 + 1.0, ref, 8 if w * self.K < 50 else 9, "middle", "700", col)
        self.geo.append((ref, side, x, y, w, h, kind))
        if label in QUIET:      # repeats: drawn and checked, but not listed
            return
        self.parts.append((ref, f"[{side}] {label}", f"{x:g}, {y:g}", f"{w:g} x {h:g}"))

    def check(self, tht=(), keepout=None, allowed=("PS1",)):
        """Overlap and zone check. tht: parts whose pins occupy both sides. keepout: (x0, y0, x1, y1) free on all layers."""
        bad = []
        g = [r for r in self.geo if not r[0].startswith("CPU")]
        for i, a in enumerate(g):
            if a[2] < 0 or a[3] < 0 or a[2] + a[4] > self.W or a[3] + a[5] > self.H:
                bad.append(f"{a[0]} leaves the board")
            for b in g[i + 1:]:
                pins = {a[0], b[0]} & set(tht)
                if a[1] != b[1] and not pins:
                    continue
                if "PS1" in (a[0], b[0]) and pins:      # the module's own pins
                    continue
                ox = min(a[2] + a[4], b[2] + b[4]) - max(a[2], b[2])
                oy = min(a[3] + a[5], b[3] + b[5]) - max(a[3], b[3])
                if ox > 0.01 and oy > 0.01:
                    bad.append(f"{a[0]} / {b[0]} overlap {ox:.1f} x {oy:.1f} mm")
            if keepout and a[0] not in allowed:
                kx = min(a[2] + a[4], keepout[2]) - max(a[2], keepout[0])
                ky = min(a[3] + a[5], keepout[3]) - max(a[3], keepout[1])
                if kx > 0.01 and ky > 0.01:
                    bad.append(f"{a[0]} inside the PS1 isolation band")
        print(f"{self.code}: {len(self.geo)} parts, {len(bad)} conflicts", *bad, sep="\n   ")
        return bad

    def tracks(self, name):
        """Contact tracks found by calc/relay_fit.py (file in 05_Engineering_Calcs)."""
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "05_Engineering_Calcs", f"relay_tracks_{name}.json")
        if not os.path.exists(path):
            return
        with open(path, encoding="utf-8") as f:
            for n, layer, w, pts in json.load(f)["tracks"]:
                d = " ".join(f"{a:.1f},{b:.1f}" for a, b in (self.mm(*q) for q in pts))
                self.o.append(f'<polyline points="{d}" fill="none" stroke="{"#c0392b" if layer == 0 else "#1f5fa8"}" stroke-width="{w * self.K * 0.45:.1f}" stroke-opacity="0.75"/>')

    def hole(self, x, y):
        self.holes.append((x, y))
        X, Y = self.mm(x, y)
        self.o.append(f'<circle cx="{X:.1f}" cy="{Y:.1f}" r="{1.6 * self.K:.1f}" fill="#fff" stroke="{INK}" stroke-width="1"/>'
                      f'<circle cx="{X:.1f}" cy="{Y:.1f}" r="{3.0 * self.K:.1f}" fill="none" stroke="#999" stroke-dasharray="2 2"/>')

    def svg(self):
        Wp = 1240
        Hp = max(900, self.OY + int(self.H * self.K) + 100, 100 + 30 + len(self.parts) * 14 + 16 + len(self.notes) * 13 + 70)
        X0, Y0 = self.mm(0, 0)
        X1, Y1 = self.mm(self.W, self.H)
        head = [f'<rect x="0" y="0" width="{Wp}" height="{Hp}" fill="#fff"/>',
                f'<text x="{self.OX}" y="40" font-size="20" font-weight="700" fill="{INK}">{html.escape(self.code)}  PCB placement plan</text>',
                f'<text x="{self.OX}" y="62" font-size="12" fill="{INK}">{html.escape(self.title)}  |  {self.W:g} x {self.H:g} mm, seen from the front  |  Rev {C.REV} {C.DATE}  |  {C.DOC_ID}</text>',
                f'<text x="{self.OX}" y="78" font-size="11" font-weight="700" fill="#b23a2b">PROPOSED placement plan. Not a PCB layout, not Gerber data, not for fabrication. [F] front side, [R] rear side (dashed).</text>']
        body = list(self.o)
        body.append(f'<rect x="{X0}" y="{Y0}" width="{X1 - X0}" height="{Y1 - Y0}" fill="none" stroke="{INK}" stroke-width="2"/>')
        body.append(f'<line x1="{X0}" y1="{Y1 + 16}" x2="{X1}" y2="{Y1 + 16}" stroke="{INK}"/><text x="{(X0 + X1) / 2}" y="{Y1 + 30}" font-size="11" text-anchor="middle">{self.W:g} mm</text>')
        body.append(f'<line x1="{X0 - 16}" y1="{Y0}" x2="{X0 - 16}" y2="{Y1}" stroke="{INK}"/><text x="{X0 - 22}" y="{(Y0 + Y1) / 2}" font-size="11" text-anchor="middle" transform="rotate(-90 {X0 - 22} {(Y0 + Y1) / 2})">{self.H:g} mm</text>')
        tx, ty = max(X1 + 40, 640), 100
        tab = [f'<text x="{tx}" y="{ty}" font-size="12" font-weight="700" fill="{INK}">Placed parts (x, y = top-left in mm; size mm; repeats: first one listed)</text>']
        for i, (ref, lab, pos, size) in enumerate(self.parts):
            y = ty + 17 + i * 14
            tab.append(f'<text x="{tx}" y="{y}" font-size="9.5" font-weight="700" fill="{INK}">{html.escape(ref)}</text>'
                       f'<text x="{tx + 60}" y="{y}" font-size="9.5" fill="{INK}">{html.escape(lab[:66])}</text>'
                       f'<text x="{tx + 440}" y="{y}" font-size="8.5" fill="#555">{pos} / {size}</text>')
        ny = ty + 30 + len(self.parts) * 14
        tab.append(f'<text x="{tx}" y="{ny}" font-size="12" font-weight="700" fill="{INK}">Layout rules for this board</text>')
        for i, n in enumerate(self.notes):
            tab.append(f'<text x="{tx}" y="{ny + 16 + i * 13}" font-size="9.5" fill="{INK}">- {html.escape(n)}</text>')
        leg = []
        for i, (k, c) in enumerate(KIND.items()):
            leg.append(f'<rect x="{self.OX + i * 105}" y="{Hp - 40}" width="14" height="10" fill="{c}"/><text x="{self.OX + 20 + i * 105}" y="{Hp - 31}" font-size="10">{k}</text>')
        for i, (k, c) in enumerate(ZONE.items()):
            leg.append(f'<rect x="{self.OX + i * 105}" y="{Hp - 22}" width="14" height="10" fill="{c}" stroke="#999"/><text x="{self.OX + 20 + i * 105}" y="{Hp - 13}" font-size="10">zone: {k}</text>')
        return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{Wp}" height="{Hp}" viewBox="0 0 {Wp} {Hp}" font-family="Segoe UI, Arial, sans-serif">'
                + "".join(head + body + tab + leg) + "</svg>")


def plug_w(key, variant="R"):
    t = C.TERMINALS[key]
    n = len(t.get(variant, t["R"])) // t.get("levels", 1)
    return round(n * t["pitch"] + 3.6, 1)


# PS1 zone rule (calc/insulation.py): primary zone, isolation band, then secondary zone, from the AC-pin end.
PS1_X, PS1_PRIMARY, PS1_BAND = 2, 12, 8
PS1_PINS24 = [("AC/N", 6, 59), ("AC/L", 6, 64.5), ("+V", 67.5, 55.5), ("-V", 67.5, 64.5)]
# digital inputs: one ISO1212 (SSOP-16, body 4.9 mm wide, 6.0 mm over the leads) serves two channels, 2.45 mm each
RELAYS24 = [(0.5 + 10 * k, 80) for k in range(10)]   # DP-08: 10 mm pitch; DP-14 B: one row. Starts at 0.5 so that the port signals pass K10 on the right edge (6.3 mm)
DY = 33          # mm, extra board height of DP-14 B: everything at the bottom edge moves down by this
J_Y = 44         # mm, position of J60 / J61 on every board A (and so of the CPU board in the housing)
CONTACT24 = [(0.5, 94, 69.7, 153.5), (0.5, 94, 93.1, 121.3)]      # contact copper only here (calc/relay_fit.py)
DI_X24 = [(f"U{30 + i}", 27 + i * 5.4) for i in range(3)] + [(f"U{33 + i}", 47.5 + i * 5.4) for i in range(4)]
DI_Y = {"ic": 22.6}


def di_block(p, ref, x, y, side, fast, label, tvs=True):
    """Field parts and IC of two inputs, stacked from the terminal (y) to the logic side. Real footprints."""
    n = int(ref[1:])
    first = label != "ISO1212"
    p.part(f"RT {ref}", x, y, 4.9, 3.6, "RTHR MMA 0204 MiniMELF 3.6 x 1.5 mm x2, upright" if first else "RTHR x2", "passive", side)
    if tvs:      # after RTHR, as TI shows
        p.part(f"D/C {ref}", x, y + 4.0, 4.9, 3.7, ("D300-D302 dual TVS SOT-23, after RTHR" if fast else "CIN 10 nF 0805 x2, after RTHR") if first else "surge parts", "passive", side)
        y += 4.1
    p.part(f"RS {ref}", x, y + 3.9, 4.9, 1.6, ("RSENSE 0603 x2" if tvs else "RSENSE, CIN 0603 x4") if first else "RSENSE x2", "passive", side)
    p.part(ref, x, y + 5.8, 4.9, 6.0, label, "iso", side)
    return y + 11.8


def board_a(variant):
    W, H = C.BOARDS["A"]["size"]
    p = Plan(f"PCB-{variant}-A", f"Board A, IO / power board, {'C24R relay + AC supply' if variant == 'C24R' else 'C24T transistor + 24 V DC'}", W, H, 5.0)
    p.zone(0, 0, W, H, "logic")
    wx10, wx11, wx12, wx13, wx20 = plug_w("X10"), plug_w("X11"), plug_w("X12"), plug_w("X13"), plug_w("X20")
    if variant == "C24R":
        p.zone(0, 0, PS1_X + PS1_PRIMARY, 72, "mains", "MAINS")
        p.gap(PS1_X + PS1_PRIMARY, 0, PS1_BAND, 72, "")
    else:
        p.zone(0, 0, 24, 20, "field", "24 V IN")
    p.zone(26.5, 0, 43.5, DI_Y["ic"] + 1.2, "field")
    p.gap(26.5, DI_Y["ic"] + 1.2, 43.5, 3.7, "isolation inside U30-U36")
    if variant == "C24R":
        for a in CONTACT24:
            p.zone(a[0], a[1], a[2] - a[0], a[3] - a[1], "contact")
    else:
        p.zone(0, 88 + DY, 72, 33, "field")
    p.text(1, 139, "RELAY CONTACTS 250 V" if variant == "C24R" else "DQ FIELD SIDE (1L+ / 2L+ / M)", 9, weight="700", color="#7a3b12")
    if variant == "C24R":
        p.gap(0, 86, W, 8, "REINFORCED: 8 mm + slot (relay coil / contact)")
        p.zone(76, 127.6, 25, 26.4, "port", "PORTS")
        p.gap(70, 121.4, 31, 6.2, "REINFORCED 6.3 mm")
    else:
        p.gap(0, 82 + DY, 72, 6, "ISOLATION GAP 4 mm (U50-U52, U58 straddle)")
        p.zone(74, 88 + DY, 27, 33, "port", "PORTS")
        p.gap(74, 84 + DY, 27, 4, "port isolation")
    # connectors (front side)
    p.part("X10", 1, 1, wx10, 11, f"{'L1 N PE' if variant == 'C24R' else 'L+ M FE'}: 5.08 mm 3 pole header, 300 V", "conn")
    p.part("X11", 30, 1, wx11, 11, "DI 2-level header 2 x 8, 3.5 mm (16 poles)", "conn")
    p.part("X12", 66, 1, wx12, 11, "L+ M AI0 AI1 AIM FE: 3.5 mm 6 pole header", "conn")
    p.part("X13", 1, 109 + DY, wx13, 11, "Outputs: 5.08 mm 13 pole header, 300 V", "conn")
    p.part("X20/21", 76, 109 + DY, wx20, 11, "RS-485 + DMX: 2-level header 2 x 4, 3.5 mm", "conn")
    # DI and AI (front, under board B clearance 8 mm)
    for k, (ref, x) in enumerate(DI_X24):
        di_block(p, ref, x, 12.7, "F", fast=k < 3, label="ISO1212 DBQ, pitch 5.4 mm; group 1M (I0.0-I0.5)" if k == 0 else "group 2M (I0.6-I1.5)" if k == 3 else "ISO1212")
    p.part("U80/81", 72, 15, 6.5, 8, "TLV9062 x2 AI buffers, dividers 0.1 %", "ic")
    p.part("Q80/81", 80, 15, 15, 7.3, "N-MOSFET SOT-223 x2 (AI current path)", "ic")
    p.part("D80-89", 80, 23, 15, 4, "AI surge, Schottky, zener, clamp; Q82 / Q83; R801 / R805 1 W", "passive")
    # board-to-board
    p.part("J60", 24, J_Y, 36, 5, "Board-to-board to board B, 2 x 20, 1.27 mm, SMD (stack 12 mm)", "conn")
    p.part("J61", 62, J_Y, 36, 5, "Board-to-board to board B, 2 x 20, 1.27 mm, SMD", "conn")
    p.part("C11", 86.5, 29 if variant == "C24R" else 33.5, 13, 13, "820 uF 35 V CPU hold-up, D3 / D4 / R11 (size ASSUMPTION)", "pwr", "R")
    if variant == "C24R":
        p.part("RV1", 2.5, 13, 5, 15.5, "B72214S0271K101 varistor 15.5 x 5 mm, 18.5 mm high (READ)", "pwr", "R")
        p.part("F1", 9.5, 13.5, 3.4, 14, "UMT 250 fuse 3.15 A, 10.1 x 3 mm + pads", "pwr", "R")
        p.part("PS1", 2, 30, 69.5, 39, "IRM-30-24 AC/DC 69.5 x 39 x 24 mm (READ), turned 180 deg: AC pins left", "pwr", "R")
        for nm, x, y in PS1_PINS24:
            p.part(nm, x - 1, y - 1, 2, 2, "PS1 pin (READ, position CALC from the maker's drawing)", "conn")
        p.part("U1/U2", 26, 49, 14, 7, "TPS2660: U1 sensor 0.35 A; U2 not fitted on the C24R", "ic")
        p.part("C2", 76, 27, 10, 10, "220 uF 35 V electrolytic, 105 C", "pwr", "R")
        for k, (x, y) in enumerate(RELAYS24):
            p.part(f"K{k + 1}", x, y, 5, 28, "K1-K10: Finder 34.51, one row, 10 mm pitch, contacts down" if k == 0 else "relay", "relay", "R")
        p.part("U5/U6", 44, 59.5, 20, 9, "LMR36015 3.3 V + LMR36006 5 V bucks, L1/L2", "pwr")
        p.part("U7", 44, 50, 8, 5, "TLV3011 power-fail comparator", "ic")
        p.part("J62", 90, 14, 9, 7, "10-way 1.27 mm IDC to board C (signals)", "conn", "R")
        p.part("J63", 78, 14, 10, 9, "4-way power connector to board C: not fitted on the C24R", "conn", "R")
        p.part("U46/47", 24, 69.5, 22, 6, "TPL7407L x2 relay drivers (logic side)", "ic")
        p.part("Q1/Q2", 48, 69.5, 10, 6, "24V_RLY switch (OUT_EN)", "pwr")
    else:
        p.part("F2/D2", 1.5, 12.6, 11, 10, "F2 UMT 250 5 A (10.1 x 3 mm) + SMBJ33A + SMBJ26A", "pwr")
        p.part("U4/Q3", 13, 15, 10, 8, "LM74700 ideal diode + 100 V MOSFET", "ic")
        p.part("U1/U2", 60, 30, 14, 7, "TPS2660 eFuses: sensor 0.45 A, 24V_SYS 2.0 A", "ic", "R")
        p.part("C3", 76, 27, 10, 10, "220 uF 35 V electrolytic", "pwr", "R")
        p.part("U50-52/58", 6, 80 + DY, 40, 9, "ISO7740F, ISO7741, ISO7721F, ISO7741F: straddle the gap", "iso")
        p.part("U53", 4, 92 + DY, 11, 7, "DRV8844 HTSSOP-28, 4 half-bridges, thermal pad", "ic")
        p.part("C50+", 18, 92 + DY, 20, 9, "C50 100 uF, 4 x 100 nF, charge-pump parts of U53", "pwr")
        p.part("U55", 44, 92 + DY, 8, 7, "TPS274C65 (Q0.4-Q0.7)", "ic")
        p.part("U56", 54, 92 + DY, 7, 7, "TPS272C45C (Q1.0-Q1.1)", "ic")
        p.part("D50+", 44, 101 + DY, 26, 5, "freewheel diodes 60 V; D90 / D91 SMBJ33A at 1L+, 2L+", "passive")
        p.part("U57", 62, 92 + DY, 9, 7, "LMR36006 field 3.3 V", "pwr", "R")
        p.part("U5/U6", 78, 14, 20, 9, "LMR36015 3.3 V + LMR36006 5 V bucks, L1/L2", "pwr", "R")
        p.part("U7", 89, 27, 8, 5, "TLV3011 power-fail comparator", "ic", "R")
        p.part("J62", 90, 64, 9, 7, "10-way 1.27 mm IDC to board C (signals)", "conn", "R")
        p.part("J63", 78, 60, 10, 9, "4-way 3.0 mm power connector to board C (24V_SYS, M)", "conn", "R")
    p.part("U60/61", 76, 128.6, 22, 8, "Isolated RS-485 transceivers (RS-485, DMX)", "iso")
    p.part("TVS6/7", 76, 137, 22, 4, "SM712 + termination switches S2/S3", "passive")
    if variant == "C24R":
        p.tracks("C24R")
    for x, y in (((3, 75), (98, 25), (98, 75), (72.8, 133), (3, 133)) if variant == "C24R" else ((3, 73), (98, 50), (98, 74), (73, 112), (3, 110))):
        p.hole(x, y)
    p.notes = ([
        "4 layers, 1.6 mm FR-4 Tg 170; 70 um outer copper (relay commons and 24 V).",
        "PS1 (rear) bridges the mains / SELV boundary with its own reinforced isolation. Zones under PS1:",
        f"  x {PS1_X}-{PS1_X + PS1_PRIMARY}: mains nets only, all layers. x {PS1_X + PS1_PRIMARY}-{PS1_X + PS1_PRIMARY + PS1_BAND}: no copper, no parts, no vias, all layers.",
        f"  x {PS1_X + PS1_PRIMARY + PS1_BAND}-{PS1_X + 69.5}: copper on inner layers and front, SMD parts on the front only; rear: no exposed copper.",
        "DP-08: 5 mm between relays (Finder, READ). DP-14 B: board 33 mm taller, all relays in one row.",
        "  Contact copper only in the contact area, on the two OUTER layers; no track passes a coil pin.",
        "  Thin lines: tracks found by calc/relay_fit.py (proof of space, not a layout).",
        "Screws at (3, 133) and (72.8, 133): plastic bosses, insulated; no track within 3 mm of a screw centre.",
        "Mains zone: no copper of other nets within 6.3 mm (reinforced) - final value from the",
        "  insulation review; 3 mm L-N; slot between X10 pins if the review asks for it.",
        "Relay contact nets: 8 mm to coil / logic copper, milled slot under each relay;",
        "  >= 3 mm + slot between commons 1L / 2L / 3L."] if variant == "C24R" else [
        "4 layers, 1.6 mm FR-4 Tg 170; 70 um outer copper (output groups, 24 V).",
        "No mains on this board. 24 V input protected by F2, D2 + D5 and the ideal diode U4.",
        "DQ field side: own ground (X13 M) and planes; U50-U52 and U58 straddle the 4 mm gap.",
        "Output traces: >= 2 mm for 2 A (Q1.0-Q1.1), >= 3 mm for the L+ feeds; thermal",
        "  vias under U53, U55 and U56 into an inner copper pour."]) + [
        f"Inputs: 1M and 2M copper {DI_X24[3][1] - DI_X24[2][1] - 4.9:.1f} mm apart (4 mm needed). No plane crosses an isolation gap.",
        "Front-side parts under board B: max. height 8 mm (stack height 12 mm).",
        "Terminal headers on the front side; plugs reach the front through the cover.",
        "FE: X10 PE / FE star point near the DIN clip screw; RJ45 shells and shields join there.",
        "Holes: 5 x M3 to the housing bosses; 6 mm keep-out ring.",
    ]
    return p


def board_b():
    W, H = C.BOARDS["B"]["size"]
    p = Plan("PCB-C24-B", "Board B, CPU board (front of the controller, behind the LED window)", W, H, 6.2)
    p.zone(0, 0, W, H, "logic")
    p.part("LED", 40, 3, 56, 12, "25 LEDs 0603 behind light pipes: DI 14, DQ 10, AI fault", "passive")
    p.part("LEDs", 3, 3, 30, 6, "RUN STOP ERROR MAINT SHOW BUS (bicolour)", "passive")
    p.part("X51", 3, 0.5, 15, 1.8, "microSD at the top edge: card enters from above (behind flap)", "conn")
    p.part("X1", 1.5, 45, 16.9, 16.2, "Port X1 P1: TMJD4012BENL vertical RJ45, 17 mm high (READ)", "conn")
    p.part("X2", 20, 45, 16.9, 16.2, "Port X1 P2: TMJD4012BENL vertical RJ45", "conn")
    p.part("X50", 40, 52, 10, 5, "Vertical-mount USB-C receptacle (service)", "conn")
    p.part("U18", 51, 53, 3, 3, "TPD2E2U06 USB ESD, next to X50", "ic")
    p.part("S1", 40, 44, 10, 5, "RUN / STOP slide switch", "mech")
    p.part("X30", 62, 42, 18, 4, "Option slot 2 x 10, 1.27 mm (option board envelope dashed)", "conn")
    p.rect(58, 36, 40, 28, stroke="#555", sw=1, dash="6 3")
    p.text(78, 62, "option board 38 x 26", 8, "middle", color="#555")
    p.part("U10", 40.5, 19, 22, 22, "STM32H563ZIT6 (LQFP144, 22 x 22 mm over leads)", "mcu", "R")
    p.part("U20", 20, 24, 10, 10, "KSZ8863RLLI switch (LQFP48, -40-85 C)", "ic", "R")
    p.part("Y1/Y20", 32, 24, 7, 4, "25 MHz crystals (U10, U20)", "passive", "R")
    p.part("Y2", 32, 30, 7, 6, "32.768 kHz crystal and load capacitors", "passive", "R")
    p.part("U11", 64.5, 20, 6, 5, "W25Q128JV 16 MB QSPI", "ic", "R")
    p.part("U12", 72, 20, 6, 5, "FM25V02A FRAM 256 Kbit", "ic", "R")
    p.part("U13", 79.5, 20, 4, 4, "ATECC608C secure element", "ic", "R")
    p.part("U19", 64.5, 34, 3, 3, "REF3030 3.0 V reference, at VREF+ of U10", "ic", "R")
    p.part("U14/15", 85, 20, 10, 5, "TPS3430 watchdog + 3-input AND (OUT_EN)", "ic", "R")
    p.part("U16/17", 64.5, 28, 14, 5, "TLC5925 LED drivers x2", "ic", "R")
    p.part("J60", 24, 13, 36, 5, "Board-to-board to board A (mates J60 on A)", "conn", "R")
    p.part("J61", 62, 13, 36, 5, "Board-to-board to board A (mates J61 on A)", "conn", "R")
    p.part("J50", 84, 30, 8, 4, "SWD TC2030 (factory only)", "conn", "R")
    p.notes = [
        "6 layers: L2 GND, L5 GND, power on L3/L4; 100 R differential Ethernet pairs.",
        "RJ45 at the lower left, short pairs to U20; no plane split under pairs.",
        "RJ45 is 17 mm high: board B sits 17 mm behind the front face, so both boards move 6 mm",
        "  to the rear against P1. Deeper terminal headers on board A (16 mm to the recess face).",
        "RJ45 termination (inside the jack) and shield path to FE via board A (J60 pins).",
        "U10 decoupling per ST AN; VDDA ferrite; crystals close, guard ring.",
        "LED field matches the light-pipe grid of the front cover (4.0 mm pitch, as in the housing model; Stage 3).",
        "Only X1, X50, S1, LEDs, X30, X51 are user-accessible; J50 closed by the label.",
        "Option board envelope: 38 x 26 x 10 mm, keyed, no mains.",
    ]
    return p


def board_c():
    W, H = C.BOARDS["C"]["size"]
    p = Plan("PCB-C24-C", "Board C, LC-BUS board on the right wall (rear, bottom)", W, H, 14.0)
    p.zone(0, 0, W, H, "logic", "LOGIC")
    p.part("J40", 14, 8, 7, 18, "LC-BUS 2 x 6 header, 2.54 mm, through the right wall", "conn")
    p.part("U70", 3, 6, 6, 5, "TCAN1462 CAN FD transceiver", "ic")
    p.part("R70", 3, 13, 6, 3, "120 R split termination (2 x 60 R + 4.7 nF)", "passive")
    p.part("J62", 2, 25, 10, 6, "10-way IDC from board A (signals)", "conn")
    p.part("J63", 12.5, 26.5, 9, 7, "4-way 3.0 mm power connector from board A", "conn")
    p.part("D70", 3, 18, 6, 4, "TVS on CAN (ESD)", "passive")
    p.notes = ["2 layers, 1.6 mm; 24V_SYS and GND traces >= 2 mm (2.0 A C24T).",
               "J40 position matches the LC-BUS U-connector of the modules", "  (rear bottom, same height above the rail clip).",
               "DETECT_OUT tied high through 10 k; CAN2 pins not connected."]
    return p


if __name__ == "__main__":
    out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
    os.makedirs(out, exist_ok=True)
    top = plug_w("X10") + plug_w("X11") + plug_w("X12")
    bot = plug_w("X13") + plug_w("X20")
    print(f"terminal row widths: top {top:.1f} mm, bottom {bot:.1f} mm, board {C.BOARDS['A']['size'][0]:g} mm")
    for p in (board_a("C24R"), board_a("C24T"), board_b(), board_c()):
        with open(os.path.join(out, f"{p.code}_placement.svg"), "w", encoding="utf8") as f:
            f.write(p.svg())
        band = (PS1_X + PS1_PRIMARY, 30, PS1_X + PS1_PRIMARY + PS1_BAND, 69) if "C24R" in p.code else None
        p.check([n for n, _, _ in PS1_PINS24], band)
    print(f"DI group distance 1M-2M: {DI_X24[3][1] - DI_X24[2][1] - 4.9:.1f} mm")
