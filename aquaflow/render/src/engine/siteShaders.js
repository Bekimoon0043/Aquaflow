// Site, lamps, pool surface and film shaders. World space, linear light, metres.

export const FULL_VERT = /* glsl */ `precision highp float; out vec2 vUv; void main(){ vUv=position.xy*0.5+0.5; gl_Position=vec4(position.xy,0.0,1.0); }`;

/** Models and ground → position + distance, normal + roughness, albedo + kind, emission. */
export const GEO_VERT = /* glsl */ `
precision highp float;
uniform mat4 uVP; uniform float uMirror; uniform mat3 uUvM;
out vec3 vP, vN; out vec2 vT; out float vW; out vec3 vC;
#ifdef VCOL
#endif
void main(){
  mat4 m=modelMatrix;
  #ifdef USE_INSTANCING
  m=m*instanceMatrix;
  #endif
  vec4 w=m*vec4(position,1.0); vP=w.xyz; vN=mat3(m)*normal; vT=(uUvM*vec3(uv,1.0)).xy;
  #ifdef VCOL
  vC=color.rgb;
  #else
  vC=vec3(1.0);
  #endif
  if(uMirror>0.5) w.y=-w.y;
  gl_Position=uVP*w; vW=gl_Position.w;
}`;
export const GEO_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
uniform vec3 uColor, uEmis, uCam; uniform float uRough, uMirror, uKind, uHasMap, uHasEm, uHasN, uNScale, uCut;
uniform sampler2D map, emap, nmap, tNoise;
in vec3 vP, vN; in vec2 vT; in float vW; in vec3 vC;
layout(location=0) out vec4 oP; layout(location=1) out vec4 oN; layout(location=2) out vec4 oA; layout(location=3) out vec4 oE;
float nz(vec2 p){ return texture(tNoise,p).r; }
void main(){
  if(uMirror>0.5&&vP.y<0.0) discard;
  vec3 N=normalize(vN); vec3 cam=uCam; if(uMirror>0.5) cam.y=-cam.y;
  if(dot(N,cam-vP)<0.0) N=-N;
  vec4 c=vec4(uColor*vC,1.0); float ro=uRough;
  if(uHasMap>0.5){ vec4 t=texture(map,vT); if(t.a<uCut) discard; c.rgb*=t.rgb; }
  if(uHasN>0.5){
    vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 u1=dFdx(vT),u2=dFdy(vT); vec3 a=cross(dp2,N),b=cross(N,dp1);
    vec3 T=a*u1.x+b*u2.x,B=a*u1.y+b*u2.y; float iv=inversesqrt(max(1e-12,max(dot(T,T),dot(B,B))));
    vec3 n=texture(nmap,vT).xyz*2.0-1.0; n.xy*=uNScale; N=normalize(mat3(T*iv,B*iv,N)*n);
  }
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
  vec3 e=uEmis; if(uHasEm>0.5) e*=texture(emap,vT).rgb;
  oP=vec4(vP,vW); oN=vec4(N,ro); oA=vec4(c.rgb,uKind); oE=vec4(e,1.0);
}`;

export const SKY = /* glsl */ `
uniform vec3 uSkyTop, uSkyLow; uniform float uStars;
float skn(vec2 p){ return texture(tNoise,p).r; }
vec3 sky(vec3 d){
  float h=max(d.y,0.0); vec3 c=mix(uSkyLow,uSkyTop,pow(h,0.45));
  vec2 q=d.xz/(d.y+0.22)*0.06; float cl=skn(q+vec2(0.01*uTime*0.02,0.0))*0.6+skn(q*2.7)*0.28+skn(q*6.1)*0.12;
  cl=smoothstep(0.46,0.80,cl); c+=uSkyLow*cl*1.1*smoothstep(0.0,0.25,d.y);
  if(uStars>0.0){ vec3 g=d*190.0; vec3 id=floor(g); float r=fract(sin(dot(id,vec3(12.9,78.2,37.7)))*43758.5); vec3 f=fract(g)-0.5;
    c+=uStars*step(0.9975,r)*exp(-dot(f,f)*30.0)*(1.0-cl)*smoothstep(0.05,0.4,d.y); }
  return c;
}`;

/** Base light: emission, night sky, site floodlight, ambient occlusion from the position buffer. */
export const BASE_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
in vec2 vUv; out vec4 outC;
uniform sampler2D tPos, tNor, tAlb, tEmi, tNoise; uniform mat4 uVP, uInvVP; uniform vec3 uCam, uSite, uSiteDir, uGround; uniform float uTime, uSeed, uAO, uEmisGain; uniform vec2 uRes;
${SKY}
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
  vec3 amb=mix(uGround,uSkyLow*2.2+uSkyTop,N.y*0.5+0.5);
  float fl=max(0.0,dot(N,uSiteDir))*0.85+0.28*(0.6+0.4*N.y);
  vec3 c=A.rgb*(amb+uSite*fl)*ao*ao+texture(tEmi,vUv).rgb*uEmisGain;
  outC=vec4(c,1.0);
}`;

