"""
AquaFlow PLC Integration Engine
Supports:
- Siemens S7 (S7-300/400/1200/1500) via snap7 or raw S7comm
- Allen Bradley CompactLogix/MicroLogix via EtherNet/IP (pycomm3)
- OPC UA client (opcua/asyncua)
- Modbus TCP with register mapping
- Generic tag-based abstraction layer
"""
import asyncio
import math
import struct
import logging
import time
from dataclasses import dataclass, field, fields
from typing import Optional, Any
from enum import Enum

logger = logging.getLogger(__name__)


class PLCType(str, Enum):
    SIEMENS_S7   = "siemens_s7"
    ALLEN_BRADLEY = "allen_bradley"
    MODBUS_TCP   = "modbus_tcp"
    OPC_UA       = "opc_ua"
    MITSUBISHI   = "mitsubishi"
    DELTA        = "delta"
    OMRON        = "omron"
    BECKHOFF     = "beckhoff"


# ── AF-IO-006 — honest PLC support tiers (mirrors AF-HUB-014 / protocol_bus) ─────
# The old _create_driver silently substituted a Modbus TCP driver for anything it
# didn't recognise — so "Beckhoff TwinCAT" opened a Modbus connection to port 4840
# and reported whatever that produced. Nothing may claim support it does not have.
PLC_SUPPORT = {
    "siemens_s7": "REAL",         # python-snap7 (bundled, pure Python since 3.x) preferred
                                  #   + validated raw S7comm fallback (AF-IO-005)
    "modbus_tcp": "REAL",         # engine/modbus_client.py (AF-IO-001)
    "opc_ua":     "REAL",         # OPCUADriver on asyncua (bundled); typed read/write
                                  #   proven against an asyncua server in tests
    "delta":      "GATED",        # many units speak Modbus TCP — connect those
    "mitsubishi": "GATED",        #   EXPLICITLY as modbus_tcp; the family-specific
    "omron":      "GATED",        #   protocols (MC, FINS) are not implemented
    "allen_bradley": "REAL",      # AllenBradleyDriver on pycomm3 (bundled): EtherNet/IP
                                  #   + CIP Read/Write Tag; connect/identity/reads proven
                                  #   against the cpppo Logix simulator, writes unit-tested
    "beckhoff":   "UNSUPPORTED",     # was the silent Modbus-on-port-4840 case
}
REAL_PLC_TYPES = [t for t, tier in PLC_SUPPORT.items() if tier == "REAL"]

PLC_TIER_MEANING = {
    "REAL": "implemented + tested driver (field verification gated by commissioning)",
    "GATED": "code exists or a workaround exists, but it is explicitly disabled — "
             "not selectable",
    "UNSUPPORTED": "not implemented",
}


class TagType(str, Enum):
    BOOL   = "bool"
    INT    = "int"
    DINT   = "dint"
    REAL   = "real"
    WORD   = "word"
    DWORD  = "dword"
    STRING = "string"


@dataclass
class PLCTag:
    """A single PLC memory location mapped to a fountain device parameter"""
    id: str
    name: str
    address: str          # e.g. "DB1.DBW0", "%MW100", "N7:0"
    tag_type: TagType
    description: str = ""
    unit: str = ""
    min_value: float = 0.0
    max_value: float = 100.0
    scale_factor: float = 1.0
    offset: float = 0.0
    mapped_device: str = ""     # device ID in AquaFlow
    mapped_param: str = ""      # parameter name
    current_value: Any = None
    last_updated: float = 0.0
    # Profile tags (plc/s7_profiles.py) carry these. access: "read" = read-only
    # (never written), "write" / "readwrite" = writable. profile_id = source profile.
    access: str = "readwrite"
    profile_id: str = ""

    @classmethod
    def from_dict(cls, data: dict) -> "PLCTag":
        """Build from a stored tag dict, ignoring keys PLCTag doesn't know (UI or
        profile extras) so one unexpected key can't break polling or writes."""
        known = {f.name for f in fields(cls)}
        return cls(**{k: v for k, v in data.items() if k in known})

    @property
    def read_only(self) -> bool:
        return is_read_only_access(self.access)


READ_ONLY_ACCESS = {"read", "readonly", "read_only", "ro"}


def is_read_only_access(access: Any) -> bool:
    return str(access or "").strip().lower() in READ_ONLY_ACCESS


def is_stop_value(value: Any) -> bool:
    """0 / False / "0" / "false" / "off" — the fail-safe direction, never gated."""
    if isinstance(value, bool):
        return value is False
    if isinstance(value, (int, float)):
        return value == 0
    if isinstance(value, str):
        return value.strip().lower() in {"0", "0.0", "false", "off"}
    return False


class PLCWriteRefused(Exception):
    """A tag write refused by the gate. status: 400 (read-only tag) or 403 (safety)."""

    def __init__(self, status: int, reason: str):
        super().__init__(reason)
        self.status = status
        self.reason = reason


_BOOL_WORDS = {"1": True, "true": True, "on": True, "0": False, "false": False, "off": False}
_INTEGER_TAG_TYPES = {"int", "dint", "word", "dword"}


