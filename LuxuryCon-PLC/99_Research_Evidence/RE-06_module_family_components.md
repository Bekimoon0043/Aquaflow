# RE-06 Evidence note: components for the I/O module family

| Field | Value |
|---|---|
| Document ID | LCP-RE-006 |
| Version | 0.1 |
| Date | 2026-12-16 |
| Responsible role | Electronics engineer |
| Status | DRAFT for engineering review |
| Related documents | RE-02 (module MCU STM32G0B1, CAN FD backplane, altitude question); RE-04 (TPS274C65, TPS272C45, IPS8200HQ, ISO8200BQ, ISO2H823V2.5, ISO1228, ADS124S08, Phoenix ME MAX / ME-IO heat limits, field terminals); module specifications DI, DQ, DR, AI, AQ, TI, HSC (to be written) |
| Revision history | 0.1, 2026-12-16: first issue. About 50 lookups. Analog Devices web servers did not answer (time-outs on analog.com, the cldnet mirrors and a Mouser copy), so every ADI/Maxim/LTC fact here is EXTRACT only |

**Evidence labels.** READ = read in the maker's own datasheet or product page for this note. EXTRACT = seen only in a search-engine summary or distributor listing. CALC = calculated here. ASSUMED = engineering assumption. NOT VERIFIED = no usable source found; where a value is given from general knowledge it is marked NOT VERIFIED and must be checked before use.

**Prices.** "TI price" = the USD price in the structured data of the ti.com product page, read 2026-12-16. The page labels pricing as 1ku but the quantity tier of each figure was not confirmed. TI's in-stock flags on those pages could not be mapped reliably to part numbers, so stock is NOT VERIFIED. All other prices are EXTRACT.

**Scope.** Parts already covered in RE-04 are referred to, not repeated. Common inputs: 24 V DC field supply (assumed 19.2 to 30 V; ASSUMED from IEC 61131-2 practice, NOT VERIFIED here), 60 °C cabinet air, field side galvanically isolated from the backplane.

**Housing heat budget used throughout** (from RE-04 section 6, Phoenix ME MAX side by side at 60 °C): 22.5 mm about 3.2 to 3.5 W; 35 mm about 4.3 to 4.5 W; 45 mm about 4.3 to 4.7 W.

## 1. Findings summary

1. **DI-32 is feasible in 35 mm, not in 22.5 mm.** With 4 × ISO1228 at the datasheet's current limit (2.9 mA typ), 32 inputs on at 24 V dissipate about 2.2 W, 2.8 W at 30 V (CALC). Add about 0.5 W logic and the module is at 2.7 to 3.3 W.
2. **ISO1228 is fast enough for a 100 kHz counter**: 1.5 Mbps on INx, 667 ns minimum pulse (READ). One part can serve DI and HSC.
3. **DQ-32 at 0.5 A is feasible** with 4 × octal high-side switches (VNI8200XP or IPS8200HQ): about 1.6 W conduction worst case, 4 A per group of 8 (CALC).
4. **DQ-16 at 2 A, all on, is not feasible in a 35 mm housing at 60 °C**: about 5.0 W conduction alone with 8 × TPS272C45 at maximum on-resistance (CALC). Either limit to 8 channels at 2 A, state a simultaneity factor (e.g. 50 % on), or use 45 mm with gaps.
5. **DR-16 at full 6 A is not feasible**: Finder 34.51 gives 0.5 W per relay at rated current (READ), so 16 relays = 8 W. At 2 A per contact it is about 3.7 W (CALC). **DR-32 is infeasible** (coils alone 6.4 W, plus space and 5 mm relay spacing). DR outputs need 5.0/5.08 mm pitch terminals rated 250 V; 3.5 mm FMC-type headers are 160 V (EXTRACT).
6. **AQ: DAC8775 (4 ch) is the strongest READ candidate**, but its TI price is about 26.85 USD per chip (READ). AQ-8 = 2 chips, about 2 W (CALC from datasheet curve).
7. **Temperature: one shared isolated domain per module is affordable; per-channel isolation is not.** LTC2983 (20 inputs) about 29 USD at 1ku (EXTRACT). Sixteen individually isolated TC channels would need sixteen ADCs and sixteen isolated supplies.
8. **Isolated power**: ISOW7841 (0.65 W + 4 channels, reinforced) covers AI/TI/HSC logic-side isolation in one part; AQ needs a larger supply (SN6505B + transformer).
9. **Aluminium extrusion**: die cost is small (about 300 to 800 USD simple, over 5,000 USD complex, EXTRACT), but the MOQ of 500 kg to 2 t per profile is about 4,000 to 16,000 housings (CALC), plus end caps, bus connector and earthing. Plastic ME MAX stays the recommended first housing.

## 2. DI-32 / DI-16 digital inputs (24 V sink, IEC 61131-2 type 1/3)

### 2.1 Candidates

