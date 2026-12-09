"""
services/ai/show_generator.py — the AquaFlow show generator (one engine).

Turns a natural-language prompt, optionally with the designed fixtures, into a
playable show timeline in the canonical payload ShowEngine.load_show consumes
(`{show, timelineTracks}`), and applies follow-up revisions ("make it calmer",
"remove the flames").

This module merges what used to be three separate generators (ADR 0001 follow-up):
  * prompt_show_generator (AQ-S3-001) — the prompt interpreter and show arc kept here;
  * fixture_choreography  (AQ-S3-003) — fixture constraints, flame on-time limits and
    revisions, built on that interpreter;
  * audio_choreography.ChoreographyGenerator (Phase 1) — a third, older prompt parser
    and track builder behind POST /api/ai/generate.
All three endpoints (/api/ai/generate, /api/ai-show/generate, /api/choreography/*)
now call generate_show() / revise_show(); their response shapes are unchanged.

Pipeline:
  1. interpret_prompt(text)   → ShowIntent: mood, energy, bpm, duration, effects,
                                palette, name (explicit arguments override the text)
  2. constraints              → from the designed fixtures, or a generic fountain
                                (pump + lighting + the effects the prompt asks for)
  3. sections                 → the mood-shaped SHOW_ARC scaled to the duration
  4. tracks                   → one constraint-respecting track per available type

Deterministic: the same inputs always give the same show (RNG seeded from them).
"""
from __future__ import annotations

import random
import re
from dataclasses import dataclass, field
from typing import Optional

# ── Mood lexicon ───────────────────────────────────────────────────────────────
# Each mood maps to a base energy (0..1), a default tempo, an effect emphasis and
# a colour palette. Keywords are matched against the prompt to infer the mood.
MOOD_PROFILES = {
    "calm": {
        "energy": 0.32, "bpm": 74, "palette": ["#0a3d62", "#3c6382", "#60a3bc", "#82ccdd"],
        "effects": {"fog": True}, "keywords": [
            "calm", "serene", "zen", "peaceful", "tranquil", "relaxing", "gentle",
            "soothing", "meditative", "ambient", "quiet", "still"]},
    "romantic": {
        "energy": 0.46, "bpm": 90, "palette": ["#6d214f", "#b33771", "#e056a0", "#f8a5c2"],
        "effects": {"fog": True}, "keywords": [
            "romantic", "romance", "intimate", "elegant", "wedding", "love",
            "tender", "warm", "sunset", "candlelit", "dreamy"]},
    "playful": {
        "energy": 0.7, "bpm": 118, "palette": ["#f6b93b", "#e55039", "#4a69bd", "#78e08f"],
        "effects": {"fog": True}, "keywords": [
            "playful", "fun", "whimsical", "joyful", "happy", "cheerful",
            "bouncy", "lighthearted", "quirky"]},
    "energetic": {
        "energy": 0.88, "bpm": 128, "palette": ["#12CBC4", "#0652DD", "#FDA7DF", "#ED4C67"],
        "effects": {"fog": True, "laser": True}, "keywords": [
            "energetic", "party", "celebration", "festive", "upbeat", "lively",
            "exciting", "high-energy", "high energy", "dance", "club", "vibrant", "pump"]},
    "dramatic": {
        "energy": 0.92, "bpm": 108, "palette": ["#1B1464", "#5758BB", "#B53471", "#EA2027"],
        "effects": {"fog": True, "flame": True}, "keywords": [
            "dramatic", "epic", "cinematic", "powerful", "grand", "intense",
            "majestic", "monumental", "aggressive", "bold", "film", "movie"]},
    "mysterious": {
        "energy": 0.55, "bpm": 96, "palette": ["#2C3A47", "#4b6584", "#341f97", "#5f27cd"],
        "effects": {"fog": True, "laser": True}, "keywords": [
            "mysterious", "mystery", "dark", "moody", "enigmatic", "haunting",
            "eerie", "shadowy", "noir"]},
    "patriotic": {
        "energy": 0.8, "bpm": 116, "palette": ["#EA2027", "#ffffff", "#1B1464", "#EA2027"],
        "effects": {"fog": True, "flame": True}, "keywords": [
            "patriotic", "national", "independence", "anthem", "military", "parade"]},
}
DEFAULT_MOOD = "energetic"

