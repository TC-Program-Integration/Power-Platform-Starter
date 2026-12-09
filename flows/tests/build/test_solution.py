"""Tests for the solution zip: validation, one workflow per flow, stable ids."""

import json
import tempfile
import unittest
import zipfile
from pathlib import Path

from flowkit import Flow, Solution, chain, compose, http_request_trigger, load_settings
from flowkit.build import override_home

from tests.helpers import home_settings, load_example, solution


class SolutionTest(unittest.TestCase):
    """The solution zip: validation, one workflow per flow, stable ids."""

    def test_rejects_a_display_name_as_publisher(self):
        with self.assertRaisesRegex(ValueError, "display name"):
            solution(publisher="Program Integration").validate()

    def test_packages_every_flow(self):
        flows = [load_example("stale-visits"), load_example("overdue-tasks")]
        with tempfile.TemporaryDirectory() as out:
            target = solution(*flows).build(Path(out))
            with zipfile.ZipFile(target) as z:
                names = z.namelist()
                customizations = z.read("customizations.xml").decode()
        self.assertEqual(len([n for n in names if n.startswith("Workflows/")]), 2)
        for reference in (
            "test_StaleVisitsDataverse",
            "test_OverdueTasksOutlook",
            "test_OverdueTasksDataverse",
        ):
            self.assertIn(reference, customizations)

    def test_workflow_id_is_stable(self):
        flow = load_example("overdue-tasks")
        self.assertEqual(flow.id(solution(flow)), flow.id(solution(flow)))

    def test_includes_french_localized_names_when_given(self):
        """French solution, publisher, and flow display names emit 1036 XML entries and flows.json nameFr."""
        flow = Flow(
            name="Overdue tasks",
            name_fr="Tâches en retard",
            key="OverdueTasks",
            trigger=http_request_trigger(),
            actions=chain({"Ping": compose("ok")}),
        )
        pkg = Solution(
            unique_name="TestFlows",
            display_name="Test flows",
            display_name_fr="Flux de test",
            publisher="TestPublisher",
            publisher_display_name="Test Publisher",
            publisher_display_name_fr="Éditeur test",
            prefix="test",
            option_prefix=10000,
            flows=[flow],
        )
        with tempfile.TemporaryDirectory() as out:
            out_path = Path(out)
            target = pkg.build(out_path)
            flows_json = json.loads((out_path / "flows.json").read_text(encoding="utf-8"))
            with zipfile.ZipFile(target) as z:
                sol_xml = z.read("solution.xml").decode()
                cust_xml = z.read("customizations.xml").decode()
        self.assertIn('<LocalizedName description="Flux de test" languagecode="1036" />', sol_xml)
        self.assertIn('<LocalizedName description="Éditeur test" languagecode="1036" />', sol_xml)
        self.assertIn('<LocalizedName languagecode="1036" description="Tâches en retard" />', cust_xml)
        self.assertEqual(flows_json[0]["nameFr"], "Tâches en retard")

    def test_reads_and_overrides_french_solution_settings(self):
        """load_settings and override_home preserve and update displayNameFr and publisherDisplayNameFr."""
        loaded = load_settings(home_settings(displayNameFr="Flux accueil", publisherDisplayNameFr="Éditeur accueil"))
        self.assertEqual(loaded.home.display_name_fr, "Flux accueil")
        self.assertEqual(loaded.home.publisher_display_name_fr, "Éditeur accueil")
        updated = override_home(loaded, display_name_fr="Nouveau nom", publisher_display_name_fr="Nouvel éditeur")
        self.assertEqual(updated.home.display_name_fr, "Nouveau nom")
        self.assertEqual(updated.home.publisher_display_name_fr, "Nouvel éditeur")
