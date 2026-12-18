"""Insulation coordination of every barrier, terminal gaps and PS1 zone. Table values from TI notes that quote IEC 60664-1 (RE-10)."""
import common as K

# Altitude factor for clearances, IEC 60664-1 table A.2: 4,000 and 5,000 m quoted by TI (READ: SLUAAR5 p.10, SLUP419 p.10); 2,000 m = 1 by definition; 3,000 m from memory (ASSUMPTION)
ALT_T = {2000: 1.0, 3000: 1.14, 4000: 1.29, 5000: 1.48}
ALT_F = ALT_T[3000]
IMP = {("I", 300): 1.5, ("II", 300): 2.5, ("III", 300): 4.0, ("IV", 300): 6.0, ("II", 50): 0.5, ("III", 50): 0.8}     # kV, table F.1 as quoted in SLUP419 p.8 (READ)
CLR = {0.5: 0.2, 0.8: 0.2, 1.5: 0.5, 2.5: 1.5, 4.0: 3.0, 6.0: 5.5}     # mm at pollution degree 2, table F.2 as quoted in SLUP419 p.8 and SLUAAR5 p.9 (READ; 0.8 kV: ASSUMPTION)
STEP = {0.5: 0.8, 0.8: 1.5, 1.5: 2.5, 2.5: 4.0, 4.0: 6.0, 6.0: 8.0}    # reinforced = next higher impulse voltage (READ, same pages)
CLR_R = {f"OVC {c}": CLR[STEP[IMP[(c, 300)]]] for c in ("II", "III")}


def creep(v):
    """Basic creepage, pollution degree 2, material group III, mm. READ points 63 V: 1.25, 400 V: 4.0, 800 V: 8.0 (table F.4 in SLUP419 p.8): 1 mm per 100 V above 125 V."""
    return 1.25 if v <= 125 else v / 100


CRP_R = 2 * creep(300)      # reinforced creepage = twice the basic value (READ)


def need(ovc="OVC III", alt=3000):
    return max(CLR_R[ovc] * ALT_T[alt], CRP_R)


def pole(x, pitch, n, i):      # centre of pole i in a header starting at x (1.8 mm end wall, as plug_w)
    return x + 1.8 + pitch * (i + 0.5)


GAPS = [  # product, pair, body gap, centre distance between the nearest live mains or contact pole and the first SELV pole
    ("C60", "X10 (N) to X11 (first pole)", 24 - (1 + 18.84), pole(24, 3.5, 9, 0) - pole(1, 5.08, 3, 1)),
    ("C24", "X10 (N) to X11 (first pole)", 30 - (1 + 18.84), pole(30, 3.5, 8, 0) - pole(1, 5.08, 3, 1)),
    ("C24", "X13 (Q1.1) to X20/21 (D+)", 76 - (1 + 69.64), pole(76, 3.5, 4, 0) - pole(1, 5.08, 13, 12)),
    ("C60R", "X13 (Q1.7) to X12 (L+)", 113 - (1 + 105.2), pole(113, 3.5, 6, 0) - pole(1, 5.08, 20, 19)),
    ("C60R", "X14 (FE) to X15 (5L)", 115.6 - (60.5 + 45.6), pole(115.6, 5.08, 10, 0) - pole(60.5, 3.5, 12, 11)),
]
PAD = 2.2      # pad allowance, both sides together, mm

def barrier(v, ovc, kind, alt):
    """(clearance, creepage, test voltage) for a circuit of v volts. kind: reinforced, basic, functional."""
    u = 300 if v > 50 else 50
    k = IMP[(ovc, u)]
    k = STEP[k] if kind == "reinforced" else k
    c = CLR[k] * ALT_T[alt]
    e = creep(v) * (2 if kind == "reinforced" else 1)
    tov = (v + 1200) * (2 if kind == "reinforced" else 1)      # temporary overvoltage rule U + 1,200 V for 5 s (ASSUMPTION, from memory)
    return c, max(c, e), tov


