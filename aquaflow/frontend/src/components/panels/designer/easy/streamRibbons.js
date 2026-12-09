// Continuous water streams for the Studio (show) renderer.
//
// A fountain jet at night reads as one glowing stream, not as separate drops: show visualisers
// (Depence R4) draw the coherent part of every jet as a smooth lit ribbon and keep loose drops for
// the spray where the stream breaks up. Here each outlet's stream is the line through the drops
// that left it over the last flight time — each sample keeps the direction the nozzle had when
// that water left — so a swinging head draws S-curves and loops, a jet switching on rises with a
// moving head, and a jet switching off falls away from the nozzle as a detached column.
//
// Drawing: one instanced quad per segment, expanded across the screen in the vertex shader. A
// segment is never thinner than `minPx` pixels; a thinner stream keeps its light by dimming in
// proportion, so distant jets stay continuous without turning into thick lines.

import * as THREE from "three";

export const MAX_STREAM_SEGMENTS = 120000;

const VERTEX = /* glsl */ `
  attribute vec3 aStart;
  attribute vec3 aEnd;
  attribute vec2 aWidth;
  attribute vec3 aColStart;
  attribute vec3 aColEnd;
  uniform vec2 resolution;
  uniform float minPx;
  varying vec3 vCol;
  varying float vAcross;
  void main() {
    vec2 corner = position.xy;
    vec4 c0 = projectionMatrix * modelViewMatrix * vec4(aStart, 1.0);
    vec4 c1 = projectionMatrix * modelViewMatrix * vec4(aEnd, 1.0);
    if (c0.w <= 0.05 || c1.w <= 0.05) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec3(0.0); vAcross = 1.0; return; }
    vec4 c = mix(c0, c1, corner.x);
    vec2 d = (c1.xy / c1.w - c0.xy / c0.w) * resolution;
    float len = length(d);
    vec2 dir = len > 1e-4 ? d / len : vec2(0.0, 1.0);
    vec2 nrm = vec2(-dir.y, dir.x);
    float w = mix(aWidth.x, aWidth.y, corner.x);
    float px = w * projectionMatrix[1][1] * 0.5 * resolution.y / c.w;
    float pxw = max(minPx, px);
    c.xy += nrm * corner.y * pxw / resolution * c.w;
    vCol = mix(aColStart, aColEnd, corner.x) * min(1.0, px / minPx);
    vAcross = corner.y;
    gl_Position = c;
  }`;

const FRAGMENT = /* glsl */ `
  varying vec3 vCol;
  varying float vAcross;
  void main() {
    // A solid lit body of water (Depence draws jets as filled glowing columns, not lines): even
    // across most of its width with a soft edge, plus a brighter glassy core down the middle.
    float a = abs(vAcross), v2 = vAcross * vAcross;
    float body = 1.0 - smoothstep(0.42, 1.0, a);
    float k = 0.62 * body + 0.38 * exp(-v2 * 7.0);
    gl_FragColor = vec4(vCol * k, 1.0);
  }`;

/** The stream mesh: up to `max` segments, each with its own end points, widths and colours. */
export function createStreamMesh(max = MAX_STREAM_SEGMENTS) {
  const geo = new THREE.InstancedBufferGeometry();
  // Two triangles: x along the segment (0 → 1), y across it (-1 → 1). It must be the `position`
  // attribute: three.js takes a geometry's vertex count from it (without it nothing is drawn).
  const corner = new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, -1, 0, 1, 1, 0, 0, 1, 0]);
  geo.setAttribute("position", new THREE.BufferAttribute(corner, 3));
  const inst = (size) => new THREE.InstancedBufferAttribute(new Float32Array(max * size), size).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("aStart", inst(3));
  geo.setAttribute("aEnd", inst(3));
  geo.setAttribute("aWidth", inst(2));
  geo.setAttribute("aColStart", inst(3));
  geo.setAttribute("aColEnd", inst(3));
  geo.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    uniforms: { resolution: { value: new THREE.Vector2(1280, 720) }, minPx: { value: 2.2 } },
    vertexShader: VERTEX, fragmentShader: FRAGMENT,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.userData.max = max;
  return mesh;
}

/**
 * Fills the stream mesh one polyline at a time. `point(x, y, z, width, r, g, b)` adds a sample;
 * `cut()` ends the current stream (water switched off, or the stream landed).
 */
export function createStreamWriter(mesh) {
  const geo = mesh.geometry, max = mesh.userData.max;
  const S = geo.attributes.aStart.array, E = geo.attributes.aEnd.array, W = geo.attributes.aWidth.array;
  const CS = geo.attributes.aColStart.array, CE = geo.attributes.aColEnd.array;
  let n = 0, has = false, px = 0, py = 0, pz = 0, pw = 0, pr = 0, pg = 0, pb = 0;
  return {
    get count() { return n; },
    get full() { return n >= max; },
    point(x, y, z, w, r, g, b) {
      if (has && n < max && (r + g + b > 1e-4 || pr + pg + pb > 1e-4)) {
        const k3 = n * 3, k2 = n * 2;
        S[k3] = px; S[k3 + 1] = py; S[k3 + 2] = pz;
        E[k3] = x; E[k3 + 1] = y; E[k3 + 2] = z;
        W[k2] = pw; W[k2 + 1] = w;
        CS[k3] = pr; CS[k3 + 1] = pg; CS[k3 + 2] = pb;
        CE[k3] = r; CE[k3 + 1] = g; CE[k3 + 2] = b;
        n += 1;
      }
      has = true; px = x; py = y; pz = z; pw = w; pr = r; pg = g; pb = b;
    },
    cut() { has = false; },
    finish() {
      geo.instanceCount = n;
      for (const name of ["aStart", "aEnd", "aWidth", "aColStart", "aColEnd"]) {
        const a = geo.attributes[name];
        a.needsUpdate = true;
        a.clearUpdateRanges?.();
        a.addUpdateRange?.(0, n * a.itemSize);
      }
      return n;
    },
  };
}

/**
 * How many segments each outlet's stream gets: a crowded show shares the budget, a single jet
 * gets a smooth curve. A swinging head needs more samples to draw its loops.
 */
export function streamSegments({ activeJets, outlets, budget = MAX_STREAM_SEGMENTS, swing = false }) {
  const perJet = Math.max(12, Math.min(160, Math.floor(budget / Math.max(1, activeJets))));
  const max = swing ? 48 : 28;
  return Math.max(4, Math.min(max, Math.floor(perJet / Math.max(1, outlets))));
}

/**
 * Stream width (m) at its base for a jet of nominal height H, widening as it breaks up.
 * The glassy core plus the lit sheath of fine drops around it, as Depence R4 draws it
 * (≈ 0.3 m on an 8 m jet, 0.4 m on a 14 m jet). An air blast is a thick foaming column
 * (≈ 1.4 m on a 50 m cannon), always wider than any water jet.
 */
export function streamWidth(H, breakup, spread = 0.02, blast = false) {
  const h = Math.max(0, H);
  // Measured against Depence R4 close-ups: a 14 m jet reads about 0.4 m wide (core + lit sheath).
  const base = blast ? Math.min(1.6, 0.6 + 0.016 * h)
    : Math.min(0.6, 0.2 + 0.014 * h) * (1 + Math.max(0, spread - 0.02) * 8);
  return base * (1 + (blast ? 2.5 : 1.2) * Math.max(0, Math.min(1, breakup)) ** 1.5);
}
