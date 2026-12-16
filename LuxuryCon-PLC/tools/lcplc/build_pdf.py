"""Build the LC-PLC design package (HTML -> PDF through headless Microsoft Edge).

Reads family.py, bom.py and the generated drawings, renders and diagrams. Output:
12_Documentation/LC-PLC_Design_Package_P1.html and .pdf

Usage: python build_pdf.py            (run schematics.py, pcb_layout.py, bom.py and blender_model.py first)
"""
import html
import os
import subprocess
import sys

import bom as B
import family as F

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "12_Documentation")
NAME = f"LC-PLC_Design_Package_{F.REV}"
DOC_ID = "LCP-DP-001"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"


def rel(*p):
    return os.path.relpath(os.path.join(ROOT, *p), OUT_DIR).replace("\\", "/")


def e(s):
    return html.escape(str(s))


def table(head, rows, cls=""):
    h = "".join(f"<th>{e(x)}</th>" for x in head)
    b = "".join("<tr>" + "".join(f"<td>{x if str(x).startswith('<') else e(x)}</td>" for x in r) + "</tr>" for r in rows)
    return f'<table class="{cls}"><thead><tr>{h}</tr></thead><tbody>{b}</tbody></table>'


def page(title, body, sec=None, cls=""):
    h = f'<h1><span class="sec">{e(sec)}</span>{e(title)}</h1>' if sec else f"<h1>{e(title)}</h1>"
    return f'<section class="page {cls}">{h}{body}</section>'


def img(path, cap, cls="full"):
    return f'<figure class="{cls}"><img src="{rel(*path.split("/"))}"/><figcaption>{e(cap)}</figcaption></figure>'


# ------------------------------------------------------------------ data helpers
ME_MAX_LIMIT = 4.3   # W at 60 degC, ME MAX 35 mm (RE-04, EXTRACT/CALC)
ALU_TARGET = 6.0     # W at 60 degC, aluminium 35 mm (ASSUMPTION, to be tested)


def bus_w(m):
    """Estimated load on 24V_SYS (CALC from the module data; ASSUMPTION until measured)."""
    f = m["family"]
    if f in ("DI", "DQ"):
        return 0.8
    if f == "DR":
        return 0.8 + 0.2 * m["channels"]   # Finder 34.51 coil about 0.2 W (RE-06)
    return m["p_max"]


def sch_for(fam):
    return {"CPU": ["SCH-10"], "PS": ["SCH-11"], "DI": ["SCH-03"], "DQ": ["SCH-01", "SCH-02"], "DR": ["SCH-04"], "AI": ["SCH-05"],
            "AQ": ["SCH-06"], "TI": ["SCH-07"], "HSC": ["SCH-08"], "COM": ["SCH-09"]}[fam]


def sch_file(sid):
    d = os.path.join(ROOT, "03_PCB_Design", "Schematics")
    f = next(x for x in sorted(os.listdir(d)) if x.startswith(sid + "_") and x.endswith(".svg"))
    return "03_PCB_Design/Schematics/" + f


FAM_TITLE = {"CPU": "HEAD controller LC-CPU", "PS": "System power LC-PS", "DI": "Digital inputs LC-DI32 / LC-DI16",
             "DQ": "Digital outputs LC-DQ32 / LC-DQ16H", "DR": "Relay outputs LC-DR16 / LC-DR8", "AI": "Analog inputs LC-AI8 / LC-AI16",
             "AQ": "Analog outputs LC-AQ4 / LC-AQ8", "TI": "Temperature inputs LC-TI8 / LC-TI16", "HSC": "High-speed counters LC-HSC4 / LC-HSC8",
             "COM": "DMX512 / RDM LC-DMX4"}


def spec_rows(m):
    p = F.PLUGS[m["plug"]]
    r = [("Code", m["code"]), ("Function", m["name"]), ("Width", f"{m['width']:g} mm"), ("Channels", m["channels"] or "-"),
         ("Groups", m.get("groups") or "-"), ("Front plug", f"{m['plug']}: {p['name']} ({p['rated_A']:g} A, {p['rated_V']} V)")]
    if m.get("i_ch") and m["family"] in ("DQ", "DR"):
        r.append(("Current", f"{m['i_ch']:g} A per channel, {m.get('i_group', 0):g} A per group, {m.get('i_module', 0):g} A per module"))
    r += [("Isolation", m["isolation"]), ("Power loss", f"{m['p_typ']:g} W typical, {m['p_max']:g} W maximum (CALC)"),
          ("24V_SYS load", f"{bus_w(m):.1f} W (CALC)"), ("Status LEDs", m["led"]), ("Description", m["summary"]), ("Status", m["status"])]
    return r


