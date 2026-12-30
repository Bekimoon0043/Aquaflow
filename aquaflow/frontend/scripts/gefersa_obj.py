"""python gefersa_obj.py <model.obj> <npy folder>: the client's Rhino OBJ as v.npy (metres, y up) and one triangle array f_<material>.npy a material."""
import sys, re, os, collections
from array import array
import numpy as np
src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True); v = array("f"); faces = collections.defaultdict(lambda: array("i")); mat = None
with open(src, "rb", buffering=1 << 24) as f:
    for l in f:
        c = l[:2]
        if c == b"v ": v.extend(map(float, l.split()[1:4]))
        elif c == b"f ":
            i = [int(x.split(b"/")[0]) - 1 for x in l.split()[1:]]; F = faces[mat]
            for k in range(1, len(i) - 1): F.extend((i[0], i[k], i[k + 1]))
        elif l.startswith(b"usemtl"): mat = l[7:].strip().decode()
np.save(f"{out}/v.npy", np.frombuffer(v, "f").reshape(-1, 3))
for m, a in faces.items(): np.save(f"{out}/f_{re.sub(chr(92) + 'W+', '_', m)}.npy", np.frombuffer(a, "i").reshape(-1, 3)); print(m, len(a) // 3)
