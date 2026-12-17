"""LC-C24 compact controller: functional schematics, rev P2 (SVG, A3 landscape).

Same drawing rules as schematics.py (LCP-DP-001): part and value level for review and CAD capture.
Pin numbers are assigned in CAD capture from the data sheets. Values from maker reference circuits
where cited (RE-06, RE-08), otherwise PROPOSED.
Run: python compact_schematics.py <out_dir>
"""
import html
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import family as F  # noqa: E402
import compact as C  # noqa: E402
import analog as AN  # noqa: E402
from schematics import Sheet, W, H, INK, WARN  # noqa: E402
WARN.clear()

SHEETS = []


class CSheet(Sheet):
    product = "LC-C24 compact controller"
    prefix = "CSC"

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
        tt(tb_x + 10, tb_y + 20, f"{self.product}  {self.module}", 15, "700")
        tt(tb_x + 10, tb_y + 38, self.title[:105], 11)
        tt(tb_x + 10, tb_y + 64, f"Sheet {self.prefix}-{self.no:02d}   Rev {C.REV}   {C.DATE}   {C.DOC_ID}", 11, "700")
        tt(tb_x + 10, tb_y + 81, "Functional schematic. Pin numbers assigned in CAD capture.", 10)
        tt(tb_x + 10, tb_y + 98, f"Covers: {self.refs}"[:80], 10)
        tt(tb_x + 460, tb_y + 64, "STATUS: PROPOSED", 12, "700", "#b23a2b")
        tt(tb_x + 460, tb_y + 81, "Not reviewed. Not for production.", 10, "400", "#b23a2b")
        tt(tb_x + 460, tb_y + 98, f"LuxuryCon {C.DOC_ID} design package", 10)
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" font-family="Arial, Helvetica, sans-serif">'
                f'{frame}{"".join(self.o)}{tb}{"".join(txt)}</svg>')

    def block(self, x, y, w, h, title, lines=(), fill="#fbfcfd", color=INK):
        self.rect(x, y, w, h, fill=fill, color=color, width=1.6)
        self.t(x + 8, y + 18, title, 12, weight="700", color=color)
        for i, s in enumerate(lines):
            self.t(x + 8, y + 36 + i * 15, s, 10)

    def arrow(self, x0, y0, x1, y1, label="", color=INK, lab_dy=-6):
        self.w((x0, y0), (x1, y1), color=color, width=1.6)
        import math
        a = math.atan2(y1 - y0, x1 - x0)
        p1 = (x1 - 10 * math.cos(a - 0.4), y1 - 10 * math.sin(a - 0.4))
        p2 = (x1 - 10 * math.cos(a + 0.4), y1 - 10 * math.sin(a + 0.4))
        self.o.append(f'<polygon points="{x1},{y1} {p1[0]:.1f},{p1[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}" fill="{color}"/>')
        if label:
            self.t((x0 + x1) / 2, (y0 + y1) / 2 + lab_dy, label, 10, "middle", color=color)


def sheet(no, title, module, refs):
    s = CSheet(no, title, module, refs)
    if "shared" in module:
        s.product = "LC-C24 / LC-C60"
    SHEETS.append(s)
    return s


RED = "#b23a2b"
BLU = "#1f4e79"

# =====================================================================================
# CSC-01  Block diagram
s = sheet(1, "Block diagram: boards A / B / C, isolation barriers, power and signal paths", "LC-C24R / LC-C24T", "Boards A, B, C (block level)")
s.rect(40, 70, 1600, 960, dash=True); s.t(50, 90, "Housing 105 x 158 x 95 mm, PC/ABS V-0. Board A (IO / power) behind board B (CPU); board C at the right wall carries LC-BUS.", 12, weight="700")
s.block(70, 120, 300, 150, "Supply X10", ["C24R: 100-240 V AC -> PS1 IRM-30-24 class", "   (certified module, reinforced isolation)", "C24T: 24 V DC -> reverse + surge + eFuse", "-> +24V_INT, M (internal ground)", "-> 3V3 and 5V bucks (CSC-03)"], "#fde3e0", RED)
s.block(70, 300, 300, 120, "Sensor supply X12 L+ / M", ["24 V through eFuse U1: 0.3 A (C24R), 0.4 A (C24T)", "short-circuit proof, fault to CPU"])
s.block(70, 450, 300, 150, "Digital inputs X11 (CSC-06)", ["I0.0-I0.5: 3 x ISO1212, fast, to timers", "I0.6-I1.5: 4 x ISO1212, to GPIO", "groups 1M / 2M isolated from M", "and from each other"], "#fdeee6")
s.block(70, 630, 300, 110, "Analog inputs X12 (CSC-09)", ["2 x 0-10 V / 0-20 mA, 12 bit", "+/-30 V safe, not isolated: AIM = M"])
s.block(70, 770, 300, 220, "Outputs X13", ["C24R (CSC-07): 10 relays Finder 34.51 class,", "   driver TPL7407L, coil supply 24V_RLY", "   switched by OUT_EN (hardware off)", "C24T (CSC-08): Q0.0-Q0.3 fast push-pull,", "   Q0.4-Q1.1 high-side drivers on an", "   isolated field side, EN default LOW", "Contacts / field side: isolated from M"], "#fdeee6")
s.barrier(400, 440, 1000, "FIELD | LOGIC")
s.block(560, 160, 480, 420, "Board B: CPU (CSC-04 / 05)", ["U10 STM32H563ZIT6 (LQFP144), 250 MHz, 2 MB flash", "U11 16 MB QSPI NOR (2 program slots, shows)", "U12 FRAM 256 Kbit (retain 16 KB)", "U13 ATECC608C secure element (device identity)", "U14 TPS3430, U15: OUT_EN = WDO AND RUN_OK AND PFAIL_N", "U20 KSZ8863RLLI switch -> X1 P1, X1 P2 (RJ45)", "X50 USB-C service   X51 microSD", "S1 RUN / STOP switch   LEDs via U16/U17 TLC5925", "Y1 25 MHz, Y2 32.768 kHz, C10 supercap -> VBAT", "X30 option slot (SPI, UART, I2C, 2 GPIO, 3V3, 24V)", "", "Runs: LC runtime (bytecode, 10 ms + 1 ms tasks),", "show player, LC-Link, Modbus TCP, Art-Net / sACN in,", "DMX out, LC-BUS master, web diagnostics.", "No Linux. No program runs outside the scan watchdog."], "#e7f0f8", BLU)
s.block(560, 620, 480, 150, "Ports X20 / X21 (CSC-10)", ["U60 isolated RS-485 (integrated DC-DC): Modbus RTU", "U61 isolated RS-485: DMX512-A / RDM", "SM712 TVS, termination switch, shield to FE", "each port isolated from M and from each other"], "#fdeee6")
s.block(1120, 160, 470, 200, "Board C: LC-BUS (CSC-10)", ["J40 2 x 6 header, right wall (U-connector)", "U70 TCAN1462 CAN FD, 120 R termination (CPU end)", "24V_SYS: C24T 1.8 A (eFuse U2); C24R none, use LC-PS", "OUT_EN, DETECT_OUT high (first in chain), FE", "-> up to 8 LC-PLC modules (LCP-DP-001)", "-> more modules with LC-PS"], "#e7f0f8", BLU)
s.block(1120, 400, 470, 170, "Ethernet", ["X1 P1 / P2: 10/100, auto-MDIX, internal switch", "LC-Link (AquaFlow, TLS), Modbus TCP,", "Art-Net / sACN in, NTP, HTTP diagnostics,", "S7-compatible DB profile (option, legal TBD)", "Magnetics 1.5 kV; termination in the jack, to FE"], "#e7f0f8", BLU)
s.arrow(370, 195, 560, 250, "+24V_INT, 3V3, 5V")
s.arrow(370, 525, 560, 400, "DI signals (isolated)")
s.arrow(560, 470, 370, 860, "DQ commands + OUT_EN")
s.arrow(370, 685, 560, 520, "AI (ADC)")
s.arrow(1040, 260, 1120, 260, "CAN FD")
s.arrow(1040, 460, 1120, 460, "RMII")
s.arrow(800, 580, 800, 620, "UART x2")
s.note(1120, 610, [
    "Isolation (PROPOSED, values from the insulation review):",
    "Mains -> SELV: reinforced, inside the certified PS1 module.",
    "Relay coil -> contact: reinforced (relay rating, 8 mm).",
    "Relay group -> group: basic, 250 V.",
    "DI group -> logic, group -> group: basic (ISO1212).",
    "C24T field side -> logic: basic (ISO77xx).",
    "RS-485 / DMX -> logic: basic, each port.",
    "AI: not isolated (like the 24 V sensor supply).",
    "Ethernet: 1.5 kV magnetics.",
], 470)

