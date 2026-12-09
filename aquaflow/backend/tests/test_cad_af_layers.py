"""AquaFlow CAD layer standard (AF- layers): a drawing made only with AF- layers imports
item for item — exact catalogue keys, basins / islands, depth zones excluded from basins,
pipes with type and DN, land from closed outlines, guide lines.
Standard: frontend/src/engineering/cadLayerStandard.js (generated: services/cad/af_layer_standard.py).
"""
import ezdxf
import pytest

from services.cad import af_layers
from services.cad.af_layer_standard import FAMILIES, ITEM_LAYERS, SITE_LAYERS
from services.cad.importer import import_dxf_bytes
from tests import cad_fixtures as F


def _square(x, y, w, h):
    return [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]


def af_site():
    doc = ezdxf.new("R2018")
    doc.header["$INSUNITS"] = 6
    for name in ("AF-BASIN", "AF-BASIN-ISLAND", "AF-DEPTH-DEEP", "AF-LAND-GRASS", "AF-LAND-AUDIENCE",
                 "AF-PIPE-SUPPLY-DN50", "AF-PIPE-RETURN", "AF-GUIDE", "AF-NOZ-GEYSER", "AF-LGT",
                 "AF-PMP-SUBMERSIBLE_3KW", "AF-NOZ-STRAIGHT_DN15-RING1", "XR|AF-LSR-RGB_20W", "0"):
        if name != "0" and "|" not in name:
            doc.layers.add(name)
    # the plugin's symbol: circle + tick + TAG / AF_ITEM attributes
    blk = doc.blocks.new("AF_FIXTURE")
    blk.add_circle((0, 0), 0.15)
    blk.add_line((0, 0), (0.25, 0))
    blk.add_attdef("TAG", (0.2, 0.2), dxfattribs={"height": 0.1})
    blk.add_attdef("AF_ITEM", (0.2, 0.0), dxfattribs={"height": 0.1, "flags": 1})
    msp = doc.modelspace()
    msp.add_lwpolyline(_square(0, 0, 20, 10), close=True, dxfattribs={"layer": "AF-BASIN"})
    msp.add_lwpolyline(_square(8, 4, 2, 2), close=True, dxfattribs={"layer": "AF-BASIN-ISLAND"})
    msp.add_lwpolyline(_square(1, 1, 5, 5), close=True, dxfattribs={"layer": "AF-DEPTH-DEEP"})
    msp.add_lwpolyline(_square(-10, -10, 40, 5), close=True, dxfattribs={"layer": "AF-LAND-GRASS"})
    msp.add_lwpolyline(_square(-10, 12, 40, 5), close=True, dxfattribs={"layer": "AF-LAND-AUDIENCE"})
    msp.add_lwpolyline([(0, -2), (10, -2), (10, 2)], dxfattribs={"layer": "AF-PIPE-SUPPLY-DN50"})
    msp.add_line((0, -3), (20, -3), dxfattribs={"layer": "AF-PIPE-RETURN"})
    msp.add_lwpolyline([(2, 8), (18, 8)], dxfattribs={"layer": "AF-GUIDE"})
    # 1: plugin block on an exact item layer
    ins = msp.add_blockref("AF_FIXTURE", (3, 3), dxfattribs={"layer": "AF-NOZ-GEYSER", "rotation": 30})
    ins.add_auto_attribs({"TAG": "N1", "AF_ITEM": "nozzle_geyser"})
    # 2: plugin block on the family layer, the attribute names the item
    ins = msp.add_blockref("AF_FIXTURE", (5, 3), dxfattribs={"layer": "AF-LGT"})
    ins.add_auto_attribs({"TAG": "L1", "AF_ITEM": "light_uw_rgbw_72w"})
    # 3: plain circle on an item layer (no plugin)
    msp.add_circle((15, 5), 0.6, dxfattribs={"layer": "AF-PMP-SUBMERSIBLE_3KW"})
    # 4: point on an item layer with a free note after the item name
    msp.add_point((12, 2), dxfattribs={"layer": "AF-NOZ-STRAIGHT_DN15-RING1"})
    # 5: block on layer 0 named only by its AF_ITEM attribute
    ins = msp.add_blockref("AF_FIXTURE", (6, 6), dxfattribs={"layer": "0"})
    ins.add_auto_attribs({"TAG": "X1", "AF_ITEM": "AF-FOG-MIST_RING_PRO"})
    return doc


@pytest.fixture(scope="module")
def imp():
    return import_dxf_bytes(F.to_bytes(af_site()), "af.dxf")


def test_generated_table_is_consistent():
    assert len(ITEM_LAYERS) > 800
    assert len(set(ITEM_LAYERS.values())) == len(ITEM_LAYERS)
    for name, key in ITEM_LAYERS.items():
        r = af_layers.resolve(name)
        assert r and r["kind"] == "item" and r["key"] == key and r["exact"]
    for code, (_type, default) in FAMILIES.items():
        r = af_layers.resolve("AF-" + code)
        assert r["key"] == default and not r["exact"]
    for name in SITE_LAYERS:
        assert af_layers.resolve(name)["kind"] == SITE_LAYERS[name]["kind"]


def test_resolve_rules():
    assert af_layers.resolve("site|af-noz-geyser-ring1")["key"] == "nozzle_geyser"
    assert af_layers.resolve("AF-PIPE-RETURN-DN80") == {"kind": "pipe", "pipeType": "return_", "dn": 80}
    assert af_layers.resolve("AF-DEPTH-SHALLOW")["zone"] == "shallow"
    assert af_layers.resolve("AF-LAND-AUDIENCE") == {"kind": "land", "surface": "audience"}
    assert af_layers.resolve("NOZZLES") is None
    assert af_layers.resolve("AF-UNKNOWN") is None
    assert af_layers.item_from_value("AF-NOZ-GEYSER") == "nozzle_geyser"
    assert af_layers.item_from_value("Nozzle_Geyser") == "nozzle_geyser"
    assert af_layers.item_from_value("no such item") is None


