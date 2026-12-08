"""Tests that a dashboard can get earlier reports back after a refresh. Run: python -m unittest test_bridge_history"""

import asyncio
import json
import logging
import unittest

from websockets.asyncio.client import connect

import bridge


def report(report_id, **data):
    return {"type": "INCIDENT", "srcNode": "MOBILE", "data": {"id": report_id, **data}}


async def incidents_on_connect(url, ask=True):
    """What a freshly opened (or refreshed) dashboard receives."""
    found = []
    async with connect(url) as ws:
        if ask:
            await ws.send(json.dumps({"cmd": "HISTORY"}))
        try:
            while True:
                msg = json.loads(await asyncio.wait_for(ws.recv(), 0.5))
                if msg["type"] == "INCIDENT":
                    found.append(msg)
        except asyncio.TimeoutError:
            return found


async def send_and_close(url, envelope):
    """The way the cloud relay delivers a report: connect, send, close."""
    async with connect(url) as ws:
        await ws.send(json.dumps(envelope))
    await asyncio.sleep(0.05)


class HistoryTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        bridge.incident_history.clear()
        previous = bridge.logger.level
        bridge.logger.setLevel(logging.CRITICAL)
        self.addCleanup(bridge.logger.setLevel, previous)
        server = await bridge.serve(bridge.websocket_handler, "127.0.0.1", 0)
        self.url = f"ws://127.0.0.1:{server.sockets[0].getsockname()[1]}"

        async def stop():
            server.close()
            await server.wait_closed()

        self.addAsyncCleanup(stop)

    async def test_dashboard_opened_later_gets_earlier_reports_oldest_first(self):
        await send_and_close(self.url, report("MOB-1", reportUuid="a"))
        await send_and_close(self.url, report("MOB-2", reportUuid="b"))
        got = await incidents_on_connect(self.url)
        self.assertEqual([m["data"]["id"] for m in got], ["MOB-1", "MOB-2"])

    async def test_history_keeps_the_time_the_report_arrived(self):
        await send_and_close(self.url, {**report("MOB-1"), "timestamp": 1000.5})
        await send_and_close(self.url, report("MOB-2"))
        first, second = await incidents_on_connect(self.url)
        self.assertEqual(first["timestamp"], 1000.5)
        self.assertGreater(second["timestamp"], 1_000_000)

    async def test_same_report_twice_is_remembered_once(self):
        await send_and_close(self.url, report("MOB-1", reportUuid="a"))
        await send_and_close(self.url, report("MOB-1", reportUuid="a"))
        self.assertEqual(len(await incidents_on_connect(self.url)), 1)

    async def test_gateway_reports_are_remembered(self):
        bridge.remember_incident(report("INC-2026-001"))
        got = await incidents_on_connect(self.url)
        self.assertEqual(got[0]["data"]["id"], "INC-2026-001")

    async def test_history_is_only_sent_to_clients_that_ask(self):
        # The cloud relay never reads, so pushing history at it would stall its delivery.
        bridge.remember_incident(report("MOB-1"))
        self.assertEqual(await incidents_on_connect(self.url, ask=False), [])

    async def test_relay_delivery_still_works_with_a_full_history(self):
        for i in range(bridge.MAX_HISTORY):
            bridge.remember_incident(report(f"OLD-{i}", rawText="x" * 128))
        for i in range(20):
            await send_and_close(self.url, report(f"NEW-{i}"))
        await asyncio.sleep(0.5)
        ids = [m["data"]["id"] for m in bridge.incident_history.values()]
        self.assertEqual([i for i in ids if i.startswith("NEW-")], [f"NEW-{i}" for i in range(20)])
        self.assertEqual(len(ids), bridge.MAX_HISTORY)


if __name__ == "__main__":
    unittest.main()
