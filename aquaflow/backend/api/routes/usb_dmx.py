"""
usb_dmx.py — the Show Studio show on DMX from this computer (mounted at /api/usb-dmx):
USB-DMX cables and Art-Net / sACN nodes; lights, and DMX pumps / valves / nozzles.

The handlers are plain `def`: opening a serial port can block, so FastAPI runs them in its
thread pool and the event loop (safety kernel, show engine) is never held up.
"""
from typing import Any, Literal, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from engine.usb_lights import usb_lights
from protocols.usb_dmx import UsbDmxError, list_ports

router = APIRouter()


class Cable(BaseModel):
    """One universe's output. USB cable: `port`. Network node: `host` (empty = everyone),
    `net_universe` (the number on the wire; empty = Art-Net universe - 1, sACN universe)."""
    port: str = Field(default="", max_length=200)
    type: Literal["auto", "pro", "open", "artnet", "sacn"] = "auto"
    universe: int = 1
    host: str = Field(default="", max_length=64)
    net_universe: Optional[int] = None
    bind: str = Field(default="", max_length=64)


class ConnectRequest(BaseModel):
    cables: list[Cable]


class ShowRequest(BaseModel):
    show_id: str = Field(min_length=1, max_length=200)
    lights: list[dict[str, Any]]
    clips: list[dict[str, Any]]
    duration: float = Field(default=0, ge=0)


class SyncRequest(BaseModel):
    show_id: str = ""
    position: float
    playing: bool


class TestRequest(BaseModel):
    light_ids: Optional[list[str]] = None
    color: str = "#ffffff"
    level: float = 1.0


class ChannelsRequest(BaseModel):
    universe: int
    values: dict[int, Optional[int]]
    unpatched_ok: bool = False


def _run(call, *args):
    try:
        return call(*args)
    except (UsbDmxError, ValueError, TypeError) as exc:
        raise HTTPException(400, detail=str(exc)) from exc


@router.get("/ports")
def ports():
    return {"ports": _run(list_ports)}


@router.get("/status")
def status():
    return usb_lights.status()


@router.post("/connect")
def connect(body: ConnectRequest):
    return _run(usb_lights.connect, [c.model_dump() for c in body.cables])


@router.post("/disconnect")
def disconnect():
    usb_lights.disconnect()
    return usb_lights.status()


@router.post("/show")
def load_show(body: ShowRequest):
    return _run(usb_lights.load_show, body.show_id, body.lights, body.clips, body.duration)


@router.post("/sync")
def sync(body: SyncRequest):
    return _run(usb_lights.sync, body.show_id, body.position, body.playing)


@router.post("/blackout")
def blackout():
    usb_lights.blackout()
    return usb_lights.status()


@router.post("/resume")
def resume():
    usb_lights.resume()
    return usb_lights.status()


@router.post("/test")
def test(body: TestRequest):
    _run(usb_lights.test, body.light_ids, body.color, body.level)
    return usb_lights.status()


@router.get("/frames")
def frames():
    """The 512 values every connected universe is sending now."""
    return usb_lights.frames()


@router.post("/channels")
def channels(body: ChannelsRequest):
    _run(usb_lights.set_channels, body.universe, body.values, body.unpatched_ok)
    return usb_lights.status()


@router.post("/channels/clear")
def channels_clear():
    usb_lights.clear_channels()
    return usb_lights.status()
