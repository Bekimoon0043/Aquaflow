"""Build the project workbooks from register_data.py (and cost_data.py when present).

Run: python build_registers.py
Then recalculate in Excel or LibreOffice so formula results are stored.
"""
from pathlib import Path
from openpyxl import Workbook
from openpyxl.formatting.rule import CellIsRule, FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter as L
from openpyxl.worksheet.datavalidation import DataValidation

import register_data as D

PM = Path(__file__).resolve().parent.parent
F = "Arial"
HEAD = PatternFill("solid", fgColor="1F3A4D")
INPUT = PatternFill("solid", fgColor="FFFF00")
EXAMPLE = PatternFill("solid", fgColor="E7E6E6")
LINE = Border(bottom=Side(style="thin", color="D0D0D0"))
LABELS = ["VERIFIED", "PROPOSED", "ASSUMPTION", "TBD", "BLOCKED", "TESTED"]
COLOURS = {"VERIFIED": "C6E0B4", "PROPOSED": "DDEBF7", "ASSUMPTION": "FFE699", "TBD": "F8CBAD", "BLOCKED": "FF9999", "TESTED": "A9D08E"}


def about(wb, doc_id, title, role, rows, related):
    ws = wb.active
    ws.title = "About"
    info = [("Document ID", doc_id), ("Title", title), ("Version", "0.1"), ("Date", "2026-12-15"), ("Responsible role", role),
            ("Status", "DRAFT for engineering review"), ("Related documents", related), ("Revision history", "0.1 first issue")]
    ws["A1"] = title
    ws["A1"].font = Font(name=F, size=14, bold=True)
    for r, (k, v) in enumerate(info + [("", "")] + rows, 3):
        ws.cell(r, 1, k).font = Font(name=F, size=10, bold=True)
        c = ws.cell(r, 2, v)
        c.font = Font(name=F, size=10)
        c.alignment = Alignment(wrap_text=True, vertical="top")
        ws.cell(r, 1).alignment = Alignment(vertical="top")
    ws.column_dimensions["A"].width = 24
    ws.column_dimensions["B"].width = 100
    ws.sheet_view.showGridLines = False
    return ws


def grid(wb, name, headers, rows, widths, freeze="C2"):
    ws = wb.create_sheet(name)
    for c, (h, w) in enumerate(zip(headers, widths), 1):
        x = ws.cell(1, c, h)
        x.font = Font(name=F, size=10, bold=True, color="FFFFFF")
        x.fill = HEAD
        x.alignment = Alignment(wrap_text=True, vertical="center")
        ws.column_dimensions[L(c)].width = w
    for r, row in enumerate(rows, 2):
        for c, v in enumerate(row, 1):
            x = ws.cell(r, c, v)
            x.font = Font(name=F, size=10)
            x.alignment = Alignment(wrap_text=True, vertical="top")
            x.border = LINE
    ws.freeze_panes = freeze
    ws.auto_filter.ref = f"A1:{L(len(headers))}{max(2, len(rows) + 1)}"
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_title_rows = "1:1"
    return ws


def choices(ws, col, values, last):
    dv = DataValidation(type="list", formula1='"' + ",".join(values) + '"', allow_blank=True)
    ws.add_data_validation(dv)
    dv.add(f"{col}2:{col}{last}")


