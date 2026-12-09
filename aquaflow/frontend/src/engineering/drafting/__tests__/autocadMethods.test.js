/**
 * AutoCAD ARC / ELLIPSE / POLYGON methods in shapeDraft.js. Every expected value is worked out
 * by hand from the geometry (see docs/research/autocad-arc-ellipse-polygon.md), so these tests
 * check the measurements, not just that something was drawn.
 *
 * Plan coordinates: x right, y DOWN the screen; angles counter-clockwise on screen from +x
 * (90° = up the screen = plan y negative). Positive sweep = counter-clockwise on screen.
 */
import { describe, it, expect } from "vitest";
import { DRAW_METHODS, createDraft, draftClick, draftTyped, draftPrompt, draftPreview, draftTail, draftUndo } from "../shapeDraft";

const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const area = (pts) => {
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p.x * q.y - q.x * p.y; }
  return Math.abs(a) / 2;
};
const near = (p, q, digits = 6) => { expect(p.x).toBeCloseTo(q.x, digits); expect(p.y).toBeCloseTo(q.y, digits); };

/** Feed clicks ({x,y}, optional ctrl) and typed strings into a draft; returns the last result. */
function feed(s, steps) {
  let last = { state: s };
  for (const step of steps) {
    last = typeof step === "string" ? draftTyped(last.state, step) : step.typed !== undefined
      ? draftTyped(last.state, step.typed, step) : draftClick(last.state, step, step);
    if (last.error) throw new Error(`step ${JSON.stringify(step)}: ${last.error}`);
  }
  return last;
}
const run = (command, steps, opts) => feed(createDraft(command, opts), steps);
const open = { closedOnly: false };

