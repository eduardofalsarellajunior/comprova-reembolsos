import { createHash, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { NextResponse } from "next/server";
import { catalogPage, cnpjFormat, contaAzulRead, ContaAzulError, normalizeCnpj, refreshContaAzulToken, type Catalog } from "@/lib/conta-azul";
import { createServerSupabase, getBearerToken } from "@/lib/server-auth";
import { decryptSecret, encryptSecret } from "@/lib/secret-crypto";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const CONTA_CONNECTIONS = "conta_azul_company_connections";
export const STATE_COOKIE = "comprova_conta_azul_oauth";
export const hashState = (value: string) => createHash("sha256").update(value).digest("hex");
const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const windowMs = 90_000;
export type Admin = NonNullable<ReturnType<typeof createAdminSupabase>>;
export type ContaConnection = {
  company_id: string; status: "disconnected" | "connected" | "reconnect_required";
  external_company_id: string | null; external_company_name: string | null;
  access_token_ciphertext: string | null; refresh_token_ciphertext: string | null; token_expires_at: string | null;
  refresh_uncertain: boolean; catalog: Catalog | null; catalog_at: string | null; retry_after: string | null;
};
const lockColumns = "company_id,status,external_company_id,external_company_name,access_token_ciphertext,refresh_token_ciphertext,token_expires_at,refresh_uncertain,catalog,catalog_at,retry_after";
const noStore = { "Cache-Control": "no-store" };
export const json = (data: unknown, status = 200, extra?: Record<string, string>) => NextResponse.json(data, { status, headers: { ...noStore, ...extra } });
export const fail = (message: string, status: number, extra?: Record<string, string>) => json({ error: message }, status, extra);
export const deadline = (delta: number) => new Date(Date.now() + delta).toISOString();

export async function isActiveAdmin(admin: Admin, companyId: string, userId: string) {
  const { data, error } = await admin.from("company_members").select("user_id").eq("company_id", companyId)
    .eq("user_id", userId).eq("role", "admin").eq("active", true).maybeSingle();
  if (error) throw new Error("Acesso empresarial não pôde ser confirmado.");
  return Boolean(data);
}

export async function context(request: Request, companyId: unknown) {
  const token = getBearerToken(request);
  const client = token ? createServerSupabase(token) : null;
  if (!client) return { error: fail("Sessão inválida.", 401) } as const;
  if (typeof companyId !== "string" || !uuid.test(companyId)) return { error: fail("Empresa inválida.", 400) } as const;
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return { error: fail("Sessão inválida.", 401) } as const;
  const allowed = await client.rpc("is_company_admin", { p_company_id: companyId });
  if (allowed.error) return { error: fail("Não foi possível conferir o acesso da empresa.", 503) } as const;
  if (allowed.data !== true) return { error: fail("Somente administradores podem gerenciar a Conta Azul.", 403) } as const;
  const admin = createAdminSupabase();
  if (!admin) return { error: fail("A Conta Azul ainda não foi configurada no servidor.", 503) } as const;
  return { admin, companyId, userId: data.user.id } as const;
}

export async function expectedCnpj(admin: Admin, companyId: string) {
  const { data, error } = await admin.from("companies").select("tax_id").eq("id", companyId).maybeSingle();
  if (error) throw new Error("Cadastro da empresa indisponível.");
  const cnpj = normalizeCnpj(data?.tax_id);
  return cnpjFormat(cnpj) ? cnpj : null;
}

export async function claimCatalog(admin: Admin, companyId: string) {
  const id = randomUUID();
  const { data, error } = await admin.from(CONTA_CONNECTIONS).update({ lock_id: id, lock_until: deadline(windowMs) })
    .eq("company_id", companyId).eq("status", "connected")
    .or(`lock_until.is.null,lock_until.lt.${deadline(0)}`)
    .or(`retry_after.is.null,retry_after.lte.${deadline(0)}`)
    .select(lockColumns).maybeSingle();
  if (error) throw new Error("Não foi possível reservar a consulta.");
  return data ? { id, connection: data as ContaConnection } : null;
}

export async function saveWithLock(admin: Admin, companyId: string, lockId: string, changes: Record<string, unknown>) {
  const { data, error } = await admin.from(CONTA_CONNECTIONS).update(changes)
    .eq("company_id", companyId).eq("lock_id", lockId).select("company_id").maybeSingle();
  if (error || !data) throw new Error("A atualização da integração não foi confirmada.");
}

export async function lockedAccessToken(admin: Admin, row: ContaConnection, lockId: string) {
  const save = (changes: Record<string, unknown>) => saveWithLock(admin, row.company_id, lockId, changes);
  const reconnect = async () => {
    await save({ status: "reconnect_required", access_token_ciphertext: null, refresh_token_ciphertext: null,
      token_expires_at: null, refresh_uncertain: false });
    throw new ContaAzulError("Reconecte a Conta Azul para continuar.", 409);
  };
  if (row.refresh_uncertain) return reconnect();
  if (row.access_token_ciphertext && Date.parse(row.token_expires_at ?? "") - Date.now() > 6 * 60_000) {
    try { return decryptSecret(row.access_token_ciphertext); } catch { return reconnect(); }
  }
  if (!row.refresh_token_ciphertext) return reconnect();
  let secret: string;
  try { secret = decryptSecret(row.refresh_token_ciphertext); } catch { return reconnect(); }
  // If the call or persistence is interrupted, do not replay a potentially rotated token.
  await save({ refresh_uncertain: true });
  try {
    const next = await refreshContaAzulToken(secret);
    await save({ access_token_ciphertext: encryptSecret(next.access_token), refresh_token_ciphertext: encryptSecret(next.refresh_token),
      token_expires_at: deadline(next.expires_in * 1000), refresh_uncertain: false });
    return next.access_token;
  } catch (error) {
    if (error instanceof ContaAzulError && error.status === 429) {
      await save({ refresh_uncertain: false });
      throw error;
    }
    return reconnect();
  }
}

export async function readCatalog(access: string, stopAt: number): Promise<Catalog> {
  const result: Catalog = { categories: [], projects: [], financialAccounts: [], suppliers: [] };
  const endpoints = { categories: "/v1/financeiro/categorias", projects: "/v1/financeiro/centros-de-custo",
    financialAccounts: "/v1/financeiro/contas-financeiras", suppliers: "/v1/pessoas" } as const;
  for (const key of Object.keys(endpoints) as Array<keyof Catalog>) {
    const items = new Map<string, Catalog[keyof Catalog][number]>();
    let complete = false;
    const size = 100;
    for (let page = 1; page <= 20 && !complete; page++) {
      if (Date.now() + 9000 > stopAt) throw new ContaAzulError("A atualização parou antes do limite de execução.", 503);
      const params = new URLSearchParams({ pagina: String(page), tamanho_pagina: String(size) });
      if (key === "categories") params.set("tipo", "DESPESA");
      if (key === "projects") params.set("filtro_rapido", "ATIVO");
      if (key === "financialAccounts") {
        params.set("apenas_ativo", "true");
        params.set("mostrar_caixinha", "true");
      }
      if (key === "suppliers") params.set("tipo_perfil", "Fornecedor");
      // No parallel calls and at most four starts/s while the company lease is held.
      await delay(260);
      let payload: unknown;
      try { payload = await contaAzulRead(access, endpoints[key], params); }
      catch (error) {
        if (!(error instanceof ContaAzulError) || error.status < 500 || Date.now() + 10_000 > stopAt) throw error;
        await delay(1000);
        payload = await contaAzulRead(access, endpoints[key], params);
      }
      const segment = catalogPage(payload, key);
      for (const item of segment.items) items.set(item.id, item);
      complete = segment.total === null ? segment.readCount < size : page * size >= segment.total;
      if (!complete && segment.readCount === 0) throw new ContaAzulError("A Conta Azul devolveu uma paginação incompleta.", 502);
    }
    if (!complete) throw new ContaAzulError("A lista da Conta Azul excedeu o limite deste piloto.", 503);
    result[key] = Array.from(items.values());
  }
  return result;
}
