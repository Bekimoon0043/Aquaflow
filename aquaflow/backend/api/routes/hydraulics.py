"""
hydraulics_routes.py — AquaFlow Stage 2, Priority 1 (AQ-S2-001)

API surface for the hydraulic network solver: solve a pipe network for the flow
in every pipe and the head/pressure at every node (branched, looped, or
closed-loop recirculating).
"""
from fastapi import APIRouter, HTTPException

from services.hydraulics.solver import solve_network
from services.hydraulics.pipe_sizing import size_pipes, size_network
from services.cad.geometry import get_geometry_service
from services.cad.basin_model import normalize_basins
from services.hydraulics.special_nozzle_dynamics import simulate_compressed_air_shooter, simulate_digital_water_curtain

router = APIRouter()


def _cite_nozzle_physics(nozzles: list, physics: dict) -> tuple[dict, dict]:
    """AF-NEXT-012 — every per-nozzle result cites the equipment model (the fixture
    type), its data source, units and revision. The design nozzle may carry a
    ``provenance`` block (from the fixture library / a verified model); without a
    valid one the citation is a generic estimate."""
    from services.hardware.equipment_provenance import cite, normalize_provenance, summarize

    by_id = {str(n.get("id")): n for n in nozzles if isinstance(n, dict)}
    out, citations = {}, []
    units = {"flow": "L/min", "exit_velocity": "m/s", "jet_height": "m"}
    for nid, entry in (physics or {}).items():
        raw = by_id.get(str(nid), {})
        model = str(raw.get("model") or raw.get("type") or "unspecified nozzle")
        c = cite(normalize_provenance(raw.get("provenance"), kind="nozzle", model=model),
                 equipment_model=model, kind="nozzle", units=units)
        out[nid] = {**entry, "equipment": c}
        citations.append(c)
    return out, summarize(citations)


@router.post("/preview-physics")
async def preview_physics(payload: dict):
    """
    Solve a DESIGN (a list of placed nozzles) and return per-nozzle physics for the
    3D preview — AQ-S2-002 Phase 2.

    The preview needs exit velocity and jet height per nozzle, not a raw network
    solution, so this wraps the geometry->network->solve path the designer already
    uses. Nozzles carrying a design pressure are solved as pressure-dependent
    emitters; those without one stay fixed-demand and are OMITTED from
    nozzle_physics rather than given a fabricated velocity.

    Request body:
        { "nozzles": [ {id, x, y, engineering:{design_flow_lps, design_pressure_m,
                                               elevation_m?, discharge_coeff?}} ],
          "params":  { "design_head_m": 40.0 },
          "volume_litres": 50000,
          "pumps":   [ {id, type, x, y, engineering:{flowM3Hr, headM, powerKw?, efficiency?}} ]?  }

    Response:
        { "nozzle_physics": { "<nozzle id>": {exitVelocityMs, jetHeightM, flowLpm,
                                              basis} },
          "validation": [ ...engineering findings... ],
          "converged": bool, "total_design_flow_lpm": float }
    """
    nozzles = payload.get("nozzles") or []
    if not isinstance(nozzles, list):
        raise HTTPException(400, "'nozzles' must be a list")
    params = payload.get("params") or {}
    volume = float(payload.get("volume_litres") or 0.0)
    # AF-NEXT-010: optional `basins` (model shape {id, outer, holes} or {id, points, holes});
    # nozzles are then assigned to the basin containing them, one manifold per basin.
    raw_basins = payload.get("basins") or []
    basins = normalize_basins({"basins": [
        {**b, "outer": b.get("outer") or b.get("points") or []} for b in raw_basins if isinstance(b, dict)
    ]}) if isinstance(raw_basins, list) else []
    try:
        extra = {"basins": basins} if len(basins) > 1 else {}
        pumps = payload.get("pumps")
        if isinstance(pumps, list) and pumps:
            extra["pumps"] = pumps
        res = get_geometry_service()._solve_pool_hydraulics(nozzles, params, volume, **extra)
    except Exception as exc:
        raise HTTPException(500, f"hydraulic solve failed: {exc}")
    nozzle_physics, provenance = _cite_nozzle_physics(nozzles, res.get("nozzle_physics", {}))
    return {
        "converged": res.get("converged"),
        "method": res.get("method", "hazen-williams"),
        "nozzle_physics": nozzle_physics,
        "data_provenance": provenance,
        "validation": res.get("validation", []),
        "total_design_flow_lpm": res.get("total_design_flow_lpm"),
        "turnover_time_hours": res.get("turnover_time_hours"),
        "hydraulic_solution": res.get("hydraulic_solution"),
        **({k: res[k] for k in ("basins", "nozzle_basin", "warnings", "pump_operating_point") if k in res}),
    }


