"""
security/paths.py + the routes that use it — client-supplied names must never
steer a file-system path outside its directory.
"""
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from security.paths import is_safe_identifier, resolve_within, safe_filename


@pytest.mark.parametrize("raw,expected", [
    ("song.mp3", "song.mp3"),
    ("..\\..\\..\\evil.mp3", "evil.mp3"),
    ("../../etc/passwd", "passwd"),
    ("C:\\Windows\\win.ini", "win.ini"),
    ("a\x00b.wav", "ab.wav"),
    ("..", "upload"),
    ("", "upload"),
    (None, "upload"),
    ("my track: remix?.mp3", "my track_ remix_.mp3"),
    ("ሙዚቃ.mp3", "ሙዚቃ.mp3"),                  # non-Latin names survive
])
def test_safe_filename(raw, expected):
    assert safe_filename(raw) == expected


def test_safe_filename_bounds_length_but_keeps_extension():
    name = safe_filename("x" * 400 + ".flac")
    assert len(name) <= 150 and name.endswith(".flac")


@pytest.mark.parametrize("value,ok", [
    ("My Show", True), ("show_1-final", True),
    ("..\\..\\secret", False), ("../x", False), ("a/b", False), ("..", False),
    ("C:x", False), ("", False), ("x\x00", False),
])
def test_is_safe_identifier(value, ok):
    assert is_safe_identifier(value) is ok


def test_resolve_within(tmp_path):
    assert resolve_within(tmp_path, "a.txt") == (tmp_path / "a.txt").resolve()
    for bad in ("../a.txt", "..\\a.txt", "", "."):
        with pytest.raises(ValueError):
            resolve_within(tmp_path, bad)


def test_show_routes_reject_traversal_ids():
    from main import app
    c = TestClient(app)
    for method in ("get", "delete"):
        r = getattr(c, method)("/api/shows/..%5C..%5Csecret")
        assert r.status_code == 400, (method, r.status_code)
    assert c.get("/api/shows/..%5C..%5Csecret/download").status_code == 400


def test_show_round_trip_with_non_latin_name():
    """Shows were written in the Windows ANSI code page: a non-Latin name was a 500."""
    from main import app
    from app_state import SHOWS_DIR
    c = TestClient(app)
    name = "ፏፏቴ audit test"
    body = {"aquaflow": "1", "savedAt": "2026-12-09T00:00:00Z", "show": {"name": name}}
    r = c.post("/api/shows/", json=body)
    assert r.status_code == 200, r.text
    show_id = r.json()["show_id"]
    try:
        assert c.get(f"/api/shows/{show_id}").json()["show"]["name"] == name
    finally:
        (SHOWS_DIR / f"{show_id}.aqua").unlink(missing_ok=True)


def test_audio_upload_cannot_write_outside_audio_dir():
    import api.routes.audio as audio
    from main import app
    c = TestClient(app)
    outside = (audio.AUDIO_DIR / ".." / "evil_audit.wav").resolve()
    r = c.post("/api/audio/upload",
               files={"file": ("..\\evil_audit.wav", b"RIFF0000WAVE", "audio/wav")})
    assert r.status_code == 200, r.text
    job_id = r.json()["job_id"]
    try:
        assert not outside.exists()
        stored = audio._jobs[job_id]["stored_name"]
        assert "\\" not in stored and "/" not in stored and ".." not in stored
        assert r.json()["filename"] == "..\\evil_audit.wav"   # original kept as display text
    finally:
        c.delete(f"/api/audio/{job_id}")
        outside.unlink(missing_ok=True)


def test_sync_to_show_pump_clips_carry_start_and_end():
    """The pump clip dict literally had "end" twice and no "start"."""
    import api.routes.audio as audio
    from main import app
    audio._jobs["audit_sync"] = {
        "job_id": "audit_sync", "status": "complete", "filename": "x.wav",
        "result": {"bpm": 120.0, "duration": 20.0, "filename": "x.wav", "beats": [],
                   "key": "C", "mood": "calm",
                   "sections": [{"start": 0.0, "end": 8.0, "label": "intro", "energy": 0.4},
                                {"start": 8.0, "end": 20.0, "label": "chorus", "energy": 0.9}]},
    }
    try:
        r = TestClient(app).post("/api/audio/sync-to-show", json={"job_id": "audit_sync"})
        assert r.status_code == 200, r.text
        tracks = r.json()["tracks"]
        pump = next(t for t in tracks if t["id"] == "track_pump")
        assert [(c["start"], c["end"]) for c in pump["clips"]] == [(0.0, 8.0), (8.0, 20.0)]
    finally:
        audio._jobs.pop("audit_sync", None)


def test_compiled_bundle_routes_reject_traversal_ids():
    from main import app
    c = TestClient(app)
    assert c.delete("/api/compiler/bundles/..%5C..%5Cx").status_code == 400
    assert c.post("/api/compiler/load/..%5C..%5Cx").status_code == 400


def test_program_and_geometry_ids_cannot_leave_their_directories():
    from main import app
    from services.geometry_service import get_geometry_service
    c = TestClient(app)
    assert c.delete("/api/show-programmer/programs/..%5C..%5Cx").status_code == 400
    assert get_geometry_service().load_project(r"..\..\x") is None
    assert get_geometry_service().delete_project("../x") is False
