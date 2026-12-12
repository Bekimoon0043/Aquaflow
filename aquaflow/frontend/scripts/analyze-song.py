"""Beat, tempo, sections and energy drops of a song, for programming a fountain show.
    python -I analyze-song.py <audio file> <out.json>
Needs ffmpeg on PATH, numpy, scipy, soundfile. Pure DSP (no librosa):
  tempo   autocorrelation of the spectral-flux onset curve, 60-190 BPM, with a mild prior
          round 115 BPM so half / double tempo aliases resolve to the danceable one
  beats   dynamic-programming beat tracker (Ellis 2007) on the onset curve
  bars    4 beats; the downbeat phase is the one whose beats carry the most bass onsets
  energy  RMS and bass / mid / high band energy per bar, normalised 0..1 over the song
  sections  novelty (checkerboard kernel) on bar-synchronous band features, boundaries on bars
  drops   bars where the energy jumps up by a large step after a quieter stretch;
  breakdowns  bars where it falls away
"""
import json, subprocess, sys, tempfile, os
import numpy as np
import soundfile as sf
from scipy import signal
from scipy.ndimage import uniform_filter1d

src, out = sys.argv[1], sys.argv[2]
SR, HOP, NFFT = 22050, 256, 2048
wav = os.path.join(tempfile.mkdtemp(), "song.wav")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-ac", "1", "-ar", str(SR), wav], check=True)
y, sr = sf.read(wav, dtype="float32")
duration = len(y) / sr
rate = sr / HOP

