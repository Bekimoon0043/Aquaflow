"""LED facade pixels on the network: the Art-Net and sACN packets, the sender and its safety gates.

Everything here stays on this computer: packets go to a UDP socket this test opens on 127.0.0.1 and are decoded
field by field. Nothing is broadcast and no device is addressed.
"""
import asyncio
import socket
import struct
import time
from types import SimpleNamespace

import pytest

from engine import pixel_output as po
from engine.pixel_output import IDLE_CLOSE_SECONDS, MAX_USB_CABLES, PixelOutput, PixelOutputError, STALE_SECONDS
from engine.runtime_authority import RuntimeAuthority
from protocols.usb_dmx import UsbDmxError, parse_pro_message, pro_message
from protocols.pixel_packets import (ACN_ID, ARTNET_ID, OP_DMX, OP_SYNC, build_artdmx, build_artsync, build_e131,
                                     parse_artdmx, parse_artsync, parse_e131)

CID = bytes(range(16))


# ── packets: decode what was encoded ─────────────────────────────────────────
def test_artdmx_layout_byte_by_byte():
    data = bytes(range(256)) * 2
    p = build_artdmx(0x1234, data, sequence=7, physical=2)
    assert len(p) == 18 + 512
    assert p[:8] == ARTNET_ID == b"Art-Net\x00"
    assert p[8:10] == b"\x00\x50"                      # OpCode 0x5000, low byte first
    assert p[10:12] == b"\x00\x0e"                     # protocol version 14, high byte first
    assert (p[12], p[13]) == (7, 2)                    # sequence, physical
    assert (p[14], p[15]) == (0x34, 0x12)              # SubUni (low 8 bits), Net (high 7 bits)
    assert p[16:18] == b"\x02\x00"                     # length 512, high byte first
    assert p[18:] == data


def test_artdmx_round_trip():
    for universe, n, seq in [(0, 512, 1), (1, 510, 255), (255, 2, 0), (256, 170 * 3, 128), (32767, 512, 9)]:
        data = bytes((i * 7 + universe) & 0xFF for i in range(n))
        got = parse_artdmx(build_artdmx(universe, data, seq))
        assert got == {"opcode": OP_DMX, "version": 14, "sequence": seq, "physical": 0, "universe": universe,
                       "length": n, "data": data}


def test_artdmx_pads_to_an_even_length_and_refuses_bad_input():
    got = parse_artdmx(build_artdmx(3, b"\x09\x08\x07"))
    assert got["length"] == 4 and got["data"] == b"\x09\x08\x07\x00"
    with pytest.raises(ValueError):
        build_artdmx(32768, b"")
    with pytest.raises(ValueError):
        build_artdmx(0, bytes(513))
    with pytest.raises(ValueError):
        parse_artdmx(b"Art-Nex\x00" + bytes(20))
    with pytest.raises(ValueError):
        parse_artdmx(build_artdmx(0, bytes(512))[:-1])           # length field no longer fits
    with pytest.raises(ValueError):
        parse_artdmx(build_artsync() + bytes(8))                 # another OpCode


def test_artsync():
    p = build_artsync()
    assert len(p) == 14 and p[8:10] == b"\x00\x52"
    assert parse_artsync(p) == {"opcode": OP_SYNC, "version": 14}


