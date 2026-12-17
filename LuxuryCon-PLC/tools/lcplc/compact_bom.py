"""LC-C24 compact controller: bill of materials, main parts (PROPOSED, rev P2).

Same rules as bom.py: main active parts, connectors, protection and mechanics; passives summarised.
Price column only from the research notes (RE-02, RE-06, RE-08) with their label; otherwise "Quote".
Usage: python compact_bom.py <out_dir>  -> BOM-LC-C24R.csv, BOM-LC-C24T.csv
"""
import csv
import os
import sys

import bom as B

P = dict(B.P)
DK = "EXTRACT (Digi-Key, read 2026-12-16, RE-08)"
P.update({  # new parts for the compact controller; prices from RE-08 where found, else "Quote"
    "IRM-30-24": ("MEAN WELL", f"12.90 (1) / 11.40 (25) USD, {DK}"),
    "KSZ8863RLLI": ("Microchip", f"6.57 (1) / 5.29 (100) USD, 33 wk lead time, {DK}"),
    "ISO1211": ("TI", f"1.27 (1) / 0.737 (100) USD, {DK}"),
    "W25Q128JV": ("Winbond", "Quote"),
    "FM25V02A": ("Infineon", f"9.80 (1) / 8.41 (100) USD, {DK}"),
    "STM32H563ZIT6": ("ST", "11.96 (1) / 8.18 (100) USD, EXTRACT (Digi-Key, read 2026-12-16, RE-10)"),
    "ISO1212DBQR": ("TI", "about 0.77 (100) USD, EXTRACT (Digi-Key, RE-09); 0 in stock on 2026-12-16"),
    "TMJD4012BENL": ("Taoglas", "Quote"),
    "ISO7740FDBQR": ("TI", "Quote"), "ISO7741FDBQR": ("TI", "Quote"),
    "74LVC1G11": ("TI / Nexperia", "Quote"), "74LVC1G04": ("TI / Nexperia", "Quote"),
    "34.51.7.024.0010": ("Finder", f"8.30 (1) / 6.58 (100) USD, {DK}"),
    "TPS274C65": ("TI", f"7.23 (1) / 4.70 (100) USD, {DK}"),
    "ISOW1412": ("TI", f"10.61 (1) / 7.07 (100) USD, 26 wk, {DK}"),
    "LMR36015": ("TI", "Quote"),
    "LM74700-Q1": ("TI", "Quote"),
    "TLV3011": ("TI", "Quote"),
    "TLV9062": ("TI", "Quote"),
    "ISO7741": ("TI", "1.29-1.76 USD (READ, RE-06)"),
    "DRV8844PWPR": ("TI", "2.93 (100) USD, EXTRACT (Digi-Key Mexico page, currency not labelled, read 2026-12-17)"),
    "ISO7721FDR": ("TI", "Quote"),
    "DMP6110SSS-13": ("Diodes Inc.", "0.84 (1) / 0.199 (2500) USD, EXTRACT (Digi-Key, read 2026-12-17)"),
    "NTF3055L108T1G": ("onsemi", "Quote"),
    "3403.0171.xx": ("Schurter", "Quote"), "3403.0173.xx": ("Schurter", "Quote"),
    "B72214S0271K101 (S14K275)": ("TDK", "Quote"),
    "MMA02040C1001FB300": ("Vishay", "Quote"),
    "VGSOT36C": ("Vishay", "Quote"),
    "TPD2E2U06": ("TI", "Quote"),
})


def L(ref, qty, part, func, mfr=None, price=None):
    m, p = P.get(part, (mfr or "TBD", "Quote"))
    return {"Ref": ref, "Qty": qty, "Part": part, "Manufacturer": mfr or m, "Function": func, "Price / evidence": price or p}


