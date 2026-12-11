"""USB-DMX: Show Studio lights straight from the computer to a cable (no Art-Net, no PLC)."""
import asyncio
import time
from types import SimpleNamespace

import pytest

from engine.runtime_authority import RuntimeAuthority
from engine.usb_lights import (MANUAL_SECONDS, SYNC_TIMEOUT, TEST_SECONDS, UsbLightPlayer, light_slots,
                               parse_layout, water_slots)
from protocols.artnet_driver import parse_artdmx
from protocols.net_dmx import NetDmxOutput
from protocols.sacn_driver import parse_sacn_packet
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


@pytest.mark.parametrize("layout", [[], ["X"], ["256"], ["0"], None, ["-1"], ["D", "V"], ["R", "S"]])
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


@pytest.mark.parametrize("kind", ["flame_jet", "laser_rgb_5w", "light_laser", "fog_machine", "pyro_shell_75",
                                  "sfx_cold_spark", "filter_sand_900", "plc_panel"])
def test_effects_and_plain_equipment_are_refused(rig, kind):
    for layout in (DRGB, ["V"]):
        with pytest.raises(UsbDmxError, match="not a light, pump, valve or nozzle"):
            rig.p.load_show("s", [light(kind=kind, layout=layout)], [])


@pytest.mark.parametrize("kind,layout", [("pump_inline_vfd_pump_18_5kw", DRGB), ("nozzle_straight_dn25", ["D"]),
                                         ("light_uw_rgb_18w", ["V"])])
def test_a_device_needs_the_channels_of_its_own_kind(rig, kind, layout):
    with pytest.raises(UsbDmxError, match="needs"):
        rig.p.load_show("s", [light(kind=kind, layout=layout)], [])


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


# ── water on DMX: pumps, valves, nozzles ─────────────────────────────────────

PUMP, VALVE, JET = "pump_dmx_submersible_2kw", "valve_solenoid_dn25_24v", "nozzle_straight_dn25"


def permit(pump=True, valve=True, state="RUNNING", lighting=True):
    return SimpleNamespace(outputs=SimpleNamespace(pump_enable=pump, valve_enable=valve,
                                                   lighting_enable=lighting, state=state))


def water(fid, kind, address, layout=("V",)):
    return light(fid, address, list(layout), kind=kind)


def water_clip(fid, value=50, kind="device_intensity"):
    return {"id": f"{fid}-w", "fixtureId": fid, "type": kind, "startTime": 0, "duration": 10, "value": value}


def test_water_slots():
    assert water_slots(parse_layout(["V"]), 0.5) == [128]
    assert water_slots(parse_layout(["S"]), 0.01) == [255]
    assert water_slots(parse_layout(["V", 200, "S"]), 1) == [255, 200, 255]
    assert water_slots(parse_layout(["V", 200]), 0) == [0, 0]            # off drops fixed values too
    assert water_slots(parse_layout(["V"]), float("nan")) == [0]


def test_water_follows_the_show_only_with_the_permit(rig):
    devices = [light("L1", 1), water("P1", PUMP, 10), water("V1", VALVE, 11, "S"), water("J1", JET, 12)]
    clips = [clip("L1"), water_clip("P1", 50, "pump_speed"), water_clip("V1", 100, "solenoid_open"), water_clip("J1", 40)]
    assert rig.p.load_show("s", devices, clips) == {"show_id": "s", "lights": 1, "water": 3, "clips": 4}
    rig.p.sync("s", 1, True)
    # No safety system at all: the lights run, every water channel stays 0.
    assert rig.frame()[0] == 255 and list(rig.frame()[9:12]) == [0, 0, 0]
    assert "no safety system" in rig.p.status()["water_blocked"]
    rig.p.set_safety_kernel(permit())
    assert list(rig.frame()[9:12]) == [128, 255, 102] and rig.p.status()["water_blocked"] == ""
    rig.p.set_safety_kernel(permit(pump=False))                    # low water level: pumps and nozzles off
    assert list(rig.frame()[9:12]) == [0, 255, 0] and rig.frame()[0] == 255
    assert "permit" in rig.p.status()["water_blocked"]
    rig.p.set_safety_kernel(permit(valve=False))
    assert list(rig.frame()[9:12]) == [128, 0, 0]
    rig.p.set_safety_kernel(SimpleNamespace(outputs=SimpleNamespace(lighting_enable=True, state="RUNNING")))
    assert list(rig.frame()[9:12]) == [0, 0, 0]                    # unreadable permit = off
    rig.p.set_safety_kernel(permit(pump="yes"))                    # only a real True counts
    assert rig.frame()[9] == 0


