"""Build the LC-C24 compact controller concept model in Blender (run headless):

  blender -b --factory-startup --python blender_compact.py -- <out_dir> [renders] [quick]

Reuses the helpers and the module geometry of blender_model.py (LC-PLC family). CONCEPT model for
review and quotation: outer dimensions and part placement are proposals, not manufacturing CAD.
Axes as blender_model.py: X along the DIN rail, front face at Y = -depth, Z up, rail centre Z = 0.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ARGV = list(sys.argv)
sys.argv = [a for a in sys.argv if a not in ("renders", "quick")]   # keep blender_model from rendering its own views
import blender_model as BM  # noqa: E402  (builds the LC-PLC scene; removed below)
import compact as C  # noqa: E402
import compact_layout as CL  # noqa: E402
sys.argv = ARGV

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = os.path.abspath(ARGS[0] if ARGS else ".")
DO_RENDER = "renders" in ARGS
QUICK = "quick" in ARGS

# remove the LC-PLC family scene built on import; keep materials and helpers
for c in list(bpy.data.collections):
    for o in list(c.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.collections.remove(c)

box, cyl, text, coll, M, mat = BM.box, BM.cyl, BM.text, BM.coll, BM.M, BM.mat
M["smoke"] = mat("Smoked flap", (0.05, 0.06, 0.07), 0.0, 0.15, alpha=0.45)
M["body"] = mat("Housing anthracite", (0.05, 0.055, 0.06), 0.0, 0.7)
M["panel"] = mat("Front panel graphite", (0.07, 0.075, 0.085), 0.0, 0.65)
M["blue"] = mat("LED blue", (0.1, 0.3, 0.9), 0.0, 0.3, emit=(0.1, 0.3, 1.0))

HW, HH, HD = C.HOUSING["width"], C.HOUSING["height"], C.HOUSING["depth"]
Z0, Z1 = -HH / 2, HH / 2
ZT, ZB = 37.0, -35.0          # top / bottom of the centre panel
YR = -HD + 15                 # recessed terminal face
YF = -HD                      # centre panel face
BX = 2.0                      # board A x offset in the housing


def plug(name, x0, z_top, key, c, explode=0.0, variant="R"):
    """Front-facing push-in plug on the recessed face: one or two levels of wire entries with levers."""
    t = C.TERMINALS[key]
    lv = t.get("levels", 1)
    pins = t.get(variant, t["R"])
    per = len(pins) // lv
    w = CL.plug_w(key)
    zh = 6.5 * lv + 3
    y1 = YR - explode
    y0 = y1 - 11 - 3 * (lv - 1)
    box(f"{name} body", x0, x0 + w, y0, y1, z_top - zh, z_top, M["plug"], c, bevel=0.5)
    for L in range(lv):
        zc = z_top - 4 - L * 6.5
        yl = y0 + 3 * L if lv == 2 else y0
        for i in range(per):
            xc = x0 + 1.8 + t["pitch"] * (i + 0.5)
            cyl(f"{name} hole {L}-{i}", xc, yl - 0.05, zc - 1.2, min(1.2, t["pitch"] * 0.3), 1.0, "y", M["hole"], c, 12)
            box(f"{name} lever {L}-{i}", xc - t["pitch"] * 0.32, xc + t["pitch"] * 0.32, yl - 0.6, yl + 0.4, zc + 0.6, zc + 2.0, M["lever"], c)
    return w


def housing(x0, c, variant="R", explode=0.0, flaps=True, label=True):
    e = explode
    # rear shell and sides
    box("C24 shell", x0, x0 + HW, -HD + 16 + e * 0, 0, Z0, Z1, M["body"], c, bevel=1.0)
    # recessed terminal faces (top and bottom) and centre panel
    box("C24 top recess", x0 + 0.8, x0 + HW - 0.8, YR, -HD + 16, ZT, Z1 - 1, M["body"], c)
    box("C24 bottom recess", x0 + 0.8, x0 + HW - 0.8, YR, -HD + 16, Z0 + 1, ZB, M["body"], c)
    yc = YF - e * 2.2
    box("C24 front cover", x0 + 0.5, x0 + HW - 0.5, yc, YR + 0.5 - e * 2.2, ZB, ZT, M["panel"], c, bevel=1.2)
    # vents on top and bottom faces
    for zc, nm in ((Z1 - 0.2, "top"), (Z0 + 0.2, "bottom")):
        for k in range(9):
            y = -HD + 22 + k * 7.5
            box(f"C24 vent {nm} {k}", x0 + 8, x0 + HW - 8, y - 1.2, y + 1.2, zc - 0.3, zc + 0.3, M["hole"], c)
    # brand stripe, labels
    box("C24 stripe", x0 + 1, x0 + HW - 1, yc - 0.3, yc + 0.2, ZT - 6, ZT - 1.5, M["accent"], c)
    if label:
        text("C24 brand", "LuxuryCon", x0 + 6, yc - 0.4, ZT - 13, 4.2, M["label"], c, align="LEFT")
        text("C24 model", f"LC-C24{variant}", x0 + HW - 6, yc - 0.4, ZT - 13, 4.6, M["label"], c, align="RIGHT")
        sub = "100-240 V AC  14 DI  10 DQ relay  2 AI" if variant == "R" else "24 V DC  14 DI  10 DQ transistor  2 AI"
        text("C24 sub", sub, x0 + HW / 2, yc - 0.4, ZT - 18.5, 2.4, M["label"], c)
    # LED window: status + I/O
    box("C24 LED window", x0 + 5, x0 + HW - 5, yc - 0.35, yc, ZT - 33, ZT - 21, M["ic"], c)
    for i, (m, lab) in enumerate(((M["led_g"], "RUN"), (M["led_off"], "STOP"), (M["led_off"], "ERR"), (M["led_off"], "MAINT"), (M["blue"], "SHOW"), (M["led_g"], "BUS"))):
        box(f"C24 status {lab}", x0 + 8 + i * 5, x0 + 10 + i * 5, yc - 0.7, yc - 0.3, ZT - 24.5, ZT - 23, m, c)
    for i in range(14):
        on = i % 3 != 1
        box(f"C24 DI LED {i}", x0 + 40 + i * 4, x0 + 41.6 + i * 4, yc - 0.7, yc - 0.3, ZT - 25, ZT - 23.6, M["led_g"] if on else M["led_off"], c)
    for i in range(10):
        on = i % 2 == 0
        box(f"C24 DQ LED {i}", x0 + 40 + i * 4, x0 + 41.6 + i * 4, yc - 0.7, yc - 0.3, ZT - 30.5, ZT - 29.1, M["led_y"] if on else M["led_off"], c)
    text("C24 led DI", "DI", x0 + 36, yc - 0.4, ZT - 25.2, 1.8, M["label"], c)
    text("C24 led DQ", "DQ", x0 + 36, yc - 0.4, ZT - 30.7, 1.8, M["label"], c)
    # Ethernet, USB-C, switch, option slot cover
    for k in range(2):
        xr = x0 + 4 + k * 18
        box(f"C24 RJ45 frame {k}", xr, xr + 16, yc - 0.8, yc + 2, ZB + 3, ZB + 17, M["rj45"], c)
        box(f"C24 RJ45 mouth {k}", xr + 2, xr + 14, yc - 0.9, yc + 1, ZB + 5, ZB + 14, M["hole"], c)
        box(f"C24 RJ45 led {k}", xr + 2, xr + 4, yc - 1.0, yc - 0.6, ZB + 15, ZB + 16.3, M["led_g"], c)
        text(f"C24 port {k}", f"X1 P{k + 1}", xr + 8, yc - 0.4, ZB + 18.5, 2.0, M["label"], c)
    box("C24 USB-C", x0 + 42, x0 + 51, yc - 0.6, yc + 1, ZB + 6, ZB + 9.2, M["rj45"], c)
    box("C24 USB-C mouth", x0 + 43, x0 + 50, yc - 0.7, yc, ZB + 6.6, ZB + 8.6, M["hole"], c)
    text("C24 usb", "USB-C", x0 + 46.5, yc - 0.4, ZB + 10.5, 1.8, M["label"], c)
    box("C24 switch slot", x0 + 42, x0 + 51, yc - 0.5, yc, ZB + 14, ZB + 18, M["hole"], c)
    box("C24 switch knob", x0 + 42.5, x0 + 46, yc - 1.6, yc, ZB + 14.5, ZB + 17.5, M["lever"], c)
    text("C24 runstop", "RUN  STOP", x0 + 46.5, yc - 0.4, ZB + 19.5, 1.8, M["label"], c)
    box("C24 option cover", x0 + 58, x0 + HW - 5, yc - 0.5, yc, ZB + 3, ZB + 21, M["body"], c, bevel=0.4)
    text("C24 option", "OPTION X30", x0 + (58 + HW - 5) / 2, yc - 0.7, ZB + 11, 2.2, M["label"], c)
    # microSD slot at the top edge of the centre panel (behind the top flap)
    box("C24 microSD slot", x0 + 6, x0 + 18, yc + 2, yc + 6, ZT - 0.2, ZT + 0.3, M["hole"], c)
    # terminal plugs: top row X10 X11 X12, bottom row X13 X20/21
    pv = "R" if variant == "R" else "T"
    plug("X10", x0 + BX + 1, Z1 - 4, "X10", c, e * 3, pv)
    plug("X11", x0 + BX + 30, Z1 - 4, "X11", c, e * 3, pv)
    plug("X12", x0 + BX + 66, Z1 - 4, "X12", c, e * 3, pv)
    plug("X13", x0 + BX + 1, ZB - 6, "X13", c, e * 3, pv)
    plug("X20", x0 + BX + 76, ZB - 6, "X20", c, e * 3, pv)
    box("X21 lower level", x0 + BX + 76, x0 + BX + 76 + CL.plug_w("X21"), YR - 14 - e * 3, YR - 11 - e * 3, ZB - 22, ZB - 15, M["plug"], c)
    if label:
        for nm, xx, zz in (("L1 N PE" if variant == "R" else "L+ M FE", 10, Z1 - 1.8), ("DI  1M  I0.0-I0.5  2M  I0.6-I1.5", 48, Z1 - 1.8), ("L+ M AI0 AI1 AIM FE", 80, Z1 - 1.8),
                           ("DQ  1L  Q0.0-Q0.3  2L  Q0.4-Q0.7  3L  Q1.0 Q1.1", 37, Z0 + 2.2), ("RS-485 / DMX", 86, Z0 + 2.2)):
            text(f"C24 term {nm}", nm, x0 + xx, YR - 0.2 - e * 3, zz, 1.7, M["label"], c)
    # flaps (open, horizontal) - smoked
    if flaps:
        box("C24 top flap", x0 + 1, x0 + HW - 1, YF - 26 - e * 3, YF - e * 3, Z1 - 0.5, Z1 + 0.7, M["smoke"], c)
        box("C24 bottom flap", x0 + 1, x0 + HW - 1, YF - 26 - e * 3, YF - e * 3, Z0 - 0.7, Z0 + 0.5, M["smoke"], c)
    # right-side LC-BUS connector (rear bottom), DIN clip, screw lugs
    box("C24 bus R", x0 + HW - 3, x0 + HW + 0.1, -14, -4, Z0 + 10, Z0 + 26, M["bus"], c)
    BM.din_clip(x0 + HW / 2 - 17.5, 35, c)
    for zz in (Z1 - 3, Z0 + 3):
        cyl(f"C24 lug {zz}", x0 + HW / 2, -1.5, zz + (4 if zz > 0 else -4), 3.0, 3, "y", M["body"], c)


def board_a(x0, y, c, variant="R"):
    """Board A at y (front face), parts: headers on the front, tall parts on the rear."""
    W, H = C.BOARDS["A"]["size"]
    xb, zt = x0 + BX, Z1 - 2
    box("A PCB", xb, xb + W, y, y + 1.6, zt - H, zt, M["pcb"], c)

    def P(name, x, yy, w, h, d, m, front=True):   # x, yy: placement-plan mm (from top-left), d = height
        if front:
            box(f"A {name}", xb + x, xb + x + w, y - d, y, zt - yy - h, zt - yy, m, c)
        else:
            box(f"A {name}", xb + x, xb + x + w, y + 1.6, y + 1.6 + d, zt - yy - h, zt - yy, m, c)
    for key, x, yy in (("X10", 1, 1), ("X11", 30, 1), ("X12", 66, 1), ("X13", 1, 109), ("X20", 76, 109)):
        P(f"header {key}", x, yy, CL.plug_w(key), 11, 6, M["bus"])
    P("J60", 24, 40, 36, 5, 5, M["bus"]); P("J61", 62, 40, 36, 5, 5, M["bus"])
    for i in range(6):
        P(f"ISO1211 {i}", 29 + i * 4.6, 15, 4, 5, 1.6, M["ic"])
    for i in range(8):
        P(f"ISO1211 {6 + i}", 29 + i * 4.1, 21, 3.4, 4.5, 1.6, M["ic"])
    P("eFuses", 76, 47, 14, 7, 1.4, M["ic"], False)
    P("bucks", 78, 14, 20, 9, 4, M["xfmr"], False)
    P("bulk cap", 76, 27, 10, 10, 12, M["elcap"], False)
    P("iso RS-485", 76, 92, 22, 8, 2.5, M["ic"])
    if variant == "R":
        P("PS1 AC/DC module", 2, 30, 69.5, 39, 24, M["xfmr"], False)
        P("fuse + varistor", 2, 15, 11, 13, 9, M["elcap"], False)
        for k in range(10):
            P(f"relay K{k + 1}", 3 + k * 6.6, 76, 5, 28, 15.7, M["relay"], False)
        P("relay drivers", 22, 66, 22, 6, 1.4, M["ic"])
    else:
        P("ideal diode", 13, 15, 10, 8, 1.4, M["ic"])
        P("isolators", 6, 80, 30, 9, 1.6, M["ic"])
        P("MOSFETs", 18, 92, 24, 10, 1.6, M["ic"], False)
        P("TPS274C65", 44, 92, 8, 7, 1.2, M["ic"])
        P("TPS272C45", 54, 92, 7, 7, 1.2, M["ic"])
        P("gate drivers", 4, 92, 12, 6, 1.4, M["ic"])


def board_b(x0, y, c):
    W, H = C.BOARDS["B"]["size"]
    xb, zt = x0 + BX, ZT - 1
    box("B PCB", xb, xb + W, y, y + 1.6, zt - H, zt, M["pcb"], c)

    def P(name, x, yy, w, h, d, m, front=True):
        if front:
            box(f"B {name}", xb + x, xb + x + w, y - d, y, zt - yy - h, zt - yy, m, c)
        else:
            box(f"B {name}", xb + x, xb + x + w, y + 1.6, y + 1.6 + d, zt - yy - h, zt - yy, m, c)
    P("RJ45 P1", 2, 42, 16, 22, 13.5, M["rj45"]); P("RJ45 P2", 20, 42, 16, 22, 13.5, M["rj45"])
    P("USB-C", 40, 52, 10, 5, 7, M["rj45"]); P("RUN/STOP", 40, 44, 10, 5, 4, M["lever"])
    P("option slot", 62, 42, 18, 4, 6, M["bus"]); P("microSD", 3, 0.5, 15, 1.8, 2, M["rj45"])
    for i in range(32):
        P(f"LED {i}", 40 + (i % 16) * 3.5, 4 + (i // 16) * 6, 1.6, 0.8, 0.6, M["led_g"] if i % 3 else M["led_y"])
    P("STM32H563", 42, 20, 16, 16, 1.6, M["ic"], False)
    P("Ethernet switch", 20, 24, 10, 10, 1.6, M["ic"], False)
    P("QSPI", 62, 20, 6, 5, 1.2, M["ic"], False); P("FRAM", 70, 20, 6, 5, 1.2, M["ic"], False)
    P("secure element", 78, 20, 4, 4, 0.8, M["ic"], False); P("LED drivers", 62, 28, 14, 5, 1.2, M["ic"], False)
    P("J60", 24, 13, 36, 5, 6, M["bus"], False); P("J61", 62, 13, 36, 5, 6, M["bus"], False)
    P("RTC backup cell", 32, 30, 7, 6, 5, M["elcap"], False)


# ------------------------------------------------------------------ scenes
hero = coll("C24R hero")
housing(0, hero, "R")
board_a(0, -HD + 25, hero, "R")
for o in hero.objects:
    o.location.x += 2.0

pair = coll("C24R and C24T")
housing(0, pair, "R", flaps=False)
housing(HW + 30, pair, "T", flaps=False)
for o in pair.objects:
    o.location.x += 2.0

expl = coll("C24 exploded")
housing(0, expl, "R", explode=12.0, flaps=False)
before = set(expl.objects)
board_a(0, -HD + 25, expl, "R")
board_b(0, -HD + 25 - 14 - 12, expl)
for o in expl.objects:
    if o.name.startswith("C24 front") or o.name.startswith("C24 status") or o.name.startswith("C24 DI LED") or o.name.startswith("C24 DQ LED") \
            or o.name.startswith("C24 RJ45") or o.name.startswith("C24 USB") or o.name.startswith("C24 switch") or o.name.startswith("C24 option") \
            or o.name.startswith("C24 LED") or o.name.startswith("C24 stripe") or o.name.startswith("C24 brand") or o.name.startswith("C24 model") \
            or o.name.startswith("C24 sub") or o.name.startswith("C24 port") or o.name.startswith("C24 led") or o.name.startswith("C24 usb") or o.name.startswith("C24 runstop"):
        o.location.y -= 0.045
for o in expl.objects:
    o.location.x += 2.0

system = coll("C24 with modules")
housing(0, system, "R")
x = HW + 0.4
for code in ("LC-DI32", "LC-DQ32", "LC-DMX4"):
    BM.module_obj(code, x, system)
    x += 35.4
BM.din_rail(-20, x + 20, system)
SYS_W = x
for o in system.objects:
    o.location.x += 2.0

boards = coll("C24 boards")
board_a(0, 0, boards, "R")
board_b(0, 0, boards)
for o in boards.objects:
    if o.name.startswith("B "):
        o.location.x += 0.115
        o.location.z += 0.0
for o in boards.objects:
    o.location.x += 2.0

VIEWS = [
    ("11_c24_hero", hero, (2000 + HW / 2, -HD / 2, -5), (0.22, -0.40, 0.17), 50, None),
    ("12_c24_front_R_T", pair, (2000 + HW + 15, -HD, 0), (0.0, -1.2, 0.0), 50, (2 * HW + 30) * BM.S * 1.18),
    ("13_c24_exploded", expl, (2000 + HW / 2, -HD - 10, 0), (0.32, -0.38, 0.18), 50, None),
    ("14_c24_with_modules", system, (2000 + SYS_W / 2, -HD / 2, 0), (0.16, -0.52, 0.22), 45, None),
    ("15_c24_boards_rear", boards, (2000 + 110, 8, 0), (0.16, 0.40, 0.16), 50, None),
    ("16_c24_right_side", hero, (2000 + HW, -HD / 2, -10), (0.40, 0.12, 0.12), 50, None),
]

if __name__ == "__main__":
    cam = BM.setup_render()
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "LC-C24_concept.blend"))
    for cc in bpy.data.collections:
        lc = bpy.context.view_layer.layer_collection.children.get(cc.name)
        lc.exclude = cc.name != "C24 with modules"
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "LC-C24_with_modules.glb"), use_active_collection=False, use_visible=True, export_apply=True)
    if DO_RENDER:
        os.makedirs(os.path.join(OUT, "renders"), exist_ok=True)
        if QUICK:
            bpy.context.scene.render.resolution_percentage = 35
            bpy.context.scene.cycles.samples = 12
        for name, c, tgt, off, lens, ortho in VIEWS:
            t = Vector(tgt) * BM.S
            cam["off"] = off
            BM.frame(c, cam, t, lens, ortho)
            bpy.context.scene.render.filepath = os.path.join(OUT, "renders", name + ".png")
            bpy.ops.render.render(write_still=True)
            print("RENDERED", name)
    print("DONE")
