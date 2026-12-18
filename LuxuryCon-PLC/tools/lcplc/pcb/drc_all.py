"""Stage 3 check: run `kicad-cli pcb drc` on every board as saved, with schematic parity, and print the console output and the report summary.

Usage: python drc_all.py [board ...]     (system Python; does not change the boards)
Writes export/<board>/<board>_DRC.rpt (text) and _DRC.json.  Exit code 1 if a board has an error or an unconnected item.
"""
import collections
import json
import os
import re
import subprocess
import sys

H = os.path.dirname(os.path.abspath(__file__))
KI = os.path.abspath(os.path.join(H, "..", "..", "..", "03_PCB_Design", "KiCad"))
CLI = os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs", "KiCad", "9.0", "bin", "kicad-cli.exe")
BOARDS = ("A-C24R", "A-C24T", "A-C60R", "A-C60T", "B-C24", "B60", "C-LCBUS")

bad = 0
for b in sys.argv[1:] or BOARDS:
    pcb, out = os.path.join(KI, b, b + ".kicad_pcb"), os.path.join(KI, "export", b)
    os.makedirs(out, exist_ok=True)
    print(f"== {b}")
    if not os.path.exists(pcb):
        print("   no board file"), sys.stdout.flush()
        bad += 1
        continue
    for fmt, ext in (("report", "rpt"), ("json", "json")):
        o = os.path.join(out, f"{b}_DRC.{ext}")
        cmd = [CLI, "pcb", "drc", "--format", fmt, "--severity-all", "--schematic-parity", "-o", o, pcb]
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if fmt == "report":
            print("   $ kicad-cli pcb drc --format report --severity-all --schematic-parity -o", os.path.relpath(o, KI), os.path.relpath(pcb, KI))
            for l in (r.stdout + r.stderr).splitlines():
                print("   |", l)
            for l in open(o, encoding="utf-8", errors="replace"):
                if l.startswith("**") or "DRC report" in l:
                    print("   rpt:", l.rstrip())
    j = json.load(open(o, encoding="utf-8"))
    c = collections.Counter((x["severity"], x["type"]) for x in j["violations"])
    par = collections.Counter((x["severity"], x["type"]) for x in j.get("schematic_parity", []))
    err = sum(n for (s, _), n in c.items() if s == "error") + sum(n for (s, _), n in par.items() if s == "error")
    un = len(j["unconnected_items"])
    bad += err > 0 or un > 0
    print(f"   {b}: errors {err}, unconnected {un}, warnings {dict((t, n) for (s, t), n in c.items() if s != 'error')}, parity {dict(par) or 'none'}")
print("RESULT:", "FAIL" if bad else "all boards: 0 errors, 0 unconnected")
sys.exit(1 if bad else 0)
