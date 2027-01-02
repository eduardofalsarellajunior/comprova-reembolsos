import { timingSafeEqual } from "node:crypto";
import { syncContaAzulSettlements } from "@/lib/conta-azul-settlement-worker";
import { settlementId } from "@/lib/conta-azul-settlement";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization") ?? "";
  if (!secret || secret.length < 32 || !auth.startsWith("Bearer ") || auth.length > 1024) {
    return Response.json({ error: "Não autorizado." }, { status: 401, headers });
  }
  const given = Buffer.from(auth.slice(7));
  const expected = Buffer.from(secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return Response.json({ error: "Não autorizado." }, { status: 401, headers });
  }
  const url = new URL(request.url);
  const companyId = process.env.CONTA_AZUL_AUTO_SEND_COMPANY_ID;
  if (process.env.VERCEL_ENV !== "production" ||
    url.origin !== "https://comprova-reembolsos.vercel.app" || url.search ||
    process.env.CONTA_AZUL_REDIRECT_URI !== url.origin + "/api/integrations/conta-azul/callback" ||
    !settlementId(companyId)) return Response.json({ outcome: "disabled" }, { status: 503, headers });
  try {
    const result = await syncContaAzulSettlements(companyId);
    return Response.json(result, { status: result.outcome === "unavailable" || result.outcome === "not_configured" ? 503 : 200, headers });
  } catch {
    return Response.json({ outcome: "unavailable" }, { status: 503, headers });
  }
}
