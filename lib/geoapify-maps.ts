export const GEOAPIFY_MAP_ENDPOINT = "/api/maps/geoapify";
export const MAX_GEOAPIFY_POINTS = 12; // origin + 10 stops + final destination
export type Coordinates = { latitude: number; longitude: number };
export type GeoapifySuggestion = { label: string; coordinates: Coordinates };
export type GeoapifyRoute = { distanceMeters: number; distanceKm: number; segments: [number, number][][] };

export function parseMapCoordinates(value: unknown): Coordinates | null {
  if (!value || typeof value !== "object" || !("latitude" in value) || !("longitude" in value)) return null;
  const { latitude, longitude } = value;
  return typeof latitude === "number" && typeof longitude === "number" && Number.isFinite(latitude) &&
    Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}

export function parsePilotPoints(value: unknown): Coordinates[] | null {
  if (!Array.isArray(value) || value.length < 2 || value.length > MAX_GEOAPIFY_POINTS) return null;
  const points = value.map(parseMapCoordinates);
  // Pilot for itineraries in Brazil; keep coordinate requests close to the area served by address search.
  if (!points.every((p): p is Coordinates => !!p && p.latitude >= -35 && p.latitude <= 6 && p.longitude >= -74 && p.longitude <= -28)) return null;
  return points;
}

export function geoapifySearchUrl(query: string, key: string) {
  const url = new URL("https://api.geoapify.com/v1/geocode/autocomplete");
  url.search = new URLSearchParams({ text: query, lang: "pt", filter: "countrycode:br", format: "json", limit: "5", apiKey: key }).toString();
  return url;
}

export function geoapifyRouteUrl(points: Coordinates[], key: string) {
  const url = new URL("https://api.geoapify.com/v1/routing");
  url.search = new URLSearchParams({ waypoints: points.map((p) => `${p.latitude},${p.longitude}`).join("|"),
    mode: "drive", units: "metric", format: "geojson", apiKey: key }).toString();
  return url;
}

export function parseSuggestionResults(payload: unknown): GeoapifySuggestion[] {
  if (!payload || typeof payload !== "object" || !("results" in payload) || !Array.isArray(payload.results)) return [];
  return payload.results.slice(0, 5).flatMap((item) => {
    if (!item || typeof item.formatted !== "string") return [];
    const label = item.formatted.trim();
    const coordinates = parseMapCoordinates({ latitude: item.lat, longitude: item.lon });
    return coordinates && label.length >= 2 && label.length <= 300 ? [{ label, coordinates }] : [];
  });
}

export function parseGeoapifyRoute(payload: unknown): GeoapifyRoute | null {
  if (!payload || typeof payload !== "object" || !("features" in payload) || !Array.isArray(payload.features)) return null;
  const feature = payload.features[0];
  const distance = feature?.properties?.distance;
  if (typeof distance !== "number" || !Number.isFinite(distance) || distance < 5 || distance > 2_147_483_647) return null;
  const geometry = feature?.geometry;
  const raw = geometry?.type === "LineString" ? [geometry.coordinates] : geometry?.type === "MultiLineString" ? geometry.coordinates : null;
  if (!Array.isArray(raw) || !raw.length) return null;
  const segments: [number, number][][] = [];
  for (const segment of raw) {
    if (!Array.isArray(segment) || segment.length < 2) return null;
    const line: [number, number][] = [];
    for (const coord of segment) {
      if (!Array.isArray(coord)) return null;
      const point = parseMapCoordinates({ longitude: coord[0], latitude: coord[1] });
      if (!point) return null;
      line.push([point.latitude, point.longitude]); // GeoJSON longitude-first → Leaflet latitude-first
    }
    segments.push(line);
  }
  const distanceMeters = Math.round(distance);
  return { distanceMeters, distanceKm: Math.round(distanceMeters / 10) / 100, segments };
}

export function geoapifyTileUrl(params: URLSearchParams, key: string) {
  const raw = ["z", "x", "y"].map((name) => params.get(name));
  if (!raw.every((value) => value !== null && /^\d{1,6}$/.test(value))) return null;
  const [z, x, y] = raw.map(Number);
  if (z < 3 || z > 18 || x >= 2 ** z || y >= 2 ** z) return null;
  const url = new URL(`https://maps.geoapify.com/v1/tile/osm-bright/${z}/${x}/${y}.png`);
  url.searchParams.set("apiKey", key);
  return url;
}
