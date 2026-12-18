"""Stage 4: fabrication and assembly files of the seven boards.   python release.py [BOARD...] [--no-step]   (system Python with PyMuPDF and openpyxl; KiCad 9 and Microsoft Edge installed)

Output: release/<board>_P2/ with
  fab/        Gerber X2 (all copper, mask, paste, silk, outline), Excellon drill (PTH and NPTH apart) with map and report,
              IPC-D-356 netlist, ODB++, fabrication drawing PDF
  assembly/   BOM (CSV and XLSX), pick-and-place file (CSV), assembly drawing PDF (pad 1 marked), assembly notes
  3d/         board STEP
  PROGRAMMING.md (boards with the processor)
and release/products/<product>_assembly.step (board B on board A).
Everything comes from the KiCad files of Stage 3 and the schematic data; nothing is typed in by hand.
Exit code 0 only if every check passes. verify.py checks the finished folders again without KiCad."""
import csv
import glob
import hashlib
import html
import json
import os
import re
import shutil
import subprocess
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.abspath(os.path.join(HERE, ".."))
sys.path.insert(0, TOOLS)
sys.path.insert(0, os.path.join(TOOLS, "calc"))
sys.path.insert(0, os.path.join(TOOLS, "kicad"))
import c60_bom  # noqa: E402
import compact_bom  # noqa: E402
import impedance as IMP  # noqa: E402

ROOT = os.path.abspath(os.path.join(TOOLS, "..", ".."))
KI = os.path.join(ROOT, "03_PCB_Design", "KiCad")
REL = os.path.join(ROOT, "release")
TMP = os.path.join(HERE, "_tmp")
REV, DATE = "P2", "2026-12-18"
KBIN = os.path.expandvars("%LOCALAPPDATA%/Programs/KiCad/9.0/bin")
CLI, KPY = os.path.join(KBIN, "kicad-cli.exe"), os.path.join(KBIN, "python.exe")
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
BOARDS = ("A-C24R", "A-C24T", "A-C60R", "A-C60T", "B-C24", "B60", "C-LCBUS")
USED_IN = {"A-C24R": "LC-C24R", "A-C24T": "LC-C24T", "A-C60R": "LC-C60R", "A-C60T": "LC-C60T", "B-C24": "LC-C24R and LC-C24T", "B60": "LC-C60R and LC-C60T",
           "C-LCBUS": "LC-C24R, LC-C24T, LC-C60R, LC-C60T"}
STATUS = "EVT PROTOTYPE. PROPOSED design, not reviewed, nothing TESTED. Not released for production."
bad = []


def say(ok, text):
    print(("ok    " if ok else "FAIL  ") + text)
    if not ok:
        bad.append(text)


def run(*a, **k):
    r = subprocess.run([str(x) for x in a], capture_output=True, text=True, **k)
    return r.returncode, (r.stdout + r.stderr).strip()


def kind(b):
    return b[0]          # A, B or C


# ------------------------------------------------------------------ board stack and rules
def stack(b, d):
    k = kind(b)
    if k == "A":
        return [("L1 top: parts, routing", "copper 70 um (2 oz) finished"), ("Dielectric", "maker's standard for 1.6 mm"), ("L2: earth plane M, input-group returns", "copper 35 um (1 oz)"),
                ("Core", "maker's standard"), ("L3: routing, load supplies", "copper 35 um (1 oz)"), ("Dielectric", "maker's standard"), ("L4 bottom: parts, routing", "copper 70 um (2 oz) finished")]
    if k == "B":
        return [(n, f"copper {t * 1000:.1f} um" if e == "copper" else f"Er {e}, {t:.4f} mm") for n, e, t in IMP.STACK]
    return [("L1 top: parts, routing", "copper 35 um (1 oz)"), ("Core", "1.6 mm nominal, maker's standard"), ("L2 bottom: earth plane", "copper 35 um (1 oz)")]


