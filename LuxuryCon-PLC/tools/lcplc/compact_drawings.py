"""LC-C24 compact controller: dimension drawing and example fountain wiring diagram (SVG), rev P2.

DWG-C24-01  Outline and mounting dimensions (PROPOSED)
DWG-C24-02  Terminal assignment and example fountain wiring (PROPOSED, typical application)
Usage: python compact_drawings.py <out_dir>
"""
import html
import os
import sys

import compact as C

INK = "#1b2a33"
RED = "#b23a2b"
W, H = 1680, 1188


class D:
    def __init__(self):
        self.o = []

    def t(self, x, y, s, size=12, anchor="start", weight="400", color=INK, rot=0):
        tr = f' transform="rotate({rot} {x} {y})"' if rot else ""
        self.o.append(f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{anchor}" font-weight="{weight}" fill="{color}"{tr}>{html.escape(str(s))}</text>')

    def r(self, x, y, w, h, fill="none", color=INK, sw=1.6, dash=None, rx=0):
        d = f' stroke-dasharray="{dash}"' if dash else ""
        self.o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{color}" stroke-width="{sw}"{d}/>')

    def l(self, *pts, color=INK, sw=1.4, dash=None):
        d = f' stroke-dasharray="{dash}"' if dash else ""
        self.o.append(f'<polyline points="{" ".join(f"{a},{b}" for a, b in pts)}" fill="none" stroke="{color}" stroke-width="{sw}"{d}/>')

    def dim(self, x0, y0, x1, y1, label, off=0, vertical=False):
        if vertical:
            self.l((x0 + off, y0), (x0 + off, y1), sw=1)
            for y in (y0, y1):
                self.l((x0 + off - 6, y), (x0 + off + 6, y), sw=1)
            self.t(x0 + off - 8, (y0 + y1) / 2, label, 13, "middle", "700", rot=-90)
        else:
            self.l((x0, y0 + off), (x1, y0 + off), sw=1)
            for x in (x0, x1):
                self.l((x, y0 + off - 6), (x, y0 + off + 6), sw=1)
            self.t((x0 + x1) / 2, y0 + off - 6, label, 13, "middle", "700")

    def frame(self, title, no, product="LC-C24 compact controller"):
        tb_x, tb_y = W - 700, H - 130
        head = (f'<rect x="10" y="10" width="{W - 20}" height="{H - 20}" fill="#fff" stroke="{INK}" stroke-width="2"/>'
                f'<rect x="20" y="20" width="{W - 40}" height="{H - 40}" fill="none" stroke="{INK}" stroke-width="0.8"/>'
                f'<rect x="{tb_x}" y="{tb_y}" width="680" height="110" fill="#f6f8f9" stroke="{INK}" stroke-width="1.6"/>'
                f'<line x1="{tb_x}" y1="{tb_y + 46}" x2="{W - 20}" y2="{tb_y + 46}" stroke="{INK}"/>')
        self.t(tb_x + 10, tb_y + 22, product, 15, weight="700")
        self.t(tb_x + 10, tb_y + 40, title, 11)
        self.t(tb_x + 10, tb_y + 66, f"Drawing {no}   Rev {C.REV}   {C.DATE}   {C.DOC_ID}", 11, weight="700")
        self.t(tb_x + 10, tb_y + 84, "Dimensions in mm. Concept dimensions, tolerances set in phase B.", 10)
        self.t(tb_x + 460, tb_y + 66, "STATUS: PROPOSED", 12, weight="700", color=RED)
        self.t(tb_x + 460, tb_y + 84, "Not for production.", 10, color=RED)
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" font-family="Arial, Helvetica, sans-serif">'
                + head + "".join(self.o) + "</svg>")