# =====================================================================================
# CSC-02  AC supply (C24R)
s = sheet(2, "C24R: 100-240 V AC input, AC/DC module, 24 V distribution, eFuses, relay coil supply", "LC-C24R", "X10 F1 RV1 PS1 C2 D1 U1 Q1 Q2 (U2 not fitted)")
s.barrier(660, 272, 340, "REINFORCED (INSIDE PS1)")
X = s.conn(60, 150, "X10", "5.08 mm, 3 pole, 300 V", ["L1", "N", "PE"], "l")
y_l, y_n = X["L1"][1], X["N"][1]
s.w(X["L1"], (180, y_l)); s.two("F", 180, y_l, "F1", "", vertical=False, L=110); s.t(372, y_l - 6, "3.15 A time-lag, UMT 250", 10)
s.w((290, y_l), (560, y_l)); s.w(X["N"], (560, y_n))
s.dot(360, y_l); s.w((360, y_l), (360, y_l + 4)); s.two("VAR", 360, y_l + 4, "RV1", "S14K275 (275 V AC)", vertical=True, L=60); s.w((360, y_l + 64), (360, y_n + 40), (430, y_n + 40), (430, y_n)); s.dot(430, y_n)
s.w(X["PE"], (300, X["PE"][1]), (300, 330)); s.net(300, 330, "FE (rail clip, RJ45 shells, shields)", "r")
p = s.ic(580, 135, 160, "PS1", "IRM-30-24 (69.5x39x24, RE-08)", ["AC/L", "AC/N"], ["+V 24V", "-V"], pitch=30)
s.w((560, y_l), p["AC/L"]); s.w((560, y_n), p["AC/N"])
s.t(580, 230, "Certified AC/DC module (IEC/UL 62368-1 class).", 10, italic=True)
s.t(580, 244, "Use up to 2,000 m only (DP-02). Derating: calc/power_thermal.py.", 10, italic=True)
v = p["r:+V 24V"]
s.w(v, (1010, v[1])); s.dot(820, v[1]); s.two("CP", 820, v[1], "C2", "220 uF 35 V 105 C", vertical=True, L=60); s.gnd(820, v[1] + 60, "M")
s.dot(940, v[1]); s.two("TVS", 940, v[1], "D1", "SMBJ33A", vertical=True, L=60); s.gnd(940, v[1] + 60, "M")
s.gnd(p["r:-V"][0] + 10, p["r:-V"][1], "M"); s.w(p["r:-V"], (p["r:-V"][0] + 10, p["r:-V"][1]))
s.net(1010, v[1], "+24V_INT")
# eFuses
for i, (ref, lim, out, y) in enumerate((("U1", "34.0 k = 0.35 A", "X12 L+ (sensor supply 0.3 A)", 380), ("U2 (not fitted on the C24R)", "C24T 6 k = 2.0 A", "24V_SYS -> J63 (C24T only)", 560))):
    e = s.ic(820, y, 220, ref, "TPS2660 eFuse (60 V)", ["IN", "SHDN_N", "ILIM", "GND"], ["OUT", "FLT", "IMON"])
    s.net(e["SHDN_N"][0], e["SHDN_N"][1], "PFAIL_N", "l"); s.net(e["IN"][0], e["IN"][1], "+24V_INT", "l"); s.net(e["ILIM"][0], e["ILIM"][1], lim, "l"); s.gnd(e["GND"][0] - 14, e["GND"][1], "M"); s.w(e["GND"], (e["GND"][0] - 14, e["GND"][1]))
    s.net(e["r:OUT"][0], e["r:OUT"][1], out); s.net(e["r:FLT"][0], e["r:FLT"][1], f"{ref[:2]}_FLT -> U10"); s.net(e["r:IMON"][0], e["r:IMON"][1], f"{ref[:2]}_IMON -> ADC")
# relay coil supply switched by OUT_EN
q = s.ic(1250, 700, 230, "Q1", "DMP6110SSS P-MOSFET 60 V", ["S", "G"], ["D"])
s.net(q["S"][0], q["S"][1], "+24V_INT", "l"); s.net(q["r:D"][0], q["r:D"][1], "24V_RLY")
q2 = s.ic(1250, 840, 230, "Q2", "NPN / N-MOSFET level shifter", ["B", "E"], ["C -> Q1 G"])
s.net(q2["B"][0], q2["B"][1], "OUT_EN (CSC-04)", "l"); s.w(q2["r:C -> Q1 G"], (1530, q2["r:C -> Q1 G"][1]), (1530, 800), (1200, 800), (1200, q["G"][1]), q["G"]); s.gnd(q2["E"][0] - 14, q2["E"][1], "M"); s.w(q2["E"], (q2["E"][0] - 14, q2["E"][1]))
s.t(1250, 950, "R 10 k G-S on Q1 (off by default), 4.7 k in series with Q2: 16 V at the gate (limit 20 V, READ).", 10, italic=True)
s.t(1250, 966, "OUT_EN low -> 24V_RLY off -> all relays drop (hardware).", 10, italic=True)
s.note(60, 760, [
    "Mains zone (left of the barrier): creepage / clearance for 300 V, OVC III, pollution degree 2; use up to 2,000 m (DP-02):",
    "values set by the insulation review (IEC 61010-2-201); PROPOSED >= 3 mm L-N, >= 6.3 mm mains to SELV (calc/insulation.py).",
    "F1: Schurter UMT 250, breaks 200 A at 250 V AC (READ). The installer must put a breaker of 10 A or less upstream (manual). calc/fuses.py.",
    "PS1 approvals are IEC 62368-1 / 61558 (not 61010): confirm with the certifier for a 61010-2-201 product (RE-08 R2).",
    "PE terminal bonds to FE: DIN clip spring, RJ45 pin 8 and shells (termination inside the jack), port shields. No mains current on FE.",
    f"Load at rated values {C.psu_load_R():.1f} W, at the eFuse limits {C.PT.budget('LC-C24R')[2]:.1f} W (CALC, calc/power_thermal.py). PS1: 30 W to 50 C, 22.5 W at 60 C, 15 W at 70 C,",
    f"nothing above 85 C air at the module (READ, RE-10). Rated cabinet air: {C.PT.limits('LC-C24R')['amb']:.0f} C (DP-01).",
    "PFAIL_N low (24 V below 18 V) switches U1 and U2 off, so sensors and modules cannot drain the CPU hold-up. Modules on a C24R need an LC-PS.",
    "Rails and U5/U6/U7: CSC-03. C24T: X10 and PS1 are replaced by the DC input of CSC-03; U1, U2, Q1, Q2 are the same.",
], 900)

