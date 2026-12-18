"""Net classes, design rules, zone filling and DRC for one board. Runs in KiCad's Python."""
import collections
import glob
import json
import os
import re
import subprocess
import sys

import pcbnew as P

import engine as E

CLI = os.path.join(os.path.dirname(sys.executable), "kicad-cli.exe")


def project(name, classes, rules, sev=None, nets=None):
    """<name>.kicad_pro: net classes and minimum values. classes: {name: dict(nets, track, clear, via, drill, dw, dg)}."""
    f = os.path.join(E.KI, name, name + ".kicad_pro")
    cl = []
    for i, (n, c) in enumerate(classes.items()):
        cl.append({"name": n, "clearance": c["clear"], "track_width": c["track"], "via_diameter": c.get("via", 0.6), "via_drill": c.get("drill", 0.3),
                   "microvia_diameter": 0.3, "microvia_drill": 0.1, "diff_pair_width": c.get("dw", 0.2), "diff_pair_gap": c.get("dg", 0.2), "diff_pair_via_gap": 0.25,
                   "bus_width": 12, "wire_width": 6, "line_style": 0, "pcb_color": "rgba(0, 0, 0, 0.000)", "schematic_color": "rgba(0, 0, 0, 0.000)",
                   "priority": 2147483647 if n == "Default" else i})
    assign = {n: [c] for n, c in sorted((nets or {}).items()) if c != "Default"}      # every net by its full name
    d = {"meta": {"filename": name + ".kicad_pro", "version": 3}, "sheets": [], "boards": [], "libraries": {"pinned_footprint_libs": [], "pinned_symbol_libs": []},
         "board": {"design_settings": {"rules": rules, "rule_severities": sev or {}, "meta": {"version": 2}, "defaults": {}}, "layer_presets": [], "viewports": []},
         "net_settings": {"classes": cl, "meta": {"version": 4}, "net_colors": None, "netclass_assignments": assign, "netclass_patterns": []}, "pcbnew": {"page_layout_descr_file": ""}}
    with open(f, "w", encoding="utf-8", newline="\n") as h:
        json.dump(d, h, indent=2)


def rules_file(name, text):
    with open(os.path.join(E.KI, name, name + ".kicad_dru"), "w", encoding="utf-8", newline="\n") as h:
        h.write("(version 1)\n" + text)


def fill(board):
    """Fill the zones. The DRC report is written first only because this loads the custom rules, which the zone filler then respects."""
    import wx
    if not wx.GetApp():
        fill.app = wx.App(False)
    wx.GetApp().SetAssertMode(wx.APP_ASSERT_SUPPRESS)       # the report writer stops at an unknown date format otherwise
    t = os.path.join(os.environ.get("TEMP", "."), "lc_fill.rpt")
    P.WriteDRCReport(board, t, P.EDA_UNITS_MM, False)
    P.ZONE_FILLER(board).Fill(board.Zones())


def drc(name, out=None):
    f = os.path.join(E.KI, name, name + ".kicad_pcb")
    o = out or os.path.join(E.KI, "export", name, name + "_DRC.json")
    r = subprocess.run([CLI, "pcb", "drc", "--format", "json", "--severity-all", "--schematic-parity", "-o", o, f], capture_output=True, text=True, encoding="utf-8", errors="replace")
    j = json.load(open(o, encoding="utf-8"))
    c = collections.Counter((x["severity"], x["type"]) for x in j["violations"])
    return j, c, len(j["unconnected_items"]), collections.Counter((x["severity"], x["type"]) for x in j.get("schematic_parity", [])), r
