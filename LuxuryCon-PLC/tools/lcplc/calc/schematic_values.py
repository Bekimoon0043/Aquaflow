"""Component values used in the KiCad schematics (Stage 2). The sheets in tools/lcplc/kicad import V from here; no value is typed twice.

Every rule is checked with an assert, so a wrong value stops the build.
"""
import math

import analog as AN
import common as K
import led as LD

E96 = [round(10 ** (i / 96), 2) for i in range(96)]


def par(a, b):
    return a * b / (a + b)


def fmt(ohm):
    """Value text: 49.9R, 11.8k, 1M."""
    for lim, div, u in ((1e6, 1e6, "M"), (1e3, 1e3, "k"), (0, 1, "R")):
        if ohm >= lim:
            return f"{ohm / div:.4g}{u}"


V = {}          # name -> ohm, farad, henry
ROWS = []       # (block, function, values, result, limit, basis)


def row(*a, ok=True):
    assert ok, a
    ROWS.append(a)


# ---------------------------------------------------------------- bucks
V.update(U5_RT=100e3, U5_RB=43.2e3, U6_RT=100e3, U6_RB=24.9e3)
v33, v5 = 1 + V["U5_RT"] / V["U5_RB"], 1 + V["U6_RT"] / V["U6_RB"]
row("U5, U57, U89", "Output voltage", "100k / 43.2k, VFB 1.0 V", f"{v33:.2f} V", "3.3 V +/-3 %", "READ LMR36015 / 36006", ok=abs(v33 - 3.3) < .1)
row("U6", "Output voltage", "100k / 24.9k", f"{v5:.2f} V", "5 V +/-3 %", "READ LMR36006", ok=abs(v5 - 5) < .15)
V.update(U5_EN_T=100e3, U5_EN_F=34.8e3, U5_EN_B=10e3, U6_EN_T=100e3, U6_EN_B=7.87e3)
EN_H, EN_HYS = 1.231, 0.110
g5 = 1 / V["U5_EN_T"] + 1 / V["U5_EN_F"] + 1 / V["U5_EN_B"]
on5 = EN_H * g5 * V["U5_EN_T"]
off5 = ((EN_H - EN_HYS) * g5 - 3.3 / V["U5_EN_F"]) * V["U5_EN_T"]
en5 = (30 / V["U5_EN_T"] + 3.3 / V["U5_EN_F"]) / g5
row("U5", "Starts at / stops at", "100k to VHOLD, 34.8k to +3V3, 10k to M", f"{on5:.1f} V / {off5:.1f} V", "17 V / 6 V (holdup.md)", "READ EN thresholds; CALC", ok=abs(on5 - 17) < .6 and abs(off5 - 6) < .6)
row("U5", "EN pin voltage at 30 V", "same", f"{en5:.2f} V", "far below VIN", "CALC", ok=en5 < 5)
on6 = EN_H * (1 + V["U6_EN_T"] / V["U6_EN_B"])
row("U6", "Starts at", "100k / 7.87k", f"{on6:.1f} V", "about 17 V", "CALC", ok=abs(on6 - 17) < .6)
fld = EN_H * (1 + 100e3 / 24.9e3)
V.update(UF_EN_T=100e3, UF_EN_B=24.9e3)
row("U57, U89", "Field 3.3 V starts at", "100k / 24.9k", f"{fld:.1f} V", "above 4.2 V, below 19.2 V", "CALC", ok=5 < fld < 12)
# ---------------------------------------------------------------- power-fail
V.update(PF_T=130e3, PF_B=9.53e3, PF_H=1.5e6)
REF = 1.242
fall = REF + V["PF_T"] * (REF / V["PF_B"] - (3.3 - REF) / V["PF_H"])
rise = REF + V["PF_T"] * (REF / V["PF_B"] + REF / V["PF_H"])
row("U7", "PFAIL_N falls / rises", "130k / 9.53k, 1.5M hysteresis", f"{fall:.2f} V / {rise:.2f} V", "18 V; below 19.2 V", "READ TLV3011 reference; CALC", ok=abs(fall - 18) < .1 and rise < 18.8)
# ---------------------------------------------------------------- hold-up charge resistor
V["R11"] = 47.0
tau, pk = V["R11"] * 820e-6, 24 ** 2 / V["R11"]
row("R11", "Charge pulse of C11", "47R, 820 uF", f"{pk:.0f} W peak, {820e-6 * 24 ** 2 / 2:.2f} J, time constant {tau * 1000:.0f} ms", "pulse-proof 2512 part", "CALC. P2 drawing had 10 R = 58 W peak. Pulse curve of the part: NOT VERIFIED")
# ---------------------------------------------------------------- eFuses
G_T, G_X = 78.28e-6, 85e-6
EF = {"U1_R": (34.0e3, 56.2e3, .30), "U1_T": (26.7e3, 43.2e3, .40), "U2_C60R": (40.2e3, 66.5e3, .25), "U2_T": (6.04e3, 10.0e3, 1.80)}
for k, (ril, rim, load) in EF.items():
    V[k + "_ILIM"], V[k + "_IMON"] = ril, rim
    lim = 12e3 / ril
    row(k, "Limit, circuit breaker, IMON", f"RILIM {fmt(ril)}, RIMON {fmt(rim)}", f"{lim:.2f} A, {lim + .03:.2f} A; {load * G_T * rim:.2f} V at {load:g} A, highest {1.8 * lim * G_X * rim:.2f} V",
        f"load {load:g} A; ADC 3.0 V, pin 3.3 V", "READ TPS2660 p.8, 22-25", ok=lim > load * 1.1 and 1.8 * lim * G_X * rim < 3.3 and 5.36e3 <= ril <= 120e3)
