"""LC-C60 compact controller: functional schematics, rev P2 (SVG, A3 landscape).

Only the sheets that differ from the LC-C24 are drawn here (prefix CSC60). The shared blocks are the
LC-C24 sheets CSC-03 (24 V DC input and rails), CSC-04 (CPU core), CSC-05 (Ethernet), CSC-09 (analog
inputs) and CSC-10 (ports, LC-BUS, option slot): same circuit, same part numbers, same firmware.
Run: python c60_schematics.py <out_dir>
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import c60 as C  # noqa: E402
import compact_schematics as CS  # noqa: E402  (builds the LC-C24 sheets in CS.SHEETS; not written here)

CS.C = C   # title blocks show LCP-DP-003
WARN = CS.WARN
WARN.clear()
RED, BLU = CS.RED, CS.BLU
SHEETS = []
SHARED = ["CSC-03", "CSC-04", "CSC-05", "CSC-09", "CSC-10"]
PSU = C.POWER["psu"]


def sheet(no, title, module, refs):
    s = CS.CSheet(no, title, module, refs)
    s.product, s.prefix = "LC-C60 compact controller", "CSC60"
    SHEETS.append(s)
    return s


# =====================================================================================
s = sheet(1, "Block diagram: boards A / B60 / C, isolation barriers, power and signal paths", "LC-C60R / LC-C60T", "Boards A, B60, C (block level)")
s.rect(40, 70, 1600, 960, dash=True)
s.t(50, 90, "Housing 175 x 125 x 95 mm, PC/ABS V-0. Board A (IO / power, 171 x 121) behind board B60 (CPU, 171 x 66); board C at the right wall carries LC-BUS.", 12, weight="700")
s.block(70, 120, 300, 150, "Supply X10 (CSC60-02, CSC-03)", [f"C60R: 100-240 V AC -> PS1 {PSU} class", "   (certified module, reinforced isolation)", "C60T: 24 V DC -> reverse + surge + eFuse", "-> +24V_INT, M; 3V3 / 5V bucks (CSC-03)"], "#fde3e0", RED)
s.block(70, 300, 300, 120, "Sensor supply X12 L+ / M", ["24 V 0.4 A through eFuse U1", "short-circuit proof, fault to CPU"])
s.block(70, 450, 300, 160, "Digital inputs X11 / X14 (CSC60-06)", ["36 inputs in 5 isolated groups 1M-5M", "I0.0-I0.5 fast, to timers", "I0.6-I4.3 to I/O expanders U98 / U99", "18 x ISO1212 (2 ch), no field supply", "sinking inputs (PNP sensors)"], "#fdeee6")
s.block(70, 640, 300, 100, "Analog inputs X12 (CSC-09)", ["2 x 0-10 V / 0-20 mA, 12 bit", "not isolated: AIM = M"])
s.block(70, 770, 300, 220, "Outputs X13 / X15", ["C60R (CSC60-07): 24 relays Finder 34.51,", "   6 groups of 4 (1L-6L), drivers TPL7407L,", "   coil supply 24V_RLY switched by OUT_EN", "C60T (CSC60-08): Q0.0-Q0.3 fast push-pull,", "   Q0.4-Q2.7 high-side (5 x TPS274C65)", "   isolated field side, EN default LOW", "Contacts / field side isolated from M"], "#fdeee6")
s.barrier(400, 440, 1000, "FIELD | LOGIC")
s.block(560, 160, 480, 400, "Board B60: CPU (CSC-04 / 05, shared)", ["Same circuit and parts as LC-C24 board B:", "U10 STM32H563, U11 16 MB QSPI, U12 FRAM, U13 ATECC608C,", "U14 / U15: watchdog, RUN_OK, PFAIL_N -> OUT_EN, U20 switch + 2 x RJ45,", "USB-C, microSD, RUN / STOP, option slot X30.", "", "Difference: 171 mm wide; 67 LED positions (6 status, 36 DI,", "24 DQ, AI fault) driven by 5 x TLC5925 (CSC60-11).", "", "Runs the same LC runtime and show player as the C24:", "one firmware image, variant read from board A ID resistor."], "#e7f0f8", BLU)
s.block(560, 600, 480, 150, "Ports X20 / X21 (CSC-10, shared)", ["U60 isolated RS-485: Modbus RTU", "U61 isolated RS-485: DMX512-A / RDM", "Moved to the top terminal row on the C60"], "#fdeee6")
s.block(1120, 160, 470, 200, "Board C: LC-BUS (CSC-10, shared)", ["J40 2 x 6 header, right wall", "U70 TCAN1462 CAN FD", "24V_SYS feed: eFuse U2 (C60R 0.6 A / C60T 2.0 A)", "-> up to 8 LC-PLC modules (LCP-DP-001)"], "#e7f0f8", BLU)
s.block(1120, 400, 470, 150, "Ethernet (CSC-05, shared)", ["X1 P1 / P2: 10/100, internal switch", "LC-Link (AquaFlow, TLS), Modbus TCP,", "Art-Net / sACN in, NTP, HTTP diagnostics"], "#e7f0f8", BLU)
s.arrow(370, 195, 560, 250, "+24V_INT, 3V3, 5V")
s.arrow(370, 525, 560, 400, "DI signals (isolated)")
s.arrow(560, 470, 370, 860, "DQ commands + OUT_EN")
s.arrow(370, 690, 560, 520, "AI (ADC)")
s.arrow(1040, 260, 1120, 260, "CAN FD")
s.arrow(1040, 460, 1120, 460, "RMII")
s.note(1120, 600, [
    "Re-use (manufacturing): board C, the CPU circuit, the ports,",
    "the DC input and the analog front end are the same as LC-C24.",
    "Same housing family, same plugs, same test fixture adapters.",
    "Isolation as LC-C24 (LCP-DP-002 section 5):",
    "Mains -> SELV reinforced inside PS1; relay coil -> contact",
    "reinforced (8 mm); DI groups, ports, C60T field side basic.",
    "Not a safety PLC: E-stop through an external safety relay.",
], 470)

# =====================================================================================
s = sheet(2, f"C60R: 100-240 V AC input, {PSU} AC/DC module, 24 V distribution, eFuses, relay coil supply", "LC-C60R", "X10 F1 RV1 C1 PS1 C2 D1 U1 U2 Q1 Q2")
s.barrier(660, 272, 340, "REINFORCED (INSIDE PS1)")
X = s.conn(60, 150, "X10", "5.08 mm, 3 pole, 300 V", ["L1", "N", "PE"], "l")
y_l, y_n = X["L1"][1], X["N"][1]
s.w(X["L1"], (180, y_l)); s.two("F", 180, y_l, "F1", "", vertical=False, L=110); s.t(372, y_l - 6, "T 3.15 A time-lag, 250 V", 10)
s.w((290, y_l), (560, y_l)); s.w(X["N"], (560, y_n))
s.dot(360, y_l); s.w((360, y_l), (360, y_l + 4)); s.two("VAR", 360, y_l + 4, "RV1", "S14K275 (275 V AC)", vertical=True, L=60); s.w((360, y_l + 64), (360, y_n + 40), (430, y_n + 40), (430, y_n)); s.dot(430, y_n)
s.w(X["PE"], (300, X["PE"][1]), (300, 330)); s.net(300, 330, "FE (rail clip, Bob Smith, shields)", "r")
p = s.ic(580, 135, 160, "PS1", f"{PSU} (RE-09)", ["AC/L", "AC/N"], ["+V 24V", "-V"], pitch=30)
s.w((560, y_l), p["AC/L"]); s.w((560, y_n), p["AC/N"])
s.t(580, 230, "Certified AC/DC module, PCB mount.", 10, italic=True)
s.t(580, 244, "87 x 52 x 29.5 mm. Derating: calc/power_thermal.py.", 10, italic=True)
v = p["r:+V 24V"]
s.w(v, (1010, v[1])); s.dot(820, v[1]); s.two("CP", 820, v[1], "C2", "470 uF 35 V 105 C", vertical=True, L=60); s.gnd(820, v[1] + 60, "M")
s.dot(940, v[1]); s.two("TVS", 940, v[1], "D1", "SMBJ33A", vertical=True, L=60); s.gnd(940, v[1] + 60, "M")
s.gnd(p["r:-V"][0] + 10, p["r:-V"][1], "M"); s.w(p["r:-V"], (p["r:-V"][0] + 10, p["r:-V"][1]))
s.net(1010, v[1], "+24V_INT")
for ref, lim, out, y in (("U1", "ILIM 0.45 A", "X12 L+ (sensor supply)", 380), ("U2", "ILIM 0.6 A", "24V_SYS -> J40 (board C)", 560)):
    e = s.ic(820, y, 220, ref, "TPS2660 eFuse (60 V)", ["IN", "SHDN_N", "ILIM", "GND"], ["OUT", "FLT", "IMON"])
    s.net(e["SHDN_N"][0], e["SHDN_N"][1], "PFAIL_N", "l"); s.net(e["IN"][0], e["IN"][1], "+24V_INT", "l"); s.net(e["ILIM"][0], e["ILIM"][1], lim, "l"); s.gnd(e["GND"][0] - 14, e["GND"][1], "M"); s.w(e["GND"], (e["GND"][0] - 14, e["GND"][1]))
    s.net(e["r:OUT"][0], e["r:OUT"][1], out); s.net(e["r:FLT"][0], e["r:FLT"][1], f"{ref}_FLT -> U10"); s.net(e["r:IMON"][0], e["r:IMON"][1], f"{ref}_IMON -> ADC")
q = s.ic(1250, 700, 230, "Q1", "P-MOSFET 40 V 3 A (DMP4047 class)", ["S", "G"], ["D"])
s.net(q["S"][0], q["S"][1], "+24V_INT", "l"); s.net(q["r:D"][0], q["r:D"][1], "24V_RLY (24 coils)")
q2 = s.ic(1250, 840, 230, "Q2", "NPN / N-MOSFET level shifter", ["B", "E"], ["C -> Q1 G"])
s.net(q2["B"][0], q2["B"][1], "OUT_EN (CSC-04)", "l"); s.w(q2["r:C -> Q1 G"], (1530, q2["r:C -> Q1 G"][1]), (1530, 800), (1200, 800), (1200, q["G"][1]), q["G"]); s.gnd(q2["E"][0] - 14, q2["E"][1], "M"); s.w(q2["E"], (q2["E"][0] - 14, q2["E"][1]))
s.t(1250, 950, "OUT_EN low -> 24V_RLY off -> all 24 relays drop (hardware).", 10, italic=True)
s.note(60, 760, [
    "Mains zone: creepage / clearance for 300 V, OVC III, PD 2, altitude 3,000 m set by the insulation review (IEC 61010-2-201);",
    "PROPOSED >= 3 mm L-N, >= 6.3 mm mains to SELV. F1 + RV1 always fitted: the IRM fuse status is not verified (RE-09).",
    f"Load at rated values {C.psu_load_R():.1f} W, at the eFuse limits {C.PT.budget('LC-C60R')[2]:.1f} W (CALC, calc/power_thermal.py). PS1: 60 W to 50 C, 45 W at 60 C, 30 W at 70 C,",
    "nothing above 85 C air at the module (READ, RE-10). OPEN (DP-01): at 60 C cabinet air the inside is hotter than PS1 permits.",
    "PFAIL_N low (24 V below 18 V) switches U1 and U2 off. Rails, power-fail and CPU hold-up: CSC-03 (shared).",
    "C60T: X10 and PS1 replaced by the 24 V DC input of CSC-03; U1, U2 the same, U2 ILIM 2.0 A.",
], 900)

# =====================================================================================
s = sheet(6, "Digital inputs: 36 x 24 V DC in 5 isolated groups (1M-5M), IEC 61131-2 type 1/3 (4 channels shown)", "LC-C60 board A", "U300-U317 U98 U99 R300-R371 C300-C329 D300-D305 X11 X14")
s.barrier(610, 330, 366, ""); s.t(1000, 90, "ISOLATION INSIDE EACH INPUT IC (basic): field side left, logic side right", 11, "middle", "700", RED)
J = s.conn(60, 130, "X11", "3.5 mm, 2 x 9 pole", C.TERMINALS["X11"]["R"], "l")
CS.di_pair(s, "U300", 130, J["I0.0"], J["I0.1"], "1M", 300, 302, True, "DI0 -> U10 PC6 (TIM3_CH1)", "DI1 -> U10 PC7 (TIM3_CH2)")
CS.di_pair(s, "U304", 400, J["I1.0"], J["I1.1"], "2M", 316, 318, False, "DI8 -> U98 (expander)", "DI9 -> U98 (expander)")
s.ic(1040, 150, 240, "U98 / U99", "TCA9555 x2 (16-bit I2C expander)", ["P0-P15 x2 <- DI6-DI35"], ["I2C1 400 kHz", "INT_N -> EXTI"])
s.conn(1500, 130, "X14", "3.5 mm, 2 x 12 pole", C.TERMINALS["X14"]["R"], "r")
s.note(60, 700, [
    "Groups (each isolated from M and from the other groups, basic):",
    "  1M: I0.0-I0.7 (U300-U303; I0.0-I0.5 fast, timer map as CSC-06)   2M: I1.0-I1.7 (U304-U307)   3M: I2.0-I2.7 (U308-U311)",
    "  4M: I3.0-I3.7 (U312-U315)   5M: I4.0-I4.3 (U316-U317). The two channels of one IC stay in one group.",
    "I0.0-I0.5 go to timer pins. I0.6-I4.3 (30 inputs) go to two 16-bit I/O expanders U98 / U99 on I2C1, interrupt line to EXTI.",
    "  Reading both takes under 1 ms (CALC: 2 x 5 bytes of 9 bits at 400 kHz = 0.23 ms). These 30 inputs have no timer and no time stamp better than 1 ms.",
    "Surge: 10 nF per slow input, a TVS per fast input (D300-D305). P1 drew one TVS per group; that cannot protect separate inputs.",
    "Sinking inputs for PNP sensors only (common to 0 V); NPN sensors need a bridge per channel (READ, DP-13).",
    "Input current 2.25 mA typical (READ). RTHR 1 k MiniMELF 0.25 W, RSENSE 562 R 1 %. OFF up to 8.7 V, ON from 10.95 V (READ, type 3).",
    "Stock: ISO1212DBQR 0 pcs at Digi-Key on 2026-12-16. ISO1211 is the fallback with a different footprint (DP-04).",
    "Status LEDs from the CPU (CSC60-11), not from input current.",
], 1000)

# =====================================================================================
s = sheet(7, "C60R relay outputs: 24 x 2 A 250 V AC / 24 V DC, 6 groups of 4 (K1 shown)", "LC-C60R board A", "U90-U97 K1-K24 X13 X15")
s.barrier(700, 80, 540, "REINFORCED: RELAY COIL / CONTACT")
dr = s.ic(300, 160, 220, "U91", "TPL7407L (7-ch low-side, diodes)", ["IN1", "IN2-7", "COM", "GND"], ["OUT1", "OUT2-7"])
s.net(dr["IN1"][0], dr["IN1"][1], "DQ0 (74HC595 chain, 100 k pull-down)", "l")
s.net(dr["COM"][0], dr["COM"][1], "24V_RLY", "l"); s.gnd(dr["GND"][0] - 14, dr["GND"][1], "M"); s.w(dr["GND"], (dr["GND"][0] - 14, dr["GND"][1]))
s.t(300, 320, "U92-U94 TPL7407L: K8-K24 (24 of 28 channels used).", 10, italic=True)
s.t(170, 440, "Commands: U10 SPI2 -> 3 x 74HC595 U95-U97.", 10, italic=True)
s.t(170, 456, "Their OE pins are active low: /OUT_EN comes from", 10, italic=True)
s.t(170, 472, "the inverter U90 74LVC1G04 (input OUT_EN).", 10, italic=True)
k = dr["r:OUT1"]
s.w(k, (620, k[1]), (620, 250))
s.rect(580, 250, 80, 60, fill="#eef3fb"); s.t(620, 285, "K1 coil", 11, "middle", "700")
s.w((620, 310), (620, 360)); s.net(620, 360, "24V_RLY", "r")
s.t(570, 296, "Finder 34.51.7.024", 10, "end")
s.w((780, 260), (860, 260)); s.w((860, 260), (900, 230)); s.w((900, 260), (980, 260))
s.t(880, 216, "K1 contact (NO)", 11, "middle", "700")
s.w((780, 260), (780, 400)); s.w((980, 260), (1100, 260))
s.net(1100, 260, "Q0.0 -> X13", "r"); s.net(780, 400, "1L (common, group 1)", "r")
s.conn(1300, 120, "X13", "5.08 mm, 15 pole, 300 V", C.TERMINALS["X13"]["R"], "r")
s.conn(1500, 120, "X15", "5.08 mm, 15 pole, 300 V", C.TERMINALS["X15"]["R"], "r")
s.t(780, 470, "Groups: 1L Q0.0-Q0.3, 2L Q0.4-Q0.7, 3L Q1.0-Q1.3, 4L Q1.4-Q1.7, 5L Q2.0-Q2.3, 6L Q2.4-Q2.7.", 10)
s.t(780, 486, "Group to group: basic, 250 V. RC snubber at AC coils, diode at every DC coil (required).", 10)
s.note(160, 640, [
    "Ratings (PROPOSED): 2 A resistive per contact (250 V AC / 24 V DC), 8 A per common, 1 Hz at rated load.",
    "Inductive: AC-15 1.3 A at 230 V AC (relay: 300 VA, READ). 24 V DC valves: 2 A only with a diode at the coil; no DC-13 value exists without one.",
    f"Heat: coils {24 * C.PT.COIL:.1f} W, contacts {24 * C.PT.CONTACT:.1f} W (CALC). OPEN (DP-08): Finder asks for 5 mm between relays, this plan has 1.6 mm.",
    "Coil supply 24V_RLY switched off by OUT_EN (CSC60-02); OUT_EN low also disables the 74HC595 (OE high): two separate off paths.",
    "Creepage: >= 8 mm contact nets to logic, slot under each relay row; 3 mm + slot between groups.",
    "24 relays in one row along the bottom edge (pitch 6.6 mm, 158 mm), contacts towards X13 / X15 (PCB-C60R-A).",
    "Pumps and large valves: relay drives a contactor coil or a pump starter, never the pump directly.",
], 1000)

# =====================================================================================
s = sheet(8, "C60T outputs: Q0.0-Q0.3 fast push-pull, Q0.4-Q2.7 high-side (5 x TPS274C65), isolated field side", "LC-C60T board A", "U50-U59 U89 Q50-Q57 X13 X15")
s.barrier(600, 230, 410, ""); s.barrier(600, 500, 575, ""); s.barrier(600, 640, 900, "")
s.t(600, 80, "ISOLATION INSIDE U50, U51, U52 (logic left, field right)", 11, "middle", "700", RED)
iso = s.ic(490, 150, 220, "U50", "ISO7740F (4 forward, default LOW)", ["A1-A4 <- PTO0-3", "VCC1 3V3"], ["B1-B4 -> PP0-PP3", "VCC2 5V_F"])
s.net(iso["A1-A4 <- PTO0-3"][0], iso["A1-A4 <- PTO0-3"][1], "TIM1/15/16/17 CH1 (U10)", "l")
pp = s.ic(800, 140, 260, "U53/U54", "UCC27524 dual gate driver x2", ["INA/INB <- PP0-3", "ENA/ENB <- EN_F", "VDD 12V_F"], ["OUTA/B -> Q50-Q57"])
s.w(iso["r:B1-B4 -> PP0-PP3"], (pp["INA/INB <- PP0-3"][0], pp["INA/INB <- PP0-3"][1]))
s.block(1150, 120, 300, 120, "Q50-Q57 push-pull x4", ["As LC-C24T (CSC-08)", "0.5 A, 100 kHz, from 1L+", "Rule: driver output LOW = high side OFF"])
s.w(pp["r:OUTA/B -> Q50-Q57"], (1150, pp["r:OUTA/B -> Q50-Q57"][1]))
s.arrow(1450, 180, 1530, 180, "Q0.0-Q0.3")
iso2 = s.ic(490, 420, 220, "U51", "ISO7741 (SPI, default HIGH)", ["SPI2 in", "MISO out"], ["SPI to U55-59"])
iso3 = s.ic(490, 580, 220, "U52", "ISO7710F (default LOW)", ["A <- OUT_EN"], ["B -> EN_F"])
hs = s.ic(800, 400, 300, "U55-U59", "TPS274C65 x5 (4-ch high-side, SPI chain)", ["SPI", "DO_EN <- EN_F", "VS <- 1L+ / 2L+ / 3L+", "GND <- M"], ["OUT -> Q0.4-Q2.7 (20)", "current sense / fault (SPI)"], pitch=30)
s.w(iso2["r:SPI to U55-59"], (hs["SPI"][0], hs["SPI"][1]))
s.w(iso3["r:B -> EN_F"], (750, iso3["r:B -> EN_F"][1]), (750, pp["ENA/ENB <- EN_F"][1]), pp["ENA/ENB <- EN_F"]); s.w((750, hs["DO_EN <- EN_F"][1]), hs["DO_EN <- EN_F"]); s.dot(750, hs["DO_EN <- EN_F"][1])
s.ic(800, 640, 260, "U89", "LMR36006 -> 5V_F, 12V_F (field)", ["VIN <- L+ (diode-OR)"], ["5V_F, 12V_F"])
s.note(60, 860, [
    "Groups: 1L+ Q0.0-Q0.7 (push-pull Q0.0-Q0.3 + U55), 2L+ Q1.0-Q1.7 (U56, U57), 3L+ Q2.0-Q2.7 (U58, U59); common M.",
    "Ratings (PROPOSED): 0.5 A per output (as ST60), 4 A per group; Q0.0-Q0.3 up to 100 kHz. TPS274C65: SPI only, PWM <= 1 kHz,",
    "  1.6 A per channel all-on at 85 degC (READ, RE-08), so 0.5 A leaves margin for 20 outputs in the closed housing.",
    "Field side isolated from M. EN_F LOW (logic side dead or OUT_EN low) switches off all outputs: U53/U54 enable pins and DO_EN of U55-U59.",
    "U50 and U52 default LOW; U51 default HIGH keeps the chip select inactive. Freewheel per output to M (valve coils).",
], 1000)

# =====================================================================================
s = sheet(11, "Board B60 LEDs: 67 light pipes, 68 channels, 5 x TLC5925, light pipes; board-to-board to board A", "LC-C60 board B60", "U16 U17 U86-U88 LED1-LED67 J60 J61")
drv = s.ic(560, 160, 280, "U16 U17 U86-U88", "TLC5925 x5 (16-ch constant current)", ["SDI <- SPI4 MOSI", "CLK <- SPI4 SCK", "LE <- GPIO", "OE <- PWM (dimming)", f"R-EXT 7.15 k ({C.C24.LD.I_PK:.2f} mA)"], ["OUT0-15 x5 -> 80 ch", "SDO -> next"], pitch=30)
for nm, lab in (("SDI <- SPI4 MOSI", "U10 SPI4"), ("CLK <- SPI4 SCK", "U10 SPI4"), ("LE <- GPIO", "U10 GPIO"), ("OE <- PWM (dimming)", "U10 LPTIM1")):
    s.net(drv[nm][0], drv[nm][1], lab, "l")
s.block(1000, 140, 520, 200, "LED map (68 of 80 channels, 67 light pipes)", ["Status: RUN, STOP, ERROR, MAINT, SHOW, BUS green + red (7)", "DI: I0.0-I4.3 (36, green)", "DQ: Q0.0-Q2.7 (24, yellow)", "AI fault (1). Spare: 12 channels"])
s.note(60, 640, [
    "Board B60 = the LC-C24 board B circuit (CSC-04, CSC-05 shared) on a 171 mm outline: same U10, memories, Ethernet, USB-C,",
    "  microSD, RUN/STOP, option slot. Only the LED area and connector positions differ. One firmware image for C24 and C60.",
    "Board A identifies itself with an ID resistor on J60 (C24R / C24T / C60R / C60T): the firmware loads the right I/O map.",
    "J60 / J61: 2 x 20, 1.27 mm board-to-board (as LC-C24), carry SPI2 (outputs), I2C (input expanders),",
    "  timer inputs I0.0-I0.5, PTO, OUT_EN, ID, 24V_INT / 3V3 / 5V, M.",
], 1000)


if __name__ == "__main__":
    out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "03_PCB_Design", "Schematics_LC-C60"))
    os.makedirs(out, exist_ok=True)
    for sh in SHEETS:
        with open(os.path.join(out, f"CSC60-{sh.no:02d}_{sh.module.split(' ')[0]}.svg"), "w", encoding="utf8") as f:
            f.write(sh.render())
    print(len(SHEETS), "sheets; shared:", ", ".join(SHARED), *WARN, sep="\n")
