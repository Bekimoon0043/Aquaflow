"""
security/request_guard.py — network admission control for the AquaFlow API.

WHY THIS EXISTS
---------------
The backend exposes ~250 state-changing HTTP endpoints and a WebSocket that can
start shows, arm I-CAN output, write PLC tags and drive VFDs. None of them carried
any authentication. CORS alone does not protect such an API:

* CORS only stops a foreign page from *reading* a response. A "simple" request
  (e.g. ``fetch(url, {method: "POST", mode: "no-cors"})`` with no body, or a form
  post) is still *sent* and executed. Body-less endpoints such as
  ``POST /api/ican/demo/start`` were therefore reachable from any web page the
  operator happened to open in a browser on the control PC (CSRF).
* Browsers do not apply CORS to WebSockets at all, so any page could open
  ``ws://127.0.0.1:8000/ws`` and send ``playback`` commands (cross-site WebSocket
  hijacking).
* A DNS-rebinding page is *same-origin* with the attacker's host name, so CORS
  never engages; only a Host-header check stops it.

WHAT IT ENFORCES (in order)
---------------------------
1. Host header: must be a loopback name, an IP literal, or a name listed in
   ``AQUAFLOW_ALLOWED_HOSTS``. Defeats DNS rebinding.
2. Origin: for every WebSocket handshake and every non-safe HTTP method
   (POST/PUT/PATCH/DELETE), a *present* ``Origin`` header must be an allowed
   origin (the CORS allow-list, any loopback origin, or same-origin with the
   Host). Requests without an ``Origin`` header are non-browser clients (curl,
   the Electron main process, tests) and are not affected — a browser always
   sends ``Origin`` on these requests, so a hostile page cannot omit it.
3. Optional API token: when ``AQUAFLOW_API_TOKEN`` is set, every request except
   ``GET /api/health`` and CORS preflights must present it, as
   ``Authorization: Bearer <token>``, ``X-AquaFlow-Token: <token>``, or — for the
   WebSocket only, because browsers cannot set headers there — ``?token=<token>``.
   Required whenever the API is bound to a non-loopback interface (see
   ``check_bind_exposure``).

This is a pure ASGI middleware so it covers WebSocket scopes, which Starlette's
``BaseHTTPMiddleware`` does not.
"""
from __future__ import annotations

import hmac
import ipaddress
import logging
import os
import re
from typing import Iterable, Optional
from urllib.parse import parse_qs, urlsplit

from starlette.responses import JSONResponse

logger = logging.getLogger("aquaflow.security")

TOKEN_ENV = "AQUAFLOW_API_TOKEN"
ALLOWED_HOSTS_ENV = "AQUAFLOW_ALLOWED_HOSTS"
ALLOW_UNAUTHENTICATED_LAN_ENV = "AQUAFLOW_ALLOW_UNAUTHENTICATED_LAN"

# Same shape as the CORS allow_origin_regex in main.py, plus the IPv6 loopback.
LOOPBACK_ORIGIN_RE = re.compile(
    r"^https?://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$", re.IGNORECASE)

SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})

# Paths that never need the API token (liveness probes used by the desktop launcher).
PUBLIC_PATHS = frozenset({"/api/health"})

# Host names that always resolve locally. "testserver" is Starlette's TestClient
# default Host; it is not a resolvable public name, so allowing it is harmless.
_LOCAL_HOST_NAMES = frozenset({"localhost", "testserver"})

_TRUTHY = ("1", "true", "yes", "on")


# ── pure helpers (unit-tested directly) ──────────────────────────────────────
def host_name(host_header: str) -> str:
    """'127.0.0.1:8000' → '127.0.0.1'; '[::1]:8000' → '::1'; 'Example.COM' → 'example.com'."""
    h = (host_header or "").strip().lower()
    if h.startswith("["):
        end = h.find("]")
        return h[1:end] if end != -1 else h[1:]
    if h.count(":") == 1:
        h = h.split(":", 1)[0]
    return h


def _is_ip_literal(name: str) -> bool:
    try:
        ipaddress.ip_address(name)
        return True
    except ValueError:
        return False


def is_loopback_bind(host: str) -> bool:
    """True when a *bind* address only listens on the local machine."""
    name = host_name(host)
    if name == "localhost":
        return True
    try:
        return ipaddress.ip_address(name).is_loopback
    except ValueError:
        return False


def is_host_allowed(host_header: str, extra_hosts: Iterable[str] = ()) -> bool:
    """Host-header policy (anti DNS-rebinding). An absent Host (HTTP/1.0 tools)
    is allowed — a browser always sends one."""
    name = host_name(host_header)
    if not name:
        return True
    if name in _LOCAL_HOST_NAMES or name.endswith(".localhost"):
        return True
    if _is_ip_literal(name):
        return True
    return name in {h.strip().lower() for h in extra_hosts if h.strip()}