EFFECT_KEYWORDS = {
    "flame": ["flame", "fire", "burst", "pyro", "inferno", "blaze"],
    "fog": ["fog", "mist", "haze", "smoke", "cloud"],
    "laser": ["laser", "beam", "sci-fi", "scifi"],
    "lighting": ["light", "colour", "color", "rgb", "rainbow", "neon", "glow"],
    "water": ["water", "jet", "fountain", "spray", "geyser", "cascade"],
}

TRACK_COLORS = {
    "pump": "#00d4ff", "lighting": "#f59e0b", "flame": "#ef4444",
    "fog": "#6b7280", "laser": "#f97316",
}

# Mood-shaped energy arc: (label, rel_start, rel_end, energy_multiplier).
SHOW_ARC = [
    ("Intro", 0.00, 0.12, 0.35),
    ("Build", 0.12, 0.30, 0.60),
    ("Peak", 0.30, 0.52, 1.00),
    ("Release", 0.52, 0.64, 0.50),
    ("Rise", 0.64, 0.82, 0.90),
    ("Finale", 0.82, 0.94, 1.00),
    ("Outro", 0.94, 1.00, 0.30),
]


@dataclass
class ShowIntent:
    prompt: str
    mood: str
    energy: float
    bpm: float
    duration: float
    effects: dict            # {"flame":bool,"fog":bool,"laser":bool,"lighting":bool,"water":bool}
    palette: list
    name: str
    matched_keywords: list = field(default_factory=list)


# ── Prompt interpretation ──────────────────────────────────────────────────────
def interpret_prompt(text: str, *, duration: Optional[float] = None,
                     bpm: Optional[float] = None, mood: Optional[str] = None) -> ShowIntent:
    p = str(text or "").lower()

    # Mood: explicit override, else best keyword match, else default.
    matched = []
    if mood and mood in MOOD_PROFILES:
        chosen = mood
    else:
        best, best_hits = DEFAULT_MOOD, 0
        for name, prof in MOOD_PROFILES.items():
            hits = [k for k in prof["keywords"] if k in p]
            if len(hits) > best_hits:
                best, best_hits, matched = name, len(hits), hits
        chosen = best
    prof = MOOD_PROFILES[chosen]

    # Tempo: explicit "NNN bpm", else fast/slow modifiers, else mood default.
    resolved_bpm = bpm
    if resolved_bpm is None:
        m = re.search(r"(\d{2,3})\s*bpm", p)
        if m:
            resolved_bpm = float(m.group(1))
        else:
            resolved_bpm = prof["bpm"]
            if any(w in p for w in ("fast", "faster", "upbeat", "rapid", "frenetic")):
                resolved_bpm += 16
            if any(w in p for w in ("slow", "slower", "gentle", "relaxed")):
                resolved_bpm = max(50, resolved_bpm - 18)
    resolved_bpm = max(40, min(200, float(resolved_bpm)))

    # Duration: explicit "N min/sec", else default 120 s.
    resolved_dur = duration
    if resolved_dur is None:
        mmin = re.search(r"(\d+(?:\.\d+)?)\s*(?:min|minute)", p)
        msec = re.search(r"(\d+(?:\.\d+)?)\s*(?:sec|second)", p)
        if mmin:
            resolved_dur = float(mmin.group(1)) * 60.0
        elif msec:
            resolved_dur = float(msec.group(1))
        else:
            resolved_dur = 120.0
    # Durations read from the prompt text are at least 8 s; an explicit duration is
    # honoured down to 1 s (Show Studio composes short segments).
    resolved_dur = max(8.0 if duration is None else 1.0, min(3600.0, float(resolved_dur)))

    # Effects: mood defaults + anything explicitly requested; lighting + water on.
    effects = {"lighting": True, "water": True, "fog": False, "flame": False, "laser": False}
    effects.update(prof.get("effects", {}))
    for eff, kws in EFFECT_KEYWORDS.items():
        if any(k in p for k in kws):
            effects[eff] = True
    # Explicit negation ("no fire", "without flame").
    for eff, kws in EFFECT_KEYWORDS.items():
        if any(f"no {k}" in p or f"without {k}" in p for k in kws):
            effects[eff] = False

    energy = prof["energy"]
    if any(w in p for w in ("max", "maximum", "full power", "all out", "extreme")):
        energy = min(1.0, energy + 0.1)
    if any(w in p for w in ("subtle", "minimal", "understated", "soft")):
        energy = max(0.2, energy - 0.15)

    return ShowIntent(
        prompt=str(text or ""), mood=chosen, energy=round(energy, 3),
        bpm=resolved_bpm, duration=resolved_dur, effects=effects,
        palette=list(prof["palette"]), name=_extract_name(text, chosen),
        matched_keywords=matched,
    )


