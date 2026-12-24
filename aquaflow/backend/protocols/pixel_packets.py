"""
pixel_packets.py — the two network packets LED pixel controllers take, and their readers.

    Art-Net 4   ArtDmx  (OpCode 0x5000, UDP 6454)   one DMX universe of up to 512 slots
                ArtSync (OpCode 0x5200)             "show the universes you have just received" (no tearing)
    sACN        E1.31 data packet (UDP 5568)        one DMX universe: root layer, framing layer, DMP layer

Pure functions: nothing here opens a socket. `build_*` makes the bytes, `parse_*` reads them back and refuses
anything malformed (ValueError), so a test decodes what the sender encoded field by field.

The universe is the number ON THE WIRE: Art-Net's 15-bit Port-Address (0–32767: Net 7 bits, Sub-Net 4, Universe 4),
sACN's universe (1–63999). engine/pixel_output.py is told both the Studio's universe and the wire number.

The E1.31 packet is written here from the standard (ANSI E1.31-2018, tables 4-1, 6-1, 7-1) rather than taken
from protocols/sacn_driver.py: 638 bytes for 512 slots, the CID once (root layer), every layer's length counted
from its own flags-and-length field to the end of the packet.
"""
from __future__ import annotations

import struct
import uuid

ARTNET_PORT = 6454
ARTNET_ID = b"Art-Net\x00"
ARTNET_VERSION = 14
OP_DMX = 0x5000
OP_SYNC = 0x5200
ARTNET_MAX_UNIVERSE = 0x7FFF

SACN_PORT = 5568
ACN_ID = b"ASC-E1.17\x00\x00\x00"
VECTOR_ROOT_E131_DATA = 0x00000004
VECTOR_E131_DATA_PACKET = 0x00000002
VECTOR_DMP_SET_PROPERTY = 0x02
SACN_MIN_UNIVERSE, SACN_MAX_UNIVERSE = 1, 63999
SACN_DEFAULT_PRIORITY = 100
DMX_SLOTS = 512

_ROOT, _FRAMING, _DMP = 38, 77, 11          # header bytes of the three E1.31 layers (DMP: up to the start code)


def _slots(data: bytes) -> bytes:
    data = bytes(data)
    if len(data) > DMX_SLOTS:
        raise ValueError(f"A universe has {DMX_SLOTS} slots, not {len(data)}.")
    return data


# ── Art-Net ──────────────────────────────────────────────────────────────────────────────
def build_artdmx(universe: int, data: bytes, sequence: int = 0, physical: int = 0) -> bytes:
    """ArtDmx for the 15-bit Port-Address `universe`. sequence 1–255 (0 = the receiver ignores the order).
    The data length is even and at least 2, as the standard asks: an odd length is padded with one 0."""
    if not 0 <= int(universe) <= ARTNET_MAX_UNIVERSE:
        raise ValueError(f"Art-Net universe {universe} is not 0–{ARTNET_MAX_UNIVERSE}.")
    data = _slots(data)
    if len(data) < 2:
        data = data + bytes(2 - len(data))
    if len(data) % 2:
        data += b"\x00"
    return (ARTNET_ID + struct.pack("<H", OP_DMX) + struct.pack(">H", ARTNET_VERSION)
            + bytes([int(sequence) & 0xFF, int(physical) & 0xFF, int(universe) & 0xFF, (int(universe) >> 8) & 0x7F])
            + struct.pack(">H", len(data)) + data)


def parse_artdmx(packet: bytes) -> dict:
    """{opcode, version, sequence, physical, universe, length, data} of an ArtDmx packet."""
    if len(packet) < 18 or packet[:8] != ARTNET_ID:
        raise ValueError("Not an Art-Net packet.")
    opcode = struct.unpack("<H", packet[8:10])[0]
    if opcode != OP_DMX:
        raise ValueError(f"Art-Net OpCode 0x{opcode:04x} is not ArtDmx (0x5000).")
    version = struct.unpack(">H", packet[10:12])[0]
    length = struct.unpack(">H", packet[16:18])[0]
    if version < ARTNET_VERSION:
        raise ValueError(f"Art-Net protocol version {version} is older than {ARTNET_VERSION}.")
    if length < 2 or length > DMX_SLOTS or length % 2 or len(packet) != 18 + length:
        raise ValueError(f"ArtDmx length {length} does not fit a packet of {len(packet)} bytes.")
    return {"opcode": opcode, "version": version, "sequence": packet[12], "physical": packet[13],
            "universe": packet[14] | ((packet[15] & 0x7F) << 8), "length": length, "data": bytes(packet[18:])}


def build_artsync() -> bytes:
    """ArtSync: the nodes show the ArtDmx they hold, all at once."""
    return ARTNET_ID + struct.pack("<H", OP_SYNC) + struct.pack(">H", ARTNET_VERSION) + b"\x00\x00"


def parse_artsync(packet: bytes) -> dict:
    if len(packet) != 14 or packet[:8] != ARTNET_ID or struct.unpack("<H", packet[8:10])[0] != OP_SYNC:
        raise ValueError("Not an ArtSync packet.")
    return {"opcode": OP_SYNC, "version": struct.unpack(">H", packet[10:12])[0]}


