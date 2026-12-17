"""MCU pin plan for LC-C24 and LC-C60, checked against ST's published pin data (tools/lcplc/pins/*.xml).

Every net lists the peripheral signals it may use. A matching algorithm gives each net its own pin.
A net without a pin is reported, never hidden. Writes 05_Engineering_Calcs/pinplan.md, pinplan_<product>.csv and <product>.ioc.
"""
import csv
import os
import re
import xml.etree.ElementTree as ET

import common as K

HERE = os.path.dirname(os.path.abspath(__file__))
NS = {"m": "http://dummy.com"}


def load(pkg):
    """{pin name: (position, set of signals)} for I/O pins; GPIO is always possible."""
    root = ET.parse(os.path.join(HERE, "..", "pins", f"STM32H563{pkg}Tx.xml")).getroot()
    d = {}
    for p in root.findall("m:Pin", NS):
        if p.get("Type") == "I/O":
            d[p.get("Name")] = (p.get("Position"), {s.get("Name") for s in p.findall("m:Signal", NS)} | {"GPIO"})
    return d


# (net, use, acceptable signals, fixed pin or None)
def common_nets():
    n = []
    a = lambda net, use, sig, pin=None: n.append((net, use, [sig] if isinstance(sig, str) else sig, pin))
    for net, sig, pin in (("HSE_IN", "RCC_OSC_IN", None), ("HSE_OUT", "RCC_OSC_OUT", None), ("LSE_IN", "RCC_OSC32_IN", None), ("LSE_OUT", "RCC_OSC32_OUT", None),
                          ("SWDIO", "DEBUG_JTMS-SWDIO", None), ("SWCLK", "DEBUG_JTCK-SWCLK", None), ("USB_DM", "USB_DM", None), ("USB_DP", "USB_DP", None)):
        a(net, "Clock, debug, USB", sig, pin)
    for s, p in (("REF_CLK", "PA1"), ("MDIO", "PA2"), ("MDC", "PC1"), ("CRS_DV", "PA7"), ("RXD0", "PC4"), ("RXD1", "PC5"), ("TX_EN", "PA5"), ("TXD0", "PB12"), ("TXD1", "PB15")):
        a(f"ETH_{s}", "RMII to U20", f"ETH_{s}" if s.startswith("MD") else f"ETH_RMII_{s}", p)
    a("ETH_RST_N", "U20 reset", "GPIO")
    for s in ("D0", "D1", "D2", "D3", "CK", "CMD"):
        a(f"SD_{s}", "microSD X51", f"SDMMC1_{s}")
    a("SD_CD", "Card detect", "GPIO")
    for s in ("IO0", "IO1", "IO2", "IO3", "CLK", "NCS"):
        a(f"QSPI_{s}", "Flash U11", f"OCTOSPI1_{s}")
    for s in ("SCK", "MISO", "MOSI"):
        a(f"SPI1_{s}", "FRAM U12", f"SPI1_{s}")
    a("FRAM_CS", "FRAM U12", "GPIO")
    for s in ("SCL", "SDA"):
        a(f"I2C1_{s}", "U13, option ID, expanders", f"I2C1_{s}")
    a("CAN1_TX", "LC-BUS U70", "FDCAN1_TX"); a("CAN1_RX", "LC-BUS U70", "FDCAN1_RX")
    a("CAN2_TX", "Option slot", "FDCAN2_TX"); a("CAN2_RX", "Option slot", "FDCAN2_RX")
    for s in ("TX", "RX", "DE"):
        a(f"RS485_{s}", "U60", f"USART2_{s}")
        a(f"DMX_{s}", "U61", f"USART3_{s}")
        a(f"OB_UART_{s}", "Option slot", f"UART5_{s}" if s != "DE" else "GPIO")
    for s in ("SCK", "MISO", "MOSI"):
        a(f"SPI4_{s}", "LED drivers, option slot", f"SPI4_{s}")
    for x, u in (("LED_LE", "LED latch"), ("OB_CS", "Option slot"), ("OB_IRQ", "Option slot"), ("OB_GPIO", "Option slot"), ("OB_NRST", "Option slot"),
                 ("WDI", "Watchdog U14"), ("RUN_OK", "U15 input B"), ("PFAIL_N", "From U7 (EXTI)"), ("RUN_STOP", "Switch S1"), ("USB_VBUS_DET", "USB cable detect X50"),
                 ("U1_FLT", "eFuse U1"), ("U2_FLT", "eFuse U2"), ("AI0_I_EN_N", "AI0 current path, low = on"), ("AI1_I_EN_N", "AI1 current path, low = on")):
        a(x, u, "GPIO")
    a("LED_OE_A", "LED dimming, group A (inverted PWM)", "LPTIM1_CH1"); a("LED_OE_B", "LED dimming, group B", "LPTIM1_CH2")
    adc = [f"ADC1_INP{i}" for i in range(20)]
    for x, u in (("AI0_U", "AI0 voltage"), ("AI0_I", "AI0 burden"), ("AI1_U", "AI1 voltage"), ("AI1_I", "AI1 burden"), ("U1_IMON", "Sensor current"),
                 ("U2_IMON", "24V_SYS current"), ("BOARD_ID", "Board A ID resistor")):
        a(x, u, adc)
    # fast inputs: one pin each, usable as timer A/B pair and as a single counter (see TIMERS)
    for net, sig, pin in (("DI_I0.0", "TIM3_CH1", "PC6"), ("DI_I0.1", "TIM3_CH2", "PC7"), ("DI_I0.2", "TIM2_CH1", "PA0"), ("DI_I0.3", "TIM2_CH2", "PB3"),
                          ("DI_I0.4", "TIM4_CH1", "PD12"), ("DI_I0.5", "TIM4_CH2", "PD13")):
        a(net, "Fast input", sig, pin)
    for i, sig in enumerate(("TIM1_CH1", "TIM15_CH1", "TIM16_CH1", "TIM17_CH1")):
        a(f"PTO{i}", f"Q0.{i}: pulse output (T) or relay (R)", sig, "PE9" if i == 0 else None)
    for s in ("SCK", "MISO", "MOSI"):
        a(f"SPI2_{s}", "Output stage (U51 / U95)", f"SPI2_{s}")
    a("OUT_CS", "Output stage", "GPIO")
    a("DRV_FLT_N", "Fault of U53 over U52 (T)", "GPIO")
    return n


