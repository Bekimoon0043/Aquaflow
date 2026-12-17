import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)), fe = path.resolve(here, "../frontend"), nm = (p) => path.join(fe, "node_modules", p);
// Built with the Studio's own packages (../frontend/node_modules): one three.js, one show engine.
export default {
  root: here, base: "./", publicDir: path.join(fe, "public")   /* the Studio's model library and logo */,
  resolve: { alias: [{ find: "@af", replacement: path.join(fe, "src") }, { find: /^three$/, replacement: nm("three/build/three.module.js") }, { find: /^three\/(.*)/, replacement: nm("three/$1") }, { find: /^mediabunny$/, replacement: nm("mediabunny") }] },
  server: { port: 3021, strictPort: true, watch: { ignored: ["**/dist/**", "**/desktop/**", "**/web/**"] }, fs: { allow: [path.resolve(here, "..")] } },
  build: { outDir: "web", emptyOutDir: true, target: "chrome130", chunkSizeWarningLimit: 4000 },
};
