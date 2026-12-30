// The engineering documents of a water park project: the drawing set (A1 sheets as one HTML page, and each sheet as
// SVG), the engineering report (HTML) and the cost plan (CSV), from src/engineering/waterPark.
//   vite-node --root . scripts/water-park-docs.mjs <project.aquapkg> <out folder> [--wind 28] [--soil 150]
import fs from "node:fs";
import path from "node:path";
import { readZip, zipText } from "/src/project/zipStore.js";
import { waterParkDesign, designSummary, waterParkReportHtml } from "/src/engineering/waterPark/report.js";
import { drawingSet, drawingSetHtml } from "/src/engineering/waterPark/drawings.js";
import { costCsv } from "/src/engineering/waterPark/cost.js";

const [pkg, dir, ...rest] = process.argv.slice(2);
if (!pkg || !dir) { console.log("usage: water-park-docs.mjs <project.aquapkg> <out folder> [--wind m/s] [--soil kPa]"); process.exit(1); }
const opt = (k, d) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? Number(rest[i + 1]) : d; };
const proj = JSON.parse(zipText(readZip(fs.readFileSync(pkg)).get("project.aqua")));
const eng = proj.engineering, date = new Date().toISOString().slice(0, 10);
const design = waterParkDesign(eng, { windMs: opt("wind", 28), soilKpa: opt("soil", 150) });
const name = (eng.projectName || eng.name || "Water park").replace(/[\\/:*?"<>|]/g, "-");
fs.mkdirSync(path.join(dir, "Sheets"), { recursive: true });
const sheets = drawingSet(eng, { hydraulics: design.hydraulics, structure: design.structure, cost: design.cost, date });
for (const s of sheets) fs.writeFileSync(path.join(dir, "Sheets", `${s.number}.svg`), s.svg);
fs.writeFileSync(path.join(dir, `${name} - drawings.html`), drawingSetHtml(sheets, name));
fs.writeFileSync(path.join(dir, `${name} - engineering report.html`), waterParkReportHtml(design, { date }));
fs.writeFileSync(path.join(dir, `${name} - cost plan.csv`), costCsv(design.cost));
console.log(JSON.stringify(designSummary(design), null, 1));
console.log(`${sheets.length} sheets: ${sheets.map((s) => s.number).join(", ")} → ${dir}`);
const bad = design.checks.filter((c) => c.level !== "ok");
if (bad.length) console.log("checks:\n" + bad.map((c) => ` ${c.level}: ${c.text || c.message}`).join("\n"));
