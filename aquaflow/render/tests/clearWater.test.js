import { describe, expect, it } from "vitest";
import { BED_VERT, BED_FRAG, GEO_FRAG, POOL_FRAG, SHEET_FRAG } from "../src/engine/siteShaders.js";
import { RenderEngine, LOOK } from "../src/engine/engine.js";
import { buildRenderScene } from "../src/project.js";

const source = { level: () => 1, pan: () => 0, tilt: () => 0, roll: () => 0, color: () => null, fan: () => 90 };
const sq = (o, s) => [{ x: o - s, y: -s }, { x: o + s, y: -s }, { x: o + s, y: s }, { x: o - s, y: s }];

// Natural water over a modelled bed: the bed is seen through it.
describe("clear water", () => {
  it("rivers and pools without fountain jets are clear; a fountain's pool keeps its show look; a pool can say so itself", () => {
    const basins = [{ id: "show", outer: sq(0, 4), waterLevel: 0 }, { id: "plunge", outer: sq(20, 6), waterLevel: 0 }, { id: "said", outer: sq(40, 3), waterLevel: 0, clearWater: false }];
    const fixtures = [{ id: "j1", type: "nozzle_vertical_jet", x: 0, y: 0, z: 0, engineering: { jetHeightM: 4 } }];
    const sc = buildRenderScene({ fixtures, geometry: { type: "polygon", closed: true, points: sq(20, 30) }, params: {}, poolType: "polygon", basins, source });
    expect(sc.basins.map((b) => b.clear)).toEqual([false, true, false]);
  });
  it("finds the bed from above: the highest face up to 12 m under the clear water, nearest wins by depth", () => {
    expect(BED_VERT).toContain("clamp((uYM-w.y)/80.0,-1.0,1.0)");   // higher → nearer
    expect(BED_FRAG).toContain("if(lv.g<0.5||lv.b<0.5) discard;");
    expect(BED_FRAG).toContain("if(h>0.02||h<-12.0) discard;");
    const src = RenderEngine.prototype._contact.toString();
    expect(src).toContain("depthBuffer: true"); expect(src).toContain("this.contact = { level, map: a, bed, box }");
  });
  it("leaves the water surface out of the G-buffer over a bed, so the bed is drawn and lit", () => {
    expect(GEO_FRAG).toContain("if(bd.g>0.5&&vP.y-bd.r<12.0) discard;");
    expect(GEO_FRAG).toContain("*step(-12.0,h);");   // the bed is wet at any depth
  });
  it("looks through the waves at the lit bed, dimmed and tinted by the water, and replaces it", () => {
    expect(POOL_FRAG).toContain("float clr=(pb.w>myW+0.01&&pb.w<9000.0)?1.0:0.0;");
    expect(POOL_FRAG).toContain("under=bedC*exp(-uAbsorb*(L+hb))+amb*uScat*(1.0-exp(-0.7*L))+gs*uWater;");
    expect(POOL_FRAG).toContain("outC=vec4(c,1.0);"); expect(POOL_FRAG).toContain("outC=vec4(c,0.0);");
    // through a metre of water down and back: red goes first, the bed turns green-blue
    const T = LOOK.absorb.map((a) => Math.exp(-a * 2));
    expect(T[0]).toBeLessThan(T[1]); expect(T[1]).toBeLessThan(T[2] + 0.1); expect(T[2]).toBeGreaterThan(0.75);
  });
  it("caustics only under a strong sun", () => {
    expect(POOL_FRAG).toContain("float sunK=smoothstep(0.3,1.2,dot(uSiteK,vec3(0.3,0.55,0.15)));");
    expect(0.3 * 0.16 + 0.55 * 0.15 + 0.15 * 0.138).toBeLessThan(0.3);   // the night's site light makes none
  });
  it("white water of a river is carried by the current and is dense only where the water is torn up", () => {
    expect(POOL_FRAG).toContain("float fA=lace(p0,cov,uTime); foam=spd>0.01?mix(lace(p1,cov,uTime),fA,w0):fA;");
    expect(POOL_FRAG).toContain("cEdge*=mix(1.0,0.25+0.75*abs(dot(away,dw)),smoothstep(0.1,0.5,spd));");   // a bank along the current: hardly a collar
    expect(POOL_FRAG).toContain("wake=max(wake,(mix(u.g,u.b*1.5,s)-mix(ct.g,ct.b*1.5,s))*(1.0-0.75*s));");   // nor a wake
  });
});

describe("falls by day", () => {
  it("come over the lip glassy, break into columns, and are lit by the sky", () => {
    expect(SHEET_FRAG).toContain("float glass=uKind<0.5?1.0-smoothstep(0.02,0.10+0.30*clamp(0.8/uDrop,0.0,1.0),s):0.0;");
    expect(SHEET_FRAG).toContain("float th=(uStyle>0.5?0.40:(uLen>5.0?0.20:0.0))");
    expect(SHEET_FRAG).toContain("vec3 amb=(uSkyLow*2.2+uSkyTop)*0.9;");
    expect(SHEET_FRAG).toContain("vec3 gl=sky(R)");
  });
  it("spray is lit by the day sky, not at night", () => {
    const src = RenderEngine.prototype._view.toString();
    expect(src).toContain("dayK = Math.max(0, Math.min(1, (0.3 * sl[0] + 0.55 * sl[1] + 0.15 * sl[2] - 0.05) / 0.35))");
    const dayK = (sl) => Math.max(0, Math.min(1, (0.3 * sl[0] + 0.55 * sl[1] + 0.15 * sl[2] - 0.05) / 0.35));
    expect(dayK(LOOK.skyLow)).toBe(0); expect(dayK([0.7, 0.78, 0.85])).toBe(1);
  });
});
