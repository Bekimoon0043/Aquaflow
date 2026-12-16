# RE-07 Evidence note: Siemens SIMATIC S7-200 SMART compact CPU family (CPU SR20 benchmark)

| Field | Value |
|---|---|
| Document ID | LCP-RE-007 |
| Version | 0.1 |
| Date | 2026-12-16 |
| Responsible role | Chief Industrial Automation Architect |
| Status | DRAFT for engineering review |
| Related documents | RE-05 Siemens benchmark; LCP-DP-002 compact controller design package |
| Revision history | 0.1, 2026-12-16: first issue |

**Evidence labels (same rules as RE-05).**
- **READ**: read in a Siemens document that was opened in this session. The value is quoted with source code and page or table. A Siemens-generated data sheet whose copy is hosted by a third party counts as READ, and the host is named in section 7.
- **EXTRACT**: seen only in a search-engine summary or on a third-party (non-Siemens) web page.
- **NOT VERIFIED**: no usable source was found in this session. Do not use for design or ordering.

**Source codes used in the tables** (full URLs in section 7):
- **M1** = S7-200 SMART System Manual V2.7, 08/2022, A5E03822230-AK (English, 978 pages). Page numbers are the printed page numbers.
- **D1** = Siemens data sheet 6ES7288-1SR20-0AA1 (CPU SR20), dated 7/21/2022.
- **D2** = Siemens data sheet 6ES7288-1SR20-0AA0 (CPU SR20, old version), dated 07/25/2018.
- **D3** = Siemens data sheet 6ES7288-1ST20-0AA1 (CPU ST20), dated 7/28/2022.
- **D4** = Siemens data sheet 6ES7288-1ST20-0AA0 (CPU ST20, old version), dated 09/26/2018.
- **C1** = Siemens "S7-200 SMART Programmable Controllers" product sample (catalogue), 09.2020.
- **V28** = Siemens "SIMATIC S7-200 SMART V2.8 new features overview" (Chinese), V1.0, 09/2023.

**Firmware scope.** M1 describes firmware V2.7. V28 says firmware V2.8 raises user data (V) memory and retentive memory on the standard CPUs. Where V2.8 changes a value, both values are given.

---

## 1. Findings summary

