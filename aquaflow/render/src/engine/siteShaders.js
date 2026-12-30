// Site, lamps, pool surface and film shaders. World space, linear light, metres.
import { FLOW_HEADROOM } from "@af/engineering/waterFlow.js";

/**
 * What a surface gives back as a mirror, shared by the light, base and reflection passes (GLSL).
 * The emission buffer's alpha is the metal share 0..1: a metal has no colour of its own, it tints what it mirrors.
 *   glossOf(ro)        how much of a surface this rough is a mirror: all of it when polished, none when matt
 *   diffuseOf(m, ro)   share of the surface colour that is lit as paint: a polished metal has none, a rough one all of it
 *   fresnelOf(...)     the mirror's strength toward the eye (vh = cos between view and the facet)
 */
export const SURFACE = /* glsl */ `
float glossOf(float ro){ return 1.0-smoothstep(0.25,0.55,ro); }
float diffuseOf(float m, float ro){ return 1.0-clamp(m,0.0,1.0)*glossOf(ro); }
vec3 fresnelOf(vec3 albedo, float m, float vh){
  vec3 f0=mix(vec3(0.04),albedo,clamp(m,0.0,1.0)); return f0+(1.0-f0)*pow(1.0-clamp(vh,0.0,1.0),5.0);
}`;

export const FULL_VERT = /* glsl */ `precision highp float; out vec2 vUv; void main(){ vUv=position.xy*0.5+0.5; gl_Position=vec4(position.xy,0.0,1.0); }`;

