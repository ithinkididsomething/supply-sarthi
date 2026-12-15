export interface LatLngPoint {
  latitude: number;
  longitude: number;
}

export interface RouteEstimate {
  coordinates: Array<[number, number]>;
  distanceKm: number;
  durationMinutes: number;
  isEstimate: true;
  provider: string;
}

export interface RoutingProvider {
  readonly name: string;
  estimateRoute(from: LatLngPoint, to: LatLngPoint): Promise<RouteEstimate>;
}

export function haversineKm(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371;
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const dLon = ((b.longitude - a.longitude) * Math.PI) / 180;
  const lat1 = (a.latitude * Math.PI) / 180;
  const lat2 = (b.latitude * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export class OsrmDemoRoutingProvider implements RoutingProvider {
  readonly name = 'osrm-demo';
  private readonly baseUrl: string;

  constructor(baseUrl = 'https://router.project-osrm.org') {
    this.baseUrl = baseUrl;
  }

  async estimateRoute(from: LatLngPoint, to: LatLngPoint): Promise<RouteEstimate> {
    try {
      const url = `${this.baseUrl}/route/v1/driving/${from.longitude},${from.latitude};${to.longitude},${to.latitude}?overview=full&geometries=geojson`;
      const resp = await fetch(url);
      if (!resp.ok) {
        throw new Error(`OSRM HTTP ${resp.status}`);
      }
      const data = (await resp.json()) as {
        routes?: Array<{
          distance: number;
          duration: number;
          geometry?: { coordinates?: Array<[number, number]> };
        }>;
      };
      const route = data.routes?.[0];
      if (!route || !route.geometry?.coordinates?.length) {
        throw new Error('No OSRM route');
      }
      return {
        coordinates: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
        distanceKm: Number((route.distance / 1000).toFixed(1)),
        durationMinutes: Math.max(1, Math.round(route.duration / 60)),
        isEstimate: true,
        provider: this.name,
      };
    } catch {
      const dist = haversineKm(from, to);
      return {
        coordinates: [
          [from.latitude, from.longitude],
          [to.latitude, to.longitude],
        ],
        distanceKm: Number(dist.toFixed(1)),
        durationMinutes: Math.max(1, Math.round((dist / 50) * 60)),
        isEstimate: true,
        provider: 'straight-line-fallback',
      };
    }
  }
}
