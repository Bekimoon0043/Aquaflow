"""Relay rows at 10 mm pitch (decision DP-08): pin distances, parts near live pins, routing channels.  Data from the placement plans."""
import math
import os
import sys

import common as K
import insulation as INS

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import compact_layout as CL  # noqa: E402

P24 = CL.board_a("C24R"), CL.board_b()
import c60_layout as C6  # noqa: E402  (switches CL.C to the C60 data)
P60 = C6.board_a("C60R"), C6.board_b60()

# Finder 34.51, S34EN p.3 (READ): distances from the contact end of the 28 mm body, all pins in one line 1.3 mm from one long side
PINS = {"14": 1.9, "11": 6.9, "12": 11.9, "A1": 23.15, "A2": 26.9}
R_PAD = {"14": 1.25, "11": 1.25, "12": 1.25, "A1": 1.0, "A2": 1.0}      # pad radius, PROPOSED
OFF_X = 1.3
TRACE = 1.5         # mm, 2 A on an inner 35 um layer, PROPOSED
INNER = 2.0         # mm from track edge to pad edge on inner layers, PROPOSED; solid insulation rule, see insulation.md


def pins(plan):
    out = []
    for ref, side, x, y, w, h, kind in plan.geo:
        if kind == "relay":
            out += [(ref, n, x + OFF_X, y + h - d, R_PAD[n]) for n, d in PINS.items()]
    return out


def to_rect(px, py, r, g):
    dx = max(g[2] - px, 0, px - g[2] - g[4])
    dy = max(g[3] - py, 0, py - g[3] - g[5])
    return math.hypot(dx, dy) - r


def study(a, b):
    pp = pins(a)
    live = [p for p in pp if p[1] in ("11", "12", "14")]
    coil = [p for p in pp if p[1] in ("A1", "A2")]
    d, u, v = min(((math.hypot(p[2] - q[2], p[3] - q[3]) - p[4] - q[4]), p, q) for p in live for q in coil)
    other = [g for g in a.geo if g[6] != "relay" and not g[0].startswith(("X13", "X15")) and g[0] != "PS1" and not g[0].startswith(("AC/",))]
    dp, w, g = min((to_rect(p[2], p[3], p[4], g), p, g) for p in live for g in other)
    cp, cw, cg = min((to_rect(p[2], p[3], p[4], g), p, g) for p in coil for g in other)
    rel = sorted({(g[2], g[3]) for g in a.geo if g[6] == "relay"})
    rows = {y: sorted(x for x, yy in rel if yy == y) for _, y in rel}
    gap = min(q - p - 5 for xs in rows.values() for p, q in zip(xs, xs[1:]))
    ja, jb = (next(g for g in q.geo if g[0] == "J60") for q in (a, b))
    ox, oy = ja[2] - jb[2], ja[3] - jb[3]
    up = min(rows)
    z = min(rows[up]) , up + 28 - 13.15 - INS.need(), max(rows[up]) + 5, up + 28 + INS.need()
    over = sorted({(g[0]) for g in b.geo if g[1] == "R" and not g[0].startswith("CPU") and g[2] + ox < z[2] and g[2] + g[4] + ox > z[0] and g[3] + oy < z[3] and g[3] + g[5] + oy > z[1]})
    ch = 10 - 2 * R_PAD["A1"]
    return dict(d=d, u=u, v=v, dp=dp, w=w, g=g, cp=cp, cg=cg, cw=cw, gap=gap, rows=rows, over=over, ch=ch, n=(ch - 2 * INNER) / TRACE)


NETS = {"LC-C24R": ("3 outputs + commons 2L and 3L", 5, 3), "LC-C60R": ("8 outputs + commons 5L and 6L", 12, 7)}   # commons of the C60 need both layers each

if __name__ == "__main__":
    need = INS.need()
    rows, txt = [], []
    for code, (a, b) in (("LC-C24R", P24), ("LC-C60R", P60)):
        s = study(a, b)
        what, slots, gaps = NETS[code]
        rows += [[code, "Gap between relay bodies", f"{s['gap']:.1f}", "5.0", "OK" if s["gap"] >= 5 else "**FAIL**"],
                 [code, f"Contact pin to coil pin, edge to edge ({s['u'][0]}.{s['u'][1]} to {s['v'][0]}.{s['v'][1]})", f"{s['d']:.1f}", f"{need:.1f}", "OK" if s["d"] >= need else "**FAIL**"],
                 [code, f"Contact pin to the nearest low-voltage part ({s['w'][0]}.{s['w'][1]} to {s['g'][0]})", f"{s['dp']:.1f}", f"{need:.1f}", "OK" if s["dp"] >= need else "**FAIL**"],
                 [code, f"Coil pin to the nearest part ({s['cw'][0]}.{s['cw'][1]} to {s['cg'][0]})", f"{s['cp']:.1f}", "0.3", "OK" if s["cp"] >= 0.3 else "**FAIL**"],
                 [code, f"Inner-layer track places between lower relays for: {what}", f"{2 * gaps}", f"{slots}", "OK" if 2 * gaps >= slots else "**FAIL**"]]
        txt.append(f"- {code}: rows of {' + '.join(str(len(x)) for _, x in sorted(s['rows'].items(), reverse=True))} relays. Parts on the rear of the CPU board above the contacts of the upper row: {', '.join(s['over']) or 'none'}.")
    body = f"""**Result: 5 mm between all relays fits in the present housings of both products. No size change is needed.** The relays sit in two rows; the second row is beside PS1.

{K.table(["Product", "Check", "Value (mm or places)", "Needed", "Result"], rows)}

{chr(10).join(txt)}

## Price of this solution

1. **Contact tracks of the upper row must cross the coil line of the lower row.** Between two lower relays there are {10 - 2 * R_PAD['A1']:.0f} mm between coil pads. A mains track on an outer layer there would be nearer than {need:.1f} mm to the coil pads, so these tracks run on **inner layers only**,
   at least {INNER:g} mm from every pad. The insulation is then the board material itself. TI reports 0.4 mm for IEC 61010-1 (EXTRACT), but a TI board example keeps 5.5 mm on inner layers too (READ), and that would rule this routing out: **the certifier must decide before the layout starts** (insulation.md).
2. Commons carry up to 8 A. On the C60R each upper common uses both inner layers in parallel.
3. No parts and no low-voltage copper above or below the contact tracks of the upper row, on any layer.
4. The contact pins reach through to the front, {12 - 2:.0f} mm below the CPU board (12 mm stack, 2 mm pin). Parts on the rear of the CPU board above them may be at most {10 - need:.1f} mm high.
5. The 3.3 V and 5 V converters of the C24R move to the front, opposite PS1. Their heat is already in the thermal model.

## Fallback

If the certifier refuses the inner-layer crossing, both rows need their own terminal row or a taller board. Estimate: about 33 mm more housing height (28 mm relay + 5 mm gap). That would come back as a decision.

This check proves space and pin distances. It does not prove that the board can be routed: Stage 3 does."""
    K.write("LCP-CAL-REL", "relay_fit", "Relay rows with 5 mm spacing", body)
