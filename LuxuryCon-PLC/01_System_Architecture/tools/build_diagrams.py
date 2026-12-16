"""Draw the system diagrams as stand-alone SVG files. Run: python build_diagrams.py"""
import html
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "System_Diagrams"
STYLE = """text{font-family:Arial,Helvetica,sans-serif;font-size:13px;fill:#17242c}.t{font-weight:700;font-size:13px}.h{font-weight:700;font-size:18px}.s{font-size:12px;fill:#3d4f5a}
.b{fill:#fff;stroke:#2b4453;stroke-width:1.4}.own{fill:#dcedf3;stroke:#1f6f8b;stroke-width:1.6}.rt{fill:#e3f1df;stroke:#3f7d34;stroke-width:1.8}.safe{fill:#fbe3df;stroke:#b23a2b;stroke-width:1.8}.buy{fill:#f3efe4;stroke:#8a7a4d;stroke-width:1.4}.z{fill:none;stroke:#8297a3;stroke-width:1.2;stroke-dasharray:6 4}
.l{fill:none;stroke:#2b4453;stroke-width:1.6}.r{fill:none;stroke:#b23a2b;stroke-width:2}"""
WARN = []


class Svg:
    def __init__(self, name, w, h, title, desc):
        self.name, self.w, self.h, self.title, self.desc, self.o = name, w, h, title, desc, []
        self.text(20, 30, f"{title}", "h")

    def box(self, x, y, w, h, lines, cls="b"):
        self.o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="5" class="{cls}"/>')
        y0 = y + h / 2 - (len(lines) - 1) * 8 + 4
        if len(lines) * 16 > h:
            WARN.append(f"{self.name}: box '{lines[0]}' too low")
        for i, t in enumerate(lines):
            if len(t) * (7.2 if i == 0 else 6.2) > w - 8:
                WARN.append(f"{self.name}: '{t}' too wide for {w}")
            self.o.append(f'<text x="{x + w / 2}" y="{y0 + 16 * i}" text-anchor="middle" class="{"t" if i == 0 else "s"}">{html.escape(t)}</text>')

    def zone(self, x, y, w, h, label):
        self.o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" class="z"/>')
        self.text(x + 10, y + 18, label, "t")

    def text(self, x, y, t, cls="s", a="start"):
        self.o.append(f'<text x="{x}" y="{y}" text-anchor="{a}" class="{cls}">{html.escape(t)}</text>')

    def line(self, pts, cls="l", both=False):
        m = "mr" if cls == "r" else "ml"
        st = f' marker-start="url(#{m})"' if both else ""
        self.o.append(f'<polyline points="{" ".join(f"{a},{b}" for a, b in pts)}" class="{cls}" marker-end="url(#{m})"{st}/>')

    def save(self):
        mk = "".join(f'<marker id="{i}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{c}"/></marker>' for i, c in (("ml", "#2b4453"), ("mr", "#b23a2b")))
        foot = f'<text x="{self.w - 20}" y="{self.h - 14}" text-anchor="end" class="s">LuxuryCon PLC · {self.name} · v0.1 · 2026-12-15 · PROPOSED, not reviewed, not built</text>'
        (OUT / f"{self.name}.svg").write_text(
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}" width="{self.w}" height="{self.h}" role="img"><title>{html.escape(self.title)}</title><desc>{html.escape(self.desc)}</desc><style>{STYLE}</style><defs>{mk}</defs><rect width="100%" height="100%" fill="#fff"/>{"".join(self.o)}{foot}</svg>', encoding="utf8")


