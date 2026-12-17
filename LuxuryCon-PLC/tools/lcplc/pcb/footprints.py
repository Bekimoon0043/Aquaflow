"""Project footprint library LC_PLC.pretty: parts that have no footprint in the KiCad 9 library.

Every pad comes from the maker's drawing; the source is written into the footprint and into RE-10.
Usage: python footprints.py   (pure Python, no KiCad needed)
"""
import os
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, "..", "..", "..", "03_PCB_Design", "KiCad", "lib", "LC_PLC.pretty"))
NS = uuid.UUID("6f1c0d3e-2b7a-5c11-9a52-4c43504c4333")
FP = {}


def f(x):
    return f"{round(x, 4) + 0:g}"


def smd(num, x, y, w, h, r=0.1, paste=True):
    lay = '"F.Cu" "F.Mask"' + (' "F.Paste"' if paste else "")
    return f'\t(pad "{num}" smd roundrect (at {f(x)} {f(y)}) (size {f(w)} {f(h)}) (layers {lay}) (roundrect_rratio {f(min(0.25, r / min(w, h)))}))'


def tht(num, x, y, d, drill, shape="circle", h=None):
    dr = f"{f(drill)}" if not isinstance(drill, tuple) else f"oval {f(drill[0])} {f(drill[1])}"
    return f'\t(pad "{num}" thru_hole {shape} (at {f(x)} {f(y)}) (size {f(d)} {f(h or d)}) (drill {dr}) (layers "*.Cu" "*.Mask") (remove_unused_layers no))'


def npth(x, y, d, w=None):
    if w:
        return f'\t(pad "" np_thru_hole oval (at {f(x)} {f(y)}) (size {f(w)} {f(d)}) (drill oval {f(w)} {f(d)}) (layers "*.Cu" "*.Mask"))'
    return f'\t(pad "" np_thru_hole circle (at {f(x)} {f(y)}) (size {f(d)} {f(d)}) (drill {f(d)}) (layers "*.Cu" "*.Mask"))'


def box(x0, y0, x1, y1, layer, w):
    return f'\t(fp_rect (start {f(x0)} {f(y0)}) (end {f(x1)} {f(y1)}) (stroke (width {w}) (type solid)) (fill no) (layer "{layer}"))'


def fp(name, pads, body, src, height, crt=0.25, crtyd=None, mark=None, kind="smd"):
    """body: (x0, y0, x1, y1) of the part; crtyd: own courtyard; mark: (x, y) of the pin 1 dot."""
    x0, y0, x1, y1 = body
    c = crtyd or (x0 - crt, y0 - crt, x1 + crt, y1 + crt)
    o = [f'(footprint "{name}"', '\t(version 20241229)', '\t(generator "lcplc_footprints")', '\t(layer "F.Cu")', f'\t(descr "{src}. Height {height} mm")',
         f'\t(property "Reference" "REF**" (at {f((x0 + x1) / 2)} {f(y0 - 1)} 0) (layer "F.SilkS") (effects (font (size 0.8 0.8) (thickness 0.12))))',
         f'\t(property "Value" "{name}" (at {f((x0 + x1) / 2)} {f(y1 + 1)} 0) (layer "F.Fab") (effects (font (size 0.8 0.8) (thickness 0.12))))',
         f'\t(attr {"smd" if kind == "smd" else "through_hole"})', box(*body, "F.Fab", 0.1), box(*c, "F.CrtYd", 0.05)]
    if mark:
        o.append(f'\t(fp_circle (center {f(mark[0])} {f(mark[1])}) (end {f(mark[0] + 0.15)} {f(mark[1])}) (stroke (width 0.2) (type solid)) (fill no) (layer "F.SilkS"))')
    o += pads + ['\t(embedded_fonts no)', ')']
    FP[name] = dict(text="\n".join(o) + "\n", src=src, height=height, body=body)


# ------------------------------------------------------------------ Texas Instruments
p = [smd(n, -0.9, y, 0.6, 0.25, 0.05) for n, y in ((1, -1.125), (2, -0.475), (3, 0.175), (4, 0.675))]
p += [smd(n, x, 1.4, 0.25, 0.6, 0.05) for n, x in ((5, -0.5), (6, 0), (7, 0.5))]
p += [smd(n, 0.9, y, 0.6, 0.25, 0.05) for n, y in ((8, 0.675), (9, 0.175), (10, -0.475), (11, -1.125))]
p += [smd(12, 0, -0.788, 0.25, 1.825, 0.05)]
fp("VQFN-HR-12_RNX_2x3mm", p, (-1, -1.5, 1, 1.5), "TI RNX0012B land pattern 4223969/C, LMR36015 data sheet p.48 (READ)", 0.9, crtyd=(-1.45, -1.95, 1.45, 1.95), mark=(-1.4, -1.75))

