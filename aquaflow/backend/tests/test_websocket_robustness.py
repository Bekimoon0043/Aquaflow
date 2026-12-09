"""
The operator WebSocket must survive bad input: a malformed frame or an invalid
argument is answered with an error message and the connection stays usable. Before,
``float("abc")`` in set_bpm (or any non-JSON frame) killed the connection and left
the dead socket in the broadcast list.
"""
from fastapi.testclient import TestClient


def _drain_until(ws, wanted_type, limit=20):
    for _ in range(limit):
        msg = ws.receive_json()
        if msg.get("type") == wanted_type:
            return msg
    raise AssertionError(f"no {wanted_type!r} message")


def test_bad_frames_do_not_kill_the_connection():
    import main
    c = TestClient(main.app)
    with c.websocket_connect("/ws") as ws:
        assert ws.receive_json()["type"] == "init"

        ws.send_text("this is not json")
        assert "Malformed" in _drain_until(ws, "error")["message"]

        ws.send_json({"type": "set_bpm", "bpm": "abc"})
        assert "bpm" in _drain_until(ws, "error")["message"]

        ws.send_text('{"type": "set_bpm", "bpm": NaN}')     # Python's json accepts NaN
        assert "bpm" in _drain_until(ws, "error")["message"]

        ws.send_json({"type": "playback", "action": "seek", "position": "far"})
        assert "position" in _drain_until(ws, "error")["message"]

        # Still alive and serving real commands.
        ws.send_json({"type": "request_show_snapshot"})
        assert _drain_until(ws, "show_snapshot")["type"] == "show_snapshot"
    assert all(s is not None for s in main.ws_manager.active)


def test_socket_is_unregistered_when_client_leaves():
    import main
    c = TestClient(main.app)
    before = len(main.ws_manager.active)
    with c.websocket_connect("/ws") as ws:
        ws.receive_json()
        assert len(main.ws_manager.active) == before + 1
    # finally-block cleanup runs on any exit path
    assert len(main.ws_manager.active) == before
