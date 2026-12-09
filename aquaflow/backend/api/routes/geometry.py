"""
phase9_routes.py — AquaFlow Phase 9
Pool geometry project API routes.
"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional

router = APIRouter(tags=["Geometry"])


@router.post("/geometry/projects")
async def save_geometry_project(body: dict):
    from services.cad.geometry import get_geometry_service
    result = get_geometry_service().save_project(body)
    return result


@router.get("/geometry/projects")
async def list_geometry_projects():
    from services.cad.geometry import get_geometry_service
    return {"projects": get_geometry_service().list_projects()}


@router.get("/geometry/projects/{project_id}")
async def load_geometry_project(project_id: str):
    from services.cad.geometry import get_geometry_service
    project = get_geometry_service().load_project(project_id)
    if not project:
        raise HTTPException(404, f"Project {project_id} not found")
    return project


@router.delete("/geometry/projects/{project_id}")
async def delete_geometry_project(project_id: str):
    from services.cad.geometry import get_geometry_service
    ok = get_geometry_service().delete_project(project_id)
    return {"ok": ok}


@router.get("/geometry/projects/{project_id}/export")
async def export_for_hydraulics(project_id: str):
    """
    Export a pool-geometry project for hydraulics. The ``hydraulics`` block is now
    produced by the real Hazen-Williams engine (services/hydraulics/solver.py) via
    geometry_service, not the old linear turnover approximation.
    """
    from services.cad.geometry import get_geometry_service
    result = get_geometry_service().export_for_hydraulics(project_id)
    if not result:
        raise HTTPException(404, f"Project {project_id} not found")
    return result


@router.post("/geometry/hydraulics/solve")
async def solve_geometry_hydraulics(network: dict):
    """
    Solve a hydraulic network for a geometry design with the real Hazen-Williams /
    Darcy-Weisbach engine (services/hydraulic_solver.solve_network).
    """
    from services.hydraulics.solver import solve_network
    try:
        return solve_network(network)
    except ValueError as e:
        raise HTTPException(400, detail=str(e))
