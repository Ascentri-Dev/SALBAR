"""Tests that the bridge saves reports and gets them back. Run: python -m unittest test_bridge_database"""

import asyncio
import json
import logging
import os
import tempfile
import time
import unittest

from websockets.asyncio.client import connect

import bridge
from fake_supabase import FakeSupabase
from supabase_store import SupabaseStore


def report(report_uuid="u1", incident_id="MOB-1", **data):
    return {"type": "INCIDENT", "srcNode": "MOBILE",
            "data": {"id": incident_id, "reportUuid": report_uuid, **data}}


class FakeSerial:
    is_open = True

    def __init__(self):
        self.written = []

    def write(self, raw):
        self.written.append(json.loads(raw))


class DatabaseTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.fake = FakeSupabase()
        self.addCleanup(self.fake.close)
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.store = SupabaseStore(self.fake.url, "secret", os.path.join(folder.name, "queue.jsonl"))

        bridge.incident_history.clear()
        bridge.store = self.store
        self.addCleanup(setattr, bridge, "store", None)
        previous = bridge.logger.level
        bridge.logger.setLevel(logging.CRITICAL)
        self.addCleanup(bridge.logger.setLevel, previous)

        server = await bridge.serve(bridge.websocket_handler, "127.0.0.1", 0)
        self.url = f"ws://127.0.0.1:{server.sockets[0].getsockname()[1]}"

        async def stop():
            server.close()
            await server.wait_closed()

        self.addAsyncCleanup(stop)

    async def send(self, message):
        async with connect(self.url) as ws:
            await ws.send(json.dumps(message))
        await asyncio.sleep(0.1)

    async def ask(self, cmd, reply_type):
        async with connect(self.url) as ws:
            await ws.send(json.dumps({"cmd": cmd}))
            while True:
                msg = json.loads(await asyncio.wait_for(ws.recv(), 5))
                if msg["type"] == reply_type:
                    return msg

    async def test_a_received_report_is_saved_once(self):
        await self.send(report())
        await self.send(report())
        self.assertEqual(self.store.pending(), 1)
        self.store.flush()
        self.assertEqual(self.fake.rows["u1"]["incident_id"], "MOB-1")

    async def test_lora_numbers_repeated_after_a_reboot_are_both_kept(self):
        for sent in (1000, 2000):
            bridge.remember_incident({"type": "INCIDENT", "srcNode": "SAR-01",
                                      "data": {"id": "INC-2026-001", "sentUtcMs": sent}})
        self.assertEqual(len(bridge.incident_history), 2)
        self.store.flush()
        self.assertEqual(len(self.fake.rows), 2)

    async def test_dispatch_is_saved_and_survives_a_refresh(self):
        await self.send(report())
        await self.send({"cmd": "DISPATCH", "targetUnit": "SAR-01", "incidentIdNum": 1, "reportUuid": "u1"})
        history = await self.ask("HISTORY", "INCIDENT")
        self.assertEqual(history["data"]["status"], "DISPATCHED")
        self.assertEqual(history["data"]["assignedUnitId"], "SAR-01")
        self.store.flush()
        self.assertEqual(self.fake.rows["u1"]["status"], "DISPATCHED")

    async def test_gateway_does_not_get_the_database_id(self):
        gateway = FakeSerial()
        bridge.serial_conn = gateway
        self.addCleanup(setattr, bridge, "serial_conn", None)
        await self.send({"cmd": "DISPATCH", "targetUnit": "SAR-01", "incidentIdNum": 4, "reportUuid": "u1"})
        self.assertEqual(gateway.written, [{"cmd": "DISPATCH", "targetUnit": "SAR-01", "incidentIdNum": 4}])

    async def test_restarted_bridge_reloads_the_last_day_only(self):
        old = {**report("old", "MOB-OLD"), "timestamp": time.time() - 3 * 86400}
        recent = {**report("new", "MOB-NEW"), "timestamp": time.time() - 60}
        self.store.save(old)
        self.store.save(recent)
        self.store.flush()
        self.assertTrue(await bridge.load_saved_history())
        self.assertEqual([e["data"]["id"] for e in bridge.incident_history.values()], ["MOB-NEW"])

    async def test_dashboard_already_open_gets_the_reloaded_reports(self):
        self.store.save({**report(), "timestamp": time.time()})
        self.store.flush()
        async with connect(self.url) as ws:
            await asyncio.wait_for(ws.recv(), 5)  # gateway status
            await bridge.load_saved_history()
            msg = json.loads(await asyncio.wait_for(ws.recv(), 5))
        self.assertEqual(msg["data"]["id"], "MOB-1")

    async def test_restart_without_internet_shows_reports_still_waiting(self):
        self.store.save({**report(), "timestamp": time.time()})
        self.fake.status = 503
        self.assertFalse(await bridge.load_saved_history())
        self.assertEqual(list(bridge.incident_history), ["u1"])

    async def test_archive_lists_every_saved_report(self):
        self.store.save({**report("old", "MOB-OLD"), "timestamp": time.time() - 3 * 86400})
        self.store.flush()
        await self.send(report("new", "MOB-NEW"))
        reply = await self.ask("ARCHIVE", "ARCHIVE")
        self.assertEqual(reply["source"], "database")
        self.assertEqual([e["data"]["id"] for e in reply["records"]], ["MOB-OLD", "MOB-NEW"])

    async def test_archive_without_internet_says_it_is_only_this_session(self):
        await self.send(report())
        self.fake.status = 503
        reply = await self.ask("ARCHIVE", "ARCHIVE")
        self.assertEqual(reply["source"], "memory")
        self.assertEqual([e["data"]["id"] for e in reply["records"]], ["MOB-1"])


if __name__ == "__main__":
    unittest.main()