1. The S7-200 SMART family has 14 CPU models in two lines (M1 p.20-22, READ). The **Standard line** (SR20/ST20 to SR60/ST60) is expandable: up to 6 expansion modules and 1 signal board. The **Compact line** (CR20s/CR30s/CR40s/CR60s, plus older CR40/CR60) is not expandable, has no Ethernet, no memory card and no real-time clock. "R" means AC supply with relay outputs. "T" means 24 V DC supply with transistor outputs.
2. The **CPU SR20** (6ES7288-1SR20-0AA1) has 12 DI 24 V DC and 8 relay DQ at 2 A. It runs on 85-264 V AC at 47-63 Hz, or on 77-138 V DC. It measures 90 x 100 x 81 mm, weighs 367.3 g and dissipates 14 W (M1 p.800, p.804; D1; READ).
3. **Power budget** (SR20 and ST20, M1 p.800 and p.805, READ): the CPU supplies 1400 mA at 5 V DC to the expansion bus and 300 mA of 24 V DC sensor power. The sensor supply is short-circuit protected and **not isolated** from CPU logic. Inrush is 9.3 A at 264 V AC (SR20) and 11.7 A at 28.8 V DC (ST20).
4. **Memory (firmware V2.7)**: 12 KB program, 8 KB V data, and up to 10 KB retentive (M1 p.800, READ). Firmware V2.8 raises SR20/ST20 V data to 12 KB and retentive memory to 12 KB (V28 section 7, READ). At power-down the CPU copies the retentive ranges to permanent memory, then restores them at power-up (M1 p.145, READ). No battery is needed for retention.
5. **Real-time clock**: backed up by a maintenance-free super capacitor for 7 days typical and 6 days minimum at 25 °C. Accuracy is ±120 s per month (M1 p.801, READ). The optional SB BA01 battery board takes a CR1025 cell and holds the clock for about 1 year (M1 p.888, READ). It uses the **only** signal-board slot.
6. **Execution speed**: 150 ns per Boolean instruction, 1.2 µs per word move, 3.6 µs per real-math instruction (M1 p.802 Table A-11, READ).
7. **High-speed counters** on SR20/ST20: 6 in total. Single phase: 4 at 200 kHz and 2 at 30 kHz. A/B quadrature: 2 at 100 kHz and 2 at 20 kHz (M1 p.801, p.806, READ). HSC clock inputs are I0.0-I0.3, I0.6/I0.7 and I1.0/I1.1 (M1 p.285, READ). At 4x evaluation, quadrature counting reaches 400 kHz (M1 p.285, READ).
8. **Pulse outputs**: the SR20/ST20 have 2 channels at 100 kHz (Q0.0, Q0.1). M1 says pulse output is "not recommended" on relay-output CPUs (M1 p.801 note 2 and p.307, READ). The ST20 0AA1 data sheet D3 says "3; 100 kHz", which conflicts with M1. The manual value (2) is used here.
9. **Relay outputs (SR20)**: dry contact, 5-30 V DC or 5-250 V AC, 2 A per point, 10 A per common, two commons of 4 outputs each (1L, 2L). Maximum switching rate is 1 Hz. Life is 10 million operations mechanical and 100,000 at rated load. Coil-to-contact isolation is 1500 V AC. There is no overload protection (M1 p.806-807, p.809, READ).
10. **Ethernet**: one RJ45 port, 10/100 Mbit/s, transformer-isolated to 1500 V AC. It supports S7 PUT/GET (8 client + 8 server connections), Open User Communication over TCP, UDP and ISO-on-TCP (8 active + 8 passive), Modbus TCP client/server through a library, and 8 HMI connections plus 1 programming-device connection (M1 p.803, p.510, READ). PROFINET IO controller (up to 8 devices, RT only, 1-512 ms send clock) needs firmware V2.4 or later. PROFINET I-Device needs V2.5 or later (M1 p.25-26, p.803-804; D1; READ). There is no IRT, no MRP and no isochronous mode (M1 p.803, READ).
11. **RS-485**: one onboard port. It supports PPI, Modbus RTU master/slave (library), USS (library) and freeport. System protocols run at 9.6, 19.2 and 187.5 kbit/s. Freeport runs at 1.2-115.2 kbit/s (M1 p.31, p.509-510, p.803, READ). **Isolation is contradictory in M1.** Section 9.6.5.1 says "The communication port of the S7-200 SMART CPU is not isolated" and limits a segment to 50 m without a repeater (p.498-499). Table A-13 lists 500 V AC isolation (p.803).
12. **Micro-SD (microSDHC, 4-16 GB, FAT32)**: used as a program transfer card, a reset-to-factory-defaults card, or a firmware update card for the CPU, its expansion modules and its signal boards. The CPU cannot go to RUN while a card is inserted (M1 p.91-94, READ).
13. **Mechanical**: mounts on a DIN rail or a panel (M4 screws), with removable terminal blocks and IP20 protection (M1 p.56-61, p.798, READ). Operating range is -20 to 60 °C horizontal and -20 to 50 °C vertical (M1 p.797, READ). The SR20 data sheet D1 gives a narrower 0-55 °C horizontal and 0-45 °C vertical, so the data sheets disagree with M1.
14. **Lifecycle**: the 0AA0 version is cancelled and the 0AA1 is its successor (EXTRACT, Industry Mall via search summary, PLM effective date given as 2021-10-01). Changes confirmed in Siemens documents: SR 0AA1 also accepts 77-138 V DC supply (D1 versus D2). Firmware V2.6 and later (web server, user web pages, Web API, interpolation motion) run only on 0AA1. 0AA0 cannot be upgraded to V2.6 or later, and 0AA1 cannot be downgraded (M1 p.22-24, READ).
15. **Software**: STEP 7-Micro/WIN SMART supports LAD, FBD and STL and runs on Windows 7 SP1 or Windows 10 (M1 p.32, READ). M1 lists an "Individual License (CD-ROM)" with article number 6ES7288-8SW01-0AA0 (p.954, READ). No Siemens price was found (NOT VERIFIED). Distributor street price for the SR20 0AA1 is roughly USD 134-221 (EXTRACT, dated 2026-12-16, distributor or marketplace prices, not Siemens list).

---

## 2. SR20 specification table (6ES7288-1SR20-0AA1 unless stated; ST20 = 6ES7288-1ST20-0AA1)

### 2.1 Power

| Parameter | Value | Label | Source |
|---|---|---|---|
| Supply voltage, SR20 | 85-264 V AC, 47-63 Hz; also 77-138 V DC (110 V DC rated) | READ | M1 p.799 Table A-7, p.804 Table A-14; D1 p.1 |
| Supply voltage, SR20 0AA0 | 85-264 V AC, 47-63 Hz only (no DC range listed) | READ | D2 p.1 |
| Supply voltage, ST20 | 20.4-28.8 V DC (24 V rated) | READ | M1 p.804; D3 p.1 |
| Input current, SR20, CPU only at max. load | 210 mA at 120 V AC and 120 mA at 240 V AC (with 300 mA sensor output); 90 mA and 60 mA without it; 120 mA at 110 V DC | READ | M1 p.804 Table A-14 |
| Input current, SR20, CPU with all expansion at max. load | 290 mA at 120 V AC; 170 mA at 240 V AC; 207 mA at 110 V DC | READ | M1 p.804 |
| Input current, ST20 | 160 mA (CPU only, without sensor load), 430 mA (with 300 mA sensor load), 720 mA (all expansion) at 24 V DC | READ | M1 p.804 |
| Power dissipation | SR20 14 W; ST20 20 W | READ | M1 p.800 Table A-8 |
| Inrush current, max. | SR20 9.3 A at 264 V AC; ST20 11.7 A at 28.8 V DC | READ | M1 p.804; D1; D3 |
| Hold-up time | SR20 30 ms at 120 V AC, 200 ms at 240 V AC, 30 ms at 110 V DC; ST20 20 ms at 24 V DC | READ | M1 p.804 |
| Isolation, input power to logic (SR20) | 1500 V AC | READ | M1 p.805 |
| Internal fuse | 3 A, 250 V, slow blow, not user replaceable | READ | M1 p.805 |
| 24 V DC sensor supply | 20.4-28.8 V DC, 300 mA max., short-circuit protected, ripple < 1 V p-p, **not isolated** from CPU logic | READ | M1 p.805 Table A-15 |
| 5 V DC for expansion (EM bus) | 1400 mA max. | READ | M1 p.800; D1 ("1.4 A") |
| 5 V DC draw of signal boards | SB DT04 50 mA; SB AE01 50 mA; SB AQ01 15 mA; SB CM01 50 mA; SB BA01 18 mA | READ | M1 p.879, 881, 884, 885, 888 |

