"""LCP-DP-002: LC-C24 compact controller design package (HTML -> PDF with Edge headless).

Usage: python build_pdf_compact.py
Run first: compact_schematics.py, compact_layout.py, compact_bom.py, compact_drawings.py (output dirs below)
and blender_compact.py (renders 11-16).  Everything in the package is PROPOSED (rev P2).
"""
import os
import subprocess

import build_pdf as BP
import release_data as RD
import compact as C
import compact_bom as CB
import compact_schematics as CS

e, table, page, img, rel = BP.e, BP.table, BP.page, BP.img, BP.rel
OUT_DIR = BP.OUT_DIR
NAME = f"LC-C24_Compact_Controller_Design_Package_{C.REV}"
R = "04_Mechanical_Engineering/CAD/renders/"


def cover():
    return f'''<section class="page cover">
<div class="brand">LuxuryCon · LC-PLC · LC-C24</div>
<h1 class="title">LC-C24 compact controller<br/>Design package for quotation and engineering partnership</h1>
<p class="sub">All-in-one DIN-rail CPU in the class of a 12-input / 8-output compact PLC · two variants: LC-C24R (100-240 V AC, relays) and LC-C24T (24 V DC, transistors) ·
programmed from AquaFlow / LC Studio · extendable with the LC-PLC I/O modules (LCP-DP-001)</p>
<img class="hero" src="{rel(*(R + '11_c24_hero.png').split('/'))}"/>
<div class="stamp"><b>STATUS: PROPOSED — revision {C.REV}, {C.DATE}.</b> Concept and functional design for review, quotation and detailed engineering.
It is <b>not</b> a production release: there are no Gerber files, no tested prototype and no certification. Every value is a proposal until a qualified
electronics engineer has reviewed it and prototypes have passed the tests in section 14.</div>
<table class="meta"><tr><td>Document ID</td><td>{C.DOC_ID}</td><td>Version</td><td>{C.REV}</td><td>Date</td><td>{C.DATE}</td></tr>
<tr><td>Responsible role</td><td>Chief industrial automation architect (LuxuryCon)</td><td>Approves</td><td>Project owner</td><td>Status</td><td>PROPOSED</td></tr>
<tr><td>Requirements</td><td colspan="5">HW-121 to HW-130 (compact controller), SYS-004, SYS-007, EL-005, MEC-001 (Requirements_Register.xlsx)</td></tr>
<tr><td>Related</td><td colspan="5">LCP-DP-001 (LC-PLC module family), RE-07 Siemens SR20 study, RE-08 component evidence, Decision_Log D-020 / D-021</td></tr></table>
</section>'''


SECTIONS = ["1  Document control", "2  What we ask from the manufacturer", "3  The benchmark: what a compact PLC of this class can do",
            "4  LC-C24 product definition and specification", "5  Architecture, isolation and safety principle", "6  Mechanical design and 3D model",
            "7  Terminals and an example wiring", "8  Power and thermal budget", "9  Schematics CSC-01 to CSC-10", "10 PCB placement plans",
            "11 Bills of materials", "12 Programming with AquaFlow / LC Studio", "13 Firmware split and production test",
            "14 Prototype verification plan", "15 Compliance, open items and risks", "16 File index"]


def control():
    rev = table(["Rev", "Date", "Change", "By"], [["P2", C.DATE, RD.CHANGES["LC-C24"], "Hardware release engineer (AI-assisted, not yet reviewed)"], ["P1", "2026-12-16", "First issue. Benchmark from RE-07; component checks from RE-08 applied before issue "
                                                  "(14 x ISO1211, KSZ8863RLLI, IRM-30 size and 60 degC derating, FRAM FM25V02A, RTC backup only as option OB-BAT, RS-485 500 kbit/s)",
                                                  "Architect (AI-assisted draft, not yet reviewed)"]], "small")
    labels = table(["Label", "Meaning"], [["READ", "Read in the maker's data sheet or product page"], ["EXTRACT", "From a distributor page or search extract; confirm before relying on it"],
                                          ["CALC", "Calculated by us from stated inputs"], ["PROPOSED", "Our design intent; needs engineering review"],
                                          ["ASSUMPTION", "Not checked; must be confirmed"], ["TBD", "Decision needed"], ["TESTED", "Shown on real hardware. Nothing in this package is TESTED yet"]])
    body = f'''<div class="cols"><div><h2>Contents</h2><ol class="toc">{"".join(f"<li>{e(i)}</li>" for i in SECTIONS)}</ol></div>
<div><h2>Revision history</h2>{rev}<h2>Evidence and status labels</h2>{labels}
<p class="warn">AI-generated designs are proposals until reviewed and validated by qualified engineers. Production of safety-relevant hardware must never be authorised on the basis
of this package alone. The LC-C24 is <b>not</b> a safety PLC: emergency stop and other safety functions are wired through a certified safety relay outside the controller.
The LC-C24 has its own mechanical design and brand; it copies no other maker's housing, firmware or software.</p></div></div>'''
    return page("Document control", body, "1")