def validate_tag_write(tag_dict: dict, value: Any) -> Any:
    """Check and coerce a value about to be written to a PLC tag.

    Returns the coerced value or raises PLCWriteRefused(400). Rules:
      * BOOL takes True/False, 0/1 or "true"/"false"/"on"/"off".
      * Numeric tags take a finite number; integer tags take integral numbers only
        (the old path silently truncated 12.7 to 12, and the transport wrapped
        out-of-range values modulo 2^16).
      * When the stored tag declares BOTH ``min_value`` and ``max_value`` (raw
        units, as the PLC panel presents them) the value must lie inside them.
        Tags without explicit limits are not range-checked here (the transport
        still refuses values that do not fit the data type).
      * A stop value (0 / False) is never refused for being out of range: stopping
        must always be possible.
    """
    raw_type = tag_dict.get("tag_type", "")
    tag_type = str(getattr(raw_type, "value", raw_type)).lower()
    name = f"tag '{tag_dict.get('id')}' ({tag_dict.get('address')})"
    if tag_type == "bool":
        if isinstance(value, bool):
            return value
        if isinstance(value, (int, float)) and value in (0, 1):
            return bool(value)
        if isinstance(value, str) and value.strip().lower() in _BOOL_WORDS:
            return _BOOL_WORDS[value.strip().lower()]
        raise PLCWriteRefused(400, f"{name} is BOOL — value {value!r} is not true/false/0/1")
    if tag_type == "string":
        return value
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise PLCWriteRefused(400, f"{name} needs a number, got {value!r}") from None
    if not math.isfinite(number):
        raise PLCWriteRefused(400, f"{name} refuses non-finite value {value!r}")
    # A raw integer tag (no scaling) must get a whole number; a scaled tag takes an
    # engineering value (e.g. 50.5 %) that the driver converts to raw counts.
    try:
        unscaled = (float(tag_dict.get("scale_factor", 1.0) or 1.0) == 1.0
                    and float(tag_dict.get("offset", 0.0) or 0.0) == 0.0)
    except (TypeError, ValueError):
        unscaled = True
    if tag_type in _INTEGER_TAG_TYPES and unscaled and number != int(number):
        raise PLCWriteRefused(400, f"{name} is an integer tag — {value!r} is not a whole number")
    if (not is_stop_value(value) and "min_value" in tag_dict and "max_value" in tag_dict
            and tag_dict["min_value"] is not None and tag_dict["max_value"] is not None):
        lo, hi = float(tag_dict["min_value"]), float(tag_dict["max_value"])
        if not (lo <= number <= hi):
            raise PLCWriteRefused(
                400, f"{name}: value {value!r} outside its limits [{lo:g}, {hi:g}]")
    return int(number) if tag_type in _INTEGER_TAG_TYPES and unscaled else number


def _safety_write_gate() -> Optional[str]:
    """None = permitted; otherwise the refusal reason. Mirrors VFDCommander._gate:
    a non-zero write needs permit AND pump_enable; fail closed if unreadable."""
    try:
        from safety.safety_kernel import get_safety_kernel
        st = get_safety_kernel().get_status()
    except Exception:
        return "safety kernel unreadable — refusing (fail closed)"
    if not st.get("permit"):
        return "safety permit not granted"
    if not st.get("pump_enable"):
        return "pump_enable not granted"
    return None


@dataclass
class PLCConnection:
    """Configuration for a PLC connection"""
    id: str
    name: str
    plc_type: PLCType
    ip: str
    port: int = 102
    rack: int = 0
    slot: int = 1
    unit_id: int = 1         # Modbus unit ID
    tags: list = field(default_factory=list)
    connected: bool = False
    last_error: str = ""
    scan_rate_ms: int = 100  # Polling interval


class PLCDriver:
    """Base class for PLC drivers"""

    def __init__(self, config: PLCConnection):
        self.config = config
        self._connected = False

    @property
    def is_connected(self) -> bool:
        return self._connected

    async def connect(self) -> bool:
        raise NotImplementedError

    async def disconnect(self):
        raise NotImplementedError

    async def read_tag(self, tag: PLCTag) -> Any:
        raise NotImplementedError

    async def write_tag(self, tag: PLCTag, value: Any) -> bool:
        raise NotImplementedError

    async def read_all_tags(self, tags: list[PLCTag]) -> dict:
        raise NotImplementedError


