# RE-03 China and Ethiopia manufacturing: evidence note

| Field | Value |
|---|---|
| Document ID | LCP-RE-003 |
| Version | 0.1 |
| Date | 2026-12-15 |
| Responsible role | Manufacturing and Supply Chain Lead (with Finance for sections 2 and 3) |
| Status | DRAFT for engineering review |
| Related documents | `00_Project_Management/Project_Charter.md`; other RE notes in `99_Research_Evidence/` |
| Revision history | 0.1, 2026-12-15: first issue, from web research of the same day |

**How to read the labels**

- **READ**: the page or document was opened and the statement taken from it. Web pages were read through a text-extraction tool, so quote the original before using a figure in a contract.
- **EXTRACT**: seen only in a search-engine summary. The source page was not opened.
- **INFERENCE**: our own reasoning from labelled facts.
- **NOT VERIFIED**: no adequate source found. Do not use in a costing without confirmation.

"Accessed" is 2026-12-15 for every source. The date shown is the source's own date; "n.d." means none was seen.

## 1. Findings summary

1. **The hybrid model is supported by the evidence.** No bare-board plant was found in Ethiopia, and only one firm publishing an SMT service, without capacity data. Panel building, final assembly and test are realistic locally.
2. **Import assembled, tested boards, not component kits.** In the 2019 tariff a controller, its boards and a finished cabinet pay 5 %; loose ICs, breakers and relays pay 20 %; wire and general plastics 30 %.
3. **Classification decides the cost.** At 5 % duty, import charges total about 36 % to 39 % of CIF in cash. At 30 % duty (heading 90.32) they total about 67 % to 70 %. Get a written classification first.
4. **All duty rates here are from the 2019 book.** Current rates are not verified, and no manufacturer relief naming controllers was found.
5. **Payment is workable.** Importers may pay up to USD 50,000 per transaction in advance; bank forex charges for goods are capped at 4 %.
6. **Air freight fits pilot lots.** Published base rates are USD 4.50 to 7.20/kg for late 2025, excluding surcharges and clearance; later extracts show about USD 10/kg.
7. **An NDA is not enough in China.** Use a Chinese-controlled NNN agreement signed before disclosure, plus separate tooling, development and trademark instruments.
8. **Keep signing keys, provisioning, final test and calibration in Ethiopia.** The Chinese factory should receive only a test image.
9. **Still open:** current tariff, Ethiopian sales from economic zones, EMC laboratory, test equipment prices, factory quotes.

## 2. Ethiopian import duty and taxes

### 2.1 Duty rates by heading (2019 tariff book)

Source for the whole table: Ethiopian Customs Commission, *Customs Tariff (based on the 2017 version of the HS)*, August 2019, copy at https://www.2merkato.com/images/downloads/tariff_book_August_2019.pdf. READ; the rate rows for headings 39.26, 85.04, 85.36 to 85.38, 85.42 to 85.44 and 90.32 were also checked on the page image.