def cpu_board():
    return [
        L("U10", 1, "STM32H563ZIT6", "Processor, LQFP144. 85 degC version (DP-11)"),
        L("U20", 1, "KSZ8863RLLI", "3-port 10/100 Ethernet switch, 2 PHY, RMII, -40-85 C"),
        L("X1", 2, "TMJD4012BENL", "Ethernet P1 / P2: vertical RJ45, 10/100 magnetics, LEDs, -40-85 C, 17 mm high"),
        L("U11", 1, "W25Q128JV", "16 MB QSPI flash: program slots, shows"),
        L("U12", 1, "FM25V02A", "256 Kbit FRAM: retentive data, settings"),
        L("U13", 1, "ATECC608C", "Secure element: device identity, signed packages"),
        L("U14", 1, "TPS3430", "Window watchdog -> OUT_EN"),
        L("U15", 1, "74LVC1G11", "OUT_EN = WDO AND RUN_OK AND PFAIL_N (3-input AND)"),
        L("U16/U17", 2, "TLC5925", "LED drivers, 32 channels, R-EXT 7.15 k 1 %"),
        L("Y1/Y20/Y2", 3, "Crystals 25 MHz x2, 32.768 kHz", "Clocks", "TBD (Abracon / Epson class)"),
        L("C10", 1, "RTC backup: 85 C low-leakage supercap or ML-type coin cell", "RTC >= 7 days", "TBD (Eaton TVH 1 F: 0.82 USD but 65 C only, about 2.8 days, RE-08)"),
        L("X50", 1, "USB-C receptacle, vertical mount", "Service port", "TBD (GCT / Amphenol class)"),
        L("U18", 1, "TPD2E2U06", "USB ESD protection"),
        L("X51", 1, "microSD socket, push-push", "Program transfer, shows, logs", "TBD (Molex / Hirose class)"),
        L("S1", 1, "Slide switch, 2 position", "RUN / STOP", "TBD (C&K class)"),
        L("X30", 1, "2 x 10 header 1.27 mm, keyed", "Option slot", "TBD (Samtec class)"),
        L("J60/J61", 2, "Board-to-board 2 x 20 1.27 mm, 12 mm stack (pair)", "Board B <-> board A", "TBD (Samtec FTSH/CLP class)"),
        L("LED", 31, "LED 0603 (green / yellow / red / blue; BUS two-colour)", "Status and I/O LEDs", "various"),
        L("C/R", 1, "Passives board B", "Decoupling, pull-ups, Bob Smith, strap resistors", "various"),
    ]


def bus_board(power=True):
    """power=False: LC-C24R, no 24V_SYS to the modules (DP-01)."""
    return [r for r in [
        L("U70", 1, "TCAN1462VDRQ1", "CAN FD transceiver, LC-BUS"),
        L("J40", 1, "2 x 6 pin header 2.54 mm, right angle", "LC-BUS to the U-connector", "TBD (as LC-PLC modules)"),
        L("J62", 2, "10-way 1.27 mm IDC header + cable", "Board A <-> board C, signals only", "TBD"),
        L("J63", 2, "4-way 3.0 mm power connector + cable AWG 20", "Board A <-> board C: 2 x 24V_SYS, 2 x M", "Molex Micro-Fit 3.0 class"),
    ] if power or r["Ref"] != "J63"]


