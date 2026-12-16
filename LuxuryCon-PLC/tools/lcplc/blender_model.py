"""Build the LC-PLC concept model in Blender (run headless):

  blender -b --factory-startup --python blender_model.py -- <out_dir> [renders]

Geometry comes from family.py. This is a CONCEPT model for review and quotation: housing outer
dimensions and part placement are proposals, not manufacturing CAD.
Axes: X along the DIN rail (mm), Y towards the viewer is negative (front face at -depth), Z up, rail centre at Z=0.
"""
import math
import os
import sys

import bpy
import bmesh
from mathutils import Matrix
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import family as F  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = os.path.abspath(ARGS[0] if ARGS else ".")
DO_RENDER = "renders" in ARGS
os.makedirs(OUT, exist_ok=True)
S = 0.001  # model in metres, numbers in mm

H = F.HOUSING
HT, DP, WALL = H["height"], H["depth"], H["wall"]

# ------------------------------------------------------------------ scene and materials
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 1.0


def mat(name, rgb, metal=0.0, rough=0.5, emit=None, alpha=1.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = 6.0
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
    m.diffuse_color = (*rgb, 1)
    return m


M = {
    "alu": mat("Anodised aluminium", (0.16, 0.17, 0.19), 0.85, 0.38),
    "cover": mat("Front cover PC-ABS", (0.06, 0.065, 0.075), 0.0, 0.55),
    "accent": mat("Accent teal", (0.0, 0.42, 0.48), 0.0, 0.4),
    "label": mat("Label white", (0.85, 0.87, 0.88), 0.0, 0.6),
    "plug": mat("Plug grey", (0.55, 0.57, 0.6), 0.0, 0.5),
    "lever": mat("Push lever orange", (0.95, 0.42, 0.05), 0.0, 0.45),
    "hole": mat("Wire hole", (0.01, 0.01, 0.01), 0.0, 0.9),
    "pcb": mat("PCB green", (0.02, 0.22, 0.12), 0.0, 0.35),
    "ic": mat("IC black", (0.03, 0.03, 0.035), 0.0, 0.4),
    "cap": mat("Ceramic tan", (0.62, 0.5, 0.33), 0.0, 0.5),
    "elcap": mat("Electrolytic", (0.08, 0.15, 0.35), 0.3, 0.4),
    "relay": mat("Relay blue", (0.08, 0.25, 0.65), 0.0, 0.45),
    "xfmr": mat("Transformer white", (0.85, 0.85, 0.82), 0.0, 0.5),
    "tin": mat("Tin", (0.75, 0.75, 0.75), 0.9, 0.3),
    "copper": mat("Gold pads", (0.85, 0.65, 0.25), 1.0, 0.25),
    "led_g": mat("LED green", (0.1, 0.9, 0.2), 0.0, 0.3, emit=(0.05, 1.0, 0.15)),
    "led_off": mat("LED off", (0.12, 0.2, 0.12), 0.0, 0.3),
    "led_r": mat("LED red", (0.9, 0.1, 0.05), 0.0, 0.3, emit=(1.0, 0.05, 0.02)),
    "led_y": mat("LED amber", (0.9, 0.6, 0.05), 0.0, 0.3, emit=(1.0, 0.6, 0.02)),
    "rail": mat("DIN rail zinc", (0.7, 0.72, 0.74), 1.0, 0.3),
    "rj45": mat("RJ45 metal", (0.6, 0.6, 0.62), 1.0, 0.3),
    "bus": mat("Bus connector", (0.2, 0.2, 0.22), 0.0, 0.5),
    "floor": mat("Backplate", (0.82, 0.83, 0.85), 0.2, 0.6),
}


def coll(name, parent=None):
    c = bpy.data.collections.new(name)
    (parent or scene.collection).children.link(c)
    return c


_BOX = {}


def _unit_box():
    if "box" not in _BOX:
        me = bpy.data.meshes.new("unit_box")
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); bm.to_mesh(me); bm.free()
        _BOX["box"] = me
    return _BOX["box"]


