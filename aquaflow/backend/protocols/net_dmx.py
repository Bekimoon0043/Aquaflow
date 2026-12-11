"""
net_dmx.py — one DMX universe over the network: Art-Net or sACN (E1.31).

The network twin of protocols/usb_dmx.UsbDmxCable, with the same small interface (start,
set_frame, close, status), so engine/usb_lights.py drives a cable and a network node the
same way. One sender thread per universe repeats the latest frame 40 times a second: a
node that misses a packet gets the next one, and a node that stops hearing us times out.

UDP has no answer. "ok" here means the packets left this computer, never that a node
received them.
"""
from __future__ import annotations

import ipaddress
import logging
import socket
import threading
import time
import uuid

from protocols.artnet_driver import ARTNET_PORT, build_artdmx
from protocols.sacn_driver import SACN_PORT, _sacn_multicast_ip, build_sacn_packet
from protocols.usb_dmx import DMX_SLOTS, UsbDmxError

logger = logging.getLogger(__name__)

ARTNET, SACN = "artnet", "sacn"
NET_TYPES = (ARTNET, SACN)
SEND_HZ = 40.0
ARTNET_MAX_UNIVERSE = 32767
SACN_MAX_UNIVERSE = 63999
_SACN_OPTIONS_OFFSET = -526        # framing-layer options byte, counted from the end of the packet
_SACN_STREAM_TERMINATED = 0x40
_CID = uuid.uuid4().bytes          # one sACN sender identity for this run of the engine


def _ip(text: str, what: str) -> str:
    try:
        return str(ipaddress.IPv4Address(text))
    except ValueError as exc:
        raise UsbDmxError(f"{what} {text!r} is not an IP address like 192.168.1.50.") from exc


def _open_socket(kind: str, bind: str):
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
        if bind:
            sock.bind((bind, 0))   # leave through this network card
            if kind == SACN:
                sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_IF, socket.inet_aton(bind))
        if kind == SACN:
            sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 8)
    except OSError as exc:
        sock.close()
        raise UsbDmxError(f"This computer has no network address {bind}: {exc}") from exc
    return sock


class NetDmxOutput:
    """One universe sent to an Art-Net or sACN node.

    host          the node's IP address. Empty = everyone: broadcast (Art-Net) or the
                  universe's multicast group (sACN).
    net_universe  the number on the wire: Art-Net counts from 0, sACN from 1.
    bind          this computer's own address on the lighting network (needed when it has
                  several network cards and no host is given).
    """

    def __init__(self, kind: str, host: str = "", net_universe: int = 0, bind: str = "", opener=_open_socket):
        if kind not in NET_TYPES:
            raise UsbDmxError(f"Unknown network output {kind!r}.")
        low, high = (0, ARTNET_MAX_UNIVERSE) if kind == ARTNET else (1, SACN_MAX_UNIVERSE)
        if not low <= net_universe <= high:
            name = "Art-Net" if kind == ARTNET else "sACN"
            raise UsbDmxError(f"The {name} universe must be {low} to {high}.")
        self.kind, self.net_universe = kind, net_universe
        self.host = _ip(host, "The node address") if host else ""
        self.bind = _ip(bind, "This computer's address") if bind else ""
        if kind == ARTNET:
            self._target = (self.host or "255.255.255.255", ARTNET_PORT)
        else:
            self._target = (self.host or _sacn_multicast_ip(net_universe), SACN_PORT)
        name = "Art-Net" if kind == ARTNET else "sACN"
        self.port = f"{name} {self.host or ('broadcast' if kind == ARTNET else 'multicast')} · universe {net_universe}"
        self.error = ""
        self.frames_sent = 0
        self._sequence = 0
        self._frame = bytes(DMX_SLOTS)
        self._running = False
        self._thread = None
        self._sock = opener(kind, self.bind)

    def start(self) -> None:
        self._running = True
        self._thread = threading.Thread(target=self._run, name=f"net-dmx-{self.kind}-{self.net_universe}", daemon=True)
        self._thread.start()

    def set_frame(self, frame: bytes) -> None:
        if len(frame) != DMX_SLOTS:
            raise ValueError("a DMX frame has 512 slots")
        self._frame = bytes(frame)

    @property
    def ok(self) -> bool:
        return self._running and not self.error

    def packet(self, frame: bytes, terminate: bool = False) -> bytes:
        if self.kind == ARTNET:
            self._sequence = self._sequence % 255 + 1    # 1..255; 0 would switch sequencing off
            return build_artdmx(self.net_universe, frame, self._sequence)
        self._sequence = (self._sequence + 1) & 0xFF
        packet = bytearray(build_sacn_packet(self.net_universe, frame, self._sequence, cid=_CID))
        if terminate:
            packet[_SACN_OPTIONS_OFFSET] |= _SACN_STREAM_TERMINATED
        return bytes(packet)

    def _send(self, frame: bytes, terminate: bool = False) -> None:
        self._sock.sendto(self.packet(frame, terminate), self._target)

    def _run(self) -> None:
        next_tick = time.perf_counter()
        while self._running:
            try:
                self._send(self._frame)
                self.frames_sent += 1
                self.error = ""
            except OSError as exc:     # network cable out, no route: keep trying, it may come back
                text = f"Could not send to {self._target[0]}: {exc}"
                if text != self.error:
                    logger.error("Network DMX %s: %s", self.port, text)
                self.error = text
            next_tick = max(next_tick + 1 / SEND_HZ, time.perf_counter())
            time.sleep(max(0.001, next_tick - time.perf_counter()))

    def close(self) -> None:
        """Send darkness (and, for sACN, 'this source has ended'), then close the socket."""
        self._running = False
        if self._thread is not None:
            self._thread.join(timeout=2.0)
        try:
            for _ in range(3):
                self._send(bytes(DMX_SLOTS))
                time.sleep(0.01)
            if self.kind == SACN:
                for _ in range(3):
                    self._send(bytes(DMX_SLOTS), terminate=True)
        except OSError as exc:
            logger.warning("Network DMX %s: could not send the final blackout: %s", self.port, exc)
        finally:
            self._sock.close()

    def status(self) -> dict:
        return {"port": self.port, "type": self.kind, "ok": self.ok, "error": self.error,
                "frames_sent": self.frames_sent, "host": self.host, "net_universe": self.net_universe}
