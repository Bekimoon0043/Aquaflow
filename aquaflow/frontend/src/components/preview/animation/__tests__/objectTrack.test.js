import { describe, it, expect } from "vitest";
import {
  addObjectKey, compileObjectTrack, copyObjectKey, copyTracks, eulerOfQuat, moveObjectKey, normalizeObjectTrack, normalizeObjectTracks,
  objectKeyAt, objectPathPolyline, poseAt, poseKey, pruneTracks, quatOfEuler, removeObjectKey, sampleObjectTrack, shiftObjectTrack,
  reframeObjectTrack, trackChannels, tracksEnd, updateObjectKey, withTrack,
} from "../objectTrack";
import { compose } from "../../editor/sceneGraph";

const P = (x, y, z) => ({ x, y, z });
const track = (keys, extra = {}) => ({ keys, ...extra });

describe("object track: keys", () => {
  it("sorts, drops what is not a key and keeps one key per time", () => {
    const t = normalizeObjectTrack(track([
      { t: 5, position: P(5, 0, 0) }, { t: 0, position: P(0, 0, 0) }, { t: -1, position: P(9, 9, 9) },
      { t: 2 }, { t: "x", position: P(1, 1, 1) }, { t: 5.0004, position: P(6, 0, 0) },
    ]));
    expect(t.keys.map((k) => k.t)).toEqual([0, 5.0004]);
    expect(t.keys[1].position).toEqual(P(6, 0, 0));
    expect(t.keys.every((k) => k.id && k.ease === "smooth")).toBe(true);
    expect(t.alongPath).toBe(false);
    expect(t.turnDeg).toBe(0);
  });

  it("gives repeated ids a new one", () => {
    const t = normalizeObjectTrack(track([{ id: "a", t: 0, position: P(0, 0, 0) }, { id: "a", t: 1, position: P(1, 0, 0) }]));
    expect(new Set(t.keys.map((k) => k.id)).size).toBe(2);
  });

  it("keeps a channel only when it is a usable value", () => {
    const [k] = normalizeObjectTrack(track([{ t: 0, position: P(1, 2, 3), rotation: { y: 90 }, scale: { x: 2, y: 2, z: 2 } }])).keys;
    expect(k.rotation).toEqual(P(0, 90, 0));
    expect(k.scale).toBe(2);
    const [bad] = normalizeObjectTrack(track([{ t: 0, position: P(1, 2, 3), scale: 0, rotation: "no" }])).keys;
    expect(bad.scale).toBeUndefined();
    expect(bad.rotation).toBeUndefined();
  });

  it("adds, replaces at the same time, moves, copies and removes", () => {
    let t = addObjectKey(null, { t: 0, position: P(0, 0, 0), ease: "linear" });
    t = addObjectKey(t, { t: 5, position: P(5, 0, 0) });
    const first = t.keys[0].id;
    t = addObjectKey(t, { t: 0, position: P(1, 0, 0) });           // replaces, keeps id and ease
    expect(t.keys.length).toBe(2);
    expect(t.keys[0]).toMatchObject({ id: first, ease: "linear", position: P(1, 0, 0) });
    t = moveObjectKey(t, first, 2.5);
    expect(t.keys.map((k) => k.t)).toEqual([2.5, 5]);
    const copy = copyObjectKey(t, first, 8);
    expect(copy.id).toBeTruthy();
    expect(copy.track.keys.map((k) => k.t)).toEqual([2.5, 5, 8]);
    expect(copy.track.keys[2].position).toEqual(P(1, 0, 0));
    expect(copy.track.keys[2].id).not.toBe(first);
    expect(objectKeyAt(copy.track, 8.03)?.id).toBe(copy.id);
    expect(objectKeyAt(copy.track, 7)).toBe(null);
    t = removeObjectKey(copy.track, copy.id);
    expect(t.keys.length).toBe(2);
    t = moveObjectKey(t, first, 5);                                // onto another key: that one goes
    expect(t.keys.length).toBe(1);
  });

  it("takes a channel off a key, and the key when nothing is left", () => {
    let t = normalizeObjectTrack(track([{ id: "a", t: 0, position: P(0, 0, 0), rotation: P(0, 10, 0) }]));
    t = updateObjectKey(t, "a", { rotation: null });
    expect(t.keys[0].rotation).toBeUndefined();
    expect(trackChannels(t)).toEqual({ position: true, rotation: false, scale: false });
    t = updateObjectKey(t, "a", { position: null });
    expect(t.keys.length).toBe(0);
  });

  it("makes a key from a pose", () => {
    const pose = { position: P(1, 2, 3), rotation: P(0, 45, 0), scale: { x: 1, y: 2, z: 1 } };
    expect(poseKey(pose, 3)).toEqual({ t: 3, position: P(1, 2, 3), rotation: P(0, 45, 0) });
    const all = poseKey(pose, 3, { channels: ["position", "rotation", "scale"] });
    expect(all.scale).toEqual({ x: 1, y: 2, z: 1 });
    all.position.x = 99;
    expect(pose.position.x).toBe(1);
  });
});