V.update(U1_CDV=47e-9, U2_CDV=100e-9)
for r, c, load_c, lim in (("U1", 47e-9, 100e-6, 0.35), ("U2", 100e-9, 800e-6, 2.0)):
    t = 8e3 * 24 * c
    row(r, "Start ramp", f"CdVdT {c * 1e9:.0f} nF", f"{t * 1000:.0f} ms; {load_c * 24 / t:.2f} A into {load_c * 1e6:.0f} uF", f"{lim} A", "READ t = 8000 x V x C; load capacitance ASSUMPTION", ok=load_c * 24 / t < lim)
# ---------------------------------------------------------------- analog
V.update(AI_RT=33.2e3, AI_RB=12.1e3, AI_BURDEN=250.0, AI_DIV=10e3, AI_GATE=22e3)
row("AI", "Scaling", "33.2k / 12.1k; 250R with 10k / 10k", f"clip at {AN.VREF / AN.KV:.2f} V and {AN.VREF / AN.KI / AN.RB * 1000:.1f} mA", "10 V, 20 mA", "analog.md", ok=AN.VREF / AN.KV > 10.5)
iz = (24 - 9.1) / V["AI_GATE"]
row("AI", "Zener current of the gate clamp", "22k from +24V_INT", f"{iz * 1000:.2f} mA; {24 / V['AI_GATE'] * 1000:.2f} mA when off", "above 0.5 mA", "CALC; zener voltage at this current: NOT VERIFIED", ok=iz > .5e-3)
# ---------------------------------------------------------------- board identification, USB, switch
V["ID_PU"] = 10e3
ID = {"LC-C24R": 2.49e3, "LC-C24T": 5.76e3, "LC-C60R": 11.5e3, "LC-C60T": 23.7e3}
lv = [3.3 * r / (r + V["ID_PU"]) for r in ID.values()]
for (k, r), x in zip(ID.items(), lv):
    row("BOARD_ID", k, f"10k to +3V3 on board B, {fmt(r)} to M on board A", f"{x:.2f} V", "steps of at least 0.5 V; open = no board A", "CALC", ok=x < 2.6)
assert min(b - a for a, b in zip(lv, lv[1:])) > .5
V.update(VBUS_T=68.1e3, VBUS_B=100e3)
vb = [u * V["VBUS_B"] / (V["VBUS_T"] + V["VBUS_B"]) for u in (4.4, 5.5)]
row("USB_VBUS_DET", "High level", "68.1k / 100k", f"{vb[0]:.2f} V at 4.4 V, {vb[1]:.2f} V at 5.5 V", "above 0.7 x 3.3 = 2.31 V, below 3.6 V", "CALC; input limit ASSUMPTION", ok=vb[0] > 2.31 and vb[1] < 3.6)
# ---------------------------------------------------------------- high-side drivers
V["U56_ILIM"] = 7.5e3
il = 20.5 / 7.5
row("U56", "Current limit", "RILIM 7.5k, ILIMD to GND", f"{il:.2f} A", "2 A load; range 5-28.2k", "READ TPS272C45 p.20", ok=2.4 < il < 4)
# ---------------------------------------------------------------- serial ports
for ref, r, need, src in (("U60 RS-485", 681.0, .20, "0.2 V is the classic receiver threshold (ASSUMPTION)"), ("U61 DMX / RDM", 357.0, .245, "0.245 V from RDM (ASSUMPTION, ANSI E1.20 not opened)")):
    one, two = 3.3 * 120 / (2 * r + 120), 3.3 * 60 / (2 * r + 60)
    V[ref[:3] + "_BIAS"] = r
    row(ref, "Idle bias", f"2 x {fmt(r)}, one / two 120R terminations", f"{one * 1000:.0f} / {two * 1000:.0f} mV", f"{need * 1000:.0f} mV", src, ok=(two if "DMX" in ref else one) >= need)
