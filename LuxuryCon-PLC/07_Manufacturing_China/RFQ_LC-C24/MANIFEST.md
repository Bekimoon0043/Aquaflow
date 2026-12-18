# LC-C24 RFQ package manifest

RFQ-LC-C24-01 rev P2, 2026-12-17. Status: PROPOSED - issued for quotation, not for production.

This package contains NO Gerber files, NO routed PCB layout and NO pin-level netlist. The layout is line 1 of the quotation;
LuxuryCon approves the vendor's Gerbers in writing (gate G2) before any board is fabricated.

| File in the zip | Source in the LuxuryCon-PLC folder |
|---|---|
| RFQ/RFQ-LC-C24_Request_for_Quotation.pdf | 07_Manufacturing_China/RFQ_LC-C24/RFQ-LC-C24_Request_for_Quotation.pdf |
| RFQ/PCBA_BOM_LC-C24_board-A-R.csv | 07_Manufacturing_China/RFQ_LC-C24/PCBA_BOM_LC-C24_board-A-R.csv |
| RFQ/PCBA_BOM_LC-C24_board-A-T.csv | 07_Manufacturing_China/RFQ_LC-C24/PCBA_BOM_LC-C24_board-A-T.csv |
| RFQ/PCBA_BOM_LC-C24_board-B.csv | 07_Manufacturing_China/RFQ_LC-C24/PCBA_BOM_LC-C24_board-B.csv |
| RFQ/PCBA_BOM_LC-C24_board-C.csv | 07_Manufacturing_China/RFQ_LC-C24/PCBA_BOM_LC-C24_board-C.csv |
| design/LC-C24_Compact_Controller_Design_Package_P2.pdf | 12_Documentation/LC-C24_Compact_Controller_Design_Package_P2.pdf |
| schematics/CSC-01_LC-C24R.svg | 03_PCB_Design/Schematics_LC-C24/CSC-01_LC-C24R.svg |
| schematics/CSC-02_LC-C24R.svg | 03_PCB_Design/Schematics_LC-C24/CSC-02_LC-C24R.svg |
| schematics/CSC-03_LC-C24.svg | 03_PCB_Design/Schematics_LC-C24/CSC-03_LC-C24.svg |
| schematics/CSC-04_LC-C24.svg | 03_PCB_Design/Schematics_LC-C24/CSC-04_LC-C24.svg |
| schematics/CSC-05_LC-C24.svg | 03_PCB_Design/Schematics_LC-C24/CSC-05_LC-C24.svg |
| schematics/CSC-06_LC-C24.svg | 03_PCB_Design/Schematics_LC-C24/CSC-06_LC-C24.svg |
| schematics/CSC-07_LC-C24R.svg | 03_PCB_Design/Schematics_LC-C24/CSC-07_LC-C24R.svg |
| schematics/CSC-08_LC-C24T.svg | 03_PCB_Design/Schematics_LC-C24/CSC-08_LC-C24T.svg |
| schematics/CSC-09_LC-C24.svg | 03_PCB_Design/Schematics_LC-C24/CSC-09_LC-C24.svg |
| schematics/CSC-10_LC-C24.svg | 03_PCB_Design/Schematics_LC-C24/CSC-10_LC-C24.svg |
| placement/PCB-C24-B_placement.svg | 03_PCB_Design/Placement_LC-C24/PCB-C24-B_placement.svg |
| placement/PCB-C24-C_placement.svg | 03_PCB_Design/Placement_LC-C24/PCB-C24-C_placement.svg |
| placement/PCB-C24R-A_placement.svg | 03_PCB_Design/Placement_LC-C24/PCB-C24R-A_placement.svg |
| placement/PCB-C24T-A_placement.svg | 03_PCB_Design/Placement_LC-C24/PCB-C24T-A_placement.svg |
| drawings/DWG-C24-01_outline.svg | 04_Mechanical_Engineering/Drawings_LC-C24/DWG-C24-01_outline.svg |
| drawings/DWG-C24-02_wiring_example.svg | 04_Mechanical_Engineering/Drawings_LC-C24/DWG-C24-02_wiring_example.svg |
| bom/BOM-LC-C24R.csv | 02_Hardware_Engineering/BOM/BOM-LC-C24R.csv |
| bom/BOM-LC-C24T.csv | 02_Hardware_Engineering/BOM/BOM-LC-C24T.csv |
| 3d/LC-C24_with_modules.glb | 04_Mechanical_Engineering/CAD/LC-C24_with_modules.glb |

PCBA BOMs (one per board):

- PCBA_BOM_LC-C24_board-A-R.csv: Board A, C24R (AC supply, 10 relays), 83 lines
- PCBA_BOM_LC-C24_board-A-T.csv: Board A, C24T (24 V DC, transistor outputs), 94 lines
- PCBA_BOM_LC-C24_board-B.csv: Board B, CPU board, 50 lines
- PCBA_BOM_LC-C24_board-C.csv: Board C, LC-BUS board, 11 lines

Before sending: set CONTACT and DUE at the top of tools/lcplc/rfq_package.py and run it again,
and sign an NDA with the vendor.
