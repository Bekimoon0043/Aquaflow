# RE-09 Evidence note: 36 DI / 24 DQ class (CPU SR60 / ST60) and components for a 60-point compact controller

| Field | Value |
|---|---|
| Document ID | LCP-RE-009 |
| Version | 0.1 |
| Date | 2026-12-16 |
| Responsible role | Electronics Engineer |
| Status | DRAFT for engineering review |
| Related documents | RE-07 (S7-200 SMART family, SR20), RE-08 (compact controller components), LCP-DP-002 |
| Revision history | 0.1, 2026-12-16: first issue |

**Scope.** This note adds only what RE-07 and RE-08 do not already contain. RE-07 already has the SR60/ST60 row of the family table: dimensions 175 x 100 x 81 mm, weight, 25 W / 20 W dissipation, 30 / 20 / 10 KB memory, 6 HSC, 3 PTO, and the V2.8 changes. RE-08 already covers the IRM-15/20/30, ISO1211, ISO1228, TPS274C65 and the Finder 34.51 contact/coil data.

**Labels** (same rules as RE-07/RE-08): **READ** = in a manufacturer document opened in this session. **EXTRACT** = distributor page, search summary or third party. **NOT VERIFIED** = no usable source found. Prices are Digi-Key USD, read 2026-12-16, and labelled EXTRACT (distributor price).

**Source codes** (URLs in section 4): **M1** = S7-200 SMART System Manual V2.7, A5E03822230-AK (printed page = PDF page in the A.2.4 section). **MW45 / MW60** = MEAN WELL IRM-45 / IRM-60 spec sheets (file date 2025-11-21). **RC60** = RECOM RACM60-K data sheet Rev. 7-2025. **TI1** = TI ISO121x data sheet SLLSEY7G (Feb 2025). **TI5** = TI TPS272C45 data sheet SLVSF24C (May 2023). **TI3** = TPS274C65 (see RE-08). **ST2** = ST VNI8200XP data sheet DS11044 Rev 7 (Jul 2025). **FI1** = Finder 34 series catalogue II-2026. **DK** = Digi-Key product pages.

---

## 1. Findings table

### 1.1 Siemens CPU SR60 (6ES7288-1SR60-0AA1) and ST60 (6ES7288-1ST60-0AA1)

