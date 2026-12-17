"""LCP-DP-003: LC-C60 compact controller design package (HTML -> PDF with Edge headless).

Usage: python build_pdf_c60.py
Run first: c60_schematics.py, c60_layout.py, c60_bom.py, c60_drawings.py (output dirs in the README), compact_schematics.py
(shared sheets CSC-03/04/05/09/10 and board C placement come from the LC-C24 package) and blender_c60.py (renders 21-25).
Everything in the package is PROPOSED (rev P1).
"""
import os
import subprocess

import build_pdf as BP
import c60 as C
import c60_bom as CB
import c60_schematics as C6S
import compact_schematics as CS

e, table, page, img, rel = BP.e, BP.table, BP.page, BP.img, BP.rel
OUT_DIR = BP.OUT_DIR
NAME = f"LC-C60_Compact_Controller_Design_Package_{C.REV}"
R = "04_Mechanical_Engineering/CAD/renders/"
P = C.POWER
REQ = "HW-131 to HW-140 (LC-C60), HW-121 to HW-130 (shared platform), SYS-004, SYS-007, EL-005, MEC-001"


def cover():
    return f'''<section class="page cover">
<div class="brand">LuxuryCon · LC-PLC · LC-C60</div>
<h1 class="title">LC-C60 compact controller<br/>Design package for quotation and engineering partnership</h1>
<p class="sub">All-in-one DIN-rail CPU in the class of a 36-input / 24-output compact PLC · two variants: LC-C60R (100-240 V AC, 24 relays) and LC-C60T (24 V DC,
24 transistor outputs) · same CPU and firmware as the LC-C24 · programmed from AquaFlow / LC Studio</p>
<img class="hero" style="max-height:88mm" src="{rel(*(R + '21_c60_hero.png').split('/'))}"/>
<div class="stamp"><b>STATUS: PROPOSED — revision {C.REV}, {C.DATE}.</b> Concept and functional design for review, quotation and detailed engineering.
It is <b>not</b> a production release: there are no Gerber files, no tested prototype and no certification. Every value is a proposal until a qualified
electronics engineer has reviewed it and prototypes have passed the tests in section 14.</div>
<table class="meta"><tr><td>Document ID</td><td>{C.DOC_ID}</td><td>Version</td><td>{C.REV}</td><td>Date</td><td>{C.DATE}</td></tr>
<tr><td>Responsible role</td><td>Chief industrial automation architect (LuxuryCon)</td><td>Approves</td><td>Project owner</td><td>Status</td><td>PROPOSED</td></tr>
<tr><td>Requirements</td><td colspan="5">{REQ} (Requirements_Register.xlsx)</td></tr>
<tr><td>Related</td><td colspan="5">LCP-DP-002 (LC-C24), LCP-DP-001 (modules), RE-07 / RE-08 / RE-09, D-022 / D-023, RFQ-LC-C60</td></tr></table>
</section>'''


SECTIONS = ["1  Document control", "2  What we ask from the manufacturer", "3  The benchmark: what a 60-I/O compact PLC can do",
            "4  LC-C60 product definition and specification", "5  Architecture, isolation and safety principle", "6  Mechanical design and 3D model",
            "7  Terminals and an example wiring", "8  Power and thermal budget", "9  Schematics (LC-C60 sheets and shared LC-C24 sheets)", "10 PCB placement plans",
            "11 Bills of materials", "12 Programming with AquaFlow / LC Studio", "13 Firmware split and production test",
            "14 Prototype verification plan", "15 Compliance, open items and risks", "16 File index"]


