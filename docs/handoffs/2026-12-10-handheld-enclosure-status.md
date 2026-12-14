# SALBAR handheld terminal: enclosure + front board status

> **STATUS: PARTIAL - NOT APPROVED FOR PRINTING.**
> Enclosure v2 is a design draft for the adviser (Increment 2: "handheld enclosure 3D CAD design, pre-fabrication").
> Everything in the "Confirm before printing" list below must be checked and ticked before any part is 3D printed.
> Written 2026-12-10. Copies: `C:\Thesis\Enclosure\HANDHELD_ENCLOSURE_STATUS.md` and
> `C:\SALBAR\docs\handoffs\2026-12-10-handheld-enclosure-status.md` (keep both identical; update the date when edited).

---

## 1. Where things are

| What | Location |
|---|---|
| **Enclosure v2 (current)** - STEP for Fusion, STLs, renders, script, README | `C:\Thesis\Enclosure\v2_2026-12-09\` |
| Enclosure v1 (first boxy draft, superseded) | `C:\Thesis\Enclosure\v1_2026-12-09\` |
| Main file to open in Fusion | `v2_2026-12-09\SALBAR_Handheld_Enclosure_v2.step` (File -> Open -> Open from my computer) |
| Enclosure generator (all dimensions in the PARAMETERS block) | `v2_2026-12-09\salbar_enclosure_v2.py` (+ `render2.py` for previews) |
| **Front board v0.5b (current)** - .sch/.brd, drawing, DXF, geometry.json, generator | `C:\Thesis\PCB\v0.5_cross\` |
| Front board milling checklist (ratsnest, DRC, Gerber, MakeraCAM) | `C:\Thesis\PCB\v0.5_cross\2026-12-09_v0.5_PCB_checklist.md` |
| Front board v0.4 (stacked buttons, already milled, obsolete) | `C:\Thesis\PCB\` (root files) |
| Antenna pigtail + C1 capacitor decisions | `C:\SALBAR\docs\specs\handheld-antenna-pigtail-and-c1.md` |
| GPS antenna upgrade + GPS test plan | `C:\SALBAR\docs\specs\gps-antenna-upgrade.md` |
| Official T-Beam 3D model used for dimensions | github.com/Xinyuan-LilyGO/LilyGo-LoRa-Series -> `dimensions/T-Beam-V1X.7z` (`T-Beam-V1X-PCB.stp`) |

Regenerate the enclosure: `pip install cadquery` then
`python salbar_enclosure_v2.py "C:\Thesis\PCB\v0.5_cross\geometry.json" <outdir>`. The script prints a collision
check (`"problems": []` = nothing touches). If the front board changes, regenerate it first so geometry.json updates.

---

## 2. Decisions made (with dates)

| Date | Decision |
|---|---|
| 2026-12-09 | Buttons in a **cross with an empty centre**: UP top, DOWN bottom, **SELECT left, BACK right**. Front board redesigned to **v0.5b, 48 x 100 mm** (was 40 x 100 stacked). Same GPIOs: UP 13, DOWN 14, SELECT 15, BACK 25 (no firmware change). |
| 2026-12-09 | v0.5b routing clean-up: SELECT straight up; BACK's GND runs outside the switch (step-up at x 41, 3.8 mm from the BACK pad); DOWN harness pad raised 2.5 mm on purpose (gap 0.44 -> 1.5+ mm). Smallest copper gap 0.49 mm (same as the milled v0.4). |
| 2026-12-09 | J1 = 8 separate wire pads. Left -> right from the front: **SEL, 3V3, GND, SCL, SDA, DOWN (raised), UP, BACK**. Pin numbers keep their old meaning. |
| 2026-12-09 | **C1 = 100 nF (104) ceramic, 1206 SMD**, on the copper side above the OLED VCC/GND pins. Kept (not skipped). |
| 2026-12-09 | Harness wires **soldered directly into the T-Beam header holes** (no pin headers / Dupont: they would add ~20 mm of thickness). |
| 2026-12-09 | Enclosure built with CadQuery (Python) and exported as STEP for Fusion, instead of a Fusion API script (could be checked for collisions before delivery). |
| 2026-12-09 | Enclosure layout: black **front shell + back shell**, **screw-off battery door** on the back, **clear 1.5 mm acrylic window** glued in, GPS patch inside the top end (ceramic up), T-Beam against the **right** wall (micro-USB + side buttons reachable). |
| 2026-12-09 | LoRa antenna through an **SMA bulkhead pigtail on top of the case**, **not** a 90-degree adapter (the T-Beam's SMA is too far from the wall for an adapter). |
| 2026-12-10 | Pigtail must have a **right-angle SMA male plug** (straight plug + cable would hit the left wall). |
| 2026-12-09 | v2 "sleek" look: R10 rounded body, soft edges, **orange band around the middle seam (style A)**, **screws hidden on the back**, round D-pad dish, **orange button caps with icons** (UP ▲, DOWN ▼, SELECT ✓, BACK ↩), keyed (flat side) so icons stay upright. |
| 2026-12-10 | "SALBAR" logo engraved **plain black** (orange fill was tried and undone). **Orange frame around the screen** kept (`screen_bezel`). |
| 2026-12-10 | T-Beam side buttons: **RST and IO38 pins flush** (pen tip / paper clip), **PWR pin sticks out 0.8 mm**. Order top -> bottom on the T-Beam edge: RST, IO38, PWR, then micro-USB. Band moved to fully surround the pins and USB. |
| 2026-12-10 | Top wall thinned to **1.5 mm over the GPS patch** (rest of the case 2.5 mm). GPS stays inside the case (plastic barely affects GPS). |
| 2026-12-10 | T-Beam dimensions switched from photo estimates to **LILYGO's official 3D model** (buttons, USB, SMA, holes, holder all moved; case became 2 mm thinner). |
| 2026-12-10 | Screws chosen (see section 5). Phillips or Allen both OK for the M3 shell screws. |

---

## 3. Current enclosure v2 numbers

- Body **54 x 127.2 x 46.4 mm**; with the orange band **58.3 mm wide**. Antenna on top extra.
- Wall 2.5 mm (front 3.0 mm, top over the GPS patch 1.5 mm). Shell joint at z = 34 mm from the back.
- Screen: OLED visible area 29.4 x 14.7 mm; window opening **32 x 18 mm**; acrylic **36 x 22 x 1.5 mm**.
- Button caps: 9.0 mm D-shaped, in 9.4 mm holes, 1.8 mm proud of the dish, 7.4 mm cup over the switch actuator.
- Printed parts: front_shell, back_shell, band, screen_bezel, cap_SW1..SW4, plunger_RST/IO38/PWR, battery_door.
  Not printed: window_acrylic (cut acrylic), everything named `ref_*` (stand-in electronics).
- Collision check: clean (no part touches another part or the electronics).

---

## 4. Confirm before printing (tick each with a date)

### 4a. Measurements (calipers) - values the model assumes
- [ ] ____ T-Beam: micro-USB centre ~**52.4 mm** from the GPS/U.FL end (official model; sanity check on our board).
- [ ] ____ T-Beam: bottom of the 18650 ~**21 mm** below the T-Beam's top face (official 19.3 below the PCB back; our ruler photo suggested ~24 - this one decides thickness).
- [ ] ____ T-Beam side buttons RST / IO38 / PWR at **23.1 / 32.5 / 41.9 mm** from the GPS end (official).
- [ ] ____ T-Beam SMA at **39.3 mm** from the GPS end, sticking out **6.5 mm** (official).
- [ ] ____ OLED glass height above the front board (model assumes **5.2 mm** = header 2.5 + module 2.7).
- [ ] ____ 12x12 switch actuator (round top) diameter (model assumes **7.0 mm**; cap cup is 7.4).
- [ ] ____ OLED visible area position on the module (assumed ~9 mm below the module's top edge) - check with a 1:1 paper template.
- [ ] ____ SMA bulkhead nut size of the pigtail actually bought (model assumes **9 mm**) and its thread length vs 4.5 mm (wall 2.5 + band 2).
- [ ] ____ Right-angle pigtail plug: elbow fits within ~7.6 mm of the left wall.
- [ ] ____ GPS patch module total height incl. LNA board (model assumes **8 mm**).

### 4b. Parts to buy / confirm
- [ ] ____ SMA female bulkhead to **right-angle** SMA male pigtail, RG316, 15 cm (**SMA, not RP-SMA**). Do **not** buy the 90-degree adapter.
- [ ] ____ 1.5 mm clear acrylic (cut 36 x 22 mm). If 2 mm is bought, the window pocket must be deepened.
- [ ] ____ C1: 100 nF 1206 SMD (X7R, >=16 V).
- [ ] ____ Screws (section 5) + M3 heat-set inserts.
- [ ] ____ 28 AWG silicone wire, 8 colours, ~10 cm each (harness).

### 4c. Design checks still open
- [ ] ____ Front board v0.5b milled (with **mirror ON** in MakeraCAM) and test-fitted: holes match the 4 front-shell bosses.
- [ ] ____ Print **one button cap + a small piece of the front shell** first to test cap fit (9.0 / 9.4 / 7.4 mm).
- [ ] ____ Decide printer + material (PETG recommended for field use; **no metallic / carbon / "silk metal" filament** over the GPS patch).
- [ ] ____ Decide how to make the orange screen frame: separate orange piece glued in, paint, or multi-colour printer.
- [ ] ____ Grip / size test: hold a printed or cardboard dummy (58 x 129 x 46 mm) - comfortable for responders?
- [ ] ____ Wire route: harness from J1 (bottom of the front board) around the board edge to the T-Beam header holes - check length and that the back shell closes.
- [ ] ____ Adviser feedback on the design recorded here.

### 4d. Tests after the first print (for the thesis)
- [ ] ____ GPS before/after test with the patch inside the case (satellites, SNR, HDOP, TTFF) per `gps-antenna-upgrade.md`.
- [ ] ____ LoRa range test with the antenna on the pigtail vs directly on the T-Beam (expect ~0.3 dB difference).
- [ ] ____ All 4 front buttons + PWR reachable; RST/IO38 pressable with a pen tip.
- [ ] ____ Micro-USB plug fully inserts through the side opening; battery swap through the door works.

---

## 5. Hardware (per handheld)

| Where | Part | Qty |
|---|---|---|
| Back shell -> front shell (from the back) | M3 x 35 (Allen socket head DIN 912, or Phillips pan head) | 4 |
| In the front shell | M3 brass heat-set insert, ~4.6 OD, 4-6 mm long, for a 4.0 mm hole | 4 |
| Front board -> front shell | M2.5 x 6 pan head, self-tapping into plastic | 4 |
| T-Beam -> back shell posts | M2 x 6 pan head, self-tapping (M2 x 8 also fits) | 4 |
| Battery door | M2.5 x 6 countersunk (flat head) | 2 |
| Antenna | pigtail's own bulkhead nut + washer | 1 |
| GPS patch | double-sided foam tape | - |
| Window | clear epoxy or E6000 | - |
Best sources: Shopee / Lazada / Colon electronics shops (M2, M2.5 and heat-set inserts are rare in general hardware stores).
Fleet (Increment 3, 3 handhelds) = 3x everything.

---

## 6. Expense tracker updates still needed
`SALBAR - Ascentri Expense tracker 3.xlsx` (project file) - not edited yet:
- T-Beam rows say SX1262 + NEO-M8N; ours is **SX1276 + NEO-6M** (fix fleet rows before buying).
- Gateway row says LoRa32 V2.1; actual gateway is **LILYGO T3-S3 (SX1262)**.
- PCF8574: procured but **unused** (dropped from the design).
- Passives row: no pull-ups needed; only **C1 100 nF 1206**.
- OLED row: **1.3 in SH1106**. Buttons row: **12x12x7.3 mm**, already in use.
- GPS antenna: spec says 2 x PHP 114; tracker shows 1 x PHP 138, no actual cost.
- Add rows: single-sided FR4 blank 10 x 15 cm; **right-angle SMA bulkhead pigtail (handheld)**; clear acrylic 1.5 mm; screw kit + M3 heat-set inserts; 28 AWG silicone wire.

---

## 7. Notes for whoever continues (human or agent)
- Treat enclosure v2 as **partial**: do not export for printing until section 4 is ticked.
- All enclosure sizes live in the PARAMETERS block of `salbar_enclosure_v2.py`; front board positions come from
  `C:\Thesis\PCB\v0.5_cross\geometry.json`. Change numbers there, re-run, check `"problems": []`, re-render.
- `stl\logo_inlay.stl` and `stl\plunger_1.stl` in the v2 folder are leftovers from earlier iterations - unused.
- `C:\SALBAR\docs\specs\salbar-front-board-context.md` describes the old v0.4 stacked board; v0.5b is in `C:\Thesis\PCB\v0.5_cross\`.
- The milled v0.4 board looked mirrored in a photo (C1 pads above the left OLED holes seen from the copper side) -
  for v0.5b, check the MakeraCAM preview: seen from the copper side, the SEL pad must be on the RIGHT.
- Gateway (T3-S3) enclosure CAD is also an Increment 2 item - not started (planned after the handheld is approved).
