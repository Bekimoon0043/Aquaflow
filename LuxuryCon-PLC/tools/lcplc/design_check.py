"""Release check (Stages 0 to 5): run every calculation, generator and check, and print the raw result.  Usage: python design_check.py   (about 1 min)

Checks at the end: refdes of the BOM against schematic sheets and placement plans, old P1 text in the current files,
and places named in the change log.  Exit code 1 if a step fails.
"""
import csv
import os
import re
import subprocess
import sys

H = os.path.dirname(os.path.abspath(__file__))
R = os.path.abspath(os.path.join(H, "..", ".."))
ENV = dict(os.environ, PYTHONIOENCODING="utf8")
P = lambda *a: os.path.join(R, *a)
KPY = os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs", "KiCad", "9.0", "bin", "python.exe")    # KiCad's Python, for steps that use pcbnew
STEPS = [(f"calc/{n}.py", []) for n in ("led", "power_thermal", "holdup", "analog", "pinplan", "timers", "inputs", "outputs", "fuses", "relay_fit", "insulation", "impedance", "schematic_values", "cost")] + [
    ("kicad/build.py", []),
    ("compact_schematics.py", [P("03_PCB_Design", "Schematics_LC-C24")]), ("c60_schematics.py", []),
    ("compact_layout.py", [P("03_PCB_Design", "Placement_LC-C24")]), ("c60_layout.py", []),
    ("compact_bom.py", [P("02_Hardware_Engineering", "BOM")]), ("c60_bom.py", []),
    ("compact_drawings.py", [P("04_Mechanical_Engineering", "Drawings_LC-C24")]), ("c60_drawings.py", []),
    ("pcb/drc_all.py", []), ("pcb/mech.py", [], KPY), ("fab/verify.py", []),
    ("build_docs.py", []), ("build_pdf_compact.py", []), ("build_pdf_c60.py", []), ("rfq_package.py", []),
    ("test_docs.py", []), ("compliance_docs.py", []), ("check_release.py", [])]
bad = 0


def expand(t):
    """'U30-U36', 'U1/U2', 'U16 U17 U86-U88' -> set of designators."""
    out = set()
    for a, i, b, j in re.findall(r"\b([A-Z]{1,3})(\d+)(?:\s*-\s*([A-Z]{1,3})?(\d+))?", t):
        out |= {f"{a}{k}" for k in range(int(i), int(j) + 1)} if j and int(j) >= int(i) and (not b or a == b) else {f"{a}{i}"}
    for a, i, j in re.findall(r"\b([A-Z]{1,3})\d+/(\d+)(?:-(\d+))?", t):
        out |= {f"{a}{k}" for k in range(int(i), int(j or i) + 1)}
    return out


def read(*p):
    with open(P(*p), encoding="utf-8") as f:
        return f.read()


print("== steps")
for s, a, *py in STEPS:
    r = subprocess.run([py[0] if py else sys.executable, os.path.basename(s)] + a, cwd=os.path.join(H, os.path.dirname(s)), env=ENV, capture_output=True, text=True, encoding="utf-8")
    bad += r.returncode != 0
    print(f"{'ok  ' if r.returncode == 0 else 'FAIL'} exit {r.returncode}  {s}")
    for l in (r.stdout + r.stderr).splitlines():
        if re.search(r"conflict|distance|terminal row|lines$|not found|boms|Error|Traceback|^FAIL|ERC errors|ALL CHECKS|all boards|RESULT|checks failed|errors \d|NOT VERIFIED|release folders", l):
            print("       " + l)

print("\n== active parts and connectors of the BOM: named in a schematic sheet / in a placement plan")
KEY = re.compile(r"^(U|K|Q|X|J|PS|F|RV)\d+$")
for code, prod, plans in (("LC-C24R", "C24", ("C24R-A", "C24-B", "C24-C")), ("LC-C24T", "C24", ("C24T-A", "C24-B", "C24-C")),
                          ("LC-C60R", "C60", ("C60R-A", "C60-B60", "C24-C")), ("LC-C60T", "C60", ("C60T-A", "C60-B60", "C24-C"))):
    with open(P("02_Hardware_Engineering", "BOM", f"BOM-{code}.csv"), encoding="utf-8") as f:
        refs = {x for row in csv.reader(f) for c in row[:2] for x in expand(c) if KEY.match(x)}
    d = ["Schematics_LC-C24"] + (["Schematics_LC-C60"] if prod == "C60" else [])
    sch = expand(" ".join(re.sub(r"<[^>]+>", " ", read("03_PCB_Design", k, n)) for k in d for n in os.listdir(P("03_PCB_Design", k)) if n.endswith(".svg")))
    pl = expand(" ".join(re.sub(r"<[^>]+>", " ", read("03_PCB_Design", f"Placement_LC-{'C24' if q.startswith('C24') else 'C60'}", f"PCB-{q}_placement.svg")) for q in plans))
    m1, m2 = sorted(refs - sch), sorted(refs - pl)
    print(f"{code}: {len(refs)} designators; not in a sheet: {m1 or 'none'}; not in a plan: {m2 or 'none'}")

print("\n== old P1 text in generated P2 files")
OLD = {"LQFP100 part number": r"STM32H563VIT6", "SPI3": r"SPI3", "2.2 A module supply": r"up to 2\.2 A", "plastic limit": r"12\.9 W|21\.5 W", "66 LEDs": r"66 LED",
       "revision": r"[Rr]ev P1\b", "sink and source": r"sink and source", "74LVC1G08 gate": r"U15[^.]{0,20}1G08",
       # Stage 0 text that Stage 1 replaced
       "old fast outputs": r"ISO7710F(?!,)|Q50-Q57|12V_F", "old relay spacing": r"(?<!Back to )1\.6 mm (relay )?spacing|this plan has", "40 V MOSFET": r"MOSFET 40 V", "old housing": r"175 x 125|105 x 125|171 x 121|101 x 121|INNER layers|inner layers: certifier", "open DP-01": r"OPEN \(DP-0"}
files = [P(a, d, n) for a, ds in (("03_PCB_Design", ("Schematics_LC-C24", "Schematics_LC-C60", "Placement_LC-C24", "Placement_LC-C60")),
                                  ("04_Mechanical_Engineering", ("Drawings_LC-C24", "Drawings_LC-C60")), ("07_Manufacturing_China", ("RFQ_LC-C24", "RFQ_LC-C60")))
         for d in ds for n in os.listdir(P(a, d)) if n.endswith((".svg", ".csv", ".html", ".md"))]
files += [P("12_Documentation", n) for n in os.listdir(P("12_Documentation")) if n.endswith("_P2.html")]
hits = 0
for f in files:
    t = re.sub(r"<[^>]+>", " ", open(f, encoding="utf-8").read())
    for k, p in OLD.items():
        for m in re.finditer(p, t):
            hits += 1
            print(f"{os.path.basename(f)}: {k}: ...{t[max(0, m.start() - 40):m.end() + 40].strip()}...")
print(f"{len(files)} files read, {hits} hits")
bad += hits > 0
print("\nRESULT:", "FAIL" if bad else "steps and text check passed; read the designator list above")
sys.exit(bool(bad))
