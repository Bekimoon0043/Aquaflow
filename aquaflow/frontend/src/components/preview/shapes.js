/**
 * shapes.js - simple shapes a designer builds a site from, with no model file: box, slab, wall,
 * column, ball, cone, stairs.
 *
 * A shape is a scene-graph node of type "model" whose props carry
 *   primitive: { kind, ...sizes in metres }
 * instead of an assetId. ModelLayer (modelLibrary.js) draws it, so the 3D view, the Studio look and
 * AquaFlow Render all show it. The origin is the centre of the base: a shape stands on the ground.
 *
 * Pure apart from shapeGeometry(T, ...), which is handed three.js like the other layers.
 */

/** Smallest and largest size a field takes, metres. */
export const SHAPE_MIN_M = 0.01;
export const SHAPE_MAX_M = 500;
export const SHAPE_MAX_STEPS = 200;

const m = (key, label, axis, hint) => ({ key, label, axis, unit: "m", hint });

/**
 * The shapes, in the order the Library shows them. fields: what the Inspector lets the designer type;
 * axis: the handle of the size tool that changes the field ("x" | "y" | "z"; "xz" = both level axes).
 */
export const SHAPES = {
  box: {
    label: "Box", hint: "A block: plinth, bench, planter, simple building",
    fields: [m("width", "Width", "x"), m("depth", "Depth", "z"), m("height", "Height", "y")],
    defaults: { width: 1, depth: 1, height: 1 },
  },
  slab: {
    label: "Slab", hint: "A flat plate: floor, deck, paving, pool surround",
    fields: [m("width", "Width", "x"), m("depth", "Depth", "z"), m("thickness", "Thickness", "y")],
    defaults: { width: 4, depth: 4, thickness: 0.15 },
  },
  wall: {
    label: "Wall", hint: "A straight wall: turn it with the Turn tool",
    fields: [m("length", "Length", "x"), m("height", "Height", "y"), m("thickness", "Thickness", "z")],
    defaults: { length: 4, height: 2.4, thickness: 0.2 },
  },
  cylinder: {
    label: "Column", hint: "A round column, drum or pedestal",
    fields: [m("radius", "Radius", "xz"), m("height", "Height", "y")],
    defaults: { radius: 0.5, height: 2 },
  },
  sphere: {
    label: "Ball", hint: "A ball resting on the ground",
    fields: [m("radius", "Radius", "xyz")],
    defaults: { radius: 0.5 },
  },
  cone: {
    label: "Cone", hint: "A cone or spire with a round base",
    fields: [m("radius", "Radius", "xz"), m("height", "Height", "y")],
    defaults: { radius: 0.5, height: 1.5 },
  },
  stairs: {
    label: "Stairs", hint: "Solid steps. They climb away from the low front edge",
    fields: [m("width", "Width", "x"), m("rise", "Step height", "y", "Height of one step"), m("run", "Step depth", "z", "Depth of one step, front to back"),
      { key: "steps", label: "Steps", axis: null, unit: "", integer: true, hint: "How many steps" }],
    defaults: { width: 1.5, rise: 0.17, run: 0.3, steps: 6 },
  },
};

export const SHAPE_KINDS = Object.keys(SHAPES);

const clampField = (field, value, fallback) => {
  const v = Number(value);
  if (!Number.isFinite(v) || v <= 0) return fallback;
  if (field.integer) return Math.max(1, Math.min(SHAPE_MAX_STEPS, Math.round(v)));
  return Math.max(SHAPE_MIN_M, Math.min(SHAPE_MAX_M, v));
};

/** A complete, valid primitive ({ kind, every size }), or null when it is not a shape AquaFlow knows. */
export function normalizeShape(primitive) {
  const def = primitive && typeof primitive === "object" ? SHAPES[primitive.kind] : null;
  if (!def) return null;
  const out = { kind: primitive.kind };
  for (const field of def.fields) out[field.key] = clampField(field, primitive[field.key], def.defaults[field.key]);
  return out;
}

/** The shape of a node's props, or null: a node with an assetId is a model file, not a shape. */
export function shapeOf(props) {
  if (!props || props.assetId) return null;
  return normalizeShape(props.primitive);
}

/** One size of a shape changed to a typed value (kept inside the limits). Returns a new primitive. */
export function setShapeField(primitive, key, value) {
  const shape = normalizeShape(primitive);
  if (!shape) return primitive;
  const field = SHAPES[shape.kind].fields.find((f) => f.key === key);
  if (!field) return shape;
  return { ...shape, [key]: clampField(field, value, shape[key]) };
}