class SiemensS7Driver(PLCDriver):
    """
    Siemens S7 PLC driver.
    Uses snap7 library if available, otherwise raw S7comm TCP.
    Supports S7-300, S7-400, S7-1200, S7-1500.
    """

    S7COMM_PORT = 102

    def __init__(self, config: PLCConnection):
        super().__init__(config)
        self._snap7 = None
        self._raw_client = None      # AF-IO-005: engine/s7_client.S7Client fallback
        self._has_snap7 = self._check_snap7()

    def _check_snap7(self) -> bool:
        try:
            import snap7
            return True
        except ImportError:
            return False

    async def connect(self) -> bool:
        if self._has_snap7:
            return await self._connect_snap7()
        return await self._connect_raw()

    async def _connect_snap7(self) -> bool:
        try:
            import snap7
            loop = asyncio.get_event_loop()
            client = snap7.client.Client()
            port = int(self.config.port or self.S7COMM_PORT)
            await loop.run_in_executor(
                None,
                lambda: client.connect(self.config.ip, self.config.rack, self.config.slot,
                                       tcp_port=port)
            )
            self._snap7 = client
            self._connected = True
            logger.info(f"Siemens S7 connected via snap7: {self.config.ip}:{port}")
            return True
        except Exception as e:
            self.config.last_error = str(e)
            logger.warning(f"snap7 connect failed: {e}")
            return False

    async def _connect_raw(self) -> bool:
        """Raw S7comm connection — AF-IO-005: delegated to engine/s7_client.S7Client
        (validated framing; the old inline handshake read fixed byte counts and
        never checked what came back)."""
        from engine.siemens.s7_client import S7Client
        if self._raw_client is None:
            # Honour the configured port (PLCSIM via NetToPLCsim, port-forwarded rigs),
            # exactly like the snap7 path; the raw path used to hardcode 102.
            port = int(self.config.port or self.S7COMM_PORT)
            self._raw_client = S7Client(self.config.ip, port,
                                        self.config.rack, self.config.slot)
        ok = await self._raw_client.connect()
        self._connected = ok
        if ok:
            logger.info(f"Siemens S7 connected (raw): {self.config.ip}")
        else:
            self.config.last_error = self._raw_client.last_error
        return ok

    def _snap7_alive(self) -> bool:
        try:
            return bool(self._snap7 is not None and self._snap7.get_connected())
        except Exception:
            return False

    async def read_tag(self, tag: PLCTag) -> Any:
        """Read a tag value from the PLC. None = no value (not connected, refused
        item, or transport failure — the latter also marks the driver down)."""
        if not self._connected:
            return None
        try:
            if self._has_snap7 and self._snap7:
                return await self._read_snap7(tag)
            return await self._read_raw_db(tag)
        except ValueError as e:              # malformed address — a config error
            logger.warning("S7 tag %s: %s", tag.id, e)
            return None
        except Exception as e:
            logger.debug(f"S7 read error {tag.address}: {e}")
            if self._snap7 is not None and not self._snap7_alive():
                self._connected = False      # let the manager see the link drop
            return None

    async def _read_snap7(self, tag: PLCTag) -> Any:
        import snap7.util as util
        from engine.siemens.s7_client import parse_s7_address
        loop = asyncio.get_running_loop()
        # One strict parser for both transports — a malformed address raises
        # ValueError instead of being half-parsed into some other location.
        db_num, kind, offset, bit = parse_s7_address(tag.address)

        if kind == "W":
            data = await loop.run_in_executor(None, lambda: self._snap7.db_read(db_num, offset, 2))
            if tag.tag_type == TagType.WORD:
                return util.get_word(data, 0)
            return util.get_int(data, 0)
        if kind == "D":
            data = await loop.run_in_executor(None, lambda: self._snap7.db_read(db_num, offset, 4))
            # AF-IO-005 — a REAL tag must come back as a float, not its raw dword
            # bit pattern (get_dword on a REAL produced meaningless huge ints).
            if tag.tag_type == TagType.REAL:
                return util.get_real(data, 0)
            if tag.tag_type == TagType.DINT:
                return util.get_dint(data, 0)
            return util.get_dword(data, 0)
        if kind == "X":
            data = await loop.run_in_executor(None, lambda: self._snap7.db_read(db_num, offset, 1))
            return util.get_bool(data, 0, bit)
        data = await loop.run_in_executor(None, lambda: self._snap7.db_read(db_num, offset, 1))
        return int(data[0])

    async def _read_raw_db(self, tag: PLCTag) -> Any:
        """Read a DB address via the validated raw client (AF-IO-005). The old
        inline request encoded the address as (offset>>5, (offset&0x1f)<<3) —
        correct ONLY at offset 0; S7 addresses in bits (offset*8)."""
        if self._raw_client is None or not self._raw_client.is_connected:
            return None
        try:
            raw_type = "real" if tag.tag_type == TagType.REAL else "uint16"
            value = await self._raw_client.read_address(tag.address.upper(), raw_type)
            # read_address returns WORD/DWORD unsigned; INT/DINT tags are signed — the
            # same answer the snap7 path gives for the same bytes.
            if tag.tag_type == TagType.INT and isinstance(value, int) and 0x8000 <= value <= 0xFFFF:
                value -= 0x10000
            elif tag.tag_type == TagType.DINT and isinstance(value, int) and value >= 0x80000000:
                value -= 0x100000000
            return value
        except ValueError as e:
            logger.warning("S7 tag %s: %s", tag.id, e)
            return None
        except Exception as e:
            logger.debug(f"Raw DB read error {tag.address}: {e}")
            self._connected = self._raw_client.is_connected
        return None

    async def write_tag(self, tag: PLCTag, value: Any) -> bool:
        if not self._connected:
            return False
        try:
            if self._has_snap7 and self._snap7:
                import snap7.util as util
                from snap7.type import Area, WordLen
                from engine.siemens.s7_client import checked_real, encode_s7_int, parse_s7_address
                loop = asyncio.get_running_loop()
                db_num, kind, offset, bit = parse_s7_address(tag.address)
                if kind == "X":
                    # A true single-bit write (S7 transport BIT). The old code did a
                    # read-modify-write of the whole byte, which could silently undo a
                    # neighbouring bit the PLC program changed between the two calls.
                    payload = bytearray([1 if value else 0])
                    await loop.run_in_executor(None, lambda: self._snap7.write_area(
                        Area.DB, db_num, offset * 8 + bit, payload, WordLen.Bit))
                    return True
                if kind == "D" and tag.tag_type == TagType.REAL:
                    data = bytearray(4)
                    util.set_real(data, 0, checked_real(value))
                else:
                    # Range-checked like the raw client: no silent modulo wrap.
                    data = bytearray(encode_s7_int(kind, value))
                await loop.run_in_executor(None, lambda: self._snap7.db_write(db_num, offset, data))
                return True
            # AF-IO-005 — the raw path can now WRITE too (DBX/DBB/DBW/DBD; the old
            # code returned False without snap7, so BOOL tags like DB1.DBX2.0 were
            # silently unwritable).
            if self._raw_client is not None and self._raw_client.is_connected:
                raw_type = "real" if tag.tag_type == TagType.REAL else "uint16"
                if tag.tag_type == TagType.BOOL:
                    return await self._raw_client.write_address(
                        tag.address.upper(), bool(value), raw_type)
                return await self._raw_client.write_address(
                    tag.address.upper(),
                    value if tag.tag_type == TagType.REAL else int(value), raw_type)
        except ValueError as e:              # malformed address / value out of type range
            logger.warning("S7 write to %s refused: %s", tag.address, e)
            return False
        except Exception as e:
            logger.warning("S7 write error %s: %s", tag.address, e)
            if self._raw_client is not None:
                self._connected = self._raw_client.is_connected
            elif self._snap7 is not None and not self._snap7_alive():
                self._connected = False
        return False

    async def disconnect(self):
        self._connected = False
        if self._snap7:
            try:
                self._snap7.disconnect()
            except Exception:
                pass
            self._snap7 = None
        if self._raw_client is not None:
            await self._raw_client.close()

    async def read_all_tags(self, tags: list[PLCTag]) -> dict:
        results = {}
        for tag in tags:
            val = await self.read_tag(tag)
            if val is not None:
                results[tag.id] = val
        return results


