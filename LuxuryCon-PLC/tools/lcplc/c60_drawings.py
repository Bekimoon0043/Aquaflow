"""LC-C60 compact controller: outline drawing and example fountain wiring (SVG), rev P2 - PROPOSED.

DWG-C60-01  Outline and mounting dimensions
DWG-C60-02  Terminal assignment and example fountain wiring (typical application)
Usage: python c60_drawings.py <out_dir>
"""
import os
import sys

import c60 as C
import c60_layout as L6
import compact_drawings as CD

CD.C = C
D, RED = CD.D, CD.RED
PROD = "LC-C60 compact controller"


def outline():
    d = D()
    k = 3.3
    HW, HH, HD = C.HOUSING["width"], C.HOUSING["height"], C.HOUSING["depth"]
    fx, fy = 90, 150
    d.t(fx, fy - 40, "FRONT VIEW (C60R; C60T has X12 and X20/21 on top and X15 at the bottom)", 14, weight="700")
    d.r(fx, fy, HW * k, HH * k, fill="#eef1f3")
    zt, zb = 25.5 * k, (HH - 27.5) * k      # centre panel between the terminal recesses
    zr = HH - C.C24.RAIL_UP                # rail centre from the top
    d.r(fx + 2, fy + zt, HW * k - 4, zb - zt, fill="#d9dee2")
    for key, x in L6.ROWS["R"][0]:
        w = L6.plug_w(key)
        d.r(fx + (x + 2) * k, fy + 4 * k, w * k, 11 * k, fill="#c4c9cd"); d.t(fx + (x + 2 + w / 2) * k, fy + 11 * k, "X20/21" if key == "X20" else key, 10, "middle", "700")
    for key, x in L6.ROWS["R"][1]:
        w = L6.plug_w(key)
        d.r(fx + (x + 2) * k, fy + (HH - 15) * k, w * k, 11 * k, fill="#c4c9cd"); d.t(fx + (x + 2 + w / 2) * k, fy + (HH - 8) * k, "X20/21" if key == "X20" else key, 10, "middle", "700")
    for i, lab in enumerate(("P1", "P2")):
        d.r(fx + (4 + 18 * i) * k, fy + (97.5 - 17) * k, 16 * k, 14 * k, fill="#aab"); d.t(fx + (12 + 18 * i) * k, fy + (97.5 - 9) * k, lab, 10, "middle")
    d.r(fx + 5 * k, fy + (25.5 + 19) * k, (HW - 10) * k, 14 * k, fill="#333"); d.t(fx + HW / 2 * k, fy + (25.5 + 27) * k, "LED window (67 light pipes)", 11, "middle", color="#fff")
    d.r(fx + 58 * k, fy + (97.5 - 21) * k, 42 * k, 18 * k, fill="#c9ced3"); d.t(fx + 79 * k, fy + (97.5 - 11) * k, "Option X30", 10, "middle")
    d.dim(fx, fy + HH * k, fx + HW * k, 0, f"{HW:g}", off=40)
    d.dim(fx, fy, 0, fy + HH * k, f"{HH:g}", off=-40, vertical=True)
    sx, sy = 820, 150
    d.t(sx, sy - 40, "RIGHT SIDE VIEW", 14, weight="700")
    d.r(sx, sy, (HD - 16) * k, HH * k, fill="#eef1f3")
    d.r(sx + (HD - 16) * k, sy + zt, 16 * k, zb - zt, fill="#d9dee2")
    d.r(sx + 3 * k, sy + (HH - 26) * k, 10 * k, 16 * k, fill="#555"); d.t(sx + 16 * k, sy + (HH - 16) * k, "J40 LC-BUS", 11)
    d.r(sx - 7.5 * k, sy + (zr - 17.5) * k, 7.5 * k, 35 * k, fill="#bbb", dash="4 3"); d.t(sx - 10 * k, sy + (zr + 22) * k, "TS35 rail", 11, "end")
    d.dim(sx, sy + HH * k, sx + HD * k, 0, f"{HD:g} (rail face to front)", off=40)
    d.l((sx, sy + zr * k), (sx + HD * k + 20, sy + zr * k), dash="10 4 2 4", sw=1)
    mx, my = 90, 790
    d.t(mx, my, "MOUNTING AND CLEARANCES (PROPOSED)", 14, weight="700")
    for i, s in enumerate([
        f"DIN rail {C.HOUSING['rail']}; or panel: 4 x M4 screw lugs (2 top, 2 bottom), 168 mm apart vertically, 140 mm horizontally.",
        f"Ventilation slots in the top and bottom walls (C60R heat about {C.loss('LC-C60R'):.0f} W, CALC); keep 25 mm free above and below; LC-BUS modules attach on the right.",
        "Front: 35 mm free in front of the terminal covers; 70 mm with Ethernet plugs fitted.",
        f"Ambient: {C.HOUSING['ambient']}.",
        f"Altitude: {C.HOUSING['altitude']}. Protection {C.HOUSING['ip']}; mount in an IP54 or better cabinet.",
        "Mass (estimate): 0.85 kg C60R, 0.65 kg C60T (ASSUMPTION, weigh the first article).",
        "Same height, depth, flap and plug system as LC-C24: one cabinet layout grid for both."]):
        d.t(mx, my + 26 + i * 20, "- " + s, 12)
    return d.frame("Outline and mounting dimensions", "DWG-C60-01", PROD)