def outline():
    d = D()
    k = 4.2  # px per mm
    HW, HH, HD = C.HOUSING["width"], C.HOUSING["height"], C.HOUSING["depth"]
    # front view
    fx, fy = 120, 150
    d.t(fx, fy - 40, "FRONT VIEW", 14, weight="700")
    d.r(fx, fy, HW * k, HH * k, fill="#eef1f3")
    zt, zb = 25.5 * k, (HH - 27.5) * k      # centre panel between the terminal recesses
    zr = HH - C.RAIL_UP                  # rail centre from the top
    d.r(fx + 2, fy + zt, HW * k - 4, zb - zt, fill="#d9dee2")
    d.r(fx + 3 * k, fy + 4 * k, C.TERMINALS and 18.8 * k, 11 * k, fill="#c4c9cd"); d.t(fx + 12 * k, fy + 11 * k, "X10", 11, "middle", "700")
    d.r(fx + 32 * k, fy + 4 * k, 31.6 * k, 11 * k, fill="#c4c9cd"); d.t(fx + 48 * k, fy + 11 * k, "X11 (2 levels)", 11, "middle", "700")
    d.r(fx + 68 * k, fy + 4 * k, 24.6 * k, 11 * k, fill="#c4c9cd"); d.t(fx + 80 * k, fy + 11 * k, "X12", 11, "middle", "700")
    d.r(fx + 3 * k, fy + (HH - 15) * k, 69.6 * k, 11 * k, fill="#c4c9cd"); d.t(fx + 38 * k, fy + (HH - 8) * k, "X13", 11, "middle", "700")
    d.r(fx + 78 * k, fy + (HH - 15) * k, 17.6 * k, 11 * k, fill="#c4c9cd"); d.t(fx + 87 * k, fy + (HH - 8) * k, "X20/21", 10, "middle", "700")
    d.r(fx + 4 * k, fy + (97.5 - 17) * k, 16 * k, 14 * k, fill="#aab"); d.t(fx + 12 * k, fy + (97.5 - 9) * k, "P1", 10, "middle")
    d.r(fx + 22 * k, fy + (97.5 - 17) * k, 16 * k, 14 * k, fill="#aab"); d.t(fx + 30 * k, fy + (97.5 - 9) * k, "P2", 10, "middle")
    d.r(fx + 5 * k, fy + (25.5 + 21) * k, (HW - 10) * k, 12 * k, fill="#333"); d.t(fx + HW / 2 * k, fy + (25.5 + 28) * k, "LED window", 11, "middle", color="#fff")
    d.r(fx + 58 * k, fy + (97.5 - 21) * k, 42 * k, 18 * k, fill="#c9ced3"); d.t(fx + 79 * k, fy + (97.5 - 11) * k, "Option X30", 10, "middle")
    d.dim(fx, fy + HH * k, fx + HW * k, 0, f"{HW:g}", off=40)
    d.dim(fx, fy, 0, fy + HH * k, f"{HH:g}", off=-40, vertical=True)
    d.t(fx, fy + HH * k + 80, "Terminal covers (smoked, hinged) not shown. Wire entry from the front.", 11)
    # side view
    sx, sy = 700, 150
    d.t(sx, sy - 40, "RIGHT SIDE VIEW", 14, weight="700")
    d.r(sx, sy, (HD - 16) * k, HH * k, fill="#eef1f3")         # shell from rail face to the terminal recess
    d.r(sx + (HD - 16) * k, sy + zt, 16 * k, zb - zt, fill="#d9dee2")
    d.r(sx + (HD - 16) * k, sy + 2 * k, 2 * k, 14 * k, fill="#c4c9cd")
    d.r(sx + 3 * k, sy + (HH - 26) * k, 10 * k, 16 * k, fill="#555"); d.t(sx + 16 * k, sy + (HH - 16) * k, "J40 LC-BUS (U-connector)", 11)
    d.r(sx - 7.5 * k, sy + (zr - 17.5) * k, 7.5 * k, 35 * k, fill="#bbb", dash="4 3"); d.t(sx - 10 * k, sy + (zr + 22) * k, "TS35 rail", 11, "end")
    d.dim(sx, sy + HH * k, sx + HD * k, 0, f"{HD:g} (rail face to front)", off=40)
    d.dim(sx + HD * k, sy, 0, sy + HH * k, "", off=30, vertical=True)
    d.l((sx, sy + zr * k), (sx + HD * k + 20, sy + zr * k), dash="10 4 2 4", sw=1)
    d.t(sx + HD * k + 24, sy + zr * k + 4, "rail centre", 11)
    # mounting / clearance
    mx, my = 120, 820
    d.t(mx, my, "MOUNTING AND CLEARANCES (PROPOSED)", 14, weight="700")
    lines = [
        f"DIN rail {C.HOUSING['rail']}; or panel: 2 x M4 screw lugs on the rail axis, 168 mm apart (pull-out lugs, top and bottom).",
        "Ventilation slots in the top and bottom walls (DP-01). Keep 25 mm free above and below; 0 mm left and right (LC-BUS modules attach on the right).",
        "Front: 35 mm free in front of the terminal covers for wiring; 70 mm with Ethernet plugs fitted.",
        f"Ambient: {C.HOUSING['ambient']}.",
        f"Altitude: {C.HOUSING['altitude']}. Protection {C.HOUSING['ip']}; mount in an IP54 or better cabinet.",
        "Mass (estimate): 0.55 kg C24R, 0.45 kg C24T (ASSUMPTION, weigh the first article).",
        "Modules of the LC-PLC family snap on to the right side; first module slot 1. Maximum 8 from this CPU.",
    ]
    for i, s in enumerate(lines):
        d.t(mx, my + 26 + i * 20, "- " + s, 12)
    return d.frame("Outline and mounting dimensions", "DWG-C24-01")