class ModbusTCPPLCDriver(PLCDriver):
    """Enhanced Modbus TCP driver with tag mapping.

    AF-IO-001 — delegates the wire work to engine/modbus_client.ModbusTCPClient (the
    ONE validated Modbus client). Address parsing is the shared parse_register_address:
    a malformed address now raises there, so read_tag/write_tag refuse (None/False)
    instead of silently touching register 0 as the old parser did.
    """

    def __init__(self, config: PLCConnection):
        super().__init__(config)
        from engine.modbus_client import ModbusTCPClient
        self._client = ModbusTCPClient(
            config.ip, config.port or 502, config.unit_id or 1)

    @property
    def is_connected(self) -> bool:
        return self._client.is_connected

    async def connect(self) -> bool:
        ok = await self._client.connect()
        self._connected = ok
        if not ok:
            self.config.last_error = self._client.last_error
        return ok

    async def read_tag(self, tag: PLCTag) -> Any:
        """Read tag — address like '%MW100' or '40001' """
        if not await self._client.ensure_connected():
            self._connected = False
            return None
        self._connected = True
        try:
            register = self._parse_modbus_address(tag.address)
            values = await self._client.read_holding_registers(register, 1)
            if values:
                raw = values[0]
                scaled = (raw * tag.scale_factor) + tag.offset
                return scaled
        except Exception as e:
            logger.debug(f"Modbus read error {tag.address}: {e}")
        return None

    def _parse_modbus_address(self, address: str) -> int:
        """Parse Modbus address formats: %MW100, 40001, HR100.
        Raises ValueError on malformed addresses (fail-closed)."""
        from engine.modbus_client import parse_register_address
        return parse_register_address(address)

    async def write_tag(self, tag: PLCTag, value: Any) -> bool:
        if not await self._client.ensure_connected():
            self._connected = False
            return False
        self._connected = True
        try:
            register = self._parse_modbus_address(tag.address)
            scaled = int((float(value) - tag.offset) / max(tag.scale_factor, 0.001))
            scaled = max(0, min(65535, scaled))
            return await self._client.write_register(register, scaled)
        except Exception as e:
            logger.debug(f"Modbus write error: {e}")
            return False

    async def disconnect(self):
        self._connected = False
        await self._client.close()

    async def read_all_tags(self, tags: list[PLCTag]) -> dict:
        results = {}
        for tag in tags:
            val = await self.read_tag(tag)
            if val is not None:
                results[tag.id] = val
        return results


