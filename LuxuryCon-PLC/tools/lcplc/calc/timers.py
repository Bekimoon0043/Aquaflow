"""Counter and pulse-output timer map, checked against the generated .ioc files and ST's pin data."""
import os
import re

import common as K
import pinplan as PP

F_TIM = 250e6      # timer clock at 250 MHz (PROPOSED clock tree)
NEED = [("Pulse output Q0.0", "PTO0"), ("Pulse output Q0.1", "PTO1"), ("Pulse output Q0.2", "PTO2"), ("Pulse output Q0.3", "PTO3")]


def read_ioc(product):
    d = {}
    with open(os.path.join(K.OUT, f"{product}.ioc"), encoding="utf-8") as f:
        for l in f:
            m = re.match(r"(.+?)\.(GPIO_Label|Signal)=(.*)", l.strip())
            if m:
                d.setdefault(m.group(1).replace("\\ ", " "), {})[m.group(2)] = m.group(3)
    return {v["GPIO_Label"]: (p, v["Signal"]) for p, v in d.items() if "GPIO_Label" in v}


if __name__ == "__main__":
    bad = 0
    out = []
    pins = PP.load("ZI")
    short = lambda p: re.split(r"[-( ]", p)[0]
    for prod in ("LC-C24", "LC-C60"):
        io = read_ioc(prod)
        use = {}          # timer -> list of functions that need it at the same time
        rows = []
        for inp, ab, a, b in PP.TIMERS:
            for x, (pin, sig) in zip(inp.split(" / "), (a, b)):
                p, s = io[f"DI_{x}"]
                ok = short(p) == pin and sig in pins[p][1]
                bad += not ok
                rows.append([x, p, s, f"A/B with {ab.split(' ')[0]}" , sig, "OK" if ok else "**FAIL**"])
                use.setdefault(sig.split("_")[0], []).append(f"count {x}")
            use.setdefault(ab.split(" ")[0] + " (A/B)", []).append(f"A/B {inp}")
        for t, n in NEED:
            p, s = io[n]
            ok = s.startswith("TIM") and s in pins[p][1]
            bad += not ok
            rows.append([t, p, s, "-", s, "OK" if ok else "**FAIL**"])
            use.setdefault(s.split("_")[0], []).append(t)
        use.setdefault("LPTIM1", []).append("LED dimming")
        single = {k: v for k, v in use.items() if "(A/B)" not in k}
        dbl = {k: v for k, v in single.items() if len(v) > 1}
        bad += len(dbl)
        mix = []          # every mix of A/B and single counting per pair
        pto = {io[n][1].split("_")[0] for _, n in NEED} | {"LPTIM1"}
        for m in range(8):
            t = []
            for i, (inp, ab, a, b) in enumerate(PP.TIMERS):
                t += [ab.split(" ")[0]] if m >> i & 1 else [a[1].split("_")[0], b[1].split("_")[0]]
            mix.append(len(t) == len(set(t)) and not set(t) & pto)
        bad += mix.count(False)
        out.append(f"### {prod}\n\n" + K.table(["Function", "Pin in the .ioc", "Signal in the .ioc", "Second use", "Counter or output signal", "Result"], rows) +
                   f"\n\nTimers used twice at the same time: {', '.join(dbl) or 'none'}. Mixes of A/B and single counting per input pair without a timer conflict: {mix.count(True)} of {len(mix)}.")
    r = lambda f: F_TIM / f
    body = f"""**Result: {'no conflict' if not bad else f'{bad} PROBLEMS'}. 6 counters, or 3 A/B encoders, or any mix, run at the same time as 4 independent pulse outputs.**

The script reads the two `.ioc` files and compares every pin and signal with ST's pin data. The `.ioc` files are generated and were **not opened in STM32CubeMX** yet. That is the first step of Stage 2.

{(chr(10) * 2).join(out)}

## Limits

| Item | Value | Basis |
|---|---|---|
| Resolution of a pulse output at 100 kHz | {r(100e3):,.0f} steps | CALC, 250 MHz timer clock |
| Largest period without prescaler (16 bit) | {65536 / F_TIM * 1e3:.2f} ms | CALC; the firmware changes the prescaler for low speeds |
| Counter overflow at 200 kHz, 16 bit | {65536 / 200e3 * 1e3:.0f} ms | CALC; the firmware extends the count in the update interrupt. TIM2 and TIM5 are 32 bit (from memory, ASSUMPTION) |
| Exact number of pulses per move | needs a slave counter or DMA | Firmware task; TIM1, TIM15 to TIM17 have a repetition counter (ASSUMPTION, read the reference manual in Stage 2) |

I0.5 as a single counter uses a low-power timer (LPTIM4). Its highest external clock must be read in the reference manual before 200 kHz is promised for I0.5 (NOT VERIFIED)."""
    K.write("LCP-CAL-TIM", "timers", "Timer map against the .ioc files", body)
    raise SystemExit(bool(bad))
