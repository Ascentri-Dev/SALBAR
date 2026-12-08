"""Tests for the field-test log written by bridge.py. Run: python -m unittest test_bridge_log"""

import contextlib
import io
import os
import tempfile
import unittest
from datetime import datetime, timezone

import bridge

OLD_HEADER = ["#", "Time sent", "Report", "Delay (s)", "RSSI (dBm)", "GPS", "Position (lat, lng)",
              "GPS +/- (m)", "Distance (m)", "On dashboard", "Result", "Location / notes"]
OLD_ROW = ["1", "2026-11-22 16:28:32", "medical-emergency / CRITICAL", "1.48", "-39", "LIVE",
           "10.299297, 123.876593", "2.0", "19.1", "Yes", "PASS", "near the gate"]


def ms_since_utc_midnight(offset_s):
    now = datetime.now(timezone.utc)
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    return int(((now - midnight).total_seconds() + offset_s) * 1000)


class TestLogTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        original = (bridge.TEST_LOG_PATH, bridge.gateway_pos)
        self.addCleanup(lambda: (setattr(bridge, "TEST_LOG_PATH", original[0]),
                                 setattr(bridge, "gateway_pos", original[1])))
        bridge.TEST_LOG_PATH = os.path.join(tmp.name, "test_log.tsv")
        bridge.gateway_pos = (10.2991903, 123.8764561)
        bridge.last_incident_num = None

    def read(self):
        with open(bridge.TEST_LOG_PATH, encoding="utf-8") as f:
            lines = f.read().splitlines()
        header = lines[0].split("\t")
        blank = lines.index("")
        rows = [dict(zip(header, line.split("\t"))) for line in lines[1:blank]]
        summary = {p[1]: p[2] for p in (line.split("\t") for line in lines[blank + 1:])}
        return header, rows, summary

    def send(self, **incident):
        inc = {"id": "INC-2026-007", "category": "relief-supplies", "urgency": "HIGH",
               "lat": 10.299297, "lng": 123.876593, "positionSource": "live"}
        inc.update(incident)
        msg = {"srcNode": "SAR-01", "rssi": -59.0, "snr": 9.25, "data": inc}
        with contextlib.redirect_stdout(io.StringIO()) as out:
            bridge.record_test_row(msg, inc, 1)
        return out.getvalue()

    def write_old_log(self):
        with open(bridge.TEST_LOG_PATH, "w", encoding="utf-8") as f:
            f.write("\t".join(OLD_HEADER) + "\n" + "\t".join(OLD_ROW) + "\n\nSummary\tReports sent\t1\n")

    def test_row_records_report_radio_and_device_details(self):
        bridge.note_telemetry({"id": "SAR-01", "gpsFix": True, "accuracyMeters": 2.5,
                               "satellites": 8, "batteryPercent": 87})
        self.send()
        _, (row,), _ = self.read()
        self.assertEqual(row["Report ID"], "INC-2026-007")
        self.assertEqual(row["Node"], "SAR-01")
        self.assertEqual(row["SNR (dB)"], "9.2")
        self.assertEqual(row["Satellites"], "8")
        self.assertEqual(row["Battery (%)"], "87")
        self.assertEqual(row["GPS +/- (m)"], "2.5")
        self.assertEqual(row["Gateway (lat, lng)"], "10.299190, 123.876456")
        self.assertEqual(row["Distance (m)"], "19.1")
        self.assertRegex(row["Time received"], r"^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$")

    def test_upgrading_old_log_keeps_every_old_value(self):
        self.write_old_log()
        bridge.upgrade_test_log()
        header, (row,), _ = self.read()
        self.assertEqual(header, bridge.TEST_LOG_HEADER)
        self.assertEqual(header[-1], "Location / notes")
        for name, value in zip(OLD_HEADER, OLD_ROW):
            self.assertEqual(row[name], value, name)
        self.assertEqual(row["Report ID"], "")

    def test_new_report_appends_to_old_log(self):
        self.write_old_log()
        self.send()
        _, rows, summary = self.read()
        self.assertEqual([r["#"] for r in rows], ["1", "2"])
        self.assertEqual(rows[0]["Location / notes"], "near the gate")
        self.assertEqual(summary["Reports sent"], "2")

    def test_negative_delay_is_not_recorded_and_warns(self):
        with self.assertLogs("SALBAR-Bridge", level="WARNING") as logs:
            self.send(sentUtcMs=ms_since_utc_midnight(+2))
        _, (row,), summary = self.read()
        self.assertEqual(row["Delay (s)"], "")
        self.assertEqual(summary["Average delay (s)"], "-")
        self.assertIn("clock", logs.output[0])

    def test_summary_ignores_negative_delays_already_in_the_log(self):
        bad = list(OLD_ROW)
        bad[0], bad[3] = "2", "-1.99"
        with open(bridge.TEST_LOG_PATH, "w", encoding="utf-8") as f:
            f.write("\n".join("\t".join(r) for r in (OLD_HEADER, OLD_ROW, bad)) + "\n\n")
        bridge.upgrade_test_log()
        _, rows, summary = self.read()
        self.assertEqual(rows[1]["Delay (s)"], "-1.99")  # raw record is left alone
        self.assertEqual(summary["Average delay (s)"], "1.48")

    def test_max_distance_counts_live_positions_only(self):
        self.send()
        self.send(id="INC-2026-008", lat=10.31, lng=123.89, positionSource="last-known", positionAgeS=600)
        _, rows, summary = self.read()
        self.assertGreater(float(rows[1]["Distance (m)"]), 1000)
        self.assertEqual(summary["Max distance (m)"], "19.1")


if __name__ == "__main__":
    unittest.main()
