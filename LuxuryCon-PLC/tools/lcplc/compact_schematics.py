"""LC-C24 compact controller: functional schematics, rev P1 (SVG, A3 landscape).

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
s.rect(40, 70, 1600, 960, dash=True); s.t(50, 90, "Housing 105 x 125 x 95 mm, PC/ABS V-0. Board A (IO / power) behind board B (CPU); board C at the right wall carries LC-BUS.", 12, weight="700")
s.block(70, 120, 300, 150, "Supply X10", ["C24R: 100-240 V AC -> PS1 IRM-30-24 class", "   (certified module, reinforced isolation)", "C24T: 24 V DC -> reverse + surge + eFuse", "-> +24V_INT, M (internal ground)", "-> 3V3 and 5V bucks (CSC-02 / 03)"], "#fde3e0", RED)
s.block(70, 300, 300, 120, "Sensor supply X12 L+ / M", ["24 V 0.4 A through eFuse U2", "short-circuit proof, fault to CPU"])
s.block(70, 450, 300, 150, "Digital inputs X11 (CSC-06)", ["I0.0-I0.5: 6 x ISO1211, fast, to timers", "I0.6-I1.5: 8 x ISO1211, to GPIO", "groups 1M / 2M isolated from M", "and from each other"], "#fdeee6")
s.block(70, 630, 300, 110, "Analog inputs X12 (CSC-09)", ["2 x 0-10 V / 0-20 mA, 12 bit", "not isolated: AIM = M"])
s.block(70, 770, 300, 220, "Outputs X13", ["C24R (CSC-07): 10 relays Finder 34.51 class,", "   driver TPL7407L, coil supply 24V_RLY", "   switched by OUT_EN (hardware off)", "C24T (CSC-08): Q0.0-Q0.3 fast push-pull,", "   Q0.4-Q1.1 high-side drivers on an", "   isolated field side, EN default LOW", "Contacts / field side: isolated from M"], "#fdeee6")
s.barrier(400, 440, 1000, "FIELD | LOGIC")
s.block(560, 160, 480, 420, "Board B: CPU (CSC-04 / 05)", ["U10 STM32H563VIT6, 250 MHz, 2 MB flash, 640 KB RAM", "U11 16 MB QSPI NOR (2 program slots, shows)", "U12 FRAM 256 Kbit (retain 16 KB)", "U13 ATECC608C secure element (device identity)", "U14 TPS3430 window watchdog -> OUT_EN = WDO AND RUN", "U20 KSZ8863RLLI switch -> X1 P1, X1 P2 (RJ45)", "X50 USB-C service   X51 microSD", "S1 RUN / STOP switch   LEDs via U16/U17 TLC5925", "Y1 25 MHz, Y2 32.768 kHz, C10 supercap -> VBAT", "X30 option slot (SPI, UART, I2C, 2 GPIO, 3V3, 24V)", "", "Runs: LC runtime (bytecode, 10 ms + 1 ms tasks),", "show player, LC-Link, Modbus TCP, Art-Net / sACN in,", "DMX out, LC-BUS master, web diagnostics.", "No Linux. No program runs outside the scan watchdog."], "#e7f0f8", BLU)
s.block(560, 620, 480, 150, "Ports X20 / X21 (CSC-10)", ["U60 isolated RS-485 (integrated DC-DC): Modbus RTU", "U61 isolated RS-485: DMX512-A / RDM", "SM712 TVS, termination switch, shield to FE", "each port isolated from M and from each other"], "#fdeee6")
s.block(1120, 160, 470, 200, "Board C: LC-BUS (CSC-10)", ["J40 2 x 6 header, right wall (U-connector)", "U70 TCAN1462 CAN FD, 120 R termination (CPU end)", "24V_SYS feed: eFuse U2 (C24R 0.3 A / C24T 2.2 A)", "OUT_EN, DETECT_OUT high (first in chain), FE", "-> up to 8 LC-PLC modules (LCP-DP-001)", "-> more modules with LC-PS"], "#e7f0f8", BLU)
s.block(1120, 400, 470, 170, "Ethernet", ["X1 P1 / P2: 10/100, auto-MDIX, internal switch", "LC-Link (AquaFlow, TLS), Modbus TCP,", "Art-Net / sACN in, NTP, HTTP diagnostics,", "S7-compatible DB profile (option, legal TBD)", "Magnetics 1.5 kV; Bob Smith to FE"], "#e7f0f8", BLU)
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
    "DI group -> logic, group -> group: basic (ISO1211/1228).",
    "C24T field side -> logic: basic (ISO77xx).",
    "RS-485 / DMX -> logic: basic, each port.",
    "AI: not isolated (like the 24 V sensor supply).",
    "Ethernet: 1.5 kV magnetics.",
], 470)

# =====================================================================================
# CSC-02  AC supply (C24R)
s = sheet(2, "C24R: 100-240 V AC input, AC/DC module, 24 V distribution, eFuses, relay coil supply", "LC-C24R", "X10 F1 RV1 C1 PS1 C2 D1 U1-U3 Q1 Q2")
s.barrier(660, 272, 340, "REINFORCED (INSIDE PS1)")
X = s.conn(60, 150, "X10", "5.08 mm, 3 pole, 300 V", ["L1", "N", "PE"], "l")
y_l, y_n = X["L1"][1], X["N"][1]
s.w(X["L1"], (180, y_l)); s.two("F", 180, y_l, "F1", "T 2 A 250 V, 5x20 or TR5 (time-lag)", vertical=False, L=110)
s.w((290, y_l), (560, y_l)); s.w(X["N"], (560, y_n))
s.dot(360, y_l); s.w((360, y_l), (360, y_l + 4)); s.two("VAR", 360, y_l + 4, "RV1", "S14K275 (275 V AC)", vertical=True, L=60); s.w((360, y_l + 64), (360, y_n + 40), (430, y_n + 40), (430, y_n)); s.dot(430, y_n)
s.dot(500, y_l); s.w((500, y_l), (500, y_l + 6)); s.w((488, y_l + 6), (512, y_l + 6), width=2.4); s.w((488, y_l + 13), (512, y_l + 13), width=2.4); s.w((500, y_l + 13), (500, y_n)); s.dot(500, y_n)
s.t(470, y_n + 34, "C1 100 nF X2 (opt.)", 10, weight="700")
s.w(X["PE"], (300, X["PE"][1]), (300, 330)); s.net(300, 330, "FE (rail clip, Bob Smith, shields)", "r")
p = s.ic(580, 135, 160, "PS1", "IRM-30-24 (69.5x39x24, RE-08)", ["AC/L", "AC/N"], ["+V 24V", "-V"], pitch=30)
s.w((560, y_l), p["AC/L"]); s.w((560, y_n), p["AC/N"])
s.t(580, 230, "Certified AC/DC module (IEC/UL 62368-1 class).", 10, italic=True)
s.t(580, 244, "Rating, derating at 60 degC and EMC class: RE-08.", 10, italic=True)
v = p["r:+V 24V"]
s.w(v, (1010, v[1])); s.dot(820, v[1]); s.two("CP", 820, v[1], "C2", "220 uF 35 V 105 C", vertical=True, L=60); s.gnd(820, v[1] + 60, "M")
s.dot(940, v[1]); s.two("TVS", 940, v[1], "D1", "SMBJ33A", vertical=True, L=60); s.gnd(940, v[1] + 60, "M")
s.gnd(p["r:-V"][0] + 10, p["r:-V"][1], "M"); s.w(p["r:-V"], (p["r:-V"][0] + 10, p["r:-V"][1]))
s.net(1010, v[1], "+24V_INT")
# eFuses
for i, (ref, lim, out, y) in enumerate((("U1", "ILIM 0.45 A", "X12 L+ (sensor supply)", 380), ("U2", "ILIM 0.3 A", "24V_SYS -> J40 (board C)", 560))):
    e = s.ic(820, y, 220, ref, "TPS2660 eFuse (60 V)", ["IN", "UVLO/OVP", "ILIM", "GND"], ["OUT", "FLT", "IMON"])
    s.net(e["IN"][0], e["IN"][1], "+24V_INT", "l"); s.net(e["ILIM"][0], e["ILIM"][1], lim, "l"); s.gnd(e["GND"][0] - 14, e["GND"][1], "M"); s.w(e["GND"], (e["GND"][0] - 14, e["GND"][1]))
    s.net(e["r:OUT"][0], e["r:OUT"][1], out); s.net(e["r:FLT"][0], e["r:FLT"][1], f"{ref}_FLT -> U10"); s.net(e["r:IMON"][0], e["r:IMON"][1], f"{ref}_IMON -> ADC")
# relay coil supply switched by OUT_EN
q = s.ic(1250, 700, 230, "Q1", "P-MOSFET 40 V 3 A (DMP4047 class)", ["S", "G"], ["D"])
s.net(q["S"][0], q["S"][1], "+24V_INT", "l"); s.net(q["r:D"][0], q["r:D"][1], "24V_RLY")
q2 = s.ic(1250, 840, 230, "Q2", "NPN / N-MOSFET level shifter", ["B", "E"], ["C -> Q1 G"])
s.net(q2["B"][0], q2["B"][1], "OUT_EN (CSC-04)", "l"); s.w(q2["r:C -> Q1 G"], (1530, q2["r:C -> Q1 G"][1]), (1530, 800), (1200, 800), (1200, q["G"][1]), q["G"]); s.gnd(q2["E"][0] - 14, q2["E"][1], "M"); s.w(q2["E"], (q2["E"][0] - 14, q2["E"][1]))
s.t(1250, 950, "R 10 k G-S on Q1 (off by default); D 18 V zener G-S.", 10, italic=True)
s.t(1250, 966, "OUT_EN low -> 24V_RLY off -> all relays drop (hardware).", 10, italic=True)
s.note(60, 760, [
    "Mains zone (left of the barrier): creepage / clearance for 300 V, OVC II, pollution degree 2, altitude 3,000 m:",
    "values set by the insulation review (IEC 61010-2-201); PROPOSED >= 3 mm L-N, >= 6 mm mains to SELV.",
    "F1 time-lag fuse + RV1 fitted by default: the external fuse PS1 needs is NOT VERIFIED (read the MEAN WELL manual, RE-08 R3).",
    "PS1 approvals are IEC 62368-1 / 61558 (not 61010): confirm with the certifier for a 61010-2-201 product (RE-08 R2).",
    "PE terminal bonds to FE: DIN clip spring, Ethernet Bob Smith, port shields. No mains current on FE.",
    "Budget (CALC, compact.py): electronics 4.2 W + relay coils 1.7 W + sensor 9.6 W + 24V_SYS 6 W = 21.5 W <= 23 W (IRM-30 at 60 C, RE-08)",
    "IRM-30: 69.5 x 39 x 24 mm, about 75 % output at 60 degC, 80 % efficiency at 85 V AC (RE-08). More modules: add LC-PS.",
    "C24T: X10 and PS1 are replaced by the DC input of CSC-03; U1, U2, Q1, Q2 are the same.",
], 900)

# =====================================================================================
# CSC-03  DC supply (C24T) and internal rails (both)
s = sheet(3, "24 V DC input (C24T / C60T); internal rails 5 V and 3.3 V; power-fail detection (all variants)", "LC-C24 / LC-C60 shared", "X10 D1 U4 Q3 U5 U6 U7 C3-C9")
X = s.conn(60, 150, "X10", "5.08 mm, 3 pole (C24T)", ["L+ 24V", "M", "FE"], "l")
y = X["L+ 24V"][1]
s.w(X["L+ 24V"], (200, y))
s.two("F", 200, y, "F2", "4 A fast, 1206 / 2410", vertical=False, L=90)
s.w((290, y), (340, y)); s.dot(320, y); s.two("TVS", 320, y, "D2", "SMBJ33A", vertical=True, L=60); s.gnd(320, y + 60, "M")
r = s.ic(460, 140, 200, "U4", "LM74700-Q1 ideal diode + Q3", ["IN", "GATE", "GND"], ["OUT"])
s.w((340, y), (340, r["IN"][1]), r["IN"]); s.gnd(r["GND"][0] - 14, r["GND"][1], "M"); s.w(r["GND"], (r["GND"][0] - 14, r["GND"][1]))
s.net(r["GATE"][0], r["GATE"][1], "Q3 N-MOSFET 60 V", "l") if False else None
s.w(r["r:OUT"], (800, r["r:OUT"][1])); s.dot(760, r["r:OUT"][1]); s.two("CP", 760, r["r:OUT"][1], "C3", "220 uF 35 V", vertical=True, L=60); s.gnd(760, r["r:OUT"][1] + 60, "M")
s.net(800, r["r:OUT"][1], "+24V_INT (as C24R)")
s.w(X["M"], (140, X["M"][1])); s.gnd(140, X["M"][1], "M")
s.t(460, 260, "Q3: 60 V N-MOSFET, reverse-polarity and back-feed block (LM74700 reference circuit).", 10, italic=True)
# bucks
b1 = s.ic(360, 380, 230, "U5", "LMR36015 (60 V, 1.5 A buck)", ["VIN", "EN", "GND"], ["SW", "BOOT", "FB", "PG"])
s.net(b1["VIN"][0], b1["VIN"][1], "+24V_INT", "l"); s.net(b1["EN"][0], b1["EN"][1], "UVLO 17 V divider", "l"); s.gnd(b1["GND"][0] - 14, b1["GND"][1], "M"); s.w(b1["GND"], (b1["GND"][0] - 14, b1["GND"][1]))
s.two("L", b1["r:SW"][0], b1["r:SW"][1], "L1", "15 uH 2 A", vertical=False, L=80)
s.w((b1["r:SW"][0] + 80, b1["r:SW"][1]), (b1["r:SW"][0] + 190, b1["r:SW"][1])); s.dot(b1["r:SW"][0] + 160, b1["r:SW"][1])
s.two("C", b1["r:SW"][0] + 160, b1["r:SW"][1], "C4", "3x 22 uF 10 V", vertical=True, L=60); s.gnd(b1["r:SW"][0] + 160, b1["r:SW"][1] + 60, "M")
s.net(b1["r:SW"][0] + 190, b1["r:SW"][1], "+3V3 (1.2 A budget)")
s.net(b1["r:PG"][0], b1["r:PG"][1], "PG_3V3 -> U10 NRST")
b2 = s.ic(360, 600, 230, "U6", "LMR36006 (60 V, 0.6 A buck)", ["VIN", "EN", "GND"], ["SW", "FB"])
s.net(b2["VIN"][0], b2["VIN"][1], "+24V_INT", "l"); s.gnd(b2["GND"][0] - 14, b2["GND"][1], "M"); s.w(b2["GND"], (b2["GND"][0] - 14, b2["GND"][1]))
s.net(b2["EN"][0], b2["EN"][1], "UVLO 17 V divider", "l")
s.two("L", b2["r:SW"][0], b2["r:SW"][1], "L2", "22 uH 1 A", vertical=False, L=80)
s.w((b2["r:SW"][0] + 80, b2["r:SW"][1]), (b2["r:SW"][0] + 140, b2["r:SW"][1])); s.net(b2["r:SW"][0] + 140, b2["r:SW"][1], "+5V (CAN, isolators, 0.3 A)")
# power fail
pf = s.ic(1100, 150, 230, "U7", "TLV3011 comparator + ref", ["IN+ (24V/10)", "REF 1.24 V"], ["OUT"])
s.net(pf["IN+ (24V/10)"][0], pf["IN+ (24V/10)"][1], "+24V_INT / 10", "l")
s.net(pf["r:OUT"][0], pf["r:OUT"][1], "PFAIL -> U10 EXTI")
s.t(1100, 250, "Trip at 18 V on +24V_INT (both variants).", 10, italic=True)
s.t(1100, 266, "Hold-up from C2/C3: 220 uF from 18 V to 8 V at 4 W = 8 ms", 10, italic=True)
s.t(1100, 282, "(CALC: C (V1^2 - V2^2) / 2P). Enough to close the log", 10, italic=True)
s.t(1100, 298, "entry; retained data are already in FRAM every scan.", 10, italic=True)
s.note(60, 820, [
    "C24T: X10 L+ feeds the electronics and 24V_SYS only. Output groups take their own field supply on X13 1L+ / 2L+ / M",
    "(isolated from M), so an output short cannot pull down the CPU supply.",
    "3V3 budget (CALC): U10 0.15 A, U20 switch 0.25 A, U11/U12 0.05 A, LEDs 0.1 A, option slot 0.2 A, rest 0.15 A = 0.9 A.",
    "5V budget: TCAN1462 0.07 A, isolator primaries 0.1 A, RS-485 / DMX transceivers with integrated DC-DC 2 x 0.1 A.",
    "UVLO of the bucks at 17 V so the CPU stops cleanly; PFAIL interrupt at 18 V comes first.",
    "Layout: bucks on board A near X10; 3V3 to board B through the board-to-board connector (4 power pins).",
], 1000)

# =====================================================================================
# CSC-04  CPU core
s = sheet(4, "CPU core: STM32H563, memories, clocks, RTC backup, USB-C, microSD, watchdog and OUT_EN", "LC-C24 / LC-C60 board B shared", "U10-U17 Y1 Y2 C10 X50 X51 S1 J50")
m = s.ic(620, 120, 300, "U10", "STM32H563VIT6 (LQFP100, 105 C, 2 MB)",
         ["VDD x6 / VDDA", "VBAT", "NRST", "BOOT0", "PH0/PH1 HSE 25 MHz", "PC14/PC15 LSE 32.768 kHz", "SWDIO / SWCLK / SWO", "USB_DP / USB_DM", "SDMMC1 (4 bit)", "OCTOSPI1 (quad)", "SPI1 (FRAM)", "I2C1", "PFAIL (EXTI)", "RUN/STOP (S1)"],
         ["ETH RMII (9)", "FDCAN1 -> LC-BUS", "FDCAN2 -> option slot", "USART2 -> RS-485", "USART3 -> DMX", "GPIO/EXTI -> DI I0.6-I1.5", "TIM1/2/3/4/5/8 -> fast DI", "TIM15/16/17 -> fast DQ (C24T)", "GPIO x10 -> DQ / relays", "ADC1 x2 -> AI, x3 IMON", "SPI3 -> LEDs, option slot", "WDI -> U14", "RUN_OK -> U15", "VSS"], pitch=26)
s.net(m["VDD x6 / VDDA"][0], m["VDD x6 / VDDA"][1], "+3V3 (100 nF each + 4.7 uF, ferrite on VDDA)", "l")
s.net(m["NRST"][0], m["NRST"][1], "NRST (PG_3V3, 100 nF, J50)", "l"); s.net(m["BOOT0"][0], m["BOOT0"][1], "10 k to GND", "l")
s.net(m["PH0/PH1 HSE 25 MHz"][0], m["PH0/PH1 HSE 25 MHz"][1], "Y1 25 MHz 20 ppm, 2 x 12 pF", "l")
s.net(m["PC14/PC15 LSE 32.768 kHz"][0], m["PC14/PC15 LSE 32.768 kHz"][1], "Y2 32.768 kHz, low ESR (RTC)", "l")
s.net(m["SWDIO / SWCLK / SWO"][0], m["SWDIO / SWCLK / SWO"][1], "J50 TC2030 (closed on sold units)", "l")
s.net(m["USB_DP / USB_DM"][0], m["USB_DP / USB_DM"][1], "X50 USB-C via TPD2E2U06 ESD", "l")
s.net(m["SDMMC1 (4 bit)"][0], m["SDMMC1 (4 bit)"][1], "X51 microSD (card detect, 47 k pull-ups)", "l")
s.net(m["OCTOSPI1 (quad)"][0], m["OCTOSPI1 (quad)"][1], "U11 W25Q128JV 16 MB QSPI", "l")
s.net(m["SPI1 (FRAM)"][0], m["SPI1 (FRAM)"][1], "U12 FM25V02A FRAM 256 Kbit", "l")
s.net(m["I2C1"][0], m["I2C1"][1], "U13 ATECC608C + option ID", "l")
s.net(m["PFAIL (EXTI)"][0], m["PFAIL (EXTI)"][1], "PFAIL (CSC-03)", "l")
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
g = s.ic(1280, 280, 200, "U15", "74LVC1G08 AND", ["A = WDO", "B = RUN_OK"], ["Y = OUT_EN"])
s.w(wd["r:WDO"], (1520, wd["r:WDO"][1]), (1520, 260), (1250, 260), (1250, g["A = WDO"][1]), g["A = WDO"])
s.net(g["B = RUN_OK"][0] - 10, g["B = RUN_OK"][1], "RUN_OK (U10, low in STOP)", "l") if False else s.net(g["B = RUN_OK"][0], g["B = RUN_OK"][1], "RUN_OK (U10)", "l")
s.net(g["r:Y = OUT_EN"][0], g["r:Y = OUT_EN"][1], "OUT_EN")
s.t(1280, 380, "OUT_EN goes to: Q2 (relay coil supply, CSC-02),", 10)
s.t(1280, 394, "ISO7710F EN (C24T field side, CSC-08),", 10)
s.t(1280, 408, "J40 pin 9 (every expansion module), X30 option slot.", 10)
s.t(1280, 422, "10 k pull-down on OUT_EN: open = all outputs off.", 10, weight="700")
# LEDs
l = s.ic(1280, 480, 200, "U16/U17", "TLC5925 x2 (16-ch LED sinks)", ["SDI/CLK/LE", "OE"], ["OUT0-15 x2"])
s.net(l["SDI/CLK/LE"][0], l["SDI/CLK/LE"][1], "SPI3", "l"); s.net(l["r:OUT0-15 x2"][0], l["r:OUT0-15 x2"][1], "32 LEDs (light pipes)")
s.t(1280, 560, "LEDs: RUN g, STOP y, ERROR r, MAINT y, SHOW b, BUS g/r,", 10)
s.t(1280, 574, "14 DI, 10 DQ, AI fault: 32 channels on two drivers.", 10)
s.note(60, 860, [
    "Memory use (PROPOSED): internal flash 2 MB = bootloader 128 KB + firmware A/B 2 x 896 KB. RAM 640 KB = program 256 KB + data 128 KB + system.",
    "QSPI 16 MB: 2 program packages (active + previous) and 12 MB show store. FRAM 32 KB (FM25V02A): retain 16 KB + settings; event log in QSPI flash.",
    "Boot: ST secure boot with the firmware signature checked against a key in U10 (TrustZone, option bytes locked in production).",
    "Timers (CSC-06, CSC-08): TIM2/3/4/5 are encoder-capable (data sheet, RE-08), other fast-input timers to confirm; TIM15/16/17 for 4 pulse outputs. Final pin plan in CAD (STM32CubeMX).",
    "USB-C: device mode only, 5.1 k CC pull-downs; VBUS not used to power the CPU (service only, no program runs from USB power).",
    "Board-to-board to board A: 2 x 2 x 20 pins 1.27 mm (Samtec FTSH / CLP class), 4 power pins 3V3, 2 x 5V, 6 GND.",
], 1100)

# =====================================================================================
# CSC-05  Ethernet
s = sheet(5, "Ethernet: 3-port switch KSZ8863RLLI (industrial temp.), two RJ45 with magnetics, LEDs, EMC", "LC-C24 / LC-C60 board B shared", "U20 Y20 X1 (P1, P2) R/C Bob Smith")
e = s.ic(560, 140, 300, "U20", "KSZ8863RLLI (3-port 10/100 switch, 2 PHY, -40-85 C)",
         ["RMII TXD0/1, TX_EN", "RMII RXD0/1, CRS_DV", "REFCLK 50 MHz out", "MDC / MDIO (SMI)", "RST_N", "X1/X2 25 MHz", "VDD 3V3 (A/IO)", "GND"],
         ["P1 TX+/TX-", "P1 RX+/RX-", "P2 TX+/TX-", "P2 RX+/RX-", "P1 LED link/act", "P2 LED link/act", "ISET 3.01 k 1 %"], pitch=30)
for nm, lab in (("RMII TXD0/1, TX_EN", "U10 ETH RMII TX"), ("RMII RXD0/1, CRS_DV", "U10 ETH RMII RX"), ("REFCLK 50 MHz out", "U10 ETH_REF_CLK"), ("MDC / MDIO (SMI)", "U10 MDC/MDIO"), ("RST_N", "U10 GPIO, 10 k + 100 nF"), ("X1/X2 25 MHz", "Y20 25 MHz 50 ppm"), ("VDD 3V3 (A/IO)", "+3V3 (ferrite to analog)")):
    s.net(e[nm][0], e[nm][1], lab, "l")
s.gnd(e["GND"][0] - 14, e["GND"][1]); s.w(e["GND"], (e["GND"][0] - 14, e["GND"][1]))
for i, port in enumerate(("P1", "P2")):
    y0 = 140 + i * 300
    j = s.ic(1180, y0, 250, f"X1 {port}", "RJ45 with magnetics + LEDs (HR911105A class)", ["TD+/TD-", "RD+/RD-", "CT (centre taps)", "LED A / K"], ["Shield"], pitch=34)
    xa, xb = (1080, 1110) if i == 0 else (980, 1010)
    s.w(e[f"r:{port} TX+/TX-"], (xa, e[f"r:{port} TX+/TX-"][1]), (xa, j["TD+/TD-"][1]), j["TD+/TD-"])
    s.w(e[f"r:{port} RX+/RX-"], (xb, e[f"r:{port} RX+/RX-"][1]), (xb, j["RD+/RD-"][1]), j["RD+/RD-"])
    s.net(j["CT (centre taps)"][0], j["CT (centre taps)"][1], "Bob Smith -> FE", "l")
    s.net(j["r:Shield"][0], j["r:Shield"][1], "FE (1 M || 4.7 nF 2 kV)")
s.note(60, 760, [
    "Two ports with a switch: fountains are wired as a line (pump house -> controller -> next controller) without an extra switch.",
    "U20 port 3 (RMII) to U10; U20 provides the 50 MHz RMII reference clock (check strap options in the data sheet).",
    "Magnetics integrated in the RJ45 (1.5 kV isolation); PHY side termination per the KSZ8863 reference design.",
    "Strap pins: RMII clock mode, MDI/MDIX auto, LED mode, defined by resistors (list in capture).",
    "Optional: IEEE 1588 time stamps are in the STM32 MAC: show synchronisation between controllers (firmware, later).",
    "KSZ8863RLLI: 33-week lead time, single source (RE-08): order early; evaluate LAN9303I as a second footprint (NOT VERIFIED).",
    "Layout: 100 R differential pairs, no plane split under pairs, RJ45 at the front edge of board B.",
], 1000)

# =====================================================================================
# CSC-06  Digital inputs
s = sheet(6, "Digital inputs: 14 x ISO1211; I0.0-I0.5 fast to timers, I0.6-I1.5 to GPIO, IEC 61131-2 type 1/3", "LC-C24 board A", "U30-U43 R300-R341 TVS3/TVS4")
s.barrier(590, 292, 345, ""); s.t(1000, 90, "ISOLATION INSIDE U30-U43 (basic): field side left of each IC, logic side right", 11, "middle", "700", RED)
J = s.conn(60, 130, "X11", "3.5 mm, 2 x 8 pole", C.TERMINALS["X11"]["R"], "l")
y0 = J["I0.0"][1]
s.w(J["I0.0"], (200, y0)); s.two("R", 200, y0, "R300", "RTHR per ISO1211 table (type 1/3), MELF", vertical=False, L=130)
s.w((330, y0), (440, y0))
u = s.ic(460, 130, 260, "U30", "ISO1211 (1-ch isolated 24 V input)", ["IN", "FGND", "SENSE"], ["VCC1 3V3", "OUT", "EN", "GND1"], pitch=32)
s.w((440, y0), (440, u["IN"][1]), u["IN"])
s.two("R", 360, u["SENSE"][1], "R301", "RSENSE 562 R class (sets current)", vertical=False, L=0.1) if False else None
s.net(u["SENSE"][0], u["SENSE"][1], "RSENSE to 1M (data sheet)", "l")
s.net(u["FGND"][0], u["FGND"][1], "1M", "l")
s.net(u["r:OUT"][0], u["r:OUT"][1], "DI0 -> U10 TIM2_CH1 (counter)")
s.net(u["r:VCC1 3V3"][0], u["r:VCC1 3V3"][1], "+3V3 (100 nF)"); s.net(u["r:EN"][0], u["r:EN"][1], "+3V3")
s.gnd(u["r:GND1"][0] + 10, u["r:GND1"][1]); s.w(u["r:GND1"], (u["r:GND1"][0] + 10, u["r:GND1"][1]))
s.t(60, 760, "U31-U35 same for I0.1-I0.5 -> TIM2_CH2, TIM3_CH1/2, TIM4_CH1/2 (A/B pairs on encoder timers TIM2/3/4/5, final pins in CubeMX).", 10)
s.t(60, 776, "Sink or source wiring: per ISO1211 data sheet (RE-08). No input capacitor: filtering is digital in U10 (0.2-12.8 ms or off for counters).", 10)
y1 = J["I0.6"][1]
u2 = s.ic(460, 400, 260, "U36", "ISO1211 (same circuit as U30)", ["IN", "FGND", "SENSE"], ["VCC1 3V3", "OUT", "EN", "GND1"], pitch=32)
s.w(J["I0.6"], (240, y1), (240, u2["IN"][1])); s.two("R", 240, u2["IN"][1], "R312", "RTHR (as R300), MELF", vertical=False, L=120); s.w((360, u2["IN"][1]), u2["IN"])
s.net(u2["SENSE"][0], u2["SENSE"][1], "RSENSE to 2M", "l"); s.net(u2["FGND"][0], u2["FGND"][1], "2M", "l")
s.net(u2["r:OUT"][0], u2["r:OUT"][1], "DI6 -> U10 GPIO (EXTI)"); s.net(u2["r:VCC1 3V3"][0], u2["r:VCC1 3V3"][1], "+3V3 (100 nF)"); s.net(u2["r:EN"][0], u2["r:EN"][1], "+3V3")
s.gnd(u2["r:GND1"][0] + 10, u2["r:GND1"][1]); s.w(u2["r:GND1"], (u2["r:GND1"][0] + 10, u2["r:GND1"][1]))
s.t(60, 792, "U37-U43 same for I0.7-I1.5 -> U10 GPIO with EXTI (any of the 14 inputs can raise an event task).", 10)
s.two("TVSB", 200, 640, "TVS3", "SMBJ33CA group 1 (1M side)", vertical=True, L=70); s.net(200, 640, "I0.0-I0.5 bus", "r"); s.net(200, 710, "1M", "r")
s.two("TVSB", 400, 640, "TVS4", "SMBJ33CA group 2 (2M side)", vertical=True, L=70); s.net(400, 640, "I0.6-I1.5 bus", "r"); s.net(400, 710, "2M", "r")
s.note(60, 800, [
    "Two isolated groups: 1M (fast, 6 inputs) and 2M (8 inputs). Groups isolated from each other and from M (basic).",
    "No isolated supply needed: ISO1211 takes its field-side power from the input current (RE-08). ISO1228 was dropped:",
    "  it needs a field supply (AVCC 8.5-36 V), runs one mode for all 8 channels and had no stock until 2027-02 (RE-08).",
    "Input current about 2.2-2.9 mA, ON >= 15 V, OFF <= 5 V (IEC 61131-2 type 1/3); exact values from the resistor table.",
    "Fast inputs: 6 x 200 kHz single phase or 4 x A/B 100 kHz (TIM2/3/4/5) is the target; the ISO1211 propagation delay and the RTHR/RSENSE",
    "network set the real limit: TBD by test in EVT (RE-08 gives the data rate). Cable: shielded for > 20 kHz.",
    "ISO1211: 4 Mbps, 2500 Vrms, 2.2-2.47 mA with RSENSE 562 R (RE-08). ISO1212 (2-ch) could halve the count: NOT VERIFIED.",
    "Status LEDs are driven by the CPU (U16/U17), not by input current: no load on the sensors, LED shows the filtered state.",
], 960)

# =====================================================================================
# CSC-07  Relay outputs (C24R)
s = sheet(7, "C24R relay outputs: 10 x 2 A 250 V AC / 30 V DC, groups 4 / 4 / 2 (K1 shown)", "LC-C24R board A", "U46 U47 K1-K10 X13")
s.barrier(700, 80, 1000, "REINFORCED: RELAY COIL / CONTACT")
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
s.t(780, 486, "No contact protection on the board: RC or diode at an inductive load (wiring guide).", 10)
s.note(160, 640, [
    "Ratings (PROPOSED): 2 A per contact (resistive, 250 V AC / 30 V DC), 8 A per common, 1 Hz at rated load.",
    "The relay type is rated 6 A (RE-06); 2 A is chosen for heat and contact life in the closed housing.",
    "Heat: coils 10 x 0.17 W = 1.7 W, contacts 10 x 2 A x 2 A x 20 mOhm = 0.8 W (ASSUMPTION; RE-08 data).",
    "Coil supply 24V_RLY is switched off by OUT_EN (CSC-02): watchdog or STOP drops every relay in hardware.",
    "Creepage: >= 8 mm contact nets to logic (relay pin pitch), slot under each relay; 3 mm + slot between groups.",
    "Relays in one row of 10 along the bottom edge, contacts towards X13 (placement plan PCB-C24R-A).",
    "Pumps and large valves: relay drives a contactor coil or a pump starter, never the pump directly.",
    "Contact wear and load data in the manual: life at 2 A resistive from the relay data sheet (RE-08).",
], 1000)

# =====================================================================================
# CSC-08  Transistor outputs (C24T)
s = sheet(8, "C24T outputs: Q0.0-Q0.3 fast push-pull, Q0.4-Q1.1 high-side with diagnostics, isolated field side", "LC-C24T board A", "U50-U56 Q50-Q57 X13")
s.barrier(600, 230, 410, ""); s.barrier(600, 500, 575, ""); s.barrier(600, 640, 900, ""); s.t(600, 80, "ISOLATION INSIDE U50, U51, U52 (logic left, field right)", 11, "middle", "700", RED)
iso = s.ic(490, 150, 220, "U50", "ISO7741 (4-ch, 100 Mbps)", ["A1-A4 <- TIM15/16/17", "VCC1 3V3"], ["B1-B4 -> PP0-PP3", "VCC2 5V_F"])
s.net(iso["A1-A4 <- TIM15/16/17"][0], iso["A1-A4 <- TIM15/16/17"][1], "PTO0-3 (U10)", "l")
pp = s.ic(800, 140, 260, "U53/U54", "UCC27524 dual gate driver x2", ["INA/INB <- PP0-3", "VDD 12V_F"], ["OUTA/B -> Q50-Q57"])
s.w(iso["r:B1-B4 -> PP0-PP3"], (pp["INA/INB <- PP0-3"][0], pp["INA/INB <- PP0-3"][1]))
s.block(1150, 120, 300, 140, "Q50-Q57 push-pull x4", ["High side: P-MOSFET 40 V (level shift)", "Low side: N-MOSFET 40 V", "Sense R 0.1 R + comparator -> FAULT", "Output 0.5 A, 100 kHz, 1L+ supply", "Final topology: TBD in phase B"])
s.w(pp["r:OUTA/B -> Q50-Q57"], (1150, pp["r:OUTA/B -> Q50-Q57"][1]))
s.arrow(1450, 190, 1530, 190, "Q0.0-Q0.3")
iso2 = s.ic(490, 420, 220, "U51", "ISO7741 (SPI to field side)", ["SCLK/MOSI/CS <- SPI2", "MISO -> SPI2"], ["B side -> U55/U56 SPI"])
iso3 = s.ic(490, 580, 220, "U52", "ISO7710F (default LOW)", ["A <- OUT_EN"], ["B -> EN_F"])
hs = s.ic(800, 400, 280, "U55", "TPS274C65 (4-ch high-side, SPI)", ["SPI", "EN <- EN_F", "VS <- 2L+", "GND <- M"], ["OUT1-4 -> Q0.4-Q0.7", "current sense / fault (SPI)"], pitch=30)
hs2 = s.ic(800, 600, 280, "U56", "TPS272C45 (2-ch high-side)", ["IN1/IN2 / SPI", "EN <- EN_F", "VS <- 2L+"], ["OUT1-2 -> Q1.0-Q1.1"], pitch=30)
s.w(iso2["r:B side -> U55/U56 SPI"], (hs["SPI"][0], hs["SPI"][1]))
s.w(iso3["r:B -> EN_F"], (750, iso3["r:B -> EN_F"][1]), (750, hs["EN <- EN_F"][1]), hs["EN <- EN_F"])
s.t(1120, 470, "Freewheel per output: TVS / diode to M per the driver", 10)
s.t(1120, 486, "data sheet (inductive valve coils; same rule as D-015).", 10)
s.ic(800, 770, 260, "U57", "LMR36006 -> 5V_F, 12V_F (field)", ["VIN <- 1L+/2L+ (diode-OR)"], ["5V_F, 12V_F"])
s.note(60, 920, [
    "Field side isolated from M: own ground (X13 M), supply from 1L+/2L+. EN_F is LOW when the logic side is unpowered or OUT_EN low.",
    "Ratings (PROPOSED): Q0.0-Q0.3 0.5 A, 100 kHz; Q0.4-Q0.7 1 A; Q1.0-Q1.1 2 A (valves to 40 W); 6 A per L+ pole.",
    "TPS274C65: SPI only, no INx pins, PWM <= 1 kHz, 1.6 A per channel all-on at 85 degC (READ, RE-08). TPS272C45 interface: TBD in phase B.",
], 1000)

# =====================================================================================
# CSC-09  Analog inputs and sensor supply
s = sheet(9, "Analog inputs AI0 / AI1: 0-10 V or 0/4-20 mA, 12 bit; 24 V sensor supply out", "LC-C24 / LC-C60 board A shared", "U80 Q80 Q81 R800-R815 D80-D83 X12")
J = s.conn(60, 140, "X12", "3.5 mm, 6 pole", C.TERMINALS["X12"]["R"], "l")
y = J["AI0"][1]
s.w(J["AI0"], (180, y)); s.two("R", 180, y, "R800", "100 R 0.5 W pulse", vertical=False, L=110)
s.w((290, y), (736, y)); s.dot(330, y)
s.two("TVS", 330, y, "D80", "SMAJ15A", vertical=True, L=70); s.gnd(330, y + 70, "M")
s.dot(480, y); s.two("R", 480, y, "R801", "250 R 0.1 % (burden)", vertical=True, L=80)
q = s.ic(380, 330, 120, "Q80", "N-MOSFET (2N7002K class)", ["D", "G"], ["S"])
s.w((480, y + 80), (480, 290), (346, 290), (346, q["D"][1]), q["D"])
s.net(q["G"][0], q["G"][1], "AI0_I = current", "l")
s.gnd(q["r:S"][0] + 10, q["r:S"][1], "M"); s.w(q["r:S"], (q["r:S"][0] + 10, q["r:S"][1]))
s.rect(588, y - 6, 28, 12); s.t(602, y - 16, "R802", 11, "middle", "700"); s.t(602, y + 26, "33.2 k 0.1 %", 10, "middle")
s.dot(680, y); s.two("R", 680, y, "R803", "12.1 k 0.1 %", vertical=True, L=70); s.gnd(680, y + 70, "M")
a = s.ic(760, 120, 220, "U80", "TLV9062 dual op-amp (buffer)", ["IN+A (AI0)", "IN+B (AI1)", "V+ 3V3"], ["OUTA -> ADC1_IN", "OUTB -> ADC1_IN"])
s.w((736, y), (736, a["IN+A (AI0)"][1]), a["IN+A (AI0)"])
s.t(560, 300, "BAV99 clamp to 3V3 / M after R802 (not drawn).", 10, italic=True)
s.t(560, 316, "10 V -> 2.67 V at the ADC; 20 mA x 250 R = 5 V -> 1.34 V.", 10, italic=True)
s.t(560, 332, "Over-range to 11.7 V / 23.4 mA before the ADC clips (3.3 V).", 10, italic=True)
s.t(560, 348, "AI1: same circuit (R804-R807, Q81, D81).", 10, italic=True)
s.t(560, 364, "100 R + 1 nF RC at each ADC input; 1 kHz oversampled, 50 Hz notch in software.", 10, italic=True)
# sensor supply (X12 pins 1-2)
s.w(J["L+"], (300, J["L+"][1])); s.net(300, J["L+"][1], "U1 OUT: 24 V sensor supply, eFuse 0.45 A (CSC-02)", "r")
s.net(J["M"][0], J["M"][1], "M (internal ground)")
s.note(60, 700, [
    "AI accuracy (target, CALC): 12-bit ADC = 0.025 % step; with 0.1 % resistors and calibration in the factory +/-0.5 % of full scale at 25 degC.",
    "Calibration constants per channel stored in U10 flash (OTP area) during the production test with a reference source.",
    "Current mode: the MOSFET adds Ron (< 2 R, ASSUMPTION) in series with the burden: inside the calibration; 4 mA live zero, wire break < 3.6 mA.",
    "Protection: +/-30 V continuous on the input (R800 + D80), 24 V wired by mistake does not damage the channel.",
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
s.t(1100, 306, "24V_SYS: U2 eFuse (C24R 0.3 A, C60R 0.6 A, C24T / C60T 2.2 A) -> J40.1/2.", 10)
s.t(1100, 322, "OUT_EN -> J40.9 (10 k pull-down in every module).", 10)
s.t(1100, 338, "DETECT_OUT J40.10 = high (first in chain); CAN2 pins open.", 10)
s.t(1100, 354, "FE J40.11 to the PE/FE star point.", 10)
s.t(1100, 370, "Cable to board A: 10-way 1.27 mm IDC (24V_SYS x2, GND x2,", 10)
s.t(1100, 386, "TXD, RXD, 3V3, 5V, OUT_EN, FE).", 10)
# option slot
o = s.ic(240, 640, 260, "X30", "Option slot 2 x 10, 1.27 mm (keyed)", ["3V3 (0.2 A)", "5V (0.15 A)", "GND x4", "SPI3 + CS_OB", "UART5 TX/RX/DE", "I2C1 (ID EEPROM on card)"], ["OB_IRQ", "OB_GPIO", "OUT_EN", "NRST_OB", "FDCAN2 TX/RX"], pitch=26)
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
