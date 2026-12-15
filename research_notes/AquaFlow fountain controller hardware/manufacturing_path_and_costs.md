# Manufacturing path and costs: modular DIN-rail fountain show controller and control cabinet (as of December 2026)

Research notes, all web sources accessed 2026-12-15. Prices are as shown by the source on that date unless a source date is given.

How to read these notes:

- **Cited Findings** are taken from a web page or a search-result snippet. Where I only saw the snippet (the page itself could not be opened), the bullet says "snippet only".
- **Inferences** contain my own estimates and engineering judgement. Every figure there is an **estimate**, not a quote.
- **Gaps** list what I looked for and did not find. Several pages (Altium resources, SGS, Titoma, Harris Sliwoski, a founder post-mortem) were blocked by the fetch tool, so those are covered at snippet level only.
- No vendor quote tool was run with real design files. There is therefore **no verified quote** for the reference board (4-layer, 100 x 100 mm, ~300 parts) at 10 / 100 / 1000 units.

---

## 1. Development process and gates (requirements to mass production)

### Takeaway
The standard gate sequence is Proto, EVT, DVT, PVT, MP, and the published build quantities are for consumer volumes; a tens-to-hundreds-per-year industrial product runs the same gates with builds of 5-50 units. Published guidance gives 6-12 months for the prototype-to-production transition alone and says to budget for more than two prototype runs.