| Part | Key ratings | Package, temperature | Lifecycle, price | Evidence |
|---|---|---|---|---|
| **TI ISO1228** (1st) | 8 ch, type 1/3 (4 × type 2); integrated isolation, basic: 3000 Vrms 60 s, VIORM 637 Vpk, VIOTM 4242 Vpk (front page; table 5.x shows 4000 Vpk); sink or source; wire-break in sink mode (filter 30 ms); SPI with daisy chain and burst mode, or parallel outputs; SPI 25 MHz; INx data rate 1.5 Mbps, 667 ns minimum pulse; field 8.5 to 36 V sink; max dissipation 565 mW (both sides, test case); CMTI 50 min / 75 typ kV/µs | 38-SSOP 9.9 × 3.9 mm; −40 to 125 °C ambient | ACTIVE; TI price 2.037 USD (ISO1228DFBR) | READ [C1] features, 5.3, 5.4, 5.x insulation, 7.3, 8.2; [P1] |
| **ADI MAX22190** (2nd, non-isolated) | 8 ch, type 1/2/3 by REFDI resistor; wire-break threshold set by REFWB 5.2 to 50 kΩ (about 470 µA to 48.8 µA); FAULT after about 20 ms below threshold | NOT VERIFIED | NOT VERIFIED | EXTRACT [C2]. Needs an external digital isolator (e.g. ISO7741) and isolated logic supply |
| ADI MAX22199 | 8 ch type 1/3 or 4 × type 2; SPI daisy chain + LATCH input for synchronous sampling across chips; filters 50 µs to 20 ms or bypass; input current 0.5 to 3.4 mA; field 7 to 65 V; thermal, 24 V UV/missing, CRC diagnostics; **wire-break not mentioned** | 32-LFCSP 5 × 5 mm; −40 to 125 °C | "production" (EXTRACT) | EXTRACT [C3]. Non-isolated |
| ST CLT03-2Q3 | **2 ch**, self-powered current limiter; type 1/3; **35 kHz max input frequency**; 2 to 4 mA on state; drives an opto-coupler (isolation is external); 2 kV channel-to-channel | QFN-16 or SOT23-8; −30 to 125 °C | DS12302 Rev 13, Nov 2022 | READ [C4] cover, Table 5. **Not recommended**: 16 chips + 32 opto-couplers for DI-32 |
| Infineon ISO1I811T / ISO1I813T | | | | NOT VERIFIED (not reached within the lookup limit) |

### 2.2 ISO1228 reference circuit (READ [C1] 7.3.1, 8.1, 8.2.2)

| Item | Maker's value | Note |
|---|---|---|
| RTHR (per channel, in series with INx) | 1 kΩ for type 3 or type 1 at IL 2.9 mA; 910 Ω for IL 3.9 mA; 5 % tolerance acceptable; **surge-proof (MELF) recommended** | Sets thresholds: VIH typ = 6.0 V + RTHR·IL; VIL typ = 5.0 V + RTHR·IL; VIH max = 6.4 V + RTHR·IL(max) |
| RPAR (per channel) | 13 kΩ 1 % (with RILIM = 0) → IL 2.9 mA typ; 9.76 kΩ 1 % (with RILIM = 1 kΩ) → IL 3.9 mA typ. RPAR need not be surge-proof | 5 % allowed if wider current spread is accepted |
| RILIM, CFIL (per chip) | 0 or 1 kΩ; CFIL 1 nF when RILIM = 1 kΩ | In AVCC path (sink) |
| RSURGE, CSURGE (per chip) | In AVCC path; value per Detailed Design Procedure (not extracted) | NOT VERIFIED value |
| Surge without TVS (sink mode) | Surge-proof resistors of 500 Ω / 1 kΩ / 2 kΩ withstand 500 V / 1 kV / 2 kV, 42 Ω, 1.2/50 µs. **Source mode needs TVS diodes** | |
| VCC1 decoupling | 100 nF | |
| Type 2 | Two type 3 channels in parallel, RILIM 1 kΩ, RPAR 9.76 kΩ → 7.8 mA | DI-32 cannot be type 2 at 32 ch with 4 chips |
| LEDs | Field-side LEDs powered by the input current; wire-break needs LEDs fitted (not shorted to GND) | Saves logic power |

### 2.3 DI-32 power and parts count (CALC)

| Quantity | Value |
|---|---|
| Chips | 4 × ISO1228 (DI-16: 2) |
| Input power per channel on, IL 2.9 mA | 24 V: 70 mW; 30 V: 87 mW |
| 32 channels on | 24 V: 2.2 W; 30 V: 2.8 W (at IL 3.9 mA: 3.0 / 3.7 W) |
| Logic side, MCU, CAN FD, LEDs | about 0.5 W (ASSUMED) |
| **Module** | **2.7 to 3.3 W** at IL 2.9 mA: inside 35 mm (4.3 W), over the 22.5 mm budget at 30 V |
| BOM, isolation | ISO1228 isolates itself and needs no isolated supply (field side powered from the field 24 V). 4 × 2.04 = 8.15 USD (TI price) |
| Terminals | 32 inputs + at least 4 common/24 V points → 2 × 20 positions at 3.5 mm (section 10) |

Recommendation: ISO1228 at IL 2.9 mA, RTHR 1 kΩ MELF, RPAR 13 kΩ 1 %. Second source: MAX22190 + ISO7741 + small isolated supply; this costs more parts and should be a layout variant, not a drop-in.

## 3. DQ-32 / DQ-16 transistor outputs

### 3.1 New candidates (RE-04 parts not repeated)

