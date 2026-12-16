"""LC-PLC functional schematics, rev P1 (SVG, A3 landscape).

These are engineering schematics at part and value level, drawn for review and for a design house
to capture in a CAD tool. Pin numbers are not assigned: the CAD engineer assigns them from the
datasheets. Values are from the makers' reference circuits where cited (RE-04, RE-06), otherwise PROPOSED.
Run: python schematics.py <out_dir>
"""
import html
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import family as F  # noqa: E402

W, H = 1680, 1188
INK = "#1b2a33"
WARN = []


class Sheet:
    def __init__(self, no, title, module, refs):
        self.no, self.title, self.module, self.refs, self.o = no, title, module, refs, []

    # ---- primitives
    def t(self, x, y, s, size=12, anchor="start", weight="400", color=INK, italic=False):
        st = ' font-style="italic"' if italic else ""
        self.o.append(f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{anchor}" font-weight="{weight}" fill="{color}"{st}>{html.escape(str(s))}</text>')

    def w(self, *pts, dash=False, color=INK, width=1.4):
        d = ' stroke-dasharray="6 4"' if dash else ""
        self.o.append(f'<polyline points="{" ".join(f"{a},{b}" for a, b in pts)}" fill="none" stroke="{color}" stroke-width="{width}"{d}/>')

    def dot(self, x, y):
        self.o.append(f'<circle cx="{x}" cy="{y}" r="3" fill="{INK}"/>')

    def rect(self, x, y, w, h, fill="none", dash=False, color=INK, width=1.4):
        d = ' stroke-dasharray="8 5"' if dash else ""
        self.o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}" stroke="{color}" stroke-width="{width}"{d}/>')

    def net(self, x, y, name, side="r"):
        """Net label flag at a wire end."""
        wlen = len(name) * 7 + 12
        if side == "r":
            self.o.append(f'<polygon points="{x},{y} {x + 8},{y - 8} {x + wlen},{y - 8} {x + wlen},{y + 8} {x + 8},{y + 8}" fill="#eef5f7" stroke="{INK}" stroke-width="1"/>')
            self.t(x + 10, y + 4, name, 11)
        else:
            self.o.append(f'<polygon points="{x},{y} {x - 8},{y - 8} {x - wlen},{y - 8} {x - wlen},{y + 8} {x - 8},{y + 8}" fill="#eef5f7" stroke="{INK}" stroke-width="1"/>')
            self.t(x - 10, y + 4, name, 11, "end")

    def gnd(self, x, y, name="GND"):
        self.w((x, y), (x, y + 10))
        self.w((x - 9, y + 10), (x + 9, y + 10))
        self.w((x - 5, y + 14), (x + 5, y + 14))
        self.w((x - 2, y + 18), (x + 2, y + 18))
        self.t(x + 10, y + 20, name, 9)

    # ---- two-terminal parts, vertical (x, y top) or horizontal (x left, y)
    def two(self, kind, x, y, ref, val, vertical=True, L=60):
        """Draw a two-terminal part occupying L px between its pins. Returns the far pin."""
        if vertical:
            a, b = (x, y), (x, y + L)
            mid = y + L / 2
        else:
            a, b = (x, y), (x + L, y)
            mid = x + L / 2
        o = self.o
        if kind == "R":
            if vertical:
                self.w(a, (x, mid - 14)); self.w((x, mid + 14), b); self.rect(x - 6, mid - 14, 12, 28)
            else:
                self.w(a, (mid - 14, y)); self.w((mid + 14, y), b); self.rect(mid - 14, y - 6, 28, 12)
        elif kind in ("C", "CP"):
            if vertical:
                self.w(a, (x, mid - 4)); self.w((x, mid + 4), b)
                self.w((x - 12, mid - 4), (x + 12, mid - 4), width=2.4); self.w((x - 12, mid + 4), (x + 12, mid + 4), width=2.4)
                if kind == "CP":
                    self.t(x - 18, mid - 6, "+", 11)
            else:
                self.w(a, (mid - 4, y)); self.w((mid + 4, y), b)
                self.w((mid - 4, y - 12), (mid - 4, y + 12), width=2.4); self.w((mid + 4, y - 12), (mid + 4, y + 12), width=2.4)
        elif kind == "L":
            if vertical:
                self.w(a, (x, mid - 16)); self.w((x, mid + 16), b)
                for k in range(4):
                    o.append(f'<path d="M{x},{mid - 16 + k * 8} a4,4 0 0 1 0,8" fill="none" stroke="{INK}" stroke-width="1.4"/>')
            else:
                self.w(a, (mid - 16, y)); self.w((mid + 16, y), b)
                for k in range(4):
                    o.append(f'<path d="M{mid - 16 + k * 8},{y} a4,4 0 0 1 8,0" fill="none" stroke="{INK}" stroke-width="1.4"/>')
        elif kind in ("D", "DS", "TVS", "TVSB", "LED", "Z"):
            # vertical: anode at top, cathode at bottom unless flipped by caller via swapping
            if vertical:
                self.w(a, (x, mid - 8)); self.w((x, mid + 8), b)
                o.append(f'<polygon points="{x - 9},{mid - 8} {x + 9},{mid - 8} {x},{mid + 6}" fill="none" stroke="{INK}" stroke-width="1.4"/>')
                self.w((x - 9, mid + 6), (x + 9, mid + 6), width=1.8)
                if kind == "TVSB":
                    o.append(f'<polygon points="{x - 9},{mid + 20} {x + 9},{mid + 20} {x},{mid + 6}" fill="none" stroke="{INK}" stroke-width="1.4"/>')
                if kind in ("TVS", "TVSB", "Z"):
                    self.w((x - 9, mid + 6), (x - 12, mid + 2)); self.w((x + 9, mid + 6), (x + 12, mid + 10))
                if kind == "DS":
                    self.w((x - 9, mid + 6), (x - 9, mid + 2)); self.w((x + 9, mid + 6), (x + 9, mid + 10))
                if kind == "LED":
                    self.w((x + 12, mid - 2), (x + 20, mid - 10)); self.w((x + 12, mid + 4), (x + 20, mid - 4))
            else:
                self.w(a, (mid - 8, y)); self.w((mid + 8, y), b)
                o.append(f'<polygon points="{mid - 8},{y - 9} {mid - 8},{y + 9} {mid + 6},{y}" fill="none" stroke="{INK}" stroke-width="1.4"/>')
                self.w((mid + 6, y - 9), (mid + 6, y + 9), width=1.8)
                if kind in ("TVS", "TVSB", "Z"):
                    self.w((mid + 6, y - 9), (mid + 2, y - 12)); self.w((mid + 6, y + 9), (mid + 10, y + 12))
                if kind == "DS":
                    self.w((mid + 6, y - 9), (mid + 2, y - 9)); self.w((mid + 6, y + 9), (mid + 10, y + 9))
        elif kind == "F":
            if vertical:
                self.w(a, b); self.rect(x - 7, mid - 14, 14, 28)
            else:
                self.w(a, b); self.rect(mid - 14, y - 7, 28, 14)
        elif kind == "FB":
            if vertical:
                self.w(a, (x, mid - 10)); self.w((x, mid + 10), b); self.rect(x - 7, mid - 10, 14, 20, fill="#555")
            else:
                self.w(a, (mid - 10, y)); self.w((mid + 10, y), b); self.rect(mid - 10, y - 7, 20, 14, fill="#555")
        elif kind == "VAR":
            if vertical:
                self.w(a, (x, mid - 14)); self.w((x, mid + 14), b); self.rect(x - 7, mid - 14, 14, 28); self.w((x - 12, mid + 18), (x - 4, mid + 10), (x + 12, mid - 18))
        if vertical:
            self.t(x + 16, mid - 2, ref, 11, weight="700"); self.t(x + 16, mid + 12, val, 10)
        else:
            self.t(mid, y - 16, ref, 11, "middle", "700"); self.t(mid, y + 26, val, 10, "middle")
        return b

    def ic(self, x, y, w, ref, part, left=(), right=(), pitch=22, note=""):
        n = max(len(left), len(right), 1)
        h = n * pitch + 24
        self.rect(x, y, w, h, fill="#fbfcfd", width=1.8)
        self.t(x + w / 2, y - 22, ref, 12, "middle", "700")
        self.t(x + w / 2, y - 8, part, 11, "middle")
        pins = {}
        for i, p in enumerate(left):
            py = y + 22 + i * pitch
            if p:
                self.w((x - 24, py), (x, py)); self.t(x + 5, py + 4, p, 10)
                pins[p] = (x - 24, py)
        for i, p in enumerate(right):
            py = y + 22 + i * pitch
            if p:
                self.w((x + w, py), (x + w + 24, py)); self.t(x + w - 5, py + 4, p, 10, "end")
                pins["r:" + p] = (x + w + 24, py)
        if note:
            self.t(x + w / 2, y + h + 14, note, 9, "middle", italic=True)
        return pins

    def conn(self, x, y, ref, part, pins, side="l", pitch=20):
        h = len(pins) * pitch + 10
        self.rect(x, y, 34, h, fill="#f3f6f8", width=1.6)
        self.t(x + 17, y - 20, ref, 12, "middle", "700"); self.t(x + 17, y - 7, part, 10, "middle")
        pos = {}
        for i, p in enumerate(pins):
            py = y + 15 + i * pitch
            self.t(x + 17, py + 4, str(i + 1), 9, "middle")
            if side == "l":
                self.w((x + 34, py), (x + 78, py)); self.t(x + 38, py - 3, p, 9); pos[p] = (x + 78, py)
            else:
                self.w((x - 44, py), (x, py)); self.t(x - 4, py - 3, p, 9, "end"); pos[p] = (x - 44, py)
        return pos

    def barrier(self, x, y0, y1, label="ISOLATION BARRIER"):
        self.w((x, y0), (x, y1), dash=True, color="#b23a2b", width=2.2)
        self.t(x, y0 - 8, label, 11, "middle", "700", "#b23a2b")

    def note(self, x, y, lines, w=420, title="Notes"):
        self.rect(x, y, w, 22 + len(lines) * 16, fill="#fffbe8", color="#c9a227")
        self.t(x + 8, y + 16, title, 11, weight="700")
        for i, s in enumerate(lines):
            self.t(x + 8, y + 34 + i * 16, s, 10)
            if len(s) * 5.6 > w - 12:
                WARN.append(f"sheet {self.no}: note line too long: {s[:40]}")

    def render(self):
        frame = (f'<rect x="10" y="10" width="{W - 20}" height="{H - 20}" fill="#fff" stroke="{INK}" stroke-width="2"/>'
                 f'<rect x="20" y="20" width="{W - 40}" height="{H - 40}" fill="none" stroke="{INK}" stroke-width="0.8"/>')
        tb_x, tb_y = W - 700, H - 130
        tb = (f'<rect x="{tb_x}" y="{tb_y}" width="680" height="110" fill="#f6f8f9" stroke="{INK}" stroke-width="1.6"/>'
              f'<line x1="{tb_x}" y1="{tb_y + 46}" x2="{W - 20}" y2="{tb_y + 46}" stroke="{INK}"/>'
              f'<line x1="{tb_x + 450}" y1="{tb_y + 46}" x2="{tb_x + 450}" y2="{H - 20}" stroke="{INK}"/>')
        txt = []
        def tt(x, y, s, size=11, weight="400", color=INK):
            txt.append(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{color}">{html.escape(s)}</text>')
        tt(tb_x + 10, tb_y + 20, f"LC-PLC  {self.module}", 15, "700")
        tt(tb_x + 10, tb_y + 38, self.title[:105], 11)
        tt(tb_x + 10, tb_y + 64, f"Sheet SCH-{self.no:02d}   Rev {F.REV}   {F.DATE}", 11, "700")
        tt(tb_x + 10, tb_y + 81, "Functional schematic. Pin numbers assigned in CAD capture.", 10)
        tt(tb_x + 10, tb_y + 98, f"Covers: {self.refs}"[:80], 10)
        tt(tb_x + 460, tb_y + 64, "STATUS: PROPOSED", 12, "700", "#b23a2b")
        tt(tb_x + 460, tb_y + 81, "Not reviewed. Not for production.", 10, "400", "#b23a2b")
        tt(tb_x + 460, tb_y + 98, "LuxuryCon LC-PLC design package", 10)
        body = "".join(self.o)
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" font-family="Arial, Helvetica, sans-serif">'
                f'{frame}{body}{tb}{"".join(txt)}</svg>')


