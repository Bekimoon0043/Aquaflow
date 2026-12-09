"""
API Routes — Shows
Handles show file save/load/list on the backend.
Shows are stored as UTF-8 .aqua JSON files in the shows/ directory.
"""
import json
from pathlib import Path

from fastapi import APIRouter, HTTPException, UploadFile, File
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

from app_state import (
    SHOWS_DIR, sanitize_show_id, load_saved_show, apply_show_payload, show_engine,
    read_show_text, write_show_text,
)
from security.paths import is_safe_identifier

router = APIRouter()


class ShowData(BaseModel):
    aquaflow: str
    savedAt: str
    show: dict
    nodes: list = []
    connections: list = []
    timelineTracks: list = []
    devices: list = []
    ui: dict = {}


def _show_file(show_id: str) -> Path:
    """The .aqua file for an id taken from the URL. Ids are file stems, so anything
    that could leave SHOWS_DIR (a path separator — including the Windows backslash,
    which URL routing does not split on — '..', a drive colon) is rejected."""
    if not is_safe_identifier(show_id):
        raise HTTPException(400, f"Invalid show id {show_id!r}")
    return SHOWS_DIR / f"{show_id}.aqua"


@router.get("/")
async def list_shows():
    shows = []
    for f in SHOWS_DIR.glob("*.aqua"):
        try:
            data = json.loads(read_show_text(f))
            shows.append({
                "id": f.stem,
                "filename": f.name,
                "name": data.get("show", {}).get("name", f.stem),
                "bpm": data.get("show", {}).get("bpm", 128),
                "duration": data.get("show", {}).get("duration", 240),
                "savedAt": data.get("savedAt"),
                "size": f.stat().st_size,
            })
        except Exception:
            pass  # an unreadable file is simply not listed
    return {"shows": sorted(shows, key=lambda x: x.get("savedAt") or "", reverse=True)}


@router.get("/{show_id}")
async def get_show(show_id: str):
    path = _show_file(show_id)
    if not path.exists():
        raise HTTPException(404, f"Show '{show_id}' not found")
    return JSONResponse(json.loads(read_show_text(path)))


@router.post("/")
async def save_show(data: ShowData):
    name = data.show.get("name", "untitled")
    safe_name = sanitize_show_id(name)
    filename = f"{safe_name}.aqua"
    write_show_text(SHOWS_DIR / filename, data.model_dump_json(indent=2))
    return {"saved": True, "filename": filename, "show_id": safe_name}


@router.delete("/{show_id}")
async def delete_show(show_id: str):
    path = _show_file(show_id)
    if not path.exists():
        raise HTTPException(404, "Show not found")
    path.unlink()
    return {"deleted": True, "show_id": show_id}


@router.get("/{show_id}/download")
async def download_show(show_id: str):
    path = _show_file(show_id)
    if not path.exists():
        raise HTTPException(404, "Show not found")
    return FileResponse(path, media_type="application/json", filename=f"{show_id}.aqua")


@router.post("/upload")
async def upload_show(file: UploadFile = File(...)):
    content = await file.read()
    try:
        data = json.loads(content)
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise HTTPException(400, "Invalid JSON")
    if not isinstance(data, dict) or "aquaflow" not in data:
        raise HTTPException(400, "Not a valid .aqua file")
    show = data.get("show") if isinstance(data.get("show"), dict) else {}
    safe_name = sanitize_show_id(show.get("name", "uploaded"))
    path = SHOWS_DIR / f"{safe_name}.aqua"
    path.write_bytes(content)
    return {"uploaded": True, "show_id": safe_name, "filename": path.name}


@router.post("/{show_id}/play")
async def play_show(show_id: str):
    payload = load_saved_show(show_id)
    if not payload:
        raise HTTPException(404, "Show not found")
    apply_show_payload(payload)
    await show_engine.seek(0)
    started = await show_engine.play()
    if not started:
        # The engine refused (hardware address conflict / unmapped fixture on commissioned
        # hardware). Previously this still answered "playing".
        raise HTTPException(409, show_engine.last_error or "Show could not be started")
    return {"status": "playing", "show_id": show_id, "engine": show_engine.get_state()}


@router.post("/{show_id}/stop")
async def stop_show(show_id: str):
    await show_engine.stop_playback()
    return {"status": "stopped", "show_id": show_id, "engine": show_engine.get_state()}
