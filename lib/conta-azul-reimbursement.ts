import type { Catalog } from "./conta-azul";
import { allocateContaAzulCents, contaAzulApprovalDates } from "./conta-azul-payable-draft";

export type ReimbursementWork = {
  report_id: string; approval_id: string; approved_at: string; due_date: string; report_code: string;
  report_name: string; requester_id: string; amount_cents: number; external_reference: string;
  projects: { id: string; name: string; basisPoints: number; costCenterId: string | null }[]; reserved_competence: string | null;
};
export type ReimbursementMappings = {
  financial_account_id: string | null;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const date = /^\d{4}-\d{2}-\d{2}$/;
const clock = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" });
const label = (s: string) => s.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, " ").trim();
const piece = (s: string) => s.replace(/[\/\s]+/g, " ").trim();
export const monthOfSend = (instant: Date) => {
  const parts = clock.formatToParts(instant);
  return parts.find(x => x.type === "year")!.value + "-" + parts.find(x => x.type === "month")!.value + "-01";
};

export function contaAzulAutoSendGate(env: NodeJS.ProcessEnv, origin: string, now = Date.now()) {
  const after = env.CONTA_AZUL_AUTO_SEND_AFTER ?? "";
  const companyId = env.CONTA_AZUL_AUTO_SEND_COMPANY_ID ?? "";
  if (env.CONTA_AZUL_AUTO_SEND_ENABLED !== "true" || env.VERCEL_ENV !== "production" ||
      origin !== "https://comprova-reembolsos.vercel.app" ||
      env.CONTA_AZUL_REDIRECT_URI !== origin + "/api/integrations/conta-azul/callback" ||
      !uuid.test(companyId) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(after) ||
      !Number.isFinite(Date.parse(after)) || Date.parse(after) > now) return null;
  return { companyId, after };
}

export function contaAzulFinalApprovalTarget(
  decision: { status?: string; report_id?: string } | null, env: NodeJS.ProcessEnv, origin: string,
) {
  if (decision?.status !== "approved" || !decision.report_id || !uuid.test(decision.report_id)) return null;
  const gate = contaAzulAutoSendGate(env, origin);
  return gate ? { ...gate, reportId: decision.report_id } : null;
}

export function planContaAzulReimbursement(work: ReimbursementWork, catalog: Catalog, map: ReimbursementMappings, supplier: string, now: Date) {
  const select = (rows: Catalog["categories"], name: string) => {
    const matches = rows.filter(x => label(x.nome) === name);
    return matches.length === 1 && uuid.test(matches[0].id) ? matches[0].id : null;
  };
  const account = select(catalog.financialAccounts, "itau conta corrente");
  const category = select(catalog.categories, "reembolso de projetos");
  if (!account || account !== map.financial_account_id || !category || !uuid.test(supplier)) {
    throw new Error("Conta padrão, categoria ou fornecedor do solicitante não confirmado.");
  }
  if (!uuid.test(work.report_id) || !uuid.test(work.approval_id) || !uuid.test(work.requester_id) ||
      work.external_reference !== "INEPAD-" + work.report_id.toLowerCase() ||
      !/^[\w-]{1,60}$/.test(work.report_code) || !piece(work.report_name) ||
      !Array.isArray(work.projects) || work.projects.some(x => !uuid.test(x.id) || !piece(x.name))) {
    throw new Error("Dados do relatório aprovado não conferem.");
  }
  if (now.valueOf() < Date.parse(work.approved_at) ||
      contaAzulApprovalDates(work.approved_at).dueDate !== work.due_date) {
    throw new Error("Datas da aprovação não conferem.");
  }
  const basisByCenter = new Map<string, number>();
  const namesByCenter = new Map<string, string>();
  for (const x of work.projects) {
    const costCenterId = x.costCenterId;
    const center = costCenterId ? catalog.projects.find(y => y.id === costCenterId) : null;
    if (!costCenterId || !uuid.test(costCenterId) || !center || !piece(center.nome) ||
        !Number.isInteger(x.basisPoints) || x.basisPoints <= 0) throw new Error("Projeto do relatório sem centro de custo ativo ou percentual válido.");
    basisByCenter.set(costCenterId, (basisByCenter.get(costCenterId) ?? 0) + x.basisPoints);
    namesByCenter.set(costCenterId, piece(center.nome));
  }
  const projects = [...basisByCenter].map(([costCenterId, basisPoints]) => ({ costCenterId, basisPoints }));
  const centers = allocateContaAzulCents(work.amount_cents, projects);
  // Do not truncate a list of projects, or submit a resource of arbitrary length.
  const description = [work.report_code, piece(work.report_name), [...namesByCenter.values()].join(", "), ""].join("/");
  if (description.length > 255) throw new Error("Descrição excede o limite do lançamento.");
  const competence = work.reserved_competence ?? monthOfSend(now);
  if (!date.test(competence) || !competence.endsWith("-01")) throw new Error("Competência inválida.");
  const amount = work.amount_cents / 100;
  return {
    descricao: description, data_competencia: competence, valor: amount, conta_financeira: account,
    id_fornecedor: supplier, referencia_externa: work.external_reference,
    rateio: [{ id_categoria: category, valor: amount, rateio_centro_custo: centers }],
    condicao_pagamento: { parcelas: [{
      descricao: description, data_vencimento: work.due_date, conta_financeira: account,
      detalhe_valor: { valor_bruto: amount },
    }] },
  };
}

