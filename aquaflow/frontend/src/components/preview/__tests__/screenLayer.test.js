import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { ScreenLayer, screenDisplayLevel } from "../screenLayer";
import { normalizeScreen, screenIlluminanceAt } from "../../../engineering/mediaSurfaces";
import { illuminanceAt } from "../../../engineering/lightDesign";

function fakeMedia() {
  const m = { bound: new Map(), synced: [], preview: null,
    bindMediaClock(id, ch, fn) { m.bound.set(`${id}|${ch}`, fn); return () => m.bound.delete(`${id}|${ch}`); },
    syncMedia(t, playing, o) { m.synced.push([t, playing, o.source]); }, previewTime: () => m.preview, mediaInfo: () => ({ kind: "video", duration: 10, width: 1920, height: 1080 }),
    mediaElement: () => null, rememberProjectMedia() {} };
  return m;
}
const flat = (o = {}) => normalizeScreen({ id: "a", name: "A", shape: "flat", widthM: 8, heightM: 4, origin: { x: 0, y: 0, z: 0 }, facingDeg: 90, ...o });

describe("screen layer", () => {
  it("draws each screen as an LED face and a frame, marked for picking and kept out of the surface light", () => {
    const scene = new THREE.Scene(), layer = new ScreenLayer(THREE, scene, { media: fakeMedia() });
    layer.sync([flat(), flat({ id: "b", shape: "cylinder", led: "mesh", radiusM: 2 })]);
    expect(layer.count).toBe(2);
    const faces = [], bodies = [];
    scene.traverse((o) => { if (o.userData?.screenFace) faces.push(o); if (o.userData?.screenBody) bodies.push(o); });
    expect(faces.length).toBe(2); expect(bodies.length).toBe(2);
    expect(faces[0].userData).toMatchObject({ screenId: "a", noSurfaceLight: true });
    expect(faces[1].material.transparent).toBe(true);                       // a mesh screen is see-through
    // Picking: a ray at the face's middle finds it.
    const rc = new THREE.Raycaster(new THREE.Vector3(0, 2, 10), new THREE.Vector3(0, 0, -1));
    scene.updateMatrixWorld(true);
    expect(layer.pick(rc)).toBe("a");
    // Only what changed is rebuilt; a removed screen goes away.
    const keep = faces[0];
    layer.sync([flat({ brightnessNits: 500 })]);
    let found = null; scene.traverse((o) => { if (o.userData?.screenFace) found = o; });
    expect(found).toBe(keep); expect(layer.count).toBe(1);
    expect(found.material.uniforms.uLevel.value).toBeCloseTo(screenDisplayLevel(500), 9);
    layer.sync([]);
    expect(layer.count).toBe(0);
    layer.dispose();
    expect(scene.children.length).toBe(0);
  });

  it("follows the show clock: videos bound to it, content switched by cues, black before a start", () => {
    const media = fakeMedia(), layer = new ScreenLayer(THREE, new THREE.Scene(), { media, source: "studio" });
    const s = flat({ content: { source: "media", mediaId: "media:v", startS: 10, beforeStart: "black" }, cues: [{ atS: 30, source: "color", color: "#ff0000" }] });
    layer.sync([s]);
    expect([...media.bound.keys()]).toEqual(["media:v|screen:a"]);
    expect(media.bound.get("media:v|screen:a")(12)).toEqual({ time: 2, playing: true, rate: 1 });
    expect(media.bound.get("media:v|screen:a")(31)).toBeNull();               // the cue shows a colour
    const u = [...layer.entries.values()][0].mat.uniforms;
    layer.update(5, { playing: true });
    expect(media.synced.at(-1)).toEqual([5, true, "studio"]);
    expect(u.uOn.value).toBe(0);                                               // before its start: black
    layer.update(12, { playing: true });
    expect(u.uOn.value).toBe(1);
    layer.update(31, { playing: true });
    expect(u.uHasMap.value).toBe(0); expect(u.uColor.value.r).toBeCloseTo(1, 6); expect(u.uColor.value.g).toBe(0);
  });

  it("gives patches with the content's luminance for the light it throws", () => {
    const layer = new ScreenLayer(THREE, new THREE.Scene(), { media: fakeMedia() });
    layer.sync([flat({ brightnessNits: 1000, content: { source: "color", color: "#ffffff" } })]);
    layer.update(0);
    const smp = layer.lightSamples({ cellM: 2 });
    expect(smp.length).toBe(8);
    expect(smp[0].rgbNits[0]).toBeCloseTo(1000, 3);
    const E = screenIlluminanceAt(smp, { x: 0, y: 2, z: 10 }, { x: 0, y: 0, z: -1 });
    expect(E.lux).toBeGreaterThan(200); expect(E.lux).toBeLessThan(330);       // 32 m² at 1000 nits, 10 m away
    layer.sync([flat({ on: false })]); layer.update(0);
    expect(layer.lightSamples().length).toBe(0);
  });

  it("gives its glow as Lambertian surface-light emitters (≤ 16 a screen) that agree with the patch sum", () => {
    const layer = new ScreenLayer(THREE, new THREE.Scene(), { media: fakeMedia() });
    layer.sync([flat({ widthM: 20, heightM: 10, brightnessNits: 1000, content: { source: "color", color: "#ffffff" } })]);
    layer.update(0);
    const em = layer.glowEmitters();
    expect(em.length).toBeGreaterThan(0); expect(em.length).toBeLessThanOrEqual(16);
    const e = em[0];
    expect(e).toMatchObject({ id: "a", lambert: true, tanA: 1, tanB: 1, soft: 0 });
    expect(e.dir[0]).toBeCloseTo(0, 6); expect(e.dir[2]).toBeCloseTo(1, 6);        // facing 90° → +z
    expect(e.dir[0] * e.right[0] + e.dir[1] * e.right[1] + e.dir[2] * e.right[2]).toBeCloseTo(0, 9);
    expect(em.reduce((s, x) => s + x.cd, 0)).toBeCloseTo(1000 * 200, 3);           // L · A
    expect(e.range).toBeLessThanOrEqual(120);
    // The lux meter's sum over the emitters ≈ the screen's own patch sum.
    const p = { x: 0, y: 5, z: 15 }, n = { x: 0, y: 0, z: -1 };
    const a = illuminanceAt(em, p, n).lux, b = screenIlluminanceAt(layer.lightSamples({ cellM: 2, max: 16 }), p, n).lux;
    expect(a / b).toBeGreaterThan(0.9); expect(a / b).toBeLessThan(1.1);
    layer.sync([]);
    expect(layer.glowEmitters()).toEqual([]);
  });
});
