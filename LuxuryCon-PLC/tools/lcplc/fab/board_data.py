"""Board facts for the Stage 4 release, read from the finished .kicad_pcb files.   kicad-python board_data.py OUT.json [--asm DIR]

Writes for every board: the parts with side, position, rotation and mounting type, the smallest track per layer, vias, holes,
cut-outs and the board size. With --asm DIR it also writes an assembly STEP of board A with board B on top for every product
(the board STEP files of 03_PCB_Design/KiCad/export must exist: pcb/mech.py --step)."""
import json
import os
import re
import subprocess
import sys

import pcbnew as P

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "pcb"))
import engine as E  # noqa: E402
import mech as M  # noqa: E402

BOARDS = ("A-C24R", "A-C24T", "A-C60R", "A-C60T", "B-C24", "B60", "C-LCBUS")
PRODUCTS = {"LC-C24R": ("A-C24R", "B-C24"), "LC-C24T": ("A-C24T", "B-C24"), "LC-C60R": ("A-C60R", "B60"), "LC-C60T": ("A-C60T", "B60")}
MM = 1e6
XRAY = re.compile(r"QFN|DFN|SON|LGA|BGA|-1EP|EP\d|ThermalVias|PowerPAD", re.I)       # pads under the body: solder joint hidden


def layer_name(b, n):
    return b.GetLayerName(n)


def board(name):
    b = P.LoadBoard(os.path.join(E.KI, name, name + ".kicad_pcb"))
    ds = b.GetDesignSettings()
    o = ds.GetAuxOrigin()
    parts = []
    for f in b.GetFootprints():
        a = f.GetAttributes()
        pads = list(f.Pads())
        pth = [p for p in pads if p.GetAttribute() == P.PAD_ATTRIB_PTH]
        fpn = str(f.GetFPID().GetLibItemName())
        parts.append(dict(
            ref=f.GetReference(), value=f.GetValue(), fp=str(f.GetFPID().GetLibNickname()) + ":" + fpn, side="bottom" if f.IsFlipped() else "top",
            x=round((f.GetPosition().x - o.x) / MM, 4), y=round((o.y - f.GetPosition().y) / MM, 4), rot=round(f.GetOrientationDegrees() % 360, 2),
            smd=bool(a & P.FP_SMD), tht=bool(pth), dnp=bool(f.IsDNP()), nobom=bool(a & P.FP_EXCLUDE_FROM_BOM), nopos=bool(a & P.FP_EXCLUDE_FROM_POS_FILES),
            pads=len(pads), pin1=any(p.GetNumber() in ("1", "A1") for p in pads), xray=bool(XRAY.search(fpn)) and bool(pads)))
    tw = {}
    vias = set()
    for t in b.GetTracks():
        if t.GetClass() == "PCB_TRACK":
            ln = layer_name(b, t.GetLayer())
            tw[ln] = min(tw.get(ln, 99.0), t.GetWidth() / MM)
        elif t.GetClass() == "PCB_VIA":
            vias.add((round(t.GetWidth(P.F_Cu) / MM, 3), round(t.GetDrillValue() / MM, 3)))
    holes = {"PTH": {}, "NPTH": {}}
    for p in b.GetPads():
        if p.GetDrillSize().x <= 0:
            continue
        k = "PTH" if p.GetAttribute() == P.PAD_ATTRIB_PTH else "NPTH"
        d = (round(p.GetDrillSize().x / MM, 3), round(p.GetDrillSize().y / MM, 3))
        holes[k][str(d)] = holes[k].get(str(d), 0) + 1
    nvia = sum(1 for t in b.GetTracks() if t.GetClass() == "PCB_VIA")
    e = b.GetBoardEdgesBoundingBox()
    ps = P.SHAPE_POLY_SET()
    b.GetBoardPolygonOutlines(ps)
    cuts = []
    for i in range(ps.OutlineCount()):
        for j in range(ps.HoleCount(i)):
            bb = ps.CHole(i, j).BBox()
            w, h = bb.GetWidth() / MM, bb.GetHeight() / MM
            cuts.append((round(min(w, h), 2), round(max(w, h), 2)))
    return dict(name=name, layers=b.GetCopperLayerCount(), thickness=ds.GetBoardThickness() / MM, w=round(e.GetWidth() / MM - 0.1, 2), h=round(e.GetHeight() / MM - 0.1, 2),
                min_track=tw, vias=sorted(vias), nvia=nvia, holes=holes, cuts=sorted(cuts), parts=sorted(parts, key=lambda q: q["ref"]),
                nets=b.GetNetCount() - 1)


