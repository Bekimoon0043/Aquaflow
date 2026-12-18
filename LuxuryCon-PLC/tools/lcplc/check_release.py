"""Release consistency checker LC-C24 / LC-C60.   python check_release.py      Exit code 1 on any failure.

Fails if any of these disagree or are missing:
  1. refdes, MPN and quantity between the schematic (KiCad BOM export), the release BOM, the pick-and-place file, the schematic PDF
     and the product BOM of 02_Hardware_Engineering/BOM
  2. processor pin names between the CubeMX .ioc files and the KiCad netlists
  3. ratings between the specification tables (compact.py, c60.py) and the calculations, and test limits against the calculations
  4. evidence labels: every BOM line and every calculation row has one; every generated document has a status line
  5. any TBD without an owner in the documents of this release
Scope: the LC-C24 / LC-C60 release (P2). The older module family (P1 BOMs of other modules) is not checked."""
import csv
import glob
import os
import re
import sys

H = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, H)
sys.path.insert(0, os.path.join(H, "calc"))
sys.path.insert(0, os.path.join(H, "kicad"))
import build as KB  # noqa: E402
import c60  # noqa: E402
import compact  # noqa: E402
import power_thermal as PT  # noqa: E402
import release_data as RD  # noqa: E402
import schematic_values as SV  # noqa: E402

ROOT = os.path.abspath(os.path.join(H, "..", ".."))
EXP = os.path.join(ROOT, "03_PCB_Design", "KiCad", "export")
REL = os.path.join(ROOT, "release")
BOARDS = {"LC-C24R": ("A-C24R", "B-C24", "C-LCBUS"), "LC-C24T": ("A-C24T", "B-C24", "C-LCBUS"), "LC-C60R": ("A-C60R", "B60", "C-LCBUS"), "LC-C60T": ("A-C60T", "B60", "C-LCBUS")}
ALLB = ("A-C24R", "A-C24T", "A-C60R", "A-C60T", "B-C24", "B60", "C-LCBUS")
LABEL = re.compile(r"READ|EXTRACT|CALC|ASSUMPTION|PROPOSED|NOT VERIFIED|CODE RULE|TBD|PHOTO|\.md\b|RE-\d+|DP-\d+|data sheet|maker", re.I)
n_ok = n_bad = 0


def say(ok, text):
    global n_ok, n_bad
    n_ok += bool(ok)
    n_bad += not ok
    print(("ok    " if ok else "FAIL  ") + text)


def rows(f):
    return list(csv.DictReader(open(f, encoding="utf-8-sig")))


def expand(t):
    out = []
    for part in re.split(r"[ ,]+", t.strip()):
        m = re.match(r"^([A-Z]+)(\d+)-([A-Z]*)(\d+)$", part)
        if m:
            out += [f"{m.group(1)}{k}" for k in range(int(m.group(2)), int(m.group(4)) + 1)]
        elif part:
            out.append(part)
    return out


