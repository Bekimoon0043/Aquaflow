"""LC-C60 compact controller: single source of truth (36 DI / 24 DQ class).

Class: compact DIN-rail PLC with on-board I/O, the same class as the Siemens S7-200 SMART CPU SR60 / ST60
(benchmark RE-07, RE-09 and the owner's photos of an SR60, 6ES7 288-1SR60-0AA1, FS 02). The big brother of the
LC-C24 (LCP-DP-002): same CPU circuit, same ports, same LC-BUS, same runtime and AquaFlow link; more I/O.
Programmed from AquaFlow (LC Studio), extendable with the LC-PLC modules of LCP-DP-001.

Everything here is PROPOSED (rev P1). Labels: READ / EXTRACT (RE-07, RE-08, RE-09), PHOTO (read from the
owner's photos of the SR60 label and terminals), CALC, ASSUMPTION, TBD. Units: mm, V, A, W.
"""
import compact as C24

REV = "P1"
DATE = "2026-12-16"
DOC_ID = "LCP-DP-003"
PRODUCT = "LC-C60"

VARIANTS = [
    {"code": "LC-C60R", "name": "Compact CPU, 100-240 V AC supply, 36 DI 24 V DC, 24 relay outputs 2 A, 2 AI",
     "supply": "100-240 V AC (85-264 V), 47-63 Hz", "dq": "24 x relay, 2 A, 250 V AC / 30 V DC, 6 groups of 4 (1L-6L)",
     "sensor": "24 V DC 0.4 A sensor supply out", "benchmark": "Siemens CPU SR60 (36 DI, 24 relay DQ, AC supply)", "board": "IO-R"},
    {"code": "LC-C60T", "name": "Compact CPU, 24 V DC supply, 36 DI 24 V DC, 24 transistor outputs, 2 AI",
     "supply": "24 V DC (19.2-28.8 V)", "dq": "4 x fast 0.5 A push-pull (100 kHz pulse / PWM) + 20 x 0.5 A high-side with diagnostics, 3 groups of 8",
     "sensor": "24 V DC 0.4 A sensor supply out (from the supply, eFuse)", "benchmark": "Siemens CPU ST60 (36 DI, 24 transistor DQ, DC supply)", "board": "IO-T"},
]

HOUSING = {
    "width": 175.0,   # = 5 x 35 mm module pitch; same width as the SR60 (RE-07)
    "height": 125.0,  # same as LC-C24 and the LC-PLC modules
    "depth": 95.0,
    "material": C24.HOUSING["material"],
    "why_plastic": "",   # filled below from the CALC loss
    "rail": C24.HOUSING["rail"],
    "ip": "IP20",
    "mounting": "DIN rail TS35 or two pairs of screw lugs (M4) for panel mounting; horizontal or vertical",
    "ambient": "-20 to +60 degC horizontal, -20 to +50 degC vertical (target; ASSUMPTION until thermal test)",
    "altitude": C24.HOUSING["altitude"],
}

BOARDS = {
    "A": {"name": "IO / power board", "size": (171.0, 121.0), "layers": 4,
          "content": "Supply, 36 inputs, 24 outputs, analog inputs, RS-485 / DMX ports, I/O LED drivers, terminal headers on the top and bottom edges"},
    "B": {"name": "CPU board B60", "size": (171.0, 66.0), "layers": 6,
          "content": "Same CPU circuit as LC-C24 board B (CSC-04, CSC-05); wider outline with 66 LEDs, 5 x TLC5925, light-pipe positions"},
    "C": {"name": "Bus board (same as LC-C24)", "size": (22.0, 34.0), "layers": 2,
          "content": "LC-BUS 2 x 6 header on the right wall, CAN FD transceiver, OUT_EN and 24V_SYS feed; identical part number to LC-C24"},
}

DI = [f"I{b}.{i}" for b in range(4) for i in range(8)] + [f"I4.{i}" for i in range(4)]   # 36 inputs I0.0-I4.3
DQ = [f"Q{b}.{i}" for b in range(3) for i in range(8)]                                    # 24 outputs Q0.0-Q2.7