describe("object track: sampling", () => {
  const line = track([{ t: 2, position: P(0, 0, 0), ease: "linear" }, { t: 6, position: P(8, 0, 0), ease: "linear" }]);

  it("has no pose without keys", () => {
    expect(sampleObjectTrack(null, 3)).toBe(null);
    expect(sampleObjectTrack({ keys: [] }, 3)).toBe(null);
    const rest = { position: P(1, 1, 1), rotation: P(0, 0, 0), scale: 1 };
    expect(poseAt(null, 3, rest)).toBe(rest);
  });

  it("holds the first key before it and the last key after it", () => {
    expect(sampleObjectTrack(line, 0).position).toEqual(P(0, 0, 0));
    expect(sampleObjectTrack(line, 2).position).toEqual(P(0, 0, 0));
    expect(sampleObjectTrack(line, 6).position).toEqual(P(8, 0, 0));
    expect(sampleObjectTrack(line, 60).position).toEqual(P(8, 0, 0));
  });

  it("moves at constant speed on a linear segment", () => {
    expect(sampleObjectTrack(line, 3).position.x).toBeCloseTo(2, 9);
    expect(sampleObjectTrack(line, 4).position.x).toBeCloseTo(4, 9);
    expect(sampleObjectTrack(line, 5).position.x).toBeCloseTo(6, 9);
  });

  it("eases: smooth starts and ends slowly, easeIn starts slowly, easeOut ends slowly", () => {
    const of = (ease) => track([{ t: 0, position: P(0, 0, 0), ease }, { t: 4, position: P(8, 0, 0) }]);
    const x = (ease, t) => sampleObjectTrack(of(ease), t).position.x;
    expect(x("smooth", 1)).toBeCloseTo(8 * (0.25 * 0.25 * (3 - 0.5)), 9);
    expect(x("smooth", 2)).toBeCloseTo(4, 9);
    expect(x("easeIn", 2)).toBeCloseTo(2, 9);
    expect(x("easeOut", 2)).toBeCloseTo(6, 9);
    expect(x("hold", 3.99)).toBe(0);
    expect(x("cut", 3.99)).toBe(0);
    expect(x("hold", 4)).toBe(8);
  });

  it("glides through the middle keys of a smooth run", () => {
    const t = track([{ t: 0, position: P(0, 0, 0) }, { t: 2, position: P(4, 0, 0) }, { t: 4, position: P(8, 0, 0) }, { t: 6, position: P(12, 0, 0) }]);
    const v = (a) => (sampleObjectTrack(t, a + 0.01).position.x - sampleObjectTrack(t, a - 0.01).position.x) / 0.02;
    expect(v(3)).toBeCloseTo(2, 2);                                // constant through the middle segment
    expect(v(2)).toBeCloseTo(2, 1);                                // no stop at the key
    expect(v(0.05)).toBeLessThan(0.3);                             // eases in at the start of the run
    expect(v(5.95)).toBeLessThan(0.3);                             // and out at its end
  });

  it("follows a smooth path through the keys, exactly through each key", () => {
    const t = track([{ t: 0, position: P(0, 0, 0), ease: "linear" }, { t: 2, position: P(4, 0, 4), ease: "linear" }, { t: 4, position: P(8, 0, 0), ease: "linear" }]);
    expect(sampleObjectTrack(t, 2).position).toEqual(P(4, 0, 4));
    const mid = sampleObjectTrack(t, 1).position;
    // Not the straight chord (2, 0, 2): the curve bows outward, toward the turn that follows.
    expect(Math.hypot(mid.x - 2, mid.z - 2)).toBeGreaterThan(0.05);
    expect(mid.y).toBeCloseTo(0, 9);
    const path = objectPathPolyline(t, { samplesPerSegment: 8 });
    expect(path.length).toBe(17);
    expect(path[0]).toEqual(P(0, 0, 0));
    expect(path[8].x).toBeCloseTo(4, 9);
    expect(path[8].z).toBeCloseTo(4, 9);
    expect(path.at(-1)).toEqual(P(8, 0, 0));
  });

  it("a hold does not bend the move before it", () => {
    const t = track([{ t: 0, position: P(0, 0, 0), ease: "linear" }, { t: 2, position: P(4, 0, 0), ease: "hold" }, { t: 4, position: P(4, 0, 9) }]);
    const mid = sampleObjectTrack(t, 1).position;
    expect(mid.z).toBeCloseTo(0, 9);
    expect(mid.x).toBeCloseTo(2, 9);
    expect(sampleObjectTrack(t, 3).position).toEqual(P(4, 0, 0));
  });

  it("turns the short way round", () => {
    const t = track([{ t: 0, rotation: P(0, 350, 0), ease: "linear" }, { t: 2, rotation: P(0, 10, 0) }]);
    expect(sampleObjectTrack(t, 0).rotation).toEqual(P(0, 350, 0));
    const mid = sampleObjectTrack(t, 1).rotation;
    expect(mid.y).toBeCloseTo(360, 6);                             // through 0 / 360, not back through 180
    expect(mid.x).toBeCloseTo(0, 6);
    expect(mid.z).toBeCloseTo(0, 6);
    expect(sampleObjectTrack(t, 0.5).rotation.y).toBeCloseTo(355, 6);
    expect(sampleObjectTrack(t, 2).rotation).toEqual(P(0, 10, 0));
  });

  it("a turn between two tilted poses is the same turn the scene graph draws", () => {
    const a = P(20, 40, -30), b = P(-50, 120, 75);
    const t = track([{ t: 0, rotation: a, ease: "linear" }, { t: 1, rotation: b }]);
    // At both ends the matrix of the sampled turn is the key's own.
    for (const [time, key] of [[1e-9, a], [1 - 1e-9, b]]) {
      const m = compose({ rotation: sampleObjectTrack(t, time).rotation }), k = compose({ rotation: key });
      for (let i = 0; i < 12; i += 1) expect(m[i]).toBeCloseTo(k[i], 6);
    }
    // Half way it is a proper rotation half the angle from each end.
    const q = (r) => quatOfEuler(r), dot = (p, s) => Math.abs(p[0] * s[0] + p[1] * s[1] + p[2] * s[2] + p[3] * s[3]);
    const half = q(sampleObjectTrack(t, 0.5).rotation);
    expect(dot(half, q(a))).toBeCloseTo(dot(half, q(b)), 6);
    expect(2 * Math.acos(dot(half, q(a)))).toBeCloseTo(Math.acos(dot(q(a), q(b))), 6);
  });

  it("euler and quaternion agree with the scene graph's compose", () => {
    for (const r of [P(0, 0, 0), P(10, 20, 30), P(-80, 170, 45), P(0, 215, 0), P(90, 0, 0)]) {
      const back = eulerOfQuat(quatOfEuler(r)), m = compose({ rotation: r }), n = compose({ rotation: back });
      for (let i = 0; i < 12; i += 1) expect(n[i]).toBeCloseTo(m[i], 9);
    }
    expect(eulerOfQuat(quatOfEuler(P(0, 215, 0)))).toMatchObject({ x: 0, z: 0 });   // upright spelling
  });

  it("scales between keys, per side when uneven", () => {
    const t = track([{ t: 0, scale: 1, ease: "linear" }, { t: 2, scale: { x: 3, y: 1, z: 1 } }]);
    expect(sampleObjectTrack(t, 0).scale).toBe(1);
    expect(sampleObjectTrack(t, 1).scale).toEqual({ x: 2, y: 1, z: 1 });
    const even = track([{ t: 0, scale: 1, ease: "linear" }, { t: 2, scale: 3 }]);
    expect(sampleObjectTrack(even, 1).scale).toBe(2);
  });

  it("a channel is animated through the keys that carry it only", () => {
    const t = track([
      { t: 0, position: P(0, 0, 0), rotation: P(0, 0, 0), ease: "linear" },
      { t: 2, position: P(4, 0, 0), ease: "linear" },              // no rotation here
      { t: 4, position: P(8, 0, 0), rotation: P(0, 80, 0), ease: "linear" },
    ]);
    expect(sampleObjectTrack(t, 2).rotation.y).toBeCloseTo(40, 6);
    expect(sampleObjectTrack(t, 2).position.x).toBeCloseTo(4, 9);
    expect(sampleObjectTrack(t, 1).scale).toBeUndefined();
    const rest = { position: P(9, 9, 9), rotation: P(1, 2, 3), scale: 7 };
    expect(poseAt(t, 2, rest).scale).toBe(7);
    const onlyTurn = track([{ t: 0, rotation: P(0, 90, 0) }]);
    expect(poseAt(onlyTurn, 5, rest)).toEqual({ position: P(9, 9, 9), rotation: P(0, 90, 0), scale: 7 });
  });

  it("compiles a stored track once", () => {
    const t = track([{ t: 0, position: P(0, 0, 0) }]);
    expect(compileObjectTrack(t)).toBe(compileObjectTrack(t));
  });
});