describe("ARC — every AutoCAD method", () => {
  it("lists the 11 ribbon methods", () => {
    expect(DRAW_METHODS.arc.map((m) => m.label)).toEqual([
      "3-Point", "Start, Center, End", "Start, Center, Angle", "Start, Center, Length", "Start, End, Angle",
      "Start, End, Direction", "Start, End, Radius", "Center, Start, End", "Center, Start, Angle", "Center, Start, Length", "Continue (tangent)",
    ]);
    expect(() => createDraft("arc", { method: "nope" })).toThrow();
  });

  it("prompts follow AutoCAD: start or [Center] → second or [Center/End] → …", () => {
    let s = createDraft("arc");
    expect(draftPrompt(s).options.map((o) => o.key)).toEqual(["C"]);
    s = draftTyped(s, "0,0").state;
    expect(draftPrompt(s).options.map((o) => o.key)).toEqual(["C", "E"]);
    expect(draftPrompt(draftTyped(s, "C").state).text).toBe("Specify center point of arc");
    const sc = feed(s, ["C", "-2,0"]).state;
    expect(draftPrompt(sc).options.map((o) => o.key)).toEqual(["A", "L"]);
    expect(draftPrompt(sc).text).toContain("hold Ctrl to switch direction");
    const se = feed(s, ["E", "4,0"]).state;
    expect(draftPrompt(se).options.map((o) => o.key)).toEqual(["A", "D", "R"]);
  });

  it("Start, Center, End: counter-clockwise to the end RAY (end point need not be on the arc)", () => {
    const { done } = run("arc", ["2,0", "C", "0,0", "0,-5"], open);
    expect(done.arc.radius).toBeCloseTo(2, 9);
    expect(done.arc.sweepDeg).toBeCloseTo(90, 9);
    near(done.points.at(-1), { x: 0, y: -2 });
    expect(done.arc.length).toBeCloseTo(Math.PI, 9);
    expect(done.arc.chord).toBeCloseTo(2 * Math.SQRT2, 9);
    expect(done.summary).toBe("Arc R 2.000 m · 90.000° CCW · length 3.142 m · chord 2.828 m · centre 0.000, 0.000");
  });

  it("Ctrl switches the direction (clockwise the long way round)", () => {
    const { done } = run("arc", ["2,0", "C", "0,0", { x: 0, y: -5, ctrl: true }], open);
    expect(done.arc.sweepDeg).toBeCloseTo(-270, 9);
    expect(done.arc.direction).toBe("cw");
    expect(done.arc.length).toBeCloseTo(3 * Math.PI, 9);
    near(done.points.at(-1), { x: 0, y: -2 });
  });

  it("Start, Center, Angle: + = counter-clockwise, − = clockwise", () => {
    near(run("arc", ["2,0", "C", "0,0", "A", "90"], open).done.points.at(-1), { x: 0, y: -2 });
    const cw = run("arc", ["2,0", "C", "0,0", "A", "-90"], open).done;
    near(cw.points.at(-1), { x: 0, y: 2 });
    expect(cw.arc.direction).toBe("cw");
    expect(draftTyped(feed(createDraft("arc"), ["2,0", "C", "0,0", "A"]).state, "0").error).toBeTruthy();
  });

  it("Start, Center, Length: the CHORD; + = minor arc, − = major arc, longer than the diameter = error", () => {
    const minor = run("arc", ["2,0", "C", "0,0", "L", "2"], open).done;
    expect(minor.arc.includedDeg).toBeCloseTo(60, 9);
    near(minor.points.at(-1), { x: 1, y: -Math.sqrt(3) });
    expect(minor.arc.chord).toBeCloseTo(2, 9);
    const major = run("arc", ["2,0", "C", "0,0", "L", "-2"], open).done;
    expect(major.arc.sweepDeg).toBeCloseTo(300, 9);
    near(major.points.at(-1), { x: 1, y: Math.sqrt(3) });
    const s = feed(createDraft("arc"), ["2,0", "C", "0,0", "L"]).state;
    expect(draftTyped(s, "5").error).toMatch(/longer than the diameter/);
  });

  it("Start, End, Angle: centre from the chord and the included angle", () => {
    const ccw = run("arc", ["0,0", "E", "2,0", "A", "90"], open).done;
    near(ccw.arc.center, { x: 1, y: -1 });
    expect(ccw.arc.radius).toBeCloseTo(Math.SQRT2, 9);
    expect(ccw.arc.sweepDeg).toBeCloseTo(90, 9);
    // the arc passes below the chord on screen (plan y > 0) at its middle
    expect(Math.max(...ccw.points.map((p) => p.y))).toBeCloseTo(Math.SQRT2 - 1, 2);
    const cw = run("arc", ["0,0", "E", "2,0", "A", "-90"], open).done;
    near(cw.arc.center, { x: 1, y: 1 });
    near(cw.points.at(-1), { x: 2, y: 0 });
  });

  it("Start, End, Radius: + = minor, − = major, too small = error", () => {
    const half = run("arc", ["0,0", "E", "2,0", "R", "1"], open).done;
    near(half.arc.center, { x: 1, y: 0 });
    expect(half.arc.sweepDeg).toBeCloseTo(180, 9);
    const major = run("arc", ["0,0", "E", "2,0", "R", "-1.25"], open).done;
    const minorDeg = (2 * Math.asin(0.8) * 180) / Math.PI;
    expect(major.arc.sweepDeg).toBeCloseTo(360 - minorDeg, 9);
    expect(major.arc.radius).toBeCloseTo(1.25, 9);
    expect(major.arc.length).toBeCloseTo((1.25 * (360 - minorDeg) * Math.PI) / 180, 9);
    near(major.points.at(-1), { x: 2, y: 0 });
    const s = feed(createDraft("arc"), ["0,0", "E", "2,0", "R"]).state;
    expect(draftTyped(s, "0.5").error).toMatch(/too small/);
  });

  it("Start, End, Direction: the direction is the tangent at the start point", () => {
    const { done } = run("arc", ["0,0", "E", "4,0", "D", "90"], open);
    near(done.arc.center, { x: 2, y: 0 });
    expect(done.arc.radius).toBeCloseTo(2, 9);
    expect(done.arc.sweepDeg).toBeCloseTo(-180, 9); // leaves upward, curls right = clockwise
    const picked = run("arc", ["0,0", "E", "4,0", "D", { x: 0, y: -3 }], open).done;
    expect(picked.arc.radius).toBeCloseTo(2, 9);
    expect(draftTyped(feed(createDraft("arc"), ["0,0", "E", "4,0", "D"]).state, "0").error).toMatch(/straight ahead/);
  });

  it("Start, End, Center: counter-clockwise from the start to the ray through the end", () => {
    const { done } = run("arc", ["2,0", "E", "0,-5", "0,0"], open);
    expect(done.arc.radius).toBeCloseTo(2, 9);
    near(done.points.at(-1), { x: 0, y: -2 });
  });

  it("method presets answer the options for you and match typing them", () => {
    const typed = run("arc", ["0,0", "E", "2,0", "R", "-1.25"], open).done;
    const preset = feed(createDraft("arc", { method: "ser", closedOnly: false }), ["0,0", "2,0", "-1.25"]).done;
    expect(preset).toEqual(typed);
    const cse = feed(createDraft("arc", { method: "cse", closedOnly: false }), ["0,0", "2,0", "-5,0"]).done;
    expect(cse.arc.sweepDeg).toBeCloseTo(180, 9);
    near(cse.points.at(-1), { x: -2, y: 0 });
    const csa = feed(createDraft("arc", { method: "csa", closedOnly: false }), ["0,0", "0,-3", "90"]).done;
    near(csa.points.at(-1), { x: -3, y: 0 });
    const csl = feed(createDraft("arc", { method: "csl", closedOnly: false }), ["0,0", "3,0", "3"]).done;
    expect(csl.arc.includedDeg).toBeCloseTo(60, 9);
    const sca = feed(createDraft("arc", { method: "sca", closedOnly: false }), ["2,0", "0,0", "90"]).done;
    near(sca.points.at(-1), { x: 0, y: -2 });
    const sed = feed(createDraft("arc", { method: "sed", closedOnly: false }), ["0,0", "4,0", "90"]).done;
    expect(sed.arc.radius).toBeCloseTo(2, 9);
  });

  it("undo after a preset step goes back to the previous point, not into the preset", () => {
    let s = createDraft("arc", { method: "sce" });
    s = draftTyped(s, "2,0").state;
    expect(s.step).toBe("center"); // "C" answered for you
    const back = draftUndo(s);
    expect(back.step).toBe("start");
    expect(back.points).toEqual([]);
  });

  it("Continue: Enter at the first prompt draws tangent to the last line/arc", () => {
    const cont = { point: { x: 4, y: 0 }, tangentDeg: 0 };
    let s = createDraft("arc", { continueFrom: cont, closedOnly: false });
    expect(draftPrompt(s).text).toContain("Enter = continue");
    s = draftTyped(s, "").state;
    expect(s.step).toBe("cont");
    const { done } = draftClick(s, { x: 4, y: -4 });
    expect(done.arc.radius).toBeCloseTo(2, 9);
    near(done.arc.center, { x: 4, y: -2 });
    expect(Math.abs(done.arc.sweepDeg)).toBeCloseTo(180, 9);
    const viaMethod = createDraft("arc", { method: "cont", continueFrom: cont });
    expect(viaMethod.step).toBe("cont");
    expect(draftTyped(createDraft("arc"), "").error).toMatch(/Nothing to continue/);
  });

  it("the tail of a finished arc or open polyline is what Continue carries on from", () => {
    const a = run("arc", ["2,0", "C", "0,0", "0,-5"], open).done;
    const t = draftTail(a);
    near(t.point, { x: 0, y: -2 });
    expect(t.tangentDeg).toBeCloseTo(180, 9); // CCW at the top of the circle runs left
    const pl = run("pline", ["0,0", "4,0"], open);
    const fin = draftTyped(pl.state, "");
    expect(draftTail(fin.done)).toEqual({ point: { x: 4, y: 0 }, tangentDeg: 0 });
    expect(draftTail(run("rect", ["0,0", "2,2"]).done)).toBeNull();
  });

  it("closed by its chord: area of the circular segment", () => {
    const { done } = run("arc", ["0,0", "E", "2,0", "R", "1"]);
    expect(done.closed).toBe(true);
    expect(done.arc.area).toBeCloseTo(Math.PI / 2, 9);
    expect(area(done.points)).toBeCloseTo(Math.PI / 2, 2);
  });

  it("preview shows the live radius and angle at the centre", () => {
    const s = feed(createDraft("arc"), ["2,0", "C", "0,0"]).state;
    const p = draftPreview(s, { x: 0, y: -5 });
    expect(p.labels.at(-1)).toMatchObject({ x: 0, y: 0, text: "R 2.000 m · 90.000°" });
    const flipped = draftPreview(s, { x: 0, y: -5 }, { ctrl: true });
    expect(flipped.labels.at(-1).text).toBe("R 2.000 m · 270.000°");
  });
});

