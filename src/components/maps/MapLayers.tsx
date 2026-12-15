import { Marker, Polyline, Popup } from 'react-leaflet';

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
    <Marker position={[latitude, longitude]}>
      <Popup>{label}</Popup>
    </Marker>
  );
}

export function VehicleMarker({
  latitude,
  longitude,
  label,
}: {
  latitude: number;
  longitude: number;
  label: string;
}) {
  return (
    <Marker position={[latitude, longitude]}>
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
    <Marker position={[latitude, longitude]}>
      <Popup>{label}</Popup>
    </Marker>
  );
}

export function RoutePolyline({
  coordinates,
  color = '#0f2744',
}: {
  coordinates: Array<[number, number]>;
  color?: string;
}) {
  if (coordinates.length < 2) {
    return null;
  }
  return <Polyline positions={coordinates} pathOptions={{ color, weight: 4, opacity: 0.8 }} />;
}
