import { hasCompleteContaAzulCatalog } from "@/lib/conta-azul";
import { contaAzulMappingRevision, emptyContaAzulMappings, parseContaAzulMappings, type ContaAzulMappings, type ContaAzulMappingsSnapshot } from "@/lib/conta-azul-mappings";
import { CONTA_CONNECTIONS, context, fail, json, type Admin } from "@/lib/conta-azul-server";

export const runtime = "nodejs";

const mappingTable = "conta_azul_company_mappings";
const maxBody = 256 * 1024;
type Connection = { external_company_id: string | null; catalog_at: string | null; catalog: unknown } | null;
type NamedRow = { id: string; name: string };
type MemberRow = { id: string; user_id: string };
type ProfileRow = { member_id: string; full_name: string | null };

async function connectedCompany(admin: Admin, companyId: string): Promise<Connection> {
  const { data, error } = await admin.from(CONTA_CONNECTIONS).select("external_company_id,catalog_at,catalog")
    .eq("company_id", companyId).eq("status", "connected").maybeSingle();
  if (error) throw new Error("Conexão indisponível.");
  return data;
}

function mappingCatalog(companyId: string, connection: Connection) {
  if (!connection?.external_company_id || !connection.catalog_at || !hasCompleteContaAzulCatalog(connection.catalog)) return null;
  const connectionRevision = contaAzulMappingRevision(companyId, connection.external_company_id, connection.catalog_at);
  return { connectionRevision, catalog: connection.catalog };
}

async function readMappings(admin: Admin, companyId: string, connection: Connection): Promise<ContaAzulMappings> {
  if (!connection?.external_company_id) return emptyContaAzulMappings();
  const { data, error } = await admin.from(mappingTable).select("financial_account_id,expense_categories,projects,suppliers")
    .eq("company_id", companyId).eq("external_company_id", connection.external_company_id).maybeSingle();
  if (error) throw new Error("Vínculos indisponíveis.");
  if (!data) return emptyContaAzulMappings();
  const parsed = parseContaAzulMappings({
    financialAccountId: data.financial_account_id, expenseCategories: data.expense_categories,
    projects: data.projects, suppliers: data.suppliers,
  });
  if (!parsed) throw new Error("Vínculos inválidos.");
  return parsed;
}

async function readSources(admin: Admin, companyId: string): Promise<ContaAzulMappingsSnapshot["sources"]> {
  const [categories, projects, members, profiles] = await Promise.all([
    admin.from("expense_categories").select("id,name").eq("company_id", companyId).eq("active", true).order("name"),
    admin.from("projects").select("id,name").eq("company_id", companyId).eq("active", true).order("name"),
    admin.from("company_members").select("id,user_id").eq("company_id", companyId).eq("active", true).not("user_id", "is", null).order("id"),
    admin.from("company_member_profiles").select("member_id,full_name").eq("company_id", companyId).order("member_id"),
  ]);
  if (categories.error || projects.error || members.error || profiles.error) throw new Error("Cadastros internos indisponíveis.");
  const names = new Map((profiles.data as ProfileRow[] | null ?? []).map((row) => [row.member_id, row.full_name?.trim()]));
  const named = (rows: NamedRow[] | null) => (rows ?? []).map((row) => ({ id: row.id, nome: row.name }));
  return {
    expenseCategories: named(categories.data),
    projects: named(projects.data),
    members: (members.data as MemberRow[] | null ?? [])
      .map((row) => ({ id: row.user_id, nome: names.get(row.id) || `Colaborador sem nome (${row.id.slice(-8)})` }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
  };
}

export async function GET(request: Request) {
  const ctx = await context(request, new URL(request.url).searchParams.get("companyId"));
  if (ctx.error) return ctx.error;
  try {
    const [connection, sources] = await Promise.all([
      connectedCompany(ctx.admin, ctx.companyId), readSources(ctx.admin, ctx.companyId),
    ]);
    const current = mappingCatalog(ctx.companyId, connection);
    if (!current) return fail("Conecte a empresa e consulte os cadastros antes de carregar os vínculos.", 409);
    const mappings = await readMappings(ctx.admin, ctx.companyId, connection);
    return json({ ...mappings, sources, ...current });
  } catch { return fail("Não foi possível consultar os vínculos da empresa.", 503); }
}

export async function PUT(request: Request) {
  if (Number(request.headers.get("content-length")) > maxBody) return fail("Envio de vínculos muito grande.", 413);
  let body: { companyId?: unknown; connectionRevision?: unknown } | null;
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > maxBody) return fail("Envio de vínculos muito grande.", 413);
    body = JSON.parse(text);
  } catch { return fail("Formato de vínculos inválido.", 400); }

  const ctx = await context(request, body?.companyId);
  if (ctx.error) return ctx.error;
  const mappings = parseContaAzulMappings(body);
  if (!mappings) return fail("Formato de vínculos inválido.", 400);
  try {
    const [connection, sources] = await Promise.all([connectedCompany(ctx.admin, ctx.companyId), readSources(ctx.admin, ctx.companyId)]);
    const current = mappingCatalog(ctx.companyId, connection);
    if (!current || !connection?.external_company_id || !connection.catalog_at ||
      body?.connectionRevision !== current.connectionRevision) {
      return fail("A conexão ou o catálogo mudou. Consulte os cadastros novamente antes de salvar.", 409);
    }
    const { error } = await ctx.admin.rpc("save_conta_azul_mappings", {
      p_company_id: ctx.companyId, p_actor_id: ctx.userId,
      p_external_company_id: connection.external_company_id, p_catalog_at: connection.catalog_at,
      p_financial_account_id: mappings.financialAccountId, p_expense_categories: mappings.expenseCategories,
      p_projects: mappings.projects, p_suppliers: mappings.suppliers,
    });
    if (error?.code === "42501") return fail("Somente administradores podem editar vínculos.", 403);
    if (error?.code === "55000") return fail("A conexão ou o catálogo mudou. Consulte os cadastros e tente novamente.", 409);
    if (error?.code === "22023") return fail("Um vínculo contém um cadastro indisponível. Revise os vínculos e tente novamente.", 422);
    if (error) throw new Error("Gravação indisponível.");
    return json({ ...mappings, sources, ...current });
  } catch { return fail("Não foi possível salvar os vínculos da empresa.", 503); }
}
