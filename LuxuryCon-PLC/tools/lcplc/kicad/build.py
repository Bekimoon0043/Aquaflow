"""Build the seven KiCad projects and run the checks of Stage 2.

  python build.py            write the projects, run the own checks; with KiCad installed also ERC, netlist compare, PDF and BOM
  python build.py --no-cli   only write and run the own checks
Exit code 0 only if every check passes.
"""
import collections
import csv
import glob
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import gen  # noqa: E402
import parts as LIB  # noqa: E402
import sheets as SH  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
OUT = os.path.join(ROOT, "03_PCB_Design", "KiCad")
EXP = os.path.join(OUT, "export")
CLI = next((p for p in sorted(glob.glob("C:/Program Files/KiCad/*/bin/kicad-cli.exe") + glob.glob(os.path.expandvars("%LOCALAPPDATA%/Programs/KiCad/*/bin/kicad-cli.exe")), reverse=True)), None) or "kicad-cli"
bad = []


def say(ok, text):
    print(("ok    " if ok else "FAIL  ") + text)
    if not ok:
        bad.append(text)


# ------------------------------------------------------------------ own checks on the circuit data
def own_checks(rep):
    for p, r in rep.items():
        single = sorted(f"{net} ({next(iter(x))[0]})" for net, x in r["nets"].items() if len(x) < 2)
        ics = sum(1 for x in r["parts"] if x.kind == "IC")
        say(not single, f"{p}: {len(r['parts'])} symbols ({ics} multi-pin), {len(r['nets'])} nets, nets with a single pin: {single or 'none'}")
        no = [x.ref for x in r["parts"] if not x.f["fp"] or not x.f["mpn"] or not x.f["ev"]]
        say(not no, f"{p}: every symbol has footprint, MPN and evidence fields{' missing: ' + str(no) if no else ''}")
    for a, b in (("A-C24R", "B-C24"), ("A-C24T", "B-C24"), ("A-C60R", "B60"), ("A-C60T", "B60")):
        diff = []
        for j in ("J60", "J61"):
            pa, pb = ({x.ref: x for x in rep[q]["parts"]}[j].pins for q in (a, b))
            diff += [f"{j}.{k}: {pa[k]} / {pb[k]}" for k in pb if pa[k] is not None and pa[k] != pb[k]]
        say(not diff, f"{a} and {b}: J60 / J61 carry the same nets {diff or ''}")
    for a in ("A-C24R", "A-C24T", "A-C60R", "A-C60T"):
        pa, pc = ({x.ref: x for x in rep[q]["parts"]}["J62"].pins for q in (a, "C-LCBUS"))
        say(pa == pc, f"{a} and C-LCBUS: J62 carries the same nets")


def ioc_pins(name):
    """{net: LQFP144 pin number} from the CubeMX file and ST's pin data."""
    t = open(os.path.join(ROOT, "05_Engineering_Calcs", name + ".ioc"), encoding="utf-8").read()
    pos = {k: v[0] for k, v in SH.PP.load("ZI").items()}
    return {m.group(2).strip(): pos[m.group(1).replace("\\ ", " ")] for m in re.finditer(r"^(.+?)\.GPIO_Label=(.+)$", t, re.M)}


def ioc_check(p, nets, src):
    """nets: {net: {(ref, pin)}} of one CPU board."""
    ioc, other = ioc_pins("LC-C24" if p == "B-C24" else "LC-C60"), ioc_pins("LC-C60" if p == "B-C24" else "LC-C24")
    mcu = {pin: net for net, x in nets.items() for ref, pin in x if ref == "U10"}
    diff = [f"{net}: .ioc pin {pin}, schematic {mcu.get(pin)}" for net, pin in ioc.items() if mcu.get(pin) != net]
    supply = {num for u in gen.pinlist(LIB.P["STM32H563ZIT6"]) for num, name, t, _ in u if not (name[0] == "P" and name[1] in "ABCDEFGH")}
    extra = [f"{net} on pin {pin}" for pin, net in mcu.items() if pin not in supply and net not in ioc and other.get(net) != pin]
    both = sum(1 for pin, net in mcu.items() if pin not in supply and net not in ioc)
    say(not diff and not extra, f"{p}: {len(ioc)} pins of the .ioc file equal the {src}; {both} more pins serve the other product (same pin in its .ioc){' ' + str(diff + extra) if diff + extra else ''}")


NAMED = {("L1", "AC_L"), ("N", "AC_N"), ("PE", "FE"), ("L+ 24V", "DC_IN"), ("L+", "24V_SENSOR"), ("AIM", "M"), ("M", "M_F"), ("D+", "RS485_A"), ("D-", "RS485_B"), ("ISO GND", "U60_G2"), ("SH", "FE"),
         ("DMX+", "DMX_A"), ("DMX-", "DMX_B"), ("ISO GND D", "U61_G2"), ("SH D", "FE")}


