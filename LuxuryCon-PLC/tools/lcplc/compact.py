"""LC-C24 compact controller: the single source of truth for the compact (all-in-one) CPU.

Class: compact DIN-rail PLC with on-board I/O, the same class as the Siemens S7-200 SMART CPU SR20 / ST20
(benchmark RE-07). Designed by LuxuryCon, programmed from AquaFlow (LC Studio), extendable with the LC-PLC
I/O modules of LCP-DP-001 through LC-BUS.

Rev P2: corrections of the release review (12_Documentation/P2_change_log.md). Power, heat, timing and LED
numbers come from calc/*.py and are never typed here.

Everything here is PROPOSED (rev P2). Labels: READ / EXTRACT (evidence in RE-07, RE-08), CALC, ASSUMPTION, TBD.
Units: mm, V, A, W.
"""
import os
import sys

import family as F

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "calc"))
import analog as AN  # noqa: E402
import holdup as HU  # noqa: E402
import led as LD  # noqa: E402
import power_thermal as PT  # noqa: E402

REV = "P2"
RAIL_UP = 62.5     # mm, rail centre above the lower housing edge: as the LC-PLC modules, so LC-BUS fits
DATE = "2026-12-17"
DOC_ID = "LCP-DP-002"

# ------------------------------------------------------------------ variants
VARIANTS = [
    {"code": "LC-C24R", "name": "Compact CPU, 100-240 V AC supply, 14 DI 24 V DC, 10 relay outputs 2 A, 2 AI",
     "supply": "100-240 V AC (85-264 V), 47-63 Hz", "dq": "10 x relay, 2 A, 250 V AC / 24 V DC, groups 4 / 4 / 2",
     "sensor": "24 V DC 0.3 A sensor supply out", "benchmark": "Siemens CPU SR20 (12 DI, 8 relay DQ, AC supply)", "board": "IO-R"},
    {"code": "LC-C24T", "name": "Compact CPU, 24 V DC supply, 14 DI 24 V DC, 10 transistor outputs, 2 AI",
     "supply": "24 V DC (19.2-28.8 V)", "dq": "4 x fast 0.5 A push-pull (100 kHz pulse/PWM) + 4 x 1 A + 2 x 2 A high-side with diagnostics; 6 A total on 2L+",
     "sensor": "24 V DC 0.4 A sensor supply out (from the supply, eFuse)", "benchmark": "Siemens CPU ST20 (12 DI, 8 transistor DQ, DC supply)", "board": "IO-T"},
]

# ------------------------------------------------------------------ housing
HOUSING = {
    "width": 105.0,   # = 3 x 35 mm module pitch
    "height": 158.0,  # DP-14 B: 33 mm taller than the LC-PLC modules (125 mm), all of it above the rail
    "depth": 95.0,    # rail face to front face; plugs sit in recesses, no projection
    "material": "PC/ABS UL 94 V-0, dark anthracite, two shells + hinged terminal covers + option-slot cover. "
                "Prototypes: SLS/MJF PA12 or machined; series: injection mould (tool cost: Quote)",
    "why_plastic": "Mains parts need an insulating housing. It limits cooling: So there are ventilation slots top and bottom (decision DP-01).",
    "rail": F.HOUSING["rail"],
    "ip": "IP20",
    "mounting": "DIN rail TS35 or two screw lugs (M4) for panel mounting; horizontal or vertical",
    "ambient": "",
    "altitude": "24 V DC variants: up to 3,000 m. Mains variants: up to 2,000 m only (the maker of PS1 states 2,000 m, READ). Above 2,000 m, for example Addis Ababa at 2,355 m, use the 24 V DC variants (DP-02)",
}

BOARDS = {
    "A": {"name": "IO / power board", "size": (101.0, 154.0), "layers": 4,
          "content": "Supply, inputs, outputs, analog inputs, RS-485/DMX ports, terminal headers on the top and bottom edges"},
    "B": {"name": "CPU board", "size": (101.0, 66.0), "layers": 6,
          "content": "STM32H563, Ethernet switch and 2 x RJ45, memory, USB-C, microSD, LEDs, RUN/STOP switch, option slot"},
    "C": {"name": "Bus board", "size": (22.0, 34.0), "layers": 2,
          "content": "LC-BUS 2 x 6 header on the right wall, CAN FD transceiver, OUT_EN and 24V_SYS feed; signal ribbon and separate 4-way power cable to board A"},
}

