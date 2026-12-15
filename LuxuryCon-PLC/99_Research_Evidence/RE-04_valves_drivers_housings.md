# RE-04 Evidence note: fountain valves, 24 V output drivers, DIN housings, terminals

| Field | Value |
|---|---|
| Document ID | LCP-RE-004 |
| Version | 0.1 |
| Date | 2026-12-15 |
| Responsible role | Hardware design engineer (person to be assigned) |
| Status | DRAFT for engineering review |
| Related documents | DO-16, DI-16, AIO-4 and DMX-4 module specifications; other RE-xx notes in `99_Research_Evidence` |
| Revision history | 0.1, 2026-12-15: first issue, compiled from interrupted research digests, saved datasheets and 20 further lookups |

**Evidence labels.** READ = read in the manufacturer's own document for this note. EXTRACT = seen only in a search-engine extract or page summary, not in the document. CALC = calculated here from stated inputs. ASSUMED = engineering assumption, no source. NOT VERIFIED = no usable source found.

## 1. Findings summary

1. **One fountain valve now has a real datasheet figure.** Safe-Rain's underwater valves (G1 and G1½) are 24 V DC, 20 W, 50 ms response [V1]. That is 0.83 A per channel. The earlier 0.18 to 1.4 A range came from an unverified catalogue.
2. **0.83 A rules out three of the proposed 8-channel drivers**: IPS8200HQ (0.7 A), ISO8200BQ (below 0.7 A) and ISO2H823V2.5 (0.6 A). IPS8200HQ-1 (1.0 A) and the TI parts remain.
3. **On-state heat is manageable.** At 0.83 A with 16 channels on: 1.2 W with TPS274C65, 2.2 W with IPS8200HQ-1 (hot, maximum on-resistance).
4. **Turn-off heat is the real problem.** If a 20 W coil has 0.5 H (ASSUMED), the driver absorbs about 0.21 J each time. Sixteen channels at 5/s would average about 17 W. No DIN housing considered here can shed that.
5. **Most clamp-energy ratings are single-pulse only**: IPS8200HQ, ISO8200BQ, ISO2H823V2.5 and TPS274160. Only TPS274C65 and TPS272C45 give a repetitive figure, and it covers one million pulses, or 55.6 hours at 5/s.
6. **Use an external freewheel path on every output.** A plain diode cuts the heat left in the module to about 0.7 W in the same case, at the cost of slower valve release.
7. **The housing sets the heat budget.** At 60 °C, ME MAX allows about 3.2 to 3.5 W at 22.5 mm wide and 4.3 to 4.5 W at 35 mm, mounted side by side. ME-IO at 18.8 mm is stated at only about 2.8 W at 20 °C.
8. **Coil inductance is the largest unknown.** No fountain valve maker's value was found. It must be measured before the driver stage is frozen.

## 2. Fountain valve electrical data

| Valve | Supply | Power, current at 24 V | Response or rate | Other | Source and evidence |
|---|---|---|---|---|---|
| Safe-Rain underwater solenoid valve F7201045 (G1), F7201541 (G1½) | 24 V DC | 20 W; 0.83 A (CALC) | 50 ms "response speed"; opening and closing not given separately | IP68, normally closed, 0-5 atm, fluid to 60 °C, AISI 304. No duty cycle, rate, cable or inductance | [V1] p. 145 table. READ |
| OASE VarioSwitch 015a / 24 V (57435) | 24 V DC | 2 × 8 W; meaning of "2 ×" not explained. 0.33 A per 8 W, 0.67 A if both on one output (CALC) | not found | IP58, 85 to 325 l/min | [V2] EXTRACT; the site blocked direct reading |
| Crystal Fountains Choreoswitch | 12 V **AC** coil | 6 W | "up to 10 times per second" | Figures from a drawing copy on a document-sharing site | [V3] EXTRACT; confirm with the maker |
| Fontana YSwitch | 24 V DC per extract | 8 W per extract, 0.33 A (CALC) | 10/s per extract; the extract does not say clearly which product each figure belongs to | | [V4] EXTRACT, weak; site refused access |
| Delco 2W21/2W41 (Chinese, sold for fountains) | 12/24 V DC; 24/120/240 V AC 60 Hz; 110/220 V AC 50 Hz | not stated | "responds quickly", no number | coil IP68; DN15 to DN50 | [V5] page summary, EXTRACT |
| Vincer VSWP, COVNA HKP-P (Chinese) | 12/24 V DC, 110/220 V AC | not stated | not stated | DN15 to DN50; IP68 coil (VSWP) | [V8], [V9] EXTRACT |
| Bürkert 6281, industrial servo-assisted, for comparison | 24 V DC version at G1 | 7 to 9 W in an extract, mapping unclear | opening 0.1 to 1.5 s, closing 0.2 to 4 s; 100 % duty | not a fountain product. These times are **too slow for 5/s** | [V6] EXTRACT |
| Buschjost 3/124-08 IP68 | not found | not found | not found | 0.3 to 20 bar, AISI 316Ti, 3 m cable; maker mentions fountain use | [V7] EXTRACT |
| GEMÜ, ASCO | | | | not researched within the lookup limit | NOT VERIFIED |

