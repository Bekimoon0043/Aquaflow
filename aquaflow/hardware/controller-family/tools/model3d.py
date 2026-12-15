# 3D concept models of the controller family: one part list feeds both the .glb files
# and the interactive view in the design pack page.
# All sizes are planning assumptions in millimetres, not housing-maker drawings.
import json
import struct

COL = {
    "housing": "#d8dcdf", "head": "#0b6b86", "do": "#2552bf", "di": "#5a6b76", "aio": "#8a5fb0",
    "dmx": "#c27a12", "pwr": "#b0261c", "term": "#2c7a55", "rail": "#a9b1b7", "dark": "#1f262b",
    "metal": "#c9ced2", "plate": "#d9d4c4", "duct": "#9aa3a9", "drive": "#3c4a54", "psu": "#6d7c86",
    "encl": "#eef0f1",
}

# module widths follow an 18.8 mm housing grid (assumption)
MODS = {
    "HEAD": (75.2, "head"), "DO-16": (37.6, "do"), "DI-16": (37.6, "di"),
    "AIO-4": (18.8, "aio"), "DMX-4": (37.6, "dmx"), "PWR-MON": (37.6, "pwr"),
}
MOD_H, MOD_D = 100.0, 112.0


def part(name, cx, cy, cz, sx, sy, sz, col):
    return {"n": name, "p": [round(cx, 2), round(cy, 2), round(cz, 2)], "s": [round(sx, 2), round(sy, 2), round(sz, 2)], "c": col}


def module(parts, x, kind, label, y0=0.0, z0=0.0):
    w, col = MODS[kind]
    cx = x + w / 2
    parts.append(part(f"{label}: housing", cx, y0 + 50, z0 + 54, w - 0.8, 100, 92, "housing"))
    parts.append(part(f"{label}: colour band", cx, y0 + 95, z0 + 100.6, w - 0.8, 8, 1.4, col))
    parts.append(part(f"{label}: status LEDs", cx, y0 + 50, z0 + 100.4, (w - 0.8) * 0.6, 20, 1.0, "dark"))
    if kind == "HEAD":
        fz = z0 + 105
        parts.append(part("HEAD: Ethernet port 1", x + 12, y0 + 76, fz, 16, 13.5, 10, "metal"))
        parts.append(part("HEAD: Ethernet port 2", x + 31, y0 + 76, fz, 16, 13.5, 10, "metal"))
        parts.append(part("HEAD: DMX/RDM port A terminals", x + 50, y0 + 76, fz, 14, 24, 12, "term"))
        parts.append(part("HEAD: DMX/RDM port B terminals", x + 66, y0 + 76, fz, 14, 24, 12, "term"))
        parts.append(part("HEAD: 24 V logic supply terminals", x + 10, y0 + 24, fz, 14, 24, 12, "term"))
        parts.append(part("HEAD: Modbus RTU terminals", x + 28, y0 + 24, fz, 18, 24, 12, "term"))
        parts.append(part("HEAD: audio line-out terminals", x + 48, y0 + 24, fz, 14, 24, 12, "term"))
        parts.append(part("HEAD: USB service port", x + 65, y0 + 24, z0 + 102, 10, 5, 4, "metal"))
    else:
        cols = int(round(w / 9.4))
        for c in range(cols):
            tx = x + (c + 0.5) * w / cols
            parts.append(part(f"{label}: terminals, upper row", tx, y0 + 76, z0 + 106, 7.8, 30, 12, "term"))
            parts.append(part(f"{label}: terminals, lower row", tx, y0 + 24, z0 + 106, 7.8, 30, 12, "term"))
    return x + w


