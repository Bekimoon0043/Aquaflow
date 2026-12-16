"""LC-PLC product family: the single source of truth for sizes, connectors, channels and ratings.

Everything here is PROPOSED (design intent, rev P1). Values marked 'ASSUMPTION' must be confirmed
by the responsible engineer. Blender model, drawings and the PDF all read this file.
Units: millimetres, volts, amperes, watts.
"""

REV = "P1"
DATE = "2026-12-16"
STATUS = "PROPOSED - for engineering review and quotation. Not released for production."

# ------------------------------------------------------------------ housing (all modules)
HOUSING = {
    "height": 125.0,          # overall, rail centre at 62.5 from bottom (ASSUMPTION, close to market practice)
    "depth": 118.0,           # rail face to front cover, without plug
    "plug_depth": 22.0,       # front plug sticks out this much
    "width_single": 35.0,     # every I/O module
    "width_double": 70.0,     # HEAD
    "wall": 1.6,              # aluminium extrusion wall
    "rail": "TS35 x 7.5 / 15 (EN 60715)",
    "body": "Aluminium 6063-T5 extrusion, anodised, U-profile with side heat path; PC/ABS V-0 front cover and end caps",
    "tooling": "Extrusion die about USD 300-5,000 in China; minimum run 500 kg to 2 t of profile = about 4,000-16,000 housings, a few thousand USD of material (RE-06, extracts). Prototypes: machined from the same profile or Phoenix ME MAX 35 mm with lower ratings.",
    "why_metal": "Heat: 32 outputs, relays or isolated DC-DC in 35 mm. Metal side walls spread heat into neighbouring air and give an EMC screen and a functional-earth path to the rail.",
    "ip": "IP20",
    "pcb_main": (112.0, 98.0),   # main board, stands vertical, parallel to side wall (height x depth)
    "pcb_thickness": 1.6,
}

# ------------------------------------------------------------------ backplane (U-connector between modules, rear bottom)
BACKPLANE = {
    "name": "LC-BUS",
    "connector": "12-pin, 2.54 mm, male on each side of the module, bridged by a 'U-connector' (small PCB with two 2x6 sockets in a plastic shell) clicked in from the rear before the module is hung on the rail",
    "pins": [
        (1, "24V_SYS", "Logic supply from the HEAD or a supply module, 4 A max per pin pair"),
        (2, "24V_SYS", ""),
        (3, "GND_SYS", "Logic ground"),
        (4, "GND_SYS", ""),
        (5, "CAN1_H", "I/O bus, CAN FD 1/2 Mbit/s baseline, 1/5 target"),
        (6, "CAN1_L", ""),
        (7, "CAN2_H", "Lighting bus (DMX-4 data only)"),
        (8, "CAN2_L", ""),
        (9, "OUT_EN", "Output enable from the HEAD window watchdog. Low or open = every output off"),
        (10, "DETECT", "Position chain: DETECT_IN on the left side, DETECT_OUT on the right side, gated by the module"),
        (11, "FE", "Functional earth, also bonded to the aluminium body and the DIN rail clip"),
        (12, "RSVD", "Reserved, not connected"),
    ],
    "max_modules": 40,  # SYS-004
    "logic_current_limit": 4.0,
    "note": "Field supplies never use the backplane. Each module takes its field power on its own front plug.",
}

# ------------------------------------------------------------------ front plugs
PLUGS = {
    "P40": {"name": "2 x 20 double-level push-in plug, 3.5 mm pitch", "poles": 40, "pitch": 3.5, "rated_A": 8.0, "rated_V": 160,
            "example": "Phoenix Contact DFMC 1,5/20-ST-3,5 class (ASSUMPTION, see RE-06)"},
    "P20": {"name": "1 x 20 push-in plug, 3.5 mm pitch", "poles": 20, "pitch": 3.5, "rated_A": 8.0, "rated_V": 160, "example": "FMC 1,5/20-ST-3,5 class"},
    "P24H": {"name": "2 x 12 push-in plug, 5.0 mm pitch, 250 V", "poles": 24, "pitch": 5.0, "rated_A": 12.0, "rated_V": 320, "example": "FKC 2,5/12-ST-5,08 class, for relay contacts"},
}