# =====================================================================================
# CSC-03  DC supply (C24T) and internal rails (both)
s = sheet(3, "24 V DC input (C24T / C60T); internal rails 5 V and 3.3 V; power-fail and CPU hold-up (all variants)", "LC-C24 / LC-C60 shared", "X10 F2 D2 D5 U4 Q3 C3 D3 D4 C11 R11 U5 U6 U7")
X = s.conn(60, 150, "X10", "5.08 mm, 3 pole (C24T)", ["L+ 24V", "M", "FE"], "l")
y = X["L+ 24V"][1]
s.w(X["L+ 24V"], (200, y))
s.two("F", 200, y, "F2", "5 A time-lag", vertical=False, L=90)
s.w((290, y), (340, y)); s.dot(320, y); s.two("TVSB", 320, y, "", "", vertical=True, L=90)
for i_, t_ in enumerate(("D2 + D5", "SMBJ33A + SMBJ26A", "back to back")):
    s.t(304, y + 42 + i_ * 14, t_, 12 if i_ == 0 else 10, "end", "700" if i_ == 0 else "400")
s.gnd(320, y + 90, "M")
r = s.ic(460, 140, 200, "U4", "LM74700-Q1 ideal diode + Q3", ["IN", "GATE", "GND"], ["OUT"])
s.w((340, y), (340, r["IN"][1]), r["IN"]); s.gnd(r["GND"][0] - 14, r["GND"][1], "M"); s.w(r["GND"], (r["GND"][0] - 14, r["GND"][1]))
s.w(r["r:OUT"], (800, r["r:OUT"][1])); s.dot(760, r["r:OUT"][1]); s.two("CP", 760, r["r:OUT"][1], "C3", "220 uF 35 V", vertical=True, L=60); s.gnd(760, r["r:OUT"][1] + 60, "M")
s.net(800, r["r:OUT"][1], "+24V_INT (as C24R)")
s.w(X["M"], (140, X["M"][1])); s.gnd(140, X["M"][1], "M")
s.t(460, 262, "Q3: N-MOSFET, 100 V. With reversed supply D5 clamps at 42 V; with C3 still", 10, italic=True)
s.t(460, 276, "at 28.8 V the stress is 71 V (CALC), inside the 75 V limit of U4 (READ).", 10, italic=True)
# CPU hold-up
s.net(90, 400, "+24V_INT", "l")
s.two("DS", 90, 400, "D3", "60 V 2 A", vertical=False, L=70); s.w((160, 400), (330, 400)); s.dot(180, 400); s.dot(290, 400)
s.two("R", 180, 400, "R11", "47 R", vertical=True, L=60); s.two("CP", 180, 460, "C11", f"{C.HU.C_FIT * 1e6:.0f} uF 35 V", vertical=True, L=60); s.gnd(180, 520, "M")
s.w((180, 460), (290, 460)); s.dot(180, 460); s.two("DS", 290, 460, "D4", "", vertical=True, L=0.1) if False else None
s.w((290, 460), (290, 400)); s.t(276, 480, "D4: C11 feeds U5 only", 10, weight="700")
s.o.append(f'<polygon points="282,444 298,444 290,430" fill="{INK}"/>'); s.w((282, 430), (298, 430), width=2.2)
b1 = s.ic(420, 380, 230, "U5", "LMR36015 (60 V, 1.5 A buck)", ["VIN", "EN", "GND"], ["SW", "BOOT", "FB", "PG"])
s.w((330, 400), (330, b1["VIN"][1]), b1["VIN"]); s.t(336, b1["VIN"][1] - 6, "VHOLD", 11, weight="700")
s.net(b1["EN"][0], b1["EN"][1], "on 17 V, off 6 V", "l"); s.gnd(b1["GND"][0] - 14, b1["GND"][1], "M"); s.w(b1["GND"], (b1["GND"][0] - 14, b1["GND"][1]))
s.two("L", b1["r:SW"][0], b1["r:SW"][1], "L1", "10 uH 4 A", vertical=False, L=80)
s.w((b1["r:SW"][0] + 80, b1["r:SW"][1]), (b1["r:SW"][0] + 190, b1["r:SW"][1])); s.dot(b1["r:SW"][0] + 160, b1["r:SW"][1])
s.two("C", b1["r:SW"][0] + 160, b1["r:SW"][1], "C4", "3x 22 uF 10 V", vertical=True, L=60); s.gnd(b1["r:SW"][0] + 160, b1["r:SW"][1] + 60, "M")
s.net(b1["r:SW"][0] + 190, b1["r:SW"][1], f"+3V3 ({C.PT.rail(C.PT.V33, 'C24') / 1000:.2f} A C24, {C.PT.rail(C.PT.V33, 'C60') / 1000:.2f} A C60)")
s.net(b1["r:PG"][0], b1["r:PG"][1], "PG_3V3 -> U10 NRST")
b2 = s.ic(420, 620, 230, "U6", "LMR36006 (60 V, 0.6 A buck)", ["VIN", "EN", "GND"], ["SW", "FB"])
s.net(b2["VIN"][0], b2["VIN"][1], "+24V_INT", "l"); s.gnd(b2["GND"][0] - 14, b2["GND"][1], "M"); s.w(b2["GND"], (b2["GND"][0] - 14, b2["GND"][1]))
s.net(b2["EN"][0], b2["EN"][1], "UVLO 17 V divider", "l")
s.two("L", b2["r:SW"][0], b2["r:SW"][1], "L2", "15 uH 1.8 A", vertical=False, L=80)
s.w((b2["r:SW"][0] + 80, b2["r:SW"][1]), (b2["r:SW"][0] + 140, b2["r:SW"][1])); s.net(b2["r:SW"][0] + 140, b2["r:SW"][1], f"+5V ({C.PT.rail(C.PT.V5, 'C24') / 1000:.2f} A C24, {C.PT.rail(C.PT.V5, 'C60') / 1000:.2f} A C60)")
# power fail
pf = s.ic(1220, 150, 230, "U7", "TLV3011 comparator + ref", ["IN+", "REF 1.242 V"], ["OUT (open drain)"])
s.net(pf["IN+"][0], pf["IN+"][1], "+24V_INT via 130 k / 9.53 k", "l")
s.net(pf["r:OUT (open drain)"][0], pf["r:OUT (open drain)"][1], "PFAIL_N")
for i, t_ in enumerate((f"Divider {C.HU.DIV:.1f} : 1, trip at 18 V (CALC). Pull-up 10 k to 3V3. Low = supply failing.",
                        "PFAIL_N low acts in hardware:",
                        "  - SHDN_N of U1 and U2: sensor supply and 24V_SYS off",
                        "  - third input of U15: OUT_EN low, 24V_RLY / EN_F off",
                        "  - EXTI of U10: closes the FRAM image and the log",
                        f"CPU runs on C11 alone for {C.HU.t_hold('C24'):.0f} ms (C24) / {C.HU.t_hold('C60'):.0f} ms (C60);",
                        f"needed about {C.HU.T_NEED:.0f} ms (calc/holdup.py; measure in EVT, T-09).")):
    s.t(1220, 254 + i * 16, t_, 10, italic=i != 1)
