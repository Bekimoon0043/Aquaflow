"""Build the LC-C60 compact controller concept model in Blender (run headless):

  blender -b --factory-startup --python blender_c60.py -- <out_dir> [renders] [quick]

Reuses blender_model.py (materials, helpers, LC-PLC modules) and blender_compact.py (LC-C24 housing, for
the family view). CONCEPT model for review and quotation, not manufacturing CAD.
Axes as blender_model.py: X along the DIN rail, front face at Y = -depth, Z up, rail centre Z = 0.
"""
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ARGV = list(sys.argv)
sys.argv = [a for a in sys.argv if a not in ("renders", "quick")]
import blender_compact as BC  # noqa: E402  (builds the LC-C24 scene; removed below, helpers kept)
import c60 as C  # noqa: E402
import c60_layout as L6  # noqa: E402
sys.argv = ARGV

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = os.path.abspath(ARGS[0] if ARGS else ".")
DO_RENDER = "renders" in ARGS
QUICK = "quick" in ARGS

for c in list(bpy.data.collections):
    for o in list(c.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.collections.remove(c)

BM = BC.BM
box, cyl, text, coll, M = BM.box, BM.cyl, BM.text, BM.coll, BM.M
HW, HH, HD = C.HOUSING["width"], C.HOUSING["height"], C.HOUSING["depth"]
Z0, Z1, ZT, ZB, YR, YF, BX = BC.Z0, BC.Z1, BC.ZT, BC.ZB, BC.YR, BC.YF, BC.BX
ZP = BC.ZP


def plug(name, x0, z_top, key, c, explode=0.0, variant="R"):
    """LC-C24 plug geometry with the C60 terminal table."""
    old = BC.C, BC.CL.C
    BC.C, BC.CL.C = C, C
    try:
        return BC.plug(name, x0, z_top, key, c, explode, variant)
    finally:
        BC.C, BC.CL.C = old


def housing(x0, c, variant="R", explode=0.0, flaps=True, label=True):
    e = explode
    box("C60 shell", x0, x0 + HW, -HD + 16, 0, Z0, Z1, M["body"], c, bevel=1.0)
    box("C60 top recess", x0 + 0.8, x0 + HW - 0.8, YR, -HD + 16, ZT, Z1 - 1, M["body"], c)
    box("C60 bottom recess", x0 + 0.8, x0 + HW - 0.8, YR, -HD + 16, Z0 + 1, ZB, M["body"], c)
    yc = YF - e * 2.2
    box("C60 front cover", x0 + 0.5, x0 + HW - 0.5, yc, YR + 0.5 - e * 2.2, ZB, ZT, M["panel"], c, bevel=1.2)
    for zc, nm in ((Z1 - 0.2, "top"), (Z0 + 0.2, "bottom")):
        for k in range(9):
            y = -HD + 22 + k * 7.5
            box(f"C60 vent {nm} {k}", x0 + 8, x0 + HW - 8, y - 1.2, y + 1.2, zc - 0.3, zc + 0.3, M["hole"], c)
    box("C60 stripe", x0 + 1, x0 + HW - 1, yc - 0.3, yc + 0.2, ZT - 6, ZT - 1.5, M["accent"], c)
    if label:
        text("C60 brand", "LuxuryCon", x0 + 6, yc - 0.4, ZT - 13, 4.2, M["label"], c, align="LEFT")
        text("C60 model", f"LC-C60{variant}", x0 + HW - 6, yc - 0.4, ZT - 13, 4.6, M["label"], c, align="RIGHT")
        sub = "100-240 V AC   36 DI   24 DQ relay 2 A   2 AI" if variant == "R" else "24 V DC   36 DI   24 DQ transistor   2 AI"
        text("C60 sub", sub, x0 + HW / 2, yc - 0.4, ZT - 18.5, 2.4, M["label"], c)
    box("C60 LED window", x0 + 5, x0 + HW - 5, yc - 0.35, yc, ZT - 34, ZT - 21, M["ic"], c)
    for i, (m, lab) in enumerate(((M["led_g"], "RUN"), (M["led_off"], "STOP"), (M["led_off"], "ERR"), (M["led_off"], "MAINT"), (M["blue"], "SHOW"), (M["led_g"], "BUS"))):
        box(f"C60 status {lab}", x0 + 8 + i * 5, x0 + 10 + i * 5, yc - 0.7, yc - 0.3, ZT - 24.5, ZT - 23, m, c)
    for i in range(36):
        on = (i * 7) % 5 < 3
        box(f"C60 DI LED {i}", x0 + 42 + i * 3.5, x0 + 43.4 + i * 3.5, yc - 0.7, yc - 0.3, ZT - 25, ZT - 23.6, M["led_g"] if on else M["led_off"], c)
    for i in range(24):
        on = i % 3 != 2
        box(f"C60 DQ LED {i}", x0 + 42 + i * 3.5, x0 + 43.4 + i * 3.5, yc - 0.7, yc - 0.3, ZT - 31, ZT - 29.6, M["led_y"] if on else M["led_off"], c)
    text("C60 led DI", "DI", x0 + 38, yc - 0.4, ZT - 25.2, 1.8, M["label"], c)
    text("C60 led DQ", "DQ", x0 + 38, yc - 0.4, ZT - 31.2, 1.8, M["label"], c)
    for k in range(2):
        xr = x0 + 4 + k * 18
        box(f"C60 RJ45 frame {k}", xr, xr + 16, yc - 0.8, yc + 2, ZP + 3, ZP + 17, M["rj45"], c)
        box(f"C60 RJ45 mouth {k}", xr + 2, xr + 14, yc - 0.9, yc + 1, ZP + 5, ZP + 14, M["hole"], c)
        box(f"C60 RJ45 led {k}", xr + 2, xr + 4, yc - 1.0, yc - 0.6, ZP + 15, ZP + 16.3, M["led_g"], c)
        text(f"C60 port {k}", f"X1 P{k + 1}", xr + 8, yc - 0.4, ZP + 18.5, 2.0, M["label"], c)
    box("C60 USB-C", x0 + 42, x0 + 51, yc - 0.6, yc + 1, ZP + 6, ZP + 9.2, M["rj45"], c)
    box("C60 USB-C mouth", x0 + 43, x0 + 50, yc - 0.7, yc, ZP + 6.6, ZP + 8.6, M["hole"], c)
    text("C60 usb", "USB-C", x0 + 46.5, yc - 0.4, ZP + 10.5, 1.8, M["label"], c)
    box("C60 switch slot", x0 + 42, x0 + 51, yc - 0.5, yc, ZP + 14, ZP + 18, M["hole"], c)
    box("C60 switch knob", x0 + 42.5, x0 + 46, yc - 1.6, yc, ZP + 14.5, ZP + 17.5, M["lever"], c)
    text("C60 runstop", "RUN  STOP", x0 + 46.5, yc - 0.4, ZP + 19.5, 1.8, M["label"], c)
    box("C60 option cover", x0 + 58, x0 + 100, yc - 0.5, yc, ZP + 3, ZP + 21, M["body"], c, bevel=0.4)
    text("C60 option", "OPTION X30", x0 + 79, yc - 0.7, ZP + 11, 2.2, M["label"], c)
    box("C60 microSD slot", x0 + 6, x0 + 18, yc + 2, yc + 6, ZT - 0.2, ZT + 0.3, M["hole"], c)
    pv = "R" if variant == "R" else "T"
    top, bot = L6.ROWS[pv]
    for key, x in top:
        plug(key, x0 + BX + x, Z1 - 4, key, c, e * 3, pv)
    xp, zp = (142, ZB - 6) if pv == "R" else (139, Z1 - 4)
    box("X21 lower level", x0 + BX + xp, x0 + BX + xp + L6.plug_w("X21"), YR - 14 - e * 3, YR - 11 - e * 3, zp - 16, zp - 9, M["plug"], c)
    for key, x in bot:
        plug(key, x0 + BX + x, ZB - 6, key, c, e * 3, pv)
    if label:
        for nm, xx, zz in (("L1 N PE" if variant == "R" else "L+ M FE", 11, Z1 - 1.8), ("1M I0.x  2M I1.x", 42, Z1 - 1.8), ("3M I2.x  4M I3.x  5M I4.0-I4.3", 86, Z1 - 1.8),
                           *((("5L  6L   Q2.0-Q2.7", 145, Z1 - 1.8), ("1L  2L  3L  4L   Q0.0-Q1.7", 55, Z0 + 2.2), ("L+ M AI0 AI1", 127, Z0 + 2.2), ("RS-485 / DMX", 153, Z0 + 2.2)) if variant == "R" else
                             (("L+ M AI0 AI1", 124, Z1 - 1.8), ("RS-485 / DMX", 149, Z1 - 1.8), ("1L+  2L+  Q0.0-Q1.3", 42, Z0 + 2.2), ("3L+  Q1.4-Q2.7", 125, Z0 + 2.2)))):
            text(f"C60 term {nm}", nm, x0 + xx, YR - 0.2 - e * 3, zz, 1.7, M["label"], c)
    if flaps:
        box("C60 top flap", x0 + 1, x0 + HW - 1, YF - 26 - e * 3, YF - e * 3, Z1 - 0.5, Z1 + 0.7, M["smoke"], c)
        box("C60 bottom flap", x0 + 1, x0 + HW - 1, YF - 26 - e * 3, YF - e * 3, Z0 - 0.7, Z0 + 0.5, M["smoke"], c)
    box("C60 bus R", x0 + HW - 3, x0 + HW + 0.1, -14, -4, Z0 + 10, Z0 + 26, M["bus"], c)
    for xc in (HW / 2 - 52.5, HW / 2 + 17.5):
        BM.din_clip(x0 + xc, 35, c)
    for xx in (HW / 2 - 70, HW / 2 + 70):
        for zz in (Z1 - 3, Z0 + 3):
            cyl(f"C60 lug {xx} {zz}", x0 + xx, -1.5, zz + (4 if zz > 0 else -4), 3.0, 3, "y", M["body"], c)


def BC_board(prefix, plan, x0, z_top, y, c):
    old, BC.C = BC.C, C      # heights of the C60 parts
    try:
        BC.board_from_plan(prefix, plan, x0, z_top, y, c)
    finally:
        BC.C = old


def board_a(x0, y, c, variant="R"):
    BC_board("A", L6.board_a("C60" + variant), x0, Z1 - 2, y, c)


def board_b60(x0, y, c):
    """Board B60: its own parts plus the CPU core copied from board B."""
    p = L6.board_b60()
    core = ("U10", "U11", "U12", "U13", "U14/15", "U20", "Y1/Y20", "Y2/C10")
    p.geo += [g for g in L6.CL.board_b().geo if g[0] in core]
    BC_board("B", p, x0, Z1 - 2 - (L6.J_Y - 13), y, c)


def shift(col, dx=2.0):
    for o in col.objects:
        o.location.x += dx


hero = coll("C60R hero")
housing(0, hero, "R")
board_a(0, -HD + 31, hero, "R")
shift(hero)

pair = coll("C60R and C60T")
housing(0, pair, "R", flaps=False)
housing(HW + 30, pair, "T", flaps=False)
shift(pair)

expl = coll("C60 exploded")
housing(0, expl, "R", explode=12.0, flaps=False)
board_a(0, -HD + 31, expl, "R")
board_b60(0, -HD + 31 - 14 - 12, expl)
FRONT_PARTS = ("C60 front", "C60 status", "C60 DI LED", "C60 DQ LED", "C60 RJ45", "C60 USB", "C60 switch", "C60 option", "C60 LED", "C60 stripe",
               "C60 brand", "C60 model", "C60 sub", "C60 port", "C60 led", "C60 usb", "C60 runstop")
for o in expl.objects:
    if o.name.startswith(FRONT_PARTS):
        o.location.y -= 0.045
shift(expl)

family = coll("C24 and C60 family")
old_c, BC.CL.C = BC.CL.C, BC.C      # c60_layout switched the plug table to the C60; this one is a C24
BC.housing(0, family, "R", flaps=False)
BC.CL.C = old_c
housing(BC.HW + 25, family, "R", flaps=False)
x = BC.HW + 25 + HW + 0.4
for code in ("LC-DI32", "LC-DQ32", "LC-DMX4"):
    BM.module_obj(code, x, family)
    x += 35.4
BM.din_rail(-20, x + 20, family)
FAM_W = x
shift(family)

boards = coll("C60 boards")
board_a(0, 0, boards, "R")
board_b60(0, 0, boards)
for o in boards.objects:
    if o.name.startswith("B "):
        o.location.x += 0.19
shift(boards)

VIEWS = [
    ("21_c60_hero", hero, (2000 + HW / 2, -HD / 2, 12), (0.26, -0.50, 0.20), 50, None),
    ("22_c60_front_R_T", pair, (2000 + HW + 15, -HD, 16), (0.0, -1.6, 0.0), 50, (2 * HW + 30) * BM.S * 1.15),
    ("23_c60_exploded", expl, (2000 + HW / 2, -HD - 10, 16), (0.40, -0.48, 0.22), 50, None),
    ("24_c24_c60_family", family, (2000 + FAM_W / 2, -HD / 2, 14), (0.20, -0.70, 0.28), 45, None),
    ("25_c60_boards_rear", boards, (2000 + 180, 8, 16), (0.22, 0.55, 0.20), 50, None),
]

if __name__ == "__main__":
    cam = BM.setup_render()
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "LC-C60_concept.blend"))
    for cc in bpy.data.collections:
        lc = bpy.context.view_layer.layer_collection.children.get(cc.name)
        lc.exclude = cc.name != "C24 and C60 family"
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "LC-C24_C60_family.glb"), use_active_collection=False, use_visible=True, export_apply=True)
    if DO_RENDER:
        os.makedirs(os.path.join(OUT, "renders"), exist_ok=True)
        if QUICK:
            bpy.context.scene.render.resolution_percentage = 35
            bpy.context.scene.cycles.samples = 12
        for name, c, tgt, off, lens, ortho in VIEWS:
            cam["off"] = off
            BM.frame(c, cam, Vector(tgt) * BM.S, lens, ortho)
            bpy.context.scene.render.filepath = os.path.join(OUT, "renders", name + ".png")
            bpy.ops.render.render(write_still=True)
            print("RENDERED", name)
    print("DONE")
