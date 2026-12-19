"""Regenerate ``requirements.lock``: exact versions for the Docker/CI target.

The target is CPython 3.12 on Linux x86_64 (``python:3.12-slim`` and ``ubuntu-latest``).
Run it from the project root with the dev virtualenv (it needs ``packaging``, which pytest
already installs) - on any OS, Docker is not needed::

    python scripts/lock_requirements.py

``requirements.txt`` / ``requirements-dev.txt`` stay the human-edited inputs (ranges); the lock
pins every package, transitive dependencies included. It is used as a constraints file::

    pip install -r requirements.txt -c requirements.lock        # Dockerfile
    pip install -r requirements-dev.txt -c requirements.lock    # CI, local development

How it works: pip resolves for the target platform (``--platform``, ``--python-version``,
``--only-binary``), but it evaluates environment markers for the interpreter it runs on. On
Windows that would drop ``uvloop`` (``sys_platform != 'win32'``) and add Windows-only packages.
So every marker is re-evaluated here for the target, packages that pip skipped are added as
explicit requirements, and pip resolves again until the set is complete and consistent.
"""

import argparse
import json
import subprocess
import sys
import tempfile
from collections import defaultdict
from datetime import date
from pathlib import Path
from typing import NamedTuple

from packaging.requirements import Requirement
from packaging.specifiers import SpecifierSet
from packaging.utils import NormalizedName, canonicalize_name

ROOT = Path(__file__).resolve().parent.parent
RUNTIME_REQUIREMENTS = ROOT / "requirements.txt"
DEV_REQUIREMENTS = ROOT / "requirements-dev.txt"
LOCK_FILE = ROOT / "requirements.lock"

PYTHON_VERSION = "3.12"
# Marker environment of the target interpreter (python:3.12-slim, x86_64).
TARGET_ENV = {
    "implementation_name": "cpython",
    "implementation_version": f"{PYTHON_VERSION}.0",
    "os_name": "posix",
    "platform_machine": "x86_64",
    "platform_python_implementation": "CPython",
    "platform_release": "",
    "platform_system": "Linux",
    "platform_version": "",
    "python_full_version": f"{PYTHON_VERSION}.0",
    "python_version": PYTHON_VERSION,
    "sys_platform": "linux",
}
# Every manylinux tag a glibc >= 2.28 x86_64 system accepts (pip does not expand them itself).
PLATFORMS = (
    "manylinux_2_28_x86_64",
    "manylinux_2_27_x86_64",
    "manylinux_2_26_x86_64",
    "manylinux_2_24_x86_64",
    "manylinux_2_17_x86_64",
    "manylinux2014_x86_64",
    "manylinux_2_12_x86_64",
    "manylinux2010_x86_64",
    "manylinux_2_5_x86_64",
    "manylinux1_x86_64",
)
MAX_ROUNDS = 5


def read_requirements(path: Path) -> list[Requirement]:
    """Requirements listed in a file (``-r``/``-c`` lines and comments are skipped)."""
    requirements = []
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.split("#", 1)[0].strip()
        if line and not line.startswith("-"):
            requirements.append(Requirement(line))
    return requirements


def applies(requirement: Requirement, extras: frozenset[str]) -> bool:
    """Whether a dependency is needed on the target (for the given extras of its parent)."""
    if requirement.marker is None:
        return True
    return any(
        requirement.marker.evaluate({**TARGET_ENV, "extra": extra}) for extra in ("", *extras)
    )


def resolve(extra_requirements: list[str]) -> dict[NormalizedName, dict]:
    """Run pip's resolver for the target platform; return the metadata of every package."""
    with tempfile.TemporaryDirectory() as tmp:
        report = Path(tmp) / "report.json"
        command = [
            sys.executable,
            "-m",
            "pip",
            "install",
            "--dry-run",
            "--ignore-installed",
            "--quiet",
            "--disable-pip-version-check",
            "--report",
            str(report),
            "--python-version",
            PYTHON_VERSION,
            "--implementation",
            "cp",
            "--only-binary=:all:",
            *(arg for platform in PLATFORMS for arg in ("--platform", platform)),
            "-r",
            str(RUNTIME_REQUIREMENTS),
            "-r",
            str(DEV_REQUIREMENTS),
            *extra_requirements,
        ]
        subprocess.run(command, check=True)
        data = json.loads(report.read_text(encoding="utf-8"))
    return {
        canonicalize_name(item["metadata"]["name"]): item["metadata"] for item in data["install"]
    }


class Closure(NamedTuple):
    required_by: dict[NormalizedName, set[str]]  # package -> who needs it
    extras: dict[NormalizedName, set[str]]  # package -> extras requested on the target
    missing: dict[NormalizedName, list[Requirement]]  # needed, but not in pip's result


