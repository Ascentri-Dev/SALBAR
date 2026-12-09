#!/usr/bin/env python3
"""
SALBAR LoRa Gateway Serial-to-WebSocket Bridge Daemon
Bridges LILYGO T3S3 SX1262 USB CDC Serial to the SALBAR Operator Web Dashboard.

Features:
- Auto-detects connected ESP32-S3 / USB Serial COM ports.
- Reads telemetry and emergency incident JSON lines from the Gateway.
- Broadcasts real-time events to Web Dashboard clients over WebSocket (ws://localhost:8080).
- Forwards human-approved dispatch downlink commands from the Dashboard to the Gateway via Serial.
- Includes a simulation/mock mode (--mock) for standalone testing.
"""

import argparse
import asyncio
import json
import logging
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from typing import Set, Any

import colorama
from colorama import Fore, Style
import serial
import serial.tools.list_ports

import supabase_store

try:
    from websockets.asyncio.server import serve, ServerConnection  # type: ignore
    from websockets.exceptions import ConnectionClosed  # type: ignore
    import websockets.http11
    # Increase HTTP header size and count limits to prevent HTTP 431 errors
    # caused by accumulated browser localhost cookies/session tokens.
    websockets.http11.MAX_LINE_LENGTH = 65536
    websockets.http11.MAX_NUM_HEADERS = 512
    WebSocketType = ServerConnection
except ImportError:
    import websockets  # type: ignore
    from websockets.exceptions import ConnectionClosed  # type: ignore
    if hasattr(websockets, "http11"):
        websockets.http11.MAX_LINE_LENGTH = 65536
        websockets.http11.MAX_NUM_HEADERS = 512
    serve = websockets.serve  # type: ignore
    WebSocketType = Any

colorama.init(autoreset=True)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format=f"{Fore.CYAN}%(asctime)s{Style.RESET_ALL} [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger("SALBAR-Bridge")

# Global connected WebSocket clients
connected_clients: Set[WebSocketType] = set()
client_locks: dict[Any, asyncio.Lock] = {}

# Recent reports. A dashboard asks for them when it connects, so a refresh does not lose them.
# Oldest first, one entry per report.
MAX_HISTORY = 200
incident_history: dict[str, dict] = {}

# Permanent storage in Supabase. None until main() finds the keys in the repo's .env file.
_HERE = os.path.dirname(os.path.abspath(__file__))
ENV_PATH = os.path.join(_HERE, "..", "..", ".env")
DB_QUEUE_PATH = os.path.join(_HERE, "db_queue.jsonl")
HISTORY_RELOAD_S = 24 * 3600  # how far back the map reloads after a restart
SYNC_RETRY_S = 15
store: supabase_store.SupabaseStore | None = None
sync_wake: asyncio.Event | None = None

# Global serial handle & mode
serial_conn = None
active_port_name = None
is_mock_mode = False


# Increment 1 field-test log. Every incident received becomes one row of
# test_log.tsv; the file is rewritten each time with a summary at the bottom,
# so it can be pasted into Google Sheets as is (no formulas needed).
TEST_LOG_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "test_log.tsv")
TEST_LOG_HEADER = ["#", "Time sent", "Report", "Delay (s)", "RSSI (dBm)", "GPS", "Position (lat, lng)",
                   "GPS +/- (m)", "Distance (m)", "On dashboard", "Result",
                   "Time received", "Report ID", "Node", "SNR (dB)", "Satellites", "Battery (%)",
                   "Gateway (lat, lng)", "Location / notes"]

# Gateway position for the distance column; set with --gateway-pos and remembered in this file.
GATEWAY_POS_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "gateway_pos.txt")
gateway_pos = None          # (lat, lng)
latest_telemetry = {}       # node id -> latest accuracy, satellites and battery it reported
last_incident_num = None    # to spot reports that never arrived
LAST_KNOWN_PASS_S = 120     # a last-known position up to this old still counts as PASS


def haversine_m(lat1, lng1, lat2, lng2):
    """Great-circle distance in meters."""
    import math
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 6371000 * 2 * math.asin(math.sqrt(a))


def parse_latlng(text: str):
    lat_s, lng_s = text.replace(" ", "").split(",")
    return float(lat_s), float(lng_s)


