// Writes the files generated from the AquaFlow CAD layer standard (AF- layers).
// Run from aquaflow/frontend:  npx vite-node --root . scripts/build-cad-layer-standard.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cadLayerStandardFiles } from "../src/engineering/cadLayerStandardFiles.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
for (const [rel, content] of Object.entries(cadLayerStandardFiles())) {
  const path = resolve(root, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
  console.log(`wrote ${rel} (${content.length} chars)`);
}