### 2.2 Digital inputs

| Parameter | Value | Label | Source |
|---|---|---|---|
| Count | 12 (I0.0-I0.7, I1.0-I1.3) | READ | M1 p.805, p.809 |
| Type | Sink/source, IEC Type 1 sink. ST20 exception: I0.0-I0.3 and I0.6-I0.7 are not IEC Type 1 | READ | M1 p.805 Table A-16 |
| Groups/commons | 1 isolation group, one common terminal 1M | READ | M1 p.805, p.809 Table A-21 |
| Rated voltage and current | 24 V DC at 4 mA nominal | READ | M1 p.805 |
| Max. continuous voltage / surge | 30 V DC / 35 V DC for 0.5 s | READ | M1 p.805 |
| Logic 1 (min.) | SR20: 15 V DC at 2.5 mA. ST20: I0.0-I0.3 and I0.6-I0.7 at 4 V DC at 8 mA; other inputs 15 V DC at 2.5 mA | READ | M1 p.805 |
| Logic 0 (max.) | SR20: 5 V DC at 1 mA. ST20: I0.0-I0.3 and I0.6-I0.7 at 1 V DC at 1 mA; other inputs 5 V DC at 1 mA | READ | M1 p.805 |
| Filter times | Selectable per channel on I0.0-I1.3: 0.2, 0.4, 0.8, 1.6, 3.2, 6.4, 12.8 µs or ms | READ | M1 p.806 |
| Filter times (data sheet wording) | 0.2-12.8 ms, "selectable in groups of four" | READ | D1 p.2 (conflicts with M1 "individually selectable") |
| Isolation, field to logic | 500 V AC for 1 minute | READ | M1 p.805 |
| Inputs on simultaneously | 12 | READ | M1 p.806 |
| HSC count, SR20/ST20 | 6 total | READ | M1 p.801 |
| HSC single phase | 4 at 200 kHz + 2 at 30 kHz | READ | M1 p.801, p.806; D1 |
| HSC A/B quadrature | 2 at 100 kHz + 2 at 20 kHz (1x). With 4x evaluation: 400 kHz (HSC0, HSC2), 80 kHz (HSC4, HSC5) | READ | M1 p.801, p.285 |
| HSC input assignment | HSC0 I0.0/I0.1/reset I0.4; HSC1 I0.1; HSC2 I0.2/I0.3/reset I0.5; HSC3 I0.3; HSC4 I0.6/I0.7/reset I1.2; HSC5 I1.0/I1.1/reset I1.3 | READ | M1 p.285 |
| HSC count on SR20 0AA0 data sheet | 4 (4 at 200 kHz single phase or 2 at 100 kHz A/B) | READ | D2 p.3. M1 p.28 says firmware V2.3 raised HSC count from 4 to 6 |
| Pulse catch inputs | 12 | READ | M1 p.801 |
| Edge interrupts | 4 rising + 4 falling (6 + 6 with optional signal board) | READ | M1 p.801 |
| Cable length | Shielded 500 m normal / 50 m HSC; unshielded 300 m normal | READ | M1 p.806 |

### 2.3 Outputs

