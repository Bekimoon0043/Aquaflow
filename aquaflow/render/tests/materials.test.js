import { describe, expect, it } from "vitest";
import { GEO_FRAG, BASE_FRAG, LIGHT_FRAG, LED_FRAG, REFL_FRAG, GLASS_FRAG, MIRROR, SURFACE } from "../src/engine/siteShaders.js";
import { surfaceOf, QUALITY, LOOK } from "../src/engine/engine.js";

// A model's own materials (as GLTFLoader gives them) reach the picture: metal, roughness, see-through, glass.
describe("what Render reads of a material", () => {
  it("a plain material is opaque, not a metal, and casts shadows", () => {
    const s = surfaceOf({ roughness: 0.8, metalness: 0 });
    expect(s).toMatchObject({ blend: false, glass: false, metal: 0, rough: 0.8, cast: true, cut: 0.02 });
    expect(surfaceOf({}).rough).toBe(0.8);                               // a material without a roughness
    expect(surfaceOf().metal).toBe(0);
  });
  it("metal share and roughness stay in range", () => {
    expect(surfaceOf({ metalness: 1, roughness: 0.3 })).toMatchObject({ metal: 1, rough: 0.3 });
    expect(surfaceOf({ metalness: 7, roughness: 0 })).toMatchObject({ metal: 1, rough: 0.03 });
    expect(surfaceOf({ metalness: NaN, roughness: -2 })).toMatchObject({ metal: 0, rough: 0.03 });
  });
  it("a smooth see-through material without a picture is glass", () => {
    const s = surfaceOf({ name: "Tinted pane", transparent: true, opacity: 0.35, roughness: 0.03 });
    expect(s).toMatchObject({ blend: true, glass: true, opacity: 0.35, metal: 0, cast: false });
  });
  it("a transmission material is glass whose opacity is its transmission", () => {
    const s = surfaceOf({ name: "Clear window", transmission: 1, opacity: 1, roughness: 0.02, metalness: 0.4 });
    expect(s).toMatchObject({ blend: true, glass: true, opacity: 1, metal: 0, cast: false });
    expect(surfaceOf({ transmission: 0.6 }).opacity).toBeCloseTo(0.6, 6);
  });
  it("a see-through material with a glass name is glass even when rough or pictured", () => {
    expect(surfaceOf({ name: "Frosted Glass", transparent: true, opacity: 0.6, roughness: 0.5, map: {} }).glass).toBe(true);
  });
  it("a see-through banner or leaf with a picture is not glass and keeps its shadow", () => {
    const s = surfaceOf({ name: "Banner", transparent: true, opacity: 0.8, roughness: 0.7, map: {} });
    expect(s).toMatchObject({ blend: true, glass: false, opacity: 0.8, cast: true, cut: 0, shadowCut: 0.4 });
  });
  it("a thin veil without a picture casts no shadow, a dense one does", () => {
    expect(surfaceOf({ transparent: true, opacity: 0.3, roughness: 0.9 })).toMatchObject({ glass: false, cast: false });
    expect(surfaceOf({ transparent: true, opacity: 0.9, roughness: 0.9 })).toMatchObject({ glass: false, cast: true });
  });
  it("a cut-out (glTF MASK) is a solid surface with holes", () => {
    const s = surfaceOf({ transparent: false, alphaTest: 0.5, map: {} });
    expect(s).toMatchObject({ blend: false, glass: false, cut: 0.5, shadowCut: 0.5, cast: true });
    expect(surfaceOf({ transparent: true, alphaTest: 0.5, map: {} }).blend).toBe(false);
  });
  it("an opaque material named glass stays solid (as before) but casts no shadow", () => {
    expect(surfaceOf({ name: "Glass", opacity: 1 })).toMatchObject({ blend: false, glass: false, cast: false });
  });
});

describe("the site shaders carry the PBR channels", () => {
  it("the surface pass reads roughness, metal and occlusion pictures and both parts of the normal scale", () => {
    expect(GEO_FRAG).toContain("ro*=texture(rmap,vT).g");
    expect(GEO_FRAG).toContain("me*=texture(mmap,vT).b");
    expect(GEO_FRAG).toContain("occ=mix(1.0,texture(aomap,vT).r,uAoK)");
    expect(GEO_FRAG).toContain("n.xy*=uNS");                             // glTF without tangents: green is turned (normalScale.y = -1)
    expect(GEO_FRAG).toContain("oE=vec4(e,me)");                         // emission alpha = the metal share
    expect(GEO_FRAG).toContain("uKind+0.45*(1.0-clamp(occ,0.0,1.0))");   // albedo alpha = kind + occlusion
  });
  it("a see-through surface that is not glass is drawn in a share of the pixels, a new set every sub-frame", () => {
    expect(GEO_FRAG).toContain("(uSub+0.5)/uSubN)>=al) discard");
    expect(GEO_FRAG).toContain("if(uBlend<0.5&&t.a<uCut) discard");
  });
  it("an LED face is not a metal", () => { expect(LED_FRAG).toContain("oE=vec4(e,0.0)"); });
  it("light and base passes take the colour off a polished metal and tint its glint", () => {
    expect(BASE_FRAG).toContain("diffuseOf(E.a,Nr.w)");
    expect(LIGHT_FRAG).toContain("fresnelOf(A.rgb,me,dot(h,l))");
    expect(LIGHT_FRAG).toContain("A.rgb*diffuseOf(me,ro)*0.3183");
    expect(SURFACE).toContain("1.0-smoothstep(0.25,0.55,ro)");           // paving of roughness 0.55 and more mirrors nothing: old sites look as before
  });
  it("the kind of a pool pixel is still above 8.5 with occlusion packed beside it", () => {
    const packed = (kind, occ) => kind + 0.45 * (1 - occ);
    expect(packed(9, 0)).toBeGreaterThan(8.5); expect(packed(3, 0)).toBeLessThan(8.5);
    const occOf = (a) => 1 - Math.min(1, Math.max(0, (a - Math.floor(a + 0.02)) / 0.45));
    for (const k of [0, 1, 2, 3]) for (const o of [0, 0.25, 1]) expect(occOf(packed(k, o))).toBeCloseTo(o, 5);
  });
});