def sent_time_from_gps(sent_utc_ms, received_utc: datetime):
    """Turn the T-Beam's GPS 'ms since UTC midnight' stamp into a local datetime and a delay in seconds."""
    if not isinstance(sent_utc_ms, (int, float)):
        return None, None
    midnight = received_utc.replace(hour=0, minute=0, second=0, microsecond=0)
    sent_utc = midnight + timedelta(milliseconds=sent_utc_ms)
    # Send just before UTC midnight, received just after
    if sent_utc - received_utc > timedelta(hours=12):
        sent_utc -= timedelta(days=1)
    delay = (received_utc - sent_utc).total_seconds()
    if abs(delay) > 300:  # stale GPS time or a badly set laptop clock: don't report nonsense
        return None, None
    return sent_utc.astimezone(), delay


def _read_test_rows():
    """Data rows already in test_log.tsv (header and summary skipped).

    Cells are matched by column name, so a log written with fewer columns is read correctly.
    """
    rows = []
    if os.path.exists(TEST_LOG_PATH):
        with open(TEST_LOG_PATH, encoding="utf-8") as f:
            lines = f.read().splitlines()
        header = lines[0].split("\t") if lines else []
        for line in lines[1:]:
            if not line.strip():
                break  # blank line separates the summary
            cells = dict(zip(header, line.split("\t")))
            rows.append([cells.get(name, "") for name in TEST_LOG_HEADER])
    return rows


def _summary_rows(rows):
    col = TEST_LOG_HEADER.index

    def nums(name, source=rows):
        out = []
        for r in source:
            try:
                out.append(float(r[col(name)]))
            except (ValueError, IndexError):
                pass
        return out

    def fmt(v, d=2):
        return f"{v:.{d}f}" if v is not None else "-"

    sent = len(rows)
    received = sum(1 for r in rows if r[col("Result")] != "FAIL - not received")
    passed = sum(1 for r in rows if r[col("Result")].startswith("PASS"))
    # A negative delay means the laptop clock was wrong, so it is left out of the averages.
    delays = [d for d in nums("Delay (s)") if d >= 0]
    rssis = nums("RSSI (dBm)")
    # A last-known position is not where the handheld was when it sent, so only live ones count.
    dists = nums("Distance (m)", [r for r in rows if r[col("GPS")] == "LIVE"])
    return [
        ["Summary", "Reports sent", str(sent)],
        ["", "Reports received", str(received)],
        ["", "Packet delivery rate", f"{(received / sent * 100) if sent else 0:.0f}%"],
        ["", "Average delay (s)", fmt(sum(delays) / len(delays) if delays else None)],
        ["", "Max delay (s)", fmt(max(delays) if delays else None)],
        ["", "Average RSSI (dBm)", fmt(sum(rssis) / len(rssis) if rssis else None, 0)],
        ["", "Max distance (m)", fmt(max(dists) if dists else None, 1)],
        ["", "Tests passed", f"{passed} / {sent}"],
    ]


def _write_test_log(rows):
    with open(TEST_LOG_PATH, "w", encoding="utf-8", newline="") as f:
        f.write("\t".join(TEST_LOG_HEADER) + "\n")
        for r in rows:
            f.write("\t".join(r) + "\n")
        f.write("\n")
        for r in _summary_rows(rows):
            f.write("\t".join(r) + "\n")


def upgrade_test_log():
    """Rewrite an existing log with the current columns and summary."""
    if os.path.exists(TEST_LOG_PATH):
        _write_test_log(_read_test_rows())


def note_telemetry(payload: dict):
    """Remember what each handheld last reported; incident packets don't carry these."""
    latest = latest_telemetry.setdefault(payload.get("id"), {})
    acc = payload.get("accuracyMeters")
    if payload.get("gpsFix") is not False and isinstance(acc, (int, float)):
        latest["accuracy"] = acc
    for key in ("satellites", "batteryPercent"):
        if payload.get(key) is not None:
            latest[key] = payload[key]


