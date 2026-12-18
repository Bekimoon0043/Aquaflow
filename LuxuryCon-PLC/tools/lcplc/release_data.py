"""Release data shared by the PDFs and the Markdown documents: temperature grades, isolator defaults, open decisions."""
import compact as C

PT = C.PT
amb = lambda code, **o: f"{PT.limits(code, **o)['amb']:.0f} degC"
TI = {c: 60 + PT.limits(c)["rise"] for c in PT.VAR}      # internal air at 60 degC cabinet air, vented housing (CALC)

# ---------------------------------------------------------------- temperature grade of every IC
# (ref, part, max ambient of the fitted grade in degC or None, evidence, higher grade or action)
TEMPS = [
    ("U10", "STM32H563ZIT6", 85, "READ DS14258 p.272. P1 drawing said 105 C: wrong", "Suffix 7: 105 degC exists (READ); not chosen (DP-11)"),
    ("U20", "KSZ8863RLLI", 85, "EXTRACT (RE-08); maker's sheet could not be opened", "No 105 degC version found: NOT VERIFIED. This part sets the limit"),
    ("U11", "W25Q128JV (industrial, suffix I)", 85, "EXTRACT, distributor text; maker's sheet NOT VERIFIED", "Suffix J: 105 degC exists (EXTRACT); not chosen (DP-11)"),
    ("U12", "FM25V02A", 85, "RE-08", "CY15B256Q-SXE: 125 degC exists (EXTRACT); not chosen (DP-11)"),
    ("U13", "ATECC608C", None, "NOT VERIFIED", "Read the maker's sheet"),
    ("U14", "TPS3430", 125, "READ", "-"),
    ("U15, U90", "74LVC1G11, 74LVC1G04", 125, "READ for 74LVC1G04 / 1G08; 1G11 sheet NOT VERIFIED", "-"),
    ("U16, U17, U86-U88", "TLC5925", 125, "READ SLVS765B", "-"),
    ("U5, U6, U57, U89", "LMR36015, LMR36006", 125, "Junction limit 150 degC abs. max (READ); self-heating to be added", "-"),
    ("U1, U2", "TPS2660", 125, "Junction 125 degC recommended (READ SLVSDG2G p.6)", "-"),
    ("U4", "LM74700-Q1", 125, "Data valid to 125 degC junction (READ)", "-"),
    ("U7", "TLV3011", 125, "READ", "-"),
    ("U80, U81", "TLV9062", 125, "READ", "-"),
    ("U30-U36, U300-U317", "ISO1212", 125, "READ SLLSEY7G", "-"),
    ("U50-U52, U58", "ISO774x, ISO7721F", 125, "READ", "-"),
    ("U53", "DRV8844", 125, "READ SLVSBA2E p.5; junction about 119 degC (calc/outputs.py)", "-"),
    ("U55-U59", "TPS274C65, TPS272C45C", 125, "READ", "-"),
    ("U60, U61", "ISOW1412", 125, "READ SLLSF86D p.7, with a limit on extra load", "-"),
    ("U70", "TCAN1462-Q1", 125, "Automotive grade 1 by name; junction limit 165 degC abs. max (READ)", "-"),
    ("U46, U47, U91-U94", "TPL7407L", 125, "READ", "-"),
    ("U95-U97", "SN74HC595", 85, "READ", "85 degC part kept (DP-11)"),
    ("U98, U99", "TCA9555", 85, "READ", "85 degC part kept (DP-11)"),
    ("X1", "TMJD4012BENL (RJ45)", 85, "READ SPE-22-8-042-A", "-"),
    ("K1-K24", "Finder 34.51", 85, "READ", "-"),
    ("PS1", "IRM-30-24, IRM-60-24", 85, "READ, but only 20 % output at 85 degC", "See DP-01"),
]
PRODUCT_OF = {"K1-K24": ("LC-C24R", "LC-C60R"), "PS1": ("LC-C24R", "LC-C60R"), "U95-U97": ("LC-C60R",), "U98, U99": ("LC-C60R", "LC-C60T"),
              "U46, U47, U91-U94": ("LC-C24R", "LC-C60R"), "U4": ("LC-C24T", "LC-C60T"), "U50-U52, U58": ("LC-C24T", "LC-C60T"),
              "U53": ("LC-C24T", "LC-C60T"), "U55-U59": ("LC-C24T", "LC-C60T")}


