"""
pixel_output.py — LED facade pixels to Art-Net / sACN controllers (mounted at /api/pixel-output).

The Studio posts the patched universes as raw bytes (512 per universe) many times a second; engine/pixel_output.py
sends them on at a steady rate behind the lighting safety gates. Plain `def` handlers: FastAPI runs them in its
thread pool, so the event loop (safety kernel, show engine) is never held up.
"""
from typing import Literal, Optional

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from engine.pixel_output import DEFAULT_FPS, MAX_UNIVERSES, PixelOutputError, pixel_output

router = APIRouter()


class Universe(BaseModel):
    """One universe and where it goes: a network controller (`host`; net_universe: the number on the wire,
    empty = Art-Net universe - 1, sACN universe) or a USB-DMX cable (`port`, `type`)."""
    universe: int = Field(ge=1, le=63999)
    host: str = Field(default="", max_length=64)
    net_universe: Optional[int] = None
    port: str = Field(default="", max_length=200)
    type: Literal["auto", "pro", "open"] = "auto"


class ConnectRequest(BaseModel):
    protocol: Literal["artnet", "sacn"]
    universes: list[Universe] = Field(min_length=1, max_length=MAX_UNIVERSES)
    fps: float = Field(default=DEFAULT_FPS, ge=1, le=44)
    bind: str = Field(default="", max_length=64)
    sync: bool = False


def _run(call, *args, **kwargs):
    try:
        return call(*args, **kwargs)
    except PixelOutputError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/status")
def status():
    return pixel_output.status()


@router.post("/connect")
def connect(body: ConnectRequest):
    return _run(pixel_output.connect, body.protocol, [u.model_dump() for u in body.universes],
                fps=body.fps, bind=body.bind, sync=body.sync)


@router.post("/frame")
async def frame(request: Request):
    """Body: application/octet-stream, 512 bytes for every connected universe, in the order given to /connect."""
    data = await request.body()
    return _run(pixel_output.frame, data)


@router.post("/disconnect")
def disconnect():
    return pixel_output.disconnect()


@router.post("/blackout")
def blackout():
    pixel_output.blackout("Blackout.")
    return pixel_output.status()


@router.post("/resume")
def resume():
    pixel_output.resume()
    return pixel_output.status()
