# RE-08 Evidence note: key components for the compact DIN-rail controller (CPU with onboard I/O)

| Field | Value |
|---|---|
| Document ID | LCP-RE-008 |
| Version | 0.1 |
| Date | 2026-12-16 |
| Responsible role | Electronics Engineer |
| Status | DRAFT for engineering review |
| Related documents | RE-02, RE-06, LCP-DP-002 compact controller design package |
| Revision history | 0.1, 2026-12-16: first issue |

**Evidence labels**
- **READ**: the manufacturer's data sheet or product page was opened in this session. The value is quoted with source code and section or table.
- **EXTRACT**: seen only in a search-engine summary, a distributor page or a third-party copy. Check against the manufacturer document before freezing the design.
- **NOT VERIFIED**: no usable source was found in this session. Do not use for design or ordering.

**Source codes** (full URLs in section 5): MW15, MW20, MW30 = MEAN WELL spec sheets; MC1 = Microchip KSZ8863 data sheet; TI1 = ISO121x data sheet; TI2 = ISO1228 data sheet; TI3 = TPS274C65 data sheet; TI4 = ISOW14x2 data sheet; ST1 = STM32H562/563 data sheet; IF1 = Infineon FM25V02A data sheet; FI1 = Finder 34 series catalogue; DK = Digi-Key product pages (prices); WS = web-search summary.

**Access limits in this session.** analog.com, st.com product pages, ramxeed.com, eaton.com and phoenixcontact.com timed out or returned HTTP 403. Their values are EXTRACT only. Prices are distributor prices (Digi-Key, USD), read on 2026-12-16.

---

## 1. Findings summary

1. **The MEAN WELL IRM modules must be derated above 50 °C.** IRM-15, IRM-20 and IRM-30 all hold 100 % load up to 50 °C. They fall to about 75 % at 60 °C and 50 % at 70 °C (read from the curves, 230 Vac). Below 100 Vac (IRM-30) or 115 Vac (IRM-15/-20), they also derate down to 80 % at 85 Vac. Inside a sealed DIN housing at 55–60 °C ambient, the IRM-30-24 is good for about 23 W and the IRM-20-24 for about 16 W. The approvals are IEC/UL/EN 62368-1 and IEC/EN 61558-1/-2-16, with OVC III. **IEC 61010-1 is not listed.** The spec sheets say nothing about an external fuse (NOT VERIFIED).
2. **KSZ8863RLL is the commercial grade (0 to 70 °C).** The industrial part is **KSZ8863RLLI** (-40 to 85 °C). Both are Active at Digi-Key, but neither was in stock and the lead time is 33 weeks.
3. **ISO1211 runs at up to 4 Mbps (minimum pulse 150 ns), so 200 kHz is fine.** The limit at the terminal is the RC input filter, not the IC. It can be wired as a sinking or a sourcing input, and as a bidirectional input with a Schottky bridge (TI1 Figure 8-16). Isolation is 2500 Vrms (UL 1577) and 3600 Vpk VIOTM.
4. **ISO1228 runs at only 1.5 Mbps (minimum pulse 667 ns), which is still enough for 200 kHz.** It needs a **field-side supply AVCC**: 8.5–36 V in sink mode and 13–36 V in source mode. ISO1211 does not need one. It can be wired for sink or source, with one mode for all 8 channels.
5. **TPS274C65 is controlled by SPI only. It has no INx parallel inputs, and its rated maximum PWM is 1 kHz.** It cannot be used for fast pulse or PTO outputs above 1 kHz. An internal regulator generates the logic supply VDD from VS (24 V), or VDD can be fed externally at 3.0–5.5 V. It delivers 1.6 A per channel with all 4 channels on at 85 °C.
6. **STM32H563:** 2 MB flash, 640 KB SRAM, one 10/100 Ethernet MAC (MII/RMII), 2 FDCAN. The data sheet explicitly names TIM2/TIM5 (32-bit) and TIM3/TIM4 (16-bit) as quadrature-encoder capable. The temperature range depends on the suffix: "6" is -40 to 85 °C (LDO only) and "3" is -40 to 125 °C (SMPS only). ST's 10-year longevity listing for STM32H5 is EXTRACT only.
7. **VBAT current with RTC and LSE on, backup SRAM off, is typically 0.59 µA at 3.3 V and 25 °C (max 1.2 µA; 3.65 µA at 85 °C).** A 1 F / 3.0 V supercap leaks about 7 µA (EXTRACT), which is more than the RTC draws. Realistic backup is therefore days, not weeks (section 2.8). The Eaton TVH 1 F part is rated only to **65 °C**.
8. **FRAM FM25V02A:** 256 Kbit, SPI 40 MHz, 10^14 cycles, data retention 10 years at 85 °C, -40 to 85 °C.
9. **Finder 34.51.7.024.0010:** 6 A / 250 V AC, 170 mW coil, 6 kV impulse and 8 mm coil-contact distance (reinforced), 28 × 5 × 15 mm. Electrical life is 60,000 cycles at rated AC1 load. AC15 is 300 VA. DC1 breaking is 6 A at 24 V, 0.2 A at 110 V, 0.12 A at 220 V.
10. **ISOW1412 is a 500 kbps part, which is enough for DMX512 at 250 kbps.** Isolation is 5000 Vrms. ADM2587E (500 kbps, 2.5 kV) and ADM2867E (25 Mbps, 5.7 kV) are EXTRACT only.

