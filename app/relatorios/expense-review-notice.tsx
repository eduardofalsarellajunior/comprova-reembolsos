import { expenseReviewLabels, type ExpenseReviewIssue } from "@/lib/report-validation";

export default function ExpenseReviewNotice({ issues }: { issues: readonly ExpenseReviewIssue[] }) {
  if (!issues.length) return null;
  return <div className="expenseReviewNotice">
    <span className="expenseReviewMark" aria-hidden="true">?</span>
    <div><strong>Conferência obrigatória</strong><small>Confira: {issues.map((issue) => expenseReviewLabels[issue]).join(", ")}.</small></div>
  </div>;
}
