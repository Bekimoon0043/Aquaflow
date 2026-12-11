"""
usb_lights.py — plays a Show Studio show on DMX, straight from this computer.

    Show Studio clips ─► show_frame (the same evaluator as the 3D preview and the PLC)
                      ─► channel layout of each device ─► one output per universe:
                           a USB-DMX cable (UsbDmxCable) or an Art-Net / sACN node (NetDmxOutput)

Show Studio owns the clock (it plays the music) and reports its playhead a few times a
second; this player runs on between reports. It fails dark: when the reports stop, on
E-stop, in dry run, or after a blackout, every channel goes to 0.

Lights need only `lighting_enable`. DMX pumps, valves and nozzles (water) also need the
safety kernel's pump / valve permit; without a readable permit their channels stay 0.
Flame, fog, laser and firework fixtures are refused.
"""
from __future__ import annotations

import logging
import math
import threading
import time

from engine.show_frame import evaluate_show_frame_at, fixture_kind, prepare_show
from protocols.net_dmx import ARTNET, NET_TYPES, NetDmxOutput
from protocols.usb_dmx import AUTO, CABLE_TYPES, DMX_SLOTS, UsbDmxCable, UsbDmxError

logger = logging.getLogger(__name__)

FRAME_HZ = 40.0
SYNC_TIMEOUT = 3.0       # s without a playhead report → dark
RESYNC_SECONDS = 0.04    # smaller clock differences are ignored, so colour fades stay smooth
TEST_SECONDS = 10.0      # a test look switches itself off
MANUAL_SECONDS = 30.0    # channels set by hand go back to the show after this long without a new value
MAX_UNIVERSE = 32
MAX_CABLES = 4           # USB cables: each has its own serial sender thread
MAX_OUTPUTS = 16         # cables + network universes. Many lights lower the frame rate (see status "fps")
LIGHT_CLIPS = ("lighting_", "device_intensity")
_MOTION_CLIPS = ("motion_pan", "motion_tilt", "motion_angle", "motion_roll")
_COLOURS = {"D", "R", "G", "B", "W"}
_WATER = {"V", "S"}      # V = level 0-255 (pump speed, proportional valve), S = on / off (255 or 0)
_WATER_KINDS = ("water", "pump", "valve")
_REFUSED_TYPES = ("laser", "pyro_", "sfx_", "steel", "truss")


def parse_layout(tokens) -> tuple:
    """Channel layout of a device, in channel order. A light: D, R, G, B, W. A pump, valve or
    nozzle: V (level) or S (on / off). A number 0-255 is a channel kept at that value."""
    out = []
    for token in tokens if isinstance(tokens, (list, tuple)) else ():
        text = str(token).strip().upper()
        if text in _COLOURS or text in _WATER:
            out.append(text)
        elif text.isascii() and text.isdigit() and int(text) <= 255:
            out.append(int(text))
        else:
            raise UsbDmxError(f"Unknown channel {token!r} in a channel layout.")
    letters = {t for t in out if isinstance(t, str)}
    if not out or len(out) > DMX_SLOTS or not letters:
        raise UsbDmxError("A channel layout needs at least one of D, R, G, B, W (light) or V, S (water).")
    if letters & _COLOURS and letters & _WATER:
        raise UsbDmxError("A channel layout is for a light (D R G B W) or for water (V S), not both.")
    return tuple(out)


def is_water_layout(layout: tuple) -> bool:
    return bool(_WATER.intersection(t for t in layout if isinstance(t, str)))


