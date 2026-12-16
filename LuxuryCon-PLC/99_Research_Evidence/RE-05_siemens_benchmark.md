# RE-05 Evidence note: Siemens SIMATIC I/O benchmark (S7-1200 / S7-1200 G2, S7-1500, ET 200SP)

| Field | Value |
|---|---|
| Document ID | LCP-RE-005 |
| Version | 0.1 |
| Date | 2026-12-16 |
| Responsible role | Chief Industrial Automation Architect |
| Status | DRAFT for engineering review |
| Related documents | RE-01 runtime and engineering software; RE-02 processor, MCU and module bus; RE-04 valves, drivers, housings; DO-16, DI-16, AIO-4 and DMX-4 module specifications |
| Revision history | 0.1, 2026-12-16: first issue. About 40 web lookups. Siemens PDFs were downloaded and their text extracted locally (pdftotext / PyMuPDF) so that table values could be paired with their labels |

**Evidence labels.**
- **READ** means the value was read in a Siemens document: a manual, or a Siemens-generated data sheet that a distributor hosts unchanged. The host is named where it is not Siemens.
- **EXTRACT** means the value was seen only in a search-engine summary.
- **CALC** means the value was calculated here.
- **NOT VERIFIED** means no usable source was found in this session. Some of these values are article numbers recalled from general knowledge, and they are marked "(memory)". Do not use any NOT VERIFIED value for design or ordering.

**Note on prices.** The Siemens Industry Mall hides list prices behind a login ("Show prices"; EXTRACT, several Mall pages). Every price below is a distributor street price from a search summary. They are dated 2026-12-16 and are not Siemens list prices.

## 1. Findings summary

1. **0.5 A per channel is the Siemens norm for dense 24 V DC outputs.** This holds for all three families: the S7-1200 G2 SM 1222 DQ16, the S7-1500 DQ32 HF and the ET 200SP DQ16 ST. Higher current comes only on low-density modules: S7-1500 DQ 8x24VDC/2A HF (8 ch, 2 A) and ET 200SP DQ 4x24VDC/2A ST (4 ch, 2 A). All READ.
2. **Group and module current limits cap simultaneous load.**
   - S7-1500 DQ32 HF: 4 A per group of 8 and 16 A per module, which is 100 % of 32 × 0.5 A (CALC).
   - ET 200SP DQ16 ST: 8 A per module at low temperature, which is 100 % of 16 × 0.5 A, falling to 6 A or 4 A when hotter or mounted vertically.
   - ET 200SP DQ 4x2A: 8 A at 40 °C, 6 A at 50 °C, 4 A at 60 °C. At 60 °C only 2 of the 4 channels can carry full 2 A (CALC).
   All READ.
3. **The new S7-1200 G2 DQ16 (6ES7222-5BH50-0XB0) has no short-circuit protection.** Its data sheet says "No; to be provided externally". Its only diagnostic is supply-voltage monitoring. READ.
4. **No Siemens DQ module seen gives channel-to-channel isolation.** Groups are 8 on the DQ16 and DQ32 and 4 on the DQ 8x2A. The isolation test is 707 V DC (type test) to the backplane. Relay modules use 1500 V AC. READ.
5. **ET 200SP ST output diagnostics are per module, not per channel.** Wire break and short circuit are reported "Module-wise". The S7-1500 HF modules report per channel. READ.
6. **Housings are plastic.** S7-1500 modules are 35 mm wide, ET 200SP 15 mm, and S7-1200 G2 SMs 30 mm (50 mm for 32 channels). Temperature limits:
   - S7-1500: 60 °C horizontal, 40 °C vertical.
   - S7-1200 G2: 60 °C horizontal, 50 °C vertical.
   - G2 16-relay SM: only 40 °C at full specification. 60 °C is allowed only at rated voltage, 50 % load and alternate I/O active.
   All READ.
7. **S7-1200 G2 exists.** Siemens' 2026 technical-data deck describes CPU 1212(F)C and 1214(F)C with:
   - 37 ns bit performance
   - 8 DI/6 DO and 14 DI/10 DO onboard
   - up to 6 or 10 SMs plus CMs, and up to 1 or 2 signal boards
   - push-in terminals, NFC and two PROFINET ports.
   READ.