s.note(60, 830, [
    "C24T: X10 L+ feeds the electronics and 24V_SYS only. Output groups take their own field supply on X13 1L+ / 2L+ / M",
    "(isolated from M), so an output short cannot pull down the CPU supply.",
    "U5 is fed from VHOLD (D3 / D4), so relays, sensors, modules and U6 cannot drain C11. U5 starts at 17 V and stops at 6 V (hysteresis network, values in capture).",
    "U6 (5 V: CAN, RS-485 / DMX, LEDs, option slot) stays on +24V_INT and stops at 17 V: these functions end at power-fail.",
    "Rail loads, losses and their basis: 05_Engineering_Calcs/power_thermal.md. F2 (Schurter UMT 250, 5 A): fuses.md.",
    "Layout: bucks and C11 on board A near J61; 3V3 to board B through the board-to-board connectors J60 / J61 (4 power pins).",
], 1000)

# =====================================================================================
# CSC-04  CPU core
s = sheet(4, "CPU core: STM32H563, memories, clocks, RTC backup, USB-C, microSD, watchdog and OUT_EN", "LC-C24 / LC-C60 board B shared", "U10-U19 Y1 Y2 C10 X50 X51 S1 J50 J60 J61")
m = s.ic(620, 120, 300, "U10", "STM32H563ZIT6 (LQFP144, 85 C, 2 MB)",
         ["VDD x11 / VDDA", "VBAT", "NRST", "BOOT0", "PH0/PH1 HSE 25 MHz", "PC14/PC15 LSE 32.768 kHz", "SWDIO / SWCLK", "USB_DP / USB_DM", "SDMMC1 (4 bit)", "OCTOSPI1 (quad)", "SPI1 (FRAM)", "I2C1", "PFAIL_N (EXTI)", "RUN/STOP (S1)"],
         ["ETH RMII (9)", "FDCAN1 -> LC-BUS", "FDCAN2 -> option slot", "USART2 -> RS-485", "USART3 -> DMX", "GPIO/EXTI -> DI I0.6-I1.5 (C24)", "TIM2/3/4, 5, 8, LPTIM4 -> fast DI", "TIM1/15/16/17 -> pulse outputs", "GPIO / SPI2 -> DQ, relays", "ADC1 x4 -> AI, x2 IMON, x1 ID", "SPI4 -> LEDs, option slot", "WDI -> U14", "RUN_OK -> U15", "VSS"], pitch=26)
s.net(m["VDD x11 / VDDA"][0], m["VDD x11 / VDDA"][1], "+3V3 (100 nF each + 2 x 10 uF, ferrite on VDDA). VREF+ 3.0 V from U19 REF3030", "l")
s.net(m["NRST"][0], m["NRST"][1], "NRST (PG_3V3, 100 nF, J50)", "l"); s.net(m["BOOT0"][0], m["BOOT0"][1], "10 k to GND", "l")
s.net(m["PH0/PH1 HSE 25 MHz"][0], m["PH0/PH1 HSE 25 MHz"][1], "Y1 25 MHz 20 ppm, 2 x 12 pF", "l")
s.net(m["PC14/PC15 LSE 32.768 kHz"][0], m["PC14/PC15 LSE 32.768 kHz"][1], "Y2 32.768 kHz, low ESR (RTC)", "l")
s.net(m["SWDIO / SWCLK"][0], m["SWDIO / SWCLK"][1], "J50 TC2030 (closed on sold units)", "l")
s.net(m["USB_DP / USB_DM"][0], m["USB_DP / USB_DM"][1], "X50 USB-C via U18 TPD2E2U06 ESD", "l")
s.net(m["SDMMC1 (4 bit)"][0], m["SDMMC1 (4 bit)"][1], "X51 microSD (card detect, 47 k pull-ups)", "l")
s.net(m["OCTOSPI1 (quad)"][0], m["OCTOSPI1 (quad)"][1], "U11 W25Q128JV 16 MB QSPI", "l")
s.net(m["SPI1 (FRAM)"][0], m["SPI1 (FRAM)"][1], "U12 FM25V02A FRAM 256 Kbit", "l")
s.net(m["I2C1"][0], m["I2C1"][1], "U13 ATECC608C + option ID", "l")
s.net(m["PFAIL_N (EXTI)"][0], m["PFAIL_N (EXTI)"][1], "PFAIL_N (CSC-03)", "l")
s.net(m["RUN/STOP (S1)"][0], m["RUN/STOP (S1)"][1], "S1 slide switch, 10 k + 100 nF", "l")
# VBAT supercap
s.net(m["VBAT"][0], m["VBAT"][1], "VBAT (C10 below)", "l")
s.two("DS", 130, 600, "D10", "BAT54 (charge)", vertical=False, L=80); s.net(130, 600, "+3V3", "l")
s.two("R", 210, 600, "R10", "1 k", vertical=False, L=70); s.w((280, 600), (330, 600)); s.dot(300, 600)
s.two("CP", 300, 600, "C10", "RTC backup: 85 C supercap or ML coin cell (TBD)", vertical=True, L=60); s.gnd(300, 660)
s.net(330, 600, "VBAT")
s.t(90, 710, "C10 -> U10 VBAT (0.5 uA typ.). Days = C x dV / (I_VBAT + leakage): 1 F / 7 uA gives about 2.8 days (RE-08). Target >= 7 days.", 10, italic=True)
s.t(90, 726, "OB-BAT option board: CR2032 for years of backup.", 10, italic=True)
# watchdog and OUT_EN
wd = s.ic(1280, 120, 200, "U14", "TPS3430 window watchdog", ["WDI", "CWD (window set)", "SET0/1"], ["WDO"])
s.net(wd["WDI"][0], wd["WDI"][1], "WDI (U10)", "l")
g = s.ic(1280, 280, 200, "U15", "74LVC1G11 3-input AND", ["A = WDO", "B = RUN_OK", "C = PFAIL_N"], ["Y = OUT_EN"])
s.net(g["C = PFAIL_N"][0], g["C = PFAIL_N"][1], "PFAIL_N", "l")
s.w(wd["r:WDO"], (1520, wd["r:WDO"][1]), (1520, 260), (1250, 260), (1250, g["A = WDO"][1]), g["A = WDO"])
s.net(g["B = RUN_OK"][0] - 10, g["B = RUN_OK"][1], "RUN_OK (U10, low in STOP)", "l") if False else s.net(g["B = RUN_OK"][0], g["B = RUN_OK"][1], "RUN_OK (U10)", "l")
s.net(g["r:Y = OUT_EN"][0], g["r:Y = OUT_EN"][1], "OUT_EN")
s.t(1280, 394, "OUT_EN goes to: Q2 (relay coil supply, CSC-02),", 10)
s.t(1280, 408, "U52 -> EN_F (C24T field side, CSC-08),", 10)
s.t(1280, 422, "J40 pin 9 (every expansion module), X30 option slot.", 10)
s.t(1280, 436, "10 k pull-down on OUT_EN: open = all outputs off.", 10, weight="700")
# LEDs
l = s.ic(1280, 480, 200, "U16/U17", "TLC5925 x2 (16-ch LED sinks)", ["SDI/CLK/LE", "OE", "R-EXT 7.15 k"], ["OUT0-15 x2"])
s.net(l["OE"][0], l["OE"][1], "LPTIM1 PWM (dimming)", "l")
s.net(l["SDI/CLK/LE"][0], l["SDI/CLK/LE"][1], "SPI4", "l"); s.net(l["r:OUT0-15 x2"][0], l["r:OUT0-15 x2"][1], "32 channels")
s.t(1280, 590, "LEDs: RUN g, STOP y, ERROR r, MAINT y, SHOW b, BUS g/r,", 10)
s.t(1280, 604, "14 DI, 10 DQ, AI fault: 32 channels, 31 light pipes.", 10)
s.t(1280, 618, f"LED anodes on +5V; {C.LD.I_PK:.2f} mA peak, {C.LD.I_AVG:.2f} mA average (calc/led.py).", 10)
s.t(1280, 632, "OE pull-up: LEDs dark until U10 runs.", 10)
s.note(60, 860, [
    "Memory use (PROPOSED): internal flash 2 MB = bootloader 128 KB + firmware A/B 2 x 896 KB. RAM 640 KB = program 256 KB + data 128 KB + system.",
    "QSPI 16 MB: 2 program packages (active + previous) and 12 MB show store. FRAM 32 KB (FM25V02A): retain 16 KB + settings; event log in QSPI flash.",
    "Boot: ST secure boot with the firmware signature checked against a key in U10 (TrustZone, option bytes locked in production).",
    "Pin plan: 05_Engineering_Calcs/pinplan.md (.ioc files there), checked against ST pin data, not yet opened in CubeMX. LQFP100 has 80 I/O;",
    "  the C24 needs 106 and the C60 91, so P2 uses the LQFP144 package (DP-03).",
    "USB-C: device mode only, 5.1 k CC pull-downs; VBUS not used to power the CPU (service only, no program runs from USB power).",
    "Board-to-board to board A: 2 x 2 x 20 pins 1.27 mm (Samtec FTSH / CLP class), 4 power pins 3V3, 2 x 5V, 6 GND.",
], 1100)