def wiring():
    d = D()
    cx, cy, cw, ch = 640, 290, 400, 560
    d.r(cx, cy, cw, ch, fill="#eef3f7", sw=2.2)
    d.t(cx + cw / 2, cy + 30, "LC-C60R", 20, "middle", "700")
    d.t(cx + cw / 2, cy + 52, "compact controller (example: mid-size fountain)", 12, "middle")
    lines = [("X10", "L1 N PE"), ("X11", "1M I0.0-I0.7  2M I1.0-I1.7"), ("X14", "3M I2.x  4M I3.x  5M I4.0-I4.3  FE"),
             ("X12", "L+ M AI0 AI1 AIM FE"), ("X20/21", "RS-485 / DMX"), ("X13", "1L-4L  Q0.0-Q1.7 (bottom)"), ("X15", "5L-6L  Q2.0-Q2.7 (top)")]
    for i, (k, s) in enumerate(lines):
        d.t(cx + 15, cy + 90 + i * 22, f"{k}: {s}", 12)
    d.t(cx + 15, cy + 270, "X1 P1 / P2: Ethernet;  J40: LC-BUS (right)", 12)
    d.t(cx + 15, cy + 300, "Program and shows from AquaFlow (LC-Link).", 12, weight="700")
    d.t(cx + 15, cy + 322, "Runs without the PC: shows from flash / SD,", 12)
    d.t(cx + 15, cy + 344, "time schedule from the RTC.", 12)

    def dev(x, y, w, h, title, ls, color="#fff"):
        d.r(x, y, w, h, fill=color)
        d.t(x + 8, y + 20, title, 12, weight="700")
        for i, s in enumerate(ls):
            d.t(x + 8, y + 38 + i * 16, s, 10.5)
    dev(60, 110, 380, 90, "Mains 230 V AC", ["MCB 6 A C -> X10 L1 / N, PE to X10 PE", "Separate MCB for the controller"], "#fdecea")
    d.l((440, 155), (cx, 155), (cx, cy + 86), color=RED, sw=2)
    dev(60, 230, 380, 170, "Digital inputs (24 V, PNP)", ["I0.0  flow meter pulses (fast)", "I0.1  safety relay monitor (aux. contact)", "I0.2-I0.5  pump 1-4 motor protection OK", "I1.0-I1.3  VFD 1-4 fault", "I2.0-I2.7  basin level switches / wind", "I3.x, I4.x  door, local buttons, spare"])
    d.l((440, 315), (cx, 315))
    dev(60, 430, 380, 110, "Analog inputs", ["AI0  level transmitter 4-20 mA, fed from X12 L+", "AI1  wind speed 0-10 V", "AIM to M; shields to FE"])
    d.l((440, 485), (cx, 485))
    dev(60, 570, 380, 110, "Ethernet", ["X1 P1  AquaFlow PC (programming, live view)", "X1 P2  lighting console (Art-Net / sACN) or", "next controller (line topology)"])
    d.l((440, 625), (cx, 625))
    dev(1180, 110, 440, 170, "Relay outputs (6 groups of 4)", ["Q0.0-Q0.3  pump 1-4 contactor coils (230 V AC)", "Q0.4-Q0.7  light circuits 1-4 contactors", "Q1.0-Q2.7  24 V solenoid valves (small, <= 2 A", "   each, own 24 V supply per group)", "RC snubber at AC coils; diode at every DC coil"])
    d.l((cx + cw, 330), (1110, 330), (1110, 195), (1180, 195))
    dev(1180, 310, 440, 110, "RS-485: Modbus RTU", ["VFD pump 1-4 (speed set-point, status)", "120 R termination at both ends (switch S2)"])
    d.l((cx + cw, 365), (1180, 365))
    dev(1180, 450, 440, 90, "DMX512 / RDM", ["Underwater RGBW lights (DMX decoders)", "Terminator at the last fixture"])
    d.l((cx + cw, 495), (1180, 495))
    dev(1180, 570, 440, 110, "LC-BUS expansion (right side)", ["LC-DQ32: 32 more valves (24 V, 1 A)", "LC-DMX4: 4 more DMX universes (max 8 modules)"])
    d.l((cx + cw, 625), (1180, 625))
    d.r(60, 760, 560, 230, fill="#fff4e5", color="#c97a00", sw=2)
    d.t(72, 786, "SAFETY (outside the controller)", 13, weight="700", color="#8a4b00")
    for i, s in enumerate([
        "Emergency stop and pool access interlocks act through a certified",
        "safety relay that cuts the pump contactors and the valve supply.",
        "The controller only MONITORS the safety relay (I0.1). It is not a",
        "safety PLC and must never be the only way to stop pumps or lights.",
        "Underwater lights: SELV / isolation transformer and RCD per the",
        "local rules for fountains and pools (IEC 60364-7-702 class)."]):
        d.t(72, 810 + i * 22, s, 12)
    d.t(cx, 900, "Typical application, not a site design: every site needs its own", 12, weight="700")
    d.t(cx, 920, "electrical design by a qualified electrician (cable sizes, protection, earthing).", 12)
    return d.frame("Terminal assignment and example fountain wiring", "DWG-C60-02", PROD)


if __name__ == "__main__":
    out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "04_Mechanical_Engineering", "Drawings_LC-C60"))
    os.makedirs(out, exist_ok=True)
    for name, svg in (("DWG-C60-01_outline.svg", outline()), ("DWG-C60-02_wiring_example.svg", wiring())):
        with open(os.path.join(out, name), "w", encoding="utf8") as f:
            f.write(svg)
        print(name)