SHEETS = []


def sheet(no, title, module, refs):
    s = Sheet(no, title, module, refs)
    SHEETS.append(s)
    return s


# =====================================================================================
# SCH-01  Bus side, common to every I/O module
s = sheet(1, "Bus side: LC-BUS, supply, MCU, CAN FD, OUT_EN, DETECT", "ALL I/O MODULES", "J1 J2 F1 D1 D2 U1 U2 U3 U4 U5 U6 LED driver")
bus = [p[1] for p in F.BACKPLANE["pins"]]
J1 = s.conn(60, 120, "J1", "LC-BUS left 2x6", bus, "l")
J2 = s.conn(1540, 120, "J2", "LC-BUS right 2x6", bus, "r")
s.t(60, 44, "Pins 1-9 and 11 pass straight from J1 to J2 on the board (wide copper: 24V_SYS / GND_SYS carry up to 4 A for the whole row).", 11)
s.t(60, 58, "Only DETECT is broken: DETECT_IN on J1 pin 10, DETECT_OUT on J2 pin 10.", 11)
# supply path
x0, y0 = 240, 140
s.w(J1["24V_SYS"], (x0, 135))
s.two("F", x0, 135, "F1", "0.5 A PTC, 1206, 60 V", vertical=False, L=90)
s.w((x0 + 90, 135), (x0 + 150, 135))
s.dot(x0 + 120, 135)
s.two("D", x0 + 120, 135, "D2", "SS210 reverse block (series)", vertical=False, L=0.1) if False else None
s.two("TVS", x0 + 120, 135, "D1", "SMBJ33A", vertical=True, L=70); s.gnd(x0 + 120, 205)
s.two("DS", x0 + 150, 135, "D2", "SS210 (reverse)", vertical=False, L=70)
s.w((x0 + 220, 135), (x0 + 260, 135)); s.dot(x0 + 240, 135)
s.two("CP", x0 + 240, 135, "C1", "22 uF 50 V", vertical=True, L=60); s.gnd(x0 + 240, 195)
p = s.ic(x0 + 284, 115, 150, "U1", "LMR36006 (60 V, 0.6 A buck)", ["VIN", "EN", "GND"], ["SW", "BOOT", "FB", "PG"])
s.w((x0 + 260, 135), p["VIN"]); s.w(p["EN"], (x0 + 262, 159), (x0 + 262, 135))
s.gnd(p["GND"][0] - 10, p["GND"][1]); s.w(p["GND"], (p["GND"][0] - 10, p["GND"][1]))
s.two("L", p["r:SW"][0], p["r:SW"][1], "L1", "22 uH 1 A", vertical=False, L=80)
s.w((p["r:SW"][0] + 80, p["r:SW"][1]), (p["r:SW"][0] + 120, p["r:SW"][1])); s.net(p["r:SW"][0] + 120, p["r:SW"][1], "+3V3")
s.two("C", p["r:SW"][0] + 100, p["r:SW"][1], "C2", "2x 22 uF 10 V", vertical=True, L=60); s.gnd(p["r:SW"][0] + 100, p["r:SW"][1] + 60)
s.t(x0 + 284, 245, "FB divider and BOOT capacitor per the LMR36006 datasheet application (3.3 V fixed-output version may be used).", 10, italic=True)
s.net(J1["GND_SYS"][0] + 70, J1["GND_SYS"][1], "GND"); s.w(J1["GND_SYS"], (J1["GND_SYS"][0] + 70, J1["GND_SYS"][1]))
# MCU
m = s.ic(700, 330, 220, "U2", "STM32G0B1CET7 (LQFP48, 105 C)",
         ["VDD x3", "VDDA", "NRST", "BOOT0", "SWDIO", "SWCLK", "PA0 DETECT_IN", "PA1 DETECT_EN", "PA2 OUT_EN_SENSE", "PA3 FIELD_EN"],
         ["FDCAN1_TX", "FDCAN1_RX", "FDCAN2_TX", "FDCAN2_RX", "USART2_TX", "USART2_RX", "SPI1 (LEDs)", "PB0 LED_RUN", "PB1 LED_ERR", "VSS"], pitch=24)
