import { controllerMemberId } from "@/lib/conta-azul-supplier";
import { createServerSupabase, getBearerToken } from "@/lib/server-auth";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { isWorkspaceId } from "@/lib/report-validation";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const token = getBearerToken(request);
  const client = token ? createServerSupabase(token) : null;
  if (!client || !token) return Response.json({ error: "Sessão inválida." }, { status: 401, headers });
  const { data: session, error: authError } = await client.auth.getUser(token);
  if (authError || !session.user) return Response.json({ error: "Sessão inválida." }, { status: 401, headers });
  const params = new URL(request.url).searchParams;
  const company = params.get("companyId");
  const report = params.get("reportId");
  if (!isWorkspaceId(company) || (report !== null && !isWorkspaceId(report))) {
    return Response.json({ error: "Não foi possível identificar a empresa ou o relatório." }, { status: 400, headers });
  }
  const admin = createAdminSupabase();
  if (!admin) return Response.json({ alerts: [] }, { headers });
  // The service-only function rechecks active company membership and strictly
  // scopes results to the report owner or the expressly configured controller.
  const { data, error } = await admin.rpc("list_conta_azul_exact_supplier_alerts", {
    p_company: company, p_viewer: session.user.id, p_controller: controllerMemberId(process.env), p_report: report,
  });
  if (error || !Array.isArray(data)) return Response.json({ error: "Avisos indisponíveis." }, { status: 503, headers });
  return Response.json({ alerts: data }, { headers });
}