8. **Software costs real money.** STEP 7 Professional V18 is about £2,079 excluding VAT at RS UK (EXTRACT). OPC UA on S7-1200, S7-1200 G2 and S7-1500 needs a separate runtime licence (READ, Siemens G2 deck).
9. **DMX is not native, but it is not impossible.** Siemens publishes an application example for DMX512 over the ET 200SP CM PtP (EXTRACT, doc 109778975). No Art-Net or sACN library from Siemens was found. Beckhoff ships a TwinCAT sACN function (TF6310). EXTRACT.

## 2. S7-1200 and S7-1200 G2

### 2.1 CPU-level facts (G2)

Source [S1]: Siemens, *SIMATIC S7-1200 G2 Technical Data and Applications* (2026 deck). Text extracted from https://assets.new.siemens.com/siemens/assets/api/uuid:b443c8fb-1a8c-42cc-8403-788d1565105c/SIMATIC-S7-1200-G2-Technical-data-and-applications_original.pdf. READ. The table layout came through partly scrambled, so values were matched by position. Check them against the system manual before relying on them.

| Item | CPU 1212(F)C G2 | CPU 1214(F)C G2 | Evidence |
|---|---|---|---|
| Program memory | 500 k | 750 k | READ [S1] |
| Retentive memory | 20 kB | 20 kB | READ [S1] |
| Bit performance | 37 ns | 37 ns | READ [S1] |
| Onboard DI/DO | 8 / 6 | 14 / 10 | READ [S1] |
| W × H × D | 70 × 125 × 100 mm | 80 × 125 × 100 mm | READ [S1] |
| Max SMs + CMs | 6 | 10 | READ [S1] (p. 23: "Max. 6 / Max. 10 signal module expansions including SM and CM") |
| Max CMs | 3 | 3 | READ [S1] |
| Signal or communication boards | 1 | 2 | READ [S1] |
| High-speed counters | 8 | 8 | READ [S1] |
| PROFINET | 2 ports, IRT | 2 ports, IRT | READ [S1] |
| Variants | DC/DC/DC, DC/DC/RLY, AC/DC/RLY (AC only on standard CPUs) | same | READ [S1] |
| Other | NFC tag in every CPU. Push-in wiring. "DIN rail footprint reduced by ~25 %". Single bus connector for SMs and CMs. Fail-safe portfolio released April 2026. OPC UA needs a runtime licence (Basic class for S7-1200 and G2) | | READ [S1] |
| Module width | 8/16-channel SM 30 mm; 32-channel SM 50 mm | | READ [S1] p. 22 |

**Signal boards.** A signal board plugs into the front of the CPU and adds a few I/O without taking DIN-rail space. The G2 range is listed in [S1], p. 16 (READ):
- digital: 8 DI 24 V 100 kHz; 8 DQ 24 V 100 kHz; 4 DI/4 DQ 24 V 100 kHz; 4 DI/4 DQ 5 V 200 kHz
- analog: 4 AI; 4 AQ; 2 AI/2 AQ; 4 TC; 2 RTD
- fail-safe: 2 F-DI/1 F-DQ

**G2 signal-module range** ([S1] p. 16, READ): DI 16; DQ 16 0.5 A; DQ 16 relay; 8 DI/8 DQ; 8 DI/8 relay; AI 8; AQ 8; 4 AI/4 AQ; AI 8 TC; AI 4 RTD. FW V4.1 adds SM 1223 16 DI/16 DQ in relay, sink and source versions.

**Backplane bus name and speed** for S7-1200 and G2: NOT VERIFIED.

**G1 CPU timing** (CPU 1214C bit time and similar): NOT VERIFIED.

### 2.2 Article numbers, G1 and G2

Source [S2]: Siemens, *SIMATIC S7-1200 G2 Migration overview*. Text extracted from https://assets.new.siemens.com/siemens/assets/api/uuid:fc51c945-bda9-4356-b707-76960b699de6/SIMATIC-S7-1200-G2-Migration-overview.pdf. READ. The module descriptions after the type names were not legible in the extract. Channel counts in brackets come from the G2 range list in [S1] and from the article-number pattern, and must be checked.