# ------------------------------------------------------------------ terminals (front, behind hinged covers)
# (plug, pitch mm, poles, row, [pin names]) ; R and T variants differ only at X13
TERMINALS = {  # widths checked in compact_layout.py: top row 75 mm, bottom row 87 mm of 101 mm board width
    "X10": {"pitch": 5.08, "levels": 1, "row": "top", "use": "Supply", "R": ["L1", "N", "PE"], "T": ["L+ 24V", "M", "FE"]},
    "X11": {"pitch": 3.5, "levels": 2, "row": "top", "use": "Digital inputs (2 levels x 8)",
            "R": ["1M", "I0.0", "I0.1", "I0.2", "I0.3", "I0.4", "I0.5", "2M", "I0.6", "I0.7", "I1.0", "I1.1", "I1.2", "I1.3", "I1.4", "I1.5"]},
    "X12": {"pitch": 3.5, "levels": 1, "row": "top", "use": "24 V sensor supply out + analog inputs", "R": ["L+", "M", "AI0", "AI1", "AIM", "FE"]},
    "X13": {"pitch": 5.08, "levels": 1, "row": "bottom", "use": "Outputs",
            "R": ["1L", "Q0.0", "Q0.1", "Q0.2", "Q0.3", "2L", "Q0.4", "Q0.5", "Q0.6", "Q0.7", "3L", "Q1.0", "Q1.1"],
            "T": ["1L+", "Q0.0", "Q0.1", "Q0.2", "Q0.3", "2L+", "Q0.4", "Q0.5", "Q0.6", "Q0.7", "Q1.0", "Q1.1", "M"]},
    "X20": {"pitch": 3.5, "levels": 1, "row": "bottom", "use": "RS-485, isolated (upper level of a 2-level plug with X21)", "R": ["D+", "D-", "ISO GND", "SH"]},
    "X21": {"pitch": 3.5, "levels": 1, "row": "bottom", "use": "DMX512 / RDM, isolated (lower level, same plug body as X20)", "R": ["DMX+", "DMX-", "ISO GND", "SH"]},
}
FRONT = [  # other front parts (CPU board)
    ("X1 P1 / X1 P2", "2 x RJ45 Ethernet 10/100, internal switch, link/activity LEDs"),
    ("X50", "USB-C service port (programming, firmware update; device only, no power out)"),
    ("X51", "microSD slot behind the flap (program transfer, show files, log, firmware)"),
    ("S1", "RUN / STOP switch (STOP = outputs off, program stopped; locks download in RUN if set)"),
    ("X30", "Option slot under a cover: one option board (OB-...)"),
    ("LED", "RUN, STOP, ERROR, MAINT, SHOW, BUS + one per DI / DQ + AI fault"),
    ("Label", "Variant, MAC address, serial number, QR code to the device page"),
]

