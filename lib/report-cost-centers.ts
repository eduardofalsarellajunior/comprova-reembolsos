export type ReportCostCenter = { id: string; name: string };
export type ProjectCostCenterDefault = { projectId: string; costCenterId: string };
export type ReportCostCenterCatalog = { connected: boolean; centers: ReportCostCenter[]; defaults: ProjectCostCenterDefault[] };

export function activeProjectCostCenterDefaults(mapping: unknown, centers: readonly ReportCostCenter[]): ProjectCostCenterDefault[] {
  if (!mapping || typeof mapping !== "object" || Array.isArray(mapping)) return [];
  const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const active = new Set(centers.map((center) => center.id.toLowerCase()));
  return Object.entries(mapping).flatMap(([projectId, center]) =>
    validId.test(projectId) && typeof center === "string" && active.has(center.toLowerCase())
      ? [{ projectId: projectId.toLowerCase(), costCenterId: center.toLowerCase() }]
      : [],
  );
}

export function fillProjectCostCenters<T extends { projectId: string; costCenterId?: string }>(
  allocations: readonly T[],
  defaults: readonly ProjectCostCenterDefault[],
): T[] {
  const byProject = new Map(defaults.map((item) => [item.projectId, item.costCenterId]));
  return allocations.map((item) => {
    const costCenterId = byProject.get(item.projectId.toLowerCase());
    return item.costCenterId || !costCenterId ? item : { ...item, costCenterId };
  });
}
