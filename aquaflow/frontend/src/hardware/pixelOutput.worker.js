// LED facade output, the worker: works out every frame with the same frame function the 3D views use and posts
// it to the AquaFlow engine, at its own steady pace whatever the window is busy with. See pixelOutputCore.js.
import { pixelWorkerCore } from "./pixelOutputCore";   // the core only: nothing of the app is pulled into the worker

const core = pixelWorkerCore({ post: (message) => self.postMessage(message) });
self.onmessage = (e) => { core.handle(e.data); };
