"""Mix an air-shooter blast into a song at chosen bars, so the shots are heard when they fire.

  python -I mix-blast-sound.py <song audio> <analysis.json> <bars: 4,23,42> <out.m4a> <out blasts.json> [shooters=6]

<analysis.json> is analyze-song.py's (its `bars` are the bar lines in seconds). The blast is made
here, not sampled: a crack, a deep thump, the rush of compressed air and of the water column, and
a few seconds later the water falling back. All shooters fire together, a few milliseconds apart
as six valves do. The song is turned down under each blast for a moment, and the mix is limited,
so the blast is loud without clipping. <out blasts.json> lists the times for the show script
(program-crossed-spires-f2-music.mjs), which fires the shooters exactly there.
Needs ffmpeg and numpy.
"""
import json
import subprocess
import sys

import numpy as np

RATE = 44100


def band(noise, lo, hi):
    """White noise kept between lo and hi Hz (soft edges)."""
    spec = np.fft.rfft(noise)
    f = np.fft.rfftfreq(len(noise), 1 / RATE)
    gain = 1 / (1 + (lo / np.maximum(f, 1e-6)) ** 6) / (1 + (f / hi) ** 6)
    out = np.fft.irfft(spec * gain, len(noise))
    return out / (np.max(np.abs(out)) or 1)


def one_shot(rng, fall_s):
    """One shooter, mono, peak about 1: the shot, and the water coming down fall_s later."""
    n = int(RATE * (fall_s + 2.2))
    t = np.arange(n) / RATE
    noise = rng.standard_normal(n)
    crack = band(noise, 1800, 9000) * np.exp(-t / 0.012)
    sweep = 2 * np.pi * np.cumsum(38 + 70 * np.exp(-t / 0.07)) / RATE          # 108 Hz falling to 38 Hz
    thump = np.tanh(2.2 * np.sin(sweep)) * np.exp(-t / 0.28)
    air = band(rng.standard_normal(n), 350, 6500) * (1 - np.exp(-t / 0.004)) * (0.7 * np.exp(-t / 0.3) + 0.3 * np.exp(-t / 0.9))
    column = band(rng.standard_normal(n), 90, 1600) * (1 - np.exp(-t / 0.05)) * np.exp(-t / 0.7)
    rain = band(rng.standard_normal(n), 1200, 7500) * np.exp(-0.5 * ((t - fall_s) / 0.55) ** 2)
    return 0.6 * crack + 0.9 * thump + 1.0 * air + 0.9 * column + 0.12 * rain


def blast(shooters, fall_s, seed=7):
    """All shooters together, stereo: each a little off in time, level and place."""
    rng = np.random.default_rng(seed)
    n = int(RATE * (fall_s + 2.3))
    out = np.zeros((n, 2))
    for k in range(shooters):
        shot = one_shot(rng, fall_s + rng.uniform(-0.12, 0.12))
        at = int(RATE * rng.uniform(0, 0.014)) if k else 0
        pan = (k + 0.5) / shooters                                           # left … right
        level = rng.uniform(0.85, 1.0)
        m = min(len(shot), n - at)
        out[at:at + m, 0] += shot[:m] * level * np.cos(pan * np.pi / 2)
        out[at:at + m, 1] += shot[:m] * level * np.sin(pan * np.pi / 2)
    # Pressed together like a real bang close by: the body is as loud as the first crack.
    out = np.tanh(3.0 * out / np.max(np.abs(out)))
    return out / np.max(np.abs(out))


def main():
    song, analysis, bars, out, out_json = sys.argv[1:6]
    shooters = int(sys.argv[6]) if len(sys.argv) > 6 else 6
    lines = json.load(open(analysis, encoding="utf-8"))["bars"]
    bars = [int(b) for b in bars.split(",")]
    times = [round(lines[b], 3) for b in bars]

    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", song, "-f", "f32le", "-ac", "2", "-ar", str(RATE), "-"],
                         check=True, capture_output=True).stdout
    mix = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)
    peak = float(np.max(np.abs(mix)))
    rms = float(np.sqrt(np.mean(mix ** 2)))

    fall_s = 3.1                                # 12 m up and down again
    shot = blast(shooters, fall_s) * 0.98       # as loud as the file allows
    duck = np.ones(len(mix))
    for t in times:
        a = int(t * RATE)
        n = int(1.6 * RATE)
        env = 1 - 0.7 * np.exp(-np.arange(n) / (0.4 * RATE))                 # the song at 30 %, back in about a second
        m = min(n, len(mix) - a)
        duck[a:a + m] = np.minimum(duck[a:a + m], env[:m])
    mix *= duck[:, None]
    for t in times:
        a = int(t * RATE)
        m = min(len(shot), len(mix) - a)
        mix[a:a + m] += shot[:m]
    # Soft limiter: untouched below 0.8, rounded off above it, never past 0.99.
    over = np.abs(mix) > 0.8
    mix[over] = np.sign(mix[over]) * (0.8 + 0.19 * np.tanh((np.abs(mix[over]) - 0.8) / 0.19))

    pcm = (mix * 32767).astype("<i2").tobytes()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ac", "2", "-ar", str(RATE), "-i", "-",
                    "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out], input=pcm, check=True)
    json.dump({"bars": bars, "times": times, "shooters": shooters, "fallS": fall_s}, open(out_json, "w", encoding="utf-8"), indent=1)
    print(f"song peak {peak:.2f} rms {rms:.3f}, {len(times)} blasts of {shooters} shooters at {times}, mix peak {np.max(np.abs(mix)):.2f} -> {out}")


if __name__ == "__main__":
    main()
