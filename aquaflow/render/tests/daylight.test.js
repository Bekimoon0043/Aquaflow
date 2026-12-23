import { describe, expect, it } from "vitest";
import { SKY, SUN, BASE_FRAG, HAZE_FRAG, REFL_FRAG, GLASS_FRAG, POOL_FRAG } from "../src/engine/siteShaders.js";
import { LOOK, SKIES, skyLook, daylight, sunDirOf } from "../src/engine/engine.js";

const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

describe("daylight presets (look.sky)", () => {
  it("night is the default and leaves the look exactly as it was", () => {
    expect(LOOK.sky).toBe("night");
    const L = structuredClone(LOOK); expect(skyLook(L)).toBe(L);
    expect(skyLook({ ...L, sky: undefined })).toEqual({ ...L, sky: undefined });
    expect(LOOK.site).toEqual([0.16, 0.15, 0.138]); expect(LOOK.stars).toBe(0.1); expect(LOOK.exposure).toBe(1);   // the night look itself is unchanged
  });
  it("has overcast, sunny and golden hour with the sun's place, clouds, haze and exposure", () => {
    expect(Object.keys(SKIES)).toEqual(["overcast", "sunny", "golden"]);
    expect(SKIES.overcast).toMatchObject({ clouds: 1, sunEl: 40 }); expect(SKIES.sunny).toMatchObject({ sunAz: 125, sunEl: 48, clouds: 0.35, haze: 0.15 });
    expect(SKIES.golden.sunEl).toBeLessThan(12);
  });
  it("a preset replaces the night defaults: sun, sky, ground, no stars", () => {
    const L = skyLook({ ...structuredClone(LOOK), sky: "sunny" });
    expect(L.stars).toBe(0); expect(L.sunEl).toBe(48); expect(L.clouds).toBe(0.35); expect(L.exposure).toBe(SKIES.sunny.exposure);
    expect(lum(L.site)).toBeGreaterThan(1.8);                 // full sun, far above the night's site light
    expect(L.skyTop[2]).toBeGreaterThan(L.skyTop[0] * 3);     // a blue zenith
    expect(lum(L.skyLow)).toBeGreaterThan(lum(L.skyTop));     // paler and brighter toward the horizon
    expect(L.lampGain).toBeLessThan(0.5);                     // show lights count for little against the sun
  });
  it("values a project or the controls set stay", () => {
    const L = skyLook({ ...structuredClone(LOOK), sky: "sunny", exposure: 1.4, site: [1, 1, 1], sunEl: 20, haze: 0 });
    expect(L.exposure).toBe(1.4); expect(L.site).toEqual([1, 1, 1]); expect(L.sunEl).toBe(20); expect(L.haze).toBe(0);
  });
  it("overcast has practically no direct sun and a grey sky; sunny a strong one", () => {
    const o = daylight(SKIES.overcast), s = daylight(SKIES.sunny);
    expect(lum(o.sun)).toBeLessThan(0.1 * lum(s.sun));
    expect(Math.max(...o.skyLow) - Math.min(...o.skyLow)).toBeLessThan(0.06);   // grey, not blue
    expect(lum(o.site)).toBeGreaterThan(0.8);                                    // the other shaders still see a bright day
  });
  it("a low sun is red and weak (air mass)", () => {
    const g = daylight({ sunEl: 6 }), h = daylight({ sunEl: 60 });
    expect(g.sun[2] / g.sun[0]).toBeLessThan(0.45); expect(h.sun[2] / h.sun[0]).toBeGreaterThan(0.75); expect(lum(g.sun)).toBeLessThan(lum(h.sun));
  });
  it("the sun's direction: azimuth from north (-z) toward east (+x), elevation above the horizon", () => {
    const n = sunDirOf(0, 0), e = sunDirOf(90, 0), z = sunDirOf(0, 90);
    expect(n[0]).toBeCloseTo(0); expect(n[2]).toBeCloseTo(-1); expect(e[0]).toBeCloseTo(1); expect(z[1]).toBeCloseTo(1);
    expect(Math.hypot(...sunDirOf(123, 34))).toBeCloseTo(1, 6);
  });
});