def barriers():
    """Every barrier: (name, between, working voltage V, OVC, insulation, altitude m, design mm, source, type test, routine test)."""
    import relay_fit as RF
    r = RF.distances()
    rc = min(x["coil"][0] for x in r.values())
    lv = min(x["lv"][0] for x in r.values())
    # name, between, working voltage (V AC), OVC, insulation, altitude, design value (mm), source, test type, test routine
    return [
        ("Mains to 24 V side, circuit board", "X10 L1, N and the PS1 band", 264, "III", "reinforced", 2000, 8.0, "PS1 zone rule, 8 mm band", "3,000 V AC, 60 s", "3,000 V AC, 2 s"),
        ("Mains to 24 V side, terminals", "X10 to X11", 264, "III", "reinforced", 2000, min(c - PAD for _, b, _, c in GAPS if b.startswith("X10")), "Copper to copper on the board", "with the first", "with the first"),
        ("L1 to N", "X10, F1, RV1", 264, "III", "basic", 2000, 3.0, "Layout rule", "with impulse test only", "-"),
        ("Mains to FE / PE", "X10 PE, clip", 264, "III", "basic", 2000, 3.0, "Layout rule", "1,500 V AC, 60 s", "1,500 V AC, 2 s"),
        ("Relay contact copper to coil pins", "K1-K24", 250, "III", "reinforced", 2000, rc, "relay_fit.md", "3,000 V AC, 60 s", "3,000 V AC, 2 s"),
        ("Relay contact to other low-voltage parts", "Contact area to the nearest copper", 250, "III", "reinforced", 2000, lv, "relay_fit.md", "with the line above", "with the line above"),
        ("Relay group to group", "1L, 2L, ... 6L", 250, "III", "basic", 2000, 3.0, "Layout rule, plus slot", "1,500 V AC, 60 s", "1,500 V AC, 2 s"),
        ("Digital input group to logic", "1M-5M to M", 30, "II", "functional", 3000, 3.5, "ISO1212 land pattern, 3.6 mm between the pad rows; layout rule 3.5 mm (pcb/boards_a.py FUNC)", "500 V AC, 60 s", "500 V AC, 2 s"),
        ("Digital input group to group", "1M, 2M, ... 5M", 30, "II", "functional", 3000, 1.3, "3.5 mm terminal: 1.4 mm pad to pad; layout rule 1.3 mm (pcb/boards_a.py GROUP)", "500 V AC, 60 s", "500 V AC, 2 s"),
        ("Transistor field side to logic", "X13 M, 1L+ ... 3L+ to M", 30, "II", "functional", 3000, 3.5, "Layout rule 3.5 mm (pcb/boards_a.py FUNC); ISO7741F, ISO7721F bodies", "500 V AC, 60 s", "500 V AC, 2 s"),
        ("RS-485 and DMX port to logic, port to port", "X20, X21", 30, "II", "functional", 3000, 4.0, "Layout rule 4 mm (pcb/boards_a.py PORT); ISOW1412: 5,000 V rms part", "500 V AC, 60 s", "500 V AC, 2 s"),
    ]


