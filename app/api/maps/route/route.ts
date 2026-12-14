import { NextResponse } from "next/server";
import { createServerSupabase, getBearerToken } from "@/lib/server-auth";

export const runtime = "nodejs";

type Point = { address?: unknown; latitude?: unknown; longitude?: unknown };

function waypoint(value: Point | undefined) {
  if (!value) return null;
  if (typeof value.address === "string" && value.address.trim().length >= 2 && value.address.trim().length <= 300) {
    return { address: value.address.trim() };
  }
  const latitude = Number(value.latitude);
  const longitude = Number(value.longitude);
  if (Number.isFinite(latitude) && Number.isFinite(longitude) && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180) {
    return { location: { latLng: { latitude, longitude } } };
  }
  return null;
}

export async function POST(request: Request) {
  const token = getBearerToken(request);
  const supabase = createServerSupabase(token);
  if (!token || !supabase) return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });

  const body = await request.json().catch(() => null) as { origin?: Point; destination?: Point } | null;
  const origin = waypoint(body?.origin);
  const destination = waypoint(body?.destination);
  if (!origin || !destination) return NextResponse.json({ error: "Informe uma origem e um destino válidos." }, { status: 400 });

  const key = process.env.GOOGLE_MAPS_ROUTES_API_KEY;
  if (!key) return NextResponse.json({ error: "O cálculo pelo Google Maps ainda não foi configurado pelo administrador." }, { status: 503 });
  const response = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline",
    },
    body: JSON.stringify({ origin, destination, travelMode: "DRIVE", routingPreference: "TRAFFIC_UNAWARE", languageCode: "pt-BR", units: "METRIC" }),
    cache: "no-store",
  });
  const payload = await response.json().catch(() => null) as { routes?: { distanceMeters?: number; duration?: string; polyline?: { encodedPolyline?: string } }[]; error?: { message?: string } } | null;
  const route = payload?.routes?.[0];
  if (!response.ok || !route?.distanceMeters) {
    return NextResponse.json({ error: payload?.error?.message || "O Google Maps não encontrou um percurso entre os pontos informados." }, { status: 502 });
  }
  return NextResponse.json({
    distanceMeters: route.distanceMeters,
    distanceKm: Math.round(route.distanceMeters / 10) / 100,
    duration: route.duration || null,
    encodedPolyline: route.polyline?.encodedPolyline || null,
  });
}