describe("object track: along the path", () => {
  const along = (keys, turnDeg = 0) => track(keys, { alongPath: true, turnDeg });

  it("faces the way it travels (0° = +Z, 90° = +X)", () => {
    expect(sampleObjectTrack(along([{ t: 0, position: P(0, 0, 0), ease: "linear" }, { t: 4, position: P(0, 0, 8) }]), 2).heading).toBeCloseTo(0, 6);
    expect(sampleObjectTrack(along([{ t: 0, position: P(0, 0, 0), ease: "linear" }, { t: 4, position: P(8, 0, 0) }]), 2).heading).toBeCloseTo(90, 6);
    expect(sampleObjectTrack(along([{ t: 0, position: P(0, 0, 0), ease: "linear" }, { t: 4, position: P(-8, 0, 0) }]), 2).heading).toBeCloseTo(-90, 6);
    expect(Math.abs(sampleObjectTrack(along([{ t: 0, position: P(0, 0, 0), ease: "linear" }, { t: 4, position: P(0, 0, -8) }]), 2).heading)).toBeCloseTo(180, 6);
  });

  it("adds the turn offset, and without the option gives no heading", () => {
    const keys = [{ t: 0, position: P(0, 0, 0), ease: "linear" }, { t: 4, position: P(8, 0, 0) }];
    expect(sampleObjectTrack(along(keys, 30), 2).heading).toBeCloseTo(120, 6);
    expect(sampleObjectTrack(track(keys), 2).heading).toBeUndefined();
  });

  it("keeps its heading where it stands still: before the first key, after the last, eased ends, a hold", () => {
    const keys = [{ t: 2, position: P(0, 0, 0) }, { t: 6, position: P(8, 0, 0), ease: "hold" }, { t: 8, position: P(8, 0, 0) }];
    const t = along(keys);
    for (const time of [0, 2, 2.0001, 4, 5.9999, 6, 7, 8, 20]) expect(sampleObjectTrack(t, time).heading).toBeCloseTo(90, 4);
  });

  it("turns through a bend", () => {
    const t = along([{ t: 0, position: P(0, 0, 0), ease: "linear" }, { t: 2, position: P(4, 0, 0), ease: "linear" }, { t: 4, position: P(4, 0, 4), ease: "linear" }]);
    const h0 = sampleObjectTrack(t, 0.01).heading, h1 = sampleObjectTrack(t, 2).heading, h2 = sampleObjectTrack(t, 3.99).heading;
    expect(h0).toBeGreaterThan(80);
    expect(h1).toBeGreaterThan(20); expect(h1).toBeLessThan(70);  // half way round the corner
    expect(h2).toBeLessThan(10);
  });

  it("a straight lift keeps the heading of the level move before it", () => {
    const t = along([{ t: 0, position: P(0, 0, 0), ease: "linear" }, { t: 2, position: P(0, 0, 5), ease: "hold" }, { t: 3, position: P(0, 0, 5), ease: "linear" }, { t: 5, position: P(0, 4, 5) }]);
    expect(sampleObjectTrack(t, 4).heading).toBeCloseTo(0, 4);
    expect(sampleObjectTrack(t, 4).position.y).toBeCloseTo(2, 6);
  });

  it("poseAt puts the heading in the rotation, over a keyed or the object's own tilt", () => {
    const keys = [{ t: 0, position: P(0, 0, 0), ease: "linear" }, { t: 4, position: P(8, 0, 0) }];
    const rest = { position: P(0, 0, 0), rotation: P(5, 200, 7), scale: 1 };
    expect(poseAt(along(keys), 2, rest).rotation).toEqual({ x: 5, y: 90, z: 7 });
    expect(poseAt(track(keys), 2, rest).rotation).toEqual(P(5, 200, 7));
  });

  it("one key, or a path that never moves level, gives no heading", () => {
    expect(sampleObjectTrack(along([{ t: 0, position: P(1, 0, 1) }]), 3).heading).toBeUndefined();
    expect(sampleObjectTrack(along([{ t: 0, position: P(1, 0, 1) }, { t: 2, position: P(1, 5, 1) }]), 1).heading).toBeUndefined();
  });
});

