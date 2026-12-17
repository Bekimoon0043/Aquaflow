"""Stage 0 check of the terminal gaps and PS1 zone. The full insulation table follows in Stage 1."""
import common as K

ALT_F = 1.14          # clearance factor at 3000 m (IEC 60664-1 table A.2, from memory: ASSUMPTION)
CLR_R = {"OVC II": 3.0, "OVC III": 5.5}      # reinforced clearance, 300 V system (ASSUMPTION)
CRP_R = 6.0           # reinforced creepage 300 V, PD 2, material group IIIa/b (ASSUMPTION)


def need(ovc="OVC III"):
    return max(CLR_R[ovc] * ALT_F, CRP_R)


def pole(x, pitch, n, i):      # centre of pole i in a header starting at x (1.8 mm end wall, as plug_w)
    return x + 1.8 + pitch * (i + 0.5)


GAPS = [  # product, pair, body gap, centre distance between the nearest live mains or contact pole and the first SELV pole
    ("C60", "X10 (N) to X11 (first pole)", 24 - (1 + 18.84), pole(24, 3.5, 9, 0) - pole(1, 5.08, 3, 1)),
    ("C24", "X10 (N) to X11 (first pole)", 30 - (1 + 18.84), pole(30, 3.5, 8, 0) - pole(1, 5.08, 3, 1)),
    ("C24", "X13 (Q1.1) to X20/21 (D+)", 76 - (1 + 69.64), pole(76, 3.5, 4, 0) - pole(1, 5.08, 13, 12)),
]
PAD = 2.2      # pad allowance, both sides together, mm

if __name__ == "__main__":
    rows = [[a, b, f"{g:.1f}", f"{c:.1f}", f"{c - PAD:.1f}", f"{need():.1f}", "OK on the board" if c - PAD >= need() else "TOO SMALL"] for a, b, g, c in GAPS]
    body = f"""Requirement used: the larger of clearance {CLR_R['OVC III']} mm x {ALT_F} (3,000 m, OVC III) and creepage {CRP_R} mm = **{need():.1f} mm** reinforced.
**These IEC values are from memory (ASSUMPTION). The standard was not opened; the certifier confirms them.**

""" + K.table(["Product", "Pair", "Gap between bodies (mm)", "Pole centre to pole centre (mm)", "Copper to copper (mm)", "Needed (mm)", "Result"], rows) + """

**Field wiring:** the gap between the plug bodies (4.2 to 5.4 mm) is smaller than the requirement. A loose strand or a bent wire can cross it. P2 therefore asks for an insulating rib between the two plug recesses of the housing,
at least 3 mm above the plugs, and for the same rib in the terminal cover. This goes to the housing drawing in Stage 3 and to the certifier.

**PS1 zone rule (replaces "no copper under PS1"):**

1. Primary zone: from the AC-pin end of PS1 to 12 mm inwards (the AC pins sit 4 to 5.7 mm from that end, READ), all layers: mains nets only.
2. Isolation band: the next 8 mm, all layers: no copper, no parts, no vias.
3. Secondary zone: the rest of the PS1 area. SMD parts and copper are allowed on the **opposite** side and on inner layers. On the PS1 side: no exposed copper, no vias without solder mask, no through-hole pins.
4. J60 and J61 are SMD types, so no pin reaches the PS1 side.

MEAN WELL's data sheet gives no such rule (READ: not stated). This rule is PROPOSED; ask MEAN WELL to confirm it."""
    K.write("LCP-CAL-INS", "insulation", "Terminal gaps and PS1 zone (Stage 0 part)", body)
