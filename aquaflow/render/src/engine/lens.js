// The lens of the render camera: depth of field by moving the eye over the lens opening, one place per sub-frame, and
// shearing the view so the plane at the focus distance stays where it is (thin lens). Pure maths on three.js matrices.
import * as THREE from "three";

/**
 * Sub-frames a frame gets while depth of field is on, per quality's own count (QUALITY[..].sub): twice as many, one
 * place on the lens each. The gaps between them are closed on the screen (LENS_FILL_FRAG, the water's own jitter), so
 * the blur is smooth at these counts; they are chosen so every share of the lamps (QUALITY[..].share) and the mirrored
 * view still look through the whole lens. Live stays at 1: no blur in the moving preview.
 */
export const DOF_SUB = { 1: 1, 4: 8, 10: 21, 24: 48 };
export function dofSub(sub) { return DOF_SUB[sub] || (sub > 1 ? Math.min(64, sub * 2) : 1); }

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
/** i → a place in 0..n-1, every place once, in a scrambled order (i × m mod n with m coprime to n). */
export function scramble(i, n, m) { let k = m; while (gcd(n, k) > 1) k++; return (i * k) % n; }
/**
 * Place of sub-frame i of n on the unit lens disc: a sunflower spiral (an even cover for any n), visited in a scrambled
 * order, so every second sub-frame (the mirrored view) and every fourth or fifth (a share of the lamps) still sees
 * through the whole lens, not one arm of the spiral.
 */
export function lensPoint(i, n) { const N = Math.max(1, n), j = scramble(i, N, 7), r = Math.sqrt((j + 0.5) / N), a = j * 2.399963229728653; return [r * Math.cos(a), r * Math.sin(a)]; }

/**
 * Radius (m) of the lens opening for a blur given in % of the picture's width: a light far behind the focus spreads
 * over that share of the picture (so does a point at half the focus distance; nearer points spread more). The blur
 * disc of a point at depth d is then width × blur × |1 − focus / d| pixels across, whatever the lens angle.
 */
export function lensRadius(blurPct, focus, fovDeg, aspect) {
  const b = Math.max(0, Number(blurPct) || 0) / 100, f = Math.max(0, Number(focus) || 0);
  return b * f * aspect * Math.tan(((fovDeg || 50) * Math.PI) / 360);
}
/** Width in pixels of the blur disc of a point at depth d (m along the view), for the same numbers. */
export function blurPixels(blurPct, focus, depth, width) { return depth > 0 ? width * (Math.max(0, blurPct) / 100) * Math.abs(1 - focus / depth) : 0; }

/**
 * Shears a projection matrix for an eye moved by (dx, dy) metres along the camera's right and up axes, so a point on
 * the plane `focus` metres in front of the camera lands on the same pixel as before. Changes and returns P.
 */
export function shearForLens(P, dx, dy, focus) { const e = P.elements; e[8] -= (e[0] * dx) / focus; e[9] -= (e[5] * dy) / focus; return P; }
/** The view matrix of that moved eye (the camera keeps its direction). */
export function viewForLens(view, dx, dy) { return new THREE.Matrix4().makeTranslation(-dx, -dy, 0).multiply(view); }
/** The moved eye in the world: camera = a THREE camera with an up-to-date matrixWorld. */
export function eyeForLens(camera, dx, dy) { const e = camera.matrixWorld.elements; return new THREE.Vector3(e[12] + e[0] * dx + e[4] * dy, e[13] + e[1] * dx + e[5] * dy, e[14] + e[2] * dx + e[6] * dy); }

/**
 * Where in the shutter sub-frame i of n looks (0 = the shutter opens, 1 = the frame's own time): n even steps, in an
 * order that follows neither the lens spiral nor the lamp shares.
 */
export function shutterShare(i, n) { const N = Math.max(1, n); return (scramble(i, N, 11) + 0.5) / N; }

/**
 * How far (in blur-disc radii) one lens sample is spread on the screen so n samples close into a smooth disc instead
 * of n copies: the radius of a disc with 1/n of the blur disc's area, and a little over.
 */
export function fillShare(n) { return 1.2 / Math.sqrt(Math.max(1, n)); }
/** Largest fill radius in pixels (a strong blur with few samples keeps a trace of its samples rather than smearing more). */
export function fillMax(height) { return Math.max(4, 0.035 * height); }

/**
 * Fills the gaps between the lens samples: each sub-frame's solid scene (everything in the depth picture: site, ground,
 * pool, lamps) is spread over the small patch its lens sample stands for, by its own depth. Sharp things stay sharp
 * (their patch is under a pixel); a blurred thing in front spreads over what is behind it, never the other way.
 * tSrc: the scene so far, tPos.w: depth along the view; uCoc: blur-disc radius in pixels at |1 − focus / depth| = 1.
 */
export const LENS_FILL_FRAG = /* glsl */ `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 outC;
uniform sampler2D tSrc, tPos; uniform vec2 uPx; uniform float uFocus, uCoc, uFill, uMax, uSeed;
float fillOf(float d){ return min(uMax, uFill*uCoc*abs(1.0-uFocus/max(d,0.05))); }
void main(){
  vec3 c0=textureLod(tSrc,vUv,0.0).rgb; float dc=textureLod(tPos,vUv,0.0).w, rc=fillOf(dc);
  float a0=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233))+uSeed*3.71)*43758.5453)*6.2831853;
  // the widest patch that could reach this pixel: six looks around, at the largest patch size and at half of it
  float rs=rc; for(int i=0;i<6;i++){ float a=a0+float(i)*1.0471976, l=uMax*((i&1)==0?1.0:0.5); float r=fillOf(textureLod(tPos,vUv+vec2(cos(a),sin(a))*l*uPx,0.0).w); if(r>=0.5*l) rs=max(rs,r); }
  if(rs<0.6){ outC=vec4(c0,1.0); return; }
  vec3 sum=c0; float n=1.0;
  for(int k=0;k<16;k++){
    float rho=rs*sqrt((float(k)+0.5)/16.0), a=a0+float(k)*2.3999632; vec2 uv=vUv+vec2(cos(a),sin(a))*rho*uPx;
    float d=textureLod(tPos,uv,0.0).w, r=fillOf(d); if(d>dc*1.03+0.05) r=min(r,rc);   // what lies behind does not spread over a sharper thing in front
    if(r>=rho){ sum+=textureLod(tSrc,uv,0.0).rgb; n+=1.0; }
  }
  outC=vec4(sum/n,1.0);
}`;
