// The Gefersa film camera: ten shots along the five rivers, joined by cuts. Each shot is a few points in river
// coordinates [s metres down the run, n metres across (+ the walkway side), h metres over the smoothed water level] for the
// camera and for what it looks at; they are turned into keys 0.5 s apart (0.25 s in the fast aerial shots), so the Studio and the Render play them smoothly.
const lerp = (a, b, u) => a + (b - a) * u;
/** Uniform Catmull-Rom through points (arrays), u 0..1 over all of them. */
export function spline(P, u) {
  const n = P.length - 1, x = Math.max(0, Math.min(n - 1e-9, u * n)), i = Math.floor(x), f = x - i, g = (k) => (k < 0 ? P[0].map((v, j) => 2 * v - P[1][j]) : k > n ? P[n].map((v, j) => 2 * v - P[n - 1][j]) : P[k]);
  const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; return b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f ** 3));
}
/** Time to way: a soft start and end, but never standing still at a cut (k 0 = constant speed, 1 = full stop). */
export const glide = (u, k = 0.45) => lerp(u, u * u * (3 - 2 * u), k);

const orbit = (s, n, r, h0, h1, a0, a1, N = 6) => Array.from({ length: N + 1 }, (_, i) => { const u = i / N, a = (lerp(a0, a1, u) * Math.PI) / 180; return [s + r * Math.cos(a), n + r * Math.sin(a), lerp(h0, h1, u)]; });
// fov and blur: [start, end]. focus "look": sharp where it looks; [a, b]: pulled from a to b metres.
export const SHOTS = [
  { name: "Reveal: down to the stream", run: "S1", secs: 13, pos: [[222, 0, 34], [205, 0, 27], [184, 0, 15], [167, 0, 5.5], [156, 0, 1.6], [149, 0.1, 0.95]], look: [[150, 0, 0], [150, 0, 0], [148, 0, 0], [146, 0, 0], [144, 0, 0], [141, 0, 0]], fov: [46, 50], blur: [0, 0] },
  { name: "Glide up the falls", run: "S1", secs: 12, pos: [[149, 0.1, 0.9], [145, 0.3, 0.75], [140, -0.1, 0.7], [135, 0.2, 0.8]], look: [[144, 0, 0], [140, -0.2, 0], [135, 0.2, 0], [130, 0, 0]], fov: [50, 50], blur: [0.3, 0.3] },
  { name: "Across a fall, close", run: "S1", secs: 9, pos: [[120.7, 1.0, 0.5], [120.8, 0.1, 0.45], [120.6, -0.8, 0.5]], look: [[118.6, 0.45, 0.02], [118.5, 0.0, 0.02], [118.5, -0.4, 0.02]], fov: [38, 36], blur: [1.1, 1.1] },
  { name: "Over the flowers", run: "S1", secs: 9, pos: [[104, 2.5, 2.35], [100.5, 2.0, 2.05], [97, 1.2, 1.55]], look: [[99.5, -0.6, 0.1], [96, -0.5, 0.1], [92.5, -0.4, 0.1]], fov: [46, 46], blur: [0.5, 0.5] },
  { name: "Straight down, then up to the hills", run: "S2", secs: 13, pos: [[100, 0, 5.5], [92, 0, 5.2], [84, 0, 4.4], [76, 0, 3.0], [69, 0, 1.9]], look: [[98.8, 0, 0], [90.6, 0, 0], [80.5, 0, 0], [68, 0, 0.6], [55, 0, 1.6]], fov: [54, 50], blur: [0, 0] },
  { name: "Round the stones", run: "S3", secs: 11, pos: orbit(28.3, 0, 2.05, 1.15, 0.75, 33, -34), look: [[28.1, 0, 0.05], [28.1, 0, 0.05]], fov: [44, 40], blur: [0.7, 0.9] },
  { name: "Along the stone edge", run: "S4", secs: 11, pos: [[28, 0.55, 0.85], [33, 0.45, 0.7], [38, 0.35, 0.62], [43, 0.25, 0.7]], look: [[32, -0.2, 0], [37, -0.2, 0], [42, -0.1, 0], [47.5, 0, 0]], fov: [50, 48], blur: [0.4, 0.4] },
  { name: "Ripples below a step", run: "S4", secs: 9, pos: [[49.4, 0.45, 0.42], [48.8, 0.05, 0.38], [48.3, -0.35, 0.42]], look: [[46.2, 0.1, 0], [45.9, 0, 0], [45.7, 0.1, 0]], fov: [40, 38], blur: [1.0, 1.0] },
  { name: "Up between the stones", run: "S5", secs: 12, pos: [[62, 0.1, 1.0], [57, 0.35, 0.85], [52, 0.4, 0.85], [47, 0.2, 1.1]], look: [[57, -0.1, 0], [52, -0.1, 0], [47, 0, 0], [41, 0, 0.1]], fov: [50, 50], blur: [0.3, 0.3] },
  { name: "Finale: up over the whole site", run: "S2", secs: 16, pos: [[112, 0, 0.95], [115, 0, 1.6], [121, 0, 5], [131, 0, 13], [145, 0, 25], [162, 0, 38]], look: [[106, 0, 0], [106, 0, 0.2], [105, 0, 0.5], [102, 0, 1], [96, 0, 2], [88, 0, 3]], fov: [48, 56], blur: [0.4, 0] },
];

/** info: { run: json of the river GLB } -> { keys, end } for render.cameraTrack. */
export function filmCamera(info, shots = SHOTS) {
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const place = (r, [s, n, h]) => {
    const q = info[r], c = s / q.step; let w = 0, y = 0; for (let k = Math.max(0, Math.floor(c - 14)); k <= Math.min(q.level.length - 1, c + 14); k++) if (q.level[k] !== null) { const g = Math.exp(-(((k - c) * q.step) ** 2) / (2 * 2.2 ** 2)); w += g; y += g * q.level[k]; }
    const a = q.start + s; return { x: r3(q.origin[0] + q.dir[0] * a + q.side[0] * n), y: r3(y / w + h), z: r3(q.origin[1] + q.dir[1] * a + q.side[1] * n) };
  };
  const keys = []; let t = 0;
  shots.forEach((q, i) => {
    if (!info[q.run]) return; const N = Math.max(2, Math.round(q.secs / (q.secs > 12 ? 0.25 : 0.5))), last = i === shots.length - 1;
    for (let k = 0; k <= N; k++) {
      const u = k / N, e = glide(u, last ? 0.45 + 0.45 * u : 0.45), end = k === N;
      const K = { id: `film-${i + 1}-${k}`, t: r3(t + q.secs * u - (end && !last ? 0.02 : 0)), position: place(q.run, spline(q.pos, e)), target: place(q.run, spline(q.look, e)), fov: r3(lerp(...q.fov, e)), roll: 0, ease: end ? "cut" : "linear", aperture: r3(lerp(...q.blur, e)) };
      if (k === 0) K.label = `${i + 1}. ${q.name}`; keys.push(K);
    }
    t += q.secs;
  });
  return { keys, end: t };
}