def wiring():
    d = D()
    # controller block
    cx, cy, cw, ch = 640, 300, 400, 520
    d.r(cx, cy, cw, ch, fill="#eef3f7", sw=2.2)
    d.t(cx + cw / 2, cy + 30, "LC-C24R", 20, "middle", "700")
    d.t(cx + cw / 2, cy + 52, "compact controller (example: fountain pump house)", 12, "middle")
    top = [("X10", "L1 N PE"), ("X11", "1M I0.0-I0.5  2M I0.6-I1.5"), ("X12", "L+ M AI0 AI1 AIM FE")]
    bot = [("X13", "1L Q0.0-Q0.3  2L Q0.4-Q0.7  3L Q1.0 Q1.1"), ("X20/X21", "RS-485 / DMX")]
    for i, (k, s) in enumerate(top):
        d.t(cx + 15, cy + 90 + i * 22, f"{k}: {s}", 12)
    for i, (k, s) in enumerate(bot):
        d.t(cx + 15, cy + ch - 60 + i * 22, f"{k}: {s}", 12)
    d.t(cx + 15, cy + 200, "X1 P1 / P2: Ethernet", 12); d.t(cx + 15, cy + 222, "J40: LC-BUS to the modules (right)", 12)
    d.t(cx + 15, cy + 260, "Program and show from AquaFlow (LC-Link).", 12, weight="700")
    d.t(cx + 15, cy + 282, "Runs without the PC: shows from QSPI / SD,", 12)
    d.t(cx + 15, cy + 304, "time schedule from the RTC.", 12)

    def dev(x, y, w, h, title, lines, color="#fff"):
        d.r(x, y, w, h, fill=color)
        d.t(x + 8, y + 20, title, 12, weight="700")
        for i, s in enumerate(lines):
            d.t(x + 8, y + 38 + i * 16, s, 10.5)
    # left: inputs
    dev(60, 120, 380, 90, "Mains 230 V AC", ["MCB 6 A C -> X10 L1 / N, PE to X10 PE", "Separate MCB for the controller (not shared with pumps)"], "#fdecea")
    d.l((440, 165), (cx, 165), (cx, cy + 86), color=RED, sw=2)
    dev(60, 240, 380, 150, "Digital inputs (24 V, PNP sensors)", ["I0.0  flow meter pulses (fast)", "I0.1  E-stop chain monitor (from safety relay aux.)", "I0.2  pump 1 motor protection OK", "I0.3  VFD fault relay", "I0.6  low-level float switch", "I0.7  door / wind sensor"])
    d.l((440, 315), (cx, 315))
    dev(60, 420, 380, 110, "Analog inputs", ["AI0  level transmitter 4-20 mA, 2-wire, fed from X12 L+", "AI1  pump pressure 0-10 V", "AIM to M; shields to FE"])
    d.l((440, 475), (cx, 475))
    dev(60, 560, 380, 120, "Ethernet", ["X1 P1  AquaFlow PC / laptop (programming, live view)", "X1 P2  next controller or Art-Net / sACN console", "Line topology, no external switch needed"])
    d.l((440, 620), (cx, 620))
    # right: outputs
    dev(1180, 120, 420, 150, "Relay outputs (via interposing contactors)", ["Q0.0  pump 1 contactor coil (230 V AC)", "Q0.1  pump 2 contactor coil", "Q0.2  lighting power contactor", "Q0.4-Q0.7  24 V valve groups (small valves only)", "RC snubber at each AC coil; diode at every DC coil"])
    d.l((cx + cw, 330), (1110, 330), (1110, 195), (1180, 195))
    dev(1180, 300, 420, 110, "RS-485: Modbus RTU", ["VFD pump 1 / VFD pump 2 (speed, status)", "120 R termination at both ends (switch S2)", "Shielded twisted pair, shield to FE at one end"])
    d.l((cx + cw, 355), (1180, 355))
    dev(1180, 440, 420, 90, "DMX512 / RDM", ["Underwater RGBW lights (DMX decoders)", "Terminator at the last fixture"])
    d.l((cx + cw, 485), (1180, 485))
    dev(1180, 560, 420, 130, "LC-BUS expansion (right side)", ["LC-DQ32: 32 fountain valves (24 V, 1 A)", "LC-DMX4: 4 more DMX universes", "LC-DI32 / LC-AI8 as needed (max 8 modules)", "Valve supply 24 V on each module's own plug"])
    d.l((cx + cw, 625), (1180, 625))
    # safety
    d.r(60, 760, 560, 230, fill="#fff4e5", color="#c97a00", sw=2)
    d.t(72, 786, "SAFETY (outside the controller)", 13, weight="700", color="#8a4b00")
    for i, s in enumerate([
        "Emergency stop and pool access interlocks act through a certified",
        "safety relay that cuts the pump contactors and the valve supply.",
        "The controller only MONITORS the safety relay (I0.1). It is not a",
        "safety PLC and must never be the only way to stop pumps or lights.",
        "Underwater lights: SELV / isolation transformer and RCD per the",
        "local rules for fountains and pools (IEC 60364-7-702 class).",
        "Pumps: motor protection and RCD as required by the installation."]):
        d.t(72, 810 + i * 22, s, 12)
    d.t(cx, 880, "Typical application, not a site design: every site needs its own", 12, weight="700")
    d.t(cx, 900, "electrical design by a qualified electrician (cable sizes, protection, earthing).", 12)
    return d.frame("Terminal assignment and example fountain wiring", "DWG-C24-02")


if __name__ == "__main__":
    out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
    os.makedirs(out, exist_ok=True)
    for name, svg in (("DWG-C24-01_outline.svg", outline()), ("DWG-C24-02_wiring_example.svg", wiring())):
        with open(os.path.join(out, name), "w", encoding="utf8") as f:
            f.write(svg)
        print(name)