# =====================================================================================
# CSC-05  Ethernet
s = sheet(5, "Ethernet: 3-port switch KSZ8863RLLI (industrial temp.), two RJ45 with magnetics, LEDs, EMC", "LC-C24 / LC-C60 board B shared", "U20 Y20 X1 (P1, P2) R/C")
e = s.ic(560, 140, 300, "U20", "KSZ8863RLLI (3-port 10/100 switch, 2 PHY, -40-85 C)",
         ["RMII TXD0/1, TX_EN", "RMII RXD0/1, CRS_DV", "REFCLK 50 MHz out", "MDC / MDIO (SMI)", "RST_N", "X1/X2 25 MHz", "VDD 3V3 (A/IO)", "GND"],
         ["P1 TX+/TX-", "P1 RX+/RX-", "P2 TX+/TX-", "P2 RX+/RX-", "P1 LED link/act", "P2 LED link/act", "ISET 11.8 k 1 %"], pitch=30)
for nm, lab in (("RMII TXD0/1, TX_EN", "U10 ETH RMII TX"), ("RMII RXD0/1, CRS_DV", "U10 ETH RMII RX"), ("REFCLK 50 MHz out", "U10 ETH_REF_CLK"), ("MDC / MDIO (SMI)", "U10 MDC/MDIO"), ("RST_N", "U10 GPIO, 10 k + 100 nF"), ("X1/X2 25 MHz", "Y20 25 MHz 50 ppm"), ("VDD 3V3 (A/IO)", "+3V3 (ferrite to analog)")):
    s.net(e[nm][0], e[nm][1], lab, "l")
s.gnd(e["GND"][0] - 14, e["GND"][1]); s.w(e["GND"], (e["GND"][0] - 14, e["GND"][1]))
for i, port in enumerate(("P1", "P2")):
    y0 = 140 + i * 300
    j = s.ic(1180, y0, 250, f"X1 {port}", "TMJD4012BENL vertical RJ45 + magnetics", ["TD+/TD-", "RD+/RD-", "CT (centre taps)", "LED A / K"], ["Shield"], pitch=34)
    xa, xb = (1080, 1110) if i == 0 else (980, 1010)
    s.w(e[f"r:{port} TX+/TX-"], (xa, e[f"r:{port} TX+/TX-"][1]), (xa, j["TD+/TD-"][1]), j["TD+/TD-"])
    s.w(e[f"r:{port} RX+/RX-"], (xb, e[f"r:{port} RX+/RX-"][1]), (xb, j["RD+/RD-"][1]), j["RD+/RD-"])
    s.net(j["CT (centre taps)"][0], j["CT (centre taps)"][1], "+3V3A, 100 nF", "l")
    s.net(j["r:Shield"][0], j["r:Shield"][1], "FE (pin 8: 1 nF 2 kV inside)")
s.note(60, 760, [
    "Two ports with a switch: fountains are wired as a line (pump house -> controller -> next controller) without an extra switch.",
    "U20 port 3 (RMII) to U10; U20 provides the 50 MHz RMII reference clock (check strap options in the data sheet).",
    "RJ45: Taoglas TMJD4012BENL, vertical, THT, 1500 VAC, -40 to 85 degC, body 16.9 x 16.15 mm, 17 mm high (READ, RE-10); PHY side termination per the KSZ8863 reference design.",
    "Strap pins: RMII clock mode, MDI/MDIX auto, LED mode, defined by resistors (list in capture).",
    "Optional: IEEE 1588 time stamps are in the STM32 MAC: show synchronisation between controllers (firmware, later).",
    "KSZ8863RLLI: 33-week lead time, single source (RE-08): order early; evaluate LAN9303I as a second footprint (NOT VERIFIED).",
    "Layout: 100 R differential pairs, no plane split under pairs, RJ45 at the front edge of board B.",
], 1000)

# =====================================================================================
# CSC-06  Digital inputs
s = sheet(6, "Digital inputs: 7 x ISO1212; I0.0-I0.5 fast to timers, I0.6-I1.5 to GPIO, IEC 61131-2 type 1/3", "LC-C24 board A", "U30-U36 R300-R327 C300-C307 D300-D302 X11")
s.barrier(610, 330, 366, ""); s.t(1000, 90, "ISOLATION INSIDE U30-U36 (basic): field side left of each IC, logic side right", 11, "middle", "700", RED)
J = s.conn(60, 130, "X11", "3.5 mm, 2 x 8 pole", C.TERMINALS["X11"]["R"], "l")


def di_pair(s, ref, yic, pin_a, pin_b, com, rth, rse, fast, out_a, out_b, cn=300):
    """One ISO1212 with both channels drawn: RTHR in series, RSENSE, surge part from input to common."""
    u = s.ic(480, yic, 260, ref, "ISO1212 (2-ch isolated 24 V input)", ["SENSE1", "IN1", "FGND1", "SENSE2", "IN2", "FGND2"], ["VCC1 3V3", "OUT1", "OUT2", "EN", "GND1"], pitch=28)
    for k, (pin, xj) in enumerate(((pin_a, 176), (pin_b, 160))):
        se, inn, fg = u[f"SENSE{k + 1}"], u[f"IN{k + 1}"], u[f"FGND{k + 1}"]
        s.w(pin, (xj, pin[1]), (xj, se[1]), (200, se[1]))
        s.two("R", 200, se[1], f"R{rth + k}", "", vertical=False, L=90); s.w((290, se[1]), se); s.dot(400, se[1])
        s.w((400, se[1]), (400, inn[1]), (410, inn[1])); s.rect(410, inn[1] - 6, 28, 12); s.w((438, inn[1]), inn); s.t(424, inn[1] + 17, f"R{rse + k}", 9, "middle", "700")
        s.net(fg[0], fg[1], com, "l")
        s.t(206, se[1] + 18, "then " + (f"TVS D300 ({k + 1} of 2) to {com}" if fast else f"CIN 10 nF C{cn + k} to {com}"), 9, italic=True)
    s.net(u["r:OUT1"][0], u["r:OUT1"][1], out_a); s.net(u["r:OUT2"][0], u["r:OUT2"][1], out_b)
    s.net(u["r:VCC1 3V3"][0], u["r:VCC1 3V3"][1], "+3V3 (100 nF)"); s.net(u["r:EN"][0], u["r:EN"][1], "+3V3")
    s.gnd(u["r:GND1"][0] + 10, u["r:GND1"][1]); s.w(u["r:GND1"], (u["r:GND1"][0] + 10, u["r:GND1"][1]))


