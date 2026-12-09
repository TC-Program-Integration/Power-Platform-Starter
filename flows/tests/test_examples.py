"""The example flows load and pass check()."""

import unittest

from flowkit import check

from tests.helpers import FLOWS, load_example


class ExamplesTest(unittest.TestCase):
    """Every example flow is a real flow."""

    def test_examples_pass(self):
        for folder in sorted((FLOWS / "examples").iterdir()):
            with self.subTest(folder.name):
                self.assertEqual(check(load_example(folder.name).definition()), [])
