# RE-10 Evidence note: data-sheet check of the parts in LC-C24 and LC-C60, revision P2

| Field | Value |
|---|---|
| Document ID | LCP-RE-010 |
| Version | 0.2 |
| Date | 2026-12-17 |
| Responsible role | Hardware release engineer (AI-assisted draft, not reviewed) |
| Status | DRAFT for engineering review |
| Requirements | HW-121 to HW-140 |
| Related documents | RE-08, RE-09, LCP-DP-002, LCP-DP-003, 12_Documentation/P2_change_log.md |
| Revision history | 0.1, 2026-12-17: first issue. 0.2, 2026-12-17: Stage 1 parts (fuses, varistor, MOSFETs, DRV8844, ISO7721F, input surge parts), insulation values from TI notes |

**Labels.** READ = the maker's data sheet was opened. EXTRACT = distributor page, search result or third party. NOT VERIFIED = the maker's document could not be opened. Page numbers are PDF pages. Read on 2026-12-16 and 2026-12-17.

TI data sheets: `https://www.ti.com/lit/ds/symlink/<part>.pdf`, with the file name in the table.

## 1. Active parts, READ

| Ref | Part | Document, revision | File | Facts used (page) |
|---|---|---|---|---|
| U10 | STM32H563ZIT6 | ST DS14258 Rev 6, May 2025 | https://www.st.com/resource/en/datasheet/stm32h563vi.pdf | Suffix 6 = 85 degC, 7 = 105, 3 = 125 (SMPS versions) (272). Run mode 65 mA max at 85 degC junction (139-140). LQFP100 80 I/O, LQFP144 112 I/O |
| U10 pins | STM32H563VITx, ZITx | ST STM32_open_pin_data | https://github.com/STMicroelectronics/STM32_open_pin_data | Pin and signal names; copies in tools/lcplc/pins |
| U16, U17, U86-U88 | TLC5925 | SLVS765B, Sep 2015 | tlc5925 | Rated from 3 to 45 mA (1, 4); current = 1.21 V / R-EXT x 18 (16); supply 7-12 mA (5-6); -40 to 125 degC |
| U30-U36, U300-U317 | ISO1212 (ISO1211) | SLLSEY7G, Feb 2025 | iso1212 | 2.05-2.75 mA limit with 562 R (10); RTHR 1 k for type 3; MELF 0.25 W (22); CIN 10 nF or TVS on fast channels (24-26); circuit figure 8-2 (20); sourcing (29); both directions need two channels or a diode bridge (30); clearance ISO1211 4 mm, ISO1212 3.7 mm (7) |
| U50, U51, U58 | ISO7740F, ISO7741, ISO7741F | SLLSEP4K, Aug 2026 | iso7741 | Channel directions, suffix F = default low (2); EN2 (4-5); -55 to 125 degC |
| U52 | ISO7721FDR | SLLSEP3G | iso7721 | One channel each way, suffix F = default low (1) |
| U53 | DRV8844PWPR | SLVSBA2E, Jul 2025 | drv8844 | 8 to 60 V, 65 V abs. max, 2.5 A (5); 31.6 K/W, 0.39 ohm max at 85 degC, trip 3 A, dead time 90 ns, internal pull-downs, supply current stated below 50 kHz (6). Replaces UCC27524 and Q50-Q57 |
| Q3 | CSD19533Q5A | SLPS486A, May 2014 | csd19533q5a | 100 V N-channel, 7.8 mOhm at 10 V, SON 5 x 6 mm (1) |
| U55-U59 | TPS274C65 | SLVSFZ2C, Feb 2024 | tps274c65 | DO_EN low = off; 125 degC |
| U56 | TPS272C45 | SLVSF24C, May 2023 | tps272c45 | Pins EN1, EN2, FLT, SNS, SEL, DIA_EN; no SPI; 45 mOhm |
| U60, U61 | ISOW1412 | SLLSF86D, Aug 2026 | isow1412 | 102 mA max with 120 R load (14); ambient to 125 degC with limits (7); bus high-impedance when a supply is missing (33-35) |
| U70 | TCAN1462-Q1 | SLLSFF2B, Oct 2024 | tcan1462-q1 | 70 mA max, dominant (6) |
| U1, U2 | TPS2660 | SLVSDG2G, Dec 2019 | tps2660 | 12 k = 1 A; ends at about 2.23 A; 210 mOhm at 85 degC (8); SHDN low = off; junction 125 degC (6) |
| U4 | LM74700-Q1 | SNOSD17G, Dec 2020 | lm74700-q1 | One bidirectional TVS is not usable; two back to back (18-19); A to C at most -75 V; junction 125 degC (5) |
| U5 | LMR36015 | SNVSB49D, Sep 2020 | lmr36015 | 66 V abs. max; efficiency from curves |
| U6, U57, U89 | LMR36006 | SNVSB48C, Oct 2019 | lmr36006 | 66 V abs. max; 0.6 A |
| U7 | TLV3011 | SBOS300C, Apr 2023 | tlv3011 | Open drain, 1.242 V reference, 125 degC |
| U14 | TPS3430 | SBVS366A, Oct 2021 | tps3430 | Window watchdog, 125 degC ambient |
| U46, U47, U91-U94 | TPL7407L | SLRS066D, Mar 2016 | tpl7407l | -40 to 125 degC (1, 3) |
| U80, U81 | TLV9062 | SBOS839N, Jul 2026 | tlv9062 | 125 degC |
| U90 | SN74LVC1G04 | SCES214AF, Oct 2025 | sn74lvc1g04 | -40 to 125 degC |
| U95-U97 | SN74HC595 | SCLS041J, Oct 2021 | sn74hc595 | OE is active low; 85 degC |
| U98, U99 | TCA9555 | SCPS200E, Apr 2019 | tca9555 | 85 degC |