# ------------------------------------------------------------------ main data (PROPOSED unless labelled)
SPEC = [
    ("Processor", "STM32H563ZIT, LQFP144 (Cortex-M33, 250 MHz, 2 MB flash, 640 KB RAM), same family as HEAD-RT (D-006; package: DP-03); no Linux (RE-02, RE-08)"),
    ("User program", "256 KB bytecode area, 128 KB variables, 2 program slots (active + previous) in 16 MB QSPI flash"),
    ("Retentive data", "16 KB retentive variables in FRAM FM25V02A (256 Kbit, no battery, RE-08); event log in QSPI flash; larger FRAM is an option (part TBD; owner: hardware lead, only if a customer needs more)"),
    ("Show storage", "Shows compiled by AquaFlow: 12 MB in QSPI flash + microSD (up to 32 GB)"),
    ("Cycle", "Main task 10 ms (default), fast task 1 ms, event tasks on input edges / counters; scan watchdog"),
    ("Real-time clock", "On-chip RTC with 32.768 kHz crystal. No backup in the basic product (DP-15): after a power cut a PC or the network sets the clock again. Option OB-BAT (CR2032): >= 1 year (target)"),
    ("Digital inputs", "14 x 24 V DC, IEC 61131-2 type 1/3, sinking inputs for PNP sensors only (DP-13). Group 1 (1M): I0.0-I0.5 fast, group 2 (2M): I0.6-I1.5; 7 x ISO1212, 2 channels each (4 Mbps, 2500 Vrms, no field supply needed, RE-10; DP-04). Filter 0.2-12.8 ms per input"),
    ("Counters", "6 single-phase up to 200 kHz on I0.0-I0.5, or 3 A/B quadrature pairs up to 100 kHz (I0.0/I0.1, I0.2/I0.3, I0.4/I0.5), or a mix per pair; timer map checked in calc/pinplan.py; frequencies are a target until the EVT timing test"),
    ("Analog inputs", "2 x 0-10 V or 0/4-20 mA (software selected), 12 bit, not isolated (reference AIM = M). Target +/-0.5 % at 25 degC, +/-1.0 % over temperature. Withstands +/-30 V continuously in both modes (CALC, test T-05)"),
    ("Outputs C24R", "10 relays, groups 4/4/2, 8 A per common. Resistive 2 A at 250 V AC / 24 V DC; contactor coils AC-15 1.3 A (300 VA) at 230 V AC; DC valve coils 2 A at 24 V only with a diode across the coil; 1 Hz at rated load"),
    ("Outputs C24T", "Q0.0-Q0.3: 0.5 A push-pull (DRV8844), 100 kHz pulse train / PWM (4 axes; target, test T-04); Q0.4-Q0.7: 1 A and Q1.0-Q1.1: 2 A high-side, short-circuit proof; diagnostics per channel on Q0.4-Q0.7, common fault line on Q1.0-Q1.1. Sum on 2L+ at most 6 A"),
    ("Sensor supply", "24 V DC, short-circuit proof (eFuse): mains variants 0.3 A, 24 V DC variants 0.4 A (DP-01)"),
    ("Ethernet", "2 x RJ45 10/100 with internal switch KSZ8863RLLI (-40 to 85 \u00b0C, RE-08) (line topology). LC-Link (AquaFlow), Modbus TCP server/client, Art-Net / sACN in, NTP, web diagnostics; S7-compatible DB profile as an option (legal check TBD; owner: project owner with a lawyer, before release of the option)"),
    ("RS-485", "Isolated (ISOW1412 class, 5000 Vrms, up to 500 kbit/s, RE-08), 1.2-500 kbit/s, Modbus RTU master/slave, free-port; 120 R termination by switch"),
    ("DMX512", "Isolated DMX512-A out with RDM, 1 universe; more through LC-DMX4 modules"),
    ("Expansion", "LC-BUS (CAN FD) on the right side: up to 8 LC-PLC modules of LCP-DP-001; more with LC-PS. Module supply 24V_SYS: C24T 1.8 A; the C24R has none, so modules on a C24R always need an LC-PS (DP-01)"),
    ("Option slot", "One option board: OB-DMX (2nd DMX port), OB-485 (2nd RS-485), OB-AQ2 (2 x 0-10 V/4-20 mA out), OB-BAT (RTC battery)"),
    ("Service", "USB-C, microSD, RUN/STOP switch, web page with the I/O state (read-only)"),
    ("Security", "Own device key in a secure element (ATECC608C), signed programs and firmware, TLS for LC-Link, no default password, debug port closed on sold units. Modbus TCP: writing is OFF by default and needs an IP allow-list; only LC-Link can switch it on (LCP-FW-REQ-01)"),
    ("Safety", "Not a safety PLC. Emergency stop through a certified safety relay outside the controller. OUT_EN = window watchdog AND processor RUN_OK AND supply good (PFAIL_N); low switches all outputs off in hardware"),
]

# ------------------------------------------------------------------ I/O address map (LC naming, Modbus map for AquaFlow day one)
IO_MAP = [  # (LC address, meaning, standard Modbus map, holding-register mirror for AquaFlow day one, IEC name)
    # AquaFlow's ModbusTCPPLCDriver reads and writes holding registers only (FC03 / FC06; READ in
    # aquaflow/backend/plc/plc_engine.py), so every value is also mirrored into holding registers 40001-40099.
    ("CMD", "Arm / disarm / show start / stop / scene number; only with Modbus writing enabled", "-", "40001-40004 (write)", "-"),
    ("HEARTBEAT", "+1 every 100 ms", "Input register 30010", "40010", "DB1.DBW0 in the S7 profile"),
    ("STATUS", "RUN, armed, fault bits, OUT_EN state", "Input register 30011", "40011", "-"),
    ("I0.0-I1.5", "Digital inputs (bit 0 = I0.0 ... bit 13 = I1.5)", "Discrete inputs 10001-10014", "40012 (bit image)", "%IX0.0-%IX1.5"),
    ("Q0.0-Q1.1", "Digital outputs (bit 0 = Q0.0 ... bit 9 = Q1.1); written only when armed and Modbus writing is enabled", "Coils 00001-00010", "40013 (bit image, write)", "%QX0.0-%QX1.1"),
    ("AI0, AI1", "Analog inputs, 0-27648 = 0-100 % (same scale as the AquaFlow S7 contract)", "Input registers 30001-30002", "40014-40015", "%IW0, %IW2"),
    ("Expansion", "Module images in slot order (slot 1 = first module right of the CPU)", "From 30101 / 40101, 100 registers per slot", "40101 + 100 x (slot - 1)", "%IX/%QX by slot"),
]