def record_test_row(data: dict, inc_data: dict, dashboard_clients: int):
    """Add an incident to test_log.tsv and print it as a test card."""
    global last_incident_num
    try:
        rows = _read_test_rows()

        # Incident numbers count up on the T-Beam; a gap means reports were lost on the way.
        try:
            inc_num = int(str(inc_data.get("id", "")).rsplit("-", 1)[-1])
        except ValueError:
            inc_num = None
        if inc_num is not None and last_incident_num is not None and inc_num > last_incident_num + 1:
            for _ in range(min(inc_num - last_incident_num - 1, 20)):
                lost = dict.fromkeys(TEST_LOG_HEADER, "")
                lost.update({"#": str(len(rows) + 1), "Time sent": "-", "Report": "-",
                             "On dashboard": "-", "Result": "FAIL - not received"})
                rows.append(list(lost.values()))
                print(f"{Fore.RED}TEST #{len(rows)}: report sent but NOT RECEIVED (lost){Style.RESET_ALL}", flush=True)
        if inc_num is not None:
            last_incident_num = inc_num

        now_utc = datetime.now(timezone.utc)
        sent_local, delay = sent_time_from_gps(inc_data.get("sentUtcMs"), now_utc)
        if delay is not None and delay < 0:
            logger.warning(f"Delay came out as {delay:.2f} s, so the laptop clock is behind. "
                           "Sync the Windows clock; delay not recorded.")
            delay = None
        node = data.get("srcNode", "")
        telem = latest_telemetry.get(node, {})
        snr = data.get("snr")
        rssi = data.get("rssi")
        lat, lng = inc_data.get("lat"), inc_data.get("lng")
        has_pos = lat is not None and lng is not None
        source = inc_data.get("positionSource") or ("live" if has_pos else "none")
        age_s = inc_data.get("positionAgeS") or 0
        live = source == "live" and has_pos
        on_dashboard = dashboard_clients > 0
        gps_label = "LIVE" if live else (f"LAST {age_s}s" if has_pos else "NONE")

        if not on_dashboard:
            result = "FAIL - dashboard not open"
        elif live:
            result = "PASS"
        elif has_pos and age_s <= LAST_KNOWN_PASS_S:
            result = "PASS (last known)"
        elif has_pos:
            result = "FAIL - position too old"
        else:
            result = "FAIL - no GPS position"

        accuracy = telem.get("accuracy")
        values = {
            "#": str(len(rows) + 1),
            "Time sent": (sent_local or now_utc.astimezone()).strftime("%Y-%m-%d %H:%M:%S"),
            "Report": f"{inc_data.get('category', '')} / {inc_data.get('urgency', '')}",
            "Delay (s)": f"{delay:.2f}" if delay is not None else "",
            "RSSI (dBm)": f"{rssi:.0f}" if isinstance(rssi, (int, float)) else "",
            "GPS": gps_label,
            "Position (lat, lng)": f"{lat:.6f}, {lng:.6f}" if has_pos else "NONE",
            "GPS +/- (m)": f"{accuracy:.1f}" if live and accuracy is not None else "",
            "Distance (m)": (f"{haversine_m(gateway_pos[0], gateway_pos[1], lat, lng):.1f}"
                             if has_pos and gateway_pos else ""),
            "On dashboard": "Yes" if on_dashboard else "No",
            "Result": result,
            "Time received": now_utc.astimezone().strftime("%Y-%m-%d %H:%M:%S"),
            "Report ID": str(inc_data.get("id", "")),
            "Node": node,
            "SNR (dB)": f"{snr:.1f}" if isinstance(snr, (int, float)) else "",
            "Satellites": str(telem.get("satellites", "")),
            "Battery (%)": str(telem.get("batteryPercent", "")),
            "Gateway (lat, lng)": f"{gateway_pos[0]:.6f}, {gateway_pos[1]:.6f}" if gateway_pos else "",
        }
        row = [values.get(name, "") for name in TEST_LOG_HEADER]
        rows.append(row)
        _write_test_log(rows)

        color = Fore.GREEN if result.startswith("PASS") else Fore.RED
        print(
            f"{color}+---------------- TEST #{values['#']}: {result} ----------------+\n"
            f"| Report    : {values['Report ID']}  {values['Report']}  from {node}\n"
            f"| Sent      : {values['Time sent']}\n"
            f"| Delay     : {values['Delay (s)'] + ' s' if values['Delay (s)'] else '-- (no GPS time or clock wrong)'}\n"
            f"| Signal    : RSSI {values['RSSI (dBm)']} dBm, SNR {values['SNR (dB)'] or '--'} dB\n"
            f"| GPS       : {gps_label}, satellites {values['Satellites'] or '--'}\n"
            f"| Position  : {values['Position (lat, lng)']}{'  +/-' + values['GPS +/- (m)'] + ' m' if values['GPS +/- (m)'] else ''}\n"
            f"| Distance  : {values['Distance (m)'] + ' m from gateway' + ('' if live else ' (to last-known position)') if values['Distance (m)'] else '-- (no position or --gateway-pos not set)'}\n"
            f"| Battery   : {values['Battery (%)'] or '--'} %\n"
            f"| Dashboard : {values['On dashboard']}\n"
            f"+-----------------------------------------------------+{Style.RESET_ALL}",
            flush=True,
        )
    except Exception as ex:  # never let test logging break the bridge
        logger.warning(f"Could not write test log: {ex}")


