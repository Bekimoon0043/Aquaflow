# Builds the AquaFlow controller design pack (one self-contained HTML page).
# Usage: python build_pack.py   (writes design-pack.html, 3d/*.glb and data/*.csv beside the tools folder)
import csv
import html
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import model3d  # noqa: E402

WARN = []


def esc(s):
    return html.escape(str(s), quote=False)


class Svg:
    def __init__(self, n, w, h, label):
        self.n, self.w, self.h, self.label, self.out = n, w, h, label, []

    def defs(self):
        d = "<defs>"
        for suf, cls in (("k", "ink"), ("w", "wet"), ("s", "safe"), ("o", "own")):
            d += (
                f'<marker id="m{self.n}{suf}" viewBox="0 0 10 10" refX="9" refY="5" '
                f'markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
                f'<path d="M0 0L10 5L0 10z" class="f-{cls}"/></marker>'
            )
        return d + "</defs>"

    def rect(self, x, y, w, h, cls, rx=4):
        self.out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" class="{cls}"/>')

    def box(self, x, y, w, h, lines, cls="b"):
        self.rect(x, y, w, h, cls)
        lh = 15
        y0 = y + h / 2 - (len(lines) - 1) * lh / 2 + 4
        for i, t in enumerate(lines):
            if len(t) * 7.3 > w - 6:
                WARN.append(f"fig {self.n}: '{t}' too wide for box {w}")
            c = "tb" if i == 0 else "ts"
            self.out.append(
                f'<text x="{x + w / 2:.1f}" y="{y0 + i * lh:.1f}" text-anchor="middle" class="{c}">{esc(t)}</text>'
            )

    def text(self, x, y, t, cls="ts", anchor="start"):
        wpx = len(t) * 7.3
        left = x if anchor == "start" else (x - wpx / 2 if anchor == "middle" else x - wpx)
        if left < 0 or left + wpx > self.w:
            WARN.append(f"fig {self.n}: text '{t}' leaves the drawing")
        self.out.append(f'<text x="{x}" y="{y}" text-anchor="{anchor}" class="{cls}">{esc(t)}</text>')

    def line(self, pts, cls="l", end="k", start=None):
        p = " ".join(f"{a},{b}" for a, b in pts)
        me = f' marker-end="url(#m{self.n}{end})"' if end else ""
        ms = f' marker-start="url(#m{self.n}{start})"' if start else ""
        self.out.append(f'<polyline points="{p}" class="{cls}"{me}{ms}/>')

    def dot(self, x, y, cls="f-ink"):
        self.out.append(f'<circle cx="{x}" cy="{y}" r="3.2" class="{cls}"/>')

    def render(self):
        return (
            f'<svg viewBox="0 0 {self.w} {self.h}" role="img" aria-label="{html.escape(self.label)}">'
            f"{self.defs()}{''.join(self.out)}</svg>"
        )


def figure(svg, sheet, title, caption):
    return (
        f'<figure><div class="sheet-tag">Sheet {sheet}</div><h3>{esc(title)}</h3>'
        f'<div class="draw">{svg.render()}</div><figcaption>{caption}</figcaption></figure>'
    )


def table(headers, rows, cls=""):
    h = "".join(f"<th>{c}</th>" for c in headers)
    b = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rows)
    return f'<div class="tw"><table class="{cls}"><thead><tr>{h}</tr></thead><tbody>{b}</tbody></table></div>'


EST = '<span class="chip">estimate</span>'

# ---------------------------------------------------------------- Sheet 1
s1 = Svg(1, 1050, 500, "The PC talks to the head unit over Ethernet; the head drives five module types over a module bus; each module type connects to one kind of field device; the safety relay is hard-wired.")
s1.box(20, 110, 180, 86, ["AquaFlow on the PC", "design, simulate", "program, monitor"])
s1.line([(200, 153), (282, 153)], start="k")
s1.text(20, 226, "Ethernet. Today's software")
s1.text(20, 242, "can drive it through:")
s1.text(20, 262, "S7 contract (port 102)", "tb")
s1.text(20, 278, "Art-Net / sACN input", "tb")
s1.text(20, 294, "Modbus TCP server", "tb")
s1.box(20, 340, 180, 70, ["Stage 2", "show and music stored", "in the head, PC off"], "bd")
s1.rect(250, 40, 430, 440, "rk", 6)
s1.text(264, 64, "AQUAFLOW CONTROLLER (own brand)", "tb to")
s1.rect(270, 80, 170, 380, "b")
s1.text(355, 100, "HEAD", "tb", "middle")
s1.box(282, 112, 146, 130, ["Compute module", "Linux", "show store, audio", "scheduler", "web page, updates"], "bo")
s1.box(282, 300, 146, 140, ["I/O microcontroller", "output timing", "DMX framing", "watchdog", "interlocks"], "bo")
s1.line([(355, 242), (355, 300)], start="k")
s1.text(363, 276, "commands")
s1.line([(470, 128), (470, 416)], "l lb", end=None)
s1.line([(428, 370), (470, 370)], end=None)
s1.text(470, 440, "module", "ts", "middle")
s1.text(470, 455, "bus", "ts", "middle")
mods = [
    (["DO-16", "16 valve outputs"], ["Show valves", "24 V DC coils"], "24 V switched", "fwd", "bw"),
    (["DI-16", "16 inputs"], ["Switches and status", "level, pressure, drives"], "24 V signals", "back", "b"),
    (["AIO-4", "4 analog in or out"], ["Pump drives (VFD)", "speed reference"], "0-10 V / 4-20 mA", "fwd", "b"),
    (["DMX-4", "4 isolated universes"], ["Lights, moving nozzles", "DMX fixtures"], "DMX512 / RDM", "both", "bw"),
    (["PWR-MON", "power + relay monitor"], ["Safety relay + E-stop", "certified, hard-wired"], "relay state", "back", "bs"),
]
for i, (m, dev, lab, direction, dcls) in enumerate(mods):
    y = 100 + 72 * i
    s1.box(500, y, 160, 56, m, "bo")
    s1.line([(470, y + 28), (500, y + 28)], end=None)
    s1.box(830, y, 190, 56, dev, dcls)
    if direction == "fwd":
        s1.line([(660, y + 28), (830, y + 28)])
    elif direction == "back":
        s1.line([(830, y + 28), (660, y + 28)])
    else:
        s1.line([(660, y + 28), (830, y + 28)], start="k")
    s1.text(755, y + 20, lab, "ts", "middle")
