"""
Saves incident reports to the Supabase `incidents` table and reads them back.

Writes go to a queue file first, so a report is kept while there is no internet and is
uploaded later, even after the bridge restarts. Only the standard library is used.
"""

import json
import logging
import os
import threading
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone
from urllib.parse import quote

logger = logging.getLogger("SALBAR-Bridge")

# The database refused the data itself, so sending it again cannot work.
REJECTED_CODES = {400, 409, 413, 422}


class StoreError(Exception):
    """Supabase could not be reached or answered with an error."""


def _iso(seconds):
    return datetime.fromtimestamp(seconds, timezone.utc).isoformat() if seconds else None


def _seconds(iso_text):
    return datetime.fromisoformat(iso_text).timestamp() if iso_text else None


def ensure_report_uuid(envelope: dict) -> dict:
    """Give a LoRa report a unique ID; T-Beam report numbers restart at 1 after a reboot.

    The GPS send time makes a repeat of the same packet get the same ID. Without GPS time
    there is nothing to tell a repeat from a new report, so it is treated as new.
    """
    data = envelope.setdefault("data", {})
    if not data.get("reportUuid"):
        sent = data.get("sentUtcMs")
        if sent is None:
            data["reportUuid"] = str(uuid.uuid4())
        else:
            day = datetime.now(timezone.utc).date()
            if envelope.get("timestamp"):
                day = datetime.fromtimestamp(envelope["timestamp"], timezone.utc).date()
            name = f"{envelope.get('srcNode')}|{data.get('id')}|{envelope.get('seq')}|{sent}|{day}"
            data["reportUuid"] = str(uuid.uuid5(uuid.NAMESPACE_URL, name))
    return envelope


def to_row(envelope: dict) -> dict:
    data = envelope.get("data") or {}
    created_ms = data.get("createdAtUtc")
    return {
        "report_uuid": str(data.get("reportUuid")),
        "incident_id": str(data.get("id", "")),
        "src_node": str(envelope.get("srcNode") or ""),
        "source": str(data.get("source") or "LORA_DIRECT"),
        "category": str(data.get("category") or ""),
        "urgency": str(data.get("urgency") or ""),
        "victim_count": int(data.get("victimCount") or 0),
        "raw_text": str(data.get("rawText") or ""),
        "lat": data.get("lat"),
        "lng": data.get("lng"),
        "position_age_s": data.get("positionAgeS"),
        "rssi": envelope.get("rssi"),
        "snr": envelope.get("snr"),
        "reported_at": _iso(created_ms / 1000) if created_ms else None,
        "received_at": _iso(envelope.get("timestamp")),
        "envelope": envelope,
    }


def from_row(row: dict) -> dict:
    """The envelope as the dashboard first received it, plus what happened to it since."""
    envelope = dict(row["envelope"])
    data = dict(envelope.get("data") or {})
    data["status"] = row.get("status") or "UNASSIGNED"
    if row.get("assigned_unit_id"):
        data["assignedUnitId"] = row["assigned_unit_id"]
    if row.get("dispatched_at"):
        data["dispatchedAt"] = _seconds(row["dispatched_at"])
    envelope["data"] = data
    return envelope