def rack(kinds, x0=0.0, y0=0.0, z0=0.0, labels=True):
    """kinds: list of (kind, count). Returns (parts, labels, length)."""
    parts, labs = [], []
    x = x0
    for gi, (kind, count) in enumerate(kinds):
        for i in range(count):
            label = kind if count == 1 else f"{kind} #{i + 1}"
            start = x
            x = module(parts, x, kind, label, y0, z0)
            if labels and (i == 0):
                text = kind if count == 1 else f"{kind} x{count}"
                span = MODS[kind][0] * count
                labs.append({"t": text, "p": [round(start + span / 2, 1), y0 + 124 + 22 * (gi % 2), z0 + 60]})
    length = x - x0
    parts.append(part("DIN rail, 35 mm", x0 + length / 2, y0 + 50, z0 + 3.75, length + 40, 35, 7.5, "rail"))
    parts.append(part("Rail end clamp", x0 - 5, y0 + 50, z0 + 25, 9, 45, 40, "duct"))
    parts.append(part("Rail end clamp", x0 + length + 5, y0 + 50, z0 + 25, 9, 45, 40, "duct"))
    return parts, labs, length


FAMILY = [("HEAD", 1), ("DO-16", 1), ("DI-16", 1), ("AIO-4", 1), ("DMX-4", 1), ("PWR-MON", 1)]
RACK64 = [("HEAD", 1), ("DO-16", 4), ("DI-16", 2), ("AIO-4", 2), ("DMX-4", 1), ("PWR-MON", 1)]


def cabinet():
    P, L = [], []
    W, H, D = 800.0, 1200.0, 300.0
    P.append(part("Enclosure back wall", W / 2, H / 2, 1, W, H, 2, "encl"))
    P.append(part("Enclosure left wall", 1, H / 2, D / 2, 2, H, D, "encl"))
    P.append(part("Enclosure right wall", W - 1, H / 2, D / 2, 2, H, D, "encl"))
    P.append(part("Enclosure top", W / 2, H - 1, D / 2, W, 2, D, "encl"))
    P.append(part("Enclosure bottom, cable entry", W / 2, 1, D / 2, W, 2, D, "encl"))
    P.append(part("Mounting plate", W / 2, H / 2, 8, 740, 1140, 3, "plate"))
    z0 = 10.0

    def rail(y, x0=70.0, x1=730.0):
        P.append(part("DIN rail, 35 mm", (x0 + x1) / 2, y, z0 + 3.75, x1 - x0, 35, 7.5, "rail"))

    def comp(name, x, w, y, h, d, col, gap=2.0):
        P.append(part(name, x + w / 2, y, z0 + 7.5 + d / 2, w, h, d, col))
        return x + w + gap

    # row 1: incoming power and protection
    y = 1080.0
    rail(y)
    x = comp("Main switch", 80, 72, y, 90, 75, "dark", 12)
    x = comp("Surge protection, mains", x, 72, y, 90, 70, "pwr", 12)
    for i in range(10):
        x = comp(f"Circuit breaker {i + 1}", x, 17.6, y, 85, 70, "housing")
    x += 10
    for i in range(4):
        x = comp(f"30 mA residual-current device {i + 1}", x, 36, y, 85, 70, "metal")
    # row 2: supplies, safety relay, network
    y = 890.0
    rail(y)
    x = comp("24 V supply A (cabinet side, 0 V earthed)", 80, 60, y, 125, 120, "psu", 15)
    x = comp("24 V supply B1 (wet side, safety-isolating)", x, 85, y, 125, 120, "do", 6)
    x = comp("24 V supply B2 (wet side, safety-isolating)", x, 85, y, 125, 120, "do", 15)
    x = comp("Safety relay (certified)", x, 22.5, y, 100, 115, "pwr", 15)
    x = comp("Ethernet switch", x, 50, y, 110, 100, "dark", 8)
    x = comp("Router", x, 45, y, 110, 90, "dark", 15)
    for i in range(4):
        x = comp(f"DMX line surge protector {i + 1}", x, 17.5, y, 90, 65, "dmx")
    x += 10
    for i in range(8):
        x = comp(f"Fuse terminal, valve group {i + 1}", x, 12, y, 80, 60, "term")
    # wiring ducts
    for dy in (985.0, 790.0, 600.0, 265.0):
        P.append(part("Wiring duct", W / 2, dy, z0 + 30, 660, 40, 60, "duct"))
    for dx in (45.0, 755.0):
        P.append(part("Wiring duct", dx, 625, z0 + 30, 40, 760, 60, "duct"))
    # row 3: the controller rack
    rp, _, length = rack(RACK64, x0=150.0, y0=650.0, z0=z0, labels=False)
    P.extend(rp)
    # pump drives, mounted on the plate
    x = 75.0
    for i in range(7):
        P.append(part(f"Pump drive {i + 1} (VFD)", x + 43, 440, z0 + 1.5 + 90, 86, 250, 180, "drive"))
        x += 94
    # field terminals and shield bar
    y = 170.0
    rail(y)
    comp("Valve terminals (64 outputs + returns)", 80, 380, y, 60, 50, "do")
    comp("Sensor and drive-signal terminals", 475, 130, y, 60, 50, "di")
    comp("DMX terminals", 620, 90, y, 60, 50, "dmx")
    P.append(part("Cable shield clamp bar", W / 2, 90, z0 + 10, 600, 12, 12, "metal"))
    P.append(part("Air conditioner, side-mounted", W + 100, 760, 150, 200, 560, 240, "housing"))
    for text, ly in (("Power in, protection", 1080), ("24 V supplies, safety relay, network", 890),
                     ("Controller rack", 700), ("Pump drives", 440), ("Field terminals", 170)):
        L.append({"t": text, "p": [-240, ly, 150]})
    return P, L


