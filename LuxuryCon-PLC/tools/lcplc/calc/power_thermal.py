"""Rails, loads, losses, internal temperature, PS1 derating and margins for the four variants."""
import math

import common as K
import led

# ---- loads in mA (typ/max as stated) -----------------------------------------------------------------------------
V33 = [  # (load, C24, C60, label)
    ("U10 STM32H563, 250 MHz", 90, 90, "65 mA max at TJ 85 C (READ DS14258 p.140) + about 25 mA peripherals and I/O (ASSUMPTION)"),
    ("U20 KSZ8863RLLI incl. magnetics", 225, 225, "worst case of 114 mA + 2 x 45 mA (100BASE-TX) and 85 mA + 2 x 70 mA (10BASE-T), READ Micrel rev 1.5 p.92"),
    ("Flash, FRAM, secure element", 50, 50, "ASSUMPTION"),
    ("microSD (writing)", 100, 100, "ASSUMPTION"),
    ("TLC5925 supply", led.DRV["C24"] * led.IDD_MAX, led.DRV["C60"] * led.IDD_MAX, "12 mA max each (READ)"),
    ("ISO1212 logic side", 7 * 1.9, 18 * 1.9, "1.9 mA max each (READ SLLSEY7G p.10)"),
    ("Option slot limit", 200, 200, "PROPOSED limit"),
    ("Supervisor, op-amp, expanders, rest", 20, 25, "ASSUMPTION"),
]
V5 = [
    ("U70 CAN FD, dominant", 70, 70, "70 mA max (READ TCAN1462 p.6)"),
    ("U60 + U61 ISOW1412, both sending", 204, 204, "102 mA max each, 120 R load, 500 kbit/s (READ SLLSF86D p.14)"),
    ("Front LEDs", led.rail_mA("C24"), led.rail_mA("C60"), "calc/led.py"),
    ("Option slot limit", 150, 150, "PROPOSED limit"),
]
EFF33, EFF5 = 0.85, 0.87      # ASSUMPTION at 3.3 V (90 % READ at 5 V, 1 A); READ LMR36006 p.1
R_EFUSE = 0.21                # ohm at 85 C (READ SLVSDG2G p.8); P1 used 0.03-0.1
I_DI, I_DI_MAX = 2.3e-3, 2.83e-3   # A (READ ISO121x p.10: typ 2.25, max 2.83 at 36 V)
COIL = 0.17                   # W (READ Finder 34)
CONTACT = 0.083               # W at 2 A: (0.5 - 0.2) W x (2/6)^2 = 0.033 (READ + CALC) + 0.05 terminals and copper (ASSUMPTION)
PSU = {"IRM-30-24": dict(W=30.0, eff=0.86), "IRM-60-24": dict(W=60.0, eff=0.875)}
# eff: 88.5 % / 90 % READ at 230 V AC; 2.5 points taken off for 115 V AC (ASSUMPTION)
CURVE = [(50, 1.0), (60, 0.75), (70, 0.5), (85, 0.2)]   # READ MEAN WELL derating curve (load fraction against ambient)
PSU_ALT_K = 3.5                         # K per 1000 m above 2000 m, READ note 4


def psu_alt(alt):
    return PSU_ALT_K * max(0.0, alt - 2000) / 1000


def derate(t, alt=2000.0):
    t += psu_alt(alt)
    if t <= 50:
        return 1.0
    for (a, x), (b, y) in zip(CURVE, CURVE[1:]):
        if t <= b:
            return x + (y - x) * (t - a) / (b - a)
    return 0.0


def t_for(frac, alt=2000.0):
    """Highest local air temperature at which PS1 may carry this load fraction."""
    lo, hi = -20.0, 85.0 - psu_alt(alt)
    if derate(hi, alt) >= frac:
        return hi
    for _ in range(60):
        m = (lo + hi) / 2
        lo, hi = (m, hi) if derate(m, alt) >= frac else (lo, m)
    return lo


def rail(rows, p):
    return sum(r[1 if p == "C24" else 2] for r in rows)


def electronics(p):
    return rail(V33, p) * 3.3 / 1000 / EFF33, rail(V5, p) * 5 / 1000 / EFF5