# ------------------------------------------------------------------ 1. designators, MPN, quantity
def check_parts():
    print("== 1. designators, MPN and quantity")
    import pymupdf
    mpn_of = {}
    for b in ALLB:
        sch = {}
        for r in rows(os.path.join(EXP, b, f"{b}_BOM.csv")):
            for x in r["Reference"].split(","):
                sch[x] = r["MPN"]
        rel = {}
        relf = os.path.join(REL, f"{b}_P2", "assembly", f"{b}_BOM.csv")
        for r in rows(relf):
            refs = r["Refdes"].split()
            say(int(r["Qty"]) == len(refs), f"{b}: BOM line {r['Line']} quantity {r['Qty']} equals its {len(refs)} designators") if int(r["Qty"]) != len(refs) else None
            for x in refs:
                rel[x] = (r["MPN"], bool(r["DNP"]))
        cpl = {r["Designator"] for r in rows(os.path.join(REL, f"{b}_P2", "assembly", f"{b}_CPL.csv"))}
        d1 = sorted(set(sch) ^ set(rel))
        say(not d1, f"{b}: schematic and release BOM name the same {len(sch)} designators{' ' + str(d1[:8]) if d1 else ''}")
        d2 = sorted(x for x in sch if x in rel and sch[x] != rel[x][0])
        say(not d2, f"{b}: MPN equal in schematic and release BOM{' ' + str(d2[:8]) if d2 else ''}")
        fit = {x for x, (m, dnp) in rel.items() if not dnp}
        say(fit == cpl, f"{b}: pick-and-place = BOM without DNP ({len(cpl)} parts){' ' + str(sorted(fit ^ cpl)[:8]) if fit != cpl else ''}")
        text = " ".join(p.get_text() for p in pymupdf.open(os.path.join(EXP, b, f"{b}_schematic.pdf")))
        words = set(re.findall(r"\b[A-Z]{1,3}\d{1,3}\b", text))
        miss = sorted(x for x in sch if x not in words)
        say(not miss, f"{b}: every designator is printed in the schematic PDF{' missing ' + str(miss[:8]) if miss else ''}")
        for x, (m, dnp) in rel.items():
            mpn_of.setdefault(x + "@" + b, m)
    for code, bs in BOARDS.items():
        prod = {}
        for r in rows(os.path.join(ROOT, "02_Hardware_Engineering", "BOM", f"BOM-{code}.csv")):
            for x in expand(r["Ref"]):
                if re.match(r"^[A-Z]+\d+$", x):
                    prod.setdefault(x, set()).add(r["Part"])       # a terminal and its field plug share the designator
        brd = {}
        for b in bs:
            for r in rows(os.path.join(REL, f"{b}_P2", "assembly", f"{b}_BOM.csv")):
                if not r["DNP"]:
                    for x in r["Refdes"].split():
                        brd.setdefault(x, set()).add(r["MPN"])
        wrong = sorted(x for x in prod if x in brd and not prod[x] & brd[x])
        miss = sorted(x for x in prod if x not in brd)
        say(not wrong and not miss, f"{code}: product BOM ({len(prod)} designators) agrees with the board BOMs{' MPN differ ' + str(wrong[:8]) if wrong else ''}{' not on a board ' + str(miss[:8]) if miss else ''}")


# ------------------------------------------------------------------ 2. .ioc against netlist
def nets_of(b):
    t = open(os.path.join(EXP, b, b + ".net"), encoding="utf-8").read()
    out = {}
    for net in re.split(r"\n\s*\(net ", t)[1:]:
        name = re.search(r'\(name "([^"]+)"', net).group(1).split("/")[-1]
        out[name] = {(r, p) for r, p in re.findall(r'\(node \(ref "([^"]+)"\) \(pin "([^"]+)"', net)}
    return out


def check_ioc():
    print("== 2. processor pins: .ioc files against the KiCad netlists")
    for b, ioc in (("B-C24", "LC-C24"), ("B60", "LC-C60")):
        pins = KB.ioc_pins(ioc)
        mcu = {p: n for n, x in nets_of(b).items() for r, p in x if r == "U10"}
        diff = [f"{n}: .ioc {p}, netlist {mcu.get(p)}" for n, p in pins.items() if mcu.get(p) != n]
        say(not diff, f"{b}: {len(pins)} labelled pins of {ioc}.ioc have the same net name in the netlist{' ' + str(diff[:6]) if diff else ''}")


# ------------------------------------------------------------------ 3. ratings
def spec(mod, key):
    s = dict(mod.SPEC) if isinstance(mod.SPEC, list) else mod.SPEC
    return s[key]


def amps(text, label):
    m = re.search(label + r"\D{0,25}?([\d.]+) A", text)
    return float(m.group(1)) if m else None