export type ReimbursementDraft = ReturnType<typeof planContaAzulReimbursement>;
export type PayableLookup = "absent" | "confirmed" | "uncertain";

export async function verifyReimbursementInContaAzul(
  getPage: (query: URLSearchParams) => Promise<unknown>, work: ReimbursementWork, competence: string,
  onConfirmed?: (installmentId: string) => void,
): Promise<PayableLookup> {
  const seen = new Set<string>();
  const relative = (offset: number) => {
    const due = new Date(work.due_date + "T00:00:00Z");
    due.setUTCDate(due.getUTCDate() + offset);
    return due.toISOString().slice(0, 10);
  };
  let total: number | undefined;
  let installmentId: string | undefined;
  for (let page=1; page<=3; page++) {
    const query = new URLSearchParams({ pagina:String(page), tamanho_pagina:"10", descricao:work.report_code,
      data_vencimento_de:relative(-31), data_vencimento_ate:relative(31) });
    const r = await getPage(query) as { itens_totais?: number; itens?: Array<Record<string, unknown>> } | null;
    if (!r || typeof r.itens_totais !== "number" || !Number.isInteger(r.itens_totais) || r.itens_totais < 0 ||
        r.itens_totais > 30 || !Array.isArray(r.itens) || r.itens.length > 10 ||
        (total !== undefined && total !== r.itens_totais)) return "uncertain";
    total = r.itens_totais;
    for (const item of r.itens) {
      if (!item || typeof item.id !== "string" || !item.id || seen.has(item.id)) return "uncertain";
      seen.add(item.id);
      const match = item.referencia_externa === work.external_reference ||
        (item.referencia_externa == null && typeof item.descricao === "string" &&
          (item.descricao.startsWith(work.report_code + "/") || item.descricao === "Reembolso " + work.report_code));
      if (!match || installmentId) return "uncertain";
      if (item.data_vencimento !== work.due_date || item.data_competencia !== competence ||
          item.status_traduzido !== "EM_ABERTO" || !["PENDING","EM_ABERTO"].includes(String(item.status).toUpperCase()) ||
          item.pago !== 0 || item.total !== work.amount_cents / 100 || item.nao_pago !== work.amount_cents / 100) return "uncertain";
      installmentId = item.id;
    }
    if (seen.size === total) {
      if (installmentId && uuid.test(installmentId)) onConfirmed?.(installmentId);
      return installmentId ? "confirmed" : "absent";
    }
    if (seen.size > total || !r.itens.length) return "uncertain";
  }
  return "uncertain";
}

type ReimbursementIO = {
  lookup: (competence: string) => Promise<PayableLookup>; reserve: (competence: string) => Promise<boolean>;
  create: (draft: ReimbursementDraft) => Promise<void>; record: (state: "confirmed" | "needs_reconciliation") => Promise<void>;
};
/** A durable reservation is consumed once. Even a lost response never permits another write. */
export async function processApprovedReimbursement(work: ReimbursementWork, draft: ReimbursementDraft | null, io: ReimbursementIO) {
  const frozen = work.reserved_competence;
  const get = (competence: string) => io.lookup(competence).catch(() => "uncertain" as const);
  if (frozen) {
    const state = await get(frozen) === "confirmed" ? "confirmed" : "needs_reconciliation";
    await io.record(state);
    return state;
  }
  if (!draft) return "blocked";
  const competence = draft.data_competencia;
  const initial = await get(competence);
  if (initial === "uncertain") return "blocked";
  if (await io.reserve(competence) !== true) return "not_reserved";
  const afterReserve = initial === "confirmed" ? initial : await get(competence);
  if (afterReserve === "absent") {
    try { await io.create(draft); } catch { /* preserve reservation and reconcile */ }
  }
  const state = afterReserve === "confirmed" || (afterReserve === "absent" && await get(competence) === "confirmed")
    ? "confirmed" : "needs_reconciliation";
  await io.record(state);
  return state;
}
