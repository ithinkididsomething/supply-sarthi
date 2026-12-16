# SUPPLY SARTHI — Laptop & Mobile Wi-Fi Test Guide

Follow these steps to run the complete web app + CV backend on your laptop and scan items from your phone on the **same Wi-Fi network**.

## 1. How it works (why only one URL?)
- FastAPI (`cv_service/`) runs privately on your laptop at `http://127.0.0.1:8000`.
- Vite (`npm run dev`) listens on `0.0.0.0:5173` and proxies `/cv-api/*` to `http://127.0.0.1:8000/*`.
- That means your phone only connects to **one port (`5173`)** — no extra CORS errors or second firewall rule.
- Because plain Wi-Fi HTTP is not HTTPS, mobile browsers block live `getUserMedia()` streaming. The **Take photo (Camera)** button on `/inventory/scan` uses native `<input type="file" capture="environment">`, which works on both Android Chrome and iOS Safari over Wi-Fi.

## 2. Check your current Wi-Fi IPv4
Your laptop's Wi-Fi IP changes when switching routers. Check it anytime in PowerShell:
```powershell
Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -like '*Wi-Fi*' } | Select-Object InterfaceAlias, IPAddress
```
*(Ignore VirtualBox/host-only adapters like `Ethernet 3`.)*

## 3. Allow port 5173 on Windows Firewall (one-time, Private Wi-Fi only)
Run PowerShell **as Administrator** if your phone cannot reach the page:
```powershell
New-NetFirewallRule -DisplayName "Supply Sarthi Vite Dev (5173)" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 5173 -Profile Private
```
*(Make sure your Wi-Fi network profile in Windows Settings is set to **Private**, not Public.)*

## 4. Start the 2 servers (two PowerShell windows)

### Terminal 1 — CV Backend (FastAPI)
```powershell
cd C:\Users\shkal\ansel\supply-sarthi\cv_service
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000
```
Quick check on laptop: open `http://127.0.0.1:8000/docs` or `http://127.0.0.1:8000/health`.

### Terminal 2 — React Web App (Vite + `/cv-api` proxy)
```powershell
cd C:\Users\shkal\ansel\supply-sarthi
npm run dev
```

## 5. Open the app
- **On your laptop:** `http://localhost:5173`
- **On your phone (same Wi-Fi):** `http://<YOUR_LAPTOP_WIFI_IP>:5173`
- **CV proxy health check from phone browser:** `http://<YOUR_LAPTOP_WIFI_IP>:5173/cv-api/health` → should show `{"status":"ok",...}`

## 6. One-time Supabase Dev Setup (no seed passwords were loaded)
Because `supabase/seed.sql` uses a weak public password, it was **not** run on the hosted dev project `supply_sarthi`. Before scanning:
1. Recommended for fast dev testing (avoids Supabase free-tier email rate limits): open your Supabase Dashboard → **Authentication → Users** → **Add user → Create new user** with **Auto Confirm User** checked. (Or create an account at `/signup` after turning off **Confirm email** under **Authentication → Sign In / Providers → Email**.)
2. Complete **Onboarding** to create your organization (you become `admin`).
3. Create **1 Warehouse** (`Warehouse Overview`) and **1 Storage Location** (`Storage Locations`).
4. Create **1–2 Products** (`All Products`) with a real barcode (e.g. a biscuit packet or bottle in your room) — optionally also add a batch with an expiry date (`Product Details → Batches`).

## 7. End-to-End Test Checklist
1. Open **CV Scanner** (`/inventory/scan`) → verify green **CV service online** pill and `Confidence threshold: 0.85`.
2. **Barcode mode:** Take photo of a real packet barcode → tap **Analyze image** → check detected EAN/UPC, org match or amber `SUGGESTION ONLY` web suggestion (if enabled), select product/warehouse/qty → optionally edit barcode to test correction logging → **Submit to Pending Review**.
3. **Packaging OCR mode:** Photo of product label (`Mfg`/`Exp`/`Batch`/`Net Wt`) → verify pack-size warning (`pack_size_only_not_stock_quantity`), optional `Add batch from scan`.
4. **Scale mode:** Upload/capture 3+ frames of a digital weighing scale (choose `kg` or `g`) → verify `Frames agreed` and auto-filled quantity.
5. **Fruit & Ripeness mode:** Photo of a banana/apple/tomato/mango/orange → verify amber **ESTIMATE** badge (never overwrites real batch expiry).
6. **CV Detections Queue (`/inventory/detections`):**
   - Confirm every submitted event arrived as `pending_review` (stock has **not** changed yet).
   - Click **Edit & Approve** to choose `batch`, `location`, `quantity`, and note → **Approve**.
   - Check **Stock Overview** / **Stock Movements** to verify stock updated only after approval.
7. **Batch Expiry Engine:** Back on `/inventory/scan`, click **Recompute Expiry Status** → verify `ok / expiring_soon / expired` counts update via the deployed `ingest-expiry-status` Edge Function.

## 8. Troubleshooting
- **Phone times out:** Confirm phone and laptop are on the **same Wi-Fi** (not mobile data / guest Wi-Fi with client isolation), re-check Wi-Fi IP (step 2), and confirm Windows Firewall rule (step 3).
- **"CV service offline" red pill:** Make sure Terminal 1 (`uvicorn`) is still running on port `8000` with no errors.
- **401 / auth error on Analyze:** Sign out and sign back in; the token is forwarded to Supabase under RLS.