| # | Item | SR60 | ST60 | Label | Source |
|---|---|---|---|---|---|
| A1.1 | DI count / commons | 36 inputs, **1 isolation group, 1 common (1M)**. DIa..DIe are only byte labels (a.0-a.7, b.0-b.7, c.0-c.7, d.0-d.7, e.0-e.3), not separate commons. X10 pin 1 = 1M; no other M terminal on the DI connectors | Same: 36 inputs, 1 group, 1M | READ | M1 p.839 Table A-64; p.841-843 Tables A-67/A-69 (pinout) |
| A1.2 | DI type | Sink/source, IEC Type 1 sink | Sink/source, IEC Type 1 sink **except I0.0-I0.3** (fast inputs: logic 1 = 4 V DC at 8 mA, logic 0 = 1 V DC at 1 mA) | READ | M1 p.839 |
| A1.3 | DI current | 24 V DC at 4 mA nominal; "4 mA/input used" in the power budget. Logic 1 ≥ 15 V at 2.5 mA, logic 0 ≤ 5 V at 1 mA. 30 V DC continuous, 35 V for 0.5 s | as SR60 (except I0.0-I0.3 above) | READ | M1 p.833 Table A-56; p.839 |
| A1.4 | DI isolation | 500 V AC for 1 minute, field to logic | same | READ | M1 p.839 |
| A1.5 | DI filters | Full set (0.2-12.8 µs or 0.2-12.8 ms) only on I0.0-I1.5 (14 points). **I1.6 and up: only 0, 6.4 or 12.8 ms** | same | READ | M1 p.839 |
| A1.6 | Pulse-catch inputs | 14 | 14 | READ | M1 p.834 Table A-57 |
| A1.7 | DI cable | Shielded 500 m normal / 50 m HSC; unshielded 300 m | I0.0-I0.3 **shielded only** (500 m / 50 m HSC); others shielded 500 m, unshielded 300 m | READ | M1 p.839 |
| A2.1 | Relay outputs: commons | **6 commons (1L..6L), 4 outputs each**: 1L = a.0-a.3, 2L = a.4-a.7, 3L = b.0-b.3, 4L = b.4-b.7, 5L = c.0-c.3, 6L = c.4-c.7. "Isolation groups: 6" | -- | READ | M1 p.840 Table A-65; p.842-843 Table A-69 |
| A2.2 | Relay current | 2 A per point, **10 A per common**, lamp 30 W DC / 200 W AC, surge 7 A, 0.2 Ω max new | -- | READ | M1 p.840 |
| A2.3 | Relay rating | Dry contact, 5-30 V DC or 5-250 V AC. Isolation 1500 V AC coil-to-contact, none coil-to-logic, 750 V AC open contacts | -- | READ | M1 p.840 |
| A2.4 | Relay switching / life | 10 ms switching delay; **1 Hz max**; 10,000,000 mechanical; **100,000 at rated load**; no overload protection; all 24 may be on at once | -- | READ | M1 p.840 |
| A2.5 | DQ cable | Shielded 500 m, **unshielded 150 m** | same | READ | M1 p.840 |
| A3.1 | ST60 outputs: groups | -- | 24 MOSFET sourcing, **3 isolation groups of 8**: 2L+/2M = a.0-a.7, 3L+/3M = b.0-b.7, 4L+/4M = c.0-c.7 | READ | M1 p.840; p.841-842 Table A-67 |
| A3.2 | ST60 current | -- | **0.5 A per point, 6 A per common** (8 points, so 0.75 A/point average if all on), lamp 5 W, surge 8 A for 100 ms, 0.6 Ω max, 10 µA leakage, no overload protection | READ | M1 p.840 |
| A3.3 | ST60 switching | -- | Qa.0-Qa.3: 1.0 µs on / 3.0 µs off. Qa.4-Qc.7: 50 µs on / 200 µs off. Clamp L+ minus 48 V, 1 W. Isolation 500 V AC | READ | M1 p.840 |
| A3.4 | Pulse outputs | 3 at 100 kHz, "not recommended" on relay CPUs | **3 at 100 kHz on Q0.0, Q0.1 and Q0.3** (4 with firmware V2.8, see RE-07) | READ | M1 p.834 note 2; p.307 |
| A4.1 | Supply range | **85-264 V AC, 47-63 Hz, and 77-138 V DC** (Table A-7: AC/DC/Relay rated "120/240 V AC" and "110 V DC"). So the "120-240VAC/110VDC" rating label is **consistent with M1**. The pinout labels the terminals only "L1 / N 120-240 V AC" | 20.4-28.8 V DC | READ | M1 p.799 Table A-7; p.837 Table A-62; p.843 Table A-69 |
| A4.2 | Input current (CPU only) | 160 mA / 280 mA at 120 V AC (without / with 300 mA sensor load); 90 / 160 mA at 240 V AC; **73 / 150 mA at 110 V DC** | 220 mA without / 500 mA with sensor load at 24 V DC | READ | M1 p.838 Table A-62 |
| A4.3 | Input current (all expansion) | 370 mA at 120 V AC, 220 mA at 240 V AC, 234 mA at 110 V DC | 710 mA at 24 V DC | READ | M1 p.838 |
| A4.4 | Hold-up | 30 ms at 120 V AC, 200 ms at 240 V AC, 30 ms at 110 V DC | 20 ms at 24 V DC | READ | M1 p.838 |
| A4.5 | Inrush | **16.3 A at 264 V** (table prints "V DC", obviously AC) | **11.5 A at 28.8 V DC** | READ | M1 p.838 |
| A4.6 | Other supply data | Isolation input to logic 1500 V AC; ground leakage 0.5 mA; internal fuse 3 A 250 V slow-blow, not replaceable | isolation input to logic: **None**; same fuse | READ | M1 p.838 |
| A4.7 | Sensor supply | 20.4-28.8 V DC, **300 mA max**, < 1 V p-p ripple, not isolated from logic | same | READ | M1 p.833, p.838 Table A-63 |
| A4.8 | 5 V bus budget | 1400 mA max. | same | READ | M1 p.833 |
| A4.9 | Power dissipation | 25 W | 20 W | READ | M1 p.833 (also in RE-07) |
| A5.1 | Memory / HSC / PTO | Already in RE-07 (30 KB program, 20 KB V, 10 KB retentive; 6 HSC; 3 PTO). New here: retentive V range on SR60/ST60 is **VB0-VB20479** (whole V area selectable, but max 10 KB retentive) | same | READ | M1 p.145-146 |
| A5.2 | Interrupt events | 0-13 and 16-44 on all SR/ST models | same | READ | M1 p.339 |
| A5.3 | Siemens SR60/ST60 data sheets (temperature range, approvals) | Not opened in this session | -- | NOT VERIFIED | -- |

