# AUD-004 Critical Engineering Questions

| | |
|---|---|
| Document ID | LCP-AUD-004 |
| Version | 0.1 |
| Date | 2026-12-15 |
| Responsible role | Chief Industrial Automation Architect |
| Status | DRAFT for owner and engineering review |
| Requirements covered | Master prompt section 21 item 9 |
| Related documents | AUD-003, Decision_Log.md, First_Prototype_Scope.md, Site_Survey_Form.xlsx |
| Revision history | 0.1 first issue |

Each question has a working answer, so design study can go on. A working answer is PROPOSED and is never used for a schematic release. Questions in section 1 stop the first prototype; the others do not.

## 1. Questions that stop the first prototype

| # | Question | Who answers | How | Working answer | What changes if it is wrong |
|---|---|---|---|---|---|
| Q-01 (TBD-01) | What voltage, AC or DC, current and inrush do the valves on LuxuryCon's sites have? | Site engineer | Read the coil labels; measure one valve of each type (Site_Survey_Form.xlsx) | 24 V DC | If the valves are 24 V AC, 36 V or 220 V, the DO-16 in this plan cannot switch them. Either the valves are replaced or another output module is needed |
| Q-02 (TBD-02) | How many valves are on at the same moment, per group of eight and per cabinet? | Site engineer, AquaFlow show files | Count from real shows | All eight in a group | Sets group fuse, terminal, power supply and heat |
| Q-03 | Are the basins open to people (walk-in jets, children's play)? | Owner, site engineer | Site list | Yes, for at least some | Decides the allowed voltage and the isolation of every wet-side circuit |
| Q-04 | Does a qualified electrical engineer confirm our reading of the fountain installation rules, and what does Ethiopian law require? | Compliance reviewer | Written review | Wet-side circuits are unearthed SELV at no more than 30 V DC | The isolation, the power supplies and the fault monitoring are redesigned |
| Q-05 (TBD-07) | Which pump drives are installed, and how do they take their speed: 0–10 V, 4–20 mA or Modbus RTU? | Site engineer | Drive label and wiring diagram | Modbus RTU from the HEAD | If analog is needed, the first prototype must include analog outputs |
| Q-06 | Who is the qualified electronics engineer who reviews and signs the schematics? | Owner | Hire or contract | None yet | Gate G2 cannot be passed |

## 2. Architecture questions

| # | Question | Working answer | Decision |
|---|---|---|---|
| Q-07 (TBD-03) | How many DMX ports on the HEAD? | Two. More through DMX-4 | D-010 |
| Q-08 (TBD-04) | Does the real-time board have its own Ethernet connection? | To be settled with the processor choice. Without it, the controller loses its network link when Linux stops, but keeps running | D-011 |
| Q-09 (TBD-05) | Does DMX-4 get its own Ethernet so it can work as a stand-alone lighting node? | No, in the first version | D-012 |
| Q-10 (TBD-06) | One universal analog module, or separate input and output modules? | Decide after Q-05 | D-013 |
| Q-11 | Must the controller play music without a PC? | Show timing yes, audio output later | D-014 |
| Q-12 | Where does the PLC program run? | On the real-time board, never only on Linux | D-002 |
| Q-13 | Do we write our own PLC runtime, license one or adopt an open one? | See the Technology Selection Report | D-005 |
| Q-14 | Which module bus? | See the Technology Selection Report | D-007 |

## 3. Business questions

| # | Question | Why it matters |
|---|---|---|
| Q-15 | How many controllers will LuxuryCon use or sell in each of the first three years? | Below some hundreds a year, development cost per unit is far larger than parts cost. It decides between the scenarios in the cost model |
| Q-16 | What money is available up to the first working prototype, and up to a product? | The roadmap order depends on it |
| Q-17 | Which countries after Ethiopia? | Europe brings CE marking and the Cyber Resilience Act; each market adds tests |
| Q-18 | Does the AFC-1 single-board design continue? | Two hardware projects split a small team (D-003) |
| Q-19 | Will LuxuryCon sell cabinets with the purchased Siemens PLC while its own controller is developed? | Income and field experience, against brand position (D-004) |
| Q-20 | Can LuxuryCon's bank pay Chinese suppliers in foreign currency, and how long does approval take? | It can delay every prototype order |
| Q-21 | Is Structured Text first, then Ladder, then FBD, then SFC the right order? | All four are in scope. The order decides when an electrician who only knows Ladder can use the product |

## 4. Answers needed first

Q-01, Q-03 and Q-05 cost one day on a site with a meter and a camera. They unlock the DO-16 design. Q-06 takes longest, so it should start now.