# ------------------------------------------------------------------ modules
# keys: code, name, width, plug, channels, groups, i_ch, i_group, i_module, isolation, parts, diag, p_typ, p_max, status, notes, pcb (list of (ref, x, y, w, h, z, kind))
MODULES = [
    {"code": "LC-CPU", "name": "HEAD controller", "family": "CPU", "width": 70.0, "plug": "P20", "channels": 0,
     "summary": "Linux board (Raspberry Pi CM5) + real-time board (STM32H563). 2 x Ethernet, RS-485, 2 x DMX/RDM, USB service, SD slot. Runs the PLC program on the real-time board.",
     "i_ch": None, "groups": None, "isolation": "Ethernet 1.5 kV (magnetics); RS-485 and DMX isolated per port",
     "p_typ": 6.5, "p_max": 11.0, "status": "PROPOSED", "led": 8},
    {"code": "LC-PS", "name": "System power module", "family": "PS", "width": 35.0, "plug": "P20", "channels": 0,
     "summary": "Feeds 24V_SYS into the bus for more than 12 modules or a second row. Reverse, surge and eFuse protection, monitoring of two field supplies and the safety-relay status. Carries no field current.",
     "i_ch": None, "groups": None, "isolation": "Monitoring inputs isolated", "p_typ": 0.8, "p_max": 1.5, "status": "PROPOSED", "led": 6},

    {"code": "LC-DI32", "name": "Digital input 32 x 24 V DC", "family": "DI", "width": 35.0, "plug": "P40", "channels": 32,
     "groups": "4 groups of 8 with own L+ and M (L+ feeds the ISO1228 field side, AVCC); each group isolated from the others and from the bus", "i_ch": 0.0026,
     "summary": "IEC 61131-2 type 1/3, sink inputs. Wire-break detection per channel. Filter 0.1 to 20 ms. Two inputs per group usable as 1 kHz counters.",
     "isolation": "Group to bus and group to group: 1.5 kV AC 1 min class (to be set by the rule review)", "p_typ": 1.6, "p_max": 3.0, "status": "PROPOSED", "led": 32},
    {"code": "LC-DI16", "name": "Digital input 16 x 24 V DC", "family": "DI", "width": 35.0, "plug": "P20", "channels": 16,
     "groups": "2 groups of 8", "i_ch": 0.0026, "summary": "Same channel circuit as DI-32, half populated board (assembly variant, same PCB).",
     "isolation": "As DI-32", "p_typ": 1.0, "p_max": 1.8, "status": "PROPOSED", "led": 16},

    {"code": "LC-DQ32", "name": "Digital output 32 x 24 V DC / 1 A", "family": "DQ", "width": 35.0, "plug": "P40", "channels": 32,
     "groups": "4 groups of 8, own L+ and M pin per group (40 poles = 32 + 4 + 4; 6 A on an 8 A pole)", "i_ch": 1.0, "i_group": 6.0, "i_module": 24.0,
     "summary": "High-side, short-circuit proof, current reading, open-load and short detection on every channel, external freewheel path per channel. 1 A per channel, 6 A per group at 60 degC in any mounting direction (Siemens S7-1500 DQ32: 0.5 A, 4 A per group).",
     "isolation": "Field to bus 1.5 kV AC 1 min class; groups share field ground per pair (ASSUMPTION)", "p_typ": 2.6, "p_max": 4.5, "status": "PROPOSED", "led": 32},
    {"code": "LC-DQ16H", "name": "Digital output 16 x 24 V DC / 2 A", "family": "DQ", "width": 35.0, "plug": "P40", "channels": 16,
     "groups": "4 groups of 4, two feed pins per group", "i_ch": 2.0, "i_group": 6.0, "i_module": 16.0,
     "summary": "For fountain valves up to 40 W and solenoids. 2 A per channel, 6 A per group of 4, 16 A per module (50 % simultaneity at 2 A; all 16 on at 1 A). Current reading per channel. Siemens S7-1500 DQ8x2A: 8 channels.",
     "isolation": "As DQ-32", "p_typ": 2.8, "p_max": 4.4, "status": "PROPOSED", "led": 16},

    {"code": "LC-DR16", "name": "Relay output 16 x 250 V AC / 6 A", "family": "DR", "width": 35.0, "plug": "P24H", "channels": 16,
     "groups": "4 groups of 4 with one common each", "i_ch": 6.0, "i_group": 8.0, "i_module": 32.0,
     "summary": "Finder 34.51 class slim relays (6 A, reinforced coil to contact, 8 mm creepage). 6 A on any single contact, 2 A per contact with all 16 on (heat limit), 8 A per common.",
     "isolation": "Contact to bus: reinforced, 4 kV AC (relay rating); group to group basic, 2.5 kV", "p_typ": 2.4, "p_max": 4.2, "status": "PROPOSED", "led": 16},
    {"code": "LC-DR8", "name": "Relay output 8 x 250 V AC / 6 A, isolated contacts", "family": "DR", "width": 35.0, "plug": "P24H", "channels": 8,
     "groups": "8 isolated contacts (two terminals each)", "i_ch": 6.0, "i_group": 6.0, "i_module": 32.0,
     "summary": "Every contact on its own two terminals, for mixed voltages. 6 A per contact, 4 A each with all 8 on.", "isolation": "As DR-16, plus channel to channel basic",
     "p_typ": 1.4, "p_max": 2.2, "status": "PROPOSED", "led": 8},

    {"code": "LC-AI8", "name": "Analog input 8 x U/I", "family": "AI", "width": 35.0, "plug": "P40", "channels": 8,
     "groups": "1 group, isolated from the bus", "i_ch": 0.024,
     "summary": "+/-10 V, 0-10 V, 0/4-20 mA per channel. 16 bit. 2-wire transmitter supply per channel with current limit.",
     "isolation": "Field to bus 1.5 kV AC class", "p_typ": 1.8, "p_max": 3.2, "status": "PROPOSED", "led": 9},
    {"code": "LC-AI16", "name": "Analog input 16 x U/I", "family": "AI", "width": 35.0, "plug": "P40", "channels": 16,
     "groups": "1 group", "i_ch": 0.024, "summary": "As AI-8 without per-channel transmitter supply (shared, current limited).",
     "isolation": "As AI-8", "p_typ": 2.2, "p_max": 3.6, "status": "PROPOSED", "led": 17},
    {"code": "LC-AQ4", "name": "Analog output 4 x U/I", "family": "AQ", "width": 35.0, "plug": "P20", "channels": 4,
     "groups": "1 group", "i_ch": 0.024, "summary": "0-10 V, +/-10 V, 0/4-20 mA, 16 bit. Open and short detection.",
     "isolation": "As AI-8", "p_typ": 1.6, "p_max": 2.8, "status": "PROPOSED", "led": 5},
    {"code": "LC-AQ8", "name": "Analog output 8 x U/I", "family": "AQ", "width": 35.0, "plug": "P40", "channels": 8,
     "groups": "1 group", "i_ch": 0.024, "summary": "Two AQ-4 channel blocks on one board.", "isolation": "As AI-8", "p_typ": 2.6, "p_max": 4.2, "status": "PROPOSED", "led": 9},
    {"code": "LC-TI8", "name": "Temperature input 8 x TC / RTD", "family": "TI", "width": 35.0, "plug": "P40", "channels": 8,
     "groups": "1 group", "i_ch": 0.0, "summary": "Thermocouple J, K, T, N, E, R, S, B and Pt100/Pt1000, Ni1000 2/3/4-wire. Cold junction measured at the plug. One isolated area for the module; thermocouples must be insulated types.",
     "isolation": "As AI-8", "p_typ": 1.0, "p_max": 1.6, "status": "PROPOSED", "led": 9},
    {"code": "LC-TI16", "name": "Temperature input 16 x TC / 8 x RTD", "family": "TI", "width": 35.0, "plug": "P40", "channels": 16,
     "groups": "1 group", "i_ch": 0.0, "summary": "16 thermocouples on one 20-input converter, or fewer RTDs (exact RTD count TBD in schematic: shared sense resistor). One isolated area.",
     "isolation": "As AI-8", "p_typ": 1.3, "p_max": 2.0, "status": "PROPOSED", "led": 17},
    {"code": "LC-HSC4", "name": "High-speed counter 4 x A/B/Z", "family": "HSC", "width": 35.0, "plug": "P40", "channels": 4,
     "groups": "1 group", "i_ch": 0.5, "summary": "24 V push-pull or 5 V RS-422 encoder inputs, 200 kHz (24 V) / 1 MHz (RS-422), 2 fast 0.5 A outputs per channel for compare.",
     "isolation": "As AI-8", "p_typ": 1.8, "p_max": 3.0, "status": "PROPOSED", "led": 20},
    {"code": "LC-HSC8", "name": "High-speed counter 8 x A/B", "family": "HSC", "width": 35.0, "plug": "P40", "channels": 8,
     "groups": "1 group", "i_ch": 0.5, "summary": "8 quadrature channels, 24 V only, 1 fast output per channel. Uses two counter controllers.",
     "isolation": "As AI-8", "p_typ": 2.2, "p_max": 3.6, "status": "PROPOSED", "led": 24},
    {"code": "LC-DMX4", "name": "DMX512 / RDM 4 ports", "family": "COM", "width": 35.0, "plug": "P20", "channels": 4,
     "groups": "4 isolated ports", "i_ch": 0.0, "summary": "Four individually isolated DMX512-A ports with RDM, data from the lighting bus.",
     "isolation": "Each port 2.5 kV class", "p_typ": 2.0, "p_max": 3.0, "status": "PROPOSED", "led": 9},
]

# example rack shown in the 3D model and drawings (left to right)
RACK_EXAMPLE = ["LC-CPU", "LC-DI32", "LC-DQ32", "LC-DQ16H", "LC-DR16", "LC-AI8", "LC-AQ4", "LC-TI8", "LC-HSC4", "LC-DMX4"]


def module(code):
    return next(m for m in MODULES if m["code"] == code)


def rack_width(codes=RACK_EXAMPLE):
    return sum(module(c)["width"] for c in codes)
