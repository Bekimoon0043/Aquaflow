// Fountain water on the GPU, without stored simulation state.
//
// Every particle works out for itself when it left its nozzle, reads how open the nozzle was and
// where it pointed AT THAT MOMENT from the show-history texture, and solves its flight from there.
// So a swinging head draws loops, a closed jet falls away as a detached column, and any frame can
// be rendered on its own in any order.
//
// Four classes (tChunk.w):
//   0 stem   the coherent stream: fine streaks, one exposure long, that add up to a bright cord
//   1 drops  the sheath of loose drops round the stem, and the splash where they land
//   2 mist   spray torn off the stream: it stops in the air, hangs, swells and drifts
//   3 flame  burning gas of a flame effect (same history, its own flight and colour)
//
// uSmooth (look.jetLook): 0 natural, 1 clean water (one unbroken stream, ends at the top), 2 real water (tears at the top, rains back down).
//
// The launch speed law (v = sqrt(2 g H level), drag 0.35 1/s on the horizontal run) is the one of
// AquaFlow Studio's EasyScene, so water lands where the design says it lands.

import { GRAIN_GLSL, PLUME_GLSL } from "@af/engineering/waterGrain.js";
import { SUN } from "./siteShaders.js";

export const CHUNK = 64;           // particles per table entry
export const CHUNK_TEX_W = 256;
export const OUTLET_TEXELS = 7;

export const WATER_VERT = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D tChunk, tOutlet, tHist, tLamp;
uniform mat4 uVP; uniform vec3 uCam; uniform vec2 uRes;
uniform float uTime, uShutter, uHistRate, uMirror, uMH, uSub, uSubN, uMistGain, uWorkLight, uSmooth, uFat;
uniform int uHistW, uBase;
uniform vec3 uWind, uAmbient;
uniform vec3 uSunC;   // daylight: the sun's direct light (0 at night); its direction and shadow map come with SUN (uSunL, sunVis)
${SUN}
uniform vec4 uLens;   // depth of field: xy = the lens patch one sub-frame stands for (m × projection scale), z = 1 / focus distance (0 = off)
out vec3 vCol; out float vA; out vec2 vQ; out float vDist; out float vSoft; out float vSeed; flat out int vKind;
out vec3 vCord; out vec2 vLit;   // clean jets: light inside the stream; direction to the lamp across the ribbon and towards the eye
out vec3 vFlow;   // clean jets: half width (m), metres along the flow, rise 0..1; x = 0 for everything else
${PLUME_GLSL}

const float G = 9.81, DRAG = 0.35;
uvec4 pcg4(uvec4 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.w; v.y+=v.z*v.x; v.z+=v.x*v.y; v.w+=v.y*v.z; v^=v>>16u; v.x+=v.y*v.w; v.y+=v.z*v.x; v.z+=v.x*v.y; v.w+=v.y*v.z; return v; }
vec4 rnd(uvec4 s){ return vec4(pcg4(s)>>8u)/16777216.0; }
float h1(float n){ return fract(sin(n*91.3458)*47453.5453); }
float vn(float x, float s){ float i=floor(x), f=x-i; f=f*f*(3.0-2.0*f); return mix(h1(i+s*17.31),h1(i+1.0+s*17.31),f)*2.0-1.0; }
vec4 O(int row,int k){ return texelFetch(tOutlet, ivec2(k,row), 0); }