def terminal_names(p, f):
    """The name printed at each terminal pin must be its net, or one of the pairs above."""
    t = open(f, encoding="utf-8").read()
    wrong, n = [], 0
    for m in re.split(r"\(net\s", t[t.index("(nets"):])[1:]:
        net = re.search(r'\(name "([^"]*)"', m).group(1).split("/")[-1]
        for ref, pin, fn in re.findall(r'\(node\s+\(ref "(X1\d|X20)"\)\s+\(pin "([^"]+)"\)\s+\(pinfunction "([^"]*)"', m):
            n += 1
            fn = re.sub(r"_\d+$", "", fn).replace("_", " ")
            if fn != net and (fn, net) not in NAMED:
                wrong.append(f"{ref}.{pin} {fn} / {net}")
    say(not wrong, f"{p}: {n} terminal pins carry the name of their net {wrong or ''}")


# ------------------------------------------------------------------ kicad-cli
def cli(*a):
    r = subprocess.run([CLI, *a], capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.returncode, (r.stdout + r.stderr).strip()


def read_netlist(f):
    """{net: {(ref, pin)}} from a KiCad s-expression netlist."""
    t = open(f, encoding="utf-8").read()
    t = t[t.index("(nets"):]
    out = {}
    for m in re.split(r"\(net\s", t)[1:]:
        name = re.search(r'\(name "((?:[^"\\]|\\.)*)"', m).group(1)
        out[name] = set(re.findall(r'\(node\s+\(ref "([^"]+)"\)\s+\(pin "([^"]+)"\)', m))
    return out


def kicad(rep):
    print("kicad-cli", cli("version")[1])
    tot = collections.Counter()
    for p, r in rep.items():
        sch = os.path.join(OUT, p, p + ".kicad_sch")
        d = os.path.join(EXP, p)
        os.makedirs(d, exist_ok=True)
        f = os.path.join(d, p + "_ERC.json")
        rc, msg = cli("sch", "erc", "--format", "json", "--severity-all", "-o", f, sch)
        if not os.path.exists(f):
            say(False, f"{p}: ERC did not run: {msg}")
            continue
        cli("sch", "erc", "--format", "report", "--severity-all", "-o", os.path.join(d, p + "_ERC.rpt"), sch)
        j = json.load(open(f, encoding="utf-8"))
        v = [x for s in j["sheets"] for x in s["violations"]]
        os.remove(f)
        c = collections.Counter((x["severity"], x["type"]) for x in v)
        err = sum(n for (s, _), n in c.items() if s == "error")
        say(err == 0, f"{p}: ERC errors {err}, warnings {sum(c.values()) - err} {dict((t, n) for (s, t), n in c.items()) or ''}")
        tot.update(c)
        nf = os.path.join(d, p + ".net")
        rc, msg = cli("sch", "export", "netlist", "--format", "kicadsexpr", "-o", nf, sch)
        if rc:
            say(False, f"{p}: netlist export: {msg}")
            continue
        kn = {k: x for k, x in read_netlist(nf).items() if not k.startswith("unconnected-")}
        mine, theirs = {frozenset(x): k for k, x in r["nets"].items()}, {frozenset(x): k for k, x in kn.items()}
        d1, d2 = [mine[x] for x in mine if x not in theirs], [theirs[x] for x in theirs if x not in mine]
        wrong = [f"{mine[x]} / {theirs[x]}" for x in mine if x in theirs and mine[x].split("/")[-1] != theirs[x].split("/")[-1]]
        say(not (d1 or d2 or wrong), f"{p}: KiCad netlist equals the circuit data: {len(kn)} nets{f' only in data {d1[:8]}, only in KiCad {d2[:8]}, names {wrong[:8]}' if d1 or d2 or wrong else ''}")
        if p.startswith("A-"):
            terminal_names(p, nf)
        if p in ("B-C24", "B60"):
            ioc_check(p, {k.split("/")[-1]: x for k, x in kn.items()}, "KiCad netlist")
        rc, msg = cli("sch", "export", "pdf", "-o", os.path.join(d, p + "_schematic.pdf"), sch)
        say(rc == 0, f"{p}: PDF exported")
        rc, msg = cli("sch", "export", "bom", "--fields", "Reference,${QUANTITY},Value,Footprint,Manufacturer,MPN,Second-source MPN,Datasheet,Evidence,${DNP}", "--labels", "Reference,Qty,Value,Footprint,Manufacturer,MPN,Second-source MPN,Datasheet,Evidence,DNP",
                      "--group-by", "Value,Footprint,MPN,${DNP}", "--ref-range-delimiter", "", "-o", os.path.join(d, p + "_BOM.csv"), sch)
        rows = list(csv.DictReader(open(os.path.join(d, p + "_BOM.csv"), encoding="utf-8-sig"))) if rc == 0 else []
        n = sum(int(x["Qty"]) for x in rows)
        want = sum(1 for x in r["parts"] if x.kind not in ("TP", "FID", "MH"))
        say(n == want, f"{p}: BOM exported, {len(rows)} lines, {n} parts ({want} in the circuit data)")
    print("all boards:", {f"{s} {t}": n for (s, t), n in tot.items()} or "no violation")


if __name__ == "__main__":
    rep = gen.build(OUT, SH.S, SH.PROJECTS, SH.SOURCES)
    own_checks(rep)
    for p in ("B-C24", "B60"):
        ioc_check(p, {k.split("/")[-1]: x for k, x in rep[p]["nets"].items()}, "circuit data")
    if "--no-cli" not in sys.argv:
        kicad(rep)
    print("FAILED: %d" % len(bad) if bad else "ALL CHECKS PASSED")
    sys.exit(1 if bad else 0)