def manufacturer():
    scope = table(["Phase", "Work by the manufacturer / design partner", "Deliverable to LuxuryCon"], [
        ["A. Review", "Review this package. Return questions, errors and proposed changes with cost and lead-time impact. Confirm the parts in section 11 or name equivalents.",
         "Written review; quotation for phases B-D"],
        ["B. Detailed design", "Pin-level schematic capture from CSC-01 to CSC-10; part selection with second sources; insulation coordination (IEC 61010-2-201 / IEC 61131-2); "
         "PCB layout of boards A (both variants), B and C from the placement plans; DFM / DFT; housing design for injection moulding from the 3D model.",
         "Native CAD files (owned by LuxuryCon), PDF schematics, Gerber / ODB++, drill, pick-and-place, assembly drawings, BOM with approved vendor list, housing CAD (STEP)"],
        ["C. Prototypes", "Build EVT prototypes: 5 x LC-C24R and 5 x LC-C24T (quantity confirmed in the request letter). Housing: 3D printed (MJF / SLS PA12) or machined.",
         "Assembled boards with bootloader and production-test firmware; first-article inspection report"],
        ["D. Tests", "Tests of section 14: hipot per barrier, thermal (first), relay and output load tests, short circuit, EMC pre-scan to IEC 61131-2 / IEC 61000-6-2 levels.",
         "Test reports with raw data, photos and equipment list"],
        ["E. Series (later)", "Injection mould, light pipes, test fixture, production test software, labels. Only after a written release by LuxuryCon.",
         "Quotation per 100 / 500 / 1,000 units of each variant"]])
    rules = '''<ul>
<li>No production order follows from this package. Production starts only after LuxuryCon's engineer signs the reviewed design and the prototype test reports.</li>
<li>Do not substitute parts, ratings, insulation distances or terminal types without written approval. Where this package says "Quote", give the price, stock and lead time you can confirm.</li>
<li>Ratings are design targets. If your analysis shows a rating cannot be met, say so and propose the rating you can guarantee.</li>
<li>Software: you deliver the board support package, bootloader and production-test firmware (section 13). LuxuryCon owns and writes the runtime and AquaFlow / LC Studio.</li>
<li>All CAD data, firmware and documents made for this project belong to LuxuryCon. Keep them confidential.</li></ul>'''
    return page("What we ask from the manufacturer", scope + "<h2>Rules for this work</h2>" + rules, "2")


def benchmark():
    intro = '''<p>The owner's reference is a common compact PLC: CPU with 12 digital inputs, 8 relay outputs and an AC supply (S7-200 SMART CPU SR20, and its 24 V DC transistor
sister ST20). We studied what this class can do from the maker's system manual and data sheets (RE-07, values READ unless marked) and set the LC-C24 targets against it.
The LC-C24 is our own design: different housing, terminals, firmware and programming software. The aim is the same job (a small machine or a fountain pump house) plus what
fountains need: DMX lighting, Art-Net / sACN, stored shows, and programming from AquaFlow.</p>'''
    t = table(["Topic", "Benchmark SR20 / ST20 (RE-07)", "LC-C24 target (PROPOSED)"], [list(r) for r in C.BENCH], "small")
    return page("The benchmark: what a compact PLC of this class can do", intro + t, "3")


def product():
    v = table(["Variant", "Description", "Supply", "Outputs", "Sensor supply", "Compares with"],
              [[x["code"], x["name"], x["supply"], x["dq"], x["sensor"], x["benchmark"]] for x in C.VARIANTS], "small")
    s = table(["Item", "LC-C24 specification (PROPOSED unless labelled)"], [list(r) for r in C.SPEC], "small spec tight")
    return page("LC-C24 product definition and specification", v + s, "4")


