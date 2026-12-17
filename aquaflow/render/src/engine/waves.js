// Pool surface: wave slopes from a wind spectrum, animated by an inverse FFT (Tessendorf), two
// patch sizes. The shader gets slopes and squared slopes with mip maps, so waves too small for a
// pixel become a slope variance (Olano & Baker's LEAN mapping, Bruneton's ocean lighting).

const N = 128;

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** In-place radix-2 complex FFT (inverse, unnormalised) of one line with stride. */
export function makeFft(n) {
  const bits = Math.log2(n) | 0, rev = new Uint32Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = Math.sin((2 * Math.PI * i) / n); }
  const ar = new Float64Array(n), ai = new Float64Array(n);
  return (re, im, off, stride) => {
    for (let i = 0; i < n; i++) { const j = off + rev[i] * stride; ar[i] = re[j]; ai[i] = im[j]; }
    for (let len = 2; len <= n; len <<= 1) {
      const h = len >> 1, step = n / len;
      for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) {
        const c = cos[k * step], s = sin[k * step], a = i + k, b = a + h;
        const xr = ar[b] * c - ai[b] * s, xi = ar[b] * s + ai[b] * c;
        ar[b] = ar[a] - xr; ai[b] = ai[a] - xi; ar[a] += xr; ai[a] += xi;
      }
    }
    for (let i = 0; i < n; i++) { const j = off + i * stride; re[j] = ar[i]; im[j] = ai[i]; }
  };
}

/**
 * One periodic wave patch. `rms` = target RMS slope; the spectrum's shape comes from the wind.
 * data: Float32Array RGBA = slope x, slope z, slope x², slope z².
 */
export function createWavePatch({ size = 20, wind = 3, windDir = 0.4, rms = 0.08, seed = 1, loopS = 0 } = {}) {
  const fft = makeFft(N), R = rng(seed), G = 9.81;
  const h0r = new Float64Array(N * N), h0i = new Float64Array(N * N), w = new Float64Array(N * N), kx = new Float64Array(N * N), kz = new Float64Array(N * N);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R());
  const Lw = (wind * wind) / G; let sum = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * N + i, x = ((i < N / 2 ? i : i - N) * 2 * Math.PI) / size, z = ((j < N / 2 ? j : j - N) * 2 * Math.PI) / size, k = Math.hypot(x, z);
    kx[a] = x; kz[a] = z;
    const g1 = gauss(), g2 = gauss();
    if (k < 1e-6 || i === N / 2 || j === N / 2) continue;
    w[a] = Math.sqrt(G * k + 7.4e-5 * k ** 3);                          // gravity + surface tension
    const along = (x * Math.cos(windDir) + z * Math.sin(windDir)) / k;
    const p = (Math.exp(-1 / (k * Lw) ** 2) / k ** 4) * (0.25 + 0.75 * along * along) * (along < 0 ? 0.35 : 1);
    const s = Math.sqrt(p / 2); h0r[a] = g1 * s; h0i[a] = g2 * s; sum += p * k * k;
  }
  // h(t) uses h0(k) and conj(h0(-k)), so the slope variance is twice the one-sided sum over x and z.
  const norm = rms / Math.sqrt(Math.max(1e-30, sum * 2));
  for (let a = 0; a < N * N; a++) { h0r[a] *= norm; h0i[a] *= norm; }
  const re = new Float64Array(N * N), im = new Float64Array(N * N), data = new Float32Array(N * N * 4);
  return {
    n: N, size, data,
    update(t) {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const a = j * N + i, b = ((N - j) % N) * N + ((N - i) % N), c = Math.cos(w[a] * t), s = Math.sin(w[a] * t);
        const hr = h0r[a] * c - h0i[a] * s + h0r[b] * c - h0i[b] * s, hi = h0r[a] * s + h0i[a] * c - (h0r[b] * s + h0i[b] * c);
        // slopes: i·kx·h and i·kz·h, packed as X + iZ in one transform
        re[a] = -kx[a] * hi - kz[a] * hr; im[a] = kx[a] * hr - kz[a] * hi;
      }
      for (let j = 0; j < N; j++) fft(re, im, j * N, 1);
      for (let i = 0; i < N; i++) fft(re, im, i, N);
      for (let a = 0; a < N * N; a++) { const x = re[a], z = im[a]; data[a * 4] = x; data[a * 4 + 1] = z; data[a * 4 + 2] = x * x; data[a * 4 + 3] = z * z; }
      return data;
    },
  };
}