def _extract_name(text: str, mood: str) -> str:
    if not text:
        return f"{mood.title()} Show"
    # Quoted title or "called/named/titled X".
    q = re.search(r'["“](.+?)["”]', text)
    if q:
        return q.group(1).strip().title()
    m = re.search(r"(?:called|named|titled|title[d]?)\s+([A-Za-z0-9 ]{2,40})", text, re.I)
    if m:
        return m.group(1).strip().title()
    return f"{mood.title()} Fountain Show"


# Hardware flame limit — mirrors ProtocolBus.FLAME_MAX_DURATION (AQ-S1-007).
FLAME_MAX_ON_TIME = 3.0
FLAME_COOLDOWN = 1.0

# Track types that are always choreographed when a fixture exists (vs. effect
# types that are only added when the prompt/mood calls for them).
_ALWAYS = {"pump", "lighting"}
# Prompt effect names for the always-present track types.
_EFFECT_ALIAS = {"pump": "water", "lighting": "lighting"}
_EFFECT_TYPES = {"flame", "fog", "laser"}

# Sections an effect type is allowed to fire in (choreography discipline).
_EFFECT_SECTIONS = {
    "flame": {"Peak", "Finale", "Rise"},
    "laser": {"Peak", "Rise", "Finale"},
    "fog": {"Intro", "Build", "Release", "Outro"},
}
_TRACK_LABEL = {"pump": "Water Jets", "lighting": "RGB Lighting", "flame": "Flame",
                "fog": "Fog", "laser": "Laser"}
_TRACK_ORDER = {"pump": 0, "lighting": 1, "fog": 2, "laser": 3, "flame": 4}


def derive_track_type(fx: dict) -> str:
    """Map a designed fixture to the timeline track type it drives."""
    t = str(fx.get("type") or fx.get("fixtureType") or "").lower()
    g = str(fx.get("groupId") or fx.get("group") or "").lower()
    s = t + " " + g
    if any(k in s for k in ("light", "rgb", "led", "par", "wash", "spot", "pixel", "flood")):
        return "lighting"
    if any(k in s for k in ("flame", "fire", "burner")):
        return "flame"
    if any(k in s for k in ("fog", "mist", "haze", "smoke")):
        return "fog"
    if any(k in s for k in ("laser", "beam")):
        return "laser"
    # everything watery defaults to the pump track
    return "pump"


def derive_constraints(fixtures: list) -> dict:
    """
    Build per-track-type constraints from the designed fixtures:
      present, count, device_ids, max_intensity (0..1), max_on_time (flame).
    """
    cons: dict = {}
    for fx in fixtures or []:
        if not isinstance(fx, dict):
            continue
        tt = derive_track_type(fx)
        c = cons.setdefault(tt, {
            "present": True, "count": 0, "device_ids": [],
            "max_intensity": 1.0,
            "max_on_time": FLAME_MAX_ON_TIME if tt == "flame" else None,
        })
        c["count"] += 1
        fid = fx.get("id") or fx.get("key") or fx.get("fixtureId")
        if fid:
            c["device_ids"].append(str(fid))
        # Per-fixture max intensity (fraction or percentage).
        eng = fx.get("engineering") or {}
        mi = fx.get("maxIntensity", fx.get("max_intensity", eng.get("maxIntensity")))
        if mi is not None:
            try:
                mi = float(mi)
                if mi > 1.0:
                    mi /= 100.0
                c["max_intensity"] = min(c["max_intensity"], max(0.0, min(1.0, mi)))
            except (TypeError, ValueError):
                pass
        mot = fx.get("maxOnTime", eng.get("maxOnTime"))
        if mot is not None and tt == "flame":
            try:
                c["max_on_time"] = min(c["max_on_time"] or 1e9, float(mot))
            except (TypeError, ValueError):
                pass
    return cons


def _sections(duration: float, energy: float) -> list:
    out = []
    for label, rs, re_, mult in SHOW_ARC:
        start = round(rs * duration, 3)
        end = round(re_ * duration, 3)
        if end - start < 0.5:
            continue
        out.append({"label": label, "start": start, "end": end,
                    "energy": min(1.0, energy * mult)})
    return out


