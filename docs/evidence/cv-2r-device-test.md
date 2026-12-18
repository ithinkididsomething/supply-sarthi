# CV-2R Real Device Test Matrix (User to Fill)

> **Why this template exists:** The coding agent cannot hold a physical phone, open a mobile camera, or test HTTPS tunneling on a real handset. Fill this sheet before marking **CV-2R = `DONE`**. **Remember:** `cv_service/` must be **STOPPED** during all tests below.

- **Commit / branch:** `cv-phase-2r`
- **Tester:** _your name_
- **Date:** _YYYY-MM-DD_
- **Laptop URL:** `http://localhost:5173/inventory/scan?cv_debug=1`
- **Phone URL:** _e.g. `https://<tunnel-url>/inventory/scan?cv_debug=1` (live scanner) or `http://<laptop-wifi-ip>:5173/inventory/scan` (photo upload fallback)_

## Test Runs

| Device | OS & Browser | URL Type (`localhost` / `HTTPS tunnel` / `HTTP Wi-Fi`) | Mode (`Live` / `Upload photo` / `Take photo`) | Network (`Online` / `Airplane mode`) | Symbologies Tried | Engine Shown (`native` / `zxing-wasm`) | Pass / Fail | Time to Read | Notes (torch, focus, glare, CPU heat) |
|---|---|---|---|---|---|---|---|---|---|
| Laptop | Windows / Chrome | `localhost` | Live | Online | EAN-13, Code 128, QR, Data Matrix, PDF417 | | | | |
| Laptop | Windows / Firefox or Edge | `localhost` | Live | Online | EAN-13, Code 128, QR | | | | |
| Laptop | Windows / Chrome | `localhost` | Upload photo | Offline (DevTools) | `sample_4symbols.png` (local) | | | | Must decode all 4 symbols |
| Phone (Android) | Android / Chrome | HTTPS tunnel | Live | Online | EAN-13, Code 128, QR, Data Matrix, PDF417 | | | | Check if `native` or `zxing-wasm`, test torch + focus |
| Phone (Android) | Android / Chrome | HTTPS tunnel | Live | Airplane mode (after load) | EAN-13, QR | | | | Must still decode offline |
| Phone (Android) | Android / Chrome | HTTP Wi-Fi | Take photo | Online | EAN-13, Code 128 | | | | Should show insecure-context notice |
| Phone (iOS, if available) | iOS / Safari | HTTPS tunnel | Live | Online | EAN-13, QR, Data Matrix | | | | Expect `zxing-wasm` fallback |

## End-to-End Safety & Efficiency Checks
- [ ] `cv_service/` was completely **stopped** during all tests.
- [ ] No image was uploaded or stored (`cv_scans.storage_path` is `null` in Supabase).
- [ ] Switching tabs/minimizing immediately turns off the camera indicator LED.
- [ ] Leaving the scanner idle for 60 s pauses the camera and shows **Resume scanner**.
- [ ] Unknown barcode shows prefilled **Create product & select**; GS1 code prefills batch/mfg/expiry.
- [ ] Submitting a confirmed scan lands in `/inventory/detections` as `pending_review`; stock changes **only** after manager approval.
- [ ] EN ↔ HI toggle shows clean localized text with zero raw keys.
