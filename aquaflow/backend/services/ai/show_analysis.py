"""
services/ai/show_analysis.py — parameter-based song analysis and show suggestions.

  * AudioAnalyzer.analyze_from_params: a musical structure (sections, beats, key,
    energy profile) from bpm / duration / mood, used by the learning generator and
    POST /api/ai/analyze-params;
  * SuggestionEngine: improvement suggestions for an existing show (/api/ai/enhance).

Show generation itself lives in services/ai/show_generator.py (one engine). This
module used to carry a second, older generator (ChoreographyGenerator); it was
merged into show_generator.
"""
import re
import json
import math
import random
import asyncio
import hashlib
from dataclasses import dataclass, field
from typing import Optional


# ── Data structures ────────────────────────────────────────────────────────────

@dataclass
class Beat:
    time: float
    strength: float  # 0.0 - 1.0
    type: str        # kick | snare | hihat | downbeat

@dataclass
class Section:
    start: float
    end: float
    label: str       # intro | verse | chorus | bridge | outro | drop
    energy: float    # 0.0 - 1.0

@dataclass
class AudioAnalysis:
    bpm: float
    beats: list[Beat]
    sections: list[Section]
    duration: float
    key: str
    mood: str        # energetic | calm | dramatic | playful | cinematic
    bass_profile: list[float]   # energy per second
    treble_profile: list[float]

# ── Beat & Audio Analyzer ──────────────────────────────────────────────────────

class AudioAnalyzer:
    """
    Audio analysis engine.
    In production: uses librosa for real audio files.
    Currently provides deterministic analysis from BPM + duration parameters,
    and stub analysis for uploaded files.
    """

    def analyze_from_params(self, bpm: float, duration: float, mood: str = "energetic") -> AudioAnalysis:
        """Generate a synthetic audio analysis from BPM and duration"""
        beat_interval = 60.0 / bpm
        beats = []
        t = 0.0
        beat_num = 0
        while t < duration:
            # Determine beat type
            bar_pos = beat_num % 4
            if bar_pos == 0:
                btype = "downbeat"
                strength = 1.0
            elif bar_pos == 2:
                btype = "snare"
                strength = 0.8
            else:
                btype = "hihat"
                strength = 0.4 + random.random() * 0.2

            beats.append(Beat(time=round(t, 3), strength=strength, type=btype))
            t += beat_interval
            beat_num += 1

        sections = self._generate_sections(duration, mood)
        bass_profile  = self._generate_energy_profile(duration, sections, "bass")
        treble_profile = self._generate_energy_profile(duration, sections, "treble")

        moods = {
            "energetic": ("A minor", "energetic"),
            "calm":      ("C major", "calm"),
            "dramatic":  ("D minor", "dramatic"),
            "cinematic": ("G minor", "cinematic"),
            "playful":   ("E major", "playful"),
        }
        key, detected_mood = moods.get(mood, ("A minor", mood))

        return AudioAnalysis(
            bpm=bpm,
            beats=beats,
            sections=sections,
            duration=duration,
            key=key,
            mood=detected_mood,
            bass_profile=bass_profile,
            treble_profile=treble_profile,
        )

    def _generate_sections(self, duration: float, mood: str) -> list[Section]:
        """Divide show into musical sections"""
        if duration <= 60:
            structure = [
                ("intro",  0.0,  0.15, 0.3),
                ("verse",  0.15, 0.45, 0.6),
                ("chorus", 0.45, 0.75, 1.0),
                ("outro",  0.75, 1.0,  0.4),
            ]
        else:
            structure = [
                ("intro",   0.0,   0.10,  0.3),
                ("verse",   0.10,  0.25,  0.5),
                ("chorus",  0.25,  0.40,  0.9),
                ("verse",   0.40,  0.55,  0.55),
                ("drop",    0.55,  0.70,  1.0),
                ("bridge",  0.70,  0.82,  0.7),
                ("finale",  0.82,  0.93,  1.0),
                ("outro",   0.93,  1.0,   0.3),
            ]

        sections = []
        for label, start_pct, end_pct, energy in structure:
            sections.append(Section(
                start=round(start_pct * duration, 1),
                end=round(end_pct * duration, 1),
                label=label,
                energy=energy,
            ))
        return sections

    def _generate_energy_profile(self, duration: float, sections: list[Section], freq_type: str) -> list[float]:
        """Generate per-second energy profile"""
        profile = []
        for sec in range(int(duration)):
            # Find which section this second falls in
            section = next((s for s in sections if s.start <= sec < s.end), None)
            base = section.energy if section else 0.5
            # Add some variation
            noise = math.sin(sec * 0.7) * 0.1 + math.sin(sec * 1.3) * 0.05
            if freq_type == "bass":
                val = base * 0.9 + noise
            else:
                val = base * 0.7 + abs(noise) * 1.5
            profile.append(round(max(0.0, min(1.0, val)), 3))
        return profile


# ── Suggestion Engine ──────────────────────────────────────────────────────────

class SuggestionEngine:
    """Analyzes an existing show and suggests improvements"""

    def suggest(self, tracks: list, bpm: float) -> list[str]:
        suggestions = []
        track_types = {t["type"] for t in tracks}

        if "flame" not in track_types:
            suggestions.append("Add flame bursts at chorus sections for dramatic effect")
        if "fog" not in track_types:
            suggestions.append("Add atmospheric fog during intro and outro sections")
        if "laser" not in track_types:
            suggestions.append("Laser beams during high-energy sections would enhance visual impact")

        for track in tracks:
            if track["type"] == "pump" and track.get("clips"):
                intensities = [c["intensity"] for c in track["clips"]]
                if max(intensities) < 80:
                    suggestions.append(f"Increase pump intensity peaks — current max is {max(intensities)}%")
                if min(intensities) > 50:
                    suggestions.append("Add low-intensity resting phases between pump bursts for contrast")

        if bpm > 140:
            suggestions.append("High BPM detected — consider using 1/8 note valve patterns for tight sync")
        elif bpm < 80:
            suggestions.append("Slow tempo — long flowing water arcs will suit this BPM well")

        suggestions.append("Enable energy optimization to reduce pump idle consumption by ~15-20%")
        return suggestions[:6]  # Return top 6


# ── Module singletons ──────────────────────────────────────────────────────────
analyzer  = AudioAnalyzer()
suggester = SuggestionEngine()
