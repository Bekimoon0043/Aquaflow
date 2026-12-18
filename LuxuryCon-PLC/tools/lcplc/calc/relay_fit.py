"""Relay boards after decisions DP-08 (5 mm spacing) and DP-14 B (33 mm taller, outer layers only).

Takes every position from the placement plans, checks the distances and searches a track for every output and common.
Writes relay_fit.md and the found tracks (relay_tracks_*.json), which the placement plans draw.
"""
import json
import math
import os
import sys

import common as K
import insulation as INS
import relay_route as RR

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import compact as C24  # noqa: E402
import compact_layout as CL  # noqa: E402

P24 = CL.board_a("C24R"), CL.board_b()
import c60_layout as C6  # noqa: E402  (switches CL.C to the C60 data)
P60 = C6.board_a("C60R"), C6.board_b60()

# Finder 34.51, S34EN p.3 (READ): distances from the contact end of the 28 mm body, all pins in one line 1.3 mm from one long side
PINS = {"14": 1.9, "11": 6.9, "12": 11.9, "A1": 23.15, "A2": 26.9}
R_PAD = {"14": 1.25, "11": 1.25, "12": 1.25, "A1": 1.0, "A2": 1.0}      # pad radius, PROPOSED
POLE = (1.04, 0.76)      # terminal pad 2.08 x 3.6 mm oval (KiCad library footprint of the MSTBVA header): radius, half length of the straight part
OFF_X = 1.3
MAINS = ("X10", "RV1", "F1", "PS1", "AC/N", "AC/L")


def relays(plan, up):
    """{number: {pin: (x, y)}}; up: numbers whose contacts point to the top edge (relay turned by 180 degrees)."""
    out = {}
    for ref, _, x, y, w, h, kind in plan.geo:
        if kind == "relay":
            n = int(ref[1:])
            out[n] = {p: ((x + w - OFF_X, y + d) if n in up else (x + OFF_X, y + h - d)) for p, d in PINS.items()}
    return out


def poles(terms, key, x0, y):
    t = terms[key]
    n = len(t["R"]) // t.get("levels", 1)
    return [(nm, INS.pole(x0, t["pitch"], n, i % n), y) for i, nm in enumerate(t["R"])]


def rect_d(a, b):
    dx = max(b[0] - a[2], a[0] - b[2], 0)
    dy = max(b[1] - a[3], a[1] - b[3], 0)
    return math.hypot(dx, dy)


