// AquaFlow Studio — queue for project files opened from the OS (launch argv, second
// instance, File > Open Show, macOS open-file).
//
// The renderer can only open a project once ProjectRecoveryHost is mounted, and that happens
// after the license gate has let the user in — long after did-finish-load. A path sent
// before then is silently dropped (seen with 1.2.34: double-clicking an .aquapkg launched
// the app but never opened the show). So the main process keeps every path in this queue
// until the renderer explicitly signals "renderer:ready-for-open"; a reload or renderer
// crash puts the queue back into "not ready" until the next signal.

const fs = require("fs");
const path = require("path");

const READY_CHANNEL = "renderer:ready-for-open";
const OPEN_CHANNEL = "open-show";
// AutoCAD drawings (the plugin's "Send to AquaFlow") use the same queue, but the main process
// reads the file and sends { name, bytes }: the renderer gets no general file access.
const DRAWING_CHANNEL = "open-drawing";
const PROJECT_FILE = /\.(aquashow|aqua|aquapkg)$/i;
const DRAWING_FILE = /\.(dwg|dxf)$/i;

const isDrawingPath = (p) => typeof p === "string" && DRAWING_FILE.test(p);

/** First project or drawing path in a launch/second-instance argv that exists, or null. */
function openPathFromArgv(argv, exists = fs.existsSync) {
  return (argv || []).find((a) => typeof a === "string" && !a.startsWith("--")
    && (PROJECT_FILE.test(a) || DRAWING_FILE.test(a)) && exists(a)) || null;
}

/** Read a drawing for DRAWING_CHANNEL; throws a user-readable error. */
function readDrawing(filePath, maxBytes) {
  const { size } = fs.statSync(filePath);
  if (!size) throw new Error("The drawing is empty.");
  if (size > maxBytes) throw new Error(`The drawing is larger than ${Math.round(maxBytes / 1048576)} MB.`);
  return { name: path.basename(filePath), bytes: new Uint8Array(fs.readFileSync(filePath)) };
}

/**
 * @param {{ send: (filePath: string) => boolean|void, log?: (msg: string) => void }} opts
 *   send — deliver one path to the renderer; return false if it could not be delivered
 *   (e.g. the window is gone), in which case the path stays queued.
 */
function createOpenQueue({ send, log = () => {} } = {}) {
  if (typeof send !== "function") throw new TypeError("createOpenQueue needs a send function");
  let ready = false;
  const pending = [];

  function flush() {
    while (ready && pending.length) {
      const next = pending[0];
      let delivered;
      try { delivered = send(next); } catch (e) { log(`open-queue send failed: ${e && e.message}`); delivered = false; }
      if (delivered === false) return;
      pending.shift();
      log(`open-queue delivered ${next}`);
    }
  }

  return {
    /** Queue a path and deliver it now if the renderer is ready. Only one project can be
     *  open at a time, so while the renderer is not ready the newest request wins. */
    enqueue(filePath) {
      if (!filePath || typeof filePath !== "string") return;
      if (!ready) pending.length = 0;
      if (!pending.includes(filePath)) pending.push(filePath);
      log(`open-queue ${ready ? "deliver" : "hold"} ${filePath}`);
      flush();
    },
    /** The renderer's open handler is mounted. */
    markReady() { ready = true; flush(); },
    /** The renderer navigated/reloaded/crashed: hold paths until it signals again. */
    markNotReady() { ready = false; },
    isReady() { return ready; },
    pending() { return pending.slice(); },
  };
}

module.exports = { createOpenQueue, openPathFromArgv, isDrawingPath, readDrawing, READY_CHANNEL, OPEN_CHANNEL, DRAWING_CHANNEL };