# ------------------------------------------------------------------ sections
def cover():
    return f'''<section class="page cover">
<div class="brand">LuxuryCon · LC-PLC</div>
<h1 class="title">LC-PLC modular controller<br/>Design package for quotation and engineering partnership</h1>
<p class="sub">HEAD controller and 16 I/O module types · 32-channel digital I/O as the primary configuration · 3D model, circuits, PCB placement plans, BOMs</p>
<img class="hero" src="{rel('04_Mechanical_Engineering', 'CAD', 'renders', '01_rack_hero.png')}"/>
<div class="stamp"><b>STATUS: PROPOSED — revision {F.REV}, {F.DATE}.</b> This is a concept and functional design for review, quotation and
detailed engineering. It is <b>not</b> a production release: there are no Gerber files, no tested prototype and no certification.
Every value is a proposal until a qualified electronics engineer has reviewed it and prototypes have passed the tests in section 10.</div>
<table class="meta"><tr><td>Document ID</td><td>{DOC_ID}</td><td>Version</td><td>{F.REV}</td><td>Date</td><td>{F.DATE}</td></tr>
<tr><td>Responsible role</td><td>Chief industrial automation architect (LuxuryCon)</td><td>Approves</td><td>Project owner</td><td>Status</td><td>PROPOSED</td></tr>
<tr><td>Requirements</td><td colspan="5">HW-100 to HW-120, SYS-004, SYS-007, EL-005, MEC-001/002 (Requirements_Register.xlsx)</td></tr>
<tr><td>Related</td><td colspan="5">RE-01 to RE-06 research notes, Decision_Log D-001 to D-019, Hardware_Architecture.md, First_Prototype_Scope.md</td></tr></table>
</section>'''


def contents():
    items = ["1  Document control and how to use this package", "2  What we ask from the manufacturer", "3  Siemens benchmark and LC-PLC targets",
             "4  Product family and feasibility of the requested modules", "5  The 32-channel modules: design decisions", "6  System architecture, backplane and safety principle",
             "7  Mechanical design and 3D model", "8  Power and thermal budget", "9  Module chapters: specification, circuit, PCB placement, BOM",
             "10 Prototype verification plan", "11 Compliance, open items and risks", "12 File index"]
    rev = table(["Rev", "Date", "Change", "By"], [[F.REV, F.DATE, "First issue: family of 17 modules, 11 schematic sheets, 17 placement plans, 17 BOMs, 3D model", "Architect (AI-assisted draft, not yet reviewed)"], [F.REV + "a", "2026-12-16", "LC-DI32 / DI16 corrected: ISO1228 needs a field supply (AVCC) - each group now has L+ and M on P40 (RE-08); ISO1228 stock and price risk added", "Architect (AI-assisted, not yet reviewed)"]])
    labels = table(["Label", "Meaning"], [["VERIFIED / READ", "Read in a reliable source (maker data sheet or product page)"], ["EXTRACT", "From a search extract or third-party page; confirm before relying on it"],
                                          ["CALC", "Calculated by us from stated inputs"], ["PROPOSED", "Our design intent; needs engineering review"],
                                          ["ASSUMPTION", "Not checked; must be confirmed"], ["TBD", "Decision needed"], ["TESTED", "Shown on real hardware. Nothing in this package is TESTED yet"]])
    body = f'''<div class="cols"><div><h2>Contents</h2><ol class="toc">{"".join(f"<li>{e(i)}</li>" for i in items)}</ol></div>
<div><h2>Revision history</h2>{rev}<h2>Evidence and status labels</h2>{labels}
<p class="warn">AI-generated designs are proposals until reviewed and validated by qualified engineers. Production of safety-relevant hardware must never be authorised on the basis of this package alone. The LC-PLC is <b>not</b> a safety PLC: emergency stop and other safety functions are wired through a certified safety relay outside the controller.</p></div></div>'''
    return page("Document control", body, "1")


