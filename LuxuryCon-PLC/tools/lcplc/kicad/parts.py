"""Part library of the KiCad schematics: one entry per part, with every pin.

Pin text: "number[,number] name type" separated by ";", left side | right side.
Types: i input, o output, b bidirectional, t tri-state, c open collector/drain, p passive, w power input, W power output, n not connected inside.
Evidence: READ (maker document opened, page in RE-10), EXTRACT (distributor page), CODE RULE (order code built by the maker's rule),
NOT VERIFIED (order code or pinout from memory: check before ordering), TBD (part not chosen).
"""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "calc"))
import pinplan as PP  # noqa: E402

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "order_codes.json"), encoding="utf-8") as _f:
    CODES = json.load(_f)["parts"]


def evidence(mpn, ev):
    """Order codes found in the assembler's parts catalogue (order_codes.json) get the label EXTRACT instead of NOT VERIFIED or CODE RULE."""
    if mpn not in CODES:
        return ev
    for a, b in (("order code NOT VERIFIED", "order code EXTRACT (catalogue 2026-12-17)"), ("NOT VERIFIED (code rule)", "EXTRACT (catalogue 2026-12-17)"), ("CODE RULE (Yageo RC, EXTRACT)", "EXTRACT (catalogue 2026-12-17)"),
                 ("NOT VERIFIED", "EXTRACT (catalogue 2026-12-17); data sheet not opened")):
        if a in ev:
            return ev.replace(a, b, 1)
    return ev

TI = "https://www.ti.com/lit/ds/symlink/"
P = {}


def ic(name, pins, mfr, mpn, fp, ds="", ev="NOT VERIFIED", second="none", desc="", prefix="U", value=None, width=None):
    if name in P and P[name]["pins"] != pins:
        raise RuntimeError(f"symbol {name} defined twice with different pins")
    P[name] = dict(name=name, pins=pins, mfr=mfr, mpn=mpn, fp=fp, ds=ds, ev=evidence(mpn, ev), second=second, desc=desc, prefix=prefix, value=value or mpn, width=width)


SO8, SO16, QS16 = "Package_SO:SOIC-8_3.9x4.9mm_P1.27mm", "Package_SO:SOIC-16_3.9x9.9mm_P1.27mm", "Package_SO:SSOP-16_3.9x4.9mm_P0.635mm"
T23, T235, T236 = "Package_TO_SOT_SMD:SOT-23", "Package_TO_SOT_SMD:SOT-23-5", "Package_TO_SOT_SMD:SOT-23-6"

# ------------------------------------------------------------------ power
ic("TPS26600PWP", "1,2 IN w; 3 UVLO i; 5 OVP i; 6 MODE i; 7 SHDN i; 12 dVdT p; 9 GND w | 15,16 OUT W; 14 FLT c; 10 IMON o; 11 ILIM p; 8,17 RTN p; 4,13 NC n",
   "TI", "TPS26600PWPR", "Package_SO:HTSSOP-16-1EP_4.4x5mm_P0.65mm_EP3.4x5mm", TI + "tps2660.pdf", "READ SLVSDG2G p.4-8, 21-25, RE-10", desc="eFuse 60 V")
