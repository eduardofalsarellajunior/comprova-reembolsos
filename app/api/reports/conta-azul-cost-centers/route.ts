import { NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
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
  const admin = createAdminSupabase();
  if (!admin) return response({ connected: false, centers: [] });
  const { data, error } = await admin.from("conta_azul_company_connections").select("status,catalog")
    .eq("company_id", company).maybeSingle();
  if (error) return response({ error: "Centros de custo indisponíveis." }, 503);
  const connected = data?.status === "connected";
  // No supplier, other catalog buckets or authentication data are returned.
  const items: unknown[] = connected && Array.isArray(data.catalog?.projects) ? data.catalog.projects : [];
  const centers = items.flatMap((row) => {
    if (!row || typeof row !== "object" || !("id" in row) || !("nome" in row) ||
        !isWorkspaceId(row.id) || typeof row.nome !== "string" || !row.nome.trim()) return [];
    return [{ id: row.id, name: row.nome.trim() }];
  }).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  return response({ connected, centers });
}