def _pct(x: float) -> int:
    return int(max(0, min(100, round(x))))


def _build_track(track_type: str, sections: list, bpm: float, energy: float,
                 palette: list, constraint: dict, rng: random.Random) -> dict:
    """Build one constraint-respecting track of clips over the sections."""
    cap = float(constraint.get("max_intensity", 1.0))  # 0..1
    device_id = (constraint.get("device_ids") or [f"{track_type}-01"])[0]
    clips = []
    cid = 0
    bar = (60.0 / max(bpm, 1e-6)) * 4

    for sec in sections:
        base = _pct(sec["energy"] * 100 * cap)
        if track_type in _EFFECT_TYPES and sec["label"] not in _EFFECT_SECTIONS.get(track_type, set()):
            continue

        if track_type == "flame":
            # Bursts that never exceed the hardware max on-time, cooldown between.
            max_on = float(constraint.get("max_on_time") or FLAME_MAX_ON_TIME)
            t = sec["start"]
            while t < sec["end"] - 0.05:
                burst = min(max_on, sec["end"] - t)
                if burst < 0.1:
                    break
                clips.append(_clip(track_type, cid, t, t + burst, min(base + 5, _pct(100 * cap)),
                                   sec, palette))
                cid += 1
                t += burst + FLAME_COOLDOWN
        elif track_type == "pump":
            # Beat-quantised, contiguous → full coverage of the timeline.
            bars = max(1, int((sec["end"] - sec["start"]) / max(bar, 0.5)))
            bd = (sec["end"] - sec["start"]) / bars
            for b in range(bars):
                s = round(sec["start"] + b * bd, 3)
                e = round(s + bd, 3)
                inten = min(_pct(base + rng.randint(-6, 6)), _pct(100 * cap))
                clips.append(_clip(track_type, cid, s, e, inten, sec, palette))
                cid += 1
        else:
            # lighting / fog / laser: one clip per (eligible) section.
            clips.append(_clip(track_type, cid, sec["start"], sec["end"], base, sec, palette))
            cid += 1

    return {
        "id": f"ai-track-{track_type}",
        "label": f"AI {_TRACK_LABEL.get(track_type, track_type.title())}",
        "type": track_type,
        "deviceId": device_id,
        "color": TRACK_COLORS.get(track_type, "#888888"),
        "clips": clips,
    }


def _clip(track_type, cid, start, end, intensity, sec, palette) -> dict:
    c = {
        "id": f"ai-{track_type}-{cid}",
        "start": round(start, 3),
        "end": round(end, 3),
        "intensity": _pct(intensity),
        "label": sec["label"],
    }
    if track_type == "lighting" and palette:
        c["color"] = palette[(cid) % len(palette)]
    return c


def _tracks_to_build(intent, cons: dict) -> list:
    """Which track types to choreograph: present 'always' types + requested,
    present effect types. Absent fixture types are never choreographed."""
    want = []
    for tt in cons.keys():
        if tt in _ALWAYS:
            # "no lights" / "without water" switch off an always-present type too.
            if intent.effects.get(_EFFECT_ALIAS.get(tt, tt), True) is False:
                continue
            want.append(tt)
        elif tt in _EFFECT_TYPES and intent.effects.get(tt, False):
            want.append(tt)
    want.sort(key=lambda t: _TRACK_ORDER.get(t, 9))
    return want


# ── The generator ──────────────────────────────────────────────────────────────
def _generic_constraints(intent: "ShowIntent", extra_effects=()) -> dict:
    """Constraints of a generic fountain, used when no fixtures are given: pump and
    lighting, plus every effect the prompt (or the caller) asks for."""
    types = ["pump", "lighting"] + [t for t in ("fog", "laser", "flame")
                                     if intent.effects.get(t) or t in extra_effects]
    return {t: {"present": True, "count": 1, "device_ids": [f"{t}-01"], "max_intensity": 1.0,
                "max_on_time": FLAME_MAX_ON_TIME if t == "flame" else None} for t in types}