Derived (not stated by Siemens): 36 inputs x 4 mA = 144 mA, so the 300 mA sensor supply can feed all inputs plus about 150 mA of sensors. SR60 relay common: 4 x 2 A = 8 A < 10 A, so a common is never the limit. ST60 common: 8 x 0.5 A = 4 A < 6 A.

### 1.2 Power supply modules

| Parameter | IRM-45-24 | IRM-60-24 | RECOM RACM60-24SK/OF/PCB (alternative) | Label | Source |
|---|---|---|---|---|---|
| Output | 24 V 1.9 A, 45.6 W | 24 V 2.5 A, 60 W | 24 V 2.5 A, 60 W | READ | MW45/MW60 p.2; RC60 p.1 |
| Dimensions (L x W x H) | **87 x 52 x 29.5 mm** (PCB); 109 x 52 x 33.5 mm (ST screw version) | **87 x 52 x 29.5 mm** (same case "IRM60" as IRM-45) | 78.4 x 53.0 x 35.4 mm (/OF/PCB, open frame); /OF 78.4 x 53 x 31.5 | READ | MW45/MW60 p.2, p.4; RC60 p.8 |
| Weight | 0.195 kg | 0.195 kg | n/a | READ | MW |
| Efficiency 230 Vac | **89.5 %** | **90 %** | 90 % | READ | MW p.2; RC60 p.1 (230 VAC, full load) |
| Efficiency 115 Vac | Not given in spec sheet | Not given in spec sheet | Only as graph (not read) | NOT VERIFIED | -- |
| Derating vs ambient (horizontal) | 100 % to 50 °C; **75 % at 60 °C; 50 % at 70 °C**; 33 % at 80 °C; 25 % at 85 °C | 100 % to 50 °C; **75 % at 60 °C; 50 % at 70 °C**; 26 % at 80 °C; 15 % at 85 °C | 60 W to 55 °C (115-240 Vac), ~35 W at 75 °C, 18 W at 85 °C; at 100 Vac 60 W only to 45 °C. **≥ 10 % extra derating if mounted vertical or upside-down** | READ (graph) | MW45/MW60 p.3; RC60 p.5, p.14 |
| Usable power at 50 / 60 / 70 °C | 45.6 / 34.2 / 22.8 W | 60 / 45 / 30 W | 60 / ≈ 54 / ≈ 41 W (interpolated) | Calculated from READ curve | this note |
| Derating vs input | 80 % at 85 Vac rising to 100 % at 100 Vac | same | 80 % at 80 Vac to 100 % at 90 Vac | READ | MW p.3; RC60 p.5 |
| Input | 85-305 Vac, 47-440 Hz (no DC range listed) | same | 80-264 Vac (305 Vac on /277 version) | READ | MW p.2; RC60 p.1 |
| Inrush (cold) | 30 A / 115 Vac, 60 A / 230 Vac | same | n/a | READ | MW p.2 |
| Hold-up | 50 ms / 230 Vac, 12 ms / 115 Vac | same | n/a | READ | MW p.2 |
| Leakage | < 0.25 mA / 277 Vac | same | n/a | READ | MW p.2 |
| Approvals | IEC/UL 62368-1, TUV EN 62368-1, EN 60335-1, IEC/EN 61558-1/-2-16, EAC, BSMI; OVC III (62368/61558), OVC II (60335). **No IEC 61010-1** | same | IEC/EN 62368-1 (CB), IEC 61558-1/-2-16, IEC/EN 60335-1, ANSI/AAMI ES60601-1 (2 MOPP), EN 60601-1-2; 4 kVAC isolation | READ | MW p.2; RC60 p.1, p.6 |
| Fuse | **Not stated.** The block diagram shows EMI filter then rectifier with no fuse. The spec sheet points to an installation manual (meanwell.com/manual.html), which could not be found at a direct URL | **Internal T3.15 A slow-blow** | NOT VERIFIED (IRM) / READ (RACM) | MW p.3-4; RC60 p.4 |
| Price (Digi-Key) | $14.40 (1), $13.10 (10), $12.80 (25); 881 in stock; 17 wk | $15.40 (1), $14.00 (10), $13.60 (25); 5,864 in stock; 17 wk | $29.30 (1), $26.24 (10), $23.99 (100); 0 stock, 26 wk | EXTRACT (DK) | DK |