class OPCUADriver(PLCDriver):
    """OPC UA client driver (asyncua) — Siemens S7-1500 OPC UA server, Beckhoff,
    any OPC UA server.

    Tag address = the NodeId string exactly as the server publishes it
    (`ns=3;s="DB_Fountain"."Pump1_Speed"` on an S7-1500, `ns=2;i=1002`, ...).
    Reads return the server's value with its real type: booleans stay booleans,
    numbers are scaled by the tag's scale/offset. Writes are typed from the
    node's own DataType (Boolean / Int16..UInt64 / Float / Double / String), so a
    REAL node never receives a Double variant it would reject. Path is
    `opc.tcp://ip:port` (default 4840); the `slot` field is unused."""

    CONNECT_TIMEOUT = 5.0

    def __init__(self, config: PLCConnection):
        super().__init__(config)
        self._client = None
        self._has_opcua = self._check_opcua()
        self._vt_cache: dict[str, Any] = {}

    def _check_opcua(self) -> bool:
        try:
            import asyncua  # noqa: F401
            return True
        except ImportError:
            return False

    @property
    def url(self) -> str:
        # The operator may paste the server's full endpoint (with its path, e.g.
        # opc.tcp://192.168.5.30:4840/OPCUA/SimulationServer) into the IP field.
        ip = (self.config.ip or "").strip()
        if ip.lower().startswith("opc.tcp://"):
            return ip
        return f"opc.tcp://{ip}:{self.config.port or 4840}"

    async def connect(self) -> bool:
        if not self._has_opcua:
            self.config.last_error = "asyncua is not available in this build"
            logger.warning("OPC UA library not installed. Run: pip install asyncua")
            return False
        try:
            from asyncua import Client
            self._client = Client(url=self.url, timeout=self.CONNECT_TIMEOUT)
            await asyncio.wait_for(self._client.connect(), timeout=self.CONNECT_TIMEOUT)
            self._connected = True
            self._vt_cache.clear()
            logger.info(f"OPC UA connected: {self.url}")
            return True
        except Exception as e:
            self.config.last_error = f"{e.__class__.__name__}: {e}"
            logger.warning(f"OPC UA connect failed: {self.config.last_error}")
            self._client = None
            return False

    def _scaled(self, tag: PLCTag, value: Any) -> Any:
        if isinstance(value, bool):
            return value
        if isinstance(value, (int, float)):
            return float(value) * tag.scale_factor + tag.offset
        return value

    async def read_tag(self, tag: PLCTag) -> Any:
        if not self._connected or not self._client:
            return None
        try:
            node = self._client.get_node(tag.address)
            dv = await node.read_data_value()
            if dv.StatusCode is not None and not dv.StatusCode.is_good():
                logger.debug(f"OPC UA {tag.address}: status {dv.StatusCode.name}")
                return None
            return self._scaled(tag, dv.Value.Value)
        except Exception as e:
            logger.debug(f"OPC UA read error {tag.address}: {e}")
            return None

    async def _variant_type(self, node):
        key = node.nodeid.to_string()
        vt = self._vt_cache.get(key)
        if vt is None:
            vt = await node.read_data_type_as_variant_type()
            self._vt_cache[key] = vt
        return vt

    async def write_tag(self, tag: PLCTag, value: Any) -> bool:
        if not self._connected or not self._client:
            return False
        try:
            from asyncua import ua
            node = self._client.get_node(tag.address)
            vt = await self._variant_type(node)
            name = vt.name
            if name == "Boolean":
                typed = bool(value)
            elif name in ("SByte", "Byte", "Int16", "UInt16", "Int32", "UInt32", "Int64", "UInt64"):
                typed = int(round((float(value) - tag.offset) / (tag.scale_factor or 1.0)))
            elif name in ("Float", "Double"):
                typed = (float(value) - tag.offset) / (tag.scale_factor or 1.0)
            elif name == "String":
                typed = str(value)
            else:
                logger.debug(f"OPC UA write: unsupported variant {name} at {tag.address}")
                return False
            await node.write_value(ua.DataValue(ua.Variant(typed, vt)))
            return True
        except Exception as e:
            logger.debug(f"OPC UA write error {tag.address}: {e}")
            return False

    async def disconnect(self):
        self._connected = False
        if self._client:
            try:
                await self._client.disconnect()
            except Exception:
                pass
            self._client = None

    async def read_all_tags(self, tags: list) -> dict:
        results = {}
        for tag in tags:
            val = await self.read_tag(tag)
            if val is not None:
                results[tag.id] = val
        return results


