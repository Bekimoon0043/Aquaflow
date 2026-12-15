# RE-02 Processor, Microcontroller and Module Bus: Engineering Evidence

| | |
|---|---|
| Document ID | LCP-RE-002 |
| Version | 0.1 |
| Date | 2026-12-15 |
| Responsible role | Chief Industrial Automation Architect |
| Status | DRAFT for engineering review |
| Related documents | LCP-PM-001 Project Charter, LCP-PM-003 First Prototype Scope, LCP-AUD-003 (M12, M13), LCP-AUD-004 (Q-14); feeds decisions D-006, D-007 and D-008 |
| Revision history | 0.1 first issue, 2026-12-15 |

## 1. How to read this note

Evidence labels:

- **READ**: read on the source page or in its PDF on 2026-12-15.
- **EXTRACT**: seen only in a search-engine extract. Re-check before it drives a purchase or a layout.
- **CALC**: our arithmetic. Inputs are shown.
- **JUDGEMENT**: engineering opinion, not a sourced fact.
- **NOT VERIFIED**: looked for and not confirmed, or not looked for.

Codes such as [C1] are links; URLs are listed in section 10. Extract prices are a search index's copy of a distributor page. Their true date is unknown, so read them as "seen 2026-12-15", not as offers.

Design conditions: DIN-rail cabinet at 60 °C air, about 2,350 m altitude, up to about 40 modules, 10 to 15 years of product life, boards built in China, final assembly in Ethiopia.

## 2. Findings summary

| # | Finding | Confidence |
|---|---|---|
| 1 | **Compute module: Raspberry Pi CM5 first, Toradex Verdin AM62 (industrial variant) second.** CM5 has the only complete set of verified price, lifetime and temperature data. Put it on its own HEAD-CPU board so that it can be replaced without touching the PLC part | Medium |
| 2 | **No module found covers 15 years.** Published minimums: CM5 January 2036, CM4 January 2034, Verdin AM62 "2033+", phyCORE-i.MX 93 "2037+". Plan for one processor-board redesign during product life | High |
| 3 | **Memory cost moved compute-module prices in 2026.** CM5 runs from USD 67.50 to 415 in the November 2026 table, and RAM size dominates. Specify 2 GB unless measurement shows it is too little | High |
| 4 | **HEAD-RT: STM32H563 first** (Cortex-M33, 250 MHz, 2 MB ECC flash, 2 x CAN FD, Ethernet, independent and window watchdogs, secure-boot root of trust). **NXP S32K3 second**, for published longevity to February 2042 and lockstep cores | Medium |
| 5 | **Module MCU: STM32G0B1 first** (2 x CAN FD, up to 125 °C ambient), STM32G4 second | Medium |
| 6 | **Module bus: CAN FD first, RS-485 at 4 Mbit/s second.** With 40 modules CAN FD supports a 10 ms cycle at 1/2 Mbit/s and a 5 ms cycle at 1/5 Mbit/s. **It does not give 1 ms with 40 modules**: at 1/5 Mbit/s the limit is about 8 modules | High (CALC) |
| 7 | **DMX is the traffic problem, not I/O.** One DMX-4 module refreshed at full rate needs about 24 % of a 1/5 Mbit/s bus and 53 % of a 1/2 bus. Send lighting data on the second CAN FD port or on Ethernet | High (CALC) |
| 8 | **EtherCAT inside the rail is fast enough but costly to own**: a controller chip per module, and the open stacks are GPL or need a paid licence | Medium |
| 9 | Modules should get their address from their position, through a daisy-chained detect line. Arduino Opta and Revolution Pi both do this | High |
| 10 | The external watchdog should be a true window type: TI TPS3430, or TPS3850, which also supervises the supply. STWD100, MAX6369 and MAX16155 are described as plain timeout types | High for TPS3430 |
| 11 | **Microchip ATECC608B is not recommended for new designs.** Use ATECC608C | Medium (EXTRACT) |

## 3. Compute modules (HEAD-CPU)

### 3.1 Comparison

| Module | CPU | RAM / eMMC | Temperature grade | Published lifetime | Secure boot, software | Price and stock (seen 2026-12-15) | Label |
|---|---|---|---|---|---|---|---|
| **Raspberry Pi CM5** | BCM2712, 4 x Cortex-A76, 2.4 GHz | 2 to 16 GB LPDDR4 with ECC; 0 to 64 GB | -20 to +85 °C | "at least January 2036" [C1], [C2] | Secure boot not found in the datasheet text: NOT VERIFIED | Maker list price, November 2026, no wireless: 2 GB/Lite USD 67.50; 2 GB/16 GB 92.50; 2 GB/32 GB 102.50; 4 GB/16 GB 125; 4 GB/32 GB 135; 8 GB/32 GB 200; 16 GB/64 GB 410 [C2]. Stock NOT VERIFIED | READ |
| Raspberry Pi CM4 | BCM2711, 4 x Cortex-A72, 1.5 GHz | 1 to 8 GB; 0 to 32 GB | -20 to +85 °C; -40 to +85 °C extended variants | "at least January 2034" [C3] | NOT VERIFIED | "from" USD 41.25 [C3] | READ |
| **Toradex Verdin AM62** | TI AM623/AM625; Solo, Dual and Quad variants [C4] | 512 MB to 2 GB; eMMC | Industrial variants -40 to +85 °C; cheapest 512 MB variant 0 to 70 °C [C6] (EXTRACT) | "2033+" [C5] (EXTRACT) | Hardware secure boot claimed [C5] (EXTRACT). Torizon OS and Yocto images supported by the maker [C4] (READ) | Volume price from USD 31.90 [C5]; Dual 1 GB IT about EUR 122 to 124 for one at DigiKey [C7] (EXTRACT). Stock NOT VERIFIED | Mixed |
| Toradex Verdin iMX8M Plus | NXP i.MX 8M Plus, Quad or QuadLite | 1 to 8 GB | -40 to +85 °C (stated for revision V1.0D) [C8] | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | READ |
| Toradex Verdin iMX95 | NXP i.MX 95 Hexa | 4 or 8 GB; 32 GB class | IT -40 to +85 °C; ET -25 to +85 °C [C9] | NOT VERIFIED | NOT VERIFIED | No price found | READ |
| PHYTEC phyCORE-i.MX 91/93 | 1 or 2 x Cortex-A55 to 1.7 GHz, plus Cortex-M33 (i.MX 93) | NOT VERIFIED | -40 to +85 °C [C10] | "2037+" [C10] | EdgeLock Secure Enclave with secure boot; Yocto BSP [C10] | On request only | READ |
| MYIR MYC-LMX9X (Chinese maker) | NXP i.MX 9352, 2 x Cortex-A55 1.7 GHz, plus Cortex-M33 250 MHz [C15] | 1 or 2 GB; 8 GB (other eMMC sizes offered) | -40 to +85 °C [C15] | **Not stated** [C15] | Secure boot not mentioned; Linux 6.1 and Yocto images, page inconsistent on version [C15] (READ) | USD 43 for 1 GB / 8 GB at launch in 2024 [C16] (EXTRACT); today's price and stock NOT VERIFIED | Mixed |
| MYIR MYC-LD25X (Chinese maker) | ST STM32MP257, 2 x Cortex-A35 1.5 GHz, plus Cortex-M33 400 MHz [C17] | 1 or 2 GB; 8 GB | Marketed as industrial; figures NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | USD 43.80 for one at DigiKey [C17]; Mouser 134.94 (1 GB) and 188.02 (2 GB, 2 in stock) [C18]. The spread is unexplained | EXTRACT |
| Forlinx; Rockchip RK3568/RK3506 and Allwinner T113/T507 modules; Variscite; CompuLab | NOT VERIFIED: not researched, or page access failed | | | | | | |