def check_ratings():
    print("== 3. ratings: specification against calculations")
    c24 = dict(compact.SPEC)
    sens = c24["Sensor supply"]
    say(amps(sens, "mains variants") == PT.VAR["LC-C24R"]["sensor"] == PT.VAR["LC-C60R"]["sensor"], f"sensor supply R variants: spec {amps(sens, 'mains variants')} A = power_thermal {PT.VAR['LC-C24R']['sensor']} A")
    say(amps(sens, "24 V DC variants") == PT.VAR["LC-C24T"]["sensor"] == PT.VAR["LC-C60T"]["sensor"], f"sensor supply T variants: spec {amps(sens, '24 V DC variants')} A = power_thermal {PT.VAR['LC-C24T']['sensor']} A")
    say(amps(c24["Expansion"], "C24T") == PT.VAR["LC-C24T"]["sys"], f"module supply C24T: spec {amps(c24['Expansion'], 'C24T')} A = power_thermal {PT.VAR['LC-C24T']['sys']} A")
    t60 = open(os.path.join(H, "c60.py"), encoding="utf-8").read()
    m = re.search(r"Module supply 24V_SYS: C60R ([\d.]+) A, C60T ([\d.]+) A", t60)
    say(m and float(m.group(1)) == PT.VAR["LC-C60R"]["sys"] and float(m.group(2)) == PT.VAR["LC-C60T"]["sys"], f"module supply C60R / C60T: spec {m.groups() if m else None} = power_thermal {PT.VAR['LC-C60R']['sys']} / {PT.VAR['LC-C60T']['sys']} A")
    for key, code, what in (("U1_R", "LC-C24R", "sensor"), ("U1_T", "LC-C24T", "sensor"), ("U2_C60R", "LC-C60R", "sys"), ("U2_T", "LC-C24T", "sys")):
        say(abs(SV.EF[key][2] - PT.VAR[code][what]) < 1e-9, f"eFuse {key}: design load {SV.EF[key][2]} A = rated {what} {PT.VAR[code][what]} A")
    sv = open(os.path.join(ROOT, "05_Engineering_Calcs", "schematic_values.md"), encoding="utf-8").read()
    for key in SV.EF:
        m = re.search(rf"\| {key} \| Limit, circuit breaker, IMON \| [^|]+\| ([\d.]+) A, ([\d.]+) A;", sv)
        say(m and float(m.group(1)) > SV.EF[key][2], f"eFuse {key}: current limit {m.group(1) if m else '?'} A above the load {SV.EF[key][2]} A")
    import relay_route as RR
    for w, i, name in ((RR.W_COM, 8.0, "relay common"), (RR.W_OUT, 2.0, "relay output")):
        area = (w / 0.0254) * (0.070 / 0.0254)          # mil^2, 70 um copper
        cap = 0.048 * 20 ** 0.44 * area ** 0.725        # IPC-2221 outer layer, 20 K rise (formula from memory: ASSUMPTION)
        say(cap >= i, f"{name}: {w} mm in 70 um copper carries {cap:.1f} A at 20 K rise (IPC-2221, ASSUMPTION), spec {i:g} A")
    for t in (c24["Outputs C24R"], t60):
        say("8 A per common" in t and "2 A" in t, "relay ratings in the specification: 2 A per output, 8 A per common")
    an = open(os.path.join(ROOT, "05_Engineering_Calcs", "analog.md"), encoding="utf-8").read()
    m = re.search(r"\*\*Worst case sum\*\* \| \*\*([\d.]+)\*\* \| \*\*([\d.]+)\*\*", an)
    sp = re.search(r"\+/-([\d.]+) % at 25 degC, \+/-([\d.]+) % over temperature", c24["Analog inputs"])
    say(m and sp and float(m.group(1)) <= float(sp.group(1)) and float(m.group(2)) <= float(sp.group(2)), f"analog accuracy: CALC {m.groups() if m else '?'} % within spec {sp.groups() if sp else '?'} %")
    for prod in ("C24", "C60"):
        pt = open(os.path.join(ROOT, "09_Testing_Validation", f"PT-SPEC-{prod}.md"), encoding="utf-8").read()
        for code in [c for c in SV.ID if prod in c]:
            v = 3.3 * SV.ID[code] / (10e3 + SV.ID[code])
            say(f"{code}: {v:.2f} V CALC" in pt, f"PT-SPEC-{prod}: BOARD_ID limit of {code} uses the CALC value {v:.2f} V")
        ins = open(os.path.join(ROOT, "05_Engineering_Calcs", "insulation.md"), encoding="utf-8").read()
        rt = {r.split("|")[1].strip(): r.split("|")[-2].strip() for r in ins.splitlines() if r.startswith("| ") and r.count("|") > 12}
        a17 = re.findall(r"\| A-17 \|[^|]+\| ([^|]+)\|", pt)
        bad = [f"{k}: {v}" for line in a17 for k, v in rt.items() if k in line and f"{k}: {v}" not in line and v not in ("-", "with the first", "with the line above")]
        say(a17 and not bad, f"PT-SPEC-{prod}: hipot routine values equal insulation.md{' ' + str(bad[:4]) if bad else ''}")