# ── sACN (E1.31) ─────────────────────────────────────────────────────────────────────────
def _flags_length(n: int) -> bytes:
    """Flags 0x7 in the top four bits, the PDU length in the low twelve."""
    return struct.pack(">H", 0x7000 | (n & 0x0FFF))


def build_e131(universe: int, data: bytes, sequence: int = 0, *, cid: bytes, source_name: str = "AquaFlow",
               priority: int = SACN_DEFAULT_PRIORITY, start_code: int = 0, preview: bool = False,
               terminated: bool = False, sync_address: int = 0) -> bytes:
    """An E1.31 data packet for `universe` (1–63999). cid: 16 bytes that name this sender."""
    if not SACN_MIN_UNIVERSE <= int(universe) <= SACN_MAX_UNIVERSE:
        raise ValueError(f"sACN universe {universe} is not {SACN_MIN_UNIVERSE}–{SACN_MAX_UNIVERSE}.")
    if len(cid) != 16:
        raise ValueError("The sender's CID is 16 bytes.")
    if not 0 <= int(priority) <= 200:
        raise ValueError("sACN priority is 0–200.")
    data = _slots(data)
    name = source_name.encode("utf-8")[:63].ljust(64, b"\x00")
    values = 1 + len(data)                                   # the start code and the slots
    total = _ROOT + _FRAMING + _DMP - 1 + values             # 638 for 512 slots
    options = (0x80 if preview else 0) | (0x40 if terminated else 0)
    root = (struct.pack(">HH", 0x0010, 0x0000) + ACN_ID + _flags_length(total - 16)
            + struct.pack(">I", VECTOR_ROOT_E131_DATA) + bytes(cid))
    framing = (_flags_length(total - _ROOT) + struct.pack(">I", VECTOR_E131_DATA_PACKET) + name
               + bytes([int(priority)]) + struct.pack(">H", int(sync_address) & 0xFFFF)
               + bytes([int(sequence) & 0xFF, options]) + struct.pack(">H", int(universe)))
    dmp = (_flags_length(total - _ROOT - _FRAMING) + bytes([VECTOR_DMP_SET_PROPERTY, 0xA1])
           + struct.pack(">HHH", 0x0000, 0x0001, values) + bytes([int(start_code) & 0xFF]) + data)
    return root + framing + dmp


def parse_e131(packet: bytes) -> dict:
    """Every field of an E1.31 data packet, each layer checked against the standard:
    {cid, source_name, priority, sync_address, sequence, options, preview, terminated, universe, start_code,
     data, root_length, framing_length, dmp_length, property_count}."""
    n = len(packet)
    if n < _ROOT + _FRAMING + _DMP:
        raise ValueError("Too short for an E1.31 data packet.")
    pre, post = struct.unpack(">HH", packet[0:4])
    if pre != 0x0010 or post != 0 or packet[4:16] != ACN_ID:
        raise ValueError("Not an ACN packet (preamble / identifier).")

    def length(at):
        raw = struct.unpack(">H", packet[at:at + 2])[0]
        if raw >> 12 != 0x7:
            raise ValueError(f"Flags at byte {at} are not 0x7.")
        return raw & 0x0FFF

    root_length, framing_length, dmp_length = length(16), length(_ROOT), length(_ROOT + _FRAMING)
    if root_length != n - 16 or framing_length != n - _ROOT or dmp_length != n - _ROOT - _FRAMING:
        raise ValueError(f"Layer lengths {root_length}/{framing_length}/{dmp_length} do not fit a packet of {n} bytes.")
    if struct.unpack(">I", packet[18:22])[0] != VECTOR_ROOT_E131_DATA:
        raise ValueError("Root vector is not E1.31 data.")
    if struct.unpack(">I", packet[40:44])[0] != VECTOR_E131_DATA_PACKET:
        raise ValueError("Framing vector is not a data packet.")
    d = _ROOT + _FRAMING
    if packet[d + 2] != VECTOR_DMP_SET_PROPERTY or packet[d + 3] != 0xA1:
        raise ValueError("DMP vector / address type are not Set Property, 0xA1.")
    first, increment, count = struct.unpack(">HHH", packet[d + 4:d + 10])
    if first != 0 or increment != 1 or count != n - d - 10 or not 1 <= count <= DMX_SLOTS + 1:
        raise ValueError(f"DMP addresses do not fit: first {first}, increment {increment}, count {count}.")
    options = packet[112]
    return {"cid": bytes(packet[22:38]), "source_name": bytes(packet[44:108]).split(b"\x00", 1)[0].decode("utf-8", "replace"),
            "priority": packet[108], "sync_address": struct.unpack(">H", packet[109:111])[0], "sequence": packet[111],
            "options": options, "preview": bool(options & 0x80), "terminated": bool(options & 0x40),
            "universe": struct.unpack(">H", packet[113:115])[0], "start_code": packet[d + 10], "data": bytes(packet[d + 11:]),
            "root_length": root_length, "framing_length": framing_length, "dmp_length": dmp_length, "property_count": count}


def new_cid() -> bytes:
    """A CID for a sender (a random UUID, kept while it runs)."""
    return uuid.uuid4().bytes