At 5/s the period is 200 ms. A 50 ms response leaves room only if closing is equally fast, and only one maker states a figure. Servo-assisted (pilot) valves should not be assumed capable of 5/s. AC valves have a higher inrush than holding current and cannot be driven by DO-16.

**Inductance.** None of the fountain valve documents or pages seen gives coil inductance. One search for measured values on 10 W and 20 W, 24 V DC coils also found none. TI's own demonstration loads were 100 mH [D4, Figure 8-26] and 40 mH [D5, Figure 9-10]; these are test loads, not valve coils.

## 3. Output drivers

### 3.1 Ratings (all READ in the datasheet)

| Part (source) | Channels, current per channel | On-resistance per channel, 25 °C / 125 °C | Output clamp (supply to output) | Junction to ambient | Isolation | Diagnostics |
|---|---|---|---|---|---|---|
| ST IPS8200HQ / HQ-1 [D1] | 8; 0.7 A / 1.0 A (cover page); short-circuit limit min 0.7 / 1.1 A, Table 8 | 0.11 typ / 0.20 max ohm, Table 4 | 45 / 50 / 52 V (min/typ/max), Table 8 | 25 °C/W (JESD51-7), Table 3 | none | SPI or parallel; common fault, over-temperature warning, power good; watchdog 40 / 80 / 160 ms ±25 %, Table 13. A text search of the datasheet finds no open-load detection |
| ST ISO8200BQ [D2] | 8; below 0.7 A; limit min 0.7 A | 0.12 typ / 0.24 max ohm, Table 4 | 45 / 50 / 52 V, Table 6 | 15 °C/W on the ST board, Table 3 | galvanic, UL 1577 | common fault, output enable |
| Infineon ISO2H823V2.5 [D3] | 8; 0.6 A nominal; limit min 0.7 A, Table 16 | 0.15 typ / 0.25 max ohm (0.21 typ at 125 °C), Table 15 | 45 / 52 / 60 V, Table 16 | 23 K/W typ, Table 13 | 2.5 kV | per channel: open load on and off, short to supply, short to ground, over-temperature. **Package dissipation limit 1.5 W**, Table 11 |
| TI TPS274C65 [D4] | 4; 1.6 A with all four on at 85 °C ambient, section 6.5 | 0.072 typ / 0.110 max ohm | 40 / 44 / 50 V at 24 V | 25.4 °C/W, section 6.4 | none | SPI; load current by ADC; wire-break on and off; short to supply; adjustable limit from 250 mA |
| TI TPS272C45 [D5] | 2; 3.0 A with both on at 85 °C, section 7.5 | 0.045 typ / 0.078 max ohm | 49 / 53 / 61 V | 32.2 °C/W, section 7.4 | none | analog current sense, open load; version C has no internal clamp and is meant for an external one |
| TI TPS274160 [D6] | 4; 1.35 A with all on, section 7.3 | 0.160 typ / 0.260 max ohm | 50 to 70 V | 31.7 °C/W, section 7.4 | none | off-state open load; version B analog current sense |

MAX14915 / MAX14916 / MAX14919: the manufacturer's site did not answer during the research. **NOT VERIFIED**; not used here. Prices, stock, lifecycle status and evaluation-board order codes for all parts: **NOT VERIFIED**.

### 3.2 Turn-off energy ratings, and which are single-pulse only

