"""Layering rules (Dev-Plan §4.3): the engine never imports the web / persistence layers."""

import ast
from pathlib import Path

APP = Path(__file__).resolve().parents[2] / "app"
ENGINE = ["core", "datasets", "scheduling", "safety", "optimization", "simulation", "benchmark"]
FORBIDDEN = ("app.api", "app.db", "app.services", "app.schemas", "fastapi", "sqlalchemy")


def _imports(path: Path) -> set[str]:
    out = set()
    for node in ast.walk(ast.parse(path.read_text())):
        if isinstance(node, ast.Import):
            out |= {a.name for a in node.names}
        elif isinstance(node, ast.ImportFrom) and node.module:
            out.add(node.module)
    return out


def test_engine_does_not_import_web_layers():
    bad = []
    for pkg in ENGINE:
        for f in (APP / pkg).rglob("*.py"):
            for imp in _imports(f):
                if imp.startswith(FORBIDDEN):
                    bad.append(f"{f.relative_to(APP)} imports {imp}")
    assert not bad, bad


def test_no_global_numpy_rng():
    bad = []
    for f in APP.rglob("*.py"):
        src = f.read_text()
        for pat in ("np.random.seed(", "np.random.rand(", "np.random.randint(", "np.random.random(", "np.random.choice("):
            if pat in src:
                bad.append(f"{f.relative_to(APP)}: {pat}")
    assert not bad, bad