class AllenBradleyDriver(PLCDriver):
    """Allen-Bradley Logix driver (ControlLogix / CompactLogix / Micro800) on
    pycomm3 — EtherNet/IP encapsulation + CIP Read Tag / Write Tag services.

    Tag address = the controller tag name exactly as in Studio 5000:
    `Pump1_Speed`, `Speeds[2]`, `Program:MainProgram.Valve1`. Path is the
    controller IP (`ip:port` when not 44818) plus `/slot` for a ControlLogix
    CPU in a rack slot other than 0.

    Types: when the controller serves its tag list (every real Logix does)
    pycomm3's uploaded definitions are used. When it does not (simulators,
    locked controllers) the operator's declared `tag_type` is injected as the
    definition — BOOL / INT / DINT / REAL (WORD→INT, DWORD→DINT); STRING and
    UDT members need the controller's own definitions. pycomm3 is synchronous:
    every call runs in the default executor behind one lock, one tag per
    request, so nothing here blocks the event loop and no multi-service
    packet is ever needed."""

    DEFAULT_PORT = 44818
    TYPE_MAP = {TagType.BOOL: "BOOL", TagType.INT: "INT", TagType.DINT: "DINT",
                TagType.REAL: "REAL", TagType.WORD: "INT", TagType.DWORD: "DINT"}

    def __init__(self, config: PLCConnection):
        super().__init__(config)
        self._plc = None
        self._lock = asyncio.Lock()
        self.identity: dict = {}
        self.tag_list_available = False
        self._has_pycomm3 = self._check_pycomm3()

    def _check_pycomm3(self) -> bool:
        try:
            import pycomm3  # noqa: F401
            return True
        except ImportError:
            return False

    @property
    def path(self) -> str:
        port = int(self.config.port or self.DEFAULT_PORT)
        base = self.config.ip if port == self.DEFAULT_PORT else f"{self.config.ip}:{port}"
        return f"{base}/{self.config.slot}" if self.config.slot else base

    async def _call(self, fn):
        async with self._lock:
            return await asyncio.get_event_loop().run_in_executor(None, fn)

    async def connect(self) -> bool:
        if not self._has_pycomm3:
            self.config.last_error = "pycomm3 is not available in this build"
            logger.warning("pycomm3 not installed. Run: pip install pycomm3")
            return False
        from pycomm3 import LogixDriver

        def open_with_tags():
            plc = LogixDriver(self.path, init_tags=True, init_program_tags=True)
            plc.open()
            return plc, True

        def open_without_tags():
            plc = LogixDriver(self.path, init_tags=False, init_program_tags=False)
            plc.open()
            return plc, False

        try:
            try:
                self._plc, self.tag_list_available = await self._call(open_with_tags)
            except Exception as first:
                logger.info("Logix %s: tag list not served (%s) — using declared tag types",
                            self.path, first)
                self._plc, self.tag_list_available = await self._call(open_without_tags)
            info = dict(self._plc.info or {})
            self.identity = {k: info.get(k) for k in ("vendor", "product_type", "product_name",
                                                       "revision", "serial", "name", "keyswitch")}
            self._connected = True
            logger.info("Allen-Bradley connected via pycomm3: %s (%s, tag list %s)", self.path,
                        self.identity.get("product_name"), "served" if self.tag_list_available else "declared")
            return True
        except Exception as e:
            self.config.last_error = f"{e.__class__.__name__}: {e}"
            logger.warning(f"pycomm3 connect failed: {self.config.last_error}")
            self._plc = None
            return False

    @staticmethod
    def _base_and_index(address: str) -> tuple[str, Optional[int]]:
        name = address.strip()
        idx = None
        if name.endswith("]") and "[" in name:
            name, _, rest = name.rpartition("[")
            try:
                idx = int(rest[:-1].split(",")[0])
            except ValueError:
                idx = None
        return name, idx

    def _declare(self, tag: PLCTag) -> Optional[str]:
        """Inject the operator's declared type as pycomm3's tag definition when the
        controller did not serve one. Returns an error string, or None."""
        if self._plc is None:
            return "not connected"
        base, idx = self._base_and_index(tag.address)
        if base in self._plc.tags:
            return None                                  # controller definition wins
        if "." in base and not base.startswith("Program:"):
            return f"{tag.address}: structure members need the controller's tag list"
        dt = self.TYPE_MAP.get(tag.tag_type)
        if dt is None:
            return f"{tag.address}: {tag.tag_type.value} needs the controller's tag list"
        from pycomm3.cip import DataTypes, Array
        type_class = DataTypes.get(dt)
        dim, dims = 0, [0, 0, 0]
        if idx is not None:
            dim, dims = 1, [idx + 1, 0, 0]
            type_class = Array(length_=idx + 1, element_type_=type_class)
        self._plc._tags[base] = {
            "tag_name": base, "dim": dim, "dimensions": dims, "instance_id": 0,
            "symbol_address": 0, "symbol_object_address": 0, "software_control": 0,
            "alias": False, "external_access": "Read/Write", "tag_type": "atomic",
            "data_type": dt, "data_type_name": dt, "type_class": type_class,
        }
        return None

    def _scaled(self, tag: PLCTag, value: Any) -> Any:
        if isinstance(value, bool) or tag.tag_type == TagType.BOOL:
            return bool(value)
        if isinstance(value, (int, float)):
            return float(value) * tag.scale_factor + tag.offset
        return value

    async def read_tag(self, tag: PLCTag) -> Any:
        if not self._connected or self._plc is None:
            return None
        try:
            err = self._declare(tag)
            if err:
                logger.debug(f"Logix read refused: {err}")
                return None
            result = await self._call(lambda: self._plc.read(tag.address))
            if result.error:
                logger.debug(f"Logix read error {tag.address}: {result.error}")
                return None
            return self._scaled(tag, result.value)
        except Exception as e:
            logger.debug(f"Logix read exception {tag.address}: {e}")
            self._connected = bool(self._plc and self._plc.connected)
            return None

    def _typed(self, tag: PLCTag, value: Any) -> Any:
        if tag.tag_type == TagType.BOOL:
            return bool(value)
        raw = (float(value) - tag.offset) / (tag.scale_factor or 1.0)
        if tag.tag_type == TagType.REAL:
            return float(raw)
        return int(round(raw))

    async def write_tag(self, tag: PLCTag, value: Any) -> bool:
        if not self._connected or self._plc is None:
            return False
        try:
            err = self._declare(tag)
            if err:
                logger.debug(f"Logix write refused: {err}")
                return False
            typed = self._typed(tag, value)
            result = await self._call(lambda: self._plc.write((tag.address, typed)))
            if result.error:
                logger.debug(f"Logix write error {tag.address}: {result.error}")
                return False
            return True
        except Exception as e:
            logger.debug(f"Logix write exception {tag.address}: {e}")
            self._connected = bool(self._plc and self._plc.connected)
            return False

    async def disconnect(self):
        self._connected = False
        if self._plc is not None:
            plc, self._plc = self._plc, None
            try:
                await self._call(plc.close)
            except Exception:
                pass

    async def read_all_tags(self, tags: list) -> dict:
        results = {}
        for tag in tags:
            val = await self.read_tag(tag)
            if val is not None:
                results[tag.id] = val
        return results


