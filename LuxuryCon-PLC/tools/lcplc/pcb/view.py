"""Pictures of a board.   python view.py BOARD out.png [layers] [dpi] [x0,y0,x1,y1 in mm]   (system Python with PyMuPDF)"""
import glob
import os
import subprocess
import sys
import tempfile

import pymupdf

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
CLI = sorted(glob.glob(os.path.expandvars("%LOCALAPPDATA%/Programs/KiCad/*/bin/kicad-cli.exe")) + glob.glob("C:/Program Files/KiCad/*/bin/kicad-cli.exe"))[-1]


def picture(name, out, layers="F.Cu,F.Courtyard,F.Mask,F.Fab,Edge.Cuts", dpi=150, clip=None, mono=False):
    f = os.path.join(ROOT, "03_PCB_Design", "KiCad", name, name + ".kicad_pcb")
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "a.pdf")
        r = subprocess.run([CLI, "pcb", "export", "pdf", "--mode-single", "--layers", layers, "-o", p, f] + (["--black-and-white"] if mono else []), capture_output=True, text=True)
        if not os.path.exists(p):
            raise RuntimeError(r.stdout + r.stderr)
        g = pymupdf.open(p)
        k = 72 / 25.4
        c = clip or (-2, -2, 200, 200)
        x = [(50 + v) * k for v in c]
        rect = pymupdf.Rect(*x) & g[0].rect
        g[0].get_pixmap(dpi=dpi, clip=rect).save(out)
        g.close()


if __name__ == "__main__":
    a = sys.argv
    picture(a[1], a[2], *(a[3:4] or ["F.Cu,F.Courtyard,F.Mask,F.Fab,Edge.Cuts"]), dpi=int(a[4]) if len(a) > 4 else 150, clip=[float(v) for v in a[5].split(",")] if len(a) > 5 else None)
