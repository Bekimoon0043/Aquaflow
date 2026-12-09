// @vitest-environment jsdom
/**
 * AutoCAD ARC / ELLIPSE / POLYGON methods in the real 2D designer: the "AutoCAD method…"
 * picker under the shape grid starts a command with its options answered, the command line
 * takes the rest, and the basin gets the exact geometry. Driven only by the picker and keys.
 */
import { describe, it, expect, afterEach } from "vitest";
import { mountDesigner as mountBase, cleanup, act, fireEvent } from "./designerHarness";
import useProjectStore from "../../../../store/projectStore";

async function mountDesigner() {
  useProjectStore.getState().setActivePanel("geometry");
  const d = await mountBase();
  await d.settle();
  return d;
}
afterEach(() => cleanup());

async function type(d, text) {
  for (const ch of text) await d.key(ch);
  await d.key("Enter");
}
async function pickMethod(d, value) {
  const select = d.container.querySelector('select[aria-label="AutoCAD drawing method"]');
  await act(async () => { fireEvent.change(select, { target: { value } }); });
}

describe("AutoCAD methods in the designer", () => {
  it("the picker lists every arc, ellipse and polygon method", async () => {
    const d = await mountDesigner();
    const select = d.container.querySelector('select[aria-label="AutoCAD drawing method"]');
    expect(select).toBeTruthy();
    const labels = [...select.querySelectorAll("option")].map((o) => o.textContent);
    expect(labels).toContain("Start, End, Radius");
    expect(labels).toContain("Center, Start, Length");
    expect(labels).toContain("Elliptical Arc");
    expect(labels).toContain("Edge");
    expect(select.querySelectorAll("option")).toHaveLength(1 + 11 + 3 + 3);
  });

  it("Ellipse ▸ Center makes an exact elliptical basin (not a 72-sided outline)", async () => {
    const d = await mountDesigner();
    await pickMethod(d, "ellipse:center");
    expect(d.container.textContent).toContain("Specify center of ellipse");
    await type(d, "10,8");
    await type(d, "@5,0");
    await type(d, "3");
    await d.settle();
    const g = d.store.getState().geometry;
    expect(g).toEqual({ type: "ellipse", center: { x: 10, y: 8 }, rx: 5, ry: 3 });
    expect(d.store.getState().poolType).toBe("elliptical");
    expect(d.container.textContent).toContain("Ellipse 10.000 × 6.000 m (major × minor) · area 47.124 m²");
  });

  it("Polygon ▸ Edge builds the polygon on the first edge, with its measurements", async () => {
    const d = await mountDesigner();
    await pickMethod(d, "polygon:edge");
    await type(d, "4");
    expect(d.container.textContent).toContain("Specify first endpoint of edge");
    await type(d, "2,10");
    await type(d, "@6,0");
    await d.settle();
    const g = d.store.getState().geometry;
    expect(g.type).toBe("freeform");
    expect(g.points).toEqual([{ x: 2, y: 10 }, { x: 8, y: 10 }, { x: 8, y: 4 }, { x: 2, y: 4 }]);
    expect(d.container.textContent).toContain("area 36.000 m²");
  });

  it("Arc ▸ Start, End, Radius with a negative radius draws the major arc, closed by its chord", async () => {
    const d = await mountDesigner();
    await pickMethod(d, "arc:ser");
    await type(d, "0,0");
    await type(d, "@4,0");
    expect(d.container.textContent).toContain("Specify radius of arc");
    await type(d, "-2.5");
    await d.settle();
    const g = d.store.getState().geometry;
    expect(g.type).toBe("freeform");
    const minor = 2 * Math.asin(0.8) * (180 / Math.PI);
    expect(d.container.textContent).toContain(`Arc R 2.500 m · ${(360 - minor).toFixed(3)}° CCW`);
  });
});
