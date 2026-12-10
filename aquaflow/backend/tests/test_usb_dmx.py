"""USB-DMX: Show Studio lights straight from the computer to a cable (no Art-Net, no PLC)."""
import asyncio
import time
from types import SimpleNamespace

import pytest

from engine.runtime_authority import RuntimeAuthority
from engine.usb_lights import SYNC_TIMEOUT, TEST_SECONDS, UsbLightPlayer, light_slots, parse_layout
from protocols import usb_dmx
from protocols.usb_dmx import UsbDmxCable, UsbDmxError, parse_pro_message, pro_dmx_message, pro_message

DRGB = ["D", "R", "G", "B"]


class FakeSerial:
    """Records everything in order. `pro` answers the widget-parameters request."""

    def __init__(self, pro=False, fail_after=None):
        self.pro, self.fail_after = pro, fail_after
        self.log, self.closed, self._reply = [], False, b""

    def reset_input_buffer(self):
        self._reply = b""

    def write(self, data):
        if self.fail_after is not None and len(self.log) >= self.fail_after:
            raise OSError("device removed")
        self.log.append(bytes(data))
        if self.pro and data[1] == 3:
            self._reply = b"\x00" + pro_message(3, b"\x04\x01\x09\x01\x28")   # leading noise byte

    def read(self, _n):
        out, self._reply = self._reply, b""
        if not out:
            time.sleep(0.01)
        return out

    def __setattr__(self, key, value):
        if key == "break_condition":
            self.log.append(("break", value))
        object.__setattr__(self, key, value)

    def close(self):
        self.closed = True


class FakeCable:
    def __init__(self, port, kind="auto"):
        self.port, self.kind, self.frame, self.closed = port, kind, None, False

    def start(self):
        pass

    def set_frame(self, frame):
        self.frame = frame

    def close(self):
        self.closed = True

    def status(self):
        return {"port": self.port, "type": self.kind, "ok": True, "error": "", "frames_sent": 0}


def light(fid="L1", address=1, layout=DRGB, universe=1, kind="light_uw_rgb_18w"):
    return {"id": fid, "type": kind, "universe": universe, "address": address, "layout": layout}


def clip(fid="L1", start=0, duration=10, value=100, color="#ff0000", **extra):
    """Exactly the clip shape compileStudio() produces."""
    return {"id": f"{fid}-{start}", "fixtureId": fid, "type": "lighting_master", "startTime": start,
            "duration": duration, "value": value, "color": color, **extra}


@pytest.fixture
def rig():
    now = SimpleNamespace(t=100.0)
    p = UsbLightPlayer(cable_factory=FakeCable, clock=lambda: now.t)
    # No background thread: the tests ask for frames at exact times.
    p._cables = {1: FakeCable("COM7")}
    return SimpleNamespace(p=p, now=now, frame=lambda: p.build_frames()[1])


# ── wire format ──────────────────────────────────────────────────────────────

def test_pro_message_matches_the_enttec_format():
    msg = pro_dmx_message(bytes([255, 1]) + bytes(510))
    assert msg[:7] == bytes([0x7E, 6, 0x01, 0x02, 0, 255, 1])     # 513 = 0x0201, start code 0
    assert msg[-1] == 0xE7 and len(msg) == 518
    assert parse_pro_message(msg)[0] == 6
    assert parse_pro_message(msg[:-1]) is None


def test_auto_detects_a_pro_box_and_sends_framed_messages():
    ser = FakeSerial(pro=True)
    cable = UsbDmxCable("COM7", opener=lambda _p: ser)
    assert cable.kind == "pro"
    cable.set_frame(bytes([9]) * 512)
    cable.start()
    time.sleep(0.12)
    cable.close()
    assert pro_dmx_message(bytes([9]) * 512) in ser.log
    assert ser.log[-1] == pro_dmx_message(bytes(512)) and ser.closed     # leaves the lights dark


def test_open_cable_sends_break_then_start_code_and_respects_the_wire_time(monkeypatch):
    monkeypatch.setattr(usb_dmx, "list_ports", lambda: [{"port": "COM7", "likely_dmx": True}])
    ser = FakeSerial()
    cable = UsbDmxCable("COM7", opener=lambda _p: ser)
    assert cable.kind == "open" and ser.rts is False
    ser.log.clear()
    begin = time.perf_counter()
    ready = cable._send(bytes([7]) * 512)
    assert ser.log == [("break", True), ("break", False), b"\x00" + bytes([7]) * 512]
    assert ready - begin >= usb_dmx.WIRE_SECONDS
    cable.close()