def control():
    rev = table(["Rev", "Date", "Change", "By"], [[C.REV, C.DATE, "First issue. Benchmark from RE-07 and the owner's photos of an SR60; component checks from RE-09 applied "
                                                  "before issue (18 x ISO1212, IRM-60-24 size and derating, Finder 34.51 heat and spacing, transistor driver choice)",
                                                  "Architect (AI-assisted draft, not yet reviewed)"]])
    labels = table(["Label", "Meaning"], [["READ", "Read in the maker's data sheet, manual or product page"], ["PHOTO", "Read from the owner's photos of the reference unit"],
                                          ["EXTRACT", "From a distributor page or search extract; confirm before relying on it"],
                                          ["CALC", "Calculated by us from stated inputs"], ["PROPOSED", "Our design intent; needs engineering review"],
                                          ["ASSUMPTION", "Not checked; must be confirmed"], ["TBD", "Decision needed"], ["TESTED", "Shown on real hardware. Nothing in this package is TESTED yet"]])
    body = f'''<div class="cols"><div><h2>Contents</h2><ol class="toc">{"".join(f"<li>{e(i)}</li>" for i in SECTIONS)}</ol></div>
<div><h2>Revision history</h2>{rev}<h2>Evidence and status labels</h2>{labels}
<p class="warn">AI-generated designs are proposals until reviewed and validated by qualified engineers. Production of safety-relevant hardware must never be authorised on the basis
of this package alone. The LC-C60 is <b>not</b> a safety PLC: emergency stop and other safety functions are wired through a certified safety relay outside the controller.
The LC-C60 has its own mechanical design and brand; it copies no other maker's housing, firmware or software.</p></div></div>'''
    return page("Document control", body, "1")


def manufacturer():
    scope = table(["Phase", "Work by the manufacturer / design partner", "Deliverable to LuxuryCon"], [
        ["A. Review", "Review this package together with LCP-DP-002 (shared CPU board circuit). Return questions, errors and proposed changes with cost and lead-time impact. "
         "Confirm the parts in section 11 or name equivalents.", "Written review; quotation for phases B-D"],
        ["B. Detailed design", "Pin-level schematic capture from the CSC60 and shared CSC sheets; part selection with second sources; insulation coordination "
         "(IEC 61010-2-201 / IEC 61131-2); PCB layout of board A (C60R and C60T), board B60 and board C from the placement plans; DFM / DFT; housing for injection moulding.",
         "Native CAD files (owned by LuxuryCon), PDF schematics, Gerber / ODB++, drill, IPC-356 netlist, pick-and-place, assembly drawings, BOM with approved vendor list, housing STEP"],
        ["C. Prototypes", "After LuxuryCon approves the Gerbers in writing: build EVT prototypes, 5 x LC-C60R and 5 x LC-C60T. Housing 3D printed (MJF / SLS PA12) or machined.",
         "Assembled boards with bootloader and production-test firmware; first-article inspection report"],
        ["D. Tests", "Tests of section 14: hipot per barrier, thermal at 60 degC (first), relay and output load tests, short circuit, EMC pre-scan.",
         "Test reports with raw data, photos and equipment list"],
        ["E. Series (later)", "Injection mould, light pipes, test fixture, production test software, labels. Only after a written release by LuxuryCon.",
         "Quotation per 100 / 500 / 1,000 units of each variant"]])
    rules = '''<ul>
<li>No production order follows from this package. Production starts only after LuxuryCon's engineer signs the reviewed design and the prototype test reports.</li>
<li>Do not substitute parts, ratings, insulation distances or terminal types without written approval. Where this package says "Quote", give the price, stock and lead time you can confirm.</li>
<li>Ratings are design targets. If your analysis shows a rating cannot be met, say so and propose the rating you can guarantee.</li>
<li>The LC-C60 shares board B circuit, firmware and board C with the LC-C24: quote both together where possible.</li>
<li>All CAD data, firmware and documents made for this project belong to LuxuryCon. Keep them confidential.</li></ul>'''
    return page("What we ask from the manufacturer", scope + "<h2>Rules for this work</h2>" + rules, "2")


def benchmark():
    intro = '''<p>The owner's second reference is a 60-I/O compact PLC: S7-200 SMART CPU SR60 (36 digital inputs, 24 relay outputs, AC supply) and its 24 V DC transistor
sister ST60. We read the owner's photos of an SR60 (label PHOTO) and the maker's system manual (RE-07, RE-09) and set the LC-C60 targets against it.
The LC-C60 is our own design: different housing, terminals, firmware and programming software. It does the same job in a larger pump house or a fountain with many
valves, plus what fountains need: DMX lighting, Art-Net / sACN, stored shows and programming from AquaFlow.</p>'''
    t = table(["Topic", "Benchmark SR60 / ST60", "LC-C60 target (PROPOSED)"], [list(r) for r in C.BENCH], "small")
    return page("The benchmark: what a 60-I/O compact PLC can do", intro + t, "3")


