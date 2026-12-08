# SALBAR / BantayLink Handheld — Front Board PCB: full context

> Purpose: a complete record of the front board work (sessions up to **2026-12-03**), so any future session can pick up without
> missing details. Copies live in `C:\Thesis\PCB\` and `C:\SALBAR\docs\specs\` (keep them identical; the PCB copy is the master).
> Short status list: `C:\Thesis\PCB\HANDOFF.md`. Related spec: `C:\SALBAR\docs\specs\gps-antenna-upgrade.md`.

---

## 1. Current status (2026-12-03 08:45)

- **Board v0.4 is FINAL for fabrication.** Fusion: `ratsnest` = "Nothing to do!", **DRC = 0 errors** with the school rules.
- Saved in Fusion: project **SALBAR**, folder **SALBARV5** (Electronics Design + schematic + board + an auto-made 3D model).
- **Gerber/drill exported:** `C:\Thesis\PCB\SALBAR_Handheld_FrontBoardV1_2026-12-03.zip` (verified, see §8).
- **Next:** convert Gerber → `.nc` in **MakeraCAM** (§9), mill at the fab lab, solder, test.

## 2. What the board is

- Front board of the SALBAR handheld terminal: **1.3in I2C OLED + 4 buttons (UP, DOWN, SELECT, BACK) + C1 100 nF**.
- **The T-Beam is NOT on this board.** It sits behind it and is linked by an **8-wire harness**: wires soldered into **J1**
  on the board, **female Dupont** ends pushed onto **male pin headers soldered on the T-Beam** (the headers ship unsoldered).
  Decision reasons: T-Beam removable for flashing/battery swap; no need to match the T-Beam header row spacing (never measured);
  no copper pressed against the T-Beam's GPS/LoRa antennas. Wires ~10–12 cm, colour-coded (red 3V3, black GND, one colour per button).
- No PCF8574 expander, **no external pull-ups** (ESP32 INPUT_PULLUP), buttons active-LOW.

## 3. J1 harness pinout (pin 1 = square pad, LEFT when viewed from the FRONT)

| J1 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| Signal | 3V3 | GND | SCL | SDA | BACK | SELECT | DOWN | UP |
| T-Beam label | 3V3 | GND | 22 | 21 | 25 | 15 | 14 | 13 |
| T-Beam row | TX…LoRa1 | TX…LoRa1 | TX…LoRa1 | TX…LoRa1 | VP…5V | VP…5V | VP…5V | VP…5V |

- Use the **GND between 3V3 and 22** on the TX…LoRa1 row (that row has two GNDs).
- **Leave unwired** on the T-Beam: **23, 32, 33** (LoRa RST/DIO1/DIO2), **35** (PMU IRQ), **0** (boot strap).
- **GPIO15 (SELECT) is a strapping pin:** holding SELECT at power-on only silences the ESP32 boot log. Safe.

## 4. Our T-Beam V1.2 (verified from a photo of our actual board, component side)

- Chips: ESP32 (D0WDQ6), **AXP2101**, LoRa module "LORA32 868/915MHz" (**SX1276**), **NEO-6M** GPS, SMA LoRa antenna, U.FL near the ESP32 end.
- Header row 1, top→bottom (silkscreen): `VP VN RST 15 35 32 33 25 14 13 2 GND 5V`
- Header row 2, top→bottom: `TX RX 23 4 0 GND 3V3 GND 22 21 3.3V LoRa2 LoRa1`
- GPS silkscreen table: GPS TX → IO34 (ESP32 RX), GPS RX → IO12 (ESP32 TX). "IO4" LED next to "CHG" LED.
- Internal pin map (published T-Beam V1.x, matches our symbol): LoRa SCK 5, MISO 19, MOSI 27, CS 18, RST 23, DIO0 26, DIO1 33, DIO2 32; I2C SDA 21 / SCL 22; PMU IRQ 35; onboard user button 38.
- Size ≈ 100.35 × 32.8 × 24 mm with the 18650 holder (holder on the back). Mounting holes Ø2 mm.
- LoRa1/LoRa2 pads: function not confirmed — leave alone.

## 5. Parts

- **OLED:** 1.3in 128×64 I2C, 4-pin, **pin order facing the screen: VCC, GND, SCK(=SCL), SDA** — matches the board. Module **35.4 × 33.5 mm**
  (user measured and confirmed 2026-12-03), visible area ≈ 29.4 × 14.7 (drawn ~30 × 16). Driver chip **not confirmed** (code uses SSD1306; most 1.3in are **SH1106**) — check seller listing / test.
- **Switches:** 12×12×7.3 mm 4-leg tactile, legs 12.5 × 5.0 mm. Only **diagonal legs** wired → works in any rotation.
  v0.4: **D leg (lower-right) = signal, A leg (upper-left) = GND** (v0.3 was A/D the other way — still diagonal).
- **C1:** 100 nF 1206 SMD on the copper (back) side, right at the OLED header.
- 3D-printed caps press the switches.

## 6. Board v0.4 geometry & fabrication rules

- **School/fab-lab rules (set in Fusion Design Rules):** **Copper Width min 1.5 mm, Drill Size min 1.0 mm.** Board Outline Clearance 1.02 mm
  (Fusion default). Other clearances left at Fusion defaults 0.15 mm. Soldermask–Silkscreen check: passes (silk ≥0.40 mm from pads).
- Single-sided **FR4 1.5–1.6 mm blank (10 × 15 cm)**, **copper on the BACK only**; parts inserted from the front, soldered on the back.
- Board **40 × 100 mm, R3 corners**. Mounting holes **Ø3.0 mm (M2.5/M3)** at (3.5,3.5) (36.5,3.5) (3.5,60) (36.5,60). Origin bottom-left, +Y = top (antenna end).
- **All traces 1.5 mm, all pad drills 1.0 mm**, header/OLED pads Ø2.0, switch pads Ø2.4. Smallest copper gap 0.49 mm. Copper ≥1.02 mm from edge.
- OLED header row at y 95.5, pins x 16.19 / 18.73 / 21.27 / 23.81. C1 at (17.23, 97.8) on the back.
- **Switches at x 20, y 17 / 30 / 43 / 56 (BACK, SEL, DOWN, UP), 13 mm pitch** (was 14 mm — reduced so the BACK switch body clears the J1
  harness pads by 3 mm and UP clears the OLED module by 1.75 mm).
- **J1 at x 25.08, y 7.0 (pins x 16.19 … 33.97) — intentionally NOT centred**: pins 1–4 sit exactly under the OLED pins so 3V3/GND/SCL/SDA run
  as 4 straight traces up the middle between the switch legs. Centring it would need zig-zags under the BACK switch that don't fit at 1.5 mm.
  Only effect: harness wires leave slightly right of centre at the bottom (enclosure designer: see the dimension drawing).
- Routing (bottom copper, nothing crosses): OLED lines straight up the middle; buttons rise on the right into each D leg; switch GND dips
  under J1 (y 3.0) and runs up the left (x 10) into each A leg.
- **GND copper fill ON** (bottom): isolate **1 mm** (matches the university example), fill line 1.5 mm, inset 2.5 mm, **orphans ON**
  (islands kept → less milling, even look; they carry no signal). Black areas left = gaps too narrow for fill (e.g. between the 4 middle traces).
- Reading Fusion's 2D view: **top (front) view** when "UP/DOWN/VCC/SDA" text reads normally; mirrored text = bottom view. Blue = bottom copper
  seen through the board. "ct Top" box = active drawing layer, not the view.
- Soldering: solder only at pads; watch for solder bridges across the black 1 mm gaps into the GND fill near 3V3/SCL/SDA.

## 7. Schematics

- `SALBAR_Handheld_FrontBoard.sch` (v0.4): every connection is a **drawn wire**; ground shown with **GND symbols** (join by name) so nothing crosses.
- `SALBAR_Handheld_Terminal_v2.sch` (system sheet, Chapter 2, Rev 2b): **U1 drawn as the real T-Beam headers** (labels/order exactly as §4) +
  on-board BAT+/VBUS/ANT pins; OLED, C1, SW1–4, 18650 (BT1), micro-USB (J1 there = T-Beam's own USB), antenna (AE1). U1 footprint is a
  **placeholder** (row spacing not measured) → **this sheet is for the thesis document only, never for a board.** Pre-existing cosmetic: none left.
- **What to hand to fabrication:** the Gerber/drill files from the **board** (not a schematic). Schematic PDF = reference for soldering/testing.

## 8. Fusion workflow (learned)

- Fusion stores one design as 3 linked items: **schematic**, **board**, and the **Electronics Design** (container) — always open/edit the Electronics Design.
- Upload `.sch` + `.brd` **together** (Data Panel → Upload → Select Files, Ctrl+click both) into a **new folder per version**.
- **Design rules are per design** — after every new upload, set Copper Width 1.5 / Drill Size 1.0 again (Ctrl+D or RULES tab). Optionally save as a named preset.
- `ratsnest` fills the GND pour and reports airwires; **DRC** = RULES tab → DRC (or type `drc`); results in the Errors panel. **Do not autoroute.**
- Save with **Ctrl+S** (asterisk in the tab title = unsaved; "Upload progress" bar = cloud sync — keep Fusion open until done).
- Export: MANUFACTURING tab → MANUFACTURING ▾ → **"Export Gerber, NC Drill, Assembly and Drawing Outputs"** → ZIP.
- 3D view: parts are placeholder boxes (no 3D models); "1 warning – Components" there is about that — ignore for fabrication.

## 9. Export → MakeraCAM (fab lab)

ZIP `SALBAR_Handheld_FrontBoardV1_2026-12-03.zip` → `jsnaur/SALBAR/CAMOutputs/`. Verified contents: bottom copper has the traces + fill;
drill file has **28 × Ø1.0 + 4 × Ø3.0**. **Unzip first.** Load only these 3:

| MakeraCAM import | File |
|---|---|
| Outline (Edge Cuts) | `GerberFiles/profile.gbr` |
| Copper (traces) | `GerberFiles/copper_bottom.gbr` |
| Drill | `DrillFiles/drill_1_16.xln` |

- **Do NOT use `copper_top.gbr`** (only pad rings — through-hole pads appear on both layers). Ignore silkscreen/mask/paste/assembly files.
- **MIRRORING:** copper is on the BOTTOM; MakeraCAM tutorials use top copper (F.Cu). Turn on mirror/bottom-side. Check in the preview:
  with the board's top up, **J1 pin 1 (square pad) must be on the RIGHT** (you are looking at the back). Wrong = mirror-image board, parts won't fit.
- Enter the real blank thickness (1.5 or 1.6 mm) so outline and holes cut through. Bits/zero/toolpaths: follow the university's YouTube guide.
- MakeraCAM: free download from makera.com/pages/software (Windows 10 64-bit+); login by email — lab's Carvera owner email = free; otherwise **15-day trial**.
  Successor product is "Makera Studio" — use whichever the university video uses.
- Before milling: send Claude a screenshot of the MakeraCAM preview to check mirroring and holes.

## 10. Files & generator (`C:\Thesis\PCB\source\`)

- `gen_frontboard.py <outdir>` — board + schematic + `geometry.json` (all constants at top: `TRACE_W, DRILL, CLEARANCE`, `GND_FILL`, `FILL_ISOLATE`,
  `FILL_INSET`, `FILL_ORPHANS`, `SW_Y`, `HDR_X/HDR_Y`). Fixed to run on **Python 3.10** (no backslash in f-string expressions).
- `gen_system.py <orig.sch> <out>` then **`wire_system.py <v2.sch> <v2.sch>`** (idempotent) — system sheet.
- `drawing.py <outdir>` — `SALBAR_FrontBoard_dimensions.png` + `_outline.dxf` (needs `ezdxf`; also checks switch bodies vs J1 and OLED).
- Checks: `check_board.py <brd> 0.4 1.02` (clearance, edge, **connectivity the Fusion way: traces join only END-to-END**),
  `fab_rules_check.py <brd> 1.5 1.0` (widths, drills, smallest gap, silk-to-pad), `check_sch.py <sch>` (drawn wires = netlist; GND symbols/labels join by name).
- Previews: `render_sch.py`, `render_brd.py`. `eaglelib.py` has `net_drawn_xml` + GND supply symbol.
- Rebuild: `python gen_frontboard.py <out>` → `python drawing.py <out>` → run the three checks → copy `.sch/.brd/.png/.dxf` into `C:\Thesis\PCB\`.
- `archive\`: `v0.2_net-labels\`, `v2_net-labels\`, `v0.3_0.8mm-traces\`, `v0.4_with-gnd-fill\`, preview PNGs.
- Originals untouched: `C:\Thesis\SALBAR_Handheld_Terminal.sch`, `SALBAR_Command_Center_Gateway.sch`.

## 11. Problems hit & lessons (don't repeat)

- Schematic used net-label stubs → replaced with drawn wires; long GND loop crossed 3V3 → GND symbols instead.
- Wider traces forced a re-route; moving J1 up put its holes under the BACK switch body → caught by the dimension drawing, switches moved up (13 mm pitch).
- **Fusion airwires:** GND stubs touched the trunk mid-wire; Fusion only joins wires **end-to-end** → trunk now stops at every stub. Checker updated.
- **Acute Angle DRC errors** came from two slightly slanted joins (3V3→C1, J1.5→SW4) → replaced by square steps.
- `.brd` date didn't change after schematic-only edits because the board file was byte-identical (intended).
- Silkscreen was 0.05 mm from pads (22 Soldermask–Silkscreen warnings) → pulled back to ≥0.40 mm.

## 12. Open items

1. MakeraCAM conversion with correct mirroring → mill → drill/cut check → solder → continuity test (no 3V3–GND short) → power test.
2. Confirm OLED driver (SSD1306 vs SH1106) and set firmware accordingly.
3. **Firmware: button 4 = BACK** (team decision) — `pins_config.h` still `BTN_NAV_SEND 25`, `docs/increment-1-guide.md` lines 144/267/279; needs team approval.
4. 13 mm button pitch: confirm comfort with a dummy-shell grip test (~58 × 130 × 38 mm starting guess).
5. Enclosure: keep T-Beam micro-USB, power/reset buttons, SMA reachable (front board is 3.5 mm wider per side than the T-Beam);
   GPS patch on the top face, ceramic out, not behind board copper; T-Beam U.FL end near the top (5 cm cable).
6. Optional: STEP model with real part heights; last-known-GPS fallback in firmware.
