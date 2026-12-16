"""LC-C24 compact controller: PCB placement plans (PROPOSED floor plans), rev P1.

Placement and zoning drawings for the layout engineer: outline, zones, isolation gaps, connector
positions, main parts and which side they sit on. NOT a PCB layout, NOT Gerber data, NOT for fabrication.

Coordinates in mm, seen from the FRONT of the controller: x from the left edge, y from the top edge.
'F' = part on the front side of the board, 'R' = rear side (drawn with a dashed outline).
Usage: python compact_layout.py <out_dir>
"""
import html
import os
import sys

import compact as C

INK = "#22303c"
ZONE = {"logic": "#e7f0f8", "field": "#fdeee6", "mains": "#fde3e0", "contact": "#fbe0d6", "port": "#f3ecfa"}
KIND = {"ic": "#3b4a57", "pwr": "#8a6d3b", "conn": "#6b7a86", "relay": "#3f73b8", "passive": "#9aa5ad", "iso": "#b23a2b", "mcu": "#1f5f8b", "mech": "#c9ced3"}


class Plan:
    def __init__(self, code, title, w, h, k):
        self.code, self.title, self.W, self.H, self.K = code, title, w, h, k
        self.OX, self.OY = 70, 110
        self.o, self.parts, self.notes = [], [], []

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
        self.parts.append((ref, f"[{side}] {label}", f"{x:g}, {y:g}", f"{w:g} x {h:g}"))

    def hole(self, x, y):
        X, Y = self.mm(x, y)
        self.o.append(f'<circle cx="{X:.1f}" cy="{Y:.1f}" r="{1.6 * self.K:.1f}" fill="#fff" stroke="{INK}" stroke-width="1"/>'
                      f'<circle cx="{X:.1f}" cy="{Y:.1f}" r="{3.0 * self.K:.1f}" fill="none" stroke="#999" stroke-dasharray="2 2"/>')

    def svg(self):
        Wp = 1240
        Hp = max(900, 100 + 30 + len(self.parts) * 14 + 16 + len(self.notes) * 13 + 70)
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
        tab = [f'<text x="{tx}" y="{ty}" font-size="12" font-weight="700" fill="{INK}">Placed parts (x, y = top-left in mm; size mm)</text>']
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


def plug_w(key):
    t = C.TERMINALS[key]
    n = len(t["R"]) // t.get("levels", 1)
    return round(n * t["pitch"] + 3.6, 1)


