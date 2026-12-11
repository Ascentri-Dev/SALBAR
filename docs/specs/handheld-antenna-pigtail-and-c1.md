# Handheld terminal: LoRa antenna pigtail + C1 capacitor (decisions)

**Date:** 2026-12-10 (discussed 2026-12-09; right-angle plug added 2026-12-10)
**Applies to:** SALBAR / BantayLink handheld field terminal: T-Beam V1.2, front board v0.5b, enclosure v2
**Related:** `C:\Thesis\PCB\v0.5_cross\` (board), `C:\Thesis\Enclosure\v2_2026-12-09\` (enclosure), `docs/specs/gps-antenna-upgrade.md`

---

## 1. LoRa antenna: use an SMA bulkhead pigtail, not a 90° adapter

### Decision
Connect the LoRa antenna through a **15 cm SMA bulkhead pigtail** mounted on the **top of the case**.
**Do not buy the 90° SMA male-to-female adapter** (it was suggested before the enclosure was modelled).

### What a pigtail is
A short coax extension cable (RG316, 10-15 cm) with a connector on each end:
- **SMA male** end: screws onto the T-Beam's gold SMA connector (where the antenna screws on today).
- **SMA female bulkhead** end: long threaded body with **nut + washer**. It goes through a hole in the case
  (top of the orange band, enclosure v2) and is tightened from inside. The existing antenna screws onto it from outside.

### Why the 90° adapter does not work
1. The T-Beam must sit against the **right** wall so the micro-USB plug and its side buttons (RST/PWR/IO38) can be reached.
   That puts its SMA (left edge of the T-Beam) about **14 mm inside the left wall**.
2. The SMA connector sticks out only about **8 mm** from the T-Beam edge, so it ends about 6 mm before the wall.
3. Even at the wall: wall 2.5 mm + orange band 2 mm = **4.5 mm**, but the SMA thread is only about 6 mm long, so
   only about 1.5 mm would show outside. The adapter needs about 4 mm of thread to hold.
4. Moving the T-Beam to the left wall instead would leave the micro-USB 14 mm from the right wall (needs a USB
   extension) and needs longer button plungers, and the antenna would stick out from the middle of the side.

### Effect on the T-Beam
- **None.** No soldering or modification. The pigtail screws on exactly like the antenna, and can be removed again
  (e.g. antenna straight on the T-Beam for breadboard testing).
- Signal: 15 cm of RG316 loses about **0.3 dB at 915 MHz**, which makes no noticeable difference to range.
- Antenna now stands straight up from the top of the case, which is better for range. The bulkhead nut holds
  the antenna, so knocks no longer strain the T-Beam's own connector.
- **Rule (unchanged): never let the T-Beam transmit without an antenna connected** (pigtail + antenna, or antenna
  directly). Transmitting without one can damage the LoRa chip.

### What to buy (updated 2026-12-10: the plug must be RIGHT-ANGLE)
| Item | Qty | Search term | Check |
|---|---|---|---|
| SMA female bulkhead to **right-angle SMA male** pigtail, RG316, 15 cm | 1 now (3 for the Increment 3 fleet) | "SMA male right angle to SMA female bulkhead RG316 15cm" | **SMA, not RP-SMA** (our antenna has the centre pin); the end that screws onto the T-Beam is bent 90 degrees |

Why right-angle: checked against LILYGO's official T-Beam V1.x 3D model, the T-Beam's SMA sticks out 6.5 mm from its
edge and ends 7.6 mm from the case's left wall. A straight plug plus its cable needs about 15 mm there. A right-angle
plug turns the cable up toward the top of the case right at the connector.

- Expense tracker: the existing "Bulkhead Pigtail Cable" row is listed under the gateway. **Add a row for the handheld.**
- Remove / do not add the 90° SMA adapter.

---

## 2. C1: 100 nF decoupling capacitor on the front board

### Decision
Use **C1 = 100 nF (marking "104") ceramic capacitor, 1206 SMD** (surface mount, no legs).

### What it does
Bridges **3V3 and GND right at the OLED pins**. It smooths the OLED's supply at the end of the 10-12 cm harness wires.
The board still works without it, but it is cheap and makes the display more reliable.

### Where it goes (board v0.5b)
- On the **copper (back) side**, on the **two small rectangular pads just above the OLED header**:
  left pad = **3V3**, right pad = **GND** (seen from the front; they sit above the OLED VCC and GND pins).
- **It has no holes on purpose:** an SMD part lies flat and is soldered onto the pads. It does **not** go into the
  OLED holes.
- Size: 3.2 x 1.6 mm (like a grain of rice).

### Why it does not short to the ground fill
- Only the **two metal ends** conduct; the middle of the body is ceramic (insulator).
- Under the middle there is no copper anyway (the 1.4 mm gap between the pads).
- The 3V3 pad has a **1 mm copper-free gap** around it, separating it from the GND fill.
- The only risk is **too much solder** bridging that gap from the 3V3 pad into the fill.

### Why SMD and not a through-hole (legs) capacitor
The OLED module sits only about 2.5 mm above the board and covers that area; a leaded capacitor is 4-6 mm tall and
would not fit under it. An SMD part needs no board change. (A leaded one would mean moving C1 beside the OLED and
re-routing.)

### What to buy
| Item | Search term | Check |
|---|---|---|
| 100 nF ceramic capacitor, 1206 SMD (pack of 50-100) | "1206 104 SMD capacitor" | **1206** size (not 0805/0603), 100nF / 104, X7R, **16 V or more** |

### How to solder it
1. Tin **one** pad with a little solder.
2. Hold C1 with tweezers, reheat that pad so C1 sits flat and centred.
3. Solder the other end. Use just enough solder to cover each pad.
4. Practise once on scrap copper first if possible.

### Test after soldering
- Multimeter continuity **3V3 to GND = no beep** (no short). This is step G of
  `C:\Thesis\PCB\v0.5_cross\2026-12-09_v0.5_PCB_checklist.md`.
