import ReportsWorkspace from "../reports-workspace";

export default async function ReportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReportsWorkspace reportId={id} />;
}
