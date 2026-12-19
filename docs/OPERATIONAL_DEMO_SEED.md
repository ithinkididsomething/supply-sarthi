# Operational Demo Database Seed

This repository ships an **isolated, idempotent, ledger-reconciled operational demo dataset** for Supabase in:

- [seed_operational_demo.sql](file:///C:/Users/elect/.gemini/antigravity/scratch/supply-sarthi/supabase/seed_operational_demo.sql)
- [verify_operational_demo.sql](file:///C:/Users/elect/.gemini/antigravity/scratch/supply-sarthi/supabase/verify_operational_demo.sql)

## Isolation & Safety Guarantees

- All records belong strictly to a dedicated organization:
  - **ID:** `dddddddd-0000-0000-0000-000000000001`
  - **Code:** `org-demo-ops`
  - **Name:** `Supply Sarthi Operational Demo`
- Does **not** touch, modify, or mix into any existing production organization.
- Does **not** create, overwrite, or expose `auth.users` accounts, passwords, or secrets.
- Every `INSERT` uses `ON CONFLICT ... DO NOTHING`, so running it multiple times creates **zero duplicates**.
- `stock_balances` are computed directly by aggregating the immutable `stock_movements` ledger, and `quantity_reserved` is derived from unreleased `shipment_allocations`.

## What It Populates

- **3 Warehouses** with distinct layouts (`WH-MUM`, `WH-BLR`, `WH-DEL`) and 12 zones, 11 aisles, 11 racks, 11 shelves, and 19 bins (occupied, nearly full, overstocked, quarantine, and empty).
- **21 Products** across 7 categories (*Raw Materials, Finished Goods, Packaging Materials, Electronics, Food & Perishable, Industrial Supplies, General Consumables*) with unique SKUs, EAN-13 barcodes, and `product_storage_requirements`.
- **25 Batches** covering healthy stock, low stock, overstock, expiring soon (16–22 days), expired (18 days ago, quarantined), and multi-batch products, plus `batch_expiry_status`.
- **35 Stock Movements** spanning the previous ~85 days telling connected operational stories (scanner rollout → low stock → shortage token; almond butter cold intake → expiry → quarantine; box overstock → inter-warehouse transfer; thermal label depletion → cycle count discrepancy → approved replenishment PO).
- **4 Product Conditions** & **5 Manual Location Inspections** (`source = 'manual'`, never fabricated live sensors).
- **4 Vehicles**, **5 Shipments** (`draft`, `ready`, `assigned`, `in_transit`, `delivered`), allocations, status history, and simulated GPS tracking (`source = 'simulated'`).
- **3 Expected Receipts**, **10 Operational Request Tokens** (pending/approved/partial receiving, dispatch awaiting approval, low-stock shortage, discrepancy report, completed), comments, activity, and **7 Audit Logs**.

## How to Run

### Option 1: Supabase Dashboard (SQL Editor)
1. Open your Supabase project → **SQL Editor**.
2. Paste the contents of `supabase/seed_operational_demo.sql` and run it.
3. Paste the contents of `supabase/verify_operational_demo.sql` (replace `:'org_id'` with `'dddddddd-0000-0000-0000-000000000001'` if not using `psql`) to confirm reconciliation returns **0 discrepancy rows**.

### Option 2: `psql` / Local Supabase CLI
```bash
psql "$DATABASE_URL" -f supabase/seed_operational_demo.sql
psql "$DATABASE_URL" -f supabase/verify_operational_demo.sql
```

### Attach Your Existing User to `org-demo-ops`
Run this in SQL Editor (replace the email with your own Supabase auth account):
```sql
INSERT INTO public.memberships (organization_id, user_id, role, status)
SELECT 'dddddddd-0000-0000-0000-000000000001', p.id, 'admin', 'active'
FROM public.profiles p
WHERE p.email = 'your-email@example.com'
ON CONFLICT (organization_id, user_id) DO NOTHING;
```
