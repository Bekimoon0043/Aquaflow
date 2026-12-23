// Water flow in the Studio's 3D views: a see-through sheet with white lines and wave fronts
// travelling downstream, lying on whatever surface is under it (engineering/waterFlow.js).
// One layer per scene (classic view, Studio look). AquaFlow Render draws the same flows by
// wetting the surfaces themselves. Rivers (engineering/waterRivers.js) are a body of water: a
// ribbon at their levels, sloped, with a fall at each step; what stands above the level (the
// stones of the bed) shows through it.
import { drapeFlow, FLOW_LIFT } from "../../engineering/waterFlow";
import { fallSheet } from "../../engineering/waterFalls";
import { riverRibbons, riverRuns } from "../../engineering/waterRivers";
import { surfaceUnder } from "./flowSurface";

const VERT = /* glsl */ `
attribute float aFade;
varying vec2 vUv; varying float vFade; varying float vSteep; varying float vY;
void main(){
  vUv=uv; vFade=aFade; vSteep=1.0-abs(normalize(normal).y); vY=position.y;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
}`;

// x across the flow, y along it; one noise tile is about 1.4 m across and 5.5 m along, so the
// pattern is drawn out along the flow. Everything is a function of (place, time): any frame of
// a video render shows the same water.
const FRAG = /* glsl */ `
uniform sampler2D tNoise; uniform float uTime, uSpeed, uAmount, uAround, uGlow, uFoam, uWaves, uBody;
varying vec2 vUv; varying float vFade; varying float vSteep; varying float vY;
float nz(vec2 p){ return texture2D(tNoise,p).r; }
void main(){
  float tt=uTime*uSpeed, run=vUv.y-tt, X=uAround>0.5?vUv.x*uAround:vUv.x/1.4, Y=run*0.18;
  float wob=0.35*nz(vec2(X*0.4,vUv.y*0.02));
  // the body: streaks drawn out along the flow
  float st=nz(vec2(X*1.3,Y*0.9+wob))*0.6+nz(vec2(X*3.7,Y*2.1+wob))*0.4;
  // thin white lines drawn out along the flow, where the film runs fastest
  float l1=1.0-abs(nz(vec2(X*2.3+0.4*nz(vec2(X*0.7,Y*0.6)),Y*1.1+wob))*2.0-1.0), l2=1.0-abs(nz(vec2(X*5.1+0.3,Y*2.3+wob*1.7))*2.0-1.0);
  float lace=smoothstep(0.88,0.985,l1)*(0.30+0.70*nz(vec2(X*0.9,Y*0.7+3.1)))+0.45*smoothstep(0.90,0.99,l2)*smoothstep(0.40,0.70,nz(vec2(X*0.5+0.7,Y*0.4)));
  // roll waves: a thin sheet travels in fronts about a metre apart, bright at the crest and broken along it
  float ph=(vUv.y-tt*0.9)*0.85+1.5*nz(vec2(X*0.33,vUv.y*0.008))+0.3*nz(vec2(X*1.7,vUv.y*0.024-tt*0.005)), w=fract(ph);
  float gate=smoothstep(0.22,0.70,nz(vec2(X*0.25+0.3,vUv.y*0.0055-tt*0.002)))*(1.0-smoothstep(0.22,0.5,vSteep));
  float crest=smoothstep(0.86,0.965,w)*(1.0-smoothstep(0.965,1.0,w))*(0.30+0.70*smoothstep(0.35,0.60,nz(vec2(X*5.0,vUv.y*0.16-tt*0.11))))*gate;
  // white water where it drops over an edge, streaking down the face
  float foam=smoothstep(0.16,0.46,vSteep)*(0.40+0.60*nz(vec2(X*11.0,vY*0.7+tt*0.7)));
  float white=clamp(uFoam*(0.62*lace+0.85*foam)+uWaves*0.30*crest+0.12*smoothstep(0.50,0.85,st),0.0,1.0);
  if(uAround>0.5) white*=smoothstep(0.05,0.7,vUv.y);      // calm where a spring wells up
  float edge=smoothstep(0.0,0.30,vFade-0.24*nz(vec2(X*1.7,vUv.y*0.06)));
  float a=edge*uAmount*clamp(0.20+uBody+0.20*st+0.85*white,0.0,0.95);
  if(a<0.004) discard;
  gl_FragColor=vec4(mix(vec3(0.22,0.40,0.47),vec3(0.80,0.88,0.93),white)*uGlow,a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Falling water (a waterfall, a spout): x = distance along the lip (m), y = how far down the fall
// (0 at the lip, 1 where it lands; 1..2 is the white water lying at its foot). The streaks belong to
// the water: a parcel that left the lip at time tau keeps them on the way down.
const FALL_VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
const FALL_FRAG = /* glsl */ `
uniform sampler2D tNoise; uniform float uTime, uDrop, uT, uStyle, uAmount, uLen, uGlow, uFoam;
varying vec2 vUv;
float nz(vec2 p){ return texture2D(tNoise,p).r; }
void main(){
  float u=vUv.x, s=vUv.y, a; vec3 col;
  if(s>1.0){
    // the foot: churned white water, strongest where the sheet lands, washing outward
    float f=s-1.0, n=nz(vec2(u*0.9,f*0.8-uTime*0.55))*0.6+nz(vec2(u*2.7+0.3,f*2.0-uTime*1.3))*0.4;
    a=uFoam*smoothstep(0.0,0.22,f)*(1.0-smoothstep(0.35,1.0,f))*smoothstep(0.30,0.62,n)*clamp(0.35+0.25*uDrop,0.4,0.9);
    a*=smoothstep(0.0,min(0.3,uLen*0.25),min(u,uLen-u))+step(uLen,0.6);
    col=vec3(0.86,0.92,0.96);
  } else {
    float tau=uTime-s*uT;
    float streak=nz(vec2(u*0.55,tau*0.9))*0.55+nz(vec2(u*2.1,tau*2.6))*0.30+nz(vec2(u*6.3,tau*6.0))*0.15;
    float tear=uStyle>0.5?0.75:smoothstep(clamp(1.3/uDrop,0.12,0.9),1.0,s);
    // a low overflow stays glassy; a tall fall takes in air and turns white
    float aer=smoothstep(0.04,0.45,s)*clamp(uDrop/2.5,0.55,1.0), stc=smoothstep(0.25,0.8,streak);
    a=mix(0.24,0.72,aer)*(0.45+0.85*stc);
    float thr=0.30+0.42*tear;
    a*=mix(1.0,smoothstep(thr,thr+0.10,streak),max(tear,uStyle>0.5?0.85:0.0));
    a*=smoothstep(0.0,min(0.12,uLen*0.2),min(u,uLen-u))*smoothstep(0.0,0.02,s);
    a*=1.0-smoothstep(0.88,1.0,s)*0.6;
    col=mix(vec3(0.42,0.62,0.72),vec3(0.86,0.93,0.97),clamp(aer*(0.35+0.65*stc)*(0.5+0.5*uFoam),0.0,1.0));
  }
  a*=uAmount;
  if(a<0.004) discard;
  gl_FragColor=vec4(col*uGlow,min(a,0.95));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Tileable value noise, 256², 5 octaves (same recipe as AquaFlow Render's). */
export function flowNoise(n = 256) {
  const out = new Uint8Array(n * n * 4); let s = 7;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const acc = new Float32Array(n * n); let amp = 1, tot = 0;
  for (let cells = 4; cells <= 64; cells *= 2) {
    const g = new Float32Array(cells * cells).map(rnd), step = n / cells;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const fx = x / step, fy = y / step, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = g[(y0 % cells) * cells + (x0 % cells)], b = g[(y0 % cells) * cells + ((x0 + 1) % cells)], c = g[((y0 + 1) % cells) * cells + (x0 % cells)], d = g[((y0 + 1) % cells) * cells + ((x0 + 1) % cells)];
      acc[y * n + x] += amp * ((a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy);
    }
    tot += amp; amp *= 0.5;
  }
  let lo = Infinity, hi = -Infinity; for (const v of acc) { lo = Math.min(lo, v / tot); hi = Math.max(hi, v / tot); }
  for (let i = 0; i < n * n; i++) { const v = Math.round((255 * (acc[i] / tot - lo)) / (hi - lo)); out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v; out[i * 4 + 3] = 255; }
  return out;
}

const shapeKey = (f) => JSON.stringify([f.shape, f.path, f.shape === "spread" ? f.radius : f.width]);

export class WaterFlowLayer {
  /**
   * @param T three.js  @param scene the scene to draw into
   * @param options.glow brightness of the water (it is self-lit: a night scene has little light)
   */
  constructor(T, scene, { glow = 0.8 } = {}) {
    this.T = T;
    this.root = new T.Group(); this.root.name = "Water flows";
    this.draftRoot = new T.Group(); this.draftRoot.name = "Water flow being drawn";
    scene.add(this.root); scene.add(this.draftRoot);
    this.entries = new Map();          // id -> { mesh, key, flow }
    this.flows = [];
    this.fallEntries = new Map();      // id -> { mesh, key, fall }
    this.falls = [];
    this.riverEntries = new Map();     // id -> { mesh (the water), steps: [Mesh] (its falls), key, river }
    this.rivers = [];
    this.surfaces = () => [];
    this.time = { value: 0 };
    this.glow = glow;
    this.selectedId = null;
    this.outline = null;
    const tex = new T.DataTexture(flowNoise(), 256, 256, T.RGBAFormat);
    tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.magFilter = T.LinearFilter; tex.minFilter = T.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
    this.noise = tex;
    this._job = 0;
  }

  /** fn() → Object3D[]: what the water can lie on (the placed site models). */
  setSurfaces(fn) { this.surfaces = typeof fn === "function" ? fn : () => []; }

  /** Advance the water by dt seconds (live view). */
  advance(dt) { this.time.value += Math.max(0, Number(dt) || 0); }
  /** Put the water at show time t (frame-exact video). */
  setTime(t) { this.time.value = Math.max(0, Number(t) || 0); }

  _material(flow) {
    const T = this.T;
    const m = new T.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: T.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { tNoise: { value: this.noise }, uTime: this.time, uSpeed: { value: flow.speed }, uAmount: { value: flow.amount },
        uAround: { value: 0 }, uGlow: { value: this.glow }, uFoam: { value: flow.foam ?? 1 }, uWaves: { value: flow.waves ?? 1 }, uBody: { value: 0 } },
    });
    m.userData.aquaflowWaterFlow = true;
    return m;
  }

  _build(flow) {
    const T = this.T;
    const film = drapeFlow(flow, surfaceUnder(T, flow, this.surfaces()), { lift: FLOW_LIFT });
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(film.positions, 3));
    g.setAttribute("uv", new T.BufferAttribute(film.uvs, 2));
    g.setAttribute("aFade", new T.BufferAttribute(film.fades, 1));
    g.setIndex(new T.BufferAttribute(film.indices, 1));
    g.computeVertexNormals();
    return g;
  }

  _apply(entry, flow) {
    const u = entry.mesh.material.uniforms;
    u.uSpeed.value = flow.speed; u.uAmount.value = flow.amount; u.uFoam.value = flow.foam ?? 1; u.uWaves.value = flow.waves ?? 1;
    // A spread: a whole number of noise tiles round the spring, so the ring closes without a seam.
    u.uAround.value = flow.shape === "spread" ? Math.max(3, Math.round((2 * Math.PI * flow.radius * 0.6) / 1.4)) : 0;
    entry.flow = flow;
  }

  /**
   * Show these flows (world frame, see flowInWorld). Only flows whose shape changed are laid again;
   * speed and amount are applied at once.
   */
  sync(flows, { force = false } = {}) {
    const T = this.T;
    this.flows = (flows || []).filter(Boolean);
    const wanted = new Set(this.flows.map((f) => f.id));
    for (const [id, e] of this.entries) if (!wanted.has(id)) { this.root.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); this.entries.delete(id); }
    const todo = [];
    for (const flow of this.flows) {
      const key = shapeKey(flow); let e = this.entries.get(flow.id);
      if (!e) {
        e = { mesh: new T.Mesh(new T.BufferGeometry(), this._material(flow)), key: null, flow };
        e.mesh.name = flow.name || "Water flow"; e.mesh.userData.flowId = flow.id; e.mesh.renderOrder = 4; e.mesh.frustumCulled = false;
        this.root.add(e.mesh); this.entries.set(flow.id, e);
      }
      this._apply(e, flow);
      if (force || e.key !== key) todo.push([e, flow, key]);
    }
    // Laying a flow reads the triangles of the models under it; one flow per turn keeps the view responsive.
    const job = ++this._job;
    const next = () => {
      if (job !== this._job || this.disposed) return;
      const item = todo.shift(); if (!item) { this._outline(); return; }
      const [e, flow, key] = item;
      if (this.entries.get(flow.id) === e) { const g = this._build(flow); e.mesh.geometry.dispose(); e.mesh.geometry = g; e.key = key; }
      if (todo.length) setTimeout(next, 0); else this._outline();
    };
    if (todo.length) next(); else this._outline();
  }

  /**
   * Show these falls (waterfalls and spouts, world frame: engineering/waterFalls.js fallInWorld).
   * Thin water (a small flow) is drawn fainter; nothing here depends on the models.
   */
  syncFalls(falls) {
    const T = this.T;
    this.falls = (falls || []).filter(Boolean);
    const wanted = new Set(this.falls.map((f) => f.id));
    for (const [id, e] of this.fallEntries) if (!wanted.has(id)) { this.root.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); this.fallEntries.delete(id); }
    for (const fall of this.falls) {
      let e = this.fallEntries.get(fall.id);
      if (!e) {
        e = { mesh: new T.Mesh(new T.BufferGeometry(), this._fallMaterial()), key: null, fall };
        e.mesh.name = fall.name || "Waterfall"; e.mesh.userData.flowId = fall.id; e.mesh.renderOrder = 5; e.mesh.frustumCulled = false;
        this.root.add(e.mesh); this.fallEntries.set(fall.id, e);
      }
      const key = JSON.stringify([fall.lip, fall.level, fall.drop, fall.side, fall.speed ?? null, fall.flow, fall.steps ?? 1, fall.stepRun ?? 0]);
      if (e.key !== key) { this._fallGeometry(e.mesh, fall); e.key = key; }
      this._fallLook(e.mesh, fall);
      e.fall = fall;
    }
    this._outline();
  }

  _fallMaterial() {
    const T = this.T, material = new T.ShaderMaterial({
      vertexShader: FALL_VERT, fragmentShader: FALL_FRAG, transparent: true, depthWrite: false, side: T.DoubleSide,
      uniforms: { tNoise: { value: this.noise }, uTime: this.time, uDrop: { value: 1 }, uT: { value: 1 }, uStyle: { value: 0 }, uAmount: { value: 1 },
        uLen: { value: 1 }, uGlow: { value: this.glow }, uFoam: { value: 1 } },
    });
    material.userData.aquaflowWaterFlow = true;
    return material;
  }

  _fallGeometry(mesh, fall) {
    const T = this.T, sh = fallSheet(fall), g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(sh.positions, 3));
    g.setAttribute("uv", new T.BufferAttribute(sh.uvs, 2));
    g.setIndex(new T.BufferAttribute(sh.indices, 1));
    mesh.geometry.dispose(); mesh.geometry = g;
    const u = mesh.material.uniforms; u.uLen.value = sh.length; u.uT.value = sh.T; u.uDrop.value = sh.drop;
  }

  _fallLook(mesh, fall) {
    const u = mesh.material.uniforms;
    u.uStyle.value = fall.style === "rain" ? 1 : 0;
    u.uAmount.value = Math.min(1, 0.45 + 0.55 * Math.sqrt(Math.max(0, fall.flow) / 60)); u.uFoam.value = fall.foam ?? 1;
  }

  /**
   * Show these rivers (world frame: engineering/waterRivers.js riverInWorld): the water at its levels,
   * the same water as a stream but with a body, and a fall at every step.
   */
  syncRivers(rivers) {
    const T = this.T;
    this.rivers = (rivers || []).filter(Boolean);
    const wanted = new Set(this.rivers.map((r) => r.id));
    for (const [id, e] of this.riverEntries) if (!wanted.has(id)) { this._dropRiver(e); this.riverEntries.delete(id); }
    for (const river of this.rivers) {
      let e = this.riverEntries.get(river.id);
      if (!e) {
        const mesh = new T.Mesh(new T.BufferGeometry(), this._material({ speed: river.speed, amount: 1, foam: 0.6, waves: 0.5 }));
        mesh.name = river.name || "River"; mesh.userData.flowId = river.id; mesh.renderOrder = 4; mesh.frustumCulled = false;
        mesh.material.polygonOffset = false;     // a body of water at its own level, not a film on a surface
        this.root.add(mesh);
        e = { mesh, steps: [], key: null, river }; this.riverEntries.set(river.id, e);
      }
      const key = JSON.stringify([river.path, river.flow ?? null]);
      if (e.key !== key) {
        const parts = riverRibbons(river), pos = [], uv = [], fade = [], idx = [];
        for (const r of parts) { const base = pos.length / 3; for (const v of r.positions) pos.push(v); for (const v of r.uvs) uv.push(v); for (const v of r.fades) fade.push(v); for (const i of r.indices) idx.push(i + base); }
        const g = new T.BufferGeometry();
        g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
        g.setAttribute("aFade", new T.Float32BufferAttribute(fade, 1)); g.setIndex(idx); g.computeVertexNormals();
        e.mesh.geometry.dispose(); e.mesh.geometry = g;
        for (const m of e.steps) { this.root.remove(m); m.geometry.dispose(); m.material.dispose(); }
        e.steps = riverRuns(river).steps.map((fall) => {
          const m = new T.Mesh(new T.BufferGeometry(), this._fallMaterial());
          m.name = `${river.name || "River"}: step`; m.userData.flowId = river.id; m.renderOrder = 5; m.frustumCulled = false;
          this._fallGeometry(m, fall); this._fallLook(m, fall); this.root.add(m); return m;
        });
        e.key = key;
      }
      const u = e.mesh.material.uniforms; u.uSpeed.value = river.speed; u.uBody.value = 0.32;
      e.mesh.name = river.name || "River"; e.river = river;
    }
    this._outline();
  }

  _dropRiver(e) {
    for (const m of [e.mesh, ...e.steps]) { this.root.remove(m); m.geometry.dispose(); m.material.dispose(); }
  }

  /** The surfaces moved or finished loading: lay every flow again. */
  refresh() {
    clearTimeout(this._refreshTimer);
    this._refreshTimer = setTimeout(() => { if (!this.disposed) this.sync(this.flows, { force: true }); }, 200);
  }

  /** Mark one flow (while editing); null for none. */
  setSelected(id) { this.selectedId = id || null; this._outline(); }

  _line(points, color, closed = false) {
    const T = this.T, g = new T.BufferGeometry().setFromPoints(points.map((p) => new T.Vector3(p.x, p.y, p.z)));
    const l = new (closed ? T.LineLoop : T.Line)(g, new T.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95, toneMapped: false }));
    l.renderOrder = 9100; return l;
  }

  _ring(c, r, y, color) {
    const pts = []; for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2; pts.push({ x: c.x + Math.cos(a) * r, y, z: c.z + Math.sin(a) * r }); }
    return this._line(pts, color, true);
  }

  _clear(group) { for (const o of [...group.children]) { o.geometry?.dispose(); o.material?.dispose(); group.remove(o); } }

  _outline() {
    if (this.outline) { this._clear(this.outline); this.root.remove(this.outline); this.outline = null; }
    const f = this.flows.find((x) => x.id === this.selectedId), w = f ? null : this.falls.find((x) => x.id === this.selectedId);
    const r = f || w ? null : this.rivers.find((x) => x.id === this.selectedId);
    if (!f && !w && !r) return;
    this.outline = new this.T.Group(); this.outline.name = "selected water";
    if (r) {
      // the river's line at its levels (down each step), and its points, numbered from where the water comes from
      const line = []; for (const p of r.path) { line.push({ x: p.x, y: p.level + 0.05, z: p.z }); if (p.drop > 0) line.push({ x: p.x, y: p.level - p.drop + 0.05, z: p.z }); }
      this.outline.add(this._line(line, 0xffb020));
      for (const [i, p] of r.path.entries()) {
        const dot = new this.T.Mesh(new this.T.SphereGeometry(0.11, 12, 8), new this.T.MeshBasicMaterial({ color: i === 0 ? 0xffffff : 0xffb020, depthTest: false, toneMapped: false }));
        dot.position.set(p.x, p.level + 0.05, p.z); dot.renderOrder = 9101; this.outline.add(dot);
      }
    } else if (w) this.outline.add(this._line(w.lip.map((p) => ({ x: p.x, y: w.level + 0.05, z: p.z })), 0xffb020));
    else if (f.shape === "spread") this.outline.add(this._ring(f.path[0], f.radius, f.path[0].level + 0.05, 0xffb020));
    else this.outline.add(this._line(f.path.map((p) => ({ x: p.x, y: p.level + 0.05, z: p.z })), 0xffb020));
    this.root.add(this.outline);
  }

  /**
   * The flow being drawn: the points clicked so far and where the pointer is.
   * draft: null | { shape, points: [{x, y, z}], hover: {x, y, z} | null, width, radius }
   * shape "path" | "spread" (flows), "fall" (the edge of a waterfall), "spout" (outlet, then where it
   * lands), "nozzle" (a mark where the next nozzle goes).
   */
  setDraft(draft) {
    const T = this.T; this._clear(this.draftRoot);
    if (!draft) return;
    const pts = [...(draft.points || []), ...(draft.hover ? [draft.hover] : [])];
    if (draft.shape === "spread") {
      const c = draft.hover || draft.points?.[0]; if (c) { this.draftRoot.add(this._ring(c, draft.radius || 3, c.y + 0.05, 0x66d9ff)); this.draftRoot.add(this._ring(c, 0.12, c.y + 0.05, 0xffffff)); }
      return;
    }
    if (draft.shape === "nozzle") { if (draft.hover) this.draftRoot.add(this._ring(draft.hover, 0.15, draft.hover.y + 0.05, 0xffffff)); return; }
    if (pts.length >= 2 && draft.shape !== "marks") this.draftRoot.add(this._line(pts.map((p) => ({ x: p.x, y: p.y + 0.05, z: p.z })), 0x66d9ff));
    for (const [i, p] of (draft.points || []).entries()) {
      const dot = new T.Mesh(new T.SphereGeometry(0.09, 12, 8), new T.MeshBasicMaterial({ color: i === 0 ? 0xffffff : 0x66d9ff, depthTest: false, toneMapped: false }));
      dot.position.set(p.x, p.y + 0.05, p.z); dot.renderOrder = 9101; this.draftRoot.add(dot);
    }
    const end = draft.hover || draft.points?.at(-1);
    if (end && draft.width && draft.shape === "path") this.draftRoot.add(this._ring(end, draft.width / 2, end.y + 0.05, 0x66d9ff));
  }

  /** The flow under a ray (picking in the viewport), or null. */
  pick(raycaster) {
    const meshes = [...this.entries.values(), ...this.fallEntries.values()].map((e) => e.mesh);
    for (const e of this.riverEntries.values()) meshes.push(e.mesh, ...e.steps);
    const hit = raycaster.intersectObjects(meshes, false)[0];
    return hit ? hit.object.userData.flowId : null;
  }

  dispose() {
    this.disposed = true; this._job++; clearTimeout(this._refreshTimer);
    for (const e of this.entries.values()) { e.mesh.geometry.dispose(); e.mesh.material.dispose(); }
    for (const e of this.fallEntries.values()) { e.mesh.geometry.dispose(); e.mesh.material.dispose(); }
    this.fallEntries.clear();
    for (const e of this.riverEntries.values()) this._dropRiver(e);
    this.riverEntries.clear();
    this.entries.clear(); this._clear(this.draftRoot); if (this.outline) this._clear(this.outline);
    this.root.parent?.remove(this.root); this.draftRoot.parent?.remove(this.draftRoot);
    this.noise.dispose();
  }
}