describe("day sky and sun shaders", () => {
  it("sky() keeps its signature; the night sky is the old one, the day sky a separate branch", () => {
    expect(SKY).toContain("vec3 sky(vec3 d)"); expect(SKY).toContain("if(uDay>0.5) return skyDay(d);");
    expect(SKY).toContain("c+=uStars*step(0.9975,r)");        // the stars are still there by night
    for (const u of ["uDay", "uCloud", "uHazeK", "uSunDir", "uSunC"]) expect(SKY).toContain(u);
    expect(SKY).toContain("vec3 skyHaze(vec3 d)");
  });
  it("every shader with the sky gets the day sky (base, mirrors, glass, pool)", () => {
    for (const f of [BASE_FRAG, REFL_FRAG, GLASS_FRAG, POOL_FRAG, HAZE_FRAG]) expect(f).toContain("vec3 skyDay(vec3 d)");
  });
  it("SUN gives sunVis(P, N) from one shadow map and is soft (several taps)", () => {
    expect(SUN).toContain("float sunVis(vec3 P, vec3 N)");
    for (const u of ["tSunMap", "uSunVP", "uSunL", "uSunLP", "uSunOn", "uSunTexel", "uSunSeed"]) expect(SUN).toContain(u);
    expect(SUN).toMatch(/for\(int i=0;i<6;i\+\+\)/);
    expect(BASE_FRAG).toContain("sunVis(P.xyz,N)");
  });
  it("the base pass keeps the night light as it was and lights the day with the sky, the bounce and the sun", () => {
    expect(BASE_FRAG).toContain("float fl=max(0.0,dot(N,uSiteDir))*0.85+0.28*(0.6+0.4*N.y);");
    expect(BASE_FRAG).toContain("if(uDay>0.5){"); expect(BASE_FRAG).toContain("amb*ao*ao*ao");
  });
  it("distant air fades toward the horizon's haze", () => {
    expect(HAZE_FRAG).toContain("exp(-dist*uHaze)"); expect(HAZE_FRAG).toContain("skyHaze(");
  });
});

describe("the engine fills the sky's and the sun's uniforms itself", () => {
  it("_sky and _sun create what a material lacks; by night the day is off", async () => {
    const { RenderEngine } = await import("../src/engine/engine.js"), THREE = await import("three");
    const u = {}, me = { look: structuredClone(LOOK), _t: 4, noSmap: "none", sunVP: new THREE.Matrix4(), sunLP: new THREE.Vector3(), _seed: 2 };
    RenderEngine.prototype._sky.call(me, u); RenderEngine.prototype._sun.call(me, u);
    expect(u.uDay.value).toBe(0); expect(u.uStars.value).toBe(0.1); expect(u.uTime.value).toBe(4); expect(u.uSkyTop.value.toArray()).toEqual(LOOK.skyTop);
    expect(u.uSunOn.value).toBe(0); expect(u.tSunMap.value).toBe("none"); expect(u.uSunSeed.value).toBe(2);
    const day = { ...me, look: skyLook({ ...structuredClone(LOOK), sky: "sunny" }), _day: { day: 1, sunDir: sunDirOf(90, 30), sunC: [2, 2, 2], clouds: 0.3, haze: 0.2 }, sunRT: { texture: "map" }, sunKey: "k" };
    RenderEngine.prototype._sky.call(day, u); RenderEngine.prototype._sun.call(day, u);
    expect(u.uDay.value).toBe(1); expect(u.uCloud.value).toBe(0.3); expect(u.uSunDir.value.x).toBeCloseTo(sunDirOf(90, 30)[0]); expect(u.uSunOn.value).toBe(1); expect(u.tSunMap.value).toBe("map");
  });
});