describe("mirror reflections and glass", () => {
  it("level ground near the water reads the mirrored scene, the rest marches through the picture, a miss sees the sky", () => {
    expect(MIRROR).toContain("uPlanar>0.5&&N.y>0.92&&P.y-uMH>-0.7&&P.y-uMH<3.0");
    expect(MIRROR).toContain("texture(tMir,clamp(q,0.0,1.0))");
    expect(MIRROR).toContain("if(k>=uSteps) break;");
    expect(MIRROR).toContain("vec3 envOf(vec3 d)");
    expect(REFL_FRAG).toContain("mirrorOf(P.xyz,normalize(Nr.xyz),cam,ro,H)");
  });
  it("that ground is left out of the mirrored view only on a site that has polished level ground", () => {
    expect(GEO_FRAG).toContain("if(uMirror>0.5&&uLevel>0.5&&cam.y<vP.y&&((abs(N.y)>0.92&&abs(hy)<0.7)||(N.y>0.92&&hy>=0.7&&hy<3.0))) discard;");
  });
  it("glass multiplies what is behind it and adds its mirror image", () => {
    expect(GLASS_FRAG).toContain("#ifdef ADD");
    expect(GLASS_FRAG).toContain("outC=vec4(refl*F*uReflect,0.0)");
    expect(GLASS_FRAG).toContain("mix(vec3(1.0),tint,al)*(1.0-F*uReflect)");
    // Fresnel of glass: 4 % head on, everything at a glancing angle
    const F = (cos) => 0.04 + 0.96 * (1 - cos) ** 5;
    expect(F(1)).toBeCloseTo(0.04, 6); expect(F(0)).toBeCloseTo(1, 6); expect(F(0.5)).toBeLessThan(0.08);
  });
  it("every quality level has a ray length", () => {
    for (const q of Object.values(QUALITY)) expect(q.ssr).toBeGreaterThan(8);
    expect(QUALITY.final.ssr).toBeGreaterThanOrEqual(QUALITY.good.ssr);
  });
});

describe("wet ground", () => {
  it("is off by default and has its own number in the look", () => { expect(LOOK.wet).toBe(0); });
  it("only level ground gets wet, never water, screens or lava", () => {
    expect(GEO_FRAG).toContain("if(uRain>0.0&&uKind<8.5&&!(uKind>1.5&&uKind<2.5)&&uLava<0.5){");
    expect(GEO_FRAG).toContain("float k=uRain*smoothstep(0.75,0.95,Ng.y)");
  });
  it("wet stone is darker and glossy, and a puddle is a flat mirror", () => {
    expect(GEO_FRAG).toContain("c.rgb*=1.0-0.38*k; ro=mix(ro,mix(min(ro,0.16),0.04,pud),k); me*=1.0-pud; N=normalize(mix(N,Ng,pud));");
    // the same sums in plain numbers: fully wet paving of roughness 0.8
    const mix = (a, b, t) => a + (b - a) * t, wetRo = (ro, k, pud) => mix(ro, mix(Math.min(ro, 0.16), 0.04, pud), k);
    expect(wetRo(0.8, 0, 0)).toBeCloseTo(0.8, 6); expect(wetRo(0.8, 1, 0)).toBeCloseTo(0.16, 6); expect(wetRo(0.8, 1, 1)).toBeCloseTo(0.04, 6);
    expect(wetRo(0.1, 1, 0)).toBeCloseTo(0.1, 6); // polished stone stays as polished as it was
  });
});

describe("beams of old spots and street lamps in the air", () => {
  it("take the same even-angle steps as design lights (no single bright specks beside the lamp)", () => {
    expect(LIGHT_FRAG).not.toContain("float st=(t1-t0)/10.0");
    expect(LIGHT_FRAG).toContain("if(t1>t0){");
    expect(LIGHT_FRAG).toContain("float th=th0+(float(i)+jit)/float(n)*(th1-th0)");
    // dt / (d² + 0.25) = dθ / h along the ray, so even steps in θ weigh the same: check the sum against the plain integral
    const perp = 0.3, bq = -6, h = Math.hypot(perp, 0.5), t0 = 0, t1 = 14, th0 = Math.atan((t0 + bq) / h), th1 = Math.atan((t1 + bq) / h);
    let plain = 0; const N = 200000; for (let k = 0; k < N; k++) { const t = t0 + ((k + 0.5) / N) * (t1 - t0); plain += ((t1 - t0) / N) / (perp * perp + (t + bq) ** 2 + 0.25); }
    expect((th1 - th0) / h).toBeCloseTo(plain, 4);
  });
});