def test_e131_layout_byte_by_byte():
    data = bytes((i * 3) & 0xFF for i in range(512))
    p = build_e131(300, data, sequence=42, cid=CID, source_name="AquaFlow", priority=100)
    assert len(p) == 638
    # root layer
    assert p[0:2] == b"\x00\x10" and p[2:4] == b"\x00\x00"       # preamble 16, postamble 0
    assert p[4:16] == ACN_ID == b"ASC-E1.17\x00\x00\x00"
    assert struct.unpack(">H", p[16:18])[0] == 0x7000 | 622     # flags 0x7, length from octet 16 to the end
    assert struct.unpack(">I", p[18:22])[0] == 0x00000004       # VECTOR_ROOT_E131_DATA
    assert p[22:38] == CID
    # framing layer
    assert struct.unpack(">H", p[38:40])[0] == 0x7000 | 600
    assert struct.unpack(">I", p[40:44])[0] == 0x00000002       # VECTOR_E131_DATA_PACKET
    assert p[44:108] == b"AquaFlow".ljust(64, b"\x00")
    assert p[108] == 100                                         # priority
    assert p[109:111] == b"\x00\x00"                             # synchronization address
    assert p[111] == 42                                          # sequence
    assert p[112] == 0                                           # options
    assert struct.unpack(">H", p[113:115])[0] == 300            # universe
    # DMP layer
    assert struct.unpack(">H", p[115:117])[0] == 0x7000 | 523
    assert p[117] == 0x02 and p[118] == 0xA1                     # Set Property, address & data type
    assert struct.unpack(">HHH", p[119:125]) == (0, 1, 513)     # first address, increment, value count
    assert p[125] == 0x00                                        # DMX start code
    assert p[126:] == data


def test_e131_round_trip():
    for universe, n, seq in [(1, 512, 0), (2, 510, 255), (63999, 1, 77), (1000, 384, 3)]:
        data = bytes((i + universe) & 0xFF for i in range(n))
        got = parse_e131(build_e131(universe, data, seq, cid=CID, priority=150))
        assert got["universe"] == universe and got["sequence"] == seq and got["data"] == data
        assert got["start_code"] == 0 and got["priority"] == 150 and got["cid"] == CID
        assert got["source_name"] == "AquaFlow" and got["property_count"] == n + 1
        assert got["root_length"] == 110 + n and got["framing_length"] == 88 + n and got["dmp_length"] == 11 + n
        assert not got["terminated"] and not got["preview"]


def test_e131_options_and_refusals():
    assert parse_e131(build_e131(5, bytes(512), cid=CID, terminated=True))["terminated"]
    assert parse_e131(build_e131(5, bytes(512), cid=CID, preview=True))["options"] == 0x80
    for bad in (0, 64000):
        with pytest.raises(ValueError):
            build_e131(bad, bytes(512), cid=CID)
    with pytest.raises(ValueError):
        build_e131(1, bytes(513), cid=CID)
    with pytest.raises(ValueError):
        build_e131(1, bytes(512), cid=b"short")
    good = build_e131(1, bytes(512), cid=CID)
    with pytest.raises(ValueError):
        parse_e131(good[:-1])                                    # every layer's length is now wrong
    with pytest.raises(ValueError):
        parse_e131(good[:16] + b"\x70\x00" + good[18:])          # root length
    with pytest.raises(ValueError):
        parse_e131(b"\x00\x11" + good[2:])                       # preamble


# ── the sender ───────────────────────────────────────────────────────────────
class Listener:
    """A UDP socket on 127.0.0.1 standing in for a controller. Art-Net and sACN have fixed ports, so the test
    sends to this socket's own port instead (see `out_to`)."""

    def __init__(self):
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.sock.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 4 << 20)
        self.sock.bind(("127.0.0.1", 0))
        self.sock.settimeout(0.5)
        self.port = self.sock.getsockname()[1]

    def take(self, n):
        return [self.sock.recvfrom(2048)[0] for _ in range(n)]

    def drain(self):
        self.sock.settimeout(0.05)
        got = []
        try:
            while True:
                got.append(self.sock.recvfrom(2048)[0])
        except (socket.timeout, TimeoutError):
            pass
        self.sock.settimeout(0.5)
        return got

    def close(self):
        self.sock.close()


@pytest.fixture
def listener(monkeypatch):
    target = Listener()
    monkeypatch.setattr(po, "ARTNET_PORT", target.port)
    monkeypatch.setattr(po, "SACN_PORT", target.port)
    yield target
    target.close()


class Clock:
    def __init__(self):
        self.t = 100.0

    def __call__(self):
        return self.t