/** Models and ground → position + distance, normal + roughness, albedo + kind, emission. */
export const GEO_VERT = /* glsl */ `
precision highp float;
uniform mat4 uVP; uniform float uMirror, uMH; uniform mat3 uUvM;
out vec3 vP, vN; out vec2 vT; out float vW; out vec3 vC;
#include <skinning_pars_vertex>
#ifdef VCOL
#endif
#ifdef WETV
in float _wet; out float vWet;   // wet stone a model carries (riverMesh.js)
#endif
void main(){
  mat4 m=modelMatrix;
  #ifdef USE_INSTANCING
  m=m*instanceMatrix;
  #endif
  #ifdef USE_SKINNING
  // a model with a skeleton (an animated figure): the bones move the vertex first, as three.js does
  vec3 transformed=position, objectNormal=normal;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vec4 w=m*vec4(transformed,1.0); vP=w.xyz; vN=mat3(m)*objectNormal; vT=(uUvM*vec3(uv,1.0)).xy;
  #else
  vec4 w=m*vec4(position,1.0); vP=w.xyz; vN=mat3(m)*normal; vT=(uUvM*vec3(uv,1.0)).xy;
  #endif
  #ifdef WETV
  vWet=_wet;
  #endif
  #ifdef VCOL
  vC=color.rgb;
  #else
  vC=vec3(1.0);
  #endif
  if(uMirror>0.5) w.y=2.0*uMH-w.y;
  gl_Position=uVP*w; vW=gl_Position.w;
}`;
export const GEO_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
#define FLOW_GLOW 0.018
#define FLOW_HEADROOM ${FLOW_HEADROOM.toFixed(3)}
uniform vec3 uColor, uEmis, uCam, uFlowC, uLavaC; uniform float uRough, uMirror, uMH, uClip, uKind, uHasMap, uHasEm, uHasN, uCut, uWet, uFlowSpeed, uTime, uLava, uPool;
uniform sampler2D tCLevel, tCBed; uniform vec4 uCBox;   // the water level map of the contact map (engine._contact): wet stone at the waterline
uniform float uMetal, uHasRM, uHasMM, uHasAO, uAoK, uOpacity, uBlend, uSub, uSubN, uLevel, uRain; uniform vec2 uNS;   // metal share; roughness / metal / occlusion pictures; see-through: opacity, 1 = blended; sub-frame
uniform sampler2D map, emap, nmap, rmap, mmap, aomap, tNoise, tFlowA, tFlowB, tFlowK; uniform vec4 uFlowBox;
in vec3 vP, vN; in vec2 vT; in float vW; in vec3 vC;
#ifdef WETV
in float vWet;
#endif
#ifdef TRI
uniform vec2 uTri;   // material extras.aquaflowTri { tile, moss }: pictures laid on from three sides in world space, tile metres a picture; moss 0..1 on what faces up
vec4 tri3(sampler2D s, vec3 p, vec3 w){ return texture(s,p.zy)*w.x+texture(s,p.xz)*w.y+texture(s,p.xy)*w.z; }
#endif
layout(location=0) out vec4 oP; layout(location=1) out vec4 oN; layout(location=2) out vec4 oA; layout(location=3) out vec4 oE;
float nz(vec2 p){ return texture(tNoise,p).r; }
float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
// ── lava ──
// Glow of molten rock by heat 0..1.3: dull red, orange, yellow, near white. Linear light, far above 1 when hot.
vec3 heat(float t){
  t=clamp(t,0.0,1.3);
  vec3 c=vec3(smoothstep(0.0,0.30,t), 0.82*pow(smoothstep(0.18,0.95,t),1.7), 0.50*pow(smoothstep(0.62,1.2,t),2.2));
  return c*(0.25+11.0*t*t);
}
vec2 lh2(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
// Crust plates: x = distance to the nearest crack (0 on it), yz = the plate.
vec3 plates(vec2 p){
  vec2 n=floor(p), f=fract(p), id=vec2(0.0); float d1=8.0, d2=8.0;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)), r=g+lh2(n+g)-f; float d=dot(r,r);
    if(d<d1){ d2=d1; d1=d; id=n+g; } else if(d<d2) d2=d; }
  return vec3(sqrt(d2)-sqrt(d1), id);
}
// ── water the designer drew over the site (type "flow") ──
// The flow map, seen from above over uFlowBox (x0, z0, width, depth; no width = no flows):
//   tFlowA  distance run (m), across (m from the centreline), water amount 0..1, ceiling (m)
//   tFlowB  flow direction x, z, 1 for a spread else 0, speed (m/s)
//   tFlowK  white water and wave fronts of the flow there, each 0..2 stored as half (8 bit)
// Returns the water amount at a point (before the ceiling). Only texels that carry water give their distance,
// direction and speed, so nothing smears toward the dry texels at the banks; the amount itself fades into them.
float flowAt(vec2 xz, out vec4 fa, out vec4 fb, out vec2 fk){
  fa=vec4(0.0); fb=vec4(0.0); fk=vec2(1.0); if(uFlowBox.z<=0.0) return 0.0;
  vec2 sz=vec2(textureSize(tFlowA,0)), f=(xz-uFlowBox.xy)/uFlowBox.zw*sz-0.5;
  if(f.x<-0.5||f.y<-0.5||f.x>sz.x-0.5||f.y>sz.y-0.5) return 0.0;      // outside the map: dry
  ivec2 b=ivec2(floor(f)), hi=ivec2(sz)-1; vec2 w=fract(f), ks=vec2(0.0); float am=0.0, ws=0.0;
  for(int k=0;k<4;k++){
    ivec2 o=ivec2(k&1,k>>1), q=clamp(b+o,ivec2(0),hi); float wk=(o.x==1?w.x:1.0-w.x)*(o.y==1?w.y:1.0-w.y); vec4 ta=texelFetch(tFlowA,q,0);
    am+=wk*ta.z; if(ta.z>0.0){ fa+=wk*ta; fb+=wk*texelFetch(tFlowB,q,0); ks+=wk*texelFetch(tFlowK,q,0).xy; ws+=wk; }
  }
  if(ws<=0.0) return 0.0;
  fa/=ws; fb/=ws; fk=ks/ws*2.0; return am;
}
void main(){
  if(uMirror>0.5&&(vP.y<uClip||abs(vP.y-uMH)<0.03)) discard;   // a sheet lying in the water plane would hide everything the water mirrors
  // Natural water over a modelled bed (the bed map of engine._contact): the water surface is left out there, so the bed itself
  // is drawn and lit, and POOL_FRAG looks down through the water at it. A pool without a modelled floor keeps its surface.
  if(uKind>8.5&&uCBox.z>0.0){ vec2 cg=(vP.xz-uCBox.xy)/uCBox.zw;
    if(cg.x>0.0&&cg.y>0.0&&cg.x<1.0&&cg.y<1.0){ vec2 bd=texelFetch(tCBed,ivec2(cg*vec2(textureSize(tCBed,0))),0).rg; if(bd.g>0.5&&vP.y-bd.r<12.0) discard; } }
  vec3 N=normalize(vN); vec3 cam=uCam; if(uMirror>0.5) cam.y=2.0*uMH-cam.y;
  // A site with polished level ground near the water level (uLevel): that ground mirrors the scene itself, and REFL_FRAG reads the
  // mirrored view for it. So all level ground there is left out of the mirrored view where that looks at it from below: a mirror
  // lying flat never shows the top of the ground, and mirrored it would hide what the paving has to show.
  // Near the water level every level face goes; higher up (a raised plaza, steps, to 3 m) only faces whose own normal points up, so
  // the underside of a canopy or a bridge stays in the reflection.
  { float hy=vP.y-uMH; if(uMirror>0.5&&uLevel>0.5&&cam.y<vP.y&&((abs(N.y)>0.92&&abs(hy)<0.7)||(N.y>0.92&&hy>=0.7&&hy<3.0))) discard; }
  if(dot(N,cam-vP)<0.0&&!(uKind>6.5&&uKind<7.5)) N=-N;   // a leaf (kind 7) keeps its normal: it is lit through from behind
  vec3 Ng=N; vec4 c=vec4(uColor*vC,1.0); float ro=uRough, me=uMetal, occ=1.0, al=uOpacity;
  // Wet from the model's own running water (props.waterFlow), else from a flow the designer drew over it.
  float wet=uWet, drawn=0.0, glowW=0.0, dRun=0.0, dA=0.0, dT=0.0; vec4 fa=vec4(0.0), fb=vec4(0.0); vec2 dO=vec2(1.0,0.0), tuv=vT, fk=vec2(1.0);
  vec2 gx=dFdx(vP.xz), gy=dFdy(vP.xz), tx=dFdx(vT), ty=dFdy(vT);   // screen steps of the ground and of its picture (taken outside any branch)
  if(wet<=0.0&&uKind<8.5&&uLava<0.5){
    wet=flowAt(vP.xz,fa,fb,fk);
    // What is above the ceiling is overhead, not wet. Steps and slopes carry the water up to the ceiling (the clicked level plus
    // headroom); a wall or a post standing in the water stays dry above the clicked level.
    float top=fa.w-(FLOW_HEADROOM-0.08)*smoothstep(0.45,0.8,1.0-abs(N.y));
    wet*=1.0-smoothstep(top-0.1,top,vP.y); drawn=step(1e-4,wet);
  }
  if(drawn>0.5){
    // Its own coordinates: dRun = distance run, dA = position across (a stream: 50 m count as one turn, so the pattern is
    // as fine as on a ring of 8 m radius; a spread: turns round the spring), dO = the way it runs, dT = its own clock.
    dRun=max(fa.x,1e-3); dO=normalize(fb.xy+vec2(1e-5,0.0)); dT=uTime*fb.w; dA=fb.z>0.5?atan(dO.y,dO.x)/6.28318:fa.y/50.0;
    // The ground is seen through the ripples of the water: its picture wavers, and the wavering travels with the flow.
    // (off = how far the picture is shifted, in metres on the ground; k = the same in screen steps.)
    float det=gx.x*gy.y-gy.x*gx.y;
    if(uHasMap>0.5&&abs(det)>1e-10){
      float ru=(dRun-dT)*0.55; vec2 off=(vec2(nz(vec2(dA*90.0,ru)),nz(vec2(dA*90.0+0.37,ru+0.5)))-0.5)*0.11*wet;
      vec2 k=vec2(gy.y*off.x-gy.x*off.y,gx.x*off.y-gx.y*off.x)/det; tuv+=tx*k.x+ty*k.y;
    }
  }
  #ifdef TRI
  // each stone (a vertex colour of its own) takes another part of the picture; slow stains hide that it repeats
  vec3 tw=pow(abs(Ng),vec3(5.0)); tw/=tw.x+tw.y+tw.z; vec3 tp=vP/uTri.x+fract(vC*vec3(37.1,53.7,71.3)*4.0);
  c.rgb*=tri3(map,tp,tw).rgb*(0.72+0.56*(tri3(tNoise,vP*0.21,tw).r*0.6+tri3(tNoise,vP*0.83,tw).r*0.4)); if(uHasRM>0.5) ro*=tri3(rmap,tp,tw).g; if(uHasAO>0.5) occ=mix(1.0,tri3(aomap,tp,tw).r,uAoK);
  if(uHasN>0.5){ vec3 nx=texture(nmap,tp.zy).xyz*2.0-1.0, ny=texture(nmap,tp.xz).xyz*2.0-1.0, nz3=texture(nmap,tp.xy).xyz*2.0-1.0;
    N=normalize(N+uNS.x*(tw.x*vec3(0.0,nx.y,nx.x)+tw.y*vec3(ny.x,0.0,ny.y)+tw.z*vec3(nz3.x,nz3.y,0.0))); }
  if(uTri.y>0.0){ float mk=uTri.y*smoothstep(0.50,0.80,Ng.y*0.75+0.45*tri3(tNoise,vP*0.55,tw).r+0.22*(tri3(tNoise,vP*3.1,tw).r-0.5)-0.12);
    #ifdef WETV
    mk*=smoothstep(0.02,0.35,vWet)*(1.0-smoothstep(0.80,0.98,vWet));
    #endif
    c.rgb=mix(c.rgb,vec3(0.060,0.085,0.018)*(0.55+0.9*tri3(tNoise,vP*6.0,tw).r),mk*0.85); ro=mix(ro,0.95,mk); }
  #else
  if(uHasMap>0.5){ vec4 t=texture(map,tuv); if(uBlend<0.5&&t.a<uCut) discard; c.rgb*=t.rgb; al*=t.a; }
  // The pictures of a PBR material (glTF): roughness in green, metal in blue, occlusion in red.
  if(uHasRM>0.5) ro*=texture(rmap,vT).g; if(uHasMM>0.5) me*=texture(mmap,vT).b; if(uHasAO>0.5) occ=mix(1.0,texture(aomap,vT).r,uAoK);
  #endif
  ro=clamp(ro,0.03,1.0);
  if(uBlend>0.5){
    // A see-through surface that is not glass (a veil, a banner, the soft edge of a leaf; glass has its own pass, GLASS_FRAG)
    // is kept in a share of the pixels equal to its opacity, another set of pixels every sub-frame: the average of the
    // sub-frames is the surface laid over what is behind it, in any order. Surfaces at different depths and the two sides
    // of one sheet take sets that do not follow each other.
    float slab=floor(log2(max(vW,0.01))*9.0)+(gl_FrontFacing?0.0:0.5);
    if(fract(hh(gl_FragCoord.xy+slab*7.31)+(uSub+0.5)/uSubN)>=al) discard;
  }
  #ifndef TRI
  if(uHasN>0.5){
    vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 u1=dFdx(vT),u2=dFdy(vT); vec3 a=cross(dp2,N),b=cross(N,dp1);
    vec3 T=a*u1.x+b*u2.x,B=a*u1.y+b*u2.y; float iv=inversesqrt(max(1e-12,max(dot(T,T),dot(B,B))));
    vec3 n=texture(nmap,vT).xyz*2.0-1.0; n.xy*=uNS; N=normalize(mat3(T*iv,B*iv,N)*n);
  }
  #endif
  if(uKind>0.5&&uKind<1.5){          // paving: 0.6 m stone slabs, joints, stains
    vec2 p=vP.xz/0.6; p.x+=0.5*mod(floor(p.y),2.0); vec2 f=fract(p), id=floor(p);
    float far=clamp(1.0-vW/55.0,0.0,1.0);
    float j=smoothstep(0.0,0.025,min(min(f.x,1.0-f.x),min(f.y,1.0-f.y)));
    float tone=fract(sin(dot(id,vec2(12.98,78.23)))*43758.5);
    c.rgb*=mix(1.0,mix(0.45,1.0,j),far)*(0.86+0.22*tone*far)*(0.72+0.5*nz(vP.xz*0.045))*(0.85+0.3*nz(vP.xz*0.9));
    ro=0.55+0.25*nz(vP.zx*0.07);
  } else if(uKind>1.5&&uKind<2.5){   // grass
    float a=nz(vP.xz*0.9), b=nz(vP.xz*4.3+0.3), d=nz(vP.xz*0.035);
    c.rgb=mix(c.rgb,vec3(dot(c.rgb,vec3(0.33))),0.35)*0.6*(0.35+0.9*a*mix(1.0,b*1.6,clamp(1.0-vW/40.0,0.0,1.0)))*(0.65+0.7*d); ro=1.0;
    N=normalize(N+vec3(a-0.5,0.0,b-0.5)*0.9);
  } else if(uKind>2.5&&uKind<3.5){   // plain concrete / render: weathering so it is never a flat colour
    float up=abs(N.y); vec2 q=up>0.5?vP.xz:vec2(vP.x+vP.z,vP.y);
    c.rgb*=0.80+0.28*nz(q*0.11)+0.14*(nz(q*vec2(1.3,0.35))-0.5)+0.10*(nz(q*3.1)-0.5);
  }
  // Stone at a water surface is wet and dark under the water and a hand's width above it, more where the splash reaches.
  if(uCBox.z>0.0&&uKind<8.5&&uLava<0.5){
    vec2 cg=(vP.xz-uCBox.xy)/uCBox.zw;
    if(cg.x>0.0&&cg.y>0.0&&cg.x<1.0&&cg.y<1.0){
      // a wall stands on the very edge of the water: look 3 texels around for the level
      ivec2 sz=textureSize(tCLevel,0), q=ivec2(cg*vec2(sz)); vec2 lv=vec2(0.0);
      for(int k=0;k<5;k++){ ivec2 o=k==0?ivec2(0):ivec2(k==1?3:k==2?-3:0,k==3?3:k==4?-3:0); vec2 t=texelFetch(tCLevel,clamp(q+o,ivec2(0),sz-1),0).rg; if(t.g>0.5){ lv=t; break; } }
      if(lv.g>0.5){ float h=vP.y-lv.r, w=nz(vec2(vP.x+vP.z,vP.y)*1.3)*0.6+nz(vP.xz*0.9)*0.4, k=(1.0-smoothstep(0.02,0.08+0.22*w,h))*step(-12.0,h);
        c.rgb*=1.0-0.5*k; ro=mix(ro,min(ro,0.14),k); me*=1.0-k; }
    }
  }
  #ifdef WETV
  { // stone at the waterline of a river mesh: dark, richer in colour and glossy, with an uneven edge
    float k=smoothstep(0.30,0.62,vWet+0.34*(nz(vP.xz*1.9+vP.y*0.7)-0.5)+0.16*(nz(vP.xz*7.3-vP.y*2.1)-0.5));
    float l=dot(c.rgb,vec3(0.3,0.55,0.15)); c.rgb=mix(c.rgb,max(vec3(0.0),mix(vec3(l),c.rgb,1.25))*0.48,k); ro=mix(ro,min(ro,0.16+0.25*ro),k); }
  #endif
  if(uRain>0.0&&uKind<8.5&&!(uKind>1.5&&uKind<2.5)&&uLava<0.5){
    // After rain (the look's Wet ground): ground that faces up is darker and glossy, and in its hollows lie shallow
    // puddles, flat and mirror smooth. More rain: more and larger puddles.
    float k=uRain*smoothstep(0.75,0.95,Ng.y), h=nz(vP.xz*0.035)*0.65+nz(vP.xz*0.13+0.4)*0.35, pud=k*smoothstep(0.62-0.22*uRain,0.70-0.22*uRain,h);
    c.rgb*=1.0-0.38*k; ro=mix(ro,mix(min(ro,0.16),0.04,pud),k); me*=1.0-pud; N=normalize(mix(N,Ng,pud));
  }
  if(wet>0.0){
    // Water runs down the surface: darker, glossy, with streaks moving downhill and ripples on steep faces.
    float steep=1.0-abs(N.y); vec2 side=normalize(vec2(-N.z,N.x)+vec2(1e-4)); float h=dot(vP.xz,side)+0.3*vP.y*float(abs(N.y)>0.7);
    float run=vP.y*0.9+uTime*uFlowSpeed*0.9, film=wet*mix(0.65,1.0,steep), st, rip, lace=0.0;
    bool outward=uFlowC.z>0.5||drawn>0.5;
    if(outward){
      // Water spreading outward from a centre over nearly level ground (terraces round a spring), or along a drawn flow:
      // rr = distance run, a = position across (turns round the centre), o = the way it runs, tt = its own clock.
      vec2 dv=vP.xz-uFlowC.xy; float rr=max(length(dv),1e-3), a=atan(dv.y,dv.x)/6.28318, tt=uTime*uFlowSpeed; vec2 o=dv/rr;
      if(drawn>0.5){ rr=dRun; a=dA; o=dO; tt=dT; }
      run=-rr*0.9+vP.y*2.2+tt*0.9;
      float wob=0.35*nz(vec2(a*14.0,rr*0.11));
      st=nz(vec2(a*36.0,run*0.20+wob))*0.6+nz(vec2(a*108.0,run*0.5+wob))*0.4;
      rip=nz(vec2(a*220.0,run*1.5+wob))-0.5; film=wet*mix(0.8,1.0,steep);
      // Roll waves: a thin sheet does not run smooth, it travels in scalloped fronts, thicker and brighter at the crest.
      // (Near a drawn spring the scallops are small, so they are kept as shallow as they are wide: no star shapes.)
      float scal=drawn>0.5&&fb.z>0.5?clamp(rr/6.5,0.12,1.0):1.0;
      float kf=drawn>0.5?0.42:1.0;      // a drawn flow: fronts about a metre apart, as the Studio draws them
      float ph=(rr*2.3-tt*2.0)*kf+scal*(1.7*nz(vec2(a*12.0,rr*0.045))+0.35*nz(vec2(a*60.0,rr*0.13-tt*0.03))), w=fract(ph);
      float swell=smoothstep(0.35,0.95,w)*(1.0-smoothstep(0.95,1.0,w)), gate=smoothstep(0.22,0.70,nz(vec2(a*9.0+0.3,rr*0.03-tt*0.010)))*(1.0-smoothstep(0.22,0.5,steep));
      float crest=smoothstep(0.80,0.955,w)*(1.0-smoothstep(0.955,1.0,w))*(0.35+0.65*smoothstep(0.30,0.60,nz(vec2(a*260.0,rr*0.9-tt*0.6))))*gate;
      // White water where the sheet drops over a lip, streaking down the face.
      float foam=smoothstep(0.16,0.46,steep)*(0.40+0.60*nz(vec2(a*420.0,vP.y*3.8+tt*4.0)));
      // Thin lines of white water where the film runs fastest, moving outward with it.
      lace=smoothstep(0.66,0.86,nz(vec2(a*70.0+0.6*nz(vec2(a*23.0,rr*0.6)),run*0.85+wob*2.3)))*smoothstep(0.35,0.6,nz(vec2(a*9.0+0.4,rr*0.23)));
      float lines=0.0;
      if(drawn>0.5){
        // Thin white lines drawn out along the flow (the Studio's film has the same): X across in 1.4 m tiles, Y along.
        float X=fb.z>0.5?a*14.0:fa.y/1.4, Y=(rr-tt)*0.18;
        float l1=1.0-abs(nz(vec2(X*2.3+0.4*nz(vec2(X*0.7,Y*0.6)),Y*1.1+wob))*2.0-1.0), l2=1.0-abs(nz(vec2(X*5.1+0.3,Y*2.3+wob*1.7))*2.0-1.0);
        lines=smoothstep(0.88,0.985,l1)*(0.30+0.70*nz(vec2(X*0.9,Y*0.7+3.1)))+0.45*smoothstep(0.90,0.99,l2)*smoothstep(0.40,0.70,nz(vec2(X*0.5+0.7,Y*0.4)));
        if(fb.z>0.5) lines*=0.7*smoothstep(0.05,0.7,rr);
      }
      if(uPool>0.5&&drawn<0.5){
        // Standing water in a spring pool: deep, glassy, crossed by slow ripples and the wash of what runs in.
        vec2 q=vP.xz*0.21; float r1=nz(q+vec2(tt*0.031,tt*0.017))-0.5, r2=nz(q*2.3-vec2(tt*0.023,-tt*0.036))-0.5, r3=nz(q*5.1+vec2(-tt*0.05,tt*0.04))-0.5;
        N=normalize(vec3(0.0,1.0,0.0)+film*vec3(r1*0.30+r3*0.12,0.0,r2*0.30-r3*0.12));
        float glint=pow(clamp(nz(q*3.3+vec2(tt*0.06,-tt*0.045))*nz(q*4.7-vec2(tt*0.05,tt*0.07))*2.3,0.0,1.0),9.0);
        c.rgb=mix(c.rgb,c.rgb*vec3(0.30,0.46,0.44)+vec3(0.0,0.012,0.014),film); ro=mix(ro,0.02,film);
        lace=film*clamp(0.16*crest+0.38*glint,0.0,1.0); st=1.0; film=0.0;
      } else {
        N=normalize(N+film*(rip*0.22+(swell-0.45)*gate*0.40)*vec3(o.x,0.0,o.y)+film*(st-0.5)*0.10*vec3(-o.y,0.0,o.x));
        c.rgb*=1.0-0.22*film*swell*gate;   // the thicker water behind a front is darker and glassier
        lace=film*clamp(drawn>0.5?0.15*lace+fk.x*(0.70*lines+0.80*foam)+fk.y*0.34*crest:0.30*lace+0.62*crest+0.80*foam,0.0,1.0);
      }
    } else {
      st=nz(vec2(h*0.9,run*0.22))*0.6+nz(vec2(h*2.7,run*0.55))*0.4;
      rip=nz(vec2(h*5.0,run*1.6))-0.5; N=normalize(N+film*steep*rip*0.55*vec3(side.x,0.0,side.y)+film*steep*rip*0.3*vec3(0,1,0));
    }
    // A drawn flow has to show on any ground, also where nothing lights it. Its streaks are drawn stronger (they travel with the
    // water); on pale or patterned ground the white water is a little heavier; on dark ground (dk = 1: a road at night, where wet
    // looks like dry) the sheet gives back a little of the sky instead and the white water is thinner.
    // Water a model carries itself (props.waterFlow) has none of this: it looks as it did.
    float sk=smoothstep(0.35,0.65,st);
    c.rgb*=mix(1.0,drawn>0.5?0.30+0.26*sk:0.42+0.18*st,film);
    if(drawn>0.5){
      float dk=1.0-smoothstep(0.0,0.09,dot(c.rgb,vec3(0.3333)));
      c.rgb=mix(c.rgb,c.rgb*vec3(0.55,0.86,0.95),film);                       // water over the ground: a cool cast
      c.rgb+=vec3(0.065,0.083,0.092)*dk*film*(0.3+0.7*sk); lace=min(1.0,lace*(1.35-0.55*dk)); glowW=lace;
    }
    ro=mix(ro,0.035+0.10*(1.0-st),film);
    c.rgb=mix(c.rgb,vec3(0.78,0.82,0.84),outward?lace:0.30*lace); ro=mix(ro,0.45,lace);
  }
  vec3 e=uEmis; if(uHasEm>0.5) e*=texture(emap,vT).rgb;
  e+=vec3(0.78,0.82,0.84)*glowW*FLOW_GLOW;      // the white water of a drawn flow shows a little where no lamp reaches
  if(uLava>0.5&&uLava<1.5){
    // Lava lake: dark crust plates drifting across, split by incandescent cracks; thin young crust glows dull
    // red; where lava wells up and at the shore it is open and yellow-hot.
    vec2 w=vP.xz-uLavaC.xy; float R=max(uLavaC.z,0.05), k=3.4/R;
    vec2 wrp=vec2(nz(vP.xz*0.31/R+uTime*0.003),nz(vP.zx*0.31/R+0.37-uTime*0.003))-0.5;
    vec2 p=(w-vec2(0.83,0.55)*uTime*0.022*R)*k+wrp*1.1;
    vec3 pl=plates(p); float edge=max(0.0,pl.x+(nz(p*0.23)-0.5)*0.16);
    float age=fract(sin(dot(pl.yz,vec2(12.9898,78.233)))*43758.5);
    float breath=0.75+0.25*sin(uTime*0.9+age*31.0);
    float crack=exp(-edge*34.0)*breath+0.15*exp(-edge*9.0);
    float thin=smoothstep(0.62,1.0,age+0.22*sin(uTime*0.21+age*47.0));
    vec2 hs=w-vec2(-0.38,0.22)*R; float well=exp(-dot(hs,hs)/(0.075*R*R))*(0.75+0.25*sin(uTime*2.3)+0.35*(nz(p*0.6+uTime*0.05)-0.5));
    float shore=smoothstep(0.80,1.0,length(w)/R)*(0.35+0.3*nz(vec2(atan(w.y,w.x)*0.8,uTime*0.04)));
    float t=crack*0.86+0.15*thin+0.05*nz(p*0.55)+well*0.95+shore*0.8;
    e=heat(t);
    float skin=1.0-smoothstep(0.25,0.6,t);
    c.rgb=mix(vec3(0.012),vec3(0.055,0.05,0.047),nz(p*0.9))*skin; ro=mix(0.5,0.32,nz(p*1.7));
    N=normalize(N+0.35*skin*vec3(nz(p*0.8)-0.5,0.0,nz(p*0.8+0.5)-0.5));
  } else if(uLava>1.5){
    // Lava running down the slope in channels and fissures: the material's colour says how hot it is;
    // a skin forms and tears as it moves.
    float t0=clamp(0.42*uColor.r+1.0*uColor.g,0.0,1.0);
    vec2 sd=normalize(vec2(-N.z,N.x)+vec2(1e-4)); float h=dot(vP.xz,sd), run=vP.y*1.3+uTime*0.07;
    float n=nz(vec2(h*0.9,run*0.9))*0.6+nz(vec2(h*2.6,run*2.1))*0.4, pulse=0.85+0.15*sin(uTime*0.7+vP.y*2.0+h);
    e=heat(t0*(0.40+0.72*n)*pulse); c.rgb=vec3(0.03,0.026,0.024); ro=0.5;
  }
  // albedo alpha: the kind, plus the material's own occlusion (0 none … 0.45 fully shaded); emission alpha: the metal share
  oP=vec4(vP,vW); oN=vec4(N,ro); oA=vec4(c.rgb,uKind+0.45*(1.0-clamp(occ,0.0,1.0))); oE=vec4(e,me);
}`;

/**
 * The sky in direction d, linear light. Night (uDay 0): dark gradient, faint clouds, stars, exactly as before.
 * Day (uDay 1, engine skyLook): a gradient from uSkyTop (zenith) to uSkyLow (horizon), the sun (uSunDir, uSunC) as a disc
 * and a glow round it, cumulus from tNoise lit from the sun's side (uCloud 0..0.65), closing to a grey deck (uCloud 1),
 * and haze toward the horizon (uHazeK 0..1). skyHaze(d): the same without clouds and sun disc, the colour of distant air.
 * The including shader declares tNoise and uTime.
 */
export const SKY = /* glsl */ `
uniform vec3 uSkyTop, uSkyLow; uniform float uStars;
uniform float uDay, uCloud, uHazeK; uniform vec3 uSunDir, uSunC;
float skn(vec2 p){ return texture(tNoise,p).r; }
vec3 skyHaze(vec3 d){
  float h=max(d.y,0.0), mu=max(dot(d,uSunDir),0.0), deck=smoothstep(0.65,1.0,uCloud); vec3 c=mix(uSkyLow,uSkyTop,pow(h,0.4));
  c+=uSunC*((0.025*pow(mu,5.0)+0.09*pow(mu,40.0))*(1.0-0.8*deck)+0.25*deck*pow(mu,3.0));
  return mix(c,uSkyLow*1.06+uSunC*0.02*pow(mu,3.0),exp(-h*mix(14.0,4.0,uHazeK))*(0.35+0.65*uHazeK));
}
float skyCl(vec2 q){ return skn(q)*0.6+skn(q*2.37+vec2(0.31,0.17))*0.27+skn(q*5.9+vec2(0.67,0.41))*0.13; }
vec3 skyDay(vec3 d){
  vec3 c=skyHaze(d); float y=d.y, mu=dot(d,uSunDir), den=0.0;
  if(y>0.0&&uCloud>0.0){
    float deck=smoothstep(0.65,1.0,uCloud);
    vec2 q=d.xz/(y+0.10)*0.085+vec2(uTime*0.0016,uTime*0.0007);
    float n=skyCl(q), th=mix(0.78,0.36,clamp(uCloud/0.75,0.0,1.0)); den=smoothstep(th,th+0.12,n);
    // lit from the sun's side: denser cloud toward the sun means shade
    vec2 ts=normalize(uSunDir.xz+vec2(1e-4))*0.010*(1.2-uSunDir.y); float lit=clamp(0.6+(n-skyCl(q+ts))*7.0,0.0,1.0);
    vec3 cc=mix(uSkyLow*0.6+uSunC*0.05,uSunC*0.5+uSkyTop*0.3,lit)*(1.0+0.8*pow(max(mu,0.0),10.0)*(1.0-den));
    vec3 dc=c*(0.78+0.4*skyCl(q*0.6+0.13));   // the grey deck, mottled
    c=mix(c,mix(cc,dc,deck),max(den,deck)*smoothstep(0.0,0.12,y)); den=max(den,deck);
  }
  // the sun: a disc and its aureole, as bright as the cap allows, so water and glass glint
  float open=1.0-den; c+=uSunC*open*(45.0*smoothstep(0.99995,0.999975,mu)+2.0*pow(max(mu,0.0),1800.0));
  return c;
}
vec3 sky(vec3 d){
  if(uDay>0.5) return skyDay(d);
  float h=max(d.y,0.0); vec3 c=mix(uSkyLow,uSkyTop,pow(h,0.45));
  vec2 q=d.xz/(d.y+0.22)*0.06; float cl=skn(q+vec2(0.01*uTime*0.02,0.0))*0.6+skn(q*2.7)*0.28+skn(q*6.1)*0.12;
  cl=smoothstep(0.46,0.80,cl); c+=uSkyLow*cl*1.1*smoothstep(0.0,0.25,d.y);
  if(uStars>0.0){ vec3 g=d*190.0; vec3 id=floor(g); float r=fract(sin(dot(id,vec3(12.9,78.2,37.7)))*43758.5); vec3 f=fract(g)-0.5;
    c+=uStars*step(0.9975,r)*exp(-dot(f,f)*30.0)*(1.0-cl)*smoothstep(0.05,0.4,d.y); }
  return c;
}`;

/**
 * Sun shadows (engine._sunMap, _sun): one map seen from the sun over the site, distance to a point far up the sun's
 * direction (uSunLP) as SHADOW_FRAG writes it. sunVis(P, N): 0 in shade .. 1 in sun, soft (taps turned per sub-frame by
 * uSunSeed, the average of the sub-frames is the soft edge); 1 outside the map or without one (uSunOn 0).
 * uSunL: toward the sun. Call engine._sun(material.uniforms) before drawing a material that includes it.
 */
export const SUN = /* glsl */ `
uniform sampler2D tSunMap; uniform mat4 uSunVP; uniform vec3 uSunL, uSunLP; uniform float uSunOn, uSunTexel, uSunSeed;
float sunVis(vec3 P, vec3 N){
  if(uSunOn<0.5) return 1.0;
  float ndl=dot(N,uSunL); if(ndl<=0.0) return 0.0;
  vec3 Q=P+N*uSunTexel*1.6+uSunL*uSunTexel; vec4 c=uSunVP*vec4(Q,1.0); vec2 uv=c.xy/c.w*0.5+0.5;
  if(uv.x<0.0||uv.y<0.0||uv.x>1.0||uv.y>1.0) return 1.0;
  float d=length(Q-uSunLP)-uSunTexel*(0.8+1.5*min(4.0,sqrt(max(0.0,1.0-ndl*ndl))/ndl));
  vec2 sz=vec2(textureSize(tSunMap,0)); float a=6.2832*fract(sin(dot(floor(uv*sz*4.0),vec2(12.9898,78.233))+uSunSeed*7.31)*43758.5453), v=0.0;
  for(int i=0;i<6;i++){ float r=1.9*sqrt((float(i)+0.5)/6.0), t=a+float(i)*2.39996; ivec2 p=ivec2(clamp(uv*sz+r*vec2(cos(t),sin(t)),vec2(0.0),sz-1.0));
    v+=step(d,texelFetch(tSunMap,p,0).r); }
  return v/6.0;
}`;

/** Daylight's distant air (aerial perspective): what lies far is faded toward the horizon's haze. Blended dst·a + src. */
export const HAZE_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
in vec2 vUv; out vec4 outC;
uniform sampler2D tPos, tNoise; uniform vec3 uCam; uniform float uTime, uHaze, uMirror, uMH;
${SKY}
void main(){
  vec4 P=texture(tPos,vUv); if(P.w>9000.0) discard;
  vec3 cam=uCam; if(uMirror>0.5) cam.y=2.0*uMH-cam.y;
  vec3 v=P.xyz-cam; float dist=length(v); vec3 d=v/max(dist,1e-3);
  float T=exp(-dist*uHaze); outC=vec4(skyHaze(vec3(d.x,max(d.y,0.0)*0.35,d.z))*(1.0-T),T);
}`;

