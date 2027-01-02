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