// Collision (engine._colMap): what stands on the site seen from straight above, per texel up to three solid intervals
// (tCol: hi, lo, hi, lo; tCol2: hi, lo; -6e4 = none; COL_PACK_FRAG). The last step of the water (pr to p) hits one it
// ends in or crosses, so a thin roof or cap is not jumped over, unless it started inside it in the same texel: leaving a
// body (the cover plate a floor jet stands in) is no hit, coming from the side into a post is.
uniform sampler2D tCol, tCol2; uniform mat4 uColVP; uniform float uColOn;
bool inSolid(float y, float py, float hi, float lo, bool same){ return hi>-1e4&&!(same&&py<=hi+0.01&&py>=lo-0.01)&&max(y,py)>=lo-0.01&&min(y,py)<=hi+0.01; }
vec2 colUV(vec3 p){ vec4 c=uColVP*vec4(p,1.0); return c.xy/c.w*0.5+0.5; }
// Is p itself inside something (no margin)? Water is armed when its nozzle is not, or once it has been in the open.
bool insideAt(vec3 p){
  vec2 uv=colUV(p); if(uv.x<0.0||uv.y<0.0||uv.x>1.0||uv.y>1.0) return false;
  vec4 h=textureLod(tCol,uv,0.0); vec2 g=textureLod(tCol2,uv,0.0).rg;
  return (h.x>-1e4&&p.y<=h.x&&p.y>=h.y)||(h.z>-1e4&&p.y<=h.z&&p.y>=h.w)||(g.x>-1e4&&p.y<=g.x&&p.y>=g.y);
}
bool solidAt(vec3 p, vec3 pr){
  vec2 uv=colUV(p);
  if(uv.x<0.0||uv.y<0.0||uv.x>1.0||uv.y>1.0) return false;
  vec4 h=textureLod(tCol,uv,0.0); if(h.x<-1e4) return false;
  vec2 n=vec2(textureSize(tCol,0)); bool same=all(equal(floor(uv*n),floor(colUV(pr)*n)));
  if(inSolid(p.y,pr.y,h.x,h.y,same)||inSolid(p.y,pr.y,h.z,h.w,same)) return true;
  vec2 g=textureLod(tCol2,uv,0.0).rg; return inSolid(p.y,pr.y,g.x,g.y,same);
}
// The first time a flight (EXPR, a point at flight time A) enters something solid, once it is armed: at once when its
// nozzle is in the open, else (a nozzle on a body starts inside it) after it has been in the open once; the water lands there: tLand becomes that time, and hitUp says
// it struck from below (it drips down from there). Steps of a 10th of the flight, only as far as the water has flown
// (age), then 4 halvings. Only for jets with a model within reach (engine._emitters, row texel 6 w).
#define COLLIDE(EXPR) if(uColOn>0.5&&O(row,6).w>0.5){ float dtc=tLand/10.0, A=0.0; bool armed=!insideAt(org); vec3 pr=org; for(int kc=1;kc<=10;kc++){ A=dtc*float(kc); if(A>age+dtc) break; vec3 pk=EXPR; bool sk=solidAt(pk,pr); if(sk&&armed){ float a0=A-dtc, a1=A; A=a0; vec3 pa=EXPR; for(int b=0;b<4;b++){ A=0.5*(a0+a1); vec3 pm=EXPR; if(solidAt(pm,pa)) a1=A; else { a0=A; pa=pm; } } if(a1<tLand){ tLand=a1; A=a1; vec3 ph=EXPR; hitUp=ph.y>pa.y; } break; } if(!armed&&!insideAt(pk)) armed=true; pr=pk; } }

vec4 histAt(int jet, float tau, bool hard){
  float x = max(0.0,tau)*uHistRate; float f = floor(x); float u = x-f; int k=int(f);
  vec4 a=texelFetch(tHist,ivec2(k%uHistW,jet),0), b=texelFetch(tHist,ivec2((k+1)%uHistW,jet),0);
  vec4 r=mix(a,b,u);
  // Opening and closing are sharp at the nozzle: never an in-between, slow piece of water.
  if((a.x<0.01)!=(b.x<0.01)) r.x = u<0.5?a.x:b.x;
  return tau<0.0?vec4(0.0):r;
}
// Direction of the water that left the nozzle in pose st (swing nozzles), or the outlet's own.
vec3 aimOf(vec4 st, vec4 o1, vec4 o3, bool swing){
  if(!swing){ float s=sin(o1.x); return vec3(s*cos(o1.y),cos(o1.x),s*sin(o1.y)); }
  float a=radians(st.y), b=radians(st.z), cr=cos(o1.w), sr=sin(o1.w);
  vec3 d=normalize(vec3(sin(a)*cr-sin(b)*sr, cos(a)*cos(b), sin(a)*sr+sin(b)*cr));
  if(o3.z>0.0&&o3.y>1.5){
    vec3 U=vec3(-d.z,0.0,d.x); float l=length(U); U=l<1e-5?vec3(1,0,0):U/l; vec3 V=cross(d,U);
    float an=radians(st.w)+6.28318*o3.x/o3.y; d=cos(o3.z)*d+sin(o3.z)*(cos(an)*U+sin(an)*V);
  }
  return d;
}
// Real water: up as it was thrown, down through the air. Drops are held back by it and reach a steady speed vt.
float lnCosh(float x){ return x+log(1.0+exp(-2.0*x))-0.693147; }
float fallTime(float h, float vt){ float a=G*h/(vt*vt); return vt/G*(a+log(1.0+sqrt(max(0.0,1.0-exp(-2.0*a))))); }
vec3 flyReal(float a, vec3 org, vec3 dd, float vv, float vt){
  float vy=vv*dd.y, top=max(0.0,vy/G), f=max(0.0,a-top), up=min(a,top);
  return org+vec3(dd.x,0.0,dd.z)*vv*((1.0-exp(-DRAG*a))/DRAG)+vec3(0.0,vy*up-0.5*G*up*up-vt*vt/G*lnCosh(G*f/vt),0.0)+uWind*0.35*f*f/(1.0+f);
}
void die(){ gl_Position=vec4(2.0,2.0,2.0,1.0); vCol=vec3(0.0); vA=0.0; vQ=vec2(0.0); vDist=0.0; vSoft=0.0; vSeed=0.0; vKind=0; vFlow=vec3(0.0); vCord=vec3(0.0); vLit=vec2(0.0); }