/** Base light: emission, night sky, site floodlight, ambient occlusion from the position buffer. */
export const BASE_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
in vec2 vUv; out vec4 outC;
uniform sampler2D tPos, tNor, tAlb, tEmi, tNoise; uniform mat4 uVP, uInvVP; uniform vec3 uCam, uSite, uSiteDir, uGround; uniform float uTime, uSeed, uAO, uEmisGain; uniform vec2 uRes;
${SKY}
${SUN}
${SURFACE}
float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec4 P=texture(tPos,vUv);
  if(P.w>9000.0){ vec4 f=uInvVP*vec4(vUv*2.0-1.0,1.0,1.0); outC=vec4(sky(normalize(f.xyz/f.w-uCam)),1.0); return; }
  vec4 Nr=texture(tNor,vUv), A=texture(tAlb,vUv); vec3 N=normalize(Nr.xyz);
  if(A.a>8.5){ outC=vec4(0.0); return; }           // the pool draws itself
  float ao=1.0;
  if(uAO>0.5){
    float occ=0.0, s0=hh(gl_FragCoord.xy+uSeed*17.13), s1=hh(gl_FragCoord.yx+uSeed*31.7+5.0);
    for(int i=0;i<6;i++){
      float a=6.2832*(s0+float(i)*0.618), z=sqrt(fract(s1+float(i)*0.381)); float rad=2.4*pow((float(i)+s1)/6.0,2.0)+0.04;
      vec3 t=normalize(abs(N.y)<0.9?cross(N,vec3(0,1,0)):cross(N,vec3(1,0,0))), b=cross(N,t);
      vec3 q=P.xyz+N*0.03+normalize(N*z+(t*cos(a)+b*sin(a))*sqrt(1.0-z*z))*rad;
      vec4 c=uVP*vec4(q,1.0); vec2 u=c.xy/c.w*0.5+0.5; if(c.w<0.1||u.x<0.0||u.x>1.0||u.y<0.0||u.y>1.0) continue;
      float d=texture(tPos,u).w; if(d<c.w-0.03&&d>c.w-rad*1.6-0.2) occ+=1.0;
    }
    ao=1.0-occ/6.0*0.95;
  }
  vec4 E=texture(tEmi,vUv); float mocc=1.0-clamp((A.a-floor(A.a+0.02))/0.45,0.0,1.0);   // the material's own occlusion picture
  vec3 c;
  if(uDay>0.5){
    // Daylight: the sky's light from above, the ground's bounce from below (uGround), occluded more deeply than at night;
    // the sun's direct light (uSunC toward uSunL) where the sun map sees it.
    vec3 amb=mix(uGround,mix(uSkyLow,uSkyTop,0.4)*mix(0.55,0.9,smoothstep(0.65,1.0,uCloud)),N.y*0.5+0.5);
    float leaf=step(6.5,A.a)*step(A.a,7.49), dl=dot(N,uSunL); vec3 through=vec3(0.55,0.60,0.25)*(0.10+0.55*max(0.0,-dl));   // kind 7: sunlight that comes through a leaf, yellower
    if(leaf>0.5&&dl<0.0) N=-N;   // its shadow is looked up from the lit side
    vec3 sun=uSunC*mix(vec3(max(0.0,dl)),vec3(0.80*max(0.0,dl))+through,leaf)*sunVis(P.xyz,N)*mix(1.0,ao,0.35);
    c=A.rgb*diffuseOf(E.a,Nr.w)*(amb*ao*ao*ao+sun)*mocc+E.rgb*uEmisGain;
  } else {
  vec3 amb=mix(uGround,uSkyLow*2.2+uSkyTop,N.y*0.5+0.5);
  float fl=max(0.0,dot(N,uSiteDir))*0.85+0.28*(0.6+0.4*N.y);
  c=A.rgb*diffuseOf(E.a,Nr.w)*(amb+uSite*fl)*ao*ao*mocc+E.rgb*uEmisGain;
  }
  outC=vec4(c,1.0);
}`;

/**
 * Mirror reflections on the site: polished stone, glass, metal. One mirror facet of each surface per sub-frame (the
 * rougher, the wider they scatter), so the average of the sub-frames is the true blurred reflection.
 *   - level ground near the pool's water level looks into the mirrored scene (tMir), as the pool does: it shows the jets;
 *   - everything else follows the reflected ray through this view's own depth and takes the colour it meets in tScene
 *     (the finished picture of the sub-frame before, with the water, screens and lamps in it);
 *   - a ray that meets nothing sees the sky, or below the horizon the lit ground.
 * In the mirrored view itself (uSteps 0, uPlanar 0) there are no rays, only sky and ground.
 * The including shader declares tNoise and uTime (for the sky).
 */
export const MIRROR = /* glsl */ `
uniform sampler2D tPos, tScene, tMir, tMirPos; uniform mat4 uVP, uVPM; uniform vec3 uSite, uGround; uniform float uSeed, uMH, uPlanar, uReflect; uniform int uSteps;
${SKY}
float rh(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 muv(vec3 X){ vec4 k=uVPM*vec4(X.x,2.0*uMH-X.y,X.z,1.0); return k.w>0.05?k.xy/k.w*0.5+0.5:vec2(-1.0); }
vec3 envOf(vec3 d){ return mix(uGround+uSite*0.12,sky(vec3(d.x,max(d.y,0.0),d.z)),smoothstep(-0.08,0.06,d.y)); }
// The light that one mirror facet H of the surface at P (normal N toward the eye, roughness ro) sends to the eye at cam.
vec3 mirrorOf(vec3 P, vec3 N, vec3 cam, float ro, out vec3 H){
  vec3 V=normalize(P-cam); float nv=-dot(N,V); if(nv<0.02) N=normalize(N-V*(0.03-nv));
  // a facet of the rough surface (GGX, without the far tail of the lobe, which is noise in a few sub-frames)
  float a=ro*ro, u1=0.7*rh(gl_FragCoord.xy+uSeed*13.7), u2=6.2832*rh(gl_FragCoord.yx+uSeed*41.1+9.0);
  float ct=sqrt((1.0-u1)/(1.0+(a*a-1.0)*u1)), st=sqrt(max(0.0,1.0-ct*ct));
  vec3 T=normalize(abs(N.y)<0.9?cross(N,vec3(0.0,1.0,0.0)):cross(N,vec3(1.0,0.0,0.0))), B=cross(N,T);
  H=normalize(N*ct+(T*cos(u2)+B*sin(u2))*st); vec3 R=reflect(V,H); if(dot(R,N)<0.01){ H=N; R=reflect(V,N); }
  vec3 env=envOf(R), refl=env, O=P+N*0.03;
  if(uPlanar>0.5&&N.y>0.92&&P.y-uMH>-0.7&&P.y-uMH<3.0){
    // level ground up to 3 m above the water level (a raised plaza): how far does the mirrored ray travel? A guess, then the mirrored scene's own depth (as the pool).
    vec3 Rm=vec3(R.x,abs(R.y)+0.002,R.z); float D=clamp(length(P-cam)*0.45,1.5,14.0); vec2 q=muv(O+Rm*D);
    { vec2 sz=vec2(textureSize(tMirPos,0)), f=q*sz-0.5, w=fract(f); ivec2 b=ivec2(floor(f)); float dd[4];
      for(int k=0;k<4;k++){ ivec2 o=clamp(b+ivec2(k&1,k>>1),ivec2(0),ivec2(sz)-1); vec4 m=texelFetch(tMirPos,o,0); dd[k]=m.w<9000.0?clamp(length(m.xyz-O),0.3,60.0):D; }
      float dm=mix(mix(dd[0],dd[1],w.x),mix(dd[2],dd[3],w.x),w.y); D=mix(D,dm,0.8); q=muv(O+Rm*D); }
    vec2 e=smoothstep(vec2(0.0),vec2(0.02),q)*smoothstep(vec2(0.0),vec2(0.02),1.0-q);
    refl=mix(env,texture(tMir,clamp(q,0.0,1.0)).rgb,e.x*e.y);
  } else if(uSteps>0){
    float t=0.1, t0=0.0, hit=0.0; vec2 hs=vec2(0.0);
    for(int k=0;k<48;k++){
      if(k>=uSteps) break;
      vec4 c=uVP*vec4(O+R*t,1.0); if(c.w<0.05) break; vec2 s=c.xy/c.w*0.5+0.5; if(s.x<0.0||s.y<0.0||s.x>1.0||s.y>1.0) break;
      float sw=texture(tPos,s).w; if(c.w>sw+0.03&&c.w<sw+0.35+t*0.12){ hit=1.0; hs=s; break; }
      t0=t; t=t*1.17+0.06;
    }
    if(hit>0.5){ for(int k=0;k<5;k++){ float tm=0.5*(t0+t); vec4 c=uVP*vec4(O+R*tm,1.0); vec2 s=c.xy/c.w*0.5+0.5; if(c.w>texture(tPos,s).w+0.03){ t=tm; hs=s; } else t0=tm; } }
    vec2 ee=smoothstep(vec2(0.0),vec2(0.06),hs)*smoothstep(vec2(0.0),vec2(0.06),1.0-hs);
    refl=mix(env,texture(tScene,hs).rgb,hit*ee.x*ee.y);
  }
  // a small lamp seen in a rough mirror is a few very bright pixels in a few sub-frames: capped, the rougher the lower
  return min(refl,vec3(mix(16.0,2.0,clamp(ro/0.55,0.0,1.0))));
}`;
/** The reflections of everything in the position buffer (stone, metal, paint), added to the lit scene. */
export const REFL_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
in vec2 vUv; out vec4 outC;
uniform sampler2D tNor, tAlb, tEmi, tNoise; uniform vec3 uCam; uniform vec2 uRes; uniform float uTime, uMirror;
${MIRROR}
${SURFACE}
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy); vec4 P=texelFetch(tPos,px,0), A=texelFetch(tAlb,px,0);
  if(P.w>9000.0||A.a>8.5) discard;
  vec4 Nr=texelFetch(tNor,px,0); float ro=Nr.w, gloss=glossOf(ro);
  if(gloss<=0.002) discard;
  vec3 cam=uCam; if(uMirror>0.5) cam.y=2.0*uMH-cam.y;
  vec3 H, refl=mirrorOf(P.xyz,normalize(Nr.xyz),cam,ro,H);
  outC=vec4(refl*fresnelOf(A.rgb,texelFetch(tEmi,px,0).a,dot(normalize(cam-P.xyz),H))*gloss*uReflect,0.0);
}`;
/**
 * Glass: panes are not in the position buffer. They are drawn over the lit scene twice: first what is behind them is
 * multiplied by what the pane lets through (its tint, less what it mirrors), then its mirror image is added (ADD).
 * Glass mirrors more the flatter it is seen: 4 % head on, everything at a glancing angle. Uses GEO_VERT.
 */
export const GLASS_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
in vec3 vP, vN; in vec2 vT; in float vW; in vec3 vC; out vec4 outC;
uniform sampler2D map, tNoise; uniform vec3 uCam, uTint; uniform float uAl, uRough, uHasMap, uClip, uMirror, uTime;
${MIRROR}
${SURFACE}
void main(){
  if(uMirror>0.5&&(vP.y<uClip||abs(vP.y-uMH)<0.03)) discard;   // a sheet lying in the water plane would hide everything the water mirrors
  vec3 cam=uCam; if(uMirror>0.5) cam.y=2.0*uMH-cam.y;
  vec3 N=normalize(vN); if(dot(N,cam-vP)<0.0) N=-N;
  vec3 tint=uTint*vC; float al=uAl; if(uHasMap>0.5){ vec4 t=texture(map,vT); tint*=t.rgb; al*=t.a; }
  vec3 H, refl=mirrorOf(vP,N,cam,uRough,H); float F=0.04+0.96*pow(1.0-clamp(dot(normalize(cam-vP),H),0.0,1.0),5.0);
  #ifdef ADD
  outC=vec4(refl*F*uReflect,0.0);
  #else
  outC=vec4(mix(vec3(1.0),tint,al)*(1.0-F*uReflect),1.0);
  #endif
}`;

/** One lamp or glowing jet: light on the site, and light scattered by the damp air round it. */
export const LIGHT_VERT = /* glsl */ `
precision highp float; precision highp sampler2D;
uniform sampler2D tLights, tSmInfo; uniform mat4 uVP; uniform vec3 uCam, uRight, uUp; uniform float uMirror, uMH; uniform int uStride, uPhase;
flat out vec4 vA, vB, vC, vD, vE, vF; flat out mat4 vSM; flat out vec4 vSL;
void main(){
  int i=gl_InstanceID*uStride+uPhase; vA=texelFetch(tLights,ivec2(0,i),0); vB=texelFetch(tLights,ivec2(1,i),0); vB.rgb*=float(uStride); vC=texelFetch(tLights,ivec2(2,i),0); vD=texelFetch(tLights,ivec2(3,i),0); vE=texelFetch(tLights,ivec2(4,i),0); vF=texelFetch(tLights,ivec2(5,i),0);
  // A design light with a shadow tile (vF.w = tile + 1): the tile's view-projection and the light's position, texel tangent.
  vSM=mat4(0.0); vSL=vec4(0.0);
  if(vF.w>0.5){ int k=int(vF.w+0.5)-1; vSM=mat4(texelFetch(tSmInfo,ivec2(0,k),0),texelFetch(tSmInfo,ivec2(1,k),0),texelFetch(tSmInfo,ivec2(2,k),0),texelFetch(tSmInfo,ivec2(3,k),0)); vSL=texelFetch(tSmInfo,ivec2(4,k),0); }
  vec3 c=vA.xyz; if(uMirror>0.5) c.y=2.0*uMH-c.y; float R=vA.w;
  vec4 k=uVP*vec4(c,1.0);
  if(k.w<R*1.05){ gl_Position = k.w<-R?vec4(2,2,2,1):vec4(position.xy,0.0,1.0); return; }
  float grow=1.0/sqrt(max(0.05,1.0-(R*R)/(k.w*k.w)));
  vec4 q=uVP*vec4(c+(uRight*position.x+uUp*position.y)*R*grow*1.05,1.0); gl_Position=vec4(q.xy/q.w,0.0,1.0);
}`;
export const LIGHT_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
uniform sampler2D tPos, tNor, tAlb, tEmi, tProf, tSmap, tMedia; uniform mat4 uVP, uInvVP; uniform vec3 uCam; uniform vec2 uRes; uniform float uMirror, uMH, uAir, uSeed, uShadow;
uniform float uProfH, uSmN, uSmTile, uSmPcf;   // profile atlas height (texels); shadow atlas: tiles a row, texels a tile, 2×2 PCF on/off
uniform float uMediaN;                          // projector pictures: tiles a row of the media atlas
flat in vec4 vA, vB, vC, vD, vE, vF;   // pos,range | colour,type | dir,cosInner | cosOuter,height,shadow,size | right,tanA | tanB,soft,profile or picture slot,shadow tile+1
flat in mat4 vSM; flat in vec4 vSL;    // shadow tile: view-projection | light position (a bar's centre), tangent a texel spans
out vec4 outC;
float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
${SURFACE}
#define PROF_NG 64.0
#define PROF_NC 32.0
// Share of a spot's peak toward unit direction ld (from the lamp). Type 1: the old round cone. Type 2: a design light's
// beam as lightDesign.beamFactor: tangents across the right axis (tanA) and in the aim's vertical plane (tanB), r = 1 the
// edge at half intensity, soft either side. Round when tanA = tanB. Type 3: a measured light (IES / LDT), its profile
// in slot vF.z of the atlas as photometry.profileFactor: x = sqrt(gamma/180°) over NG, y = C/360° over NC rows (linear).
// Type 4: a projector, as lightDesign.beamFactor: 1 inside its picture's rectangle (|a/c| < tanA, |b/c| < tanB), else 0.
// Type 5: a patch of an LED screen (screens.js), a Lambertian area: cos about its normal, nothing behind it.
float beamOf(vec3 ld){
  float cs=dot(ld,vC.xyz);
  if(vB.w>4.5) return max(cs,0.0);
  if(vB.w<1.5) return smoothstep(vD.x,vC.w,cs);
  if(vB.w>3.5){
    if(cs<=1e-4) return 0.0;
    vec3 up=cross(vE.xyz,vC.xyz); vec2 t=vec2(dot(ld,vE.xyz),dot(ld,up))/cs;
    return abs(t.x)<vE.w&&abs(t.y)<vF.x?1.0:0.0;
  }
  if(vB.w>2.5){
    vec3 up=cross(vE.xyz,vC.xyz); float a=dot(ld,vE.xyz), b=dot(ld,up); if(abs(a)+abs(b)<1e-7) a=1.0;
    float gx=sqrt(acos(clamp(cs,-1.0,1.0))/3.14159265)*(PROF_NG-1.0)+0.5, gy=vF.z*(PROF_NC+1.0)+fract(atan(b,a)/6.28318531)*PROF_NC+0.5;
    return texture(tProf,vec2(gx/PROF_NG,gy/uProfH)).r;
  }
  if(cs<=1e-4) return 0.0;
  vec3 up=cross(vE.xyz,vC.xyz); vec2 t=vec2(dot(ld,vE.xyz),dot(ld,up))/cs;
  float r=length(t/vec2(vE.w,vF.x)); return 1.0-smoothstep(1.0-vF.y,1.0+vF.y,r);
}
// A projector's picture toward ld (linear colour; white = the full light), its slot vF.z of the media atlas, upright:
// uv = q·0.5 + 0.5 with q = (a/(c·tanA), b/(c·tanB)), u along right, v along up (as the Studio's surfaceLighting dlOne).
// lod < 0: filtered by the screen (surfaces); else that mip level (the blurry glow in the air).
vec3 picOf(vec3 ld, float lod){
  float cs=dot(ld,vC.xyz); if(cs<=1e-4) return vec3(0.0);
  vec3 up=cross(vE.xyz,vC.xyz); vec2 q=vec2(dot(ld,vE.xyz)/(cs*vE.w),dot(ld,up)/(cs*vF.x));
  if(abs(q.x)>=1.0||abs(q.y)>=1.0) return vec3(0.0);
  vec2 uv=(vec2(mod(vF.z,uMediaN),floor(vF.z/uMediaN))+clamp(q*0.5+0.5,0.002,0.998))/uMediaN;
  return lod<0.0?texture(tMedia,uv).rgb:textureLod(tMedia,uv,lod).rgb;
}
// Shadow map of a design light: 1 lit, 0 in shadow, -1 outside its tile's camera (no answer). p: world point,
// bias: metres. Each tile keeps the distance from the light to the nearest solid surface; pcf: 2×2 bilinear taps.
float smapAt(vec3 p, float bias, bool pcf){
  vec4 k=vSM*vec4(p,1.0); if(k.w<=1e-4) return -1.0;
  vec2 uv=k.xy/k.w*0.5+0.5; if(uv.x<0.0||uv.x>1.0||uv.y<0.0||uv.y>1.0) return -1.0;
  float idx=vF.w-1.0; vec2 cell=vec2(mod(idx,uSmN),floor(idx/uSmN))*uSmTile; float d=length(p-vSL.xyz)-bias, hi=uSmTile-1.0;
  vec2 t=uv*uSmTile-0.5;
  if(!pcf){ vec2 i=clamp(floor(t+0.5),0.0,hi); return texelFetch(tSmap,ivec2(cell+i),0).r<d?0.0:1.0; }
  vec2 i0=floor(t), f=t-i0, i1=clamp(i0+1.0,0.0,hi); i0=clamp(i0,0.0,hi);
  float s00=texelFetch(tSmap,ivec2(cell+i0),0).r<d?0.0:1.0, s10=texelFetch(tSmap,ivec2(cell+vec2(i1.x,i0.y)),0).r<d?0.0:1.0;
  float s01=texelFetch(tSmap,ivec2(cell+vec2(i0.x,i1.y)),0).r<d?0.0:1.0, s11=texelFetch(tSmap,ivec2(cell+i1),0).r<d?0.0:1.0;
  return mix(mix(s00,s10,f.x),mix(s01,s11,f.x),f.y);
}
void main(){
  // Surfaces are lit at full size (uAir = 0); the smooth glow of the air in a small pass of its own.
  ivec2 px=ivec2(gl_FragCoord.xy*vec2(textureSize(tPos,0))/uRes); vec4 P=texelFetch(tPos,px,0); vec4 A=texelFetch(tAlb,px,0);
  if(uAir<=0.0&&(P.w>9000.0||A.a>8.5)) discard;
  vec3 cam=uCam; if(uMirror>0.5) cam.y=2.0*uMH-cam.y;
  vec2 u=gl_FragCoord.xy/uRes*2.0-1.0; vec4 f=uInvVP*vec4(u,1.0,1.0); vec3 V=normalize(f.xyz/f.w-uCam); if(uMirror>0.5) V.y=-V.y;
  bool bg=P.w>9000.0; float dist=bg?400.0:length(P.xyz-cam);
  vec3 c=vec3(0.0); float jit=hh(gl_FragCoord.xy+uSeed*23.7); bool spot=vB.w>0.5;
  if(uAir<=0.0){
    vec3 N=normalize(texelFetch(tNor,px,0).xyz); float ro=texelFetch(tNor,px,0).w;
    vec3 L0=vA.xyz; L0.y+=vD.y*(jit-0.5);               // a glowing jet is a line, not a point
    vec3 l=L0-P.xyz; float d2=dot(l,l), d=sqrt(d2); l/=d;
    float w=clamp(1.0-pow(d/vA.w,4.0),0.0,1.0); w*=w;
    float nl=max(0.0,dot(N,l)); float at=w/(d2+vD.w*vD.w);
    if(spot) at*=beamOf(-l);
    vec3 lc=vB.rgb; if(vB.w>3.5&&vB.w<4.5) lc*=picOf(-l,-1.0);   // a projector: coloured by its picture
    if(at*nl>1e-5){
      float sh=1.0;
      if(vF.w>0.5){
        // its shadow map: offset along the normal and a bias that grow with the texel's size at this distance
        float tw=d*vSL.w; float m=smapAt(P.xyz+N*(0.02+1.5*tw),0.03+1.5*tw,uSmPcf>0.5); if(m>=0.0) sh=m;
      } else if(uShadow>0.5&&vD.z>0.5){
        vec3 o=P.xyz+N*0.05; float ml=min(d*0.96,9.0); vec3 sl=l;
        if(vB.w>4.5){
          // a screen patch (vE.w, vF.x: its half width and height): toward a point spread over it, a soft shadow over the sub-frames
          float j2=hh(gl_FragCoord.yx+uSeed*13.1); vec3 q=vA.xyz+vE.xyz*(jit-0.5)*2.0*vE.w+cross(vE.xyz,vC.xyz)*(j2-0.5)*2.0*vF.x-o;
          ml=min(length(q)*0.96,9.0); sl=normalize(q);
        }
        for(int i=0;i<8;i++){ vec3 q=o+sl*ml*(float(i)+jit)/8.0; vec3 qq=q; if(uMirror>0.5) qq.y=2.0*uMH-qq.y; vec4 k=uVP*vec4(qq,1.0); vec2 s=k.xy/k.w*0.5+0.5;
          if(k.w<0.1||s.x<0.0||s.x>1.0||s.y<0.0||s.y>1.0) break; float sd=texture(tPos,s).w; if(sd<k.w-0.06&&sd>k.w-1.3){ sh=0.0; break; } }
      }
      // The lamp's own glint: white on paint and stone, the metal's colour on a metal and brighter there.
      float me=texelFetch(tEmi,px,0).a;
      vec3 h=normalize(l-V); float a=max(ro*ro,0.0016), nh=max(0.0,dot(N,h)); float dn=nh*nh*(a*a-1.0)+1.0; float D=a*a/(3.1416*dn*dn);
      vec3 sp=fresnelOf(A.rgb,me,dot(h,l))*D*0.25; float top=3.0+9.0*clamp(me,0.0,1.0), mx=max(sp.r,max(sp.g,sp.b)); if(mx>top) sp*=top/mx;
      c+=lc*at*nl*sh*(A.rgb*diffuseOf(me,ro)*0.3183+sp);
    }
  }
  // In-scattered light of a lamp in damp air, integrated exactly along the view ray.
  if(uAir>0.0){
    vec3 q=cam-vA.xyz; float b=dot(V,q), cc=dot(q,q), s=1.0/sqrt(max(0.02,cc-b*b)); float pr=1.0/s;
    if(!spot){
      float I=s*(atan((dist+b)*s)-atan(b*s)); float w=clamp(1.0-pow(pr/vA.w,2.0),0.0,1.0);
      c+=vB.rgb*uAir*I*w*w*0.0796;
    } else {
      // a beam: jittered steps through the part of the ray near the lamp (old spots and street lamps too: even steps
      // along the ray left bright single specks where one happened to land beside the lamp)
      float t0=max(0.0,-b-vA.w), t1=min(dist,-b+vA.w);
      if((vB.w>1.5&&vB.w<2.5)||(vB.w>3.5&&vB.w<4.5)){
        // a design beam (type 2) or a projector (type 4) lies inside the pyramid |a| <= kA c, |b| <= kB c: march only
        // the part of the ray inside it, so the steps land in the beam however long its reach
        float kA=vE.w*(1.0+vF.y), kB=vF.x*(1.0+vF.y); vec3 up=cross(vE.xyz,vC.xyz), o=cam-vA.xyz;
        float a0=dot(o,vE.xyz), av=dot(V,vE.xyz), b0=dot(o,up), bv=dot(V,up), c0=dot(o,vC.xyz), cv=dot(V,vC.xyz);
        vec4 P4=vec4(kA*c0-a0,kA*c0+a0,kB*c0-b0,kB*c0+b0), Q4=vec4(kA*cv-av,kA*cv+av,kB*cv-bv,kB*cv+bv);
        for(int k=0;k<4;k++){ float p=P4[k], qk=Q4[k]; if(abs(qk)<1e-7){ if(p<0.0) t1=t0-1.0; } else if(qk>0.0) t0=max(t0,-p/qk); else t1=min(t1,-p/qk); }
      }
      if(t1>t0){
        // Steps spread evenly in the angle seen from the light (equiangular sampling), so they crowd
        // where the light is strong, and the 1/(d² + 0.25) of the old march is integrated exactly: weight (th1 - th0)/h.
        // With a shadow map every step asks it, so what stands in the beam cuts it (light shafts), in 20 steps.
        // A projector's beam in the haze takes the colours of its picture. A screen patch (type 5): its soft halo.
        bool sm=vF.w>0.5, pic=vB.w>3.5&&vB.w<4.5; int n=sm?20:10;
        float h=sqrt(max(cc-b*b,0.0)+(vB.w>4.5?vD.w*vD.w:0.25)), th0=atan((t0+b)/h), th1=atan((t1+b)/h), acc=0.0; vec3 accC=vec3(0.0);
        for(int i=0;i<20;i++){ if(i>=n) break; float th=th0+(float(i)+jit)/float(n)*(th1-th0); vec3 x=cam+V*(h*tan(th)-b)-vA.xyz; float d=length(x), g=1.0, a0=acc;
          if(sm){ vec3 w=x+vA.xyz; float m=smapAt(w,0.05+2.0*length(w-vSL.xyz)*vSL.w,false); if(m>=0.0) g=m; }
          acc+=beamOf(x/d)*g*pow(clamp(1.0-d/vA.w,0.0,1.0),2.0);
          if(pic) accC+=(acc-a0)*picOf(x/d,2.0); }
        c+=vB.rgb*uAir*(pic?accC:vec3(acc))*(th1-th0)/(h*float(n))*0.0796*2.0;
      }
    }
  }
  outC=vec4(max(c,vec3(0.0)),0.0);
}`;

/** Light of the underwater lamps on the pool surface seen from above (rgb) and stirred water (a). */
export const GLOW_VERT = /* glsl */ `
precision highp float; precision highp sampler2D; uniform sampler2D tLamp; uniform vec4 uBox; out vec2 vQ; flat out vec4 vC; flat out vec3 vR;
void main(){ vec4 a=texelFetch(tLamp,ivec2(0,gl_InstanceID),0); vC=texelFetch(tLamp,ivec2(1,gl_InstanceID),0); vec4 b=texelFetch(tLamp,ivec2(2,gl_InstanceID),0);
  float R=b.x; vR=vec3(R,b.y,b.w); vQ=position.xy*R; vec2 p=a.xz+vQ; gl_Position=vec4((p-uBox.xy)/uBox.zw*2.0-1.0,0.0,1.0); if(R<=0.0) gl_Position=vec4(2,2,2,1); }`;
export const GLOW_FRAG = /* glsl */ `
precision highp float; in vec2 vQ; flat in vec4 vC; flat in vec3 vR; layout(location=0) out vec4 outC; layout(location=1) out vec4 outF;
void main(){ float d2=dot(vQ,vQ), r=sqrt(d2)/vR.x; if(r>1.0) discard; float w=(1.0-r*r); w*=w;
  // Waves run far from where water lands (outC.a, wide); white water stays where it lands (outF.r, radius vR.z).
  outF=vec4(vR.z>0.0?vR.y*exp(-d2/(vR.z*vR.z))*w:0.0,0.0,0.0,0.0);
  // lamp 0.25 m down: irradiance at the surface falls with the slant distance, plus multiple scattering
  float e=w*(0.55*pow(0.0625/(d2+0.0625),1.5)+0.16/(1.0+3.5*d2)); outC=vec4(vC.rgb*e, vR.y*w); }`;

export const POOL_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
in vec3 vP; in vec3 vFlow; in float vFoam; out vec4 outC;
in vec3 vLook;   // user settings of a river (waterLooks.js): white water, foam round stones, wakes (× the usual; 1 on pools)
in vec4 vSwell; in vec2 vSwellB;   // a wave pool's swell: direction (x, z), height m, wavelength m; period s, 0..1 from the machine to the beach
uniform sampler2D tMir, tMirPos, tWaveA, tWaveB, tGlow, tChurn, tNoise, tScene, tPos, tContact; uniform mat4 uVP, uVPM; uniform vec3 uCam, uWater, uFloor, uSiteK; uniform vec4 uBox, uCBox; uniform vec2 uPatch; uniform float uMH, uTime, uSeed, uReflect, uChop, uDepth;
uniform vec3 uAbsorb, uScat; uniform float uCaustic;   // clear water: absorption a metre (r, g, b), the colour it scatters, caustics on the bed
${SKY}
${SUN}
float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 muv(vec3 X){ vec4 k=uVPM*vec4(X.x,2.0*uMH-X.y,X.z,1.0); return k.w>0.05?k.xy/k.w*0.5+0.5:vec2(-1.0); }
// Caustics: the sun focused by the waves into a moving net of bright lines on the bed (two cell patterns drifting apart).
float vedge(vec2 p, float t){ vec2 n=floor(p), f=fract(p); float d1=8.0, d2=8.0;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 q=vec2(float(i),float(j)), o=fract(sin(vec2(dot(n+q,vec2(127.1,311.7)),dot(n+q,vec2(269.5,183.3))))*43758.5453);
    o=0.5+0.42*sin(t+6.2832*o); vec2 r=q+o-f; float d=dot(r,r); if(d<d1){ d2=d1; d1=d; } else if(d<d2) d2=d; }
  return sqrt(d2)-sqrt(d1); }