s.net(m["VDD x3"][0], m["VDD x3"][1], "+3V3", "l"); s.net(m["VDDA"][0], m["VDDA"][1], "+3V3", "l")
s.two("C", 470, 560, "C3-C6", "4x 100 nF + 4.7 uF", vertical=True, L=50); s.gnd(470, 610); s.net(470, 560, "+3V3", "r")
s.w((560, 353), (m["VDD x3"][0] - 70, m["VDD x3"][1])) if False else None
s.conn(470, 450, "J3", "SWD Tag-Connect TC2030", ["+3V3", "SWDIO", "NRST", "SWCLK", "GND", "SWO"], "r") if False else None
s.net(m["SWDIO"][0], m["SWDIO"][1], "SWDIO -> J3 TC2030", "l"); s.net(m["SWCLK"][0], m["SWCLK"][1], "SWCLK -> J3", "l")
s.net(m["NRST"][0], m["NRST"][1], "NRST (100 nF, J3)", "l"); s.net(m["BOOT0"][0], m["BOOT0"][1], "10 k to GND", "l")
s.gnd(m["r:VSS"][0] + 4, m["r:VSS"][1]); s.w(m["r:VSS"], (m["r:VSS"][0] + 4, m["r:VSS"][1]))
# CAN
c = s.ic(1110, 330, 170, "U3", "TCAN1462-Q1 (CAN FD SIC)", ["TXD", "RXD", "VIO", "STB"], ["CANH", "CANL", "VCC 5V", "GND"])
s.w(m["r:FDCAN1_TX"], (1040, m["r:FDCAN1_TX"][1]), (1040, c["TXD"][1]), c["TXD"])
s.w(m["r:FDCAN1_RX"], (1060, m["r:FDCAN1_RX"][1]), (1060, c["RXD"][1]), c["RXD"])
s.net(c["r:CANH"][0], c["r:CANH"][1], "CAN1_H (J1/J2 pin 5)"); s.net(c["r:CANL"][0], c["r:CANL"][1], "CAN1_L (J1/J2 pin 6)")
s.net(c["r:VCC 5V"][0], c["r:VCC 5V"][1], "+5V (U6)"); s.net(c["VIO"][0], c["VIO"][1], "+3V3", "l"); s.net(c["STB"][0], c["STB"][1], "GND", "l")
s.t(1110, 470, "No termination in I/O modules: 120 R split termination in the HEAD and in the end cover only.", 10, italic=True)
s.t(1110, 486, "U3B (second TCAN1462) fitted on LC-DMX4 and LC-CPU only, on CAN2_H / CAN2_L.", 10, italic=True)
# DETECT chain
d = s.ic(300, 560, 150, "U4", "74LVC1G08 (AND)", ["A", "B"], ["Y"])
s.w(J1["DETECT"], (200, J1["DETECT"][1]), (200, d["A"][1]), d["A"])
s.net(d["B"][0], d["B"][1], "DETECT_EN (U2 PA1)", "l") if False else None
s.w(d["B"], (230, d["B"][1])); s.net(230, d["B"][1], "DETECT_EN", "l")
s.net(d["r:Y"][0], d["r:Y"][1], "DETECT_OUT -> J2 pin 10")
s.two("R", 200, 600, "R10", "100 k pull-down", vertical=True, L=60); s.gnd(200, 660)
s.t(300, 650, "A module passes DETECT to its right neighbour only after it has taken its address:", 10)
s.t(300, 664, "the HEAD addresses modules one by one, left to right. No address switches.", 10)
# OUT_EN
e = s.ic(300, 760, 160, "U5", "74LVC1G17 (Schmitt)", ["A"], ["Y"])
s.w(J1["OUT_EN"], (180, J1["OUT_EN"][1]), (180, e["A"][1]))
s.two("R", 180, e["A"][1], "R11/R12", "100k/15k", vertical=False, L=96)
s.net(e["r:Y"][0], e["r:Y"][1], "OUT_EN_L")
g = s.ic(600, 760, 160, "U7", "74LVC1G08 (AND)", ["A", "B"], ["Y"])
s.net(g["A"][0], g["A"][1], "OUT_EN_L", "l"); s.net(g["B"][0], g["B"][1], "FIELD_EN (U2 PA3)", "l")
s.net(g["r:Y"][0], g["r:Y"][1], "EN_TO_FIELD (SCH-02 U20)")
s.t(300, 860, "Hardware AND: outputs need OUT_EN from the HEAD watchdog AND the module MCU. Either missing = off.", 11, weight="700")
s.t(300, 876, "OUT_EN is a 24 V level line driven by the HEAD; open or broken wire reads as low.", 10)
# +5V and LEDs
v = s.ic(1110, 600, 170, "U6", "TPS7A16 (60 V LDO, 24 V -> 5 V, 100 mA)", ["IN", "EN", "GND"], ["OUT"])
s.net(v["IN"][0], v["IN"][1], "24V_PROT", "l"); s.net(v["r:OUT"][0], v["r:OUT"][1], "+5V")
l = s.ic(1110, 760, 170, "U8, U9", "TLC5925 x2 (16-ch LED sink)", ["SDI", "CLK", "LE", "OE", "R-EXT"], ["OUT0-15", "SDO"])
s.net(l["SDI"][0], l["SDI"][1], "SPI1 MOSI", "l"); s.net(l["r:OUT0-15"][0], l["r:OUT0-15"][1], "32 status LEDs (front)")
s.t(1110, 900, "R-EXT 1.5 k -> about 12 mA LED current; LEDs dimmed by OE PWM.", 10, italic=True)
s.note(60, 960, [
    "1. All I/O modules use this sheet unchanged; the field side changes per module (SCH-02 onwards).",
    "2. 24V_SYS is shared bus logic power. Field supplies never come from the bus.",
    "3. U6 feeds only the CAN transceiver supply (5 V); everything else runs on +3V3.",
    "4. Module identity: unique ID in U2 flash + serial written at provisioning in Ethiopia.",
    "5. EMC: common-mode choke on CAN optional (footprint), ESD diode array on CAN pins.",
], 760)