def product():
    v = table(["Variant", "Description", "Supply", "Outputs", "Sensor supply", "Compares with"],
              [[x["code"], x["name"], x["supply"], x["dq"], x["sensor"], x["benchmark"]] for x in C.VARIANTS], "small")
    s = table(["Item", "LC-C60 specification (PROPOSED unless labelled)"], [list(r) for r in C.SPEC], "small spec")
    return page("LC-C60 product definition and specification", v + s, "4")


def architecture():
    iso = table(["Barrier", "Between", "Type (PROPOSED)", "Made by"], [
        ["Mains / SELV (C60R)", "X10 L1 N PE and 24 V side", "Reinforced", f"PS1 {P['psu']} (certified module) + 6 mm PCB distance + slot"],
        ["Relay coil / contact (C60R)", "Relay contacts 1L-6L and logic", "Reinforced, 8 mm", "Finder 34.51 (6 kV / 8 mm, READ RE-08) + slot under the relay row"],
        ["Between relay commons", "1L-6L", "Basic, 3 mm + slot", "PCB layout"],
        ["DI groups", "1M, 2M, 3M, 4M, 5M and logic M", "Basic, 2500 Vrms component rating", "ISO1212 x 18 (READ RE-09)"],
        ["DQ field side (C60T)", "1L+ / 2L+ / 3L+ / M and logic", "Functional / basic, 4 mm target", "ISO7741 x2, ISO7710F"],
        ["RS-485, DMX", "Port and logic", "Basic, 5000 Vrms component rating", "ISOW1412 class (READ RE-08)"],
        ["Ethernet", "RJ45 and logic", "1.5 kV functional", "Magnetics in the RJ45"],
        ["Analog inputs", "AI0 / AI1", "Not isolated (AIM = M)", "-"]], "small")
    safety = '''<ul class="note">
<li><b>OUT_EN</b> = window watchdog output AND processor RUN_OK (as LC-C24, CSC-04). OUT_EN low switches all outputs off in hardware: the relay coil supply
24V_RLY (C60R, Q1/Q2) and the shift-register OE, or EN_F of the field drivers (C60T, ISO7710F default low).</li>
<li>Outputs are off in STOP, during program download and before the program is armed. Default state after power-on: all off.</li>
<li>The LC-C60 is <b>not</b> a safety PLC. Emergency stop, guard and pump dry-run safety go through a certified safety relay that cuts the load supply outside the controller (DWG-C60-02).</li>
<li>No Linux processor: the STM32H563 runs the scan, the show player and the network stack on a real-time scheduler.</li>
<li>One firmware image for LC-C24 and LC-C60: a board-ID resistor on J60 tells the variant.</li></ul>'''
    body = f'<div class="cols"><div>{img("03_PCB_Design/Schematics_LC-C60/CSC60-01_LC-C60R.svg", "CSC60-01 block diagram (full size in section 9)", "half")}' \
           f'<h2>Safety principle</h2>{safety}</div><div><h2>Isolation barriers</h2>{iso}<h2>Boards</h2>' + \
           table(["Board", "Size", "Layers", "Content"], [[f"{k}: {b['name']}", f"{b['size'][0]:g} x {b['size'][1]:g} mm", b["layers"], b["content"]] for k, b in C.BOARDS.items()], "small") + \
           "</div></div>"
    return page("Architecture, isolation and safety principle", body, "5")


def mechanical():
    H = C.HOUSING
    data = table(["Item", "Value"], [["Size (W x H x D)", f"{H['width']:g} x {H['height']:g} x {H['depth']:g} mm"], ["Material", H["material"]], ["Why plastic", H["why_plastic"]],
                                     ["Rail", H["rail"]], ["Protection", H["ip"]], ["Mounting", H["mounting"]], ["Ambient", H["ambient"]], ["Altitude", H["altitude"]]], "small spec")
    p1 = page("Mechanical design and 3D model", f'''<div class="grid2">{img(R + "22_c60_front_R_T.png", "Render 22: LC-C60R and LC-C60T front (concept)", "cell")}
{img(R + "23_c60_exploded.png", "Render 23: exploded - housing, board B60 (CPU), board A (I/O and power), terminal flaps", "cell")}</div>{data}''', "6")
    p2 = page("Mechanical design: drawing and boards", f'''<div class="cols"><div>{img("04_Mechanical_Engineering/Drawings_LC-C60/DWG-C60-01_outline.svg", "DWG-C60-01 outline and mounting (PROPOSED)", "sch")}</div>
<div style="flex:0.55">{img(R + "25_c60_boards_rear.png", "Render 25: boards from the rear (PS1, 24 relays)", "col")}{img(R + "24_c24_c60_family.png", "Render 24: LC-C24R, LC-C60R and LC-PLC modules", "col")}</div></div>''', "6")
    return p1 + p2