| Type | G1 article | G2 article | Evidence |
|---|---|---|---|
| SM 1221 DI 16x24 V DC | 6ES7221-1BH32-0XB0 | 6ES7221-1BH50-0XB0 | READ [S2] |
| SM 1221 DI 8 | 6ES7221-1BF32-0XB0 | no G2 successor listed | READ [S2] |
| SM 1222 DQ 16x24 V DC 0.5 A | 6ES7222-1BH32-0XB0 | 6ES7222-5BH50-0XB0 | READ [S2], [S3] |
| SM 1222 DQ 16 relay | 6ES7222-1HH32-0XB0 | 6ES7222-5HH50-0XB0 | READ [S2], [S4] |
| SM 1222 DQ 8 transistor | 6ES7222-1BF32-0XB0 | no G2 successor listed | READ [S2] |
| SM 1222 DQ 8 relay (changeover) | 6ES7222-1XF32-0XB0 | no G2 successor listed | READ [S2] |
| SM 1222 DQ 8 relay | 6ES7222-1HF32-0XB0 (memory) | not in the extract | NOT VERIFIED |
| SM 1223 DI/DQ (relay) | 6ES7223-1PH32-0XB0 | 6ES7223-5PH50-0XB0 | READ [S2] |
| SM 1223 DI/DQ (24 V DC) | 6ES7223-1BH32-0XB0 | 6ES7223-5BH50-0XB0 | READ [S2] |
| SM 1223 16 DI/16 DQ | 6ES7223-1BL32-0XB0 and -1BL32-1XB0 (sink) | 6ES7223-5BL50-0XB0 and -5BL50-1XB0 | READ [S2] |
| SM 1223 16 DI/16 relay | 6ES7223-1PL32-0XB0 | 6ES7223-5PL50-0XB0 | READ [S2] |
| SM 1231 AI 8 | 6ES7231-4HF32-0XB0 | 6ES7231-4HF50-0XB0 | READ [S2] |
| SM 1231 AI 4 | 6ES7231-4HD32-0XB0 | no G2 successor listed | READ [S2] |
| SM 1232 AQ 4 → AQ 8 | 6ES7232-4HD32-0XB0 | 6ES7232-4HF50-0XB0 | READ [S2] |
| SM 1232 AQ 2 | 6ES7232-4HB32-0XB0 | no G2 successor listed | READ [S2] |
| SM 1234 4 AI/2 AQ → SM 1234 4 AI/4 AQ | 6ES7234-4HE32-0XB0 | 6ES7233-4HF50-0XB0 | READ [S2] |
| SM 1231 RTD | 6ES7231-5PD32-0XB0 (4 ch); 6ES7231-5PF32-0XB0 (8 ch) | 6ES7231-5PD50-0XB0 | READ [S2] |
| SM 1231 TC | 6ES7231-5QD32-0XB0 (4 ch); 6ES7231-5QF32-0XB0 (8 ch) | 6ES7231-5QF50-0XB0 | READ [S2] |
| SB 1231 AI / SB 1232 AQ / SB 1233 AI-AQ | 6ES7231-4HA30 / 6ES7232-4HA30 | 6ES7231-4HD50 / 6ES7232-4HD50 / 6ES7233-4HD50 (all -0XB0) | READ [S2] |
| SB 1231 RTD / SB 1231 TC | 6ES7231-5PA30 / 6ES7231-5QA30 | 6ES7231-5PB50 / 6ES7231-5QD50 | READ [S2] |
| SB 1223 DI/DQ | 6ES7223-0BD30 | 6ES7223-7BF50 (24 V) / 6ES7223-7AF50 (5 V) | READ [S2] |
| F-SM 1226 | 6ES7226-6BA32 (F-DI), 6ES7226-6DA32 (F-DQ) | 6ES7226-6ME50-0XB0 (mixed F-DI/F-DQ) | READ [S2] |
| CPU 1214C (DC/DC/DC, AC/DC/RLY, DC/DC/RLY) | 6ES7214-1AG40 / -1BG40 / -1HG40 | 6ES7214-1AH50 / -1BH50 / -1HH50 | READ [S2] |

