"""
The merged show generator (services/ai/show_generator.py): one engine behind
/api/ai/generate, /api/ai-show/generate and /api/choreography/*.
"""
from fastapi.testclient import TestClient

from services.ai.show_generator import generate_show, requested_effects


def _types(out):
    return {t["type"] for t in out["timelineTracks"]}


def test_generic_fountain_and_fixture_mode_are_the_same_engine():
    generic = generate_show("dramatic show with fire", duration=60)
    designed = generate_show("dramatic show with fire", [
        {"id": "p1", "type": "jet"}, {"id": "l1", "type": "rgb_light"}], duration=60)
    # same interpretation, same section plan …
    assert generic["sections"] == designed["sections"]
    assert generic["interpretation"]["mood"] == designed["interpretation"]["mood"]
    # … but only the designed fixtures are choreographed, with a warning for the rest.
    assert "flame" in _types(generic)
    assert "flame" not in _types(designed)
    assert any("flame" in w for w in designed["warnings"])


def test_negation_switches_off_always_present_types():
    out = generate_show("water only show, no lights", duration=30)
    assert "lighting" not in _types(out) and "pump" in _types(out)


def test_explicit_effect_switches_override_the_prompt():
    on = generate_show("calm evening", duration=30, effects={"laser": True})
    off = generate_show("show with lasers", duration=30, effects={"laser": False})
    assert "laser" in _types(on)
    assert "laser" not in _types(off)


def test_explicit_short_duration_is_honoured():
    # Show Studio composes short segments; only text-parsed durations get the 8 s floor.
    assert generate_show("", duration=4)["show"]["duration"] == 4
    assert generate_show("a 3 second show")["show"]["duration"] == 8


def test_requested_effects_ignores_mood_defaults_and_negations():
    assert requested_effects("energetic party") == set()          # mood ≠ request
    assert requested_effects("fire and lasers") == {"flame", "laser"}
    assert "flame" not in requested_effects("lasers, no fire")


def test_ai_generate_sections_follow_the_prompt_mood():
    """Since the merge, /api/ai/generate uses the full prompt interpreter: a calm
    prompt yields calmer sections than an energetic one (the old engine ignored it)."""
    from main import app
    c = TestClient(app)

    def mean_energy(prompt, mood):
        r = c.post("/api/ai/generate", json={"prompt": prompt, "duration": 60, "bpm": 120,
                                             "mood": mood, "include_fog": False})
        s = r.json()["analysis"]["sections"]
        return sum(x["energy"] for x in s) / len(s)

    assert mean_energy("serene peaceful zen garden", "calm") < \
        mean_energy("high-energy vibrant party", "energetic")


def test_all_three_endpoints_answer_from_the_same_engine():
    from main import app
    c = TestClient(app)
    body = {"prompt": "romantic wedding show", "duration": 40, "bpm": 90}
    a = c.post("/api/ai-show/generate", json=body).json()
    b = c.post("/api/choreography/generate", json={**body, "fixtures": [
        {"id": "p", "type": "jet"}, {"id": "l", "type": "light"}]}).json()
    g = c.post("/api/ai/generate", json={**body, "mood": "romantic", "include_fog": False}).json()
    assert a["sections"] == b["sections"] == g["analysis"]["sections"]
    assert a["interpretation"]["mood"] == b["interpretation"]["mood"] == "romantic"