def terminals():
    rows = []
    for k, t in C.TERMINALS.items():
        pins = " · ".join(t["R"])
        if "T" in t and t["T"] != t["R"]:
            pins = "C60R: " + pins + "<br/>C60T: " + " · ".join(t["T"])
        rows.append([k, t["use"], f"{t['pitch']:g} mm, {len(t['R'])} poles" + (", 2 levels" if t.get("levels", 1) > 1 else ""), "<span>" + pins + "</span>"])
    t = table(["Plug", "Use", "Type", "Pins (left to right)"], rows, "small")
    fr = table(["Front part", "Function"], [list(r) for r in C.FRONT], "small")
    note = '<p class="note">5.08 mm plugs (300 V class) carry mains and relay contacts. 3.5 mm plugs (160 V class, RE-08) carry SELV only: inputs, analog, ports.</p>'
    p1 = page("Terminals", t + note + fr, "7")
    p2 = page("Example wiring: fountain pump house with 24 valves", img("04_Mechanical_Engineering/Drawings_LC-C60/DWG-C60-02_wiring_example.svg",
                                                                        "DWG-C60-02: terminal assignment and an example wiring with the external safety relay (PROPOSED)", "sch"), "7")
    return p1 + p2


def power():
    rows = [["Board B60 (CPU, switch, 66 LEDs)", f"{P['cpu_board']:.1f}"], ["I/O logic (18 isolators, drivers, analog)", f"{P['io_logic']:.1f}"],
            ["Ports (2 isolated transceivers)", f"{P['ports']:.1f}"], ["Relay coils 24 x 0.17 W (C60R)", f"{P['relay_coils']:.1f}"],
            ["Sensor supply 24 V x 0.4 A", f"{P['sensor_out']:.1f}"], ["24V_SYS to expansion modules (C60R, 0.5 A)", f"{P['bus_budget_R']:.1f}"],
            ["<b>Total on PS1 (C60R)</b>", f"<b>{C.psu_load_R():.1f}</b>"]]
    t1 = table(["Load on the 24 V rail (CALC)", "W"], rows, "small")
    t2 = table(["Heat inside the housing (CALC)", "C60R", "C60T"], [["Input circuits 36 x 24 V x 2.3 mA", f"{P['di_field']:.1f} W", f"{P['di_field']:.1f} W"],
                                                                    ["Total loss at full load", f"{C.loss_R():.1f} W", f"{C.loss_T():.1f} W"],
                                                                    ["Plastic limit used (5 x 4.3 W, RE-04)", f"{C.LIMIT:.1f} W", f"{C.LIMIT:.1f} W"]], "small")
    txt = f'''<ul class="note">
<li>PS1 {P['psu']}: {P['psu_rating']:g} W, {P['psu_60C']:g} W at 60 degC (75 %), 50 % at 70 degC; {P['psu_size'][0]:g} x {P['psu_size'][1]:g} x {P['psu_size'][2]:g} mm (READ, RE-09).
The IRM-45-24 has the same case but only about 34 W at 60 degC, so the IRM-60-24 is chosen for 1 USD more (EXTRACT, RE-09).</li>
<li>C60R load {C.psu_load_R():.1f} W is below {P['psu_60C']:g} W, so the C60R can feed 0.5 A on 24V_SYS to expansion modules (eFuse U2, ILIM 0.6 A). More: add an LC-PS module.</li>
<li>Efficiency: 90 % is READ at 230 V AC only; no figure at 115 V AC (RE-09). The budget keeps {P['psu_eff']:.0%} as worst case (ASSUMPTION).</li>
<li>Relay contacts: 24 x 2 A with 20 mOhm (ASSUMPTION) = 1.9 W. Finder gives 0.5 W per relay at 6 A including the coil (READ, RE-09); scaled to 2 A this is less, so 1.9 W is on the safe side.</li>
<li><b>The C60R loss of {C.loss_R():.1f} W is just below the {C.LIMIT:.1f} W limit.</b> The C60 housing therefore gets ventilation slots top and bottom (as the SR60 class,
which dissipates 25 W, RE-07), and thermal test T-08 runs first in EVT.</li>
<li>No fuse status for the IRM-60 could be confirmed (RE-09): F1 T 3.15 A + RV1 are always fitted. PS1 approvals are IEC 62368-1 class, not IEC 61010: the certifier must accept them (open item).</li>
<li>The SR60 also accepts 110 V DC. The IRM-60 data give no DC input range, so the C60R is specified for AC only (RE-09).</li></ul>'''
    return page("Power and thermal budget", f'<div class="cols"><div>{t1}{t2}<p class="note">Circuit: CSC60-02 (C60R) and CSC-03 (C60T) in section 9.</p></div><div>{txt}</div></div>', "8")