def architecture():
    iso = table(["Barrier", "Between", "Type (PROPOSED)", "Made by"], [
        ["Mains / SELV (C24R)", "X10 L1 N PE and 24 V side", "Reinforced", "PS1 (certified module) + 6.3 mm PCB distance + slot; use up to 2,000 m"],
        ["Relay coil / contact (C24R)", "Relay contacts 1L-3L and logic", "Reinforced, 8 mm", "Finder 34.51 (6 kV / 8 mm, READ RE-08) + slot"],
        ["DI groups", "1M group, 2M group, logic M", "Basic, 2500 Vrms component rating", "7 x ISO1212, one group per IC (READ SLLSEY7G, RE-10)"],
        ["DQ field side (C24T)", "1L+ / 2L+ / M of X13 and logic", "Functional / basic, 4 mm target", "U50 ISO7740F, U51 ISO7741, U52 ISO7721F, U58 ISO7741F"],
        ["RS-485, DMX", "Port and logic", "Basic, 5000 Vrms component rating", "ISOW1412 class (READ RE-08)"],
        ["Ethernet", "RJ45 and logic", "1.5 kV functional", "Magnetics in the RJ45"],
        ["Analog inputs", "AI0 / AI1", "Not isolated (AIM = M); withstands +/-30 V (CALC)", "-"]], "small")
    safety = '''<ul class="note">
<li><b>OUT_EN</b> = window watchdog output AND processor RUN_OK AND supply good PFAIL_N (74LVC1G11, 10 k pull-down). OUT_EN low switches all outputs off in hardware: the relay coil supply
24V_RLY (C24R) or EN_F of the field drivers (C24T, ISO7721F default low). A hung program, a power fail or a stopped watchdog therefore opens all outputs.</li>
<li>Outputs are also off in STOP, during program download and before the program is armed. Default state after power-on: all off.</li>
<li>The LC-C24 is <b>not</b> a safety PLC. Emergency stop, guard and pump dry-run safety go through a certified safety relay that cuts the load supply outside the controller (DWG-C24-02).</li>
<li>No Linux processor is used: the STM32H563 runs the scan, the show player and the network stack on a real-time scheduler.</li></ul>'''
    body = f'<div class="cols"><div>{img("03_PCB_Design/Schematics_LC-C24/CSC-01_LC-C24R.svg", "CSC-01 block diagram (full size in section 9)", "half")}' \
           f'<h2>Safety principle</h2>{safety}</div><div><h2>Isolation barriers</h2>{iso}<h2>Boards</h2>' + \
           table(["Board", "Size", "Layers", "Content"], [[f"{k}: {b['name']}", f"{b['size'][0]:g} x {b['size'][1]:g} mm", b["layers"], b["content"]] for k, b in C.BOARDS.items()], "small") + \
           "</div></div>"
    return page("Architecture, isolation and safety principle", body, "5")


def mechanical():
    H = C.HOUSING
    data = table(["Item", "Value"], [["Size (W x H x D)", f"{H['width']:g} x {H['height']:g} x {H['depth']:g} mm"], ["Material", H["material"]], ["Why plastic", H["why_plastic"]],
                                     ["Rail", H["rail"]], ["Protection", H["ip"]], ["Mounting", H["mounting"]], ["Ambient", H["ambient"]], ["Altitude", H["altitude"]]], "small spec")
    p1 = page("Mechanical design and 3D model", f'''<div class="grid2">{img(R + "12_c24_front_R_T.png", "Render 12: LC-C24R and LC-C24T front (concept)", "cell")}
{img(R + "13_c24_exploded.png", "Render 13: exploded - housing, board B (CPU), board A (I/O and power), terminal flaps", "cell")}</div>{data}''', "6")
    p2 = page("Mechanical design: drawing and side views", f'''<div class="cols"><div>{img("04_Mechanical_Engineering/Drawings_LC-C24/DWG-C24-01_outline.svg", "DWG-C24-01 outline and mounting (PROPOSED)", "sch")}</div>
<div style="flex:0.55">{img(R + "16_c24_right_side.png", "Render 16: right side with the LC-BUS connector", "col")}{img(R + "15_c24_boards_rear.png", "Render 15: boards from the rear (PS1, relays)", "col")}</div></div>''', "6")
    return p1 + p2


