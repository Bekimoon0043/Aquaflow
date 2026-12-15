"""Build 11_Procurement_Budget/Cost_Model.xlsx. Every total is a formula; every input names its evidence."""
from openpyxl import Workbook
from openpyxl.formatting.rule import CellIsRule
from openpyxl.styles import Font, PatternFill

from build_registers import F, INPUT, PM, about, grid

BLUE = Font(name=F, size=10, color="0000FF")
BLACK = Font(name=F, size=10)
GREEN = Font(name=F, size=10, color="008000")
BOLD = Font(name=F, size=10, bold=True)
USD = '$#,##0;($#,##0);-'
USD2 = '$#,##0.00;($#,##0.00);-'
OWN = "Own judgement, no outside source"
NOTE = "research_notes: manufacturing_path_and_costs.md"

# (category, item, unit, unit low, unit high, qty A, qty B, qty C, evidence type, source, evidence date, missing). Quantities may be formulas on Inputs.
A, B, C = "Inputs!$C$4", "Inputs!$D$4", "Inputs!$E$4"
bA, bB, bC = "Inputs!$C$6", "Inputs!$D$6", "Inputs!$E$6"
mA, mB, mC = "Inputs!$C$7", "Inputs!$D$7", "Inputs!$E$7"
ROWS = [
    ("Engineering design", "Electronics engineer: schematic, layout, bring-up", "hour", 50, 120, 800, 1000, 300, "ESTIMATE", "Hourly range from marketplace and vendor pages (" + NOTE + "); hours are own judgement", "2026-12", "Offers from engineers"),
    ("Engineering design", "Mechanical engineer: housing fit, drawings", "hour", 50, 120, 80, 200, 80, "ESTIMATE", "As above", "2026-12", "Offers"),
    ("Engineering design", "Independent reviews: electrical, safety, installation rules", "hour", 80, 200, 80, 120, 40, "ESTIMATE", "Hourly range: Tektronix page (" + NOTE + ")", "2026-12", "Offers"),
    ("Firmware", "Embedded engineer: boot, drivers, bus, module firmware", "hour", 50, 120, 800, 1000, 400, "ESTIMATE", "Hourly range as above; hours are own judgement", "2026-12", "Offers; or salary if hired"),
    ("Firmware", "Runtime core by own staff", "hour", None, None, 1500, 1500, 500, "NOT PRICED", "Hours are own judgement", "", "LuxuryCon salary cost per hour"),
    ("Software", "Compiler, Studio and AquaFlow integration by own staff", "hour", None, None, 800, 4000, 8000, "NOT PRICED", "Hours are own judgement", "", "LuxuryCon salary cost per hour"),
    ("Hardware prototypes", "Evaluation boards, sample parts, sample housings", "lot", 1000, 3000, 1, 0, 0, "ESTIMATE", OWN, "2026-12", "Shopping list after D-006 to D-009"),
    ("PCB manufacturing", "Bare boards, 4 to 6 layers", "board", 10, 40, bA, bB, bC, "ESTIMATE", OWN + "; one European maker starts at EUR 14.20", "2026-12", "Quotes on real board files"),
    ("Electronic components", "Linux computer module", "piece", 67.5, 102.5, A, B, C, "PUBLISHED", "Raspberry Pi Compute Module 5 list price, used as example until D-008", "2026-12", "Chosen variant and quantity price"),
    ("Electronic components", "Other parts, average per board", "board", 25, 90, bA, bB, bC, "ESTIMATE", "Key chips priced in controller-family/data/key-parts.csv; the rest is own judgement", "2026-12", "Full parts list"),
    ("Assembly", "Set-up per board type and order", "board type", 165, 290, 2, 7, 5, "PUBLISHED", "Calculated from JLCPCB price page (" + NOTE + ")", "2026-12", "Quote"),
    ("Assembly", "Mounting, inspection and coating per board", "board", 20, 80, bA, bB, bC, "ESTIMATE", "RayPCB blog range for 10 to 100 pieces; coating not listed", "2026-12", "Quote including coating and board test"),
    ("Enclosures", "DIN-rail housing with bus connector and terminals", "module", 15, 60, mA, mB, mC, "ESTIMATE", "Derived from distributor listings (" + NOTE + ")", "2026-12", "Quote for the chosen family"),
    ("Testing", "Test jig per module type", "jig", 500, 3000, 2, 4, 1, "ESTIMATE", NOTE, "2026-12", "Jig design"),
    ("Testing", "Bench rig and test cabinet with bought safety relay", "lot", 2000, 6000, 1, 1, 0, "ESTIMATE", OWN, "2026-12", "Parts list"),
    ("Testing", "Measuring instruments and calibrator", "lot", None, None, 1, 0, 0, "NOT PRICED", "No price found (RE-03)", "", "Dealer quotes"),
    ("Certification", "EMC laboratory, trial and formal days", "day", 1000, 10000, 0, 3, 8, "PUBLISHED", "Keysight and Tektronix pages, general range (" + NOTE + ")", "2026-12", "Laboratory quotes; days are own judgement"),
    ("Certification", "Compliance consultant, technical file", "lot", "=8000*Inputs!$C$12", "=15000*Inputs!$C$12", 0, 0, 1, "PUBLISHED", "EcoComply page: EUR 8,000 to 15,000", "2026-12", "Quote; target markets"),
    ("Certification", "Network address block (IEEE MA-S)", "block", 910, 910, 0, 1, 0, "PUBLISHED", "IEEE Standards Support; price rises after 2026-12-31", "2026-01", "New 2027 price"),
    ("Certification", "Standards documents", "lot", None, None, 1, 0, 0, "NOT PRICED", "", "", "IEC and ANSI shop prices"),
    ("Quality control", "Supplier check, first-article inspection", "lot", 500, 2500, 1, 1, 2, "ESTIMATE", OWN, "2026-12", "Inspection firm quote"),
    ("Quality control", "Lawyer: confidentiality agreement and trademark in China", "lot", None, None, 1, 0, 0, "NOT PRICED", "", "", "Law firm quote"),
    ("Local assembly", "Workshop: ESD protection, tools, programming stations", "lot", 2000, 8000, 1, 1, 1, "ESTIMATE", OWN, "2026-12", "Local shopping list"),
    ("Local assembly", "Technician time", "hour", None, None, f"=2*{mA}", f"=1.5*{mB}", f"=0.75*{mC}", "NOT PRICED", "Hours per module are own judgement", "", "Wage cost per hour"),
    ("Shipping", "Air freight China to Addis Ababa (at least $80)", "kg", 5, 10, f"={mA}*Inputs!$C$8+8", f"={mB}*Inputs!$C$8", f"={mC}*Inputs!$C$8", "ESTIMATE", "Forwarder pages: USD 4.50 to 10.35 per kg (RE-03)", "2026-11", "Forwarder quote"),
]
GOODS = {"Hardware prototypes", "PCB manufacturing", "Electronic components", "Assembly", "Enclosures", "Shipping"}


