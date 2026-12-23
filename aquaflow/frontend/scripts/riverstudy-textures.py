# River Study textures: unpack ambientCG (CC0) JPG zips into compact maps for the site GLB and paint the foliage atlases.
#   <ID>_col.jpg (colour), <ID>_nrm.jpg (OpenGL normal), <ID>_orm.jpg (R=AO, G=roughness, B=metal, 1K)
#   foliage_broadleaf.png, foliage_light.png, foliage_conifer.png, foliage_bush.png  (RGBA, 1024, leaf sprays made of the
#   real Leaf001 photo leaves, drawn on twigs; alpha = the leaves)
# python -I riverstudy-textures.py <zip dir> <out dir> ID[:2K|1K][:size] ...
import sys, os, zipfile, io, math, random
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance
src, dst = sys.argv[1], sys.argv[2]; os.makedirs(dst, exist_ok=True)
for spec in sys.argv[3:]:
    parts = spec.split(":"); aid = parts[0]; res = parts[1] if len(parts) > 1 else "2K"; sz = int(parts[2]) if len(parts) > 2 else (2048 if res == "2K" else 1024)
    z = zipfile.ZipFile(os.path.join(src, f"{aid}_{res}-JPG.zip")); names = z.namelist()
    def get(key):
        for n in names:
            if n.lower().endswith(".jpg") and key.lower() in n.lower(): return Image.open(io.BytesIO(z.read(n)))
        return None
    col, nrm, rough, ao, metal = get("_Color"), get("_NormalGL"), get("_Roughness"), get("_AmbientOcclusion"), get("_Metalness")
    col.convert("RGB").resize((sz, sz), Image.LANCZOS).save(os.path.join(dst, f"{aid}_col.jpg"), quality=86)
    nrm.convert("RGB").resize((sz, sz), Image.LANCZOS).save(os.path.join(dst, f"{aid}_nrm.jpg"), quality=88)
    o = 1024
    R = (ao.convert("L") if ao else Image.new("L", (o, o), 255)).resize((o, o), Image.LANCZOS)
    G = (rough.convert("L") if rough else Image.new("L", (o, o), 200)).resize((o, o), Image.LANCZOS)
    B = (metal.convert("L") if metal else Image.new("L", (o, o), 0)).resize((o, o), Image.LANCZOS)
    Image.merge("RGB", (R, G, B)).save(os.path.join(dst, f"{aid}_orm.jpg"), quality=88)
    print(aid, sz, "ao" if ao else "-", [os.path.getsize(os.path.join(dst, f"{aid}_{k}.jpg")) // 1024 for k in ("col", "nrm", "orm")])

# ── foliage atlases ───────────────────────────────────────────────────────────────────────────
lz = zipfile.ZipFile(os.path.join(src, "Leaf001_2K-JPG.zip")); ln = lz.namelist()
def lget(key): return Image.open(io.BytesIO(lz.read([n for n in ln if n.endswith(key)][0])))
lc, lo = lget("_Color.jpg").convert("RGB"), lget("_Opacity.jpg").convert("L")
W = lc.width
LEAVES = []
for box in ((0, 0, W // 2, W), (W // 2, 0, W, W)):                     # the two leaves of the photo (under side, upper side)
    c, a = lc.crop(box), lo.crop(box); bb = a.point(lambda v: 255 if v > 40 else 0).getbbox(); c, a = c.crop(bb), a.crop(bb)
    im = c.convert("RGBA"); im.putalpha(a); LEAVES.append(im)
N = 1024

def tint(im, k, warm):
    r, g, b, a = im.split()
    r = r.point(lambda v: min(255, int(v * k * warm))); g = g.point(lambda v: min(255, int(v * k))); b = b.point(lambda v: min(255, int(v * k * 0.8)))
    return Image.merge("RGBA", (r, g, b, a))

def spray(name, seed, n_leaves, leaf_px, twig_rgb, shape, tints, density=1.0):
    """A leafy branch spray filling the card: twigs from the bottom centre, leaves along them, darker inside."""
    rnd = random.Random(seed); img = Image.new("RGBA", (N, N), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    twigs = []
    base = (N * 0.5, N * 0.98)
    for k in range(9 if shape != "bush" else 14):
        ang = -math.pi / 2 + rnd.uniform(-1.05, 1.05); L = rnd.uniform(0.45, 0.85) * N
        pts = [base]; x, y = base
        for s in range(8):
            ang += rnd.uniform(-0.18, 0.18); x += math.cos(ang) * L / 8; y += math.sin(ang) * L / 8; pts.append((x, y))
        twigs.append(pts); d.line(pts, fill=(*twig_rgb, 255), width=max(2, int(N * 0.006)))
        for s in range(2, 8):                                                     # side twigs
            if rnd.random() < 0.6:
                a2 = ang + rnd.choice((-1, 1)) * rnd.uniform(0.5, 1.0); px, py = pts[s]; q = (px + math.cos(a2) * L * 0.25, py + math.sin(a2) * L * 0.25)
                d.line([pts[s], q], fill=(*twig_rgb, 255), width=max(1, int(N * 0.003))); twigs.append([pts[s], q])
    for i in range(n_leaves):
        tw = rnd.choice(twigs); t = rnd.uniform(0.15, 1.0); k = min(len(tw) - 1, int(t * (len(tw) - 1)))
        x, y = tw[k]; x += rnd.gauss(0, N * 0.03 * density); y += rnd.gauss(0, N * 0.03 * density)
        r = math.hypot((x - N / 2) / (N / 2), (y - N / 2) / (N / 2))
        if r > 0.98 or x < 8 or y < 8 or x > N - 8 or y > N - 8: continue
        lf = LEAVES[rnd.random() < 0.7]; s = rnd.uniform(*leaf_px) / lf.height
        im = lf.resize((max(4, int(lf.width * s * rnd.uniform(0.8, 1.1))), max(6, int(lf.height * s))), Image.LANCZOS)
        shade = 0.55 + 0.45 * (i / n_leaves) + rnd.uniform(-0.08, 0.08)          # leaves drawn later lie on top: brighter
        tk, warm = rnd.choice(tints); im = tint(im, shade * tk, warm)
        im = im.rotate(rnd.uniform(0, 360), expand=True, resample=Image.BICUBIC)
        img.alpha_composite(im, (int(x - im.width / 2), int(y - im.height / 2)))
    a = img.split()[3].point(lambda v: 255 if v > 110 else 0)                     # a clean cut-out edge
    img.putalpha(a); bg = Image.new("RGBA", (N, N), (60, 80, 40, 0))
    rgb = img.convert("RGB")
    # spread the colours into the transparent part so the mip maps do not get dark halos
    filled = rgb.copy(); m = a.copy()
    for _ in range(6): filled = Image.composite(filled, filled.filter(ImageFilter.MaxFilter(9)), m); m = m.filter(ImageFilter.MaxFilter(9))
    out = filled.convert("RGBA"); out.putalpha(a); out.save(os.path.join(dst, name), optimize=True)
    print(name, os.path.getsize(os.path.join(dst, name)) // 1024, "KB")

spray("foliage_broadleaf.png", 3, 900, (46, 80), (70, 55, 40), "tree", [(0.85, 1.0), (0.72, 1.0), (0.95, 1.08), (0.65, 0.95)])
spray("foliage_light.png", 5, 520, (36, 62), (90, 80, 65), "tree", [(1.0, 1.06), (0.9, 1.12), (0.8, 1.0)], density=1.3)
spray("foliage_bush.png", 9, 1100, (40, 70), (60, 48, 36), "bush", [(0.7, 0.95), (0.6, 0.9), (0.8, 1.0)], density=0.9)

# conifer: drooping sprays of short dark needles
rnd = random.Random(11); img = Image.new("RGBA", (N, N), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
def needle_twig(x0, y0, ang, L, w, depth):
    x, y = x0, y0; steps = 16
    for s in range(steps):
        a = ang + 0.25 * (s / steps); nx, ny = x + math.cos(a) * L / steps, y + math.sin(a) * L / steps
        d.line([(x, y), (nx, ny)], fill=(58, 44, 32, 255), width=max(1, int(w)))
        for side in (-1, 1):
            for k in range(3):
                na = a + side * rnd.uniform(0.6, 1.2); nl = rnd.uniform(0.022, 0.04) * N * (1 - 0.4 * s / steps)
                g = rnd.uniform(0.55, 1.0); col = (int(28 * g), int(62 * g), int(36 * g), 255)
                px, py = x + (nx - x) * k / 3, y + (ny - y) * k / 3
                d.line([(px, py), (px + math.cos(na) * nl, py + math.sin(na) * nl)], fill=col, width=2)
        if depth > 0 and s % 3 == 1 and s < steps - 3:
            for side in (-1, 1): needle_twig(nx, ny, a + side * rnd.uniform(0.5, 0.9), L * 0.38, w * 0.6, depth - 1)
        x, y = nx, ny
needle_twig(N * 0.02, N * 0.35, 0.12, N * 0.95, 5, 2)
needle_twig(N * 0.05, N * 0.55, 0.2, N * 0.8, 4, 2)
a = img.split()[3]; rgb = img.convert("RGB"); filled = rgb; m = a
for _ in range(6): filled = Image.composite(filled, filled.filter(ImageFilter.MaxFilter(9)), m); m = m.filter(ImageFilter.MaxFilter(9))
out = filled.convert("RGBA"); out.putalpha(a); out.save(os.path.join(dst, "foliage_conifer.png"), optimize=True)
print("foliage_conifer.png", os.path.getsize(os.path.join(dst, "foliage_conifer.png")) // 1024, "KB")