@router.post("/solve")
async def solve_hydraulic_network(payload: dict):
    """
    Solve a hydraulic network.

    Request body:
        {
          "nodes": [
            {"id": "R", "fixed_head": 50.0, "elevation": 0.0},
            {"id": "J", "demand": 0.01, "elevation": 0.0}
          ],
          "pipes": [
            {"id": "P1", "from": "R", "to": "J",
             "length": 100, "diameter": 0.1, "roughness": 130, "minor_loss": 0}
          ],
          "method": "hazen-williams"   # or "darcy"
        }

    Returns per-node head/pressure, per-pipe flow/velocity/head loss, the network
    topology classification, and the conservation residuals.
    """
    try:
        return solve_network(payload)
    except ValueError as e:
        raise HTTPException(400, detail=str(e))
    except Exception as e:  # pragma: no cover - defensive
        raise HTTPException(500, detail=str(e))


@router.post("/size")
async def size_pipe_list(payload: dict):
    """
    Size / audit a list of pipes whose flows are already known (AQ-S2-003).

    Request body:
        {
          "pipes": [{"id": "P1", "flow_m3s": 0.03, "diameter": 0.1}, ...],
          "velocity_limits": {"v_min": 0.6, "v_max": 2.5, "v_target": 1.5}
        }

    Returns each pipe's velocity, an OK/undersized/oversized status, and a
    suggested standard diameter.
    """
    try:
        return size_pipes(payload)
    except ValueError as e:
        raise HTTPException(400, detail=str(e))
    except Exception as e:  # pragma: no cover - defensive
        raise HTTPException(500, detail=str(e))


@router.post("/size-network")
async def size_hydraulic_network(payload: dict):
    """
    Solve a hydraulic network for its flows and size every pipe against them
    (AQ-S2-001 + AQ-S2-003). Body is a hydraulic-solver network plus optional
    "velocity_limits".
    """
    try:
        return size_network(payload)
    except ValueError as e:
        raise HTTPException(400, detail=str(e))
    except Exception as e:  # pragma: no cover - defensive
        raise HTTPException(500, detail=str(e))


@router.post("/show-timeline")
async def show_hydraulic_timeline(payload: dict):
    """
    AF-NEXT-007 — time-dependent hydraulics of a show (services/hydraulics/show_hydraulics.py).

    Request body:
        { "project": {fixtures (engineering + provenance), params, hydraulic_network?},
          "show":    {clips, duration?, groups?, recipes?, tempo?, sections?, frameOpts?},
          "options": {rate_hz?, max_samples?, pump_tau_s?, pipes_initially_filled?,
                      solver?: {max_iter, tol}, ...} }

    Response: per-time, per-nozzle delivered height / exit velocity / flow and state,
    pump operating points, every unique solve's convergence + residuals, named
    diagnostics (shared Diagnostic shape + endMs), assumptions and equipment citations.
    Cached per payload revision; the preview samples it by show time. Pure computation
    — never touches hardware.
    """
    from services.hydraulics.show_hydraulics import show_timeline

    if not isinstance(payload, dict) or not isinstance(payload.get("project"), dict):
        raise HTTPException(400, "'project' must be an object")
    show = payload.get("show")
    if not isinstance(show, dict) or not isinstance(show.get("clips", []), list):
        raise HTTPException(400, "'show' must be an object with a 'clips' list")
    try:
        return show_timeline(payload)
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc))
    except Exception as exc:  # pragma: no cover - defensive
        raise HTTPException(500, detail=f"show hydraulics failed: {exc}")


@router.post("/special/air-shooter")
async def special_air_shooter(payload: dict):
    try:
        return simulate_compressed_air_shooter(
            payload.get("config") or {},
            payload.get("fire_times_s") or [],
            payload.get("duration_s"),
            dt_s=payload.get("dt_s", 0.01),
            provenance=payload.get("provenance"),
        )
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc))


@router.post("/special/digital-curtain")
async def special_digital_curtain(payload: dict):
    try:
        return simulate_digital_water_curtain(
            payload.get("outlets") or [],
            payload.get("packets") or [],
            payload.get("duration_s"),
            dt_s=payload.get("dt_s", 0.001),
            provenance=payload.get("provenance"),
        )
    except ValueError as exc:
        raise HTTPException(400, detail=str(exc))
