"""BOM cost roll-up per variant at 10, 100, 500 and 1,000 units. Only recorded prices; every other line is listed as "Quote"."""
import os
import re
import sys

import common as K

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import c60_bom  # noqa: E402
import compact_bom  # noqa: E402

UNITS = (10, 100, 500, 1000)
VAR = {"LC-C24R": compact_bom, "LC-C24T": compact_bom, "LC-C60R": c60_bom, "LC-C60T": c60_bom}


def breaks(text):
    """'6.57 (1) / 5.29 (100) USD, ...' -> [(1, 6.57), (100, 5.29)]. A price without a quantity counts from 1 piece; of a range the higher value counts."""
    if text.startswith("Quote") or "USD" not in text:
        return None
    t = text.split("USD")[0]
    b = [(int(q), float(p)) for p, q in re.findall(r"([\d.]+)\s*\((\d+)\)", t)]
    if b:
        return sorted(b)
    m = re.match(r"[^\d]*([\d.]+)(?:-([\d.]+))?", t)
    q = re.search(r"USD @(\d+)(k?)", text)
    return [(int(q.group(1)) * (1000 if q.group(2) else 1) if q else 1, float(m.group(2) or m.group(1)))]


def price(b, order):
    """Unit price at this order quantity. Below the first known break the first price is used; above the last one no further discount is assumed."""
    return max([x for x in b if x[0] <= order] or b[:1])[1]


def roll(code):
    priced, quote = [], []
    for r in VAR[code].bom(code):
        b = breaks(r["Price / evidence"])
        (priced if b else quote).append((r, b))
    tot = {n: sum(r["Qty"] * price(b, r["Qty"] * n) for r, b in priced) for n in UNITS}
    low = [r for r, b in priced if b[0][0] > 10 * r["Qty"]]
    return priced, quote, tot, low


if __name__ == "__main__":
    R = {c: roll(c) for c in VAR}
    main = K.table(["Variant", "BOM lines", "Lines with a price"] + [f"Priced parts at {n:,} units (USD per unit)" for n in UNITS],
                   [[c, len(p) + len(q), len(p)] + [f"{t[n]:.2f}" for n in UNITS] for c, (p, q, t, _) in R.items()])
    parts = {}
    for c, (p, _, _, _) in R.items():
        for r, b in p:
            parts.setdefault(r["Part"], (r, b, {}))[2][c] = parts.setdefault(r["Part"], (r, b, {}))[2].get(c, 0) + r["Qty"]
    det = K.table(["Part", "Known prices (pieces: USD)", "Evidence"] + list(VAR), [[k, ", ".join(f"{q:,}: {v:g}" for q, v in b), r["Price / evidence"].split("USD", 1)[1].lstrip(" ,") or "-"] +
                  [n.get(c, "-") for c in VAR] for k, (r, b, n) in sorted(parts.items(), key=lambda x: -price(x[1][1], 1) * max(x[1][2].values()))])
    q = {}
    for c, (_, x, _, _) in R.items():
        for r, _b in x:
            q.setdefault((r["Part"], r["Manufacturer"]), {})[c] = r["Qty"]
    qt = K.table(["Part", "Manufacturer"] + list(VAR), [[a, m] + [n.get(c, "-") for c in VAR] for (a, m), n in q.items()])
    top = {c: max(p, key=lambda x: x[0]["Qty"] * price(x[1], 100)) for c, (p, _, _, _) in R.items()}
    body = f"""**This is not the product cost.** It adds up only the parts whose price was found. {len(q)} part lines have no price. They include the housing, all terminals, the connectors and the bare boards. Assembly, test, freight, duty and the mould are not in it either. An RFQ answer is needed for a real total.

{main}

Rules: the price break is chosen from pieces per unit x number of units. Above the highest known break **no further discount is assumed**, so the columns for 500 and 1,000 units are often equal to 100. Below the lowest known break that lowest break is used: {', '.join(sorted({r['Part'] for _, _, _, l in R.values() for r in l})) or 'none'} could cost more at 10 units. Distributor prices of 2026-12-16 and 2026-12-17, without tax.

Largest priced item at 100 units: {'; '.join(f"{c}: {r['Part']} x {r['Qty']} = {r['Qty'] * price(b, 100 * r['Qty']):.2f} USD" for c, (r, b) in top.items())}.

## Parts with a price

{det}

## Lines without a price ("Quote")

{qt}

Missing in every BOM: bare PCBs, assembly, test, packing. They are RFQ items."""
    K.write("LCP-CAL-CST", "cost", "BOM cost roll-up per variant", body)