---

## 2. Component tables

### 2.1 MEAN WELL IRM-15-24 / IRM-20-24 / IRM-30-24 (PCB-mount AC/DC)

| Parameter | Value | Label | Source |
|---|---|---|---|
| Orderable part numbers | IRM-15-24, IRM-20-24, IRM-30-24 (PCB pins). IRM-30-24ST is the screw-terminal version | READ | MW15/MW20/MW30 p.2 spec table |
| Input range | 85–305 Vac, 47–440 Hz; IRM-15/-20 also 120–430 Vdc | READ | MW15/20/30 p.2 "VOLTAGE RANGE" |
| Output | IRM-15-24: 24 V 0.63 A 15.12 W; IRM-20-24: 24 V 0.9 A 21.6 W; IRM-30-24: 24 V 1.3 A 31.2 W | READ | spec tables |
| Ripple and noise | 200 mVp-p (IRM-15/-20-24); 240 mVp-p (IRM-30-24) | READ | spec tables |
| Efficiency (typ., 230 Vac) | IRM-15-24: 83 %; IRM-20-24: 85 %; IRM-30-24: 88.5 % | READ | spec tables "EFFICIENCY" |
| Dimensions (L×W×H) | IRM-15 and IRM-20: 52.4 × 27.2 × 24 mm; IRM-30: 69.5 × 39 × 24 mm (ST version 91 × 39.5 × 28.5 mm) | READ | "DIMENSION" rows and mechanical drawing |
| Operating temperature | -30 to +85 °C, following the derating curve | READ | "WORKING TEMP." |
| Derating vs ambient (230 Vac, 24 V model) | 100 % to 50 °C; about 75 % at 60 °C; 50 % at 70 °C. Above 70 °C: IRM-30 20 % at 85 °C, IRM-15/-20 5 % at 85 °C | READ (values read from the graph) | MW15/20/30 p.3 "Derating Curve" |
| Usable power at 60 °C / 70 °C | IRM-15-24 ≈ 11.3 W / 7.6 W; IRM-20-24 ≈ 16.2 W / 10.8 W; IRM-30-24 ≈ 23.4 W / 15.6 W | Calculated from READ curve | this note |
| Derating vs input voltage | IRM-30: 80 % at 85 Vac rising to 100 % at 100 Vac. IRM-15/-20: 80 % at 85 Vac rising to 100 % at 115 Vac | READ (graph) | p.3 "Output Derating VS Input Voltage" |
| Withstand / isolation | I/P-O/P 4.2 kVac; 100 MΩ / 500 Vdc; Class II | READ | "WITHSTAND VOLTAGE", p.1 features |
| Safety approvals | IEC 62368-1, UL 62368-1, TUV BS EN/EN 62368-1, IEC/EN 61558-1/-2-16, EAC, BSMI. IRM-30 also lists BS EN/EN 60335-1. LPS | READ | "SAFETY STANDARDS" |
| IEC 61010-1 | Not listed on any of the three spec sheets | READ (absence) | "SAFETY STANDARDS" |
| Overvoltage category | OVC III up to 2000 m (IEC/EN 61558 and 62368-1) | READ | "OVER VOLTAGE CATEGORY" |
| EMC emission | EN 55032 Class B conducted and radiated; EN 61000-3-2 Class A; EN 61000-3-3 | READ | EMC table |
| EMC immunity | EN 55035, EN 61000-6-2; ESD L3, EFT L3, surge L4 (2 kV L-N), all criteria A | READ | EMC table |
| Leakage current | < 0.25 mA at 277 Vac | READ | spec table |
| Inrush (cold, 230 Vac) | IRM-15/-20: 40 A; IRM-30: 45 A | READ | "INRUSH CURRENT" |
| External fuse required? | Not stated in the spec sheets. The spec sheets refer to the installation manual, which was not opened | NOT VERIFIED | n/a |
| Lifecycle | Active at Digi-Key (all three) | EXTRACT | DK |
| Second source | Not checked in this session. Candidates to evaluate: RECOM RAC20/RAC30, Hi-Link, Mornsun LS/LH series | NOT VERIFIED | n/a |