def requirements():
    ids = [r[0] for r in D.REQUIREMENTS]
    assert len(ids) == len(set(ids)), "duplicate requirement ID"
    assert all(r[5] in LABELS for r in D.REQUIREMENTS)
    wb = Workbook()
    about(wb, "LCP-PM-002", "Requirements Register", "Chief Industrial Automation Architect", [
        ("Status labels", "VERIFIED: reliable evidence read at source. PROPOSED: engineering recommendation. ASSUMPTION: not yet verified. TBD: decision required. BLOCKED: essential information missing. TESTED: shown on real hardware."),
        ("", "VERIFIED here means the need is proven, for example by the existing code. It does not mean the product meets it."),
        ("Verification", "I inspection, A analysis, T test, D demonstration."),
        ("Phase", "Roadmap phase in which the requirement is closed."),
        ("How to change", "Edit tools/register_data.py and run tools/build_registers.py. Fill 'Evidence' by hand only after a test or review; copy it back to the data file."),
    ], "AUD-001 to AUD-004, Risk_Register.xlsx, Development_Roadmap.xlsx")
    heads = ["ID", "Category", "Title", "Description", "Source", "Status", "Priority", "Owner (role)", "Verification", "Acceptance criteria", "Phase", "Evidence (link to record)"]
    ws = grid(wb, "Requirements", heads, [tuple(r) + (None,) for r in D.REQUIREMENTS], [10, 18, 26, 52, 24, 13, 9, 20, 11, 56, 8, 24], "D2")
    last = len(ids) + 1
    choices(ws, "F", LABELS, last)
    choices(ws, "G", ["Must", "Should", "Could"], last)
    for k, v in COLOURS.items():
        ws.conditional_formatting.add(f"F2:F{last}", CellIsRule(operator="equal", formula=[f'"{k}"'], fill=PatternFill("solid", bgColor=v)))
    cats = list(dict.fromkeys(r[1] for r in D.REQUIREMENTS))
    s = grid(wb, "Summary", ["Category"] + LABELS + ["Total"], [(c,) for c in cats] + [("Total",)], [24] + [13] * 7, "B2")
    n = len(cats)
    for r in range(2, n + 2):
        for c in range(2, 8):
            s.cell(r, c, f"=COUNTIFS(Requirements!$B$2:$B${last},$A{r},Requirements!$F$2:$F${last},{L(c)}$1)")
        s.cell(r, 8, f"=SUM(B{r}:G{r})")
    for c in range(2, 9):
        s.cell(n + 2, c, f"=SUM({L(c)}2:{L(c)}{n + 1})")
    for row in s.iter_rows(min_row=2, max_row=n + 2, min_col=1, max_col=8):
        for x in row:
            x.font = Font(name=F, size=10, bold=x.row == n + 2)
            if x.column > 1:
                x.number_format = "0;-0;-"
    s.auto_filter.ref = None
    wb.save(PM / "Requirements_Register.xlsx")


def risks():
    wb = Workbook()
    about(wb, "LCP-PM-004", "Risk Register", "Project owner", [
        ("Scale", "Likelihood and impact run from 1 (low) to 5 (high). Score is likelihood times impact."),
        ("Levels", "15 and above: High, needs an action before the next gate. 8 to 14: Medium. Below 8: Low."),
        ("Basis", "Scores are the architect's judgement. The owner and the reviewing engineer must confirm them."),
    ], "Project_Charter.md, Requirements_Register.xlsx")
    heads = ["ID", "Risk", "Cause", "Effect", "Likelihood (1-5)", "Impact (1-5)", "Score", "Level", "Response", "Owner (role)", "Status"]
    rows = [(a, b, c, d, l, i, f"=E{n}*F{n}", f'=IF(G{n}>=15,"High",IF(G{n}>=8,"Medium","Low"))', resp, own, st)
            for n, (a, b, c, d, l, i, resp, own, st) in enumerate(sorted(D.RISKS, key=lambda r: -r[4] * r[5]), 2)]
    ws = grid(wb, "Risks", heads, rows, [8, 28, 40, 36, 11, 10, 8, 10, 56, 22, 9])
    last = len(rows) + 1
    for r in range(2, last + 1):
        for c in (5, 6):
            ws.cell(r, c).font = Font(name=F, size=10, color="0000FF")
    for k, v in (("High", "FF9999"), ("Medium", "FFE699"), ("Low", "C6E0B4")):
        ws.conditional_formatting.add(f"H2:H{last}", CellIsRule(operator="equal", formula=[f'"{k}"'], fill=PatternFill("solid", bgColor=v)))
    wb.save(PM / "Risk_Register.xlsx")


