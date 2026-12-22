// @vitest-environment jsdom
// The "On: <model>" row of the Light and Screens panels.
import { afterEach, describe, expect, it } from "vitest";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import AttachRow from "../AttachRow";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.React = React;

/** A tool with one model next to the item, or none. */
function fakeTool({ on = null, near = { id: "m1", name: "Hotel tower" } } = {}) {
  const tool = {
    on, calls: [],
    attachedTo() { return tool.on; },
    detach(id) { tool.calls.push(["detach", id]); tool.on = null; return true; },
    attachNearest(id) {
      tool.calls.push(["attachNearest", id]);
      if (!near) return { ok: false, error: "No model within 6 m of this light." };
      tool.on = near;
      return { ok: true, ...near };
    },
  };
  return tool;
}

afterEach(cleanup);

describe("the On row of a light or a screen", () => {
  it("names the model and takes the item off it", () => {
    const tool = fakeTool({ on: { id: "m1", name: "Hotel tower" } });
    render(<AttachRow tool={tool} id="light-1" testId="light" what="light" />);
    expect(screen.getByTestId("light-attached-name").textContent).toBe("Hotel tower");
    expect(screen.getByTestId("light-attach").textContent).toMatch(/Moves, turns and is deleted with this model\./);
    fireEvent.click(screen.getByTestId("light-detach"));
    expect(tool.calls).toEqual([["detach", "light-1"]]);
    expect(screen.getByTestId("light-free").textContent).toBe("Not on a model");
    expect(screen.getByTestId("light-attach-msg").textContent).toBe("Free now. The light stays where it is.");
  });

  it("puts a free one on the model next to it", () => {
    const tool = fakeTool();
    render(<AttachRow tool={tool} id="screen-1" testId="screen" what="screen" />);
    expect(screen.getByTestId("screen-free")).toBeTruthy();
    fireEvent.click(screen.getByTestId("screen-attach-nearest"));
    expect(tool.calls).toEqual([["attachNearest", "screen-1"]]);
    expect(screen.getByTestId("screen-attached-name").textContent).toBe("Hotel tower");
    expect(screen.getByTestId("screen-attach-msg").textContent).toBe("Now on Hotel tower.");
  });

  it("says so when there is no model near, and stays free", () => {
    const tool = fakeTool({ near: null });
    render(<AttachRow tool={tool} id="light-2" testId="light" what="light" />);
    fireEvent.click(screen.getByTestId("light-attach-nearest"));
    expect(screen.getByTestId("light-attach-msg").textContent).toBe("No model within 6 m of this light.");
    expect(screen.getByTestId("light-free")).toBeTruthy();
  });

  it("uses no dash as punctuation in its words", () => {
    const tool = fakeTool({ on: { id: "m1", name: "Hotel tower" } });
    render(<AttachRow tool={tool} id="light-1" testId="light" what="light" />);
    const words = () => screen.getByTestId("light-attach").textContent + [...screen.getByTestId("light-attach").querySelectorAll("[title]")].map((e) => e.title).join(" ");
    expect(words()).not.toMatch(/[—–]| - /);
    fireEvent.click(screen.getByTestId("light-detach"));
    expect(words()).not.toMatch(/[—–]| - /);
  });

  it("shows nothing for a tool that knows no models", () => {
    const { container } = render(<AttachRow tool={{}} id="x" testId="light" what="light" />);
    expect(container.innerHTML).toBe("");
  });
});