### 2.2 Microchip KSZ8863RLL / KSZ8863RLLI (3-port switch, 2 PHYs, RMII)

| Parameter | Value | Label | Source |
|---|---|---|---|
| Orderable part numbers | KSZ8863RLL (0 to +70 °C), **KSZ8863RLLI (-40 to +85 °C)**, add -TR for tape and reel | READ | MC1 "Product Identification System" |
| Function | Integrated 3-port 10/100 managed switch: 3 MACs, 2 PHYs (10/100BASE-T/TX), 1 RMII port (port 3) | READ | MC1 p.1 Features; §1 |
| RMII clock | Can output a 50 MHz reference clock (REFCLKO_3) or take an external one | READ | MC1 §3 RMII |
| Management | SMI, MIIM, SPI and I2C register access; EEPROM/strap for unmanaged mode | READ | MC1 p.1 |
| Other features | 802.1Q VLAN (16 groups), 802.1p QoS, IGMP snooping, tail tag, port mirroring, LinkMD TDR, auto MDI-X, bypass when CPU sleeps | READ | MC1 p.1 |
| Supply | Single 3.3 V (internal 1.8 V LDO); VDDIO 1.8/2.5/3.3 V | READ | MC1 p.1, §5.2 |
| Package | 48-pin LQFP 7 × 7 mm, lead-free | READ | MC1 p.1, pin assignment |
| Operating temperature | Commercial 0 to +70 °C; industrial -40 to +85 °C (TJ max 125 °C, θJA 52.83 °C/W) | READ | MC1 §5.2 Operating Ratings |
| Lifecycle | Digi-Key: both RLL and RLLI Active; lead time 33 weeks; 0 stock | EXTRACT | DK |
| Alternative | LAN9303I-ABZJ: 3-port 10/100 managed switch, MII/RMII/Turbo MII, 56-QFN 8 × 8 mm, -40 to +85 °C | EXTRACT | WS (distributor listings) |
| Newer recommended replacement | Not found in this session (microchip.com returned 403) | NOT VERIFIED | n/a |

### 2.3 TI ISO1211 (1-ch isolated 24 V DI) and ISO1228 (8-ch isolated DI)

| Parameter | Value | Label | Source |
|---|---|---|---|
| ISO1211 orderable | ISO1211D (tube 75), ISO1211DR (reel); Active | READ | TI1 Package Option Addendum |
| ISO1211 max data rate | 4 Mbps; minimum pulse width 150 ns | READ | TI1 §1, Table 7-1, §6 Switching |
| ISO1211 propagation delay | tPLH 110 ns typ / 140 ns max; tPHL 10 ns typ / 15 ns max | READ | TI1 Switching Characteristics |
| ISO1211 isolation | VISO 2500 Vrms (UL 1577, 60 s); VIOTM 3600 Vpk; VIORM 566 Vpk; VIOWM 400 Vrms; VIOSM 4000 Vpk; basic insulation | READ | TI1 Insulation Specifications |
| ISO1211 input current | 2.2–2.47 mA (Type 3) with RSENSE = 562 Ω; up to about 5.5–7 mA with RSENSE = 200 Ω (Type 2). "Adjustable up to 6.5 mA" | READ | TI1 §1, Electrical Char. "CURRENT LIMIT" |
| ISO1211 field supply | Not needed ("Eliminates the need for field-side power supply") | READ | TI1 §1 |
| ISO1211 sink / source | Configurable as sourcing or sinking (TI1 §8.2.1, §8.2.2). Bidirectional input: ISO1212 two-channel circuit (Fig. 8-15), or ISO1211 with a low-cost Schottky bridge rectifier (Fig. 8-16) | READ | TI1 §8.2.3 |
| ISO1211 input range | ±60 V reverse-polarity protected; 9–300 V designs with external resistors; IEC 61131-2 Type 1/2/3 | READ | TI1 §1 |
| ISO1211 package / temperature | SOIC-8 (D); -40 to +125 °C; VCC1 2.25–5.5 V | READ | TI1 §1, addendum |
| ISO1228 orderable | ISO1228DFBR (reel 2500); Active; Production Data | READ | TI2 addendum, revision history |
| ISO1228 channels | 8 × Type 1/3 or 4 × Type 2 | READ | TI2 §1 |
| ISO1228 data rate | 1.5 Mbps; minimum pulse width 667 ns; programmable glitch filters | READ | TI2 §3 Description |
| ISO1228 isolation | VIOTM 4242 Vpk, VIORM 637 Vpk (VDE 0884-17); 3000 Vrms 1 min (UL 1577). The front page says "All Certifications Planned" | READ | TI2 §1 |
| ISO1228 interface | SPI (daisy chain, burst) or parallel outputs, selected with the COMM_SEL pin | READ | TI2 §1, pin functions |
| ISO1228 sink / source | Configurable sinking or sourcing with "minimal hardware change". The current limit is common to all channels (one RILIM) | READ | TI2 §3, §8 |
| ISO1228 field supply | **AVCC required**: 8.5–36 V (sink mode), 13–36 V (source mode). VCC1 1.71–5.5 V | READ | TI2 §1 |
| ISO1228 diagnostics | Wire-break (sink mode only), field-supply loss, CRC across the barrier | READ | TI2 §1 |
| ISO1228 package / temperature | SSOP-38 (DFB) 9.9 × 6.0 mm; -40 to +125 °C | READ | TI2 Package Information |
| Second source | Not checked (candidates: ADI MAX22190/MAX22192, Infineon ISO1H816G) | NOT VERIFIED | n/a |