def nets(product):
    """ALL = every net of both products: the CPU sheet is shared, so a net sits on the same pin in both."""
    if product == "ALL":
        a = nets("LC-C24")
        return a + [r for r in nets("LC-C60") if r[0] not in {x[0] for x in a}]
    n = common_nets()
    g = lambda net, use: n.append((net, use, ["GPIO"], None))
    if product == "LC-C24":
        for x in ("I0.6", "I0.7", "I1.0", "I1.1", "I1.2", "I1.3", "I1.4", "I1.5"):
            g(f"DI_{x}", "Input, EXTI")
        for x in ("Q0.4", "Q0.5", "Q0.6", "Q0.7", "Q1.0", "Q1.1"):
            g(f"DQ_{x}", "Relay (R)" + ("; input of U56 over U58 (T)" if x.startswith("Q1") else ""))
        for x in ("U56_FLT", "U56_DIA"):
            g(x, "U56 TPS272C45C over U58 (T)")
    else:
        g("EXP_INT_N", "Input expanders U98/U99")
    return n


TIMERS = [  # (inputs, A/B mode, single counter for first, single counter for second)
    ("I0.0 / I0.1", "TIM3 CH1 + CH2", ("PC6", "TIM3_CH1"), ("PC7", "TIM8_CH2")),
    ("I0.2 / I0.3", "TIM2 CH1 + CH2", ("PA0", "TIM5_CH1"), ("PB3", "TIM2_CH2")),
    ("I0.4 / I0.5", "TIM4 CH1 + CH2", ("PD12", "TIM4_CH1"), ("PD13", "LPTIM4_IN1")),
]


IRQ = ["PFAIL_N", "OB_IRQ", "EXP_INT_N"] + [f"DI_{x}" for x in ("I0.6", "I0.7", "I1.0", "I1.1", "I1.2", "I1.3", "I1.4", "I1.5")]
line = lambda pin: int(re.match(r"P[A-K](\d+)", pin).group(1))     # EXTI line = pin number; one line serves one port at a time


