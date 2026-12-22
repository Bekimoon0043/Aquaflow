import { describe, expect, it } from "vitest";
import { POOL_FRAG, GLOW_FRAG, GLOW_VERT } from "../src/engine/siteShaders.js";
import { landRadius } from "../src/engine/engine.js";

// The pool under many jets must stay water: waves are stirred far round a jet, white water only where its water lands.
describe("white water in the pool", () => {
  it("a jet's water lands in a patch that widens with the height it falls from", () => {
    expect(landRadius(0)).toBeCloseTo(0.3, 6);
    expect(landRadius(12)).toBeCloseTo(1.2, 6);
    expect(landRadius(4)).toBeLessThan(landRadius(12));
    expect(landRadius(60)).toBe(landRadius(16));          // capped: wind carries the rest away as mist
    expect(landRadius(NaN)).toBeCloseTo(0.3, 6);
  });
  it("the stir map writes the landing zone on its own channel", () => {
    expect(GLOW_VERT).toContain("vR=vec3(R,b.y,b.w)");
    expect(GLOW_FRAG).toContain("layout(location=1) out vec4 outF");
    expect(GLOW_FRAG).toContain("exp(-d2/(vR.z*vR.z))");
    expect(GLOW_FRAG).toContain("outC=vec4(vC.rgb*e, vR.y*w)");      // waves and lamp light as before
  });
  it("foam comes from the landing zone, never covers the whole surface and is grainy", () => {
    expect(POOL_FRAG).toContain("texture(tChurn,g).r");
    expect(POOL_FRAG).not.toContain("fn+0.34*stir-0.12");            // the old rule: every stirred place foams
    // Coverage of the froth pattern at full churn: threshold 0.44 on a noise centred on 0.5 leaves dark water between.
    const th = (cov) => 1.05 + (0.44 - 1.05) * cov, cov = (churn) => 1 - Math.exp(-0.8 * churn);
    expect(th(cov(0))).toBeGreaterThan(1);                             // no landing water: no foam at all
    expect(th(cov(12))).toBeGreaterThan(0.43);                         // a ring of 120 jets: still a threshold, not a sheet
    expect(POOL_FRAG).toContain("mix(1.05,0.44,cov)");
    expect(POOL_FRAG).toContain("smoothstep(0.30,0.75,bub)");
  });
});
