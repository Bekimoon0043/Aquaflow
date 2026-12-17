"""LC-C60 compact controller: PCB placement plans (SVG), rev P1 - PROPOSED, not a layout.

Board A (171 x 121 mm, C60R and C60T) and board B60 (171 x 66 mm). Board C is the LC-C24 board C (PCB-C24-C).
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
TOP = [("X10", 1), ("X11", 24), ("X14", 62), ("X12", 111), ("X20", 139)]
BOT = [("X13", 1), ("X15", 84)]


def board_a(variant):
    W, H = C.BOARDS["A"]["size"]
    r = variant == "C60R"
    p = Plan(f"PCB-{variant}-A", f"Board A, IO / power board, {'C60R relay + AC supply' if r else 'C60T transistor + 24 V DC'}", W, H, K)
    p.zone(0, 0, W, H, "logic")
    if r:
        p.zone(0, 0, 18, 86, "mains", "MAINS")
        p.gap(18, 0, 4, 30, "")
    else:
        p.zone(0, 0, 22, 24, "field", "24 V IN")
    p.zone(23, 0, 86, 33, "field", "DI field (1M-5M)")
    p.gap(23, 33, 86, 2.5, "isolation inside U300-U317")
    p.zone(137, 0, 34, 30, "port", "PORTS")
    p.gap(137, 30, 34, 3, "port isolation")
    if r:
        p.zone(0, 94, W, 27, "contact")
        p.text(60, 117, "RELAY CONTACTS 250 V (1L-6L)", 9, weight="700", color="#7a3b12")
        p.gap(0, 86, W, 8, "REINFORCED: 8 mm + slot under the relay bodies (coil / contact)")
    else:
        p.zone(0, 88, W, 33, "field")
        p.text(60, 106, "DQ FIELD SIDE (1L+ / 2L+ / 3L+ / M)", 9, weight="700", color="#7a3b12")
        p.gap(0, 82, W, 6, "ISOLATION GAP 4 mm (U50-U52 straddle)")
    names = {"X10": ("L1 N PE" if r else "L+ M FE") + ": 5.08 mm 3 pole, 300 V", "X11": "DI 1M-2M: 2-level 2 x 9, 3.5 mm",
             "X14": "DI 3M-5M: 2-level 2 x 12, 3.5 mm", "X12": "L+ M AI0 AI1 AIM FE: 3.5 mm 6 pole", "X20": "RS-485 + DMX: 2-level 2 x 4, 3.5 mm",
             "X13": "Outputs Q0.0-Q1.3: 5.08 mm 15 pole, 300 V", "X15": "Outputs Q1.4-Q2.7: 5.08 mm 15 pole, 300 V"}
    for key, x in TOP:
        p.part(key if key != "X20" else "X20/21", x, 1, plug_w(key), 11, names[key], "conn")
    for key, x in BOT:
        p.part(key, x, 109, plug_w(key), 11, names[key], "conn")
    p.part("U300-U308", 24, 15, 84, 5, "ISO1212 x9, row 1 (1M, 2M, I2.0-I2.1)", "iso")
    p.part("U309-U317", 24, 21, 84, 5, "ISO1212 x9, row 2 (3M, 4M, 5M)", "iso")
    p.part("R300+", 24, 27.5, 84, 4, "RTHR / RSENSE MELF resistors, TVS3-TVS7 per group", "passive")
    p.part("U80/Q80", 111, 15, 14, 9, "AI front end (as LC-C24 CSC-09)", "ic")
    p.part("U98/U99", 111, 26, 14, 5, "TCA9555 class input expanders (I2C)", "ic")
    p.part("U60/61", 140, 14, 22, 8, "Isolated RS-485 transceivers (RS-485, DMX)", "iso")
    p.part("TVS6/7", 140, 23, 22, 4, "SM712 + termination switches S2/S3", "passive")
    p.part("J60", 24, 40, 36, 5, "Board-to-board to B60, 2 x 20, 1.27 mm (stack 12 mm)", "conn")
    p.part("J61", 62, 40, 36, 5, "Board-to-board to B60, 2 x 20, 1.27 mm", "conn")
    p.part("J62", 160, 62, 9, 7, "10-way 1.27 mm IDC to board C (LC-BUS)", "conn", "R")
    p.part("U5/U6", 140, 36, 20, 9, "LMR36015 3.3 V + LMR36006 5 V bucks", "pwr", "R")
    p.part("U7", 162, 48, 7, 5, "TLV3011 power-fail", "ic", "R")
    if r:
        pl, pw, _ = C.POWER["psu_size"]
        p.part("F1/RV1", 2, 13, 14, 13, "Fuse + S14K275 varistor (+ C1 X2)", "pwr", "R")
        p.part("PS1", 2, 27, pl, pw, f"{C.POWER['psu']} AC/DC {pl:g} x {pw:g} x {C.POWER['psu_size'][2]:g} mm (READ, RE-09), rear, AC pins left", "pwr", "R")
        p.part("U1/U2", 100, 47, 14, 7, "TPS2660 eFuses: sensor 0.45 A, 24V_SYS 0.6 A", "ic", "R")
        p.part("C2", 118, 46, 12, 12, "470 uF 35 V electrolytic, 105 C", "pwr", "R")
        p.part("Q1/Q2", 134, 50, 10, 6, "24V_RLY switch (OUT_EN)", "pwr", "R")
        for k in range(24):
            p.part(f"K{k + 1}", 9 + k * 6.6, 80, 5, 28, "Finder 34.51 x24, one row, 6.6 mm pitch, contacts down" if k == 0 else "relay", "relay", "R")
        p.part("U91-U94", 24, 64, 60, 6, "TPL7407L x4 relay drivers (logic side)", "ic")
        p.part("U95-U97", 88, 64, 30, 6, "74HC595 x3 (OE from /OUT_EN)", "ic")
    else:
        p.part("F2/D2", 2, 14, 9, 8, "4 A fuse + SMBJ33A", "pwr")
        p.part("U4/Q3", 12, 14, 9, 8, "LM74700 ideal diode + MOSFET", "ic")
        p.part("U1/U2", 100, 47, 14, 7, "TPS2660 eFuses: sensor 0.45 A, 24V_SYS 2.2 A", "ic", "R")
        p.part("C3", 118, 46, 12, 12, "220 uF 35 V electrolytic", "pwr", "R")
        p.part("U50-52", 6, 80, 30, 9, "ISO7741 x2 + ISO7710F, straddle the gap", "iso")
        p.part("U53/54", 4, 92, 12, 6, "UCC27524 gate drivers x2", "ic")
        p.part("Q50-57", 18, 92, 24, 10, "8 x MOSFET (4 push-pull stages)", "pwr", "R")
        for i in range(5):
            p.part(f"U{55 + i}", 48 + i * 14, 92, 9, 7, "TPS274C65 x5 (Q0.4-Q2.7), thermal pads" if i == 0 else "TPS274C65", "ic")
        p.part("D50+", 48, 101, 66, 5, "freewheel / TVS per output (24)", "passive")
        p.part("U89", 120, 92, 9, 7, "LMR36006 field 5 V / 12 V", "pwr", "R")
    for x, y in (((3, 83), (168, 58), (100, 73), (168, 30)) if r else ((3, 78), (168, 58), (100, 72), (168, 30))):
        p.hole(x, y)
    p.notes = ([
        "4 layers, 1.6 mm FR-4 Tg 170; 70 um outer copper (relay commons, 24 V).",
        "PS1 (rear) bridges the mains / SELV boundary with its own reinforced isolation: AC pins",
        "  in the mains zone, DC pins at the right end; no other copper under PS1.",
        "Mains zone: no copper of other nets within 6 mm (reinforced) - final value from the insulation review.",
        "Relay contact nets: 8 mm to coil / logic copper, milled slot under the relay row;",
        "  >= 3 mm + slot between commons 1L-6L. Commons: 8 A traces, >= 3 mm or pour.",
        "OPEN: Finder recommends >= 5 mm between relays (RE-09); 24 relays in 171 mm allow 1.6 mm.",
        "  At 2 A the contact heat is about 1/9 of the 6 A value; Finder confirmation + test T-08 required.",
    ] if r else [
        "4 layers, 1.6 mm FR-4 Tg 170; 70 um outer copper (output groups, 24 V).",
        "No mains on this board. 24 V input protected by F2, D2 and the ideal diode U4.",
        "DQ field side: own ground (M) and planes; U50-U52 straddle the 4 mm gap.",
        "Thermal vias under U55-U59 and the MOSFETs into an inner copper pour.",
    ]) + [
        "Isolated zones (DI groups, ports): no plane crosses a gap; 4 mm target between groups.",
        "Front-side parts under board B60: max. height 8 mm (stack height 12 mm).",
        "Terminal headers on the front side; plugs reach the front through the cover.",
        "Board ID resistor on J60 tells the firmware the variant (C60R / C60T).",
        "Holes: 4 x M3 to the housing bosses; 6 mm keep-out ring.",
    ]
    return p


def board_b60():
    W, H = C.BOARDS["B"]["size"]
    p = Plan("PCB-C60-B60", "Board B60, CPU board: LC-C24 board B circuit on a 171 mm outline", W, H, K)
    p.zone(0, 0, W, H, "logic")
    p.part("LEDs", 3, 3, 30, 6, "RUN STOP ERROR MAINT SHOW BUS (bicolour)", "passive")
    p.part("LED DI", 40, 3, 126, 5, "36 DI LEDs 0603 (3.5 mm pitch light pipes)", "passive")
    p.part("LED DQ", 40, 10, 84, 5, "24 DQ LEDs 0603", "passive")
    p.part("X51", 3, 0.5, 15, 1.8, "microSD at the top edge (card from above, behind flap)", "conn")
    p.part("X1 P1", 2, 42, 16, 22, "Vertical RJ45 + magnetics + LEDs (as board B)", "conn")
    p.part("X1 P2", 20, 42, 16, 22, "Vertical RJ45 + magnetics + LEDs", "conn")
    p.part("X50", 40, 52, 10, 5, "Vertical USB-C receptacle", "conn")
    p.part("S1", 40, 44, 10, 5, "RUN / STOP slide switch", "mech")
    p.part("X30", 62, 42, 18, 4, "Option slot 2 x 10, 1.27 mm", "conn")
    p.rect(58, 36, 40, 28, stroke="#555", sw=1, dash="6 3")
    p.part("CPU core", 20, 18, 80, 16, "Same placement as PCB-C24-B: U10 U11 U12 U13 U14/15 U20 Y1 Y2 Y20", "mcu", "R")
    p.part("U16/17", 104, 20, 14, 5, "TLC5925 x2 (as board B)", "ic", "R")
    p.part("U86-U88", 122, 20, 40, 5, "TLC5925 x3 (extra I/O LEDs)", "ic", "R")
    p.part("J60", 24, 13, 36, 5, "Board-to-board to board A (mates J60)", "conn", "R")
    p.part("J61", 62, 13, 36, 5, "Board-to-board to board A (mates J61)", "conn", "R")
    p.part("J50", 84, 30, 8, 4, "SWD TC2030 (factory only)", "conn", "R")
    p.part("Label", 110, 40, 55, 22, "Front label area: model, variant, MAC, QR (no parts)", "mech")
    p.notes = [
        "6 layers as board B. The CPU core (x 0-101) is copied from the PCB-C24-B layout unchanged,",
        "  so both products share one validated CPU layout (only the outline and LED area change).",
        "LED field matches the light-pipe grid of the C60 front cover (3.5 mm pitch).",
        "Only X1, X50, S1, LEDs, X30, X51 are user-accessible; J50 closed by the label.",
    ]
    return p


if __name__ == "__main__":
    out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "03_PCB_Design", "Placement_LC-C60"))
    os.makedirs(out, exist_ok=True)
    top = sum(plug_w(k) for k, _ in TOP)
    bot = sum(plug_w(k) for k, _ in BOT)
    print(f"terminal rows: top {top:.1f} mm, bottom {bot:.1f} mm, board {C.BOARDS['A']['size'][0]:g} mm")
    for p in (board_a("C60R"), board_a("C60T"), board_b60()):
        with open(os.path.join(out, f"{p.code}_placement.svg"), "w", encoding="utf8") as f:
            f.write(p.svg())
        print(p.code, len(p.parts), "parts")