def temp_rows():
    rows = []
    for ref, part, tmax, ev, alt in TEMPS:
        codes = PRODUCT_OF.get(ref, tuple(TI))
        worst = max(TI[c] for c in codes)
        m = "NOT VERIFIED" if tmax is None else f"{tmax - 5 - worst:+.0f} K"
        rows.append([ref, part, "?" if tmax is None else tmax, f"{worst:.0f}", m, ev, alt])
    return rows


TEMP_HEAD = ["Ref", "Part", "Max ambient (degC)", "Internal air, worst variant (degC, CALC)", "Margin after 5 K hot spot", "Evidence", "Higher grade / action"]

# ---------------------------------------------------------------- isolator default states
ISO_HEAD = ["Ref", "Part", "Signal", "Default with a dead logic side", "Effect", "P1"]
ISOLATORS = [
    ["U50", "ISO7740F (4 forward)", "PTO0-3 to U53", "LOW (suffix F, READ)", "Outputs off", "ISO7741: default HIGH, outputs could switch on"],
    ["U51", "ISO7741 (3 + 1)", "SPI clock, data, chip select", "HIGH (no suffix, READ)", "Chip select inactive; no command reaches the drivers", "Same"],
    ["U52", "ISO7721F (1 + 1)", "OUT_EN to EN_F; fault of U53 back", "LOW (suffix F, READ)", "EN_F low: every field driver disabled", "ISO7710F, no fault signal"],
    ["U58 (C24T)", "ISO7741F (3 + 1)", "Q1.0, Q1.1, DIA_EN; fault back", "LOW, and high-impedance when EN2 is low (READ)", "U56 off by its pull-downs", "Missing: U56 had no isolated inputs"],
    ["U53", "DRV8844 inputs, EN1-4, nSLEEP, nRESET", "PP0-3, EN_F", "LOW: internal pull-downs (READ)", "Outputs high-impedance, chip asleep", "UCC27524 with 8 MOSFETs: enables open; could not switch off at 24 V"],
    ["U30-U36, U300-U317", "ISO1212", "Digital inputs", "Output LOW with no input current", "Input reads 0", "Same"],
    ["U60, U61", "ISOW1412", "RS-485, DMX", "Bus pins high-impedance when a supply is missing (READ)", "Bus stays free", "Same"],
]

