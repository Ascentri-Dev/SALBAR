"""Tests for saving reports to Supabase. Run: python -m unittest test_supabase_store"""

import os
import tempfile
import unittest

from fake_supabase import FakeSupabase
from supabase_store import (SupabaseStore, ensure_report_uuid, from_env, from_row, to_row)


def phone_report(report_uuid="u1", incident_id="MOB-1", timestamp=1_796_700_000.0, **data):
    return {"type": "INCIDENT", "srcNode": "MOBILE", "timestamp": timestamp, "data": {
        "id": incident_id, "reportUuid": report_uuid, "source": "CLOUD_RELAY",
        "category": "flood-inundation", "urgency": "CRITICAL", "victimCount": 3,
        "rawText": "tabang", "lat": 10.3, "lng": 123.9, **data}}


def lora_report(**data):
    return {"type": "INCIDENT", "srcNode": "SAR-01", "seq": 7, "rssi": -60.0, "snr": 9.5,
            "timestamp": 1_796_700_000.0, "data": {"id": "INC-2026-001", **data}}


class RowTest(unittest.TestCase):
    def test_envelope_becomes_columns(self):
        row = to_row(phone_report(createdAtUtc=1_796_690_000_000))
        self.assertEqual(row["report_uuid"], "u1")
        self.assertEqual(row["incident_id"], "MOB-1")
        self.assertEqual(row["victim_count"], 3)
        self.assertEqual((row["lat"], row["lng"]), (10.3, 123.9))
        self.assertTrue(row["received_at"].startswith("2026-12-08T"))
        self.assertLess(row["reported_at"], row["received_at"])
        self.assertEqual(row["envelope"]["data"]["rawText"], "tabang")

    def test_report_without_position_has_no_coordinates(self):
        row = to_row(ensure_report_uuid(lora_report(rawText="x")))
        self.assertIsNone(row["lat"])
        self.assertIsNone(row["lng"])
        self.assertIsNone(row["reported_at"])
        self.assertEqual((row["rssi"], row["snr"]), (-60.0, 9.5))

    def test_saved_row_comes_back_with_its_dispatch(self):
        row = {**to_row(phone_report()), "status": "DISPATCHED", "assigned_unit_id": "SAR-01",
               "dispatched_at": "2026-12-08T06:00:00+00:00"}
        data = from_row(row)["data"]
        self.assertEqual(data["status"], "DISPATCHED")
        self.assertEqual(data["assignedUnitId"], "SAR-01")
        self.assertEqual(data["dispatchedAt"], 1_796_709_600.0)


class ReportUuidTest(unittest.TestCase):
    def test_existing_uuid_is_kept(self):
        self.assertEqual(ensure_report_uuid(phone_report())["data"]["reportUuid"], "u1")

    def test_same_lora_packet_gets_same_uuid(self):
        first = ensure_report_uuid(lora_report(sentUtcMs=5000))["data"]["reportUuid"]
        again = ensure_report_uuid(lora_report(sentUtcMs=5000))["data"]["reportUuid"]
        self.assertEqual(first, again)

    def test_repeated_number_after_reboot_gets_new_uuid(self):
        first = ensure_report_uuid(lora_report(sentUtcMs=5000))["data"]["reportUuid"]
        later = ensure_report_uuid(lora_report(sentUtcMs=9000))["data"]["reportUuid"]
        self.assertNotEqual(first, later)

    def test_without_gps_time_every_report_is_new(self):
        first = ensure_report_uuid(lora_report())["data"]["reportUuid"]
        second = ensure_report_uuid(lora_report())["data"]["reportUuid"]
        self.assertNotEqual(first, second)


