"""Request-for-quotation (RFQ) packages for PCB / PCBA manufacturers: LC-C24 (LCP-DP-002) and LC-C60 (LCP-DP-003).

Usage: python rfq_package.py            (run the design-package generators and build_pdf_*.py first)
Output: 07_Manufacturing_China/RFQ_LC-C24/ and RFQ_LC-C60/ with
  RFQ-LC-Cxx_Request_for_Quotation.pdf (+ .html source), PCBA_BOM_<board>.csv, MANIFEST.md,
  and RFQ_LC-Cxx_package.zip (the RFQ files + design PDF, schematics, placement plans, drawings, BOMs, 3D model).

Honesty rule (master prompt): the package contains NO Gerber files and NO routed layout. The PCB layout is part of the
quoted work, and LuxuryCon approves the vendor's Gerbers before any board is made.
"""
import csv
import os
import subprocess
import zipfile

import build_pdf as BP
import compact as C24
import compact_bom as CB24
import c60 as C60
import c60_bom as CB60

e, table, page = BP.e, BP.table, BP.page
ROOT = BP.ROOT
OUT = os.path.join(ROOT, "07_Manufacturing_China")
DATE = C24.DATE
REV = C24.REV
# Fill in before sending, then run this script again:
CONTACT = "[name, e-mail and phone of the LuxuryCon buyer - fill in before sending]"
DUE = "[date - fill in before sending]"

# Package suffixes that the MPN itself fixes (READ from the part number); everything else is chosen in layout.
PKG = {"ISO1212DBQR": "SSOP-16 (DBQ)", "STM32H563ZIT6": "LQFP-144", "FM25V02A": "SOIC-8 (confirm suffix)", "ISO7740FDBQR": "SSOP-16 (DBQ)", "ISO7721FDR": "SOIC-8 (D)", "DRV8844PWPR": "HTSSOP-28 (PWP), thermal pad",
       "DMP6110SSS-13": "SO-8", "NTF3055L108T1G": "SOT-223", "VGSOT36C": "SOT-23", "MMA02040C1001FB300": "MiniMELF 0204", "3403.0171.xx": "SMD 10.1 x 3 mm (UMT 250)", "3403.0173.xx": "SMD 10.1 x 3 mm (UMT 250)"}

PRODUCTS = {
    "LC-C24": {
        "C": C24, "CB": CB24, "doc": "LCP-DP-002", "pdf": "LC-C24_Compact_Controller_Design_Package_P2.pdf",
        "variants": ["LC-C24R", "LC-C24T"],
        "boards": [("A-R", "Board A, C24R (AC supply, 10 relays)", "LC-C24R"), ("A-T", "Board A, C24T (24 V DC, transistor outputs)", "LC-C24T"),
                   ("B", "Board B, CPU board", None), ("C", "Board C, LC-BUS board", None)],
        "dirs": ["03_PCB_Design/Schematics_LC-C24", "03_PCB_Design/Placement_LC-C24", "04_Mechanical_Engineering/Drawings_LC-C24"],
        "files": ["02_Hardware_Engineering/BOM/BOM-LC-C24R.csv", "02_Hardware_Engineering/BOM/BOM-LC-C24T.csv",
                  "04_Mechanical_Engineering/CAD/LC-C24_with_modules.glb"],
        "io": "14 DI, 10 relay or transistor outputs, 2 AI",
    },
    "LC-C60": {
        "C": C60, "CB": CB60, "doc": "LCP-DP-003", "pdf": "LC-C60_Compact_Controller_Design_Package_P2.pdf",
        "variants": ["LC-C60R", "LC-C60T"],
        "boards": [("A-R", "Board A, C60R (AC supply, 24 relays)", "LC-C60R"), ("A-T", "Board A, C60T (24 V DC, transistor outputs)", "LC-C60T"),
                   ("B60", "Board B60, CPU board", None), ("C", "Board C, LC-BUS board (same part as LC-C24)", None)],
        "dirs": ["03_PCB_Design/Schematics_LC-C60", "03_PCB_Design/Placement_LC-C60", "04_Mechanical_Engineering/Drawings_LC-C60"],
        "files": ["03_PCB_Design/Schematics_LC-C24/CSC-03_LC-C24.svg", "03_PCB_Design/Schematics_LC-C24/CSC-04_LC-C24.svg",
                  "03_PCB_Design/Schematics_LC-C24/CSC-05_LC-C24.svg", "03_PCB_Design/Schematics_LC-C24/CSC-09_LC-C24.svg",
                  "03_PCB_Design/Schematics_LC-C24/CSC-10_LC-C24.svg", "03_PCB_Design/Placement_LC-C24/PCB-C24-C_placement.svg",
                  "02_Hardware_Engineering/BOM/BOM-LC-C60R.csv", "02_Hardware_Engineering/BOM/BOM-LC-C60T.csv",
                  "04_Mechanical_Engineering/CAD/LC-C24_C60_family.glb"],
        "io": "36 DI, 24 relay or transistor outputs, 2 AI",
    },
}


