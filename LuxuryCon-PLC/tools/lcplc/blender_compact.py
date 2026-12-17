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
Z0, Z1 = -C.RAIL_UP, HH - C.RAIL_UP      # rail centre at Z = 0, as the modules
ZT, ZB = Z1 - 25.5, Z0 + 27.5  # top / bottom of the centre panel
ZP = ZT - 72                  # lower edge of the CPU board area (ports)
YR = -HD + 15                 # recessed terminal face
YF = -HD                      # centre panel face
BX = 2.0                      # board A x offset in the housing


def plug(name, x0, z_top, key, c, explode=0.0, variant="R"):
    """Front-facing push-in plug on the recessed face: one or two levels of wire entries with levers."""
    t = C.TERMINALS[key]
    lv = t.get("levels", 1)
    pins = t.get(variant, t["R"])
    per = len(pins) // lv
    w = CL.plug_w(key, variant)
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
        box(f"C24 RJ45 frame {k}", xr, xr + 16, yc - 0.8, yc + 2, ZP + 3, ZP + 17, M["rj45"], c)
        box(f"C24 RJ45 mouth {k}", xr + 2, xr + 14, yc - 0.9, yc + 1, ZP + 5, ZP + 14, M["hole"], c)
        box(f"C24 RJ45 led {k}", xr + 2, xr + 4, yc - 1.0, yc - 0.6, ZP + 15, ZP + 16.3, M["led_g"], c)
        text(f"C24 port {k}", f"X1 P{k + 1}", xr + 8, yc - 0.4, ZP + 18.5, 2.0, M["label"], c)
    box("C24 USB-C", x0 + 42, x0 + 51, yc - 0.6, yc + 1, ZP + 6, ZP + 9.2, M["rj45"], c)
    box("C24 USB-C mouth", x0 + 43, x0 + 50, yc - 0.7, yc, ZP + 6.6, ZP + 8.6, M["hole"], c)
    text("C24 usb", "USB-C", x0 + 46.5, yc - 0.4, ZP + 10.5, 1.8, M["label"], c)
    box("C24 switch slot", x0 + 42, x0 + 51, yc - 0.5, yc, ZP + 14, ZP + 18, M["hole"], c)
    box("C24 switch knob", x0 + 42.5, x0 + 46, yc - 1.6, yc, ZP + 14.5, ZP + 17.5, M["lever"], c)
    text("C24 runstop", "RUN  STOP", x0 + 46.5, yc - 0.4, ZP + 19.5, 1.8, M["label"], c)
    box("C24 option cover", x0 + 58, x0 + HW - 5, yc - 0.5, yc, ZP + 3, ZP + 21, M["body"], c, bevel=0.4)
    text("C24 option", "OPTION X30", x0 + (58 + HW - 5) / 2, yc - 0.7, ZP + 11, 2.2, M["label"], c)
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


def board_from_plan(prefix, plan, x0, z_top, y, c):
    """Build a board from its placement plan (compact_layout / c60_layout), so model and plan cannot differ."""
    xb = x0 + BX
    box(f"{prefix} PCB", xb, xb + plan.W, y, y + 1.6, z_top - plan.H, z_top, M["pcb"], c)

    def height(ref, kind):
        for k, h in (("X50", 7), ("X51", 2), ("X", 12), ("PS1", C.PS1_H if hasattr(C, "PS1_H") else 24), ("C11", 25), ("C2", 14), ("C3", 14), ("F1", 3), ("RV1", 18.5), ("U5/U6", 4), ("J", 5), ("S1", 4), ("LED", 0.8)):
            if ref in ("X1", "X2"):
                return 17
            if ref.startswith(k):
                return h
        return {"relay": 15.7, "iso": 1.8, "mcu": 1.6, "ic": 1.5, "passive": 1.2, "pwr": 2.0, "conn": 0.8, "mech": 2.0}[kind]
    mats = {"relay": M["relay"], "conn": M["bus"], "pwr": M["xfmr"], "passive": M["lever"], "mech": M["lever"]}
    for ref, side, x, yy, w, h, kind in plan.geo:
        if ref in ("Label", "CPU core"):
            continue
        m = M["elcap"] if ref in ("C2", "C3", "C11", "F1/RV1") else M["rj45"] if (ref in ("X1", "X2") or ref.startswith(("X50", "X51"))) else mats.get(kind, M["ic"])
        z0, z1 = z_top - yy - h, z_top - yy
        d = height(ref, kind)
        if ref.startswith("LED"):
            n = max(1, int(w / 3.5))
            for row in range(2 if ref == "LED" else 1):
                for i in range(n):
                    box(f"{prefix} {ref} {row}-{i}", xb + x + i * 3.5, xb + x + i * 3.5 + 1.6, y - d, y, z1 - 1.5 - row * 6, z1 - 0.7 - row * 6, M["led_y"] if "DQ" in ref or row else M["led_g"], c)
        elif side == "F":
            box(f"{prefix} {ref}", xb + x, xb + x + w, y - d, y, z0, z1, m, c)
        else:
            box(f"{prefix} {ref}", xb + x, xb + x + w, y + 1.6, y + 1.6 + d, z0, z1, m, c)


YA = -HD + 31      # board A front face; P2: 6 mm further back than P1 (the vertical RJ45 is 17 mm high)


def board_a(x0, y, c, variant="R"):
    board_from_plan("A", CL.board_a("C24" + variant), x0, Z1 - 2, y, c)


def board_b(x0, y, c):
    board_from_plan("B", CL.board_b(), x0, Z1 - 2 - (CL.J_Y - 13), y, c)


# ------------------------------------------------------------------ scenes
hero = coll("C24R hero")
housing(0, hero, "R")
board_a(0, YA, hero, "R")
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
board_a(0, YA, expl, "R")
board_b(0, YA - 14 - 12, expl)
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
    ("11_c24_hero", hero, (2000 + HW / 2, -HD / 2, 12), (0.25, -0.46, 0.20), 50, None),
    ("12_c24_front_R_T", pair, (2000 + HW + 15, -HD, 16), (0.0, -1.2, 0.0), 50, (2 * HW + 30) * BM.S * 1.18),
    ("13_c24_exploded", expl, (2000 + HW / 2, -HD - 10, 16), (0.36, -0.43, 0.20), 50, None),
    ("14_c24_with_modules", system, (2000 + SYS_W / 2, -HD / 2, 14), (0.16, -0.52, 0.22), 45, None),
    ("15_c24_boards_rear", boards, (2000 + 110, 8, 16), (0.18, 0.45, 0.18), 50, None),
    ("16_c24_right_side", hero, (2000 + HW, -HD / 2, 10), (0.45, 0.14, 0.14), 50, None),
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