| Parameter | Value | Label | Source |
|---|---|---|---|
| SR20 output type | 8 relays, dry contact | READ | M1 p.806 Table A-17 |
| Relay voltage range | 5-30 V DC or 5-250 V AC | READ | M1 p.806 |
| Current per contact | 2.0 A max. | READ | M1 p.806 |
| Current per common | 10.0 A max. | READ | M1 p.806 |
| Commons | 2 (1L for DQ a.0-a.3, 2L for DQ a.4-a.7). Note that M1 Table A-17 also says "Isolation groups 1" | READ | M1 p.809 Table A-21, p.807 |
| Lamp load | 30 W DC / 200 W AC | READ | M1 p.806 |
| Contact resistance | 0.2 Ω max. when new | READ | M1 p.806 |
| Surge current | 7 A with contacts closed | READ | M1 p.806 |
| Switching delay | 10 ms max. | READ | M1 p.807 |
| Max. switching frequency | 1 Hz | READ | M1 p.807; D1 |
| Mechanical life | 10,000,000 open/close cycles (no load) | READ | M1 p.807 |
| Electrical life | 100,000 open/close cycles at rated load. M1 also has a vendor curve (250 V AC / 30 V DC, resistive and inductive) | READ | M1 p.807, p.799 |
| Isolation | 1500 V AC for 1 min coil-to-contact; 750 V AC between open contacts; none coil-to-logic; 100 MΩ min. when new | READ | M1 p.807 |
| Inductive clamp | Not recommended (external suppression needed) | READ | M1 p.807 |
| Overload protection | No | READ | M1 p.807 |
| Outputs on simultaneously | 8 | READ | M1 p.807 |
| Output state in STOP | Last value or substitute value (default 0) | READ | M1 p.807 |
| ST20 output type | 8 solid-state MOSFET, sourcing, 20.4-28.8 V DC | READ | M1 p.806 |
| ST20 current | 0.5 A per point, 6 A per common, lamp 5 W, surge 8 A for 100 ms | READ | M1 p.806 |
| ST20 on-resistance / leakage | 0.6 Ω max. / 10 µA max. | READ | M1 p.806 |
| ST20 inductive clamp | L+ minus 48 V DC, 1 W dissipation | READ | M1 p.807 |
| ST20 switching delay | Qa.0-a.3: 1.0 µs on, 3.0 µs off. Qa.4-a.7: 50 µs on, 200 µs off | READ | M1 p.807 |
| ST20 overload protection | No | READ | M1 p.807 |
| ST20 isolation | 500 V AC for 1 min, field to logic | READ | M1 p.807 |
| Pulse outputs SR20/ST20 | 2 at 100 kHz (Q0.0, Q0.1). Full frequency on transistor outputs only; not recommended on relay CPUs | READ | M1 p.801 note 2, p.307 |
| Pulse outputs ST20 per data sheet | "3; 100 kHz Pulse Train Output" (conflicts with M1) | READ | D3 p.2 |
| Pulse output frequency range (motion wizard) | 20 Hz to 100 kHz | READ | C1 p.10 |

### 2.4 Memory, clock, performance

| Parameter | Value | Label | Source |
|---|---|---|---|
| Program memory | 12 KB | READ | M1 p.800 Table A-9; D1 |
| User data (V) | 8 KB (firmware up to V2.7); 12 KB with firmware V2.8 | READ | M1 p.800; V28 p.14 Table 1 |
| Retentive memory | 10 KB max. (up to V2.7); 12 KB with V2.8. Configurable over V, M, C current values and TONR current values | READ | M1 p.800-801 note 1, p.145; V28 p.14 Table 2 |
| Retentive address ranges, SR20 | VB0-VB8191, T0-T31 and T64-T95, C0-C255, MB0-MB31 | READ | M1 p.146 |
| How retention works | At power-down the CPU writes retentive ranges to permanent memory; at power-up it restores them. No battery needed. The memory technology is not named in M1. D1 lists memory as "DDR", "Flash: Yes" | READ | M1 p.145, p.91; D1 p.1 |
| Bit memory (M) / S / timers / counters | 256 bits M; 256 bits S; 192 TON/TOF + 64 TONR; 256 counters | READ | M1 p.800, p.802 |
| Program elements | 1 main, 128 subroutines, 128 interrupt routines; nesting 8 levels (4 from interrupt) | READ | M1 p.802 Table A-12 |
| Process image | 256 DI bits / 256 DQ bits; 56 AI words / 56 AQ words | READ | M1 p.800 |
| PID loops | 8 (up to V2.7); 16 with firmware V2.8 | READ | M1 p.22; V28 p.10 |
| Real-time clock | Yes; accuracy ±120 s per month | READ | M1 p.801 |
| RTC backup | 7 days typ., 6 days min. at 25 °C, maintenance-free super capacitor | READ | M1 p.801; C1 p.7 |
| Optional battery | SB BA01 battery board, CR1025 (3 V, 30 mAh, not included), hold-up about 1 year; low-battery LED and status bit | READ | M1 p.887-888 |
| Execution time, bit | 150 ns per instruction | READ | M1 p.802 Table A-11; D1 |
| Execution time, word | 1.2 µs per instruction (Move Word) | READ | M1 p.802; D1 |
| Execution time, real | 3.6 µs per instruction | READ | M1 p.802; D1 |
| Cyclic interrupts | 2 at 1 ms resolution | READ | M1 p.801 |

### 2.5 Mechanical and environmental