class StoreTest(unittest.TestCase):
    def setUp(self):
        self.fake = FakeSupabase()
        self.addCleanup(self.fake.close)
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.queue = os.path.join(folder.name, "queue.jsonl")
        self.store = SupabaseStore(self.fake.url, "secret", self.queue)

    def test_saved_report_reaches_the_database(self):
        self.store.save(phone_report())
        self.assertEqual(self.store.flush(), 1)
        self.assertEqual(self.fake.rows["u1"]["raw_text"], "tabang")
        self.assertEqual(self.fake.keys_seen, {"secret"})
        self.assertEqual(self.store.pending(), 0)

    def test_dispatch_is_saved_on_the_report(self):
        self.store.save(phone_report())
        self.store.save_dispatch("u1", "SAR-01", 1_796_709_600.0)
        self.store.flush()
        self.assertEqual(self.fake.rows["u1"]["status"], "DISPATCHED")
        self.assertEqual(self.fake.rows["u1"]["assigned_unit_id"], "SAR-01")

    def test_reports_wait_through_an_outage_and_a_restart(self):
        self.fake.status = 503
        self.store.save(phone_report("u1"))
        self.store.save(phone_report("u2", "MOB-2"))
        self.assertEqual(self.store.flush(), 0)
        restarted = SupabaseStore(self.fake.url, "secret", self.queue)
        self.assertEqual(restarted.pending(), 2)
        self.fake.status = None
        self.assertEqual(restarted.flush(), 2)
        self.assertEqual(set(self.fake.rows), {"u1", "u2"})

    def test_no_internet_keeps_the_report(self):
        offline = SupabaseStore("http://127.0.0.1:1", "secret", self.queue, timeout=0.5)
        offline.save(phone_report())
        self.assertEqual(offline.flush(), 0)
        self.assertEqual(offline.pending(), 1)

    def test_wrong_key_keeps_the_report(self):
        self.fake.status = 401
        self.store.save(phone_report())
        self.store.flush()
        self.assertEqual(self.store.pending(), 1)

    def test_refused_report_is_set_aside_and_does_not_block_others(self):
        self.fake.reject_ids = {"MOB-1"}
        self.store.save(phone_report("u1", "MOB-1"))
        self.store.save(phone_report("u2", "MOB-2"))
        with self.assertLogs("SALBAR-Bridge", "ERROR"):
            self.store.flush()
        self.assertEqual(set(self.fake.rows), {"u2"})
        self.assertEqual(self.store.pending(), 0)
        with open(self.queue + ".rejected", encoding="utf-8") as f:
            self.assertIn("MOB-1", f.read())

    def test_waiting_reports_can_be_read_back_with_their_dispatch(self):
        self.store.save(phone_report())
        self.store.save_dispatch("u1", "SAR-01", 1_796_709_600.0)
        [envelope] = self.store.queued_reports()
        self.assertEqual(envelope["data"]["id"], "MOB-1")
        self.assertEqual(envelope["data"]["status"], "DISPATCHED")

    def test_fetch_returns_oldest_first_and_can_be_limited_by_age(self):
        self.store.save(phone_report("old", "MOB-1", timestamp=1_796_000_000.0))
        self.store.save(phone_report("new", "MOB-2", timestamp=1_796_700_000.0))
        self.store.flush()
        self.assertEqual([e["data"]["id"] for e in self.store.fetch()], ["MOB-1", "MOB-2"])
        recent = self.store.fetch(since_s=1_796_500_000.0)
        self.assertEqual([e["data"]["id"] for e in recent], ["MOB-2"])


class FromEnvTest(unittest.TestCase):
    def test_reads_the_env_file_and_is_off_without_it(self):
        with tempfile.TemporaryDirectory() as folder:
            env = os.path.join(folder, ".env")
            queue = os.path.join(folder, "q")
            self.assertIsNone(from_env(env, queue, environ={}))
            with open(env, "w", encoding="utf-8") as f:
                f.write("# note\nSUPABASE_URL=https://x.supabase.co\nSUPABASE_SECRET_KEY=abc\n")
            store = from_env(env, queue, environ={})
            self.assertEqual((store.url, store.key), ("https://x.supabase.co", "abc"))


if __name__ == "__main__":
    unittest.main()
