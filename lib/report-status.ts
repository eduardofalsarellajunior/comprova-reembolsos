export const reportStatusLabels = {
  draft: "Em aberto",
  submitted: "Pendente de Aprovação",
  approved: "Aprovado",
  paid: "Pago",
} as const;

export function visibleReportStatus(status: string): keyof typeof reportStatusLabels | null {
  if (status === "draft" || status === "rejected") return "draft";
  if (status === "submitted" || status === "in_review") return "submitted";
  if (status === "approved" || status === "paid") return status;
  return null;
}

export function reportStatusLabel(status: string) {
  const key = visibleReportStatus(status);
  return key ? reportStatusLabels[key] : null;
}

/** Keep the original order within each group (the report feeds are newest first). */
export function openReportsFirst<T extends { status: string }>(reports: readonly T[]): T[] {
  const open: T[] = [];
  const remaining: T[] = [];
  for (const report of reports) {
    (visibleReportStatus(report.status) === "draft" ? open : remaining).push(report);
  }
  return [...open, ...remaining];
}