## 2. Safety-relevant and power parts, READ

| Ref | Part | Document | Facts used |
|---|---|---|---|
| PS1 (C24R) | MEAN WELL IRM-30-24 | https://www.meanwell.com/Upload/PDF/IRM-30/IRM-30-SPEC.PDF, 2026-04-03 | 100 % to 50 degC, 75 % at 60, 50 % at 70, 20 % at 85, then off. 80 % output at 85 V AC. 2,000 m; 3.5 degC less per 1,000 m above. Overvoltage category III to 2,000 m. Efficiency 88.5 % at 230 V AC |
| PS1 (C60R) | MEAN WELL IRM-60-24 | https://www.meanwell.com/Upload/PDF/IRM-60/IRM-60-SPEC.PDF, 2025-11-21 | Same curve and altitude note. Efficiency 90 % at 230 V AC |
| K1-K24 | Finder 34.51 | https://cdn.findernet.com/app/uploads/S34EN.pdf, 2026 | AC-15 300 VA at 230 V AC (3); DC-1 6 / 0.2 / 0.12 A at 24 / 110 / 220 V (3); diode note (7); 5 mm spacing; 0.2 W rest to 0.5 W loaded; -40 to 85 degC |
| D2, D5 | Vishay SMBJ series | Document 88392, 09-Jan-2024 (2) | Clamp: 26 A type 42.1 V, 33 A type 53.3 V |
| X1 | Taoglas TMJD4012BENL | https://www.taoglas.com/datasheets/TMJD4012BENL.pdf, SPE-22-8-042-A | Vertical, through-hole, with magnetics, 17 mm high, 1500 V AC, -40 to 85 degC |
| F1, F2 | Schurter UMT 250, 3403.0171.xx (3.15 A), 3403.0173.xx (5 A) | https://schurter.com/en/datasheet/UMT_250 | Time-lag, IEC 60127-4, 10.1 x 3 mm, -55 to 125 degC. 3.15 A: 14 A2s, breaks 200 A at 250 V AC. 5 A: 38 A2s, 100 A at 125 V DC |
| RV1 | TDK B72214S0271K101 (S14K275) | TDK SIOV StandarD, series B722 (2, 9, 17) | 15.5 x 5.0 mm, 18.5 mm high, pitch 7.5 mm; 4.5 kA, 71 J; -40 to 105 degC |
| R300+ | Vishay MMA 0204, 1 k 1 % | Document 28963, 02-Jun-2026 (2, 8) | 0.25 W general mode at 70 degC; 1.2/50 us pulse about 750 V at 1 k (read by eye from the graph). Order code from memory: NOT VERIFIED |
| D300-D302 | Vishay GSOT36C (reference only) | Document 85824, rev 3.0, 13-Feb-2025 | 36 V stand-off, 60 V max at 1 A, 71 V max at 3.5 A. **End of life January 2025**, successor VGSOTxxC |
| Q1 | Diodes DMP6110SSS | DS37217 rev 1-2, Jun 2014 (1-2) | P-channel, 60 V, gate 20 V, 110 mOhm at 10 V, 150 degC |
| Q80, Q81 | onsemi NTF3055L108 | NTF3055L108/D rev 10, Oct 2025 (1-2) | 60 V, gate 15 V, threshold 1 to 2 V, 120 mOhm at 5 V, 175 degC |
| Insulation | TI SLUP419, Mar 2024 (7-10); TI SLUAAR5, Aug 2023 (8-10) | ti.com/lit/pdf/slup419 | Tables of IEC 60664-1 and an inner-layer example (5.5 mm). The standards themselves were not opened |