### 2.4 STMicroelectronics STM32H563 (ZIT6 / VIT6)

| Parameter | Value | Label | Source |
|---|---|---|---|
| Orderable examples | STM32H563ZIT6 = 144 pins, 2 MB, LQFP144 20 × 20 mm, -40 to 85 °C. STM32H563VIT6 = 100 pins, LQFP100 14 × 14 mm | READ | ST1 §7 Ordering information; package list |
| Temperature suffix | 6 = -40 to 85 °C (LDO only); 7 = -40 to 105 °C (LDO only); 3 = -40 to 125 °C (SMPS only, "Q" pinout) | READ | ST1 §7 |
| Core | Cortex-M33 with TrustZone and FPU, 250 MHz, 375 DMIPS | READ | ST1 p.1 |
| Flash / RAM | Up to 2 MB flash with ECC, dual bank; 640 KB SRAM; 4 KB backup SRAM; 48 KB per bank of high-cycling data flash (100 k cycles) | READ | ST1 p.1 Memories |
| Ethernet | One MAC with DMA, MII or RMII, 10/100 Mbit/s, external PHY needed | READ | ST1 p.1; §3 ETH |
| FDCAN | Two FDCANs (ISO 11898-1:2015) | READ | ST1 p.1; §3 FDCAN |
| Timers | 18 × 16-bit and 2 × 32-bit timers. Quadrature encoder explicitly stated for TIM2, TIM5 (32-bit) and TIM3, TIM4 (16-bit). LPTIM encoder mode except LPTIM4. TIM1/TIM8 encoder mode not stated in the DS (check RM0481) | READ / NOT VERIFIED for TIM1/TIM8 | ST1 p.1; §3.33 |
| Supply | 1.71–3.6 V; VBAT 1.2–3.6 V | READ | ST1 p.1; §3 power |
| VBAT current, RTC + LSE on, backup SRAM off | Typ. at 25 °C: 0.45 µA (1.8 V), 0.46 µA (2.4 V), 0.48 µA (3.0 V), 0.59 µA (3.3 V). Max at 3.3 V: 1.2 µA (25 °C), 3.65 µA (85 °C), 7.5 µA (105 °C). With backup SRAM on: 1.84 µA typ at 3.3 V. LSE in medium-low drive. Values from characterization | READ | ST1 table "Typical and maximum current consumption in VBAT mode" (p.145) |
| VBAT charging | Internal VBAT battery-charging function available (resistor selectable) | READ (feature named) | ST1 §3 "VBAT battery charging" |
| Lifecycle | "Product in full production" (DS14258 Rev 6, May 2025); Digi-Key Active | READ / EXTRACT | ST1 p.1; DK |
| 10-year longevity | STM32H5 is on ST's rolling 10-year longevity list (ST community posts). The st.com longevity page timed out | EXTRACT | WS |
| Second source | No pin-compatible second source (single source) | n/a | n/a |

### 2.5 Retentive memory: FRAM

| Parameter | Value | Label | Source |
|---|---|---|---|
| Infineon FM25V02A orderable | FM25V02A-G, FM25V02A-GTR (SOIC-8); FM25V02A-DG, -DGTR (DFN-8) | READ | IF1 Ordering Information |
| FM25V02A size / interface | 256 Kbit (32K × 8), SPI mode 0/3, up to 40 MHz, no write delay | READ | IF1 p.1 |
| FM25V02A endurance | 10^14 read/write cycles | READ | IF1 "Data Retention and Endurance" |
| FM25V02A retention | 10 years at 85 °C, 38 years at 75 °C, 151 years at 65 °C | READ | IF1 "Data Retention and Endurance" |
| FM25V02A supply / temperature | 2.0–3.6 V; -40 to +85 °C; 2.5 mA active at 40 MHz | READ | IF1 p.1 |
| FM25V02A lifecycle | Digi-Key: Active | EXTRACT | DK |
| RAMXEED (ex Fujitsu) MB85RS256B | 256 Kbit SPI, 33 MHz (READ 25 MHz), 10^12 cycles, 10 years at 85 °C, -40 to +85 °C | EXTRACT | WS (ramxeed.com timed out) |
| RAMXEED MB85RS2MTA | 2 Mbit SPI, 40 MHz, 10^14 cycles (current DS), 10 years at 85 °C, -40 to +85 °C | EXTRACT | WS |
| Note | Fujitsu FRAM is now sold under the RAMXEED brand. Digi-Key search for "MB85RS256B" returned no results | EXTRACT | DK |