def manufacturer():
    scope = table(["Phase", "Work by the manufacturer / design partner", "Deliverable to LuxuryCon"], [
        ["A. Review", "Review this package. Return a list of questions, errors and proposed changes, with cost and lead-time impact.", "Written review, quotation for B-D"],
        ["B. Detailed design", "Schematic capture in CAD from SCH-01 to SCH-11 (pin-level), component selection with second sources, PCB layout from the placement plans, DFM/DFT, insulation coordination with a named standard.",
         "Native CAD files (owned by LuxuryCon), PDF schematics, Gerber/ODB++, drill, pick-and-place, assembly drawings, BOM with approved vendor list"],
        ["C. Prototypes", "Build EVT prototypes: LC-CPU, LC-DI32, LC-DQ32, LC-DR16, LC-AI8 first (quantities in the request letter). Housing: Phoenix Contact ME MAX for EVT; aluminium only after D-017.",
         "Assembled, programmed boards with test firmware; first-article inspection report"],
        ["D. Tests", "Tests of section 10: insulation (hipot) per barrier, thermal at 60 degC in horizontal and vertical mounting, short circuit and inductive load, EMC pre-scan to IEC 61131-2 / IEC 61000-6-2 levels.",
         "Test reports with raw data, photos and equipment list"],
        ["E. Series (later)", "Extrusion die, covers, test fixtures, production test software, conformal coating. Only after a written release by LuxuryCon.", "Quotation per 100 / 500 / 1,000 units"]])
    rules = '''<ul>
<li>No production order follows from this package. Production starts only after LuxuryCon's engineer signs the reviewed design and the prototype test reports.</li>
<li>Do not substitute parts, ratings, insulation distances or plug types without written approval. Where this package says "Quote", give the price and the stock you can confirm.</li>
<li>Ratings in this package are design targets. If your analysis shows a rating cannot be met, say so and propose the rating you can guarantee.</li>
<li>All CAD data, firmware and documents made for this project belong to LuxuryCon. Keep them confidential.</li>
<li>Boards are assembled and tested in China; the products are completed, programmed and tested in Ethiopia (D-016). Quote boards tested to the agreed test plan.</li></ul>'''
    return page("What we ask from the manufacturer", scope + "<h2>Rules for this work</h2>" + rules, "2")


def siemens():
    cmp_rows = [
        ["Digital output, 32 ch", "S7-1500 DQ 32x24VDC/0.5A HF: 0.5 A/ch, 4 A per group of 8, 16 A per module; 35 mm (READ)", "LC-DQ32: 1 A/ch, 6 A per group, 24 A per module, any mounting direction (PROPOSED, needs thermal test)"],
        ["Output diagnostics", "Per channel on S7-1500 HF; per module on ET 200SP ST; none on the new S7-1200 G2 DQ16, which has no short-circuit protection (READ)", "Per channel: short, open load, current reading on every output"],
        ["Inductive switching", "0.5 Hz with inductive loads (DC-13) on S7-1500 DQ modules (READ)", "Rated freewheel path per channel, 5 operations per second for solenoid valves (HW-028)"],
        ["Temperature and mounting", "Plastic housing; S7-1500 60 degC horizontal, 40 degC vertical (READ)", "Aluminium body as heat sink; 60 degC in any direction (target, ASSUMPTION until tested)"],
        ["Relay output", "S7-1200 G2 16-relay module full rating only to 40 degC (READ)", "LC-DR16: 6 A single, 2 A all-on at 60 degC (PROPOSED)"],
        ["Lighting protocols", "No native DMX, Art-Net or sACN; DMX through an application example (EXTRACT)", "Native DMX512/RDM ports, Art-Net and sACN in the HEAD"],
        ["Software", "STEP 7 Professional about GBP 2,079 per seat; OPC UA runtime licence extra (EXTRACT/READ)", "Free engineering tool (AquaFlow Engineering Studio), open runtime"],
        ["Price", "One S7-1500 DQ32 HF about GBP 481 at RS UK, EUR 440-540 elsewhere (EXTRACT, 2026-12-16)", "Target clearly lower per channel; not yet costed (needs quotes)"]]
    hard = table(["Where Siemens is hard to beat", "Consequence for LC-PLC"], [
        ["Certifications (CE, cULus, FM, ATEX, marine)", "Start with CE; UL later. Budget for a test lab."],
        ["Safety Integrated (F-CPUs, PROFIsafe, F-modules)", "Not in scope. LC-PLC is not a safety PLC; safety relay outside."],
        ["Ecosystem and service, density (ET 200SP 16 ch in 15 mm)", "Interoperate through Modbus TCP / OPC UA; accept lower density for higher current."],
        ["Lifecycle track record", "Publish a lifecycle policy; choose parts with long-life programmes (ST, TI)."]])
    body = table(["Topic", "Siemens (evidence RE-05)", "LC-PLC target"], cmp_rows) + "<h2>Honest limits</h2>" + hard + \
        '<p class="note">Sources: RE-05_siemens_benchmark.md with Siemens manuals and data sheets read on 2026-12-16. Siemens product names are used only for comparison.</p>'
    return page("Siemens benchmark and LC-PLC targets", body, "3")