Gaps:
- **32-channel DI or DQ:** no 32-channel digital SM was found in either generation. The densest are SM 1223 16 DI/16 DQ and SM 1221 DI 16. [S1] p. 22 gives a 50 mm width for a "32ch SM", which appears to be the 16 DI/16 DQ combination. Inference only.
- **16-channel AI:** no S7-1200 16-channel AI module was found.
- **Technology modules:** no dedicated high-speed-counter SM. HSCs are integrated in the CPU (8 on G2) and on the 100 kHz and 200 kHz signal boards. READ [S1].

### 2.3 Module data, S7-1200 G2

[S3] Siemens data sheet 6ES7222-5BH50-0XB0, dated 3/25/2025, hosted at https://docs.rs-online.com/01b1/A700000013300211.pdf.
[S4] Siemens data sheet 6ES7222-5HH50-0XB0, dated 3/20/2025, hosted at https://my.goagilix.com/assets/aa/fc/aafc945f-b27f-4c78-a008-a6cbf5cf8c96/Siemens_6ES72225HH500XB0_Specification_Sheet.pdf.
Both READ.

| Parameter | SM 1222 DQ 16x24 V DC/0.5 A (6ES7222-5BH50-0XB0) [S3] | SM 1222 DQ 16x relay/2 A (6ES7222-5HH50-0XB0) [S4] |
|---|---|---|
| Channels, group size | 16, groups of 8 | 16, groups of 8 |
| Per channel | 0.5 A; lamp 5 W | 2 A resistive and inductive; lamp 30 W DC / 200 W AC; 5–30 V DC or 5–250 V AC |
| Per group | 4 A up to 50 °C, horizontal ("Current per mass (Group of 8)") | 16 A up to 50 °C, horizontal ("Current per mass") |
| Per module | not stated; 8 A (CALC, 2 × 4 A) | not stated |
| Short-circuit protection | **No; to be provided externally** | No; to be provided externally |
| Inductive clamp | typ. L+ −40 V, 1 W dissipation | n/a (relay) |
| Switching delay | 50 µs on / 200 µs off | 10 ms / 10 ms; 10 million mechanical operations, 100 000 at rated load |
| Diagnostics | Supply-voltage monitoring, diagnostic alarm, DIAG LED. No wire-break or short-circuit diagnostics listed | Supply-voltage monitoring only |
| Isolation | Channels to backplane 707 V DC (type test); groups of 8; no channel-to-channel isolation | Relay contacts; groups of 8; to backplane 1500 V AC (type test) |
| Power loss, typ. | 3.5 W | 4.2 W |
| Supply current | 120 mA from 5 V backplane bus; 45 mA from L+ | 115 mA from backplane bus; 9 mA per relay coil |
| W × H × D, weight | 30 × 125 × 100 mm, 173 g | 30 × 125 × 100 mm, 217 g |
| Connector | No front connector; removable terminal blocks. Pole count NOT VERIFIED | same |
| Operating temperature | −20 to 60 °C horizontal, −20 to 50 °C vertical, "at max. voltages and max. specification" | **40 °C at max. specification**. 60 °C horizontal and 50 °C vertical only "at rated voltages, 50 % of max. specification and alternate IO active" |
| Cable length | 500 m shielded, 150 m unshielded | same |
| Price | NOT VERIFIED | NOT VERIFIED |

**Other G2 and G1 modules not covered here:** DI 16, AI 8, AQ 8, TC and RTD SMs. No per-module technical data was read for them (NOT VERIFIED). Use the S7-1200 G2 system manual, A5E52923928-AA (01/2025), Appendix A. Its online HTML version is at docs.tia.siemens.cloud, manual collection "simatic_s7_1200_g2_manual_collection_enus_20" (EXTRACT). It says "Some models are de-rated for Ta = 60 °C" (EXTRACT).

## 3. S7-1500 central I/O

### 3.1 System and CPU facts