# ---------------------------------------------------------------- decisions for the project owner
S24, S60 = PT.STAGE0["LC-C24R"], PT.STAGE0["LC-C60R"]      # state before the decisions: the texts below keep the numbers the owner decided on
DAY = "2026-12-17"
DECISIONS = [
    dict(id="DP-01", title="Temperature rating and cooling", why=(
        f"With every output, sensor and module supply at full load, no variant clearly meets 60 degC cabinet air. Estimate with vent slots, full load, 3,000 m: C24R {amb('LC-C24R', **S24)}, "
        f"C24T {amb('LC-C24T')}, C60R {amb('LC-C60R', **S60)}, C60T {amb('LC-C60T')}. Without slots: C24R about 0 degC."),
        options=[
            ("A. Vent slots on all variants and an honest rating per variant with a derating table", "Small mould change (quote). Dust and insects enter: cabinet must be clean"),
            (f"B. A + C24R without module supply and with 0.3 A sensor supply: {amb('LC-C24R', alt=3000.0)}. C60R with 0.25 A module and 0.3 A sensor supply: {amb('LC-C60R', alt=3000.0)}", "No part cost. Modules on a C24R then need an LC-PS"),
            (f"C. A + IRM-60 in the C24R at full ratings: {amb('LC-C24R', **dict(S24, psu='IRM-60-24'))}", "About +2.50 USD per unit (15.40 against 12.90 USD, EXTRACT). New placement; the module is 87 mm of the 101 mm board width"),
            ("D. No mains module inside: sell only the T variants, with a separate DIN-rail 24 V supply", "Removes mains, PS1 heat and the altitude question (DP-02) from our product. One more device in the cabinet"),
        ], rec="B for the prototypes, and lead with the T variants (D) for the first Ethiopian sites. Decide the final rating after thermal test T-08.",
         done="B, and the 24 V DC variants for the first Ethiopian sites. C24R: sensor supply 0.3 A, no module supply. C60R: 0.3 A and 0.25 A."),
    dict(id="DP-02", title="Altitude of the AC/DC module", why="MEAN WELL states 2,000 m operating altitude for the IRM-30 and IRM-60 (READ). Addis Ababa is at 2,355 m and our target is 3,000 m.",
        options=[("A. Ask MEAN WELL for a written statement for 3,000 m", "No cost; time unknown"), ("B. Another certified module rated for 3,000 m or more", "Part search and new placement; price: quote"),
                 ("C. Use only T variants above 2,000 m", "No design cost; the external supply must be rated for the altitude")],
        rec="A now, C until the answer is there. Do not sell an AC variant for a site above 2,000 m before that.",
         done="C, as a permanent rule. The maker is not asked. Mains variants are rated to 2,000 m, 24 V DC variants to 3,000 m."),
    dict(id="DP-03", title="Processor package", why="C24 needs 106 I/O pins and C60 needs 91. The LQFP100 part in P1 has 80.",
        options=[("A. STM32H563ZIT, LQFP144, for both products", "+1.47 USD (11.96 against 10.49 USD, EXTRACT). 22 x 22 mm instead of 16 x 16 mm; fits board B"),
                 ("B. Keep LQFP100 and add I/O expanders on both", "Slower inputs on the C24, more parts, different firmware paths")], rec="A. P2 is drawn this way.", done="A."),
    dict(id="DP-04", title="Input ICs of the LC-C24", why="14 x ISO1211 do not fit the input area with the 4 mm group distance. 7 x ISO1212 do.",
        options=[("A. 7 x ISO1212 (same part as the C60)", "Cheaper (about 0.77 USD for 2 channels against 0.74 USD for 1, EXTRACT), but 0 in stock on 2026-12-16"),
                 ("B. 14 x ISO1211 on both board sides", "In stock on 2026-12-16 (RE-08); more parts and cost")], rec="A. Order samples early. Check stock again before Stage 3 freezes the footprint.", done="A."),
    dict(id="DP-05", title="Number of encoder inputs", why="Six fast inputs give 6 counters or 3 A/B encoders. P1 promised 4 A/B.",
        options=[("A. Keep 6 fast inputs", "No cost; correct the promise"), ("B. 8 fast inputs", "One more timer pair; not yet checked in the pin plan")], rec="A. Fountains use flow meters more than encoders.", done="A."),
    dict(id="DP-06", title="C24T: output group 2L+ and module supply", why="The outputs on 2L+ add up to 8 A on a 6 A terminal pole. The module supply eFuse was set at its upper limit.",
        options=[("A. Limit the sum on 2L+ to 6 A; module supply 1.8 A", "No cost. P2 is drawn this way"), ("B. Add a second 2L+ pole and a larger eFuse", "One more pole on X13 (bottom row has room); part TBD")], rec="A for the prototypes.", done="A."),
    dict(id="DP-07", title="Relay ratings for inductive loads", why="P1 printed only 2 A resistive. The relay maker gives 300 VA AC-15 (1.3 A at 230 V AC) and no DC-13 value without a diode (READ).",
        options=[("A. Print both ratings; a diode at every DC valve is mandatory", "No cost"), ("B. Fit suppression on the board", "Space and leakage current; not possible for mixed AC and DC use")], rec="A.", done="A."),
    dict(id="DP-08", title="Relay spacing (C24R and C60R)", why="Finder asks for at least 5 mm between relays (READ). Both boards had 1.6 mm.",
        options=[("A. Keep the spacing, ask Finder about 2 A use, test it", "No cost now; the rating may drop after the test"), ("B. Wider housing or fewer relays per row", "Pitch 10 mm: 24 relays need 240 mm, so C60R grows or needs two rows")],
        rec="A, with the thermal test as the gate.",
         done="B: 5 mm spacing. C60R: two rows in the same housing width. The C24R also needs two rows (7 + 3). Both fit without a larger housing, but with tracks on inner layers: DP-14 replaced this arrangement."),
    dict(id="DP-09", title="Ethernet jack and board position", why="P1 had no real part. The vertical jack found (Taoglas TMJD4012BENL, -40 to 85 degC) is 17 mm high.",
        options=[("A. Use it; both boards sit 6 mm further back", "No housing size change; taller terminal headers. Price, stock and lifecycle NOT VERIFIED"), ("B. Right-angle jack at the bottom edge", "Takes space from the output terminals")], rec="A.", done="A."),
    dict(id="DP-10", title="Modbus TCP writing is off by default", why="Anyone on the network could switch pumps. Writing must be enabled over LC-Link and only for listed IP addresses.",
        options=[("A. Off by default with allow-list", "AquaFlow's Modbus driver needs this one-time setup step before it can control outputs"), ("B. On by default", "Faster start, unsafe in a shared network")], rec="A.", done="A."),
    dict(id="DP-11", title="Higher temperature grades", why="At 60 degC cabinet air the 85 degC parts are too hot in several variants (table in temperature_grades.md).",
        options=[("A. Buy 105 / 125 degC versions of flash, FRAM, expanders, shift registers and, if available, the processor", "Cost: quote"), ("B. Keep 85 degC parts and the lower rating of DP-01", "No cost")],
        rec="A where the part is a drop-in. It does not raise the rating alone: the Ethernet switch, relays and PS1 stay at 85 degC.",
         done="B: 85 degC parts stay. The rating of DP-01 is the limit."),
    dict(id="DP-12", title="C24T: current measurement on Q1.0 and Q1.1", why="The 2 A driver has an analog current output on the isolated side. P2 reads only its fault line.",
        options=[("A. Fault line only", "No cost"), ("B. Add an isolated ADC", "Price: quote; space on the field side")], rec="A.", done="A."),
    dict(id="DP-13", title="NPN sensors", why="P1 promised sinking or sourcing inputs per group. With the circuit drawn, only PNP sensors work (READ, TI figure 8-15).",
        options=[("A. PNP only, stated clearly", "No cost. The Siemens reference accepts both"), ("B. A diode bridge per input", "4 diodes per channel: 56 on the C24, 144 on the C60; no room in the P2 placement")], rec="A.", done="A."),
    dict(id="DP-14", title="Relay tracks of the second row on inner layers", why="The relays now stand 5 mm apart in two rows. The 250 V tracks of the second row must pass between the coil pins of the first row. On the outer layers there is no room, "
         "so they run on inner layers. For insulation inside a board, the TI notes name 0.4 mm as the smallest thickness, but a TI example board keeps 5.5 mm between such tracks (READ).",
        options=[("A. Keep the two rows and ask the certifier first", "Fee for the question: quote. No layout of board A (R variants) before the answer"),
                 ("B. Taller housing, so that the tracks stay on the outer layers", "About 33 mm more height (CALC); new housing and front cover for both products"),
                 ("C. Back to 1.6 mm spacing in one row", "Against the relay maker's advice and against decision DP-08")],
        rec="A. Stage 2 (schematics) does not depend on it. Stage 3 (layout of the relay boards) waits for the answer.",
         done="B: 33 mm taller housing (158 mm) for both products. C24R: all relays in one row. C60R: the outputs 5L and 6L move to the top edge, analog and port plugs to the bottom. Every contact track fits on the outer layers (calc/relay_fit.py)."),
    dict(id="DP-15", title="Battery or capacitor for the clock (C10)", why="The clock must keep time for 7 days or more without supply. No capacitor was found that is rated to 85 degC, fits the 12 mm between the boards and gives 7 days. "
         "KEMET FT0H474ZF is rated -40 to 85 degC (EXTRACT) but is about 13 mm high and its self-discharge is not proved. Panasonic EECRG0V105V is discontinued. The schematic keeps the place of C10 open.",
         options=[("A. Lithium coin cell Panasonic BR1225A with pins, soldered", "48 mAh, -40 to 125 degC (EXTRACT). Years instead of days. Cannot be recharged: the charging path D10 / R10 changes to a blocking diode. Lithium cells have transport rules; the cell is a service part. Price: quote"),
                  ("B. Rechargeable cell (ML / MS type)", "Small and no service part, but the small types found are not rated for 85 degC (NOT VERIFIED)"),
                  ("C. Capacitor for some hours only, time from the network", "Cheapest. After a long power cut the clock is wrong until a PC or time server answers. The promise of 7 days must go"),
                  ("D. No part on the board; clock backup only with the option board OB-BAT (CR2032)", "No cost in the base product; the customer buys the option. The promise of 7 days moves to the option")],
         rec="A. Stage 3 (layout) needs the answer, because the place on board B depends on it.",
         done="D: no clock backup on the board. C10 and R10 are removed. The option board OB-BAT (CR2032) gives the backup. Without it the clock must be set again after a power cut."),
    dict(id="DP-16", title="Where the Ethernet MAC addresses come from", why="Every board B needs its own MAC address. The design has no part that holds one, and none was bought. The factory writes one address per board into the FRAM U12 (PROGRAMMING.md); the addresses must come from somewhere.",
         options=[("A. LuxuryCon buys a block of addresses from the IEEE Registration Authority (MA-S, 4,096 addresses) and sends the factory a list with each order", "IEEE fee: NOT VERIFIED (IEEE price list). No board change"),
                  ("B. A memory chip with a factory-written address on board B (for example Microchip 24AA02E48)", "One part per board, price: quote. Board B layout must change (Stage 3 again for B-C24 and B60)"),
                  ("C. Addresses made from the unique ID of the processor, marked as locally administered", "No cost. Not unique world-wide; not suitable for a product sold to other companies")],
         rec="A. No layout change, and the addresses belong to LuxuryCon.", day="2026-12-18",
         done="A: LuxuryCon buys an IEEE MA-S block and sends the factory a list of addresses with each order."),
    dict(id="DP-17", title="Conformal coating of the boards", why="Fountain plant rooms are humid. Coating protects the boards against condensation and dirt, but connectors, switches, relays and test points must stay free. It adds a process step at the assembler.",
         options=[("A. Acrylic coating to IPC-CC-830, both sides, selective spray, keep-outs as in the assembly notes", "Cost per board: quote. Can be removed for repair"),
                  ("B. Silicone coating", "Cost per board: quote, usually more than acrylic. Higher temperature range; harder to repair"),
                  ("C. No coating; protection by the housing and the cabinet only", "No cost. Higher risk of failures from condensation")],
         rec="A for the series. For the EVT lot coat half of the boards and keep half uncoated for measurements.", day="2026-12-18",
         done="A: acrylic coating to IPC-CC-830 with the keep-outs of the assembly notes. EVT lot: half coated, half uncoated."),
    dict(id="DP-18", title="IPC-A-610 Class 3 for any area", why="The assembly notes ask for IPC-A-610 Class 2 (dedicated service electronics) everywhere. Class 3 (high reliability) asks for more solder fill and stricter inspection and costs more.",
         options=[("A. Class 2 everywhere", "Standard price"), ("B. Class 3 for the mains and relay-contact solder joints of board A (R variants)", "Extra cost: quote. Inspection of these joints by the assembler"), ("C. Class 3 for all boards", "Extra cost: quote, highest")],
         rec="A for the EVT lot; look at the joints in the EVT tests and decide again before the series.", day="2026-12-18",
         done="A: IPC-A-610 Class 2 on all boards for the EVT lot. The solder joints are looked at in the EVT tests; decide again before the series."),
    dict(id="DP-19", title="Narrow tracks in the 70 um outer copper of board A", why="Board A has 70 um (2 oz) outer copper for the relay commons and the 24 V outputs. The PCB maker's copper-weight guide asks for tracks and gaps above 8 mil (0.203 mm) at 2 oz (EXTRACT: search-result text of the maker's page, 2026-12-18). "
         "All four boards A use 0.20 mm tracks and gaps; the input sections of A-C60R and A-C60T also have 0.15 mm necks between pads (120 and 90 short pieces). Routing these with 0.20 mm was tried and left 5 and 3 crossings: the input section is too tight.",
         options=[("A. Ask the PCB makers in the RFQ to confirm 0.20 mm everywhere and 0.15 mm in the C60 input sections in 70 um copper; choose a maker that confirms in writing", "No cost if accepted; a possible price adder: quote. No design change"),
                  ("B. 35 um (1 oz) outer copper on board A", "The relay commons (8 A) and the 2 A outputs must be calculated again; wider tracks may not fit (DP-14 was decided for 70 um). Stage 3 again for board A"),
                  ("C. New layout of the input section of A-C60R and A-C60T for 0.20 mm", "About half a day of layout; success not sure (more space or other parts needed)")],
         rec="A, as a question of the RFQ (Phase B, DFM review). If no maker confirms: C, then B.", day="2026-12-18",
         done="A: the RFQ asks the makers to confirm 0.20 mm and 0.15 mm in 70 um copper in writing; only a maker that confirms gets the order of boards A. If none confirms: C, then B."),
]
OPEN = [d for d in DECISIONS if "done" not in d]
DECIDED = "DP-01 to DP-15 (2026-12-17), " + ", ".join(d["id"] for d in DECISIONS if "done" in d and d.get("day")) + " (2026-12-18)"
day_of = lambda d: d.get("day", DAY)


