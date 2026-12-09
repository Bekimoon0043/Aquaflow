// apiAuth.js — attach the optional AquaFlow API token to backend requests.
//
// The backend accepts an optional shared token (AQUAFLOW_API_TOKEN), required when it
// is served to other machines. The UI makes ~90 direct fetch() calls across many
// panels, so instead of threading a header through each one we wrap window.fetch
// once at startup: requests to the backend origin get `X-AquaFlow-Token`; requests
// to anywhere else are untouched (the token must never leak to third-party hosts).
import { API_TOKEN, BACKEND_ORIGIN } from "../config";

function requestUrl(input) {
  if (typeof input === "string") return input;
  if (input && typeof input.url === "string") return input.url;
  if (input && typeof input.href === "string") return input.href;
  return "";
}

/** True when `url` targets the AquaFlow backend (absolute on its origin, or relative /api). */
export function isBackendUrl(url, backendOrigin = BACKEND_ORIGIN) {
  if (!url) return false;
  if (url.startsWith("/api/") || url === "/api") return true;
  return Boolean(backendOrigin) && (url === backendOrigin || url.startsWith(`${backendOrigin}/`));
}

/** Build a fetch that adds the token header for backend URLs. Exported for tests. */
export function makeAuthFetch(baseFetch, token, backendOrigin = BACKEND_ORIGIN) {
  if (!token) return baseFetch;
  return function authFetch(input, init = {}) {
    if (!isBackendUrl(requestUrl(input), backendOrigin)) return baseFetch(input, init);
    const headers = new Headers(init.headers || (input && input.headers) || undefined);
    if (!headers.has("X-AquaFlow-Token")) headers.set("X-AquaFlow-Token", token);
    return baseFetch(input, { ...init, headers });
  };
}

/** Install once at app start. No-op when no token is configured. */
export function installApiAuth(token = API_TOKEN) {
  if (!token || typeof window === "undefined" || typeof window.fetch !== "function") return false;
  if (window.fetch.__aquaflowAuth) return true;
  const wrapped = makeAuthFetch(window.fetch.bind(window), token);
  wrapped.__aquaflowAuth = true;
  window.fetch = wrapped;
  return true;
}