def test_water_stops_with_blackout_and_when_the_studio_stops_reporting(rig):
    rig.p.set_safety_kernel(permit())
    rig.p.load_show("s", [water("P1", PUMP, 10)], [water_clip("P1", 100, "pump_speed")])
    rig.p.sync("s", 1, True)
    assert rig.frame()[9] == 255
    rig.now.t += SYNC_TIMEOUT + 0.1
    assert rig.frame()[9] == 0
    rig.p.sync("s", 1, True)
    rig.p.emergency_stop()
    assert rig.frame()[9] == 0 and rig.p.sync("s", 1.2, True)["blocked"] == "Emergency stop."


def test_water_ignores_light_and_aim_clips_and_never_shares_a_light_address(rig):
    rig.p.set_safety_kernel(permit())
    rig.p.load_show("s", [water("J1", JET, 5)], [clip("J1"), water_clip("J1", 80, "motion_pan")])
    rig.p.sync("s", 1, True)
    assert rig.frame()[4] == 0
    with pytest.raises(UsbDmxError, match="overlaps"):
        rig.p.load_show("s", [light("L1", 1), water("P1", PUMP, 2)], [])


def test_a_colour_test_never_starts_water_and_a_named_water_test_needs_the_permit(rig):
    rig.p.load_show("s", [light("L1", 1), water("P1", PUMP, 10)], [])
    rig.p.set_safety_kernel(permit())
    rig.p.test(None, "#ffffff")
    assert rig.frame()[0] == 255 and rig.frame()[9] == 0
    rig.p.test(["P1"], "#ffffff", 0.3)
    assert rig.frame()[9] == 77 and rig.frame()[0] == 0
    rig.p.set_safety_kernel(permit(pump=False))
    assert rig.frame()[9] == 0                                     # permit lost during the test
    with pytest.raises(UsbDmxError, match="permit"):
        rig.p.test(["P1"], "#ffffff", 0.3)
    for bad in (0, 1.5, float("nan")):
        with pytest.raises(UsbDmxError, match="level"):
            rig.p.test(["L1"], "#ffffff", bad)


# ── channels by hand ─────────────────────────────────────────────────────────

def test_channels_by_hand_hold_then_return_to_the_show(rig):
    rig.p.load_show("s", [light("L1", 1)], [clip("L1")])
    rig.p.sync("s", 1, False)
    assert rig.p.set_channels(1, {2: 10, "3": 200}) == {"manual": 2}
    assert list(rig.frame()[:4]) == [255, 10, 200, 0]              # by hand wins over the show
    assert rig.p.frames() == {"universes": {"1": list(rig.frame())},
                              "manual": [{"universe": 1, "address": 2}, {"universe": 1, "address": 3}]}
    rig.p.set_channels(1, {2: None})
    assert list(rig.frame()[:4]) == [255, 255, 200, 0]
    rig.now.t += MANUAL_SECONDS
    rig.p.sync("s", 1, False)
    assert list(rig.frame()[:4]) == [255, 255, 0, 0] and rig.p.status()["manual"] == 0
    rig.p.set_channels(1, {3: 9})
    rig.p.blackout()
    rig.p.resume()
    assert rig.frame()[2] == 0                                     # a blackout forgets them


def test_channels_by_hand_are_checked(rig):
    rig.p.set_safety_kernel(permit(pump=False))
    rig.p.load_show("s", [light("L1", 1), water("P1", PUMP, 10)], [])
    with pytest.raises(UsbDmxError, match="No device is patched on channel 50"):
        rig.p.set_channels(1, {50: 255})
    rig.p.set_channels(1, {50: 255}, unpatched_ok=True)
    rig.p.set_channels(1, {51: 0})                                 # 0 is always allowed
    with pytest.raises(UsbDmxError, match="permit"):
        rig.p.set_channels(1, {10: 255}, unpatched_ok=True)
    with pytest.raises(UsbDmxError, match="no connected output"):
        rig.p.set_channels(2, {1: 255})
    for bad in ({0: 1}, {513: 1}, {1: 256}, {1: -1}, {"x": 1}):
        with pytest.raises(UsbDmxError, match="1 to 512"):
            rig.p.set_channels(1, bad)
    rig.p.set_safety_kernel(permit())
    rig.p.set_channels(1, {10: 99})
    assert rig.frame()[9] == 99
    rig.p.set_safety_kernel(permit(pump=False))                    # permit lost: the hand value goes too
    assert rig.frame()[9] == 0 and rig.frame()[49] == 255
    rig.p.clear_channels()
    assert not any(rig.frame())


# ── network outputs: Art-Net and sACN ────────────────────────────────────────

class FakeSocket:
    def __init__(self):
        self.sent, self.closed = [], False

    def sendto(self, data, target):
        self.sent.append((bytes(data), target))

    def close(self):
        self.closed = True