describe("ELLIPSE — Axis-End, Center, Rotation, Elliptical Arc", () => {
  it("Axis, End is the default: two ends of one axis, then the other semi-axis", () => {
    const s = createDraft("ellipse");
    expect(draftPrompt(s).text).toBe("Specify axis endpoint of ellipse or");
    expect(draftPrompt(s).options.map((o) => o.key)).toEqual(["A", "C"]);
    const { done } = run("ellipse", ["0,0", "6,0", "2"]);
    near(done.ellipse.center, { x: 3, y: 0 });
    expect(done.ellipse.majorRadius).toBe(3);
    expect(done.ellipse.minorRadius).toBe(2);
    expect(done.ellipse.area).toBeCloseTo(6 * Math.PI, 9);
    expect(done.ellipse.perimeter).toBeCloseTo(15.865439589, 6); // exact value 15.8654395893
    expect(done.ellipse.axisAligned).toBe(true);
    expect(done.ellipse).toMatchObject({ rx: 3, ry: 2 });
  });

  it("the first axis may be the minor one; the major axis is reported correctly", () => {
    const { done } = run("ellipse", ["C", "0,0", "0,-2", "3"]);
    expect(done.ellipse.majorRadius).toBe(3);
    expect(done.ellipse.minorRadius).toBe(2);
    expect(done.ellipse.majorAxisDeg).toBeCloseTo(0, 9);
    expect(done.ellipse).toMatchObject({ rx: 3, ry: 2, axisAligned: true });
    const tilted = run("ellipse", ["C", "0,0", "3<30", "1"]).done;
    expect(tilted.ellipse.axisAligned).toBe(false);
    expect(tilted.ellipse.majorAxisDeg).toBeCloseTo(30, 6); // the typed 3<30 point is stored to 1e-9 m
  });

  it("Rotation: other semi-axis = first × cos(angle), 0 to 89.4°", () => {
    const { done } = run("ellipse", ["0,0", "4,0", "R", "60"]);
    expect(done.ellipse.minorRadius).toBeCloseTo(1, 9);
    expect(done.summary).toContain("4.000 × 2.000 m");
    expect(run("ellipse", ["0,0", "4,0", "R", "0"]).done.ellipse.minorRadius).toBeCloseTo(2, 9);
    const s = feed(createDraft("ellipse"), ["0,0", "4,0", "R"]).state;
    expect(draftTyped(s, "89.5").error).toMatch(/0 to 89.4/);
  });

  it("Elliptical arc, Angle mode: from the first axis, counter-clockwise", () => {
    const { done } = run("ellipse", ["A", "C", "0,0", "3,0", "2", "0", "90"], open);
    near(done.points[0], { x: 3, y: 0 });
    near(done.points.at(-1), { x: 0, y: -2 });
    expect(done.ellipse.arcLength).toBeCloseTo(15.8654395893 / 4, 6);
    expect(done.summary).toContain("90.000° (parameter) CCW");
    // A true angle of 45° ends ON the 45° ray (x = -y)
    const ray = run("ellipse", ["A", "C", "0,0", "3,0", "2", "0", "45"], open).done.points.at(-1);
    expect(ray.x).toBeCloseTo(-ray.y, 6);
    expect(ray.x).toBeCloseTo(6 / Math.sqrt(13), 6);
  });

  it("Parameter mode uses p(u) = c + a·cos u + b·sin u", () => {
    const { done } = run("ellipse", ["A", "C", "0,0", "3,0", "2", "0", "P", "45"], open);
    near(done.points.at(-1), { x: 3 * Math.SQRT1_2, y: -2 * Math.SQRT1_2 });
  });

  it("Included angle; negative runs clockwise", () => {
    const inc = run("ellipse", ["A", "C", "0,0", "3,0", "2", "0", "I", "90"], open).done;
    near(inc.points.at(-1), { x: 0, y: -2 });
    const cw = run("ellipse", ["A", "C", "0,0", "3,0", "2", "0", "I", "-90"], open).done;
    near(cw.points.at(-1), { x: 0, y: 2 });
    expect(cw.ellipse.sweepParamDeg).toBeCloseTo(-90, 9);
  });

  it("closed by its chord: area of the elliptical segment (ab/2)(Δ − sin Δ)", () => {
    const { done } = feed(createDraft("ellipse", { method: "arc" }), ["C", "0,0", "3,0", "2", "0", "90"]);
    expect(done.closed).toBe(true);
    expect(done.ellipse.area).toBeCloseTo(3 * (Math.PI / 2 - 1), 9);
    expect(area(done.points)).toBeCloseTo(3 * (Math.PI / 2 - 1), 1);
  });

  it("method presets", () => {
    expect(createDraft("ellipse", { method: "center" }).step).toBe("center");
    expect(createDraft("ellipse", { method: "axis" }).step).toBe("first");
    const arcMode = createDraft("ellipse", { method: "arc" });
    expect(arcMode.eArc).toBe(true);
    expect(draftPrompt(arcMode).text).toBe("Specify axis endpoint of elliptical arc or");
  });
});