di_pair(s, "U30", 130, J["I0.0"], J["I0.1"], "1M", 300, 302, True, "DI0 -> U10 PC6 (TIM3_CH1)", "DI1 -> U10 PC7 (TIM3_CH2)")
di_pair(s, "U33", 400, J["I0.6"], J["I0.7"], "2M", 312, 314, False, "DI6 -> U10 GPIO", "DI7 -> U10 GPIO")
s.t(1040, 130, "Timer map (checked against ST pin data, calc/pinplan.py)", 12, weight="700")
for i, r_ in enumerate((("Inputs", "A/B pair", "two single counters"), ("I0.0 / I0.1", "TIM3 CH1 + CH2", "TIM3_CH1 / TIM8_CH2"), ("I0.2 / I0.3", "TIM2 CH1 + CH2", "TIM5_CH1 / TIM2_CH2"), ("I0.4 / I0.5", "TIM4 CH1 + CH2", "TIM4_CH1 / LPTIM4_IN1"))):
    for x_, t_ in zip((1040, 1160, 1330), r_):
        s.t(x_, 152 + i * 18, t_, 11, weight="700" if i == 0 else "400")
s.t(1040, 236, "Maximum: 6 single counters or 3 A/B pairs, or a mix per pair.", 11, weight="700")
s.t(1040, 252, "(P1 said 4 A/B pairs: impossible with 6 inputs.)", 10, italic=True)
s.t(60, 700, "U31, U32: I0.2-I0.5 (group 1M, as U30). U34-U36: I1.0-I1.5 (group 2M, as U33). RTHR R300.. = 1 k MiniMELF 0.25 W (type 3), RSENSE = 562 R 1 %.", 10)
s.note(60, 730, [
    "Two isolated groups: 1M (fast, 6 inputs, 3 ICs) and 2M (8 inputs, 4 ICs), isolated from each other and from M (basic).",
    "The two channels of one IC always belong to one group. Sinking inputs for PNP sensors: the common goes to 0 V of the sensor supply.",
    "NPN sensors do NOT work with this circuit: the field ground of each channel is tied to the common (READ, Figure 8-15 / 8-16). PNP only (DP-13).",
    "No isolated supply needed: ISO1212 takes its field-side power from the input current (READ).",
    "Input current 2.25 mA typical, 2.05-2.75 mA up to 30 V with RSENSE 562 R (READ, SLLSEY7G).",
    "With RTHR 1 k: OFF up to 8.7 V, ON from 10.95 V (READ): type 3 (covers type 1).",
    "Surge: RTHR is a surge-rated MELF (MMA 0204). After it: 10 nF CIN on slow inputs, a TVS (D300-D302, two lines each) on fast inputs. Limit 500 V line to 1M / 2M (calc/inputs.py).",
    "Filtering is digital in U10 (0.2-12.8 ms, or off for counters). Counter frequency is a target until the EVT test (T-02). Above about 20 kHz: push-pull sensor and shielded cable.",
    "ISO1212DBQR had 0 in stock on 2026-12-16 (EXTRACT, RE-09). Fallback: 14 x ISO1211; then the input area must be placed again (DP-04).",
    "Status LEDs are driven by the CPU (U16/U17), not by input current: no load on the sensors, LED shows the filtered state.",
], 960)

# =====================================================================================
# CSC-07  Relay outputs (C24R)
s = sheet(7, "C24R relay outputs: 10 x 2 A 250 V AC / 24 V DC, groups 4 / 4 / 2 (K1 shown)", "LC-C24R board A", "U46 U47 K1-K10 X13")
s.barrier(700, 80, 540, "REINFORCED: RELAY COIL / CONTACT")
dr = s.ic(300, 160, 220, "U46", "TPL7407L (7-ch low-side, diodes)", ["IN1", "IN2-7", "COM", "GND"], ["OUT1", "OUT2-7"])
s.net(dr["IN1"][0], dr["IN1"][1], "DQ0 (U10 GPIO, 100 k pull-down)", "l")
s.net(dr["COM"][0], dr["COM"][1], "24V_RLY", "l"); s.gnd(dr["GND"][0] - 14, dr["GND"][1], "M"); s.w(dr["GND"], (dr["GND"][0] - 14, dr["GND"][1]))
s.t(300, 320, "U47 TPL7407L: K8-K10 (3 of 7 channels).", 10, italic=True)
k = dr["r:OUT1"]
s.w(k, (620, k[1]), (620, 250))
s.rect(580, 250, 80, 60, fill="#eef3fb"); s.t(620, 285, "K1 coil", 11, "middle", "700")
s.w((620, 310), (620, 360)); s.net(620, 360, "24V_RLY", "r")
s.t(570, 296, "Finder 34.51.7.024 class", 10, "end")
s.w((780, 260), (860, 260)); s.w((860, 260), (900, 230)); s.w((900, 260), (980, 260))
s.t(880, 216, "K1 contact (NO)", 11, "middle", "700")
s.w((780, 260), (780, 400)); s.w((980, 260), (1100, 260))
s.net(1100, 260, "Q0.0 -> X13", "r"); s.net(780, 400, "1L (common, group 1)", "r")
s.conn(1500, 140, "X13", "5.08 mm, 13 pole, 300 V", C.TERMINALS["X13"]["R"], "r")
s.t(780, 470, "K2-K4 share 1L; K5-K8 share 2L; K9-K10 share 3L. Group to group: basic, 250 V.", 10)
s.t(780, 486, "No contact protection on the board: RC snubber at AC coils, diode at every DC coil (required).", 10)
s.note(160, 640, [
    "Ratings (PROPOSED): 2 A resistive per contact (250 V AC / 24 V DC), 8 A per common, 1 Hz at rated load.",
    "Inductive: AC-15 1.3 A at 230 V AC (relay: 300 VA, READ). 24 V DC valves: 2 A only with a diode at the coil; no DC-13 value exists without one.",
    f"Heat: coils {10 * C.PT.COIL:.1f} W, contacts {10 * C.PT.CONTACT:.1f} W (CALC). 5 mm between relays as Finder asks (DP-08).",
    "Coil supply 24V_RLY is switched off by OUT_EN (CSC-02): watchdog or STOP drops every relay in hardware.",
    "Creepage: >= 8 mm contact nets to logic (relay pin pitch), slot under each relay; 3 mm + slot between groups.",
    "All 10 relays in one row, contacts towards X13 (PCB-C24R-A). Contact tracks on the two outer layers only (DP-14, calc/relay_fit.py).",
    "Pumps and large valves: relay drives a contactor coil or a pump starter, never the pump directly.",
    "Contact wear and load data in the manual: life at 2 A resistive from the relay data sheet (RE-08).",
], 1000)

# =====================================================================================
# CSC-08  Transistor outputs (C24T)
def fast_stage(s):
    """Q0.0-Q0.3: one DRV8844; the same circuit on the C24T and the C60T."""
    u = s.ic(800, 140, 260, "U53", "DRV8844 (4 half-bridges, 60 V)", ["IN1-4 <- PP0-3", "EN1-4, nSLEEP, nRESET <- EN_F", "VM <- 1L+", "LGND, VNEG, SRC <- M"], ["OUT1-4", "nFAULT -> U52"])
    s.block(1150, 120, 340, 150, "Fast outputs Q0.0-Q0.3", ["Push-pull, 0.5 A, 100 kHz target, from 1L+", "Trip at 3 A, thermal shutdown (READ)", "Dead time 90 ns, level shift inside (READ)", "EN low: outputs high-impedance", "C50: 100 uF + 4 x 100 nF at VM", "No external MOSFETs"])
    s.w(u["r:OUT1-4"], (1150, u["r:OUT1-4"][1]))
    s.arrow(1490, 190, 1540, 190, "Q0.0-Q0.3", lab_dy=-12)
    return u