def generate_show(prompt: str = "", fixtures: Optional[list] = None, *,
                  duration: Optional[float] = None, bpm: Optional[float] = None,
                  mood: Optional[str] = None, loop: bool = False,
                  effects: Optional[dict] = None) -> dict:
    """Generate a playable show.

    fixtures: the designed fixtures. When given, only types that have a fixture are
        choreographed and every clip respects the fixture limits. When None, a
        generic fountain is assumed.
    effects: explicit effect switches ({"flame": True, ...}) that override the prompt.
    """
    intent = interpret_prompt(prompt, duration=duration, bpm=bpm, mood=mood)
    for name, on in (effects or {}).items():
        if on is not None:
            intent.effects[name] = bool(on)
    fixture_mode = fixtures is not None
    cons = derive_constraints(fixtures) if fixture_mode else _generic_constraints(intent)
    seed = len(fixtures) if fixture_mode else "generic"
    rng = random.Random(f"{intent.prompt}|{intent.mood}|{seed}|{intent.bpm}|{intent.duration}")
    sections = _sections(intent.duration, intent.energy)

    warnings = []
    if fixture_mode:
        for tt in sorted(_EFFECT_TYPES):
            if intent.effects.get(tt) and tt not in cons:
                warnings.append(f"Prompt requested {tt} but no {tt} fixture is present — skipped.")

    build = _tracks_to_build(intent, cons)
    tracks = [_build_track(tt, sections, intent.bpm, intent.energy, intent.palette, cons[tt], rng)
              for tt in build]

    show = {"id": "ai-show", "name": intent.name, "bpm": round(intent.bpm, 1),
            "duration": round(intent.duration, 2), "loop": bool(loop)}
    return {
        "show": show,
        "timelineTracks": tracks,
        "sections": sections,
        "interpretation": {
            "source_prompt": intent.prompt, "mood": intent.mood, "energy": intent.energy,
            "bpm": round(intent.bpm, 1), "duration": round(intent.duration, 2),
            "palette": intent.palette, "effects": intent.effects, "name": intent.name,
            "matched_keywords": intent.matched_keywords,
        },
        "constraints": {tt: {"count": c["count"], "max_intensity": c["max_intensity"],
                             "max_on_time": c["max_on_time"]} for tt, c in cons.items()},
        "warnings": warnings,
        "revisions": [],
        "revisionCount": 0,
        "notes": show_notes(intent, tracks),
        "stats": {"track_count": len(tracks),
                  "clip_count": sum(len(t["clips"]) for t in tracks),
                  "section_count": len(sections),
                  "fixture_types": sorted(cons.keys())},
    }


_MOOD_DESCRIPTION = {
    "calm": "calm, flowing performance", "energetic": "high-energy performance",
    "dramatic": "dramatic, cinematic performance", "romantic": "soft, romantic performance",
    "playful": "playful, bouncy performance", "mysterious": "mysterious, atmospheric performance",
    "patriotic": "bold, celebratory performance",
}


def requested_effects(text: str) -> set:
    """Effects the prompt names explicitly ("with flames", "add lasers"), minus the
    negated ones ("no fire"). Mood defaults are NOT included."""
    p = str(text or "").lower()
    named = {e for e, kws in EFFECT_KEYWORDS.items() if any(k in p for k in kws)}
    negated = {e for e, kws in EFFECT_KEYWORDS.items()
               if any(f"no {k}" in p or f"without {k}" in p for k in kws)}
    return named - negated


def show_notes(intent: "ShowIntent", tracks: list) -> str:
    """A one-paragraph human summary of a generated show."""
    kinds = ", ".join(t["type"] for t in tracks) or "no"
    desc = _MOOD_DESCRIPTION.get(intent.mood, f"{intent.mood} performance")
    return (f"Generated {len(tracks)} tracks ({kinds}) for a {desc} at {intent.bpm:.0f} BPM "
            f"over {intent.duration:.0f} s, following an intro → peak → finale arc.")


# ── Prompt revisions ───────────────────────────────────────────────────────────
_REMOVE_VERBS = ("remove", "without", "drop", "kill", "get rid", "take out", "delete", "no ", "lose the")
_ADD_VERBS = ("add", "include", "bring in", "introduce", "with ", "throw in")


