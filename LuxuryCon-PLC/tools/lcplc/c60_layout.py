"""LC-C60 compact controller: PCB placement plans (SVG), rev P2 - PROPOSED, not a layout.

Board A (171 x 154 mm, C60R and C60T) and board B60 (171 x 66 mm). Board C is the LC-C24 board C (PCB-C24-C).
Usage: python c60_layout.py <out_dir>
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import c60 as C  # noqa: E402
import compact_layout as CL  # noqa: E402

CL.C = C          # plug widths and title blocks from the C60 data
Plan, plug_w = CL.Plan, CL.plug_w
K = 3.4           # px per mm (board 171 mm wide)
# DP-14 B: on the C60R the outputs 5L and 6L are on the top edge; X12 and X20 are at the bottom
ROWS = {"R": ([("X10", 1), ("X11", 24), ("X14", 60.5), ("X15", 115.6)], [("X13", 1), ("X12", 113), ("X20", 139)]),
        "T": ([("X10", 1), ("X11", 24), ("X14", 60.5), ("X12", 111), ("X20", 139)], [("X13", 1), ("X15", 84)])}
DY, J_Y = CL.DY, CL.J_Y
CONTACT60 = {"low": [(0.5, 95.2, 109.1, 153.5), (0.5, 95.2, 156.4, 123.1)], "up": [(97.4, 20.3, 170.5, 37.6), (110, 0.5, 170.5, 20.3)]}   # contact copper only here
# PS1 (IRM-60): zone rule as compact_layout.py. Pin positions CALC from the maker's drawing (READ)
PS1_Y = 27
PS1_PINS60 = [("AC/N", 7.3, 67.25), ("AC/L", 7.3, 74.0), ("+V", 83.3, 32.75), ("-V", 83.3, 38.25)]
# digital inputs: half of each group on the front, half on the rear, same x range, so no group crosses another
DI_GROUPS = [("1M", 24.0, 300, 4), ("2M", 43.0, 304, 4), ("3M", 57.4, 308, 4), ("4M", 71.8, 312, 4), ("5M", 86.2, 316, 2)]
DI_YIC = 18.2
RELAYS60 = [(3 + 10 * k, 81.2, 1) for k in range(16)] + [(95.1 + 10 * k, 24.2, -1) for k in range(8)]   # DP-08: 10 mm pitch; last value: contacts 1 = down, -1 = up


def board_a(variant):
    W, H = C.BOARDS["A"]["size"]
    r = variant == "C60R"
    p = Plan(f"PCB-{variant}-A", f"Board A, IO / power board, {'C60R relay + AC supply' if r else 'C60T transistor + 24 V DC'}", W, H, K)
    p.zone(0, 0, W, H, "logic")
    if r:
        p.zone(0, 0, CL.PS1_X + CL.PS1_PRIMARY, 80, "mains", "MAINS")
        p.gap(CL.PS1_X + CL.PS1_PRIMARY, 0, CL.PS1_BAND, 80, "")
    else:
        p.zone(0, 0, 22, 24, "field", "24 V IN")
    for nm, x, _, n in DI_GROUPS:
        p.zone(x - 0.3, 12, (n // 2) * 5.4 + (4.4 if nm == "1M" else 0.1), DI_YIC + 1.2 - 12, "field")
    p.gap(23.7, DI_YIC + 1.2, 76, 3.7, "isolation inside U300-U317")
    if r:
        for a in CONTACT60["low"] + CONTACT60["up"]:
            p.zone(a[0], a[1], a[2] - a[0], a[3] - a[1], "contact")
        p.text(24, 139, "RELAY CONTACTS 250 V (1L-4L)", 9, weight="700", color="#7a3b12")
        p.text(124, 17, "RELAY CONTACTS 250 V (5L, 6L)", 9, weight="700", color="#7a3b12")
        p.gap(0, 87.2, 161.5, 8, "REINFORCED: 8 mm + slot under the relay bodies (coil / contact)")
        p.gap(97.4, 37.7, 73.6, 8.3, "REINFORCED: 8 mm + slot (contact / coil)")
        p.gap(109.1, 123.2, 47.3, 6.2, "REINFORCED 6.3 mm")
        p.zone(141.5, 129.4, 29, 24.6, "port", "PORTS")
    else:
        p.zone(137, 0, 34, 30, "port", "PORTS")
        p.gap(137, 30, 34, 3, "port isolation")
        p.zone(0, 88 + DY, W, 33, "field")
        p.text(60, 106 + DY, "DQ FIELD SIDE (1L+ / 2L+ / 3L+ / M)", 9, weight="700", color="#7a3b12")
        p.gap(0, 82 + DY, W, 6, "ISOLATION GAP 4 mm (U50-U52 straddle)")
    names = {"X10": ("L1 N PE" if r else "L+ M FE") + ": 5.08 mm 3 pole, 300 V", "X11": "DI 1M-2M: 2-level 2 x 9, 3.5 mm",
             "X14": "DI 3M-5M: 2-level 2 x 12, 3.5 mm", "X12": "L+ M AI0 AI1 AIM FE: 3.5 mm 6 pole", "X20": "RS-485 + DMX: 2-level 2 x 4, 3.5 mm",
             "X13": f"Outputs {'Q0.0-Q1.7: 5.08 mm 20' if r else 'Q0.0-Q1.3: 5.08 mm 15'} pole, 300 V", "X15": f"Outputs {'Q2.0-Q2.7: 5.08 mm 10' if r else 'Q1.4-Q2.7: 5.08 mm 15'} pole, 300 V"}
    vk = "R" if r else "T"
    TOP, BOT = ROWS[vk]
    for key, x in TOP:
        p.part(key if key != "X20" else "X20/21", x, 1, plug_w(key, vk), 11, names[key], "conn")
    for key, x in BOT:
        p.part(key if key != "X20" else "X20/21", x, 109 + DY, plug_w(key, vk), 11, names[key], "conn")
    for g, (nm, x, u0, n) in enumerate(DI_GROUPS):
        for k in range(n):
            side = "F" if k < n / 2 else "R"
            CL.di_block(p, f"U{u0 + k}", x + (k % (n // 2)) * 5.4, DI_YIC - 5.8, side, nm == "1M", f"ISO1212 DBQ, group {nm}, pitch 5.4 mm" if k == 0 else "ISO1212", tvs=False)
    for k, side in enumerate("FR"):
        p.part(f"TVS {side}", 34.9, 12.4, 3.7, 6.2, f"{('D300, D301: dual TVS SOT-23 (I0.0-I0.3)', 'D302: dual TVS SOT-23 (I0.4-I0.5)')[k]}", "passive", side)
    ax, ay, px, py = (115.5, 129.6, 142, 129.6) if r else (111, 15, 139, 14)
    p.part("Q80/81", ax, ay, 15, 7.3, "N-MOSFET SOT-223 x2 (AI current path)", "ic")
    p.part("U80/81", ax + 16.2, ay, 6.5, 8, "TLV9062 x2 AI buffers, dividers 0.1 %", "ic")
    p.part("D80-89", ax, ay + 7.8, 15, 4, "AI surge, Schottky, zener, clamp; Q82 / Q83; R801 / R805", "passive")
    p.part("U98/U99", 111, 60 if r else 28, 17, 8, "TCA9555 x2 input expanders (I2C), TSSOP-24", "ic")
    p.part("U60/61", px, py, 22, 8, "Isolated RS-485 transceivers (RS-485, DMX)", "iso")
    p.part("TVS6/7", px, py + 8.3, 22, 4, "SM712 + termination switches S2/S3", "passive")
    p.part("J60", 24, J_Y, 36, 5, "Board-to-board to B60, 2 x 20, 1.27 mm, SMD (stack 12 mm)", "conn")
    p.part("J61", 62, J_Y, 36, 5, "Board-to-board to B60, 2 x 20, 1.27 mm, SMD", "conn")
    yj, xc, yc, yu = (70, 147, 55, 60) if r else (62, 118, 60, 48)
    p.part("J62", 149 if r else 160, yj, 9, 7, "10-way 1.27 mm IDC to board C (signals)", "conn", "R")
    p.part("J63", 138 if r else 149, yj, 10, 9, "4-way 3.0 mm power connector to board C", "conn", "R")
    p.part("C11", xc, yc, 13, 13, "820 uF 35 V CPU hold-up, D3 / D4 / R11 (size ASSUMPTION)", "pwr", "R")
    p.part("U5/U6", 110 if r else 140, 55 if r else 36, 20, 9, "LMR36015 3.3 V + LMR36006 5 V bucks", "pwr", "R")
    p.part("U7", 162, yu, 7, 5, "TLV3011 power-fail", "ic", "R")
    if r:
        pl, pw, _ = C.POWER["psu_size"]
        p.part("RV1", 2, 11.2, 5, 15.5, "B72214S0271K101 varistor 15.5 x 5 mm, 18.5 mm high (READ)", "pwr", "R")
        p.part("F1", 9.5, 12.6, 3.4, 14, "UMT 250 fuse 3.15 A, 10.1 x 3 mm + pads", "pwr", "R")
        p.part("PS1", 2, PS1_Y, pl, pw, f"{C.POWER['psu']} AC/DC {pl:g} x {pw:g} x {C.POWER['psu_size'][2]:g} mm (READ), turned 180 deg: AC pins left", "pwr", "R")
        for nm, x, y in PS1_PINS60:
            p.part(nm, x - 1, y - 1, 2, 2, "PS1 pin (position CALC from the maker's drawing)", "conn")
        p.part("U1/U2", 93, 55, 14, 7, "TPS2660 eFuses: sensor 0.35 A, 24V_SYS 0.3 A", "ic", "R")
        p.part("C2", 133, 55, 12, 12, "470 uF 35 V electrolytic, 105 C", "pwr", "R")
        p.part("Q1/Q2", 95, 65, 10, 6, "24V_RLY switch (OUT_EN)", "pwr", "R")
        for k, (x, y, _) in enumerate(RELAYS60):
            p.part(f"K{k + 1}", x, y, 5, 28, "K1-K24: Finder 34.51, rows of 16 (contacts down) + 8 (contacts up), 10 mm pitch" if k == 0 else "relay", "relay", "R")
        p.part("U91-U94", 24, 64, 60, 6, "TPL7407L x4 relay drivers (logic side)", "ic")
        p.part("U90/95-97", 24, 55, 30, 6, "74HC595 x3, inverter 74LVC1G04 for OE", "ic")
    else:
        p.part("F2/D2", 0.6, 12.6, 11, 10, "F2 UMT 250 5 A (10.1 x 3 mm) + SMBJ33A + SMBJ26A", "pwr")
        p.part("U4/Q3", 12, 14, 9, 8, "LM74700 ideal diode + 100 V MOSFET", "ic")
        p.part("U1/U2", 100, 47, 14, 7, "TPS2660 eFuses: sensor 0.45 A, 24V_SYS 2.0 A", "ic", "R")
        p.part("C3", 118, 46, 12, 12, "220 uF 35 V electrolytic", "pwr", "R")
        p.part("U50-52", 6, 80 + DY, 30, 9, "ISO7740F, ISO7741, ISO7721F: straddle the gap", "iso")
        p.part("U53", 4, 92 + DY, 11, 7, "DRV8844 HTSSOP-28, 4 half-bridges, thermal pad", "ic")
        p.part("C50+", 18, 92 + DY, 20, 9, "C50 100 uF, 4 x 100 nF, charge-pump parts of U53", "pwr")
        for i in range(5):
            p.part(f"U{55 + i}", 48 + i * 14, 92 + DY, 9, 7, "TPS274C65 x5 (Q0.4-Q2.7), thermal pads" if i == 0 else "TPS274C65", "ic")
        p.part("D50+", 48, 101 + DY, 66, 5, "freewheel diodes 60 V (20); D90-D92 SMBJ33A at 1L+ to 3L+", "passive")
        p.part("U89", 120, 92 + DY, 9, 7, "LMR36006 field 3.3 V", "pwr", "R")
    if r:
        p.tracks("C60R_low")
        p.tracks("C60R_up")
    for x, y in (((92, 33), (3, 133), (166.5, 75), (167.5, 135), (111, 135)) if r else ((3, 78), (168, 58), (100, 72), (168, 30), (3, 111), (167.5, 111))):
        p.hole(x, y)
    p.notes = ([
        "4 layers, 1.6 mm FR-4 Tg 170; 70 um outer copper (relay commons, 24 V).",
        "PS1 (rear) bridges the mains / SELV boundary with its own reinforced isolation. Zones under PS1:",
        "  x 2-14: mains nets only, all layers. x 14-22: no copper, no parts, no vias, all layers.",
        "  x 22-89: copper on inner layers and front, SMD parts on the front only; rear: no exposed copper.",
        "The -V pin ends 4.7 mm above J61 (CALC).",
        "Mains zone: no copper of other nets within 6.3 mm (reinforced) - final value from the insulation review.",
        "Relay contact nets: 8 mm to coil / logic copper, milled slot under both relay rows;",
        "  >= 3 mm between groups 1L-6L, 2.5 mm inside a group. Commons: 8 A traces, 70 um.",
        "DP-08: 5 mm between relays (Finder, READ). DP-14 B: board 33 mm taller. K1-K16 face X13, K17-K24 face X15 on",
        "  the top edge. Contact copper only in the contact areas, on the two OUTER layers; no track passes a coil pin.",
        "  Thin lines: tracks found by calc/relay_fit.py (proof of space, not a layout).",
        "Layout rule: copper of X14 and its inputs stays above y 14 and left of x 103.7 (6.3 mm to the contact area).",
        "Right edge, x 162.7-171, y 95-129: the only way for 24 V, analog and port signals to the bottom right corner.",
        "RV1 starts at y 11.2: the solder pins of X10 must end above it (check with the real header).",
    ] if r else [
        "4 layers, 1.6 mm FR-4 Tg 170; 70 um outer copper (output groups, 24 V).",
        "No mains on this board. 24 V input protected by F2, D2 + D5 and the ideal diode U4.",
        "DQ field side: own ground (M) and planes; U50-U52 straddle the 4 mm gap.",
        "Thermal vias under U53 and U55-U59 into an inner copper pour.",
    ]) + [
        "Inputs: ICs on both sides, each group in one x range; at least 4.1 mm between groups (4 mm needed).",
        "  The rear ICs are in the space above PS1. No plane crosses an isolation gap.",
        "Front-side parts under board B60: max. height 8 mm (stack height 12 mm).",
        "Terminal headers on the front side; plugs reach the front through the cover.",
        "Board ID resistor on J60 tells the firmware the variant (C60R / C60T).",
        "Holes: M3 to the housing bosses (plastic in the contact area); 6 mm keep-out ring, no tracks.",
    ]
    return p


def board_b60():
    W, H = C.BOARDS["B"]["size"]
    p = Plan("PCB-C60-B60", "Board B60, CPU board: LC-C24 board B circuit on a 171 mm outline", W, H, K)
    p.zone(0, 0, W, H, "logic")
    p.part("LEDs", 3, 3, 30, 6, "RUN STOP ERROR MAINT SHOW BUS (bicolour)", "passive")
    p.part("LED DI", 40, 3, 126, 5, "36 DI LEDs 0603 (3.5 mm pitch light pipes)", "passive")
    p.part("LED DQ", 40, 9, 88, 4, "24 DQ LEDs 0603 + AI fault", "passive")
    p.part("X51", 3, 0.5, 15, 1.8, "microSD at the top edge (card from above, behind flap)", "conn")
    p.part("X1", 1.5, 45, 16.9, 16.2, "Port X1 P1: TMJD4012BENL vertical RJ45, 17 mm high (READ)", "conn")
    p.part("X2", 20, 45, 16.9, 16.2, "Port X1 P2: TMJD4012BENL vertical RJ45", "conn")
    p.part("X50", 40, 52, 10, 5, "Vertical USB-C receptacle", "conn")
    p.part("U18", 51, 53, 3, 3, "TPD2E2U06 USB ESD, next to X50", "ic")
    p.part("S1", 40, 44, 10, 5, "RUN / STOP slide switch", "mech")
    p.part("X30", 62, 42, 18, 4, "Option slot 2 x 10, 1.27 mm", "conn")
    p.rect(58, 36, 40, 28, stroke="#555", sw=1, dash="6 3")
    p.part("CPU core", 20, 18.2, 80, 22.8, "Same placement as PCB-C24-B: U10 U11 U12 U13 U14/15 U19 U20 Y1 Y2 Y20", "mcu", "R")
    p.part("U16/17", 104, 20, 14, 5, "TLC5925 x2 (as board B)", "ic", "R")
    p.part("U86-U88", 122, 20, 40, 5, "TLC5925 x3 (extra I/O LEDs)", "ic", "R")
    p.part("J60", 24, 13, 36, 5, "Board-to-board to board A (mates J60)", "conn", "R")
    p.part("J61", 62, 13, 36, 5, "Board-to-board to board A (mates J61)", "conn", "R")
    p.part("J50", 84, 30, 8, 4, "SWD TC2030 (factory only)", "conn", "R")
    p.part("Label", 110, 40, 55, 22, "Front label area: model, variant, MAC, QR (no parts)", "mech")
    p.notes = [
        "6 layers as board B. The CPU core (x 0-101) is copied from the PCB-C24-B layout unchanged,",
        "  so both products share one validated CPU layout (only the outline and LED area change).",
        "Same 6 mm shift of both boards to the rear as LC-C24 (RJ45 height).",
        "LED field matches the light-pipe grid of the C60 front cover (3.5 mm pitch).",
        "Only X1, X50, S1, LEDs, X30, X51 are user-accessible; J50 closed by the label.",
    ]
    return p


if __name__ == "__main__":
    out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "03_PCB_Design", "Placement_LC-C60"))
    os.makedirs(out, exist_ok=True)
    for v, rows in ROWS.items():
        t, b = (sum(plug_w(k, v) for k, _ in q) for q in rows)
        print(f"C60{v} terminal rows: top {t:.1f} mm, bottom {b:.1f} mm, board {C.BOARDS['A']['size'][0]:g} mm")
    for p in (board_a("C60R"), board_a("C60T"), board_b60()):
        with open(os.path.join(out, f"{p.code}_placement.svg"), "w", encoding="utf8") as f:
            f.write(p.svg())
        band = (14, PS1_Y, 22, PS1_Y + 52) if "C60R" in p.code else None
        p.check([n for n, _, _ in PS1_PINS60], band)
    ends = [x + (n // 2) * 5.4 - 0.5 for _, x, _, n in DI_GROUPS]
    ends[0] = 38.6     # TVS block of 1M
    print("DI group distances (mm):", ", ".join(f"{a[0]}-{b[0]} {b[1] - e:.1f}" for a, b, e in zip(DI_GROUPS, DI_GROUPS[1:], ends)))
