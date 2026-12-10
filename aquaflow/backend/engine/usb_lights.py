"""
usb_lights.py — plays the LIGHTS of a Show Studio show on USB-DMX cables.

    Show Studio clips ─► show_frame (the same evaluator as the 3D preview and the PLC)
                      ─► channel layout of each light ─► UsbDmxCable (one per universe)

Show Studio owns the clock (it plays the music) and reports its playhead a few times a
second; this player runs on between reports. It fails dark: when the reports stop, on
E-stop, in dry run, or after a blackout, every channel goes to 0.

Lights only. A pump, valve, flame, fog, laser or firework fixture is refused, so this path
never needs (or grants) the master permit that arms the water.
"""
from __future__ import annotations

import logging
import math
import threading
import time

from engine.show_frame import evaluate_show_frame_at, fixture_kind, prepare_show
from protocols.usb_dmx import AUTO, DMX_SLOTS, UsbDmxCable, UsbDmxError

logger = logging.getLogger(__name__)

FRAME_HZ = 40.0
SYNC_TIMEOUT = 3.0       # s without a playhead report → dark
RESYNC_SECONDS = 0.04    # smaller clock differences are ignored, so colour fades stay smooth
TEST_SECONDS = 10.0      # a test look switches itself off
MAX_UNIVERSE = 32
MAX_CABLES = 4           # 512 RGB lights take about 14 ms of the 25 ms frame; 8 cables would not fit
LIGHT_CLIPS = ("lighting_", "device_intensity")
_COLOURS = {"D", "R", "G", "B", "W"}


def parse_layout(tokens) -> tuple:
    """Channel layout of a light: D, R, G, B, W, or a fixed value 0-255, in channel order."""
    out = []
    for token in tokens if isinstance(tokens, (list, tuple)) else ():
        text = str(token).strip().upper()
        if text in _COLOURS:
            out.append(text)
        elif text.isascii() and text.isdigit() and int(text) <= 255:
            out.append(int(text))
        else:
            raise UsbDmxError(f"Unknown channel {token!r} in a light's channel layout.")
    if not out or len(out) > DMX_SLOTS or not _COLOURS.intersection(t for t in out if isinstance(t, str)):
        raise UsbDmxError("A light's channel layout needs at least one of D, R, G, B, W.")
    return tuple(out)


def light_slots(layout: tuple, level: float, rgb, white=None) -> list[int]:
    """DMX bytes of one light. Colour is dimmed by the D channel when the light has one,
    otherwise by scaling the colour channels. On RGBW lights the white part of the colour
    moves to the W channel (unless the show drives white itself)."""
    level = level if math.isfinite(level) else 0.0
    level = max(0.0, min(1.0, level))
    if level <= 0:
        return [0] * len(layout)     # dark means dark: fixed values are dropped too
    r, g, b = (max(0.0, min(1.0, c)) if math.isfinite(c) else 0.0 for c in rgb)
    w = 0.0
    if white is not None:
        w = max(0.0, min(1.0, white))
    elif "W" in layout:
        w = min(r, g, b)
        if {"R", "G", "B"} <= set(layout):
            r, g, b = r - w, g - w, b - w
        else:
            w = max(r, g, b)
    if "D" in layout and not {"R", "G", "B", "W"}.intersection(layout):
        level *= max(r, g, b, w)     # a plain dimmer follows the brightness of the colour
    scale = 1.0 if "D" in layout else level
    values = {"D": level, "R": r * scale, "G": g * scale, "B": b * scale, "W": w * scale}
    return [t if isinstance(t, int) else int(values[t] * 255 + 0.5) for t in layout]