def terminals():
    rows = []
    for k, t in C.TERMINALS.items():
        pins = " · ".join(t["R"])
        if "T" in t and t["T"] != t["R"]:
            pins = "C24R: " + pins + "<br/>C24T: " + " · ".join(t["T"])
        rows.append([k, t["use"], f"{t['pitch']:g} mm, {len(t['R'])} poles" + (", 2 levels" if t.get("levels", 1) > 1 else ""), "<span>" + pins + "</span>"])
    t = table(["Plug", "Use", "Type", "Pins (left to right)"], rows, "small")
    fr = table(["Front part", "Function"], [list(r) for r in C.FRONT], "small")
    note = '<p class="note">5.08 mm plugs (300 V class) carry mains and relay contacts. 3.5 mm plugs (160 V class, RE-08) carry SELV only: inputs, analog, ports.</p>'
    p1 = page("Terminals", t + note + fr, "7")
    p2 = page("Example wiring: fountain pump house", img("04_Mechanical_Engineering/Drawings_LC-C24/DWG-C24-02_wiring_example.svg",
                                                          "DWG-C24-02: terminal assignment and an example fountain wiring with the external safety relay (PROPOSED)", "sch"), "7")
    return p1 + p2


def power():
    return RD.power_pages(("LC-C24R", "LC-C24T"), page, table)


def schematics():
    d = os.path.join(BP.ROOT, "03_PCB_Design", "Schematics_LC-C24")
    files = sorted(f for f in os.listdir(d) if f.endswith(".svg"))
    out = []
    for sh in CS.SHEETS:
        f = next(x for x in files if x.startswith(f"CSC-{sh.no:02d}_"))
        out.append(page(f"CSC-{sh.no:02d}  {sh.title}", img(f"03_PCB_Design/Schematics_LC-C24/{f}",
                                                            f"{sh.module} · references {sh.refs} · PROPOSED functional schematic, not a pin-level netlist", "sch"), "9"))
    return "".join(out)


def placement():
    out = []
    for code, cap in (("PCB-C24R-A", "Board A, C24R: AC supply, relays"), ("PCB-C24T-A", "Board A, C24T: 24 V DC input, transistor outputs"),
                      ("PCB-C24-B", "Board B: CPU board (both variants)"), ("PCB-C24-C", "Board C: LC-BUS board (both variants)")):
        out.append(page(f"Placement plan {code}", img(f"03_PCB_Design/Placement_LC-C24/{code}_placement.svg", cap + " - PROPOSED placement, not a layout", "sch"), "10"))
    return "".join(out)


def boms():
    out = []
    for code in ("LC-C24R", "LC-C24T"):
        rows = [[r["Ref"], r["Qty"], r["Part"], r["Manufacturer"], r["Function"], r["Price / evidence"]] for r in CB.bom(code)]
        n = 20
        parts = [rows[k:k + n] for k in range(0, len(rows), n)]
        for i, part in enumerate(parts):
            out.append(page(f"Bill of materials {code} ({i + 1}/{len(parts)})", table(["Ref", "Qty", "Part", "Manufacturer", "Function", "Price / evidence"], part, "small bom") +
                            ('<p class="note">Main parts only; passives summarised. Prices: EXTRACT from Digi-Key pages read on 2026-12-16 (RE-08) or "Quote". '
                             'Quantity prices are for reference, not an offer. CSV: 02_Hardware_Engineering/BOM/BOM-' + code + '.csv</p>' if i == len(parts) - 1 else ""), "11"))
    return "".join(out)


