"""LC-PLC per-module bill of materials, main parts (PROPOSED, rev P1).

Main active parts, connectors, protection and mechanics per module. Passives below 1 % share (resistors,
small capacitors) are summarised as one line per function; the full BOM comes out of schematic capture.

Price column: only prices recorded in the research notes, with their evidence label
(READ = read on the maker page, EXTRACT = from a search extract, both dated 2026-12-16).
"Quote" = no verified price: the manufacturer quotes it. Never fill this column with guesses.

Usage: python bom.py <out_dir>   -> BOM-<code>.csv per module + BOM-ALL.csv
"""
import csv
import os
import sys

import family as F

P = {  # part -> (manufacturer, price note)
    "STM32G0B1CBT6": ("ST", "1.16-1.20 USD @1k LCSC (EXTRACT, RE-02)"),
    "TCAN1462VDRQ1": ("TI", "0.63 USD LCSC (EXTRACT, RE-02)"),
    "LMR36006": ("TI", "Quote"),
    "TPS7A1601": ("TI", "Quote"),
    "TLC5925": ("TI", "Quote"),
    "74LVC1G08": ("Nexperia / TI", "Quote"),
    "ISO7721": ("TI", "Quote"),
    "ISO7710F": ("TI", "Quote"),
    "STM32G030K8T6": ("ST", "Quote"),
    "ISO1228DFBR": ("TI", "2.037 USD (READ, RE-06); Digi-Key 4.52 (1) / 2.856 (100) USD, no stock until 2027-02 (EXTRACT, RE-08)"),
    "TPS274C65": ("TI", "Quote"),
    "TPS272C45": ("TI", "Quote"),
    "VNI8200XP": ("ST", "Quote (second source, 0.7 A variant)"),
    "SS24": ("various", "Quote"),
    "SMBJ33A": ("Littelfuse / various", "Quote"),
    "SMBJ33CA": ("Littelfuse / various", "Quote"),
    "34.51.7.024.0010": ("Finder", "Quote"),
    "TPL7407L": ("TI", "0.34 USD (READ, RE-06)"),
    "S14K275": ("TDK", "Quote"),
    "ADS8688IDBTR": ("TI", "8.04 USD (READ, RE-06)"),
    "ISOW7841": ("TI", "5.79-6.68 USD (READ, RE-06)"),
    "DAC8775IRWFR": ("TI", "26.85 USD (READ, RE-06)"),
    "SN6505B": ("TI", "1.66 USD (READ, RE-06)"),
    "ISO7741": ("TI", "1.29-1.76 USD (READ, RE-06)"),
    "LTC2983": ("ADI", "29.02 USD @1ku list (EXTRACT, RE-06)"),
    "STM32G474": ("ST", "Quote"),
    "AM26C32": ("TI", "Quote (part NOT VERIFIED in RE-06)"),
    "ISO1410": ("TI", "Quote"),
    "SM712": ("Semtech / various", "Quote"),
    "TPS2660": ("TI", "Quote"),
    "STM32H563VIT6": ("ST", "6.86 USD @25 TME, ZIT6 variant (EXTRACT, RE-02)"),
    "TPS3430": ("TI", "0.75 USD @1k LCSC (EXTRACT, RE-02)"),
    "CM5002016": ("Raspberry Pi", "92.50 USD list Nov 2026 (READ, RE-02)"),
    "ATECC608C": ("Microchip", "0.75-1.04 USD (EXTRACT, RE-02)"),
    "RV-3032-C7": ("Micro Crystal", "3.53 USD @1 (EXTRACT, RE-02)"),
}


def L(ref, qty, part, func, mfr=None, price=None):
    m, p = P.get(part, (mfr or "TBD", "Quote"))
    return {"Ref": ref, "Qty": qty, "Part": part, "Manufacturer": mfr or m, "Function": func, "Price / evidence": price or p}


def common(field_link=True):
    rows = [
        L("U1", 1, "STM32G0B1CBT6", "Bus MCU, CAN FD controller, module firmware"),
        L("U2", 1, "TCAN1462VDRQ1", "CAN FD transceiver, LC-BUS CAN1"),
        L("U3", 1, "LMR36006", "Buck 24V_SYS -> 3.3 V"),
        L("U6", 1, "TPS7A1601", "60 V LDO, OUT_EN / always-on rail"),
        L("U4", 2, "TLC5925", "16-ch constant-current LED drivers (status LEDs)"),
        L("U5", 2, "74LVC1G08", "OUT_EN AND gate, DETECT chain gate"),
        L("F1/D1/D2", 1, "PTC 1 A + SMBJ33A + reverse FET", "24V_SYS input protection", "various"),
        L("J1/J2", 2, "2 x 6 pin header 2.54 mm, right angle", "LC-BUS connectors to the U-connector", "TBD (Samtec / Würth class)"),
        L("LED", 1, "Status LEDs + light pipes", "RUN / ERR + one per channel", "TBD"),
        L("C/R", 1, "Passives (bus side)", "Decoupling, CAN termination option, pull-ups", "various"),
    ]
    if field_link:
        rows += [
            L("U20", 1, "ISO7721", "Isolated UART bus MCU <-> field MCU"),
            L("U20B", 1, "ISO7710F", "Isolated EN_TO_FIELD, default LOW when unpowered"),
            L("U21", 1, "STM32G030K8T6", "Field-side MCU (diagnostics, SPI to field chips)"),
        ]
    return rows


