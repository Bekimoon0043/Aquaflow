"""F1 (mains) and F2 (24 V): rating, I2t against inrush and surge, temperature. Field and varistor data from the makers' sheets (RE-10)."""
import math

import common as K
import holdup as H
import power_thermal as P

# Schurter UMT 250, SMD 10.1 x 3 mm, time-lag T, IEC 60127-4 (READ): rating -> (melting I2t at 10 x In, typ, A2s; breaking capacity; order number)
UMT = {3.15: (14.0, "200 A at 250 V AC", "3403.0171.xx"), 5.0: (38.0, "100 A at 125 V DC, 200 A at 63 V DC (UL)", "3403.0173.xx")}
F1, F2 = 3.15, 5.0
K_CONT, K_T = 0.75, 0.80        # continuous use and hot air at 85 C, time-lag fuse (ASSUMPTION; the sheet has no curve)
PF = 0.5                        # power factor of a small supply without PFC (ASSUMPTION)
VPK = 264 * math.sqrt(2)
HOLD = {"IRM-30-24": (0.040, 45.0), "IRM-60-24": (0.050, 60.0)}   # hold-up at 230 V AC (s), cold inrush at 230 V AC (A): READ
V_LOW = 100.0                   # DC-link voltage where the module stops (ASSUMPTION)
PULSE = 0.30                    # share of the melting I2t allowed for 10,000 starts (ASSUMPTION, usual rule 20-30 %)


def mains(name):
    v, load, worst, _ = P.budget(name)
    m = P.PSU[v["psu"]]
    th, ip = HOLD[v["psu"]]
    pin = m["W"] / m["eff"]
    cdc = 2 * pin * th / ((230 * math.sqrt(2)) ** 2 - V_LOW ** 2)     # DC-link capacitor that gives the stated hold-up
    ipk = ip * 264 / 230
    i2t = 0.5 * cdc * VPK * ipk                                        # RC charging: R = Vpk / Ipk, I2t = C Vpk^2 / 2R
    return dict(i=worst / m["eff"] / (85 * PF), ifull=0.8 * m["W"] / m["eff"] / (85 * PF), cdc=cdc, ipk=ipk, i2t=i2t, psu=v["psu"])


def surge(v_open=1000.0, r=2.0, v_clamp=710.0, tau=20e-6):
    """Line to neutral surge that runs through F1 and RV1. 8/20 us current, taken as a half sine of 25 us."""
    i = (v_open - v_clamp) / r
    return i, i * i * 25e-6 / 2


def dc(name):
    v = P.VAR[name]
    a, b = P.electronics(v["p"])
    i = (a + b) / 19.2 + v["sensor"] + v["sys"]
    c = 220e-6
    return i, 0.5 * c * 28.8 ** 2 / 0.15     # 0.15 ohm: fuse, cable, MOSFET, capacitor (ASSUMPTION)


if __name__ == "__main__":
    u1, u2 = F1 * K_CONT * K_T, F2 * K_CONT * K_T
    m = {n: mains(n) for n in ("LC-C24R", "LC-C60R")}
    si, se = surge()
    t = K.table(["Product", "Module", "Current at 85 V AC, rated load (A)", "Module at 80 % output, 85 V AC (A)", "F1 usable (A)", "DC-link capacitor (uF, CALC)", "Inrush at 264 V AC, cold (A)", "Inrush I2t (A2s)", f"Allowed ({PULSE:.0%} of {UMT[F1][0]:g})", "Result"],
                [[n, d["psu"], f"{d['i']:.2f}", f"{d['ifull']:.2f}", f"{u1:.2f}", f"{d['cdc'] * 1e6:.0f}", f"{d['ipk']:.0f}", f"{d['i2t']:.2f}", f"{PULSE * UMT[F1][0]:.1f}",
                  "OK" if d["ifull"] <= u1 and d["i2t"] <= PULSE * UMT[F1][0] else "**FAIL**"] for n, d in m.items()])
    d = {n: dc(n) for n in ("LC-C24T", "LC-C60T")}
    t2 = K.table(["Product", "Current at 19.2 V, rated load (A)", "F2 usable (A)", "Inrush I2t into C3 (A2s)", f"Allowed ({PULSE:.0%} of {UMT[F2][0]:g})", "Result"],
                 [[n, f"{i:.2f}", f"{u2:.2f}", f"{e:.2f}", f"{PULSE * UMT[F2][0]:.1f}", "OK" if i <= u2 and e <= PULSE * UMT[F2][0] else "**FAIL**"] for n, (i, e) in d.items()])
    body = f"""**Result: one fuse family for both places, Schurter UMT 250 (time-lag, SMD, 10.1 x 3 mm, -55 to 125 C, READ).** F1 = {F1:g} A ({UMT[F1][2]}), F2 = {F2:g} A ({UMT[F2][2]}).
Both fit the placement plans and need no holder.

## F1, mains input (R variants)

{t}

- The inrush I2t is not in the module data sheet. It is calculated from the cold inrush current and the hold-up time (both READ), so it is an estimate.
- **Surge:** 1 kV between L and N through 2 ohm gives {si:.0f} A in RV1 and F1, {se:.2f} A2s: F1 stays intact (CALC; clamp 710 V, EXTRACT).
- **Breaking capacity is {UMT[F1][1]} (READ). This is the weak point.** A short circuit close to a strong transformer can be higher. The installation manual must ask for a circuit breaker of 10 A or less upstream.
  If the certifier wants a 1,500 A fuse, the only type checked is the 5 x 20 mm ceramic Littelfuse 215 (READ: 1,500 A at 250 V AC, 43 A2s at 3.15 A). It is 22.5 mm long and the mains zone has about 18 mm, so the plan would change.
- The Littelfuse TE5 type 392 was rejected: 32 A breaking capacity at 3.15 A (READ).
- RV1 = TDK S14K275 (B72214S0271K101): 275 V AC, 4.5 kA, 71 J, -40 to 105 C without derating, 15.5 x 5.0 mm, up to 18.5 mm high (READ). RV1 sits behind F1, so a failed varistor blows F1.

## F2, 24 V input (T variants)

{t2}

The 125 V DC rating leaves a wide margin at 28.8 V. With reversed supply no current flows (D2 and D5 back to back, U4 off), so F2 stays intact.

## Terms that are ASSUMPTION

Continuous factor {K_CONT:g}, hot-air factor {K_T:g}, power factor {PF:g}, loop resistance 0.15 ohm, pulse rule {PULSE:.0%}. Measure the real inrush in EVT (T-09)."""
    K.write("LCP-CAL-FUS", "fuses", "Fuses F1 and F2, varistor RV1", body)