| Part | Rating as stated | Single pulse only? |
|---|---|---|
| IPS8200HQ / HQ-1 | 0.5 J per channel, all channels together, 0.5 A, ambient 125 °C (Table 2). Typical curve, Figure 7, read by eye: 0.5 A 0.50 J; 0.6 A 0.35 J; 0.7 A 0.28 J; 0.8 A 0.25 J; 1.0 A 0.24 J | **Yes. No repetitive rating is given.** Note 1 to Table 2 says continuous and repetitive operation of protection functions may reduce lifetime |
| ISO8200BQ | 0.35 J per channel with all eight together, 1.8 J one at a time, 0.5 A, 125 °C (Table 2); Figure 29 to about 0.18 J at 0.9 A for eight | **Yes.** Section 10 says "single pulse (not repetitive)" |
| ISO2H823V2.5 | 150 mJ per channel, all switching together, 0.6 A, junction 125 °C (Table 11, Figure 33) | **Yes.** Footnote: the chip must have time to cool between pulses |
| TPS274C65 | Figure 8-27, one channel, junction 125 °C, read by eye: 0.83 A about 0.47 J; 1.0 A about 0.37 J; 1.4 A about 0.25 J | No. Section 8.3.5.4: 40 % of the curve for **one million pulses at 2 Hz** |
| TPS272C45 | Figure 9-11, 125 °C, read by eye: 0.83 A about 0.63 J; 1.0 A about 0.55 J; 1.4 A about 0.39 J | No. Section 9.3: 50 % of the curve for **one million pulses at more than 4 Hz** |
| TPS274160 | Figure 8-8, one channel, 125 °C: roughly 0.1 J near 1.3 to 1.5 A | **Yes.** Section 8.3.4 recommends external freewheeling for PWM-driven inductive loads |

One million pulses at 5 operations/s is only **55.6 hours** of continuous switching (CALC: 1,000,000 / 5 / 3600). Even the two repetitive ratings are therefore lifetime budgets, not unlimited ratings.

## 4. Calculations

### 4.1 On-state dissipation, 16 channels on

Formula: P = I² × R_on(125 °C, maximum); junction = air + P_package × R_thJA. Local air = 60 °C (cabinet value). Air inside a closed housing is hotter; add that rise. Supply current of the chips is not included (IPS8200HQ: 5.3 mA typ, about 0.13 W per chip at 24 V).

| Part, chips for 16 channels | 0.25 A | 0.42 A (10 W) | 0.5 A | 0.83 A (20 W) | 1.0 A | 1.4 A (33 W) |
|---|---|---|---|---|---|---|
| IPS8200HQ-1, 2 | 0.20 W | 0.56 W | 0.80 W, Tj 70 °C | 2.20 W, 88 °C | 3.20 W, 100 °C | over 1.0 A rating |
| IPS8200HQ, 2 | 0.20 W | 0.56 W | 0.80 W, 70 °C | over 0.7 A rating | over | over |
| ISO8200BQ, 2 | 0.24 W | 0.68 W | 0.96 W, 67 °C | over rating | over | over |
| ISO2H823V2.5, 2 | 0.25 W | 0.71 W | 1.00 W, 72 °C | over rating | over | over |
| TPS274C65, 4 | 0.11 W | 0.31 W | 0.44 W, 63 °C | 1.21 W, 68 °C | 1.76 W, 71 °C | 3.45 W, 82 °C |
| TPS272C45, 8 | 0.08 W | 0.22 W | 0.31 W, 61 °C | 0.86 W, 63 °C | 1.25 W, 65 °C | 2.45 W, 70 °C |
| TPS274160, 4 | 0.26 W | 0.73 W | 1.04 W, 68 °C | 2.87 W, 83 °C | 4.16 W, 93 °C | over 1.35 A rating |

Group supply current with all eight on: 3.3 A at 10 W coils, 6.7 A at 20 W, 11.0 A at 33 W. Compare with the 8 A connector rating in section 6.

### 4.2 Turn-off energy dissipated in the driver

Inputs: supply 24 V; coil current I = P/24; coil resistance R = 24/I (nominal, cold-coil current may be higher); typical clamp V_CL. **Coil inductance L is ASSUMED: no fountain valve maker's inductance figure was found.** Inductance also changes with plunger position.

