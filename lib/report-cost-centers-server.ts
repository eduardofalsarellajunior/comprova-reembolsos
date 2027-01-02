import { createAdminSupabase } from "@/lib/supabase/admin";
import { isWorkspaceId, type ProjectAllocation } from "@/lib/report-validation";
import { activeProjectCostCenterDefaults, fillProjectCostCenters, type ReportCostCenterCatalog } from "@/lib/report-cost-centers";

// Call only after authenticating an active member of this company.
export async function loadReportCostCenterCatalog(companyId: string): Promise<ReportCostCenterCatalog> {
  const admin = createAdminSupabase();
  const empty = { connected: false, centers: [], defaults: [] };
  if (!admin) return empty;
  const { data: connection, error } = await admin.from("conta_azul_company_connections")
    .select("status,external_company_id,catalog").eq("company_id", companyId).maybeSingle();
  if (error) throw new Error("Centros de custo indisponíveis.");
  if (connection?.status !== "connected" || !connection.external_company_id) return empty;

  const items: unknown[] = Array.isArray(connection.catalog?.projects) ? connection.catalog.projects : [];
  const centers = items.flatMap((item) => {
    if (!item || typeof item !== "object" || !("id" in item) || !("nome" in item) ||
      !isWorkspaceId(item.id) || typeof item.nome !== "string" || !item.nome.trim() ||
      ("ativo" in item && item.ativo === false)) return [];
    return [{ id: item.id.toLowerCase(), name: item.nome.trim() }];
  }).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  if (!centers.length) return { connected: true, centers, defaults: [] };
  const { data: mapping, error: mappingError } = await admin.from("conta_azul_company_mappings").select("projects")
    .eq("company_id", companyId).eq("external_company_id", connection.external_company_id).maybeSingle();
  if (mappingError) throw new Error("Vínculos de centros de custo indisponíveis.");
  return { connected: true, centers, defaults: activeProjectCostCenterDefaults(mapping?.projects, centers) };
}

export async function fillReportCenterDefaults(companyId: string, allocations: ProjectAllocation[]) {
  if (allocations.every((item) => !!item.costCenterId)) return allocations;
  const { defaults } = await loadReportCostCenterCatalog(companyId);
  return fillProjectCostCenters(allocations, defaults);
}
