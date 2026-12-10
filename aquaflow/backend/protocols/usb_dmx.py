"""
usb_dmx.py — DMX512 straight from the computer through a USB-DMX cable.

No Art-Net node and no PLC. One cable carries one universe (512 channels). Two families:

  pro   ENTTEC DMX USB Pro and compatibles (DMXking ultraDMX, ...). The box makes the DMX
        timing itself; the computer sends framed messages over its serial port
        (0x7E, label, length LSB/MSB, data, 0xE7; label 6 = send DMX).
  open  ENTTEC Open DMX USB and plain FTDI / USB-RS485 cables. There is no processor in
        the cable: the computer makes the break and streams 250 kbit/s 8N2 itself, so
        every frame must be sent again continuously.

Each cable has its own sender thread. The thread repeats the latest frame, so lights keep
their look between updates and a slow frame never blocks the API.
"""
from __future__ import annotations

import logging
import threading
import time

logger = logging.getLogger(__name__)

DMX_SLOTS = 512
PRO, OPEN, AUTO = "pro", "open", "auto"
CABLE_TYPES = (AUTO, PRO, OPEN)

_PRO_START, _PRO_END = 0x7E, 0xE7
_PRO_SEND_DMX = 6
_PRO_GET_PARAMS = 3
FTDI_VID = 0x0403

# DMX512 wire time: 513 slots x 11 bits at 250 kbit/s = 22.57 ms.
WIRE_SECONDS = 513 * 11 / 250_000
PRO_HZ = 40.0
_OPEN_MARGIN = 0.005   # USB latency + the cable's own transmit buffer, before the next break


class UsbDmxError(RuntimeError):
    """A cable could not be found, opened or identified. The text is shown to the user."""


def pro_message(label: int, data: bytes = b"") -> bytes:
    return bytes((_PRO_START, label, len(data) & 0xFF, len(data) >> 8)) + data + bytes((_PRO_END,))


def pro_dmx_message(frame: bytes) -> bytes:
    """One full universe; the first data byte is the DMX start code 0."""
    return pro_message(_PRO_SEND_DMX, b"\x00" + bytes(frame))


def parse_pro_message(raw: bytes):
    """(label, data) of the first complete message in `raw`, else None."""
    for start in range(len(raw)):
        if raw[start] != _PRO_START or len(raw) < start + 5:
            continue
        size = raw[start + 2] | raw[start + 3] << 8
        end = start + 4 + size
        if size <= 600 and len(raw) > end and raw[end] == _PRO_END:
            return raw[start + 1], bytes(raw[start + 4:end])
    return None


def list_ports() -> list[dict]:
    """Serial ports on this computer, likely DMX cables first. Opens nothing."""
    try:
        from serial.tools import list_ports as tool
    except ImportError as exc:  # pragma: no cover - packaging error
        raise UsbDmxError("The USB serial library (pyserial) is missing from this installation.") from exc
    ports = [{
        "port": p.device,
        "description": p.description or p.device,
        "manufacturer": p.manufacturer or "",
        "serial": p.serial_number or "",
        "likely_dmx": p.vid == FTDI_VID,
    } for p in tool.comports()]
    return sorted(ports, key=lambda p: (not p["likely_dmx"], p["port"]))


def _open_serial(port: str):
    import serial
    try:
        # 250 kbit/s 8N2 is the DMX wire format. A Pro box ignores the port speed.
        return serial.Serial(port, baudrate=250_000, bytesize=8, parity="N", stopbits=2,
                             timeout=0.05, write_timeout=1.0)
    except (serial.SerialException, ValueError, OSError) as exc:
        text = str(exc)
        if "PermissionError" in text or "Access is denied" in text:
            raise UsbDmxError(f"{port} is in use by another program. Close it and connect again.") from exc
        raise UsbDmxError(f"{port} could not be opened: {text}") from exc