def board_a(variant):
    W, H = C.BOARDS["A"]["size"]
    p = Plan(f"PCB-{variant}-A", f"Board A, IO / power board, {'C24R relay + AC supply' if variant == 'C24R' else 'C24T transistor + 24 V DC'}", W, H, 5.0)
    p.zone(0, 0, W, H, "logic")
    wx10, wx11, wx12, wx13, wx20 = plug_w("X10"), plug_w("X11"), plug_w("X12"), plug_w("X13"), plug_w("X20")
    if variant == "C24R":
        p.zone(0, 0, 16, 72, "mains", "MAINS")
        p.gap(16, 0, 6, 30, "")
    else:
        p.zone(0, 0, 24, 20, "field", "24 V IN")
    p.zone(28, 0, 34, 27, "field", "DI field (1M / 2M)")
    p.gap(28, 27, 34, 2.5, "isolation inside U30-U43")
    p.zone(0, 88, 72, 33, "contact" if variant == "C24R" else "field")
    p.text(1, 107.6, "RELAY CONTACTS 250 V" if variant == "C24R" else "DQ FIELD SIDE (1L+ / 2L+ / M)", 9, weight="700", color="#7a3b12")
    p.gap(0, 82, 72, 6, "REINFORCED: 8 mm + slot (relay coil / contact)" if variant == "C24R" else "ISOLATION GAP 4 mm (U50-U52 straddle)")
    p.zone(74, 88, 27, 33, "port", "PORTS")
    p.gap(74, 84, 27, 4, "port isolation")
    # connectors (front side)
    p.part("X10", 1, 1, wx10, 11, f"{'L1 N PE' if variant == 'C24R' else 'L+ M FE'}: 5.08 mm 3 pole header, 300 V", "conn")
    p.part("X11", 30, 1, wx11, 11, "DI 2-level header 2 x 8, 3.5 mm (16 poles)", "conn")
    p.part("X12", 66, 1, wx12, 11, "L+ M AI0 AI1 AIM FE: 3.5 mm 6 pole header", "conn")
    p.part("X13", 1, 109, wx13, 11, "Outputs: 5.08 mm 13 pole header, 300 V", "conn")
    p.part("X20/21", 76, 109, wx20, 11, "RS-485 + DMX: 2-level header 2 x 4, 3.5 mm", "conn")
    # DI and AI (front, under board B clearance 8 mm)
    for i in range(6):
        p.part(f"U3{i}", 29 + i * 4.6, 15, 4, 5, f"ISO1211 #{i + 1} (fast DI I0.{i})" if i == 0 else f"ISO1211 #{i + 1}", "iso")
    p.part("U36-U43", 29, 21, 33, 4.5, "ISO1211 x8 in one row (I0.6-I1.5)", "iso")
    p.part("R300+", 29, 27.5, 33, 3.5, "RTHR / RSENSE resistors, MELF, TVS3/TVS4", "passive")
    p.part("U80", 66, 15, 6, 5, "TLV9062 AI buffer + R800-R807 (0.1 %)", "ic")
    p.part("Q80/81", 66, 21, 9, 4, "AI current-mode MOSFETs, D80/D81", "ic")
    # board-to-board
    p.part("J60", 24, 40, 36, 5, "Board-to-board to board B, 2 x 20, 1.27 mm (stack 12 mm)", "conn")
    p.part("J61", 62, 40, 36, 5, "Board-to-board to board B, 2 x 20, 1.27 mm", "conn")
    if variant == "C24R":
        p.part("F1/RV1", 2, 15, 11, 13, "T 2 A fuse + S14K275 varistor (+ C1 X2)", "pwr", "R")
        p.part("PS1", 2, 30, 69.5, 39, "IRM-30-24 AC/DC 69.5 x 39 x 24 mm (RE-08), AC pins left", "pwr", "R")
        p.part("U1/U2", 76, 47, 14, 7, "TPS2660 eFuses: sensor 0.45 A, 24V_SYS 0.3 A", "ic", "R")
        p.part("C2", 76, 27, 10, 10, "220 uF 35 V electrolytic, 105 C", "pwr", "R")
        for k in range(10):
            p.part(f"K{k + 1}", 3 + k * 6.6, 76, 5, 28, "Finder 34.51 class relays, 1 row, contacts down" if k == 0 else "relay", "relay", "R")
        p.part("U46/47", 22, 66, 22, 6, "TPL7407L x2 relay drivers (logic side)", "ic")
        p.part("Q1/Q2", 48, 66, 10, 6, "24V_RLY switch (OUT_EN)", "pwr")
    else:
        p.part("F2/D2", 2, 15, 9, 8, "4 A fuse + SMBJ33A", "pwr")
        p.part("U4/Q3", 13, 15, 10, 8, "LM74700 ideal diode + 60 V MOSFET", "ic")
        p.part("U1/U2", 60, 30, 14, 7, "TPS2660 eFuses: sensor 0.45 A, 24V_SYS 2.2 A", "ic", "R")
        p.part("C3", 76, 27, 10, 10, "220 uF 35 V electrolytic", "pwr", "R")
        p.part("U50-52", 6, 80, 30, 9, "ISO7741 x2 + ISO7710F, straddle the gap", "iso")
        p.part("U53/54", 4, 92, 12, 6, "UCC27524 gate drivers x2", "ic")
        p.part("Q50-57", 18, 92, 24, 10, "8 x MOSFET (4 push-pull stages), sense R", "pwr", "R")
        p.part("U55", 44, 92, 8, 7, "TPS274C65 (Q0.4-Q0.7)", "ic")
        p.part("U56", 54, 92, 7, 7, "TPS272C45 (Q1.0-Q1.1)", "ic")
        p.part("D50+", 44, 101, 26, 5, "freewheel / TVS per output", "passive")
        p.part("U57", 62, 92, 9, 7, "LMR36006 field 5 V / 12 V", "pwr", "R")
    p.part("U5/U6", 78, 14, 20, 9, "LMR36015 3.3 V + LMR36006 5 V bucks, L1/L2", "pwr", "R")
    p.part("U7", 89, 27, 8, 5, "TLV3011 power-fail comparator", "ic", "R")
    p.part("U60/61", 76, 92, 22, 8, "Isolated RS-485 transceivers (RS-485, DMX)", "iso")
    p.part("TVS6/7", 76, 102, 22, 4, "SM712 + termination switches S2/S3", "passive")
    p.part("J62", 90, 66, 9, 7, "10-way 1.27 mm IDC to board C (LC-BUS)", "conn", "R")
    for x, y in ((3, 73), (98, 50), (98, 74), (75, 72)):
        p.hole(x, y)
    p.notes = ([
        "4 layers, 1.6 mm FR-4 Tg 170; 70 um outer copper (relay commons and 24 V).",
        "PS1 (rear) bridges the mains / SELV boundary with its own reinforced isolation: AC pins",
        "  at the left end in the mains zone, DC pins at the right end; no other copper under PS1.",
        "Mains zone: no copper of other nets within 6 mm (reinforced) - final value from the",
        "  insulation review; 3 mm L-N; slot between X10 pins if the review asks for it.",
        "Relay contact nets: 8 mm to coil / logic copper, milled slot under each relay;",
        "  >= 3 mm + slot between commons 1L / 2L / 3L."] if variant == "C24R" else [
        "4 layers, 1.6 mm FR-4 Tg 170; 70 um outer copper (output groups, 24 V).",
        "No mains on this board. 24 V input protected by F2, D2 and the ideal diode U4.",
        "DQ field side: own ground (X13 M) and planes; U50-U52 straddle the 4 mm gap.",
        "Output traces: >= 2 mm for 2 A (Q1.0-Q1.1), >= 3 mm for the L+ feeds; thermal",
        "  vias under U55/U56 and the MOSFETs into an inner copper pour."]) + [
        "Isolated zones (DI, ports, C24T field side): no plane crosses a gap; 4 mm target.",
        "Front-side parts under board B: max. height 8 mm (stack height 12 mm).",
        "Terminal headers on the front side; plugs reach the front through the cover.",
        "FE: X10 PE / FE star point near the DIN clip screw; Bob Smith and shields join there.",
        "Holes: 4 x M3 to the housing bosses; 6 mm keep-out ring.",
    ]
    return p