async def safe_send(ws: WebSocketType, message: str):
    """Safely send a message to a client using a per-connection lock to prevent ConcurrencyError."""
    lock = client_locks.setdefault(ws, asyncio.Lock())
    async with lock:
        await ws.send(message)


def find_esp32_port() -> str | None:
    """Auto-detect connected USB serial port likely matching the T3S3."""
    ports = list(serial.tools.list_ports.comports())
    for p in ports:
        desc = (p.description or "").lower()
        hwid = (p.hwid or "").lower()
        # ESP32-S3 native USB CDC usually shows as "USB JTAG/serial debug unit", "USB Serial Device", or "Espressif"
        if any(term in desc or term in hwid for term in ["espressif", "usb serial", "jtag", "ch34", "cp210"]):
            return p.device
    if ports:
        return ports[0].device
    return None


def remember_incident(envelope: dict) -> str:
    """Keep an incident for dashboards that connect later. Returns the JSON to broadcast."""
    envelope.setdefault("timestamp", time.time())
    key = str(supabase_store.ensure_report_uuid(envelope)["data"]["reportUuid"])
    if key not in incident_history:
        incident_history[key] = envelope
        save_to_database(envelope)
    while len(incident_history) > MAX_HISTORY:
        del incident_history[next(iter(incident_history))]
    return json.dumps(envelope)


def save_to_database(envelope: dict):
    if not store:
        return
    try:
        store.save(envelope)
    except Exception as ex:  # a storage problem must never stop a report reaching the dashboard
        logger.error(f"Could not queue report for the database: {ex}")
    if sync_wake:
        sync_wake.set()


def mark_dispatched(report_uuid: str, unit_id: str, agencies=None):
    """Remember an approved dispatch, both for refreshes and in the database."""
    now = time.time()
    envelope = incident_history.get(report_uuid)
    if envelope:
        updates = {"status": "DISPATCHED", "assignedUnitId": unit_id, "dispatchedAt": now}
        if isinstance(agencies, list) and agencies:
            updates["dispatchedAgencies"] = agencies
        envelope["data"].update(updates)
    if not store:
        return
    try:
        store.save_dispatch(report_uuid, unit_id, now)
    except Exception as ex:
        logger.error(f"Could not queue dispatch for the database: {ex}")
    if sync_wake:
        sync_wake.set()


def _merge_into_history(envelopes: list):
    """Add saved reports to the in-memory history, keeping it in time order."""
    merged = dict(incident_history)
    for envelope in envelopes:
        key = str(envelope["data"].get("reportUuid"))
        # A copy received again has no status yet, so the saved one knows more.
        if "status" not in (merged.get(key) or {}).get("data", {}):
            merged[key] = envelope
    newest = sorted(merged.items(), key=lambda item: item[1].get("timestamp", 0))[-MAX_HISTORY:]
    incident_history.clear()
    incident_history.update(newest)


async def load_saved_history() -> bool:
    """Reload the last day of reports. False if Supabase could not be reached."""
    since = time.time() - HISTORY_RELOAD_S
    _merge_into_history([e for e in store.queued_reports() if e.get("timestamp", 0) >= since])
    try:
        saved = await asyncio.to_thread(store.fetch, since, MAX_HISTORY)
    except supabase_store.StoreError as ex:
        logger.warning(f"Could not reload saved reports yet: {ex}")
        return False
    _merge_into_history(saved)
    for envelope in saved:  # a dashboard may have asked before this finished
        await broadcast_to_clients(json.dumps(envelope))
    logger.info(f"Reloaded {len(saved)} report(s) from the database.")
    return True