# ------------------------------------------------------------------ power budget: calc/power_thermal.py
def psu_load_R():
    return PT.budget("LC-C24R")[1]


def loss(code):
    return sum(PT.budget(code)[3].values())


def ambient_text(codes):
    """Highest cabinet air temperature with vented housing (CALC)."""
    return ("Highest cabinet air at full load with vent slots (CALC): " + ", ".join(f"{c} {PT.limits(c)['amb']:.0f} degC up to {PT.VAR[c]['alt']:,.0f} m" for c in codes)
            + ". Lowest -20 degC (target). Estimate, +/-30 % on the internal rise; thermal test T-08 sets the final rating (DP-01)")


HOUSING["ambient"] = ambient_text(("LC-C24R", "LC-C24T"))


# ------------------------------------------------------------------ benchmark rows: (topic, Siemens SR20/ST20, LC-C24); Siemens values from RE-07
BENCH = [  # Siemens values READ in RE-07 (System Manual V2.7 and SR20/ST20 data sheets) unless marked
    ("Supply", "SR20: 85-264 V AC; ST20: 24 V DC", "C24R: 85-264 V AC (certified AC/DC module); C24T: 24 V DC"),
    ("Digital inputs", "12 x 24 V DC, sink/source, one group (1M), 500 V AC isolation", "14 x 24 V DC in two isolated groups (6 fast + 8) with ISO1212"),
    ("High-speed counters", "6: 4 at 200 kHz + 2 at 30 kHz single phase; A/B 2 at 100 kHz + 2 at 20 kHz", "6 at 200 kHz single phase or 3 A/B at 100 kHz (target, test in EVT)"),
    ("Relay outputs", "SR20: 8, 2 A, 10 A per common, 2 commons, 1 Hz, coil-contact 1500 V AC", "C24R: 10, 2 A, 8 A per common, 3 commons, 1 Hz; relay rated 6 A, reinforced coil-contact"),
    ("Relay life", "100,000 operations at rated load (data sheet)", "Finder 34.51: about 400,000-500,000 operations at 2 A resistive (RE-08, curve READ)"),
    ("Transistor outputs", "ST20: 8 x 0.5 A, no overload protection; 2-3 pulse outputs 100 kHz", "C24T: 4 x 0.5 A 100 kHz + 4 x 1 A + 2 x 2 A, short-circuit proof with per-channel diagnostics"),
    ("Analog inputs", "None on the CPU; SB AE01 board (1 AI, not isolated) uses the only slot", "2 x 0-10 V / 0-20 mA on board; option slot stays free"),
    ("Sensor supply", "24 V 300 mA, not isolated", "C24R 300 mA, C24T 400 mA, eFuse with fault report, not isolated"),
    ("Ethernet", "1 port, 10/100; S7, PROFINET (V2.4+), Modbus TCP by library, 8+8 OUC", "2 ports with switch (line wiring); LC-Link, Modbus TCP built in, Art-Net / sACN in"),
    ("Serial port", "1 x RS-485 up to 187.5 kbit/s; manual contradicts itself on isolation", "Isolated RS-485 up to 500 kbit/s + isolated DMX512 / RDM"),
    ("Memory", "12 KB program, 8 KB data, 10 KB retentive (V2.8: 12 KB)", "256 KB program, 128 KB data, 16 KB retentive FRAM; 12 MB show store"),
    ("Clock backup", "7 days (super capacitor); 1 year with SB BA01 (uses the slot)", "None in the basic product (DP-15). With OB-BAT (option slot): CR2032, >= 1 year (target)"),
    ("Speed", "0.15 us per bit instruction", "Bytecode: not comparable 1:1; target 10 ms scan with 50 % reserve (trial M1-09)"),
    ("Expansion", "6 modules + 1 signal board; 1400 mA at 5 V budget", "8 LC-PLC modules (32-channel DI/DQ, DMX4 ...) + 1 option board; more with LC-PS"),
    ("Size", "90 x 100 x 81 mm, 367 g", "105 x 158 x 95 mm (larger: 25 % more I/O, 2 RJ45, mains module, 5 mm between relays, terminal covers)"),
    ("Programming", "STEP 7-Micro/WIN SMART (LAD, FBD, STL)", "AquaFlow / LC Studio: fountain editor + Structured Text, later Ladder"),
    ("Lighting", "No DMX, Art-Net or sACN", "DMX out, Art-Net / sACN in, AquaFlow shows stored and played in the controller"),
    ("Certification", "CE, UKCA (manual); UL not verified", "None yet. CE planned, UL later. Siemens is clearly ahead here"),
]
