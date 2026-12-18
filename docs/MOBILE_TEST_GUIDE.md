# SUPPLY SARTHI — Laptop & Mobile Test Guide (On-Device Scanner)

Follow these steps to run the web app on your laptop and scan packaged items from your phone. **No Python / `cv_service/` server is required** — barcode/2D scanning runs fully on the user's device inside a browser Web Worker (`CV-D30`).

## 1. How it works (single server — zero CV compute server)
- Run **only** Vite (`npm run dev`, port `5173`). `cv_service/` stays stopped.
- All camera capture, preprocessing, decoding (`native` `BarcodeDetector` when all 12 formats are supported, else locally bundled `zxing-wasm@3.1.9`), GS1 parsing, and check-digit validation happen **in memory on your device** with zero network uploads.
- Only Supabase is used after a decode: looking up `products`, optionally creating a product/batch, saving `cv_scans` metadata (`storage_path: null`), and queueing `pending_review` via `ingest-cv-event`.
- On plain Wi-Fi HTTP (`http://<laptop-ip>:5173`), browsers block live `getUserMedia()`. The page shows a clear notice and keeps **Take photo (Camera)**, **Upload photo (on-device)**, and manual barcode entry working entirely in-browser.
- To enable the **continuous live Web Worker scanner** on a phone, serve over **HTTPS** (section 2b below).

## 2. Check your current Wi-Fi IPv4
Your laptop's Wi-Fi IP changes when switching routers. Check it anytime in PowerShell:
```powershell
Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -like '*Wi-Fi*' } | Select-Object InterfaceAlias, IPAddress
```
*(Ignore VirtualBox/host-only adapters like `Ethernet 3`.)*

## 2b. HTTPS Setup for Live Camera Scanning on Phones
*(Honest status: neither `cloudflared`, `ngrok`, `mkcert`, nor `openssl` is currently installed on this dev laptop, so phone HTTPS live scanning has **not** been tested by the agent yet.)*

Pick **one** option (never commit generated certificates or private keys to git):
- **Option A — Quick tunnel (recommended for testing):** install `cloudflared` (or `ngrok`), keep both local servers running (`8000` and `5173`), then run `cloudflared tunnel --url http://localhost:5173`. Open the printed `https://*.trycloudflare.com/inventory/scan` URL on your phone.
- **Option B — Local trusted dev certificate (`mkcert`):** install `mkcert`, run `mkcert -install`, generate a cert for `localhost` and your laptop Wi-Fi IP outside the repo, and configure Vite HTTPS locally. Trust the root CA on your phone.
- **Debug overlay on real devices:** open `/inventory/scan?cv_debug=1` (or set `VITE_CV_SCANNER_DEBUG=true` in `.env`) to inspect resolution, FPS, active engine (`native` vs `zxing-wasm`), format, decode time (ms), and stage.

## 3. Allow port 5173 on Windows Firewall (one-time, Private Wi-Fi only)
Run PowerShell **as Administrator** if your phone cannot reach the page:
```powershell
New-NetFirewallRule -DisplayName "Supply Sarthi Vite Dev (5173)" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 5173 -Profile Private
```
*(Make sure your Wi-Fi network profile in Windows Settings is set to **Private**, not Public.)*

## 4. Start the web app (1 terminal — no CV server needed!)

```powershell
cd C:\Users\shkal\ansel\supply-sarthi
npm run dev
```

## 5. Open the app
- **On your laptop:** `http://localhost:5173/inventory/scan?cv_debug=1`
- **On your phone (same Wi-Fi, photo fallback):** `http://<YOUR_LAPTOP_WIFI_IP>:5173/inventory/scan`
- **On your phone (HTTPS tunnel, live camera):** `https://<tunnel-url>/inventory/scan?cv_debug=1`

## 6. One-time Supabase Dev Setup (no seed passwords were loaded)
Because `supabase/seed.sql` uses a weak public password, it was **not** run on the hosted dev project `supply_sarthi`. Before scanning:
1. Recommended for fast dev testing (avoids Supabase free-tier email rate limits): open your Supabase Dashboard → **Authentication → Users** → **Add user → Create new user** with **Auto Confirm User** checked. (Or create an account at `/signup` after turning off **Confirm email** under **Authentication → Sign In / Providers → Email**.)
2. Complete **Onboarding** to create your organization (you become `admin`).
3. Create **1 Warehouse** (`Warehouse Overview`) and **1 Storage Location** (`Storage Locations`).
4. Create **1–2 Products** (`All Products`) with a real barcode (e.g. a biscuit packet or bottle in your room) — optionally also add a batch with an expiry date (`Product Details → Batches`).

## 7. End-to-End Test Checklist (On-Device, Zero Server)
1. Open **Barcode & 2D Scanner** (`/inventory/scan`) with `cv_service/` **stopped** → verify **On-device (No server)** and **No images uploaded** badges. Confirm OCR, Fruit, and Scale tabs are absent.
2. **Live scanner:** on laptop (`localhost`) or phone (`HTTPS` tunnel), tap **Start Live Scanner** and scan EAN-13, Code 128, QR, Data Matrix, PDF417 inside the green frame. Try turning on airplane mode after loading — decoding must still work!
3. **HTTP Wi-Fi fallback:** confirm insecure-context notice appears; use **Take photo (Camera)** or **Upload photo (on-device)** and confirm decoding works in-browser without uploading any photo.
4. **GS1 & Unknown code:** test an unknown code → verify prefilled **Create product & select** appears; test a GS1 code → verify batch/mfg/expiry fields prefill and **Add batch from scan** works.
5. **Power lifecycle:** switch tab/minimize browser → verify camera LED turns off immediately; wait 60 s idle → verify pause banner + **Resume scanner** button.
6. **CV Detections Queue (`/inventory/detections`):** submit a confirmed scan → verify it arrives as `pending_review` (stock **unchanged**) and `cv_scans.storage_path` is `null`. Approve in **Edit & Approve** → verify stock updates only after approval.
7. Record real laptop/phone results in `docs/evidence/cv-2r-device-test.md`.

## 8. Troubleshooting
- **Phone times out:** Confirm phone and laptop are on the **same Wi-Fi** (not mobile data / guest Wi-Fi with client isolation), re-check Wi-Fi IP (step 2), and confirm Windows Firewall rule (step 3).
- **Camera blocked on phone:** Make sure you opened the `https://` tunnel URL for live scanning (HTTP Wi-Fi only supports **Take photo** / **Upload photo**).
- **401 / auth error on submit:** Sign out and sign back in; Supabase RLS checks your user JWT when saving `cv_scans` and calling `ingest-cv-event`.
