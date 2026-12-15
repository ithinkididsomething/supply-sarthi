import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { type ReactNode } from 'react';
import { MapContainer, TileLayer, useMapEvents } from 'react-leaflet';

// Fix Leaflet default marker icons under Vite bundling
const defaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});
L.Marker.prototype.options.icon = defaultIcon;

const TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  import.meta.env.VITE_MAP_ATTRIBUTION || '&copy; OpenStreetMap contributors';

function MapClickHandler({ onClick }: { onClick?: (lat: number, lng: number) => void }) {
  useMapEvents({
    click: (e) => {
      onClick?.(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

export interface BaseMapProps {
  center?: [number, number];
  zoom?: number;
  className?: string;
  onMapClick?: (lat: number, lng: number) => void;
  children?: ReactNode;
}

export function BaseMap({
  center = [22.9734, 78.6569],
  zoom = 6,
  className = 'h-[420px] w-full rounded-lg border border-[var(--color-border)]',
  onMapClick,
  children,
}: BaseMapProps) {
  return (
    <MapContainer center={center} zoom={zoom} className={className} scrollWheelZoom>
      <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
      {onMapClick ? <MapClickHandler onClick={onMapClick} /> : null}
      {children}
    </MapContainer>
  );
}
