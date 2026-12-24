// What the pool and ground tools draw into the editing view while the designer works: the corner
// points clicked so far, the outline they make with the pointer, and the outline of the pool or
// surface that is open in the panel. Lines only, always on top; nothing here is saved or rendered
// into a film (the tools clear it when they are put away).

const LIFT = 0.07;          // above the ground and the copings, so the lines never z-fight
const CIRCLE_SEGMENTS = 72;

/** The closed ring a draft makes, world {x, z} points: a rectangle, a circle or the clicked outline. */
export function draftRing(draft) {
  if (!draft) return [];
  const pts = draft.points || [], end = draft.hover || null;
  if (draft.shape === "rect") {
    const a = pts[0], b = pts[1] || end;
    if (!a || !b) return a ? [a] : [];
    return [{ x: a.x, z: a.z }, { x: b.x, z: a.z }, { x: b.x, z: b.z }, { x: a.x, z: b.z }];
  }
  if (draft.shape === "circle") {
    const c = pts[0], e = pts[1] || end;
    if (!c) return [];
    const r = Number.isFinite(draft.radius) ? draft.radius : e ? Math.hypot(e.x - c.x, e.z - c.z) : 0;
    if (!(r > 0)) return [c];
    return Array.from({ length: CIRCLE_SEGMENTS }, (_, i) => {
      const a = (i / CIRCLE_SEGMENTS) * Math.PI * 2;
      return { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r };
    });
  }
  return end ? [...pts, end] : [...pts];
}

export class SiteDraftLayer {
  /** @param T three.js  @param parent Object3D the lines are added to (the scene) */
  constructor(T, parent) {
    this.T = T;
    this.group = new T.Group();
    this.group.name = "Site drawing";
    this.group.renderOrder = 998;
    this._draft = new T.Group(); this._draft.name = "Draft outline";
    this._mark = new T.Group(); this._mark.name = "Selected outline";
    this.group.add(this._mark, this._draft);
    parent?.add(this.group);
  }

  _clear(g) {
    for (const c of [...g.children]) { g.remove(c); c.geometry?.dispose?.(); c.material?.dispose?.(); }
  }

  _line(ring, color, { closed = true, opacity = 1, y = LIFT } = {}) {
    const T = this.T, pos = [];
    for (const p of ring) pos.push(p.x, y, p.z);
    if (closed && ring.length > 2) pos.push(ring[0].x, y, ring[0].z);
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    const line = new T.Line(geo, new T.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, fog: false }));
    line.renderOrder = 998;
    return line;
  }

  _dots(points, color, size = 8, y = LIFT) {
    const T = this.T, pos = [];
    for (const p of points) pos.push(p.x, y, p.z);
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    const dots = new T.Points(geo, new T.PointsMaterial({ color, size, sizeAttenuation: false, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    dots.renderOrder = 999;
    return dots;
  }

  /**
   * The shape being drawn, or null for none.
   * draft: { shape: "rect" | "circle" | "outline", points: [{x, z}], hover: {x, z} | null, radius?, color? }
   */
  setDraft(draft) {
    this._clear(this._draft);
    if (!draft) return;
    const color = draft.color || 0x58c7ff, ring = draftRing(draft), pts = draft.points || [];
    if (ring.length >= 2) this._draft.add(this._line(ring, color, { closed: ring.length > 2 }));
    // Circle: the radius line from the centre to the pointer.
    if (draft.shape === "circle" && pts[0] && (pts[1] || draft.hover)) this._draft.add(this._line([pts[0], pts[1] || draft.hover], color, { closed: false, opacity: 0.55 }));
    if (pts.length) this._draft.add(this._dots(pts, 0xffffff));
    if (draft.hover) this._draft.add(this._dots([draft.hover], color, 10));
  }

  /** Outline of what is open in the panel (world {x, z} rings), or null. */
  setSelected(rings, color = 0xffd166) {
    this._clear(this._mark);
    for (const ring of rings || []) if (ring?.length >= 2) this._mark.add(this._line(ring, color, { opacity: 0.95, y: LIFT - 0.01 }));
  }

  dispose() {
    this._clear(this._draft); this._clear(this._mark);
    this.group.parent?.remove(this.group);
  }
}
