"""LC-C24 and LC-C60 compact controllers: bill of materials, main parts (PROPOSED, rev P2).

The electrical lines come from the schematic data (kicad/sheets.py): same designators, same order codes. This file adds only the
function text, the recorded prices and the mechanical parts. Passives, LEDs and ferrites are summarised here; the complete list per
board is in the PCBA BOM (full=True) and in the BOM exported by KiCad.
Price column only from the research notes (RE-02, RE-06, RE-08 to RE-10) with their label; otherwise "Quote".
Usage: python compact_bom.py <out_dir>  -> BOM-LC-C24R.csv, BOM-LC-C24T.csv   (c60_bom.py writes the LC-C60 files)
"""
import csv
import os
import re
import sys

import bom as B

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "kicad"))
import sheets as SH  # noqa: E402

DK = "EXTRACT (Digi-Key, read 2026-12-16, RE-08)"
PRICE = {  # order code in the schematic -> recorded price; the note names the variant if the price was found for the base part
    "IRM-30-24": f"12.90 (1) / 11.40 (25) USD, {DK}",
    "IRM-60-24": "15.40 (1) USD, Digi-Key 2026-12-16 (EXTRACT, RE-09)",
    "KSZ8863RLLI": f"6.57 (1) / 5.29 (100) USD, 33 wk lead time, {DK}",
    "FM25V02A-G": f"9.80 (1) / 8.41 (100) USD, {DK}",
    "STM32H563ZIT6": "11.96 (1) / 8.18 (100) USD, EXTRACT (Digi-Key, read 2026-12-16, RE-10)",
    "ISO1212DBQR": "about 0.77 (100) USD, EXTRACT (Digi-Key, RE-09); 0 in stock on 2026-12-16",
    "34.51.7.024.0010": f"8.30 (1) / 6.58 (100) USD, {DK}",
    "TPS274C65ASRHAR": f"7.23 (1) / 4.70 (100) USD, {DK}; found for TPS274C65",
    "ISOW1412DFMR": f"10.61 (1) / 7.07 (100) USD, 26 wk, {DK}; found for ISOW1412",
    "DRV8844PWPR": "2.93 (100) USD, EXTRACT (Digi-Key Mexico page, currency not labelled, read 2026-12-17)",
    "DMP6110SSS-13": "0.84 (1) / 0.199 (2500) USD, EXTRACT (Digi-Key, read 2026-12-17)",
    "TCAN1462VDRQ1": B.P["TCAN1462VDRQ1"][1],
    **{mpn: B.P[k][1] + f"; found for {k}" for mpn, k in
       (("ISO7741DBQR", "ISO7741"), ("ISO7741FDBQR", "ISO7741"), ("TPL7407LDR", "TPL7407L"), ("TPS3430WDRCR", "TPS3430"), ("ATECC608C-SSHDA-T", "ATECC608C"))},
}
F2 = {  # function text by designator; a key "<product>:<ref>" wins over "<ref>"
    "U10": "Processor, LQFP144. 85 degC version (DP-11)", "U19": "3.0 V reference for the analog inputs (VREF+ of U10)",
    "U20": "3-port 10/100 Ethernet switch, 2 PHY, RMII, -40-85 C", "X1": "Ethernet P1 / P2: vertical RJ45, 10/100 magnetics, LEDs, -40-85 C, 17 mm high (DP-09)",
    "U11": "16 MB QSPI flash: program slots, shows", "U12": "256 Kbit FRAM: retentive data, settings", "U13": "Secure element: device identity, signed packages",
    "LED6": "BUS lamp, two colours",
    "U14": "Window watchdog -> OUT_EN", "U15": "OUT_EN = WDO AND RUN_OK AND PFAIL_N (3-input AND)", "U16": "LED drivers, R-EXT 7.15 k 1 %",
    "Y1": "Processor clock", "Y2": "RTC clock", "Y20": "Ethernet switch clock", "X50": "Service port USB-C, vertical",
    "U18": "USB ESD protection", "X51": "microSD: program transfer, shows, logs", "S1": "RUN / STOP switch", "X30": "Option slot", "J60": "Board B <-> board A",
    "J50": "Debug pads, no part fitted", "D10": "VBAT: battery / supply change-over", "U70": "CAN FD transceiver, LC-BUS", "D700": "Surge protection LC-BUS",
    "J40": "LC-BUS to the U-connector", "J62": "Board A <-> board C, signals only (with ribbon cable)", "J63": "Board A <-> board C: 2 x 24V_SYS, 2 x M (cable AWG 20)",
    "U30": "2-ch isolated inputs I0.0-I1.5 (I0.0-I0.5 to timers); ISO1211 x14 fallback (other footprint)",
    "U300": "2-ch isolated inputs I0.0-I4.3 (I0.0-I0.5 to timers); ISO1211 x36 fallback (other footprint)", "U98": "16-bit I2C input expanders (I0.6-I4.3)",
    "R300": "RTHR 1 k 1 % MiniMELF 0204, surge-rated (calc/inputs.py)", "D300": "Two-line TVS after RTHR of the fast inputs I0.0-I0.5 (successor of GSOT36C, end of life)",
    "U80": "AI buffers: voltage and burden path of AI0 / AI1", "Q80": "AI current path: switch and current limiter, 60 V logic level", "Q82": "AI gate pull-down (current path on / off)",
    "D80": "AI surge clamp, both directions", "D84": "AI reverse blocking", "D82": "AI gate clamp 9.1 V", "D86": "ADC input clamp, low leakage", "R801": "AI burden resistors 250 R 0.1 %",
    "U1": "eFuse: sensor supply", "U2": "eFuse: 24V_SYS for modules", "D30": "Surge clamp at the output of the eFuse", "D31": "Clamps negative voltage at the output of the eFuse",
    "R11": "Inrush limiter of the hold-up capacitor C11, pulse-proof",
    "U5": "Buck 24 V -> 3.3 V, fed from VHOLD", "U6": "Buck 24 V -> 5 V", "L1": "Inductor of U5", "L2": "Inductor of U6", "L50": "Inductor of the field-side 3.3 V buck",
    "U7": "Power-fail comparator, 18 V (divider 130 k / 9.53 k)", "D3": "Isolate the CPU hold-up capacitor", "C11": "CPU hold-up (calc/holdup.py)",
    "U60": "Isolated RS-485 and DMX512 ports, built-in DC-DC", "TVS6": "Port surge protection", "S2": "Port termination",
    "F2": "24 V input fuse UMT 250, 5 A time-lag, SMD 10.1 x 3 mm (calc/fuses.py)", "D2": "24 V input surge, with D5 back to back", "D5": "24 V input surge, with D2 back to back",
    "U4": "Ideal diode controller (reverse polarity)", "Q3": "Ideal diode MOSFET, 100 V", "C3": "24 V bulk", "C2": "24 V bulk", "U50": "Isolation of the 4 pulse outputs, default LOW",
    "U51": "SPI to the field side; default HIGH keeps chip select inactive", "U52": "EN_F out, fault of U53 back; default LOW",
    "U53": "Fast outputs Q0.0-Q0.3: 4 half-bridges, 60 V, HTSSOP-28; nSLEEP / nRESET from EN_F", "C50": "Bulk capacitor of U53",
    "C24:U55": "High-side outputs Q0.4-Q0.7, 1 A; SPI control only, PWM <= 1 kHz (RE-08)", "C24:U56": "High-side outputs Q1.0-Q1.1, 2 A; inputs EN1 / EN2, fault pin",
    "C24:U58": "Isolator for U56: 2 inputs + DIA_EN, fault back; default LOW, EN2 from EN_F", "C24:U57": "Field-side 3.3 V",
    "C60:U55": "High-side outputs Q0.4-Q2.7, 0.5 A; SPI chain, PWM <= 1 kHz (RE-08)", "U89": "Field-side 3.3 V", "D50": "Freewheel diode, one per high-side output",
    "D90": "Surge clamp at each field supply (1L+, 2L+, 3L+)", "D95": "Reverse clamp at each field supply",
    "F1": "Mains fuse UMT 250, 3.15 A time-lag, 200 A breaking capacity (calc/fuses.py)", "RV1": "Mains surge varistor, 15.5 x 5 mm, 18.5 mm high", "D1": "Surge clamp on +24V_INT",
    "K1": "Relay outputs 2 A (relay rated 6 A)", "U46": "Relay coil drivers", "U91": "Relay coil drivers", "U95": "Output shift registers (OE from /OUT_EN)",
    "U90": "Inverter OUT_EN -> /OUT_EN for the 74HC595 OE pins", "Q1": "24V_RLY switch, P-MOSFET 60 V, SO-8", "Q2": "Level shifter from OUT_EN",
    "C24:PS1": "AC/DC module 100-240 V AC -> 24 V, certified", "C60:PS1": "AC/DC module 85-264 V AC -> 24 V 60 W, 45 W at 60 degC air at the module, 2,000 m (READ), 87 x 52 x 29.5 mm",
    "X10": "Supply", "X11": "Digital inputs", "X14": "Digital inputs 3M-5M", "X12": "Sensor supply + analog inputs", "X20": "X20 / X21: RS-485 + DMX (one 2-level connector)", "X13": "Outputs", "X15": "Outputs",
}
BOARDS = {"LC-C24R": ("A-C24R", "B-C24"), "LC-C24T": ("A-C24T", "B-C24"), "LC-C60R": ("A-C60R", "B60"), "LC-C60T": ("A-C60T", "B60")}
SMALL = ("R", "C", "LED", "FB")


