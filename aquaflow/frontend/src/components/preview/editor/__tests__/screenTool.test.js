import { describe, it, expect, beforeEach } from "vitest";
import { ScreenTool } from "../screenTool";
import { screenGeometry, screenFrame, normalizeScreen } from "../../../../engineering/mediaSurfaces";

export function makeStore(initial = {}) {
  let state;
  const store = { getState: () => state };
  state = { mediaSurfaces: [], mediaLibrary: [], ...initial, updateEngineering(patch) { state = { ...state, ...patch }; } };
  return store;
}
const makeEditor = () => { const e = { pick: null, beginSurfacePick(h) { e.pick = h; }, endSurfacePick() { e.pick = null; } }; return e; };
const makeLayer = () => { const l = { draft: undefined, selected: null, setDraft(d) { l.draft = d; }, setSelected(id) { l.selected = id; } }; return l; };
function makeMedia() {
  const m = { preview: false, infos: [],
    async importMedia(file) { if (!/\.(png|mp4)$/.test(file.name)) throw new Error("not a picture or a video"); const info = { id: `media:${file.name}`, name: file.name, kind: file.name.endsWith(".mp4") ? "video" : "image", width: 1920, height: 1080, duration: 12, size: 10 }; return info; },
    rememberProjectMedia(list) { m.infos.push(...list); }, setMediaPreview(on) { m.preview = on; return on; } };
  return m;
}
const wall = { x: 0, y: 0, z: 1 };