| Parameter | Value | Label | Source |
|---|---|---|---|
| Dimensions W x H x D | 90 x 100 x 81 mm | READ | M1 p.800; D1 p.4 |
| Weight | SR20 367.3 g; ST20 320 g | READ | M1 p.800; D1; D3 |
| Mounting | Standard DIN rail or panel (M4 or #8 pan-head screws, DIN clips in extended position) | READ | M1 p.56-57 |
| Terminals | Removable terminal block connectors (spare kits: 8-pin, 8-pin keyed, 12-pin, tin-plated) | READ | M1 p.61, p.955 Table F-1 |
| Operating temperature (M1) | -20 to 60 °C horizontal; -20 to 50 °C vertical; 95 % RH non-condensing | READ | M1 p.797 Table A-5 |
| Operating temperature (D1, SR20 0AA1) | Overall -20 to 60 °C, but horizontal 0-55 °C and vertical 0-45 °C (internally inconsistent) | READ | D1 p.4 |
| Operating temperature (0AA0 data sheets) | 0-55 °C horizontal, 0-45 °C vertical | READ | D2 p.4; D4 |
| Storage | -40 to 70 °C | READ | M1 p.797 |
| Altitude (operation) | -1000 to 2000 m | READ | M1 p.797 |
| Vibration | DIN rail: 3.5 mm 5-8.4 Hz, 1 g 8.4-150 Hz. Panel: 7.0 mm 5-8.5 Hz, 2 g 8.5-150 Hz | READ | M1 p.797 |
| Shock | 15 g, 11 ms, 6 shocks per axis | READ | M1 p.797 |
| Degree of protection | IP20 | READ | M1 p.798; D2 |
| Insulation | EN 61131-2; pollution degree 2; overvoltage category II; protection class II | READ | M1 p.798 |
| EMC | EN 61000-6-2 immunity, EN 61000-6-4 emission (Class A, industrial). Surge on DC lines needs external protection | READ | M1 p.796-797 |
| Certifications stated in M1 | CE (LVD and EMC directives, EN 61131-2) and UKCA | READ | M1 p.795-796 |
| EU/UK declaration | Declaration 3020 Rev. 11-2025 lists 6ES7288-1SR20-0AA1 for EMC, LVD, RoHS, UK-EMC, UK-LVD, UK-RoHS | EXTRACT | Search summary of Siemens China DoC (file could not be downloaded) |
| UL / cULus / KC / EAC / marine | None found in any Siemens document opened | NOT VERIFIED | -- |

### 2.6 Lifecycle, software and price

| Item | Value | Label | Source |
|---|---|---|---|
| 0AA0 status | Cancelled ("PLM effective date 2021-10-01"); successor 6ES7288-1SR20-0AA1 | EXTRACT | Industry Mall page 6ES72881SR200AA0, via search summary (page returned HTTP 403 when fetched) |
| What changed 0AA0 to 0AA1 (SR20) | 0AA1 adds 77-138 V DC supply range | READ | D1 versus D2 p.1; M1 p.799 |
| What changed 0AA0 to 0AA1 (firmware) | 0AA1 runs firmware V2.6, V2.7, V2.8 (web server, user web pages, Web API, 2D/3D interpolation, V2.8 memory increase). 0AA0 stops at V2.5 | READ | M1 p.22-25; V28 p.4 |
| Same between versions | Dimensions, weight, 12/8 KB memory, 150 ns / 1.2 µs / 3.6 µs, 300 mA sensor, 1.4 A EM bus, 9.3 A inrush | READ | D1, D2 |
| Data sheet differences (may be editing, not hardware) | 0AA0: 0-55 °C, RTC deviation "4 s/day", 4 HSC. 0AA1: -20 to 60 °C, "120 s/month", 6 HSC | READ | D2, D1 |
| Hardware product notice listing all 0AA0 to 0AA1 changes | Not found | NOT VERIFIED | -- |
| Programming software | STEP 7-Micro/WIN SMART; LAD, FBD, STL; Windows 7 SP1 / 10; at least 350 MB disk | READ | M1 p.32; C1 p.12 |
| Software licence article | STEP 7-Micro/WIN SMART Individual License (CD-ROM), 6ES7288-8SW01-0AA0 | READ | M1 p.954 |
| Software price / free download | No Siemens price found. Third-party pages describe a free download with regional limits | NOT VERIFIED / EXTRACT | -- |
| Software regional scope | "developed and sold for the Chinese and Indian markets" (Siemens forum, 2024) | EXTRACT | Search summary of support.industry.siemens.com forum post 1209434 |
| SR20 0AA1 street price | USD 200.51, "Sealed Surplus", 12 in stock; seller states it is **not** an authorized distributor | EXTRACT (distributor price, 2026-12-16) | plc-direct.com product page (opened) |
| SR20 0AA1 street price, other | eBay new USD 134.36 (US) and USD 221.54 (DE); Indian dealer INR 11,000 | EXTRACT (marketplace/dealer prices, 2026-12-16, undated listings) | Search summaries |
| Siemens list price | Hidden behind login ("Show prices") on Industry Mall | NOT VERIFIED | -- |

---

## 3. Family table (firmware V2.7 values, M1 unless stated; READ)

| CPU | Article (current) | On-board I/O | Supply | W x H x D (mm) | Weight | Power diss. | Program / V data / retentive | EM / SB | HSC (single phase; A/B) | Pulse outputs | Ethernet | Source |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| SR20 | 6ES7288-1SR20-0AA1 | 12 DI / 8 DQ relay | AC (+77-138 V DC) | 90 x 100 x 81 | 367.3 g | 14 W | 12 / 8 / 10 KB | 6 / 1 | 4x200 + 2x30 kHz; 2x100 + 2x20 kHz | 2 at 100 kHz (not recommended on relay) | Yes | p.800-807 |
| ST20 | 6ES7288-1ST20-0AA1 | 12 DI / 8 DQ transistor | 24 V DC | 90 x 100 x 81 | 320 g | 20 W | 12 / 8 / 10 KB | 6 / 1 | as SR20 | 2 at 100 kHz | Yes | p.800-807 |
| SR30 | 6ES7288-1SR30-0AA1 | 18 DI / 12 DQ relay | AC | 110 x 100 x 81 | 435 g | 14 W | 18 / 12 / 10 KB | 6 / 1 | 5x200 + 1x30 kHz; 3x100 + 1x20 kHz | "--" (Table A-25); 3 at 100 kHz (Table 1-3) | Yes | p.811-812, p.22 |
| ST30 | 6ES7288-1ST30-0AA1 | 18 DI / 12 DQ transistor | 24 V DC | 110 x 100 x 81 | 375 g | 12 W | 18 / 12 / 10 KB | 6 / 1 | as SR30 | 3 at 100 kHz | Yes | p.811-812 |
| SR40 | 6ES7288-1SR40-0AA1 | 24 DI / 16 DQ relay | AC | 125 x 100 x 81 | 441.3 g | 23 W | 24 / 16 / 10 KB | 6 / 1 | 4x200 + 2x30 kHz; 2x100 + 2x20 kHz | 3 at 100 kHz (not recommended on relay) | Yes | p.822-823 |
| ST40 | 6ES7288-1ST40-0AA1 | 24 DI / 16 DQ transistor | 24 V DC | 125 x 100 x 81 | 410.3 g | 18 W | 24 / 16 / 10 KB | 6 / 1 | as SR40 | 3 at 100 kHz | Yes | p.822-823 |
| SR60 | 6ES7288-1SR60-0AA1 | 36 DI / 24 DQ relay | AC | 175 x 100 x 81 | 611.5 g | 25 W | 30 / 20 / 10 KB | 6 / 1 | 4x200 + 2x30 kHz; 2x100 + 2x20 kHz | 3 at 100 kHz (not recommended on relay) | Yes | p.833-834 |
| ST60 | 6ES7288-1ST60-0AA1 | 36 DI / 24 DQ transistor | 24 V DC | 175 x 100 x 81 | 528.2 g | 20 W | 30 / 20 / 10 KB | 6 / 1 | as SR60 | 3 at 100 kHz (4 with firmware V2.8, V28 p.13) | Yes | p.833-834 |
| CR40 (older) | 6ES7288-1CR40-0AA0 | 24 DI / 16 DQ relay | AC | 125 x 100 x 81 | 486.2 g | 8 W | 12 / 8 / 2 KB | none | 4x100 kHz; 2x50 kHz | none | No | p.21, p.822-823 |
| CR60 (older) | 6ES7288-1CR60-0AA0 | 36 DI / 24 DQ relay | AC | 175 x 100 x 81 | 621.9 g | 10 W | 12 / 8 / 2 KB | none | 4x100 kHz; 2x50 kHz | none | No | p.21, p.833-834 |
| CR20s / CR30s / CR40s / CR60s | 6ES7288-1CRx0-0AA1 | 12/8, 18/12, 24/16, 36/24 relay | AC (CR20s also 77-138 V DC) | 90 / 110 / 125 / 175 x 100 x 81 | 363 / 424 / 475 / 605 g | 6 / 7 / 8 / 10 W | 12 / 8 / 2 KB | none | 4x100 kHz; 2x50 kHz | none | No (RS-485 only, no SD card, no RTC) | p.21, p.798, p.800-811 |

Common to all SR/ST models (M1, READ): 1400 mA at 5 V DC for the EM bus, 300 mA of 24 V DC sensor power, 8 PID loops (16 with V2.8), 150 ns per Boolean instruction, RTC with 7-day super-capacitor backup. With firmware V2.8, V data rises by 4 KB on every SR/ST size (12/16/20/24 KB) and retentive memory rises to 12 KB (V28 p.14, READ).

---

## 4. Signal boards and expansion

**Limits** (READ): Standard CPUs take up to **6 expansion modules** and **1 signal board** (M1 p.21-22, p.800-801). Compact CR/CRs CPUs take neither (M1 p.57). Expansion is also limited by the 1400 mA 5 V DC budget: "If the CPU power budget is exceeded, you may not be able to connect the maximum number of modules" (M1 p.53-54). A 1 m I/O expansion cable (6ES7288-6EC01-0AA0) is available (M1 p.892).

**Signal boards** (all 35 x 52.2 x 16 mm; M1 Appendix A.6-A.9 and p.954; READ):

| SB | Article | One-line function | Key limits |
|---|---|---|---|
| SB DT04 | 6ES7288-5DT04-0AA0 | 2 DI 24 V DC (sink) + 2 DQ MOSFET 0.5 A | 1 A per common; 500 V AC isolation; DQ delay 2 µs on / 10 µs off (p.879-880) |
| SB AE01 | 6ES7288-5AE01-0AA0 | 1 analog input: ±10 V, ±5 V, ±2.5 V or 0-20 mA | 11 bits + sign; ±0.3 % at 25 °C; **no isolation** (p.881-882) |
| SB AQ01 | 6ES7288-5AQ01-0AA0 | 1 analog output: ±10 V or 0-20 mA | 11 bits + sign; ±0.5 % at 25 °C; **no isolation**; cable max. 10 m (p.884) |
| SB CM01 | 6ES7288-5CM01-0AA0 | Second serial port, RS-485 or RS-232 selectable in software | **No isolation** (RS-485 and RS-232 to logic: "None"); 50 m RS-485 without isolated repeater; RS-232 10 m (p.885-886) |
| SB BA01 | 6ES7288-5BA01-0AA0 | Battery board for long-term RTC backup | CR1025 cell (not included), about 1 year; low-battery LED and status bit (p.887-888) |

**Expansion modules (EM)** (M1 p.29, p.953-954; READ):
- **Digital**: EM DE08 (8 DI), EM DE16 (16 DI), EM DT08 (8 DQ transistor), EM DR08 (8 DQ relay), EM QT16 (16 DQ transistor), EM QR16 (16 DQ relay), EM DT16 (8 DI / 8 DQ transistor), EM DR16 (8 DI / 8 DQ relay), EM DT32 (16 DI / 16 DQ transistor), EM DR32 (16 DI / 16 DQ relay).
- **Analog**: EM AE04 (4 AI), EM AE08 (8 AI), EM AQ02 (2 AQ), EM AQ04 (4 AQ), EM AM03 (2 AI / 1 AQ), EM AM06 (4 AI / 2 AQ), EM AR02 (2 RTD), EM AR04 (4 RTD), EM AT04 (4 thermocouple).
- **Communication**: EM DP01 (6ES7288-7DP01-0AA0), a PROFIBUS DP **slave** and MPI slave at 9.6 kbit/s to 12 Mbit/s (M1 p.889). The CPU cannot be a PROFIBUS master.
- The catalogue gives maximum I/O with expansion as 216 (SR20/ST20) up to 256 (SR60/ST60), and up to 49 analog channels (C1 p.6, READ).

---

## 5. Communication (SR20/ST20; READ unless stated)

| Item | Value | Source |
|---|---|---|
| Ports on CPU | 1 Ethernet (RJ45, labelled PROFINET LAN) + 1 RS-485. A second serial port is possible with SB CM01. Catalogue: up to 4 ports with SB CM01 and EM DP01 | M1 p.803; C1 p.9 |
| Ethernet physical layer | 10/100 Mbit/s, auto-negotiation, auto-crossing, transformer-isolated 1500 V AC (type test only), CAT5e shielded | M1 p.798, p.803; D1 p.3 |
| Programming device | 1 Ethernet + 1 serial connection. Programming over standard Ethernet cable | M1 p.803; C1 p.4 |
| HMI connections | 8 over Ethernet; 4 per serial port | M1 p.803 |
| S7 communication (PUT/GET) | 8 client + 8 server connections | M1 p.803 |
| Open User Communication | TCP, UDP, ISO-on-TCP; 8 active + 8 passive connections | M1 p.510, p.803 |
| Modbus TCP | Client and server, through a Siemens library (since V2.4) | M1 p.27, p.510 |
| PROFINET IO controller | Up to 8 devices, 64 modules, 128 bytes in and out per device; RT with 1-512 ms send clock; since firmware V2.4 | M1 p.26, p.801-804; D1 p.3 |
| PROFINET I-Device | 128 bytes in / 128 bytes out; since firmware V2.5 | M1 p.25, p.801; D1 p.3 |
| Not supported | IRT, MRP, isochronous mode, PROFIenergy | M1 p.803 |
| Web server | Since firmware V2.6 (0AA1 only); user web pages and Web API since V2.7 | M1 p.22-24 |
| RS-485 protocols | PPI, Modbus RTU master/slave (library), USS (library), freeport (XMT/RCV) | M1 p.31, p.509-510; C1 p.9 |
| RS-485 baud rates | System protocols: 9.6, 19.2, 187.5 kbit/s. Freeport: 1.2-115.2 kbit/s | M1 p.803 |
| RS-485 isolation | **Contradictory.** p.498: "The communication port of the S7-200 SMART CPU is not isolated. Consider using an RS485 repeater." p.499: max. 50 m without isolator or repeater. p.803 Table A-13: 500 V AC / 707 V DC to chassis and to logic common | M1 p.498-499, p.803 |
| Security of protocols | M1 warns that Modbus RTU, OUC and USS "have no security features" | M1 p.511 |
| PROFIBUS | Only as DP slave through EM DP01 | M1 p.889; D1 ("via CM DP module") |

---

## 6. Weaknesses and limits a competitor could improve on (evidence-based only)

1. **Single Ethernet port, no switch, no ring redundancy.** One RJ45 port; MRP, IRT and isochronous mode are "No" (M1 p.803). A two-port design with an integrated switch and MRP would allow line topologies and redundancy without an external switch.
2. **Small PROFINET controller scope.** Max. 8 IO devices and 128 bytes per device (M1 p.801). A competitor could support more devices and larger payloads.
3. **RS-485 isolation is weak or unclear.** The manual says the CPU port is not isolated and limits it to 50 m without a repeater (M1 p.498-499). The SB CM01 is listed with no isolation (M1 p.886). A fully isolated RS-485 port rated for 1000 m would be a clear advantage. Note: Table A-13 (p.803) claims 500 V AC, so this point should be phrased carefully.
4. **Relay output limits.** 1 Hz max. switching, 100,000 operations at rated load, no internal suppression ("Inductive clamp: not recommended"), no overload protection (M1 p.807). Pulse output is not recommended on relay CPUs (M1 p.801). No relay derating curve versus temperature was found in M1, so derating is not claimed here.
5. **Battery backup costs the only expansion slot.** The SB BA01 occupies the single signal-board slot (M1 p.887), so a user cannot have both long-term RTC backup and a second serial port or extra I/O. Without it the RTC holds only 7 days typical / 6 days minimum (M1 p.801). An on-board coin cell or longer super-capacitor hold-up would remove this trade-off.
6. **Small memory.** 12 KB program and 8 KB data on the SR20 (12 KB data with V2.8) (M1 p.800; V28 p.14). Modern MCUs allow much larger memories at little cost.
7. **Non-isolated sensor supply and analog signal boards.** 24 V DC sensor supply is "Not isolated" from CPU logic (M1 p.805). SB AE01 and SB AQ01 have no isolation and only 11 bits + sign (M1 p.882, p.884). All non-isolated M terminals must share one reference (M1 p.54).
8. **No output short-circuit protection on ST20 transistor outputs** ("Overload protection: No", M1 p.806-807). Protected high-side switches with diagnostics would be an improvement.
9. **Limited 5 V expansion budget.** 1400 mA at 5 V DC shared by up to 6 EMs and 1 SB; exceeding it reduces the usable module count (M1 p.53-54).
10. **Temperature range is inconsistent across documents.** M1 says -20 to 60 °C horizontal; the SR20 data sheet gives 0-55 °C horizontal and 0-45 °C vertical (M1 p.797; D1 p.4). A competitor with one clear rating (for example -20 to 60 °C in any orientation) would be easier to specify.
11. **Old programming languages only, Windows only.** LAD, FBD and STL; no IEC 61131-3 Structured Text or SFC; Windows 7 SP1 / 10 (M1 p.32). A Siemens forum post says the SMART software is developed and sold for the Chinese and Indian markets (EXTRACT).
12. **Basic certification set in M1.** Only CE and UKCA are stated in the V2.7 general specifications (M1 p.795-796). UL/cULus status was not found (NOT VERIFIED). This is a gap in evidence, not proof that UL approval is missing.
13. **No forward firmware path for 0AA0.** 0AA0 units cannot run V2.6 or later; 0AA1 cannot be downgraded (M1 p.22-24). Installed 0AA0 units cannot get the web server or later security updates.

---

## 7. Sources

Siemens documents opened in this session (text extracted locally with PyMuPDF):

- **M1**: SIMATIC S7-200 SMART System Manual V2.7, 08/2022, A5E03822230-AK. https://assets.new.siemens.com/siemens/assets/api/uuid:5687bd75-3934-43a1-838b-e3b18a4d19c8/s7-200-smart-system-manual-en-us-2-.pdf
- **D1**: Siemens data sheet 6ES7288-1SR20-0AA1, generated 7/21/2022 ("© Copyright Siemens"). Copy hosted by a third party: https://icdn.tradew.com/file/201606/1569362/pdf/8152346.pdf
- **D2**: Siemens data sheet 6ES7288-1SR20-0AA0, generated 07/25/2018. Third-party host: https://icdn.tradew.com/file/201606/1569362/pdf/8152345.pdf
- **D3**: Siemens data sheet 6ES7288-1ST20-0AA1, generated 7/28/2022. Third-party host: https://icdn.tradew.com/file/201606/1569362/pdf/8152348.pdf
- **D4**: Siemens data sheet 6ES7288-1ST20-0AA0, generated 09/26/2018. Third-party host: https://icdn.tradew.com/file/201606/1569362/pdf/8152347.pdf
- (Opened, header only) Siemens data sheet 6ES7288-1CR20-0AA1: https://icdn.tradew.com/file/201606/1569362/pdf/8152344.pdf
- **C1**: Siemens S7-200 SMART Programmable Controllers product sample, 09.2020. https://assets.new.siemens.com/siemens/assets/api/uuid:05c63889-d3df-4b0b-b35e-8c6fd2bcc649/s7-200-smart-catalogue.pdf
- **V28**: SIMATIC S7-200 SMART V2.8 new features overview (Chinese), V1.0, 09/2023. https://assets.new.siemens.com/siemens/assets/api/uuid:25e48f98-9509-42e1-9052-565bcf2fa099/s7-200-smart-v2-8-new-features-overview.pdf

Sources not opened or not Siemens (EXTRACT only):

- Siemens Industry Mall, 6ES7288-1SR20-0AA0 (HTTP 403 when fetched; seen in search summary): https://mall.industry.siemens.com/mall/en/cn/Catalog/Product/6ES72881SR200AA0
- Siemens EU/UK declaration of conformity 3020 Rev. 11-2025 (download failed; seen in search summary): https://w2.siemens.com.cn/smart/file/3020-Rev_11-2025.pdf
- Siemens forum post on Micro/WIN and Micro/WIN SMART availability (search summary): https://support.industry.siemens.com/forum/hn/en/post/1209434
- PLC Direct product page (opened; third party, not an authorized distributor): https://plc-direct.com/products/6es7288-1sr20-0aa1
- eBay listings (search summary): https://www.ebay.com/itm/405955982012 and https://www.ebay.de/itm/157218915999
- Indian dealer listing (search summary): https://www.aajjo.com/product/siemens-s7-200-smart-sr20-plc-in-ahmedabad-scalar-automation