def programming():
    flow = table(["Step", "In AquaFlow / LC Studio", "In the LC-C24"], [
        ["1 Find", "Scan the network (LC-Link discovery) or enter the IP address", "Answers with type, serial number, firmware, variant (R / T), fitted modules"],
        ["2 Pair", "Accept the device key (first use) - TLS from then on", "Secure element ATECC608C holds the device key; no default password"],
        ["3 Configure", "I/O names, filters, counters, output groups, modules in slot order", "Checks the hardware against the configuration; mismatch = STOP with a clear message"],
        ["4 Program", "Fountain logic in the show editor + Structured Text (Ladder later); compile to LC bytecode", "Two program slots: active + previous; signed package, verified before use"],
        ["5 Shows", "Compile shows (valves, pumps, VFD set-points, DMX, lights) with the beat grid", "Stores 12 MB of shows in flash + microSD; plays them without the PC, time-of-day schedule"],
        ["6 Run / watch", "Online view, force (with confirmation), trends, event log", "RUN/STOP switch has the last word; force is cleared on STOP"]], "small")
    io = table(["LC address", "Meaning", "Standard Modbus map", "AquaFlow day one (holding registers)", "IEC name"], [list(r) for r in C.IO_MAP], "small")
    txt = '''<ul class="note">
<li><b>Day one, no new AquaFlow code:</b> AquaFlow's existing Modbus TCP driver reads and writes holding registers (FC03 / FC06, READ in the AquaFlow source).
The LC-C24 therefore mirrors all values into holding registers 40001-40099 as listed. The standard coil / discrete-input map is there for other masters (SCADA, HMI).</li>
<li><b>Modbus TCP writing is off in a new unit.</b> Only LC-Link (paired, TLS) can switch it on, with a list of allowed IP addresses. Reading is always possible (LCP-FW-REQ-01, decision DP-10).</li>
<li><b>LC-Link (target):</b> AquaFlow's own protocol over TLS: program download, show transfer, online view, firmware update, all signed.</li>
<li><b>Runtime:</b> cyclic main task 10 ms, fast task 1 ms, event tasks; bytecode interpreter in the processor's flash, scan watchdog (decision D-005).</li>
<li><b>Show player:</b> AquaFlow shows play in the controller from flash; Art-Net / sACN in for live lighting control; DMX out on X21.</li>
<li><b>Optional S7-compatible profile</b> (DB1 read / write) so that tools written for the S7 contract work: legal review TBD before release (owner: project owner with a lawyer).</li></ul>'''
    p1 = page("Programming with AquaFlow / LC Studio", f'<div class="cols"><div>{flow}{txt}</div><div style="flex:0.75">' +
              img(R + "14_c24_with_modules.png", "Render 14: LC-C24R with LC-DI32, LC-DQ32 and LC-DMX4 on LC-BUS", "col") + "</div></div>", "12")
    p2 = page("Address map: LC-C24 for AquaFlow and other masters", io, "12")
    return p1 + p2


def firmware():
    split = table(["Part", "Made by", "Content"], [
        ["Bootloader", "Manufacturer (to our specification)", "Secure boot: checks the signature of the firmware; A/B images; recovery from microSD or USB-C"],
        ["Board support package", "Manufacturer", "Drivers: Ethernet switch, QSPI, FRAM, inputs (ISO1212), relay / output drivers, AI, RS-485, DMX, CAN FD, LEDs, RTC, watchdog, power fail"],
        ["Production-test firmware", "Manufacturer", "Runs the end-of-line board test with the fixture; writes the MAC address and variant. No LuxuryCon firmware, keys or serial numbers: those are loaded in Ethiopia (LCP-MFG-001)"],
        ["Runtime, LC-Link, show player, web page", "LuxuryCon", "Uses the BSP. Source stays with LuxuryCon"],
        ["AquaFlow / LC Studio", "LuxuryCon", "Programming and show software on the PC"]], "small")
    eol = table(["End-of-line test (every unit)", "Pass criterion (PROPOSED)"], [
        ["Hipot per barrier (section 5)", "No breakdown at the test voltage set in phase B"], ["Supply range", "Starts and runs at min / max input voltage"],
        ["Every DI, both groups", "ON at 15 V, OFF at 5 V"], ["Every DQ / relay", "Switches its load; OUT_EN off opens all outputs"],
        ["AI0 / AI1", "0 / 5 / 10 V and 4 / 12 / 20 mA within 0.5 %; calibration values stored"], ["Ethernet P1 / P2, RS-485, DMX, CAN FD, USB-C, microSD", "Loop-back passes"],
        ["Watchdog", "Stopped scan opens all outputs in < 100 ms"], ["Labels", "Board ID and MAC label match the test record (serial number and keys added in Ethiopia)"]], "small")
    return page("Firmware split and production test", split + eol, "13")


