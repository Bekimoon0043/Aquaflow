# Data tables of the controller family: terminal schedule, key-parts list, site sizing.
# Target specification rev 0.1: design intent for a design partner to challenge, nothing built.
import csv
import os

import model3d

CAB = "cabinet side (may be earthed)"
WET = "wet side (SELV, unearthed)"
ISO = "isolated port (wet side when the cable enters the basin)"


def terminals():
    rows = []

    def add(module, conn, pin, signal, direction, domain, desc):
        rows.append([module, conn, pin, signal, direction, domain, desc])

    # HEAD
    add("HEAD", "X1", 1, "+24V_L", "in", CAB, "Logic supply, 24 V DC from supply A")
    add("HEAD", "X1", 2, "0V_L", "in", CAB, "Logic supply return")
    add("HEAD", "X1", 3, "FE", "-", CAB, "Functional earth")
    for conn, name in (("X2", "A"), ("X3", "B")):
        add("HEAD", conn, 1, f"DMX{name}_D+", "in/out", ISO, f"DMX512/RDM port {name}, data +")
        add("HEAD", conn, 2, f"DMX{name}_D-", "in/out", ISO, f"DMX512/RDM port {name}, data -")
        add("HEAD", conn, 3, f"DMX{name}_COM", "-", ISO, f"Port {name} isolated common")
        add("HEAD", conn, 4, f"DMX{name}_SH", "-", ISO, "Shield landing; link to chassis is fitted but removable")
    add("HEAD", "X4", 1, "RTU_D1", "in/out", "isolated port (cabinet)", "Modbus RTU to pump drives, B(+)")
    add("HEAD", "X4", 2, "RTU_D0", "in/out", "isolated port (cabinet)", "Modbus RTU to pump drives, A(-)")
    add("HEAD", "X4", 3, "RTU_COM", "-", "isolated port (cabinet)", "Isolated common")
    add("HEAD", "X4", 4, "RTU_SH", "-", "isolated port (cabinet)", "Shield landing")
    add("HEAD", "X5", 1, "AUDIO_L", "out", "isolated", "Line out, left")
    add("HEAD", "X5", 2, "AUDIO_R", "out", "isolated", "Line out, right")
    add("HEAD", "X5", 3, "AUDIO_GND", "-", "isolated", "Audio reference")
    add("HEAD", "ETH1", "RJ45", "Ethernet 1", "in/out", CAB, "10/100 Ethernet to the PC or the site network")
    add("HEAD", "ETH2", "RJ45", "Ethernet 2", "in/out", CAB, "Second switch port for daisy-chaining")
    add("HEAD", "USB", "USB-C", "Service", "in/out", CAB, "Service and recovery port")

    # DO-16
    for conn_feed, conn_out, grp, first in (("X1", "X2", "A", 0), ("X3", "X4", "B", 8)):
        add("DO-16", conn_feed, 1, f"+24V_{grp}", "in", WET, f"Group {grp} feed from supply B through its fuse terminal and the safety relay contact")
        add("DO-16", conn_feed, 2, f"0V_{grp}", "in", WET, f"Group {grp} return (reference for diagnostics)")
        for i in range(8):
            add("DO-16", conn_out, i + 1, f"Q{first + i}", "out", WET, f"Valve output {first + i}, high-side switched 24 V DC; valve 0 V returns land on cabinet terminals")

    # DI-16
    for conn, grp, first, dom, what in (("X1", "A", 0, CAB, "cabinet signals"), ("X2", "B", 8, WET, "basin signals")):
        add("DI-16", conn, 1, f"+24V_{grp}", "out", dom, f"Sensor supply for group {grp} ({what}), current-limited")
        for i in range(8):
            n = first + i
            extra = "; pulse capture for a wind sensor" if n >= 14 else ""
            add("DI-16", conn, i + 2, f"I{n}", "in", dom, f"Input {n}, 24 V, 2 to 3 mA, wire-break detection{extra}")
        add("DI-16", conn, 10, f"COM_{grp}", "-", dom, f"Group {grp} common, isolated from the other group")

    # AIO-4
    for ch in range(4):
        conn = f"X{ch + 1}"
        add("AIO-4", conn, 1, f"+24V_{ch}", "out", "isolated group", f"Channel {ch} loop supply for two-wire transmitters, current-limited")
        add("AIO-4", conn, 2, f"S{ch}", "in/out", "isolated group", f"Channel {ch} signal: 0-10 V or 0/4-20 mA, input or output, set in software")
        add("AIO-4", conn, 3, f"0V_{ch}", "-", "isolated group", f"Channel {ch} return")

    # DMX-4
    for port in range(4):
        conn = f"X{port + 1}"
        add("DMX-4", conn, 1, f"DMX{port + 1}_D+", "in/out", ISO, f"DMX512/RDM port {port + 1}, data +")
        add("DMX-4", conn, 2, f"DMX{port + 1}_D-", "in/out", ISO, f"DMX512/RDM port {port + 1}, data -")
        add("DMX-4", conn, 3, f"DMX{port + 1}_COM", "-", ISO, f"Port {port + 1} isolated common")
        add("DMX-4", conn, 4, f"DMX{port + 1}_SH", "-", ISO, "Shield landing; link to chassis is fitted but removable")

    # PWR-MON
    for i in (1, 2):
        add("PWR-MON", "X1", 2 * i - 1, f"VB{i}+", "in", WET, f"Voltage sense, wet-side supply B{i} (high impedance, no load current)")
        add("PWR-MON", "X1", 2 * i, f"VB{i}-", "in", WET, f"Voltage sense return, supply B{i}")
    for i in range(1, 5):
        add("PWR-MON", "X2", i, f"SR{i}", "in", CAB, f"Safety relay status input {i} (monitoring only, normally closed = healthy)")
    add("PWR-MON", "X2", 5, "SR_COM", "-", CAB, "Status input common")
    return rows