def out_to(clock=None, **kw):
    return PixelOutput(clock=clock or Clock(), start_thread=False, **kw)


def universes(n, host="127.0.0.1", first=1):
    return [{"universe": first + i, "host": host} for i in range(n)]


def frame_of(n):
    return bytes((u * 31 + i) & 0xFF for u in range(n) for i in range(512))


def safety(lighting=True, state="RUNNING"):
    return SimpleNamespace(outputs=SimpleNamespace(lighting_enable=lighting, state=state))


def test_artnet_frame_arrives_on_loopback_decoded(listener):
    out = out_to()
    out.connect("artnet", universes(3))
    data = frame_of(3)
    assert out.frame(data) == {"blocked": "", "held": False, "error": ""}
    assert out.tick() == 3
    got = [parse_artdmx(p) for p in listener.take(3)]
    assert [g["opcode"] for g in got] == [0x5000] * 3
    assert [g["universe"] for g in got] == [0, 1, 2]            # the Studio's universe 1 is Art-Net universe 0
    assert [g["sequence"] for g in got] == [1, 1, 1]
    assert [g["length"] for g in got] == [512] * 3
    assert b"".join(g["data"] for g in got) == data
    out.tick()
    assert [parse_artdmx(p)["sequence"] for p in listener.take(3)] == [2, 2, 2]
    out.disconnect()


def test_artnet_sequence_runs_1_to_255_and_never_0(listener):
    out = out_to()
    out.connect("artnet", universes(1))
    out.frame(frame_of(1))
    seen = []
    for _ in range(260):
        out.tick()
        seen.append(parse_artdmx(listener.take(1)[0])["sequence"])
    assert seen[:3] == [1, 2, 3] and seen[254:257] == [255, 1, 2] and 0 not in seen
    out.disconnect()


def test_sacn_frame_arrives_on_loopback_decoded(listener):
    out = out_to()
    out.connect("sacn", universes(2, first=7))
    data = frame_of(2)
    out.frame(data)
    out.tick()
    out.tick()
    got = [parse_e131(p) for p in listener.take(4)]
    assert [g["universe"] for g in got] == [7, 8, 7, 8]         # sACN counts from 1: the same number as the Studio
    assert [g["sequence"] for g in got] == [0, 0, 1, 1]
    assert all(g["start_code"] == 0 and g["property_count"] == 513 and g["priority"] == 100 for g in got)
    assert all(g["root_length"] == 622 and g["framing_length"] == 600 and g["dmp_length"] == 523 for g in got)
    assert len({g["cid"] for g in got}) == 1
    assert got[0]["data"] + got[1]["data"] == data
    out.disconnect()


def test_wire_universe_can_be_given(listener):
    out = out_to()
    out.connect("artnet", [{"universe": 1, "host": "127.0.0.1", "net_universe": 0x0123}])
    out.frame(frame_of(1))
    out.tick()
    assert parse_artdmx(listener.take(1)[0])["universe"] == 0x0123
    out.disconnect()


def test_artsync_follows_the_universes_when_asked(listener):
    out = out_to()
    out.connect("artnet", universes(2), sync=True)
    out.frame(frame_of(2))
    out.tick()
    packets = listener.take(3)
    assert [parse_artdmx(p)["universe"] for p in packets[:2]] == [0, 1]
    assert parse_artsync(packets[2])["opcode"] == 0x5200
    out.disconnect()


def test_dark_until_the_first_frame_and_when_frames_stop(listener):
    clock = Clock()
    out = out_to(clock)
    out.connect("artnet", universes(1))
    out.tick()
    assert parse_artdmx(listener.take(1)[0])["data"] == bytes(512)
    assert out.status()["dark"] == "Waiting for the first frame."
    out.frame(frame_of(1))
    out.tick()
    assert parse_artdmx(listener.take(1)[0])["data"] == frame_of(1)
    clock.t += STALE_SECONDS + 0.1                               # the Studio went away
    out.tick()
    assert parse_artdmx(listener.take(1)[0])["data"] == bytes(512)
    assert out.status()["dark"] == "No frames from the Studio."
    out.frame(frame_of(1))                                       # and came back
    out.tick()
    assert parse_artdmx(listener.take(1)[0])["data"] == frame_of(1)
    out.disconnect()