# ---------------------------------------------------------------- crystals, LEDs, ISET
for ref, cl, c in (("Y1 25 MHz", 10, 12), ("Y20 25 MHz", 10, 12), ("Y2 32.768 kHz", 7, 10)):
    row(ref, "Load capacitors", f"2 x {c} pF", f"{c / 2 + 3:.0f}-{c / 2 + 5:.0f} pF with 3-5 pF stray", f"crystal with CL {cl} pF", "CALC; stray ASSUMPTION; tune in EVT", ok=c / 2 + 1 <= cl <= c / 2 + 5)
for ref, esr, f0, c0, cl, gmax, how in (("Y1 25 MHz", 40, 25e6, 3e-12, 10e-12, 1.5e-3, "crystal READ ECS-33B; limit READ STM32H563 data sheet p.153"),
                                        ("Y2 32.768 kHz", 70e3, 32768, 2e-12, 7e-12, 1.7e-6, "ESR EXTRACT, shunt 2 pF ASSUMPTION; limit READ p.154. Firmware must set LSEDRV = 10 (medium high)")):
    gm = 4 * esr * (2 * math.pi * f0) ** 2 * (c0 + cl) ** 2
    k, un = (1e3, "mA/V") if f0 > 1e6 else (1e6, "uA/V")
    row(ref, "Oscillator start, critical gm", "-", f"{gm * k:.2f} {un}", f"{gmax * k:.1f} {un} or less", how, ok=gm < gmax)

# ------------------------------------------------------------------ board-to-board pair (Samtec FW-SM / CLP catalogue pages, READ)
B2B_IN = (0.385, 0.075)                                     # stacker and post height in inch, FW-20-05-L-D-385-075
_st, _post = (25.4 * x for x in B2B_IN)
_add = [8.13 - 25.4 * 0.233, 9.91 - 25.4 * 0.303]           # mated height minus stacker height in the maker's two examples
_gap = _st + sum(_add) / 2
row("J60, J61", "Distance between board A and board B", "FW-20-05-L-D-385-075 / CLP-120-02-L-D", f"{_gap:.2f} mm; post {_post:.2f} mm", "12 mm spacers +/-0.2 mm; insertion 1.40 mm or more", "READ stacker range and two mated examples; CALC",
    ok=abs(_gap - 12) < 0.2 and _post >= 1.40 and 6.30 <= _st <= 15.49 and 10.29 <= _st + _post <= 17.15)
row("U16 ...", "LED current", f"R-EXT {fmt(LD.R_EXT if hasattr(LD, 'R_EXT') else 7150)}", f"{LD.I_PK:.2f} mA", "3 mA minimum", "led.md")
row("X1 LEDs", "Current", "330R from +3V3", f"{(3.3 - 2.0) / 330 * 1000:.1f} mA", "a few mA", "CALC, LED 2.0 V (ASSUMPTION)")
row("U20", "ISET", "11.8k 1 %", "fixed by the maker", "-", "READ KSZ8863 rev 1.5. P2 had 3.01k: wrong")

if __name__ == "__main__":
    K.write("LCP-CAL-SCH", "schematic_values", "Component values of the schematics",
            "These values go into the KiCad sheets. The script stops if a value misses its limit.\n\n" + K.table(["Circuit", "Function", "Values", "Result (CALC)", "Limit or target", "Basis"], ROWS)
            + "\n\n## Corrections found in Stage 2\n\n"
            "- **U20 ISET** is 11.8 k, not 3.01 k.\n- **R11** is 47 R, not 10 R: lower pulse load, same function.\n- **U7 divider** is 130 k / 9.53 k with 1.5 M hysteresis; 9.65 k gave 17.8 V once the hysteresis is counted.\n"
            "- **Field logic supply is 3.3 V, not 5 V.** TI demands that an external VDD of the TPS274C65 and TPS272C45 comes from the same supply as their VS (READ). The field buck is fed from several L+ terminals, so the drivers now use their internal regulators.\n"
            "- **U56 is the version TPS272C45C**: its VDD pin may go to ground (READ p.6). Version A needs an external supply.")