Second source: none of these modules has one. The Verdin modules are one family, so moving between AM62, iMX8M Plus and iMX95 on one carrier should be possible (JUDGEMENT; needs a pin-by-pin check).

### 3.2 Power and heat at 60 °C

- CM5 typical current is 400 mA idle and 900 mA operating [C11] (READ). From its 5 V input that is **2.0 W and 4.5 W** (CALC). One review measured 2.65 W idle and 6.66 W in a stress test, passively cooled [C12] (EXTRACT). Size the heat path for 7 W.
- CM5 lowers its clock to hold the processor below 85 °C, and its case can exceed 85 °C if cooling is inadequate [C11] (READ). At 60 °C air the budget is 25 K. At 4.5 W that requires 25 / 4.5 = **5.6 K/W or better** from processor to cabinet air; at 6.66 W, 3.8 K/W (CALC). A bare module in a closed plastic housing will not meet this (JUDGEMENT). Plan a heat spreader to a metal side, and test it. Thinner air at 2,350 m weakens convection further. No altitude derating was found from any module maker.
- MTBF stated for CM5: 143,000 h "ground benign", 16,000 h "ground mobile" [C11] (READ).
- Verdin AM62 power figures are on a Toradex page that was not read: NOT VERIFIED.

### 3.3 Supply risk

- February 2026: Raspberry Pi raised all Pi 4, Pi 5, CM4 and CM5 products of 2 GB or more by USD 10 (2 GB), 15 (4 GB), 30 (8 GB) and 60 (16 GB), because some memory cost more than doubled in a quarter [C13] (EXTRACT). More rises were reported in April and October 2026 [C14] (EXTRACT).
- Toradex issued change notices on Verdin modules through 2026, several of them swapping the eMMC supplier [C4], [C8], [C9] (READ). Boot and storage must be re-tested at each revision, whichever module is chosen.
- The CM5 brief asks for a well-ventilated environment and a limited power source to IEC 62368-1 [C2] (READ).

### 3.4 Choice

1. **First: CM5, 2 GB RAM, 16 GB eMMC, no wireless (CM5002016), USD 92.50.** Verified price, verified lifetime, ample speed. Weak points: heat, -20 °C lower limit, single source, secure boot not confirmed.
2. **Second: Verdin AM62 Dual 1 GB IT.** Industrial temperature grade, Yocto and Torizon kept up by the maker. Weak points: lifetime published only as "2033+", small RAM, single-unit price above CM5.
3. **Ask PHYTEC for a phyCORE-i.MX 93 quotation.** It has the longest published lifetime found, the industrial grade and documented secure boot. At an acceptable price it should displace the second choice and possibly the first.
4. **Ask MYIR for price and a written supply commitment on MYC-LMX9X.** It may cost about half of CM5, but no lifetime is published. The module is a 37 x 39 mm, 218-pad LGA part [C15] that is soldered down, so it cannot be exchanged in Ethiopia the way a plug-in module can (JUDGEMENT).

## 4. Microcontrollers

### 4.1 Comparison

Temperature is ambient unless noted. "WD" means an independent watchdog on its own oscillator plus a window watchdog.

| Part | Core | Flash / RAM | CAN FD | Ethernet | Temperature grade | Error protection, WD, security | Package | Lifecycle | Label |
|---|---|---|---|---|---|---|---|---|---|
| **STM32H563** | Cortex-M33 250 MHz, TrustZone | 1 or 2 MB / 640 KB | 2 | 1 MAC | Suffix 6: 85 °C; 7: 105 °C (both LDO only); 3: 125 °C (SMPS version only) | Flash ECC; 64 KB SRAM2 ECC, 320 KB SRAM3 optional ECC; WD; ST-iROT secure boot; ECDSA signature check | LQFP64 to 176, VFQFPN68, BGA | Full production [M1] | READ |
| STM32H723 | Cortex-M7 550 MHz | to 1 MB / 564 KB | 3 | 1 MAC | **85 °C only** | Flash and all SRAM ECC; WD | LQFP100/144, BGA | Production data [M2] | READ |
| STM32H743 | Cortex-M7 480 MHz | to 2 MB / 1 MB | not extracted | 1 MAC | 85 °C | ECC; WD | LQFP100 to 208, BGA | Production data, January 2026 [M3] | READ |
| STM32H7S3 | Cortex-M7 600 MHz | **64 KB** / 620 KB; program in external flash | 2 | 1 MAC | 85 °C; H variant rated by 130 °C junction | Optional SRAM ECC; WD; root of trust; PSA level 2 and SESIP 3 "under certification" | LQFP100 to 176, BGA | Full production [M4] | READ |
| **STM32G0B1** | Cortex-M0+ | 128 to 512 KB / 144 KB | 2 | no | Suffix 6: 85 °C; 7: 105 °C; 3: 125 °C | Flash ECC; parity on 128 KB SRAM; WD; securable flash area | 32 to 100 pins: LQFP, UFQFPN, BGA | Production data, February 2026 [M5] | READ |
| STM32G474 | Cortex-M4F 170 MHz | to 512 KB / 128 KB | 3 | no | 85 or 125 °C | Flash ECC; SRAM parity; WD | LQFP48 to 128, UFQFPN48 | Production data [M6] | READ |
| STM32U575 | Cortex-M33, TrustZone | to 2 MB / 786 KB | not extracted | none seen | 85 or 125 °C | Flash ECC; optional SRAM ECC; WD | LQFP48 to 144, BGA | Production data [M7] | READ |
| NXP i.MX RT1060 | Cortex-M7 600 MHz | none / 1 MB | 3 CAN, FD count unclear | 2 x 10/100 | to 125 °C in one BGA package | ECC not mentioned | BGA only [M8] | Programme to **Sep 2033** [M10] | READ |
| NXP i.MX RT1170 | M7 1 GHz + M4 400 MHz | none / 2 MB | 3 | 2 x Gb with TSN (page also says 3) | NOT VERIFIED | Secure boot | BGA [M9] | Programme to **Feb 2036** [M10] | READ |
| NXP i.MX RT1180 | not read | | | | | | | Programme to **Oct 2040** [M10] | READ (date only) |
| NXP S32K1 | M0+ 48 MHz or M4F to 112 MHz | 128 KB to 2 MB | yes, count not stated | 10/100 | 105, 125 or 150 °C by grade | Flash ECC; watchdogs; secure boot; to ASIL B | QFN, LQFP, BGA [M11] | Programme to **Nov 2040** [M10] | READ |
| **NXP S32K3** | Cortex-M7 120 to 320 MHz; single, dual or lockstep | 512 KB to 12 MB | yes, count not stated | 100 Mbit/s or 1 Gbit/s | 125 °C, AEC-Q100 Grade 1 | Flash ECC; HSE secure boot; to ASIL D; free drivers | LQFP, HDQFP, BGA [M12] | Programme to **Feb 2042** [M10] | READ |
| Raspberry Pi RP2350 | 2 x M33 or RISC-V, 150 MHz | none or 2 MB stacked / 520 KB | **not listed** | not listed | NOT VERIFIED | Boot signing, TrustZone | QFN60, QFN80 | "at least January 2045" [M13] | READ |
| Microchip SAM E5x, dsPIC33C | NOT VERIFIED: page access failed, no second attempt | | | | | | | | |
| GigaDevice GD32G5 | Cortex-M33 to 216 MHz | not extracted | 3 | none seen | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | Longevity NOT VERIFIED [M16] | EXTRACT |
| GigaDevice GD32F5 | Cortex-M33 | not extracted | 2 | 1 | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | Longevity NOT VERIFIED [M17] | EXTRACT |
| GigaDevice GD32H7 | Cortex-M7 | not extracted | 3 | 2, plus an EtherCAT SubDevice controller | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | Newest versions: samples January 2027, production April 2027 [M18] | EXTRACT |
| Geehy APM32, Artery AT32 | NOT VERIFIED: not researched | | | | | | | | |