def schematics():
    out = []
    d6 = os.path.join(BP.ROOT, "03_PCB_Design", "Schematics_LC-C60")
    f6 = sorted(f for f in os.listdir(d6) if f.endswith(".svg"))
    d4 = os.path.join(BP.ROOT, "03_PCB_Design", "Schematics_LC-C24")
    f4 = sorted(f for f in os.listdir(d4) if f.endswith(".svg"))
    items = [(sh.no, "c60", sh) for sh in C6S.SHEETS] + [(sh.no, "c24", sh) for sh in CS.SHEETS if f"CSC-{sh.no:02d}" in C6S.SHARED]
    for no, kind, sh in sorted(items, key=lambda x: x[0]):
        if kind == "c60":
            f = next(x for x in f6 if x.startswith(f"CSC60-{no:02d}_"))
            path, label = f"03_PCB_Design/Schematics_LC-C60/{f}", f"CSC60-{no:02d}"
        else:
            f = next(x for x in f4 if x.startswith(f"CSC-{no:02d}_"))
            path, label = f"03_PCB_Design/Schematics_LC-C24/{f}", f"CSC-{no:02d} (shared with LC-C24)"
        out.append(page(f"{label}  {sh.title}", img(path, f"{sh.module} · references {sh.refs} · PROPOSED functional schematic, not a pin-level netlist", "sch"), "9"))
    return "".join(out)


def placement():
    out = []
    for path, cap in (("Placement_LC-C60/PCB-C60R-A", "Board A, C60R: AC supply, 24 relays"), ("Placement_LC-C60/PCB-C60T-A", "Board A, C60T: 24 V DC input, transistor outputs"),
                      ("Placement_LC-C60/PCB-C60-B60", "Board B60: CPU board (both variants, CPU circuit as LC-C24 board B)"),
                      ("Placement_LC-C24/PCB-C24-C", "Board C: LC-BUS board (identical to LC-C24)")):
        code = path.split("/")[1]
        out.append(page(f"Placement plan {code}", img(f"03_PCB_Design/{path}_placement.svg", cap + " - PROPOSED placement, not a layout", "sch"), "10"))
    return "".join(out)


def boms():
    out = []
    for code in ("LC-C60R", "LC-C60T"):
        rows = [[r["Ref"], r["Qty"], r["Part"], r["Manufacturer"], r["Function"], r["Price / evidence"]] for r in CB.bom(code)]
        n = 20
        parts = [rows[k:k + n] for k in range(0, len(rows), n)]
        for i, part in enumerate(parts):
            out.append(page(f"Bill of materials {code} ({i + 1}/{len(parts)})", table(["Ref", "Qty", "Part", "Manufacturer", "Function", "Price / evidence"], part, "small bom") +
                            ('<p class="note">Main parts only; passives summarised. Prices: EXTRACT from Digi-Key pages read on 2026-12-16 (RE-08, RE-09) or "Quote". '
                             'Quantity prices are for reference, not an offer. CSV: 02_Hardware_Engineering/BOM/BOM-' + code + '.csv</p>' if i == len(parts) - 1 else ""), "11"))
    return "".join(out)


