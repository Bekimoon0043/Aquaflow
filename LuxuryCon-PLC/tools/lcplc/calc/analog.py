"""Analog input front end: over-range, fault dissipation, accuracy."""
import common as K

VREF = 3.0                                     # external reference U19 REF3030 on VREF+. The internal VREFBUF stops at 2.5 V (READ AN5711 p.4)
V_P1 = 3.3
RB, RA, RC = 250.0, 33200.0, 12100.0           # burden, voltage divider
KV = RC / (RA + RC)
RD1 = RD2 = 10000.0                            # current-mode divider 10 k / 10 k on the burden
KI = RD2 / (RD1 + RD2)
VG, VTH = (8.65, 9.55), (1.0, 2.5)             # 9.1 V gate zener +/-5 %; 60 V logic MOSFET threshold (ASSUMPTION, part TBD)
VD = 0.4
ILIM = (VG[0] - VTH[1]) / RB * 1000, (VG[1] - VTH[0]) / RB * 1000
P1_I = V_P1 / KV / RB * 1000


if __name__ == "__main__":
    v = 30.0
    imax = ILIM[1] / 1000
    pq = (v - VD - imax * RB) * imax
    p1_24 = (24 - 16.7) / 100
    err = [("ADC offset, gain, INL after calibration (4 LSB of 4096)", 0.10, 0.10), ("Reference U19 (3.0 V) after calibration; drift 60 K x 50 ppm/K (part limit to be read)", 0.02, 0.30),
           ("Divider and burden, 0.1 % parts calibrated; drift 60 K x 25 ppm/K", 0.02, 0.15), ("Op-amp offset drift", 0.02, 0.06), ("Clamp leakage (BAV199 class)", 0.00, 0.10), ("Calibration source", 0.10, 0.10)]
    rss = [sum(e[i] ** 2 for e in err) ** 0.5 for i in (1, 2)]
    tot = [sum(e[i] for e in err) for i in (1, 2)]
    body = f"""## P1 errors confirmed

- 24 V on an input: the SMAJ15A clamps near 16.7 V, so about {p1_24 * 1000:.0f} mA flows for ever: TVS {p1_24 * 16.7:.1f} W, R800 {p1_24 ** 2 * 100:.2f} W, and the 250 R burden up to {16.7 ** 2 / 250:.2f} W in current mode (CALC).
- The over-range figures were wrong. With 33.2 k / 12.1 k the ADC clipped at {V_P1 / KV:.2f} V and {P1_I:.1f} mA, not 11.7 V and 23.4 mA. 20 mA used only {20e-3 * RB * KV / V_P1:.0%} of the ADC span.
- Stage 2 correction: P2 assumed the internal reference (VREFBUF) at 3.3 V. It gives 2.5 V at most (READ AN5711 p.4), and the 3.3 V rail is too inaccurate. U19, a 3.0 V reference, now feeds VREF+.

## P2 circuit (per channel)

- **Voltage path:** terminal -> 33.2 k / 12.1 k -> BAV199-class clamp -> buffer -> ADC. At +/-30 V the divider carries {30 / (RA + RC) * 1000:.2f} mA ({900 / (RA + RC) * 1000:.0f} mW). No series 100 R.
- **Current path:** terminal -> Schottky D84 (60 V, blocks negative voltage) -> MOSFET Q80 (60 V, SOT-223) -> 250 R to M. The gate is held at 9.1 V, so Q80 limits the current by itself.
  The burden voltage has its own ADC channel through 10 k / 10 k, so Q80 and D84 add no error.
- **Off:** firmware removes the gate after 10 ms above 23 mA and retries every second. The hardware limit protects the parts if the firmware does nothing.
- **TVS:** SMAJ33CA, 33 V stand-off: it does not conduct at +/-30 V and works on surges only.

## Numbers (CALC)

""" + K.table(["Item", "Value"], [
        ["0-10 V: ADC use at 10 V, clip level", f"{10 * KV / VREF:.0%}, {VREF / KV:.2f} V"],
        ["0-20 mA: ADC use at 20 mA, clip level", f"{20e-3 * RB * KI / VREF:.0%}, {VREF / KI / RB * 1000:.1f} mA"],
        ["Hardware current limit (gate and threshold spread)", f"{ILIM[0]:.1f} to {ILIM[1]:.1f} mA"],
        ["Voltage drop for the sensor at 20 mA", f"{VD + 20e-3 * RB + 0.2:.1f} V"],
        ["+30 V continuous, current mode, worst spread: Q80 / burden", f"{pq:.2f} W / {imax ** 2 * RB:.2f} W (burden 1 W part)"],
        ["-30 V continuous, current mode", "D84 blocks; leakage only"],
    ]) + "\n\n## Accuracy (% of full scale; all single terms are ASSUMPTION until the parts are chosen)\n\n" + K.table(
        ["Term", "25 C", "-20 to +85 C inside"], [[a, f"{b:.2f}", f"{c:.2f}"] for a, b, c in err] + [["Root sum square", f"{rss[0]:.2f}", f"{rss[1]:.2f}"], ["**Worst case sum**", f"**{tot[0]:.2f}**", f"**{tot[1]:.2f}**"]]) + \
        "\n\nSpecification used in P2: **+/-0.5 % at 25 C, +/-1.0 % over temperature** (target, test T-05)."
    K.write("LCP-CAL-AIN", "analog", "Analog input front end", body)
