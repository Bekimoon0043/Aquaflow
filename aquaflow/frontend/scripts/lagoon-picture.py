# Picture for the water screen: a great tree (Oda) in gold lines, drawn by branching, with a glow.
#   python lagoon-picture.py <out.png>
import sys, math, random
from PIL import Image, ImageDraw, ImageFilter, ImageChops
random.seed(5); W, H = 2048, 1024; S = Image.new("L", (W, H)); d = ImageDraw.Draw(S); tips = []
def branch(x, y, a, l, w, k):
    n = 7; px, py = x, y
    for i in range(n):
        a += random.uniform(-.10, .10); qx, qy = px + math.cos(a) * l / n, py - math.sin(a) * l / n; d.line((px, py, qx, qy), fill=255, width=max(1, int(w * (1 - .45 * i / n)))); px, py = qx, qy
    if k == 0: tips.append((px, py)); return
    for s in random.sample((-1, 1), 2) + ([0] if random.random() < .5 else []):
        t = a + s * random.uniform(.32, .62); t += (0.10 if math.cos(t) > 0 else -0.10) * (1 if math.sin(t) > .3 else 0); branch(px, py, t, l * random.uniform(.70, .84), w * .60, k - 1)
for ox, a, l, w in ((-26, 2.05, 165, 28), (0, 1.57, 160, 36), (26, 1.1, 165, 28)): branch(W / 2 + ox, H * .80, a, l, w, 6)
for s in (-1, 1):
    for k in range(6): x = W / 2 + s * 18; d.line([(x + s * t * (60 + 46 * k), H * .78 + t * (26 + 30 * k) + 8 * math.sin(t * 9 + k)) for t in [i / 14 for i in range(15)]], fill=255, width=9 - k)
d.polygon([(W / 2 - 46, H * .80), (W / 2 + 46, H * .80), (W / 2 + 74, H * .93), (W / 2 - 74, H * .93)], fill=200)
leaf = Image.new("L", (W, H)); g = ImageDraw.Draw(leaf)
for x, y in tips:
    for _ in range(9): r = random.uniform(1.5, 5); a, b = x + random.gauss(0, 15), y + random.gauss(0, 12); g.ellipse((a - r, b - r, a + r, b + r), fill=random.randint(90, 255))
core = ImageChops.lighter(S, leaf); glow = core.filter(ImageFilter.GaussianBlur(10)); wide = core.filter(ImageFilter.GaussianBlur(48)); px = []
for c, g1, g2 in zip(core.get_flattened_data(), glow.get_flattened_data(), wide.get_flattened_data()): e = c / 255 * .62 + g1 / 255 * .42 + g2 / 255 * .40; px.append((min(255, int(255 * min(1, e))), min(255, int(255 * min(1, e ** 1.15 * .74))), min(255, int(255 * min(1, e ** 2.6 * .20)))))
o = Image.new("RGB", (W, H)); o.putdata(px); o.save(sys.argv[1])