# ------------------------------------------------------------------ 4. evidence labels
DOCS = (["05_Engineering_Calcs/*.md", "09_Testing_Validation/*.md", "10_Compliance/*.md", "05_Firmware/LCP-FW-PT-01*.md", "DECISIONS_PENDING.md", "12_Documentation/P2_change_log.md", "13_Manufacturing_RFQ/RFQ_LC-C24_C60_P2/*.md"]
        + [f"release/{b}_P2/**/*.md" for b in ALLB] + [f"release/{b}_P2/*.md" for b in ALLB])


def files():
    out = []
    for g in DOCS:
        out += [f for f in glob.glob(os.path.join(ROOT, g), recursive=True) if os.path.isfile(f)]
    return sorted(set(out))


def check_labels():
    print("== 4. evidence labels and status lines")
    for b in ALLB:
        bad = [r["Line"] for r in rows(os.path.join(REL, f"{b}_P2", "assembly", f"{b}_BOM.csv")) if not LABEL.search(r["Evidence"] or "")]
        say(not bad, f"{b}: every BOM line has an evidence label{' lines ' + str(bad[:8]) if bad else ''}")
    for code in BOARDS:
        bad = [r["Ref"] for r in rows(os.path.join(ROOT, "02_Hardware_Engineering", "BOM", f"BOM-{code}.csv")) if not LABEL.search((r["Evidence"] or "") + (r["Price / evidence"] or ""))]
        say(not bad, f"BOM-{code}: every line has an evidence label{' ' + str(bad[:8]) if bad else ''}")
    sv = open(os.path.join(ROOT, "05_Engineering_Calcs", "schematic_values.md"), encoding="utf-8").read().splitlines()
    tab = [r for r in sv if r.startswith("| ") and r.count("|") == 7 and not r.startswith("| Circuit")]
    bad = [r.split("|")[1].strip() + " " + r.split("|")[2].strip() for r in tab if not LABEL.search(r.split("|")[6])]
    say(not bad, f"schematic_values.md: {len(tab)} rows, each with a basis label{' missing: ' + str(bad[:6]) if bad else ''}")
    nost = [os.path.relpath(f, ROOT) for f in files() if not re.search(r"^\| Status \|", open(f, encoding="utf-8").read(3000), re.M)]
    say(not nost, f"{len(files())} documents of the release have a status line{' missing: ' + str(nost[:8]) if nost else ''}")


# ------------------------------------------------------------------ 5. TBD with an owner
def check_tbd():
    print("== 5. TBD only with an owner")
    decided = {d["id"] for d in RD.DECISIONS if "done" in d}
    hits = []
    texts = [(os.path.relpath(f, ROOT), open(f, encoding="utf-8").read().splitlines()) for f in files()]
    for code in BOARDS:
        f = os.path.join(ROOT, "02_Hardware_Engineering", "BOM", f"BOM-{code}.csv")
        texts.append((os.path.relpath(f, ROOT), open(f, encoding="utf-8-sig").read().splitlines()))
    for f in glob.glob(os.path.join(ROOT, "12_Documentation", "LC-C*_P2.html")):
        t = open(f, encoding="utf-8").read()
        texts.append((os.path.relpath(f, ROOT), [re.sub(r"<[^>]+>", " ", r) for r in re.split(r"</tr>|</p>|</li>", t)]))
    for name, lines in texts:
        sec = ""
        for ln in lines:
            m = re.match(r"^## (DP-\d+)", ln)
            if m or ln.startswith("## "):
                sec = m.group(1) if m else ""
            if sec in decided:
                continue          # text of a decision already taken
            if "TBD" not in ln or re.search(r"owner", ln, re.I) or "Decision needed" in ln:
                continue
            if any(re.search(rf"\b{d}\b", ln) for d in decided):
                continue          # option text of a decision already taken
            hits.append(f"{name}: {' '.join(ln.split())[:140]}")
    say(not hits, f"TBD without an owner: {len(hits)}")
    for h in hits[:30]:
        print("       " + h)


if __name__ == "__main__":
    check_parts()
    check_ioc()
    check_ratings()
    check_labels()
    check_tbd()
    print(f"RESULT: {n_ok} checks passed, {n_bad} failed")
    sys.exit(1 if n_bad else 0)
