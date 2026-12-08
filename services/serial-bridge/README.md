# LoRa Gateway Serial Bridge Daemon (`services/serial-bridge`)

## Overview
A background service running on the host coordination computer that interfaces directly with the central LoRa gateway unit over a USB-to-UART serial connection.

## Responsibilities
- **Serial Stream Processing**: Reads JSON-formatted telemetry and emergency incident packets emitted by the LilyGO T3S3 gateway unit over native USB CDC Serial.
- **WebSocket Streaming**: Exposes `ws://localhost:8080` broadcasting live packet events to the Operator Web Dashboard.
- **Downlink Framing**: Serializes human-approved dispatch commands from the web dashboard and writes them over serial to the gateway for over-the-air LoRa downlink.
- **Automatic Port Recovery**: Automatically scans for connected ESP32-S3 devices, handles disconnections, and supports `--mock` simulation mode.

## Installation & Running

1. **Install dependencies**:
   ```bash
   cd services/serial-bridge
   pip install -r requirements.txt
   ```

2. **Run bridge daemon (Auto-detect port)**:
   ```bash
   python bridge.py
   ```

3. **Specify explicit COM port**:
   ```bash
   python bridge.py --port COM5
   ```

4. **Run in Mock Simulation mode (when hardware is disconnected)**:
   ```bash
   python bridge.py --mock
   ```

## Saving reports (Supabase)

The bridge saves every report (LoRa and mobile) and every approved dispatch to the `incidents` table.

1. Copy `.env.example` at the repository root to `.env` and set `SUPABASE_URL` and `SUPABASE_SECRET_KEY`.
2. Create the table once: `npx supabase link --project-ref <ref>`, then `npx supabase db push --remote`. The migration is in `supabase/migrations/`.
3. Start the bridge. It prints `Saving reports to Supabase`.

- **Without internet**, writes wait in `db_queue.jsonl` and upload when the connection returns. A write the database refuses is moved to `db_queue.jsonl.rejected`.
- **After a restart**, the command map reloads the last 24 hours. The Incident Archive screen lists the newest 500 reports.
- **Without `.env`**, the bridge still runs but saves nothing.

Run the tests (they use a local stand-in, never the real database):

```bash
python -m unittest test_bridge_database test_supabase_store test_bridge_history test_bridge_log
```
