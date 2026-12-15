# Initial Component Research

| | |
|---|---|
| Document ID | LCP-HW-001 |
| Version | 0.1 |
| Date | 2026-12-15 |
| Responsible role | Electronics engineer (not yet named) |
| Status | DRAFT. Parts are proposals, not an approved parts list |
| Requirements covered | HW-002, HW-003, HW-007, HW-022 to HW-030, HW-040 to HW-043, MEC-001, MEC-002, MFG-004 |
| Related documents | RE-02, RE-04, Hardware_Architecture.md, Cost_Model.xlsx |
| Revision history | 0.1 first issue |

"Read" means read in the maker's own document. "Extract" means seen only in a search result: check it again before buying. Links are in RE-02 and RE-04. Prices were seen on 2026-12-15; none is a quote.

## 1. Proposed parts

| Function | Part | Key data | Temperature | Availability and price | Alternative | Evidence |
|---|---|---|---|---|---|---|
| Linux computer | Raspberry Pi CM5, 2 GB / 16 GB, no radio | 4 × Cortex-A76 | −20 to +85 °C | $92.50 maker's list; made to January 2036 or longer | Verdin AM62; phyCORE-i.MX 93 | Read |
| HEAD-RT controller | STM32H563, 2 MB, grade 7, LQFP100 | 250 MHz, 2 CAN FD, Ethernet, flash error correction | 105 °C | EUR 4.98 at 50 for the 85 °C part, no stock at that dealer (extract) | NXP S32K3, different tools | Read; price extract |
| Module controller | STM32G0B1, grade 7, LQFP48 | 2 CAN FD | 105 °C | About $1.20 to 2.20 for the 85 °C part; 20 weeks quoted by one dealer (extract) | STM32G4 | Read; price extract |
| Bus transceiver | TI TCAN1462-Q1 | 8 Mbit/s, ±58 V | 125 °C | From $0.63 (extract) | TCAN1044A-Q1, same maker. **No second maker found yet** | Read |
| Watchdog | TI TPS3430 | True window type | 125 °C (junction) | About $0.75 at 1,000 (extract) | MAX6752, not pin-compatible | Read |
| Identity chip | Microchip ATECC608C | Avoid ATECC608B: not for new designs | 85 °C | About $1 (extract) | ST STSAFE-A120, other commands | Extract |
| Clock | Micro Crystal RV-3032-C7 | ±2.5 ppm over −40 to +85 °C | 105 °C | $3.53 for one (extract) | RV-3028-C7 | Read |
| Valve driver | TI TPS274C65, 4 channels | 1.6 A per channel, current reading, broken-wire detection | – | $3.75 (design pack) | ST IPS8200HQ-1, 8 channels, 1 A | Read |
| Digital inputs | TI ISO1228, 8 channels | Isolated, type 1/3, wire-break detection | – | Not found | MAX22190, not verified at source | Read |
| Module housing | Phoenix Contact ME MAX; 35 mm wide for DO-16 | Rail bus 5 × 8 A | About 4.3 to 4.5 W allowed at 60 °C in a row | Not found | ME-IO: about 1.6 W at 60 °C (our estimate), too little for DO-16; Weidmüller CH20M, heat limit not found | Read |
| Field terminals | 5.08 mm pluggable, 12 A class | One group of eight 20 W valves draws 6.7 A | – | Not found | 8 A types only for signals | Read |

## 2. Valves: what is known

| Valve | Data | Evidence |
|---|---|---|
| Safe-Rain underwater valve, G1 and G1½ | 24 V DC, 20 W, 50 ms response, IP68 | Read |
| OASE VarioSwitch 015a | 24 V DC, 2 × 8 W | Extract |
| Crystal Choreoswitch | **12 V AC**, 6 W, up to 10 operations a second | Extract |
| Chinese fountain valves found | No power or response time published | – |

Not every fountain valve is 24 V DC. No maker publishes coil inductance. Both facts are the reason for M1-01 and M1-02.

## 3. What this means for DO-16

| Topic | Result | Label |
|---|---|---|
| Rating to aim for | 0.83 to 1.0 A per channel, with a stated largest inductance and switching rate | PROPOSED; HW-022 stays BLOCKED until valves are measured |
| Heat, 16 outputs at 0.83 A | 1.2 W in the drivers, 0.7 W in freewheel diodes at 5 operations a second (0.5 H assumed), about 1 W assumed for logic. Together about 3 W | Calculated |
| Fits ME MAX 35 mm at 60 °C? | Yes, with about 1.3 W to spare. Altitude is not included | Calculated |
| 33 W coils, 16 outputs at 1.4 A | 3.5 W + 2.0 W + 1 W = 6.5 W. Does not fit | Calculated. DO-16H needs fewer outputs on at once, a wider housing or another output stage. Its design is postponed |

## 4. Gaps

| Not verified | Needed by |
|---|---|
| Price and stock of the 105 °C versions | M1-08 |
| ST's written longevity date for both exact parts (10 years from January 2026 seen in an extract) | G1 |
| Second maker for the bus transceiver | G1 |
| Analog Devices parts: drivers, inputs, analog, isolated RS-485. Data sheets could not be opened | Phase 7; RS-485 for G2 |
| DMX transceiver and surge parts; Ethernet switch; analog output chips; retained memory | G2 or phase 7 |
| Export rules for the chosen chips at the distributor | M1-12 |
| Chinese alternatives (GigaDevice GD32G5 and others): grade, life, price | Phase 2 |