def family_page():
    rows = []
    for m in F.MODULES:
        cur = f"{m['i_ch']:g} A / {m.get('i_group', 0):g} A / {m.get('i_module', 0):g} A" if m["family"] in ("DQ", "DR") else "-"
        rows.append([m["code"], m["name"], f"{m['width']:g}", m["plug"], m["channels"] or "-", cur, f"{m['p_max']:g} W", m["status"]])
    feas = table(["Requested", "Verdict", "Change and engineering reason"], [
        ["DI 16 / DI 32", "Feasible as requested", "DI16 is the DI32 board half fitted (same PCB): no second design to maintain."],
        ["DQ transistor 32", "Feasible", "1 A/ch needs the aluminium housing (about 4.4 W). In the plastic prototype housing the rating is 0.5 A/ch, 16 A per module."],
        ["DQ transistor 16", "Changed", "Offered as DQ16H with 2 A/ch in 4 groups of 4. A 16 x 0.5 A module would only duplicate half of DQ32; the 2 A version drives 40 W valves that DQ32 cannot."],
        ["Relay 8 / 16", "Feasible, with rating limit", "DR16: 6 A on one contact, 2 A each with all 16 on (16 relays heat the 35 mm housing). 250 V needs the 5.08 mm P24H plug; 3.5 mm plugs are rated 160 V."],
        ["AI 8 / 16", "Feasible", "AI16 shares one transmitter supply with current limit (no room for 16 separate supplies)."],
        ["AQ 4 / 8", "Feasible", "AQ8 = 2 x DAC8775, about 2.5 W; isolated 12 V supply needed (SN6505B)."],
        ["Temperature 8 / 16", "Feasible, with isolation limit", "One isolated area per module. Isolating each of 16 thermocouples would need 16 converters and supplies (about USD 419 in chips, RE-06): not feasible in 35 mm."],
        ["HSC 4 / 8", "Feasible", "HSC8: 24 V A/B only, 1 output per channel, two counter MCUs (timer count to be confirmed)."],
        ["Added: LC-DMX4, LC-PS", "Added", "DMX4 for fountain lighting; LC-PS to feed 24V_SYS beyond one bus segment (SYS-004: 40 modules)."]])
    return page("Product family", table(["Code", "Module", "Width mm", "Plug", "Ch", "I ch / group / module", "Max loss", "Status"], rows, "small"), "4") + page("Feasibility of the requested module set", feas, "4")


def dense_page():
    rows = [
        ["Circuit", "4 x ISO1228 (8 ch each), sink inputs, SPI daisy chain", "8 x TPS274C65 (4 ch each), SPI, current sense; 8 x TPS272C45 on DQ16H"],
        ["Isolation", "Inside ISO1228, 3 kVrms basic; group to group and group to bus. Field side fed from the group L+ (AVCC, RE-08)", "ISO7721 + ISO7710F between bus MCU and field MCU; 4 mm creepage target across the gap"],
        ["Grouping", "4 groups of 8, own L+ and M each (1L+/1M-4L+/4M)", "4 groups of 8, one L+ and one M pole per group"],
        ["Power distribution", "Field side powered by the inputs", "Group feed 6 A on one 8 A plug pole; 70 um copper, traces >= 3 mm; field logic 5 V from L+ through a diode-OR"],
        ["Max current", "2.9 mA per input", "1 A per channel, 6 A per group, 24 A per module"],
        ["Thermal", "About 2.8 W with all inputs at 30 V", "Conduction 32 x 0.75^2 x 0.11 = 2.0 W at 24 A; freewheel about 1.5 W at 5 switchings/s; logic 1 W: about 4.5 W (CALC)"],
        ["Short circuit / overload", "Inputs current-limited; TVS per group", "Driver current limit and thermal shutdown per channel; latched off, reset by command; group supply monitored"],
        ["Connector", "P40 2 x 20, 3.5 mm: 32 inputs + 4 L+ + 4 M = 40 poles", "P40: 32 outputs + 4 L+ + 4 M = 40 poles; 6 A per group on an 8 A pole (plug derating at 60 degC to be confirmed)"],
        ["PCB density", "Low: 4 SSOP-38 + 32 MELF resistors", "High: 8 driver packages + 32 diodes in 54 x 104 mm field zone; 4 layers, thermal vias, gap pad to the aluminium wall"],
        ["Reliability", "MELF resistors take 1 kV surge; wire-break detection", "Per-channel diagnosis; outputs off on bus loss, OUT_EN low or field MCU reset (HW-029)"]]
    body = '<p>The 32-channel modules are designed as their own boards, not as two 16-channel designs side by side. The table lists the questions the owner asked for every 32-channel module.</p>' + \
        table(["Topic", "LC-DI32", "LC-DQ32"], rows)
    return page("The 32-channel modules: design decisions", body, "5")