ic("LM74700DBV", "6 ANODE p; 3 EN i; 1 VCAP p; 2 GND w | 4 CATHODE p; 5 GATE o", "TI", "LM74700QDBVRQ1", T236, TI + "lm74700-q1.pdf", "READ p.3, 5, RE-10", desc="Ideal diode controller")
BUCK = "2,10 VIN w; 9 EN i; 5 VCC p; 6 AGND w; 1,11 PGND w | 4 BOOT p; 12 SW o; 3 NC p; 7 FB i; 8 PG c"
ic("LMR36015A", BUCK, "TI", "LMR36015ARNXR", "LC_PLC:VQFN-HR-12_RNX_2x3mm", TI + "lmr36015.pdf", "READ, RE-10", desc="Buck 60 V 1.5 A 400 kHz")
ic("LMR36006B", BUCK, "TI", "LMR36006BRNXR", "LC_PLC:VQFN-HR-12_RNX_2x3mm", TI + "lmr36006.pdf", "READ, RE-10", desc="Buck 60 V 0.6 A 1 MHz")
ic("TLV3011DBV", "3 IN+ i; 4 IN- i; 5 REF o | 6 V+ w; 1 OUT c; 2 V- w", "TI", "TLV3011AIDBVR", T236, TI + "tlv3011.pdf", "READ, RE-10", desc="Comparator with 1.242 V reference")
ic("IRM-30-24", "L AC/L p; N AC/N p | +V +V W; -V -V p", "MEAN WELL", "IRM-30-24", "LC_PLC:IRM-30_THT", "https://www.meanwell.com/Upload/PDF/IRM-30/IRM-30-SPEC.PDF", "READ, RE-08 / RE-10", desc="AC/DC 24 V 30 W", prefix="PS")
ic("IRM-60-24", "L AC/L p; N AC/N p | +V +V W; -V -V p", "MEAN WELL", "IRM-60-24", "LC_PLC:IRM-60_THT", "https://www.meanwell.com/Upload/PDF/IRM-60/IRM-60-SPEC.PDF", "READ, RE-09 / RE-10", desc="AC/DC 24 V 60 W", prefix="PS")
ic("REF3030", "1 IN w; 3 GND w | 2 OUT W", "TI", "REF3030AIDBZR", T23, TI + "ref3030.pdf", "READ SBVS032F p.1-8, RE-10", desc="3.0 V reference")
ic("DMP6110SSS", "4 G i | 1,2,3 S p; 5,6,7,8 D p", "Diodes Inc.", "DMP6110SSS-13", SO8, "https://www.diodes.com/assets/Datasheets/DMP6110SSS.pdf", "READ voltage limits (RE-10); pinout standard SO-8", desc="P-MOSFET 60 V", prefix="Q")
ic("CSD19533Q5A", "4 G i | 1,2,3 S p; 5,6,7,8,9 D p", "TI", "CSD19533Q5A", "LC_PLC:VSONP-8_DQJ_5x6mm", TI + "csd19533q5a.pdf", "READ, RE-10", desc="N-MOSFET 100 V", prefix="Q")
ic("MMBTA06", "1 B i | 3 C p; 2 E p", "onsemi", "MMBTA06LT1G", T23, "https://www.onsemi.com/pdf/datasheet/mmbta05lt1-d.pdf", "READ rev 10 p.1, RE-10", second="Diodes Inc. MMBTA06-7-F", desc="NPN 80 V", prefix="Q")
ic("NTF3055L108", "1 G i | 2,4 D p; 3 S p", "onsemi", "NTF3055L108T1G", "Package_TO_SOT_SMD:SOT-223", "", "READ gate data (RE-10); pinout standard SOT-223", desc="N-MOSFET 60 V logic level", prefix="Q")
ic("2N7002K", "1 G i | 3 D p; 2 S p", "onsemi", "2N7002KT1G", T23, "https://www.onsemi.com/pdf/datasheet/2n7002k-d.pdf", "READ rev 15 p.1, RE-10", second="Nexperia 2N7002,215", desc="N-MOSFET 60 V small signal", prefix="Q")
ic("BAV199", "1 A1 p | 3 K1A2 p; 2 K2 p", "Nexperia", "BAV199,215", T23, "", second="onsemi BAV199LT1G", desc="Dual low-leakage diode, series", prefix="D")
ic("VGSOT36C", "1 K1 p; 2 K2 p | 3 A p", "Vishay", "VGSOT36C-G3-08", T23, "", "EXTRACT (catalogue data); pinout as GSOT36C, RE-10", desc="TVS 36 V, two lines", prefix="D")
ic("SM712", "1 IO1 p; 2 IO2 p | 3 GND p", "Semtech", "SM712.TCT", T23, "https://www.lcsc.com/datasheet/lcsc_datasheet_1808032011_SEMTECH-SM712-TCT_C12067.pdf", "READ p.1, RE-10", second="Littelfuse SM712-02HTG", desc="RS-485 TVS -7/+12 V", prefix="D")
ic("NUP2105L", "1 IO1 p; 2 IO2 p | 3 GND p", "onsemi", "NUP2105LT1G", T23, "https://www.onsemi.com/pdf/datasheet/nup2105l-d.pdf", "READ rev 5 p.1, RE-10", second="Nexperia PESD2CAN,215", desc="CAN bus TVS", prefix="D")

# ------------------------------------------------------------------ isolation, ports
ic("ISO1212", "16 SENSE1 p; 15 IN1 p; 14 FGND1 p; 13 SUB1 n; 11 SENSE2 p; 10 IN2 p; 9 FGND2 p; 12 SUB2 n | 2 VCC1 w; 3 EN i; 4 OUT1 t; 5 OUT2 t; 1,8 GND1 w; 6,7 NC n",
   "TI", "ISO1212DBQR", QS16, TI + "iso1212.pdf", "READ SLLSEY7G, RE-10", second="2 x TI ISO1211 (other footprint, DP-04)", desc="Isolated 24 V input, 2 channels", width=30.48)
ic("ISO7740F", "1 VCC1 w; 3 INA i; 4 INB i; 5 INC i; 6 IND i; 7 NC n; 2,8 GND1 w | 16 VCC2 w; 14 OUTA t; 13 OUTB t; 12 OUTC t; 11 OUTD t; 10 EN2 i; 9,15 GND2 w",
   "TI", "ISO7740FDBQR", QS16, TI + "iso7740.pdf", "READ SLLSEP4, RE-10", desc="Isolator 4/0, default low", width=30.48)