// White water of a natural river at coverage cov 0..1: patches of froth (three scales of noise) with bubble rims, solid where
// cov is high, scattered rafts and lace where it is low, grainy with bubbles.
float lace(vec2 p, float cov, float t){
  float n=texture(tNoise,mat2(0.8,-0.6,0.6,0.8)*p*0.55).r*0.55+texture(tNoise,mat2(0.28,0.96,-0.96,0.28)*p*1.9+0.37).r*0.30+texture(tNoise,p*4.7+0.71).r*0.15;
  float rim=1.0-smoothstep(0.0,0.22,vedge(p*2.4,t*0.35));
  float th=1.0-cov*0.92, f=smoothstep(th-0.06,th+0.06,n+0.16*rim*sqrt(cov));
  return f*(0.62+0.38*smoothstep(0.25,0.7,texture(tNoise,p*9.1+0.13).r))*(0.7+0.3*rim);
}
float caus(vec2 p, float t){ return pow(1.0-smoothstep(0.0,0.15,vedge(p*2.1,t*1.1)),2.5)*0.6+pow(1.0-smoothstep(0.0,0.11,vedge(p*3.3+vec2(4.7,1.3),t*1.4+2.0)),2.5)*0.5; }
void main(){
  vec2 g=(vP.xz-uBox.xy)/uBox.zw; vec4 gl=texture(tGlow,g);
  // Running water carries its waves along: two copies of the wave field, each dragged with the
  // current for 2 s and then started again, faded into each other (flow mapping).
  vec2 fv=vFlow.xy; float spd=vFlow.z; vec4 a, b;
  if(spd>0.01){
    float ph0=fract(uTime*0.5), ph1=fract(uTime*0.5+0.5), w0=1.0-abs(2.0*ph0-1.0);
    vec2 o0=fv*(ph0*2.0), o1=fv*(ph1*2.0);
    a=mix(texture(tWaveA,(vP.xz-o1)/uPatch.x+0.31),texture(tWaveA,(vP.xz-o0)/uPatch.x),w0);
    b=mix(texture(tWaveB,(vP.zx-o1.yx)/uPatch.y+0.77),texture(tWaveB,(vP.zx-o0.yx)/uPatch.y+0.37),w0);
  } else { a=texture(tWaveA,vP.xz/uPatch.x); b=texture(tWaveB,vP.zx/uPatch.y+0.37); }
  float stir=min(1.6,gl.a+vFoam*1.2); float gust=0.55+0.9*texture(tNoise,vP.xz*0.011+uTime*0.002).r;
  // Where water lands (jets falling back, the foot of a waterfall): 0 = none, 1 = one full jet, many add up.
  float churn=texture(tChurn,g).r, churn0=churn;
  // A wave pool: swells roll from the machine to the beach, grow as the water shallows and break there into white water.
  vec2 swSl=vec2(0.0); float swF=0.0;   // swF: white water of a wave pool's breaking crests
  if(vSwell.z>0.0){ vec2 d=vSwell.xy; float k=6.2832/vSwell.w, om=6.2832/vSwellB.x, u=vSwellB.y, ph=k*dot(vP.xz,d)-om*uTime;
    float A=0.5*vSwell.z*(0.75+0.6*u)*(1.0-smoothstep(0.9,1.0,u)), sk=1.0+1.5*smoothstep(0.5,0.9,u);
    swSl=1.4*d*A*k*(cos(ph)+0.3*sk*cos(2.0*ph+0.8));
    float crest=smoothstep(0.55,1.0,sin(ph+0.35*sk)), brk=smoothstep(0.6,0.92,u);
    churn+=crest*brk*(1.4+0.8*texture(tNoise,vP.xz*0.35+uTime*0.05).r)+crest*0.12; stir=min(2.2,stir+crest*(0.3+1.2*brk));
    swF=crest*brk*(0.55+0.45*texture(tNoise,vP.xz*0.5-d*uTime*0.3).r)+smoothstep(0.85,1.0,sin(ph+0.35*sk))*0.12; }
  // Stones and piers that break the surface (the contact map, engine._contact): a collar of white water where the water meets
  // them, a bow wave heaped on the side the current comes from, and a wake of foam and standing waves behind them, as long
  // as the current is fast. In still water only a thin lapping collar.
  float cS=0.0, cEdge=0.0, bow=0.0, wake=0.0; vec2 away=vec2(0.0);
  if(uCBox.z>0.0){
    vec2 cg=(vP.xz-uCBox.xy)/uCBox.zw, px=1.0/vec2(textureSize(tContact,0)); vec4 ct=texture(tContact,cg);
    cS=smoothstep(0.03,0.45,ct.g); cEdge=smoothstep(0.40,0.62,ct.g);
    vec2 gr=vec2(texture(tContact,cg+vec2(px.x,0.0)).b-texture(tContact,cg-vec2(px.x,0.0)).b,texture(tContact,cg+vec2(0.0,px.y)).b-texture(tContact,cg-vec2(0.0,px.y)).b);
    float gm=length(gr); away=gm>1e-6?-gr/gm:vec2(0.0);
    if(spd>0.01){
      vec2 dw=fv/spd; float L=1.2+2.6*min(spd,2.5);
      // only what stands across the current leaves a wake: upstream the halo is stronger than here (a bank along the
      // current has the same halo up and down the stream and leaves none)
      for(int k=1;k<=8;k++){ float s=float(k)/8.0; vec4 u=texture(tContact,cg-dw*(L*s)/uCBox.zw); wake=max(wake,(mix(u.g,u.b*1.5,s)-mix(ct.g,ct.b*1.5,s))*(1.0-0.75*s)); }
      wake=smoothstep(0.04,0.5,wake)*(1.0-0.5*cS);
      bow=cS*smoothstep(0.0,0.7,-dot(away,dw))*min(1.0,spd*0.8);
      cEdge*=mix(1.0,0.25+0.75*abs(dot(away,dw)),smoothstep(0.1,0.5,spd));   // a bank along the current gets hardly any collar
    }
    cS*=vLook.y; cEdge*=vLook.y; bow*=vLook.y; wake*=vLook.z;   // settings: foam round stones, wakes
    float sp2=min(spd,2.5);
    stir=min(2.2,stir+cS*(0.4+0.5*sp2)+wake*0.8*sp2+bow*1.2);
    churn+=cS*(0.15+1.2*sp2)+bow*2.0+wake*1.3*sp2+cS*churn*1.5;
  }
  float rough=1.0+1.6*min(spd,2.0);   // a fast current is choppy
  float kA=uChop*gust*rough, kB=uChop*gust*(1.0+1.2*stir)*rough;
  vec2 sl=a.xy*kA+b.yx*kB+swSl;
  vec2 va=max(vec2(0.0),a.zw-a.xy*a.xy)*kA*kA+max(vec2(0.0),b.wz-b.yx*b.yx)*kB*kB+1.2e-4;
  // Water heaped against a stone rises toward it; behind it the current breaks into standing waves that do not travel.
  sl+=-away*bow*0.22;
  if(spd>0.01&&wake>0.0){ vec2 dw=fv/spd; float al=dot(vP.xz,dw); float wn=texture(tNoise,vP.xz*0.21+0.5).r; sl+=dw*cos(al*(5.0+4.0*wn)+texture(tNoise,vP.xz*0.3).r*9.0)*wake*0.06*smoothstep(0.25,0.75,texture(tNoise,vP.xz*0.6+0.2).r)*min(1.0,spd); va+=vec2(wake*0.004*min(spd,2.5)); }
  // Falling drops break the surface into short, crossing ripples: the small wave field again at a third
  // of its size, strong where the water lands and fading with the stir round it.
  { float kC=uChop*(0.30*min(stir,1.6)+0.85*min(churn,1.2)); vec4 c3=texture(tWaveB,vP.xz/(uPatch.y*0.29)+vec2(0.13,0.71));
    sl+=c3.xy*kC; va+=max(vec2(0.0),c3.zw-c3.xy*c3.xy)*kC*kC; }
  float u1=hh(gl_FragCoord.xy+uSeed*13.7), u2=hh(gl_FragCoord.yx+uSeed*41.1+9.0);
  // Waves finer than a pixel: one random facet per sub-frame; the average is the true glitter.
  sl+=sqrt(va)*sqrt(-2.0*log(max(1e-4,u1)))*vec2(cos(6.2832*u2),sin(6.2832*u2));
  vec3 N=normalize(vec3(-sl.x,1.0,-sl.y)), V=normalize(uCam-vP); float dist=length(uCam-vP);
  float nv=dot(N,V); if(nv<0.02){ N=normalize(N+V*(0.03-nv)); nv=max(0.02,dot(N,V)); }
  float F=0.02+0.98*pow(1.0-nv,5.0);
  vec3 R=reflect(-V,N); R.y=abs(R.y)+0.002;
  // How far does the mirrored ray travel? Start with a guess, then read the mirrored scene's depth.
  float D=clamp(dist*0.45,1.5,14.0); vec2 q=muv(vP+R*D);
  // Depth of the mirrored scene there, blended between its four nearest texels (no blocks where it jumps).
  { vec2 sz=vec2(textureSize(tMirPos,0)), f=q*sz-0.5, w=fract(f); ivec2 b=ivec2(floor(f)); float dd[4];
    for(int k=0;k<4;k++){ ivec2 o=clamp(b+ivec2(k&1,k>>1),ivec2(0),ivec2(sz)-1); vec4 m=texelFetch(tMirPos,o,0); dd[k]=m.w<9000.0?clamp(length(m.xyz-vP),0.3,60.0):D; }
    float dm=mix(mix(dd[0],dd[1],w.x),mix(dd[2],dd[3],w.x),w.y); D=mix(D,dm,0.8); q=muv(vP+R*D); }
  vec3 sk=sky(R), refl; vec2 e=smoothstep(vec2(0.0),vec2(0.02),q)*smoothstep(vec2(0.0),vec2(0.02),1.0-q);
  refl=mix(sk,texture(tMir,clamp(q,0.0,1.0)).rgb,e.x*e.y);
  // Water off the main mirror plane (a terrace pool, a bowl, a river on its way down): follow the reflected
  // ray through the main view's own depth and take the colour of what it meets there.
  if(abs(vP.y-uMH)>0.12){
    float t=0.12, t0=0.0, hit=0.0; vec2 hs=vec2(0.0);
    for(int k=0;k<30;k++){
      vec4 c=uVP*vec4(vP+R*t,1.0); if(c.w<0.05) break; vec2 s=c.xy/c.w*0.5+0.5; if(s.x<0.0||s.y<0.0||s.x>1.0||s.y>1.0) break;
      float sw=texture(tPos,s).w; if(c.w>sw+0.03&&c.w<sw+0.35+t*0.12){ hit=1.0; hs=s; break; }
      t0=t; t=t*1.17+0.06;
    }
    if(hit>0.5){ for(int k=0;k<5;k++){ float tm=0.5*(t0+t); vec4 c=uVP*vec4(vP+R*tm,1.0); vec2 s=c.xy/c.w*0.5+0.5; if(c.w>texture(tPos,s).w+0.03){ t=tm; hs=s; } else t0=tm; } }
    vec2 ee=smoothstep(vec2(0.0),vec2(0.06),hs)*smoothstep(vec2(0.0),vec2(0.06),1.0-hs);
    refl=mix(sk,texture(tScene,hs).rgb,hit*ee.x*ee.y);
  }
  // Under the surface: the floor and the water itself, lit by the lamps, seen through the same waves.
  vec3 T=refract(-V,N,0.75); vec2 fp=vP.xz+T.xz/max(0.25,-T.y)*uDepth; vec3 gf=texture(tGlow,(fp-uBox.xy)/uBox.zw).rgb, gs=gl.rgb;
  vec2 tl=abs(fract(fp/0.3)-0.5); float tile=spd>0.01?0.55+0.6*texture(tNoise,fp*0.7).r:mix(0.75,1.0,smoothstep(0.49,0.46,max(tl.x,tl.y)));   // pools are tiled, river beds are stones
  vec3 under=gf*uFloor*tile*exp(-uDepth*vec3(0.5,0.12,0.09))+gs*uWater+uWater*0.02;
  if(uDay>0.5) under+=((uSkyLow*2.2+uSkyTop)*0.5+uSiteK*0.35)*(uFloor*tile*exp(-uDepth*vec3(0.5,0.12,0.09))*0.6+uScat);   // by day a show pool is lit by the sky too
  // Natural water over a modelled bed (GEO_FRAG left the surface out of the G-buffer here, so the G-buffer holds the bed): look
  // through the waves at the lit bed itself (tScene = the lit scene so far), bent by refraction, dimmed and tinted by the water
  // the light crosses down to it and back up, with the light the water itself scatters toward the eye and the sun's caustics.
  float myW=(uVP*vec4(vP,1.0)).w; vec4 pb=texelFetch(tPos,ivec2(gl_FragCoord.xy),0); float clr=(pb.w>myW+0.01&&pb.w<9000.0)?1.0:0.0;
  float sv=uDay>0.5?sunVis(vP+vec3(0.0,0.02,0.0),vec3(0.0,1.0,0.0)):1.0;   // by day: in the sun or in a cliff's shade
  vec3 amb=(uSkyLow*2.2+uSkyTop)*0.55+uSiteK*0.45*(0.25+0.75*sv);
  if(clr>0.5){
    vec2 uvs=gl_FragCoord.xy/vec2(textureSize(tPos,0)); float d0=length(pb.xyz-vP);
    vec4 cr=uVP*vec4(vP+T*d0,1.0); vec2 rs=cr.xy/cr.w*0.5+0.5; vec4 pr=texture(tPos,rs);
    if(rs.x<0.0||rs.y<0.0||rs.x>1.0||rs.y>1.0||pr.w<myW+0.01||pr.w>9000.0){ rs=uvs; pr=pb; }   // a stone in front: no bending
    float L=length(pr.xyz-vP), hb=max(0.0,vP.y-pr.y);
    vec3 bedC=texture(tScene,rs).rgb;
    float sunK=smoothstep(0.3,1.2,dot(uSiteK,vec3(0.3,0.55,0.15)));   // only a strong sun makes caustics
    bedC*=1.0+uCaustic*sunK*sunVis(pr.xyz+vec3(0.0,0.03,0.0),vec3(0.0,1.0,0.0))*(caus(pr.xz,uTime)*2.2-0.22)*0.55*smoothstep(0.0,0.05,hb)*exp(-hb*0.8);
    under=bedC*exp(-uAbsorb*(L+hb))+amb*uScat*(1.0-exp(-0.7*L))+gs*uWater;
    // where a fall lands the water is full of air under the surface: milky turquoise, hiding the bed
    float aerW=clamp(0.8*(1.0-exp(-0.9*churn0))*(0.6+0.4*texture(tNoise,vP.xz*0.8+uTime*0.05).r),0.0,0.85);
    under=mix(under,amb*vec3(0.42,0.62,0.60),aerW);
  }
  // White water where the surface is stirred.
  vec2 drift=fv*uTime;   // foam rides on the current
  // two turned copies of the noise, so no edge of foam lines up with the texture's grid
  vec2 fq=vP.xz-drift; float fn=texture(tNoise,mat2(0.8,-0.6,0.6,0.8)*fq*0.55+vec2(uTime*0.11,-uTime*0.07)).r*0.6+texture(tNoise,mat2(0.28,0.96,-0.96,0.28)*fq*1.9-uTime*0.13).r*0.4;
  // Froth, not a sheet: white water is patches of bubbles with dark water between them, even where every jet
  // of a ring lands (at most about half the surface), and each patch is grainy with its bubbles.
  float cov=1.0-exp(-0.8*churn), th=mix(1.05,0.44,cov);
  float bub=texture(tNoise,fq*4.7+vec2(-uTime*0.23,uTime*0.19)).r;
  float foam=smoothstep(th,th+0.20,fn)*(0.40+0.60*smoothstep(0.30,0.75,bub));
  // a river's own white water (rapids, a weir): as before
  { float sr=min(1.6,vFoam*1.2); foam=max(foam,smoothstep(0.62,0.95,fn+0.34*sr-0.12)*clamp(sr*1.4,0.0,1.0)); }
  foam=max(foam,smoothstep(0.55-0.35*vFoam,0.95,fn+0.3*vFoam)*vFoam);
  // Running water: foam drawn out into streaks along the current, thicker where it runs fast or steep.
  if(spd>0.01){
    vec2 dir=fv/spd, per=vec2(-dir.y,dir.x); float al=dot(vP.xz,dir)-uTime*spd, ac=dot(vP.xz,per);
    float st=texture(tNoise,vec2(ac*0.45,al*0.06)).r*0.6+texture(tNoise,vec2(ac*1.7+3.1,al*0.2+0.5)).r*0.4;
    float rap=clamp(vFoam*1.5+(spd-0.7)*0.6+wake*0.8,0.0,1.0);   // white streaks also behind a stone
    foam=max(foam,smoothstep(0.70-0.28*rap,0.97,st)*(0.3+0.7*rap));
  }
  foam*=vLook.x;   // setting: white water
  if(swF>0.01) foam=max(foam,lace(vP.xz-vSwell.xy*uTime*1.2,min(0.62,swF),uTime)*vLook.x);   // a wave pool's crests break into lace toward the beach
  // the collar: a thin line of froth hugging every stone, brighter in running water
  foam=max(foam,cEdge*smoothstep(0.42,0.75,bub+0.25*cEdge)*(0.5+0.5*smoothstep(0.35,0.65,fn))*(0.4+0.5*min(1.0,spd)));   // broken, not a ring
  if(clr>0.5){
    // A natural river's white water, carried by the current (flow-mapped like the waves: two copies dragged along for 4 s each and
    // faded into each other, so it never smears): dense where the water is torn up (below a step, round a stone, behind it), a few
    // rafts on calm stretches, and thin lines drawn out along fast smooth water.
    vec2 cr2=vec2(1.6,0.0)/uBox.zw; float cw=(texture(tChurn,g+cr2).r+texture(tChurn,g-cr2).r+texture(tChurn,g+cr2.yx*uBox.z/uBox.w).r+texture(tChurn,g-cr2.yx*uBox.z/uBox.w).r)*0.25;   // where a fall lands the white water spreads out
    float cov=clamp(0.42*(1.0-exp(-1.0*churn0))+0.22*(1.0-exp(-0.8*cw))+0.45*vFoam+cEdge*(0.22+0.5*min(spd,1.5)/1.5)+0.32*wake*min(spd,1.6)+0.85*bow+0.08*smoothstep(0.6,2.2,spd),0.0,0.62);   // never one solid sheet
    cov=min(0.9,cov*vLook.x);   // setting: white water
    vec2 p0=vP.xz, p1=vP.xz+vec2(3.7,1.9); float w0=1.0;
    if(spd>0.01){ float ph0=fract(uTime*0.25), ph1=fract(uTime*0.25+0.5); w0=1.0-abs(2.0*ph0-1.0); p0-=fv*ph0*4.0; p1-=fv*ph1*4.0; }
    float fA=lace(p0,cov,uTime); foam=spd>0.01?mix(lace(p1,cov,uTime),fA,w0):fA;
    if(spd>0.6){ vec2 dir=fv/spd, per=vec2(-dir.y,dir.x); float al=dot(vP.xz,dir)-uTime*spd, ac=dot(vP.xz,per);
      float st=texture(tNoise,vec2(ac*0.9,al*0.05)).r*0.6+texture(tNoise,vec2(ac*3.1+3.1,al*0.16+0.5)).r*0.4;
      foam=max(foam,smoothstep(0.88,0.98,st)*0.45*smoothstep(0.8,2.2,spd)); }
  }
  // Foam is lit by the site and by the lamps under it, not by its own colour.
  gs+=(uSiteK*1.1+0.008)*foam;
  if(clr>0.5){   // the whole colour: it replaces the bed drawn under it
    // froth has body: bright tops, grey hollows between the bubbles
    float fsh=0.58+0.42*texture(tNoise,(vP.xz-fv*uTime*0.5)*1.7+0.21).r*(0.6+0.4*texture(tNoise,vP.xz*5.3).r);
    vec3 c=mix(under*(1.0-F)+refl*F*uReflect,(amb*(uDay>0.5?0.5:1.15)+gs*0.5)*fsh,clamp(foam*0.92,0.0,1.0)); outC=vec4(c,1.0);
  } else {      // added to the pool surface's black
    vec3 fo=gs*0.5+(uDay>0.5?amb*0.9:vec3(0.0));
    vec3 c=mix(under*(1.0-F),fo,foam*(uDay>0.5?0.85:0.55))+refl*F*uReflect*(1.0-0.5*foam); outC=vec4(c,0.0);
  }
}`;
export const POOL_VERT = /* glsl */ `precision highp float; uniform mat4 uVP; in vec3 aFlow; in float aFoam; in vec3 aLook; in vec4 aSwell; in vec2 aSwellB; out vec3 vP; out vec3 vFlow; out float vFoam; out vec3 vLook; out vec4 vSwell; out vec2 vSwellB; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; vFlow=aFlow; vFoam=aFoam; vLook=aLook; vSwell=aSwell; vSwellB=aSwellB; gl_Position=uVP*w; }`;

/**
 * Where something solid breaks a water surface (stones in a river, rocks under a fall, the foot of a pier, a bank),
 * seen from above over the water's box uBox (x0, z0, width, depth). Built once a scene by engine._contact():
 *   LEVEL_VERT/FRAG  the water surfaces: r = their level (m), g = 1 where there is water, b = 1 where it is clear water
 *   CONTACT_VERT/FRAG every site face within -0.2..+1.6 m of the water there; flat ground under the water is not a contact.
 *                    Faces seen edge-on from above (a pier, a steep stone) are pushed out by uPush along their normal, so
 *                    they still cover a texel or two.
 *   CBLUR_FRAG       two separable blurs at once: r = contact, g = near halo (sigma uSs texels), b = wide halo (uSl).
 */
export const LEVEL_VERT = /* glsl */ `precision highp float; uniform vec4 uBox; out float vY;
void main(){ vec4 w=modelMatrix*vec4(position,1.0); vY=w.y; gl_Position=vec4((w.xz-uBox.xy)/uBox.zw*2.0-1.0,0.0,1.0); }`;
export const LEVEL_FRAG = /* glsl */ `precision highp float; uniform float uClr; in float vY; out vec4 outC; void main(){ outC=vec4(vY,1.0,uClr,1.0); }`;
export const CONTACT_VERT = /* glsl */ `precision highp float; uniform vec4 uBox; uniform float uPush; out vec3 vW; out float vNy;
void main(){
  mat4 M=modelMatrix;
#ifdef USE_INSTANCING
  M=M*instanceMatrix;
#endif
  vec4 w=M*vec4(position,1.0); vec3 n=normalize(mat3(M)*normal); float l=length(n.xz);
  if(l>1e-4) w.xz+=n.xz/l*uPush*min(1.0,l*1.5);
  vW=w.xyz; vNy=abs(n.y); gl_Position=vec4((w.xz-uBox.xy)/uBox.zw*2.0-1.0,0.0,1.0);
}`;
export const CONTACT_FRAG = /* glsl */ `precision highp float; precision highp sampler2D; uniform sampler2D tLevel; uniform vec4 uBox; in vec3 vW; in float vNy; out vec4 outC;
void main(){
  vec2 g=(vW.xz-uBox.xy)/uBox.zw; if(g.x<0.0||g.y<0.0||g.x>=1.0||g.y>=1.0) discard;
  vec4 lv=texelFetch(tLevel,ivec2(g*vec2(textureSize(tLevel,0))),0); if(lv.g<0.5) discard;
  float h=vW.y-lv.r; if(h<-0.05||h>1.6) discard;
  outC=vec4(1.0,0.0,0.0,1.0);
}`;
/**
 * The bed under the water (engine._contact): seen from above, the highest site face up to 12 m under the water level there
 * (depth test: z falls as y rises). r = its height, g = 1 where there is a bed. Where there is one, the water surface is left
 * out of the G-buffer (GEO_FRAG) and POOL_FRAG looks through the water at the lit bed.
 */
export const BED_VERT = /* glsl */ `precision highp float; uniform vec4 uBox; uniform float uYM; out vec3 vW;
void main(){
  mat4 M=modelMatrix;
#ifdef USE_INSTANCING
  M=M*instanceMatrix;
#endif
  vec4 w=M*vec4(position,1.0); vW=w.xyz; gl_Position=vec4((w.xz-uBox.xy)/uBox.zw*2.0-1.0,clamp((uYM-w.y)/80.0,-1.0,1.0),1.0);
}`;
export const BED_FRAG = /* glsl */ `precision highp float; precision highp sampler2D; uniform sampler2D tLevel; uniform vec4 uBox; in vec3 vW; out vec4 outC;
void main(){
  vec2 g=(vW.xz-uBox.xy)/uBox.zw; if(g.x<0.0||g.y<0.0||g.x>=1.0||g.y>=1.0) discard;
  vec4 lv=texelFetch(tLevel,ivec2(g*vec2(textureSize(tLevel,0))),0); if(lv.g<0.5||lv.b<0.5) discard;   // clear water only
  float h=vW.y-lv.r; if(h>0.02||h<-12.0) discard;
  outC=vec4(vW.y,1.0,0.0,1.0);
}`;
export const CBLUR_FRAG = /* glsl */ `precision highp float; precision highp sampler2D; uniform sampler2D tSrc; uniform vec2 uStep; uniform float uSs, uSl, uFirst; out vec4 outC;
void main(){
  vec2 sz=vec2(textureSize(tSrc,0)), uv=gl_FragCoord.xy/sz; vec4 c=texture(tSrc,uv); float s=0.0, ws=0.0, l=0.0, wl=0.0, sl=max(1.0,uSl*3.0/16.0), ns=ceil(uSs*3.0);
  for(int i=-16;i<=16;i++){
    float x=float(i);
    if(abs(x)<=ns){ float w=exp(-0.5*x*x/(uSs*uSs)); vec4 t=texture(tSrc,uv+uStep*x/sz); s+=w*(uFirst>0.5?t.r:t.g); ws+=w; }
    float xl=x*sl, w2=exp(-0.5*xl*xl/(uSl*uSl)); vec4 t2=texture(tSrc,uv+uStep*xl/sz); l+=w2*(uFirst>0.5?t2.r:t2.b); wl+=w2;
  }
  outC=vec4(c.r,s/ws,l/wl,1.0);
}`;

/** Water screen: a thin fan of spray that scatters the projector's picture. */
export const SCREEN_VERT = /* glsl */ `precision highp float; uniform mat4 uVP; uniform float uMirror, uMH; out vec2 vT; out float vW; void main(){ vT=uv; vec4 w=modelMatrix*vec4(position,1.0); if(uMirror>0.5) w.y=2.0*uMH-w.y; gl_Position=uVP*w; vW=gl_Position.w; }`;
export const SCREEN_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D; in vec2 vT; in float vW; out vec4 outC;
uniform sampler2D tPic, tNoise, tPos; uniform float uTime, uLevel, uGain, uAspect; uniform vec3 uTint;
void main(){
  vec2 p=vec2((vT.x-0.5)*2.0*uAspect*0.5,vT.y); float r=length(p), an=atan(p.x,p.y);
  float edge=uLevel*(0.96+0.06*texture(tNoise,vec2(an*0.9,uTime*0.23)).r-0.05);
  if(r>edge||abs(an)>1.5) discard;
  // Water runs outward from the nozzle in streaks; the sheet is thick at the foot, torn at the rim.
  float st=texture(tNoise,vec2(an*3.1,r*0.35-uTime*0.75)).r*0.6+texture(tNoise,vec2(an*11.0,r*0.8-uTime*1.5)).r*0.4;
  float body=mix(0.85,0.30,r/edge)*(1.0-smoothstep(0.72,1.0,r/edge)); float w=body*(0.35+1.25*smoothstep(0.25,0.8,st));
  vec2 j=(vec2(texture(tNoise,vT*3.0+uTime*0.3).r,texture(tNoise,vT*3.0-uTime*0.27).r)-0.5)*0.006;
  vec3 pic=texture(tPic,vT+j).rgb;
  float spark=smoothstep(0.80,0.97,texture(tNoise,vec2(an*17.0,r*4.0-uTime*2.2)).r);
  float ray=smoothstep(0.60,0.92,texture(tNoise,vec2(an*13.0+3.1,r*0.12-uTime*0.10)).r)*smoothstep(0.15,0.6,r);
  vec3 c=pic*uGain*(0.5+0.9*w)+uTint*(w*0.16+spark*w*1.6+ray*(0.1+st*st)*w*1.4);
  c*=clamp((texelFetch(tPos,ivec2(gl_FragCoord.xy),0).w-vW)/0.15,0.0,1.0);
  outC=vec4(c,w*0.35);
}`;