s1.text(755, 100 + 72 * 4 + 44, "monitor only", "ts", "middle")
s1.line([(1020, 416), (1036, 416), (1036, 128), (1020, 128)], "l ls", end="s")
s1.line([(1036, 272), (1020, 272)], "l ls", end="s")
s1.text(1020, 466, "hard-wired: removes valve power and drive STO", "ts tsf", "end")

# ---------------------------------------------------------------- Sheet 2
s2 = Svg(2, 1010, 430, "Two separate 24 volt domains: an earthed cabinet side for logic and an unearthed wet side for valves and lights, joined only through safety-rated isolation.")
s2.rect(20, 40, 480, 360, "rg", 0)
s2.rect(500, 40, 490, 360, "rgw", 0)
s2.text(36, 64, "CABINET SIDE: may be earthed", "tb")
s2.text(516, 64, "WET SIDE: SELV, never earthed, 30 V DC max", "tb tw")
s2.line([(500, 40), (500, 400)], "l lbar", end=None)
s2.text(500, 420, "isolation rated as a safety barrier", "tb", "middle")
s2.box(40, 90, 140, 56, ["Mains", "230 / 400 V AC"])
s2.box(420, 90, 160, 56, ["24 V supply B", "safety-isolating"])
s2.box(620, 90, 150, 56, ["Safety relay", "contact"], "bs")
s2.box(220, 210, 160, 56, ["Head + module logic", "Ethernet, USB"])
s2.box(420, 210, 160, 56, ["Isolators inside", "DO-16 and DMX-4"])
s2.box(620, 210, 150, 56, ["Output + port side", "of the modules"], "bw")
s2.box(820, 210, 160, 56, ["Valves and lights", "in the basin"], "bw")
s2.box(220, 320, 160, 56, ["24 V supply A", "0 V bonded to earth"])
s2.line([(180, 118), (420, 118)])
s2.line([(110, 146), (110, 348), (220, 348)])
s2.line([(300, 320), (300, 266)])
s2.text(308, 297, "24 V logic")
s2.line([(580, 118), (620, 118)], "l lw", end="w")
s2.line([(695, 146), (695, 210)], "l lw", end="w")
s2.text(703, 182, "24 V valve power", "ts tw")
s2.line([(380, 238), (420, 238)], start="k")
s2.line([(580, 238), (620, 238)], "l lw", end="w", start="w")
s2.line([(770, 238), (820, 238)], "l lw", end="w")
s2.line([(300, 376), (300, 386)], end=None)
s2.line([(288, 386), (312, 386)], end=None)
s2.line([(292, 390), (308, 390)], end=None)
s2.line([(296, 394), (304, 394)], end=None)
s2.text(620, 330, "No earth connection on this side:", "ts tw")
s2.text(620, 346, "not the 0 V, and not a cable shield", "ts tw")
s2.text(620, 362, "that runs into the basin.", "ts tw")

# ---------------------------------------------------------------- Sheet 3
s3 = Svg(3, 1000, 330, "One valve output channel: fused wet-side supply, safety relay contact, high-side switch with diagnostics, an on-board suppressor that absorbs turn-off energy, and no flyback diode at the coil.")
s3.box(20, 150, 120, 56, ["Wet-side 24 V", "supply B"], "bw")
s3.box(170, 150, 110, 56, ["Fuse", "per group of 8"])
s3.box(310, 150, 120, 56, ["Safety relay", "contact"], "bs")
s3.box(470, 150, 170, 56, ["High-side switch IC", "8 ch, diagnostics"], "bo")
s3.box(800, 150, 160, 56, ["Valve coil", "24 V DC, 0.2-1.4 A"], "bw")
s3.line([(140, 178), (170, 178)])
s3.line([(280, 178), (310, 178)])
s3.line([(430, 178), (470, 178)])
s3.line([(640, 178), (800, 178)])
s3.dot(705, 178)
s3.box(650, 222, 110, 44, ["Suppressor", "on the board"], "bo")
s3.line([(705, 178), (705, 222)], end=None)
s3.line([(705, 266), (705, 290)], end=None)
s3.dot(705, 290)
s3.line([(880, 206), (880, 290), (80, 290), (80, 206)])
s3.text(400, 308, "0 V return (unearthed)", "ts", "middle")
s3.box(380, 40, 130, 50, ["Module MCU"])
s3.box(560, 40, 160, 50, ["Supervisor chip", "external watchdog"])
s3.line([(510, 65), (560, 65)])
s3.text(535, 30, "health pulse", "ts", "middle")
s3.line([(490, 90), (490, 150)])
s3.text(484, 124, "SPI", "ts", "end")
s3.line([(600, 90), (600, 150)])
s3.text(608, 124, "enable")
s3.text(880, 118, "no flyback diode at the coil", "ts tsf", "middle")
s3.text(880, 134, "(release 10 ms, not 3.5 ms)", "ts tsf", "middle")
s3.text(642, 240, "takes the turn-off", "ts", "end")
s3.text(642, 256, "energy, 1-3 W", "ts", "end")

