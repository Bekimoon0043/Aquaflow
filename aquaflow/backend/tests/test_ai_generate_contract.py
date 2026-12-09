"""
Contract of POST /api/ai/generate — the endpoint Show Studio's rule-based composer
calls (frontend/src/show/showModel.js::aiRecipes reads analysis.sections and
show.notes). Whatever engine sits behind it must keep this shape.
"""
import pytest
from fastapi.testclient import TestClient


@pytest.fixture(scope="module")
def client():
    from main import app
    return TestClient(app)


def _generate(client, **body):
    payload = {"prompt": "", "duration": 60.0, "bpm": 120.0, "mood": "energetic",
               "include_flame": False, "include_laser": False, "include_fog": False}
    payload.update(body)
    r = client.post("/api/ai/generate", json=payload)
    assert r.status_code == 200, r.text
    return r.json()


def test_response_shape_used_by_show_studio(client):
    out = _generate(client, prompt="flowing blue wave", duration=48)
    assert out["status"] == "generated"
    assert isinstance(out["show"]["notes"], str) and out["show"]["notes"]
    assert out["show"]["bpm"] == 120.0 and out["show"]["duration"] == 48
    sections = out["analysis"]["sections"]
    assert sections, "Show Studio refuses a response without sections"
    for s in sections:
        assert set(s) >= {"start", "end", "label", "energy"}
        assert 0 <= s["start"] < s["end"] <= 48 + 1e-6
        assert 0 <= s["energy"] <= 1
    assert {"bpm", "mood", "key", "beat_count"} <= set(out["analysis"])


def test_tracks_are_playable_clips(client):
    out = _generate(client, prompt="dramatic show", duration=90)
    types = {t["type"] for t in out["tracks"]}
    assert {"pump", "lighting"} <= types
    for t in out["tracks"]:
        assert set(t) >= {"id", "label", "type", "color", "deviceId", "clips"}
        for c in t["clips"]:
            assert 0 <= c["start"] < c["end"] <= 90 + 1e-6
            assert 0 <= c["intensity"] <= 100


def test_effect_flags(client):
    plain = {t["type"] for t in _generate(client)["tracks"]}
    assert not {"flame", "laser", "fog"} & plain
    flagged = {t["type"] for t in _generate(client, include_flame=True, include_laser=True,
                                             include_fog=True)["tracks"]}
    assert {"flame", "laser", "fog"} <= flagged


def test_invalid_input_is_a_client_error(client):
    r = client.post("/api/ai/generate", json={"prompt": "x", "duration": "long"})
    assert r.status_code == 422