/**
 * LED screen face (screens.js) into the G-buffer: a dark glossy face whose emission is the content at the screen's
 * luminance (uLevel = brightnessNits × 0.01, the units of the design lights), as the Studio's screenLayer.js draws it:
 * round LEDs at the pixel pitch and cabinet seams up close, averaged to the plain content where an LED cell is smaller
 * than a pixel (no moiré); each LED shows the content at its centre up close. Mesh strips and line bars have real
 * gaps: where they are finer than a pixel a sample is kept in the share of the sub-frames the structure covers (stratified
 * per pixel), and the sub-frames average that out to the see-through face.
 * Brightness falls with the viewing angle (cos^m across and up the face), white point, gamma, black level 1/contrast.
 */
export const LED_VERT = /* glsl */ `
precision highp float;
uniform mat4 uVP; uniform float uMirror, uMH;
in vec2 uvPanel, metres; in float panelLength;
out vec3 vP, vN; out vec2 vUv, vUvP, vM; out float vPL, vW;
void main(){
  vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; vN=mat3(modelMatrix)*normal; vUv=uv; vUvP=uvPanel; vM=metres; vPL=panelLength;
  if(uMirror>0.5) w.y=2.0*uMH-w.y;
  gl_Position=uVP*w; vW=gl_Position.w;
}`;
export const LED_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
uniform sampler2D uMap; uniform float uHasMap, uRepeat, uSpanPanel, uLevel, uGammaAdj, uBlack, uFill, uSeam, uOn, uSee, uCabVar, uMirror, uMH, uSub, uSubN, uAlbedo;
uniform vec3 uColor, uXu, uXv, uWhite, uUp, uCam; uniform vec2 uFace, uCell, uStruct, uCab, uViewM;
uniform float uShK, uShW, uShTop, uShA;   // the face's shoulder (screens.js shoulderOf): knee, white, top, a; a = 0: none
in vec3 vP, vN; in vec2 vUv, vUvP, vM; in float vPL, vW;
#ifdef FIX
uniform sampler2D tPos; uniform float uFixK; out vec4 oF;
#else
layout(location=0) out vec4 oP; layout(location=1) out vec4 oN; layout(location=2) out vec4 oA; layout(location=3) out vec4 oE;
#endif
// screens.js faceShoulder: hue and saturation kept, the brightest channel rolled from the knee to white at the top
vec3 shoulder(vec3 e){
  float m=max(e.r,max(e.g,e.b)); if(uShA<=0.0||m<=uShK) return e;
  float m2=uShK+(uShW-uShK)*log(1.0+uShA*(m-uShK))/log(1.0+uShA*(uShTop-uShK));
  return mix(e/m,vec3(1.0),smoothstep(0.9,1.0,m/uShTop))*m2;
}
float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec2 uv=mix(vUv,vUvP,uSpanPanel);
  // LED cells in metres along / up the face; far: 0 cells several pixels wide, 1 below a pixel
  vec2 cell=vM/uCell, fw=max(fwidth(cell),vec2(1e-5));
  float far=smoothstep(0.22,0.7,max(fw.x,fw.y));
  vec2 f=fract(cell)-0.5;
  // mesh strips and line bars cover uStruct of the cell on each axis (1: all of it); each axis averages out on its own
  // (bars 30 cm apart stay bars where their LEDs, 5 cm apart along them, are already finer than a pixel)
  vec2 inStrip=1.0-smoothstep(uStruct*0.5-fw,uStruct*0.5+fw,abs(f));
  inStrip=mix(inStrip,uStruct,smoothstep(0.22,0.7,fw)); inStrip=mix(inStrip,vec2(1.0),step(0.999,uStruct));
  float alpha=inStrip.x*inStrip.y, cover=uStruct.x*uStruct.y;
  // stratified over the sub-frames: of N sub-frames a pixel keeps round(alpha·N), so the average is exact, not noisy
  if(uSee>0.5&&fract(hh(gl_FragCoord.xy)+(uSub+0.5)/uSubN)>=alpha) discard;
  // round LEDs filling uFill of the lit part of the cell; the mean over a cell stays 1
  vec2 p=f/max(uStruct,vec2(1e-3)); float rr=sqrt(uFill/3.14159265), pw=max(fw.x/uStruct.x,fw.y/uStruct.y);
  float dm=1.0-smoothstep(rr-pw,rr+pw,length(p));
  float dots=mix(dm/min(1.0,3.14159265*rr*rr),1.0,max(far,step(0.999,uFill)));
  // cabinet seams up close, and cabinets a little unlike each other (calibration)
  vec2 cm=abs(fract(vM/uCab+0.5)-0.5)*uCab, cfw=max(fwidth(vM),vec2(1e-6));
  float seam=1.0-0.6*(1.0-smoothstep(uSeam,uSeam+cfw.x*1.5,min(cm.x,cm.y)))*(1.0-far);
  float cab=1.0+uCabVar*(hh(floor(vM/uCab)+vec2(3.1,7.7))-0.5);
  // each LED shows the content at its centre up close; far away the content is filtered
  vec2 snapped=(floor(cell)+0.5)*uCell-vM;
  vec2 uvQ=uv+snapped*vec2(1.0/max(1e-4,mix(uFace.x,vPL,uSpanPanel)),1.0/max(1e-4,uFace.y))*(1.0-far);
  vec2 muvC=vec2(dot(uXu,vec3(uv,1.0)),dot(uXv,vec3(uv,1.0))), muv=vec2(dot(uXu,vec3(uvQ,1.0)),dot(uXv,vec3(uvQ,1.0)));
  vec3 c=uColor;
  if(uHasMap>0.5){
    vec2 tuv=uRepeat>0.5?fract(muv):muv;
    float inside=uRepeat>0.5?1.0:step(0.0,muv.x)*step(muv.x,1.0)*step(0.0,muv.y)*step(muv.y,1.0);
    c=textureGrad(uMap,tuv,dFdx(muvC),dFdy(muvC)).rgb*inside;
  }
  c=pow(max(c,vec3(0.0)),vec3(uGammaAdj))*uWhite; c=uBlack+(1.0-uBlack)*c;
  // brightness by the angle it is seen at, across and up the face
  vec3 cam=uCam; if(uMirror>0.5) cam.y=2.0*uMH-cam.y;
  vec3 n=normalize(vN), v=normalize(cam-vP); float dw=dot(v,n);
  vec3 sd=normalize(cross(uUp,n)); float ds=dot(v,sd), dt=dot(v,uUp);
  float view=dw>0.0?pow(dw/max(1e-4,length(vec2(ds,dw))),uViewM.x)*pow(dw/max(1e-4,length(vec2(dt,dw))),uViewM.y):0.0;
  vec3 base=c*uLevel*uOn*view*seam*cab;                        // the content as the camera sees it, averaged over the LEDs
  float ic=uSee>0.5?1.0/max(cover,1e-3):1.0;                    // strips and bars shine brighter by 1/coverage
  vec3 e=base*dots*ic;
