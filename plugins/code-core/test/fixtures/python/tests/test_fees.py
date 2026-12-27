import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from fees import calc


class CalcTest(unittest.TestCase):
    def test_adult_pays_per_day(self):
        self.assertEqual(calc({"returned": False}, 5, {"type": "adult"}), 1.0)

    def test_fee_has_a_maximum(self):
        self.assertEqual(calc({"returned": False}, 100, {"type": "adult"}), 10)

    def test_child_pays_nothing(self):
        self.assertEqual(calc({"returned": False}, 5, {"type": "child"}), 0)
