"""Circuits of the LC-C24 / LC-C60 boards (Stage 2). One function per sheet; shared circuits exist once.

Nets: M internal ground, M_F isolated field ground, FE functional earth. MCU net names equal the labels of the .ioc files.
Values come from calc/schematic_values.py, terminal names from compact.py and c60.py, MCU pins from calc/pinplan.py.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, ".."), os.path.join(HERE, "..", "calc")]
import c60 as C60  # noqa: E402
import compact as C24  # noqa: E402
import parts as LIB  # noqa: E402
import pinplan as PP  # noqa: E402
import schematic_values as SV  # noqa: E402
from gen import Sheet  # noqa: E402

V, F = SV.V, lambda k: SV.fmt(SV.V[k])
S = {}


def sheet(name, title, *notes):
    S[name] = Sheet(name, title, *notes)
    return S[name]



PHX = "EXTRACT: type family and one order number per family (RE-10); other pole counts by the type code of the maker, order number to confirm"


def phoenix(levels, poles, pitch):
    """(header, plug) of the terminal family: push-in plug, header vertical on the board."""
    if pitch == 5.08:
        return f"MSTBVA 2,5/{poles:>2}-G-5,08", f"FKC 2,5/{poles:>2}-ST-5,08"
    return (f"MCDNV 1,5/{poles:>2}-G1-3,5 P26THR", f"DFMC 1,5/{poles:>2}-ST-3,5") if levels == 2 else (f"MCV 1,5/{poles:>2}-G-3,5", f"FMC 1,5/{poles:>2}-ST-3,5")


def terminal(s, ref, value, names, nets, fp):
    """Terminal block: pin k is names[k-1]; nets maps the name to a net."""
    key = f"{ref}_{value}_{names[0]}_{names[1]}_{len(set(names) & {'M', '2L+'})}".replace(" ", "_").replace("/", "-")      # one symbol per pin list; parts.py stops on a clash
    half, lv, pitch = (len(names) + 1) // 2, 2 if "2 x" in value else 1, 5.08 if "5.08" in value else 3.5
    hdr, plug = phoenix(lv, len(names) // lv, pitch)
    cell = lambda i: f"{i + 1} {names[i].replace(' ', '_')}{'' if names.count(names[i]) == 1 else '_%d' % (i + 1)} p"
    LIB.conn(key, "; ".join(map(cell, range(half))) + " | " + "; ".join(map(cell, range(half, len(names)))), "Phoenix Contact", hdr, "LC_PLC:" + fp, ev=PHX, desc=f"{value}. Plug: {plug}")
    LIB.P[key]["value"] = value
    s.ic(ref, key, {"#" + str(i + 1): (nets[i] if isinstance(nets, list) else nets.get(nm, nm)) for i, nm in enumerate(names)})


# =============================================================================== board A: supply
def ac_input(code, psu, bulk):
    s = sheet("ac_" + code, f"Mains input and AC/DC module, LC-{code.upper()}",
              "Mains zone: 300 V, overvoltage category III, pollution degree 2, up to 2,000 m (DP-02). Creepage and clearance: calc/insulation.py.",
              "PS1 is a certified module; its reinforced isolation is the only mains barrier on this board.")
    s.block("Mains 100-240 V AC", "F1 breaks 200 A (READ). The installation needs a breaker of 10 A or less upstream (manual).")
    terminal(s, "X10", "Supply 3 pole 5.08 mm 300 V", C24.TERMINALS["X10"]["R"], {"L1": "AC_L", "N": "AC_N", "PE": "FE"}, "Terminal_1x03_P5.08mm")
    s.chain("AC_L", ("F1", "3.15AT 250V"), "AC_LF", ("RV1", "S14K275"), "AC_N")
    s.ic("PS1", psu, {"AC/L": "AC_LF", "AC/N": "AC_N", "+V": "+24V_INT", "-V": "M"})
    s.block("24 V bulk and clamp")
    s.bank("+24V_INT", "M", ("C2", bulk, "CP"), ("C5", "100n 100V"))
    s.chain("M", ("D1", "SMBJ33A", "TVS"), "+24V_INT")
    s.tp(("TP1", "+24V_INT"), ("TP2", "M"), ("TP3", "FE"))


ac_input("c24r", "IRM-30-24", "220u 35V")
ac_input("c60r", "IRM-60-24", "470u 35V")

s = sheet("dc_in", "24 V DC input with fuse, surge clamp and ideal diode (LC-C24T, LC-C60T)",
          "Reversed supply: D5 clamps at 42 V; with C3 still at 28.8 V the stress on U4 is 71 V, inside 75 V (CALC, READ).")
s.block("24 V DC, 19.2-28.8 V", "Circuit after the LM74700-Q1 typical application (TI SLVS, data sheet p.1 and p.5).")
terminal(s, "X10", "Supply 3 pole 5.08 mm 300 V", C24.TERMINALS["X10"]["T"], {"L+ 24V": "DC_IN", "M": "M", "FE": "FE"}, "Terminal_1x03_P5.08mm")
s.chain("DC_IN", ("F2", "5AT 125VDC"), "DC_F")
s.chain("DC_F", ("D2", "SMBJ33A", "TVS", "rev"), "DC_CL", ("D5", "SMBJ26A", "TVS"), "M")
s.ic("U4", "LM74700DBV", {"ANODE": "DC_F", "EN": "DC_F", "VCAP": "Q3_VCAP", "GND": "M", "CATHODE": "+24V_INT", "GATE": "Q3_G"})
s.ic("Q3", "CSD19533Q5A", {"G": "Q3_G", "S": "DC_F", "D": "+24V_INT"})
s.chain("Q3_VCAP", ("C6", "100n 50V"), "DC_F")
s.chain("DC_F", ("C7", "1u 100V"), "M")
s.block("24 V bulk")
s.bank("+24V_INT", "M", ("C3", "220u 35V", "CP"), ("C5", "100n 100V"))
s.tp(("TP1", "+24V_INT"), ("TP2", "M"), ("TP3", "FE"))


def efuse(name, ref, out, key, cdv, load, b, who):
    """One TPS26600: b = first designator number of its small parts."""
    n = ref.lower()
    s = sheet(name, f"eFuse {ref}: {load} ({who})", "TPS26600 after TI SLVSDG2G p.21-25: MODE open = circuit breaker with auto-retry; UVLO and OVP to RTN = internal 15 V and 33 V.",
              "RTN is not M: the resistors of ILIM, IMON and dVdT return to RTN. PFAIL_N low switches the output off.")
    s.block(f"{ref}, limit {12e3 / V[key + '_ILIM']:.2f} A")
    s.ic(ref, "TPS26600PWP", {"IN": "+24V_INT", "UVLO": f"{ref}_RTN", "OVP": f"{ref}_RTN", "MODE": None, "SHDN": "PFAIL_N", "dVdT": f"{ref}_DVDT", "GND": "M", "OUT": out, "FLT": f"{ref}_FLT",
                              "IMON": f"{ref}_IM", "ILIM": f"{ref}_ILIM", "RTN": f"{ref}_RTN", "NC": None})
    s.chain(f"{ref}_ILIM", (f"R{b}", F(key + "_ILIM")), f"{ref}_RTN")
    s.chain(f"{ref}_IM", (f"R{b + 1}", F(key + "_IMON")), f"{ref}_RTN")
    s.chain(f"{ref}_DVDT", (f"C{b}", cdv), f"{ref}_RTN")
    s.chain(f"{ref}_IM", (f"R{b + 2}", "10k"), f"{ref}_IMON", (f"C{b + 1}", "10n 50V"), "M")
    s.chain("+3V3", (f"R{b + 3}", "10k"), f"{ref}_FLT")
    s.bank("+24V_INT", "M", (f"C{b + 2}", "1u 100V"))
    s.bank(out, "M", (f"C{b + 3}", "1u 100V"))
    s.chain("M", (f"D{b}", "SMBJ33A", "TVS"), out)
    s.chain("M", (f"D{b + 1}", "SS26 60V 2A"), out)
    s.tp((f"TP{4 + (ref == 'U2')}", out), (f"TP{46 + (ref == 'U2')}", f"{ref}_RTN"))


efuse("efuse_u1_r", "U1", "24V_SENSOR", "U1_R", "47n 50V", "sensor supply 0.3 A", 30, "LC-C24R, LC-C60R")
efuse("efuse_u1_t", "U1", "24V_SENSOR", "U1_T", "47n 50V", "sensor supply 0.4 A", 30, "LC-C24T, LC-C60T")
efuse("efuse_u2_c60r", "U2", "24V_SYS", "U2_C60R", "100n 50V", "module supply 0.25 A", 35, "LC-C60R")
efuse("efuse_u2_t", "U2", "24V_SYS", "U2_T", "100n 50V", "module supply 1.8 A", 35, "LC-C24T, LC-C60T")


def buck(s, ref, part, vin, en, out, gnd, rt, rb, ind, r0, c0, l, pg=None, cout=2):
    """TI LMR36015 / LMR36006, data sheet typical application."""
    s.ic(ref, part, {"VIN": vin, "EN": en, "VCC": f"{ref}_VCC", "AGND": gnd, "PGND": gnd, "BOOT": f"{ref}_BOOT", "SW": f"{ref}_SW", "NC": f"{ref}_SW", "FB": f"{ref}_FB", "PG": pg})
    s.chain(f"{ref}_SW", (l, ind), out)
    s.chain(f"{ref}_BOOT", (f"C{c0}", "100n 50V"), f"{ref}_SW")
    s.chain(f"{ref}_VCC", (f"C{c0 + 1}", "1u 25V"), gnd)
    s.chain(out, (f"R{r0}", rt), f"{ref}_FB", (f"R{r0 + 1}", rb), gnd)
    s.chain(out, (f"C{c0 + 2}", "20p 50V"), f"{ref}_FB")
    s.bank(vin, gnd, (f"C{c0 + 3}", "4.7u 100V"), (f"C{c0 + 4}", "220n 100V"), (f"C{c0 + 5}", "220n 100V"))
    s.bank(out, gnd, *[(f"C{c0 + 6 + i}", "22u 16V") for i in range(cout)], (f"C{c0 + 6 + cout}", "100n 50V"))


s = sheet("rails", "Internal rails 3.3 V and 5 V, power-fail detector and CPU hold-up (all variants)", "U5 runs from VHOLD: C11 feeds only U5 after a power failure. Hold-up time: calc/holdup.py.")
s.block("CPU hold-up", "D3 and D4 separate C11 from all other loads. R11 limits the charge current; D4 bypasses it on discharge.")
s.chain("+24V_INT", ("D3", "SS26 60V 2A"), "VHOLD")
s.chain("VHOLD", ("R11", "47R 2512"), "CHOLD", ("C11", "820u 35V", "CP"), "M")
s.chain("CHOLD", ("D4", "SS26 60V 2A"), "VHOLD")
s.block("U5: 3.3 V, 1.5 A, 400 kHz", f"Starts at {SV.on5:.1f} V and stops at {SV.off5:.1f} V (R24 feeds back from +3V3).")
buck(s, "U5", "LMR36015A", "VHOLD", "U5_EN", "+3V3", "M", F("U5_RT"), F("U5_RB"), "10u 4A", 20, 60, "L1", "PG_3V3", 3)
s.chain("VHOLD", ("R22", "100k 0805"), "U5_EN", ("R23", F("U5_EN_B")), "M")
s.chain("+3V3", ("R24", F("U5_EN_F")), "U5_EN")
s.block("U6: 5 V, 0.6 A, 1 MHz", f"Starts at {SV.on6:.1f} V.")
buck(s, "U6", "LMR36006B", "+24V_INT", "U6_EN", "+5V", "M", F("U6_RT"), F("U6_RB"), "15u 1.8A", 25, 70, "L2")
s.chain("+24V_INT", ("R27", "100k 0805"), "U6_EN", ("R28", F("U6_EN_B")), "M")
s.block("U7: power-fail, PFAIL_N", f"Falls at {SV.fall:.2f} V, rises at {SV.rise:.2f} V. Low = supply failing. Acts in hardware on U1, U2 and U15.")
s.ic("U7", "TLV3011DBV", {"IN+": "PF_IN", "IN-": "PF_REF", "REF": "PF_REF", "V+": "+3V3", "OUT": "PFAIL_N", "V-": "M"})
s.chain("+24V_INT", ("R29", "130k 0805"), "PF_IN", ("R44", F("PF_B")), "M")
s.chain("PFAIL_N", ("R45", F("PF_H")), "PF_IN")
s.chain("PF_IN", ("C80", "1n 50V"), "M")
s.chain("+3V3", ("R46", "10k"), "PFAIL_N")
s.bank("+3V3", "M", ("C81", "100n 50V"))
s.block("Test points")
s.tp(("TP6", "VHOLD"), ("TP7", "+3V3"), ("TP8", "+5V"), ("TP9", "PFAIL_N"), ("TP10", "PG_3V3"), ("TP11", "CHOLD"))

s = sheet("relay_supply", "Relay coil supply 24V_RLY, switched by OUT_EN (LC-C24R, LC-C60R)", "OUT_EN low or open: Q1 off, every relay drops in hardware. Gate voltage 16 V (limit 20 V, READ).")
s.block("Q1 / Q2")
s.ic("Q1", "DMP6110SSS", {"G": "Q1_G", "S": "+24V_INT", "D": "24V_RLY"})
s.ic("Q2", "MMBTA06", {"B": "Q2_B", "C": "Q2_C", "E": "M"})
s.chain("+24V_INT", ("R50", "10k 0805"), "Q1_G", ("R51", "4.7k 0805"), "Q2_C")
s.chain("OUT_EN", ("R52", "4.7k"), "Q2_B", ("R53", "47k"), "M")
s.bank("24V_RLY", "M", ("C90", "1u 100V"))
s.tp(("TP12", "24V_RLY"))


# =============================================================================== board A: digital inputs
def di_sheet(name, title, conns, chans, refs, out_net, dec0, extra=None):
    """chans: [(channel, common)] in order; refs: IC designators; two channels per ISO1212."""
    s = sheet(name, title, "ISO1212 after TI SLLSEY7G figure 8-15: RTHR 1k, RSENSE 562R (calc/inputs.py). Sinking inputs for PNP sensors only (DP-13).",
              "Fast inputs I0.0-I0.5: TVS D300-D302 instead of the 10 nF capacitor. SUB pins stay open on small copper areas (READ).")
    s.block("Terminals")
    for c in conns:
        terminal(s, *c)
    cn = 300
    for i, u in enumerate(refs):
        (a, com), (b, com2) = chans[2 * i], chans[2 * i + 1]
        assert com == com2
        r, fast = 300 + 4 * i, i < 3
        s.block(f"{u}: {a}, {b} (group {com})")
        pre = a.replace(".", "_"), b.replace(".", "_")
        s.ic(u, "ISO1212", {"SENSE1": pre[0] + "_S", "IN1": pre[0] + "_IN", "FGND1": com, "SENSE2": pre[1] + "_S", "IN2": pre[1] + "_IN", "FGND2": com,
                            "VCC1": "+3V3", "EN": "+3V3", "OUT1": out_net(a), "OUT2": out_net(b), "GND1": "M"})
        for k, ch in enumerate((a, b)):
            s.chain(ch, (f"R{r + k}", "1k MELF"), pre[k] + "_S", (f"R{r + 2 + k}", "562R"), pre[k] + "_IN")
            if not fast:
                s.chain(pre[k] + "_S", (f"C{cn}", "10n 100V"), com)
                cn += 1
        if fast:
            s.ic(f"D{300 + i}", "VGSOT36C", {"K1": pre[0] + "_S", "K2": pre[1] + "_S", "A": com})
        s.bank("+3V3", "M", (f"C{dec0 + i}", "100n 50V"))
    s.block("Test points")
    groups = list(dict.fromkeys(c for _, c in chans))
    s.tp(*[(f"TP{20 + i}", g) for i, g in enumerate(groups)])
    if extra:
        extra(s)
    return s


def groups(names):
    out, com = [], None
    for x in names:
        if x.endswith("M"):
            com = x
        elif x.startswith("I"):
            out.append((x, com))
    return out


X11 = C24.TERMINALS["X11"]["R"]
di_sheet("di_c24", "Digital inputs I0.0-I1.5, 14 x 24 V DC (LC-C24R, LC-C24T)", [("X11", "Inputs 2 x 8 pole 3.5 mm", X11, {}, "Terminal_2x08_P3.5mm")], groups(X11), [f"U{30 + i}" for i in range(7)], lambda c: "DI_" + c, 320)

XA, XB = C60.TERMINALS["X11"]["R"], C60.TERMINALS["X14"]["R"]
ch60 = groups(XA) + groups(XB)
EXP = [c for c, _ in ch60][6:]          # I0.6 ... I4.3 go to the expanders


def expanders(s):
    s.block("U98, U99: input expanders, I2C addresses 0x20 and 0x21", "TCA9555. Pull-ups of SCL and SDA are on board B. Spare port pins have internal pull-ups.")
    for j, u in enumerate(("U98", "U99")):
        ch = EXP[16 * j:16 * j + 16]
        port = {f"P{a}{b}": (f"X_{ch[8 * a + b]}" if 8 * a + b < len(ch) else None) for a in range(2) for b in range(8)}
        s.ic(u, "TCA9555", dict(port, SCL="I2C1_SCL", SDA="I2C1_SDA", A0="+3V3" if j else "M", A1="M", A2="M", VCC="+3V3", GND="M", **{"~{INT}": "EXP_INT_N"}))
    s.chain("+3V3", ("R390", "10k"), "EXP_INT_N")
    s.bank("+3V3", "M", ("C390", "100n 50V"), ("C391", "100n 50V"))


di_sheet("di_c60", "Digital inputs I0.0-I4.3, 36 x 24 V DC in 5 groups (LC-C60R, LC-C60T)",
         [("X11", "Inputs 2 x 9 pole 3.5 mm", XA, {}, "Terminal_2x09_P3.5mm"), ("X14", "Inputs 2 x 12 pole 3.5 mm", XB, {}, "Terminal_2x12_P3.5mm")],
         ch60, [f"U{300 + i}" for i in range(18)], lambda c: ("X_" if c in EXP else "DI_") + c, 340, expanders)

# =============================================================================== board A: relay outputs


def relay_block(s, names, coms, cmd, drv, r0):
    """names: outputs in order; coms: {output: common}; cmd: command net per output; drv: TPL7407L designators."""
    s.block("Coil drivers TPL7407L", "COM supplies the gate regulator and the clamp diodes (above 8.5 V, READ). Unused inputs to M. 100k on each command: off without a signal.")
    for j, u in enumerate(drv):
        part = names[7 * j:7 * j + 7]
        nets = {"GND": "M", "COM": "24V_RLY"}
        for i in range(7):
            nets[f"IN{i + 1}"] = cmd(part[i]) if i < len(part) else "M"
            nets[f"OUT{i + 1}"] = f"K_{part[i]}" if i < len(part) else None
        s.ic(u, "TPL7407L", nets)
    s.bank("24V_RLY", "M", *[(f"C{400 + i}", "100n 100V") for i in range(len(drv))])
    for i in range(0, len(names), 8):
        for k, x in enumerate(names[i:i + 8]):
            s.chain(cmd(x), (f"R{r0 + i + k}", "100k"), "M")
    s.block("Relays Finder 34.51.7.024.0010", "Contacts 2 A (DP-07). Break contact 12 is not used. No contact protection on the board: diode at every DC coil, RC at AC coils (manual).")
    for i, x in enumerate(names):
        s.ic(f"K{i + 1}", "FINDER-34.51", {"A1": "24V_RLY", "A2": f"K_{x}", "11": coms[x], "14": x, "12": None})


def out_groups(names):
    d, com = {}, None
    for x in names:
        if x.startswith("Q"):
            d[x] = com
        elif x != "M":
            com = x
    return d


X13R = C24.TERMINALS["X13"]["R"]
s = sheet("relays_c24", "Relay outputs Q0.0-Q1.1, 10 x 2 A in groups 4 / 4 / 2 (LC-C24R)", "Coil to contact: reinforced, 8 mm. Group to group: basic, 250 V. Contact tracks on the outer layers only (DP-14).")
s.block("Terminals")
terminal(s, "X13", "Outputs 13 pole 5.08 mm 300 V", X13R, {}, "Terminal_1x13_P5.08mm")
g = out_groups(X13R)
relay_block(s, list(g), g, lambda x: f"PTO{x[-1]}" if x in ("Q0.0", "Q0.1", "Q0.2", "Q0.3") else "DQ_" + x, ["U46", "U47"], 400)

A13, A15 = C60.TERMINALS["X13"]["R"], C60.TERMINALS["X15"]["R"]
s = sheet("relays_c60", "Relay outputs Q0.0-Q2.7, 24 x 2 A in 6 groups (LC-C60R)", "Coil to contact: reinforced, 8 mm. Group to group: basic, 250 V. Two separate off paths: 24V_RLY and the OE pins of U95-U97.")
s.block("Terminals")
terminal(s, "X13", "Outputs 20 pole 5.08 mm 300 V", A13, {}, "Terminal_1x20_P5.08mm")
terminal(s, "X15", "Outputs 10 pole 5.08 mm 300 V", A15, {}, "Terminal_1x10_P5.08mm")
g = out_groups(A13 + A15)
qs = list(g)
s.block("Shift registers", "SPI2 from the processor. First bit out: Q2.7. QH' of U97 returns to MISO, so firmware can check the chain.")
for j, u in enumerate(("U95", "U96", "U97")):
    s.ic(u, "74HC595", dict({"Q" + "ABCDEFGH"[i]: "C_" + qs[8 * j + i] for i in range(8)}, SER="SPI2_MOSI" if j == 0 else f"SR{j}", SRCLK="SPI2_SCK", RCLK="OUT_CS", VCC="+3V3", GND="M",
                            **{"~{SRCLR}": "+3V3", "~{OE}": "OUT_EN_N", "QH'": f"SR{j + 1}"}))
s.chain("SR3", ("R440", "22R"), "SPI2_MISO")
s.ic("U90", "74LVC1G04", {"A": "OUT_EN", "VCC": "+3V3", "Y": "OUT_EN_N", "GND": "M", "NC": None})
s.bank("+3V3", "M", *[(f"C{410 + i}", "100n 50V") for i in range(4)])
relay_block(s, qs, g, lambda x: "C_" + x, ["U91", "U92", "U93", "U94"], 400)

# =============================================================================== board A: transistor outputs
s = sheet("out_fast", "Isolators and fast outputs Q0.0-Q0.3 (LC-C24T, LC-C60T)", "Left: logic, M. Right: field, M_F. Isolation inside U50, U51, U52 (basic).",
          "EN_F low or open: U53 and all high-side drivers off. U50, U52 default low; U51 default high keeps the chip select inactive.")
s.block("U50: pulse outputs PTO0-PTO3")
s.ic("U50", "ISO7740F", {"VCC1": "+3V3", "INA": "PTO0", "INB": "PTO1", "INC": "PTO2", "IND": "PTO3", "GND1": "M", "VCC2": "3V3_F", "OUTA": "PP0", "OUTB": "PP1", "OUTC": "PP2", "OUTD": "PP3", "EN2": "3V3_F", "GND2": "M_F"})
s.block("U51: SPI to the high-side drivers")
s.ic("U51", "ISO7741", {"VCC1": "+3V3", "INA": "SPI2_SCK", "INB": "SPI2_MOSI", "INC": "OUT_CS", "OUTD": "SPI2_MISO", "EN1": "+3V3", "GND1": "M", "VCC2": "3V3_F", "OUTA": "F_SCK", "OUTB": "F_MOSI", "OUTC": "F_CS_N", "IND": "F_MISO", "EN2": "3V3_F", "GND2": "M_F"})
s.chain("F_MISO", ("R500", "10k"), "M_F")
s.block("U52: output enable and driver fault")
s.ic("U52", "ISO7721F", {"VCC1": "+3V3", "INB": "OUT_EN", "OUTA": "DRV_FLT_N", "GND1": "M", "VCC2": "3V3_F", "OUTB": "EN_F", "INA": "F_FLT_N", "GND2": "M_F"})
s.chain("EN_F", ("R501", "10k"), "M_F")
s.chain("3V3_F", ("R502", "10k"), "F_FLT_N")
s.block("Decoupling of the isolators")
s.bank("+3V3", "M", *[(f"C{500 + i}", "100n 50V") for i in range(3)])
s.bank("3V3_F", "M_F", *[(f"C{503 + i}", "100n 50V") for i in range(3)])
s.block("U53: DRV8844, four half-bridges", "TI SLVSBA2E: VNEG, LGND and SRC pins at field ground for unipolar supply. Logic inputs up to 5.25 V, high from 2.2 V (READ).")
s.ic("U53", "DRV8844", dict({f"IN{i + 1}": f"PP{i}" for i in range(4)}, **{f"EN{i + 1}": "EN_F" for i in range(4)}, **{f"OUT{i + 1}": f"Q0.{i}" for i in range(4)},
                            nRESET="EN_F", nSLEEP="EN_F", nFAULT="F_FLT_N", V3P3OUT="U53_V3", LGND="M_F", VM="1L+", VCP="U53_VCP", CP1="U53_CP1", CP2="U53_CP2", SRC12="M_F", SRC34="M_F", VNEG="M_F", NC=None))
s.chain("U53_CP1", ("C506", "10n 100V"), "U53_CP2")
s.chain("U53_VCP", ("C507", "100n 50V"), "1L+")
s.chain("U53_V3", ("C508", "470n 25V"), "M_F")
s.bank("1L+", "M_F", ("C50", "100u 50V", "CP"), *[(f"C{509 + i}", "100n 100V") for i in range(4)])
s.chain("M_F", ("D90", "SMBJ33A", "TVS"), "1L+")
s.block("Test points")
s.tp(("TP30", "M_F"), ("TP31", "3V3_F"), ("TP32", "EN_F"), ("TP33", "1L+"), ("TP34", "F_FLT_N"))


def high_side(s, ref, rail, outs, addr, b, d0):
    """TPS274C65AS with its internal 3.3 V regulator; addressable SPI."""
    r = ("13.3k", "17.8k", "23.7k", "31.6k", "44.2k")[addr]
    s.block(f"{ref}: {outs[0]}-{outs[3]} from {rail}, SPI address {addr}")
    s.ic(ref, "TPS274C65AS", {"SCLK": "F_SCK", "SDI": "F_MOSI", "SDO": f"{ref}_SDO", "~{CS}": "F_CS_N", "DO_EN": "EN_F", "~{FLT}": None, "READY": None, "DSPI": "M_F", "REG_EN": None, "ADDCFG": f"{ref}_AD", "ISNS": f"{ref}_SNS",
                              "VDD": f"{ref}_VDD", "GND": "M_F", "VS": rail, "OUT1": outs[0], "OUT2": outs[1], "OUT3": outs[2], "OUT4": outs[3]})
    s.chain(f"{ref}_AD", (f"R{b}", r), "M_F")
    s.chain(f"{ref}_SDO", (f"R{b + 1}", "470R"), "F_MISO")
    s.chain(f"{ref}_SNS", (f"R{b + 2}", "1k"), "M_F")
    s.chain(f"{ref}_SNS", (f"C{b}", "100p 50V"), "M_F")
    s.chain(f"{ref}_VDD", (f"C{b + 1}", "2.2u 25V"), "M_F")
    s.bank(rail, "M_F", (f"C{b + 2}", "4.7n 100V"), (f"C{b + 3}", "100n 100V"))
    for i, o in enumerate(outs):
        s.chain(o, (f"C{b + 4 + i}", "22n 100V"), "M_F")
        s.chain("M_F", (f"D{d0 + i}", "SS26 60V 2A"), o)


def field_supply(s, ref, rails):
    s.block(f"{ref}: field logic supply 3V3_F", f"Fed from {', '.join(rails)} through diodes. Supplies only the isolators; the output drivers use their own regulators (TI rule, READ).")
    for i, r in enumerate(rails):
        s.chain(r, (f"D{95 + i}", "SS16 60V 1A"), "VF")
    buck(s, ref, "LMR36006B", "VF", f"{ref}_EN", "3V3_F", "M_F", F("U5_RT"), F("U5_RB"), "15u 1.8A", 590, 590, "L50")
    s.chain("VF", ("R592", "100k 0805"), f"{ref}_EN", ("R593", F("UF_EN_B")), "M_F")


X13T = C24.TERMINALS["X13"]["T"]
s = sheet("hs_c24t", "High-side outputs Q0.4-Q1.1, field supply and terminals (LC-C24T)", "Sum of Q0.4-Q1.1 on 2L+ at most 6 A (DP-06). Supply above 30 V continuous is not allowed.")
s.block("Terminals")
terminal(s, "X13", "Outputs 13 pole 5.08 mm 300 V", X13T, {"M": "M_F"}, "Terminal_1x13_P5.08mm")
high_side(s, "U55", "2L+", [f"Q0.{i}" for i in range(4, 8)], 0, 520, 50)
s.block("U56: Q1.0, Q1.1, 2 A each", "TPS272C45C: VDD to ground uses the internal regulator (READ p.6). ILIMD to ground: constant limit. LATCH low: auto-retry. SNS not used: 1k to ground (DP-12).")
s.ic("U56", "TPS272C45C", {"EN1": "U56_E1", "EN2": "U56_E2", "DIA_EN": "U56_DE", "SEL": "M_F", "LATCH": "M_F", "~{FLT}": "U56_F_N", "SNS": "U56_SNS", "VDD": "M_F", "ILIM1": "U56_L1", "ILIM2": "U56_L2", "ILIMD": "M_F", "GND": "M_F",
                          "VS": "2L+", "OUT1": "Q1.0", "OUT2": "Q1.1"})
s.chain("U56_L1", ("R530", F("U56_ILIM")), "M_F")
s.chain("U56_L2", ("R531", F("U56_ILIM")), "M_F")
s.chain("U56_SNS", ("R532", "1k"), "M_F")
s.chain("3V3_F", ("R533", "10k"), "U56_F_N")
s.bank("2L+", "M_F", ("C530", "4.7u 100V"), ("C531", "100n 100V"), ("C532", "100n 100V"))
for i in range(2):
    s.chain(f"Q1.{i}", (f"C{533 + i}", "22n 100V"), "M_F")
    s.chain("M_F", (f"D{54 + i}", "SS26 60V 2A"), f"Q1.{i}")
s.block("U58: isolator of U56", "EN2 from EN_F: outputs go high-impedance, 10k pull-downs hold U56 off.")
s.ic("U58", "ISO7741F", {"VCC1": "+3V3", "INA": "DQ_Q1.0", "INB": "DQ_Q1.1", "INC": "U56_DIA", "OUTD": "U56_FLT", "EN1": "+3V3", "GND1": "M", "VCC2": "3V3_F", "OUTA": "U56_E1", "OUTB": "U56_E2", "OUTC": "U56_DE", "IND": "U56_F_N", "EN2": "EN_F", "GND2": "M_F"})
for i, x in enumerate(("U56_E1", "U56_E2", "U56_DE")):
    s.chain(x, (f"R{534 + i}", "10k"), "M_F")
s.bank("+3V3", "M", ("C535", "100n 50V"))
s.bank("3V3_F", "M_F", ("C536", "100n 50V"))
field_supply(s, "U57", ["1L+", "2L+"])
s.chain("M_F", ("D91", "SMBJ33A", "TVS"), "2L+")
s.tp(("TP35", "2L+"))

T13, T15 = C60.TERMINALS["X13"]["T"], C60.TERMINALS["X15"]["T"]
s = sheet("hs_c60t", "High-side outputs Q0.4-Q2.7, field supply and terminals (LC-C60T)", "0.5 A per output, 4 A per group. Supply above 30 V continuous is not allowed.")
s.block("Terminals")
terminal(s, "X13", "Outputs 15 pole 5.08 mm 300 V", T13, {"M": "M_F"}, "Terminal_1x15_P5.08mm")
terminal(s, "X15", "Outputs 15 pole 5.08 mm 300 V", T15, {"M": "M_F"}, "Terminal_1x15_P5.08mm")
Q = [x for x in T13 + T15 if x.startswith("Q")][4:]
for i, (u, rail) in enumerate(zip(("U55", "U56", "U57", "U58", "U59"), ("1L+", "2L+", "2L+", "3L+", "3L+"))):
    high_side(s, u, rail, Q[4 * i:4 * i + 4], i, 520 + 10 * i, 50 + 4 * i)
field_supply(s, "U89", ["1L+", "2L+", "3L+"])
s.block("Group supplies")
for i, r in enumerate(("2L+", "3L+")):
    s.chain("M_F", (f"D{91 + i}", "SMBJ33A", "TVS"), r)
    s.bank(r, "M_F", (f"C{580 + i}", "4.7u 100V"))
s.tp(("TP35", "2L+"), ("TP36", "3L+"))

# =============================================================================== board A: analog, ports, connectors
s = sheet("analog", "Analog inputs AI0, AI1 and sensor supply terminal (all variants)", "0-10 V or 0/4-20 mA by software. +/-30 V continuous on each input (calc/analog.py, test T-05). Not isolated: AIM = M.",
          "MCU output low = current input on. High or open = off, so the input is a voltage input at power-up.")
s.block("Terminals")
terminal(s, "X12", "Sensor supply and AI, 6 pole 3.5 mm", C24.TERMINALS["X12"]["R"], {"L+": "24V_SENSOR", "M": "M", "AIM": "M", "FE": "FE"}, "Terminal_1x06_P3.5mm")
for c in (0, 1):
    a, b = f"AI{c}", 4 * c
    u, qq, d = f"U{80 + c}", f"Q{80 + c}", lambda k: f"D{80 + k + c}"
    e = 820 + 10 * c
    s.block(f"{a}")
    s.ic(u, "TLV9062", {"IN1+": f"{a}_V", "IN1-": f"{a}_VB", "OUT1": f"{a}_VB", "IN2+": f"{a}_B", "IN2-": f"{a}_BB", "OUT2": f"{a}_BB", "V+": "+3V3", "V-": "M"})
    s.ic(qq, "NTF3055L108", {"G": f"{a}_G", "D": f"{a}_D", "S": f"{a}_R"})
    s.ic(f"Q{82 + c}", "2N7002K", {"G": f"{a}_I_EN_N", "D": f"{a}_GZ", "S": "M"})
    s.chain("M", (d(0), "SMAJ33CA", "TVSB"), a)
    s.chain(a, (f"R{802 + b}", "33.2k 0.1%"), f"{a}_V", (f"R{803 + b}", "12.1k 0.1%"), "M")
    s.chain(a, (d(4), "SS16 60V 1A"), f"{a}_D")
    s.chain(f"{a}_R", (f"R{801 + b}", "250R 0.1% 0.5W"), "M")
    s.chain(f"{a}_R", (f"R{804 + b}", "10k 0.1%"), f"{a}_B", (f"R{e}", "10k 0.1%"), "M")
    s.chain("+24V_INT", (f"R{e + 1}", "22k 0805"), f"{a}_GZ", (f"R{e + 2}", "1k"), f"{a}_G")
    s.chain("M", (d(2), "BZT52C9V1", "Z"), f"{a}_GZ")
    s.chain("+3V3", (f"R{e + 3}", "10k"), f"{a}_I_EN_N")
    s.ic(f"D{86 + c}", "BAV199", {"A1": "M", "K1A2": f"{a}_V", "K2": "+3V3"})
    s.ic(f"D{88 + c}", "BAV199", {"A1": "M", "K1A2": f"{a}_B", "K2": "+3V3"})
    s.chain(f"{a}_VB", (f"R{e + 4}", "100R"), f"{a}_U", (f"C{e}", "1n 50V"), "M")
    s.chain(f"{a}_BB", (f"R{e + 5}", "100R"), f"{a}_I", (f"C{e + 1}", "1n 50V"), "M")
    s.bank("+3V3", "M", (f"C{e + 2}", "100n 50V"))

s = sheet("ports", "Isolated RS-485 (X20) and DMX512 / RDM (X21) (all variants)", "ISOW1412 after TI application circuit p.38 and layout p.41. Each port is isolated from M and from the other port (basic).",
          "MODE to GND2: 3.3 V bus supply. Half duplex: A with Y, B with Z. Driver off and receiver on while DE is low or open.")
s.block("Terminals")
LIB.conn("X20_2x4", "1 D+ p; 2 D- p; 3 ISO_GND p; 4 SH p | 5 DMX+ p; 6 DMX- p; 7 ISO_GND_D p; 8 SH_D p", "Phoenix Contact", phoenix(2, 4, 3.5)[0], "LC_PLC:Terminal_2x04_P3.5mm", ev=PHX, desc="Ports, 2 levels. Plug: " + phoenix(2, 4, 3.5)[1])
s.ic("X20", "X20_2x4", {"D+": "RS485_A", "D-": "RS485_B", "ISO_GND": "U60_G2", "SH": "FE", "DMX+": "DMX_A", "DMX-": "DMX_B", "ISO_GND_D": "U61_G2", "SH_D": "FE"}, value="X20 / X21")
for i, (u, nm, bias) in enumerate((("U60", "RS485", "681R 0805"), ("U61", "DMX", "357R 0805"))):
    b = 600 + 20 * i
    s.block(f"{u}: {nm}", f"Bias 2 x {bias.split()[0]}; 120R termination by switch S{2 + i}. Fault pin EN/FLT: pull-up, not read.")
    s.ic(u, "ISOW1412", {"VIO": "+3V3", "D": f"{nm}_TX", "R": f"{nm}_RX", "DE": f"{nm}_DE", "~{RE}": f"{nm}_DE", "EN/~{FLT}": f"{u}_EN", "OUT": None, "VDD": f"{u}_VDD", "GNDIO": "M", "GND1": "M",
                         "VISOOUT": f"{u}_VO", "VISOIN": f"{u}_VI", "MODE": f"{u}_G2", "IN": f"{u}_GI", "A": f"{nm}_A", "Y": f"{nm}_A", "B": f"{nm}_B", "Z": f"{nm}_B", "GND2": f"{u}_G2", "GISOIN": f"{u}_GI"})
    s.chain("+5V", (f"FB{60 + 3 * i}", "FB 600R"), f"{u}_VDD")
    s.chain(f"{u}_VO", (f"FB{61 + 3 * i}", "FB 330R"), f"{u}_VI")
    s.chain(f"{u}_G2", (f"FB{62 + 3 * i}", "FB 330R"), f"{u}_GI")
    s.chain("+3V3", (f"R{b}", "4.7k"), f"{u}_EN")
    s.chain(f"{nm}_DE", (f"R{b + 1}", "10k"), "M")
    s.chain("+3V3", (f"R{b + 2}", "10k"), f"{nm}_TX")
    s.chain(f"{u}_VO", (f"R{b + 3}", bias), f"{nm}_A")
    s.chain(f"{nm}_B", (f"R{b + 4}", bias), f"{u}_G2")
    s.chain(f"{nm}_A", (f"R{b + 5}", "120R 1206"), f"{nm}_T", (f"S{2 + i}", "DIP 1", "SW"), f"{nm}_B")
    s.ic(f"TVS{6 + i}", "SM712", {"IO1": f"{nm}_A", "IO2": f"{nm}_B", "GND": f"{u}_G2"})
    s.bank("+3V3", "M", (f"C{b}", "100n 50V"))
    s.bank(f"{u}_VDD", "M", (f"C{b + 1}", "10n 50V"), (f"C{b + 2}", "1u 25V"), (f"C{b + 3}", "10u 25V"))
    s.bank(f"{u}_VO", f"{u}_G2", (f"C{b + 4}", "10n 50V"), (f"C{b + 5}", "1u 25V"), (f"C{b + 6}", "10u 25V"))
    s.bank(f"{u}_VI", f"{u}_GI", (f"C{b + 7}", "100n 50V"))
s.block("Test points")
s.tp(*[(f"TP{50 + i}", x) for i, x in enumerate(("RS485_TX", "RS485_RX", "RS485_DE", "DMX_TX", "DMX_RX", "DMX_DE", "U60_G2", "U60_VO", "U61_G2", "U61_VO", "RS485_A", "RS485_B"))])

# ------------------------------------------------------------------ board-to-board map, one table for all boards
J60 = ["+3V3"] * 4 + ["M", "M", "+5V", "+5V", "M", "PFAIL_N", "PG_3V3", "OUT_EN", "U1_FLT", "U2_FLT", "U1_IMON", "U2_IMON", "BOARD_ID", "M", "AI0_U", "AI0_I", "AI1_U", "AI1_I", "M", "AI0_I_EN_N", "AI1_I_EN_N",
                        "I2C1_SCL", "I2C1_SDA", "EXP_INT_N", "M", "DI_I0.6", "DI_I0.7", "DI_I1.0", "DI_I1.1", "DI_I1.2", "DI_I1.3", "DI_I1.4", "DI_I1.5", "M", "FE", "FE"]
J61 = ["M", "DI_I0.0", "M", "DI_I0.1", "DI_I0.2", "DI_I0.3", "DI_I0.4", "DI_I0.5", "M", "PTO0", "PTO1", "PTO2", "PTO3", "M", "SPI2_SCK", "M", "SPI2_MISO", "SPI2_MOSI", "OUT_CS", "DRV_FLT_N",
       "DQ_Q0.4", "DQ_Q0.5", "DQ_Q0.6", "DQ_Q0.7", "DQ_Q1.0", "DQ_Q1.1", "U56_FLT", "U56_DIA", "M", "RS485_TX", "RS485_RX", "RS485_DE", "M", "DMX_TX", "DMX_RX", "DMX_DE", "M", "CAN1_TX", "CAN1_RX", "M"]
assert len(J60) == len(J61) == 40
B2B = set(J60 + J61)
for half, side, mpn, fp in (("A", "stacking header, board A", "FW-20-05-L-D-385-075", "Connector_PinHeader_1.27mm:PinHeader_2x20_P1.27mm_Vertical_SMD"), ("B", "socket, board B", "CLP-120-02-L-D", "Connector_PinSocket_1.27mm:PinSocket_2x20_P1.27mm_Vertical_SMD")):
    LIB.conn("B2B_" + half, "; ".join(f"{i} P{i} p" for i in range(1, 40, 2)) + " | " + "; ".join(f"{i} P{i} p" for i in range(2, 41, 2)), "Samtec", mpn, fp, prefix="J", ds="https://suddendocs.samtec.com/catalog_english/" + ("fw_sm.pdf" if half == "A" else "clp_sm.pdf"),
             ev="READ catalogue page FW-SM (DEC25) / CLP (DEC25), RE-10; order code by the maker's rule, to confirm with a sample. Land pattern to check in Stage 3", desc="Board to board, " + side)
    LIB.P["B2B_" + half]["value"] = "2x20 1.27 mm " + side.split(",")[0]
LIB.conn("IDC10", "; ".join(f"{i} P{i} p" for i in range(1, 10, 2)) + " | " + "; ".join(f"{i} P{i} p" for i in range(2, 11, 2)), "Samtec", "FTSH-105-01-L-DV-K", "Connector_PinHeader_1.27mm:PinHeader_2x05_P1.27mm_Vertical_SMD", ev="EXTRACT (catalogue data); keyed. Cable: Samtec FFSD-05 class, length in Stage 3", desc="Board A to board C, signals", prefix="J")
LIB.conn("MICROFIT4", "1 1 p; 2 2 p | 3 3 p; 4 4 p", "Molex", "43045-0412", "Connector_Molex:Molex_Micro-Fit_3.0_43045-0412_2x02_P3.00mm_Vertical", ev="NOT VERIFIED", desc="Board A to board C, 24 V, AWG 20", prefix="J", ds="https://www.molex.com")
J62 = ["CAN1_TX", "M", "CAN1_RX", "M", "+3V3", "+5V", "OUT_EN", "M", "DETECT", "FE"]
J63 = ["24V_SYS", "24V_SYS", "M", "M"]


def num(L, keep=None):
    return {f"#{i + 1}": (x if keep is None or x in keep else None) for i, x in enumerate(L)}


def board_a(name, code, sheets, sys24, holes):
    used = set().union(*(S[x].nets() for x in sheets)) | {"BOARD_ID", "CAN1_TX", "CAN1_RX"}
    s = sheet(name, f"Connectors of board A, LC-{code}", "J60 / J61: one pin map for all boards (tools/lcplc/kicad/sheets.py). Pins that this variant does not use are marked no-connect.")
    s.block("To the CPU board")
    s.ic("J60", "B2B_A", num(J60, used))
    s.ic("J61", "B2B_A", num(J61, used))
    s.block("To board C (LC-BUS)", "J62 signals; J63 24V_SYS" + ("" if sys24 else ": not fitted on this board, modules need an LC-PS (DP-01)") + ".")
    s.ic("J62", "IDC10", num(J62))
    if sys24:
        s.ic("J63", "MICROFIT4", num(J63))
    s.chain("+3V3", ("R43", "1k"), "DETECT")
    s.block("Variant, earth bond, enable", "BOARD_ID: 10k pull-up on board B. Internal ground to earth: 1M and 4.7 nF 2 kV. OUT_EN open = off.")
    s.chain("BOARD_ID", ("R40", SV.fmt(SV.ID["LC-" + code])), "M")
    s.chain("M", ("R41", "1M"), "FE")
    s.chain("M", ("C41", "4.7n 2kV"), "FE")
    s.chain("OUT_EN", ("R42", "100k"), "M")
    s.block("Test points and board features")
    s.tp(("TP13", "OUT_EN"), ("TP14", "BOARD_ID"), ("TP15", "CAN1_TX"), ("TP16", "CAN1_RX"), ("TP17", "M"), ("TP18", "M"))
    s.mech(6, holes)
    missing = {x for x in used & B2B if x not in set(J60 + J61)}
    assert not missing, missing


BA = {
    "A-C24R": ["ac_c24r", "efuse_u1_r", "rails", "relay_supply", "di_c24", "relays_c24", "analog", "ports"],
    "A-C24T": ["dc_in", "efuse_u1_t", "efuse_u2_t", "rails", "di_c24", "out_fast", "hs_c24t", "analog", "ports"],
    "A-C60R": ["ac_c60r", "efuse_u1_r", "efuse_u2_c60r", "rails", "relay_supply", "di_c60", "relays_c60", "analog", "ports"],
    "A-C60T": ["dc_in", "efuse_u1_t", "efuse_u2_t", "rails", "di_c60", "out_fast", "hs_c60t", "analog", "ports"],
}
for p, holes in (("A-C24R", 5), ("A-C24T", 5), ("A-C60R", 5), ("A-C60T", 6)):
    nm = "conn_" + p[2:].lower()
    board_a(nm, p[2:], BA[p], p != "A-C24R", holes)
    BA[p].append(nm)

# =============================================================================== board B: CPU
PLAN = {row[2].split("-")[0].split("(")[0]: row[0] for row in PP.solve("ALL", "ZI")["plan"]}
IO = [x[1] for u in (LIB.P["STM32H563ZIT6"]["pins"]) for half in u.split("|") for x in [t.split() for t in half.split(";")] if x[1][0] == "P" and x[1][1] in "ABCDEFGH"]
s = sheet("cpu", "Processor STM32H563ZIT6: pins, supply, clocks, reset", "Pin assignment from calc/pinplan.py, the same source as LC-C24.ioc and LC-C60.ioc; compared by tools/lcplc/kicad/build.py.",
          "Supply after ST AN5711 and the STM32H563 data sheet: 100 nF per VDD pin, 2 x 2.2 uF on VCAP, separate VDDA filter. VREF+ 3.0 V from U19, because VREFBUF ends at 2.5 V (READ).")
s.block("U10")
s.ic("U10", "STM32H563ZIT6", dict({x: PLAN.get(x) for x in IO}, VBAT="VBAT", VDDA="VDDA", **{"VREF+": "VREF+"}, VDDUSB="+3V3", VDDIO2="+3V3", VDD="+3V3", VSS="M", VSSA="M", NRST="NRST", BOOT0="BOOT0", **{"#70": "VCAP1", "#142": "VCAP2"}))
s.block("Supply")
s.bank("+3V3", "M", *[(f"C{100 + i}", "100n 50V") for i in range(13)], ("C113", "10u 25V"), ("C114", "10u 25V"))
s.chain("VCAP1", ("C115", "2.2u 25V"), "M")
s.chain("VCAP2", ("C116", "2.2u 25V"), "M")
s.chain("+3V3", ("FB10", "FB 600R"), "VDDA")
s.bank("VDDA", "M", ("C117", "1u 25V"), ("C118", "100n 50V"))
s.ic("U19", "REF3030", {"IN": "+3V3", "GND": "M", "OUT": "VREF+"})
s.bank("VREF+", "M", ("C119", "1u 25V"), ("C120", "100n 50V"))
s.block("Clocks", "Y1: 25 MHz HSE. Y2: 32.768 kHz LSE for the clock. Load capacitors: calc/schematic_values.py, to be trimmed in EVT.")
s.chain("HSE_IN", ("Y1", "25MHz CL10"), "HSE_XO", ("R100", "0R"), "HSE_OUT")
s.chain("HSE_IN", ("C121", "12p 50V"), "M")
s.chain("HSE_XO", ("C122", "12p 50V"), "M")
s.chain("LSE_IN", ("Y2", "32.768kHz CL7"), "LSE_OUT")
s.chain("LSE_IN", ("C123", "10p 50V"), "M")
s.chain("LSE_OUT", ("C124", "10p 50V"), "M")
s.block("Reset, boot, debug", "BOOT0 low: start from flash. J50: pads for a Tag-Connect cable, closed by the label on sold units. SWO is not available (PB3 is input I0.3).")
s.chain("PG_3V3", ("R101", "100R"), "NRST", ("C125", "100n 50V"), "M")
s.chain("BOOT0", ("R102", "10k"), "M")
s.ic("J50", "TC2030", {"VCC": "+3V3", "SWDIO": "SWDIO", "nRST": "NRST", "SWCLK": "SWCLK", "GND": "M", "SWO": None})
s.block("Clock backup", "C10 feeds VBAT. Part still open (target 7 days). Option board OB-BAT feeds VBAT through D11.")
s.chain("+3V3", ("D10", "BAT54H"), "VB_C", ("R10", "1k"), "VBAT", ("C10", "RTC backup 3.3V", "CP"), "M")
s.chain("OB_VBAT", ("D11", "BAT54H"), "VBAT")
s.bank("VBAT", "M", ("C126", "100n 50V"))
s.block("Board identification and fault inputs")
s.chain("+3V3", ("R103", F("ID_PU")), "BOARD_ID", ("C127", "10n 50V"), "M")
s.chain("U1_FLT", ("R104", "100k"), "M")
s.chain("U2_FLT", ("R105", "100k"), "+3V3")
s.chain("U2_IMON", ("R106", "1M"), "M")
s.chain("U56_FLT", ("R107", "100k"), "+3V3")
s.chain("DRV_FLT_N", ("R108", "100k"), "+3V3")
s.chain("EXP_INT_N", ("R109", "100k"), "+3V3")
s.block("Test points")
s.tp(*[(f"TP{60 + i}", x) for i, x in enumerate(("+3V3", "+5V", "M", "VDDA", "VREF+", "VBAT", "NRST", "SWDIO", "SWCLK", "BOOT0", "OB_UART_TX", "OB_UART_RX", "CAN2_TX", "CAN2_RX", "+1V8", "FE"))])

s = sheet("memory", "Memories, secure element, USB-C, microSD, RUN / STOP switch")
s.block("U11: QSPI flash 16 MB")
s.ic("U11", "W25Q128JV", {"~{CS}": "QSPI_NCS", "CLK": "QSPI_CLK", "DI/IO0": "QSPI_IO0", "DO/IO1": "QSPI_IO1", "~{WP}/IO2": "QSPI_IO2", "~{HOLD}/IO3": "QSPI_IO3", "VCC": "+3V3", "GND": "M"})
s.chain("+3V3", ("R110", "10k"), "QSPI_NCS")
s.bank("+3V3", "M", ("C130", "100n 50V"))
s.block("U12: FRAM 32 KB")
s.ic("U12", "FM25V02A", {"~{CS}": "FRAM_CS", "SCK": "SPI1_SCK", "SI": "SPI1_MOSI", "SO": "SPI1_MISO", "~{WP}": "+3V3", "~{HOLD}": "+3V3", "VDD": "+3V3", "VSS": "M"})
s.chain("+3V3", ("R111", "10k"), "FRAM_CS")
s.bank("+3V3", "M", ("C131", "100n 50V"))
s.block("U13: secure element; I2C1 pull-ups for all boards")
s.ic("U13", "ATECC608C", {"SCL": "I2C1_SCL", "SDA": "I2C1_SDA", "VCC": "+3V3", "GND": "M", "NC": None})
s.chain("+3V3", ("R112", "2.2k"), "I2C1_SCL")
s.chain("+3V3", ("R113", "2.2k"), "I2C1_SDA")
s.bank("+3V3", "M", ("C132", "100n 50V"))
s.block("X50: USB-C service port", "Device only: 5.1k on CC1 and CC2. VBUS is only detected, it does not supply the controller.")
s.ic("X50", "USB4235", {"VBUS": "VBUS", "CC1": "CC1", "CC2": "CC2", "D+": "USB_DP", "D-": "USB_DM", "SBU1": None, "SBU2": None, "GND": "M", "SHIELD": "FE"})
s.ic("U18", "TPD2E2U06", {"IO1": "USB_DP", "IO2": "USB_DM", "GND": "M", "NC": None})
s.chain("CC1", ("R114", "5.1k"), "M")
s.chain("CC2", ("R115", "5.1k"), "M")
s.chain("VBUS", ("R116", F("VBUS_T")), "USB_VBUS_DET", ("R117", F("VBUS_B")), "M")
s.chain("VBUS", ("C133", "1u 25V"), "M")
s.block("X51: microSD", "47k pull-ups on CMD and data. Card detect closes to M when a card is inserted (check with the socket drawing).")
s.ic("X51", "DM3AT", {"DAT2": "SD_D2", "DAT3": "SD_D3", "CMD": "SD_CMD", "CLK": "SD_CLK", "DAT0": "SD_D0", "DAT1": "SD_D1", "VDD": "+3V3", "VSS": "M", "DET_A": "SD_CD", "DET_B": "M", "SHIELD": "M"})
s.chain("SD_CK", ("R118", "22R"), "SD_CLK")
for i, x in enumerate(("SD_CMD", "SD_D0", "SD_D1", "SD_D2", "SD_D3", "SD_CD")):
    s.chain("+3V3", (f"R{120 + i}", "47k"), x)
s.bank("+3V3", "M", ("C134", "10u 25V"), ("C135", "100n 50V"))
s.block("S1: RUN / STOP", "RUN = closed to M. STOP or a broken contact reads high = STOP.")
s.ic("S1", "JS102011", {"COM": "M", "A": "S1_RUN", "B": None})
s.chain("+3V3", ("R126", "10k"), "RUN_STOP", ("R127", "1k"), "S1_RUN")
s.chain("RUN_STOP", ("C136", "100n 50V"), "M")

s = sheet("safety_off", "Window watchdog and output enable OUT_EN", "OUT_EN = watchdog good AND RUN_OK AND supply good. Low switches all outputs off in hardware. Not a safety function.")
s.block("U14: TPS3430", "TI SBVS366A: CWD open, SET0 = SET1 = 0: window 25.9 to 46.8 ms. CRST open: 200 ms low after a fault.")
s.ic("U14", "TPS3430", {"VDD1": "+3V3", "VDD2": "+3V3", "WDI": "WDI", "SET0": "M", "SET1": "M", "CWD": None, "CRST": None, "~{WDO}": "WDO_N", "GND": "M", "NC": None})
s.chain("+3V3", ("R130", "10k"), "WDO_N")
s.chain("WDI", ("R131", "100k"), "M")
s.bank("+3V3", "M", ("C140", "100n 50V"), ("C141", "100n 50V"))
s.block("U15: AND gate")
s.ic("U15", "74LVC1G11", {"A": "WDO_N", "B": "RUN_OK", "C": "PFAIL_N", "VCC": "+3V3", "Y": "OUT_EN", "GND": "M"})
s.chain("RUN_OK", ("R132", "10k"), "M")
s.chain("OUT_EN", ("R133", "10k"), "M")
s.tp(("TP76", "OUT_EN"), ("TP77", "WDO_N"), ("TP78", "PFAIL_N"), ("TP79", "RUN_OK"))

s = sheet("ethernet", "Ethernet switch KSZ8863RLLI with two RJ45", "Circuit after the Microchip KSZ8863RLL hardware design checklist DS00003048B: 49.9R terminations, centre taps on 3.3 V, 22R series resistors.",
          "Clock mode 5: 25 MHz crystal, 50 MHz out on REFCLKO_3, loop inside the chip (firmware sets register 198 bit 3). R212 gives mode 3 if needed.",
          "75R and 1 nF 2 kV cable terminations are inside X1 and X2 (READ, Taoglas); pin 8 and the shield go to FE.")
s.block("U20")
s.ic("U20", "KSZ8863RLL", {"SMTXEN3": "K_TXEN", "SMTXD30": "K_TXD0", "SMTXD31": "K_TXD1", "SMTXD32": None, "SMTXD33/EN_REFCLKO_3": None, "SMTXER3": "K_TXER", "SMRXDV3": "K_RXDV", "SMRXD30": "K_RXD0", "SMRXD31": "K_RXD1", "SMRXD32": None,
                           "SMRXD33/REFCLKO_3": "K_CLKO", "SMTXC3/REFCLKI_3": "K_CLKI", "SMRXC3": None, "SCOL3": None, "SCRS3": None, "SCL_MDC": "ETH_MDC", "SDA_MDIO": "ETH_MDIO", "SPIQ": None, "SPISN": "K_SPISN", "INTRN": None,
                           "RSTN": "ETH_RST_N", "X1": "K_X1", "X2": "K_X2", "TXP1": "TXP1", "TXM1": "TXM1", "RXP1": "RXP1", "RXM1": "RXM1", "TXP2": "TXP2", "TXM2": "TXM2", "RXP2": "RXP2", "RXM2": "RXM2",
                           "P1LED0": "P1LED0", "P1LED1": "P1LED1", "P2LED0": "P2LED0", "P2LED1": "P2LED1", "FXSD1": "K_FXSD", "ISET": "K_ISET", "VDDA_3.3": "+3V3A", "VDDIO": "+3V3", "VDDCO": "+1V8", "VDDC": "+1V8", "VDDA_1.8": "K_1V8A", "AGND": "M", "GND": "M"})
s.chain("K_ISET", ("R200", "11.8k"), "M")
s.chain("K_FXSD", ("R201", "1k"), "M")
s.block("RMII", "22R at the driving end of each line (start value, checklist table 6-8).")
for r, a, b in ((202, "ETH_TX_EN", "K_TXEN"), (203, "ETH_TXD0", "K_TXD0"), (204, "ETH_TXD1", "K_TXD1"), (205, "K_RXDV", "ETH_CRS_DV"), (206, "K_RXD0", "ETH_RXD0"), (207, "K_RXD1", "ETH_RXD1"), (208, "K_CLKO", "ETH_REF_CLK")):
    s.chain(a, (f"R{r}", "22R"), b)
s.chain("K_CLKO", ("R212", "22R", "DNP"), "K_CLKI")
s.block("Straps and pull-ups", "Port 1 and 2: auto-negotiation, full duplex fallback. P2LED1 = P2LED0 = 1: SMI / MIIM register access. Reset stays low until the processor releases it.")
for r, a, v, b in ((210, "K_RXDV", "4.7k", "+3V3"), (211, "K_RXD1", "4.7k", "+3V3"), (213, "K_CLKO", "4.7k", "+3V3"), (214, "K_RXD0", "1k", "M"), (215, "K_TXER", "1k", "M"), (216, "ETH_MDIO", "4.7k", "+3V3"), (217, "K_SPISN", "4.7k", "+3V3"),
                   (218, "P1LED0", "4.7k", "+3V3"), (219, "P1LED1", "4.7k", "+3V3"), (220, "P2LED0", "4.7k", "+3V3"), (221, "P2LED1", "4.7k", "+3V3"), (222, "ETH_RST_N", "10k", "M")):
    s.chain(a, (f"R{r}", v), b)
s.block("Clock 25 MHz")
s.chain("K_X1", ("Y20", "25MHz CL10"), "K_X2")
s.chain("K_X1", ("C200", "12p 50V"), "M")
s.chain("K_X2", ("C201", "12p 50V"), "M")
s.block("Supply", "VDDCO is the chip's own 1.8 V regulator: it feeds VDDC and, through FB21, VDDA_1.8.")
s.chain("+3V3", ("FB20", "FB 600R"), "+3V3A")
s.chain("+1V8", ("FB21", "FB 600R"), "K_1V8A")
s.bank("+3V3", "M", ("C202", "22u 16V"), ("C203", "100n 50V"), ("C204", "100n 50V"))
s.bank("+3V3A", "M", ("C205", "22u 16V"), ("C206", "100n 50V"))
s.bank("+1V8", "M", ("C207", "22u 16V"), ("C208", "100n 50V"), ("C209", "100n 50V"))
s.bank("K_1V8A", "M", ("C210", "22u 16V"), ("C211", "100n 50V"))
for k in (1, 2):
    b = 220 + 10 * k
    s.block(f"Port {k}", "Green: link and activity. Yellow: 100 Mbit/s.")
    s.ic(f"X{k}", "TMJD4012BENL", {"TD+": f"TXP{k}", "TD-": f"TXM{k}", "RD+": f"RXP{k}", "RD-": f"RXM{k}", "TCT": "+3V3A", "RCT": "+3V3A", "YEL_A": "+3V3", "YEL_K": f"X{k}_Y", "GRN_A": "+3V3", "GRN_K": f"X{k}_G", "CHGND": "FE", "SHIELD": "FE"})
    s.chain(f"TXP{k}", (f"R{b}", "49.9R"), f"TXT{k}", (f"R{b + 1}", "49.9R"), f"TXM{k}")
    s.chain(f"TXT{k}", (f"C{b}", "100n 50V"), "M")
    s.chain(f"RXP{k}", (f"R{b + 2}", "49.9R"), f"RXT{k}", (f"R{b + 3}", "49.9R"), f"RXM{k}")
    s.chain(f"RXT{k}", (f"C{b + 1}", "100n 50V"), "M")
    s.chain(f"X{k}_G", (f"R{b + 4}", "330R"), f"P{k}LED0")
    s.chain(f"X{k}_Y", (f"R{b + 5}", "330R"), f"P{k}LED1")
    s.bank("+3V3A", "M", (f"C{b + 2}", "10u 25V"), (f"C{b + 3}", "100n 50V"))

LIB.conn("OPT20", "; ".join(f"{i} P{i} p" for i in range(1, 20, 2)) + " | " + "; ".join(f"{i} P{i} p" for i in range(2, 21, 2)), "Samtec", "FTSH-110-01-L-DV-K", "Connector_PinHeader_1.27mm:PinHeader_2x10_P1.27mm_Vertical_SMD", ev="EXTRACT (catalogue data); keyed", desc="Option slot")
s = sheet("slot_b2b", "Option slot X30 and board-to-board connectors of the CPU board", "J60 / J61: the same table as on board A (tools/lcplc/kicad/sheets.py).")
s.block("Board A")
s.ic("J60", "B2B_B", num(J60))
s.ic("J61", "B2B_B", num(J61))
s.bank("+3V3", "M", ("C150", "22u 16V"), ("C151", "100n 50V"))
s.bank("+5V", "M", ("C152", "22u 16V"), ("C153", "100n 50V"))
s.block("X30: option slot", "3V3 up to 0.2 A, 5 V up to 0.15 A. Pin 12 takes the battery of option board OB-BAT (missing in P2).")
X30 = ["+3V3", "+5V", "M", "M", "SPI4_SCK", "SPI4_MISO", "SPI4_MOSI", "OB_CS", "OB_UART_TX", "OB_UART_RX", "OB_UART_DE", "OB_VBAT", "I2C1_SCL", "I2C1_SDA", "CAN2_TX", "CAN2_RX", "OB_IRQ", "OB_GPIO", "OB_OUT_EN", "OB_NRST"]
s.ic("X30", "OPT20", num(X30))
s.chain("OUT_EN", ("R140", "100R"), "OB_OUT_EN")
s.chain("+3V3", ("R141", "10k"), "OB_CS")
s.chain("+3V3", ("R142", "10k"), "OB_IRQ")
s.chain("OB_NRST", ("R143", "10k"), "M")
s.bank("+3V3", "M", ("C154", "10u 25V"))
s.bank("+5V", "M", ("C155", "10u 25V"))

LIB.conn("LED_BI", "2 K_G p; 1 A_G p | 4 K_R p; 3 A_R p", "Kingbright", "APHB1608CGKSEKC", "LC_PLC:LED_Kingbright_APHB1608", ds="https://wmsc.lcsc.com/wmsc/upload/file/pdf/v2/lcsc/2404171109_Kingbright-APHB1608CGKSEKC_C5201721.pdf", ev="READ rev V.5A p.1-2 (second colour is orange, 605 nm), RE-10", desc="BUS LED, two colours", prefix="LED")


def leds(name, title, drv, di, dq, holes):
    """Channel order: status 7, inputs, outputs, AI fault. LED designators follow the light pipes (BUS is one part)."""
    s = sheet(name, title, "TLC5925 after TI SLVS765B. LEDs on +5V; R-EXT 7.15k gives 3 mA. OE pull-up inside: LEDs stay dark until the processor runs.", "The two OE groups run in antiphase (calc/led.py).")
    ch = [("RUN", "LED green"), ("STOP", "LED yellow"), ("ERROR", "LED red"), ("MAINT", "LED yellow"), ("SHOW", "LED blue"), ("BUS_G", None), ("BUS_R", None)]
    ch += [(x, "LED green") for x in di] + [(x, "LED yellow") for x in dq] + [("AI_FAULT", "LED red")]
    assert len(ch) == SV.LD.CH["C24" if "c24" in name else "C60"], len(ch)
    s.block("Drivers")
    for j, u in enumerate(drv):
        part = ch[16 * j:16 * j + 16]
        s.ic(u, "TLC5925", dict({f"OUT{i}": ("L_" + part[i][0] if i < len(part) else None) for i in range(16)}, CLK="SPI4_SCK", VDD="+3V3", GND="M", SDI="SPI4_MOSI" if j == 0 else f"LD{j}", SDO=f"LD{j + 1}" if j < len(drv) - 1 else None,
                                **{"LE(ED1)": "LED_LE", "~{OE}(ED2)": "LED_OE_" + "AB"[j % 2], "R-EXT": f"{u}_RX"}))
        s.chain(f"{u}_RX", (f"R{900 + j}", "7.15k"), "M")
    s.bank("+3V3", "M", *[(f"C{900 + j}", "100n 50V") for j in range(len(drv))])
    s.bank("+5V", "M", ("C910", "10u 25V"), ("C911", "10u 25V"))
    s.block("LEDs")
    k = 0
    for x, col in ch:
        if x == "BUS_R":
            continue
        k += 1
        if x == "BUS_G":
            s.ic(f"LED{k}", "LED_BI", {"K_G": "L_BUS_G", "A_G": "+5V", "K_R": "L_BUS_R", "A_R": "+5V"}, value="green / orange")
        else:
            s.chain("+5V", (f"LED{k}", col), "L_" + x)
    s.block("Board features")
    s.mech(6, holes)


leds("leds_c24", "Status and I/O LEDs of board B, 31 positions (LC-C24)", ["U16", "U17"], [c for c, _ in groups(X11)], [x for x in X13R if x.startswith("Q")], 4)
leds("leds_c60", "Status and I/O LEDs of board B60, 67 positions (LC-C60)", ["U16", "U17", "U86", "U87", "U88"], [c for c, _ in ch60], qs, 4)

# =============================================================================== board C
s = sheet("lcbus", "Board C: LC-BUS header and CAN FD transceiver", "First participant of the bus: fixed 120R split termination, DETECT high. J63 is not fitted with an LC-C24R (no 24V_SYS, DP-01).")
s.block("Cables from board A")
s.ic("J62", "IDC10", num(J62))
s.ic("J63", "MICROFIT4", num(J63))
s.block("U70: TCAN1462-Q1", "VIO 3.3 V, VCC 5 V, STB low = normal mode (TI data sheet).")
s.ic("U70", "TCAN1462", {"TXD": "CAN1_TX", "RXD": "CAN1_RX", "STB": "M", "VIO": "+3V3", "VCC": "+5V", "GND": "M", "CANH": "CANH", "CANL": "CANL"})
s.bank("+3V3", "M", ("C700", "100n 50V"))
s.bank("+5V", "M", ("C701", "100n 50V"), ("C702", "10u 25V"))
s.chain("CANH", ("R700", "60.4R"), "CAN_T", ("R701", "60.4R"), "CANL")
s.chain("CAN_T", ("C703", "4.7n 100V"), "M")
s.ic("D700", "NUP2105L", {"IO1": "CANH", "IO2": "CANL", "GND": "M"})
LIB.conn("LCBUS12", "; ".join(f"{p[0]} {p[1]}{'_%d' % p[0] if p[0] < 5 else ''} p" for p in C24.F.BACKPLANE["pins"][::2]) + " | " + "; ".join(f"{p[0]} {p[1]}{'_%d' % p[0] if p[0] < 5 else ''} p" for p in C24.F.BACKPLANE["pins"][1::2]),
         "Samtec", "TSW-106-08-L-D-RA", "Connector_PinHeader_2.54mm:PinHeader_2x06_P2.54mm_Horizontal", ev="EXTRACT (catalogue data); must mate with the bus connector of the modules, which has no part number yet", desc="LC-BUS", prefix="J")
s.block("J40: LC-BUS, right wall")
s.ic("J40", "LCBUS12", num(["24V_SYS", "24V_SYS", "M", "M", "CANH", "CANL", None, None, "BUS_OUT_EN", "BUS_DETECT", "FE", None]))
s.chain("OUT_EN", ("R702", "100R"), "BUS_OUT_EN")
s.chain("DETECT", ("R703", "100R"), "BUS_DETECT")
s.bank("24V_SYS", "M", ("C704", "1u 100V"))
s.block("Test points and board features")
s.tp(*[(f"TP{1 + i}", x) for i, x in enumerate(("24V_SYS", "+3V3", "+5V", "M", "OUT_EN", "CAN1_TX", "CAN1_RX", "CANH", "CANL", "FE"))])
s.mech(3, 2)

for _c in ("IDC10", "MICROFIT4", "OPT20", "LCBUS12"):
    assert LIB.P[_c]["mpn"]
for _s in S.values():
    for _p in _s.parts:
        if _p.kind == "IC" and _p.value in ("IDC10", "MICROFIT4", "OPT20", "LCBUS12"):
            _p.value = _p.f["mpn"]

CPU = ["cpu", "memory", "safety_off", "ethernet", "slot_b2b"]
PROJECTS = {
    "A-C24R": ("Board A of the LC-C24R: mains supply, relay outputs", BA["A-C24R"], "LC-C24R-A  REV P2  PROTOTYPE"),
    "A-C24T": ("Board A of the LC-C24T: 24 V DC supply, transistor outputs", BA["A-C24T"], "LC-C24T-A  REV P2  PROTOTYPE"),
    "B-C24": ("Board B of the LC-C24: processor, Ethernet, LEDs", CPU + ["leds_c24"], "LC-C24-B  REV P2  PROTOTYPE"),
    "C-LCBUS": ("Board C: LC-BUS, all variants", ["lcbus"], "LC-BUS-C  REV P2  PROTOTYPE"),
    "A-C60R": ("Board A of the LC-C60R: mains supply, relay outputs", BA["A-C60R"], "LC-C60R-A  REV P2  PROTOTYPE"),
    "A-C60T": ("Board A of the LC-C60T: 24 V DC supply, transistor outputs", BA["A-C60T"], "LC-C60T-A  REV P2  PROTOTYPE"),
    "B60": ("Board B60 of the LC-C60: processor, Ethernet, LEDs", CPU + ["leds_c60"], "LC-C60-B  REV P2  PROTOTYPE"),
}
SOURCES = {  # where a rail is fed when no IC pin of type "power output" drives it
    "+24V_INT": "C24T, C60T: X10 through F2 and Q3. C24R, C60R: PS1", "M": "Internal ground, returns to PS1 or X10", "M_F": "Field ground, terminal X13 M", "FE": "Earth terminal X10 PE / FE",
    "VHOLD": "+24V_INT through D3; C11 through D4", "+3V3": "U5 through L1 (board B and C: connector)", "+5V": "U6 through L2 (board B and C: connector)", "24V_RLY": "+24V_INT through Q1",
    "3V3_F": "Field buck through L50", "1L+": "Terminal X13", "2L+": "Terminal X13", "3L+": "Terminal X15", "VBAT": "D10, C10 or the option board", "+3V3A": "+3V3 through FB20", "24V_SYS": "J63, from U2 on board A",
    "VDDA": "+3V3 through FB10", "K_1V8A": "+1V8 through FB21", "VF": "1L+ ... through D95 ...", "U60_VDD": "+5V through FB60", "U61_VDD": "+5V through FB63", "U60_VI": "U60 VISOOUT through FB61", "U61_VI": "U61 VISOOUT through FB64",
}
