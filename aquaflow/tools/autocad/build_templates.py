"""Build the AquaFlow AutoCAD template and example drawings with AutoCAD's console.

    python tools/autocad/build_templates.py ["C:/Program Files/Autodesk/AutoCAD 2024/accoreconsole.exe"]

Writes next to this file:
    AquaFlow-Template.dwg / .dwt        millimetres, site + family layers, the AF_FIXTURE block
    AquaFlow-Template-AllLayers.dwg     the same plus one layer for every catalogue item
    AquaFlow-Example.dwg / .dxf         a small fountain drawn with the plugin (basin, island,
                                        depth zone, land, pipe, guide and items)

The plugin code is put into the console script itself (not LOADed), so AutoCAD's
SECURELOAD setting does not have to change.
"""
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_CONSOLE = r"C:\Program Files\Autodesk\AutoCAD 2024\accoreconsole.exe"
BS = chr(92)


def lisp_lines(path: Path) -> list:
    """Code lines of a .lsp file without comments or blank lines (a blank line in a
    script would repeat the last command)."""
    out = []
    for line in path.read_text(encoding="utf-8").splitlines():
        res, ins, esc = [], False, False
        for ch in line:
            if ins:
                if esc:
                    esc = False
                elif ch == BS:
                    esc = True
                elif ch == '"':
                    ins = False
            elif ch == '"':
                ins = True
            elif ch == ";":
                break
            res.append(ch)
        s = "".join(res).rstrip()
        if s.strip():
            out.append(s)
    return out


def lisp_path(p: Path) -> str:
    return '"' + str(p).replace(BS, "/") + '"'


def run(console: str, body: list, work: Path) -> str:
    code = lisp_lines(HERE / "aquaflow_items.lsp") + lisp_lines(HERE / "aquaflow_tools.lsp")
    script = ['(setvar "FILEDIA" 0)', '(setvar "CMDDIA" 0)'] + code + body
    scr = work / "build.scr"
    scr.write_text("\r\n".join(script) + "\r\n", encoding="utf-8")
    res = subprocess.run([console, "/s", str(scr), "/l", "en-US"], cwd=work, stdin=subprocess.DEVNULL,
                         capture_output=True, timeout=600)
    return res.stdout.decode("utf-16-le", errors="replace").replace("\0", "")


def save(path: Path) -> list:
    return ['(command "_.ZOOM" "_E")', f'(command "_.SAVEAS" "2018" {lisp_path(path)})']


TEMPLATE = ['(setvar "INSUNITS" 4)', '(setvar "MEASUREMENT" 1)', "(af:make-layers nil)", "(af:ensure-block)",
            '(setvar "CLAYER" "AF-BASIN")']

EXAMPLE = [
    '(setvar "INSUNITS" 4)', "(af:make-layers nil)",
    "(af:add-outline \"AF-BASIN\" '((0 0) (20000 0) (20000 10000) (0 10000)) T '(\"kind=pool\" \"name=Main basin\"))",
    "(af:add-outline \"AF-BASIN-ISLAND\" '((8000 4000) (10000 4000) (10000 6000) (8000 6000)) T nil)",
    "(af:add-outline \"AF-DEPTH-DEEP\" '((1000 1000) (6000 1000) (6000 6000) (1000 6000)) T '(\"kind=depth\" \"zone=deep\" \"depth=1.8\"))",
    "(af:add-outline \"AF-LAND-PAVING\" '((-5000 -5000) (25000 -5000) (25000 -1000) (-5000 -1000)) T nil)",
    "(af:add-outline \"AF-PIPE-SUPPLY-DN65\" '((0 -2000) (10000 -2000) (10000 2000)) nil nil)",
    "(af:add-outline \"AF-GUIDE\" '((2000 8000) (18000 8000)) nil nil)",
    "(af:place-item \"nozzle_geyser\" '(3000 3000 0) 30 nil)",
    "(af:place-item \"nozzle_geyser\" '(4000 3000 0) 0 nil)",
    "(af:place-item \"AF-LGT-UW_RGB_36W\" '(5000 3000 0) 0 \"L-01\")",
    "(af:place-item \"laser_rgb_20w\" '(15000 5000 0) 90 nil)",
    "(af:place-item \"pump_submersible_3kw\" '(18000 9000 0) 0 nil)",
    "(af:place-item \"valve_solenoid_dn25_24v\" '(17000 9000 0) 0 nil)",
    "(entmake '((0 . \"CIRCLE\") (8 . \"AF-FOG-MIST_RING_PRO\") (10 12000.0 2000.0 0.0) (40 . 300.0)))",
    '(princ (strcat "\\nAF_CHECK_PROBLEMS=" (itoa (af:check))))',
]


def main() -> int:
    console = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_CONSOLE
    if not Path(console).exists():
        print(f"AutoCAD console not found: {console}")
        return 1
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        jobs = {
            "AquaFlow-Template.dwg": TEMPLATE,
            "AquaFlow-Template-AllLayers.dwg": TEMPLATE[:2] + ["(af:make-layers T)"] + TEMPLATE[3:],
            "AquaFlow-Example.dwg": EXAMPLE + [f'(command "_.DXFOUT" {lisp_path(work / "AquaFlow-Example.dxf")} "16")'],
        }
        for name, body in jobs.items():
            log = run(console, body + save(work / name), work)
            if not (work / name).exists():
                print(log[-3000:])
                print(f"FAILED: {name}")
                return 1
            if "AF_CHECK_PROBLEMS=" in log and "AF_CHECK_PROBLEMS=0" not in log:
                print(log[-3000:])
                print(f"FAILED: AFCHECK found problems in {name}")
                return 1
            shutil.copyfile(work / name, HERE / name)
            print(f"wrote {name}")
        shutil.copyfile(work / "AquaFlow-Example.dxf", HERE / "AquaFlow-Example.dxf")
        shutil.copyfile(HERE / "AquaFlow-Template.dwg", HERE / "AquaFlow-Template.dwt")
        print("wrote AquaFlow-Example.dxf, AquaFlow-Template.dwt")
    return 0


if __name__ == "__main__":
    sys.exit(main())