ST longevity: ST runs a 10-year programme renewed every year and tracked per part number [M14]. ST's H563 product pages give **10 years from 2026-01-01, so January 2036** [M15] (both EXTRACT). The date for STM32G0B1 is NOT VERIFIED. Toolchains: ST, NXP S32 Design Studio (GCC, free drivers) [M12].

### 4.2 Price and stock

All EXTRACT, seen 2026-12-15, undated pages. All priced parts are **suffix 6 (85 °C)**; no price was found for the recommended suffix 7.

| Part | Price | Stock | Source |
|---|---|---|---|
| STM32G0B1CBT6 (128 KB, LQFP48) | LCSC USD 1.16 to 1.20 at 1,000; DigiKey 2.30 at 500 and 2.20 at 1,500; TME 3.18 at 100 | LCSC 1,410 to 3,103 depending on page; DigiKey 2,890, lead time 20 weeks; TME 0 | [M19], [M20], [M21] |
| STM32G0B1RET6 (512 KB, LQFP64) | LCSC USD 1.56 to 1.61 at 960 | LCSC 755 to 3,748 depending on page | [M22] |
| STM32H563VIT6 (2 MB, LQFP100) | TME EUR 7.21 for one, 4.98 at 50; element14 NZ 14.19 (local currency) for one, 9.07 at 500 | TME 0; element14 540 incoming | [M23], [M24] |
| STM32H563ZIT6 (2 MB, LQFP144) | TME USD 9.70 for one, 6.86 at 25 | TME 0; RS 722 | [M25], [M26] |
| S32K3, RT1060, RT1170, STM32G4, H7, U5, GD32 | NOT VERIFIED | NOT VERIFIED | |

TME shows zero stock on all three ST parts it lists, and DigiKey quotes 20 weeks for the G0B1. Order MCUs for the prototype early, and hold production stock.

### 4.3 Choice

1. **HEAD-RT first: STM32H563, 2 MB, temperature suffix 7 (105 °C, LDO supply), LQFP100 or LQFP144.** Two CAN FD ports (I/O bus and lighting bus), Ethernet, ECC flash and root of trust in a leaded package that a factory can inspect. Ordering trap: suffix 3 (125 °C) exists only with the SMPS pin-out [M1].
2. **HEAD-RT second: NXP S32K3.** Longer published longevity, lockstep and better safety documentation. It is a different software platform, so it is a strategic alternative and not a drop-in. Part number, CAN FD count and price are open.
3. STM32H723 is faster, but its highest grade is 85 °C ambient, which leaves little margin inside a warm HEAD.
4. **Module MCU first: STM32G0B1, suffix 7, LQFP48.** Its USARTs run to 8 Mbit/s [M5], so the same chip also supports the RS-485 fallback bus.
5. **Module MCU second: STM32G4 family.** Same maker's tools, stronger core, more analog. It protects against a shortage of one part, not against a problem at ST. The candidate from another maker is GigaDevice GD32G5 (3 x CAN FD), but its temperature grade, price, lifetime and pin layout are unknown. Keep the firmware behind a hardware-abstraction layer so that such a move stays possible.
6. RP2350 has the longest lifetime promise but no CAN controller listed. It suits a DMX-only function block at most.

## 5. Module bus

### 5.1 Comparison for 40 modules

| | CAN FD | RS-485, own protocol | EtherCAT in the rail | 10BASE-T1S | SPI / I2C |
|---|---|---|---|---|---|
| Node limit | Over 100 in theory by load with TCAN1462-Q1; practical number lower [B2] (READ) | Depends on transceiver unit load: NOT VERIFIED | Not a limit at 40 (JUDGEMENT; the figure often quoted, 65,535, is NOT VERIFIED) | LAN8650/1: up to 9 transmit opportunities per PLCA cycle [B8] (EXTRACT). 40 nodes NOT VERIFIED | Arduino Opta: 5 expansions on I2C [B15], [B26] |
| Time for 40 modules, 8 B in each (section 6) | 4.2 ms at 1/2 Mbit/s; 2.5 ms at 1/5 | 3.2 ms at 4 Mbit/s; 2.0 ms at 8 | about 0.1 ms | about 2.8 ms | not calculated |
| Silicon per module | Port in the MCU + transceiver | Port in the MCU + transceiver | Controller chip + MCU. ET1100: 128-ball BGA, price on request [B9]. LAN9253 price NOT VERIFIED | MAC-PHY: NCN26010 listed at USD 3.33 to 4.00 [B7] (READ) | none |
| Error handling (general knowledge) | In hardware: CRC, acknowledge, automatic repeat, error counters | All in our firmware | In hardware | Ethernet CRC, no repeat | none |
| Hot plug | Transceivers specified glitch-free at power up and down [B1], [B2] (READ) | Transceiver dependent | Interrupts the modules behind it (JUDGEMENT) | NOT VERIFIED | poor |
| Stack and licence | CANopenNode: Apache 2.0, LSS master and slave, CAN FD not mentioned [B10]. lely-core: Apache 2.0, FD not mentioned [B11] (READ) | Own code | SOEM: GPLv3 or commercial [B12]. SOES: repository file says GPLv2 with a linking exception [B13]; the maker's page says GPLv3, "not intended for production use", commercial from EUR 490 a year plus EUR 3,000 sign-up [B14] (READ) | IP stack | Own code |
| Organisation fees | CANopen vendor ID EUR 1,500 plus VAT for non-members, free for members (2023 form) [B16] (EXTRACT). Not needed for a private protocol (JUDGEMENT) | none | ETG membership and vendor ID free, but mandatory for device makers [B17] (EXTRACT) | NOT VERIFIED | none |
| Verdict | **First** | **Second** | Keep for a possible external fieldbus port | Reject for now: node limit | Reject |

### 5.2 What commercial systems do

| System | Internal bus facts found | Label |
|---|---|---|
| Arduino Opta | I2C plus a UART bus; DETECT IN and DETECT OUT pins; address assigned by position, starting at 0x0B [B15]; 5 expansions [B26] | EXTRACT |
| Revolution Pi PiBridge | RS-485 at 115,200 baud plus two 100 Mbit/s Ethernet channels; 4 lines for start-up and position detection; modules are enabled one after another; end modules switch termination on; 10 expansion modules [B18] | READ |
| WAGO 750 | Up to 250 modules depending on head station; 768 mm maximum from head to end module before the row must be split [B19] | READ |
| WAGO 750 cycle | 1 ms minimum; over 5 ms with only 16 mixed modules, according to a gateway maker [B20] | EXTRACT |
| Phoenix Contact Axioline F | 63 devices; local bus cycle typically about 10 µs [B21] | EXTRACT |
| Weidmüller u-remote | 64 modules; 256 DI/DO in 20 µs; 48 Mbit/s (2014 to 2015 catalogues) [B22] | EXTRACT |
| Siemens ET 200SP | 64 I/O modules with IM 155-6 PN HF [B23]. Backplane cycle NOT VERIFIED | EXTRACT |
| Beckhoff EtherCAT Terminals | EK1100 converts 100BASE-TX to E-bus; 100 Mbit/s; about 1 µs delay; 2 A bus supply [B24]. LVDS signalling NOT VERIFIED | EXTRACT |
| Inovance GL20 | 16 or 32 modules (documents conflict); internal bus to 100 Mbit/s, 2 A [B25] | EXTRACT |
| Odot, Xinje | NOT VERIFIED: no results | |

The large makers use fast proprietary buses. WAGO's millisecond-class cycle shows that 5 to 10 ms is a credible target for a first product (JUDGEMENT).

### 5.3 CAN FD transceivers