def L(ref, qty, part, func, mfr="TBD", price="Quote", ev=""):
    return {"Ref": ref, "Qty": qty, "Part": part, "Manufacturer": mfr, "Function": func, "Price / evidence": price, "Evidence": ev}


def natural(ref):
    m = re.match(r"([A-Z]+)(\d*)", ref)
    return m.group(1), int(m.group(2) or 0)


def refs(xs):
    """U30 U31 U32 -> U30-U32."""
    out, xs = [], sorted(xs, key=natural)
    i = 0
    while i < len(xs):
        a, n = natural(xs[i])
        j = i
        while j + 1 < len(xs) and natural(xs[j + 1]) == (a, n + j + 1 - i):
            j += 1
        out.append(xs[i] if j == i else f"{xs[i]} {xs[j]}" if j == i + 1 else f"{xs[i]}-{xs[j]}")
        i = j + 1
    return " ".join(out)


def parts_of(project):
    return [x for s in SH.PROJECTS[project][1] for x in SH.S[s].parts if x.kind not in ("TP", "FID", "MH")]


def rows_of(project, full=False, code=None):
    """BOM rows of one board. full: every resistor, capacitor, LED and ferrite with its order code."""
    prod = "C60" if "60" in (code or project) else "C24"
    groups, small = {}, {}
    for x in parts_of(project):
        if x.kind in SMALL and not full and x.f["mpn"] != "TBD" and not re.search("MELF|2512", x.f["fp"]):
            small.setdefault("LED" if x.kind == "LED" else x.kind, []).append(x.ref)
            continue
        fn = F2.get(f"{prod}:{x.ref}") or F2.get(x.ref)
        groups.setdefault((x.f["mpn"], x.f["mfr"], x.value, x.f["fp"] if x.f["mpn"] == "TBD" else ""), []).append((x, fn))
    rows = []
    for (mpn, mfr, value, _), xs in groups.items():
        f = xs[0][0].f
        txt = "; ".join(dict.fromkeys(fn for _, fn in xs if fn))
        kind = xs[0][0].kind
        if not txt:
            if kind not in ("R", "C", "LED", "FB", "CP"):
                raise RuntimeError(f"{project}: no function text for {[x.ref for x, _ in xs]} {mpn}")
            txt = {"R": "Resistor ", "C": "Capacitor ", "FB": "Ferrite bead ", "LED": ""}.get(kind, "") + value
        part = mpn if mpn != "TBD" else f"{value} (part TBD)"
        rows.append(dict(L(refs([x.ref for x, _ in xs]), len(xs), part, txt, mfr if mfr != "TBD" else "TBD", PRICE.get(mpn, "Quote"), f["ev"]), Package=f["fp"].split(":")[-1], Second=f["second"]))
    for k, r in small.items():
        rows.append(L({"R": "R", "C": "C"}.get(k, k), len(r), {"R": "Resistors", "C": "Ceramic capacitors", "LED": "LED 0603 (green / yellow / red / blue)", "FB": "Ferrite beads"}[k],
                      f"Board {project}: {len(r)} pieces, order codes in the PCBA BOM", "various", ev=f"Per piece in release/{project}_P2/assembly/{project}_BOM.csv: order code with its own label (READ or EXTRACT)"))
    return rows