describe("POLYGON — Center (inscribed / circumscribed) and Edge", () => {
  it("AutoCAD prompt order: sides → center or [Edge] → [Inscribed/Circumscribed] → radius", () => {
    let s = createDraft("polygon");
    expect(draftPrompt(s).text).toBe("Enter number of sides <6>");
    s = draftTyped(s, "5").state;
    expect(draftPrompt(s).options.map((o) => o.key)).toEqual(["E"]);
    s = draftTyped(s, "0,0").state;
    expect(draftPrompt(s).options.map((o) => o.key)).toEqual(["I", "C"]);
    s = draftTyped(s, "C").state;
    expect(draftPrompt(s).text).toContain("circumscribed");
  });

  it("measurements: side, circumradius, apothem, perimeter, area", () => {
    const { done } = run("polygon", ["6", "E", "0,0", "2,0"]);
    expect(done.polygon).toMatchObject({ sides: 6, side: 2, circumradius: 2, perimeter: 12, method: "edge" });
    expect(done.polygon.apothem).toBeCloseTo(Math.sqrt(3), 9);
    expect(done.polygon.area).toBeCloseTo(6 * Math.sqrt(3), 9);
    expect(area(done.points)).toBeCloseTo(6 * Math.sqrt(3), 6); // vertices are stored to 1e-9 m
    expect(done.summary).toBe("Polygon 6 sides (edge) · side 2.000 m · R 2.000 m · apothem 1.732 m · perimeter 12.000 m · area 10.392 m²");
  });

  it("Edge builds counter-clockwise from the first to the second point (left-to-right edge → polygon above)", () => {
    const { done } = run("polygon", ["4", "E", "0,0", "3,0"]);
    expect(done.points).toHaveLength(4);
    near(done.points[2], { x: 3, y: -3 });
    near(done.points[3], { x: 0, y: -3 });
    for (const p of done.points) expect(p.y).toBeLessThanOrEqual(1e-9);
    const flipped = run("polygon", ["4", "E", "3,0", "0,0"]).done;
    for (const p of flipped.points) expect(p.y).toBeGreaterThanOrEqual(-1e-9);
  });

  it("Edge length can be typed as a distance along the cursor", () => {
    const { done } = run("polygon", ["3", "E", "0,0", { typed: "2", cursorAngleDeg: 0 }]);
    expect(done.polygon.side).toBeCloseTo(2, 9);
    expect(done.polygon.area).toBeCloseTo(Math.sqrt(3), 9);
  });

  it("circumscribed: the typed radius is the apothem", () => {
    const { done } = run("polygon", ["4", "0,0", "C", "1"]);
    expect(done.polygon.apothem).toBeCloseTo(1, 9);
    expect(done.polygon.side).toBeCloseTo(2, 9);
    expect(done.polygon.area).toBeCloseTo(4, 9);
    // typed → bottom edge level: the square is axis-aligned
    const ys = done.points.map((p) => p.y).sort((a, b) => a - b);
    expect(ys[0]).toBeCloseTo(-1, 9);
    expect(ys[3]).toBeCloseTo(1, 9);
  });

  it("a typed radius levels the bottom edge for odd sides too (vertex on top)", () => {
    const { done } = run("polygon", ["5", "0,0", "I", "2"]);
    const top = done.points.reduce((m, p) => (p.y < m.y ? p : m));
    near(top, { x: 0, y: -2 });
  });

  it("method presets: inscribed, circumscribed, edge (a first click starts the edge)", () => {
    const ins = feed(createDraft("polygon", { method: "inscribed" }), ["4", "0,0", "2"]).done;
    for (const p of ins.points) expect(d(p, { x: 0, y: 0 })).toBeCloseTo(2, 6);
    const circ = feed(createDraft("polygon", { method: "circumscribed" }), ["4", "0,0", "1"]).done;
    expect(circ.polygon.side).toBeCloseTo(2, 9);
    const edge = feed(createDraft("polygon", { method: "edge" }), ["4", "0,0", "3,0"]).done;
    expect(edge.polygon.area).toBeCloseTo(9, 9);
    const clicked = feed(createDraft("polygon", { method: "edge" }), [{ x: 0, y: 0 }, { x: 3, y: 0 }]).done;
    expect(clicked.polygon.sides).toBe(6); // default sides kept
    expect(clicked.polygon.area).toBeCloseTo(1.5 * Math.sqrt(3) * 9, 9); // hexagon, side 3
  });
});