PRED = {"0": [], "1": ["0"], "2": ["1"], "3": ["2"], "4": ["1"], "5": ["3", "4"], "6": ["4"], "7": ["3"], "8": ["4", "6"], "9": ["5", "6"], "10": ["7", "9"], "11": ["10"]}
PHASE_RISKS = {"0": "R-03, R-18", "1": "R-02, R-04, R-06, R-14, R-19", "2": "R-02, R-08, R-09, R-13", "3": "R-07, R-08, R-11, R-17", "4": "R-01, R-14, R-15", "5": "R-16",
               "6": "R-01, R-15", "7": "R-09, R-12", "8": "R-01, R-22", "9": "R-05, R-24", "10": "R-12, R-21, R-23", "11": "R-10, R-17, R-22"}

# (ID, task, role, working days low, high, depends on, deliverable, done when)
M1 = [
    ("M1-01", "Site survey: valves, drives, cables, basins, supplies", "Site engineer", 2, 5, "", "Site_Survey_Form.xlsx filled for every site", "Q-01, Q-02, Q-03 and Q-05 answered with photos of the labels"),
    ("M1-02", "Measure one valve of each type: current, inrush, resistance, inductance, opening and closing time", "Site engineer; electronics engineer", 3, 5, "M1-01", "Valve measurement record", "Values recorded with instrument names and dates"),
    ("M1-03", "Run the existing AquaFlow contract on the purchased Siemens S7-1215C with lamps as loads", "AquaFlow software team", 3, 10, "", "Contract test record", "Verify, Arm, Start, link loss and watchdog behave as the Python reference does"),
    ("M1-04", "Find and contract an electronics engineer with industrial 24 V and EMC experience", "Project owner", 15, 40, "", "Signed contract with rights to all design files", "Named reviewer for gate G2"),
    ("M1-05", "Written review of the fountain installation rules and of Ethiopian requirements", "Compliance reviewer", 10, 20, "M1-01", "Review letter", "Q-04 answered; EL-001 and HW-031 relabelled"),
    ("M1-06", "Buy the current standards: IEC 61131-2, IEC 61010-2-201, IEC 60364-7-702, ANSI E1.11, E1.20", "Compliance reviewer", 2, 10, "", "Standards on file", "Standards register lists edition and date"),
    ("M1-07", "Owner decisions D-003, D-004 and Q-15 to Q-21", "Project owner", 2, 5, "", "Signed decision log", "No open owner decision blocks phase 2"),
    ("M1-08", "Buy evaluation boards for the proposed microcontroller, computer module, output chips and housing samples", "Electronics engineer", 10, 30, "M1-07", "Parts on the bench", "Parts received and listed"),
    ("M1-09", "Trial: runtime core with ten instructions on PC and microcontroller; measure scan time and jitter", "Runtime engineer", 15, 30, "M1-08", "Trial report", "Same program gives the same result on both; jitter measured"),
    ("M1-10", "Trial: module bus with two evaluation boards; cable unplugged, errors injected", "Embedded engineer", 10, 20, "M1-08", "Trial report", "Outputs go off by themselves on bus silence"),
    ("M1-11", "Trial: output chip switching a real valve, with temperature and turn-off measurement", "Electronics engineer", 5, 10, "M1-02, M1-08", "Trial report", "HW-022, HW-027 can be set from measurements"),
    ("M1-12", "Requests for quotation to at least three board makers, after a confidentiality agreement", "Manufacturing engineer", 15, 30, "M1-07", "Quotations with dates", "Cost_Model.xlsx updated with real quotes"),
    ("M1-13", "Ask a customs broker and the bank: classification, duties, payment route", "Manufacturing engineer; project owner", 10, 20, "", "Written answers", "Q-20 and M18 closed"),
    ("M1-14", "Freeze the architecture and hold gate G1", "Automation architect; project owner", 3, 5, "M1-05, M1-09, M1-10, M1-11, M1-12, M1-13, M1-04", "Architecture documents version 1.0", "No TBD or BLOCKED item left that the first prototype needs"),
]


