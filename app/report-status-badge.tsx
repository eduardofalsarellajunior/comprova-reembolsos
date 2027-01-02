import { reportStatusLabels, visibleReportStatus } from "@/lib/report-status";

export default function ReportStatusBadge({ status }: { status: string }) {
  const key = visibleReportStatus(status);
  return key ? <span className={`statusBadge status-${key}`}>{reportStatusLabels[key]}</span> : null;
}