@pytest.mark.parametrize("kernel, reason", [
    (safety(lighting=False, state="DRY_RUN"), "Dry run: no real output."),
    (safety(lighting=False, state="EMERGENCY_STOP"), "Emergency stop is active."),
    (safety(lighting=True, state="DRY_RUN"), "Dry run: no real output."),
    (safety(lighting=False, state="FAULT"), "Safety state: FAULT."),
    (SimpleNamespace(), "The safety state could not be read."),
])
def test_safety_kernel_keeps_the_pixels_dark(listener, kernel, reason):
    out = out_to()
    out.set_safety_kernel(kernel)
    out.connect("artnet", universes(2))
    assert out.frame(frame_of(2))["blocked"] == reason
    out.tick()
    assert all(parse_artdmx(p)["data"] == bytes(512) for p in listener.take(2))
    assert out.status()["blocked"] == reason
    out.disconnect()


def test_safety_kernel_permit_lets_the_frame_through(listener):
    out = out_to()
    kernel = safety()
    out.set_safety_kernel(kernel)
    out.connect("sacn", universes(1))
    out.frame(frame_of(1))
    out.tick()
    assert parse_e131(listener.take(1)[0])["data"] == frame_of(1)
    kernel.outputs.lighting_enable = False                       # the permit is taken away mid-show
    out.tick()
    assert parse_e131(listener.take(1)[0])["data"] == bytes(512)
    out.disconnect()


def test_blackout_is_sent_at_once_and_holds_until_resume(listener):
    out = out_to()
    out.connect("artnet", universes(2))
    out.frame(frame_of(2))
    out.tick()
    listener.take(2)
    out.blackout()
    assert all(parse_artdmx(p)["data"] == bytes(512) for p in listener.take(2))     # without waiting for a tick
    assert out.frame(frame_of(2)) == {"blocked": "Blackout.", "held": True, "error": ""}
    out.tick()
    assert all(parse_artdmx(p)["data"] == bytes(512) for p in listener.take(2))     # new frames do not undo it
    out.resume()
    out.tick()
    assert b"".join(parse_artdmx(p)["data"] for p in listener.take(2)) == frame_of(2)
    out.disconnect()


def test_runtime_authority_reaches_the_pixel_output(listener):
    out = out_to()
    out.connect("artnet", universes(1))
    out.frame(frame_of(1))
    authority = RuntimeAuthority().register(pixel_output=out)
    asyncio.run(authority.emergency_stop())
    assert out.status()["blocked"] == "Emergency stop."
    out.tick()
    assert parse_artdmx(listener.drain()[-1])["data"] == bytes(512)
    out.resume()
    asyncio.run(authority.blackout())
    assert out.status()["blocked"] == "Blackout."
    out.disconnect()


def test_disconnect_sends_darkness_and_ends_the_sacn_stream(listener):
    out = out_to()
    out.connect("sacn", universes(1))
    out.frame(frame_of(1))
    out.tick()
    listener.take(1)
    out.disconnect()
    got = [parse_e131(p) for p in listener.drain()]
    assert len(got) == 6 and all(g["data"] == bytes(512) for g in got)
    assert [g["terminated"] for g in got] == [False] * 3 + [True] * 3
    assert out.status()["connected"] is False
    with pytest.raises(PixelOutputError):
        out.frame(frame_of(1))


@pytest.mark.parametrize("host", ["", "255.255.255.255", "192.168.1.255", "2.255.255.255", "239.255.0.1",
                                  "224.0.0.1", "0.0.0.0", "controller.local", "::1"])