async def archive_reply() -> dict:
    """Every saved report for the archive screen, or this session's if the database is unreachable."""
    records, source = [], "memory"
    if store:
        try:
            records = await asyncio.to_thread(store.fetch)
            source = "database"
        except supabase_store.StoreError as ex:
            logger.warning(f"Archive could not read the database: {ex}")
    known = {r["data"].get("reportUuid") for r in records}
    records += [e for key, e in incident_history.items() if key not in known]
    records.sort(key=lambda e: e.get("timestamp", 0))
    return {"type": "ARCHIVE", "source": source, "records": records}


async def database_sync_task():
    """Upload queued writes as they arrive, and keep retrying while there is no internet."""
    history_loaded = False
    while True:
        sync_wake.clear()
        try:
            await asyncio.to_thread(store.flush)
            if not history_loaded:
                history_loaded = await load_saved_history()
        except Exception as ex:
            logger.error(f"Database sync failed: {ex}")
        try:
            await asyncio.wait_for(sync_wake.wait(), SYNC_RETRY_S)
        except asyncio.TimeoutError:
            pass


async def broadcast_to_clients(message: str):
    """Send JSON payload to all connected dashboard frontend clients."""
    if not connected_clients:
        return 0
    disconnected = set()
    for ws in list(connected_clients):
        try:
            await safe_send(ws, message)
        except Exception:
            disconnected.add(ws)
    connected_clients.difference_update(disconnected)
    for ws in disconnected:
        client_locks.pop(ws, None)
    return len(connected_clients)