def programming():
    flow = table(["Step", "In AquaFlow / LC Studio", "In the LC-C60"], [
        ["1 Find", "Scan the network (LC-Link discovery) or enter the IP address", "Answers with type (C24 / C60), serial number, firmware, variant (R / T), fitted modules"],
        ["2 Pair", "Accept the device key (first use) - TLS from then on", "Secure element ATECC608C holds the device key; no default password"],
        ["3 Configure", "I/O names, filters, counters, output groups, modules in slot order", "Checks the hardware against the configuration; mismatch = STOP with a clear message"],
        ["4 Program", "Fountain logic in the show editor + Structured Text (Ladder later); compile to LC bytecode", "Two program slots: active + previous; signed package, verified before use"],
        ["5 Shows", "Compile shows (valves, pumps, VFD set-points, DMX, lights) with the beat grid", "Stores shows in flash + microSD; plays them without the PC, time-of-day schedule"],
        ["6 Run / watch", "Online view, force (with confirmation), trends, event log", "RUN/STOP switch has the last word; force is cleared on STOP"]], "small")
    io = table(["LC address", "Meaning", "Standard Modbus map", "AquaFlow day one (holding registers)", "IEC name"], [list(r) for r in C.IO_MAP], "small")
    txt = '''<ul class="note">
<li><b>Day one, no new AquaFlow code:</b> AquaFlow's Modbus TCP driver reads and writes holding registers (FC03 / FC06, READ in the AquaFlow source).
The LC-C60 mirrors all values into holding registers as listed (bit images for 36 inputs and 24 outputs).</li>
<li><b>LC-Link (target):</b> AquaFlow's own protocol over TLS: program download, show transfer, online view, firmware update, all signed.</li>
<li><b>Same runtime as the LC-C24:</b> cyclic task 10 ms, fast task 1 ms, event tasks; one firmware image for both products.</li>
<li><b>Show player:</b> AquaFlow shows play in the controller; Art-Net / sACN in; DMX out on X21.</li></ul>'''
    p1 = page("Programming with AquaFlow / LC Studio", f'<div class="cols"><div>{flow}{txt}</div><div style="flex:0.75">' +
              img(R + "24_c24_c60_family.png", "Render 24: LC-C24R, LC-C60R and LC-PLC modules on one rail", "col") + "</div></div>", "12")
    p2 = page("Address map: LC-C60 for AquaFlow and other masters", io, "12")
    return p1 + p2


def firmware():
    split = table(["Part", "Made by", "Content"], [
        ["Bootloader", "Manufacturer (to our specification)", "Secure boot: checks the firmware signature; A/B images; recovery from microSD or USB-C (same as LC-C24)"],
        ["Board support package", "Manufacturer", "LC-C24 BSP + board-A drivers: 2 x TCA9555, 3 x 74HC595 (C60R) / 5 x TPS274C65 (C60T), 5 x TLC5925 LED drivers, board ID"],
        ["Production-test firmware", "Manufacturer", "Runs the end-of-line board test with the fixture; writes the MAC address and variant. No LuxuryCon firmware, keys or serial numbers: those are loaded in Ethiopia (LCP-MFG-001)"],
        ["Runtime, LC-Link, show player, web page", "LuxuryCon", "Uses the BSP. Source stays with LuxuryCon"],
        ["AquaFlow / LC Studio", "LuxuryCon", "Programming and show software on the PC"]], "small")
    eol = table(["End-of-line test (every unit)", "Pass criterion (PROPOSED)"], [
        ["Hipot per barrier (section 5)", "No breakdown at the test voltage set in phase B"], ["Supply range", "Starts and runs at min / max input voltage"],
        ["Every DI, all 5 groups", "ON at 15 V, OFF at 5 V"], ["Every relay / DQ (24)", "Switches its load; OUT_EN off opens all outputs"],
        ["AI0 / AI1", "0 / 5 / 10 V and 4 / 12 / 20 mA within 0.5 %"], ["Ethernet P1 / P2, RS-485, DMX, CAN FD, USB-C, microSD", "Loop-back passes"],
        ["Watchdog", "Stopped scan opens all outputs in < 100 ms"], ["66 LEDs", "Camera check of the LED pattern"], ["Labels", "Board ID and MAC label match the test record (serial number and keys added in Ethiopia)"]], "small")
    return page("Firmware split and production test", split + eol, "13")