def board_b():
    W, H = C.BOARDS["B"]["size"]
    p = Plan("PCB-C24-B", "Board B, CPU board (front of the controller, behind the LED window)", W, H, 6.2)
    p.zone(0, 0, W, H, "logic")
    p.part("LED", 40, 3, 56, 12, "32 LEDs 0603 behind light pipes: DI 14, DQ 10, AI, status", "passive")
    p.part("LEDs", 3, 3, 30, 6, "RUN STOP ERROR MAINT SHOW BUS (bicolour)", "passive")
    p.part("X51", 3, 0.5, 15, 1.8, "microSD at the top edge: card enters from above (behind flap)", "conn")
    p.part("X1 P1", 2, 42, 16, 22, "Vertical (top-entry) RJ45 + magnetics + LEDs", "conn")
    p.part("X1 P2", 20, 42, 16, 22, "Vertical (top-entry) RJ45 + magnetics + LEDs", "conn")
    p.part("X50", 40, 52, 10, 5, "Vertical-mount USB-C receptacle (service)", "conn")
    p.part("S1", 40, 44, 10, 5, "RUN / STOP slide switch", "mech")
    p.part("X30", 62, 42, 18, 4, "Option slot 2 x 10, 1.27 mm (option board envelope dashed)", "conn")
    p.rect(58, 36, 40, 28, stroke="#555", sw=1, dash="6 3")
    p.text(78, 62, "option board 38 x 26", 8, "middle", color="#555")
    p.part("U10", 42, 20, 16, 16, "STM32H563VIT6 (LQFP100)", "mcu", "R")
    p.part("U20", 20, 24, 10, 10, "KSZ8863RLLI switch (LQFP48, -40-85 C)", "ic", "R")
    p.part("Y1/Y20", 32, 24, 7, 4, "25 MHz crystals (U10, U20)", "passive", "R")
    p.part("Y2/C10", 32, 30, 7, 6, "32.768 kHz crystal + RTC backup cell (part TBD)", "passive", "R")
    p.part("U11", 62, 20, 6, 5, "W25Q128JV 16 MB QSPI", "ic", "R")
    p.part("U12", 70, 20, 6, 5, "FM25V02A FRAM 256 Kbit", "ic", "R")
    p.part("U13", 78, 20, 4, 4, "ATECC608C secure element", "ic", "R")
    p.part("U14/15", 84, 20, 10, 5, "TPS3430 watchdog + AND gate (OUT_EN)", "ic", "R")
    p.part("U16/17", 62, 28, 14, 5, "TLC5925 LED drivers x2", "ic", "R")
    p.part("J60", 24, 13, 36, 5, "Board-to-board to board A (mates J60 on A)", "conn", "R")
    p.part("J61", 62, 13, 36, 5, "Board-to-board to board A (mates J61 on A)", "conn", "R")
    p.part("J50", 84, 30, 8, 4, "SWD TC2030 (factory only)", "conn", "R")
    p.notes = [
        "6 layers: L2 GND, L5 GND, power on L3/L4; 100 R differential Ethernet pairs.",
        "RJ45 at the lower left, short pairs to U20; no plane split under pairs.",
        "Bob Smith termination and shield path to FE via board A (J60 pins).",
        "U10 decoupling per ST AN; VDDA ferrite; crystals close, guard ring.",
        "LED field matches the light-pipe grid of the front cover (3.5 mm pitch).",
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
    p.part("J62", 2, 24, 10, 6, "10-way IDC from board A", "conn")
    p.part("D70", 3, 18, 6, 4, "TVS on CAN (ESD)", "passive")
    p.notes = ["2 layers, 1.6 mm; 24V_SYS and GND traces >= 2 mm (2.2 A C24T).",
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
        print(p.code, len(p.parts), "parts")
