# Standards, regulations, electrical safety and certification path for an own-brand fountain controller and control cabinet (status: 15 December 2026)

Reading notes for the report writer:
- "LEGAL" = binding law or a standard made binding by law/wiring rules in that market. "CUSTOM" = normal industry practice, not a legal duty. "INTERPRETATION" = my reading; needs a compliance consultant to confirm.
- Three primary texts were read directly (not via summaries): IEC 60364-7-702:2010 (iTeh preview, clauses 702.1 to 702.55.104), IEC 61131-2:2003 (as Indian Standard IS 14254-2:2006, public copy) and the consolidated Machinery Regulation (EU) 2023/1230 (version dated 27.07.2026). Everything else comes from official summaries, lab/consultancy pages or search-result summaries, and is marked where the attribution is weaker.
- EUR-Lex could not be fetched in this session (empty responses). EU-law facts therefore rest on legislation.gov.uk copies of EU acts, the Commission's own summary pages, and one mirror of the CRA annex.
- Public price data for test labs is thin. Almost no accredited lab publishes a tariff. Cost figures below are the few that could be found, with source and date; everything else is flagged as an estimate.

---

## 1. Product standards and EU directives for the controller itself (IEC 61131-2, IEC 61010-2-201, LVD, EMC, RoHS/REACH/WEEE, RED + EN 18031, Machinery Regulation, UKCA)

### Takeaway
A 24 VDC-only controller with no radio sits below the Low Voltage Directive voltage band, so in the EU it is CE-marked mainly under the EMC Directive and RoHS by self-declaration (Module A); fitting Wi-Fi/Bluetooth moves the whole product under the Radio Equipment Directive, which brings in safety "with no voltage limit" and the EN 18031 cybersecurity standards (mandatory since 1 August 2025). The product standard to design to is IEC/EN 61131-2 for EMC, climate, vibration and I/O behaviour, plus IEC/EN/UL 61010-1 + 61010-2-201 for safety; the controller should be explicitly declared "not a safety component" to stay out of the Machinery Regulation's safety-component regime.

### Cited Findings

