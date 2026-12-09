"""Resolve AquaFlow CAD layer-standard names (AF- layers).

Mirror of `frontend/src/engineering/cadLayerStandard.js` `resolveAfLayer` /
`afItemForSymbol`; the table itself is generated (`af_layer_standard.py`).

    AF-NOZ-GEYSER          -> {"kind": "item", "key": "nozzle_geyser", "code": "NOZ", "exact": True}
    AF-NOZ                 -> {"kind": "item", "key": <family default>, "exact": False}
    AF-NOZ-GEYSER-RING1    -> the geyser (trailing "-" parts are free notes)
    SITE|AF-PIPE-SUPPLY-DN50 -> {"kind": "pipe", "pipeType": "supply", "dn": 50}
"""
from __future__ import annotations

import re
from typing import Optional

from services.cad.af_layer_standard import (AF_ITEM_ATTRIBUTE, FAMILIES, ITEM_CODES, ITEM_LAYERS,
                                            SITE_LAYERS)

PREFIX = "AF-"
_DN = re.compile(r"^DN(\d{2,4})$")


def normalize(layer) -> str:
    s = str(layer or "").strip()
    return s[s.rfind("|") + 1:].strip().upper()


def resolve(layer) -> Optional[dict]:
    """What an AF- layer means, or None for any other layer."""
    name = normalize(layer)
    if not name.startswith(PREFIX):
        return None
    parts = name.split("-")
    for n in range(len(parts), 1, -1):
        head = "-".join(parts[:n])
        site = SITE_LAYERS.get(head)
        if site:
            kind = site["kind"]
            if kind == "pipe":
                dn = next((int(m.group(1)) for m in (_DN.match(p) for p in parts[n:]) if m), None)
                return {"kind": "pipe", "pipeType": site["pipeType"], "dn": dn}
            if kind == "depth":
                return {"kind": "depth", "zone": site["zone"], "depth": site["depth"]}
            if kind == "land":
                return {"kind": "land", "surface": site["surface"]}
            return {"kind": kind}
        key = ITEM_LAYERS.get(head)
        if key:
            code = ITEM_CODES[key]
            return {"kind": "item", "key": key, "code": code, "type": FAMILIES[code][0], "exact": True}
        code = head[len(PREFIX):]
        if n == 2 and code in FAMILIES:
            ctype, default = FAMILIES[code]
            return {"kind": "item", "key": default, "code": code, "type": ctype, "exact": False}
    return None


def item_from_value(value) -> Optional[str]:
    """Catalogue key named by an AF_ITEM attribute value (the key or its layer name)."""
    raw = str(value or "").strip()
    if not raw:
        return None
    if raw.lower() in ITEM_CODES:
        return raw.lower()
    r = resolve(raw)
    return r["key"] if r and r["kind"] == "item" and r["exact"] else None


def item_for_symbol(layer, attribs) -> Optional[dict]:
    """Exact item for a symbol: item layer > AF_ITEM attribute > family layer.

    Returns {"key", "type", "code", "source"} or None.
    """
    r = resolve(layer)
    if r and r["kind"] == "item" and r["exact"]:
        return {"key": r["key"], "type": r["type"], "code": r["code"], "source": f"AF layer {normalize(layer)}"}
    for k, v in (attribs or {}).items():
        if str(k).upper() == AF_ITEM_ATTRIBUTE:
            key = item_from_value(v)
            if key:
                code = ITEM_CODES[key]
                return {"key": key, "type": FAMILIES[code][0], "code": code,
                        "source": f"attribute {AF_ITEM_ATTRIBUTE}={v}"}
    if r and r["kind"] == "item":
        return {"key": r["key"], "type": r["type"], "code": r["code"],
                "source": f"AF family layer {normalize(layer)} (default item)"}
    return None


def is_structural(layer) -> Optional[bool]:
    """True for AF-BASIN / AF-BASIN-ISLAND, False for any other AF- layer, None otherwise."""
    r = resolve(layer)
    if r is None:
        return None
    return r["kind"] in ("basin", "island")