# =====================================================================================
# helper: isolated field-MCU block used by several modules
def field_link(s, x, y, supply_note):
    i = s.ic(x, y, 170, "U20", "ISO7721 + ISO7710F", ["UART TX", "UART RX", "EN_TO_FIELD", "VCC1 3V3", "GND1"], ["TX_F", "RX_F", "EN_F", "VCC2", "GND2"])
    s.net(i["UART TX"][0], i["UART TX"][1], "USART2_TX", "l"); s.net(i["UART RX"][0], i["UART RX"][1], "USART2_RX", "l")
    s.net(i["EN_TO_FIELD"][0], i["EN_TO_FIELD"][1], "EN_TO_FIELD", "l")
    s.t(x + 85, y + 150, "ISO7710F: default LOW output when side 1 is unpowered", 9, "middle", italic=True)
    s.t(x + 85, y + 164, supply_note, 9, "middle", italic=True)
    f = s.ic(x + 330, y, 190, "U21", "STM32G030K8T7 field MCU", ["USART1_RX", "USART1_TX", "PA0 EN_F", "VDD", "VSS"], ["SPI1 SCK", "SPI1 MOSI", "SPI1 MISO", "CS lines", "ADC L+ sense"])
    s.w(i["r:TX_F"], f["USART1_RX"]); s.w(i["r:RX_F"], (x + 230, i["r:RX_F"][1]), (x + 230, f["USART1_TX"][1]), f["USART1_TX"])
    s.w(i["r:EN_F"], (x + 250, i["r:EN_F"][1]), (x + 250, f["PA0 EN_F"][1]), f["PA0 EN_F"])
    return i, f


# =====================================================================================
# SCH-02  DQ-32 field side
s = sheet(2, "Field side: 32 x 24 V DC / 1 A high-side outputs (group 1 of 4 shown)", "LC-DQ32", "U20 U21 U22 U30-U37 D100-D131 TVS per group")
s.barrier(200, 80, 1040)
s.t(100, 100, "BUS SIDE", 12, "middle", "700"); s.t(300, 100, "FIELD SIDE", 12, "middle", "700")
field_link(s, 260, 140, "Field logic powered from L+ (any group) via U22")
r = s.ic(260, 360, 170, "U22", "TPS7A16 60 V LDO -> 5 V field", ["IN", "EN", "GND"], ["OUT"])
s.net(r["IN"][0], r["IN"][1], "L+ OR (D10-D13 from 4 groups)", "l"); s.net(r["r:OUT"][0], r["r:OUT"][1], "+5V_F")
s.t(260, 470, "Field-side 3.3 V from +5V_F by a small LDO (not drawn).", 10, italic=True)
# group feed
gx, gy = 760, 140
J = s.conn(1560, 120, "X1", "Front plug P40 (2 x 20, 3.5 mm)", ["1L+", "Q0", "Q1", "Q2", "Q3", "Q4", "Q5", "Q6", "Q7", "1M", "2L+ ...", "(pins 11-40:", "groups 2-4", "same order)"], "r")
s.w(J["1L+"], (1300, J["1L+"][1]))
s.net(1300, J["1L+"][1], "1L+", "l")
d = s.ic(760, 330, 200, "U30", "TPS274C65 (4-ch, 2.2 A)", ["VS", "EN", "SCK", "SDI", "SDO", "CS", "GND"], ["OUT1", "OUT2", "OUT3", "OUT4", "SNS/ADC"], pitch=26)
s.net(d["VS"][0], d["VS"][1], "1L+ (C30 1 uF 50 V + 100 nF)", "l")
for k, nm in enumerate(("EN", "SCK", "SDI", "SDO", "CS")):
    s.net(d[nm][0], d[nm][1], {"EN": "EN_F (field MCU, AND U21)", "SCK": "SPI1 SCK", "SDI": "SPI1 MOSI", "SDO": "SPI1 MISO", "CS": "CS_G1A"}[nm], "l")
s.net(d["GND"][0], d["GND"][1], "1M", "l")
# one output channel in detail
ox, oy = d["r:OUT1"]
s.w((ox, oy), (1180, oy)); s.dot(1110, oy)
s.two("C", 1110, oy, "C100", "22 nF 50 V X7R", vertical=True, L=60); s.net(1110, oy + 60, "1M", "r")
s.two("DS", 1180, oy + 60, "D100", "SS24 freewheel (40 V, 2 A)", vertical=True, L=-60) if False else None
s.w((1180, oy), (1180, oy + 20)); s.two("DS", 1180, oy + 20, "D100", "SS24 (cathode up)", vertical=True, L=60)
s.two("TVS", 1180, oy + 80, "TVS100", "SMAJ12A or 0 R link", vertical=True, L=60); s.net(1180, oy + 140, "1M", "r")
s.w((1180, oy), (1300, oy)); s.net(1300, oy, "Q0 -> X1", "r")
for k, nm in enumerate(("OUT2", "OUT3", "OUT4")):
    q = d["r:" + nm]
    s.net(q[0], q[1], f"Q{k + 1}", "r")