s = sheet(8, "C24T outputs: Q0.0-Q0.3 fast push-pull, Q0.4-Q1.1 high-side with diagnostics, isolated field side", "LC-C24T board A", "U50-U58 D50 D90 D91 X13")
for a_, b_ in ((230, 375), (500, 528), (770, 830)):
    s.barrier(600, a_, b_, "")
s.t(600, 80, "ISOLATION INSIDE U50, U51, U52, U58 (logic left, field right)", 11, "middle", "700", RED)
iso = s.ic(490, 150, 220, "U50", "ISO7740F (4 forward, default LOW)", ["A1-A4 <- PTO0-3", "VCC1 3V3"], ["B1-B4 -> PP0-PP3", "VCC2 3V3_F"])
s.net(iso["A1-A4 <- PTO0-3"][0], iso["A1-A4 <- PTO0-3"][1], "TIM1/15/16/17 CH1 (U10)", "l")
pp = fast_stage(s)
s.w(iso["r:B1-B4 -> PP0-PP3"], (pp["IN1-4 <- PP0-3"][0], pp["IN1-4 <- PP0-3"][1]))
iso2 = s.ic(490, 420, 220, "U51", "ISO7741 (SPI, default HIGH)", ["SCLK/MOSI/CS <- SPI2", "MISO -> SPI2"], ["B side -> U55 SPI"])
iso3 = s.ic(490, 570, 220, "U52", "ISO7721F (1 + 1, default LOW)", ["A <- OUT_EN", "-> DRV_FLT_N"], ["B -> EN_F", "<- nFAULT (U53)"])
iso4 = s.ic(490, 690, 220, "U58", "ISO7741F (3 + 1, default LOW)", ["Q1.0, Q1.1, DIA_EN", "FLT <- U56"], ["B side -> U56", "EN2 <- EN_F"])
hs = s.ic(800, 400, 280, "U55", "TPS274C65 (4-ch high-side, SPI)", ["SPI", "DO_EN <- EN_F", "VS <- 2L+", "GND <- M_F (field)"], ["OUT1-4 -> Q0.4-Q0.7", "current sense / fault (SPI)"], pitch=30)
hs2 = s.ic(800, 680, 280, "U56", "TPS272C45C (2-ch high-side)", ["EN1 / EN2 / DIA_EN / FLT", "VS <- 2L+", "GND <- M_F (field)"], ["OUT1-2 -> Q1.0-Q1.1"], pitch=30)
s.w(iso2["r:B side -> U55 SPI"], (760, iso2["r:B side -> U55 SPI"][1]), (760, hs["SPI"][1]), hs["SPI"])
enf = 740
s.w(iso3["r:B -> EN_F"], (enf, iso3["r:B -> EN_F"][1])); s.dot(enf, iso3["r:B -> EN_F"][1])
s.w((enf, iso4["r:EN2 <- EN_F"][1]), (enf, pp["EN1-4, nSLEEP, nRESET <- EN_F"][1]), pp["EN1-4, nSLEEP, nRESET <- EN_F"]); s.w((enf, hs["DO_EN <- EN_F"][1]), hs["DO_EN <- EN_F"]); s.dot(enf, hs["DO_EN <- EN_F"][1])
s.w(iso4["r:EN2 <- EN_F"], (enf, iso4["r:EN2 <- EN_F"][1])); s.t(enf + 6, 560, "EN_F", 11, weight="700")
s.w(iso4["r:B side -> U56"], (770, iso4["r:B side -> U56"][1]), (770, hs2["EN1 / EN2 / DIA_EN / FLT"][1]), hs2["EN1 / EN2 / DIA_EN / FLT"])
s.t(1120, 470, "D50-D55: Schottky 60 V from each output to M.", 10)
s.t(1120, 486, "D90, D91: SMBJ33A at 1L+ and 2L+, 53.3 V clamp (READ).", 10)
s.ic(1180, 690, 260, "U57", "LMR36006 -> 3V3_F (field)", ["VIN <- 1L+/2L+ (diode-OR)"], ["3V3_F"])
s.note(60, 840, [
    "EN_F LOW switches off all ten outputs: U53 ENx / nSLEEP / nRESET, U55 DO_EN, and U58 EN2 (its outputs go high-impedance; 10 k pull-downs hold U56 off).",
    "Default states with a dead logic side: U50, U52, U58 LOW (outputs off); U51 HIGH, which keeps the SPI chip select inactive. Table: 05_Engineering_Calcs/isolator_defaults.md.",
    "U53 replaces the UCC27524 and eight MOSFETs of Stage 0: a 12 V gate driver cannot switch off a P-MOSFET at 24 V. All DRV8844 inputs have internal pull-downs (READ); EN_F has 10 k.",
    "Field side isolated from M: own ground (X13 M), supply from 1L+/2L+.",
    "Ratings (PROPOSED): Q0.0-Q0.3 0.5 A, 100 kHz (TI states data below 50 kHz: test T-04); Q0.4-Q0.7 1 A; Q1.0-Q1.1 2 A. Sum on 2L+ at most 6 A (DP-06).",
    "TPS274C65: SPI only, PWM <= 1 kHz, 1.6 A per channel all-on at 85 degC (READ). TPS272C45: EN1 / EN2 inputs, FLT, SNS, no SPI (READ, RE-10).",
], 1000)

# =====================================================================================
# CSC-09  Analog inputs and sensor supply
s = sheet(9, "Analog inputs AI0 / AI1: 0-10 V or 0/4-20 mA, 12 bit, +/-30 V continuous; 24 V sensor supply out", "LC-C24 / LC-C60 board A shared", "U80 U81 Q80-Q83 R801-R815 D80-D89 X12")
J = s.conn(60, 140, "X12", "3.5 mm, 6 pole", C.TERMINALS["X12"]["R"], "l")
y = J["AI0"][1]
s.w(J["AI0"], (736, y)); s.dot(230, y)
s.two("TVSB", 230, y, "D80", "SMAJ33CA", vertical=True, L=70); s.gnd(230, y + 70, "M")
s.rect(588, y - 6, 28, 12, fill="#fff"); s.t(602, y - 12, "R802 33.2 k 0.1 %", 10, "middle", "700")
s.dot(680, y); s.two("R", 680, y, "R803", "12.1 k 0.1 %", vertical=True, L=70); s.gnd(680, y + 70, "M")
a = s.ic(840, 120, 220, "U80", "TLV9062 dual op-amp (AI0)", ["IN+A (voltage)", "IN+B (burden)", "V+ 3V3"], ["OUTA -> ADC1 AI0_U", "OUTB -> ADC1 AI0_I"])
s.w((736, y), (736, a["IN+A (voltage)"][1]), a["IN+A (voltage)"])
# current path
s.dot(400, y); s.two("DS", 400, y, "D84", "Schottky 60 V", vertical=True, L=80)
q = s.ic(380, 330, 150, "Q80", "NTF3055L108, 60 V", ["D", "G"], ["S"])
s.w((400, y + 80), (340, y + 80), (340, q["D"][1]), q["D"])
s.net(q["G"][0], q["G"][1], "AI0_I_EN_N low = on, held at 9.1 V (D82)", "l")
xs = q["r:S"][0] + 60
s.w(q["r:S"], (xs + 120, q["r:S"][1])); s.dot(xs, q["r:S"][1])
s.two("R", xs, q["r:S"][1], "R801", "250 R 0.1 % 1 W", vertical=True, L=80); s.gnd(xs, q["r:S"][1] + 80, "M")
s.w((xs + 120, q["r:S"][1]), (xs + 120, 300), (800, 300), (800, a["IN+B (burden)"][1]), a["IN+B (burden)"]); s.t(xs + 126, 320, "10 k / 10 k divider, D88 BAV199 clamp", 10)
for i, t_ in enumerate(("How it protects itself (calc/analog.py):",
                        f"- Gate at 9.1 V: Q80 limits the loop to {AN.ILIM[0]:.0f}-{AN.ILIM[1]:.0f} mA without any firmware.",
                        "- +30 V wired to the input: about 0.7 W in Q80 and 0.3 W in R801, then off after 10 ms.",
                        "- Negative voltage: D84 blocks. D80 (33 V) conducts only on surges.",
                        "- Voltage mode: 45.3 k to M, 0.66 mA at 30 V. No part is near its limit.",
                        "AI1: same circuit (U81, Q81, D81, D83, D85, D87, D89, R805-R820).")):
    s.t(1120, 140 + i * 18, t_, 11, weight="700" if i == 0 else "400")
