// @vitest-environment jsdom
// "Look for AquaFlow Render" (Render tab) and the basins' "Clear water (Render)" select.
import { afterEach, describe, expect, it } from "vitest";
import React from "react";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import RenderLookSection from "../RenderLookSection";
import BasinListPanel from "../../panels/designer/BasinListPanel";
import { useDesignerBasins } from "../../../engineering/useDesignerBasins";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.React = React;
afterEach(cleanup);

function host(initial) {
  const saved = { value: initial };
  const Host = () => { const [rs, setRs] = React.useState(initial); return <RenderLookSection renderStudio={rs} onChange={(v) => { saved.value = v; setRs(v); }} />; };
  render(<Host />); return saved;
}

describe("Look for AquaFlow Render", () => {
  it("starts at the defaults and writes nothing", () => {
    const saved = host(undefined);
    expect(screen.getByLabelText("Sky").value).toBe(""); expect(screen.getByLabelText("Water colour").value).toBe("");
    expect(screen.queryByLabelText("Sun height")).toBeNull();   // only by day
    expect(screen.getByTestId("render-look-clarity").textContent).toMatch(/100 % \(default\)/);
    expect(saved.value).toBe(undefined);
  });
  it("a day sky shows its sun and clouds; moving one saves only that", () => {
    const saved = host(undefined);
    fireEvent.change(screen.getByLabelText("Sky"), { target: { value: "golden" } });
    expect(saved.value).toEqual({ look: { sky: "golden" } });
    expect(screen.getByLabelText("Sun height").value).toBe("9");   // the preset's sun
    fireEvent.change(screen.getByLabelText("Sun height"), { target: { value: "20" } });
    fireEvent.change(screen.getByLabelText("Water colour"), { target: { value: "glacial" } });
    fireEvent.change(screen.getByLabelText("Caustics"), { target: { value: "1.5" } });
    expect(saved.value).toEqual({ look: { sky: "golden", sunEl: 20, waterColour: "glacial", caustics: 1.5 } });
    fireEvent.click(screen.getByRole("button", { name: "Caustics: back to the default" }));
    expect(saved.value.look.caustics).toBe(undefined);
  });
  it("everything back at the default leaves no block at all; other keys of the block are kept", () => {
    const saved = host({ look: { wet: 0.4 }, other: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Wet ground: back to the default" }));
    expect(saved.value).toEqual({ other: 1 });
    cleanup(); const s2 = host({ look: { wet: 0.4 } });
    fireEvent.click(screen.getByRole("button", { name: "Wet ground: back to the default" }));
    expect(s2.value).toBe(undefined);
  });
});

describe("basins: clear water for AquaFlow Render", () => {
  const basins = [{ id: "b1", name: "Lake", outer: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }] }, { id: "b2", name: "Pond", clearWater: true, outer: [{ x: 9, y: 0 }, { x: 12, y: 0 }, { x: 12, y: 3 }] }];
  it("Auto / On / Off: undefined, true, false", () => {
    const calls = []; render(<BasinListPanel basins={basins} onSetProps={(i, p) => calls.push([i, p])} />);
    expect(screen.getByLabelText("Basin 1 clear water").value).toBe("auto"); expect(screen.getByLabelText("Basin 2 clear water").value).toBe("on");
    fireEvent.change(screen.getByLabelText("Basin 1 clear water"), { target: { value: "off" } });
    fireEvent.change(screen.getByLabelText("Basin 2 clear water"), { target: { value: "auto" } });
    expect(calls).toEqual([[0, { clearWater: false }], [1, { clearWater: undefined }]]);
  });
  it("is not shown where nothing can set it", () => {
    render(<BasinListPanel basins={basins} />); expect(screen.queryByLabelText("Basin 1 clear water")).toBeNull();
  });
});

describe("useDesignerBasins.setBasinProps", () => {
  const sq = (x) => ({ type: "polygon", points: [{ x, y: 0 }, { x: x + 4, y: 0 }, { x: x + 4, y: 4 }, { x, y: 4 }], closed: true });
  it("sets and clears a property of the active and of another basin", () => {
    const { result } = renderHook(() => { const [geometry, setGeometry] = React.useState(sq(0)), [poolType, setPoolType] = React.useState("freeform"), [params, setParams] = React.useState({ depth: 0.8 });
      return useDesignerBasins({ initialBasins: [{ id: "b1", name: "A", outer: sq(0).points }, { id: "b2", name: "B", outer: sq(10).points }], geometry, setGeometry, poolType, setPoolType, params, setParams }); });
    act(() => result.current.setBasinProps(0, { clearWater: true })); expect(result.current.basins[0].clearWater).toBe(true);
    act(() => result.current.setBasinProps(1, { clearWater: false })); expect(result.current.basins[1].clearWater).toBe(false); expect(result.current.basins[0].clearWater).toBe(true);
    act(() => result.current.setBasinProps(0, { clearWater: undefined })); expect("clearWater" in result.current.basins[0]).toBe(false);
  });
});