| Part | Isolated | Data rate | Bus fault voltage | Common mode | Loop delay, maximum | ESD on bus pins | Temperature | Package | Price, stock | Label |
|---|---|---|---|---|---|---|---|---|---|---|
| **TCAN1462-Q1** (signal improvement, CiA 601-4) | no | 8 Mbit/s | ±58 V | ±12 V | 160 ns at 3.3 V I/O, 190 ns at 1.8 V | IEC protection stated | 125 °C, Grade 1 | SOIC-8, VSON-8, SOT-23-8 | V version, SOIC-8 (EXTRACT): LCSC from USD 0.63, 737 in stock; TME 1.05 at 1,000, stock 0; one DigiKey page on backorder, 12 weeks [B27], [B28], [B29]. ACTIVE [B4] | READ [B2] |
| TCAN1044A-Q1 | no | 5 Mbit/s, 8 in simple networks | ±58 V | ±12 V | not extracted | ±8 kV contact (ISO 10605) | 125 °C, Grade 1 | same three | AV version, SOIC-8 (EXTRACT): LCSC USD 0.46 at 1,000, 1,826 in stock; DigiKey about 0.49 at 500, 4,874 in stock [B30], [B31]. ACTIVE [B3] | READ [B1] |
| ISO1042 | 5 kV, 1 min | 5 Mbit/s | ±70 V | ±30 V | 215 ns | ±16 kV HBM | 125 °C | SOIC-8 wide, SOIC-16 | NOT VERIFIED; datasheet revised August 2026 [B5] | READ |
| ISO1044B | 3 kV, 1 min | 5 Mbit/s | ±58 V | ±12 V | 219 ns | ±10 kV HBM, ±8 kV IEC | 125 °C | SOIC-8 | NOT VERIFIED [B6] | READ |

TI states that TCAN1462-Q1 is pin-compatible with TCAN1044A-Q1 [B2]. One search for NXP TJA1443, TJA1463 and TJA1462 returned no data, and Chinese equivalents were not researched: NOT VERIFIED. A second maker must be confirmed before layout.

**Bus silicon per module:** CAN FD = transceiver only, about USD 0.46 to 0.63, since the controller is inside the MCU. 10BASE-T1S = about USD 3.33 for the NCN26010. Over 40 modules the difference is about USD 110 (CALC).

**Isolation:** the modules share one 24 V supply, rail and housing row. Isolating every bus port buys little and costs an isolated supply each time. Put isolation on the field side, and use an isolated CAN FD port only where the bus leaves the row for a second rail (JUDGEMENT).

## 6. Arithmetic: bus time for 40 modules

### 6.1 Inputs

Process data per module and cycle (design assumption, to be confirmed in the protocol specification):

| Module | Out from HEAD | In to HEAD |
|---|---|---|
| DO-16 | 2 B outputs; 8 B if sent individually with enable mask, sequence and spare | 8 B: 2 B read-back, 2 B overload, 2 B open load, 1 B status, 1 B counter |
| DI-16 | none | 8 B: 2 B state, 4 B edge or counter data, 1 B status, 1 B counter |
| AIO-4 | 8 B: 4 x 16 bit | 12 B: 8 B values, 4 B status and counter |
| DMX-4 | 2,048 B per refresh (4 x 512) | 8 B status |

CAN FD frame model: 11-bit identifier, bit-rate switching. Bits at the slow rate: 17 header + 4 worst-case stuff + 12 trailer and gap = **33**. Bits at the fast rate: 5 + 8n + worst-case dynamic stuff (one per 4 bits) + stuff count 4 + CRC 17 (up to 16 B) or 21 + fixed stuff 6 or 7 + delimiter 1 = **114 for 8 B and 679 for 64 B**. The frame layout is from general knowledge of ISO 11898-1, not from a source read here. Confirm with a bus analyser.

"1/5" means 1 Mbit/s arbitration and 5 Mbit/s data.

| Frame time, worst case | 1/2 | 1/5 | 1/8 |
|---|---|---|---|
| 0 B (sync) | 50.0 µs | 39.8 µs | 37.2 µs |
| 8 B | 33 + 114/2 = 90.0 µs | 33 + 114/5 = 55.8 µs | 47.2 µs |
| 12 B | 110.0 µs | 63.8 µs | 52.2 µs |
| 16 B | 130.0 µs | 71.8 µs | 57.2 µs |
| 64 B | 33 + 679/2 = 372.5 µs | 33 + 679/5 = 168.8 µs | 117.9 µs |

### 6.2 Results, CAN FD

| Case | Frames | 1/2 | 1/5 | 1/8 |
|---|---|---|---|---|
| A. 40 x DO-16, every module addressed separately | 40 x 8 B out, 40 x 8 B in | 7.20 ms | 4.46 ms | 3.78 ms |
| **B. 40 x DO-16, outputs grouped in broadcast frames** | sync + 64 B + 16 B (80 B of outputs) + 40 x 8 B in | **4.15 ms** | **2.51 ms** | 2.10 ms |
| C. 40 x AIO-4, separately (worst case) | sync + 40 x 8 B out + 40 x 12 B in | 8.05 ms | 4.82 ms | 4.02 ms |
| D. Realistic 40: 16 DO, 14 DI, 8 AIO, 2 DMX (status only) | sync + 32 B + 64 B out; 32 x 8 B + 8 x 12 B in | 4.40 ms | 2.61 ms | 2.16 ms |

Load for case D: 44 % of a 10 ms cycle at 1/2; 52 % of a 5 ms cycle at 1/5. Case C fits 10 ms at 1/2 (81 %) but fills 96 % of 5 ms at 1/5, so its outputs must be grouped too. Staying below about 70 % leaves room for repeats, events and firmware download (JUDGEMENT).

Modules possible in a **1 ms** cycle at 1/5 and 70 % load: (700 - 39.8 - 168.8) / 55.8 = **8**.

### 6.3 DMX

One full DMX frame: 513 slots x 44 µs + about 0.1 ms break = about 22.7 ms, or 44 a second (DMX timing from general knowledge). Four ports need 2,048 B = 32 frames of 64 B every 22.7 ms:

- 1/2: 32 x 372.5 µs = 11.9 ms, **53 % of the bus for one module**
- 1/5: 32 x 168.8 µs = 5.4 ms, **24 % of the bus for one module**

Case D in a 5 ms cycle at 1/5 plus two full DMX-4 modules is 52 % + 48 % = 100 %: **not possible on one bus**. Use the second CAN FD port of the STM32H563 for lighting (two, at most three, DMX-4 modules at 1/5), or an Ethernet link.

### 6.4 Alternatives

| Bus | Calculation, 40 modules | Result |
|---|---|---|
| RS-485 at 4 Mbit/s; 10 bits per byte, 7 B overhead per message, 20 µs assumed turnaround | Broadcast outputs 87 B x 10 / 4 = 0.22 ms; 40 x (22 B x 10 / 4 + 20 µs) = 3.00 ms | 3.2 ms |
| RS-485 at 8 Mbit/s (STM32G0B1 USART limit) | as above | 2.0 ms; hard on layout and receiver timing |
| EtherCAT, 100 Mbit/s | (640 B data + 52 B overhead) x 8 / 100 = 55 µs + 40 x about 1 µs | about 0.1 ms |
| 10BASE-T1S, 10 Mbit/s | minimum frame with gaps 84 B = 67.2 µs; 40 replies + one broadcast | about 2.8 ms before PLCA overhead |

### 6.5 Electrical check

- **Load:** 40 transceivers at 40 kΩ minimum [B2] = 1,000 Ω in parallel with 60 Ω termination = **56.6 Ω**, inside the 50 to 65 Ω range quoted in the TI datasheet. With ISO1042 or ISO1044B at 30 kΩ minimum [B5], [B6]: 55.4 Ω, still inside.
- **Arbitration at 1 Mbit/s:** round trip = 2 x (190 ns loop + about 1 m x 5.5 ns/m) = about 390 ns of a 1,000 ns bit. Acceptable. Isolated parts: about 450 ns, also acceptable.
- **Data phase at 5 Mbit/s** is the risk: 40 connectors and stubs load a 200 ns bit. This is why the signal-improvement transceiver is proposed. Prove it on a 40-node rig. Until then treat 2 Mbit/s as the planning rate.

