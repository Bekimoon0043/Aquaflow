# RE-10 Evidence note: data-sheet check of the parts in LC-C24 and LC-C60, revision P2

| Field | Value |
|---|---|
| Document ID | LCP-RE-010 |
| Version | 0.4 |
| Date | 2026-12-18 |
| Responsible role | Hardware release engineer (AI-assisted draft, not reviewed) |
| Status | DRAFT for engineering review |
| Requirements | HW-121 to HW-140 |
| Related documents | RE-08, RE-09, LCP-DP-002, LCP-DP-003, 12_Documentation/P2_change_log.md |
| Revision history | 0.1, 2026-12-17: first issue. 0.2, 2026-12-17: Stage 1 parts (fuses, varistor, MOSFETs, DRV8844, ISO7721F, input surge parts), insulation values from TI notes. 0.3, 2026-12-17: Stage 2: Ethernet switch, remaining ICs, order codes of all parts (section 5). 0.4, 2026-12-18: Stage 3: board stack, land patterns, part heights (section 6) |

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
| ATECC608C | Temperature range; the full data sheet is not public |
| ISO1212 at the fast inputs with a 60 V clamp | The clamp limit equals the IC limit at 1 A; the real surge is 0.5 A. Test T-10 decides |
| DRV8844 at 100 kHz | TI states data below 50 kHz only. Test T-04 |
| TMJD4012BENL | Stock, price and lifecycle |
| IRM-30 and IRM-60 | Efficiency at 115 V AC; acceptance of the approvals in a 61010-2-201 product |
| IEC 60664-1, IEC 61010-2-201, IEC 61131-2 | Not opened. Distance values come from TI application notes (READ); some limits of IEC 61131-2 are from memory (ASSUMPTION) |
| BAV199, BAT54HT1G, SS16T3G, SMAJ33CA, BZT52C9V1, BLM18AG601SN1D, CRCW2512-HP pulse curve, LEDs, ceramic capacitors, Micro-Fit 43045-0412 | Order codes exist (section 5); the maker's sheets were not opened |
| VGSOT36C-G3-08 | Its own data sheet. The catalogue gives 36 V, 71 V at 5.6 A, -55 to 150 degC (EXTRACT). Pinout taken as GSOT36C |
| ABS07-32.768KHZ-7-T | Values are EXTRACT. The sheet behind the catalogue link belongs to another maker |
| J60 / J61 | 2 x 20, 1.27 mm, 12 mm between the boards: the pair of lead styles must be fixed with the maker |
| C10 | Removed: no clock backup on the board (DP-15 D, 2026-12-17) |
| Phoenix Contact headers and plugs | Order numbers of the pole counts not in section 5; data sheets not opened |

## 5. Stage 2 additions

### Maker documents, READ