def architecture():
    pins = table(["Pin", "Signal", "Use"], [[p[0], p[1], p[2]] for p in F.BACKPLANE["pins"]], "small")
    body = f'''<div class="cols"><div>{img("01_System_Architecture/System_Diagrams/DIA-001_System.svg", "DIA-001 system overview", "col")}
{img("01_System_Architecture/System_Diagrams/DIA-002_HEAD_Boards.svg", "DIA-002 HEAD: HEAD-CPU and HEAD-RT boards", "col")}</div>
<div><h2>LC-BUS backplane ({e(F.BACKPLANE['connector'])})</h2>{pins}
<p class="note">{e(F.BACKPLANE['note'])} Up to {F.BACKPLANE['max_modules']} modules per HEAD (SYS-004), {F.BACKPLANE['logic_current_limit']:g} A logic current per bus segment.</p>
<h2>Safety principle</h2><ul><li>HEAD-RT runs the program; Linux on HEAD-CPU cannot hold outputs on (D-001, D-002).</li>
<li>OUT_EN = window watchdog AND real-time MCU. OUT_EN low or open switches every output off in every module, in hardware.</li>
<li>Each field side starts with its outputs disabled: ISO7710F gives LOW when the bus side is unpowered.</li>
<li>Emergency stop and pump interlocks: certified safety relay and contactors outside the PLC. LC-PS only monitors them.</li></ul></div></div>'''
    return page("System architecture, backplane and safety principle", body, "6")


def mechanical():
    h = F.HOUSING
    data = table(["Item", "Value"], [["Outline", f"{h['height']:g} mm high, {h['depth']:g} mm deep (+{h['plug_depth']:g} mm plug), {h['width_single']:g} mm I/O, {h['width_double']:g} mm CPU"],
                                     ["Rail", h["rail"]], ["Body", h["body"]], ["Why metal", h["why_metal"]], ["Tooling", h["tooling"]], ["Protection", h["ip"]],
                                     ["Main PCB", f"{h['pcb_main'][0]:g} x {h['pcb_main'][1]:g} mm, {h['pcb_thickness']:g} mm, stands vertical"],
                                     ["3D files", "04_Mechanical_Engineering/CAD/LC-PLC_concept.blend (Blender 5.3), LC-PLC_rack_example.glb (glTF, rack)"]], "small")
    p1 = page("Mechanical design and 3D model", data + img("04_Mechanical_Engineering/CAD/renders/02_rack_front.png", "Example rack, front view: CPU, DI32, DQ32, DQ16H, DR16, AI8, AQ4, TI8, HSC4, DMX4.", "wide"), "7")
    p2 = page("3D model views", '<div class="grid2">' + "".join(img(f"04_Mechanical_Engineering/CAD/renders/{f}.png", c, "cell") for f, c in [
        ("03_dq32_exploded", "LC-DQ32 exploded: aluminium walls, board, cover, plug"), ("04_cpu_exploded", "LC-CPU exploded (70 mm)"),
        ("06_family_lineup", "All 17 modules"), ("07_rack_rear_bus", "Rear: DIN rail, LC-BUS connectors")]) + "</div>", "7")
    p3 = page("Main boards in 3D", img("04_Mechanical_Engineering/CAD/renders/05_boards.png", "Main boards, component side: DQ32 (8 drivers), DI32, DR16 (16 relays), AI8. Concept geometry for space checks, not a PCB layout.", "wide"), "7")
    return p1 + p2 + p3


