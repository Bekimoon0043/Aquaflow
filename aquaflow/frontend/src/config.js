const trimTrailingSlash = (value = "") => value.replace(/\/$/, "");

function readBrowserOverride(key) {
  if (typeof window === "undefined") return "";
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get(key) || "";
  } catch {
    return "";
  }
}

function readStorageOverride(key) {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function inferBackendOrigin() {
  if (typeof window === "undefined") return "http://localhost:8000";
  const protocol = window.location.protocol === "https:" ? "https:" : "http:";
  const hostname = window.location.hostname || "localhost";
  const backendPort = import.meta.env.VITE_BACKEND_PORT || "8000";
  return `${protocol}//${hostname}:${backendPort}`;
}

const envApiBase = import.meta.env.VITE_API_BASE_URL || "";
const queryApiBase = readBrowserOverride("api");
const storedApiBase = readStorageOverride("aquaflow.apiBaseUrl");
const fallbackApiBase = `${inferBackendOrigin()}/api`;

// The desktop app passes the engine it started (?api=…&ws=…). That always wins: the engine
// moves to another port when 8000 is taken, and a build-time .env must not point elsewhere.
const rawApiBase = trimTrailingSlash(queryApiBase || envApiBase || storedApiBase || fallbackApiBase);
const rawOrigin = rawApiBase.endsWith("/api") ? rawApiBase.slice(0, -4) : rawApiBase;
const envWsUrl = import.meta.env.VITE_WS_URL || "";
const queryWsUrl = readBrowserOverride("ws");
const storedWsUrl = readStorageOverride("aquaflow.wsUrl");
const fallbackWsUrl = `${rawOrigin.replace(/^http/, "ws")}/ws`;

export const API_BASE_URL = rawApiBase;
export const BACKEND_ORIGIN = trimTrailingSlash(rawOrigin);

// Optional API token. Only needed when the backend is started with AQUAFLOW_API_TOKEN
// (i.e. served to other machines); the desktop app's loopback engine does not use one.
// Sources, first wins: ?token=… → localStorage "aquaflow.apiToken" → VITE_API_TOKEN.
export const API_TOKEN =
  readBrowserOverride("token") || readStorageOverride("aquaflow.apiToken") ||
  import.meta.env.VITE_API_TOKEN || "";

/** Append the API token as a query parameter (browsers cannot set WebSocket headers). */
export function withTokenQuery(url, token = API_TOKEN) {
  if (!token || !url) return url;
  return `${url}${url.includes("?") ? "&" : "?"}token=${encodeURIComponent(token)}`;
}

export const WS_URL = withTokenQuery(
  trimTrailingSlash(queryWsUrl || (queryApiBase ? "" : envWsUrl) || storedWsUrl || fallbackWsUrl));
export const HEALTH_URL = `${BACKEND_ORIGIN}/api/health`;