### 2.6 Finder 34.51.7.024.0010 slim relay (and alternatives)

| Parameter | Value | Label | Source |
|---|---|---|---|
| Part code meaning | 34.51 = 1 pole 6 A; 7 = sensitive DC coil; 024 = 24 V; 0 = AgNi; 0 = CO; 1 = RT II (flux proof); 0 = standard | READ | FI1 "Ordering information" |
| Contacts | 1 CO; 6 A rated / 10 A peak; 250 V AC rated / 400 V max switching | READ | FI1 p.3 contact spec |
| AC1 / AC15 | AC1 1500 VA; AC15 (230 V) 300 VA; single-phase motor 0.185 kW | READ | FI1 p.3 |
| DC1 breaking | 6 A at 24 V, 0.2 A at 110 V, 0.12 A at 220 V | READ | FI1 p.3; graph H34 |
| Coil | 0.17 W; 24 V coil 3350 Ω, 7.1 mA; operating range 16.8–36 V | READ | FI1 p.3, p.7 coil table |
| Coil-contact insulation | Reinforced; 6 kV (1.2/50 µs); 4000 V AC dielectric; **8 mm clearance/creepage**; OVC III; rated insulation 250 V (PD3) / 400 V (PD2), per EN 61810-1 | READ | FI1 p.3 features, p.7 insulation table |
| Open contacts | Micro-disconnection; 1000 V AC | READ | FI1 p.7 |
| Dimensions | 28 × 5 × 15 mm (L × W × H), pin length 3.5 mm | READ | FI1 p.9 outline |
| Mechanical life | 10 × 10^6 cycles | READ | FI1 p.3 |
| Electrical life at rated AC1 load | 60 × 10^3 cycles | READ | FI1 p.3 |
| Electrical life at 2 A | About 4–5 × 10^5 cycles (resistive) and about 2 × 10^5 (cos φ 0.4) | READ (approximate, read from log graph F34) | FI1 p.7 graph F34 |
| Ambient temperature | -40 to +85 °C | READ | FI1 p.3 |
| Recommended spacing | ≥ 5 mm between relays on the PCB | READ | FI1 p.7 |
| Lifecycle | Digi-Key: Active; 34,362 in stock | EXTRACT | DK |
| Alt. Omron G5NB | Slim relay, 200 mW coil. G5NB-E 5 A 250 VAC; G5NB-EL 7 A 250 VAC; reinforced, 6 mm creepage/clearance (EL) | EXTRACT | WS |
| Alt. Panasonic APAN (PA-N) | APAN3105: 1 Form A, 5 A 250 V AC (50,000 cycles resistive at 40 °C); reinforced insulation per IEC 61010; clearance ≥ 5.29 mm, creepage ≥ 5.35 mm. Coil power not found | EXTRACT / NOT VERIFIED (coil) | WS |

### 2.7 TI TPS274C65 (4-channel smart high-side switch)

| Parameter | Value | Label | Source |
|---|---|---|---|
| Orderable | TPS274C65ASRHAR, TPS274C65ASHRHAR, TPS274C65ASHWRHAR (all Active, VQFN-40, -40 to 125 °C); BS version in DS | READ | TI3 Package Option Addendum |
| RON | 72 mΩ per channel | READ | TI3 §1 |
| Current | Continuous 1.6 A per channel with all 4 on at 85 °C; 2.5 A with 2 channels on. Current limit adjustable 250 mA–2.2 A (AS/BS) or 290 mA–2.45 A (ASH) | READ | TI3 §1; Elec. Char. "ILNOM" |
| Interface | **SPI only** (addressed or daisy chain, up to 10 MHz, CRC option). **No INx parallel control pins.** DO_EN pin disables all outputs | READ | TI3 Pin Functions Table 5-1; §8 SPI |
| Logic supply | VDD from the internal regulator (REG_EN floating: about 3.1 V from VS 6–36 V, IVDD < 20 mA), or an external 3.0–5.5 V. An external VDD regulator must be fed from the same VS | READ | TI3 Table 5-1 note 2; VDD_REG characteristics |
| Diagnostics | Load current through the integrated ADC (AS variants), VOUT/temperature readout, on/off-state open load, short to supply, thermal shutdown, fault pin, LED driver | READ | TI3 §1, §8 |
| **PWM capability** | **fmax = 1 kHz** (Switching Characteristics); tON 33–42 µs, tOFF 46–57 µs; slew rate 1.6 V/µs. **Not suitable above 1 kHz** | READ | TI3 §6.6 Switching Characteristics |
| Package | VQFN-40 (RHA) 6 × 6 mm, 0.5 mm pitch | READ | TI3 Package Information |