Formula, with V_N = V_CL − 24: E = V_CL × (L/R) × [ I − (V_N/R) × ln(1 + I·R/V_N) ]. The common shortcut E = ½·L·I²·V_CL/V_N ignores coil resistance and gives 1.5 to 1.75 times more. Check against ST Figures 7 and 8: 0.5 A with 3.2 H gives 0.486 J calculated against 0.50 J on the curve; 1.0 A with about 0.32 H gives 0.19 J against 0.24 J (the inductance was read by eye).

Average power = E × 5 per second, all channels at that rate.

| Coil | L (ASSUMED) | E, IPS8200HQ family (50 V) | E, TPS274C65 (44 V) | E, TPS272C45 (53 V) | Average per channel at 5/s (50 V) | Average, 16 channels at 5/s |
|---|---|---|---|---|---|---|
| 5 W, 0.21 A | 0.1 H | 2.6 mJ | 2.7 mJ | 2.6 mJ | 0.013 W | 0.21 W |
| 5 W | 0.5 H | 13 mJ | 14 mJ | 13 mJ | 0.066 W | 1.05 W |
| 5 W | 1.0 H | 26 mJ | 27 mJ | 26 mJ | 0.13 W | 2.1 W |
| 10 W, 0.42 A | 0.1 H | 11 mJ | 11 mJ | 10 mJ | 0.053 W | 0.84 W |
| 10 W | 0.5 H | 53 mJ | 55 mJ | 52 mJ | 0.26 W | 4.2 W |
| 10 W | 1.0 H | 105 mJ | 109 mJ | 104 mJ | 0.53 W | 8.4 W |
| 20 W, 0.83 A | 0.1 H | 42 mJ | 44 mJ | 42 mJ | 0.21 W | 3.4 W |
| 20 W | 0.5 H | 211 mJ | 218 mJ | 208 mJ | 1.05 W | 16.9 W |
| 20 W | 1.0 H | 422 mJ | 437 mJ | 416 mJ | 2.1 W | 33.7 W |
| 33 W, 1.38 A | 0.1 H | not allowed (over 1.0 A) | 119 mJ | 113 mJ | 0.59 W (44 V) | 9.5 W (44 V) |
| 33 W | 0.5 H | not allowed | 594 mJ | 567 mJ | 3.0 W (44 V) | 47.6 W (44 V) |
| 33 W | 1.0 H | not allowed | 1189 mJ | 1133 mJ | 5.9 W (44 V) | 95 W (44 V) |

Comparison with the datasheet limits:

| Case | Single-pulse limit | Repetitive limit | Result |
|---|---|---|---|
| 10 W, 1.0 H, IPS8200HQ | 0.5 J at 0.5 A (105 mJ used) | **none published** | Passes one pulse. Repetition is outside the datasheet; 4.2 W average per chip adds about 105 °C at 25 °C/W, so it fails thermally |
| 20 W, 0.5 H, IPS8200HQ-1 | about 0.25 J typical (211 mJ used) | **none published** | Almost no margin on one pulse; 8.4 W average per chip. Fails |
| 20 W, 0.5 H, TPS274C65 | about 0.47 J, one channel | about 0.19 J (40 %), at 2 Hz | 218 mJ. Fails the repetitive limit, and 5/s is faster than the rated 2 Hz |
| 20 W, 0.5 H, TPS272C45 | about 0.63 J | about 0.32 J (50 %), above 4 Hz | 208 mJ passes the energy limit, but only for 55.6 h at 5/s and with 16.7 W in the module |
| 33 W, 0.5 H, TPS274C65 / TPS272C45 | about 0.25 / 0.39 J | about 0.10 / 0.20 J | 594 / 567 mJ. Fails even one pulse |
| 10 W, 0.5 H, ISO2H823V2.5 | 0.15 J (52 mJ used) | **none published** | 2.1 W average per chip is above its 1.5 W package limit. Fails at 5/s on all eight |

These are worst cases, with every channel at 5/s together. Average power scales directly with rate and with the number of channels switching.

### 4.3 Moving the energy out of the driver

Energy left in the module's external part, per turn-off, and time for coil current to fall to 20 % (a rough guide to release delay; real drop-out current is NOT VERIFIED):

