// A river that comes as a mesh inside a site model: water solved over the real stones (scripts/gefersa_flow.py), not a
// path (waterFeatures.js). A glTF mesh whose material has extras.aquaflowRiver, with vertex attributes
//   _FLOW  vec3  velocity x, z (m/s) and depth (m)
//   _FOAM  vec4  white water 0..1, turbulence 0..1, metres across the stream, metres run down it (along the surface, falls included)
// The Studio shows its plain material; this engine draws it with RIVER_FRAG. Without the attributes it stays an ordinary material.
// extras.aquaflowRiver may be an object { ripples: 0..2 } : long curved ripple lines of a thin sheet (1 = the usual).
// A solid mesh may carry _WET (float 0..1): dark, glossy stone at the waterline (GEO_FRAG).
import { SKY, SUN } from "./engine/siteShaders.js";

export const riverLook = (m) => { const r = m?.userData?.aquaflowRiver; return r ? { ripples: Number.isFinite(r.ripples) ? Math.max(0, Math.min(2, r.ripples)) : 1 } : null; };

/** The river meshes under root: [{ mesh, look }]. */
export function riverMeshes(root) {
  const out = []; root?.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return; const look = riverLook(o.material), a = o.geometry.attributes;
    if (look && a._flow?.itemSize === 3 && a._foam?.itemSize === 4 && a.normal) out.push({ mesh: o, look });
  });
  return out;
}

export const RIVER_VERT = /* glsl */ `precision highp float; uniform mat4 uVP; in vec3 _flow; in vec4 _foam; out vec3 vP, vN; out vec3 vF; out vec4 vW;
void main(){ vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; mat3 m=mat3(modelMatrix); vN=m*normal; vec3 f=m*vec3(_flow.x,0.0,_flow.y); vF=vec3(f.x,f.z,_flow.z); vW=_foam; gl_Position=uVP*w; }`;

export const RIVER_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
in vec3 vP, vN, vF; in vec4 vW; out vec4 outC;
uniform sampler2D tWaveA, tWaveB, tNoise, tScene, tPos; uniform mat4 uVP; uniform vec3 uCam, uSiteK, uAbsorb, uScat; uniform vec2 uPatch;
uniform float uTime, uSeed, uReflect, uChop, uCaustic, uRipple, uWhite;
${SKY}
${SUN}
float nz(vec2 p){ return texture(tNoise,p).r; }
float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vedge(vec2 p, float t){ vec2 n=floor(p), f=fract(p); float d1=8.0, d2=8.0;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 q=vec2(float(i),float(j)), o=fract(sin(vec2(dot(n+q,vec2(127.1,311.7)),dot(n+q,vec2(269.5,183.3))))*43758.5453);
    o=0.5+0.42*sin(t+6.2832*o); vec2 r=q+o-f; float d=dot(r,r); if(d<d1){ d2=d1; d1=d; } else if(d<d2) d2=d; }
  return sqrt(d2)-sqrt(d1); }
float caus(vec2 p, float t){ p+=0.35*vec2(nz(p*0.13+t*0.01),nz(p.yx*0.13-t*0.01)); return pow(1.0-smoothstep(0.0,0.16,vedge(p*3.4,t*1.1)),2.5)*0.6+pow(1.0-smoothstep(0.0,0.12,vedge(p*5.3+vec2(4.7,1.3),t*1.4+2.0)),2.5)*0.5; }
// Froth at coverage c 0..1: clumps, bubbles, and holes between them (three scales, no visible grid).
float froth(vec2 p, float c){
  float n=nz(mat2(0.8,-0.6,0.6,0.8)*p*0.9)*0.45+nz(mat2(0.28,0.96,-0.96,0.28)*p*3.1+0.37)*0.33+nz(p*8.3+0.71)*0.22, th=0.80-0.62*c;
  return smoothstep(th-0.05,th+0.13,n)*smoothstep(0.0,0.08,c);
}
// Water threads of a fall: x across, y down it (metres). Long, fine strands that gather and part.
float strands(vec2 q){ float w=0.35*nz(vec2(q.x*0.6,q.y*0.5)); return nz(vec2(q.x*2.6+w,q.y*0.32))*0.45+nz(vec2(q.x*7.5+w,q.y*0.7+0.4))*0.35+nz(vec2(q.x*17.0,q.y*1.6+0.8))*0.20; }
// Long ripple lines that lie along the current and wander across it, as on a thin sheet over smooth rock.
float lines(vec2 q, float t){ float w=1.5*nz(vec2(q.x*0.21,q.y*0.10-t*0.012))+0.55*nz(vec2(q.x*0.5+0.3,q.y*0.27-t*0.03));
  return sin((q.x+w)*21.0)*0.5*nz(vec2(q.x*0.4+0.1,q.y*0.16-t*0.02))+sin((q.x*0.8+w*1.4+q.y*0.13)*37.0+1.3)*0.28*nz(vec2(q.x*0.7,q.y*0.22-t*0.05+0.6)); }
