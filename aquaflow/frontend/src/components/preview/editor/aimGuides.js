// Arcs of the jumping jets in Edit: a line along the water's path and a ring where it lands.
// Green lands in a pool, red on the land. They show the direction even while no pattern plays.
import { NODE_TYPES } from "./sceneGraph";
import { isJumpingJet, jetArc, landsInPool, poolsOf } from "../../../engineering/jetAim";

const IN = 0x3ddc84, OUT = 0xff5a4a;

/** The fixture a graph node stands for, with its present place and turn on the plan. */
export function fixtureOfNode(graph, node, frame) {
  const p = graph.worldPosition(node.id), plan = frame?.toPlan ? frame.toPlan(p) : { x: p.x, y: p.z };
  const m = graph.worldMatrix(node.id);
  return { id: node.id, type: node.props.engineeringType || node.props.nozzleType, label: node.name, x: plan.x, y: plan.y, z: p.y,
    // World x axis of the node on the plan (x, z).
    rotation: Math.atan2(m[8], m[0]) * 180 / Math.PI, engineering: node.props.engineering || {} };
}

export class AimGuides {
  constructor(THREE) { this.T = THREE; this.group = new THREE.Group(); this.group.name = "aim-guides"; }

  clear() {
    for (const o of [...this.group.children]) { o.geometry.dispose(); o.material.dispose(); this.group.remove(o); }
  }

  sync(graph, frame) {
    this.clear();
    const T = this.T, pools = poolsOf(frame?.getDesign?.() || {});
    for (const node of graph.byType(NODE_TYPES.NOZZLE)) {
      if (!graph.isVisible(node.id)) continue;
      const f = fixtureOfNode(graph, node, frame);
      if (!isJumpingJet(f)) continue;
      const selected = graph.selection.has(node.id);
      const color = landsInPool(f, pools) === false ? OUT : IN, a = f.rotation * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      const w = graph.worldPosition(node.id), arc = jetArc(f);
      const mat = () => new T.LineBasicMaterial({ color, transparent: true, opacity: selected ? 1 : 0.45, depthTest: false, toneMapped: false });
      const line = new T.Line(new T.BufferGeometry().setFromPoints(arc.map((p) => new T.Vector3(w.x + p.d * c, p.y, w.z + p.d * s))), mat());
      const end = arc.at(-1).d, ring = Array.from({ length: 25 }, (_, i) => {
        const q = i / 24 * Math.PI * 2;
        return new T.Vector3(w.x + end * c + 0.2 * Math.cos(q), 0.04, w.z + end * s + 0.2 * Math.sin(q));
      });
      const spot = new T.Line(new T.BufferGeometry().setFromPoints(ring), mat());
      for (const o of [line, spot]) { o.renderOrder = 9500; o.frustumCulled = false; this.group.add(o); }
    }
  }
}