### 2.8 Supercapacitor for RTC backup

| Parameter | Value | Label | Source |
|---|---|---|---|
| Example part | Eaton TVH0812-3R0105-R: 1 F, -10/+100 %, 3.0 V, ESR 220 mΩ at 1 kHz, Ø8 × 12 mm (14 mm seated), 3.5 mm lead spacing | EXTRACT | DK; WS (Eaton ELX1539) |
| Leakage | About 7.0 µA (column mapping uncertain; measured per Eaton internal spec) | EXTRACT | WS |
| Temperature / life | **-40 to +65 °C**; 1000 h at 65 °C | EXTRACT | DK |
| Rated voltage vs 3.3 V rail | 3.0 V is below 3.3 V. Charge through a diode/resistor or the STM32 internal VBAT charger, and clamp to ≤ 3.0 V | Design note | this note |
| STM32 VBAT load | 0.48 µA typ at 3.0 V (RTC + LSE, backup SRAM off), 25 °C | READ | ST1 (see 2.4) |
| Backup estimate (1 F, 3.0 V down to 1.2 V, ΔV = 1.8 V) | RTC load only: 1.8 C / 0.48 µA ≈ 3.75 × 10^6 s ≈ **43 days**. Including about 7 µA cap leakage: 1.8 / 7.5 µA ≈ 2.4 × 10^5 s ≈ **2.8 days**. At 85 °C RTC max (3.65 µA) plus leakage: about 1.9 days. Real leakage falls after long charge, so the true value lies between these | Calculated | this note |
| Kyocera AVX / Panasonic options | Not checked in this session | NOT VERIFIED | n/a |

### 2.9 Push-in pluggable terminal blocks (Phoenix Contact)

| Parameter | Value | Label | Source |
|---|---|---|---|
| FKC 2,5/ 2-ST-5,08 (1873058), 5.08 mm | Nominal current 12 A; nominal voltage 320 V (OVC III / PD 3 and III/2), 630 V (II/2); rated surge 4 kV. UL: 300 V, 10 A | EXTRACT | WS (Phoenix-derived data sheet copies); DK |
| FMC 1,5/ 2-ST-3,5 (1952267), 3.5 mm | Nominal current 8 A; nominal voltage 160 V (IEC 60664-1); UL 150 V | EXTRACT | WS |
| Consequence | FMC 1,5 (3.5 mm) at 160 V is **not for 230 V AC** circuits. Use it for 24 V I/O only. Use 5.08 mm FKC for mains and relay contacts | Engineering note | this note |
| phoenixcontact.com | HTTP 403 in this session, not opened | n/a | n/a |

### 2.10 Isolated RS-485 with integrated isolated power (DMX512)

| Parameter | Value | Label | Source |
|---|---|---|---|
| TI ISOW1412 orderable | ISOW1412BDFMR (basic isolation, Active). ISOW1412DFM (reinforced) is listed in the DS | READ | TI4 addendum, Device Information |
| ISOW1412 data rate | 500 kbps (ISOW1432: 12 Mbps). DMX512 needs 250 kbps, so it is sufficient | READ | TI4 §1 |
| ISOW1412 isolation | VISO 5000 Vrms (UL 1577); VIOTM 7071 Vpk; VIOWM 1000 Vrms; VIOSM 10 kVpk (reinforced) / 7.8 kVpk (B) | READ | TI4 Insulation Specifications |
| ISOW1412 power | Integrated DC-DC, CISPR 32 Class B on a 2-layer PCB, 20 mA extra output; VDD 3–5.5 V; VIO 1.71–5.5 V; 1/8 unit load (256 nodes); IEC ESD ±8 kV contact | READ | TI4 §1 |
| ISOW1412 package / temperature | SOIC-20 wide (DFM) 12.83 × 10.30 mm; -40 to +125 °C | READ | TI4 Device Information |
| ADI ADM2587E | 500 kbps, 2.5 kV rms, isoPower, ±15 kV ESD, 3.3/5 V; production; ADI recommends ADM2561E/ADM2563E for new designs | EXTRACT | WS (analog.com timed out) |
| ADI ADM2867E | 25 Mbps, VISO 5.7 kV rms, integrated isolated DC-DC, ±12 kV contact ESD. ADM2861E/2863E are the 500 kbps members | EXTRACT | WS |

