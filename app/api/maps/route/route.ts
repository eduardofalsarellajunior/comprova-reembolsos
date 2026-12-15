import { NextResponse } from "next/server";
import { createServerSupabase, getBearerToken } from "@/lib/server-auth";
import { parseRouteWaypoints } from "@/lib/mileage-route";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const token = getBearerToken(request);
  const supabase = createServerSupabase(token);
  if (!token || !supabase) return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });

  const points = parseRouteWaypoints(await request.json().catch(() => null));
  if (!points) return NextResponse.json({ error: "Informe uma origem, um destino e até 10 paradas válidas." }, { status: 400 });

  const key = process.env.GOOGLE_MAPS_ROUTES_API_KEY;
  if (!key) return NextResponse.json({ error: "O cálculo pelo Google Maps ainda não foi configurado pelo administrador." }, { status: 503 });
  // Auth is shared with other INEPAD products. Only active Reembolso members can call this billable service.
  const { data: memberships, error: membershipError } = await supabase.from("company_members")
    .select("id").eq("user_id", data.user.id).eq("active", true).limit(1);
  if (membershipError || !memberships?.length) {
    return NextResponse.json({ error: "O cálculo de percurso exige vínculo ativo no INEPAD Reembolso." }, { status: 403 });
  }
  const response = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline",
    },
    body: JSON.stringify({ ...points, travelMode: "DRIVE", routingPreference: "TRAFFIC_UNAWARE", languageCode: "pt-BR", units: "METRIC" }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  if (!response) return NextResponse.json({ error: "O Google Maps não respondeu. Tente novamente ou informe a distância manualmente." }, { status: 502 });
  const payload = await response.json().catch(() => null) as { routes?: { distanceMeters?: number; duration?: string; polyline?: { encodedPolyline?: string } }[] } | null;
  const route = payload?.routes?.[0];
  if (!response.ok || !route?.distanceMeters || route.distanceMeters < 5) {
    return NextResponse.json({ error: "Não foi possível calcular o percurso no Google Maps. Confira os pontos ou use o modo manual." }, { status: 502 });
  }
  return NextResponse.json({
    distanceMeters: route.distanceMeters,
    distanceKm: Math.round(route.distanceMeters / 10) / 100,
    duration: route.duration || null,
    encodedPolyline: route.polyline?.encodedPolyline || null,
  });
}