def style(ws, r, c, font=BLACK, fmt=None, fill=None):
    x = ws.cell(r, c)
    x.font = font
    if fmt:
        x.number_format = fmt
    if fill:
        x.fill = fill


def build():
    wb = Workbook()
    about(wb, "LCP-BUD-001", "Cost Model", "Project owner; Manufacturing and Supply Chain Lead", [
        ("Read this first", "There is NO supplier quote in this model. Every figure is a published price or an estimate. Do not use it for a contract or a loan."),
        ("Currency", "US dollars. Euro prices use the rate on the Inputs sheet."),
        ("Scenarios", "A: smallest working prototype (HEAD and DO-16). B: validation batch of the whole module family. C: small commercial batch, each set sized for a 64-valve fountain. Each scenario is the extra money after the one before it."),
        ("Not in the totals", "Lines marked NOT PRICED count as zero: own staff, technicians, instruments, standards, lawyer. The true cost is higher than the totals."),
        ("Colours", "Blue: input you can change. Yellow: key assumption. Black: formula. Green: value from another sheet."),
        ("Evidence types", "QUOTE: written supplier offer (none yet). PUBLISHED: price seen on a public page, some only in search results. ESTIMATE: own judgement. NOT PRICED: no evidence."),
    ], "RE-02, RE-03, RE-04, Manufacturing_Responsibility_Matrix.md, Development_Roadmap.xlsx")

    i = grid(wb, "Inputs", ["Input", "Unit", "A Prototype", "B Validation", "C Commercial", "Basis"], [
        (None,) * 6, ("Batch",) + (None,) * 5,
        ("Number of sets", "sets", 5, 20, 100, "Own choice. The owner should change C to the expected yearly sales (AUD-004, Q-15)"),
        ("Boards per set", "boards", 2, 7, 8, "A: HEAD-RT and DO-16 (bought processor carrier). B: two HEAD boards and five modules. C: two HEAD boards, four DO-16, one DI-16, one PWR-MON"),
        ("Boards in batch", "boards", "=C4*C5", "=D4*D5", "=E4*E5", "Formula"),
        ("Housings in batch", "modules", "=C4*2", "=D4*6", "=E4*7", "Formula: one HEAD housing plus the I/O modules"),
        ("Weight per module, packed", "kg", 0.4, None, None, "Own judgement; weigh the first samples"),
        ("Contingency, low case", "%", 0.15, 0.15, 0.1, "Own judgement"),
        ("Contingency, high case", "%", 0.3, 0.3, 0.2, "Own judgement"),
        ("Bank charge for foreign currency", "%", 0.04, None, None, "Upper limit set by the National Bank of Ethiopia, 2025-05-21 (RE-03); applied in both cases"),
        ("US dollars per euro", "rate", 1.15, None, None, "Planning value, not today's rate. Check before use"),
    ], [34, 10, 14, 14, 14, 80], "C2")
    for r in range(4, 13):
        for c in (3, 4, 5):
            v = i.cell(r, c).value
            if v is not None:
                f = isinstance(v, str)
                style(i, r, c, BLACK if f else BLUE, "0%" if r in (9, 10, 11) else ("0.00" if r in (8, 12) else "#,##0"), None if f else INPUT)
    i.cell(3, 1).font = BOLD
    i.auto_filter.ref = None

    t = grid(wb, "Import tax", ["Charge", "Rate, low case", "Rate, high case", "Counted on", "Low, per 100 of value", "High, per 100 of value", "Evidence"], [
        ("Customs duty", 0.05, 0.30, "Value with freight and insurance", "=100*B2", "=100*C2", "2019 tariff book: heading 8537 (5 %) against 9032 (30 %). NOT confirmed for 2026. Needs a customs ruling"),
        ("VAT", 0.15, 0.15, "Value + duty", "=(100+E2)*B3", "=(100+F2)*C3", "trade.gov, 2024-01-18, read"),
        ("Surtax", 0.10, 0.10, "Value + duty + VAT", "=(100+E2+E3)*B4", "=(100+F2+F3)*C4", "PwC, 2025-12, seen in search result only"),
        ("Advance income tax", 0.03, 0.03, "Value", "=100*B5", "=100*C5", "PwC, 2025-12-18, seen in search result only"),
        ("Social welfare levy", 0, 0.03, "Value", "=100*B6", "=100*C6", "EY, 2022. May not apply together with the surtax, so the low case has none"),
        ("Total cash at the border", None, None, None, "=SUM(E2:E6)", "=SUM(F2:F6)", "VAT and advance tax may come back later through the tax return; the accountant must confirm"),
        ("Cost if VAT and advance tax are recovered", None, None, None, "=E7-E3-E5", "=F7-F3-F5", "Formula"),
    ], [40, 14, 14, 34, 16, 16, 80], "B2")
    for r in range(2, 9):
        for c in (2, 3):
            style(t, r, c, BLUE, '0.0%;-0.0%;-', INPUT if r == 2 else None)
        for c in (5, 6):
            style(t, r, c, BOLD if r > 6 else BLACK, "0.00;-0.00;-")
    t.auto_filter.ref = None

    heads = ["Category", "Item", "Unit", "Unit cost, low ($)", "Unit cost, high ($)", "Qty A", "Qty B", "Qty C", "A low ($)", "A high ($)", "B low ($)", "B high ($)", "C low ($)", "C high ($)", "Evidence type", "Source", "Evidence date", "Missing"]
    rows = []
    for r, x in enumerate(ROWS, 2):
        q = [("=" + v if isinstance(v, str) and not v.startswith("=") else v) for v in x[5:8]]
        rows.append((x[0], x[1], x[2], x[3], x[4], *q, f"=F{r}*$D{r}", f"=F{r}*$E{r}", f"=G{r}*$D{r}", f"=G{r}*$E{r}", f"=H{r}*$D{r}", f"=H{r}*$E{r}", *x[8:]))
    ws = grid(wb, "Costs", heads, rows, [22, 44, 11, 12, 12, 9, 9, 9, 12, 12, 12, 12, 12, 12, 13, 48, 11, 34], "C2")
    last = len(rows) + 1
    ship = last
    for k, lo, hi in (("F", "I", "J"), ("G", "K", "L"), ("H", "M", "N")):
        ws[f"{lo}{ship}"] = f"=MAX(80,{k}{ship}*$D{ship})"
        ws[f"{hi}{ship}"] = f"=MAX(80,{k}{ship}*$E{ship})"
    for r in range(2, last + 1):
        for c in (4, 5):
            style(ws, r, c, BLACK if isinstance(ws.cell(r, c).value, str) else BLUE, USD2)
        for c in (6, 7, 8):
            style(ws, r, c, GREEN if isinstance(ws.cell(r, c).value, str) else BLUE, "#,##0;-#,##0;-")
        for c in range(9, 15):
            style(ws, r, c, BLACK, USD)
    for k, v in (("QUOTE", "A9D08E"), ("PUBLISHED", "DDEBF7"), ("ESTIMATE", "FFE699"), ("NOT PRICED", "FF9999")):
        ws.conditional_formatting.add(f"O2:O{last}", CellIsRule(operator="equal", formula=[f'"{k}"'], fill=PatternFill("solid", bgColor=v)))

    cats = list(dict.fromkeys(x[0] for x in ROWS))
    order = [c for c in cats if c not in GOODS] + [c for c in cats if c in GOODS]
    n0 = len(cats) - len([c for c in cats if c in GOODS])
    s = grid(wb, "Summary", ["US dollars", "A low", "A high", "B low", "B high", "C low", "C high"], [(c,) for c in order], [58] + [14] * 6, "B2")
    n = len(order)
    gl = "IJKLMN"
    for r in range(2, n + 2):
        for c in range(2, 8):
            k = gl[c - 2]
            s.cell(r, c, f"=SUMIFS(Costs!${k}$2:${k}${last},Costs!$A$2:$A${last},$A{r})")
            style(s, r, c, GREEN, USD)
    g1, g2 = 2 + n0, n + 1
    labels = ["Goods sent from China, value with freight", "Import taxes, cash at the border", "Bank charge for foreign currency", "Subtotal", "Contingency", "Total of this scenario (priced lines only)", "Running total from the start", "Goods with tax and bank charge, per set", "Own staff hours not in the total"]
    b = n + 2
    for k, lab in enumerate(labels):
        s.cell(b + k, 1, lab).font = BOLD if k in (3, 5, 6, 7) else BLACK
    for c in range(2, 8):
        col = "ABCDEFGH"[c - 1]
        hi = c % 2
        inp = "CDE"[(c - 2) // 2]
        q = "FGH"[(c - 2) // 2]
        s.cell(b, c, f"=SUM({col}{g1}:{col}{g2})")
        s.cell(b + 1, c, f"={col}{b}*'Import tax'!${'F' if hi else 'E'}$7/100")
        s.cell(b + 2, c, f"={col}{b}*Inputs!$C$11")
        s.cell(b + 3, c, f"=SUM({col}2:{col}{g2})+{col}{b + 1}+{col}{b + 2}")
        s.cell(b + 4, c, f"={col}{b + 3}*Inputs!${inp}${10 if hi else 9}")
        s.cell(b + 5, c, f"={col}{b + 3}+{col}{b + 4}")
        s.cell(b + 6, c, f"={col}{b + 5}" + (f"+{'ABCDEFGH'[c - 3]}{b + 6}" if c > 3 else ""))
        s.cell(b + 7, c, f"=({col}{b}+{col}{b + 1}+{col}{b + 2})/Inputs!${inp}$4")
        s.cell(b + 8, c, f'=SUMIFS(Costs!${q}$2:${q}${last},Costs!$O$2:$O${last},"NOT PRICED",Costs!$C$2:$C${last},"hour")')
        for k in range(9):
            style(s, b + k, c, BOLD if k in (3, 5, 6, 7) else BLACK, "#,##0" if k == 8 else USD)
    s.auto_filter.ref = None

    tot = b + 5
    share = [("0", "Audit and requirements", .02, 0, 0), ("1", "Architecture and feasibility", .13, 0, 0), ("2", "HEAD and DO-16 design", .35, 0, 0), ("3", "First boards in China", .15, 0, 0), ("4", "Firmware and runtime", .25, 0, 0), ("5", "Assembly and test in Ethiopia", .10, 0, 0),
             ("6", "AquaFlow integration", 0, .05, 0), ("7", "Other modules", 0, .85, 0), ("8", "Full engineering software", 0, 0, 0), ("9", "Fountain pilot", 0, .10, 0), ("10", "Validation and certification", 0, 0, .45), ("11", "Commercial manufacturing", 0, 0, .55)]
    p = grid(wb, "By phase", ["Phase", "Name", "Share of A", "Share of B", "Share of C", "Budget low ($)", "Budget high ($)", "Note"],
             [(int(a), m, x, y, z, f"=C{r}*Summary!$B${tot}+D{r}*Summary!$D${tot}+E{r}*Summary!$F${tot}", f"=C{r}*Summary!$C${tot}+D{r}*Summary!$E${tot}+E{r}*Summary!$G${tot}",
               "Own staff only: see hours on the Summary sheet" if a == "8" else "Shares are own judgement") for r, (a, m, x, y, z) in enumerate(share, 2)] + [("", "Total", "=SUM(C2:C13)", "=SUM(D2:D13)", "=SUM(E2:E13)", "=SUM(F2:F13)", "=SUM(G2:G13)", "Shares must add up to 100 %")],
             [8, 34, 12, 12, 12, 16, 16, 44])
    for r in range(2, 15):
        for c in (3, 4, 5):
            style(p, r, c, BOLD if r == 14 else BLUE, "0%;-0%;-")
        for c in (6, 7):
            style(p, r, c, BOLD if r == 14 else BLACK, USD)
    p.auto_filter.ref = None

    k = grid(wb, "Own housing break-even", ["Own housing mould", "Low", "High", "Basis"], [
        ("Mould cost ($)", 10000, 25000, "Own estimate from a mould maker's 2026 price table (" + NOTE + ")"),
        ("Saving per module ($)", 20, 10, "Own estimate. Best case stands in the low column"),
        ("Modules needed to pay it back", '=IF(B3=0,"n/a",B2/B3)', '=IF(C3=0,"n/a",C2/C3)', "Formula. Below this number, catalogue housings cost less"),
    ], [34, 14, 14, 80], "B2")
    for c in (2, 3):
        style(k, 2, c, BLUE, USD); style(k, 3, c, BLUE, USD); style(k, 4, c, BOLD, "#,##0")
    k.auto_filter.ref = None
    out = PM.parent / "11_Procurement_Budget"
    out.mkdir(exist_ok=True)
    wb._sheets = [wb[x] for x in ("About", "Summary", "Costs", "Inputs", "Import tax", "By phase", "Own housing break-even")]
    wb.save(out / "Cost_Model.xlsx")
    print("cost lines", len(ROWS))


if __name__ == "__main__":
    build()
