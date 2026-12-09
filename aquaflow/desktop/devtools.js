// Whether the main window opens Chromium DevTools at startup.
//
// Off by default: an operator launching AquaFlow Studio should never see the inspector.
// A developer opts in with AQUAFLOW_DEVTOOLS=1 (also "true", "yes", "on", any case).
// Anything else, including unset or empty, means off. DevTools can still be opened on
// demand with View > Toggle Developer Tools (Ctrl+Shift+I).
//
// Pure (no electron import) so it can be unit-tested with node:test.

const TRUTHY = new Set(["1", "true", "yes", "on"]);

function shouldOpenDevToolsAtStartup(env) {
  const raw = env && env.AQUAFLOW_DEVTOOLS;
  if (typeof raw !== "string") return false;
  return TRUTHY.has(raw.trim().toLowerCase());
}

module.exports = { shouldOpenDevToolsAtStartup };
