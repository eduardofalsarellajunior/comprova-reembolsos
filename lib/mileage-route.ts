export const MAX_MILEAGE_STOPS = 10;

export type MapPoint = { latitude: number; longitude: number };
export type RoutePoint = { id: number; label: string; coordinates?: MapPoint; placeId?: string };
export type RouteResult = { distanceMeters: number; distanceKm: number; encodedPolyline: string | null };

export function toGoogleWaypoint(value: unknown) {
  if (!value || typeof value !== "object") return null;
  if ("placeId" in value && typeof value.placeId === "string" && /^[A-Za-z0-9_-]{1,512}$/.test(value.placeId)) {
    return { placeId: value.placeId };
  }
  if ("latitude" in value && "longitude" in value && typeof value.latitude === "number" && typeof value.longitude === "number" &&
      Number.isFinite(value.latitude) && Number.isFinite(value.longitude) && Math.abs(value.latitude) <= 90 && Math.abs(value.longitude) <= 180) {
    return { location: { latLng: { latitude: value.latitude, longitude: value.longitude } } };
  }
  if ("address" in value && typeof value.address === "string") {
    const address = value.address.trim();
    if (address.length >= 2 && address.length <= 300) return { address };
  }
  return null;
}

export function parseRouteWaypoints(body: unknown) {
  if (!body || typeof body !== "object" || !("origin" in body) || !("destination" in body)) return null;
  const raw = "intermediates" in body ? body.intermediates : [];
  if (!Array.isArray(raw) || raw.length > MAX_MILEAGE_STOPS) return null;
  const origin = toGoogleWaypoint(body.origin);
  const destination = toGoogleWaypoint(body.destination);
  const intermediates = raw.map(toGoogleWaypoint);
  if (!origin || !destination || intermediates.some((point) => !point)) return null;
  return { origin, destination, intermediates };
}

export function routePointPayload(point: RoutePoint) {
  return point.placeId ? { placeId: point.placeId } : point.coordinates ?? { address: point.label.trim() };
}