describe("object tracks of a project", () => {
  const a = track([{ id: "k1", t: 0, position: P(0, 0, 0) }, { id: "k2", t: 5, position: P(5, 0, 0) }], { alongPath: true, turnDeg: 15 });

  it("reads anything that is not a table of tracks as none", () => {
    expect(normalizeObjectTracks(undefined)).toEqual({});
    expect(normalizeObjectTracks([a])).toEqual({});
    expect(normalizeObjectTracks("x")).toEqual({});
    expect(Object.keys(normalizeObjectTracks({ box: a, empty: { keys: [] }, bad: null }))).toEqual(["box"]);
  });

  it("round trips through JSON", () => {
    const stored = normalizeObjectTracks({ box: a });
    expect(normalizeObjectTracks(JSON.parse(JSON.stringify(stored)))).toEqual(stored);
    expect(tracksEnd(stored)).toBe(5);
    expect(tracksEnd({})).toBe(0);
  });

  it("sets and removes a track", () => {
    const one = withTrack({}, "box", a);
    expect(one.box.keys.length).toBe(2);
    expect(withTrack(one, "box", null)).toEqual({});
    expect(withTrack(one, "box", { keys: [] })).toEqual({});
  });

  it("drops the tracks of deleted objects and keeps the same object when nothing goes", () => {
    const tracks = { box: a, boat: a };
    expect(pruneTracks(tracks, () => true)).toBe(tracks);
    expect(Object.keys(pruneTracks(tracks, (id) => id === "boat"))).toEqual(["boat"]);
  });

  it("copies the track of a duplicated object, set aside with it", () => {
    const tracks = normalizeObjectTracks({ box: a });
    const next = copyTracks(tracks, [["box", "box-copy"], ["plain", "plain-copy"]], { offset: { x: 0.3, z: 0.3 } });
    expect(Object.keys(next).sort()).toEqual(["box", "box-copy"]);
    expect(next["box-copy"].keys.map((k) => k.position)).toEqual([P(0.3, 0, 0.3), P(5.3, 0, 0.3)]);
    expect(next["box-copy"]).toMatchObject({ alongPath: true, turnDeg: 15 });
    expect(next["box-copy"].keys[0].id).not.toBe("k1");
    expect(next.box).toBe(tracks.box);
    // A child copied inside a copied group keeps its place in the group.
    const inGroup = copyTracks(tracks, [["box", "box-copy"]], { offset: { x: 1 }, shifted: new Set(["group-copy"]) });
    expect(inGroup["box-copy"].keys[1].position).toEqual(P(5, 0, 0));
    expect(shiftObjectTrack(a, { y: 2 }).keys[0].position).toEqual(P(0, 2, 0));
  });
});

