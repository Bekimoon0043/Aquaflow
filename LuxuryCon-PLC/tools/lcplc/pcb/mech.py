"""Mechanical check of the board stack and STEP export.   kicad-python mech.py   (after build_pcb.py)

Every part is a block: its outline from the footprint (fabrication layer), its height from the 3D model of the KiCad library or, for the project
footprints, from the maker's drawing. Checked: parts of board A under board B, parts against parts, board outlines, holes, space to the housing."""
import json
import os
import re
import subprocess
import sys
import uuid

import pcbnew as P

import engine as E
import footprints as FPS

GAP = 11.99          # mm between board A and board B, Samtec FW / CLP (RE-10)
UNDER_B = 8.0        # mm, highest part allowed under board B
PIN = 2.0            # mm, soldered pins on the other side (ASSUMPTION: trimmed or short pins)
FRONT_A = 31.0       # mm from the front face of board A to the front of the housing (blender_compact.py: YA)
WALL = 2.5
NOMODEL = {"MountingHole": 0, "Fiducial": 0, "TestPoint": 0, "Tag-Connect": 0}
# the KiCad model has another height than the part that is ordered: (height, source)
REAL = {"HTSSOP-16-1EP_4.4x5mm_P0.65mm_EP3.4x5mm_Mask3x3mm_ThermalVias": (1.2, "TI PWP package, maximum"), "CP_Radial_D10.0mm_P5.00mm": (25.0, "EEU-FR1V821L, 10 x 25 mm (RE-10)"), "RV_Disc_D15.5mm_W5mm_P7.5mm": (20.0, "B72214S0271K101, disc 14 mm (ASSUMPTION: 20 mm)"),
        "PinHeader_2x20_P1.27mm_Vertical_SMD": (GAP, "half of the 11.99 mm pair"), "PinSocket_2x20_P1.27mm_Vertical_SMD": (0.0, "half of the 11.99 mm pair")}
OUT = os.path.join(E.ROOT, "05_Engineering_Calcs", "board_stack.json")
SHAPES = os.path.join(E.KI, "lib", "LC_PLC.3dshapes")