def cpu_board(prod="C24", full=False):
    return rows_of({"C24": "B-C24", "C60": "B60"}[prod], full)


def bus_board(power=True, full=False):
    """power=False: LC-C24R, no 24V_SYS to the modules, J63 not fitted (DP-01)."""
    return [r for r in rows_of("C-LCBUS", full) if power or r["Ref"] != "J63"]


def plugs(code):
    """One plug for each terminal header (loose part, packed with the controller)."""
    out = {}
    for x in parts_of(BOARDS[code][0]):
        if x.kind == "IC" and "Plug: " in SH.LIB.P[x.f["lib"]]["desc"]:
            out.setdefault(SH.LIB.P[x.f["lib"]]["desc"].split("Plug: ")[1], []).append(x.ref)
    return [L("Plug " + "/".join(r), len(r), k, "Push-in plug for " + " and ".join(r) + " (loose, packed with the controller)", "Phoenix Contact", ev="EXTRACT: type family (RE-10); order number to confirm") for k, r in out.items()]


def mech(prod="C24"):
    w, pipes, screws = {"C24": (105, 31, 6), "C60": (175, 67, 8)}[prod]
    return [
        L("HSG", 1, f"Housing PC/ABS V-0, {w} x 158 x 95 mm: base, front cover, 2 terminal flaps, slot cover", "Enclosure", "Prototype: SLS/MJF PA12 or machined; series: injection mould (Quote)", ev="PROPOSED (own design, DWG-C24-01 / DWG-C60-01)"),
        L("LP", 1, f"Light-pipe array, {pipes} pipes", "LED window", "TBD (moulded, PC clear); owner: mechanical lead, with the housing design", ev="PROPOSED"),
        L("CLIP", 1, "DIN rail clip with spring + FE contact", "Mounting, FE", "TBD; owner: mechanical lead, with the housing design", ev="PROPOSED"),
        L("LBL", 1, "Laser label / pad print", "Terminal names, MAC, serial, QR", "TBD; owner: LuxuryCon workshop (Ethiopia), LCP-MFG-001 line 12", ev="PROPOSED"),
        L("SCR", screws, "Self-tapping screws for plastic, 2.5 mm", "Board fixing", "various", ev="PROPOSED"),
    ]


def board_a(code, full=False):
    return rows_of(BOARDS[code][0], full)


def bom(code):
    prod = "C60" if "60" in code else "C24"
    out = []
    for r in cpu_board(prod) + bus_board(code != "LC-C24R") + board_a(code) + plugs(code) + mech(prod):
        same = next((o for o in out if o["Part"] == r["Part"] and o["Function"] == r["Function"] and r["Ref"] == o["Ref"]), None)
        if same:  # J62 / J63: one connector on each board
            same["Qty"] += r["Qty"]
        else:
            out.append(dict(r))
    return out


def write(out, codes):
    os.makedirs(out, exist_ok=True)
    for code in codes:
        rows = bom(code)
        with open(os.path.join(out, f"BOM-{code}.csv"), "w", newline="", encoding="utf-8-sig") as f:
            w = csv.DictWriter(f, fieldnames=["Ref", "Qty", "Part", "Manufacturer", "Function", "Price / evidence", "Evidence"], extrasaction="ignore")
            w.writeheader()
            w.writerows(rows)
        print(code, len(rows), "lines")


if __name__ == "__main__":
    write(os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else "."), ("LC-C24R", "LC-C24T"))
