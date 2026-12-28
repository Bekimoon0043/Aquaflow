import fs from "node:fs";
import { describe, it, expect } from "vitest";
import { WATER_VERT } from "../src/engine/waterShader.js";
import { RENDER_LOOK_FIELDS } from "@af/engineering/waterLooks.js";

// "Real water" (look.jetLook = "real"): torn water falls through the air back to the lake.
const G = 9.81, lnCosh = (x) => x + Math.log(1 + Math.exp(-2 * x)) - 0.693147;
const fallTime = (h, vt) => { const a = (G * h) / (vt * vt); return (vt / G) * (a + Math.log(1 + Math.sqrt(Math.max(0, 1 - Math.exp(-2 * a))))); };
const main = fs.readFileSync(new URL("../src/main.js", import.meta.url), "utf8");

describe("real water", () => {
  it("lands exactly when the shader says it lands, and later than without air", () => {
    for (const h of [0.5, 5, 20, 60]) for (const vt of [7, 10, 15]) {
      const t = fallTime(h, vt);
      expect(((vt * vt) / G) * lnCosh((G * t) / vt)).toBeCloseTo(h, 3);
      expect(t).toBeGreaterThan(Math.sqrt((2 * h) / G));
    }
    expect(WATER_VERT).toContain("float fallTime(float h, float vt){ float a=G*h/(vt*vt); return vt/G*(a+log(1.0+sqrt(max(0.0,1.0-exp(-2.0*a))))); }");
  });
  it("can be chosen in the Studio and in Render, and a project that asks for it gets it", () => {
    expect(RENDER_LOOK_FIELDS.find((f) => f[0] === "jetLook")[4].map((o) => o[0])).toEqual(["natural", "real", "smooth"]);
    for (const v of ["natural", "real", "smooth"]) expect(main).toContain(`<option value="${v}">`);
    expect(main).toContain('["smooth", "real"].includes(prj.studio?.look?.jetLook)');
  });
});