def tests():
    rows = [["T-01", "Insulation", "Hipot and creepage check for every barrier in section 5", "Values from the insulation review (phase B)"],
            ["T-02", "Digital inputs", "Thresholds type 1/3, all 5 groups sink and source, filter, counters 200 kHz single phase / 100 kHz A/B", "Count error 0 over 10^6 pulses"],
            ["T-03", "Relay outputs (C60R)", "2 A resistive and inductive loads on all 24 at once, 8 A per common, 1 Hz; relay temperature at 1.6 mm spacing", "Contact, coil and terminal temperature within ratings"],
            ["T-04", "Transistor outputs (C60T)", "0.5 A all-on at 60 degC, short circuit, inductive turn-off, 100 kHz pulse train on Q0.0-Q0.3", "No damage; diagnostics report the fault"],
            ["T-05", "Analog inputs", "Accuracy, noise, wire break (4-20 mA), overvoltage 30 V", "Within 0.5 % of full scale at 25 degC"],
            ["T-06", "Ports", "RS-485 500 kbit/s, DMX512 + RDM, Ethernet line wiring, CAN FD with 8 modules", "No frame loss in 24 h"],
            ["T-07", "OUT_EN / watchdog", "Stop the scan, cut power, pull the bus cable", "All outputs off within the set time"],
            ["T-08", "Thermal (first test)", "Full load at 60 degC horizontal and 50 degC vertical, with and without vent slots; PS1 case temperature", "All parts within derated limits; loss vs CALC in section 8"],
            ["T-09", "Supply", "C60R: 85-264 V AC, dips and interruptions, inrush; C60T: 19.2-28.8 V, reverse polarity", "No reset in permitted dips; clean power-fail save"],
            ["T-10", "EMC pre-scan", "ESD, burst, surge, conducted / radiated RF to IEC 61131-2 / IEC 61000-6-2 levels; emissions IEC 61000-6-4", "Pass with margin before the lab test"],
            ["T-11", "RTC backup", "Measure VBAT current and backup time with the chosen part", ">= 7 days (target)"],
            ["T-12", "AquaFlow", "Connect from AquaFlow by Modbus TCP and LC-Link; run a show with 24 valves and DMX; scan time", "10 ms scan with 50 % reserve"]]
    return page("Prototype verification plan", table(["ID", "Area", "Test", "Pass criterion (PROPOSED)"], rows, "small") +
                '<p class="note">Nothing in this package is TESTED. Results go into test reports with raw data (phase D).</p>', "14")


def compliance():
    rows = [["Product safety", "IEC 61010-2-201 (control equipment) / IEC 61131-2", "TBD - insulation review in phase B"],
            ["EMC", "IEC 61000-6-2 / 6-4 (industrial), IEC 61131-2 levels", "TBD"],
            ["Market", "CE first; UL / cULus later", "TBD"], ["Materials", "RoHS, REACH; UL 94 V-0 housing", "PROPOSED"]]
    open_items = '''<ol class="note">
<li>Relay spacing: Finder recommends >= 5 mm between 34.51 relays (READ, RE-09); 24 relays in one row on 171 mm leave 1.6 mm. Ask Finder for the rule at 2 A; T-03 / T-08 decide.</li>
<li>PS1 IRM-60-24: efficiency at 115 V AC, fuse requirement (installation manual not found) and acceptance of its approvals in a 61010-2-201 product (RE-09).</li>
<li>ISO1212DBQR stock: 0 at Digi-Key on 2026-12-16; ISO1211 x 36 is the fallback with a different footprint.</li>
<li>C60T drivers: TPS274C65 x 5 kept (stock); VNI8200XP x 3 matches 3 groups of 8 but was not orderable on 2026-12-16 (RE-09).</li>
<li>Thermal margin C60R: vent slot pattern and housing airflow to be designed with the mould maker.</li>
<li>Counter pin plan for 6 fast inputs: confirm timers in CubeMX (as LC-C24).</li>
<li>RTC backup part, Ethernet switch second source, plug brand: as LCP-DP-002 open items.</li>
<li>Prices marked "Quote"; plug parts (Phoenix Contact class are ASSUMPTION).</li>
<li>110 V DC supply option (SR60 has it): not offered until a DC-rated module is chosen.</li></ol>'''
    risks = table(["Risk", "Mitigation"], [
        [f"C60R heat {C.loss_R():.1f} W vs {C.LIMIT:.1f} W plastic limit (CALC)", "Vent slots; thermal test first in EVT; lower 24V_SYS budget as fallback"],
        ["Relays packed closer than the maker's recommendation", "Ask Finder; measure; fallback two rows on a taller board A (housing change)"],
        ["ISO1212 / KSZ8863RLLI stock", "Order early; ISO1211 fallback footprint; LAN9303I second footprint"],
        ["TPS274C65: no PWM above 1 kHz", "Fast outputs Q0.0-Q0.3 use their own push-pull stage"],
        ["Relay life", "Finder 34.51 about 4-5 x 10^5 operations at 2 A; use C60T or contactors for fast cycling"],
        ["AI-drafted design", "Phase A review by the manufacturer and an independent engineer before layout"]], "small")
    return page("Compliance, open items and risks", f'<div class="cols"><div>{table(["Area", "Basis", "Status"], rows, "small")}<h2>Risks</h2>{risks}</div>'
                f'<div><h2>Open items</h2>{open_items}</div></div>', "15")