**No smaller PCB-mount 60 W module was found.** The IRM-45 and IRM-60 share the same 87 x 52 mm case, so the IRM-45 saves no board area. The RACM60 /OF/PCB takes about 8 % less area but is 6 mm taller, open frame, twice the price and out of stock. Its advantage is thermal: about 54 W at 60 °C against 45 W. Other candidates (Mornsun, XP Power, Hi-Link) were not checked (NOT VERIFIED).

### 1.3 Digital inputs: TI ISO1212 compared with ISO1211

| Parameter | ISO1212 | ISO1211 (from RE-08) | Label | Source |
|---|---|---|---|---|
| Channels / package | **2 channels, SSOP-16 (DBQ) 4.90 x 3.90 mm** | 1 channel, SOIC-8 4.90 x 3.91 mm | READ | TI1 p.1 Device Information, Table 7-1 |
| Field supply | **Not needed** ("Eliminates the need for field-side power supply"; "No field-side power supply is required") | Not needed | READ | TI1 §1, §7.1 |
| Data rate | 4 Mbps | 4 Mbps (150 ns min. pulse, see RE-08) | READ | TI1 Table 7-1 |
| Field side | Each channel has its own SENSE, IN and FGND pins. Functional isolation **±60 V between the two channels** on the field side | -- | READ | TI1 pin table (Fig. 4-2), Abs. Max. "V(ISO,FUNC)" |
| Isolation | 2500 Vrms (UL 1577, 60 s; 3000 Vrms 1 s production), 3600 Vpk VIOTM, basic | same | READ | TI1 Table 7-1, Insulation Specifications |
| Input current | 2.2-2.47 mA Type 3; adjustable up to 6.5 mA | same | READ | TI1 §1 |
| Certifications listed | VDE 0884-17, UL 1577, IEC 60950-1, IEC 62368-1, **IEC 61010-1**, GB 4943.1 | same family | READ | TI1 §1 |
| Orderable | ISO1212DBQ (tube), ISO1212DBQR (reel); Active | ISO1211D / ISO1211DR | READ | TI1 Package Option Addendum |
| Price ISO1212DBQR (cut tape) | $1.33 (1), $0.963 (10), **$0.7717 (100)**, $0.6467 (reel 2500). 0 in stock, 2,500 due 2026-12-28 | ISO1211DR $0.737 (100), see RE-08 | EXTRACT (DK) | DK |
| Cost per channel at qty 100 | **≈ $0.39** | ≈ $0.74 | Calculated | this note |