P41 = "1 VCC1 w; 3 INA i; 4 INB i; 5 INC i; 6 OUTD t; 7 EN1 i; 2,8 GND1 w | 16 VCC2 w; 14 OUTA t; 13 OUTB t; 12 OUTC t; 11 IND i; 10 EN2 i; 9,15 GND2 w"
ic("ISO7741", P41, "TI", "ISO7741DBQR", QS16, TI + "iso7741.pdf", "READ SLLSEP4, RE-10", desc="Isolator 3/1, default high", width=30.48)
ic("ISO7741F", P41, "TI", "ISO7741FDBQR", QS16, TI + "iso7741.pdf", "READ SLLSEP4, RE-10", desc="Isolator 3/1, default low", width=30.48)
ic("ISO7721F", "1 VCC1 w; 3 INB i; 2 OUTA o; 4 GND1 w | 8 VCC2 w; 6 OUTB o; 7 INA i; 5 GND2 w", "TI", "ISO7721FDR", SO8, TI + "iso7721.pdf", "READ p.6, RE-10", desc="Isolator 1/1, default low", width=30.48)
ic("ISOW1412", "1 VIO w; 2 D i; 4 R t; 3 DE i; 5 ~{RE} i; 8 EN/~{FLT} b; 7 OUT o; 9 VDD w; 6 GNDIO w; 10 GND1 w | 12 VISOOUT W; 16 VISOIN w; 13 MODE i; 14 IN i; 20 A i; 19 B i; 17 Y o; 18 Z o; 11 GND2 p; 15 GISOIN p",
   "TI", "ISOW1412DFMR", "LC_PLC:SOIC-20W_DFM", TI + "isow1412.pdf", "READ p.5, 38, 41, RE-10", desc="Isolated RS-485 with DC/DC", width=33.02)
ic("TCAN1462", "1 TXD i; 4 RXD o; 8 STB i; 5 VIO w; 3 VCC w; 2 GND w | 7 CANH b; 6 CANL b", "TI", "TCAN1462VDRQ1", SO8, TI + "tcan1462-q1.pdf", "READ, RE-10", desc="CAN FD transceiver")
ic("TPD2E2U06", "3 IO1 p; 5 IO2 p | 4 GND p; 1,2 NC n", "TI", "TPD2E2U06DRLR", "Package_TO_SOT_SMD:SOT-553", TI + "tpd2e2u06.pdf", "READ, RE-10", desc="USB ESD protection")

# ------------------------------------------------------------------ outputs
ic("DRV8844", "16 nRESET i; 17 nSLEEP i; 27 IN1 i; 26 EN1 i; 25 IN2 i; 24 EN2 i; 23 IN3 i; 22 EN3 i; 21 IN4 i; 20 EN4 i; 18 nFAULT c; 15 V3P3OUT p; 19 LGND w | 4,11 VM w; 3 VCP p; 1 CP1 p; 2 CP2 p; 5 OUT1 o; 7 OUT2 o; 8 OUT3 o; 10 OUT4 o; 6 SRC12 p; 9 SRC34 p; 14,28,29 VNEG w; 12,13 NC n",
   "TI", "DRV8844PWPR", "Package_SO:HTSSOP-28-1EP_4.4x9.7mm_P0.65mm_EP2.85x5.4mm", TI + "drv8844.pdf", "READ SLVSBA2E, RE-10", desc="4 half-bridges 60 V")
ic("TPS274C65AS", "9 SCLK i; 8 SDI i; 7 SDO t; 10 ~{CS} i; 3 DO_EN i; 2 ~{FLT} c; 1 READY c; 28 DSPI i; 29 REG_EN p; 30 ADDCFG p; 6 ISNS p; 4 VDD p; 5,21,41 GND w | 14,15,16,17,34,35,36,37 VS w; 38,39 OUT1 o; 32,33 OUT2 o; 12,13 OUT3 o; 18,19 OUT4 o; 11 RCB3 n; 20 RCB4 n; 31 RCB2 n; 40 RCB1 n; 22 LEDOUT1 n; 23 LEDOUT2 n; 24 LEDOUT3 n; 25 LEDOUT4 n; 26,27 DNC n",
   "TI", "TPS274C65ASRHAR", "LC_PLC:VQFN-40-1EP_RHA_6x6mm_P0.5mm", TI + "tps274c65.pdf", "READ SLVSFZ2C p.4-7, 76-77, RE-10", desc="High-side switch 4 x 72 mohm, SPI", width=33.02)