def box(name, x0, x1, y0, y1, z0, z1, m, c, bevel=0.0):
    """Axis-aligned box between corners, mm. Built from mesh data (no bpy.ops: fast)."""
    me = _unit_box().copy()
    me.transform(Matrix.Diagonal(((x1 - x0) * S, (y1 - y0) * S, (z1 - z0) * S, 1.0)))
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    o.location = ((x0 + x1) / 2 * S, (y0 + y1) / 2 * S, (z0 + z1) / 2 * S)
    if bevel:
        mod = o.modifiers.new("bevel", "BEVEL")
        mod.width = bevel * S
        mod.segments = 2
    c.objects.link(o)
    return o


def cyl(name, x, y, z, r, length, axis, m, c, verts=24):
    rot = {"x": (0, math.pi / 2, 0), "y": (math.pi / 2, 0, 0), "z": (0, 0, 0)}[axis]
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r * S, radius2=r * S, depth=length * S)
    bm.to_mesh(me); bm.free()
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    o.location = (x * S, y * S, z * S)
    o.rotation_euler = rot
    c.objects.link(o)
    return o


def text(name, s, x, y, z, size, m, c, rot=(math.pi / 2, 0, 0), align="CENTER"):
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = s
    cu.size = size * S
    cu.align_x = align
    cu.extrude = 0.05 * S
    o = bpy.data.objects.new(name, cu)
    o.location = (x * S, y * S, z * S)
    o.rotation_euler = rot
    o.data.materials.append(m)
    c.objects.link(o)
    return o


# ------------------------------------------------------------------ parts of a module
def plug_block(code, x0, w, c, explode=0.0):
    """Front plug: one or two levels of push-in terminals with orange levers."""
    p = F.PLUGS[F.module(code)["plug"]]
    levels = 2 if p["poles"] >= 40 or code in ("LC-DR16", "LC-DR8") else 1
    per = p["poles"] // levels
    pitch = p["pitch"]
    length = per * pitch + 6
    z1 = -HT / 2 + 8 + length
    z0 = -HT / 2 + 8
    y_front = -DP - F.HOUSING["plug_depth"] - explode
    pw = min(w - 6, 26.0 if levels == 2 else 14.0)
    cx = x0 + w / 2
    body = box(f"{code} plug body", cx - pw / 2, cx + pw / 2, y_front, -DP + 2 - explode, z0, z1, M["plug"], c, bevel=0.6)
    for lv in range(levels):
        xc = cx - pw / 4 if levels == 2 else cx
        xc = xc + (pw / 2 if lv == 1 else 0) if levels == 2 else xc
        yoff = 0 if lv == 0 else 5
        for i in range(per):
            z = z1 - 4 - i * pitch
            box(f"{code} lever {lv}-{i}", xc - 2.6, xc + 2.6, y_front - 0.6 + yoff, y_front + 2 + yoff, z - pitch * 0.18, z + pitch * 0.18, M["lever"], c)
            cyl(f"{code} hole {lv}-{i}", xc, y_front - 0.1 + yoff, z - pitch * 0.42 + 0.3, min(1.1, pitch * 0.3), 1.6, "y", M["hole"], c, 12)
    return z1


def din_clip(x0, w, c):
    box("DIN clip", x0 + 4, x0 + w - 4, -2, 0, -HT / 2 + 6, -HT / 2 + 26, M["cover"], c)
    box("DIN latch", x0 + w / 2 - 5, x0 + w / 2 + 5, -1, 0.5, -HT / 2 - 3, -HT / 2 + 6, M["lever"], c)