| Part | Key ratings | Package, thermal | Lifecycle, price | Evidence |
|---|---|---|---|---|
| **ST VNI8200XP / VNI8200XP-32** (1st for 0.5 A) | 8 ch high-side; 0.7 A / 1.0 A per channel; supply 10.5 to 36 V; R_DS(on) 0.11 Ω at 25 °C, 0.2 Ω at 125 °C (0.5 A); short-circuit limit 0.7/1.1/1.7 A (XP) and 1.1/1.9/2.7 A (XP-32); VCC clamp 45/50/52 V; single-pulse avalanche 3 J per channel, not simultaneous, 0.5 A, 125 °C; SPI 5 MHz with daisy chain, or parallel; watchdog; **integrated 100 mA step-down regulator** (can supply the field side of the digital isolator); **not isolated** | PowerSSO-36 10.3 × 10.3 mm; Rth(JA) 21.5 °C/W (JESD51-7) / 15 °C/W (4-layer, 8 cm² per layer); −40 to 125 °C Tj | DS11044 Rev 7, July 2025; price NOT VERIFIED | READ [Q1] cover, Tables 2, 3, 4 |
| ST IPS8200HQ / -1 (alternative) | see RE-04 | | | RE-04 |
| **TI TPS274C65** (1st for 0.5 to 1.6 A, 4 ch) | see RE-04 (1.6 A all on, 0.11 Ω max, repetitive clamp rating) | | | RE-04 |
| ADI MAX14915 | 8 ch, 0.7 A continuous; current limit 0.7/1.0/1.3 A; R_on 120 mΩ typ / 250 mΩ max at 125 °C; open-load detection on and off; SPI with chip addressing | 6 × 6 mm QFN | NOT VERIFIED | EXTRACT [Q2] |
| ADI MAX14912/13 | | | | NOT VERIFIED (not found) |
| Infineon ISO1H816G, ITS4880R, PROFET Industrial | | | | NOT VERIFIED |
| **TI TPS272C45** (for 2 A) | 2 ch, 3 A both on at 85 °C, 0.078 Ω max | | | RE-04 |

### 3.2 Reference circuit points (READ [Q1])

VNI8200XP: DC-DC needs external 10 nF on the two internal reference pins (pin table); feedback FB tied to DCVDD disables the regulator; FB to VREG gives 3.3 V, divider for higher voltages. Output TVS, input decoupling and inductor values in the application figure were not extracted (NOT VERIFIED). ST Note 1 to Table 2: repetitive operation of protection functions may reduce lifetime, the same caveat as RE-04 for IPS8200HQ.

### 3.3 DQ-32 at 0.5 A, 4 groups of 8 (CALC)

| Item | VNI8200XP (4 chips) | TPS274C65 (8 chips) |
|---|---|---|
| Group current, 8 on | 4.0 A | 4.0 A |
| Module current, 32 on | 16 A (two field supply feeds of 8 A, or 4 group feeds) | 16 A |
| Conduction per channel, R max at 125 °C | 0.5² × 0.2 = 0.050 W | 0.5² × 0.11 = 0.028 W |
| Per group of 8 | 0.40 W | 0.22 W |
| 32 channels | 1.60 W (typical R 0.11 Ω: 0.88 W) | 0.88 W |
| Quiescent, 24 V | about 4 × 0.13 W = 0.5 W (5.3 mA per RE-04 IPS8200HQ figure, ASSUMED equal) | 8 × 3.2 mA × 24 V = 0.6 W |
| Logic, isolators, MCU | 0.8 W ASSUMED | 0.8 W ASSUMED |
| **Module** | **2.9 W** worst case | **2.3 W** |
| Chip temperature rise per chip | 0.4 W × 21.5 °C/W = 9 °C | small |

Both fit a 35 mm housing; neither fits 22.5 mm with margin. Freewheel advice of RE-04 4.3 applies to inductive loads.

### 3.4 DQ-16 at 2 A (CALC)

8 × TPS272C45: 16 × 2² × 0.078 Ω = **5.0 W** conduction (typical 0.045 Ω at 25 °C: 2.9 W) + about 1 W other = 4 to 6 W. **Over the 35 mm budget at 60 °C.** Group of 8 at 2 A = 16 A: over one 8 A terminal pole; use groups of 4 (8 A) with separate feed terminals. Options: DQ-8 at 2 A, or DQ-16 with "2 A per channel, 8 A per group, 50 % simultaneity".

## 4. DR-8 / DR-16 relay outputs

### 4.1 Relays

| Relay | Contact | Insulation coil-contact | Size, mounting | Coil, heat | Temperature | Evidence |
|---|---|---|---|---|---|---|
| **Finder 34.51** (1st) | 1 CO, 6 A (10 A peak), 250 V AC nominal / 400 V max; AC1 1500 VA; DC1 breaking 6 / 0.2 / 0.12 A at 30 / 110 / 220 V; AgNi (AgNi+Au option) | **Reinforced**, rated insulation voltage 250 V, pollution degree 3, OVC III, 6 kV 1.2/50 µs, 4000 V AC; 8/8 mm clearance/creepage (feature list); open contacts 1000 V AC / 1.5 kV (micro-disconnection) | 5 mm wide PCB relay, also socket 93.11 | **0.2 W** power lost without contact current, **0.5 W** with rated current; sensitive DC coil 170 mW; **recommended distance between relays on PCB 5 mm** | −40 to +85 °C | READ [R1] (Finder 34 series datasheet, X-2017, via RS); layout of contact table partly garbled in text extraction, values above cross-checked by position |
| Omron G6RN (2nd, not slim) | 8 A 250 V AC (10 A NO variant at 85 °C) | 10 kV impulse coil-contact; creepage 8 mm, clearance 8 mm; 250 V, PD2, material group IIIa | about 15 mm high, not 5 mm wide | NOT VERIFIED | | EXTRACT [R2] |
| Hongfa HF41F (low-cost 34.51 equivalent) | NOT VERIFIED | 4 kV coil-contact breakdown (RS Pro sheet); reinforced status, creepage NOT VERIFIED | 5 mm wide | NOT VERIFIED | | EXTRACT [R3] |
| Omron G5RV, Panasonic, Finder 40/41 | | | | | | NOT VERIFIED |