def board_rows(p, key, variant):
    """PCBA BOM rows of one board, from the engineering BOM generators."""
    CB = p["CB"]
    cpu, bus, mech = CB.cpu_board(), CB24.bus_board(), CB.mech()
    if key.startswith("B"):
        return cpu
    if key == "C":
        return bus
    skip = {(r["Ref"], r["Part"]) for r in cpu + bus + mech}
    return [r for r in CB.bom(variant) if (r["Ref"], r["Part"]) not in skip]


def pcba_csv(rows, path, board):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["Board", "Designator", "Qty", "Part / MPN", "Manufacturer", "Description", "Package", "DNP", "Alternatives allowed",
                    "Price evidence (not an offer)", "Status"])
        for r in rows:
            part = r["Part"]
            generic = any(k in part.lower() for k in ("class", "various", "passives", "header", "plug", "connector", "led 0603", "melf"))
            pkg = PKG.get(part.split(" ")[0], "TBD in layout (vendor proposes; LuxuryCon approves)")
            w.writerow([board, r["Ref"], r["Qty"], part, r["Manufacturer"], r["Function"], pkg, "No",
                        "Yes, equivalent with written approval" if generic else "Only with written approval",
                        r["Price / evidence"], "PROPOSED"])
    return len(rows)


def fab_spec(p):
    C = p["C"]
    rows = []
    for k, b in C.BOARDS.items():
        L = b["layers"]
        cu = "70 um outer (relay commons, 24 V); 35 um inner" if k == "A" else "35 um outer and inner"
        imp = ("100 ohm differential (Ethernet MDI, RMII lengths), 90 ohm differential (USB), 50 ohm single-ended; coupon + report"
               if k.startswith("B") else "None required")
        rows.append([f"{k}: {b['name']}", f"{b['size'][0]:g} x {b['size'][1]:g} mm", str(L), "FR-4, Tg >= 170 degC, CTI >= 175 V (PLC III) or better", "1.6 mm +/- 10 %",
                     cu, imp])
    t = table(["Board", "Outline", "Layers", "Material", "Thickness", "Copper (finished)", "Controlled impedance"], rows, "small")
    common = table(["Item", "Requirement (PROPOSED - vendor confirms or proposes)"], [
        ["Quality class", "IPC-6012 class 2; acceptance IPC-A-600 class 2"],
        ["Surface finish", "ENIG (fine-pitch LQFP / QFN, flat pads); HASL lead-free acceptable on board C"],
        ["Solder mask / legend", "LPI green both sides, white legend; mask between fine-pitch pads where the process allows"],
        ["Minimum features", "Vendor standard: 0.10 / 0.10 mm track / space on board B, 0.15 / 0.15 mm on boards A and C; vias >= 0.25 mm finished hole"],
        ["Milled slots", "Board A: isolation slots under the relay rows and at the mains / SELV boundary as in the placement plans (width >= 1 mm, final from insulation review)"],
        ["Electrical test", "100 % netlist test (flying probe for prototypes) against the IPC-D-356 netlist"],
        ["Flammability", "UL 94 V-0 laminate; UL-recognised PCB maker; maker's UL mark and date code on the board"],
        ["Marking", "LuxuryCon part number, revision, board letter and a 2D data-matrix field for the serial number (filled in Ethiopia)"],
        ["Panel", "Vendor proposes panel with fiducials, tooling holes and break-off rails; LuxuryCon approves the panel drawing"],
        ["Stack-up", "4 layers (A): signal / GND / power + signal / signal. 6 layers (B): signal / GND / signal / power / GND / signal. "
                     "2 layers (C). Vendor returns the stack-up with impedance calculation for approval."]], "small spec")
    return t, common


