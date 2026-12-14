"""The exact beat grid of a song with a steady tempo (a drum machine, a click track), for shows
whose water must move on the beat.
    python -I analyze-song-grid.py <audio file> <grid.json> [bpm from] [bpm to]
Needs ffmpeg on PATH, numpy, scipy, soundfile.

A beat tracker follows every beat on its own and jitters by tens of milliseconds, and its tempo
is an average. Here the tempo is searched as ONE number for the whole song (a comb laid over the
onsets: 0.01 BPM wrong is 150 ms after five minutes, so the comb is very sharp), then the place
of the beat inside that period is taken from where the drums' attack is steepest. The result says
how far the grid drifts over the song (a steady song: a few ms; a live band: do not use this).

grid.json   bpm, beatPeriod, phase (time of beat 0), drift, and for every beat: time, kick (the
            low end jumping up on it), low / voice / full loudness, each 0..1 of the song's
            95th percentile.
Printed     one character per beat for kick, low, voice and full loudness: read the bar length
            and the song's parts from the columns that repeat.
"""
import json, os, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfiltfilt

src, out = sys.argv[1], sys.argv[2]
lo_bpm, hi_bpm = float(sys.argv[3]) if len(sys.argv) > 3 else 70.0, float(sys.argv[4]) if len(sys.argv) > 4 else 180.0
SR = 44100
wav = os.path.join(tempfile.mkdtemp(), "s.wav")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-ac", "1", "-ar", str(SR), wav], check=True)
y, sr = sf.read(wav, dtype="float32")
dur = len(y) / sr

# Onset strength, 172 values a second: the rise of the log spectrum.
HOP, NFFT = 256, 1024
fr = np.lib.stride_tricks.sliding_window_view(np.pad(y, (NFFT // 2, NFFT)), NFFT)[::HOP][: len(y) // HOP]
logS = np.log1p(np.abs(np.fft.rfft(fr * np.hanning(NFFT).astype(np.float32), axis=1)) * 20)
flux = np.maximum(np.diff(logS, axis=0, prepend=logS[:1]), 0).sum(1)
flux = np.convolve(flux, np.hanning(5) / np.hanning(5).sum(), mode="same")
tf = np.arange(len(flux)) * HOP / sr
loud = flux > np.percentile(flux, 40)

def comb(period, t0=0.0, t1=dur, phases=48):
    best = (-1.0, 0.0)
    for ph in np.linspace(0, period, phases, endpoint=False):
        s = np.interp(np.arange(t0 + ph, t1, period), tf, flux).mean()
        if s > best[0]: best = (s, ph)
    return best

# 1. The tempo: coarse, then fine around the best.
coarse = max((comb(60 / b)[0], b) for b in np.arange(lo_bpm, hi_bpm, 0.05))[1]
bpm = max((comb(60 / b)[0], b) for b in np.arange(coarse - 0.06, coarse + 0.06, 0.002))[1]
if abs(bpm - round(bpm)) < 0.02: bpm = float(round(bpm))            # a machine tempo is a round number
P = 60 / bpm

# 2. The beat's place: fold the fast loudness envelope over one beat; of its steepest rises
#    (the drum attacks) the beat is the one where the low end jumps up: the kick drum.
def env(sig, ms): n = max(1, int(sr * ms / 1000)); return np.sqrt(np.convolve(sig ** 2, np.ones(n) / n, mode="same"))
hi = env(sosfiltfilt(butter(4, 2000, "high", fs=sr, output="sos"), y), 3)
low = env(sosfiltfilt(butter(4, 110, "low", fs=sr, output="sos"), y), 10)
t = np.arange(len(y)) / sr
bins = int(round(P * 1000))
fold = np.bincount(np.minimum(bins - 1, ((t % P) / P * bins).astype(int)), weights=hi, minlength=bins)
rise = np.diff(np.convolve(np.concatenate([fold[-4:], fold, fold[:4]]), np.ones(5) / 5, mode="same"))[3:3 + bins]
peaks = sorted((i for i in range(bins) if rise[i] >= rise[i - 1] and rise[i] > rise[(i + 1) % bins] and rise[i] > 0.25 * rise.max()), key=lambda i: -rise[i])
attacks = []
for i in peaks:
    if all(min(abs(i - j), bins - abs(i - j)) > 30 for j in attacks): attacks.append(i)
def kick_at(ph):
    b = np.arange(ph + P, dur - P, P)
    idx = lambda x: np.clip((x * sr).astype(int), 0, len(low) - 1)
    return float(np.maximum(0, low[idx(b + 0.08)] - low[idx(b - 0.05)]).mean())
phase = max(attacks[:6], key=lambda i: kick_at(i / 1000)) / 1000 - 0.002
print("drum attacks inside the beat (ms, kick strength):", [(i, round(kick_at(i / 1000) / max(1e-9, max(kick_at(j / 1000) for j in attacks[:6])), 2)) for i in sorted(attacks[:6])])

# 3. Drift: the comb's best place in every stretch of 32 beats against the whole song's.
ref = comb(P, phases=280)[1]
drift = []
for w in np.arange(0, dur - 32 * P, 32 * P):
    offs = np.arange(-0.08, 0.08, 0.004)
    sc = [np.interp(np.arange(ref + o + np.ceil((w - ref) / P) * P, w + 32 * P, P), tf, flux).mean() for o in offs]
    if max(sc) > 1.5 * np.median(flux): drift.append(float(offs[int(np.argmax(sc))]))
drift_ms = round(float(np.ptp(drift)) * 1000) if drift else None

# 4. Every beat.
voc = env(sosfiltfilt(butter(4, [300, 3000], "band", fs=sr, output="sos"), y), 10)
full = env(y, 10)
seg = lambda e, a, b: float(e[max(0, int(a * sr)):max(1, int(b * sr))].mean())
rows = []
for n in range(int((dur - phase) / P)):
    t0 = phase + n * P
    rows.append({"n": n, "t": round(t0, 4), "kick": seg(low, t0 + 0.02, t0 + 0.14) - seg(low, t0 - 0.10, t0 - 0.01),
                 "low": seg(low, t0, t0 + P), "voice": seg(voc, t0, t0 + P), "full": seg(full, t0, t0 + P)})
for k in ["kick", "low", "voice", "full"]:
    m = np.percentile([r[k] for r in rows], 95) or 1
    for r in rows: r[k] = round(min(1.5, max(0, r[k]) / m), 2)
json.dump({"source": os.path.basename(src), "duration": round(dur, 3), "bpm": bpm, "beatPeriod": P, "phase": round(phase, 4),
           "driftMs": drift_ms, "beats": rows}, open(out, "w"))
print(f"{bpm} BPM · beat {P * 1000:.2f} ms · beat 0 at {phase:.3f} s · drift over the song {drift_ms} ms · {len(rows)} beats")
ch = lambda v: " .:-=+*#%@"[min(9, int(v * 9))]
W = int(sys.argv[5]) if len(sys.argv) > 5 else 24
for a in range(0, len(rows), W):
    r = rows[a:a + W]
    print(f"{a:4d} {r[0]['t']:7.2f}  kick {''.join(ch(x['kick']) for x in r):{W}}  low {''.join(ch(x['low']) for x in r):{W}}  voice {''.join(ch(x['voice']) for x in r):{W}}  full {''.join(ch(x['full']) for x in r)}")