s.t(1000, 600, "Channel circuit repeated for Q0-Q31 (U30-U37, two drivers per group).", 11, weight="700")
s.t(1000, 616, "Freewheel path: D100 alone = slow release, little heat in the module;", 10)
s.t(1000, 630, "D100 + TVS100 (12 V) = faster release, more heat. Fitted part chosen after valve tests (D-015).", 10)
s.note(260, 700, [
    "Ratings (PROPOSED): 1 A per channel, 6 A per group of 8, 24 A per module, 60 C, any mounting direction.",
    "Heat at 24 A spread over 32 channels: 32 x 0.75 A^2 x 0.11 R = 2.0 W conduction (TPS274C65 R_on at 125 C max).",
    "Freewheel heat, 32 valves 20 W at 5/s, 0.5 H assumed: about 1.5 W; logic about 1 W. Total about 4.5 W.",
    "That exceeds a plastic 35 mm housing (about 4.3 W at 60 C, RE-04): the aluminium housing is required.",
    "X1 40 poles = 32 outputs + 4 x L+ + 4 x M (one 8 A pole each, 6 A per group). Groups may use separate supplies.",
    "SPI: confirm daisy-chain support of TPS274C65 in capture; otherwise one CS per driver from U21 (8 lines).",
    "Short circuit: driver current limit + thermal shutdown, auto-retry disabled by firmware (latched until reset).",
    "Group supply monitor: U21 ADC reads each group L+ through 100 k / 10 k dividers (R40-R47).",
    "Second source: 4 x ST VNI8200XP (8-ch, 0.7 A) on an assembly variant with 0.7 A rating (RE-06).",
], 900)

# =====================================================================================
# SCH-03  DI-32
s = sheet(3, "Field side: 32 x 24 V DC inputs, IEC 61131-2 type 1/3 (channel 1 of 32 shown)", "LC-DI32", "U40-U43 R100-R163 C100-C131 TVS per group")
s.barrier(760, 80, 1040, "ISOLATION INSIDE U40 (3 kVrms basic)")
J = s.conn(80, 130, "X1", "Front plug P40", ["I0", "I1", "...", "I7", "1L+", "1M", "I8-I15", "2L+ 2M", "I16-I23", "3L+ 3M", "I24-I31", "4L+ 4M"], "l")
x = J["I0"][0]
s.w(J["I0"], (200, J["I0"][1]))
s.two("R", 200, J["I0"][1], "R100", "1 k MELF surge (RTHR)", vertical=False, L=120)
s.w((320, J["I0"][1]), (420, J["I0"][1])); pass
s.dot(340, J["I0"][1]); s.two("C", 340, J["I0"][1], "C100", "1 nF 100 V (CFIL)", vertical=True, L=60); s.net(340, J["I0"][1] + 60, "1M", "l")
u = s.ic(440, 130, 220, "U40", "ISO1228 (8-ch isolated input)", ["IN1", "IN2-IN8", "AVCC (1L+)", "RPAR (13 k)", "RILIM (1 k)", "FGND"], ["VCC1 3V3", "SCLK", "SDI", "SDO", "CS", "OUT1-8 (par.)", "GND1"], pitch=26)
s.w((420, J["I0"][1]), (420, u["IN1"][1]), u["IN1"])
s.net(u["FGND"][0], u["FGND"][1], "1M", "l"); s.net(u["AVCC (1L+)"][0], u["AVCC (1L+)"][1], "1L+", "l")
s.net(u["RPAR (13 k)"][0], u["RPAR (13 k)"][1], "R164 13k", "l"); s.t(250, 420, "R164 13 k 1 % on RPAR sets 2.9 mA per input", 10)
for nm, lab in (("r:SCLK", "SPI1 SCK (bus MCU)"), ("r:SDI", "SPI1 MOSI"), ("r:SDO", "SPI1 MISO"), ("r:CS", "CS_DI1"), ("r:VCC1 3V3", "+3V3 (100 nF)")):
    s.net(u[nm][0], u[nm][1], lab)
s.two("TVSB", 200, 560, "TVS1", "SMBJ33CA per group (1L+ to 1M)", vertical=True, L=70); s.net(200, 560, "1L+ (X1)", "r"); s.net(200, 630, "1M", "r")
s.note(80, 700, [
    "U40-U43: one ISO1228 per group of 8; each group isolated from the bus and from the other groups (3 kVrms).",
    "Field supply needed: ISO1228 AVCC from the group L+ (8.5-36 V sink, 13-36 V source; RE-08), 100 R + 1 uF. Corrected in P1a.",
    "P40: 32 inputs + 4 L+ + 4 M = 40 poles. Missing L+ = all 8 inputs of the group read OFF (group fault bit).",
    "Reference circuit values from the ISO1228 datasheet (RE-06): RTHR 1 k surge, RPAR 13 k -> 2.9 mA per input.",
    "Surge without TVS: 1 k surge resistor withstands 1 kV (sink mode). TVS per group for long field lines.",
    "Wire-break: enabled per channel by SPI; needs a 47 k-100 k bleed resistor at the sensor (documented in manual).",
    "Heat: 32 inputs on at 30 V = 2.8 W, module total about 3.3 W (RE-06). Fits 35 mm in any housing.",
    "Counters: inputs I0, I8, I16, I24 also routed in parallel mode to bus MCU timers (1 kHz counting).",
    "DI-16: same PCB, U42-U43 and their parts not fitted.",
], 820)

