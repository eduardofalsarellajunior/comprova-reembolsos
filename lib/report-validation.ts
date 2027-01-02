export const REPORT_CURRENCY = "BRL";
export function isBrlCurrencyLabel(value: string) {
  return ["brl", "r$", "real", "reais"].includes(value.trim().toLowerCase());
}
const maxValue = 999999999.99;

export type ProjectAllocation = { projectId: string; percentage: number; costCenterId?: string };

export function formatBrlInput(value: string | number | null | undefined) {
  if (value == null || value === "") return "";
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount)) return String(value).replace(".", ",");
  return amount.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function isBrlInputDraft(value: string) {
  return /^(?:\d{0,9}|\d{1,3}(?:\.\d{3}){1,2})(?:,\d{0,2})?$/.test(value);
}

export function settleBrlInput(value: string) {
  if (!/[0-9]/.test(value) || !isBrlInputDraft(value)) return "";
  return formatBrlInput(Number(value.replaceAll(".", "").replace(",", ".")));
}

export function parsePositiveBrl(value: string | number | null | undefined) {
  if (value == null) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 && value <= maxValue && Math.abs(Math.round(value * 100) - value * 100) < 0.00001 ? value : null;
  }
  let raw = String(value).trim();
  if (raw.includes(",")) {
    if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,2}$/.test(raw)) return null;
    raw = raw.replaceAll(".", "").replace(",", ".");
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(raw)) {
    raw = raw.replaceAll(".", "");
  } else if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) return null;
  const amount = Number(raw);
  return Number.isFinite(amount) && amount > 0 && amount <= maxValue ? amount : null;
}

export function validExpenseDescription(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= 1000;
}

export function hasExpenseFields(expense: { amount?: string | number | null; description?: string | null; currency?: string | null }) {
  return expense.currency === REPORT_CURRENCY &&
    isStoredPositiveBrl(expense.amount) &&
    validExpenseDescription(expense.description);
}

function isStoredPositiveBrl(amount: string | number | null | undefined) {
  // Database numerics use a decimal point; 1.234 is not BRL 1,234.00.
  return (typeof amount !== "string" || /^\d+(?:\.\d{1,2})?$/.test(amount)) &&
    parsePositiveBrl(typeof amount === "string" ? Number(amount) : amount) !== null;
}

export type ExpenseReviewIssue = "supplier" | "date" | "amount" | "category" | "description" | "currency";

export const expenseReviewLabels: Record<ExpenseReviewIssue, string> = {
  supplier: "fornecedor",
  date: "data da despesa",
  amount: "valor positivo em reais",
  category: "tipo de despesa cadastrado",
  description: "descrição da despesa",
  currency: "moeda diferente de real (BRL)",
};

export function expenseReviewIssues(
  expense: { supplier?: string | null; date?: string | null; amount?: string | number | null; description?: string | null },
  activeCategory: boolean,
  currencyAccepted: boolean,
): ExpenseReviewIssue[] {
  const issues: ExpenseReviewIssue[] = [];
  if (!expense.supplier?.trim()) issues.push("supplier");
  if (!expense.date || !isReportDate(expense.date)) issues.push("date");
  if (!isStoredPositiveBrl(expense.amount)) issues.push("amount");
  if (!activeCategory) issues.push("category");
  if (!validExpenseDescription(expense.description)) issues.push("description");
  if (!currencyAccepted) issues.push("currency");
  return issues;
}
export function isReportDate(value: unknown): value is string | null {
  if (value === null || value === "") return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function isWorkspaceId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function formatPercentageInput(value: string | number | null | undefined) {
  if (value == null || value === "") return "";
  const amount = typeof value === "number" ? value : Number(String(value).replace(",", "."));
  if (!Number.isFinite(amount)) return String(value).replace(".", ",");
  return amount.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
}

export function parseAllocationPercentage(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const raw = String(value).trim().replace(",", ".");
  if (!/^(?:100(?:\.0{1,2})?|\d{1,2}(?:\.\d{1,2})?)$/.test(raw)) return null;
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100) return null;
  const cents = Math.round(amount * 100);
  return Math.abs(cents - amount * 100) < 0.00001 ? cents / 100 : null;
}

export function normalizeProjectAllocations(value: unknown): ProjectAllocation[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 100) return null;
  const normalized: ProjectAllocation[] = [];
  const ids = new Set<string>();
  let total = 0;
  for (const row of value) {
    if (!row || typeof row !== "object" || Array.isArray(row)) return null;
    const projectId = "projectId" in row ? row.projectId : null;
    const percentage = "percentage" in row ? parseAllocationPercentage(row.percentage) : null;
    const center = "costCenterId" in row ? row.costCenterId : null;
    if (center != null && center !== "" && !isWorkspaceId(center)) return null;
    if (!isWorkspaceId(projectId) || percentage === null || ids.has(projectId)) return null;
    ids.add(projectId);
    total += Math.round(percentage * 100);
    normalized.push({ projectId, percentage, ...(isWorkspaceId(center) ? { costCenterId: center } : {}) });
  }
  return total === 10000 ? normalized : null;
}

export function equalProjectAllocations(projectIds: string[]) {
  const unique = [...new Set(projectIds.filter(isWorkspaceId))].slice(0, 100);
  if (!unique.length) return [];
  const base = Math.floor(10000 / unique.length);
  const remainder = 10000 - base * unique.length;
  return unique.map((projectId, index) => ({
    projectId,
    percentage: formatPercentageInput((base + (index >= unique.length - remainder ? 1 : 0)) / 100),
  }));
}
