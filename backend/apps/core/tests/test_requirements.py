"""The two lockfiles must agree, because CI installs only requirements-dev.txt."""

import re
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[3]
PIN = re.compile(r"^([A-Za-z0-9._-]+)==([^\s;]+)")


def pins(filename: str) -> dict[str, str]:
    found = {}
    for line in (BACKEND / filename).read_text(encoding="utf-8").splitlines():
        match = PIN.match(line)
        if match:
            found[match.group(1).lower().replace("_", "-")] = match.group(2)
    return found


def test_dev_lockfile_pins_every_app_requirement_at_the_same_version():
    app = pins("requirements.txt")
    dev = pins("requirements-dev.txt")

    missing = sorted(name for name in app if name not in dev)
    different = sorted(
        f"{name} {app[name]} vs {dev[name]}"
        for name in app
        if dev.get(name, app[name]) != app[name]
    )

    assert not missing, (
        f"requirements-dev.txt is missing {missing}. Re-run the pip-compile command at the top "
        "of requirements-dev.txt."
    )
    assert not different, f"The lockfiles pin different versions: {different}"