TERMINALS = {   # widths checked in c60_layout.py: board A 171 mm
    "X10": {"pitch": 5.08, "levels": 1, "row": "top", "use": "Supply", "R": ["L1", "N", "PE"], "T": ["L+ 24V", "M", "FE"]},
    "X11": {"pitch": 3.5, "levels": 2, "row": "top", "use": "Digital inputs groups 1-2 (2 levels x 9)",
            "R": ["1M"] + DI[0:8] + ["2M"] + DI[8:16]},
    "X14": {"pitch": 3.5, "levels": 2, "row": "top", "use": "Digital inputs groups 3-5 (2 levels x 12; last pole FE)",
            "R": ["3M"] + DI[16:24] + ["4M"] + DI[24:32] + ["5M"] + DI[32:36] + ["FE"]},
    "X12": {"pitch": 3.5, "levels": 1, "row": "top", "use": "24 V sensor supply out + analog inputs", "R": ["L+", "M", "AI0", "AI1", "AIM", "FE"]},
    "X20": {"pitch": 3.5, "levels": 1, "row": "top", "use": "RS-485, isolated (upper level of a 2-level plug with X21)", "R": ["D+", "D-", "ISO GND", "SH"]},
    "X21": {"pitch": 3.5, "levels": 1, "row": "top", "use": "DMX512 / RDM, isolated (lower level, same plug body as X20)", "R": ["DMX+", "DMX-", "ISO GND", "SH"]},
    "X13": {"pitch": 5.08, "levels": 1, "row": "bottom", "use": "Outputs Q0.0-Q1.3",
            "R": ["1L"] + DQ[0:4] + ["2L"] + DQ[4:8] + ["3L"] + DQ[8:12],
            "T": ["1L+"] + DQ[0:8] + ["2L+"] + DQ[8:12] + ["M"]},
    "X15": {"pitch": 5.08, "levels": 1, "row": "bottom", "use": "Outputs Q1.4-Q2.7",
            "R": ["4L"] + DQ[12:16] + ["5L"] + DQ[16:20] + ["6L"] + DQ[20:24],
            "T": DQ[12:16] + ["3L+"] + DQ[16:24] + ["M", "M"]},
}

FRONT = [(k, v.replace("RUN, STOP, ERROR, MAINT, SHOW, BUS + one per DI / DQ + AI fault",
                       "RUN, STOP, ERROR, MAINT, SHOW, BUS + 36 DI + 24 DQ + AI fault (66 LEDs)")) for k, v in C24.FRONT]

SPEC = []
for k, v in C24.SPEC:
    if k == "Digital inputs":
        v = ("36 x 24 V DC, IEC 61131-2 type 1/3, sink or source per group. Groups: 1M I0.0-I0.7 (I0.0-I0.5 fast), 2M I1.0-I1.7, "
             "3M I2.0-I2.7, 4M I3.0-I3.7, 5M I4.0-I4.3; each group isolated (18 x ISO1212, 2 channels with separate field grounds, no field supply, RE-09); input current limited to about 2.3 mA (type 3). Filter 0.2-12.8 ms per input")
    elif k == "Outputs C24R":
        k, v = "Outputs C60R", "24 relays 2 A, 250 V AC / 30 V DC, 8 A per common, 6 groups of 4 (1L-6L); 1 Hz at rated load; reinforced coil-contact"
    elif k == "Outputs C24T":
        k, v = "Outputs C60T", ("Q0.0-Q0.3: 0.5 A push-pull, 100 kHz pulse train / PWM (4 axes); Q0.4-Q2.7: 20 x 0.5 A high-side, short-circuit proof, "
                                "diagnostics; 3 groups of 8 (1L+, 2L+, 3L+), 4 A per group")
    elif k == "Expansion":
        v = "LC-BUS (CAN FD) on the right side: up to 8 LC-PLC modules of LCP-DP-001; more with LC-PS (24V_SYS budget CALC in section 8)"
    SPEC.append((k, v))