p = [smd(i + 1, -4.85, -5.715 + 1.27 * i, 2.1, 0.6, 0.05) for i in range(10)] + [smd(20 - i, 4.85, -5.715 + 1.27 * i, 2.1, 0.6, 0.05) for i in range(10)]
fp("SOIC-20W_DFM", p, (-3.75, -6.4, 3.75, 6.4), "TI DFM0020A land pattern, ISOW1412 data sheet p.52 (READ); gap between the pad rows 7.6 mm", 3.55, crtyd=(-6.15, -6.65, 6.15, 6.65), mark=(-6, -6.4))

p = [smd(i + 1, -2.75, -1.905 + 1.27 * i, 1.4, 0.6, 0.05) for i in range(4)] + [smd(8 - i, 2.75, -1.905 + 1.27 * i, 1.4, 0.6, 0.05) for i in range(4)]
fp("SOIC-8_D0008B_HV", p, (-1.95, -2.45, 1.95, 2.45), "TI D0008B land pattern 4221445/C, HV / isolation option, ISO7721 data sheet p.35 (READ); gap between the pad rows 4.1 mm", 1.75, crtyd=(-3.7, -2.7, 3.7, 2.7), mark=(-3.3, -2.5))

# SON 5x6: source and gate 4 pads (1-4), drain 5-9. F1 6.255, F2/F11 4.51, F7 0.75, F4 0.675, F10 4.95, F6 0.655
x_s = 6.255 / 2 - 0.375
ys = [1.905, 0.635, -0.635, -1.905]
p = [smd(n, -x_s, -ys[n - 1], 0.75, 0.675, 0.05) for n in (1, 2, 3, 4)]
p += [smd(8 - i, 6.255 / 2 - 0.6, -ys[i], 1.2, 0.675, 0.05) for i in range(4)]
xr = 6.255 / 2 - 0.655
p += [smd(9, (xr + 6.255 / 2 - 4.95) / 2, 0, xr - (6.255 / 2 - 4.95), 4.51, 0.05)]
fp("VSONP-8_DQJ_5x6mm", p, (-3, -2.5, 3, 2.5), "TI CSD19533Q5A data sheet SLPS486A p.10, recommended PCB pattern (READ); pin 1 = source, 4 = gate", 1.05, crtyd=(-3.4, -2.75, 3.4, 2.75), mark=(-3.3, -2.55))

# ------------------------------------------------------------------ MEAN WELL: maker shows the bottom view (READ); the top view is its mirror image
for nm, W, H, pins, h, src in (
        ("IRM-30_THT", 69.5, 39, {"L": (65.5, 4.5, 1.0), "N": (65.5, 10.0, 1.0), "-V": (4, 4.5, 1.0), "+V": (4, 13.5, 1.0)}, 24, "MEAN WELL IRM-30-SPEC 2026-04-03 p.4, PCB mounting style (READ)"),
        ("IRM-60_THT", 87, 52, {"L": (81.7, 5, 1.0), "N": (81.7, 11.75, 1.0), "-V": (5.7, 40.75, 2.0), "+V": (5.7, 46.25, 2.0)}, 29.5, "MEAN WELL IRM-60-SPEC 2025-11-21 p.4, PCB mounting style (READ)")):
    fp(nm, [tht(n, -x, y, 2.3 if d == 1 else 3.6, d + 0.3) for n, (x, y, d) in pins.items()], (-W, 0, 0, H), src + "; seen from the top", h, kind="tht")

# ------------------------------------------------------------------ inductors
fp("L_Bourns_SRP6540", [smd(1, -2.775, 0, 1.85, 3.4), smd(2, 2.775, 0, 1.85, 3.4)], (-3.6, -3.25, 3.6, 3.25), "Bourns SRP6540 data sheet p.1, recommended layout: 3.70 gap, 7.40 overall, 3.40 high (READ)", 4.0, crtyd=(-4.0, -3.5, 4.0, 3.5))
fp("L_Bourns_SRN5040TA", [smd(1, -1.8, 0, 1.5, 4.2), smd(2, 1.8, 0, 1.5, 4.2)], (-2.475, -2.475, 2.475, 2.475), "Bourns SRN5040TA data sheet p.1, recommended layout: 2.1 gap, pads 1.5 x 4.2 (READ)", 4.0, crtyd=(-2.8, -2.75, 2.8, 2.75))

# ------------------------------------------------------------------ LED, two colours: left 2 and 4 (cathodes), right 1 and 3
fp("LED_Kingbright_APHB1608", [smd(n, x, y, 0.5, 0.4, 0.05) for n, x, y in ((2, -0.6, -0.35), (4, -0.6, 0.35), (1, 0.6, -0.35), (3, 0.6, 0.35))], (-0.8, -0.4, 0.8, 0.4),
   "Kingbright APHB1608CGKSEKC rev V.5A p.1, soldering pattern (READ)", 0.5, crtyd=(-1.1, -0.8, 1.1, 0.8), mark=(-1.15, -0.7))