def files():
    rows = [["This document (PDF and HTML)", f"12_Documentation/{NAME}.pdf"],
            ["Schematics CSC60-01/02/06/07/08/11 (SVG)", "03_PCB_Design/Schematics_LC-C60/"],
            ["Shared schematics CSC-03/04/05/09/10 (SVG)", "03_PCB_Design/Schematics_LC-C24/"],
            ["PCB placement plans (SVG)", "03_PCB_Design/Placement_LC-C60/ and Placement_LC-C24/PCB-C24-C_placement.svg"],
            ["BOMs (CSV)", "02_Hardware_Engineering/BOM/BOM-LC-C60R.csv, BOM-LC-C60T.csv"],
            ["Drawings DWG-C60-01 / 02 (SVG)", "04_Mechanical_Engineering/Drawings_LC-C60/"],
            ["3D model (Blender) and family (glTF)", "04_Mechanical_Engineering/CAD/LC-C60_concept.blend, LC-C24_C60_family.glb"],
            ["Renders 21-25", "04_Mechanical_Engineering/CAD/renders/"],
            ["Benchmark and component evidence", "99_Research_Evidence/RE-07, RE-08, RE-09"],
            ["Manufacturing request (RFQ) package", "13_Manufacturing_RFQ/RFQ_LC-C60/ (and .zip)"],
            ["Generators (rebuild everything)", "tools/lcplc/: c60.py, c60_schematics.py, c60_layout.py, c60_bom.py, c60_drawings.py, blender_c60.py, build_pdf_c60.py"]]
    return page("File index", table(["Content", "Location in the LuxuryCon-PLC folder"], rows), "16")


CSS = BP.CSS.replace("LCP-DP-001 rev P1", f"{C.DOC_ID} rev {C.REV}") + "\nfigure.sch img { max-height: 152mm; }\nh1 { font-size: 14.5pt; }\n"


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    body = (cover() + control() + manufacturer() + benchmark() + product() + architecture() + mechanical() + terminals() + power()
            + schematics() + placement() + boms() + programming() + firmware() + tests() + compliance() + files())
    doc = f'<!doctype html><html lang="en"><head><meta charset="utf-8"/><title>LC-C60 design package {C.REV}</title><style>{CSS}</style></head><body>{body}</body></html>'
    hp = os.path.join(OUT_DIR, NAME + ".html")
    with open(hp, "w", encoding="utf-8") as f:
        f.write(doc)
    pdf = os.path.join(OUT_DIR, NAME + ".pdf")
    prof = os.path.join(os.environ.get("TEMP", OUT_DIR), "lcplc_edge_profile")
    subprocess.run([BP.EDGE, "--headless=new", f"--user-data-dir={prof}", "--no-pdf-header-footer", "--disable-gpu",
                    f"--print-to-pdf={pdf}", "file:///" + hp.replace("\\", "/")], check=False, timeout=300,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(hp)
    print(pdf, os.path.exists(pdf))


if __name__ == "__main__":
    main()
