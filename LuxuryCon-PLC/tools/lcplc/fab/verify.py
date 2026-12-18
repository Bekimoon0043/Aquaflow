"""Check the Stage 4 release folders against themselves and against the schematic export.   python verify.py

For every board: the SHA256SUMS file matches the files; the BOM and the pick-and-place list name the same parts; the BOM names the same
designators as the KiCad BOM of the schematic (03_PCB_Design/KiCad/export); the Gerber, drill, IPC-D-356, ODB++, PDF and STEP files exist.
Exit code 1 on any difference. Run release.py again after every change of a board."""
import csv
import glob
import hashlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
REL = os.path.join(ROOT, "release")
EXP = os.path.join(ROOT, "03_PCB_Design", "KiCad", "export")
REV = "P2"
BOARDS = ("A-C24R", "A-C24T", "A-C60R", "A-C60T", "B-C24", "B60", "C-LCBUS")
bad = 0


def say(ok, t):
    global bad
    bad += not ok
    print(("ok    " if ok else "FAIL  ") + t)


def rows(f):
    return list(csv.DictReader(open(f, encoding="utf-8-sig")))


for b in BOARDS:
    d = os.path.join(REL, f"{b}_{REV}")
    if not os.path.isdir(d):
        say(False, f"{b}: no release folder")
        continue
    sums = [ln.split("  ", 1) for ln in open(os.path.join(d, "SHA256SUMS.txt")).read().splitlines()]
    wrong = [f for h, f in sums if not os.path.exists(os.path.join(d, f)) or hashlib.sha256(open(os.path.join(d, f), "rb").read()).hexdigest() != h]
    say(not wrong, f"{b}: {len(sums)} files match SHA256SUMS.txt{' ' + str(wrong[:5]) if wrong else ''}")
    bom = rows(os.path.join(d, "assembly", f"{b}_BOM.csv"))
    cpl = rows(os.path.join(d, "assembly", f"{b}_CPL.csv"))
    fit = {x for r in bom if not r["DNP"] for x in r["Refdes"].split()}
    allb = {x for r in bom for x in r["Refdes"].split()}
    got = {r["Designator"] for r in cpl}
    say(fit == got and len(cpl) == len(got) == sum(int(r["Qty"]) for r in bom if not r["DNP"]), f"{b}: BOM ({len(bom)} lines, {len(fit)} parts to fit) equals pick-and-place ({len(cpl)} lines)")
    sch = {x for r in rows(os.path.join(EXP, b, f"{b}_BOM.csv")) for x in r["Reference"].split(",")}
    say(sch == allb, f"{b}: BOM designators equal the KiCad BOM of the schematic ({len(sch)}){'' if sch == allb else ' ' + str(sorted(sch ^ allb)[:8])}")
    need = ["fab/gerber/*Edge_Cuts*", "fab/drill/*-PTH.drl", "fab/*.d356", "fab/*_ODB.zip", "fab/FAB-*.pdf", "fab/*_fab.zip", "assembly/ASM-*.pdf", "assembly/ASN-*.md", "assembly/*_BOM.xlsx", "3d/*.step"]
    if b.startswith("B"):
        need.append("PROGRAMMING.md")
    miss = [n for n in need if not glob.glob(os.path.join(d, n))]
    say(not miss, f"{b}: all file types present{' missing ' + str(miss) if miss else ''}")
prod = sorted(glob.glob(os.path.join(REL, "products", "*_assembly.step")))
say(len(prod) == 4, f"assembly STEP of the four products: {[os.path.basename(p) for p in prod]}")
print("RESULT:", f"FAIL ({bad})" if bad else "release folders consistent")
sys.exit(bool(bad))
