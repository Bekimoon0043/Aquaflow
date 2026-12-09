"""
security/request_guard.py — network admission control.

Covers the three policies (Host, Origin, optional token) as pure functions and
through the real ASGI stack, plus the bind-exposure refusal used by every launcher.
The main app is exercised too, so the guard is proven to be wired where it matters:
a cross-site page can no longer POST to the API or open the control WebSocket.
"""
import pytest
from fastapi import FastAPI, WebSocket
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from security.request_guard import (
    RequestGuardMiddleware, check_bind_exposure, extract_token, host_name,
    is_host_allowed, is_loopback_bind, is_origin_allowed,
)

ALLOWED = ["http://localhost:3000"]


# ── pure policy ──────────────────────────────────────────────────────────────
@pytest.mark.parametrize("header,name", [
    ("127.0.0.1:8000", "127.0.0.1"), ("[::1]:8000", "::1"), ("LOCALHOST", "localhost"),
    ("example.com:80", "example.com"), ("", ""),
])
def test_host_name(header, name):
    assert host_name(header) == name


@pytest.mark.parametrize("host,ok", [
    ("127.0.0.1:8000", True), ("localhost:8000", True), ("[::1]:8000", True),
    ("192.168.1.20:8000", True),          # IP literal (LAN access) — not a rebinding vector
    ("testserver", True), ("app.localhost", True), ("", True),
    ("evil.example.com:8000", False),     # DNS-rebinding host name
    ("fountain-pc:8000", False),          # unknown names must be listed explicitly
])
def test_host_policy(host, ok):
    assert is_host_allowed(host) is ok


def test_extra_hosts_are_honoured():
    assert is_host_allowed("fountain-pc:8000", ["fountain-pc"])


@pytest.mark.parametrize("origin,ok", [
    ("http://localhost:3000", True),            # explicit allow-list
    ("http://127.0.0.1:51234", True),           # packaged UI server on a random port
    ("http://[::1]:5173", True),
    ("https://evil.example.com", False),
    ("null", False),                            # sandboxed iframe / data: URL on any site
    ("http://localhost.evil.com", False),
])
def test_origin_policy(origin, ok):
    assert is_origin_allowed(origin, ALLOWED, "127.0.0.1:8000") is ok


def test_same_origin_is_allowed():
    assert is_origin_allowed("http://192.168.1.20:8000", ALLOWED, "192.168.1.20:8000")
    assert not is_origin_allowed("http://192.168.1.21:8000", ALLOWED, "192.168.1.20:8000")


def test_token_extraction():
    assert extract_token({"authorization": "Bearer abc"}, b"", False) == "abc"
    assert extract_token({"x-aquaflow-token": "abc"}, b"", False) == "abc"
    assert extract_token({}, b"token=abc", True) == "abc"
    assert extract_token({}, b"token=abc", False) is None   # query token: WebSocket only


@pytest.mark.parametrize("host,loop", [
    ("127.0.0.1", True), ("localhost", True), ("::1", True), ("127.0.0.2", True),
    ("0.0.0.0", False), ("192.168.1.20", False), ("::", False),
])
def test_loopback_bind(host, loop):
    assert is_loopback_bind(host) is loop


def test_bind_exposure_policy():
    assert check_bind_exposure("127.0.0.1", env={}) is None
    assert "Refusing" in check_bind_exposure("0.0.0.0", env={})
    assert check_bind_exposure("0.0.0.0", env={"AQUAFLOW_API_TOKEN": "s3cret"}) is None
    assert check_bind_exposure(
        "0.0.0.0", env={"AQUAFLOW_ALLOW_UNAUTHENTICATED_LAN": "1"}) is None


# ── through a real ASGI stack ────────────────────────────────────────────────
def _app(token=None):
    app = FastAPI()

    @app.get("/api/health")
    async def health():
        return {"ok": True}

    @app.get("/api/thing")
    async def thing():
        return {"thing": 1}

    @app.post("/api/start")
    async def start():
        return {"started": True}

    @app.websocket("/ws")
    async def ws(socket: WebSocket):
        await socket.accept()
        await socket.send_json({"hello": True})
        await socket.close()

    app.add_middleware(RequestGuardMiddleware, allowed_origins=ALLOWED, api_token=token)
    return app


def test_body_less_cross_site_post_is_refused():
    c = TestClient(_app())
    r = c.post("/api/start", headers={"Origin": "https://evil.example.com"})
    assert r.status_code == 403


def test_trusted_and_originless_posts_pass():
    c = TestClient(_app())
    assert c.post("/api/start", headers={"Origin": "http://localhost:3000"}).status_code == 200
    assert c.post("/api/start").status_code == 200            # curl / Electron main / tests


def test_cross_site_get_is_not_blocked_by_origin():
    # Reads are protected by CORS (the browser hides the response); only state
    # changes need the Origin check.
    c = TestClient(_app())
    assert c.get("/api/thing", headers={"Origin": "https://evil.example.com"}).status_code == 200


def test_rebinding_host_is_refused_even_for_get():
    c = TestClient(_app())
    assert c.get("/api/thing", headers={"Host": "evil.example.com:8000"}).status_code == 403


def test_cross_site_websocket_is_refused():
    c = TestClient(_app())
    with pytest.raises(WebSocketDisconnect):
        with c.websocket_connect("/ws", headers={"Origin": "https://evil.example.com"}) as s:
            s.receive_json()
    with c.websocket_connect("/ws", headers={"Origin": "http://127.0.0.1:4000"}) as s:
        assert s.receive_json() == {"hello": True}


def test_token_mode():
    c = TestClient(_app(token="s3cret"))
    assert c.get("/api/health").status_code == 200                 # liveness stays public
    assert c.get("/api/thing").status_code == 401
    assert c.get("/api/thing", headers={"Authorization": "Bearer wrong"}).status_code == 401
    assert c.get("/api/thing", headers={"Authorization": "Bearer s3cret"}).status_code == 200
    assert c.post("/api/start", headers={"X-AquaFlow-Token": "s3cret"}).status_code == 200
    with pytest.raises(WebSocketDisconnect):
        with c.websocket_connect("/ws") as s:
            s.receive_json()
    with c.websocket_connect("/ws?token=s3cret") as s:
        assert s.receive_json() == {"hello": True}


# ── wired into the real application ──────────────────────────────────────────
def test_main_app_refuses_cross_site_control():
    from main import app, ALLOWED_ORIGINS
    assert "null" not in ALLOWED_ORIGINS
    c = TestClient(app)
    r = c.post("/api/ican/demo/start", headers={"Origin": "https://evil.example.com"})
    assert r.status_code == 403
    with pytest.raises(WebSocketDisconnect):
        with c.websocket_connect("/ws", headers={"Origin": "null"}) as s:
            s.receive_json()
