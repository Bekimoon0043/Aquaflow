"""LC-PLC PCB placement drawings (PROPOSED floor plans, one per module).

These are placement and zoning drawings for the layout engineer: board outline, zones, isolation
gap, keep-outs, connector positions and the position of the main parts. They are NOT a PCB layout,
NOT Gerber data and NOT for fabrication. Layout, routing, DRC and DFM are done by the PCB designer
in CAD from the captured schematic.

Board coordinates in mm: x = depth from the front edge (0, plug side) to the rear edge (98, rail side),
y = height from the top edge (0) to the bottom edge (112). Components on the side facing the
module's right wall unless stated.

Usage: python pcb_layout.py <out_dir>
"""
import html
import os
import sys

import family as F

K = 5.2               # px per mm
BW, BH = 98.0, 112.0  # board depth x height (mm)
OX, OY = 70, 90       # drawing origin of the board (px)
INK = "#22303c"
ISO_X0, ISO_X1 = 56.0, 62.0   # isolation gap in board x (mm)

ZONE = {"field": "#fdeee6", "bus": "#e7f0f8", "gap": "#ffffff", "hv": "#fde3e0"}
KIND = {"ic": "#3b4a57", "pwr": "#8a6d3b", "conn": "#6b7a86", "relay": "#3f73b8", "passive": "#9aa5ad", "iso": "#b23a2b", "mcu": "#1f5f8b"}


def mm(x, y):
    return OX + x * K, OY + y * K


