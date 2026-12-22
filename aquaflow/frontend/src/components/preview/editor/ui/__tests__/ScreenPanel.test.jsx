// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import ScreenPanel from "../ScreenPanel";
import { ScreenTool } from "../../screenTool";
import { SCREEN_SHAPES } from "../../../../../engineering/mediaSurfaces";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.React = React;

function setup() {
  let state;
  const store = { getState: () => state };
  state = { mediaSurfaces: [], mediaLibrary: [], updateEngineering(patch) { state = { ...state, ...patch }; } };
  const editor = { pick: null, beginSurfacePick(h) { editor.pick = h; }, endSurfacePick() { editor.pick = null; } };
  const media = { preview: false, rememberProjectMedia() {}, setMediaPreview(on) { media.preview = on; return on; },
    async importMedia(file) { return { id: `media:${file.name}`, name: file.name, kind: "video", width: 1280, height: 720, duration: 30, size: 5 }; } };
  const tool = new ScreenTool({ store, editor, media, clock: () => 12 });
  const view = render(<ScreenPanel tool={tool} onClose={() => {}} />);
  const rerender = () => view.rerender(<ScreenPanel tool={tool} screens={state.mediaSurfaces} media={state.mediaLibrary} onClose={() => {}} />);
  return { tool, editor, store, media, rerender };
}
const field = (id) => within(screen.getByTestId(`num-${id}`)).getByRole("spinbutton");
const type = (id, value) => fireEvent.change(field(id), { target: { value: String(value) } });
const wall = { x: 0, y: 0, z: 1 };

afterEach(cleanup);

describe("screen panel", () => {
  it("offers every shape and places a flat screen by two clicks", () => {
    const { tool, editor, rerender } = setup();
    for (const k of SCREEN_SHAPES) expect(screen.getByTestId(`screen-add-${k.key}`)).toBeTruthy();
    fireEvent.click(screen.getByTestId("screen-add-flat"));
    expect(screen.getByTestId("screen-drawing").textContent).toMatch(/Click one corner/);
    act(() => { editor.pick.onPoint({ x: 0, y: 1, z: 0, normal: wall }); });
    expect(screen.getByTestId("screen-drawing").textContent).toMatch(/opposite corner/);
    act(() => { editor.pick.onPoint({ x: 8, y: 5.5, z: 0, normal: wall }); });
    rerender();
    expect(screen.getByTestId("screen-totals").textContent).toMatch(/1 SCREENS/);
    expect(screen.getByTestId("screen-settings")).toBeTruthy();
    expect(screen.getByTestId("screen-readout").textContent).toMatch(/800 × 450 px/);
    expect(tool.screens()[0].widthM).toBe(8);
  });

  it("every number of the selected screen can be typed, and the kind of screen changed", () => {
    const { tool, editor, rerender } = setup();
    act(() => { tool.start("flat"); editor.pick.onPoint({ x: 0, y: 0, z: 0, normal: wall }); editor.pick.onPoint({ x: 6, y: 3, z: 0, normal: wall }); });
    rerender();
    act(() => { type("scr-width", 12); }); rerender();
    act(() => { type("scr-nits", 900); }); rerender();
    act(() => { type("scr-pitch", 3.9); }); rerender();
    expect(tool.screens()[0]).toMatchObject({ widthM: 12, brightnessNits: 900, pixelPitchMm: 3.9 });
    act(() => { fireEvent.change(screen.getByTestId("scr-kind"), { target: { value: "bars_p50" } }); }); rerender();
    expect(tool.screens()[0]).toMatchObject({ led: "bars", barWidthMm: 60 });
    act(() => { type("scr-bar-gap", 400); }); rerender();
    expect(tool.screens()[0].barGapMm).toBe(400);
    expect(screen.getByTestId("screen-readout").textContent).toMatch(/bars/);
  });

  it("content: a colour, a pattern, an imported video with its playback, a cue; Play", async () => {
    const { tool, editor, rerender, media } = setup();
    act(() => { tool.start("flat"); editor.pick.onPoint({ x: 0, y: 0, z: 0, normal: wall }); editor.pick.onPoint({ x: 6, y: 3, z: 0, normal: wall }); });
    rerender();
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Colour" })); }); rerender();
    act(() => { fireEvent.input(screen.getByTestId("content-color"), { target: { value: "#00ff00" } }); }); rerender();
    expect(tool.screens()[0].content).toMatchObject({ source: "color", color: "#00ff00" });
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Test pattern" })); }); rerender();
    act(() => { fireEvent.change(screen.getByTestId("content-pattern"), { target: { value: "bars" } }); }); rerender();
    expect(tool.screens()[0].content.pattern).toBe("bars");
    const input = screen.getByTestId("screen-import-file");
    await act(async () => { fireEvent.change(input, { target: { files: [new File(["x"], "show.mp4", { type: "video/mp4" })] } }); });
    rerender();
    expect(screen.getByTestId("media-row-media:show.mp4")).toBeTruthy();
    act(() => { fireEvent.click(within(screen.getByTestId("media-row-media:show.mp4")).getByText("use")); }); rerender();
    expect(tool.screens()[0].content).toMatchObject({ source: "media", mediaId: "media:show.mp4" });
    act(() => { type("c-start", 8); }); rerender();
    act(() => { type("c-speed", 0.5); }); rerender();
    expect(tool.screens()[0].content).toMatchObject({ startS: 8, speed: 0.5 });
    act(() => { fireEvent.click(screen.getByTestId("scr-add-cue")); }); rerender();
    expect(tool.screens()[0].cues[0].atS).toBe(12);
    expect(screen.getByTestId("scr-cue-0")).toBeTruthy();
    act(() => { fireEvent.click(screen.getByTestId("screen-play")); });
    expect(media.preview).toBe(true);
    expect(screen.getByTestId("screen-play").textContent).toMatch(/Stop/);
  });

  it("folding panels are listed and edited; delete takes the screen away", () => {
    const { tool, editor, rerender } = setup();
    act(() => { tool.start("folding"); for (const x of [0, 2, 4]) editor.pick.onPoint({ x, y: 0, z: x === 4 ? -1 : 0, normal: wall }); });
    act(() => { fireEvent.click(screen.getByTestId("screen-finish")); });
    rerender();
    const panels = screen.getByTestId("scr-panels");
    act(() => { fireEvent.change(within(panels).getByLabelText("Panel 2 fold"), { target: { value: "-40" } }); }); rerender();
    expect(tool.screens()[0].panels[1].foldDeg).toBe(-40);
    act(() => { fireEvent.click(screen.getByLabelText("Add a panel after 2")); }); rerender();
    expect(tool.screens()[0].panels.length).toBe(3);
    act(() => { fireEvent.click(screen.getByTestId("screen-delete")); }); rerender();
    expect(tool.screens().length).toBe(0);
  });
});