def test_only_one_named_controller_per_universe(host):
    opened = []
    out = PixelOutput(start_thread=False, opener=lambda bind: opened.append(bind))
    with pytest.raises(PixelOutputError):
        out.connect("artnet", [{"universe": 1, "host": host}])
    assert opened == []                                          # refused before any socket exists


def test_the_socket_cannot_broadcast():
    sock = po._open_socket("")
    try:
        assert sock.getsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST) == 0
    finally:
        sock.close()


def test_connect_refusals():
    out = PixelOutput(start_thread=False, opener=lambda bind: pytest.fail("no socket for a refused request"))
    cases = [
        ("dmx", universes(1)),                                          # unknown protocol
        ("artnet", []),                                                 # nothing patched
        ("artnet", universes(po.MAX_UNIVERSES + 1)),                    # too many
        ("artnet", universes(1) + universes(1)),                        # the same universe to the same controller twice
        ("artnet", [{"universe": 40000, "host": "127.0.0.1"}]),         # beyond Art-Net's 32 768
        ("sacn", [{"universe": 1, "host": "127.0.0.1", "net_universe": 0}]),
    ]
    for protocol, plan in cases:
        with pytest.raises(PixelOutputError):
            out.connect(protocol, plan)
    assert out.status()["connected"] is False


def test_frame_must_fit_the_connected_universes(listener):
    out = out_to()
    out.connect("artnet", universes(2))
    with pytest.raises(PixelOutputError):
        out.frame(bytes(512))
    out.disconnect()


def test_sender_thread_holds_a_steady_rate_with_300_universes(listener):
    """300 universes (51 000 RGB pixels) at 40 rounds a second to 127.0.0.1, timed where the packets leave."""
    out = PixelOutput()
    n, stamps, real = 300, [], out.tick

    def tick():
        stamps.append(time.perf_counter())
        return real()

    out.tick = tick
    out.connect("artnet", universes(n), fps=40)
    data = frame_of(n)
    end = time.perf_counter() + 2.0
    while time.perf_counter() < end:                      # the Studio's part: a fresh frame 40 times a second
        out.frame(data)
        time.sleep(0.025)
    status = out.status()
    out.disconnect()
    stamps = stamps[4:]
    gaps = [(b - a) * 1000 for a, b in zip(stamps, stamps[1:])]
    rate = len(gaps) / (stamps[-1] - stamps[0])
    print(f"\npixel output: {n} universes, {rate:.2f} rounds/s, gap min {min(gaps):.1f} ms max {max(gaps):.1f} ms, "
          f"late rounds {status['late']}, {status['packets']} packets")
    assert 39 <= rate <= 41
    assert status["universes"] == n and status["error"] == "" and status["dark"] == ""
    got = listener.drain()                                # what the socket's buffer still holds
    assert got and all(parse_artdmx(p)["length"] == 512 for p in got[:50])


def test_the_output_closes_itself_when_the_studio_is_gone_for_good(listener):
    clock = Clock()
    out = PixelOutput(clock=clock)                       # the real sender thread
    out.connect("artnet", universes(1), fps=40)
    out.frame(frame_of(1))
    assert not out.idle_too_long()
    clock.t += IDLE_CLOSE_SECONDS + 1
    deadline = time.perf_counter() + 3
    while out.status()["connected"] and time.perf_counter() < deadline:
        time.sleep(0.02)
    assert out.status()["connected"] is False
    assert parse_artdmx(listener.drain()[-1])["data"] == bytes(512)       # the last thing sent was darkness


