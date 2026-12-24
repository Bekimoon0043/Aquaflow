"""
pixel_output.py — LED facade pixels on the network: many DMX universes to pixel controllers.

The Studio works out every pixel's colour (the same frame function that draws the facade in 3D) and posts the
universes here, 512 bytes each. This module sends them on, Art-Net or sACN (E1.31), at a steady rate:

    Studio  ──frame (n × 512 bytes)──►  PixelOutput  ──one UDP packet per universe, 30–40 times a second──►  controllers

Why not engine/usb_lights.py: that path evaluates light clips itself, holds at most 32 universes and gives every
universe its own sender thread. A facade is hundreds of universes of plain pixel data, so here there is one socket
and one sender thread for all of them. The SAFETY GATES ARE THE SAME, on purpose:

  * the safety kernel's `lighting_enable` (off in DRY_RUN and EMERGENCY_STOP, and when it cannot be read)
    → every universe is sent dark;
  * blackout / emergency stop (also through engine/runtime_authority.py) → dark until resume();
  * the Studio stops sending frames (closed, crashed, lost) → dark after STALE_SECONDS;
  * disconnect → dark frames first, then the socket is closed.

Dark is SENT, not merely "not sent": a controller that stops hearing a sender may hold its last look.

Only one named controller per universe (unicast). No broadcast, no multicast: a facade's pixel data flooding a
whole network is never what anyone wants, and SO_BROADCAST is not set, so the system itself refuses it.

A universe can also leave on a USB-DMX cable (plain DMX512: one universe = 170 RGB pixels a cable, at most
MAX_USB_CABLES cables: each has its own serial sender, as in engine/usb_lights.py). A cable that the DMX output
dialog already uses cannot be opened a second time: the port is taken.

When no frame has come for IDLE_CLOSE_SECONDS the Studio is gone for good: the output closes itself (dark first).

UDP has no answer. "sending" means the packets left this computer, never that a controller received them.
"""
from __future__ import annotations

import ipaddress
import logging
import socket
import threading
import time

from protocols.usb_dmx import CABLE_TYPES, UsbDmxCable, UsbDmxError
from protocols.pixel_packets import (ARTNET_MAX_UNIVERSE, ARTNET_PORT, DMX_SLOTS, SACN_MAX_UNIVERSE, SACN_MIN_UNIVERSE,
                                     SACN_PORT, build_artdmx, build_artsync, build_e131, new_cid)

logger = logging.getLogger(__name__)

ARTNET, SACN = "artnet", "sacn"
PROTOCOLS = (ARTNET, SACN)
MAX_UNIVERSES = 512            # 512 × 170 = 87 040 RGB pixels
MIN_FPS, MAX_FPS, DEFAULT_FPS = 1.0, 44.0, 40.0      # DMX512 itself tops out at 44 frames a second
STALE_SECONDS = 1.0            # no frame from the Studio for this long → dark
IDLE_CLOSE_SECONDS = 30.0      # … and for this long → the output closes itself
MAX_USB_CABLES = 4             # as engine/usb_lights.py: one serial sender thread a cable
DARK_REPEATS = 3               # dark frames sent when closing (UDP can lose one)
_DARK = bytes(DMX_SLOTS)


class PixelOutputError(Exception):
    """A request that cannot be carried out; the message is for the person at the screen."""


def _controller(text: str, what: str = "The controller address") -> str:
    """A single controller's IPv4 address. Refuses everything that reaches more than one device."""
    try:
        ip = ipaddress.IPv4Address(str(text or "").strip())
    except ValueError as exc:
        raise PixelOutputError(f"{what} {text!r} is not an IP address like 192.168.1.50.") from exc
    if ip.is_multicast or ip.is_unspecified or ip.is_reserved or int(ip) & 0xFF == 0xFF:
        raise PixelOutputError(f"{what} {ip} reaches every device on a network. Give the one controller's own address.")
    return str(ip)