ic("TPS272C45C", "16 EN1 i; 15 EN2 i; 12 DIA_EN i; 13 SEL i; 14 LATCH i; 10 ~{FLT} c; 11 SNS o; 19 VDD w; 21 ILIM1 p; 20 ILIM2 p; 18 ILIMD p; 17,25 GND w | 8,9,23,24 VS w; 1,2,3 OUT1 o; 5,6,7 OUT2 o; 4,22 NC n",
   "TI", "TPS272C45CRHFR", "LC_PLC:VQFN-24-1EP_RHF_4x5mm_P0.5mm", TI + "tps272c45.pdf", "READ SLVSF24C p.3-7, 20, 52, RE-10", desc="High-side switch 2 x 45 mohm")
ic("TPL7407L", "1 IN1 i; 2 IN2 i; 3 IN3 i; 4 IN4 i; 5 IN5 i; 6 IN6 i; 7 IN7 i; 8 GND w | 9 COM w; 16 OUT1 c; 15 OUT2 c; 14 OUT3 c; 13 OUT4 c; 12 OUT5 c; 11 OUT6 c; 10 OUT7 c",
   "TI", "TPL7407LDR", SO16, TI + "tpl7407l.pdf", "READ SLRS066D, RE-10", desc="7 low-side drivers")
ic("74HC595", "14 SER i; 11 SRCLK i; 12 RCLK i; 10 ~{SRCLR} i; 13 ~{OE} i; 16 VCC w; 8 GND w | 15 QA t; 1 QB t; 2 QC t; 3 QD t; 4 QE t; 5 QF t; 6 QG t; 7 QH t; 9 QH' o",
   "TI", "SN74HC595DR", SO16, TI + "sn74hc595.pdf", "READ, RE-10", second="Nexperia 74HC595D,118", desc="Shift register")
ic("74LVC1G04", "2 A i; 5 VCC w | 4 Y o; 3 GND w; 1 NC n", "TI", "SN74LVC1G04DBVR", T235, TI + "sn74lvc1g04.pdf", "READ, RE-10", second="Nexperia 74LVC1G04GV,125", desc="Inverter")
ic("FINDER-34.51", "A1 A1 p; A2 A2 p | 11 11 p; 14 14 p; 12 12 p", "Finder", "34.51.7.024.0010", "LC_PLC:Relay_SPDT_Finder_34.51_Vertical", "https://cdn.findernet.com/app/uploads/S34EN.pdf", "READ, RE-08 / RE-10", desc="Relay 24 V DC, 6 A", prefix="K", value="34.51.7.024")
ic("TCA9555", "22 SCL i; 23 SDA b; 1 ~{INT} c; 21 A0 i; 2 A1 i; 3 A2 i; 24 VCC w; 12 GND w | " + "; ".join(f"{4 + i} P0{i} b" for i in range(8)) + "; " + "; ".join(f"{13 + i} P1{i} b" for i in range(8)),
   "TI", "TCA9555PWR", "Package_SO:TSSOP-24_4.4x7.8mm_P0.65mm", TI + "tca9555.pdf", "READ, RE-10", second="NXP PCA9555PW,118", desc="16-bit I2C expander")

# ------------------------------------------------------------------ analog
ic("TLV9062", "3 IN1+ i; 2 IN1- i; 5 IN2+ i; 6 IN2- i; 4 V- w | 1 OUT1 o; 7 OUT2 o; 8 V+ w", "TI", "TLV9062IDR", SO8, TI + "tlv9062.pdf", "READ p.6, RE-10", desc="Dual op-amp RRIO")

