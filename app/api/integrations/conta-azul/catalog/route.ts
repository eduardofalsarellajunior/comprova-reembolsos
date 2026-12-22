import { contaAzulConfigured, contaAzulRead, ContaAzulError, hasCompleteContaAzulCatalog, inDashboardSyncWindow, validateContaAzulCompany } from "@/lib/conta-azul";
import { claimCatalog, CONTA_CONNECTIONS, context, deadline, expectedCnpj, fail, json, lockedAccessToken, readCatalog, saveWithLock } from "@/lib/conta-azul-server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const stopAt = Date.now() + 43_000;
  const body = await request.json().catch(() => null) as { companyId?: unknown } | null;
  const ctx = await context(request, body?.companyId);
  if (ctx.error) return ctx.error;
  if (!contaAzulConfigured()) return fail("A Conta Azul ainda não foi configurada no servidor.", 503);
  const { data, error } = await ctx.admin.from(CONTA_CONNECTIONS).select("status,catalog,catalog_at,retry_after")
    .eq("company_id", ctx.companyId).maybeSingle();
  if (error) return fail("Não foi possível consultar os cadastros da Conta Azul.", 503);
  if (data?.status !== "connected") return fail("Conecte a empresa na Conta Azul antes de consultar os cadastros.", 409);
  if (hasCompleteContaAzulCatalog(data.catalog) && Date.now() - Date.parse(data.catalog_at ?? "") < 24 * 60 * 60_000) {
    return json({ catalog: data.catalog, catalogAt: data.catalog_at, fromCache: true });
  }
  const cooldown = Math.ceil((Date.parse(data.retry_after ?? "") - Date.now()) / 1000);
  if (cooldown > 0) return fail("A Conta Azul pediu uma pausa. Tente novamente mais tarde.", 429, { "Retry-After": String(cooldown) });
  if (inDashboardSyncWindow()) return fail("A atualização está pausada entre 06h e 06h15 (Brasília) para não disputar a cota com o painel.", 409);
  let lock: Awaited<ReturnType<typeof claimCatalog>> = null;
  let retryAfter: number | undefined;
  try {
    lock = await claimCatalog(ctx.admin, ctx.companyId);
    if (!lock) return fail("Uma consulta da empresa está em andamento. Tente novamente em alguns instantes.", 409);
    // A concurrent request may have refreshed immediately before this request obtained the lease.
    if (hasCompleteContaAzulCatalog(lock.connection.catalog) && Date.now() - Date.parse(lock.connection.catalog_at ?? "") < 24 * 60 * 60_000) {
      return json({ catalog: lock.connection.catalog, catalogAt: lock.connection.catalog_at, fromCache: true });
    }
    const expected = await expectedCnpj(ctx.admin, ctx.companyId);
    if (!expected) return fail("Confira o CNPJ cadastrado na empresa antes de atualizar os cadastros.", 409);
    const access = await lockedAccessToken(ctx.admin, lock.connection, lock.id);
    const provider = validateContaAzulCompany(await contaAzulRead(access, "/v1/pessoas/conta-conectada"), expected);
    if (!provider || provider.id !== lock.connection.external_company_id) {
      await saveWithLock(ctx.admin, ctx.companyId, lock.id, { status: "reconnect_required", access_token_ciphertext: null,
        refresh_token_ciphertext: null, token_expires_at: null, catalog: null, catalog_at: null });
      return fail("A empresa da Conta Azul não corresponde ao cadastro do INEPAD Reembolso. Reconecte a empresa correta.", 409);
    }
    const catalog = await readCatalog(access, stopAt);
    const catalogAt = deadline(0);
    await saveWithLock(ctx.admin, ctx.companyId, lock.id, { catalog, catalog_at: catalogAt, retry_after: null });
    return json({ catalog, catalogAt, fromCache: false });
  } catch (failure) {
    if (failure instanceof ContaAzulError && failure.status === 429) {
      retryAfter = failure.retryAfter ?? 15;
      return fail("A Conta Azul pediu uma pausa. Tente novamente mais tarde.", 429, { "Retry-After": String(retryAfter) });
    }
    if (failure instanceof ContaAzulError && failure.status === 401 && lock) {
      await saveWithLock(ctx.admin, ctx.companyId, lock.id, { status: "reconnect_required", access_token_ciphertext: null,
        refresh_token_ciphertext: null, token_expires_at: null }).catch(() => {});
      return fail("A autorização expirou. Reconecte a Conta Azul.", 409);
    }
    if (failure instanceof ContaAzulError && failure.status === 409) return fail(failure.message, 409);
    return fail("Não foi possível atualizar os cadastros. Nenhuma informação foi lançada no ERP.", 503);
  } finally {
    if (lock) await saveWithLock(ctx.admin, ctx.companyId, lock.id, { lock_id: null, lock_until: null,
      ...(retryAfter != null ? { retry_after: deadline(Math.min(retryAfter, 604_800) * 1000) } : {}) }).catch(() => {});
  }
}