**Low Voltage Directive (LVD) scope**
- LEGAL: The LVD covers electrical equipment rated 50 to 1,000 V AC or 75 to 1,500 V DC; for products rated below 50 V AC / 75 V DC "the Low Voltage Directive generally does not apply" (German industry association ZVEI position paper, 2018) — [ZVEI](https://www.zvei.org/fileadmin/user_upload/Presse_und_Medien/Publikationen/2018/Maerz/Treatment_of_Electromechanical_Elementary_Relays/Treatment_of_Electromechanical_Elementary_Relays.pdf)
- CUSTOM: Omron's conformity tables list some 24 VDC models with EMC "applicable" and the Low-voltage Directive "Not Applicable" — [Omron](https://www.ia.omron.com/support/models/en/control.html)
- Caveat: PLC makers apply the LVD (via EN 61131-2 / EN 61010-2-201) to any module that carries 50 to 1,000 V AC or 75 to 1,500 V DC, e.g. relay outputs switching mains — [Mitsubishi manual via ManualsLib](https://manualslib.com/manual/2830781/Mitsubishi-Electric-A1s66ada.html?page=8)

**IEC 61131-2 (programmable controllers, equipment requirements and tests)** — values below are read from the 2003 edition (public copy as IS 14254-2:2006). The current IEC edition is Ed. 4.0 of 2017 and EN 61131-2:2007 is still listed as current in one catalogue; values must be re-checked against the edition the lab will use — [IS 14254-2:2006 / IEC 61131-2:2003](https://law.resource.org/pub/in/bis/S05/is.14254.2.2006.pdf); [IEC 61131-2 Ed. 4.0 preview](https://www.vde-verlag.de/iec-normen/preview-pdf/info_iec61131-2{ed4.0}b.pdf); [BS EN 61131-2:2007 listing](https://infostore.saiglobal.com/en-us/Standards/BS-EN-61131-2-2007-959208/)
- Service conditions: open equipment must work from 5 °C to 55 °C (enclosed equipment 5 to 40 °C); relative humidity 10 % to 95 % non-condensing; altitude "up to 2000 m"; pollution degree 2 unless the maker states otherwise — [IEC 61131-2:2003 cl. 4.1](https://law.resource.org/pub/in/bis/S05/is.14254.2.2006.pdf)
- Mechanical: sinusoidal vibration with 1.75 mm (continuous) / 3.5 mm (occasional) amplitude in the low band and 0.5 g (continuous) / 1.0 g (occasional) up to 150 Hz, on 3 axes; shock 15 g, 11 ms half-sine, 3 axes (the frequency break-points are illegible in the scan) — [IEC 61131-2:2003 cl. 4.2](https://law.resource.org/pub/in/bis/S05/is.14254.2.2006.pdf)
- EMC zones: PLCs "are designed for Zone B (which encompasses Zone A) unless otherwise indicated"; Zone B = dedicated power distribution, secondary surge protection, moderate industrial interference; Zone C = factory mains with primary surge protection and severe coupling. The standard's figure shows outdoor devices as needing protection networks to reduce outdoor severity to Zone B levels — [IEC 61131-2:2003 cl. 8.3](https://law.resource.org/pub/in/bis/S05/is.14254.2.2006.pdf)
- Emission limits (CISPR 11 Class A, Group 1): radiated 40 dB(µV/m) quasi-peak at 10 m for 30 to 230 MHz and 47 dB(µV/m) for 230 to 1,000 MHz; conducted on AC power port 79 dB(µV) quasi-peak / 66 average for 0.15 to 0.5 MHz and 73 / 60 for 0.5 to 30 MHz. No conducted limit below 150 kHz because the PLC system "is not connected to the public mains" — [IEC 61131-2:2003 Table 27](https://law.resource.org/pub/in/bis/S05/is.14254.2.2006.pdf)
- Immunity, enclosure port (Zones A-B): ESD ±4 kV contact, ±8 kV air (criterion B); radiated RF field 10 V/m, 80 % AM at 1 kHz, 80 to 1,000 MHz (criterion A). ESD is applied to operator- and service-accessible parts including communication ports with connectors in place, not to I/O or power terminals — [IEC 61131-2:2003 Table 30](https://law.resource.org/pub/in/bis/S05/is.14254.2.2006.pdf)
- Immunity, conducted, Zone B (fast transient burst IEC 61000-4-4 / surge IEC 61000-4-5 / conducted RF IEC 61000-4-6): shielded communication lines 1 kV / 1 kV common mode / 3 V; unshielded analogue or DC I/O 1 kV / 0.5 kV CM + 0.5 kV DM / 3 V; AC I/O 2 kV / 2 kV CM + 1 kV DM / 3 V; AC power 2 kV / 2 kV CM + 1 kV DM / 3 V; DC power 2 kV / 1 kV CM + 0.5 kV DM / 3 V. Footnotes waive some tests for short cables (the 2003 text names 3 m, 10 m and 30 m thresholds) — [IEC 61131-2:2003 Table 31](https://law.resource.org/pub/in/bis/S05/is.14254.2.2006.pdf)
- Performance criteria: A = keeps operating as intended during the test; B = degradation allowed during the test but "no change of operating mode" and no irreversible data loss, normal operation afterwards; C = loss of function allowed but no destruction — [IEC 61131-2:2003 Table 29](https://law.resource.org/pub/in/bis/S05/is.14254.2.2006.pdf)
- Digital input types: Type 1 senses mechanical contacts (relays, push-buttons); Type 2 and Type 3 sense solid-state devices such as 2-wire proximity switches; Type 3 has lower power than Type 2 and allows higher channel density — [IEC 61131-2:2003 cl. 3.12 to 3.14](https://law.resource.org/pub/in/bis/S05/is.14254.2.2006.pdf)
- Clearances (2003 edition, overvoltage category II, pollution degree 2): basic insulation 0.2 mm up to 50 V (60 V for DC products), 0.5 mm at 150 V, 1.5 mm at 300 V; double/reinforced 0.2 mm, 1.5 mm, 3.0 mm respectively — [IEC 61131-2:2003 Tables 47 and 48](https://law.resource.org/pub/in/bis/S05/is.14254.2.2006.pdf)
- CUSTOM: PLC makers state that the controller "is an open-type device" that must be installed in a conductive control panel, and test EMC with the PLC mounted in such a panel — [Mitsubishi iQ-R manual](https://manualslib.com/manual/1301233/Mitsubishi-Electric-Melsec-Iq-R-Series.html?page=175)

**IEC/EN/UL 61010-1 and 61010-2-201 (safety of control equipment)**
- IEC 61010-2-201 "specifies safety requirements and related verification tests for any product performing the function of control equipment and/or their associated peripherals"; it is used together with IEC 61010-1; EMC is excluded and left to IEC 61326 or IEC 61131-2 — [IECEE](https://www.iecee.org/certification/iec-standards/iec-61010-2-2012013)
- It takes over the electrical-safety requirements previously in IEC 61131-2, and CENELEC published EN 61010-2-201 as the harmonised version for PLCs in the EU — [UL Solutions](https://WWW.UL.COM/insights/programmable-logic-controllers-and-iecen-61010-2-201)
- Editions: Ed. 3.0 was published in 2024; a Slovak notice says the 2019 EN IEC 61010-2-201 is to be withdrawn in 2027 — [Slovak standards office](https://normy.normoff.gov.sk/norma/139918/nahlad); UL 61010-2-201:2026 was published 6 February 2026 — [ANSI webstore](https://webstore.ansi.org/standards/ul/ul610102012026)

**EMC Directive 2014/30/EU**
- LEGAL: Conformity route is Module A (internal production control): the manufacturer compiles technical documentation including a general description, design and manufacturing drawings, circuit schemes and test reports, and writes an EU declaration of conformity for each apparatus model — [EMC Directive Annex II](https://www.legislation.gov.uk/eudr/2014/30/annex/II/adopted/data.html)
- LEGAL: Technical documentation and the declaration must be kept for 10 years after the apparatus is placed on the market — [EMC Directive Art. 7](https://www.legislation.gov.uk/eudr/2014/30/chapter/2)
- CUSTOM: For industrial equipment the generic standards EN 61000-6-2 (immunity) and EN 61000-6-4 (emission) are the usual pair — [Eurofins](https://www.eurofins.com/electrical-and-electronics/services/testing/electromagnetic-compatibility-emc/emc-standards/)

**RoHS**
- LEGAL: RoHS applies to electrical and electronic equipment in the Annex I categories; it excludes "large-scale stationary industrial tools", "large-scale fixed installations" and equipment specifically designed to be installed as part of excluded equipment — [RoHS Directive Art. 2](https://www.legislation.gov.uk/eudr/2011/65/article/2)

**Radio Equipment Directive (RED) 2014/53/EU, if Wi-Fi/Bluetooth is fitted**
- LEGAL: Art. 3(1)(a) requires health and safety protection including the LVD safety objectives "but with no voltage limit applying"; Art. 3(1)(b) requires EMC as in Directive 2014/30/EU; Art. 3(2) requires efficient spectrum use; Art. 3(3)(d), (e), (f) cover network protection, personal data/privacy and fraud protection — [RED Art. 3](https://www.legislation.gov.uk/eudr/2014/53/article/3)
- LEGAL: Delegated Regulation (EU) 2022/30 activating Art. 3(3)(d)(e)(f) originally applied from 1 August 2024 and was postponed to 1 August 2025 — [UK government factsheet on Regulation 2022/30](https://www.gov.uk/government/publications/radio-equipment-regulations-2017/regulation-eu-202230-factsheet)
- EN 18031-1, -2 and -3:2024 are cited in the Official Journal by Implementing Decision (EU) 2025/138 "with restrictions"; one restriction concerns clauses 6.2.5.1 and 6.2.5.2, which let a user not set or use any password — [Implementing Decision 2025/138](https://eur-lex.europa.eu/eli/dec_impl/2025/138/oj/eng); [SGS](https://www.sgs.com/en-es/news/2025/02/safeguards-02625-eu-harmonizes-en-18031-standards)
- "You may need a Notified Body depending on how you apply the standards" — [BSI](https://www.bsigroup.com/en-US/products-and-services/assessment-and-certification/product-testing-certification/radio-equipment-directive-cybersecurity-testing-for-radio-products/)
- A pre-certified radio module does not certify the product: "the integrator becomes the manufacturer of the final product and is therefore responsible for demonstrating compliance of the final product with the essential requirements" — [Microchip RED guidance](https://www.microchip.com/red)
- A common cause of non-compliance is assuming module certification carries over; the host product is still subject to radiated spurious emission testing — [TÜV SÜD](https://tuvsud.com/en/knowledge-hub/articles/wireless-module-integration-understanding-global-regulatory-requirements)
- ETSI EG 203 367 treats the non-radio device plus module as "combined equipment"; typical evidence is a delta EMC test to EN 301 489-x with the module installed plus spot checks to EN 300 328 — [VDE customer information](https://vde.com/resource/blob/2257746/305090fb24a3738e51dbe4a523c4be35/red-kundeninformation-en-data.pdf)

**Machinery Regulation (EU) 2023/1230** (read from the consolidated text of 27.07.2026)
- LEGAL: It applies from 20 January 2027 (date set by corrigendum) — [Machinery Regulation, Art. 54, consolidated](https://www.ibf-solutions.com/fileadmin/dateidownloads/machinery-regulation-2023-1230-consolidated-version.pdf); [BAuA](https://www.baua.de/EN/Topics/Work-design/Machine-and-operational-safety/Machinery/Machinery-Directive-Revision). The European Parliament's file shows 14.1.2027, which predates the corrigendum — [EP Legislative Observatory](https://oeil.europarl.europa.eu/oeil/en/document-summary?id=1749182)
- LEGAL: "Machinery" is an assembly fitted with a drive system other than human or animal effort, of linked parts "at least one of which moves", joined for a specific application; it also covers assemblies of machinery "arranged and controlled so that they function as an integral whole" — [Machinery Regulation Art. 3(1)](https://www.ibf-solutions.com/fileadmin/dateidownloads/machinery-regulation-2023-1230-consolidated-version.pdf)
- LEGAL: Excluded from the Regulation, insofar as they fall under the LVD or RED: "low-voltage switchgear and control gear" and electric motors — [Machinery Regulation Art. 2(2)(p)](https://www.ibf-solutions.com/fileadmin/dateidownloads/machinery-regulation-2023-1230-consolidated-version.pdf)
- LEGAL: A "safety component" is a physical or digital component, including software, "designed or intended to fulfil a safety function" and placed on the market independently. The indicative list (Annex II) includes "Logic units to ensure safety functions" and "Emergency stop devices"; logic units for safety functions are also listed in Annex I among categories with special conformity procedures — [Machinery Regulation Art. 3(3), Annex I, Annex II](https://www.ibf-solutions.com/fileadmin/dateidownloads/machinery-regulation-2023-1230-consolidated-version.pdf)
- LEGAL: New requirement 1.1.9 "Protection against corruption": connecting another device or a remote device must not lead to a hazardous situation, and safety-critical software and data must be protected against accidental or intentional corruption, with evidence of interventions collected — [Machinery Regulation Annex III 1.1.9](https://www.ibf-solutions.com/fileadmin/dateidownloads/machinery-regulation-2023-1230-consolidated-version.pdf)
- Industry bodies asked for the cybersecurity provisions to be postponed to align with the CRA date of 11 December 2027; no adoption of that request was found — [CECIMO joint position, January 2026](https://www.cecimo.eu/wp-content/uploads/2026/01/Joint-industry-Position-on-cybersecurity-provisions-in-the-Machinery-Regulation-1.pdf)
- The 2026 AI omnibus (Council approval 29 June 2026) exempts the Machinery Regulation from direct applicability of the AI Act; high-risk AI embedded in products applies from 2 August 2028 — [Intertek, 10 Sep 2026](https://www.intertek.com/blog/2026/09-10-what-eu-ai-act-omnibus-means-for-machinery-manufacturers/)

**UKCA**
- The UK government announced indefinite recognition of CE marking beyond December 2024 for most goods placed on the Great Britain market, covering 18 regulations including EMC and radio equipment — [UK government press release](https://www.gov.uk/government/news/uk-government-announces-extension-of-ce-mark-recognition-for-businesses); [Eurofins](https://www.eurofins.com/electrical-and-electronics/news/uk-government-announces-indefinite-extension-of-ce-marking-recognition-for-18-categories-of-goods/)

### Inferences
- INTERPRETATION: The cleanest EU position for the base controller is "24 VDC, supplied only from a SELV/PELV source, no radio": EMC Directive + RoHS, self-declared. This must be written into the ratings and the manual, because any relay output rated for mains, or any internal voltage above 75 V DC, pulls the product into the LVD.
- INTERPRETATION: Even where the LVD does not legally apply, a safety test report to IEC 61010-1 + 61010-2-201 under the CB Scheme is worth having from the start, because (a) the RED applies safety with no voltage limit if a radio variant is ever sold, (b) Gulf and Saudi schemes are built around IECEE CB reports (section 5), and (c) UL uses the same standard family for North America (section 3).
- INTERPRETATION: A radio "commissioning" feature is expensive in compliance terms: it triggers RED (radio, EMC to EN 301 489, safety, RF exposure) plus EN 18031, and the password restriction in the OJ citation means a product that allows operation with no password cannot rely on self-declaration for that point. A lower-risk design is a controller with no radio and commissioning over Ethernet/USB, with any Wi-Fi provided by a separate, already-compliant access point.
- INTERPRETATION: Fountain I/O lines run tens to hundreds of metres outdoors, which is outside the Zone B assumption of IEC 61131-2 (short-cable waivers will not apply, and real surges exceed 0.5 to 1 kV). The standard's own figure expects external protection networks for outdoor devices, so surge protective devices at the cabinet boundary are part of the design, not an option.
- INTERPRETATION: The 2,000 m altitude limit matters for Ethiopia: Addis Ababa is above 2,000 m (altitude not sourced in this session), so clearances and cooling should be rated with an altitude correction (IEC 60664-1 method) and the datasheet should state the rated altitude.
- INTERPRETATION: Whether a complete fountain is "machinery" is not settled by any source found. Pumps are machinery in their own right, and a fountain with pumps and moving nozzles plausibly meets the "integral whole" wording, which would make the fountain builder (not the controller maker) the machinery manufacturer. The controller maker should state in writing that the controller is not a safety component and must not be relied on for safety functions; otherwise it risks being treated as a "logic unit to ensure safety functions".

### Gaps
- IEC 61131-2:2017 (Ed. 4) values were not read; the 2003 table shows 3 V conducted RF immunity, and later editions are believed to be stricter and to extend radiated immunity above 1 GHz. Buy the current edition before fixing the test plan.
- 24 VDC supply tolerance, ripple and interruption (PS1/PS2) values and the Type 1/2/3 input voltage/current limit tables could not be extracted legibly from the scan.
- REACH (substances of very high concern, Article 33 duty, SCIP database) and WEEE (producer registration per member state) were not researched; no source read.
- Whether the General Product Safety Regulation (EU) 2023/988 has any role for a professional-only product was not researched.
- No authoritative source was found on whether decorative or interactive fountains are treated as machinery under 2006/42/EC or 2023/1230.
- The harmonised-standard list under the LVD/EMC/RED in the Official Journal was not checked directly for current edition dates.

---

## 2. EU Cyber Resilience Act (Regulation 2024/2847) and IEC 62443

### Takeaway
In the final text of the CRA, industrial controllers and PLCs are not listed as "important" products, so a fountain controller is a default-category product that the manufacturer can self-assess (Module A); the obligations still apply in full from 11 December 2027, and vulnerability/incident reporting has applied since 11 September 2026. No CRA harmonised standard is yet cited in the Official Journal; the IEC 62443-4-1/-4-2 based industrial standards are expected only around 2027 to 2028.

### Cited Findings
- Dates: entry into force 10 December 2024; notified-body chapter applies 11 June 2026; reporting obligations (Art. 14) apply 11 September 2026; full application 11 December 2027; existing EU type-examination certificates stay valid until 11 June 2028 — [European Commission CRA summary](https://digital-strategy.ec.europa.eu/en/policies/cra-summary)
- Products already on the market before 11 December 2027 are covered only if substantially modified after that date, but the reporting obligations apply to them regardless — [European Commission CRA summary](https://digital-strategy.ec.europa.eu/en/policies/cra-summary)
- Final Annex III (important products), Class I: identity/privileged access management, browsers, password managers, anti-malware, VPN products, network management systems, SIEM, boot managers, PKI software, physical and virtual network interfaces, operating systems, routers/modems/switches, microprocessors, microcontrollers, ASICs and FPGAs "with security-related functionalities", smart-home assistants and security products, connected toys, health wearables. Class II: hypervisors and container runtimes, firewalls and intrusion detection/prevention, tamper-resistant microprocessors and microcontrollers. No item mentions industrial automation, PLCs or industrial IoT — [Springlex copy of OJ L 2024/2847 Annex III](https://www.springlex.eu/en/packages/cra/cra-regulation/annex-3/)
- The 2022 Commission proposal did list "Industrial Automation & Control Systems (IACS) ... such as programmable logic controllers (PLC)" in Class I and IACS for essential entities in Class II; this was the draft, not the adopted law — [2022 proposal Annex III](https://www.european-cyber-resilience-act.com/Cyber_Resilience_Act_Annex_3.html)
- CONFLICT: An exida article of 16 April 2026 says many PLCs are "more plausibly" Important Type I or II; it does not quote Annex III wording and conflicts with the adopted annex above — [exida](https://www.exida.com/Blog/why-plcs-are-not-hardware-security-boxes-under-the-eu-cra)
- Conformity routes: default products may use self-assessment (Module A); Class I may self-assess only if harmonised standards, common specifications or a certification scheme are applied, otherwise a notified body is needed; Class II and critical products need third-party assessment — [European Commission CRA summary](https://digital-strategy.ec.europa.eu/en/policies/cra-summary)
- Technical descriptions of the Annex III/IV categories are in Implementing Regulation (EU) 2025/2392 — [Implementing Regulation 2025/2392](https://eur-lex.europa.eu/eli/reg_impl/2025/2392/oj/eng)
- Manufacturer duties: cybersecurity risk assessment across design, production and maintenance; due diligence on third-party components; technical documentation; EU declaration of conformity and CE marking; user information per Annex II; the manufacturer sets the support period and its end date (month and year) must be "clearly and understandably specified at the time of purchase"; vulnerability handling for the whole support period — [European Commission CRA summary](https://digital-strategy.ec.europa.eu/en/policies/cra-summary)
- Reporting: actively exploited vulnerabilities and severe incidents go to the national CSIRT and ENISA via the single reporting platform: early warning within 24 hours, notification within 72 hours, final report within 14 days of a fix being available (vulnerabilities) or one month (incidents) — [European Commission CRA summary](https://digital-strategy.ec.europa.eu/en/policies/cra-summary)
- Small-company relief: micro and small enterprises may not be fined for missing the 24-hour deadline; notified bodies must take company size into account for fees — [European Commission CRA summary](https://digital-strategy.ec.europa.eu/en/policies/cra-summary)
- Support period and retention (secondary sources, not read in the OJ text): security updates for at least five years from placing on the market or the expected lifetime if shorter, free of charge; updates and technical documentation available for at least ten years or the support period if longer; a machine-readable software bill of materials (SBOM) kept current, with SPDX and CycloneDX as de-facto formats — search-result summaries of [Pinsent Masons](https://www.pinsentmasons.com/en-gb/out-law/analysis/cyber-resilience-act-major-shift-eu-cybersecurity-compliance), [BCLP](https://www.bclplaw.com/print/v2/content/1564509/the-cyber-resilience-act-is-rewriting-the-rules-of-digital-products-safety.pdf) and [Finite State](https://finitestate.io/blog/cra-requirements-eu-market-access); primary text at [EUR-Lex](https://eur-lex.europa.eu/eli/reg/2024/2847/2024-11-20/eng)
- Standards status: horizontal standards EN 40000-1-1 and EN 40000-1-2 were reported ratified on 2 November 2026 and published 18 November 2026 but not yet cited for presumption of conformity; the Commission extended 2026 delivery deadlines by two months; no CRA harmonised standard is cited in the OJ yet — [cyberresilienceact.eu news (independent guide; page could not be re-fetched, taken from search summary)](https://www.cyberresilienceact.eu/news/commission-extends-cra-standardisation-deadlines-10-november-2026.html)
- CENELEC TC 65X WG3 is adapting EN IEC 62443 into CRA harmonised standards, using Security-Level-based acceptance criteria; EN IEC 62443-4-1 is being amended — [CEN-CENELEC webinar, 9 Sep 2025](https://www.cencenelec.eu/news-events/events/2025/2025-09-09-en-iec-62443-to-cra)
- An older exida timeline expected harmonised EN IEC 62443-4-1 around Q4 2026/Q1 2027 and 62443-4-2 around Q4 2027/Q1 2028 (predates the deadline extensions) — [exida CRA timeline](https://www.exida.com/images/blog/CRA_Timeline_%28Rev_III%29.pdf)

### Inferences
- INTERPRETATION: Classification as "default" depends on the product's core function. If the controller is marketed with router, VPN, firewall or network-management functions, it could fall into Class I or II. Keep those functions out of the product description, or accept a notified-body route.
- INTERPRETATION: For a first EU launch after 11 December 2027 the controller needs, at minimum: no default or shared passwords, a signed and authenticated firmware update mechanism, an SBOM generated at build time, a published vulnerability contact and disclosure policy, a declared support-period end date on the product page, security event logging, and the ability to reset to a secure default. These are design-phase decisions (boot chain, key storage, update partitioning) that are hard to retrofit.
- INTERPRETATION: IEC 62443-4-1 (secure development process) and 62443-4-2 (component requirements, Security Level 1 or 2) are the practical yardstick to design against now, since the CRA industrial standards will be derived from them and contractors in the Gulf already ask for 62443 in specifications (the latter is my expectation, not sourced).
- INTERPRETATION: The CRA applies to EU sales only. For Africa and Gulf first markets it is not a legal entry condition, but building to it avoids a redesign before the EU launch.

### Gaps
- Penalty ceilings (believed to be up to EUR 15 million or 2.5 % of worldwide turnover for breaches of the essential requirements), the exact Article 13(8) wording, and the Annex I wording on SBOM ("top-level dependencies") could not be verified against the OJ text in this session.
- Whether Delegated Regulation 2022/30 (RED cybersecurity) will be repealed when the CRA applies in full was not confirmed.
- Whether the independent cyberresilienceact.eu report of standards ratification in November 2026 is accurate was not cross-checked with CEN-CENELEC.

---

## 3. North America: UL 61010-2-201 / CSA, UL 508A, NEC Article 680 Part V, FCC Part 15

### Takeaway
In the USA the controller is certified as a programmable controller under UL 61010-1 + UL 61010-2-201 (category NRAQ), the cabinet is built and labelled under UL 508A by an enrolled panel shop, and the fountain installation follows NEC Article 680 Parts I and V, where anything in the water must either be GFCI-protected or be listed for the "low voltage contact limit" (15 V AC rms, 30 V continuous DC) and fed from a listed isolating supply. Industrial controllers used only in an industrial plant are exempt from FCC Part 15 technical limits, but a fountain plant room in a public or commercial site may not qualify.

### Cited Findings
- UL moved the programmable controller category NRAQ from UL 508 to UL 61010-1 + UL 61010-2-201; new PLC submittals have had to use the new standards since 1 April 2016 — [UL transition notice](https://www.ul.com/resources/industrial-control-equipment-transition-iec-standards); [Intertek standards update](https://intertek.com/standards-updates/transition-of-programmable-controller-from-ul-508)
- UL says the main differences from UL 508 are the IEC-based clearance and creepage concept and expanded testing of internal component faults — [UL Solutions](https://WWW.UL.COM/insights/programmable-logic-controllers-and-iecen-61010-2-201)
- UL 508A panel shop programme: enrolled manufacturers apply the UL Mark at their own factory; new entrants complete mandatory training and keep qualified staff — [UL Industrial Control Panel Shop Program](https://www.ul.com/services/industrial-control-panels-and-panel-shop-program). Intertek and TÜV SÜD run equivalent programmes (Intertek without written exams; TÜV SÜD with an initial qualifying audit) — [Intertek](https://intertek.com/industrial-equipment/panel-builder/); [TÜV SÜD](https://www.tuvsud.com/en-us/industries/manufacturing/panel-shop)
- A UL-certified panel covers only the panel, not the loads or equipment it controls — [UL](https://www.ul.com/resources/does-ul-certified-industrial-control-panel-certification-cover-equipment-it-controls)
- UL 508A third edition (2018, effective 1 July 2020): scope raised to 1,000 V AC or DC; Part II added three specific-use panel types, including panels for "permanently installed electrical equipment for aquatic playgrounds", for commercial water park rides and wave pools, and for commercial swimming pools and spas; secondary circuits at 24 VDC maximum from a source of 100 VA maximum count as control circuits for short-circuit rating purposes (Supplement SB); low-voltage limited-energy circuits may have up to 60 V DC open-circuit — [UL 508A Summary of Requirements, 17 Aug 2018](https://www.ul.com/sites/default/files/2020-06/UL508A-Summary-of-Requirements-3rd-Edition_August%2017_2018_Rev1.pdf)
- NEC scope: permanently installed fountains must comply with Parts I and V of Article 680; fountains sharing water with a pool also fall under Part II; splash pads are addressed in 680.50 (2023 edition) including equipotential bonding — [EC&M](https://www.ecmweb.com/national-electrical-code/article/20904918/nec-rules-for-pools-tubs-fountains-and-spas-part-5); [Leviton Captain Code 2023](https://captaincode2023.leviton.com/node/362)
- NEC 680.51(A): submersible fountain equipment must be GFCI-protected unless it is listed for the low voltage contact limit or less and supplied by a source complying with 680.23(A)(2) (a listed pool transformer / power supply) — [EC&M](https://www.ecmweb.com/national-electrical-code/article/20904918/nec-rules-for-pools-tubs-fountains-and-spas-part-5)
- NEC low voltage contact limit: 15 V rms sinusoidal AC; 21.2 V peak non-sinusoidal AC; 30 V continuous DC; 12.4 V peak for DC interrupted at 10 to 200 Hz — [Mike Holt, Swimming Pools and Spas (2017 NEC)](https://www.mikeholt.com/files/PDF/Swimming_Pools_Spas_2017NEC.pdf)
- NEC 680.51(B) (older-edition wording via secondary sources): fountain luminaires not over 150 V between conductors; submersible pumps and other submersible equipment not over 300 V — [IAEI Magazine](https://iaeimagazine.org/2013/septemberoctober-2013/fountains-and-reflection-pools/)
- NEC 680.51(C), (D) and 680.53: luminaire lens below normal water level unless listed for above-water use; submersible equipment protected against overheating by a low-water cut-off or other approved means; all metal piping of the fountain bonded to the equipment grounding conductor of the supplying branch circuit — [EC&M](https://www.ecmweb.com/national-electrical-code/article/20904918/nec-rules-for-pools-tubs-fountains-and-spas-part-5)
- FCC: under 47 CFR 15.103(b) a digital device "used exclusively as an electronic control or power system utilized by a public utility or in an industrial plant" is exempt from the Part 15 technical standards, but remains subject to the general non-interference conditions — [eCFR 47 CFR 15.103](https://www.ecfr.gov/current/title-47/chapter-I/subchapter-A/part-15/subpart-B/section-15.103)
- NEMA warns that digital controllers "installed in office buildings and the like, are, in general, not exempt" — [NEMA](https://www.nema.org/docs/default-source/technical-document-library/fcc-regulations-applicable-to-nema-products-.pdf)
- Since 2017 the FCC's former Verification and Declaration of Conformity procedures are merged into the Supplier's Declaration of Conformity (SDoC) — [Federal Register, 2 Nov 2017](https://www.federalregister.gov/documents/2017/11/02/2017-23217/authorization-of-radiofrequency-equipment)

### Inferences
- INTERPRETATION: A fountain plant room in a park, mall or hotel is not clearly an "industrial plant", so plan on FCC Part 15 Subpart B Class A compliance via SDoC rather than relying on the exemption. The same radiated/conducted emission scan used for CE (CISPR 11/32 Class A) can usually be reported for FCC at small extra cost if the lab is asked up front (my expectation, not sourced).
- INTERPRETATION: The NEC "interrupted DC" figure (12.4 V peak at 10 to 200 Hz) is a design trap for PWM-dimmed 24 V LED lights and PWM-driven valves: a 24 V output chopped at 10 to 200 Hz exceeds the contact limit. PWM frequency and output filtering for in-water loads need a deliberate decision and a consultant's reading for the US market.
- INTERPRETATION: For the US, in-water lights and valves must themselves be listed for the application and fed from a listed isolating supply; the controller maker should specify (not make) these and name the supply type in the manual.
- INTERPRETATION: The US is a later market and needs a separate project: a UL/NRTL file for the controller, a UL 508A-enrolled panel shop (own or subcontracted), and UL-listed/recognised parts throughout. Choosing UL-recognised PCB laminate, terminal blocks and power supplies now avoids a redesign.

### Gaps
- Current-edition (2023 or 2026) text of NEC 680.50 to 680.59 was not read; section details come from trade summaries of earlier editions.
- No source found on how UL 61010-2-201 treats "open type" equipment and the required enclosure, or on Class 2 / limited-energy supply requirements for the controller input.
- No public figures found for UL listing cost or lead time for a small PLC, or for UL 508A panel shop enrolment fees.
- CSA C22.2 No. 61010-2-201 and Canadian Electrical Code Section 68 were not researched.

---

## 4. Control cabinet: IEC/EN 61439-1/-2, IEC 60204-1, IP ratings, short-circuit rating

### Takeaway
The mains-fed cabinet is a new product in its own right: in the EU the builder CE-marks it under the LVD, EMC Directive and RoHS, normally by applying EN 61439-1/-2 (or EN 60204-1 when it is the electrical equipment of a machine), and the builder carries the design-verification duty for anything not covered by the enclosure/system supplier's verified design. CE marks on the components inside do not cover the assembly.

### Cited Findings
- Roles in IEC 61439: the "original manufacturer" carries out the original design and its verification; the "assembly manufacturer" (panel builder) takes responsibility for the completed assembly and may be a different organisation — [Schneider Electric blog](https://blog.se.com/infrastructure-and-grid/power-management-metering-monitoring-power-quality/2013/03/29/iec-61439-more-than-just-an-upgrade-a-whole-new-approach/)
- If the assembly manufacturer changes the tested configuration, "he is deemed to be the Original Manufacturer in respect of these changes and has to carry out the design verification"; routine verification must be done on each completed assembly by the assembly manufacturer — [ABB guide to IEC 61439](https://library.e.abb.com/public/32f98df19e5849e1b6b5d6172e00be73/2CPC000313B0201.pdf)
- All products in the assembly must have certificates of conformity and technical documentation; a builder who departs from a validated configuration takes on the certification/declaration — [Legrand white paper](https://assets.legrand.com/webf/be/Whitepapers/WhitePaper_Construction_Certification_Assemblies_ENG.pdf)
- CUSTOM (industry guide): a control panel normally falls under LVD 2014/35/EU, EMC 2014/30/EU and RoHS 2011/65/EU, using the EN 61439 series (or EN 60204-1 for machine panels) and EN 61000-6-2 / -6-4; "the CE marks on components do not cover the assembly"; the builder keeps a technical file (standards applied, calculations, design verifications, EMC installation rules, test reports), signs one declaration of conformity and only then affixes CE — [Industrial Shields guide](https://www.industrialshields.com/blog/prototype-to-plant-34/ce-marking-control-panel-712)
- Published EU declarations for enclosure systems cite EN 61439-1, EN 61439-3 and EN IEC 63000 (RoHS documentation standard) — [Hager declaration](https://assets.hager.com/step-content/P/HA_82735564/Document/std.lang.all/CE%2025_3432_10_25%20Quadro%20EVO%20EN61439.pdf)
- Low-voltage switchgear and controlgear within the LVD are excluded from the Machinery Regulation — [Machinery Regulation Art. 2(2)(p)](https://www.ibf-solutions.com/fileadmin/dateidownloads/machinery-regulation-2023-1230-consolidated-version.pdf)
- For equipment rooms next to pools, IEC 60364-7-702 requires all equipment in the room to be at least IPX5 "or such protection shall be provided by an enclosure" where the room is reached by a hatch or door from the pool deck — [IEC 60364-7-702:2010 cl. 702.55.101.3](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)

### Inferences
- INTERPRETATION: The company will be the IEC 61439 "assembly manufacturer" for every cabinet it sells, and the "original manufacturer" for its own layout. The low-effort route is to build inside one enclosure maker's verified system (enclosure, busbar/distribution kit, temperature-rise tables) and stay within that maker's published limits, so that design verification is by comparison/calculation and only routine verification (wiring check, protective-circuit continuity, dielectric test, function test) is done per cabinet.
- INTERPRETATION: Each cabinet needs a rating plate with at least: manufacturer name, type/serial, standard, rated voltage and current, short-circuit rating, IP code; and a declared short-circuit withstand that is coordinated with the upstream protective device (specific 61439 marking list not read in this session).
- INTERPRETATION: Variable-frequency drives dominate cabinet EMC. The EMC case for the cabinet rests on following each drive maker's installation rules (filter, shielded motor cable, 360-degree shield clamps, segregation from signal wiring) and recording that in the technical file; a full cabinet EMC test is customary only for series products.
- INTERPRETATION: Fountain plant rooms are humid, chlorinated and often below ground: IP54 or better, corrosion-resistant enclosure, anti-condensation heater and drain are practical requirements (not sourced).

### Gaps
- IEC 61439-1/-2 clause content (the list of design verifications, marking, rated diversity factor, short-circuit exemption thresholds) was not read from the standard.
- IEC 60204-1 requirements (supply disconnecting device, 24 V control circuit rules, e-stop categories) were not researched.
- IEC 60529 was not researched beyond the IP codes quoted in IEC 60364-7-702.
- No source found on whether fountain cabinets are customarily declared to EN 61439-2 or EN 60204-1.

---

## 5. Fountain electrical installation rules the controller design must support (IEC 60364-7-702 and national adoptions, IEC 60598-2-18, emergency stop)

### Takeaway
IEC 60364-7-702 splits fountains into two cases: a fountain not meant to be occupied may use SELV, a 30 mA RCD or single-load electrical separation in the water; a fountain basin "intended to be occupied by persons" (interactive and dry-deck fountains) is treated as a swimming pool, where only SELV up to 12 V AC or 30 V DC is allowed in zones 0 and 1, with the source outside those zones. PELV is not permitted, so 24 VDC valves and lights in the water are acceptable only on an unearthed SELV supply, and 24 V AC is not acceptable in an occupied fountain.

### Cited Findings (all from the 2010 edition unless stated)
- Scope includes "basins of fountains and their surrounding zones"; the standard notes that in these areas "the effect of an electric shock is increased by a reduction in body resistance and contact of the body with earth potential" — [IEC 60364-7-702:2010 cl. 702.1](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- "For basins of fountains which are intended to be occupied by persons, the specifications and requirements for zone 0 and zone 1 for swimming pools apply" — [cl. 702.30.101](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- Zone 0 = interior of basins and "the interior of waterjets or waterfalls, and the space below them". Zone 1 = from zone 0 out to a vertical plane 2 m from the basin rim, up to 2.5 m above the floor. Zone 2 = a further 1.5 m; "There is no zone 2 for fountains" — [cl. 702.30.102 to .104](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- Swimming pools (and therefore occupied fountains), zones 0 and 1: "only protection by SELV at a nominal voltage not exceeding 12 V a.c. or 30 V d.c. is permitted", and "the source of supply shall be installed external to zones 0 and 1" — [cl. 702.410.3.101.1](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- Fountains (not occupied), zones 0 and 1: only (a) SELV with the source outside zones 0 and 1, or (b) automatic disconnection with an RCD of rated residual current not exceeding 30 mA, or (c) electrical separation with one separation source per item of equipment, installed outside zones 0 and 1 — [cl. 702.410.3.101.2](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- "PELV is not permitted." — [cl. 702.414.4](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- Even on SELV, "whatever the nominal voltage", basic protection is required: enclosures of at least IP2X/IPXXB or insulation withstanding 500 V AC for 1 minute — [cl. 702.414.4.5](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- Obstacles, placing out of reach, non-conducting location, earth-free bonding and separation feeding more than one item are not allowed as protective measures — [cl. 702.410.3.5 and .6](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- Bonding: all extraneous-conductive-parts in zones 0, 1 and 2 (metal pipes, building and basin metalwork, reinforcement of concrete basins and non-insulating floors) must be bonded to the protective conductors of equipment in those zones — [cl. 702.415.2](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- Minimum IP: zone 0 IPX8 (IPX5 and IPX8 if water jets are used for cleaning); zone 1 IPX4 (IPX5 with cleaning jets) — [Table 702.1](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- Fountain wiring: only cables of type 66 of IEC 60245 or equivalent, with suitability for permanent contact with water declared by the cable maker; conduit of impact class X5XX; for unoccupied fountains, cables to zone 0 equipment routed as far outside the basin rim as possible and by the shortest route, with mechanical protection in zones 0 and 1 — [cl. 702.522.8.103](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- Junction boxes: none in zone 0; in zone 1 only for SELV circuits — [cl. 702.522.8.104](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- Switchgear and controlgear: none in zone 0; in zone 1 only if SELV-supplied with the source outside zones 0 and 1 — [cl. 702.53](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- Fountain equipment: "Electrical equipment in zones 0 and 1 shall be inaccessible, e.g. by use of mesh glass or by grids which can be removed only by tools"; pumps must comply with IEC 60335-2-41 — [cl. 702.55.103](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- Pool pumps in an adjacent room reached by a hatch or door on the deck: SELV, or electrical separation, or RCD 30 mA with bonding; non-conductive or bonded metal piping; hatch opened only by key or tool; equipment IPX5 or enclosed; the room is then "considered to be outside zones 1 and 2" — [cl. 702.55.101.3](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- Underwater luminaires "shall comply with IEC 60598-2-18" — [cl. 702.55.102](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- IEC 60598-2-18 (current edition 2022) covers fixed luminaires for use in or in contact with water, e.g. pool basins, fountains and garden pools; it does not cover luminaires behind a glass panel or portable ones — [IEC webstore](https://webstore.iec.ch/publication/68000)
- National adoption, UK: BS 7671 Section 702 applies to basins of swimming pools, fountains and paddling pools; fountains have no zone 2; pool supplies are limited to SELV not exceeding 12 V AC rms "or 30 V ripple-free DC" with the source outside the zones — [NAPIT in Professional Electrician](https://professional-electrician.com/?p=34993)
- Hong Kong's inspection checklist requires each underwater light in zone 0 to be SELV not exceeding 12 V AC rms or 30 V ripple-free DC — [EMSD checklist](https://www.emsd.gov.hk/filemanager/en/content_444/Adtnl_Chcklst_Inspctn_Tstg_Elctrcl_Instltn_Swmng_Pl_Fntn.pdf)
- A new edition is in draft at CENELEC (prHD 60364-7-702:2025); one summary says it is useful for water playgrounds, paddling pools and splash parks — [iTeh listing of prHD 60364-7-702:2025](https://standards.iteh.ai/catalog/standards/clc/7c7d1787-d933-4b01-8c8e-a88e0b718962/prhd-60364-7-702-2025)
- Emergency stop: ISO 13850's scope excludes machines where an emergency stop would not reduce the risk; it works alongside ISO 12100, ISO 13849-1 and IEC 60204-1 — [ISO 13850:2015](https://iso.org/standard/59970.html); [ANSI blog](https://blog.ansi.org/ansi/iso-13850-safety-of-machinery-emergency-stop/?amp=1)
- Machinery Regulation: the emergency stop function must be "available and operational at all times, regardless of the operating mode" and is "a backup to other safeguarding measures and not a substitute for them" — [Machinery Regulation Annex III 1.2.4.3](https://www.ibf-solutions.com/fileadmin/dateidownloads/machinery-regulation-2023-1230-consolidated-version.pdf)

### Inferences
- INTERPRETATION (most important design consequence): the wet-side 24 VDC supply for valves and lights must be SELV: from a safety-isolating source, with no connection to protective earth or to any earthed (PELV) circuit, and with the source in the plant room outside zones 0 and 1. Typical industrial practice of bonding 0 V to earth, or sharing one 24 V supply between the controller, cabinet devices and in-water loads, would turn the wet-side circuit into PELV, which Section 702 forbids. The controller's outputs for in-water loads therefore need galvanic isolation from the controller's own (possibly earthed) logic supply, from Ethernet shields and from DMX/RS-485 grounds, and that isolation must be rated as the safety barrier (double/reinforced), not just functional.
- INTERPRETATION: For interactive and dry-deck fountains the pool rule applies, so mains-voltage pumps or lights cannot sit in the occupied basin area on an RCD alone; pumps go in a dry plant room or chamber that meets the 702.55.101.3 conditions. 24 VDC is inside the 30 V DC limit; 24 V AC solenoids are not (12 V AC limit).
- INTERPRETATION: National rules that say "ripple-free DC" raise a question for PWM-dimmed RGB lights and PWM valve drivers: a chopped 24 V output is not ripple-free. The cautious reading is that the wiring leaving the cabinet for in-water loads should carry steady DC (PWM done inside the luminaire, with data over DMX), or that the PWM question be put to a consultant per market.
- INTERPRETATION: DMX512/RS-485 lines that run to in-water fixtures are also circuits in zone 0 and must be within the SELV system (isolated, unearthed, within voltage limits); an earthed DMX shield carried into the basin would breach the "no earth connection" logic of SELV.
- INTERPRETATION: The controller cannot make an installation comply, but its documentation should state the supply type required for each terminal group, the maximum output voltage under single fault, and example wiring for "occupied" and "non-occupied" fountains. The 30 mA RCD, bonding and zone layout remain the installer's legal responsibility under the local wiring rules.
- INTERPRETATION: No source says fountain controllers normally carry a safety-rated (SIL/PL) function. Common protective functions (wind-speed reduction, low-water pump protection, emergency stop removing pump and valve power) are normally hardwired or treated as operational functions; if an e-stop is fitted it should act through a contactor/safety relay independent of the controller, with all outputs default-off on stop, power loss, watchdog trip or communication loss.

### Gaps
- IEC 60364-4-41 clause 414 (definition and source requirements for SELV, including the rule that SELV circuits have no earth connection) and IEC 61558-2-6 (safety isolating transformers) were not read; the SELV statements above rest on Section 702's wording plus general knowledge.
- DIN VDE 0100-702 and NF C 15-100 national deviations were not researched; Annex B of IEC 60364-7-702 lists country notes but was outside the preview.
- The content of prHD 60364-7-702:2025 (what changes for splash parks) could not be read; publication date unknown.
- No standard or guidance specific to interactive/dry-deck fountains (for example a European water-play equipment standard) was found.
- No manufacturer installation manual (for example OASE) was read.
- ISO 13849-1 and IEC 62061 applicability to fountains: no source found.

---

## 6. Africa and Middle East market access

### Takeaway
None of the first markets simply accepts CE marking on its own; each runs its own conformity scheme at the border, but all of them accept or prefer IEC-based test reports (ideally IECEE CB reports from an ISO/IEC 17025 lab), so a CB report for the controller is the single most reusable asset. Industrial control equipment is often outside the published regulated-product lists (Gulf G-Mark List 2, Ethiopia, South Africa VC 8055), but customs practice varies and scope must be confirmed per HS code before shipping.

### Cited Findings

**Gulf (GSO G-Mark)**
- LEGAL: The Gulf Technical Regulation for Low Voltage Electrical Equipment and Appliances (BD-142004-01) has been enforced since 1 July 2016; in-scope List 2 products need a GSO Notified Body certificate and the G-mark — [Intertek](https://intertek.com/blog/2018/12-07-gmark)
- List 1 is for manufacturer self-declaration; List 2 needs notified-body testing, technical file review and a type certificate — [Bureau Veritas G-marking guideline](https://cdn3-verigates-ppd.bureauveritas.com/sites/verigates/files/2019-01/G-marking%20Guideline%20%28LVE%29.pdf)
- Products named for certification are household types: air conditioners, fans, refrigerators, washing machines, kitchen machines, ovens, heaters, water heaters, irons, plugs, socket outlets, adapters, extension cords, battery chargers — [TÜV Rheinland](https://www.tuv.com/market-access-services/en/certification-filter/gulf-technical-regulation-on-low-voltage-equipment-(-g-mark-).html)
- Stated exclusions cover radiology/medical equipment, explosive-atmosphere equipment, lift parts, electricity meters, electric fence controllers and specialised ship/aircraft/railway equipment; industrial equipment is not in the exclusion list — [TÜV Rheinland product sheet](https://tuv.com/content-media-files/master-content/services/products/1012-tuv-rheinland-approvals-for-the-middle-east/tuv-rheinland-productsheet-mas-gmark-2017-en.pdf)
- Regulated products carry the GSO Conformity Tracking Symbol (G-mark plus QR code) — [QIMA](https://qima.com/handbook/gmark-lve-handbook)

**Saudi Arabia (SASO / SABER)**
- LEGAL: SABER works in two steps: a Product Certificate of Conformity, then a Shipment Certificate of Conformity per consignment — [TÜV SÜD](https://www.tuvsud.com/en-in/services/product-certification/global-market-access/saudi-arabia)
- SASO issues a national "IECEE Recognition Certificate" based on an IECEE CB test certificate and report, for electrical products in its regulated list; it is valid one year and renewed annually — [UL Solutions](https://www.ul.com/news/saudi-arabia-saso-iecee-recognition-certificate-update); [SASO](https://www.saso.gov.sa/en/about/sectors/certificates/iec/pages/default.aspx)

**UAE (MOIAT ECAS / EQM)**
- LEGAL: Regulated products must be registered under ECAS; MOIAT issues a registration certificate once conformity to the relevant standards is shown; certificates are valid one year — [SGS](https://www.sgs.com/en-om/news/2024/06/pca-2024-q2-navigating-uae-product-conformity-understanding-ecas-and-eqm-certification)
- Accepted evidence is an IEC CB report for low-voltage equipment (ISO 17025 reports for non-electrical products) — [SGS UAE datasheet](https://www.sgs.com/-/media/sgscorp/documents/corporate/brochures/sgs-uae-moiat-data-sheet-en-22.cdn.en.pdf)
- UAE also runs a separate RoHS scheme under MOIAT — [TÜV Rheinland](https://tuv.com/ae-ar/market-access-services/market-access-knowledge/uae-moiat-rohs-restriction-of-hazardous-substances-16408)

**Ethiopia**
- LEGAL: The Ethiopian Conformity Assessment Enterprise (ECAE) pre-export programme started 15 February 2022. Listed electrical products: solar systems and components (including charge controllers under HS 8537.1010/8537.2010 and inverters), conductors/cables (HS 8544.42, 8544.49), circuit breakers not exceeding 1,000 V and above 50 A, household refrigerators, washing machines, induction motors (HS 8501.x), electric vehicles, vehicle batteries, generators, distribution transformers, insulating oils — [Bureau Veritas Ethiopia (ECAE) datasheet, Oct 2024](https://cdn3-verigates.bureauveritas.com/sites/verigates/files/2024-10/ETHIOPIA%20%28ECAE%29%20Datasheet%20Rev.%200.2_0.pdf)
- Requirement: compliance with mandatory Ethiopian Standards, or international standards where no mandatory Ethiopian standard exists; test reports from an ISO 17025 accredited lab; fees 0.75 % of FOB value (Route A), 0.60 % (Route B, registered exporter), 0.40 % (Route C, licensed manufacturer), minimum USD 265 and maximum USD 2,700 per shipment, testing extra — [Bureau Veritas Ethiopia (ECAE) datasheet, Oct 2024](https://cdn3-verigates.bureauveritas.com/sites/verigates/files/2024-10/ETHIOPIA%20%28ECAE%29%20Datasheet%20Rev.%200.2_0.pdf)
- A Ministry of Trade and Regional Integration notice dated 12 December 2025 says pre-export verification applies to 13 imported items lacking local test capacity and 17 other products are verified on arrival by ECAE, under Proclamations 1263/2021 and 1343/2024 (item lists not retrieved; the site's certificate had expired) — [MoTRI announcement](https://motri.gov.et/en/announcement/the-ministry-of-trade-and-regional-integration-hereby-informs-the-public-that-in-accordance-with-the-powers-vested-in-it-under-proclamation-no-1263-2021-and-no-1343-2024-it-continues-to-regulate-the-quality-of-imported-goods-)
- TÜV Rheinland announced on 3 December 2025 that it is authorised to issue Certificates of Conformity for Ethiopia — [TÜV Rheinland](https://www.tuv.com/press/en/press-releases/tuev-rheinland-signed-contract-with-ehiopian-ecae.html)

**Kenya**
- LEGAL: KEBS runs Pre-Export Verification of Conformity; the current manual is Version 15 (2026) — [KEBS PVoC Manual v15](https://kebs.org/wp-content/uploads/2026/03/PVoC-Manual-Version-15.pdf)
- Exemptions exist for raw materials, machinery and spare parts imported by registered local manufacturers for their own use, subject to conditions such as OEM proof and warranty — [KEBS SOP for exempted goods](https://kebs.org/wp-content/uploads/2023/09/SOP_FOR_HANDLING_PVOC_EXEMPTED_GOODS.pdf); [DHL Kenya advisory](https://www.dhl.com/discover/en-ke/logistics-advice/import-export-advice/importing-into-kenya--when-kebs-certification-is-required)
- In July 2025 the government said it planned to ease the exemption framework for industrial machinery and spares — [The Star, 10 Jul 2025](https://www.the-star.co.ke/business/2025-07-10-state-reveal-plans-to-shake-up-of-kebs-import-rules-to-lower-manufacturing-costs)

**Nigeria**
- LEGAL: SONCAP requires a Product Certificate (needed for Form M) and a SONCAP Certificate (needed for customs clearance) for SON-regulated goods — [Standards Organisation of Nigeria](https://son.gov.ng/?p=1000)
- Fees (2022 schedule): Product Certificate USD 500 (unregistered), USD 1,000 (registered), USD 2,000 (licensed); SONCAP Certificate USD 350 — [SON approved fees, Aug 2022](https://son.gov.ng/wp-content/uploads/2022/08/SONCAP-Approved-Fees-Aug-2022.pdf)
- Manufacturers importing machinery to make SON-regulated products apply for an import permit equivalent to the Product Certificate — [Standards Organisation of Nigeria](https://son.gov.ng/?p=1000)

**South Africa**
- LEGAL: The NRCS issues Letters of Authority (LoA) for products within compulsory specifications; VC 8055 covers mains-powered apparatus up to 500 V AC or DC intended for ordinary persons in household, light-industrial and office settings — [Safehouse SA](https://safehousesa.co.za/loa-requirements-south-africa/)
- A consultancy reading (not an NRCS position): VC 8055 "does not apply to apparatus designed and sold for industrial purposes and intended for use by instructed and skilled individuals", yet importers are often advised to apply for LoAs for out-of-scope goods to avoid stoppages — [Safehouse SA](https://safehousesa.co.za/misinterpretation-the-reason-for-out-of-scope-stoppages/)
- An LoA is valid three years, with a two-year extension (2010 gazette) — [South African Government Gazette notice](https://www.gov.za/sites/default/files/gcis_document/201409/337631077.pdf)

**CB Scheme**
- The IECEE CB Scheme is a system of mutual acceptance of safety test reports and certificates, giving access to over 50 countries; IEC 61010-1 sits in its "MEAS" category — [Eurofins](https://www.eurofins.com/en/consumer-product-testing/electrical-electronics/certification/iecee-cb-scheme/); [Kiwa](https://www.kiwa.com/en/gb/services/testing/electrical-safety-testing/)

### Inferences
- INTERPRETATION: A DIN-rail fountain controller and a custom control cabinet do not appear in the Gulf List 2 household categories or in Ethiopia's ECAE list, so they are probably not subject to mandatory product certification there; but individual components inside the cabinet are (in Ethiopia: cables, circuit breakers above 50 A, motors). Cabinets shipped to Ethiopia should use listed components that already carry IEC test reports, and the HS code used for the cabinet (8537) should be checked because "charge controller" is listed under 8537.10/8537.20 for solar use.
- INTERPRETATION: In practice Gulf projects are governed as much by the consultant's specification and the local utility/civil-defence approvals (for example DEWA or ADDC in the UAE, SEC in Saudi Arabia) as by product marks; these were not researched. A CE declaration plus IEC/CB test reports is the normal evidence package requested (customary, not sourced).
- INTERPRETATION: For Saudi Arabia, register the product in SABER by HS code first; the system states whether a technical regulation applies. If none applies, a self-declaration route is usually available (not sourced; confirm with a SABER-accredited body).
- INTERPRETATION: Local assembly of cabinets in the destination country turns the cross-border problem into importing listed components, which is often simpler than importing a finished assembly.

### Gaps
- The authentic scope article and List 2 of GSO BD-142004-01 could not be read (official PDF returned 403). Whether "industrial control equipment" is formally out of scope or simply unlisted is unconfirmed.
- UAE: whether control panels/PLCs fall in the ECAS low-voltage regulated list was not found.
- Saudi Arabia: no source found on which SASO technical regulation (if any) covers PLCs and control panels, or on SASO IECEE recognition for IEC 61010 products.
- Egypt (GOEIC registration, Decree 43/2016, Egyptian Standards) could not be researched: the search returned nothing relevant.
- Kenya PVoC Manual v15 could not be opened (certificate error), so current routes, fees and the regulated-goods list are unverified.
- Nigeria: no authoritative current list showing whether industrial controllers are SON-regulated; a possible import prohibition list from 1 April 2026 was mentioned by a single unverified source.
- Other East African markets (Tanzania, Uganda, Rwanda) were not researched.

---

## 7. The certification process in practice: tests, labs, costs, lead times, technical file, EU responsible person

### Takeaway
For a 24 VDC controller without radio, the EU path is self-declaration backed by an accredited-lab EMC report (and, advisably, a CB safety report); realistic third-party spend is a few thousand to low tens of thousands of USD/EUR depending on lab country and on whether a radio is added, with the lab work itself taking days and the whole cycle weeks. A non-EU manufacturer must have an EU-established economic operator (importer, authorised representative or fulfilment provider) named on the product or its documents.

### Cited Findings

**Test list (from the product standard)**
- EMC type tests in IEC 61131-2: radiated emission (enclosure), conducted emission (AC power port), ESD (IEC 61000-4-2), radiated RF immunity (61000-4-3), fast transient burst (61000-4-4), surge (61000-4-5), conducted RF (61000-4-6), power-frequency magnetic field (61000-4-8, only if sensitive parts), voltage dips and interruptions on power ports; "All EMC tests are type tests" and must be run in the installation described in the manufacturer's guideline; a decision not to run a test must be justified in the report — [IEC 61131-2:2003 cl. 8 and 9](https://law.resource.org/pub/in/bis/S05/is.14254.2.2006.pdf)

**Lead times**
- Emission testing 1 to 2 days, immunity testing 1 to 4 days, report 3 to 10 days "if everything goes perfectly"; lab booking lead times range "from same day bookings, to several weeks or months" — [EMC FastPass](https://emcfastpass.com/?p=7100)
- A German notified lab quotes about 3 to 4 weeks lead time for a test date — [TÜV NORD](https://www.tuev-nord.de/en/company/certification/product-certification/electromagnetic-compatibility/)
- Overall EU lab testing "normally takes somewhere between 2 to 6 weeks" — [Compliance Gate, May 2021](https://compliancegate.com/electronic-product-lab-testing-european-union)

**Costs (all third-party published figures; none is a quote for this product)**
- Whole-product certification: simple products with a pre-certified wireless module "about three thousand to eight thousand dollars"; complex products with a custom radio "well over fifty thousand dollars"; Chinese labs "sometimes just a fraction of the cost" but usually slower — [Predictable Designs, 17 Jan 2026](https://predictabledesigns.com/certification-costs-what-it-really-takes/)
- FCC + CE together: USD 5,000 to 10,000 for unintentional radiators, USD 10,000 to 20,000 for intentional radiators (undated vendor blog) — [Tektronix](https://www.tek.com/en/blog/financial-case-emi-emc-pre-compliance-test-solution)
- Off-site EMC lab time about USD 2,000 to 2,500 per day, around USD 12,500 for a typical week (undated trade article; attribution from search summary) — [Microwave Journal](https://www.microwavejournal.com/articles/33719-addressing-emc-challenges-with-in-house-emc-pre-compliance-testing)
- Low-end figures for simple consumer electronics tested in Asia: EMC EUR 500 to 1,200, radio EUR 1,000 to 2,000, RoHS EUR 300 to 1,000; documentation and labels EUR 500 to 3,000; standards EUR 90 to 250 each; consultant EUR 800 to 5,000 per product — [Compliance Gate, 23 Jun 2026](https://www.compliancegate.com/ce-marking-cost/)
- Earlier low-end examples: LVD USD 1,500, EMC USD 500, RED USD 1,200, RoHS USD 300 — [Compliance Gate, May 2021](https://compliancegate.com/electronic-product-lab-testing-european-union)
- India, published per-test tariff (academic lab, excluding 18 % GST): radiated emission to 1 GHz INR 12,000 per day; radiated immunity to 6 GHz INR 30,000 per day; conducted emission power line INR 10,000; ESD INR 10,000; EFT power INR 8,000 and INR 4,000 per signal line; surge power INR 10,000 and INR 6,000 per signal line; conducted immunity power INR 15,000 and INR 6,000 per signal line; voltage dips INR 8,000; pre-compliance rates about 15 to 30 % lower — [IIT Kanpur EMC lab](https://www.iitk.ac.in/emc/testing-charges)
- Anecdotal: FCC, CE, RoHS and battery testing for a product with a pre-certified Bluetooth module at a Chinese lab USD 7,000 to 8,000 in 3 weeks; a pre-certified module "typically cuts certification cost by 60 to 80 %" — [MarkReady guide](https://markready.pages.dev/guides/fcc-certification-cost)
- UL safety testing "can cost up to $30,000 depending on the testing required" (undated) — [Make: magazine](https://makezine.com/article/technology/cost-scale-electronic-hardware-product-prototype-mass-manufacturing/)
- Market-access fees: Ethiopia 0.40 to 0.75 % of FOB (USD 265 to 2,700 per shipment); Nigeria Product Certificate USD 500 to 2,000 plus USD 350 per SONCAP certificate — see section 6 sources: [Bureau Veritas](https://cdn3-verigates.bureauveritas.com/sites/verigates/files/2024-10/ETHIOPIA%20%28ECAE%29%20Datasheet%20Rev.%200.2_0.pdf); [SON](https://son.gov.ng/wp-content/uploads/2022/08/SONCAP-Approved-Fees-Aug-2022.pdf)

**Pre-compliance**
- Pre-compliance can be "not worth the money" for a simple microcontroller design with a pre-certified module but is worth it for complex custom designs; failures found late mean a board re-spin and "months of redesigns" — [Predictable Designs, 17 Jan 2026](https://predictabledesigns.com/certification-costs-what-it-really-takes/)

**Technical file and declaration**
- EMC technical documentation: general description; conceptual design and manufacturing drawings and schemes of components, sub-assemblies and circuits; list of standards applied; test reports — [EMC Directive Annex II](https://www.legislation.gov.uk/eudr/2014/30/annex/II/adopted/data.html)
- Retention 10 years after placing on the market — [EMC Directive Art. 7](https://www.legislation.gov.uk/eudr/2014/30/chapter/2)

**EU economic operator (Market Surveillance Regulation 2019/1020, Art. 4)**
- LEGAL: Products under the listed laws (including EMC 2014/30/EU, LVD 2014/35/EU, RED 2014/53/EU, RoHS 2011/65/EU and machinery) may be placed on the EU market only if an economic operator established in the Union is responsible for the Art. 4(3) tasks. That operator is, in order: an EU manufacturer; the importer; an authorised representative with a written mandate; or an EU fulfilment service provider — [Regulation 2019/1020 Art. 4](https://www.legislation.gov.uk/eur/2019/1020/article/4/data.htm)
- Tasks: verify the declaration of conformity and technical documentation exist, keep the declaration available, supply documentation to authorities on request, report risks, cooperate on corrective action — [Regulation 2019/1020 Art. 4(3)](https://www.legislation.gov.uk/eur/2019/1020/article/4/data.htm)
- The operator's name, registered trade name or mark and contact details including postal address must be on the product, its packaging, the parcel or an accompanying document — [Regulation 2019/1020 Art. 4(4)](https://www.legislation.gov.uk/eur/2019/1020/article/4/data.htm)
- The requirement applies to products placed on the market from 16 July 2021 — [European Commission Art. 4 guidelines](https://ec.europa.eu/docsroom/documents/46171/attachments/1/translations/en/renditions/native)

### Inferences
- ESTIMATE (mine, built from the IIT Kanpur tariff): a full EMC run for a controller with one DC power port and three signal-port types comes to roughly INR 143,000 before GST (about INR 169,000 with GST), in the order of USD 1,900 at an assumed 90 INR/USD (exchange rate not sourced). An accredited commercial lab will be higher; treat this as a floor for India.
- ESTIMATE (mine, from the day-rate and duration figures above): 3 to 6 lab days of EMC at USD 2,000 to 2,500 per day gives roughly USD 6,000 to 15,000 at a Western lab for the controller alone, before any re-test. Safety (IEC 61010-2-201 CB report) is a separate job for which no public price was found; budget of the same order and ask for quotes.
- ESTIMATE (mine): adding a radio moves the project from the "USD 5,000 to 10,000" band to the "USD 10,000 to 20,000+" band even with a pre-certified module, plus an EN 18031 assessment.
- INTERPRETATION: Sensible sequence: (1) design review against 61131-2/61010-2-201 with a consultant; (2) bench pre-compliance on prototypes (conducted emission, ESD, burst and surge are cheap to pre-test in-house or at a university lab); (3) one day of pre-scan in a chamber; (4) formal EMC at an ISO/IEC 17025 accredited lab, asking for a report covering EN 61131-2, EN 61000-6-2/-6-4 and FCC Part 15B Class A in one session; (5) CB safety report; (6) technical file, declaration, labels, manual.
- INTERPRETATION: Modular families: test the worst-case fully populated configuration and document why it is worst case; the product standard requires testing in the configuration given in the installation guideline, and labs will normally accept a family report if the differences are documented (common practice, not sourced).
- INTERPRETATION: For EU sales by a non-EU company, the practical choice is between the EU distributor acting as importer (their name and address go on the product) and a paid authorised-representative service with a written mandate.

### Gaps
- No accredited lab in Europe, China, Turkey, India or the UAE publishes a tariff that could be found; no Turkey or UAE figures at all. The cost bands above are indicative only and should be replaced by three written quotes.
- No public price for a CB Scheme certificate and report to IEC 61010-1/-2-201.
- No published fee for EU authorised-representative services was found.
- No source read on EU declaration of conformity format beyond the EMC Directive annex.
- No source found on formal rules for family/modular certification of I/O modules.

---

## 8. Design-for-compliance rules to adopt immediately

### Takeaway
The rules that most affect the circuit board and cannot be added later are: a SELV-grade isolated supply path for in-water loads, DC-only field power within 30 V, insulation coordination for pollution degree 2 with altitude margin, EMC hardening for long outdoor cables, a metal-cabinet installation concept, default-off outputs, and CRA-grade firmware security. Most of this section is inference from the standards cited above rather than separately sourced fact.

### Cited Findings
- In-water circuits in occupied fountains: SELV only, at most 12 V AC or 30 V DC, source outside zones 0 and 1; PELV not permitted — [IEC 60364-7-702:2010](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- SELV circuits still need IP2X enclosure or 500 V AC / 1 min insulation — [IEC 60364-7-702:2010 cl. 702.414.4.5](https://cdn.standards.iteh.ai/samples/15568/55937377c3c849748625f0eda59993aa/IEC-60364-7-702-2010.pdf)
- US contact limits: 15 V AC rms, 30 V continuous DC, 12.4 V peak for DC interrupted at 10 to 200 Hz — [Mike Holt](https://www.mikeholt.com/files/PDF/Swimming_Pools_Spas_2017NEC.pdf)
- Design environment: 5 to 55 °C open equipment, 10 to 95 % RH non-condensing, 2,000 m, pollution degree 2 — [IEC 61131-2:2003](https://law.resource.org/pub/in/bis/S05/is.14254.2.2006.pdf)
- Immunity targets (minimum, Zone B, 2003 edition): ESD 4 kV contact / 8 kV air; 10 V/m radiated; burst 1 to 2 kV; surge 0.5 to 2 kV depending on port — [IEC 61131-2:2003](https://law.resource.org/pub/in/bis/S05/is.14254.2.2006.pdf)
- Open-type controllers are tested and must be installed inside a conductive control panel — [Mitsubishi iQ-R manual](https://manualslib.com/manual/1301233/Mitsubishi-Electric-Melsec-Iq-R-Series.html?page=175)
- UL 508A requires components to be UL Listed or Recognized with ratings suited to the application — [UL panel shop programme](https://www.ul.com/services/industrial-control-panels-and-panel-shop-program)
- UL 508A treats secondary circuits of at most 24 VDC from a source of at most 100 VA as control circuits for short-circuit rating — [UL 508A summary](https://www.ul.com/sites/default/files/2020-06/UL508A-Summary-of-Requirements-3rd-Edition_August%2017_2018_Rev1.pdf)
- EN 18031 citation restriction: allowing a user to run with no password removes presumption of conformity — [SGS](https://www.sgs.com/en-es/news/2025/02/safeguards-02625-eu-harmonizes-en-18031-standards)
- CRA: support-period end date stated at purchase; vulnerability handling for the support period; 24 h / 72 h / 14 day reporting — [European Commission](https://digital-strategy.ec.europa.eu/en/policies/cra-summary)
- Economic operator name and postal address on product, packaging or documents — [Regulation 2019/1020 Art. 4(4)](https://www.legislation.gov.uk/eur/2019/1020/article/4/data.htm)

### Inferences (design checklist; INTERPRETATION unless a source is cited above)
- Supply: rate the controller "24 VDC (range to be stated), supply from SELV/PELV source only, limited energy"; fuse the input; reverse-polarity and overvoltage protect it. State that mains must never be connected to any terminal.
- Two 24 V domains: (1) cabinet/logic domain (may be PELV, 0 V earthed); (2) wet-side domain for valves, lights and in-water data, fed from a separate safety-isolating supply, unearthed (SELV). Provide isolated output groups so the installer can keep them separate, and specify reinforced insulation between domains (creepage/clearance and test voltage chosen from IEC 61010-1 tables for the highest voltage present in the cabinet, typically 300 V mains category, not just 24 V).
- No 24 V AC outputs for in-water devices in occupied fountains; keep all wet-side outputs at or below 30 V DC including under single-fault conditions (supply overvoltage limit, no boost stages that can fail high).
- PWM: avoid sending chopped DC into the water; prefer steady DC plus DMX data, or justify PWM frequency and filtering per market.
- Isolation of interfaces: isolated DMX512/RS-485 transceivers; Ethernet through standard isolation magnetics; analogue inputs with defined common-mode range; no hidden earth paths from shields into SELV circuits.
- Surge and transient: transient suppressors on every field terminal; design to pass at least the Zone B levels with margin (aim one level higher on outdoor lines); specify external surge protective devices for lines leaving the building; define shield termination (360-degree clamp at cabinet entry, single policy stated in the manual).
- Earth: a functional-earth terminal with a short low-inductance path to the DIN rail/cabinet backplate; document that the cabinet must be metal and bonded.
- Insulation coordination: pollution degree 2 as minimum, conformal coating or pollution degree 3 spacing if the plant room is humid/chlorinated; add altitude margin for sites above 2,000 m.
- Thermal: rate for 55 °C ambient inside the cabinet with stated derating; next to drives the internal air is hot.
- Default-off behaviour: all outputs de-energised at power-up, on watchdog trip, on firmware update, on loss of the supervising link (configurable timeout) and on brown-out; defined behaviour on restart (no automatic restart of pumps without a start command); a hardware enable input that an external e-stop/safety relay can open independently of firmware.
- Not a safety device: state in the manual and datasheet that the controller is not a safety component and that protection against electric shock, emergency stop and water-level/dry-run protection must be implemented by independent means.
- Component sourcing: UL-recognised PCB laminate (flammability-rated) and marking, UL/IEC-certified terminal blocks, optocouplers/digital isolators with reinforced-insulation certificates, a DIN-rail power supply that itself carries IEC/UL 61010 or 62368 approval with SELV output and limited-power/Class 2 rating; RoHS and REACH declarations from every supplier; keep the certificates in the technical file.
- Markings on the unit: manufacturer name and address, EU operator, model, serial/date, ratings (voltage, current, each I/O), terminal identification, functional-earth symbol, CE (and later UKCA/FCC/UL), "open type, install in enclosure", WEEE symbol.
- Manual content: intended use and limits, installation in a metal cabinet, supply requirements, wiring diagrams for occupied and non-occupied fountains with SELV separation, cable lengths and types, EMC installation rules, environmental ratings, maintenance, firmware update and security guidance, support-period end date, declaration of conformity, statement of what the product does not do (safety).
- Firmware/security: unique per-device credentials, forced password set at first use, signed updates with rollback protection, SBOM per release, event log, disable unused services, documented vulnerability-reporting address.
- Cabinet: build inside one enclosure maker's verified system; 30 mA RCDs on any circuit that can reach the water zone on mains; separate safety-isolating supplies for wet-side SELV with outputs not earthed; drive manufacturers' EMC kit; rating plate; routine test record per cabinet.

### Gaps
- Exact creepage/clearance values and test voltages for reinforced insulation must be taken from the current IEC 61010-1 / 61010-2-201 tables (not read).
- Required marking and manual content lists in IEC 61010-1 clause 5 and IEC 61131-2 were not read; the lists above are from general practice.
- No source read on UL flammability class requirements for the PCB and enclosure plastics.

---

## 9. Product liability, warranty and documentation expectations

### Takeaway
The new EU Product Liability Directive (EU) 2024/2853 applies to products placed on the market from 9 December 2026: liability is strict (no fault needed), explicitly covers software and updates, has no cap, and runs for 10 years (25 for latent injury). It protects natural persons, so its main exposure for a fountain controller is injury to members of the public, which is exactly the electric-shock scenario the installation rules address.

### Cited Findings
- The directive applies to products placed on the market or put into service from 9 December 2026; older products stay under the 1985 regime unless substantially modified. One source notes the consolidated text says "after 8 December 2026" and that a corrigendum was published in May 2026 — [Davis Wright Tremaine, Dec 2026](https://www.dwt.com/insights/2026/12/eu-revised-product-liability-directive-software-ai)
- Software is a product whether standalone or embedded; free and open-source software supplied outside a commercial activity is excluded — [Reed Smith](https://www.reedsmith.com/en/perspectives/2025/07/eu-product-liability-directive-software-digital-products-cybersecurity)
- A manufacturer can be liable where a defect arises from a software update within its control or from failing to supply needed software or cybersecurity updates — [CMS](https://cms.law/en/int/publication/the-new-eu-product-liability-directive-eu-2024-2853)
- Liability is strict and there is no maximum compensation threshold; the former EUR 500 property-damage threshold is removed — [Sidley, Oct 2026](https://www.sidley.com/en/insights/newsupdates/2026/10/revised-eu-product-liability-directive)
- Expiry period 10 years from placing on the market, extended to 25 years for latent personal injury; claims must be brought within three years of the claimant knowing of the damage, defect and liable party — [Cuatrecasas](https://www.cuatrecasas.com/en/spain/art/new-directive-on-liability-for-defective-products)
- The directive covers damage to natural persons and does not cover situations where the victim is a company — [European Commission](https://single-market-economy.ec.europa.eu/single-market/goods/free-movement-sectors/liability-defective-products_en)
- Transposition is uneven: one source reports 10 of 27 member states had implementing laws in force — [Davis Wright Tremaine, Dec 2026](https://www.dwt.com/insights/2026/12/eu-revised-product-liability-directive-software-ai)
- Under Regulation 2019/1020 the EU-established operator must be able to give authorities the documentation needed to show conformity and cooperate on corrective action — [Regulation 2019/1020 Art. 4(3)](https://www.legislation.gov.uk/eur/2019/1020/article/4/data.htm)
- EMC technical documentation and declaration must be retained for 10 years — [EMC Directive Art. 7](https://www.legislation.gov.uk/eudr/2014/30/chapter/2)

### Inferences
- INTERPRETATION: The decisive defence in any shock incident is documentary: a manual that clearly states supply and installation requirements (SELV separation, RCDs, bonding, zones), a statement that the controller is not a safety device, test reports, per-unit production test records and cabinet routine-verification records, kept at least 10 years (and for the CRA support/retention period).
- INTERPRETATION: Compliance with product standards does not remove strict liability, but non-compliance with a mandatory safety requirement makes a defect far easier to prove. Product-liability insurance covering the target markets should be in place before the first sale (not sourced).
- INTERPRETATION: Contracts with contractors should fix: warranty period and exclusions (water ingress, surge damage without specified protection, wrong supply), responsibility split (manufacturer for product conformity; installer for the installation and local approval), limits on consequential loss where local law allows, software licence and update policy, and end-of-support date.
- INTERPRETATION: When the company supplies a complete cabinet and commissions it, it moves closer to the role of system integrator; if the fountain is treated as machinery in the EU, whoever assembles the complete system and puts it into service may be regarded as its manufacturer.

### Gaps
- Whether property used for professional purposes remains outside recoverable damage under 2024/2853 was not confirmed against the text.
- Liability and warranty law in Ethiopia, Kenya, Saudi Arabia and the UAE was not researched (for example statutory decennial liability for construction works, agency law in the Gulf).
- Customary warranty periods for industrial controllers and fountain equipment were not researched; no source found.
- No source read on insurance cost.

---

## Key dates (all sourced above)
- 1 August 2025: RED cybersecurity requirements (Delegated Regulation 2022/30, EN 18031) mandatory for radio products.
- 11 June 2026: CRA notified-body chapter applies.
- 11 September 2026: CRA vulnerability and incident reporting applies (also to products already on the market).
- 9 December 2026: new Product Liability Directive applies to products placed on the market from this date.
- 20 January 2027: Machinery Regulation (EU) 2023/1230 applies.
- 11 December 2027: CRA applies in full.
- 11 June 2028: end of validity for pre-existing EU type-examination certificates under the CRA transition.