async def serial_reader_task(port: str, baud: int):
    """Continuously read lines from the gateway serial port and broadcast."""
    global serial_conn, active_port_name
    active_port_name = port

    while True:
        try:
            logger.info(f"{Fore.YELLOW}Opening serial connection to {port} @ {baud} baud...{Style.RESET_ALL}")
            serial_conn = serial.Serial(port, baudrate=baud, timeout=1.0, write_timeout=1.0)
            try:
                serial_conn.dtr = True
            except Exception:
                pass
            logger.info(f"{Fore.GREEN}✓ Connected to LoRa Gateway on {port}{Style.RESET_ALL}")
            
            # Broadcast status update
            await broadcast_to_clients(json.dumps({
                "type": "GATEWAY_STATUS",
                "connected": True,
                "port": port,
                "timestamp": time.time()
            }))

            loop = asyncio.get_running_loop()

            while serial_conn and serial_conn.is_open:
                # Read line asynchronously using executor to avoid blocking the event loop
                line = await loop.run_in_executor(None, serial_conn.readline)
                if not line:
                    continue
                
                raw_str = line.decode("utf-8", errors="replace").strip()
                if not raw_str:
                    continue

                try:
                    data = json.loads(raw_str)
                    msg_type = data.get("type") or data.get("status")
                    
                    if msg_type == "TELEMETRY":
                        node = data.get("srcNode", "???")
                        rssi = data.get("rssi", 0)
                        payload = data.get("data", {})
                        lat = payload.get("lat")
                        lng = payload.get("lng")
                        batt = payload.get("batteryPercent")
                        sats = payload.get("satellites")
                        if payload.get("gpsFix") is False:
                            if payload.get("gpsModuleOk") is False:
                                coords_str = f" Lat=---------- Lng=----------- {Fore.RED}GPS=NO_DATA (module silent){Style.RESET_ALL}"
                            else:
                                in_view = payload.get("satellitesInView")
                                trk = payload.get("satellitesTracked")
                                strong = payload.get("satellitesStrong")
                                max_snr = payload.get("maxSnr")
                                sig_str = f" tracked={trk} strong={strong} best_snr={max_snr}dB" if trk is not None else ""
                                if payload.get("rxFixMode") is not None:
                                    mode_names = {0: "?", 1: "NONE", 2: "2D", 3: "3D"}
                                    sig_str += (f" module_fix={mode_names.get(payload.get('rxFixMode'), '?')}"
                                                f" rmc={'A' if payload.get('rxRmcValid') else 'V'}"
                                                f" gga_q={payload.get('rxGgaQuality')}")
                                if payload.get("ubxReply") is False:
                                    sig_str += f" {Fore.RED}ubx=NO_REPLY{Style.RESET_ALL}{Fore.YELLOW}"
                                elif payload.get("ubxEphemeris") is not None:
                                    sig_str += (f" eph={payload.get('ubxEphemeris')}"
                                                f" locked={payload.get('ubxLocked')}"
                                                f" used={payload.get('ubxUsed')}")
                                coords_str = f" Lat=---------- Lng=----------- {Fore.YELLOW}GPS=ACQUIRING in_view={in_view}{sig_str}{Style.RESET_ALL}"
                        elif lat is not None and lng is not None:
                            acc = payload.get("accuracyMeters")
                            acc_str = f" +/-{acc:.1f}m" if acc is not None else ""
                            in_view = payload.get("satellitesInView")
                            sats_str = f" sats={sats}/{in_view}" if sats is not None else ""
                            coords_str = f" Lat={Fore.GREEN}{lat:.6f}{Style.RESET_ALL} Lng={Fore.GREEN}{lng:.6f}{Style.RESET_ALL} {Fore.GREEN}GPS=FIX{Style.RESET_ALL}{acc_str}{sats_str}"
                        else:
                            coords_str = ""
                        note_telemetry(payload)
                        batt_str = f" Batt={batt}%" if batt is not None else ""
                        logger.info(f"{Fore.BLUE}[LoRa Telemetry]{Style.RESET_ALL} Node={Fore.WHITE}{node}{Style.RESET_ALL} RSSI={rssi}dBm{coords_str}{batt_str}")
                    elif msg_type == "INCIDENT":
                        inc_data = data.get("data", {})
                        inc_id = inc_data.get("id", "???")
                        urgency = inc_data.get("urgency", "???")
                        if inc_data.get("gpsFix") is False:
                            loc_str = f" {Fore.YELLOW}Location=NO_GPS_FIX{Style.RESET_ALL}"
                        elif inc_data.get("lat") is not None:
                            loc_str = f" Lat={inc_data['lat']:.6f} Lng={inc_data['lng']:.6f}"
                        else:
                            loc_str = ""
                        category = inc_data.get("category", "???")
                        rssi = data.get("rssi")
                        rssi_str = f" RSSI={rssi:.0f}dBm" if isinstance(rssi, (int, float)) else ""
                        logger.info(f"{Fore.RED}[LoRa Incident!]{Style.RESET_ALL} ID={inc_id} Category={category} Urgency={Fore.RED}{urgency}{Style.RESET_ALL}{rssi_str}{loc_str}")
                    else:
                        logger.info(f"{Fore.MAGENTA}[Gateway Msg]{Style.RESET_ALL} {raw_str}")

                    # Forward directly to web dashboard
                    if msg_type == "INCIDENT":
                        raw_str = remember_incident(data)
                    delivered = await broadcast_to_clients(raw_str)
                    if msg_type == "INCIDENT":
                        record_test_row(data, data.get("data", {}), delivered or 0)

                except json.JSONDecodeError:
                    # Non-JSON or debug message from ESP32
                    logger.info(f"{Fore.LIGHTBLACK_EX}[RAW SERIAL]{Style.RESET_ALL} {raw_str}")

        except serial.SerialException as ex:
            logger.warning(f"{Fore.RED}Serial error on {port}: {ex}. Retrying in 3 seconds...{Style.RESET_ALL}")
            if serial_conn:
                try:
                    serial_conn.close()
                except Exception:
                    pass
                serial_conn = None

            await broadcast_to_clients(json.dumps({
                "type": "GATEWAY_STATUS",
                "connected": False,
                "port": port,
                "error": str(ex),
                "timestamp": time.time()
            }))
            await asyncio.sleep(3)
        except Exception as ex:
            logger.error(f"Unexpected serial reader error: {ex}")
            await asyncio.sleep(2)