def closure(roots: list[tuple[Requirement, str]], packages: dict[NormalizedName, dict]) -> Closure:
    """Everything the roots need on the target, following the target's markers."""
    required_by: dict[NormalizedName, set[str]] = defaultdict(set)
    used_extras: dict[NormalizedName, set[str]] = defaultdict(set)
    missing: dict[NormalizedName, list[Requirement]] = defaultdict(list)
    stack: list[tuple[NormalizedName, frozenset[str]]] = []
    for requirement, source in roots:
        if applies(requirement, frozenset()):
            name = canonicalize_name(requirement.name)
            required_by[name].add(f"-r {source}")
            stack.append((name, frozenset(requirement.extras)))

    seen: set[tuple[NormalizedName, frozenset[str]]] = set()
    while stack:
        name, extras = stack.pop()
        if (name, extras) in seen:
            continue
        seen.add((name, extras))
        used_extras[name].update(extras)
        metadata = packages.get(name)
        if metadata is None:
            continue
        for spec in metadata.get("requires_dist") or []:
            requirement = Requirement(spec)
            if not applies(requirement, extras):
                continue
            dependency = canonicalize_name(requirement.name)
            required_by[dependency].add(name)
            if dependency not in packages:
                missing[dependency].append(requirement)
            stack.append((dependency, frozenset(requirement.extras)))
    return Closure(required_by, used_extras, missing)


def check_consistency(
    pins: dict[NormalizedName, str],
    packages: dict[NormalizedName, dict],
    extras: dict[NormalizedName, set[str]],
) -> None:
    """Fail if a pinned version violates a specifier or Requires-Python on the target."""
    errors = []
    for name in pins:
        metadata = packages[name]
        requires_python = metadata.get("requires_python")
        if requires_python and TARGET_ENV["python_full_version"] not in SpecifierSet(
            requires_python
        ):
            errors.append(f"{name} {pins[name]} requires Python {requires_python}")
        for spec in metadata.get("requires_dist") or []:
            requirement = Requirement(spec)
            dependency = canonicalize_name(requirement.name)
            if (
                dependency in pins
                and applies(requirement, frozenset(extras.get(name, ())))
                and not requirement.specifier.contains(pins[dependency], prereleases=True)
            ):
                errors.append(f"{name} requires {spec}, but {dependency}=={pins[dependency]}")
    if errors:
        sys.exit("Inconsistent lock:\n  " + "\n  ".join(errors))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.parse_args()

    runtime_roots = [
        (req, RUNTIME_REQUIREMENTS.name) for req in read_requirements(RUNTIME_REQUIREMENTS)
    ]
    dev_roots = [(req, DEV_REQUIREMENTS.name) for req in read_requirements(DEV_REQUIREMENTS)]

    extra_requirements: list[str] = []
    for _ in range(MAX_ROUNDS):
        packages = resolve(extra_requirements)
        full = closure(runtime_roots + dev_roots, packages)
        missing = full.missing
        if not missing:
            break
        # Skipped by pip because of a host-specific marker: require them explicitly (markers
        # stripped, specifiers kept) and resolve again.
        for name, requirements in sorted(missing.items()):
            specifier = SpecifierSet()
            for requirement in requirements:
                specifier &= requirement.specifier
            extra_requirements.append(f"{name}{specifier}")
            print(f"adding target-only dependency: {name}{specifier}", file=sys.stderr)
    else:
        sys.exit("Could not complete the dependency set: " + ", ".join(sorted(missing)))

    runtime = closure(runtime_roots, packages).required_by
    required_by = full.required_by
    pins = {name: packages[name]["version"] for name in required_by}
    check_consistency(pins, packages, full.extras)

    def entry(name: NormalizedName) -> str:
        via = ", ".join(sorted(required_by[name]))
        return f"{name}=={pins[name]}\n    # via {via}\n"

    lines = [
        "# Exact dependency versions for the Docker image and CI: CPython "
        f"{PYTHON_VERSION}, Linux x86_64.\n",
        "# GENERATED - do not edit by hand. Edit requirements*.txt, then run:\n",
        "#     python scripts/lock_requirements.py\n",
        "# Used as a constraints file: pip install -r requirements.txt -c requirements.lock\n",
        f"# Generated on {date.today().isoformat()}.\n",
        "\n",
        "# ---- application (requirements.txt) ----\n",
        *(entry(name) for name in sorted(runtime)),
        "\n",
        "# ---- tests and linters only (requirements-dev.txt) ----\n",
        *(entry(name) for name in sorted(set(required_by) - set(runtime))),
    ]
    LOCK_FILE.write_text("".join(lines), encoding="utf-8", newline="\n")
    print(f"Wrote {LOCK_FILE.relative_to(ROOT)}: {len(pins)} packages", file=sys.stderr)


if __name__ == "__main__":
    main()