def tests():
    rows = [["T-01", "Insulation", "Hipot and creepage check for every barrier in section 5", "Values from the insulation review (phase B)"],
            ["T-02", "Digital inputs", "Thresholds type 1/3 with PNP sensors, filter, 6 counters 200 kHz single phase / 3 x 100 kHz A/B", "Count error 0 over 10^6 pulses"],
            ["T-03", "Relay outputs (C24R)", "2 A resistive, AC-15 1.3 A at 230 V AC, 24 V DC valve 2 A with diode, 8 A per common, 1 Hz; temperature rise at 5 mm relay spacing", "Contact and terminal temperature within ratings"],
            ["T-04", "Transistor outputs (C24T)", "1 A / 2 A all-on up to the 6 A group limit at the rated ambient, short circuit, inductive turn-off, 100 kHz pulse train (U53 is specified by TI below 50 kHz only)", "No damage; diagnostics report the fault"],
            ["T-05", "Analog inputs", "Accuracy, noise, wire break (4-20 mA), +30 V and -30 V for 1 hour in both modes", "+/-0.5 % at 25 degC, +/-1.0 % over temperature; no damage"],
            ["T-06", "Ports", "RS-485 500 kbit/s, DMX512 + RDM, Ethernet line wiring, CAN FD with 8 modules", "No frame loss in 24 h"],
            ["T-07", "OUT_EN / watchdog", "Stop the scan, cut power, pull the bus cable, hold the processor in reset, remove 3.3 V", "All outputs off within the set time; no pulse on any output"],
            ["T-08", "Thermal", "First test. Full load in steps from 25 to 60 degC, with and without vent slots; air at PS1, processor, switch, relays", "All parts within derated limits; loss vs CALC in section 8"],
            ["T-09", "Supply", "C24R: 85-264 V AC, dips and interruptions; C24T: 19.2-28.8 V, reverse polarity", "No reset in permitted dips; measured close-out time shorter than the measured hold-up time"],
            ["T-10", "EMC pre-scan", "ESD, burst, surge, conducted / radiated RF to IEC 61131-2 / IEC 61000-6-2 levels; emissions IEC 61000-6-4", "Pass with margin before the lab test"],
            ["T-11", "RTC backup with OB-BAT", "Measure VBAT current; calculate the time from the CR2032 capacity", ">= 1 year (target)"],
            ["T-12", "AquaFlow", "Connect from AquaFlow by Modbus TCP and LC-Link; run a show with DMX; scan time", "10 ms scan with 50 % reserve"]]
    return page("Prototype verification plan", table(["ID", "Area", "Test", "Pass criterion (PROPOSED)"], rows, "small ids") +
                '<p class="note">Nothing in this package is TESTED. Results go into test reports with raw data (phase D).</p>', "14")


def compliance():
    rows = [["Product safety", "IEC 61010-2-201 (control equipment) / IEC 61131-2", "Plan in 10_Compliance/LCP-CMP-001 (Stage 5); insulation review by the certifier (owner: compliance lead)"],
            ["EMC", "IEC 61000-6-2 / 6-4 (industrial), IEC 61131-2 levels", "Plan in LCP-CMP-001; pre-scan T-10, formal test at an accredited lab (owner: compliance lead)"],
            ["Market", "CE first; UL / cULus later", "PROPOSED; UL after CE (owner: project owner)"], ["Materials", "RoHS, REACH; UL 94 V-0 housing", "PROPOSED"]]
    open_items = '''<ol class="note">
<li>PS1: confirm IEC 62368-1 / 61558 approvals are accepted in a 61010-2-201 product, (RE-08 R2).</li>
<li>Clock backup: no part on the board. Without OB-BAT the clock must be set again after a power cut (DP-15).</li>
<li>Ethernet switch KSZ8863RLLI: 33-week lead time and single source; evaluate LAN9303I as a second footprint (NOT VERIFIED).</li>
<li>Pin assignment of every signal is planned (calc/pinplan.py, calc/timers.py); open it once in CubeMX (Stage 2).</li>
<li>Housing 158 mm high (DP-14 B): new mould and front cover for the family; quote.</li>
<li>F1 breaks 200 A at 250 V AC (READ): the manual must ask for a breaker of 10 A or less upstream.</li>
<li>Housing: insulating rib between X10 and X11 and between X13 and X20. On the board the gaps are large enough; between the plug bodies they are not (calc/insulation.py).</li>
<li>Surge on a digital input: 500 V from a line to its common (calc/inputs.py). More needs slower inputs.</li>
<li>IEC distance values are taken from TI application notes (READ), not from the standards; the certifier confirms them.</li>
<li>Larger FRAM (64 KB retentive) as an option: part not yet found (RE-08).</li>
<li>Housing: injection-mould quote; light-pipe design; terminal flap hinge.</li>
<li>Prices marked "Quote"; plug parts (Phoenix Contact class are ASSUMPTION) and their availability in China.</li>
<li>S7-compatible profile: legal review before release.</li></ol>'''
    risks = table(["Risk (RE-08)", "Mitigation"], [
        ["PS1 gives less power in hot air and is stated for 2,000 m only", "Lower loads (DP-01); mains variant up to 2,000 m only (DP-02); T variants for hot or high sites"],
        ["Long lead time / single source (KSZ8863RLLI, STM32H563)", "Order early; second footprint; portable firmware HAL"],
        ["TPS274C65: no PWM above 1 kHz", "Fast outputs Q0.0-Q0.3 use their own driver, DRV8844"],
        ["ISO1212 stock (0 on 2026-12-16)", "Order early; ISO1211 is the fallback with a new placement (DP-04)"],
        [f"C24R heat {C.loss('LC-C24R'):.1f} W: full load only up to about {RD.amb('LC-C24R')} cabinet air (CALC)", "Vent slots, honest rating per variant, thermal test first (DP-01)"],
        ["Relay life", "Finder 34.51 about 4-5 x 10^5 operations at 2 A; use C24T or contactors for fast cycling"],
        ["AI-drafted design", "Phase A review by the manufacturer and an independent engineer before layout"]], "small")
    return page("Compliance, open items and risks", f'<div class="cols"><div>{table(["Area", "Basis", "Status"], rows, "small")}<h2>Risks</h2>{risks}</div>'
                f'<div><h2>Open items</h2>{open_items}</div></div>', "15")