describe("a track moved to another frame", () => {
  const track = { keys: [{ t: 0, position: { x: 1, y: 0, z: 2 }, rotation: { x: 0, y: 30, z: 0 } }, { t: 4, position: { x: 5, y: 1, z: 2 } }, { t: 6, rotation: { x: 0, y: 90, z: 0 } }] };
  it("reframe: every key position goes through the matrix, turns stay", () => {
    const m = [1, 0, 0, -10, 0, 1, 0, 0.5, 0, 0, 1, 3, 0, 0, 0, 1];      // row-major: a move by (-10, 0.5, 3)
    const out = reframeObjectTrack(track, m);
    expect(out.keys.map((k) => k.position || null)).toEqual([{ x: -9, y: 0.5, z: 5 }, { x: -5, y: 1.5, z: 5 }, null]);
    expect(out.keys[0].rotation).toEqual({ x: 0, y: 30, z: 0 });
    expect(out.keys.map((k) => k.t)).toEqual([0, 4, 6]);
  });
  it("shift: a copy set aside keeps round numbers and gets keys of its own", () => {
    const base = normalizeObjectTrack(track);
    const out = shiftObjectTrack(base, { x: 0.3, z: 0.3 });
    expect(out.keys[0].position).toEqual({ x: 1.3, y: 0, z: 2.3 });
    expect(out.keys[1].position).toEqual({ x: 5.3, y: 1, z: 2.3 });
    expect(out.keys.every((k, i) => k.id !== base.keys[i].id)).toBe(true);
  });
});