### 6.6 Proposed bus

1. CAN FD: 1 Mbit/s arbitration, 2 Mbit/s data as baseline, 5 Mbit/s as target. Cycle 10 ms baseline, 5 ms target.
2. Outputs grouped in broadcast frames and applied by every module at the sync frame. Each output module switches off by itself when the sync stops.
3. A separate output-enable line driven by the HEAD watchdog, independent of the bus.
4. Position detection by a DETECT IN / DETECT OUT chain. LSS is the fallback.
5. Termination at the HEAD and in an end cover.
6. A small private protocol. CANopenNode does not mention FD support, and a closed rail bus gains little from CANopen (JUDGEMENT).

## 7. Supporting parts for the HEAD

### 7.1 Watchdogs and supervisors

| Part | Type | Timing | Supply | Temperature | Package | Lifecycle | Price, stock (seen 2026-12-15) | Label |
|---|---|---|---|---|---|---|---|---|
| **TI TPS3430** | **Window** | Fixed windows, for example 22.5 to 55 ms typical; a capacitor sets the upper limit from 62.7 ms to 77 s [P2] | 1.6 to 6.5 V, 10 µA | -40 to +125 °C junction | VSON-10, 3 x 3 mm | ACTIVE [P1] | LCSC USD 0.75 at 1,000+, 637 in stock [P3] (a second LCSC page showed 1.26 and 220); DigiKey 1.063 at 3,000 [P4] (EXTRACT) | READ, price EXTRACT |
| TI TPS3850 | **Window** plus over- and undervoltage, 0.8 % | Programmable | NOT VERIFIED | -40 to +125 °C (Q1 version, EXTRACT) | VSON-10 | ACTIVE [P5] | NOT VERIFIED | READ |
| TI TPS3852 | Window plus undervoltage | NOT VERIFIED | | | VSON-8 | NOT VERIFIED [P6] | NOT VERIFIED | EXTRACT |
| ADI MAX6752, MAX6753 | Window | Capacitor set | | -40 to +125 °C | NOT VERIFIED | Production [P7] | NOT VERIFIED | EXTRACT |
| ADI MAX6369 to MAX6374 | Timeout | 1 ms to 60 s, pin set | 2.5 to 5.5 V | -40 to +125 °C | SOT23-8 | Production [P8] | NOT VERIFIED | EXTRACT |
| ADI MAX16152 to MAX16155 | Timeout; **±50 % accuracy** | NOT VERIFIED | 1.2 to 5.5 V, 400 nA | NOT VERIFIED | WLP-6, SOT23-6 | NOT VERIFIED [P9] | NOT VERIFIED | EXTRACT |
| ST STWD100 | Timeout | 3.4 ms, 6.3 ms, 102 ms or 1.6 s | 2.7 to 5.5 V | -40 to +125 °C | SOT23-5 | NOT VERIFIED [P10] | NOT VERIFIED | EXTRACT |

With TPS3430 set to CWD open, SET0 = 0, SET1 = 0, the window is safely open from 25.9 ms to 46.8 ms over tolerance [P2]. With a 10 ms scan, service it every third or fourth scan. TPS3430 does not supervise the supply: add a reset supervisor, or use TPS3850. Second source: MAX6752/6753 do a similar job but are not a drop-in.

### 7.2 Secure elements

| Part | Certification | Temperature | Minimum order | Lifecycle | Price | Label |
|---|---|---|---|---|---|---|
| Microchip ATECC608B | | | | **Not recommended for new designs** [P11] | | EXTRACT |
| **Microchip ATECC608C** | NOT VERIFIED | -40 to +85 °C [P12] | Trust&GO 10 units [P22]; TrustFLEX production orders 2,000 [P23] | Recommended replacement, functional drop-in [P24] | about USD 0.75 reel, 1.04 tube [P13], date unknown | EXTRACT |
| NXP SE050 / SE051 / SE052 | CC EAL 6+ | NOT VERIFIED | NOT VERIFIED | NXP 10-year minimum for participating parts [P14] | NOT VERIFIED | EXTRACT |
| ST STSAFE-A120 | CC EAL5+ | -40 to +105 °C (family figure) [P25] | 5,000 for ST personalisation [P25] | Active [P15] | NOT VERIFIED | EXTRACT |

First ATECC608C (small minimum order suits low volume); second STSAFE-A120 (higher temperature). They use different command sets and are not interchangeable.

### 7.3 Clock, storage, Ethernet

| Part | Facts | Price | Label |
|---|---|---|---|
| **Micro Crystal RV-3032-C7** | ±2.5 ppm from -40 to +85 °C, about 79 s a year (CALC); 160 nA; 1.3 to 5.5 V; to +105 °C; I2C [P16] | USD 3.53 for one at JLCPCB [P18] (EXTRACT) | READ |
| Micro Crystal RV-3028-C7 | ±1 ppm at 25 °C only; 45 nA; 1.1 to 5.5 V [P17] | DigiKey USD 1.25 to 1.66 at 1,000 [P19] (EXTRACT) | READ |
| NXP PCF2131 | ±3 ppm typical, ±8 ppm worst, -40 to +85 °C; 64 nA; 10-year programme [P20] | NOT VERIFIED | EXTRACT |
| CM5 built-in clock | A CR2032 lasts over 3 years with CM5 unpowered [C11] | included | READ |
| Swissbit EM-36 eMMC | pSLC mode, 153-ball BGA, industrial -40 to +85 °C [P21]. Endurance and retention NOT VERIFIED | NOT VERIFIED | EXTRACT |
| Swissbit EM-30 eMMC | 3D TLC, part-configurable to pSLC [P26]. Endurance NOT VERIFIED | NOT VERIFIED | EXTRACT |
| Ethernet switch (KSZ8863 and alternatives), industrial microSD | NOT VERIFIED: never researched | | |

Use RV-3032-C7 for a cabinet that is hot for months; the cheaper RV-3028-C7 states its accuracy at 25 °C only. Keep the PLC program, retained data and event memory on the HEAD-RT side, not on the compute module's eMMC, so that flash wear on Linux cannot stop the PLC (JUDGEMENT). The endurance of the eMMC fitted to CM5 was not found in the documents read.

## 8. Open questions

| # | Question | Why it matters | How to close it |
|---|---|---|---|
| 1 | Does CM5 hold full speed in the HEAD housing at 60 °C air? | Decides first choice | Thermal test with heat spreader; log clock and temperature |
| 2 | CM5 secure boot: supported, and with what key handling? | Signed updates | Raspberry Pi documentation; not in the datasheet text read |
| 3 | phyCORE-i.MX 93 and MYIR MYC-LMX9X: price at 100 and 1,000, minimum order, written lifetime | May change the first choice | Quotations |
| 4 | Verdin AM62 power draw, current lifetime date, price at 100 | Second choice | Toradex quotation; its product page refused automated reading |
| 5 | STM32G0B1 longevity date | 10 to 15 year support | ST product page, "Quality and Reliability" table |
| 6 | Price and stock of suffix 7 STM32H563 and STM32G0B1 | All prices found are for 85 °C parts | Distributor quotations |
| 7 | S32K3: exact part, CAN FD count, RAM, price | Second source for HEAD-RT | NXP datasheet and quotation |
| 8 | Is suffix 6 enough? | Cost and availability. At 60 °C cabinet air, 85 °C ambient leaves 25 K for heating inside the housing | Measure inside-housing air at full load |
| 9 | 5 Mbit/s data phase with 40 nodes | 5 ms cycle target | Rig test with eye measurement and injected disturbance |
| 10 | Second-maker CAN FD transceiver with the same footprint | Single-source risk | Compare NXP, Infineon and Chinese datasheets |
| 11 | GD32G5 temperature grade, lifetime, pin layout | Chinese second source | GigaDevice datasheet |
| 12 | Ethernet switch, microSD and eMMC endurance | HEAD-CPU design | New research; nothing gathered |
| 13 | Transceiver hot-plug and module exchange under power | Service procedure | Connector with leading ground pins, then test |
| 14 | Altitude: clearances and component ratings at 2,350 m | Housing and isolation design | Check against the applied product standard; not part of this note |

