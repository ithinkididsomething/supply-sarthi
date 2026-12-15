# SUPPLY SARTHI — Implementation Plan

> Source of truth for execution state: `docs/PROGRESS.md`

| Phase | Name | Goal | Gate |
|---|---|---|---|
| 0 | Foundation | App skeleton, tooling, design tokens, layouts, local Supabase, CI, docs | Auto |
| 1 | Auth, RLS & App Shell | Organizations, memberships, RBAC, Auth flows, RLS helpers, protected routes | Auto |
| 2 | Database & Inventory | Products, warehouses, locations, transactional stock ledger & movements | **Human Review** |
| 3 | Logistics & Dispatch | Vehicles, shipments, server-validated state machine, dispatch & stock reservation | **Human Review** |
| 4 | Maps & Live Tracking | Leaflet map, current/history location tables, freshness states, simulated GPS badge | Auto |
| 5 | Dashboard, Reports & Localization | SQL KPI views/RPCs, Recharts analytics, full `en`/`hi` localization | Auto |
| 6 | Integration & Hardening | CV & expiry contracts, alerts, Realtime, Playwright E2E, final audit | Auto |