async def mock_generator_task():
    """Generates simulated telemetry and incident stream when running in --mock mode."""
    logger.info(f"{Fore.CYAN}Starting simulation generator loop...{Style.RESET_ALL}")
    
    # Broadcast initial online status
    await broadcast_to_clients(json.dumps({
        "type": "GATEWAY_STATUS",
        "connected": True,
        "port": "MOCK_VIRTUAL_T3S3",
        "timestamp": time.time()
    }))

    seq = 100
    # Send initial telemetry after a brief delay
    await asyncio.sleep(1)
    while True:
        seq += 1

        # Simulate periodic telemetry from SAR-01
        telem_msg = {
            "type": "TELEMETRY",
            "srcNode": "SAR-01",
            "rssi": -68.0,
            "snr": 9.2,
            "seq": seq,
            "data": {
                "id": "SAR-01",
                "lat": 10.3142 + (seq % 10) * 0.0001,
                "lng": 123.8875 + (seq % 10) * 0.0001,
                "accuracyMeters": 2.1,
                "kalmanFiltered": True,
                "batteryVoltage": 4.02,
                "batteryPercent": 87,
                "status": "AVAILABLE",
                "fatigueScore": 29,
                "relayedReportsCount": 7
            }
        }
        await broadcast_to_clients(json.dumps(telem_msg))
        logger.info(f"{Fore.BLUE}[MOCK LoRa Telemetry]{Style.RESET_ALL} SAR-01 update sent to {len(connected_clients)} client(s)")
        await asyncio.sleep(5)


async def websocket_handler(websocket, path=None):
    """Handles incoming WebSocket connections from the Web Dashboard."""
    connected_clients.add(websocket)
    client_ip = websocket.remote_address
    logger.info(f"{Fore.GREEN}Dashboard client connected: {client_ip}{Style.RESET_ALL} (Total: {len(connected_clients)})")

    # Send current gateway status immediately upon connection.
    # The cloud relay closes right after sending, so a failure here must still fall through
    # to the read loop below or its report would be lost.
    try:
        await safe_send(websocket, json.dumps({
            "type": "GATEWAY_STATUS",
            "connected": is_mock_mode or (serial_conn is not None and serial_conn.is_open),
            "port": "MOCK_VIRTUAL_T3S3" if is_mock_mode else (active_port_name or "NONE"),
            "timestamp": time.time()
        }))
    except ConnectionClosed:
        pass

    try:
        async for message in websocket:
            try:
                cmd_data = json.loads(message)
                if cmd_data.get("type") == "INCIDENT" and cmd_data.get("data"):
                    inc_data = cmd_data["data"]
                    logger.info(
                        f"{Fore.GREEN}[Cloud Relay Incident]{Style.RESET_ALL} "
                        f"ID={inc_data.get('id')} Cat={inc_data.get('category')} "
                        f"Urgency={inc_data.get('urgency')}"
                    )
                    await broadcast_to_clients(remember_incident(cmd_data))
                    continue

                if cmd_data.get("cmd") == "HISTORY":
                    for envelope in list(incident_history.values()):
                        await safe_send(websocket, json.dumps(envelope))
                    continue

                if cmd_data.get("cmd") == "ARCHIVE":
                    await safe_send(websocket, json.dumps(await archive_reply()))
                    continue

                logger.info(f"{Fore.YELLOW}[Dashboard Command Received]{Style.RESET_ALL} {message}")

                # The database ID and agency list are for the bridge/dashboard; gateway uses compact notes
                report_uuid = cmd_data.pop("reportUuid", None)
                agencies = cmd_data.pop("agencies", None)
                if cmd_data.get("cmd") == "DISPATCH":
                    if report_uuid:
                        mark_dispatched(report_uuid, str(cmd_data.get("targetUnit", "")), agencies)
                    message = json.dumps(cmd_data)
                
                # Forward command to gateway serial connection
                if serial_conn and serial_conn.is_open:
                    try:
                        serial_conn.write((message + "\n").encode("utf-8"))
                    except Exception as ex:
                        logger.error(f"Error writing to gateway serial: {ex}")
                    await safe_send(websocket, json.dumps({
                        "type": "DOWNLINK_ACK",
                        "status": "FORWARDED_TO_GATEWAY",
                        "timestamp": time.time()
                    }))
                elif is_mock_mode:
                    logger.info(f"{Fore.GREEN}[MOCK LoRa Downlink Transmitted]{Style.RESET_ALL} Downlink sent over simulated RF to {cmd_data.get('targetUnit')}")
                    await safe_send(websocket, json.dumps({
                        "type": "DOWNLINK_ACK",
                        "status": "FORWARDED_TO_GATEWAY_MOCK",
                        "timestamp": time.time()
                    }))
                else:
                    logger.warning("Received dispatch command, but Gateway serial port is not connected!")
                    await safe_send(websocket, json.dumps({
                        "type": "DOWNLINK_ACK",
                        "status": "SERIAL_PORT_OFFLINE",
                        "timestamp": time.time()
                    }))

            except json.JSONDecodeError:
                logger.error(f"Malformed JSON from dashboard client: {message}")

    except ConnectionClosed:
        pass
    finally:
        connected_clients.discard(websocket)
        client_locks.pop(websocket, None)
        logger.info(f"Dashboard client disconnected: {client_ip} (Remaining: {len(connected_clients)})")