class Board:
    def __init__(self, code):
        self.m = F.module(code)
        self.code = code
        self.o = []
        self.parts = []
        self.notes = []

    def rect(self, x, y, w, h, fill="none", stroke=INK, sw=1.0, dash=None, rx=0):
        X, Y = mm(x, y)
        d = f' stroke-dasharray="{dash}"' if dash else ""
        self.o.append(f'<rect x="{X:.1f}" y="{Y:.1f}" width="{w * K:.1f}" height="{h * K:.1f}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>')

    def text(self, x, y, s, size=10, anchor="start", weight="400", color=INK, rot=False):
        X, Y = mm(x, y)
        tr = f' transform="rotate(-90 {X:.1f} {Y:.1f})"' if rot else ""
        self.o.append(f'<text x="{X:.1f}" y="{Y:.1f}" font-size="{size}" text-anchor="{anchor}" font-weight="{weight}" fill="{color}"{tr}>{html.escape(s)}</text>')

    def part(self, ref, x, y, w, h, label, kind="ic"):
        """Part body; ref inside, label as key in the side table."""
        self.rect(x, y, w, h, fill=KIND[kind], stroke="#111", sw=0.6)
        if w * K > 22 and h * K > 11:
            self.text(x + w / 2, y + h / 2 + 1.2, ref, 8 if w * K < 45 else 9, "middle", "700", "#fff")
        self.parts.append((ref, label, f"{x:.0f}, {y:.0f}", f"{w:g} x {h:g}"))

    def zones(self, field=True, hv=False, gap=(ISO_X0, ISO_X1), gap_note=None):
        self.rect(0, 0, BW, BH, fill=ZONE["bus"], sw=0)
        if field:
            self.rect(0, 0, gap[0], BH, fill=ZONE["hv"] if hv else ZONE["field"], sw=0)
            self.rect(gap[0], 0, gap[1] - gap[0], BH, fill=ZONE["gap"], sw=0)
            self.rect(gap[0], 0, gap[1] - gap[0], BH, stroke="#b23a2b", sw=1.4, dash="5 3")
            self.text(gap[0] + (gap[1] - gap[0]) / 2, 50, gap_note or f"ISOLATION GAP {gap[1] - gap[0]:g} mm, no copper on any layer", 8.5, "middle", "700", "#b23a2b", rot=True)
            self.text(gap[0] / 2, 4.5, "FIELD SIDE" + (" (250 V AC)" if hv else ""), 10, "middle", "700", "#8a3b12")
        self.text((gap[1] + BW) / 2 if field else BW / 2, 4.5, "BUS / LOGIC SIDE", 10, "middle", "700", "#1f4e79")

    def common_bus(self, field_link=True, xmin=0.0):
        """Bus-side block that every I/O module shares (SCH-01). xmin pushes parts clear of relays."""
        part = lambda ref, x, y, w, h, lab, kind="ic": self.part(ref, max(x, xmin), y, w, h, lab, kind)
        part("J1/J2", 86, 90, 10, 18, "LC-BUS 2 x 6 pin headers, left and right wall (U-connector)", "conn")
        part("U1", 70, 56, 10, 10, "STM32G0B1 bus MCU (LQFP48)", "mcu")
        part("U2", 84, 74, 6, 5, "TCAN1462 CAN FD transceiver (CAN1)", "ic")
        part("U3/U6", 66, 14, 16, 12, "LMR36006 buck 24 V -> 3.3 V + TPS7A16 LDO", "pwr")
        part("U4", 66, 32, 14, 6, "TLC5925 LED drivers (x2), light pipes to the cover", "ic")
        part("U5", 84, 62, 7, 6, "OUT_EN AND gate + DETECT chain (74LVC1G08)", "ic")
        part("J3", 88, 40, 8, 5, "SWD Tag-Connect (programming / test)", "conn")
        part("F1", 88, 24, 6, 6, "24V_SYS PTC + TVS + reverse protection", "pwr")
        if field_link:
            self.part("U20", ISO_X0 - 2, 70, 10, 6, "ISO7721 + ISO7710F (default-low EN), straddles the gap", "iso")

    def plug(self, kind="P40"):
        p = F.PLUGS[kind]
        self.part("X1", 0.5, 8, 7, 96, f"{kind}: {p['name']}", "conn")

    def field_mcu(self, x=40, y=78):
        self.part("U21", x, y, 7, 7, "STM32G030K8 field MCU (LQFP32)", "mcu")

    def svg(self):
        W, H = 1240, 900
        frame = [f'<rect x="0" y="0" width="{W}" height="{H}" fill="#fff"/>',
                 f'<text x="{OX}" y="40" font-size="20" font-weight="700" fill="{INK}">{html.escape(self.code)}  PCB placement plan (main board)</text>',
                 f'<text x="{OX}" y="62" font-size="12" fill="{INK}">{html.escape(self.m["name"])}  |  board {BH:g} x {BW:g} mm, stands vertical, parts face the right wall  |  Rev {F.REV} {F.DATE}</text>',
                 f'<text x="{OX}" y="78" font-size="11" font-weight="700" fill="#b23a2b">PROPOSED placement plan. Not a PCB layout, not Gerber data, not for fabrication.</text>']
        # outline + dimension marks
        body = list(self.o)
        X0, Y0 = mm(0, 0)
        X1, Y1 = mm(BW, BH)
        body.append(f'<rect x="{X0}" y="{Y0}" width="{X1 - X0}" height="{Y1 - Y0}" fill="none" stroke="{INK}" stroke-width="2"/>')
        body.append(f'<line x1="{X0}" y1="{Y1 + 16}" x2="{X1}" y2="{Y1 + 16}" stroke="{INK}"/><text x="{(X0 + X1) / 2}" y="{Y1 + 30}" font-size="11" text-anchor="middle">{BW:g} mm (front edge left, rail side right)</text>')
        body.append(f'<line x1="{X0 - 16}" y1="{Y0}" x2="{X0 - 16}" y2="{Y1}" stroke="{INK}"/><text x="{X0 - 22}" y="{(Y0 + Y1) / 2}" font-size="11" text-anchor="middle" transform="rotate(-90 {X0 - 22} {(Y0 + Y1) / 2})">{BH:g} mm</text>')
        # side table
        tx, ty = X1 + 40, 100
        tab = [f'<text x="{tx}" y="{ty}" font-size="12" font-weight="700" fill="{INK}">Placed parts (x, y = top-left in mm; size mm)</text>']
        for i, (ref, lab, pos, size) in enumerate(self.parts):
            y = ty + 18 + i * 15
            tab.append(f'<text x="{tx}" y="{y}" font-size="10" font-weight="700" fill="{INK}">{html.escape(ref)}</text>'
                       f'<text x="{tx + 52}" y="{y}" font-size="10" fill="{INK}">{html.escape(lab[:62])}</text>'
                       f'<text x="{tx + 410}" y="{y}" font-size="9" fill="#555">{pos} / {size}</text>')
        ny = ty + 30 + len(self.parts) * 15
        tab.append(f'<text x="{tx}" y="{ny}" font-size="12" font-weight="700" fill="{INK}">Layout rules for this board</text>')
        for i, n in enumerate(self.notes):
            tab.append(f'<text x="{tx}" y="{ny + 17 + i * 14}" font-size="10" fill="{INK}">- {html.escape(n)}</text>')
        legend_y = H - 40
        leg = []
        for i, (k, c) in enumerate(KIND.items()):
            leg.append(f'<rect x="{OX + i * 120}" y="{legend_y}" width="14" height="10" fill="{c}"/><text x="{OX + 20 + i * 120}" y="{legend_y + 9}" font-size="10">{k}</text>')
        return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Segoe UI, Arial, sans-serif">'
                + "".join(frame + body + tab + leg) + "</svg>")


