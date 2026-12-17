// Exact stills without opening a window (development and before/after checks).
//   node tools/shoot.mjs <project> <outDir> '<json: [{name, t, camera?, quality?, width?, height?, look?}]>'
// Needs the dev server (npx vite --config ../render/vite.config.mjs from ../frontend) and Edge.
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
const [project, out, shotsArg] = process.argv.slice(2), shots = JSON.parse(fs.existsSync(shotsArg) ? fs.readFileSync(shotsArg, "utf8") : shotsArg);
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || "playwright-core");
const b = await chromium.launch({ channel: "msedge", headless: true, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
try {
  const p = await b.newPage({ viewport: { width: 1300, height: 800 } }); p.on("console", (m) => { if (/error|warn/.test(m.type())) console.log("[page]", m.text().slice(0, 1500)); }); p.on("pageerror", (e) => console.log("[pageerror]", e.message));
  await p.route("**/__project", (r) => r.fulfill({ body: fs.readFileSync(project) })); await p.goto(process.env.AFR_URL || "http://localhost:3021/"); await p.waitForFunction(() => window.__afr);
  await p.evaluate(async (name) => { await window.__afr.load(new Uint8Array(await (await fetch("/__project")).arrayBuffer()), name); }, path.basename(project));
  console.log(await p.evaluate(() => JSON.stringify({ c: window.__afr.project?.counts, d: window.__afr.project?.duration, w: window.__afr.project?.warnings, msg: document.querySelector("#msg").textContent })));
  fs.mkdirSync(out, { recursive: true });
  for (const s of shots) { const r = await p.evaluate((o) => window.__afr.shot(o.t, o), s); fs.writeFileSync(path.join(out, `${s.name}.png`), Buffer.from(r.url.split(",")[1], "base64")); console.log(s.name, `${Math.round(r.ms)} ms`, JSON.stringify(r.stats)); }
} finally { await b.close(); }
