"""Pictures of every copper layer of every board for the Stage 3 report.   python shots.py   (system Python with PyMuPDF)"""
import os

import view

OUT = os.path.join(view.ROOT, "release", "stage3_layers")
BOARDS = {"A-C24R": (4, 101, 154), "A-C24T": (4, 101, 154), "B-C24": (6, 101, 66), "C-LCBUS": (2, 22, 34), "A-C60R": (4, 171, 154), "A-C60T": (4, 171, 154), "B60": (6, 171, 66)}   # layers, width, height (mm)


def main(only=None):
    os.makedirs(OUT, exist_ok=True)
    made = []
    for b, (n, w, h) in BOARDS.items():
        if only and b not in only:
            continue
        clip, dpi = (-1, -1, w + 1, h + 1), 200 if w > 50 else 400
        cu = ["F.Cu"] + [f"In{i}.Cu" for i in range(1, n - 1)] + ["B.Cu"]
        for l in cu:
            f = os.path.join(OUT, f"{b}_{l.replace('.', '_')}.png")
            view.picture(b, f, f"{l},Edge.Cuts", dpi, clip)
            made.append(f)
        for side in ("F", "B"):
            f = os.path.join(OUT, f"{b}_{side}_assembly.png")
            view.picture(b, f, f"{side}.Fab,{side}.Courtyard,{side}.SilkS,Edge.Cuts", dpi, clip)
            made.append(f)
    print(len(made), "pictures in", OUT)


if __name__ == "__main__":
    import sys
    main(sys.argv[1:])