def is_pro(ser, wait: float = 0.5) -> bool:
    """Ask for the widget parameters: only a Pro-type box answers."""
    ser.reset_input_buffer()
    ser.write(pro_message(_PRO_GET_PARAMS, b"\x00\x00"))
    raw, deadline = b"", time.perf_counter() + wait
    while time.perf_counter() < deadline:
        raw += ser.read(64)
        reply = parse_pro_message(raw)
        if reply and reply[0] == _PRO_GET_PARAMS:
            return True
    return False


class UsbDmxCable:
    """One open cable = one universe."""

    def __init__(self, port: str, kind: str = AUTO, opener=_open_serial):
        if kind not in CABLE_TYPES:
            raise UsbDmxError(f"Unknown cable type {kind!r}.")
        self.port = port
        self.error = ""
        self.frames_sent = 0
        self._frame = bytes(DMX_SLOTS)
        self._running = False
        self._thread = None
        self._ser = opener(port)
        try:
            self.kind = self._identify(kind)
            if self.kind == OPEN:
                self._ser.rts = False   # Open DMX USB: RTS low enables the line driver
        except UsbDmxError:
            self._ser.close()
            raise
        except Exception as exc:
            self._ser.close()
            raise UsbDmxError(f"{port} did not respond: {exc}") from exc

    def _identify(self, kind: str) -> str:
        if kind == OPEN:
            return OPEN
        if is_pro(self._ser):
            return PRO
        if kind == PRO:
            raise UsbDmxError(f"{self.port} did not answer as a DMX USB Pro. Choose “Open DMX / FTDI cable” "
                              "if it is a simple cable.")
        if any(p["port"] == self.port and p["likely_dmx"] for p in list_ports()):
            return OPEN
        raise UsbDmxError(f"{self.port} does not look like a USB-DMX cable. If it is one, choose its type.")

    def start(self) -> None:
        self._running = True
        self._thread = threading.Thread(target=self._run, name=f"usb-dmx-{self.port}", daemon=True)
        self._thread.start()

    def set_frame(self, frame: bytes) -> None:
        if len(frame) != DMX_SLOTS:
            raise ValueError("a DMX frame has 512 slots")
        self._frame = bytes(frame)   # atomic swap; the sender never sees a half-written frame

    @property
    def ok(self) -> bool:
        return self._running and not self.error

    def _send(self, frame: bytes) -> float:
        """Send one frame; returns the perf_counter time at which the next may start."""
        begin = time.perf_counter()
        if self.kind == PRO:
            self._ser.write(pro_dmx_message(frame))
            return begin + 1 / PRO_HZ
        self._ser.break_condition = True    # break: at least 92 us
        time.sleep(0.0002)
        self._ser.break_condition = False   # mark after break: at least 12 us
        time.sleep(0.00002)
        begin = time.perf_counter()
        self._ser.write(b"\x00" + frame)
        # write() returns when the driver took the data, not when it left the cable. A break
        # during the tail would cut the last channels, so wait out the wire time.
        return max(begin + WIRE_SECONDS, time.perf_counter()) + _OPEN_MARGIN

    def _run(self) -> None:
        try:
            while self._running:
                wait = self._send(self._frame) - time.perf_counter()
                self.frames_sent += 1
                if wait > 0:
                    time.sleep(wait)
        except Exception as exc:   # unplugged, or the driver failed
            self.error = f"{self.port} stopped: {exc}"
            logger.error("USB-DMX %s", self.error)

    def close(self) -> None:
        """Send darkness, then release the port (lights may hold their last frame)."""
        self._running = False
        if self._thread is not None:
            self._thread.join(timeout=2.5)
        try:
            if not self.error:
                for _ in range(3):
                    wait = self._send(bytes(DMX_SLOTS)) - time.perf_counter()
                    time.sleep(max(0.0, wait))
        except Exception as exc:
            logger.warning("USB-DMX %s: could not send the final blackout: %s", self.port, exc)
        finally:
            try:
                self._ser.close()
            except Exception:  # pragma: no cover - already gone
                pass

    def status(self) -> dict:
        return {"port": self.port, "type": self.kind, "ok": self.ok, "error": self.error,
                "frames_sent": self.frames_sent}