if __name__ == "__main__":
    B = barriers()
    tb, bad = [], 0
    for n, w, v, o, k, alt, d, src, tt, tr in B:
        c, e, tov = barrier(v, o, k, alt)
        ok = d >= e - 1e-9
        bad += not ok
        tb.append([n, w, f"{v}", o, k, f"{alt:,}", f"{ALT_T[alt]:g}", f"{c:.1f}", f"{e:.1f}", f"{d:.1f}", src, "OK" if ok else "**TOO SMALL**", tt, tr])
    rows = [[a, b, f"{g:.1f}", f"{c:.1f}", f"{c - PAD:.1f}", f"{need():.1f}", "OK on the board" if c - PAD >= need() else "TOO SMALL"] for a, b, g, c in GAPS]
    body = f"""**Result: {len(B) - bad} of {len(B)} barriers have enough distance, measured in the plans or set as a layout rule.**

## Basis

- Pollution degree 2 (closed cabinet). Mains circuits: overvoltage category III, 300 V. Circuits up to 30 V: category II.
- Mains variants are used up to 2,000 m (owner decision DP-02), so the altitude factor is 1. The 24 V variants: 3,000 m, factor {ALT_F:g}. The layout rule stays at **{need():.1f} mm**, the value for 3,000 m, as reserve.
- FR-4 is taken as material group III, CTI 175 or more (ASSUMPTION; the board maker must state the CTI).
- Values come from two TI notes that quote IEC 60664-1 (READ, RE-10). The standards themselves (IEC 60664-1, IEC 61010-2-201) were **not opened**. The certifier confirms every line.
- Test voltages: U + 1,200 V for basic insulation, twice that for reinforced, rounded up (ASSUMPTION, from memory): {barrier(250, "III", "basic", 2000)[2]:,.0f} V and {barrier(250, "III", "reinforced", 2000)[2]:,.0f} V for 250 V circuits. 500 V AC for low-voltage groups is our choice.
  L and N are joined for the test, so RV1 sees no voltage.

## Barriers

""" + K.table(["Barrier", "Between", "Working voltage (V)", "OVC", "Insulation", "Altitude (m)", "Factor", "Clearance needed (mm)", "Creepage needed (mm)", "Design (mm)", "Where", "Result", "Type test", "Every unit"], tb) + f"""

Ethernet: the barrier is the transformer inside the RJ45 jack (TMJD4012BENL). The board has no Ethernet barrier of its own: the cable side ends in the jack. The maker's insulation value of the jack was NOT VERIFIED.

Digital input groups: the old plan asked for 4 mm between groups. At the 3.5 mm terminals only 1.4 mm is possible from pad to pad. For 30 V, functional insulation, 1.25 mm is enough. The layout uses 1.3 mm.

## Relay tracks: solved by the taller housing (DP-14 B)

All contact tracks run on the two outer layers, inside contact areas that keep {need():.1f} mm or more to every coil pin and to all low-voltage copper (relay_fit.md). Where a front and a rear track cross, the full board thickness is between them.
No 250 V copper is on an inner layer, so the question about insulation inside the board does not come up.

## Terminal gaps

Requirement used: the larger of clearance {CLR_R['OVC III']} mm x {ALT_F} (3,000 m, OVC III) and creepage {CRP_R:.1f} mm = **{need():.1f} mm** reinforced.

""" + K.table(["Product", "Pair", "Gap between bodies (mm)", "Pole centre to pole centre (mm)", "Copper to copper (mm)", "Needed (mm)", "Result"], rows) + """

**Field wiring:** the gap between some plug bodies (4.2 to 5.4 mm) is smaller than the requirement. A loose strand or a bent wire can cross it. The housing therefore needs an insulating rib between every mains or relay plug and its 3.5 mm neighbour,
at least 3 mm above the plugs, and the same rib in the terminal cover. This goes to the housing drawing in Stage 3 and to the certifier.

**PS1 zone rule (replaces "no copper under PS1"):**

1. Primary zone: from the AC-pin end of PS1 to 12 mm inwards (the AC pins sit 4 to 5.7 mm from that end, READ), all layers: mains nets only.
2. Isolation band: the next 8 mm, all layers: no copper, no parts, no vias.
3. Secondary zone: the rest of the PS1 area. SMD parts and copper are allowed on the **opposite** side and on inner layers. On the PS1 side: no exposed copper, no vias without solder mask, no through-hole pins.
4. J60 and J61 are SMD types, so no pin reaches the PS1 side.

MEAN WELL's data sheet gives no such rule (READ: not stated). This rule is PROPOSED; ask MEAN WELL to confirm it."""
    K.write("LCP-CAL-INS", "insulation", "Insulation coordination, terminal gaps and PS1 zone", body)