class SupabaseStore:
    def __init__(self, url: str, key: str, queue_path: str, timeout: float = 8.0):
        self.url = url.rstrip("/")
        self.key = key
        self.queue_path = queue_path
        self.timeout = timeout
        self._queue_lock = threading.Lock()  # guards the queue file
        self._flush_lock = threading.Lock()  # one upload run at a time

    def _request(self, method: str, query: str, body=None, prefer: str = ""):
        headers = {"apikey": self.key, "Content-Type": "application/json"}
        if prefer:
            headers["Prefer"] = prefer
        request = urllib.request.Request(
            f"{self.url}/rest/v1/incidents?{query}", method=method, headers=headers,
            data=None if body is None else json.dumps(body).encode("utf-8"))
        with urllib.request.urlopen(request, timeout=self.timeout) as response:
            raw = response.read()
        return json.loads(raw) if raw else None

    def _read_queue(self) -> list:
        try:
            with open(self.queue_path, encoding="utf-8") as f:
                lines = f.read().splitlines()
        except FileNotFoundError:
            return []
        queue = []
        for line in lines:
            try:
                queue.append(json.loads(line))
            except json.JSONDecodeError:
                logger.warning("Skipped a damaged line in the database queue file.")
        return queue

    def _append(self, path: str, operation: dict):
        with open(path, "a", encoding="utf-8") as f:
            f.write(json.dumps(operation, ensure_ascii=False) + "\n")

    def _drop_first(self):
        with self._queue_lock:
            rest = self._read_queue()[1:]
            temp = self.queue_path + ".tmp"
            with open(temp, "w", encoding="utf-8") as f:
                f.writelines(json.dumps(op, ensure_ascii=False) + "\n" for op in rest)
            os.replace(temp, self.queue_path)

    def save(self, envelope: dict):
        with self._queue_lock:
            self._append(self.queue_path, {"op": "insert", "row": to_row(envelope)})

    def save_dispatch(self, report_uuid: str, unit_id: str, when_s: float):
        changes = {"status": "DISPATCHED", "assigned_unit_id": unit_id, "dispatched_at": _iso(when_s)}
        with self._queue_lock:
            self._append(self.queue_path, {"op": "update", "report_uuid": report_uuid, "changes": changes})

    def pending(self) -> int:
        with self._queue_lock:
            return len(self._read_queue())

    def queued_reports(self) -> list:
        """Reports not uploaded yet, so a restart without internet still shows them."""
        with self._queue_lock:
            queue = self._read_queue()
        rows = {}
        for operation in queue:
            if operation["op"] == "insert":
                rows[operation["row"]["report_uuid"]] = dict(operation["row"])
            elif operation["report_uuid"] in rows:
                rows[operation["report_uuid"]].update(operation["changes"])
        return [from_row(row) for row in rows.values()]

    def flush(self) -> int:
        """Upload queued writes in order. Stops at the first failure worth retrying."""
        sent = 0
        with self._flush_lock:
            while True:
                with self._queue_lock:
                    queue = self._read_queue()
                if not queue:
                    return sent
                operation = queue[0]
                try:
                    if operation["op"] == "insert":
                        self._request("POST", "on_conflict=report_uuid", operation["row"],
                                      prefer="resolution=ignore-duplicates,return=minimal")
                    else:
                        self._request("PATCH", f"report_uuid=eq.{quote(operation['report_uuid'])}",
                                      operation["changes"], prefer="return=minimal")
                    sent += 1
                except urllib.error.HTTPError as error:
                    detail = error.read()[:300].decode("utf-8", errors="replace")
                    if error.code not in REJECTED_CODES:
                        logger.warning(f"Supabase answered {error.code}; will retry. {detail}")
                        return sent
                    logger.error(f"Supabase refused a report ({error.code}): {detail}. "
                                 f"Moved to {self.queue_path}.rejected")
                    self._append(self.queue_path + ".rejected", operation)
                except OSError as error:  # no internet, DNS failure, timeout
                    logger.warning(f"Supabase unreachable ({error}); {len(queue)} write(s) waiting.")
                    return sent
                self._drop_first()

    def fetch(self, since_s: float | None = None, limit: int = 500) -> list:
        """Saved reports as dashboard envelopes: the newest `limit`, returned oldest first."""
        query = f"select=*&order=received_at.desc&limit={limit}"
        if since_s:
            query += f"&received_at=gte.{quote(_iso(since_s))}"
        try:
            rows = self._request("GET", query)
        except OSError as error:  # HTTPError is a subclass
            raise StoreError(str(error)) from error
        return [from_row(row) for row in reversed(rows or [])]


def load_env_file(path: str) -> dict:
    values = {}
    try:
        with open(path, encoding="utf-8-sig") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    name, value = line.split("=", 1)
                    values[name.strip()] = value.strip().strip("\"'")
    except FileNotFoundError:
        pass
    return values


def from_env(env_path: str, queue_path: str, environ=None) -> SupabaseStore | None:
    """A store if SUPABASE_URL and SUPABASE_SECRET_KEY are set, otherwise None."""
    values = {**load_env_file(env_path), **(os.environ if environ is None else environ)}
    url, key = values.get("SUPABASE_URL"), values.get("SUPABASE_SECRET_KEY")
    return SupabaseStore(url, key, queue_path) if url and key else None
