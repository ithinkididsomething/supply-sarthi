#!/usr/bin/env node
/**
 * Mock Expiry client: posts batch expiry status via `upsert_batch_expiry_status`.
 */
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? '';
const EMAIL = process.env.MOCK_USER_EMAIL ?? 'admin@alpha.local';
const PASSWORD = process.env.MOCK_USER_PASSWORD ?? 'DemoPass123!';

async function main() {
  const batchId = process.argv[2];
  if (!batchId || !SUPABASE_ANON_KEY) {
    console.error('Usage: node scripts/mock-expiry-client.ts <batchId>');
    process.exit(1);
  }
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { error: authErr } = await supabase.auth.signInWithPassword({ email: EMAIL, password: PASSWORD });
  if (authErr) throw authErr;

  const { data, error } = await supabase.rpc('upsert_batch_expiry_status', {
    p_batch_id: batchId,
    p_expiry_date: new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10),
    p_status: 'expiring_soon',
    p_days_remaining: 5,
    p_computed_at: new Date().toISOString(),
    p_source_version: '1.0',
  });
  if (error) throw error;
  console.log('Expiry status updated:', data);
}

void main();
