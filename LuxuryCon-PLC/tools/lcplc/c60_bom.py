"""LC-C60 compact controller: bill of materials, main parts (PROPOSED, rev P2).

Same rules as compact_bom.py: main active parts, connectors, protection and mechanics; passives summarised.
Prices only from the research notes (RE-08, RE-09) with their label; otherwise "Quote".
Usage: python c60_bom.py <out_dir>  -> BOM-LC-C60R.csv, BOM-LC-C60T.csv
"""
import csv
import os
import sys

import c60 as C
import compact_bom as CB

L = CB.L


def cpu_board():
    rows = []
    for r in CB.cpu_board():
        if r["Ref"] == "U16/U17":
            r = L("U16 U17 U86-U88", 5, "TLC5925", "LED drivers, 68 channels")
        elif r["Ref"] == "LED":
            r = L("LED", 67, "LED 0603 (green / yellow / red / blue; BUS two-colour)", "Status and I/O LEDs", "various")
        elif r["Ref"] == "C/R":
            r = L("C/R", 1, "Passives board B60", "Decoupling, pull-ups, Bob Smith, strap resistors", "various")
        rows.append(dict(r, Ref=r["Ref"]))
    return rows


def io_common():
    return [
        L("U300-U317", 18, "ISO1212DBQR", "2-ch isolated inputs I0.0-I4.3 (I0.0-I0.5 to timers); ISO1211 x36 fallback", "TI", "about 0.77 (100) USD, Digi-Key 2026-12-16 (EXTRACT, RE-09); 0 in stock that day"),
        L("U98/U99", 2, "TCA9555", "16-bit I2C input expanders (I0.6-I4.3)", "TI / NXP", "Quote"),
        L("R300+", 1, "RTHR 1 k MiniMELF 0.25 W x36, RSENSE 562 R 1 % x36, CIN 10 nF x30", "Input threshold, current set, surge filter", "various"),
        L("D300-D305", 6, "TVS 33 V bidirectional, SOD-123FL", "Surge protection of the fast inputs I0.0-I0.5 (no CIN there)", "TBD"),
        *CB.analog_and_rails(),
        L("TVS6/7", 2, "SM712", "Port surge protection"),
        L("S2/S3", 2, "DIP switch 1 position", "Port termination", "TBD"),
        L("X11", 1, "2-level push-in header + plug, 2 x 9, 3.5 mm", "Digital inputs 1M-2M", "Phoenix Contact DFMC class (ASSUMPTION)"),
        L("X14", 1, "2-level push-in header + plug, 2 x 12, 3.5 mm", "Digital inputs 3M-5M", "Phoenix Contact DFMC class (ASSUMPTION)"),
        L("X12", 1, "Push-in header + plug, 6 pole, 3.5 mm", "Sensor supply + analog inputs", "Phoenix Contact FMC 1,5 class (ASSUMPTION)"),
        L("X20/X21", 1, "2-level push-in header + plug, 2 x 4, 3.5 mm", "RS-485 + DMX", "Phoenix Contact DFMC class (ASSUMPTION)"),
        L("X13/X15", 2, "Push-in header + plug, 15 pole, 5.08 mm, 300 V", "Outputs", "Phoenix Contact FKC 2,5 class (ASSUMPTION)"),
        L("X10", 1, "Push-in header + plug, 3 pole, 5.08 mm, 300 V", "Supply", "Phoenix Contact FKC 2,5 class (ASSUMPTION)"),
        L("R_ID", 1, "Resistor 1 % (variant ID on J60)", "Board A identifies C60R / C60T", "various"),
        L("C/R", 1, "Passives board A", "Decoupling, filters, dividers", "various"),
    ]


def mech():
    rows = CB.mech()
    rows[0] = L("HSG", 1, "Housing PC/ABS V-0, 175 x 125 x 95 mm: base, front cover, 2 terminal flaps, slot cover", "Enclosure",
                "Prototype: SLS/MJF PA12 or machined; series: injection mould (Quote)")
    rows[1] = L("LP", 1, "Light-pipe array, 67 pipes", "LED window", "TBD (moulded, PC clear)")
    rows[4] = L("SCR", 8, "Self-tapping screws for plastic, 2.5 mm", "Board fixing", "various")
    return rows


def bom(code):
    rows = cpu_board() + CB.bus_board() + io_common()
    if code == "LC-C60R":
        rows += [
            L("PS1", 1, C.POWER["psu"], "AC/DC module 85-264 V AC -> 24 V 60 W, 45 W at 60 degC air at the module, 2,000 m (READ), 87 x 52 x 29.5 mm", "MEAN WELL", "15.40 (1) USD, Digi-Key 2026-12-16 (EXTRACT, RE-09)"),
            L("F1", 1, "Fuse T 3.15 A 250 V time-lag (external fuse + MOV: IRM fuse status not verified, RE-09)", "Mains input fuse", "Littelfuse / Schurter class"),
            L("RV1", 1, "S14K275", "Mains surge varistor"),
            L("C1", 1, "100 nF X2 275 V AC", "EMC (optional)", "various"),
            L("C2", 1, "470 uF 35 V 105 C electrolytic", "24 V bulk", "various"),
            L("K1-K24", 24, "34.51.7.024.0010", "Relay outputs 2 A (relay rated 6 A)"),
            L("U91-U94", 4, "TPL7407L", "Relay coil drivers"),
            L("U95-U97", 3, "74HC595", "Output shift registers (OE from /OUT_EN); 125 degC version required", "TI / Nexperia", "Quote"),
            L("U90", 1, "74LVC1G04", "Inverter OUT_EN -> /OUT_EN for the 74HC595 OE pins"),
            L("Q1/Q2", 2, "P-MOSFET 40 V 3 A (DMP4047 class) + NPN", "24V_RLY switched by OUT_EN", "Diodes Inc. class"),
        ]
    else:
        rows += [
            *CB.dc_input_and_isolators(),
            L("Q50-Q57", 8, "MOSFET 40 V (N and P, SO-8)", "Push-pull fast outputs Q0.0-Q0.3", "TBD (phase B)"),
            L("U55-U59", 5, "TPS274C65", "High-side outputs Q0.4-Q2.7, 0.5 A; SPI chain, PWM <= 1 kHz (RE-08)"),
            L("D50+", 24, "SS24 / TVS per output", "Freewheel and surge per output", "various"),
            L("U89", 1, "LMR36006", "Field-side 5 V / 12 V"),
        ]
    return rows + mech()


if __name__ == "__main__":
    out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "02_Hardware_Engineering", "BOM"))
    os.makedirs(out, exist_ok=True)
    for code in ("LC-C60R", "LC-C60T"):
        rows = bom(code)
        with open(os.path.join(out, f"BOM-{code}.csv"), "w", newline="", encoding="utf-8-sig") as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            w.writeheader()
            w.writerows(rows)
        print(code, len(rows), "lines")