def fab_rules(b, d):
    k = kind(b)
    tw = min(d["min_track"].values())
    mains = b in ("A-C24R", "A-C60R")
    rows = [
        ("Board", f"{b}, revision {REV}, used in {USED_IN[b]}"),
        ("Material", "FR-4, glass transition Tg 170 degC or higher, halogen content as the maker's standard (state it in the quote)"),
        ("Thickness", "1.6 mm finished, tolerance +/-10 %"),
        ("Copper layers", f"{d['layers']}, stack below"),
        ("Size", f"{d['w']:g} x {d['h']:g} mm, outline on the layer Edge_Cuts"),
        ("Surface finish", "ENIG (electroless nickel, immersion gold)"),
        ("Solder mask", "Green, both sides, LPI"),
        ("Silkscreen", "White, both sides"),
        ("Quality class", "IPC-6012 Class 2"),
        ("Electrical test", "100 % of the boards, against the IPC-D-356 netlist in this folder"),
        ("Smallest track (measured in the data)", ", ".join(f"{L} {w:.2f} mm" for L, w in sorted(d["min_track"].items()))),
        ("Smallest gap", "0.20 mm (design rule; DRC of Stage 3 passed)" if kind(b) != "B" else "0.14 mm (design rule; DRC of Stage 3 passed)"),
        ("Vias (pad / drill, mm)", ", ".join(f"{a:g} / {h:g}" for a, h in d["vias"]) + f"; {d['nvia']} vias; not filled, tented as the maker's standard"),
        ("Holes", f"plated: {sum(d['holes']['PTH'].values())} pad holes, non-plated: {sum(d['holes']['NPTH'].values())}; see drill files and map"),
        ("Milled slots and cut-outs", f"{len(d['cuts'])} closed shapes inside the outline on Edge_Cuts (isolation slots between relay coil and contact pins), smallest width {d['cuts'][0][0]:g} mm" if d["cuts"] else "none"),
        ("Impedance control", "Yes: Ethernet pairs, 100 ohm differential +/-10 %, 0.14 mm track / 0.25 mm gap on L1 and L6 against L2 and L5 (CALC 99.8 ohm, 05_Engineering_Calcs/impedance.md). The maker adjusts width only, never the gap to other copper, and sends its own calculation" if kind(b) == "B" else "None"),
    ]
    if kind(b) == "A":
        rows.append(("Copper check by the maker", f"Outer copper 70 um with tracks down to {tw:.2f} mm and gaps down to 0.20 mm. The maker's copper-weight guide asks for more than 8 mil (0.203 mm) at 2 oz: "
                     f"the maker confirms in writing that it can make this, or proposes a change, before production. Only a maker that confirms gets the order (owner decision DP-19, 2026-12-18)"))
    rows.append(("Isolation", ("Mains and relay contacts are separated from the low-voltage circuits by 6.3 mm (reinforced insulation) and by the milled slots. " if mains else "") +
                 "No copper may be added by the maker: no thieving or balancing copper, no logo, date code or marking in copper. The maker's marks go on the silkscreen only, and outside every isolation gap"))
    rows.append(("Panel", "Proposed by the PCB assembler. Rails with fiducials and tooling holes outside the board; V-score or tabs must not damage the edges or the slots"))
    return rows


# ------------------------------------------------------------------ HTML -> PDF
CSS = """body{font-family:Arial,sans-serif;font-size:9.5pt;color:#111;margin:0}h1{font-size:15pt;margin:0 0 4px}h2{font-size:11.5pt;margin:14px 0 4px;border-bottom:1px solid #999}
table{border-collapse:collapse;width:100%;margin:4px 0}td,th{border:1px solid #888;padding:2px 5px;vertical-align:top;text-align:left}th{background:#e8e8e8}
.tb td{font-size:8.5pt}.pic{width:100%;max-height:235mm;object-fit:contain;border:1px solid #bbb}.st{color:#a00;font-weight:bold}.pg{page-break-before:always}
@page{size:A4;margin:12mm}"""


def table_html(head, rows, cls=""):
    h = "".join(f"<th>{html.escape(str(x))}</th>" for x in head) if head else ""
    return f"<table class='{cls}'>" + (f"<tr>{h}</tr>" if h else "") + "".join("<tr>" + "".join(f"<td>{html.escape(str(c))}</td>" for c in r) + "</tr>" for r in rows) + "</table>"


def title_block(doc_id, title, b):
    return f"<h1>{html.escape(title)}</h1>" + table_html(None, [["Document ID", doc_id, "Board", f"{b} rev {REV}"], ["Date", DATE, "Role", "Hardware release engineer (AI-assisted draft, not reviewed)"],
                                                                 ["Status", STATUS, "Source", "tools/lcplc/fab/release.py from the KiCad files of Stage 3"]], "tb")


def pdf(htm, out):
    f = out[:-4] + ".html"
    open(f, "w", encoding="utf-8").write(f"<!DOCTYPE html><html><head><meta charset='utf-8'><style>{CSS}</style></head><body>{htm}</body></html>")
    prof = os.path.join(TMP, "edge")
    rc, msg = run(EDGE, "--headless=new", f"--user-data-dir={prof}", "--no-pdf-header-footer", "--disable-gpu", f"--print-to-pdf={out}", "file:///" + f.replace("\\", "/"), timeout=180)
    os.remove(f)
    return os.path.exists(out)