### 4.2 Relay driver

| Part | Ratings | Price | Evidence |
|---|---|---|---|
| **TI TPL7407L** (1st) | 7 NMOS channels, 600 mA each, 40 V outputs, internal freewheel diodes (common cathode), input pull-downs and RC filter, 1.8 to 5 V logic, −40 to 125 °C, SOIC-16/TSSOP-16 | ACTIVE; TI price 0.34 USD | READ [K1] cover; [P1] |
| ULN2803A, TBD62083 | | | NOT VERIFIED |

Because the relay itself gives reinforced coil-to-contact insulation, coils can be driven from the backplane side; **DR needs no digital isolator or isolated supply** (JUDGEMENT). DR-16 = 3 × TPL7407L (21 channels; 5 spare) or 2 × 8-channel parts.

### 4.3 Contact protection

Not researched at source. Usual practice (NOT VERIFIED): RC snubber or varistor across contact for AC inductive loads (e.g. 275 V AC MOV), diode at the DC load. An RC across an open contact leaks AC current through the "off" output; for that reason many PLCs leave snubbers to the user. Decide per spec.

### 4.4 Creepage and clearance on the PCB for 250 V AC (reinforced)

| Item | Value | Evidence |
|---|---|---|
| IEC 61010-1, OVC II mains up to 300 V | Clause 6.7.2.1, Table 4; Table K.2 above 300 V; reinforced creepage = 2 × basic; solid insulation 0.4 mm DTI up to 300 V | EXTRACT [S1] (TI app note SLLA563 summary) |
| Typical working figures (IEC 60664-1 style, 230 V mains, PD2, material group III, OVC II) | Reinforced clearance about 3.0 mm (4 kV impulse), reinforced creepage about 5.0 mm (2 × 2.5 mm). With relay outputs on 230/400 V systems OVC III is often required: impulse 4 kV basic / 6 kV reinforced, clearance about 5.5 mm reinforced | **NOT VERIFIED** (general knowledge; check IEC 61131-2 ed. 4 / IEC 61010-2-201 tables) |
| Altitude correction | RE-02 open question 14: 2,350 m site. IEC 60664-1 Table A.2 factor is about 1.0 at 2,000 m and about 1.14 at 3,000 m → about 1.05 at 2,350 m | NOT VERIFIED |
| Relay's own spacing | 8 mm creepage and clearance coil-contact | READ [R1] |
| **Design target proposed** | Field 250 V to SELV/backplane: ≥ 8 mm creepage and ≥ 6 mm clearance (matches the relay, covers OVC III, altitude); between adjacent relay channels if they may be on different phases: basic insulation at 400 V, ≥ 4 mm creepage (NOT VERIFIED) | JUDGEMENT |

### 4.5 Space and heat (CALC)

| Module | Heat, all on | Space | Result |
|---|---|---|---|
| DR-8, 6 A each | 8 × 0.5 = 4.0 W + 0.4 W logic | 8 relays × (5 + 5 mm) = 80 mm row | Borderline in 35 mm; fine at ≤ 4 A |
| DR-16, 6 A | 8.0 W + 0.5 W | 160 mm in one row; two rows of 8 needed | **Not feasible** in 35 mm at 60 °C |
| DR-16, 2 A each | coil 0.2 W + contact 0.3 × (2/6)² = 0.23 W per relay → 3.7 W + 0.5 W = 4.2 W | two rows | At the 35 mm limit. Specify 2 A per contact, 8 A per common |
| DR-32 | coils alone 6.4 W | 32 relays | **Infeasible**; drop from the range |
| Terminals | 250 V needs 5.0/5.08 mm pitch (MSTB 250 V III/3, RE-04). DR-16 with 4 commons: 20 + positions → 2 × 10 or 1 × 20 at 5 mm = 100 mm | | ME MAX 35 mm takes 8 to 96 positions at 5.0 mm (RE-04) |

## 5. AI-8 / AI-16 analog inputs (±10 V, 0-10 V, 0/4-20 mA)

| Part | Key ratings | Package, temperature | Lifecycle, price | Evidence |
|---|---|---|---|---|
| **TI ADS8688** (1st) | 8 ch, 16-bit SAR, 500 kSPS aggregate; ranges ±10.24, ±5.12, ±2.56, 0-10.24, 0-5.12 V per channel from a **single 5 V supply**; **1 MΩ constant input impedance**; input overvoltage protection to ±20 V; internal 4.096 V reference; INL ±0.75 LSB; 65 mW; SPI with daisy chain | TSSOP-38 9.7 × 4.4 mm; −40 to 125 °C | SBAS582C (Apr 2015); ACTIVE; TI price 8.04 USD (IDBTR) | READ [A1] cover; [P1] |
| ADI AD4111 (2nd) | 24-bit Σ-Δ; ±10 V inputs and four current inputs −0.5 to 24 mA (on-chip shunt implied, NOT VERIFIED); open-wire detection on voltage inputs from single 3.3/5 V supply | NOT VERIFIED | "Recommended for new designs" | EXTRACT [A2] |
| ADI AD74413R (universal, AIO-4) | 4 ch software-configurable I/O, 16-bit | 64-LFCSP 9 × 9 mm | Recommended for new designs; 1ku list from 10.07 USD; Digi-Key 21.22 USD at 1; lead time 39 weeks | EXTRACT [A3] |
| ADS8689, ADS8668, AD7606, AD4112, AD74115H | | | | NOT VERIFIED |

