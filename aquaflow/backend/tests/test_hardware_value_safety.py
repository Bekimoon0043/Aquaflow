"""
Values on their way to hardware: NaN/inf, out-of-range integers, malformed tag
writes, atomic S7 bit writes, honest PLC connection state, E-stop coverage of the
VFD, and the safety kernel's fault history.

Every test here runs offline against in-process fakes (FakeS7Server, stub
drivers); none touches real equipment.
"""
import asyncio
import math
import types

import pytest

import safety.safety_kernel as safety_kernel
from engine.simulators.fake_s7_server import FakeS7Server
from engine.protocol_bus import ProtocolBus
from engine.runtime_authority import RuntimeAuthority
from engine.siemens.s7_client import checked_real, encode_s7_int
from plc.plc_engine import (
    PLCConnection, PLCDriver, PLCManager, PLCTag, PLCType, PLCWriteRefused,
    SiemensS7Driver, TagType, validate_tag_write,
)
from safety.numeric import fail_safe_fraction
from safety.safety_kernel import FaultCode, SafetyKernel

NAN, INF = float("nan"), float("inf")


# ── the NaN clamp trap ───────────────────────────────────────────────────────
def test_python_clamp_trap_is_real():
    # The bug this module exists for: the "obvious" clamp yields FULL output.
    assert max(0.0, min(1.0, NAN)) == 1.0


@pytest.mark.parametrize("value,expected", [
    (0.5, 0.5), (-1, 0.0), (7, 1.0), ("0.25", 0.25),
    (NAN, 0.0), (INF, 0.0), (-INF, 0.0), (None, 0.0), ("x", 0.0),
])
def test_fail_safe_fraction(value, expected):
    assert fail_safe_fraction(value) == expected


def test_protocol_bus_gate_turns_nan_into_off():
    bus = ProtocolBus()
    assert bus._safety_gate("p1", "pump", NAN) == 0.0
    assert bus._safety_gate("p1", "pump", INF) == 0.0
    assert bus._safety_gate("p1", "pump", 0.4) == pytest.approx(0.4)


def test_nan_ceiling_closes_instead_of_opening():
    bus = ProtocolBus()
    bus.set_fixture_limit("p1", NAN)
    bus.set_global_intensity_cap(0.8)
    assert bus._safety_gate("p1", "pump", 1.0) == 0.0
    bus.set_global_intensity_cap(NAN)
    assert bus._safety_gate("p2", "pump", 1.0) == 0.0


def test_vfd_refuses_nan_speed(tmp_path):
    from engine.field_io import FieldIOManager
    from engine.field_points import FieldPointStore
    from engine.vfd_command import VFDCommander
    from tests.test_safety_field_io import _armed_kernel

    async def run():
        server = FakeS7Server()
        await server.start()
        store = FieldPointStore(tmp_path / "fp.json")
        src = "s7:127.0.0.1"
        store.upsert(id="cmd_pump_speed", source=src, address="DB1.DBW12",
                     kind="AO", raw_min=0, raw_max=27648)
        mgr = FieldIOManager(store, scan_rate_s=0.05)
        mgr._client_for(src).port = server.port
        cmd = VFDCommander(mgr, _armed_kernel())
        result = await cmd.set_speed(NAN)
        writes = server.writes
        await mgr.stop()
        await server.stop()
        return result, writes

    result, writes = asyncio.run(run())
    assert result["ok"] is False and "finite" in result["refused"]
    assert writes == 0


# ── S7 value encoding ────────────────────────────────────────────────────────
@pytest.mark.parametrize("kind,value,raw", [
    ("W", 12345, b"\x30\x39"), ("W", -1, b"\xff\xff"), ("W", 65535, b"\xff\xff"),
    ("B", 255, b"\xff"), ("B", -128, b"\x80"), ("D", 70000, b"\x00\x01\x11\x70"),
    ("W", 42.0, b"\x00\x2a"), ("W", True, b"\x00\x01"),
])
def test_encode_s7_int_accepts_in_range(kind, value, raw):
    assert encode_s7_int(kind, value) == raw


@pytest.mark.parametrize("kind,value", [
    ("W", 70000),      # used to be stored as 4464
    ("W", -40000), ("B", 256), ("B", -129), ("D", 2 ** 32), ("W", 12.7), ("W", NAN),
])
def test_encode_s7_int_refuses_wraparound(kind, value):
    with pytest.raises(ValueError):
        encode_s7_int(kind, value)


def test_checked_real():
    assert checked_real("1.5") == 1.5
    for bad in (NAN, INF):
        with pytest.raises(ValueError):
            checked_real(bad)