### 1.4 Transistor outputs (20 channels considered)

| Parameter | TI TPS272C45 | TI TPS274C65 (RE-08) | ST VNI8200XP | Label | Source |
|---|---|---|---|---|---|
| Channels / package | 2, VQFN-24 (RHF) 5 x 4 mm | 4, VQFN-40 6 x 6 mm | **8**, PowerSSO-36 10.3 x 10.3 mm | READ | TI5 §1; ST2 p.1 |
| ICs for 20 outputs | 10 | 5 | 3 (24 channels, 4 spare) | Calculated | -- |
| Interface | **Parallel only**: EN1, EN2, DIA_EN, SEL, LATCH pins; analog SNS current-sense output (variant D has FLT1/FLT2). **No SPI** | **SPI only** | **SPI or parallel, selected by SEL2 pin** (SEL2 = L: parallel IN1-IN8; SEL2 = H: SPI up to 5 MHz, 8 or 16 bit, daisy chain, watchdog, OUT_EN) | READ | TI5 pin table; TI3; ST2 p.1, §"SPI/parallel selection mode" |
| Current per channel | **4.0 A one channel / 3.0 A both channels on, at 85 °C ambient**; current limit fixed 5.8 A or adjustable 0.7-4 A | 1.6 A all 4 on at 85 °C | **0.7 A** (VNI8200XP) or 1.0 A (VNI8200XP-32); short-circuit limit 0.7-1.1-1.7 A (min/typ/max) | READ | TI5 Elec. Char. "ILNOM"; ST2 p.1 and ILIM table |
| RDS(on) | 45 mΩ typ | 72 mΩ | 0.11 Ω at 25 °C, 0.2 Ω at 125 °C (0.5 A) | READ | TI5 §1; ST2 Table "RDS(on)" |
| PWM / switching | **fmax 1 kHz** (VS = 24 V, RL = 48 Ω); tON 25-65 µs, tOFF 40-80 µs | **fmax 1 kHz** | No maximum PWM frequency specified. td(on) 5 µs, tr 5 µs, td(off) 10 µs, tf 5 µs (typ., 0.5 A resistive) | READ / NOT VERIFIED (VNI PWM limit) | TI5 §7.7; ST2 Table 6 |
| Supply | VS 6-36 V; optional 3.3-5 V VDD (A variant needs it; B/C/D have internal regulator) | VS 6-36 V | 10.5-36 V; integrated 100 mA step-down DC-DC (can supply VREG and digital isolators) | READ | TI5 §1, variant table; ST2 p.1 |
| Galvanic isolation | None (needs external isolators) | None | None (needs external isolators) | READ | TI5; ST2 description |
| Price | TPS272C45ARHFR: $6.77 (1), $5.20 (10), **$4.38 (100)**, $3.83 (reel 3000); 6,099 in stock | TPS274C65ASRHAR: $4.70 (100) | VNI8200XP (tube): $12.15 (1), $9.50 (10), **$7.95 (147)**, $7.37 (1029); **0 in stock, no backorders ("constrained supply")** | EXTRACT (DK) | DK |
| IC cost for 20 outputs (qty-100 price) | 10 x 4.38 = **$43.8** | 5 x 4.70 = **$23.5** | 3 x 7.95 = **$23.9** | Calculated | -- |
| VNI8200XP-32 price | -- | -- | Not listed on Digi-Key search | NOT VERIFIED | -- |

### 1.5 Finder 34.51.7.024.0010 x 24 (relay version)

