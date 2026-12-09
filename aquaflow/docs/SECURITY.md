# AquaFlow Security Model

This document describes how the AquaFlow backend decides **who may talk to it**. It
covers IT security only. Physical safety (interlocks, E-stop, permits) is handled by the
safety kernel and is described in [RUNTIME_ARCHITECTURE.md](RUNTIME_ARCHITECTURE.md).

## What the backend exposes

One FastAPI process (`backend/main.py`) serves about 400 HTTP endpoints under `/api` and
one WebSocket at `/ws`. Many of them reach physical equipment: starting shows, arming
I-CAN output, writing PLC tags and commanding VFD speed. **There are no user accounts or
roles.** Any client that is admitted can do anything. The protection is therefore
entirely at the network boundary, as described below.

## Layers, in order

| # | Control | Where | Protects against |
|---|---------|-------|------------------|
| 1 | **Loopback bind by default.** `main.py`, `run.py`, `engine_entry.py` and `start-backend.cmd` all bind `127.0.0.1`. | entry points | Other machines on the network. |
| 2 | **Bind-exposure refusal.** A non-loopback `AQUAFLOW_HOST` makes the process exit unless `AQUAFLOW_API_TOKEN` is set, or `AQUAFLOW_ALLOW_UNAUTHENTICATED_LAN=1` explicitly accepts the risk. | `security/request_guard.py::check_bind_exposure` | Accidentally publishing an unauthenticated control API. |
| 3 | **Host-header check.** The Host must be a loopback name, an IP literal, or a name listed in `AQUAFLOW_ALLOWED_HOSTS`. | `RequestGuardMiddleware` | DNS-rebinding pages, which are "same-origin", so CORS never applies. |
| 4 | **Origin check** on every WebSocket handshake and every POST/PUT/PATCH/DELETE that carries an `Origin` header. The origin must be in the CORS allow-list, be a loopback origin, or match the Host. | `RequestGuardMiddleware` | CSRF from any web page open on the control PC, including body-less "simple" POSTs, which CORS does not stop. Also cross-site WebSocket hijacking (browsers do not apply CORS to WebSockets). |
| 5 | **Optional API token.** When `AQUAFLOW_API_TOKEN` is set, every request except `GET /api/health` and CORS preflights must send it. | `RequestGuardMiddleware` | Other machines, once the API is deliberately exposed. |
| 6 | **CORS allow-list.** Fixed localhost dev ports, any `127.0.0.1`/`localhost` port, plus `AQUAFLOW_CORS_ORIGINS`. The literal origin `"null"` is **not** allowed. | `main.py` | Foreign pages reading responses. |
| 7 | **Path safety.** Client-supplied file names and ids are reduced to safe base names or rejected. | `security/paths.py` | Path traversal on upload, read and delete (Windows `\` included). |

Requests **without** an `Origin` header (curl, scripts, the Electron main process, tests)
pass the Origin check. That is safe because browsers always send `Origin` on the request
types that are checked, so a hostile page cannot drop it.

## How to send the token

| Client | How |
|--------|-----|
| HTTP | `Authorization: Bearer <token>` or `X-AquaFlow-Token: <token>` |
| WebSocket | `ws://host:8000/ws?token=<token>` (browsers cannot set WebSocket headers) |
| Web UI | Open the UI once with `?token=<token>`, store it in `localStorage["aquaflow.apiToken"]`, or build with `VITE_API_TOKEN`. `src/utils/apiAuth.js` attaches it to backend requests only. |

The WebSocket query token can show up in local access logs. Treat those logs as
sensitive when a token is in use.

## Configuration reference

| Variable | Default | Meaning |
|----------|---------|---------|
| `AQUAFLOW_HOST` | `127.0.0.1` | Bind address. |
| `AQUAFLOW_PORT` | `8000` | Bind port (the desktop launcher picks a free one). |
| `AQUAFLOW_API_TOKEN` | unset | Shared secret. Required for any non-loopback bind. |
| `AQUAFLOW_ALLOW_UNAUTHENTICATED_LAN` | unset | `1` permits a non-loopback bind without a token. Use only on an isolated network. |
| `AQUAFLOW_ALLOWED_HOSTS` | unset | Extra Host-header names to accept, comma-separated (e.g. `fountain-pc`). |
| `AQUAFLOW_CORS_ORIGINS` | unset | Extra allowed browser origins, comma-separated. |
| `AQUAFLOW_LICENSE_SECRET` | required | License HMAC secret (see `docs/guides/LICENSE-ADMIN.md`). |

## Known limitations (not fixed)

* **No accounts, roles or audit identity.** Every admitted client is equivalent, and
  "who pressed it" is recorded only as a free-text `user` field on some commands. A
  multi-operator site needs real authentication (per-user credentials) and
  authorization (for example, viewer / operator / commissioning-engineer roles).
* **The license is HMAC with a symmetric secret** that ships with each installation, so a
  determined user can extract it and forge a license. The fix is asymmetric (Ed25519)
  signing, which means re-issuing all licenses. This is already noted in
  `desktop/app-config.js`.
* **No TLS.** On loopback this does not matter. On a network it does: use a TLS-terminating
  reverse proxy, or keep the network isolated.
* **The dev safety bypass is guarded by environment flags.** `services/hardware/bench_safety.py`
  refuses it when `AQUAFLOW_HARDWARE_COMMISSIONED` is set, but that flag is itself an
  environment variable rather than a recorded commissioning artefact. Never set
  `AQUAFLOW_DEV_MODE` / `AQUAFLOW_UNSAFE_DEV` on a machine wired to equipment.
