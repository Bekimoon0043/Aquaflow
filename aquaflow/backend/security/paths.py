"""
security/paths.py — turning client-supplied names into safe file-system paths.

Upload handlers used to build storage paths as ``DIR / f"{id}_{file.filename}"``.
``file.filename`` is whatever the client sent, so a name such as
``..\\..\\..\\evil.mp3`` wrote outside the upload directory (and the matching
delete endpoint could later unlink it). On Windows the backslash is a path
separator even though URL routing never splits on it.
"""
from __future__ import annotations

import re
from pathlib import Path

_UNSAFE_CHARS = re.compile(r"[^\w.\- ]", re.UNICODE)
_MAX_NAME = 150


def safe_filename(name, default: str = "upload") -> str:
    """Reduce a client-supplied file name to a bare, harmless base name.

    Keeps letters (any script), digits, ``_ - . space``; drops every directory
    component (both separators), NUL bytes, and leading/trailing dots/spaces
    (Windows strips those, which can otherwise alias another file)."""
    base = re.split(r"[\\/]", str(name or ""))[-1].replace("\x00", "")
    base = _UNSAFE_CHARS.sub("_", base).strip(" .")
    if not base or set(base) <= {"_", "."}:
        return default
    if len(base) > _MAX_NAME:
        stem, dot, ext = base.rpartition(".")
        if dot and 0 < len(ext) <= 10:
            base = stem[:_MAX_NAME - len(ext) - 1] + "." + ext
        else:
            base = base[:_MAX_NAME]
    return base


def is_safe_identifier(value) -> bool:
    """True when ``value`` can be used as a single file-name component: non-empty,
    no path separators, no parent references, no NUL, bounded length."""
    s = str(value or "")
    return (0 < len(s) <= 200 and "/" not in s and "\\" not in s
            and "\x00" not in s and s not in (".", "..") and ".." not in s
            and ":" not in s)


def resolve_within(base: Path, name: str) -> Path:
    """``base / name`` resolved, guaranteed to stay inside ``base``.
    Raises ValueError otherwise."""
    base_r = Path(base).resolve()
    target = (base_r / name).resolve()
    if target == base_r or base_r not in target.parents:
        raise ValueError(f"path escapes {base_r}: {name!r}")
    return target