# ------------------------------------------------------------------ connectors and switch
p = [tht(n, -4.445 + 1.27 * (8 - n), 6.35 if n % 2 else 8.89, 1.5, 0.89) for n in range(1, 9)]
p += [tht(n, x, -4.11, 1.7, 1.02) for n, x in ((12, -6.335), (11, -3.795), (10, 3.795), (9, 6.335))]
p += [tht("SH", x, 3.89, 2.6, 1.6) for x in (-7.875, 7.875)] + [npth(x, 0, 3.25) for x in (-5.715, 5.715)]
fp("RJ45_Taoglas_TMJD4012BENL_Vertical", p, (-8.075, -6.73, 8.075, 10.17), "Taoglas TMJD4012BENL SPE-22-8-042-A p.5, suggested PCB layout, top view (READ)", 17.0, crtyd=(-9.3, -7.0, 9.3, 10.4), kind="tht")

xa = {1: -2.75, 12: 2.75, **{4 + i: -1.25 + 0.5 * i for i in range(6)}}
p = [smd(f"A{n}", x, -0.867, 0.3, 0.87, 0.03) for n, x in xa.items()] + [smd(f"B{13 - n}", x, 0.867, 0.3, 0.87, 0.03) for n, x in xa.items()]
p += [tht("SH", x, 0, 1.1, (0.6, 0.85), "oval", 1.35) for x in (-5, 5)] + [npth(-3.75, 0, 0.6), npth(3.75, 0, 0.6, 0.7)]
fp("USB_C_Receptacle_GCT_USB4235_Vertical", p, (-4.45, -1.6, 4.45, 1.6), "GCT USB4235 drawing rev A 2024-08-21 sheet 2, recommended PCB layout (READ; row distance 1.73 mm measured in the vector drawing). The maker states a 1.0 mm board", 6.5,
   crtyd=(-5.8, -1.9, 5.8, 1.9), mark=(-2.75, -1.7))

fp("SW_SPDT_CK_JS102011SCQN_Vertical", [smd(2, 0, -2.75, 1, 2.5), smd(1, -2.5, 2.75, 1, 2.5), smd(3, 2.5, 2.75, 1, 2.5)], (-4.25, -1.75, 4.25, 1.75),
   "C&K JS series p.I-53, JS102011SCQN recommended layout: 8.00 overall, 3 gap, 2.5 + 2.5 (READ)", 5.5, crtyd=(-4.5, -4.25, 4.5, 4.25))

# ------------------------------------------------------------------ Phoenix Contact terminals. Pin 1 at the origin, pins along x
for n in (3, 10, 13, 15, 20):      # body and pads as KiCad's MSTBVA 2,5/n-G-5,08 (3 to 16 poles); 20 poles: same pitch continued
    e = 5.08 * (n - 1)
    fp(f"Terminal_1x{n:02d}_P5.08mm", [tht(i + 1, 5.08 * i, 0, 2.08, 1.4, "oval", 3.6) for i in range(n)], (-3.54, -4.8, e + 3.54, 3.8),
       "Phoenix Contact MSTBVA 2,5-G-5,08: pads and body of the KiCad 9 library footprint (maker page blocks automated reading: NOT VERIFIED against the maker's drawing)", 12, kind="tht")
fp("Terminal_1x06_P3.5mm", [tht(i + 1, 3.5 * i, 0, 1.8, 1.2, "oval", 3.6) for i in range(6)], (-2.45, -4.25, 19.95, 3.0),
   "Phoenix Contact MCV 1,5/6-G-3,5: pads and body of the KiCad 9 library footprint (NOT VERIFIED against the maker's drawing)", 9.2, kind="tht")
for n in (4, 8, 9, 12):
    e = 3.5 * (n - 1)
    fp(f"Terminal_2x{n:02d}_P3.5mm", [tht(i + 1, 3.5 * i, -2.75, 2.1, 1.4) for i in range(n)] + [tht(n + i + 1, 3.5 * i, 2.75, 2.1, 1.4) for i in range(n)], (-2.15, -5.3, e + 2.15, 5.3),
       "Phoenix Contact DMCV 1,5-G1-3,5 P20THR, data sheet 1818656 p.3 and 6: rows 5.5 mm apart, hole 1.4 mm, pin 0.8 x 0.8 (READ). Pins 1 to n in the row at the board edge (PROPOSED)", 10, kind="tht")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for old in os.listdir(OUT):
        if old[:-10] not in FP:
            os.remove(os.path.join(OUT, old))
    for k, v in FP.items():
        with open(os.path.join(OUT, k + ".kicad_mod"), "w", encoding="utf-8", newline="\n") as fh:
            fh.write(v["text"])
    print(f"{len(FP)} footprints written to {OUT}")
