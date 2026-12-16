import { randomUUID, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { contaAzulConfigured, contaAzulRead, contaAzulRedirectUri, exchangeContaAzulCode, validateContaAzulCompany } from "@/lib/conta-azul";
import { CONTA_CONNECTIONS, STATE_COOKIE, deadline, expectedCnpj, hashState, isActiveAdmin, saveWithLock } from "@/lib/conta-azul-server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { encryptSecret } from "@/lib/secret-crypto";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const result = (code: string) => {
    const url = request.nextUrl.clone();
    url.pathname = "/configuracoes";
    url.search = new URLSearchParams({ secao: "integracoes", conta_azul: code }).toString();
    const response = NextResponse.redirect(url, { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
    response.cookies.set(STATE_COOKIE, "", { path: "/api/integrations/conta-azul", secure: true, httpOnly: true, maxAge: 0 });
    return response;
  };
  if (!contaAzulConfigured() || request.nextUrl.origin !== contaAzulRedirectUri().origin) return result("indisponivel");
  const state = request.nextUrl.searchParams.get("state") ?? "";
  const cookie = request.cookies.get(STATE_COOKIE)?.value ?? "";
  if (!/^[\w-]{43}$/.test(state) || !/^[\w-]{43}$/.test(cookie) || !timingSafeEqual(Buffer.from(state), Buffer.from(cookie))) {
    return result("sessao-expirada");
  }
  const admin = createAdminSupabase();
  if (!admin) return result("indisponivel");
  const lock = randomUUID();
  const { data: found, error } = await admin.from(CONTA_CONNECTIONS)
    .select("company_id,oauth_actor_id").eq("oauth_state_hash", hashState(state)).gt("oauth_expires_at", deadline(0)).maybeSingle();
  if (error || !found?.oauth_actor_id) return result("sessao-expirada");
  const claim = await admin.from(CONTA_CONNECTIONS).update({ oauth_state_hash: null, oauth_actor_id: null, oauth_expires_at: null,
    lock_id: lock, lock_until: deadline(90_000) }).eq("company_id", found.company_id).eq("oauth_state_hash", hashState(state))
    .gt("oauth_expires_at", deadline(0)).neq("status", "connected").or(`lock_until.is.null,lock_until.lt.${deadline(0)}`)
    .select("company_id").maybeSingle();
  if (claim.error || !claim.data) return result("sessao-expirada");
  try {
    const code = request.nextUrl.searchParams.get("code");
    if (!code || code.length > 4096 || !await isActiveAdmin(admin, found.company_id, found.oauth_actor_id)) return result("nao-autorizado");
    const expected = await expectedCnpj(admin, found.company_id);
    if (!expected) return result("empresa-divergente");
    const tokens = await exchangeContaAzulCode(code);
    const provider = validateContaAzulCompany(await contaAzulRead(tokens.access_token, "/v1/pessoas/conta-conectada"), expected);
    if (!provider) return result("empresa-divergente");
    await saveWithLock(admin, found.company_id, lock, {
      status: "connected", external_company_id: provider.id, external_company_name: provider.label,
      access_token_ciphertext: encryptSecret(tokens.access_token), refresh_token_ciphertext: encryptSecret(tokens.refresh_token),
      token_expires_at: deadline(tokens.expires_in * 1000), refresh_uncertain: false,
      retry_after: null, catalog: null, catalog_at: null,
    });
    return result("conectado");
  } catch { return result("indisponivel"); }
  finally { await saveWithLock(admin, found.company_id, lock, { lock_id: null, lock_until: null }).catch(() => {}); }
}
