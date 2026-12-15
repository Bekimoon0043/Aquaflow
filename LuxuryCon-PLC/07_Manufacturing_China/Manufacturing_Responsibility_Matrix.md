# Manufacturing Responsibility Matrix: China and Ethiopia

| | |
|---|---|
| Document ID | LCP-MFG-001 |
| Version | 0.1 |
| Date | 2026-12-15 |
| Responsible role | Manufacturing and Supply Chain Lead |
| Status | PROPOSED. Draft for owner approval |
| Requirements covered | MFG-001 to MFG-004, ETH-001 to ETH-005, SEC-002, MEC-004 |
| Related documents | RE-03, Project_Charter.md, Cost_Model.xlsx |
| Revision history | 0.1 first issue |

![Manufacturing flow](../01_System_Architecture/System_Diagrams/DIA-005_Manufacturing_Flow.svg)

## 1. The split

**China makes tested boards. Ethiopia makes the product.** Boards arrive coated and electrically tested, but without LuxuryCon's firmware, keys or serial number. They become a controller only in the Ethiopian workshop.

Three findings from RE-03 support this:

1. No bare-board plant was found in Ethiopia. One firm advertises board assembly; its ability is NOT VERIFIED.
2. The 2019 tariff book charges 5 % duty on a controller or a control-board assembly, but 20 % on loose chips and connectors. Importing finished boards cost less than importing part kits. These rates must be confirmed for 2026.
3. Assembly, wiring, firmware loading, testing and cabinet building need a clean, protected workshop and trained people, not a factory.

## 2. Matrix

D = designs, M = makes, A = approves or checks, – = no part.

| # | Item | LuxuryCon Ethiopia | Chinese partner | Outside specialist | Recommended place | Why there |
|---|---|---|---|---|---|---|
| 1 | Requirements and architecture | D | – | Reviews | Ethiopia | Defines the product. LuxuryCon must own it |
| 2 | Schematics and layout of HEAD-RT, HEAD-CPU, modules | A, owns files | Checks that it can be made | D (contracted engineer) | Contracted, led from Ethiopia | LuxuryCon has no electronics engineer yet. The contract must give all source files to LuxuryCon |
| 3 | Firmware, runtime, compiler, Studio | D, M | – | Specialists if needed | Ethiopia | The core of the product, and the existing team's strength |
| 4 | Signing keys, device identity | D, M | – | – | Ethiopia only | Whoever holds the keys can make working copies |
| 5 | Bare boards | – | M | – | China | No plant found locally; four to six layers need a specialised factory |
| 6 | Electronic parts | Approves list | M (buys) | Authorised distributors | China | Parts go straight to the assembly line. Key chips only from authorised distributors, with proof |
| 7 | Surface-mount assembly | – | M | – | China | Needs placement machine, oven, optical and X-ray inspection. Too costly for our quantities |
| 8 | Through-hole parts and field connectors | – | M | – | China | Same line. Local hand soldering would add an uncontrolled step |
| 9 | Conformal coating | Specifies | M | – | China | Needs masking and curing equipment; done right after board test |
| 10 | Board electrical test | D (limits, test program), A | M | – | China | A bad board must be found before it flies. Only a test program is handed over |
| 11 | DIN-rail housings, bus connectors | Chooses | – | M (catalogue maker) | Bought standard | A custom mould does not pay at first volumes |
| 12 | Printed fronts and labels | D, M | First lot | – | Ethiopia | Serial numbers and language versions are local |
| 13 | Linux computer module | Chooses | – | M | Bought standard | High-speed board design and memory sourcing are avoided |
| 14 | Goods check of boards | M | – | – | Ethiopia | Finds transport damage and supplier drift |
| 15 | Module assembly: board into housing, bus connector, front | M | – | – | Ethiopia | Hand tools, low investment, quick repair. Design rule: no soldering (MEC-004) |
| 16 | Firmware loading, identity, serial number | M | – | – | Ethiopia | Protects the design; records every unit |
| 17 | Functional test of every unit | D, M | – | – | Ethiopia | Last check, done by the firm that gives the warranty |
| 18 | Analog calibration | M | – | Reference instruments calibrated by an accredited laboratory | Ethiopia | Needs a precise meter and source, not a factory. A local ISO/IEC 17025 laboratory was found; whether it serves outside customers is NOT VERIFIED |
| 19 | Control cabinet: wiring, supplies, breakers, safety relay | D, M | – | Electrical reviewer | Ethiopia | Differs per site, heavy to ship, needs local service. Duty gives no advantage |
| 20 | Safety chain | Wires | – | D, A: qualified safety engineer; parts bought certified | Specialist and bought parts | Must not rest on our own or an AI's design alone |
| 21 | Integration with pumps and valves, commissioning | M | – | Supervises the first pilot | Ethiopia | Done at the fountain |
| 22 | EMC and electrical safety tests | Sends samples | Possible laboratory | M | Laboratory abroad | No accredited EMC laboratory was found in Ethiopia |
| 23 | Packing and delivery | M | – | – | Ethiopia | Final product ships from here |
| 24 | Repair | M: module swap, simple repair | Complex board repair | – | Ethiopia first | Short down time. Fine-pitch repair is not done locally |

## 3. What the Chinese partner gets and does not get

| Gets | Does not get |
|---|---|
| Fabrication data, placement data, parts list, assembly drawing | Editable schematic and layout files, unless the partner does a design review under contract |
| A test program that only exercises the board | Product firmware, source code, keys |
| Test limits and a test fixture, owned by LuxuryCon | The right to make boards for anyone else |

A confidentiality, non-use and non-circumvention agreement under Chinese law, written in Chinese by a lawyer, comes before any file is sent. Trademark registration in China should be discussed with the same lawyer.

## 4. What this asks of the design

1. Board fits housing in one way only and without solder.
2. One programming and test connector, the same on every module.
3. A bare board cannot drive an output without signed firmware.
4. Test points for all supplies, reachable by the fixture.
5. No part that must be adjusted by hand.

## 5. To confirm before this matrix is approved

| Question | Who |
|---|---|
| Tariff heading and 2026 rate for complete boards and for the controller (5 % or 30 % in the 2019 book) | Customs broker, better a written ruling |
| Whether the 3 % levy applies together with the surtax | Customs broker |
| Payment of Chinese suppliers: advance limit (USD 50,000 per import since May 2025), bank charges, waiting time | Bank |
| Payment of foreign engineering services and withholding tax | Accountant |
| Any relief for local assembly or test equipment | Investment commission |
| Parts makers' export conditions for the chosen chips | Distributor |

## 6. When to look again

Move surface-mount assembly to Ethiopia only if a local line shows certified quality on our own sample boards **and** parts can be imported at no more duty than finished boards. Order custom housings when yearly quantity makes the mould cheaper than catalogue housings; the cost model shows the break-even.