async def main():
    global is_mock_mode
    parser = argparse.ArgumentParser(description="SALBAR Gateway Serial-to-WebSocket Bridge")
    parser.add_argument("--port", type=str, default=None, help="Serial COM port (e.g. COM3 or /dev/ttyUSB0)")
    parser.add_argument("--baud", type=int, default=115200, help="Serial baud rate (default: 115200)")
    parser.add_argument("--ws-port", type=int, default=8080, help="WebSocket port (default: 8080)")
    parser.add_argument("--mock", action="store_true", help="Run with simulated LoRa packets")
    parser.add_argument("--gateway-pos", type=str, default=None,
                        help='Gateway location "lat,lng" used to compute each report distance (remembered for later runs)')
    args = parser.parse_args()

    global gateway_pos
    try:
        if args.gateway_pos:
            gateway_pos = parse_latlng(args.gateway_pos)
            with open(GATEWAY_POS_PATH, "w", encoding="utf-8") as f:
                f.write(f"{gateway_pos[0]},{gateway_pos[1]}\n")
        elif os.path.exists(GATEWAY_POS_PATH):
            with open(GATEWAY_POS_PATH, encoding="utf-8") as f:
                gateway_pos = parse_latlng(f.read().strip())
    except ValueError:
        logger.error('--gateway-pos must look like "10.299312,123.876501"')
        return
    if gateway_pos:
        logger.info(f"Gateway position for distances: {gateway_pos[0]:.6f}, {gateway_pos[1]:.6f}")
    else:
        logger.warning('No gateway position set; distance column stays empty. Use --gateway-pos "lat,lng"')

    try:
        upgrade_test_log()
    except OSError as ex:
        logger.warning(f"Could not update test log: {ex}")

    port = args.port
    if not args.mock and not port:
        port = find_esp32_port()
        if not port:
            logger.warning(f"{Fore.RED}No active COM port detected!{Style.RESET_ALL}")
            logger.info("Falling back to --mock simulation mode. Pass --port COMx to specify manually.")
            args.mock = True
        else:
            logger.info(f"Auto-detected ESP32 serial port: {Fore.GREEN}{port}{Style.RESET_ALL}")

    is_mock_mode = args.mock

    global store, sync_wake
    store = supabase_store.from_env(ENV_PATH, DB_QUEUE_PATH)
    if store:
        sync_wake = asyncio.Event()
        sync_task = asyncio.create_task(database_sync_task())  # noqa: F841 (keeps the task alive)
        logger.info(f"Saving reports to Supabase ({store.url}); {store.pending()} write(s) waiting.")
    else:
        logger.warning("SUPABASE_URL / SUPABASE_SECRET_KEY not set in .env; reports are NOT saved.")

    # Start WebSocket server
    ws_server = await serve(websocket_handler, "0.0.0.0", args.ws_port)
    logger.info(f"{Fore.GREEN}✓ WebSocket server started at ws://localhost:{args.ws_port}{Style.RESET_ALL}")

    # Start either real serial reader or mock generator
    if args.mock:
        asyncio.create_task(mock_generator_task())
    else:
        asyncio.create_task(serial_reader_task(port, args.baud))

    try:
        await asyncio.Future()  # run forever
    except asyncio.CancelledError:
        pass
    finally:
        ws_server.close()
        await ws_server.wait_closed()
        if serial_conn and serial_conn.is_open:
            serial_conn.close()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        logger.info("\nShutting down SALBAR Serial Bridge...")
