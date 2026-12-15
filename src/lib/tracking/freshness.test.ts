import { describe, expect, it, vi } from 'vitest';
import {
  applyRealtimeLocationUpdate,
  classifyFreshness,
  type VehicleLocationRecord,
} from '@/lib/tracking/freshness';
import { NominatimGeocodingProvider } from '@/lib/tracking/geocoding';
import { OsrmDemoRoutingProvider } from '@/lib/tracking/routing';

describe('tracking freshness & realtime reducer', () => {
  const now = Date.parse('2026-12-16T00:00:00Z');

  it('classifies freshness boundaries accurately', () => {
    expect(classifyFreshness('2026-12-15T23:59:10Z', now)).toBe('live'); // 50s
    expect(classifyFreshness('2026-12-15T23:57:00Z', now)).toBe('delayed'); // 3m
    expect(classifyFreshness('2026-12-15T23:40:00Z', now)).toBe('stale'); // 20m
    expect(classifyFreshness('2026-12-15T23:00:00Z', now)).toBe('offline'); // 60m
    expect(classifyFreshness(null, now)).toBe('offline');
  });

  it('ignores out-of-order realtime updates and applies newer ones', () => {
    const base: VehicleLocationRecord = {
      vehicle_id: 'v1',
      organization_id: 'org1',
      shipment_id: null,
      latitude: 22.7,
      longitude: 75.8,
      accuracy: 10,
      source: 'simulated',
      recorded_at: '2026-12-16T00:05:00Z',
      received_at: '2026-12-16T00:05:01Z',
    };
    const older: VehicleLocationRecord = {
      ...base,
      latitude: 21.0,
      recorded_at: '2026-12-16T00:01:00Z',
    };
    const newer: VehicleLocationRecord = {
      ...base,
      latitude: 23.2,
      recorded_at: '2026-12-16T00:08:00Z',
    };

    expect(applyRealtimeLocationUpdate([base], older)[0]?.latitude).toBe(22.7);
    expect(applyRealtimeLocationUpdate([base], newer)[0]?.latitude).toBe(23.2);
  });

  it('geocodes via Nominatim provider with mocked fetch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify([{ lat: '22.7196', lon: '75.8577', display_name: 'Indore' }]), {
        status: 200,
      }),
    );
    const geo = new NominatimGeocodingProvider();
    const res = await geo.geocode('Indore');
    expect(res).toEqual({ latitude: 22.7196, longitude: 75.8577, displayName: 'Indore' });
    fetchSpy.mockRestore();
  });

  it('falls back to straight-line estimate when OSRM fails', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline'));
    const routing = new OsrmDemoRoutingProvider();
    const est = await routing.estimateRoute(
      { latitude: 22.7196, longitude: 75.8577 },
      { latitude: 23.2599, longitude: 77.4126 },
    );
    expect(est.isEstimate).toBe(true);
    expect(est.distanceKm).toBeGreaterThan(100);
    fetchSpy.mockRestore();
  });
});
