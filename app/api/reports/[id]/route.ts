import { NextResponse } from "next/server";
import { createServerSupabase, getBearerToken } from "@/lib/server-auth";
import { isReportDate, isWorkspaceId, normalizeProjectAllocations, REPORT_CURRENCY } from "@/lib/report-validation";
import { fillReportCenterDefaults } from "@/lib/report-cost-centers-server";

export const runtime = "nodejs";

async function getContext(request: Request) {
  const token = getBearerToken(request);
  const supabase = createServerSupabase(token);
  if (!token || !supabase) return { supabase: null, user: null };
  const { data, error } = await supabase.auth.getUser(token);
  return { supabase, user: error ? null : data.user };
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await getContext(request);
  if (!supabase || !user) return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });
  const { id } = await context.params;
  const { data, error } = await supabase.from("reports").select("*, report_expenses(expense_id, position), report_projects(project_id, allocation_percentage, position, conta_azul_cost_center_id, projects!report_projects_project_id_fkey(name))").eq("id", id).single();
  if (error || !data) return NextResponse.json({ error: "Relatório não encontrado." }, { status: 404 });
  return NextResponse.json({ report: data });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await getContext(request);
  if (!supabase || !user) return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });
  const { id } = await context.params;
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Dados do relatório inválidos." }, { status: 400 });
  const { data: current } = await supabase.from("reports").select("company_id,name,description,notes,period_start,period_end,status,currency,project_id,payment_method_id").eq("id", id).eq("owner_id", user.id).single();
  if (!current || !["draft", "rejected"].includes(current.status)) return NextResponse.json({ error: "O relatório não está aberto para edição." }, { status: 409 });
  if (current.currency !== REPORT_CURRENCY) return NextResponse.json({ error: "Relatórios históricos em outra moeda não são convertidos automaticamente." }, { status: 409 });
  const name = "name" in body ? body.name : current.name;
  const description = "description" in body ? body.description : current.description;
  const notes = "notes" in body ? body.notes : current.notes;
  const start = "periodStart" in body ? body.periodStart || null : current.period_start;
  const end = "periodEnd" in body ? body.periodEnd || null : current.period_end;
  const paymentMethodId = "paymentMethodId" in body ? body.paymentMethodId : current.payment_method_id;
  if (typeof name !== "string" || !name.trim() || name.trim().length > 160) return NextResponse.json({ error: "Informe o nome do relatório (até 160 caracteres)." }, { status: 400 });
  if (typeof description !== "string" || typeof notes !== "string") return NextResponse.json({ error: "Dados do relatório inválidos." }, { status: 400 });
  if (!isReportDate(start) || !isReportDate(end)) return NextResponse.json({ error: "Informe datas válidas." }, { status: 400 });
  if (!isWorkspaceId(paymentMethodId)) return NextResponse.json({ error: "Selecione a forma de pagamento." }, { status: 400 });
  if (start && end && String(start) > String(end)) return NextResponse.json({ error: "A data inicial deve ser anterior à data final." }, { status: 400 });

  let rawAllocations: unknown = body.projects;
  if (!("projects" in body)) {
    if (isWorkspaceId(body.projectId)) rawAllocations = [{ projectId: body.projectId, percentage: 100 }];
    else {
      const { data: savedAllocations, error: loadError } = await supabase.from("report_projects").select("project_id,allocation_percentage,conta_azul_cost_center_id").eq("report_id", id).order("position");
      if (loadError) return NextResponse.json({ error: "Não foi possível carregar o rateio salvo." }, { status: 503 });
      rawAllocations = savedAllocations?.length
        ? savedAllocations.map((row: { project_id: string; allocation_percentage: number | string; conta_azul_cost_center_id: string | null }) => ({
          projectId: row.project_id, percentage: row.allocation_percentage, costCenterId: row.conta_azul_cost_center_id,
        }))
        : [{ projectId: current.project_id, percentage: 100 }];
    }
  }
  const allocations = normalizeProjectAllocations(rawAllocations);
  if (!allocations) return NextResponse.json({ error: "Selecione os projetos e distribua exatamente 100%." }, { status: 400 });
  const { data: member } = await supabase.from("company_members").select("id")
    .eq("company_id", current.company_id).eq("user_id", user.id).eq("active", true).maybeSingle();
  if (!member) return NextResponse.json({ error: "O relatório não está disponível para sua empresa." }, { status: 403 });
  const routed = await fillReportCenterDefaults(current.company_id, allocations).catch(() => null);
  if (!routed) return NextResponse.json({ error: "Não foi possível consultar os centros de custo. Tente novamente." }, { status: 503 });

  const { data, error } = await supabase.rpc("save_report_draft", {
    p_report_id: id,
    p_company_id: current.company_id,
    p_name: name.trim(),
    p_description: description.trim(),
    p_period_start: start || null,
    p_period_end: end || null,
    p_notes: notes.trim(),
    p_payment_method_id: paymentMethodId,
    p_allocations: routed,
  });
  if (error?.code === "22023") return NextResponse.json({ error: error.message }, { status: 400 });
  if (error?.code === "55000") return NextResponse.json({ error: error.message }, { status: 409 });
  if (error || !data) return NextResponse.json({ error: "Não foi possível atualizar o relatório. Verifique se ele ainda está sob sua edição." }, { status: 409 });
  return NextResponse.json({ report: data });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await getContext(request);
  if (!supabase || !user) return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });
  const { id } = await context.params;
  const { data, error } = await supabase.from("reports").delete().eq("id", id).eq("owner_id", user.id).select("id");
  if (error || !data?.length) return NextResponse.json({ error: "Só relatórios abertos nunca enviados para aprovação podem ser excluídos." }, { status: 409 });
  await supabase.from("audit_events").insert({ actor_user_id: user.id, entity_type: "report", entity_id: id, action: "deleted", metadata: {} });
  return NextResponse.json({ ok: true });
}