# ------------------------------------------------------------------ CPU board
ic("W25Q128JV", "1 ~{CS} i; 6 CLK i; 5 DI/IO0 b; 2 DO/IO1 b; 3 ~{WP}/IO2 b; 7 ~{HOLD}/IO3 b | 8 VCC w; 4 GND w", "Winbond", "W25Q128JVSIQ", "Package_SO:SOIC-8_5.3x5.3mm_P1.27mm", "https://www.lcsc.com/datasheet/lcsc_datasheet_1811142111_Winbond-Elec-W25Q128JVSIQ_C97521.pdf", "READ rev J p.6, RE-10", desc="QSPI flash 128 Mbit")
ic("FM25V02A", "1 ~{CS} i; 6 SCK i; 5 SI i; 2 SO t; 3 ~{WP} i; 7 ~{HOLD} i | 8 VDD w; 4 VSS w", "Infineon", "FM25V02A-G", SO8, "", "READ 001-90865 rev E p.3, RE-10", desc="SPI FRAM 256 Kbit")
ic("ATECC608C", "6 SCL i; 5 SDA b | 8 VCC w; 4 GND w; 1,2,3,7 NC n", "Microchip", "ATECC608C-SSHDA-T", SO8, "", desc="Secure element")
ic("TPS3430", "1 VDD1 w; 10 VDD2 w; 7 WDI i; 3 SET0 i; 6 SET1 i; 2 CWD p; 4 CRST p | 8 ~{WDO} c; 9 NC n; 5,11 GND w", "TI", "TPS3430WDRCR", "Package_SON:VSON-10-1EP_3x3mm_P0.5mm_EP1.65x2.4mm", TI + "tps3430.pdf", "READ p.3-16, RE-10", desc="Window watchdog")
ic("74LVC1G11", "1 A i; 3 B i; 6 C i | 5 VCC w; 4 Y o; 2 GND w", "TI", "SN74LVC1G11DBVR", T236, TI + "sn74lvc1g11.pdf", "READ, RE-10", second="Nexperia 74LVC1G11GV,125", desc="3-input AND")
ic("TLC5925", "2 SDI i; 3 CLK i; 4 LE(ED1) i; 21 ~{OE}(ED2) i; 23 R-EXT p; 24 VDD w; 1 GND w; 22 SDO o | " + "; ".join(f"{5 + i} OUT{i} c" for i in range(16)), "TI", "TLC5925IPWR", "Package_SO:TSSOP-24_4.4x7.8mm_P0.65mm", TI + "tlc5925.pdf", "READ SLVS765B, RE-10", desc="16-channel LED sink")
ic("KSZ8863RLL", "16 SMTXEN3 i; 20 SMTXD30 i; 19 SMTXD31 i; 18 SMTXD32 b; 17 SMTXD33/EN_REFCLKO_3 b; 24 SMTXER3 i; 25 SMRXDV3 b; 29 SMRXD30 b; 28 SMRXD31 b; 27 SMRXD32 b; 26 SMRXD33/REFCLKO_3 b; 23 SMTXC3/REFCLKI_3 b; 30 SMRXC3 b; 33 SCOL3 b; 34 SCRS3 b; 36 SCL_MDC b; 37 SDA_MDIO b; 38 SPIQ b; 39 SPISN i; 35 INTRN c; 47 RSTN i; 14 X1 i; 15 X2 o; 13 NC n"
   " | 4 TXP1 b; 3 TXM1 b; 2 RXP1 b; 1 RXM1 b; 12 TXP2 b; 11 TXM2 b; 9 RXP2 b; 8 RXM2 b; 44 P1LED0 b; 43 P1LED1 b; 46 P2LED0 b; 45 P2LED1 b; 48 FXSD1 i; 6 ISET p; 5 VDDA_3.3 w; 22,40 VDDIO w; 42 VDDCO W; 32 VDDC w; 7 VDDA_1.8 w; 10 AGND w; 21,31,41 GND w",
   "Microchip", "KSZ8863RLLI", "Package_QFP:LQFP-48_7x7mm_P0.5mm", "https://ww1.microchip.com/downloads/en/DeviceDoc/00002335C.pdf", "READ Micrel rev 1.5 and Microchip checklist DS00003048B, RE-10", desc="3-port Ethernet switch", width=45.72)
ic("TMJD4012BENL", "1 TD+ p; 2 TCT p; 3 TD- p; 4 RD+ p; 5 RCT p; 6 RD- p | 9 YEL_A p; 10 YEL_K p; 11 GRN_A p; 12 GRN_K p; 7 NC n; 8 CHGND p; SH SHIELD p", "Taoglas", "TMJD4012BENL", "LC_PLC:RJ45_Taoglas_TMJD4012BENL_Vertical", "https://www.taoglas.com/datasheets/TMJD4012BENL.pdf", "READ, RE-10", desc="Vertical RJ45 with magnetics", prefix="X")
ic("USB4235", "A4,A9,B4,B9 VBUS p; A5 CC1 p; B5 CC2 p; A6,B6 D+ p; A7,B7 D- p; A8 SBU1 p; B8 SBU2 p | A1,A12,B1,B12 GND p; SH SHIELD p", "GCT", "USB4235-03-C", "LC_PLC:USB_C_Receptacle_GCT_USB4235_Vertical", "https://farnell.com/datasheets/4415016.pdf", "READ drawing rev A 2024-08-21, RE-10", desc="Vertical USB-C, USB 2.0, 16 pins", prefix="X")
ic("DM3AT", "1 DAT2 p; 2 DAT3 p; 3 CMD p; 5 CLK p; 7 DAT0 p; 8 DAT1 p | 4 VDD p; 6 VSS p; 10 DET_A p; 9 DET_B p; 11 SHIELD p", "Hirose", "DM3AT-SF-PEJM5", "Connector_Card:microSD_HC_Hirose_DM3AT-SF-PEJM5", "https://www.lcsc.com/datasheet/lcsc_datasheet_2410121938_HRS-Hirose-DM3AT-SF-PEJM5_C114218.pdf", "READ 2017.1 p.2-3, RE-10", desc="microSD, push-push, card detect", prefix="X")
ic("JS102011", "2 COM p | 1 A p; 3 B p", "C&K", "JS102011SCQN", "LC_PLC:SW_SPDT_CK_JS102011SCQN_Vertical", "https://wmsc.lcsc.com/wmsc/upload/file/pdf/v2/lcsc/2304140030_C-K-JS102011SCQN_C221661.pdf", "READ drawing p.I-53, RE-10", desc="Slide switch, vertical, 1 pole 2 positions", prefix="S")
ic("TC2030", "1 VCC p; 3 nRST p; 5 GND p | 2 SWDIO p; 4 SWCLK p; 6 SWO p", "Tag-Connect", "TC2030-IDC (pads only)", "Connector:Tag-Connect_TC2030-IDC-NL_2x03_P1.27mm_Vertical", "https://www.tag-connect.com", desc="Debug pads, no part fitted", prefix="J")


