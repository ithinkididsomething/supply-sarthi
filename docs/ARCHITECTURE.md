# SUPPLY SARTHI — Architecture

> Reference: `docs/BLUEPRINT.md` §2, §3, §4

## System Overview
SUPPLY SARTHI is a **modular monolith** built with React + TypeScript (strict) on the frontend and Supabase (PostgreSQL, Auth, Realtime, Storage, Edge Functions, Row Level Security) on the backend.

## Architectural Layers
1. **Presentation Layer**: React + Tailwind CSS + shadcn-style primitives (`src/app/`, `src/components/`, `src/features/`).
2. **Application Layer**: TanStack Query hooks + service modules (`src/services/`) communicating with PostgreSQL RPCs and Supabase Edge Functions.
3. **Authentication & Authorization Layer**: Supabase Auth + PostgreSQL RLS scoped by `organization_id`.
4. **Data Layer**: PostgreSQL with versioned migrations in `supabase/migrations/`, immutable `stock_movements` ledger, and server-side state transitions.
5. **Realtime Layer**: Scoped Supabase Realtime subscriptions invalidating affected TanStack Query keys.
6. **Integration Layer**: Edge Functions for CV detection events (`event_id` deduped, human-approved) and location ingestion.
7. **Mapping Layer**: Leaflet + OpenStreetMap-compatible tiles + separated current/history tracking tables.

## Frontend Module Layout (`src/`)
- `app/`: `App.tsx`, `router.tsx`, `providers.tsx`, `layouts/` (`AppLayout.tsx`, `AuthLayout.tsx`)
- `components/`: `ui/`, `tables/`, `forms/`, `charts/`, `maps/`, `navigation/`, `feedback/`
- `features/`: `dashboard/`, `inventory/`, `products/`, `warehouse/`, `locations/`, `movements/`, `logistics/`, `shipments/`, `vehicles/`, `tracking/`, `alerts/`, `reports/`, `settings/`
- `services/`, `hooks/`, `lib/` (`supabase/`, `validation/`, `utils/`), `types/`, `locales/`, `styles/`