/** One lamp or glowing jet: light on the site, and light scattered by the damp air round it. */
export const LIGHT_VERT = /* glsl */ `
precision highp float; precision highp sampler2D;
uniform sampler2D tLights; uniform mat4 uVP; uniform vec3 uCam, uRight, uUp; uniform float uMirror; uniform int uStride, uPhase;
flat out vec4 vA, vB, vC, vD;
void main(){
  int i=gl_InstanceID*uStride+uPhase; vA=texelFetch(tLights,ivec2(0,i),0); vB=texelFetch(tLights,ivec2(1,i),0); vB.rgb*=float(uStride); vC=texelFetch(tLights,ivec2(2,i),0); vD=texelFetch(tLights,ivec2(3,i),0);
  vec3 c=vA.xyz; if(uMirror>0.5) c.y=-c.y; float R=vA.w;
  vec4 k=uVP*vec4(c,1.0);
  if(k.w<R*1.05){ gl_Position = k.w<-R?vec4(2,2,2,1):vec4(position.xy,0.0,1.0); return; }
  float grow=1.0/sqrt(max(0.05,1.0-(R*R)/(k.w*k.w)));
  vec4 q=uVP*vec4(c+(uRight*position.x+uUp*position.y)*R*grow*1.05,1.0); gl_Position=vec4(q.xy/q.w,0.0,1.0);
}`;
export const LIGHT_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
uniform sampler2D tPos, tNor, tAlb; uniform mat4 uVP, uInvVP; uniform vec3 uCam; uniform vec2 uRes; uniform float uMirror, uAir, uSeed, uShadow;
flat in vec4 vA, vB, vC, vD;   // pos,range | colour,type | dir,cosInner | cosOuter,height,shadow,size
out vec4 outC;
float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  // Surfaces are lit at full size (uAir = 0); the smooth glow of the air in a small pass of its own.
  ivec2 px=ivec2(gl_FragCoord.xy*vec2(textureSize(tPos,0))/uRes); vec4 P=texelFetch(tPos,px,0); vec4 A=texelFetch(tAlb,px,0);
  if(uAir<=0.0&&(P.w>9000.0||A.a>8.5)) discard;
  vec3 cam=uCam; if(uMirror>0.5) cam.y=-cam.y;
  vec2 u=gl_FragCoord.xy/uRes*2.0-1.0; vec4 f=uInvVP*vec4(u,1.0,1.0); vec3 V=normalize(f.xyz/f.w-uCam); if(uMirror>0.5) V.y=-V.y;
  bool bg=P.w>9000.0; float dist=bg?400.0:length(P.xyz-cam);
  vec3 c=vec3(0.0); float jit=hh(gl_FragCoord.xy+uSeed*23.7); bool spot=vB.w>0.5;
  if(uAir<=0.0){
    vec3 N=normalize(texelFetch(tNor,px,0).xyz); float ro=texelFetch(tNor,px,0).w;
    vec3 L0=vA.xyz; L0.y+=vD.y*(jit-0.5);               // a glowing jet is a line, not a point
    vec3 l=L0-P.xyz; float d2=dot(l,l), d=sqrt(d2); l/=d;
    float w=clamp(1.0-pow(d/vA.w,4.0),0.0,1.0); w*=w;
    float nl=max(0.0,dot(N,l)); float at=w/(d2+vD.w*vD.w);
    if(spot){ float cs=dot(-l,vC.xyz); at*=smoothstep(vD.x,vC.w,cs); }
    if(at*nl>1e-5){
      float sh=1.0;
      if(uShadow>0.5&&vD.z>0.5){
        vec3 o=P.xyz+N*0.05; float ml=min(d*0.96,9.0);
        for(int i=0;i<8;i++){ vec3 q=o+l*ml*(float(i)+jit)/8.0; vec3 qq=q; if(uMirror>0.5) qq.y=-qq.y; vec4 k=uVP*vec4(qq,1.0); vec2 s=k.xy/k.w*0.5+0.5;
          if(k.w<0.1||s.x<0.0||s.x>1.0||s.y<0.0||s.y>1.0) break; float sd=texture(tPos,s).w; if(sd<k.w-0.06&&sd>k.w-1.3){ sh=0.0; break; } }
      }
      vec3 h=normalize(l-V); float a=ro*ro, nh=max(0.0,dot(N,h)); float dn=nh*nh*(a*a-1.0)+1.0; float D=a*a/(3.1416*dn*dn);
      float F=0.04+0.96*pow(1.0-max(0.0,dot(h,l)),5.0);
      c+=vB.rgb*at*nl*sh*(A.rgb*0.3183+min(D*F*0.25,3.0));
    }
  }
  // In-scattered light of a lamp in damp air, integrated exactly along the view ray.
  if(uAir>0.0){
    vec3 q=cam-vA.xyz; float b=dot(V,q), cc=dot(q,q), s=1.0/sqrt(max(0.02,cc-b*b)); float pr=1.0/s;
    if(!spot){
      float I=s*(atan((dist+b)*s)-atan(b*s)); float w=clamp(1.0-pow(pr/vA.w,2.0),0.0,1.0);
      c+=vB.rgb*uAir*I*w*w*0.0796;
    } else {
      // a beam: 10 jittered steps through the part of the ray near the lamp
      float t0=max(0.0,-b-vA.w), t1=min(dist,-b+vA.w); if(t1>t0){ float st=(t1-t0)/10.0, acc=0.0;
        for(int i=0;i<10;i++){ vec3 x=cam+V*(t0+(float(i)+jit)*st)-vA.xyz; float d=length(x); acc+=smoothstep(vD.x,vC.w,dot(x/d,vC.xyz))/(d*d+0.25)*pow(clamp(1.0-d/vA.w,0.0,1.0),2.0); }
        c+=vB.rgb*uAir*acc*st*0.0796*2.0; }
    }
  }
  outC=vec4(max(c,vec3(0.0)),0.0);
}`;

/** Light of the underwater lamps on the pool surface seen from above (rgb) and stirred water (a). */
export const GLOW_VERT = /* glsl */ `
precision highp float; precision highp sampler2D; uniform sampler2D tLamp; uniform vec4 uBox; out vec2 vQ; flat out vec4 vC; flat out vec2 vR;
void main(){ vec4 a=texelFetch(tLamp,ivec2(0,gl_InstanceID),0); vC=texelFetch(tLamp,ivec2(1,gl_InstanceID),0); vec4 b=texelFetch(tLamp,ivec2(2,gl_InstanceID),0);
  float R=b.x; vR=vec2(R,b.y); vQ=position.xy*R; vec2 p=a.xz+vQ; gl_Position=vec4((p-uBox.xy)/uBox.zw*2.0-1.0,0.0,1.0); if(R<=0.0) gl_Position=vec4(2,2,2,1); }`;
export const GLOW_FRAG = /* glsl */ `
precision highp float; in vec2 vQ; flat in vec4 vC; flat in vec2 vR; out vec4 outC;
void main(){ float d2=dot(vQ,vQ), r=sqrt(d2)/vR.x; if(r>1.0) discard; float w=(1.0-r*r); w*=w;
  // lamp 0.25 m down: irradiance at the surface falls with the slant distance, plus multiple scattering
  float e=w*(0.55*pow(0.0625/(d2+0.0625),1.5)+0.16/(1.0+3.5*d2)); outC=vec4(vC.rgb*e, vR.y*w); }`;

export const POOL_FRAG = /* glsl */ `
precision highp float; precision highp sampler2D;
in vec3 vP; out vec4 outC;
uniform sampler2D tMir, tMirPos, tWaveA, tWaveB, tGlow, tNoise; uniform mat4 uVP, uVPM; uniform vec3 uCam, uWater, uFloor; uniform vec4 uBox; uniform vec2 uPatch; uniform float uTime, uSeed, uReflect, uChop, uDepth;
${SKY}
float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 muv(vec3 X){ vec4 k=uVPM*vec4(X.x,-X.y,X.z,1.0); return k.w>0.05?k.xy/k.w*0.5+0.5:vec2(-1.0); }
void main(){
  vec2 g=(vP.xz-uBox.xy)/uBox.zw; vec4 gl=texture(tGlow,g);
  vec4 a=texture(tWaveA,vP.xz/uPatch.x), b=texture(tWaveB,vP.zx/uPatch.y+0.37);
  float stir=min(1.6,gl.a); float gust=0.55+0.9*texture(tNoise,vP.xz*0.011+uTime*0.002).r;
  float kA=uChop*gust, kB=uChop*gust*(1.0+1.2*stir);
  vec2 sl=a.xy*kA+b.yx*kB;
  vec2 va=max(vec2(0.0),a.zw-a.xy*a.xy)*kA*kA+max(vec2(0.0),b.wz-b.yx*b.yx)*kB*kB+1.2e-4;
  float u1=hh(gl_FragCoord.xy+uSeed*13.7), u2=hh(gl_FragCoord.yx+uSeed*41.1+9.0);
  // Waves finer than a pixel: one random facet per sub-frame; the average is the true glitter.
  sl+=sqrt(va)*sqrt(-2.0*log(max(1e-4,u1)))*vec2(cos(6.2832*u2),sin(6.2832*u2));
  vec3 N=normalize(vec3(-sl.x,1.0,-sl.y)), V=normalize(uCam-vP); float dist=length(uCam-vP);
  float nv=dot(N,V); if(nv<0.02){ N=normalize(N+V*(0.03-nv)); nv=max(0.02,dot(N,V)); }
  float F=0.02+0.98*pow(1.0-nv,5.0);
  vec3 R=reflect(-V,N); R.y=abs(R.y)+0.002;
  // How far does the mirrored ray travel? Start with a guess, then read the mirrored scene's depth.
  float D=clamp(dist*0.45,1.5,14.0); vec2 q=muv(vP+R*D); vec4 mp=texture(tMirPos,q);
  if(mp.w<9000.0){ float d=length(mp.xyz-vP); D=mix(D,clamp(d,0.3,60.0),0.8); q=muv(vP+R*D); }
  vec3 sk=sky(R), refl; vec2 e=smoothstep(vec2(0.0),vec2(0.02),q)*smoothstep(vec2(0.0),vec2(0.02),1.0-q);
  refl=mix(sk,texture(tMir,clamp(q,0.0,1.0)).rgb,e.x*e.y);
  // Under the surface: the floor and the water itself, lit by the lamps, seen through the same waves.
  vec3 T=refract(-V,N,0.75); vec2 fp=vP.xz+T.xz/max(0.25,-T.y)*uDepth; vec3 gf=texture(tGlow,(fp-uBox.xy)/uBox.zw).rgb, gs=gl.rgb;
  vec2 tl=abs(fract(fp/0.3)-0.5); float tile=mix(0.75,1.0,smoothstep(0.49,0.46,max(tl.x,tl.y)));
  vec3 under=gf*uFloor*tile*exp(-uDepth*vec3(0.5,0.12,0.09))+gs*uWater+uWater*0.02;
  // White water where the surface is stirred.
  float fn=texture(tNoise,vP.xz*0.55+vec2(uTime*0.11,-uTime*0.07)).r*0.6+texture(tNoise,vP.xz*1.9-uTime*0.13).r*0.4;
  float foam=smoothstep(0.62,0.95,fn+0.34*stir-0.12)*clamp(stir*1.4,0.0,1.0);
  vec3 c=mix(under*(1.0-F),gs*0.5,foam*0.55)+refl*F*uReflect*(1.0-0.5*foam);
  outC=vec4(c,0.0);
}`;
export const POOL_VERT = /* glsl */ `precision highp float; uniform mat4 uVP; out vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; gl_Position=uVP*w; }`;

/** Water screen: a thin fan of spray that scatters the projector's picture. */
export const SCREEN_VERT = /* glsl */ `precision highp float; uniform mat4 uVP; uniform float uMirror; out vec2 vT; out float vW; void main(){ vT=uv; vec4 w=modelMatrix*vec4(position,1.0); if(uMirror>0.5) w.y=-w.y; gl_Position=uVP*w; vW=gl_Position.w; }`;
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
uniform sampler2D tSrc, tBloom, tWide, tLogo; uniform float uExp, uBloom, uWide, uGrain, uVig, uFrame, uLogo; uniform vec2 uRes; uniform vec4 uLogoBox;
float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec3 c=texture(tSrc,vUv).rgb+texture(tBloom,vUv).rgb*uBloom+texture(tWide,vUv).rgb*uWide;
  vec2 v=vUv-0.5; c*=uExp*(1.0-uVig*dot(v,v)*1.6);
  float p=max(c.r,max(c.g,c.b)); vec3 r=c/max(p,1e-5); float t=1.0-exp(-p*1.12);
  r=mix(r,vec3(1.0),smoothstep(1.1,6.5,p)*0.93);
  vec3 o=r*t; o=mix(12.92*o,1.055*pow(max(o,vec3(1e-6)),vec3(1.0/2.4))-0.055,step(0.0031308,o));
  o+=(hh(gl_FragCoord.xy+uFrame*7.77)-0.5)*uGrain;
  if(uLogo>0.0){ vec2 q=(vUv-uLogoBox.xy)/uLogoBox.zw; if(q.x>=0.0&&q.x<=1.0&&q.y>=0.0&&q.y<=1.0){ vec4 l=texture(tLogo,q); o=mix(o,l.rgb,l.a*uLogo); } }
  outC=vec4(o,1.0);
}`;
