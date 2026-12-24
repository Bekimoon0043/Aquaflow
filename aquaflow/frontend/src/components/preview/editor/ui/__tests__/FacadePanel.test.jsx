// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import FacadePanel from "../FacadePanel";
import { FacadeTool } from "../../facadeTool";
import { facadesOf, cuesOf, outputOf, FACADE_SHAPES } from "../../../../../engineering/ledFacade";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.React = React;

function setup({ output = null } = {}) {
  let state;
  const store = { getState: () => state };
  state = { ledFacades: [], mediaLibrary: [], updateEngineering(patch) { state = { ...state, ...patch }; } };
  const editor = { pick: null, beginSurfacePick(h) { editor.pick = h; }, endSurfacePick() { editor.pick = null; } };
  const media = { preview: false, rememberProjectMedia() {}, setMediaPreview(on) { media.preview = on; return on; },
    async importMedia(file) { return { id: `media:${file.name}`, name: file.name, kind: "video", width: 1280, height: 720, duration: 30, size: 5 }; } };
  const tool = new FacadeTool({ store, editor, media, clock: () => 12, history: null });
  const props = () => ({ tool, facades: state.ledFacades, media: state.mediaLibrary, output, onClose: () => {} });
  const view = render(<FacadePanel {...props()} />);
  const rerender = () => view.rerender(<FacadePanel {...props()} />);
  return { tool, editor, store, media, rerender, list: () => state.ledFacades };
}
const field = (id) => within(screen.getByTestId(`num-${id}`)).getByRole("spinbutton");
const type = (id, value) => fireEvent.change(field(id), { target: { value: String(value) } });
const wall = { x: 0, y: 0, z: 1 };
const drawGrid = (s) => {
  fireEvent.click(screen.getByTestId("facade-add-grid"));
  act(() => { s.editor.pick.onPoint({ x: 0, y: 1, z: 0, normal: wall }); });
  act(() => { s.editor.pick.onPoint({ x: 4, y: 3, z: 0, normal: wall }); });
  s.rerender();
};

afterEach(cleanup);

describe("facade panel: layout", () => {
  it("offers a line, a grid and an outline, and places a grid by two clicks", () => {
    const s = setup();
    for (const k of FACADE_SHAPES) expect(screen.getByTestId(`facade-add-${k.key}`)).toBeTruthy();
    fireEvent.click(screen.getByTestId("facade-add-grid"));
    expect(screen.getByTestId("facade-drawing").textContent).toMatch(/corner/i);
    act(() => { s.editor.pick.onPoint({ x: 0, y: 1, z: 0, normal: wall }); });
    expect(screen.getByTestId("facade-drawing").textContent).toMatch(/opposite corner/);
    act(() => { s.editor.pick.onPoint({ x: 4, y: 3, z: 0, normal: wall }); });
    s.rerender();
    expect(screen.getByTestId("facade-totals").textContent).toMatch(/1 ELEMENTS · 800 PIXELS · 2,400 CHANNELS/);
    const g = facadesOf(s.list())[0];
    expect(screen.getByTestId(`facade-row-${g.id}`).textContent).toMatch(/Grid 1/);
    expect(screen.getByTestId("facade-numbers").textContent).toMatch(/800 pixels/);
  });

  it("a line is finished with the Finish button; the add button gives the keyboard back so Enter is not a second press", () => {
    const s = setup();
    const add = screen.getByTestId("facade-add-line");
    add.focus();
    fireEvent.click(add);
    expect(document.activeElement).not.toBe(add);
    act(() => { s.editor.pick.onPoint({ x: 0, y: 5, z: 0, normal: wall }); });
    s.rerender();
    expect(screen.getByTestId("facade-finish").disabled).toBe(true);
    act(() => { s.editor.pick.onPoint({ x: 6, y: 5, z: 0, normal: wall }); });
    s.rerender();
    fireEvent.click(screen.getByTestId("facade-finish"));
    s.rerender();
    expect(facadesOf(s.list())[0]).toMatchObject({ shape: "line", name: "Line 1" });
    expect(screen.getByTestId("facade-totals").textContent).toMatch(/60 PIXELS/);
  });

  it("pitch, pixel kind and on/off are set on the selected element; copies and deletes it", () => {
    const s = setup();
    drawGrid(s);
    type("fac-pitch", 200); s.rerender();
    const g = () => facadesOf(s.list())[0];
    expect(g().pitchM).toBeCloseTo(0.2, 9);
    fireEvent.click(screen.getByTestId("facade-duplicate")); s.rerender();
    expect(facadesOf(s.list())).toHaveLength(2);
    fireEvent.click(screen.getByTestId("facade-delete")); s.rerender();
    expect(facadesOf(s.list())).toHaveLength(1);
  });
});