def mech(code):
    m = F.module(code)
    p = F.PLUGS[m["plug"]]
    return [
        L("X1", 1, f"{m['plug']} plug + PCB header", p["name"] + f", {p['rated_A']:g} A {p['rated_V']} V", "Phoenix Contact class (ASSUMPTION)", "Quote"),
        L("MECH", 1, f"Housing {m['width']:g} mm", F.HOUSING["body"], "Custom (China extrusion + moulding)", "Quote (die USD 300-5,000, EXTRACT RE-06)"),
        L("MECH2", 1, "DIN clip, FE spring, gap pad 3 W/mK", "Rail mounting, functional earth, thermal path", "Custom / TBD", "Quote"),
        L("PCB", 1, "Main PCB 112 x 98 mm, 4 layer", "See placement plan; outer copper 70 um on DQ/DR", "PCB maker", "Quote"),
    ]


def bom(code):
    m = F.module(code)
    fam = m["family"]
    rows = []
    if fam == "DQ":
        rows = common()
        chip, per = ("TPS274C65", 4) if code == "LC-DQ32" else ("TPS272C45", 2)
        rows += [
            L("U30-U37", 8, chip, f"{per}-ch smart high-side switch, SPI, current sense"),
            L("D100+", m["channels"], "SS24", "Freewheel diode per channel (D-015)"),
            L("TVS100+", m["channels"], "SMAJ12A or 0 R", "Optional fast-release clamp in series with D100 (fit after valve tests)", "various"),
            L("TVS1-4", 4, "SMBJ33A", "Group L+ surge clamp"),
            L("U22", 1, "TPS7A1601", "Field 5 V from L+ groups (diode-OR)"),
            L("C/R", 1, "Passives (field side)", "Output 22 nF caps, L+ sense dividers, bulk caps 47 uF 50 V per group", "various"),
        ]
    elif fam == "DI":
        n = 4 if code == "LC-DI32" else 2
        rows = common(field_link=False) + [
            L("U40+", n, "ISO1228DFBR", "8-ch isolated digital input (type 1/3), SPI"),
            L("R100+", n * 8, "1 k MELF 0204", "RTHR surge resistor per input", "Vishay class"),
            L("C100+", n * 8, "1 nF 100 V X7R", "CFIL per input", "various"),
            L("R164+", n, "13 k 1 %", "RPAR, sets 2.9 mA input current", "various"),
            L("TVS1+", n, "SMBJ33CA", "Group surge clamp"),
        ]
    elif fam == "DR":
        n = m["channels"]
        rows = common(field_link=False) + [
            L("K1+", n, "34.51.7.024.0010", "Slim relay 6 A 250 V, reinforced coil-contact"),
            L("U50", 3 if n == 16 else 2, "TPL7407L", "7-ch coil driver with internal diodes"),
            L("U51", 2 if n == 16 else 1, "74HC595 class", "Shift register for coil drive", "various"),
            L("RV1-4", 4, "S14K275", "Varistor per common (optional fit)"),
            L("F2", 1, "PTC 1 A", "Coil supply 24V_COIL from 24V_SYS", "various"),
        ]
    elif fam == "AI":
        n = 2 if code == "LC-AI16" else 1
        rows = common() + [
            L("U60+", n, "ADS8688IDBTR", "8-ch 16-bit +/-10.24 V ADC, single 5 V"),
            L("U61", 1, "ISOW7841", "Isolated SPI + 0.65 W isolated 5 V"),
            L("R201+", m["channels"], "250 R 0.1 % 0.25 W", "Current-mode shunt", "various"),
            L("Q200+", m["channels"], "Analog switch / photo-MOS", "Switches the shunt in for current mode", "TBD"),
            L("F200+", m["channels"], "PTC 50 mA", "Shunt protection (24 V on a current input)", "various"),
            L("TVS200+", m["channels"], "SMBJ15CA", "Input clamp", "various"),
        ]
    elif fam == "AQ":
        n = 2 if code == "LC-AQ8" else 1
        rows = common() + [
            L("U70+", n, "DAC8775IRWFR", "4-ch 16-bit V/I output, buck-boost per channel"),
            L("U72", 1, "SN6505B", "Push-pull driver for isolated 12 V"),
            L("T72", 1, "Isolation transformer 1:2.2", "Isolated 12 V for the DAC (part NOT VERIFIED)", "Würth / Bourns class"),
            L("U73", 1, "ISO7741", "Isolated SPI to the DAC"),
            L("L70+", 4 * n, "100 uH >= 0.5 A", "Buck-boost inductor per channel", "various"),
            L("D70+", 4 * n, "SMAJ36CA", "Output clamp per channel", "various"),
        ]
    elif fam == "TI":
        rows = common() + [
            L("U80", 1, "LTC2983", "20-input TC / RTD converter with CJC"),
            L("U61", 1, "ISOW7841", "Isolated SPI + supply"),
            L("RS80", 1, "Sense resistor 0.1 % 10 ppm", "RTD reference", "various"),
            L("CJ80", 1, "Cold-junction sensor (thermistor / diode)", "On the plug terminals", "TBD"),
            L("R80/C80", m["channels"], "1 k + 100 nF C0G", "Input filter per channel", "various"),
        ]
    elif fam == "HSC":
        n = 2 if code == "LC-HSC8" else 1
        rows = common() + [
            L("U90+", n, "STM32G474", "Counter MCU (advanced timers, encoder mode)"),
            L("U91+", 2 if n == 2 else 2, "ISO1228DFBR", "24 V A/B/Z inputs, parallel mode (200 kHz)"),
            L("U92", 1 if code == "LC-HSC4" else 0, "AM26C32", "RS-422 receiver for 5 V encoders (HSC-4 only)"),
            L("U93", 2, "TPS274C65", "Fast compare outputs 0.5 A"),
            L("U61", 1, "ISOW7841", "Isolated supply + link"),
        ]
        rows = [r for r in rows if r["Qty"]]
    elif fam == "COM":
        rows = common(field_link=False) + [
            L("U100-103", 4, "ISO1410", "Isolated RS-485 transceiver per DMX port"),
            L("U104-107", 4, "SN6505B", "Isolated supply per port"),
            L("T1-4", 4, "Isolation transformer", "Per-port supply (part NOT VERIFIED)", "Würth / Bourns class"),
            L("D110+", 4, "SM712", "Port A/B surge clamp"),
        ]
    elif fam == "PS":
        rows = [
            L("U1", 2, "TPS2660", "eFuse 60 V 2.2 A (x2 for 4 A)"),
            L("D1", 1, "SMCJ33A + reverse FET", "Input surge / reverse protection", "various"),
            L("U2", 1, "STM32G0B1CBT6", "Supervisor MCU"),
            L("U2B", 1, "TCAN1462VDRQ1", "CAN FD"),
            L("U3", 1, "ISOW7841", "Isolated field-supply monitors"),
            L("U4", 1, "ISO1228DFBR", "Safety-relay status inputs (2 used)"),
            L("J1/J2", 2, "2 x 6 pin header", "LC-BUS", "TBD"),
        ]
    elif fam == "CPU":
        rows = [
            L("M1", 1, "CM5002016", "Raspberry Pi CM5 2 GB / 16 GB, no radio (HEAD-CPU)"),
            L("U1", 1, "STM32H563VIT6", "HEAD-RT real-time MCU"),
            L("U2", 1, "TPS3430", "Window watchdog -> OUT_EN"),
            L("U3", 1, "High-side switch 24 V", "OUT_EN driver to bus pin 9", "TBD"),
            L("U4", 2, "TCAN1462VDRQ1", "CAN1 I/O, CAN2 lighting"),
            L("U5", 1, "FRAM 256 kbit SPI", "Event log, retain data", "Infineon / Fujitsu class"),
            L("U6", 1, "TPS2660", "24 V input eFuse"),
            L("U7", 1, "Isolated RS-485 (ISO1410 class)", "Drives / Modbus RTU", "TI"),
            L("U10", 1, "Ethernet switch 3-port + 2 x RJ45 magjack", "2 Ethernet ports", "TBD (Microchip KSZ class)"),
            L("U11", 1, "ATECC608C", "Secure element"),
            L("U12", 1, "RV-3032-C7", "RTC + supercap"),
            L("U13", 2, "ISO1410", "Isolated DMX/RDM ports"),
            L("U14", 1, "Buck 24 V -> 5 V 3 A", "CM5 supply", "TI (TBD)"),
        ]
    return rows + mech(code)


def main(out):
    os.makedirs(out, exist_ok=True)
    allrows = []
    for m in F.MODULES:
        rows = bom(m["code"])
        with open(os.path.join(out, f"BOM-{m['code']}.csv"), "w", newline="", encoding="utf-8-sig") as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            w.writeheader()
            w.writerows(rows)
        allrows += [{"Module": m["code"], **r} for r in rows]
    with open(os.path.join(out, "BOM-ALL.csv"), "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=list(allrows[0].keys()))
        w.writeheader()
        w.writerows(allrows)
    print(len(F.MODULES), "BOMs,", len(allrows), "lines")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "..", "02_Hardware_Engineering", "BOM"))