# ── tag write validation ─────────────────────────────────────────────────────
def _tag(**kw):
    base = {"id": "t", "name": "t", "address": "DB1.DBW12", "tag_type": "int"}
    base.update(kw)
    base.setdefault("name", base["id"])
    return base


@pytest.mark.parametrize("tag,value,expected", [
    (_tag(tag_type="bool"), "on", True),
    (_tag(tag_type="bool"), 0, False),
    (_tag(), "42", 42),
    (_tag(min_value=0, max_value=27648), 27648, 27648),
    (_tag(min_value=10, max_value=100), 0, 0),            # stop always allowed
    (_tag(tag_type="real"), "2.5", 2.5),
    (_tag(scale_factor=0.1), 50.5, 50.5),                  # scaled: engineering value
    (_tag(tag_type=TagType.INT), 3, 3),                    # enum-typed tag dicts
])
def test_validate_tag_write_accepts(tag, value, expected):
    assert validate_tag_write(tag, value) == expected


@pytest.mark.parametrize("tag,value", [
    (_tag(tag_type="bool"), 2),
    (_tag(tag_type="bool"), "maybe"),
    (_tag(), "abc"),
    (_tag(), NAN),
    (_tag(), 12.7),                                        # raw integer tag
    (_tag(min_value=0, max_value=27648), 30000),
    (_tag(tag_type="real", min_value=0, max_value=1), 1.5),
])
def test_validate_tag_write_refuses(tag, value):
    with pytest.raises(PLCWriteRefused) as e:
        validate_tag_write(tag, value)
    assert e.value.status == 400


class _StubDriver(PLCDriver):
    def __init__(self, config):
        super().__init__(config)
        self._connected = True
        self.writes = []
        self.connects = 0
        self.disconnects = 0

    async def connect(self):
        self.connects += 1
        self._connected = True
        return True

    async def disconnect(self):
        self.disconnects += 1

    async def write_tag(self, tag, value):
        self.writes.append((tag.id, value))
        return True

    async def read_all_tags(self, tags):
        return {t.id: 7 for t in tags}


def _manager(tags):
    mgr = PLCManager()
    cfg = PLCConnection(id="p", name="p", plc_type=PLCType.MODBUS_TCP, ip="127.0.0.1",
                        tags=tags, scan_rate_ms=10)
    drv = _StubDriver(cfg)
    mgr._connections["p"] = cfg
    mgr._drivers["p"] = drv
    return mgr, cfg, drv


def _permit(monkeypatch, granted):
    stub = types.SimpleNamespace(get_status=lambda: {"permit": granted, "pump_enable": granted})
    monkeypatch.setattr(safety_kernel, "get_safety_kernel", lambda: stub)


def test_out_of_range_write_never_reaches_driver(monkeypatch):
    _permit(monkeypatch, True)
    mgr, _, drv = _manager([_tag(id="spd", min_value=0, max_value=1000)])
    with pytest.raises(PLCWriteRefused):
        asyncio.run(mgr.write_tag("p", "spd", 5000))
    assert drv.writes == []


def test_write_device_output_is_gated(monkeypatch):
    """It used to call driver.write_tag directly — no permit, no read-only check."""
    _permit(monkeypatch, False)
    mgr, _, drv = _manager([
        _tag(id="spd", mapped_device="pump1", mapped_param="speed"),
        _tag(id="fb", access="read", mapped_device="pump1", mapped_param="speed"),
    ])
    result = asyncio.run(mgr.write_device_output("p", "pump1", "speed", 500))
    assert drv.writes == []
    assert all(str(v).startswith("refused") for v in result.values())
    result = asyncio.run(mgr.write_device_output("p", "pump1", "speed", 0))
    assert drv.writes == [("spd", 0)]          # stop passes; read-only tag still refused
    assert str(result["fb"]).startswith("refused")


def test_poll_loop_reports_link_loss_and_reconnects():
    mgr, cfg, drv = _manager([_tag(id="lvl")])
    cfg.connected = True
    mgr._running = True

    async def run():
        task = asyncio.create_task(mgr._poll_loop("p"))
        await asyncio.sleep(0.05)
        assert mgr.get_tag_value("p", "lvl") == 7
        drv._connected = False                 # the link drops
        await asyncio.sleep(0.02)
        assert cfg.connected is False
        assert mgr.get_tag_value("p", "lvl") is None   # no stale value served as live
        await asyncio.sleep(1.2)               # first reconnect after 1 s backoff
        mgr._running = False
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)

    asyncio.run(run())
    assert drv.connects >= 1 and cfg.connected is True