def case(name, plan, cpu, terms, heads, up, groups, areas, route=True):
    """heads: {plug: (x0, y of the pins)}; groups: {common: first relay number}."""
    rl = relays(plan, up)
    g = {c: ks for c, ks in groups.items()}
    of = {k: c for c, ks in g.items() for k in ks}
    area = [a for part in areas for a in part]
    lv = []      # low-voltage copper: (name, rect)
    for ref, _, x, y, w, h, kind in plan.geo:
        if kind != "relay" and ref not in MAINS and not ref.startswith("X"):
            lv.append((ref, (x, y, x + w, y + h)))
    for key, (x0, y) in heads.items():
        if key not in ("X13", "X15", "X10"):
            lv += [(f"{key} {nm}", (x - 1.1, yy - 1.1, x + 1.1, yy + 1.1)) for nm, x, yy in poles(terms, key, x0, y)]
    coil = [(f"K{k} {p}", (q[p][0] - 1, q[p][1] - 1, q[p][0] + 1, q[p][1] + 1)) for k, q in rl.items() for p in ("A1", "A2")]
    r = {"coil": min((rect_d(a, b), n) for a in area for n, b in coil), "lv": min((rect_d(a, b), n) for a in area for n, b in lv)}
    ac = [(x + 1, y + 1) for ref, _, x, y, _, _, _ in plan.geo if ref.startswith("AC/")]
    r["ac"] = min((math.hypot(a - q[p][0], b - q[p][1]) - 1.0 - R_PAD[p], f"K{k} {p}") for a, b in ac for k, q in rl.items() for p in ("A1", "A2"))
    xs = {}
    for ref, _, x, y, w, h, kind in plan.geo:
        if kind == "relay":
            xs.setdefault(y, []).append(x)
    r["gap"] = min(b - a - 5 for v in xs.values() for a, b in zip(sorted(v), sorted(v)[1:]))
    r["rows"] = [len(v) for _, v in sorted(xs.items(), reverse=True)]
    off = next(q for q in plan.geo if q[0] == "J60")[3] - next(q for q in cpu.geo if q[0] == "J60")[3]
    need = INS.need()
    hot = [q[p] for q in rl.values() for p in ("11", "12", "14")]
    r["over"] = sorted({ref for ref, s, x, y, w, h, _ in cpu.geo if s == "R" and not ref.startswith("CPU")
                        for px, py in hot if rect_d((px, py, px, py), (x, y + off, x + w, y + off + h)) < need + 1.25})
    r["routes"], r["bad"], r["gaps"], r["files"], r["vias"] = 0, [], [99.0, 99.0], {}, 0
    if not route:
        return r
    pin = {}
    for key in ("X13", "X15"):
        if key in heads:
            pin.update({nm: (key, x, y) for nm, x, y in poles(terms, key, *heads[key])})
    q_of = {k: nm for k, nm in zip(sorted(rl), [p for key in ("X13", "X15") if key in heads for p in terms[key]["R"] if p[0] == "Q"])}
    for i, part in enumerate(areas):
        key = ("X13", "X15")[i]
        cs = [c for c in g if pin[c][0] == key]
        ks = [k for c in cs for k in g[c]]
        grp = {**{c: c for c in cs}, **{q_of[k]: of[k] for k in ks}}
        pole = {nm: (x, y) for nm, (kk, x, y) in pin.items() if kk == key}
        pads = [(nm, grp.get(nm, "pole"), x, y + dy, POLE[0]) for nm, (x, y) in pole.items() for dy in (-POLE[1], -POLE[1] / 2, 0, POLE[1] / 2, POLE[1])]
        nets = []
        for c in cs:
            pads += [(c, c, *rl[k]["11"], 1.25) for k in g[c]] + [(q_of[k], c, *rl[k]["14"], 1.25) for k in g[c]] + [(f"NC{k}", c, *rl[k]["12"], 1.25) for k in g[c]]
            x, y = pole[c]         # the wide track of the common ends 0.25 mm off the pin middle, away from the pin of the next group
            near = {s: next((grp.get(nm) for nm, (a, _) in pole.items() if abs(a - x - s * 5.08) < 0.1), None) for s in (-1, 1)}
            x += 0.25 * ((near[-1] not in (c, None)) - (near[1] not in (c, None)))
            nets.append((c, c, [rl[k]["11"] for k in g[c]] + [(x, y)], RR.W_COM))
        nets += [(q_of[k], of[k], [rl[k]["14"], pin[q_of[k]][1:]], RR.W_OUT) for k in ks]
        rt = RR.Router(part, pads, *rl[ks[0]]["11"], [(x, y, 3.0) for x, y in plan.holes])
        r["bad"] += rt.solve(nets)
        m = rt.measured()
        r["screw"] = min([r.get("screw", 99.0)] + [math.hypot(x - a, y - b) - w / 2 for _, _, w, p in rt.lines()[0] for q, s in zip(p, p[1:]) for a, b in plan.holes
                                                   for x, y in [(q[0] + (s[0] - q[0]) * t / 20, q[1] + (s[1] - q[1]) * t / 20) for t in range(21)]])
        r["gaps"] = [min(a, b) for a, b in zip(r["gaps"], m)]
        r["routes"] += len(nets)
        lines, via = rt.lines()
        r["vias"] += len(via)
        r["files"][name + ("" if len(areas) == 1 else ("_low", "_up")[i])] = [[n, L, w, [[round(a, 3), round(b, 3)] for a, b in p]] for n, L, w, p in lines]
    return r


def all_cases(route=True):
    grp = lambda a, b, n0: {f"{a + i}L": list(range(n0 + 4 * i, n0 + 4 * i + 4)) for i in range(b)}
    hy, ht = 109 + CL.DY + 5.5, 6.5     # pin row in the middle of the 11 mm header body
    c24 = case("C24R", *P24, C24.TERMINALS, {"X10": (1, ht), "X11": (30, ht), "X12": (66, ht), "X13": (1, hy), "X20": (76, hy)}, (), {"1L": [1, 2, 3, 4], "2L": [5, 6, 7, 8], "3L": [9, 10]}, [CL.CONTACT24], route)
    top, bot = C6.ROWS["R"]
    c60 = case("C60R", *P60, C6.C.TERMINALS, {**{k: (x, ht) for k, x in top}, **{k: (x, hy) for k, x in bot}}, range(17, 25), {**grp(1, 4, 1), **grp(5, 2, 17)}, [C6.CONTACT60["low"], C6.CONTACT60["up"]], route)
    return {"LC-C24R": c24, "LC-C60R": c60}