s.w(J["L+"], (300, J["L+"][1])); s.net(300, J["L+"][1], "U1 OUT: 24 V sensor supply, 0.3 A (R) / 0.4 A (T), CSC-02", "r")
s.net(J["M"][0], J["M"][1], "M (internal ground)")
s.note(60, 640, [
    f"Scaling (CALC): 10 V gives 2.67 V at the ADC, clip at {AN.VREF / AN.KV:.2f} V. 20 mA gives 5 V on the burden and 2.50 V at the ADC, clip at {AN.VREF / AN.KI / AN.RB * 1000:.1f} mA.",
    "Wire break below 3.6 mA. Over-range above 23 mA: firmware switches Q80 off after 10 ms and retries once a second; AI fault LED and event.",
    "Accuracy target +/-0.5 % at 25 degC, +/-1.0 % over temperature, after a two-point factory calibration (error budget: 05_Engineering_Calcs/analog.md). Constants in U10 flash.",
    "The sensor needs about 5.6 V across the input at 20 mA (P1: 5 V): check 2-wire transmitters at a low sensor supply.",
    "ADC inputs: 100 R + 1 nF RC each; 1 kHz oversampled, 50 Hz notch in software. Loop stability of Q80 with long cables: check in EVT (T-05).",
    "Not isolated: AIM is M. Sensors powered from X12 L+ share M; for remote sensors with their own supply use LC-AI8 (isolated).",
    "Fountains: AI0 water level (4-20 mA), AI1 pump pressure or VFD speed feedback (0-10 V).",
], 1100)

# =====================================================================================
# CSC-10  RS-485, DMX, LC-BUS, option slot
s = sheet(10, "Isolated RS-485 and DMX512/RDM ports; LC-BUS (board C); option slot X30", "LC-C24 / LC-C60 shared", "U60 U61 TVS6 TVS7 S2 S3 U70 J40 X30")
s.barrier(560, 80, 560, "ISOLATED PORTS")
for i, (ref, xp, port, sig) in enumerate((("U60", "X20", "RS-485", "USART2 (Modbus RTU)"), ("U61", "X21", "DMX512 / RDM", "USART3 (250 kbit/s, break)"))):
    y0 = 120 + i * 230
    u = s.ic(240, y0, 240, ref, "Isolated RS-485 + DC-DC (RE-08)", ["TXD", "RXD", "DE / RE_N", "VCC 5V"], ["A (D+)", "B (D-)", "ISO GND"], pitch=26)
    s.net(u["TXD"][0], u["TXD"][1], sig, "l"); s.net(u["VCC 5V"][0], u["VCC 5V"][1], "+5V", "l")
    s.w(u["r:A (D+)"], (700, u["r:A (D+)"][1])); s.w(u["r:B (D-)"], (720, u["r:B (D-)"][1]) )
    s.t(240, y0 + 150, f"TVS{6 + i} SM712, 120 R via switch S{2 + i}, bias 680 R", 10)
    names = C.TERMINALS[xp]["R"]
    s.conn(800, y0, xp, f"3.5 mm, 2-level plug: {port}", names, "r")
    s.w((700, u["r:A (D+)"][1]), (756, y0 + 15)); s.w((720, u["r:B (D-)"][1]), (756, y0 + 35))
# bus board
s.rect(1000, 80, 640, 470, dash=True); s.t(1010, 100, "Board C: LC-BUS (right wall)", 12, weight="700")
bus = [p[1] for p in F.BACKPLANE["pins"]]
s.conn(1540, 130, "J40", "LC-BUS 2 x 6 (right)", bus, "r")
c = s.ic(1100, 140, 200, "U70", "TCAN1462 CAN FD", ["TXD <- FDCAN1", "RXD", "VIO 3V3", "VCC 5V"], ["CANH -> J40.5", "CANL -> J40.6"])
s.t(1100, 290, "120 R split termination fixed (the CPU is one end of the bus).", 10)
s.t(1100, 306, "24V_SYS: C60R 0.25 A, C24T / C60T 1.8 A (eFuse U2) -> J40.1/2. C24R: none.", 10)
s.t(1100, 322, "OUT_EN -> J40.9 (10 k pull-down in every module).", 10)
s.t(1100, 338, "DETECT_OUT J40.10 = high (first in chain); CAN2 pins open.", 10)
s.t(1100, 354, "FE J40.11 to the PE/FE star point.", 10)
s.t(1100, 370, "J62: 10-way 1.27 mm IDC, signals only (TXD, RXD, 3V3, 5V, OUT_EN,", 10)
s.t(1100, 386, "DETECT, FE, M x3).", 10)
s.t(1100, 402, "J63: 4-way 3.0 mm power connector, AWG 20; not on the C24R.", 10, weight="700")
# option slot
o = s.ic(240, 640, 260, "X30", "Option slot 2 x 10, 1.27 mm (keyed)", ["3V3 (0.2 A)", "5V (0.15 A)", "GND x4", "SPI4 + CS_OB", "UART5 TX/RX/DE", "I2C1 (ID EEPROM on card)"], ["OB_IRQ", "OB_GPIO", "OUT_EN", "NRST_OB", "FDCAN2 TX/RX"], pitch=26)
s.note(60, 880, [
    "RS-485 and DMX: each port isolated from M and from the other (transceiver with integrated isolated supply); 500 kbit/s class.",
    "DMX: 250 kbit/s with break generation by the UART; RDM needs a half-duplex turnaround inside 176 us: done by U10 DMA (firmware).",
    "DMX connector: push-in terminals for fixed installation; XLR-5 adapter cable documented. Connector rule in ANSI E1.11 to be checked (TBD).",
    "Option boards (PROPOSED): OB-DMX, OB-485, OB-AQ2 (2 analog outputs), OB-BAT (CR2032). Each card carries an I2C ID EEPROM.",
    "Expansion: max 8 modules from the CPU (D-020). 24V_SYS load of each module from LCP-DP-001 section 8; more with LC-PS.",
], 1000)

# =====================================================================================
if __name__ == "__main__":
    out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
    os.makedirs(out, exist_ok=True)
    for sh in SHEETS:
        with open(os.path.join(out, f"CSC-{sh.no:02d}_{sh.module.split(' ')[0].replace('/', '-')}.svg"), "w", encoding="utf8") as f:
            f.write(sh.render())
    print(len(SHEETS), "sheets", *WARN, sep="\n")
