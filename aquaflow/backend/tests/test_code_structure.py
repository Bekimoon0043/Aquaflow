"""
Structure fitness tests: the backend layout rules in docs/STRUCTURE.md, enforced.

These fail when the flat grab-bag layout creeps back: a loose module in backend/, a
module straight in services/, a phase-numbered or *_routes module, a domain-prefixed
module in the engine core, or a lower layer importing the HTTP layer.
"""
import ast
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]

ALLOWED_ROOT_MODULES = {"main.py", "app_state.py", "engine_entry.py", "run.py"}
# Packages below the HTTP layer must never import it (dependency points down).
LOWER_LAYERS = ("engine", "services", "plc", "protocols", "safety", "security",
                "contracts", "schemas", "scheduler", "audio", "license")
# Protocol/vendor-specific code lives in an engine subpackage, not the engine core.
DOMAIN_PREFIXES = ("ican_", "siemens_", "s7_", "fake_", "profinet", "enip_",
                   "controller_", "discovery_", "net_", "network_", "plc_")


def _py_files(root: Path):
    return [p for p in root.rglob("*.py") if "__pycache__" not in p.parts]


def test_backend_root_has_only_entry_modules():
    loose = {p.name for p in BACKEND.glob("*.py")} - ALLOWED_ROOT_MODULES
    assert not loose, (f"loose modules in backend/: {sorted(loose)} — put them in a "
                       f"domain package or scripts/ (docs/STRUCTURE.md)")


def test_services_are_grouped_into_domain_packages():
    flat = [p.name for p in (BACKEND / "services").glob("*.py") if p.name != "__init__.py"]
    assert not flat, f"modules directly in services/: {flat} — use services/<domain>/"


def test_engine_core_holds_no_protocol_specific_modules():
    bad = [p.name for p in (BACKEND / "engine").glob("*.py")
           if p.name.startswith(DOMAIN_PREFIXES)]
    assert not bad, f"protocol-specific modules in the engine core: {bad}"


def test_no_phase_named_or_routes_suffixed_modules():
    bad = [str(p.relative_to(BACKEND)) for p in _py_files(BACKEND)
           if "tests" not in p.parts
           and (p.stem.endswith("_routes") or p.stem.startswith("phase"))]
    assert not bad, f"name modules after their domain, not a project phase or '_routes': {bad}"


def test_every_package_directory_has_an_init():
    for pkg in ("api", "api/routes", "engine", "services", "plc", "safety", "security",
                "contracts", "scripts"):
        root = BACKEND / pkg
        for d in [root, *[p for p in root.rglob("*") if p.is_dir()]]:
            if "__pycache__" in d.parts or not any(d.glob("*.py")):
                continue
            assert (d / "__init__.py").exists(), f"{d.relative_to(BACKEND)} lacks __init__.py"


@pytest.mark.parametrize("layer", LOWER_LAYERS)
def test_lower_layers_do_not_import_the_http_layer(layer):
    offenders = []
    for path in _py_files(BACKEND / layer):
        tree = ast.parse(path.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            names = []
            if isinstance(node, ast.ImportFrom) and node.module:
                names = [node.module]
            elif isinstance(node, ast.Import):
                names = [a.name for a in node.names]
            if any(n == "api" or n.startswith("api.") or n == "main" for n in names):
                offenders.append(f"{path.relative_to(BACKEND)}:{node.lineno}")
    assert not offenders, f"{layer} imports the HTTP layer: {offenders}"


def test_server_code_does_not_import_scripts():
    offenders = []
    for path in _py_files(BACKEND):
        rel = path.relative_to(BACKEND)
        if rel.parts[0] in ("scripts", "tests"):
            continue
        tree = ast.parse(path.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            mod = node.module if isinstance(node, ast.ImportFrom) else None
            if mod and (mod == "scripts" or mod.startswith("scripts.")):
                offenders.append(f"{rel}:{node.lineno}")
    assert not offenders, f"server code imports scripts/: {offenders}"