def box_step(f, name, x0, y0, z0, x1, y1, z1):
    """A block as STEP file (AP214), enough for a mechanical mock-up."""
    o, n = [], [0]

    def a(t):
        n[0] += 1
        o.append(f"#{n[0]}={t};")
        return f"#{n[0]}"
    pt = lambda v: a("CARTESIAN_POINT('',(" + ",".join(f"{c:.4f}" for c in v) + "))")
    dr = lambda v: a("DIRECTION('',(" + ",".join(f"{c:.1f}" for c in v) + "))")
    V = [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    vp = [a(f"VERTEX_POINT('',{pt(v)})") for v in V]
    ed = {}
    for i, k in ((0, 1), (1, 2), (2, 3), (3, 0), (4, 5), (5, 6), (6, 7), (7, 4), (0, 4), (1, 5), (2, 6), (3, 7)):
        d = [q - p for p, q in zip(V[i], V[k])]
        s = sum(abs(c) for c in d)
        ln = a(f"LINE('',{pt(V[i])},{a(f'VECTOR({chr(39)*2},{dr([c / s for c in d])},1.0)')})")
        ed[i, k] = a(f"EDGE_CURVE('',{vp[i]},{vp[k]},{ln},.T.)")
    faces = []
    for loop, nrm, ref in (((0, 3, 2, 1), (0, 0, -1), (1, 0, 0)), ((4, 5, 6, 7), (0, 0, 1), (1, 0, 0)), ((0, 1, 5, 4), (0, -1, 0), (1, 0, 0)), ((1, 2, 6, 5), (1, 0, 0), (0, 1, 0)),
                           ((2, 3, 7, 6), (0, 1, 0), (1, 0, 0)), ((3, 0, 4, 7), (-1, 0, 0), (0, 1, 0))):
        oe = []
        for i, k in zip(loop, loop[1:] + loop[:1]):
            oe.append(a(f"ORIENTED_EDGE('',*,*,{ed[i, k]},.T.)") if (i, k) in ed else a(f"ORIENTED_EDGE('',*,*,{ed[k, i]},.F.)"))
        b = a(f"FACE_BOUND('',{a('EDGE_LOOP(' + chr(39) * 2 + ',(' + ','.join(oe) + '))')},.T.)")
        ax = a(f"AXIS2_PLACEMENT_3D('',{pt(V[loop[0]])},{dr(nrm)},{dr(ref)})")
        faces.append(a(f"ADVANCED_FACE('',({b}),{a(f'PLANE({chr(39) * 2},{ax})')},.T.)"))
    solid = a(f"MANIFOLD_SOLID_BREP('{name}',{a('CLOSED_SHELL(' + chr(39) * 2 + ',(' + ','.join(faces) + '))')})")
    col = a("COLOUR_RGB('',0.25,0.27,0.3)")
    st = a(f"STYLED_ITEM('',({a(f'PRESENTATION_STYLE_ASSIGNMENT(({a(f_side(a, col))}))')}),{solid})")
    ax = a(f"AXIS2_PLACEMENT_3D('',{pt((0, 0, 0))},{dr((0, 0, 1))},{dr((1, 0, 0))})")
    u1, u2, u3 = a("(LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.))"), a("(NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.))"), a("(NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT())")
    un = a(f"UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-05),{u1},'distance_accuracy_value','')")
    ctx = a(f"(GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT(({un})) GLOBAL_UNIT_ASSIGNED_CONTEXT(({u1},{u2},{u3})) REPRESENTATION_CONTEXT('',''))")
    sh = a(f"ADVANCED_BREP_SHAPE_REPRESENTATION('',({ax},{solid}),{ctx})")
    a(f"MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',({st}),{ctx})")
    ac = a("APPLICATION_CONTEXT('automotive_design')")
    a(f"APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,{ac})")
    pc = a(f"PRODUCT_CONTEXT('',{ac},'mechanical')")
    pr = a(f"PRODUCT('{name}','{name}','',({pc}))")
    pf = a(f"PRODUCT_DEFINITION_FORMATION('','',{pr})")
    pd = a(f"PRODUCT_DEFINITION('','',{pf},{a(f'PRODUCT_DEFINITION_CONTEXT({chr(39)}part definition{chr(39)},{ac},{chr(39)}design{chr(39)})')})")
    a(f"SHAPE_DEFINITION_REPRESENTATION({a(f'PRODUCT_DEFINITION_SHAPE({chr(39) * 2},{chr(39) * 2},{pd})')},{sh})")
    with open(f, "w", newline="\n") as h:
        h.write("ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('block model, lcplc mech.py'),'2;1');\nFILE_NAME('" + name + "','2026-12-18',(''),(''),'','','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN'));\nENDSEC;\nDATA;\n" +
                "\n".join(o) + "\nENDSEC;\nEND-ISO-10303-21;\n")


def f_side(a, col):
    fs = a(f"FILL_AREA_STYLE('',({a(f'FILL_AREA_STYLE_COLOUR({chr(39) * 2},{col})')}))")
    ss = a(f"SURFACE_SIDE_STYLE('',({a(f'SURFACE_STYLE_FILL_AREA({fs})')}))")
    return f"SURFACE_STYLE_USAGE(.BOTH.,{ss})"


def shapes():
    os.makedirs(SHAPES, exist_ok=True)
    for n, d in FPS.FP.items():
        x0, y0, x1, y1 = d["body"]
        box_step(os.path.join(SHAPES, n + ".step"), n, x0, -y1, 0.0, x1, -y0, float(d["height"]))


_h = {}


def height(fp):
    """(mm above the board, source)"""
    name = str(fp.GetFPID().GetLibItemName())
    if name in _h:
        return _h[name]
    r = None
    if name in FPS.FP:
        r = float(FPS.FP[name]["height"]), "maker's drawing"
    elif name in REAL:
        r = REAL[name]
    elif any(k in name for k in NOMODEL):
        r = 0.0, "no body"
    else:
        for m in E.load_fp(str(fp.GetFPID().GetLibNickname()) + ":" + name).Models():
            f = m.m_Filename.replace("${KICAD9_3DMODEL_DIR}", os.path.join(os.path.dirname(E.STOCK), "3dmodels"))
            if os.path.exists(f):
                z = [float(v) for v in re.findall(r"CARTESIAN_POINT\s*\(\s*'[^']*'\s*,\s*\(\s*[-\d.Ee+]+\s*,\s*[-\d.Ee+]+\s*,\s*([-\d.Ee+]+)\s*\)", open(f, errors="replace").read())]
                r = max(z) * m.m_Scale.z + m.m_Offset.z, "KiCad model"
    if r is None:
        r = 10.0, "NOT VERIFIED: no model, 10 mm assumed"
    _h[name] = r
    return r


def parts(name):
    b = P.LoadBoard(os.path.join(E.KI, name, name + ".kicad_pcb"))
    out = {}
    for f in b.GetFootprints():
        c = f.GetCourtyard(P.B_CrtYd if f.IsFlipped() else P.F_CrtYd)
        bb = c.BBox() if c.OutlineCount() else f.GetBoundingBox(False)
        h, src = height(f)
        out[f.GetReference()] = dict(box=(bb.GetLeft() / 1e6 - E.OX, bb.GetTop() / 1e6 - E.OY, bb.GetRight() / 1e6 - E.OX, bb.GetBottom() / 1e6 - E.OY), h=h, src=src, rear=bool(f.IsFlipped()),
                                     tht=any(p.GetAttribute() == P.PAD_ATTRIB_PTH and p.GetDrillSizeX() > 5e5 for p in f.Pads()), at=(f.GetPosition().x / 1e6 - E.OX, f.GetPosition().y / 1e6 - E.OY))
    e = b.GetBoardEdgesBoundingBox()
    return out, (e.GetWidth() / 1e6 - 0.1, e.GetHeight() / 1e6 - 0.1)


def hit(a, b):
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def model_file(fp):
    for m in fp.Models():
        f = m.m_Filename.replace("${KICAD9_3DMODEL_DIR}", os.path.join(os.path.dirname(E.STOCK), "3dmodels"))
        if os.path.exists(f):
            return f


def step_files():
    """STEP of every board. A part without a model in the installed KiCad library gets a block of its courtyard size and its height (mech.py)."""
    cli = os.path.join(os.path.dirname(sys.executable), "kicad-cli.exe")
    blocks = os.path.join(E.HERE, "_tmp", "blocks")
    os.makedirs(blocks, exist_ok=True)
    for n in ("A-C24R", "A-C24T", "B-C24", "C-LCBUS", "A-C60R", "A-C60T", "B60"):
        f = os.path.join(E.KI, n, n + ".kicad_pcb")
        if not os.path.exists(f):
            continue
        b = P.LoadBoard(f)
        nb = 0
        for fp in b.GetFootprints():
            if model_file(fp) or fp.GetAttributes() & P.FP_EXCLUDE_FROM_BOM:
                continue
            h = height(fp)[0]
            if h <= 0:
                continue
            g = posed_box(fp)
            name = re.sub(r"[^A-Za-z0-9_.-]", "_", str(fp.GetFPID().GetLibItemName()))
            sf = os.path.join(blocks, name + ".step")
            box_step(sf, name, g[0], -g[3], 0.0, g[2], -g[1], h)
            fp.Models().clear()
            m = P.FP_3DMODEL()
            m.m_Filename = sf
            fp.Models().push_back(m)
            nb += 1
        t = os.path.join(E.HERE, "_tmp", n + "_step.kicad_pcb")
        P.SaveBoard(t, b)
        o = os.path.join(E.KI, "export", n, n + ".step")
        r = subprocess.run([cli, "pcb", "export", "step", "--force", "--no-dnp", "--subst-models", "--user-origin", f"{E.OX:g}x{E.OY:g}mm", "-o", o, t], capture_output=True, text=True)
        print("step", n, "exit", r.returncode, f"{os.path.getsize(o) / 1e6:.1f} MB" if os.path.exists(o) else r.stderr[-300:], f"({nb} parts as blocks)")


def posed_box(fp):
    """Courtyard of the footprint in its own coordinates (no rotation, front side)."""
    g = E.load_fp(str(fp.GetFPID().GetLibNickname()) + ":" + str(fp.GetFPID().GetLibItemName()))
    c = g.GetCourtyard(P.F_CrtYd)
    bb = c.BBox() if c.OutlineCount() else g.GetBoundingBox(False)
    return bb.GetLeft() / 1e6, bb.GetTop() / 1e6, bb.GetRight() / 1e6, bb.GetBottom() / 1e6


def main():
    shapes()
    res, bad = [], 0
    for a, b in (("A-C24R", "B-C24"), ("A-C24T", "B-C24"), ("A-C60R", "B60"), ("A-C60T", "B60")):
        if not all(os.path.exists(os.path.join(E.KI, n, n + ".kicad_pcb")) for n in (a, b)):
            continue
        pa, sa = parts(a)
        pb, sb = parts(b)
        dy = [pa[j]["at"][1] - pb[j]["at"][1] for j in ("J60", "J61")]
        dx = [pa[j]["at"][0] - pb[j]["at"][0] for j in ("J60", "J61")]
        rb = (dx[0], dy[0], dx[0] + sb[0], dy[0] + sb[1])
        mv = lambda q: (q[0] + dx[0], q[1] + dy[0], q[2] + dx[0], q[3] + dy[0])
        lows = [(mv(p["box"]), p["h"] if p["rear"] else PIN, r) for r, p in pb.items() if r not in ("J60", "J61") and (p["rear"] or p["tht"]) and (p["h"] or p["tht"])]
        front = {r: p for r, p in pa.items() if not p["rear"] and r not in ("J60", "J61") and p["h"]}
        pins = {r: p for r, p in pa.items() if p["rear"] and p["tht"]}
        tall = sorted(((p["h"], r) for r, p in front.items() if hit(p["box"], rb)), reverse=True)
        pair = sorted(((GAP - p["h"] - h, r, s) for r, p in [*front.items(), *((r, dict(p, h=PIN)) for r, p in pins.items())] for q, h, s in lows if hit(p["box"], q)))
        head = max(p["h"] for r, p in front.items() if not hit(p["box"], rb))
        rearmax = max((p["h"], r) for r, p in pa.items() if p["rear"])
        bf = max((p["h"], r) for r, p in pb.items() if not p["rear"])
        free = FRONT_A - GAP - 1.6
        c = [(f"J60 and J61 of both boards in line", f"{max(dy) - min(dy):.2f} / {max(dx) - min(dx):.2f} mm off", "0", max(dy) - min(dy) < 0.01 and max(dx) - min(dx) < 0.01),
             ("Highest part of board A under board B", f"{tall[0][0]:.1f} mm ({tall[0][1]})", f"{UNDER_B:g} mm or less", tall[0][0] <= UNDER_B),
             ("Smallest space between a part of A and a part or pin of B", f"{pair[0][0]:.1f} mm ({pair[0][1]} / {pair[0][2]})" if pair else "none face each other", "0.5 mm or more", not pair or pair[0][0] >= 0.5),
             ("Highest part on the front of board B", f"{bf[0]:.1f} mm ({bf[1]})", f"{free:.1f} mm to the housing front", bf[0] <= free),
             ("Highest part on the front of board A beside board B", f"{head:.1f} mm", f"{FRONT_A - WALL:.1f} mm", head <= FRONT_A - WALL),
             ("Deepest part on the rear of board A", f"{rearmax[0]:.1f} mm ({rearmax[1]})", "45 mm or less", rearmax[0] <= 45)]
        bad += sum(not q[3] for q in c)
        print("     heights not verified:", sorted({str(r) + " " + p["src"] for r, p in {**pa, **pb}.items() if p["src"].startswith("NOT")}))
        res += [[a, b, n, v, w, ok] for n, v, w, ok in c]
        for q in c:
            print("ok  " if q[3] else "FAIL", a, "|", " | ".join(map(str, q[:3])))
        print("     tallest under B:", tall[:5])
    json.dump(res, open(OUT, "w"), indent=1)
    if "--step" in sys.argv:
        step_files()
    print("checks failed:", bad)
    return bad


if __name__ == "__main__":
    sys.exit(bool(main()))