def _mcu():
    """U10 in four units: ports from ST's pin data (tools/lcplc/pins), supply pins READ in the data sheet."""
    io = {}
    for nm, (pos, sig) in PP.load("ZI").items():
        io[nm.split("-")[0].split("(")[0]] = pos
    def side(pl):
        return "; ".join(f"{io[p]} {p} b" for p in pl)
    ports = {c: sorted((p for p in io if p[1] == c), key=lambda p: int(p[2:])) for c in "ABCDEFGH"}
    assert sum(map(len, ports.values())) == 112, {k: len(v) for k, v in ports.items()}
    pw = ("6 VBAT w; 33 VDDA w; 32 VREF+ w; 106 VDDUSB w; 121 VDDIO2 w; " + "; ".join(f"{n} VDD w" for n in (17, 30, 39, 52, 62, 72, 84, 95, 108, 131, 144)) + "; 70,142 VCAP p"
          " | 25 NRST b; 138 BOOT0 i; " + side(ports["H"]) + "; 31 VSSA w; " + "; ".join(f"{n} VSS w" for n in (16, 38, 51, 61, 71, 83, 94, 107, 120, 130, 143)))
    return [side(ports["A"]) + " | " + side(ports["B"]), side(ports["C"]) + " | " + side(ports["D"]),
            side(ports["E"] + ports["F"][:8]) + " | " + side(ports["F"][8:] + ports["G"]), pw]


ic("STM32H563ZIT6", _mcu(), "ST", "STM32H563ZIT6", "Package_QFP:LQFP-144_20x20mm_P0.5mm", "https://www.st.com/resource/en/datasheet/stm32h563zi.pdf", "READ data sheet, AN5711 and ST pin data, RE-10", desc="MCU Cortex-M33 250 MHz, 2 MB", width=40.64)


# ------------------------------------------------------------------ connectors: n pins, named per use
def conn(name, pins, mfr, mpn, fp, ev="TBD", desc="", prefix="X", second="none", ds=""):
    ic(name, pins, mfr, mpn, fp, ds, ev, second, desc, prefix, value=name)


# ------------------------------------------------------------------ two-pin parts: value text -> (mfr, mpn, footprint, second source, evidence)
def r_code(v):
    """Yageo RC order code, 1 %: RC0603FR-0711K8L."""
    s = v.upper()
    for u in "RKM":
        if u in s:
            a, _, b = s.partition(u)
            if "." in a:
                i, f = a.split(".")
                return f"{i}{u}{f.rstrip('0')}"
            return a + u + b
    raise ValueError(v)


def resistor(v, size="0603"):
    if v == "0R":
        return ("Yageo", f"RC{size}JR-070RL", f"Resistor_SMD:R_{size}_{SZ[size]}Metric", "any 0 ohm link", "CODE RULE (Yageo RC, EXTRACT)")
    return ("Yageo", f"RC{size}FR-07{r_code(v)}L", f"Resistor_SMD:R_{size}_{SZ[size]}Metric", "any 1 % thick film, same size", "CODE RULE (Yageo RC, EXTRACT)")