IO_MAP = [
    ("CMD", "Arm / disarm / show start / stop / scene number", "-", "40001-40004 (write)", "-"),
    ("HEARTBEAT", "+1 every 100 ms", "Input register 30010", "40010", "DB1.DBW0 in the S7 profile"),
    ("STATUS", "RUN, armed, fault bits, OUT_EN state", "Input register 30011", "40011", "-"),
    ("I0.0-I4.3", "Digital inputs: 40012 bit 0-15 = I0.0-I1.7, 40016 bit 0-15 = I2.0-I3.7, 40017 bit 0-3 = I4.0-I4.3", "Discrete inputs 10001-10036",
     "40012, 40016, 40017 (bit images)", "%IX0.0-%IX4.3"),
    ("Q0.0-Q2.7", "Digital outputs: 40013 bit 0-15 = Q0.0-Q1.7, 40018 bit 0-7 = Q2.0-Q2.7; written only when armed", "Coils 00001-00024",
     "40013, 40018 (bit images, write)", "%QX0.0-%QX2.7"),
    ("AI0, AI1", "Analog inputs, 0-27648 = 0-100 % (AquaFlow S7 contract scale)", "Input registers 30001-30002", "40014-40015", "%IW0, %IW2"),
    ("Expansion", "Module images in slot order (slot 1 = first module right of the CPU)", "From 30101 / 40101, 100 registers per slot", "40101 + 100 x (slot - 1)", "%IX/%QX by slot"),
]

POWER = {
    "cpu_board": 2.6,      # as LC-C24 board B + 3 more LED drivers (CALC)
    "io_logic": 2.0,       # 36 isolators, drivers, analog front end
    "ports": 0.8,
    "relay_coils": 24 * 0.17,   # Finder 34.51 24 V coil about 170 mW (RE-08)
    "sensor_out": 24 * 0.4,
    "bus_budget_R": 0.5 * 24,   # 24V_SYS to the expansion modules, C60R
    "bus_budget_T": 2.0 * 24,   # C60T: from the customer's 24 V supply through eFuse U2
    "psu": "IRM-60-24",         # RE-09: same 87 x 52 mm case as IRM-45, $1 more, 45 W at 60 degC instead of 34 W
    "psu_rating": 60.0,
    "psu_size": (87.0, 52.0, 29.5),   # READ, MEAN WELL IRM-60 spec sheet (RE-09)
    "psu_60C": 45.0,            # READ: 75 % at 60 degC, 50 % at 70 degC (RE-09)
    "psu_eff": 0.80,            # ASSUMPTION: 90 % is READ at 230 V AC only; no 115 V AC figure (RE-09), so 80 % kept as worst case
    "di_field": 36 * 24.0 * 0.0023,   # heat of the 36 input circuits at 24 V and 2.3 mA (type 3 current limit, ISO1212 RSENSE; RE-09)
}


def psu_load_R():
    p = POWER
    return p["cpu_board"] + p["io_logic"] + p["ports"] + p["relay_coils"] + p["sensor_out"] + p["bus_budget_R"]


def loss_R():
    """Heat inside the C60R at full load: electronics + PSU loss + relay contacts (24 x 2 A, 20 mOhm ASSUMPTION; RE-09 catalogue scaling gives less) + input circuits."""
    p = POWER
    out = psu_load_R()
    elec = p["cpu_board"] + p["io_logic"] + p["ports"] + p["relay_coils"]
    return elec + (out / p["psu_eff"] - out) + 24 * 2.0 ** 2 * 0.02 + p["di_field"]


def loss_T():
    p = POWER
    elec = p["cpu_board"] + p["io_logic"] + p["ports"]
    drivers = 20 * 0.5 ** 2 * 0.065 * 1.5 + 4 * 0.5 ** 2 * 0.2 + 1.2
    efuse = 2.0 ** 2 * 0.03 + 0.4 ** 2 * 0.1
    return elec + drivers + efuse + p["di_field"]


LIMIT = 5 * 4.3   # W: plastic housing limit used for 35 mm modules (RE-04), scaled by width
HOUSING["why_plastic"] = (f"Loss at full load about {loss_R():.1f} W (C60R, PSU at 80 % worst case) and {loss_T():.1f} W (C60T) in 175 mm width (CALC) "
                          f"is just below 5 x 4.3 W = {LIMIT:.1f} W, the plastic limit used for the 35 mm modules (RE-04). The C60R margin is small, so the C60 housing "
                          f"has ventilation slots top and bottom (as the SR60 class, which dissipates 25 W, RE-07) and thermal test T-08 is the first EVT gate. "
                          f"Mains parts need an insulating housing anyway.")