---

## 3. Price table (distributor prices, Digi-Key USD, read 2026-12-16)

| Part | Qty 1 | Qty 100 | Stock / lead time | Label |
|---|---|---|---|---|
| MEAN WELL IRM-15-24 | 8.90 | n/a (qty 25: 7.90) | 2,467 | EXTRACT (DK) |
| MEAN WELL IRM-20-24 | 9.50 | n/a (qty 25: 8.40) | 0; 17 wk | EXTRACT (DK) |
| MEAN WELL IRM-30-24 | 12.90 | n/a (qty 25: 11.40) | 1,570; 17 wk | EXTRACT (DK) |
| Microchip KSZ8863RLL (0–70 °C) | 5.93 | 4.79 | 0; 33 wk | EXTRACT (DK) |
| Microchip KSZ8863RLLI (-40–85 °C) | 6.57 | 5.29 | 0; 33 wk | EXTRACT (DK) |
| TI ISO1211DR (cut tape) | 1.27 | 0.737 | 10,807; 26 wk | EXTRACT (DK) |
| TI ISO1228DFBR (cut tape) | 4.52 | 2.856 | 0 (stock due 2027-02) | EXTRACT (DK) |
| ST STM32H563ZIT6 | 11.96 | 8.18 (price break shown as covering 100) | 0 | EXTRACT (DK) |
| ST STM32H563VIT6 | 10.49 (qty not stated) | n/a | n/a | EXTRACT (DK) |
| Infineon FM25V02A-GTR (cut tape) | 9.80 | 8.41 | 7,278 | EXTRACT (DK) |
| Finder 34.51.7.024.0010 | 8.30 | 6.58 | 34,362 | EXTRACT (DK) |
| TI TPS274C65ASRHAR (cut tape) | 7.23 | 4.70 | 733 | EXTRACT (DK) |
| Eaton TVH0812-3R0105-R | 0.82 | 0.36 | 0; 11 wk | EXTRACT (DK) |
| Phoenix FKC 2,5/2-ST-5,08 (1873058) | 2.34 | n/a (qty 10: 1.90) | 5,453 | EXTRACT (DK) |
| TI ISOW1412BDFMR (cut tape) | 10.61 | 7.07 | 0; 26 wk | EXTRACT (DK) |
| ADI ADM2587EBRWZ | 17.36 (qty not stated) | n/a | n/a | EXTRACT (DK) |
| RAMXEED MB85RS256B / MB85RS2MTA, Phoenix FMC 1,5, LAN9303I, ADM2867E | n/a | n/a | not found | NOT VERIFIED |

---

## 4. Risks (lifecycle, single source)

| # | Risk | Evidence | Mitigation |
|---|---|---|---|
| R1 | IRM output must be halved at 70 °C; only about 75 % at 60 °C | MW curves (READ) | Size the PSU for the 60 °C budget (IRM-30-24 ≈ 23 W). Or use an external 24 V DIN supply and keep the IRM optional |
| R2 | IRM lacks IEC 61010-1 (62368-1 and 61558 only) | MW (READ) | Confirm with the certifier that 62368-1 is acceptable inside a 61010-2-201 / 61131-2 product, or choose a module that lists 61010 |
| R3 | IRM external fuse requirement unknown | NOT VERIFIED | Fit a slow-blow input fuse plus MOV as a default. Read the MEAN WELL installation manual |
| R4 | KSZ8863RLLI: 33-week lead time, zero stock; single source (Microchip) | DK (EXTRACT) | Order early. Evaluate LAN9303I as a second footprint |
| R5 | TPS274C65 cannot do PWM above 1 kHz and has no direct inputs | TI3 (READ) | Use discrete high-side drivers or a fast switch with INx pins for PTO/PWM outputs. Keep TPS274C65 for slow DO |
| R6 | ISO1228 needs a field supply and runs at 1.5 Mbps; its certifications were marked "planned" | TI2 (READ) | Use ISO1211 for fast counter inputs. Confirm the ISO1228 certificates on ti.com |
| R7 | Supercap backup is only days at realistic leakage, and the TVH part is rated only to 65 °C | ST1 (READ), DK/WS (EXTRACT) | Choose an 85 °C-rated supercap or a CR2032/ML-type rechargeable coin cell. Re-calculate with the chosen part's leakage |
| R8 | STM32H563 single source; longevity proof only EXTRACT | WS | Read the ST longevity page before freezing. Keep the firmware HAL portable |
| R9 | FMC 1,5 (3.5 mm) is rated only 160 V | WS (EXTRACT) | Do not use 3.5 mm pitch for mains or relay outputs |
| R10 | Several values (Phoenix, ADI, RAMXEED, Eaton, Omron, Panasonic) are EXTRACT only, because the manufacturer sites were blocked | n/a | Re-read from the manufacturer sites before ordering |