| Item | Value | Evidence |
|---|---|---|
| Max modules in one S7-1500 system (rack) | 32 | EXTRACT ("a maximum of 32 modules can make up an S7-1500 automation system"; search summary of Siemens overview pages) |
| CPU 1511-1 PN bit performance | 6 ns (6ES7511-1AL03-0AB0). Other sources give 25 ns or 30 ns for older versions | EXTRACT, conflicting; NOT VERIFIED |
| CPU 1518 bit performance | NOT VERIFIED | |
| Backplane bus | Siemens calls it the "backplane bus" (U-connector). Speed NOT VERIFIED | Name READ in [S5]; speed NOT VERIFIED |
| Module housing | 35 mm wide, 147 mm high, 129 mm deep for the standard I/O modules read | READ [S5], [S6], [S7] |
| Front connector | 40-pole front connector, sold separately: 6ES7592-1AM00-0XB0 (screw) and 6ES7592-1BM00-0XB0 (push-in) (memory). [S5] confirms only that front connectors with potential jumpers exist | NOT VERIFIED |
| Operating temperature | −30 °C (from FS06) to 60 °C horizontal; to 40 °C vertical | READ [S6] (DQ 8x2A). The DQ32 HF manual has a derating graph whose values were not extracted |

### 3.2 Module data

[S5] Siemens manual *Digital output module DQ 32x24VDC/0.5A HF (6ES7522-1BL01-0AB0)*, 06/2018, A5E35683508-AC. https://cache.industry.siemens.com/dl/files/716/109480716/att_902641/v1/s71500_dq_32x24vdc_0_5a_hf_manual_en-US_en-US.pdf. READ.
[S6] Siemens data sheet 6ES7522-1BF00-0AB0, last modified 4/7/2025, hosted at https://www.automatyka24.pl/file/201681,6ES75221BF000AB0_datasheet_en.pdf. READ.
[S7] Siemens manual *AI 8xU/I/RTD/TC ST (6ES7531-7KF00-0AB0)*, 07/2014, A5E03484864-AC. https://cache.industry.siemens.com/dl/files/205/59193205/att_112065/v1/s71500_ai_8xu_i_rtd_tc_st_manual_en-US_en-US.pdf. READ. Later editions exist (08/2018).

| Parameter | DQ 32x24VDC/0.5A HF (6ES7522-1BL01-0AB0) [S5] | DQ 8x24VDC/2A HF (6ES7522-1BF00-0AB0) [S6] | AI 8xU/I/RTD/TC ST (6ES7531-7KF00-0AB0) [S7] |
|---|---|---|---|
| Channels, group | 32, groups of 8 | 8, groups of 4 | 8, one group of 8 |
| Per channel | 0.5 A; lamp 5 W | 2 A rated; 2.4 A max permissible; lamp 10 W | n/a. 16 bit including sign. Integration time 2.5 / 16.67 / 20 / 100 ms |
| Per group | 4 A | 8 A | n/a |
| Per module | 16 A | 16 A | n/a |
| Short-circuit protection | Yes, clocked electronically, 1 A typical threshold | Yes, 3 A typical threshold | Supply short-circuit protected |
| Inductive clamp | L+ (−53 V) | −17 V | n/a |
| Switching frequency | 100 Hz resistive; 0.5 Hz inductive (DC-13); 10 Hz lamp | 100 Hz resistive (500 Hz PWM); 0.5 Hz inductive; 2 PWM channels, 2–100 ms period, 0.1 % resolution | n/a |
| Delay | 100 µs on / 500 µs off (max) | 100 µs / 500 µs (max) | |
| Diagnostics | Wire break, short circuit and supply monitoring. Diagnostics and substitute values set per channel. Channel and module diagnostic LEDs | Short circuit yes; **wire break no**; supply monitoring; per-channel diagnostic LED | Wire break (for 1–5 V, 4–20 mA, TC, R and RTD; EXTRACT on the ranges), diagnostic interrupt, limit values; per-channel LED |
| Substitute value on CPU STOP | Yes, per channel. Can be changed in RUN through WRREC | Yes | n/a (AI) |
| Isolation | No channel-to-channel isolation; groups of 8; channels to backplane yes; 707 V DC type test | No channel-to-channel isolation; groups of 4; to backplane yes; 707 V DC | Groups of 8; to backplane yes; between inputs (UCM) 20 V DC; common-mode max 10 V; 707 V DC |
| Power loss, typ. | 3.5 W | 5.6 W (6.8 W with PWM) | 2.7 W |
| Backplane power | 1.1 W | 0.9 W | — |
| Dimensions, weight | 35 × 147 × 129 mm, 280 g | 35 × 147 × 129 mm, 240 g | 35 × 147 × 129 mm |
| Accuracy | — | — | Basic error ±0.1 % (U/I/R). TC type B above 600 °C: ±1.7 K basic, ±4.6 K operational limit |
| Safety-related tripping of a standard module | PL d, Cat. 3, SILCL 2 (from FS02) | PL d, Cat. 3, SIL 2 (from FS03) | — |
| Price (street, 2026-12-16) | RS UK £480.76 excl. VAT; Bürklin €537.86 incl. VAT; Voelkner €440.55 incl. VAT. EXTRACT (uk.rs-online.com/web/p/plc-accessories/2032754; buerklin.com/en/p/siemens/digital-modules/6es7522-1bl01-0ab0/70P4984; voelkner.de product 1145509) | NOT VERIFIED | NOT VERIFIED |