def _open_socket(bind: str):
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)      # SO_BROADCAST stays off
    try:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_SNDBUF, 1 << 20)
        if bind:
            sock.bind((bind, 0))                                  # leave through this network card
    except OSError as exc:
        sock.close()
        raise PixelOutputError(f"This computer has no network address {bind}: {exc}") from exc
    return sock


class PixelOutput:
    """connect() → frame() many times a second → disconnect(). One instance serves the engine (`pixel_output`)."""

    def __init__(self, clock=time.monotonic, opener=_open_socket, start_thread: bool = True, cable_opener=None):
        self._clock, self._opener, self._start_thread = clock, opener, start_thread
        self._cable_opener = cable_opener          # tests: a stand-in serial port for UsbDmxCable
        self._cables: dict[int, UsbDmxCable] = {}  # index in self._universes → open cable
        self._connected_at = None
        self._lock = threading.RLock()
        self._safety = None
        self._held = ""
        self._sock = None
        self._thread = None
        self._running = False
        self._protocol, self._fps_target, self._sync = ARTNET, DEFAULT_FPS, False
        self._universes: list[dict] = []        # {universe, net_universe, host, sequence}
        self._hosts: list[str] = []
        self._frame = b""
        self._frame_at = None
        self._frames_in = 0
        self._cid = new_cid()
        self._error = ""
        self._fps = 0.0
        self._packets = 0
        self._late = 0

    # ── safety ────────────────────────────────────────────────────────────────
    def set_safety_kernel(self, kernel) -> None:
        self._safety = kernel

    def _blocked(self) -> str:
        """Why the pixels are kept dark ('' = allowed). The same test as engine/usb_lights.py:
        an unreadable safety state blocks."""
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

    def blackout(self, reason: str = "Blackout.") -> None:
        """Dark until resume(). Frames that keep arriving from the Studio do not bring the pixels back."""
        with self._lock:
            if self._sock is None:
                return
            self._held = reason
            self._send_all(dark=True)          # now, not at the next tick

    def emergency_stop(self) -> None:
        self.blackout("Emergency stop.")

    def resume(self) -> None:
        with self._lock:
            self._held = ""

    # ── connect / disconnect ──────────────────────────────────────────────────
    def connect(self, protocol: str, universes: list[dict], fps: float = DEFAULT_FPS, bind: str = "",
                sync: bool = False) -> dict:
        """Start sending. universes, in the order frame() will give their bytes:
          {universe, host, net_universe?}   to a network controller; net_universe is the number on the wire
                                            (default: Art-Net universe − 1, sACN universe)
          {universe, port, type?}           to a USB-DMX cable (type: auto | pro | open)"""
        if protocol not in PROTOCOLS:
            raise PixelOutputError(f"Unknown protocol {protocol!r}. Choose Art-Net or sACN.")
        if not universes:
            raise PixelOutputError("Nothing to send: no universe is patched.")
        if len(universes) > MAX_UNIVERSES:
            raise PixelOutputError(f"{len(universes)} universes are more than the {MAX_UNIVERSES} this output sends.")
        low, high = (0, ARTNET_MAX_UNIVERSE) if protocol == ARTNET else (SACN_MIN_UNIVERSE, SACN_MAX_UNIVERSE)
        name = "Art-Net" if protocol == ARTNET else "sACN"
        plan, seen, ports = [], set(), set()
        for item in universes:
            universe = int(item.get("universe", 0))
            port = str(item.get("port") or "").strip()
            if port:
                kind = str(item.get("type") or "auto")
                if universe < 1 or kind not in CABLE_TYPES:
                    raise PixelOutputError(f"Universe {universe}: unknown USB-DMX cable type {kind!r}.")
                if port in ports:
                    raise PixelOutputError(f"The cable on {port} is given two universes; a cable carries one.")
                ports.add(port)
                plan.append({"universe": universe, "port": port, "type": kind, "host": "", "net_universe": None, "sequence": 0})
                continue
            wire = item.get("net_universe")
            wire = (universe - 1 if protocol == ARTNET else universe) if wire is None else int(wire)
            if universe < 1 or not low <= wire <= high:
                raise PixelOutputError(f"Universe {universe}: the {name} universe on the wire must be {low} to {high}.")
            host = _controller(item.get("host", ""), f"Universe {universe}: the controller address")
            if (host, wire) in seen:
                raise PixelOutputError(f"Universe {wire} is sent to {host} twice.")
            seen.add((host, wire))
            plan.append({"universe": universe, "net_universe": wire, "host": host, "sequence": 0})
        if len(ports) > MAX_USB_CABLES:
            raise PixelOutputError(f"At most {MAX_USB_CABLES} USB-DMX cables can run at once.")
        bind = _controller(bind, "This computer's address") if bind else ""
        fps = min(MAX_FPS, max(MIN_FPS, float(fps or DEFAULT_FPS)))
        self.disconnect()
        with self._lock:
            cables: dict[int, UsbDmxCable] = {}
            try:
                for index, u in enumerate(plan):
                    if u.get("port"):
                        cables[index] = (UsbDmxCable(u["port"], u["type"], opener=self._cable_opener) if self._cable_opener
                                         else UsbDmxCable(u["port"], u["type"]))
                self._sock = self._opener(bind)
            except (UsbDmxError, PixelOutputError) as exc:
                for cable in cables.values():
                    cable.close()
                raise PixelOutputError(str(exc)) from exc
            for cable in cables.values():
                cable.start()
            self._cables, self._connected_at = cables, self._clock()
            self._protocol, self._fps_target, self._sync = protocol, fps, bool(sync) and protocol == ARTNET
            self._universes = plan
            self._hosts = sorted({u["host"] for u in plan if u["host"]})
            self._frame, self._frame_at, self._frames_in = b"", None, 0
            self._held, self._error, self._fps, self._packets, self._late = "", "", 0.0, 0, 0
            self._running = True
            if self._start_thread:
                self._thread = threading.Thread(target=self._run, name="pixel-output", daemon=True)
                self._thread.start()
        logger.info("Pixel output: %s, %d universes to %d controllers and %d USB cables at %.0f fps",
                    name, len(plan), len(self._hosts), len(cables), fps)
        return self.status()

    def disconnect(self) -> dict:
        """Dark, then closed."""
        with self._lock:
            self._running = False
            thread, self._thread = self._thread, None
        if thread is not None and thread is not threading.current_thread():
            thread.join(timeout=2.0)
        with self._lock:
            if self._sock is not None:
                for _ in range(DARK_REPEATS):
                    self._send_all(dark=True)
                if self._protocol == SACN:                       # tell the receivers the stream has ended
                    for _ in range(DARK_REPEATS):
                        self._send_all(dark=True, terminated=True)
                try:
                    self._sock.close()
                except OSError:
                    pass
            cables, self._cables = self._cables, {}
            self._sock = None
            self._universes, self._hosts, self._frame, self._frame_at = [], [], b"", None
            self._held, self._fps = "", 0.0
        for cable in cables.values():
            cable.close()                      # sends darkness, then frees the port
        return self.status()

    # ── frames ────────────────────────────────────────────────────────────────
    def frame(self, data: bytes) -> dict:
        """The Studio's latest frame: 512 bytes for every connected universe, in connect()'s order."""
        with self._lock:
            if self._sock is None:
                raise PixelOutputError("The pixel output is not connected.")
            expected = len(self._universes) * DMX_SLOTS
            if len(data) != expected:
                raise PixelOutputError(f"The frame has {len(data)} bytes; {len(self._universes)} universes need {expected}.")
            self._frame, self._frame_at = bytes(data), self._clock()
            self._frames_in += 1
            return {"blocked": self._blocked(), "held": bool(self._held), "error": self._error}

    def _dark_reason(self) -> str:
        """Why this tick is sent dark ('' = the Studio's frame goes out)."""
        blocked = self._blocked()
        if blocked:
            return blocked
        if self._frame_at is None:
            return "Waiting for the first frame."
        if self._clock() - self._frame_at > STALE_SECONDS:
            return "No frames from the Studio."
        return ""

    def _send_all(self, dark: bool = False, terminated: bool = False) -> int:
        """One packet per universe (the lock is held). Returns how many left."""
        sock, frame = self._sock, self._frame
        if sock is None:
            return 0
        dark = dark or bool(self._dark_reason())
        artnet = self._protocol == ARTNET
        port = ARTNET_PORT if artnet else SACN_PORT
        sent = 0
        try:
            for index, u in enumerate(self._universes):
                data = _DARK if dark else frame[index * DMX_SLOTS:(index + 1) * DMX_SLOTS]
                cable = self._cables.get(index)
                if cable is not None:
                    if not terminated:
                        cable.set_frame(data)          # the cable's own sender repeats it on the DMX line
                    sent += 1
                    continue
                if artnet:
                    u["sequence"] = u["sequence"] % 255 + 1          # 1–255: 0 would mean "ignore the order"
                    packet = build_artdmx(u["net_universe"], data, u["sequence"])
                else:
                    packet = build_e131(u["net_universe"], data, u["sequence"], cid=self._cid, terminated=terminated)
                    u["sequence"] = (u["sequence"] + 1) & 0xFF
                sock.sendto(packet, (u["host"], port))
                sent += 1
            if self._sync:
                sync = build_artsync()
                for host in self._hosts:
                    sock.sendto(sync, (host, port))
            self._error = next((f"The cable on {c.port} stopped: {c.error}" for c in self._cables.values() if c.error), "")
        except OSError as exc:
            if self._error != str(exc):
                logger.warning("Pixel output: sending failed: %s", exc)
            self._error = f"Sending failed: {exc}"
        self._packets += sent
        return sent

    def idle_too_long(self) -> bool:
        """The Studio has sent nothing for IDLE_CLOSE_SECONDS (or never, since connecting)."""
        with self._lock:
            last = self._frame_at if self._frame_at is not None else self._connected_at
            return self._sock is not None and last is not None and self._clock() - last > IDLE_CLOSE_SECONDS

    def tick(self) -> int:
        """Send one round now (the sender thread's step; tests call it directly)."""
        with self._lock:      # a blackout can never be overwritten by a frame sent after it
            return self._send_all()

    def _run(self) -> None:
        period = 1.0 / self._fps_target
        next_tick = time.perf_counter()
        count, since = 0, next_tick
        while self._running:
            self.tick()
            if self.idle_too_long():
                logger.info("Pixel output: no frames for %.0f s, closing.", IDLE_CLOSE_SECONDS)
                threading.Thread(target=self.disconnect, name="pixel-output-close", daemon=True).start()
                return
            count += 1
            now = time.perf_counter()
            if now - since >= 1.0:
                self._fps = round(count / (now - since), 1)
                count, since = 0, now
            next_tick += period
            if next_tick < now:               # a round took longer than its slot: do not try to catch up
                self._late += 1
                next_tick = now
            else:
                time.sleep(next_tick - now)

    # ── status ────────────────────────────────────────────────────────────────
    def status(self) -> dict:
        with self._lock:
            connected = self._sock is not None
            return {"connected": connected, "protocol": self._protocol if connected else "",
                    "universes": len(self._universes), "controllers": list(self._hosts),
                    "cables": [{"universe": self._universes[i]["universe"], **c.status()} for i, c in sorted(self._cables.items())],
                    "fps_target": self._fps_target if connected else 0.0, "fps": self._fps if connected else 0.0,
                    "blocked": self._blocked() if connected else "", "held": bool(self._held),
                    "dark": self._dark_reason() if connected else "", "error": self._error,
                    "frames_in": self._frames_in, "packets": self._packets, "late": self._late,
                    "max_universes": MAX_UNIVERSES}


pixel_output = PixelOutput()