def leds(code, x0, w, ztop, n, y, c):
    cols = 2 if n > 9 else 1
    rows = math.ceil(n / cols)
    pitch = min(3.0, (ztop - 6) / max(rows, 1))
    for i in range(n):
        col, row = divmod(i, rows)
        xc = x0 + w / 2 + (col - (cols - 1) / 2) * 7
        z = ztop - row * pitch
        on = (i * 7 + len(code)) % 3 != 0
        box(f"{code} LED {i}", xc - 0.9, xc + 0.9, y - 0.6, y, z - 0.7, z + 0.7, M["led_g"] if on else M["led_off"], c)


def board(code, x0, w, c, explode=0.0, side_shift=0.0):
    """Main PCB standing vertical, parts on its +X face. Returns the board's X of the component face."""
    fam = F.module(code)["family"]
    pw, ph = H["pcb_main"][1], H["pcb_main"][0]
    xb = x0 + 6.0 + side_shift
    y0, y1 = -DP + 7 - explode * 0.2, -DP + 7 + pw - explode * 0.2
    z0, z1 = -ph / 2, ph / 2
    box(f"{code} PCB", xb, xb + H["pcb_thickness"], y0, y1, z0, z1, M["pcb"], c)
    xf = xb + H["pcb_thickness"]

    def part(name, y, z, dy, dz, hx, m):
        return box(f"{code} {name}", xf, xf + hx, y - dy / 2, y + dy / 2, z - dz / 2, z + dz / 2, m, c)

    # common: front header, bus connectors at rear bottom, module MCU, isolated DC-DC, isolators, CAN transceiver
    part("front header", y0 + 4, -10, 7, 78, 8, M["bus"])
    part("bus conn L", y1 - 6, -HT / 2 + 18, 8, 16, 7, M["bus"])
    part("MCU STM32G0B1", y1 - 22, -30, 9, 9, 1.4, M["ic"])
    part("CAN transceiver", y1 - 10, -36, 5, 4, 1.4, M["ic"])
    part("isolated DC-DC transformer", y1 - 34, 34, 13, 12, 9, M["xfmr"])
    part("isolator", y1 - 40, 8, 6, 10, 2, M["ic"])
    part("bulk cap", y1 - 14, 34, 10, 10, 12, M["elcap"])
    for i in range(10):
        part(f"C{i}", y1 - 25 + (i % 5) * 3, 18 + (i // 5) * 3, 1.6, 0.8, 0.8, M["cap"])
    if fam == "DQ":
        # DQ32: 8 x TPS274C65 (4 ch each); DQ16H: 8 x TPS272C45 (2 ch each). Two columns of 4, one group per row.
        per = 4 if code == "LC-DQ32" else 2
        for k in range(8):
            col, row = divmod(k, 4)
            yc, zc = y0 + 20 + col * 26, 42 - row * 24
            part(f"driver IC {k}", yc, zc, 7, 7, 1.2, M["ic"])
            for j in range(per):
                part(f"freewheel D{k}-{j}", yc + 9, zc + 4.5 - j * 3.2, 4, 2.6, 2.2, M["ic"])
        part("group fuses", y0 + 14, 50, 5, 10, 4, M["xfmr"])
    elif fam == "DI":
        n = 4 if code == "LC-DI32" else 2
        for k in range(n):
            part(f"input IC {k}", y0 + 24, 42 - k * 26, 10, 6.5, 1.4, M["ic"])
            for j in range(8):
                part(f"input R{k}-{j}", y0 + 14, 50 - k * 26 - j * 2.2, 3.2, 1.6, 0.6, M["ic"])
    elif fam == "DR":
        n = 16 if code == "LC-DR16" else 8
        cols = 2
        rows = n // cols
        for k in range(n):
            col, row = divmod(k, rows)
            part(f"relay K{k + 1}", y0 + 14 + col * 26, 46 - row * (100 / rows), 20, 5.2 if n == 16 else 10, 15, M["relay"])
        for g in range(4):
            part(f"varistor {g}", y0 + 64, 44 - g * 26, 7, 4, 9, M["elcap"])
        part("relay driver", y1 - 40, -14, 10, 6, 1.4, M["ic"])
    elif fam in ("AI", "AQ", "TI"):
        part("converter IC", y0 + 34, 20, 12, 12, 1.4, M["ic"])
        if code in ("LC-AI16", "LC-AQ8", "LC-TI16"):
            part("converter IC 2", y0 + 34, -8, 12, 12, 1.4, M["ic"])
        part("reference", y0 + 50, 34, 5, 5, 1.4, M["ic"])
        for j in range(16):
            part(f"protection {j}", y0 + 16 + (j % 2) * 5, 46 - (j // 2) * 9, 3.2, 1.6, 1.2, M["ic"])
        if fam == "TI":
            part("cold junction sensor block", y0 + 9, -36, 6, 22, 4, M["copper"])
    elif fam == "HSC":
        part("counter MCU STM32G474", y0 + 36, 14, 12, 12, 1.4, M["ic"])
        if code == "LC-HSC8":
            part("counter MCU 2", y0 + 36, -12, 12, 12, 1.4, M["ic"])
        for j in range(8):
            part(f"fast input iso {j}", y0 + 18, 46 - j * 7, 6, 4, 1.6, M["ic"])
            part(f"fast output {j}", y0 + 52, 46 - j * 7, 5, 4, 1.4, M["ic"])
    elif fam == "COM":
        for j in range(4):
            part(f"iso RS-485 {j}", y0 + 24, 42 - j * 22, 10, 7.5, 2.4, M["ic"])
            part(f"surge TVS {j}", y0 + 12, 42 - j * 22, 4, 6, 2.2, M["ic"])
    elif fam == "PS":
        part("eFuse", y0 + 30, 30, 6, 6, 1.4, M["ic"])
        part("input choke", y0 + 22, 10, 12, 12, 8, M["xfmr"])
        part("surge TVS", y0 + 14, 30, 6, 7, 3, M["ic"])
    return xf


def module_obj(code, x0, c, explode=0.0):
    m = F.module(code)
    w = m["width"]
    e = explode
    # aluminium U: left wall, right wall, rear
    box(f"{code} wall L", x0 - e, x0 + WALL - e, -DP + 4, 0, -HT / 2 + 3, HT / 2 - 3, M["alu"], c, bevel=0.4)
    box(f"{code} wall R", x0 + w - WALL + e * 1.6, x0 + w + e * 1.6, -DP + 4, 0, -HT / 2 + 3, HT / 2 - 3, M["alu"], c, bevel=0.4)
    box(f"{code} rear", x0 + WALL, x0 + w - WALL, -3, 0, -HT / 2 + 3, HT / 2 - 3, M["alu"], c)
    # top and bottom caps with vents
    for zc, nm in ((HT / 2 - 1.5, "top"), (-HT / 2 + 1.5, "bottom")):
        box(f"{code} cap {nm}", x0 + 0.2, x0 + w - 0.2, -DP + 3, -0.2, zc - 1.5 + (e * 0.8 if nm == "top" else -e * 0.8), zc + 1.5 + (e * 0.8 if nm == "top" else -e * 0.8), M["cover"], c)
        for k in range(int((DP - 20) / 6)):
            y = -DP + 12 + k * 6
            box(f"{code} vent {nm} {k}", x0 + 5, x0 + w - 5, y - 1, y + 1, zc + 1.4 + (e * 0.8 if nm == "top" else -e * 0.8) - (0 if nm == "top" else 2.9), zc + 1.6 + (e * 0.8 if nm == "top" else -e * 0.8) - (0 if nm == "top" else 2.9), M["hole"], c)
    # front cover with teal top stripe, label and LEDs
    yf = -DP - e * 2
    box(f"{code} front cover", x0 + 0.3, x0 + w - 0.3, yf - 3, yf + 4, -HT / 2 + 0.5, HT / 2 - 0.5, M["cover"], c, bevel=0.8)
    box(f"{code} stripe", x0 + 0.6, x0 + w - 0.6, yf - 3.2, yf - 2.8, HT / 2 - 7, HT / 2 - 2, M["accent"], c)
    text(f"{code} name", code.replace("LC-", ""), x0 + w / 2, yf - 3.3, HT / 2 - 6.2, 3.6, M["label"], c)
    for i, (mm, lab) in enumerate(((M["led_g"], "RUN"), (M["led_r"] if code == "LC-AI8" else M["led_off"], "ERR"))):
        box(f"{code} {lab}", x0 + 4 + i * 6, x0 + 7 + i * 6, yf - 3.6, yf - 3, HT / 2 - 12, HT / 2 - 10.5, mm, c)
    # bus connectors at the rear bottom, DIN clip
    box(f"{code} bus L", x0 - 0.1, x0 + 3, -14, -4, -HT / 2 + 10, -HT / 2 + 26, M["bus"], c)
    box(f"{code} bus R", x0 + w - 3, x0 + w + 0.1, -14, -4, -HT / 2 + 10, -HT / 2 + 26, M["bus"], c)
    din_clip(x0, w, c)
    # plug or CPU front
    if code == "LC-CPU":
        for k in range(2):
            box(f"CPU RJ45 {k}", x0 + 8 + k * 18, x0 + 24 + k * 18, yf - 4, yf + 14, -2, 12, M["rj45"], c)
            box(f"CPU RJ45 mouth {k}", x0 + 10 + k * 18, x0 + 22 + k * 18, yf - 4.2, yf - 3.8, -1, 7, M["hole"], c)
        box("CPU USB-C", x0 + 47, x0 + 57, yf - 3.8, yf + 6, 6, 9.5, M["rj45"], c)
        box("CPU SD slot", x0 + 47, x0 + 62, yf - 3.8, yf + 2, 0, 1.6, M["hole"], c)
        box("CPU display window", x0 + 8, x0 + 62, yf - 3.4, yf - 3, 22, 40, M["ic"], c)
        text("CPU display", "LC-PLC  RUN", x0 + 35, yf - 3.6, 29, 4.0, M["led_g"], c)
        leds(code, x0 + 20, 30, HT / 2 - 16, 8, yf - 3, c)
        plug_block(code, x0 + 18, 34, c, explode=e * 3)
        xf = board(code, x0, w, c, explode=e * 3)
        board(code, x0 + 30, w - 30, c, explode=e * 3)
    else:
        zt = plug_block(code, x0, w, c, explode=e * 3)
        leds(code, x0, w, HT / 2 - 16, min(m["led"], 32), yf - 3, c) if zt < HT / 2 - 40 else None
        xf = board(code, x0, w, c, explode=e * 3, side_shift=-e * 1.0)
    return w


def din_rail(x0, x1, c):
    box("DIN rail web", x0, x1, 0, 1, -17.5, 17.5, M["rail"], c)
    box("DIN rail top flange", x0, x1, 0, 7.5, 12.5, 17.5, M["rail"], c)
    box("DIN rail bottom flange", x0, x1, 0, 7.5, -17.5, -12.5, M["rail"], c)


# ------------------------------------------------------------------ build collections
rack = coll("Rack example")
x = 0.0
for code in F.RACK_EXAMPLE:
    module_obj(code, x, rack)
    x += F.module(code)["width"] + 0.4
din_rail(-20, x + 20, rack)
RACK_W = x

line = coll("Family lineup")
x = 0.0
for m in F.MODULES:
    module_obj(m["code"], x, line)
    x += m["width"] + 6
LINE_W = x
for o in line.objects:
    o.location.y += 0.35  # behind the rack, out of the way of other views

expl = coll("Exploded DQ32")
module_obj("LC-DQ32", 0, expl, explode=12.0)
for o in expl.objects:
    o.location.x += 1.0

cpu = coll("Exploded CPU")
module_obj("LC-CPU", 0, cpu, explode=10.0)
for o in cpu.objects:
    o.location.x += 1.5

pcbs = coll("Boards")
BOARDS = ("LC-DQ32", "LC-DI32", "LC-DR16", "LC-AI8")
for k, code in enumerate(BOARDS):
    before = set(pcbs.objects)
    board(code, 0.0, 35, pcbs)
    for o in set(pcbs.objects) - before:
        o.location.y += k * 0.118
for o in pcbs.objects:
    o.location.x += 2.2


# ------------------------------------------------------------------ renders
def frame(c, cam, target, lens=50, ortho=None):
    for cc in bpy.data.collections:
        lc = bpy.context.view_layer.layer_collection.children.get(cc.name)
        if lc:
            lc.exclude = cc.name != c.name
    cam.location = target + Vector(cam["off"])
    d = target - cam.location
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    if ortho:
        cam.data.type = "ORTHO"
        cam.data.ortho_scale = ortho
    else:
        cam.data.type = "PERSP"


def setup_render():
    # Cycles on the CPU: works on machines without a Vulkan-capable GPU (EEVEE needs one).
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.render.resolution_x, scene.render.resolution_y = 1800, 1100
    scene.render.film_transparent = False
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = 0.0
    w = bpy.data.worlds.new("World")
    scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.93, 0.94, 0.95, 1)
    bg.inputs[1].default_value = 0.5
    for name, loc, energy, size in (("key", (0.3, -0.6, 0.5), 40, 0.6), ("fill", (-0.5, -0.4, 0.2), 15, 0.8), ("top", (0.1, 0.0, 0.8), 25, 0.8)):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy
        ld.size = size
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(lo)
    camd = bpy.data.cameras.new("cam")
    camd.clip_start = 0.001
    camd.clip_end = 20
    cam = bpy.data.objects.new("cam", camd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


VIEWS = [
    ("01_rack_hero", rack, (RACK_W / 2, -DP / 2, 0), (0.18, -0.62, 0.24), 42, None),
    ("02_rack_front", rack, (RACK_W / 2, -DP, 0), (0.0, -1.2, 0.0), 50, RACK_W * S * 1.12),
    ("03_dq32_exploded", expl, (1000 + 30, -DP / 2, 0), (0.30, -0.30, 0.16), 50, None),
    ("04_cpu_exploded", cpu, (1500 + 45, -DP / 2, 0), (0.32, -0.34, 0.18), 50, None),
    ("05_boards", pcbs, (2200 + 7, -DP + 56 + 177, 0), (0.62, 0.0, 0.0), 35, 0.52),
    ("06_family_lineup", line, (LINE_W / 2, -DP / 2 + 350, 0), (0.08, -0.92, 0.22), 40, None),
    ("07_rack_rear_bus", rack, (RACK_W / 2, 0, -10), (0.16, 0.62, 0.18), 42, None),
]

if __name__ == "__main__":
    cam = setup_render()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "LC-PLC_concept.blend"))
    for cc in bpy.data.collections:
        lc = bpy.context.view_layer.layer_collection.children.get(cc.name)
        lc.exclude = cc.name != "Rack example"
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "LC-PLC_rack_example.glb"), use_active_collection=False, use_visible=True, export_apply=True)
    if DO_RENDER:
        os.makedirs(os.path.join(OUT, "renders"), exist_ok=True)
        if "quick" in ARGS:  # preview: small and few samples
            scene.render.resolution_percentage = 35
            scene.cycles.samples = 12
        for name, c, tgt, off, lens, ortho in VIEWS:
            t = Vector(tgt) * S
            cam["off"] = off
            frame(c, cam, t, lens, ortho)
            scene.render.filepath = os.path.join(OUT, "renders", name + ".png")
            bpy.ops.render.render(write_still=True)
            print("RENDERED", name)
    print("DONE", RACK_W, LINE_W)