def test_unknown_serial_device_is_not_driven(monkeypatch):
    monkeypatch.setattr(usb_dmx, "list_ports", lambda: [{"port": "COM3", "likely_dmx": False}])
    ser = FakeSerial()
    with pytest.raises(UsbDmxError, match="does not look like"):
        UsbDmxCable("COM3", opener=lambda _p: ser)
    assert ser.closed


def test_unplugged_cable_is_reported():
    ser = FakeSerial(fail_after=5)
    cable = UsbDmxCable("COM7", "open", opener=lambda _p: ser)
    cable.start()
    time.sleep(0.2)
    assert not cable.ok and "device removed" in cable.status()["error"]
    cable.close()
    assert ser.closed


# ── channel layouts ──────────────────────────────────────────────────────────

@pytest.mark.parametrize("layout,level,rgb,expected", [
    (["R", "G", "B"], 0.5, (1, 0, 0), [128, 0, 0]),                  # no dimmer: colour is scaled
    (DRGB, 0.5, (1, 0, 0), [128, 255, 0, 0]),                        # dimmer: colour is not dimmed twice
    (["R", "G", "B", "D"], 1, (0, 1, 0), [0, 255, 0, 255]),
    (["R", "G", "B", "W"], 1, (1, 1, 1), [0, 0, 0, 255]),            # white uses the white LED
    (["R", "G", "B", "W"], 1, (1, 0, 0), [255, 0, 0, 0]),
    (["D"], 0.5, (0, 0, 1), [128]),
    (["D", "R", "G", "B", 0, 200], 1, (1, 0, 0), [255, 255, 0, 0, 0, 200]),
    (["D", "R", "G", "B", 200], 0, (1, 0, 0), [0, 0, 0, 0, 0]),      # dark drops fixed values too
    (DRGB, float("nan"), (1, 0, 0), [0, 0, 0, 0]),
])
def test_light_slots(layout, level, rgb, expected):
    assert light_slots(parse_layout(layout), level, rgb) == expected


@pytest.mark.parametrize("layout", [[], ["X"], ["256"], ["0"], None, ["-1"]])
def test_bad_layouts_are_refused(layout):
    with pytest.raises(UsbDmxError):
        parse_layout(layout)


# ── the show ─────────────────────────────────────────────────────────────────

def test_studio_clips_reach_the_dmx_channels(rig):
    rig.p.load_show("s", [light(), light("L2", 5, ["R", "G", "B"])],
                    [clip(), clip("L2", 2, 4, 50, "#00ff00"), clip("not-patched")])
    rig.p.sync("s", 1.0, True)
    assert list(rig.frame()[:8]) == [255, 255, 0, 0, 0, 0, 0, 0]
    rig.now.t += 1.5                                                  # runs on between reports
    assert list(rig.frame()[:8]) == [255, 255, 0, 0, 0, 128, 0, 0]
    assert len(rig.frame()) == 512


def test_fades_and_end_of_show(rig):
    rig.p.load_show("s", [light()], [clip(duration=4, fadeIn=2)])
    rig.p.sync("s", 1.0, False)
    assert rig.frame()[0] == 128                                      # paused: holds the look
    rig.now.t += 1
    assert rig.frame()[0] == 128
    rig.p.sync("s", 4.0, False)
    assert not any(rig.frame())


def test_small_clock_differences_do_not_make_the_show_jump(rig):
    rig.p.load_show("s", [light()], [clip()])
    rig.p.sync("s", 1.0, True)
    rig.now.t += 0.25
    rig.p.sync("s", 1.23, True)
    assert rig.p._now_position(rig.now.t) == pytest.approx(1.25)
    rig.p.sync("s", 5.0, True)
    assert rig.p._now_position(rig.now.t) == pytest.approx(5.0)


def test_lights_go_dark_when_the_studio_stops_reporting(rig):
    rig.p.load_show("s", [light()], [clip(duration=100)])
    assert not any(rig.frame())                                       # nothing before the first report
    rig.p.sync("s", 1.0, True)
    rig.now.t += SYNC_TIMEOUT - 0.1
    assert any(rig.frame())
    rig.now.t += 0.2
    assert not any(rig.frame())


def test_sync_says_when_the_show_must_be_sent_again(rig):
    assert rig.p.sync("s", 0, False)["current"] is False
    rig.p.load_show("s", [light()], [clip()])
    assert rig.p.sync("s", 0, False)["current"] is True
    assert rig.p.sync("edited", 0, False)["current"] is False


def test_same_address_follows_but_partial_overlap_is_refused(rig):
    rig.p.load_show("s", [light("L1"), light("L2")], [clip("L1", value=20), clip("L2", value=100)])
    rig.p.sync("s", 1, False)
    assert rig.frame()[0] == 255
    with pytest.raises(UsbDmxError, match="overlaps"):
        rig.p.load_show("s", [light("L1", 1), light("L2", 3)], [])
    with pytest.raises(UsbDmxError, match="does not fit"):
        rig.p.load_show("s", [light("L1", 510)], [])


