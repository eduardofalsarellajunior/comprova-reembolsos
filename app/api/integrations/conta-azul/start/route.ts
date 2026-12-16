import { randomBytes } from "node:crypto";
import { buildContaAzulAuthorizationUrl, contaAzulConfigured, contaAzulRedirectUri } from "@/lib/conta-azul";
import { CONTA_CONNECTIONS, STATE_COOKIE, context, deadline, expectedCnpj, fail, hashState, json } from "@/lib/conta-azul-server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { companyId?: unknown } | null;
  const ctx = await context(request, body?.companyId);
  if (ctx.error) return ctx.error;
  if (!contaAzulConfigured()) return fail("A Conta Azul ainda não foi configurada no servidor.", 503);
  if (new URL(request.url).origin !== contaAzulRedirectUri().origin) return fail("Faça a conexão no endereço cadastrado para este ambiente.", 409);
  try {
    if (!await expectedCnpj(ctx.admin, ctx.companyId)) return fail("Preencha o CNPJ da empresa em Configurações antes de conectar.", 409);
    const { error } = await ctx.admin.from(CONTA_CONNECTIONS).upsert({ company_id: ctx.companyId }, { onConflict: "company_id", ignoreDuplicates: true });
    if (error) return fail("Não foi possível iniciar a autorização.", 503);
    const state = randomBytes(32).toString("base64url");
    const pending = await ctx.admin.from(CONTA_CONNECTIONS).update({
      oauth_state_hash: hashState(state), oauth_actor_id: ctx.userId, oauth_expires_at: deadline(15 * 60_000),
    }).eq("company_id", ctx.companyId).neq("status", "connected")
      .or(`lock_until.is.null,lock_until.lt.${deadline(0)}`)
      .select("company_id").maybeSingle();
    if (pending.error) return fail("Não foi possível iniciar a autorização.", 503);
    if (!pending.data) return fail("A empresa já está conectada ou possui uma operação em andamento.", 409);
    const response = json({ authorizationUrl: buildContaAzulAuthorizationUrl(state) });
    response.cookies.set(STATE_COOKIE, state, { httpOnly: true, secure: true, sameSite: "lax",
      maxAge: 900, path: "/api/integrations/conta-azul" });
    return response;
  } catch { return fail("Não foi possível iniciar a autorização.", 503); }
}