def _parse_revision(text: str) -> dict:
    import re
    p = str(text or "").lower()
    intent = {"scale": 1.0, "add": set(), "remove": set(), "bpm": None, "notes": []}

    if any(w in p for w in ("more energetic", "stronger", "intense", "bigger", "punchier",
                            "amplify", "more powerful", "hype", "crank", "louder", "wilder")):
        intent["scale"] = 1.25
    if any(w in p for w in ("calmer", "softer", "gentler", "calm", "quieter", "subtle",
                            "less intense", "tone down", "mellow", "relax", "chill")):
        intent["scale"] = 0.75

    # Parse per clause so "remove the flames and add lasers" is handled correctly.
    clauses = re.split(r"\band\b|[,;+]|\bthen\b|\bbut\b", p)
    for cl in clauses:
        remove_verb = any(v in cl for v in _REMOVE_VERBS)
        add_verb = any(v in cl for v in _ADD_VERBS)
        for eff, kws in EFFECT_KEYWORDS.items():
            tt = "pump" if eff == "water" else eff
            if any(k in cl for k in kws):
                if remove_verb:
                    intent["remove"].add(tt)
                elif add_verb:
                    intent["add"].add(tt)

    mm = re.search(r"(\d{2,3})\s*bpm", p)
    if mm:
        intent["bpm"] = float(mm.group(1))
    elif any(w in p for w in ("faster", "speed up", "quicker")):
        intent["bpm"] = "faster"
    elif any(w in p for w in ("slower", "slow it", "slow down")):
        intent["bpm"] = "slower"
    return intent


def revise_show(show: dict, revision_prompt: str, fixtures: Optional[list] = None) -> dict:
    """
    Apply a natural-language revision to an existing choreography show.
    Respects fixture constraints (cannot add a track with no fixture; clamps to
    max intensity). Records a revision-history entry.
    """
    show = {**show}
    tracks = [dict(t, clips=[dict(c) for c in t.get("clips", [])])
              for t in show.get("timelineTracks", [])]
    rev = _parse_revision(revision_prompt)
    cons = derive_constraints(fixtures) if fixtures is not None else {}
    changes, warnings = [], []

    # 1) Intensity scaling (clamped to fixture caps).
    if rev["scale"] != 1.0:
        for t in tracks:
            cap = float((cons.get(t["type"], {}) or {}).get("max_intensity", 1.0)) if cons else 1.0
            for c in t["clips"]:
                c["intensity"] = _pct(min(c["intensity"] * rev["scale"], 100 * cap))
        changes.append(("scaled intensity x%.2f" % rev["scale"]))

    # 2) Remove tracks.
    if rev["remove"]:
        before = {t["type"] for t in tracks}
        tracks = [t for t in tracks if t["type"] not in rev["remove"]]
        removed = before & rev["remove"]
        for tt in sorted(removed):
            changes.append("removed " + tt + " track")

    # 3) Add tracks (only if a fixture exists for the type).
    interp = show.get("interpretation", {}) or {}
    dur = float(show.get("show", {}).get("duration", interp.get("duration", 120)))
    bpm = float(show.get("show", {}).get("bpm", interp.get("bpm", 120)))
    energy = float(interp.get("energy", 0.7))
    palette = interp.get("palette", [])
    present = {t["type"] for t in tracks}
    for tt in sorted(rev["add"]):
        if tt in present:
            continue
        if fixtures is not None and tt not in cons:
            warnings.append(f"Cannot add {tt} — no {tt} fixture in the design.")
            continue
        constraint = cons.get(tt, {"max_intensity": 1.0, "device_ids": [], "count": 1,
                                   "max_on_time": FLAME_MAX_ON_TIME if tt == "flame" else None})
        rng = random.Random(f"add|{tt}|{revision_prompt}")
        tracks.append(_build_track(tt, _sections(dur, energy), bpm, energy, palette, constraint, rng))
        changes.append("added " + tt + " track")

    # 4) Tempo.
    if rev["bpm"] is not None:
        cur = float(show.get("show", {}).get("bpm", bpm))
        new = rev["bpm"] if isinstance(rev["bpm"], (int, float)) else (cur + 16 if rev["bpm"] == "faster" else max(50, cur - 16))
        show.setdefault("show", {})["bpm"] = round(new, 1)
        changes.append("bpm → %.0f" % new)

    if not changes:
        warnings.append("No actionable revision detected in the prompt.")

    show["timelineTracks"] = tracks
    history = list(show.get("revisions", []))
    n = len(history) + 1
    history.append({"n": n, "prompt": revision_prompt, "changes": changes, "warnings": warnings})
    show["revisions"] = history
    show["revisionCount"] = n
    show["warnings"] = warnings
    show["stats"] = {"track_count": len(tracks),
                     "clip_count": sum(len(t["clips"]) for t in tracks),
                     "revision": n}
    return show