@pytest.mark.parametrize("kind", ["pump_inline_vfd_pump_18_5kw", "valve_solenoid_dn25_24v", "flame_jet",
                                  "laser_rgb_5w", "light_laser", "fog_machine", "nozzle_straight_dn25"])
def test_only_lights_are_accepted(rig, kind):
    with pytest.raises(UsbDmxError, match="not a light"):
        rig.p.load_show("s", [light(kind=kind)], [])


def test_test_look_lights_one_lamp_and_ends_by_itself(rig):
    rig.p.load_show("s", [light("L1"), light("L2", 5)], [])
    rig.p.test(["L2"], "#0000ff")
    assert list(rig.frame()[:8]) == [0, 0, 0, 0, 255, 0, 0, 255]
    rig.now.t += TEST_SECONDS
    assert not any(rig.frame())


# ── safety ───────────────────────────────────────────────────────────────────

def test_blackout_holds_against_the_heartbeat_until_resume(rig):
    rig.p.load_show("s", [light()], [clip()])
    rig.p.sync("s", 1, True)
    rig.p.blackout()
    assert not any(rig.p._cables[1].frame)
    assert rig.p.sync("s", 1.2, True)["blocked"] == "Blackout."
    assert not any(rig.frame())
    rig.p.resume()
    assert any(rig.frame())


@pytest.mark.parametrize("state,enable", [("EMERGENCY_STOP", False), ("BOOT", False), ("DRY_RUN", True)])
def test_safety_kernel_keeps_the_lights_dark(rig, state, enable):
    rig.p.load_show("s", [light()], [clip()])
    rig.p.set_safety_kernel(SimpleNamespace(outputs=SimpleNamespace(lighting_enable=enable, state=state)))
    assert rig.p.sync("s", 1, True)["blocked"]
    assert not any(rig.frame())
    rig.p.set_safety_kernel(SimpleNamespace())                        # unreadable state
    assert not any(rig.frame())


def test_runtime_authority_stops_the_usb_lights(rig):
    authority = RuntimeAuthority().register(usb_lights=rig.p)
    assert asyncio.run(authority.blackout())["results"]["usb_lights"] == "ok"
    assert rig.p.status()["blocked"] == "Blackout."
    rig.p.resume()
    assert asyncio.run(authority.emergency_stop())["results"]["usb_lights"] == "ok"
    assert rig.p.status()["blocked"] == "Emergency stop."


# ── connecting ───────────────────────────────────────────────────────────────

def test_connect_runs_the_show_and_disconnect_closes_the_cable():
    made = []
    p = UsbLightPlayer(cable_factory=lambda port, kind: made.append(FakeCable(port, kind)) or made[-1])
    assert p.connect([{"port": "COM7", "universe": 1}])["connected"]
    try:
        p.load_show("s", [light()], [clip()])
        p.sync("s", 1, True)
        time.sleep(0.15)
        assert made[0].frame[:2] == b"\xff\xff"
    finally:
        p.disconnect()
    assert made[0].closed and not p.status()["connected"]


def test_failed_second_cable_releases_the_first():
    made = []

    def factory(port, kind):
        if port == "COM8":
            raise UsbDmxError("COM8 is in use by another program.")
        made.append(FakeCable(port, kind))
        return made[-1]

    p = UsbLightPlayer(cable_factory=factory)
    with pytest.raises(UsbDmxError, match="COM8"):
        p.connect([{"port": "COM7", "universe": 1}, {"port": "COM8", "universe": 2}])
    assert made[0].closed and not p.status()["connected"]
    with pytest.raises(UsbDmxError, match="At most 4"):
        p.connect([{"port": f"COM{n}", "universe": n} for n in range(11, 16)])
    with pytest.raises(UsbDmxError, match="own port"):
        p.connect([{"port": "COM7", "universe": 1}, {"port": "COM7", "universe": 2}])


def test_api_routes_are_mounted():
    from fastapi.testclient import TestClient
    import main
    client = TestClient(main.app, base_url="http://127.0.0.1")        # no lifespan: no real output
    assert isinstance(client.get("/api/usb-dmx/ports").json()["ports"], list)
    assert client.get("/api/usb-dmx/status").json()["connected"] is False
    bad = client.post("/api/usb-dmx/connect", json={"cables": []})
    assert bad.status_code == 400 and "cable" in bad.json()["detail"]
    missing = client.post("/api/usb-dmx/connect", json={"cables": [{"port": "COM250"}]})
    assert missing.status_code == 400 and "COM250" in missing.json()["detail"]