def power():
    rows, tot = [], 0.0
    for m in F.MODULES:
        k = m["width"] / 35.0   # limits scale with width (70 mm CPU = two 35 mm bodies, ASSUMPTION)
        ok_pl = "yes" if m["p_max"] <= ME_MAX_LIMIT * k else "no"
        rows.append([m["code"], f"{m['p_typ']:g}", f"{m['p_max']:g}", ok_pl, "yes" if m["p_max"] <= ALU_TARGET * k else "no", f"{bus_w(m):.1f}"])
    rack = []
    for c in F.RACK_EXAMPLE:
        w = bus_w(F.module(c))
        tot += w
        rack.append([c, f"{w:.1f}"])
    rack.append(["Total", f"{tot:.1f} W = {tot / 24:.2f} A at 24 V (limit {F.BACKPLANE['logic_current_limit']:g} A per segment)"])
    body = f'''<div class="cols"><div>{table(["Module", "Loss typ W", "Loss max W", f"Fits ME MAX ({ME_MAX_LIMIT:g} W per 35 mm)", f"Fits aluminium ({ALU_TARGET:g} W per 35 mm)", "24V_SYS W"], rows, "small")}</div>
<div><h2>Example rack on 24V_SYS</h2>{table(["Module", "24V_SYS W"], rack, "small")}
<p class="note">Housing limits: ME MAX 35 mm about 4.3-4.5 W at 60 degC (RE-04, EXTRACT/CALC). Aluminium {ALU_TARGET:g} W is an ASSUMPTION to be proven by the thermal test in section 10.
Loss figures are CALC from data sheets. 24V_SYS load: DI/DQ logic only (field side fed from the field supply), relay coils from 24V_SYS, isolated modules fully from 24V_SYS.</p>
<p class="note">Modules marked "no" for ME MAX run in the prototype housing at reduced ratings (DQ32: 0.5 A per channel).</p></div></div>'''
    return page("Power and thermal budget", body, "8")


def module_chapters():
    out = []
    seen = []
    for m in F.MODULES:
        if m["family"] in seen:
            continue
        seen.append(m["family"])
        mods = [x for x in F.MODULES if x["family"] == m["family"]]
        specs = '<div class="cols">' + "".join(f'<div>{table(["", x["code"]], spec_rows(x), "small spec")}</div>' for x in mods) + "</div>"
        out.append(page(FAM_TITLE[m["family"]] + ": specification", specs, "9"))
        for sid in sch_for(m["family"]):
            out.append(page(f"{FAM_TITLE[m['family']]}: schematic {sid}", img(sch_file(sid), f"{sid} functional schematic (one channel shown in full; repeated channels as noted). Pin-level capture is phase B.", "sch"), "9"))
        for x in mods:
            out.append(page(f"{x['code']}: PCB placement plan", img(f"03_PCB_Design/Placement/PCB-{x['code']}_placement.svg", "Placement and zoning plan for the PCB designer. Not a layout and not Gerber data.", "sch"), "9"))
            rows = [[r["Ref"], r["Qty"], r["Part"], r["Manufacturer"], r["Function"], r["Price / evidence"]] for r in B.bom(x["code"])]
            out.append(page(f"{x['code']}: bill of materials (main parts)", table(["Ref", "Qty", "Part", "Manufacturer", "Function", "Price / evidence"], rows, "small bom")
                            + '<p class="note">Main parts only; full BOM from schematic capture. Prices only where read or extracted in RE-02/RE-06 on 2026-12-16, unit prices without tax and shipping. "Quote" = the manufacturer quotes.</p>', "9"))
    return "".join(out)


