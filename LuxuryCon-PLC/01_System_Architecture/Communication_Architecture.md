# Communication Architecture

| | |
|---|---|
| Document ID | LCP-SYS-004 |
| Version | 0.1 |
| Date | 2026-12-15 |
| Responsible role | Embedded Systems and Runtime engineers |
| Status | PROPOSED. Draft for engineering review, gate G1 |
| Requirements covered | COM-001 to COM-009, HW-004 to HW-007, FW-004 |
| Related documents | System_Architecture.md, Technology_Selection_Report.md, RE-02, `aquaflow/backend/engine/siemens/contract.py` |
| Revision history | 0.1 first issue |

![Communication map](System_Diagrams/DIA-004_Communication.svg)

## 1. Links

| Link | Carries | Protocol | If it fails | Label |
|---|---|---|---|---|
| Studio to HEAD | Discovery, packages, monitoring, updates | Own protocol over TLS | Controller keeps running | PROPOSED |
| Today's AquaFlow to HEAD | Pumps, valves, lights with time stamps | S7 data block on TCP 102, contract v3: 10 ms clock, 32 slots, 7,272 bytes | Buffer, hold, stop | VERIFIED in code. HEAD side not built |
| Other systems to HEAD | Values and status | Modbus TCP server | No effect; writes time out | PROPOSED |
| Light desks to HEAD | Light levels | Art-Net and sACN, latest frame only | Set per port: hold, scene or dark | PROPOSED |
| HEAD-CPU to HEAD-RT | Commands, packages, status, heartbeat | Framed serial link with counter and checksum | HEAD-RT goes on alone | PROPOSED; link type TBD with the parts |
| HEAD-RT to modules | Inputs, outputs, diagnostics | Module bus, D-007 | Module switches off by itself | TBD |
| HEAD-RT to drives | Start, speed, fault | Modbus RTU on isolated RS-485 | Drive's own timeout stops the pump. It must be set on the drive | PROPOSED |
| DMX ports to lights | Light levels, device search | DMX512-A, RDM | Set per port | PROPOSED |

## 2. Module bus rules, whatever bus is chosen

1. The HEAD is the only master. A module speaks in its turn.
2. Every cycle carries a counter and a checksum. Two missed cycles raise a warning. Silence beyond the limit switches outputs off.
3. Each module reports type, hardware version, firmware version and serial number. If the rack differs from the package, the program does not start.
4. Position is found automatically by a select line passed from module to module. No address switches.
5. The enable line is a separate wire. It works even when every processor on the bus has failed.
6. Firmware for modules travels on the same bus, only while outputs are off.
7. Pulling or plugging modules under power is not supported in the first product.

## 3. Output message and diagnosis (draft)

| Direction | Content for DO-16 | Bytes |
|---|---|---|
| HEAD to all output modules | 16 output bits per module, grouped in shared frames; applied together at the sync frame | 2 per module |
| Module to HEAD | 16 real states, 16 overload bits, 16 open-load bits, status with group supplies and temperature warning, counter | 8 |

RE-02 calculates 4.4 ms for a mixed rack of 40 modules at 2 Mbit/s, so 44 % of a 10 ms cycle. Not measured. DMX data does not travel on this bus: one DMX-4 module at full rate would take 53 % of it. It uses the second CAN FD port.

## 4. Interface ownership

Every protocol has one owner document, one version number and a compatibility rule: a new minor version must work with an old partner, a new major version refuses with a clear message. These documents are written in phase 2, before both sides are programmed.

## 5. A warning about the existing contract

The four contract documents in the repository describe version 2. The code runs version 3 (AUD-002, R1). Firmware must be written against the code, and the documents corrected first.