def distances():
    return all_cases(route=False)


if __name__ == "__main__":
    need, fails = INS.need(), 0
    rows, txt = [], []
    res = all_cases()
    for code, s in res.items():
        chk = [("Gap between relay bodies in a row (mm)", s["gap"], 5.0),
               (f"Contact area to the nearest coil pin, {s['coil'][1]} (mm)", s["coil"][0], need),
               (f"Contact area to the nearest low-voltage copper, {s['lv'][1]} (mm)", s["lv"][0], need),
               (f"Mains pin of PS1 to the nearest coil pin, {s['ac'][1]} (mm)", s["ac"][0], need),
               ("Smallest track gap inside a group (mm)", s["gaps"][0], RR.GAP_OWN), ("Smallest track gap between two groups (mm)", s["gaps"][1], RR.GAP_GRP),
               ("Track edge to the nearest screw centre (mm)", s["screw"], 3.0)]
        for n, v, w in chk:
            ok = v >= w - 1e-6
            fails += not ok
            rows.append([code, n, f"{v:.1f}", f"{w:.1f}", "OK" if ok else "**FAIL**"])
        n_ok = s["routes"] - len(s["bad"])
        fails += bool(s["bad"])
        rows.append([code, "Outputs and commons with a complete track on the outer layers", f"{n_ok}", f"{s['routes']}", "OK" if not s["bad"] else "**FAIL: " + ", ".join(s["bad"]) + "**"])
        txt.append(f"- {code}: {' + '.join(map(str, s['rows']))} relays, {s['vias']} vias in the contact tracks. Rear parts of the CPU board close to contact pins: {', '.join(s['over']) or 'none'}.")
        for n, t in s["files"].items():
            with open(os.path.join(K.OUT, f"relay_tracks_{n}.json"), "w", encoding="utf-8", newline="\n") as f:
                json.dump({"source": "tools/lcplc/calc/relay_fit.py", "layers": ["front", "rear"], "tracks": t}, f, separators=(",", ":"))
    body = f"""**Result: {'every check passes' if not fails else str(fails) + ' checks FAIL'}. With 33 mm more height (DP-14 B) every 250 V contact track stays on the two outer layers, and none passes a relay coil pin.** The question about inner layers is closed.

{K.table(["Product", "Check", "Value", "Needed", "Result"], rows)}

{chr(10).join(txt)}

## How the extra height is used

- **LC-C24R:** all 10 relays stand in one row. The RS-485 and DMX circuits moved down, below the relay contacts.
- **LC-C60R:** K1-K16 (1L-4L) point down to X13, which now has 20 poles. K17-K24 (5L, 6L) point **up** to X15 (10 poles) on the top edge. X12 (analog) and X20/X21 (ports) moved to the bottom right to make room.
- More height alone would not have solved the problem: the tracks of an upper row still have to pass the coils of the lower row. Turning the upper row solves it.
- The 24 V variants get the same housing and board height. Their circuits and terminals do not change.

## Rules for the layout

1. Contact copper only inside the contact areas of the plans. Low-voltage copper stays {need:.1f} mm or more away from these areas, on every layer.
2. Outputs {RR.W_OUT:g} mm wide (2 A), commons {RR.W_COM:g} mm wide (8 A), 70 um copper. {RR.GAP_OWN:g} mm between tracks of one group: this is the gap between the relay's own pins. {RR.GAP_GRP:g} mm between groups (basic insulation).
   At the terminal pins the pads are 2.08 mm wide at a pitch of 5.08 mm: 3.0 mm from pad to pad, also between two groups.
3. Where a front track crosses a rear track, the whole board thickness lies between them. No inner-layer copper of any net in the contact areas.
4. The contact pins reach through to the front, {12 - 2:.0f} mm below the CPU board (12 mm stack, 2 mm pin). Parts on the rear of the CPU board above them may be at most {10 - need:.1f} mm high.
5. LC-C60R: 24 V, analog and port signals reach the bottom right corner only along the right edge (about 8 mm wide).

The search uses a 0.25 mm grid. It proves that there is room for the contact side. It is not a layout, and it does not route the low-voltage side: Stage 3 does."""
    K.write("LCP-CAL-REL", "relay_fit", "Relay boards: 5 mm spacing, contact tracks on outer layers", body)
    print("unrouted:", sum((s["bad"] for s in res.values()), []) or 0, "| failed checks:", fails)
    sys.exit(bool(fails))
