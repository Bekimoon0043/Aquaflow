"""A song bar by bar, for choreographing a show by its musical parts (not only its beats).
    python -I analyze-song-bars.py <audio file> <analysis.json from analyze-song.py> <bars.json> <envelope.json>
Needs ffmpeg on PATH, numpy, soundfile.
  bars.json      rows: one per bar - time, energy in five bands (sub bass, low mid, voice, presence,
                 air; each 0..1 of the song's 95th percentile), onset flux, tonality, and the bar's
                 loudness in eight slices. Printed as a table: bass gone = a calm part, voice and
                 presence high = sung chorus, bass high with less voice = an instrumental groove.
  envelope.json  loudness ten times a second: melody (400 Hz - 6 kHz), total, bass - for patterns
                 whose water follows the tune (field.music).
"""
import json, subprocess, sys, tempfile, os
import numpy as np, soundfile as sf

src, ana, out_bars, out_env = sys.argv[1], json.load(open(sys.argv[2])), sys.argv[3], sys.argv[4]
SR, HOP, NFFT = 22050, 512, 4096
wav = os.path.join(tempfile.mkdtemp(), "s.wav")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-ac", "1", "-ar", str(SR), wav], check=True)
y, sr = sf.read(wav, dtype="float32")
fr = np.lib.stride_tricks.sliding_window_view(np.pad(y, (0, NFFT)), NFFT)[::HOP][: len(y) // HOP]
S = np.abs(np.fft.rfft(fr * np.hanning(NFFT).astype(np.float32), axis=1))
f = np.fft.rfftfreq(NFFT, 1 / sr); rate = sr / HOP
band = lambda a, b: (S[:, (f >= a) & (f < b)] ** 2).sum(axis=1)
B = {"sub": band(30, 120), "lowmid": band(120, 400), "voc": band(400, 2500), "pres": band(2500, 6000), "air": band(6000, 11000)}
tot = (S ** 2).sum(axis=1)
logS = np.log1p(S * 5)
flux = np.maximum(np.diff(logS, axis=0, prepend=logS[:1]), 0).sum(axis=1)
vb = S[:, (f >= 300) & (f < 3000)] + 1e-9
flat = np.exp(np.log(vb).mean(axis=1)) / vb.mean(axis=1)          # low = tonal (a voice, a melody)

bars = list(ana["bars"]) + [len(y) / sr]
seg = lambda x, a, b: x[int(a * rate): max(int(a * rate) + 1, int(b * rate))]
rows = []
for k, (a, b) in enumerate(zip(bars[:-1], bars[1:])):
    r = {"bar": k, "t": round(a, 3)}
    for n, v in B.items(): r[n] = float(seg(v, a, b).mean())
    r["rms"] = float(seg(tot, a, b).mean()); r["flux"] = float(seg(flux, a, b).mean()); r["flat"] = round(float(seg(flat, a, b).mean()), 3)
    r["shape"] = [float(s.mean()) for s in np.array_split(seg(tot, a, b), 8)]
    rows.append(r)
top = max(max(r["shape"]) for r in rows) or 1
for r in rows: r["shape"] = [round(v / top, 2) for v in r["shape"]]
for n in ["sub", "lowmid", "voc", "pres", "air", "rms", "flux"]:
    m = np.percentile([r[n] for r in rows], 95) or 1
    for r in rows: r[n] = round(min(1.2, r[n] / m), 2)
for r in rows:
    print(f'{r["bar"]:3d} {r["t"]:7.2f}  bass {r["sub"]:.2f}  low-mid {r["lowmid"]:.2f}  voice {r["voc"]:.2f}  presence {r["pres"]:.2f}  air {r["air"]:.2f}  flux {r["flux"]:.2f}  flat {r["flat"]:.3f}')
json.dump({"rows": rows}, open(out_bars, "w"))

def envelope(x):
    e = np.sqrt(np.convolve(x, np.ones(8) / 8, mode="same"))
    t = np.arange(len(e)) / rate
    e = np.interp(np.arange(0, t[-1], 0.1), t, e)
    return (e / (np.percentile(e, 97) or 1)).clip(0, 1.5).round(3).tolist()
json.dump({"rate": 10, "melody": envelope(B["voc"] + B["pres"]), "total": envelope(tot), "bass": envelope(B["sub"])}, open(out_env, "w"))
