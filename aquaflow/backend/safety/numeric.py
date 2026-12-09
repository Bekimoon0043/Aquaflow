"""
safety/numeric.py — fail-safe numeric coercion for values that reach hardware.

``max(0.0, min(1.0, x))`` is NOT a safe clamp in Python: for ``x = NaN``,
``min(1.0, nan)`` returns ``1.0`` (every comparison with NaN is False, so the
first argument wins), giving FULL output. Python's ``json`` module accepts the
bare literal ``NaN`` (and ``Infinity``), so such a value can arrive in any show
payload or API body. Every intensity, ceiling or cap on the output path must go
through :func:`fail_safe_fraction` instead, which maps anything that is not a
finite number to 0.0 — the "off" direction.
"""
from __future__ import annotations

import math


def fail_safe_fraction(value, *, invalid: float = 0.0) -> float:
    """``value`` as a float clamped to [0, 1]; non-numeric, NaN or ±inf → ``invalid``
    (default 0.0, i.e. output off / ceiling closed)."""
    try:
        number = float(value)
    except (TypeError, ValueError):
        return invalid
    if not math.isfinite(number):
        return invalid
    return 0.0 if number < 0.0 else 1.0 if number > 1.0 else number
