"""Tests for the cloud relay. Run: python -m unittest test_server"""

import json
import logging
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from unittest import mock

import server

REPORT = {"id": "uuid-1", "incidentIdNum": 42, "category": "flood-inundation", "urgency": "HIGH",
          "createdAtUtc": 1796709600000, "accuracyMeters": 8.5}


class RelayTest(unittest.TestCase):
    def setUp(self):
        server.seen_ids.clear()
        server.cached_incidents.clear()
        previous = server.logger.level
        server.logger.setLevel(logging.CRITICAL)
        self.addCleanup(server.logger.setLevel, previous)
        http = ThreadingHTTPServer(("127.0.0.1", 0), server.CloudRelayHandler)
        threading.Thread(target=http.serve_forever, daemon=True).start()
        self.addCleanup(http.server_close)
        self.addCleanup(http.shutdown)
        self.url = f"http://127.0.0.1:{http.server_address[1]}/api/v1/incidents"

    def post(self):
        request = urllib.request.Request(self.url, json.dumps(REPORT).encode(), method="POST")
        try:
            with urllib.request.urlopen(request, timeout=5) as response:
                return response.status
        except urllib.error.HTTPError as error:
            return error.code

    def test_phone_keeps_the_report_when_the_bridge_is_down(self):
        with mock.patch.object(server, "forward_to_bridge", return_value=False):
            self.assertEqual(self.post(), 503)
        # A retry must be accepted, not answered as a duplicate
        with mock.patch.object(server, "forward_to_bridge", return_value=True):
            self.assertEqual(self.post(), 201)
            self.assertEqual(self.post(), 409)
        self.assertEqual(len(server.cached_incidents), 1)

    def test_forwarded_report_keeps_when_it_was_made(self):
        data = server.to_dashboard_envelope(REPORT)["data"]
        self.assertEqual(data["createdAtUtc"], 1796709600000)


if __name__ == "__main__":
    unittest.main()
