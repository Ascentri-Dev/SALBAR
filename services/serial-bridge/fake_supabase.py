"""A tiny stand-in for Supabase's REST API, used by the tests so they never touch the real database."""

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit


class FakeSupabase:
    """Holds an `incidents` table in memory. Set `status` to make every request fail with that code."""

    def __init__(self):
        self.rows = {}
        self.status = None
        self.reject_ids = set()  # incident_id values the "database" refuses with 400
        self.keys_seen = set()
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def reply(self, code, body=None):
                raw = b"" if body is None else json.dumps(body).encode()
                self.send_response(code)
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)

            def body(self):
                return json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"null")

            def query(self):
                fake.keys_seen.add(self.headers.get("apikey"))
                return {k: v[0] for k, v in parse_qs(urlsplit(self.path).query).items()}

            def do_POST(self):
                self.query()
                row = self.body()
                if fake.status:
                    return self.reply(fake.status, {"message": "forced"})
                if row["incident_id"] in fake.reject_ids:
                    return self.reply(400, {"message": "bad row"})
                # Same as on_conflict=report_uuid with resolution=ignore-duplicates
                fake.rows.setdefault(row["report_uuid"], {"status": "UNASSIGNED", **row})
                self.reply(201)

            def do_PATCH(self):
                key = self.query()["report_uuid"].removeprefix("eq.")
                changes = self.body()
                if fake.status:
                    return self.reply(fake.status, {"message": "forced"})
                if key in fake.rows:
                    fake.rows[key].update(changes)
                self.reply(204)

            def do_GET(self):
                query = self.query()
                if fake.status:
                    return self.reply(fake.status, {"message": "forced"})
                rows = sorted(fake.rows.values(), key=lambda r: r["received_at"], reverse=True)
                if "received_at" in query:
                    since = query["received_at"].removeprefix("gte.")
                    rows = [r for r in rows if r["received_at"] >= since]
                self.reply(200, rows[: int(query.get("limit", 1000))])

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self):
        self.server.shutdown()
        self.server.server_close()
