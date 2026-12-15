#!/usr/bin/env node
/**
 * Simulates vehicle movement along an Indore -> Bhopal polyline and posts
 * through the real `ingest_location_event` RPC with source='simulated'.
 *
 * Usage:
 *   node scripts/simulate-vehicle.ts <vehicleId> [shipmentId]
 */
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? '';
const EMAIL = process.env.SIM_USER_EMAIL ?? 'logistics@alpha.local';
const PASSWORD = process.env.SIM_USER_PASSWORD ?? 'DemoPass123!';

const POLYLINE: Array<[number, number]> = [
  [22.7196, 75.8577], // Indore
  [22.9676, 76.0534], // Dewas
  [23.1765, 76.7888], // Sehore
  [23.2599, 77.4126], // Bhopal
];

async function main() {
  const vehicleId = process.argv[2];
  const shipmentId = process.argv[3] ?? null;
  if (!vehicleId) {
    console.error('Usage: node scripts/simulate-vehicle.ts <vehicleId> [shipmentId]');
    process.exit(1);
  }
  if (!SUPABASE_ANON_KEY) {
    console.error('Set VITE_SUPABASE_ANON_KEY in environment');
    process.exit(1);
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { error: authErr } = await supabase.auth.signInWithPassword({
    email: EMAIL,
    password: PASSWORD,
  });
  if (authErr) {
    console.error('Auth failed:', authErr.message);
    process.exit(1);
  }

  for (let i = 0; i < POLYLINE.length; i++) {
    const [lat, lng] = POLYLINE[i]!;
    const eventId = `sim-${vehicleId}-${Date.now()}-${i}`;
    const { data, error } = await supabase.rpc('ingest_location_event', {
      p_vehicle_id: vehicleId,
      p_latitude: lat,
      p_longitude: lng,
      p_recorded_at: new Date().toISOString(),
      p_source: 'simulated',
      p_event_identifier: eventId,
      p_shipment_id: shipmentId,
      p_accuracy: 12,
    });
    if (error) {
      console.error('Ingest failed:', error.message);
      process.exit(1);
    }
    console.log(`Point ${i + 1}/${POLYLINE.length}:`, JSON.stringify(data));
  }
}

void main();
