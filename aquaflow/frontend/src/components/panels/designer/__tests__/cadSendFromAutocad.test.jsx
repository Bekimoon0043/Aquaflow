// @vitest-environment jsdom
// "Send to AquaFlow" from the AutoCAD plugin: the drawing is read at once, shown in plain words,
// and sending it again updates the same items instead of doubling or mixing them up.
import { afterEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import afResponse from "../../../../engineering/__tests__/fixtures/cad_af_layers_import_response.json";
import plainResponse from "../../../../engineering/__tests__/fixtures/cad_import_response.json";
import { applyCadImport, previewCadImportResponse } from "../../../../engineering/cadExchange";
import { cadReadySummary } from "../../../../engineering/cadReadySummary";

globalThis.React = React;
const { default: CADImportDialog } = await import("../CADImportDialog");

// The same drawing as the plugin writes it: permanent ids, and new handles on every send.
const sent = (shift, move = 0) => {
  const r = structuredClone(afResponse);
  r.recognition.candidates.forEach((c, i) => {
    c.aquaflow_id = `cad-1A2B3C4D-${(0x2f0 + i).toString(16).toUpperCase()}`;
    c.source_handle = `H${i + shift}`;
    if (i === 0) c.position = [c.position[0] + move, c.position[1]];
  });
  return r;
};
const empty = { name: "Site", fixtures: [] };
const importOf = (current, response, mode) => applyCadImport(current,
  previewCadImportResponse(response, { currentFixtures: mode === "update" ? current.fixtures : [] }), { mode });
const show = (currentProject, response = sent(0), onApply = vi.fn()) => {
  render(<CADImportDialog currentProject={currentProject} onApply={onApply} onClose={() => {}} initialImport={{ response, fileName: "Plaza - AquaFlow.dwg" }} />);
  return onApply;
};
const importButton = () => screen.getByRole("button", { name: "Import" });

describe("a drawing sent from AutoCAD", () => {
  afterEach(() => { cleanup(); delete window.aquaflow; });

  it("is summarised in plain words; other drawings keep the full review", () => {
    const { lines } = cadReadySummary(previewCadImportResponse(sent(0), {}));
    expect(lines[0]).toMatch(/^Basin: [\d.]+ × [\d.]+ m/);
    expect(lines.join("\n")).toMatch(/1 × /);
    expect(lines.join("\n")).not.toMatch(/AF-|nozzle_/);
    expect(cadReadySummary(previewCadImportResponse(plainResponse, {}))).toBeNull();
  });

  it("imports with one click when the design is empty", () => {
    const onApply = show(empty);
    expect(screen.getByText("Your drawing is ready")).toBeTruthy();
    expect(screen.queryByText("Recognised fountain components")).toBeNull();
    expect(screen.queryByText("Where should it go?")).toBeNull();
    fireEvent.click(importButton());
    expect(onApply.mock.calls[0][1].mode).toBe("new");
    expect(onApply.mock.calls[0][0].fixtures).toHaveLength(afResponse.recognition.candidates.length);
  });

  it("asks where to put it when another design is open, and nothing is preselected", () => {
    const other = { ...importOf(empty, sent(0), "new"), name: "Other" };
    other.fixtures = [{ ...other.fixtures[0], id: "my-own-1" }];
    const onApply = show(other);
    expect(importButton().disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/Start a new design/));
    expect(importButton().disabled).toBe(false);
    fireEvent.click(importButton());
    expect(onApply.mock.calls[0][0].name).toBe("Plaza");
    expect(onApply.mock.calls[0][0].fixtures.some(f => f.id === "my-own-1")).toBe(false);
  });

  it("sent again: preselects Update, moves the item, keeps ids and settings, doubles nothing", () => {
    const first = importOf(empty, sent(0), "new");
    first.fixtures[0].engineering = { ...first.fixtures[0].engineering, plcChannel: 7 };
    const onApply = show(first, sent(1, 2)); // every handle now belongs to a different item
    expect(screen.getByLabelText(/Update my design/).checked).toBe(true);
    fireEvent.click(importButton());
    const next = onApply.mock.calls[0][0];
    expect(next.fixtures.map(f => [f.id, f.type]).sort()).toEqual(first.fixtures.map(f => [f.id, f.type]).sort());
    const moved = next.fixtures.find(f => f.id === first.fixtures[0].id);
    expect(moved.x - first.fixtures[0].x).toBeCloseTo(2);
    expect(moved.engineering.plcChannel).toBe(7);
  });

  it("added to another design, then sent again: still no doubles", () => {
    const base = importOf(empty, sent(0), "new");
    base.fixtures = [{ ...base.fixtures[0], id: "my-own-1" }];
    const added = importOf(base, sent(0), "update");
    const again = importOf(added, sent(3), "update");
    expect(again.fixtures).toHaveLength(added.fixtures.length);
    expect(new Set(again.fixtures.map(f => f.id))).toEqual(new Set(added.fixtures.map(f => f.id)));
  });

  it("shows the full review on request", () => {
    show(empty);
    fireEvent.click(screen.getByRole("button", { name: "Show details" }));
    expect(screen.getByText(/Recognised fountain components/)).toBeTruthy();
  });

  it("starts reading a handed-over file without a file chooser", async () => {
    const importDWG = vi.fn(() => new Promise(() => {}));
    window.aquaflow = { importDWG };
    const file = new File([new Uint8Array(8)], "Plaza - AquaFlow.dwg");
    file.arrayBuffer ??= async () => new ArrayBuffer(8);
    render(<React.StrictMode><CADImportDialog currentProject={empty} onApply={() => {}} onClose={() => {}} initialFile={file} /></React.StrictMode>);
    await vi.waitFor(() => expect(importDWG).toHaveBeenCalledTimes(1));
    expect(screen.getByText("Plaza - AquaFlow.dwg")).toBeTruthy();
  });
});