# price_low / price_high in US dollars, as seen in the research report (December 2026 distributor snapshots)
KEY_PARTS = [
    ["HEAD", "Computer", "Raspberry Pi Compute Module 5", "Raspberry Pi", 1, 67.50, 102.50, "Toradex Verdin AM62", "made until at least January 2036"],
    ["HEAD", "Ethernet", "KSZ8863 3-port switch", "Microchip", 1, 3.64, 4.00, "TI DP83826 single PHY", ""],
    ["HEAD", "DMX A, DMX B and Modbus RTU ports", "ADM2587E isolated RS-485", "Analog Devices", 3, 4.39, 5.91, "TI ISO1410 + THVD2419", "ADI lead times of 60 to 70 weeks reported"],
    ["HEAD", "Logic power entry", "TPS2660 electronic fuse + isolated converter", "Texas Instruments", 1, None, None, "discrete hot-swap design", "not priced"],
    ["HEAD", "Output co-processor", "STM32 or RP2350 class microcontroller", "ST / Raspberry Pi", 1, None, None, "", "not priced; ST lead times up to 52 weeks reported"],
    ["HEAD", "Watchdog", "External supervisor (windowed)", "to be chosen", 1, None, None, "", "not priced"],
    ["DO-16 (1 A)", "Valve outputs", "IPS8200HQ-1, 8 channels, 1 A", "STMicroelectronics", 2, 4.20, 4.61, "ADI MAX14915", "16-week factory lead time seen"],
    ["DO-16 (1 A)", "Output suppressors", "TVS diode per output or per group", "to be chosen", 16, None, None, "", "size after measuring real coil inductance"],
    ["DO-16 (1 A)", "Isolation", "Digital isolator + isolated supply, safety-rated", "to be chosen", 1, None, None, "", "not priced"],
    ["DO-16 (1 A)", "Module controller", "Small microcontroller with local watchdog", "to be chosen", 1, None, None, "", "not priced"],
    ["DO-16 (2 A)", "Valve outputs", "TPS274C65, 4 channels, up to 2.2 A", "Texas Instruments", 4, 3.75, 3.75, "TI TPS274160", "for 20 to 33 W coils"],
    ["DI-16", "Inputs", "MAX22190, 8 channels, wire-break detection", "Analog Devices", 2, 2.71, 2.71, "TI ISO1228 (isolation built in)", "price at 1,000 pieces"],
    ["DI-16", "Isolation", "Digital isolator per group", "to be chosen", 2, None, None, "", "not priced"],
    ["AIO-4", "Analog channels", "AD74413R, 4 universal channels", "Analog Devices", 1, 13.68, 21.22, "TI DAC8775 (outputs only)", "39-week lead time seen on one ordering code; keep buffer stock"],
    ["AIO-4", "Isolation", "Isolated SPI + isolated supply for the group", "to be chosen", 1, None, None, "", "not priced"],
    ["DMX-4", "DMX/RDM ports", "ADM2587E isolated RS-485", "Analog Devices", 4, 4.39, 5.91, "TI ISO1450 (US$3.05 to 4.98) + THVD2419", ""],
    ["DMX-4", "Port controller", "RP2040 class microcontroller", "Raspberry Pi", 1, None, None, "", "one RP2040 has been shown driving 8 universes"],
    ["DMX-4", "Surge chain", "Gas tube, series limiter, TVS per port", "to be chosen", 4, None, None, "", "not priced"],
    ["PWR-MON", "Status inputs", "MAX22190, 8 channels", "Analog Devices", 1, 2.71, 2.71, "TI ISO1228", ""],
    ["PWR-MON", "Voltage sense", "Isolated voltage measurement, 2 channels", "to be chosen", 1, None, None, "", "not priced"],
    ["every module", "Housing", "ME-IO DIN-rail housing with in-rail bus", "Phoenix Contact", 1, None, None, "Weidmueller CH20M, Italtronic Modulbox", "GBP 45.74 seen for an 18.8 mm set with connectors (RS UK)"],
]


def write_all(folder, cases, names):
    with open(os.path.join(folder, "terminals.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["module", "connector", "pin", "signal", "direction", "domain", "description"])
        w.writerows(terminals())
    with open(os.path.join(folder, "key-parts.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["module", "block", "part", "maker", "qty_per_module", "unit_price_low_usd", "unit_price_high_usd",
                    "line_low_usd", "line_high_usd", "alternate", "note"])
        for m, block, partname, maker, qty, lo, hi, alt, note in KEY_PARTS:
            w.writerow([m, block, partname, maker, qty,
                        "" if lo is None else f"{lo:.2f}", "" if hi is None else f"{hi:.2f}",
                        "" if lo is None else f"{lo * qty:.2f}", "" if hi is None else f"{hi * qty:.2f}", alt, note])
    with open(os.path.join(folder, "site-sizing.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        order = ["V", "I", "A", "D", "P"]
        w.writerow(["case", "HEAD"] + [names[k] for k in order] + ["rail_length_mm"])
        for title, units in cases:
            d = dict(units)
            length = model3d.MODS["HEAD"][0] + sum(model3d.MODS[names[k]][0] * d[k] for k in order)
            w.writerow([title, 1] + [d[k] for k in order] + [f"{length:.1f}"])
    print("written terminals.csv, key-parts.csv, site-sizing.csv")
