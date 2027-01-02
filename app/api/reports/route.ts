import { NextResponse } from "next/server";
import { createServerSupabase, getBearerToken } from "@/lib/server-auth";
import { isReportDate, isWorkspaceId, normalizeProjectAllocations } from "@/lib/report-validation";
import { fillReportCenterDefaults } from "@/lib/report-cost-centers-server";

export const runtime = "nodejs";

async function authenticated(request: Request) {
  const token = getBearerToken(request);
  const supabase = createServerSupabase(token);
  if (!token || !supabase) return { token, supabase: null, user: null };
  const { data, error } = await supabase.auth.getUser(token);
  return { token, supabase, user: error ? null : data.user };
}

export async function GET(request: Request) {
  const { supabase, user } = await authenticated(request);
  if (!supabase || !user) return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });
  const { data, error } = await supabase.from("reports").select("*, report_expenses(expense_id, position), projects!reports_project_id_fkey(name), report_projects(project_id, allocation_percentage, position, conta_azul_cost_center_id, projects!report_projects_project_id_fkey(name)), payment_methods!reports_payment_method_id_fkey(name)").order("updated_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Não foi possível carregar os relatórios." }, { status: 500 });
  return NextResponse.json({ reports: data || [] });
}

export async function POST(request: Request) {
  const { supabase, user } = await authenticated(request);
  if (!supabase || !user) return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });
  const body = await request.json().catch(() => null) as { name?: unknown; description?: unknown; periodStart?: string; periodEnd?: string; companyId?: string; projectId?: string; projects?: unknown; paymentMethodId?: string; notes?: unknown } | null;
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 160) return NextResponse.json({ error: "Informe o nome do relatório (até 160 caracteres)." }, { status: 400 });
  if (!isWorkspaceId(body?.companyId)) return NextResponse.json({ error: "Selecione a empresa." }, { status: 400 });
  const allocations = normalizeProjectAllocations(body.projects ?? (isWorkspaceId(body.projectId) ? [{ projectId: body.projectId, percentage: 100 }] : null));
  if (!allocations || !isWorkspaceId(body.paymentMethodId)) return NextResponse.json({ error: "Selecione os projetos, distribua exatamente 100% e informe a forma de pagamento." }, { status: 400 });
  if ((body.periodStart !== undefined && !isReportDate(body.periodStart)) || (body.periodEnd !== undefined && !isReportDate(body.periodEnd))) return NextResponse.json({ error: "Informe datas válidas." }, { status: 400 });
  if (body.periodStart && body.periodEnd && body.periodStart > body.periodEnd) return NextResponse.json({ error: "A data inicial deve ser anterior à data final." }, { status: 400 });
  const { data: member } = await supabase.from("company_members").select("id")
    .eq("company_id", body.companyId).eq("user_id", user.id).eq("active", true).maybeSingle();
  if (!member) return NextResponse.json({ error: "Empresa não encontrada." }, { status: 404 });
  const routed = await fillReportCenterDefaults(body.companyId, allocations).catch(() => null);
  if (!routed) return NextResponse.json({ error: "Não foi possível consultar os centros de custo. Tente novamente." }, { status: 503 });
  const { data, error } = await supabase.rpc("save_report_draft", {
    p_report_id: null,
    p_company_id: body.companyId,
    p_name: name,
    p_description: typeof body.description === "string" ? body.description.trim() : "",
    p_period_start: body.periodStart || null,
    p_period_end: body.periodEnd || null,
    p_notes: typeof body.notes === "string" ? body.notes.trim() : "",
    p_payment_method_id: body.paymentMethodId,
    p_allocations: routed,
  });
  if (error?.code === "22023") return NextResponse.json({ error: error.message }, { status: 400 });
  if (error || !data) return NextResponse.json({ error: "Não foi possível criar o relatório." }, { status: 500 });
  return NextResponse.json({ report: data }, { status: 201 });
}
