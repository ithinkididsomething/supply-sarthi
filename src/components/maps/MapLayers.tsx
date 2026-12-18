import L from 'leaflet';
import { Marker, Polyline, Popup } from 'react-leaflet';
import type { FreshnessState } from '@/lib/tracking/freshness';

const STATUS_COLOR: Record<FreshnessState, string> = {
  live: '#16a34a',
  delayed: '#d97706',
  stale: '#dc2626',
  offline: '#64748b',
};

function createVehicleDotIcon(status: FreshnessState) {
  const color = STATUS_COLOR[status];
  return L.divIcon({
    className: 'ss-vehicle-pin',
    html: `<span style="display:block;width:16px;height:16px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></span>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

export function WarehouseMarker({
  latitude,
  longitude,
  label,
}: {
  latitude: number;
  longitude: number;
  label: string;
}) {
  return (
    <Marker position={[latitude, longitude]} title={label} alt={label}>
      <Popup>{label}</Popup>
    </Marker>
  );
}

export function VehicleMarker({
  latitude,
  longitude,
  label,
  status = 'live',
}: {
  latitude: number;
  longitude: number;
  label: string;
  status?: FreshnessState;
}) {
  return (
    <Marker position={[latitude, longitude]} icon={createVehicleDotIcon(status)} title={label} alt={label}>
      <Popup>{label}</Popup>
    </Marker>
  );
}

export function DestinationMarker({
  latitude,
  longitude,
  label,
}: {
  latitude: number;
  longitude: number;
  label: string;
}) {
  return (
    <Marker position={[latitude, longitude]} title={label} alt={label}>
      <Popup>{label}</Popup>
    </Marker>
  );
}

export function RoutePolyline({
  coordinates,
  color = '#2563eb',
}: {
  coordinates: Array<[number, number]>;
  color?: string;
}) {
  if (coordinates.length < 2) {
    return null;
  }
  return <Polyline positions={coordinates} pathOptions={{ color, weight: 4, opacity: 0.85 }} />;
}