def svg_uri(f, dpi=300):
    """SVG of kicad-cli as PNG (Edge cuts some of these SVG files at the right edge)."""
    import base64
    import pymupdf
    d = pymupdf.open(f)
    png = d[0].get_pixmap(dpi=dpi).tobytes("png")
    return "data:image/png;base64," + base64.b64encode(png).decode()


# ------------------------------------------------------------------ BOM
def prices():
    """MPN -> recorded price text, from the product BOMs of Stage 1 (only prices with a source)."""
    p = {}
    for mod, codes in ((compact_bom, ("LC-C24R", "LC-C24T")), (c60_bom, ("LC-C60R", "LC-C60T"))):
        for c in codes:
            for r in mod.bom(c):
                t = r["Price / evidence"]
                if not t.startswith("Quote") and "USD" in t:
                    p.setdefault(r["Part"], t)
    return p


def stock():
    d = json.load(open(os.path.join(TOOLS, "kicad", "order_codes.json"), encoding="utf-8"))
    return {k: v.get("stock") for k, v in d["parts"].items()}


BOM_HEAD = ["Line", "Qty", "Refdes", "Value", "Description", "Manufacturer", "MPN", "Second source", "Package", "Mounting", "Side", "DNP",
            "Stock (JLCPCB parts catalogue, 2026-12-17)", "Price (source, date)", "Lifecycle", "RoHS", "Evidence"]