**Other S7-1500 modules:**

| Module | Article | Key data | Evidence |
|---|---|---|---|
| DI 32x24VDC HF | 6ES7521-1BL00-0AB0 | 32 ch in groups of 16; 2 inputs usable as counters; input delay 0.05–20 ms; hardware interrupts. Zoro US $654.99 (struck-through $1,096.18) | EXTRACT (search summary of data-sheet copies and zoro.com, 2026-12-16) |
| DI 16x24VDC HF | 6ES7521-1BH00-0AB0 (memory) | — | NOT VERIFIED |
| DQ 16x24VDC/0.5A HF | 6ES7522-1BH01-0AB0 (memory) | — | NOT VERIFIED |
| RQ 8x230VAC/5A ST (relay) | 6ES7522-5HF00-0AB0 (memory) | — | NOT VERIFIED |
| 16-channel relay | none known | — | NOT VERIFIED |
| AI 8xU/I HS / AI 16 | 6ES7531-7NF10-0AB0 (memory) | — | NOT VERIFIED |
| AQ 4xU/I ST | 6ES7532-5HD00-0AB0 (memory) | — | NOT VERIFIED |
| AQ 8xU/I HS | 6ES7532-5HF00-0AB0 (memory) | — | NOT VERIFIED |
| TM Count 2x24V | 6ES7550-1AA00-0AB0 (memory) | — | NOT VERIFIED |

## 4. ET 200SP

[S8] Siemens data sheet 6ES7132-6BH01-0BA0, last modified 01/22/2020, hosted at https://cdn.shopify.com/s/files/1/1381/0993/files/6ES71326BH010BA0.pdf. READ.
[S9] Siemens data sheet 6ES7132-6BD20-0BA0 (FS08), hosted at https://cdn.shopify.com/s/files/1/1381/0993/files/6ES71326BD200BA0.pdf. READ.

| Parameter | DQ 16x24VDC/0.5A ST (6ES7132-6BH01-0BA0) [S8] | DQ 4x24VDC/2A ST (6ES7132-6BD20-0BA0) [S9] |
|---|---|---|
| Channels, BaseUnit | 16 sourcing; BU type A0, colour code CC00 | 4 sourcing; BU type A0, CC02 |
| Per channel | 0.5 A; lamp 5 W | 2 A |
| Per module, horizontal | 8 A at low temperature, then 6 A at higher temperature. The extract shows 8 A at the 30 °C row and 6 A at the 50 °C row, so the exact breakpoints are ambiguous | 8 A to 40 °C; 6 A to 50 °C; 4 A to 60 °C |
| Per module, vertical | 8 A to 30 °C; 6 A to 40 °C; 4 A to 50 °C | 6 A to 40 °C; 4 A to 60 °C (row pairing slightly ambiguous) |
| Short circuit | Yes, threshold 1 A (0.7–1.3 A) | Yes |
| Inductive clamp | typ. L+ −50 V | typ. L+ −50 V |
| Diagnostics | Wire break and short circuit to L+, **module-wise**; group error; substitute values | Wire break and short circuit **module-wise**; no channel diagnostics LED |
| Isolation | No channel-to-channel isolation; to backplane yes; 707 V DC | same |
| Power loss | 1 W | 1 W |
| W × H × D, weight | 15 × 73 × 58 mm, 30 g. The BaseUnit is extra and its depth is not included | same |
| Operating temperature | −30 to 60 °C horizontal, 50 °C vertical | −30 °C minimum (maximum not in extract) |
| Switching frequency | 100 Hz resistive, 10 Hz lamp | same |
| Lifecycle | — | Phase-out since 01.01.2025; successor 6ES7132-6BD21-0BA0 (EXTRACT, Siemens Mall page) |

