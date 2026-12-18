# CV-2R Diagnosis — Barcode Scanner Failure Analysis

**Date:** 2026-12-16  
**Branch:** `cv-phase-2r` (branched from `main` `be4e250`)  
**Sample benchmark (gitignored, local only):** `cv_service/local_samples/sample_4symbols.png` (`290 x 179 px`, 4 symbols all encoding `12345678` on a busy background)

> **Missing/removed reference files note (honest repo state):** `AGENTS.md`, `docs/PROGRESS.md`, `docs/UPDATES.md`, and `scripts/checkpoint.sh` were removed on `origin/main` in commit `526c0ff` (`chore: remove agent pack files from project repository`). `.agent/skills/supply-sarthi-cv/SKILL.md` does not exist in the repo. `docs/CV_CONTEXT.md`, `docs/DECISIONS.md`, `docs/USER_GUIDE.md`, and `scripts/verify.sh` remain present and were read.

## Root Causes Found (with exact file, line, and evidence)

| # | Category | File & Line (`main` `be4e250`) | Evidence | Fix Planned |
|---|---|---|---|---|
| 1 | **Early-exit stops multi-symbol decoding** | `cv_service/app/barcode.py:121-122` | `if pass_name == "original" and best: break`. On `sample_4symbols.png`, `zxingcpp.read_barcodes(img)` returned `[QRCode, PDF417, DataMatrix]` and stopped immediately, skipping upscale passes so **Code 128** was missed completely. | Remove early-exit after `original`; keep running scale/contrast/ROI passes within the configurable time budget (`1500 ms`), stopping only once budget expires (or after full core sweep). |
| 2 | **Insufficient upscaling for small/low-res 1D codes** | `cv_service/app/barcode.py:95-97` | Measured directly on `sample_4symbols.png` (`290 x 179 px`): `default` = QR, PDF417, DM (no Code 128); `upscale 2x` = STILL missed Code 128; **`upscale 3x` and `4x`** = **all 4 symbols** (`QRCode`, `Code128`, `PDF417`, `DataMatrix`). | Add x2, x3, and x4 cubic upscale + unsharp mask passes for small images (capped so huge phone images stay fast). |
| 3 | **Single binarizer & default flags only** | `cv_service/app/barcode.py:63` | Called `zxingcpp.read_barcodes(frame)` without explicit `formats`, `try_denoise`, `GlobalHistogram`, `FixedThreshold`, or quiet-zone white padding. | Pass explicit 1D + 2D `BarcodeFormats` (all 12 required formats verified against `zxing-cpp 3.2.2`), sweep `LocalAverage`, `GlobalHistogram`, `FixedThreshold`, `try_denoise`, CLAHE, unsharp mask, adaptive threshold, and ROI crops. |
| 4 | **No EXIF orientation / alpha compositing** | `cv_service/app/barcode.py:83-85` | `cv2.imdecode` ignores smartphone EXIF orientation tags and drops transparent PNG backgrounds poorly (QR codes on transparent PNG turn black-on-black). | Load via Pillow `ImageOps.exif_transpose()` and composite alpha onto white before OpenCV processing. |
| 5 | **Strict MIME check breaks phone uploads** | `cv_service/app/barcode.py:43-50` | Mobile browsers/WebViews can send `image/jpg`, empty `""`, or `application/octet-stream`; all were rejected with HTTP `400`. | Allow `image/jpg` and fall back to magic-byte sniffing (JPEG/PNG/WebP) when MIME is empty/`application/octet-stream`. |
| 6 | **No giant phone-photo downscale pass** | `cv_service/app/barcode.py:92-106` | A 12 MP–48 MP phone JPEG (`~4000x3000`) wasn't capped before `rotate`/upscale — slow CPU and noise can confuse 1D decoding. | Cap long side at `2500 px` for general processing and add a clean `1600 px` `INTER_AREA` downscale pass. |
| 7 | **Single-value lookup after multi-symbol decode** | `cv_service/app/main.py:275-283` | Only checked `barcodes[0].value` against `products.barcode`. If a label carried both an unrelated QR/DataMatrix and a matching 1D `Code128`/`EAN13`, lookup failed! No UPC-A → EAN-13 / GTIN-14 normalisation, no check-digit validation, no GS1 AI parsing. | Add `barcode_utils.py` (check-digit flags, UPC-A/EAN-13/GTIN-14 variants, GS1 AI `01/10/11/17/21` parser) and look up all decoded candidates across org `products`. |
| 8 | **No continuous live camera / Web Worker decoding** | `src/features/capture/CvCapturePage.tsx:113-216` | Only took still photos (`<input type="file" capture="environment">`) or manual single-frame button (`getUserMedia` had no continuous loop, no `1920x1080` ideal resolution, no continuous focus/torch, no Web Worker, no frame stabilization). Still photos from phones are frequently blurry. | Build `barcodeWorker.ts` (`BarcodeDetector` if all formats supported, else `zxing-wasm`) + `LiveBarcodeScanner.tsx` (`1920x1080` ideal, continuous focus, torch toggle, 6–10 fps centre crop, 2-frame / 1-checksum stabilization, vibration/beep, en/hi errors, dev debug panel). |
| 9 | **Insecure context blocks phone camera on Wi-Fi HTTP** | `vite.config.ts:14` & `docs/MOBILE_TEST_GUIDE.md` | Opening `http://<laptop-ip>:5173` on a phone gives `window.isSecureContext === false`, so browsers **block `getUserMedia()` completely**. Still-photo capture worked only via native file picker. | Keep clear `insecureContext` message (en/hi) + working Upload/Camera-picker fallback + document tested HTTPS setup for phones (and `localhost` for laptops). |
| 10 | **Missing library evaluation (`cv2.barcode` / `pyzbar`)** | Environment probe | `cv2.barcode` **exists** in installed `opencv-python 5.1.0.95`; `pyzbar` is **not installed** (`ModuleNotFoundError`). | Measure `cv2.barcode` on the synthetic benchmark in Step 4 and record honestly whether it adds recall over `zxing-cpp`. |

## Installed Library Facts Verified (2026-12-16)
- `zxing-cpp 3.2.2`:
  - Required 1D enums present: `EAN13`, `EAN8`, `UPCA`, `UPCE`, `Code128`, `Code39`, `ITF`, `Code93`.
  - Required 2D enums present: `QRCode`, `DataMatrix`, `PDF417`, `Aztec`.
  - `Binarizer` enums: `LocalAverage`, `GlobalHistogram`, `FixedThreshold`, `BoolCast`.
  - `ContentType` enums: `Binary`, `GS1`, `ISO15434`, `Mixed`, `Text`, `UnknownECI`.
  - Writer available: `zxingcpp.create_barcode(value, fmt).to_image(...)`.
- Baseline `main` (`be4e250`) decode on `sample_4symbols.png`:
  - Returned 3/4 symbols (`QRCode`, `PDF417`, `DataMatrix`); **missed `Code128`**.
- `12345678` is **not** a valid EAN-8 (EAN-8 check digit for `1234567` is `0`), confirming scanner must support non-EAN/UPC formats such as `Code128`, `QRCode`, `DataMatrix`, `PDF417`.