**These are 2019 rates. They are not confirmed as current.** The schedule in force rests on Council of Ministers Regulation No. 518/2022 (https://www.jetro.go.jp/world/africa/et/trade_03.html, n.d., EXTRACT), and an October 2025 Ministry of Finance directive changed at least some appliance rates (https://addisfortune.news/sowing-seeds-of-tax-hike, EXTRACT).

| Tariff item | Description | Duty 2019 | Where it may apply to us |
|---|---|---|---|
| 8537.1000 | Boards, panels, consoles, cabinets for electric control, up to 1,000 V | **5 %** | Complete controller; complete fountain control cabinet |
| 8538.1000 | Panels, cabinets and bases for 85.37, without their apparatus | **5 %** | Empty control enclosure |
| 8538.9000 | Other parts solely or principally for 85.35 to 85.37 | **5 %** | Assembled I/O boards, dedicated housings |
| 8534.0000 | Printed circuits (bare) | 5 % | Bare PCBs |
| 8504.4090 | Static converters, other | 5 % | 24 V DC power supplies, VFDs |
| 8471.5010 | Processing units, SKD for the assembly industry | Free | Not our product; shows how SKD lines work |
| 8473.3090 | Other parts for 84.71 machines | 10 % | Only if treated as a computer part |
| 8542.31 to 8542.90 | Integrated circuits | 20 % | Loose ICs |
| 8536.10 to 8536.90 | Fuses, breakers, relays, switches, connectors, terminals, up to 1,000 V | 20 % | Cabinet parts and loose connectors |
| 8506.5000 | Lithium primary cells | 20 % | Loose coin cells |
| 7326.9090 | Other articles of iron or steel | 20 % | Brackets |
| 8544.42 / 8544.49 | Insulated conductors up to 1,000 V | 30 % | Cabinet wire, cable sets |
| 3926.9090 | Other articles of plastics | 30 % | Housings, if classified as general plastics |
| 9032.8990 / 9032.9000 | Other automatic regulating instruments / parts | **30 %** | The adverse classification for the controller |
| 9030.31 to 9030.39, 9031.8000 | Multimeters, other electrical measuring instruments, other test machines | 30 % | Test equipment |
| 8515.1100 | Soldering irons and guns | 10 % | Workshop |

What this means (INFERENCE):

- **Classification is the largest single duty decision.** A controller at 8537.10 attracts 5 %; the same goods at 9032.89 attract 30 %. A written or binding classification is needed before the first volume shipment. Search extracts say binding tariff information can be requested from the customs authority (EXTRACT, reported from the Ethiopia customs guide, https://www.scribd.com/document/470710071/Ethiopia-Customs-Guide-pdf).
- **The 2019 tariff gives no duty advantage to local board assembly.** A finished board or controller pays 5 %, while loose ICs and connectors pay 20 %, and wire and general plastics 30 %. This supports SMT in China and import of *assembled and tested boards*, not component kits.
- **It also gives little duty protection to locally built cabinets.** A finished imported cabinet pays 5 %, while its breakers and relays pay 20 % and its wire 30 % when imported loose. The case for Ethiopian cabinet building must rest on service, customisation, labour and forex, not on tariff.
- A housing shipped with the board set as an unassembled controller may follow the controller's heading instead of 3926.90. The customs broker must confirm this.

### 2.2 Second schedule (reduced rates for manufacturers)

- The 2019 book has a Second Schedule (A), reduced or nil rates conditional on the *type of importing industry*, and a Second Schedule (B), full exemptions for privileged bodies. READ, same PDF.
- We listed the industries named in Second Schedule (A). They include solar lamps, solar energy, electric generators, power transformers, lifts, refrigerators, telephones, electricity meters, batteries and UPS. **No industrial-controller, electronics or control-panel maker appears.** READ, same PDF (automated search of the English text).
- Heading 85.38 relief there is limited to generator, solar-lamp and lift makers; 8542.31 relief to generator and solar-lamp makers. READ, same PDF.
- First-schedule "SKD for the assembly industry" lines exist for computers, phones, TVs, transformers and other products. **None exists for 85.37 or 85.38.** READ, same PDF.
- CKD and SKD inputs lost their special privilege in 2018 (https://addisfortune.news/ministry-removes-industrial-inputs-privileges, Nov 2018, EXTRACT), and a later revision is reported to have moved industrial inputs to the first schedule (https://addisfortune.news/?p=6523, EXTRACT, date unclear).
- In October 2025 CKD refrigerators went from 5 % to zero and SKD from 15 % to 25 % (https://addisfortune.news/sowing-seeds-of-tax-hike, EXTRACT; dates on the page are inconsistent). It is a sign that policy favours deeper local assembly, product by product.

Conclusion (INFERENCE): plan on first-schedule rates. Treat any manufacturer relief as upside that needs a written approval.

### 2.3 Other taxes at import

| Charge | Rate and base | Source and status |
|---|---|---|
| Customs duty | 0 % to 35 % of CIF, by heading | https://capitalethiopia.com/2025/11/09/government-maintains-3-social-development-tax-on-duty-free-imports/, 2025-11-09, READ |
| VAT | 15 % | https://trade.gov/country-commercial-guides/ethiopia-import-tariffs, 2024-01-18, READ. Base (CIF + duty + excise): EXTRACT |
| Surtax | 10 % of CIF + duty + VAT + excise, with a few exceptions | https://taxsummaries.pwc.com/ethiopia/corporate/other-taxes, reviewed Dec 2025, EXTRACT (site could not be opened) |
| Advance income tax | 3 % of CIF on commercial imports; no effect on other tax bases | https://taxsummaries.pwc.com/ethiopia/corporate/withholding-taxes, reviewed 2025-12-18, EXTRACT |
| Social welfare (development) levy | 3 % of CIF; not a base for any other tax | https://taxnews.ey.com/news/2022-1786-ethiopia-introduces-social-welfare-levy-on-imported-goods, Regulation 519/2022, in force 2022-08-06, READ |
| Excise | Not shown against 85.37 or 85.38 in the 2019 book; current position NOT VERIFIED | Tariff PDF above, READ |

**Conflict to settle.** EY lists "goods subject to the sur-tax under Council of Ministers Regulation No. 133/2007" among the goods *exempt* from the 3 % levy (READ, page above). Read literally, goods paying surtax do not pay the levy. A November 2025 press report shows the levy still charged on duty-free imports (READ, Capital page above). The cost model must carry both cases until a broker shows a recent customs declaration.

Whether the 2025 income tax amendment (Proclamation 1395/2025) changed the 3 % import advance is NOT VERIFIED.

### 2.4 Worked stack, per 100 of CIF value

Order used: duty, excise (taken as nil), VAT, surtax, then the 3 % items on CIF. Arithmetic is ours (INFERENCE) from the rates above.

| Duty | Duty amount | VAT | Surtax | Advance tax | Total cash, no levy | Total cash, with levy | Cost after crediting VAT and advance tax (no levy / with levy) |
|---|---|---|---|---|---|---|---|
| 5 % | 5.00 | 15.75 | 12.08 | 3.00 | **35.83** | **38.83** | 17.08 / 20.08 |
| 10 % | 10.00 | 16.50 | 12.65 | 3.00 | 42.15 | 45.15 | 22.65 / 25.65 |
| 20 % | 20.00 | 18.00 | 13.80 | 3.00 | 54.80 | 57.80 | 33.80 / 36.80 |
| 30 % | 30.00 | 19.50 | 14.95 | 3.00 | **67.45** | **70.45** | 44.95 / 47.95 |

The last column assumes a VAT-registered importer who recovers input VAT and credits the advance tax. The accountant must confirm that. Freight and insurance are part of CIF, so air freight also raises the tax.

### 2.5 Investment incentives and special economic zones

- Regulation No. 586/2026, published 2026-02-23, replaces Regulation 517/2022. Deductible capital expenditure needs at least USD 2,000,000 invested; reduced income-tax rates need at least USD 10,000,000, with a possible exception for small and medium enterprises by directive. Customs incentives remain, with checks after import and performance agreements. The article says nothing specific on electronics or on raw materials. https://www.legal500.com/intelligence/ethiopia/tax/ethiopia%E2%80%99-investment-incentives-regulation-no-586-2026-%E2%80%94-key-changes-and-practical-implications-for-investors, 2026-03-26, READ.
- Press report: 75 % discounted income tax for 10 to 15 years for investors placing at least ETB 5 million in special economic zones; duty and VAT relief continues on *capital goods*, but excise and the 3 % levy still apply. Capital, 2025-11-09 (URL in 2.3), READ.
- Special Economic Zone Proclamation 1322/2024: customs, VAT and indirect-tax relief for imports into the zone and for capital goods (https://aln.africa/wp-content/uploads/2024/05/Ethiopias-New-SEZ-Proclamation-Unlocking-Investment-Opportunities.pdf, 2024, EXTRACT; the page refused access). Relief on *raw materials* and the tax on sales from the zone into Ethiopia are NOT VERIFIED. Official text: https://investethiopia.gov.et/wp-content/uploads/2024/06/Special_Economic_Zone_Proclamation_No._1322_2024.pdf (not opened).

At our volumes the two large thresholds look out of reach (INFERENCE). Test benches and tools as "capital goods" are the realistic target for relief, because test instruments otherwise carry 30 % duty.

### 2.6 Permits, conformity, type approval

- General import documents: import licence and registration, TIN, bank permit, airway bill or bill of lading, certificate of origin, commercial invoice, insurance certificate, customs declaration (https://www.trade.gov/country-commercial-guides/ethiopia-import-requirements-and-documentation, EXTRACT). Filings go through the Electronic Single Window (https://www.jsi.com/electronic-single-window-to-facilitate-ease-of-doing-business-in-ethiopia/, EXTRACT).
- Pre-export conformity: earlier project research found that the ECAE list (Bureau Veritas datasheet, Oct 2024) covers cables, breakers above 50 A and motors, but not controllers; the source is https://cdn3-verigates.bureauveritas.com/sites/verigates/files/2024-10/ETHIOPIA%20%28ECAE%29%20Datasheet%20Rev.%200.2_0.pdf. It can therefore touch **cabinet parts**, not boards.
- Type approval: the Ethiopian Communications Authority's published fee directive No. 1024/2024 covers radio and telecommunications equipment (https://eca.et/wp-content/uploads/2024/10/1024-_COMMUNICATIONS_SERVICE_LICENSE_AND_REGULATORY_FEES_DIRECTIVE_NO._1024-2024.pdf, EXTRACT). A written exemption for wired industrial equipment was not found: NOT VERIFIED. Any later radio option would bring type approval into play.

### 2.7 Export of finished cabinets

- AfCFTA: Regulation 574/2025, published 2025-07-14. At least 90 % of tariff lines (Category A) fall to zero by 2030; up to 7 % (Category B) by 2033. Goods need a certificate of origin and must meet the origin rules. The Ethiopian Customs Commission issues certificates for exports. https://www.afriwise.com/blog/ethiopia-implements-afcfta-tariff-concessions-council-of-ministers-regulation-no-574-2025, READ. Trading started 2025-10-09 (https://www.ntu.edu.sg/cas/news-events/news/detail/ethiopia-begins-trading-under-afcfta, 2025-10-21, EXTRACT).
- COMESA: Ethiopia is a member of COMESA but not of its free trade area, on the latest coverage found (https://allafrica.com/stories/202410170572.html, Oct 2024, EXTRACT). The status in December 2026 is NOT VERIFIED.
- Whether a cabinet built in Ethiopia around Chinese boards meets the AfCFTA origin rule for 85.37 is **NOT VERIFIED** and decides whether the preference is worth anything.

## 3. Foreign currency and payment to Chinese suppliers

| Rule | Fact | Source and status |
|---|---|---|
| Regime | Since 2024-07-29 rates are set between banks and clients. The import waiting list is repealed, and banks must allow imports "for any value" once documents are complete | https://www.ey.com/en_gl/technical/tax-alerts/ethiopia-makes-major-changes-to-foreign-exchange-regime, 2024-08-15, READ |
| **Advance payment** | Limit raised from USD 5,000 to **USD 50,000 per import transaction** | https://nbe.gov.et/nbe_news/foreign-exchange-market-measures/, National Bank of Ethiopia, 2025-05-21, READ |
| **Bank FX charges** | All bank fees for buying forex for goods imports capped at **4 %** from 2025-05-26 | Same page, READ |
| LC and CAD on acceptance | Banks may approve without NBE consent for holders of foreign-currency or retention accounts; these holders may order CAD shipments before bank approval | https://nbe.gov.et/nbe_news/notice-on-fx-directive-amendement-and-rationalization-of-fees-and-charges-on-letters-of-credit/, 2026-05-25, READ |
| LC fees | Charged on an annual basis, pro rata to the LC period, within the NBE maximum | Same page, READ |
| Supplier credit | Approval delegated to banks | https://nbe.gov.et/nbe_news/public-notice-notice-on-relaxation-of-foreign-exchange-directives-fxd-01-2024/, 2026-02-11, READ |
| FX accounts and cards | Profit-making institutions may open FX accounts under conditions; account holders may get cards for foreign e-commerce payments | Same page, READ |
| Service exports | Exporters of services may hold 100 % of proceeds with no time limit | Same page, READ |
| Goods exports | 50 % of proceeds converted to birr, 50 % retained | EY page above, 2024-08-15, READ; later changes NOT VERIFIED |
| Franco valuta (import without bank forex) | Directive FVD/01/2026, in force 2026-05-29. Covers licensed investors in economic zones, diaspora and foreign investors, foreign-owned manufacturers and others; goods include raw materials, spare parts and machinery. Samples up to USD 4,000 FOB | https://www.2merkato.com/news/banking-and-finance/8909-national-bank-of-ethiopia-introduces-new-franco-valuta-import-directive, 2026-05-30, READ |

What this means (INFERENCE):

- Prototype and pilot orders under USD 50,000 can be paid by advance transfer. A 30/70 split by T/T should therefore be workable, if the bank agrees that both parts belong to one import transaction.
- A foreign-currency account, and design services or software sold abroad, would ease component purchases and engineering payments.
- Paying a Chinese firm for **engineering services (NRE)** is a service import, not a goods import. The documents, the withholding tax on payments to non-residents and the advance limit were not researched: NOT VERIFIED.
- A locally owned company outside an economic zone is not clearly eligible for franco valuta. A lawyer must confirm this.
- Actual availability and delay of forex at a given bank are NOT VERIFIED; older guides describe waits of months.

## 4. Working with Chinese companies

### 4.1 Engagement models

No published source comparing these models for a controller was read. The assessment is INFERENCE from the product facts and the sources in 4.2 to 4.5.

| Model | Who owns the design | Good for | Main risk | View |
|---|---|---|---|---|
| Full ODM | Usually the factory, unless the contract says otherwise | Fast launch | Same product sold to others; no control of firmware or lifecycle | Not recommended for head unit or I/O |
| Joint development (JDM) | By contract only | Filling a specific gap, e.g. housing or backplane | Unclear ownership of new work | Use for bounded packages with assigned IP |
| Build to print (EMS) | Us | Boards we designed | We carry design errors and test coverage | **Preferred** |
| PCB and assembly web service | Us | EVT prototypes | Little process control; complete files uploaded | Use for prototypes only |
| Adapting OEM hardware | The factory | Non-core items: power supply, enclosure, HMI | Change without notice, end of life | Use for non-core items |

### 4.2 IP protection

Source for the first five points: Harris Sliwoski, https://harris-sliwoski.com/chinalawblog/a-guide-to-china-nnn-agreements/, 2024-04-07, modified 2026-12-12, READ. It is a law firm that sells this service.

- An NNN agreement covers non-disclosure, non-use and non-circumvention.
- Use Chinese law, a controlling Chinese text, and a forum that can reach the defendant's assets. A related page from the same firm names a Chinese court or CIETAC arbitration (https://harris-sliwoski.com/chinalawblog/china-nnn-%e2%89%a0-foreign-nda.html, EXTRACT).
- Name the registered Chinese legal entity and address, find out whether it is the factory or a trading company, and have the official company chop applied. Include a defensible agreed damages amount.
- **Sign before disclosing anything important**, and keep a record of what was sent and when.
- An NNN does not settle tooling ownership, trademarks or ownership of new technology. Those need a tooling or manufacturing agreement, a trademark filing and a development agreement.
- China is described as first-to-file for trademarks, so file before a factory sees the brand (https://dev.to/china-sourcing-agents/nnn-agreements-ip-protection-when-manufacturing-in-china-356c, EXTRACT; a sourcing blog, not confirmed at the trademark office). Fees and classes: NOT VERIFIED.

Technical measures (INFERENCE; these cost little and do not depend on a court):

- Give the factory a **board-test image only**. Production firmware, signing keys, serial numbers and licences are applied in Ethiopia.
- Keep the signing key in a hardware token or signing service, with two-person release and an offline backup.
- Lock debug access and enable read-out protection in the Ethiopian provisioning step, after final test.
- Split the files: board house gets Gerber, BOM, placement and test instructions; moulder gets housing data; nobody outside gets the whole system.
- Reconcile boards ordered, delivered, scrapped and serialised. Overproduced boards are then dead without provisioning.

### 4.3 Published supplier capability

Only one supplier's claims were read in this round. They are marketing statements, not audit results.

| Supplier | Published claim | Not stated |
|---|---|---|
| NextPCB, https://www.nextpcb.com/blog/low-volume-pcb-assembly-services-china, June 2025, updated Sept 2025, READ | Minimum "as low as 1 piece"; simple assembly "24–48 hours", complex "within 5–20 working days"; AOI, X-ray, ICT; "UL, IATF 16949, RoHS, and ISO 13485" plus ISO 9001 adherence; turnkey parts sourcing | IPC-A-610 class, conformal coating, box build, consigned parts, NDA or IP handling |

JLCPCB's fee table was captured in earlier project research and is not repeated. No industrial-control ODM was identified or assessed; any shortlist is NOT VERIFIED.

### 4.4 Commercial terms

- NRE ranges from zero for simple boards to "several thousand dollars" where custom test fixtures are needed; ask exactly what it covers (https://dev.to/china-sourcing-agents/pcb-assembly-in-china-buyers-guide-2hgb, EXTRACT).
- Typical NRE content: stencil, first-article validation, fixtures (https://www.pcbcart.com/article/content/nre-fees-hmlv-pcba-cost-breakdown and https://www.bestpcbs.com/blog/2026/06/nre-cost-in-manufacturing-what-buyers-should-know-before-production/, EXTRACT).
- A 30 % deposit with 70 % before shipment is often quoted in the trade, but **no source confirmed it**: NOT VERIFIED.
- Minimum quantities are not a barrier for boards. Housing tooling cost and minimums were not researched: NOT VERIFIED.

Proposed position for RFQs (INFERENCE):

1. NRE paid in stages: files accepted, first article approved, pilot lot accepted.
2. Balance released only after a pre-shipment test report against our test specification.
3. Tooling, fixtures and stencils paid by us are our property, marked, and returned or scrapped on written order.
4. No substitution of any part without written approval; purchasing records kept by lot.

RFQ and quality package (INFERENCE): Gerber or ODB++, fabrication notes, BOM with approved makers and alternates, placement file, assembly drawing, programming and test procedure, golden sample, workmanship to IPC-A-610 Class 2 with Class 3 called out where needed, first-article report, AOI record, X-ray for hidden joints, sampling level, ESD and moisture-sensitive packing, lot and date-code traceability, and volumes of 10, 50 and 300 sets. The standard texts of IPC-A-610 and the AQL tables were not read.

### 4.5 Export controls

- US rules: Ethiopia is in Country Group B of the Export Administration Regulations. No Ethiopia row appears in Group D or E (15 CFR Part 740 Supplement 1, https://www.law.cornell.edu/cfr/text/15/appendix-Supplement_No_1_to_part_740, accessed 2026-12-15, READ).
- The same page says the State Department's arms-embargo list controls for Group D:5. That list (22 CFR 126.1) was not read, so **D:5 status is NOT VERIFIED**. A compliance adviser must check it.
- China itself is in Groups D:1, D:3, D:4 and D:5 (same page, READ). Parts with an export classification above EAR99 could be restricted on the way *into* China. Record the classification of every US-origin IC, especially processors, secure elements and encryption parts.
- Chinese export licensing for industrial controllers: not researched, NOT VERIFIED. Ask the factory for a written statement with the HS code.

## 5. Split of work

INFERENCE from sections 2, 4 and 6. This is the input for the responsibility matrix.

| Step | China | Ethiopia | Reason |
|---|---|---|---|
| Architecture, schematics, firmware | Review only | **Owner** | IP |
| PCB fabrication, parts sourcing, SMT | **Do** | Approve BOM and changes | No local plant; component duty 20 % |
| AOI, X-ray, power-up and board test | **Do**, with our fixture and test image | Witness remotely, audit | Faults are cheapest to repair there |
| Housing tooling and moulding | **Do** | Own drawings and tool | No confirmed local toolmaker |
| Incoming inspection | - | **Do** | Independent of the factory |
| Final assembly, labels | - | **Do** | Low equipment need |
| Firmware signing, provisioning, serial register | Never | **Do** | Overproduction and cloning control |
| Functional test, calibration, burn-in | Sample only | **Do** | Our liability; traceability |
| Control cabinet building and test | Enclosure, if cheaper | **Do** | Customisation and service |
| EMC and safety type tests | **Accredited laboratory** outside Ethiopia | Witness | No local laboratory confirmed |
| Repair and returns | Boards beyond local repair | **Do** | Return freight and re-import tax |

Goods returned to China for repair raise temporary-export and re-import questions: NOT VERIFIED, ask the broker.

## 6. What exists in Ethiopia

| Capability | What was found | Status |
|---|---|---|
| Bare PCB fabrication | **No plant found** in any search | Absence of evidence, not proof |
| SMT assembly | One Addis Ababa firm publishes "SMT Assembly, THT Soldering, Enclosure Integration, Final Testing". It names no equipment, capacity, certification or batch size (https://www.addistechgroup.com/, n.d.) | READ; capability NOT VERIFIED |
| PCB design support | A US-headquartered firm describes an Addis Ababa engineering hub (https://www.addispcb.com/about) | EXTRACT |
| Phone assembly | Transsion/Tecno plants in Addis Ababa; described as final assembly and packing lines. No mention of SMT (https://www.thereporterethiopia.com/1057/) | EXTRACT |
| ICT Park | CEO: "more than 80 local and international companies"; claims about 50 % import substitution in electronics. No company or product named (https://www.ena.et/web/eng/w/eng_8730198, 2026-04-27) | READ; claim not independent |
| State electronics plants | High Tech Engineering, once a TV assembler, moved under the defence group (https://www.thereporterethiopia.com/44343/) | EXTRACT; no SMT evidence |
| Panel builders | Several firms advertise panel or control-board assembly, e.g. https://www.2merkato.com/directory/20051-ehda-international-trading-plc, https://www.2merkato.com/directory/19890-limay-electric, https://www.2merkato.com/directory/41357-green-hope-energy-works-plc. No IEC 61439 evidence for any | EXTRACT, directory self-descriptions |
| Injection moulding | Plastics firms exist; no confirmed custom moulder with toolmaking | NOT VERIFIED |
| Electrical calibration | Ethiopian Airlines MRO laboratory: accredited to ISO/IEC 17025:2017 for DC/AC voltage and current, resistance, capacitance, temperature, humidity, pressure, torque. Accreditation body not named; "on-site upon customer's request" (https://corporate.ethiopianairlines.com/mro/calibration-services, n.d.) | READ; outside customers and price NOT VERIFIED |
| National metrology institute | Runs an electrical calibration laboratory (https://www.bipm.org/documents/d/guest/nesredin-nezir-hassen_emi_-ethiopia) and joined a regional multimeter comparison (https://www.bipm.org/documents/d/guest/afrimets-em-s2). Service list and fees not found | EXTRACT |
| EMC laboratory | No accredited one found. SGS Ethiopia's site lists EMC and electrical safety tests but not where they are done (https://sgs.com/en-et/services/testing) | EXTRACT; NOT VERIFIED |
| Wages | No technician figure found. Marker: entry pay for degree holders in government ETB 11,500 a month from Sept 2025 (https://allafrica.com/stories/202508190029.html). No national minimum wage | EXTRACT |

Conclusion (INFERENCE): final assembly, wiring, provisioning, functional test and cabinet building are realistic in Ethiopia. SMT, bare boards, injection tooling and EMC testing should be planned in China or elsewhere. Calibration reference instruments can probably be kept traceable locally, which would avoid sending them abroad.

## 7. Logistics

| Item | Figure | Source and status |
|---|---|---|
| Air freight, Guangzhou to Addis Ababa | USD 4.50 to 6.80/kg, USD 80 minimum, 3 to 7 days (Q4 2025). **Excludes** origin and destination charges, fuel surcharge and customs clearance | https://www.dtfulogistics.com/news/air-shipping-from-china-ethiopia/, 2025-10-28, READ; forwarder marketing page |
| Air freight, Shenzhen / Shanghai to Addis Ababa | USD 4.80 to 7.20/kg, 4 to 8 days / USD 4.80 to 7.00/kg, 3 to 7 days; same minimum and exclusions | Same page, READ |
| Air freight, later | USD 9.71 to 10.35/kg for 1,000 kg and above, 4 to 6 days (Oct to Nov 2026) | Forwarder pages incl. https://goodhopefreight.com/ethiopia/2026-freight.html, EXTRACT; exact page for each figure not confirmed |
| Sea, China to Djibouti | 19 to 30 days port to port; add 2 to 5 days inland | https://www.dtfulogistics.com/news/shipping-time-from-china-to-ethiopia/, 2025-12-04, and https://www.dtfulogistics.com/news/sea-shipping-from-china-ethiopia/, 2025-09-22, EXTRACT |
| Sea, door to Modjo | 35 to 50 days in another forwarder's estimate | https://goodhopefreight.com/ethiopia.html, EXTRACT |
| Ethiopian Airlines China network | 20 freighters, 11 cargo destinations in China; some routes 5 to 7 flights a week | https://www.chinadaily.com.cn/a/202607/02/WS6a45d0bca310986e2b463249.html, 2026-07-02, EXTRACT; Guangzhou/Shenzhen frequency not found |
| FOB rule | Importers of listed goods, including containers and project goods, must buy FOB; penalties without a waiver | https://addisfortune.news/ministry-ends-age-old-logistics-monopoly-partially/, 2025-07-13, and related items, EXTRACT; text of directive not read |
| Courier clearance and value thresholds | Not found | NOT VERIFIED; ask the courier's Addis Ababa office |
| Coin cells | FAA chart: a package holding only button cells *installed in equipment, including circuit boards,* needs no lithium mark or air waybill statement. Loose cells are a different case | https://www.faa.gov/hazmat/safecargo/icao-lithium-battery-summary-chart, EXTRACT; check the 2026 IATA edition |

What this means (INFERENCE):

- A pilot lot of boards weighs tens of kilograms, so air freight is the sensible default. Take USD 10/kg as the planning figure and USD 5/kg as the optimistic one until a forwarder quotes.
- Ship boards with the RTC cell soldered or fitted in its holder, or choose a supercapacitor or buy the cell separately. Never put loose coin cells in the board carton.
- Use FCA or FOB a named Chinese airport through our own forwarder. EXW leaves export clearance with us, and DDP hides the tax treatment.
- Keep heavy cabinet steel out of the China lane where a local sheet-metal shop can hold tolerance.

## 8. Workshop, ESD and test equipment

### 8.1 ESD protected area

| Item | Limit found | Source and status |
|---|---|---|
| Wrist strap system | below 3.5 x 10^7 ohm (35 megohm) | ANSI/ESD S20.20-2021 as quoted at https://gotopac.com/art-esd-iso-standards-s20-20, EXTRACT |
| Work surface | up to 1.0 x 10^9 ohm | https://esda.org/assets/News/Update-to-ANSI-ESD-S2020-2014-FINAL.pdf, 2014 edition, EXTRACT |
| Isolated conductors in the area | not above 35 V | Same ESDA document, EXTRACT |
| Footwear and flooring | each below 1 x 10^9 ohm; whole person-to-ground system below 35 megohm | https://www.electronicdesign.com/home/article/21200418/audits-essential-to-successful-esd-control-programs, EXTRACT; older than the 2021 edition |
| Checks | Static survey, work surface and floor quarterly; ioniser twice a year; compliance list yearly | Same article, EXTRACT |

These come from the US standard ANSI/ESD S20.20. **The text of IEC 61340-5-1 was not read**; buy it and take limits from it. Humidity needs were not found, and Addis Ababa has a dry season, so log relative humidity from the first day (INFERENCE).

Minimum set-up (INFERENCE): marked area of one room, two benches with dissipative mats and common-point ground, measured earth, wrist straps with a daily tester, heel straps or shoes if a conductive floor is laid, coats, shielding bags, dissipative trays, surface-resistance meter, field meter, hygrometer, and an ioniser only where insulators cannot be removed. Assembled boards stay in shielding bags outside the area.

### 8.2 Equipment

INFERENCE. **No prices were obtained: every price is NOT VERIFIED** and needs three quotations. Test instruments paid 30 % duty in the 2019 tariff, so the landed cost is roughly 1.45 to 1.48 times CIF even after VAT credit.

| Use | Equipment | Need |
|---|---|---|
| Final assembly | Torque drivers, label printer, barcode scanner, microscope or magnifier | Essential |
| Rework | Temperature-controlled iron, hot air, fume extraction | Essential |
| Bench | Two adjustable 24 V supplies with current limit, electronic load, 4-channel oscilloscope, 6.5-digit multimeter as reference | Essential |
| Analogue calibration | 4 to 20 mA and 0 to 10 V source and measure calibrator with traceable certificate | Essential |
| Functional test | Own fixture per module type: I/O loads, loop-back, communications partner, pass/fail record by serial number | Essential; two sets (China and Ethiopia) |
| Provisioning | Isolated PC, hardware security token, programmers, backed-up serial register | Essential |
| Burn-in | Ventilated heat cabinet with 24 V and logging | Recommended |
| Cabinets | Crimp tools with pull tester, ferrule press, insulation-resistance, earth-continuity and dielectric-withstand testers, RCD tester | Essential for mains cabinets |
| Pre-compliance | Near-field probes, simple spectrum analyser, surge/EFT hire | Later |

Calibration: ask the Ethiopian Airlines laboratory (section 6) first for the reference multimeter and the calibrator. Its scope covers voltage, current and resistance. Outside customers, uncertainty and price must be confirmed.

## 9. What outside professionals must confirm

**Customs broker or Customs Commission**

1. Current duty for 8537.10, 8538.10, 8538.90, 9032.89, 3926.90, 8536.xx, 8544.xx, 9030.xx and 9031.80 under the tariff now in force.
2. A written classification for the head unit, I/O modules, bare board assemblies, housings shipped with boards, and the complete cabinet.
3. Whether goods that pay the 10 % surtax also pay the 3 % social levy. Ask to see a recent declaration for similar goods.
4. Excise, if any, and all customs service fees.
5. Courier limits, sample treatment, temporary import of test fixtures, and returns for repair.
6. Whether any cabinet part needs an ECAE certificate.

**Bank**

1. Use of the USD 50,000 advance limit for split payments and repeat orders.
2. Total charges within the 4 % cap, processing time and present forex availability.
3. Procedure and limit for paying engineering services, tooling and NRE abroad.
4. Conditions for a foreign-currency account and an international card.

**Lawyer or tax adviser**

1. Eligibility for incentives as a small manufacturer under Regulation 586/2026 and its directives; relief for raw materials and test equipment.
2. Tax on sales from a special economic zone into Ethiopia.
3. Franco valuta eligibility for a locally owned company.
4. Withholding tax on payments to non-resident engineers, and credit of the 3 % import advance.
5. AfCFTA origin rule for heading 85.37 and COMESA status.
6. Chinese lawyer: NNN, tooling and development agreements, trademark filing.
7. Export-control check of the US-origin parts list and 22 CFR 126.1.

## 10. Open questions

| No. | Question | Why it matters | Suggested owner |
|---|---|---|---|
| 1 | Current tariff and classification | Moves import cost by about 30 points of CIF | Supply Chain |
| 2 | Surtax and levy together? | 3 points of CIF | Finance |
| 3 | Three written quotes for 10, 50 and 300 sets | No factory price exists yet | Supply Chain |
| 4 | Housing: standard DIN-rail case or own tool? | Tool cost unknown | Mechanical |
| 5 | Test equipment quotations | Workshop budget is empty | Test |
| 6 | Real capability of the local SMT firm | Could serve repair and prototypes; needs a visit | Hardware |
| 7 | Accredited EMC laboratory: China, UAE, Kenya or elsewhere | Needed before type testing | Compliance |
| 8 | Courier and forwarder quotes for 5, 20 and 100 kg, door to door | Published rates exclude surcharges and clearance | Supply Chain |
| 9 | Technician pay | Labour cost has no source | Finance |
| 10 | Factory audit method and who performs it | Not researched | Quality |

## 11. Limits of this note

- Duty figures come from one complete but dated document.
- Many facts rest on search extracts, as labelled. PwC pages could not be opened.
- Freight, supplier and NNN sources are commercial and have an interest in what they say.
- Chinese-language sources were not searched.
