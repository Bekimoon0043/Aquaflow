"""LC-C60 compact controller: bill of materials, main parts (PROPOSED, rev P2). Everything comes from compact_bom.py and the schematic data.

Usage: python c60_bom.py <out_dir>  -> BOM-LC-C60R.csv, BOM-LC-C60T.csv
"""
import os
import sys

import compact_bom as CB

bom = CB.bom

if __name__ == "__main__":
    CB.write(os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "02_Hardware_Engineering", "BOM")), ("LC-C60R", "LC-C60T"))