class UsbLightPlayer:
    def __init__(self, cable_factory=UsbDmxCable, clock=time.perf_counter):
        self._cable_factory = cable_factory
        self._clock = clock
        self._lock = threading.RLock()     # show, clock and test state
        self._connecting = threading.Lock()
        self._cables: dict[int, UsbDmxCable] = {}
        self._safety = None
        self._thread = None
        self._running = False
        self._lights: list[dict] = []
        self._project = None
        self._prepared = None
        self._show_id = ""
        self._error = ""
        self._reset_clock()

    def _reset_clock(self) -> None:
        self._position, self._anchor, self._playing = 0.0, 0.0, False
        self._last_sync = None
        self._test = None
        self._held = ""          # blackout / E-stop: dark until the user turns the lights on again

    def set_safety_kernel(self, kernel) -> None:
        self._safety = kernel

    # ── cables ────────────────────────────────────────────────────────────────
    def connect(self, cables: list[dict]) -> dict:
        wanted, ports = {}, set()
        for cable in cables or []:
            port = str(cable.get("port") or "").strip()
            universe = int(cable.get("universe", 1))
            if not port:
                raise UsbDmxError("Choose the cable's port.")
            if not 1 <= universe <= MAX_UNIVERSE:
                raise UsbDmxError(f"The universe must be 1 to {MAX_UNIVERSE}.")
            if universe in wanted or port in ports:
                raise UsbDmxError("Each cable needs its own port and its own universe.")
            wanted[universe] = (port, cable.get("type") or AUTO)
            ports.add(port)
        if not wanted:
            raise UsbDmxError("Choose at least one USB-DMX cable.")
        if len(wanted) > MAX_CABLES:
            raise UsbDmxError(f"At most {MAX_CABLES} USB-DMX cables can run at once.")
        with self._connecting:
            self._disconnect()
            opened = {}
            try:
                for universe, (port, kind) in wanted.items():
                    opened[universe] = self._cable_factory(port, kind)
            except Exception:
                for cable in opened.values():
                    cable.close()
                raise
            for cable in opened.values():
                cable.start()
            with self._lock:
                self._reset_clock()
                self._error = ""
                self._cables = opened
            self._running = True
            self._thread = threading.Thread(target=self._run, name="usb-lights", daemon=True)
            self._thread.start()
        return self.status()

    def disconnect(self) -> None:
        with self._connecting:
            self._disconnect()

    def _disconnect(self) -> None:
        self._running = False
        if self._thread is not None:
            self._thread.join(timeout=2.0)
            self._thread = None
        with self._lock:
            cables, self._cables = self._cables, {}
            self._reset_clock()
        for cable in cables.values():
            cable.close()

    # ── show ──────────────────────────────────────────────────────────────────
    def load_show(self, show_id: str, lights: list[dict], clips: list[dict], duration: float = 0.0) -> dict:
        patched, owner = [], {}
        for raw in lights or []:
            fid, kind = str(raw.get("id") or ""), str(raw.get("type") or "")
            if not fid:
                raise UsbDmxError("A light has no id.")
            # "laser" is checked by name too: lasers must never run without their own permit.
            if fixture_kind({"type": kind}) != "light" or "laser" in kind.lower():
                raise UsbDmxError(f"{raw.get('label') or fid} is not a light. Only lights run on the USB cable.")
            layout = parse_layout(raw.get("layout"))
            universe, address = int(raw.get("universe", 0)), int(raw.get("address", 0))
            name = raw.get("label") or fid
            if not 1 <= universe <= MAX_UNIVERSE or address < 1 or address + len(layout) - 1 > DMX_SLOTS:
                raise UsbDmxError(f"{name}: universe {universe}, address {address} does not fit its "
                                  f"{len(layout)} channel(s).")
            # Lights on the very same address and layout follow each other (the brightest wins).
            # A partial overlap would put one light's colour on another light's dimmer.
            for slot in range(address, address + len(layout)):
                other = owner.setdefault((universe, slot), (address, layout, name))
                if other[:2] != (address, layout):
                    raise UsbDmxError(f"{name} (address {address}) overlaps {other[2]} (address {other[0]}) "
                                      f"in universe {universe}.")
            patched.append({"id": fid, "type": kind, "universe": universe, "address": address, "layout": layout})
        ids = {light["id"] for light in patched}
        project = {
            "fixtures": [{"id": light["id"], "type": light["type"]} for light in patched],
            "clips": [c for c in clips or [] if isinstance(c, dict) and c.get("fixtureId") in ids
                      and str(c.get("type") or "").startswith(LIGHT_CLIPS)],
            "duration": duration,
        }
        prepared = prepare_show(project)
        with self._lock:
            self._lights, self._project, self._prepared = patched, project, prepared
            self._show_id = str(show_id or "")
        return {"show_id": self._show_id, "lights": len(patched), "clips": len(prepared["clips"])}

    def sync(self, show_id: str, position: float, playing: bool) -> dict:
        """The Studio's playhead. Also the heartbeat that keeps the lights on."""
        if not math.isfinite(position):
            raise UsbDmxError("The show position is not a number.")
        with self._lock:
            now = self._clock()
            if playing != self._playing or self._last_sync is None or not playing \
                    or abs(self._now_position(now) - position) > RESYNC_SECONDS:
                self._position, self._anchor = max(0.0, position), now
            self._playing = bool(playing)
            self._last_sync = now
            current = bool(self._cables) and self._prepared is not None and show_id == self._show_id
        return {"current": current, "connected": bool(self._cables), **self._health()}

    def test(self, light_ids: list[str] | None, color: str) -> None:
        """Light the given lights (None = all) in one colour for a few seconds."""
        text = str(color or "").lstrip("#")
        try:
            rgb = tuple(int(text[i:i + 2], 16) / 255 for i in (0, 2, 4))
        except ValueError as exc:
            raise UsbDmxError("The test colour must look like #ff0000.") from exc
        if not self._cables:
            raise UsbDmxError("Connect the USB-DMX cable first.")
        with self._lock:
            ids = None if light_ids is None else set(light_ids)
            self._test = (ids, rgb, self._clock() + TEST_SECONDS)

    def blackout(self, reason: str = "Blackout.") -> None:
        """Dark until resume(). The Studio's playhead reports do not bring the lights back."""
        with self._lock:
            self._test = None
            if self._cables:
                self._held = reason
            for cable in self._cables.values():
                cable.set_frame(bytes(DMX_SLOTS))

    def emergency_stop(self) -> None:
        self.blackout("Emergency stop.")

    def resume(self) -> None:
        with self._lock:
            self._held = ""

    # ── frames ────────────────────────────────────────────────────────────────
    def _now_position(self, now: float) -> float:
        return self._position + (now - self._anchor if self._playing else 0.0)

    def _blocked(self) -> str:
        """Why the lights are kept dark ('' = allowed). An unreadable safety state blocks."""
        if self._held or self._safety is None:
            return self._held
        try:
            out = self._safety.outputs
            state = str(getattr(out.state, "value", out.state))
            if not out.lighting_enable or state == "DRY_RUN":
                return {"EMERGENCY_STOP": "Emergency stop is active.",
                        "DRY_RUN": "Dry run: no real output."}.get(state, f"Safety state: {state}.")
            return ""
        except Exception:
            return "The safety state could not be read."

    def build_frames(self) -> dict[int, bytes]:
        """The 512 bytes of every connected universe, now."""
        with self._lock:
            now = self._clock()
            frames = {universe: bytearray(DMX_SLOTS) for universe in self._cables}
            if self._blocked():
                return {u: bytes(f) for u, f in frames.items()}
            if self._test and now >= self._test[2]:
                self._test = None
            live = self._last_sync is not None and now - self._last_sync <= SYNC_TIMEOUT
            records = {}
            if self._test is None and live and self._prepared is not None:
                records = evaluate_show_frame_at(self._project, self._now_position(now),
                                                 prepared=self._prepared)["fixtures"]
            for light in self._lights:
                frame = frames.get(light["universe"])
                if frame is None:
                    continue
                if self._test is not None:
                    ids, rgb, _ = self._test
                    if ids is not None and light["id"] not in ids:
                        continue
                    slots = light_slots(light["layout"], 1.0, rgb)
                else:
                    record = records.get(light["id"])
                    if not record or not record["level"] > 0:
                        continue
                    srgb = (record.get("color") or {}).get("srgb") or {"r": 1.0, "g": 1.0, "b": 1.0}
                    slots = light_slots(light["layout"], record["level"], (srgb["r"], srgb["g"], srgb["b"]),
                                        record["channels"].get("lighting_white"))
                for offset, value in enumerate(slots, light["address"] - 1):
                    frame[offset] = max(frame[offset], value)
            return {u: bytes(f) for u, f in frames.items()}

    def _run(self) -> None:
        next_tick = time.perf_counter()
        while self._running:
            with self._lock:   # a blackout can never be overwritten by a frame built before it
                try:
                    frames = self.build_frames()
                    self._error = ""
                except Exception as exc:   # a bad clip must not leave the last look burning
                    frames = {u: bytes(DMX_SLOTS) for u in self._cables}
                    if self._error != str(exc):
                        logger.exception("USB lights: frame failed")
                    self._error = str(exc)
                for universe, frame in frames.items():
                    self._cables[universe].set_frame(frame)
            next_tick = max(next_tick + 1 / FRAME_HZ, time.perf_counter())
            time.sleep(max(0.001, next_tick - time.perf_counter()))

    def _health(self) -> dict:
        return {"blocked": self._blocked(), "error": self._error,
                "cables": [{"universe": u, **c.status()} for u, c in sorted(self._cables.items())]}

    def status(self) -> dict:
        with self._lock:
            return {"connected": bool(self._cables), "show_id": self._show_id, "lights": len(self._lights),
                    **self._health()}


usb_lights = UsbLightPlayer()