| Coil, L (ASSUMED) | Plain diode (0.7 V): energy; 16-channel average at 5/s; time to 20 % | Diode + TVS at 16 V total: energy; 16-channel average; time to 20 % | Internal 50 V clamp: time to 20 % |
|---|---|---|---|
| 10 W, 0.5 H | 2.3 mJ; 0.18 W; 13 ms | 23 mJ; 1.8 W; 5.7 ms | 4.2 ms |
| 20 W, 0.1 H | 1.8 mJ; 0.15 W; 5.2 ms | 18 mJ; 1.4 W; 2.3 ms | 1.7 ms |
| 20 W, 0.5 H | 9.1 mJ; 0.73 W; 26 ms | 90 mJ; 7.2 W; 11 ms | 8.4 ms |
| 33 W, 0.5 H | 25 mJ; 2.0 W; 43 ms | 245 mJ; 19.6 W; 19 ms | not applicable |

Reading: a plain freewheel diode turns nearly all the stored energy into heat in the **coil**, under water, not in the module. It costs release time. A TVS releases faster but leaves heat in the cabinet. If a TVS is used it must conduct before the chip's own clamp: V_supply(max) + V_TVS(max) must stay below the minimum clamp (40 V TPS274C65, 45 V IPS8200HQ, 49 V TPS272C45). At a 28.8 V supply that leaves 11 V, 16 V and 20 V.

## 5. Input, analog and interface parts

| Part | Facts | Evidence |
|---|---|---|
| TI ISO1228 [D7] | 8 isolated digital inputs, IEC 61131-2 type 1/3 (4 inputs as type 2); SPI or parallel; wire-break detection in sink mode; 3000 Vrms for 60 s, UL 1577 (p. 8); 91.8 °C/W (p. 7). Two chips make DI-16 | READ, Rev. B, Sept 2025 |
| TI ADS124S08 [D8] | 12-input 24-bit delta-sigma ADC, to 4 kSPS; nonlinearity 1 typ / 10 max ppm of full scale (PGA bypassed); gain error 40 typ / 120 max ppm at 25 °C; −50 to 125 °C | READ |
| TI ADS1115 [D9] | 4-input 16-bit I²C ADC, 860 SPS; gain error 0.01 % typ / 0.15 % max at 25 °C; −40 to 125 °C | READ, Rev. E |
| TI XTR115 [D10] | 4-20 mA **two-wire loop transmitter**; span error 0.05 %, nonlinearity 0.003 % (front page). It suits a sensor, not a powered 0-10 V / 4-20 mA output module | READ, Jan 2026 |
| TI DAC8760, DAC8775, XTR111 | Saved files are damaged and unreadable | NOT VERIFIED |
| ADI MAX22190, MAX22191, MAX22192, MAX22195, AD74413R, AD74412R, AD74115H, MAX22000, ADM2587E, ADM2795E | Datasheets not reached | NOT VERIFIED |
| RS-485 / DMX transceivers for DMX-4 | Not covered in the digests | NOT VERIFIED here |

## 6. DIN-rail housings and in-rail bus

| Item | Phoenix ME-IO [H1] | Phoenix ME MAX [H3] | Weidmüller CH20M [H4] |
|---|---|---|---|
| Evidence | READ, 2019 edition; newer edition not checked | READ, 2020-07-22 edition | Bus rail sheet READ; housings only partly |
| Widths | 18.8, 37.6, 75.2 mm (p. 4) | 6.2, 12.5, 17.5, 22.5, 35, 45, 67.5, 90 mm (p. 5) | bus serves 6 to 67 mm wide housings; 22.5 mm base has a bus recess (EXTRACT) |
| Size | 9U: about 109.6 to 113.3 mm; 10U: about 120.6 to 124.3 mm; other axis 77.4 mm (Figures 11, 12) | height 99 mm; depth 70.4, 92 or 114.5 mm | NOT VERIFIED |
| Connection capacity | up to 54 positions per 18.8 mm; 3.45 or 5 mm pitch; front push-in, pluggable | by width: 8 to 96 positions at 5.0 mm, 18 to 120 at 3.5 mm | NOT VERIFIED |
| In-rail bus | 5-pole, 3.81 mm, 8 A, 125 V (section 8.5.1). 8-pole, 2.54 mm, **6 A parallel, 4 A serial, 30 V max**, 10U housings only (section 8.5.2) | 5-pole, 5 × 8 A, 100 V DC, subject to derating; also a 2-pole 42 A, 60 V DC power connector | 5-pole; 5 A per pole, 25 A total; 63 V AC (30 V per UL 840) |
| Daisy-chain line for addressing | **Yes.** TBUS8 with one serial (2202399) or two serial contacts (2202403), positions 7 and 8 | **Yes.** 4 parallel + 1 serial version of the 5-pole connector (section 6); e.g. 2203852 (EXTRACT) | Continuous rail of five contacts. No serial contact seen; NOT VERIFIED |
| Power dissipation limit | **about 2.8 W at 20 °C**, horizontal (p. 9). The width it applies to is not stated | at 20 °C side by side: 22.5 mm 5.5 to 6.4 W; 35 mm 7.5 to 7.9 W; 45 mm 7.6 to 8.2 W. With 20 mm gaps: up to 12.1, 16.3 and 16.5 W. Factor at 60 °C: **0.57** (p. 6) | NOT VERIFIED |
| Material, temperature, protection | PA, UL 94 V0; 5-pole connector −40 to 105 °C subject to derating [H2] | PA, V0, IP20, −40 to 100 °C depending on dissipation | bus rail V-0 |