| Parameter | Value | Label | Source |
|---|---|---|---|
| Coil, 24 V | 3350 Ω, 7.1 mA, rated 0.17 W; operating range 16.8-36 V | READ | FI1 p.7 coil table (also RE-08) |
| Power lost to environment, per relay | **0.2 W without contact current; 0.5 W with rated current (6 A)** | READ | FI1 p.7 "Other data" |
| Recommended spacing on PCB | **≥ 5 mm between relays** | READ | FI1 p.7 |
| Coil range vs temperature (graph R34) | Max permitted coil voltage falls to about 1.5 x UN (36 V) at 85 °C; min pick-up rises to about 0.85-0.9 x UN at 85 °C | READ (graph, approximate) | FI1 p.7 R34 |
| 24 relays: coil power | 24 x 0.17 W = **4.1 W** (4.8 W using the 0.2 W heat figure) | Calculated | this note |
| 24 relays: worst-case heat | 24 x 0.5 W = **12 W** at 6 A each. At 2 A per contact (Siemens rating), contact loss scales with I², so about 0.2 + 0.3 x (2/6)² ≈ 0.23 W per relay, ≈ 5.6 W total (estimate) | Calculated / estimate | this note |
| Board length | 5 mm body + 5 mm gap = 10 mm pitch. One row of 24 needs about 235 mm, which is longer than a 175 mm housing, so use **2 rows of 12 (about 115 mm)** | Calculated | this note |
| Explicit thermal derating for groups of relays | Not stated in FI1 for the PCB relay (only "recommended distance") | NOT VERIFIED | -- |
| Price | $8.30 (1), $6.58 (100), see RE-08. 24 x 6.58 = **$158** | EXTRACT (DK) | RE-08 |

---

## 2. Design consequences for a 36 DI / 24 DQ compact controller

1. **DI grouping.** Siemens puts all 36 inputs on one common (1M), with 500 V AC isolation. Matching that needs no more than one 1M terminal. A better design uses **18 x ISO1212**. These cost about $14 at qty 100 against about $27 for 36 x ISO1211, and need no field supply. Each ISO1212 channel has its own FGND (±60 V between channels), so the board can offer 2-3 commons, for example 3 groups of 12, at no extra IC cost. ISO1228 (RE-08) is cheaper per board (5 ICs, about $14), but it needs AVCC, runs at only 1.5 Mbps, and is out of stock. Keep ISO1212 for at least I0.0-I0.3 (200 kHz HSC). Input heat: 36 x 24 V x 2.3 mA (Type 3) ≈ 2.0 W; at 4 mA ≈ 3.5 W. Add this to the thermal budget.
2. **Relay version (SR60 class).** Use 6 commons of 4 relays each, as Siemens does, with each common rated 10 A. The common terminal and PCB copper must carry 8-10 A. 24 Finder 34.51 relays draw 4.1 W of coil power and give up to 12 W of heat at full 6 A contact load. Place them in 2 rows of 12 with ≥ 5 mm gaps. Relay outputs will not support PTO, as Siemens also states.
3. **Transistor version (ST60 class).** Siemens uses 3 groups of 8 at 0.5 A per point and 6 A per common, with fast Qa.0-Qa.3 (1 µs). **3 x VNI8200XP** matches this grouping exactly: 8 channels per IC, 0.7 A with current limit, parallel or SPI interface, and a built-in DC-DC that can feed the isolators. However, Digi-Key shows 0 stock and does not accept backorders. **5 x TPS274C65** costs the same (about $24) but is SPI-only. 10 x TPS272C45 has parallel EN inputs and 3-4 A per channel, but costs about $44. **All three are limited to 1 kHz PWM (TI) or have no stated PWM limit (ST)**, so the 3-4 PTO channels at 100 kHz (Q0.0/Q0.1/Q0.3 equivalent) need separate fast discrete high-side stages. Parallel control across an isolation barrier needs one isolator channel per output. SPI needs only about 4-5, so prefer SPI for the slow outputs.
4. **Supply.** Siemens offers a 300 mA sensor supply and a 1.4 A 5 V bus. A matching budget is roughly: sensor 7.2 W + relay coils 4.1 W + DI 2-3.5 W + logic/Ethernet about 3-5 W + expansion bus 7 W, about 24-27 W. The relay version has no other 24 V load. **IRM-45-24 gives only 34 W at 60 °C and 23 W at 70 °C. IRM-60-24 gives 45 W / 30 W in the same 87 x 52 mm case at $1 more, so choose IRM-60-24.** If the housing ambient is 60-70 °C, RACM60-24SK/OF/PCB (about 54 W at 60 °C) is the thermal fallback, at about twice the price. Siemens' AC CPU also accepts 77-138 V DC. Neither IRM module lists a DC input range, so a 110 V DC option is **not** available with IRM-45/60 (NOT VERIFIED whether they run on DC). Fit an external slow-blow fuse and MOV before the IRM, because its fuse status is unknown.
5. **Things that remain open (NOT VERIFIED):** IRM efficiency at 115 Vac and its fuse requirement (installation manual not found); the VNI8200XP PWM limit and VNI8200XP-32 price; SR60/ST60 data-sheet temperature range and UL status; alternative small 60 W modules (Mornsun, XP Power).