### Cited Findings
- Proto builds are 10 units or fewer and exit when one design concept is "three major iterations or less from a mass-production worthy design". — [Instrumental, EVT/DVT/PVT handbook](https://instrumental.com/build-better-handbook/evt-dvt-pvt)
- EVT selects the production-intent design; the exit is "one production-worthy configuration that meets all of the product requirements" for function, performance and reliability. All functional test stations should already be present and collecting data. Up to about 40% of EVT units may fail and need analysis. — [Instrumental](https://instrumental.com/build-better-handbook/evt-dvt-pvt)
- DVT verifies yield with one production-worthy design and qualifies the first hard tool for every part, with test limits in place. PVT verifies mass-production yields at mass-production speed on at least one line. — [Instrumental](https://instrumental.com/build-better-handbook/evt-dvt-pvt)
- Instrumental's quoted quantities (EVT 100-1,000, DVT 300-2,000, PVT 1K-20K) are for consumer electronics, not for a product of tens to hundreds per year. — [Instrumental](https://instrumental.com/build-better-handbook/evt-dvt-pvt)
- The transition from prototype to mass manufacturing takes "6-12 months". Initial scrap rate is 10% or more and can be brought to 1-3%. Published 1 May 2025. — [Predictable Designs](https://predictabledesigns.com/what-it-really-costs-to-launch-an-electronic-product/)
- Plan for more than two prototype runs and add 50% overage to the embedded development and PCB design budgets (snippet only). — [Altium, manufacturing startup costs](https://resources.altium.com/p/manufacturing-startup-costs-budget-tests-and-success)
- Spinning PCBs is often the longest step between builds, and hard-to-build boards slow the whole team (snippet only). — [M. Sills, Lessons from a Hardware Startup](https://mattsills.github.io/2018/09/10/lessons)
- Custom hardware development is put at 3-6 months time-to-market by one design house (vendor marketing; snippet only, and it does not include certification). — [Promwad](https://promwad.com/news/custom-vs-off-the-shelf-hardware)

### Inferences
All of the following are **estimates** from my own engineering judgement, scaled from the cited gates:

- Gate plan for this product family (CPU module plus four I/O module types):
  1. **Requirements and architecture (1-2 months).** Requirement spec, target markets and standards list, module bus definition (power, RS-485/CAN or similar backplane, addressing), enclosure family choice, risk list. Gate: signed requirements and a block diagram per module.
  2. **Schematic and layout, rev A (2-3 months).** Schematic review by an independent engineer, layout, DFM check with the chosen assembler. Gate: design review closed.
  3. **Proto/EVT (2-3 months, 5-10 units per module, usually 2 spins).** Bring-up, firmware, first functional tests, first pre-compliance EMC scan, thermal check in the real enclosure.
  4. **DVT (3-4 months, 10-30 units, 1 spin).** Production-intent boards in final enclosures with final labels. Full pre-compliance EMC (emissions, ESD, EFT, surge on I/O and supply), temperature testing, output short-circuit and inductive-load testing, test jig built and proven. Formal lab testing at the end of DVT.
  5. **PVT / pilot batch (2-3 months, 20-50 sets).** Built by the series assembler using only the released data package and the production test jig. Units go to the company's own fountain projects.
  6. **Series production.** Batches of 50-200 sets, engineering changes only through ECN.
- Typical board spins: 3 for the CPU module (2 if it is built around a bought-in compute module), 2-3 for each I/O module. A surge or EMC failure on the 24 V outputs is the most likely cause of an extra spin.
- Realistic total: 12-18 months from requirements to first certified production units for a first-time team; under 10 months is unlikely.

### Gaps
- No source gave per-stage durations or spin counts for low-volume industrial controllers; the durations above are my estimates.
- A search summary quoted "12-18 months from prototype to launch" but I could not identify which page it came from, so it is not cited.

---

## 2. Design tools and the complete manufacturing data package

### Takeaway
KiCad 10 (free, released 20 March 2026) now has design variants and is sufficient for boards of this complexity; Altium costs roughly $1,000-4,200 per seat per year depending on product tier, with third-party sources disagreeing on exact figures. Gerber remains the most widely accepted fabrication format, with IPC-2581 or ODB++ as richer additions.

### Cited Findings
- KiCad 10.0.0 was released on 20 March 2026. — [KiCad blog](https://www.kicad.org/blog/2026/03/Version-10.0.0-Released/)
- KiCad 10 adds design variants (one project, different BOMs), a graphical DRC rule editor, IPC-4761 via protection definitions, importers for Allegro, PADS and gEDA, and 3D PDF export. — [CNX Software, 22 March 2026](https://www.cnx-software.com/2026/03/22/kicad-10-release-dark-mode-graphical-drc-rule-editor-new-file-importers-and-more/)
- There may be breaking changes between KiCad major versions until the first bug-fix releases (snippet only). — [element14 community](https://community.element14.com/technologies/open-source-hardware/f/forum/56758/kicad-10-is-almost-here)
- Aisler states that KiCad 10 files are fully supported for ordering. — [Aisler community](https://community.aisler.net/t/kicad-10-is-live-and-100-supported-by-aisler/5567)
- G2 lists Altium Develop at $995 per year and Altium Designer "starting at $355.00 per month" (snippet only). — [G2, Altium Develop pricing](https://www.g2.com/products/altium-develop/pricing)
- Third-party comparison sites give about $4,235 per year for one Altium Designer Standard seat, and $1,990 per year for an Altium Develop workspace with one author seat plus $995 per extra seat. These sites also conflict on whether perpetual licences still exist. Snippet only; I could not open the pages. — [checkthat.ai](https://checkthat.ai/brands/altium/pricing); [PCBSync](https://pcbsync.com/altium-vs-kicad-comparison/)
- Altium Designer is Windows-only; KiCad runs on Windows, macOS and Linux and is GPL-3.0 (snippet only). — [NextPCB, KiCad vs Altium](https://nextpcb.com/blog/kicad-vs-altium)
- Gerber is still the most widely accepted fabrication data format. Gerber X2 adds layer stack, pad/via attributes and impedance information; ODB++ and IPC-2581 are single-package intelligent formats, and IPC-2581 is an open standard (snippet only). — [Altium, production file formats](https://resources.altium.com/p/pcb-production-file-format-wars)
- A fabrication drawing should state the IPC class (1, 2 or 3), stack-up, overall thickness, solder mask and silkscreen details; the data set should include NC drill files and an IPC netlist (snippet only). — [Sierra Circuits](https://www.protoexpress.com/blog/pcb-design-output-data-manufacturer-requires/)
- JLCPCB and Aisler both require BOM and placement (CPL/centroid) files for assembly pricing. — [JLCPCB assembly price](https://jlcpcb.com/help/article/pcb-assembly-price); [Eurocircuits FAQ](https://www.eurocircuits.com/blog/faq)

### Inferences
My judgement, not web-verified in this session:

- **Tool choice.** KiCad 10 is the low-risk choice for a small software-strong team: no licence cost, text-based files that work well in Git, and direct support at the low-cost assemblers. Altium is worth its cost mainly if the hired designer or design house already works in it. Whoever does the design, require native source files as a contract deliverable.
- **Version control.** Keep each board in Git with tagged releases (for example `CPU-A2`). Generate fabrication outputs from the tag, not by hand. Keep a single parts library with manufacturer part numbers and approved alternates as symbol fields. I found no source in this session on KiBot or similar CI tools.
- **Complete manufacturing data package** (one per board revision, plus product-level items):
  1. Schematic PDF, with revision and date.
  2. Fabrication data: Gerber X2 plus Excellon drill, and optionally IPC-2581 or ODB++; IPC-D-356 netlist.
  3. Fabrication drawing: board outline and tolerances, stack-up, material and Tg, copper weights, finish (ENIG), solder mask and silkscreen colours, IPC-6012 class, impedance requirements if any, UL marking and date-code requirements, panel drawing with fiducials and tooling holes.
  4. BOM with manufacturer and MPN, approved alternates (AVL), reference designators, quantity, do-not-populate list, lifecycle status.
  5. Pick-and-place (centroid) file, both sides.
  6. Assembly drawings: top and bottom, polarity marks, through-hole and hand-solder notes, torque values, conformal coating and keep-out areas, IPC-A-610 class.
  7. Solder paste data and any special process notes (selective solder, press-fit).
  8. Firmware: bootloader and application images with checksums, programming procedure, fuse and secure-boot settings, version to be loaded.
  9. Provisioning procedure: serial number format, MAC address allocation, keys or certificates, where the record is stored.
  10. Test specification: test points list, limits, jig drawings and jig software, pass/fail record format, burn-in profile.
  11. Mechanical: STEP model of board and enclosure, enclosure part numbers, machining and printing drawings, light-pipe and label positions.
  12. Label artwork: rating label, serial/MAC label, terminal marking, compliance marks.
  13. Packaging specification: ESD bag, box, insert, accessories, carton label.
  14. Cable and wiring drawings where the product includes any.
  15. Golden sample: one signed-off unit kept by the company and one by the assembler.
  16. Revision control: revision history, ECN/ECO form, deviation/waiver form, first-article inspection report template.

### Gaps
- Altium's own current price list was not found; all Altium numbers are third-party and conflicting. Get a direct quote.
- The Altium "complete documentation package" article was blocked, so the package list above is my own compilation, cross-checked only against the Sierra Circuits snippet.
- No sourced comparison of library/BOM management tools, and no sourced material on hardware CI (KiBot and similar).

---

## 3. PCB and assembly suppliers, pricing, quality class, qualification and IP protection

### Takeaway
At tens to low hundreds of sets per year, online Chinese assemblers are the cheapest verified option, and their published labour fees are small compared with component cost; European prototype houses are faster to reach and easier on IP but are limited to small quantities. I found no verified EMS company names in Turkey, the UAE, South Africa or Egypt.

### Cited Findings
- JLCPCB Standard PCBA fees: setup $25.56 single-side or $51.12 double-side; stencil $8.21 or $16.42; SMT $0.0016 per joint; manual (through-hole) assembly $0.0164 per joint; hand-soldering labour $3.58 per order; feeder loading $1.53 per part type; fixtures $8.21 each (2 for 1-29 boards, 5 for 100-199, 20 for 500 and above); single-board surcharge $0.48 per board; X-ray $1.64 per component at 1-10 pieces falling to $0.082 at 3,001 and above. — [JLCPCB, PCB assembly price](https://jlcpcb.com/help/article/pcb-assembly-price)
- JLCPCB Economic PCBA: setup $8.18, stencil $1.53, extended-part feeder loading $3.07. The page does not list conformal coating, box build or functional test fees. — [JLCPCB, PCB assembly price](https://jlcpcb.com/help/article/pcb-assembly-price)
- JLCPCB unit prices are lowest when the whole BOM comes from LCSC stock; PCBWay prices by quotation per project and is usually higher on simple SMT boards. Source is a competitor's blog (snippet only). — [NextPCB comparison 2026](https://www.nextpcb.com/blog/jlcpcb-vs-pcbway-vs-nextpcb-comparison-2026)
- Generic assembly ranges: $20-80 per board at 10-100 pieces, $10-50 at 100-1,000; one example of a 500-unit 4-layer IoT board at about $14 per board. Vendor blog, not a quote (snippet only). — [RayPCB](https://www.raypcb.com/?p=3605)
- Eurocircuits assembly covers prototypes from 1 piece and small series up to 50 pieces; its PCB Proto assembly service is limited to 1-5 boards of 2 or 4 layers with a 6-working-day lead time (snippet only). — [Eurocircuits assembly capabilities](https://www.eurocircuits.com/services/pcb-assembly-capabilities/); [Eurocircuits PCB Proto](https://www.eurocircuits.com/pcb-assembly-proto/)
- Aisler assembly pricing is one fixed job fee plus a variable fee; a community post gives €75 setup and handling, €30 two-sided assembly fee and €0.38 per placement for the small-quantity model (date not confirmed). Bare boards start at €14.20 and ship in 6 business days (snippet only). — [Aisler community, pricing](https://community.aisler.net/t/our-simple-pricing); [Aisler assembly](https://aisler.net/products/assembly)
- Volume fit matters more than spend: a shop running million-unit programmes will not prioritise a 2,000-unit build; low-volume shops give fast turns, higher unit cost and engineer access (snippet only). — [Lanpdt](https://lanpdt.com/tech-talk-episode-21/); [MDDI](https://www.mddionline.com/contract-manufacturing/seven-things-to-know-before-selecting-an-ems-provider)
- The depth of an assembler's DFM feedback on the first data package is described as the most predictive signal of fit (snippet only). — [Lanpdt](https://lanpdt.com/tech-talk-episode-21/)
- Audits should ask for evidence of implemented quality standards and current certification-body audit results; qualification should cover financial health, because an unhealthy assembler struggles to secure components (snippet only). — [I-Connect007, auditing an EMS facility](https://iconnect007.com/article/102331/what-to-look-for-when-auditing-an-electronics-manufacturing-facility/102334/smt); [Seacomp](https://www.seacomp.com/resources/questions-to-qualify-contract-manufacturer)
- An offshore manufacturer may drop a customer whose volume falls below a threshold (snippet only). — [Altium, rules for finding a contract manufacturer](https://resources.altium.com/p/rules-for-finding-your-perfect-contract-manufacturer)
- For China, lawyers recommend an NNN agreement (non-disclosure, non-use, non-circumvention) early and a separate manufacturing agreement later, under PRC law, with a Chinese forum and a controlling Chinese-language text. Law-firm advisory content (snippet only). — [Harris Sliwoski, NNN vs manufacturing agreement](https://harris-sliwoski.com/es/chinalawblog/china-nnn-agreement-vs-manufacturing-agreement/); [Harris Sliwoski, when one agreement is not enough](https://harris-sliwoski.com/chinalawblog/china-manufacturing-contracts-when-one-agreement-is-not-enough/)
- Paying a "mould fee" may not settle tooling ownership; a written, locally enforceable ownership clause with penalties for late return is recommended (snippet only). — [Harris Sliwoski, tooling](https://harris-sliwoski.com/chinalawblog/protecting-your-molds-and-tooling-when-manufacturing-overseas/); [Above the Law](https://abovethelaw.com/2016/03/china-product-development-contracts/)
- Chinese turnkey suppliers on Global Sources advertise PCBA plus box build, functional test and IPC-A-610 Class 2/3; these are marketing listings (snippet only). — [Global Sources](https://www.globalsources.com/PCB-assembly/Custom-PCBA-1235428263p.htm)

### Inferences
- **Labour estimate for the reference board at JLCPCB, calculated from the published fee table** (my assumptions: double-sided, ~300 parts, ~60 part types, ~1,500 SMT joints, ~100 through-hole joints; excludes bare PCB, components, shipping and duty):
  - Fixed per order: about $165-290 (setup $51, stencil $16, feeder loading ~$92, fixtures $16-164).
  - Per board: about $4.50 ($2.40 SMT, $1.64 through-hole, $0.48 surcharge).
  - Result: roughly $21 per board at 10 units, $6.50 at 100, $4.80 at 1,000.
  - Component cost will dominate. This is a calculation, not a quote.
- IPC-A-610 Class 2 is the normal choice for an industrial controller; Class 3 adds cost and is for cases where failure is not tolerable. Ask the assembler to state the class on the order and the inspection report. (My judgement; no source found in this session.)
- Turnkey (assembler buys parts) is the practical default for a few-person company. Consign only the long-lead or risk parts (processor module, isolators, connectors, enclosures) bought from authorised distributors.
- A workable split: prototypes at a European or online Chinese house, series at a small EMS that also does box build, coating and test. Keep firmware keys and final provisioning in-house or under the company's control regardless of where boards are assembled.

### Gaps
- **No verified quote** for the reference board at 10 / 100 / 1000 from JLCPCB, PCBWay, Seeed Fusion, NextPCB, ALLPCB, Eurocircuits, Aisler, MacroFab or Würth. This needs real files in each vendor's quote tool.
- **No EMS names found for Turkey, UAE, South Africa, Egypt, Eastern Europe or India.** The only UAE result was a vendor blog listing UK firms. A regional directory search or trade-body list is needed.
- No sourced prices for conformal coating or box build.
- No sourced IPC-A-610 Class 2 versus Class 3 cost comparison.
- No audit checklist content was retrievable (Venture Outsource and Escatec pages seen as titles only).

---

## 4. Design for manufacture, test, provisioning and traceability

### Takeaway
At this volume a bed-of-nails in-circuit fixture ($15,000-50,000) does not pay; the cited low-volume recipe is a firmware "factory mode" plus a simple pogo-pin functional jig and a logging script. An IEEE MA-S block of 4,096 MAC addresses costs $910 one-time, and IEEE has announced a price increase effective 31 December 2026.

### Cited Findings
- In-circuit test NRE (fixture, programming, debug) is $15,000-50,000; one example fixture cost $35,000 and took eight weeks. A $15,000 fixture over 1,000 units adds about $15 per board. Page updated 12 December 2025; vendor blog. — [Bester PCBA, low-volume test](https://www.besterpcba.com/low-volume-hardware-flexible-testing)
- Flying probe setup is about $2,000 versus about $20,000 for a fixed fixture, at three to six minutes per board. — [Bester PCBA](https://www.besterpcba.com/low-volume-hardware-flexible-testing)
- A minimal functional test setup is about $200 of hardware (USB cable, pogo-pin clamp, optional Raspberry Pi) plus about one week of firmware work. — [Bester PCBA](https://www.besterpcba.com/low-volume-hardware-flexible-testing)
- Recommended low-volume approach: a firmware factory mode entered by GPIO, button hold or UART command that self-tests rails and peripherals; test points and debug access on the board edge; keyed connectors, a barcode scanner and one cable that starts the test; a laptop script logging serial numbers. Burn-in is for infant-mortality screening only. — [Bester PCBA](https://www.besterpcba.com/low-volume-hardware-flexible-testing)
- Traditional fixture testing is said to break down at 500-5,000 units; bed-of-nails becomes cost-effective around 10,000 units and above (snippets). — [Bester PCBA](https://www.besterpcba.com/low-volume-hardware-flexible-testing); [PCBCart, ICT vs flying probe vs functional test](https://www.pcbcart.com/article/content/ict-vs-flying-probe-vs-functional-test)
- A fixture locks the design: moving a test point invalidates it (snippet only). — [Bester PCBA, fixture service](https://www.besterpcba.com/fixture-service-midvolume-test)
- IEEE MA-S: 4,096 addresses, US $910 one-time for a publicly registered block; optional yearly confidentiality fee US $1,465; optional contract hard-copy fee US $200. Article updated 6 January 2026. — [IEEE Standards Support, MA-S](https://standards-support.ieee.org/hc/en-us/articles/25905800652180-MA-S-Qty-Price)
- IEEE MA-M: US $2,155 one-time, publicly registered (snippet only). — [IEEE Standards Support, MA-M](https://standards-support.ieee.org/hc/en-us/articles/25905774104212-MA-M-Qty-Price)
- IEEE MA-L: 16 million addresses, US $3,585 one-time; yearly confidentiality fee US $4,140. — [IEEE Standards Support, MA-L](https://standards-support.ieee.org/hc/en-us/articles/25905757214100-MA-L-Qty-Price)
- IEEE's Registration Authority page announces a price increase for all Registration Authority products effective 31 December 2026, 12:00 pm ET (snippet only; new prices not seen). — [IEEE Registration Authority](https://standards.ieee.org/develop/regauth/)
- Older third-party pages show lower MA-S prices ($685, $880); these are out of date. — [Wilderness Labs](https://developer.wildernesslabs.co/Product_Design_Lifecycle/Mass_Production/MAC_Addresses)

### Inferences
My judgement, not web-verified in this session:

- **MAC addresses.** One MA-S (4,096 addresses) covers many years at this volume, since only the CPU module needs an Ethernet MAC. Buying before 31 December 2026 avoids the announced increase.
- **DFM basics to put in the layout checklist:** follow the chosen assembler's published capability rules; three global fiducials per side plus local fiducials for fine-pitch parts; panel with rails and tooling holes agreed with the assembler; all parts on one side where possible; through-hole pluggable headers placed for wave or selective solder; no parts under the enclosure's guide rails.
- **DFT basics:** a test point on every power rail and every I/O channel driver; a programming/debug header reachable by pogo pins; one UART or the module bus exposed for the factory mode.
- **End-of-line test for I/O modules (estimate $500-3,000 of hardware per jig, plus 1-3 weeks of software each):**
  - Output module: jig loads every channel with a resistive and an inductive load, measures on-state voltage and off-state leakage, and trips each channel's short-circuit protection once.
  - Input module: jig drives every input at the threshold-low and threshold-high voltages.
  - Analog module: jig applies precision references at 3-5 points per channel and writes calibration constants.
  - DMX/RDM module: loopback through a reference transceiver at full frame rate, with isolation checked by a hipot or insulation test on a sample basis.
  - CPU module: Ethernet link and traffic, storage write/read, real-time clock, every serial port looped.
- The same jig hardware can be a "golden" controller rack driving a rack of mating modules: a CPU module plus known-good I/O modules tests the unit under test through the product's own bus.
- **Provisioning and traceability:** flash bootloader and application, write serial number and MAC, inject per-device key or certificate, lock debug and enable secure boot as the last step, print the label from the same record. Store one database row per unit: serial, MAC, board revision, firmware version, test results, date, operator, assembler batch. Record component date codes at batch level.
- Boundary scan adds little here unless the CPU board has BGA parts with few accessible nets.
- Burn-in for the pilot batch: 24-48 h powered at elevated temperature with outputs cycling; reduce to a sample once field data is clean.

### Gaps
- No prices found from test-fixture vendors (I searched for custom pogo-pin jig and bed-of-nails pricing; results gave only the ranges above). Vendors to request quotes from, named from background knowledge and not verified in this session: INGUN, Merifix, FixtureFab.
- New IEEE prices after 31 December 2026 not found.
- No sourced material on secure-boot provisioning cost or on boundary-scan tool pricing.

---

## 5. Enclosures and mechanics

### Takeaway
Off-the-shelf modular DIN-rail housings with an in-rail bus connector exist from Phoenix Contact (ME-IO, including a dedicated CPU housing), Weidmüller (CH20M) and Italtronic (Modulbox), and the makers offer printing and machining in-house, so custom moulding is not needed at this volume. Distributor prices found are sparse and partly inconsistent.

### Cited Findings
- RS UK lists a Phoenix Contact ME-IO 18.8 stackable housing set, including pluggable connection technology, at £45.74 excluding VAT (stock no. 519-499). — [RS UK](https://uk.rs-online.com/web/p/din-rail-terminal-accessories/0519499)
- RS UK lists the Phoenix Contact 8-pole TBUS DIN-rail bus connector for ME-IO (part 2201813) in packs of 50 at £438.35 excluding VAT, about £8.77 each. — [RS UK](https://uk.rs-online.com/web/p/din-rail-terminal-accessories/2841571)
- DigiKey lists Phoenix Contact part 2201809 (ME-series housing base, 64.3 x 18.9 x 109.6 mm) at £3.91 each on the UK site and €7.50 on the Spanish site; the two listings conflict and carry no date (snippet only). — [DigiKey UK](https://www.digikey.co.uk/en/products/detail/phoenix-contact/2201809/17940031); [DigiKey ES](https://www.digikey.es/en/products/detail/phoenix-contact/2201809/17940031)
- Phoenix Contact ME-IO lower part 1103440 (18.8 mm, with vents, TBUS) measures 18.9 mm wide, 120.6 mm high, 82.85 mm deep. The range includes wider bases (37.6, 56.4, 75.2 mm) and an ME-IO-S 55 CPU housing. — [Phoenix Contact 1103440](https://www.phoenixcontact.com/product/1103440); [Phoenix Contact ME-IO-S 55 CPU](https://www.phoenixcontact.com/en-nl/products/electronics-housing-me-io-s-55-cpu-100-7035-1632614)
- Phoenix Contact sells an ME-IO 18.8 development kit (part 2202527) through distributors. — [Rapid Electronics](https://rapidonline.com/phoenix-contact-2202527-me-io-18-8-dev-kit-kmgy-din-rail-enclosure-kit-30-0578)
- Weidmüller CH20M: one housing set (order no. 1335140000) is €84.86 at Bürklin with a 2-week manufacturer lead time; DigiKey lists the same part at $118.04 for 1, $100.34 for 10, $89.58 for 50, $87.28 for 100 (snippets). — [Bürklin](https://www.buerklin.com/en/p/weidmueller/din-rail-enclosures/1335140000/51P1575); [DigiKey](https://azcus.digikey.com/en/products/detail/weidm%C3%BCller/1335140000/11304631)
- Weidmüller offers configuration of custom-fit CH20M housings and a free 72-hour sample service. — [Weidmüller CH20M](https://www.weidmuller.com/en/products/electronics/electronic_housings/component_housings.jsp)
- Italtronic's 2026 brochure lists in-house UV four-colour digital printing "even for small batches", laser marking, pad printing, painting, CNC machining and mould modification. — [Italtronic product lines 2026](https://eng.italtronic.com/UserFiles/files/00-EN-LINEE-PRODOTTO-2026-web.pdf)
- An Italtronic Modulbox XT 90 mm enclosure is listed at SGD 14.75 excluding GST for one unit at RS Singapore (snippet only). — [RS Singapore](https://sg.rs-online.com/web/p/products/8607609)
- Modulbox XTS conforms to DIN 43880. — [Italtronic Modulbox XTS](https://eng.italtronic.com/products/modulbox_xts_en/)
- A Chinese mould maker's reference table gives $1,000-3,000 for a single-cavity prototype or soft mould (10,000-50,000 shots) and $3,000-5,000 for a bridge mould (50,000-200,000 shots); North American and European shops run 2-4 times higher on labour. Vendor marketing figures. — [Zetar Mold, price list 2026](https://zetarmold.com/?p=52613)
- Most products need at least three and typically 4-6 moulds. — [Predictable Designs](https://predictabledesigns.com/what-it-really-costs-to-launch-an-electronic-product/)

### Inferences
- **Estimate:** a modular housing with bus connector and pluggable terminals costs roughly $15-60 per module in small quantities, based on the listings above. That is $75-300 per five-module set and likely the largest single mechanical cost.
- **Custom moulding does not pay at this volume.** A DIN-rail module housing is 3-5 parts; at $3,000-5,000 per bridge mould in China that is $10,000-25,000 of tooling (estimate), plus the snap-fit, DIN-foot and bus-connector design risk. Against a saving of perhaps $10-20 per module, break-even is in the low thousands of modules. Revisit after cumulative volume passes about 2,000 modules.
- Choose the housing family before layout: board outline, bus connector footprint, terminal positions and light-pipe positions all come from the housing maker's drawings and STEP files.
- Have the maker or distributor do printing and cut-outs on series parts. For prototypes, use unprinted housings with laser-engraved or printed polyester labels.
- Pluggable terminal blocks (3.5 mm or 5.08 mm pitch) are multi-source; pick a footprint shared by at least two makers. Makers to compare, named from background knowledge and not verified in this session: Phoenix Contact, Weidmüller, Wago, Würth Elektronik, Degson, Dinkle.

### Gaps
- No prices found for Phoenix Contact ME MAX, ICS or BC series, for Wago, Bopla or CamdenBoss housings, or for Chinese equivalents.
- No published MOQ or price for housing customisation (printing, cut-outs, colour, light pipes) from any maker; all require a quote.
- The DigiKey listings for Phoenix part 2201809 conflict (£3.91 vs €7.50); confirm on the live page.
- No sourced prices for front-panel labels or laser marking.

---

## 6. Component sourcing and lifecycle

### Takeaway
The market tightened through 2026: distributor reports show 26+ week lead times across MCU classes, some families at 52 weeks, analog parts from one major maker at 60-70+ weeks, and repeated price increases. A first product launched now needs part selection by availability and buffer stock on the critical parts.

### Cited Findings
- Sourceability's Q3 2026 report (14 October 2026): multiple STMicroelectronics MCU families at 52 weeks; DRAM up to 52 weeks at Micron with DDR4, LPDDR5 and some DDR5 on allocation; NAND/SSD 24-52 weeks; standard MLCC about 14-18 weeks and high-spec 5-10 months; connector suppliers extending lead times. — [Sourceability Q3 2026](https://sourceability.com/post/q3-2026-lead-time-report-highlights)
- Buyers have received 27 price-increase notices from 20 major manufacturers, many on their second increase of the year; some MLCC suppliers raised prices 30% or more; TrendForce forecasts DRAM contract prices up 10-15% and NAND up 15-20% quarter-on-quarter in Q4 2026. — [Sourceability Q3 2026](https://sourceability.com/post/q3-2026-lead-time-report-highlights)
- Avnet Silica's Q3 2026 data lists 26+ weeks for every MCU class it tracks, for MPUs, and for sensors; availability is specific to manufacturer, architecture and package rather than a universal shortage (snippet only). — [CircuitDigest](https://circuitdigest.com/news/mcu-and-sensor-lead-times-hit-26-weeks-as-chip-suppliers-weigh-more-price-hikes)
- Analog Devices lead times are reported as commonly 60-70+ weeks, with customers asked to order at least six months ahead (snippet only, October 2026). — [Fusion Worldwide Greensheet, October 2026](https://info.fusionww.com/blog/the-greensheet-october-2026?hsLang=en)
- Power-management, driver IC and MCU suppliers are reportedly considering a second round of price increases between end-2026 and early 2027; not officially confirmed (snippet only). — [TrendForce](https://www.trendforce.com/news/?p=67006)
- The memory shortage is attributed to production lagging rapidly growing demand (snippet only, March 2026). — [S&P Global](https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/03/electronics-supply-chain-outlook)
- A four-month gap in getting components is described by one founder as something a young hardware company cannot afford (snippet only). — [Zuli, Hard Facts](https://medium.com/@ZuliHome/bb00d484fc20)

### Inferences
My judgement, not web-verified in this session:

- Select parts in this order: in stock at two or more authorised distributors, a manufacturer longevity commitment, a pin-compatible second source, then price.
- For the CPU, a bought-in compute module moves the memory and processor supply risk to the module vendor; check that vendor's stated availability period.
- Use footprints with drop-in alternates for RS-485/DMX transceivers, digital isolators, high-side output drivers, regulators and TVS diodes, and list the alternates in the BOM from the first release.
- Buy only from authorised distributors for series builds. Use brokers only in an emergency, with testing, because that is where counterfeit risk sits.
- Buffer stock: hold 12 months of the 5-10 critical semiconductors per board (estimate: $3,000-10,000 at this volume). Decide on a last-time buy within the notice period whenever a discontinuation notice arrives; subscribe to notices for every BOM line.
- For a 10-year product, plan one mid-life redesign of the CPU module.

### Gaps
- No pricing or small-company suitability data found for SiliconExpert, Octopart/Nexar or Z2Data.
- No sourced data on counterfeit rates or on distributor-versus-broker price premiums.
- Lead-time figures are from distributor reports and vary by part number; check each BOM line.

---

## 7. Cabinet (panel) manufacturing

### Takeaway
Under IEC 61439 the company that designs the cabinet is the "original manufacturer" responsible for design verification, and each panel shop that builds it is the "assembly manufacturer" responsible for routine verification of every unit; this is the legal basis for a replicable design. At 50 °C ambient, passive cooling cannot hold drives at their recommended 35 °C, so active cooling or relocating the heat is required.

### Cited Findings
- The original manufacturer carries out the design and the design verifications listed in IEC 61439-2; the assembly manufacturer (panel builder) is responsible for routine verification. — [Schneider Electric, IEC 61439 guide](https://download.schneider-electric.com/doc/DESWED101028EN/998-20420107_GMA-US_LR.pdf)
- Routine verification is done on every assembly and may be done during and/or after manufacture. — [Schneider Electric blog, guidelines for panel builders](https://blog.se.com/energy-management-energy-efficiency/2016/07/21/guidelines-panel-builders-quality-inspection-packing-handling-installation)
- The 61439 series replaced "type testing" with "design verification", which may be by test, by comparison with a reference design, or by assessment/calculation (snippets). — [Schneider Electric blog](https://blog.se.com/infrastructure-and-grid/power-management-metering-monitoring-power-quality/2013/03/29/iec-61439-more-than-just-an-upgrade-a-whole-new-approach/); [myElectrical](https://myelectrical.com/opinion/entryid/125/IEC-61439-Verification-Methods)
- Verification areas include dielectric properties, short-circuit withstand, temperature rise, IP degree, clearances and creepage, protective circuit continuity, EMC and terminal identification (snippet only). — [Engineers Ireland](https://www.engineersireland.ie/Engineers-Journal/Mechanical/electrical-switchgear-the-power-of-a-standard)
- ABB publishes a workbook with a unit test protocol checklist and a conformity assessment checklist (table of contents seen only). — [ABB](https://library.e.abb.com/public/32f98df19e5849e1b6b5d6172e00be73/2CPC000313B0201.pdf)
- Variable speed drives: recommended operating temperature 35 °C, maximum risk threshold 50 °C; size cooling to the most temperature-sensitive component (snippet only). — [Schneider Electric, thermal management guide](https://Issuu.com/modiconlv/docs/cptg001_en)
- Required cooling capacity is heat loss minus surface dissipation: QE = Qv − k·A·ΔT, with ΔT = internal minus ambient temperature (snippet only). — [Rittal](https://www.rittal.com/imf/none/4_7698)
- An enclosure air conditioner delivers less capacity at high ambient, so it must be sized at the hottest expected ambient (snippet only). — [AutomationDirect thermal selection guide](https://cdn.automationdirect.com/static/catalogs/ent_thermal_management_selection.pdf)
- Rittal's Therm software calculates internal temperature and proposes a cooling unit (snippet only). — [Rittal white paper via SlideShare](https://es.slideshare.net/erdincklima/selecting-air-conditioners-for-enclosure)

### Inferences
My judgement, not web-verified in this session:

- With 50 °C outside and a 35 °C internal target, ΔT in the Rittal formula is negative: the enclosure gains heat through its walls. Options are a cabinet air conditioner rated at 50-55 °C ambient, mounting the drives with heat sinks outside the enclosure, or placing the cabinet in a ventilated plant room and using a sun shield.
- **Typical fountain control cabinet content, in power-flow order:**
  - Enclosure: sheet steel or stainless (coastal), IP55 for plant rooms, IP65/66 outdoors, with plinth, sun roof and door-interlocked main switch.
  - Incoming: main switch-disconnector, SPD Type 1+2 with its backup fuse, power meter.
  - Distribution: MCBs per circuit, 30 mA RCBOs for pump and lighting circuits that leave the cabinet.
  - Motor section: VFDs with EMC filters and output chokes as the drive maker requires, or contactors with motor-protection breakers for fixed-speed pumps.
  - SELV supplies: 24 VDC for control and solenoid valves, 12 V or 24 V SELV through safety isolating transformers or SELV-rated supplies for underwater lights; electronic fuses per branch.
  - Safety: safety relay, E-stop, level and dry-run interlocks, wind sensor input.
  - Control: the CPU and I/O modules, industrial Ethernet switch, 4G router, DMX splitters/boosters with isolated outputs.
  - Field interface: numbered terminals, shield clamps, separate PE and functional-earth bars, surge protection on lines that leave the building.
  - Climate: filter fans or air conditioner, anti-condensation heater with hygrostat, thermostat.
- **Making it replicable:** issue a "cabinet design kit" with these items:
  - Schematics in a standard tool, with IEC 81346 reference designations and IEC 61082 document rules.
  - BOM with manufacturer part numbers and one approved alternate per line.
  - Layout drawing with segregation zones for power, drives, SELV and data.
  - Wire list with colours, cross-sections and ferrule types; terminal plans; label and nameplate artwork.
  - Thermal calculation, short-circuit rating statement, torque table.
  - Routine-verification and FAT forms.
  - Define 3-4 fixed sizes (for example 8, 16, 32 and 64 valve outputs) instead of one-off designs.
- **FAT (per cabinet):** visual and wiring check against drawings, torque marks, protective-conductor continuity, insulation resistance, RCD trip test, power-up, every I/O point exercised from the controller, E-stop and interlock tests, drive parameter load and motor-direction check with a test motor, DMX output check, network and remote-access check, signed record with serial numbers. **SAT** repeats the I/O check with field devices, then earth and RCD tests on site, pump rotation, nozzle and valve mapping, show playback, and a wind/level/dry-run trip test.
- Schematic tools: EPLAN is the standard at larger panel shops and is expensive; AutoCAD Electrical and QElectroTech (free) are workable. Deliver PDF plus the native file, and accept that partner shops may redraw in their own tool.

### Gaps
- No sourced cabinet BOM or layout specific to fountains, and no component prices for the cabinet, were found.
- IEC 61439, IEC 61082 and IEC 81346 texts were not consulted directly; the cited material is vendor summaries.
- No sourced licence prices for EPLAN or AutoCAD Electrical.
- No sourced FAT/SAT template; the lists above are my compilation.
- I did not find VFD heat-loss figures or a worked 50 °C sizing example.

---

## 8. Costs and schedule

### Takeaway
Published figures are generic and mostly for consumer products: design from "a few thousand to hundreds of thousands" of dollars, certification from a few thousand to about $50,000, EMC labs at $1,000-10,000 per day. My estimate for this five-module family is roughly $150,000-400,000 with contracted engineering and 12-18 months to first certified production units.

### Cited Findings
- Electronics design ranges from a few thousand dollars for very simple products to hundreds of thousands for complex ones; certifications from a few thousand to about fifty thousand dollars; published 1 May 2025. — [Predictable Designs](https://predictabledesigns.com/what-it-really-costs-to-launch-an-electronic-product/)
- A sales price of roughly 3-5 times landed production cost is suggested. — [Predictable Designs](https://predictabledesigns.com/what-it-really-costs-to-launch-an-electronic-product/)
- Older published line items: PCB design $10,000+, enclosure design $5,000+, certification $10,000+, manufacturing setup $40,000+ (several years old, consumer-oriented; snippet only). — [Entrepreneur](https://www.entrepreneur.com/money-finance/the-10-costs-youll-pay-to-bring-your-hardware-product-to/270942)
- External EMC lab charges are $1,000-10,000 per day; a chamber pre-scan example is $1,250 per hour; certification of an unintentional radiator (FCC plus CE) is $5,000-10,000; engineering time is $80-200 per hour per person (test-equipment vendor's US-centred figures; snippet only). — [Tektronix](https://www.tek.com/en/blog/financial-case-emi-emc-pre-compliance-test-solution); [Keysight](https://www.keysight.com/used/gb/en/knowledge/guides/emc-testing)
- A pre-scan at a Chinese EMC lab typically costs a few hundred dollars per session (sourcing-agent blog; snippet only). — [dev.to, China sourcing agents](https://dev.to/china-sourcing-agents/emc-pre-compliance-testing-in-china-before-fccce-13p4)
- One EMC consultancy advertises a €3,800 fixed fee for CE marking support with lab testing billed separately, and quotes €8,000-15,000 as a typical consultant range (marketing claim; snippet only). — [EcoComply](https://ecocomply.ai/emc-compliance)
- EN 61000-6-2 (industrial immunity) and EN 61000-6-4 (industrial emissions) are the generic standards; immunity tests include ESD, radiated and conducted RF, fast transients and surge (snippets). — [Eurofins](https://www.eurofins.com/electrical-and-electronics/services/testing/electromagnetic-compatibility-emc/emc-standards/); [Compliance Testing](https://compliancetesting.com/iec-en-61000-6-2/)
- Budget for more than two prototype runs and 50% overage (snippet only). — [Altium](https://resources.altium.com/p/manufacturing-startup-costs-budget-tests-and-success)
- Founder accounts: the prototype was the easiest part and production engineering, manufacturing and distribution were much harder; near-bankruptcy stories often trace to the supply chain; shipping 500 units exposed design flaws, manufacturing errors and tariff disruption (anecdotal; snippets only). — [VentureBeat](https://venturebeat.com/business/5-reasons-why-my-iot-startup-failed); [TechCrunch](https://techcrunch.com/2020/12/02/from-surviving-to-thriving-as-a-hardware-startup/); [Digg summary of S. Berens](https://digg.com/technology/A0AO0uf/lessons-learned-shipping-500-units-of)

### Inferences
**Budget estimate (all figures are my estimates in USD; scope is one CPU module, four I/O module types, off-the-shelf housings, CE-type compliance, a first batch of 50 sets, excluding the company's own software staff):**

| Item | Low | High | Basis |
|---|---|---|---|
| Hardware engineering, contracted (1,200-2,000 h at $50-120/h) | 60,000 | 200,000 | Hourly rates cited in sections 8 and 9; hours are my estimate |
| Module firmware (bootloader, drivers, factory mode) if contracted | 15,000 | 60,000 | My estimate |
| Prototypes: 5 boards x 3 spins x ~10 units, plus housings | 12,000 | 30,000 | Section 3 labour figures plus assumed parts cost |
| Lab equipment (scope, supplies, loads, near-field probes, analyser, LISN, ESD gun hire) | 5,000 | 20,000 | My estimate |
| Production test jigs, 5 types | 3,000 | 15,000 | Section 4 |
| Pre-compliance and formal EMC/safety testing for the family | 15,000 | 45,000 | Lab day rates above; days are my estimate |
| Housing printing/machining setup, labels, packaging | 2,000 | 8,000 | My estimate |
| IEEE MA-S | 910 | 910 | Section 4, cited |
| Cabinet design kit and one reference cabinet | 10,000 | 30,000 | My estimate |
| First batch, 50 sets, plus buffer stock of critical parts | 20,000 | 45,000 | My estimate |
| Contingency, 25% | 35,000 | 110,000 | |
| **Total** | **~180,000** | **~560,000** | |

- With one experienced in-house hardware engineer instead of contracted hours, the cash cost excluding salary is about $70,000-200,000.
- Starting from a certified compute module and deferring the analog and DMX/RDM modules to a second phase brings the first-phase total to roughly $100,000-250,000.

**Schedule estimate:** 12-18 months from requirements to first certified production units (see section 1 for the gate breakdown).

**Common overrun causes** (drawn from the cited founder accounts plus my judgement): an extra board spin after EMC or surge failure; long-lead parts ordered late; test jig started only at PVT; lab booked late and retest fees; requirements changed after layout; enclosure chosen after layout; data package incomplete so the assembler guesses; no alternates in the BOM.

### Gaps
- **No case study of a small company's first industrial controller with real cost and schedule numbers was found.** The founder accounts retrieved are consumer/IoT products and were seen as snippets only.
- No euro-denominated lab quote for the EN 61000-6-2/-4 or IEC 61131-2 scope; get itemised quotes from two or three accredited labs.
- No published design-house NRE figures for an industrial controller (Titoma page blocked; Promwad and PCBWay pages list scope, not price).
- Certification scope and cost by market belongs with the compliance research; the figure in the table is a placeholder.

---

## 9. Options to reduce risk

### Takeaway
Marketplace data puts freelance electronics design at about $40-85 per hour at the low end and $50-200 per hour more broadly; a custom board is generally justified for repeated, cost-sensitive products rather than one-offs. The cheapest risk reduction is a narrower first scope and a pilot batch on the company's own projects.

### Cited Findings
- Fiverr's guide puts electronics design engineers at roughly $40-85 per hour and PCB designers at $45-80 per hour. — [Fiverr cost guide](https://fiverr.com/resources/guides/costs/electronics-design-engineer)
- Freelancer gives a typical range of $50-200 per hour depending on scope and skill; individual listings run from about $2 to $40 per hour and are not a reliable benchmark for senior work (snippets). — [Freelancer](https://www.freelancer.in/freelancers/skills/electronic-design)
- Engineering time for debug, design, layout and test is put at $80-200 per hour per person (snippet only). — [Tektronix](https://www.tek.com/en/blog/financial-case-emi-emc-pre-compliance-test-solution)
- Design houses bundle schematic, layout, firmware, mechanical design, prototyping and test, and DFM optimisation; typical controller deliverables include system architecture, schematic, layout and custom bootloaders (vendor pages; snippets only). — [PCBWay design service, industrial automation](https://www.pcbway.com/pcbdesign/industrial-automation.html); [Promwad, custom controller development](https://promwad.com/industries/industrial/custom-controller-development)
- Custom PCBs are described as best suited to mass-produced, lower-complexity, cost-sensitive machines (snippet only). — [Control Design](https://www.controldesign.com/industry-news/news/55397638/siemens-custom-printed-circuit-boards-how-to-balance-them-with-other-components-in-industrial-engineering-settings)
- Independent design reviews before prototyping are one of the best ways to cut prototype and development cost (snippet only). — [Predictable Designs](https://predictabledesigns.com/idea-to-prototype-understanding-product-development-costs)
- Pre-certified wireless modules can save thousands in certification cost. — [Predictable Designs](https://predictabledesigns.com/what-it-really-costs-to-launch-an-electronic-product/)
- One studio simulates the production process in-house so the client can validate the design before committing to tooling (snippet only). — [The Next Web, Tomorrow Lab](https://thenextweb.com/news/hardware-founders-first-factory-run-tomorrow-lab)

### Inferences
My judgement, not web-verified in this session:

- **Ranking of options by risk reduction per dollar:**
  1. **Start from a certified compute or PLC-class module for the CPU.** Design only a carrier board and the I/O modules. This removes the highest-risk layout (processor, memory, Ethernet PHY) and most of the memory supply risk.
  2. **Ship the 24 V output module and the CPU first.** Add input, analog and multi-universe DMX modules in a second phase.
  3. **Pilot batch of 20-50 sets on the company's own fountain projects** for 6-12 months before general sale, with remote logging of faults.
  4. **One senior freelance hardware engineer plus an independent reviewer**, rather than a full design house, if the company can write its own firmware.
- **How to specify the work for a freelancer or design house:** requirement spec with electrical ratings per channel, environment (temperature, humidity, surge level), target standards, chosen housing, target unit cost, deliverables list from section 2, ownership of all native files and IP, number of spins included, acceptance tests, and payment tied to gates.
- Fixed price per gate works when the requirements are frozen; hourly with a cap works better for the first architecture phase.

### Gaps
- No verified day rates for senior industrial-electronics freelancers in Europe, Turkey, India, Egypt or South Africa.
- No comparison found of specific certified compute modules for this role; that belongs with the architecture research.
- No sourced data on where to find such engineers beyond the general marketplaces.

---

## 10. After-sales

### Takeaway
Published norms from industrial vendors are 2 years as a common standard warranty and 5 years for some networking and embedded ranges, with spare parts kept for up to 10 years after discontinuation by the largest vendor. A small company should match the 2-year norm and promise repair or replacement rather than a fixed spare-parts period it cannot guarantee.

### Cited Findings
- Moxa's policy (dated 30 April 2026) sets warranty by category: 5 years for industrial Ethernet switches, secure routers, Arm-based computers and IIoT gateways; 3 years for x86 computers. Repairs under warranty are free; a repaired unit carries 3 months or the remaining original warranty, whichever is longer. — [Moxa warranty policy](https://www.moxa.com/Moxa/media/Support/Content/Warranty/Warranty-policy-EN-20260430.pdf)
- Advantech states a standard two-year parts-and-labour warranty, varying by product category; all returns need an RMA number; in Europe all products can be repaired after warranty (snippets). — [Advantech warranty policy](https://buy.advantech.com/Warranty-Policy/125.article.htm); [Advantech RMA policy, Europe](https://erma.advantech.com.tw/Pro/CustomerForm/Policy/europe)
- Phoenix Contact (US) gives industrial PCs and HMI panels a 2-year limited warranty from shipment, extended to 5 years only when used with its recommended power supply and surge protection. Its returns process issues an RMA number after initial review, with an estimated evaluation time of 4-6 weeks (snippet only). — [Phoenix Contact document](https://assets.phoenixcontact.com/file/d4cc64ad-f94e-4e9e-9e2a-a6de75b1906f/media/original)
- Siemens: most original spare parts are available for up to ten years after product discontinuation; warranty can be extended to 60 months for selected products through a paid programme. — [Siemens spare parts supply](https://www.siemens.com/en-us/products/industrial-sustainability-services/spare-parts-supply/); [Siemens extended warranty](https://www.siemens.com/bg-bg/extended-warranty/)
- Beckhoff gives a 12-month warranty on parts replaced in a repair and continues spare parts and repairs after discontinuation, without stating a number of years. — [Beckhoff service offerings](https://www.beckhoff.com/en-en/support/our-service-offerings/)
- WAGO requires registered returns to arrive within 30 days and charges processing fees based on item value; no warranty period was found. — [WAGO returns](https://www.wago.com/us/returns-complaints)

### Inferences
My judgement, not web-verified in this session:

- Offer 24 months from shipment, with a paid extension to 5 years once field data supports it.
- RMA process: customer reports serial number and symptom; support triages remotely; advance replacement from regional stock for units under warranty; returned unit is tested on the production jig; failure cause is logged against the serial number; repeated causes trigger an ECN.
- Keep 5-10% of each module type as swap stock with the regional distributor or panel partner, since shipping times to African sites are long.
- Spare-part policy: state "repair or functional replacement for N years after last sale" and keep each new module generation backward compatible on the bus and terminals.
- Firmware updates: signed images, updated over Ethernet from the show-control software, with version and rollback recorded; release notes and a compatibility table per hardware revision.
- Documentation set per module: datasheet, installation manual with wiring diagrams and derating, commissioning guide, firmware release notes, declaration of conformity, and for the cabinet the full drawing set, FAT record and maintenance schedule.

### Gaps
- No warranty terms found specifically for PLC I/O modules from Siemens, WAGO, Beckhoff or Phoenix Contact.
- No sourced return-rate or warranty-cost benchmarks for industrial controllers.

---

## 11. Logistics for Africa and the Middle East

### Takeaway
Most target markets require a pre-shipment or platform-based certificate of conformity per product and per shipment, with fees around 0.5-0.65% of FOB in Kenya and fixed fees of a few hundred to $1,000 in Nigeria; GCC duty is 5% of CIF. Shipping controller modules and having cabinets assembled locally reduces freight and keeps the certificated item small.

### Cited Findings
- Saudi Arabia: importers register regulated products on the SABER platform and choose a SASO-approved certification body; certification is in two steps, a Product Certificate of Conformity and a Shipment Certificate of Conformity. — [Intertek, SABER overview](https://www.intertek.com/government/gma-ksa-saleem)
- For some products a SASO IECEE Recognition Certificate, based on an IECEE CB test report and certificate, is a prerequisite for the shipment certificate; a separate recognition certificate is needed for each importer; validity is one or three years depending on source (snippets). — [SGS, June 2024](https://www.sgs.com/en-om/news/2024/06/pca-2024-q2-saudi-arabia-imports-what-is-saso-iecee-recognition-certification); [SASO IECEE page](https://www.saso.gov.sa/en/about/sectors/certificates/iec/pages/default.aspx)
- SASO's IECEE product list includes control boxes with cable glands; whether a complete control panel is in scope must be confirmed (snippet only). — [SASO IECEE page](https://www.saso.gov.sa/en/about/sectors/certificates/iec/pages/default.aspx)
- Nigeria SONCAP: SON's August 2022 schedule lists the SONCAP certificate at $350; a Bureau Veritas datasheet dated October 2024 lists product certificate fees of USD 500 (unregistered) and USD 1,000 (registered), paid by the exporter (snippets; sources differ by date). — [SON approved fees, August 2022](https://son.gov.ng/wp-content/uploads/2022/08/SONCAP-Approved-Fees-Aug-2022.pdf); [Bureau Veritas SONCAP datasheet, October 2024](https://cdn2-verigates.bureauveritas.com/sites/verigates/files/2024-10/NIGERIA%20%28SONCAP%29%20Rev%208.4.pdf)
- Kenya PVoC, 2026-2029 contract cycle: fees are 0.63% of declared FOB for Route A and 0.55% for Route B, with minimum and maximum fees (snippet only, March 2026). An older DHL page gives 0.60% for Route A, 0.55% for B and 0.50% for C. — [SGS, March 2026](https://www.sgs.com/en-ng/news/2026/03/pca-2026-q1-three-year-kenyan-pvoc-contract-awarded-for-2026-2029-cycle); [DHL Kenya](https://www.dhl.com/discover/en-ke/logistics-advice/import-export-advice/importing-into-kenya--when-kebs-certification-is-required)
- UAE: customs duty is 5% of CIF value for most goods; goods imported into free zones are exempt from duty. — [UAE government portal](https://u.ae/information-and-services/finance-and-investment/taxation/clearing-the-customs-and-paying-customs-duty); [US Commercial Service, UAE customs](https://www.trade.gov/index.php/country-commercial-guides/united-arab-emirates-customs-regulations)
- Dubai and Abu Dhabi moved to a 12-digit integrated tariff from 1 August 2025. — [PwC Middle East](https://www.pwc.com/m1/en/services/tax/middle-east-tax-news-alerts/2025/uae-customs-international-trade-dubai-abu-dhabi-announce-implementation-of-12-digit-tariff.html)
- GCC anti-dumping duties of 11.3-42% apply to certain Chinese-origin electrical fittings, switches, plugs and sockets up to 1,000 V, added to normal duty; coverage of control panels or their parts is not confirmed. — [PwC, GCC anti-dumping measures, 2024](https://www.pwc.com/m1/en/tax/documents/2024/gcc-countries-announce-the-imposition-of-anti-dumping-measures-on-imports-of-electrical-components-from-china.pdf)
- UAE: low-voltage electrical products fall under the ECAS conformity scheme; certificates are valid one year and renewable (snippet only). — [SGS UAE MOIAT datasheet](https://www.sgs.com/-/media/sgscorp/documents/corporate/brochures/sgs-uae-moiat-data-sheet-en-22.cdn.en.pdf)
- Egypt requires an ACID number and CargoX filing before shipment, with a certificate of conformity per invoice (aggregator page, weak source; snippet only). — [Africa import compliance summary](https://sapa-bridge-africa.lovable.app/compliance)

### Inferences
My judgement, not web-verified in this session:

- An IECEE CB test report and certificate for the controller modules is the most reusable compliance asset across these markets, since Saudi recognition is built on it and other schemes accept it as evidence.
- Local cabinet assembly with imported controller modules has four advantages: lower freight volume, duty paid on a smaller value, panel components bought from local stock of the major brands, and a local party responsible for IEC 61439 routine verification. The certificate of conformity then covers small, identical controller modules instead of varying cabinets.
- Ship modules by air courier in small consignments; hold regional stock with a partner in a GCC free zone to serve the Middle East and East Africa.
- Check the country of origin of low-voltage components against the GCC anti-dumping list before specifying the cabinet BOM for Gulf projects.
- Put the importer's obligations (platform registration, recognition certificate in the importer's name) into the distributor agreement.

### Gaps
- No verified fee schedule for Egypt (GOEIC) and no information found on South Africa (NRCS letter of authority), Ethiopia, Ghana, Tanzania, Morocco or Qatar.
- Duty rates outside the GCC were not found.
- The SGS Kenya page was blocked, so minimum and maximum fees are missing.
- Whether a complete assembled control cabinet is a regulated product under SABER, ECAS, SONCAP and PVoC was not established; confirm with a certification body per market.