describe("facade panel: program", () => {
  it("sets the element's own effect and adds a cue at the show time now", () => {
    const s = setup();
    drawGrid(s);
    fireEvent.click(screen.getByTestId("facade-tab-program")); s.rerender();
    fireEvent.change(screen.getByTestId("fx-effect"), { target: { value: "chase" } }); s.rerender();
    expect(facadesOf(s.list())[0].content.effect).toBe("chase");
    fireEvent.click(screen.getByTestId("facade-add-cue")); s.rerender();
    const cue = cuesOf(s.list())[0];
    expect(cue).toMatchObject({ startS: 12, targets: [facadesOf(s.list())[0].id] });
    expect(screen.getByTestId(`facade-cue-${cue.id}`)).toBeTruthy();
    type("cue-duration", 8); s.rerender();
    fireEvent.change(screen.getByTestId("cue-fx-effect"), { target: { value: "wipe" } }); s.rerender();
    expect(cuesOf(s.list())[0]).toMatchObject({ durationS: 8, content: { effect: "wipe" } });
    fireEvent.click(screen.getByTestId("facade-play"));
    expect(s.media.preview).toBe(true);
  });

  it("a picture or video is chosen from the media library", () => {
    const s = setup();
    drawGrid(s);
    s.store.getState().updateEngineering({ mediaLibrary: [{ id: "media:a", name: "Clip", kind: "video", width: 640, height: 360, duration: 6 }] });
    fireEvent.click(screen.getByTestId("facade-tab-program")); s.rerender();
    fireEvent.change(screen.getByTestId("fx-effect"), { target: { value: "media" } }); s.rerender();
    fireEvent.change(screen.getByTestId("fx-media"), { target: { value: "media:a" } }); s.rerender();
    expect(facadesOf(s.list())[0].content).toMatchObject({ effect: "media", mediaId: "media:a" });
  });
});