def power_html(codes, e, table):
    """Power and heat tables for the design PDFs."""
    f = lambda x, d=1: "-" if x is None else f"{x + 0:.{d}f}"
    B = {c: PT.budget(c) for c in codes}
    keys = []
    for c in codes:
        keys += [k for k in B[c][3] if k not in keys]
    t1 = table(["Heat inside the housing, full load (W, CALC)"] + list(codes), [[k] + [f(B[c][3].get(k), 2) for c in codes] for k in keys] +
               [["<b>Total</b>"] + [f"<b>{sum(B[c][3].values()):.1f}</b>" for c in codes]], "small")
    L = {(c, v): PT.limits(c, vent=v) for c in codes for v in (False, True)}
    t2 = table(["At the altitude limit: R variants 2,000 m, T variants 3,000 m (CALC, +/-30 %)", "Internal air at 60 degC cabinet", "Max cabinet air for 85 degC parts", "Max cabinet air for PS1", "Max cabinet air, full load"],
               [[f"{c}, {'vent slots' if v else 'closed'}", f"{60 + l['rise']:.0f} degC", f"{l['parts']:.0f} degC", "-" if l["psu"] is None else f"{abs(round(l['psu'])):.0f} degC", f"<b>{abs(round(l['amb'])):.0f} degC</b>"] for (c, v), l in L.items()], "small")
    return t1, t2