class PLCManager:
    """
    Central PLC manager.
    Manages multiple PLC connections and provides
    a unified tag read/write interface.
    """

    def __init__(self):
        self._connections: dict[str, PLCConnection] = {}
        self._drivers: dict[str, PLCDriver] = {}
        self._poll_tasks: dict[str, asyncio.Task] = {}
        self._tag_values: dict[str, Any] = {}
        self._running = False

    async def start(self):
        self._running = True
        logger.info("PLC Manager started")

    async def stop(self):
        self._running = False
        for task in self._poll_tasks.values():
            task.cancel()
        self._poll_tasks.clear()
        for driver in self._drivers.values():
            try:
                await driver.disconnect()
            except Exception as e:  # one bad driver must not block the rest
                logger.warning("PLC driver disconnect failed: %s", e)

    def _create_driver(self, config: PLCConnection) -> PLCDriver:
        """AF-IO-006 — only REAL types get a driver. No silent substitution: the old
        fallback handed a Modbus driver to anything unknown, so 'Beckhoff TwinCAT'
        quietly opened Modbus to port 4840."""
        tier = PLC_SUPPORT.get(config.plc_type.value, "UNSUPPORTED")
        if tier != "REAL":
            hint = (" — if this unit speaks Modbus TCP, add it explicitly as "
                    "modbus_tcp" if config.plc_type in (
                        PLCType.DELTA, PLCType.MITSUBISHI, PLCType.OMRON) else "")
            raise ValueError(
                f"PLC type {config.plc_type.value!r} is {tier} "
                f"({PLC_TIER_MEANING.get(tier, '')}){hint}. "
                f"Usable types: {', '.join(REAL_PLC_TYPES)}")
        if config.plc_type == PLCType.SIEMENS_S7:
            return SiemensS7Driver(config)
        if config.plc_type == PLCType.OPC_UA:
            return OPCUADriver(config)
        if config.plc_type == PLCType.ALLEN_BRADLEY:
            return AllenBradleyDriver(config)
        return ModbusTCPPLCDriver(config)

    async def add_plc(self, config: PLCConnection) -> dict:
        """Add and connect a PLC. A non-REAL type is refused before anything is
        stored — no connection entry, no driver, no socket opened."""
        try:
            driver = self._create_driver(config)
        except ValueError as e:
            logger.warning("add_plc refused: %s", e)
            return {"connected": False, "error": str(e), "refused": True}
        if config.id in self._connections or config.id in self._drivers:
            # Re-adding an id used to orphan the old driver socket and its poll task.
            await self.remove_plc(config.id)
        self._connections[config.id] = config
        self._drivers[config.id] = driver

        connected = await driver.connect()
        config.connected = connected

        if connected:
            # Start polling task
            self._poll_tasks[config.id] = asyncio.create_task(
                self._poll_loop(config.id)
            )
            logger.info(f"PLC {config.name} connected and polling started")
        else:
            logger.warning(f"PLC {config.name} connection failed: {config.last_error}")

        return {"connected": connected, "error": config.last_error if not connected else ""}

    async def remove_plc(self, plc_id: str):
        task = self._poll_tasks.pop(plc_id, None)
        if task is not None:
            task.cancel()
        driver = self._drivers.pop(plc_id, None)
        if driver is not None:
            try:
                await driver.disconnect()
            except Exception as e:
                logger.warning("PLC %s disconnect failed: %s", plc_id, e)
        self._connections.pop(plc_id, None)
        self._drop_values(plc_id)

    def _drop_values(self, plc_id: str) -> None:
        """Forget a PLC's cached readings, so a dead link is never shown as live data."""
        prefix = f"{plc_id}."
        for key in [k for k in self._tag_values if k.startswith(prefix)]:
            del self._tag_values[key]

    async def write_tag(self, plc_id: str, tag_id: str, value: Any) -> bool:
        driver = self._drivers.get(plc_id)
        config = self._connections.get(plc_id)
        if not driver or not config: return False
        tag = next((t for t in config.tags if t["id"] == tag_id), None)
        if not tag: return False
        tag_obj = PLCTag.from_dict(tag)
        if tag_obj.read_only:
            raise PLCWriteRefused(
                400, f"tag '{tag_id}' ({tag_obj.address}) is read-only — "
                     f"AquaFlow never writes PLC status/feedback fields")
        # Type / range validation first: a malformed value is refused (400) whether or
        # not the safety permit is granted, and never reaches the wire.
        value = validate_tag_write(tag, value)
        if not is_stop_value(value):
            reason = _safety_write_gate()
            if reason:
                raise PLCWriteRefused(
                    403, f"write to '{tag_id}' ({tag_obj.address}) refused: {reason}. "
                         f"Writing 0/False (stop) is always allowed.")
        ok = await driver.write_tag(tag_obj, value)
        logger.info("PLC write %s.%s (%s) = %r → %s", plc_id, tag_id, tag_obj.address,
                    value, "ok" if ok else "FAILED")
        return ok

    async def write_device_output(self, plc_id: str, device_id: str, param: str,
                                  value: float) -> dict:
        """Write to all tags mapped to a specific device/param.

        Goes through write_tag, so the read-only check, value validation and the
        safety gate all apply (it used to call driver.write_tag directly, bypassing
        every one of them). Returns {tag_id: True/False/"refused: …"}."""
        config = self._connections.get(plc_id)
        if not config or plc_id not in self._drivers:
            return {}
        results: dict = {}
        for tag_data in config.tags:
            if tag_data.get("mapped_device") == device_id and tag_data.get("mapped_param") == param:
                try:
                    results[tag_data["id"]] = await self.write_tag(plc_id, tag_data["id"], value)
                except PLCWriteRefused as e:
                    results[tag_data["id"]] = f"refused: {e.reason}"
        return results

    RECONNECT_MAX_BACKOFF_S = 30.0

    async def _poll_loop(self, plc_id: str):
        """Continuous polling loop for a PLC.

        Keeps ``config.connected`` truthful: when the driver reports the link down,
        the PLC's cached values are dropped (no stale reading is served as live) and
        reconnection is attempted with exponential backoff (1 s → 30 s). Previously a
        dropped link left ``connected: True`` and the last values on screen forever."""
        config = self._connections.get(plc_id)
        driver = self._drivers.get(plc_id)
        if not config or not driver:
            return
        backoff = 1.0
        while self._running and self._drivers.get(plc_id) is driver:
            try:
                if not driver.is_connected:
                    if config.connected:
                        logger.warning("PLC %s (%s) link lost — reconnecting", config.name, config.ip)
                        config.connected = False
                        self._drop_values(plc_id)
                    await asyncio.sleep(backoff)
                    try:
                        await driver.disconnect()
                    except Exception:
                        pass
                    if await driver.connect():
                        config.connected = True
                        config.last_error = ""
                        backoff = 1.0
                        logger.info("PLC %s (%s) reconnected", config.name, config.ip)
                    else:
                        backoff = min(backoff * 2, self.RECONNECT_MAX_BACKOFF_S)
                    continue
                tags = [PLCTag.from_dict(t) for t in config.tags]
                if tags:
                    values = await driver.read_all_tags(tags)
                    now = time.time()
                    for tag_id, value in values.items():
                        self._tag_values[f"{plc_id}.{tag_id}"] = value
                    for t in config.tags:
                        if t.get("id") in values:
                            t["last_updated"] = now
                await asyncio.sleep(max(config.scan_rate_ms, 10) / 1000.0)
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.debug(f"Poll error {plc_id}: {e}")
                await asyncio.sleep(1.0)

    def get_tag_value(self, plc_id: str, tag_id: str) -> Any:
        return self._tag_values.get(f"{plc_id}.{tag_id}")

    def get_all_values(self) -> dict:
        return dict(self._tag_values)

    def get_status(self) -> list:
        return [
            {
                "id": plc_id,
                "name": cfg.name,
                "type": cfg.plc_type,
                "ip": cfg.ip,
                "connected": cfg.connected,
                "tag_count": len(cfg.tags),
                "last_error": cfg.last_error,
            }
            for plc_id, cfg in self._connections.items()
        ]