BENCH = [  # Siemens values READ in RE-07 (system manual) or PHOTO (owner's photos of an SR60 FS 02), unless marked
    ("Supply", "SR60: 85-264 V AC or 77-138 V DC (label PHOTO, manual RE-09); ST60: 24 V DC", "C60R: 85-264 V AC (certified AC/DC module); no 110 V DC input (IRM DC operation not verified); C60T: 24 V DC"),
    ("Digital inputs", "36 x 24 V DC (label, PHOTO); one isolation group, one common 1M; DIa-DIe are byte labels only (RE-09, manual table A-64)", "36 x 24 V DC in 5 isolated groups (1M-5M), sink or source per group"),
    ("High-speed counters", "4 x 200 kHz + 2 x 30 kHz single phase; A/B 2 x 100 kHz + 2 x 20 kHz (RE-07)", "6 x 200 kHz single phase or 4 x A/B 100 kHz (target, EVT test)"),
    ("Relay outputs", "SR60: 24 x 2 A, 30 V DC / 250 V AC (label, PHOTO); 6 commons 1L-6L of 4, 10 A per common (RE-09)", "C60R: 24 x 2 A, 6 commons of 4, 8 A per common; reinforced coil-contact"),
    ("Relay life", "100,000 operations at rated load, 1 Hz max (RE-09, SR60 manual)", "Finder 34.51: about 400,000-500,000 operations at 2 A (RE-08)"),
    ("Transistor outputs", "ST60: 24 x 0.5 A; 3 pulse outputs at 100 kHz (4 with V2.8) (RE-07)", "C60T: 4 x 0.5 A 100 kHz push-pull + 20 x 0.5 A high-side with diagnostics"),
    ("Analog inputs", "None on the CPU; signal board uses the only slot (RE-07)", "2 x 0-10 V / 0-20 mA on board; option slot stays free"),
    ("Sensor supply", "24 V DC L+ / M, 300 mA, not isolated (PHOTO, RE-09)", "24 V 0.4 A, eFuse with fault report"),
    ("Ethernet", "1 port X1 P1 (PHOTO), S7 / PROFINET / Modbus TCP by library (RE-07)", "2 ports with switch; LC-Link, Modbus TCP built in, Art-Net / sACN in"),
    ("Serial port", "RS-485 X20 on a 9-pole D-sub (PHOTO), up to 187.5 kbit/s (RE-07)", "Isolated RS-485 up to 500 kbit/s + isolated DMX512 / RDM (push-in plug)"),
    ("Memory", "30 KB program, 20 KB data, 10 KB retentive (RE-07)", "256 KB program, 128 KB data, 16 KB retentive FRAM; 12 MB show store"),
    ("Clock backup", "7 days supercap; 1 year with SB BA01 (RE-07)", "Target >= 7 days (part TBD, RE-08); years with OB-BAT"),
    ("Card slot", "microSD X50 (PHOTO)", "microSD behind the top flap"),
    ("Expansion", "6 modules + 1 signal board (RE-07)", "8 LC-PLC modules + 1 option board; more with LC-PS"),
    ("Size", "175 x 100 x 81 mm, 611.5 g (SR60, RE-07)", "175 x 125 x 95 mm (taller: terminal covers, 2 RJ45, mains module)"),
    ("Ambient", "-20 to +60 degC horizontal (label, PHOTO)", "-20 to +60 degC horizontal (target, thermal test T-08)"),
    ("Programming", "STEP 7-Micro/WIN SMART", "AquaFlow / LC Studio: fountain editor + Structured Text, later Ladder"),
    ("Lighting", "No DMX, Art-Net or sACN", "DMX out, Art-Net / sACN in, AquaFlow shows stored and played in the controller"),
    ("Certification", "CE, UKCA (label, PHOTO)", "None yet. CE planned, UL later. Siemens is clearly ahead here"),
]