# 1 system
d = Svg("DIA-001_System", 1120, 640, "Complete system", "PC, controller rack, field devices and the independent safety chain")
d.box(30, 70, 230, 110, ["AquaFlow Engineering Studio", "design, program, simulate", "deploy, monitor, diagnose", "(Windows PC)"], "own")
d.box(30, 220, 230, 70, ["AquaFlow as it is today", "drives the HEAD through the", "existing data-block contract"], "b")
d.zone(330, 60, 480, 330, "Controller rack on DIN rail, 24 V DC")
d.box(350, 95, 200, 110, ["HEAD-CPU", "Linux computer module", "network, storage, shows", "Studio connection"], "own")
d.box(350, 260, 200, 110, ["HEAD-RT", "real-time controller", "runs the PLC program", "interlocks, watchdog"], "rt")
d.line([(450, 205), (450, 260)], both=True)
d.text(460, 237, "internal link")
for i, (n, t) in enumerate((("DQ32 / DQ16H", "32 x 1 A or 16 x 2 A"), ("DI32 / DI16", "32 or 16 inputs"), ("AI AQ TI HSC", "analog, temp, count"), ("DMX4 / DR16", "DMX ports, relays"), ("LC-PS", "bus power, monitoring"))):
    y = 95 + i * 57
    d.box(650, y, 140, 46, [n, t], "own")
    d.line([(600, y + 23), (650, y + 23)], both=True)
d.line([(550, 315), (600, 315)], both=True)
d.o.append('<line x1="600" y1="118" x2="600" y2="346" class="l" stroke-width="3"/>')
d.text(475, 384, "module bus and enable line run to every module")
d.line([(260, 125), (350, 125)], both=True)
d.text(305, 117, "Ethernet", a="middle")
d.line([(260, 255), (300, 255), (300, 180), (350, 180)], both=True)
for i, (n, t) in enumerate((("Valves", "24 V DC, to be confirmed"), ("Buttons, level, wind", "24 V sensors"), ("Pressure, level", "4-20 mA or 0-10 V"), ("Lights", "DMX512 / RDM"), ("Supplies, safety relay", "voltage and status"))):
    y = 95 + i * 57
    d.box(890, y, 200, 46, [n, t])
    d.line([(790, y + 23), (890, y + 23)] if i in (0, 3) else [(890, y + 23), (790, y + 23)], both=i in (2, 3))
d.box(890, 420, 200, 60, ["Pump drives", "speed by Modbus RTU", "(or analog)"])
d.line([(450, 370), (450, 450), (890, 450)], both=True)
d.text(560, 442, "isolated RS-485")
d.zone(30, 500, 1060, 95, "Independent safety chain: bought, certified, hard-wired. The controller cannot override it.")
d.box(50, 530, 170, 50, ["Emergency stop", "two channels"], "safe")
d.box(310, 530, 190, 50, ["Certified safety relay", "manual reset"], "safe")
d.box(600, 530, 200, 50, ["Contactors", "remove valve power"], "safe")
d.box(890, 530, 180, 50, ["Drive safe torque off", "stops pump torque"], "safe")
d.line([(220, 555), (310, 555)], "r")
d.line([(500, 555), (600, 555)], "r")
d.line([(500, 545), (550, 545), (550, 520), (980, 520), (980, 530)], "r")
d.save()

# 2 HEAD
d = Svg("DIA-002_HEAD_Boards", 1120, 600, "HEAD: two boards", "Function blocks of the processor board and real-time board")
d.zone(30, 55, 500, 460, "HEAD-CPU board: can be replaced by a newer processor")
d.zone(590, 55, 500, 460, "HEAD-RT board: keeps control without Linux")
d.box(170, 90, 220, 70, ["Linux computer module", "memory and storage on module"], "own")
for x, y, l in ((50, 200, ["Ethernet 1 and 2", "PC, next HEAD"]), (210, 200, ["USB service", "recovery"]), (370, 200, ["Clock", "with backup"]), (50, 290, ["Storage", "shows, logs, music"]), (210, 290, ["Security chip", "identity, keys"]), (370, 290, ["DMX 1 and 2", "isolated (count TBD)"])):
    d.box(x, y, 140, 60, l)