def is_origin_allowed(origin: str, allowed_origins: Iterable[str], host_header: str = "") -> bool:
    """Origin policy for state-changing requests and WebSocket handshakes."""
    origin = (origin or "").strip()
    if not origin:
        return True
    if origin in set(allowed_origins):
        return True
    if LOOPBACK_ORIGIN_RE.match(origin):
        return True
    # Same-origin (page served from the API host itself). Safe only together
    # with the Host check above, which rejects rebinding host names.
    try:
        netloc = urlsplit(origin).netloc.lower()
    except ValueError:
        return False
    return bool(netloc) and netloc == (host_header or "").strip().lower()


def extract_token(headers: dict, query_string: bytes, is_websocket: bool) -> Optional[str]:
    auth = headers.get("authorization", "")
    if auth[:7].lower() == "bearer ":
        return auth[7:].strip()
    if headers.get("x-aquaflow-token"):
        return headers["x-aquaflow-token"].strip()
    if is_websocket and query_string:
        values = parse_qs(query_string.decode("latin-1")).get("token")
        if values:
            return values[0]
    return None


def configured_api_token(env=None) -> Optional[str]:
    env = os.environ if env is None else env
    token = (env.get(TOKEN_ENV) or "").strip()
    return token or None


def configured_extra_hosts(env=None) -> list[str]:
    env = os.environ if env is None else env
    return [h.strip() for h in (env.get(ALLOWED_HOSTS_ENV) or "").split(",") if h.strip()]


def check_bind_exposure(host: str, env=None) -> Optional[str]:
    """Refusal reason when binding ``host`` would expose the unauthenticated
    control API to the network; None when the bind is acceptable.

    Binding to a non-loopback address requires AQUAFLOW_API_TOKEN, unless the
    operator explicitly accepts the risk with AQUAFLOW_ALLOW_UNAUTHENTICATED_LAN=1
    (e.g. an isolated commissioning network)."""
    env = os.environ if env is None else env
    if is_loopback_bind(host) or configured_api_token(env):
        return None
    if str(env.get(ALLOW_UNAUTHENTICATED_LAN_ENV, "")).strip().lower() in _TRUTHY:
        logger.warning(
            "AquaFlow API bound to %s WITHOUT authentication (%s=1). Anyone on this "
            "network can control the fountain.", host, ALLOW_UNAUTHENTICATED_LAN_ENV)
        return None
    return (
        f"Refusing to bind the AquaFlow control API to {host!r} without authentication: "
        f"every device on that network could start pumps and write PLC tags. Either bind "
        f"to 127.0.0.1 (the default), set {TOKEN_ENV} to a long random secret, or — on an "
        f"isolated network only — set {ALLOW_UNAUTHENTICATED_LAN_ENV}=1.")


# ── the middleware ───────────────────────────────────────────────────────────
class RequestGuardMiddleware:
    def __init__(self, app, *, allowed_origins: Iterable[str],
                 api_token: Optional[str] = None,
                 extra_hosts: Iterable[str] = ()):
        self.app = app
        self.allowed_origins = frozenset(allowed_origins)
        self.api_token = api_token or None
        self.extra_hosts = tuple(extra_hosts)

    async def __call__(self, scope, receive, send):
        scope_type = scope.get("type")
        if scope_type not in ("http", "websocket"):
            await self.app(scope, receive, send)
            return

        headers = {k.decode("latin-1").lower(): v.decode("latin-1")
                   for k, v in scope.get("headers") or []}
        is_ws = scope_type == "websocket"
        method = "GET" if is_ws else scope.get("method", "GET").upper()
        host = headers.get("host", "")
        path = scope.get("path", "")

        if not is_host_allowed(host, self.extra_hosts):
            logger.warning("Refused request for %s: Host %r not allowed", path, host)
            await self._reject(scope, receive, send, 403,
                               f"Host {host_name(host)!r} is not allowed "
                               f"(add it to {ALLOWED_HOSTS_ENV})")
            return

        origin = headers.get("origin")
        if origin is not None and (is_ws or method not in SAFE_METHODS):
            if not is_origin_allowed(origin, self.allowed_origins, host):
                logger.warning("Refused cross-origin %s %s from Origin %r",
                               "WebSocket" if is_ws else method, path, origin)
                await self._reject(scope, receive, send, 403,
                                   "Cross-origin request refused")
                return

        if self.api_token and method != "OPTIONS" and path not in PUBLIC_PATHS:
            supplied = extract_token(headers, scope.get("query_string", b""), is_ws)
            if not supplied or not hmac.compare_digest(
                    supplied.encode("utf-8"), self.api_token.encode("utf-8")):
                await self._reject(scope, receive, send, 401,
                                   "Missing or invalid API token")
                return

        await self.app(scope, receive, send)

    @staticmethod
    async def _reject(scope, receive, send, status: int, detail: str):
        if scope["type"] == "websocket":
            # Closing before accept makes the server answer the handshake with 403.
            await send({"type": "websocket.close", "code": 1008, "reason": detail[:120]})
            return
        await JSONResponse({"detail": detail}, status_code=status)(scope, receive, send)