# =====================================================================================
# SCH-04  DR-16
s = sheet(4, "Relay outputs: 16 x 250 V AC / 6 A, groups of 4 (relay K1 of 16 shown)", "LC-DR16", "U50 U51 K1-K16 RV1-RV4 X1")
s.barrier(700, 80, 1040, "REINFORCED: RELAY COIL / CONTACT (6 kV, 8 mm)")
dr = s.ic(160, 160, 210, "U50", "TPL7407L (7-ch low-side, diodes)", ["IN1", "IN2-7", "GND", "COM"], ["OUT1", "OUT2-7"])
s.net(dr["IN1"][0], dr["IN1"][1], "K1_ON (bus MCU via U51 shift reg)", "l")
s.net(dr["COM"][0], dr["COM"][1], "24V_COIL", "l"); s.net(dr["GND"][0], dr["GND"][1], "GND", "l")
k = dr["r:OUT1"]
s.w(k, (560, k[1]), (560, 250))
s.rect(520, 250, 80, 60, fill="#eef3fb"); s.t(560, 285, "K1 coil", 11, "middle", "700")
s.w((560, 310), (560, 360)); s.net(560, 360, "24V_COIL", "r")
s.t(500, 340, "Finder 34.51.7.024 class", 10, "end")
# contact side
s.w((780, 260), (860, 260)); s.w((860, 260), (900, 230)); s.w((900, 260), (980, 260))
s.t(880, 216, "K1 contact (NO)", 11, "middle", "700")
s.w((780, 260), (780, 400)); s.w((980, 260), (1100, 260))
s.net(1100, 260, "Q0 -> X1 (5.08 mm)", "r")
s.net(780, 400, "C1 (common, group 1)", "r")
s.two("VAR", 1020, 260, "RV1", "S14K275 per group (opt.)", vertical=True, L=90)
s.t(780, 470, "K2-K4 share common C1; groups C2-C4 alike. Group-to-group: basic insulation 2.5 kV, 4 mm creepage min.", 10)
s.t(780, 486, "Contact protection for inductive AC loads: RC snubber at the load (documented), varistor footprint per group here.", 10)
s.conn(1500, 140, "X1", "Front plug P24H (2 x 12, 5.08 mm, 320 V)", ["Q0", "Q1", "Q2", "Q3", "C1", "C1", "Q4-Q7", "C2", "Q8-Q11", "C3", "Q12-Q15", "C4"], "r")
s.note(160, 660, [
    "Coil supply 24V_COIL = 24V_SYS through F2 (1 A PTC). Relay about 0.2 W idle, 0.5 W at rated current (RE-06).",
    "Ratings (PROPOSED): 6 A on any one contact; 2 A per contact with all 16 on; 8 A per common (two common pins).",
    "Heat at all 16 on at 2 A: coils 3.2 W + contacts about 1 W = 4.2 W: at the 35 mm limit (aluminium housing).",
    "No digital isolator: the relay itself is the reinforced barrier. Keep 8 mm creepage from any contact net to logic.",
    "Board: contact side copper on its own board zone; milled slot under each relay between coil and contact pins.",
    "Relays on 2 columns of 8 at 5 mm spacing (Finder recommendation). DR-32 is not feasible (RE-06).",
    "Contact read-back: none (cost). Coil drive verified by U50 current, not by contact state.",
    "DR-8: same board family, 8 relays, each contact on 2 terminals (fully isolated contacts).",
], 1000)

# =====================================================================================
# SCH-05  AI-8 / AI-16
s = sheet(5, "Analog input: 8 x +/-10 V, 0-10 V, 0/4-20 mA (channel 1 shown)", "LC-AI8 / LC-AI16", "U60 U61 U62 R200-R231 TVS")
s.barrier(200, 80, 1040)
field_link(s, 230, 140, "Field side powered by U61 (isolated)")
pw = s.ic(230, 380, 190, "U61", "ISOW7841 (4-ch isolator + 0.65 W DC-DC)", ["VCC1 5V", "GND1"], ["VISO 5V", "GNDISO"])
s.net(pw["VCC1 5V"][0], pw["VCC1 5V"][1], "+5V", "l"); s.net(pw["r:VISO 5V"][0], pw["r:VISO 5V"][1], "+5V_ISO")
a = s.ic(900, 380, 220, "U60", "ADS8688 (8-ch, 16 bit, +/-10.24 V)", ["AIN0P", "AIN0GND", "AIN1-7", "REFCAP", "AVDD 5V"], ["SCLK", "SDI", "SDO", "CS", "DVDD 3V3", "AGND"], pitch=26)
s.conn(1540, 130, "X1", "Front plug P40", ["I0+", "I0-", "U/I0 sel", "24V TX0", "I1+", "...", "I7+", "I7-", "M_ANA", "FE"], "r")
s.w((1300, 145), (820, 145), (820, a["AIN0P"][1]))
s.two("R", 820, a["AIN0P"][1] - 140, "R200", "1 k 0.1 % (series)", vertical=True, L=80) if False else None
s.dot(1200, 145)
s.two("R", 1200, 145, "R201", "250 R 0.1 % 0.25 W shunt", vertical=True, L=90); s.net(1200, 235, "M_ANA via Q200", "r"); s.net(1300, 145, "I0+ (X1-1)", "r")
s.t(1200, 290, "Q200 (switch shunt in for I mode)", 10, "middle")
s.two("TVSB", 1080, 145, "TVS200", "SMBJ15CA", vertical=True, L=80); s.net(1080, 225, "M_ANA", "l")
s.w((820, a["AIN0P"][1]), a["AIN0P"])
s.note(230, 720, [
    "ADS8688: +/-10.24 V input from single 5 V, 1 Mohm input, +/-20 V input protection (RE-06, TI datasheet).",
    "Current input: 250 R 0.1 % shunt switched in per channel (Q200: low-RON analog switch or photo-MOS), 20 mA -> 5 V.",
    "Fault: 24 V on a current input = 96 mA in 250 R = 2.3 W -> PTC 50 mA (F200) in series protects the shunt.",
    "2-wire transmitter supply per channel (AI-8 only): 24 V via 30 mA current limiter (BJT limiter, R/Q per channel).",
    "Accuracy target (PROPOSED): 0.1 % of range at 25 C, 0.3 % over temperature; calibration in Ethiopia (ETH-005).",
    "AI-16: second ADS8688 (U60B). Transmitter supply shared, one limiter per group of 8.",
    "Second source: AD4111 / AD4112 (EXTRACT only, RE-06).",
], 1000)