d.box(50, 400, 460, 80, ["What it does", "talks to the PC, stores shows and music, passes timed commands down,", "web diagnostics, updates. If it stops, the fountain is still under control."])
d.box(720, 90, 240, 70, ["Real-time microcontroller", "PLC scan, interlocks, bus master"], "rt")
for x, y, l in ((610, 200, ["Event memory", "survives power loss"]), (770, 200, ["RS-485", "isolated, drives"]), (930, 200, ["Module bus", "isolated"]), (610, 290, ["24 V input", "surge, reverse, limit"]), (770, 290, ["Own supplies", "5 V and 3.3 V"]), (930, 290, ["Status lights", "run, fault, bus"])):
    d.box(x, y, 140, 60, l)
d.box(610, 400, 210, 80, ["Window watchdog chip", "must see regular pulses", "separate from processor"], "safe")
d.box(870, 400, 200, 80, ["Output-enable line", "to every output module", "low means outputs off"], "safe")
d.line([(820, 440), (870, 440)], "r")
d.line([(720, 145), (598, 145), (598, 375), (700, 375), (700, 400)], "r")
d.line([(390, 125), (720, 125)], both=True)
d.text(560, 100, "board connector:", a="middle")
d.text(560, 116, "data, heartbeat, power", a="middle")
d.text(30, 545, "The watchdog and enable line protect against a stopped controller. They are not a safety function; the hard-wired chain in DIA-001 is.")
d.save()

# 3 software
d = Svg("DIA-003_Software_Pipeline", 1120, 560, "From program to running fountain", "All editors compile to one checked application package that runs on the simulator and the controller")
d.zone(30, 55, 220, 420, "Editors in the Studio")
for i, (n, t) in enumerate((("Visual fountain", "scenes, shows, interlocks"), ("Structured Text", "first IEC language"), ("Ladder", "second"), ("Function blocks", "third"), ("Sequence chart", "fourth"))):
    d.box(45, 90 + i * 76, 190, 60, [n, t], "own")
    d.line([(235, 120 + i * 76), (290, 272)] if i != 2 else [(235, 272), (290, 272)])
d.box(290, 222, 150, 100, ["Compiler", "check types, limits", "and hardware use;", "one common form"], "own")
d.box(490, 222, 160, 100, ["Application package", "program, hardware list,", "tags, versions, hash,", "signature"], "own")
d.line([(440, 272), (490, 272)])
d.box(710, 90, 180, 90, ["PC simulator", "same runtime core", "fountain model"], "rt")
d.box(710, 222, 180, 100, ["HEAD-CPU", "check signature and", "compatibility, store,", "keep the previous one"], "own")
d.line([(650, 245), (680, 245), (680, 135), (710, 135)])
d.line([(650, 272), (710, 272)])
d.box(710, 372, 180, 90, ["HEAD-RT", "runtime core", "runs the scan"], "rt")
d.line([(800, 322), (800, 372)])
d.box(940, 372, 150, 90, ["I/O modules", "real outputs"])
d.line([(890, 417), (940, 417)], both=True)
d.box(940, 90, 150, 90, ["Same test set", "must give the same", "result on both"])
d.line([(940, 135), (890, 135)])
d.line([(1015, 180), (1015, 350), (860, 350), (860, 372)])
d.text(30, 505, "Inside HEAD-RT, every scan:  read inputs  >  run program  >  apply fountain interlocks  >  write outputs  >  feed the watchdog.")
d.text(30, 525, "The interlocks sit below the user program, so no program and no PC command can bypass them.")
d.save()

# 4 communication
d = Svg("DIA-004_Communication", 1120, 520, "Communication map", "Protocols between PC, HEAD boards, modules and field devices with loss behaviour")
d.box(30, 80, 230, 90, ["Studio", "programs, monitors", "own secure protocol (TLS)"], "own")
d.box(30, 200, 230, 90, ["AquaFlow today", "S7 data block, TCP 102", "10 ms commands, 1.5 s ahead"])
d.box(30, 320, 230, 70, ["Other systems", "Modbus TCP server", "read; write if allowed"])
d.box(30, 410, 230, 60, ["Lighting desks", "Art-Net and sACN in"])
d.box(430, 80, 210, 390, ["HEAD-CPU", "ends every network", "connection", "", "passes only checked,", "time-stamped commands", "and packages"], "own")
for y in (125, 245, 355, 440):
    d.line([(260, y), (430, y)], both=True)