def files():
    rows = [["This document (PDF and HTML)", f"12_Documentation/{NAME}.pdf"], ["Schematics CSC-01 to CSC-10 (SVG)", "03_PCB_Design/Schematics_LC-C24/"],
            ["PCB placement plans (4, SVG)", "03_PCB_Design/Placement_LC-C24/"], ["BOMs (CSV)", "02_Hardware_Engineering/BOM/BOM-LC-C24R.csv, BOM-LC-C24T.csv"],
            ["Drawings DWG-C24-01 / 02 (SVG)", "04_Mechanical_Engineering/Drawings_LC-C24/"],
            ["3D model (Blender) and system with modules (glTF)", "04_Mechanical_Engineering/CAD/LC-C24_concept.blend, LC-C24_with_modules.glb"],
            ["Renders 11-16", "04_Mechanical_Engineering/CAD/renders/"], ["Benchmark study", "99_Research_Evidence/RE-07_siemens_s7-200_smart_sr20.md"],
            ["Component evidence and prices", "99_Research_Evidence/RE-08_compact_controller_components.md"],
            ["Module family (expansion)", "12_Documentation/LC-PLC_Design_Package_P1.pdf (LCP-DP-001)"],
            ["Generators (rebuild everything)", "tools/lcplc/: compact.py, compact_schematics.py, compact_layout.py, compact_bom.py, compact_drawings.py, blender_compact.py, build_pdf_compact.py, release_data.py, calc/*.py"],
            ["Calculations and change log", "05_Engineering_Calcs/, 12_Documentation/P2_change_log.md, DECISIONS_PENDING.md"]]
    return page("File index", table(["Content", "Location in the LuxuryCon-PLC folder"], rows), "16")


CSS = BP.CSS.replace("LCP-DP-001 rev P1", f"{C.DOC_ID} rev {C.REV}") + "\nfigure.sch img { max-height: 152mm; }\nh1 { font-size: 14.5pt; }\ntable.ids td:first-child { white-space: nowrap; }\ntable.tight td { padding: 1px 5px; line-height: 1.22; font-size: 6.9pt; }\n"


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    body = (cover() + control() + manufacturer() + benchmark() + product() + architecture() + RD.isolator_page(page, table, "5") + mechanical() + terminals() + power()
            + schematics() + placement() + boms() + programming() + firmware() + tests() + compliance() + RD.decision_pages(page, table, "15") + files())
    doc = f'<!doctype html><html lang="en"><head><meta charset="utf-8"/><title>LC-C24 design package {C.REV}</title><style>{CSS}</style></head><body>{body}</body></html>'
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