**Reference circuit (AI-8 with ADS8688)**: voltage inputs directly to AIN_xP / AIN_xGND (1 MΩ, ±20 V OVP inside) (READ). Current inputs: precision shunt selected by a switch or a separate terminal; e.g. 250 Ω 0.1 %, 25 ppm/K → 5.0 V at 20 mA on the 0-5.12 V range (CALC; shunt grade ASSUMED). Shunt dissipation at 24 mA fault: 0.14 W. A shunt must be protected against connection to 24 V (96 mA, 2.3 W): use a PTC or current-limiting element plus a TVS (NOT VERIFIED; values not from a maker). Surge protection beyond ±20 V: series resistor + TVS per channel (NOT VERIFIED values).

**Isolation and power (AI-8)**: ADS8688 65 mW + reference/drivers about 0.15 W → ISOW7841 (0.65 W isolated + 4 data channels, 5 V→5 V 130 mA) covers SPI (SCLK, CS, SDI out; SDO in = 3 forward + 1 reverse = ISOW7841) (READ [I3]). AI-16 = 2 × ADS8688 on one isolated domain (daisy chain) → about 0.4 W isolated: still inside ISOW7841. Module heat about 1.5 to 2 W (CALC incl. ISOW efficiency about 45 %, ASSUMED). Fits 22.5 mm.

## 6. AQ-4 / AQ-8 analog outputs (0-10 V, ±10 V, 0/4-20 mA)

| Part | Key ratings | Package, temperature | Lifecycle, price | Evidence |
|---|---|---|---|---|
| **TI DAC8775** (1st) | 4 ch, 16-bit; current 0-24, 3.5-23.5, 0-20, 4-20, ±24 mA; voltage 0-5, 0-10, ±5, ±10 V (+20 % over-range); single supply 12 to 36 V; adaptive power management with **one buck-boost per channel**; TUE ±0.1 % FSR; internal 5 V reference 10 ppm/°C max; CRC, watchdog, open/short alarms; HART input | VQFN-72 10 × 10 mm; Rθ(JA) 21.7 °C/W; −40 to 125 °C | SLVSBY7, Feb 2017; ACTIVE; TI price 26.85 USD (IRWFR) | READ [A4] cover, 7.4, 9.1, 9.2 |
| ADI AD5755-1 (2nd) | 4 ch, 4-20 mA and voltage; four DC-DC boost converters, dynamic power control, boost 7.4 to 29.5 V in current mode; nonsynchronous (external Schottky) | NOT VERIFIED | Rev H, 3/2021; price NOT VERIFIED | EXTRACT [A5] |
| AD5758, AD5753, DAC8760 | 1-channel parts | | | NOT VERIFIED |

**DAC8775 reference circuit (READ [A4] 9.1.1, 9.1.4, Figure 130 area)**

| Item | Maker's value |
|---|---|
| Buck-boost inductor (per channel) | **100 µH**, ≥ 500 mA peak, 20 % tolerance at peak; never below 80 µH (device damage) |
| Storage capacitors VPOS_IN_x / VNEG_IN_x | **10 µF X7R, 50 V** |
| Footroom | 500 mV on VNEG_IN_x for voltage-output specs |
| Output protection | **36 V bidirectional TVS** at the terminal, **1 nF** to ground, series **15 Ω** resistors (three in the drawing), ferrite bead, clamp-to-rail diodes to VPOS/VNEG, TVS on VPOS_IN_x and VNEG_IN_x |
| Front-end supply | LM5166 buck 13-65 V → 12 V with 100 µH, 10 µF; "cumulative dissipation DAC8775 + LM5166 under 1 W"; DAC8775 peak about 780 mW at 12 V |
| Isolation in TI example | ISO7641 digital isolators |
| Total dissipation curve | 0.4 to 1.0 W over PVDD 12 to 36 V and loads 0 to 976 Ω |

**AQ-8 (CALC)**: 2 × DAC8775 at 12 V ≈ 2 × 0.8 = 1.6 W, isolated 12 V supply at about 80 % (ASSUMED) → 2.0 W input, + logic 0.5 W = **about 2.5 W**: fits 22.5 mm. Isolated 12 V at about 2 W needs SN6505B + transformer (section 9), not ISOW7841. Parts cost: 2 × 26.85 = 53.70 USD for the DAC chips alone; AQ-4 = 1 chip. This is the dominant BOM item of the analog family.

## 7. TI-8 / TI-16 temperature (thermocouple, Pt100/Pt1000)

| Part | Key ratings | Lifecycle, price | Evidence |
|---|---|---|---|
| **ADI LTC2983** (1st) | 20 flexible inputs; thermocouple, RTD, thermistor, diode; automatic cold-junction compensation; 0.1 °C accuracy, 0.001 °C resolution; 2.85 to 5.25 V supply; reference 10 ppm/°C max | Recommended for new designs; 1ku list from 29.02 USD; element14 AU 108.63 AUD at 1 | EXTRACT [T1] |
| ADI LTC2986 / -1 | 10 inputs; reference 15 ppm/°C max; -1 has EEPROM | 1ku from 19.50 USD | EXTRACT [T1] |
| TI ADS124S08 (2nd, known) | 12 inputs, 24-bit; RE-04 | | RE-04 |
| MAX31865 | 1-channel RTD-to-digital | | NOT VERIFIED |

