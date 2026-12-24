import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { FacadeLayer, facadeDisplayLevel, FACADE_GLOW_PATCHES, outlineOf, raySegment } from "../facadeLayer";
import { normalizeElement, normalizeCue } from "../../../engineering/ledFacade";

function fakeMedia() {
  const m = { preview: null, times: [], seeks: [], previewTime: () => m.preview, mediaInfo: (id) => (id === "v" ? { kind: "video", duration: 10, width: 640, height: 360 } : null),
    mediaElement: () => null, setMediaTime(id, ch, s) { m.times.push([id, ch, s.time, s.playing]); }, async seekMediaExact(id, ch, t) { m.seeks.push([id, ch, t]); } };
  return m;
}
const grid = (o = {}) => normalizeElement({ id: "g", type: "led_facade", name: "Wall", shape: "grid", origin: { x: 0, y: 2, z: 5 }, s: [1, 0, 0], t: [0, 1, 0], widthM: 4, heightM: 2, pitchM: 0.5, pitchVM: 0.5,
  cd: 5, content: { effect: "solid", color: "#ff0000" }, ...o });
const line = (o = {}) => normalizeElement({ id: "l", type: "led_facade", name: "Strip", shape: "line", points: [{ x: 0, y: 6, z: 5, n: [0, 0, 1] }, { x: 4, y: 6, z: 5, n: [0, 0, 1] }], pitchM: 0.25,
  cd: 10, content: { effect: "chase", color: "#ffffff", color2: "#000000", speed: 2, widthM: 1 }, ...o });
const points = (scene) => { let p = null; scene.traverse((o) => { if (o.isPoints) p = o; }); return p; };