def roadmap():
    wb = Workbook()
    about(wb, "LCP-PM-005", "Development Roadmap", "Chief Industrial Automation Architect", [
        ("Basis", "Durations are ASSUMPTIONS: judgement, not quotes or a staffed plan. They assume the roles in the charter are filled when the phase starts."),
        ("Schedule", "Earliest start and finish are calculated from the durations and dependencies. Change the blue durations to see the effect."),
        ("First proof", "A real pump and real valves run at the end of phase 5 (gate G4), on the existing AquaFlow interface, before the new engineering software exists."),
        ("Budget", "Budget per phase is in 11_Procurement_Budget/Cost_Model.xlsx."),
    ], "Risk_Register.xlsx, First_Prototype_Scope.md, Cost_Model.xlsx")
    heads = ["Phase", "Name", "Main tasks", "Roles", "Deliverables", "Depends on", "Months, low", "Months, high", "Start, low (month)", "Finish, low", "Start, high (month)", "Finish, high", "Gate", "Acceptance", "Can overlap with", "Main risks"]
    rowof = {p[0]: i for i, p in enumerate(D.PHASES, 2)}
    rows = []
    for p in D.PHASES:
        n = rowof[p[0]]

        def start(col):
            q = PRED[p[0]]
            return 0 if not q else "=MAX(" + ",".join(f"{col}{rowof[x]}" for x in q) + ")"
        rows.append((int(p[0]), p[1], p[2], p[3], p[4], ", ".join(PRED[p[0]]) or "none", p[6], p[7], start("J"), f"=I{n}+G{n}", start("L"), f"=K{n}+H{n}", p[8], p[9], p[10], PHASE_RISKS[p[0]]))
    ws = grid(wb, "Phases", heads, rows, [7, 28, 48, 30, 36, 11, 9, 9, 10, 9, 10, 9, 10, 40, 22, 20])
    for r in range(2, len(rows) + 2):
        for c in range(7, 13):
            ws.cell(r, c).number_format = "0.0"
            ws.cell(r, c).font = Font(name=F, size=10, color="0000FF" if c < 9 else "000000")
    # month chart, one column per month, high case pale, low case dark
    g = wb.create_sheet("Timeline")
    g["A1"], g["B1"] = "Phase", "Name"
    months = 48
    for m in range(1, months + 1):
        g.cell(1, m + 2, m)
        g.column_dimensions[L(m + 2)].width = 3.2
    for i, p in enumerate(D.PHASES):
        for k, (case, s, f) in enumerate((("low", "I", "J"), ("high", "K", "L"))):
            r = 2 + i * 2 + k
            n = rowof[p[0]]
            g.cell(r, 1, int(p[0]))
            g.cell(r, 2, f"{p[1]} ({case})")
            for m in range(1, months + 1):
                g.cell(r, m + 2, f'=IF(AND({m}>Phases!${s}${n},{m - 1}<Phases!${f}${n}),1,0)').number_format = ";;;"
    last = 1 + 2 * len(D.PHASES)
    rng = f"C2:{L(months + 2)}{last}"
    g.conditional_formatting.add(rng, FormulaRule(formula=["AND(C2=1,MOD(ROW(),2)=0)"], fill=PatternFill("solid", bgColor="1F6F8B")))
    g.conditional_formatting.add(rng, FormulaRule(formula=["AND(C2=1,MOD(ROW(),2)=1)"], fill=PatternFill("solid", bgColor="9CC9D8")))
    for row in g.iter_rows(min_row=1, max_row=last, max_col=months + 2):
        for x in row:
            x.font = Font(name=F, size=9, bold=x.row == 1)
    g.column_dimensions["A"].width = 7
    g.column_dimensions["B"].width = 48
    g.freeze_panes = "C2"
    g.page_setup.orientation = "landscape"
    g.page_setup.fitToWidth, g.page_setup.fitToHeight = 1, 0
    g.sheet_properties.pageSetUpPr.fitToPage = True
    ids = {t[0] for t in M1}
    assert all(d in ids for t in M1 for d in t[5].split(", ") if d)
    m = grid(wb, "Milestone M1", ["ID", "Task", "Role", "Working days, low", "Working days, high", "Depends on", "Deliverable", "Done when", "Person", "Status"],
             [t + (None, "Not started") for t in M1], [9, 52, 28, 10, 10, 22, 36, 48, 18, 14])
    for r in range(2, len(M1) + 2):
        for c in (4, 5):
            m.cell(r, c).font = Font(name=F, size=10, color="0000FF")
        m.cell(r, 9).fill = INPUT
        m.cell(r, 10).fill = INPUT
    choices(m, "J", ["Not started", "Running", "Done", "Blocked"], len(M1) + 1)
    wb.save(PM / "Development_Roadmap.xlsx")


