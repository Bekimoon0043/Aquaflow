"""24 V digital inputs: RTHR and RSENSE from TI's equations, limits of IEC 61131-2, heat, surge load, speed."""
import math

import common as K

RTHR, RSENSE, CIN = 1000.0, 562.0, 10e-9
TOL = 0.01
I_TYP = 2.25e-3                                   # READ SLLSEY7G equation 1, at 562 ohm
I_ON_MIN, I_MAX30, I_MAX36 = 2.05e-3, 2.75e-3, 2.83e-3    # READ p.10
VIH_IC, VIL_IC = 8.25, 7.1                        # READ equations 2, 3: typical thresholds at the SENSE side
VS_MAX = 60.0                                     # READ p.22
T3 = dict(on=11.0, off=5.0, i_on=2.0e-3, i_off=1.5e-3)    # IEC 61131-2 type 3 (11 V: READ in TI p.21; the others from memory, ASSUMPTION)
T1 = dict(on=15.0, off=5.0, i_on=2.0e-3, i_off=0.5e-3)


def il(r=RSENSE):
    return I_TYP * 562 / r


def vih(rt=RTHR, rs=RSENSE):
    return VIH_IC + rt * il(rs)


def vil(rt=RTHR, rs=RSENSE):
    return VIL_IC + rt * il(rs)


def vin_max(rt=RTHR, rs=RSENSE):
    return VS_MAX + rt * 2.1e-3 * 562 / rs        # READ equation 4


def surge(v=500.0, r_gen=42.0, vc=0.0):
    """Surge 1.2/50 us through RTHR. Returns peak current, peak power and energy in RTHR."""
    i = (v - vc) / (RTHR + r_gen)
    tau = 50e-6 / math.log(2)
    return i, i * i * RTHR, i * i * RTHR * tau / 2


if __name__ == "__main__":
    ip, pp, ee = surge()
    V_MMA = 750.0                                 # READ by eye from the graph
    v500 = ip * RTHR
    tau = (RTHR * (1 + TOL)) * CIN
    on10 = 10.95                                  # guaranteed ON for RTHR = 1 k, READ p.11 (Stage 0 reading)
    off10 = 8.7
    rows = [["1 k (chosen)", f"{vih():.1f}", f"{vil():.1f}", "type 3 and type 1", f"{vin_max():.0f}"], ["2.5 k (TI for type 1)", f"{vih(2500):.1f}", f"{vil(2500):.1f}", "type 1 only", f"{vin_max(2500):.0f}"],
            ["0", f"{vih(0):.1f}", f"{vil(0):.1f}", "types 1, 2, 3, poor surge strength", f"{vin_max(0):.0f}"]]
    heat = [["RTHR, 24 V", f"{I_TYP ** 2 * RTHR * 1000:.1f} mW"], ["RTHR, 36 V, highest current", f"{I_MAX36 ** 2 * RTHR * 1000:.1f} mW of 250 mW"], ["Whole channel, 24 V", f"{24 * I_TYP * 1000:.0f} mW"],
            ["Whole channel, 30 V, highest current", f"{30 * I_MAX30 * 1000:.0f} mW"], ["One ISO1212, both channels, 30 V", f"{2 * (30 - RTHR * I_MAX30) * I_MAX30 * 1000:.0f} mW"]]
    body = f"""**Result: RTHR = 1 k and RSENSE = 562 R 1 % meet type 3 and type 1 on every input. The steady heat is small. The surge decides the resistor type and limits a line to its field ground to 500 V.**

## Thresholds (TI equations 1 to 4, SLLSEY7G p.21-22, READ)

Current limit {il() * 1000:.2f} mA typical, {I_ON_MIN * 1000:.2f} to {I_MAX30 * 1000:.2f} mA up to 30 V (READ).

{K.table(["RTHR", "ON from (V, typical)", "OFF below (V, typical)", "Meets", "Highest input voltage (V)"], rows)}

| IEC 61131-2 limit | Needed | Design | Result |
|---|---|---|---|
| Type 3: ON at | {T3['on']:g} V | {on10:g} V worst case (READ) | {'OK' if on10 <= T3['on'] else '**FAIL**'}, only {T3['on'] - on10:.2f} V margin |
| Type 1: ON at | {T1['on']:g} V | {on10:g} V | {'OK' if on10 <= T1['on'] else '**FAIL**'} |
| OFF at | {T3['off']:g} V | {off10:g} V worst case (READ) | {'OK' if off10 >= T3['off'] else '**FAIL**'} |
| Current when ON, at least | {T3['i_on'] * 1000:g} mA | {I_ON_MIN * 1000:g} mA | {'OK' if I_ON_MIN >= T3['i_on'] else '**FAIL**'} |

The ON margin is small, so RTHR must stay at 1 % tolerance: 1 % of RTHR moves the threshold by {RTHR * 0.01 * I_TYP * 1000:.0f} mV. The IEC limits for OFF and current are from memory (ASSUMPTION).

Two-wire sensors: their rest current must stay below the OFF current. Type 3 allows {T3['i_off'] * 1000:g} mA (ASSUMPTION). Check it on the sensors that are really used.

## Heat

{K.table(["Item", "Value (CALC)"], heat)}

## Surge

TI tested this circuit (RTHR 1 k, CIN 10 nF) to 1 kV line to earth and line to line, but only **500 V from a line to its field ground** (READ, table 8-1). 1 kV there needs RTHR 2.5 k (type 1 only) or CIN 330 nF. So 500 V is the design limit.

- **RTHR: Vishay MMA 0204, 1 k, 1 %** (thin-film MiniMELF). Its 1.2/50 us pulse graph allows about {V_MMA:.0f} V at 1 k (READ, doc 28963 p.8, value read by eye). Worst voltage here: {v500:.0f} V at 500 V line to field ground. In a 1 kV line-to-line surge two resistors share the voltage.
- Load of RTHR at 500 V: {ip:.2f} A peak, {pp:.0f} W peak, {ee * 1000:.1f} mJ (CALC, 1.2/50 us, TVS voltage neglected). Steady rating 0.25 W (READ).
- Slow inputs: CIN 10 nF stays.
- Fast inputs I0.0 to I0.5: no CIN, a TVS instead. **The TVS sits after RTHR** (READ, TI figure 8-10), so RTHR limits its current. Stage 0 had drawn it before RTHR; the plan is corrected.
- TVS: TI names the Vishay GSOT36C. Its sheet says 36 V stand-off and at most 60 V at 1 A (READ, rev 3.0), which is the limit of the input IC ({VS_MAX:.0f} V). It is **end of life since January 2025** (READ). Its named successor VGSOT36C is chosen; its own sheet did not open: NOT VERIFIED. 3 pieces serve 6 inputs.

## Speed of the fast inputs

With CIN 10 nF the input time constant would be {tau * 1e6:.0f} us, about {1 / (2 * math.pi * tau) / 1000:.0f} kHz: too slow. Without CIN a 200 kHz signal has pulses of {1 / 200e3 / 2 * 1e6:.1f} us; the isolator handles 4 Mbit/s (READ).
The limit is the sensor: an open-collector PNP sensor pulls the line down only through 2 mA. With 1 nF of cable (about 10 m, ASSUMPTION) the fall takes about {24 * 1e-9 / I_TYP * 1e6:.0f} us. **200 kHz needs a push-pull encoder output.** This goes into the manual and test T-02."""
    K.write("LCP-CAL-DIN", "inputs", "Digital inputs: thresholds, heat, surge and speed", body)
