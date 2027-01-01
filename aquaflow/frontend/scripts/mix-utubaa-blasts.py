"""Mix the air-shooter blasts of the Utubaa show into its song.

  python mix-utubaa-blasts.py <song> <blasts.json from build-utubaa-f1.mjs> <out.mp3>

Every blast starts exactly when its shooters fire. Side blasts sound from their side and a little
lighter; the 30 m centre blasts are deeper. Uses the made-up (not sampled) shot of mix-blast-sound.py.
"""
import importlib.util
import json
import os
import subprocess
import sys

import numpy as np

spec = importlib.util.spec_from_file_location("blast_sound", os.path.join(os.path.dirname(os.path.abspath(__file__)), "mix-blast-sound.py"))
bs = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bs)
RATE = bs.RATE

song, blasts, out = sys.argv[1:4]
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", song, "-f", "f32le", "-ac", "2", "-ar", str(RATE), "-"], check=True, capture_output=True).stdout
mix = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)
moments = {}
for s in json.load(open(blasts, encoding="utf-8")):
    moments.setdefault(s["t"], []).append(s)

duck = np.ones(len(mix))
add = np.zeros_like(mix)
for k, (t, groups) in enumerate(sorted(moments.items())):
    a = int(round(t * RATE))
    big = [g for g in groups if g["big"]]
    sides = [g for g in groups if not g["big"]]
    parts = []
    if big:                                                     # lower and longer: played a fifth slower
        b = bs.blast(len(big), 3.3, seed=40 + k)
        n = int(len(b) * 1.4)
        parts.append((np.stack([np.interp(np.arange(n) / 1.4, np.arange(len(b)), b[:, c]) for c in (0, 1)], 1), 0.0, 0.8))
    for g in sides:
        parts.append((bs.blast(g["n"], 4.4, seed=80 + 3 * k + (g["pan"] > 0)), g["pan"], 1.15))
    gain = 1 / len(parts) ** 0.2
    for b, pan, level in parts:
        m = min(len(b), len(mix) - a)
        add[a:a + m, 0] += b[:m, 0] * level * gain * min(1, 1 - pan * 0.8)
        add[a:a + m, 1] += b[:m, 1] * level * gain * min(1, 1 + pan * 0.8)
    m = min(int(1.6 * RATE), len(mix) - a)
    duck[a:a + m] = np.minimum(duck[a:a + m], 1 - 0.6 * np.exp(-np.arange(m) / (0.4 * RATE)))   # the song steps back for a moment
mix = mix * duck[:, None] + add
over = np.abs(mix) > 0.8
mix[over] = np.sign(mix[over]) * (0.8 + 0.19 * np.tanh((np.abs(mix[over]) - 0.8) / 0.19))
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ac", "2", "-ar", str(RATE), "-i", "-", "-c:a", "libmp3lame", "-b:a", "256k", out],
               input=(mix * 32767).astype("<i2").tobytes(), check=True)
print(f"{len(moments)} blast moments at {sorted(moments)}; {len(mix) / RATE:.1f} s")
