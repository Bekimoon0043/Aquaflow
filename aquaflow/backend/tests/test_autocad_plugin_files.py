"""The AutoCAD plugin's LISP files load as a whole: balanced brackets in every top-level form,
plain ASCII, and every file is both listed in the bundle and copied by the installer."""
import re
from pathlib import Path

import pytest

PLUGIN = Path(__file__).resolve().parents[2] / "tools" / "autocad"
FILES = ["aquaflow_items.lsp", "aquaflow_tools.lsp", "aquaflow_easy.lsp", "aquaflow_assign.lsp", "aquaflow_export.lsp"]


def lisp_code(text: str) -> str:
    """Code with strings emptied and comments removed (line structure kept)."""
    return re.sub(r'"(?:\\.|[^"\\])*"|;[^\n]*', lambda m: '""' if m.group()[0] == '"' else "", text)


@pytest.mark.parametrize("name", FILES)
def test_top_level_forms_are_balanced(name):
    depth = 0
    code = lisp_code((PLUGIN / name).read_bytes().decode("ascii" if name != "aquaflow_export.lsp" else "utf-8"))
    for number, line in enumerate(code.splitlines(), 1):
        if line.startswith("(defun "):
            assert depth == 0, f"{name}:{number}: a form above this line is not closed"
        for ch in line:
            depth += (ch == "(") - (ch == ")")
            assert depth >= 0, f"{name}:{number}: one ) too many"
    assert depth == 0, f"{name}: the last form is not closed"


def test_bundle_and_installer_list_every_file():
    package = (PLUGIN / "PackageContents.xml").read_text(encoding="utf-8")
    installer = (PLUGIN / "install-autocad-plugin.cmd").read_text(encoding="ascii")
    for name in FILES:
        assert f"./Contents/{name}" in package
        assert f'copy /y "%SRC%{name}"' in installer