# =====================================================================================
# SCH-06  AQ-4 / AQ-8
s = sheet(6, "Analog output: 4 x 0-10 V, +/-10 V, 0/4-20 mA (channel 1 shown)", "LC-AQ4 / LC-AQ8", "U70 U71 U72 L70-L73 D70")
s.barrier(200, 80, 1040)
field_link(s, 230, 140, "Field side from isolated 12 V (U72, SN6505B)")
b = s.ic(230, 380, 190, "U72", "SN6505B + transformer (1:2.2)", ["VCC 5V", "GND"], ["D1/D2 -> rectifier", "+12V_ISO"])
s.net(b["VCC 5V"][0], b["VCC 5V"][1], "+5V", "l")
d = s.ic(880, 330, 230, "U70", "DAC8775 (4-ch V/I, buck-boost)", ["AVDD 12V", "SW_A", "VPOS_IN_A", "REFIN/OUT", "SPI"], ["VOUT_A", "IOUT_A", "+VSENSE_A", "-VSENSE_A", "HART_IN"], pitch=26)
s.two("L", d["SW_A"][0] - 100, d["SW_A"][1], "L70 100 uH >= 0.5 A", "", vertical=False, L=100); s.net(d["SW_A"][0] - 100, d["SW_A"][1], "+12V_ISO", "l")
s.two("C", d["VPOS_IN_A"][0] - 130, d["VPOS_IN_A"][1], "C70", "10 uF 50 V X7R", vertical=True, L=50); s.w((d["VPOS_IN_A"][0] - 130, d["VPOS_IN_A"][1]), d["VPOS_IN_A"]); s.gnd(d["VPOS_IN_A"][0] - 130, d["VPOS_IN_A"][1] + 50)
s.w(d["r:VOUT_A"], (1300, d["r:VOUT_A"][1])); s.dot(1260, d["r:VOUT_A"][1])
s.two("R", 1300, d["r:VOUT_A"][1], "R70", "15 R", vertical=False, L=70)
s.two("TVSB", 1260, d["r:VOUT_A"][1], "D70", "SMAJ36CA", vertical=True, L=70)
s.two("C", 1220, d["r:VOUT_A"][1], "C71", "1 nF", vertical=True, L=60) if False else None
s.net(1370, d["r:VOUT_A"][1], "Q0 -> X1")
s.note(230, 720, [
    "Reference values from the DAC8775 datasheet (RE-06): 100 uH per channel (never below 80 uH), 10 uF 50 V X7R,",
    "output: 36 V bidirectional TVS, 1 nF, 15 R series, ferrite bead, clamp diodes to the supply rails.",
    "Open-load (current mode) and short (voltage mode) detection per channel, reported through the field MCU.",
    "Power: DAC and buck-boost under 1 W per chip; isolated 12 V supply about 2 W for AQ-8. AQ-8 = 2 x DAC8775.",
    "Cost note: DAC8775 about 27 USD each (TI page, 2026-12-16). Alternative AD5755-1 (EXTRACT).",
    "Substitute value on CPU stop or bus loss: configurable hold-last or zero, set in field MCU.",
], 1000)

# =====================================================================================
# SCH-07  TI-8 / TI-16
s = sheet(7, "Temperature input: thermocouple / RTD (channel 1 shown)", "LC-TI8 / LC-TI16", "U80 U81 RS80 CJ80")
s.barrier(200, 80, 1040)
field_link(s, 230, 140, "Field side from ISOW7841 (as SCH-05)")
t = s.ic(900, 330, 230, "U80", "LTC2983 (20-input temperature)", ["CH1 (CJC)", "CH2-CH3 RSENSE", "CH4 TC1+", "CH5-CH20", "COM"], ["SPI", "INTERRUPT", "VREF", "VDD 5V", "GND"], pitch=26)
JT = s.conn(1540, 130, "X1", "Front plug P40", ["TC1+", "TC1-", "TC2+", "...", "RTD1 I+", "RTD1 S+", "RTD1 S-", "RTD1 I-", "COM"], "r")
s.w(JT["TC1+"], (1420, 145)); s.two("R", 1300, 145, "R80", "1 k", vertical=False, L=120)
s.w((1300, 145), (800, 145), (800, t["CH4 TC1+"][1]), t["CH4 TC1+"]); s.dot(1220, 145)
s.two("C", 1220, 145, "C80", "100 nF C0G", vertical=True, L=60); s.net(1220, 205, "COM", "r")
s.net(JT["TC1-"][0], JT["TC1-"][1], "COM", "l")
s.net(t["CH1 (CJC)"][0], t["CH1 (CJC)"][1], "CJ80", "l")
s.net(t["COM"][0], t["COM"][1], "COM", "l")
s.t(1060, 250, "TC1- is tied to COM at the plug (single-ended). R80/C80 filter on every input (datasheet circuit).", 10, "middle")
s.rect(1280, 420, 170, 50, fill="#fff4e0"); s.t(1365, 442, "CJ80: cold-junction sensor", 10, "middle"); s.t(1365, 458, "on the plug terminals (to CH1)", 10, "middle")
s.note(230, 720, [
    "LTC2983: 20 inputs, cold-junction compensation, TC and RTD linearisation in the chip (EXTRACT, RE-06).",
    "TI-16: 16 thermocouples single-ended to COM + CJC on CH1. RTD count limited by shared sense resistor: TBD.",
    "TI-8: same board with 8 TC inputs or RTDs on 4 wires (count fixed in capture).",
    "One isolated area per module: thermocouples must be insulated types (per-channel isolation not feasible).",
    "CJC sensor thermally coupled to the plug terminals; plug block under a cover against drafts.",
    "Alternative converter: ADS124S08 + own linearisation in field MCU.",
], 1000)

# =====================================================================================
# SCH-08  HSC-4
s = sheet(8, "High-speed counter: 4 x A/B/Z 24 V or RS-422 (channel 1 shown)", "LC-HSC4 / LC-HSC8", "U90 U91 U92 U93 U94")
s.barrier(200, 80, 1040)
field_link(s, 230, 140, "Field side from ISOW7841 (as SCH-05)")
h = s.ic(880, 380, 230, "U90", "STM32G474 counter MCU (field)", ["TIM1 CH1/CH2 (A/B)", "TIM1 ETR (Z)", "TIM2-TIM4, TIM8", "USART (to U21)"], ["DO_A0", "DO_B0", "..."], pitch=26)
i = s.ic(560, 380, 200, "U91", "ISO1228 parallel mode (24 V)", ["IN A", "IN B", "IN Z"], ["OUT A", "OUT B", "OUT Z"])
s.w(i["r:OUT A"], h["TIM1 CH1/CH2 (A/B)"])
q = s.ic(560, 560, 200, "U92", "AM26C32 RS-422 receiver (5 V)", ["A+/A-", "B+/B-", "Z+/Z-"], ["RA", "RB", "RZ"])
s.t(560, 690, "Input mode per channel by solder-free jumper in firmware: 24 V (U91) or RS-422 (U92), OR-ed at U90 pins.", 10)
o = s.ic(1260, 380, 190, "U93", "TPS274C65 (fast outputs)", ["IN1-4", "VS = 1L+"], ["DO_A0", "DO_B0", "DO_A1", "DO_B1"])
s.note(230, 760, [
    "ISO1228 in parallel mode with filter bypassed: 1.5 Mbps, 667 ns minimum pulse -> 200 kHz 24 V encoders (RE-06); AVCC from the 24 V encoder supply (RE-08).",
    "RS-422 path up to 1 MHz count rate (5 V encoders, line receiver, field side).",
    "STM32G474 has enough advanced timers for 4 quadrature channels; HSC-8 uses two counter MCUs (count to be confirmed).",
    "Compare outputs switch within one timer event; TPS274C65 switching delay to be measured for compare precision.",
    "Encoder supply 24 V / 5 V per channel with current limit (not drawn).",
], 1000)

