import { describe, expect, it } from "vitest";
import { LEVEL_VERT, LEVEL_FRAG, CONTACT_VERT, CONTACT_FRAG, CBLUR_FRAG, POOL_FRAG, GEO_FRAG } from "../src/engine/siteShaders.js";
import { RenderEngine } from "../src/engine/engine.js";

// Stones, piers and banks that break a water surface: the contact map and what the water and the stone draw from it.
describe("contact map: where something solid breaks the water", () => {
  it("is drawn from above over the water's box", () => {
    for (const v of [LEVEL_VERT, CONTACT_VERT]) expect(v).toContain("gl_Position=vec4((w.xz-uBox.xy)/uBox.zw*2.0-1.0,0.0,1.0)");
    expect(LEVEL_FRAG).toContain("outC=vec4(vY,1.0,0.0,1.0)");
  });
  it("takes faces near the water level, not the flat bed under it, nor a bridge high above", () => {
    expect(CONTACT_FRAG).toContain("if(lv.g<0.5) discard;");
    expect(CONTACT_FRAG).toContain("if(h<-0.2||h>1.6||(h<0.0&&vNy>0.8)) discard;");
    // the same rule in numbers
    const hit = (h, ny) => !(h < -0.2 || h > 1.6 || (h < 0 && ny > 0.8));
    expect(hit(0.3, 0.2)).toBe(true);      // the side of a stone above the water
    expect(hit(-0.1, 0.3)).toBe(true);     // its side just under the water
    expect(hit(-0.1, 0.95)).toBe(false);   // the flat bed just under the water
    expect(hit(0.5, 1)).toBe(true);        // the flat top of a stone above the water
    expect(hit(3, 1)).toBe(false);         // a bridge deck
  });
  it("pushes faces seen edge-on (a pier) out so they still cover a texel", () => {
    expect(CONTACT_VERT).toContain("w.xz+=n.xz/l*uPush*min(1.0,l*1.5)");
    expect(CONTACT_VERT).toContain("#ifdef USE_INSTANCING");
  });
  it("blurs to a near and a wide halo in one pass a direction", () => {
    expect(CBLUR_FRAG).toContain("outC=vec4(c.r,s/ws,l/wl,1.0)");
  });
  it("is built once a scene, before anything else", () => {
    const src = RenderEngine.prototype.setScene.toString();
    expect(src.indexOf("this._contact(sc)")).toBeGreaterThan(-1);
    expect(src.indexOf("this._contact(sc)")).toBeLessThan(src.indexOf("this.sc = sc"));
  });
});

describe("water at a stone", () => {
  it("has a collar, a bow wave on the side the current comes from and a wake behind", () => {
    expect(POOL_FRAG).toContain("cS=smoothstep(0.03,0.45,ct.g); cEdge=smoothstep(0.40,0.62,ct.g);");
    expect(POOL_FRAG).toContain("bow=cS*smoothstep(0.0,0.7,-dot(away,dw))*min(1.0,spd*0.8);");
    expect(POOL_FRAG).toContain("vec4 u=texture(tContact,cg-dw*(L*s)/uCBox.zw);");   // the wake looks upstream for a stone
    expect(POOL_FRAG).toContain("sl+=-away*bow*0.22;");                                 // water heaped against the stone
    expect(POOL_FRAG).toContain("foam=max(foam,cEdge*");
  });
  it("the wake is longer the faster the river runs", () => {
    expect(POOL_FRAG).toContain("float L=1.2+2.6*min(spd,2.5);");
    const L = (spd) => 1.2 + 2.6 * Math.min(spd, 2.5);
    expect(L(0.5)).toBeCloseTo(2.5, 6); expect(L(2)).toBeCloseTo(6.4, 6); expect(L(9)).toBeCloseTo(L(2.5), 6);
  });
  it("the stone is wet just above the waterline, not water, screens or lava", () => {
    expect(GEO_FRAG).toContain("if(uCBox.z>0.0&&uKind<8.5&&uLava<0.5){");
    expect(GEO_FRAG).toContain("c.rgb*=1.0-0.5*k; ro=mix(ro,min(ro,0.14),k); me*=1.0-k;");
  });
});
