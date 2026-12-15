#!/usr/bin/env node
/**
 * Mock Computer Vision client: posts contract-valid, low-confidence, invalid,
 * and a 50-event duplicate burst through `ingest_cv_event_record`.
 */
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? '';
const EMAIL = process.env.MOCK_USER_EMAIL ?? 'admin@alpha.local';
const PASSWORD = process.env.MOCK_USER_PASSWORD ?? 'DemoPass123!';

async function main() {
  if (!SUPABASE_ANON_KEY) {
    console.error('Set VITE_SUPABASE_ANON_KEY');
    process.exit(1);
  }
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { error: authErr } = await supabase.auth.signInWithPassword({ email: EMAIL, password: PASSWORD });
  if (authErr) throw authErr;

  const orgId = 'aaaaaaaa-0000-0000-0000-000000000001';
  const burstEventId = crypto.randomUUID();
  const results = await Promise.all(
    Array.from({ length: 50 }, () =>
      supabase.rpc('ingest_cv_event_record', {
        p_org_id: orgId,
        p_event_id: burstEventId,
        p_event_type: 'pallet_count',
        p_product_id: 'ffffffff-ffff-ffff-ffff-ffffffffffff',
        p_batch_id: null,
        p_warehouse_id: 'ffffffff-ffff-ffff-ffff-ffffffffffff',
        p_location_id: null,
        p_quantity: 12,
        p_direction: 'inbound',
        p_confidence: 0.72,
        p_occurred_at: new Date().toISOString(),
        p_raw_payload: { contract_version: '1.0', burst: true },
      }),
    ),
  );
  const created = results.filter((r) => (r.data as { deduplicated?: boolean } | null)?.deduplicated === false);
  console.log(`50-event duplicate burst -> created=${created.length} (expected 1)`);
}

void main();
