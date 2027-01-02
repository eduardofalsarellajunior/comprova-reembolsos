export type SettlementWork = {
  report_id: string; external_reference: string; report_code: string; due_date: string;
  competence: string; amount_cents: number; erp_installment_id: string | null;
};

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const settlementId = (value: unknown): value is string => typeof value === "string" && uuid.test(value);
const day = /^\d{4}-\d{2}-\d{2}$/;
const row = (x: unknown) => x && typeof x === "object" && !Array.isArray(x) ? x as Record<string, unknown> : null;
function cents(x: unknown) {
  if (typeof x !== "number" || !Number.isFinite(x) || x < 0) return null;
  const n = Math.round(x * 100);
  return Number.isSafeInteger(n) && Math.abs(x * 100 - n) < 0.0001 ? n : null;
}

type ReadSettlement = {
  search: (query: URLSearchParams) => Promise<unknown>;
  installment: (id: string) => Promise<unknown>;
  eventInstallments: (id: string) => Promise<unknown>;
};

async function findLegacyCandidate(work: SettlementWork, read: ReadSettlement) {
  const seen = new Set<string>();
  const candidates: Record<string, unknown>[] = [];
  let total: number | undefined;
  for (let page = 1; page <= 3; page++) {
    const result = row(await read.search(new URLSearchParams({
      pagina: String(page), tamanho_pagina: "10", descricao: work.report_code,
      data_vencimento_de: work.due_date, data_vencimento_ate: work.due_date,
    })));
    if (!result || typeof result.itens_totais !== "number" || !Number.isInteger(result.itens_totais) ||
      result.itens_totais < 0 || result.itens_totais > 30 || (total !== undefined && total !== result.itens_totais) ||
      !Array.isArray(result.itens) || result.itens.length > 10) return null;
    total = result.itens_totais;
    for (const raw of result.itens) {
      const item = row(raw);
      if (!item || !settlementId(item.id) || seen.has(item.id)) return null;
      seen.add(item.id);
      if ((item.referencia_externa === work.external_reference ||
        (item.referencia_externa == null && typeof item.descricao === "string" && item.descricao.startsWith(work.report_code + "/"))) &&
        item.data_vencimento === work.due_date && item.data_competencia === work.competence &&
        cents(item.total) === work.amount_cents) candidates.push(item);
    }
    if (seen.size === total) {
      const item = candidates.length === 1 ? candidates[0] : null;
      return item && settlementId(item.id)
        ? { id: item.id, exactReference: item.referencia_externa === work.external_reference }
        : null;
    }
    if (seen.size > total || !result.itens.length) return null;
  }
  return null;
}

/** No write methods are available here. A report with a partial or ambiguous payment stays approved. */
export async function proveContaAzulSettlement(work: SettlementWork, read: ReadSettlement) {
  if (!settlementId(work.report_id) || work.external_reference !== "INEPAD-" + work.report_id.toLowerCase() ||
    !/^[\w-]{1,60}$/.test(work.report_code) || !day.test(work.due_date) || !day.test(work.competence) ||
    !Number.isSafeInteger(work.amount_cents) || work.amount_cents <= 0) return null;
  const knownId = settlementId(work.erp_installment_id) ? work.erp_installment_id : null;
  if (work.erp_installment_id !== null && !knownId) return null;
  const candidate = knownId ? { id: knownId, exactReference: true } : await findLegacyCandidate(work, read);
  if (!candidate) return null;
  const detail = row(await read.installment(candidate.id));
  const event = row(detail?.evento);
  if (!detail || detail.id !== candidate.id || !event || !settlementId(event.id) ||
    event.tipo !== "DESPESA" || event.data_competencia !== work.competence ||
    detail.status !== "QUITADO" || detail.data_vencimento !== work.due_date ||
    (!candidate.exactReference && event.codigo_referencia !== work.external_reference &&
      row(event.referencia)?.id !== work.external_reference && event.referencia_externa !== work.external_reference)) return null;

  const installments = await read.eventInstallments(event.id);
  if (!Array.isArray(installments) || installments.length !== 1) return null;
  const item = row(installments[0]);
  const confirmedEvent = row(item?.evento);
  if (!item || !confirmedEvent || item.id !== candidate.id || confirmedEvent.id !== event.id ||
    confirmedEvent.tipo !== "DESPESA" || confirmedEvent.data_competencia !== work.competence ||
    item.data_vencimento !== work.due_date || item.status !== "QUITADO" ||
    item.baixa_agendada === true || detail.baixa_agendada === true ||
    item.perda != null || detail.perda != null ||
    cents(item.nao_pago) !== 0 || cents(detail.nao_pago) !== 0 ||
    cents(item.valor_pago) !== work.amount_cents || cents(detail.valor_pago) !== work.amount_cents ||
    cents(item.valor_total_liquido) !== work.amount_cents || cents(detail.valor_total_liquido) !== work.amount_cents) return null;
  return { installmentId: candidate.id, eventId: event.id, totalCents: work.amount_cents,
    paidCents: work.amount_cents, balanceCents: 0 };
}
