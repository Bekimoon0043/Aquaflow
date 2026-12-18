"""Make every output of the LC-C24 / LC-C60 release again, from the generator scripts, in the right order.   python build_all.py [--no-pcb]

Order: calculations -> KiCad schematics and netlists -> PCB placement and routing of the seven boards (KiCad's Python, in parallel)
-> DRC and stack check -> layer pictures -> Stage 4 release folders (Gerber, drill, BOM, pick-and-place, drawings, STEP)
-> design packages and PDFs -> test and compliance documents -> RFQ package -> verify.py and check_release.py.

Routing: pcb/build_pcb.py reuses the router result of the last finished run when the router input is exactly the same
(pcb/_tmp/<board>.ok.in / .ok.out, not in git). On a fresh clone the router runs in full. --no-pcb keeps the saved boards.
Not made by this script: the stage reports release/STAGE_n_REPORT.md (written by hand from the check output).
Needs: system Python 3.12 with PyMuPDF and openpyxl, KiCad 9.0 (kicad-cli and its Python), Java (javac), Microsoft Edge.
Exit code 0 only if every step and both checks pass."""
import os
import re
import subprocess
import sys
import time

H = os.path.dirname(os.path.abspath(__file__))
R = os.path.abspath(os.path.join(H, "..", ".."))
ENV = dict(os.environ, PYTHONIOENCODING="utf8")
P = lambda *a: os.path.join(R, *a)
KPY = os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs", "KiCad", "9.0", "bin", "python.exe")
BOARDS = ("A-C24R", "A-C24T", "A-C60R", "A-C60T", "B-C24", "B60", "C-LCBUS")
CALCS = ("led", "power_thermal", "holdup", "analog", "pinplan", "timers", "inputs", "outputs", "fuses", "relay_fit", "insulation", "impedance", "schematic_values")
SHOW = re.compile(r"Error|Traceback|^FAIL|ERC errors|all boards|RESULT|checks failed|errors \d|not finished by the router|release folders|package complete|written .*(PT-SPEC|CMP|DoC)")

STEPS = ([(f"calc/{n}.py", []) for n in CALCS] + [
    ("kicad/build.py", []),
    ("compact_schematics.py", [P("03_PCB_Design", "Schematics_LC-C24")]), ("c60_schematics.py", []),
    ("compact_layout.py", [P("03_PCB_Design", "Placement_LC-C24")]), ("c60_layout.py", []),
    ("compact_bom.py", [P("02_Hardware_Engineering", "BOM")]), ("c60_bom.py", []), ("calc/cost.py", []),
    ("compact_drawings.py", [P("04_Mechanical_Engineering", "Drawings_LC-C24")]), ("c60_drawings.py", []),
    "PCB",
    ("pcb/drc_all.py", []), ("pcb/mech.py", [], KPY), ("pcb/shots.py", []),
    ("fab/release.py", []), ("fab/verify.py", []),
    ("build_docs.py", []), ("build_pdf_compact.py", []), ("build_pdf_c60.py", []), ("rfq_package.py", []),
    ("test_docs.py", []), ("compliance_docs.py", []), ("rfq_p2.py", []),
    ("check_release.py", [])])


def show(name, code, out, secs):
    print(f"{'ok  ' if code == 0 else 'FAIL'} exit {code}  {name}  ({secs:.0f} s)", flush=True)
    for l in out.splitlines():
        if SHOW.search(l):
            print("       " + l.strip()[:300], flush=True)


def pcb():
    """build_pcb.py for the seven boards at the same time, each in KiCad's Python."""
    t0, logs, procs = time.time(), {}, {}
    os.makedirs(os.path.join(H, "pcb", "_tmp"), exist_ok=True)
    for b in BOARDS:
        logs[b] = open(os.path.join(H, "pcb", "_tmp", f"{b}.build_all.log"), "w", encoding="utf-8")
        procs[b] = subprocess.Popen([KPY, "-u", "build_pcb.py", b], cwd=os.path.join(H, "pcb"), env=ENV, stdout=logs[b], stderr=subprocess.STDOUT)
    bad = 0
    for b, p in procs.items():
        code = p.wait()
        logs[b].close()
        out = open(logs[b].name, encoding="utf-8", errors="replace").read()
        show(f"pcb/build_pcb.py {b}", code, "\n".join(l for l in out.splitlines() if "not finished" in l or "Traceback" in l or "Error" in l), time.time() - t0)
        bad += code != 0
    return bad


def main():
    bad, t0 = 0, time.time()
    for s in STEPS:
        if s == "PCB":
            if "--no-pcb" in sys.argv:
                print("skip pcb/build_pcb.py (--no-pcb): the saved boards are used")
            else:
                bad += pcb()
            continue
        f, a, *py = s
        t = time.time()
        r = subprocess.run([py[0] if py else sys.executable, os.path.basename(f)] + a, cwd=os.path.join(H, os.path.dirname(f)), env=ENV,
                           capture_output=True, text=True, encoding="utf-8", errors="replace")
        show(f, r.returncode, r.stdout + r.stderr, time.time() - t)
        bad += r.returncode != 0
    print(f"BUILD_ALL RESULT: {'all steps passed' if not bad else str(bad) + ' steps failed'} in {(time.time() - t0) / 60:.1f} min")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