#ifdef FIX
  // The second draw of the face: what the shoulder takes off, for the film (the G-buffer keeps the true luminance for
  // the glare). The shoulder works on what a pixel shows: dots and strips the camera resolves count, the share of the
  // structure the sub-frames average out (stratified gaps) is applied after it, so the average stays linear.
  if(abs(texelFetch(tPos,ivec2(gl_FragCoord.xy),0).w-vW)>1e-4*vW+1e-4) discard;
  float farS=max(uStruct.x<0.999?smoothstep(0.22,0.7,fw.x):0.0,uStruct.y<0.999?smoothstep(0.22,0.7,fw.y):0.0), icR=pow(ic,1.0-farS);
  // (the sub-frames are summed clamped at 60, COPY_FRAG: a bright LED dot up close counts at most that)
  oF=vec4((shoulder(base*dots*icR)*(ic/icR)-min(e,vec3(60.0)))*uFixK,0.0);
#else
  vec3 N=dw<0.0?-n:n;
  oP=vec4(vP,vW); oN=vec4(N,0.55); oA=vec4(vec3(uAlbedo),0.0); oE=vec4(e,0.0);
#endif
}`;

export const COPY_FRAG = /* glsl */ `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 outC; uniform sampler2D tSrc; uniform float uK;
void main(){ vec3 c=texture(tSrc,vUv).rgb; if(any(isnan(c))||any(isinf(c))) c=vec3(0.0); outC=vec4(min(c,vec3(60.0))*uK,1.0); }`;

export const DOWN_FRAG = /* glsl */ `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 outC; uniform sampler2D tSrc; uniform vec2 uPx;
vec3 s(float x,float y){ return texture(tSrc,vUv+vec2(x,y)*uPx).rgb; }
void main(){ vec3 a=s(0.,0.)*0.125+(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*0.125+(s(-2.,-2.)+s(2.,-2.)+s(-2.,2.)+s(2.,2.))*0.03125+(s(0.,-2.)+s(0.,2.)+s(-2.,0.)+s(2.,0.))*0.0625; outC=vec4(a,1.0); }`;
export const UP_FRAG = /* glsl */ `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 outC; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uK;
vec3 s(float x,float y){ return texture(tSrc,vUv+vec2(x,y)*uPx).rgb; }
void main(){ outC=vec4((s(0.,0.)*4.0+(s(-1.,0.)+s(1.,0.)+s(0.,-1.)+s(0.,1.))*2.0+s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))/16.0*uK,1.0); }`;

/** Film: exposure, glare, a curve that keeps the hue and lets only the hottest light go white. */
export const FILM_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 outC;
uniform sampler2D tSrc, tBloom, tWide, tLogo, tFix; uniform float uExp, uBloom, uWide, uGrain, uVig, uFrame, uLogo; uniform vec2 uRes; uniform vec4 uLogoBox;
float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  // tFix: LED faces' shoulder (screens.js), black without screens; the glare above comes from the true light
  vec3 c=texture(tSrc,vUv).rgb+texture(tFix,vUv).rgb+texture(tBloom,vUv).rgb*uBloom+texture(tWide,vUv).rgb*uWide;
  vec2 v=vUv-0.5; c*=uExp*(1.0-uVig*dot(v,v)*1.6);
  float p=max(c.r,max(c.g,c.b)); vec3 r=c/max(p,1e-5); float t=1.0-exp(-p*1.12);
  r=mix(r,vec3(1.0),smoothstep(1.1,6.5,p)*0.93);
  vec3 o=r*t; o=mix(12.92*o,1.055*pow(max(o,vec3(1e-6)),vec3(1.0/2.4))-0.055,step(0.0031308,o));
  o+=(hh(gl_FragCoord.xy+uFrame*7.77)-0.5)*uGrain;
  if(uLogo>0.0){ vec2 q=(vUv-uLogoBox.xy)/uLogoBox.zw; if(q.x>=0.0&&q.x<=1.0&&q.y>=0.0&&q.y<=1.0){ vec4 l=texture(tLogo,q); o=mix(o,l.rgb,l.a*uLogo); } }
  outC=vec4(o,1.0);
}`;