def bom(b, d, out):
    raw = os.path.join(TMP, b + "_raw_bom.csv")
    rc, msg = run(CLI, "sch", "export", "bom", "--fields", "Reference,${QUANTITY},Value,Description,Footprint,Manufacturer,MPN,Second-source MPN,Evidence,${DNP}",
                  "--labels", "Reference,Qty,Value,Description,Footprint,Manufacturer,MPN,Second,Evidence,DNP", "--group-by", "Value,Footprint,MPN,${DNP}",
                  "--ref-range-delimiter", "", "-o", raw, os.path.join(KI, b, b + ".kicad_sch"))
    say(rc == 0, f"{b}: BOM exported from the schematic")
    parts = {q["ref"]: q for q in d["parts"]}
    pr, st = prices(), stock()
    rows = []
    for i, r in enumerate(csv.DictReader(open(raw, encoding="utf-8-sig")), 1):
        refs = r["Reference"].split(",")
        ps = [parts[x] for x in refs if x in parts]
        mount = sorted({"THT" if q["tht"] else "SMD" for q in ps}) or ["?"]
        side = sorted({q["side"] for q in ps}) or ["?"]
        dnp = "DNP" if r["DNP"].strip().lower() in ("dnp", "yes", "true", "1", "x") else ""
        rows.append([i, int(r["Qty"]), " ".join(refs), r["Value"], r["Description"], r["Manufacturer"], r["MPN"], r["Second"], r["Footprint"].split(":")[-1],
                     "/".join(mount), "/".join(side), dnp, st.get(r["MPN"], "not in catalogue: quote"), pr.get(r["MPN"], "Quote"), "NOT VERIFIED: buyer checks at quote",
                     "Required. NOT VERIFIED per part", r["Evidence"]])
    with open(out + ".csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(BOM_HEAD)
        w.writerows(rows)
    import openpyxl
    from openpyxl.styles import Alignment, Font, PatternFill
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "BOM"
    ws.append([f"{b} rev {REV} BOM, {DATE}. {STATUS} Generated by tools/lcplc/fab/release.py"])
    ws.append(BOM_HEAD)
    for r in rows:
        ws.append(r)
    for c in ws[2]:
        c.font, c.fill = Font(name="Arial", bold=True), PatternFill("solid", fgColor="DDDDDD")
    for row in ws.iter_rows(min_row=3):
        for c in row:
            c.font, c.alignment = Font(name="Arial"), Alignment(wrap_text=True, vertical="top")
    ws["A1"].font = Font(name="Arial", bold=True)
    for col, wd in zip("ABCDEFGHIJKLMNOPQ", (5, 5, 30, 14, 28, 14, 22, 26, 22, 8, 10, 5, 14, 24, 18, 14, 34)):
        ws.column_dimensions[col].width = wd
    ws.freeze_panes = "A3"
    wb.save(out + ".xlsx")
    return rows


# ------------------------------------------------------------------ pick and place
def cpl(b, d, rows, out):
    raw = os.path.join(TMP, b + "_pos.csv")
    rc, msg = run(CLI, "pcb", "export", "pos", "--format", "csv", "--units", "mm", "--side", "both", "--use-drill-file-origin", "--exclude-dnp", "-o", raw, os.path.join(KI, b, b + ".kicad_pcb"))
    say(rc == 0, f"{b}: position file exported")
    want = {x for r in rows if not r[11] for x in r[2].split()}
    pos = {r["Ref"]: r for r in csv.DictReader(open(raw, encoding="utf-8-sig"))}
    parts = {q["ref"]: q for q in d["parts"]}
    with open(out, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["Designator", "Mid X (mm)", "Mid Y (mm)", "Layer", "Rotation (deg)", "Value", "Package", "Mounting"])
        for ref in sorted(want, key=lambda s: (re.match(r"[A-Z]+", s).group(0), int(re.search(r"\d+", s).group(0)))):
            q = parts.get(ref)
            p = pos.get(ref)
            if p:          # kicad-cli position (footprint origin = centroid of the KiCad library footprints)
                w.writerow([ref, p["PosX"], p["PosY"], "Top" if p["Side"] == "top" else "Bottom", p["Rot"], p["Val"], p["Package"], "THT" if q and q["tht"] else "SMD"])
            elif q:        # through-hole parts are not in the kicad-cli file when excluded from position files; take the board data
                w.writerow([ref, f"{q['x']:.4f}", f"{q['y']:.4f}", "Top" if q["side"] == "top" else "Bottom", f"{q['rot']:.2f}", q["value"], q["fp"].split(":")[-1], "THT" if q["tht"] else "SMD"])
    got = {r["Designator"] for r in csv.DictReader(open(out, encoding="utf-8-sig"))}
    return want, got


# ------------------------------------------------------------------ drawings
def fab_drawing(b, d, fab, out):
    maps = sorted(glob.glob(os.path.join(fab, "drill", "*-drl_map.svg")))
    imgs = "".join(f"<h2>Drill map: {html.escape(os.path.basename(m))}</h2><img class='pic' src='{svg_uri(m)}'/>" for m in maps)
    hz = d["holes"]
    h = title_block(f"FAB-{b}-{REV}", f"Fabrication drawing {b} rev {REV}", b)
    h += "<h2>Requirements</h2>" + table_html(["Item", "Requirement"], fab_rules(b, d))
    h += "<h2>Layer stack (PROPOSED; the maker confirms or proposes its own stack in writing before production)</h2>" + table_html(["Layer", "Material"], stack(b, d))
    if kind(b) == "B":
        h += "<p>Stack source: JLC06161H-3313 on jlcpcb.com/impedance (READ 2026-12-18). Another maker states its own stack and impedance calculation.</p>"
    h += "<h2>Holes</h2>" + table_html(["Type", "Drill (mm) x (mm)", "Count"], [[k, s, n] for k in ("PTH", "NPTH") for s, n in sorted(hz[k].items())] + [["Via", f"{a:g} pad / {v:g} drill", ""] for a, v in d["vias"]])
    files = sorted(os.path.relpath(x, fab).replace("\\", "/") for x in glob.glob(os.path.join(fab, "**", "*"), recursive=True) if os.path.isfile(x) and not x.endswith(".pdf"))
    h += "<h2>Files of this order</h2>" + table_html(["File"], [[x] for x in files])
    h += "<h2>Notes</h2><ol><li>Data rule: the Gerber and drill files rule. This drawing does not change them.</li><li>Gerber X2, coordinates in mm from the lower left corner of the board (drill and place origin). Drill files in Excellon, plated and non-plated holes in separate files.</li>"
    h += "<li>Any deviation (material, stack, finish, copper, smallest track) needs written approval of LuxuryCon before production.</li><li>Lead-free process, RoHS. Boards packed in vacuum with desiccant and humidity card.</li></ol>"
    h += f"<div class='pg'></div>{imgs}"
    return pdf(h, out)


def assembly_drawing(b, d, rows, notes_html, out):
    pics = ""
    for side, layers, mirror in (("Top", "F.Fab,Edge.Cuts", False), ("Bottom (seen from below, mirrored)", "B.Fab,Edge.Cuts", True)):
        s = os.path.join(TMP, f"{b}_{side[:3]}.svg")
        a = [CLI, "pcb", "export", "svg", "--layers", layers, "--mode-single", "--page-size-mode", "2", "--exclude-drawing-sheet", "--sp", "--cdnp", "--black-and-white", "-o", s, os.path.join(TMP, b + "_fab.kicad_pcb")]
        if mirror:
            a.insert(4, "--mirror")
        rc, msg = run(*a)
        say(rc == 0 and os.path.exists(s), f"{b}: assembly view {side.split()[0].lower()} plotted")
        n = sum(1 for q in d["parts"] if not q["nobom"] and (q["side"] == "top") == (side == "Top"))
        pics += f"<div class='pg'></div><h2>{side}: {n} parts. Filled dot = pad 1 (pin 1; cathode of diodes and LEDs; + of polarised capacitors, KiCad library rule)</h2><img class='pic' src='{svg_uri(s)}'/>"
    h = title_block(f"ASM-{b}-{REV}", f"Assembly drawing {b} rev {REV}", b) + notes_html + pics
    return pdf(h, out)


# ------------------------------------------------------------------ assembly notes
def keepout_refs(d):
    pre = re.compile(r"^(X|J|SW|TP|K|PS|F|S)\d")
    return sorted({q["ref"] for q in d["parts"] if pre.match(q["ref"]) and not q["ref"].startswith("FB")}, key=lambda s: (re.match(r"[A-Z]+", s).group(0), int(re.search(r"\d+", s).group(0))))


def notes(b, d, rows):
    smd = [q for q in d["parts"] if not q["nobom"] and not q["dnp"] and not q["tht"]]
    tht = [q for q in d["parts"] if not q["nobom"] and not q["dnp"] and q["tht"]]
    xr = sorted(q["ref"] for q in d["parts"] if q["xray"] and not q["nobom"])
    fid = sorted(q["ref"] for q in d["parts"] if q["ref"].startswith("FID"))
    side = lambda L, s: sum(1 for q in L if q["side"] == s)
    ko = keepout_refs(d)
    dnp = [r[2] for r in rows if r[11]]
    S = [("Scope", [["Board", f"{b} rev {REV}, used in {USED_IN[b]}"], ["BOM lines / parts", f"{len(rows)} lines, {sum(r[1] for r in rows if not r[11])} parts to place, DNP: {', '.join(dnp) or 'none'}"],
                    ["SMD parts", f"{len(smd)} (top {side(smd, 'top')}, bottom {side(smd, 'bottom')}): reflow on both sides"],
                    ["Through-hole parts", f"{len(tht)} (top {side(tht, 'top')}, bottom {side(tht, 'bottom')}): " + ", ".join(sorted(q['ref'] for q in tht)) if tht else "none"],
                    ["Fiducials on the board", ", ".join(fid) if fid else "none on the board: the assembler puts fiducials on the panel rails"]]),
         ("Workmanship and process", [["Acceptance", "IPC-A-610 Class 2 for the whole board (owner decision DP-18, 2026-12-18; to be decided again before the series)"],
                                      ["Soldering", "Lead-free (RoHS), J-STD-001 Class 2 process. No-clean flux. No washing: the relays, switches and terminal headers are not stated as wash-proof (NOT VERIFIED)"],
                                      ["Through-hole", "Selective soldering preferred; hand soldering allowed to J-STD-001 Class 2. Pins of parts on the top side with a part on the bottom side nearby: selective nozzle or hand. Pin length after soldering 2.0 mm or less (board stack, pcb/mech.py)"],
                                      ["Moisture-sensitive parts", "Handling and baking to IPC/JEDEC J-STD-033, by the level printed on each reel or tray (the levels are NOT VERIFIED in this package)"],
                                      ["ESD", "Handle to ANSI/ESD S20.20 or IEC 61340-5-1"],
                                      ["Screws and torque", "None on the board assembly. The board-to-housing screws and the field plugs are fitted in Ethiopia (LCP-MFG-001)"]]),
         ("Inspection", [["Solder paste", "SPI on both sides"], ["AOI", "All boards, both sides, after each reflow and after through-hole soldering"],
                         ["X-ray", ("Every board of the EVT lot, then by sample: " + ", ".join(xr)) if xr else "No part with a hidden joint"],
                         ["First article", "First board of each lot: report with photos of every part marked with a dot on the assembly drawing (orientation), and of every through-hole joint"],
                         ["Polarity", "The dot on the assembly drawing marks pad 1. Position file rotation as KiCad (IPC-7351 zero orientation of the library footprints): the assembler checks each rotation against the drawing on the first article"]]),
         ("Conformal coating (owner decision DP-17, 2026-12-18)", [["Coating", "Acrylic coating qualified to IPC-CC-830, both sides, applied after the board test, by selective spray"],
                                                            ["Keep free of coating", "Connectors, terminal headers, switches, test points, relays, fuses and the power module: " + (", ".join(ko) if ko else "none") + "; and the TC2030 pads (J50) where present"],
                                                            ["EVT lot", "Coat half of the boards, leave half uncoated for measurements"], ["Cost", "Quote per board from the assembler; no price recorded"]]),
         ("Programming and test", [["Programming", "See PROGRAMMING.md in this folder" if kind(b) == "B" else "No programmable part on this board"],
                                   ["Board test", "To the production test specification PT-SPEC-C24 / PT-SPEC-C60 (Stage 5). A board is coated and packed only after it passes"],
                                   ["Traceability", "Assembler's serial or lot label on the bottom side, outside the keep-outs; recorded with the test result"]]),
         ("Packing", [["Packing", "Each board in a closed ESD bag with desiccant and humidity card, in a box with separators. Not stacked without separators"]])]
    md = "\n".join(f"## {t}\n\n| Item | Requirement |\n|---|---|\n" + "\n".join(f"| {a} | {c} |" for a, c in r) + "\n" for t, r in S)
    hh = "".join(f"<h2>{html.escape(t)}</h2>" + table_html(["Item", "Requirement"], r) for t, r in S)
    return md, hh


def head_md(doc_id, title, b):
    return (f"# {title}\n\n| | |\n|---|---|\n| Document ID | {doc_id} |\n| Version | {REV} |\n| Date | {DATE} |\n| Responsible role | Hardware release engineer (AI-assisted draft, not reviewed) |\n"
            f"| Status | {STATUS} |\n| Requirements | Master prompt Stage 4; LCP-MFG-001 |\n| Related | FAB-{b}-{REV}, ASM-{b}-{REV}, STAGE_3_REPORT.md |\n"
            f"| Revision history | {REV}: first issue, Stage 4, {DATE} |\n| Generated by | tools/lcplc/fab/release.py (edit the script, not this file) |\n\n")


# ------------------------------------------------------------------ programming
def programming(b, d):
    ko = "J50"
    t = head_md("LCP-PRG-001", f"Programming at the board assembler: {b}", b)
    t += f"""Board {b} carries the processor U10 (STM32H563ZIT6). The assembler loads two images given by LuxuryCon and nothing else.

## Connection

| Item | Value |
|---|---|
| Interface | SWD (serial wire debug) |
| Pads | {ko}, Tag-Connect TC2030-IDC-NL footprint (no part fitted) |
| Pad 1 | VCC: +3V3 of the board, reference voltage for the probe only. It does not supply the board |
| Pad 2 / 4 | SWDIO / SWCLK |
| Pad 3 | NRST |
| Pad 5 | GND (M) |
| Pad 6 | SWO: not connected |
| Board supply during programming | 3.3 V and 5 V into J60 from the test fixture (on its own, board B has no supply), or the board stack powered by board A |
| Probe and software | Any SWD probe that STM32CubeProgrammer supports (ST-LINK family), with a TC2030-IDC-NL cable; STM32CubeProgrammer command line |

## What the assembler loads

| Order | Image | Given by | Content |
|---|---|---|---|
| 1 | Bootloader `LC-BL` (binary + SHA-256) | LuxuryCon | Starts the processor and checks the signature of every later image. Holds a public key only |
| 2 | Production-test firmware `LC-PTFW` (binary + SHA-256) | LuxuryCon | Runs the board test of PT-SPEC (Stage 5) and writes the data below |

## What the assembler writes

| Item | Where | Note |
|---|---|---|
| MAC address | FRAM U12, address set in the production-test firmware specification (Stage 5) | One address per board from the list LuxuryCon sends with each order. LuxuryCon buys the addresses as an IEEE MA-S block (owner decision DP-16, 2026-12-18) |
| Board test record | Test log of the assembler; also in FRAM U12 | Board serial or lot label, image hashes, MAC, test result |
| Variant | Nothing is written | The variant is set by hardware: resistor R40 on board A gives the voltage on BOARD_ID. The test of the stack checks that it matches the ordered variant |

## What the assembler must not load or change

| Item | Why |
|---|---|
| LuxuryCon runtime, application firmware, AquaFlow software | Loaded in Ethiopia (LCP-MFG-001, line 16) |
| Keys, certificates, product serial number | Ethiopia only (LCP-MFG-001, line 4). The secure element U13 (ATECC608C) stays unconfigured and unlocked |
| Option bytes that close or lock the processor (product state, debug access) | Set in Ethiopia after the keys. The register names are in ST reference manual RM0481: NOT VERIFIED in this package |
| Any other image | Only the two images above, checked by SHA-256 before loading |

## Record per board

Board serial or lot, date, operator, SHA-256 of both images as read back, MAC address written, test result and failure code. The record goes with the shipment as a CSV file (format in Stage 5).
"""
    return t


# ------------------------------------------------------------------ checks
def gerber_check(b, d, gdir):
    fs = glob.glob(os.path.join(gdir, "*"))
    funcs = {}
    for f in fs:
        m = re.search(r"%TF\.FileFunction,([^*]+)\*%", open(f, errors="replace").read(4000))
        if m:
            funcs[m.group(1)] = os.path.basename(f)
    need = [f"Copper,L{i},{'Top' if i == 1 else 'Bot' if i == d['layers'] else 'Inr'}" for i in range(1, d["layers"] + 1)] + ["Soldermask,Top", "Soldermask,Bot", "Paste,Top", "Paste,Bot", "Legend,Top", "Legend,Bot", "Profile,NP"]
    miss = [n for n in need if not any(k.startswith(n) for k in funcs)]
    say(not miss, f"{b}: Gerber X2 file functions present: {len(funcs)} files{', missing ' + str(miss) if miss else ''}")


def ipc_check(b, d, f):
    t = open(f, errors="replace").read().splitlines()
    nets = {ln[3:17].strip() for ln in t if ln.startswith("317") or ln.startswith("327")}
    nets.discard("")
    say(len(nets) > 0, f"{b}: IPC-D-356 file with {len(nets)} nets ({d['nets']} nets on the board, nets with one pad are listed too)")


def check(b, d, rows, want, got):
    sch = {x for r in rows for x in r[2].split()}
    pcb = {q["ref"] for q in d["parts"] if not q["nobom"]}
    say(sch == pcb, f"{b}: refdes of the BOM (schematic) equal the placed footprints: {len(sch)}{'' if sch == pcb else ' only BOM ' + str(sorted(sch - pcb)[:8]) + ' only board ' + str(sorted(pcb - sch)[:8])}")
    say(want == got and len(got) > 0, f"{b}: pick-and-place has exactly the BOM parts without DNP: {len(got)}{'' if want == got else ' missing ' + str(sorted(want - got)[:8]) + ' extra ' + str(sorted(got - want)[:8])}")
    say(sum(r[1] for r in rows if not r[11]) == len(got), f"{b}: BOM quantity equals the number of pick-and-place lines")
    no = [r[2] for r in rows if not r[6].strip() or not r[5].strip()]
    say(not no, f"{b}: every BOM line has manufacturer and MPN{' missing: ' + str(no) if no else ''}")
    side = {q["ref"]: q["side"] for q in d["parts"]}
    wrong = [r["Designator"] for r in csv.DictReader(open(os.path.join(REL, f"{b}_{REV}", "assembly", f"{b}_CPL.csv"), encoding="utf-8-sig")) if r["Layer"].lower() != ("top" if side[r["Designator"]] == "top" else "bottom")]
    say(not wrong, f"{b}: side in the pick-and-place equals the board{' ' + str(wrong[:8]) if wrong else ''}")


# ------------------------------------------------------------------ main
def build(b, d):
    out = os.path.join(REL, f"{b}_{REV}")
    if os.path.isdir(out):
        shutil.rmtree(out)
    fab, asm, s3 = (os.path.join(out, x) for x in ("fab", "assembly", "3d"))
    for x in (fab, asm, s3):
        os.makedirs(x)
    pcb = os.path.join(KI, b, b + ".kicad_pcb")
    gdir = os.path.join(fab, "gerber")
    layers = ["F.Cu"] + [f"In{i}.Cu" for i in range(1, d["layers"] - 1)] + ["B.Cu", "F.Mask", "B.Mask", "F.Paste", "B.Paste", "F.Silkscreen", "B.Silkscreen", "Edge.Cuts"]
    rc, msg = run(CLI, "pcb", "export", "gerbers", "--layers", ",".join(layers), "--use-drill-file-origin", "--subtract-soldermask", "-o", gdir, pcb)
    say(rc == 0, f"{b}: Gerber export, exit {rc}")
    gerber_check(b, d, gdir)
    for f in glob.glob(os.path.join(gdir, "*.gbrjob")):
        os.remove(f)
    ddir = os.path.join(fab, "drill")
    rc, msg = run(CLI, "pcb", "export", "drill", "--format", "excellon", "--drill-origin", "plot", "--excellon-units", "mm", "--excellon-separate-th", "--generate-map", "--map-format", "svg",
                  "--generate-report", "--report-path", os.path.join(ddir, b + "-drill_report.txt"), "-o", ddir + os.sep, pcb)
    drl = sorted(os.path.basename(x) for x in glob.glob(os.path.join(ddir, "*.drl")))
    say(rc == 0 and any("-PTH" in x for x in drl) and (any("NPTH" in x for x in drl) or not d["holes"]["NPTH"]), f"{b}: Excellon drill, plated and non-plated apart: {drl}")
    rc, msg = run(CLI, "pcb", "export", "ipcd356", "-o", os.path.join(fab, b + ".d356"), pcb)
    say(rc == 0, f"{b}: IPC-D-356 netlist")
    ipc_check(b, d, os.path.join(fab, b + ".d356"))
    rc, msg = run(CLI, "pcb", "export", "odb", "--units", "mm", "-o", os.path.join(fab, b + "_ODB.zip"), pcb)
    say(rc == 0 and os.path.exists(os.path.join(fab, b + "_ODB.zip")), f"{b}: ODB++")
    say(fab_drawing(b, d, fab, os.path.join(fab, f"FAB-{b}-{REV}_fabrication_drawing.pdf")), f"{b}: fabrication drawing PDF")
    with zipfile.ZipFile(os.path.join(fab, f"{b}_{REV}_fab.zip"), "w", zipfile.ZIP_DEFLATED) as z:
        for x in sorted(glob.glob(os.path.join(fab, "**", "*"), recursive=True)):
            if os.path.isfile(x) and not x.endswith("_fab.zip"):
                z.write(x, os.path.relpath(x, fab))
    rows = bom(b, d, os.path.join(asm, f"{b}_BOM"))
    want, got = cpl(b, d, rows, os.path.join(asm, f"{b}_CPL.csv"))
    md, hh = notes(b, d, rows)
    open(os.path.join(asm, f"ASN-{b}-{REV}_assembly_notes.md"), "w", encoding="utf-8", newline="\n").write(head_md(f"ASN-{b}-{REV}", f"Assembly notes {b} rev {REV}", b) + md)
    say(assembly_drawing(b, d, rows, hh, os.path.join(asm, f"ASM-{b}-{REV}_assembly_drawing.pdf")), f"{b}: assembly drawing PDF with notes and pad-1 marks ({d.get('pin1_dots', 0)} marks)")
    st = os.path.join(KI, "export", b, b + ".step")
    if os.path.exists(st):
        shutil.copy(st, os.path.join(s3, b + ".step"))
    say(os.path.exists(os.path.join(s3, b + ".step")), f"{b}: board STEP")
    if kind(b) == "B":
        open(os.path.join(out, "PROGRAMMING.md"), "w", encoding="utf-8", newline="\n").write(programming(b, d))
    check(b, d, rows, want, got)
    with open(os.path.join(out, "SHA256SUMS.txt"), "w", newline="\n") as f:
        for x in sorted(glob.glob(os.path.join(out, "**", "*"), recursive=True)):
            if os.path.isfile(x) and not x.endswith("SHA256SUMS.txt"):
                f.write(f"{hashlib.sha256(open(x, 'rb').read()).hexdigest()}  {os.path.relpath(x, out).replace(os.sep, '/')}\n")


def main():
    only = [a for a in sys.argv[1:] if not a.startswith("--")] or list(BOARDS)
    os.makedirs(TMP, exist_ok=True)
    prod = os.path.join(REL, "products")
    os.makedirs(prod, exist_ok=True)
    js = os.path.join(TMP, "board_data.json")
    a = [KPY, os.path.join(HERE, "board_data.py"), js, "--fab", TMP] + ([] if "--no-step" in sys.argv else ["--asm", prod])
    rc, msg = run(*a, cwd=os.path.join(TOOLS, "pcb"))
    print("\n".join(x for x in msg.splitlines() if "image handler" not in x))
    say(rc == 0, "board data read from the KiCad files")
    data = json.load(open(js))
    for p, r in data.get("_asm", {}).items():
        say(r["exit"] == 0 and r["size"] > 0, f"{p}: assembly STEP (board B on board A, offset {r['offset']} mm) {r['size'] / 1e6:.1f} MB {r['err']}")
    for b in only:
        build(b, data[b])
    print("FAILED: %d" % len(bad) if bad else "ALL CHECKS PASSED")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