def analog_and_rails(u2=True):
    """Analog front end, eFuses, rails, power-fail and ports: identical on LC-C24 and LC-C60."""
    return [
        L("U80/U81", 2, "TLV9062", "AI buffers: voltage and burden path of AI0 / AI1"),
        L("Q80/Q81", 2, "NTF3055L108T1G", "AI current path: switch and current limiter, 60 V logic level, SOT-223"),
        L("D80-D87", 1, "SMAJ33CA x2, Schottky 60 V x2, zener 9.1 V x2, BAV199 x2", "AI surge, reverse blocking, gate clamp, ADC clamp", "various"),
        L("R801/R805", 2, "250 R 0.1 % 1 W", "AI burden resistors", "various"),
        L("U1/U2", 2, "TPS2660", "eFuses: sensor supply, 24V_SYS") if u2 else L("U1", 1, "TPS2660", "eFuse: sensor supply 0.35 A limit. U2 is not fitted (DP-01)"),
        L("U5", 1, "LMR36015", "Buck 24 V -> 3.3 V, fed from VHOLD"),
        L("U6", 1, "LMR36006", "Buck 24 V -> 5 V"),
        L("U7", 1, "TLV3011", "Power-fail comparator, 18 V (divider 130 k / 9.65 k)"),
        L("D3/D4", 2, "Schottky 60 V 2 A", "Isolate the CPU hold-up capacitor", "TBD"),
        L("C11", 1, "820 uF 35 V 105 C electrolytic, low ESR", "CPU hold-up (calc/holdup.py); candidate Panasonic FR series, NOT VERIFIED", "Panasonic FR class"),
        L("U60/U61", 2, "ISOW1412", "Isolated RS-485 and DMX512 ports, built-in DC-DC"),
    ]


def dc_input_and_isolators():
    """24 V DC input and the isolators to the field side: identical on LC-C24T and LC-C60T."""
    return [
        L("F2", 1, "3403.0173.xx", "24 V input fuse UMT 250, 5 A time-lag, SMD 10.1 x 3 mm (calc/fuses.py)"),
        L("D2/D5", 2, "SMBJ33A + SMBJ26A back to back", "24 V input surge, both polarities", "Vishay / Littelfuse"),
        L("U4/Q3", 1, "LM74700-Q1", "Ideal diode (reverse polarity) + N-MOSFET CSD19533Q5A, 100 V"),
        L("C3", 1, "220 uF 35 V 105 C electrolytic", "24 V bulk", "various"),
        L("U50", 1, "ISO7740FDBQR", "Isolation of the 4 pulse outputs, default LOW"),
        L("U51", 1, "ISO7741", "SPI to the field side; default HIGH keeps chip select inactive"),
        L("U52", 1, "ISO7721FDR", "EN_F out, fault of U53 back; default LOW"),
        L("U53", 1, "DRV8844PWPR", "Fast outputs Q0.0-Q0.3: 4 half-bridges, 60 V, HTSSOP-28; nSLEEP / nRESET from EN_F"),
        L("C50+", 1, "100 uF 50 V + 4 x 100 nF 100 V + charge-pump parts", "Supply capacitors of U53", "various"),
    ]


def io_common(u2=True):
    return [
        L("U30-U36", 7, "ISO1212DBQR", "2-ch isolated inputs I0.0-I1.5 (I0.0-I0.5 to timers); ISO1211 x14 fallback"),
        L("R300+", 14, "MMA02040C1001FB300", "RTHR 1 k 1 % MiniMELF 0204, surge-rated (calc/inputs.py); order code from memory, NOT VERIFIED"),
        L("R302+", 1, "RSENSE 562 R 1 % x14, CIN 10 nF x8", "Input current set, surge filter", "various"),
        L("D300-D302", 3, "VGSOT36C", "Two-line TVS, SOT-23, after RTHR of the fast inputs I0.0-I0.5 (successor of GSOT36C, end of life)"),
        L("R_ID", 1, "Resistor 1 % (variant ID on J60)", "Board A identifies C24R / C24T", "various"),
        *analog_and_rails(u2),
        L("TVS6/7", 2, "SM712", "Port surge protection"),
        L("S2/S3", 2, "DIP switch 1 position", "Port termination", "TBD"),
        L("X11", 1, "2-level push-in header + plug, 2 x 8, 3.5 mm", "Digital inputs", "Phoenix Contact DFMC class (ASSUMPTION)"),
        L("X12", 1, "Push-in header + plug, 6 pole, 3.5 mm", "Sensor supply + analog inputs", "Phoenix Contact FMC 1,5 class (ASSUMPTION)"),
        L("X20/X21", 1, "2-level push-in header + plug, 2 x 4, 3.5 mm", "RS-485 + DMX", "Phoenix Contact DFMC class (ASSUMPTION)"),
        L("X13", 1, "Push-in header + plug, 13 pole, 5.08 mm, 300 V", "Outputs", "Phoenix Contact FKC 2,5 class (ASSUMPTION)"),
        L("X10", 1, "Push-in header + plug, 3 pole, 5.08 mm, 300 V", "Supply", "Phoenix Contact FKC 2,5 class (ASSUMPTION)"),
        L("C/R", 1, "Passives board A", "Decoupling, filters, dividers", "various"),
    ]


