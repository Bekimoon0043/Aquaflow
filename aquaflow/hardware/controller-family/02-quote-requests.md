# Quote requests to send

Every cost in the research is an estimate. These three requests replace the estimates with written quotes. Fill in the square brackets, attach the files listed, and send each to at least the number of companies shown.

| Request | Send to | Attach |
|---|---|---|
| 1. EMC and safety testing | 3 accredited test labs | `01-module-specifications.md`, the block diagrams from `design-pack.html` |
| 2. Board assembly | 2 assemblers | A sample bill of materials when one exists; until then `data/key-parts.csv` |
| 3. Hardware design partner | 1 to 3 design houses or freelance engineers with computer-module experience | `01-module-specifications.md`, `data/terminals.csv`, `data/key-parts.csv`, the research report |

Sign a non-disclosure agreement before sending the specification. For a company in China, lawyers recommend a non-disclosure, non-use and non-circumvention agreement under Chinese law.

## 1. Test lab

**Subject:** Quote request: EMC and safety testing of a 24 V DC industrial controller family

Hello,

We are developing a modular DIN-rail controller for decorative fountains and would like a quotation for compliance testing.

The product:

- A head unit and five I/O module types in plastic DIN-rail housings, supplied with 24 V DC. No mains voltage on any board, and no radio.
- Ports: two Ethernet 10/100, isolated RS-485 (DMX512 and Modbus RTU), 24 V DC digital outputs up to 2 A per channel, 24 V digital inputs, 0 to 10 V and 4 to 20 mA analog.
- Field cables are long (tens to hundreds of metres) and run outdoors, with surge protective devices at the cabinet boundary.
- Target markets: [list, for example Gulf states, Saudi Arabia, East Africa], then the EU.

Please quote for:

1. EMC testing to IEC/EN 61131-2 for an industrial environment (emissions and immunity), with the test report.
2. Safety testing to IEC 61010-1 and IEC 61010-2-201, issued as an IECEE CB test report and certificate.
3. FCC Part 15 Class A emissions measured in the same session, reported separately.
4. A half-day pre-compliance scan before the formal test.

Please also tell us:

- Which edition of each standard you would test against.
- How you would test a modular family: which configuration you treat as worst case, and how many configurations you would test.
- Your price for a re-test after a failure, per test.
- The lead time to a test slot, and the time from samples arriving to the report.
- How many samples you need and what supporting documents.

We expect samples to be ready in [month, year].

Thank you,
[name, company, contact]

## 2. Board assembler

**Subject:** Quote request: turnkey assembly of industrial control boards, 10 / 100 / 1,000 pieces

Hello,

We would like a quotation for turnkey fabrication and assembly of a small family of industrial control boards.

Per board type:

- Size about 100 x 100 mm, 4 layers, gold (ENIG) finish, about 300 components placed, mostly surface mount, with pluggable terminal headers.
- Workmanship to IPC-A-610 Class 2.
- Conformal coating of defined areas after assembly.
- [number] board types in total. A sample bill of materials is attached.

Please quote, for 10, 100 and 1,000 pieces of one board type:

1. Bare board price.
2. Assembly price, with setup and stencil charges shown separately.
3. Component cost if you buy the parts, and your handling fee for parts we supply.
4. Conformal coating.
5. Flashing our firmware and running our functional test with a jig we supply, per board.
6. Assembly into a DIN-rail housing we supply, labelling and packing, per unit.

Please also tell us:

- Lead time for prototypes and for series batches.
- Whether you can buy from authorised distributors only, with certificates.
- Which inspection steps are included (optical inspection, X-ray, flying probe).
- How you protect customer design files, and whether you accept our non-disclosure agreement.

Thank you,
[name, company, contact]

## 3. Hardware design partner

**Subject:** Request for proposal: design of a modular 24 V DIN-rail controller family

Hello,

We are a software company with a shipping product for designing and running fountain shows. We want to add our own controller hardware and are looking for a design partner to take it from specification to a first production batch.

What we have: a target specification for six modules, pin-level terminal lists, a list of candidate key parts, and a research report on the electrical and compliance requirements. All are attached.

What we want built first:

1. A head unit: a carrier board for a Raspberry Pi Compute Module 5 with a small microcontroller that owns the outputs and the watchdog, two Ethernet ports, two isolated DMX/RDM ports, one isolated Modbus RTU port and audio out.
2. A 16-channel 24 V valve output module with per-channel diagnostics, in a 1 A and a 2 A version.
3. A small power and safety monitor module.

Later modules: 16 digital inputs, 4 universal analog channels, 4 isolated DMX/RDM ports.

Requirements that shape the design:

- Field-side circuits that reach the water must be SELV: unearthed and at most 30 V DC, behind a safety-rated isolation barrier.
- Designed for IEC 61131-2 and IEC 61010-2-201, 60 °C ambient without a fan, conformal coated.
- Off-the-shelf DIN-rail housings with an in-rail bus.
- Volume of tens to low hundreds of sets a year.

Please propose:

1. Your approach and the team who would do the work, with two comparable industrial products you have taken to production.
2. A fixed price or estimate per phase: schematic and layout, prototypes, design validation and pre-compliance, pilot batch support.
3. A schedule, with the number of board revisions you plan for.
4. Module firmware (bootloader, drivers, factory test mode) as a separate line.
5. What you need from us.

Two conditions: the native design source files, the bill of materials and the test software are deliverables that we own, and we keep firmware signing keys and final provisioning under our own control.

Thank you,
[name, company, contact]
