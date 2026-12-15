import { NextResponse } from "next/server";
import { createServerSupabase, getBearerToken } from "@/lib/server-auth";
import { geoapifyTileUrl, geoapifyRouteUrl, geoapifySearchUrl, parseGeoapifyRoute, parsePilotPoints, parseSuggestionResults } from "@/lib/geoapify-maps";

export const runtime = "nodejs";
const error = (message: string, status: number) => NextResponse.json({ error: message }, { status });
const missingKey = () => error("O Geoapify ainda não foi configurado. Use o percurso manual.", 503);

function getClient(request: Request) {
  const token = getBearerToken(request);
  return token ? createServerSupabase(token) : null;
}

async function reserve(client: NonNullable<ReturnType<typeof getClient>>, units: number) {
  const result = await client.rpc("reserve_geoapify_pilot_usage", { p_units: units });
  if (result.error?.code === "42501" || result.error?.code === "PGRST301") return error("O mapa exige login e vínculo ativo no INEPAD Reembolso.", 403);
  if (result.error) return error("O controle de uso do mapa está indisponível. Use o percurso manual.", 503);
  if (result.data !== true) return error("A cota diária do piloto foi alcançada. Use o percurso manual.", 429);
  return null;
}

async function providerRequest(url: URL, signal: AbortSignal) {
  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  }).catch(() => null);
  if (response?.status === 429) return error("O Geoapify limitou as consultas. Tente novamente depois ou use o percurso manual.", 429);
  return response;
}

export async function GET(request: Request) {
  const client = getClient(request);
  if (!client) return error("Sessão inválida.", 401);
  const apiKey = process.env.GEOAPIFY_API_KEY?.trim();
  if (!apiKey) return missingKey();
  const url = geoapifyTileUrl(new URL(request.url).searchParams, apiKey);
  if (!url) return error("Posição do mapa inválida.", 400);
  // The RPC verifies the JWT and membership before counting a tile toward the shared allowance.
  const denied = await reserve(client, 1);
  if (denied) return denied;
  const response = await providerRequest(url, request.signal);
  if (response?.status === 429) return response;
  if (!response?.ok || !response.headers.get("content-type")?.startsWith("image/png")) return error("Não foi possível carregar o mapa.", 502);
  return new Response(response.body, { headers: {
    "Content-Type": "image/png", "Cache-Control": "private, max-age=3600", Vary: "Authorization",
    "X-Content-Type-Options": "nosniff",
  } });
}

export async function POST(request: Request) {
  const client = getClient(request);
  if (!client) return error("Sessão inválida.", 401);
  const body = await request.json().catch(() => null) as { action?: unknown; query?: unknown; points?: unknown } | null;
  if (body?.action === "status") {
    const denied = await reserve(client, 0);
    if (denied) return denied;
    return NextResponse.json({ configured: Boolean(process.env.GEOAPIFY_API_KEY?.trim()) });
  }
  const query = typeof body?.query === "string" ? body.query.trim() : "";
  const points = body?.action === "route" ? parsePilotPoints(body.points) : null;
  if (body?.action === "search" ? query.length < 3 || query.length > 200 : !points) {
    return error("Informe um endereço ou selecione pontos válidos no Brasil.", 400);
  }
  const apiKey = process.env.GEOAPIFY_API_KEY?.trim();
  if (!apiKey) return missingKey();
  // One lookup = one credit. A route reserves by leg plus conservative extra headroom for distance.
  const denied = await reserve(client, points ? 68 * (points.length - 1) : 4);
  if (denied) return denied;
  const response = await providerRequest(points ? geoapifyRouteUrl(points, apiKey) : geoapifySearchUrl(query, apiKey), request.signal);
  if (response?.status === 429) return response;
  if (!response?.ok) return error("Não foi possível consultar o Geoapify. Confira os pontos ou use o percurso manual.", 502);
  const payload: unknown = await response.json().catch(() => null);
  if (!points) return NextResponse.json({ suggestions: parseSuggestionResults(payload) });
  const route = parseGeoapifyRoute(payload);
  return route ? NextResponse.json(route) : error("Não foi encontrado um percurso de carro entre os pontos selecionados.", 502);
}