| Ref | Part | Document | Facts used |
|---|---|---|---|
| U20 | KSZ8863RLLI | Micrel data sheet rev 1.5; Microchip checklist DS00003048B (2019), read from file.aichiplink.com | ISET 11.8 k 1 %; 49.9 R and 0.1 uF per pair; centre taps to 3.3 V with 10 uF; 22 R in series on RMII; mode 5 by register 198 bit 3; MDIO pull-up 4.7 k; supply currents p.92 |
| U19 | REF3030AIDBZR | TI SBVS032F, Aug 2008 (1-8) | 2.994 to 3.006 V, 75 ppm/K, input 3.05 to 5.5 V; pin 1 IN, 2 OUT, 3 GND; 0.47 uF at the input; large low-ESR output capacitors need care, 1 uF is used |
| U11 | W25Q128JVSIQ | Winbond rev J, 2024-04-25 (6, 68) | SOIC-8 208 mil pinout |
| U12 | FM25V02A-G | Cypress 001-90865 rev E (3) | SOIC-8 pinout; WP must not float |
| Q2 | MMBTA06LT1G | onsemi MMBTA05LT1/D rev 10 (1) | 80 V; pin 1 base, 2 emitter, 3 collector |
| Q82, Q83 | 2N7002KT1G | onsemi 2N7002K/D rev 15 (1) | 60 V, gate 20 V; pin 1 gate, 2 source, 3 drain |
| TVS6, TVS7 | SM712.TCT | Semtech, 11/17/04 (1) | +12 / -7 V lines 1 and 2, pin 3 common |
| D700 | NUP2105LT1G | onsemi NUP2105L/D rev 5 (1) | CAN bus protector, SOT-23 |
| S1 | JS102011SCQN | C&K JS series, 2016-06-29 (I-53) | Vertical, pin 2 common, pads 1 x 2.5 mm; -40 to 85 degC |
| X50 | USB4235-03-C | GCT drawing rev A, 2024-08-21 | Vertical, 16 pins, -25 to 85 degC |
| X51 | DM3AT-SF-PEJM5 | Hirose DM3 series 2017.1 (1-3) | Push-push, pin order, detect switch normally open, **-25** to 85 degC |
| Y1, Y20 | ECS-250-10-33B-CWN-TR | ECS ECS-33B, 2019 (1) | 10 pF, 40 R maximum, 3 pF shunt, 10 + 15 ppm, -40 to 85 degC |
| LED6 | APHB1608CGKSEKC | Kingbright DSAM3825 rev V.5A (1-2) | Green: pin 1 anode, 2 cathode. Orange: pin 3 anode, 4 cathode |
| L1 | SRP6540-100M | Bourns SRP6540 series (1) | 10 uH, 4 A, 78.5 mohm |
| L2, L50 | SRN5040TA-150M | Bourns SRN5040TA series (1) | 15 uH, 1.8 A, 80 mohm |
| S2, S3 | CHS-01TB | Nidec Copal CHS series (2-7) | 1 position, gull wing, washable with tape, -40 to 85 degC |
| C2, C3, C11, C50 | Panasonic EEU-FR | FR series table (5) | EEU-FR1V821L: 10 x 25 mm, 18 mohm, 2.47 A, 10,000 h at 105 degC. EEU-FR1V221 8 x 11.5; EEU-FR1V471 10 x 16; EEU-FR1H101 8 x 11.5 mm |
| R801, R805 | RT2010BKD07250RL | Yageo RT series (4-6) | 250 R 0.1 %, 25 ppm/K, 0.5 W, 200 V |
| J60, J61 | FW-20-05-L-D-385-075 on board A, CLP-120-02-L-D on board B | Samtec catalogue pages F-226, FW-SM (Rev 09 DEC25) and CLP (Rev 22DEC25) | Mated height is the stacker height plus 2.21 mm in both examples of the maker (5.92 to 8.13, 7.70 to 9.91 mm). 0.385 in gives 11.99 mm. Lead style 05: stacker 6.30 to 15.49 mm, stacker plus post 10.29 to 17.15 mm (here 11.68). CLP: insertion at least 1.40 mm (here 1.91), 3.4 A per pin with 2 pins powered. The exact order code is built by the maker's rule and was not found at a distributor. Not returnable |
| U10 clocks | STM32H563ZIT6 | DS14258 rev 6 (153-154) | Critical gm: 1.5 mA/V for the main oscillator, 0.5 to 2.7 uA/V for the 32 kHz oscillator |

### Order codes, EXTRACT

The exact order code of 155 parts was found in the parts catalogue of a PCB assembler (JLCPCB, read 2026-12-17). The list with package and stock is `tools/lcplc/kicad/order_codes.json`. It proves that the code exists. It is not an offer, and it does not replace the data sheet.

**Stock was 0 that day** for, among others: STM32H563ZIT6, TPS274C65ASRHAR, ISOW1412DFMR, LMR36015ARNXR, ISO7740FDBQR, ISO7741FDBQR, TPS3430WDRCR, TCAN1462VDRQ1, TMJD4012BENL, USB4235-03-C, 3403.0171.24. Ask every bidder for availability.

| Family (Phoenix Contact) | One order number found | Source |
|---|---|---|
| MSTBVA 2,5/ 3-G-5,08, vertical header | 1755749 | shop.shortec.com |
| FKC 2,5/ 3-ST-5,08, push-in plug, 12 A, 320 V (III/2) | 1873061 | search result |
| DMCV 1,5/ 8-G1-3,5 P20THR, two-level header (Stage 3: the design uses DMCV; the MCDNV number found earlier is a different series) | not found | type code only; DMCV data sheet 1818656 READ (section 6) |
| DFMC 1,5, FMC 1,5 plugs, MCV 1,5 header | not found | type code only |

