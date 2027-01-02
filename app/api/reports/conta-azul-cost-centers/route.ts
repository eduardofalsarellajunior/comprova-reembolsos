import { NextResponse } from "next/server";
import { loadReportCostCenterCatalog } from "@/lib/report-cost-centers-server";
import { createServerSupabase, getBearerToken } from "@/lib/server-auth";
import { isWorkspaceId } from "@/lib/report-validation";

export const runtime = "nodejs";
const response = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(request: Request) {
  const company = new URL(request.url).searchParams.get("companyId");
  if (!isWorkspaceId(company)) return response({ error: "Empresa inválida." }, 400);
  const token = getBearerToken(request);
  const client = createServerSupabase(token);
  if (!token || !client) return response({ error: "Sessão inválida." }, 401);
  const { data: auth, error: authError } = await client.auth.getUser(token);
  if (authError || !auth.user) return response({ error: "Sessão inválida." }, 401);
  const { data: member, error: accessError } = await client.from("company_members").select("id")
    .eq("company_id", company).eq("user_id", auth.user.id).eq("active", true).maybeSingle();
  if (accessError || !member) return response({ error: "Empresa não disponível para este usuário." }, 403);
  try {
    return response(await loadReportCostCenterCatalog(company));
  } catch {
    return response({ error: "Centros de custo indisponíveis." }, 503);
  }
}
