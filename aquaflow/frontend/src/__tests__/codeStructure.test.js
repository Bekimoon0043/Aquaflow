// Structure fitness tests: the frontend layout rules in aquaflow/docs/STRUCTURE.md,
// enforced. They fail when the grab-bag layout creeps back.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const rel = (p) => path.relative(SRC, p).split(path.sep).join("/");

describe("frontend code structure", () => {
  it("has no src/utils grab-bag (helpers live in the domain they serve)", () => {
    expect(fs.existsSync(path.join(SRC, "utils"))).toBe(false);
  });

  it("keeps components/panels grouped by domain (no files at its root)", () => {
    const loose = fs
      .readdirSync(path.join(SRC, "components", "panels"), { withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => e.name);
    expect(loose).toEqual([]);
  });

  it("puts every test file in a __tests__ folder", () => {
    const stray = walk(SRC)
      .filter((f) => /\.(test|spec)\.jsx?$/.test(f))
      .map(rel)
      .filter((f) => !f.includes("/__tests__/") && !f.startsWith("__tests__/"));
    expect(stray).toEqual([]);
  });

  it("keeps non-component logic out of components/panels (no plain .js modules there)", () => {
    // Panels are React components (.jsx). Plain .js logic belongs in a domain folder;
    // the designer's scene helpers (easy/) and export helper are the documented exceptions.
    const allowed = new Set([
      "designer/designerExport.js",
      "designer/easy/EasyScene.js",
      "designer/easy/sceneData.js",
      "designer/easy/streamRibbons.js",
    ]);
    const panels = path.join(SRC, "components", "panels");
    const logic = walk(panels)
      .filter((f) => f.endsWith(".js") && !f.includes(`${path.sep}__tests__${path.sep}`))
      .map((f) => path.relative(panels, f).split(path.sep).join("/"))
      .filter((f) => !allowed.has(f));
    expect(logic).toEqual([]);
  });

  it("keeps the show programmer UI free of logic modules (they live in show/, music/, ai/, hardware/)", () => {
    // components/programmer holds React components, their CSS and the folder's index.
    const programmer = path.join(SRC, "components", "programmer");
    const logic = walk(programmer)
      .filter((f) => f.endsWith(".js") && !f.includes(`${path.sep}__tests__${path.sep}`))
      .map((f) => path.relative(programmer, f).split(path.sep).join("/"))
      .filter((f) => f !== "index.js");
    expect(logic).toEqual([]);
  });
});
