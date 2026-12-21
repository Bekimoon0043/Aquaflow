// Converts a model the way the Studio's "Import 3D model…" button does (src/project/modelImport.js),
// without a window: FBX, OBJ+MTL, DAE, 3DS, STL, PLY, 3MF, USDZ, glTF or a ZIP of them -> GLB with pictures inside.
//   node scripts/import-model.mjs <out.glb> <file> [more files: pictures, .mtl, .bin] [--unit m|cm|mm|in|ft] [--zup]
// Needs the render dev server (npx vite --config ../render/vite.config.mjs, port 3021) and Edge;
// PLAYWRIGHT_CORE may point at a playwright-core folder.
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
const args = process.argv.slice(2), opt = {}, files = [];
for (let i = 1; i < args.length; i++) { if (args[i] === "--unit") opt.unit = args[++i]; else if (args[i] === "--zup") opt.zUp = true; else files.push(args[i]); }
const out = args[0]; if (!out || !files.length) { console.error("usage: import-model.mjs <out.glb> <files…>"); process.exit(2); }
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || "playwright-core");
const here = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "../src/project/modelImport.js").replace(/\\/g, "/");
const b = await chromium.launch({ channel: "msedge", headless: true });
try {
  const p = await b.newPage(); p.on("pageerror", (e) => console.log("[page]", e.message));
  await p.goto(process.env.AFR_URL || "http://localhost:3021/");
  const r = await p.evaluate(async ({ files, opt, mod }) => {
    const m = await import(`/@fs/${mod}`), fl = files.map((f) => ({ name: f.name, bytes: Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0)) }));
    const { glb, report } = await m.convertModelFiles(fl, opt); let s = ""; const u = new Uint8Array(glb); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    return { report, b64: btoa(s) };
  }, { files: files.map((f) => ({ name: path.basename(f), b64: fs.readFileSync(f).toString("base64") })), opt, mod: here });
  fs.writeFileSync(out, Buffer.from(r.b64, "base64")); console.log("import ->", out, JSON.stringify(r.report));
} finally { await b.close(); }
