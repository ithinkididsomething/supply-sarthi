export interface GeocodingResult {
  latitude: number;
  longitude: number;
  displayName: string;
}

export interface GeocodingProvider {
  readonly name: string;
  geocode(query: string): Promise<GeocodingResult | null>;
}

export class NominatimGeocodingProvider implements GeocodingProvider {
  readonly name = 'nominatim';
  private lastRequestAt = 0;

  async geocode(query: string): Promise<GeocodingResult | null> {
    const trimmed = query.trim();
    if (!trimmed) {
      return null;
    }

    // Respect Nominatim usage policy: max 1 request/sec, no autocomplete
    const now = Date.now();
    const waitMs = Math.max(0, 1000 - (now - this.lastRequestAt));
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    this.lastRequestAt = Date.now();

    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(trimmed)}`;
    const resp = await fetch(url, {
      headers: {
        Accept: 'application/json',
      },
    });
    if (!resp.ok) {
      throw new Error(`Geocoding failed with HTTP ${resp.status}`);
    }
    const items = (await resp.json()) as Array<{
      lat: string;
      lon: string;
      display_name: string;
    }>;
    const first = items[0];
    if (!first) {
      return null;
    }
    return {
      latitude: Number(first.lat),
      longitude: Number(first.lon),
      displayName: first.display_name,
    };
  }
}