def test_re_adding_a_plc_releases_the_old_driver():
    mgr, cfg, drv = _manager([])
    mgr._poll_tasks["p"] = types.SimpleNamespace(cancel=lambda: None)
    asyncio.run(mgr.remove_plc("p"))
    assert "p" not in mgr._drivers and "p" not in mgr._poll_tasks
    assert drv.disconnects == 1


# ── S7 driver against the fake PLC ───────────────────────────────────────────
def test_snap7_bit_write_is_atomic_and_preserves_neighbours():
    async def run():
        server = FakeS7Server()
        await server.start()
        server.dbs[1] = bytearray(16)
        server.dbs[1][8] = 0b1010_0000
        drv = SiemensS7Driver(PLCConnection(id="s", name="s", plc_type=PLCType.SIEMENS_S7,
                                            ip="127.0.0.1", port=server.port))
        try:
            assert await drv.connect()
            reads_before = server.reads
            assert await drv.write_tag(PLCTag(id="b", name="b", address="DB1.DBX8.0",
                                              tag_type=TagType.BOOL), True)
            return server.dbs[1][8], server.reads - reads_before
        finally:
            await drv.disconnect()
            await server.stop()

    byte, extra_reads = asyncio.run(run())
    assert byte == 0b1010_0001
    assert extra_reads == 0          # no read-modify-write round trip


@pytest.mark.parametrize("use_snap7", [True, False])
def test_s7_driver_refuses_wraparound_and_bad_addresses(use_snap7):
    async def run():
        server = FakeS7Server()
        await server.start()
        server.set_word(1, 4, 1111)
        drv = SiemensS7Driver(PLCConnection(id="s", name="s", plc_type=PLCType.SIEMENS_S7,
                                            ip="127.0.0.1", port=server.port))
        drv._has_snap7 = use_snap7
        try:
            assert await drv.connect()
            wrapped = await drv.write_tag(PLCTag(id="w", name="w", address="DB1.DBW4",
                                                 tag_type=TagType.INT), 70000)
            bad = await drv.write_tag(PLCTag(id="x", name="x", address="DB1.DBX4",
                                             tag_type=TagType.BOOL), True)
            return wrapped, bad, server.get_word(1, 4), drv.is_connected
        finally:
            await drv.disconnect()
            await server.stop()

    wrapped, bad, stored, connected = asyncio.run(run())
    assert wrapped is False and bad is False
    assert stored == 1111                    # the PLC word was not touched
    assert connected is True                 # a refused value is not a link fault


def test_signed_int_reads_agree_between_transports():
    async def run(use_snap7):
        server = FakeS7Server()
        await server.start()
        server.set_word(1, 4, 0xFFFE)
        drv = SiemensS7Driver(PLCConnection(id="s", name="s", plc_type=PLCType.SIEMENS_S7,
                                            ip="127.0.0.1", port=server.port))
        drv._has_snap7 = use_snap7
        try:
            await drv.connect()
            as_int = await drv.read_tag(PLCTag(id="i", name="i", address="DB1.DBW4",
                                               tag_type=TagType.INT))
            as_word = await drv.read_tag(PLCTag(id="w", name="w", address="DB1.DBW4",
                                                tag_type=TagType.WORD))
            return as_int, as_word
        finally:
            await drv.disconnect()
            await server.stop()

    assert asyncio.run(run(True)) == asyncio.run(run(False)) == (-2, 65534)


# ── E-stop + safety kernel ───────────────────────────────────────────────────
def test_estop_stops_the_vfd_inside_the_trip():
    calls = []

    class _Vfd:
        async def stop(self, *, user="operator"):
            calls.append(user)
            return {"ok": True}

    authority = RuntimeAuthority().register(vfd=_Vfd())
    trip = asyncio.run(authority.emergency_stop(source="test"))
    assert trip["results"]["vfd"] == "ok"
    assert calls == ["estop:test"]
    assert authority.get_status()["registered"]["vfd"] is True


def test_fault_history_survives_reset_and_log_is_bounded():
    k = SafetyKernel()
    for i in range(k.FAULT_LOG_CAP + 50):
        k._add_fault(FaultCode.SENSOR_FAULT, f"f{i}")
    assert len(k.fault_log) == k.FAULT_LOG_CAP
    k._add_fault(FaultCode.ESTOP_OPEN, "estop", latched=True)
    assert k.reset_faults() is True
    assert k.fault_log == []                         # active window cleared …
    recent = k.get_status()["recent_faults"]
    assert recent[-1]["message"] == "estop"          # … the audit trail is not
    assert len(recent) == 20
    assert len(k.fault_history) <= k.FAULT_HISTORY_CAP