POLAR = re.compile(r"^(U|D|LED|Q|J|X|K|PS|Y|SW)\d")


def fab_copy(name, out):
    """Copy of the board for the assembly drawing: a filled dot on the fabrication layer at pad 1 of every part whose orientation matters."""
    b = P.LoadBoard(os.path.join(E.KI, name, name + ".kicad_pcb"))
    n = 0
    for f in b.GetFootprints():
        fpn = str(f.GetFPID().GetLibItemName())
        if not (POLAR.match(f.GetReference()) or fpn.startswith("CP_")) or f.GetAttributes() & P.FP_EXCLUDE_FROM_BOM:
            continue
        p1 = [p for p in f.Pads() if p.GetNumber() in ("1", "A1")]
        if not p1:
            continue
        s = P.PCB_SHAPE(b)
        s.SetShape(P.SHAPE_T_CIRCLE)
        s.SetCenter(p1[0].GetPosition())
        s.SetEnd(p1[0].GetPosition() + P.VECTOR2I(int(0.35 * MM), 0))
        s.SetFilled(True)
        s.SetWidth(int(0.05 * MM))
        s.SetLayer(P.B_Fab if f.IsFlipped() else P.F_Fab)
        b.Add(s)
        n += 1
    P.SaveBoard(os.path.join(out, name + "_fab.kicad_pcb"), b)
    return n


def assembly_steps(out, data):
    """Board B on board A at the stack height of the board-to-board pair; one STEP per product."""
    cli = os.path.join(os.path.dirname(sys.executable), "kicad-cli.exe")
    res = {}
    for prod, (a, bb) in PRODUCTS.items():
        pa = {q["ref"]: q for q in data[a]["parts"]}
        pb = {q["ref"]: q for q in data[bb]["parts"]}
        dx, dy = pa["J60"]["x"] - pb["J60"]["x"], pa["J60"]["y"] - pb["J60"]["y"]          # y up, from the aux origin (lower left corner)
        dx2, dy2 = pa["J61"]["x"] - pb["J61"]["x"], pa["J61"]["y"] - pb["J61"]["y"]
        assert abs(dx - dx2) < 0.01 and abs(dy - dy2) < 0.01, (prod, dx, dy, dx2, dy2)
        b = P.LoadBoard(os.path.join(E.HERE, "_tmp", a + "_step.kicad_pcb"))      # board A with its part blocks (mech.py --step)
        ha, hb = data[a]["h"], data[bb]["h"]
        ox, oy = E.OX, E.OY
        # board B: its STEP file has the origin at its upper left corner (mech.py: --user-origin); the footprint stands on the top face of board A
        fp = P.FOOTPRINT(b)
        fp.SetReference("BOARD_B")
        fp.SetPosition(E.vec(dx, (ha - hb) - dy))
        m = P.FP_3DMODEL()
        m.m_Filename = os.path.join(E.KI, "export", bb, bb + ".step")
        m.m_Offset = P.VECTOR3D(0, 0, M.GAP)
        fp.Models().push_back(m)
        b.Add(fp)
        t = os.path.join(out, "_asm_" + prod + ".kicad_pcb")
        P.SaveBoard(t, b)
        o = os.path.join(out, prod + "_assembly.step")
        r = subprocess.run([cli, "pcb", "export", "step", "--force", "--no-dnp", "--subst-models", "--user-origin", f"{ox:g}x{oy:g}mm", "-o", o, t], capture_output=True, text=True)
        for x in os.listdir(out):
            if x.startswith("_asm_" + prod):
                os.remove(os.path.join(out, x))
        res[prod] = dict(exit=r.returncode, size=os.path.getsize(o) if os.path.exists(o) else 0, offset=(round(dx, 3), round(dy, 3), round(M.GAP + 1.6, 2)), err=r.stderr[-300:] if r.returncode else "")
        print("assembly step", prod, res[prod])
    return res


def main():
    out = sys.argv[1]
    data = {n: board(n) for n in BOARDS}
    if "--fab" in sys.argv:
        for n in BOARDS:
            data[n]["pin1_dots"] = fab_copy(n, sys.argv[sys.argv.index("--fab") + 1])
    if "--asm" in sys.argv:
        data["_asm"] = assembly_steps(sys.argv[sys.argv.index("--asm") + 1], data)
    json.dump(data, open(out, "w"), indent=1)
    for n in BOARDS:
        d = data[n]
        print(n, f"{d['w']} x {d['h']} mm, {d['layers']} layers, {len(d['parts'])} footprints, min track {d['min_track']}, cut-outs {len(d['cuts'])}")


if __name__ == "__main__":
    main()