def scenes():
    fam_p, fam_l, fam_len = rack(FAMILY)
    r64_p, r64_l, r64_len = rack(RACK64)
    cab_p, cab_l = cabinet()
    return {
        "family": {"title": "One of each module", "parts": fam_p, "labels": fam_l, "labelH": 17,
                   "note": f"Six module types on a 35 mm rail, {fam_len:.0f} mm long."},
        "rack64": {"title": "Rack for the 64-valve site", "parts": r64_p, "labels": r64_l, "labelH": 17,
                   "note": f"Head, 4 valve modules, 2 input, 2 analog, 1 DMX and 1 power-monitor module: {r64_len:.0f} mm of rail."},
        "cabinet": {"title": "Cabinet for the 64-valve site", "parts": cab_p, "labels": cab_l, "labelH": 46, "zoom": 0.8,
                    "note": "800 x 1200 x 300 mm enclosure with 7 pump drives; door removed."},
    }


# ---------------------------------------------------------------- GLB writer
def _cube():
    P, N, I = [], [], []
    for axis in range(3):
        for sign in (1, -1):
            n = [0.0, 0.0, 0.0]
            n[axis] = float(sign)
            u, v = (axis + 1) % 3, (axis + 2) % 3
            base = len(P)
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p = [0.0, 0.0, 0.0]
                p[axis], p[u], p[v] = 0.5 * sign, 0.5 * a, 0.5 * b
                P.append(p)
                N.append(n)
            I += [base, base + 1, base + 2, base, base + 2, base + 3] if sign > 0 else [base, base + 2, base + 1, base, base + 3, base + 2]
    return P, N, I


def _lin(hexcol):
    out = []
    for i in (1, 3, 5):
        c = int(hexcol[i:i + 2], 16) / 255.0
        out.append(round(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4, 5))
    return out + [1.0]