SZ = {"0603": "1608", "0805": "2012", "1206": "3216", "1210": "3225", "1812": "4532", "2512": "6332"}
RS = {  # special resistors
    "1k MELF": ("Vishay", "MMA02040C1001FB300", "Diode_SMD:D_MiniMELF", "Vishay MMA 0204 1k 1 % (other packing)", "READ pulse graph (RE-10); order code NOT VERIFIED"),
    "47R 2512": ("Vishay", "CRCW251247R0FKEGHP", "Resistor_SMD:R_2512_6332Metric", "pulse-proof 2512 thick film, 1 W or more", "NOT VERIFIED; pulse curve to check"),
    "250R 0.1% 0.5W": ("Yageo", "RT2010BKD07250RL", "Resistor_SMD:R_2010_5025Metric", "any 250 R, 0.1 %, 25 ppm/K, 0.5 W, 2010", "READ RT series p.4-6, RE-10"),
    "33.2k 0.1%": ("Yageo", "RT0603BRD0733K2L", "Resistor_SMD:R_0603_1608Metric", "any 0.1 %, 25 ppm/K thin film", "NOT VERIFIED (code rule)"),
    "12.1k 0.1%": ("Yageo", "RT0603BRD0712K1L", "Resistor_SMD:R_0603_1608Metric", "any 0.1 %, 25 ppm/K thin film", "NOT VERIFIED (code rule)"),
    "10k 0.1%": ("Yageo", "RT0603BRD0710KL", "Resistor_SMD:R_0603_1608Metric", "any 0.1 %, 25 ppm/K thin film", "NOT VERIFIED (code rule)"),
    "120R 1206": resistor("120R", "1206"), "681R 0805": resistor("681R", "0805"), "357R 0805": resistor("357R", "0805"), "10k 0805": resistor("10k", "0805"), "22k 0805": resistor("22k", "0805"),
    "4.7k 0805": resistor("4.7k", "0805"), "100k 0805": resistor("100k", "0805"), "130k 0805": resistor("130k", "0805"),
}
_c = lambda code, size, mfr="Yageo", second="Murata / Samsung, same value, size, voltage, dielectric": (mfr, code, f"Capacitor_SMD:C_{size}_{SZ[size]}Metric", second, "NOT VERIFIED")
CS = {
    "100n 50V": _c("CC0603KRX7R9BB104", "0603"), "100n 100V": _c("CC0603KRX7R0BB104", "0603"), "10n 50V": _c("CC0603KRX7R9BB103", "0603"), "10n 100V": _c("CC0603KRX7R0BB103", "0603"),
    "1n 50V": _c("CC0603KRX7R9BB102", "0603"), "4.7n 100V": _c("CC0603KRX7R0BB472", "0603"), "22n 100V": _c("CC0603KRX7R0BB223", "0603"), "47n 50V": _c("CC0603KRX7R9BB473", "0603"),
    "470n 25V": _c("CC0603KRX7R8BB474", "0603"), "220n 100V": _c("CC0805KKX7R0BB224", "0805"), "1u 25V": _c("CL10B105KA8NNNC", "0603", "Samsung", "Murata / TDK, same value"),
    "2.2u 25V": _c("CL21B225KAFNNNE", "0805", "Samsung", "Murata / TDK, same value"), "10u 25V": _c("CL21A106KAYNNNE", "0805", "Samsung", "Murata / TDK, same value"),
    "22u 16V": _c("CL32B226KOJNNNE", "1210", "Samsung", "Murata / TDK, same value"), "4.7u 100V": _c("GRM32DC72A475KE01L", "1210", "Murata", "TDK / Samsung, same value"),
    "1u 100V": _c("GRM31CR72A105KA01L", "1206", "Murata", "TDK / Samsung, same value"), "4.7n 2kV": _c("CC1812KKX7RDBB472", "1812"),
    "20p 50V": _c("CC0603JRNPO9BN200", "0603"), "10p 50V": _c("CC0603JRNPO9BN100", "0603"), "12p 50V": _c("CC0603JRNPO9BN120", "0603"), "18p 50V": _c("CC0603JRNPO9BN180", "0603"), "100p 50V": _c("CC0603JRNPO9BN101", "0603"),
}
ELKO = {
    "220u 35V": ("Panasonic", "EEU-FR1V221", "Capacitor_THT:CP_Radial_D8.0mm_P3.50mm", "Nichicon / Rubycon, 105 C low ESR", "READ FR table, RE-10"),
    "470u 35V": ("Panasonic", "EEU-FR1V471", "Capacitor_THT:CP_Radial_D10.0mm_P5.00mm", "Nichicon / Rubycon, 105 C low ESR", "READ FR table, RE-10"),
    "820u 35V": ("Panasonic", "EEU-FR1V821L", "Capacitor_THT:CP_Radial_D10.0mm_P5.00mm", "Nichicon / Rubycon, 105 C low ESR, 10 x 25 mm", "READ FR table: 10 x 25 mm, 18 mohm, 2.47 A, RE-10"),
    "100u 50V": ("Panasonic", "EEU-FR1H101", "Capacitor_THT:CP_Radial_D8.0mm_P3.50mm", "Nichicon / Rubycon, 105 C low ESR", "READ FR table, RE-10"),
    "RTC backup 3.3V": ("TBD", "TBD", "LC_PLC:RTC_Backup_Coin", "ML-type coin cell or 85 C supercap", "TBD. Candidate Panasonic EECRG0V105V is discontinued and rated from -25 C (EXTRACT). Decision DP-15"),
}
_d = lambda mfr, mpn, fp, second="none", ev="NOT VERIFIED": (mfr, mpn, fp, second, ev)
DI = {  # polarised two-pin: pin 1 = K, pin 2 = A (KiCad diode footprints)
    "SS26 60V 2A": _d("onsemi", "SS26T3G", "Diode_SMD:D_SMB", "Vishay SS26-E3/52T"), "SS16 60V 1A": _d("onsemi", "SS16T3G", "Diode_SMD:D_SMA", "Vishay SS16-E3/61T"),
    "BAT54": _d("Diodes Inc.", "BAT54W-7-F", "Diode_SMD:D_SOT-323", "Nexperia BAT54W"), "BAT54H": _d("onsemi", "BAT54HT1G", "Diode_SMD:D_SOD-323", "Nexperia BAT54J"),
    "BZT52C9V1": _d("Diodes Inc.", "BZT52C9V1-7-F", "Diode_SMD:D_SOD-123", "onsemi MMSZ5239BT1G"),
    "SMBJ33A": _d("Littelfuse", "SMBJ33A", "Diode_SMD:D_SMB", "Vishay SMBJ33A-E3/52", "READ clamp data (RE-10)"), "SMBJ26A": _d("Littelfuse", "SMBJ26A", "Diode_SMD:D_SMB", "Vishay SMBJ26A-E3/52", "READ clamp data (RE-10)"),
    "SMAJ33CA": _d("Littelfuse", "SMAJ33CA", "Diode_SMD:D_SMA", "Vishay SMAJ33CA-E3/61"),
    "LED green": _d("Wurth", "150060GS75000", "LED_SMD:LED_0603_1608Metric", "any 0603, same colour"), "LED yellow": _d("Wurth", "150060YS75000", "LED_SMD:LED_0603_1608Metric", "any 0603, same colour"),
    "LED red": _d("Wurth", "150060RS75000", "LED_SMD:LED_0603_1608Metric", "any 0603, same colour"), "LED blue": _d("Wurth", "150060BS75000", "LED_SMD:LED_0603_1608Metric", "any 0603, same colour"),
}
MISC = {  # L, FB, F, RV, Y
    "10u 4A": _d("Bourns", "SRP6540-100M", "LC_PLC:L_Bourns_SRP6540", "any shielded 10 uH, Isat 4 A, 80 mohm, same pads", "READ series table, RE-10"),
    "15u 1.8A": _d("Bourns", "SRN5040TA-150M", "LC_PLC:L_Bourns_SRN5040TA", "any shielded 15 uH, Isat 1.8 A, 80 mohm, same pads", "READ series table, RE-10"),
    "FB 600R": _d("Murata", "BLM18AG601SN1D", "Inductor_SMD:L_0603_1608Metric", "any 600 R at 100 MHz, 0603"), "FB 330R": _d("Murata", "BLM15EX331SN1D", "Inductor_SMD:L_0402_1005Metric", "none", "READ name in ISOW1412 sheet p.41"),
    "3.15AT 250V": _d("Schurter", "3403.0171.24", "LC_PLC:Fuse_Schurter_UMT250", "none", "READ, RE-10"), "5AT 125VDC": _d("Schurter", "3403.0173.24", "LC_PLC:Fuse_Schurter_UMT250", "none", "READ, RE-10"),
    "S14K275": _d("TDK", "B72214S0271K101", "Varistor:RV_Disc_D15.5mm_W5mm_P7.5mm", "Littelfuse V14E275P", "READ, RE-10"),
    "25MHz CL10": _d("ECS", "ECS-250-10-33B-CWN-TR", "Crystal:Crystal_SMD_3225-4Pin_3.2x2.5mm", "any 3225, CL 10 pF, 40 R or less, -40 to 85 C", "READ ECS-33B rev 2019: +/-25 ppm, 40 R, RE-10"),
    "32.768kHz CL7": _d("Abracon", "ABS07-32.768KHZ-7-T", "Crystal:Crystal_SMD_3215-2Pin_3.2x1.5mm", "any 3215, CL 7 pF, 70 k or less", "EXTRACT: 7 pF, 70 k, 20 ppm, -40 to 85 C"),
    "DIP 1": _d("Nidec Copal", "CHS-01TB", "Button_Switch_SMD:SW_DIP_SPSTx01_Slide_Copal_CHS-01B_W7.62mm_P1.27mm", "CHS-01B (tube)", "READ CHS series p.2-7, RE-10"),
}


def two(kind, v):
    """(mfr, mpn, footprint, second, evidence) of a two-pin part; kind R, C, CP, D, TVS, Z, LED, L, FB, F, RV, SW."""
    if kind == "R":
        r = RS.get(v) or resistor(v)
        return (*r[:4], evidence(r[1], r[4]))
    r = {"C": CS, "CP": ELKO}.get(kind, DI if kind in ("D", "TVS", "Z", "LED", "TVSB") else MISC)[v]
    return (*r[:4], evidence(r[1], r[4]))