void main(){
  int iid=gl_InstanceID+uBase, cid=iid/${CHUNK}, sub=iid%${CHUNK};
  vec4 ch=texelFetch(tChunk, ivec2(cid%${CHUNK_TEX_W},cid/${CHUNK_TEX_W}),0);
  int row=int(ch.x), k=int(ch.y)+sub, kind=int(ch.w); float n=ch.z;
  vKind=kind;
  vec4 o0=O(row,0), o1=O(row,1), o2=O(row,2), o3=O(row,3), o4=O(row,4), o5=O(row,5); float wl=O(row,6).x;   // the water it falls back into
  bool hideFall=O(row,6).y>0.5;   // "Falling water: Hide": the water vanishes just past its apex
  // o0 origin xyz, jet row | o1 theta, phi, spread, rotation | o2 H, lamp row, stem radius, flags
  // o3 outlet k, outlets n, splay, head length | o4 gain, foam, mist share, swing | o5 near lamps
  int jet=int(o0.w); float H=o2.x; bool swing=o4.w>0.5; bool foam=o4.y>0.5; bool sheet=o2.w>0.5&&o2.w<1.5; bool fog=o2.w>1.5&&o2.w<2.5; bool blast=o2.w>2.5;
  // Seeds belong to the jet and its outlet, never to the table row: rows move when other jets start.
  int who=jet*64+int(o3.x);
  bool real=uSmooth>1.5&&!foam&&kind<=1;
  uint uid=uint(k)*uint(uSubN)+uint(uSub);
  vec4 r0=rnd(uvec4(uid,uint(who),uint(kind),7u));
  float vmax=sqrt(2.0*G*H), tNom=vmax/G;
  float T = kind==0 ? 2.0*tNom+0.12 : kind==1 ? 2.0*tNom+0.5 : kind==2 ? (fog?7.0:min(5.0,1.5+0.16*H)) : 0.9+0.12*H;
  float vt0=8.0+0.10*H; if(real) T=tNom+fallTime(H+max(0.0,o0.y-wl),0.8*vt0)+(kind==1?0.45:0.05);
  // Water play outlets stand up on their equipment and may aim down: their water flies until it has fallen to the ground.
  if(O(row,6).z>0.5) T=max(T, tNom+sqrt(2.0*(H+max(0.0,o0.y-wl))/G)*1.15+(kind==1?0.5:0.15));
  float total=n*uSubN, u=(float(uid)+r0.x)/total;
  float cyc=uTime/T+u, life=fract(cyc)*T;
  uvec4 sd=uvec4(uid,uint(who),uint(kind)+11u,uint(int(floor(cyc))+100));
  vec4 r1=rnd(sd), r2=rnd(sd+uvec4(0u,0u,97u,0u));
  vec3 g=vec3(sqrt(-2.0*log(max(1e-5,r1.x)))*vec2(cos(6.2832*r1.y),sin(6.2832*r1.y)), r1.z*2.0-1.0);
  g.xy=clamp(g.xy,-2.6,2.6);

  // ── when did it leave, and how was the nozzle then? ──
  float det = kind==2 ? (fog?0.02:tNom*(0.55+0.95*r1.w)) : 0.0;   // mist tears off late in the rise
  float tau=uTime-life-det;
  vec4 st=histAt(jet,tau,true); float L=st.x;
  if(L<0.01){ die(); return; }

  // ── direction at launch ──
  vec3 d=aimOf(st,o1,o3,swing), org=o0.xyz; if(swing) org+=d*o3.w;

  float v0=sqrt(2.0*G*H*L)*(uSmooth>0.5&&uSmooth<1.5?1.0:1.0+0.012*vn(tau*9.0,o0.w));
  float vy=v0*d.y, y0=org.y-wl;
  float tLand=(vy+sqrt(max(0.0,vy*vy+2.0*G*max(0.0,y0))))/G, tTop=max(0.0,vy/G);
  float spread=o1.z;

  // Break-up: neighbours that left together wander together (ropes and clumps), and on top of it
  // every drop goes its own way more and more.
  vec3 rope=vec3(vn(tau*13.0,float(who%997)+1.0)+0.5*vn(tau*31.0,float(who%997)+2.0),0.0,vn(tau*13.0,float(who%997)+3.0)+0.5*vn(tau*31.0,float(who%997)+4.0));

  vec4 flow=vec4(0.0); vFlow=vec3(0.0); vCord=vec3(0.0); vLit=vec2(0.0); vec3 toLamp=vec3(0.0,-1.0,0.0);
  vec3 p,q; float br=0.0, fade=1.0, wid, opt; vec3 vel; float landed=0.0; bool hitUp=false;
  #define FLY(A,DD,VV) (org+vec3((DD).x,0.0,(DD).z)*(VV)*((1.0-exp(-DRAG*(A)))/DRAG)+vec3(0.0,(VV)*(DD).y*(A)-0.5*G*(A)*(A),0.0))
  if(kind==0&&uSmooth>0.5&&uSmooth<1.5&&!foam){
    // Smooth streams: every piece joins the water that left just before it to the water that left just after, so
    // the pieces make one unbroken stream that follows the nozzle's swing. It thins out over the last tenth of the
    // height and ends at the top: nothing falls back.
    float age=life, back=2.5*T/n, age2=max(0.0,age-back), vv=v0; vec3 dd=d; COLLIDE(FLY(A,dd,vv))   // a stream that hits something ends there
    br=clamp(age/max(0.15,tLand),0.0,1.0);
    if(age>=tLand){ die(); return; }
    if(hideFall||d.y>0.96){ float x=clamp((age/max(0.02,tTop)-0.65)/0.35,0.0,1.0); fade=1.0-x*x*(3.0-2.0*x); if(fade<0.004){ die(); return; } }
    p=FLY(age,d,v0);
    vec4 s2=histAt(jet,uTime-age2,true);
    if(s2.x<0.01) q=FLY(age2,d,v0);
    else { vec3 d2=aimOf(s2,o1,o3,swing); float v2=sqrt(2.0*G*H*s2.x); org=o0.xyz; if(swing) org+=d2*o3.w; q=FLY(age2,d2,v2); }
    // Power rising: the older, weaker water hangs below the new water above it and would hook down from the top. Left out.
    if((hideFall||d.y>0.96)&&age>back){ fade*=smoothstep(0.0,1.5,(p.y-q.y)/back); if(fade<0.004){ die(); return; } }
    float W0=2.0*o2.z*0.9, rise=clamp(age/max(0.02,tTop),0.0,1.0); wid=uFat*W0*(1.0+(plumeWidth(rise)-1.0)*min(1.0,2.0*L));   // weak water opens into a smaller plume
    // The front of a rising jet ends as raggedly as a full one: there the stream stops climbing (in a steady jet this is rise itself).
    float tip=(hideFall||d.y>0.96)&&age>back?max(rise,1.0-clamp((p.y-q.y)/back/max(0.1,vy),0.0,1.0)):rise;
    flow=vec4(1.0,tau*17.0+float(who%997)*13.7,(uTime-age2)*17.0+float(who%997)*13.7,tip);
    opt=0.46*plumeLight(rise); if(blast) opt*=1.4;
  } else if(real){
    // Real water: a dense jet that roughens, opens and tears into clumps on the way up. Its drops tire at different heights,
    // so the top is ragged, and they come down again as fine rain round the jet.
    float age=life, vt=vt0*mix(0.8,1.25,r2.z), tire=(kind==0?0.075:0.15)*r2.w*r2.w, vv=v0*(1.0-tire);
    br=clamp(age/max(0.15,tLand),0.0,1.0);
    float grow=kind==0?0.10+0.60*pow(br,1.6):0.25+1.4*pow(br,1.35);
    vec3 dd=d+spread*grow*vec3(g.x,0.0,g.y)+spread*0.45*br*rope;
    vy=vv*dd.y; tTop=max(0.0,vy/G); tLand=tTop+fallTime(max(0.0,vy*vy/(2.0*G)+y0),vt);
    COLLIDE(flyReal(A,org,dd,vv,vt))
    float rise=clamp(age/max(0.02,tTop),0.0,1.0), fall=max(0.0,age-tTop);
    float body=o2.z*uFat*(kind==0?0.45:0.8)*(1.0+(plumeWidth(rise)-1.0)*0.42*min(1.0,2.0*L)+0.8*fall);
    vec3 off=vec3(g.x,0.0,g.y)*body; float back=max(uShutter,kind==0?0.020+0.035*smoothstep(0.5,1.0,rise)+0.035*smoothstep(0.0,0.5,fall):0.008);
    float W0=2.0*o2.z*uFat*0.6, W=2.0*(body*1.3+spread*grow*v0*min(age,tLand)*0.8);
    float down=smoothstep(0.0,0.5,fall), torn=smoothstep(0.25,1.0,rise);
    // The jet is made of short strands; torn water is a soft patch of spray too fine to see drop by drop.
    wid=kind==0?(0.014+0.0010*H)*(1.0+(2.0*torn+2.2*down)*(0.4+1.2*r2.y))+0.03*min(fall,1.5):0.005+0.004*r2.w*r2.w;
    if(kind==0) wid=max(wid,W*mix(0.05,0.16,max(torn,down))*(0.6+0.8*r2.y));   // a wide plume is made of wider patches, not of loose dots
    if(age<tLand){
      p=flyReal(age,org,dd,vv,vt)+off; q=flyReal(max(0.0,age-back),org,dd,vv,vt)+off;
      if(r2.x>0.62) fade*=1.0-smoothstep(0.1,0.9,fall);   // a part becomes spray too fine to see
      fade*=1.0-0.45*down;
      if(hideFall){ float x=clamp(fall/(0.35*(0.6+0.8*r2.y)),0.0,1.0); fade*=1.0-x*x*(3.0-2.0*x); if(fade<0.004){ die(); return; } }
    } else {
      float s=age-tLand; if(kind==0||s>(hitUp?0.9:0.42)||hideFall){ die(); return; }
      vec3 at=flyReal(tLand,org,dd,vv,vt)+off; float an=6.2832*r2.y, rr=0.25+0.9*r2.z, up=hitUp?-0.3-0.6*r2.w:1.0+1.8*r2.w, s2=max(0.0,s-back);
      if(hitUp) rr*=0.35;   // struck from below: it runs along the underside a little and drips down
      p=at+vec3(cos(an)*rr*s,(hitUp?up*s-0.5*G*s*s:max(0.0,up*s-0.5*G*s*s)),sin(an)*rr*s); q=at+vec3(cos(an)*rr*s2,(hitUp?up*s2-0.5*G*s2*s2:max(0.0,up*s2-0.5*G*s2*s2)),sin(an)*rr*s2);
      fade=0.5*(1.0-s/0.42); landed=1.0; br=1.0;
    }
    // Clumps travel with the water; each side of the jet has its own.
    float side=floor((r1.y+0.08*r2.y)*3.0), clump=1.0+smoothstep(0.05,0.6,br+0.3*rise)*(0.55*vn(tau*11.0,float(who%997)+side*3.0)+0.45*vn(tau*27.0,float(who%997)+side*7.0+1.0));
    opt=(kind==0?2.3*pow(W0/W,0.60):0.07*pow(W0/W,0.25))*T*W/(n*back*wid)*clump;
    if(kind==1) opt*=0.7+0.9*r2.y*r2.y;
    if(blast) opt*=1.5;
    vCord.x=down; vFlow=vec3(0.0,1.0,kind==0?max(torn,down):0.0);
  } else if(kind<=1){
    float age=life; br=clamp(age/max(0.15,tLand),0.0,1.0);
    float grow = kind==0 ? 0.08+0.50*pow(br,1.7) : 0.25+1.5*pow(br,1.35);
    vec3 dd=d+spread*grow*vec3(g.x,0.0,g.y)+spread*0.35*br*rope;
    float vv=v0*(1.0+(kind==0?0.010:0.045)*g.z*(0.3+br));
    // A bubbler is a solid pointed cone: water that climbs less high stands further out.
    if(foam){ float hk=1.0-0.88*pow(r1.z,1.6); vv=v0*sqrt(hk); dd=normalize(d+spread*(0.12+0.95*(1.0-hk))*vec3(g.x,0.0,g.y)); tLand=1.0; }
    vy=vv*dd.y;
    tLand=(vy+sqrt(max(0.0,vy*vy+2.0*G*max(0.0,y0))))/G; tTop=max(0.0,vy/G);
    COLLIDE(FLY(A,dd,vv))
    float jw=o2.z*(kind==0?0.45:0.9);
    vec3 off=vec3(g.x,0.0,g.y)*jw;
    float back=max(uShutter, kind==0?0.012:0.004);
    if(age<tLand){
      p=FLY(age,dd,vv)+off; q=FLY(max(0.0,age-back),dd,vv)+off;
      // A vertical jet's crown mostly turns to spray; only some of it falls back as drops.
      float vert=clamp((d.y-0.75)/0.2,0.0,1.0);
      if(!foam&&!blast&&r2.x>0.34) fade*=1.0-vert*clamp((age-tTop)/0.45,0.0,1.0);
      if(kind==1) fade*=1.0-0.35*vert*step(tTop,age);
      if(hideFall){ float x=clamp((age-tTop)/(0.35*(0.6+0.8*r2.z)),0.0,1.0); fade*=1.0-x*x*(3.0-2.0*x); if(fade<0.004){ die(); return; } }
    } else {
      float s=age-tLand; if(kind==0||s>(hitUp?0.9:0.42)||hideFall){ die(); return; }
      vec3 at=FLY(tLand,dd,vv)+off; float imp=min(1.4,(abs(vy-G*tLand))/9.0);
      float an=6.2832*r2.y, rr=(0.25+1.0*r2.z)*imp*(hitUp?0.35:1.0), up=hitUp?-0.3-0.6*r2.w:(1.1+2.0*r2.w)*imp;
      p=at+vec3(cos(an)*rr*s,(hitUp?up*s-0.5*G*s*s:max(0.0,up*s-0.5*G*s*s)),sin(an)*rr*s); float s2=max(0.0,s-back);
      q=at+vec3(cos(an)*rr*s2,(hitUp?up*s2-0.5*G*s2*s2:max(0.0,up*s2-0.5*G*s2*s2)),sin(an)*rr*s2);
      fade=0.55*(1.0-s/0.42); landed=1.0; br=1.0;
    }
    // Width of the whole stream here, and how much water the eye should find across it.
    float W=2.0*(o2.z*(kind==0?0.6:1.2)+spread*grow*v0*min(age,tLand)*0.8);
    float W0=2.0*o2.z*(kind==0?0.6:1.2);
    wid = kind==0 ? 0.010+0.0007*H : 0.003+0.005*r2.w*r2.w;
    if(foam) wid*=0.9;
    float target = kind==0 ? 3.8*pow(W0/W,0.50) : 0.16*pow(W0/W,0.25);
    if(foam) target=kind==0?3.4:0.10;
    if(blast) target*=1.7;
    opt = target*T*W/(n*back*wid);
    // Loose drops are not alike: a few big ones catch the light.
    if(kind==1) opt*=0.5+1.5*r2.y*r2.y;
  } else if(kind==2){
    float s=life; br=1.0; vec3 dd=d+spread*1.3*vec3(g.x,0.0,g.y)+spread*0.9*rope;
    // Spray only from water that got there: a jet stopped by a parasol tears off under it, and slowly.
    float age=det, vv=v0, tFree=tLand; COLLIDE(FLY(A,dd,vv))
    float a=min(det,tLand*0.93);
    if(hideFall) a=min(a,tTop*(0.8+0.2*r2.z));   // no spray tears off water that is no longer there
    p=FLY(a,dd,v0); vec3 v=vec3(dd.x*v0*exp(-DRAG*a),vy-G*a,dd.z*v0*exp(-DRAG*a));
    if(tLand<tFree){ v*=0.15; v.y=min(v.y,0.0); }
    float tr=fog?0.9:0.30+0.02*H, e=tr*(1.0-exp(-s/tr));
    p+=v*e+uWind*(s-e)*(fog?0.6:1.0)-vec3(0.0,(fog?-0.15:0.32)*s*(1.0-0.3*r2.w),0.0);
    float sw=0.06+0.014*H;   // rolling of the cloud
    p+=sw*sqrt(s)*vec3(vn(s*1.1+r2.x*9.0,r2.y*50.0),0.6*vn(s*1.3+r2.y*9.0,r2.z*50.0),vn(s*1.2+r2.z*9.0,r2.x*50.0));
    p.y=max(p.y,wl+0.05); q=p;
    wid=(0.08+0.009*H+spread*H*0.2)+(0.07+0.024*H)*sqrt(s); if(fog) wid=0.35+0.16*H*sqrt(s);
    float k2=s/T; fade=smoothstep(0.0,0.12,s)*pow(1.0-k2,1.6)*sqrt(L);
    // Same amount of water per second whatever the number of sprites.
    opt=uMistGain*o4.z*(0.45+1.1*r2.w)*(T/n)*(9.0+1.6*H)/(0.6+22.0*wid*wid)*(fog?2.4:1.0);
  } else {
    // flame: hot gas rises, accelerates, necks and tears into tongues
    float s=life, k2=s/T; float up=H*L*(1.0-pow(1.0-k2,1.7));
    float sway=0.16*H*k2; float tw=uTime*1.0;
    p=org+vec3(0.0,up,0.0)+vec3(g.x,0.0,g.y)*(0.05+0.07*H*(k2*(1.15-k2))*2.2)
      +sway*(vec3(vn(up*1.5-tw*4.0,o0.w),0.0,vn(up*1.5-tw*4.0,o0.w+5.0))+0.45*vec3(vn(up*4.5-tw*9.0+r2.x*0.8,o0.w+9.0),0.0,vn(up*4.5-tw*9.0+r2.x*0.8,o0.w+13.0)))+uWind*s*0.4;
    q=p; wid=(0.05+0.034*H)*(0.6+1.2*k2*(1.5-k2))*(0.5+1.0*r2.w);
    fade=smoothstep(0.0,0.06,k2)*pow(1.0-k2,1.3); opt=170.0*T/n;
    vec3 hot=mix(vec3(1.0,0.27,0.03),vec3(1.0,0.055,0.004),smoothstep(0.1,0.85,k2+0.25*(r2.x-0.5)));
    vCol=hot*mix(1.5,0.55,k2);
  }
  if(p.y<wl-0.02&&kind!=3){ die(); return; }

  // ── light ──
  if(kind!=3){
    vec4 lp=vec4(org.x,wl-0.25,org.z,1.0), lc=vec4(0.86,0.92,1.0,1.0)*uWorkLight;
    if(o2.y>=0.0){ lp=texelFetch(tLamp,ivec2(0,int(o2.y)),0); lc=texelFetch(tLamp,ivec2(1,int(o2.y)),0); }
    vec3 ld=p-lp.xyz; float dB=length(ld); float hotR=0.55+0.045*H;
    vec3 toCam=normalize(uCam-p);
    // Water scatters mostly forward: spray between the lamp and the camera is the brightest.
    float ct=dot(ld/max(dB,1e-3),-(-toCam)); float ph=mix(0.75,1.0,0.5+0.5*ct)+0.55*pow(max(0.0,ct),4.0);
    vec3 col;
    if(kind==2){
      float h=p.y-lp.y, r=length(ld.xz), cone=exp(-pow(r/(0.9+0.45*h),2.0));
      float beam=cone/(1.0+pow(h/(0.55*H+5.0),2.0));
      // The lamp's light also travels inside the stream and is set free where the spray tears off.
      float guide=0.9*exp(-2.0*H*L*clamp(det/max(0.05,tLand),0.0,1.0)/38.0)*exp(-life*0.35);
      col=lc.rgb*(1.6*exp(-dB/(1.5+0.06*H))+0.8*beam+guide+0.10/(1.0+0.02*dB*dB))*ph;
    } else if(flow.x>0.5){
      // Clean jets. The spray only shows the light that reaches it: the lamp's upward beam, weaker with distance, and gone
      // where a leaning jet leaves it. The clear cord carries light up inside and loses it on the way.
      float h=max(0.0,p.y-lp.y), r=length(ld.xz), cone=0.25+0.75*exp(-pow(r/(1.2+0.62*h),2.0)), reach=0.30*H+2.5;
      float up=2.0*H*L*clamp(life/max(0.05,tLand),0.0,1.0);
      col=lc.rgb*mix(vec3(1.0),vec3(1.08,1.02,0.90),clamp(dB/reach,0.0,1.0))*(3.6*cone/(1.0+pow(dB/reach,2.0))+1.6*exp(-dB/(1.6*hotR)))*ph;
      vCord=lc.rgb*mix(vec3(1.15,1.18,1.25),vec3(1.05,1.03,0.95),clamp(up/30.0,0.0,1.0))*(0.10+1.9*exp(-up/(9.0+0.30*H))+5.5*exp(-dB/hotR))*ph*o4.x;
      toLamp=-ld/max(dB,1e-3);
    } else if(real){
      // Water has no light of its own: it shows the lamp's upward beam, and on the way up what travels inside the stream.
      float h=max(0.0,p.y-lp.y), r=length(ld.xz), cone=0.2+0.8*exp(-pow(r/(1.2+0.62*h),2.0)), reach=0.35*H+3.0;
      float path=2.0*H*L*clamp(life/max(0.05,tLand),0.0,1.0), rising=1.0-vCord.x; vCord=vec3(0.0);
      col=lc.rgb*mix(vec3(1.06,1.07,1.10),vec3(1.0),clamp(dB/reach,0.0,1.0))*(1.5*cone/(1.0+pow(dB/reach,2.0))+0.9*exp(-dB/(1.5*hotR))+rising*(1.0-landed)*(0.12+0.9*exp(-path/(12.0+0.5*H))))*ph;
    } else {
      // Light enters the stream at the nozzle, runs up inside it and leaks out where it breaks.
      float path=landed>0.5?2.0*H*L:2.0*H*L*clamp(life/max(0.05,tLand),0.0,1.0);
      float guide=1.7*(0.28+0.72*exp(-path/38.0))*(1.0-0.35*br);
      col=lc.rgb*(guide*(landed>0.5?0.35:1.0)+4.2*exp(-dB/hotR))*ph;
    }
    // Light from the neighbours' lamps.
    for(int i=0;i<4;i++){ float ix=o5[i]; if(ix<0.0) continue; vec4 q0=texelFetch(tLamp,ivec2(0,int(ix)),0), q1=texelFetch(tLamp,ivec2(1,int(ix)),0);
      vec3 e=p-q0.xyz; float d2=dot(e,e); col+=q1.rgb*0.32/(1.0+0.55*d2)*(0.4+0.6*max(0.0,e.y/sqrt(d2+1e-4))); }
    // Daylight: the sun lights the water where nothing shades it. Drops send most of it on forward (spray between the sun and
    // the eye glows white), some sideways; a few drops flash it back like a mirror, and fine spray opposite the sun shows a
    // faint rainbow (42° from the point opposite the sun).
    if(uSunC.r+uSunC.g+uSunC.b>0.0){
      float vis=sunVis(p,uSunL), fwd=max(0.0,dot(-uSunL,toCam)), anti=dot(toCam,uSunL);
      vec3 sun=uSunC*vis;
      float lobe=kind==2?0.05+0.55*pow(fwd,4.0)+0.12*pow(fwd,1.5):0.035+0.45*pow(fwd,6.0)+0.10*pow(fwd,1.5);
      float glint=kind==1?step(0.86,fract(r2.y*7.31+r2.x*3.17))*(0.18+0.5*pow(fract(uTime*3.0+r2.z),8.0)):0.0;
      float bow=kind!=0?exp(-pow((acos(clamp(anti,-1.0,1.0))-0.7330)/0.035,2.0)):0.0;
      vec3 rb=clamp(vec3(1.5)-abs(vec3(0.0,0.5,1.0)-(acos(clamp(anti,-1.0,1.0))-0.6981)/0.0698)*3.0,0.0,1.0);
      col+=sun*(lobe+glint)+uSunC*vis*bow*rb*(kind==2?0.30:0.08);
    }
    vCol=(col+uAmbient)*o4.x;
  }
  // ── onto the screen ──
  if(uMirror>0.5){ p.y=2.0*uMH-p.y; q.y=2.0*uMH-q.y; }
  vec4 c0=uVP*vec4(p,1.0), c1=uVP*vec4(q,1.0);
  if(c0.w<0.15||c1.w<0.15){ die(); return; }
  // Depth of field: every drop looks through its own point of this sub-frame's lens patch, so a blurred jet is a soft band, not a fan of copies.
  if(uLens.z>0.0){ vec4 rl=rnd(sd+uvec4(0u,0u,41u,0u)); vec2 lj=uLens.xy*sqrt(rl.x)*vec2(cos(rl.y*6.2832),sin(rl.y*6.2832)); c0.xy+=lj*(c0.w*uLens.z-1.0); c1.xy+=lj*(c1.w*uLens.z-1.0); }
  vec2 cor=position.xy; float pxm=uRes.y*0.5/c0.w*length(vec3(uVP[0][1],uVP[1][1],uVP[2][1]));
  if(real) fade*=smoothstep(1.5,9.0,c0.w)*(1.0-0.95*smoothstep(0.014,0.045,wid*pxm/uRes.y));   // drops right at the camera are out of its focus
  float wpx=wid*pxm; float mn=kind<=1?1.15:1.5, e=1.0;
  if(wpx<mn){ e=kind<=1?wpx/mn:(wpx*wpx)/(mn*mn); wpx=mn; }
  vec2 s0=c0.xy/c0.w*uRes*0.5, s1=c1.xy/c1.w*uRes*0.5, dir=s0-s1; float len=length(dir); dir=len>1e-3?dir/len:vec2(0.0,1.0);
  vec2 nr=vec2(-dir.y,dir.x); vec4 c; vec2 off;
  if(kind<=1){ c=cor.y>0.0?c0:c1; off=nr*cor.x*wpx*0.5*1.6+dir*cor.y*(flow.x>0.5?min(wpx*0.5,len*0.5+1.0):wpx*0.5); }
  else { c=c0; float an=r2.z*6.2832+life*0.25*(r2.x-0.5); if(kind==3) an*=0.12; off=mat2(cos(an),sin(an),-sin(an),cos(an))*cor*wpx; if(kind==3) off.y*=1.5; }
  if(flow.x>0.5) vFlow=vec3(wpx/max(pxm,1e-3)*0.8,cor.y>0.0?flow.y:flow.z,flow.w);
  if(flow.x>0.5){ // the ribbon's +x side in the world, from the same step on the screen
    vec3 fl=normalize(p-q+vec3(0.0,1e-4,0.0)), eye=normalize(uCam-p), sd3=cross(fl,eye); float sl=length(sd3); sd3=sl>1e-3?sd3/sl:vec3(1.0,0.0,0.0);
    vec4 cs=uVP*vec4(p+sd3*0.05,1.0); if(dot(cs.xy/cs.w*uRes-c0.xy/c0.w*uRes,nr)<0.0) sd3=-sd3;
    vLit=vec2(dot(toLamp,sd3),dot(toLamp,normalize(cross(sd3,fl))*sign(dot(cross(sd3,fl),eye)+1e-5)));
  }
  c.xy+=off*2.0/uRes*c.w; gl_Position=c;
  vQ=cor; vA=opt*fade*e; vDist=c.w; vSoft=kind>=2?max(0.05,wid*0.7):0.03; vSeed=r2.x;
}`;

export const WATER_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
uniform sampler2D tPos, tNoise; uniform float uTime;
in vec3 vCol; in float vA; in vec2 vQ; in float vDist; in float vSoft; in float vSeed; flat in int vKind; in vec3 vFlow; in vec3 vCord; in vec2 vLit;
out vec4 outC;
${GRAIN_GLSL}
void main(){
  float k;
  vec3 lit=vCol;
  if(vFlow.x>0.0){
    vec3 w=waterParts(vQ.x,vFlow.x,vFlow.y,vFlow.z); float d=w.x+w.y; if(d<1e-4) discard;
    lit=waterLit(vCol,vCord,w,vQ.x,vLit)/d; k=d*(1.0-smoothstep(0.55,1.0,abs(vQ.y)));
  }
  else if(vFlow.y>0.5){   // real water: strands with soft ends, torn into uneven spray higher up
    k=exp(-vQ.x*vQ.x*2.6)*exp(-vQ.y*vQ.y*2.6); k=max(0.0,k-0.075)*1.08*(1.0-smoothstep(0.8,1.0,abs(vQ.y)));
    k*=mix(1.0,0.25+1.5*smoothstep(0.25,0.8,texture(tNoise,vQ*vec2(0.10,0.07)+vec2(vSeed*7.3,vSeed*3.1)).r),vFlow.z);
  }
  else if(vKind<=1){ k=exp(-vQ.x*vQ.x*2.6)*(1.0-smoothstep(0.75,1.0,abs(vQ.y))*0.8); }
  else {
    float r2=dot(vQ,vQ); if(r2>1.0) discard;
    float nz=texture(tNoise,vQ*0.17+vec2(vSeed*7.3,vSeed*3.1)).r;
    k=max(0.0,exp(-r2*3.2)-0.04);
    k*=vKind==2?0.35+0.9*smoothstep(0.15,0.85,nz+0.15*(1.0-r2)):smoothstep(0.35,0.75,nz+0.25*(1.0-r2))*1.5;
  }
  float sd=texelFetch(tPos,ivec2(gl_FragCoord.xy),0).w;
  k*=clamp((sd-vDist)/vSoft+(vKind<=1?1.0:0.0),0.0,1.0);
  float a=vA*k; if(a<1e-5) discard;
  // White water scatters light and hides what is behind it.
  outC=vec4(lit*min(a,24.0), vKind==3?0.0:min(0.92,a*(vKind==2?0.75:vFlow.x<=0.0&&vFlow.y>0.5?0.85:0.55)));
}`;