# sensor, sys: rated currents (A); lim: typical eFuse limits; alt: highest site (m). Owner decisions of 2026-12-17: DP-01 (loads), DP-02 (mains variants to 2,000 m only), DP-06
VAR = {
    "LC-C24R": dict(p="C24", w=105, di=14, relays=10, sensor=0.3, sys=0.0, lim=(0.35, 0.0), psu="IRM-30-24", vent=1500.0, alt=2000.0),
    "LC-C24T": dict(p="C24", w=105, di=14, relays=0, sensor=0.4, sys=1.8, lim=(0.45, 2.0), psu=None, vent=1500.0, alt=3000.0),
    "LC-C60R": dict(p="C60", w=175, di=36, relays=24, sensor=0.3, sys=0.25, lim=(0.35, 0.30), psu="IRM-60-24", vent=2500.0, alt=2000.0),
    "LC-C60T": dict(p="C60", w=175, di=36, relays=0, sensor=0.4, sys=1.8, lim=(0.45, 2.0), psu=None, vent=2500.0, alt=3000.0),
}
STAGE0 = {"LC-C24R": dict(sensor=0.4, sys=0.25, lim=(0.45, 0.30), alt=3000.0), "LC-C60R": dict(sensor=0.4, sys=0.5, lim=(0.45, 0.60), alt=3000.0)}   # before the decisions


def budget(name, **over):
    v = dict(VAR[name], **over)
    a, b = electronics(v["p"])
    r = {"3V3 rail at 24 V": a, "5 V rail at 24 V": b, "Relay coils": v["relays"] * COIL}
    elec = a + b + r["Relay coils"]
    load = elec + 24 * (v["sensor"] + v["sys"])
    worst = elec + 24 * 1.05 * (v["lim"][0] + v["lim"][1])
    heat = {"Electronics (3V3 + 5 V rails)": a + b, "Digital inputs": v["di"] * 24 * I_DI, "Relay coils": r["Relay coils"],
            "Relay contacts": v["relays"] * CONTACT, "eFuses U1, U2": R_EFUSE * (v["sensor"] ** 2 + v["sys"] ** 2)}
    if v["psu"]:
        heat["PS1 loss"] = load * (1 / PSU[v["psu"]]["eff"] - 1)
    else:
        rds = 1.6   # hot factor, ASSUMPTION
        if v["p"] == "C24":
            out = (4 * 1.0 ** 2 * 0.072 + 2 * 1.0 ** 2 * 0.045) * rds   # 6 A limit on 2L+: 6 x 1 A (READ RON 72 / 45 mohm)
        else:
            out = 20 * 0.5 ** 2 * 0.072 * rds
        heat["High-side drivers"] = out
        heat["Fast outputs (DRV8844, 4 x 0.5 A, 100 kHz)"] = 4 * (0.5 ** 2 * 0.39 + 24 * 0.5 * 150e-9 * 100e3) + 24 * 5e-3   # READ SLVSBA2E; same as calc/outputs.py
        heat["Field-side supply and input FET"] = 0.6                    # ASSUMPTION
    return v, load, worst, heat


# ---- housing model -------------------------------------------------------------------------------------------------
# Reference: Phoenix ME MAX 35 mm, 99 x 114.5 mm, side by side: 7.5-7.9 W at 20 C, factor 0.57 at 60 C (READ, RE-04).
# Linear: 7.7 / (Tmax - 20) = 0.57 x 7.7 / (Tmax - 60)  ->  Tmax = the internal temperature behind the 4.3 W figure.
TMAX_REF = (60 - 0.57 * 20) / (1 - 0.57)
G_REF = 7.7 / (TMAX_REF - 20)
A_REF = 99 * 35 + 2 * 114.5 * 35
H_HOUSING = 158      # mm, decision DP-14 B
A_OURS = H_HOUSING * 35 + 2 * 95 * 35
CONV = 0.5                                              # share of convection in G, ASSUMPTION


def rho_ratio(alt):
    return math.exp(-alt / 8434)      # isothermal atmosphere


def g_wall(w, alt=3000.0):
    return G_REF * A_OURS / A_REF * w / 35 * ((1 - CONV) + CONV * rho_ratio(alt) ** 0.5)


def rise(heat, w, vent=0.0, alt=3000.0):
    """Internal air rise in K. vent = open area of the bottom slots in mm2 (same area at the top), chimney height 0.1 m."""
    g = g_wall(w, alt)
    lo, hi = 0.0, 400.0
    for _ in range(80):
        dt = (lo + hi) / 2
        t = 333 + dt
        q = 0.6 * vent * 1e-6 * math.sqrt(9.81 * 0.1 * dt / t)
        rho = 353 / t * rho_ratio(alt)
        if g * dt + rho * 1007 * q * dt > heat:
            hi = dt
        else:
            lo = dt
    return lo