/**
 * Water over an edge (kind 0: a fall from a lip, thrown out at the lip speed) or down a wall face
 * (kind 1: a film a few millimetres thick). One mesh per feature: lip points × rows down the drop.
 */
export const SHEET_VERT = /* glsl */ `
precision highp float;
uniform mat4 uVP; uniform float uMirror, uMH, uKind, uDrop, uV0, uLevel, uTime;
uniform float uVeils;   // setting: spray veils (× the usual: their spread here, their strength in SHEET_FRAG)
in vec2 aN; in vec2 aUS; in float aL;
out vec3 vP; out vec2 vUS; out float vW; out vec3 vNrm; out float vL;
void main(){
  vec3 p=position; float s=aUS.y, T=sqrt(2.0*uDrop/9.81);
  if(uKind<0.5){
    float v=uV0*mix(0.55,1.0,uLevel), t=s*T;
    // the veils drift off the core as the water falls and takes in air: one in front, one behind
    float sp=clamp(uDrop/4.0,0.3,1.5), off=aL<0.5?0.0:aL<1.5?0.03+0.16*s*sp:-(0.02+0.07*s*sp);
    off*=0.5+0.5*uVeils;
    p.xz+=aN*(v*t+off+0.04*s*s*sin(aUS.x*1.7+uTime*2.6+aL*2.1)); p.y-=0.5*9.81*t*t;
    vec3 tang=normalize(vec3(aN.x*v,-9.81*t,aN.y*v)); vNrm=normalize(cross(tang,vec3(-aN.y,0.0,aN.x)));
  } else { p.xz+=aN*(0.012+0.006*sin(aUS.x*3.1+s*9.0)); p.y-=s*uDrop; vNrm=vec3(aN.x,0.0,aN.y); }
  vP=p; vUS=aUS; vL=aL; if(uMirror>0.5) p.y=2.0*uMH-p.y;
  gl_Position=uVP*vec4(p,1.0); vW=gl_Position.w;
}`;
export const SHEET_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
uniform sampler2D tPos, tNoise, tLamp; uniform vec3 uCam, uSite; uniform float uKind, uStyle, uDrop, uV0, uLevel, uTime, uLen, uMirror;
uniform int uLampIdx[8];
uniform float uCols, uGlass, uVeils;   // settings (waterLooks.js): rock gaps 0..1 (-1 automatic), glassy lip, spray veils (× the usual)
in vec3 vP; in vec2 vUS; in float vW; in vec3 vNrm; in float vL; out vec4 outC;
${SKY}
${SUN}
float nz(vec2 p){ return texture(tNoise,p).r; }
void main(){
  float u=vUS.x, s=vUS.y, T=sqrt(2.0*uDrop/9.81);
  // The pattern belongs to the water: a parcel that left the lip at time tau keeps its streaks.
  float t=uKind<0.5?s*T:s*uDrop/1.6, tau=uTime-t;
  float streak, packet=0.5, ds=0.0;
  if(uKind<0.5){
    // Falling water is strands: long unbroken streaks from the lip down (low frequency down the fall, high across it), swaying a
    // little as they fall, each layer its own; packets of white water travel down them at the water's speed.
    float ph=vL*17.31, uu=u+0.05*sin(s*4.0+u*0.9+ph)*s*min(uDrop,4.0)*0.3;
    streak=nz(vec2(uu*0.9+ph,tau*0.10))*0.42+nz(vec2(uu*3.3+ph*1.7,tau*0.25))*0.40+nz(vec2(uu*9.0+ph*0.7,tau*0.55))*0.18;
    ds=(nz(vec2((uu+0.03)*3.3+ph*1.7,tau*0.25))-nz(vec2((uu-0.03)*3.3+ph*1.7,tau*0.25)))*7.0;   // across the strand: its roundness
    packet=nz(vec2(uu*0.45+ph*0.3,tau*1.1));
  } else streak=nz(vec2(u*1.6,tau*0.35))*0.5+nz(vec2(u*5.3,tau*0.9))*0.3+nz(vec2(u*13.0,tau*2.0))*0.2;
  float tear=uKind<0.5?(uStyle>0.5?0.75:smoothstep(clamp(1.3/uDrop,0.12,0.9),1.0,s)):0.0;
  // a low overflow stays glassy; a tall fall takes in air
  float aer=uKind<0.5?smoothstep(0.04,0.45,s)*clamp(uDrop/2.5,0.55,1.0):0.6, stc=smoothstep(uKind<0.5?0.30:0.25,uKind<0.5?0.78:0.8,streak);
  // The glassy tongue where the water leaves the lip: smooth and clear, longer over a low step, then it breaks white.
  float glass=uKind<0.5?1.0-smoothstep(0.02,0.10+0.30*clamp(0.8/uDrop,0.0,1.0),s):0.0;
  if(uKind<0.5&&uGlass!=1.0) glass=(1.0-smoothstep(0.02,max(0.03,(0.10+0.30*clamp(0.8/uDrop,0.0,1.0))*uGlass),s))*min(1.0,uGlass*5.0);   // setting: glassy lip
  aer*=1.0-glass;
  float a;
  if(uKind<0.5){
    if(vL<0.5) a=mix(0.30,0.85,aer)*(0.35+0.9*stc);                                              // the core
    else a=mix(0.0,0.42,aer)*smoothstep(0.45,0.85,streak)*(0.5+0.7*packet)*(vL<1.5?1.0:0.7);      // veils: loose strands only
    a*=0.8+0.45*smoothstep(0.5,0.8,packet)*aer;
    a=mix(a,vL<0.5?0.42+0.2*stc:0.0,glass);
    if(vL>0.5) a=min(1.0,a*uVeils);   // setting: spray veils
  } else a=0.12+0.26*stc;
  float thr=0.30+0.42*tear;
  a*=mix(1.0,smoothstep(thr,thr+0.10,streak),max(tear,uStyle>0.5?0.85:0.0)*(1.0-glass));
  // A wide fall comes over the lip in columns with rock between them (the knuckles of the lip, fixed along it); lower down the
  // columns narrow and split. A broken fall (style 1) is more rock than water.
  if(uKind<0.5){
    float gn=nz(vec2(u*0.23+0.17,0.31))*0.65+nz(vec2(u*0.71+0.5,0.77))*0.35, low=smoothstep(0.15,1.0,s);
    float th=(uStyle>0.5?0.40:(uLen>5.0?0.20:0.0))+0.10*low*clamp(uDrop/3.0,0.3,1.0);
    if(uCols>=0.0) th=uCols*0.5+0.10*low*clamp(uDrop/3.0,0.3,1.0);   // setting: rock gaps
    if(th>0.0) a*=smoothstep(th-0.03,th+0.05,gn+0.10*(streak-0.5)*low+0.06*(vL-1.0)*low);
    // the sides fray as the water falls
    a*=smoothstep(0.0,0.10+0.45*s*clamp(uDrop/4.0,0.3,1.2),min(u,uLen-u)+0.25*(streak-0.5)*s);
  } else a*=smoothstep(0.0,0.12,min(u,uLen-u));
  a*=smoothstep(0.0,0.02,s);
  // the foot blows out into ragged spray rather than meeting the pool on a line
  if(uKind<0.5){ float rag=nz(vec2(u*2.3+vL,tau*0.7))*0.6+nz(vec2(u*7.0,uTime*0.9))*0.4; a*=1.0-smoothstep(0.80,1.0,s+0.12*(rag-0.5))*0.75; }
  a*=smoothstep(0.0,0.25,uLevel);
  // Occluded by what stands in front (soft, the sheet has no depth of its own).
  a*=clamp((texelFetch(tPos,ivec2(gl_FragCoord.xy),0).w-vW)/0.12,0.0,1.0);
  if(a<0.002) discard;
  vec3 V=normalize(uCam-vP), N=vNrm; if(dot(N,V)<0.0) N=-N;
  // each strand is round: lit on one side, shaded on the other
  vec3 side=normalize(cross(N,vec3(0.0,1.0,0.0))+1e-4); vec3 Ns=normalize(N+side*clamp(ds,-1.5,1.5)*0.6*(1.0-glass));
  // White water scatters the light of the whole sky as well as the site light (by day the sky is most of it).
  vec3 amb=(uSkyLow*2.2+uSkyTop)*0.9;
  vec3 sd=uDay>0.5?uSunL:normalize(vec3(0.35,0.65,0.67)); float sv=uDay>0.5?sunVis(vP,sd):1.0;   // by day: the real sun, and a cliff's shadow
  vec3 col=uSite*(0.35+0.25*Ns.y+0.2*s+0.25*max(0.0,dot(Ns,sd))+0.2*max(0.0,dot(-Ns,sd)))*(uDay>0.5?0.15+0.85*sv:1.0)+amb*(0.72+0.38*stc);
  for(int i=0;i<8;i++){ int ix=uLampIdx[i]; if(ix<0) continue;
    vec3 lp=texelFetch(tLamp,ivec2(0,ix),0).xyz, lc=texelFetch(tLamp,ivec2(1,ix),0).rgb; vec3 L=lp-vP; float d2=dot(L,L); L*=inversesqrt(d2);
    // Air-filled water scatters every way; clear water passes light on (behind the sheet → bright).
    float through=max(0.0,dot(-L,V)), front=max(0.0,dot(L,Ns));
    col+=lc*(0.55*front+1.4*pow(through,3.0)+0.25)*(1.3/(1.0+0.45*d2));
  }
  float white=mix(0.3,1.0,aer)*(0.45+1.0*stc);
  if(uKind<0.5) white*=(0.6+0.8*smoothstep(0.25,0.8,packet))*(0.8+0.4*smoothstep(0.35,0.8,nz(vec2(u*14.0+0.4+vL*3.0,tau*0.6))));
  white+=uKind<0.5?pow(nz(vec2(u*3.7+0.3,tau*0.5)),7.0)*2.0:pow(nz(vec2(u*9.0+0.3,tau*3.0)),9.0)*7.0;   // threads that catch the light
  col*=mix(white,0.10,glass);
  if(uDay>0.5) col*=0.3;   // by day: white water is a bright surface (about 80 % of the light on it), not a lamp
  // A smooth sheet near the lip mirrors the sky and the lights: a glassy edge.
  float F=0.03+0.97*pow(1.0-abs(dot(N,V)),5.0); vec3 R=reflect(-V,N); R.y=abs(R.y)+0.01;
  vec3 gl=sky(R)*(F*0.9+0.06)+uSite*F*0.8;
  float hl=pow(nz(vec2(u*1.3+0.2,tau*1.1+s*3.0)),4.0)*3.0;   // long bright highlights rolling over the lip
  col+=gl*mix(1.0-s,1.0+hl,glass)/max(a,0.25)*mix(0.35,1.0,glass)*(vL<0.5?1.0:0.3);
  outC=vec4(col*a,a);
}`;

/** Shadow casters (site models, env meshes, the design ground) into a design light's tile: world distance to the light. */
export const SHADOW_VERT = /* glsl */ `
precision highp float;
uniform mat4 uSVP; uniform mat3 uUvM; out vec3 vP; out vec2 vT;
#include <skinning_pars_vertex>
void main(){
  mat4 m=modelMatrix;
  #ifdef USE_INSTANCING
  m=m*instanceMatrix;
  #endif
  #ifdef USE_SKINNING
  vec3 transformed=position;
  #include <skinbase_vertex>
  #include <skinning_vertex>
  vec4 w=m*vec4(transformed,1.0);
  #else
  vec4 w=m*vec4(position,1.0);
  #endif
  vP=w.xyz; vT=(uUvM*vec3(uv,1.0)).xy; gl_Position=uSVP*w;
}`;
export const SHADOW_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
uniform vec3 uLP; uniform float uHasMap, uCut; uniform sampler2D map; in vec3 vP; in vec2 vT; out vec4 oD;
void main(){ if(uHasMap>0.5&&texture(map,vT).a<uCut) discard; oD=vec4(length(vP-uLP),0.0,0.0,1.0); }`;