# ---------------------------------------------------------------- Sheet 4
s4 = Svg(4, 1000, 375, "The hard-wired safety relay removes valve power and drive torque on its own; inside the controller three independent watchdog layers force the outputs off.")
s4.box(40, 62, 150, 56, ["E-stop buttons", "normally closed"], "bs")
s4.box(260, 62, 190, 56, ["Safety relay", "certified device"], "bs")
s4.box(560, 30, 200, 50, ["Valve power contactor"], "bs")
s4.box(560, 100, 200, 50, ["Drive STO inputs"], "bs")
s4.box(820, 30, 160, 50, ["Valves lose power"])
s4.box(820, 100, 160, 50, ["Pumps stop"])
s4.line([(190, 90), (260, 90)], "l ls", end="s")
s4.line([(450, 90), (505, 90), (505, 55), (560, 55)], "l ls", end="s")
s4.line([(505, 90), (505, 125), (560, 125)], "l ls", end="s")
s4.line([(760, 55), (820, 55)], "l ls", end="s")
s4.line([(760, 125), (820, 125)], "l ls", end="s")
s4.line([(355, 118), (355, 176)], "l ld")
s4.text(345, 152, "relay state read by PWR-MON (monitor only)", "ts", "end")
s4.line([(20, 190), (980, 190)], "l ld", end=None)
s4.text(20, 214, "INSIDE THE CONTROLLER: orderly shutdown, no safety rating", "tb")
s4.box(40, 232, 220, 72, ["1. Stream watchdog", "firmware: no valid", "commands for 1 s"], "bo")
s4.box(290, 232, 220, 72, ["2. Supervisor chip", "microcontroller stops", "sending its pulse"], "bo")
s4.box(540, 232, 220, 72, ["3. Switch IC watchdog", "SPI falls silent", "(IPS8200HQ has this)"], "bo")
s4.box(810, 232, 170, 72, ["Outputs forced off", "valves off, analog 0,", "until armed again"])
s4.line([(150, 304), (150, 340)], end=None)
s4.line([(400, 304), (400, 340)], end=None)
s4.line([(650, 304), (650, 340)], end=None)
s4.line([(150, 340), (895, 340), (895, 304)])
s4.text(520, 360, "any one layer is enough", "ts", "middle")

# ---------------------------------------------------------------- Sheet 5
s5 = Svg(5, 1070, 270, "One isolated DMX/RDM port: microcontroller, isolator with isolated 5 volt supply, RS-485 driver, bias and terminator, surge chain, screw terminals; the isolated common is tied to chassis through a gas tube and capacitor.")
s5.line([(280, 50), (280, 250)], "l lbar", end=None)
s5.text(270, 66, "logic side", "ts", "end")
s5.text(290, 66, "port side, marked ISO", "ts tw")
s5.box(20, 90, 140, 56, ["Module MCU", "UART + direction"])
s5.box(200, 90, 160, 56, ["Isolator", "+ isolated 5 V"], "bo")
s5.box(400, 90, 150, 56, ["RS-485 driver", "5 V bus side"], "bw")
s5.box(590, 90, 140, 56, ["Line bias +", "120 Ω terminator"], "bw")
s5.box(770, 90, 140, 56, ["Surge chain", "limiter, TVS, tube"], "bw")
s5.box(950, 90, 100, 56, ["Terminals", "D+ D- COM"], "bw")
for a, b in ((160, 200), (360, 400), (550, 590), (730, 770), (910, 950)):
    s5.line([(a, 118), (b, 118)], start="k")
s5.line([(475, 146), (475, 196)], end=None)
s5.box(380, 196, 210, 50, ["Gas tube + capacitor", "isolated common to chassis"], "bw")
s5.line([(590, 221), (640, 221)], end=None)
s5.line([(640, 209), (640, 233)], "l lb", end=None)
s5.text(650, 225, "chassis")
s5.text(770, 190, "RDM: driver released within")
s5.text(770, 206, "176 µs, from an interrupt")

# ---------------------------------------------------------------- Sheet 6
s6 = Svg(6, 1000, 300, "Module counts for three cases: the installed 64-valve site, the Lebu fountain with 134 valves, and the software contract maximum of 512 valves.")
cases = [
    ("Installed site: 64 valves, 7 pumps", [("V", 4), ("I", 2), ("A", 2), ("D", 1), ("P", 1)]),
    ("Lebu: 134 valves, 4 pumps, 146 lights", [("V", 9), ("I", 1), ("A", 1), ("D", 1), ("P", 1)]),
    ("Software contract maximum: 512 valves, 16 pumps", [("V", 32), ("I", 3), ("A", 4), ("D", 1), ("P", 1)]),
]
names = {"V": "DO-16", "I": "DI-16", "A": "AIO-4", "D": "DMX-4", "P": "PWR-MON"}
for r, (title, units) in enumerate(cases):
    y = 24 + r * 84
    s6.text(20, y, title, "tb")
    x = 20
    s6.box(x, y + 10, 46, 36, ["HEAD"], "bo")
    x += 50
    for letter, count in units:
        for _ in range(count):
            s6.rect(x, y + 10, 14, 36, "bw" if letter == "V" else "b", 2)
            s6.out.append(f'<text x="{x + 7}" y="{y + 33}" text-anchor="middle" class="ts">{letter}</text>')
            x += 16
        x += 6
    s6.text(20, y + 62, "HEAD + " + " + ".join(f"{c} {names[l]}" for l, c in units))
s6.text(20, 284, "V = DO-16 valve module · I = DI-16 · A = AIO-4 · D = DMX-4 · P = PWR-MON")

# ---------------------------------------------------------------- Sheet 7
s7 = Svg(7, 1000, 345, "Cabinet power flow: main switch and protection feed the pump drives, the safety-isolating wet-side supplies and the cabinet supply; the safety relay removes wet-side power and drive torque.")
s7.box(20, 150, 150, 56, ["Main switch", "+ surge protection"])
s7.box(210, 150, 150, 56, ["Breakers", "+ 30 mA devices"])
s7.box(420, 40, 170, 56, ["Pump drives", "with filters"])
s7.box(640, 40, 160, 56, ["Pumps"])
s7.box(420, 150, 170, 56, ["24 V supplies B", "safety-isolating"], "bw")
s7.box(640, 150, 160, 56, ["Safety relay", "contact"], "bs")
s7.box(840, 150, 140, 56, ["Valves, lights", "in the basin"], "bw")
s7.box(420, 260, 170, 56, ["24 V supply A", "cabinet side"])
s7.box(640, 260, 160, 56, ["Controller, switch,", "router"], "bo")
s7.line([(170, 178), (210, 178)])
s7.line([(360, 178), (420, 178)])
s7.line([(390, 178), (390, 68), (420, 68)])
s7.line([(390, 178), (390, 288), (420, 288)])
s7.dot(390, 178)
s7.line([(590, 68), (640, 68)])
s7.line([(590, 178), (640, 178)], "l lw", end="w")
s7.line([(800, 178), (840, 178)], "l lw", end="w")
s7.line([(590, 288), (640, 288)])
s7.line([(720, 150), (720, 123), (505, 123), (505, 96)], "l ls", end="s")
s7.text(612, 116, "hard-wired STO", "ts tsf", "middle")
s7.line([(720, 206), (720, 260)], "l ld")
s7.text(728, 238, "state")
s7.line([(800, 288), (910, 288), (910, 206)], "l lw", end="w")
s7.text(812, 306, "switched outputs, DMX", "ts tw")
s7.box(20, 260, 340, 56, ["Climate control sized for 50 °C outside", "drive makers recommend 35 °C air"], "bd")