T_PARTS = 80.0    # highest internal air for 85 C parts, 5 K hot-spot allowance (ASSUMPTION)


def limits(name, vent=True, **over):
    v, load, worst, heat = budget(name, **over)
    h = sum(heat.values())
    d = rise(h, v["w"], v["vent"] if vent else 0.0, v["alt"])
    amb_parts = T_PARTS - d
    amb_psu = t_for(load / PSU[v["psu"]]["W"], v["alt"]) - d if v["psu"] else None
    amb = min(x for x in (amb_parts, amb_psu) if x is not None)
    return dict(v=v, load=load, worst=worst, heat=heat, total=h, rise=d, parts=amb_parts, psu=amb_psu, amb=amb)


if __name__ == "__main__":
    n = VAR.keys()
    f = lambda x, d=1: "-" if x is None else f"{x + 0.0 if abs(x) >= 0.5 * 10 ** -d else 0:.{d}f}"
    keys = []
    for k in n:
        keys += [x for x in budget(k)[3] if x not in keys]
    L = {(k, s): limits(k, vent=s) for k in n for s in (False, True)}
    rails = "\n\n".join(K.table([f"{t} (mA)", "C24", "C60", "Basis"], [[r[0], f"{r[1]:.0f}", f"{r[2]:.0f}", r[3]] for r in rows] +
                                [["**Total**", f"**{rail(rows, 'C24'):.0f}**", f"**{rail(rows, 'C60'):.0f}**", cap]])
                        for t, rows, cap in (("3V3 rail", V33, "U5 LMR36015 rated 1.5 A"), ("5 V rail", V5, "U6 LMR36006 rated 0.6 A")))
    heat = K.table(["Heat inside the housing (W)"] + list(n), [[x] + [f(L[(k, False)]["heat"].get(x), 2) for k in n] for x in keys] +
                   [["**Total**"] + [f"**{L[(k, False)]['total']:.1f}**" for k in n]])
    psu = []
    for k in n:
        l = L[(k, True)]
        if l["psu"] is None:
            continue
        W = PSU[l["v"]["psu"]]["W"]
        ti = 40 + l["rise"]
        av = derate(ti, l["v"]["alt"]) * W
        psu.append([k, l["v"]["psu"], f(l["load"]), f(l["worst"]), f(ti), f(av), f"**{av - l['load']:+.1f}**", f"{av - l['worst']:+.1f}", f(0.8 * W)])
    psu = K.table(["Variant", "PS1", "Load, rated (W)", "Load at the eFuse limits (W)", "Internal air at 40 C cabinet air, vented (C)",
                   "PS1 available there (W)", "Margin, rated", "Margin, eFuse limits", "PS1 at 85 V AC, cool (W)"], psu)
    th = K.table(["Variant", "Altitude (m)", "Housing", "Internal rise (K)", "Internal air at 60 C (C)", "Margin to 80 C (K)", "Max cabinet air: parts (C)", "Max cabinet air: PS1 (C)", "**Max cabinet air (C)**"],
                 [[k, f"{VAR[k]['alt']:,.0f}", "vented" if s else "closed", f(l["rise"]), f(60 + l["rise"]), f"{T_PARTS - 60 - l['rise']:+.0f}", f(l["parts"], 0), f(l["psu"], 0), f"**{f(l['amb'], 0)}**"] for (k, s), l in L.items()])
    opts = [("**LC-C24R as decided: sensor 0.3 A, no 24V_SYS, 2,000 m**", "LC-C24R", {}),
            ("LC-C24R as Stage 0: 0.4 A + 0.25 A, 3,000 m", "LC-C24R", STAGE0["LC-C24R"]),
            ("LC-C24R as decided, if it were used at 3,000 m (not permitted, DP-02)", "LC-C24R", dict(alt=3000.0)),
            ("LC-C24R as decided, sensor supply not used", "LC-C24R", dict(sensor=0.0)),
            ("LC-C24R as decided, half of the relays on", "LC-C24R", dict(relays=5)),
            ("**LC-C60R as decided: sensor 0.3 A, 24V_SYS 0.25 A, 2,000 m**", "LC-C60R", {}),
            ("LC-C60R as Stage 0: 0.4 A + 0.5 A, 3,000 m", "LC-C60R", STAGE0["LC-C60R"]),
            ("LC-C60R as decided, if it were used at 3,000 m (not permitted, DP-02)", "LC-C60R", dict(alt=3000.0)),
            ("LC-C60R as decided, no modules", "LC-C60R", dict(sys=0.0)),
            ("LC-C60R as decided, half of the relays on", "LC-C60R", dict(relays=12)),
            ("**LC-C24T, 3,000 m**", "LC-C24T", {}), ("LC-C24T, module supply 0.9 A", "LC-C24T", dict(sys=0.9)),
            ("**LC-C60T, 3,000 m**", "LC-C60T", {}), ("LC-C60T, module supply 0.9 A", "LC-C60T", dict(sys=0.9))]
    o = K.table(["Option", "PS1 load (W)", "Heat (W)", "Max cabinet air (C)"], [[t, f(l["load"]), f(l["total"]), f"**{l['amb']:.0f}**"] for t, l in ((t, limits(k, **ov)) for t, k, ov in opts)])
    lim = {105: 12.9, 175: 21.5}
    p1 = K.table(["Variant", "Heat (W)", "P1 plastic limit (W)", "Margin (W)"], [[k, f(L[(k, False)]["total"]), lim[VAR[k]["w"]], f"{lim[VAR[k]['w']] - L[(k, False)]['total']:+.1f}"] for k in n])
    body = f"""## Result in plain words

Rated cabinet air at full load with vent slots: {", ".join(f"**{k} {L[(k, True)]['amb']:.0f} C** (to {VAR[k]['alt']:,.0f} m)" for k in n)}.
The owner's decisions are included: lower loads on the mains variants (DP-01) and use of the mains variants up to 2,000 m only (DP-02). **The mains variants and the C24T do not reach +60 C.** The C60T reaches it by less than the uncertainty of the model. The P1 check passed only because its limit (4.3 W per 35 mm of width) was the wrong test:
Phoenix's 0.57 factor at 60 C implies about {TMAX_REF:.0f} C inside the reference housing (CALC, linear model). That is the plastic's limit. Our electronics are 85 C parts and PS1 gives nothing above 85 C.

The internal temperature is an **estimate, about +/-30 % on the rise** (ASSUMPTION). Only thermal test T-08 gives the real value.

## Rails

{rails}

3V3 rail at the 24 V side: {electronics('C24')[0]:.2f} W (C24), {electronics('C60')[0]:.2f} W (C60). 5 V rail: {electronics('C24')[1]:.2f} W (C24), {electronics('C60')[1]:.2f} W (C60).
P1 used 4.2 W and 5.4 W in total.

## Heat

{heat}

### Against the P1 plastic limit (kept for comparison only)

{p1}

## Temperature

Model: wall conductance {G_REF:.4f} W/K per 35 mm from RE-04, scaled by surface to {H_HOUSING} x 95 mm (front, top and bottom), modules on both sides. Air density ratio {rho_ratio(2000):.2f} at 2,000 m and {rho_ratio(3000):.2f} at 3,000 m, convection share {CONV:.0%} (ASSUMPTION).
Vented = chimney flow through {VAR['LC-C24R']['vent']:.0f} mm2 (C24) or {VAR['LC-C60R']['vent']:.0f} mm2 (C60) open area at the bottom and the same at the top.

{th}

## PS1

Curve READ: 100 % to 50 C, 75 % at 60 C, 50 % at 70 C, 20 % at 85 C, then off. Above 2,000 m MEAN WELL derates by {PSU_ALT_K} C per 1,000 m (READ, note 4). The mains variants are rated to 2,000 m, so this does not apply.

{psu}

Correction to P1: "80 % efficiency at 85 V AC" was a misreading. The graph shows the permitted **output** at 85 V AC (80 %). Efficiency is 88.5 % (IRM-30) and 90 % (IRM-60) at 230 V AC (READ).

MEAN WELL also states an operating altitude of 2,000 m and OVC III up to 2,000 m (READ). Addis Ababa is at 2,355 m. **Decision DP-02: only the 24 V variants are used above 2,000 m.**

## Options

{o}
"""
    K.write("LCP-CAL-PWR", "power_thermal", "Power and thermal budget, all four variants", body)