**Heat budget at 60 °C (CALC, P = P(20 °C) × 0.57, modules side by side)**

| Housing | At 20 °C | At 60 °C |
|---|---|---|
| ME-IO, 18.8 mm | 2.8 W | about 1.6 W. The factor is borrowed from ME MAX, so this is an INFERENCE |
| ME MAX 22.5 mm (2-2, 3-3, plain and G types) | 5.7 to 6.1 W | 3.2 to 3.5 W |
| ME MAX 35 mm | 7.5 to 7.9 W | 4.3 to 4.5 W |
| ME MAX 45 mm | 7.6 to 8.2 W | 4.3 to 4.7 W |

Phoenix says these values are a guide only and depend on board layout. The 60 °C must be the air next to the modules.

**DO-16 estimate at 0.83 A, 16 on, all switching at 5/s (worst case: full conduction loss counted)**

| Contribution | Value |
|---|---|
| TPS274C65 conduction | 1.2 W |
| TPS274C65 quiescent: 4 × 3.2 mA max × 24 V | 0.3 W |
| Plain freewheel diodes, 0.5 H ASSUMED | 0.7 W |
| Controller, isolator, bus, LEDs | 1.0 W ASSUMED |
| **Total** | **3.2 W**: at the 22.5 mm limit, inside the 35 mm limit, about double the ME-IO 18.8 mm inference |

## 7. Field terminals

| Terminal | Pitch | Current | Voltage | Conductor | Evidence |
|---|---|---|---|---|---|
| Phoenix HSCP-SP 1,5 (ME-IO) | 3.45 mm | 8 A nominal; at 60 °C about 8 A with 1.5 mm², less with smaller wire (Figure 62, read by eye) | 63 V (III/3), 320 V (III/2) | to 1.5 mm² | READ [H1] 8.4 |
| Phoenix HSCP-SP 2,5 (ME-IO) | 5.0 mm | 8 A nominal; about 8 A at 60 °C with 1.5 or 2.5 mm² (Figure 60, read by eye) | 250 V (III/3), 300 V (III/2) | to 2.5 mm² flexible | READ [H1] 8.3 |
| Phoenix MSTB 2,5/12-ST-5,08 (1757116) | 5.08 mm | 12 A nominal, subject to derating curve | 250 V (III/3), 320 V (III/2) | 2.5 mm²; 0.5 to 0.6 Nm | READ [T1] p. 1, 9 |
| Phoenix MC 1,5/8-ST-3,81 (1803633) | 3.81 mm | current and voltage not returned | NOT VERIFIED | | NOT VERIFIED |
| Weidmüller, Degson, Dinkle pluggable types | | | | | NOT VERIFIED |

Consequences at 20 W per valve: each group of eight draws 6.7 A and the module 13.3 A. Valve power must not come through the in-rail bus (6 A or 8 A per contact, shared by all modules). Each group needs its own supply terminals. One 8 A contact covers a group of 0.83 A valves with about 17 % margin; two in parallel, or a 12 A type, is better. A group of 33 W valves (11 A) is too much for one 8 A contact. UL ratings were not read.

