# RE-01 Runtime, compiler and engineering software: evidence note

| Field | Value |
|---|---|
| Document ID | LCP-RE-001 |
| Version | 0.1 |
| Date | 2026-12-15 |
| Responsible role | Software Architect (PLC runtime and engineering tools) |
| Status | DRAFT for engineering review |
| Related documents | `00_Project_Management/Project_Charter.md`; `00_Project_Management/Audit/AUD-001`, `AUD-002`, `AUD-003` |
| Revision history | 0.1, 2026-12-15: first issue |

**Question.** Which runtime, compiler and IEC 61131-3 editor technology should a small company use for its own-brand PLC (embedded-Linux module plus a Cortex-M class microcontroller that owns the I/O): own, licensed, or open source?

**Evidence labels**

| Label | Meaning |
|---|---|
| READ | Taken from the cited page on 2026-12-15. Pages were read through a fetch tool that returns a condensed extract, so only text in quotation marks is the page's wording. |
| SNIPPET | Seen only in a search-result extract; the page itself was not opened. |
| INFERENCE | Reasoning by the author of this note. |
| NOT VERIFIED | Not confirmed by any source reached. |

Nothing here is legal advice. Licence conclusions need a lawyer before a product ships.

## 1. Findings summary

1. **No option is ready to use as it stands.** Each one either carries copyleft terms, is a prototype, or has an unpublished price. (INFERENCE from sections 2 and 3)
2. **STruC++ is the strongest open compiler candidate.** It turns Structured Text into C++14. The compiler is GPL-3.0, and its runtime library has an exception that permits distributing compiled programs under terms of your choice, with one condition on the build tools (section 3.3). [READ](https://github.com/Autonomy-Logic/STruCpp/blob/main/COPYING.RUNTIME)
3. **OpenPLC is the only complete open suite with a published commercial price:** "One-time pricing up to $35 per runtime", bound to the hardware. [READ](https://autonomylogic.com/licensing) The editor is GPLv3. No closed-source licence for the editor was found.
4. **IronPLC is the only permissively licensed (MIT) IEC runtime found.** It uses a bytecode virtual machine but calls itself a "Prototype" [READ](https://github.com/ironplc/ironplc) and "doesn't yet provide I/O mapping". [READ](https://www.ironplc.com/)
5. **CODESYS runs without an operating system on Cortex-M3, M4 and R4 only**, according to a distributor's page. [READ](https://www.emea.com.tr/en/codesys/codesys-products/codesys-runtime/runtime-toolkit/) Toolkit fee and royalty are not published.
6. **GEB Automation advertises what a small OEM wants:** C code output, a customised IDE, and no runtime royalties or per-PLC costs. [READ](https://www.gebautomation.com/) Its price, maturity and terms are unknown.
7. **IEC 61131-3 is now Edition 4.0 (22 May 2025).** [READ](https://webstore.iec.ch/en/publication/68533) Instruction List is reported as removed (SNIPPET), so it need not be planned.

## 2. Comparison table

| Option | Licence | Cortex-M support | Languages | Maturity evidence | Published cost | Main risk |
|---|---|---|---|---|---|---|
| CODESYS Runtime Toolkit | Commercial contract | M3, M4, R4 without OS (READ, distributor) | Full IEC suite | At least 400 device makers (READ, Wikipedia) | None; toolkit fee plus royalties | Vendor dependence, unknown cost |
| CODESYS Control for Linux ARM SL | Commercial, bound to device | No; Linux ARMv7/v8 only | Full IEC suite | Shipping store product | About EUR 29-199 per device (project brief, not re-checked) | OEM pre-installation terms not found |
| OpenPLC Runtime v4 and Editor v4 | Runtime GPL-3.0 or commercial; editor GPL-3.0 | Editor builds a "baremetal runtime" (READ); MCU list not verified | LD, FBD, ST, IL listed | Frequent releases; v3 end of life | Up to USD 35 one-time per runtime | Closed-source editor not licensed |
| STruC++ | Compiler GPL-3.0; runtime GPL-3.0 with exception | Emits C++14; MCU use is INFERENCE | ST only | Young: v1.0.0 pinned by editor v4.4.1 | Free | Young project, single maintainer company |
| matiec | GPL-3.0 | Emits ANSI C | ST, IL, SFC | Old; dropped by the OpenPLC editor | Free | Library licence unclear |
| Beremiz | IDE GPLv2+; Python runtime LGPLv2+; C++ runtime GPLv3+ | NOT VERIFIED | NOT VERIFIED here | Company-backed | Free | Copyleft IDE and C++ runtime |
| RuSTy | LGPL-3.0 and GPL-3.0 files present | LLVM native code; Cortex-M NOT VERIFIED | ST, CFC | Very active, commits to 15 Dec 2026 | Free | No runtime or IDE; licence split unclear |
| IronPLC | MIT | NOT VERIFIED | ST, PLCopen XML, TwinCAT files | "Prototype"; no I/O mapping yet | Free | Immature |
| CPDev virtual machine | GPL-3.0 | STM32, Arduino Due, ESP32 ports | NOT VERIFIED | 50 commits; date not shown | Free | Copyleft; no commercial terms found |
| 4diac FORTE | EPL-2.0 | FreeRTOS, Zephyr, ThreadX | IEC 61499, not 61131-3 | Eclipse project | Free | Different programming model |
| GEB Automation IDE | Commercial | "Any hardware"; MCU not named | LD, ST, IL, FBD | Copyright 2009-2026 only | None | Unknown support capacity |
| Axel LogicLab / LLExec | Commercial | 8-bit to multi-core, "with or without operating system" | All five | "over 50 companies" | None | Terms unpublished |
| straton | Commercial | NOT VERIFIED | All five (SNIPPET) | COPA-DATA subsidiary | None | Terms unpublished |
| ISaGRAF | Commercial | Portable C source (SNIPPET, 2012) | Not checked | Rockwell product | None | Current OEM offer unclear |
| logi.CAD 3 / logi.RTS | Commercial, CodeMeter | Microcontroller variants (SNIPPET) | Not checked | Vendor documentation to V3.23 | None | Terms unpublished |
| infoteam OpenPCS / SmartPLC | Commercial, annual OEM fee (SNIPPET) | NOT VERIFIED | Not checked | Evidence is 2004-2009 | None | Current status unknown |
| ProConOS eCLR / MULTIPROG | Commercial | Not checked | Not checked | Related product discontinued (SNIPPET) | None | Likely end of life |
| Own runtime | Own | By design | Whatever is built | None | Own labour | No published effort data found |

## 3. Detail per option

### 3.1 CODESYS

**Runtime Toolkit (device-manufacturer contract)**

- Delivery is "object code or source code, depending on the target system". I/O driver and library examples come as source. [READ, distributor](https://www.emea.com.tr/en/codesys/codesys-products/codesys-runtime/runtime-toolkit/) Full source access is therefore not guaranteed.
- The same page lists the manufacturer's duties: configure components, adapt the operating-system interface, write drivers, link and compile, and supply a device description file. A workshop is offered.
- It states no memory requirement and no price.
- CODESYS describes toolkit distribution plus device licensing ("Runtime Royalties"). Fees depend on device performance and units in the billing period. [SNIPPET](https://codesys.com/device-manufacturers/codesys-for-you/licence-devices)
- A toolkit is needed for each hardware/operating-system platform. (SNIPPET, same page.) A Linux module plus a microcontroller could count as two platforms. (INFERENCE)

**Branding.** Brand labelling exists through an OEM customisation plug-in, but the contract must allow it: "Please make sure that your contracts with the CODESYS Group allow you to adapt CODESYS to your corporate identity." [SNIPPET](https://dn.codesys.com/samples/s5-brand-labeling) CODESYS also sells branding as a [service](https://codesys.com/products/codesys-services/device-manufacturer-services.html) (SNIPPET).

**Control for Linux ARM SL**

- The licence sits in a soft container "permanently bound to the device" or on a USB key. Unlicensed, it runs "for two hours without functional limitations before shut down". It needs Debian-based Linux on ARMv7 or ARMv8 and is not released for containers or virtual machines. [READ](https://store.codesys.com/en/codesys-control-for-linux-arm-sl-1.html)
- That page does not address OEM pre-installation. A forum reply says vendors wanting their own runtime must ask sales for the toolkit. [SNIPPET](https://forge.codesys.com/forge/talk/Engineering/thread/7d49c9bb96)
- KUNBUS ships the runtime pre-installed and licensed on Revolution Pi, so an arrangement is possible. [SNIPPET](https://revolutionpi.com/documentation/codesys/)

**Published toolkit cost: none found.** Third-party royalty figures conflict: EUR 50-500 per device in one [comparison](https://plcprogramming.io/blog/codesys-vs-tia-portal-comparison), USD 50-300 in an older [guide](https://industrialmonitordirect.com/blogs/knowledgebase/selecting-touch-panels-for-codesys-23-hmi-integration-guide). Both are SNIPPET from weak sources; do not budget on them.

**Exit risk.** Customer programs, libraries and training would depend on one vendor's IDE. (INFERENCE) The EULA's modification and redistribution clauses were not readable: NOT VERIFIED.

### 3.2 OpenPLC (Autonomy Logic)

- Runtime v3 was archived on 4 April 2026: "This project has reached End of Life and is no longer maintained." GPL-3.0. [READ](https://github.com/thiagoralves/OpenPLC_v3)
- Runtime v4 is dual-licensed, GPLv3 or commercial. Its core is C/C++ with a Python web server. Binaries exist for amd64, arm64 and armv7. The editor generates C++ with STruC++; the runtime compiles it into a shared library and loads it. [READ](https://github.com/Autonomy-Logic/openplc-runtime)
- The editor is "licensed under the GPLv3". The baremetal runtime it builds is GPLv3 or commercial. [READ](https://github.com/Autonomy-Logic/openplc-editor)
- Recent editor releases: v4.4.1 (11 Dec), v4.4.0 (26 Nov), v4.3.5 (14 Nov); the page omits the year. v4.4.0 added a WebAssembly simulator that compiles the runtime's C units into the simulator, and introduced "Dual licensing (GPLv3 or commercial)". It labels older runtime versions as MIT licensed. v4.3.3 added a contributor licence agreement. [READ](https://github.com/Autonomy-Logic/openplc-editor/releases)
- The WebAssembly simulator is a working precedent for one runtime source shared by device and simulator. (INFERENCE)

- Commercial licence: "Each license covers one runtime: one device, or one virtual PLC on a host." Device makers can "buy licenses in volume and ship your devices already licensed"; volume prices are on request. The page does not say whether a microcontroller runtime counts the same as a Linux one. It applies to the runtime only, not the editor. [READ](https://autonomylogic.com/licensing)
- A head unit with a Linux runtime and a microcontroller runtime might need two licences. (INFERENCE)

**Closed-source use.** The runtime is possible with the commercial licence. A closed-source product derived from the editor is not possible under GPLv3 alone. An open, GPL-licensed branded fork of the editor would be allowed, subject to trademark terms, which were not checked. (INFERENCE)

### 3.3 STruC++

- "IEC 61131-3 Structured Text to C++14 compiler." Compiler: GPL-3.0. C++ runtime and standard libraries: GPL-3.0 with the STruC++ Runtime Library Exception, which permits distributing compiled programs under any licence. The build is TypeScript on Node.js 18+. A test runner and a REPL that can force variables are included. Online change is not mentioned. [READ](https://github.com/Autonomy-Logic/STruCpp)
- It covers ST only. Ladder and FBD must be translated to ST first, as the OpenPLC editor does (its release notes mention an "ST transpiler"). [READ](https://github.com/Autonomy-Logic/openplc-editor/releases)
- Exact grant: "You have permission to propagate a work of Target Code formed by combining the Runtime Library with Independent Modules", "provided that all Target Code was generated through Eligible Compilation Processes." An eligible process "uses STruC++, alone or with other GPL-compatible software, to transform code." [READ](https://github.com/Autonomy-Logic/STruCpp/blob/main/COPYING.RUNTIME)
- **Consequence:** a proprietary C++ compiler, or a closed Ladder-to-ST translator, in the build chain might fall outside the exception. Use GCC or Clang and have a lawyer check the translator question. (INFERENCE)
- The exception does not cover the OpenPLC baremetal runtime, which is GPLv3 or commercial. An own kernel avoids that licence. (INFERENCE)
- The exception covers compiled programs, not the compiler. Bundling the GPL compiler with a closed desktop application needs legal review; running it as a separate, unmodified program with source offered is the usual approach. (INFERENCE)

### 3.4 matiec and Beremiz

- matiec translates ST, IL and SFC to ANSI C. The repository shows GPL-3.0; a separate licence for its `lib/` folder is not confirmed. [READ](https://github.com/beremiz/matiec) That gap matters because library code ends up in the product.
- Beremiz: IDE GPLv2 or later, Python runtime LGPLv2 or later, C++ runtime GPLv3 or later; maintained by the Beremiz company, which sells support. [READ](https://github.com/beremiz/beremiz)

### 3.5 RuSTy

- Structured Text compiler "utilizing the LLVM framework for native code compilation". GitHub reports "LGPL-3.0, GPL-3.0 licenses found". [READ](https://github.com/PLC-lang/rusty) Which parts fall under which licence is NOT VERIFIED.
- Latest commit 15 December 2026, four more on 10 December. [READ](https://github.com/PLC-lang/rusty/commits/master)
- Output can be a C, shared or static object. Hardware addressing support was described as rudimentary and retained variables as planned; the discussion is not dated in our extract. [READ](https://github.com/PLC-lang/rusty/discussions/678)
- It is a compiler only. Runtime, debugger and IDE would be the company's work. (INFERENCE)

### 3.6 IronPLC

- "An open-source toolchain and runtime for IEC 61131-3, written in safe Rust." MIT. It reads ST, PLCopen XML and TwinCAT files; its `ironplcvm` runtime "executes compiled bytecode with task scheduling". [READ](https://github.com/ironplc/ironplc)
- It supports "most of IEC 61131-3 edition 2 and parts of edition 3 but doesn't yet provide I/O mapping." Debugging is "early and in development". The site does not mention microcontrollers. Ladder reference pages exist, but the level of support is not stated. [READ](https://www.ironplc.com/)
- MIT permits closed-source redistribution with the notice kept. The design matches the goal of one virtual machine for device, Linux and simulator. (INFERENCE)

### 3.7 CPDev virtual machine and 4diac FORTE

CPDev is a C/C++ virtual machine with ports for STM32, Arduino Due, ESP32, AVR and Linux. It shows that one virtual machine can span such targets. GPL-3.0, with no commercial terms shown. [READ](https://github.com/CPDev-ControlProgramDeveloper/VirtualMachine)

4diac FORTE:

EPL-2.0, C++, builds on Linux, Windows, macOS, FreeRTOS, Zephyr and ThreadX. [READ](https://github.com/eclipse-4diac/4diac-forte) It implements IEC 61499, not the IEC 61131-3 languages required. It is relevant only as a licensing-friendly embedded reference. (INFERENCE)

### 3.8 Commercial alternatives

- **GEB Automation:** translates to standard C, then uses the platform's C compiler. OEMs may distribute a customised IDE at no extra cost per PLC, with no runtime royalties. Languages are LD, ST, IL and FBD; SFC is not listed. No price shown. [READ](https://www.gebautomation.com/)
- **Axel LogicLab:** code is "compiled directly in machine language". It has a customisable interface, simulator and "Hot-swap" download without stopping the program. Branding rights, royalty and price are not stated. [READ](https://www.axelsoftware.it/en/logiclab/)
- **straton:** IDE, runtime and development toolkit for embedded devices, from a COPA-DATA subsidiary. [SNIPPET](https://embedded-world.de/en/exhibitors-products/s/straton-automation-sa) A third-party document describes a virtual-machine porting kit "Delivered with full source code". [SNIPPET](https://www.scribd.com/document/718926925/5-Straton-Tools) Footprint, branding and price: NOT VERIFIED.
- **ISaGRAF:** a 2012 release describes a firmware kit with portable C source. [SNIPPET](https://news.thomasnet.com/fullstory/isagraf-runtime-development-kit-aids-oems-and-integrators-618206) Current terms: NOT VERIFIED.
- **logi.CAD 3:** some features need CodeMeter licensing. [SNIPPET](https://help.neuron-automation.eu/Documents/NPE/V3.23.2/EN/Requesting_and_installing_license.html) Small-footprint runtimes and an interface to a customer's own runtime are offered. [SNIPPET](https://neuron-automation.eu/market-solutions)
- **infoteam:** OEM model with a specified annual licence fee. [SNIPPET](https://www.directindustry.com/prod/infoteam-software-ag/product-151226-1964737.html)
- **Phoenix Contact:** a notice dated 18.11.2026 lists "ECLR 2.X INTEL SL" as discontinued, citing the cost of Cyber Resilience Act compliance. [SNIPPET](https://www.tti.com/content/dam/ttiinc/products/PCN/Phoenix%20Contact/Phoenix%20Contact-IDR260002_DRD_PLC_SOFTWARE-00.pdf) Whether the SDK is covered is NOT VERIFIED. The CRA would also burden an own runtime. (INFERENCE)
- **OTee:** a cloud-native ST IDE and runtime sold as SaaS; no runtime licence or repository found. [SNIPPET](https://nfea.no/medlemsbedrifter/otee-as/)

### 3.9 What comparable vendors did

| Vendor | Approach | Evidence |
|---|---|---|
| Arduino (Opta, Portenta Machine Control) | Own-branded PLC IDE. Opta is pre-licensed; Portenta needs a paid lifetime key | [SNIPPET](https://docs.arduino.cc/software/plc-ide/tutorials/plc-ide-setup-license/) |
| Arduino's supplier | Release notes reportedly mention removing Axel/LogicLab references; opening the page found no such mention. Supplier link NOT VERIFIED | [READ](https://arduino.cc/en/software/ReleaseNotesPLCIDE) |
| Industrial Shields | Arduino IDE recommended, plus a mod for the OpenPLC Editor | [SNIPPET](https://www.industrialshields.com/blog/arduino-industrial-1/using-esp32-plc-m-duino-and-ardbox-with-openplc-635) |
| Controllino | OpenPLC editor support | [SNIPPET](https://github.com/CONTROLLINO-PLC/OpenPLC_examples) |
| Revolution Pi | Pre-installed CODESYS | [SNIPPET](https://revolutionpi.com/documentation/codesys/) |
| MEAN WELL | PLC series programmed with OpenPLC Editor (headline only) | [SNIPPET](https://www.plctalk.net/news/mean-well-introduces-plc-series-programmed-with-openplc-editor/) |
| Unitronics, Wecon, Kinco, small Chinese makers | NOT VERIFIED; searches returned nothing usable | None |

The small vendors with evidence adapted existing technology; none was shown to have written its own IEC suite. (INFERENCE from a small sample)

### 3.10 Writing an own runtime

No published effort figures for an ST compiler, virtual machine, ladder editor or FBD editor were found. Any person-month figure would be a guess and is not given. The table below is INFERENCE throughout.

| Topic | Compile to C/C++ or native | Bytecode virtual machine |
|---|---|---|
| Speed | Highest | Slower; must be measured |
| Download | Needs a compiler on the PC and a firmware image or loadable module | Small program file; firmware unchanged |
| Online change | Hard on a microcontroller | Easier: swap bytecode between scans and migrate variables |
| Forcing | Force table applied around the scan, or forcing-aware variables | Force flags checked at variable access |
| Breakpoints | Risky with live outputs; offer in the simulator only | Same rule, easier to implement |
| Shared simulator | Compile the same source to WebAssembly | Compile the same virtual machine to WebAssembly |
| Evidence it exists | OpenPLC v4, GEB, matiec | IronPLC, CPDev |

Editor components (Monaco, React Flow, JointJS, tree-sitter Structured Text grammars) were not researched. Their licences are NOT VERIFIED.

### 3.11 Standards and certification

- IEC 61131-3 Edition 4.0: published 22 May 2025, stability date 2027, CHF 475. The change named in the abstract is "inclusion of UTF-8 strings and their associated functions"; Annex B lists features added, removed or deprecated. [READ](https://webstore.iec.ch/en/publication/68533)
- Instruction List is reported as removed in that edition. [SNIPPET](https://en.wikipedia.org/wiki/Instruction_list) Confirm against Annex B.
- IEC 61131-10 (XML exchange): Edition 1.0, 24 April 2019, stability date 2028, CHF 475. [READ](https://webstore.iec.ch/en/publication/33034) It follows the 2013 edition of 61131-3 and is not compatible with earlier PLCopen XML versions. [SNIPPET](https://plcopen.org/node/519)
- PLCopen describes Base, Conformity and Reusability levels, testing by accredited laboratories, members-only certification and retest after three years. [SNIPPET](https://plcopen.org/node/183) Whether it is still offered, and its cost: NOT VERIFIED.

## 4. Recommendation (INFERENCE)

**Own the control kernel and the fountain editor; do not write an IEC compiler first.**

1. Write a small deterministic kernel in C/C++ for the microcontroller: scan cycle, I/O image, force table, watchdog and safe state. Build the same source for Linux and WebAssembly so the simulator shares its behaviour.
2. Make the fountain editor the first engineering tool. It needs no IEC language to be useful.
3. Add Structured Text through STruC++ behind an internal compiler interface so it can be replaced. Add Ladder and FBD later as editors that generate ST. Prototype IronPLC against the same test programs as the permissive alternative.
4. In parallel, request quotes from CODESYS, GEB Automation, Axel and straton. A good offer could be cheaper than building the IEC layer.

Reasons: the fountain function is the product's distinguishing part; the I/O must be owned by the microcontroller in any case; STruC++ output has an explicit licence exception; and the compiler interface limits lock-in. Choose CODESYS instead if customers require a familiar full IEC suite at launch.

**What would change this:** legal advice against bundling the GPL compiler; a prototype that misses the scan time; an acceptable royalty-free OEM offer with source or escrow.

## 5. Open questions

| No. | Question | How to close it |
|---|---|---|
| 1 | CODESYS toolkit fee, royalty, source scope, branding right, RAM/flash need | Written quote |
| 2 | May an OEM pre-install Control SL on its own device? | CODESYS sales, EULA review |
| 3 | Does a closed Ladder/FBD-to-ST translator stay inside the STruC++ exception? May the GPL compiler be bundled with a closed application? | Lawyer |
| 4 | OpenPLC commercial licence: microcontroller runtime, volume price, white-label use, and any closed licence for editor or compiler | Autonomy Logic |
| 5 | GEB, Axel and straton price, branding, source escrow, named Cortex-M support | Quotes and evaluation kits |
| 6 | Scan time and memory of STruC++ code and IronPLC on the chosen microcontroller | Prototype |
| 7 | RuSTy and matiec library licence boundaries | Read licence files and source headers |
| 8 | PLCopen certification status and cost | Ask PLCopen |
| 9 | Licences of editor components | Read each repository |
| 10 | Effort for own compiler and editors | Estimate from the prototype |

**Access limits.** codesys.com refused automated reading, and two CODESYS licence PDFs could not be decoded. Pages at Rockwell, Neuron Automation, DirectIndustry, TTI and PLCopen also failed, so those facts are SNIPPET only.
