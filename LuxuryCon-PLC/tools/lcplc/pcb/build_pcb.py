"""Place, route and check boards.   kicad-python build_pcb.py BOARD... [--place] [--check]
--place: stop after placement (pictures only)."""
import os
import shutil
import subprocess
import sys

import pcbnew as P

import boards
import boards_a
import engine as E
import route as R

TMP = os.environ.get("LC_TMP", os.path.join(E.HERE, "_tmp"))
os.makedirs(TMP, exist_ok=True)

ALL = {**boards.ALL, **boards_a.ALL}
QUIET = ("silk_overlap", "silk_over_copper", "silk_edge_clearance")


def route_it(i, o, L):
    cls = os.path.join(TMP, "cls")
    subprocess.run(["java", "-Xmx3g", "-cp", cls, "Router", i, o, str(getattr(L, "rounds", 3000)), str(getattr(L, "seconds", 3000)), os.path.join(TMP, os.path.basename(i)[:-3] + ".ok.out")], check=True)


def check(name, rules):
    f = os.path.join(E.KI, name, name + ".kicad_pcb")
    b = P.LoadBoard(f)
    R.fill(b)
    P.SaveBoard(f, b)
    rules()
    j, c, un, par, r = R.drc(name)
    for x in j["violations"]:
        if x["severity"] == "error" or x["type"] not in QUIET:
            print("  ", x["severity"], x["type"], "|", x["description"][:150], "|", " / ".join(i["description"] + f" @{i['pos']['x'] - E.OX:.2f},{i['pos']['y'] - E.OY:.2f}" for i in x["items"])[:260])
    for x in j.get("schematic_parity", [])[:12]:
        print("   parity", x["type"], x["description"][:200])
    for x in j["unconnected_items"]:
        print("   open", " / ".join(i["description"] + f" @{i['pos']['x'] - E.OX:.2f},{i['pos']['y'] - E.OY:.2f}" for i in x["items"])[:260])
    print(name, "DRC", dict(c), "unconnected", un, "parity", dict(par))

def run(name, place_only):
    L = ALL[name]()
    miss = L.auto()
    if hasattr(L, "post"):
        L.post(L)
    if L.pairs:
        boards_a.custom_rules(L)
    f = os.path.join(E.KI, name, name + ".kicad_pcb")
    L.build(None)
    P.SaveBoard(f, L.b)          # also writes a project file with standard values, so the own one comes after it
    rules = lambda: (R.project(name, L.classes, L.rules, getattr(L, "sev", None), {n: L.net_class(n) for n in L.nets}), R.rules_file(name, L.dru))
    rules()
    print(name, "placed", len(L.pos), "missing", miss)
    if place_only or miss:
        return
    i, o = os.path.join(TMP, name + ".in"), os.path.join(TMP, name + ".out")
    L.router_input(i, getattr(L, "grid", 0.1))
    cls = os.path.join(TMP, "cls")
    src = os.path.join(E.HERE, "Router.java")
    if not os.path.exists(cls + "/Router.class") or os.path.getmtime(cls + "/Router.class") < os.path.getmtime(src):
        subprocess.run(["javac", "-d", cls, src], check=True)
    ok = os.path.join(TMP, name + ".ok")         # same input as the last finished run: take its result
    if not (os.path.exists(ok + ".in") and open(ok + ".in", encoding="utf-8").read() == open(i, encoding="utf-8").read()):
        route_it(i, o, L)
        if not any(q.startswith(("open", "conflict")) for q in open(o, encoding="utf-8")):
            shutil.copy(i, ok + ".in"), shutil.copy(o, ok + ".out")
    else:
        shutil.copy(ok + ".out", o)
    left = L.router_output(o)
    print("not finished by the router:", left or "none")
    P.SaveBoard(f, L.b)
    rules()
    subprocess.run([sys.executable, "-u", os.path.abspath(__file__), name, "--check"], check=True)      # new process: KiCad keeps the old project settings in memory


if __name__ == "__main__":
    a = [x for x in sys.argv[1:] if not x.startswith("--")]
    for n in a or ALL:
        if "--check" in sys.argv:            # fill the zones of the saved board again and check it
            g = [open(os.path.join(E.KI, n, n + x), encoding="utf-8").read() for x in (".kicad_pro", ".kicad_dru")]
            check(n, lambda: [open(os.path.join(E.KI, n, n + x), "w", encoding="utf-8", newline="\n").write(t) for x, t in zip((".kicad_pro", ".kicad_dru"), g)])
        else:
            run(n, "--place" in sys.argv)
