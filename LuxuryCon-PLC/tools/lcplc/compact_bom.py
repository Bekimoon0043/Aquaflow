"""LC-C24 compact controller: bill of materials, main parts (PROPOSED, rev P1).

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
    "STM32H563VIT6": ("ST", f"10.49 USD (qty not stated), {DK}"),
    "34.51.7.024.0010": ("Finder", f"8.30 (1) / 6.58 (100) USD, {DK}"),
    "TPS274C65": ("TI", f"7.23 (1) / 4.70 (100) USD, {DK}"),
    "ISOW1412": ("TI", f"10.61 (1) / 7.07 (100) USD, 26 wk, {DK}"),
    "LMR36015": ("TI", "Quote"),
    "LM74700-Q1": ("TI", "Quote"),
    "TLV3011": ("TI", "Quote"),
    "TLV9062": ("TI", "Quote"),
    "ISO7741": ("TI", "1.29-1.76 USD (READ, RE-06)"),
    "UCC27524": ("TI", "Quote"),
    "TPD2E2U06": ("TI", "Quote"),
})


def L(ref, qty, part, func, mfr=None, price=None):
    m, p = P.get(part, (mfr or "TBD", "Quote"))
    return {"Ref": ref, "Qty": qty, "Part": part, "Manufacturer": mfr or m, "Function": func, "Price / evidence": price or p}


def cpu_board():
    return [
        L("U10", 1, "STM32H563VIT6", "Processor: runtime, show player, Ethernet MAC, CAN FD, timers"),
        L("U20", 1, "KSZ8863RLLI", "3-port 10/100 Ethernet switch, 2 PHY, RMII, -40-85 C"),
        L("X1", 2, "Vertical RJ45 with magnetics + LEDs", "Ethernet P1 / P2", "TBD (HanRun / Würth / Pulse class)"),
        L("U11", 1, "W25Q128JV", "16 MB QSPI flash: program slots, shows"),
        L("U12", 1, "FM25V02A", "256 Kbit FRAM: retentive data, settings"),
        L("U13", 1, "ATECC608C", "Secure element: device identity, signed packages"),
        L("U14", 1, "TPS3430", "Window watchdog -> OUT_EN"),
        L("U15", 1, "74LVC1G08", "OUT_EN = WDO AND RUN_OK"),
        L("U16/U17", 2, "TLC5925", "LED drivers, 32 status LEDs"),
        L("Y1/Y20/Y2", 3, "Crystals 25 MHz x2, 32.768 kHz", "Clocks", "TBD (Abracon / Epson class)"),
        L("C10", 1, "RTC backup: 85 C low-leakage supercap or ML-type coin cell", "RTC >= 7 days", "TBD (Eaton TVH 1 F: 0.82 USD but 65 C only, about 2.8 days, RE-08)"),
        L("X50", 1, "USB-C receptacle, vertical mount", "Service port", "TBD (GCT / Amphenol class)"),
        L("U18", 1, "TPD2E2U06", "USB ESD protection"),
        L("X51", 1, "microSD socket, push-push", "Program transfer, shows, logs", "TBD (Molex / Hirose class)"),
        L("S1", 1, "Slide switch, 2 position", "RUN / STOP", "TBD (C&K class)"),
        L("X30", 1, "2 x 10 header 1.27 mm, keyed", "Option slot", "TBD (Samtec class)"),
        L("J60/J61", 2, "Board-to-board 2 x 20 1.27 mm, 12 mm stack (pair)", "Board B <-> board A", "TBD (Samtec FTSH/CLP class)"),
        L("LED", 32, "LED 0603 (green / yellow / red / blue)", "Status and I/O LEDs", "various"),
        L("C/R", 1, "Passives board B", "Decoupling, pull-ups, Bob Smith, strap resistors", "various"),
    ]


def bus_board():
    return [
        L("U70", 1, "TCAN1462VDRQ1", "CAN FD transceiver, LC-BUS"),
        L("J40", 1, "2 x 6 pin header 2.54 mm, right angle", "LC-BUS to the U-connector", "TBD (as LC-PLC modules)"),
        L("J62", 2, "10-way 1.27 mm IDC header + cable", "Board A <-> board C", "TBD"),
    ]


def io_common():
    return [
        L("U30-U43", 14, "ISO1211", "Isolated inputs I0.0-I1.5 (I0.0-I0.5 to timers)"),
        L("R300+", 1, "MELF resistors + SMBJ33CA x2", "Input threshold, current set, group TVS", "various"),
        L("U80", 1, "TLV9062", "AI buffers"),
        L("Q80/Q81", 2, "2N7002K class N-MOSFET", "AI current mode switch", "various"),
        L("R801/R805", 2, "250 R 0.1 % 0.25 W", "AI burden resistors", "various"),
        L("U1/U2", 2, "TPS2660", "eFuses: sensor supply, 24V_SYS"),
        L("U5", 1, "LMR36015", "Buck 24 V -> 3.3 V"),
        L("U6", 1, "LMR36006", "Buck 24 V -> 5 V"),
        L("U7", 1, "TLV3011", "Power-fail comparator"),
        L("U60/U61", 2, "ISOW1412", "Isolated RS-485 and DMX512 ports, built-in DC-DC (ADM2587E 17.36 USD alternative)"),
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
        L("HSG", 1, "Housing PC/ABS V-0, 105 x 125 x 95 mm: base, front cover, 2 terminal flaps, slot cover", "Enclosure",
          "Prototype: SLS/MJF PA12 or machined; series: injection mould (Quote)"),
        L("LP", 1, "Light-pipe array, 38 pipes", "LED window", "TBD (moulded, PC clear)"),
        L("CLIP", 1, "DIN rail clip with spring + FE contact", "Mounting, FE", "TBD"),
        L("LBL", 1, "Laser label / pad print", "Terminal names, MAC, serial, QR", "TBD"),
        L("SCR", 6, "Self-tapping screws for plastic, 2.5 mm", "Board fixing", "various"),
    ]


def bom(code):
    rows = cpu_board() + bus_board() + io_common()
    if code == "LC-C24R":
        rows += [
            L("PS1", 1, "IRM-30-24", "AC/DC module 100-240 V AC -> 24 V, certified"),
            L("F1", 1, "Fuse T 2 A 250 V (TR5 or 5 x 20 holder)", "Mains input fuse", "Littelfuse / Schurter class"),
            L("RV1", 1, "S14K275", "Mains surge varistor"),
            L("C1", 1, "100 nF X2 275 V AC", "EMC (optional)", "various"),
            L("C2", 1, "220 uF 35 V 105 C electrolytic", "24 V bulk, hold-up", "various"),
            L("K1-K10", 10, "34.51.7.024.0010", "Relay outputs 2 A (relay rated 6 A)"),
            L("U46/U47", 2, "TPL7407L", "Relay coil drivers"),
            L("Q1/Q2", 2, "P-MOSFET 40 V 3 A (DMP4047 class) + NPN", "24V_RLY switched by OUT_EN", "Diodes Inc. class"),
        ]
    else:
        rows += [
            L("F2", 1, "Fuse 4 A fast, SMD", "24 V input fuse", "Littelfuse class"),
            L("D2", 1, "SMBJ33A", "24 V input surge"),
            L("U4/Q3", 1, "LM74700-Q1", "Ideal diode (reverse polarity) + 60 V MOSFET"),
            L("C3", 1, "220 uF 35 V 105 C electrolytic", "24 V bulk, hold-up", "various"),
            L("U50/U51", 2, "ISO7741", "Isolation: pulse outputs, SPI to the field side"),
            L("U52", 1, "ISO7710F", "Isolated EN_F, default LOW"),
            L("U53/U54", 2, "UCC27524", "Gate drivers, fast outputs"),
            L("Q50-Q57", 8, "MOSFET 40 V (N and P, SO-8)", "Push-pull fast outputs Q0.0-Q0.3", "TBD (phase B)"),
            L("U55", 1, "TPS274C65", "High-side outputs Q0.4-Q0.7, 1 A; SPI control only, PWM <= 1 kHz (RE-08)"),
            L("U56", 1, "TPS272C45", "High-side outputs Q1.0-Q1.1, 2 A"),
            L("D50+", 10, "SS24 / TVS per output", "Freewheel and surge per output", "various"),
            L("U57", 1, "LMR36006", "Field-side 5 V / 12 V"),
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