# ── USB-DMX cables ───────────────────────────────────────────────────────────
class FakeSerial:
    """A stand-in for an Enttec-Pro-style cable: remembers what is written, answers the "who are you" request."""

    def __init__(self):
        self.log, self.closed, self._reply = [], False, b""

    def reset_input_buffer(self):
        self._reply = b""

    def write(self, data):
        self.log.append(bytes(data))
        if data[1] == 3:
            self._reply = pro_message(3, b"\x04\x01\x09\x01\x28")

    def read(self, _n):
        out, self._reply = self._reply, b""
        if not out:
            time.sleep(0.01)
        return out

    def close(self):
        self.closed = True

    def dmx(self):
        """The DMX frames written so far (512 slots each, without the start code)."""
        frames = []
        for raw in list(self.log):
            label, data = parse_pro_message(raw)
            if label == 6:
                frames.append(data[1:])
        return frames


def wait_for(test, seconds=2.0):
    deadline = time.perf_counter() + seconds
    while time.perf_counter() < deadline:
        if test():
            return True
        time.sleep(0.01)
    return False


def test_a_universe_can_leave_on_a_usb_dmx_cable(listener):
    serials = {}
    out = out_to(cable_opener=lambda port: serials.setdefault(port, FakeSerial()))
    out.connect("artnet", [{"universe": 1, "port": "COM7", "type": "pro"}, {"universe": 2, "host": "127.0.0.1"}])
    data = frame_of(2)
    out.frame(data)
    assert out.tick() == 2
    assert wait_for(lambda: data[:512] in serials["COM7"].dmx())            # universe 1 on the DMX line
    got = parse_artdmx(listener.take(1)[0])
    assert got["universe"] == 1 and got["data"] == data[512:]               # universe 2 on the network, alone
    assert out.status()["cables"][0]["universe"] == 1 and out.status()["cables"][0]["port"] == "COM7"
    out.blackout()                                                          # the same gates as the network
    seen = len(serials["COM7"].dmx())
    assert wait_for(lambda: len(serials["COM7"].dmx()) > seen + 1 and serials["COM7"].dmx()[-1] == bytes(512))
    out.resume()
    out.tick()
    seen = len(serials["COM7"].dmx())
    assert wait_for(lambda: len(serials["COM7"].dmx()) > seen + 1 and serials["COM7"].dmx()[-1] == data[:512])
    out.disconnect()
    assert serials["COM7"].closed and serials["COM7"].dmx()[-1] == bytes(512)      # darkness, then the port is free


def test_usb_cable_stays_dark_without_the_lighting_permit(listener):
    serial = FakeSerial()
    out = out_to(cable_opener=lambda port: serial)
    out.set_safety_kernel(safety(lighting=False, state="EMERGENCY_STOP"))
    out.connect("sacn", [{"universe": 1, "port": "COM7", "type": "pro"}])
    out.frame(frame_of(1))
    out.tick()
    assert wait_for(lambda: len(serial.dmx()) >= 3)
    assert all(f == bytes(512) for f in serial.dmx())
    out.disconnect()


def test_usb_cable_refusals():
    opened = []

    def opener(port):
        if port == "COM9":
            raise UsbDmxError("COM9 is in use by another program.")
        opened.append(FakeSerial())
        return opened[-1]

    out = PixelOutput(start_thread=False, cable_opener=opener, opener=lambda bind: pytest.fail("no socket for a refused request"))
    with pytest.raises(PixelOutputError, match="At most 4"):
        out.connect("artnet", [{"universe": i + 1, "port": f"COM{i + 1}"} for i in range(MAX_USB_CABLES + 1)])
    with pytest.raises(PixelOutputError, match="two universes"):
        out.connect("artnet", [{"universe": 1, "port": "COM3"}, {"universe": 2, "port": "COM3"}])
    with pytest.raises(PixelOutputError, match="cable type"):
        out.connect("artnet", [{"universe": 1, "port": "COM3", "type": "laser"}])
    assert opened == []
    with pytest.raises(PixelOutputError, match="in use"):                    # the DMX output dialog holds this cable
        out.connect("artnet", [{"universe": 1, "port": "COM3", "type": "pro"}, {"universe": 2, "port": "COM9"}])
    assert len(opened) == 1 and opened[0].closed                            # the cable that did open is given back
    assert out.status()["connected"] is False