describe("screen tool", () => {
  let store, editor, layer, marks, media, tool;
  beforeEach(() => {
    store = makeStore(); editor = makeEditor(); layer = makeLayer(); marks = makeLayer(); media = makeMedia();
    tool = new ScreenTool({ store, editor, layer, marks, media, clock: () => 42.5 });
  });

  it("a flat screen from two corners clicked on a wall, standing off it, with the kind's numbers", () => {
    tool.setPlacing({ kind: "outdoor_p6", mountOffsetM: 0.2 });
    tool.start("flat");
    expect(editor.pick).toBeTruthy();
    editor.pick.onPoint({ x: -4, y: 2, z: 0, normal: wall });
    expect(marks.draft.points.length).toBe(1);
    editor.pick.onPoint({ x: 4, y: 6.5, z: 0, normal: wall });
    expect(tool.drawing).toBeNull(); expect(editor.pick).toBeNull();
    const [s] = tool.screens();
    expect(s).toMatchObject({ shape: "flat", widthM: 8, heightM: 4.5, facingDeg: 90, kind: "outdoor_p6", pixelPitchMm: 6.67, mountOffsetM: 0.2, depthM: 0.14 });
    expect(s.origin).toEqual({ x: 0, y: 2, z: 0.34 });                         // offset + depth in front of the wall
    expect(tool.selectedId).toBe(s.id); expect(layer.selected).toBe(s.id);
    expect(store.getState().mediaSurfaces[0].type).toBe("led_screen");
  });

  it("a corner wrap round a building's corner, and a folding screen by clicks along the facade", () => {
    tool.start("corner");
    editor.pick.onPoint({ x: -6, y: 0, z: 0, normal: { x: 0, y: 0, z: 1 } });
    editor.pick.onPoint({ x: 0, y: 5, z: -4, normal: { x: 1, y: 0, z: 0 } });
    const c = tool.screens()[0];
    expect(c).toMatchObject({ shape: "corner", cornerDeg: 90, heightM: 5, cornerRadiusM: 1 });
    expect(c.id).toMatch(/^screen-/);                                          // never the helper's placeholder id
    tool.start("folding");
    for (const p of [{ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 4, z: -1 }]) editor.pick.onPoint({ ...p, y: 1, normal: { x: 0, y: 0, z: 1 } });
    expect(layer.draft?.shape).toBe("folding");                                 // the screen so far is drawn
    expect(tool.canFinish()).toBe(true);
    editor.pick.onKey("Enter");
    const f = tool.screens()[1];
    expect(f.shape).toBe("folding"); expect(f.panels.length).toBe(2); expect(f.panels[1].foldDeg).toBeGreaterThan(20);
    expect(tool.screens().length).toBe(2);
  });

  it("a column wrap from one click and Enter; corners that do not meet are refused with a message", () => {
    tool.setPlacing({ radiusM: 1.5 });
    tool.start("cylinder");
    editor.pick.onPoint({ x: 5, y: 0, z: 1.5, normal: { x: 0, y: 0, z: 1 } });
    editor.pick.onKey("Enter");
    const s = tool.screens()[0];
    expect(s.shape).toBe("cylinder"); expect(s.radiusM).toBeCloseTo(1.5 + 0.16 + 0.15, 6); expect(s.wrapDeg).toBe(360);
    tool.start("corner");
    editor.pick.onPoint({ x: 0, y: 0, z: 0, normal: wall }); editor.pick.onPoint({ x: 4, y: 0, z: 0, normal: wall });
    expect(tool.error).toMatch(/do not meet at a corner/);
    expect(tool.screens().length).toBe(1);
  });

  it("every number can be changed; the gap to the wall moves the face, keeping the wall where it was", () => {
    tool.start("flat");
    editor.pick.onPoint({ x: 0, y: 0, z: 0, normal: wall }); editor.pick.onPoint({ x: 6, y: 3, z: 0, normal: wall });
    const id = tool.screens()[0].id, z0 = tool.get(id).origin.z;
    tool.update(id, { widthM: 10, brightnessNits: 800, pixelPitchMm: 4, name: "Main screen" });
    expect(tool.get(id)).toMatchObject({ widthM: 10, brightnessNits: 800, pixelPitchMm: 4, name: "Main screen" });
    tool.update(id, { mountOffsetM: 0.65 });
    expect(tool.get(id).origin.z).toBeCloseTo(z0 + 0.5, 6);
    tool.update(id, { kind: "mesh_p25" });                                     // depth 0.16 → 0.04: the face comes back 0.12
    expect(tool.get(id)).toMatchObject({ led: "mesh", transparency: 0.7, pixelPitchMm: 25 });
    expect(tool.get(id).origin.z).toBeCloseTo(z0 + 0.5 - 0.12, 6);
    tool.update(id, { x: 3, y: 4 });
    expect(tool.get(id).origin).toMatchObject({ x: 3, y: 4 });
    expect(tool.numbers(tool.get(id)).pixels).toBeGreaterThan(0);
    expect(tool.totals().count).toBe(1);
  });

  it("a column's gap grows its radius round the same axis", () => {
    const s = normalizeScreen({ id: "c", shape: "cylinder", radiusM: 2, origin: { x: 0, y: 0, z: 2 }, facingDeg: 90 });
    store.getState().updateEngineering({ mediaSurfaces: [s] });
    const axis = (x) => { const f = screenFrame(x); return { x: x.origin.x - f.N.x * x.radiusM, z: x.origin.z - f.N.z * x.radiusM }; };
    const a0 = axis(tool.get("c"));
    tool.update("c", { mountOffsetM: s.mountOffsetM + 0.3 });
    const a1 = axis(tool.get("c"));
    expect(tool.get("c").radiusM).toBeCloseTo(2.3, 6); expect(a1.x).toBeCloseTo(a0.x, 6); expect(a1.z).toBeCloseTo(a0.z, 6);
  });

  it("folding panels and outline corners are edited one by one", () => {
    store.getState().updateEngineering({ mediaSurfaces: [normalizeScreen({ id: "f", shape: "folding", panels: [{ widthM: 2 }, { widthM: 2, foldDeg: 20 }] })] });
    tool.updatePanel("f", 1, { foldDeg: -35 });
    tool.updatePanel("f", 1, "add");
    expect(tool.get("f").panels.map((p) => p.foldDeg)).toEqual([0, -35, 0]);
    tool.updatePanel("f", 0, "remove");
    expect(tool.get("f").panels.length).toBe(2);
    // The face still joins at the hinges.
    expect(screenGeometry(tool.get("f")).face.indices.length).toBe(12);
  });

  it("imports media into the project, shows it on a screen, with cues on the show clock; Play runs videos", async () => {
    tool.start("flat");
    editor.pick.onPoint({ x: 0, y: 0, z: 0, normal: wall }); editor.pick.onPoint({ x: 6, y: 3, z: 0, normal: wall });
    const id = tool.screens()[0].id;
    const info = await tool.importMedia({ name: "clip.mp4" }, id);
    expect(store.getState().mediaLibrary).toEqual([info]);
    expect(tool.get(id).content).toMatchObject({ source: "media", mediaId: "media:clip.mp4" });
    expect(await tool.importMedia({ name: "notes.txt" })).toBeNull();
    expect(tool.error).toMatch(/not a picture/);
    tool.setContent(id, { fit: "fit", startS: 5, speed: 1.5 });
    expect(tool.get(id).content).toMatchObject({ fit: "fit", startS: 5, speed: 1.5, mediaId: "media:clip.mp4" });
    tool.addCue(id);
    expect(tool.get(id).cues[0]).toMatchObject({ atS: 42.5, source: "media", mediaId: "media:clip.mp4" });
    tool.updateCue(id, 0, { source: "color", color: "#ff0000" });
    expect(tool.get(id).cues[0]).toMatchObject({ atS: 42.5, source: "color", color: "#ff0000" });
    expect(tool.get(id).cues[0].mediaId).toBeUndefined();
    tool.removeCue(id, 0);
    expect(tool.get(id).cues).toEqual([]);
    expect(tool.play()).toBe(true); expect(media.preview).toBe(true);
    tool.play(false); expect(media.preview).toBe(false);
    tool.removeMedia(info.id);
    expect(store.getState().mediaLibrary).toEqual([]);
    expect(tool.get(id).content.source).toBe("pattern");
  });

  it("duplicates beside the original, deletes, and keeps what is not a screen", () => {
    store.getState().updateEngineering({ mediaSurfaces: [{ type: "something_else", id: "x" }] });
    tool.start("flat");
    editor.pick.onPoint({ x: 0, y: 0, z: 0, normal: wall }); editor.pick.onPoint({ x: 6, y: 3, z: 0, normal: wall });
    const id = tool.screens()[0].id;
    const copy = tool.duplicate(id);
    expect(copy.origin.x).toBeCloseTo(tool.get(id).origin.x + 7, 6);
    tool.remove(id);
    expect(tool.screens().map((s) => s.id)).toEqual([copy.id]);
    expect(store.getState().mediaSurfaces.find((m) => m.id === "x")).toBeTruthy();
  });
});