def write_glb(path, parts, name):
    P, N, I = _cube()
    pos = b"".join(struct.pack("<3f", *p) for p in P)
    nor = b"".join(struct.pack("<3f", *n) for n in N)
    idx = struct.pack(f"<{len(I)}H", *I)
    binbuf = pos + nor + idx
    binbuf += b"\x00" * (-len(binbuf) % 4)
    cols = sorted({p["c"] for p in parts})
    gltf = {
        "asset": {"version": "2.0", "generator": "AquaFlow controller-family build_pack"},
        "scene": 0,
        "scenes": [{"name": name, "nodes": list(range(len(parts)))}],
        "nodes": [{"name": p["n"], "mesh": cols.index(p["c"]),
                   "translation": [v / 1000.0 for v in p["p"]], "scale": [v / 1000.0 for v in p["s"]]} for p in parts],
        "meshes": [{"name": c, "primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1}, "indices": 2, "material": i}]}
                   for i, c in enumerate(cols)],
        "materials": [{"name": c, "pbrMetallicRoughness": {"baseColorFactor": _lin(COL[c]), "metallicFactor": 0.0, "roughnessFactor": 0.8}}
                      for c in cols],
        "buffers": [{"byteLength": len(binbuf)}],
        "bufferViews": [
            {"buffer": 0, "byteOffset": 0, "byteLength": len(pos), "target": 34962},
            {"buffer": 0, "byteOffset": len(pos), "byteLength": len(nor), "target": 34962},
            {"buffer": 0, "byteOffset": len(pos) + len(nor), "byteLength": len(idx), "target": 34963},
        ],
        "accessors": [
            {"bufferView": 0, "componentType": 5126, "count": 24, "type": "VEC3", "min": [-0.5, -0.5, -0.5], "max": [0.5, 0.5, 0.5]},
            {"bufferView": 1, "componentType": 5126, "count": 24, "type": "VEC3"},
            {"bufferView": 2, "componentType": 5123, "count": 36, "type": "SCALAR"},
        ],
    }
    js = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    js += b" " * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(binbuf)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, total))
        f.write(struct.pack("<I4s", len(js), b"JSON"))
        f.write(js)
        f.write(struct.pack("<I4s", len(binbuf), b"BIN\x00"))
        f.write(binbuf)


# ---------------------------------------------------------------- page section
VIEWER_CSS = """
.v3d{background:var(--panel);border:1px solid var(--rule);border-radius:6px;padding:16px;margin:22px 0}
.v3d .bar3{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 12px}
.v3d button{font:600 14px var(--body);color:var(--ink);background:var(--bg);border:1px solid var(--ink);border-radius:4px;padding:7px 12px;cursor:pointer}
.v3d button[aria-pressed="true"]{background:var(--own);border-color:var(--own);color:var(--panel)}
.v3d button:focus-visible{outline:2px solid var(--own);outline-offset:2px}
.v3d canvas{display:block;width:100%;height:480px;border:1px solid var(--rule);border-radius:4px;background:var(--region);touch-action:none}
.v3d .read{font-family:var(--mono);font-size:13px;min-height:1.6em;margin-top:8px}
.v3d .hint{font-size:14.5px;color:var(--muted);max-width:86ch;margin-top:6px}
"""

