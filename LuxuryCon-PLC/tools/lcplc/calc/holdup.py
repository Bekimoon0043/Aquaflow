"""Power-fail timing after the P2 redesign."""
import common as K
import power_thermal as P

C1 = 220e-6
T_OLD = C1 * (18 ** 2 - 17 ** 2) / 2 / 4.0 * 1000
V_TRIP, TOL = 18.0, 0.025                # comparator reference 1 % (READ TLV3011) + divider 2 x 0.5 %, rounded up
VD3, VD4, V_STOP = 0.5, 0.4, 6.0         # Schottky drops (ASSUMPTION); U5 stops at 6 V (PROPOSED UVLO; LMR36015 works down to 4.2 V)
FRAM_KB, SPI_MHZ = 16, 20
T_FRAM = FRAM_KB * 1024 * 8 / (SPI_MHZ * 1e6) * 1000
T_LOG = 2 * 3.0                          # two QSPI page programs of 3 ms max (ASSUMPTION, Winbond sheet not opened); sector already erased
T_NEED = 0.1 + T_FRAM + T_LOG
T_TARGET = 20.0                          # ms design target
DERATE = 0.8 * 0.8                       # -20 % tolerance, -20 % ageing
C_FIT = 820e-6
DIV = V_TRIP / 1.242
V1, V2 = V_TRIP * (1 - TOL) - VD3 * 0 - VD4, V_STOP
# C11 charges through 47 R from the node behind D3, so it sits one D3 drop below the 24 V rail; it feeds U5 through D4.
V1 = V_TRIP * (1 - TOL) - VD3 - VD4


def c_min(p, t=T_TARGET):
    return 2 * P.electronics(p)[0] * t / 1000 / (V1 ** 2 - V2 ** 2)


def t_hold(p, c=C_FIT):
    return c * DERATE * (V1 ** 2 - V2 ** 2) / 2 / P.electronics(p)[0] * 1000


if __name__ == "__main__":
    rows = [[p, f"{P.electronics(p)[0]:.2f}", f"{c_min(p) * 1e6:.0f}", f"{c_min(p) / DERATE * 1e6:.0f}", f"{C_FIT * 1e6:.0f}", f"**{t_hold(p):.1f}**", f"{t_hold(p) - T_NEED:+.1f}"] for p in ("C24", "C60")]
    body = f"""## Why P1 was wrong

P1 claimed 8 ms. The bucks stopped at 17 V, so 220 uF gives only **{T_OLD:.2f} ms** from 18 V to 17 V at 4 W (CALC), and relays, sensor supply and 24V_SYS drew on the same capacitor.
A second P1 error: U7 compared 24 V / 10 with 1.242 V, which trips at 12.4 V, not 18 V. The divider must be **{DIV:.2f} : 1** (Stage 2 values with hysteresis: 130 k over 9.53 k, see schematic_values.md).

## P2 circuit

1. +24V_INT feeds U5 (3V3) through Schottky D3. C11 ({C_FIT * 1e6:.0f} uF, 35 V, 105 C) charges through 47 R and feeds U5 through D4. Nothing else uses C11.
2. U5 starts at 17 V and, once running, stops only at {V_STOP:g} V (UVLO hysteresis network; values in schematic_values.md). U6 (5 V) stays on +24V_INT with its 17 V UVLO and stops by itself.
3. PFAIL_N (U7, 18 V) acts in hardware: SHDN of eFuses U1 and U2, and a third input of the OUT_EN gate (U15 is now a 3-input AND). OUT_EN low switches off 24V_RLY, EN_F and the expansion modules.
4. PFAIL_N also interrupts U10, which closes the FRAM image and the log.

## Time needed

FRAM {FRAM_KB} KB at {SPI_MHZ} MHz: {T_FRAM:.1f} ms (CALC). Log: {T_LOG:.0f} ms (ASSUMPTION). Total **{T_NEED:.1f} ms**; design target {T_TARGET:g} ms.
The review asked for the *measured* close-out time. No hardware exists, so this is a budget; measure it in EVT (T-09).

## Capacitor

Start {V1:.2f} V, stop {V2:g} V, full 3V3 load (no load shedding assumed), derating {DERATE:.2f} for tolerance and ageing.

""" + K.table(["Product", "Power at U5 input (W)", "C needed, ideal (uF)", "C needed with derating (uF)", "C11 fitted (uF)", "Hold-up (ms)", "Margin over the need (ms)"], rows)
    K.write("LCP-CAL-HLD", "holdup", "Power-fail hold-up", body)