def survey():
    wb = Workbook()
    about(wb, "LCP-PM-006", "Site Survey Form", "Site engineer", [
        ("How to fill", "Fill the yellow cells, one row for each type of valve, drive or cable run. The grey row is an example with made-up values: do not use it as data."),
        ("Photos", "Photograph every label and write the file name in the last column."),
        ("Safety", "Switch off and lock the supply before you touch terminals. Only a qualified electrician measures on live parts."),
        ("Why", "The answers decide the output module. Without them the design cannot start (AUD-004, Q-01 to Q-05)."),
    ], "AUD-004, First_Prototype_Scope.md")
    forms = {
        "Sites": (["Site", "Town", "Number of valves", "Number of pumps", "Do people enter the water? (yes/no)", "Altitude (m)", "Highest cabinet temperature (deg C)", "Emergency stop fitted? (yes/no)", "Date", "Surveyed by", "Photo file"],
                  ["EXAMPLE site", "Addis Ababa", 64, 7, "no", 2350, 45, "yes", "2027-01-10", "A. Example", "site1.jpg"]),
        "Valves": (["Site", "Valve maker and model", "Quantity", "Pipe size", "Label voltage (V)", "AC or DC", "Label power (W or VA)", "Coil resistance (ohm)", "Steady current (A)", "Peak current at switch-on (A)", "Coil inductance (H)", "Direct or pilot operated", "Opening time (ms)", "Closing time (ms)", "Smallest pressure (bar)", "Photo file"],
                   ["EXAMPLE site", "Example V-1", 64, "G 1", 24, "DC", 12, 48, 0.5, 0.5, 0.4, "pilot", 100, 200, 0.3, "valve1.jpg"]),
        "Pump drives": (["Site", "Pump power (kW)", "Drive maker and model", "Supply (V, phases)", "Speed signal now (0-10 V, 4-20 mA, Modbus, other)", "Modbus RTU port? (yes/no)", "Safe torque off input? (yes/no)", "Lowest speed (Hz)", "Highest speed (Hz)", "Photo file"],
                        ["EXAMPLE site", 7.5, "Example D-1", "380, 3", "Modbus", "yes", "no", 20, 50, "drive1.jpg"]),
        "Cables and supplies": (["Site", "From", "To", "Length (m)", "Wire size (mm2)", "Number of wires", "Shield? (yes/no)", "Supply voltage (V)", "Supply rating (A)", "Supply output earthed? (yes/no)", "Photo file"],
                                ["EXAMPLE site", "Cabinet 1", "Valve box A", 35, 1.5, 9, "no", 24, 20, "no", "cable1.jpg"]),
    }
    for name, (heads, ex) in forms.items():
        ws = grid(wb, name, heads, [ex] + [[None] * len(heads) for _ in range(15)], [16] + [17] * (len(heads) - 1), "B2")
        ws.row_dimensions[1].height = 54
        for row in ws.iter_rows(min_row=2, max_row=17, max_col=len(heads)):
            for x in row:
                x.fill = EXAMPLE if x.row == 2 else INPUT
                x.font = Font(name=F, size=10, italic=x.row == 2, color="0000FF")
        ws.auto_filter.ref = None
    if (PM / "Site_Survey_Form.xlsx").exists():
        print("Site_Survey_Form.xlsx exists and may hold site data: not overwritten")
    else:
        wb.save(PM / "Site_Survey_Form.xlsx")


if __name__ == "__main__":
    requirements(); risks(); roadmap(); survey()
    print("requirements", len(D.REQUIREMENTS), "risks", len(D.RISKS), "phases", len(D.PHASES), "M1 tasks", len(M1))
    try:
        import cost_model
    except ImportError:
        print("cost_model.py not present yet")
    else:
        cost_model.build()
