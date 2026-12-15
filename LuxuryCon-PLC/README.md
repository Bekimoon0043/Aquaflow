# LuxuryCon PLC

LuxuryCon's own industrial controller and its programming software, AquaFlow Engineering Studio. Boards are made in China; the product is assembled, programmed and tested in Ethiopia.

**State on 2026-12-15: project foundation, milestone M0. There is no schematic, no board, no firmware and no test result.** Every design statement is a proposal until a qualified engineer has signed it.

## Read in this order

| # | Document | Answers |
|---|---|---|
| 1 | [Project charter](00_Project_Management/Project_Charter.md) | What we build and who decides |
| 2 | [Critical questions](00_Project_Management/Audit/AUD-004_Critical_Engineering_Questions.md) | What we need from you now |
| 3 | [First prototype scope](00_Project_Management/First_Prototype_Scope.md) | What the first controller must do |
| 4 | [System architecture](01_System_Architecture/System_Architecture.md) | How it works |
| 5 | [Technology selection](01_System_Architecture/Technology_Selection_Report.md) | Which processor, bus and runtime, and why |
| 6 | [China and Ethiopia matrix](07_Manufacturing_China/Manufacturing_Responsibility_Matrix.md) | Who makes what |
| 7 | [Cost model](11_Procurement_Budget/Cost_Model.xlsx) | What it may cost; estimates, no quotes |
| 8 | [Roadmap](00_Project_Management/Development_Roadmap.xlsx) | Phases and the next milestone, task by task |

## The first assignment, item by item

| # | Item | File |
|---|---|---|
| 1 | Design-pack assessment | [AUD-001](00_Project_Management/Audit/AUD-001_Design_Pack_Assessment.md) |
| 2 | Repository assessment | [AUD-002](00_Project_Management/Audit/AUD-002_AquaFlow_Repository_Assessment.md) |
| 3 | Requirements register | [Requirements_Register.xlsx](00_Project_Management/Requirements_Register.xlsx) |
| 4 | Contradictions and gaps | [AUD-003](00_Project_Management/Audit/AUD-003_Contradictions_and_Missing_Information.md) |
| 5 | Architecture | [System](01_System_Architecture/System_Architecture.md), [hardware](01_System_Architecture/Hardware_Architecture.md), [software](01_System_Architecture/Software_Architecture.md), [communication](01_System_Architecture/Communication_Architecture.md) |
| 6 | Manufacturing matrix | [Matrix](07_Manufacturing_China/Manufacturing_Responsibility_Matrix.md) |
| 7 | Technology selection | [Report](01_System_Architecture/Technology_Selection_Report.md) |
| 8 | Component research | [Component_Research.md](02_Hardware_Engineering/Component_Research.md) |
| 9 | Critical questions | [AUD-004](00_Project_Management/Audit/AUD-004_Critical_Engineering_Questions.md) |
| 10 | First prototype | [Scope](00_Project_Management/First_Prototype_Scope.md) |
| 11 | Budget and risks | [Cost_Model.xlsx](11_Procurement_Budget/Cost_Model.xlsx), [Risk_Register.xlsx](00_Project_Management/Risk_Register.xlsx) |
| 12 | Roadmap | [Development_Roadmap.xlsx](00_Project_Management/Development_Roadmap.xlsx) |

Also: [decision log](00_Project_Management/Decision_Log.md), [site survey form](00_Project_Management/Site_Survey_Form.xlsx), [research evidence](99_Research_Evidence/).

## Labels

VERIFIED: read in a reliable source or in the code. PROPOSED: our recommendation. ASSUMPTION: not checked. TBD: decision needed. BLOCKED: information missing. TESTED: shown on real hardware. Nothing is TESTED yet.

## Rebuild

`python 00_Project_Management/tools/build_registers.py` writes the register, risk, roadmap and cost workbooks **and overwrites what was typed into them**. It never overwrites an existing survey form. Then run `00_Project_Management/tools/recalc_excel.ps1` on them. `python 01_System_Architecture/tools/build_diagrams.py` draws the diagrams.