| Clock backup candidates | Value | Source |
|---|---|---|
| Panasonic BR1225A | 3 V, 48 mAh, -40 to 125 degC, 12.5 x 2.5 mm, pins available | energy.panasonic.com, search result |
| KEMET FT0H474ZF | 0.47 F, 5.5 V, -40 to 85 degC | Distributor, search result |

## 6. Stage 3 additions (layout)

### Board stack and impedance

| Item | Value | Source | Label |
|---|---|---|---|
| 6-layer stack of board B | 0.035 / 3313 0.0994 / 0.0152 / core 0.55 / 0.0152 / 2116 0.1088 / 0.0152 / core 0.55 / 0.0152 / 3313 0.0994 / 0.035 mm | jlcpcb.com/impedance, "JLC06161H-3313" (read 2026-12-18) | EXTRACT (maker's web page) |
| Dielectric constants | 3313: 4.1; 2116: 4.16; core 4.6 | same page | EXTRACT |
| Solder mask, etch | 1.2 mil on laminate, 0.6 mil on copper, Er 3.8; track top 0.7 mil narrower | jlcpcb.com help article "User Guide to the JLCPCB Impedance Calculator", updated Nov 10, 2026 | EXTRACT |
| Ethernet pairs | 0.14 mm track, 0.25 mm gap: 99.8 ohm differential | 05_Engineering_Calcs/impedance.md (CALC). The maker's own calculator was not run | CALC |

The stack belongs to one PCB maker. Any other maker must send its own stack and impedance report for approval (RFQ). Tg 170 material was not checked against this stack.

### Land patterns

Every footprint of the project library `03_PCB_Design/KiCad/lib/LC_PLC.pretty` carries its source in its description; `tools/lcplc/pcb/footprints.py` makes them.

| Footprint | Source | Label |
|---|---|---|
| VQFN-HR-12 RNX (LMR36015, LMR36006) | TI land pattern 4223969/C, LMR36015 data sheet p.48 | READ |
| SOIC-20W DFM (ISOW1412) | TI DFM0020A, ISOW1412 data sheet p.52 | READ |
| SOIC-8 D0008B, HV option (ISO7721F) | TI 4221445/C, ISO7721 data sheet p.35: 4.1 mm between the pad rows | READ |
| VSONP-8 DQJ (CSD19533Q5A) | TI SLPS486A p.10 | READ |
| IRM-30, IRM-60 (PS1) | MEAN WELL IRM-30-SPEC 2026-04-03 p.4, IRM-60-SPEC 2025-11-21 p.4 (bottom view, mirrored) | READ |
| SRP6540, SRN5040TA | Bourns data sheets p.1 | READ |
| APHB1608 LED | Kingbright rev V.5A p.1 | READ |
| TMJD4012BENL RJ45 | Taoglas SPE-22-8-042-A p.5 | READ |
| USB4235 | GCT drawing rev A, sheet 2. **The maker designs it for a 1.0 mm board; board B is 1.6 mm** | READ, open point |
| JS102011SCQN | C&K JS series p.I-53 | READ |
| DMCV 1,5-G1-3,5 P20THR | Phoenix data sheet 1818656 p.3 and 6 | READ |
| MSTBVA 2,5-G-5,08 and MCV 1,5-G-3,5 | pads and body of the KiCad 9 library footprints | **NOT VERIFIED** against the maker's drawing |
| Samtec FW / CLP (J60, J61) | KiCad 9 library 1.27 mm SMD header and socket | **NOT VERIFIED** against the Samtec land pattern |

### Part heights used in the stack check

From the 3D models of the KiCad 9 library, or from the maker's drawing for the project footprints (`tools/lcplc/pcb/mech.py`). These parts have no model in the installed library; 10 mm is assumed and they stand outside board B: F1, F2 (Schurter UMT 250), J63 (Micro-Fit), the VQFN drivers U53, U55-U59. **NOT VERIFIED.** The PS1 heights 24 and 29.5 mm are READ.