def rfq_html(name, p):
    C = p["C"]
    var = ", ".join(p["variants"])
    cover = f'''<section class="page cover">
<div class="brand">LuxuryCon · Request for quotation · {name}</div>
<h1 class="title">RFQ-{name}-01: PCB design, PCB fabrication, PCB assembly and test<br/>{name} compact controller ({var})</h1>
<p class="sub">DIN-rail PLC CPU, {p["io"]}, two variants. Design basis: {p["doc"]} rev {REV} (attached). We ask for a quotation for the complete path from the
functional design in this package to assembled and tested boards.</p>
<div class="stamp"><b>READ THIS FIRST.</b> This package is a <b>design-transfer package</b>, not a set of production data. It contains functional schematics, placement plans,
bills of materials, mechanical drawings, a 3D concept model and test requirements. It does <b>not</b> contain Gerber files, a routed PCB layout or a pin-level netlist.
The PCB layout is part of the work we ask you to quote (line 1). No board is fabricated before LuxuryCon has approved your Gerber files in writing (gate G2).</div>
<table class="meta"><tr><td>Document ID</td><td>RFQ-{name}-01</td><td>Version</td><td>{REV}</td><td>Date</td><td>{DATE}</td></tr>
<tr><td>Responsible role</td><td>Manufacturing and supply chain lead (LuxuryCon)</td><td>Approves</td><td>Project owner</td><td>Status</td><td>PROPOSED - issue for quotation</td></tr>
<tr><td>Design basis</td><td colspan="5">{p["doc"]} {p["pdf"]} (attached)</td></tr>
<tr><td>Related</td><td colspan="5">LCP-MFG-001 manufacturing split (boards made in China, final build, firmware and keys in Ethiopia); Decision_Log D-023</td></tr>
<tr><td>Contact</td><td colspan="5">{CONTACT} · Quotation due: {DUE}</td></tr></table>
</section>'''

    lines = table(["Line", "Work", "Quantity / basis", "Quote as"], [
        ["1", "PCB design service: pin-level schematic capture from the functional sheets, part selection with second sources, insulation coordination "
              "(IEC 61010-2-201 / IEC 61131-2), PCB layout of every board in section 2, DFM / DFT review", "One design per board (" + ", ".join(b[0] for b in p["boards"]) + ")", "Fixed price + schedule"],
        ["2", "Bare PCB fabrication to section 2", "EVT: 10 sets; tiers 100 / 500 / 1,000 sets", "Unit price per tier + tooling / NRE"],
        ["3", "Turnkey PCB assembly (parts purchase, SMT, THT, cleaning) to section 3", "EVT: 5 x each variant; tiers 100 / 500 / 1,000 per variant",
         "Unit price per tier + stencil / setup / NRE"],
        ["4", "Conformal coating (option)", "Same tiers", "Adder per board"],
        ["5", "Testing: AOI, X-ray, board test, hipot, functional test fixture to section 4", "Fixture once; test per unit", "Fixture NRE + adder per unit"],
        ["6", "Prototype housings (SLS / MJF PA12 or machined) from the 3D model", "EVT: 10", "Unit price"],
        ["7", "Shipping, export documents, ESD packaging", "To Addis Ababa, Ethiopia", "Incoterm you offer (DAP preferred)"]], "small")
    inc = table(["Item", "In this package", "Status"], [
        ["Product specification, architecture, isolation concept", "Yes - design PDF sections 4-5", "PROPOSED"],
        ["Functional schematics (all circuit blocks)", "Yes - SVG + design PDF section 9", "PROPOSED, not pin-level"],
        ["PCB placement plans with zones, isolation gaps, holes", "Yes - SVG", "PROPOSED, not a layout"],
        ["Bills of materials (main parts, MPN where chosen)", "Yes - engineering CSV + PCBA CSV per board", "PROPOSED; passives summarised"],
        ["Mechanical outline and wiring drawings", "Yes - SVG", "PROPOSED"],
        ["3D concept model", "Yes - glTF (.glb)", "Concept only, not a production STEP"],
        ["Test requirements and end-of-line test list", "Yes - design PDF sections 13-14", "PROPOSED"],
        ["Pin-level netlist, native CAD files", "<b>No</b>", "Line 1 deliverable"],
        ["Gerber / ODB++, drill, IPC-356, pick-and-place, assembly drawings", "<b>No</b>", "Line 1 deliverable, approved at gate G2"],
        ["Housing STEP for moulding", "<b>No</b>", "Later phase"],
        ["Tested prototype, test reports, certification", "<b>No</b>", "Nothing is TESTED or certified yet"]], "small")
    p1 = page("What we ask you to quote", lines + "<h2>What is in this package and what is not</h2>" + inc, "1")

    t, common = fab_spec(p)
    p2 = page("Boards and PCB fabrication requirements", t + common, "2")

    pcba = table(["Item", "Requirement (PROPOSED)"], [
        ["Workmanship", "IPC-A-610 class 2; soldering to IPC J-STD-001; lead-free, RoHS and REACH compliant"],
        ["Process", "SMT reflow (both sides where the layout needs it); THT relays, terminal headers, PS1, RJ45 by selective or wave soldering; no hand soldering of mains parts without approval"],
        ["Parts", "Key ICs (processor, Ethernet switch, isolators, secure element, PS1) only from authorised distributors, with traceable lot records. "
                  "No substitution without written approval; propose alternatives in the quotation"],
        ["Moisture / ESD", "J-STD-033 handling of MSL parts; ANSI/ESD S20.20 (or IEC 61340-5-1) controlled line"],
        ["Inspection", "100 % AOI; X-ray of QFN / thermal-pad parts (sample on series, 100 % on EVT); first-article inspection report for EVT"],
        ["Cleaning and coating", "No-clean flux acceptable; if line 4 is ordered: acrylic or urethane coating to IPC-CC-830, connectors, switches and RJ45 masked"],
        ["Traceability", "Board ID label (data matrix) linked to lot, date and test record"],
        ["Firmware", "Load only the bootloader and the production-test firmware. LuxuryCon firmware, device keys and serial numbers are loaded in Ethiopia (LCP-MFG-001)"],
        ["Packaging", "ESD bags, boards separated, humidity indicator; one test record per board"]], "small spec")
    p3 = page("PCB assembly requirements", pcba, "3")

    tests = table(["Test", "Where", "Requirement (PROPOSED)"], [
        ["Bare-board electrical test", "PCB maker", "100 % against the IPC-D-356 netlist"],
        ["AOI / X-ray", "Assembly line", "As section 3"],
        ["Hipot", "Every board A", "Per barrier (design PDF section 5); test voltages set in the line-1 insulation review"],
        ["Functional board test", "Fixture by vendor (line 5)", "End-of-line list in design PDF section 13: supply, every input and output, AI, ports, watchdog / OUT_EN, LEDs"],
        ["EVT prototype tests", "Vendor lab or partner lab", "Design PDF section 14 (thermal first); reports with raw data. Quote separately if not part of line 5"]], "small")
    gates = table(["Gate", "What LuxuryCon approves", "Before you"], [
        ["G1", "Pin-level schematics, part list with alternatives, insulation coordination", "Start the layout"],
        ["G2", "Gerber / ODB++, drill, stack-up with impedance report, IPC-356 netlist, pick-and-place, assembly drawings, panel drawing, DFM report", "Fabricate any PCB"],
        ["G3", "EVT first-article report and test reports", "Build more than the EVT quantity"],
        ["G4", "Written series release (after certification tests)", "Start series production"]], "small")
    p4 = page("Tests, deliverables and release gates", tests + "<h2>Release gates</h2>" + gates +
              '<p class="note">All design data you create for this project (native CAD, Gerbers, netlists, test programs) are delivered to and owned by LuxuryCon. '
              'Treat this package as confidential. AI-assisted design: every value is PROPOSED until reviewed by qualified engineers; the LC-PLC is not a safety PLC.</p>', "4")

    form_rows = []
    for ln in ("1 PCB design (all boards)", "2 PCB fabrication", "3 PCBA turnkey", "4 Conformal coating", "5 Test fixture + test", "6 Prototype housings", "7 Shipping"):
        for v in (p["variants"] if ln[0] in "345" else ["all"]):
            form_rows.append([ln, v, "", "", "", "", "", ""])
    form = table(["Line", "Variant", "EVT (5 or 10)", "100", "500", "1,000", "NRE / tooling", "Lead time"], form_rows, "small")
    p5 = page("Quotation form (please fill in and return)", form +
              '<p class="note">Prices in USD, excluding import duties in Ethiopia. Please state: validity, payment terms, Incoterm, parts with long lead time or low stock '
              '(e.g. KSZ8863RLLI, ISO1212, ISOW1412), and every deviation from this package.</p>', "5")

    doc_files = page("Files in this package", "<p>See MANIFEST.md in the package for the complete list with paths.</p>" + table(["Folder", "Content"], [
        ["RFQ/", f"This document; PCBA_BOM_*.csv per board"], ["design/", f"{p['pdf']} - the full design basis"],
        ["schematics/", "Functional schematic sheets (SVG, open in any browser)"], ["placement/", "PCB placement plans (SVG)"],
        ["drawings/", "Outline and wiring drawings (SVG)"], ["bom/", "Engineering BOMs (CSV)"], ["3d/", "3D concept model (glTF .glb)"]], "small"), "6")

    css = BP.CSS.replace("LCP-DP-001 rev P1", f"RFQ-{name}-01 rev {REV}").replace("not for production", "for quotation, not for production")
    body = cover + p1 + p2 + p3 + p4 + p5 + doc_files
    return f'<!doctype html><html lang="en"><head><meta charset="utf-8"/><title>RFQ {name}</title><style>{css}</style></head><body>{body}</body></html>'