def water_slots(layout: tuple, level: float) -> list[int]:
    """DMX bytes of a pump, valve or nozzle. Off means every channel 0, fixed values too."""
    level = level if math.isfinite(level) else 0.0
    level = max(0.0, min(1.0, level))
    if level <= 0:
        return [0] * len(layout)
    values = {"V": int(level * 255 + 0.5), "S": 255}
    return [t if isinstance(t, int) else values[t] for t in layout]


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
    def __init__(self, cable_factory=UsbDmxCable, clock=time.perf_counter, net_factory=NetDmxOutput):
        self._cable_factory = cable_factory
        self._net_factory = net_factory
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
        self._owners: dict = {}      # (universe, address) → kind of the device patched there
        self._fps = 0.0
        self._reset_clock()

    def _reset_clock(self) -> None:
        self._position, self._anchor, self._playing = 0.0, 0.0, False
        self._last_sync = None
        self._test = None
        self._manual: dict = {}  # (universe, address) → value set by hand
        self._manual_until = 0.0
        self._held = ""          # blackout / E-stop: dark until the user turns the lights on again

    def set_safety_kernel(self, kernel) -> None:
        self._safety = kernel

    # ── cables ────────────────────────────────────────────────────────────────
    def connect(self, cables: list[dict]) -> dict:
        """Open one output per universe. `type` auto / pro / open is a USB cable on `port`;
        artnet / sacn is a network node at `host` (empty = broadcast / multicast)."""
        wanted, used, usb = {}, set(), 0
        for cable in cables or []:
            kind = str(cable.get("type") or AUTO).lower()
            universe = int(cable.get("universe", 1))
            if not 1 <= universe <= MAX_UNIVERSE:
                raise UsbDmxError(f"The universe must be 1 to {MAX_UNIVERSE}.")
            if kind in NET_TYPES:
                host, bind = str(cable.get("host") or "").strip(), str(cable.get("bind") or "").strip()
                wire = cable.get("net_universe")
                # Art-Net numbers its universes from 0, sACN from 1.
                wire = int(wire) if wire is not None and wire != "" else universe - (1 if kind == ARTNET else 0)
                key, spec = (kind, host, wire), (self._net_factory, (kind, host, wire, bind))
            elif kind in CABLE_TYPES:
                port = str(cable.get("port") or "").strip()
                if not port:
                    raise UsbDmxError("Choose the cable's port.")
                key, spec = port, (self._cable_factory, (port, kind))
                usb += 1
            else:
                raise UsbDmxError(f"Unknown output type {kind!r}.")
            if universe in wanted or key in used:
                raise UsbDmxError("Each cable needs its own port and its own universe. "
                                  "Each network output needs its own universe too.")
            wanted[universe] = spec
            used.add(key)
        if not wanted:
            raise UsbDmxError("Choose at least one output: a USB-DMX cable, Art-Net or sACN.")
        if usb > MAX_CABLES:
            raise UsbDmxError(f"At most {MAX_CABLES} USB-DMX cables can run at once.")
        if len(wanted) > MAX_OUTPUTS:
            raise UsbDmxError(f"At most {MAX_OUTPUTS} universes can run at once.")
        with self._connecting:
            self._disconnect()
            opened = {}
            try:
                for universe, (factory, args) in wanted.items():
                    opened[universe] = factory(*args)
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
        """`lights` is every patched device: lights, and DMX pumps / valves / nozzles."""
        patched, owner = [], {}
        for raw in lights or []:
            fid, kind_text = str(raw.get("id") or ""), str(raw.get("type") or "")
            if not fid:
                raise UsbDmxError("A device has no id.")
            name = raw.get("label") or fid
            kind = fixture_kind({"type": kind_text})
            # Checked by name too: lasers, fireworks and effects must never run from here.
            if kind not in ("light", *_WATER_KINDS) or any(w in kind_text.lower() for w in _REFUSED_TYPES):
                raise UsbDmxError(f"{name} is not a light, pump, valve or nozzle. "
                                  "Flame, fog, laser and fireworks do not run on this DMX output.")
            layout = parse_layout(raw.get("layout"))
            if is_water_layout(layout) != (kind != "light"):
                raise UsbDmxError(f"{name}: a light needs light channels (D R G B W); "
                                  "a pump, valve or nozzle needs V or S.")
            universe, address = int(raw.get("universe", 0)), int(raw.get("address", 0))
            if not 1 <= universe <= MAX_UNIVERSE or address < 1 or address + len(layout) - 1 > DMX_SLOTS:
                raise UsbDmxError(f"{name}: universe {universe}, address {address} does not fit its "
                                  f"{len(layout)} channel(s).")
            # Devices on the very same address and layout follow each other (the highest wins).
            # A partial overlap would put one device's value on another device's channel.
            for slot in range(address, address + len(layout)):
                other = owner.setdefault((universe, slot), (address, layout, name, kind))
                if other[:2] != (address, layout) or (other[3] == "light") != (kind == "light"):
                    raise UsbDmxError(f"{name} (address {address}) overlaps {other[2]} (address {other[0]}) "
                                      f"in universe {universe}.")
            patched.append({"id": fid, "type": kind_text, "kind": kind, "universe": universe,
                            "address": address, "layout": layout})
        is_light = {device["id"]: device["kind"] == "light" for device in patched}

        def wanted(c) -> bool:
            if not isinstance(c, dict) or c.get("fixtureId") not in is_light:
                return False
            kind_text = str(c.get("type") or "")
            if is_light[c["fixtureId"]]:
                return kind_text.startswith(LIGHT_CLIPS)
            return not kind_text.startswith("lighting_") and kind_text not in _MOTION_CLIPS

        project = {
            "fixtures": [{"id": device["id"], "type": device["type"]} for device in patched],
            "clips": [c for c in clips or [] if wanted(c)],
            "duration": duration,
        }
        prepared = prepare_show(project)
        with self._lock:
            self._lights, self._project, self._prepared = patched, project, prepared
            self._owners = {slot: value[3] for slot, value in owner.items()}
            self._manual = {}
            self._show_id = str(show_id or "")
        water = sum(1 for device in patched if device["kind"] != "light")
        return {"show_id": self._show_id, "lights": len(patched) - water, "water": water,
                "clips": len(prepared["clips"])}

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

    def test(self, light_ids: list[str] | None, color: str, level: float = 1.0) -> None:
        """Light the given lights (None = all lights) in one colour for a few seconds.
        A pump, valve or nozzle runs only when it is named, at `level`, and only with the permit."""
        text = str(color or "").lstrip("#")
        try:
            rgb = tuple(int(text[i:i + 2], 16) / 255 for i in (0, 2, 4))
        except ValueError as exc:
            raise UsbDmxError("The test colour must look like #ff0000.") from exc
        if not math.isfinite(level) or not 0 < level <= 1:
            raise UsbDmxError("The test level must be more than 0 and at most 100 %.")
        if not self._cables:
            raise UsbDmxError("Connect the DMX output first.")
        with self._lock:
            ids = None if light_ids is None else set(light_ids)
            for device in self._lights:
                if ids and device["id"] in ids and device["kind"] != "light":
                    reason = self._water_blocked(device["kind"])
                    if reason:
                        raise UsbDmxError(reason)
            self._manual = {}
            self._test = (ids, rgb, self._clock() + TEST_SECONDS, level)

    def set_channels(self, universe: int, values: dict, unpatched_ok: bool = False) -> dict:
        """Set single channels by hand (address 1-512 → 0-255; None gives a channel back to the show).
        They hold for MANUAL_SECONDS after the last change. A channel of a pump, valve or nozzle
        needs the water permit. A channel with no device patched needs `unpatched_ok`: nobody
        here knows what is wired to it."""
        with self._lock:
            if universe not in self._cables:
                raise UsbDmxError(f"Universe {universe} has no connected output.")
            checked = {}
            for raw_address, raw_value in (values or {}).items():
                try:
                    address = int(raw_address)
                    value = None if raw_value is None else int(raw_value)
                except (TypeError, ValueError) as exc:
                    raise UsbDmxError("Channels are numbers 1 to 512 and values 0 to 255.") from exc
                if not 1 <= address <= DMX_SLOTS or (value is not None and not 0 <= value <= 255):
                    raise UsbDmxError("Channels are numbers 1 to 512 and values 0 to 255.")
                if value:
                    kind = self._owners.get((universe, address))
                    if kind is None and not unpatched_ok:
                        raise UsbDmxError(f"No device is patched on channel {address}. Confirm that nothing "
                                          "dangerous is wired to this universe before you set it by hand.")
                    reason = self._water_blocked(kind) if kind in _WATER_KINDS else ""
                    if reason:
                        raise UsbDmxError(reason)
                checked[(universe, address)] = value
            for slot, value in checked.items():
                if value is None:
                    self._manual.pop(slot, None)
                else:
                    self._manual[slot] = value
            self._manual_until = self._clock() + MANUAL_SECONDS
            self._test = None
            return {"manual": len(self._manual)}

    def clear_channels(self) -> None:
        with self._lock:
            self._manual = {}

    def frames(self) -> dict:
        """What every universe is sending now, for the channel monitor."""
        with self._lock:
            frames = self.build_frames()
            manual = sorted(self._manual)
        return {"universes": {str(u): list(f) for u, f in sorted(frames.items())},
                "manual": [{"universe": u, "address": a} for u, a in manual]}

    def blackout(self, reason: str = "Blackout.") -> None:
        """Dark until resume(). The Studio's playhead reports do not bring the lights back."""
        with self._lock:
            self._test = None
            self._manual = {}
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

    def _water_blocked(self, kind: str) -> str:
        """Why a pump, valve or nozzle is kept off ('' = allowed). No readable permit = off."""
        if self._safety is None:
            return "Water stays off: no safety system is connected."
        try:
            out = self._safety.outputs
            allowed = out.pump_enable if kind == "pump" else out.valve_enable
            if kind == "water":      # a nozzle on DMX may be a valve or a small pump: both permits
                allowed = out.pump_enable and out.valve_enable
            return "" if allowed is True else "Water stays off: the water permit is not given."
        except Exception:
            return "Water stays off: the safety state could not be read."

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
            dry = {kind: bool(self._water_blocked(kind)) for kind in _WATER_KINDS}
            for light in self._lights:
                frame = frames.get(light["universe"])
                if frame is None:
                    continue
                water = light["kind"] != "light"
                if water and dry[light["kind"]]:
                    continue
                if self._test is not None:
                    ids, rgb, _, level = self._test
                    if (ids is None and water) or (ids is not None and light["id"] not in ids):
                        continue
                    slots = water_slots(light["layout"], level) if water else light_slots(light["layout"], 1.0, rgb)
                else:
                    record = records.get(light["id"])
                    if not record or not record["level"] > 0:
                        continue
                    if water:
                        slots = water_slots(light["layout"], record["level"])
                    else:
                        srgb = (record.get("color") or {}).get("srgb") or {"r": 1.0, "g": 1.0, "b": 1.0}
                        slots = light_slots(light["layout"], record["level"], (srgb["r"], srgb["g"], srgb["b"]),
                                            record["channels"].get("lighting_white"))
                for offset, value in enumerate(slots, light["address"] - 1):
                    frame[offset] = max(frame[offset], value)
            if self._manual and now >= self._manual_until:
                self._manual = {}
            for (universe, address), value in self._manual.items():
                frame = frames.get(universe)
                kind = self._owners.get((universe, address))
                if frame is not None and not (kind in _WATER_KINDS and dry[kind]):
                    frame[address - 1] = value
            return {u: bytes(f) for u, f in frames.items()}

    def _run(self) -> None:
        next_tick = time.perf_counter()
        count, since = 0, next_tick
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
            count += 1
            if time.perf_counter() - since >= 1.0:
                self._fps = round(count / (time.perf_counter() - since), 1)
                count, since = 0, time.perf_counter()
            next_tick = max(next_tick + 1 / FRAME_HZ, time.perf_counter())
            time.sleep(max(0.001, next_tick - time.perf_counter()))

    def _health(self) -> dict:
        kinds = {device["kind"] for device in self._lights} - {"light"}
        return {"blocked": self._blocked(), "error": self._error, "fps": self._fps if self._cables else 0.0,
                "water_blocked": next((r for r in map(self._water_blocked, sorted(kinds)) if r), ""),
                "cables": [{"universe": u, **c.status()} for u, c in sorted(self._cables.items())]}

    def status(self) -> dict:
        with self._lock:
            water = sum(1 for device in self._lights if device["kind"] != "light")
            return {"connected": bool(self._cables), "show_id": self._show_id,
                    "lights": len(self._lights) - water, "water": water, "manual": len(self._manual), **self._health()}


usb_lights = UsbLightPlayer()