CHANGES = {   # revision history text in the PDFs; details in P2_change_log.md
    "LC-C24": "Release review: correct thermal criterion and ratings, power-fail hold-up, output drivers safe by default, reverse polarity, analog protection, counters and pins (LQFP144), "
              "ISO1212 inputs, PS1 zone rule, separate power cable for board C, inductive relay ratings, Modbus writing off by default, real RJ45. Stage 1: owner decisions DP-01 to DP-14 applied, relays 5 mm apart, housing 33 mm taller, one driver chip (DRV8844) for the fast outputs, fuses and surge parts chosen. Full list: P2_change_log.md",
    "LC-C60": "Release review: correct thermal criterion and ratings, power-fail hold-up, output drivers safe by default, reverse polarity, analog protection, counters and pins (LQFP144), "
              "input row re-placed, PS1 zone rule, power cable for board C, relay ratings, Modbus writing off, real RJ45. Stage 1: owner decisions DP-01 to DP-14, relays 5 mm apart, housing 33 mm taller, DRV8844 for the fast outputs, fuses and surge parts. Full list: P2_change_log.md",
}


def power_pages(codes, page, table):
    """Section 8 of both design PDFs. All numbers come from calc/."""
    t1, t2 = power_html(codes, None, table)
    R, T = codes
    v, a = PT.VAR[R], PT.VAR[T]
    b = PT.budget(R)
    rows = [["Electronics (3V3 and 5 V rails)", f"{b[3]['Electronics (3V3 + 5 V rails)']:.1f}"], ["Relay coils", f"{b[3]['Relay coils']:.1f}"],
            [f"Sensor supply {v['sensor']:g} A", f"{24 * v['sensor']:.1f}"], [f"24V_SYS to modules {v['sys']:g} A", f"{24 * v['sys']:.1f}"],
            ["<b>Rated load on PS1</b>", f"<b>{b[1]:.1f}</b>"], ["Load at the eFuse limits", f"{b[2]:.1f}"]]
    t0 = table([f"{R}: load on PS1 {v['psu']} (CALC)", "W"], rows, "small")
    hc = C.HU
    notes = f"""<ul class="note">
<li><b>PS1 curve (READ):</b> 100 % to 50 degC, 75 % at 60, 50 % at 70, 20 % at 85 degC of the air <b>at the module</b>, then off. Above 2,000 m: 3.5 K less per 1,000 m. The air at the module is the
internal air, not the cabinet air.</li>
<li><b>Altitude:</b> the maker of PS1 states 2,000 m (READ). So {R} is for sites up to 2,000 m only. Higher sites use {T} (decision DP-02).</li>
<li>The model has about +/-30 % uncertainty on the internal rise. Thermal test T-08 comes first in EVT and sets the final rating.</li>
<li><b>Hold-up:</b> +24V_INT feeds the 3.3 V converter through D3; C11 (820 uF) feeds it through D4 after a power fail and supplies nothing else. Needed {hc.T_NEED * 1e3 if hc.T_NEED < 1 else hc.T_NEED:.1f} ms
(budget, to be measured), available 22 to 24 ms (CALC). At 18 V PFAIL_N switches off the outputs, the sensor supply and the module supply in hardware.</li>
<li><b>{T}:</b> F2 is a 5 A time-lag fuse (Schurter UMT 250, calc/fuses.py). U2 gives {a['sys']:g} A to the modules. D2 is two TVS back to back, so a reversed supply does not short it.</li></ul>"""
    p1 = page("Power and thermal budget", f'<div class="cols"><div>{t0}{t1}</div><div>{t2}{notes}</div></div>', "8")
    n = C.PT.limits
    n_r = PT.VAR[R]["relays"] // 2
    opt = table(["Load case (CALC, vented, at the altitude limit of the variant)", "Max cabinet air"], [
        [f"{R}, full load (rating of this package)", amb(R)], [f"{R}, half of the relays on", amb(R, relays=n_r)],
        [f"{R}, sensor supply not used", amb(R, sensor=0.0)], *([[f"{R}, no modules", amb(R, sys=0.0)]] if R == "LC-C60R" else []),
        [f"{T}, full load (rating of this package)", amb(T)]], "small")
    rows = [r for r, t in zip(temp_rows(), TEMPS) if any(c in codes for c in PRODUCT_OF.get(t[0], codes)) and not (R == "LC-C24R" and t[0] == "U95-U97")]
    p2 = page("Cabinet temperature for other loads, and temperature grade of every IC", opt + table(TEMP_HEAD, rows, "small ids tight") +
              '<p class="note">Internal air is the worst of the variants that use the part, at 60 degC cabinet air. A negative margin means: not usable at 60 degC and full load with this grade. '
              'These margins are the reason for decision DP-01.</p>', "8")
    return p1 + p2


def isolator_page(page, table, n):
    return page("Default state of every isolator and output driver", table(ISO_HEAD, ISOLATORS, "small") +
                '<p class="note">Design rule: with a dead or reset processor, a missing 3.3 V supply or a missing field supply, no output may switch on. '
                'Gate pull-downs of 10 k at every output MOSFET and driver enable support this. Test T-07 proves it on hardware.</p>', n)


def decision_pages(page, table, n):
    out, k = "", 5
    parts = [DECISIONS[i:i + k] for i in range(0, len(DECISIONS), k)]
    for i, p in enumerate(parts):
        out += page(f"Decisions of the project owner ({i + 1}/{len(parts)})", table(["ID", "Decision", "Reason", "Options", "Recommendation", "Decided"],
                    [[d["id"], d["title"], d["why"], "<span>" + "<br/>".join(f"{o}. <i>{c}.</i>" for o, c in d["options"]) + "</span>", d["rec"], f"<b>{d['done'] if 'done' in d else 'OPEN'}</b>"] for d in p], "small ids"), n)
    return out
