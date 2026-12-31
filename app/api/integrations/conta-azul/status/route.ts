import { contaAzulConfigured } from "@/lib/conta-azul";
import { CONTA_CONNECTIONS, context, expectedCnpj, fail, json } from "@/lib/conta-azul-server";
import { contaAzulAutoSendGate } from "@/lib/conta-azul-reimbursement";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const ctx = await context(request, new URL(request.url).searchParams.get("companyId"));
  if (ctx.error) return ctx.error;
  try {
    const configured = contaAzulConfigured();
    const hasCnpj = Boolean(await expectedCnpj(ctx.admin, ctx.companyId));
    if (!configured) return json({ configured, hasCnpj, connection: null, catalog: null, catalogAt: null });
    const { data, error } = await ctx.admin.from(CONTA_CONNECTIONS)
      .select("status,external_company_name,catalog,catalog_at").eq("company_id", ctx.companyId).maybeSingle();
    if (error) return fail("O banco ainda não está pronto para a Conta Azul.", 503);
    let automaticSince: string | null = null;
    const gate = contaAzulAutoSendGate(process.env, new URL(request.url).origin);
    if (gate?.companyId === ctx.companyId && data?.status === "connected") {
      const { data: activation } = await ctx.admin.from("conta_azul_automation_activation").select("starts_at")
        .eq("company_id", ctx.companyId).eq("enabled", true).maybeSingle();
      const cutoff = Date.parse(activation?.starts_at ?? "");
      if (Number.isFinite(cutoff) && cutoff <= Date.now()) {
        automaticSince = new Date(Math.max(cutoff, Date.parse(gate.after))).toISOString();
      }
    }
    return json({ configured, hasCnpj, automaticSince, connection: data?.status ? { status: data.status, name: data.external_company_name } : null,
      catalog: data?.status === "connected" ? data.catalog : null, catalogAt: data?.catalog_at ?? null });
  } catch { return fail("Não foi possível consultar a integração.", 503); }
}