## 8. Recommendations for review

| Item | Recommendation | Reason |
|---|---|---|
| DO-16 driver | **4 × TI TPS274C65** [D4] | 1.6 A per channel with all on; 1.2 W at 0.83 A; per-channel current reading, wire-break detection; adjustable limit; the repetitive energy figure is published. Needs a separate digital isolator and an MCU-side watchdog scheme |
| Lower-cost option for small valves | 2 × ST IPS8200HQ-1 [D1] | Adequate to 1.0 A; built-in watchdog. No per-channel open-load detection found and **no repetitive energy rating**, so it depends fully on external freewheeling |
| Not recommended for 20 W valves | IPS8200HQ, ISO8200BQ, ISO2H823V2.5 | Current rating below 0.83 A |
| Higher margin option | 8 × TI TPS272C45 [D5] | Lowest heat and highest repetitive energy, but eight packages. Version C is made for an external clamp |
| Turn-off energy | Freewheel diode at each output as standard; diode + TVS only if release time tests demand it, with heat checked | Moves heat to the coil. See 4.3 for the voltage limit on the TVS |
| Housing family | **Phoenix ME MAX**; 35 mm for DO-16, 17.5 or 22.5 mm for the others [H3] | Published heat limits with a 60 °C factor, and a 4 + 1 serial bus connector. ME-IO has denser terminals and two serial lines, but a much lower stated heat limit |
| Addressing | Bus connector with one serial contact | Physically supports an in/out chain between neighbours. Removing a module breaks the serial line, not the parallel ones |
| Specification limit | State DO-16 as 0.83 to 1.0 A per channel continuous, with a stated maximum inductance and switching rate | 33 W coils need a different output stage |

## 9. Open questions and unverified items

1. **Measure coils**: resistance, inductance (plunger in and out), pull-in and drop-out current, and opening and closing time of each valve type to be used. Test with clamp, diode, and diode + TVS.
2. Confirm by letter with Safe-Rain, OASE, Crystal and Fontana: DC power, separate opening and closing times, maximum rate, duty cycle, inductance.
3. GEMÜ, ASCO and Buschjost electrical data; power of the Chinese valves: NOT VERIFIED.
4. Ask ST whether a repetitive demagnetisation rating exists for IPS8200HQ-1, and TI whether the one-million-pulse figures can be extended at lower energy, at 5/s and with several channels together. The TI curves are for one channel.
5. MAX14915, MAX14916, MAX14919 and all ADI input, analog and RS-485 parts: datasheets not reached. DAC8760, DAC8775 and XTR111 files unreadable.
6. Price, stock, lifecycle, minimum order, and evaluation-board codes: not obtained for any part.
7. ME-IO 2.8 W: ask Phoenix which width it applies to, and for the 60 °C factor and wider housings.
8. CH20M housing heat limits and any way to make an addressing chain; Italtronic, WAGO, Bopla, CamdenBoss and Chinese housings: NOT VERIFIED.
9. Terminal ratings to UL 1059 and the MC 1,5 series at 3.5 and 3.81 mm: NOT VERIFIED.
10. Thermal test of DO-16 in its housing at 60 °C with all channels cycling.
11. Values marked "read by eye" come from printed curves and carry an error of several percent or more. IPS8200HQ and ISO8200BQ energy curves are typical, not guaranteed.

## 10. Sources