VIEWER_JS = r"""
(function(){
  var S = __SCENES__, COL = __COL__;
  var canvas = document.getElementById('c3d'), read = document.getElementById('read3d'), note = document.getElementById('note3d');
  var btns = document.querySelectorAll('[data-scene]');
  function fail(){ read.textContent = 'The 3D view needs WebGL, which this browser did not provide. The same models are in the 3d folder as .glb files.'; }
  if(!window.THREE || !THREE.OrbitControls){ fail(); return; }
  var renderer;
  try { renderer = new THREE.WebGLRenderer({canvas:canvas, antialias:true}); } catch(e){ fail(); return; }
  var css = getComputedStyle(document.documentElement);
  function v(n){ return css.getPropertyValue(n).trim(); }
  var scene = new THREE.Scene();
  scene.background = new THREE.Color(v('--region') || '#e8edef');
  var camera = new THREE.PerspectiveCamera(32, 2, 1, 40000);
  var controls = new THREE.OrbitControls(camera, canvas);
  controls.enableDamping = false;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a949b, 0.95));
  var sun = new THREE.DirectionalLight(0xffffff, 0.55); sun.position.set(0.6, 1, 1.2); scene.add(sun);
  var geo = new THREE.BoxGeometry(1,1,1), mats = {}, group = new THREE.Group(), meshes = [];
  scene.add(group);
  Object.keys(COL).forEach(function(k){ mats[k] = new THREE.MeshLambertMaterial({color: COL[k]}); });
  var hi = new THREE.MeshLambertMaterial({color: v('--own') || '#0b6b86', emissive: 0x113344});
  var hovered = null, home = null;
  function label(text, h){
    var c = document.createElement('canvas'), g = c.getContext('2d'), fs = 44;
    g.font = '600 ' + fs + 'px sans-serif';
    c.width = Math.ceil(g.measureText(text).width) + 24; c.height = 64;
    g.font = '600 ' + fs + 'px sans-serif'; g.fillStyle = v('--ink') || '#16242e'; g.textBaseline = 'middle';
    g.fillText(text, 12, 34);
    var t = new THREE.CanvasTexture(c);
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({map:t, depthTest:false, transparent:true}));
    sp.scale.set(h * c.width / c.height, h, 1);
    return sp;
  }
  function draw(){ renderer.render(scene, camera); }
  function size(){
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if(!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix(); draw();
  }
  function frame(){
    var box = new THREE.Box3().setFromObject(group), c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
    var d = r / Math.sin(camera.fov * Math.PI / 360) * (S[home].zoom || 0.62);
    camera.position.copy(c).add(new THREE.Vector3(0.5, 0.32, 1).normalize().multiplyScalar(d));
    controls.target.copy(c); controls.update(); draw();
  }
  function load(key){
    var s = S[key]; home = key;
    while(group.children.length) group.remove(group.children[0]);
    meshes = []; hovered = null;
    s.parts.forEach(function(p){
      var m = new THREE.Mesh(geo, mats[p.c]);
      m.position.set(p.p[0], p.p[1], p.p[2]); m.scale.set(p.s[0], p.s[1], p.s[2]);
      m.userData = {n:p.n, c:p.c}; group.add(m); meshes.push(m);
    });
    s.labels.forEach(function(l){ var sp = label(l.t, s.labelH); sp.position.set(l.p[0], l.p[1], l.p[2]); group.add(sp); });
    note.textContent = s.note;
    read.textContent = 'Point at a part to see what it is.';
    for(var i=0;i<btns.length;i++) btns[i].setAttribute('aria-pressed', btns[i].getAttribute('data-scene') === key ? 'true' : 'false');
    frame();
  }
  var ray = new THREE.Raycaster(), pt = new THREE.Vector2();
  function pick(e){
    var r = canvas.getBoundingClientRect();
    pt.x = (e.clientX - r.left) / r.width * 2 - 1; pt.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    ray.setFromCamera(pt, camera);
    var hit = ray.intersectObjects(meshes, false)[0], m = hit ? hit.object : null;
    if(m === hovered) return;
    if(hovered) hovered.material = mats[hovered.userData.c];
    hovered = m;
    if(m){ m.material = hi; read.textContent = m.userData.n + '  (' + m.scale.x + ' x ' + m.scale.y + ' x ' + m.scale.z + ' mm)'; }
    else read.textContent = 'Point at a part to see what it is.';
    draw();
  }
  canvas.addEventListener('pointermove', pick);
  canvas.addEventListener('pointerdown', pick);
  controls.addEventListener('change', draw);
  for(var i=0;i<btns.length;i++) btns[i].addEventListener('click', function(){ load(this.getAttribute('data-scene')); });
  document.getElementById('reset3d').addEventListener('click', frame);
  if(window.ResizeObserver) new ResizeObserver(size).observe(canvas); else window.addEventListener('resize', size);
  size(); load('rack64');
})();
"""


def viewer_html():
    sc = scenes()
    buttons = "".join(
        f'<button type="button" data-scene="{k}" aria-pressed="false">{v["title"]}</button>' for k, v in sc.items()
    )
    js = VIEWER_JS.replace("__SCENES__", json.dumps(sc, separators=(",", ":"))).replace("__COL__", json.dumps(COL))
    return (
        '<div class="v3d"><div class="sheet-tag">3D concept model</div><h3>Modules, rack and cabinet</h3>'
        f'<div class="bar3">{buttons}<button type="button" id="reset3d">Reset view</button></div>'
        '<canvas id="c3d" aria-label="3D model of the controller modules, rack and cabinet"></canvas>'
        '<div class="read" id="read3d" aria-live="polite"></div>'
        '<div class="hint"><span id="note3d"></span> Drag to turn, scroll or pinch to zoom, right-drag to move. '
        "Sizes are planning assumptions on an 18.8 mm housing grid, to be replaced by the housing maker's drawings. "
        "The same models are saved as .glb files in the <code>3d</code> folder.</div></div>"
        '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>'
        '<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"></script>'
        f"<script>{js}</script>"
    )