def solve(product, pkg):
    """LQFP144: every net of IRQ gets an interrupt line of its own. The first assignment of lines for which every net finds a pin is taken."""
    if pkg != "ZI":
        return match(product, pkg, {})
    for shift in range(16):
        r = match(product, pkg, {net: (15 - i + shift) % 16 for i, net in enumerate(IRQ)})
        if not r["left"]:
            return r
    return r


def match(product, pkg, lines):
    pins = load(pkg)
    N = nets(product)
    cand, missing = {}, []
    for net, use, sigs, fixed in N:
        c = [p for p, (pos, s) in pins.items() if any(x in s for x in sigs) and (fixed is None or p.split("-")[0].split("(")[0] == fixed)
             and (net not in lines or line(p) == lines[net])]
        # plain GPIO: take pins with few functions first; keep PC13-15 for the crystal and slow signals
        c.sort(key=lambda p: (len(pins[p][1]), p))
        cand[net] = c
        if not c:
            missing.append(f"{net}: no pin with {sigs} {fixed or ''}")
    owner = {}

    def aug(net, seen):
        for p in cand[net]:
            if p not in seen:
                seen.add(p)
                if p not in owner or aug(owner[p], seen):
                    owner[p] = net
                    return True
        return False
    order = sorted(N, key=lambda r: (r[3] is None, r[2] == ["GPIO"], len(cand[r[0]])))
    left = [r[0] for r in order if not aug(r[0], set())]
    got = {v: k for k, v in owner.items()}
    plan = []
    for net, use, sigs, fixed in N:
        p = got.get(net)
        sig = next((x for x in sigs if p and x in pins[p][1]), "-")
        plan.append((net, use, p, pins[p][0] if p else "-", sig))
    return dict(plan=plan, need=len(N), have=len(pins), left=left, missing=missing, pins=pins)


def check_timers(pins):
    out = []
    for _, _, a, b in TIMERS:
        for pin, sig in (a, b):
            full = next(p for p in pins if re.split(r"[-( ]", p)[0] == pin)
            out.append((pin, sig, sig in pins[full][1]))
    return out


def ioc(product, r):
    L = ["#MicroXplorer Configuration settings - do not modify", "File.Version=6", "Mcu.Family=STM32H5", "Mcu.Package=LQFP144",
         "Mcu.Name=STM32H563ZITx", "Mcu.UserName=STM32H563ZITx", "Mcu.CPN=STM32H563ZIT6", f"ProjectManager.ProjectName={product}"]
    used = [x for x in r["plan"] if x[2]]
    L += [f"Mcu.Pin{i}={x[2]}" for i, x in enumerate(used)] + [f"Mcu.PinsNb={len(used)}"]
    for net, use, pin, pos, sig in used:
        e = pin.replace(" ", "\\ ")
        s = sig
        if sig == "GPIO":
            s = "GPIO_Input" if net.startswith("DI_") or net.endswith(("FLT", "_N", "_IRQ", "_CD", "STOP")) and net not in ("ETH_RST_N", "AI0_I_EN_N", "AI1_I_EN_N") else "GPIO_Output"
        L += [f"{e}.GPIOParameters=GPIO_Label", f"{e}.GPIO_Label={net}", f"{e}.Locked=true", f"{e}.Signal={s}"]
    return "\n".join(L) + "\n"