**Other ET 200SP items:**

| Item | Value | Evidence |
|---|---|---|
| AI 4xRTD/TC 2-/3-/4-wire HF, 6ES7134-6JD00-0CA1 | 4 ch, 16 bit, ±0.1 %, 0.75 W typ., 15 × 73 × 58 mm, wire break per channel, 2 ms conversion | EXTRACT (search summary of Mouser and all4sps data-sheet copies; manual A5E03573289-AG, 07/2021) |
| IM 155-6 PN HF, 6ES7155-6AU01-0CN0 | Max 64 I/O modules (+16 ET 200AL) per station; 256 submodules. Phase-out 01.10.2026; successor 6ES7155-6MU01-0CN0 | EXTRACT |
| DI 16x24VDC ST, 6ES7131-6BH01-0BA0 | Manual exists (cache.industry.siemens.com 59753540). Data not read | EXTRACT (manual URL); data NOT VERIFIED |
| RQ 4x120VDC-230VAC/5A NO ST | 6ES7132-6HD01-0BA0 (memory) | NOT VERIFIED |
| AI 8xI 2-/4-wire BA; AQ 4xU/I ST | 6ES7134-6GF00-0AA1; 6ES7135-6HD00-0BA1 (memory) | NOT VERIFIED |
| TM Count 1x24V | 6ES7138-6AA01-0BA0 (memory) | NOT VERIFIED |
| 32-channel DI or DQ on ET 200SP | NOT VERIFIED whether any exists | NOT VERIFIED |
| Backplane bus speed; BaseUnit pole count | NOT VERIFIED | |
| DMX512 | Siemens application example "ET200SP CM PtP DMX512" (entry 109778975, German) | EXTRACT |

## 5. Engineering software and licensing

| Item | Value | Evidence |
|---|---|---|
| STEP 7 Professional V18 (6ES7822-1AA08-…) | RS UK £2,079.07 excl. VAT; RS Singapore SGD 4,832.17 ("indicative") | EXTRACT (uk.rs-online.com/web/p/software/2674815, sg.rs-online.com/web/p/software/2674813), 2026-12-16 |
| STEP 7 Professional V19 upgrade or combo (6ES7822-1AA23-0YE5) | RS UK £908.31 ("indicative") | EXTRACT |
| STEP 7 Professional V19 floating (6ES7822-1AA23-0XC5) | Price group 265; price hidden | EXTRACT (Siemens Mall) |
| STEP 7 Basic | NOT VERIFIED | |
| OPC UA runtime | Licence needed on S7-1200, S7-1200 G2 and S7-1500, in classes Basic, Small, Medium and Large by CPU | READ [S1] p. 15 |
| Generic market price band | TIA Portal "about $1,000–2,500" perpetual plus support contract | EXTRACT, secondary blogs (plcprogramming.io, industrialmonitordirect.com). Low credibility |

## 6. Weaknesses customers and the data cite

| Weakness | Basis | Evidence |
|---|---|---|
| Low current per channel on dense DQ (0.5 A) | Data sheets | READ [S3], [S5], [S8] |
| High-current DQ only at 4 or 8 channels, with group and module caps that derate with temperature | Data sheets | READ [S6], [S9] |
| G2 DQ16 has no short-circuit protection and no channel diagnostics | Data sheet | READ [S3] |
| ET 200SP ST diagnostics are module-wise | Data sheets | READ [S8], [S9] |
| No channel-to-channel isolation on DQ; shared groups of 4–8 | Data sheets | READ |
| Plastic housings; full specification only to 40–60 °C, with vertical mounting derated | Data sheets | READ |
| Licence cost and lock-in: TIA Portal programs only Siemens PLCs; per-seat licence; OPC UA runtime licence | Blogs plus Siemens deck | EXTRACT (blogs, low credibility); READ for the OPC UA licence [S1] |
| No native DMX, Art-Net or sACN. DMX512 only through CM PtP and an application example. A Siemens forum reply says S7-1200 cannot be used for DMX512 | Search | EXTRACT (Siemens forum post 1148849; doc 109778975) |
| Prices hidden behind a Mall login; street prices of €440–540 for one DQ32 module | Search | EXTRACT |
| Customer-sentiment quotes from engineers in forums | Not found in this session | NOT VERIFIED |