**Cold-junction method**: put the CJ sensor (diode, thermistor or Pt1000) in thermal contact with the terminal block, inside the isolated domain; LTC2983 applies it automatically (EXTRACT). Isothermal terminal design (copper pour under the connector, no hot parts near it) is ASSUMED good practice.

**Channel counting** (NOT VERIFIED; check datasheet): each single-ended thermocouple uses one input plus a shared CJ input; a 4-wire RTD uses about 3 to 4 inputs plus a shared sense resistor. So one LTC2983 = about 16 to 18 TCs, or about 4 to 5 four-wire RTDs. TI-8 mixed TC/RTD = 1 to 2 chips; TI-16 RTD = about 4 chips.

**Isolation cost (CALC)**: TI-8 with one isolated domain: LTC2983 29.02 + ISOW7841 6.68 ≈ 36 USD. Sixteen channel-isolated TC inputs: 16 × (LTC2986 19.50 + ISOW7841 6.68) ≈ 419 USD in chips, plus space for 16 isolation barriers: **not feasible** for a 35 mm module. Specify channel-to-bus isolation only, channel-to-channel via the ADC's common-mode range (insulated thermocouples required).

## 8. HSC-4 / HSC-8 high-speed counter

| Item | Finding | Evidence |
|---|---|---|
| 24 V input front end | **ISO1228 in parallel mode**: 1.5 Mbps, 667 ns minimum pulse, CMTI 50 kV/µs min. 100 kHz A/B (5 µs half period) leaves wide margin; 4 × edges quadrature counting at 200 kHz also fine. Use the filter bypass setting (F0/F1) for HSC channels. Propagation delay values not extracted (NOT VERIFIED) | READ [C1] |
| RS-422 / 5 V differential encoders | RS-422 receiver + **ISO7741** (100 Mbps, 10.7 ns typ delay, reinforced 5 kVrms, VIORM 2121 Vpk DW-16; −55 to 125 °C). TI price 1.29 USD (DBQR) to 1.76 USD (DWR). Receiver part NOT VERIFIED | READ [I1]; [P1] |
| MCU encoder mode | STM32G0B1: number of timers with encoder mode NOT VERIFIED here; STM32G4 (RE-02 second MCU) has several advanced/general timers (NOT VERIFIED count). HSC-4 needs 4 encoder-capable timers; HSC-8 may need STM32G4 or counting A edges with timer capture | NOT VERIFIED |
| 2 fast outputs per channel | 8 (HSC-4) or 16 (HSC-8) outputs: TPS274C65 (RE-04) driven through ISO7741 forward channels. Switching speed of high-side switches (tens of µs) is not for µs-accurate compare outputs; NOT VERIFIED | |
| Isolated logic supply | ISO1228 field side runs from field 24 V; ISO7741 secondary from ISOW7841 or the field 5 V | |

## 9. Isolated module power and digital isolators

| Part | Ratings | Package, temp | Price | Evidence |
|---|---|---|---|---|
| **TI ISOW7841** | 4 isolated channels (3 forward / 1 reverse) + DC-DC up to 0.65 W; 5→5 V or 5→3.3 V 130 mA; 3.3→3.3 V 75 mA; reinforced 5000 Vrms, 7071 Vpk reinforced per VDE V 0884-11; 100 Mbps; CMTI 100 kV/µs min; external creepage > 8 mm | SOIC-16 wide; −40 to 125 °C | ACTIVE; TI price 5.79 (FDWER) to 6.68 USD | READ [I3]; [P1] |
| **TI UCC12050** | 5 V in (4.5-5.5 V) → 5.4/5.0/3.7/3.3 V, **0.5 W**, peak efficiency 60 %; reinforced 5 kVrms, working 1.2 kVrms, 10 kVpk surge, CISPR32 class B on 2 layers; > 8 mm creepage | SOIC-16 wide; −40 to 125 °C | ACTIVE; TI price 4.35 USD (DVER) | READ [I4]; [P1] |
| **TI SN6505B** | Push-pull transformer driver, 2.25-5.5 V in, 1 A at 5 V, 420 kHz (SN6505A 160 kHz), 1.7 A limit, spread spectrum, soft start; isolation set by the transformer | SOT23-6; −55 to 125 °C | ACTIVE; TI price 1.66 USD | READ [I5]; [P1]. Transformer part (Würth / Bourns) NOT VERIFIED |
| **TI ISO7741** | see section 8 | | 1.29-1.76 USD | READ [I1] |
| ADI LT8302, ADuM141E, ADuM5401, Si8641, Recom/Würth modules | | | | NOT VERIFIED |