def tests():
    rows = [
        ["Insulation", "Hipot every barrier (field-bus, group-group, relay reinforced) at the values set in the insulation review", "All EVT boards", "No breakdown; leakage recorded"],
        ["Thermal", "Full rated load, 60 degC ambient chamber, horizontal and vertical mounting, 72 h; thermocouples on drivers, relays, plug", "DQ32, DQ16H, DR16, CPU", "All parts below rated temperature with margin >= 10 K"],
        ["Short circuit", "1,000 short-circuit cycles per output channel; all-channel short", "DQ32, DQ16H", "No damage; fault reported per channel (HW-025)"],
        ["Inductive load", "Real fountain valves at 5 operations/s for 24 h", "DQ32, DQ16H", "Within thermal limits; freewheel parts within ratings (HW-027/028)"],
        ["Default off", "Power-up, bus loss, OUT_EN low, field MCU reset", "All output modules", "Every output off within the specified time (HW-029)"],
        ["Inputs", "Thresholds at IEC 61131-2 limits; wire break; 1 kHz counter", "DI32", "Per HW-041 to HW-044, HW-114"],
        ["Analog", "Accuracy per range against calibrated equipment; 30 V on every pin", "AI8, AQ4, TI8", "Per HW-052/053, HW-115 to HW-117"],
        ["EMC pre-scan", "ESD, burst, surge, conducted RF on a full rack", "Rack", "No loss of function at the EL-006 levels"],
        ["Bus", "40 modules on CAN FD at the 10 ms cycle (with simulated modules)", "CPU + modules", "SYS-004, D-019"]]
    return page("Prototype verification plan", table(["Test", "Method", "Units", "Pass criterion"], rows), "10")


def compliance():
    rows = [
        ["Product standard", "IEC 61131-2 (programmable controllers, equipment requirements and tests), current edition to be bought", "TBD"],
        ["Electrical safety", "IEC 61010-2-201 (control equipment): insulation coordination, creepage and clearance at Addis Ababa altitude (above 2,000 m: SYS-008)", "TBD"],
        ["EMC", "IEC 61000-6-2 / 6-4 (industrial), levels per EL-006", "TBD"],
        ["Market", "CE marking first; UL / cULus later", "TBD"],
        ["Materials", "RoHS, REACH; UL 94 V-0 plastics", "PROPOSED"]]
    open_items = '''<ol>
<li>Owner decision D-017: aluminium series housing (quote for die, profile and covers needed).</li>
<li>Insulation coordination by a qualified engineer: creepage and clearance values for every barrier, altitude correction.</li>
<li>Confirm valve voltage, current and coil data on every site (site survey, HW-021/022 BLOCKED).</li>
<li>Thermal proof of the aluminium housing (6 W assumption) and of DQ32 at 1 A / DR16 at 2 A all-on.</li>
<li>TPS274C65 SPI daisy-chain support; driver package size; TI-16 RTD count; HSC-8 timer count; AM26C32 part choice; transformer parts.</li>
<li>Plug parts (Phoenix Contact DFMC / FKC class are ASSUMPTION) and their availability in China.</li>
<li>Prices: all parts marked "Quote"; Siemens list prices for the comparison.</li></ol>'''
    risks = table(["Risk", "Effect", "Mitigation"], [
        ["Heat in 35 mm", "Ratings must drop", "Aluminium body, gap pad, thermal test early (EVT)"],
        ["Single-source chips (TI drivers, DAC8775, LTC2983)", "Supply stop", "Second sources named in the BOM (VNI8200XP, AD5755-1, ADS124S08)"],
        ["Extrusion MOQ 500 kg - 2 t", "Cash tied in stock", "Prototypes in ME MAX; die only after pilot orders"],
        ["AI-drafted design", "Hidden errors", "Phase A review by the manufacturer and an independent engineer before layout"]])
    return page("Compliance, open items and risks", f'<div class="cols"><div>{table(["Area", "Basis", "Status"], rows)}<h2>Risks</h2>{risks}</div><div><h2>Open items</h2>{open_items}</div></div>', "11")


def files():
    rows = [["Schematics (11 sheets, SVG)", "03_PCB_Design/Schematics/"], ["PCB placement plans (17, SVG)", "03_PCB_Design/Placement/"],
            ["BOMs (17 CSV + BOM-ALL.csv)", "02_Hardware_Engineering/BOM/"], ["3D model (Blender) and rack (glTF)", "04_Mechanical_Engineering/CAD/"],
            ["Renders", "04_Mechanical_Engineering/CAD/renders/"], ["Siemens benchmark", "99_Research_Evidence/RE-05_siemens_benchmark.md"],
            ["Component evidence", "99_Research_Evidence/RE-06_module_family_components.md (and RE-01 to RE-04)"], ["Requirements, risks, roadmap", "00_Project_Management/*.xlsx"],
            ["Generators (rebuild everything)", "tools/lcplc/: family.py, schematics.py, pcb_layout.py, bom.py, blender_model.py, build_pdf.py"]]
    return page("File index", table(["Content", "Location in the LuxuryCon-PLC folder"], rows), "12")