## 7. Where a new design could genuinely be better, and where Siemens is hard to beat

| Area | Siemens benchmark (evidence) | New-design target | Realistic? |
|---|---|---|---|
| Current per channel on a 16-channel DQ | 0.5 A (READ) | ≥1 A continuous on all 16 channels at once (heat budget per RE-04) | Yes, with a metal or heat-sinked housing and low-RDS(on) high-side switches |
| Group and module current | 4 A per 8 channels; 8 A per ET 200SP DQ16; 16 A per S7-1500 module (READ) | Per-group feed ≥8 A and no derating to 50 °C | Yes, if heat is designed in |
| Inductive turn-off | Clamps at −17 to −53 V; 0.5 Hz inductive switching (DC-13) (READ) | Rated repetitive clamp energy, ≥5 Hz with solenoid valves | Yes. This is a real gap for valve shows |
| Short-circuit protection and diagnostics | None on G2 DQ16; module-wise on ET 200SP ST; per channel only on S7-1500 HF (READ) | Per-channel short circuit, open load and current readback on every output | Yes, with modern smart high-side ICs |
| Channel-to-channel isolation | None (READ) | Isolated groups of 4 as an option | Partly; costs board area |
| Housing and temperature | Plastic, 60 °C horizontal, 40–50 °C vertical (READ) | Metal housing used as a heat sink; 60 °C in any orientation | Yes; costs money and weight |
| DMX, Art-Net, sACN | Not native (EXTRACT) | Native DMX512 ports plus Art-Net/sACN in firmware | Yes. Clear differentiator for show control |
| Runtime and engineering software | Paid per-seat licence of about £2 k; OPC UA runtime licence (EXTRACT/READ) | Open IEC 61131-3 runtime, free engineering tool, OPC UA included | Yes. See RE-01 |
| Price | About €440–540 street for one DQ32 HF (EXTRACT) | Clearly lower per channel | Likely, but not yet costed against volume |
| Certifications (CE, cULus, FM, ATEX/CCC-Ex, marine, KC) | Broad (READ, data-sheet approvals lists) | Start with CE and UL | **Hard to beat for years** |
| Safety Integrated (F-CPUs, PROFIsafe, F-modules, PL d tripping of standard modules) | Full range, including new G2 F-SMs (READ) | Not in scope initially | **Hard to beat** |
| Ecosystem (TIA Portal, PLCSIM, drives, HMI, job market, global service) | Dominant (EXTRACT) | Interoperate through PROFINET or Modbus | **Hard to beat** |
| Density and size | ET 200SP 15 mm per 16 channels; S7-1500 32 channels in 35 mm (READ) | Match is hard if channel current is higher | Siemens is likely denser |
| Lifecycle and availability | Long support, but phase-outs happen (ET 200SP DQ 4x2A in 2025; IM 155-6 PN HF in 2026; EXTRACT) | Documented lifecycle policy | Siemens wins on track record |

## 8. Open items for the next revision

1. Read the S7-1200 G2 system manual, A5E52923928-AA, Appendix A, for DI 16, AI 8, AQ 8, TC and RTD SM data.
2. Read the S7-1500 DI 32 HF, DQ 16 HF, RQ 8, AQ 4/8 and TM Count manuals. Confirm the 40-pole front connector article numbers.
3. Read the ET 200SP system manual for backplane speed, BaseUnit poles, and the maximum number of modules and station width.
4. Get Siemens list prices through a Mall account or a distributor quotation.
5. Confirm the CPU 1511 and 1518 bit times from current Siemens data sheets.