Selection per module (JUDGEMENT): DI: none (ISO1228 self-isolated). DQ: ISO7741 (or ISO7741 + VNI8200XP's own 100 mA buck for the field side). DR: none. AI, TI, HSC (RS-422): ISOW7841. AQ: SN6505B + transformer 5 V → 12 V at about 2 W + ISO7741. Basic insulation is sufficient for SELV field to SELV backplane (24 V both sides); reinforced parts cost little more and cover a fault to 230 V on the field wiring (JUDGEMENT).

## 10. Field connectors

| Connector | Pitch | Rating | Evidence |
|---|---|---|---|
| Phoenix FMC 1,5 / ...-ST-3,5 (push-in, pluggable) | 3.5 mm | headers in the series: 8 A, **160 V (III/2)** (5-pole and 4-pole sheets; 20-pole not confirmed) | EXTRACT [N1] |
| Phoenix HSCP-SP 1,5 / 2,5 (ME-IO), MSTB 2,5 | 3.45 / 5.0 / 5.08 mm | RE-04: 8 A; 63 V III/3 at 3.45 mm; 250 V III/3 at 5.0 mm | RE-04 |
| WAGO 2091 picoMAX 3.5, 713, 2092; Weidmüller BLZF 3.5 | | | NOT VERIFIED |

Front-connector concept (JUDGEMENT): DI-32/DQ-32 use two 20-position 3.5 mm push-in plugs (2 × 20 = 40 positions: 32 I/O + 8 for 24 V/0 V per group). At 4 A per group (DQ-32) each group needs its own 24 V and 0 V points; 8 A pole rating gives 2× margin. Mechanical coding of plugs per module type is required to stop a 230 V relay plug being put on a DI module; coding parts NOT VERIFIED. DR modules must use 5.0/5.08 mm 250 V terminals.

## 11. Housing: aluminium extrusion vs plastic with T-bus

| Item | Finding | Evidence |
|---|---|---|
| Extrusion die price (China) | Listings FOB 300 to 10,000 USD per set; supplier blog: simple solid profiles 300 to 800 USD, complex multi-void over 5,000 USD | EXTRACT [H1] |
| Extrusion MOQ, lead time | 500 kg to 2 t per profile; tooling 2-4 weeks, production 2-4 weeks | EXTRACT [H1] (Alibaba seller blog) |
| Profile mass, 35 × 120 mm, 1.5 mm wall | perimeter about 310 mm → 465 mm² → 1.26 kg/m (CALC, density 2.7) | CALC |
| Housings per MOQ, 100 mm long each | 500 kg ≈ 400 m ≈ 4,000 housings; 2 t ≈ 16,000 | CALC |
| Other costs of the aluminium route | Two end caps (injection moulds), DIN clip, T-bus connector, front window/terminal openings by CNC, anodising, **protective earth bond** (metal accessible part: the DR module's 250 V circuits then need reinforced insulation to the case as well) | JUDGEMENT; tooling prices NOT VERIFIED |
| Plastic with T-bus | Phoenix ME MAX: published heat limits and 4+1 serial bus connector (RE-04). Italtronic Modulbox XTS: 90 × 53 mm profile, DIN 43880, compact 32.2 mm high range; CamdenBoss CNMB: DIN 43880, UL94-V0 PC, e.g. CNMB/2 36 × 58 × 90 mm. **No bus connector found for Italtronic or CamdenBoss**; both are DIN 43880 "meter" shapes (45 mm front), not 100-130 mm deep I/O housings | EXTRACT [H2]; RE-04 |

Recommendation: ME MAX 35 mm (and 22.5 mm for AI/AQ/TI/HSC) for the first series. Revisit extrusion only above about 5,000 modules per profile per year, and only if the heat limits of section 1 bind (aluminium would raise them; no figure found).

## 12. Module summary (CALC unless stated)

| Module | 1st choice | 2nd choice | Heat, worst case | Width | Status |
|---|---|---|---|---|---|
| DI-32 | 4 × ISO1228 | 4 × MAX22190 + ISO7741 + isolated supply | 2.7-3.3 W | 35 mm | Feasible |
| DI-16 | 2 × ISO1228 | as above | 1.5-2.0 W | 22.5 mm | Feasible |
| DQ-32 0.5 A | 4 × VNI8200XP (or IPS8200HQ) + ISO7741 | 8 × TPS274C65 | 2.3-2.9 W | 35 mm | Feasible; 16 A total, 4 A per group |
| DQ-16 2 A | 8 × TPS272C45 | 4 × TPS274C65 at 1.6 A | 4-6 W | 35-45 mm | **Over budget with all on; derate** |
| DR-8 | 8 × Finder 34.51 + TPL7407L | HF41F (to verify) | 2-4.4 W | 35 mm | Feasible, ≤ 4 A all on |
| DR-16 | 16 × 34.51 + 3 × TPL7407L | | 4.2 W at 2 A; 8.5 W at 6 A | 35-45 mm | **Only with 2 A per contact**; DR-32 infeasible |
| AI-8 / AI-16 | ADS8688 (1 or 2) + ISOW7841 | AD4111 | 1.5-2 W | 22.5 mm | Feasible |
| AQ-4 / AQ-8 | DAC8775 (1 or 2) + SN6505B supply + ISO7741 | AD5755-1 | 1.5 / 2.5 W | 22.5 mm | Feasible; chips 27-54 USD |
| TI-8 / TI-16 | LTC2983 + ISOW7841 | ADS124S08 | about 1 W | 22.5 mm | Feasible with group isolation only |
| HSC-4 / HSC-8 | ISO1228 (parallel) or RS-422 + ISO7741; MCU timers | | about 1.5-2.5 W incl. 8-16 fast outputs | 22.5-35 mm | MCU timer count NOT VERIFIED |

## 13. Open questions

1. Read the ADI datasheets (MAX22190/99, MAX14915, AD4111, AD74413R, AD5755-1, AD5758, LTC2983) when the site is reachable; all ADI facts here are EXTRACT.
2. Infineon ISO1I811T/813T, ISO1H816G, ITS4880R, PROFET Industrial; WAGO and Weidmüller terminals; Hongfa HF41F full datasheet: not reached.
3. Confirm creepage/clearance tables in IEC 61131-2 ed. 4 / IEC 61010-2-201 for relay outputs, OVC II vs III, and the altitude factor for 2,350 m.
4. Confirm STM32G0B1 encoder-capable timer count for HSC-4; consider STM32G4 for HSC-8.
5. Distributor stock and lead time for all parts (TI flags ambiguous; AD74413R 39 weeks EXTRACT).
6. Thermal test of DI-32, DQ-32 and DR-16 in ME MAX 35 mm at 60 °C.
7. Pick the SN6505B transformer and measure AQ-8 isolated supply efficiency.

## 14. Sources

| Ref | Document | URL | Evidence |
|---|---|---|---|
| C1 | TI ISO1228, SLLSFN5B, Sept 2025 | https://www.ti.com/lit/ds/symlink/iso1228.pdf | READ |
| C2 | MAX22190 datasheet (19-100224 Rev 5) and ADI FAQ | https://www.analog.com/en/resources/design-notes/faq-the-max22190-octal-industrial-digital-input-device-with-diagnostics.html | EXTRACT |
| C3 | MAX22199 product page | https://www.analog.com/en/products/max22199.html | EXTRACT |
| C4 | ST CLT03-2Q3, DS12302 Rev 13, Nov 2022 | https://www.st.com/resource/en/datasheet/clt03-2q3.pdf | READ |
| Q1 | ST VNI8200XP, DS11044 Rev 7, July 2025 | https://www.st.com/resource/en/datasheet/vni8200xp.pdf | READ |
| Q2 | MAX14915 datasheet / Digi-Key highlight | https://www.analog.com/MAX14915/datasheet ; https://www.digikey.com/en/product-highlight/m/maxim-integrated/max14915-octal-high-side-switch-with-diagnostics | EXTRACT |
| R1 | Finder 34 series datasheet (X-2017), RS copy | https://docs.rs-online.com/260d/A700000013601467.pdf | READ |
| R2 | Omron G6RN | https://components.omron.com/eu-en/products/relays/G6RN | EXTRACT |
| R3 | Hongfa HF41F (RS Pro sheet, via search) | search summary only | EXTRACT |
| K1 | TI TPL7407L, SLRS066D, Mar 2016 | https://www.ti.com/lit/ds/symlink/tpl7407l.pdf | READ |
| S1 | TI app note SLLA563 (IEC 61010-1 creepage/clearance) | https://ti.com/document-viewer/lit/html/SLLA563/GUID-A26A8BF1-0AA9-4DB6-9517-AC5574D7E3FF | EXTRACT |
| A1 | TI ADS8688, SBAS582C, Apr 2015 | https://www.ti.com/lit/ds/symlink/ads8688.pdf | READ |
| A2 | ADI AD4111 product page | https://www.analog.com/en/products/ad4111.html | EXTRACT |
| A3 | ADI AD74413R product page; Digi-Key AD74413RBCPZ-RL7 | https://www.analog.com/en/products/ad74413r.html ; https://digikey.com/en/products/detail/analog-devices-inc/AD74413RBCPZ-RL7/11501309 | EXTRACT |
| A4 | TI DAC8775, SLVSBY7, Feb 2017 | https://www.ti.com/lit/ds/symlink/dac8775.pdf | READ |
| A5 | ADI AD5755-1 datasheet Rev H; CN0198 | https://www.analog.com/en/products/ad5755-1.html | EXTRACT |
| T1 | ADI LTC2983 / LTC2986 product pages; element14 AU | https://www.analog.com/en/products/ltc2983.html ; https://www.analog.com/en/products/ltc2986.html | EXTRACT |
| I1 | TI ISO774x, SLLSEP4K, Aug 2026 | https://www.ti.com/lit/ds/symlink/iso7741.pdf | READ |
| I3 | TI ISOW784x, SLLSEY2G, Aug 2021 | https://www.ti.com/lit/ds/symlink/isow7841.pdf | READ |
| I4 | TI UCC12050, SNVSB38D, Jan 2021 | https://www.ti.com/lit/ds/symlink/ucc12050.pdf | READ |
| I5 | TI SN6505x, SLLSEP9I, Aug 2023 | https://www.ti.com/lit/ds/symlink/sn6505b.pdf | READ |
| P1 | TI product pages (status, price), read 2026-12-16: ISO1228, ADS8688, DAC8775, TPL7407L, ISOW7841, UCC12050, SN6505B, ISO7741 | https://www.ti.com/product/<part> | READ (price tier not confirmed) |
| N1 | Phoenix FMC 1,5 series header sheets (Farnell / RS copies) | https://www.farnell.com/datasheets/2307570.pdf | EXTRACT |
| H1 | Extrusion die cost: supplier blog and listings | https://uk.shengxinaluminium.com/cost-of-custom-aluminum-extrusion-budget-surprises-nobody-warns-you-about_n700 ; https://seller.alibaba.com/blogs/2026/southeast-asia/aluminum-alloy/custom-size-aluminum-manufacturing-guide-alibaba-b2b | EXTRACT |
| H2 | Italtronic Modulbox XTS, CamdenBoss CNMB (RS listings) | https://uk.rs-online.com/web/p/products/8607606 ; https://uk.rs-online.com/web/p/din-rail-enclosures/7495812 | EXTRACT |

Downloaded files were kept in the session scratchpad (folder dl6) and treated as data only.