# =====================================================================================
# SCH-09  DMX-4
s = sheet(9, "DMX512 / RDM: 4 isolated ports (port 1 shown)", "LC-DMX4", "U100-U103 TVS GDT")
x = s.ic(700, 300, 230, "U100", "ISO1410 + THVD2419 (or ADM2587E)", ["D", "R", "DE/RE", "VCC 3V3"], ["A", "B", "ISO GND"])
s.net(x["D"][0], x["D"][1], "USART TX (bus MCU, DMX)", "l"); s.net(x["R"][0], x["R"][1], "USART RX (RDM)", "l")
s.w(x["r:A"], (1150, x["r:A"][1])); s.w(x["r:B"], (1150, x["r:B"][1]))
s.two("TVSB", 1050, x["r:A"][1], "D110", "SM712 (A/B to ISO GND)", vertical=True, L=70); s.net(1050, x["r:A"][1] + 70, "ISO GND", "r")
s.net(1150, x["r:A"][1], "DMX1 D+ -> X1"); s.net(1150, x["r:B"][1], "DMX1 D- -> X1")
s.note(200, 620, [
    "Each port its own isolated RS-485 (2.5 kV class) and own isolated supply. Port faults do not affect other ports.",
    "Data for the 4 ports arrives on the lighting bus CAN2 (RE-02: one full DMX-4 = 24-53 % of a CAN FD bus).",
    "Bus MCU on this module: STM32G0B1 with 4 UARTs for DMX timing (break and mark-after-break by timer).",
    "Termination 120 R per port switchable by firmware; line bias per E1.11 current edition (to be bought).",
    "Surge: SM712 + series 10 R; GDT to FE optional for outdoor runs.",
], 900)

# =====================================================================================
# SCH-10  CPU real-time board and processor board blocks
s = sheet(10, "LC-CPU: HEAD-RT real-time board and HEAD-CPU processor board", "LC-CPU", "U1-U20 (block level)")
s.rect(60, 100, 760, 900, dash=True); s.t(70, 120, "HEAD-RT board (keeps control without Linux)", 13, weight="700")
s.rect(860, 100, 760, 900, dash=True); s.t(870, 120, "HEAD-CPU board (replaceable processor)", 13, weight="700")
s.ic(300, 180, 260, "U1", "STM32H563VIT7 (LQFP100, 105 C, 2 MB)", ["FDCAN1 -> CAN1 (I/O)", "FDCAN2 -> CAN2 (DMX)", "USART3 -> RS-485 (drives)", "SPI -> event FRAM", "UART/SPI -> HEAD-CPU link", "WDI -> U2"], ["ETH RMII (fit option)", "SWD", "RTC (LSE 32 kHz)", "GPIO OUT_EN request"], pitch=28)
s.ic(120, 500, 200, "U2", "TPS3430 window watchdog", ["WDI", "CWD"], ["WDO"])
s.ic(420, 500, 200, "U3", "OUT_EN driver (high-side switch)", ["WDO AND MCU"], ["OUT_EN (pin 9)"])
s.ic(120, 650, 200, "U4", "TCAN1462 x2 + split termination", ["CAN1", "CAN2"], ["bus pins 5-8"])
s.ic(420, 650, 200, "U5", "FRAM 256 kbit (event log, retain)", ["SPI"], [""])
s.ic(120, 800, 200, "U6", "24 V input: eFuse TPS2660 + TVS", ["24V in"], ["24V_SYS out (4 A)"])
s.ic(420, 800, 200, "U7", "ISO RS-485 (drives)", ["UART"], ["A/B/ISO GND"])
s.ic(1050, 180, 300, "M1", "Raspberry Pi CM5 (2 GB / 16 GB, no radio)", ["PCIe (unused)", "ETH RGMII -> switch", "USB -> service USB-C", "UART -> HEAD-RT link", "SD (removable storage)"], ["GPIO HEARTBEAT", "RUN_PG", "Fan/heat: spreader to body"], pitch=28)
s.ic(920, 520, 220, "U10", "Ethernet switch, 2 ports + RJ45", ["RGMII"], ["ETH1", "ETH2"])
s.ic(1250, 520, 220, "U11", "ATECC608C secure element", ["I2C"], [""])
s.ic(920, 680, 220, "U12", "RV-3032-C7 RTC + supercap", ["I2C"], [""])
s.ic(1250, 680, 220, "U13", "2 x isolated DMX/RDM ports", ["UART x2"], ["X2 DMX A, X3 DMX B"])
s.ic(920, 830, 220, "U14", "5 V 3 A buck for CM5", ["24V_SYS"], ["5V_CM5"])
s.note(60, 1020, [
    "Board-to-board connector carries: UART link (framed, CRC), HEARTBEAT, CM5 reset (from HEAD-RT only), 5 V, board ID.",
    "HEAD-CPU cannot reset or halt HEAD-RT. HEAD-RT stops the show if the heartbeat stops (D-001, D-002).",
], 900)

# =====================================================================================
# SCH-11  U-connector and PS module
s = sheet(11, "LC-BUS U-connector bridge and LC-PS system power module", "LC-UCON / LC-PS", "J1 J2 (U-connector), U1-U4 (PS)")
s.conn(200, 150, "J1", "2x6 socket (left module)", bus, "l")
s.conn(560, 150, "J2", "2x6 socket (right module)", bus, "r")
s.t(380, 420, "U-connector: 2-layer PCB, 2 oz copper, every pin straight through.", 11, "middle", "700")
s.t(380, 438, "24V_SYS and GND_SYS: 2 pins each, 4 A per pair, traces >= 3 mm.", 10, "middle")
s.t(380, 454, "DETECT: J1 pin 10 is the left module's DETECT_OUT -> J2 pin 10 right module's DETECT_IN.", 10, "middle")
p = s.ic(1000, 150, 230, "U1", "TPS2660 eFuse (60 V, 2.2 A x2)", ["IN 24V", "UVLO/OVP", "ILIM"], ["OUT 24V_SYS", "FLT", "IMON"])
s.ic(1000, 400, 230, "U2", "STM32G0B1 + TCAN1462 (as SCH-01)", ["CAN1"], ["ADC"])
s.ic(1000, 560, 230, "U3", "Isolated supply monitors", ["24V field A", "24V field B"], ["to ADC via ISO"])
s.ic(1000, 720, 230, "U4", "Safety relay status inputs", ["ISO1228 2 ch"], ["to MCU"])
s.note(860, 900, [
    "LC-PS feeds 24V_SYS for more than 12 modules or a second row; carries no field current.",
    "It never switches field power: safety relay contacts are wired outside (charter rule, SAF-002).",
], 700)

# =====================================================================================
if __name__ == "__main__":
    out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
    os.makedirs(out, exist_ok=True)
    for sh in SHEETS:
        with open(os.path.join(out, f"SCH-{sh.no:02d}_{sh.module.split(' ')[0].replace('/', '-')}.svg"), "w", encoding="utf8") as f:
            f.write(sh.render())
    print(len(SHEETS), "sheets", *WARN, sep="\n")
