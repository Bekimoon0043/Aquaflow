"""Outputs: relay ratings and heat, fast outputs (DRV8844), high-side drivers, field surge, eFuses, board C cable."""
import common as K
import power_thermal as PT

AC15_VA = 300.0      # READ Finder 34 series p.3: 300 VA at 230 V AC
I_AC15 = AC15_VA / 230
POLE = 6.0
L2 = 4 * 1.0 + 2 * 2.0
RILIM = 12.0         # k x A, READ TPS2660: 12 k = 1 A
# DRV8844, READ SLVSBA2E p.5-7
RDS, R_JA, TR, VM_MAX, TJ_MAX, I_OCP, TDEAD = 0.39, 31.6, 150e-9, 65.0, 150.0, 3.0, 90e-9
IVM = 5e-3
I_FAST, F_FAST = 0.5, 100e3
P_COND = I_FAST ** 2 * RDS
P_SW = 24 * I_FAST * (2 * TR) / 2 * F_FAST
P_DRV = 4 * (P_COND + P_SW) + 24 * IVM
HOT = 1.6            # on-resistance, hot against cold (ASSUMPTION)
R65, R45 = 0.072, 0.045      # READ TPS274C65, TPS272C45 (cold)
V_TVS = 53.3         # READ Vishay 88392, SMBJ33A at 11.3 A


def rilim(a):
    return RILIM / a


