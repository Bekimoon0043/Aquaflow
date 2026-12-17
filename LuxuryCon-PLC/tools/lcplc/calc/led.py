"""LED current, R-EXT and rail load."""
import common as K

VREXT, GAIN, IMIN, IDD_MAX = 1.21, 18, 3.0, 12.0   # READ TLC5925 (SLVS765B p.16 formula, p.1 range 3-45 mA, p.5 IDD max at Rext 1680 R)
REXT = 7150.0      # 1 % E96
DUTY = 0.5         # OE duty; two OE groups in antiphase
I_PK = VREXT / REXT * GAIN * 1000
I_AVG = I_PK * DUTY
CH = {"C24": 32, "C60": 68}         # C24: 6 status LEDs = 7 channels (BUS is green/orange) + 14 DI + 10 DQ + 1 AI fault
POS = {"C24": 31, "C60": 67}        # light pipes (BUS uses one pipe)
DRV = {"C24": 2, "C60": 5}


def rail_mA(p):
    return CH[p] * I_AVG


if __name__ == "__main__":
    P1 = VREXT / 2000 * GAIN * 1000
    body = f"""## Result

- R-EXT = {REXT:.0f} R gives {I_PK:.2f} mA per channel; OE dimming at {DUTY:.0%} gives {I_AVG:.2f} mA average (CALC).
- The requested 1-2 mA cannot be set with R-EXT alone: the TLC5925 is specified from {IMIN:g} mA (READ, SLVS765B p.1). Dimming through OE reaches it inside the rating.
- P1 value R-EXT 2 k gives {P1:.1f} mA (READ formula), not "about 9 mA".
- **Rail: the LEDs are fed from +5 V**, not 3V3: a green or blue LED needs about 3 V (ASSUMPTION) plus 0.6 V driver headroom (READ p.4), which 3.3 V cannot give.
- The two OE groups run in antiphase, so the 5 V rail sees about the average current.

""" + K.table(["Product", "Channels", "LED positions / light pipes", "Drivers", "P1 load at 2 k (mA)", "P2 load on 5 V (mA)"],
              [[p, CH[p], POS[p], DRV[p], f"{CH[p] * P1:.0f}", f"{rail_mA(p):.0f}"] for p in CH])
    K.write("LCP-CAL-LED", "led", "LED current and rail load", body)
