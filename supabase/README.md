# Supabase

This directory holds the local configuration for your Supabase project, along with the migrations, functions, and seed data you add over time. Commit it to version control, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

Run `supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

## Edge Function Secrets (`supabase/functions/.env`)
For local testing of `ai-assistant`, place server-only placeholders in `supabase/functions/.env` (never commit real secrets or expose them via `VITE_*`):
- `GEMINI_API_KEY=<your-google-ai-studio-key>`
- `GEMINI_MODEL=gemini-3.5-flash-lite`

[Supabase](https://supabase.com) is an open source Postgres development platform.
