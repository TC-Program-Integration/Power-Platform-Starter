"""Tests for the links file as the build uses it: the entries of a solution's flows, and a custom --out leaving the file alone."""

import subprocess
import sys
import tempfile
import unittest

from flowkit import load_settings
from flowkit.build.links import LinkedFlow, linked_flows

from tests.helpers import FLOWS, load_example, solution

SCRIPT = FLOWS / "build-all.py"
HOME = load_settings(FLOWS / "solution.json").home
EXAMPLE = FLOWS / (HOME.flows[0] if HOME.flows else "examples/stale-visits")
LINKS = FLOWS / "flows.links.json"


class LinkedFlowsTest(unittest.TestCase):
    """linked_flows(): the links the build makes from the solutions it wrote."""

    def test_each_flow_links_to_its_flow_json_with_its_workflow_id(self):
        flow_ = load_example("stale-visits")
        built = solution(flow_)
        self.assertEqual(
            linked_flows([built]),
            [
                LinkedFlow(
                    id=flow_.id(built),
                    name=flow_.name,
                    file=f"out/{flow_.key}/flow.json",
                    description=flow_.description,
                )
            ],
        )

    def test_no_solution_links_nothing(self):
        self.assertEqual(linked_flows([]), [])


class CustomOutTest(unittest.TestCase):
    """The build command with a custom --out: the links file in flows/ is not written."""

    def test_a_custom_out_does_not_write_the_links_file(self):
        before: bytes | None = LINKS.read_bytes() if LINKS.exists() else None
        with tempfile.TemporaryDirectory() as out:
            result = subprocess.run(
                [sys.executable, str(SCRIPT), str(EXAMPLE), "--out", out],
                capture_output=True,
                text=True,
                encoding="utf-8",
                check=False,
            )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotIn("flows.links.json", result.stdout)
        self.assertEqual(LINKS.read_bytes() if LINKS.exists() else None, before)
