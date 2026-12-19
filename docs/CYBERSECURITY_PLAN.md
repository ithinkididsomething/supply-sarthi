# Supply Sarthi — Cybersecurity Plan & Threat Controls

This document records the observed security architecture, remediated vulnerabilities, and ongoing operational controls for **Supply Sarthi** (React 19 SPA, Capacitor Android APK, Supabase PostgreSQL/RLS/Realtime, and Deno Edge Functions).

---

## 1. Defense-in-Depth Architecture

| Layer | Enforced Controls | Source |
|---|---|---|
| **HTTP / Browser Shell** | Strict `Content-Security-Policy` (`default-src 'self'`, `script-src 'self' 'wasm-unsafe-eval'`, `frame-ancestors 'none'`, `object-src 'none'`), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, scoped `Permissions-Policy` | `vercel.json` |
| **UI / XSS Prevention** | React 19 auto-escaping; zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `javascript:` sinks; strict TypeScript; strict QR payload schema blocking credential keys (`productQrSchema.ts`) | `src/`, `eslint.config.js` |
| **Query & Export Safety** | PostgREST `.or(...)` filter delimiter sanitization (`sanitizePostgrestFilterTerm`) and CSV formula-injection neutralization (`buildCsvContent` prefixing `= + - @ \t \r`) | `src/lib/utils/formatters.ts`, `src/services/*.service.ts` |
| **Device Sync & Handoff** | CSPRNG 8-char room pairing codes (`SS-XXXXXXXX`), schema + byte-size validation on Realtime Broadcast payloads, and mandatory user confirmation before catalog creation (`ScanWorkspacePage.tsx`); authenticated `scan_handoffs` RPCs with atomic winner-first claim | `src/hooks/useDeviceSyncRoom.ts`, `src/features/capture/ScanWorkspacePage.tsx`, `supabase/migrations/20261216000011_phase3_scan_handoffs.sql` |
| **Client Storage Hygiene** | PII minimization in `localStorage` auth context cache (`email` and `phone` stripped before write) with a 12-hour TTL; cleared alongside org scope on `signOut` | `src/app/AuthProvider.tsx` |
| **Database & RBAC** | Postgres RLS on all `public` tables (`scripts/audit-rls.sql`), zero `anon` privileges, `SECURITY DEFINER` RPCs with `SET search_path = ''`, and `enforce_operational_request_rbac` trigger preventing non-manager approval/resolution tampering | `supabase/migrations/*.sql`, `supabase/tests/12_security_hardening.test.sql` |
| **Edge Functions** | Pinned `@supabase/supabase-js@2.120.1`, strict `16 KB` body size cap (`readJsonWithLimit`), post-authentication rate limiting with bounded key eviction (`ingest-location`), SHA-256 device/client key verification | `supabase/functions/` |
| **Android Native Shell** | `allowBackup="false"`, `usesCleartextTraffic="false"`, and `cleartextTrafficPermitted="false"` enforcing HTTPS-only transport | `android/app/src/main/AndroidManifest.xml`, `network_security_config.xml` |

---

## 2. Remediated Findings (`2026-12-19`)

1. **Added Browser CSP & Hardening Headers (`vercel.json`):** Mitigates XSS, clickjacking, MIME-type sniffing, and unauthorized origin exfiltration while explicitly permitting local `zxing-wasm` Web Workers (`blob:`), Supabase HTTPS/WSS, and OpenStreetMap/Leaflet tiles.
2. **Hardened Device Link Room & Remote Auto-Add (`useDeviceSyncRoom.ts`, `ScanWorkspacePage.tsx`):** Upgraded room pairing codes from 20-bit `Math.random()` (`SS-XXXX`) to 40-bit `crypto.getRandomValues` (`SS-XXXXXXXX`), enforced `parseSupplySarthiQr` schema + `8 KB` size checks on incoming broadcast messages, and replaced silent background `autoAddQrPayload` writes with an explicit user confirmation dialog.
3. **CSV Formula Injection & PostgREST Filter Sanitization (`formatters.ts`, `inventory/vehicle/warehouse.service.ts`):** Escaped spreadsheet formulas in CSV exports and stripped PostgREST filter delimiters (`,`, `(`, `)`, `*`, `\`) from interpolated `.or(...)` search strings.
4. **Database Privilege & Workflow Locking (`20261219000015_security_hardening.sql`):** Revoked `anon` privileges across all v2 tables (`operational_requests`, `request_items`, `request_comments`, `request_activity`, `product_storage_requirements`, `location_inspections`), re-asserted `list_audit_logs` execution grants, enforced manager-only request approval/resolution via trigger, and added author-pinned comment insertion RLS.
5. **Edge Function Body Limits & Auth Cache PII Minimization:** Added shared `readJsonWithLimit` (`16 KB` cap returning `413`) across all three Edge Functions, bounded `vehicleWindows` memory eviction in `ingest-location`, and stripped `email`/`phone` from the `AuthProvider` `localStorage` cache.

---

## 3. Ongoing Operational Security Runbook

- **CI Verification:** Run `npm run typecheck`, `npm run lint`, `npm test`, `npm audit --audit-level=high`, `bash scripts/secret-scan.sh`, `deno test` across `supabase/functions/`, and `VERIFY_REQUIRE_DB=1 bash scripts/verify.sh` (when Docker/Supabase CLI are available).
- **Secret Rotation:** Never place `SUPABASE_SERVICE_ROLE_KEY` in `VITE_*` variables or client bundles. Rotate compromised `x-device-token` or `x-integration-key` credentials via Supabase secret/table revocation and log the rotation in `audit_logs`.
- **Vulnerability Disclosure:** Report suspected security issues privately to repository maintainers before public disclosure; remediate critical/high findings prior to tagged Android/web releases.