| Ref | Document | URL | Evidence |
|---|---|---|---|
| D1 | ST IPS8200HQ, IPS8200HQ-1, DS14313 Rev 3, July 2025 | https://www.st.com/resource/en/datasheet/ips8200hq-1.pdf | READ |
| D2 | ST ISO8200BQ, DS10781 Rev 10, Jan 2024 | https://www.st.com/resource/en/datasheet/iso8200bq.pdf | READ |
| D3 | Infineon ISO2H823V2.5, Rev 2.1, 2024-11-01 | https://www.infineon.com/dgdl/Infineon-ISO2H823V2.5-DS-v02_00-EN.pdf?fileId=5546d46269e1c019016a5939a8e94bea | READ |
| D4 | TI TPS274C65, SLVSFZ2C, Feb 2024 | https://www.ti.com/lit/ds/symlink/tps274c65.pdf | READ |
| D5 | TI TPS272C45, SLVSF24C, May 2023 | https://www.ti.com/lit/ds/symlink/tps272c45.pdf | READ |
| D6 | TI TPS274160, SLVSF05A, Nov 2020 | https://www.ti.com/lit/ds/symlink/tps274160.pdf | READ |
| D7 | TI ISO1228, SLLSFN5B, Sept 2025 | https://www.ti.com/lit/ds/symlink/iso1228.pdf | READ |
| D8 | TI ADS124S08, SBAS660C, June 2017 | https://www.ti.com/lit/ds/symlink/ads124s08.pdf | READ |
| D9 | TI ADS1115, SBAS444E, Dec 2024 | https://www.ti.com/lit/ds/symlink/ads1115.pdf | READ |
| D10 | TI XTR115, revised Jan 2026 | https://www.ti.com/lit/ds/symlink/xtr115.pdf | READ |
| H1 | Phoenix Contact ME-IO data sheet 105787_en_05, 2019-03-14 | https://assets.phoenixcontact.com/file/db304425-988b-41eb-8481-7ea36a2b225c/media/original | READ |
| H2 | Phoenix Contact 2202549 (ME 18,8 TBUS 1,5/5), 2016 | https://www.farnell.com/datasheets/2309051.pdf | READ |
| H3 | Phoenix Contact ME MAX data sheet 108436_en_01, 2020-07-22 | https://assets.phoenixcontact.com/file/cef019e0-d079-49db-b9c0-e6244ee6fefd/media/original | READ |
| H4 | Weidmüller CH20M BUS 4.50/05 AU/250 (1248220000), 2023 | https://uk.misumi-ec.com/pdf/ds/WML1/1248220000_CH20M_BUS_4_50_05_AU_250_en.pdf | READ |
| T1 | Phoenix Contact MSTB 2,5/12-ST-5,08 (1757116), 2017-09-29 | https://www.farnell.com/datasheets/2575754.pdf | READ |
| V1 | Safe-Rain underwater solenoid valve | https://saferain.com/wp-content/uploads/2026/10/electrical-fountain-accessories_underwater-electric-valve.pdf | READ |
| V2 | OASE VarioSwitch 015a / 24 V | https://www.oase-livingwater.com/fileadmin/dp/media/images-cb/DOK/PRD/LV/DOK_PRD_LV_57435-VarioSwitch-015a-24-V_%23SEN_%23AQU_%23V2.pdf | EXTRACT |
| V3 | Crystal Fountains drawing LED110-112-114-D101 (third-party copy) | https://www.scribd.com/document/49390688/LED110-112-114-D101-REVA | EXTRACT |
| V4 | Fontana programmable YSwitch | https://fontanafountains.com/products/spray-systems/special-water-effects/programmable-yswitch/ | EXTRACT |
| V5 | Delco fountain solenoid valve | https://www.delcofluid.com/product/direct-acting-diaphragm-waterproof-solenoid-valve-for-fountain-2w41/ | EXTRACT (page summary) |
| V6 | Bürkert 6281 (third-party copy) | https://cdn.shopify.com/s/files/1/0577/0801/9878/files/DS6281-EVStandard-EU-EN.pdf | EXTRACT |
| V7 | Buschjost 3/124-08 IP68 | https://www.buschjostventile.de/en/products/3-124-08-IP-68 | EXTRACT |
| V8 | Vincer VSWP | https://www.vincervalve.com/vswp-waterproof-solenoid-valve/ | EXTRACT |
| V9 | COVNA listing seen in the digest (not necessarily the HKP-P page) | https://covna.en.alibaba.com/product/62077296724-813017160/COVNA_DN15_1_2_inch_2_Way_12V_DC_Normally_Closed_IP68_Underwater_PVC_Plastic_Submersible_Solenoid_Valve.html | EXTRACT |
| B1 | ME 22,5 TBUS 1,5/4P1S (2203852) | https://www.phoenixcontact.com/en-in/products/din-rail-connector-me-225-tbus-154p1s-bk-2203852 | EXTRACT |
| B2 | CH20M22 B BUS base (1243030000) | https://datasheet.weidmueller.com/pdf/pl/1243030000/scope/2 | EXTRACT |

Twenty further lookups were made for this note, the limit set for it; several were refused by the sites.