# Default tag templates per PLC type.
#
# SIEMENS: deliberately EMPTY. The old default table put "pump speed" at DB1.DBW0
# and "pump run" at DB1.DBX2.0 — the very addresses docs/S7_DB_CONTRACT.md defines
# as HEARTBEAT and ESTOP_OK. A default that writes a speed into the heartbeat word
# is worse than no default. Siemens tags now come from an explicitly selected,
# versioned profile (plc/s7_profiles.py, e.g. "aquaflow-s7-1215c-v1"), confirmed by
# the operator — never assigned silently to every S7 that answers.
DEFAULT_TAGS = {
    PLCType.SIEMENS_S7: [],
    PLCType.MODBUS_TCP: [
        {"id": "pump_speed",  "name": "Pump Speed",      "address": "%MW0",   "tag_type": "int",  "min_value": 0, "max_value": 1000, "scale_factor": 0.1,  "unit": "%",  "mapped_param": "speed"},
        {"id": "pump_run",    "name": "Pump Run/Stop",   "address": "%MW1",   "tag_type": "int",  "min_value": 0, "max_value": 1,    "scale_factor": 1.0,  "unit": "",   "mapped_param": "run"},
        {"id": "valve_bank",  "name": "Valve Bank",      "address": "%MW2",   "tag_type": "word", "min_value": 0, "max_value": 65535,"scale_factor": 1.0,  "unit": "",   "mapped_param": "pattern"},
        {"id": "pressure",    "name": "Pressure Sensor", "address": "%MW10",  "tag_type": "int",  "min_value": 0, "max_value": 1000, "scale_factor": 0.01, "unit": "bar","mapped_param": "pressure"},
    ],
}

plc_manager = PLCManager()