def test_artnet_output_sends_the_frame_then_darkness():
    sock = FakeSocket()
    out = NetDmxOutput("artnet", "192.168.1.50", 3, opener=lambda kind, bind: sock)
    out.set_frame(bytes([7, 8]) + bytes(510))
    out.start()
    time.sleep(0.12)
    assert out.ok and out.status()["frames_sent"] >= 2
    out.close()
    packets = [parse_artdmx(data) for data, _ in sock.sent]
    assert {target for _, target in sock.sent} == {("192.168.1.50", 6454)}
    assert packets[0]["universe"] == 3 and packets[0]["data"][:2] == bytes([7, 8]) and packets[0]["length"] == 512
    assert all(p["sequence"] != 0 for p in packets)
    assert not any(packets[-1]["data"]) and sock.closed


def test_sacn_output_uses_the_multicast_group_and_ends_the_stream():
    sock = FakeSocket()
    out = NetDmxOutput("sacn", "", 260, opener=lambda kind, bind: sock)
    out.set_frame(bytes([9]) + bytes(511))
    out._send(out._frame)
    out.close()
    first, last = sock.sent[0], sock.sent[-1]
    assert first[1] == ("239.255.1.4", 5568)
    assert parse_sacn_packet(first[0])["universe"] == 260 and parse_sacn_packet(first[0])["data"][0] == 9
    assert first[0][-526] == 0 and last[0][-526] == 0x40 and not any(parse_sacn_packet(last[0])["data"])
    assert NetDmxOutput("artnet", "", 0, opener=lambda kind, bind: sock)._target == ("255.255.255.255", 6454)


@pytest.mark.parametrize("kind,host,universe", [("artnet", "node.local", 0), ("artnet", "", 32768), ("sacn", "", 0),
                                               ("sacn", "999.1.1.1", 1), ("kinet", "", 1)])
def test_bad_network_outputs_are_refused(kind, host, universe):
    with pytest.raises(UsbDmxError):
        NetDmxOutput(kind, host, universe, opener=lambda kind, bind: FakeSocket())


def test_a_network_send_error_is_reported_and_clears_when_the_network_is_back():
    class Flaky(FakeSocket):
        down = True

        def sendto(self, data, target):
            if self.down:
                raise OSError("network is unreachable")
            super().sendto(data, target)

    sock = Flaky()
    out = NetDmxOutput("artnet", "10.0.0.9", 0, opener=lambda kind, bind: sock)
    out.start()
    time.sleep(0.08)
    assert not out.ok and "unreachable" in out.status()["error"]
    sock.down = False
    time.sleep(0.08)
    assert out.ok
    out.close()


def test_player_mixes_cables_and_network_universes():
    made = []

    def net(kind, host, wire, bind):
        made.append(SimpleNamespace(kind=kind, host=host, wire=wire, bind=bind))
        return FakeCable(f"{kind}:{host}:{wire}", kind)

    p = UsbLightPlayer(cable_factory=FakeCable, net_factory=net)
    status = p.connect([{"port": "COM7", "universe": 1}, {"type": "artnet", "host": "192.168.1.50", "universe": 2},
                        {"type": "sacn", "universe": 3, "bind": "192.168.1.10"},
                        {"type": "artnet", "universe": 4, "net_universe": 0, "host": "192.168.1.51"}])
    try:
        assert [c["universe"] for c in status["cables"]] == [1, 2, 3, 4]
        # Art-Net counts from 0 and sACN from 1, unless the user types the wire number.
        assert [(m.kind, m.host, m.wire, m.bind) for m in made] == [
            ("artnet", "192.168.1.50", 1, ""), ("sacn", "", 3, "192.168.1.10"), ("artnet", "192.168.1.51", 0, "")]
        p.load_show("s", [light("L1", 1, universe=2)], [clip()])
        p.sync("s", 1, True)
        time.sleep(0.15)
        assert p._cables[2].frame[:2] == b"\xff\xff" and not any(p._cables[1].frame)
    finally:
        p.disconnect()
    with pytest.raises(UsbDmxError, match="own universe"):
        p.connect([{"type": "artnet", "host": "192.168.1.50", "universe": 1},
                   {"type": "artnet", "host": "192.168.1.50", "universe": 2, "net_universe": 0}])
    with pytest.raises(UsbDmxError, match="At most 16"):
        p.connect([{"type": "sacn", "universe": n} for n in range(1, 18)])
    with pytest.raises(UsbDmxError, match="Unknown output"):
        p.connect([{"type": "kinet", "universe": 1}])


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
    assert client.get("/api/usb-dmx/frames").json() == {"universes": {}, "manual": []}
    hand = client.post("/api/usb-dmx/channels", json={"universe": 1, "values": {"5": 255}})
    assert hand.status_code == 400 and "no connected output" in hand.json()["detail"]
    assert client.post("/api/usb-dmx/channels/clear").json()["manual"] == 0
    bad_host = client.post("/api/usb-dmx/connect", json={"cables": [{"type": "artnet", "host": "node"}]})
    assert bad_host.status_code == 400 and "IP address" in bad_host.json()["detail"]