if __name__ == "__main__":
    t = {c: PT.limits(c) for c in PT.VAR}
    ti = {c: l["amb"] + l["rise"] for c, l in t.items()}
    drv = [[c, f"{ti[c]:.0f}", f"{P_DRV:.2f}", f"{ti[c] + P_DRV * R_JA:.0f}", f"{TJ_MAX:.0f}", "OK" if ti[c] + P_DRV * R_JA < 125 else "**CHECK**"] for c in ("LC-C24T", "LC-C60T")]
    rel = [[c, n, f"{n * PT.COIL:.1f}", f"{n * PT.CONTACT:.1f}", f"{ti[c]:.0f}", "85 (READ)", f"{85 - ti[c]:.0f} K"] for c, n in (("LC-C24R", 10), ("LC-C60R", 24))]
    hs = [["U55 (C24T), 1 A x 4", f"{4 * R65 * HOT:.2f}"], ["U56 (C24T), 1 A x 2 (6 A limit on 2L+)", f"{2 * R45 * HOT:.2f}"], ["U55-U59 (C60T), 0.5 A x 4, each", f"{4 * 0.25 * R65 * HOT:.2f}"]]
    surge = [["DRV8844 (U53)", f"{VM_MAX:.0f} V absolute maximum (READ)", f"{VM_MAX - V_TVS:.1f} V"], ["TPS274C65", "60 V for less than 1 ms (READ)", f"{60 - V_TVS:.1f} V"], ["TPS272C45C", "60 V (READ)", f"{60 - V_TVS:.1f} V"]]
    body = "## Relay outputs (LC-C24R, LC-C60R)\n\n" + K.table(["Load category", "Rating per output (PROPOSED)", "Basis"], [
        ["AC-1, resistive, 250 V AC", "2 A", "Relay 6 A (READ); 2 A chosen for heat and life"],
        ["**AC-15, contactor coils, 230 V AC**", f"**{I_AC15:.1f} A (300 VA)**", "READ: Finder 34 series p.3, 300 VA at 230 V AC"],
        ["Single-phase motor, 230 V AC", "0.185 kW", "READ p.3. Use a contactor for pumps"],
        ["DC-1, resistive, 24 V DC", "2 A", "READ: 6 A at 24 V"],
        ["**DC-13, valve coils, 24 V DC**", "**2 A only with a diode across the coil**", "READ p.7: with a diode the life is similar to DC-1. No DC-13 value without a diode: not rated"],
        ["110 / 220 V DC", "0.2 / 0.12 A resistive", "READ p.3; not a specified use"]]) + f"""

All relays on, at the highest cabinet air of power_thermal.md:

{K.table(["Variant", "Relays", "Coils (W)", "Contacts at 2 A (W)", "Internal air (C)", "Relay limit (C)", "Margin"], rel)}

Contact value: {PT.CONTACT * 1000:.0f} mW per relay, partly ASSUMPTION. The relays stand 5 mm apart (DP-08, relay_fit.md).

## Fast outputs Q0.0 to Q0.3 (T variants): one DRV8844

**The Stage 0 circuit did not work.** A UCC27524 at 12 V cannot switch off a P-MOSFET whose source is at 24 V: the gate must come up to 24 V. The replacement is one TI **DRV8844**, four half-bridges in one HTSSOP-28 case. It has the level shift, dead time, overcurrent and overtemperature protection inside.

| Item | Value | Basis |
|---|---|---|
| Supply | 8 to 60 V, {VM_MAX:.0f} V absolute maximum | READ SLVSBA2E p.5 |
| On-resistance per switch, hot | {RDS} ohm | READ p.6, 85 C |
| Current limit | 2.5 A continuous, {I_OCP:g} A trip; our rating {I_FAST} A | READ |
| Off without a signal | all inputs have internal pull-downs | READ |
| Heat at {I_FAST} A and {F_FAST / 1000:.0f} kHz, per output | {P_COND * 1000:.0f} mW on-state + {P_SW * 1000:.0f} mW switching | CALC, slowest edge {TR * 1e9:.0f} ns |
| Heat of the chip, four outputs | **{P_DRV:.2f} W** | CALC |
| Dead time {TDEAD * 1e9:.0f} ns, twice per period | {2 * TDEAD * F_FAST * 100:.1f} % of the period at 100 kHz | READ + CALC; small error of the duty cycle |

{K.table(["Variant", "Internal air (C)", "Heat (W)", "Junction (C)", "Limit (C)", "Result (125 C target)"], drv)}

Thermal resistance {R_JA} K/W (READ, TI test board). Our board will differ: thermal vias are needed.
**Open:** TI gives the supply current only below 50 kHz. 100 kHz follows from the edge times, not from a stated limit. Test T-04 must prove it.

## High-side outputs (T variants)

{K.table(["Driver", "Heat (W, CALC)"], hs)}

TPS274C65: 1.6 A per channel with all channels on at 85 C (READ).

## LC-C24T output group 2L+

Four outputs at 1 A and two at 2 A add up to {L2:g} A on one pole limited to {POLE:g} A. **Decision DP-06: the sum on 2L+ is at most {POLE:g} A.** The firmware checks the configuration and watches Q0.4 to Q0.7 through the driver.

## Surge on the field supply 1L+ to 3L+

One SMBJ33A per L+ terminal. It clamps at {V_TVS} V at 11.3 A (READ).

{K.table(["Part", "Limit", "Margin to the clamp voltage"], surge)}

The 40 V MOSFETs of Stage 0 would have failed here. They are gone. Output diodes are 60 V types, not the 40 V SS24.
The TPS274C65 may see more than 40 V only for under 1 ms (READ), so a steady supply above 30 V is not allowed.

## Fuses

See fuses.md.

## eFuses U1 and U2

| Variant | U1 sensor supply | R-ILIM (exact) | U2 24V_SYS | R-ILIM (exact) |
|---|---|---|---|---|
| LC-C24R | 0.3 A, limit 0.35 A | {rilim(0.35):.1f} k | not fitted | - |
| LC-C60R | 0.3 A, limit 0.35 A | {rilim(0.35):.1f} k | 0.25 A, limit 0.30 A | {rilim(0.30):.1f} k |
| LC-C24T, LC-C60T | 0.4 A, limit 0.45 A | {rilim(0.45):.1f} k | 1.8 A, limit 2.0 A | {rilim(2.0):.1f} k |

The fitted 1 % values are in schematic_values.md.

READ: 12 k gives 1 A; the current range ends at 2.23 A. Decisions DP-01 and DP-06.

## Board C cable

J63 is a separate 4-way 3.0 mm connector (2 x 24V_SYS, 2 x M, AWG 20): {1.8 / 2:.1f} A per contact against 5 A per contact
(EXTRACT, distributor data; the maker's derating curve was not opened: NOT VERIFIED). The ribbon J62 carries signals only. J63 is not fitted on the LC-C24R."""
    K.write("LCP-CAL-OUT", "outputs", "Outputs: ratings, heat, surge, eFuses and board C cable", body)