/** Outer size of the shape in its own axes, metres: { x, y, z }. */
export function shapeSize(primitive) {
  const s = normalizeShape(primitive);
  if (!s) return { x: 0, y: 0, z: 0 };
  switch (s.kind) {
    case "box": return { x: s.width, y: s.height, z: s.depth };
    case "slab": return { x: s.width, y: s.thickness, z: s.depth };
    case "wall": return { x: s.length, y: s.height, z: s.thickness };
    case "cylinder": case "cone": return { x: s.radius * 2, y: s.height, z: s.radius * 2 };
    case "sphere": return { x: s.radius * 2, y: s.radius * 2, z: s.radius * 2 };
    case "stairs": return { x: s.width, y: s.rise * s.steps, z: s.run * s.steps };
    default: return { x: 0, y: 0, z: 0 };
  }
}

/**
 * The size tool on a shape: the handle of one axis ("x" | "y" | "z"), or the middle handle ("xyz",
 * every size together), stretches the shape by `factor`. The sizes in metres change, not a scale,
 * so the numbers in the Inspector stay the true size and a round shape stays round. The changed sizes
 * are rounded to the millimetre, or to `snap` (metres) when given. Returns a new primitive.
 */
export function resizeShape(primitive, axis, factor, { snap = 0 } = {}) {
  const shape = normalizeShape(primitive);
  const f = Number(factor);
  if (!shape || !Number.isFinite(f) || f <= 0) return shape || primitive;
  const out = { ...shape };
  for (const field of SHAPES[shape.kind].fields) {
    if (!field.axis) continue;                                   // the number of steps is not a length
    if (axis !== "xyz" && !field.axis.includes(axis)) continue;
    let v = shape[field.key] * f;
    // To the millimetre, so the Inspector shows 4.254 and not 4.253688656224332; SHIFT rounds to `snap`.
    v = snap > 0 ? Math.max(snap, Math.round(v / snap) * snap) : Math.round(v * 1000) / 1000;
    out[field.key] = clampField(field, v, shape[field.key]);
  }
  return out;
}

/** Text that changes exactly when the drawn shape changes. */
export function shapeKey(primitive) {
  const s = normalizeShape(primitive);
  return s ? SHAPES[s.kind].fields.map((f) => s[f.key]).join(",") + "|" + s.kind : "";
}

/** The node spec of a new shape, ready for SceneEditor.dropAt / placeNode. */
export function shapeSpec(kind, index = 0) {
  const def = SHAPES[kind];
  if (!def) return null;
  return {
    type: "model",                                               // NODE_TYPES.MODEL (sceneGraph.js)
    name: index > 0 ? `${def.label} ${index}` : def.label,
    props: { primitive: { kind, ...def.defaults } },
  };
}

/** How many shapes of this kind the graph already holds (for the name of the next one). */
export function countShapes(graph, kind) {
  let n = 0;
  for (const node of graph?.nodes?.values?.() || []) if (shapeOf(node.props)?.kind === kind) n += 1;
  return n;
}

const ROUND_SEGMENTS = 48;

/**
 * The shape as three.js geometry, origin at the centre of its base, +Y up.
 * Box, slab and wall are X by Y by Z blocks. Stairs are one solid: the lowest step at +Z (the
 * front), climbing towards -Z.
 */
export function shapeGeometry(T, primitive) {
  const s = normalizeShape(primitive);
  if (!s) return null;
  const size = shapeSize(s);
  let geo;
  switch (s.kind) {
    case "cylinder":
      geo = new T.CylinderGeometry(s.radius, s.radius, s.height, ROUND_SEGMENTS, 1);
      geo.translate(0, s.height / 2, 0);
      break;
    case "cone":
      geo = new T.ConeGeometry(s.radius, s.height, ROUND_SEGMENTS, 1);
      geo.translate(0, s.height / 2, 0);
      break;
    case "sphere":
      geo = new T.SphereGeometry(s.radius, ROUND_SEGMENTS, 32);
      geo.translate(0, s.radius, 0);
      break;
    case "stairs": {
      // The side profile (depth along the profile's x, height along its y), pulled out across the width.
      const profile = new T.Shape();
      profile.moveTo(0, 0);
      for (let i = 0; i < s.steps; i++) {
        profile.lineTo(i * s.run, (i + 1) * s.rise);
        profile.lineTo((i + 1) * s.run, (i + 1) * s.rise);
      }
      profile.lineTo(s.steps * s.run, 0);
      profile.closePath();
      geo = new T.ExtrudeGeometry(profile, { depth: s.width, bevelEnabled: false, steps: 1 });
      // Profile x → world -Z (climbing away from the front), the pull → world X; then centre the base.
      geo.rotateY(Math.PI / 2);
      geo.translate(-s.width / 2, 0, size.z / 2);
      break;
    }
    default:
      geo = new T.BoxGeometry(size.x, size.y, size.z);
      geo.translate(0, size.y / 2, 0);
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}