describe("facade layer", () => {
  it("a project without a facade draws nothing and lights nothing", () => {
    const scene = new THREE.Scene(), layer = new FacadeLayer(THREE, scene, { media: fakeMedia() });
    layer.sync([]);
    layer.update(3, { playing: true });
    expect(layer.count).toBe(0);
    expect(points(scene)).toBeNull();
    expect(layer.glowEmitters()).toEqual([]);
    expect(layer.pickHit(new THREE.Raycaster(new THREE.Vector3(2, 3, 20), new THREE.Vector3(0, 0, -1)))).toBeNull();
    layer.dispose();
    expect(scene.children.length).toBe(0);
  });

  it("all pixels of all elements are one object of points, never in the way of a click, kept out of the surface light", () => {
    const scene = new THREE.Scene(), layer = new FacadeLayer(THREE, scene, { media: fakeMedia() });
    layer.sync([grid(), line()]);
    expect(layer.count).toBe(32 + 16);
    let n = 0; scene.traverse((o) => { if (o.isPoints) n++; });
    expect(n).toBe(1);
    const p = points(scene);
    expect(p.geometry.attributes.position.count).toBe(48);
    expect(p.userData).toMatchObject({ facade: true, noSurfaceLight: true });
    expect(new THREE.Raycaster(new THREE.Vector3(2, 3, 20), new THREE.Vector3(0, 0, -1)).intersectObjects(scene.children, true)).toEqual([]);
    // the first pixel of the grid: half a pitch in from its corner, on the wall
    const a = p.geometry.attributes.position;
    expect([a.getX(0), a.getY(0), a.getZ(0)]).toEqual([0.25, 2.25, 5]);
    expect(p.geometry.attributes.look.getY(0)).toBeCloseTo(facadeDisplayLevel(5), 6);
  });

  it("paints every pixel's colour at the show time, and again only when something moved", () => {
    const scene = new THREE.Scene(), layer = new FacadeLayer(THREE, scene, { media: fakeMedia() });
    layer.sync([grid(), line()]);
    layer.update(0, { playing: false });
    const c = points(scene).geometry.attributes.color, v0 = c.version;
    expect([c.array[0], c.array[1], c.array[2]]).toEqual([255, 0, 0]);                    // the red wall
    const strip0 = [...c.array.slice(32 * 3)];
    layer.update(0, { playing: false });
    expect(c.version).toBe(v0);                                                          // the same time: the picture stands
    layer.update(1, { playing: true });
    expect(c.version).toBeGreaterThan(v0);
    expect([...c.array.slice(32 * 3)]).not.toEqual(strip0);                              // the chase moved on
    expect([c.array[0], c.array[1], c.array[2]]).toEqual([255, 0, 0]);
    // a change of content only (no new layout): the same object, new colours
    const before = points(scene);
    layer.sync([grid({ content: { effect: "solid", color: "#0000ff" } }), line()]);
    layer.update(1, { playing: true });
    expect(points(scene)).toBe(before);
    expect([c.array[0], c.array[1], c.array[2]]).toEqual([0, 0, 255]);
    // a new pitch: laid out again
    layer.sync([grid({ pitchM: 0.25, pitchVM: 0.25 }), line()]);
    expect(layer.count).toBe(128 + 16);
    expect(points(scene)).not.toBe(before);
  });

  it("a cue covers the element's own content while it runs", () => {
    const scene = new THREE.Scene(), layer = new FacadeLayer(THREE, scene, { media: fakeMedia() });
    layer.sync([grid(), normalizeCue({ id: "c", type: "facade_cue", targets: "all", startS: 10, durationS: 4, fadeInS: 0, fadeOutS: 0, content: { effect: "solid", color: "#00ff00" } })]);
    layer.update(5); expect([layer.colors[0], layer.colors[1]]).toEqual([1, 0]);
    layer.update(11); expect([layer.colors[0], layer.colors[1]]).toEqual([0, 1]);
    layer.update(15); expect([layer.colors[0], layer.colors[1]]).toEqual([1, 0]);
  });

  it("the light it throws: patches of pixels in the surface light's form, true candela, the colour shown now", () => {
    const scene = new THREE.Scene(), layer = new FacadeLayer(THREE, scene, { media: fakeMedia() });
    layer.sync([grid()]);
    layer.update(0);
    const E = layer.glowEmitters();
    expect(E.length).toBeGreaterThan(0); expect(E.length).toBeLessThanOrEqual(FACADE_GLOW_PATCHES);
    expect(E.reduce((a, e) => a + e.cd, 0)).toBeCloseTo(32 * 5, 6);
    for (const e of E) { expect(e.lambert).toBe(true); expect(e.dir).toEqual([0, 0, 1]); expect(e.rgb[0]).toBeCloseTo(e.cd, 6); expect(e.rgb[1]).toBe(0); expect(e.z).toBeGreaterThan(5); }
    expect(layer.glowEmitters()).toBe(E);                                               // kept until the colours change
    layer.sync([grid({ content: { effect: "off" } })]); layer.update(0);
    expect(layer.glowEmitters()).toEqual([]);
  });

  it("a video follows the show clock, and is at the exact frame for a video export", async () => {
    const media = fakeMedia(), scene = new THREE.Scene(), layer = new FacadeLayer(THREE, scene, { media, source: "studio" });
    layer.sync([grid({ content: { effect: "media", mediaId: "v", inS: 1 } })]);
    layer.update(3, { playing: true });
    expect(media.times.at(-1)).toEqual(["v", "facade:studio", 4, true]);
    await layer.prepareFrame(12.5);
    expect(media.seeks.at(-1)).toEqual(["v", "facade:studio", 1 + (12.5 % 9)]);
    expect(layer.time).toBe(12.5);
    // "Preview" in the panel: a free clock runs the effects without the show
    media.preview = 7; layer.update(0, { playing: false });
    expect(layer.time).toBe(7);
  });

  it("finds the element under a ray: a grid by its rectangle, a strip by passing close", () => {
    const scene = new THREE.Scene(), layer = new FacadeLayer(THREE, scene, { media: fakeMedia() });
    layer.sync([grid(), line()]);
    const ray = (x, y) => new THREE.Raycaster(new THREE.Vector3(x, y, 20), new THREE.Vector3(0, 0, -1));
    expect(layer.pickHit(ray(2, 3))).toMatchObject({ id: "g" });
    expect(layer.pickHit(ray(2, 6.05))).toMatchObject({ id: "l" });
    expect(layer.pickHit(ray(2, 5))).toBeNull();
    expect(layer.pickHit(ray(9, 3))).toBeNull();
    layer.setSelected("g"); expect(layer.outline).toBeTruthy();
    layer.setSelected(null); expect(layer.outline).toBeNull();
    layer.setDraft(grid({ id: "new" })); expect(layer.draft).toBeTruthy();
    layer.setDraft(null); expect(layer.draft).toBeNull();
  });

  it("outline and ray helpers", () => {
    expect(outlineOf(grid())).toHaveLength(4);
    expect(outlineOf(line())).toHaveLength(1);
    const h = raySegment({ x: 0, y: 1, z: 10 }, { x: 0, y: 0, z: -1 }, { x: -1, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
    expect(h.gap).toBeCloseTo(1, 9); expect(h.along).toBeCloseTo(10, 9);
  });
});