def build(name, p):
    d = os.path.join(OUT, f"RFQ_{name}")
    os.makedirs(d, exist_ok=True)
    stem = f"RFQ-{name}_Request_for_Quotation"
    hp = os.path.join(d, stem + ".html")
    with open(hp, "w", encoding="utf-8") as f:
        f.write(rfq_html(name, p))
    pdf = os.path.join(d, stem + ".pdf")
    prof = os.path.join(os.environ.get("TEMP", d), "lcplc_edge_profile")
    subprocess.run([BP.EDGE, "--headless=new", f"--user-data-dir={prof}", "--no-pdf-header-footer", "--disable-gpu",
                    f"--print-to-pdf={pdf}", "file:///" + hp.replace("\\", "/")], check=False, timeout=300,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    boms = []
    for key, label, variant in p["boards"]:
        rows = board_rows(p, key, variant or p["variants"][0])
        fn = f"PCBA_BOM_{name}_board-{key}.csv"
        pcba_csv(rows, os.path.join(d, fn), label)
        boms.append((fn, label, len(rows)))

    # zip: RFQ files + design basis
    z = [(os.path.join(d, stem + ".pdf"), f"RFQ/{stem}.pdf")] + [(os.path.join(d, fn), f"RFQ/{fn}") for fn, _, _ in boms]
    z.append((os.path.join(ROOT, "12_Documentation", p["pdf"]), f"design/{p['pdf']}"))
    sub = {"Schematics": "schematics", "Placement": "placement", "Drawings": "drawings"}
    for rd in p["dirs"]:
        full = os.path.join(ROOT, rd)
        tgt = next(v for k, v in sub.items() if k in rd)
        z += [(os.path.join(full, f), f"{tgt}/{f}") for f in sorted(os.listdir(full)) if f.endswith(".svg")]
    for rf in p["files"]:
        tgt = "bom" if rf.endswith(".csv") else "3d" if rf.endswith(".glb") else "schematics" if "Schematics" in rf else "placement"
        z.append((os.path.join(ROOT, rf), f"{tgt}/{os.path.basename(rf)}"))

    man = [f"# {name} RFQ package manifest", "", f"RFQ-{name}-01 rev {REV}, {DATE}. Status: PROPOSED - issued for quotation, not for production.", "",
           "This package contains NO Gerber files, NO routed PCB layout and NO pin-level netlist. The layout is line 1 of the quotation;",
           "LuxuryCon approves the vendor's Gerbers in writing (gate G2) before any board is fabricated.", "",
           "| File in the zip | Source in the LuxuryCon-PLC folder |", "|---|---|"]
    for src, arc in z:
        man.append(f"| {arc} | {os.path.relpath(src, ROOT).replace(os.sep, '/')} |")
    man += ["", "PCBA BOMs (one per board):", ""] + [f"- {fn}: {lab}, {n} lines" for fn, lab, n in boms]
    man += ["", "Before sending: set CONTACT and DUE at the top of tools/lcplc/rfq_package.py and run it again,",
            "and sign an NDA with the vendor."]
    mp = os.path.join(d, "MANIFEST.md")
    with open(mp, "w", encoding="utf-8") as f:
        f.write("\n".join(man) + "\n")
    z.append((mp, "MANIFEST.md"))
    zp = os.path.join(d, f"RFQ_{name}_package.zip")
    with zipfile.ZipFile(zp, "w", zipfile.ZIP_DEFLATED) as zf:
        for src, arc in z:
            zf.write(src, arc)
    print(name, "pdf", os.path.exists(pdf), "boms", [b[2] for b in boms], "zip files", len(z), f"{os.path.getsize(zp) / 1e6:.1f} MB")


if __name__ == "__main__":
    for n, prod in PRODUCTS.items():
        build(n, prod)
