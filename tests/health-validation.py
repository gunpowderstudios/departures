"""Offline regression tests for production health-check validation."""
import runpy
import unittest

m = runpy.run_path("tests/live-health.py")


class HealthValidation(unittest.TestCase):
    def test_healthy_and_empty_board(self):
        date = "Sun, 27 Dec 2026 12:00:00 GMT"
        payload = {"type": "ok", "data": [{}], "generated_at": "2026-12-27T11:59:30+00:00", "live_data": {"type": "arriving"}}
        self.assertEqual(m["rail"](payload, {"Date": date})[0], "PASS")
        self.assertEqual(m["rail"]({**payload, "data": []}, {"Date": date})[0], "INFO")
        self.assertEqual(m["rail"]({**payload, "live_data": {"type": "impaired"}}, {"Date": date})[0], "WARN")
        with self.assertRaises(ValueError):
            m["rail"]({**payload, "generated_at": "2026-12-27T11:00:00+00:00"}, {"Date": date})
        with self.assertRaises(ValueError):
            m["rail"]({**payload, "type": "error"}, {"Date": date})

    def test_known_limitations_and_invalid_responses(self):
        self.assertEqual(m["capabilities"]({"nextBuses": False}, {})[0], "INFO")
        self.assertEqual(m["items"]()([], {})[0], "INFO")
        with self.assertRaises(ValueError):
            m["items"]()({}, {})
        with self.assertRaises(ValueError):
            m["ireland"]({"features": []}, {})
        self.assertEqual(m["ireland"]({"features": [{"properties": {"countrycode": "IE"}}]}, {})[0], "PASS")


if __name__ == "__main__":
    unittest.main()