CSS = """
@page { size: A4 landscape; margin: 11mm 12mm 13mm 12mm;
  @bottom-left { content: "LCP-DP-001 rev P1 · PROPOSED · not for production"; font: 8pt 'Segoe UI', Arial; color: #b23a2b; }
  @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 8pt 'Segoe UI', Arial; color: #445; } }
* { box-sizing: border-box; }
body { font-family: 'Segoe UI', Arial, sans-serif; color: #1d2a35; font-size: 9.6pt; margin: 0; }
.page { page-break-after: always; break-after: page; }
.page:last-child { page-break-after: auto; }
h1 { font-size: 16pt; margin: 0 0 3mm; padding-bottom: 1.5mm; border-bottom: 2px solid #12a3a8; }
h1 .sec { display: inline-block; min-width: 9mm; color: #12a3a8; }
h2 { font-size: 11pt; margin: 4mm 0 1.5mm; color: #1f4e79; }
table { border-collapse: collapse; width: 100%; margin: 1mm 0 2mm; }
th { background: #1f4e79; color: #fff; text-align: left; font-weight: 600; padding: 1.2mm 1.6mm; font-size: 8.6pt; }
td { border-bottom: 1px solid #d5dde3; padding: 1mm 1.6mm; vertical-align: top; }
tr:nth-child(even) td { background: #f4f7f9; }
table.small td, table.small th { font-size: 8pt; padding: 0.7mm 1.3mm; }
table.spec td:first-child { width: 26mm; font-weight: 600; }
table.bom td:nth-child(2) { text-align: right; }
.cols { display: flex; gap: 6mm; } .cols > div { flex: 1; min-width: 0; }
figure { margin: 0; } figure img { width: 100%; display: block; } figcaption { font-size: 8pt; color: #555; margin-top: 1mm; }
figure.sch img { max-height: 165mm; object-fit: contain; border: 1px solid #ccd; }
figure.wide img { max-height: 98mm; object-fit: contain; }
figure.half img { max-height: 80mm; object-fit: contain; }
figure.col img { max-height: 82mm; object-fit: contain; border: 1px solid #dde; margin-bottom: 1mm; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; } figure.cell img { max-height: 78mm; object-fit: contain; }
.note { font-size: 8.2pt; color: #445; } .warn { border-left: 4px solid #b23a2b; padding: 2mm 3mm; background: #fbecea; }
.cover .brand { font-size: 11pt; letter-spacing: 2px; color: #12a3a8; font-weight: 700; margin-top: 2mm; }
.cover .title { font-size: 24pt; border: 0; margin: 3mm 0 2mm; line-height: 1.15; }
.cover .sub { font-size: 11pt; color: #445; margin: 0 0 3mm; }
.cover .hero { width: 100%; height: 88mm; object-fit: cover; object-position: center 45%; border-radius: 2mm; }
.cover .stamp { border: 2px solid #b23a2b; color: #5a1d15; padding: 2.5mm 3.5mm; margin: 3mm 0; font-size: 9.2pt; }
.cover table.meta td { font-size: 8.4pt; } .cover table.meta td:nth-child(odd) { font-weight: 600; width: 26mm; }
ol.toc li { margin: 1mm 0; list-style: none; } ol.toc { padding-left: 0; font-size: 10.5pt; }
"""


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    body = cover() + contents() + manufacturer() + siemens() + family_page() + dense_page() + architecture() + mechanical() + power() + module_chapters() + tests() + compliance() + files()
    doc = f'<!doctype html><html lang="en"><head><meta charset="utf-8"/><title>LC-PLC design package {F.REV}</title><style>{CSS}</style></head><body>{body}</body></html>'
    hp = os.path.join(OUT_DIR, NAME + ".html")
    with open(hp, "w", encoding="utf-8") as f:
        f.write(doc)
    pdf = os.path.join(OUT_DIR, NAME + ".pdf")
    prof = os.path.join(os.environ.get("TEMP", OUT_DIR), "lcplc_edge_profile")
    subprocess.run([EDGE, "--headless=new", f"--user-data-dir={prof}", "--no-pdf-header-footer", "--disable-gpu",
                    f"--print-to-pdf={pdf}", "file:///" + hp.replace("\\", "/")], check=False, timeout=300,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(hp)
    print(pdf, os.path.exists(pdf))


if __name__ == "__main__":
    main()
