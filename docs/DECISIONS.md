# SUPPLY SARTHI — Architecture & Engineering Decisions

Append-only log of judgment calls made during development.

| Date (UTC) | Phase | Decision | Reason |
|------------|-------|----------|--------|
| 2026-12-15 | 0 | Pin React 19.3.1, Vite 8.4.3, Tailwind CSS 4.3.5, TypeScript 5.9.3, ESLint 9.39.5, Vitest 5.1.2 | `create-vite` defaulted to TS 7.0.2 and ESLint 10, which conflict with `typescript-eslint@8.76.0` (`<6.1.0`) and `eslint-plugin-react@7.37.5` (`^9.7`). Pinned exact compatible versions in `package.json`. |
| 2026-12-15 | 0 | Enforce `react/jsx-no-literals` in `eslint.config.js` (relaxed in `*.test.*`) and use custom Tailwind v4 CSS tokens + `cn`/`cva` components for shadcn-style primitives | Ensures zero hardcoded UI strings in application components while staying compatible with React 19 + Tailwind v4. |
| 2026-12-15 | 0 | Use Supabase CLI 3.6.0 default `supabase/config.jsonc` | `supabase init` in CLI 3.6.0 generates `config.jsonc` by default and supports `supabase start` / `supabase db reset` out of the box. |
| 2026-12-16 | 2 | Denormalize `organization_id` onto `locations`, `batches`, and `stock_balances` (enforced by FK/triggers from parent warehouse/product) | Keeps RLS policies single-table (`is_org_member(organization_id)`) without multi-hop joins on hot inventory queries. |
| 2026-12-16 | 2 | Add `expected_receipts` table (`status`: `expected` / `received` / `cancelled`) | Distinguishes incoming stock from on-hand balances per Blueprint §6.4 and `phase-2.md`. |
