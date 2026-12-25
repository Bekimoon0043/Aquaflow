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
import { GRAIN_GLSL } from "../../../../engineering/waterGrain";

export const MAX_STREAM_SEGMENTS = 120000;

const VERTEX = /* glsl */ `
  attribute vec3 aStart;
  attribute vec3 aEnd;
  attribute vec3 aBefore;   // the point before aStart and the one after aEnd: neighbours share one edge, no gap in a bend
  attribute vec3 aAfter;
  attribute vec2 aWidth;
  attribute vec4 aFlow;     // clean water: metres along the flow and rise (0..1) at both ends; rise < 0 = the plain ribbon
  attribute vec3 aColStart;
  attribute vec3 aColEnd;
  uniform vec2 resolution;
  uniform float minPx;
  varying vec3 vCol;
  varying float vAcross;
  varying vec3 vFlow;
  varying float vSide;
  void main() {
    vSide = 0.0;
    vec2 corner = position.xy;
    vec4 c0 = projectionMatrix * modelViewMatrix * vec4(aStart, 1.0);
    vec4 c1 = projectionMatrix * modelViewMatrix * vec4(aEnd, 1.0);
    if (c0.w <= 0.05 || c1.w <= 0.05) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec3(0.0); vAcross = 1.0; vFlow = vec3(0.0); return; }
    vec4 c = mix(c0, c1, corner.x);
    vec2 d = (c1.xy / c1.w - c0.xy / c0.w) * resolution;
    float len = length(d);
    vec2 dir = len > 1e-4 ? d / len : vec2(0.0, 1.0);
    vec2 nrm = vec2(-dir.y, dir.x);
    vec4 cn = projectionMatrix * modelViewMatrix * vec4(corner.x < 0.5 ? aBefore : aAfter, 1.0);
    if (cn.w > 0.05) {
      vec2 e = corner.x < 0.5 ? (c0.xy / c0.w - cn.xy / cn.w) * resolution : (cn.xy / cn.w - c1.xy / c1.w) * resolution;
      float el = length(e);
      if (el > 1e-3) {
        vec2 mid = nrm + vec2(-e.y, e.x) / el;
        float ml = length(mid);
        if (ml > 0.7) { mid /= ml; nrm = mid / max(0.6, dot(mid, nrm)); }   // a sharp fold keeps its own edge
      }
    }
    vSide = -nrm.y;   // the lamps stand below: the ribbon's side that looks down is lit
    float w = mix(aWidth.x, aWidth.y, corner.x);
    float px = w * projectionMatrix[1][1] * 0.5 * resolution.y / c.w;
    float pxw = max(minPx, px);
    c.xy += nrm * corner.y * pxw / resolution * c.w;
    vCol = mix(aColStart, aColEnd, corner.x) * min(1.0, px / minPx);
    vAcross = corner.y;
    vFlow = vec3(0.5 * w * max(1.0, minPx / max(px, 1e-3)), mix(aFlow.xy, aFlow.zw, corner.x));
    gl_Position = c;
  }`;

const FRAGMENT = /* glsl */ `
  varying vec3 vCol;
  varying float vAcross;
  varying vec3 vFlow;
  varying float vSide;
  ${GRAIN_GLSL}
  void main() {
    vec3 parts = waterParts(vAcross, max(1e-3, vFlow.x), vFlow.y, max(0.0, vFlow.z));
    if (vFlow.z >= 0.0) { gl_FragColor = vec4(waterLit(vCol * vec3(0.62, 0.52, 0.38), vCol, parts, vAcross, vec2(vSide, 0.0)), 1.0); return; }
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
  geo.setAttribute("aBefore", inst(3));
  geo.setAttribute("aAfter", inst(3));
  geo.setAttribute("aWidth", inst(2));
  geo.setAttribute("aFlow", inst(4));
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
  const B = geo.attributes.aBefore.array, A = geo.attributes.aAfter.array;
  const F = geo.attributes.aFlow.array;
  let pf = 0, pb = -1;
  let joined = false;   // the last segment ends where the next one starts
  let n = 0, has = false, px = 0, py = 0, pz = 0, pw = 0, pr = 0, pg = 0, pbl = 0;
  return {
    get count() { return n; },
    get full() { return n >= max; },
    /** `along` (m, travels with the water) and `rise` (0 nozzle … 1 top) draw clean water; without them a plain ribbon. */
    point(x, y, z, w, r, g, b, along = 0, rise = -1) {
      if (has && n < max && (r + g + b > 1e-4 || pr + pg + pbl > 1e-4)) {
        const k3 = n * 3, k2 = n * 2;
        S[k3] = px; S[k3 + 1] = py; S[k3 + 2] = pz;
        E[k3] = x; E[k3 + 1] = y; E[k3 + 2] = z;
        // Ends without a neighbour repeat their own point.
        B[k3] = joined ? S[k3 - 3] : px; B[k3 + 1] = joined ? S[k3 - 2] : py; B[k3 + 2] = joined ? S[k3 - 1] : pz;
        A[k3] = x; A[k3 + 1] = y; A[k3 + 2] = z;
        if (joined) { A[k3 - 3] = x; A[k3 - 2] = y; A[k3 - 1] = z; }
        joined = true;
        W[k2] = pw; W[k2 + 1] = w;
        const k4 = n * 4; F[k4] = pf; F[k4 + 1] = pb; F[k4 + 2] = along; F[k4 + 3] = rise;
        CS[k3] = pr; CS[k3 + 1] = pg; CS[k3 + 2] = pbl;
        CE[k3] = r; CE[k3 + 1] = g; CE[k3 + 2] = b;
        n += 1;
      } else joined = false;
      has = true; px = x; py = y; pz = z; pw = w; pr = r; pg = g; pbl = b; pf = along; pb = rise;
    },
    cut() { has = false; joined = false; },
    finish() {
      geo.instanceCount = n;
      for (const name of ["aStart", "aEnd", "aBefore", "aAfter", "aWidth", "aFlow", "aColStart", "aColEnd"]) {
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