# ---------------------------------------------------------------- Sheet 8
s8 = Svg(8, 1000, 262, "Timeline from December 2026: the branded cabinet in 2 to 5 months, the head and valve module in 12 to 18 months, then the full family and new markets.")
X0, PM = 230, 30.4


def mx(m):
    return round(X0 + m * PM, 1)


for m, lab in ((0, "Dec 2026"), (6, "Jun 2027"), (12, "Dec 2027"), (18, "Jun 2028"), (24, "Dec 2028")):
    s8.line([(mx(m), 34), (mx(m), 212)], "l lg", end=None)
    s8.text(mx(m), 24, lab, "ts", "middle" if m else "start")
rows8 = [
    ("0  Branded cabinet", 0, 2, 5, None),
    ("1  Head + valve module", 0, 12, 18, None),
    ("2  Full module family", 18, None, 24, "duration not estimated"),
    ("3  EU, then USA", 18, None, 24, "after certified units"),
]
for i, (lab, a, solid, b, note) in enumerate(rows8):
    y = 48 + i * 40
    s8.text(20, y + 17, lab, "tb")
    if solid is not None:
        s8.rect(mx(a), y, mx(solid) - mx(a), 24, "bar", 3)
        s8.rect(mx(solid), y, mx(b) - mx(solid), 24, "barr", 3)
    else:
        s8.rect(mx(a), y, mx(b) - mx(a), 24, "bd", 3)
        s8.text(mx(a) + 8, y + 16, note)
s8.line([(mx(12), 40), (mx(12), 218)], "l ls ld", end=None)
s8.text(mx(12) + 6, 228, "11 Dec 2027: EU cyber rules apply in full", "ts tsf")
s8.text(20, 252, "solid = earliest finish · pale = estimate range · dashed = not estimated")

# ================================================================ page
CSS = """
:root{
  /* layout: one reading column, figures and tables break out to full width; engineering-sheet feel */
  --bg:#f3f6f7; --panel:#ffffff; --ink:#16242e; --muted:#566974; --rule:#c8d3d9; --region:#e8edef;
  --own:#0b6b86; --own-bg:#e1f0f4; --wet:#2552bf; --wet-bg:#e4ebfb; --safe:#b0261c; --safe-bg:#fbe8e5;
  --warn:#7a5200; --warn-bg:#f9eed6;
  --display:"IBM Plex Sans Condensed","Arial Narrow",Arial,sans-serif;
  --body:"IBM Plex Sans","Segoe UI",Arial,sans-serif;
  --mono:"IBM Plex Mono",Consolas,monospace;
}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){
  --bg:#0f171c; --panel:#18232a; --ink:#e3ebef; --muted:#97a8b2; --rule:#2d3c45; --region:#151f25;
  --own:#62c6de; --own-bg:#11343f; --wet:#93b2ff; --wet-bg:#172447; --safe:#ff8d82; --safe-bg:#3b1a17;
  --warn:#efc467; --warn-bg:#382b10; color-scheme:dark}}
:root[data-theme="dark"]{
  --bg:#0f171c; --panel:#18232a; --ink:#e3ebef; --muted:#97a8b2; --rule:#2d3c45; --region:#151f25;
  --own:#62c6de; --own-bg:#11343f; --wet:#93b2ff; --wet-bg:#172447; --safe:#ff8d82; --safe-bg:#3b1a17;
  --warn:#efc467; --warn-bg:#382b10; color-scheme:dark}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--body);font-size:16px;line-height:1.55}
main{max-width:1080px;margin:0 auto;padding:28px 20px 64px}
header{border-bottom:2px solid var(--ink);padding-bottom:18px;margin-bottom:8px}
.doc{font-family:var(--mono);font-size:12.5px;color:var(--muted);letter-spacing:.04em;text-transform:uppercase}
h1{font-family:var(--display);font-weight:600;font-size:clamp(30px,5vw,44px);line-height:1.08;margin:8px 0 10px;text-wrap:balance}
h2{font-family:var(--display);font-weight:600;font-size:26px;line-height:1.15;margin:44px 0 6px;padding-top:14px;border-top:1px solid var(--rule);text-wrap:balance}
h3{font-family:var(--display);font-weight:600;font-size:19px;margin:0 0 10px;text-wrap:balance}
h4{font-family:var(--body);font-weight:600;font-size:16px;margin:22px 0 4px}
p,ul,ol{max-width:70ch;margin:10px 0}
li{margin:5px 0}
.lede{font-size:18px;max-width:68ch}
.notes{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.note{font-size:13.5px;background:var(--warn-bg);color:var(--warn);border:1px solid var(--warn);border-radius:4px;padding:4px 10px}
nav{display:flex;flex-wrap:wrap;gap:6px 16px;margin:16px 0 0;font-size:14px}
a{color:var(--own)}
a:focus-visible{outline:2px solid var(--own);outline-offset:2px}
.keys{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;margin:18px 0}
.key{background:var(--panel);border:1px solid var(--rule);border-left:4px solid var(--own);border-radius:4px;padding:12px 14px}
.key b{display:block;font-family:var(--display);font-size:18px;margin-bottom:2px}
.key span{font-size:14.5px;color:var(--muted)}
figure{margin:22px 0;background:var(--panel);border:1px solid var(--rule);border-radius:6px;padding:16px 16px 14px}
.sheet-tag{font-family:var(--mono);font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.06em}
.draw{overflow-x:auto}
.draw svg{display:block;width:100%;min-width:760px;height:auto}
figcaption{font-size:14.5px;color:var(--muted);max-width:86ch;margin-top:10px}
svg text{font-family:var(--mono);font-size:12px;fill:var(--ink)}
svg .tb{font-weight:600}
svg .ts{fill:var(--muted)}
svg .tw{fill:var(--wet)} svg .tsf{fill:var(--safe)} svg .to{fill:var(--own)}
svg .b{fill:var(--panel);stroke:var(--ink);stroke-width:1.2}
svg .bo{fill:var(--own-bg);stroke:var(--own);stroke-width:1.4}
svg .bw{fill:var(--wet-bg);stroke:var(--wet);stroke-width:1.4}
svg .bs{fill:var(--safe-bg);stroke:var(--safe);stroke-width:1.4}
svg .bd{fill:none;stroke:var(--muted);stroke-width:1.2;stroke-dasharray:5 4}
svg .rk{fill:none;stroke:var(--own);stroke-width:1.6}
svg .rg{fill:var(--region)} svg .rgw{fill:var(--wet-bg);opacity:.45}
svg .bar{fill:var(--own);stroke:none} svg .barr{fill:var(--own);opacity:.35;stroke:none}
svg .l{fill:none;stroke:var(--ink);stroke-width:1.3}
svg .lw{stroke:var(--wet)} svg .ls{stroke:var(--safe);stroke-width:1.8}
svg .ld{stroke-dasharray:5 4} svg .lb{stroke-width:3} svg .lg{stroke:var(--rule);stroke-width:1}
svg .lbar{stroke-width:3;stroke-dasharray:9 5}
svg .f-ink{fill:var(--ink)} svg .f-wet{fill:var(--wet)} svg .f-safe{fill:var(--safe)} svg .f-own{fill:var(--own)}
.tw{overflow-x:auto;margin:14px 0}
table{border-collapse:collapse;width:100%;font-size:14.5px;background:var(--panel);min-width:560px}
th,td{text-align:left;vertical-align:top;padding:8px 10px;border-bottom:1px solid var(--rule)}
th{font-family:var(--mono);font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);border-bottom:2px solid var(--ink)}
td:first-child{font-weight:600}
table.num td:not(:first-child){font-variant-numeric:tabular-nums;white-space:nowrap}
.chip{font-family:var(--mono);font-size:11px;background:var(--warn-bg);color:var(--warn);border:1px solid var(--warn);border-radius:3px;padding:0 5px;white-space:nowrap}
.pick td{background:var(--own-bg)}
code{font-family:var(--mono);font-size:.92em}
footer{margin-top:48px;padding-top:14px;border-top:2px solid var(--ink);font-size:14px;color:var(--muted)}
"""

