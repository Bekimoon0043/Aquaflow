"""Output ratings: relay load categories, C24T common pole, F2, eFuse U2, board C cable."""
import common as K

AC15_VA = 300.0      # READ Finder 34 series p.3: 300 VA at 230 V AC
I_AC15 = AC15_VA / 230
POLE = 6.0
L2 = 4 * 1.0 + 2 * 2.0
I_F2 = (5.4 / 24) + 0.4 + 1.8
F2_P1 = (5.4 / 24) + 0.45 + 2.2
F2 = 5.0
K_CONT, K_60 = 0.75, 0.90     # continuous rule and 60 C factor for a time-lag SMD fuse (ASSUMPTION, part TBD)
RILIM = 12.0 / 2.0            # k, READ TPS2660: 12 k = 1 A

if __name__ == "__main__":
    i2t = 0.5 * 220e-6 * 24 ** 2 / 0.15
    body = "## Relay outputs (LC-C24R, LC-C60R)\n\n" + K.table(["Load category", "Rating per output (PROPOSED)", "Basis"], [
        ["AC-1, resistive, 250 V AC", "2 A", "Relay 6 A (READ); 2 A chosen for heat and life"],
        ["**AC-15, contactor coils, 230 V AC**", f"**{I_AC15:.1f} A (300 VA)**", "READ: Finder 34 series p.3, 300 VA at 230 V AC"],
        ["Single-phase motor, 230 V AC", "0.185 kW", "READ p.3. Use a contactor for pumps"],
        ["DC-1, resistive, 24 V DC", "2 A", "READ: 6 A at 24 V"],
        ["**DC-13, valve coils, 24 V DC**", "**2 A only with a diode across the coil**", "READ p.7: with a diode the life is similar to DC-1. No DC-13 value without a diode: not rated"],
        ["110 / 220 V DC", "0.2 / 0.12 A resistive", "READ p.3; not a specified use"]]) + f"""

## LC-C24T output group 2L+

Four outputs at 1 A and two at 2 A add up to {L2:g} A on one pole limited to {POLE:g} A. P2 limits the **sum on 2L+ to {POLE:g} A**; firmware watches it through the driver current sense. A higher limit needs a second L+ pole (DECISIONS_PENDING).

## F2 (24 V DC input, T variants)

P1 ran {F2_P1:.1f} A continuously through a 4 A fast fuse; with {K_CONT:g} (continuous) x {K_60:g} (60 C) the usable value was {4 * K_CONT * K_60:.1f} A: too small (factors ASSUMPTION).
P2: {F2:g} A **time-lag**, 63 V DC, 2410 size. Usable {F2 * K_CONT * K_60:.1f} A against {I_F2:.1f} A.
Inrush into 220 uF through about 0.15 ohm: I2t about {i2t:.2f} A2s (CALC). Choose a fuse with I2t at least 5 times higher. C11 charges through 10 R and adds little.

## eFuse U2 (24V_SYS), T variants

The TPS2660 ends at 2.23 A (READ). P1 sat at that end with 2.2 A. P2: R-ILIM {RILIM:g} k = 2.0 A typ, 1.9 A min (+/-5 %), rated **1.8 A**.

## Board C cable

P1 put 2.2 A on two conductors of a 1.27 mm ribbon (1.1 A each) inside a hot housing. P2 moves power to a separate 4-way 3.0 mm connector (2 x 24V_SYS, 2 x M, AWG 20): {1.8 / 2:.1f} A per contact against 5 A per contact
(EXTRACT, distributor data; the maker's derating curve was not opened: NOT VERIFIED). The ribbon keeps signals only."""
    K.write("LCP-CAL-OUT", "outputs", "Output ratings, F2, U2 and board C cable", body)