---

## 5. Sources

| Code | Document | URL | Accessed |
|---|---|---|---|
| MW15 | MEAN WELL IRM-15 spec sheet | https://www.meanwell.com/Upload/PDF/IRM-15/IRM-15-SPEC.PDF | 2026-12-16 |
| MW20 | MEAN WELL IRM-20 spec sheet, file date 2025-11-21 | https://www.meanwell.com/Upload/PDF/IRM-20/IRM-20-SPEC.PDF | 2026-12-16 |
| MW30 | MEAN WELL IRM-30 spec sheet, file date 2026-04-03 | https://www.meanwell.com/Upload/PDF/IRM-30/IRM-30-SPEC.PDF | 2026-12-16 |
| MC1 | Microchip KSZ8863MLL/FLL/RLL data sheet DS00002335C | https://ww1.microchip.com/downloads/aemDocuments/documents/UNG/ProductDocuments/DataSheets/KSZ8863MLL-FLL-RLL-Data-Sheet-00002335C.pdf | 2026-12-16 |
| TI1 | TI ISO121x data sheet SLLSEY7G (rev. Feb 2025) | https://www.ti.com/lit/ds/symlink/iso1211.pdf | 2026-12-16 |
| TI2 | TI ISO1228 data sheet SLLSFN5B (rev. Sep 2025) | https://www.ti.com/lit/ds/symlink/iso1228.pdf | 2026-12-16 |
| TI3 | TI TPS274C65xS data sheet SLVSFZ2C (rev. Feb 2024) | https://www.ti.com/lit/ds/symlink/tps274c65.pdf | 2026-12-16 |
| TI4 | TI ISOW14x2 data sheet SLLSF86D (rev. Aug 2026) | https://www.ti.com/lit/ds/symlink/isow1412.pdf | 2026-12-16 |
| ST1 | ST STM32H562xx/H563xx data sheet DS14258 Rev 6 (May 2025) | https://www.st.com/resource/en/datasheet/stm32h563zi.pdf | 2026-12-16 |
| IF1 | Infineon (Cypress) FM25V02A data sheet 001-90865 Rev. *I | https://www.infineon.com/dgdl/Infineon-FM25V02A_256_Kbit_(32K_8)_Serial_(SPI)_F-RAM-DataSheet-v10_00-EN.pdf?fileId=8ac78c8c7d0d8da4017d0ec8df024150 | 2026-12-16 |
| FI1 | Finder 34 series catalogue, edition II-2026 | https://cdn.findernet.com/app/uploads/S34EN.pdf | 2026-12-16 |
| DK | Digi-Key product and search pages, for example https://www.digikey.com/en/products/detail/microchip-technology/KSZ8863RLLI/2426202 and https://www.digikey.com/en/products/detail/mean-well-usa-inc/IRM-30-24/7704670 | digikey.com | 2026-12-16 |
| WS-LAN9303 | Distributor listings LAN9303I-ABZJ | https://uk.rs-online.com/web/p/ethernet-interface-ics/8938265 | 2026-12-16 |
| WS-ST | ST community: STM32H5 longevity | https://community.st.com/t5/stm32-mcus-products/stm32h533-longevity/td-p/767635 | 2026-12-16 |
| WS-RAMXEED | RAMXEED MB85RS256B / MB85RS2MTA data sheets (not opened, timed out) | https://ramxeed.com/assets/images/products/datasheet/FeRAM/s4/MB85RS256B-DS5v1-E.pdf ; https://www.ramxeed.com/assets/images/products/datasheet/FeRAM/s3/MB85RS2MTA-DS6v1-E.pdf | 2026-12-16 |
| WS-Eaton | Eaton TVH data sheet ELX1539 (Farnell copy, not opened) | https://www.farnell.com/datasheets/4795751.pdf | 2026-12-16 |
| WS-Phoenix | Phoenix 1873058 / 1952267 data sheet copies (not opened) | https://media.onlinecomponents.com/productfiles/mf-ph/ph-1873058.pdf ; https://onlinecomponents.com/productfiles/mf-ph/1952267.pdf | 2026-12-16 |
| WS-ADI | ADI ADM2587E / ADM2867E product pages (timed out) | https://www.analog.com/en/products/adm2587e.html ; https://www.analog.com/en/products/adm2867e.html | 2026-12-16 |
| WS-Omron | Omron G5NB-EL product page (search summary) | https://components.omron.com/eu-en/products/relays/G5NB-EL | 2026-12-16 |
| WS-Panasonic | Panasonic APAN3105 product page (search summary) | https://industry.panasonic.com/ap/en/products/control/relay/power/number/apan3105 | 2026-12-16 |