/** The water's collision map (engine._colMap): every texel keeps the highest point (r) and minus the lowest (g) by max blending. */
export const COL_VERT = /* glsl */ `
precision highp float;
out float vY;
#include <skinning_pars_vertex>
void main(){
  mat4 m=modelMatrix;
  #ifdef USE_INSTANCING
  m=m*instanceMatrix;
  #endif
  vec3 transformed=position;
  #ifdef USE_SKINNING
  #include <skinbase_vertex>
  #include <skinning_vertex>
  #endif
  vec4 w=m*vec4(transformed,1.0); vY=w.y;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;
/** Depth peeling for the collision map: the nearest surface from above, below the last pass's one (uPeel 1). */
export const COL_PEEL_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D; uniform sampler2D tPrev; uniform float uPeel; in float vY; out vec4 oC;
void main(){ if(uPeel>0.5&&vY>=texelFetch(tPrev,ivec2(gl_FragCoord.xy),0).r-0.004) discard; oC=vec4(vY,0.0,0.0,1.0); }`;
/** The lowest point under each texel: -y, max blended. */
export const COL_LOW_FRAG = /* glsl */ `
precision highp float; in float vY; out vec4 oC;
void main(){ oC=vec4(-vY,0.0,0.0,1.0); }`;
/**
 * The solid intervals of a texel from its first five surfaces (t1..t5, from the top) and minus its lowest point (tLow);
 * -6e4 = none. Surfaces closer than 6 cm are one slab (a parasol's cloth, ribs and seams; a cover plate): a slab with an
 * even number of surfaces is solid on its own, one with an odd number is the top or underside of something taller and
 * pairs with the next odd slab below (a post's cap and foot); a slab left alone is itself. Each interval at least 5 cm
 * thick. When all five surfaces are taken and they lie in more than one slab, what is under the fifth (unseen) reaches
 * down to the lowest point, as one solid. uPart 0: intervals 1-2 (colRT: hi, lo, hi, lo); 1: interval 3 (colRT2 rg).
 */
export const COL_PACK_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D; uniform sampler2D t1, t2, t3, t4, t5, tLow; uniform float uPart; out vec4 oC;
float I[6]; int q;
void put(float h, float l){ l=min(l,h-0.05); if(q<3){ I[q*2]=h; I[q*2+1]=l; q++; } else I[5]=min(I[5],l); }
void main(){ ivec2 c=ivec2(gl_FragCoord.xy);
  float s[5]; s[0]=texelFetch(t1,c,0).r; s[1]=texelFetch(t2,c,0).r; s[2]=texelFetch(t3,c,0).r; s[3]=texelFetch(t4,c,0).r; s[4]=texelFetch(t5,c,0).r;
  float lowY=-texelFetch(tLow,c,0).r;
  for(int i=0;i<6;i++) I[i]=-6e4; q=0;
  int n=0; for(int i=0;i<5;i++){ if(s[i]<-1e4) break; n++; }
  if(n>0){
    float open=-6e4, openLo=-6e4, hi=s[0], lo=s[0]; int cnt=1, slabs=1;
    for(int i=1;i<=5;i++){
      bool end=i>=n; if(!end&&lo-s[i]<=0.06){ cnt++; lo=s[i]; continue; }
      bool odd=cnt-(cnt/2)*2==1;
      if(open>-1e4){ if(odd){ put(open,lo); open=-6e4; } }
      else if(odd){ open=hi; openLo=lo; } else put(hi,lo);
      if(end) break; hi=lo=s[i]; cnt=1; slabs++;
    }
    bool more=n==5&&slabs>1&&lowY<6e3;
    if(open>-1e4) put(open, more?min(openLo,lowY):openLo);
    else if(more) put(s[4], lowY);
  }
  oC=uPart<0.5?vec4(I[0],I[1],I[2],I[3]):vec4(I[4],I[5],0.0,1.0); }`;