COMMON_RULES = [
    "Stack-up (PROPOSED): 4 layers, 1.6 mm FR-4 Tg 170, outer 70 um (2 oz) on DQ/DR boards, 35 um elsewhere.",
    "Bus side: L2 solid GND_SYS, L3 3V3 / 24V_SYS. Field side: own planes, no plane crosses the gap.",
    "Creepage/clearance across the gap: target >= 4 mm (functional to basic, 1.5 kV AC class).",
    "  Final values from the insulation coordination review (IEC 61010-2-201 / IEC 61131-2).",
    "Board edge to copper 0.5 mm; to aluminium wall: 1 mm gap pad only where marked 'thermal'.",
    "FE: one 0 R + 4.7 nF / 2 kV path from field ground to the FE screw lug at the rail clip.",
    "Test points on all rails, CAN, OUT_EN, EN_F; one fiducial per corner; panel by V-score.",
]


def build(code):
    b = Board(code)
    fam = b.m["family"]
    if fam == "DQ":
        b.zones()
        b.plug("P40")
        b.common_bus()
        b.field_mcu(40, 92)
        per = 4 if code == "LC-DQ32" else 2
        chip = "TPS274C65 (4 ch)" if per == 4 else "TPS272C45 (2 ch)"
        for k in range(8):
            col, row = divmod(k, 4)
            x, y = 13 + col * 21, 10 + row * 20
            b.part(f"U{30 + k}", x, y, 7, 7, f"{chip}, group {row + 1}, thermal pad to L2-L4 pour", "ic")
            b.part(f"D{100 + k * per}+", x + 8.5, y, 4, 2 + per * 1.6, f"SS24 freewheel x{per} (+ opt. SMAJ12A)", "passive")
        for g in range(4):
            b.part(f"TVS{g + 1}", 9, 14 + g * 20, 3, 5, f"SMBJ33A on group {g + 1} L+ / M", "passive")
        b.part("U22", 44, 60, 8, 6, "TPS7A16 field 5 V from L+ (OR of 4 groups)", "pwr")
        b.part("R40-47", 44, 40, 8, 6, "L+ sense dividers to U21 ADC", "passive")
        b.notes = [
            "Thermal: drivers on the face toward the aluminium wall, 1 mm gap pad 3 W/mK under U30-U37.",
            f"Load paths X1 -> driver -> X1 <= 25 mm; group feed traces >= 3 mm wide in 70 um (6 A).",
            "Each driver pad: 9 thermal vias 0.3 mm to an internal pour of >= 400 mm2.",
            f"Max dissipation: about {b.m['p_max']} W per module (all channels at rated current).",
        ] + COMMON_RULES
    elif fam == "DI":
        b.zones()
        b.plug("P40" if code == "LC-DI32" else "P20")
        b.common_bus(field_link=False)
        n = 4 if code == "LC-DI32" else 2
        for g in range(n):
            y = 10 + g * 24
            b.part(f"U{40 + g}", ISO_X0 - 4, y, 14, 5, "ISO1228 8-ch isolated input, straddles the gap (SSOP-38)", "iso")
            b.part(f"R{100 + g * 8}+", 13, y, 22, 5, "8 x 1 k MELF surge (RTHR) + 8 x 1 nF", "passive")
            b.part(f"TVS{g + 1}", 9, y + 7, 3, 5, "SMBJ33CA per group", "passive")
            b.part(f"R{164 + g}", 38, y + 7, 6, 3, "13 k 1 % RPAR (2.9 mA per input)", "passive")
        b.notes = [
            "ISO1228 is the isolation: the gap passes under the chip body, no isolated DC-DC needed.",
            "Input traces short and away from the bus MCU; one SPI daisy chain per two chips.",
            "Unfitted DI-16 positions keep pads (same PCB, assembly variant).",
        ] + COMMON_RULES
    elif fam == "DR":
        gap = (52.0, 60.0)
        b.zones(hv=True, gap=gap, gap_note="REINFORCED 8 mm, slot under relays")
        b.plug("P24H")
        b.common_bus(field_link=False, xmin=72.0)
        n = 16 if code == "LC-DR16" else 8
        pitch = 6.6 if n == 16 else 13.0
        for k in range(n):
            b.part(f"K{k + 1}", 40, 3 + k * pitch, 28, 5.0, "Finder 34.51.7.024 class 6 A 250 V: contacts front, coil rear", "relay")
        for g in range(4):
            b.part(f"RV{g + 1}", 14, 8 + g * 26, 4, 7, "S14K275 varistor per common (optional fit)", "passive")
        b.part("U50", 72, 44, 10, 6, "TPL7407L coil driver (x3) + U51 shift register", "ic")
        b.notes = [
            "One column of relays straddles the 8 mm reinforced gap: contact pins field side, coil pins bus side.",
            "No copper of any layer inside the gap; 2 mm milled slot under every relay body.",
            "Relays side by side at 6.6 mm pitch: rating 2 A per contact with all 16 on (self-heating).",
            "Contact traces >= 3 mm in 70 um for 8 A per common; >= 2.5 mm between 250 V groups.",
        ] + COMMON_RULES
    elif fam in ("AI", "AQ", "TI", "HSC", "COM"):
        b.zones()
        b.plug("P20" if b.m["plug"] == "P20" else "P40")
        b.common_bus()
        b.field_mcu(40, 92)
        if fam == "COM":
            for p in range(4):
                y = 10 + p * 20
                b.part(f"U{100 + p}", ISO_X0 - 3, y, 12, 7, f"ISO1410 + THVD2419 DMX port {p + 1}", "iso")
                b.part(f"T{p + 1}", ISO_X0 - 3, y + 9, 12, 6, f"Isolated supply port {p + 1} (SN6505B + transformer)", "pwr")
                b.part(f"D{110 + p}", 14, y + 2, 5, 4, "SM712 + 10 R + 120 R termination (switchable)", "passive")
            b.notes = ["Each port its own isolated island: 2 mm gaps between port islands, no shared copper."] + COMMON_RULES
        else:
            b.part("U61", ISO_X0 - 3, 36, 12, 8, "ISOW7841 isolator + 0.65 W DC-DC (AI/TI/HSC)" if fam != "AQ" else "SN6505B + transformer -> isolated 12 V", "pwr")
            if fam == "AI":
                n = 2 if code == "LC-AI16" else 1
                for k in range(n):
                    b.part(f"U{60 + k}", 22, 20 + k * 24, 10, 5, "ADS8688 8-ch 16-bit ADC (TSSOP-38)", "ic")
                b.part("R201+", 12, 62, 22, 8, "Per channel: 250 R 0.1 % shunt, Q200 switch, PTC, TVS", "passive")
                b.part("Q300+", 12, 74, 22, 6, "Transmitter supply current limiters (AI-8)", "passive")
            elif fam == "AQ":
                n = 2 if code == "LC-AQ8" else 1
                for k in range(n):
                    b.part(f"U{70 + k}", 22, 12 + k * 30, 10, 10, "DAC8775 4-ch V/I, buck-boost (VQFN-72), thermal pad", "ic")
                    b.part(f"L{70 + 4 * k}+", 12, 24 + k * 30, 22, 5, "4 x 100 uH >= 0.5 A + 10 uF 50 V X7R", "passive")
                b.part("D70+", 9, 76, 12, 5, "Output: 15 R, ferrite, SMAJ36CA per channel", "passive")
            elif fam == "TI":
                b.part("U80", 22, 24, 9, 9, "LTC2983 20-input temperature converter", "ic")
                b.part("R80+", 12, 44, 22, 8, "Per input 1 k + 100 nF filter, sense resistor RS80 0.1 %", "passive")
                b.part("CJ80", 8.5, 60, 4, 10, "Cold-junction sensor at the plug pins, copper island", "passive")
            elif fam == "HSC":
                b.part("U90", 24, 22, 10, 10, "STM32G474 counter MCU (2 on HSC-8)", "mcu")
                b.part("U91", 12, 12, 10, 4, "ISO1228 parallel mode, 24 V A/B/Z", "iso")
                b.part("U92", 12, 38, 8, 5, "AM26C32 RS-422 receiver", "ic")
                b.part("U93", 12, 50, 7, 7, "TPS274C65 fast compare outputs", "ic")
            b.notes = ["Analog ground star at the converter; no digital traces under the converter or reference."] + COMMON_RULES
    elif fam == "PS":
        b.zones(field=False)
        b.plug("P20")
        b.part("J1/J2", 86, 90, 10, 18, "LC-BUS headers", "conn")
        b.part("U1", 40, 12, 16, 10, "TPS2660 eFuse x2 (60 V, 2.2 A each), 4 A total", "pwr")
        b.part("D1", 20, 12, 10, 8, "Input TVS SMCJ33A + reverse MOSFET", "pwr")
        b.part("U2", 66, 56, 10, 10, "STM32G0B1 + TCAN1462 (as SCH-01)", "mcu")
        b.part("U3", 30, 50, 14, 6, "Isolated monitors of two 24 V field supplies", "iso")
        b.part("U4", 30, 64, 14, 6, "ISO1228 2-ch safety-relay status inputs", "iso")
        b.notes = ["Feeds 24V_SYS only. Never routes field current. 4 A traces >= 2.5 mm in 70 um."] + COMMON_RULES
    elif fam == "CPU":
        b.zones(field=False)
        b.plug("P20")
        b.part("U1", 40, 20, 14, 14, "STM32H563 HEAD-RT (LQFP100)", "mcu")
        b.part("U2", 58, 20, 4, 4, "TPS3430 window watchdog", "ic")
        b.part("U3", 58, 28, 8, 5, "OUT_EN high-side switch", "pwr")
        b.part("U4", 40, 40, 10, 6, "2 x TCAN1462 (CAN1 I/O, CAN2 DMX)", "ic")
        b.part("U5", 54, 40, 6, 5, "FRAM 256 kbit event log", "ic")
        b.part("U6", 20, 60, 16, 10, "24 V input: TPS2660 eFuse + TVS + 5 V 3 A buck (CM5)", "pwr")
        b.part("U7", 12, 20, 10, 8, "Isolated RS-485 (drives)", "iso")
        b.part("U13", 12, 34, 10, 14, "2 x isolated DMX/RDM", "iso")
        b.part("J5", 70, 4, 26, 12, "Board-to-board connector to HEAD-CPU board", "conn")
        b.part("J1/J2", 86, 90, 10, 18, "LC-BUS headers (right side only)", "conn")
        b.notes = [
            "HEAD-RT board shown. HEAD-CPU board (second board, 70 mm module): Raspberry Pi CM5 (55 x 40 mm),",
            "  Ethernet switch + 2 x RJ45, USB-C service, SD, RTC RV-3032-C7, ATECC608C, heat spreader to the case.",
            "Watchdog, OUT_EN switch and CAN live on HEAD-RT: Linux cannot hold outputs on (D-001, D-002).",
        ] + COMMON_RULES
    return b


def main(out):
    os.makedirs(out, exist_ok=True)
    files = []
    for m in F.MODULES:
        b = build(m["code"])
        p = os.path.join(out, f"PCB-{m['code']}_placement.svg")
        with open(p, "w", encoding="utf-8") as f:
            f.write(b.svg())
        files.append(p)
    print(len(files), "placement plans")
    return files


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "..", "03_PCB_Design", "Placement"))
