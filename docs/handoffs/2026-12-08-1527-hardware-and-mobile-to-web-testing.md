# Handoff: SALBAR bench setup, field log, and mobile-to-dashboard testing

Date: 2026-12-08 15:27 · Branch: `develop` · Last commit: `1ef73b2` (Merge PR #12 from feat/mobile-app)

## Goal
The session was a series of hands-on requests for the thesis prototype. The latest finished one: "when a user sends a report from mobile app it will also reflect on the web app", and "add that so reports stay after refresh". No new task has been given yet; the user asked for this handoff to continue next session.

## Current state
Done:
- Breadboard wiring instructions given (OLED + 4 buttons, same 8 signals as PCB J1).
- Field log gained columns (time received, report ID, node, SNR, satellites, battery, gateway position). Committed in `2a62394`.
- Mobile app runs on the user's Android phone through Expo Go. `node_modules` was missing; installed and Expo patch versions updated.
- Phone report reaches the dashboard: phone, cloud relay (:8000), bridge (:8080), dashboard (:5173).
- Popup now says "Report Sent" or "Report Saved Offline" (with the failure reason).
- Bridge keeps the last 200 reports in memory; the dashboard asks for them on connect, so a refresh keeps them.
- After the bridge restart, the relay's 5 reports were resent and confirmed in the bridge history.

Not done / pending:
- Nothing from this session's later work is committed.
- The user has not confirmed that the dashboard shows QUEUE (5) or that the new popup looks right on the phone.
- PCB is milled but soldering is postponed by the user ("we will not solder our pcb now yet").

## Files touched
Uncommitted:
- `apps/mobile/App.tsx`: `onReportSaved` uploads the new report and returns the result.
- `apps/mobile/src/screens/ReportScreen.tsx`: popup reflects the upload result.
- `apps/mobile/src/sync/reportSavedAlert.ts` (new): popup text.
- `apps/mobile/package.json`, `package-lock.json`: expo ~58.1.1, expo-crypto ~58.0.9, expo-location ~58.0.24, expo-network ~58.0.6.
- `apps/web-dashboard/src/hooks/useGatewayBridge.ts`: sends `{cmd:'HISTORY'}` on open; uses `payload.timestamp` for report time.
- `services/serial-bridge/bridge.py`: `incident_history`, `remember_incident`, `HISTORY` command; status send tolerates an early close.
- `services/serial-bridge/test_bridge_history.py` (new).
- `services/serial-bridge/test_log.tsv`: rewritten with the new columns when the bridge started; rows unchanged.

Committed during the session (by the user): `services/serial-bridge/bridge.py` log changes and `test_bridge_log.py`.

Local only, gitignored: `apps/mobile/.env` sets `EXPO_PUBLIC_CLOUD_RELAY_URL` to the laptop's hotspot address.

## Decisions made
- History is sent only when a client asks. Pushing it on every connect would reach the cloud relay too, which never reads, and the tests hung that way.
- Negative delays are not recorded or averaged (they mean the laptop clock is wrong); old raw rows were left as they were.
- "Max distance" in the log summary counts only live GPS positions.
- The user wants real values, not fake ones, in the log and distance.
- The user's global preference is caveman (terse) replies, with normal mode for design, review and reasoning-heavy work.

## Verified vs assumed
Verified:
- `python -m unittest test_bridge_history test_bridge_log` (in `services/serial-bridge`): 12 tests OK.
- Dashboard typecheck (`tsc -p tsconfig.app.json --noEmit`) and mobile `npm run typecheck` passed; Android bundle export built.
- Refresh keeps reports: real dashboard in headless Chrome against a new bridge on a spare port (1 report, 2 after a live one, 2 after reload).
- Servers listening at 15:27: Expo 8081, dashboard 5173, bridge 8080, relay 8000. Wi-Fi is the `AndroidAP_7446` hotspot, profile Private.

Assumed / unchecked:
- Why one live report (`MOB-51547`) did not show in the user's tab: guessed to be a stale tab, never reproduced.
- The popup change has not been seen on the phone.
- Saved gateway position `10.2991903, 123.8764561` (`gateway_pos.txt`, tracked in git) is assumed to still be where the gateway is.
- LoRa range figures given (about 11 km theory at 2 m gateway height, 18 km at 10 m, 500 m to a few km realistic) are calculations, not measurements. Farthest measured: 60.9 m.
- Fit of 12×12 mm buttons in breadboard rows d and g was derived from dimensions, not tried.

## Open questions
None awaiting an answer. Offered but not requested: relay serving the dashboard without the bridge; custom Expo development build for BLE.

## Next steps
1. Ask the user whether the dashboard shows the 5 reports and whether the new popup appears.
2. Commit the uncommitted work if the user asks (branch first, since `develop` is checked out).
3. If wanted before the demo: remove placeholder data on the dashboard (see Gotchas).
4. BLE phone-to-T-Beam testing needs a development build (`expo-dev-client` is not in dependencies).
5. PCB, when resumed: solder C1, buttons, OLED, then 8 wires at J1; check 3V3 to GND is not shorted.

## Gotchas
- The bridge must run for phone reports to appear, even without LoRa hardware. With the gateway unplugged, `python bridge.py --port COM9` prints retry warnings that are harmless. Do not use `--mock` (adds fake data).
- The relay returns success even if the bridge is down, so the phone shows "Sent" and the dashboard gets nothing. The relay also holds reports only in memory.
- Report history is lost on bridge restart; dispatch status is not kept across refresh.
- Changing network changes the laptop IP: update `apps/mobile/.env` and restart with `npx expo start -c`. Windows firewall allows Python inbound only on Private networks.
- Expo Go cannot use `react-native-ble-plx`, so BLE relay is unavailable there.
- Dashboard placeholders: `SAR-01` comes from `apps/web-dashboard/src/data/mockCadData.ts` and shows with the T-Beam off; the language tag is hardcoded "Cebuano" in `useGatewayBridge.ts`.
- Laptop clock: the Windows time service was not running, and today's log rows 15 and 16 have delay `-1.99`. The user was told to press "Sync now"; not confirmed.
- `docs/specs/salbar-front-board-context.md` is partly stale (says firmware uses SSD1306 and BACK is pending; firmware uses SH1106 and BACK works). The master copy is in `C:\Thesis\PCB\`.
- `docs/handoffs/` is not gitignored in this repo.