def test_items_resolve_to_exact_catalogue_keys(imp):
    cands = imp["recognition"]["candidates"]
    by_tag = {c["tag"]: c for c in cands if c["tag"]}
    assert by_tag["N1"]["af_item"] == "nozzle_geyser" and by_tag["N1"]["type"] == "nozzle"
    assert by_tag["N1"]["confidence"] >= 0.95
    assert by_tag["L1"]["af_item"] == "light_uw_rgbw_72w" and by_tag["L1"]["type"] == "light"
    assert by_tag["X1"]["af_item"] == "fog_mist_ring_pro" and by_tag["X1"]["type"] == "mist"
    items = {c["af_item"] for c in cands}
    assert {"pump_submersible_3kw", "nozzle_straight_dn15"} <= items
    assert len(cands) == 5
    # AF_ITEM is the item key, never the tag or a field
    assert all("AF_ITEM" not in c["field_provenance"].get("tag", "") for c in cands)


def test_outlines_basin_island_and_exclusions(imp):
    rec = imp["recognition"]
    roles = {b["layer"]: b["role"] for b in rec["basins"]}
    assert roles == {"AF-BASIN": "basin", "AF-BASIN-ISLAND": "island"}
    excluded = {o["layer"] for o in imp["closed_outlines"] if o.get("excluded")}
    assert {"AF-DEPTH-DEEP", "AF-LAND-GRASS", "AF-LAND-AUDIENCE"} <= excluded


def test_pipes_land_guides(imp):
    rec = imp["recognition"]
    pipes = {p["layer"]: p for p in rec["pipes"]}
    assert pipes["AF-PIPE-SUPPLY-DN50"]["dn"] == 50 and pipes["AF-PIPE-SUPPLY-DN50"]["pipe_type"] == "supply"
    assert pipes["AF-PIPE-RETURN"]["pipe_type"] == "return_"
    assert "AF-GUIDE" not in pipes
    land = {l["layer"]: l["material"] for l in rec["land"]}
    assert land == {"AF-LAND-GRASS": "grass", "AF-LAND-AUDIENCE": "audience"}
    assert [g["layer"] for g in rec["guides"]] == ["AF-GUIDE"]


def test_import_route_and_frontend_fixture():
    """POST /api/cad/import on the AF drawing; the response is the frontend's fixture
    (frontend/src/engineering/__tests__/fixtures/cad_af_layers_import_response.json)."""
    import json
    from pathlib import Path

    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from api.routes.cad import router as cad_router

    app = FastAPI()
    app.include_router(cad_router, prefix="/api/cad")
    res = TestClient(app).post("/api/cad/import", files={"file": ("af.dxf", F.to_bytes(af_site()), "application/dxf")})
    assert res.status_code == 200, res.text
    payload = res.json()
    assert {c["af_item"] for c in payload["recognition"]["candidates"]} == {
        "nozzle_geyser", "light_uw_rgbw_72w", "pump_submersible_3kw", "nozzle_straight_dn15", "fog_mist_ring_pro"}
    out = (Path(__file__).resolve().parents[2] / "frontend" / "src" / "engineering" / "__tests__" / "fixtures"
           / "cad_af_layers_import_response.json")
    if isinstance(payload.get("stats"), dict) and "parse_ms" in payload["stats"]:
        payload["stats"]["parse_ms"] = 0
    out.write_text(json.dumps(payload, indent=1, sort_keys=True), encoding="utf-8")


def test_autocad_plugin_example_drawing():
    """tools/autocad/AquaFlow-Example.dxf was drawn by the AutoCAD plugin in AutoCAD itself
    (tools/autocad/build_templates.py, millimetres): it imports item for item."""
    from pathlib import Path

    dxf = Path(__file__).resolve().parents[2] / "tools" / "autocad" / "AquaFlow-Example.dxf"
    r = import_dxf_bytes(dxf.read_bytes(), "AquaFlow-Example.dxf")
    assert r["units"]["name"] == "mm"
    rec = r["recognition"]
    got = sorted((c["af_item"], round(c["position"][0], 3), round(c["position"][1], 3)) for c in rec["candidates"])
    assert got == [("fog_mist_ring_pro", 12.0, 2.0), ("laser_rgb_20w", 15.0, 5.0), ("light_uw_rgb_36w", 5.0, 3.0),
                   ("nozzle_geyser", 3.0, 3.0), ("nozzle_geyser", 4.0, 3.0), ("pump_submersible_3kw", 18.0, 9.0),
                   ("valve_solenoid_dn25_24v", 17.0, 9.0)]
    tags = {c["tag"] for c in rec["candidates"]}
    assert {"NOZ-001", "NOZ-002", "L-01", "LSR-001", "PMP-001", "VLV-001"} <= tags
    assert [(b["role"], round(b["area_m2"], 3)) for b in rec["basins"]] == [("basin", 200.0), ("island", 4.0)]
    assert [(p["dn"], p["pipe_type"]) for p in rec["pipes"]] == [(65, "supply")]
    assert [l["material"] for l in rec["land"]] == ["paving"]
    assert len(rec["guides"]) == 1


def test_plugin_blocks_group_by_item_layer(imp):
    groups = {g["key"]: g for g in imp["recognition"]["groups"]}
    assert "layer:AF-NOZ-GEYSER" in groups
    assert "block:AF_FIXTURE" in groups          # only the two not on an exact item layer
    assert groups["block:AF_FIXTURE"]["count"] == 2