def mech():
    return [
        L("HSG", 1, "Housing PC/ABS V-0, 105 x 158 x 95 mm: base, front cover, 2 terminal flaps, slot cover", "Enclosure",
          "Prototype: SLS/MJF PA12 or machined; series: injection mould (Quote)"),
        L("LP", 1, "Light-pipe array, 31 pipes", "LED window", "TBD (moulded, PC clear)"),
        L("CLIP", 1, "DIN rail clip with spring + FE contact", "Mounting, FE", "TBD"),
        L("LBL", 1, "Laser label / pad print", "Terminal names, MAC, serial, QR", "TBD"),
        L("SCR", 6, "Self-tapping screws for plastic, 2.5 mm", "Board fixing", "various"),
    ]


def bom(code):
    full = code != "LC-C24R"
    rows = cpu_board() + bus_board(full) + io_common(full)
    if code == "LC-C24R":
        rows += [
            L("PS1", 1, "IRM-30-24", "AC/DC module 100-240 V AC -> 24 V, certified"),
            L("F1", 1, "3403.0171.xx", "Mains fuse UMT 250, 3.15 A time-lag, 200 A breaking capacity (calc/fuses.py)"),
            L("RV1", 1, "B72214S0271K101 (S14K275)", "Mains surge varistor, 15.5 x 5 mm, 18.5 mm high"),
            L("D1", 1, "SMBJ33A", "Surge clamp on +24V_INT"),
            L("C2", 1, "220 uF 35 V 105 C electrolytic", "24 V bulk", "various"),
            L("K1-K10", 10, "34.51.7.024.0010", "Relay outputs 2 A (relay rated 6 A)"),
            L("U46/U47", 2, "TPL7407L", "Relay coil drivers"),
            L("Q1", 1, "DMP6110SSS-13", "24V_RLY switch, P-MOSFET 60 V, SO-8"),
            L("Q2", 1, "NPN 60 V SOT-23 (MMBT class)", "Level shifter from OUT_EN", "various"),
        ]
    else:
        rows += [
            *dc_input_and_isolators(),
            L("U55", 1, "TPS274C65", "High-side outputs Q0.4-Q0.7, 1 A; SPI control only, PWM <= 1 kHz (RE-08)"),
            L("U56", 1, "TPS272C45", "High-side outputs Q1.0-Q1.1, 2 A; inputs EN1 / EN2, fault pin"),
            L("U58", 1, "ISO7741FDBQR", "Isolator for U56: 2 inputs + DIA_EN, fault back; default LOW, EN2 from EN_F"),
            L("D50+", 6, "Schottky 60 V 2 A (SS26 class)", "Freewheel diode, Q0.4-Q1.1", "various"),
            L("D90/D91", 2, "SMBJ33A", "Surge clamp at 1L+ and 2L+"),
            L("U57", 1, "LMR36006", "Field-side 5 V"),
        ]
    return rows + mech()


if __name__ == "__main__":
    out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
    os.makedirs(out, exist_ok=True)
    for code in ("LC-C24R", "LC-C24T"):
        rows = bom(code)
        with open(os.path.join(out, f"BOM-{code}.csv"), "w", newline="", encoding="utf-8-sig") as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            w.writeheader()
            w.writerows(rows)
        print(code, len(rows), "lines")
