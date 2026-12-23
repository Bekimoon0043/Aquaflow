# Fallowmere textures: unpack ambientCG (CC0) 2K JPG zips and write compact maps for the site GLB:
#   <ID>_col.jpg (2K or 1K, q84), <ID>_nrm.jpg (OpenGL normal, q88), <ID>_orm.jpg (R=AO, G=roughness, B=metal, 1K q88)
# python -I rivertown-textures.py <zip dir> <out dir> ID[:size] ...
import sys, os, zipfile, io
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]; os.makedirs(dst, exist_ok=True)
for spec in sys.argv[3:]:
    aid, _, sz = spec.partition(":"); sz = int(sz or 2048)
    z = zipfile.ZipFile(os.path.join(src, f"{aid}_2K-JPG.zip"))
    names = z.namelist()
    def get(key):
        for n in names:
            if n.lower().endswith(".jpg") and key.lower() in n.lower(): return Image.open(io.BytesIO(z.read(n)))
        return None
    col, nrm, rough, ao, metal = get("_Color"), get("_NormalGL"), get("_Roughness"), get("_AmbientOcclusion"), get("_Metalness")
    col.convert("RGB").resize((sz, sz), Image.LANCZOS).save(os.path.join(dst, f"{aid}_col.jpg"), quality=84)
    nsz = min(sz, 2048)
    nrm.convert("RGB").resize((nsz, nsz), Image.LANCZOS).save(os.path.join(dst, f"{aid}_nrm.jpg"), quality=88)
    o = 1024
    R = (ao.convert("L") if ao else Image.new("L", (o, o), 255)).resize((o, o), Image.LANCZOS)
    G = (rough.convert("L") if rough else Image.new("L", (o, o), 200)).resize((o, o), Image.LANCZOS)
    B = (metal.convert("L") if metal else Image.new("L", (o, o), 0)).resize((o, o), Image.LANCZOS)
    Image.merge("RGB", (R, G, B)).save(os.path.join(dst, f"{aid}_orm.jpg"), quality=88)
    print(aid, sz, "ao" if ao else "-", "metal" if metal else "-", [os.path.getsize(os.path.join(dst, f"{aid}_{k}.jpg")) // 1024 for k in ("col", "nrm", "orm")])