Not covered at all: Microchip SAM E5x and dsPIC33C, Geehy APM32, Artery AT32, Odot and Xinje internal buses, LTC2917/2918, Infineon OPTIGA, RV-3032-C7 price at volume.

## 9. Proposed decisions

| Decision | First | Second | What would change it |
|---|---|---|---|
| D-008 compute module | CM5 2 GB / 16 GB | Verdin AM62 Dual 1 GB IT | Thermal test at 60 °C fails; phyCORE-i.MX 93 quotation; a firm secure-boot requirement |
| D-006 HEAD-RT MCU | STM32H563 (suffix 7) | NXP S32K3 | A firm 15-year supply requirement (ST commits to January 2036); HEAD-RT stock problems |
| D-006 module MCU | STM32G0B1 (suffix 7) | STM32G4 | Price, or a proven Chinese second source |
| D-007 module bus | CAN FD, 1/2 Mbit/s, 1/5 as target | RS-485 at 4 Mbit/s on the same MCU | 40-node rig test fails, or a 1 ms cycle becomes a requirement |

## 10. Sources

All accessed 2026-12-15. R = read at source; E = search extract only.

| Code | R/E | URL |
|---|---|---|
| C1 | R | https://www.raspberrypi.com/products/compute-module-5/ |
| C2 | R | https://pip-assets.raspberrypi.com/categories/944-raspberry-pi-compute-module-5/documents/RP-008181-DS-10-cm5-product-brief.pdf |
| C3 | R | https://www.raspberrypi.com/products/compute-module-4/ |
| C4 | R | https://developer.toradex.com/hardware/verdin-som-family/modules/verdin-am62/ |
| C5 | E | https://toradex.com/computer-on-modules/verdin-arm-family/ti-am62 |
| C6 | E | https://nz.element14.com/toradex/00711200/com-1ghz-512mb-arm-cortex-a53/dp/4759327 |
| C7 | E | https://www.digikey.de/en/products/detail/toradex-ag/741200/28022864 |
| C8 | R | https://developer.toradex.com/hardware/verdin-som-family/modules/verdin-imx8m-plus/ |
| C9 | R | https://developer.toradex.com/hardware/verdin-som-family/modules/verdin-imx95/ |
| C10 | R | https://www.phytec.eu/en/produkte/system-on-modules/phycore-imx-91-93/ |
| C11 | R | https://pip-assets.raspberrypi.com/categories/944-raspberry-pi-compute-module-5/documents/RP-008180-DS-7-cm5-datasheet.pdf |
| C12 | E | https://www.tomshardware.com/raspberry-pi/raspberry-pi-compute-module-5-review |
| C13 | E | https://www.raspberrypi.com/news/more-memory-driven-price-rises/ |
| C14 | E | https://www.phoronix.com/news/Raspberry-Pi-5-2GB-Price-77.50 |
| C15 | R | https://myirtech.com/list.asp?id=757 |
| C16 | E | https://www.cnx-software.com/2024/05/13/nxp-i-mx-93-based-system-on-modules-launched-by-myir-variscite-and-compulab/ |
| C17 | E | https://www.digikey.com.br/en/products/detail/myir-tech-limited/MYC-LD257-8E1D-150-I/25928195 |
| C18 | E | https://www.mouser.com/c/embedded-solutions/computing/?series=ST |
| M1 | R | https://www.st.com/resource/en/datasheet/stm32h563ag.pdf |
| M2 | R | https://www.st.com/resource/en/datasheet/stm32h723zg.pdf |
| M3 | R | https://www.st.com/resource/en/datasheet/stm32h743zi.pdf |
| M4 | R | https://www.st.com/resource/en/datasheet/stm32h7s3l8.pdf |
| M5 | R | https://www.st.com/resource/en/datasheet/stm32g0b1ce.pdf |
| M6 | R | https://www.st.com/resource/en/datasheet/stm32g474re.pdf |
| M7 | R | https://www.st.com/resource/en/datasheet/stm32u575zi.pdf |
| M8 | R | https://www.nxp.com/products/i.MX-RT1060 |
| M9 | R | https://www.nxp.com/products/i.MX-RT1170 |
| M10 | R | https://www.nxp.com/products/nxp-product-information/nxp-product-programs/product-longevity:PRDCT_LONGEVITY_HM |
| M11 | R | https://www.nxp.com/products/S32K1 |
| M12 | R | https://www.nxp.com/products/S32K3 |
| M13 | R | https://www.raspberrypi.com/products/rp2350/ |
| M14 | E | https://community.st.com/t5/stm32-mcus/how-to-check-stm32-part-numbers-longevity/ta-p/863108 |
| M15 | E | https://www.st.com/en/microcontrollers-microprocessors/stm32h563vi.html |
| M16 | E | https://www.mouser.in/new/gigadevice/gigadevice-gd32g5-mcus |
| M17 | E | https://www.gigadevice.com/product/mcu/high-performance-mcus/gd32f5xx-series |
| M18 | E | https://www.cnx-software.com/2026/11/17/750-mhz-gigadevice-gd32h7-cortex-m7-mcu-family-gets-up-to-9-5mb-flash-ethercat-for-industrial-applications/ |
| M19 | E | https://lcsc.com/product-detail/Microcontroller-Units-MCUs-MPUs-SOCs_STMicroelectronics-STM32G0B1CBT6_C2847904.html |
| M20 | E | https://www.digikey.com/en/products/detail/stmicroelectronics/STM32G0B1CBT6/18086231 |
| M21 | E | https://www.tme.eu/si/en/details/stm32g0b1cbt6/st-microcontrollers/stmicroelectronics/ |
| M22 | E | https://lcsc.com/product-detail/image/STM32G0B1RET6_C2829307.html |
| M23 | E | https://www.tme.eu/en/details/stm32h563vit6/st-microcontrollers/stmicroelectronics/ |
| M24 | E | https://nz.element14.com/stmicroelectronics/stm32h563vit6/mcu-32bit-250mhz-lqfp-100/dp/4158082 |
| M25 | E | https://www.tme.eu/en/details/stm32h563zit6/st-microcontrollers/stmicroelectronics/ |
| M26 | E | https://nz.rs-online.com/web/p/microcontrollers/2695189 |
| B1 | R | https://www.ti.com/lit/ds/symlink/tcan1044a-q1.pdf |
| B2 | R | https://www.ti.com/lit/ds/symlink/tcan1462-q1.pdf |
| B3 | R | https://www.ti.com/product/TCAN1044A-Q1 |
| B4 | R | https://www.ti.com/product/TCAN1462-Q1 |
| B5 | R | https://www.ti.com/lit/ds/symlink/iso1042.pdf |
| B6 | R | https://www.ti.com/lit/ds/symlink/iso1044.pdf |
| B7 | R | https://www.onsemi.com/products/interfaces/ethernet-controllers/NCN26010 |
| B8 | E | https://microchip.com/en-us/product/lan8651 |
| B9 | R | https://www.beckhoff.com/en-en/products/i-o/ethercat-development-products/elxxxx-etxxxx-fbxxxx-hardware/et1100.html |
| B10 | R | https://github.com/CANopenNode/CANopenNode |
| B11 | R | https://gitlab.com/lely_industries/lely-core |
| B12 | R | https://raw.githubusercontent.com/OpenEtherCATsociety/SOEM/master/LICENSE.md |
| B13 | R | https://raw.githubusercontent.com/OpenEtherCATsociety/SOES/master/LICENSE |
| B14 | R | https://rt-labs.com/product/soes/ |
| B15 | E | https://github.com/arduino-libraries/Arduino_Opta_Blueprint |
| B16 | E | https://old.can-cia.org/fileadmin/resources/documents/vendor_id_order_form_2023_10_17.pdf |
| B17 | E | https://www.ethercat.org/en/vendor_id.html |
| B18 | R | https://revolutionpi.com/en/blog/pibridge |
| B19 | R | https://techdocs.wago.com/io-system/750_753/system/en-US/75313163.html |
| B20 | E | https://docs.iba-ag.com/helpsetid=ibaW-750&externalid=W750_zykluszeiten_des_k-busses&Language=en-us&publicationversion=1.9 |
| B21 | E | https://mm.digikey.com/Volume0/opasdata/d220001/medias/docus/1164/AXL_F_BK_S3.pdf |
| B22 | E | https://elektromat-fr.de/wp-content/uploads/2014/02/u-remote_1435490000.pdf |
| B23 | E | https://mall.industry.siemens.com/mall/en/WW/Catalog/Product/6ES7155-6AU01-0BN0 |
| B24 | E | https://www.beckhoff.com/en-us/products/i-o/ethercat-terminals/ek1xxx-bk1xx0-ethercat-coupler/ek1100.html |
| B25 | E | https://www.inovance.eu/products/plcs-hmis/gl20-i/o-modules |
| B26 | E | https://docs.arduino.cc/hardware/opta-digital-exp/ |
| B27 | E | https://lcsc.com/datasheet/lcsc_datasheet_2309210145_Texas-Instruments-TCAN1462VDRQ1_C7399456.pdf |
| B28 | E | https://www.tme.com/us/en-us/details/tcan1462vdrq1/can-interfaces-integrated-circuits/texas-instruments/ |
| B29 | E | https://www.digikey.gr/en/products/detail/texas-instruments/TCAN1462VDRQ1/17394978 |
| B30 | E | https://www.lcsc.com/product-detail/C3234993.html |
| B31 | E | https://www.digikey.com.br/en/products/detail/texas-instruments/TCAN1044AVDRQ1/18788431 |
| P1 | R | https://www.ti.com/product/TPS3430 |
| P2 | R | https://www.ti.com/lit/ds/symlink/tps3430.pdf |
| P3 | E | https://www.lcsc.com/product-detail/C2870545.html |
| P4 | E | https://www.digikey.com/en/products/detail/texas-instruments/TPS3430WDRCR/9597845 |
| P5 | R | https://www.ti.com/product/TPS3850 |
| P6 | E | https://www.ti.com/product/TPS3852 |
| P7 | E | https://www.analog.com/en/products/max6753.html |
| P8 | E | https://www.analog.com/en/products/max6369.html |
| P9 | E | https://www.analog.com/products/MAX16153 |
| P10 | E | https://st.com/en/reset-and-supervisor-ics/stwd100.html |
| P11 | E | https://www.microchip.com/en-us/product/atecc608b |
| P12 | E | https://onlinedocs.microchip.com/oxy/GUID-37C348DA-53FC-45CB-A3A3-9163D81C42E4-en-US-2/GUID-67185155-9838-416B-8F46-33923D075394.html |
| P13 | E | https://www.microchip.com/en-us/product/atecc608c-tngtls |
| P14 | E | https://www.nxp.com/products/:SE050 |
| P15 | E | https://www.st.com/en/secure-mcus/stsafe-a120.html |
| P16 | R | https://www.microcrystal.com/en/products/real-time-clock-rtc-modules/rv-3032-c7 |
| P17 | R | https://www.microcrystal.com/en/products/real-time-clock-rtc-modules/rv-3028-c7 |
| P18 | E | https://jlcpcb.com/partdetail/C3019759 |
| P19 | E | https://www.digikey.com/en/products/detail/micro-crystal-ag/RV-3028-C7-32-768KHZ-1PPM-TA-QC/10431070 |
| P20 | E | https://www.nxp.com/products/PCF2131 |
| P21 | E | https://www.mouser.com/datasheet/2/615/EM_36_fact_sheet-2853757.pdf |
| P22 | E | https://www.microchip.com/design-centers/security-ics/trust-platform/trust-go |
| P23 | E | https://onlinedocs.microchip.com/oxy/GUID-D9C7E12A-2E8F-497A-B0A0-38A2BA302F6D-en-US-2/GUID-ADB76E99-DC24-4AF5-9900-BED214AAAF86.html |
| P24 | E | https://onlinedocs.microchip.com/oxy/GUID-EC688158-B182-4FB8-9DA1-4B9EFB5BDCE1-en-US-1/GUID-25909627-AD26-4235-BAE4-A5A592AC80D5.html |
| P25 | E | https://www.st.com/resource/en/product_presentation/how-stsafe-contributes-to-cra-compliance.pdf |
| P26 | E | https://www.digikey.de/en/product-highlight/s/swissbit/em-30-36-e-mmc-5-1-embedded-storage-solution |