if __name__ == "__main__":
    R = {(p, k): solve(p, k) for p in ("LC-C24", "LC-C60") for k in ("VI", "ZI")}
    ALL = solve("ALL", "ZI")      # one common plan; each product uses its part of it
    assert not ALL["left"] and not ALL["missing"], (ALL["left"], ALL["missing"])
    for p in ("LC-C24", "LC-C60"):
        mine = {x[0] for x in nets(p)}
        R[(p, "ZI")]["plan"] = [x for x in ALL["plan"] if x[0] in mine]
    same = {x[0]: x[2] for x in R[("LC-C24", "ZI")]["plan"]}
    assert all(same.get(x[0], x[2]) == x[2] for x in R[("LC-C60", "ZI")]["plan"])
    irq = [(x[0], x[2], line(x[2])) for x in ALL["plan"] if x[0] in IRQ]
    assert len(irq) == len(IRQ) == len({x[2] for x in irq}), irq
    fit = K.table(["Product", "Package", "I/O pins of the package", "Nets needed", "Nets without a pin", "Result"],
                  [[p, {"VI": "LQFP100 (STM32H563VIT)", "ZI": "LQFP144 (STM32H563ZIT)"}[k], r["have"], r["need"], len(r["left"]) + 0,
                    "fits, %d spare" % (r["have"] - r["need"]) if not r["left"] else "**DOES NOT FIT**"] for (p, k), r in R.items()])
    bad = [m for r in R.values() for m in r["missing"]]
    tc = check_timers(R[("LC-C24", "ZI")]["pins"])
    assert all(x[2] for x in tc), tc
    os.makedirs(K.OUT, exist_ok=True)
    tabs = []
    for p in ("LC-C24", "LC-C60"):
        r = R[(p, "ZI")]
        assert not r["left"], (p, r["left"])
        assert len({x[2] for x in r["plan"]}) == len(r["plan"])
        with open(os.path.join(K.OUT, f"pinplan_{p}.csv"), "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f); w.writerow(["Net", "Use", "Pin", "LQFP144 position", "Signal"]); w.writerows(r["plan"])
        with open(os.path.join(K.OUT, f"{p}.ioc"), "w", encoding="utf-8", newline="\n") as f:
            f.write(ioc(p, r))
        tabs.append(f"### {p}, STM32H563ZIT (LQFP144)\n\n" + K.table(["Net", "Use", "Pin", "No.", "Signal"], r["plan"]))
    body = f"""## Does it fit?

{fit}

"Nets without a pin" lists nets left over after the best possible matching. Nets whose signal does not exist on the package: {bad or 'none'}.

P1 named the LQFP100 part. It does not fit either product. **P2 uses the LQFP144 part STM32H563ZIT** as the working assumption (decision DP-03).

Open point: U56 (TPS272C45C, C24T) has an analog sense output on the field side. P2 reads only its fault line; a measured current needs an isolated ADC (DP-12).

**One plan for both products.** The CPU circuit and the firmware image are shared, so every common net has the same pin in both products ({len(ALL["plan"])} nets in total, checked by this script).
Stage 1 gave several common nets different pins on the C24 and the C60; Stage 2 corrected this.

## Counters and pulse outputs

One timer can count one external clock, or one A/B pair. P1 promised 4 A/B pairs on 6 inputs; an A/B pair needs two inputs, so **three is the maximum**.

{K.table(["Inputs", "A/B pair", "First input alone", "Second input alone"], [[a, b, f"{c[0]}: {c[1]}", f"{d[0]}: {d[1]}"] for a, b, c, d in TIMERS])}

All {len(tc)} pin and signal pairs exist in ST's pin data (checked by this script). So the inputs give **6 single counters or 3 A/B pairs, or a mix per pair**.

Pulse outputs: P1 used TIM15 twice, and two channels of one timer share one counter, so two axes could not run at different speeds.
P2 uses TIM1, TIM15, TIM16 and TIM17: four timers, **four independent pulse outputs**.

Side effect: PB3 is the SWO trace pin. Trace is lost; debugging over SWD stays.

## Not yet done

The `.ioc` files are written by this script and **were not opened in STM32CubeMX** (not installed). The clock tree and the DMA plan belong to the firmware.

## Interrupt lines

The processor has 16 interrupt lines; line n serves pin n of **one** port. Stage 1 let I0.6 and I1.4, I1.0 and I1.3, and PFAIL_N and OB_IRQ share a line. Now each signal that must interrupt has its own line (checked by this script). All other signals are read by polling.

{K.table(["Net", "Pin", "EXTI line"], irq)}

## Pin tables

""" + "\n\n".join(tabs)
    K.write("LCP-CAL-PIN", "pinplan", "Processor pin plan and timer map", body)
