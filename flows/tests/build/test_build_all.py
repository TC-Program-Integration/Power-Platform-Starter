"""Tests for flows/build-all.py on the command line: one zip per solution, and the --only-solution filter."""

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from flowkit import load_settings

from tests.helpers import FLOWS

SCRIPT = FLOWS / "build-all.py"
PROJECT = load_settings(FLOWS / "solution.json")
SETTINGS = PROJECT.home
EXAMPLE = FLOWS / (SETTINGS.flows[0] if SETTINGS.flows else "examples/stale-visits")
HOME = SETTINGS.unique_name
HOME_ZIP = f"{HOME}_{SETTINGS.version.replace('.', '_')}.zip"
"""The zip of the project's own home solution: its name and version come from flows/solution.json."""


def build(*args: str) -> subprocess.CompletedProcess[str]:
    """Runs build-all.py with `args` in a new interpreter, as pnpm flows:build does."""
    return subprocess.run(
        [sys.executable, str(SCRIPT), *args], capture_output=True, text=True, encoding="utf-8", check=False
    )


class BuildAllTest(unittest.TestCase):
    """The command line: the default build, the solution filter and its error."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.out = Path(tmp.name)

    def test_the_default_build_writes_the_home_zip(self):
        result = build(str(EXAMPLE), "--out", str(self.out))
        self.assertEqual(result.returncode, 0, result.stderr)
        expected = {
            f"{s.unique_name}_{s.version.replace('.', '_')}.zip"
            for s in [PROJECT.home, *PROJECT.extra]
            if s.flows is None or EXAMPLE.name in s.flows
        }
        self.assertEqual({p.name for p in self.out.glob("*.zip")}, expected)
        self.assertIn("Built ", result.stdout)
        self.assertIn("connection references:", result.stdout)

    def test_only_solution_writes_just_that_zip(self):
        result = build(str(EXAMPLE), "--out", str(self.out), "--only-solution", HOME)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(len(list(self.out.glob("*.zip"))), 1)
        self.assertTrue((self.out / "flows.json").exists())

    def test_an_unknown_only_solution_is_an_error(self):
        result = build(str(EXAMPLE), "--out", str(self.out), "--only-solution", "Nope")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('No solution "Nope" in flows/solution.json', result.stderr)
        self.assertEqual(list(self.out.glob("*.zip")), [])