## 3. EXTRACT only: confirm before ordering

| Item | Value | Source |
|---|---|---|
| STM32H563ZIT6 and VIT6 price | 11.96 and 10.49 USD | Distributor listing, 2026-12-16 |
| IRM-30-24 and IRM-60-24 price | 12.90 and 15.40 USD | Digi-Key, 2026-12-16 (RE-08, RE-09) |
| KSZ8863RLLI current | 85 typical, 114 mA maximum | Distributor and third-party pages |
| CY15B256Q-SXE (FRAM) | -40 to 125 degC | Digi-Key listing |
| W25Q128JV grade J | -40 to 105 degC | Distributor listing |
| Molex Micro-Fit 3.0 | 5 A per contact | Distributor data |
| DRV8844PWPR price | 2.93 USD at 100 pieces | Digi-Key Mexico page, currency not labelled, 2026-12-17 |
| DMP6110SSS-13 price | 0.84 (1), 0.199 (2,500) USD | Digi-Key, 2026-12-17 |
| STM32H563ZIT6 price at 100 pieces | 8.18 USD | Digi-Key, 2026-12-16 |

## 4. NOT VERIFIED

| Part or fact | What is missing |
|---|---|
| KSZ8863RLLI | The maker's data sheet did not open. Strap pins, power and temperature must be read before Stage 2 |
| ATECC608C | Temperature range; the full data sheet is not public |
| W25Q128JV, FM25V02A / CY15B256Q | The maker's sheets did not open; page-program time is an ASSUMPTION |
| 74LVC1G11 | The sheet was not opened; only 1G04 and 1G08 were |
| TPD2E2U06, SM712, SS26, SMAJ33CA, BAV199 | Sheets not opened in this check |
| VGSOT36C | Its own data sheet did not open. The values of the GSOT36C were used |
| ISO1212 at the fast inputs with a 60 V clamp | The clamp limit equals the IC limit at 1 A; the real surge is 0.5 A. Test T-10 decides |
| C11, C2, C3, C50 electrolytics | Panasonic FR is the candidate for C11. Its sheet did not open; life and ripple at temperature are open |
| Q2, D3, D4, D50+ | Part class chosen, no maker and number |
| DRV8844 at 100 kHz | TI states data below 50 kHz only. Test T-04 |
| RTC backup part, crystals, USB-C, microSD, S1, J40, J60-J63, terminal headers | No part number chosen |
| TMJD4012BENL | Stock, price and lifecycle |
| IRM-30 and IRM-60 | Efficiency at 115 V AC; acceptance of the approvals in a 61010-2-201 product |
| IEC 60664-1, IEC 61010-2-201, IEC 61131-2 | Not opened. Distance values come from TI application notes (READ); some limits of IEC 61131-2 are from memory (ASSUMPTION) |
