# SALBAR gateway (T3-S3): enclosure status

> **STATUS: PARTIAL - NOT APPROVED FOR PRINTING.**
> Enclosure v1 is a design draft for the adviser (Increment 2: "Gateway unit enclosure 3D CAD design completed
> (pre-fabrication)"). Everything in "Confirm before printing" must be ticked before any part is printed.
> Written 2026-12-10 (v1 edited the same day: USB-C plug stand-in removed from the model; antenna stand-in resized to the team's stock stubby antenna;
> USB-C socket brought to 3.1 mm behind the end wall (was ~12 mm, hard to plug); right-end screw replaced by 2 hooks). Copies: `C:\Thesis\Enclosure\GATEWAY_ENCLOSURE_STATUS.md` and
> `C:\SALBAR\docs\handoffs\2026-12-10-gateway-enclosure-status.md` (keep both identical; update the date when edited).

---

## 1. Where things are

| What | Location |
|---|---|
| **Enclosure v1 (current)** - STEP for Fusion, STLs, renders, script, README | `C:\Thesis\Enclosure\gateway_v1_2026-12-10\` |
| Main file to open in Fusion | `gateway_v1_2026-12-10\SALBAR_Gateway_Enclosure_v1.step` |
| Generator (all sizes in the PARAMETERS block) | `gateway_v1_2026-12-10\salbar_gateway_v1.py` (+ `render_gw.py`) |
| Official T3-S3 3D model + drawing used for dimensions | `gateway_v1_2026-12-10\lilygo_official\` (from github.com/Xinyuan-LilyGO/LilyGo-LoRa-Series -> `dimensions/T3S3.7z`, `T3S3 V1.3.dxf`) |
| Handheld enclosure (same style, same workflow) | `C:\Thesis\Enclosure\HANDHELD_ENCLOSURE_STATUS.md` |

Regenerate: `pip install cadquery pyvista`, then
`python salbar_gateway_v1.py lilygo_official\T3S3-oled.stp <outdir>` (prints `"problems": []` when nothing touches),
then `python render_gw.py <outdir>`.

---

## 2. Decisions made (2026-12-10)

| Decision |
|---|
| Gateway stays **indoors** at the barangay hall / LGU office, next to the host laptop. |
| **Custom 3D-printed case** instead of the bought IP65 box: indoors, a weatherproof box is not needed; the USB link keeps the gateway next to the laptop anyway (passive USB max ~5 m); a printed case shows the OLED, matches the handheld, and is a real CAD deliverable. |
| **Power = USB from the laptop only, no battery.** The gateway must stay connected to the laptop while SALBAR runs: USB carries power and all data, and `bridge.py`/dashboard run on the laptop. During a blackout the laptop battery (+ power bank / small UPS) keeps the station running. Laptop: no sleep while plugged in, Windows "USB selective suspend" off. |
| Case **lies flat, OLED up**, seen through a clear 1.5 mm acrylic window with an orange frame. Text reads with **USB-C on the right** (confirmed by the team). |
| Antenna **option A**: the board's own right-angle **SMA jack goes through the back wall**, no pigtail. A **90-degree SMA adapter** (male -> female) makes the stock antenna **stand vertical** (a horizontal antenna would lose ~10-20 dB against the vertical handheld antennas). A magnetic-mount antenna on a cable can be added later on the same jack. |
| RST + ON/OFF slide switch reached through slots in the **front** wall (pen tip). BOOT through a **pinhole on top** with a guide tube. |
| **USB-C socket close to the wall (3.1 mm deep)** so the cable plugs in easily. Because of that there is no room for a screw at the right end. |
| Closing: **2 hidden M3 screws** from underneath at the **left** end (heat-set inserts in the top shell) + **2 hooks** at the **right** end (tab on the top shell, nub catches under a ledge in the bottom shell's end wall through a window hidden by the band). Assembly: right end in ~1 mm to the left, slide right to hook, lower the left end, screw. |
| Corner radius **R6.5** (was R8) so the inside corner clears the board and its QWIIC socket at the right end. |
| microSD slot, battery plug and QWIIC sockets stay covered (not used by SALBAR). The microSD slot is the metal part next to the USB-C on the OLED side (LILYGO wiki: T3-S3 has a microSD/TF slot). |
| Splash-safe only, no gaskets (indoor). |
| Same look as the handheld v2: black, orange band at the seam, orange screen frame, engraved "SALBAR" + "GATEWAY". PETG. Band printed separately in orange. |

---

## 3. Current v1 numbers

- Body **80.2 x 33.3 x 19.9 mm**; **84.5 x 37.6 mm** with the band, corner R6.5. Adapter + stock stubby antenna stand at the back; antenna tip ~64 mm above the desk.
- Wall 2.5 mm (top 3.0 mm). Shells split 6.25 mm above the bottom, through the SMA axis.
- Screen: view opening **22.6 x 16.4 mm** (OLED glass minus 1 mm each side, shows the whole active area); acrylic **28.6 x 22.4 x 1.5 mm**.
- USB-C opening **13.4 x 8 mm**, socket **3.1 mm** behind the outside of the wall. RST slot 2.4 x 4 mm. ON/OFF slot 7.6 x 1.9 mm.
- Printed parts: top_shell, bottom_shell, band, screen_bezel (~30 g PETG total). Not printed: window_acrylic, everything `ref_*`.
- Collision check: clean. Smallest gaps: board on its posts 0.05 mm, hold-down pins 0.2 mm, OLED to top 0.7 mm, SMA to cradle 0.5 mm.

---

## 4. Confirm before printing (tick each with a date)

### 4a. Measurements (a ruler is enough for these; values the model assumes)
The SMA jack is **not** in LILYGO's 3D model - its numbers come from the team's photos.
- [ ] ____ SMA: the threaded part **starts ~3.9 mm** past the board edge and the **tip is ~9.0 mm** past it.
- [ ] ____ SMA: axis (centre of the jack) **~3.25 mm** above the chip-side face of the board (seen from the side).
- [ ] ____ SMA: footprint at the official 5-hole pattern (jack centre ~14.5 mm from the USB end, ~5 mm from the long edge).
- [ ] ____ USB-C cable: moulded plug no bigger than **12.2 x 6.5 mm** (opening is 13.4 x 8).
- [ ] ____ RST side button: actuator within the slot height (slot spans 1.1-5.1 mm below the chip-side face of the board).
- [ ] ____ ON/OFF lever: which end is ON, and the lever moves only inside the slot (lever centre ~11.3 mm from the USB-end board edge).
- [ ] ____ OLED text: with the gateway running, text upright when USB-C is on the right (team says yes - check once in the printed case).
- [ ] ____ Status LED (GPIO37) position - not exposed in v1 (RX/TX counts show on the OLED). Add a light hole if wanted.

### 4b. Parts to buy / confirm
- [ ] ____ **90-degree SMA adapter, SMA male -> SMA female** (SMA, **not RP-SMA**). Hex nut <= 8 mm (band cut-out is 10.6 mm).
- [ ] ____ 1.5 mm clear acrylic (cut 28.6 x 22.4 mm). Can come from the same sheet as the handheld window.
- [ ] ____ 2 x **M3 x 8** (Allen or Phillips) + 2 x **M3 brass heat-set inserts** (~4.6 OD, 5-6 mm long, 4.0 mm hole).
- [ ] ____ 2 x **M2 x 6** pan-head self-tapping (board -> posts).
- [ ] ____ 4 x stick-on rubber feet (~8 mm).
- [ ] ____ USB-C **data** cable (not charge-only), 1-2 m.

### 4c. Design checks still open
- [ ] ____ Print the **bottom shell first** (~1 h) and test-fit the board: posts under the 2 holes, SMA sits in the back-wall cradle, USB-C lines up with the end.
- [ ] ____ Stock antenna size (model: ~6 mm gold nut + ~40 mm black body, ~8 mm dia - measured from a photo, ruler check).
- [ ] ____ Tipping test: with the 90-degree adapter + antenna on the back, the case must not tip over (add rubber feet / weight if it does).
- [ ] ____ Hooks: test the right-end hooks on the first print (they should click in and hold the right end shut without force; if loose, raise `HOOK_NUB` from 0.8 to 1.0 mm).
- [ ] ____ Engraved "GATEWAY" (2.8 mm) and "BOOT" (2.6 mm) are small for a 0.4 mm nozzle - check they print, or remove them.
- [ ] ____ Decide how to make the orange screen frame (separate piece glued in, as for the handheld).
- [ ] ____ Adviser feedback recorded here.

### 4d. Tests after the first print (for the thesis)
- [ ] ____ LoRa range / RSSI with the antenna upright on the adapter vs straight on the board (horizontal).
- [ ] ____ Bridge runs 1+ hour inside the case without the COM port dropping; board not warm.
- [ ] ____ RST, BOOT and ON/OFF reachable with a pen tip / paper clip; flashing works with the case closed.

---

## 5. Hardware (one gateway)

| Where | Part | Qty |
|---|---|---|
| Bottom shell -> top shell (from underneath, left end) | M3 x 8 (Allen DIN 912 or Phillips pan head) | 2 |
| In the top shell | M3 brass heat-set insert, ~4.6 OD, 5-6 mm long, for a 4.0 mm hole | 2 |
| Right end | 2 printed hooks (part of the top shell) - no hardware | - |
| T3-S3 -> bottom shell posts | M2 x 6 pan head, self-tapping | 2 |
| Antenna | 90-degree SMA adapter (male -> female), stock antenna on top | 1 |
| Window | 1.5 mm clear acrylic, epoxy or E6000 | 1 |
| Feet | stick-on rubber bumpers | 4 |

---

## 6. Expense tracker updates still needed
`SALBAR - Ascentri Expense tracker 3.xlsx` (project file) - not edited yet:
- Gateway mainboard row says LoRa32 V2.1; actual gateway is **LILYGO T3-S3 V1.2 (SX1262)**.
- **Gateway Enclosure (IP65 ABS box): drop** (or move to Increment 4 hardening as an outdoor option). Replace with "3D-printed gateway case (PETG ~35 g) + 1.5 mm acrylic".
- **Bulkhead pigtail (gateway): not needed** with option A. (The handheld still needs its own right-angle SMA pigtail.)
- Add: **90-degree SMA adapter (SMA, not RP-SMA)**; M3 x 8 screws + inserts; M2 x 6 screws; rubber feet.
- **Gateway base antenna (5-8 dBi):** optional upgrade later. If bought: magnetic-mount, **SMA male**, ~3 m RG58 cable. Avoid N-type fiberglass antennas (need an adapter cable).

---

## 7. Notes for whoever continues (human or agent)
- Treat v1 as **partial**: do not print until section 4 is ticked.
- All sizes are in the PARAMETERS block of `salbar_gateway_v1.py`. The board comes straight from LILYGO's STEP, so
  only the SMA (`SMA_*`) and the USB plug are estimates. Change numbers, re-run, check `"problems": []`, re-render.
- If the SMA measurements differ: edit `SMA_AXIS_H`, `SMA_THREAD_START`, `SMA_TIP`; the shell split follows the SMA axis automatically.
