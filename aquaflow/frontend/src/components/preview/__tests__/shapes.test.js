import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  SHAPES, SHAPE_KINDS, SHAPE_MAX_M, SHAPE_MIN_M, countShapes, normalizeShape, resizeShape, setShapeField,
  shapeGeometry, shapeKey, shapeOf, shapeSize, shapeSpec,
} from "../shapes";
import { SceneGraph } from "../editor/sceneGraph";

const box3 = (geo) => { geo.computeBoundingBox(); return geo.boundingBox; };

describe("shapes: geometry from nothing", () => {
  it("offers box, slab, wall, column, ball, cone and stairs, each with sizes in metres", () => {
    expect(SHAPE_KINDS).toEqual(["box", "slab", "wall", "cylinder", "sphere", "cone", "stairs"]);
    for (const kind of SHAPE_KINDS) {
      const spec = shapeSpec(kind, 2);
      expect(spec.type).toBe("model");
      expect(spec.name).toBe(`${SHAPES[kind].label} 2`);
      expect(spec.props.assetId).toBeUndefined();
      expect(normalizeShape(spec.props.primitive)).toEqual(spec.props.primitive);
      expect(SHAPES[kind].hint).toBeTruthy();
    }
    expect(shapeSpec("teapot")).toBeNull();
  });

  it("stands on the ground: the origin is the centre of the base, and the outline is the typed size", () => {
    for (const kind of SHAPE_KINDS) {
      const shape = normalizeShape({ kind, ...SHAPES[kind].defaults });
      const b = box3(shapeGeometry(THREE, shape)), size = shapeSize(shape);
      expect(b.min.y).toBeCloseTo(0, 5);
      expect(b.max.y).toBeCloseTo(size.y, 4);
      expect(b.max.x - b.min.x).toBeCloseTo(size.x, 3);
      expect(b.max.z - b.min.z).toBeCloseTo(size.z, 3);
      expect((b.min.x + b.max.x) / 2).toBeCloseTo(0, 4);
      expect((b.min.z + b.max.z) / 2).toBeCloseTo(0, 4);
    }
  });

  it("box, wall and stairs take the numbers that were typed", () => {
    expect(shapeSize({ kind: "box", width: 2, depth: 3, height: 4 })).toEqual({ x: 2, y: 4, z: 3 });
    expect(shapeSize({ kind: "wall", length: 6, height: 2.5, thickness: 0.25 })).toEqual({ x: 6, y: 2.5, z: 0.25 });
    expect(shapeSize({ kind: "cylinder", radius: 0.4, height: 3 })).toEqual({ x: 0.8, y: 3, z: 0.8 });
    const stairs = { kind: "stairs", width: 2, rise: 0.15, run: 0.3, steps: 10 };
    expect(shapeSize(stairs)).toEqual({ x: 2, y: 1.5, z: 3 });
    // The lowest step is at the front (+Z): nothing is higher than one step there, the top is at the back.
    const pos = shapeGeometry(THREE, stairs).attributes.position;
    let frontTop = 0, backTop = 0;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getZ(i) > 1.5 - 0.29) frontTop = Math.max(frontTop, pos.getY(i));
      if (pos.getZ(i) < -1.5 + 0.29) backTop = Math.max(backTop, pos.getY(i));
    }
    expect(frontTop).toBeCloseTo(0.15, 5);
    expect(backTop).toBeCloseTo(1.5, 5);
  });

  it("keeps sizes inside the limits and repairs a damaged shape", () => {
    expect(normalizeShape({ kind: "box", width: -3, depth: "x", height: 1e9 })).toEqual({ kind: "box", width: 1, depth: 1, height: SHAPE_MAX_M });
    expect(normalizeShape({ kind: "stairs", steps: 7.6 }).steps).toBe(8);
    expect(normalizeShape({ kind: "stairs", steps: 1e6 }).steps).toBe(200);
    expect(normalizeShape({ kind: "teapot" })).toBeNull();
    expect(normalizeShape(null)).toBeNull();
    expect(setShapeField({ kind: "box", width: 1, depth: 1, height: 1 }, "width", 0.001).width).toBe(SHAPE_MIN_M);
    expect(setShapeField({ kind: "box", width: 1, depth: 1, height: 1 }, "width", "abc").width).toBe(1);
    expect(setShapeField({ kind: "box", width: 1, depth: 1, height: 1 }, "height", 2.5)).toEqual({ kind: "box", width: 1, depth: 1, height: 2.5 });
  });

  it("a node with a model file is not a shape", () => {
    expect(shapeOf({ primitive: { kind: "box" } }).kind).toBe("box");
    expect(shapeOf({ assetId: "venue:tree", primitive: { kind: "box" } })).toBeNull();
    expect(shapeOf({})).toBeNull();
  });

  it("the size tool changes the sizes in metres: one side, both level sides of a round shape, or all", () => {
    const box = { kind: "box", width: 1, depth: 2, height: 3 };
    expect(resizeShape(box, "x", 2)).toEqual({ kind: "box", width: 2, depth: 2, height: 3 });
    expect(resizeShape(box, "y", 0.5)).toEqual({ kind: "box", width: 1, depth: 2, height: 1.5 });
    expect(resizeShape(box, "xyz", 2)).toEqual({ kind: "box", width: 2, depth: 4, height: 6 });
    expect(resizeShape({ kind: "cylinder", radius: 0.5, height: 2 }, "z", 2)).toEqual({ kind: "cylinder", radius: 1, height: 2 });
    expect(resizeShape({ kind: "sphere", radius: 0.5 }, "y", 3)).toEqual({ kind: "sphere", radius: 1.5 });
    // Stairs keep their number of steps; the steps get higher or deeper.
    expect(resizeShape({ kind: "stairs", width: 1, rise: 0.2, run: 0.3, steps: 5 }, "xyz", 2)).toEqual({ kind: "stairs", width: 2, rise: 0.4, run: 0.6, steps: 5 });
    // SHIFT: the changed sizes land on the 10 cm raster.
    expect(resizeShape(box, "x", 1.234, { snap: 0.1 }).width).toBeCloseTo(1.2, 9);
    expect(resizeShape(box, "x", 0.01, { snap: 0.1 }).width).toBeCloseTo(0.1, 9);
    expect(resizeShape(box, "x", -1)).toEqual(box);
  });

  it("names the next shape by how many of its kind the scene holds", () => {
    const graph = new SceneGraph();
    graph.add({ type: "model", props: { primitive: { kind: "box" } } });
    graph.add({ type: "model", props: { primitive: { kind: "box" } } });
    graph.add({ type: "model", props: { assetId: "venue:tree" } });
    expect(countShapes(graph, "box")).toBe(2);
    expect(countShapes(graph, "wall")).toBe(0);
  });

  it("the key changes exactly when a size changes", () => {
    const a = { kind: "box", width: 1, depth: 1, height: 1 };
    expect(shapeKey(a)).toBe(shapeKey({ ...a }));
    expect(shapeKey(a)).not.toBe(shapeKey({ ...a, height: 1.01 }));
    expect(shapeKey(a)).not.toBe(shapeKey({ kind: "slab", width: 1, depth: 1, thickness: 1 }));
  });
});