[C1]: https://www.raspberrypi.com/products/compute-module-5/
[C2]: https://pip-assets.raspberrypi.com/categories/944-raspberry-pi-compute-module-5/documents/RP-008181-DS-10-cm5-product-brief.pdf
[C3]: https://www.raspberrypi.com/products/compute-module-4/
[C4]: https://developer.toradex.com/hardware/verdin-som-family/modules/verdin-am62/
[C5]: https://toradex.com/computer-on-modules/verdin-arm-family/ti-am62
[C6]: https://nz.element14.com/toradex/00711200/com-1ghz-512mb-arm-cortex-a53/dp/4759327
[C7]: https://www.digikey.de/en/products/detail/toradex-ag/741200/28022864
[C8]: https://developer.toradex.com/hardware/verdin-som-family/modules/verdin-imx8m-plus/
[C9]: https://developer.toradex.com/hardware/verdin-som-family/modules/verdin-imx95/
[C10]: https://www.phytec.eu/en/produkte/system-on-modules/phycore-imx-91-93/
[C11]: https://pip-assets.raspberrypi.com/categories/944-raspberry-pi-compute-module-5/documents/RP-008180-DS-7-cm5-datasheet.pdf
[C12]: https://www.tomshardware.com/raspberry-pi/raspberry-pi-compute-module-5-review
[C13]: https://www.raspberrypi.com/news/more-memory-driven-price-rises/
[C14]: https://www.phoronix.com/news/Raspberry-Pi-5-2GB-Price-77.50
[C15]: https://myirtech.com/list.asp?id=757
[C16]: https://www.cnx-software.com/2024/05/13/nxp-i-mx-93-based-system-on-modules-launched-by-myir-variscite-and-compulab/
[C17]: https://www.digikey.com.br/en/products/detail/myir-tech-limited/MYC-LD257-8E1D-150-I/25928195
[C18]: https://www.mouser.com/c/embedded-solutions/computing/?series=ST
[M1]: https://www.st.com/resource/en/datasheet/stm32h563ag.pdf
[M2]: https://www.st.com/resource/en/datasheet/stm32h723zg.pdf
[M3]: https://www.st.com/resource/en/datasheet/stm32h743zi.pdf
[M4]: https://www.st.com/resource/en/datasheet/stm32h7s3l8.pdf
[M5]: https://www.st.com/resource/en/datasheet/stm32g0b1ce.pdf
[M6]: https://www.st.com/resource/en/datasheet/stm32g474re.pdf
[M7]: https://www.st.com/resource/en/datasheet/stm32u575zi.pdf
[M8]: https://www.nxp.com/products/i.MX-RT1060
[M9]: https://www.nxp.com/products/i.MX-RT1170
[M10]: https://www.nxp.com/products/nxp-product-information/nxp-product-programs/product-longevity:PRDCT_LONGEVITY_HM
[M11]: https://www.nxp.com/products/S32K1
[M12]: https://www.nxp.com/products/S32K3
[M13]: https://www.raspberrypi.com/products/rp2350/
[M14]: https://community.st.com/t5/stm32-mcus/how-to-check-stm32-part-numbers-longevity/ta-p/863108
[M15]: https://www.st.com/en/microcontrollers-microprocessors/stm32h563vi.html
[M16]: https://www.mouser.in/new/gigadevice/gigadevice-gd32g5-mcus
[M17]: https://www.gigadevice.com/product/mcu/high-performance-mcus/gd32f5xx-series
[M18]: https://www.cnx-software.com/2026/11/17/750-mhz-gigadevice-gd32h7-cortex-m7-mcu-family-gets-up-to-9-5mb-flash-ethercat-for-industrial-applications/
[M19]: https://lcsc.com/product-detail/Microcontroller-Units-MCUs-MPUs-SOCs_STMicroelectronics-STM32G0B1CBT6_C2847904.html
[M20]: https://www.digikey.com/en/products/detail/stmicroelectronics/STM32G0B1CBT6/18086231
[M21]: https://www.tme.eu/si/en/details/stm32g0b1cbt6/st-microcontrollers/stmicroelectronics/
[M22]: https://lcsc.com/product-detail/image/STM32G0B1RET6_C2829307.html
[M23]: https://www.tme.eu/en/details/stm32h563vit6/st-microcontrollers/stmicroelectronics/
[M24]: https://nz.element14.com/stmicroelectronics/stm32h563vit6/mcu-32bit-250mhz-lqfp-100/dp/4158082
[M25]: https://www.tme.eu/en/details/stm32h563zit6/st-microcontrollers/stmicroelectronics/
[M26]: https://nz.rs-online.com/web/p/microcontrollers/2695189
[B1]: https://www.ti.com/lit/ds/symlink/tcan1044a-q1.pdf
[B2]: https://www.ti.com/lit/ds/symlink/tcan1462-q1.pdf
[B3]: https://www.ti.com/product/TCAN1044A-Q1
[B4]: https://www.ti.com/product/TCAN1462-Q1
[B5]: https://www.ti.com/lit/ds/symlink/iso1042.pdf
[B6]: https://www.ti.com/lit/ds/symlink/iso1044.pdf
[B7]: https://www.onsemi.com/products/interfaces/ethernet-controllers/NCN26010
[B8]: https://microchip.com/en-us/product/lan8651
[B9]: https://www.beckhoff.com/en-en/products/i-o/ethercat-development-products/elxxxx-etxxxx-fbxxxx-hardware/et1100.html
[B10]: https://github.com/CANopenNode/CANopenNode
[B11]: https://gitlab.com/lely_industries/lely-core
[B12]: https://raw.githubusercontent.com/OpenEtherCATsociety/SOEM/master/LICENSE.md
[B13]: https://raw.githubusercontent.com/OpenEtherCATsociety/SOES/master/LICENSE
[B14]: https://rt-labs.com/product/soes/
[B15]: https://github.com/arduino-libraries/Arduino_Opta_Blueprint
[B16]: https://old.can-cia.org/fileadmin/resources/documents/vendor_id_order_form_2023_10_17.pdf
[B17]: https://www.ethercat.org/en/vendor_id.html
[B18]: https://revolutionpi.com/en/blog/pibridge
[B19]: https://techdocs.wago.com/io-system/750_753/system/en-US/75313163.html
[B20]: https://docs.iba-ag.com/helpsetid=ibaW-750&externalid=W750_zykluszeiten_des_k-busses&Language=en-us&publicationversion=1.9
[B21]: https://mm.digikey.com/Volume0/opasdata/d220001/medias/docus/1164/AXL_F_BK_S3.pdf
[B22]: https://elektromat-fr.de/wp-content/uploads/2014/02/u-remote_1435490000.pdf
[B23]: https://mall.industry.siemens.com/mall/en/WW/Catalog/Product/6ES7155-6AU01-0BN0
[B24]: https://www.beckhoff.com/en-us/products/i-o/ethercat-terminals/ek1xxx-bk1xx0-ethercat-coupler/ek1100.html
[B25]: https://www.inovance.eu/products/plcs-hmis/gl20-i/o-modules
[B26]: https://docs.arduino.cc/hardware/opta-digital-exp/
[B27]: https://lcsc.com/datasheet/lcsc_datasheet_2309210145_Texas-Instruments-TCAN1462VDRQ1_C7399456.pdf
[B28]: https://www.tme.com/us/en-us/details/tcan1462vdrq1/can-interfaces-integrated-circuits/texas-instruments/
[B29]: https://www.digikey.gr/en/products/detail/texas-instruments/TCAN1462VDRQ1/17394978
[B30]: https://www.lcsc.com/product-detail/C3234993.html
[B31]: https://www.digikey.com.br/en/products/detail/texas-instruments/TCAN1044AVDRQ1/18788431
[P1]: https://www.ti.com/product/TPS3430
[P2]: https://www.ti.com/lit/ds/symlink/tps3430.pdf
[P3]: https://www.lcsc.com/product-detail/C2870545.html
[P4]: https://www.digikey.com/en/products/detail/texas-instruments/TPS3430WDRCR/9597845
[P5]: https://www.ti.com/product/TPS3850
[P6]: https://www.ti.com/product/TPS3852
[P7]: https://www.analog.com/en/products/max6753.html
[P8]: https://www.analog.com/en/products/max6369.html
[P9]: https://www.analog.com/products/MAX16153
[P10]: https://st.com/en/reset-and-supervisor-ics/stwd100.html
[P11]: https://www.microchip.com/en-us/product/atecc608b
[P12]: https://onlinedocs.microchip.com/oxy/GUID-37C348DA-53FC-45CB-A3A3-9163D81C42E4-en-US-2/GUID-67185155-9838-416B-8F46-33923D075394.html
[P13]: https://www.microchip.com/en-us/product/atecc608c-tngtls
[P14]: https://www.nxp.com/products/:SE050
[P15]: https://www.st.com/en/secure-mcus/stsafe-a120.html
[P16]: https://www.microcrystal.com/en/products/real-time-clock-rtc-modules/rv-3032-c7
[P17]: https://www.microcrystal.com/en/products/real-time-clock-rtc-modules/rv-3028-c7
[P18]: https://jlcpcb.com/partdetail/C3019759
[P19]: https://www.digikey.com/en/products/detail/micro-crystal-ag/RV-3028-C7-32-768KHZ-1PPM-TA-QC/10431070
[P20]: https://www.nxp.com/products/PCF2131
[P21]: https://www.mouser.com/datasheet/2/615/EM_36_fact_sheet-2853757.pdf
[P22]: https://www.microchip.com/design-centers/security-ics/trust-platform/trust-go
[P23]: https://onlinedocs.microchip.com/oxy/GUID-D9C7E12A-2E8F-497A-B0A0-38A2BA302F6D-en-US-2/GUID-ADB76E99-DC24-4AF5-9900-BED214AAAF86.html
[P24]: https://onlinedocs.microchip.com/oxy/GUID-EC688158-B182-4FB8-9DA1-4B9EFB5BDCE1-en-US-1/GUID-25909627-AD26-4235-BAE4-A5A592AC80D5.html
[P25]: https://www.st.com/resource/en/product_presentation/how-stsafe-contributes-to-cra-compliance.pdf
[P26]: https://www.digikey.de/en/product-highlight/s/swissbit/em-30-36-e-mmc-5-1-embedded-storage-solution