void main(){
  vec2 fv=vF.xy; float spd=length(fv), dep=max(vF.z,0.0), body=smoothstep(0.003,0.016,dep); if(body<=0.0) discard;
  vec3 Ng=normalize(vN); if(Ng.y<0.0) Ng=-Ng; float steep=smoothstep(0.10,0.45,1.0-Ng.y), turb=clamp(vW.y,0.0,1.0), dist=length(uCam-vP);
  vec2 dir=spd>1e-3?fv/spd:vec2(1.0,0.0), per=vec2(-dir.y,dir.x);
  // Everything on the water rides with the current: two copies, each dragged along for a moment and started again, faded into each other.
  float T=1.3, ph0=fract(uTime/T), ph1=fract(uTime/T+0.5), w0=1.0-abs(2.0*ph0-1.0); vec2 o0=fv*(ph0-0.5)*T, o1=fv*(ph1-0.5)*T;
  vec4 a=mix(texture(tWaveA,(vP.xz-o1)/(uPatch.x*0.5)+0.31),texture(tWaveA,(vP.xz-o0)/(uPatch.x*0.5)),w0);
  vec4 b=mix(texture(tWaveB,(vP.zx-o1.yx)/(uPatch.y*0.42)+0.77),texture(tWaveB,(vP.zx-o0.yx)/(uPatch.y*0.42)+0.37),w0);
  float shal=smoothstep(0.0,0.10,dep), calm=1.0/(1.0+0.75*uRipple), kA=uChop*calm*shal*(0.22+0.55*min(spd,1.6)+0.5*turb), kB=uChop*calm*shal*(0.30+0.8*min(spd,1.6)+1.5*turb);
  vec2 sl=a.xy*kA+b.yx*kB, va=max(vec2(0.0),a.zw-a.xy*a.xy)*kA*kA+max(vec2(0.0),b.wz-b.yx*b.yx)*kB*kB+vec2(6e-5);
  // ripple lines (stream coordinates: metres across, metres down)
  vec2 q=vec2(vW.z,vW.w); float far=1.0/(1.0+dist*dist*0.0025);
  if(uRipple>0.0){ float e=0.012, l0=lines(q,uTime); vec2 g=vec2(lines(q+vec2(e,0.0),uTime)-l0,lines(q+vec2(0.0,e),uTime)-l0)/e*0.021*uRipple*shal*(1.0-0.6*turb);
    sl+=(per*g.x+dir*g.y)*far; va+=vec2(dot(g,g)*0.5*(1.0-far)); }
  // fast shallow water stands in short waves across the current
  { float fr=spd/sqrt(9.81*max(dep,0.01)), k=smoothstep(0.55,1.1,fr)*(1.0-smoothstep(1.8,3.0,fr))*shal*(1.0-steep), n=nz(q*0.9+0.2); sl+=dir*cos(vW.w*(26.0+14.0*n)+n*11.0)*0.10*k*smoothstep(0.3,0.7,nz(q*1.7)); }
  // threads of water down a fall
  vec2 f0=vec2(q.x,q.y-spd*(ph0-0.5)*T), f1=vec2(q.x+0.37,q.y-spd*(ph1-0.5)*T); float st=mix(strands(f1),strands(f0),w0), fast=max(steep,smoothstep(0.7,1.5,spd));
  { float e=0.01, s2=mix(strands(f1+vec2(e,0.0)),strands(f0+vec2(e,0.0)),w0); sl+=per*clamp((s2-st)/e*0.05,-0.6,0.6)*fast; }
  float u1=hh(gl_FragCoord.xy+uSeed*13.7), u2=hh(gl_FragCoord.yx+uSeed*41.1+9.0);
  sl+=sqrt(va)*sqrt(-2.0*log(max(1e-3,u1)))*vec2(cos(6.2832*u2),sin(6.2832*u2));
  vec3 V=normalize(uCam-vP), N=normalize(Ng+vec3(-sl.x,0.0,-sl.y)); float nv=dot(N,V); if(nv<0.03){ N=normalize(N+V*(0.04-nv)); nv=max(0.03,dot(N,V)); }
  float F=0.02+0.98*pow(1.0-nv,5.0); vec3 R=reflect(-V,N); if(Ng.y>0.8) R.y=abs(R.y)+0.002;
  // what the ray meets in the picture, else the sky
  // (a ray that leaves the picture low across the stream meets the planted banks, not the sky)
  vec3 open=sky(R), bank=(uSkyLow*0.5+uSkyTop*0.3+uSiteK*0.16)*vec3(0.085,0.105,0.045), refl=open; float low=1.0-smoothstep(0.25,0.75,R.y/max(0.2,abs(dot(normalize(R.xz+1e-5),per))+0.12));
  { float t=0.05, t0=0.0, hit=0.0, out_=0.0; vec2 hs=vec2(0.0);
    for(int k=0;k<34;k++){ vec4 c=uVP*vec4(vP+N*0.01+R*t,1.0); if(c.w<0.05){ out_=1.0; break; } vec2 s=c.xy/c.w*0.5+0.5; vec2 m2=smoothstep(vec2(0.0),vec2(0.12),s)*smoothstep(vec2(0.0),vec2(0.12),1.0-s); out_=1.0-m2.x*m2.y; if(s.x<0.0||s.y<0.0||s.x>1.0||s.y>1.0) break;
      float sw=texture(tPos,s).w; if(c.w>sw+0.02&&c.w<sw+0.25+t*0.35){ hit=1.0; hs=s; break; } t0=t; t=t*1.19+0.03; }
    if(hit>0.5) for(int k=0;k<5;k++){ float tm=0.5*(t0+t); vec4 c=uVP*vec4(vP+N*0.01+R*tm,1.0); vec2 s=c.xy/c.w*0.5+0.5; if(c.w>texture(tPos,s).w+0.02){ t=tm; hs=s; } else t0=tm; }
    refl=mix(open,bank,out_*low); vec2 ee=smoothstep(vec2(0.0),vec2(0.05),hs)*smoothstep(vec2(0.0),vec2(0.05),1.0-hs); refl=mix(refl,texture(tScene,hs).rgb,hit*ee.x*ee.y); }
  // the bed through the waves
  float myW=(uVP*vec4(vP,1.0)).w; vec2 uvs=gl_FragCoord.xy/vec2(textureSize(tPos,0)); vec4 pb=texelFetch(tPos,ivec2(gl_FragCoord.xy),0), pr=pb; vec2 rs=uvs; vec3 X=refract(-V,N,0.75);
  { vec4 cr=uVP*vec4(vP+X*min(length(pb.xyz-vP),dep*2.5+0.02),1.0); vec2 s=cr.xy/cr.w*0.5+0.5; vec4 p2=texture(tPos,s); if(s.x>0.0&&s.y>0.0&&s.x<1.0&&s.y<1.0&&p2.w>myW-0.01&&p2.w<9000.0){ rs=s; pr=p2; } }
  float hb=clamp(vP.y-pr.y,0.0,dep*1.5+0.03), L=min(length(pr.xyz-vP),dep*3.0+0.05), sv=uDay>0.5?sunVis(vP+vec3(0.0,0.03,0.0),vec3(0.0,1.0,0.0)):1.0;
  vec3 amb=(uSkyLow*2.2+uSkyTop)*0.55, bed=texture(tScene,rs).rgb;
  float sunK=smoothstep(0.3,1.2,dot(uSiteK,vec3(0.3,0.55,0.15)))*sv;
  bed*=1.0+uCaustic*sunK*(caus(pr.xz-fv*0.12*sin(uTime*0.7),uTime)*1.9-0.24)*0.6*smoothstep(0.015,0.07,hb)*(1.0-0.7*turb);
  vec3 under=bed*exp(-uAbsorb*(L+hb)*2.2)+(amb+uSiteK*0.45*(0.25+0.75*sv))*uScat*(1.0-exp(-2.0*L));
  // air under broken water: milky, never glowing
  float airy=clamp(turb*0.55*shal+vW.x*0.35,0.0,0.6)*(0.55+0.45*nz(q*0.8-vec2(0.0,uTime*0.2))); under=mix(under,(amb*0.45+uSiteK*0.20*sv)*vec3(0.70,0.80,0.78),airy*0.55);
  // white water: froth on the flat, threads on the falls
  float cov=clamp(vW.x*uWhite,0.0,1.0); vec2 p0=vP.xz-o0, p1=vP.xz-o1+vec2(3.7,1.9);
  float fl=mix(froth(p1,cov*0.95),froth(p0,cov*0.95),w0), fa=smoothstep(0.66-0.42*cov,0.86-0.34*cov,st)*smoothstep(0.02,0.25,cov), foam=clamp(mix(fl,fa,fast)*uWhite,0.0,1.0);
  float lit=0.35+0.65*max(0.0,dot(normalize(mix(Ng,N,0.6)),uSunL)), grain=0.70+0.30*mix(nz(p1*6.7),nz(p0*6.7),w0);
  vec3 white=(amb*0.42+uSiteK*0.42*lit*sv)*grain;
  vec3 c=mix(under*(1.0-F)+min(refl,vec3(24.0))*F*uReflect,white,foam*0.93); outC=vec4(c*body,body);
}`;
