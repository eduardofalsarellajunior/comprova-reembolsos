import { NextResponse } from "next/server";
import { createServerSupabase, getBearerToken } from "@/lib/server-auth";
import { hasExpenseFields, isWorkspaceId, REPORT_CURRENCY } from "@/lib/report-validation";

export const runtime = "nodejs";

async function getContext(request: Request) {
  const token = getBearerToken(request);
  const supabase = createServerSupabase(token);
  if (!token || !supabase) return { supabase: null, user: null };
  const { data, error } = await supabase.auth.getUser(token);
  return { supabase, user: error ? null : data.user };
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await getContext(request);
  if (!supabase || !user) return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });
  const { id: reportId } = await context.params;
  const body = await request.json().catch(() => null) as { expenseIds?: string[] } | null;
  if (!Array.isArray(body?.expenseIds) || !body.expenseIds.length || body.expenseIds.length > 200 || !body.expenseIds.every(isWorkspaceId)) return NextResponse.json({ error: "Selecione de 1 a 200 despesas válidas." }, { status: 400 });
  const expenseIds = [...new Set(body.expenseIds)];
  const { data: report, error: reportError } = await supabase.from("reports").select("id,status,currency").eq("id", reportId).eq("owner_id", user.id).maybeSingle();
  if (reportError) return NextResponse.json({ error: "Não foi possível consultar o relatório. Tente novamente." }, { status: 503 });
  if (!report || !["draft", "rejected"].includes(report.status)) return NextResponse.json({ error: "O relatório não está aberto para edição." }, { status: 409 });
  const { data: expenses, error: expenseError } = await supabase.from("expenses").select("id,user_id,amount,description,currency").in("id", expenseIds).eq("user_id", user.id);
  if (expenseError) return NextResponse.json({ error: "Não foi possível consultar as despesas selecionadas. Tente novamente." }, { status: 503 });
  if (!expenses || expenses.length !== expenseIds.length) return NextResponse.json({ error: "Uma ou mais despesas não pertencem ao usuário atual." }, { status: 403 });
  if (report.currency !== REPORT_CURRENCY || !expenses.every(hasExpenseFields)) return NextResponse.json({ error: "Preencha descrição e valor positivo em reais em todas as despesas." }, { status: 400 });
  const { data: existing, error: existingError } = await supabase.from("report_expenses").select("expense_id,report_id").in("expense_id", expenseIds);
  if (existingError || !existing) return NextResponse.json({ error: "Não foi possível verificar os vínculos das despesas. Tente novamente." }, { status: 503 });
  const existingLinks = existing as { expense_id: string; report_id: string }[];
  if (existingLinks.some((row) => row.report_id !== reportId)) return NextResponse.json({ error: "Uma ou mais despesas já estão em outro relatório. Desmarque-as antes de continuar." }, { status: 409 });
  const confirmed = new Set(existingLinks.map((row) => row.expense_id));
  const pending = expenseIds.filter((id) => !confirmed.has(id));
  if (!pending.length) return NextResponse.json({ ok: true, count: expenseIds.length });
  const { data: linked, error } = await supabase.from("report_expenses").insert(pending.map((expenseId, index) => ({ report_id: reportId, expense_id: expenseId, position: index }))).select("expense_id");
  if (error?.code === "22023") return NextResponse.json({ error: "Confira projeto autorizado, forma de pagamento, tipo de despesa, descrição e valor positivo em reais." }, { status: 400 });
  if (error?.code === "23505") return NextResponse.json({ error: "O vínculo de uma despesa mudou durante o envio. Tente novamente para confirmar o resultado." }, { status: 409 });
  if (error?.code === "42501" || error?.code === "P0001") return NextResponse.json({ error: "Confira se o relatório ainda está aberto e se as despesas selecionadas podem ser vinculadas." }, { status: 409 });
  if (error || linked?.length !== pending.length) return NextResponse.json({ error: "Não foi possível confirmar o vínculo. Confira o relatório antes de tentar novamente." }, { status: 500 });
  await supabase.from("audit_events").insert({ actor_user_id: user.id, entity_type: "report", entity_id: reportId, action: "expenses_attached", metadata: { count: pending.length } });
  return NextResponse.json({ ok: true, count: expenseIds.length });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const { supabase, user } = await getContext(request);
  if (!supabase || !user) return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });
  const { id: reportId } = await context.params;
  const body = await request.json().catch(() => null) as { expenseId?: string } | null;
  if (!body?.expenseId) return NextResponse.json({ error: "Despesa não informada." }, { status: 400 });
  const { data, error } = await supabase.from("report_expenses").delete().eq("report_id", reportId).eq("expense_id", body.expenseId).select("expense_id");
  if (error || !data?.length) return NextResponse.json({ error: "Não foi possível retirar a despesa. Confira se o relatório ainda está aberto." }, { status: 409 });
  return NextResponse.json({ ok: true });
}
