// The body of a clean water jet, shared by the Studio look (streamRibbons.js) and AquaFlow Render (waterShader.js).
//
// Measured by eye on close shots of the Bellagio film (0:23, 1:23, 1:30, 4:21): at the nozzle a jet is a narrow, bright,
// smooth cord; from about a third of its height it turns grainy and its edge ragged; towards the top it opens into a wide
// soft plume that thins out. The grain belongs to the water: it travels with it, stretched along the flow.

// `rise` is time (0 leaving the nozzle … 1 at the top). The shape follows the height reached, rise·(2 − rise): the water is
// slow near the top, so a width that grew with time would open all at once there, into a flat cap.
const heightAt = (rise) => { const b = Math.min(1, Math.max(0, rise)); return b * (2 - b); };

/** Width of the jet relative to its cord at `rise`. */
export const plumeWidth = (rise) => 1 + 4.5 * heightAt(rise) ** 2.2;
/** How much of its light the jet still shows there: the same water spread over a wider plume. */
export const plumeLight = (rise) => 1 - 0.72 * Math.min(1, Math.max(0, rise)) ** 0.8;

export const PLUME_GLSL = /* glsl */ `
float plumeWidth(float b){ b=clamp(b,0.0,1.0); return 1.0+4.5*pow(b*(2.0-b),2.2); }
float plumeLight(float b){ return 1.0-0.72*pow(clamp(b,0.0,1.0),0.8); }`;

/**
 * waterParts(x across −1..1, half width in m, metres along the flow, rise 0..1): the water found there, as
 * x = spray of the plume, y = the clear cord inside it, z = relief: clumps are bright below, where the lamps are, and shaded above.
 *
 * waterLit(beam, cord, parts, x, l): that water under light; it has none of its own. `beam` = lamp light reaching the spray,
 * `cord` = light running up inside the clear stream, `l` = direction to the lamp (x: towards +x of the ribbon, y: towards the
 * eye): the side turned to the lamp is lit, the other one lies in the jet's own shadow.
 */
export const GRAIN_GLSL = /* glsl */ `
float gHash(ivec2 i){ uvec2 v=uvec2(i)*1664525u+1013904223u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; return float(v.x>>8u)/16777216.0; }
float gNoise(vec2 p){ vec2 i=floor(p), f=p-i; f=f*f*(3.0-2.0*f); ivec2 k=ivec2(i);
  return mix(mix(gHash(k),gHash(k+ivec2(1,0)),f.x),mix(gHash(k+ivec2(0,1)),gHash(k+ivec2(1,1)),f.x),f.y); }
vec3 waterParts(float x, float halfW, float along, float b){
  float m=x*halfW, rough=smoothstep(0.03,0.55,b);
  // Seen from far the grain is finer than a pixel: it settles to its mean instead of glittering.
  float near1=clamp(1.6-fwidth(along)*2.2,0.0,1.0), near2=clamp(1.6-fwidth(along)*6.0,0.0,1.0);
  float lump=gNoise(vec2(m*3.5+7.0,along*0.9)), strand=mix(0.5,gNoise(vec2(m*15.0+31.0,along*2.6)),near1), fine=mix(0.5,gNoise(vec2(m*46.0+67.0,along*8.5)),near2);
  float r=abs(x)+rough*(0.95*(lump-0.5)+0.55*(strand-0.5));
  float body=1.0-smoothstep(mix(0.45,0.05,rough),1.0,r);
  float grain=pow(clamp(0.55*strand+0.45*fine,0.0,1.0)*1.75,mix(1.5,3.0,rough));
  // The cord goes on inside the plume and dissolves on the way up.
  float h=b*(2.0-b), w=1.0+4.5*pow(h,2.2), core=exp(-x*x*w*w*2.2)*(1.0-smoothstep(0.35,0.95,b))*mix(1.0,0.6+0.8*strand,rough);
  // The top is a ragged dome: the sides end lower than the middle, each strand at its own height.
  float dome=1.0-smoothstep(0.72,1.0,h+0.22*x*x+0.16*(lump-0.5)+0.14*(strand-0.5));
  float spray=body*mix(1.0,grain,0.55+0.45*rough)*mix(1.0,0.8,rough);
  float below=gNoise(vec2(m*3.5+7.0,along*0.9+0.45)), relief=clamp(1.0+rough*(1.5*(lump-below)+0.9*(strand-0.5)),0.25,1.9);
  // The clear cord is ropy: bright strands with darker water between them.
  float rope=mix(1.0,0.35+1.3*pow(clamp(0.6*strand+0.4*fine,0.0,1.0),1.3),0.45+0.55*near1);
  return dome*vec3(spray*(0.25+0.75*rough),(spray*(1.0-rough)*0.75+0.9*core*rough)*rope,relief);
}
vec3 waterLit(vec3 beam, vec3 cord, vec3 w, float x, vec2 l){
  float n=x*l.x+sqrt(max(0.0,1.0-x*x))*l.y, side=0.12+0.88*smoothstep(-0.75,0.75,n);
  return beam*w.x*w.z*side*1.7+cord*w.y*(0.25+0.75*sqrt(max(0.0,1.0-x*x)))*(0.6+0.4*side);
}`;