parts = []
A = parts.append

A(f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AquaFlow controller design pack</title>
<meta name="claude:search" content="Design pack for an own-brand fountain show controller: eight engineering diagrams, a 3D model you can turn, a module family, candidate parts, a manufacturing data checklist, budget and timeline. A reader looks through the sheets and tables to see what to build, in what order, and what is still unverified. Technical document layout with block diagrams and tables. Also called a hardware design brief or controller architecture pack.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600&family=IBM+Plex+Sans:wght@400;600&family=IBM+Plex+Sans+Condensed:wght@600&display=swap" rel="stylesheet">
<style>{CSS}{model3d.VIEWER_CSS}</style>
</head>
<body>
<main>
<header>
<div class="doc">Design pack · 15 December 2026 · research stage, nothing built or tested</div>
<h1>AquaFlow controller design pack</h1>
<p class="lede">Build the controller as a family of simple modules around a bought-in computer module, starting with the 24 V valve outputs. Sell a branded cabinet on the Siemens PLC you already own while the hardware is developed.</p>
<div class="notes">
<span class="note">Every cost and schedule figure is a research estimate, not a quote</span>
<span class="note">Only the I-CAN path has moved a real fountain so far</span>
<span class="note">Standards readings need a compliance consultant to confirm</span>
</div>
<nav aria-label="Sections">
<a href="#system">System</a><a href="#electrical">Electrical rules</a><a href="#sizing">Sizing</a><a href="#cabinet">Cabinet</a><a href="#model">3D model</a>
<a href="#plan">Stages and cost</a><a href="#parts">Parts</a><a href="#package">Manufacturing package</a>
<a href="#rules">Standards</a><a href="#software">Software</a><a href="#afc1">AFC-1 draft</a><a href="#next">Next steps</a>
</nav>
</header>

<div class="keys">
<div class="key"><b>Valves first</b><span>Every fountain controller on sale is a DMX show player that switches no valves. Valve outputs with diagnostics are the gap.</span></div>
<div class="key"><b>16 pumps, 512 valves, 10 ms</b><span>The capacities AquaFlow's own Siemens contract already carries. Real sites have 64 to 134 valves.</span></div>
<div class="key"><b>Unearthed 24 V DC in the water</b><span>The fountain wiring standard allows only SELV in the basin and says PELV is not permitted.</span></div>
<div class="key"><b>12 to 18 months</b><span>To first certified head and valve module, for roughly $100,000 to 250,000 of outside spend. {EST}</span></div>
</div>

<h2 id="system">What to build</h2>
<p>A head unit holds the shows and talks to the PC. It drives a row of single-purpose modules over a module bus. Each module type serves one kind of field device, so a site is sized by counting modules.</p>
""")
A(figure(s1, 1, "System layout: one head, five module types",
         "The head has two processors. The Linux computer module stores shows and music; the small microcontroller owns every output and the watchdog, so outputs stay safe while Linux boots or updates. "
         "The three Ethernet interfaces on the left already exist in AquaFlow, so the first boards can be driven without new PC software. Pump drives also get a Modbus RTU line from the head for start, stop and fault status (not drawn)."))
A(table(["Module", "What it does", "Capacity and where it comes from"], [
    ["HEAD", "Computer module plus I/O microcontroller: show store, audio, scheduler, two Ethernet ports, isolated Modbus RTU, two isolated DMX/RDM ports", "Serves the existing contract of 16 pumps, 512 valves and 32 lights unchanged"],
    ["DO-16", "Sixteen 24 V valve outputs in two separately fed groups of eight, with per-channel fault reporting", "4 modules = 64 valves, 9 = 144, 32 = 512. A 0.7 to 1 A version and a 2 A version cover coils from 4 W to 33 W"],
    ["DI-16", "Sixteen 24 V inputs with broken-wire detection, two with pulse capture", "Five safety monitors the contract expects, run and fault per pump, level floats, a pulse wind sensor"],
    ["AIO-4", "Four analog channels, each set by software to voltage or current, input or output", "Speed references for 4 to 9 pump drives; 4 to 20 mA level, pressure, flow and wind inputs"],
    ["DMX-4", "Four individually isolated DMX/RDM ports; also works alone as an Art-Net/sACN node", "Real sites need 1 to 2 universes; the largest concept designs need 7 to 12"],
    ["PWR-MON", "Wet-side supply voltage monitoring, safety relay status inputs, hardware enable line onto the bus", "One per rack. Valve current does not pass through it: 64 valves can draw 32 to 64 A, so each group of eight is fed through its own standard fuse terminal in the cabinet"],
]))

A("""<h2 id="electrical">Electrical rules that shape the board</h2>
<p>Four circuits decide whether the product is legal to install, fast enough for a show and able to survive a plant room. Each sheet shows one.</p>""")
A(figure(s2, 2, "Two 24 V domains, joined only through safety-rated isolation",
         "IEC 60364-7-702 allows only SELV in the water: an extra-low voltage from a safety-isolating source with no connection to earth, at most 30 V DC where people enter the basin. "
         "Ordinary cabinet practice earths the 0 V, which makes the circuit PELV, and the standard says PELV is not permitted. So valves, lights and in-water data get their own unearthed supply, and the isolation inside the modules is rated as a safety barrier. "
         "This is the researchers' reading of the standard and needs a consultant's confirmation."))
A(figure(s3, 3, "One valve output channel",
         "The switch IC clamps the coil voltage hard at turn-off, which releases the valve in about 3.5 ms; a flyback diode across the coil stretches that to about 10 ms (TI measurement). The clamp energy turns into heat: "
         "an estimated 0.4 W per channel for a 10 W coil switching five times a second, so an on-board suppressor takes it. That estimate assumes a coil inductance of 0.5 H. Measure real valves before fixing the design."))
A(figure(s4, 4, "Safety chain and the three watchdog layers",
         "The controller claims no safety function. A certified safety relay removes valve power and drive torque by wire, and the controller only reads its state. Inside the controller, three independent layers force outputs off, and they stay off until an operator arms the system again. "
         "The 1 s stream timeout matches the watchdog AquaFlow's Siemens contract already uses."))
A(figure(s5, 5, "One isolated DMX/RDM port",
         "Every universe is its own isolated port, so one flooded cable cannot take down the others. The bus side runs at 5 V because RDM needs the line biased when nobody is driving it. "
         "The same cell serves the Modbus RTU port to the pump drives. Outdoor lightning protection is an extra device at the cabinet boundary, not part of this cell."))

A("""<h2 id="sizing">Sizing for real sites</h2>
<p>Module counts below are arithmetic from the module capacities: one valve per DO-16 channel, one speed reference per pump on AIO-4, and five safety monitors plus run and fault per pump on DI-16.</p>""")
A(figure(s6, 6, "Racks for three cases",
         "The installed site and Lebu come from AquaFlow's own status log. The third row is the largest system the current software contract can address; a site that size is better split into one head per basin-side box than built as one long rack. "
         "Each group of eight valves is fed through its own fuse terminal in the cabinet, so one power-monitor module per rack is enough."))

A("""<h2 id="cabinet">The cabinet</h2>
<p>The cabinet is a separate product from the controller, with its own rules (EN 61439). The company that designs it is responsible for design verification, and each panel shop tests every unit it builds.</p>""")
A(figure(s7, 7, "Cabinet power flow",
         "The same layout serves Stage 0, where a Siemens S7-1215C sits in the controller position. Heat is the hard part in hot countries: at 50 °C outside, the cabinet walls add heat, so it needs an air conditioner rated for that ambient or a ventilated plant room."))

A("""<h2 id="model">3D model</h2>
<p>A concept model of the hardware at real scale: what one of each module looks like on the rail, how long the rack is for the installed 64-valve site, and how that rack sits in a cabinet with seven pump drives.</p>""")
A(model3d.viewer_html())

A("""<h2 id="plan">Stages, cost and time</h2>
<p>Four routes lead to an own-brand controller. The recommendation is the second route for the product and the fourth as a bridge that earns money while the hardware is developed.</p>""")
A(table(["Route", f"Engineering spend {EST}", f"Time to first sale {EST}", "Verdict"], [
    ["Fully custom electronics", "EUR 300k to 700k", "20 to 30 months", "Only pays above about 50,000 units a year"],
    ["<span>Computer module + own carrier + own I/O modules</span>", "EUR 100k to 250k", "10 to 16 months", "Recommended product route"],
    ["Rebadged OEM controller", "EUR 20k to 80k", "4 to 9 months", "Minimum orders of 200 to 250 a year; still no valve drivers or isolated DMX"],
    ["Branded cabinet on a standard PLC", "EUR 15k to 50k, plus EUR 6k to 15k parts each", "2 to 5 months", "Recommended bridge: sellable now, easy to copy"],
]))
A(figure(s8, 8, "Staged timeline",
         "Stage 0 turns the untested Siemens contract into a tested one and produces the valve and cable measurements the hardware design needs. Stage 1 overlaps it. Durations are research estimates; Stage 2 was not estimated."))
A("<h4>Budget for the full five-module family, first batch of 50 sets " + EST + "</h4>")
A(table(["Item", "Low (US$)", "High (US$)"], [
    ["Contracted hardware engineering, 1,200 to 2,000 hours", "60,000", "200,000"],
    ["Module firmware, if contracted", "15,000", "60,000"],
    ["Prototypes: five boards, three revisions each", "12,000", "30,000"],
    ["Lab equipment", "5,000", "20,000"],
    ["Production test jigs, five types", "3,000", "15,000"],
    ["EMC and safety testing for the family", "15,000", "45,000"],
    ["Housing printing and machining, labels, packaging", "2,000", "8,000"],
    ["IEEE MAC address block", "910", "910"],
    ["Cabinet design kit and one reference cabinet", "10,000", "30,000"],
    ["First batch of 50 sets plus buffer stock", "20,000", "45,000"],
    ["Contingency, 25 %", "35,000", "110,000"],
    ["Total", "about 180,000", "about 560,000"],
], "num"))
A("<p>With one experienced hardware engineer on staff, the cash cost without salary falls to about $70,000 to 200,000. Starting with only the head and the valve module brings the first phase to roughly $100,000 to 250,000.</p>")

A("""<h2 id="parts">Candidate parts</h2>
<p>Prices are distributor snapshots from December 2026. None of the smart I/O chips has a drop-in second source, so list an alternate for each from the first release and hold about a year of stock of the critical ones.</p>""")
A(table(["Block", "First choice", "Alternate", "Price seen"], [
    ["Computer", "Raspberry Pi Compute Module 5 (made until at least January 2036)", "Toradex Verdin AM62", "US$67.50 to 102.50"],
    ["Valve outputs, 0.7 to 1 A", "ST IPS8200HQ-1, 8 channels, watchdog built in", "ADI MAX14915", "US$4.20 to 4.61"],
    ["Valve outputs, 2 A", "TI TPS274C65, 4 channels", "TI TPS274160", "about US$3.75"],
    ["Digital inputs", "ADI MAX22190, 8 channels, plus isolator", "TI ISO1228", "US$2.71 at 1,000"],
    ["Analog", "ADI AD74413R, 4 universal channels", "TI DAC8775 (outputs only)", "US$13.68 to 21.22"],
    ["DMX and Modbus ports", "ADI ADM2587E", "TI ISO1410 + THVD2419", "US$4.39 to 5.91"],
    ["Ethernet", "Microchip KSZ8863 3-port switch", "TI DP83826 single PHY", "US$3.64 to 4.00"],
    ["Logic power entry", "TI TPS2660 electronic fuse + isolated converter", "discrete design", "not captured"],
    ["Housing", "Phoenix Contact ME-IO with in-rail bus", "Weidmüller CH20M, Italtronic Modulbox", "£45.74 a set"],
]))
A("<p>Choose the housing family before board layout starts: the board outline, bus connector and terminal positions all come from the housing maker's drawings. Coat every board, use gold finish and 5.08 mm field terminals, and design for 60 °C cabinet air with no fan.</p>")

A("""<h2 id="package">The manufacturing data package</h2>
<p>A product is ready for manufacture when a contract manufacturer can build, program, test and pack it from documents alone. Per board revision that means:</p>""")
A(table(["Deliverable", "Contents"], [
    ["Schematic and fabrication data", "Schematic PDF with revision; Gerber X2 and drill files; netlist for bare-board test"],
    ["Fabrication drawing", "Outline, layer stack, material, copper weights, gold finish, IPC class, panel drawing"],
    ["Bill of materials", "Manufacturer part numbers, approved alternates, do-not-fit list, lifecycle status"],
    ["Assembly data", "Pick-and-place file, assembly drawings, polarity marks, coating areas and keep-outs"],
    ["Firmware and provisioning", "Images with checksums, programming and secure-boot procedure, serial and MAC allocation, key injection"],
    ["Test specification", "Test points, limits, jig drawings and software, pass/fail record format, burn-in profile"],
    ["Mechanical, labels, packaging", "Housing part numbers, machining and printing drawings, rating and serial labels, packaging"],
    ["Control documents", "Golden sample at each party, revision history, change and waiver forms, first-article report"],
    ["For the computer module", "A locked part number with a supply agreement, and a reproducible signed operating-system image"],
]))
A("""<p>Three practical points from the research:</p>
<ul>
<li><b>Test jig:</b> skip the bed-of-nails fixture (US$15,000 to 50,000). At this volume, a factory self-test mode in the firmware plus a pogo-pin clamp costs about US$200 of hardware and a week of work per module.</li>
<li><b>Design files:</b> make the native source files a contract deliverable, whoever does the design. KiCad 10 is free and sufficient for these boards.</li>
<li><b>Keys:</b> keep firmware signing keys and final provisioning under your own control wherever the boards are assembled.</li>
</ul>""")

A("""<h2 id="rules">Standards and dates</h2>""")
A(table(["Subject", "What applies"], [
    ["Controller design", "IEC/EN 61131-2 for EMC, climate and I/O behaviour; IEC/EN/UL 61010-2-201 for safety"],
    ["EU, controller", "24 V DC with no radio sits below the Low Voltage Directive, so CE marking is by self-declaration under the EMC Directive and RoHS. Adding Wi-Fi or Bluetooth brings in the Radio Equipment Directive"],
    ["Africa and Middle East", "No first market accepts CE alone; all accept IEC test reports. One CB report to IEC 61010-2-201 is the most reusable asset. Whether a controller is a regulated product in each scheme is unconfirmed"],
    ["Cabinet", "EN 61439 in the EU, UL 508A in the USA"],
    ["Fountain installation", "IEC 60364-7-702; the installer stays responsible for 30 mA devices, bonding and zones"],
    ["Safety position", "Declare the controller not a safety component; the E-stop stays hard-wired through a certified relay"],
    ["Altitude", "IEC 61131-2 assumes up to 2,000 m. Higher sites need extra margin on insulation spacing and cooling"],
]))
A(table(["Date", "What happens"], [
    ["11 September 2026 (in force)", "EU Cyber Resilience Act: vulnerability reporting duties"],
    ["9 December 2026 (in force)", "New EU Product Liability Directive, covering software and missing security updates"],
    ["31 December 2026", "IEEE raises the price of MAC address blocks (now US$910 for 4,096 addresses)"],
    ["20 January 2027", "EU Machinery Regulation applies"],
    ["11 December 2027", "EU Cyber Resilience Act applies in full: signed updates, no default passwords, software bill of materials, stated support period"],
]))

A("""<h2 id="software">What must change in AquaFlow</h2>
<p>The three compatibility interfaces let today's software drive the hardware on day one. The rest is new work.</p>""")
A(table(["Change", "Today", "To build"], [
    ["Stand-alone playback", "Every path needs the PC; the PC plays the music; no export to a player format", "A compiler from the show to a controller format, music transfer, scheduler, and a way for Studio to follow the controller's clock"],
    ["Native driver", "Contract stops at 16 pumps, 512 valves, 32 RGB lights", "A larger protocol with white channels, proportional valves and nozzle angles"],
    ["DMX channel profiles", "8-bit only; moving-nozzle clips are dropped by every output path", "Fixture profiles with 16-bit, pan and tilt, and RDM"],
    ["Pairing and ownership", "No lease; several sessions can write to one PLC", "Discovery, pairing and a single-owner lease"],
    ["Security and updates", "No accounts, roles or TLS", "Accounts, signed firmware and show packages, update and restore"],
    ["Diagnostics", "Applied-versus-physical feedback for Siemens only", "Per-output open and short faults, supply voltages, temperature, event log"],
    ["Safety model", "No wind input; analog values do not trip anything by threshold", "Wind input and analog thresholds, in the controller or the software"],
    ["Art-Net pacing", "The older output path sends unpaced bursts", "Use the paced driver everywhere, and make the node keep only the latest frame"],
]))

A("""<h2 id="afc1">Changes to make to the AFC-1 draft</h2>
<p>The AFC-1 pack in <code>aquaflow/hardware/afc-1/</code> was read on 15 December 2026 while it was still being written. Its safety boundary, Verify-Arm-Start contract, fault codes and security model agree with the research and should be kept as the specification of how the controller behaves. Seven changes would bring the rest in line:</p>
<ol>
<li><b>Make the valve module the first deliverable.</b> AFC-1 has eight 0.5 A outputs; real sites have 64 to 134 valves and coils up to 1.4 A.</li>
<li><b>Write the SELV rule into the design.</b> The pack never mentions SELV or PELV, bonds DMX shields to chassis and shares one common between cabinet and basin signals.</li>
<li><b>Reverse the flyback diode instruction</b> and add the output suppressors that the text calls for but the parts list omits.</li>
<li><b>Set the stream timeout to 1 s</b>, with 250 ms as an option. 250 ms equals the PC's whole keepalive budget and invites nuisance trips.</li>
<li><b>Add the three compatibility interfaces</b> (S7 contract server, burst-tolerant Art-Net/sACN input, plain Modbus server). As specified, no existing AquaFlow path can drive AFC-1.</li>
<li><b>Drop PTP timing and the 64-universe target</b> from the first version. Valves respond in 30 ms or more, and AquaFlow's player stops at 16 outputs.</li>
<li><b>Reconsider the platform before schematic capture.</b> Move the head to a computer module with the microcontroller as its output co-processor, split the single board into the module family, and plan test and pilot quantities for tens of units, not a thousand.</li>
</ol>

<h2 id="next">Next steps</h2>
<h4>In the next two weeks</h4>
<ol>
<li>Buy the IEEE MAC address block before the price rises on 31 December 2026.</li>
<li>Apply for the ESTA manufacturer ID (for RDM) and the Art-Net OEM code.</li>
<li>Measure a real valve: coil current, inductance, cable length, and whether it is AC or DC.</li>
<li>Run the existing Siemens contract against the physical S7-1215C.</li>
<li>Ask for written quotes: three test labs, two assemblers, one design partner with computer-module experience.</li>
</ol>
<h4>Questions only you can answer</h4>
<ul>
<li>Which moving-nozzle drives will you buy, and do they take DMX or step-and-direction pulses?</li>
<li>Do the installed pump drives take 0 to 10 V or 0 to 20 mA as their speed reference?</li>
<li>Must the controller play the music itself, in what formats and on how many outputs?</li>
<li>Do you want the new hardware to replace the installed Chinese relay cabinet without changing existing show data?</li>
<li>Does third-party PLC support stay a first-class path?</li>
<li>What yearly volume and selling price are you aiming for?</li>
</ul>
<h4>Not verified</h4>
<ul>
<li>No assembler, lab, design house or OEM desk was asked for a quote; every cost and schedule figure is an estimate.</li>
<li>OASE figures and Syncronorm shop prices come from search extracts, not the pages themselves.</li>
<li>The IEC 61131-2 values are from the 2003 edition; the 2017 edition, IEC 61439 and ISO 13849-1 were not read.</li>
<li>The SELV consequences for the board, the Cyber Resilience Act category and whether a fountain counts as machinery are interpretations for a compliance consultant.</li>
<li>Coil inductance, repetitive clamp-energy ratings and real-time latency on the computer module are unmeasured.</li>
<li>No contract manufacturers were identified in Turkey, the UAE, South Africa or Egypt, and Egypt's import rules were not researched.</li>
</ul>

<footer>
<p>Drawn from the research report <code>reports/AquaFlow fountain controller hardware.md</code> in the AquaFlow repository, which carries the sources for every figure here. Module specifications, terminal lists, the key-parts list and quote-request texts are in <code>aquaflow/hardware/controller-family/</code>.</p>
</footer>
</main>
</body>
</html>
""")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(ROOT, "design-pack.html")
with open(out, "w", encoding="utf-8", newline="\n") as f:
    f.write("".join(parts))
print("written", out)

sc = model3d.scenes()
for key, fname in (("family", "module-family.glb"), ("rack64", "rack-64-valve-site.glb"), ("cabinet", "cabinet-64-valve-site.glb")):
    model3d.write_glb(os.path.join(ROOT, "3d", fname), sc[key]["parts"], sc[key]["title"])
    print("written", fname, len(sc[key]["parts"]), "parts")

import tables  # noqa: E402

tables.write_all(os.path.join(ROOT, "data"), cases, names)
for w in WARN:
    print("WARN", w)