# ---- spectrogram, band energies, onset curve
frames = np.lib.stride_tricks.sliding_window_view(np.pad(y, (0, NFFT)), NFFT)[::HOP][: len(y) // HOP]
spec = np.abs(np.fft.rfft(frames * np.hanning(NFFT).astype(np.float32), axis=1))
freqs = np.fft.rfftfreq(NFFT, 1 / sr)
edges = np.geomspace(40, 10000, 25)
bands = np.stack([spec[:, (freqs >= a) & (freqs < b)].sum(axis=1) for a, b in zip(edges[:-1], edges[1:])], axis=1)
logb = np.log1p(bands * 10)
flux = np.maximum(np.diff(logb, axis=0, prepend=logb[:1]), 0).sum(axis=1)
flux = flux - uniform_filter1d(flux, int(rate * 0.5))
flux = np.maximum(flux, 0); flux /= flux.std() + 1e-9
bass = spec[:, (freqs >= 30) & (freqs < 150)].sum(axis=1)
mid = spec[:, (freqs >= 150) & (freqs < 2500)].sum(axis=1)
high = spec[:, (freqs >= 2500)].sum(axis=1)
bass_on = np.maximum(np.diff(np.log1p(bass), prepend=0), 0)
rms = np.sqrt((frames ** 2).mean(axis=1))

# ---- tempo
ac = np.correlate(flux, flux, "full")[len(flux) - 1:]
cands = []
for bpm in np.arange(60, 190.01, 0.1):
    lag = 60 / bpm * rate
    i = int(lag); f = lag - i
    v = ac[i] * (1 - f) + ac[i + 1] * f
    prior = np.exp(-0.5 * (np.log2(bpm / 115) / 0.9) ** 2)
    cands.append((v * prior, bpm, v))
cands.sort(reverse=True)
bpm = round(float(cands[0][1]), 1)
period = 60 / bpm * rate

# ---- beat tracking (DP)
tight = 100.0
score = flux.copy(); back = np.full(len(flux), -1)
lo, hi = int(period * 0.5), int(period * 2)
for t in range(hi, len(flux)):
    prev = np.arange(t - hi, t - lo)
    pen = -tight * (np.log((t - prev) / period)) ** 2
    j = np.argmax(score[prev] + pen)
    score[t] = flux[t] + score[prev[j]] + pen[j]; back[t] = prev[j]
t = int(np.argmax(score[-int(period * 2):])) + len(score) - int(period * 2)
beats = []
while t >= 0:
    beats.append(t); t = back[t]
beats = np.array(beats[::-1])
beat_times = beats / rate

# ---- downbeat phase (4/4): the phase whose beats have the most bass onset
def strength(idx): return np.array([bass_on[max(0, b - 2): b + 3].max() for b in idx])
bs = strength(beats)
phase = int(np.argmax([bs[p::4].mean() for p in range(4)]))
bar_starts = beat_times[phase::4]

# ---- per-bar features
def seg_mean(x, a, b):
    i, j = int(a * rate), max(int(a * rate) + 1, int(b * rate)); return float(x[i:j].mean())
bars = list(bar_starts) + [duration]
feat, energy = [], []
for a, b in zip(bars[:-1], bars[1:]):
    feat.append(logb[int(a * rate): max(int(a * rate) + 1, int(b * rate))].mean(axis=0))
    energy.append([seg_mean(rms, a, b), seg_mean(bass, a, b), seg_mean(mid, a, b), seg_mean(high, a, b), seg_mean(flux, a, b)])
feat = np.array(feat); energy = np.array(energy)
norm = lambda v: (v - np.percentile(v, 5)) / (np.percentile(v, 95) - np.percentile(v, 5) + 1e-9)
E = np.clip(np.stack([norm(energy[:, k]) for k in range(5)], axis=1), 0, 1)
level = np.clip(0.45 * E[:, 0] + 0.25 * E[:, 1] + 0.15 * E[:, 3] + 0.15 * E[:, 4], 0, 1)

# ---- sections: checkerboard novelty on bar features
F = (feat - feat.mean(0)) / (feat.std(0) + 1e-9)
S = F @ F.T / F.shape[1]
K = 4
ker = np.kron(np.array([[1, -1], [-1, 1]]), np.ones((K, K)))
nov = np.zeros(len(F))
for i in range(K, len(F) - K):
    nov[i] = (S[i - K:i + K, i - K:i + K] * ker).sum()
nov = np.maximum(nov, 0); nov /= nov.max() + 1e-9
lvl_s = uniform_filter1d(level, 2)
jump = np.abs(np.diff(lvl_s, prepend=lvl_s[0]))
combo = nov + 0.8 * jump / (jump.max() + 1e-9)
pk, _ = signal.find_peaks(combo, distance=4, prominence=0.15)
bounds = [0] + [int(p) for p in pk if 2 <= p <= len(F) - 2] + [len(F)]
sections = []
for a, b in zip(bounds[:-1], bounds[1:]):
    lv = float(level[a:b].mean())
    sections.append({"start": round(float(bars[a]), 3), "end": round(float(bars[b]), 3), "bars": b - a,
                     "energy": round(lv, 3), "bass": round(float(E[a:b, 1].mean()), 3), "high": round(float(E[a:b, 3].mean()), 3)})
for i, s in enumerate(sections):
    s["level"] = "low" if s["energy"] < 0.33 else "mid" if s["energy"] < 0.62 else "high"
    prev = sections[i - 1]["energy"] if i else 0
    s["change"] = round(s["energy"] - prev, 3)

# ---- drops (energy comes in) and breakdowns (energy falls away), per bar
win = 4
drops, breaks = [], []
for i in range(win, len(level) - 2):
    before, after = level[i - win:i].mean(), level[i:i + 2].mean()
    if after - before > 0.28 and level[i] >= 0.55: drops.append(i)
    if before - after > 0.28 and level[i] <= 0.45: breaks.append(i)
def thin(ix):
    outl = []
    for i in ix:
        if not outl or i - outl[-1] > 4: outl.append(i)
    return outl
drops = [{"time": round(float(bars[i]), 3), "bar": i, "from": round(float(level[i - win:i].mean()), 3), "to": round(float(level[i:i + 2].mean()), 3)} for i in thin(drops)]
breaks = [{"time": round(float(bars[i]), 3), "bar": i, "from": round(float(level[i - win:i].mean()), 3), "to": round(float(level[i:i + 2].mean()), 3)} for i in thin(breaks)]

# strong hits (big bass onsets) for accents
hit_frames, _ = signal.find_peaks(bass_on, distance=int(rate * 0.25), height=np.percentile(bass_on, 99.3))
result = {
    "source": os.path.basename(src), "duration": round(duration, 3), "bpm": bpm,
    "tempoCandidates": [{"bpm": round(float(c[1]), 1), "score": round(float(c[0] / cands[0][0]), 3)} for c in cands[:40:8]],
    "beatPeriod": round(60 / bpm, 4), "beats": [round(float(t), 3) for t in beat_times],
    "downbeatPhase": phase, "bars": [round(float(t), 3) for t in bar_starts],
    "barEnergy": [round(float(v), 3) for v in level],
    "sections": sections, "drops": drops, "breakdowns": breaks,
    "hits": [round(float(f / rate), 3) for f in hit_frames],
}
json.dump(result, open(out, "w"), indent=1)
print(f"{duration:.1f} s  {bpm} BPM  {len(beat_times)} beats  {len(bar_starts)} bars  downbeat phase {phase}")
print("sections:")
for s in sections:
    print(f"  {s['start']:7.2f}-{s['end']:7.2f}  {s['bars']:3d} bars  energy {s['energy']:.2f} ({s['level']}, {s['change']:+.2f})  bass {s['bass']:.2f} high {s['high']:.2f}")
print("drops:", [(d["time"], d["from"], d["to"]) for d in drops])
print("breakdowns:", [(d["time"], d["from"], d["to"]) for d in breaks])
print("hits:", len(result["hits"]))
