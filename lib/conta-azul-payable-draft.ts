// Pure planner only. Nothing in this module sends or schedules a financial write.
export type DraftExpense = {
  id: string; date: string; categoryId: string; cents: number; reimbursable: boolean;
  expenseType?: string;
};
export type DraftProject = { costCenterId: string; basisPoints: number };
export type PayableDraftInput = {
  reportId: string; reportCode: string; reportName: string; departmentName?: string; appOrigin: string;
  reimbursedSupplierId: string; financialAccountId: string; approvedAt: string;
  paymentMethod?: "PIX_PAGAMENTO_INSTANTANEO" | "TRANSFERENCIA_BANCARIA" | "DINHEIRO";
  approved: boolean; expenses: DraftExpense[]; projects: DraftProject[];
};
const maxCents = 99_999_999_999;
const id = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const centsValid = (value: number) => Number.isSafeInteger(value) && value > 0 && value <= maxCents;
const brl = (cents: number) => cents / 100;
const paymentMethods = new Set(["PIX_PAGAMENTO_INSTANTANEO", "TRANSFERENCIA_BANCARIA", "DINHEIRO"]);

const validDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
};

const approvalClock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
});
const label = (value: string | undefined, limit: number) => (value ?? "").replace(/\s+/g, " ").trim().slice(0, limit);

export function contaAzulApprovalDates(approvedAt: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(approvedAt) ||
    !validDate(approvedAt.slice(0, 10))) throw new Error("Aprovação final sem data e fuso válidos.");
  const instant = new Date(approvedAt);
  if (!Number.isFinite(instant.getTime())) throw new Error("Aprovação final sem data e fuso válidos.");
  const competence = approvalClock.format(instant);
  // Date arithmetic is on the Brasilia calendar day, never the UTC clock time or the worker's date.
  const due = new Date(`${competence}T00:00:00Z`);
  due.setUTCDate(due.getUTCDate() + 7);
  return { competence, dueDate: due.toISOString().slice(0, 10) };
}

export function allocateContaAzulCents(cents: number, projects: DraftProject[]) {
  if (!centsValid(cents) || projects.length < 1 || projects.length > 100 ||
    new Set(projects.map((project) => project.costCenterId)).size !== projects.length ||
    projects.some((project) => !id.test(project.costCenterId) || !Number.isInteger(project.basisPoints) || project.basisPoints <= 0) ||
    projects.reduce((total, project) => total + project.basisPoints, 0) !== 10_000) {
    throw new Error("Rateio indisponível: informe centros de custo válidos e percentuais que fechem em 100%.");
  }
  const allocations = projects.map((project, index) => {
    const share = cents * project.basisPoints;
    return { index, id: project.costCenterId, cents: Math.floor(share / 10_000), remainder: share % 10_000 };
  });
  let missing = cents - allocations.reduce((sum, item) => sum + item.cents, 0);
  const byRemainder = [...allocations].sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const item of byRemainder) {
    if (!missing) break;
    item.cents += 1; missing -= 1;
  }
  return allocations.filter((item) => item.cents > 0).map((item) => ({ id_centro_custo: item.id, valor: brl(item.cents) }));
}

export function prepareContaAzulPayableDraft(input: PayableDraftInput) {
  if (!input.approved || !id.test(input.reportId) || !id.test(input.reimbursedSupplierId) ||
    !id.test(input.financialAccountId) ||
    (input.paymentMethod !== undefined && !paymentMethods.has(input.paymentMethod))) {
    throw new Error("Prévia exige relatório aprovado, colaborador e conta financeira válidos.");
  }
  const { competence, dueDate } = contaAzulApprovalDates(input.approvedAt);
  const link = new URL(input.appOrigin);
  if (link.protocol !== "https:" || link.pathname !== "/" || link.username || link.password || link.search || link.hash) {
    throw new Error("Informe somente a origem HTTPS oficial do INEPAD Reembolso.");
  }
  const reportLink = new URL(`/relatorios/${input.reportId}`, link).href;
  const reportCode = input.reportCode.trim();
  if (!/^[\w-]{1,60}$/.test(reportCode)) throw new Error("Código do relatório inválido.");
  const name = label(input.reportName, 70);
  if (!name) throw new Error("Informe o nome do relatório.");
  const categories = new Map<string, number>();
  const types = new Set<string>();
  const seen = new Set<string>();
  for (const expense of input.expenses) {
    if (!expense.reimbursable) continue;
    if (!id.test(expense.id) || seen.has(expense.id.toLowerCase()) || !id.test(expense.categoryId) || !validDate(expense.date) ||
      !centsValid(expense.cents)) throw new Error("Despesa reembolsável com duplicidade, dados ou datas inválidas.");
    seen.add(expense.id.toLowerCase());
    const type = label(expense.expenseType, 50);
    if (type) types.add(type);
    const category = expense.categoryId.toLowerCase();
    categories.set(category, (categories.get(category) ?? 0) + expense.cents);
  }
  if (!categories.size) throw new Error("O relatório não tem despesas reembolsáveis.");
  const total = [...categories.values()].reduce((sum, amount) => sum + amount, 0);
  if (!centsValid(total)) throw new Error("Valor do título fora do limite permitido.");
  const typeText = label([...types].sort().join(", "), 38) || "Despesas";
  const department = label(input.departmentName, 30);
  return {
    descricao: [reportCode, name, typeText, department, "Reembolsável", "INEPAD Reembolso"].filter(Boolean).join(" / "),
    data_competencia: competence,
    valor: brl(total),
    conta_financeira: input.financialAccountId,
    id_fornecedor: input.reimbursedSupplierId,
    observacao: `Relatório e comprovantes (acesso autenticado): ${reportLink}`,
    referencia_externa: `INEPAD-${input.reportId.toLowerCase()}`,
    rateio: [...categories.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([category, cents]) => ({
      id_categoria: category, valor: brl(cents), rateio_centro_custo: allocateContaAzulCents(cents, input.projects),
    })),
    // Creating this single installment never pays it: no baixa or payment command is included.
    condicao_pagamento: { parcelas: [{
      descricao: `Reembolso ${reportCode}`, data_vencimento: dueDate,
      conta_financeira: input.financialAccountId, detalhe_valor: { valor_bruto: brl(total) },
      ...(input.paymentMethod ? { metodo_pagamento: input.paymentMethod } : {}),
    }] },
  };
}