---

## 3. Corrections and notes for other documents

- M1 Table A-62 prints the SR60 inrush as "16.3 A at 264 V DC". This is a typo for AC, since the DC range ends at 138 V.
- The rating-label text "SUPPLY 120-240VAC/110VDC" matches M1 Table A-7 ("120/240 V AC" and "110 V DC"). The terminal legend in M1 Table A-69 shows only "120 - 240 V AC".

---

## 4. Sources

| Code | Document | URL | Accessed |
|---|---|---|---|
| M1 | Siemens S7-200 SMART System Manual V2.7, 08/2022, A5E03822230-AK (p.145-146, 307, 339, 799, 833-843) | https://assets.new.siemens.com/siemens/assets/api/uuid:5687bd75-3934-43a1-838b-e3b18a4d19c8/s7-200-smart-system-manual-en-us-2-.pdf | 2026-12-16 |
| MW45 | MEAN WELL IRM-45 spec sheet (2025-11-21) | https://www.meanwell.com/Upload/PDF/IRM-45/IRM-45-SPEC.PDF | 2026-12-16 |
| MW60 | MEAN WELL IRM-60 spec sheet (2025-11-21) | https://www.meanwell.com/Upload/PDF/IRM-60/IRM-60-SPEC.PDF | 2026-12-16 |
| RC60 | RECOM RACM60-K data sheet Rev. 7-2025 | https://recom-power.com/pdf/Powerline_AC-DC/RACM60-K.pdf | 2026-12-16 |
| TI1 | TI ISO121x data sheet SLLSEY7G | https://www.ti.com/lit/ds/symlink/iso1212.pdf | 2026-12-16 |
| TI5 | TI TPS272C45 data sheet SLVSF24C | https://www.ti.com/lit/ds/symlink/tps272c45.pdf (local copy from earlier session) | 2026-12-16 |
| ST2 | ST VNI8200XP / VNI8200XP-32 data sheet DS11044 Rev 7 | https://www.st.com/resource/en/datasheet/vni8200xp.pdf | 2026-12-16 |
| FI1 | Finder 34 series catalogue II-2026 | https://cdn.findernet.com/app/uploads/S34EN.pdf | 2026-12-16 |
| DK | Digi-Key: IRM-45-24 https://www.digikey.com/en/products/detail/mean-well-usa-inc/IRM-45-24/7704680 ; IRM-60-24 https://www.digikey.com/en/products/detail/mean-well-usa-inc/IRM-60-24/7704690 ; ISO1212DBQR https://www.digikey.com/en/products/result?keywords=ISO1212DBQR ; TPS272C45ARHFR https://www.digikey.com/en/products/detail/texas-instruments/TPS272C45ARHFR/15904185 ; VNI8200XP https://www.digikey.com/en/products/detail/stmicroelectronics/VNI8200XP/5051462 ; RACM60-24SK/OF/PCB-T https://www.digikey.com/en/products/result?keywords=RACM60-24SK%2FOF%2FPCB-T | digikey.com | 2026-12-16 |
