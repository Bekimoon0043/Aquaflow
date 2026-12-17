# LC-C60 RFQ package manifest

RFQ-LC-C60-01 rev P2, 2026-12-17. Status: PROPOSED - issued for quotation, not for production.

This package contains NO Gerber files, NO routed PCB layout and NO pin-level netlist. The layout is line 1 of the quotation;
LuxuryCon approves the vendor's Gerbers in writing (gate G2) before any board is fabricated.

| File in the zip | Source in the LuxuryCon-PLC folder |
|---|---|
| RFQ/RFQ-LC-C60_Request_for_Quotation.pdf | 07_Manufacturing_China/RFQ_LC-C60/RFQ-LC-C60_Request_for_Quotation.pdf |
| RFQ/PCBA_BOM_LC-C60_board-A-R.csv | 07_Manufacturing_China/RFQ_LC-C60/PCBA_BOM_LC-C60_board-A-R.csv |
| RFQ/PCBA_BOM_LC-C60_board-A-T.csv | 07_Manufacturing_China/RFQ_LC-C60/PCBA_BOM_LC-C60_board-A-T.csv |
| RFQ/PCBA_BOM_LC-C60_board-B60.csv | 07_Manufacturing_China/RFQ_LC-C60/PCBA_BOM_LC-C60_board-B60.csv |
| RFQ/PCBA_BOM_LC-C60_board-C.csv | 07_Manufacturing_China/RFQ_LC-C60/PCBA_BOM_LC-C60_board-C.csv |
| design/LC-C60_Compact_Controller_Design_Package_P2.pdf | 12_Documentation/LC-C60_Compact_Controller_Design_Package_P2.pdf |
| schematics/CSC60-01_LC-C60R.svg | 03_PCB_Design/Schematics_LC-C60/CSC60-01_LC-C60R.svg |
| schematics/CSC60-02_LC-C60R.svg | 03_PCB_Design/Schematics_LC-C60/CSC60-02_LC-C60R.svg |
| schematics/CSC60-06_LC-C60.svg | 03_PCB_Design/Schematics_LC-C60/CSC60-06_LC-C60.svg |
| schematics/CSC60-07_LC-C60R.svg | 03_PCB_Design/Schematics_LC-C60/CSC60-07_LC-C60R.svg |
| schematics/CSC60-08_LC-C60T.svg | 03_PCB_Design/Schematics_LC-C60/CSC60-08_LC-C60T.svg |
| schematics/CSC60-11_LC-C60.svg | 03_PCB_Design/Schematics_LC-C60/CSC60-11_LC-C60.svg |
| placement/PCB-C60-B60_placement.svg | 03_PCB_Design/Placement_LC-C60/PCB-C60-B60_placement.svg |
| placement/PCB-C60R-A_placement.svg | 03_PCB_Design/Placement_LC-C60/PCB-C60R-A_placement.svg |
| placement/PCB-C60T-A_placement.svg | 03_PCB_Design/Placement_LC-C60/PCB-C60T-A_placement.svg |
| drawings/DWG-C60-01_outline.svg | 04_Mechanical_Engineering/Drawings_LC-C60/DWG-C60-01_outline.svg |
| drawings/DWG-C60-02_wiring_example.svg | 04_Mechanical_Engineering/Drawings_LC-C60/DWG-C60-02_wiring_example.svg |
| schematics/CSC-03_LC-C24.svg | 03_PCB_Design/Schematics_LC-C24/CSC-03_LC-C24.svg |
| schematics/CSC-04_LC-C24.svg | 03_PCB_Design/Schematics_LC-C24/CSC-04_LC-C24.svg |
| schematics/CSC-05_LC-C24.svg | 03_PCB_Design/Schematics_LC-C24/CSC-05_LC-C24.svg |
| schematics/CSC-09_LC-C24.svg | 03_PCB_Design/Schematics_LC-C24/CSC-09_LC-C24.svg |
| schematics/CSC-10_LC-C24.svg | 03_PCB_Design/Schematics_LC-C24/CSC-10_LC-C24.svg |
| placement/PCB-C24-C_placement.svg | 03_PCB_Design/Placement_LC-C24/PCB-C24-C_placement.svg |
| bom/BOM-LC-C60R.csv | 02_Hardware_Engineering/BOM/BOM-LC-C60R.csv |
| bom/BOM-LC-C60T.csv | 02_Hardware_Engineering/BOM/BOM-LC-C60T.csv |
| 3d/LC-C24_C60_family.glb | 04_Mechanical_Engineering/CAD/LC-C24_C60_family.glb |

PCBA BOMs (one per board):

- PCBA_BOM_LC-C60_board-A-R.csv: Board A, C60R (AC supply, 24 relays), 92 lines
- PCBA_BOM_LC-C60_board-A-T.csv: Board A, C60T (24 V DC, transistor outputs), 96 lines
- PCBA_BOM_LC-C60_board-B60.csv: Board B60, CPU board, 51 lines
- PCBA_BOM_LC-C60_board-C.csv: Board C, LC-BUS board (same part as LC-C24), 11 lines

Before sending: set CONTACT and DUE at the top of tools/lcplc/rfq_package.py and run it again,
and sign an NDA with the vendor.
