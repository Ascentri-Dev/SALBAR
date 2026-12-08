# GPS Antenna Upgrade — Handheld Field Terminal (T-Beam)

**Date:** 2026-12-01
**Status:** Antenna selected, to be purchased and tested
**Component:** Handheld field terminal GPS (SALBAR / BantayLink)

---

## 1. Problem

The T-Beam loses its GPS fix as soon as it is carried inside a 1–2 storey building. It only works reliably in an open field.

## 2. Hardware as found (confirmed from board photos)

| Item | Finding |
|---|---|
| Board | LILYGO **T-Beam V1.2** (`T-BEAM-AXP2101-V1.2`, PCB date 20230508) |
| PMU | **AXP2101**, not AXP192 (LILYGO ships V1.2 even from the V1.1 product page). Use AXP2101 / XPowersLib examples. |
| GPS module | u-blox **NEO-6M-0-001** (GPS satellites only, no GLONASS/BeiDou/Galileo) |
| LoRa | LILYGO LoRa32 module, 868/915 MHz (SX1276) on SMA connector |
| GPS antenna connector | **U.FL / IPEX1 (MHF1)** at the lower right of the front, cable routed through the hole to the back |
| Stock GPS antenna | **Active** ceramic patch (small green LNA board underneath), about **15 mm** ceramic, taped on top of the 18650 battery |
| Antenna power | The board feeds DC to the antenna through a bias-tee on the GPS RF line, so **active antennas are supported** |

### Why it performs poorly
1. **Small patch:** about 15×15 mm instead of 25×25 mm, so it collects less signal.
2. **Poor placement:** taped on the battery with the board, battery and hand between it and the sky.
3. **NEO-6M sees only GPS satellites,** so it uses fewer satellites in partly blocked spots.
4. Physics: concrete walls, slabs and especially GI/metal roofs can block 20–30+ dB, which no antenna can recover.

## 3. Evaluation of Gemini's suggestion

> "Replace the tiny stock square patch with an active 28 dB external GPS puck antenna (U.FL/IPEX connector, or U.FL-to-SMA pigtail)"

- **Possible:** yes. It's plug-and-play on the U.FL connector, with no soldering.
- **Correction:** the stock antenna is already active, so "active, 28 dB" is not the upgrade by itself. The real gains come from the **bigger 25×25 mm patch** and **better placement**.
- **Avoid:** long 3–5 m car/marine pucks with SMA, MCX or BNC connectors. They have the wrong connector, too much cable loss, and don't suit a handheld.
- A U.FL-to-SMA pigtail is only needed if we want an SMA bulkhead on the enclosure.

## 4. Purchase decision

**Selected:** "GPS Antenna 28db High Gain 5cm Line Length Active Builtin Ceramic Antenna IPEX 1575MHZ ±30 MHz NEO 6"
- **Seller:** PowerMav Electronics (Shopee PH), ships from Plaridel, Bulacan
- **Seller standing:** 24.7K shop ratings, 4.4K followers, about 5 years on Shopee
- **Product:** 4.9★, 83 sold
- **Price:** ₱114 each. **Buy 2** (spare, because U.FL connectors are fragile) = **₱228**
- **Specs:** active (LNA, listed as 28–32 dB), **25×25×8 mm** ceramic, IPEX connector, 5 cm cable, 1575 MHz center frequency, RHCP, 50 Ω, -40 to +85 °C
- **Link:** https://shopee.ph/GPS-Antenna-28db-High-Gain-5cm-Line-Length-Active-Builtin-Ceramic-Antenna-IPEX-1575MHZ-%C2%B130-MHz-NEO-6-i.700498404.43955170125
- **To confirm with the seller (optional):** supply voltage is 3–5 V (must work at 3.3 V), and the connector is IPEX1/U.FL (not IPEX4/MHF4).

**Alternative considered:** same type from Lvopatrol.ph, ₱84 (4.9★, 432 sold). Rejected because it ships from mainland China (arrives 10 Dec or later), the shop is small (78 ratings), and the listing has no specs.

### Buying checklist (for any replacement)
- GPS L1 1575.42 MHz, active (LNA), about 28 dB
- 25×25 mm ceramic patch
- Supply 3–5 V (must include 3.3 V)
- **IPEX1 / U.FL / MHF1** connector, **not** IPEX4/MHF4
- Short cable, about 5–15 cm

## 5. Installation steps
1. Power off and remove the 18650 battery.
2. Lift the U.FL plug **straight up** (fingernail or small flat screwdriver under the plug edge). Do not pull on the cable or pry sideways.
3. Peel the old patch off the battery slowly.
4. Route the new cable through the same hole and press the U.FL plug **straight down** until it clicks.
5. Mount the patch with the **ceramic side facing up/outward toward the sky**, at the top of the enclosure, away from the 18650, the ESP32 and the LoRa antenna. No metal (screws, foil, metallic paint) above it; PLA/PETG plastic is fine.

> **Enclosure note:** reserve an antenna spot on the top face of the enclosure.

## 6. Expected improvement (realistic)

The new antenna gives about **+3–5 dB** of signal (more with better placement), typically **2–4 more satellites** in partly blocked spots, a faster time to first fix, and a better HDOP.

| Location | Before | Expected after |
|---|---|---|
| Open field | Works | Works, faster fix, steadier coordinates |
| Under trees / covered walkway / doorway | Unstable | Mostly stable |
| 1-storey house, near a window | Loses fix | Usually keeps the fix |
| 1-storey room, away from windows | Loses fix | Sometimes holds, especially if the fix was obtained outside first |
| 2-storey concrete building, ground floor middle | Loses fix | Likely still loses it |
| Under a GI/metal roof / basement | Loses fix | Still no fix |
| Cold start indoors | Fails | Still mostly fails |

## 7. Test plan (before vs after)

Test the stock antenna first, then the new one, at the same spots: open field, by a window, inside a 1-storey room, inside a 2-storey room.

Record for each:
- Satellites used (`$GPGGA`) and satellites in view (`$GPGSV`)
- Average SNR (`$GPGSV`)
- HDOP
- Time to first fix (TTFF)
- Whether the fix was held for 5 minutes

This before-and-after table serves as measured evidence for the thesis.

## 8. Design fallbacks (keep regardless of antenna)
- **Last known fix + timestamp:** send the cached position marked "last known, X min ago" when there's no live fix.
- **Phone location via BLE:** when a resident's phone relays a report, attach the phone's location (Wi-Fi/cell positioning works indoors).
- **Manual purok/landmark selection** as a last resort.
- Keep the GPS backup supply alive between uses so the GPS warm-starts.

## 9. Future option (only if still not good enough)
Add an external **u-blox M10 (or M8N)** module over UART to the ESP32, replacing the onboard NEO-6M. It tracks GPS + GLONASS + BeiDou + Galileo, roughly 2–3× more satellites. Cost about ₱400–900, but it needs wiring, PCB space and firmware changes. Decide after the antenna test.