d.text(345, 72, "Ethernet", "t", "middle")
d.box(770, 80, 140, 250, ["HEAD-RT", "owns the", "outputs", "", "decides what", "happens when", "a link is lost"], "rt")
d.line([(640, 200), (770, 200)], both=True)
d.text(705, 180, "internal link", a="middle")
d.text(705, 222, "heartbeat", a="middle")
d.box(970, 80, 130, 100, ["I/O modules", "module bus", "every cycle"], "own")
d.line([(910, 130), (970, 130)], both=True)
d.box(970, 230, 130, 80, ["Pump drives", "Modbus RTU"])
d.line([(910, 270), (970, 270)], both=True)
d.box(970, 400, 130, 60, ["Lights", "DMX512 / RDM"])
d.line([(640, 430), (970, 430)], both=True)
d.text(690, 360, "Link lost:", "t")
d.text(690, 378, "PC: play buffer, hold, stop")
d.text(690, 396, "Linux: RT goes on, then stops show")
d.text(690, 414, "Bus: module switches itself off")
d.save()

# 5 manufacturing
d = Svg("DIA-005_Manufacturing_Flow", 1120, 470, "Who makes what: China and Ethiopia", "Flow from design through board making in China to assembly and test in Ethiopia")
d.zone(30, 55, 200, 340, "LuxuryCon engineering")
d.box(45, 95, 170, 80, ["Design files", "owned by LuxuryCon", "released by revision"], "own")
d.box(45, 200, 170, 80, ["Firmware and keys", "never leave", "LuxuryCon"], "own")
d.box(45, 305, 170, 70, ["Test limits", "and instructions"], "own")
d.zone(270, 55, 360, 340, "China: contract manufacturers")
for x, y, l in ((285, 95, ["Boards made", "electrical test"]), (460, 95, ["Parts bought", "approved list only"]), (285, 200, ["Parts mounted", "optical and X-ray check"]), (460, 200, ["Board test", "with test firmware"]), (285, 305, ["Coating", "corrosion protection"]), (460, 305, ["Record, pack", "ESD, dry, ship"])):
    d.box(x, y, 155, 70, l, "buy")
d.line([(215, 135), (285, 135)])
d.line([(362, 165), (362, 200)])
d.line([(500, 165), (430, 200)])
d.line([(440, 235), (460, 235)])
d.line([(500, 270), (430, 305)])
d.line([(440, 340), (460, 340)])
d.zone(670, 55, 420, 340, "Ethiopia: LuxuryCon workshop")
for x, y, l in ((685, 95, ["Goods check", "sample test"]), (885, 95, ["Assembly", "housing, bus, terminals"]), (685, 200, ["Functional test", "every unit, on the jig"]), (885, 200, ["Load firmware", "identity, serial number"]), (685, 305, ["Calibrate analog", "AIO-4 only"]), (885, 305, ["Label, record, pack", "cabinet building"])):
    d.box(x, y, 185, 70, l, "rt")
d.line([(615, 340), (650, 340), (650, 130), (685, 130)])
d.line([(870, 130), (885, 130)])
d.line([(977, 165), (977, 200)])
d.line([(885, 235), (870, 235)])
d.line([(777, 270), (777, 305)])
d.line([(870, 340), (885, 340)])
d.line([(130, 280), (130, 292), (245, 292), (245, 410), (655, 410), (655, 285), (977, 285), (977, 270)])
d.text(255, 428, "Firmware and keys go straight to the workshop. The Chinese maker gets only a test program.")
d.save()
print("warnings:", *WARN, sep="\n  ")
