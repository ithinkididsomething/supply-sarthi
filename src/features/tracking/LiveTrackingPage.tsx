import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/app/AuthProvider';
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/StateViews';
import { StatusBadge, type SemanticStatus } from '@/components/feedback/StatusBadge';
import { BaseMap } from '@/components/maps/BaseMap';
import {
  DestinationMarker,
  RoutePolyline,
  VehicleMarker,
  WarehouseMarker,
} from '@/components/maps/MapLayers';
import { PageHeader } from '@/components/navigation/PageHeader';
import { isDemoSessionActive } from '@/lib/demo/hackathonData';
import { mapAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase/client';
import {
  applyRealtimeLocationUpdate,
  classifyFreshness,
  type FreshnessState,
  type VehicleLocationRecord,
} from '@/lib/tracking/freshness';
import { OsrmDemoRoutingProvider, type RouteEstimate } from '@/lib/tracking/routing';
import { fetchShipments, shipmentKeys } from '@/services/shipment.service';
import {
  fetchCurrentLocations,
  fetchTrackingHistory,
  trackingKeys,
} from '@/services/tracking.service';
import { fetchVehicles, vehicleKeys } from '@/services/vehicle.service';
import { fetchWarehouses, warehouseKeys } from '@/services/warehouse.service';

const FRESHNESS_SEMANTIC: Record<FreshnessState, SemanticStatus> = {
  live: 'healthy',
  delayed: 'pending',
  stale: 'critical',
  offline: 'inactive',
};

const routingProvider = new OsrmDemoRoutingProvider();

export function LiveTrackingPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id ?? '';
  const channelInstanceId = useId().replace(/:/g, '');

  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<'connected' | 'reconnecting' | 'polling'>(
    () => (isDemoSessionActive() ? 'polling' : 'connected'),
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [playbackIdx, setPlaybackIdx] = useState<number | null>(null);
  const [routeEstimate, setRouteEstimate] = useState<RouteEstimate | null>(null);

  // Re-evaluate freshness thresholds every 15s
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const locationsQuery = useQuery({
    queryKey: trackingKeys.current(orgId),
    queryFn: () => fetchCurrentLocations(orgId),
    enabled: Boolean(orgId),
    refetchInterval: realtimeStatus === 'connected' ? false : 15_000,
  });

  const vehiclesQuery = useQuery({
    queryKey: vehicleKeys.list(orgId, 1, ''),
    queryFn: () => fetchVehicles(orgId, 1, 100),
    enabled: Boolean(orgId),
  });

  const warehousesQuery = useQuery({
    queryKey: warehouseKeys.list(orgId, 1, ''),
    queryFn: () => fetchWarehouses(orgId, 1, 50),
    enabled: Boolean(orgId),
  });

  const shipmentsQuery = useQuery({
    queryKey: shipmentKeys.list(orgId, 1, '', ''),
    queryFn: () => fetchShipments({ orgId, page: 1, pageSize: 50 }),
    enabled: Boolean(orgId),
  });

  const activeVehicleId = selectedVehicleId ?? locationsQuery.data?.[0]?.vehicle_id ?? null;

  const historyQuery = useQuery({
    queryKey: trackingKeys.history(activeVehicleId ?? ''),
    queryFn: () => fetchTrackingHistory(activeVehicleId ?? ''),
    enabled: Boolean(activeVehicleId),
  });

  // Targeted monotonic Realtime merge for vehicle_current_locations (shipments synced centrally in useOrgRealtimeSync)
  useEffect(() => {
    if (!orgId || isDemoSessionActive()) {
      return;
    }

    const channel = supabase
      .channel(`org-tracking-${orgId}-${channelInstanceId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'vehicle_current_locations',
          filter: `organization_id=eq.${orgId}`,
        },
        (payload) => {
          const incoming = payload.new as VehicleLocationRecord | undefined;
          if (!incoming?.vehicle_id) {
            return;
          }
          queryClient.setQueryData<VehicleLocationRecord[]>(
            trackingKeys.current(orgId),
            (prev) => applyRealtimeLocationUpdate(prev ?? [], incoming),
          );
          if (incoming.vehicle_id === activeVehicleId) {
            void queryClient.invalidateQueries({
              queryKey: trackingKeys.history(incoming.vehicle_id),
            });
          }
        },
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('connected');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setRealtimeStatus('polling');
        } else {
          setRealtimeStatus('reconnecting');
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [orgId, activeVehicleId, channelInstanceId, queryClient]);

  const currentLoc = useMemo(
    () => (locationsQuery.data ?? []).find((l) => l.vehicle_id === activeVehicleId) ?? null,
    [locationsQuery.data, activeVehicleId],
  );

  const activeVehicle = useMemo(
    () => (vehiclesQuery.data?.rows ?? []).find((v) => v.id === activeVehicleId) ?? null,
    [vehiclesQuery.data, activeVehicleId],
  );

  const activeShipment = useMemo(
    () =>
      (shipmentsQuery.data?.rows ?? []).find((s) => s.id === currentLoc?.shipment_id) ?? null,
    [shipmentsQuery.data, currentLoc?.shipment_id],
  );

  useEffect(() => {
    if (
      !currentLoc ||
      activeShipment?.destination_latitude == null ||
      activeShipment?.destination_longitude == null
    ) {
      return;
    }
    let cancelled = false;
    void routingProvider
      .estimateRoute(
        { latitude: currentLoc.latitude, longitude: currentLoc.longitude },
        {
          latitude: activeShipment.destination_latitude,
          longitude: activeShipment.destination_longitude,
        },
      )
      .then((est) => {
        if (!cancelled) {
          setRouteEstimate(est);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRouteEstimate(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [currentLoc, activeShipment?.destination_latitude, activeShipment?.destination_longitude]);

  if (locationsQuery.isLoading) {
    return <LoadingState />;
  }
  if (locationsQuery.error) {
    return <ErrorState message={t(mapAppError(locationsQuery.error).messageKey)} />;
  }

  const locations = locationsQuery.data ?? [];
  const history = historyQuery.data ?? [];
  const playbackPoint =
    playbackIdx !== null && history[playbackIdx] ? history[playbackIdx]! : null;
  const displayedLat = playbackPoint?.latitude ?? currentLoc?.latitude;
  const displayedLng = playbackPoint?.longitude ?? currentLoc?.longitude;
  const freshness = classifyFreshness(currentLoc?.recorded_at, nowMs);
  const formatCoords = (lat: number, lng: number) => `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  const formatEta = (km: number, mins: number) => `${km} km · ~${mins} min`;

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('tracking.title')}
        description={t('tracking.description')}
        actions={
          <StatusBadge
            status={realtimeStatus === 'connected' ? 'healthy' : 'pending'}
            label={t(`tracking.connection.${realtimeStatus}`)}
          />
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Vehicle List + Selected Vehicle Panel */}
        <div className="space-y-4">
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <h3 className="mb-3 text-sm font-semibold text-[var(--color-text)]">
              {t('tracking.vehiclesList')}
            </h3>
            {locations.length === 0 ? (
              <EmptyState />
            ) : (
              <ul className="space-y-2">
                {locations.map((loc) => {
                  const veh = (vehiclesQuery.data?.rows ?? []).find(
                    (v) => v.id === loc.vehicle_id,
                  );
                  const f = classifyFreshness(loc.recorded_at, nowMs);
                  return (
                    <li key={loc.vehicle_id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedVehicleId(loc.vehicle_id);
                          setPlaybackIdx(null);
                        }}
                        className="flex w-full items-center justify-between rounded-md border border-[var(--color-border)] px-3 py-2 text-left text-sm hover:bg-[var(--color-surface-muted)]"
                      >
                        <div>
                          <div className="font-medium">{veh?.vehicle_number ?? loc.vehicle_id}</div>
                          {loc.source === 'simulated' ? (
                            <span className="mt-0.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-amber-800 uppercase">
                              {t('tracking.simulatedBadge')}
                            </span>
                          ) : null}
                        </div>
                        <StatusBadge
                          status={FRESHNESS_SEMANTIC[f]}
                          label={t(`tracking.freshness.${f}`)}
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {currentLoc ? (
            <div className="space-y-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-semibold">
                  {activeVehicle?.vehicle_number ?? currentLoc.vehicle_id}
                </span>
                {currentLoc.source === 'simulated' ? (
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800 uppercase">
                    {t('tracking.simulatedBadge')}
                  </span>
                ) : null}
              </div>
              <div className="text-xs text-[var(--color-text-muted)]">
                {formatCoords(currentLoc.latitude, currentLoc.longitude)}
              </div>
              <div className="text-xs text-[var(--color-text-muted)]">
                {new Date(currentLoc.recorded_at).toLocaleString()}
              </div>
              <StatusBadge
                status={FRESHNESS_SEMANTIC[freshness]}
                label={t(`tracking.freshness.${freshness}`)}
              />
              {activeShipment ? (
                <div className="pt-2 text-xs">
                  <div className="font-medium">{activeShipment.shipment_number}</div>
                  <div className="text-[var(--color-text-muted)]">
                    {activeShipment.destination_address}
                  </div>
                </div>
              ) : null}
              {routeEstimate ? (
                <div className="pt-1 text-xs text-[var(--color-text-muted)]">
                  <span>{t('tracking.etaEstimate')}</span>
                  <span>{formatEta(routeEstimate.distanceKm, routeEstimate.durationMinutes)}</span>
                </div>
              ) : null}
              {history.length > 1 ? (
                <div className="pt-2">
                  <label htmlFor="trk-playback" className="block text-xs font-medium">
                    {t('tracking.historyPlayback')}
                  </label>
                  <input
                    id="trk-playback"
                    type="range"
                    min={0}
                    max={history.length - 1}
                    value={playbackIdx ?? history.length - 1}
                    onChange={(e) => setPlaybackIdx(Number(e.target.value))}
                    className="mt-1 w-full"
                  />
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Map */}
        <div className="order-first lg:order-2 lg:col-span-2">
          <BaseMap
            center={
              displayedLat !== undefined && displayedLng !== undefined
                ? [displayedLat, displayedLng]
                : [22.9734, 78.6569]
            }
            zoom={displayedLat !== undefined ? 8 : 5}
          >
            {(warehousesQuery.data?.rows ?? [])
              .filter((w) => w.latitude !== null && w.longitude !== null)
              .map((w) => (
                <WarehouseMarker
                  key={w.id}
                  latitude={w.latitude!}
                  longitude={w.longitude!}
                  label={w.name}
                />
              ))}

            {displayedLat !== undefined && displayedLng !== undefined ? (
              <VehicleMarker
                latitude={displayedLat}
                longitude={displayedLng}
                label={activeVehicle?.vehicle_number ?? t('tracking.title')}
                status={freshness}
              />
            ) : null}

            {activeShipment?.destination_latitude != null &&
            activeShipment?.destination_longitude != null ? (
              <DestinationMarker
                latitude={activeShipment.destination_latitude}
                longitude={activeShipment.destination_longitude}
                label={activeShipment.destination_address}
              />
            ) : null}

            {history.length > 1 ? (
              <RoutePolyline coordinates={history.map((h) => [h.latitude, h.longitude])} />
            ) : routeEstimate ? (
              <RoutePolyline coordinates={routeEstimate.coordinates} />
            ) : null}
          </BaseMap>
        </div>
      </div>
    </div>
  );
}