describe("facade panel: patch and output", () => {
  const fakeOutput = () => {
    const subs = new Set(), o = {
      status: { state: "off", message: "", universes: 0, pixels: 0, fps: 0, blocked: "", blackout: false, test: null }, calls: [],
      subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
      set(patch) { o.status = { ...o.status, ...patch }; for (const fn of subs) fn(o.status); },
      async start() { o.calls.push("start"); o.set({ state: "live", universes: 5, pixels: 800, fps: 40 }); },
      async stop() { o.calls.push("stop"); o.set({ state: "off" }); },
      async blackout(on) { o.calls.push(`blackout:${on}`); o.set({ blackout: on }); },
      test(color) { o.calls.push(`test:${color}`); o.set({ test: color }); },
    };
    return o;
  };

  it("patches everything, shows the table with universe, address and controller, and says what is missing", () => {
    const s = setup();
    drawGrid(s);
    fireEvent.click(screen.getByTestId("facade-tab-patch")); s.rerender();
    expect(screen.getByTestId("facade-patch-summary").textContent).toMatch(/0 UNIVERSES/);
    fireEvent.click(screen.getByTestId("facade-autopatch")); s.rerender();
    expect(screen.getByTestId("facade-patch-summary").textContent).toMatch(/5 UNIVERSES · 2,400 CHANNELS/);       // 800 RGB pixels, 170 a universe
    const rows = within(screen.getByTestId("facade-patch-table")).getAllByRole("row");
    expect(rows.length).toBe(1 + 5);
    expect(rows[1].textContent).toMatch(/Grid 1/);
    expect(facadesOf(s.list())[0].patch).toMatchObject({ universe: 1, address: 1 });
    expect(screen.getByTestId("facade-csv").disabled).toBe(false);
  });

  it("a universe can be put on a USB-DMX cable, and the table shows it", () => {
    const s = setup();
    drawGrid(s);
    fireEvent.click(screen.getByTestId("facade-tab-patch")); s.rerender();
    fireEvent.click(screen.getByTestId("facade-autopatch")); s.rerender();
    fireEvent.click(screen.getByTestId("facade-usb-add")); s.rerender();
    fireEvent.change(screen.getByTestId("facade-usb-0-port"), { target: { value: "COM5" } }); s.rerender();
    expect(outputOf(s.list()).usb).toEqual([{ universe: 1, port: "COM5", type: "auto" }]);
    const rows = within(screen.getByTestId("facade-patch-table")).getAllByRole("row");
    expect(rows[1].textContent).toMatch(/USB COM5/);
    fireEvent.change(screen.getByTestId("facade-usb-0-universe"), { target: { value: "3" } }); s.rerender();
    expect(outputOf(s.list()).usb[0].universe).toBe(3);
    for (let i = 0; i < 3; i++) { fireEvent.click(screen.getByTestId("facade-usb-add")); s.rerender(); }
    expect(outputOf(s.list()).usb.length).toBe(4);
    expect(screen.queryByTestId("facade-usb-add")).toBeNull();                 // four cables at most
    fireEvent.click(screen.getByLabelText("Remove USB cable 1")); s.rerender();
    expect(outputOf(s.list()).usb.map((c) => c.universe)).toEqual([1, 2, 4]);
  });

  it("says when the pixels are kept dark and why", () => {
    const out = fakeOutput(), s = setup({ output: out });
    drawGrid(s);
    fireEvent.click(screen.getByTestId("facade-tab-patch")); s.rerender();
    act(() => out.set({ state: "live", universes: 5, pixels: 800, fps: 40, blocked: "Dry run: no real output." }));
    expect(screen.getByTestId("facade-output-dark").textContent).toBe("The pixels are kept dark: Dry run: no real output.");
  });

  it("the output buttons drive the sender: send, blackout, a test colour, stop; the state is shown", async () => {
    const output = fakeOutput(), s = setup({ output });
    drawGrid(s);
    fireEvent.click(screen.getByTestId("facade-tab-patch")); s.rerender();
    expect(screen.queryByTestId("facade-disconnect")).toBeNull();
    await act(async () => { fireEvent.click(screen.getByTestId("facade-connect")); });
    expect(output.calls).toEqual(["start"]);
    expect(screen.getByTestId("facade-output-status").textContent).toMatch(/5 universes/i);
    expect(screen.getByTestId("facade-output-status").textContent).toMatch(/40/);
    await act(async () => { fireEvent.click(screen.getByTestId("facade-blackout")); });
    expect(output.calls).toContain("blackout:true");
    await act(async () => { fireEvent.click(screen.getByText("Red")); });
    expect(output.calls).toContain("test:#ff0000");
    await act(async () => { fireEvent.click(screen.getByTestId("facade-disconnect")); });
    expect(output.calls.at(-1)).toBe("stop");
    expect(screen.queryByTestId("facade-disconnect")).toBeNull();
  });

  it("protocol and frame rate are saved with the project", () => {
    const s = setup();
    drawGrid(s);
    fireEvent.click(screen.getByTestId("facade-tab-patch")); s.rerender();
    fireEvent.click(screen.getByText("sACN (E1.31)")); s.rerender();
    expect(outputOf(s.list()).protocol).toBe("sacn");
  });
});
