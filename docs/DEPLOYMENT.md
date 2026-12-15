# SUPPLY SARTHI — Production Deployment Checklist

> Local development uses Docker Supabase only. Follow these manual steps when deploying to hosted Supabase + Vercel.

## 1. Hosted Supabase Setup (Human Step)
1. Create a new Supabase project in the Supabase Dashboard (never share credentials with local dev).
2. Link and push versioned migrations:
   ```bash
   supabase link --project-ref <your-prod-ref>
   supabase db push
   ```
3. Deploy Edge Functions (`ingest-location`, `ingest-cv-event`, `ingest-expiry-status`):
   ```bash
   supabase functions deploy ingest-location
   supabase functions deploy ingest-cv-event
   supabase functions deploy ingest-expiry-status
   ```
4. Configure Auth Redirect URLs in Supabase Dashboard → Authentication → URL Configuration (`https://<your-vercel-domain>/login`, `/reset-password`).
5. Enable automated daily backups and schedule `pg_cron` retention (`SELECT public.purge_tracking_events(90);`).

## 2. Frontend Deployment (Vercel)
- `vercel.json` provides SPA rewrites (`/(.*) -> /index.html`).
- Set environment variables in Vercel (Production only):
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`
  - `VITE_MAP_TILE_URL` & `VITE_MAP_ATTRIBUTION` (licensed production tile provider)
- **Never** set `SUPABASE_SERVICE_ROLE_KEY` in `VITE_*` variables.
